"use client";

import { EditorDialog } from "./entry-editor";
import { EntryPrivacy } from "./entry-privacy";
import { useRef, useState } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FileCard, PaperState } from "./ui";
import { FolderDialog, NoMatches, SearchField } from "./controls";

export function EntryList({ items, owner, blog }: { items: Entry[]; owner: boolean; blog?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [dialog, setDialog] = useState<"new" | "filter" | null>(null);
  function closeMenu() {
    if (!menu.current) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  }
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const folders = [...new Set(items.map(item => item.folder))].sort();
  const term = query.trim().toLowerCase();
  const results = items.filter(item =>
    (!folder || item.folder === folder) &&
    [item.title, item.body, item.folder].some(field => field.toLowerCase().includes(term))
  );


  return (
    <>
      {(items.length > 1 || owner) && (
        <div className="paper-tools">
          <SearchField label="Search entries" value={query} onChange={setQuery} />
          {(owner || folders.length > 1) && (
            <details ref={menu} className="archive-options entry-options"
              onKeyDown={event => { if (event.key === "Escape") closeMenu(); }}
              onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}>
              <summary aria-label={blog ? "Blog options" : "Entry options"}>•••</summary>
              <div onMouseDown={event => event.preventDefault()}>
                {owner && <button type="button" aria-haspopup="dialog" onClick={() => {
                  closeMenu(); setDialog("new");
                }}>{blog ? "New blog post" : "New entry"}</button>}
                <button type="button" aria-haspopup="dialog" onClick={() => {
                  closeMenu(); setDialog("filter");
                }}>Filter</button>
              </div>
            </details>
          )}
        </div>
      )}
      {dialog === "new" && owner && <EditorDialog blog={blog} dismiss={() => setDialog(null)} />}
      {dialog === "filter" && (
        <FolderDialog title="Filter by folder" busy={false} dismiss={() => setDialog(null)}>
          <select className="folder-select" aria-label="Folder" value={folder}
            onChange={event => setFolder(event.target.value)}>
            <option value="">All folders</option>
            {folders.map(name => <option key={name}>{name}</option>)}
          </select>
          <button className="paper-button" type="button" onClick={() => setDialog(null)}>Done</button>
        </FolderDialog>
      )}
      {folder && <button className="active-folder" onClick={() => setFolder("")} aria-label="Clear folder filter">{folder} ×</button>}
      {!items.length ? <PaperState message="No entries yet." /> : results.length ? (
        <ul className="index-list">
          {results.map(entry => <li key={entry.slug}>{owner
            ? <EntryPrivacy entry={entry}><FileCard entry={entry} /></EntryPrivacy>
            : <FileCard entry={entry} />}</li>)}
        </ul>
      ) : <NoMatches clear={() => { setQuery(""); setFolder(""); }} />}
    </>
  );
}
