begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare first_id uuid:=gen_random_uuid(); second_id uuid:=gen_random_uuid(); post uuid; permalink text;
begin
  insert into public.media(id,original_name,storage_key,thumbnail_key,mime_type,size_bytes,width,height,visibility)
    select x,'cover.jpg',x||'/original',x||'/thumb.webp','image/jpeg',1024,30,30,'public'
    from unnest(array[first_id,second_id]) x;
  permalink:=public.save_rich_entry(null,(select id from public.nodes where parent_id is null),
    'Test blog','Blog text',current_date,array['notes'],'public','standard',true,array[first_id,second_id],
    jsonb_build_object('type','doc','content',jsonb_build_array(
      jsonb_build_object('type','mediaBlock','attrs',jsonb_build_object('id',second_id,'cover',true)))));
  select node_id into strict post from public.entries where slug=permalink;
  assert (select cover_id from public.blog_covers() where id=post)=second_id;
  update public.entries set published_metadata=draft_metadata,published_content='{"text":"Blog text","document":{"type":"doc","content":[{"type":"photoRow","content":[{"type":"mediaBlock","attrs":{"cover":true,"slot":1}}]}]}}',
    status='published',published_at=now(),draft_content='{"text":"Secret"}' where node_id=post;
  assert (select cover_id from public.blog_covers() where id=post)=first_id;
  perform set_config('test.post',post::text,true);
  perform set_config('test.first',first_id::text,true);
  perform set_config('test.second',second_id::text,true);
end $$;
set local request.jwt.claim.sub='';
set local role anon;
do $$ declare post uuid:=current_setting('test.post')::uuid;
begin
  assert (select cover_id from public.blog_covers() where id=post)=current_setting('test.second')::uuid;
  assert (select count(*) from public.side_notes_feed(true) where id=post and blog and body='Blog text')=1;
  assert (select count(*) from public.public_archive_index() where id=post)=1;
end $$;
reset role;
update public.media set visibility='private' where id=current_setting('test.second')::uuid;
set local role anon;
do $$ begin
  assert (select cover_id from public.blog_covers() where id=current_setting('test.post')::uuid)=current_setting('test.first')::uuid;
end $$;
rollback;
