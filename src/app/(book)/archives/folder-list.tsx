"use client";

import { matches, useSorting } from "../sorting";
import { TrashIcon, TrashItemIcon } from "./trash-icons";
import { readClipboard, storeClipboard, type Clipboard } from "./clipboard";
import { clearTrash } from "./clear-trash";
import { showFolderMenu, startTouchDrag } from "./touch-drag";
import { EntryMenu } from "../entry-privacy";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type TouchEvent, type MouseEvent, type FormEvent } from "react";
import { FolderDialog, NoMatches, SearchField } from "../controls";
import { Button, PaperState, PrivateLock } from "../ui";

type Item = {
  id: string;
  parent_id: string | null;
  kind: "folder" | "entry";
  name: string;
  privatePath: boolean;
  visibility?: "public" | "private";
};
const actions = {
  rename: ["Rename", "Rename folder"],
  move: ["Move", "Move folder"],
  copy: ["Copy", "Copy folder"],
  privacy: ["Visibility", "Folder visibility"],
  trash: ["Delete", "Delete folder"],
} as const;
type Action = keyof typeof actions;

type Removed = { parentId: string; kind: Item["kind"]; id: string; name: string; parent: string; available: boolean; deletedAt: string };
type Archive = { trashIds?: string[]; trash?: Removed[]; owner: boolean; nodes?: Item[]; topLevel?: { name: string }[] };

const viewKey = "sidenotes.archive.view";
let sessionList = false;

function readListView() {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(viewKey) === "list";
  } catch {
    return sessionList;
  }
}

export function FolderList({ folder, trashFrom }: { folder?: string; trashFrom?: string }) {
  const router = useRouter();
  const [archive, setArchive] = useState<Archive>();
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [clipboard, setClipboard] = useState(readClipboard);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const sorting = useSorting("archives");
  const [query, setQuery] = useState("");
  const options = useRef<HTMLDetailsElement>(null);
  function closeOptions() {
    if (options.current) {
      options.current.open = false;
      options.current.querySelector("summary")?.focus();
    }
  }
  const [restoring, setRestoring] = useState<Removed>();
  const [restoreTo, setRestoreTo] = useState("");
  const [confirmation, setConfirmation] = useState<string[]>();
  const [inTrash, setInTrash] = useState(Boolean(trashFrom));
  const [list, setList] = useState(readListView);
  function toggleView() {
    closeOptions();
    const next = !list;
    setList(next);
    sessionList = next;
    try {
      localStorage.setItem(viewKey, next ? "list" : "grid");
    } catch {
      // Retain the preference during navigation when storage is unavailable.
    }
  }

  const [mode, setMode] = useState<"create" | { action: Action; item: Item } | null>(null);
  const editing = mode && mode !== "create" ? mode : null;
  const [visibility, setVisibility] = useState<"public" | "private">("private");
  const renaming = editing?.action === "rename" ? editing.item : null;
  const copying = editing?.action === "copy";
  const moving = editing && (copying || editing.action === "move") ? editing.item : null;
  const touch = useRef<(() => void) | null>(null);
  useEffect(() => () => touch.current?.(), []);
  const [dragged, setDragged] = useState<string>();
  const [highlight, setHighlight] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/archive", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setArchive(result);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    load();
    return () => controller.abort();
  }, [revision]);

  if (failed) return <PaperState error message="Couldn’t load the archive.">
    <Button onClick={() => { setFailed(false); setRevision(n => n + 1); }}>Retry</Button>
  </PaperState>;
  if (!archive) return <PaperState message="Opening archive…" />;

  const nodes = archive.nodes ?? [];
  const root = nodes[0];
  const current = !folder ? root : nodes.find(item => item.kind === "folder" && item.id === folder)
    ?? nodes.find(item => item.parent_id === root?.id && item.kind === "folder" && item.name.toLowerCase() === folder.toLowerCase());
  if (folder && !current) return <PaperState message="This folder isn’t available.">
    <Link href="/archives">Back to My Archives</Link>
  </PaperState>;

  const byId = new Map(nodes.map(item => [item.id, item]));
  const parents: Item[] = [];
  for (let id = current?.parent_id; id; ) {
    const parent = byId.get(id);
    if (!parent) break;
    parents.unshift(parent);
    id = parent.parent_id;
  }
  const items: (Item | { name: string })[] = archive.topLevel ?? nodes.filter(item => item.parent_id === current?.id);
  const term = query.trim().toLowerCase();
  const results = items.filter(item => matches(item, term)).sort(sorting.compare);

  const paths = new Map<string, string>();
  if (moving || restoring) {
    // The archive API returns parents before children. Skipping a folder skips its subtree.
    for (const node of nodes) {
      if (node.kind !== "folder" || node.id === moving?.id) continue;
      if (!node.parent_id) paths.set(node.id, node.name);
      else if (paths.has(node.parent_id)) paths.set(node.id, paths.get(node.parent_id) + " / " + node.name);
    }
    if (!copying && moving?.parent_id) paths.delete(moving.parent_id);
  }
  const destinations = [...paths].sort((a, b) => a[1].localeCompare(b[1]));

  const canDrag = archive.owner && !mode && !busy && !selection;
  const visibleIds = results.flatMap(item => "id" in item ? [item.id] : []);
  const allChecked = !!visibleIds.length && visibleIds.every(id => selection?.includes(id));
  const blocked = clipboard && (clipboard.ids.some(id => id === current?.id || parents.some(p => p.id === id))
    || (clipboard.operation === "move" && clipboard.ids.some(id => byId.get(id)?.parent_id === current?.id)));

  function stage(value: Clipboard | null) {
    storeClipboard(value);
    setClipboard(value);
    setSelection(null);
    setMessage("");
  }

  async function applyItems(ids: string[], operation: "move" | "copy" | "trash") {
    if (!ids.length || !current || busy) return;
    const first = byId.get(ids[0]);
    const source = operation === "trash" ? current.id : clipboard?.parent ?? first?.parent_id;
    if (!source || !first || ids.some(id => byId.get(id)?.parent_id !== source)) {
      setMessage("The selection changed. Select the items again.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/folders", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ids.length === 1
          ? { action: operation, id: first.id, kind: first.kind, parentId: current.id }
          : { action: "selection", ids, source, operation, parentId: current.id }),
      });
      const result = await response.json();
      if (!response.ok) return setMessage(result.error);
      stage(null);
      setDeleting(false);
      setQuery("");
      const count = ids.length === 1 ? "1 item" : ids.length + " items";
      setMessage(operation === "trash" ? `Moved ${count} to Trash.` :
        operation === "copy" ? `Copied ${count} privately.` : `Moved ${count} here.`);
      setRevision(n => n + 1);
      router.refresh();
    } catch {
      setMessage("Couldn’t confirm the change. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  function clearDrag() {
    setDragged(undefined);
    setHighlight(undefined);
  }

  function dragSource(item: Item) {
    return {
      draggable: canDrag,
      "data-dragging": dragged === item.id,
      onTouchStart(event: TouchEvent<HTMLElement>) {
        if (!canDrag || event.touches.length !== 1 || (event.target as Element).closest(".folder-menu")) return;
        touch.current = startTouchDrag(event.currentTarget, event.nativeEvent.touches[0], {
          activate: () => setDragged(item.id),
          highlight: setHighlight,
          finish: () => { touch.current = null; clearDrag(); },
          drop: parentId => void saveFolder({ action: "move", id: item.id, kind: item.kind, parentId }),
        });
      },
      onDragStart(event: DragEvent<HTMLElement>) {
        if (!canDrag || touch.current) return event.preventDefault();
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-sidenotes-item", item.id);
        setDragged(item.id);
      },
      onDragEnd: clearDrag,
      onContextMenu(event: MouseEvent<HTMLElement>) {
        if (!canDrag) return;
        event.preventDefault();
        if (!touch.current) showFolderMenu(event.currentTarget, event.clientX, event.clientY);
      },
    };
  }

  function dropTarget(id: string) {
    if (!canDrag || !dragged || dragged === id) return {};
    return {
      "data-drop": highlight === id,
      onDragOver(event: DragEvent<HTMLElement>) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setHighlight(id);
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHighlight(previous => previous === id ? undefined : previous);
        }
      },
      onDrop(event: DragEvent<HTMLElement>) {
        event.preventDefault();
        clearDrag();
        if (event.dataTransfer.getData("application/x-sidenotes-item") === dragged) {
          void saveFolder({ action: "move", id: dragged, kind: byId.get(dragged)?.kind, parentId: id });
        }
      },
    };
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing?.action === "trash") return saveFolder({ action: "trash", id: editing.item.id });
    if (editing?.action === "privacy") return saveFolder({ action: "privacy", id: editing.item.id, visibility });
    const form = new FormData(event.currentTarget);
    return saveFolder(moving ? { action: copying ? "copy" : "move", id: moving.id, parentId: form.get("parentId") }
      : renaming ? { id: renaming.id, name: form.get("name") }
      : { parentId: current?.id, name: form.get("name"), visibility: form.get("visibility") });
  }

  async function saveFolder(payload: Record<string, FormDataEntryValue | null | undefined>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/folders", {
        method: payload.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error);
        if (response.status === 401) setRevision(n => n + 1);
        return;
      }
      setRestoring(undefined);
      setMode(null);
      setQuery("");
      const name = result.folder?.name;
      if (payload.action === "trash") setMessage(`Moved ${name} to Trash.`);
      else if (payload.action === "privacy") {
        setMessage(result.folder.visibility === "public" && current?.privatePath
          ? `${name} is still hidden by its parent folder.`
          : "Visibility saved.");
      }
      else if (payload.action === "restore") setMessage(`Restored ${name} to ${result.destination}.`);
      else if (payload.action === "copy") setMessage(`Copied to ${result.destination}.`);
      else if (payload.action === "move") setMessage(`Moved ${name} to ${result.destination}`);
      else setMessage((renaming ? "Renamed to " : "Created ") + name);
      setRevision(n => n + 1);
      router.refresh();
    } catch {
      setMessage("Couldn’t confirm the save. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    setMessage("");
    setMode(null);
  }

  const form = archive.owner && mode && (
    <form className="folder-form" onSubmit={save}>
      {editing?.action === "privacy" ? (
        <>
          <label>Visibility of “{editing.item.name}”
            <select value={visibility} disabled={busy}
              onChange={event => setVisibility(event.target.value === "public" ? "public" : "private")}>
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </label>
          <p aria-live="polite">{visibility === "private"
            ? "Only you can see this item and its contents."
            : current?.privatePath
              ? "A private parent hides this item. All parent folders must be public for visitors to see it."
              : editing.item.kind === "entry" ? "Visitors can read the published version only. Drafts stay hidden."
              : "Visitors can see this folder, its public subfolders and published public entries. Private items and drafts stay hidden."}</p>
          <Button type="submit" disabled={busy || visibility === editing.item.visibility}>
            {busy ? "Saving…" : "Save visibility"}
          </Button>
        </>
      ) : editing?.action === "trash" ? (
        <>
          <p>Move “{editing.item.name}” and its contents to Trash? You can restore them later.</p>
          <Button type="submit" disabled={busy}>{busy ? "Moving…" : "Move to Trash"}</Button>
        </>
      ) : moving ? (
        <>
          <label>{copying ? "Copy" : "Move"} “{moving.name}” to
            <select name="parentId" required defaultValue={copying ? moving.parent_id ?? "" : ""} autoFocus disabled={busy}>
              <option disabled value="">{destinations.length ? "Choose a folder" : "No other folders available"}</option>
              {destinations.map(([id, path]) => (
                <option key={id} value={id}>{path}{byId.get(id)?.privatePath ? " 🔒" : ""}</option>
              ))}
            </select>
          </label>
          {copying ? <span>The copy and its contents will be private. Entries will be saved as drafts.</span> : moving.privatePath && <span>This folder will stay private after moving.</span>}
          <Button type="submit" disabled={busy || !destinations.length}>{copying ? (busy ? "Copying…" : "Copy here") : busy ? "Moving…" : "Move here"}</Button>
        </>
      ) : (
        <>
          <label>{renaming ? "New folder name" : "Folder name"}<input key={renaming?.id} defaultValue={renaming?.name ?? ""} name="name" autoFocus required maxLength={120} /></label>
          {!renaming && <label>Visibility<select name="visibility" defaultValue="private">
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select></label>}
          {!renaming && current?.privatePath && <span>This parent keeps all its contents private.</span>}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : renaming ? "Save name" : "Create folder"}</Button>
        </>
      )}
      <button className="folder-cancel" type="button" disabled={busy} onClick={dismiss}>Cancel</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );

  function cancelRestore() {
    setRestoring(undefined);
    setMessage("");
  }

  async function emptyTrash() {
    if (!confirmation || busy) return;
    setBusy(true);
    try {
      const result = await clearTrash(confirmation);
      if (result.error) setMessage(result.error);
      else {
        setMessage("Trash cleared.");
        setArchive(previous => previous && { ...previous, trash: [], trashIds: [] });
      }
    } catch {
      setMessage("Couldn’t confirm deletion. Check Trash before retrying.");
    } finally {
      setBusy(false);
      setConfirmation(undefined);
      setRevision(n => n + 1);
    }
  }

  if (trashFrom && !archive.owner) return <PaperState message="Sign in to view Trash." />;
  if (inTrash && archive.owner) return (
    <div className="archive-view trash-view">
      <button className="trash-back" disabled={busy} onClick={() => {
        if (trashFrom) router.replace(`/${trashFrom}`);
        else { setInTrash(false); setMessage(""); }
      }}><span aria-hidden="true">←</span> Back to {trashFrom ?? "archive"}</button>
      <div className="archive-header">
        <h1>Trash</h1>
        {!!archive.trashIds?.length && <button type="button" className="trash-clear" aria-haspopup="dialog" disabled={busy}
          onClick={() => { setMessage(""); setConfirmation(archive.trashIds); }}><TrashIcon />Clear Trash</button>}
      </div>
      {message && !restoring && <p role="status">{message}</p>}
      {restoring && <FolderDialog title="Restore item" busy={busy} dismiss={cancelRestore}>
        <form className="folder-form" onSubmit={event => {
          event.preventDefault();
          if (restoreTo && !busy) void saveFolder({ action: "restore", id: restoring.id, parentId: restoreTo });
        }}>
          <label>Restore “{restoring.name}” to
            <select required disabled={busy} value={restoreTo} onChange={event => {
              setRestoreTo(event.target.value);
              setMessage("");
            }}>
              <option disabled value="">Choose a folder</option>
              {destinations.map(([id, path]) => (
                <option key={id} value={id}>{path}{id === restoring.parentId ? " (original)" : ""}</option>
              ))}
            </select>
          </label>
          {!restoring.available && <p>The original folder is in Trash. Choose another location or restore that folder first.</p>}
          {restoreTo && restoreTo !== restoring.parentId && <p>This item will be private in its new location.</p>}
          <Button type="submit" disabled={!restoreTo || busy}>{busy ? "Restoring…" : "Restore here"}</Button>
          <button type="button" className="folder-cancel" disabled={busy} onClick={cancelRestore}>Cancel</button>
          {message && <p role="alert">{message}</p>}
        </form>
      </FolderDialog>}
      {confirmation && <FolderDialog title="Clear Trash?" busy={busy} dismiss={() => setConfirmation(undefined)}>
        <p>Permanently delete {confirmation.length} {confirmation.length === 1 ? "item" : "items"}, including everything inside trashed folders? This cannot be undone.</p>
        <div className="entry-actions">
          <button type="button" className="folder-cancel" disabled={busy} onClick={() => setConfirmation(undefined)}>Cancel</button>
          <Button disabled={busy} onClick={emptyTrash}>{busy ? "Clearing…" : "Delete permanently"}</Button>
        </div>
      </FolderDialog>}
      {!archive.trash?.length ? (
        <div className="trash-empty">
          <TrashIcon empty />
          <h2>Trash is empty.</h2>
          <p>Deleted folders and entries will appear here.</p>
        </div>
      ) : (
        <ul className="trash-list">
          {archive.trash.map(item => (
            <li key={item.id}>
              <TrashItemIcon folder={item.kind === "folder"} />
              <div>
                <strong>{item.name}</strong>
                <div className="trash-meta">From {item.parent} · <time dateTime={item.deletedAt}>
                  {new Date(item.deletedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </time></div>
                {!item.available && <div className="trash-hint">Original folder in Trash</div>}
              </div>
              <button className="trash-restore" disabled={busy} aria-haspopup="dialog"
                onClick={() => {
                  setMessage("");
                  setRestoring(item);
                  setRestoreTo(item.available ? item.parentId : "");
                }}>
                <svg aria-hidden="true" width="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 3 2 8l5 5M3 8h9a5 5 0 0 1 0 10H9" />
                </svg>Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="archive-view">
      {sorting.dialog}
      <div className="crumbs" role="navigation" aria-label="Archive path">
        {parents.length ? parents.map(parent => (
          <Link data-folder-id={parent.id} {...dropTarget(parent.id)} key={parent.id} href={parent === root ? "/archives" : `/archives/${parent.id}`}>{parent.name} ›</Link>
        )) : <small>Browse by folder</small>}
      </div>
      <div className="archive-header">
        <h1>{current?.name ?? "My Archives"}</h1>
        <div className="archive-actions">
          <SearchField label="Search this folder" value={query} onChange={setQuery} />
          <details className="archive-options" name="folder-options" ref={options}
            onKeyDown={event => { if (event.key === "Escape") closeOptions(); }}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}>
            <summary aria-label="Archive options">•••</summary>
            <div onMouseDown={event => event.preventDefault()}>
              <button type="button" onClick={toggleView}>
                {list ? "Grid" : "List"} view
              </button>
              <button type="button" aria-haspopup="dialog" onClick={() => {
                closeOptions(); sorting.show();
              }}>Sort by</button>
              {archive.owner && !mode && !selection && !!items.length && (
                <button type="button" disabled={busy} onClick={() => { closeOptions(); setMessage(""); setSelection([]); }}>Select items</button>
              )}
              {archive.owner && clipboard && !selection && (
                <button type="button" disabled={busy || !!blocked} onClick={() => {
                  closeOptions(); applyItems(clipboard.ids, clipboard.operation);
                }}>Paste</button>
              )}
              {archive.owner && !mode && !selection && (
                <button type="button" onClick={() => { closeOptions(); setMessage(""); setMode("create"); }}>
                  New folder
                </button>
              )}
              {archive.owner && !mode && !selection && (
                <button type="button" disabled={busy} onClick={() => { closeOptions(); setMessage(""); setInTrash(true); }}>
                  Trash
                </button>
              )}
            </div>
          </details>
        </div>
      </div>
      {archive.owner && selection && (
        <div className="selection-bar">
          <strong>{selection.length} selected</strong>
          <button disabled={!visibleIds.length} onClick={() => setSelection(allChecked
            ? selection.filter(id => !visibleIds.includes(id)) : [...new Set([...selection, ...visibleIds])])}>
            {allChecked ? "Deselect all" : "Select all"}
          </button>
          <button disabled={!selection.length} onClick={() => stage({ ids: selection, operation: "move", parent: current?.id })}>Cut</button>
          <button disabled={!selection.length} onClick={() => stage({ ids: selection, operation: "copy", parent: current?.id })}>Copy</button>
          <button disabled={!selection.length} onClick={() => { setMessage(""); setDeleting(true); }}>Delete</button>
          <button onClick={() => setSelection(null)}>Cancel</button>
        </div>
      )}
      {archive.owner && clipboard && !selection && (
        <div className="selection-bar">
          <strong>{clipboard.ids.length} {clipboard.ids.length === 1 ? "item" : "items"} to {clipboard.operation}</strong>
          <button disabled={busy || !!blocked} onClick={() => applyItems(clipboard.ids, clipboard.operation)}>Paste here</button>
          <button disabled={busy} onClick={() => stage(null)}>Cancel</button>
          {blocked && <span>Choose a different folder.</span>}
        </div>
      )}
      {archive.owner && deleting && selection && (
        <FolderDialog title="Move to Trash?" busy={busy} dismiss={() => { setDeleting(false); setMessage(""); }}>
          <p>Move {selection.length} selected {selection.length === 1 ? "item" : "items"} and their contents to Trash?</p>
          <div className="entry-actions">
            <button className="folder-cancel" disabled={busy} onClick={() => { setDeleting(false); setMessage(""); }}>Cancel</button>
            <Button disabled={busy} onClick={() => applyItems(selection, "trash")}>Move to Trash</Button>
          </div>
          {message && <p role="alert">{message}</p>}
        </FolderDialog>
      )}
      {mode && archive.owner && (
        <FolderDialog title={mode === "create" ? "New folder" : mode.item.kind === "entry" ? "Entry visibility" : actions[mode.action][1]}
          busy={busy} dismiss={dismiss}>
          {form}
        </FolderDialog>
      )}
      {message && !mode && !deleting && <p role="status">{message}</p>}
      {archive.topLevel && <p>Only top-level folders are available right now.</p>}
      {!items.length ? <PaperState message="This folder is empty." /> :
        !results.length ? <NoMatches clear={() => setQuery("")} /> : (
          <div className={list ? "archive-rows" : "file-tabs archive-folders"}>
            {results.map((item, index) => {
              if (!("kind" in item)) return <span className="folder-placeholder" key={index}>{item.name}</span>;
              const label = item.kind === "entry" ? "Entry" : "Folder";
              const content = <>
                {list && item.kind === "folder" ? (
                  <span className="folder-list-name">
                    <svg width="19" height="17" viewBox="0 0 22 19" role="img" aria-label="Folder"
                      fill="#ffc3da" stroke="#914565" strokeWidth="1.5" strokeLinejoin="round">
                      <path d="M1.5 5V3Q1.5 1.5 3 1.5H8L11 4H19Q20.5 4 20.5 5.5V15.5Q20.5 17 19 17H3Q1.5 17 1.5 15.5Z" />
                      <path d="M1.5 7H20.5" />
                    </svg>
                    {item.name}
                  </span>
                ) : item.name}
                {(!list || item.kind !== "folder") && <small>{label}</small>}
                {archive.owner && item.privatePath && <PrivateLock />}
              </>;
              if (archive.owner && selection) return (
                <label key={item.id} className={item.kind === "folder" ? "folder-card select-card" : "select-card select-file"}>
                  <input type="checkbox" checked={selection.includes(item.id)} aria-label={`Select ${item.name}`}
                    onChange={event => setSelection(event.target.checked
                      ? [...selection, item.id] : selection.filter(id => id !== item.id))} />
                  <span>{content}</span>
                </label>
              );
              if (item.kind === "entry") {
                const file = <Link className="archive-file" href={`/entries/open/${item.id}`}
                  draggable={false} prefetch={false}>{content}</Link>;
                if (!archive.owner) return <span key={item.id}>{file}</span>;
                return <EntryMenu key={item.id} id={item.id} card dragProps={dragSource(item)} onChange={notice => { setClipboard(readClipboard()); setMessage(notice); setRevision(n => n + 1); }}>
                  {file}
                </EntryMenu>;
              }
              if (archive.owner) return (
                <div className="folder-card" key={item.id}
                  {...dropTarget(item.id)}
                  data-folder-id={item.id}
                  {...dragSource(item)}>
                  <Link draggable={false} href={`/archives/${item.id}`}>{content}</Link>
                  {!mode && !busy && (
                    <div className="folder-menu" popover="auto">
                      <button type="button" onClick={event => {
                        event.currentTarget.parentElement?.hidePopover();
                        stage({ ids: [item.id], operation: "move", parent: current?.id });
                      }}>Cut</button>
                      {(Object.keys(actions) as Action[]).map(action => (
                        <button key={action} type="button" onClick={event => {
                          event.currentTarget.parentElement?.hidePopover();
                          setMessage("");
                          if (action === "privacy") setVisibility(item.visibility ?? "private");
                          setMode({ action, item });
                        }}>{actions[action][0]}</button>
                      ))}
                    </div>
                  )}
                </div>
              );
              return <Link key={item.id} href={`/archives/${item.id}`}>{content}</Link>;
            })}
          </div>
        )}
    </div>
  );
}
