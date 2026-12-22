"use client";

import { useState } from "react";
import { NoMatches, SearchField } from "../controls";
import { FolderCard, PaperState } from "../ui";

export function FolderList({ items }: { items: { name: string; count: number }[] }) {
  const [query, setQuery] = useState("");
  const results = items.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  if (!items.length) return <PaperState message="No folders yet." />;
  return (
    <>
      <div className="paper-tools">
        <SearchField label="Search folders" value={query} onChange={setQuery} />
      </div>
      {results.length ? (
        <div className="file-tabs archive-folders">
          {results.map(({ name, count }) => (
            <FolderCard key={name} title={name} href={`/archives/${name.toLowerCase()}`}
              count={`${count} ${count === 1 ? "entry" : "entries"}`} />
          ))}
        </div>
      ) : <NoMatches clear={() => setQuery("")} />}
    </>
  );
}
