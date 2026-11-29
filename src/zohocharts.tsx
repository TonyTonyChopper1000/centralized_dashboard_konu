import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { ZCount, ZStage } from "../api/zoho";
import { count, shortDate } from "./meta";

/* The pipeline is ordered, so its steps share one blue ramp, light → dark (the same ramp as the sheet stages). */
const RAMP = ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0f4a96", "#0b3a78"];

/* ---------- the pipeline: six steps from enquiry to won deal ---------- */

export function ZPipeline({
  steps,
  changed,
  label = "Sales pipeline in Zoho",
}: {
  steps: { k: string; label: string; n: number; note: string }[];
  changed: string[];
  label?: string;
}) {
  const top = Math.max(1, steps[0]?.n ?? 1);
  return (
    <ol className="zpipe" aria-label={label} style={{ "--n": steps.length } as React.CSSProperties}>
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
            {step !== null && (
              <span
                className="zstep-rate"
                title={`${step}% of ${prev.label.toLowerCase()}`}
              >
                <ChevronRight size={14} aria-hidden />
                {step}%
              </span>
            )}
            <span className="zstep-l">{s.label}</span>
            <span className="zstep-n">{count(s.n)}</span>
            <span className="zstep-note">{s.note}</span>
            <span className="zstep-track" aria-hidden>
              <span style={{ width: `${s.n ? Math.max(3, share) : 0}%` }} />
            </span>
          </li>
        );
      })}
    </ol>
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
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(
    1,
    ...enquiries.map((w) => w.count),
    ...calls.map((w) => w.count),
  );
  const last = enquiries.length - 1;
  const label = (i: number) =>
    i === last ? "This week" : `Week of ${shortDate(enquiries[i].week)}`;
  const shown = hover ?? last;
  return (
    <div className="zweeks-wrap">
      <p className="zweeks-read" aria-live="polite">
        <strong>{label(shown)}</strong>
        <span>
          <i className="zk is-enq" /> {enquiries[shown].count} enquiries
        </span>
        <span>
          <i className="zk is-call" /> {calls[shown]?.count ?? 0} calls
        </span>
      </p>
      <div
        className="zweeks"
        role="img"
        aria-label={`Last 12 weeks. Enquiries: ${enquiries.map((w) => w.count).join(", ")}. Calls: ${calls.map((w) => w.count).join(", ")}.`}
        onMouseLeave={() => setHover(null)}
      >
        {enquiries.map((w, i) => (
          <div
            key={w.week}
            className={`zweek ${hover === i ? "is-on" : ""} ${i === last ? "is-now" : ""}`}
            onMouseEnter={() => setHover(i)}
          >
            <span className="zweek-bars">
              <span
                className="is-enq"
                style={{ height: `${(w.count / peak) * 100}%` }}
              />
              <span
                className="is-call"
                style={{ height: `${((calls[i]?.count ?? 0) / peak) * 100}%` }}
              />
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

const TEMP: Record<string, string> = {
  "Not mentioned": "#ece8e0",
  New: "#c9def7",
  Cold: "#519ced",
  Warm: "#f47230",
  Hot: "#b8321a",
};

export function ZTemperature({ items }: { items: ZCount[] }) {
  const total = items.reduce((n, s) => n + s.count, 0) || 1;
  return (
    <div className="ztemp">
      <div
        className="ztemp-bar"
        role="img"
        aria-label={items.map((s) => `${s.label} ${s.count}`).join(", ")}
      >
        {items.map((s) => (
          <span
            key={s.label}
            className={s.label === "Not mentioned" ? "is-empty" : ""}
            style={{
              flexGrow: s.count,
              background: TEMP[s.label] ?? "#d6d1c7",
            }}
            title={`${s.label}: ${s.count}`}
          />
        ))}
      </div>
      <ul className="ztemp-keys">
        {items.map((s) => (
          <li key={s.label}>
            <i
              className={s.label === "Not mentioned" ? "is-empty" : ""}
              style={{ background: TEMP[s.label] ?? "#d6d1c7" }}
            />
            <span>{s.label}</span>
            <strong>{count(s.count)}</strong>
            <span className="muted">
              {Math.round((s.count / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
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
