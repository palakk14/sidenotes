"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function BookSheet({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="book-sheet" role="region" aria-label="Page content" tabIndex={0}>
      {children}
    </div>
  );
}
