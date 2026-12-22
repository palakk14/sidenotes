"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function ArchivePreview() {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/sample-folders", { signal: controller.signal })
      .then(response => response.json())
      .then(({ folders }) => {
        const all = folders.map((item: {name: string}) => item.name) as string[];
        const preview = all.filter(name => name !== "Professional").slice(0, 3);
        if (all.includes("Professional")) preview.splice(2, 1, "Professional");
        setNames(preview);
      })
      .catch(() => setNames([]));
    return () => controller.abort();
  }, []);

  return (
    <div className="folders" id="portfolio">
      {names.map((name, i) => (
        <details key={i}>
          <summary>{name}</summary>
          <Link href={`/archives/${encodeURIComponent(name.toLowerCase())}`}>Open folder →</Link>
        </details>
      ))}
    </div>
  );
}
