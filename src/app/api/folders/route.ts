import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Folder = { id: string; name: string; parent_id: string | null; visibility: string };

// Build paths only for active folders reachable from the root, including private
// ones. This list is exclusively for the signed-in owner's destination picker.
async function destinations(db: Awaited<ReturnType<typeof createClient>>) {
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
  const options = [{ id: root.id, path: root.name, privatePath: false }];
  for (const parent of options) {
    for (const child of children.get(parent.id) ?? []) {
      options.push({
        id: child.id, path: parent.path + " / " + child.name,
        privatePath: parent.privatePath || child.visibility === "private",
      });
    }
  }
  return [options[0], ...options.slice(1).sort((a, b) => a.path.localeCompare(b.path))];
}

export async function GET() {
  if (!(await getOwner())) return fail("Owner sign-in required.", 401);
  try {
    const folders = await destinations(await createClient());
    return Response.json({ folders }, { headers });
  } catch {
    return fail("Couldn’t load archive folders.", 503);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `${new URL(request.url).protocol}//${host}`) return fail("Invalid origin.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Expected JSON.", 415);
  }
  if (!(await getOwner())) return fail("Sign in again to create folders.", 401);
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 120 || name === "." || name === ".." || /[/\\]|\p{Cc}/u.test(name)) {
    return fail("Use 1–120 characters without slashes or control characters.", 400);
  }
  const { visibility = "private", parentId = null } = body;
  if (visibility !== "private" && visibility !== "public") return fail("Invalid visibility.", 400);
  if (parentId !== null && (typeof parentId !== "string" || !uuid.test(parentId))) {
    return fail("Invalid parent folder.", 400);
  }

  const db = await createClient();
  const folders = await destinations(db).catch(() => null);
  if (!folders) return fail("Couldn’t load archive folders.", 503);
  const parent = parentId === null ? folders[0] : folders.find(folder => folder.id === parentId);
  if (!parent) return fail("Choose an existing folder outside the trash.", 404);
  const path = parent.path + " / " + name;
  if (folders.some(folder => folder.path === path)) return fail("That folder already exists here.", 409);

  const { data, error } = await db.from("nodes")
    .insert({ name, kind: "folder", visibility, parent_id: parent.id })
    .select("id,name,parent_id,visibility").single();
  if (error) {
    if (error.code === "23505") return fail("That folder already exists here.", 409);
    if (error.code === "23503") return fail("Parent folder no longer exists.", 409);
    return fail("Couldn’t save the folder. Please check the archive and try again.", 503);
  }
  return Response.json({ folder: data, path }, { status: 201, headers });
}
