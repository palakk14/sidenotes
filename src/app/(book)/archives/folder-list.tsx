"use client";

import { showFolderMenu, startTouchDrag } from "./touch-drag";
import { VisibilityMenu } from "../entry-privacy";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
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
  privacy: ["Visibility", "Folder visibility"],
  trash: ["Delete", "Delete folder"],
} as const;
type Action = keyof typeof actions;

type Removed = { id: string; name: string; parent: string; available: boolean; deletedAt: string };
type Archive = { trash?: Removed[]; owner: boolean; nodes?: Item[]; topLevel?: { name: string }[] };

export function FolderList({ folder }: { folder?: string }) {
  const router = useRouter();
  const [archive, setArchive] = useState<Archive>();
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const options = useRef<HTMLDetailsElement>(null);
  function closeOptions() {
    if (options.current) {
      options.current.open = false;
      options.current.querySelector("summary")?.focus();
    }
  }
  const [inTrash, setInTrash] = useState(false);
  const [list, setList] = useState(false);
  const [mode, setMode] = useState<"create" | { action: Action; item: Item } | null>(null);
  const editing = mode && mode !== "create" ? mode : null;
  const [visibility, setVisibility] = useState<"public" | "private">("private");
  const renaming = editing?.action === "rename" ? editing.item : null;
  const moving = editing?.action === "move" ? editing.item : null;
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
  const results = items.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => a.name.localeCompare(b.name));

  const paths = new Map<string, string>();
  if (moving) {
    // The archive API returns parents before children. Skipping a folder skips its subtree.
    for (const node of nodes) {
      if (node.kind !== "folder" || node.id === moving.id) continue;
      if (!node.parent_id) paths.set(node.id, node.name);
      else if (paths.has(node.parent_id)) paths.set(node.id, paths.get(node.parent_id) + " / " + node.name);
    }
    if (moving.parent_id) paths.delete(moving.parent_id);
  }
  const destinations = [...paths].sort((a, b) => a[1].localeCompare(b[1]));

  const canDrag = archive.owner && !mode && !busy;
  function clearDrag() {
    setDragged(undefined);
    setHighlight(undefined);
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
        if (event.dataTransfer.getData("application/x-sidenotes-folder") === dragged) {
          void saveFolder({ action: "move", id: dragged, parentId: id });
        }
      },
    };
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing?.action === "trash") return saveFolder({ action: "trash", id: editing.item.id });
    if (editing?.action === "privacy") return saveFolder({ action: "privacy", id: editing.item.id, visibility });
    const form = new FormData(event.currentTarget);
    return saveFolder(moving ? { action: "move", id: moving.id, parentId: form.get("parentId") }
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
      setMode(null);
      setQuery("");
      const name = result.folder.name;
      if (payload.action === "trash") setMessage(`Moved ${name} to Trash.`);
      else if (payload.action === "privacy") {
        setMessage(result.folder.visibility === "public" && current?.privatePath
          ? `${name} is still hidden by its parent folder.`
          : "Visibility saved.");
      }
      else if (payload.action === "restore") setMessage(`Restored ${name} to ${result.destination}.`);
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
          <label>Move “{moving.name}” to
            <select name="parentId" required defaultValue="" autoFocus disabled={busy}>
              <option disabled value="">{destinations.length ? "Choose a folder" : "No other folders available"}</option>
              {destinations.map(([id, path]) => (
                <option key={id} value={id}>{path}{byId.get(id)?.privatePath ? " 🔒" : ""}</option>
              ))}
            </select>
          </label>
          {moving.privatePath && <span>This folder will stay private after moving.</span>}
          <Button type="submit" disabled={busy || !destinations.length}>{busy ? "Moving…" : "Move here"}</Button>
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

  if (inTrash && archive.owner) return (
    <div className="archive-view">
      <div className="archive-header">
        <h1>Trash</h1>
        <Button disabled={busy} onClick={() => { setInTrash(false); setMessage(""); }}>Back to archive</Button>
      </div>
      {message && <p role="status">{message}</p>}
      {!archive.trash?.length ? <PaperState message="Trash is empty." /> : (
        <div className="archive-rows">
          {archive.trash.map(item => (
            <div key={item.id}>
              <div>{item.name}
                <small className="trash-info">From {item.parent} · {new Date(item.deletedAt).toLocaleDateString()}</small>
                {!item.available && <small>Restore the parent folder first.</small>}
              </div>
              <Button disabled={busy || !item.available}
                onClick={() => saveFolder({ action: "restore", id: item.id })}>Restore</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="archive-view">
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
              <button type="button" onClick={() => { closeOptions(); setList(!list); }}>
                {list ? "Grid" : "List"} view
              </button>
              {archive.owner && !mode && (
                <button type="button" onClick={() => { closeOptions(); setMessage(""); setMode("create"); }}>
                  New folder
                </button>
              )}
              {archive.owner && !mode && (
                <button type="button" disabled={busy} onClick={() => { closeOptions(); setMessage(""); setInTrash(true); }}>
                  Trash
                </button>
              )}
            </div>
          </details>
        </div>
      </div>
      {mode && archive.owner && (
        <FolderDialog title={mode === "create" ? "New folder" : mode.item.kind === "entry" ? "Entry visibility" : actions[mode.action][1]}
          busy={busy} dismiss={dismiss}>
          {form}
        </FolderDialog>
      )}
      {message && !mode && <p role="status">{message}</p>}
      {archive.topLevel && <p>Only top-level folders are available right now.</p>}
      {!items.length ? <PaperState message="This folder is empty." /> :
        !results.length ? <NoMatches clear={() => setQuery("")} /> : (
          <div className={list ? "archive-rows" : "file-tabs archive-folders"}>
            {results.map((item, index) => {
              if (!("kind" in item)) return <span className="folder-placeholder" key={index}>{item.name}</span>;
              const label = item.kind === "entry" ? "Entry" : "Folder";
              const content = <>{item.name}<small>{label}</small>
                {archive.owner && item.privatePath && <PrivateLock />}
              </>;
              if (archive.owner && item.kind === "entry") {
                const openPrivacy = () => {
                  setMessage("");
                  setVisibility(item.visibility ?? "private");
                  setMode({ action: "privacy", item });
                };
                return <VisibilityMenu key={item.id} card onOpen={openPrivacy}>{content}</VisibilityMenu>;
              }
              if (archive.owner && item.kind === "folder") return (
                <div className="folder-card" key={item.id}
                  {...dropTarget(item.id)}
                  data-folder-id={item.id}
                  draggable={canDrag}
                  onTouchStart={event => {
                    if (!canDrag || event.touches.length !== 1 || (event.target as Element).closest(".folder-menu")) return;
                    touch.current = startTouchDrag(event.currentTarget, event.nativeEvent.touches[0], {
                      activate: () => setDragged(item.id),
                      highlight: setHighlight,
                      finish: () => { touch.current = null; clearDrag(); },
                      drop: parentId => void saveFolder({ action: "move", id: item.id, parentId }),
                    });
                  }}
                  data-dragging={dragged === item.id}
                  onDragStart={event => {
                    if (!canDrag || touch.current) return event.preventDefault();
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("application/x-sidenotes-folder", item.id);
                    setDragged(item.id);
                  }}
                  onDragEnd={clearDrag}
                  onContextMenu={event => {
                    if (!canDrag) return;
                    event.preventDefault();
                    if (!touch.current) showFolderMenu(event.currentTarget, event.clientX, event.clientY);
                  }}>
                  <Link draggable={false} href={`/archives/${item.id}`}>{content}</Link>
                  {!mode && !busy && (
                    <div className="folder-menu" popover="auto">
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
              return item.kind === "folder"
                ? <Link key={item.id} href={`/archives/${item.id}`}>{content}</Link>
                : <span key={item.id}>{content}</span>;
            })}
          </div>
        )}
    </div>
  );
}
