import { createClient } from "@/lib/supabase/server";
import { readEntries } from "@/lib/supabase/entries";
import { EntryList } from "../entry-list";

export const metadata = { title: "Blogs · Side Notes" };

export default async function Blogs() {
  const { entries, owner, pending } = await readEntries();
  if (pending) return <p>Entry setup is pending.</p>;
  const items = entries.filter(entry => entry.blog && (owner || entry.feed));
  const db = await createClient(true);
  const covers = new Map<string, string>();
  for (let start = 0; items.length; start += 500) {
    const { data, error } = await db.rpc("blog_covers", {}, { get: true }).order("id").range(start, start + 499);
    if (error?.code === "PGRST202") break;
    if (error) throw new Error("Couldn’t load blog covers.");
    for (const row of data) covers.set(row.id, row.cover_id);
    if (data.length < 500) break;
  }
  return <>
    <small>Longer reads</small>
    <h1>Blogs</h1>
    <EntryList blog owner={owner} items={items.map(entry => ({ ...entry, cover: covers.get(entry.id) }))} />
  </>;
}
