import type { createClient } from "./server";

export type SearchFields = {
  created_at?: string;
  modified_at?: string;
  tags?: string[];
};

export async function searchMetadata(db: Awaited<ReturnType<typeof createClient>>, includeBody = false) {
  const index = new Map<string, SearchFields & { body?: string }>();
  for (let start = 0; ; start += 500) {
    const { data, error } = await db.rpc("archive_search_metadata", { include_body: includeBody }, { get: true })
      .order("id").range(start, start + 499);
    if (error?.code === "PGRST202") return index;
    if (error) throw error;
    for (const row of data) {
      index.set(row.id, {
        created_at: row.created_at, modified_at: row.modified_at,
        tags: Array.isArray(row.tags) ? row.tags.filter((tag: unknown) => typeof tag === "string") : [],
        ...(includeBody && { body: row.body ?? "" }),
      });
    }
    if (data.length < 500) return index;
  }
}
