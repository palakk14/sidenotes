begin;
create table if not exists sidenotes_private.gallery_selection (
  media_id uuid primary key references public.media(id) on delete restrict,
  position integer unique not null
);
revoke all on sidenotes_private.gallery_selection from public,anon,authenticated;

create or replace function public.gallery_selection(public_only boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'caption',m.caption) order by s.position),'[]'::jsonb)
  from sidenotes_private.gallery_selection s join public.media m on m.id=s.media_id
  where m.visibility='public' or (not public_only and sidenotes_private.is_owner())
$$;

create or replace function public.set_gallery_selection(photos uuid[], expected uuid[])
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73420261239);
  if expected is distinct from array(select media_id from sidenotes_private.gallery_selection order by position)
    then raise exception 'Gallery changed' using errcode='PT409'; end if;
  if photos is null or cardinality(photos)<>(select count(*) from public.media
    where id=any(photos) and mime_type like 'image/%')
    then raise exception 'Invalid selection' using errcode='PT400'; end if;
  delete from sidenotes_private.gallery_selection;
  insert into sidenotes_private.gallery_selection(media_id,position)
    select id,n from unnest(photos) with ordinality x(id,n);
  return true;
end $$;

revoke all on function public.gallery_selection(boolean),public.set_gallery_selection(uuid[],uuid[]) from public,anon;
grant execute on function public.gallery_selection(boolean) to anon,authenticated;
grant execute on function public.set_gallery_selection(uuid[],uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.set_gallery_selection(uuid[],uuid[])') is not null as gallery_ready;
