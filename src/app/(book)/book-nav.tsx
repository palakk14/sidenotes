"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { Heart } from "../polaroid";

const sections = ["entries", "archives", "blogs", "gallery"];

export function BookNav() {
  const active = useSelectedLayoutSegment();
  return (
    <header className="book-header">
      <Link className="book-signature" href="/" aria-label="Side Notes home">
        <Heart variant="home" />
        <span>Side Notes</span>
        <Heart variant="home" />
      </Link>
      <nav aria-label="Browse Side Notes">
        {sections.map(section => (
          <Link key={section} href={`/${section}`} aria-current={active === section ? "location" : undefined}>
            {section}
          </Link>
        ))}
      </nav>
    </header>
  );
}
