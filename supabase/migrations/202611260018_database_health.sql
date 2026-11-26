begin;
-- A real, read-only database probe: no application rows or privileged credentials.
create function public.shopik_health() returns boolean
language sql stable security invoker set search_path='' as $$
  select pg_catalog.to_regclass('public.products') is not null;
$$;
revoke all on function public.shopik_health() from public;
grant execute on function public.shopik_health() to anon,authenticated;
notify pgrst,'reload schema';
commit;
