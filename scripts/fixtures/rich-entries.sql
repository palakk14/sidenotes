begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001');
insert into sidenotes_private.owner_config(user_id) select id from auth.users;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare note uuid; permalink text;
begin
  permalink := public.save_rich_entry(null,(select id from public.nodes where parent_id is null),
    'Formatted','First',current_date,'{}','public','standard',false,'{}',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"First","marks":[{"type":"bold"}]}]}]}');
  select node_id into strict note from public.entries where slug=permalink;
  perform set_config('test.formatted',note::text,true);
  assert public.published_document(note) is null;
  update public.entries set published_content=draft_content,published_metadata=draft_metadata,
    status='published',published_at=now() where node_id=note;
  perform public.save_rich_entry(note,null,'Formatted','Secret',current_date,'{}','public','standard',false,'{}',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Secret"}]}]}');
end $$;
set local role anon;
set local request.jwt.claim.sub='';
do $$
declare note uuid:=current_setting('test.formatted')::uuid;
begin
  assert public.published_document(note)#>>'{content,0,content,0,marks,0,type}'='bold';
  assert public.published_document(note)#>>'{content,0,content,0,text}'='First';
  assert exists(select from public.read_side_notes() where id=note and body='First');
end $$;
reset role;
update public.nodes set visibility='private' where id=current_setting('test.formatted')::uuid;
set local role anon;
do $$ begin
  assert public.published_document(current_setting('test.formatted')::uuid) is null;
end $$;
rollback;
