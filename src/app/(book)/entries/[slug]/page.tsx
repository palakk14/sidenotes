import { createClient } from "@/lib/supabase/server";
import { EntryEditor } from "../../entry-editor";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readEntries } from "@/lib/supabase/entries";
import { EntryPrivacy } from "../../entry-privacy";

async function getEntry(slug: string) {
  const { entries } = await readEntries();
  return entries.find(entry => entry.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/entries/[slug]">) {
  return { title: (await getEntry((await params).slug)).title + " · Side Notes" };
}

export default async function Entry({ params }: PageProps<"/entries/[slug]">) {
  const { owner } = await readEntries();
  const entry = await getEntry((await params).slug);
  let draft;
  if (owner) {
    const db = await createClient();
    const { data, error } = await db.from("entries").select("draft_metadata,entry_date,editor_type")
      .eq("node_id", entry.id).single();
    if (error) throw new Error("Couldn’t load this draft.");
    const tags = data.draft_metadata.tags;
    draft = { ...entry, draftDate: data.draft_metadata.date ?? data.entry_date,
      tags: Array.isArray(tags) ? tags.filter(tag => typeof tag === "string") : [], editor: data.editor_type };
  }
  const detail = <div className="entry-detail">
    <small>{draft?.draftDate ?? entry.date} · {entry.blog ? "Blog" : "Diary"}</small>
    <h1>{entry.title}</h1>
    {draft && <EntryEditor entry={draft} />}
    <p className="entry-text">{entry.body}</p>
    {draft && draft.tags.length > 0 && <small>{draft.tags.join(" · ")}</small>}
    <div className="book-links">
      <Link href="/archives">My Archives</Link>
      <Link href="/entries">All entries</Link>
      {entry.blog && <Link href="/blogs">All blogs</Link>}
    </div>
  </div>;
  return owner ? <EntryPrivacy entry={entry}>{detail}</EntryPrivacy> : detail;
}
