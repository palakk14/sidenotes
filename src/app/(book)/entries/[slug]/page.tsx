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
  const detail = <div className="entry-detail">
    <small>{entry.date} · {entry.blog ? "Blog" : "Diary"}</small>
    <h1>{entry.title}</h1>
    <p>{entry.body}</p>
    <div className="book-links">
      <Link href="/archives">My Archives</Link>
      <Link href="/entries">All entries</Link>
      {entry.blog && <Link href="/blogs">All blogs</Link>}
    </div>
  </div>;
  return owner ? <EntryPrivacy entry={entry}>{detail}</EntryPrivacy> : detail;
}
