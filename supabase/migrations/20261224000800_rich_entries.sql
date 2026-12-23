begin;
create or replace function public.save_rich_entry(
  p_id uuid,p_parent uuid,p_title text,p_text text,p_date date,p_tags text[],
  p_visibility text,p_editor text,p_blog boolean,p_media uuid[],p_document jsonb
) returns text language plpgsql security invoker set search_path='' as $$
declare permalink text;
begin
  if p_document->>'type' is distinct from 'doc' or jsonb_typeof(p_document->'content') is distinct from 'array'
    then raise exception 'Invalid document'; end if;
  permalink := public.save_draft_with_media(p_id,p_parent,p_title,p_text,p_date,p_tags,p_visibility,p_editor,p_blog,p_media);
  update public.entries set draft_content=draft_content || jsonb_build_object('document',p_document)
    where slug=permalink;
  return permalink;
end $$;
revoke all on function public.save_rich_entry(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb) from public,anon;
grant execute on function public.save_rich_entry(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb) to authenticated;

create or replace function public.published_document(target uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select e.published_content->'document' from public.entries e
  join public.public_archive_index() v on v.id=e.node_id where e.node_id=target
$$;
revoke all on function public.published_document(uuid) from public;
grant execute on function public.published_document(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;

select to_regprocedure('public.save_rich_entry(uuid,uuid,text,text,date,text[],text,text,boolean,uuid[],jsonb)') is not null as save_ready,
       to_regprocedure('public.published_document(uuid)') is not null as read_ready;
