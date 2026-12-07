begin;

-- Active workspace members manage shared categories; the write guard serializes
-- against removal from the workspace. Existing column grants retain authorship.
alter policy categories_update on public.categories
  using (public.workspace_write_access(workspace_id))
  with check (public.workspace_write_access(workspace_id));

alter policy categories_delete on public.categories
  using (public.workspace_write_access(workspace_id));

commit;
