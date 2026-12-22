import { IdentityPrompt } from "./identity-prompt";
import Link from "next/link";
import { entries, folders, photos } from "./content";
import { ScrollReveal } from "./scroll-reveal";
import { Polaroid } from "./polaroid";
import "./chapters.css";

function Notes({ items }: { items: typeof entries }) {
  return items.map(entry => (
    <details className="note" key={entry.slug}>
      <summary><small>{entry.date}</small>{entry.title}</summary>
      <p>{entry.body}</p>
      <Link href={`/entries/${entry.slug}`}>Open entry →</Link>
    </details>
  ));
}

export function Chapters() {
  return (
    <ScrollReveal>
      <section id="about">
        <div className="about-copy">
          <small>01 / About Me</small>
          <h2>Hi, I’m Palak.</h2>
          <p>Welcome to Side Notes, my little corner for photographs, half-filled notebooks and songs I keep playing on repeat.</p>
          <p>Right now I’m building <em>Side Notes</em>, collecting old movie tickets and watching ’90s rom-coms.</p>
          <a href="#recent-entries">Read my latest entries ↓</a>
        </div>
      </section>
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
        <div className="folders">
          {folders.slice(0, 3).map(folder => (
            <details key={folder} id={folder === "Professional" ? "portfolio" : undefined}>
              <summary>{folder}</summary>
              <Link href={`/archives/${folder.toLowerCase()}`}>Open folder →</Link>
              <Notes items={entries.filter(entry => entry.folder === folder)} />
            </details>
          ))}
        </div>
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
