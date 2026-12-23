begin;
-- Draft saves must not change the public sort order.
alter table public.entries add column if not exists published_updated_at timestamptz;
create or replace function sidenotes_private.track_public_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.published_content is distinct from old.published_content or
     new.published_metadata is distinct from old.published_metadata then
    new.published_updated_at := clock_timestamp();
  end if;
  return new;
end $$;
drop trigger if exists track_public_edit on public.entries;
create trigger track_public_edit before update on public.entries
for each row execute function sidenotes_private.track_public_edit();

create or replace function public.archive_search_metadata(include_body boolean default false)
returns table(id uuid, created_at timestamptz, modified_at timestamptz, tags jsonb, body text)
language sql stable security definer set search_path = ''
as $$
  with access as (select sidenotes_private.is_owner() as owner)
  select n.id,n.created_at,
    case when n.kind='folder' then n.updated_at
         when a.owner then greatest(n.updated_at,e.updated_at)
         else coalesce(e.published_updated_at,e.published_at) end,
    coalesce(case when a.owner then e.draft_metadata->'tags' end,e.published_metadata->'tags','[]'::jsonb),
    case when include_body then r.body end
  from public.nodes n cross join access a
  left join public.entries e on e.node_id=n.id
  left join public.read_side_notes() r on r.id=n.id
  left join public.public_archive_index() v on v.id=n.id
  where n.deleted_at is null and (
    (n.kind='folder' and (a.owner or v.id is not null)) or r.id is not null
  );
$$;
revoke all on function public.archive_search_metadata(boolean) from public;
grant execute on function public.archive_search_metadata(boolean) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
