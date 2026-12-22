import { FolderList } from "../folder-list";

export const metadata = { title: "Archive folder · Side Notes" };

export default async function Folder({ params }: PageProps<"/archives/[folder]">) {
  return <FolderList folder={(await params).folder} />;
}
