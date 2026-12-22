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
