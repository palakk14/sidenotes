# Side Notes

Palak’s personal website, journal and digital archive. Built with the Next.js App Router, TypeScript and Tailwind CSS.

## Run locally

Use Node.js 24 with npm. If you installed Node.js via Homebrew with `brew install node@24`, run `export PATH="$(brew --prefix node@24)/bin:$PATH"` in your terminal first.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Edit `src/app/page.tsx` to change the homepage. Shared styles live in `src/app/globals.css`.

No environment variables are needed yet. When connecting Supabase, copy `.env.example` to `.env.local`. Keep secrets and personal media out of Git.

## Checks

- `npm run lint` checks code quality.
- `npm run typecheck` checks TypeScript.
- `npm run build` creates a production build.
- `npm start` serves that build locally.
