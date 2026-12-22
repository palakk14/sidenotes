import Link from "next/link";
import { notFound } from "next/navigation";
import { entries, folders } from "../../../content";
import { EntryList } from "../../entry-list";

export function generateStaticParams() {
  return folders.map(name => ({ folder: name.toLowerCase() }));
}

export default async function Folder({ params }: PageProps<"/archives/[folder]">) {
  const { folder } = await params;
  const name = folders.find(item => item.toLowerCase() === folder);
  if (!name) notFound();
  return <>
    <small><Link href="/archives">← Archives</Link> / Folder</small>
    <h1>{name}</h1>
    <EntryList items={entries.filter(entry => entry.folder === name)} />
  </>;
}
