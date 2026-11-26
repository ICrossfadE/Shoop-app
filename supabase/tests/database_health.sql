begin;
-- The public probe reveals only availability and grants no business-data access.
set local role anon;
do $$ begin
  if public.shopik_health() is distinct from true then raise exception 'Database health probe failed'; end if;
  if has_table_privilege(current_user,'public.products','SELECT') then raise exception 'Probe must not grant anonymous product access'; end if;
end; $$;
reset role;
set local role authenticated;
do $$ begin
  if public.shopik_health() is distinct from true then raise exception 'Authenticated health probe failed'; end if;
end; $$;
rollback;
