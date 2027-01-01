create table if not exists public.push_delivery_log (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('tomorrow','today','overdue')),
  reminder_date date not null,
  sent_at timestamptz not null default now(),
  unique (payment_id, subscription_id, reminder_type, reminder_date)
);

alter table public.push_delivery_log enable row level security;

create or replace function public.read_karno_push_secret(secret_name text)
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = secret_name
  limit 1;
$$;

revoke all on function public.read_karno_push_secret(text) from public, anon, authenticated;
grant execute on function public.read_karno_push_secret(text) to service_role;