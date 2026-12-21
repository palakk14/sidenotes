import RecordPlayer from "./record";

const navigation = ["About", "Portfolio", "Diary", "Blogs", "Gallery"];
const sections = [...navigation, "Recent Entries", "Archives"];
const anchor = (name: string) => name.toLowerCase().replaceAll(" ", "-");

const hearts = {
  home: "M24 42C20 37 4 25 4 15C3 4 17 1 23 16C26 4 40 1 43 12C46 22 31 34 24 42",
  lamp: "M22 42C19 34 2 19 6 11C10 2 20 8 23 16C29 2 43 1 43 13C43 24 26 34 22 42",
  desk: "M25 42C23 34 4 25 5 13C6 3 18 5 23 16C25 5 39 3 42 12C46 23 28 32 25 42",
  diary: "M22 43C18 33 3 22 5 11C7 1 21 7 24 17C30 5 44 5 43 17C42 27 26 35 22 43",
};

function Heart({ variant }: { variant: keyof typeof hearts }) {
  return (
    <svg className="heart" aria-hidden="true" viewBox="0 0 48 48">
      <path d={hearts[variant]} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const captions = { lamp: "my cozy corner", desk: "late night code", diary: "dear diary…" };

function Polaroid({ name, description }: { name: Exclude<keyof typeof hearts, "home">; description: string }) {
  return (
    <figure className={`polaroid ${name}`} aria-label={description} tabIndex={0}>
      <div className="photo" />
      <figcaption>{captions[name]}</figcaption>
      <Heart variant={name} />
    </figure>
  );
}

export default function Home() {
  return (
    <main>
      <section id="home" aria-label="Side Notes cover">
        <nav aria-label="Main">
          <a href="#home">Home</a>
          {navigation.map(name => <a key={name} href={`#${anchor(name)}`}>{name}</a>)}
          <Heart variant="home" />
        </nav>
        <div className="scene">
          <div className="scrap" aria-hidden="true" />
          <div className="notebook" aria-hidden="true" />
          <Polaroid name="lamp" description="Books and a glowing mushroom lamp" />
          <Polaroid name="desk" description="A laptop beside a heart-patterned mug" />
          <Polaroid name="diary" description="An open journal with a pink pen" />
          <div className="credit">Palak’s Productions<br /><span>Presents</span></div>
          <div className="subtitle">A personal website</div>
          <h1><span>Side Notes</span></h1>
          <svg className="twinkle star" viewBox="227 102 39 39" aria-hidden="true">
            <path d="M229 122l35-12-28 29 10-35 14 30z" fill="none" />
          </svg>
          <svg className="twinkle spark-small" viewBox="538 120 25 29" aria-hidden="true">
            <path d="M550 122q0 12-10 12 10 0 10 13 0-13 11-13-11 0-11-12" />
          </svg>
          <svg className="twinkle spark-large" viewBox="585 181 34 42" aria-hidden="true">
            <path d="M602 183q0 19-15 19 15 0 15 19 0-19 15-19-15 0-15-19" />
          </svg>
          <svg className="doodles" viewBox="0 0 835 472" aria-hidden="true">
            <g className="bow" strokeWidth="1.25">
              <rect x="372" y="334" width="78" height="46" fill="transparent" stroke="none" />
              <path d="M413 348Q393 353 375 370l5-1 1 9Q397 362 415 350M417 349Q432 365 441 378l1-8 5 1Q435 356 418 348" />
              <path d="M413 346C405 341 386 332 384 339C380 351 394 358 412 349M418 346C432 339 447 332 448 344C449 356 434 358 418 349" />
              <path fill="currentColor" strokeWidth=".6" d="M384 347Q386 339 413 348Q391 344 384 347M385 348Q393 355 412 348Q395 359 385 348M418 348Q441 341 447 349Q439 345 418 348M419 348Q438 355 446 350Q440 359 419 348" />
              <path fill="#ffc1d9" d="M412 345q3-2 6 0l1 5q-3 2-7 0Z" />
            </g>
            <path d="M275 281Q202 329 282 329M559 276Q617 243 611 216M199 358l8-18m1 25 15-16m-10 27 20-9M572 402l-13-14m10 21-21-10m18 18-23-3" />
            <path d="M61 371C55 367 45 361 47 354Q50 346 59 352C61 342 74 341 75 349Q76 355 61 371Z" fill="#ffeadd" strokeDasharray="2 2"/>
          </svg>
          <RecordPlayer />
        </div>
        <a className="scroll" href="#about">Scroll<br />down</a>
      </section>
      <div className="chapters">
        {sections.map(name => (
          <section key={name} id={anchor(name)}>
            <h2>{name}</h2>
            {name === "Diary" ? (
              <div className="flex justify-center gap-6">
                <a href="#recent-entries">Recent Entries</a>
                <a href="#archives">Archives</a>
              </div>
            ) : <p>Coming soon</p>}
            <a href="#home">Back to top ↑</a>
          </section>
        ))}
      </div>
    </main>
  );
}
