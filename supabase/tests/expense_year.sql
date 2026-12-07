-- Exercise Kyiv month/year boundaries, archived rows, tag OR semantics and RLS.
begin;
insert into auth.users(id, email) values
  ('01910000-0000-4000-8000-000000000001', 'year-owner@example.invalid'),
  ('01910000-0000-4000-8000-000000000002', 'year-member@example.invalid'),
  ('01910000-0000-4000-8000-000000000003', 'year-outsider@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"01910000-0000-4000-8000-000000000001"}', true);
select set_config('test.year_workspace', workspace_id::text, true) from public.ensure_personal_workspace();
reset role;

insert into public.workspace_members(workspace_id, user_id, role)
values (current_setting('test.year_workspace')::uuid, '01910000-0000-4000-8000-000000000002', 'member');

do $$
declare
  workspace uuid := current_setting('test.year_workspace')::uuid;
  owner_id uuid := '01910000-0000-4000-8000-000000000001';
  first_tag uuid := '01910000-0000-4000-8000-000000000004';
  second_tag uuid := '01910000-0000-4000-8000-000000000005';
  category uuid;
begin
  select id into strict category from public.categories where workspace_id = workspace;
  insert into public.tags(id, workspace_id, name, color, created_by) values
    (first_tag, workspace, 'First', '#123456', owner_id),
    (second_tag, workspace, 'Second', '#654321', owner_id);
  insert into public.expenses(workspace_id, product_id, name, category_id, category_name, amount, occurred_at, created_by, tags, archived) values
    (workspace, repeat('a', 64), 'Prior year', category, 'History', 20, '2025-12-31 21:59:59+00', owner_id, '[]', true),
    (workspace, repeat('b', 64), 'Kyiv New Year', category, 'History', 1.23, '2025-12-31 22:00:00+00', owner_id,
      jsonb_build_array(jsonb_build_object('id', first_tag), jsonb_build_object('id', second_tag)), true),
    (workspace, repeat('c', 64), 'Kyiv February', category, 'History', 4.56, '2026-01-31 22:00:00+00', owner_id, '[]', true),
    (workspace, repeat('d', 64), 'Next year', category, 'History', 30, '2026-12-31 22:00:00+00', owner_id,
      jsonb_build_array(jsonb_build_object('id', second_tag)), true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"01910000-0000-4000-8000-000000000002"}', true);
do $$
declare
  workspace uuid := current_setting('test.year_workspace')::uuid;
  totals jsonb;
begin
  totals := public.expense_year(workspace, 2026, '{}');
  if jsonb_array_length(totals) <> 12 or totals->0->>'month' <> '2026-01'
    or (totals->0->>'total')::numeric <> 1.23 or (totals->1->>'total')::numeric <> 4.56
    or totals->11->>'month' <> '2026-12' or (totals->11->>'total')::numeric <> 0 then
    raise exception 'Unexpected annual totals %', totals;
  end if;

  totals := public.expense_year(workspace, 2026, array['01910000-0000-4000-8000-000000000004', '01910000-0000-4000-8000-000000000005']::uuid[]);
  if (totals->0->>'total')::numeric <> 1.23 or (totals->1->>'total')::numeric <> 0 then
    raise exception 'Annual tags omitted or double counted a purchase %', totals;
  end if;

  perform set_config('request.jwt.claims', '{"sub":"01910000-0000-4000-8000-000000000003"}', true);
  begin
    perform public.expense_year(workspace, 2026, '{}');
    raise exception 'Outsider read annual totals';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
