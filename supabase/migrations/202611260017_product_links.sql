begin;
-- Existing rows have no external link; identity, prices and expense snapshots stay intact.
alter table public.products add column product_url text;
alter table public.products add constraint products_product_url_valid check (
  product_url is null or (
    char_length(product_url) between 1 and 2048
    and product_url ~* '^https?://[^/?#@[:space:]]+([/?#].*)?$'
    and product_url !~ '[[:space:][:cntrl:]]'
    and position(chr(92) in product_url)=0
  )
);
grant insert(product_url), update(product_url) on public.products to authenticated;

-- All writes still use the current membership, completed-product and tag guards.
create or replace function public.save_product_tags(p_workspace_id uuid, p_product_id text, p_name text, p_description text,
  p_price numeric, p_category_id uuid, p_tag_ids uuid[], p_quantity integer, p_product_url text) returns text
language plpgsql security invoker set search_path = '' as $$
declare saved_id text; existing public.products;
begin
  perform public.workspace_write_access(p_workspace_id);
  perform public.check_tag_filter(p_workspace_id, p_tag_ids);
  if p_product_id is null then
    insert into public.products(workspace_id, category_id, name, description, price, quantity, product_url)
    values(p_workspace_id,p_category_id,p_name,p_description,p_price,p_quantity,nullif(btrim(p_product_url),'')) returning id into saved_id;
  else
    select * into existing from public.products where workspace_id=p_workspace_id and id=p_product_id for update;
    if not found then raise exception 'Product unavailable' using errcode='42501'; end if;
    if existing.status='completed' then raise exception 'Completed products can only be deleted' using errcode='23514'; end if;
    saved_id := existing.id;
    if (existing.category_id,existing.name,existing.description,existing.price,existing.quantity,existing.product_url) is distinct from (p_category_id,p_name,p_description,p_price,p_quantity,nullif(btrim(p_product_url),'')) then
      update public.products set category_id=p_category_id,name=p_name,description=p_description,price=p_price,quantity=p_quantity,product_url=nullif(btrim(p_product_url),'')
      where workspace_id=p_workspace_id and id=saved_id;
    end if;
  end if;
  delete from public.product_tags where workspace_id=p_workspace_id and product_id=saved_id and not(tag_id=any(p_tag_ids));
  insert into public.product_tags(workspace_id,product_id,tag_id)
    select p_workspace_id,saved_id,q.id from (select distinct unnest(p_tag_ids) id) q
    where not exists(select 1 from public.product_tags pt where pt.workspace_id=p_workspace_id and pt.product_id=saved_id and pt.tag_id=q.id);
  return saved_id;
end; $$;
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
      insert into public.categories(workspace_id,name) values(p_workspace_id,p_payload->>'name') returning to_jsonb(categories.*) into entity;
    else
      update public.categories set name=p_payload->>'name' where id=cid and workspace_id=p_workspace_id returning to_jsonb(categories.*) into entity;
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
-- Compatibility overload preserves the URL when an old client edits other fields.
create or replace function public.save_product_tags(p_workspace_id uuid,p_product_id text,p_name text,p_description text,p_price numeric,p_category_id uuid,p_tag_ids uuid[],p_quantity integer) returns text
language sql security invoker set search_path='' as $$
 select public.save_product_tags(p_workspace_id,p_product_id,p_name,p_description,p_price,p_category_id,p_tag_ids,p_quantity,
   (select p.product_url from public.products p where p.workspace_id=p_workspace_id and p.id=p_product_id));
$$;
revoke all on function public.save_product_tags(uuid,text,text,text,numeric,uuid,uuid[],integer,text) from public,anon;
grant execute on function public.save_product_tags(uuid,text,text,text,numeric,uuid,uuid[],integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
