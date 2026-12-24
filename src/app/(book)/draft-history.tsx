"use client";

import { useState } from "react";
import { FolderDialog } from "./controls";
import { listRevisions, restoreRevision, type Revision } from "./draft-action";

export function DraftHistory({ id, version }: { id: string; version: string }) {
  const [rows, setRows] = useState<Revision[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, select] = useState<Revision>();
  function close() { setRows(undefined); select(undefined); setError(""); }
  async function load() {
    setRows([]); setBusy(true);
    try { setRows(await listRevisions(id)); }
    catch { setError("Couldn’t load draft history. Close and retry."); }
    finally { setBusy(false); }
  }
  async function restore() {
    if (!selected) return;
    setBusy(true);
    try {
      const message = await restoreRevision(id, version, selected.id);
      if (message) setError(message);
      else close();
    } catch { setError("Couldn’t confirm the restore. Reload to check."); }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" className="history-link" aria-haspopup="dialog" onClick={load}>History</button>
    {rows && <FolderDialog title="Draft history" busy={busy} dismiss={close}>
      <div className="draft-history">
        {error && <p role="alert">{error}</p>}
        {!rows.length && !error && <p>{busy ? "Loading…" : "Earlier drafts will appear here after your next edit."}</p>}
        {selected ? <>
          <strong>{selected.title}</strong><p>{selected.excerpt}</p>
          <p>Restore this draft? Your current draft stays in history. The published entry stays unchanged.</p>
          <button className="paper-button" disabled={busy} onClick={restore}>Restore draft</button>
          <button className="folder-cancel" disabled={busy} onClick={() => { select(undefined); setError(""); }}>Back</button>
        </> : rows.map(row => <button className="revision-row" key={row.id} onClick={() => select(row)}>
          <small>{new Date(row.saved_at).toLocaleString()}</small>
          <strong>{row.title}</strong><span>{row.excerpt}</span>
        </button>)}
      </div>
    </FolderDialog>}
  </>;
}
