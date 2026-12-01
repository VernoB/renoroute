-- Pending store purchase for one plan. The webhook consumes the oldest open row.

create table public.store_purchase_intents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.plans (id) on delete cascade,
  product_code text not null check (product_code ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  revenuecat_event_id text
);

create index store_purchase_intents_open_idx
  on public.store_purchase_intents (owner_id, product_code, created_at)
  where consumed_at is null;

comment on table public.store_purchase_intents is
  'One row per store purchase attempt. Service role writes it. The RevenueCat webhook consumes the oldest open row for that user and product.';

alter table public.store_purchase_intents enable row level security;

revoke all on public.store_purchase_intents from anon, authenticated;
grant select on public.store_purchase_intents to authenticated;

create policy store_purchase_intents_owner_select
  on public.store_purchase_intents
  for select
  to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());
