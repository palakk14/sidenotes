-- Run as the database administrator. With no owner configured, access fails closed.
create schema if not exists sidenotes_private;
revoke all on schema sidenotes_private from public, anon, authenticated;

create table sidenotes_private.owner_config (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);
revoke all on sidenotes_private.owner_config from public, anon, authenticated;
alter table sidenotes_private.owner_config enable row level security;

create function sidenotes_private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from sidenotes_private.owner_config
    where user_id = auth.uid()
  );
$$;
revoke all on function sidenotes_private.is_owner() from public, anon, authenticated;
grant usage on schema sidenotes_private to authenticated;
grant execute on function sidenotes_private.is_owner() to authenticated;

-- Visitors use sample_folders(). Only the owner can read working drafts.
-- No hard deletes: trash and restore are updates.
grant select, insert, update on public.nodes, public.entries to authenticated;
create policy owner_nodes on public.nodes for all to authenticated
  using ((select sidenotes_private.is_owner()))
  with check ((select sidenotes_private.is_owner()));
create policy owner_entries on public.entries for all to authenticated
  using ((select sidenotes_private.is_owner()))
  with check ((select sidenotes_private.is_owner()));

-- Reserve this bucket name for private uploads. Create it through Storage later.
do $$
begin
  if exists (select from storage.buckets where id = 'sidenotes-private' and public) then
    raise exception 'Expected a private bucket';
  end if;
end;
$$;
create policy sidenotes_private_media on storage.objects for all to authenticated
  using (bucket_id = 'sidenotes-private' and (select sidenotes_private.is_owner()))
  with check (bucket_id = 'sidenotes-private' and (select sidenotes_private.is_owner()));
