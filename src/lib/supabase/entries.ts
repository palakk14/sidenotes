import { createClient as anonymousClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";
import { cache } from "react";
import { createClient } from "./server";
import { getOwner } from "./owner";

import { searchMetadata, type SearchFields } from "./search";

export type Entry = SearchFields & {
  id: string; slug: string; title: string; body: string; folder: string;
  date: string; blog: boolean; visibility: "public" | "private";
  cover?: string; pinned?: boolean; published_at?: string | null;
  hidden_parent: boolean; published: boolean; feed: boolean;
};

export const readEntries = cache(async (previews = false) => {
  const db = await createClient(true);
  const owner = Boolean(await getOwner(db));
  const entries: Entry[] = [];
  let legacy: typeof db | undefined;
  for (let start = 0; ;) {
    const query = legacy ? legacy.rpc("read_side_notes", {}, { get: true })
      : db.rpc("side_notes_feed", { previews }, { get: true })
        .order("pinned", { ascending: false })
        .order("published_at", { ascending: false, nullsFirst: false });
    const { data, error } = await query
      .order("entry_date", { ascending: false }).order("id").range(start, start + 499);
    if (error?.code === "PGRST202" && !legacy && !start) {
      // Until the feed migration is installed, use the public snapshot for previews.
      const { url, key } = supabaseConfig();
      legacy = previews ? anonymousClient(url, key, { auth: { persistSession: false } }) : db;
      continue;
    }
    if (error?.code === "PGRST202") return { entries, owner, pending: true };
    if (error) throw new Error("Couldn’t load entries.");
    for (const row of data) {
      if (previews && (!row.published || !row.feed)) continue;
      entries.push({ ...row, date: new Date(previews && row.published_at ? row.published_at : row.entry_date).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", timeZone: "UTC",
      }) });
    }
    if (data.length < 500) break;
    start += data.length;
  }
  if (!previews && entries.length) {
    const metadata = await searchMetadata(db);
    for (const entry of entries) Object.assign(entry, metadata.get(entry.id));
  }
  return { entries, owner, pending: false };
});
