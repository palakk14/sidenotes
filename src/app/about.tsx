"use client";

import Image from "next/image";
import { useState } from "react";
import { createPortal } from "react-dom";
import { original, profileLink, types, type Block } from "@/lib/about";
import { FolderDialog } from "./(book)/controls";
import { Library } from "./(book)/media-picker";
import { saveAbout } from "./about-action";
import "./(book)/book.css";

function Profile({ blocks }: { blocks: Block[] }) {
  return <div className="about-copy">
    <small>01 / About Me</small>
    {blocks.map((b, i) => {
      if (b.hidden) return null;
      if (b.type === "Heading") return <h2 key={i}>{b.text}</h2>;
      if (b.type === "Photo") return b.photo && <figure key={i} className="profile-photo">
        <Image unoptimized width={360} height={360} src={`/api/media?id=${b.photo}&thumbnail`} alt={b.text || "Portrait"} />
        {b.text && <figcaption>{b.text}</figcaption>}
      </figure>;
      if (b.type === "Link") return <a key={i} href={profileLink(b.href)}>{b.text}</a>;
      const [first, ...rest] = b.text.split("Side Notes");
      return <p key={i}>
        {["Education", "Interests"].includes(b.type) && <strong>{b.type} · </strong>}
        {first}{rest.map((part, index) => <span key={index}><em>Side Notes</em>{part}</span>)}
      </p>;
    })}
  </div>;
}

export function About({ published, draft, version, owner }: {
  published?: Block[]; draft?: Block[]; version?: number; owner: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  return <section id="about">
    <Profile blocks={published ?? original} />
    {owner && <div className="about-tools">
      <button aria-haspopup="dialog" onClick={() => { setMessage(""); setOpen(true); }}>Edit About Me</button>
      <span role="status">{message}</span>
    </div>}
    {open && createPortal(<ProfileEditor initial={draft ?? published ?? original} version={version ?? 0}
      close={(notice = "") => { setOpen(false); setMessage(notice); }} />, document.body)}
  </section>;
}

function ProfileEditor({ initial, version, close }: { initial: Block[]; version: number; close: (message?: string) => void }) {
  const [blocks, setBlocks] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [picker, setPicker] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function change(index: number, values: Partial<Block>) {
    setBlocks(blocks.map((block, i) => i === index ? { ...block, ...values } : block));
  }
  function move(index: number, step: number) {
    const copy = blocks.slice();
    copy.splice(index + step, 0, ...copy.splice(index, 1));
    setBlocks(copy);
  }
  async function save(publish: boolean) {
    setBusy(true); setError("");
    try {
      const failure = await saveAbout(blocks, version, publish);
      if (failure) setError(failure);
      else close(publish ? "Profile published" : "Private draft saved");
    } catch { setError("Couldn’t confirm the save. Try again."); }
    finally { setBusy(false); }
  }
  return <FolderDialog title={preview ? "Preview" : "Edit About Me"} busy={busy} dismiss={() => close()}>
    <div className="profile-editor">
      {preview ? <div className="chapters profile-preview"><Profile blocks={blocks} /></div> :
        <div className="profile-blocks">
          {blocks.map((b, i) => <div key={i} className="profile-block" data-hidden={b.hidden}>
            <div><strong>{b.type}</strong>
              <button disabled={!i} aria-label={`Move ${b.type} up`} onClick={() => move(i,-1)}>↑</button>
              <button disabled={i === blocks.length-1} aria-label={`Move ${b.type} down`} onClick={() => move(i,1)}>↓</button>
              <button onClick={() => change(i,{ hidden: !b.hidden })}>{b.hidden ? "Show" : "Hide"}</button>
              <button aria-label={`Remove ${b.type}`} onClick={() => setBlocks(blocks.filter((_, n) => n !== i))}>×</button>
            </div>
            {b.type === "Photo" && <>
              {b.photo && <Image width={80} height={80} unoptimized src={`/api/media?id=${b.photo}&thumbnail`} alt="Selected portrait" />}
              <button onClick={() => setPicker(i)}>{b.photo ? "Change photo" : "Choose photo"}</button>
              <p>Only public Gallery photos can be published here.</p>
            </>}
            <textarea aria-label={b.type + " text"} placeholder={b.type === "Photo" ? "Optional caption" : b.type === "Link" ? "Link label" : "Write here…"}
              rows={["Heading","Link","Photo"].includes(b.type) ? 1 : 3} value={b.text} maxLength={1500}
              onChange={e => change(i,{ text:e.target.value })} />
            {b.type === "Link" && <input aria-label="Link address" placeholder="https://…" value={b.href ?? ""}
              onChange={e => change(i,{ href:e.target.value })} />}
          </div>)}
        </div>}
      {!preview && <select aria-label="Add block" value="" disabled={blocks.length >= 30} onChange={e =>
        setBlocks([...blocks,{ type:e.target.value as Block["type"], text:"", hidden:false }])}>
        <option value="" disabled>Add a block…</option>
        {types.map(type => <option key={type}>{type}</option>)}
      </select>}
      {error && <p role="alert">{error}</p>}
      <div className="profile-actions">
        <button disabled={busy} onClick={() => setPreview(!preview)}>{preview ? "Back to edit" : "Preview"}</button>
        <button disabled={busy} onClick={() => save(false)}>Save draft</button>
        <button disabled={busy} className="paper-button" onClick={() => save(true)}>Publish</button>
      </div>
    </div>
    {picker !== undefined && <Library ids={[]} singlePhoto dismiss={() => setPicker(undefined)}
      apply={ids => { if (ids.length) change(picker,{ photo:ids[0] }); setPicker(undefined); }} />}
  </FolderDialog>;
}
