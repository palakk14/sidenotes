"use client";

import { AlbumStrip, AlbumEditor } from "./albums";
import type { Album } from "./album-action";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { GalleryItem } from "@/lib/media";
import { showFolderMenu } from "../archives/touch-drag";
import { FolderDialog } from "../controls";
import { SectionOptions } from "../section-options";
import { PrivateLock } from "../ui";
import { CaptionField, UploadDialog } from "./upload";

function kind(item: GalleryItem) {
  return item.mime_type.startsWith("image/") ? "Photo" : item.mime_type.startsWith("audio/") ? "Audio" : "Video";
}

export function Gallery({ albums, items, owner, count, children, unavailable }: {
  albums: Album[];
  items: GalleryItem[]; owner: boolean; count: number; children: ReactNode; unavailable: boolean;
}) {
  const router = useRouter();
  const [albumId, selectAlbum] = useState<string>();
  const [editingAlbum, editAlbum] = useState<Album | "new">();
  const current = albums.find(album => album.id === albumId);
  const byId = new Map(items.map(item => [item.id, item]));
  const visible = current ? current.photos.flatMap(id => byId.get(id) ?? []) : items;
  const [list, setList] = useState(false);
  const [upload, setUpload] = useState(false);
  const [editing, edit] = useState<GalleryItem>();
  const [selected, select] = useState<GalleryItem>();
  const [removing, remove] = useState<GalleryItem>();
  const [preview, open] = useState<GalleryItem>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function deleteFile() {
    if (!removing) return;
    setBusy(true);
    try {
      const response = await fetch("/api/media?id=" + removing.id, { method: "DELETE" });
      if (!response.ok) return setError((await response.json()).error);
      remove(undefined);
      router.refresh();
    } catch {
      setError("Couldn’t confirm removal. Please retry.");
    } finally { setBusy(false); }
  }

  async function save(change: { visibility?: FormDataEntryValue | null; caption?: FormDataEntryValue | null }) {
    setBusy(true);
    try {
      const response = await fetch("/api/media", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: (editing ?? selected)?.id, ...change }),
      });
      if (!response.ok) throw new Error();
      select(undefined); edit(undefined);
      router.refresh();
    } catch {
      setError(editing ? "Couldn’t save the caption. Please try again." : "Couldn’t update visibility. Please try again.");
    } finally { setBusy(false); }
  }

  return <>
    <small>{current ? current.name : "Camera roll"} · {current ? visible.length : count + items.length} items</small>
    <h1>Gallery</h1>
    {owner && <div className="paper-tools">
      <SectionOptions section="gallery" owner create={() => setUpload(true)}
        newAlbum={() => editAlbum("new")} editAlbum={current ? () => editAlbum(current) : undefined}
        view={{ list, toggle: () => setList(!list) }} />
    </div>}
    {unavailable && owner && <p role="alert">Couldn’t load uploads. <button onClick={() => router.refresh()}>Retry</button></p>}
    {!!albums.length && <AlbumStrip albums={albums} current={current} select={selectAlbum} edit={owner ? editAlbum : undefined} />}
    {editingAlbum && owner && <AlbumEditor albums={albums} items={items}
      album={editingAlbum === "new" ? undefined : editingAlbum} close={id => {
        editAlbum(undefined);
        if (id !== undefined) selectAlbum(id || undefined);
      }} />}
    {current && !visible.length && <p>No photos in this album yet.</p>}
    {upload && <UploadDialog dismiss={() => setUpload(false)} />}
    <div className={list ? "media-list" : "photo-grid"}>
      {visible.map(item => {
        const label = item.caption || item.original_name || kind(item);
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
              setError(""); edit(item);
            }}>Edit caption</button>
            <button onClick={event => {
              event.currentTarget.parentElement?.hidePopover();
              setError(""); select(item);
            }}>Visibility</button>
            <button onClick={event => {
              event.currentTarget.parentElement?.hidePopover();
              setError(""); remove(item);
            }}>Remove</button>
          </div>}
        </div>;
      })}
      {!current && children}
    </div>
    {removing && <FolderDialog title="Remove media" busy={busy} dismiss={() => remove(undefined)}>
      <div className="media-upload">
        <p>Permanently delete <strong>{removing.original_name}</strong> from your library? This can’t be undone.</p>
        {error && <p role="alert">{error}</p>}
        <button className="paper-button" disabled={busy} onClick={deleteFile}>{busy ? "Removing…" : "Delete permanently"}</button>
        <button className="folder-cancel" disabled={busy} onClick={() => remove(undefined)}>Cancel</button>
      </div>
    </FolderDialog>}
    {editing && <FolderDialog title="Edit caption" busy={busy} dismiss={() => edit(undefined)}>
      <form className="media-upload" onSubmit={event => {
        event.preventDefault(); save({ caption: new FormData(event.currentTarget).get("caption") });
      }}>
        <CaptionField busy={busy} initial={editing.caption}
          photo={kind(editing) === "Photo" ? `/api/media?id=${editing.id}&thumbnail` : undefined} />
        {error && <p role="alert">{error}</p>}
        <button className="paper-button" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </FolderDialog>}
    {selected && <FolderDialog title="Visibility" busy={busy} dismiss={() => select(undefined)}>
      <form className="media-upload" onSubmit={event => {
        event.preventDefault(); save({ visibility: new FormData(event.currentTarget).get("visibility") });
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
        {preview.caption && <p>{preview.caption}</p>}
      </div>
    </FolderDialog>}
  </>;
}
