begin;
-- Keep both snapshots protected, including copies and entries in Trash.
create table if not exists sidenotes_private.entry_media (
  entry_id uuid references public.entries(node_id) on delete cascade,
  media_id uuid references public.media(id) on delete restrict,
  primary key(entry_id,media_id)
);
create index if not exists entry_media_asset on sidenotes_private.entry_media(media_id);
create or replace function sidenotes_private.sync_entry_media()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from sidenotes_private.entry_media where entry_id=new.node_id;
  insert into sidenotes_private.entry_media(entry_id,media_id)
    select new.node_id,value::uuid from jsonb_array_elements_text(new.draft_metadata->'media')
    union
    select new.node_id,value::uuid from jsonb_array_elements_text(new.published_metadata->'media');
  return new;
end $$;
drop trigger if exists sync_entry_media on public.entries;
create trigger sync_entry_media after insert or update of draft_metadata,published_metadata on public.entries
for each row execute function sidenotes_private.sync_entry_media();

create or replace function public.save_draft_with_media(
  p_id uuid,p_parent uuid,p_title text,p_text text,p_date date,p_tags text[],
  p_visibility text,p_editor text,p_blog boolean,p_media uuid[]
) returns text language plpgsql security invoker set search_path='' as $$
declare permalink text;
begin
  permalink := public.save_entry_draft(p_id,p_parent,p_title,p_text,p_date,p_tags,p_visibility,p_editor,p_blog);
  update public.entries set draft_metadata=draft_metadata || jsonb_build_object('media',p_media)
    where slug=permalink;
  return permalink;
end $$;

create or replace function public.entry_attachments(target uuid)
returns table(id uuid,mime_type text,visibility text)
language sql stable security definer set search_path='' as $$
  with access as (select sidenotes_private.is_owner() as owner)
  select m.id,m.mime_type,m.visibility from public.read_side_notes() r
  join public.entries e on e.node_id=r.id cross join access a
  cross join lateral jsonb_array_elements_text(
    (case when a.owner then e.draft_metadata else e.published_metadata end)->'media'
  ) with ordinality link(item,pos)
  join public.media m on m.id=link.item::uuid
  where r.id=target and (a.owner or m.visibility='public') order by link.pos
$$;

create or replace function public.remove_unused_media(target uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  delete from public.media where id=target and owner_id=auth.uid();
  return found;
exception when foreign_key_violation or restrict_violation then
  raise exception 'Media is in use' using errcode='PT409';
end $$;
revoke all on function public.remove_unused_media(uuid),public.save_draft_with_media(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[]) from public,anon;
grant execute on function public.remove_unused_media(uuid),public.save_draft_with_media(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[]) to authenticated;
revoke all on function public.entry_attachments(uuid) from public;
grant execute on function public.entry_attachments(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
begin;
alter table public.media add column if not exists caption text not null default ''
  check (char_length(caption)<=80);
grant update(caption) on public.media to authenticated;

create or replace function public.gallery_prints()
returns table(id uuid,mime_type text,created_at timestamptz,caption text)
language sql stable security definer set search_path='' as $$
  select g.id,g.mime_type,g.created_at,m.caption
  from public.gallery_media() g join public.media m on m.id=g.id
$$;
revoke all on function public.gallery_prints() from public;
grant execute on function public.gallery_prints() to anon,authenticated;
notify pgrst,'reload schema';
commit;
