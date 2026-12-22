import { readEntries } from "@/lib/supabase/entries";
import { EntryList } from "../entry-list";

export const metadata = { title: "All Entries · Side Notes" };

export default async function Entries() {
  const { entries, owner, pending } = await readEntries();
  if (pending) return <p>Entry setup is pending.</p>;
  return <>
    <small>From the diary</small>
    <h1>All Entries</h1>
    <EntryList owner={owner} items={entries.filter(entry => owner || entry.feed)} />
  </>;
}
