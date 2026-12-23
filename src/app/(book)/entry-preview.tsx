"use client";

import { RichContent } from "./rich-content";
import type { MediaBlock } from "@/lib/media";

import { useState } from "react";
import { FolderDialog } from "./controls";
import { publishDraft } from "./draft-action";
import { Button } from "./ui";

import type { Draft } from "./entry-editor";

export function EntryPreview({ entry, files }: { entry: Draft; files: MediaBlock[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const hidden = entry.visibility === "private" || entry.hidden_parent;
  const date = new Date(entry.draftDate).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", timeZone: "UTC",
  });

  async function publish() {
    setBusy(true);
    try {
      const result = await publishDraft(entry.id, entry.version, entry.title, entry.hidden_parent || entry.visibility === "private");
      if (result.error) return setMessage(result.error);
      setOpen(false);
      setMessage(hidden ? "Published privately." : "Published.");
    } catch {
      setMessage("Couldn’t confirm publication. Reload to check the entry.");
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    setOpen(false);
    setMessage("");
  }

  return <>
    <Button aria-haspopup="dialog" onClick={() => { setMessage(""); setOpen(true); }}>Preview</Button>
    {!open && message && <small role="status">{message}</small>}
    {open && <FolderDialog title="Preview" busy={busy} dismiss={dismiss}>
      <article className="entry-preview">
        <small>{date} · {entry.blog ? "Blog" : "Diary"}</small>
        <h1>{entry.title}</h1>
        <RichContent document={entry.document} text={entry.body} files={files} />
      </article>
      <p className="publish-note">{hidden
        ? entry.hidden_parent ? "A private folder keeps this entry hidden from visitors." : "Only you will see this private entry."
        : entry.published ? "Publishing replaces the version visitors see." : "Visitors will be able to read this entry."}</p>
      {message && <p role="alert">{message}</p>}
      <div className="entry-actions">
        <Button disabled={busy} onClick={publish}>{busy ? "Publishing…" : entry.published ? "Publish changes" : "Publish"}</Button>
        <button className="folder-cancel" disabled={busy} onClick={dismiss}>Back</button>
      </div>
    </FolderDialog>}
  </>;
}
