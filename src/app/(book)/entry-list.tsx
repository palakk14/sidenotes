"use client";

import { matches, useSorting } from "./sorting";
import { EditorDialog } from "./entry-editor";
import { EntryPrivacy } from "./entry-privacy";
import { SectionOptions } from "./section-options";
import { useState } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FileCard, PaperState } from "./ui";
import { FolderDialog, NoMatches, SearchField } from "./controls";

export function EntryList({ items, owner, blog }: { items: Entry[]; owner: boolean; blog?: boolean }) {
  const [dialog, setDialog] = useState<"new" | "filter" | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [pinned, setPinned] = useState(false);
  const [folder, setFolder] = useState("");
  const folders = [...new Set(items.map(item => item.folder))].sort();
  const sorting = useSorting(blog ? "blogs" : "entries");
  const term = query.trim().toLowerCase();
  const results = items.filter(item =>
    (!pinned || item.pinned) && (!kind || (kind === "Blog") === item.blog) &&
    (!folder || item.folder === folder) &&
    matches(item, term)
  ).sort(sorting.compare);


  return (
    <>
      {(items.length > 1 || owner) && (
        <div className="paper-tools">
          <SearchField label="Search entries" value={query} onChange={setQuery} />
          {(owner || items.length > 1) && (
            <SectionOptions sort={sorting.show} owner={owner} section={blog ? "blogs" : "entries"}
              create={() => setDialog("new")} filter={() => setDialog("filter")} />
          )}
        </div>
      )}
      {sorting.dialog}
      {dialog === "new" && owner && <EditorDialog blog={blog} dismiss={() => setDialog(null)} />}
      {dialog === "filter" && (
        <FolderDialog title="Filter entries" busy={false} dismiss={() => setDialog(null)}>
          <select className="folder-select" aria-label="Folder" value={folder}
            onChange={event => setFolder(event.target.value)}>
            <option value="">All folders</option>
            {folders.map(name => <option key={name}>{name}</option>)}
          </select>
          {!blog && <select className="folder-select" aria-label="Entry type" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">All types</option><option>Diary</option><option>Blog</option>
          </select>}
          <label><input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} /> Pinned only</label>
          <button className="paper-button" type="button" onClick={() => setDialog(null)}>Done</button>
        </FolderDialog>
      )}
      {folder && <button className="active-folder" onClick={() => setFolder("")} aria-label="Clear folder filter">{folder} ×</button>}
      {kind && <button className="active-folder" onClick={() => setKind("")}>{kind} ×</button>}
      {pinned && <button className="active-folder" onClick={() => setPinned(false)}>★ Pinned ×</button>}
      {!items.length ? <PaperState message="No entries yet." /> : results.length ? (
        <ul className={blog ? "index-list blog-index" : "index-list"}>
          {results.map(entry => <li key={entry.slug}>{owner
            ? <EntryPrivacy entry={entry}><FileCard entry={entry} blog={blog} /></EntryPrivacy>
            : <FileCard entry={entry} blog={blog} />}</li>)}
        </ul>
      ) : <NoMatches clear={() => { setQuery(""); setFolder(""); setKind(""); setPinned(false); }} />}
    </>
  );
}
