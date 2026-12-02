-- AI studio sessions, saved room designs, and private render storage.
-- Writes go through the service role. Owners can read their rows.

create table public.studio_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  home_id uuid not null references public.homes (id) on delete cascade,
  assessment_id uuid references public.assessments (id) on delete set null,
  room text not null check (room in ('kitchen', 'bathroom', 'living_room', 'bedroom', 'exterior', 'other')),
  locale text not null check (locale in ('fr', 'en')),
  brief text not null check (char_length(brief) <= 1500),
  questions jsonb not null default '[]'::jsonb,
  answers jsonb not null default '[]'::jsonb,
  photo_ids uuid[] not null check (cardinality(photo_ids) between 1 and 3),
  status text not null default 'draft' check (status in ('draft', 'questions', 'ready', 'generated', 'selected')),
  selected_image_id uuid,
  prompt_version text not null,
  created_at timestamptz not null default pg_catalog.now()
);

create table public.studio_images (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.studio_sessions (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text,
  model text,
  cost_usd numeric(8, 4),
  status text not null check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  debit_key text not null unique,
  created_at timestamptz not null default pg_catalog.now(),
  finished_at timestamptz
);

alter table public.studio_sessions
  add constraint studio_sessions_selected_image_id_fkey
  foreign key (selected_image_id) references public.studio_images (id) on delete set null;

alter table public.assessments
  add column studio_session_id uuid references public.studio_sessions (id) on delete set null;

create index studio_sessions_owner_idx on public.studio_sessions (owner_id, created_at desc);
create index studio_images_owner_status_idx on public.studio_images (owner_id, status, created_at);
create index studio_images_pending_idx on public.studio_images (created_at) where status = 'pending';

create table public.room_designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  room text not null check (room in ('kitchen', 'bathroom', 'living_room', 'bedroom', 'exterior')),
  selections jsonb not null check (jsonb_typeof(selections) = 'object' and octet_length(selections::text) <= 8000),
  created_at timestamptz not null default pg_catalog.now()
);

create index room_designs_owner_idx on public.room_designs (owner_id, created_at desc);

alter table public.studio_sessions enable row level security;
alter table public.studio_images enable row level security;
alter table public.room_designs enable row level security;

revoke all on public.studio_sessions from anon, authenticated;
revoke all on public.studio_images from anon, authenticated;
revoke all on public.room_designs from anon, authenticated;

grant select on public.studio_sessions to authenticated;
grant select on public.studio_images to authenticated;
grant select, insert, update, delete on public.room_designs to authenticated;
grant select, insert, update, delete on public.studio_sessions to service_role;
grant select, insert, update, delete on public.studio_images to service_role;
grant select, insert, update, delete on public.room_designs to service_role;

create policy studio_sessions_owner_select on public.studio_sessions
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create policy studio_images_owner_select on public.studio_images
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create policy room_designs_owner_select on public.room_designs
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create policy room_designs_owner_insert on public.room_designs
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy room_designs_owner_update on public.room_designs
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy room_designs_owner_delete on public.room_designs
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.room_designs_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.room_designs designs
    where designs.owner_id = new.owner_id
  ) >= 20 then
    raise exception 'room_design_limit';
  end if;
  return new;
end;
$$;

create trigger room_designs_limit
  before insert on public.room_designs
  for each row execute function public.room_designs_limit();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-renders', 'studio-renders', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy storage_studio_owner_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'studio-renders'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy storage_studio_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'studio-renders'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create function public.credit_refund_generation(p_image_id uuid)
returns table (applied boolean, out_balance integer)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_status text;
  v_owner uuid;
  v_debit text;
  v_amount integer;
  v_balance integer;
  v_applied boolean;
begin
  select image.status, image.owner_id, image.debit_key
    into v_status, v_owner, v_debit
  from public.studio_images image
  where image.id = p_image_id
  for update;

  if v_owner is null or v_status = 'succeeded' then
    select b.balance into v_balance from public.credit_balances b where b.owner_id = v_owner;
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  if exists (
    select 1 from public.credit_transactions t where t.idempotency_key = 'refund:' || p_image_id::text
  ) then
    select b.balance into v_balance from public.credit_balances b where b.owner_id = v_owner;
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  select -t.delta into v_amount
  from public.credit_transactions t
  where t.idempotency_key = v_debit
    and t.kind = 'generation_debit'
    and t.delta < 0;

  if v_amount is null or v_amount <= 0 then
    update public.studio_images
    set status = 'failed', finished_at = pg_catalog.now()
    where id = p_image_id and status <> 'succeeded';
    select b.balance into v_balance from public.credit_balances b where b.owner_id = v_owner;
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  select granted.applied, granted.out_balance
    into v_applied, v_balance
  from public.credit_grant(
    v_owner, v_amount, 'generation_refund', 'refund:' || p_image_id::text,
    'studio_image', p_image_id::text, null, null, null, null, null, '{}'::jsonb
  ) as granted;

  update public.studio_images
  set status = 'refunded', finished_at = pg_catalog.now()
  where id = p_image_id and status <> 'succeeded';

  return query select coalesce(v_applied, false), coalesce(v_balance, 0);
end;
$$;

create function public.reconcile_stuck_generations(p_owner uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select image.id
    from public.studio_images image
    where image.owner_id = p_owner
      and image.status = 'pending'
      and image.created_at < pg_catalog.now() - interval '6 minutes'
  loop
    perform public.credit_refund_generation(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create view public.admin_ai_daily_spend
with (security_invoker = true) as
select
  (image.created_at at time zone 'utc')::date as day,
  count(*) filter (where image.status = 'succeeded') as images,
  coalesce(sum(image.cost_usd) filter (where image.status = 'succeeded'), 0) as cost_usd
from public.studio_images image
group by 1;

revoke all on public.admin_ai_daily_spend from anon, authenticated;
grant select on public.admin_ai_daily_spend to service_role;

revoke all on function public.credit_refund_generation(uuid) from public, anon, authenticated;
revoke all on function public.reconcile_stuck_generations(uuid) from public, anon, authenticated;
grant execute on function public.credit_refund_generation(uuid) to service_role;
grant execute on function public.reconcile_stuck_generations(uuid) to service_role;

create function public.ai_spend_today_usd(p_kind text default null)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(image.cost_usd), 0)
  from public.studio_images image
  where image.status = 'succeeded'
    and (image.created_at at time zone 'utc')::date = (pg_catalog.now() at time zone 'utc')::date
    and (p_kind is null or p_kind = 'studio');
$$;

revoke all on function public.ai_spend_today_usd(text) from public, anon, authenticated;
grant execute on function public.ai_spend_today_usd(text) to service_role;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant select, delete on public.studio_sessions to supabase_auth_admin;
    grant select, delete on public.studio_images to supabase_auth_admin;
    grant select, delete on public.room_designs to supabase_auth_admin;
  end if;
end;
$$;
