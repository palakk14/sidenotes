"use server";

import { revalidatePath } from "next/cache";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

export async function saveDraft(form: FormData) {
  if (!(await getOwner())) return { error: "Sign in again before saving." };
  const title = String(form.get("title") ?? "").trim();
  if (!title || title.length > 160 || title.includes("/")) {
    return { error: "Enter a title of up to 160 characters without slashes." };
  }
  const tags = [...new Set(String(form.get("tags") ?? "").split(",").map(t => t.trim()).filter(Boolean))];
  const db = await createClient();
  const { data, error } = await db.rpc("save_entry_draft", {
    p_id: form.get("id"), p_parent: form.get("parent"), p_title: title,
    p_text: String(form.get("text") ?? ""), p_date: form.get("date"),
    p_tags: tags, p_visibility: form.get("visibility"),
    p_editor: form.get("editor") ?? "standard", p_blog: form.get("blog") === "on",
  });
  if (error || !data) return { error: error?.code === "PGRST202"
    ? "Draft saving needs the entry drafts SQL update."
    : "Couldn’t save this draft. Check your folder and try again." };
  revalidatePath("/", "layout");
  return { slug: String(data) };
}
