begin;
alter table public.media add column if not exists visibility text not null default 'private'
  check (visibility in ('private','public'));
grant update(visibility) on public.media to authenticated;

-- Visitors only need a media ID and type, never source filenames or owner IDs.
create or replace function public.gallery_media()
returns table(id uuid,mime_type text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select m.id,m.mime_type,m.created_at from public.media m where m.visibility='public'
$$;
revoke all on function public.gallery_media() from public;
grant execute on function public.gallery_media() to anon,authenticated;

drop policy if exists gallery_read on storage.objects;
create policy gallery_read on storage.objects for select to anon,authenticated
using (bucket_id='sidenotes-private' and exists (
  select from public.gallery_media() m where name=m.id::text||'/shared'
    or (m.mime_type like 'image/%' and name=m.id::text||'/thumb.webp')
));
notify pgrst,'reload schema';
commit;
