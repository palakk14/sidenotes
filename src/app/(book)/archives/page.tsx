import { FolderList } from "./folder-list";
import { entries, folders } from "../../content";

export const metadata = { title: "Archives · Side Notes" };

export default function Archives() {
  return <>
    <small>Browse by folder</small>
    <h1>My Archives</h1>
    <FolderList items={folders.map(name => ({
      name, count: entries.filter(entry => entry.folder === name).length,
    }))} />
  </>;
}
