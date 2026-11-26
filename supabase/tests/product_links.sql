-- Exercise the real save/receipt/RLS path; leave no fixtures in the database.
begin;
insert into auth.users(id,email) values
('03200000-0000-4000-8000-000000000001','owner032@example.invalid'),
('03200000-0000-4000-8000-000000000002','member032@example.invalid'),
('03200000-0000-4000-8000-000000000003','other032@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"03200000-0000-4000-8000-000000000001"}',true);
select * from public.ensure_personal_workspace();
select set_config('test.w032',(select workspace_id::text from public.workspace_members limit 1),true);
select set_config('test.c032',(select id::text from public.categories limit 1),true);
reset role;
insert into public.workspace_members(workspace_id,user_id,role) values(current_setting('test.w032')::uuid,'03200000-0000-4000-8000-000000000002','member');
set local role authenticated;

do $$ declare w uuid:=current_setting('test.w032')::uuid; c uuid:=current_setting('test.c032')::uuid;
  p text; q text; k uuid:=gen_random_uuid(); payload jsonb; response jsonb; invalid text;
begin
  payload:=jsonb_build_object('name','Linked product','description','','price',10,'quantity',2,'category_id',c,'tag_ids','[]'::jsonb,'product_url','https://example.com/item?size=2#details');
  response:=public.apply_operation(w,k,'save_product',payload);
  p:=response->'product'->>'id';
  if p !~ '^[0-9a-f]{64}$' or response->'product'->>'product_url'<>payload->>'product_url' then raise exception 'URL or SHA256 identity lost'; end if;
  perform public.apply_operation(w,k,'save_product',payload);
  if (select count(*) from public.products where id=p)<>1 then raise exception 'Retry duplicated a product'; end if;
  if public.filtered_products(w,c,'{}')->0->>'product_url'<>payload->>'product_url' then raise exception 'URL missing from snapshot'; end if;
  begin
    perform public.apply_operation(w,k,'save_product',payload||jsonb_build_object('product_url','https://example.com/changed'));
    raise exception 'Retry accepted changed URL';
  exception when invalid_parameter_value then null; end;

  -- Older RPCs/payloads preserve the link while editing other fields.
  perform public.save_product_tags(w,p,'Legacy edit','',10,c,'{}',2);
  perform public.apply_operation(w,gen_random_uuid(),'save_product',(payload-'product_url')||jsonb_build_object('id',p));
  if (select product_url from public.products where id=p)<>payload->>'product_url' then raise exception 'Legacy edit removed URL'; end if;
  q:=public.save_product_tags(w,null,'Without a link','',1,c,'{}');
  if (select product_url from public.products where id=q) is not null then raise exception 'URL should be optional'; end if;

  -- A member can replace and clear links without changing the original author.
  perform set_config('request.jwt.claims','{"sub":"03200000-0000-4000-8000-000000000002"}',true);
  perform public.apply_operation(w,gen_random_uuid(),'save_product',payload||jsonb_build_object('id',p,'product_url','http://example.com/replaced'));
  if not exists(select 1 from public.products where id=p and product_url='http://example.com/replaced' and created_by='03200000-0000-4000-8000-000000000001') then raise exception 'Shared edit lost URL or author'; end if;
  perform public.apply_operation(w,gen_random_uuid(),'save_product',payload||jsonb_build_object('id',p,'product_url',''));
  if (select product_url from public.products where id=p) is not null then raise exception 'Blank URL was not cleared'; end if;
  perform public.apply_operation(w,gen_random_uuid(),'save_product',payload||jsonb_build_object('id',p,'product_url',null));

  -- Direct writes must reject unsafe links even if client validation is bypassed.
  foreach invalid in array array['javascript:alert(1)','data:text/html,test','//example.com','https://','https:///example.com','https://user:pass@example.com','https://example.com/a b',E'https://example.com/\nitem','https://example.com/'||chr(92)||'item',repeat('x',2049)] loop
    begin
      update public.products set product_url=invalid where id=p;
      raise exception 'Unsafe direct URL accepted: %',invalid;
    exception when check_violation then null; end;
  end loop;
  begin
    perform public.apply_operation(w,gen_random_uuid(),'save_product',payload||jsonb_build_object('id',p,'product_url',123));
    raise exception 'Non-string URL accepted';
  exception when invalid_parameter_value then null; end;
  update public.products set status='completed' where id=p;
  begin
    update public.products set product_url='https://example.com/frozen' where id=p;
    raise exception 'Completed URL changed';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claims','{"sub":"03200000-0000-4000-8000-000000000003"}',true);
  if exists(select 1 from public.products where id in(p,q)) then raise exception 'Outsider read a product URL'; end if;
  begin
    perform public.apply_operation(w,gen_random_uuid(),'save_product',payload||jsonb_build_object('id',q));
    raise exception 'Outsider changed a URL';
  exception when insufficient_privilege then null; end;
end; $$;
rollback;
