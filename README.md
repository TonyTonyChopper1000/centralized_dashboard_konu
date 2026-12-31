# centralized_dashboard_konu

Konu Pulse: centralized dashboard for leadership (sales, marketing, finance, tech by PeopleTech, data collection, GIS). Pages: Today, one page per team, Agents (list and map) and All files.
All numbers are **sample data** in `src/data.ts` until the live feeds are connected. Product brief: `PRODUCT.md`.

```bash
npm install
npm run dev     # start dev server
npm run build   # type-check and build to dist/
```

## Where the interface lives

- `src/shell.tsx`, `src/shell.css`: sidebar, top bar, phone tabs. `src/assistant.ts`: opens Ask Pulse from anywhere.
- `src/TodayPage.tsx`, `src/trend.tsx`, `src/today.css`: the Today page. `src/parts.ts` feeds its team list and map.
- `src/viz.tsx`, `src/viz.css`: the chart marks every page shares, one mark per job: `Area` for a level over time,
  `Blocks` for amounts per period, `Ticks` and `Dots` for rankings and progress, `Units` for shares of a whole,
  `HeatDays` and `PairDays` for daily figures. Each has its own empty state, keyboard reading and spoken summary.
- `src/index.css`: every colour, for light and dark. `src/redesign.css`: shared parts. `src/App.css`: chart internals.
- Page layouts use container queries on `.page`, not window widths, because the sidebar and the docked assistant
  change how wide the page is.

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
- Projects are read from campaign names (see `PROJECTS` in `api/_projects.ts`); add a line there for a new project.
- The page re-checks every 5 minutes and highlights what changed since the last check.

Local dev: put `META_ACCESS_TOKEN=...` and `META_API_VERSION=v21.0` in `.env.local` (git-ignored) and run `npm run dev`.

## Live data: Google Ads (Marketing)

`api/google.ts` (`GET /api/google`) reads the Google Ads API with a service account: spend, views, clicks and
conversions per campaign for 180 days, budgets and what is running. The page re-checks every 5 minutes and follows
the 30-minute rule below. Until `GOOGLE_ADS_KEY` is set, Marketing says Google Ads isn't connected.

1. In Google Cloud (console.cloud.google.com), pick or create a project and enable the **Google Ads API**.
   Google no longer uses developer tokens (since September 2026): access belongs to this project. If the
   dashboard later reports that the project lacks access, apply for a higher level on the Google Ads API page there.
2. IAM & Admin → Service Accounts → create one, then Keys → Add key → JSON. A file downloads; treat it like a password.
3. In Google Ads: Admin → Access and security → + → paste the service account's e-mail, with **Read only** access.
4. In Vercel → Project → Environment Variables, add the variables and redeploy.

| Variable | Value |
|---|---|
| `GOOGLE_ADS_KEY` | the whole content of the JSON key file, marked Sensitive |
| `GOOGLE_ADS_CUSTOMER_ID` | the ads account, `123-456-7890`; only needed when the key sees more than one |
| `GOOGLE_ADS_MANAGER_ID` | the manager account's id; only when access was given there instead |
| `GOOGLE_ADS_API_VERSION` | optional, default `v26` (Google expects to retire it around November 2027) |

- Projects are read from campaign names, with the same list as Meta (`api/_projects.ts`).
- A conversion is whatever the Google account counts as one, so it is never added to Meta leads.

## Content calendar (Marketing)

`GET /api/social?month=2026-12` gives one month of real posts from every connected platform, placed on the day
and time (IST) they went out. `GET /api/social?plan=1` reads the team's plan from their Google Sheet, read-only, and
each planned post is then marked posted, late, not posted, or not planned (`src/month.ts`). Without a sheet the
calendar shows published posts only.

1. In the Google Cloud project of `GOOGLE_ADS_KEY`, also enable the **Google Sheets API**.
2. Share the sheet with the service account's e-mail (`client_email` in the key file) as **Viewer**.
3. In Vercel, set `CONTENT_SHEET_URL` to the sheet's link and redeploy.

The sheet needs a heading row with a date column and a title or platform column. Time, format, status, owner and post
link columns are used when present; several tabs (one a month, say) are all read. Rows for a platform that isn't connected show as planned but can't be checked.

## Every post (Marketing)

`GET /api/social?posts=instagram|youtube|facebook|linkedin|x` returns posts 48 at a time (X: 25), newest first, each with its own counts;
`&after=` gives the page before. Pictures load straight from the platform. Reach, views, saves and shares of an
Instagram post are read when it is opened and need the `instagram_manage_insights` permission on the Meta token.

## LinkedIn and X (Marketing)

`api/_x-linkedin.ts` reads the company's own LinkedIn Page and X account for the engagement cards, the calendar and
Every post. Read-only. Until their variables are set, Marketing says they aren't connected.

**X (Twitter).** X has no free access any more: it charges per post read, once a day for each post.
1. Sign in at developer.x.com, create an app, add credit and set a spending limit if the console offers one.
2. Copy the app's **Bearer Token** into Vercel as `X_BEARER_TOKEN` (Sensitive), and set `X_USERNAME` to the account's name.

**LinkedIn.** LinkedIn has to approve the app first.
1. At linkedin.com/developers create an app linked to the company Page, and have a Page admin verify it.
2. Under Products, request the **Community Management API**.
3. Once approved, a Page admin makes a token (Docs and tools → OAuth token tools) with `r_organization_social` and
   `rw_organization_admin`.
4. In Vercel set `LINKEDIN_ACCESS_TOKEN` (Sensitive) and `LINKEDIN_ORGANIZATION_ID` (the number in the Page's admin address).

- A LinkedIn token lasts 60 days. If LinkedIn gives the app refresh tokens, set `LINKEDIN_CLIENT_ID`,
  `LINKEDIN_CLIENT_SECRET` and `LINKEDIN_REFRESH_TOKEN` instead and it renews itself for a year.
- LinkedIn's first access level allows about 100 calls a day and no batch reads, so post pictures only appear at the next level.
- `LINKEDIN_API_VERSION` is optional (default `202611`, which LinkedIn expects to retire in November 2027).
- Both are read at most every 25 minutes, or 5 when someone presses Refresh.

## Live data: Excel in SharePoint (Azure app)

`api/excel.ts` reads Excel workbooks from SharePoint/OneDrive through Microsoft Graph.
`GET /api/excel?check=1` lists each workbook's sheets, column headings and row counts (no row data).

Set in Vercel (and in the Claude environment for testing):

| Variable | Where to find it |
|---|---|
| `AZURE_TENANT_ID` | Azure portal → Microsoft Entra ID → Overview → Tenant ID |
| `AZURE_CLIENT_ID` | Entra ID → App registrations → your app → Application (client) ID |
| `AZURE_CLIENT_SECRET` | that app → Certificates & secrets → New client secret (copy the **Value**) |
| `SHAREPOINT_WORKBOOK_URLS` | share links, one per workbook: `targets=https://…, site_visits=https://…` |

The app needs Microsoft Graph **application** permission `Files.Read.All` (or `Sites.Read.All`) with admin consent.
Workbook types: `targets`, `active_leads`, `site_visits`, `campaign_leads`, `marketing_spend`.

## Live data: Zoho CRM (Sales)

`api/zoho.ts` reads Zoho CRM with read-only scopes (`ZohoCRM.modules.READ,ZohoCRM.settings.READ,ZohoCRM.users.READ`).
`GET /api/zoho` returns sales totals only: enquiries by week, status, source and platform; the pipeline
(enquiries → status given → warm or hot → site visits → offers → deals won); deals by stage; calls,
meetings, tasks and follow-up logs; and alerts. No names, phone numbers or e-mails leave the server.
`GET /api/zoho?check=1` lists modules, fields and picklists. An open page re-checks every 2 minutes
and highlights what changed. The server reuses one read for at most 90 seconds (`?fresh=1` skips that copy). Zoho
numbers are never shown once they are 30 minutes old: they are removed and read again straight from Zoho
(`MAX_AGE_MS` in `src/live.ts`). A failed read keeps the time of the last good one. The team sheets (every 3 minutes),
Meta Ads and the file list (5) and social media (10) follow the same rules, through the same code.

Set in Vercel: `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` (made from a Self Client grant
code), and optionally `ZOHO_ACCOUNTS_URL` (default `https://accounts.zoho.in`) and `ZOHO_API_DOMAIN`
(default `https://www.zohoapis.in`).

## GIS page (snapshot)

`src/gis.ts` holds the counts of the Konu GIS parcel map data (`konu_gis` repo, `public/data`, counted 29 Nov 2026):
the statewide TGRAC parcels (3,823,192 in 10,852 villages, by district), the GHMC town survey (147,217, by mandal) and
the ORR cadastral layer (63,683, by district), each split into mapped with a number, mapped without one, and left out.
To refresh, recount from `konu_gis/public/data/index.json`, `ghmc/index.json` and the Parquet files and update `src/gis.ts`.

## Agents and Agent map (snapshot)

Two sidebar pages built from the "Hyd Agents & Developers" Google Sheet (read 30 Nov 2026):

- **Agents** (`#/agents`, `src/AgentsPage.tsx`): lead counts, lead-to-partner funnel, kind of business, top areas,
  the onboarding list with status read from the call notes, and a searchable list of every lead.
- **Agent map** (`#/agents/map`, `src/AgentMapPage.tsx`): Leaflet map of Hyderabad with leads by area (bubbles),
  exact points (from plus codes in addresses) and where the onboarded agents work. `#/agents/map/<area>` opens an area.

`src/agents.ts` holds the data: 849 leads after removing repeats from 1,232 rows in the 12 area tabs.
Phone numbers are left out because this repo is public; they stay in the sheet. Area centres are approximate.
Map tiles: OpenStreetMap standard tiles by default ("Streets"), or the lighter CARTO style ("Light").
