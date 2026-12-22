"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

export function PhotoViewer({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    function close() {
      router.replace("/gallery");
    }

    function onClick(event: MouseEvent) {
      // Leave keyboard-activated links and clicks on the print itself alone.
      if (!event.detail || frame.current?.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }

    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [router]);

  return <div ref={frame} className="print">{children}</div>;
}
