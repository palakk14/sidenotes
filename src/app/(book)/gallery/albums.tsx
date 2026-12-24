"use client";

import Image from "next/image";
import { useState } from "react";
import type { GalleryItem } from "@/lib/media";
import { FolderDialog } from "../controls";
import { PrivateLock } from "../ui";
import { editAlbum, type Album } from "./album-action";

function Thumb({ id }: { id: string }) {
  return <Image unoptimized width={72} height={72} src={`/api/media?id=${id}&thumbnail`} alt="" />;
}

export function AlbumStrip({ all, albums, current, select, edit }: {
  all: boolean; albums: Album[]; current?: Album; select: (id?: string) => void; edit?: (album: Album) => void;
}) {
  return <div className="album-strip" role="group" aria-label="Gallery albums">
    <button aria-pressed={!current && !all} onClick={() => select()}>Gallery</button>
    {edit && <button aria-pressed={all} onClick={() => select("all")}>All media</button>}
    {albums.map(album => <button key={album.id} aria-pressed={album.id === current?.id}
      onClick={() => select(album.id)} onContextMenu={event => {
        if (edit) { event.preventDefault(); edit(album); }
      }}>
      {album.cover && <Thumb id={album.cover} />}
      <span>{album.name}</span>
      {album.visibility === "private" && <PrivateLock />}
    </button>)}
  </div>;
}

export function AlbumEditor({ album, albums, items, close }: {
  album?: Album; albums: Album[]; items: GalleryItem[]; close: (id?: string) => void;
}) {
  const [name, setName] = useState(album?.name ?? "");
  const [visibility, setVisibility] = useState(album?.visibility ?? "private");
  const [photos, setPhotos] = useState(album?.photos ?? []);
  const [cover, setCover] = useState(album?.cover ?? null);
  const [position, setPosition] = useState(album ? albums.indexOf(album) + 1 : albums.length + 1);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const images = items.filter(item => item.mime_type.startsWith("image/"));
  const byId = new Map(images.map(item => [item.id, item]));
  function move(index: number, step: number) {
    const next = photos.slice();
    next.splice(index + step, 0, ...next.splice(index, 1));
    setPhotos(next);
  }
  async function save() {
    setBusy(true); setError("");
    try {
      const result = await editAlbum({ id: album?.id, version: album?.version ?? 0,
        name, visibility, position, photos, cover: cover ?? photos[0] ?? null, operation: deleting ? "delete" : "save" });
      if (result.error) setError(result.error);
      else close(deleting ? "" : result.id);
    } catch { setError("Couldn’t confirm the change. Reload to check your albums."); }
    finally { setBusy(false); }
  }
  return <FolderDialog title={deleting ? "Delete album" : album ? "Edit album" : "New album"}
    busy={busy} dismiss={() => close()}>
    <form className="album-form" onSubmit={event => { event.preventDefault(); save(); }}>
      {deleting ? <p>Delete “{album?.name}”? Your photos will stay in the library.</p> : <>
        <label>Album name<input required maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label>
        <div className="album-settings">
          <label>Visibility<select value={visibility} onChange={e => setVisibility(e.target.value === "public" ? "public" : "private")}>
            <option value="private">Private</option><option value="public">Public</option>
          </select></label>
          <label>Album position<select value={position} onChange={e => setPosition(Number(e.target.value))}>
            {Array.from({ length: albums.length + (album ? 0 : 1) }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select></label>
        </div>
        <p>Albums keep each photo’s visibility. Visitors only see public photos in public albums.</p>
        <div className="album-picks">
          {photos.map((id, i) => <div key={id}>
            <Thumb id={id} />
            <span>{byId.get(id)?.caption || byId.get(id)?.original_name || "Photo"}</span>
            <button type="button" aria-label={`Set photo ${i+1} as cover`} aria-pressed={(cover ?? photos[0]) === id}
              onClick={() => setCover(id)}>{(cover ?? photos[0]) === id ? "★" : "☆"}</button>
            <button type="button" aria-label={`Move photo ${i+1} up`} disabled={!i} onClick={() => move(i,-1)}>↑</button>
            <button type="button" aria-label={`Move photo ${i+1} down`} disabled={i === photos.length-1} onClick={() => move(i,1)}>↓</button>
            <button type="button" aria-label={`Remove photo ${i+1}`} onClick={() => {
              setPhotos(photos.filter(photo => photo !== id)); if (cover === id) setCover(null);
            }}>×</button>
          </div>)}
        </div>
        {photos.length > 0 && <p>★ marks the cover. Use the arrows to arrange photos.</p>}
        <strong>Add photos</strong>
        {!images.length ? <p>Upload photos from Gallery to add them here.</p> :
          <div className="album-choices">{images.filter(item => !photos.includes(item.id)).map(item =>
            <button key={item.id} type="button" aria-label={`Add ${item.caption || item.original_name}`}
              onClick={() => setPhotos([...photos,item.id])}>
              <Thumb id={item.id} />{item.visibility === "private" && <PrivateLock />}
            </button>)}</div>}
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="album-buttons">
        {album && !deleting && <button type="button" disabled={busy} onClick={() => setDeleting(true)}>Delete album</button>}
        <button type="button" disabled={busy} onClick={() => deleting ? setDeleting(false) : close()}>Cancel</button>
        <button className="paper-button" disabled={busy}>{busy ? "Saving…" : deleting ? "Confirm delete" : "Save album"}</button>
      </div>
    </form>
  </FolderDialog>;
}
