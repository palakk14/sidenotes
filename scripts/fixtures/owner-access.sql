-- Local fixtures only, rolled back after every run.
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ begin
  assert not sidenotes_private.is_owner();
  assert not exists (select from public.nodes);
end $$;
reset role;
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
do $$
declare note uuid;
begin
  assert sidenotes_private.is_owner();
  assert (select count(*) from public.nodes) = 13;
  insert into public.nodes(parent_id,name,kind)
    select id,'Private note','entry' from public.nodes where parent_id is null returning id into note;
  insert into public.entries(node_id,slug) values (note,'private-note');
  update public.entries set draft_content='{"text":"test"}' where node_id=note;
  assert exists(select from public.read_side_notes() where slug='private-note' and body='test' and not published);
  assert (select draft_content->>'text' from public.entries where node_id=note) = 'test';
  perform public.save_entry_draft(null,(select id from public.nodes where parent_id is null),
    'My draft','First','2026-12-19',array['notes'],'private','standard',false);
  select id into strict note from public.nodes where name='My draft';
  perform public.save_entry_draft(note,null,'Revised','Second','2026-12-20',array['life'],'public','standard',false);
  assert exists(select from public.entries where node_id=note and status='draft' and
    draft_content->>'text'='Second' and entry_date='2026-12-20' and draft_metadata->'tags'='["life"]'::jsonb);
  assert not exists(select from public.public_archive_index() where id=note);
  update public.entries set status='published',published_at=now(),published_metadata=draft_metadata,
    published_content=draft_content where node_id=note;
  perform public.save_entry_draft(note,null,'Secret edits','Third','2026-12-22',array['draft'],'public','standard',false);
  assert exists(select from public.entries where node_id=note and published_content->>'text'='Second'
    and published_metadata->>'title'='Revised' and entry_date='2026-12-20');
  insert into storage.objects values ('sidenotes-private','sample.jpg');
  assert (select count(*) from storage.objects) = 1;
  begin
    insert into storage.objects values ('other','sample.jpg');
    assert false;
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin
  assert not sidenotes_private.is_owner();
  assert not exists (select from public.nodes);
  assert not exists (select from public.entries);
  assert not exists (select from storage.objects);
  assert (select count(*) from public.sample_folders()) = 7;
  update public.entries set draft_content='{}';
  assert not exists(select from public.read_side_notes() where slug='private-note' and body='test' and not published);
  assert not found;
  begin
    update sidenotes_private.owner_config set user_id=auth.uid();
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into public.nodes(name,kind) values ('Hidden','folder');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects values ('sidenotes-private','other.jpg');
    assert false;
  exception when insufficient_privilege then null; end;
end $$;

set local role anon;
set local request.jwt.claim.sub = '';
do $$ begin
  assert (select count(*) from public.sample_folders()) = 7;
  assert not exists (select from storage.objects);
  begin
    perform 1 from public.entries;
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into public.entries(node_id,slug) values (gen_random_uuid(),'blocked');
    assert false;
  exception when insufficient_privilege then null; end;
end $$;
rollback;

begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin
  begin
    perform public.clear_archive_trash('{}');
    assert false;
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  parent uuid := (select id from public.nodes where name='College');
  child uuid := (select id from public.nodes where name='First Year');
  note uuid;
  ids uuid[];
begin
  perform public.save_entry_draft(null,child,'Nested','Body',current_date,'{}','private','standard',false);
  select id into note from public.nodes where name='Nested';
  update public.nodes set deleted_at=now(),deleted_batch_id=gen_random_uuid() where id in (parent,child);
  begin
    perform public.clear_archive_trash(array[parent]);
    assert false;
  exception when sqlstate 'PT409' then null; end;
  assert exists(select from public.entries where node_id=note);
  select array_agg(id) into ids from public.nodes where id in (parent,note) or parent_id=parent;
  assert public.clear_archive_trash(ids)=cardinality(ids);
  assert not exists(select from public.entries where node_id=note);
  assert not exists(select from public.nodes where id=any(ids));
  assert exists(select from public.nodes where name='Personal');
  assert public.clear_archive_trash('{}')=0;
end $$;
rollback;

begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare parent uuid := (select id from public.nodes where parent_id is null);
begin
  perform public.save_entry_draft(null,parent,'Older','draft','2026-12-23','{}','public','standard',false);
  perform public.save_entry_draft(null,parent,'Newer','draft','2025-01-01','{}','public','standard',true);
  perform public.save_entry_draft(null,parent,'Unpublished','draft',current_date,'{}','public','standard',false);
  update public.entries set published_metadata=draft_metadata,published_content='{"text":"live"}',
    status='published',published_at=now()-case when is_blog then interval '1 hour' else interval '1 day' end
    where draft_metadata->>'title' in ('Older','Newer');
  assert (select title from public.side_notes_feed(true) limit 1)='Newer';
  assert (select count(*) from public.side_notes_feed(true))=2;
  assert not exists(select from public.side_notes_feed(true) where body='draft');
  update public.entries set pinned=true where draft_metadata->>'title'='Older';
  assert (select title from public.side_notes_feed(true) limit 1)='Older';
  update public.nodes set visibility='private' where name='Older';
end $$;
set local role anon;
set local request.jwt.claim.sub = '';
do $$ begin
  assert (select count(*) from public.side_notes_feed(true))=1;
  assert (select title='Newer' and body='live' from public.side_notes_feed(false));
end $$;
rollback;

begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin
  begin
    perform public.copy_archive_item(gen_random_uuid(),gen_random_uuid());
    assert false;
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  root uuid := (select id from public.nodes where parent_id is null);
  parent uuid := (select id from public.nodes where name='College');
  child uuid := (select id from public.nodes where name='First Year');
  note uuid;
  copied uuid;
  duplicate uuid;
begin
  perform public.save_entry_draft(null,child,'Journal','Original',current_date,array['travel'],'public','scrapbook',true);
  select id into note from public.nodes where name='Journal';
  update public.entries set pinned=true, published_at=now(),status='published',published_metadata=draft_metadata,
    published_content=draft_content,draft_content='{"text":"New edits","media":["image.jpg"]}' where node_id=note;
  update public.nodes set deleted_at=now(),deleted_batch_id=gen_random_uuid() where name='Second Year';
  begin
    perform public.copy_archive_item(parent,child);
    assert false;
  exception when sqlstate 'PT409' then null; end;
  copied := public.copy_archive_item(parent,root);
  assert (select count(*) from public.nodes where parent_id=copied)=1;
  select n.id into strict duplicate from public.nodes n join public.nodes f on f.id=n.parent_id
    where f.parent_id=copied and f.name='First Year' and n.name='Journal';
  assert duplicate<>note;
  assert exists(select from public.entries where node_id=duplicate and status='draft' and not pinned
    and draft_content->>'text'='New edits' and draft_content->'media'='["image.jpg"]' and is_blog
    and editor_type='scrapbook' and published_at is null and draft_metadata->'tags'='["travel"]');
  update public.entries set draft_content='{}' where node_id=duplicate;
  assert (select draft_content->>'text'='New edits' from public.entries where node_id=note);
  perform public.copy_archive_item(note,child);
  perform public.copy_archive_item(note,child);
  assert exists(select from public.nodes where name='Journal (copy 2)' and visibility='private');
  assert not exists(select from public.public_archive_index() where id in (copied,duplicate));
end $$;
rollback;

begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  src uuid := (select id from public.nodes where name='College');
  dest uuid := (select id from public.nodes where name='Travel');
  child uuid := (select id from public.nodes where name='First Year');
  ids uuid[];
begin
  update public.nodes set visibility='private' where id=src;
  perform public.save_entry_draft(null,src,'Note','Hello',current_date,'{}','public','standard',false);
  ids := array[child,(select id from public.nodes where name='Note')];
  begin
    perform public.apply_archive_selection(ids,src,'move',child);
    assert false;
  exception when sqlstate 'PT409' then null; end;
  assert (select count(*) from public.nodes where id=any(ids) and parent_id=src)=2;
  assert public.apply_archive_selection(ids,src,'copy',src)=2;
  assert public.apply_archive_selection(ids,src,'move',dest)=2;
  assert (select count(*) from public.nodes where id=any(ids) and parent_id=dest and visibility='private')=2;
  begin
    perform public.apply_archive_selection(ids,src,'trash');
    assert false;
  exception when sqlstate 'PT409' then null; end;
  assert public.apply_archive_selection(ids,dest,'trash')=2;
  assert (select count(*) from public.nodes where id=any(ids) and original_parent_id=dest and deleted_at is not null)=2;
end $$;
rollback;
