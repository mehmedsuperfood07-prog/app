-- A salesman corrects his own store's details from the app (owner, 2026-12-07): name, type,
-- address, phone, area and the contact person. Every change to those details, by anyone, is
-- kept with who made it and the old and new values, so the office can see what changed.
-- Credit limit, payment term, balance, salesman and active stay with the office
-- (guard_client_update, 20261114000000).

create table if not exists public.client_changes (
  id          bigint generated always as identity primary key,
  client_id   uuid not null references public.clients(id) on delete cascade,
  changed_at  timestamptz not null default now(),
  changed_by  uuid references public.profiles(id) on delete set null,
  field       text not null,
  old_value   text,
  new_value   text
);

create index if not exists client_changes_client_idx on public.client_changes (client_id, changed_at desc);

alter table public.client_changes enable row level security;

-- Only the office reads the history; rows are written only by the trigger below.
drop policy if exists client_changes_admin_select on public.client_changes;
create policy client_changes_admin_select on public.client_changes
  for select using (public.is_admin());

revoke insert, update, delete on public.client_changes from anon, authenticated;
grant select on public.client_changes to authenticated;

create or replace function public.log_client_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_by uuid := auth.uid();
begin
  if new.name is distinct from old.name then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Name', old.name, new.name);
  end if;
  if new.client_category is distinct from old.client_category
     or new.client_subtype is distinct from old.client_subtype then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Type',
            old.client_category::text || ' / ' || coalesce(old.client_subtype::text, '-'),
            new.client_category::text || ' / ' || coalesce(new.client_subtype::text, '-'));
  end if;
  if new.address is distinct from old.address then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Address', old.address, new.address);
  end if;
  if new.phone is distinct from old.phone then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Phone', old.phone, new.phone);
  end if;
  if new.area_id is distinct from old.area_id then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Area',
            (select a.name from areas a where a.id = old.area_id),
            (select a.name from areas a where a.id = new.area_id));
  end if;
  if new.contact_person_name is distinct from old.contact_person_name then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Contact person', old.contact_person_name, new.contact_person_name);
  end if;
  if new.contact_person_designation is distinct from old.contact_person_designation then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Contact''s job', old.contact_person_designation, new.contact_person_designation);
  end if;
  if new.contact_person_phone is distinct from old.contact_person_phone then
    insert into client_changes (client_id, changed_by, field, old_value, new_value)
    values (new.id, v_by, 'Contact''s mobile', old.contact_person_phone, new.contact_person_phone);
  end if;
  return null;
end;
$$;

revoke all on function public.log_client_changes() from public, anon, authenticated;

drop trigger if exists clients_log_changes on public.clients;
create trigger clients_log_changes after update on public.clients
  for each row execute function public.log_client_changes();

-- The guard of 20261114000000, plus: a salesman may move his store only to an area he covers
-- (or to no area), so a store can't be moved into another salesman's patch from the app.
create or replace function public.guard_client_update()
returns trigger
language plpgsql
set search_path = public   -- not security definer: current_user must be the caller
as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;
  if new.credit_limit is distinct from old.credit_limit
     or new.payment_term is distinct from old.payment_term
     or new.current_balance is distinct from old.current_balance
     or new.assigned_salesman_id is distinct from old.assigned_salesman_id
     or new.active is distinct from old.active then
    raise exception 'Only the office can change a shop''s credit limit, payment term, balance, salesman or whether it is active.'
      using errcode = '42501';
  end if;
  if new.area_id is distinct from old.area_id and new.area_id is not null
     and not exists (select 1 from public.salesman_areas sa
                     where sa.salesman_id = auth.uid() and sa.area_id = new.area_id) then
    raise exception 'You can only move a shop to one of your own areas. Ask the office to move it anywhere else.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
