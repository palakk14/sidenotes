import { SampleFolders } from "./sample-folders";
import { FolderCard } from "../ui";
import { entries, folders, galleryPhotos } from "../../content";

export const metadata = { title: "Workspace preview · Side Notes", robots: { index: false } };

export default function Workspace() {
  return <>
    <small>Side Notes OS · Read-only preview</small>
    <h1>Workspace</h1>
    <p>Explore the sample library. Owner sign-in and editing aren’t available yet.</p>
    <div className="file-tabs">
      <FolderCard href="/entries" title="Diary" count={`${entries.length} entries`} />
      <FolderCard href="/archives" title="Archives" count={`${folders.length} sample folders`} />
      <FolderCard href="/gallery" title="Gallery" count={`${galleryPhotos.length} photos`} />
    </div>
    <SampleFolders />
  </>;
}
