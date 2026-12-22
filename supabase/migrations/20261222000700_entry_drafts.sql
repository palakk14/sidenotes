begin;
create or replace function public.save_entry_draft(
  p_id uuid, p_parent uuid, p_title text, p_text text, p_date date,
  p_tags text[], p_visibility text, p_editor text, p_blog boolean
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  target uuid := p_id;
  destination uuid := p_parent;
  permalink text;
  metadata jsonb;
begin
  if not sidenotes_private.is_owner() then raise insufficient_privilege; end if;
  if coalesce(length(btrim(p_title)),0) not between 1 and 160 or position('/' in p_title)>0
    or p_date is null or p_editor not in ('standard','scrapbook')
    or p_visibility not in ('public','private') then raise exception 'Invalid draft'; end if;
  perform pg_advisory_xact_lock(73420261222);
  if target is not null then
    select n.parent_id into destination from public.nodes n
      where n.id=target and n.kind='entry' and n.deleted_at is null for update;
  end if;
  if not exists (
    with recursive path as (
      select id,parent_id from public.nodes where id=destination and kind='folder' and deleted_at is null
      union all
      select n.id,n.parent_id from public.nodes n join path p on n.id=p.parent_id where n.deleted_at is null
    ) select from path where parent_id is null
  ) then raise exception 'Unavailable destination'; end if;
  metadata := jsonb_build_object('title',btrim(p_title),'date',p_date,'tags',p_tags);
  if target is null then
    insert into public.nodes(parent_id,name,kind,visibility)
      values(destination,btrim(p_title),'entry',p_visibility) returning id into target;
    insert into public.entries(node_id,slug,draft_content,draft_metadata,editor_type,entry_date,is_blog)
      values(target,'note-'||target::text,jsonb_build_object('text',p_text),metadata,p_editor,p_date,p_blog)
      returning slug into permalink;
  else
    update public.nodes set name=btrim(p_title),visibility=p_visibility where id=target;
    update public.entries set
      draft_content=draft_content || jsonb_build_object('text',p_text),
      draft_metadata=draft_metadata || metadata,
      entry_date=case when status='published' then entry_date else p_date end
      where node_id=target returning slug into strict permalink;
  end if;
  return permalink;
end $$;
revoke all on function public.save_entry_draft(uuid,uuid,text,text,date,text[],text,text,boolean) from public, anon;
grant execute on function public.save_entry_draft(uuid,uuid,text,text,date,text[],text,text,boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
