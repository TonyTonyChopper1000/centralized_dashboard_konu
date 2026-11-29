# centralized_dashboard_konu

Konu Pulse: centralized dashboard for leadership (sales, marketing, finance, tech by PeopleTech, data collection, GIS). Pages: Home, Overview, and one page per team.
All numbers are **sample data** in `src/data.ts` until the live feeds are connected. Product brief: `PRODUCT.md`.

```bash
npm install
npm run dev     # start dev server
npm run build   # type-check and build to dist/
```

## Claude Code skills

Project skills live in `.claude/skills/`; `CLAUDE.md` says to use them for all UI design work:

- **design-taste-frontend**: taste skill ([Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), MIT)
- **impeccable**: frontend design quality ([pbakaus/impeccable](https://github.com/pbakaus/impeccable), Apache-2.0)
- **Emil Kowalski's motion skills** ([emilkowalski/skills](https://github.com/emilkowalski/skills)): `emil-design-eng`, `animate`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `remove-animations`, `choreograph`, `animation-performance`, `animation-vocabulary`, `gestures`

## Live data: Meta Ads (Marketing)

`api/meta.ts` is a Vercel server function (`GET /api/meta`). It calls the Meta Marketing API with
`META_ACCESS_TOKEN` and `META_API_VERSION` (set in Vercel → Project → Environment Variables) and returns a
summary to the Marketing page. The token never reaches the browser. `META_AD_ACCOUNT_ID` is optional;
without it the first ad account the token can see is used.

- Hiring campaigns (names containing "hiring", "recruit", "intern") are counted as hiring applicants,
  not leads, and their spend is left out of cost per lead.
- Projects are read from campaign names (see `PROJECTS` in `api/meta.ts`); add a line there for a new project.
- The page re-checks every 5 minutes and highlights what changed since the last check.

Local dev: put `META_ACCESS_TOKEN=...` and `META_API_VERSION=v21.0` in `.env.local` (git-ignored) and run `npm run dev`.
