begin;
-- Only the configured owner may see unpublished content. Visitor reads use
-- the published snapshot and the same ancestry checks as the archive.
create or replace function public.read_side_notes()
returns table(id uuid, slug text, title text, body text, folder text, entry_date date,
              blog boolean, visibility text, hidden_parent boolean, published boolean, feed boolean)
language sql stable security definer set search_path = ''
as $$
  with recursive folders as (
    select n.id,n.name,n.visibility='private' as hidden from public.nodes n
    where n.parent_id is null and n.deleted_at is null and n.kind='folder'
    union all
    select n.id,n.name,f.hidden or n.visibility='private' from public.nodes n
    join folders f on f.id=n.parent_id where n.deleted_at is null and n.kind='folder'
  ), access as (select sidenotes_private.is_owner() as owner)
  select n.id,e.slug,
    case when a.owner then n.name else v.name end,
    coalesce(case when a.owner then e.draft_content->>'text' end,e.published_content->>'text',''),
    f.name,e.entry_date,e.is_blog,n.visibility,f.hidden,
    coalesce(e.status='published' and e.published_at<=now(),false),e.include_in_feed
  from public.entries e join public.nodes n on n.id=e.node_id
  join folders f on f.id=n.parent_id cross join access a
  left join public.public_archive_index() v on v.id=n.id and v.kind='entry'
  where n.deleted_at is null and (a.owner or v.id is not null);
$$;
revoke all on function public.read_side_notes() from public;
grant execute on function public.read_side_notes() to anon, authenticated;
notify pgrst, 'reload schema';


-- Import the 19 existing public example posts once. Never overwrite an existing slug.
do $$
declare
  post record;
  parent uuid;
  note uuid;
  root uuid := (select id from public.nodes where parent_id is null);
begin
  for post in select * from (values
    ('a-home-for-the-little-things','A home for the little things','I started Side Notes with a pink grid and a stack of imaginary Polaroids. The hardest part so far? Getting the paper to look like someone actually tore it by hand.','Professional','2026-12-22','true'),
    ('the-lamp-stays-on','The lamp stays on','I moved the little orange lamp next to my books. Now the whole corner looks like the last five minutes of a sunset.','Everyday','2026-12-18','false'),
    ('messy-notebooks','In defence of messy notebooks','I found a grocery list in the middle of an old journal. I barely remember the week I wrote about, but I remember exactly which shop sold those peaches.','Writing','2026-12-14','true'),
    ('one-more-song','One more song','I let the record play to the very end today. The kitchen was clean three songs ago.','Everyday','2026-12-09','false'),
    ('the-seats-in-the-back-row','The seats in the back row','We bought tickets for the wrong film and stayed for the soundtrack. By the credits we were humming along.','Cinema','2026-12-06','true'),
    ('side-b-of-the-mixtape','Side B of the mixtape','Someone recorded a weather report between two songs. I kept it in the playlist for the sound of rain in the forecast.','Music','2026-12-02','true'),
    ('a-window-seat-to-nowhere','A window seat to nowhere','The train slowed down beside a field of marigolds. For once I put my phone away before I took a picture.','Travel','2026-11-29','true'),
    ('notes-from-a-previous-reader','Notes from a previous reader','In the margin of chapter seven someone had written ‘call her’. I wonder if they did.','Books','2026-11-26','true'),
    ('postcards-i-never-sent','Postcards I never sent','I wrote the first one at a café and forgot to buy a stamp. Six trips later they live together in a biscuit tin.','Letters','2026-11-22','true'),
    ('the-last-frame-on-the-roll','The last frame on the roll','I saved the last shot for a beautiful view and ended up taking a photo of our shoes drying by the door.','Photography','2026-11-17','true'),
    ('tea-for-three','Tea for three','The recipe says two cardamom pods. My sister crushes four and calls it a family secret.','Recipes','2026-11-14','true'),
    ('drawing-with-my-left-hand','Drawing with my left hand','The buildings all lean to one side. Somehow the crooked street looks more like the place I remember.','Sketches','2026-11-10','true'),
    ('a-pocket-full-of-ticket-stubs','A pocket full of ticket stubs','I emptied my winter coat and found two cinema tickets, a receipt for coffee and an entire Saturday afternoon.','Keepsakes','2026-11-04','true'),
    ('a-new-leaf-on-the-windowsill','A new leaf on the windowsill','The cutting finally grew roots. I moved it out of the jam jar today and gave it a tiny blue pot.','Gardening','2026-10-30','true'),
    ('after-the-last-bus','After the last bus','The streetlight keeps a little pool of gold for everyone who missed the bus.','Poetry','2026-10-25','true'),
    ('a-sunday-with-no-plans','A Sunday with no plans','At noon we walked out for bread and came back with flowers, a crossword and no bread.','Weekends','2026-10-20','true'),
    ('the-red-cardigan','The red cardigan','I sewed a pearl button onto the sleeve. It was the only one in the box that didn’t match.','Style','2026-10-16','true'),
    ('the-cafe-around-the-corner','The café around the corner','My favourite table has a wobble. The owner keeps a folded train timetable under one leg.','Places','2026-10-11','true'),
    ('a-house-with-two-skies','A house with two skies','Last night the kitchen window looked out on sunrise and the bedroom was still full of stars.','Dreams','2026-10-03','true')
  ) as posts(slug,title,body,category,day,blog) loop
    if exists(select from public.entries e where e.slug=post.slug) then continue; end if;
    select id into parent from public.nodes where parent_id=root and name=post.category and kind='folder'
      order by created_at limit 1;
    if parent is null then
      insert into public.nodes(parent_id,name,kind,visibility) values(root,post.category,'folder','public') returning id into parent;
    end if;
    insert into public.nodes(parent_id,name,kind,visibility) values(parent,post.title,'entry','public') returning id into note;
    insert into public.entries(node_id,slug,entry_date,is_blog,status,published_at,published_metadata,published_content,draft_content)
      values(note,post.slug,post.day::date,post.blog::boolean,'published',now(),jsonb_build_object('title',post.title),
        jsonb_build_object('text',post.body),jsonb_build_object('text',post.body));
  end loop;
end $$;
commit;
