-- Security Advisor: public.is_admin() is SECURITY DEFINER and was executable by
-- anon through PostgREST (/rest/v1/rpc/is_admin). Signed-out catalog reads
-- (rebate_programs, rebate_rules, measure_benchmarks) called is_admin() in
-- their USING clause, so EXECUTE for anon was required. Those admin checks
-- already exist on the authenticated "for all" admin_write policies. This
-- migration drops is_admin() from the public read policies and revokes
-- EXECUTE from anon. authenticated keeps EXECUTE because owner/admin row
-- policies still call the function.
-- is_admin stays SECURITY DEFINER so it can read profiles.role without
-- recursing into profiles RLS.


drop policy if exists rebate_programs_read on public.rebate_programs;
create policy rebate_programs_read
  on public.rebate_programs
  for select
  to anon, authenticated
  using (is_published);

drop policy if exists rebate_rules_read on public.rebate_rules;
create policy rebate_rules_read
  on public.rebate_rules
  for select
  to anon, authenticated
  using (
    is_active
    and exists (
      select 1
      from public.rebate_programs as rp
      where rp.id = program_id
        and rp.is_published
    )
  );

drop policy if exists measure_benchmarks_read on public.measure_benchmarks;
create policy measure_benchmarks_read
  on public.measure_benchmarks
  for select
  to anon, authenticated
  using (is_active);

revoke all on function public.is_admin() from public;
revoke execute on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

