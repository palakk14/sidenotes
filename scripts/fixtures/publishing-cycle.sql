-- Recheck both visitor surfaces after moving, trashing and restoring a revised post.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare outer_id uuid; inner_id uuid; note uuid;
begin
  insert into public.nodes(parent_id,name,kind,visibility)
    select id,'Journey','folder','public' from public.nodes where parent_id is null returning id into outer_id;
  insert into public.nodes(parent_id,name,kind,visibility)
    values(outer_id,'Inside','folder','public') returning id into inner_id;
  perform public.save_entry_draft(null,inner_id,'Lifecycle','Published story',current_date,array['visible'],'public','standard',false);
  select id into strict note from public.nodes where parent_id=inner_id;
  perform set_config('test.note',note::text,true);
  assert not exists(select from public.public_archive_index() where id=note);
  update public.entries set status='published',published_at=now(),published_content=draft_content,
    published_metadata=draft_metadata where node_id=note;
  perform public.save_entry_draft(note,null,'Secret title','Secret text',current_date,array['secret'],'public','standard',false);
  perform public.apply_archive_selection(array[note],inner_id,'move',outer_id);
  assert exists(select from public.archive_search_metadata(true) where id=note and body='Secret text');
  perform public.apply_archive_selection(array[note],outer_id,'trash');
end $$;
set local request.jwt.claim.sub = '';
set local role anon;
do $$
declare note uuid := current_setting('test.note')::uuid;
begin
  assert not exists(select from public.archive_search_metadata(true) where id=note);
  assert not exists(select from public.side_notes_feed(false) where id=note);
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
update public.nodes set deleted_at=null,deleted_batch_id=null,original_parent_id=null
where id=current_setting('test.note')::uuid;
set local request.jwt.claim.sub = '';
set local role anon;
do $$
declare note uuid := current_setting('test.note')::uuid;
begin
  assert exists(select from public.side_notes_feed(false) where id=note and folder='Journey'
    and title='Lifecycle' and body='Published story');
  assert exists(select from public.archive_search_metadata(true) where id=note
    and tags='["visible"]'::jsonb and body='Published story');
  assert exists(select from public.public_archive_index() where id=note and name='Lifecycle');
end $$;
rollback;
