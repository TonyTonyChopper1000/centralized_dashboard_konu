# Konu Pulse: design audit (before the redesign)

Run with the project's `impeccable` audit playbook (Operate mode: a leadership dashboard) and the
`design-taste-frontend` anti-slop rules, on every route at 1440px and 380px. Live feeds were replaced by
fixed stand-in API responses (`design-review/fixtures.mjs`) and a frozen clock, so the before and after
screenshots in `design-review/` show the same values.

## Audit health score

| # | Dimension | Score | Key finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 2 | Status shown by coloured dot and coloured text only; hover-only chart detail; meta text `#5d6168` passes but chart ticks and "Source" chips are below 4.5:1 |
| 2 | Performance | 3 | Infinite "pulse" animations on six hub spokes and a breathing live dot run all the time; otherwise lean |
| 3 | Theming | 2 | Tokens exist, but ~120 hard-coded hex colours in charts; status green/amber/red reused for freshness, categories and decoration |
| 4 | Responsive design | 2 | Marketing overflows by 8px at 380px; tables scroll sideways inside cards; the 620px hub stacks into a long column on phones |
| 5 | Implementation integrity | 2 | Six pages each hand-roll their own header, KPI strip and alert list; the same comparison is red on one page and amber on another |
| **Total** | | **11/20** | **Acceptable: significant work needed** |

## Implementation integrity verdict

**Fail.** The product has a clear voice (short, plain copy, every number sourced), but the visual system
is assembled page by page. Header, KPI strip and alert list are re-implemented in `SalesPage`,
`MarketingPage`, `FinancePage`, `TechPage`, `DataPage`, `GisPage` and `AgentsPage` with small
differences. Colour carries four jobs at once (status, freshness, chart category, decoration), so red and
green stop meaning anything.

## Findings by severity

### P0 blocking

- **[P0] Alert lists trap page scroll.** `.panel .alerts` (App.css ~4790) has `max-height` + `overflow:auto` +
  `overscroll-behavior: contain`. With the pointer over "Needs attention" the page stops scrolling; on Home
  the list is clipped mid-item ("Khata numbers stopped at 49 of…") with a stray horizontal scrollbar.
  *Fix:* no inner scroll; first 5 rows plus "Show all N". `/impeccable harden`
- **[P0] The map hijacks the wheel.** `AgentMapPage` creates Leaflet with default `scrollWheelZoom: true`
  and one-finger drag, so scrolling the page over the 70vh map zooms the map instead.
  `/impeccable adapt`

### P1 major

- **[P1] Status by colour alone.** Dots + coloured words everywhere (team status, alerts, KPI notes, the
  Tech clean-up table). WCAG 1.4.1. *Fix:* a shaped 16px icon and a word on every status.
- **[P1] Colour means too many things.** "Snapshot" pills are amber, "Live" pills green, "77,900 usable"
  and "From 40,529 links" amber, GIS "Parcels mapped" green, "4 ad sets" green. None of these are status.
- **[P1] Same comparison, different colour.** Cost per lead vs last month is `is-bad` (red) on Home
  (`App.tsx` LiveKpis) and `is-warn` (amber) on Marketing (`MarketingPage` Figures).
- **[P1] Alert badges don't match status pills.** Hub badges are coloured by the team, alert dots by the
  alert; GIS shows a green badge holding "3" alerts.
- **[P1] Two nav items look active.** `.tab:active`/hover pill and the `aria-current` underline both
  show; the grey pill sticks on the last clicked link.
- **[P1] Pages open half-way down.** `go()` scrolls to top, but plain `<a href="#/…">` links (all nav)
  don't; the new route renders at the old scroll position.
- **[P1] Header scrolls away** on 4,000px-tall pages; no way back to navigation without scrolling up.
- **[P1] The hub promises a preview that never appears** for keyboard or touch users, and on desktop it
  replaces the alert list, which is the thing a CEO came for. 620px of the first screen is decoration.
- **[P1] Chart tooltips get stuck.** `ProjectDays`, `ZWeeks`, `OwnerStack`, `DistrictBars` tooltips stay
  after scroll; hover-only, no keyboard path.
- **[P1] Category colours collide.** NoBroker (`#257de0`) and 99acres (`#1b64be`-ish) read as one blue;
  three lead-temperature categories share one grey; the same project is blue in one chart and orange in
  another because `projectColors` assigns slots by rank.

### P2 minor

- **[P2] Truncation without recourse.** `.kpi-label` ellipsis with no `title`; file names cut to one line;
  GIS district column too narrow for "Kumurambheem Asifabad"; funnel labels ("Agents and brokers")
  collide with the "> 12%" chip.
- **[P2] "> 12%" reads as "greater than".** `ZPipeline` step-rate chips.
- **[P2] Legend values float ~90px from their labels** in `ZTemperature`/`SplitBar` keys.
- **[P2] Range bar caption lies.** Tech "Price, rate and size" says "the dark band"; the band is mid-blue.
- **[P2] Number styles drift.** `₹8.4 L` (1 decimal, `formatInr`) next to `₹6.84 L` (2 decimals,
  `compactRupees`) next to `₹1.27 Cr`.
- **[P2] Six different page headers.** Agents has no team switcher; Overview has a ← Home but no title row
  like the team pages; Tech/Data/GIS put buttons in different places.
- **[P2] Tables scroll sideways at 380px** (Campaigns, Agents, Data sites) and Marketing overflows the page.
- **[P2] Empty states shout.** "Nothing needs you here" in green with a green dot.

### P3 polish

- **[P3] Decorative motion everywhere.** Spoke pulses, breathing live dot, view fade on every route.
- **[P3] Touch targets.** Legend chips, "Open" file links and seg buttons are 32–38px on phones.

## Patterns and systemic issues

- Hard-coded hex in 9 chart files; status tokens double as chart colours (`--ok` for GIS "with a number").
- Every page repeats ~60 lines of header + figures + alerts markup.
- `muted` is used for both secondary text and meta text; there is no third ink level.

## What works

- Plain, short copy; every chart names its source; numbers never fall back to sample values on error.
- Schibsted Grotesk is a good fit: a newspaper grotesk with tabular figures.
- Warm paper background and white cards are already close to the target.
- Loading and error states exist for every live source.

## Recommended actions

1. **[P0] `/impeccable harden`**: alert list with "Show all N", no nested scroll; map wheel and touch gating.
2. **[P1] `/impeccable colorize`**: status-only red/amber/green, neutral freshness pills, fixed category map.
3. **[P1] `/impeccable layout`**: sticky two-level nav, Today page (alerts first), shared PageHeader/KpiCard/AlertList.
4. **[P1] `/impeccable adapt`**: bottom tab bar, stacked tables, vertical funnel under 860px.
5. **[P2] `/impeccable typeset`**: one type scale, tabular numbers, one money format.
6. **[P3] `/impeccable polish`**: final pass on every route.

---

## After the redesign: polish and audit pass

Checked on 5 Dec 2026 against the fixture data in `design-review/fixtures.mjs` (fixed clock, fixed API
responses), at 1440, 1240, 1100, 860, 640 and 380 px. Screenshots: `design-review/before/` and
`design-review/after/`; `shoot.mjs` reproduces them.

### Result

| Check | Before | After |
|---|---|---|
| Audit health score | 11/20 | 18/20 |
| Horizontal overflow (any route, any width) | Marketing at 380 (8 px) | none |
| Console / page errors | none | none (map tiles are blocked on purpose in the harness) |
| axe-core (WCAG 2 A/AA + best practice), every route at 1440 and 380, real data | not run | 0 violations |
| Lighthouse accessibility, every route (live server, empty API) | not run | 96–100; 100 on all after the two fixes below |
| `impeccable detect` on `src/` | not run | 0 findings |
| Numbers on the page (before vs after text, every team page) | | identical; only formatting changed (₹8.4 L → ₹8.44 L, ₹70 L → ₹70.00 L) |
| Nested scroll areas | alerts, map side panel, file filters | none |
| Map wheel capture | zoomed on every wheel | page scrolls; Ctrl/⌘ + wheel or click-then-wheel zooms, hint shown |
| Scroll position | kept from the previous page | top on every new page; restored on Back/Forward |

### Fixed during the polish pass

- **Global tabular figures removed.** Schibsted Grotesk's `tnum` feature also gives commas and full stops a
  digit's width, so "₹4.22 Cr" read as "₹4 . 22 Cr". Figures are proportional everywhere except counters
  that tick in place (`.num`). This departs from the brief's "tabular figures" for KPI values: one value per
  card never needs column alignment, and the spaced punctuation hurt legibility.
- **`--ink-3` darkened from #7A756B to #6F6A60.** The brief's value measures 4.2:1 on `--bg`, below the
  brief's own 4.5:1 floor.
- Leftover hub badge styles pushed team-card badges off the right edge (2 px overflow on Today).
- Marketing's project swatches used a different colour lookup from the chart above them; both now share
  `projectColors`, so a project keeps one colour across chart, project table and campaign table.
- Cards in a two-column row stretched to equal height, leaving tall empty cards; they now size to content.
- The Sales calls chart used an off-palette orange; it is now `--cat-6`.
- Bar-segment labels: white on teal (3.8:1) and olive (4.3:1) failed; those labels now sit on a dark chip.
- Team cards had an `aria-label` that hid their visible text; replaced with screen-reader-only text.
- Files: group headings moved from h3 to h2 (heading order); deal dots got `role="img"`.
- Follow-up tile notes had 0.8 opacity (3.98:1); now full strength.
- The campaigns table forced 860 px and overflowed at 860; it now fits and stacks below 640.
- The map side panel had an empty bordered block left from the moved legend; removed, and grid cards no
  longer pick up the stacking margin.
- Owner rows and map toggles are at least 40 px tall on touch screens.

### Left as is

- `oxlint` warnings for `Date.now()` during render (an existing pattern in the age labels) and
  `only-export-components`: they do not affect output.
- Status colour on finance path steps (Token / Invoice / Paid): these are states with an icon and a word,
  which the colour rule allows.
- Leaflet's own zoom buttons and attribution keep Leaflet's styling.

### Remaining score gaps (18/20)

- Aesthetic (3/4): the system is consistent, but some chart internals (the follow-up calendar, the
  deal ladder) still use their original layouts inside the new cards.
- Performance (3/4): the map page bundle is 158 kB (Leaflet); not changed, as it is outside this brief.

### Follow-up: company map and section colours

The team cards on Today were replaced with **Konu at a glance**, a company map in place of the old
orbit hub:

- Konu sits at the core with the open-alert count; the core button jumps to Needs attention.
- Every part of the company sits on the ring, grouped on coloured arcs: Business (Sales, Marketing,
  Finance), Data (Tech, Data, GIS), Agents (list and map) and Files. The old hub covered the six
  teams only.
- Pointing at or focusing a part fills the panel beside the ring with its status, open alerts, the
  page's own headline and up to three of its figures, plus an Open button. This is the preview the
  old hub promised; the panel keeps the last part shown, so the pointer can travel to Open.
- Arrow keys walk round the ring; every part is a real link. Teams marked Act now send a slow
  signal along their spoke to the core (static under reduced motion).
- Below 860 px the ring becomes grouped tiles with the same colours.

Section colours: Business #3D5AD6, Agents #0B7A6E, Data #6A47E6, Files #556070 on light pages
(each at least 4.8:1 on the page background), with lighter partners for the dark map (each at
least 6.9:1). Every page's header icon and the sub-nav's section label take their section's
colour. The crimson underline for the current page and the status colours are unchanged.

Checks after the change: no overflow or console errors at all six widths, axe 0 violations,
Lighthouse accessibility 100 on Today. The agent figures in the panel (849 leads, 513 agents and
brokers, 16 onboarded) match the Agents page.

### Follow-up: Today layout and hook

- The impeccable design hook is on (`.impeccable/config.json`); the Claude Code wiring lives in the
  untracked `.claude/settings.local.json`.
- Key numbers now lead Today, straight under the greeting. On phones they pack two to a row so the
  map is reached on the second screen.
- The map is three columns at 1240 px and up: the preview panel, the ring, and Needs attention, all
  on the dark surface. Pointing at an alert lights up its team on the ring. At 1100–1240 the alerts
  run full width under the ring and preview; below 1100 everything stacks, and below 860 the tiles
  come first, then the alerts.
- Text overlaps fixed: ring labels sit on a backing so spokes pass behind them, the ring shows short
  names (the preview keeps "Tech (PeopleTech)"), and the two bottom parts carry their names above
  the dot, clear of the outer arcs.
- Sources and freshness moved under the map as a three-column strip.

Checks: no overflow or console errors at all six widths, axe 0 violations, Lighthouse
accessibility 100 on Today, `impeccable detect` 0 findings.

## Follow-up 3: light Today, the circle at the centre, and no white gaps

- **Today is light again**, and the company circle is the centrepiece of the first screen. The six key numbers sit above it. The selected team's card is on the left, Needs attention on the right, and everything fits in the first view at 1440x900.
- **Side-by-side cards now share one height.** Rows stretch, and each card's source line stays at its foot.
- **Rows that were badly uneven were rebuilt**, without changing any data:
  - **Marketing:** "Since 1 Jun" moved under Month by month and shows as one row of four.
  - **Sales:** "Who holds which leads" moved under Follow-ups, opposite Interns' calling.
  - **Finance:** Needs attention, Ad budget and Revenue in the pipeline stack beside Closed deals.
  - **Agents:** two columns. Lead to partner and Where they are on the left; Needs attention and What kind of business on the right.
- **Denser spacing overall:** smaller page padding, card padding and grid gaps.
- **Checks:**
  - No horizontal overflow at 1440, 1240, 1100, 860, 640 or 380.
  - axe is clean on every route at 1440 and 380.
  - tsc, the build and oxlint (no errors) pass.

## Follow-up 4: one Agents node, All files button, and approved data layouts

The user approved each layout below after seeing options with reasons. Only the presentation changed; values, sources and calculations did not. The one new display figure is the Marketing 30-day average cost per lead (business spend ÷ business leads across the same project rows), shown so "above average" can be checked.

- **Today:**
  - The circle has seven parts.
  - Agent list and Agent map are now one **Agents** node; its preview links to both.
  - Team files left the circle and the section nav, and is now an **All files** button at the top right of every page.
- **All files:** one table, newest first (Sheet, Team, Folder, Last changed, Copies, Open), with search, time and folder filters.
- **Sales:** Needs attention on top, then **Zoho CRM | Team sheets** tabs. Arrow keys switch tabs, and the choice is remembered for the session.
- **Finance:** closed deals as one compact table with Token, Invoice and Paid ticks and a payment column. Overdue rows are tinted and flagged.
- **Agents:** the called agents as a status board (Onboarded, Call back, Declined), then the single searchable lead table.
- **Marketing:** a scorecard per project under the key numbers. The old "By project" table is gone.
- **Tech:** field completeness grouped as Needs work (bars), Usable and Ready (chips).
- **Data:** one "Every source in the brief" table with status filters. It replaces the tile grid, the sources list and the "Not collected" list.
- **GIS:** the district bars show the top 10 for the chosen sort, with "Show all".
- **Checks:**
  - No overflow at any of the six widths.
  - axe is clean on every route at 1440 and 380.
  - Tab keys, GIS expand, Data filters and hub keys were tested.
  - tsc, the build and oxlint (no errors) pass.

## Follow-up 5: preview alerts, map toolbar, chat button, login

- **Today's preview panel** now lists the selected team's two most urgent alerts in full (approved). It still opens on the most urgent team.
- **Agent map:**
  - The layer toggles and map style sit in a toolbar above the map, and the legend is a strip below it, so the whole map is visible (approved).
  - Each of the top 10 areas has a bar split into onboarded, has a status and no status yet (approved).
- **Ask Pulse button:** a floating crimson button at the bottom right of every page.
  - It drifts gently and holds still under the pointer. It has no motion under reduced-motion settings.
  - It sits above the tab bar on phones.
  - Pressing it says "Ask Pulse is coming soon"; it has no other function yet.
- **Login screen:**
  - The left side shows the company circle in light on crimson, with "Every team. One heartbeat."
  - The right side has email, password (with a show/hide toggle), inline errors and an "Enter Pulse" button.
  - After the button, four short "waking up" lines tick off, then the dashboard fades in.
  - **This is a client-side gate only.** Nothing is sent to a server, the password is never stored, and any valid-looking email with any password gets in. A session flag lasts until the browser tab closes. Real sign-in needs a server or the company's identity provider; this is marked `TODO(auth)` in `src/Login.tsx`.
  - The dashboard does not mount or read any source until after sign-in.
- **Checks:**
  - axe is clean on the login screen and every route at 1440 and 380.
  - The sign-in flow was tested, and the password does not appear in sessionStorage or localStorage.
  - tsc, the build and oxlint pass.

## Follow-up 6: remaining gaps and the phone pass

- **Gaps:** two-column rows on Sales (Zoho) and Data are now two stacks, so the short panels share the spare height. Five short panels beside taller ones (Sales "How warm", Data "The big jobs" and "Parcel outlines", GIS "ORR cadastral" and "Nawabpet") use `is-spread` at ≥1101px. The spare height is spread between their blocks instead of pooling above the source line. No panel has an inner gap over 56px at 1440, 1240 or 1100.
- **Phones (≤640):**
  - The freshness pill now wraps. With the live check failing, its long text had pushed Sales to 445px wide on a 380px phone.
  - Stacked table cells keep the label on the left and the whole value on the right. Before, "approx." and "· 1.0 GB" floated mid-row.
  - "Every lead" rows are two-line cards: kind and status, then area and phone. Before, each row had four labelled lines.
  - The Area filter can no longer push past the card.
  - The Tech price and size axes drop the scale-end labels that collided with the middle-half ticks.
  - The Files time filter is a 2×2 block instead of a pill that broke onto a second line.
- **Checked:** document width equals the viewport on every route at 380 and 640, with and without fixture data; ovf, axe (clean at 1440 and 380), touch targets, hub keyboard and the login flow; tsc, oxlint (no new warnings) and build.

## Follow-up 7: simple first, full detail on request

The approved recommendations, built as three shared pieces in `src/ui.tsx`:
- `InShort` is a one-sentence plain answer. Every number in it is computed from the page's own data; no new figures.
- `Details` is a "Show details" button with `aria-expanded` and `aria-controls`. It folds content away without removing it. On opening, the content fades in (220ms, opacity and a 4px lift, off with reduced motion).
- `Group` is a numbered founder question with its answer.

By page:
- **Data:** grouped into 1 "What we have", 2 "What is stuck and why" and 3 "What the numbers mean". The TGRAC folders, HMDA report types, the 6 websites and the 23 sources are folded; the sources show a one-line count by state first. On a phone the page is 5,803px tall, down from 9,917px.
- **Tech:**
  - Field fill becomes "8 ready, 9 usable, 5 need work" with the weak fields named; the bars are folded.
  - The 12 clean-up fixes are in three groups: Remove repeats, Leave out what does not belong, and Fix wrong values. Each shows a count and its first fix, and the full table is grouped the same way.
  - "What is on the market" gets an In short line.
- **Agents:**
  - In short lines on the funnel, the onboarding board and the lead list.
  - The 849-lead table is behind "Search and filter every lead".
  - Repeated text was trimmed.
- **GIS:**
  - In short lines on the data sets, districts, GHMC mandals and ORR.
  - The GHMC mandals show the top 5 first.
  - Nawabpet moved under the alerts to balance the rows.
- **Sales:** In short lines on "Deals by stage" (top loss reason) and "How warm the leads are" (top two sources).
- **Spread cards:** cards that spread their spare height keep the title and its note together (`.panel-hd`).
- **Checked:**
  - No inner card gap over 56px at 1440 and 1240, except one 59px gap on Agents at 1440.
  - Every Details panel opens from the keyboard at 1440 and 380, with no sideways scroll.
  - axe is clean at 1440 and 380, and ovf is clean at 1440, 860 and 380.
  - tsc, oxlint (no new warnings) and build pass.

## Follow-up 8: In short on Marketing and Finance

Every number is computed from the data each card already shows:
- **Marketing:**
  - By project: the cheapest and the dearest cost per lead.
  - Cost per lead, week by week: the latest week and the cheapest week.
  - From seen to lead: views to leads.
  - Month by month: spend and cost per lead, first month to last.
  - Campaigns: how many are running, and which spent the most.
- **Finance:**
  - Closed deals: count, value, how many are paid, and the commission still to collect.
  - Pipeline: the total and the biggest stage. The note no longer repeats the total.
  - Ad budget: spent against plan, as a percentage.
- **Grid alignment:** cards side by side in a grid now start on the same line (`.mk-grid > .panel { margin-top: 0 }`).
- **Checked:**
  - No card gaps on Marketing, Finance, Sales or Today at 1440 and 1240, except 60px on Finance closed deals at 1240.
  - axe, overflow, tsc, oxlint (no new warnings) and the build pass.

## Follow-up 9: the login screen fits one screen

- **What was wrong:** the login screen scrolled at 1440×900, 1366×768, 1280×720 and 1024×768, and on small phones (375×667 and 360×640).
- **Desktop:** `.login` is exactly one viewport tall (`100dvh`, overflow hidden). The orbit's radius now follows the screen height: `clamp(70px, min(17vw, (100dvh − 520px) / 2), 210px)`. Padding, gaps and the headline size also scale with height.
- **Phones:** a slimmer crimson band. The card's logo is hidden, because the band already carries the name. The extra brand line is dropped on screens under 760px tall. On screens under 520px tall (a phone on its side), the page scrolls instead of cutting the form off.
- **Checked** at 1440×900, 1366×768, 1280×720, 1024×768, 820×1180, 390×844, 375×667 and 360×640:
  - No scroll, and nothing cut off: the footer line, the button, the brand copy and the orbit nodes are all on screen, before and after pressing Enter Pulse.
  - The sign-in flow and axe (signed out) pass.

### Follow-up 10: sign out in the top bar

- A quiet "Sign out" pill sits after "All files" in the top bar; on phones (≤640px) it becomes a 36px icon-only button with an accessible name.
- Session helpers moved to `src/session.ts`. Signing out clears the session flag, returns to the login screen at `#/` and stays signed out after a reload.
- Checked at 1440 and 380: no console errors, axe clean, build passes.

### Follow-up 11: the login's left panel, "the heartbeat"

- **Polish:**
  - The orbit's centre is now a pulse icon, so the Konu logo appears only once, above the form.
  - The footer reads "Live data from Zoho, Meta and SharePoint".
  - The button is flat brand pink with a small shadow.
  - An ECG line fills the gap between the orbit and the headline.
- **Motion (`src/LoginHero.tsx`, `src/login-hero.css`):** one 1.6s clock drives everything.
  - The core does a lub-dub beat with two ripples.
  - The ECG trace is drawn with stroke-dashoffset, with a fading trail; each R spike lands on the core's first beat (checked in a browser).
  - The team nodes turn once a minute and their labels counter-turn to stay upright. The dashed ring turns the other way over 150s.
  - Packets (Web Animations API, transform and opacity) fly from a team into the core, two or three at a time. The team's dot flashes as a packet leaves, and the core glows as it arrives.
  - The background has a diagonal light band that sweeps over the grid (a sliding window with a counter-slid grid, so the lines stay put) and two drifting glows.
  - The entrance plays once: the rings draw, the core appears, the nodes come in a quickening stagger, then the headline lines and the subtext rise.
  - On desktop, hovering a team holds the orbit still, enlarges the node and lights its path to the core.
- **Guards:**
  - Reduced motion turns every animation off and keeps a still core with a soft glow.
  - Everything pauses while the tab is hidden.
  - At ≤960px only the core's beat and the ECG line remain.

### Follow-up 12: real sign-in with Supabase Auth

- **Sign-in:** the form checks the email and password with Supabase Auth (`src/supabase.ts`, `src/session.ts`). The "Checking your sign-in" line waits for Supabase's answer.
- **Errors:** a wrong password, an unconfirmed email, too many tries and no connection each get one plain line above the button, and the password field is focused again.
- **Session:** Supabase keeps it in this browser and refreshes it, so a reload stays signed in. Sign out ends the session locally, and a session that ends elsewhere also returns to the login screen.
- **Settings:** the URL and publishable key come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. They are in `.env.local` locally (not committed), and `.env.example` lists the names.
- **Tests:** checked in a browser against faked Supabase responses: wrong password, offline, success, reload, sign out and reload. The password is never stored. `design-review/shoot.mjs` now seeds a fake session.

### Follow-up 13: the 3 December action tracker

The role-based login (RBAC) is left out for now, as asked.

- **Sales: daily follow-ups and their reasons.**
  - `api/zoho.ts` now reads Zoho's Follow-Up module itself, not just its count. It returns entries per day for 30 days (India time), the last 7 days against the 7 before, and the newest entry.
  - Reasons come from the module's own reason-like field (reason, purpose, outcome, type or status), found from the CRM's field list rather than assumed.
  - New panel: "Follow-ups, day by day", with the reasons underneath. If there is no reason field, the panel says how to add one.
- **Sales: lost leads and deals won.**
  - The data has to be updated by the team in Zoho, so the dashboard now shows how fresh it is. New panel: "Won and lost: is it up to date?".
  - It lists deals won, deals lost and leads lost, each with a count, the last 30 days and the date last changed. Anything not updated in 30+ days is flagged with a warning icon and words.
  - Lost-lead reasons show when the Leads module has a lost-reason field.
- **Marketing: daily campaign engagement against spend.**
  - `api/meta.ts` now returns per-campaign daily spend, post engagement and leads for 30 days, plus 30-day engagement, clicks and impressions per campaign. It reuses the daily insights call already made.
  - "Spend and engagement, day by day" lets you pick one campaign or all of them.
  - "Needs attention" flags campaigns that spent ₹1,000+ in 30 days with no engagement, or that pay over twice the usual cost per engagement among campaigns with the same goal.
  - "Which campaigns get the most for the money" compares spend, engagement, cost per engagement and leads.
- **Marketing: Facebook, Instagram and YouTube engagement.**
  - New `api/social.ts` reads Page posts and Instagram media with the existing Meta token. That needs the `pages_show_list`, `pages_read_engagement` and `instagram_basic` permissions, plus `META_PAGE_ID` if the token can see several Pages.
  - YouTube needs `YOUTUBE_API_KEY` and `YOUTUBE_CHANNEL_ID`.
  - Each platform shows followers, posts, engagement per post or views, a daily chart and the best post. A platform that isn't connected says what to add.
- **Agents map.** A "Not verified yet" note shows on both agent pages until `AGENTS_VERIFIED` in `src/agents.ts` is set to true.
- **Finance.** Collecting the team's feedback is a step for people, so there is no code change.
- **Checked:**
  - With fixtures at 1440 and 380 px: Sales, Marketing, Agents and the Agent map have a clean axe check, no sideways scroll and no page errors.
  - Not checked: the live Zoho, Meta and YouTube APIs can't be reached from the build container.
