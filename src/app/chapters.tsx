import { ScrollReveal } from "./scroll-reveal";
import { Polaroid } from "./polaroid";
import "./chapters.css";

const entries = [
  {
    date: "22 Dec", title: "A home for the little things", folder: "Professional", blog: true,
    body: "I started Side Notes with a pink grid and a stack of imaginary Polaroids. The hardest part so far? Getting the paper to look like someone actually tore it by hand.",
  },
  {
    date: "18 Dec", title: "The lamp stays on", folder: "Everyday", blog: false,
    body: "I moved the little orange lamp next to my books. Now the whole corner looks like the last five minutes of a sunset.",
  },
  {
    date: "14 Dec", title: "In defence of messy notebooks", folder: "Writing", blog: true,
    body: "I found a grocery list in the middle of an old journal. I barely remember the week I wrote about, but I remember exactly which shop sold those peaches.",
  },
  {
    date: "09 Dec", title: "One more song", folder: "Everyday", blog: false,
    body: "I let the record play to the very end today. The kitchen was clean three songs ago.",
  },
];

function Notes({ items }: { items: typeof entries }) {
  return items.map(entry => (
    <details className="note" key={entry.title}>
      <summary><small>{entry.date}</small>{entry.title}</summary>
      <p>{entry.body}</p>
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
          <Notes items={entries} />
          <a href="#archives">Browse the archives ↓</a>
        </div>
      </section>
      <section id="archives">
        <small>03 / By folder</small>
        <h2>My Archives</h2>
        <div className="folders">
          {["Everyday", "Writing", "Professional"].map(folder => (
            <details key={folder} id={folder === "Professional" ? "portfolio" : undefined}>
              <summary>{folder}</summary>
              <Notes items={entries.filter(entry => entry.folder === folder)} />
            </details>
          ))}
        </div>
      </section>
      <section id="blogs">
        <small>04 / Longer reads</small>
        <h2>Blogs</h2>
        <Notes items={entries.filter(entry => entry.blog)} />
      </section>
      <section id="gallery">
        <small>05 / Camera roll</small>
        <h2>Gallery</h2>
        <div className="album">
          <div><Polaroid name="lamp" description="Warm lamp beside a stack of books" /></div>
          <div><Polaroid name="diary" description="A handwritten journal and pink pen" /></div>
          <div><Polaroid name="desk" description="Late night coding with a mug of tea" /></div>
        </div>
      </section>
      <footer>
        <strong>Palak’s Productions ♡</strong>
        <a href="https://github.com/palakk14">GitHub</a>
        <span>Owner login (coming soon)</span>
        <a href="#home">Back to top ↑</a>
      </footer>
    </ScrollReveal>
  );
}
