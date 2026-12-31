import type { CSSProperties } from "react";
import type { ZCount, ZStage } from "../api/zoho";
import { count, shortDate } from "./meta";
import { Breakdown } from "./breakdown";
import { useChartHover } from "./hover";

/* ---------- a pipeline ---------- */

type Step = { k: string; label: string; n: number; note: string };

/* A stepped funnel on a true scale: each column is as tall as its count, the hatched part above it is what
   didn't come through from the step before, and a slope joins the two. With a dozen or fewer at the start,
   each record is its own block. When the last step is a sliver of the first (ad views to leads), `per100`
   draws each step as its share of every 100 in the step before instead. */
export function ZPipeline({
  steps,
  changed,
  label = "Sales pipeline in Zoho",
  per100 = false,
  rate,
}: {
  steps: Step[];
  changed: string[];
  label?: string;
  per100?: boolean;
  /** how the step-to-step figure reads; defaults to "N% of previous" */
  rate?: (n: number, prev: { label: string; n: number }) => string;
}) {
  const top = Math.max(...steps.map((s) => s.n));
  if (!top) return <p className="viz-empty">Nothing has entered this pipeline yet.</p>;
  const drops = steps.map((s, i) => (i ? Math.max(0, steps[i - 1].n - s.n) : 0));
  const worst = steps.length > 3 ? drops.indexOf(Math.max(...drops)) : -1;
  const rateOf = (s: Step, prev?: Step) => (prev && prev.n ? (rate ? rate(s.n, prev) : `${Math.round((s.n / prev.n) * 100)}% of previous`) : null);
  return (
    <ol
      className={`fn ${per100 ? "is-per100" : ""} ${top <= 12 ? "is-units" : ""}`}
      aria-label={label}
      style={{ "--n": steps.length, "--top": top } as CSSProperties}
    >
      {steps.map((s, i) => {
        const prev = steps[i - 1];
        const next = steps[i + 1];
        const h = (n: number) => (n > 0 ? Math.max(0.012, n / top) : 0);
        const share = prev && prev.n ? Math.min(1, s.n / prev.n) : 1;
        const r = rateOf(s, prev);
        return (
          <li
            key={s.k}
            className={`fn-step ${changed.includes(s.k) ? "is-changed" : ""} ${drops[i] && i === worst ? "is-worst" : ""}`}
            style={{ "--h": h(s.n), "--was": h(prev && prev.n > s.n ? prev.n : s.n), "--next": h(next?.n ?? 0), "--c": `var(--ramp-${Math.min(6, i + 2)})` } as CSSProperties}
          >
            <span className="fn-l">{s.label}</span>
            <span className="fn-n">{count(s.n)}</span>
            <span className="fn-note">{s.note}</span>
            {per100 ? (
              prev ? (
                <span className="fn-100" aria-hidden>
                  {Array.from({ length: 100 }, (_, k) => (
                    <i key={k} className={share * 100 > k ? "is-lit" : ""} style={{ "--f": `${Math.max(0, Math.min(1, share * 100 - k)) * 100}%` } as CSSProperties} />
                  ))}
                </span>
              ) : (
                <span className="fn-100 is-all" aria-hidden>
                  {Array.from({ length: 100 }, (_, k) => (
                    <i key={k} className="is-lit" style={{ "--f": "100%" } as CSSProperties} />
                  ))}
                </span>
              )
            ) : (
              <span className="fn-plot" aria-hidden>
                <span className="fn-gone" />
                <span className="fn-bar" />
                {next && <span className="fn-join" />}
              </span>
            )}
            <span className="fn-foot">
              {r ? <span className="fn-rate">{r}</span> : <span className="fn-rate is-start">{per100 ? "Every 100 of these" : "Start"}</span>}
              {!per100 && drops[i] > 0 && (
                <span className="fn-drop">
                  {count(drops[i])} fewer{i === worst ? ", the biggest drop" : ""}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- weekly: are calls keeping up with enquiries? ---------- */

/* Two dots a week on one shared scale, joined, so the gap between enquiries in and calls made is the mark. */
export function ZWeeks({
  enquiries,
  calls,
}: {
  enquiries: { week: string; count: number }[];
  calls: { week: string; count: number }[];
}) {
  const { hover, setHover, keys } = useChartHover(enquiries.length);
  if (!enquiries.length) return <p className="viz-empty">No weeks to show yet.</p>;
  const last = enquiries.length - 1;
  const at = (i: number) => calls[i]?.count ?? 0;
  const peak = Math.max(1, ...enquiries.map((w) => w.count), ...calls.map((w) => w.count));
  const p = 10 ** Math.floor(Math.log10(peak));
  const top = ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => (peak * 1.04) / p <= k) ?? 12) * p;
  const label = (i: number) => (i === last ? "This week so far" : `Week of ${shortDate(enquiries[i].week)}`);
  const shown = hover ?? last;
  return (
    <div className="dbl">
      <p className="dbl-read" aria-live="polite">
        <strong>{label(shown)}</strong>
        <span>
          <i className="is-enq" aria-hidden /> {count(enquiries[shown].count)} enquiries in
        </span>
        <span>
          <i className="is-call" aria-hidden /> {count(at(shown))} calls made
        </span>
      </p>
      <div
        className={`dbl-plot ${hover === null ? "" : "has-on"}`}
        {...keys}
        role="group"
        aria-roledescription="chart"
        aria-label={`Last ${enquiries.length} weeks. Enquiries: ${enquiries.map((w) => w.count).join(", ")}. Calls: ${enquiries.map((_, i) => at(i)).join(", ")}. Use the arrow keys to read each week.`}
      >
        <span className="dbl-axis" aria-hidden>
          <span>{count(top)}</span>
          <span>{count(top / 2)}</span>
          <span>0</span>
        </span>
        <span className="dbl-cols" aria-hidden>
          {enquiries.map((w, i) => {
            const e = w.count / top;
            const c = at(i) / top;
            return (
              <span
                key={w.week}
                className={`dbl-col ${hover === i ? "is-on" : ""} ${i === last ? "is-now" : ""} ${c < e ? "is-short" : ""}`}
                style={{ "--e": e, "--k": c, "--lo": Math.min(e, c), "--gap": Math.abs(e - c) } as CSSProperties}
                onPointerEnter={() => setHover(i)}
              >
                <span className="dbl-slot">
                  <span className="dbl-gap" />
                  <span className="dbl-call" />
                  <span className="dbl-enq" />
                </span>
                <span className="dbl-l">{(last - i) % 3 === 0 ? shortDate(w.week) : ""}</span>
              </span>
            );
          })}
        </span>
      </div>
      <p className="viz-key">
        <i className="k-short" aria-hidden /> fewer calls than enquiries <i className="k-ahead" aria-hidden /> more calls than enquiries
      </p>
    </div>
  );
}

/* ---------- lead temperature: one bar, coldest to hottest ---------- */

export function ZTemperature({ items }: { items: ZCount[] }) {
  return <Breakdown items={items} label="Lead warmth" noun="person" />;
}

/* ---------- deals: every stage in Zoho's order, one dot per deal ---------- */

export function ZDeals({ stages }: { stages: ZStage[] }) {
  const groups: { kind: ZStage["kind"]; title: string }[] = [
    { kind: "open", title: "Open" },
    { kind: "won", title: "Won" },
    { kind: "lost", title: "Lost" },
  ];
  return (
    <div className="zdeals">
      {groups.map((g) => {
        const list = stages.filter((s) => s.kind === g.kind);
        return (
          <div key={g.kind} className={`zdeal-group is-${g.kind}`}>
            <h3 className="zdeal-h">
              {g.title}{" "}
              <span className="muted">
                {list.reduce((n, s) => n + s.count, 0)}
              </span>
            </h3>
            {list.length === 0 ? (
              <p className="muted zdeal-none">None yet</p>
            ) : (
              <ul>
                {list.map((s) => (
                  <li key={s.stage}>
                    <span className="zdeal-stage">{s.stage}</span>
                    <span
                      className="zdeal-dots"
                      role="img"
                      aria-label={`${s.count} deal${s.count === 1 ? "" : "s"}`}
                    >
                      {Array.from({ length: Math.min(s.count, 12) }, (_, i) => (
                        <i key={i} />
                      ))}
                      {s.count > 12 && (
                        <span className="muted">+{s.count - 12}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
