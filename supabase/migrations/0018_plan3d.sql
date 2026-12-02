-- Parametric room plans, studio audio, voice MIME types, and generation preferences.
-- Files only. Brown applies this after review. Do not run it against production from an agent.

alter table public.profiles
  add column voice_language text not null default 'auto'
    check (voice_language in ('auto', 'fr', 'en')),
  add column generation_sound text not null default 'tone_1'
    check (generation_sound in ('off', 'tone_1', 'tone_2', 'tone_3', 'tone_4'));

grant update (voice_language, generation_sound) on public.profiles to authenticated;

create table public.room_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  design_id uuid references public.room_designs (id) on delete set null,
  home_id uuid references public.homes (id) on delete cascade,
  name text,
  dimensions jsonb not null,
  openings jsonb not null default '[]'::jsonb,
  materials jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint room_plans_dimensions_check check (
    jsonb_typeof(dimensions) = 'object'
    and (dimensions ->> 'lengthCm') ~ '^[0-9]+$'
    and (dimensions ->> 'widthCm') ~ '^[0-9]+$'
    and (dimensions ->> 'heightCm') ~ '^[0-9]+$'
    and (dimensions ->> 'lengthCm')::integer between 150 and 2000
    and (dimensions ->> 'widthCm')::integer between 150 and 2000
    and (dimensions ->> 'heightCm')::integer between 200 and 400
  ),
  constraint room_plans_openings_check check (
    jsonb_typeof(openings) = 'array'
    and jsonb_array_length(openings) <= 12
  )
);

create index room_plans_owner_idx on public.room_plans (owner_id, created_at desc);

alter table public.room_plans enable row level security;
revoke all on public.room_plans from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.room_plans to authenticated;
grant select, insert, update, delete on public.room_plans to service_role;

create policy room_plans_owner_select on public.room_plans
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

create policy room_plans_owner_insert on public.room_plans
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy room_plans_owner_update on public.room_plans
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy room_plans_owner_delete on public.room_plans
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.room_plans_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.room_plans plans
    where plans.owner_id = new.owner_id
  ) >= 20 then
    raise exception 'room_plan_limit';
  end if;
  return new;
end;
$$;

create trigger room_plans_limit
  before insert on public.room_plans
  for each row execute function public.room_plans_limit();

alter table public.studio_sessions
  add column render_directive jsonb;

alter table public.studio_images
  add column kind text not null default 'studio'
    check (kind in ('studio', 'plan3d_restyle')),
  add column plan_id uuid references public.room_plans (id) on delete set null;

alter table public.studio_images
  alter column session_id drop not null;

create or replace function public.ai_spend_today_usd(p_kind text default null)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_kind = 'stt' then (
      select coalesce(sum(coalesce((entry.metadata ->> 'cost')::numeric, 0)), 0)
      from public.audit_log entry
      where entry.action = 'transcribe-voice-note'
        and (entry.created_at at time zone 'utc')::date = (pg_catalog.now() at time zone 'utc')::date
    )
    when p_kind = 'tts' then (
      select coalesce(sum(coalesce((entry.metadata ->> 'cost')::numeric, 0)), 0)
      from public.audit_log entry
      where entry.action = 'studio-speak'
        and (entry.created_at at time zone 'utc')::date = (pg_catalog.now() at time zone 'utc')::date
    )
    else (
      select coalesce(sum(image.cost_usd), 0)
      from public.studio_images image
      where image.status = 'succeeded'
        and (image.created_at at time zone 'utc')::date = (pg_catalog.now() at time zone 'utc')::date
        and (p_kind is null or image.kind = p_kind)
    )
  end;
$$;

revoke all on function public.ai_spend_today_usd(text) from public, anon, authenticated;
grant execute on function public.ai_spend_today_usd(text) to service_role;

create or replace view public.admin_ai_daily_spend
with (security_invoker = true) as
select
  (image.created_at at time zone 'utc')::date as day,
  count(*) filter (where image.status = 'succeeded') as images,
  coalesce(sum(image.cost_usd) filter (where image.status = 'succeeded'), 0) as cost_usd,
  count(*) filter (where image.status = 'succeeded' and image.cost_usd > 0.10) as over_cap_images
from public.studio_images image
group by 1;

revoke all on public.admin_ai_daily_spend from anon, authenticated;
grant select on public.admin_ai_daily_spend to service_role;

update storage.buckets
set allowed_mime_types = array[
  'audio/m4a',
  'audio/x-m4a',
  'audio/mp4',
  'audio/aac',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg'
]
where id = 'voice-notes';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-audio', 'studio-audio', false, 1048576, array['audio/mpeg', 'audio/mp3'])
on conflict (id) do nothing;

create policy storage_studio_audio_owner_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'studio-audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy storage_studio_audio_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'studio-audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create function public.cleanup_studio_audio()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from storage.objects
  where bucket_id = 'studio-audio'
    and created_at < pg_catalog.now() - interval '30 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.cleanup_studio_audio() from public, anon, authenticated;
grant execute on function public.cleanup_studio_audio() to service_role;
