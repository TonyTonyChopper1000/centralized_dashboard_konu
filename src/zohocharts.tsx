import { useId } from "react";
import type { ZCount, ZStage } from "../api/zoho";
import { count, shortDate } from "./meta";
import { Breakdown } from "./breakdown";
import { useChartHover } from "./hover";

/* The pipeline is ordered, so its steps share one blue ramp, light → dark (the same ramp as the sheet stages). */
const RAMP = ["var(--ramp-1)", "var(--ramp-2)", "var(--ramp-3)", "var(--ramp-4)", "var(--ramp-5)", "var(--ramp-6)"];

/* ---------- the pipeline: six steps from enquiry to won deal ---------- */

/* The hero form: one band that narrows from the first step to the last, with each step's share of the
   one before sitting where the band narrows. Thickness is on a log scale so a 6 still shows beside a
   1,874; the numbers above the band are the exact counts. Phones get the plain list. */
const BAND_H = 96;
function FlowBand({ steps }: { steps: { n: number }[] }) {
  const gid = `zflow-g${useId().replace(/:/g, "")}`;
  const n = steps.length;
  const top = Math.max(1, steps[0]?.n ?? 1);
  const thick = (v: number) => (v <= 0 ? 4 : 10 + (BAND_H - 18) * (Math.log(v + 1) / Math.log(top + 1)));
  const W = n * 100; // one 100-unit column per step; the svg stretches to the list's width
  const mid = BAND_H / 2;
  const cx = (i: number) => i * 100 + 50;
  // top edge left to right, then bottom edge right to left, eased between step centres
  const ys = steps.map((s) => thick(s.n) / 2);
  let d = `M0 ${mid - ys[0]} L${cx(0)} ${mid - ys[0]}`;
  for (let i = 1; i < n; i++) d += ` C${cx(i - 1) + 50} ${mid - ys[i - 1]} ${cx(i) - 50} ${mid - ys[i]} ${cx(i)} ${mid - ys[i]}`;
  d += ` L${W} ${mid - ys[n - 1]} L${W} ${mid + ys[n - 1]} L${cx(n - 1)} ${mid + ys[n - 1]}`;
  for (let i = n - 2; i >= 0; i--) d += ` C${cx(i + 1) - 50} ${mid + ys[i + 1]} ${cx(i) + 50} ${mid + ys[i]} ${cx(i)} ${mid + ys[i]}`;
  d += ` L0 ${mid + ys[0]} Z`;
  return (
    <svg className="zflow-band" viewBox={`0 0 ${W} ${BAND_H}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
          {steps.map((_, i) => (
            <stop key={i} offset={`${((i + 0.5) / n) * 100}%`} stopColor={RAMP[Math.min(i, RAMP.length - 1)]} />
          ))}
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${gid})`} className="zflow-shape" />
    </svg>
  );
}

export function ZPipeline({
  steps,
  changed,
  label = "Sales pipeline in Zoho",
  flow = false,
  rate,
}: {
  steps: { k: string; label: string; n: number; note: string }[];
  changed: string[];
  label?: string;
  flow?: boolean;
  /** how the step-to-step pill reads; defaults to "N% of previous" */
  rate?: (n: number, prev: { label: string; n: number }) => string;
}) {
  const top = Math.max(1, steps[0]?.n ?? 1);
  const list = (
    <ol className={`zpipe ${flow ? "is-flow" : ""}`} aria-label={label} style={{ "--n": steps.length } as React.CSSProperties}>
      {steps.map((s, i) => {
        const prev = steps[i - 1];
        const step = prev && prev.n ? Math.round((s.n / prev.n) * 100) : null;
        const share = (s.n / top) * 100;
        return (
          <li
            key={s.k}
            className={`zstep ${changed.includes(s.k) ? "is-changed" : ""}`}
            style={{ "--c": RAMP[i], "--i": i } as React.CSSProperties}
          >
            <span className="zstep-l">{s.label}</span>
            <span className="zstep-n">{count(s.n)}</span>
            <span className="zstep-note">{s.note}</span>
            {step !== null && (
              <span className="zstep-rate" title={`${step}% of ${prev.label.toLowerCase()}`}>
                {rate ? rate(s.n, prev) : `${step}% of previous`}
              </span>
            )}
            <span className="zstep-track" aria-hidden>
              <span style={{ width: `${s.n ? Math.max(3, share) : 0}%` }} />
            </span>
          </li>
        );
      })}
    </ol>
  );
  if (!flow) return list;
  return (
    <div className="zflow">
      {list}
      <div className="zflow-track" aria-hidden>
        <FlowBand steps={steps} />
        {/* enquiries moving through: three dots ride the band's centre line, left to right */}
        <span className="zflow-dot" />
        <span className="zflow-dot" />
        <span className="zflow-dot" />
      </div>
    </div>
  );
}

/* ---------- weekly: enquiries in and calls made, side by side ---------- */

export function ZWeeks({
  enquiries,
  calls,
}: {
  enquiries: { week: string; count: number }[];
  calls: { week: string; count: number }[];
}) {
  const { hover, setHover, keys } = useChartHover(enquiries.length);
  // one shared scale: each half is as tall as its own busiest week, so neither wastes room
  const upPeak = Math.max(1, ...enquiries.map((w) => w.count));
  const downPeak = Math.max(1, ...calls.map((w) => w.count));
  const upShare = upPeak / (upPeak + downPeak);
  const last = enquiries.length - 1;
  const label = (i: number) =>
    i === last ? "This week" : `Week of ${shortDate(enquiries[i].week)}`;
  const shown = hover ?? last;
  return (
    <div className="zweeks-wrap">
      <p className="zweeks-read" aria-live="polite">
        <strong>{label(shown)}</strong>
        <span>
          <i className="zk is-enq" /> {enquiries[shown].count} enquiries in
          <em className="zdir">above the line</em>
        </span>
        <span>
          <i className="zk is-call" /> {calls[shown]?.count ?? 0} calls made
          <em className="zdir">below</em>
        </span>
      </p>
      <div
        className="zweeks"
        style={{ "--up": upShare } as React.CSSProperties}
        {...keys}
        role="group"
        aria-roledescription="chart"
        aria-label={`Last 12 weeks. Enquiries: ${enquiries.map((w) => w.count).join(", ")}. Calls: ${calls.map((w) => w.count).join(", ")}. Use the arrow keys to read each week.`}
      >
        {enquiries.map((w, i) => (
          <div
            key={w.week}
            className={`zweek ${hover === i ? "is-on" : ""} ${i === last ? "is-now" : ""}`}
            onMouseEnter={() => setHover(i)}
          >
            <span className="zweek-bars is-mirror">
              <span className="zweek-half is-up">
                <span
                  className="is-enq"
                  style={{ height: `${Math.max(w.count ? 3 : 0, (w.count / upPeak) * 100)}%` }}
                />
              </span>
              <span className="zweek-half is-down">
                <span
                  className="is-call"
                  style={{ height: `${Math.max(calls[i]?.count ? 3 : 0, ((calls[i]?.count ?? 0) / downPeak) * 100)}%` }}
                />
              </span>
            </span>
            <span className="zweek-l">
              {i % 2 === last % 2 ? shortDate(w.week) : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- lead temperature: one bar, coldest to hottest ---------- */

export function ZTemperature({ items }: { items: ZCount[] }) {
  return <Breakdown items={items} label="Lead warmth" />;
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
