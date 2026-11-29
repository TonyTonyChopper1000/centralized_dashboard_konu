import { ArrowLeft, RefreshCw, TrendingUp } from 'lucide-react'
import { DECISIONS } from './data'
import { STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import { refreshBusiness, useBusiness, type BizOk } from './business'
import { ago, compactRupees, count, shortDate } from './meta'
import { AdFollowUp, FollowUps, MiniBars, OwnerStack, RankBars, SiteVisitSplit, Sources, StageBars } from './bizcharts'

const monthLabel = (m: string) => new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

function Figures({ d, changed }: { d: BizOk; changed: string[] }) {
  const s = d.sales
  const at = (st: string) => s.pipeline.stages.find((x) => x.stage === st)?.count ?? 0
  const pct = s.campaigns.total ? Math.round((s.campaigns.followedUp / s.campaigns.total) * 100) : 0
  const flash = (k: string) => (changed.includes(k) ? 'is-changed' : '')
  const items = [
    { k: 'pipeline', valueTone: '', label: 'Active leads', value: count(s.pipeline.total), note: `${s.pipeline.byOwner.length} people on them`, tone: 'muted' },
    { k: 'stages', label: 'Site visit or negotiating', value: count(at('Site visit') + at('Negotiation')), note: `${at('Closed')} closed`, tone: 'muted' },
    {
      k: 'overdue',
      label: 'Follow-ups overdue',
      value: count(s.leads.followUps.overdue),
      note: s.leads.followUps.overdue ? `${s.leads.followUps.today} due today` : 'All on time',
      tone: s.leads.followUps.overdue ? 'muted' : 'is-ok',
      valueTone: s.leads.followUps.overdue ? 'is-bad' : '',
    },
    { k: 'followed', label: 'Ad leads followed up', value: `${pct}%`, note: `${count(s.campaigns.followedUp)} of ${count(s.campaigns.total)}`, tone: pct >= 60 ? 'is-ok' : 'is-warn' },
    { k: 'revenue', label: 'Expected revenue', value: compactRupees(s.leads.expectedRevenue), note: 'From open leads', tone: 'muted' },
    { k: 'mandates', label: 'Mandates', value: count(s.pipeline.mandates), note: `${s.campaigns.inventoryRequests} inventory requests`, tone: 'muted' },
  ]
  return (
    <section className="figures" aria-label="Sales numbers">
      {items.map((f) => (
        <div key={f.k} className={`figure ${flash(f.k)}`}>
          <p className="kpi-label">{f.label}</p>
          <p className={`kpi-value ${'valueTone' in f ? f.valueTone : ''}`}>{f.value}</p>
          <p className={`metric-note ${f.tone}`}>{f.note}</p>
        </div>
      ))}
    </section>
  )
}

export default function SalesPage() {
  const b = useBusiness()
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'sales')!
  const d = b.data
  const mine = alerts.filter((a) => a.team === 'sales')
  const decisions = DECISIONS.filter((x) => x.team === 'sales')
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)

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
            <span className={`dot is-${team.status}`} aria-hidden /> {d ? `${STATUS_WORD[team.status]} · ${team.headline}` : team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="live-tag">Team sheets · live</span>
            {d?.sales.pipeline.asOf && <span className="muted">Sheet dated {shortDate(d.sales.pipeline.asOf)}</span>}
          </span>
          <span className="source-line">
            <span className="muted">{b.checkedAt ? `Checked ${ago(b.checkedAt)}` : 'Checking…'}</span>
            <button className="btn-quiet" onClick={() => refreshBusiness(true)} disabled={b.loading} aria-busy={b.loading}>
              <RefreshCw size={15} aria-hidden className={b.loading ? 'spin' : ''} /> {b.loading ? 'Checking' : 'Refresh'}
            </button>
          </span>
        </div>
      </div>

      {b.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not read the sales sheets.</strong> {b.error}. {d ? 'Showing the last numbers that loaded.' : 'No numbers are shown rather than guesses.'}
        </div>
      )}

      {b.changes.length > 0 && (
        <section className="changes" aria-label="What changed since the last check">
          <span className="changes-title">New since last check</span>
          <ul>
            {b.changes.map((c) => (
              <li key={c.key} className={`change is-${c.tone}`}>
                {c.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!d && !b.error && <div className="skeleton" aria-hidden />}

      {d && (
        <>
          <Figures d={d} changed={b.changedKeys} />

          <div className="mk-grid">
            <section className="panel" aria-labelledby="pipe-h">
              <h2 id="pipe-h" className="panel-title">
                Pipeline by stage
              </h2>
              <p className="muted panel-sub">
                {d.sales.pipeline.total} active leads · point at a stage to see the sheet’s own wording
              </p>
              <StageBars stages={d.sales.pipeline.stages} raw={d.sales.pipeline.raw} total={d.sales.pipeline.total} />
            </section>
            <aside className="panel" aria-labelledby="s-alerts-h">
              <h2 id="s-alerts-h" className="panel-title">
                Needs attention
              </h2>
              {mine.length === 0 ? (
                <p className="empty">
                  <span className="dot is-ok" aria-hidden /> Nothing needs you here.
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
            <section className="panel" aria-labelledby="own-h">
              <h2 id="own-h" className="panel-title">
                Who holds which leads
              </h2>
              <p className="muted panel-sub">Active leads per owner (POC), by stage</p>
              <OwnerStack owners={d.sales.pipeline.byOwner} />
            </section>
            <section className="panel" aria-labelledby="fu-h">
              <h2 id="fu-h" className="panel-title">
                Follow-ups
              </h2>
              <p className="muted panel-sub">{d.sales.leads.total} leads with a follow-up date · next 14 days</p>
              <FollowUps f={d.sales.leads.followUps} calendar={d.sales.leads.calendar} />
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
                        <td className={`t-num ${p.overdue ? 'is-bad' : 'muted'}`}>{p.overdue || '—'}</td>
                        <td className="t-num">{p.revenue ? compactRupees(p.revenue) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <div className="mk-grid two">
            <section className="panel" aria-labelledby="adfu-h">
              <h2 id="adfu-h" className="panel-title">
                Ad leads followed up
              </h2>
              <p className="muted panel-sub">Leads from Meta forms with a status or note written by the team</p>
              <AdFollowUp projects={d.sales.campaigns.projects} />
              {d.sales.campaigns.byMonth.length > 0 && (
                <>
                  <h3 className="sub-h">Ad leads arriving, by month</h3>
                  <MiniBars items={d.sales.campaigns.byMonth.map((m) => ({ label: monthLabel(m.month), value: m.count }))} />
                </>
              )}
            </section>
            <section className="panel" aria-labelledby="sv-h">
              <h2 id="sv-h" className="panel-title">
                Site visits
              </h2>
              <p className="muted panel-sub">
                {d.sales.siteVisits.leads} leads · {d.sales.siteVisits.sourced} properties sourced for them
              </p>
              <SiteVisitSplit done={d.sales.siteVisits.done} pending={d.sales.siteVisits.pending} rejected={d.sales.siteVisits.rejected} />
              <h3 className="sub-h">Coming up</h3>
              {d.sales.siteVisits.upcoming.length === 0 ? (
                <p className="muted">No visits with an expected date ahead.</p>
              ) : (
                <ul className="svup">
                  {d.sales.siteVisits.upcoming.map((u) => (
                    <li key={u.date} className={u.date === today ? 'is-today' : ''}>
                      <span className="svup-date">{shortDate(u.date)}</span>
                      <span>
                        {u.count} visit{u.count > 1 ? 's' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="mk-grid two">
            <section className="panel" aria-labelledby="req-h">
              <h2 id="req-h" className="panel-title">
                What clients are asking for
              </h2>
              <p className="muted panel-sub">Requirement on active leads</p>
              <RankBars items={d.sales.pipeline.byRequirement} />
            </section>
            <section className="panel" aria-labelledby="call-h">
              <h2 id="call-h" className="panel-title">
                Interns’ calling
              </h2>
              <p className="muted panel-sub">{d.sales.calling.total} people called · point at a stage for the sheet’s wording</p>
              <StageBars stages={d.sales.calling.stages} raw={d.sales.calling.raw} total={d.sales.calling.total} />
            </section>
          </div>

          <section className="panel src-panel" aria-labelledby="ssrc-h">
            <h2 id="ssrc-h" className="panel-title">
              Where these numbers come from
            </h2>
            <p className="muted panel-sub">Read live from SharePoint every few minutes. Only totals are shown here; names and numbers stay in the sheets.</p>
            <Sources sources={d.sources} keys={['active', 'campaignA', 'campaignB']} />
          </section>
        </>
      )}
    </>
  )
}
