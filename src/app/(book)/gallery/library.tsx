"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { GalleryItem } from "@/lib/media";
import { showFolderMenu } from "../archives/touch-drag";
import { FolderDialog } from "../controls";
import { SectionOptions } from "../section-options";
import { PrivateLock } from "../ui";
import { UploadDialog } from "./upload";

function kind(item: GalleryItem) {
  return item.mime_type.startsWith("image/") ? "Photo" : item.mime_type.startsWith("audio/") ? "Audio" : "Video";
}

export function Gallery({ items, owner, count, children, unavailable }: {
  items: GalleryItem[]; owner: boolean; count: number; children: ReactNode; unavailable: boolean;
}) {
  const router = useRouter();
  const [list, setList] = useState(false);
  const [upload, setUpload] = useState(false);
  const [selected, select] = useState<GalleryItem>();
  const [preview, open] = useState<GalleryItem>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(visibility: FormDataEntryValue | null) {
    setBusy(true);
    try {
      const response = await fetch("/api/media", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected?.id, visibility }),
      });
      if (!response.ok) throw new Error();
      select(undefined);
      router.refresh();
    } catch {
      setError("Couldn’t update visibility. Please try again.");
    } finally { setBusy(false); }
  }

  return <>
    <small>Camera roll · {count + items.length} items</small>
    <h1>Gallery</h1>
    {owner && <div className="paper-tools">
      <SectionOptions section="gallery" owner create={() => setUpload(true)}
        view={{ list, toggle: () => setList(!list) }} />
    </div>}
    {unavailable && owner && <p role="alert">Couldn’t load uploads. <button onClick={() => router.refresh()}>Retry</button></p>}
    {upload && <UploadDialog dismiss={() => setUpload(false)} />}
    <div className={list ? "media-list" : "photo-grid"}>
      {items.map(item => {
        const label = item.original_name ?? kind(item);
        return <div className="media-card" key={item.id}
          onContextMenu={event => {
            if (!owner) return;
            event.preventDefault();
            showFolderMenu(event.currentTarget, event.clientX, event.clientY);
          }}
          onKeyDown={event => {
            if (!owner || !(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) return;
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            showFolderMenu(event.currentTarget, rect.left, rect.top);
          }}>
          <button className="media-print" onClick={() => open(item)}>
            {kind(item) === "Photo" ?
              <Image unoptimized loading="lazy" src={`/api/media?id=${item.id}&thumbnail`} width={360} height={360} alt="" /> :
              <span aria-hidden="true">{kind(item) === "Video" ? "▷" : "♫"}</span>}
            <strong>{label}</strong>
            {item.visibility === "private" && <PrivateLock />}
          </button>
          {owner && <div className="folder-menu" popover="auto">
            <button onClick={event => {
              event.currentTarget.parentElement?.hidePopover();
              setError(""); select(item);
            }}>Visibility</button>
          </div>}
        </div>;
      })}
      {children}
    </div>
    {selected && <FolderDialog title="Visibility" busy={busy} dismiss={() => select(undefined)}>
      <form className="media-upload" onSubmit={event => {
        event.preventDefault(); save(new FormData(event.currentTarget).get("visibility"));
      }}>
        <strong>{selected.original_name}</strong>
        <select className="folder-select" aria-label="Visibility" name="visibility" defaultValue={selected.visibility}>
          <option value="private">Private · Only me</option>
          <option value="public">Public · Everyone</option>
        </select>
        <p>Public files appear in Gallery and can be downloaded by anyone.</p>
        {error && <p role="alert">{error}</p>}
        <button className="paper-button" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </FolderDialog>}
    {preview && <FolderDialog title={kind(preview)} busy={false} dismiss={() => open(undefined)}>
      <div className="media-preview">
        {kind(preview) === "Photo" ?
          <Image unoptimized src={`/api/media?id=${preview.id}`} alt={preview.original_name ?? "Gallery photo"} width={1000} height={1000} /> :
          kind(preview) === "Video" ? <video controls playsInline src={`/api/media?id=${preview.id}`} /> :
          <audio controls src={`/api/media?id=${preview.id}`} />}
      </div>
    </FolderDialog>}
  </>;
}
