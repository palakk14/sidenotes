const hearts = {
  home: "M24 42C20 37 4 25 4 15C3 4 17 1 23 16C26 4 40 1 43 12C46 22 31 34 24 42",
  lamp: "M22 42C19 34 2 19 6 11C10 2 20 8 23 16C29 2 43 1 43 13C43 24 26 34 22 42",
  desk: "M25 42C23 34 4 25 5 13C6 3 18 5 23 16C25 5 39 3 42 12C46 23 28 32 25 42",
  diary: "M22 43C18 33 3 22 5 11C7 1 21 7 24 17C30 5 44 5 43 17C42 27 26 35 22 43",
};

export function Heart({ variant }: { variant: keyof typeof hearts }) {
  return (
    <svg className="heart" aria-hidden="true" viewBox="0 0 48 48">
      <path d={hearts[variant]} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const captions = { lamp: "my cozy corner", desk: "late night code", diary: "dear diary…" };

export function Polaroid({ name, description, linked = false }: { linked?: boolean; name: Exclude<keyof typeof hearts, "home">; description: string }) {
  return (
    <figure className={`polaroid ${name}`} aria-label={description} tabIndex={linked ? undefined : 0}>
      <div className="photo" />
      <figcaption>{captions[name]}</figcaption>
      <Heart variant={name} />
    </figure>
  );
}
