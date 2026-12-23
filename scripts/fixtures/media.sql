begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into sidenotes_private.owner_config(user_id) select id from auth.users where id::text like '%1';
do $$ begin
  assert exists(select from storage.buckets where id='sidenotes-private' and public=false);
  assert not has_table_privilege('anon','public.media','select');
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
insert into public.media(id,original_name,storage_key,mime_type,size_bytes)
  select id,'track.mp3',id::text||'/original','audio/mpeg',1200 from (select gen_random_uuid() id) x;
insert into storage.objects select 'sidenotes-private',storage_key from public.media;
do $$ begin
  assert (select count(*) from public.media)=1;
  assert (select count(*) from storage.objects)=1;
end $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ begin
  assert not exists(select from public.media);
  assert not exists(select from storage.objects);
  begin
    insert into public.media(id,original_name,storage_key,mime_type,size_bytes)
      select id,'track.mp3',id::text||'/original','audio/mpeg',1200 from (select gen_random_uuid() id) x;
    assert false;
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$ begin
  assert not exists(select from public.gallery_media());
  assert not exists(select from storage.objects);
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
insert into storage.objects select 'sidenotes-private',id::text||'/shared' from public.media;
update public.media set visibility='public';
set local role anon;
do $$ begin
  assert (select count(*) from public.gallery_media())=1;
  assert (select count(*) from storage.objects)=1;
  assert not exists(select from storage.objects where name like '%/original');
end $$;
set local role authenticated;
update public.media set visibility='private';
set local role anon;
do $$ begin
  assert not exists(select from public.gallery_media());
  assert not exists(select from storage.objects);
end $$;
rollback;
