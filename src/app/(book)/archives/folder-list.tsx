"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { NoMatches, SearchField } from "../controls";
import { Button, PaperState } from "../ui";

type Item = {
  id: string;
  parent_id: string | null;
  kind: "folder" | "entry";
  name: string;
  privatePath: boolean;
};
type Archive = { owner: boolean; nodes?: Item[]; topLevel?: { name: string }[] };

export function FolderList({ folder }: { folder?: string }) {
  const [archive, setArchive] = useState<Archive>();
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  const [creating, setCreating] = useState(false);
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

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/folders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId: current?.id, name: form.get("name"), visibility: form.get("visibility") }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error);
        if (response.status === 401) setRevision(n => n + 1);
        return;
      }
      setCreating(false);
      setQuery("");
      setMessage("Created " + result.folder.name);
      setRevision(n => n + 1);
    } catch {
      setMessage("Couldn’t confirm the save. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="archive-view">
      <div className="crumbs" role="navigation" aria-label="Archive path">
        {parents.length ? parents.map(parent => (
          <Link key={parent.id} href={parent === root ? "/archives" : `/archives/${parent.id}`}>{parent.name} ›</Link>
        )) : <small>Browse by folder</small>}
      </div>
      <div className="archive-header">
        <h1>{current?.name ?? "My Archives"}</h1>
        <div className="archive-actions">
          <SearchField label="Search this folder" value={query} onChange={setQuery} />
          <button type="button" onClick={() => setList(!list)}>{list ? "Grid" : "List"} view</button>
          {archive.owner && <Button aria-expanded={creating} disabled={busy}
            onClick={() => { setMessage(""); setCreating(!creating); }}>
            {creating ? "Cancel" : "+ New folder"}
          </Button>}
        </div>
      </div>
      {archive.owner && creating && (
        <form className="folder-form" onSubmit={create}>
          <label>Folder name<input name="name" autoFocus required maxLength={120} /></label>
          <label>Visibility<select name="visibility" defaultValue="private">
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select></label>
          {current?.privatePath && <span>This parent keeps all its contents private.</span>}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Create folder"}</Button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {archive.topLevel && <p>Only top-level folders are available right now.</p>}
      {!items.length ? <PaperState message="This folder is empty." /> :
        !results.length ? <NoMatches clear={() => setQuery("")} /> : (
          <div className={list ? "archive-rows" : "file-tabs archive-folders"}>
            {results.map((item, index) => {
              if (!("kind" in item)) return <span className="folder-placeholder" key={index}>{item.name}</span>;
              const label = item.kind === "entry" ? "Entry" : "Folder";
              const content = <>{item.name}<small>{label}{archive.owner && (item.privatePath ? " · Private" : " · Public")}</small></>;
              return item.kind === "folder"
                ? <Link key={item.id} href={`/archives/${item.id}`}>{content}</Link>
                : <span key={item.id}>{content}</span>;
            })}
          </div>
        )}
    </div>
  );
}
