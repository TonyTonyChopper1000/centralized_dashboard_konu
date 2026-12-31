/* Marketing: the last six months of Meta ad spend, split by project, with business leads and cost per
   lead under each month. Pick a month to see its projects and how it compares with the month before.
   Every figure is from api/meta.ts's monthly series; nothing is estimated. */
import { useState, type CSSProperties } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { ChartSource } from "./shared";
import { Details, InShort } from "./ui";
import { Nil } from "./bits";
import { count, leadCost, rupees, type MetaOk } from "./meta";

type Month = MetaOk["monthly"][number];

const monthName = (m: string, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat("en-IN", { month: style, timeZone: "UTC" }).format(
    new Date(`${m}-01T00:00:00Z`),
  );
const perLead = (m: Month) => leadCost(m);
// short amounts for the column labels, so six of them fit side by side on a phone
const short = (n: number) =>
  n >= 1e7
    ? `₹${(n / 1e7).toFixed(1)} Cr`
    : n >= 1e5
      ? `₹${(n / 1e5).toFixed(1)} L`
      : n >= 1e3
        ? `₹${Math.round(n / 1e3)}k`
        : `₹${Math.round(n)}`;

export function MonthByMonth({
  d,
  colorOf,
  thisMonth,
}: {
  d: MetaOk;
  colorOf: (project: string) => string;
  thisMonth: string;
}) {
  const months = d.monthly;
  const [pick, setPick] = useState(
    Math.max(
      0,
      months.length -
        1 -
        (months[months.length - 1]?.month === thisMonth ? 1 : 0),
    ),
  );
  const series = [...d.chartProjects, "Other", "Hiring"].filter((s) =>
    months.some((m) => (m.byProject?.[s]?.spend ?? 0) > 0),
  );
  const partOf = (m: Month, s: string) =>
    s === "Other"
      ? Object.entries(m.byProject ?? {})
          .filter(([k]) => !d.chartProjects.includes(k) && k !== "Hiring")
          .reduce((t, [, v]) => t + v.spend, 0)
      : (m.byProject?.[s]?.spend ?? 0);
  const leadsOf = (m: Month, s: string) =>
    s === "Other"
      ? Object.entries(m.byProject ?? {})
          .filter(([k]) => !d.chartProjects.includes(k) && k !== "Hiring")
          .reduce((t, [, v]) => t + v.leads, 0)
      : (m.byProject?.[s]?.leads ?? 0);
  const peak = Math.max(1, ...months.map((m) => m.spend));
  const full = months.filter(
    (m) => m.month !== thisMonth && perLead(m) !== null,
  );
  const cheapest = [...full].sort((a, b) => perLead(a)! - perLead(b)!)[0];
  const busiest = [...full].sort((a, b) => b.leads - a.leads)[0];
  const sel = months[pick];
  const prev = months[pick - 1];
  const selCpl = sel ? perLead(sel) : null;
  const prevCpl = prev ? perLead(prev) : null;
  const change =
    selCpl && prevCpl ? Math.round(((selCpl - prevCpl) / prevCpl) * 100) : null;
  // the cost-per-lead line has its own lane under the columns, from ₹0 at the bottom
  const dearest = Math.max(1, ...months.map((m) => perLead(m) ?? 0));
  const laneY = (v: number) => 92 - (v / dearest) * 80;
  const color = (s: string) => (s === "Hiring" ? "var(--hatch)" : colorOf(s));

  return (
    <section className="panel" aria-labelledby="mon-h">
      <h2 id="mon-h" className="panel-title">
        Month by month
      </h2>
      <p className="muted panel-sub">
        Last 6 months of ad spend by project · leads and cost per lead leave out
        hiring ads
      </p>
      {cheapest && busiest && (
        <InShort>
          <strong>{monthName(busiest.month)}</strong> brought the most leads (
          {count(busiest.leads)}).{" "}
          {cheapest.month === busiest.month ? (
            "It was also"
          ) : (
            <>{monthName(cheapest.month)} was</>
          )}{" "}
          the cheapest per lead at <strong>{rupees(perLead(cheapest)!)}</strong>
          .
        </InShort>
      )}
      <div className="mbm-wrap">
        <div>
          <ul className="mbm-legend" aria-label="Projects">
            {series.map((s) => (
              <li key={s}>
                <span
                  className="mbm-sw"
                  style={{ background: color(s) }}
                  aria-hidden
                />
                {s}
              </li>
            ))}
          </ul>
          <div className="mbm" role="group" aria-label="Pick a month">
            {months.map((m, i) => {
              const cpl = perLead(m);
              const now = m.month === thisMonth;
              return (
                <button
                  key={m.month}
                  type="button"
                  className={`mbm-col ${i === pick ? "is-on" : ""} ${now ? "is-now" : ""}`}
                  aria-pressed={i === pick}
                  onClick={() => setPick(i)}
                  style={{ "--i": i } as CSSProperties}
                  aria-label={`${monthName(m.month)}${now ? " so far" : ""}: ${rupees(m.spend)} spent, ${count(m.leads)} leads${cpl ? `, ${rupees(cpl)} per lead` : ""}`}
                >
                  <span className="mbm-total">
                    {m.spend ? short(m.spend) : "–"}
                  </span>
                  <span className="mbm-bar" aria-hidden>
                    <span
                      className="mbm-stack"
                      style={{ height: `${(m.spend / peak) * 100}%` }}
                    >
                      {series.map((s) => {
                        const v = partOf(m, s);
                        return v > 0 ? (
                          <span
                            key={s}
                            style={{ flexGrow: v, background: color(s) }}
                          />
                        ) : null;
                      })}
                    </span>
                  </span>
                  <span className="mbm-m">
                    {monthName(m.month, "short")}
                    {now && <span className="mbm-so"> so far</span>}
                  </span>
                  <span className="mbm-leads">
                    {m.leads ? `${count(m.leads)} leads` : "No leads"}
                  </span>
                  <span className="mbm-lane" aria-hidden>
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                      {cpl !== null && i > 0 && perLead(months[i - 1]) !== null && (
                        <path d={`M0,${(laneY(cpl) + laneY(perLead(months[i - 1])!)) / 2}L50,${laneY(cpl)}`} />
                      )}
                      {cpl !== null && i < months.length - 1 && perLead(months[i + 1]) !== null && (
                        <path d={`M50,${laneY(cpl)}L100,${(laneY(cpl) + laneY(perLead(months[i + 1])!)) / 2}`} />
                      )}
                    </svg>
                    {cpl !== null && <i style={{ top: `${laneY(cpl)}%` }} />}
                  </span>
                  <span className="mbm-cpl">
                    {cpl ? `${short(cpl)} each` : " "}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="viz-key">Columns: ad spend by project. Line: cost per lead, on its own scale from ₹0.</p>
        </div>
        {sel && (
          <div className="mbm-detail" aria-live="polite">
            <p className="mbm-head">
              <strong>
                {monthName(sel.month)}
                {sel.month === thisMonth ? " so far" : ""}
              </strong>
              : {rupees(sel.spend)} spent, {count(sel.leads)} leads
              {selCpl ? `, ${rupees(selCpl)} per lead` : ""}.
              {change !== null && change !== 0 && prev && (
                <span className="mbm-chg">
                  {change < 0 ? (
                    <ArrowDownRight size={14} aria-hidden />
                  ) : (
                    <ArrowUpRight size={14} aria-hidden />
                  )}
                  {Math.abs(change)}% {change < 0 ? "cheaper" : "dearer"} per
                  lead than {monthName(prev.month)}
                </span>
              )}
            </p>
            <table className="table mbm-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col" className="t-num">
                    Spent
                  </th>
                  <th scope="col" className="t-num">
                    Leads
                  </th>
                  <th scope="col" className="t-num">
                    Per lead
                  </th>
                </tr>
              </thead>
              <tbody>
                {series
                  .map((s) => ({
                    s,
                    spend: partOf(sel, s),
                    leads: leadsOf(sel, s),
                  }))
                  .filter((r) => r.spend > 0 || r.leads > 0)
                  .sort((a, b) => b.spend - a.spend)
                  .map((r) => (
                    <tr key={r.s}>
                      <th scope="row">
                        <span
                          className="mbm-sw"
                          style={{ background: color(r.s) }}
                          aria-hidden
                        />{" "}
                        {r.s}
                      </th>
                      <td className="t-num" data-label="Spent">
                        {rupees(r.spend)}
                      </td>
                      <td className="t-num" data-label="Leads">
                        {r.s === "Hiring" ? (
                          <span className="muted">
                            {count(sel.hiring)} applicants
                          </span>
                        ) : r.leads ? (
                          count(r.leads)
                        ) : (
                          <Nil />
                        )}
                      </td>
                      <td className="t-num" data-label="Per lead">
                        {r.s !== "Hiring" && r.leads ? (
                          rupees(r.spend / r.leads)
                        ) : (
                          <Nil />
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Details label="Show all months as a table" openLabel="Hide the table">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" className="t-num">
                Spend
              </th>
              <th scope="col" className="t-num">
                Leads
              </th>
              <th scope="col" className="t-num">
                Per lead
              </th>
              <th scope="col" className="t-num">
                Hiring
              </th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((m) => {
              const c = perLead(m);
              return (
                <tr key={m.month}>
                  <th scope="row">{monthName(m.month)}</th>
                  <td className="t-num" data-label="Spend">
                    {m.spend ? rupees(m.spend) : <Nil />}
                  </td>
                  <td className="t-num" data-label="Leads">
                    {m.leads ? count(m.leads) : <Nil />}
                  </td>
                  <td className="t-num" data-label="Per lead">
                    {c ? rupees(c) : <Nil />}
                  </td>
                  <td className="t-num muted" data-label="Hiring">
                    {m.hiring ? count(m.hiring) : <Nil />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Details>
      <ChartSource
        from="Meta Ads"
        detail="monthly campaign insights: spend and leads, grouped into projects by campaign name"
      />
    </section>
  );
}
