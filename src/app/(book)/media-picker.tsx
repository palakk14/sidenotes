"use client";

import { createPortal } from "react-dom";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Media } from "@/lib/media";
import { FolderDialog } from "./controls";
import { UploadDialog } from "./gallery/upload";
import { PrivateLock } from "./ui";

type FileItem = Media & { visibility?: string };

export function MediaPicker({ initial, onEdit }: { initial: string[]; onEdit: () => void }) {
  const [ids, setIds] = useState(initial);
  const [changed, setChanged] = useState(false);
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<FileItem[]>([]);
  return <div className="attachment-links">
    {changed && <input type="hidden" name="mediaChanged" value="1" />}
    {ids.map((id, index) => <span key={id}>
      <input type="hidden" name="media" value={id} />
      <button type="button" onClick={() => { onEdit(); setChanged(true); setIds(ids.filter(x => x !== id)); }}>
        {files.find(f => f.id === id)?.original_name ?? "Attachment " + (index + 1)} ×
      </button>
    </span>)}
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>Attach media</button>
    {open && createPortal(<Library ids={ids} dismiss={() => setOpen(false)} apply={(selection, library) => {
      onEdit(); setChanged(true); setIds(selection); setFiles(library); setOpen(false);
    }} />, document.body)}
  </div>;
}

export function Library({ ids, dismiss, apply, curating, busy = false, error, singlePhoto = false }: {
  curating?: boolean; busy?: boolean; error?: string;
  singlePhoto?: boolean;
  ids: string[]; dismiss: () => void; apply: (ids: string[], files: FileItem[]) => void;
}) {
  const [chosen, choose] = useState(ids);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [search, setSearch] = useState("");
  const [upload, setUpload] = useState(false);
  const [status, setStatus] = useState("Loading…");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const all: FileItem[] = [];
      for (let page = 0; ; page++) {
        const res = await fetch("/api/media?page=" + page, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const rows: FileItem[] = await res.json();
        all.push(...rows);
        if (rows.length < 48) break;
      }
      setFiles(all); setStatus("");
    }
    load().catch(() => { if (!controller.signal.aborted) setStatus("Couldn’t load media."); });
    return () => controller.abort();
  }, [retry]);
  const results = files.filter(file => (!(singlePhoto || curating) || file.mime_type.startsWith("image/")) && file.original_name.toLowerCase().includes(search.trim().toLowerCase()));
  return <FolderDialog title={curating ? "Choose gallery photos" : singlePhoto ? "Choose a photo" : "Media library"} busy={busy} dismiss={dismiss}>
    <div className="library-picker">
      <input type="search" placeholder="Search files" aria-label="Search files" value={search}
        onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
        onChange={event => setSearch(event.target.value)} />
      <p>{curating ? "Photos appear in selection order. Only public photos are visible to visitors." : "Private files stay hidden from visitors, even in public entries."}</p>
      {error && <p role="alert">{error}</p>}
      {status ? <p>{status} {status !== "Loading…" && <button type="button" onClick={() => setRetry(retry + 1)}>Retry</button>}</p>
        : !results.length && <p>{files.length ? "No matching files." : "Upload your first file."}</p>}
      <div className="library-files">
        {results.map(file => <button type="button" key={file.id} disabled={busy} aria-pressed={chosen.includes(file.id)}
          onClick={() => choose(chosen.includes(file.id) ? chosen.filter(id => id !== file.id) : singlePhoto ? [file.id] : [...chosen, file.id])}>
          {file.mime_type.startsWith("image/") ?
            <Image unoptimized width={100} height={100} src={`/api/media?id=${file.id}&thumbnail`} alt="" /> :
            <span>{file.mime_type.startsWith("audio/") ? "♫" : "▷"}</span>}
          <strong>{file.original_name}</strong>
          {file.visibility === "private" && <PrivateLock />}
        </button>)}
      </div>
      <div><button type="button" disabled={busy || !!status} onClick={() => setUpload(true)}>Upload media</button>
        <button type="button" className="paper-button" disabled={busy || (!!curating && !!status)} onClick={() => apply(chosen, files)}>{curating ? "Save selection" : "Done"} ({chosen.length})</button></div>
    </div>
    {upload && <UploadDialog photosOnly={singlePhoto || curating} dismiss={() => setUpload(false)} onUpload={file => {
      setFiles([{ ...file, visibility: "private" }, ...files]); choose(singlePhoto ? [file.id] : [...chosen, file.id]); setSearch(""); setUpload(false);
    }} />}
  </FolderDialog>;
}
