alter table public.payments
  add column if not exists cheque_status text,
  add column if not exists cheque_status_note text;

alter table public.payments
  drop constraint if exists payments_cheque_status_check;

alter table public.payments
  add constraint payments_cheque_status_check
  check (cheque_status is null or cheque_status in ('pending','settled','returned'));

update public.payments
set cheque_status = 'pending'
where payment_method = 'cheque' and cheque_status is null;

create table if not exists public.payment_cheque_status_history (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  status text not null check (status in ('pending','settled','returned')),
  note text,
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users(id) on delete set null
);

alter table public.payment_cheque_status_history enable row level security;

drop policy if exists "Workspace members can read cheque status history" on public.payment_cheque_status_history;
create policy "Workspace members can read cheque status history"
on public.payment_cheque_status_history for select to authenticated
using (exists (
  select 1 from public.workspace_members wm
  where wm.workspace_id = payment_cheque_status_history.workspace_id
    and wm.user_id = (select auth.uid())
));

drop policy if exists "Workspace members can add cheque status history" on public.payment_cheque_status_history;
create policy "Workspace members can add cheque status history"
on public.payment_cheque_status_history for insert to authenticated
with check (exists (
  select 1 from public.workspace_members wm
  where wm.workspace_id = payment_cheque_status_history.workspace_id
    and wm.user_id = (select auth.uid())
));

insert into public.payment_cheque_status_history (workspace_id, payment_id, status, note)
select p.workspace_id, p.id, p.cheque_status, 'ثبت اولیه وضعیت چک'
from public.payments p
where p.payment_method = 'cheque'
  and not exists (
    select 1 from public.payment_cheque_status_history h where h.payment_id = p.id
  );

create or replace function public.log_payment_cheque_status_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.payment_method = 'cheque' and new.cheque_status is not null then
    if tg_op = 'INSERT' then
      insert into public.payment_cheque_status_history
        (workspace_id, payment_id, status, note, changed_by)
      values
        (new.workspace_id, new.id, new.cheque_status, coalesce(new.cheque_status_note, 'ثبت اولیه وضعیت چک'), (select auth.uid()));
    elsif old.cheque_status is distinct from new.cheque_status then
      insert into public.payment_cheque_status_history
        (workspace_id, payment_id, status, note, changed_by)
      values
        (new.workspace_id, new.id, new.cheque_status, new.cheque_status_note, (select auth.uid()));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists payment_cheque_status_history_trigger on public.payments;
create trigger payment_cheque_status_history_trigger
after insert or update of cheque_status on public.payments
for each row execute function public.log_payment_cheque_status_change();
