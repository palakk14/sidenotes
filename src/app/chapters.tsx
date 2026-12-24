import { About } from "./about";
import { createClient } from "@/lib/supabase/server";
import { IdentityPrompt } from "./identity-prompt";
import Link from "next/link";
import { ArchivePreview } from "./archive-preview";
import { readEntries, type Entry } from "@/lib/supabase/entries";
import { photos } from "./content";
import { ScrollReveal } from "./scroll-reveal";
import { Polaroid } from "./polaroid";
import "./chapters.css";

function Notes({ items }: { items: Entry[] }) {
  return items.map(entry => (
    <details className="note" key={entry.slug}>
      <summary><small>{entry.pinned && <span aria-label="Pinned">★ </span>}{entry.date}</small>{entry.title}</summary>
      <small>{entry.folder} · {entry.blog ? "Blog" : "Diary"}</small>
      <p>{entry.body.length > 180 ? entry.body.slice(0, 180).trimEnd() + "…" : entry.body}</p>
      <Link href={`/entries/${entry.slug}`}>Open entry →</Link>
    </details>
  ));
}

export async function Chapters() {
  const db = await createClient(true);
  const [{ entries, owner }, { data: profile }] = await Promise.all([
    readEntries(true), db.rpc("read_about", {}, { get: true }),
  ]);
  return (
    <ScrollReveal>
      <About published={profile?.published} draft={owner ? profile?.draft : undefined}
        version={owner ? profile?.version : undefined} owner={owner} />
      <section id="diary">
        <div id="recent-entries">
          <small>02 / Diary</small>
          <h2>Recent Entries</h2>
          <Notes items={entries.slice(0, 4)} />
          <Link href="/entries">View all entries →</Link>
        </div>
      </section>
      <section id="archives">
        <small>03 / By folder</small>
        <h2>My Archives</h2>
        <ArchivePreview />
        <Link href="/archives">Browse archives →</Link>
      </section>
      <section id="blogs">
        <small>04 / Longer reads</small>
        <h2>Blogs</h2>
        <Notes items={entries.filter(entry => entry.blog).slice(0, 2)} />
        <Link href="/blogs">View all blogs →</Link>
      </section>
      <section id="gallery">
        <small>05 / Camera roll</small>
        <h2>Gallery</h2>
        <div className="album">
          {photos.map(photo => <div key={photo.name}><Polaroid {...photo} /></div>)}
        </div>
        <Link href="/gallery">Open gallery →</Link>
      </section>
      <footer>
        <strong>Palak’s Productions ♡</strong>
        <a href="https://github.com/palakk14">GitHub</a>
        <Link href="/workspace">Workspace preview</Link>
        <IdentityPrompt />
        <a href="#home">Back to top ↑</a>
      </footer>
    </ScrollReveal>
  );
}
