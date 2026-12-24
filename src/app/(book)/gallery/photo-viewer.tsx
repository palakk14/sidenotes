"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { GalleryItem } from "@/lib/media";

export function PhotoViewer({ photos, id, dismiss }: {
  photos: GalleryItem[]; id: string; dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(id);
  const [failed, setFailed] = useState("");
  const index = Math.max(0, photos.findIndex(photo => photo.id === active));
  const photo = photos[index];
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function move(step: number) {
    if (photos.length) setActive(photos[(index + step + photos.length) % photos.length].id);
  }
  return <dialog ref={dialog} aria-label="Photo viewer" className="gallery-viewer"
    onCancel={dismiss} onClick={event => {
      if (!(event.target as Element).closest("img,button")) dismiss();
    }}
    onKeyDown={event => {
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    }}>
    <button className="viewer-close" aria-label="Close photo" onClick={dismiss}>×</button>
    <div className="viewer-stage">
      {!photo || failed === photo.id ? <p role="alert">Photo unavailable.</p> :
        <Image unoptimized key={photo.id} src={`/api/media?id=${photo.id}`} alt={photo.caption || "Gallery photo"}
          width={1600} height={1600} onError={() => setFailed(photo.id)} />}
    </div>
    <div className="viewer-controls">
      {photos.length > 1 && <button aria-label="Previous photo" onClick={() => move(-1)}>←</button>}
      <div aria-live="polite">{photo?.caption}<span>{photo ? index + 1 : 0} / {photos.length}</span></div>
      {photos.length > 1 && <button aria-label="Next photo" onClick={() => move(1)}>→</button>}
    </div>
  </dialog>;
}
