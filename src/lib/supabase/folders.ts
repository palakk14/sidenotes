import type { createClient } from "./server";

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Folder = { id: string; name: string; parent_id: string | null; visibility: string };

// Build paths only for active folders reachable from the root, including private
// ones. Only call after verifying the owner.
export async function destinations(db: Awaited<ReturnType<typeof createClient>>) {
  const children = new Map<string | null, Folder[]>();
  for (let start = 0; ; start += 500) {
    const { data, error } = await db.from("nodes").select("id,name,parent_id,visibility")
      .eq("kind", "folder").is("deleted_at", null).order("id").range(start, start + 499);
    if (error) throw error;
    for (const row of data) {
      const siblings = children.get(row.parent_id) ?? [];
      siblings.push(row);
      children.set(row.parent_id, siblings);
    }
    if (data.length < 500) break;
  }
  const root = children.get(null)?.[0];
  if (!root) throw new Error("Missing archive root");
  const options = [{ id: root.id, name: root.name, parentId: null as string | null, path: root.name, privatePath: false }];
  for (const parent of options) {
    for (const child of children.get(parent.id) ?? []) {
      options.push({
        id: child.id, name: child.name, parentId: parent.id, path: parent.path + " / " + child.name,
        privatePath: parent.privatePath || child.visibility === "private",
      });
    }
  }
  return [options[0], ...options.slice(1).sort((a, b) => a.path.localeCompare(b.path))];
}
