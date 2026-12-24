begin;
create table if not exists sidenotes_private.albums (
  id uuid primary key default gen_random_uuid(),
  name text not null check(char_length(btrim(name)) between 1 and 80),
  visibility text not null default 'private' check(visibility in ('private','public')),
  position integer not null,
  version integer not null default 1
);
create table if not exists sidenotes_private.album_items (
  album_id uuid references sidenotes_private.albums(id) on delete cascade,
  media_id uuid references public.media(id) on delete restrict,
  position integer not null,
  cover boolean not null default false,
  primary key(album_id,media_id),
  unique(album_id,position)
);
create unique index if not exists album_cover on sidenotes_private.album_items(album_id) where cover;
create index if not exists album_media on sidenotes_private.album_items(media_id);
revoke all on sidenotes_private.albums,sidenotes_private.album_items from public,anon,authenticated;

create or replace function public.gallery_albums()
returns jsonb language sql stable security definer set search_path='' as $$
  with access as (select sidenotes_private.is_owner() as owner)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'name',a.name,'visibility',a.visibility,'version',a.version,
    'photos',coalesce(items.photos,'{}'::uuid[]),'cover',items.cover
  ) order by a.position,a.id),'[]'::jsonb)
  from sidenotes_private.albums a cross join access v
  cross join lateral (
    select array_agg(i.media_id order by i.position) as photos,
      (array_agg(i.media_id order by i.cover desc,i.position))[1] as cover
    from sidenotes_private.album_items i join public.media m on m.id=i.media_id
    where i.album_id=a.id and (v.owner or m.visibility='public')
  ) items
  where v.owner or a.visibility='public'
$$;

create or replace function public.edit_gallery_album(change jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  target uuid:=(change->>'id')::uuid;
  operation text:=change->>'operation';
  chosen uuid:=(change->>'cover')::uuid;
  ids uuid[];
  place integer;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73420261238);
  if target is not null and not exists(select from sidenotes_private.albums
    where id=target and version=(change->>'version')::integer) then
    raise exception 'Album changed' using errcode='PT409';
  end if;
  if operation='delete' and target is not null then
    delete from sidenotes_private.albums where id=target;
    return target;
  end if;
  if operation is distinct from 'save' then raise exception 'Invalid action'; end if;
  ids:=array(select jsonb_array_elements_text(change->'photos')::uuid);
  if (select count(*) from public.media where id=any(ids) and mime_type like 'image/%')<>cardinality(ids)
    or (chosen is not null and not chosen=any(ids)) then
    raise exception 'Invalid photos' using errcode='PT400';
  end if;
  place:=greatest(1,least((change->>'position')::integer,
    1+(select count(*) from sidenotes_private.albums where id is distinct from target)));
  with ranks as (
    select id,row_number() over(order by position,id) as n
    from sidenotes_private.albums where id is distinct from target
  )
  update sidenotes_private.albums a set position=r.n+case when r.n>=place then 1 else 0 end
    from ranks r where a.id=r.id;
  if target is null then
    insert into sidenotes_private.albums(name,visibility,position)
      values(btrim(change->>'name'),change->>'visibility',place) returning id into target;
  else
    update sidenotes_private.albums set name=btrim(change->>'name'),visibility=change->>'visibility',
      position=place,version=version+1 where id=target;
    delete from sidenotes_private.album_items where album_id=target;
  end if;
  insert into sidenotes_private.album_items(album_id,media_id,position,cover)
    select target,item,pos,coalesce(item=chosen,false) from unnest(ids) with ordinality x(item,pos);
  return target;
end $$;
revoke all on function public.gallery_albums(),public.edit_gallery_album(jsonb) from public,anon;
grant execute on function public.gallery_albums() to anon,authenticated;
grant execute on function public.edit_gallery_album(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.gallery_albums()') is not null as albums_ready,
  to_regprocedure('public.edit_gallery_album(jsonb)') is not null as editing_ready;
