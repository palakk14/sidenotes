import { destinations, uuid } from "@/lib/supabase/folders";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(_: Request, context: RouteContext<"/api/nodes/[id]/[view]">) {
  if (!(await getOwner())) return reply({ error: "Owner sign-in required." }, 401);
  const { id, view } = await context.params;
  if (!uuid.test(id) || !["path", "children"].includes(view)) {
    return reply({ error: "Unknown folder or view." }, 404);
  }
  try {
    const db = await createClient();
    const folders = await destinations(db);
    const byId = new Map(folders.map(item => [item.id, item]));
    const current = byId.get(id);
    if (!current) return reply({ error: "Folder not found." }, 404);

    const path = [];
    let item: typeof current | undefined = current;
    while (item) {
      path.unshift({ id: item.id, name: item.name });
      item = item.parentId ? byId.get(item.parentId) : undefined;
    }
    if (view === "path") return reply({ path });

    const children = [];
    for (let start = 0; ; start += 500) {
      const { data, error } = await db.from("nodes").select("id,name,kind,visibility")
        .eq("parent_id", id).is("deleted_at", null)
        .order("kind", { ascending: false }).order("name").order("id").range(start, start + 499);
      if (error) throw error;
      children.push(...data);
      if (data.length < 500) break;
    }
    return reply({ path, children, privatePath: current.privatePath });
  } catch {
    return reply({ error: "Couldn’t open this folder." }, 503);
  }
}
