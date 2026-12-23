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
  if (editing && body?.action === "selection") {
    const { ids, source, operation, parentId } = body;
    if (!Array.isArray(ids) || !ids.length || !ids.every(id => typeof id === "string" && uuid.test(id)) ||
        !["copy", "move", "trash"].includes(operation) || typeof source !== "string" || !uuid.test(source) ||
        (operation !== "trash" && (typeof parentId !== "string" || !uuid.test(parentId)))) {
      return fail("Invalid selection.", 400);
    }
    const db = await createClient();
    const { data, error } = await db.rpc("apply_archive_selection", {
      item_ids: ids, source_parent: source, operation, destination_id: operation === "trash" ? null : parentId,
    });
    if (error?.code === "PGRST202") return fail("Run the archive selection SQL update first.", 503);
    if (error) return fail("Check the selected items and destination for changes or matching folder names.", 409);
    return Response.json({ count: data }, { headers });
  }
  const trash = editing && body?.action === "trash";
  const restore = editing && body?.action === "restore";
  const privacy = editing && body?.action === "privacy";
  if (privacy && body.visibility === undefined) return fail("Choose a visibility.", 400);
  const copying = editing && body?.action === "copy";
  const moving = editing && body?.action === "move";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!copying && !privacy && !trash && !restore && !moving && (!name || name.length > 120 || name === "." || name === ".." || /[/\\]|\p{Cc}/u.test(name))) {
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
    if (copying) {
      const destination = folders.find(folder => folder.id === parentId);
      if (!destination) return fail("Choose an available folder.", 400);
      const { data, error } = await db.rpc("copy_archive_item", {
        source_id: body.id, destination_id: destination.id,
      });
      if (error?.code === "PGRST202") return fail("Run the Copy SQL update first.", 503);
      if (error || !data) return fail("Couldn’t copy this item. Check the destination and try again.", 409);
      return Response.json({ id: data, destination: destination.path }, { headers });
    }
    if (privacy || ((moving || trash) && body.kind === "entry")) {
      const { data: item, error: lookup } = await db.from("nodes")
        .select("id,kind,parent_id,visibility").eq("id", body.id).is("deleted_at", null).maybeSingle();
      if (lookup) return fail("Couldn’t load this item.", 503);
      const source = folders.find(folder => folder.id === item?.parent_id);
      if (!item || !source) return fail("Item unavailable.", 404);
      if (!privacy) {
        if (item.kind !== "entry") return fail("Entry unavailable.", 404);
        const destination = folders.find(folder => folder.id === parentId);
        if (moving && (!destination || destination.id === source.id)) return fail("Choose another folder.", 409);
        const changes = trash ? {
          deleted_at: new Date().toISOString(), deleted_batch_id: crypto.randomUUID(), original_parent_id: source.id,
        } : {
          parent_id: destination!.id,
          ...(source.privatePath && !destination!.privatePath ? { visibility: "private" } : {}),
        };
        const { data, error } = await db.from("nodes").update(changes)
          .eq("id", item.id).eq("parent_id", source.id).eq("kind", "entry")
          .is("deleted_at", null).select("id,name").maybeSingle();
        if (error || !data) return fail("Couldn’t update the entry. Refresh and retry.", 409);
        return Response.json({ folder: data, destination: destination?.path }, { headers });
      }
      const { data, error } = await db.from("nodes").update({ visibility })
        .eq("id", item.id).eq("parent_id", item.parent_id).eq("visibility", item.visibility)
        .is("deleted_at", null).select("id,name,visibility").maybeSingle();
      if (error) return fail("Couldn’t save privacy. Please try again.", 503);
      if (!data) return fail("Item changed. Refresh before trying again.", 409);
      return Response.json({ folder: data }, { headers });
    }
    if (restore) {
      const { data: removed, error } = await db.from("nodes")
        .select("id,kind,name,parent_id,deleted_batch_id").eq("id", body.id)
        .not("deleted_at", "is", null).maybeSingle();
      if (error) return fail("Couldn’t load Trash.", 503);
      if (!removed?.deleted_batch_id) return fail("Item no longer in Trash.", 404);
      const parent = folders.find(folder => folder.id === (parentId ?? removed.parent_id));
      if (!parent) return fail("Choose an available destination or restore the parent folder first.", 409);
      if (removed.kind === "folder" && folders.some(folder => folder.parentId === parent.id && folder.name === removed.name)) {
        return fail("A folder with that name already exists in " + parent.path + ". Choose another destination.", 409);
      }
      const result = await db.from("nodes")
        .update({
          deleted_at: null, deleted_batch_id: null, original_parent_id: null, parent_id: parent.id,
          ...(parent.id !== removed.parent_id ? { visibility: "private" } : {}),
        })
        .eq("id", removed.id).eq("deleted_batch_id", removed.deleted_batch_id)
        .eq("parent_id", removed.parent_id).select("id,name").maybeSingle();
      if (result.error || !result.data) return fail("Couldn’t restore this item. Refresh and retry.", 409);
      return Response.json({ folder: result.data, destination: parent.path }, { headers });
    }
    const target = folders.find(folder => folder.id === body.id);
    if (!target) return fail("Folder no longer available.", 404);
    if (!target.parentId) return fail("My Archives cannot be changed.", 403);
    if (trash) {
      // Archive queries only traverse active parents. Keep the subtree attached
      // so restoring this folder leaves separately trashed children untouched.
      const { data, error } = await db.from("nodes").update({
        deleted_at: new Date().toISOString(), deleted_batch_id: crypto.randomUUID(),
        original_parent_id: target.parentId,
      }).eq("id", target.id).eq("kind", "folder").eq("parent_id", target.parentId)
        .is("deleted_at", null).select("id,name").maybeSingle();
      if (error || !data) return fail("Couldn’t move this folder to Trash. Refresh and retry.", 409);
      return Response.json({ folder: data }, { headers });
    }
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
