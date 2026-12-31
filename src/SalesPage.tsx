import { useState } from "react";
import { RefreshCw, TrendingUp } from "lucide-react";
import { BlockedSheets, ChartSource, useLiveTeams } from "./shared";
import { AlertList, Group, InShort, JumpNav, KpiCard, KpiGrid, LivePill, PageHeader, StatusIcon } from "./ui";
import { Nil } from "./bits";
import { refreshBusiness, useBusiness, type BizOk } from "./business";
import { ago, compactRupees, count, shortDate } from "./meta";
import {
  AdFollowUp,
  DailyBars,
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
import { ZClients, ZFieldWork, ZHealth, ZOrigins } from "./zohomore";
import { ZAdFollow, ZAsks, ZNotes } from "./zohoinsight";
import { SalesFilterBar, SpanProvider, useSalesFilter, useSpan, useZohoView } from "./sfilter";

// biggest first, for the plain one-line summaries
const bySize = <T extends { count: number }>(xs: T[]) => [...xs].sort((a, b) => b.count - a.count);
const lc = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const topOf = <T extends { count: number }>(xs: T[]) => bySize(xs)[0];

const secs = (min: number) =>
  min < 1 ? `${Math.round(min * 60)} s` : `${min.toFixed(1)} min`;

type ZohoData = NonNullable<ReturnType<typeof useZoho>["data"]>;
const DAY_MS = 86_400_000;
const daysAgo = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / DAY_MS);

// same rule as the "Is Zoho filled in properly?" panel: under 80% filled, or values not on the dropdown list
const weakFields = (d: ZohoData) =>
  d.health.filter((h) => h.total > 0 && (Math.round((h.filled / h.total) * 100) < 80 || h.offList.length > 0)).length;

// Sales asked for the latest daily follow-up activity and the reasons behind it
function FollowUpDays({ d }: { d: ZohoData }) {
  const f = d.activity.followUps;
  const span = useSpan();
  return (
    <section className="panel" aria-labelledby="zfu-h">
      <h3 id="zfu-h" className="panel-title">
        Follow-ups, day by day
      </h3>
      <p className="muted panel-sub">Entries in Zoho’s follow-up log, last {span} days</p>
      {!f ? (
        <p className="zhint">The follow-up log couldn’t be read from Zoho. Check that the connection can see the Follow-Up module.</p>
      ) : (
        <>
          <InShort>
            <strong>{count(f.last7)}</strong> follow-up{f.last7 === 1 ? "" : "s"} logged in the last 7 days ({f.last7 >= f.prev7 ? "up" : "down"} from {count(f.prev7)} the week before)
            {f.last ? <>; the latest on {shortDate(f.last)}.</> : "."}
          </InShort>
          <DailyBars days={f.daily.map((x) => ({ date: x.date, value: x.count }))} noun="follow-ups" />
          <h4 className="sub-h">Why the follow-ups were made</h4>
          {f.reasonField && f.reasons.length > 0 ? (
            <>
              <RankBars items={f.reasons} />
              <p className="zhint">
                {f.reasonFromNotes
                  ? `Read from the “Follow-Up Notes” text of every entry, since the log has no reason field; one note can give more than one reason.${f.unclearNotes ? ` ${f.unclearNotes} notes said nothing the reader could use.` : ""}`
                  : `From the “${f.reasonField}” field, all entries.`}
              </p>
            </>
          ) : (
            <p className="zhint">
              The follow-up log has no reason recorded yet. Add a “Reason” picklist to Zoho’s Follow-Up module and fill it in, and the reasons show here.
            </p>
          )}
        </>
      )}
      <ChartSource from="Zoho CRM" detail="Follow-Up module: created time and notes" />
    </section>
  );
}

// Lost leads and deals won were not being kept up to date, so show how fresh each one is
function WonLost({ d }: { d: ZohoData }) {
  const span = useSpan();
  const rows = [
    { key: "won", label: "Deals won", n: d.deals.won, recent: d.deals.won30, last: d.deals.lastWon },
    { key: "lost", label: "Deals lost", n: d.deals.lost, recent: d.deals.lost30, last: d.deals.lastLost },
    { key: "leads", label: "Leads lost", n: d.enquiries.lost, recent: null, last: d.enquiries.lastLost },
  ];
  const stale = rows.filter((r) => !r.last || daysAgo(r.last) > 30);
  return (
    <section className="panel" aria-labelledby="zwl-h">
      <h3 id="zwl-h" className="panel-title">
        Won and lost: is it up to date?
      </h3>
      <p className="muted panel-sub">Counts from Zoho, with the date each was last changed</p>
      <InShort>
        {stale.length === 0 ? (
          <>All three were updated in the last 30 days.</>
        ) : (
          <>
            <strong>{stale.map((r, i) => (i ? r.label.toLowerCase() : r.label)).join(" and ")}</strong> {stale.length === 1 ? "hasn’t" : "haven’t"} been updated in Zoho for over 30 days.
            Ask Sales to mark won and lost in Zoho so these numbers are right.
          </>
        )}
      </InShort>
      <ul className="wl-list">
        {rows.map((r) => {
          const old = !r.last || daysAgo(r.last) > 30;
          return (
            <li key={r.key} className={old ? "is-stale" : ""}>
              <span className="wl-n">{count(r.n)}</span>
              <span className="wl-l">
                {r.label}
                {r.recent !== null && <span className="muted"> · {count(r.recent)} in the last {span} days</span>}
              </span>
              <span className="wl-when">
                {old && <StatusIcon level="warn" size={14} />}
                {r.last ? (old ? `Not updated since ${shortDate(r.last)}` : `Updated ${shortDate(r.last)}`) : "Never updated"}
              </span>
            </li>
          );
        })}
      </ul>
      {d.enquiries.lostReasons.length > 0 && (
        <>
          <h4 className="sub-h">Why leads were lost</h4>
          <RankBars items={d.enquiries.lostReasons} />
        </>
      )}
      <ChartSource from="Zoho CRM" detail="Deals: Stage and stage-change time; Leads: Client Status" />
    </section>
  );
}

function ZohoSection() {
  const all = useZoho();
  const [f, setF] = useSalesFilter();
  const z = useZohoView(f);
  const d = z.data;
  const D = f.days ?? 30;
  const sources = (all.data?.filter?.sources ?? d?.filter?.sources ?? []).map((x) => x.label);
  return (
    <SpanProvider value={D}>
    <section className="group" aria-labelledby="zoho-h">
      <div className="group-head">
        <h2 id="zoho-h" className="group-title">
          Zoho CRM
        </h2>
        <span className="source-line">
                    {d?.lastChange && (
            <span className="muted">Last edit in Zoho {ago(d.lastChange)}</span>
          )}
          <span className="muted">
            {z.checkedAt ? `Read from Zoho ${ago(z.checkedAt)}` : z.loading ? "Reading Zoho…" : "Not loaded"}
          </span>
        </span>
      </div>

      {z.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not read Zoho CRM.</strong> {z.error}.{" "}
          {d
            ? `These numbers were read ${z.checkedAt ? ago(z.checkedAt) : "earlier"}; they are removed once they are 30 minutes old.`
            : "Trying again every 2 minutes. No old numbers are shown."}
        </div>
      )}
      <SalesFilterBar f={f} setF={setF} sources={sources} loading={z.loading} />

      {!d && !z.error && <div className="skeleton" aria-hidden />}

      {d && (
        <div className={`zview ${z.loading ? "is-loading" : ""}`}>
          <JumpNav
            label="On this page"
            items={[
              { id: "zg1", label: "Where sales stand" },
              { id: "zg2", label: "What clients ask for" },
              { id: "zg3", label: "Follow-up" },
              { id: "zg4", label: "Record checks" },
            ]}
          />
          <Group
            id="zg1"
            title="Where sales stand"
            summary={
              <>
                <strong>{count(d.enquiries.new30)} enquiries</strong> in the last {D} days ({d.enquiries.new30 >= d.enquiries.prev30 ? "up" : "down"}{" "}
                {count(Math.abs(d.enquiries.new30 - d.enquiries.prev30))} on the {D} before). <strong>{count(statusCount(d, "Warm", "Hot"))}</strong> are warm or hot, and{" "}
                <strong>{d.deals.total} deal{d.deals.total === 1 ? "" : "s"}</strong> are in Zoho.
              </>
            }
          >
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
            <div className="stack">
              <section className="panel" aria-labelledby="zweek-h">
                <h3 id="zweek-h" className="panel-title">
                  Enquiries in, calls out
                </h3>
                <p className="muted panel-sub">
                  {count(d.enquiries.new30)} enquiries in {D} days (
                  {d.enquiries.new30 >= d.enquiries.prev30 ? "+" : "−"}
                  {count(Math.abs(d.enquiries.new30 - d.enquiries.prev30))} vs the{" "}
                  {D} before) · point at a week
                </p>
                <ZWeeks
                  enquiries={d.enquiries.weekly}
                  calls={d.activity.calls.weekly}
                />
                <ChartSource from="Zoho CRM" detail="Enquiries (created time) and Calls (call start time)" />
              </section>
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
                {d.deals.lost > 0 && d.deals.lossReasons.length > 0 && (
                  <InShort>
                    {d.deals.lost} deal{d.deals.lost === 1 ? "" : "s"} lost; the top reason is{" "}
                    <strong>{lc(topOf(d.deals.lossReasons).label)}</strong> ({topOf(d.deals.lossReasons).count}).
                  </InShort>
                )}
                <ZDeals stages={d.deals.stages} />
                {d.deals.withAmount === 0 ? (
                  <p className="zhint">
                    No deal amounts are filled in Zoho yet. Add them and the
                    pipeline value shows here.
                    {d.deals.money.agreedWon > 0 &&
                      ` Won deals carry an agreed price of ${compactRupees(d.deals.money.agreedWon)}.`}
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
            </div>
            <div className="stack">
              <section className="panel is-spread" aria-labelledby="ztemp-h">
                <div className="panel-hd">
                  <h3 id="ztemp-h" className="panel-title">
                    How warm the leads are
                  </h3>
                  <p className="muted panel-sub">
                    {count(statusCount(d, "Warm", "Hot"))} of{" "}
                    {count(d.enquiries.total)} enquiries are warm or hot
                  </p>
                </div>
                {d.enquiries.bySource.length > 1 && (
                  <InShort>
                    Most enquiries come from <strong>{bySize(d.enquiries.bySource)[0].label}</strong> ({count(bySize(d.enquiries.bySource)[0].count)}), then{" "}
                    {bySize(d.enquiries.bySource)[1].label} ({count(bySize(d.enquiries.bySource)[1].count)}).
                  </InShort>
                )}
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
                    <span className="fup-l">Calls, {D} days</span>
                    <span className="ztile-note">
                      {count(d.activity.calls.prev30)} the {D} before
                    </span>
                  </div>
                  <div className="fup-tile is-plain">
                    <span className="fup-n">
                      {d.activity.calls.avgMinutes === null
                        ? <Nil />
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
                        ? <Nil />
                        : count(d.activity.followUpLogs)}
                    </span>
                    <span className="fup-l">Follow-ups logged</span>
                    <span className="ztile-note">All time</span>
                  </div>
                  <div className="fup-tile is-plain">
                    <span className="fup-n">{d.activity.meetings.next7}</span>
                    <span className="fup-l">Meetings, next 7 days</span>
                    <span className="ztile-note">
                      {d.activity.meetings.last30} in the last {D}
                    </span>
                  </div>
                  <div
                    className={`fup-tile ${d.enquiries.untouched ? "is-warn" : "is-plain"}`}
                  >
                    <span className="fup-n">
                      {d.enquiries.untouched > 0 && <StatusIcon level="warn" />}
                      {count(d.enquiries.untouched)}
                    </span>
                    <span className="fup-l">Enquiries with no status</span>
                    <span className="ztile-note">
                      {d.enquiries.untouched ? "Need a first call" : "All rated"}
                    </span>
                  </div>
                  <div
                    className={`fup-tile ${d.activity.tasks.overdue ? "is-bad" : "is-plain"}`}
                  >
                    <span className="fup-n">
                      {d.activity.tasks.overdue > 0 && <StatusIcon level="bad" />}
                      {d.activity.tasks.overdue}
                    </span>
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
          </div>

          </Group>

          <Group id="zg2" fold="Show what they ask for" title="What clients are asking for" summary="Read from the enquiry forms and from the notes the team writes after each call.">
            <div className="mk-grid two">
              <ZAsks d={d} />
              <ZNotes d={d} />
            </div>
          </Group>

          <Group
            id="zg3"
            fold="Show the follow-up detail"
            title="Are leads being followed up?"
            summary={
              <>
                {d.adLeads && (
                  <>
                    <strong>
                      {count(d.adLeads.followed)} of {count(d.adLeads.total)}
                    </strong>{" "}
                    ad enquiries were followed up.{" "}
                  </>
                )}
                {d.activity.tasks.overdue > 0 ? (
                  <>
                    <strong>{d.activity.tasks.overdue} task{d.activity.tasks.overdue === 1 ? " is" : "s are"} overdue</strong>
                  </>
                ) : (
                  "No tasks are overdue"
                )}
                {d.enquiries.untouched > 0 ? (
                  <>
                    {" "}and <strong>{count(d.enquiries.untouched)} enquiries</strong> still need a first call.
                  </>
                ) : (
                  "."
                )}
              </>
            }
          >
            <div className="mk-grid two">
              <ZAdFollow d={d} />
              <FollowUpDays d={d} />
            </div>
            <div className="mk-grid two">
              <ZFieldWork d={d} />
              <ZClients d={d} />
            </div>
          </Group>

          <Group
            id="zg4"
            fold="Show the record checks"
            title="Is Zoho kept up to date?"
            summary={
              <>
                For the sales team: fields left empty, lists and forms, and deals not yet closed in Zoho.{" "}
                {weakFields(d) === 0 ? (
                  "Every key field is filled in well."
                ) : (
                  <>
                    <strong>
                      {weakFields(d)} key field{weakFields(d) === 1 ? "" : "s"}
                    </strong>{" "}
                    need{weakFields(d) === 1 ? "s" : ""} attention.
                  </>
                )}
              </>
            }
          >
            <div className="mk-grid two">
              <ZHealth d={d} />
              <div className="stack">
                <WonLost d={d} />
                <ZOrigins d={d} />
              </div>
            </div>
          </Group>
        </div>
      )}
    </section>
    </SpanProvider>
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
  const overdue = s.leads.followUps.overdue;
  return (
    <KpiGrid label="Sales numbers">
      <KpiCard changed={changed.includes("pipeline")} label="Active leads" value={count(s.pipeline.total)} note={`${s.pipeline.byOwner.length} people on them`} />
      <KpiCard changed={changed.includes("stages")} label="Site visit or negotiating" value={count(at("Site visit") + at("Negotiation"))} note={`${at("Closed")} closed`} />
      <KpiCard
        changed={changed.includes("overdue")}
        label="Follow-ups overdue"
        value={count(overdue)}
        note={overdue ? `${s.leads.followUps.today} due today` : "All on time"}
        tone={overdue ? "bad" : undefined}
      />
      <KpiCard
        changed={changed.includes("followed")}
        label="Ad leads followed up"
        value={`${pct}%`}
        note={`${count(s.campaigns.followedUp)} of ${count(s.campaigns.total)}`}
        tone={pct >= 60 ? undefined : "warn"}
      />
      <KpiCard changed={changed.includes("revenue")} label="Expected revenue" value={compactRupees(s.leads.expectedRevenue)} note="From open leads" />
      <KpiCard changed={changed.includes("mandates")} label="Mandates" value={count(s.pipeline.mandates)} note={`${s.campaigns.inventoryRequests} inventory requests`} />
    </KpiGrid>
  );
}

type Tab = "zoho" | "sheets";
const TABS: { id: Tab; label: string; note: string }[] = [
  { id: "zoho", label: "Zoho CRM", note: "enquiries, deals, calls" },
  { id: "sheets", label: "Team sheets", note: "active leads, follow-ups" },
];
const TAB_KEY = "konu.sales.tab.v1";
function readTab(): Tab {
  try {
    return sessionStorage.getItem(TAB_KEY) === "sheets" ? "sheets" : "zoho";
  } catch {
    return "zoho";
  }
}

export default function SalesPage() {
  const [tab, setTab] = useState<Tab>(readTab);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* private mode */
    }
  };
  const b = useBusiness();
  const z = useZoho();
  const changes = [...z.changes, ...b.changes];
  const { teams, alerts } = useLiveTeams();
  const team = teams.find((t) => t.id === "sales")!;
  const d = b.data;
  const mine = alerts.filter((a) => a.team === "sales");
  const today = new Date(Date.now() + 5.5 * 3600_000)
    .toISOString()
    .slice(0, 10);

  return (
    <>
      <PageHeader
        icon={TrendingUp}
        title="Sales"
        status={team.status}
        reason={team.headline}
        fresh={<LivePill checkedAt={z.checkedAt ?? (z.error ? null : b.checkedAt)} error={z.error ?? b.error} loading={z.loading || b.loading} extra="Zoho CRM and team sheets" />}
        actions={
          <button
            className="btn"
            onClick={() => {
              refreshZoho(true);
              refreshBusiness(true);
            }}
            disabled={z.loading || b.loading}
            aria-busy={z.loading || b.loading}
          >
            <RefreshCw size={15} aria-hidden className={z.loading || b.loading ? "spin" : ""} /> {z.loading || b.loading ? "Checking" : "Refresh"}
          </button>
        }
      />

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

      <section className="panel alerts-wide">
        <AlertList alerts={mine} headingId="s-alerts-h" checked={b.checkedAt ? ago(b.checkedAt) : undefined} />
      </section>

      <div className="src-tabs" role="tablist" aria-label="Sales source">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            className="src-tab"
            aria-selected={tab === t.id}
            aria-controls={`pane-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => pick(t.id)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const next = TABS[(TABS.findIndex((x) => x.id === tab) + 1) % TABS.length].id;
              pick(next);
              document.getElementById(`tab-${next}`)?.focus();
            }}
          >
            {t.label}
            <span className="src-tab-note">{t.note}</span>
          </button>
        ))}
      </div>

      <div id="pane-zoho" role="tabpanel" aria-labelledby="tab-zoho" hidden={tab !== "zoho"}>
        <ZohoSection />
      </div>

      <div id="pane-sheets" role="tabpanel" aria-labelledby="tab-sheets" hidden={tab !== "sheets"}>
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
          </span>
        </div>

        {b.error && (
          <div className="notice is-warn" role="alert">
            <strong>Could not read the sales sheets.</strong> {b.error.replace(/\.+$/, "")}.{" "}
            {d
              ? "Showing the last numbers that loaded."
              : "No numbers are shown rather than guesses."}
          </div>
        )}

        {!b.error && <BlockedSheets sheets={d?.blocked} only={["campaignA", "campaignB"]} />}

        {!d && !b.error && <div className="skeleton" aria-hidden />}

        {d && (
          <>
            <Figures d={d} changed={b.changedKeys} />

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

            <div className="mk-grid two" data-balance>
              <div className="stack">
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
              </div>
              <div className="stack">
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
                            <td className="t-num" data-label="Leads">{p.total}</td>
                            <td className="t-num" data-label="Overdue">
                              {p.overdue || <Nil />}
                            </td>
                            <td className="t-num" data-label="Expected revenue">
                              {p.revenue ? compactRupees(p.revenue) : <Nil />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <ChartSource from="Active Leads Sheet" detail="“Leads” tab: follow-up date, salesperson, closing revenue" />
                </section>
              </div>
            </div>

            <div className="mk-grid two" data-balance>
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
                      latest={d.sales.campaigns.byMonth[d.sales.campaigns.byMonth.length - 1].month === new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 7)}
                      label="Ad leads by month"
                      noun="lead"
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
      </div>
    </>
  );
}
