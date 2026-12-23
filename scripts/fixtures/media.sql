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
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert not exists(select from public.gallery_media());
  assert not exists(select from public.gallery_prints());
  assert not exists(select from storage.objects);
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
insert into storage.objects select 'sidenotes-private',id::text||'/shared' from public.media;
update public.media set visibility='public',caption='Weekend';
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert (select count(*) from public.gallery_media())=1;
  assert exists(select from public.gallery_prints() where caption='Weekend');
  assert (select count(*) from storage.objects)=1;
  assert not exists(select from storage.objects where name like '%/original');
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
update public.media set visibility='private';
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert not exists(select from public.gallery_media());
  assert not exists(select from public.gallery_prints());
  assert not exists(select from storage.objects);
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare asset uuid; note uuid; copy_id uuid; root uuid; permalink text;
begin
  select id into strict asset from public.media;
  select id into strict root from public.nodes where parent_id is null;
  permalink := public.save_draft_with_media(null,root,'Attached','Text',current_date,'{}','public','standard',false,array[asset]);
  select node_id into strict note from public.entries where slug=permalink;
  perform set_config('test.attached',note::text,true);
  assert exists(select from public.entry_attachments(note) where id=asset);
  copy_id := public.copy_archive_item(note,root);
  assert exists(select from public.entry_attachments(copy_id) where id=asset);
  update public.entries set published_metadata=draft_metadata,published_content=draft_content,
    status='published',published_at=now() where node_id=note;
  perform public.save_draft_with_media(note,null,'Attached','Edit',current_date,'{}','public','standard',false,'{}');
  perform public.apply_archive_selection(array[copy_id],root,'trash');
  begin
    perform public.remove_unused_media(asset);
    assert false;
  exception when sqlstate 'PT409' then null;
  end;
end $$;
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert not exists(select from public.entry_media_blocks(current_setting('test.attached')::uuid));
  assert not exists(select from public.entry_attachments(current_setting('test.attached')::uuid));
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
update public.media set visibility='public';
set local request.jwt.claim.sub='';
set local role anon;
do $$ begin
  assert exists(select from public.entry_media_blocks(current_setting('test.attached')::uuid) where slot=0 and caption='Weekend');
  assert exists(select from public.entry_attachments(current_setting('test.attached')::uuid));
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
update public.entries set published_metadata=draft_metadata where node_id=current_setting('test.attached')::uuid;
do $$ begin
  perform public.remove_unused_media((select id from public.media));
  assert false;
exception when sqlstate 'PT409' then null;
end $$;
update public.entries set draft_metadata=draft_metadata-'media' where draft_metadata ? 'media';
do $$ begin
  assert public.remove_unused_media((select id from public.media));
end $$;
rollback;
