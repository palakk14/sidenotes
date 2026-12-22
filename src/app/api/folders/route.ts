import { destinations, uuid } from "@/lib/supabase/folders";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

export async function GET() {
  if (!(await getOwner())) return fail("Owner sign-in required.", 401);
  try {
    const folders = await destinations(await createClient());
    return Response.json({ folders }, { headers });
  } catch {
    return fail("Couldn’t load archive folders.", 503);
  }
}

export function POST(request: Request) {
  return saveFolder(request, false);
}

export function PATCH(request: Request) {
  return saveFolder(request, true);
}

async function saveFolder(request: Request, rename: boolean) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `${new URL(request.url).protocol}//${host}`) return fail("Invalid origin.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Expected JSON.", 415);
  }
  if (!(await getOwner())) return fail("Sign in again to manage folders.", 401);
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
  if (rename) {
    if (typeof body.id !== "string" || !uuid.test(body.id)) return fail("Invalid folder.", 400);
    const target = folders.find(folder => folder.id === body.id);
    if (!target) return fail("Folder no longer available.", 404);
    if (!target.parentId) return fail("My Archives cannot be renamed.", 403);
    if (folders.some(folder => folder.parentId === target.parentId && folder.id !== target.id && folder.name === name)) {
      return fail("That folder already exists here.", 409);
    }
    const { data, error } = await db.from("nodes").update({ name })
      .eq("id", target.id).eq("kind", "folder").eq("parent_id", target.parentId)
      .eq("name", target.name).is("deleted_at", null)
      .select("id,name").maybeSingle();
    if (error) return fail("Couldn’t rename this folder. Please try again.", 503);
    if (!data) return fail("Folder changed. Refresh before trying again.", 409);
    return Response.json({ folder: data }, { headers });
  }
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
