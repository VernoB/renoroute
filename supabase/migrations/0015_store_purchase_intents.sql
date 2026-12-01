-- Pending store purchase for one plan.
-- start-store-purchase closes other open rows for the owner, then inserts.
-- claim_store_purchase_intent consumes the newest open row (never the oldest).

create table public.store_purchase_intents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.plans (id) on delete cascade,
  product_code text not null check (product_code ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  closed_at timestamptz,
  revenuecat_event_id text,
  store_transaction_id text
);

create index store_purchase_intents_open_idx
  on public.store_purchase_intents (owner_id, product_code, created_at desc)
  where consumed_at is null and closed_at is null;

create unique index store_purchase_intents_revenuecat_event_id_uidx
  on public.store_purchase_intents (revenuecat_event_id)
  where revenuecat_event_id is not null;

create unique index store_purchase_intents_store_transaction_id_uidx
  on public.store_purchase_intents (store_transaction_id)
  where store_transaction_id is not null;

create index store_purchase_intents_plan_id_idx
  on public.store_purchase_intents (plan_id);

comment on table public.store_purchase_intents is
  'One row per store purchase attempt. Service role writes it. The RevenueCat webhook claims the newest open row for that user and product from the last 7 days.';

alter table public.store_purchase_intents enable row level security;

revoke all on public.store_purchase_intents from anon, authenticated;
grant select on public.store_purchase_intents to authenticated;

create policy store_purchase_intents_owner_select
  on public.store_purchase_intents
  for select
  to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

-- Replay of the same RevenueCat event or store transaction returns the plan
-- already claimed. Otherwise lock the newest open, unclosed row from the last
-- 7 days (FOR UPDATE SKIP LOCKED) and mark it consumed.
create function public.claim_store_purchase_intent(
  p_owner uuid,
  p_product text,
  p_event_id text,
  p_transaction_id text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan uuid;
  v_id uuid;
  v_txn text;
begin
  v_txn := pg_catalog.nullif(pg_catalog.btrim(p_transaction_id), '');

  select intent.plan_id
    into v_plan
  from public.store_purchase_intents as intent
  where intent.revenuecat_event_id = p_event_id
     or (v_txn is not null and intent.store_transaction_id = v_txn)
  order by intent.created_at desc
  limit 1;

  if v_plan is not null then
    return v_plan;
  end if;

  select newest.id
    into v_id
  from public.store_purchase_intents as newest
  where newest.owner_id = p_owner
    and newest.product_code = p_product
    and newest.consumed_at is null
    and newest.closed_at is null
    and newest.created_at >= pg_catalog.now() - interval '7 days'
  order by newest.created_at desc
  limit 1
  for update skip locked;

  if v_id is null then
    return null;
  end if;

  update public.store_purchase_intents
  set consumed_at = pg_catalog.now(),
      revenuecat_event_id = p_event_id,
      store_transaction_id = v_txn
  where id = v_id
  returning plan_id into v_plan;

  return v_plan;
end;
$$;

revoke all on function public.claim_store_purchase_intent(uuid, text, text, text) from public;
revoke all on function public.claim_store_purchase_intent(uuid, text, text, text) from anon;
revoke all on function public.claim_store_purchase_intent(uuid, text, text, text) from authenticated;
grant execute on function public.claim_store_purchase_intent(uuid, text, text, text) to service_role;
