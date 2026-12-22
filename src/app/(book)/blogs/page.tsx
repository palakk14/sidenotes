import { entries } from "../../content";
import { EntryList } from "../entry-list";

export const metadata = { title: "Blogs · Side Notes" };

export default function Blogs() {
  return <>
    <small>Longer reads</small>
    <h1>Blogs</h1>
    <EntryList items={entries.filter(entry => entry.blog)} />
  </>;
}
