import { entries } from "../../content";
import { EntryList } from "../entry-list";

export const metadata = { title: "All Entries · Side Notes" };

export default function Entries() {
  return <>
    <small>From the diary</small>
    <h1>All Entries</h1>
    <EntryList items={entries} />
  </>;
}
