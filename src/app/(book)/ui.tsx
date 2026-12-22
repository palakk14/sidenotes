import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { entries } from "../content";

export function Button(props: ComponentProps<"button">) {
  return <button type="button" className="paper-button" {...props} />;
}

export function FolderCard({ href, title, count }: { href: string; title: string; count: string }) {
  return <Link href={href}>{title}<small>{count}</small></Link>;
}

export function FileCard({ entry }: { entry: typeof entries[number] }) {
  return (
    <Link href={`/entries/${entry.slug}`}>
      <small>{entry.date}</small>
      <span>{entry.title}<em>{entry.folder}</em></span>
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
