import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { mediaTypes, maxBytes } from "@/lib/media";
import { uuid } from "@/lib/supabase/folders";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const bucket = "sidenotes-private";
const fields = "id,original_name,mime_type,size_bytes";

export async function GET(request: Request) {
  const db = await createClient();
  const owner = await getOwner(db);
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  if (id === null) {
    if (!owner) return fail("Owner sign-in required.", 401);
    const page = Number(params.get("page") ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return fail("Invalid page.", 400);
    const size = params.has("page") ? 48 : 5;
    const { data, error } = await db.from("media").select(fields + ",visibility")
      .order("created_at", { ascending: false }).order("id").range(page * size, (page + 1) * size - 1);
    if (error) return fail("Couldn’t load recent uploads.", 503);
    return Response.json(data, { headers });
  }
  if (!uuid.test(id)) return fail("Invalid media ID.", 400);
  const { data, error } = await (owner
    ? db.from("media").select("mime_type")
    : db.rpc("gallery_media", {}, { get: true })).eq("id", id).maybeSingle<{ mime_type: string }>();
  if (error) return fail("Couldn’t load media.", 503);
  const thumbnail = params.has("thumbnail");
  if (!data || (thumbnail && !data.mime_type.startsWith("image/"))) return fail("Media unavailable.", 404);
  const key = id + (thumbnail ? "/thumb.webp" : owner ? "/original" : "/shared");
  const file = await db.storage.from(bucket).download(key);
  if (file.error) return fail("Media unavailable.", 404);
  const type = thumbnail || (!owner && data.mime_type.startsWith("image/")) ? "image/webp" : data.mime_type;
  const size = file.data.size;
  const responseHeaders = { ...headers, "Content-Type": type, "Accept-Ranges": "bytes" };
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    return new Response(file.data.slice(start, end + 1), { status: 206, headers: {
      ...responseHeaders, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1),
    } });
  }
  return new Response(file.data, { headers: { ...responseHeaders, "Content-Length": String(size) } });
}

async function inspect(bytes: Buffer, type: string) {
  const detected = await fileTypeFromBuffer(bytes);
  if (detected?.mime !== type) throw new Error("Type mismatch");
  if (!type.startsWith("image/")) return null;
  const image = sharp(bytes, { limitInputPixels: 40000000, failOn: "warning" });
  const info = await image.metadata();
  const thumbnail = await image.autoOrient().resize(360, 360, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  return { thumbnail, width: info.autoOrient.width, height: info.autoOrient.height };
}

export async function POST(request: Request) {
  const db = await createClient();
  if (!await getOwner(db)) return fail("Owner sign-in required.", 401);
  const type = request.headers.get("content-type") ?? "";
  if (!mediaTypes.includes(type)) return fail("Unsupported file type.", 415);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 1) return fail("Choose a non-empty file.", 400);
  if (size > maxBytes(type)) return fail("This file exceeds the size limit.", 413);
  let name: string;
  let caption: string;
  try {
    caption = decodeURIComponent(request.headers.get("x-caption") ?? "").trim();
  } catch { return fail("Invalid caption.", 400); }
  if (caption.length > 80) return fail("Use up to 80 characters for the caption.", 400);
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "").trim();
  } catch { return fail("Invalid filename.", 400); }
  if (!name || name.length > 255 || /[\\/\p{Cc}]/u.test(name)) return fail("Invalid filename.", 400);
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length !== size) return fail("Incomplete upload.", 400);
  const image = await inspect(bytes, type).catch(() => false as const);
  if (image === false) return fail("File is damaged, too large to decode or has the wrong type.", 415);

  const id = crypto.randomUUID();
  const storage = db.storage.from(bucket);
  const uploaded: string[] = [];
  async function put(path: string, content: Buffer, contentType: string) {
    const { error } = await storage.upload(path, content, { contentType, cacheControl: "0" });
    if (error) throw error;
    uploaded.push(path);
  }
  try {
    const storage_key = id + "/original";
    const thumbnail_key = image ? id + "/thumb.webp" : null;
    await put(storage_key, bytes, type);
    if (image && thumbnail_key) await put(thumbnail_key, image.thumbnail, "image/webp");
    const { data, error } = await db.from("media").insert({
      id, ...(caption && { caption }), original_name: name, storage_key, thumbnail_key, mime_type: type,
      size_bytes: size, width: image?.width, height: image?.height,
    }).select(fields).single();
    if (error) throw error;
    return Response.json(data, { status: 201, headers });
  } catch {
    if (uploaded.length) await storage.remove(uploaded).catch(() => null);
    return fail("Upload failed. Check your media storage setup and try again.", 503);
  }
}

export async function PATCH(request: Request) {
  const db = await createClient();
  if (!await getOwner(db)) return fail("Owner sign-in required.", 401);
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !uuid.test(body.id)) return fail("Invalid media ID.", 400);
  if ("caption" in body) {
    if (typeof body.caption !== "string" || body.caption.length > 80) return fail("Use up to 80 characters.", 400);
    const result = await db.from("media").update({ caption: body.caption.trim() })
      .eq("id", body.id).select("id").maybeSingle();
    if (result.error || !result.data) return fail("Couldn’t save the caption. Check the captions migration.", 503);
    return Response.json({ id: body.id }, { headers });
  }
  if (!["private", "public"].includes(body.visibility)) return fail("Invalid visibility.", 400);
  const { id, visibility } = body;
  const { data, error } = await db.from("media").select("mime_type,visibility").eq("id", id).maybeSingle();
  if (error) return fail("Check the media visibility migration.", 503);
  if (!data) return fail("Media unavailable.", 404);
  if (visibility === "public" && data.visibility !== "public") {
    // Never grant visitors access to originals. Re-encoding also removes photo GPS data.
    const storage = db.storage.from(bucket);
    const source = await storage.download(id + "/original");
    if (source.error) return fail("Couldn’t read the original.", 503);
    const image = data.mime_type.startsWith("image/");
    const bytes = Buffer.from(await source.data.arrayBuffer());
    const shared = image ? await sharp(bytes).autoOrient().resize(2048, 2048, {
      fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 88 }).toBuffer().catch(() => null) : bytes;
    if (!shared) return fail("Couldn’t prepare this photo.", 422);
    const upload = await storage.upload(id + "/shared", shared, {
      contentType: image ? "image/webp" : data.mime_type, upsert: true, cacheControl: "0",
    });
    if (upload.error) return fail("Couldn’t prepare the public copy.", 503);
  }
  const result = await db.from("media").update({ visibility }).eq("id", id).select("id").maybeSingle();
  if (result.error || !result.data) return fail("Couldn’t change visibility.", 503);
  return Response.json({ id, visibility }, { headers });
}

export async function DELETE(request: Request) {
  const db = await createClient();
  if (!await getOwner(db)) return fail("Owner sign-in required.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !uuid.test(id)) return fail("Invalid media ID.", 400);
  // The foreign key prevents a concurrent draft save from losing its file.
  const result = await db.rpc("remove_unused_media", { target: id });
  if (result.error?.code === "PT409") return fail("Still attached to the Gallery, an album, About Me, a draft, published entry or item in Trash. Detach it there first.", 409);
  if (result.error) return fail("Couldn’t remove this file. Check the entry media migration.", 503);
  const cleanup = await db.storage.from(bucket).remove(["original", "thumb.webp", "shared"].map(key => id + "/" + key));
  if (cleanup.error) return fail("Removed from the library. Retry to finish clearing storage.", 503);
  return Response.json({ removed: true }, { headers });
}
