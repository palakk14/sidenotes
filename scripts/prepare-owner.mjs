import { readFile, writeFile } from "node:fs/promises";

const uid = process.env.SUPABASE_OWNER_UID;
if (!uid || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uid)) {
  throw new Error("Set SUPABASE_OWNER_UID in .env.local first.");
}
const migration = await readFile(new URL("../supabase/migrations/20261222000400_owner_access.sql", import.meta.url), "utf8");
const sql = `begin;
${migration}
-- The foreign key checks that the configured user exists in this project.
insert into sidenotes_private.owner_config(user_id) values ('${uid}');
notify pgrst, 'reload schema';
commit;

select (select count(*) from sidenotes_private.owner_config) as owner_count,
       (select count(*) from public.sample_folders()) as public_folders,
       (select count(*) from pg_policies where policyname in
         ('owner_nodes','owner_entries','sidenotes_private_media')) as policies;
`;
await writeFile(new URL("../supabase/manual/Owner-Access.local.sql", import.meta.url), sql, { mode: 0o600 });
