alter table public.transactions
  add column if not exists failure_reason text;
