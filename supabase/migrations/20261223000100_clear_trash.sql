begin;
-- Installing this function does not delete anything.
create or replace function public.clear_archive_trash(expected_ids uuid[])
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  doomed uuid[];
  removed integer;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  -- Keep moves and restores from changing the subtree during confirmation.
  lock table public.nodes in share row exclusive mode;
  with recursive trash(id) as (
    select id from public.nodes where deleted_at is not null and parent_id is not null
    union
    select child.id from public.nodes child join trash t on child.parent_id=t.id
  )
  select array(select id from trash order by id) into doomed;
  if expected_ids is null or doomed is distinct from array(select unnest(expected_ids) order by 1) then
    raise exception 'Trash changed' using errcode='PT409';
  end if;
  delete from public.entries where node_id=any(doomed);
  delete from public.nodes where id=any(doomed);
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function public.clear_archive_trash(uuid[]) from public, anon;
grant execute on function public.clear_archive_trash(uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
