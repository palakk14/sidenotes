"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { maxBytes, mediaTypes, type Media } from "@/lib/media";
import { FolderDialog } from "../controls";
import { useRouter } from "next/navigation";

export function UploadDialog({ dismiss }: { dismiss: () => void }) {
  const router = useRouter();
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
    const form = event.currentTarget;
    const file = new FormData(form).get("file");
    setMessage("");
    setError("");
    if (!(file instanceof File) || !file.size || !mediaTypes.includes(file.type)) return setError("Choose a supported file.");
    if (file.size > maxBytes(file.type)) return setError("This file exceeds the size limit.");
    setBusy(true);
    try {
      const response = await fetch("/api/media", {
        method: "POST", body: file, headers: { "X-File-Name": encodeURIComponent(file.name) },
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error);
      setRecent(items => [result, ...items].slice(0, 5));
      setMessage("Saved privately.");
      form.reset();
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
      <label>JPEG, PNG or WebP up to 10 MiB<br />MP3, WAV, MP4 or WebM up to 25 MiB
        <input type="file" name="file" required accept={mediaTypes.join(",")} disabled={busy} />
      </label>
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
