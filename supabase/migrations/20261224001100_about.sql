begin;
create table if not exists sidenotes_private.about (
  singleton boolean primary key default true check(singleton),
  version integer not null default 0,
  draft jsonb,
  published jsonb
);
revoke all on sidenotes_private.about from public, anon, authenticated;
insert into sidenotes_private.about(singleton) values(true) on conflict do nothing;
create table if not exists sidenotes_private.about_photos (
  media_id uuid primary key references public.media(id) on delete restrict
);
revoke all on sidenotes_private.about_photos from public, anon, authenticated;

create or replace function public.read_about()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('published',
    (select jsonb_agg(block order by pos)
     from jsonb_array_elements(a.published) with ordinality b(block,pos)
     where block->>'type'<>'Photo' or exists (
       select from public.media m where m.id::text=block->>'photo' and m.visibility='public'
       and m.mime_type like 'image/%'
     ))) ||
    case when sidenotes_private.is_owner() then jsonb_build_object('draft',a.draft,'version',a.version)
    else '{}'::jsonb end
  from sidenotes_private.about a
$$;

create or replace function public.save_about(blocks jsonb, expected integer, publish boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare state sidenotes_private.about%rowtype;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  if jsonb_typeof(blocks) is distinct from 'array' or jsonb_array_length(blocks)>30 then
    raise exception 'Invalid profile'; end if;
  select * into strict state from sidenotes_private.about for update;
  if state.version is distinct from expected then raise exception 'Profile changed' using errcode='PT409'; end if;
  if publish then
    select jsonb_agg(block order by pos) into state.published
      from jsonb_array_elements(blocks) with ordinality b(block,pos)
      where block->>'hidden'='false';
    if state.published is null then raise exception 'Show at least one block'; end if;
    if exists(select from jsonb_array_elements(state.published) b
      where b->>'type'='Photo' and not exists(select from public.media m
        where m.id::text=b->>'photo' and m.visibility='public' and m.mime_type like 'image/%')) then
      raise exception 'Private photo' using errcode='PT422';
    end if;
  end if;
  update sidenotes_private.about set draft=blocks,published=state.published,version=version+1;
  delete from sidenotes_private.about_photos;
  insert into sidenotes_private.about_photos(media_id)
    select distinct (b->>'photo')::uuid from jsonb_array_elements(blocks || coalesce(state.published,'[]'::jsonb)) b
    where b->>'type'='Photo' and b->>'photo'<>'';
  return state.version+1;
end $$;
revoke all on function public.read_about(),public.save_about(jsonb,integer,boolean) from public,anon;
grant execute on function public.read_about() to anon,authenticated;
grant execute on function public.save_about(jsonb,integer,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.read_about()') is not null as about_ready,
  to_regprocedure('public.save_about(jsonb,integer,boolean)') is not null as editing_ready;
