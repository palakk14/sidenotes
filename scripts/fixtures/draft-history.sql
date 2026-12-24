begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare a jsonb; b jsonb; note uuid; prior uuid; token uuid:=gen_random_uuid();
begin
  a:=public.save_versioned_draft(null,(select id from public.nodes where parent_id is null),'New','First',current_date,'{}','private','standard',false,'{}',null,null,true,token);
  note:=(a->>'id')::uuid;
  begin
    perform public.save_versioned_draft(null,null,'New','First',current_date,'{}','private','standard',false,'{}',null,null,true,token);
    assert false;
  exception when sqlstate 'PT409' then null; end;
  b:=public.save_versioned_draft(note,null,'Two','Second',current_date,'{}','public','standard',false,'{}',null,(a->>'version')::timestamptz,true,token);
  assert (select visibility from public.nodes where id=note)='private';
  begin
    perform public.save_versioned_draft(note,null,'Old','Stale',current_date,'{}','private','standard',false,'{}',null,(a->>'version')::timestamptz,false,token);
    assert false;
  exception when sqlstate 'PT409' then null; end;
  select id into strict prior from public.draft_history(note) where excerpt='First';
  b:=public.save_versioned_draft(note,null,null,null,null,null,null,null,false,null,null,(b->>'version')::timestamptz,false,null,prior);
  assert (select draft_content->>'text' from public.entries where node_id=note)='First';
  assert exists(select from public.draft_history(note) where excerpt='Second');
  for i in 1..22 loop
    b:=public.save_versioned_draft(note,null,'Edit',i::text,current_date,'{}','private','standard',false,'{}',null,(b->>'version')::timestamptz,true,token);
  end loop;
  assert (select count(*) from public.draft_history(note))=20;
  assert not has_function_privilege('anon','public.draft_history(uuid)','execute');
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  assert not exists(select from public.draft_history(note));
end $$;
rollback;
