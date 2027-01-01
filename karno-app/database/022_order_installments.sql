-- Customer installment schedules and push reminder delivery log
create table if not exists public.order_installments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  direction text not null default 'received' check (direction in ('received','paid')),
  amount numeric(18,2) not null check (amount > 0),
  due_date date not null,
  notes text,
  status text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payments
  add column if not exists installment_id uuid references public.order_installments(id) on delete set null;

create index if not exists idx_order_installments_workspace_due
  on public.order_installments(workspace_id, due_date) where status = 'scheduled';
create index if not exists idx_order_installments_order
  on public.order_installments(order_id);
create index if not exists idx_order_installments_contact on public.order_installments(contact_id);
create index if not exists idx_payments_installment_id on public.payments(installment_id);

alter table public.order_installments enable row level security;
drop policy if exists "Workspace members manage order installments" on public.order_installments;
create policy "Workspace members manage order installments"
on public.order_installments for all to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

grant select, insert, update, delete on public.order_installments to authenticated;

create table if not exists public.installment_push_delivery_log (
  id uuid primary key default gen_random_uuid(),
  installment_id uuid not null references public.order_installments(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('tomorrow','today','overdue')),
  reminder_date date not null,
  sent_at timestamptz not null default now(),
  unique (installment_id, subscription_id, reminder_type, reminder_date)
);
create index if not exists idx_installment_push_delivery_log_subscription on public.installment_push_delivery_log(subscription_id);
alter table public.installment_push_delivery_log enable row level security;
revoke all on public.installment_push_delivery_log from anon, authenticated;
grant select, insert, update, delete on public.installment_push_delivery_log to service_role;
