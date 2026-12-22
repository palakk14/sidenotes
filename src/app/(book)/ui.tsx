import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Entry } from "@/lib/supabase/entries";

export function Button(props: ComponentProps<"button">) {
  return <button type="button" className="paper-button" {...props} />;
}

export function FolderCard({ href, title, count }: { href: string; title: string; count: string }) {
  return <Link href={href}>{title}<small>{count}</small></Link>;
}

export function FileCard({ entry }: { entry: Entry }) {
  return (
    <Link href={`/entries/${entry.slug}`}>
      <small>{entry.date}</small>
      <span>{entry.pinned && <span aria-label="Pinned">★ </span>}{entry.title}<em>{entry.folder}</em></span>
      <span aria-hidden="true">↗</span>
    </Link>
  );
}

export function PaperState({ message, children, error = false }: {
  message: string; children?: ReactNode; error?: boolean;
}) {
  return (
    <div className="paper-state">
      <p role={error ? "alert" : "status"}>{message}</p>
      {children}
    </div>
  );
}

export function PrivateLock() {
  return (
    <svg className="private-lock" role="img" aria-label="Private" width="12" height="13"
      viewBox="0 0 20 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <title>Private</title>
      <path d="M5 9V6a5 5 0 0 1 10 0v3" />
      <rect x="2.5" y="9" width="15" height="11" rx="3" />
      <path d="M10 13.5v2.4" />
    </svg>
  );
}
