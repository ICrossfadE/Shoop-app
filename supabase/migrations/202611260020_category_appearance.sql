begin;

-- Null preferences preserve the appearance of categories created by older clients.
alter table public.categories
  add column color text constraint categories_color_valid check (color ~ '^#[0-9A-Fa-f]{6}$'),
  add column icon text constraint categories_icon_valid check (icon in (
    'basket', 'sparkles', 'heart', 'package', 'tag', 'wallet',
    'apple', 'carrot', 'meat', 'fish', 'egg', 'bread', 'milk', 'cup',
    'bottle', 'cookie', 'home', 'shirt', 'pill', 'paw', 'tools',
    'device-mobile', 'gift', 'plant', 'book', 'car'
  ));
grant insert(color, icon), update(color, icon) on public.categories to authenticated;

-- Keep appearance changes in the existing transaction with the operation receipt.
create or replace function public.apply_operation(p_workspace_id uuid,p_operation_id uuid,p_kind text,p_payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare receipt shopik_private.operation_receipts; result jsonb; pid text; cid uuid; tids uuid[]; entity jsonb;
begin
  perform public.workspace_write_access(p_workspace_id);
  if auth.uid() is null or not public.is_workspace_member(p_workspace_id) then raise exception 'Workspace access denied' using errcode='42501'; end if;
  if p_operation_id is null then raise exception 'Operation key required' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||p_workspace_id::text||p_operation_id::text,0));
  select * into receipt from shopik_private.operation_receipts where user_id=auth.uid() and workspace_id=p_workspace_id and operation_id=p_operation_id;
  if found then
    if receipt.kind<>p_kind or receipt.payload_hash<>encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') then raise exception 'Operation key reused with different input' using errcode='22023'; end if;
    if receipt.response ? 'product_id' then
      pid := receipt.response->>'product_id';
      select to_jsonb(p)||jsonb_build_object('tags',public.product_tag_list(p_workspace_id,p.id)) into entity
        from public.products p where p.id=pid and p.workspace_id=p_workspace_id;
      if entity is null then return jsonb_build_object('deleted',pid); end if;
      return jsonb_build_object('product',entity,'author',public.product_authors_for_ids(p_workspace_id,array[pid])->0);
    end if;
    return receipt.response;
  end if;
  if p_kind='save_product' then
    select coalesce(array_agg(value::uuid),'{}') into tids from jsonb_array_elements_text(p_payload->'tag_ids');
    -- Omitted URL preserves links for older deployed clients and retained retry payloads.
    if p_payload ? 'product_url' then
      if jsonb_typeof(p_payload->'product_url') not in ('string','null') then
        raise exception 'Invalid product URL' using errcode='22023';
      end if;
      pid := public.save_product_tags(p_workspace_id,p_payload->>'id',p_payload->>'name',p_payload->>'description',(p_payload->>'price')::numeric,(p_payload->>'category_id')::uuid,tids,coalesce((p_payload->>'quantity')::integer,1),p_payload->>'product_url');
    else
      pid := public.save_product_tags(p_workspace_id,p_payload->>'id',p_payload->>'name',p_payload->>'description',(p_payload->>'price')::numeric,(p_payload->>'category_id')::uuid,tids,coalesce((p_payload->>'quantity')::integer,1));
    end if;
    select to_jsonb(p)||jsonb_build_object('tags',public.product_tag_list(p_workspace_id,p.id)) into entity from public.products p where p.id=pid and p.workspace_id=p_workspace_id;
    result := jsonb_build_object('product',entity,'author',public.product_authors_for_ids(p_workspace_id,array[pid])->0);
  elsif p_kind='complete_product' then
    pid := p_payload->>'id';
    perform 1 from public.products where id=pid and workspace_id=p_workspace_id for update;
    if not found then raise exception 'Product unavailable' using errcode='42501'; end if;
    update public.products set status='completed' where id=pid and workspace_id=p_workspace_id and status<>'completed';
    select to_jsonb(p)||jsonb_build_object('tags',public.product_tag_list(p_workspace_id,p.id)) into entity from public.products p where p.id=pid and p.workspace_id=p_workspace_id;
    result := jsonb_build_object('product',entity);
  elsif p_kind='delete_product' then
    pid := p_payload->>'id';
    delete from public.products where id=pid and workspace_id=p_workspace_id returning id into pid;
    if pid is null then raise exception 'Product unavailable' using errcode='42501'; end if;
    result := jsonb_build_object('deleted',pid);
  elsif p_kind='save_category' then
    cid := (p_payload->>'id')::uuid;
    if cid is null then
      insert into public.categories(workspace_id,name,color,icon)
      values(p_workspace_id,p_payload->>'name',p_payload->>'color',p_payload->>'icon')
      returning to_jsonb(categories.*) into entity;
    else
      -- Name-only requests from older clients leave both preferences intact.
      update public.categories set
        name=p_payload->>'name',
        color=case when p_payload ? 'color' then p_payload->>'color' else color end,
        icon=case when p_payload ? 'icon' then p_payload->>'icon' else icon end
      where id=cid and workspace_id=p_workspace_id returning to_jsonb(categories.*) into entity;
    end if;
    if entity is null then raise exception 'Category unavailable' using errcode='42501'; end if;
    result := jsonb_build_object('category',entity);
  elsif p_kind='delete_category' then
    delete from public.categories where id=(p_payload->>'id')::uuid and workspace_id=p_workspace_id returning id into cid;
    if cid is null then raise exception 'Category unavailable' using errcode='42501'; end if;
    result := jsonb_build_object('deleted',cid);
  elsif p_kind='delete_tag' then
    perform public.delete_workspace_tag(p_workspace_id,(p_payload->>'id')::uuid);
    result := jsonb_build_object('deletedTag',p_payload->>'id');
  elsif p_kind='create_tag' then
    insert into public.tags(workspace_id,name,color) values(p_workspace_id,p_payload->>'name',p_payload->>'color') returning to_jsonb(tags.*) into entity;
    result := jsonb_build_object('tag',entity);
  else raise exception 'Invalid operation kind' using errcode='22023'; end if;
  insert into shopik_private.operation_receipts(workspace_id,operation_id,kind,payload_hash,response) values(p_workspace_id,p_operation_id,p_kind,encode(sha256(convert_to(p_payload::text,'UTF8')),'hex'),case when result ? 'product' then jsonb_build_object('product_id',pid) else result end);
  return result;
end; $$;

notify pgrst,'reload schema';
commit;
