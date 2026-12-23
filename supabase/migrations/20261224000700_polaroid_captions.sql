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
