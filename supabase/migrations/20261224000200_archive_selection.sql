begin;
create or replace function public.apply_archive_selection(
  item_ids uuid[], source_parent uuid, operation text, destination_id uuid default null
) returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  source_private boolean;
  dest_private boolean;
  source_count integer;
  selected_id uuid;
  batch uuid := gen_random_uuid();
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  if operation is null or operation not in ('copy','move','trash') or coalesce(cardinality(item_ids),0)=0
    or source_parent is null then raise exception 'Invalid selection' using errcode='PT400'; end if;
  perform pg_advisory_xact_lock(73420261222);
  -- Only accept live siblings. Reject duplicates and stale selections as a unit.
  select count(*) into source_count from public.nodes
    where id=any(item_ids) and parent_id=source_parent and deleted_at is null;
  if source_count<>cardinality(item_ids) then raise exception 'Selection changed' using errcode='PT409'; end if;
  with recursive live as (
    select id,false as hidden from public.nodes where parent_id is null
    union all
    select n.id,l.hidden or n.visibility='private' from public.nodes n join live l on l.id=n.parent_id
      where n.kind='folder' and n.deleted_at is null and not (n.id=any(item_ids))
  )
  select (select hidden from live where id=source_parent),
         (select hidden from live where id=destination_id) into source_private,dest_private;
  if source_private is null or (operation<>'trash' and dest_private is null) then
    raise exception 'Unavailable folder' using errcode='PT409';
  end if;
  if operation='copy' then
    foreach selected_id in array item_ids loop
      perform public.copy_archive_item(selected_id,destination_id);
    end loop;
  elsif operation='trash' then
    update public.nodes set deleted_at=now(),deleted_batch_id=batch,original_parent_id=parent_id
      where id=any(item_ids);
  else
    if source_parent=destination_id or exists(
      select from public.nodes n join public.nodes d on d.name=n.name
      where n.id=any(item_ids) and n.kind='folder' and d.kind='folder'
        and d.parent_id=destination_id and d.deleted_at is null
    ) then raise exception 'Folder conflict' using errcode='PT409'; end if;
    update public.nodes set parent_id=destination_id,
      visibility=case when source_private and not dest_private then 'private' else visibility end
      where id=any(item_ids);
  end if;
  return source_count;
end $$;
revoke all on function public.apply_archive_selection(uuid[],uuid,text,uuid) from public,anon;
grant execute on function public.apply_archive_selection(uuid[],uuid,text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
