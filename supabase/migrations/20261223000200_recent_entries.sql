begin;
-- Reuse the archive's visibility checks. Public views can only read published snapshots.
create or replace function public.side_notes_feed(previews boolean default false)
returns table(id uuid, slug text, title text, body text, folder text, entry_date date,
  blog boolean, visibility text, hidden_parent boolean, published boolean, feed boolean,
  pinned boolean, published_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.slug,
    case when previews then coalesce(nullif(btrim(e.published_metadata->>'title'),''),e.slug) else r.title end,
    case when previews then left(coalesce(e.published_content->>'text',''),181) else r.body end,
    r.folder,r.entry_date,r.blog,r.visibility,r.hidden_parent,r.published,r.feed,e.pinned,e.published_at
  from public.read_side_notes() r join public.entries e on e.node_id=r.id
  where not previews or (r.published and r.feed)
  order by e.pinned desc, e.published_at desc nulls last, r.entry_date desc, r.id;
$$;
revoke all on function public.side_notes_feed(boolean) from public;
grant execute on function public.side_notes_feed(boolean) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
