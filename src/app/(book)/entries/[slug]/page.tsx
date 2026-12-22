import Link from "next/link";
import { notFound } from "next/navigation";
import { entries } from "../../../content";

export function generateStaticParams() {
  return entries.map(({ slug }) => ({ slug }));
}

function getEntry(slug: string) {
  return entries.find(entry => entry.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/entries/[slug]">) {
  return { title: getEntry((await params).slug).title + " · Side Notes" };
}

export default async function Entry({ params }: PageProps<"/entries/[slug]">) {
  const entry = getEntry((await params).slug);
  return <>
    <small>{entry.date} · {entry.blog ? "Blog" : "Diary"}</small>
    <h1>{entry.title}</h1>
    <p>{entry.body}</p>
    <div className="book-links">
      <Link href={`/archives/${entry.folder.toLowerCase()}`}>{entry.folder} folder</Link>
      <Link href="/entries">All entries</Link>
      {entry.blog && <Link href="/blogs">All blogs</Link>}
    </div>
  </>;
}
