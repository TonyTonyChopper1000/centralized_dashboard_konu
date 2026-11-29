import { ArrowLeft, RefreshCw, TrendingUp } from "lucide-react";
import { ChartSource } from './shared'
import { DECISIONS } from "./data";
import { STATUS_WORD, href, useLiveTeams } from "./shared";
import { TeamSwitcher } from "./TeamPage";
import { refreshBusiness, useBusiness, type BizOk } from "./business";
import { ago, compactRupees, count, shortDate } from "./meta";
import {
  AdFollowUp,
  FollowUps,
  MiniBars,
  OwnerStack,
  RankBars,
  SiteVisitSplit,
  Sources,
  StageBars,
} from "./bizcharts";
import { pipelineSteps, refreshZoho, statusCount, useZoho } from "./zoho";
import { ZDeals, ZPipeline, ZTemperature, ZWeeks } from "./zohocharts";

const secs = (min: number) =>
  min < 1 ? `${Math.round(min * 60)} s` : `${min.toFixed(1)} min`;

function ZohoSection() {
  const z = useZoho();
  const d = z.data;
  return (
    <section className="group" aria-labelledby="zoho-h">
      <div className="group-head">
        <h2 id="zoho-h" className="group-title">
          Zoho CRM
        </h2>
        <span className="source-line">
          <span className="live-tag">Live</span>
          {d?.lastChange && (
            <span className="muted">Last edit in Zoho {ago(d.lastChange)}</span>
          )}
          <span className="muted">
            {z.checkedAt ? `Checked ${ago(z.checkedAt)}` : "Checking…"}
          </span>
          <button
            className="btn-quiet"
            onClick={() => refreshZoho(true)}
            disabled={z.loading}
            aria-busy={z.loading}
          >
            <RefreshCw
              size={15}
              aria-hidden
              className={z.loading ? "spin" : ""}
            />{" "}
            {z.loading ? "Checking" : "Refresh"}
          </button>
        </span>
      </div>

      {z.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not read Zoho CRM.</strong> {z.error}.{" "}
          {d
            ? "Showing the last numbers that loaded."
            : "No numbers are shown rather than guesses."}
        </div>
      )}
      {!d && !z.error && <div className="skeleton" aria-hidden />}

      {d && (
        <>
          <section className="panel" aria-labelledby="zpipe-h">
            <h3 id="zpipe-h" className="panel-title">
              Pipeline, enquiry to deal
            </h3>
            <p className="muted panel-sub">
              Every step counted live in Zoho · the % is how many made it from
              the step before
            </p>
            <ZPipeline steps={pipelineSteps(d)} changed={z.changedKeys} />
            <ChartSource from="Zoho CRM" detail="Enquiries, Site Visits, Offers and Deals modules" />
          </section>

          <div className="mk-grid two">
            <section className="panel" aria-labelledby="zweek-h">
              <h3 id="zweek-h" className="panel-title">
                Enquiries in, calls out
              </h3>
              <p className="muted panel-sub">
                {count(d.enquiries.new30)} enquiries in 30 days (
                {d.enquiries.new30 >= d.enquiries.prev30 ? "+" : "−"}
                {count(Math.abs(d.enquiries.new30 - d.enquiries.prev30))} vs the
                30 before) · point at a week
              </p>
              <ZWeeks
                enquiries={d.enquiries.weekly}
                calls={d.activity.calls.weekly}
              />
              <ChartSource from="Zoho CRM" detail="Enquiries (created time) and Calls (call start time)" />
            </section>
            <section className="panel" aria-labelledby="ztemp-h">
              <h3 id="ztemp-h" className="panel-title">
                How warm the leads are
              </h3>
              <p className="muted panel-sub">
                {count(statusCount(d, "Warm", "Hot"))} of{" "}
                {count(d.enquiries.total)} enquiries are warm or hot
              </p>
              <ZTemperature items={d.enquiries.byStatus} />
              <div className="zsrc">
                <div>
                  <h4 className="sub-h">Where they come from</h4>
                  <RankBars
                    items={d.enquiries.bySource}
                  />
                </div>
                {d.enquiries.byPlatform.length > 0 && (
                  <div>
                    <h4 className="sub-h">Ad platform</h4>
                    <RankBars items={d.enquiries.byPlatform} />
                  </div>
                )}
              </div>
              <ChartSource from="Zoho CRM" detail="Enquiries: Client Status, Lead Source and ad platform fields" />
            </section>
          </div>

          <div className="mk-grid two">
            <section
              className={`panel ${z.changedKeys.includes("deals") ? "is-changed" : ""}`}
              aria-labelledby="zdeal-h"
            >
              <h3 id="zdeal-h" className="panel-title">
                Deals by stage
              </h3>
              <p className="muted panel-sub">
                {d.deals.total} deal{d.deals.total === 1 ? "" : "s"} in Zoho
                {d.deals.closingSoon > 0 &&
                  ` · ${d.deals.closingSoon} due to close in the next 30 days`}
                {d.deals.pastClose > 0 &&
                  ` · ${d.deals.pastClose} past the closing date`}
              </p>
              <ZDeals stages={d.deals.stages} />
              {d.deals.withAmount === 0 ? (
                <p className="zhint">
                  No deal amounts are filled in Zoho yet. Add them and the
                  pipeline value shows here.
                </p>
              ) : (
                <p className="zhint">
                  Open value {compactRupees(d.deals.openValue)} · won{" "}
                  {compactRupees(d.deals.wonValue)}
                </p>
              )}
              {d.deals.lost > 0 && (
                <>
                  <h4 className="sub-h">Why deals were lost</h4>
                  <RankBars items={d.deals.lossReasons} />
                </>
              )}
              <ChartSource from="Zoho CRM" detail="Deals: Stage, Amount, Closing Date and Reason for Loss" />
            </section>
            <section className="panel" aria-labelledby="zact-h">
              <h3 id="zact-h" className="panel-title">
                Team activity
              </h3>
              <p className="muted panel-sub">
                Logged in Zoho · team totals, not per person
              </p>
              <div className="fup-tiles ztiles">
                <div
                  className={`fup-tile is-plain ${z.changedKeys.includes("calls") ? "is-changed" : ""}`}
                >
                  <span className="fup-n">
                    {count(d.activity.calls.last30)}
                  </span>
                  <span className="fup-l">Calls, 30 days</span>
                  <span className="ztile-note">
                    {count(d.activity.calls.prev30)} the 30 before
                  </span>
                </div>
                <div className="fup-tile is-plain">
                  <span className="fup-n">
                    {d.activity.calls.avgMinutes === null
                      ? "—"
                      : secs(d.activity.calls.avgMinutes)}
                  </span>
                  <span className="fup-l">Average call</span>
                  <span className="ztile-note">
                    {count(d.activity.calls.total)} calls in all
                  </span>
                </div>
                <div
                  className={`fup-tile is-plain ${z.changedKeys.includes("logs") ? "is-changed" : ""}`}
                >
                  <span className="fup-n">
                    {d.activity.followUpLogs === null
                      ? "—"
                      : count(d.activity.followUpLogs)}
                  </span>
                  <span className="fup-l">Follow-ups logged</span>
                  <span className="ztile-note">All time</span>
                </div>
                <div className="fup-tile is-plain">
                  <span className="fup-n">{d.activity.meetings.next7}</span>
                  <span className="fup-l">Meetings, next 7 days</span>
                  <span className="ztile-note">
                    {d.activity.meetings.last30} in the last 30
                  </span>
                </div>
                <div
                  className={`fup-tile ${d.enquiries.untouched ? "is-warn" : "is-ok"}`}
                >
                  <span className="fup-n">{count(d.enquiries.untouched)}</span>
                  <span className="fup-l">Enquiries with no status</span>
                  <span className="ztile-note">
                    {d.enquiries.untouched ? "Need a first call" : "All rated"}
                  </span>
                </div>
                <div
                  className={`fup-tile ${d.activity.tasks.overdue ? "is-bad" : "is-plain"}`}
                >
                  <span className="fup-n">{d.activity.tasks.overdue}</span>
                  <span className="fup-l">Tasks overdue</span>
                  <span className="ztile-note">
                    {d.activity.tasks.open} open
                  </span>
                </div>
              </div>
              <h4 className="sub-h">Calls, by result</h4>
              <RankBars items={d.activity.calls.byResult} />
              <ChartSource from="Zoho CRM" detail="Calls, Meetings, Tasks and Follow-Up Logs" />
            </section>
          </div>
        </>
      )}
    </section>
  );
}

const monthLabel = (m: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(
    new Date(`${m}-01T00:00:00Z`),
  );

function Figures({ d, changed }: { d: BizOk; changed: string[] }) {
  const s = d.sales;
  const at = (st: string) =>
    s.pipeline.stages.find((x) => x.stage === st)?.count ?? 0;
  const pct = s.campaigns.total
    ? Math.round((s.campaigns.followedUp / s.campaigns.total) * 100)
    : 0;
  const flash = (k: string) => (changed.includes(k) ? "is-changed" : "");
  const items = [
    {
      k: "pipeline",
      valueTone: "",
      label: "Active leads",
      value: count(s.pipeline.total),
      note: `${s.pipeline.byOwner.length} people on them`,
      tone: "muted",
    },
    {
      k: "stages",
      label: "Site visit or negotiating",
      value: count(at("Site visit") + at("Negotiation")),
      note: `${at("Closed")} closed`,
      tone: "muted",
    },
    {
      k: "overdue",
      label: "Follow-ups overdue",
      value: count(s.leads.followUps.overdue),
      note: s.leads.followUps.overdue
        ? `${s.leads.followUps.today} due today`
        : "All on time",
      tone: s.leads.followUps.overdue ? "muted" : "is-ok",
      valueTone: s.leads.followUps.overdue ? "is-bad" : "",
    },
    {
      k: "followed",
      label: "Ad leads followed up",
      value: `${pct}%`,
      note: `${count(s.campaigns.followedUp)} of ${count(s.campaigns.total)}`,
      tone: pct >= 60 ? "is-ok" : "is-warn",
    },
    {
      k: "revenue",
      label: "Expected revenue",
      value: compactRupees(s.leads.expectedRevenue),
      note: "From open leads",
      tone: "muted",
    },
    {
      k: "mandates",
      label: "Mandates",
      value: count(s.pipeline.mandates),
      note: `${s.campaigns.inventoryRequests} inventory requests`,
      tone: "muted",
    },
  ];
  return (
    <section className="figures" aria-label="Sales numbers">
      {items.map((f) => (
        <div key={f.k} className={`figure ${flash(f.k)}`}>
          <p className="kpi-label">{f.label}</p>
          <p className={`kpi-value ${"valueTone" in f ? f.valueTone : ""}`}>
            {f.value}
          </p>
          <p className={`metric-note ${f.tone}`}>{f.note}</p>
        </div>
      ))}
    </section>
  );
}

export default function SalesPage() {
  const b = useBusiness();
  const z = useZoho();
  const changes = [...z.changes, ...b.changes];
  const { teams, alerts } = useLiveTeams();
  const team = teams.find((t) => t.id === "sales")!;
  const d = b.data;
  const mine = alerts.filter((a) => a.team === "sales");
  const decisions = DECISIONS.filter((x) => x.team === "sales");
  const today = new Date(Date.now() + 5.5 * 3600_000)
    .toISOString()
    .slice(0, 10);

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="sales" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <TrendingUp size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">Sales</h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden />{" "}
            {d
              ? `${STATUS_WORD[team.status]} · ${team.headline}`
              : team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="live-tag">
            Live from Zoho CRM and the team sheets
          </span>
        </div>
      </div>

      {changes.length > 0 && (
        <section
          className="changes"
          aria-label="What changed since the last check"
        >
          <span className="changes-title">New since last check</span>
          <ul>
            {changes.map((c) => (
              <li key={c.key} className={`change is-${c.tone}`}>
                {c.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ZohoSection />

      <section className="group" aria-labelledby="sheets-h">
        <div className="group-head">
          <h2 id="sheets-h" className="group-title">
            Team sheets
          </h2>
          <span className="source-line">
            {d?.sales.pipeline.asOf && (
              <span className="muted">
                Sheet dated {shortDate(d.sales.pipeline.asOf)}
              </span>
            )}
            <span className="muted">
              {b.checkedAt ? `Checked ${ago(b.checkedAt)}` : "Checking…"}
            </span>
            <button
              className="btn-quiet"
              onClick={() => refreshBusiness(true)}
              disabled={b.loading}
              aria-busy={b.loading}
            >
              <RefreshCw
                size={15}
                aria-hidden
                className={b.loading ? "spin" : ""}
              />{" "}
              {b.loading ? "Checking" : "Refresh"}
            </button>
          </span>
        </div>

        {b.error && (
          <div className="notice is-warn" role="alert">
            <strong>Could not read the sales sheets.</strong> {b.error}.{" "}
            {d
              ? "Showing the last numbers that loaded."
              : "No numbers are shown rather than guesses."}
          </div>
        )}

        {!d && !b.error && <div className="skeleton" aria-hidden />}

        {d && (
          <>
            <Figures d={d} changed={b.changedKeys} />

            <div className="mk-grid">
              <section className="panel" aria-labelledby="pipe-h">
                <h3 id="pipe-h" className="panel-title">
                  Pipeline by stage
                </h3>
                <p className="muted panel-sub">
                  {d.sales.pipeline.total} active leads · point at a stage to
                  see the sheet’s own wording
                </p>
                <div className="pipe-split">
                  <StageBars
                    stages={d.sales.pipeline.stages}
                    raw={d.sales.pipeline.raw}
                    total={d.sales.pipeline.total}
                  />
                  <div>
                    <h3 className="sub-h pipe-sub">
                      What clients are asking for
                    </h3>
                    <RankBars items={d.sales.pipeline.byRequirement} />
                  </div>
                </div>
                <ChartSource from="Active Leads Sheet" detail="“Active Leads” tab: Pipeline status and Requirement" />
              </section>
              <aside className="panel" aria-labelledby="s-alerts-h">
                <h3 id="s-alerts-h" className="panel-title">
                  Needs attention
                </h3>
                {mine.length === 0 ? (
                  <p className="empty">
                    <span className="dot is-ok" aria-hidden /> Nothing needs you
                    here.
                  </p>
                ) : (
                  <ul className="alerts">
                    {mine.map((a) => (
                      <li key={a.id} className="alert is-static">
                        <span className={`dot is-${a.level}`} aria-hidden />
                        <span className="alert-text">
                          <span>{a.text}</span>
                          <span className="muted">{a.ago}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {decisions.length > 0 && (
                  <>
                    <h3 className="sub-h">Your decisions</h3>
                    <ul className="decisions">
                      {decisions.map((x) => (
                        <li key={x.id} className="decision">
                          <span>{x.text}</span>
                          <span className="muted">due {x.due}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </aside>
            </div>

            <div className="mk-grid two">
              <div className="stack">
                <section className="panel" aria-labelledby="own-h">
                  <h3 id="own-h" className="panel-title">
                    Who holds which leads
                  </h3>
                  <p className="muted panel-sub">
                    Active leads per owner (POC), by stage
                  </p>
                  <OwnerStack owners={d.sales.pipeline.byOwner} />
                  <ChartSource from="Active Leads Sheet" detail="“Active Leads” tab: POC column" />
                </section>
                <section className="panel" aria-labelledby="call-h">
                  <h3 id="call-h" className="panel-title">
                    Interns’ calling
                  </h3>
                  <p className="muted panel-sub">
                    {d.sales.calling.total} people called · point at a stage for
                    the sheet’s wording
                  </p>
                  <StageBars
                    stages={d.sales.calling.stages}
                    raw={d.sales.calling.raw}
                    total={d.sales.calling.total}
                  />
                  <ChartSource from="Active Leads Sheet" detail="“Calling Sheet Interns” tab" />
                </section>
              </div>
              <section className="panel" aria-labelledby="fu-h">
                <h3 id="fu-h" className="panel-title">
                  Follow-ups
                </h3>
                <p className="muted panel-sub">
                  {d.sales.leads.total} leads with a follow-up date · next 14
                  days
                </p>
                <FollowUps
                  f={d.sales.leads.followUps}
                  calendar={d.sales.leads.calendar}
                />
                {d.sales.leads.bySalesPerson.length > 0 && (
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Salesperson</th>
                        <th scope="col" className="t-num">
                          Leads
                        </th>
                        <th scope="col" className="t-num">
                          Overdue
                        </th>
                        <th scope="col" className="t-num">
                          Expected revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.sales.leads.bySalesPerson.map((p) => (
                        <tr key={p.name}>
                          <th scope="row">{p.name}</th>
                          <td className="t-num">{p.total}</td>
                          <td
                            className={`t-num ${p.overdue ? "is-bad" : "muted"}`}
                          >
                            {p.overdue || "—"}
                          </td>
                          <td className="t-num">
                            {p.revenue ? compactRupees(p.revenue) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <ChartSource from="Active Leads Sheet" detail="“Leads” tab: follow-up date, salesperson, closing revenue" />
              </section>
            </div>

            <div className="mk-grid two">
              <section className="panel" aria-labelledby="adfu-h">
                <h3 id="adfu-h" className="panel-title">
                  Ad leads followed up
                </h3>
                <p className="muted panel-sub">
                  Leads from Meta forms with a status or note written by the
                  team
                </p>
                <AdFollowUp projects={d.sales.campaigns.projects} />
                {d.sales.campaigns.byMonth.length > 0 && (
                  <>
                    <h3 className="sub-h">Ad leads arriving, by month</h3>
                    <MiniBars
                      items={d.sales.campaigns.byMonth.map((m) => ({
                        label: monthLabel(m.month),
                        value: m.count,
                      }))}
                    />
                  </>
                )}
                <ChartSource from="Leads of Both Campaign and Campaign leads sheets" detail="Meta lead-form tabs" />
              </section>
              <section className="panel" aria-labelledby="sv-h">
                <h3 id="sv-h" className="panel-title">
                  Site visits
                </h3>
                <p className="muted panel-sub">
                  {d.sales.siteVisits.leads} leads ·{" "}
                  {d.sales.siteVisits.sourced} properties sourced for them
                </p>
                <SiteVisitSplit
                  done={d.sales.siteVisits.done}
                  pending={d.sales.siteVisits.pending}
                  rejected={d.sales.siteVisits.rejected}
                />
                <h3 className="sub-h">Coming up</h3>
                {d.sales.siteVisits.upcoming.length === 0 ? (
                  <p className="muted">
                    No visits with an expected date ahead.
                  </p>
                ) : (
                  <ul className="svup">
                    {d.sales.siteVisits.upcoming.map((u) => (
                      <li
                        key={u.date}
                        className={u.date === today ? "is-today" : ""}
                      >
                        <span className="svup-date">{shortDate(u.date)}</span>
                        <span>
                          {u.count} visit{u.count > 1 ? "s" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <ChartSource from="Active Leads Sheet" detail="“Inventory bussiness site visit” tab" />
              </section>
            </div>

            <section className="panel src-panel" aria-labelledby="ssrc-h">
              <h3 id="ssrc-h" className="panel-title">
                Where these numbers come from
              </h3>
              <p className="muted panel-sub">
                Read live from SharePoint every few minutes. Only totals are
                shown here; names and numbers stay in the sheets.
              </p>
              <Sources
                sources={d.sources}
                keys={["active", "campaignA", "campaignB"]}
              />
            </section>
          </>
        )}
      </section>
    </>
  );
}
