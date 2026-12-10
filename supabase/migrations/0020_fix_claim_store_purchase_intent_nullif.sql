-- Fix supabase db lint on claim_store_purchase_intent (0015).
-- With set search_path = '' the untyped empty-string literal in
-- pg_catalog.nullif(pg_catalog.btrim(p_transaction_id), '') is resolved as
-- unknown, so the linter reports: function pg_catalog.nullif(text, unknown)
-- does not exist (42883).
--
-- nullif(...) is a SQL construct, not a pg_catalog function. Keeping the
-- pg_catalog prefix still fails at runtime: function pg_catalog.nullif(text,
-- text) does not exist. Unqualified nullif works under search_path = ''.
-- 0015 is already applied; recreate the function with the same behaviour.

create or replace function public.claim_store_purchase_intent(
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
  v_txn := nullif(pg_catalog.btrim(p_transaction_id), '');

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