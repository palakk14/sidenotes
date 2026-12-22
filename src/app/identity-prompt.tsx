"use client";

import { useEffect, useRef, useState } from "react";
import { signInOwner, signOutOwner } from "./auth-actions";
import "./identity.css";

const visitorKey = "sidenotes:visitor";

export function IdentityPrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const destination = useRef("#about");
  const allowed = useRef(false);
  const [owner, setOwner] = useState(false);
  const [login, setLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const modal = dialog.current!;
    const controller = new AbortController();
    const status = fetch("/api/auth/owner", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => data?.isOwner === true)
      .catch(() => false);
    let checking = true;
    let pending = false;
    status.then(verified => {
      if (controller.signal.aborted) return;
      checking = false;
      if (verified) {
        allowed.current = true;
        setOwner(true);
        if (pending) document.getElementById(destination.current.slice(1))?.scrollIntoView();
      } else if (pending) modal.showModal();
    });
    try {
      if (sessionStorage.getItem(visitorKey) === "yes") allowed.current = true;
    } catch { /* Private browsing may disable storage. */ }

    function ask(target = "#about") {
      if (allowed.current || modal.open || pending) return;
      destination.current = target;
      window.scrollTo({ top: 0, behavior: "instant" });
      if (checking) pending = true;
      else modal.showModal();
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
      controller.abort();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocus);
      modal.close();
    };
  }, []);

  function proceed() {
    allowed.current = true;
    dialog.current?.close();
    setLogin(false);
    setMessage("");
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

  function openLogin() {
    setMessage("");
    setLogin(true);
    if (!dialog.current?.open) {
      destination.current = "";
      dialog.current?.showModal();
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = form.elements.namedItem("password") as HTMLInputElement;
    password.value = "";
    setBusy(true);
    setMessage("");
    try {
      const failure = await signInOwner(fields);
      if (failure) {
        setMessage(failure);
        password.focus();
        return;
      }
      try { sessionStorage.removeItem(visitorKey); } catch { /* Storage may be disabled. */ }
      setOwner(true);
      proceed();
    } catch {
      setMessage("Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      if (await signOutOwner()) {
        try { sessionStorage.setItem(visitorKey, "yes"); } catch { /* Storage may be disabled. */ }
        window.location.replace("/");
        return;
      }
    } catch { /* Keep the current state until logout succeeds. */ }
    setMessage("Couldn’t sign out. Please try again.");
    setBusy(false);
  }

  return (
    <>
    <button type="button" className="owner-link" disabled={busy} onClick={owner ? logout : openLogin}>
      {owner ? "Log out" : "Owner login"}
    </button>
    {owner && message && <span role="alert">{message}</span>}
    <dialog ref={dialog} className="identity" aria-labelledby="identity-title"
      aria-describedby="identity-hint" onCancel={event => event.preventDefault()}>
      <div className="identity-bar">
        <svg width="20" height="22" viewBox="0 0 20 22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M3 2H12L17 7V20H3ZM12 2V7H17M6 10H14M6 13H14M6 16H11" />
        </svg>
        Side Notes.exe
      </div>
      <div className="identity-body">
        <h2 id="identity-title">{login ? "Welcome back" : "Are you Palak?"}</h2>
        <p id="identity-hint">{login ? "Sign in to Side Notes" : "Because this decides if you get the behind-the-scenes version of Side Notes."}</p>
        {login ? (
          <form onSubmit={submit}>
            <label>Password<input autoFocus name="password" type="password" autoComplete="current-password" required /></label>
            {message && <div role="alert">{message}</div>}
            <div className="identity-choices">
              <button disabled={busy} type="submit">{busy ? "Signing in…" : "Sign in"}</button>
              <button disabled={busy} type="button" onClick={visit}>Just a visitor</button>
            </div>
          </form>
        ) : (
          <div className="identity-choices">
            <button type="button" onClick={openLogin}>Yep, it’s me</button>
            <button type="button" onClick={visit}>Just a visitor</button>
          </div>
        )}
      </div>
    </dialog>
    </>
  );
}
