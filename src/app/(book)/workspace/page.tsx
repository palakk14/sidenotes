import { WorkspaceFolders } from "./create-folder";
import { FolderCard } from "../ui";
import { readEntries } from "@/lib/supabase/entries";
import { galleryPhotos } from "../../content";

export const metadata = { title: "Workspace preview · Side Notes", robots: { index: false } };

export default async function Workspace() {
  const { entries } = await readEntries();
  return <>
    <small>Side Notes OS</small>
    <h1>Workspace</h1>
    <p>Browse your live archive alongside the diary and gallery.</p>
    <div className="file-tabs">
      <FolderCard href="/entries" title="Diary" count={`${entries.length} entries`} />
      <FolderCard href="/archives" title="Archives" count="Live folders" />
      <FolderCard href="/gallery" title="Gallery" count={`${galleryPhotos.length} photos`} />
    </div>
    <WorkspaceFolders />
  </>;
}
