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

async function saveFolder(request: Request, editing: boolean) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `${new URL(request.url).protocol}//${host}`) return fail("Invalid origin.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Expected JSON.", 415);
  }
  if (!(await getOwner())) return fail("Sign in again to manage folders.", 401);
  const body = await request.json().catch(() => null);
  const moving = editing && body?.action === "move";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!moving && (!name || name.length > 120 || name === "." || name === ".." || /[/\\]|\p{Cc}/u.test(name))) {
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
  if (editing) {
    if (typeof body.id !== "string" || !uuid.test(body.id)) return fail("Invalid folder.", 400);
    const target = folders.find(folder => folder.id === body.id);
    if (!target) return fail("Folder no longer available.", 404);
    if (!target.parentId) return fail("My Archives cannot be changed.", 403);
    const destination = folders.find(folder => folder.id === (moving ? parentId : target.parentId));
    if (!destination) return fail("Choose an available destination.", 404);
    if (moving) {
      if (destination.id === target.parentId) return fail("This folder is already there.", 409);
      const parents = new Map(folders.map(folder => [folder.id, folder.parentId]));
      for (let id: string | null = destination.id; id; id = parents.get(id) ?? null) {
        if (id === target.id) return fail("Cannot move a folder into itself or its contents.", 400);
      }
    }
    const nextName = moving ? target.name : name;
    if (folders.some(folder => folder.parentId === destination.id && folder.id !== target.id && folder.name === nextName)) {
      return fail("That folder already exists here.", 409);
    }
    const changes = moving ? {
      parent_id: destination.id,
      ...(target.privatePath && !destination.privatePath ? { visibility: "private" } : {}),
    } : { name };
    const { data, error } = await db.from("nodes").update(changes)
      .eq("id", target.id).eq("kind", "folder").eq("parent_id", target.parentId)
      .eq("name", target.name).is("deleted_at", null)
      .select("id,name").maybeSingle();
    if (error) return fail("Couldn’t update this folder. Please try again.", 503);
    if (!data) return fail("Folder changed. Refresh before trying again.", 409);
    return Response.json({ folder: data, destination: destination.path }, { headers });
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
