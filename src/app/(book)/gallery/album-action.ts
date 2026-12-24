"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOwner } from "@/lib/supabase/owner";

export type Album = {
  id: string; name: string; version: number; visibility: "private" | "public";
  photos: string[]; cover: string | null;
};

export async function editAlbum(change: Omit<Album, "id"> & {
  id?: string; operation: "save" | "delete"; position: number;
}) {
  const db = await createClient();
  if (!await getOwner(db)) return { error: "Sign in again to edit albums." };
  if (change.operation === "save" && !change.name.trim()) return { error: "Enter an album name." };
  const { data, error } = await db.rpc("edit_gallery_album", { change });
  if (error?.code === "PT409") return { error: "This album changed. Reload before editing." };
  if (error?.code === "PGRST202") return { error: "Run the gallery albums SQL update first." };
  if (error || !data) return { error: "Couldn’t update the album. Check your photos and try again." };
  revalidatePath("/gallery");
  return { id: String(data) };
}

export async function saveSelection(photos: string[], expected: string[]) {
  const db = await createClient();
  if (!await getOwner(db)) return "Sign in again to edit the Gallery.";
  const { error } = await db.rpc("set_gallery_selection", { photos, expected });
  if (error?.code === "PT409") return "Gallery changed in another tab. Reload before editing.";
  if (error?.code === "PGRST202") return "Run the gallery selection SQL update first.";
  if (error) return "Couldn’t save these photos. Please try again.";
  revalidatePath("/gallery");
  revalidatePath("/");
}
