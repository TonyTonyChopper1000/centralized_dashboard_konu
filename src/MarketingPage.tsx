import { useState } from 'react'
import { ChartSource } from './shared'
import { Funnel, ProjectDays, WeeklyCpl } from './charts'
import { Megaphone, RefreshCw } from 'lucide-react'
import { useLiveTeams } from './shared'
import { AlertList, KpiCard, KpiGrid, LivePill, PageHeader } from './ui'
import { colorOf } from './palette'
import { projectColors } from './charts'
import { Nil } from './bits'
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

/* ---------- page ---------- */

const monthName = (m: string) =>
  new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

function Figures({ d, changed }: { d: MetaOk; changed: string[] }) {
  const now = leadCost(d.thisMonth)
  const before = leadCost(d.lastMonth)
  const paused = d.running.campaigns === 0
  return (
    <KpiGrid label="Marketing numbers">
      <KpiCard changed={changed.includes('spend')} label="Ad spend this month" value={rupees(d.thisMonth.spend)} note={`Last month ${rupees(d.lastMonth.spend)}`} />
      <KpiCard changed={changed.includes('leads')} label="Business leads this month" value={count(d.thisMonth.leads)} note={`Last month ${count(d.lastMonth.leads)}`} />
      <KpiCard
        changed={changed.includes('cpl')}
        label="Cost per lead"
        value={now ? rupees(now) : '—'}
        note={before ? `Last month ${rupees(before)}` : 'No leads last month'}
        dir={now && before && now !== before ? (now > before ? 'up' : 'down') : undefined}
        tone={now && before && now > before ? 'warn' : undefined}
      />
      <KpiCard
        changed={changed.includes('running')}
        label="Ads running now"
        value={`${d.running.campaigns} of ${d.totalCampaigns}`}
        note={paused ? (d.lastSpendDate ? `Last spend ${shortDate(d.lastSpendDate)}` : 'None yet') : `${d.running.adSets} ad sets`}
        tone={paused ? 'warn' : undefined}
      />
      <KpiCard
        changed={changed.includes('budget')}
        label="Daily budget live"
        value={rupees(d.running.dailyBudget)}
        note={paused ? 'All campaigns paused' : `About ${rupees(d.running.dailyBudget * 30)} a month`}
        tone={paused ? 'warn' : undefined}
      />
      <KpiCard changed={changed.includes('hiring')} label="Hiring applicants" value={count(d.thisMonth.hiring)} note={`Last month ${count(d.lastMonth.hiring)}`} />
    </KpiGrid>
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
                <td className="t-bar" data-label="Spend">
                  <span className="cell-bar">
                    <span className="cell-track" aria-hidden>
                      <span className="cell-fill" style={{ transform: `scaleX(${m.spend / peak})` }} />
                    </span>
                    <span className="cell-val">{m.spend ? rupees(m.spend) : <Nil />}</span>
                  </span>
                </td>
                <td className="t-num" data-label="Leads">{m.leads ? count(m.leads) : <Nil />}</td>
                <td className="t-num" data-label="Per lead">{c ? rupees(c) : <Nil />}</td>
                <td className="t-num muted" data-label="Hiring">{m.hiring ? count(m.hiring) : <Nil />}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

// the chart's colours, plus a free slot for rows the chart leaves out (Hiring)
const swatchOf = (d: MetaOk) => {
  const pc = projectColors([...d.chartProjects, 'Hiring'])
  return (name: string) => pc[name] ?? colorOf(name)
}

function Projects({ d }: { d: MetaOk }) {
  const sw = swatchOf(d)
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
                    <span className="proj-name" title={p.name}>
                      <span className="swatch" style={{ background: sw(p.name) }} aria-hidden />
                      {p.name}
                      <span className={`run ${p.running ? 'is-on' : ''}`}>{p.running ? 'Running' : 'Paused'}</span>
                    </span>
                  </th>
                  <td className="t-bar" data-label="Spend">
                    <span className="cell-bar">
                      <span className="cell-track" aria-hidden>
                        <span className="cell-fill" style={{ transform: `scaleX(${p.spend30 / peak})` }} />
                      </span>
                      <span className="cell-val">{rupees(p.spend30)}</span>
                    </span>
                  </td>
                  <td className="t-num" data-label="Leads">{p.hiring ? <span className="muted">{count(p.leads30)} applicants</span> : count(p.leads30)}</td>
                  <td className="t-num" data-label="Per lead">{c && !p.hiring ? rupees(c) : <Nil />}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

function Campaigns({ d }: { d: MetaOk }) {
  const sw = swatchOf(d)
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
      <div className="table-wrap">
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
                  <td data-label="Project">
                    <span className="proj-name">
                      <span className="swatch" style={{ background: sw(c.project) }} aria-hidden />
                      {c.project}
                    </span>
                  </td>
                  <td className="muted" data-label="Goal">{c.goal}</td>
                  <td data-label="Status">
                    <span className={`run ${c.running ? 'is-on' : ''}`}>{c.running ? 'Running' : 'Paused'}</span>
                  </td>
                  <td className="t-num" data-label="Daily budget">{c.dailyBudget ? rupees(c.dailyBudget) : <Nil />}</td>
                  <td className="t-num" data-label="Spend, 30 days">{c.spend30 ? rupees(c.spend30) : <Nil />}</td>
                  <td className="t-num" data-label="Leads">{c.leads30 ? count(c.leads30) : <Nil />}</td>
                  <td className="t-num" data-label="Per lead">{per && !c.hiring ? rupees(per) : <Nil />}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

function Edits({ d, changed }: { d: MetaOk; changed: boolean }) {
  return (
    <section className={`panel edits-panel ${changed ? 'is-changed' : ''}`} aria-labelledby="edit-h">
      <h2 id="edit-h" className="panel-title">
        Latest edits in Meta Ads
      </h2>
      <ul className="edits">
        {d.recentEdits.map((e) => (
          <li key={e.name + e.when} className="edit">
            <span className="edit-name" title={e.name}>
              {e.name}
            </span>
            <span className="meta nowrap">
              {shortDate(e.when)} · {ago(e.when)}
            </span>
          </li>
        ))}
      </ul>
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

export default function MarketingPage() {
  const meta = useMeta()
  const { alerts } = useLiveTeams()
  const d = meta.data
  const status = d ? marketingStatus(d) : null
  const mAlerts = alerts.filter((a) => a.team === 'marketing')

  return (
    <>
      <PageHeader
        icon={Megaphone}
        title="Marketing"
        status={status?.status ?? 'warn'}
        reason={status ? status.headline : meta.error ? 'Meta data unavailable' : 'Loading Meta data…'}
        fresh={<LivePill checkedAt={meta.checkedAt} error={meta.error} loading={meta.loading} extra={d ? `Meta Ads · ${d.account.name}` : 'Meta Ads'} />}
        actions={
          <button className="btn" onClick={() => refreshMeta(true)} disabled={meta.loading} aria-busy={meta.loading}>
            <RefreshCw size={15} aria-hidden className={meta.loading ? 'spin' : ''} /> {meta.loading ? 'Checking' : 'Refresh'}
          </button>
        }
      />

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
                Day by day, by project
              </h2>
              <p className="muted panel-sub">Point at a day for details. Press a project to show or hide it.</p>
              <ProjectDays daily={d.daily} projects={d.chartProjects} />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>

            <aside className="panel">
              <AlertList alerts={mAlerts} headingId="mk-alerts-h" checked={meta.checkedAt ? ago(meta.checkedAt) : undefined} />
            </aside>
          </div>

          <div className="mk-grid two">
            <section className="panel" aria-labelledby="cpl-h">
              <h2 id="cpl-h" className="panel-title">
                Cost per lead, week by week
              </h2>
              <p className="muted panel-sub">All ad spend except hiring, divided by business leads. Gaps are weeks with no leads.</p>
              <WeeklyCpl weekly={d.weekly} />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>
            <section className="panel" aria-labelledby="fun-h">
              <h2 id="fun-h" className="panel-title">
                From seen to lead
              </h2>
              <p className="muted panel-sub">This month</p>
              <Funnel seen={d.funnel.seen} clicks={d.funnel.clicks} leads={d.funnel.leads} spend={d.thisMonth.spend - d.thisMonth.hiringSpend} />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>
          </div>

          <div className="mk-grid two">
            <Monthly d={d} />
            <div className="stack">
              <Projects d={d} />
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
                <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
              </section>
            </div>
          </div>

          <Campaigns d={d} />

          <Edits d={d} changed={meta.changedKeys.includes('edits')} />
        </>
      )}
    </>
  )
}
