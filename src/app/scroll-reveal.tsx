"use client";

import { useEffect, useRef, type ReactNode } from "react";

const targets = [
  "section > small", "h2:not(#identity-title)", ".about-copy > :not(h2)",
  "#recent-entries > :not(h2)", "#blogs > details",
  ".folders > details", ".album > div", "footer",
].join(", ");

export function ScrollReveal({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current || !("IntersectionObserver" in window)) return;
    const reveal = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute("data-revealed", "");
        reveal.unobserve(target);
      }
    });

    root.current.querySelectorAll(targets).forEach(item => reveal.observe(item));
    return () => reveal.disconnect();
  }, []);

  return <div ref={root} className="chapters">{children}</div>;
}
