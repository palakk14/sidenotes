import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";
import { Gallery } from "./library";
import type { GalleryItem } from "@/lib/media";
import type { Album } from "./album-action";

export const metadata = { title: "Gallery · Side Notes" };

export default async function GalleryPage() {
  const db = await createClient(true);
  const owner = Boolean(await getOwner(db));
  const [albums, selection] = await Promise.all([
    db.rpc("gallery_albums", {}, { get: true }),
    db.rpc("gallery_selection", {}, { get: true }),
  ]);
  const groups: Album[] = albums.data ?? [];
  const ids: string[] = (selection.data ?? []).map((photo: { id: string }) => photo.id);
  const included = new Set([...ids, ...groups.flatMap(album => album.photos)]);
  const items: GalleryItem[] = [];
  let unavailable = !!albums.error || !!selection.error;
  for (let start = 0; ; start += 250) {
    async function load(captions: boolean) {
      const query = owner ? db.from("media").select(captions ? "id,mime_type,original_name,visibility,caption" : "id,mime_type,original_name,visibility")
        : db.rpc(captions ? "gallery_prints" : "gallery_media", {}, { get: true });
      return query.order("created_at", { ascending: false }).order("id").range(start, start + 249);
    }
    const result = await load(true);
    const { data, error } = ["42703", "PGRST202"].includes(result.error?.code ?? "") ? await load(false) : result;
    if (error) { unavailable = true; break; }
    items.push(...data.filter((item: GalleryItem) => owner || included.has(item.id)));
    if (data.length < 250) break;
  }
  return <Gallery albums={groups} items={items} owner={owner} selection={ids} unavailable={unavailable} />;
}
