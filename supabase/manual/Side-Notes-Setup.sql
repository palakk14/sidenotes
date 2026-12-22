begin;

-- One archive for the single-owner site. API access is opt-in in later migrations.
create table public.nodes (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid,
  name text not null check (btrim(name) <> '' and position('/' in name) = 0),
  kind text not null check (kind in ('folder', 'entry')),
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_batch_id uuid,
  original_parent_id uuid,
  constraint deletion_pair check ((deleted_at is null) = (deleted_batch_id is null)),
  constraint root_shape check (
    parent_id is not null or
    (kind = 'folder' and name = 'My Archives' and deleted_at is null and visibility = 'public')
  ),
  constraint not_own_parent check (id <> parent_id),
  unique (id, kind),
  -- A composite foreign key also prevents changing an existing parent into an entry.
  parent_kind text generated always as ('folder'::text) stored,
  foreign key (parent_id, parent_kind) references public.nodes (id, kind)
);

create unique index nodes_single_root on public.nodes ((true)) where parent_id is null;
create index nodes_children on public.nodes (parent_id, deleted_at);
create index nodes_trash on public.nodes (deleted_at, deleted_batch_id) where deleted_at is not null;

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null unique,
  node_kind text generated always as ('entry'::text) stored,
  foreign key (node_id, node_kind) references public.nodes (id, kind),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  editor_type text not null default 'standard' check (editor_type in ('standard', 'scrapbook')),
  draft_content jsonb not null default '{}' check (jsonb_typeof(draft_content) = 'object'),
  draft_metadata jsonb not null default '{}' check (jsonb_typeof(draft_metadata) = 'object'),
  published_content jsonb check (jsonb_typeof(published_content) = 'object'),
  published_metadata jsonb check (jsonb_typeof(published_metadata) = 'object'),
  entry_date date not null default current_date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  pinned boolean not null default false,
  include_in_feed boolean not null default true,
  is_blog boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_snapshot check (
    status <> 'published' or
    (published_at is not null and published_content is not null and published_metadata is not null)
  )
);

create index entries_publication on public.entries (status, published_at desc);
alter table public.nodes enable row level security;
alter table public.entries enable row level security;
revoke all on public.nodes, public.entries from public, anon, authenticated;

create function public.archive_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id then raise exception 'Archive IDs are immutable'; end if;
  new.created_at := old.created_at;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger nodes_touch before update on public.nodes
  for each row execute function public.archive_touch();
create trigger entries_touch before update on public.entries
  for each row execute function public.archive_touch();

create function public.archive_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.parent_id is null then
    raise exception 'The archive root is protected';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.kind <> old.kind then
    raise exception 'Node kind is immutable';
  end if;
  if new.parent_id is not null then
    -- Serialize competing moves in this single-owner tree.
    perform pg_advisory_xact_lock(73420261222);
    if exists (
      with recursive ancestors(id) as (
        select new.parent_id
        union
        select n.parent_id from public.nodes n join ancestors a on n.id = a.id
        where n.parent_id is not null
      )
      select 1 from ancestors where id = new.id
    ) then
      raise exception 'Archive cycle' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger protect_archive before insert or delete or update of parent_id, kind, name, visibility, deleted_at
  on public.nodes for each row execute function public.archive_guard();

-- The root is the only permanent folder. These empty sample folders are editable.
insert into public.nodes (name, kind, visibility) values ('My Archives', 'folder', 'public');

insert into public.nodes (parent_id, name, kind, visibility)
select root.id, defaults.name, 'folder', 'public'
from public.nodes root cross join (values
  ('College'), ('Personal'), ('Travel'), ('Blogs'), ('Projects'), ('Memories'), ('Professional')
) as defaults(name)
where root.parent_id is null;

insert into public.nodes (parent_id, name, kind, visibility)
select folder.id, defaults.name, 'folder', 'public'
from (values
  ('College', 'First Year'), ('College', 'Second Year'), ('Personal', 'Daily Journal'),
  ('Professional', 'Internships'), ('Professional', 'Achievements')
) as defaults(parent_name, name)
join public.nodes folder on folder.name = defaults.parent_name;

do $$
begin
  if (select count(*) from public.nodes) <> 13
    or (select count(*) from public.nodes where parent_id is null) <> 1
    or (select count(*) from public.nodes n join public.nodes p on n.parent_id=p.id where p.parent_id is null) <> 7
    or exists (select from public.entries)
    or (select count(*) from pg_class where oid in ('public.nodes'::regclass, 'public.entries'::regclass) and relrowsecurity) <> 2
  then raise exception 'Archive setup verification failed'; end if;
end;
$$;
commit;

select (select count(*) from public.nodes) as total_nodes,
       (select count(*) from public.entries) as entries,
       (select bool_and(relrowsecurity) from pg_class where oid in ('public.nodes'::regclass, 'public.entries'::regclass)) as rls_enabled;
