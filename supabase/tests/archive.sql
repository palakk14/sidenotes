-- Run on a fresh test database after applying migrations. No fixtures persist.
begin;
do $$
declare
  root_id uuid;
  college uuid;
  child uuid;
  note uuid;
  second_note uuid;
  first_publish timestamptz;
begin
  select id into strict root_id from public.nodes where parent_id is null;
  select id into strict college from public.nodes where parent_id = root_id and name = 'College';
  select id into strict child from public.nodes where parent_id = college and name = 'First Year';
  assert (select count(*) from public.nodes) = 13;
  assert (select count(*) from public.nodes where parent_id = root_id) = 7;
  assert not exists (select from public.entries);
  assert (select count(*) from pg_class where oid in ('public.nodes'::regclass,'public.entries'::regclass) and relrowsecurity) = 2;
  assert not has_table_privilege('anon','public.entries','SELECT');
  assert not has_table_privilege('authenticated','public.nodes','DELETE');

  begin
    delete from public.nodes where id = root_id;
    assert false, 'deleted root';
  exception when raise_exception then assert sqlerrm = 'The archive root is protected'; end;
  begin
    update public.nodes set parent_id = child where id = college;
    assert false, 'accepted cycle';
  exception when check_violation then null; end;
  begin
    insert into public.nodes(name,kind,visibility) values ('My Archives','folder','public');
    assert false, 'accepted second root';
  exception when unique_violation then null; end;

  insert into public.nodes(parent_id,name,kind) values (child,'Test note','entry') returning id into note;
  assert (select visibility = 'private' from public.nodes where id = note);
  begin
    insert into public.nodes(parent_id,name,kind) values (note,'Invalid','folder');
    assert false, 'accepted non-folder parent';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.entries(node_id,slug) values (child,'invalid');
    assert false, 'attached content to folder';
  exception when foreign_key_violation then null; end;

  insert into public.entries(node_id,slug) values (note,'test-note');
  insert into public.nodes(parent_id,name,kind) values (college,'Other','entry') returning id into second_note;
  begin
    insert into public.entries(node_id,slug) values (second_note,'test-note');
    assert false, 'accepted duplicate slug';
  exception when unique_violation then null; end;
  insert into public.entries(node_id,slug,editor_type) values (second_note,'other','scrapbook');
  begin
    update public.entries set status='published' where node_id=note;
    assert false, 'published without snapshot';
  exception when check_violation then null; end;

  update public.entries set status='published', published_content=draft_content,
    published_metadata=draft_metadata, published_at=now() where node_id=note returning published_at into first_publish;
  update public.entries set draft_content='{"text":"draft only"}' where node_id=note;
  assert (select updated_at > created_at and published_at = first_publish and published_content = '{}'
          from public.entries where node_id=note);
  update public.nodes set parent_id=college, name='Renamed' where id=note;
  assert (select parent_id=college and updated_at > created_at from public.nodes where id=note);
  update public.nodes set deleted_at=now(), deleted_batch_id=gen_random_uuid(), original_parent_id=parent_id where id=note;
  update public.nodes set deleted_at=null, deleted_batch_id=null, original_parent_id=null where id=note;
end;
$$;
rollback;

begin;
insert into public.nodes (parent_id, name, kind, visibility)
select id, 'Hidden', 'folder', 'private' from public.nodes where parent_id is null;
insert into public.nodes (parent_id, name, kind, visibility)
select id, 'Public child', 'folder', 'public' from public.nodes where name = 'Hidden';
insert into public.nodes (parent_id, name, kind, visibility)
select id, 'Unpublished', 'entry', 'public' from public.nodes where parent_id is null;
update public.nodes set deleted_at = now(), deleted_batch_id = gen_random_uuid() where name = 'Travel';
set local role anon;
do $$
begin
  assert (select array_agg(name order by name) from public.sample_folders()) =
    array['Blogs','College','Memories','Personal','Professional','Projects'];
  assert not has_table_privilege('anon','public.nodes','SELECT');
end;
$$;
rollback;

begin;
update public.nodes set visibility='private' where name='College';
update public.nodes set deleted_at=now(), deleted_batch_id=gen_random_uuid() where name='Personal';
insert into public.nodes(parent_id,name,kind,visibility)
  select id,'Working title','entry','public' from public.nodes where name in ('Blogs','First Year','Daily Journal');
insert into public.entries(node_id,slug,status,published_at,published_metadata,published_content)
  select id,id::text,'published',now(),'{"title":"Live title"}','{}' from public.nodes where kind='entry';
insert into public.nodes(parent_id,name,kind,visibility)
  select id,'Draft','entry','public' from public.nodes where name='Blogs';
insert into public.entries(node_id,slug) select id,'draft' from public.nodes where name='Draft';
set local role anon;
do $$ begin
  assert (select count(*) from public.public_archive_index() where kind='entry') = 1;
  assert (select name from public.public_archive_index() where kind='entry') = 'Live title';
  assert not exists (select from public.public_archive_index() where name in
    ('College','First Year','Second Year','Personal','Daily Journal','Draft','Working title'));
  assert exists (select from public.public_archive_index() where name='Internships');
end $$;
rollback;

begin;
do $$
declare
  original_id uuid := (select id from public.nodes where name='College');
begin
  update public.nodes set name='Campus' where id=original_id;
  assert exists (select from public.public_archive_index() where id=original_id and name='Campus');
  assert exists (select from public.public_archive_index() where parent_id=original_id and name='First Year');
  assert not has_table_privilege('anon','public.nodes','UPDATE');
end $$;
rollback;

begin;
do $$
declare
  source uuid := (select id from public.nodes where name='College');
  destination uuid := (select id from public.nodes where name='Blogs');
begin
  update public.nodes set parent_id=destination where id=source;
  assert exists (select from public.public_archive_index() where id=source and parent_id=destination);
  assert exists (select from public.public_archive_index() where parent_id=source and name='First Year');
  update public.nodes set visibility='private' where id=destination;
  assert not exists (select from public.public_archive_index() where id=source or parent_id=source);
end $$;
rollback;

begin;
do $$
declare
  folder uuid := (select id from public.nodes where name='College');
begin
  update public.nodes set deleted_at=now(), deleted_batch_id=gen_random_uuid(), original_parent_id=parent_id
    where id=folder or name='First Year';
  assert not exists (select from public.public_archive_index() where id=folder or parent_id=folder);
  update public.nodes set deleted_at=null, deleted_batch_id=null, original_parent_id=null where id=folder;
  assert exists (select from public.public_archive_index() where parent_id=folder and name='Second Year');
  assert not exists (select from public.public_archive_index() where name='First Year');
end $$;
rollback;

begin;
do $$
begin
  update public.nodes set visibility='private' where name in ('College','First Year');
  assert not exists (select from public.public_archive_index() where name in ('College','First Year','Second Year'));
  assert (select visibility='public' from public.nodes where name='Second Year');
  update public.nodes set visibility='public' where name='College';
  assert exists (select from public.public_archive_index() where name='Second Year');
  assert not exists (select from public.public_archive_index() where name='First Year');
end $$;
rollback;

begin;
insert into public.nodes(parent_id,name,kind,visibility)
select id,'Private working title','entry','public' from public.nodes where name='College';
insert into public.entries(node_id,slug,draft_content,published_content,published_metadata,status,published_at)
select id,'visibility-test','{"text":"secret"}','{"text":"visible"}','{"title":"Approved"}','published',now()
from public.nodes where name='Private working title';
set local role anon;
do $$ begin
  assert exists(select from public.read_side_notes() where title='Approved' and body='visible');
end $$;
reset role;
update public.nodes set visibility='private' where name='Private working title';
set local role anon;
do $$ begin
  assert not exists(select from public.read_side_notes() where slug='visibility-test');
end $$;
reset role;
update public.nodes set visibility='public' where name='Private working title';
update public.nodes set visibility='private' where name='College';
set local role anon;
do $$ begin
  assert not exists(select from public.read_side_notes() where slug='visibility-test');
end $$;
rollback;

begin;
insert into public.nodes(parent_id,name,kind,visibility)
select id,'Restorable entry','entry','public' from public.nodes where name='College';
insert into public.entries(node_id,slug,draft_content,published_content,published_metadata,status,published_at)
select id,'restorable','{"text":"draft"}','{"text":"live"}','{"title":"Live","tags":["visible"]}','published',now()
from public.nodes where name='Restorable entry';
update public.entries set draft_metadata='{"tags":["secret"]}' where slug='restorable';
update public.nodes set deleted_at=now(), deleted_batch_id=gen_random_uuid(), original_parent_id=parent_id
where name='Restorable entry';
set local role anon;
do $$ begin
  assert not exists(select from public.archive_search_metadata(true) where tags ? 'visible');
  assert not exists(select from public.read_side_notes() where slug='restorable');
  assert not exists(select from public.public_archive_index() where name='Live');
end $$;
reset role;
update public.nodes set deleted_at=null, deleted_batch_id=null, original_parent_id=null where name='Restorable entry';
do $$ begin
  assert exists(select from public.entries where slug='restorable' and draft_content->>'text'='draft');
end $$;
set local role anon;
do $$ begin
  assert exists(select from public.read_side_notes() where slug='restorable' and body='live');
  assert exists(select from public.archive_search_metadata(true) where tags ? 'visible' and body='live' and modified_at=now());
  assert not exists(select from public.archive_search_metadata() where tags ? 'secret' or body is not null);
end $$;
rollback;
