begin;

-- Support reapplying the migration after the function was created in the SQL editor.
-- Return calendar totals with the same permissions and tag semantics as a monthly read.
create or replace function public.expense_year(p_workspace_id uuid, p_year integer, p_tag_ids uuid[])
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  first_day date;
  result jsonb;
begin
  perform public.check_tag_filter(p_workspace_id, p_tag_ids);
  if p_year is null or p_year not between 1000 and 9999 then
    raise exception 'Expected a calendar year' using errcode = '22023';
  end if;
  first_day := make_date(p_year, 1, 1);

  with totals as (
    select extract(month from e.occurred_at at time zone 'Europe/Kyiv')::integer as month_number,
           sum(e.amount) as total
    from public.expenses e
    where e.workspace_id = p_workspace_id
      and e.occurred_at >= (first_day::timestamp at time zone 'Europe/Kyiv')
      and e.occurred_at < ((first_day + interval '1 year') at time zone 'Europe/Kyiv')
      and (cardinality(p_tag_ids) = 0 or exists (
        select 1 from jsonb_array_elements(e.tags) tag where (tag->>'id')::uuid = any(p_tag_ids)
      ))
    group by 1
  )
  select jsonb_agg(jsonb_build_object(
    'month', to_char(make_date(p_year, months.number, 1), 'YYYY-MM'),
    'total', coalesce(totals.total, 0)
  ) order by months.number) into result
  from generate_series(1, 12) as months(number)
  left join totals on totals.month_number = months.number;

  return result;
end;
$$;

revoke all on function public.expense_year(uuid, integer, uuid[]) from public, anon;
grant execute on function public.expense_year(uuid, integer, uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
