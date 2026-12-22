"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FolderDialog } from "./controls";
import { saveDraft } from "./draft-action";
import { Button } from "./ui";

type Folder = { id: string; path: string; privatePath: boolean };
type Draft = Entry & { tags: string[]; draftDate: string; editor: string };

export function EntryEditor({ entry }: { entry: Draft }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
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
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState("");
  const title = entry ? "Edit entry" : blog ? "New blog post" : "New entry";

  useEffect(() => {
    if (entry) return;
    const controller = new AbortController();
    fetch("/api/folders", { cache: "no-store", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(data => setFolders(data.folders))
      .catch(() => {
        if (!controller.signal.aborted) setError("Couldn’t load folders. Close and reopen to retry.");
      });
    return () => controller.abort();
  }, [entry]);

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
    <FolderDialog title={title} busy={busy} dismiss={dismiss}>
      <form className="folder-form draft-editor" onSubmit={submit}>
        {entry && <input type="hidden" name="id" value={entry.id} />}
        <label>Title<input name="title" required maxLength={160} defaultValue={entry?.title} /></label>
        {!entry && <>
          <label>Save inside<select name="parent" required>
            {!folders.length && <option value="">Loading folders…</option>}
            {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.path}{folder.privatePath ? " 🔒" : ""}</option>)}
          </select></label>
          <label>Format<select name="editor">
            <option value="standard">Standard</option>
            <option value="scrapbook">Scrapbook · text only for now</option>
          </select></label>
          {blog && <input type="hidden" name="blog" value="on" />}
        </>}
        <label>Content<textarea name="text" rows={5} defaultValue={entry?.body} placeholder="Start writing…" /></label>
        <label>Entry date<input type="date" required name="date" defaultValue={entry?.draftDate ?? new Date().toLocaleDateString("sv-SE")} /></label>
        <label>Tags<input name="tags" placeholder="books, life, memories" defaultValue={entry?.tags.join(", ")} /></label>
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
