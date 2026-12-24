"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

export function SectionOptions({ section, owner, create, filter, sort, view, curate, newAlbum, editAlbum }: {
  section: "entries" | "blogs" | "gallery";
  owner: boolean;
  curate?: () => void;
  newAlbum?: () => void;
  editAlbum?: () => void;
  create?: () => void;
  view?: { list: boolean; toggle: () => void };
  sort?: () => void;
  filter?: () => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  function closeMenu() {
    if (!menu.current) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  }
  return (
    <details ref={menu} className="archive-options entry-options"
      onKeyDown={event => { if (event.key === "Escape") closeMenu(); }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
      <summary aria-label={{ entries: "Entry options", blogs: "Blog options", gallery: "Gallery options" }[section]}>•••</summary>
      <div onMouseDown={event => event.preventDefault()}>
        {owner && create && <button type="button" aria-haspopup="dialog" onClick={() => {
          closeMenu(); create();
        }}>{section === "gallery" ? "Upload media" : section === "blogs" ? "New blog post" : "New entry"}</button>}
        {curate && <button type="button" aria-haspopup="dialog" onClick={() => { closeMenu(); curate(); }}>Choose photos</button>}
        {newAlbum && <button type="button" aria-haspopup="dialog" onClick={() => { closeMenu(); newAlbum(); }}>New album</button>}
        {editAlbum && <button type="button" aria-haspopup="dialog" onClick={() => { closeMenu(); editAlbum(); }}>Edit album</button>}
        {view && <button type="button" onClick={() => {
          closeMenu(); view.toggle();
        }}>{view.list ? "Grid" : "List"} view</button>}
        {filter && <button type="button" aria-haspopup="dialog" onClick={() => {
          closeMenu(); filter();
        }}>Filter</button>}
        {sort && <button type="button" aria-haspopup="dialog" onClick={() => {
          closeMenu(); sort();
        }}>Sort by</button>}
        {owner && <button type="button" onClick={() => {
          closeMenu(); router.push(`/archives/trash?from=${section}`);
        }}>Trash</button>}
      </div>
    </details>
  );
}
