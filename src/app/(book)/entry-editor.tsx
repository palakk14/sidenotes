"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FolderDialog } from "./controls";
import { saveDraft } from "./draft-action";
import type { JSONContent } from "@tiptap/core";
import { mediaIds, plainDocument } from "@/lib/rich-text";
import { RichEditor } from "./rich-editor";
import { MediaPicker } from "./media-picker";
import { Button } from "./ui";

type Folder = { id: string; name: string; parentId: string | null; path: string; privatePath: boolean };
export type Draft = Entry & { document?: JSONContent; media: string[]; files?: { id: string; mime_type: string }[]; version: string; tags: string[]; draftDate: string; editor: string };

export function EntryEditor({ entry }: { entry: Draft }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);
  return <>
    <Button aria-haspopup="dialog" onClick={() => { setSaved(false); setOpen(true); }}>Edit entry</Button>
    {saved && <small role="status"> Draft saved</small>}
    {open && <EditorDialog entry={entry} dismiss={() => setOpen(false)} onSave={() => setSaved(true)} />}
  </>;
}

export function EditorDialog({ entry, blog = false, dismiss, onSave }: {
  entry?: Draft; blog?: boolean; dismiss: () => void; onSave?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const initial = entry?.document ?? plainDocument(entry?.body ?? "");
  const inline = new Set(mediaIds(initial));
  const legacy = entry?.media.filter(id => !inline.has(id)) ?? [];
  const content = legacy.length && entry?.editor !== "scrapbook" ? {
    ...initial, content: [...(initial.content ?? []), ...legacy.map(id => ({
      type: "mediaBlock", attrs: { id, mime: entry?.files?.find(file => file.id === id)?.mime_type },
    }))],
  } : initial;
  const [expanded, setExpanded] = useState(false);
  const [format, setFormat] = useState(entry?.editor ?? "standard");
  const [tags, setTags] = useState<string[]>(entry?.tags ?? []);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState("");
  const title = entry ? "Edit entry" : blog ? "New blog post" : "New entry";

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/folders", { cache: "no-store", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(data => setFolders(data.folders))
      .catch(() => {
        if (!entry && !controller.signal.aborted) setError("Couldn’t load folders. Close and reopen to retry.");
      });
    return () => controller.abort();
  }, [entry]);

  const suggestions = [...new Set(folders.filter(folder => folder.parentId).map(folder => folder.name))]
    .filter(name => !tags.includes(name)).sort((a, b) => a.localeCompare(b));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await saveDraft(form);
      if (!result.slug) return setError(result.error ?? "Couldn’t save this draft.");
      dismiss();
      if (entry) onSave?.();
      else router.push(`/entries/${result.slug}`);
    } catch {
      setError("Couldn’t confirm the save. Check your entries before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FolderDialog title={title} busy={busy} dismiss={expanded ? () => setExpanded(false) : dismiss}>
      <form className="folder-form draft-editor" data-expanded={expanded}
        onSubmit={event => expanded ? event.preventDefault() : submit(event)}>
        {entry && <><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="editor" value={format} /></>}
        <label>Title<input name="title" required maxLength={160} defaultValue={entry?.title} /></label>
        {!entry && <>
          <label>Save inside<select name="parent" required>
            {!folders.length && <option value="">Loading folders…</option>}
            {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.path}{folder.privatePath ? " 🔒" : ""}</option>)}
          </select></label>
          <label>Format<select name="editor" value={format} onChange={event => setFormat(event.target.value)}>
            <option value="standard">Standard</option>
            <option value="scrapbook">Scrapbook · text only for now</option>
          </select></label>
          {blog && <input type="hidden" name="blog" value="on" />}
        </>}
        <RichEditor expanded={expanded} toggle={() => setExpanded(!expanded)} initial={content} text={entry?.body ?? ""} plain={format === "scrapbook"} />
        {format === "scrapbook" && <MediaPicker initial={entry?.media ?? []} />}
        <label>Entry date<input type="date" required name="date" defaultValue={entry?.draftDate ?? new Date().toLocaleDateString("sv-SE")} /></label>
        <label>Tags
          <select value="" onChange={event => {
            const name = event.target.value;
            if (name) setTags(previous => [...previous, name]);
          }}>
            <option value="" disabled>{suggestions.length ? "Choose a folder name" : "No more folder names"}</option>
            {suggestions.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <div className="tag-picker">
          {tags.map(tag => (
            <span key={tag}>
              <input type="hidden" name="selectedTag" value={tag} />
              <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => setTags(tags.filter(t => t !== tag))}>
                {tag} ×
              </button>
            </span>
          ))}
          <input name="tags" aria-label="Custom tags" placeholder="Or type custom tags, separated by commas" />
        </div>
        <label>Visibility<select name="visibility" defaultValue={entry?.visibility ?? "private"}>
          <option value="private">Private</option>
          <option value="public">Public</option>
        </select></label>
        <p>{entry?.published ? "Visibility changes apply immediately. Visitors see only the last published version." : "Drafts stay hidden until published."}</p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy || (!entry && !folders.length)}>{busy ? "Saving…" : "Save draft"}</Button>
        <button className="folder-cancel" type="button" disabled={busy} onClick={dismiss}>Cancel</button>
      </form>
    </FolderDialog>
  );
}
