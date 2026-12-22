begin;

-- Expose only the published index. Never return working titles or draft JSON.
create or replace function public.public_archive_index()
returns table(id uuid, parent_id uuid, name text, kind text)
language sql stable security definer set search_path = ''
as $$
  with recursive visible_folders as (
    select n.id, n.parent_id, n.name from public.nodes n
    where n.parent_id is null and n.kind = 'folder'
      and n.deleted_at is null and n.visibility = 'public'
    union all
    select n.id, n.parent_id, n.name from public.nodes n
    join visible_folders p on p.id = n.parent_id
    where n.kind = 'folder' and n.deleted_at is null and n.visibility = 'public'
  )
  select f.id, f.parent_id, f.name, 'folder'::text from visible_folders f
  union all
  select n.id, n.parent_id, coalesce(nullif(btrim(e.published_metadata->>'title'), ''), e.slug), 'entry'::text
  from public.nodes n
  join visible_folders f on f.id = n.parent_id
  join public.entries e on e.node_id = n.id
  where n.kind = 'entry' and n.deleted_at is null and n.visibility = 'public'
    and e.status = 'published' and e.published_at <= now();
$$;

revoke all on function public.public_archive_index() from public;
grant execute on function public.public_archive_index() to anon, authenticated;
notify pgrst, 'reload schema';
commit;

select kind, count(*) as visible_count from public.public_archive_index() group by kind;
