"use server";

import { getSchema } from "@tiptap/core";
import { extensions, safeLink, publicDocument } from "@/lib/rich-text";
import { revalidatePath } from "next/cache";
import { mediaTypes } from "@/lib/media";
import { destinations, uuid } from "@/lib/supabase/folders";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

type Saved = { id: string; slug: string; version: string };
export async function saveDraft(form: FormData, auto = false): Promise<{ saved?: Saved; error?: string; conflict?: boolean }> {
  if (!(await getOwner())) return { error: "Sign in again before saving." };
  const title = String(form.get("title") ?? "").trim();
  if (!title || title.length > 160 || title.includes("/")) {
    return { error: "Enter a title of up to 160 characters without slashes." };
  }
  const customTags = String(form.get("tags") ?? "").split(",");
  const tags = [...new Set([...form.getAll("selectedTag").map(String), ...customTags]
    .map(tag => tag.trim()).filter(Boolean))];
  const db = await createClient();
  const media = [...new Set(form.getAll("media").map(String))];

  let text = String(form.get("text") ?? "");
  let document;
  if (form.get("editor") !== "scrapbook") {
    const raw = form.get("document");
    if (typeof raw !== "string") return { error: "Wait for the editor to finish loading." };
    if (raw.length > 400000) return { error: "This entry is too long. Try splitting it into two entries." };
    try {
      const schema = getSchema(extensions);
      const doc = schema.nodeFromJSON(JSON.parse(raw));
      if (doc.type !== schema.topNodeType) throw new Error();
      doc.check();
      doc.descendants(node => {
        if (node.type.name === "mediaBlock") {
          const { id, mime } = node.attrs;
          if (typeof id !== "string" || !uuid.test(id) || !mediaTypes.includes(mime)) throw new Error();
          if (!media.includes(id)) media.push(id);
        }
        if (node.marks.some(mark => mark.type.name === "link" && !safeLink(mark.attrs.href))) throw new Error();
      });
      document = doc.toJSON();
      text = doc.textBetween(0, doc.content.size, "\n", "\n");
    } catch { return { error: "Check the formatting and link addresses before saving." }; }
  }
  const { data, error } = await db.rpc("save_versioned_draft", {
    p_media: media, p_document: document ?? null,
    p_version: form.get("version"), p_token: form.get("token"), p_auto: auto,
    p_id: form.get("id"), p_parent: form.get("parent"), p_title: title,
    p_text: text, p_date: form.get("date"),
    p_tags: tags, p_visibility: form.get("visibility"),
    p_editor: form.get("editor") ?? "standard", p_blog: form.get("blog") === "on",
  });
  if (error?.code === "PT409") return { conflict: true, error: "A newer version exists. Your edits are still here. Save a private copy or reopen the latest draft." };
  if (error?.code === "23503") return { error: "An attachment is unavailable. Remove it and try again." };
  if (error || !data?.version) return { error: error?.code === "PGRST202"
    ? "Run the autosave and draft history SQL update to save drafts."
    : "Couldn’t save this draft. Check your folder and try again." };
  if (!auto) revalidatePath("/", "layout");
  return { saved: data };
}

export type Revision = { id: string; saved_at: string; title: string; excerpt: string };
export async function listRevisions(id: string): Promise<Revision[]> {
  const db = await createClient();
  if (!await getOwner(db)) throw new Error("Sign in again.");
  const { data, error } = await db.rpc("draft_history", { target: id }, { get: true });
  if (error) throw new Error("History unavailable.");
  return data;
}

export async function restoreRevision(id: string, version: string, revision: string) {
  const db = await createClient();
  if (!await getOwner(db) || !uuid.test(revision)) return "Unable to restore.";
  const { error } = await db.rpc("save_versioned_draft", {
    p_id: id, p_version: version, p_restore: revision, p_auto: false, p_token: null,
    p_parent: null, p_title: null, p_text: null, p_date: null, p_tags: null,
    p_visibility: null, p_editor: null, p_blog: false, p_media: null, p_document: null,
  });
  if (error?.code === "PT409") return "The draft changed. Reload before restoring.";
  if (error?.code === "23503") return "This version uses media that has been deleted.";
  if (error) return "Couldn’t restore this version.";
  revalidatePath("/", "layout");
}

export async function publishDraft(id: string, version: string, expectedTitle: string, hidden: boolean) {
  if (!(await getOwner())) return { error: "Sign in again before publishing." };
  const db = await createClient();
  const { data: draft, error } = await db.from("entries")
    .select("draft_content,draft_metadata,entry_date,updated_at,published_at")
    .eq("node_id", id).single();
  const stale = { error: "This entry changed. Reload and preview it again before publishing." };
  if (error || !draft || draft.updated_at !== version) return stale;
  const { data: node } = await db.from("nodes").select("name,parent_id,visibility")
    .eq("id", id).eq("kind", "entry").is("deleted_at", null).single();
  if (!node || node.name !== expectedTitle) return stale;
  const parent = (await destinations(db)).find(folder => folder.id === node.parent_id);
  if (!parent || (parent.privatePath || node.visibility === "private") !== hidden) return stale;
  const title = node.name.trim();
  const text = draft.draft_content.text;
  if (!title || typeof text !== "string" || (!text.trim() && !draft.draft_metadata.media?.length)) {
    return { error: "Add a title and some text or media before publishing." };
  }
  const metadata = { ...draft.draft_metadata, title };
  const result = await db.from("entries").update({
    published_content: draft.draft_content.document ? {
      ...draft.draft_content,
      document: publicDocument(draft.draft_content.document, metadata.media ?? []),
    } : draft.draft_content,
    published_metadata: metadata,
    published_at: draft.published_at ?? new Date().toISOString(),
    entry_date: metadata.date ?? draft.entry_date,
    status: "published",
  }).eq("node_id", id).eq("updated_at", version).select("node_id").maybeSingle();
  if (result.error) return { error: "Couldn’t publish. Please try again." };
  if (!result.data) return stale;
  revalidatePath("/", "layout");
  return { success: true };
}

export async function entryOptions(id: string, action: string) {
  if (!(await getOwner())) throw new Error("Owner sign-in required.");
  const { readEntries } = await import("@/lib/supabase/entries");
  const entry = (await readEntries()).entries.find(item => item.id === id);
  if (!entry) throw new Error("Entry unavailable.");
  const db = await createClient();
  const { data, error } = await db.from("entries")
    .select("draft_content,draft_metadata,entry_date,editor_type,updated_at")
    .eq("node_id", id).single();
  if (error || !data) throw new Error("Entry unavailable.");
  const tags = data.draft_metadata.tags;
  const files = data.draft_metadata.media?.length
    ? await db.rpc("entry_attachments", { target: id }, { get: true }) : { data: [], error: null };
  if (files.error) throw new Error("Couldn’t load media.");
  const draft = { ...entry, files: files.data, document: data.draft_content.document, media: data.draft_metadata.media ?? [], version: data.updated_at, editor: data.editor_type,
    draftDate: data.draft_metadata.date ?? data.entry_date,
    tags: Array.isArray(tags) ? tags.filter(tag => typeof tag === "string") : [] };
  if (action !== "move" && action !== "copy") return { draft, folders: [], currentParent: "" };
  const { data: node } = await db.from("nodes").select("parent_id").eq("id", id).single();
  if (!node) throw new Error("Entry unavailable.");
  const folders = (await destinations(db)).filter(folder => action === "copy" || folder.id !== node.parent_id);
  return { draft, folders, currentParent: node.parent_id };
}

export async function setPinned(id: string, pinned: boolean) {
  if (!(await getOwner()) || typeof pinned !== "boolean") return false;
  const db = await createClient();
  const { data, error } = await db.from("entries").update({ pinned })
    .eq("node_id", id).eq("status", "published").select("node_id").maybeSingle();
  if (error || !data) return false;
  revalidatePath("/", "layout");
  return true;
}
