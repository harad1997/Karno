alter table public.payments
  add column if not exists cheque_due_date date;
