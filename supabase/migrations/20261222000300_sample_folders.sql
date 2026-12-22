begin;

-- Only names of visible folders immediately beneath the archive root.
create or replace function public.sample_folders()
returns table (name text)
language sql stable security definer
set search_path = ''
as $$
  select child.name
  from public.nodes as root
  join public.nodes as child on child.parent_id = root.id
  where root.parent_id is null
    and root.kind = 'folder' and root.visibility = 'public' and root.deleted_at is null
    and child.kind = 'folder' and child.visibility = 'public' and child.deleted_at is null
  order by child.name;
$$;

revoke all on function public.sample_folders() from public, anon, authenticated;
grant execute on function public.sample_folders() to anon, authenticated;
notify pgrst, 'reload schema';

commit;

select * from public.sample_folders();
