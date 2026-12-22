"use client";

import { useRouter } from "next/navigation";
import { showFolderMenu } from "./archives/touch-drag";
import { useRef, useState, type ReactNode } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FolderDialog } from "./controls";
import { Button, PrivateLock } from "./ui";

export function VisibilityMenu({ children, onOpen, card = false }: {
  children: ReactNode; onOpen: () => void; card?: boolean;
}) {
  const Tag = card ? "span" : "div";
  const press = useRef<{ x: number; y: number; time: number } | null>(null);
  return <Tag className="visibility-target" tabIndex={card ? 0 : undefined}
    onContextMenu={event => {
      event.preventDefault();
      press.current = null;
      showFolderMenu(event.currentTarget, event.clientX, event.clientY);
    }}
    onKeyDown={event => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        showFolderMenu(event.currentTarget, rect.left + 16, rect.top + 16);
      }
    }}
    onTouchStart={event => {
      const point = event.touches[0];
      press.current = event.touches.length === 1 && !(event.target as Element).closest(".folder-menu")
        ? { x: point.clientX, y: point.clientY, time: Date.now() } : null;
    }}
    onTouchMove={event => {
      const start = press.current;
      const point = event.touches[0];
      if (start && Math.hypot(point.clientX - start.x, point.clientY - start.y) > 9) press.current = null;
    }}
    onTouchEnd={event => {
      const start = press.current;
      press.current = null;
      if (start && Date.now() - start.time >= 400) {
        event.preventDefault();
        showFolderMenu(event.currentTarget, start.x, start.y);
      }
    }}>
    {children}
    <span popover="auto" className="folder-menu">
      <button type="button" aria-haspopup="dialog" onClick={event => {
        event.currentTarget.parentElement?.hidePopover();
        onOpen();
      }}>Visibility</button>
    </span>
  </Tag>;
}

export function EntryPrivacy({ entry, children }: { entry: Entry; children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(entry.visibility);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    try {
      const response = await fetch("/api/folders", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "privacy", id: entry.id, visibility: value }),
      });
      if (!response.ok) {
        setError((await response.json()).error);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("Couldn’t confirm the change. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <VisibilityMenu onOpen={() => { setValue(entry.visibility); setError(""); setOpen(true); }}>
      {children}
      {(entry.hidden_parent || entry.visibility === "private") && <PrivateLock />}
      {!entry.published && <small>Unpublished</small>}
    </VisibilityMenu>
    {open && <FolderDialog title="Entry visibility" busy={busy} dismiss={() => setOpen(false)}>
      <form className="folder-form" onSubmit={event => { event.preventDefault(); save(); }}>
        <label>Visibility of “{entry.title}”
          <select value={value} disabled={busy} onChange={e => setValue(e.target.value === "public" ? "public" : "private")}>
            <option value="private">Private</option><option value="public">Public</option>
          </select>
        </label>
        <p aria-live="polite">{value === "private" ? "Only you can read this entry."
          : entry.hidden_parent ? "A private folder hides this entry. Only published entries in public folders are visible."
          : !entry.published ? "This entry stays hidden until published."
          : "Visitors can read the published version. Draft edits stay private."}</p>
        <Button type="submit" disabled={busy || value === entry.visibility}>{busy ? "Saving…" : "Save visibility"}</Button>
        <button className="folder-cancel" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </FolderDialog>}
  </>;
}
