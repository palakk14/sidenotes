"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, PaperState } from "./ui";

export function SearchField({ label, value, onChange }: {
  label: string; value: string; onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  function close() {
    onChange("");
    setOpen(false);
    toggle.current?.focus();
  }

  return (
    <div className="search-box" data-open={open}
      onBlur={event => {
        if (!value && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <button ref={toggle} type="button" aria-label={open ? "Close search" : label}
        title={open ? "Close search" : label} aria-controls={id} aria-expanded={open}
        onClick={() => {
          if (open) return close();
          setOpen(true);
          input.current?.focus();
        }}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M16.8 10.1C16.8 14.1 14 17 10 17S3 14.4 3 10.2 6.2 3 10.2 3s6.6 3.1 6.6 7.1Z" />
          <path d="M15 15l6 6" />
        </svg>
      </button>
      <input ref={input} id={id} type="search" className="paper-search"
        aria-label={label} placeholder={label} tabIndex={open ? 0 : -1} aria-hidden={!open}
        value={value} onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          }
        }} />
    </div>
  );
}

export function Modal({ trigger, title, children }: {
  trigger: ReactNode; title: string; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return (
    <>
      <Button aria-label={title} title={title} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{trigger}</Button>
      <dialog ref={dialog} className="paper-modal" aria-labelledby={heading}
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}>
        <div>
          <button type="button" className="modal-close" aria-label="Close filter" onClick={() => dialog.current?.close()}>×</button>
          <h2 id={heading}>{title}</h2>
          {children}
          <Button onClick={() => dialog.current?.close()}>Done</Button>
        </div>
      </dialog>
    </>
  );
}

export function NoMatches({ clear }: { clear: () => void }) {
  return <PaperState message="No matches found."><Button onClick={clear}>Clear filters</Button></PaperState>;
}

export function FolderDialog({ title, children, busy, dismiss }: {
  title: string; children: ReactNode; busy: boolean; dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>("input:not([type=hidden]), select, .folder-cancel")?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="paper-modal folder-dialog" aria-label={title}
      onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}
      onClick={event => { if (!busy && event.target === event.currentTarget) dismiss(); }}>
      <div>
        <h2>{title}</h2>
        <button className="modal-close" aria-label="Close" disabled={busy} onClick={dismiss}>×</button>
        {children}
      </div>
    </dialog>
  );
}
