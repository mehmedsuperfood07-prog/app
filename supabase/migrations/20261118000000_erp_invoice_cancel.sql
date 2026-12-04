-- The ERP cancelled a wrong invoice (its rule S14, 2026-12-04): the order it came from goes
-- back to the office here, either to be corrected and delivered again (status placed, no
-- rider) or cancelled (a duplicate, or the goods never went). A delivered order can't be
-- cancelled in this app (cancel_order refuses it); only the ERP's invoice cancellation does it,
-- through this function, with the ERP's authority (service role), as mark_delivered_from_erp.
-- The order's delivery rows are removed (as an undone assignment is), and kept in the event's
-- payload; the next assignment makes a new one.
-- Called by erp.cancel_invoice through dynamic SQL, so neither side needs the other to exist.

create or replace function public.reopen_order_from_erp(p_order_id uuid, p_cancel boolean, p_reason text, p_by uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_deliveries jsonb;
  v_status public.order_status := case when p_cancel then 'cancelled' else 'placed' end;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the ERP sends an order back this way.' using errcode = '42501';
  end if;
  select id, status, rider_id, client_id into v_order from public.orders where id = p_order_id for update;
  if not found then
    return '';
  end if;
  if v_order.status not in ('placed', 'out_for_delivery', 'delivered') then
    return v_order.status::text;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('rider_id', d.rider_id, 'status', d.status, 'delivered_at', d.delivered_at,
                                               'created_at', d.created_at)), '[]'::jsonb)
  into v_deliveries
  from public.deliveries d where d.order_id = p_order_id;
  delete from public.deliveries where order_id = p_order_id;

  if p_cancel then
    update public.orders
    set status = 'cancelled', cancelled_at = now(), cancelled_by = p_by,
        cancel_reason = 'Invoice cancelled in the ERP: ' || coalesce(nullif(trim(p_reason), ''), 'no reason given')
    where id = p_order_id;
  else
    update public.orders set status = 'placed', rider_id = null where id = p_order_id;
  end if;

  insert into public.order_status_history (order_id, status, changed_by) values (p_order_id, v_status, p_by);
  insert into public.integration_events (entity_type, entity_id, event_type, payload)
  values ('order', p_order_id, case when p_cancel then 'order.cancelled_in_erp' else 'order.reopened_in_erp' end,
          jsonb_build_object('previous_status', v_order.status, 'client_id', v_order.client_id, 'rider_id', v_order.rider_id,
                             'reason', p_reason, 'by', p_by, 'deliveries', v_deliveries));
  return v_status::text;
end;
$$;

revoke execute on function public.reopen_order_from_erp(uuid, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.reopen_order_from_erp(uuid, boolean, text, uuid) to service_role;
