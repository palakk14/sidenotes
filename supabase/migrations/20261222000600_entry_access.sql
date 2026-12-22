begin;
-- Only the configured owner may see unpublished content. Visitor reads use
-- the published snapshot and the same ancestry checks as the archive.
create or replace function public.read_side_notes()
returns table(id uuid, slug text, title text, body text, folder text, entry_date date,
              blog boolean, visibility text, hidden_parent boolean, published boolean, feed boolean)
language sql stable security definer set search_path = ''
as $$
  with recursive folders as (
    select n.id,n.name,n.visibility='private' as hidden from public.nodes n
    where n.parent_id is null and n.deleted_at is null and n.kind='folder'
    union all
    select n.id,n.name,f.hidden or n.visibility='private' from public.nodes n
    join folders f on f.id=n.parent_id where n.deleted_at is null and n.kind='folder'
  ), access as (select sidenotes_private.is_owner() as owner)
  select n.id,e.slug,
    case when a.owner then n.name else v.name end,
    coalesce(case when a.owner then e.draft_content->>'text' end,e.published_content->>'text',''),
    f.name,e.entry_date,e.is_blog,n.visibility,f.hidden,
    coalesce(e.status='published' and e.published_at<=now(),false),e.include_in_feed
  from public.entries e join public.nodes n on n.id=e.node_id
  join folders f on f.id=n.parent_id cross join access a
  left join public.public_archive_index() v on v.id=n.id and v.kind='entry'
  where n.deleted_at is null and (a.owner or v.id is not null);
$$;
revoke all on function public.read_side_notes() from public;
grant execute on function public.read_side_notes() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
