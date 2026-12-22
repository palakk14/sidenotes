import { FolderList } from "../folder-list";

export default async function Trash({ searchParams }: PageProps<"/archives/trash">) {
  const { from } = await searchParams;
  const section = from === "gallery" || from === "blogs" || from === "entries" ? from : "archives";
  return <FolderList trashFrom={section} />;
}
