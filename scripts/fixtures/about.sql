begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$ declare photo uuid:=gen_random_uuid(); blocks jsonb;
begin
  insert into public.media(id,original_name,storage_key,thumbnail_key,mime_type,width,height,size_bytes)
    values(photo,'portrait.png',photo||'/original',photo||'/thumb.webp','image/png',40,40,1200);
  blocks:='[{"type":"Bio","text":"Hello","hidden":false},{"type":"Education","text":"Hidden","hidden":true}]'::jsonb ||
    jsonb_build_array(jsonb_build_object('type','Photo','photo',photo,'hidden',false));
  assert public.save_about(blocks,0,false)=1;
  begin perform public.save_about(blocks,1,true); assert false;
  exception when sqlstate 'PT422' then null; end;
  update public.media set visibility='public' where id=photo;
  assert public.save_about(blocks,1,true)=2;
  assert jsonb_array_length(public.read_about()->'published')=2;
  begin perform public.save_about(blocks,1,true); assert false;
  exception when sqlstate 'PT409' then null; end;
  assert public.save_about('[{"type":"Bio","text":"Secret","hidden":false}]',2,false)=3;
  update public.media set visibility='private' where id=photo;
  begin perform public.remove_unused_media(photo); assert false;
  exception when sqlstate 'PT409' then null; end;
end $$;
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert public.read_about()='{"published":[{"type":"Bio","text":"Hello","hidden":false}]}'::jsonb;
  assert not has_function_privilege('anon','public.save_about(jsonb,integer,boolean)','execute');
end $$;
rollback;
