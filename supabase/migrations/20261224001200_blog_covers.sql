begin;
-- Resolve each cover against the same snapshot and permissions as the entry.
create or replace function public.blog_covers()
returns table(id uuid,cover_id uuid)
language sql stable security definer set search_path='' as $$
  with access as (select sidenotes_private.is_owner() as owner),
  blogs as (
    select e.node_id,a.owner,
      case when a.owner then e.draft_metadata else e.published_metadata end as meta,
      jsonb_path_query_first(
        (case when a.owner then e.draft_content else e.published_content end)->'document',
        'strict $.** ? (@.type == "mediaBlock" && @.attrs.cover == true).attrs'::jsonpath,
        '{}'::jsonb,true
      ) as chosen
    from public.read_side_notes() r join public.entries e on e.node_id=r.id
    cross join access a where r.blog
  )
  select b.node_id,photo.id from blogs b
  cross join lateral (
    select m.id from jsonb_array_elements_text(b.meta->'media') with ordinality ref(item,pos)
    join public.media m on m.id=ref.item::uuid
    where m.mime_type like 'image/%' and (b.owner or m.visibility='public')
    order by (case when b.owner then b.chosen->>'id'=ref.item
      else b.chosen->>'slot'=(ref.pos-1)::text end) desc nulls last,ref.pos
    limit 1
  ) photo
$$;
revoke all on function public.blog_covers() from public;
grant execute on function public.blog_covers() to anon,authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.blog_covers()') is not null as blog_covers_ready;
