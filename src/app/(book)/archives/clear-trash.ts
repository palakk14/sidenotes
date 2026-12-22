"use server";

import { revalidatePath } from "next/cache";
import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";
import { uuid } from "@/lib/supabase/folders";

export async function clearTrash(ids: string[]) {
  if (!(await getOwner())) return { error: "Sign in again to clear Trash." };
  if (!Array.isArray(ids) || !ids.length || !ids.every(id => typeof id === "string" && uuid.test(id))) {
    return { error: "Refresh Trash and try again." };
  }
  const db = await createClient();
  const { data, error } = await db.rpc("clear_archive_trash", { expected_ids: ids });
  if (error?.code === "PT409") return { error: "Trash changed. Review the updated list before clearing it." };
  if (error?.code === "PGRST202") return { error: "Run the Clear Trash SQL update first." };
  if (error || data !== ids.length) return { error: "Couldn’t confirm deletion. Check Trash before retrying." };
  revalidatePath("/", "layout");
  return { removed: data };
}
