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
