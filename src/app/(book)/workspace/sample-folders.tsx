"use client";

import { useEffect, useState } from "react";
import { Button, PaperState } from "../ui";

export function SampleFolders() {
  const [attempt, setAttempt] = useState(0);
  const [folders, setFolders] = useState<string[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/sample-folders", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        setFolders(data.folders.map((item: { name: string }) => item.name));
      } catch {
        if (!controller.signal.aborted) setFolders(null);
      }
    }
    load();
    return () => controller.abort();
  }, [attempt]);

  return (
    <section className="live-folders">
      <h2>Public folders</h2>
      <small>Supabase · Top level</small>
      {folders === undefined ? <PaperState message="Loading folders…" /> :
        folders === null ? (
          <PaperState error message="Couldn’t load public folders.">
            <Button onClick={() => { setFolders(undefined); setAttempt(n => n + 1); }}>Try again</Button>
          </PaperState>
        ) : folders.length ? (
          <ul>{folders.map((name, i) => <li key={i}>{name}</li>)}</ul>
        ) : <PaperState message="No public folders yet." />}
    </section>
  );
}
