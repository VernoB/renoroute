-- Image credits. Service role writes the ledger. Owners can read their rows.
-- Signup grants fire from profiles (handle_new_user is unchanged).
-- Fake-email farming can collect the signup grant; spending still requires consent_ai_at.

create table public.credit_config (
  key text primary key,
  int_value integer not null check (int_value >= 0),
  updated_at timestamptz not null default pg_catalog.now()
);

insert into public.credit_config (key, int_value) values
  ('signup_grant', 2),
  ('plan_standard_grant', 5),
  ('plan_premium_grant', 15);

create table public.credit_products (
  product_code text primary key check (product_code in ('renoroute_credits_10', 'renoroute_credits_30')),
  credits integer not null check (credits > 0),
  amount_cents integer check (amount_cents is null or amount_cents > 0),
  currency text not null default 'cad',
  is_active boolean not null default false
);

insert into public.credit_products (product_code, credits, amount_cents, currency, is_active) values
  ('renoroute_credits_10', 10, 499, 'cad', false),
  ('renoroute_credits_30', 30, 1299, 'cad', false);

create function public.credit_pack_floor_cents(p_code text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_code
    when 'renoroute_credits_10' then 355
    when 'renoroute_credits_30' then 1065
    else null
  end;
$$;

alter table public.credit_products
  add constraint credit_products_active_floor check (
    is_active = false
    or (
      amount_cents is not null
      and amount_cents >= public.credit_pack_floor_cents(product_code)
    )
  );

revoke all on function public.credit_pack_floor_cents(text) from public, anon, authenticated;
grant execute on function public.credit_pack_floor_cents(text) to service_role, authenticated;

create table public.credit_balances (
  owner_id uuid primary key references public.profiles (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default pg_catalog.now()
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete set null,
  delta integer not null check (
    delta <> 0
    or (
      kind in ('pack_revoke', 'plan_revoke')
      and coalesce((metadata ->> 'shortfall')::integer, 0) > 0
    )
  ),
  kind text not null check (kind in (
    'signup_grant', 'plan_grant', 'plan_revoke', 'pack_purchase', 'pack_revoke',
    'generation_debit', 'generation_refund', 'admin_adjust'
  )),
  idempotency_key text not null unique,
  ref_type text,
  ref_id text,
  provider text check (provider in ('stripe', 'revenuecat')),
  provider_ref text,
  product_code text,
  amount_cents integer,
  currency text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default pg_catalog.now()
);

create index credit_transactions_owner_idx on public.credit_transactions (owner_id, created_at desc);
create index credit_transactions_provider_ref_idx on public.credit_transactions (provider, provider_ref);

comment on table public.credit_transactions is
  'Append-only credit ledger. A zero delta is allowed only for a revoke that could not claw anything back (shortfall marker).';

alter table public.credit_config enable row level security;
alter table public.credit_products enable row level security;
alter table public.credit_balances enable row level security;
alter table public.credit_transactions enable row level security;

revoke all on public.credit_config from anon, authenticated;
revoke all on public.credit_products from anon, authenticated;
revoke all on public.credit_balances from anon, authenticated;
revoke all on public.credit_transactions from public, anon, authenticated, service_role;

grant select on public.credit_config to authenticated;
grant select on public.credit_products to authenticated;
grant select on public.credit_balances to authenticated;
grant select on public.credit_transactions to authenticated;
grant select, insert, update, delete on public.credit_balances to service_role;
grant select, insert on public.credit_transactions to service_role;
grant update (owner_id) on public.credit_transactions to service_role;

create policy credit_config_read on public.credit_config
  for select to authenticated using (true);

create policy credit_products_read on public.credit_products
  for select to authenticated using (true);

create policy credit_balances_owner_select on public.credit_balances
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create policy credit_transactions_owner_select on public.credit_transactions
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create function public.credit_transactions_append_only()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'credit_transactions are append-only';
  end if;
  if tg_op = 'UPDATE' then
    if old.owner_id is not null
      and new.owner_id is null
      and new.id = old.id
      and new.delta = old.delta
      and new.kind = old.kind
      and new.idempotency_key = old.idempotency_key
      and new.ref_type is not distinct from old.ref_type
      and new.ref_id is not distinct from old.ref_id
      and new.provider is not distinct from old.provider
      and new.provider_ref is not distinct from old.provider_ref
      and new.product_code is not distinct from old.product_code
      and new.amount_cents is not distinct from old.amount_cents
      and new.currency is not distinct from old.currency
      and new.metadata is not distinct from old.metadata
      and new.created_at is not distinct from old.created_at
    then
      return new;
    end if;
    raise exception 'credit_transactions are append-only';
  end if;
  return new;
end;
$$;

create trigger credit_transactions_append_only
  before update or delete on public.credit_transactions
  for each row execute function public.credit_transactions_append_only();

create function public.credit_transactions_no_truncate()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'credit_transactions are append-only';
end;
$$;

create trigger credit_transactions_no_truncate
  before truncate on public.credit_transactions
  for each statement execute function public.credit_transactions_no_truncate();

create function public.credit_grant(
  p_owner uuid,
  p_amount integer,
  p_kind text,
  p_key text,
  p_ref_type text,
  p_ref_id text,
  p_provider text,
  p_provider_ref text,
  p_product text,
  p_amount_cents integer,
  p_currency text,
  p_metadata jsonb
) returns table (applied boolean, out_balance integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_inserted integer;
  v_balance integer;
begin
  if p_owner is null or p_amount is null or p_amount <= 0 or p_key is null or p_kind is null then
    return query select false, coalesce((select b.balance from public.credit_balances b where b.owner_id = p_owner), 0);
    return;
  end if;

  perform 1 from public.credit_balances b where b.owner_id = p_owner for update;

  insert into public.credit_transactions (
    owner_id, delta, kind, idempotency_key, ref_type, ref_id, provider, provider_ref,
    product_code, amount_cents, currency, metadata
  ) values (
    p_owner, p_amount, p_kind, p_key, p_ref_type, p_ref_id, p_provider, p_provider_ref,
    p_product, p_amount_cents, p_currency, coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (idempotency_key) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    insert into public.credit_balances as balances (owner_id, balance, updated_at)
    values (p_owner, p_amount, pg_catalog.now())
    on conflict (owner_id) do update
      set balance = balances.balance + excluded.balance,
          updated_at = pg_catalog.now()
    returning balances.balance into v_balance;
    return query select true, v_balance;
    return;
  end if;

  select b.balance into v_balance from public.credit_balances b where b.owner_id = p_owner;
  return query select false, coalesce(v_balance, 0);
end;
$$;

create function public.credit_debit(
  p_owner uuid,
  p_amount integer,
  p_key text,
  p_ref_type text,
  p_ref_id text,
  p_metadata jsonb
) returns table (ok boolean, out_balance integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_balance integer;
begin
  if p_owner is null or p_amount is null or p_amount <= 0 or p_key is null then
    return query select false, 0;
    return;
  end if;

  select b.balance into v_balance
  from public.credit_balances b
  where b.owner_id = p_owner
  for update;

  if exists (select 1 from public.credit_transactions t where t.idempotency_key = p_key) then
    return query select true, coalesce(v_balance, 0);
    return;
  end if;

  if v_balance is null or v_balance < p_amount then
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  update public.credit_balances
  set balance = balance - p_amount,
      updated_at = pg_catalog.now()
  where owner_id = p_owner
    and balance >= p_amount
  returning credit_balances.balance into v_balance;

  if v_balance is null then
    return query select false, 0;
    return;
  end if;

  insert into public.credit_transactions (
    owner_id, delta, kind, idempotency_key, ref_type, ref_id, metadata
  ) values (
    p_owner, -p_amount, 'generation_debit', p_key, p_ref_type, p_ref_id, coalesce(p_metadata, '{}'::jsonb)
  );

  return query select true, v_balance;
end;
$$;

create function public.credit_revoke_purchase(
  p_original_key text,
  p_revoke_key text,
  p_fraction numeric default 1,
  p_kind text default 'pack_revoke'
) returns table (applied boolean, out_balance integer, shortfall integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_owner uuid;
  v_granted integer;
  v_balance integer;
  v_already integer;
  v_target integer;
  v_need integer;
  v_claw integer;
  v_shortfall integer;
begin
  if p_kind not in ('pack_revoke', 'plan_revoke') or p_fraction is null or p_fraction < 0 then
    return query select false, 0, 0;
    return;
  end if;

  if exists (select 1 from public.credit_transactions t where t.idempotency_key = p_revoke_key) then
    select t.owner_id, coalesce((t.metadata ->> 'shortfall')::integer, 0)
      into v_owner, v_shortfall
    from public.credit_transactions t
    where t.idempotency_key = p_revoke_key;
    select b.balance into v_balance from public.credit_balances b where b.owner_id = v_owner;
    return query select false, coalesce(v_balance, 0), coalesce(v_shortfall, 0);
    return;
  end if;

  select t.owner_id, t.delta
    into v_owner, v_granted
  from public.credit_transactions t
  where t.idempotency_key = p_original_key
    and t.delta > 0;

  if v_owner is null or v_granted is null then
    return query select false, 0, 0;
    return;
  end if;

  select b.balance into v_balance
  from public.credit_balances b
  where b.owner_id = v_owner
  for update;

  select coalesce(sum(-t.delta), 0)::integer into v_already
  from public.credit_transactions t
  where t.kind in ('pack_revoke', 'plan_revoke')
    and t.metadata ->> 'original_key' = p_original_key;

  v_target := pg_catalog.floor(v_granted * least(p_fraction, 1))::integer;
  v_need := greatest(0, v_target - v_already);
  if v_need = 0 then
    return query select false, coalesce(v_balance, 0), 0;
    return;
  end if;
  v_claw := least(v_need, coalesce(v_balance, 0));
  v_shortfall := v_need - v_claw;

  if v_claw > 0 then
    update public.credit_balances
    set balance = balance - v_claw,
        updated_at = pg_catalog.now()
    where owner_id = v_owner
      and balance >= v_claw
    returning credit_balances.balance into v_balance;
  end if;

  insert into public.credit_transactions (
    owner_id, delta, kind, idempotency_key, ref_type, ref_id, metadata
  ) values (
    v_owner,
    -v_claw,
    p_kind,
    p_revoke_key,
    'credit_transaction',
    p_original_key,
    pg_catalog.jsonb_build_object(
      'original_key', p_original_key,
      'requested', v_need,
      'clawed', v_claw,
      'shortfall', v_shortfall
    )
  );

  return query select true, coalesce(v_balance, 0), v_shortfall;
end;
$$;

create function public.credit_regrant(
  p_owner uuid,
  p_original_key text,
  p_key text,
  p_provider text,
  p_provider_ref text,
  p_product text
) returns table (applied boolean, out_balance integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clawed integer;
  v_restored integer;
  v_amount integer;
  v_original_kind text;
  v_kind text;
begin
  select coalesce(sum(-t.delta), 0)::integer into v_clawed
  from public.credit_transactions t
  where t.kind in ('pack_revoke', 'plan_revoke')
    and t.metadata ->> 'original_key' = p_original_key
    and t.delta < 0;

  select coalesce(sum(t.delta), 0)::integer into v_restored
  from public.credit_transactions t
  where t.metadata ->> 'regrant_of' = p_original_key
    and t.delta > 0;

  v_amount := greatest(0, coalesce(v_clawed, 0) - coalesce(v_restored, 0));

  if v_amount <= 0 then
    return query
      select false, coalesce((select b.balance from public.credit_balances b where b.owner_id = p_owner), 0);
    return;
  end if;

  select t.kind into v_original_kind
  from public.credit_transactions t
  where t.idempotency_key = p_original_key;

  v_kind := case when v_original_kind = 'plan_grant' then 'plan_grant' else 'pack_purchase' end;

  return query
  select granted.applied, granted.out_balance
  from public.credit_grant(
    p_owner, v_amount, v_kind, p_key, 'credit_transaction', p_original_key,
    p_provider, p_provider_ref, p_product, null, null,
    pg_catalog.jsonb_build_object('regrant_of', p_original_key)
  ) as granted;
end;
$$;

create function public.grant_signup_credits()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_amount integer;
begin
  select config.int_value into v_amount
  from public.credit_config config
  where config.key = 'signup_grant';
  if v_amount is null or v_amount <= 0 then
    return new;
  end if;
  perform public.credit_grant(
    new.id, v_amount, 'signup_grant', 'signup:' || new.id::text,
    'profile', new.id::text, null, null, null, null, null, '{}'::jsonb
  );
  return new;
end;
$$;

create trigger profiles_signup_credits
  after insert on public.profiles
  for each row execute function public.grant_signup_credits();

create function public.grant_plan_credits()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_amount integer;
  v_key text;
begin
  if new.owner_id is null then
    return new;
  end if;
  v_key := 'plan:' || new.id::text;

  if old.unlocked_at is null and new.unlocked_at is not null then
    if exists (
      select 1 from public.credit_transactions t where t.idempotency_key = v_key
    ) then
      perform public.credit_regrant(
        new.owner_id,
        v_key,
        'plan_regrant:' || new.id::text || ':' || gen_random_uuid()::text,
        null,
        null,
        new.product_code
      );
      return new;
    end if;
    if new.product_code = 'renoroute_plan_standard' then
      select config.int_value into v_amount from public.credit_config config where config.key = 'plan_standard_grant';
    elsif new.product_code = 'renoroute_plan_premium' then
      select config.int_value into v_amount from public.credit_config config where config.key = 'plan_premium_grant';
    else
      return new;
    end if;
    if v_amount is null or v_amount <= 0 then
      return new;
    end if;
    perform public.credit_grant(
      new.owner_id, v_amount, 'plan_grant', v_key, 'plan', new.id::text,
      null, null, new.product_code, null, null, '{}'::jsonb
    );
    return new;
  end if;

  if old.unlocked_at is not null and new.unlocked_at is null then
    perform public.credit_revoke_purchase(
      v_key,
      'plan_revoke:' || new.id::text || ':' || gen_random_uuid()::text,
      1,
      'plan_revoke'
    );
  end if;
  return new;
end;
$$;

create trigger plans_credit_grant
  after update of unlocked_at on public.plans
  for each row execute function public.grant_plan_credits();

do $$
declare
  v_owner uuid;
  v_amount integer;
begin
  select config.int_value into v_amount from public.credit_config config where config.key = 'signup_grant';
  if v_amount is null or v_amount <= 0 then
    return;
  end if;
  for v_owner in select profiles.id from public.profiles profiles loop
    perform public.credit_grant(
      v_owner, v_amount, 'signup_grant', 'signup:' || v_owner::text,
      'profile', v_owner::text, null, null, null, null, null, '{}'::jsonb
    );
  end loop;
end;
$$;

revoke all on function public.credit_grant(uuid, integer, text, text, text, text, text, text, text, integer, text, jsonb) from public, anon, authenticated;
revoke all on function public.credit_debit(uuid, integer, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.credit_revoke_purchase(text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.credit_regrant(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.credit_grant(uuid, integer, text, text, text, text, text, text, text, integer, text, jsonb) to service_role;
grant execute on function public.credit_debit(uuid, integer, text, text, text, jsonb) to service_role;
grant execute on function public.credit_revoke_purchase(text, text, numeric, text) to service_role;
grant execute on function public.credit_regrant(uuid, text, text, text, text, text) to service_role;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant update (owner_id) on public.credit_transactions to supabase_auth_admin;
    grant select, delete on public.credit_balances to supabase_auth_admin;
  end if;
end;
$$;
