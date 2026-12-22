"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../ui";
import { FolderBrowser } from "./folder-browser";
import { SampleFolders } from "./sample-folders";

type Destination = { id: string; path: string; privatePath: boolean };

export function WorkspaceFolders() {
  const [folders, setFolders] = useState<Destination[]>([]);
  const [parentId, setParentId] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/folders", { signal: controller.signal, cache: "no-store" });
        if (response.status === 401) {
          setFolders([]);
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        setFolders(data.folders);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    load();
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    function sync() {
      const hash = window.location.hash;
      setParentId(/^#folder=[a-f0-9-]{36}$/i.test(hash) ? hash.slice(8) : "");
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function openFolder(id: string) {
    const next = id === folders[0]?.id ? "" : id;
    setParentId(next);
    setMessage("");
    window.location.hash = next ? "folder=" + next : "archive-root";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get("name");
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/folders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, parentId: parentId || null, visibility }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error);
        if (response.status === 401) setFolders([]);
        return;
      }
      form.reset();
      setVisibility("private");
      setMessage("Created " + data.path);
      setRevision(n => n + 1);
    } catch {
      setMessage("Couldn’t confirm the save. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {folders.length > 0 && (
      <>
      <FolderBrowser key={parentId + ":" + revision} id={parentId || folders[0].id} open={openFolder} />
      <section className="live-folders">
        <h2>New folder</h2>
        <form className="folder-form" onSubmit={submit}>
          <label>Folder name<input required name="name" maxLength={120} placeholder="Summer memories" /></label>
          <label>Save inside
            <select value={parentId} onChange={e => openFolder(e.target.value)}>
              {folders.map((folder, index) => (
                <option key={folder.id} value={index === 0 ? "" : folder.id}>{folder.path}</option>
              ))}
            </select>
          </label>
          <label>Visibility
            <select value={visibility} onChange={e => setVisibility(e.target.value)}>
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </label>
          {visibility === "public" && folders.find(f => f.id === parentId)?.privatePath &&
            <span>A private parent keeps this folder hidden from visitors.</span>}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Create folder"}</Button>
        </form>
      </section>
      </>
    )}
    {message && <p role="status">{message}</p>}
    {failed && <Button onClick={() => { setFailed(false); setRevision(n => n + 1); }}>Retry loading folders</Button>}
    <SampleFolders key={revision} />
  </>;
}
