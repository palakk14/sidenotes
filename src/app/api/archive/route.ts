import { searchMetadata } from "@/lib/supabase/search";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

type Row = { id: string; parent_id: string | null; name: string; kind: "folder" | "entry"; visibility?: string; deleted_at?: string | null };

export async function GET() {
  try {
    const owner = Boolean(await getOwner());
    const db = await createClient();
    const rows: Row[] = [];
    for (let start = 0; ; start += 500) {
      const query = owner
        ? db.from("nodes").select("id,parent_id,name,kind,visibility,deleted_at")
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
      if (!row.parent_id || row.deleted_at) continue;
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
    const metadata = await searchMetadata(db, true);
    for (const node of nodes) Object.assign(node, metadata.get(node.id));
    if (!owner) return Response.json({ owner, nodes }, { headers });
    const active = new Set(nodes.map(node => node.id));
    const byId = new Map(rows.map(row => [row.id, row]));
    const trash = rows.filter(row => row.deleted_at).map(row => {
      const parent = byId.get(row.parent_id!);
      return {
        id: row.id, name: row.name, kind: row.kind, deletedAt: row.deleted_at,
        parentId: row.parent_id, parent: parent?.name, available: !!parent && active.has(parent.id),
      };
    }).sort((a, b) => Date.parse(b.deletedAt!) - Date.parse(a.deletedAt!));
    // Descendants of a trashed folder are excluded from the active tree too.
    const trashIds = rows.filter(row => !active.has(row.id)).map(row => row.id);
    return Response.json({ owner, nodes, trash, trashIds }, { headers });
  } catch {
    return Response.json({ error: "Archive unavailable." }, { status: 503, headers });
  }
}
