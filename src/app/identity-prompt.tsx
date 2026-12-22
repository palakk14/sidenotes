"use client";

import { useEffect, useRef, useState } from "react";
import "./identity.css";

const visitorKey = "sidenotes:visitor";

export function IdentityPrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const destination = useRef("#about");
  const allowed = useRef(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const modal = dialog.current!;
    try {
      if (sessionStorage.getItem(visitorKey) === "yes") return;
    } catch { /* Private browsing may disable storage. */ }

    function ask(target = "#about") {
      if (allowed.current || modal.open) return;
      destination.current = target;
      window.scrollTo({ top: 0, behavior: "instant" });
      modal.showModal();
    }

    function onScroll() {
      if (window.scrollY > 0) ask(location.hash && location.hash !== "#home" ? location.hash : "#about");
    }

    function onClick(event: MouseEvent) {
      if (allowed.current || modal.open || !(event.target instanceof Element)) return;
      const href = event.target.closest("a")?.getAttribute("href");
      if (href?.startsWith("#") && href !== "#home" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        ask(href);
      }
    }

    function onFocus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.closest(".chapters")) {
        const section = event.target.closest("section");
        ask(section ? "#" + section.id : "#about");
      }
    }

    window.addEventListener("scroll", onScroll);
    document.addEventListener("click", onClick, true);
    document.addEventListener("focusin", onFocus);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocus);
      modal.close();
    };
  }, []);

  function proceed() {
    allowed.current = true;
    dialog.current?.close();
    const section = document.getElementById(destination.current.slice(1));
    if (section) {
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      if (location.hash !== destination.current) location.hash = destination.current;
      else section.scrollIntoView();
    }
  }

  function visit() {
    try { sessionStorage.setItem(visitorKey, "yes"); } catch { /* Continue for this page. */ }
    proceed();
  }

  async function checkOwner() {
    setMessage("Checking your session…");
    try {
      const response = await fetch("/api/auth/owner", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { isOwner } = await response.json();
      if (allowed.current) return;
      if (isOwner === true) proceed();
      else setMessage("No owner session found. Sign-in isn’t available yet. You can continue as a visitor.");
    } catch {
      setMessage("Couldn’t check your session. Try again or continue as a visitor.");
    }
  }

  return (
    <dialog ref={dialog} className="identity" aria-labelledby="identity-title"
      aria-describedby="identity-hint" onCancel={event => event.preventDefault()}>
      <div className="identity-bar">
        <svg width="20" height="22" viewBox="0 0 20 22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M3 2H12L17 7V20H3ZM12 2V7H17M6 10H14M6 13H14M6 16H11" />
        </svg>
        Side Notes.exe
      </div>
      <div className="identity-body">
        <h2 id="identity-title">Are you Palak?</h2>
        <p id="identity-hint" aria-live="polite">{message || "Because this decides if you get the behind-the-scenes version of Side Notes."}</p>
        <div className="identity-choices">
          <button type="button" onClick={checkOwner}>Yep, it’s me</button>
          <button type="button" onClick={visit}>Just a visitor</button>
        </div>
      </div>
    </dialog>
  );
}
