import { BookSheet } from "./book-sheet";
import { BookNav } from "./book-nav";
import type { ReactNode } from "react";
import "./book.css";

export default function BookLayout({ children }: { children: ReactNode }) {
  return (
    <main className="book">
      <BookNav />
      <article><BookSheet>{children}</BookSheet></article>
    </main>
  );
}
