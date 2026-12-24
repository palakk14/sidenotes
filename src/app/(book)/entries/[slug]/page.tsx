import { readingTime } from "@/lib/blog";
import { DraftHistory } from "../../draft-history";
import { createClient } from "@/lib/supabase/server";
import { RichContent } from "../../rich-content";

import { EntryPreview } from "../../entry-preview";
import { EntryEditor, type Draft } from "../../entry-editor";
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
  let draft: Draft | undefined;
  if (owner) {
    const db = await createClient(true);
    const { data, error } = await db.from("entries").select("draft_metadata,entry_date,editor_type,updated_at,draft_content")
      .eq("node_id", entry.id).single();
    if (error) throw new Error("Couldn’t load this draft.");
    const tags = data.draft_metadata.tags;
    draft = { ...entry, document: data.draft_content.document, media: data.draft_metadata.media ?? [], version: data.updated_at, body: data.draft_content.text ?? entry.body, draftDate: data.draft_metadata.date ?? data.entry_date,
      tags: Array.isArray(tags) ? tags.filter(tag => typeof tag === "string") : [], editor: data.editor_type };
  }
  const client = await createClient(true);
  const blocks = await client.rpc("entry_media_blocks", { target: entry.id }, { get: true });
  const attachments = blocks.error?.code === "PGRST202"
    ? await client.rpc("entry_attachments", { target: entry.id }, { get: true }) : blocks;
  if (attachments.error) throw new Error("Couldn’t load attached media.");
  const files = attachments.data ?? [];
  if (draft) draft.files = files;
  const document = owner ? draft?.document :
    (await client.rpc("published_document", { target: entry.id }, { get: true })).data;
  const tags = draft?.tags ?? (entry.blog ? entry.tags : []) ?? [];
  const detail = <div className="entry-detail">
    <div className="entry-meta">
      <small>{draft ? new Date(draft.draftDate).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", timeZone: "UTC",
      }) : entry.date} · {entry.blog ? "Blog · " + readingTime(entry.body) : "Diary"}</small>
      {draft && !entry.published && <small className="draft-label">Unpublished</small>}
    </div>
    <h1>{entry.title}</h1>
    {draft && <div className="entry-actions">
      <EntryEditor entry={draft} />
      <EntryPreview entry={draft} files={files} />
      <DraftHistory id={entry.id} version={draft.version} />
    </div>}
    <RichContent document={document} text={entry.body} files={files} />
    {tags.length > 0 && <div className="entry-tags">{tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}
    <div className="book-links">
      <Link href="/archives">My Archives</Link>
      <Link href="/entries">All entries</Link>
      {entry.blog && <Link href="/blogs">All blogs</Link>}
    </div>
  </div>;
  return owner ? <EntryPrivacy entry={entry} detail>{detail}</EntryPrivacy> : detail;
}
