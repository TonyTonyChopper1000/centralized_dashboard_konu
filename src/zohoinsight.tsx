/* Sales: what the CRM's typed text says. What clients ask for (grouped into segments), what the
   follow-up notes say is holding clients back, and whether ad enquiries were followed up. The server
   reads the text and sends only counts under fixed labels (api/zoho.ts). */
import { useSpan } from "./sfilter";
import type { CSSProperties } from "react";
import { Flame } from "lucide-react";
import { ChartSource } from "./shared";
import { RankBars } from "./bizcharts";
import { Breakdown } from "./breakdown";
import { Details, InShort, StatusIcon } from "./ui";
import { count } from "./meta";
import { ZPipeline } from "./zohocharts";
import type { ZohoOk } from "./zoho";

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/* ---------- treemap: squarified, so tiles stay close to square and sizes read as areas ---------- */

type Rect = { x: number; y: number; w: number; h: number };
function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const areas = values.map((v) => (v / total) * box.w * box.h);
  const out: Rect[] = [];
  let rest = { ...box };
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(rest.w, rest.h);
    const worst = (row: number[]) => {
      const s = row.reduce((a, b) => a + b, 0);
      return Math.max((side * side * Math.max(...row)) / (s * s), (s * s) / (side * side * Math.min(...row)));
    };
    const row = [areas[i]];
    let j = i + 1;
    while (j < areas.length && worst([...row, areas[j]]) <= worst(row)) row.push(areas[j++]);
    const s = row.reduce((a, b) => a + b, 0);
    if (rest.w >= rest.h) {
      const cw = s / rest.h;
      let y = rest.y;
      for (const a of row) {
        out.push({ x: rest.x, y, w: cw, h: a / cw });
        y += a / cw;
      }
      rest = { x: rest.x + cw, y: rest.y, w: rest.w - cw, h: rest.h };
    } else {
      const rh = s / rest.w;
      let x = rest.x;
      for (const a of row) {
        out.push({ x, y: rest.y, w: a / rh, h: rh });
        x += a / rh;
      }
      rest = { x: rest.x, y: rest.y + rh, w: rest.w, h: rest.h - rh };
    }
    i = j;
  }
  return out;
}

const BOX = { x: 0, y: 0, w: 160, h: 100 };

export function ZAsks({ d }: { d: ZohoOk }) {
  const a = d.asks;
  if (!a) return null;
  // groups too small to label inside a tile are folded into one, and named underneath
  const main = a.segments.filter((x, i) => i < 6 && x.count / Math.max(1, a.clear) >= 0.03);
  const rest = a.segments.filter((x) => !main.includes(x));
  const restN = a.clear - main.reduce((n, x) => n + x.count, 0);
  const segs =
    restN > 0
      ? [...main, { label: "Other groups", count: restN, warm: rest.reduce((n, x) => n + x.warm, 0), lost: rest.reduce((n, x) => n + x.lost, 0), visits: rest.reduce((n, x) => n + x.visits, 0), budget: null, place: null, purpose: null }]
      : main;
  const rects = squarify(
    segs.map((s) => s.count),
    BOX,
  );
  const biggest = segs[0];
  const judged = main.filter((s) => s.count >= 3);
  const warmest = [...judged].sort((x, y) => y.warm / y.count - x.warm / x.count)[0];
  const lostMost = [...judged].sort((x, y) => y.lost / y.count - x.lost / x.count)[0];
  return (
    <section className="panel" aria-labelledby="zask-h">
      <h3 id="zask-h" className="panel-title">
        What clients are asking for
      </h3>
      <p className="muted panel-sub">
        {count(a.clear)} of {count(a.clients)} clients said clearly what they want · grouped by property, size and new or resale
      </p>
      {biggest && (
        <InShort>
          Most clients want <strong>{lc(biggest.label)}</strong> ({count(biggest.count)}, {pct(biggest.count, a.clear)}%).
          {warmest && warmest.warm > 0 && (
            <>
              {" "}
              The warmest group is <strong>{lc(warmest.label)}</strong>: {pct(warmest.warm, warmest.count)}% warm or hot.
            </>
          )}
          {lostMost && lostMost.lost > 0 && lostMost !== warmest && (
            <>
              {" "}
              <strong>{lc(lostMost.label)}</strong> loses the most ({pct(lostMost.lost, lostMost.count)}% marked Lost).
            </>
          )}
        </InShort>
      )}
      {segs.length === 0 ? (
        <p className="zhint">No client has a Requirement or property type filled in yet.</p>
      ) : (
        <ul className="tmap" aria-label="Client groups by what they want, sized by number of clients">
          {segs.map((s, i) => {
            const r = rects[i];
            const area = (r.w * r.h) / (BOX.w * BOX.h);
            const size = area < 0.05 ? "is-xs" : area < 0.12 ? "is-sm" : "";
            const isWarm = s === warmest && s.warm > 0;
            return (
              <li
                key={s.label}
                className={`tm-tile ${size} ${isWarm ? "is-warmest" : ""}`}
                style={
                  {
                    "--x": `${(r.x / BOX.w) * 100}%`,
                    "--y": `${(r.y / BOX.h) * 100}%`,
                    "--w": `${(r.w / BOX.w) * 100}%`,
                    "--h": `${(r.h / BOX.h) * 100}%`,
                    "--tint": `${Math.round(8 + 16 * (s.count / segs[0].count))}%`,
                  } as CSSProperties
                }
                title={`${s.label}: ${s.count} clients. ${s.label === "Other groups" ? rest.map((x) => `${x.label} ${x.count}`).join(", ") : [s.budget, s.place, s.purpose].filter(Boolean).join(", ")}. ${s.warm} warm or hot, ${s.visits} visited, ${s.lost} lost`}
              >
                <span className="tm-name">{s.label}</span>
                {isWarm && (
                  <span className="tm-badge">
                    <Flame size={12} aria-hidden /> <span className="tm-badge-t">Warmest</span>
                  </span>
                )}
                <span className="tm-n">
                  {count(s.count)} <span className="tm-share">{pct(s.count, a.clear)}%</span>
                </span>
                <span className="tm-meta">
                  {s.label === "Other groups" ? rest.map((x) => `${x.label} ${x.count}`).join(" · ") : [s.budget, s.place, s.purpose].filter(Boolean).join(" · ") || "No budget or place given"}
                </span>
                <span className="tm-meta">
                  {count(s.warm)} warm or hot · {count(s.visits)} visited · {count(s.lost)} lost
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="zsrc">
        {a.byBudget.length > 0 && (
          <div>
            <h4 className="sub-h">Budget they gave</h4>
            <Breakdown items={a.byBudget} label="Budgets" />
            <p className="zmini">{count(a.byBudget.reduce((n, b) => n + b.count, 0))} clients named a budget</p>
          </div>
        )}
        {a.byPlace.length > 0 && (
          <div>
            <h4 className="sub-h">Places they named</h4>
            <RankBars items={a.byPlace} />
          </div>
        )}
        {a.byPurpose.length > 0 && (
          <div>
            <h4 className="sub-h">To live in or invest</h4>
            <RankBars items={a.byPurpose} />
          </div>
        )}
      </div>
      <ChartSource from="Zoho CRM" detail="Clients: Requirement text, property and unit type, budget fields, preferred locations; Enquiries: area asked about" />
    </section>
  );
}

/* ---------- what the notes say ---------- */

const STAGE: Record<string, string> = {
  "Bought elsewhere": "Gone",
  "Not interested": "Gone",
  "Wrong or invalid number": "Gone",
  "Asked not to be called": "Gone",
  "Negotiating or booking": "Moving",
  "Site visit done": "Moving",
  "Site visit planned": "Moving",
  "Asked to call back": "Moving",
  Interested: "Moving",
  "Details sent or asked for": "Moving",
};
const STAGE_COLOR: Record<string, string> = { Moving: "var(--cat-3)", Stuck: "var(--cat-6)", Gone: "var(--cat-5)", "Nothing clear in the notes": "var(--hatch)" };

function Side({ rows, kind, peak }: { rows: { label: string; people: number; recent: number }[]; kind: "back" | "fwd"; peak: number }) {
  const span = useSpan();
  return (
    <ul className={`dv-list is-${kind}`}>
      {rows.map((r) => (
        <li key={r.label}>
          <span className="dv-l">{r.label}</span>
          <span className="dv-t" aria-hidden>
            <span style={{ width: `${(r.people / peak) * 100}%` }} />
          </span>
          <span className="dv-v">{count(r.people)}</span>
          {r.recent > 0 && (
            <span className="dv-new">
              {count(r.recent)} in the last {span} days
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ZNotes({ d }: { d: ZohoOk }) {
  const n = d.notesRead;
  if (!n) return null;
  const peak = Math.max(1, ...n.blockers.map((b) => b.people), ...n.progress.map((b) => b.people));
  const stages = new Map<string, number>();
  for (const s of n.standing) {
    const g = s.label === "Nothing clear in the notes" ? s.label : STAGE[s.label] ?? "Stuck";
    stages.set(g, (stages.get(g) ?? 0) + s.count);
  }
  const stageItems = ["Moving", "Stuck", "Gone", "Nothing clear in the notes"]
    .filter((g) => stages.get(g))
    .map((g) => ({ label: g, count: stages.get(g)!, color: STAGE_COLOR[g] }));
  const top = n.blockers[0];
  return (
    <section className="panel" aria-labelledby="znote-h">
      <h3 id="znote-h" className="panel-title">
        What the follow-up notes say
      </h3>
      <p className="muted panel-sub">
        {count(n.texts)} notes and remarks about {count(n.people)} clients, read for reasons · counts are clients, not notes
      </p>
      {top && (
        <InShort>
          The most common thing holding clients back is <strong>{lc(top.label)}</strong> ({count(top.people)} clients)
          {n.blockers[1] && (
            <>
              , then {lc(n.blockers[1].label)} ({count(n.blockers[1].people)})
            </>
          )}
          .
          {n.lostSaid.length > 0 && (
            <>
              {" "}
              Clients marked Lost mostly said <strong>{lc(n.lostSaid[0].label)}</strong>
              {n.lostSaid[1] ? <> or {lc(n.lostSaid[1].label)}</> : null}.
            </>
          )}
        </InShort>
      )}
      <div className="dv">
        <div>
          <h4 className="sub-h">Holding them back</h4>
          {n.blockers.length ? <Side rows={n.blockers} kind="back" peak={peak} /> : <p className="zmini">Nothing in the notes yet.</p>}
        </div>
        <div>
          <h4 className="sub-h">Moving forward</h4>
          {n.progress.length ? <Side rows={n.progress} kind="fwd" peak={peak} /> : <p className="zmini">Nothing in the notes yet.</p>}
        </div>
      </div>
      {stageItems.length > 0 && (
        <>
          <h4 className="sub-h">Where each client stands, from their latest note</h4>
          <Breakdown items={stageItems} label="Where clients stand" />
          <Details label="Show every reason" openLabel="Hide reasons">
            <RankBars items={n.standing} />
          </Details>
        </>
      )}
      <p className="zhint">
        Notes are read in English and common Telugu and Hindi words, and stay in Zoho; only the reasons are counted. {count(n.unclear)} short notes like “ok” or
        “called” say nothing the reader can use.
      </p>
      <ChartSource from="Zoho CRM" detail={`${n.sources.map((s) => `${s.label} ${count(s.count)}`).join(" · ")}`} />
    </section>
  );
}

/* ---------- ad enquiries: followed up? ---------- */

const monthShort = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
const waitText = (h: number) => (h < 1 ? "under an hour" : h < 48 ? `${h} hour${h === 1 ? "" : "s"}` : `${Math.round(h / 24)} days`);

export function ZAdFollow({ d }: { d: ZohoOk }) {
  const a = d.adLeads;
  if (!a) return null;
  const peak = Math.max(1, ...a.monthly.map((m) => m.total));
  return (
    <section className="panel" aria-labelledby="zad-h">
      <h3 id="zad-h" className="panel-title">
        Were the ad enquiries followed up?
      </h3>
      <p className="muted panel-sub">Enquiries that came from Meta ads, and whether a call, note or remark was logged for them</p>
      <InShort>
        <strong>
          {count(a.followed)} of {count(a.total)}
        </strong>{" "}
        ad enquiries were followed up ({pct(a.followed, a.total)}%).
        {a.medianHours !== null && <> The first follow-up usually came within {waitText(a.medianHours)}.</>}
        {a.waiting3 > 0 && (
          <>
            {" "}
            <strong>{count(a.waiting3)}</strong> have waited over 3 days with nothing logged.
          </>
        )}
      </InShort>
      <ZPipeline
        label="Ad enquiries, from in to warm"
        changed={[]}
        steps={[
          { k: "in", label: "From ads", n: a.total, note: "Meta lead forms" },
          { k: "fu", label: "Followed up", n: a.followed, note: `${count(a.total - a.followed)} not yet` },
          { k: "reach", label: "Got through", n: a.reached, note: "Notes say more than “not reachable”" },
          { k: "warm", label: "Warm or hot", n: a.warm, note: `${count(a.lost)} marked Lost` },
        ]}
      />
      <div className="fup-tiles ztiles">
        <div className={`fup-tile ${a.waiting3 ? "is-warn" : "is-plain"}`}>
          <span className="fup-n">
            {a.waiting3 > 0 && <StatusIcon level="warn" />}
            {count(a.waiting3)}
          </span>
          <span className="fup-l">Waiting 3+ days</span>
          <span className="ztile-note">{a.waiting3 ? "No call or note yet" : "None left waiting"}</span>
        </div>
        <div className="fup-tile is-plain">
          <span className="fup-n">{count(a.within1)}</span>
          <span className="fup-l">Followed up within a day</span>
          <span className="ztile-note">{pct(a.within1, a.total)}% of ad enquiries</span>
        </div>
        <div className="fup-tile is-plain">
          <span className="fup-n">{a.medianHours === null ? "–" : waitText(a.medianHours)}</span>
          <span className="fup-l">Usual wait for a first follow-up</span>
          <span className="ztile-note">From dated notes and calls</span>
        </div>
      </div>
      <div className="zsrc">
        <div>
          <h4 className="sub-h">Month by month</h4>
          <ol className="mcols" aria-label="Ad enquiries each month and how many were followed up">
            {a.monthly.map((m) => (
              <li key={m.month} aria-label={`${monthShort(m.month)}: ${m.total} in, ${m.followed} followed up`}>
                <span className="mcol" aria-hidden>
                  <span className="mcol-all" style={{ height: `${(m.total / peak) * 100}%` }}>
                    <span className="mcol-fu" style={{ height: `${m.total ? (m.followed / m.total) * 100 : 0}%` }} />
                  </span>
                </span>
                <span className="mcol-v">{m.total ? `${m.followed}/${m.total}` : "–"}</span>
                <span className="mcol-m">{monthShort(m.month)}</span>
              </li>
            ))}
          </ol>
          <p className="zmini">
            <span className="key is-fu" aria-hidden /> followed up <span className="key is-all" aria-hidden /> not yet
          </p>
        </div>
        <div>
          <h4 className="sub-h">By campaign</h4>
          <ul className="cmeter">
            {a.byCampaign.map((c) => (
              <li key={c.label}>
                <span className="cm-l">{c.label}</span>
                <span className="cm-t" aria-hidden>
                  <span style={{ width: `${pct(c.followed, c.total)}%` }} />
                </span>
                <span className="cm-v">
                  {count(c.followed)} of {count(c.total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <h4 className="sub-h">How they were followed up</h4>
      <RankBars items={[...a.how].sort((x, y) => y.count - x.count)} />
      <ChartSource from="Zoho CRM" detail="Enquiries from Meta ads, with Notes, Follow-Up log, Calls and the calling-round remarks columns" />
    </section>
  );
}
