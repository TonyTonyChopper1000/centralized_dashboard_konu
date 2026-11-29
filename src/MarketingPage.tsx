import { useState } from 'react'
import { ArrowLeft, Megaphone, RefreshCw } from 'lucide-react'
import { DECISIONS } from './data'
import { STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import {
  ago,
  compactRupees,
  count,
  cpl,
  leadCost,
  marketingStatus,
  refreshMeta,
  rupees,
  shortDate,
  useMeta,
  type MetaOk,
} from './meta'

/* ---------- charts ---------- */

type Bar = { key: string; value: number }

function DayBars({
  title,
  bars,
  format,
  tip,
  id,
  axis,
}: {
  title: string
  bars: Bar[]
  format: (n: number) => string
  tip: (i: number) => string
  id: string
  axis?: [string, string, string]
}) {
  const [hover, setHover] = useState<number | null>(null)
  const peak = Math.max(1, ...bars.map((b) => b.value))
  const total = bars.reduce((s, b) => s + b.value, 0)
  return (
    <figure className="chart" aria-labelledby={`${id}-t`}>
      <figcaption className="chart-head">
        <span id={`${id}-t`} className="chart-title">
          {title}
        </span>
        <span className="chart-total">{format(total)}</span>
      </figcaption>
      <div className="day-bars" onMouseLeave={() => setHover(null)} role="img" aria-label={`${title}, last 30 days, total ${format(total)}`}>
        {bars.map((b, i) => (
          <div
            key={b.key}
            className={`day-col ${hover === i ? 'is-on' : ''}`}
            onMouseEnter={() => setHover(i)}
          >
            <span className={`day-bar ${b.value === 0 ? 'is-zero' : ''}`} style={{ height: `${(b.value / peak) * 100}%` }} />
          </div>
        ))}
        {hover !== null && (
          <div className="tip" style={{ left: `${((hover + 0.5) / bars.length) * 100}%` }} role="status">
            {tip(hover)}
          </div>
        )}
      </div>
      {axis && (
        <div className="day-axis muted" aria-hidden>
          <span>{axis[0]}</span>
          <span>{axis[1]}</span>
          <span>{axis[2]}</span>
        </div>
      )}
    </figure>
  )
}

/* ---------- page ---------- */

const monthName = (m: string) =>
  new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

function Figures({ d, changed }: { d: MetaOk; changed: string[] }) {
  const now = leadCost(d.thisMonth)
  const before = leadCost(d.lastMonth)
  const flash = (k: string) => (changed.includes(k) ? 'is-changed' : '')
  const items = [
    { k: 'spend', label: 'Ad spend this month', value: rupees(d.thisMonth.spend), note: `Last month ${rupees(d.lastMonth.spend)}`, tone: 'muted' },
    { k: 'leads', label: 'Business leads this month', value: count(d.thisMonth.leads), note: `Last month ${count(d.lastMonth.leads)}`, tone: 'muted' },
    {
      k: 'cpl',
      label: 'Cost per lead',
      value: now ? rupees(now) : '—',
      note: before ? `Last month ${rupees(before)}` : 'No leads last month',
      tone: now && before ? (now <= before ? 'is-ok' : 'is-warn') : 'muted',
    },
    {
      k: 'running',
      label: 'Ads running now',
      value: `${d.running.campaigns} of ${d.totalCampaigns}`,
      note: d.running.campaigns === 0 ? (d.lastSpendDate ? `Last spend ${shortDate(d.lastSpendDate)}` : 'None yet') : `${d.running.adSets} ad sets`,
      tone: d.running.campaigns === 0 ? 'is-warn' : 'is-ok',
    },
    {
      k: 'budget',
      label: 'Daily budget live',
      value: rupees(d.running.dailyBudget),
      note: d.running.campaigns === 0 ? 'All campaigns paused' : `About ${rupees(d.running.dailyBudget * 30)} a month`,
      tone: d.running.campaigns === 0 ? 'is-warn' : 'muted',
    },
    { k: 'hiring', label: 'Hiring applicants', value: count(d.thisMonth.hiring), note: `Last month ${count(d.lastMonth.hiring)}`, tone: 'muted' },
  ]
  return (
    <section className="figures" aria-label="Marketing numbers">
      {items.map((f) => (
        <div key={f.k} className={`figure ${flash(f.k)}`}>
          <p className="kpi-label">{f.label}</p>
          <p className="kpi-value">{f.value}</p>
          <p className={`metric-note ${f.tone}`}>{f.note}</p>
        </div>
      ))}
    </section>
  )
}

function Monthly({ d }: { d: MetaOk }) {
  const peak = Math.max(1, ...d.monthly.map((m) => m.spend))
  const rows = [...d.monthly].reverse()
  return (
    <section className="panel" aria-labelledby="mon-h">
      <h2 id="mon-h" className="panel-title">
        Month by month
      </h2>
      <p className="muted panel-sub">Hiring applicants are kept out of leads and cost per lead</p>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col" className="t-bar">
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
          {rows.map((m) => {
            const c = leadCost(m)
            return (
              <tr key={m.month}>
                <th scope="row">{monthName(m.month)}</th>
                <td className="t-bar">
                  <span className="cell-bar">
                    <span className="cell-track" aria-hidden>
                      <span className="cell-fill" style={{ transform: `scaleX(${m.spend / peak})` }} />
                    </span>
                    <span className="cell-val">{m.spend ? rupees(m.spend) : '—'}</span>
                  </span>
                </td>
                <td className="t-num">{m.leads ? count(m.leads) : '—'}</td>
                <td className="t-num">{c ? rupees(c) : '—'}</td>
                <td className="t-num muted">{m.hiring ? count(m.hiring) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function Projects({ d }: { d: MetaOk }) {
  const peak = Math.max(1, ...d.projects.map((p) => p.spend30))
  return (
    <section className="panel" aria-labelledby="proj-h">
      <h2 id="proj-h" className="panel-title">
        By project
      </h2>
      <p className="muted panel-sub">Last 30 days</p>
      {d.projects.length === 0 ? (
        <p className="empty muted">No spend in the last 30 days.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col" className="t-bar">
                Spend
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
            {d.projects.map((p) => {
              const c = cpl(p.spend30, p.leads30)
              return (
                <tr key={p.name}>
                  <th scope="row">
                    <span className="proj-name">
                      <span className={`dot ${p.running ? 'is-ok' : 'is-idle'}`} aria-hidden />
                      {p.name}
                      <span className="sr-only">{p.running ? ', running' : ', paused'}</span>
                    </span>
                  </th>
                  <td className="t-bar">
                    <span className="cell-bar">
                      <span className="cell-track" aria-hidden>
                        <span className="cell-fill" style={{ transform: `scaleX(${p.spend30 / peak})` }} />
                      </span>
                      <span className="cell-val">{rupees(p.spend30)}</span>
                    </span>
                  </td>
                  <td className="t-num">{p.hiring ? <span className="muted">{count(p.leads30)} applicants</span> : count(p.leads30)}</td>
                  <td className="t-num">{c && !p.hiring ? rupees(c) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="legend muted">
        <span className="dot is-ok" aria-hidden /> Running <span className="dot is-idle" aria-hidden /> Paused
      </p>
    </section>
  )
}

function Campaigns({ d }: { d: MetaOk }) {
  const [all, setAll] = useState(false)
  const active = d.campaigns.filter((c) => c.running || c.spend30 > 0)
  const list = all ? d.campaigns : active
  return (
    <section className="panel" aria-labelledby="camp-h">
      <div className="panel-head">
        <div>
          <h2 id="camp-h" className="panel-title">
            Campaigns
          </h2>
          <p className="muted panel-sub">{all ? `All ${d.campaigns.length}` : 'Running or spent in the last 30 days'}</p>
        </div>
        <button className="btn-quiet" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show recent only' : `Show all ${d.campaigns.length}`}
        </button>
      </div>
      <div className="table-scroll">
        <table className="table campaigns">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Project</th>
              <th scope="col">Goal</th>
              <th scope="col">Status</th>
              <th scope="col" className="t-num">
                Daily budget
              </th>
              <th scope="col" className="t-num">
                Spend, 30 days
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
            {list.map((c) => {
              const per = cpl(c.spend30, c.leads30)
              return (
                <tr key={c.id}>
                  <th scope="row" className="camp-name">
                    {c.name}
                  </th>
                  <td>{c.project}</td>
                  <td className="muted">{c.goal}</td>
                  <td>
                    <span className={`state ${c.running ? 'is-ok' : 'is-idle'}`}>
                      <span className="dot" aria-hidden />
                      {c.running ? 'Running' : 'Paused'}
                    </span>
                  </td>
                  <td className="t-num">{c.dailyBudget ? rupees(c.dailyBudget) : '—'}</td>
                  <td className="t-num">{c.spend30 ? rupees(c.spend30) : '—'}</td>
                  <td className="t-num">{c.leads30 ? count(c.leads30) : '—'}</td>
                  <td className="t-num">{per && !c.hiring ? rupees(per) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Edits({ d, changed }: { d: MetaOk; changed: boolean }) {
  return (
    <section className={`panel ${changed ? 'is-changed' : ''}`} aria-labelledby="edit-h">
      <h2 id="edit-h" className="panel-title">
        Latest edits in Meta Ads
      </h2>
      <ul className="edits">
        {d.recentEdits.map((e) => (
          <li key={e.name + e.when} className="edit">
            <span>{e.name}</span>
            <span className="muted">
              {shortDate(e.when)} · {ago(e.when)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function MarketingPage() {
  const meta = useMeta()
  const { alerts } = useLiveTeams()
  const d = meta.data
  const status = d ? marketingStatus(d) : null
  const mAlerts = alerts.filter((a) => a.team === 'marketing')
  const decisions = DECISIONS.filter((x) => x.team === 'marketing')

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="marketing" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${status?.status ?? 'warn'}`}>
          <Megaphone size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">Marketing</h1>
          {status ? (
            <p className={`team-status is-${status.status}`}>
              <span className={`dot is-${status.status}`} aria-hidden /> {STATUS_WORD[status.status]} · {status.headline}
            </p>
          ) : (
            <p className="team-status muted">{meta.error ? 'Meta data unavailable' : 'Loading Meta data…'}</p>
          )}
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="live-tag">Meta Ads · live</span>
            {d && <span className="muted">{d.account.name}</span>}
          </span>
          <span className="source-line">
            <span className="muted">{meta.checkedAt ? `Checked ${ago(meta.checkedAt)}` : 'Checking…'}</span>
            <button className="btn-quiet" onClick={() => refreshMeta(true)} disabled={meta.loading} aria-busy={meta.loading}>
              <RefreshCw size={15} aria-hidden className={meta.loading ? 'spin' : ''} /> {meta.loading ? 'Checking' : 'Refresh'}
            </button>
          </span>
        </div>
      </div>

      {meta.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not load Meta Ads.</strong> {meta.error}. {d ? 'Showing the last numbers that loaded.' : 'No numbers are shown rather than guesses.'}
        </div>
      )}

      {meta.changes.length > 0 && (
        <section className="changes" aria-label="What changed since the last check">
          <span className="changes-title">New since last check</span>
          <ul>
            {meta.changes.map((c) => (
              <li key={c.key} className={`change is-${c.tone}`}>
                {c.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!d && !meta.error && <div className="skeleton" aria-hidden />}

      {d && (
        <>
          <Figures d={d} changed={meta.changedKeys} />

          <div className="mk-grid">
            <section className="panel" aria-labelledby="daily-h">
              <h2 id="daily-h" className="panel-title">
                Last 30 days
              </h2>
              <p className="muted panel-sub">
                {shortDate(d.daily[0].date)} to {shortDate(d.daily[d.daily.length - 1].date)} · point at a day for details
              </p>
              <DayBars
                id="spend"
                title="Spend per day"
                bars={d.daily.map((x) => ({ key: x.date, value: x.spend }))}
                format={rupees}
                tip={(i) => `${shortDate(d.daily[i].date)} · ${rupees(d.daily[i].spend)} · ${d.daily[i].leads} lead${d.daily[i].leads === 1 ? '' : 's'}`}
              />
              <DayBars
                id="leads"
                title="Business leads per day"
                bars={d.daily.map((x) => ({ key: x.date, value: x.leads }))}
                format={count}
                tip={(i) => `${shortDate(d.daily[i].date)} · ${d.daily[i].leads} lead${d.daily[i].leads === 1 ? '' : 's'} · ${rupees(d.daily[i].spend)}`}
                axis={[shortDate(d.daily[0].date), shortDate(d.daily[15].date), shortDate(d.daily[d.daily.length - 1].date)]}
              />
            </section>

            <aside className="panel" aria-labelledby="mk-alerts-h">
              <h2 id="mk-alerts-h" className="panel-title">
                Needs attention
              </h2>
              {mAlerts.length === 0 ? (
                <p className="empty">
                  <span className="dot is-ok" aria-hidden /> Nothing needs you here.
                </p>
              ) : (
                <ul className="alerts">
                  {mAlerts.map((a) => (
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
            <Monthly d={d} />
            <Projects d={d} />
          </div>

          <Campaigns d={d} />

          <div className="mk-grid two">
            <Edits d={d} changed={meta.changedKeys.includes('edits')} />
            <section className="panel" aria-labelledby="life-h">
              <h2 id="life-h" className="panel-title">
                Since {d.lifetime.since ? shortDate(d.lifetime.since) + ' ' + d.lifetime.since.slice(0, 4) : 'the start'}
              </h2>
              <dl className="life">
                <div>
                  <dt className="muted">Total spend</dt>
                  <dd>{compactRupees(d.lifetime.spend)}</dd>
                </div>
                <div>
                  <dt className="muted">People reached</dt>
                  <dd>{count(d.lifetime.reach)}</dd>
                </div>
                <div>
                  <dt className="muted">Times seen</dt>
                  <dd>{count(d.lifetime.impressions)}</dd>
                </div>
                <div>
                  <dt className="muted">Clicks</dt>
                  <dd>{count(d.lifetime.clicks)}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}
    </>
  )
}
