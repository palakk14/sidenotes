begin;
-- Published documents contain position numbers only. Never renumber after
-- filtering private files, or a public photo could appear in the wrong place.
create or replace function public.entry_media_blocks(target uuid)
returns table(id uuid,mime_type text,visibility text,caption text,slot integer)
language sql stable security definer set search_path='' as $$
  with access as (select sidenotes_private.is_owner() as owner)
  select m.id,m.mime_type,m.visibility,m.caption,(link.pos-1)::integer
  from public.read_side_notes() r
  join public.entries e on e.node_id=r.id cross join access a
  cross join lateral jsonb_array_elements_text(
    (case when a.owner then e.draft_metadata else e.published_metadata end)->'media'
  ) with ordinality link(item,pos)
  join public.media m on m.id=link.item::uuid
  where r.id=target and (a.owner or m.visibility='public') order by link.pos
$$;
revoke all on function public.entry_media_blocks(uuid) from public;
grant execute on function public.entry_media_blocks(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.entry_media_blocks(uuid)') is not null as inline_media_ready;
