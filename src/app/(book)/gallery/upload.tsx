"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { maxBytes, mediaTypes, type Media } from "@/lib/media";
import { FolderDialog } from "../controls";
import { useRouter } from "next/navigation";

export function UploadDialog({ dismiss, onUpload, photosOnly }: { photosOnly?: boolean; dismiss: () => void; onUpload?: (file: Media) => void }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<string>();
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  const [recent, setRecent] = useState<Media[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/media", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const files = await response.json();
      setRecent(previous => previous.length ? previous : files);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Couldn’t load recent uploads.");
    });
    return () => controller.abort();
  }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const file = fields.get("file");
    const caption = String(fields.get("caption") ?? "").trim();
    setMessage("");
    setError("");
    if (!(file instanceof File) || !file.size || !mediaTypes.includes(file.type)) return setError("Choose a supported file.");
    if (photosOnly && !file.type.startsWith("image/")) return setError("Choose a photo.");
    if (file.size > maxBytes(file.type)) return setError("This file exceeds the size limit.");
    setBusy(true);
    try {
      const response = await fetch("/api/media", {
        method: "POST", body: file, headers: { "X-File-Name": encodeURIComponent(file.name), "X-Caption": encodeURIComponent(caption) },
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error);
      if (onUpload) { onUpload(result); return; }
      setRecent(items => [result, ...items].slice(0, 5));
      setMessage("Saved privately.");
      form.reset();
      setPhoto(undefined);
      router.refresh();
    } catch {
      setError("Couldn’t confirm the upload. Check recent uploads before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return <FolderDialog title="Upload media" busy={busy} dismiss={dismiss}>
    <form className="media-upload" onSubmit={upload}>
      <p>New uploads are private. Right-click a file in Gallery to change its visibility.</p>
      <label>JPEG, PNG or WebP up to 10 MiB{!photosOnly && <><br />MP3, WAV, MP4 or WebM up to 25 MiB</>}
        <input type="file" name="file" required accept={mediaTypes.filter(type => !photosOnly || type.startsWith("image/")).join(",")} disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0];
            setPhoto(file?.type.startsWith("image/") ? URL.createObjectURL(file) : undefined);
          }} />
      </label>
      <CaptionField photo={photo} busy={busy} />
      <button className="paper-button" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
      {message && <span role="status">{message}</span>}
      {error && <span role="alert">{error}</span>}
      {!!recent.length && <strong>Recent uploads</strong>}
      {recent.map(item => <a key={item.id} target="_blank" rel="noopener noreferrer" href={`/api/media?id=${item.id}`}>
        {item.mime_type.startsWith("image/") ?
          <Image unoptimized src={`/api/media?id=${item.id}&thumbnail`} width={42} height={42} alt="" /> :
          <small>{item.mime_type.startsWith("audio/") ? "Audio" : "Video"}</small>}
        <span>{item.original_name}</span>
        <small>{Math.ceil(item.size_bytes / 1024)} KiB</small>
      </a>)}
    </form>
  </FolderDialog>;
}

export function CaptionField({ photo, initial = "", busy }: {
  photo?: string; initial?: string; busy: boolean;
}) {
  return <label className="caption-field">
    Caption (optional)
    <span className={photo ? "caption-print" : ""}>
      {photo && <Image unoptimized src={photo} alt="Photo preview" width={320} height={240} />}
      <input name="caption" maxLength={80} defaultValue={initial} disabled={busy}
        placeholder="Write a little note…" />
    </span>
  </label>;
}
