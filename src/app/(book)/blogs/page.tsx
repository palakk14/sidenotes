import { readEntries } from "@/lib/supabase/entries";
import { EntryList } from "../entry-list";

export const metadata = { title: "Blogs · Side Notes" };

export default async function Blogs() {
  const { entries, owner, pending } = await readEntries();
  if (pending) return <p>Entry setup is pending.</p>;
  return <>
    <small>Longer reads</small>
    <h1>Blogs</h1>
    <EntryList blog owner={owner} items={entries.filter(entry => owner || entry.feed).filter(entry => entry.blog)} />
  </>;
}
