"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, PaperState, PrivateLock } from "../ui";

type Item = { id: string; name: string };
type Contents = {
  path: Item[];
  privatePath: boolean;
  children: (Item & { kind: "folder" | "entry"; visibility: "public" | "private" })[];
};

export function FolderBrowser({ id, open }: { id: string; open: (id: string) => void }) {
  const [contents, setContents] = useState<Contents>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/nodes/${id}/children`, {
          cache: "no-store", signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) setError(data.error);
        else setContents(data);
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t load this folder.");
      }
    }
    load();
    return () => controller.abort();
  }, [id, retry]);

  if (error) return <PaperState error message={error}>
    <Button onClick={() => { setError(""); setRetry(n => n + 1); }}>Retry</Button>
    <Button onClick={() => open("")}>Return to root</Button>
  </PaperState>;
  if (!contents) return <PaperState message="Opening folder…" />;

  const { path, children, privatePath } = contents;
  return (
    <section className="live-folders tree-panel" aria-label="Owner archive">
      <small>Owner · Live archive</small>
      <div className="crumbs" role="navigation" aria-label="Folder path">
        {path.map((item, i) => i === path.length - 1
          ? <strong key={item.id} aria-current="page">{item.name}</strong>
          : <button key={item.id} onClick={() => open(item.id)}>{item.name}</button>
        )}
      </div>
      {path.length > 1 && <button className="up-folder" onClick={() => open(path[path.length - 2].id)}>↑ Up one level</button>}
      {children.length === 0 ? <PaperState message="This folder is empty." /> : (
        <ul>
          {children.map(child => (
            <li key={child.id}>
              {(privatePath || child.visibility === "private") && <PrivateLock />}
              {child.kind === "folder" ? (
                <button onClick={() => open(child.id)}>
                  <span>{child.name}</span>
                  <small>↗</small>
                </button>
              ) : <Link href={`/entries/open/${child.id}`} prefetch={false}>{child.name} · Entry ↗</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
