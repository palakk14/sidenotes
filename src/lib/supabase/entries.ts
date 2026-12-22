import { cache } from "react";
import { createClient } from "./server";
import { getOwner } from "./owner";

export type Entry = {
  id: string; slug: string; title: string; body: string; folder: string;
  date: string; blog: boolean; visibility: "public" | "private";
  hidden_parent: boolean; published: boolean; feed: boolean;
};

export const readEntries = cache(async () => {
  const db = await createClient(true);
  const owner = Boolean(await getOwner(db));
  const entries: Entry[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await db.rpc("read_side_notes", {}, { get: true })
      .order("entry_date", { ascending: false }).order("id").range(start, start + 499);
    if (error?.code === "PGRST202") return { entries, owner, pending: true };
    if (error) throw new Error("Couldn’t load entries.");
    for (const row of data) {
      entries.push({ ...row, date: new Date(row.entry_date).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", timeZone: "UTC",
      }) });
    }
    if (data.length < 500) break;
  }
  return { entries, owner, pending: false };
});
