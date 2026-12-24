begin;
create table if not exists sidenotes_private.revisions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(node_id) on delete cascade,
  saved_at timestamptz not null,
  title text not null,
  content jsonb not null,
  metadata jsonb not null
);
create index if not exists revisions_entry on sidenotes_private.revisions(entry_id,saved_at desc);
create table if not exists sidenotes_private.draft_requests (
  token uuid primary key, entry_id uuid references public.entries(node_id) on delete cascade
);
revoke all on sidenotes_private.revisions,sidenotes_private.draft_requests from public,anon,authenticated;

create or replace function public.draft_history(target uuid)
returns table(id uuid,saved_at timestamptz,title text,excerpt text)
language sql stable security definer set search_path='' as $$
  select r.id,r.saved_at,r.title,left(r.content->>'text',240)
  from sidenotes_private.revisions r
  where sidenotes_private.is_owner() and r.entry_id=target order by r.saved_at desc
$$;

create or replace function public.save_versioned_draft(
  p_id uuid,p_parent uuid,p_title text,p_text text,p_date date,p_tags text[],
  p_visibility text,p_editor text,p_blog boolean,p_media uuid[],p_document jsonb,
  p_version timestamptz,p_auto boolean,p_token uuid,p_restore uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  previous public.entries%rowtype;
  item public.nodes%rowtype;
  revision sidenotes_private.revisions%rowtype;
  saved public.entries%rowtype;
  permalink text;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73420261222);
  if p_id is null then
    if p_restore is not null or p_token is null then raise exception 'Missing draft identity'; end if;
    if exists(select from sidenotes_private.draft_requests where token=p_token) then
      raise exception 'Draft already created' using errcode='PT409';
    end if;
  else
    select * into item from public.nodes where id=p_id and deleted_at is null for update;
    select * into previous from public.entries where node_id=p_id for update;
    if item.id is null or previous.updated_at is distinct from p_version or p_version is null then
      raise exception 'Draft changed' using errcode='PT409';
    end if;
    if p_auto or p_restore is not null then p_visibility:=item.visibility; end if;
    if p_restore is not null then
      select * into strict revision from sidenotes_private.revisions where id=p_restore and entry_id=p_id;
      p_title:=revision.title;
      p_text:=coalesce(revision.content->>'text','');
      p_document:=revision.content->'document';
      p_date:=coalesce((revision.metadata->>'date')::date,previous.entry_date);
      p_tags:=array(select jsonb_array_elements_text(revision.metadata->'tags'));
      p_media:=array(select jsonb_array_elements_text(revision.metadata->'media')::uuid);
      p_editor:=previous.editor_type;
    end if;
  end if;
  if p_document is null then
    permalink:=public.save_draft_with_media(p_id,p_parent,p_title,p_text,p_date,p_tags,p_visibility,p_editor,p_blog,p_media);
  else
    permalink:=public.save_rich_entry(p_id,p_parent,p_title,p_text,p_date,p_tags,p_visibility,p_editor,p_blog,p_media,p_document);
  end if;
  if p_restore is not null then
    update public.entries set draft_content=revision.content,draft_metadata=revision.metadata where node_id=p_id;
  end if;
  select * into strict saved from public.entries where slug=permalink;
  if p_id is null then
    insert into sidenotes_private.draft_requests values(p_token,saved.node_id);
  elsif previous.draft_content is distinct from saved.draft_content or
        previous.draft_metadata is distinct from saved.draft_metadata or item.name<>p_title then
    insert into sidenotes_private.revisions(entry_id,saved_at,title,content,metadata)
      values(p_id,previous.updated_at,item.name,previous.draft_content,previous.draft_metadata);
    delete from sidenotes_private.revisions where id in (
      select id from sidenotes_private.revisions where entry_id=p_id order by saved_at desc offset 20);
  end if;
  return jsonb_build_object('id',saved.node_id,'slug',saved.slug,'version',saved.updated_at);
end $$;
revoke all on function public.draft_history(uuid),public.save_versioned_draft(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb,timestamptz,boolean,uuid,uuid) from public,anon;
grant execute on function public.draft_history(uuid),public.save_versioned_draft(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb,timestamptz,boolean,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.draft_history(uuid)') is not null as history_ready,
  to_regprocedure('public.save_versioned_draft(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb,timestamptz,boolean,uuid,uuid)') is not null as autosave_ready;
