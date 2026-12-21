import RecordPlayer from "./record";

const sections = ["About", "Recent Entries", "Archives", "Blogs", "Gallery"];
const anchor = (name: string) => name.toLowerCase().replaceAll(" ", "-");

function Polaroid({ name, description }: { name: string; description: string }) {
  return (
    <figure className={`polaroid ${name}`} aria-label={description}>
      <div className="photo" />
      <span aria-hidden="true">♡</span>
    </figure>
  );
}

export default function Home() {
  return (
    <main>
      <section id="home" aria-label="Side Notes cover">
        <nav aria-label="Main">
          <a href="#home">Home</a>
          {sections.map(name => <a key={name} href={`#${anchor(name)}`}>{name}</a>)}
          <span aria-hidden="true">♡</span>
        </nav>
        <div className="scene">
          <div className="scrap" aria-hidden="true" />
          <Polaroid name="lamp" description="Books and a glowing mushroom lamp" />
          <Polaroid name="desk" description="A laptop beside a heart-patterned mug" />
          <Polaroid name="diary" description="An open journal with a pink pen" />
          <div className="credit">Palak’s Productions<br /><span>Presents</span></div>
          <div className="subtitle">A personal website</div>
          <h1>Side Notes</h1>
          <svg className="doodles" viewBox="0 0 835 472" aria-hidden="true">
            <path d="M229 122l35-12-28 29 10-35 14 30z M550 122q0 12-10 12 10 0 10 13 0-13 11-13-11 0-11-12 M602 183q0 19-15 19 15 0 15 19 0-19 15-19-15 0-15-19" />
            <path d="M415 347C362 316 389 368 414 347C457 316 459 373 415 347M414 347Q390 354 375 370l6 1 1 7 33-31 26 31 1-7 5 1Q429 351 415 347" fill="#ffdfeb" />
            <path d="M275 281Q202 329 282 329M559 276Q617 243 611 216M199 358l8-18m1 25 15-16m-10 27 20-9M572 402l-13-14m10 21-21-10m18 18-23-3" />
            <path d="M61 371Q32 348 59 351Q81 333 61 371Z" fill="#ffeadd" strokeDasharray="2 2"/>
          </svg>
          <RecordPlayer />
        </div>
        <a className="scroll" href="#about">Scroll<br />down</a>
      </section>
      <div className="chapters">
        {sections.map(name => (
          <section key={name} id={anchor(name)}>
            <h2>{name}</h2>
            <p>Coming soon</p>
            <a href="#home">Back to top ↑</a>
          </section>
        ))}
      </div>
    </main>
  );
}
