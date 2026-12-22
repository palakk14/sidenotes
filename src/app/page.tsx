import { IdentityPrompt } from "./identity-prompt";
import RecordPlayer from "./record";

import { Heart, Polaroid } from "./polaroid";
import { Chapters } from "./chapters";

const navigation = ["About", "Portfolio", "Diary", "Blogs", "Gallery"];
const anchor = (name: string) => name.toLowerCase().replaceAll(" ", "-");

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
          <h1><span>Sides Notes</span></h1>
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
      <Chapters />
      <IdentityPrompt />
    </main>
  );
}
