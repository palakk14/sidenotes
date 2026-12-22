"use client";

import { EntryPrivacy } from "./entry-privacy";
import { useState } from "react";
import type { Entry } from "@/lib/supabase/entries";
import { FileCard, PaperState } from "./ui";
import { Modal, NoMatches, SearchField } from "./controls";

export function EntryList({ items, owner }: { items: Entry[]; owner: boolean }) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const folders = [...new Set(items.map(item => item.folder))].sort();
  const term = query.trim().toLowerCase();
  const results = items.filter(item =>
    (!folder || item.folder === folder) &&
    [item.title, item.body, item.folder].some(field => field.toLowerCase().includes(term))
  );

  if (!items.length) return <PaperState message="No entries yet." />;
  return (
    <>
      {items.length > 1 && (
        <div className="paper-tools">
          <SearchField label="Search entries" value={query} onChange={setQuery} />
          {folders.length > 1 && (
            <Modal title="Filter by folder" trigger={
              <>
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
                  <circle cx="9" cy="7" r="2.7" />
                  <circle cx="15" cy="17" r="2.7" />
                </svg>
                {folder && <span>{folder}</span>}
              </>
            }>
              <select className="folder-select" aria-label="Folder" value={folder}
                onChange={event => setFolder(event.target.value)}>
                <option value="">All folders</option>
                {folders.map(name => <option key={name}>{name}</option>)}
              </select>
            </Modal>
          )}
        </div>
      )}
      {results.length ? (
        <ul className="index-list">
          {results.map(entry => <li key={entry.slug}>{owner
            ? <EntryPrivacy entry={entry}><FileCard entry={entry} /></EntryPrivacy>
            : <FileCard entry={entry} />}</li>)}
        </ul>
      ) : <NoMatches clear={() => { setQuery(""); setFolder(""); }} />}
    </>
  );
}
