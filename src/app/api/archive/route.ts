import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

type Row = { id: string; parent_id: string | null; name: string; kind: "folder" | "entry"; visibility?: string };

export async function GET() {
  try {
    const owner = Boolean(await getOwner());
    const db = await createClient();
    const rows: Row[] = [];
    for (let start = 0; ; start += 500) {
      const query = owner
        ? db.from("nodes").select("id,parent_id,name,kind,visibility").is("deleted_at", null)
        : db.rpc("public_archive_index", {}, { get: true });
      const { data, error } = await query.order("id").range(start, start + 499);
      if (!owner && error?.code === "PGRST202") {
        // Pre-migration databases expose only public top-level names.
        const sample = await db.rpc("sample_folders", {}, { get: true });
        if (sample.error) throw sample.error;
        return Response.json({ owner: false, topLevel: sample.data }, { headers });
      }
      if (error || !data) throw error;
      rows.push(...data);
      if (data.length < 500) break;
    }

    const root = rows.find(row => row.parent_id === null);
    if (!root) throw new Error("Archive unavailable");
    const children = new Map<string, Row[]>();
    for (const row of rows) {
      if (!row.parent_id) continue;
      const siblings = children.get(row.parent_id) ?? [];
      siblings.push(row);
      children.set(row.parent_id, siblings);
    }
    const nodes = [{ ...root, privatePath: false }];
    for (const parent of nodes) {
      if (parent.kind !== "folder") continue;
      for (const row of children.get(parent.id) ?? []) {
        nodes.push({ ...row, privatePath: parent.privatePath || row.visibility === "private" });
      }
    }
    return Response.json({ owner, nodes }, { headers });
  } catch {
    return Response.json({ error: "Archive unavailable." }, { status: 503, headers });
  }
}
