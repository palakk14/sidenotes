"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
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

  const formRef = useRef<HTMLFormElement>(null);
  const identity = useRef(entry ? { id: entry.id, version: entry.version } : null);
  const token = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);
  const dirty = useRef(false);
  const [created, setCreated] = useState(false);
  const [status, setStatus] = useState("");
  const [conflict, setConflict] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [automatic, setAutomatic] = useState(false);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (dirty.current || saving.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => { clearTimeout(timer.current); window.removeEventListener("beforeunload", warn); };
  }, []);

  function close() {
    if (expanded) return setExpanded(false);
    if (saving.current) return;
    if (dirty.current) {
      clearTimeout(timer.current);
      setConfirmClose(true);
      return;
    }
    dismiss();
    if (identity.current) router.refresh();
  }

  function keepEditing() {
    setConfirmClose(false);
    if (!error) changed();
  }

  function changed() {
    dirty.current = true;
    clearTimeout(timer.current);
    if (conflict) return;
    setStatus("Unsaved changes");
    timer.current = setTimeout(() => void persist(true), 1600);
  }

  async function persist(auto: boolean, copy = false) {
    if (!formRef.current || saving.current || (conflict && !copy)) return;
    clearTimeout(timer.current);
    const form = new FormData(formRef.current);
    if (auto && (!String(form.get("title") ?? "").trim() || (!identity.current && !form.get("parent")))) {
      setStatus("Add a title and folder to autosave");
      return;
    }
    if (copy) {
      form.delete("id");
      form.set("visibility", "private");
      form.set("title", String(form.get("title")).slice(0, 150) + " (copy)");
      form.set("parent", folders[0].id);
      if (entry?.blog) form.set("blog", "on");
      token.current = crypto.randomUUID();
    } else if (identity.current) {
      form.set("id", identity.current.id);
      form.set("version", identity.current.version);
    }
    token.current ||= crypto.randomUUID();
    form.set("token", token.current);
    saving.current = true;
    dirty.current = false;
    setAutomatic(auto); setBusy(true); setStatus("Saving…"); setError("");
    try {
      const result = await saveDraft(form, auto);
      if (!result.saved) {
        setConflict(Boolean(result.conflict || copy));
        if (result.conflict) clearTimeout(timer.current);
        dirty.current = true;
        setStatus("Not saved");
        setError(result.error ?? "Couldn’t save.");
        return;
      }
      identity.current = result.saved;
      if (!entry) setCreated(true);
      if (dirty.current && !copy) {
        changed();
        return;
      }
      setStatus("Draft saved");
      if (auto) return;
      dismiss();
      if (entry && !copy) onSave?.();
      else router.push("/entries/" + result.saved.slug);
    } catch {
      dirty.current = true;
      setStatus("Not saved");
      setError("Couldn’t confirm the save. Check your connection and try again.");
    } finally {
      saving.current = false; setBusy(false); setAutomatic(false);
    }
  }

  return (
    <>
    <FolderDialog title={title} busy={busy} dismiss={close}>
      <form ref={formRef} className="folder-form draft-editor" data-expanded={expanded}
        onChange={event => {
          const target = event.target;
          if (target instanceof HTMLSelectElement && target.name === "visibility" && entry) return;
          if ((target instanceof HTMLSelectElement || target instanceof HTMLInputElement) && target.name) changed();
        }}
        onSubmit={event => { event.preventDefault(); if (!expanded) void persist(false); }}>
        {entry && <><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="editor" value={format} /></>}
        <label>Title<input name="title" required maxLength={160} defaultValue={entry?.title} /></label>
        {!entry && <>
          <label>Save inside<select name="parent" required disabled={created || busy}>
            {!folders.length && <option value="">Loading folders…</option>}
            {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.path}{folder.privatePath ? " 🔒" : ""}</option>)}
          </select></label>
          <label>Format<select name="editor" disabled={created || busy} value={format} onChange={event => setFormat(event.target.value)}>
            <option value="standard">Standard</option>
            <option value="scrapbook">Scrapbook · text only for now</option>
          </select></label>
          {blog && <input type="hidden" name="blog" value="on" />}
        </>}
        {!entry && (created || busy) && <input type="hidden" name="editor" value={format} />}
        <RichEditor blog={entry?.blog ?? blog} onEdit={changed} status={error || status} expanded={expanded} toggle={() => setExpanded(!expanded)} initial={content} text={entry?.body ?? ""} plain={format === "scrapbook"} />
        {format === "scrapbook" && <MediaPicker onEdit={changed} initial={entry?.media ?? []} />}
        <label>Entry date<input type="date" required name="date" defaultValue={entry?.draftDate ?? new Date().toLocaleDateString("sv-SE")} /></label>
        <label>Tags
          <select value="" onChange={event => {
            const name = event.target.value;
            if (name) changed();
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
              <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => { setTags(tags.filter(t => t !== tag)); changed(); }}>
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
        <p>{entry?.published ? "Save draft applies visibility changes. Visitors see only the last published version." : "Drafts stay hidden until published."}</p>
        {conflict && <div className="draft-conflict">
          <button type="button" disabled={busy || !folders.length} onClick={() => persist(false, true)}>Save private copy in My Archives</button>
        </div>}
        <Button type="submit" disabled={busy || conflict || (!entry && !folders.length)}>{busy && !automatic ? "Saving…" : "Save draft"}</Button>
        <button className="folder-cancel" type="button" disabled={busy} onClick={close}>Close</button>
      </form>
    </FolderDialog>
    {confirmClose && <FolderDialog title="Unsaved edits" busy={false} dismiss={keepEditing}>
      <div className="close-draft">
        <p>Close and lose unsaved edits? Earlier autosaves will remain.</p>
        <div>
          <button type="button" className="discard-edits" onClick={() => { dismiss(); router.refresh(); }}>Close editor</button>
          <button type="button" className="paper-button folder-cancel" onClick={keepEditing}>Keep editing</button>
        </div>
      </div>
    </FolderDialog>}
    </>
  );
}
