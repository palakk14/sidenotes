"use client";

import { useState, useSyncExternalStore } from "react";
import type { SearchFields } from "@/lib/supabase/search";
import { FolderDialog } from "./controls";

const choices = {
  az: "Name (A–Z)",
  za: "Name (Z–A)",
  createdDesc: "Created (newest first)",
  createdAsc: "Created (oldest first)",
  modifiedDesc: "Modified (newest first)",
  modifiedAsc: "Modified (oldest first)",
};
type Sort = keyof typeof choices | "feed";
type Result = SearchFields & { name?: string; title?: string; id?: string; body?: string; folder?: string };
const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function matches(item: Result, term: string) {
  return !term || [item.name, item.title, item.folder, item.body, ...(item.tags ?? [])]
    .some(value => value?.toLowerCase().includes(term));
}

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function useSorting(section: "archives" | "entries" | "blogs") {
  const key = "sidenotes.sort." + section;
  const initial = section === "archives" ? "az" : "feed";
  const saved = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  }, () => null);
  const [temporary, setTemporary] = useState<Sort>();
  const sort = temporary ?? (saved && Object.hasOwn(choices, saved) ? saved as Sort : initial);
  const [open, setOpen] = useState(false);
  function compare(a: Result, b: Result) {
    if (sort === "feed") return 0;
    const field = sort.startsWith("created") ? "created_at" : "modified_at";
    if (sort !== "az" && sort !== "za") {
      const difference = (Date.parse(a[field] ?? "") || 0) - (Date.parse(b[field] ?? "") || 0);
      if (difference) return sort.endsWith("Asc") ? difference : -difference;
    }
    const order = names.compare(a.name ?? a.title ?? "", b.name ?? b.title ?? "");
    return (sort === "za" ? -order : order) || (a.id ?? "").localeCompare(b.id ?? "");
  }
  return {
    compare,
    show: () => setOpen(true),
    dialog: open && (
      <FolderDialog title="Sort by" busy={false} dismiss={() => setOpen(false)}>
        <form className="sort-form" onSubmit={event => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("order") as Sort;
          try { localStorage.setItem(key, value); } catch { setTemporary(value); }
          setOpen(false);
        }}>
          <select aria-label="Sort order" className="folder-select" name="order" defaultValue={sort}>
            {section !== "archives" && <option value="feed">Pinned first, then newest</option>}
            {Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="submit" className="paper-button">Done</button>
        </form>
      </FolderDialog>
    ),
  };
}
