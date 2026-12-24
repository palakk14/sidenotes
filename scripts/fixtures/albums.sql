begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$ declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); album uuid; payload jsonb;
begin
  insert into public.media(id,original_name,storage_key,thumbnail_key,mime_type,size_bytes,width,height,visibility)
    select x,'photo.jpg',x||'/original',x||'/thumb.webp','image/jpeg',1024,30,30,
      case when x=a then 'public' else 'private' end from unnest(array[a,b]) x;
  assert public.gallery_selection()='[]'::jsonb;
  perform public.set_gallery_selection(array[b,a], '{}');
  assert public.gallery_selection()#>>'{0,id}'=b::text;
  assert jsonb_array_length(public.gallery_selection(true))=1;
  begin perform public.set_gallery_selection('{}','{}'); assert false;
  exception when sqlstate 'PT409' then null; end;
  begin perform public.set_gallery_selection(array[a,a],array[b,a]); assert false;
  exception when sqlstate 'PT400' then null; end;
  payload:=jsonb_build_object('operation','save','name','Trip','photos',array[a,b],'cover',b,'position',1,'visibility','public');
  album:=public.edit_gallery_album(payload);
  perform public.edit_gallery_album(payload || '{"name":"Secret","visibility":"private","photos":[],"cover":null}');
  assert public.gallery_albums()#>>'{0,name}'='Secret';
  perform public.edit_gallery_album(payload || jsonb_build_object('id',album,'version',1,'name','Travel','photos',array[b,a]));
  assert public.gallery_albums()#>>'{0,name}'='Travel';
  assert public.gallery_albums()#>>'{0,photos,0}'=b::text;
  begin perform public.remove_unused_media(a); assert false;
  exception when sqlstate 'PT409' then null; end;
  perform set_config('test.album',album::text,true);
  perform set_config('test.visible',a::text,true);
end $$;
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert jsonb_array_length(public.gallery_selection())=1;
  assert public.gallery_selection()#>>'{0,id}'=current_setting('test.visible');
  assert not has_function_privilege('anon','public.set_gallery_selection(uuid[],uuid[])','execute');
  assert jsonb_array_length(public.gallery_albums())=1;
  assert jsonb_array_length(public.gallery_albums()#>'{0,photos}')=1;
  assert public.gallery_albums()#>>'{0,cover}'=current_setting('test.visible');
  assert not has_function_privilege('anon','public.edit_gallery_album(jsonb)','execute');
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$ begin
  begin perform public.edit_gallery_album(jsonb_build_object('id',current_setting('test.album'),'version',1,'operation','delete')); assert false;
  exception when sqlstate 'PT409' then null; end;
  perform public.edit_gallery_album(jsonb_build_object('id',current_setting('test.album'),'version',2,'operation','delete'));
  assert (select count(*) from public.media)=2;
end $$;
rollback;
