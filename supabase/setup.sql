-- CrownHub initial database setup for a new Supabase project.
-- Run this in Supabase Dashboard > SQL Editor. It creates app tables,
-- access policies, the public images bucket, and the payment fulfillment RPC.
-- It does not insert demo data or modify/delete existing rows.

begin;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) >= 2),
  description text,
  venue text,
  ticket_price integer not null check (ticket_price > 0),
  vote_price integer check (vote_price is null or vote_price > 0),
  starts_at timestamptz not null,
  voting_ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published')),
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (vote_price is null or voting_ends_at is not null)
);

create table if not exists public.contest_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, name),
  unique (id, event_id)
);

create table if not exists public.contestants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  category_id uuid references public.contest_categories(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  code text,
  phone text,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  vote_total bigint not null default 0 check (vote_total >= 0),
  created_at timestamptz not null default now(),
  check (phone is null or phone ~ '^254[17][0-9]{8}$')
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  contestant_id uuid references public.contestants(id) on delete restrict,
  type text not null check (type in ('ticket', 'vote')),
  quantity integer not null check (quantity > 0),
  amount integer not null check (amount > 0),
  phone text not null check (phone ~ '^254[17][0-9]{8}$'),
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  failure_reason text,
  provider_ref text,
  mpesa_receipt text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((type = 'vote' and contestant_id is not null) or (type = 'ticket' and contestant_id is null))
);

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.ticket_recovery_credentials (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.transactions(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists contestants_event_phone_unique
  on public.contestants (event_id, phone) where phone is not null;
create unique index if not exists contestants_event_code_unique
  on public.contestants (event_id, code) where code is not null;
create index if not exists contestants_event_category_status_idx
  on public.contestants (event_id, category_id, status);
create index if not exists categories_event_order_idx
  on public.contest_categories (event_id, sort_order);
create unique index if not exists transactions_provider_ref_unique
  on public.transactions (provider_ref) where provider_ref is not null;
create unique index if not exists transactions_mpesa_receipt_unique
  on public.transactions (mpesa_receipt) where mpesa_receipt is not null;
create unique index if not exists transactions_one_pending_per_phone_event
  on public.transactions (event_id, phone) where status = 'pending';
create index if not exists transactions_event_created_idx
  on public.transactions (event_id, created_at desc);
create index if not exists transactions_event_status_phone_idx
  on public.transactions (event_id, status, phone);
create index if not exists tickets_event_idx on public.tickets (event_id);
create index if not exists tickets_transaction_idx on public.tickets (transaction_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

alter table public.events enable row level security;
alter table public.contest_categories enable row level security;
alter table public.contestants enable row level security;
alter table public.transactions enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_recovery_credentials enable row level security;

grant usage on schema public to anon, authenticated, service_role;

-- Public pages only need these event fields. Keep organizer_id private.
revoke all on public.events from anon, authenticated;
grant select (id, title, description, venue, ticket_price, vote_price, starts_at,
              voting_ends_at, status, image_url, created_at, updated_at)
  on public.events to anon;
grant select on public.events to authenticated;
grant insert, update, delete on public.events to authenticated;

revoke all on public.contest_categories from anon, authenticated;
grant select on public.contest_categories to anon, authenticated;
grant insert, update, delete on public.contest_categories to authenticated;

-- Anonymous visitors can see approved contestant display fields, never phone numbers.
revoke all on public.contestants from anon, authenticated;
grant select (id, event_id, name, category_id, photo_url, code, vote_total, status, created_at)
  on public.contestants to anon;
grant select, insert, update, delete on public.contestants to authenticated;

revoke all on public.transactions from anon, authenticated;
grant select on public.transactions to authenticated;

revoke all on public.tickets from anon, authenticated;
grant select (id, event_id, transaction_id, created_at) on public.tickets to authenticated;

revoke all on public.ticket_recovery_credentials from anon, authenticated;

grant all privileges on public.events, public.contest_categories, public.contestants,
  public.transactions, public.tickets, public.ticket_recovery_credentials to service_role;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_public_read_published') then
    create policy events_public_read_published on public.events for select to anon using (status = 'published');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_organizer_read_own') then
    create policy events_organizer_read_own on public.events for select to authenticated using ((select auth.uid()) = organizer_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_organizer_insert_own') then
    create policy events_organizer_insert_own on public.events for insert to authenticated with check ((select auth.uid()) = organizer_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_organizer_update_own') then
    create policy events_organizer_update_own on public.events for update to authenticated using ((select auth.uid()) = organizer_id) with check ((select auth.uid()) = organizer_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_organizer_delete_own') then
    create policy events_organizer_delete_own on public.events for delete to authenticated using ((select auth.uid()) = organizer_id);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contest_categories' and policyname = 'categories_public_read_published_events') then
    create policy categories_public_read_published_events on public.contest_categories for select to anon
      using (exists (select 1 from public.events e where e.id = event_id and e.status = 'published'));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contest_categories' and policyname = 'categories_organizer_read_own') then
    create policy categories_organizer_read_own on public.contest_categories for select to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contest_categories' and policyname = 'categories_organizer_insert_own') then
    create policy categories_organizer_insert_own on public.contest_categories for insert to authenticated
      with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contest_categories' and policyname = 'categories_organizer_update_own') then
    create policy categories_organizer_update_own on public.contest_categories for update to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())))
      with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contest_categories' and policyname = 'categories_organizer_delete_own') then
    create policy categories_organizer_delete_own on public.contest_categories for delete to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contestants' and policyname = 'contestants_public_read_approved') then
    create policy contestants_public_read_approved on public.contestants for select to anon
      using (status = 'approved' and exists (select 1 from public.events e where e.id = event_id and e.status = 'published'));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contestants' and policyname = 'contestants_organizer_read_own') then
    create policy contestants_organizer_read_own on public.contestants for select to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contestants' and policyname = 'contestants_organizer_insert_own') then
    create policy contestants_organizer_insert_own on public.contestants for insert to authenticated
      with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contestants' and policyname = 'contestants_organizer_update_own') then
    create policy contestants_organizer_update_own on public.contestants for update to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())))
      with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contestants' and policyname = 'contestants_organizer_delete_own') then
    create policy contestants_organizer_delete_own on public.contestants for delete to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'transactions' and policyname = 'transactions_organizer_read_own_events') then
    create policy transactions_organizer_read_own_events on public.transactions for select to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tickets' and policyname = 'tickets_organizer_read_own_events') then
    create policy tickets_organizer_read_own_events on public.tickets for select to authenticated
      using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));
  end if;
end;
$$;

-- All photos and posters are deliberately public by URL. Upload and delete are
-- limited to authenticated organizers who own the event in the path.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Organizers upload photos for their own events') then
    create policy "Organizers upload photos for their own events" on storage.objects for insert to authenticated
      with check (bucket_id = 'images' and (storage.foldername(name))[1] = 'events'
        and (storage.foldername(name))[3] = 'contestants'
        and exists (select 1 from public.events e where e.id::text = (storage.foldername(name))[2] and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Organizers delete photos for their own events') then
    create policy "Organizers delete photos for their own events" on storage.objects for delete to authenticated
      using (bucket_id = 'images' and (storage.foldername(name))[1] = 'events'
        and (storage.foldername(name))[3] = 'contestants'
        and exists (select 1 from public.events e where e.id::text = (storage.foldername(name))[2] and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Organizers upload posters for their own events') then
    create policy "Organizers upload posters for their own events" on storage.objects for insert to authenticated
      with check (bucket_id = 'images' and (storage.foldername(name))[1] = 'events'
        and (storage.foldername(name))[3] = 'poster'
        and exists (select 1 from public.events e where e.id::text = (storage.foldername(name))[2] and e.organizer_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Organizers delete posters for their own events') then
    create policy "Organizers delete posters for their own events" on storage.objects for delete to authenticated
      using (bucket_id = 'images' and (storage.foldername(name))[1] = 'events'
        and (storage.foldername(name))[3] = 'poster'
        and exists (select 1 from public.events e where e.id::text = (storage.foldername(name))[2] and e.organizer_id = (select auth.uid())));
  end if;
end;
$$;

-- Called only after the Daraja callback is verified. Row locking makes repeats
-- safe and ticket/vote creation atomic with marking the transaction complete.
create or replace function public.fulfil_transaction(p_tx uuid, p_receipt text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions%rowtype;
  v_i integer;
begin
  if p_tx is null or nullif(pg_catalog.btrim(p_receipt), '') is null then
    return false;
  end if;

  select * into v_tx
  from public.transactions
  where id = p_tx
  for update;

  if not found then
    return false;
  end if;
  if v_tx.status = 'completed' then
    return v_tx.mpesa_receipt = pg_catalog.btrim(p_receipt);
  end if;
  if v_tx.status <> 'pending' then
    return false;
  end if;

  if v_tx.type = 'ticket' then
    for v_i in 1..v_tx.quantity loop
      insert into public.tickets (event_id, transaction_id, code)
      values (
        v_tx.event_id,
        v_tx.id,
        'CH-' || pg_catalog.upper(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''))
      );
    end loop;
  elsif v_tx.type = 'vote' then
    update public.contestants
    set vote_total = vote_total + v_tx.quantity
    where id = v_tx.contestant_id
      and event_id = v_tx.event_id
      and status = 'approved';
    if not found then
      return false;
    end if;
  else
    return false;
  end if;

  update public.transactions
  set status = 'completed',
      mpesa_receipt = pg_catalog.btrim(p_receipt),
      completed_at = pg_catalog.now()
  where id = v_tx.id;

  return true;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.fulfil_transaction(uuid, text) from public, anon, authenticated;
grant execute on function public.fulfil_transaction(uuid, text) to service_role;

notify pgrst, 'reload schema';

commit;
