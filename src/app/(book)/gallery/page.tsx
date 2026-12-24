import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";
import { Gallery } from "./library";
import type { GalleryItem } from "@/lib/media";
import { PhotoViewer } from "./photo-viewer";
import Link from "next/link";
import { notFound } from "next/navigation";
import { galleryPhotos as photos } from "../../content";
import { Heart, Polaroid } from "../../polaroid";

export const metadata = { title: "Gallery · Side Notes" };

export default async function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  const { photo } = await searchParams;
  if (photo !== undefined) {
    const current = photos.find(item => item.name === photo);
    if (!current) notFound();
    return (
      <>
        <Link className="gallery-back" href="/gallery" replace>← Back to gallery</Link>
        <PhotoViewer><GalleryPrint item={current} /></PhotoViewer>
      </>
    );
  }

  const db = await createClient(true);
  const owner = Boolean(await getOwner(db));
  const albums = await db.rpc("gallery_albums", {}, { get: true });
  const items: GalleryItem[] = [];
  let unavailable = !!albums.error && albums.error.code !== "PGRST202";
  for (let start = 0; ; start += 250) {
    async function load(captions: boolean) {
      const query = owner ? db.from("media").select(captions ? "id,mime_type,original_name,visibility,caption" : "id,mime_type,original_name,visibility")
        : db.rpc(captions ? "gallery_prints" : "gallery_media", {}, { get: true });
      return query.order("created_at", { ascending: false }).order("id").range(start, start + 249);
    }
    const result = await load(true);
    const { data, error } = ["42703", "PGRST202"].includes(result.error?.code ?? "") ? await load(false) : result;
    if (error) { unavailable = true; break; }
    items.push(...data);
    if (data.length < 250) break;
  }
  return (
    <Gallery albums={albums.data ?? []} items={items} owner={owner} count={photos.length} unavailable={unavailable}>
        {photos.map(item => (
          <Link
            key={item.name}
            href={`/gallery?photo=${item.name}`}
            aria-label={`Open photo: ${item.description}`}
            className="print"
          >
            <GalleryPrint item={item} linked />
            <span className="media-caption">{item.description}</span>
          </Link>
        ))}
    </Gallery>
  );
}

function GalleryPrint({ item, linked }: { item: typeof photos[number]; linked?: boolean }) {
  if (!("index" in item)) return <Polaroid {...item} linked={linked} />;
  const column = item.index % 3;
  const row = Math.floor(item.index / 3);
  return (
    <figure className="polaroid" aria-label={item.description}>
      <div className="photo roll-frame" style={{ backgroundPosition: `${column * 49 + 1}% ${row * 49 + 1}%` }} />
      <figcaption>{item.caption}</figcaption>
      <Heart variant="lamp" />
    </figure>
  );
}
