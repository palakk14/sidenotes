"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOwner } from "@/lib/supabase/owner";
import { uuid } from "@/lib/supabase/folders";
import { profileLink, types, type Block } from "@/lib/about";

export async function saveAbout(blocks: Block[], expected: number, publish: boolean) {
  const db = await createClient();
  if (!await getOwner(db)) return "Sign in again before saving.";
  if (!Array.isArray(blocks) || blocks.length > 30 || !Number.isInteger(expected) || typeof publish !== "boolean")
    return "Check your profile and try again.";
  if (publish && !blocks.some(b => !b.hidden)) return "Show at least one block before publishing.";
  const clean: Block[] = [];
  for (const b of blocks) {
    if (!types.includes(b.type) || typeof b.text !== "string" || b.text.length > 1500 || typeof b.hidden !== "boolean")
      return "Check the block text and try again.";
    const item: Block = { type: b.type, text: b.text.trim(), hidden: b.hidden };
    if (publish && !b.hidden && !item.text && b.type !== "Photo") return "Fill in or hide empty blocks before publishing.";
    if (b.type === "Photo") {
      if (b.photo && uuid.test(b.photo)) item.photo = b.photo;
      else if (publish && !b.hidden) return "Choose a photo or hide the photo block.";
    }
    if (b.type === "Link") {
      item.href = b.href?.trim() ?? "";
      if (item.href.length > 2048 || (publish && !b.hidden && !profileLink(item.href)))
        return "Enter a valid website, mailto: or section link.";
    }
    clean.push(item);
  }
  const { error } = await db.rpc("save_about", { blocks: clean, expected, publish });
  if (error?.code === "PT409") return "About Me changed in another tab. Reload before editing.";
  if (error?.code === "PT422") return "Choose a public photo, hide it or change its visibility in Gallery first.";
  if (error) return "Couldn’t save About Me. Check the About SQL update and try again.";
  revalidatePath("/");
}
