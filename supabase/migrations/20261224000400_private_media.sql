begin;
do $$ begin
  if exists (select from storage.buckets where id='sidenotes-private' and public) then
    raise exception 'Expected a private media bucket';
  end if;
end $$;

-- The owner-only storage.objects policy was installed with owner_access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sidenotes-private','sidenotes-private',false,26214400,
  array['image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','video/mp4','video/webm'])
on conflict(id) do update set file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create table if not exists public.media (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id),
  original_name text not null check(char_length(original_name) between 1 and 255),
  storage_key text not null unique check(storage_key=id::text || '/original'),
  thumbnail_key text check(thumbnail_key=id::text || '/thumb.webp'),
  mime_type text not null check(mime_type in
    ('image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','video/mp4','video/webm')),
  size_bytes integer not null check(size_bytes between 1 and 26214400),
  width integer check(width>0),
  height integer check(height>0),
  created_at timestamptz not null default now(),
  check(mime_type not like 'image/%' or
    (thumbnail_key is not null and width is not null and height is not null and size_bytes<=10485760))
);
alter table public.media enable row level security;
revoke all on public.media from public,anon,authenticated;
grant select,insert on public.media to authenticated;
drop policy if exists owner_media on public.media;
create policy owner_media on public.media for all to authenticated
  using ((select sidenotes_private.is_owner()) and owner_id=(select auth.uid()))
  with check ((select sidenotes_private.is_owner()) and owner_id=(select auth.uid()));
notify pgrst,'reload schema';
commit;
