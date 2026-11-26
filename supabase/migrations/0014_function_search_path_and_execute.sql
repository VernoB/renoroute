-- Security Advisor: set_updated_at had a caller-controlled search_path.
-- audit_reference_change and handle_new_user are triggers. The app never calls
-- them through PostgREST. Revoke the PUBLIC grant, which is what anon and
-- authenticated were inheriting.
-- is_admin stays executable by anon and authenticated. It is not an app RPC.
-- Row policies call it (published-program reads, admin writes). Postgres checks
-- EXECUTE for the role that runs the policy, so revoking it would make those
-- reads and writes fail. Signup still needs supabase_auth_admin to fire
-- handle_new_user when that role exists.
-- Role grants are conditional so a database without Supabase's API roles can
-- still apply the search_path fix.

begin;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

revoke execute on function public.audit_reference_change() from public;
revoke execute on function public.handle_new_user() from public;
revoke all on function public.is_admin() from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.audit_reference_change() from anon;
    revoke execute on function public.handle_new_user() from anon;
    grant execute on function public.is_admin() to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.audit_reference_change() from authenticated;
    revoke execute on function public.handle_new_user() from authenticated;
    grant execute on function public.is_admin() to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.handle_new_user() to supabase_auth_admin;
  end if;
end
$$;

commit;
