import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";
import { SectionOptions } from "../section-options";
import { PhotoViewer } from "./photo-viewer";
import Link from "next/link";
import { notFound } from "next/navigation";
import { galleryPhotos as photos } from "../../content";
import { Heart, Polaroid } from "../../polaroid";

export const metadata = { title: "Gallery · Side Notes" };

export default async function Gallery({ searchParams }: PageProps<"/gallery">) {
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

  const owner = await getOwner(await createClient(true));
  return (
    <>
      <small>Camera roll · {photos.length} photos</small>
      <h1>Gallery</h1>
      {owner && <div className="paper-tools"><SectionOptions section="gallery" owner /></div>}
      <div className="photo-grid">
        {photos.map(item => (
          <Link
            key={item.name}
            href={`/gallery?photo=${item.name}`}
            aria-label={`Open photo: ${item.description}`}
            className="print"
          >
            <GalleryPrint item={item} linked />
          </Link>
        ))}
      </div>
    </>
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
