-- Phones with the Android app, for its alerts (a new delivery, an order changed by the office).
-- One row per phone, moving to whoever signs in on it. Only the app's server reads or writes it.
create table public.app_devices (
  token text primary key check (length(token) between 20 and 4096),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index app_devices_user on public.app_devices (user_id);

alter table public.app_devices enable row level security;
revoke all on public.app_devices from anon, authenticated;
grant select, insert, update, delete on public.app_devices to service_role;
