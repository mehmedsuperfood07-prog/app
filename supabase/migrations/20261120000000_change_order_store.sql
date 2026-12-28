-- Change the store of an order that isn't delivered yet (client, 2026-12-28): the wrong store
-- was chosen, and until now the order had to be cancelled and typed again.
--
-- edit_order (20261026000000_edit_order.sql) also takes the store and, from the office, the
-- salesman the order counts for. Everything else about it is as it was, so callers that send
-- only the lines and the date work unchanged.
--   * the salesman: his own order while 'placed', and only to one of his own active stores;
--     the order stays his;
--   * the office: until it is delivered, to any active store. The order counts for the new
--     store's own salesman unless the office names another.
-- The TP rate lock then checks each rate against the new store's prices.
--
-- A change of store logs 'order.store_changed' (not 'order.edited') with both stores, both
-- salesmen and the lines before and after. The ERP remakes the order's challan for the new
-- store from it (erp.redo_challan_for_link, ERP migration 20261229000000): that store's credit
-- is checked, and a refusal stops the whole change.

drop function public.edit_order(uuid, jsonb, date);

create function public.edit_order(
  p_order_id uuid,
  p_items jsonb,
  p_expected_delivery_date date,
  p_client_id uuid default null,
  p_salesman_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean := public.is_admin() or auth.role() = 'service_role';
  v_order record;
  v_delivery record;
  v_invoice record;
  v_before jsonb;
  v_after jsonb;
  v_before_total numeric(12, 2);
  v_after_total numeric(12, 2);
  v_voided jsonb := null;
  v_void_reason text := 'Order edited';
  v_client_id uuid;
  v_salesman_id uuid;
  v_store_changed boolean;
  v_old_name text;
  v_new_store record;
  v_new_name text;
begin
  select id, status, client_id, salesman_id, rider_id, expected_delivery_date into v_order
  from public.orders where id = p_order_id
  for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if not v_is_admin then
    if auth.uid() is null
       or v_order.salesman_id is distinct from auth.uid()
       or not exists (
         select 1 from public.profiles where id = auth.uid() and role = 'salesman' and active
       ) then
      raise exception 'You can only edit your own orders.' using errcode = '42501';
    end if;
    if v_order.status <> 'placed' then
      raise exception 'A rider has already been assigned, so only the office can change this order now.';
    end if;
  end if;

  if v_order.status = 'delivered' then
    raise exception 'A delivered order cannot be edited.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'This order was cancelled.';
  end if;
  if v_order.status not in ('placed', 'out_for_delivery') then
    raise exception 'This order cannot be edited.';
  end if;
  v_client_id := coalesce(p_client_id, v_order.client_id);
  v_salesman_id := v_order.salesman_id;
  v_store_changed := v_client_id <> v_order.client_id;
  if v_store_changed then
    v_void_reason := 'Order moved to another store';
    select id, name, active, assigned_salesman_id into v_new_store from public.clients where id = v_client_id;
    if v_new_store.id is null or not v_new_store.active then
      raise exception 'Choose an active store.';
    end if;
    v_new_name := v_new_store.name;
    select name into v_old_name from public.clients where id = v_order.client_id;
    if not v_is_admin then
      if v_new_store.assigned_salesman_id is distinct from auth.uid() then
        raise exception 'You can only move an order to one of your own stores.';
      end if;
    elsif p_salesman_id is not null then
      if p_salesman_id is distinct from v_order.salesman_id and not exists (
        select 1 from public.profiles where id = p_salesman_id and role = 'salesman' and active
      ) then
        raise exception 'Choose an active salesman to credit this order to.';
      end if;
      v_salesman_id := p_salesman_id;
    else
      -- The order counts for the new store's own salesman, unless the office says otherwise.
      select id into v_salesman_id from public.profiles
      where id = v_new_store.assigned_salesman_id and role = 'salesman' and active;
      v_salesman_id := coalesce(v_salesman_id, v_order.salesman_id);
    end if;
  end if;

  if v_order.status = 'out_for_delivery' then
    select status into v_delivery
    from public.deliveries where order_id = p_order_id
    order by created_at desc
    limit 1
    for update;
    if found and v_delivery.status = 'delivered' then
      raise exception 'This order has already been delivered.';
    end if;
  end if;

  if p_expected_delivery_date is null then
    raise exception 'Choose a delivery date.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product with a quantity.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as item
    where coalesce((item ->> 'quantity')::numeric, 0) <= 0
       or coalesce((item ->> 'unit_price')::numeric, -1) < 0
  ) then
    raise exception 'Every product needs a quantity above zero and a rate of zero or more.';
  end if;
  if (select count(distinct item ->> 'product_id') from jsonb_array_elements(p_items) as item)
     <> jsonb_array_length(p_items) then
    raise exception 'Each product can only appear once.';
  end if;
  -- A product must be active, unless it is already on this order (a product
  -- switched off since the order was taken can stay on it).
  if exists (
    select 1 from jsonb_array_elements(p_items) as item
    where not exists (
      select 1 from public.products p
      where p.id = (item ->> 'product_id')::uuid
        and (p.active or exists (
          select 1 from public.order_items oi
          where oi.order_id = p_order_id and oi.product_id = p.id
        ))
    )
  ) then
    raise exception 'One of the selected products is no longer available.';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'product_id', product_id,
      'quantity', quantity,
      'unit_price', unit_price_at_order_time
    ) order by product_id), '[]'::jsonb),
    coalesce(sum(quantity * unit_price_at_order_time), 0)
  into v_before, v_before_total
  from public.order_items where order_id = p_order_id;

  select
    jsonb_agg(jsonb_build_object(
      'product_id', (item ->> 'product_id')::uuid,
      'quantity', (item ->> 'quantity')::numeric,
      'unit_price', (item ->> 'unit_price')::numeric
    ) order by (item ->> 'product_id')::uuid),
    sum((item ->> 'quantity')::numeric * (item ->> 'unit_price')::numeric)
  into v_after, v_after_total
  from jsonb_array_elements(p_items) as item;

  if v_before = v_after
     and not v_store_changed
     and p_expected_delivery_date is not distinct from v_order.expected_delivery_date then
    raise exception 'Nothing was changed.';
  end if;

  -- The invoice no longer matches the order: void it and take its amount off
  -- the balance. Only when the store or the lines changed; a new date alone keeps it.
  if v_store_changed or v_before <> v_after then
    for v_invoice in
      select id, invoice_number, amount, paid_amount
      from public.invoices
      where order_id = p_order_id and voided_at is null
      for update
    loop
      if v_store_changed and public.erp_linked() then
        raise exception 'This order was invoiced (%) before the ERP was connected, so its store can''t be changed here.',
          v_invoice.invoice_number;
      end if;
      if v_invoice.paid_amount > 0
         or exists (select 1 from public.payments where invoice_id = v_invoice.id) then
        raise exception 'Invoice % has a payment recorded against it, so this order cannot be edited here.',
          v_invoice.invoice_number;
      end if;

      update public.invoices
      set voided_at = now(), voided_by = auth.uid(), void_reason = v_void_reason
      where id = v_invoice.id;

      update public.clients
      set current_balance = current_balance - v_invoice.amount
      where id = v_order.client_id;

      v_voided := jsonb_build_object(
        'invoice_id', v_invoice.id,
        'invoice_number', v_invoice.invoice_number,
        'amount', v_invoice.amount
      );

      insert into public.integration_events (entity_type, entity_id, event_type, payload)
      values (
        'invoice',
        v_invoice.id,
        'invoice.voided',
        jsonb_build_object(
          'order_id', p_order_id,
          'client_id', v_order.client_id,
          'invoice_number', v_invoice.invoice_number,
          'amount', v_invoice.amount,
          'reason', v_void_reason,
          'voided_by', auth.uid()
        )
      );
    end loop;

    -- The store first: the TP rate lock on the lines reads the order's store.
    if v_store_changed then
      update public.orders set client_id = v_client_id, salesman_id = v_salesman_id where id = p_order_id;
    end if;

    delete from public.order_items where order_id = p_order_id;
    insert into public.order_items (order_id, product_id, quantity, unit_price_at_order_time)
    select
      p_order_id,
      (item ->> 'product_id')::uuid,
      (item ->> 'quantity')::numeric,
      (item ->> 'unit_price')::numeric
    from jsonb_array_elements(p_items) as item;

    -- As saved: the lock brings an offline order's rate down to the TP rate.
    select
      jsonb_agg(jsonb_build_object(
        'product_id', product_id,
        'quantity', quantity,
        'unit_price', unit_price_at_order_time
      ) order by product_id),
      sum(quantity * unit_price_at_order_time)
    into v_after, v_after_total
    from public.order_items where order_id = p_order_id;
  end if;

  update public.orders
  set expected_delivery_date = p_expected_delivery_date
  where id = p_order_id;

  insert into public.integration_events (entity_type, entity_id, event_type, payload)
  values (
    'order',
    p_order_id,
    case when v_store_changed then 'order.store_changed' else 'order.edited' end,
    jsonb_build_object(
      'client_id', v_client_id,
      'order_status', v_order.status,
      'edited_by', auth.uid(),
      'before_items', v_before,
      'after_items', v_after,
      'before_total', v_before_total,
      'after_total', v_after_total,
      'before_delivery_date', v_order.expected_delivery_date,
      'after_delivery_date', p_expected_delivery_date,
      'voided_invoice', v_voided
    ) || case when v_store_changed then jsonb_build_object(
      'before_client_id', v_order.client_id,
      'before_client_name', v_old_name,
      'after_client_id', v_client_id,
      'after_client_name', v_new_name,
      'before_salesman_id', v_order.salesman_id,
      'after_salesman_id', v_salesman_id
    ) else '{}'::jsonb end
  );

  return jsonb_build_object(
    'status', v_order.status,
    'client_id', v_client_id,
    'salesman_id', v_salesman_id,
    'before_salesman_id', v_order.salesman_id,
    'store_changed', v_store_changed,
    'rider_id', v_order.rider_id,
    'before_total', v_before_total,
    'after_total', v_after_total,
    'lines_changed', v_before <> v_after,
    'voided_invoice', v_voided
  );
end;
$$;

revoke execute on function public.edit_order(uuid, jsonb, date, uuid, uuid) from public, anon;
grant execute on function public.edit_order(uuid, jsonb, date, uuid, uuid) to authenticated, service_role;

-- As in 20261115000000_tp_rate_lock_and_edits.sql, plus a change of store. The ERP does
-- nothing for an order with no live challan.
create or replace function public.order_edits_erp_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.event_type in ('order.edited', 'order.store_changed')
     and new.payload ->> 'order_status' in ('placed', 'out_for_delivery')
     and (new.event_type = 'order.store_changed'
          or (new.payload -> 'before_items') is distinct from (new.payload -> 'after_items'))
     and public.erp_linked() then
    execute 'select erp.redo_challan_for_link($1)' using new.entity_id;
  end if;
  return new;
end;
$$;

-- The order a phone already sent, if its reply was lost and the phone sends it again. An order
-- is known by its salesman, store and the moment it was taken; since its store (and salesman)
-- can change on the server meanwhile, the first ones are read from the change's event.
-- Otherwise the resend would make a second order for the wrong store.
create function public.order_sent_from_phone(p_client_id uuid, p_created_offline_at timestamptz)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select o.id from public.orders o
  where o.created_offline_at = p_created_offline_at
    and ((o.salesman_id = auth.uid() and o.client_id = p_client_id)
         or exists (
           select 1 from public.integration_events e
           where e.entity_type = 'order' and e.entity_id = o.id and e.event_type = 'order.store_changed'
             and e.payload ->> 'before_client_id' = p_client_id::text
             and e.payload ->> 'before_salesman_id' = auth.uid()::text
         ))
  order by o.created_at
  limit 1;
$$;

revoke execute on function public.order_sent_from_phone(uuid, timestamptz) from public, anon;
grant execute on function public.order_sent_from_phone(uuid, timestamptz) to authenticated, service_role;

notify pgrst, 'reload schema';
