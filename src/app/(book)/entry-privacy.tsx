"use client";

import { useRouter } from "next/navigation";
import { storeClipboard } from "./archives/clipboard";
import { showFolderMenu } from "./archives/touch-drag";
import { useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FolderDialog } from "./controls";
import { Button, PrivateLock } from "./ui";

import { entryOptions, setPinned } from "./draft-action";
import { EditorDialog } from "./entry-editor";

const labels = { edit: "Edit", cut: "Cut", move: "Move", copy: "Copy", privacy: "Visibility", trash: "Delete" };
type Action = keyof typeof labels;

function VisibilityMenu({ children, onOpen, card = false, dragProps, pinButton }: {
  children: ReactNode; pinButton?: ReactNode; onOpen: (action: Action) => void; card?: boolean; dragProps?: HTMLAttributes<HTMLElement>;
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
    }} {...dragProps}>
    {children}
    <span popover="auto" className="folder-menu">
      {pinButton}
      {(Object.keys(labels) as Action[]).map(action => (
        <button key={action} type="button" aria-haspopup={action === "cut" ? undefined : "dialog"} onClick={event => {
          event.currentTarget.parentElement?.hidePopover();
          onOpen(action);
        }}>{labels[action]}</button>
      ))}
    </span>
  </Tag>;
}

export function EntryPrivacy({ entry, children, detail = false }: { entry: Entry; children: ReactNode; detail?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const pinButton = entry.published && entry.feed && entry.pinned !== undefined && (
    <button type="button" disabled={pending} onClick={async event => {
      event.currentTarget.parentElement?.hidePopover();
      setPending(true);
      try {
        setFailed(!await setPinned(entry.id, !entry.pinned));
      } catch {
        setFailed(true);
      } finally {
        setPending(false);
      }
    }}>{entry.pinned ? "Unpin" : "Pin to top"}</button>
  );
  return <EntryMenu id={entry.id} detail={detail} pinButton={pinButton}>
    {failed && <small role="alert">Couldn’t update pin. Please retry.</small>}
    {children}
    {(entry.hidden_parent || entry.visibility === "private") && <PrivateLock />}
    {!detail && !entry.published && <small>Unpublished</small>}
  </EntryMenu>;
}

export function EntryMenu({ id, children, detail, card, dragProps, onChange, pinButton }: {
  id: string; children: ReactNode; pinButton?: ReactNode; detail?: boolean; card?: boolean; dragProps?: HTMLAttributes<HTMLElement>; onChange?: (message: string) => void;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<Action>();
  const [options, setOptions] = useState<Awaited<ReturnType<typeof entryOptions>>>();
  const [value, setValue] = useState("private");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const entry = options?.draft;
  const dismiss = () => setAction(undefined);

  async function open(next: Action) {
    if (next === "cut") {
      storeClipboard({ ids: [id], operation: "move" });
      if (onChange) onChange("");
      else setNotice("Cut. Open a folder in Archives to paste.");
      return;
    }
    setNotice("");
    setAction(next);
    setError("");
    setOptions(undefined);
    setBusy(true);
    try {
      const data = await entryOptions(id, next);
      setOptions(data);
      setValue(data.draft.visibility);
    } catch {
      setError("Couldn’t open this entry. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function save(form: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/folders", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, kind: "entry", visibility: value, parentId: form.get("parentId") }),
      });
      if (!response.ok) {
        setError((await response.json()).error);
        return;
      }
      const confirmation = action === "copy" ? `Copied to ${(await response.json()).destination} as a private draft.` : "";
      if (onChange) onChange(confirmation);
      else setNotice(confirmation);
      dismiss();
      if (detail && action === "trash") router.replace(entry?.blog ? "/blogs" : "/entries");
      router.refresh();
    } catch {
      setError("Couldn’t confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <VisibilityMenu pinButton={pinButton} dragProps={dragProps} card={card} onOpen={open}>{children}</VisibilityMenu>
    {notice && <p className="copy-notice" role="status">{notice}</p>}
    {action && (action === "edit" && entry
      ? <EditorDialog entry={entry} dismiss={dismiss} onSave={() => onChange?.("")} />
      : <FolderDialog title={action === "privacy" ? "Entry visibility" : labels[action] + " entry"} busy={busy} dismiss={dismiss}>
        {!entry ? <p role="status">{error || "Opening entry…"}</p> :
          <form className="folder-form" onSubmit={event => {
            event.preventDefault();
            save(new FormData(event.currentTarget));
          }}>
            {action === "trash" ? (
              <p>Move “{entry.title}” to Trash? You can restore it later from Archives.</p>
            ) : action === "move" || action === "copy" ? (
              <>
                <label>{labels[action]} “{entry.title}” to
                  <select name="parentId" required defaultValue={action === "copy" ? options?.currentParent : ""}>
                    <option value="" disabled>{options?.folders.length ? "Choose a folder" : "No other folders available"}</option>
                    {options?.folders.map(folder => <option key={folder.id} value={folder.id}>
                      {folder.path}{folder.privatePath ? " 🔒" : ""}
                    </option>)}
                  </select>
                </label>
                {action === "copy" ? <p>The copy will be a private draft.</p> : (entry.hidden_parent || entry.visibility === "private") && <p>This entry will stay private.</p>}
              </>
            ) : (
              <>
                <label>Visibility of “{entry.title}”
                  <select value={value} disabled={busy} onChange={e => setValue(e.target.value)}>
                    <option value="private">Private</option><option value="public">Public</option>
                  </select>
                </label>
                <p aria-live="polite">{value === "private" ? "Only you can read this entry."
                  : entry.hidden_parent ? "A private folder hides this entry. Only published entries in public folders are visible."
                  : !entry.published ? "This entry stays hidden until published."
                  : "Visitors can read the published version. Draft edits stay private."}</p>
              </>
            )}
            <Button type="submit" disabled={busy || (action === "privacy" && value === entry.visibility) || ((action === "move" || action === "copy") && !options?.folders.length)}>
              {busy ? "Saving…" : action === "trash" ? "Move to Trash" : action === "move" ? "Move here" : action === "copy" ? "Copy here" : "Save visibility"}
            </Button>
            <button className="folder-cancel" type="button" disabled={busy} onClick={dismiss}>Cancel</button>
            {error && <p role="alert">{error}</p>}
          </form>}
      </FolderDialog>)}
  </>;
}
