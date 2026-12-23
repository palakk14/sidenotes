begin;
create or replace function public.copy_archive_item(source_id uuid, destination_id uuid)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  source_node public.nodes%rowtype;
  copied_id uuid := gen_random_uuid();
  item record;
  copy_name text;
  suffix text := ' (copy)';
  serial_no integer := 1;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73420261222);
  select * into source_node from public.nodes where id=source_id and parent_id is not null;
  if not found then raise exception 'Unavailable source' using errcode='PT404'; end if;

  -- Both paths must reach the live root. A folder cannot be copied into its own tree.
  if not exists (
    with recursive live as (
      select id, false as inside_source from public.nodes where parent_id is null and deleted_at is null
      union all
      select n.id, l.inside_source or n.id=source_id from public.nodes n
      join live l on n.parent_id=l.id where n.deleted_at is null and n.kind='folder'
    )
    select from live s, live d where s.id=source_node.parent_id and d.id=destination_id
      and not d.inside_source and source_node.deleted_at is null
  ) then raise exception 'Unavailable source or destination' using errcode='PT409'; end if;

  loop
    copy_name := left(source_node.name, (case when source_node.kind='folder' then 120 else 160 end)-length(suffix)) || suffix;
    exit when not exists (select from public.nodes where parent_id=destination_id and name=copy_name and deleted_at is null);
    serial_no := serial_no+1;
    suffix := ' (copy ' || serial_no || ')';
  end loop;

  -- Allocate each new parent before its children. Skip previously trashed branches.
  for item in
    with recursive tree as (
      select source_id as old_id,copied_id as new_id,destination_id as new_parent,
        copy_name as name,source_node.kind as kind,0 as depth
      union all
      select n.id,gen_random_uuid(),t.new_id,n.name,n.kind,t.depth+1
      from public.nodes n join tree t on n.parent_id=t.old_id where n.deleted_at is null
    ) select * from tree order by depth
  loop
    insert into public.nodes(id,parent_id,name,kind,visibility)
      values(item.new_id,item.new_parent,item.name,item.kind,'private');
    if item.kind='entry' then
      insert into public.entries(node_id,slug,editor_type,draft_content,draft_metadata,entry_date,is_blog,include_in_feed)
        select item.new_id,'note-'||item.new_id::text,e.editor_type,
          coalesce(e.published_content,'{}'::jsonb) || e.draft_content,
          coalesce(e.published_metadata,'{}'::jsonb) || e.draft_metadata || jsonb_build_object('title',item.name),
          coalesce((e.draft_metadata->>'date')::date,e.entry_date),e.is_blog,e.include_in_feed
        from public.entries e where e.node_id=item.old_id;
      if not found then raise exception 'Missing entry data'; end if;
    end if;
  end loop;
  return copied_id;
end $$;
revoke all on function public.copy_archive_item(uuid,uuid) from public,anon;
grant execute on function public.copy_archive_item(uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
