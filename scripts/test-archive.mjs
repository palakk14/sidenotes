import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";

const db = new PGlite();
const migrations = new URL("../supabase/migrations/", import.meta.url);
try {
  // The hosted platform provides these roles. No network or credentials needed.
  await db.exec("create role anon; create role authenticated; set plpgsql.check_asserts = on;");
  await db.exec(await readFile(new URL("./fixtures/auth-fixture.sql", import.meta.url), "utf8"));
  for (const file of (await readdir(migrations)).sort()) {
    if (file.endsWith(".sql")) {
      await db.exec(await readFile(new URL(file, migrations), "utf8"));
    }
  }
  await db.exec(await readFile(new URL("../supabase/tests/archive.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/owner-access.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/publishing-cycle.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/media.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/rich-entries.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/draft-history.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/about.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/blog-covers.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("./fixtures/albums.sql", import.meta.url), "utf8"));
  const setup = await readFile(new URL("../supabase/manual/Entry-Setup.sql", import.meta.url), "utf8");
  await db.exec(setup);
  await db.exec(setup);
  await db.exec(`set role anon; do $$ begin
    assert (select count(*) from public.read_side_notes()) = 19;
  end $$; reset role;`);
  console.log("Archive migrations, seed data and integrity checks passed.");
} finally {
  await db.close();
}
