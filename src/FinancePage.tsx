import { ArrowLeft, RefreshCw, Wallet } from 'lucide-react'
import { ChartSource } from './shared'
import { DECISIONS } from './data'
import { STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import { refreshBusiness, useBusiness, type BizOk } from './business'
import { ago, compactRupees, shortDate, useMeta, type MetaOk } from './meta'
import { BudgetBullets, DealLadder, MiniBars, Sources, STAGE_COLOR } from './bizcharts'

const monthLabel = (m: string) =>
  /^\d{4}-\d{2}$/.test(m) ? new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`)) : m

// Meta spend this calendar month per project, from the live daily series
function metaSpendByProject(meta: MetaOk | null): Record<string, number> | null {
  if (!meta) return null
  const out: Record<string, number> = {}
  for (const day of meta.daily) {
    if (day.date < meta.thisMonth.from) continue
    for (const [p, v] of Object.entries(day.byProject)) out[p] = (out[p] ?? 0) + v.spend
  }
  return out
}

function Figures({ d, metaSpent, changed }: { d: BizOk; metaSpent: number | null; changed: string[] }) {
  const c = d.finance.closures
  const pending = c.commission - c.received
  const flash = (k: string) => (changed.includes(k) ? 'is-changed' : '')
  const items = [
    { k: 'deals', label: 'Closed deal value', value: compactRupees(c.dealValue), note: `${c.deals} deal${c.deals === 1 ? '' : 's'}`, tone: 'muted' },
    { k: 'commission', label: 'Konu commission', value: compactRupees(c.commission), note: c.dealValue ? `${((c.commission / c.dealValue) * 100).toFixed(1)}% of deal value` : '', tone: 'muted' },
    { k: 'received', label: 'Received', value: compactRupees(c.received), note: `${c.paid} of ${c.deals} paid`, tone: c.paid === c.deals ? 'is-ok' : 'muted' },
    { k: 'pending', label: 'Still to collect', value: compactRupees(pending), note: `${c.invoiced} of ${c.deals} invoiced`, tone: pending > 0 ? 'is-warn' : 'is-ok' },
    { k: 'tokens', label: 'Tokens received', value: compactRupees(c.tokens), note: 'Advance from buyers', tone: 'muted' },
    {
      k: 'ads',
      label: 'Ad spend vs plan',
      value: metaSpent !== null ? compactRupees(metaSpent) : '—',
      note: `of ${compactRupees(d.finance.adPlan.monthly)} planned this month`,
      tone: metaSpent !== null && metaSpent > d.finance.adPlan.monthly ? 'is-bad' : 'muted',
    },
  ]
  return (
    <section className="figures" aria-label="Finance numbers">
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

export default function FinancePage() {
  const b = useBusiness()
  const meta = useMeta()
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'finance')!
  const d = b.data
  const mine = alerts.filter((a) => a.team === 'finance')
  const decisions = DECISIONS.filter((x) => x.team === 'finance')
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
  const spentBy = metaSpendByProject(meta.data)
  const metaSpent = spentBy ? Object.values(spentBy).reduce((a, v) => a + v, 0) : null

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="finance" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <Wallet size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">Finance</h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden /> {d ? `${STATUS_WORD[team.status]} · ${team.headline}` : team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="live-tag">Team sheets + Meta · live</span>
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
          <strong>Could not read the finance sheets.</strong> {b.error}. {d ? 'Showing the last numbers that loaded.' : 'No numbers are shown rather than guesses.'}
        </div>
      )}

      {b.changes.filter((c) => ['deals', 'received', 'edited'].includes(c.key)).length > 0 && (
        <section className="changes" aria-label="What changed since the last check">
          <span className="changes-title">New since last check</span>
          <ul>
            {b.changes
              .filter((c) => ['deals', 'received', 'edited'].includes(c.key))
              .map((c) => (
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
          <Figures d={d} metaSpent={metaSpent} changed={b.changedKeys.map((k) => (k === 'deals' ? 'deals' : k))} />

          <div className="mk-grid">
            <section className="panel" aria-labelledby="deal-h">
              <h2 id="deal-h" className="panel-title">
                Closed deals: path to cash
              </h2>
              <p className="muted panel-sub">Token, invoice and payment for each closure. Client names stay in the sheet.</p>
              {d.finance.closures.items.length ? <DealLadder items={d.finance.closures.items} today={today} /> : <p className="muted">No closures in the sheet yet.</p>}
              <ChartSource from="Active Leads Sheet" detail="“Closure Leads” tab: token, invoice and payment" />
            </section>
            <aside className="panel" aria-labelledby="f-alerts-h">
              <h2 id="f-alerts-h" className="panel-title">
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
            <section className="panel" aria-labelledby="bud-h">
              <h2 id="bud-h" className="panel-title">
                Ad budget vs actual, this month
              </h2>
              <p className="muted panel-sub">
                Light bar: planned in “{d.finance.adPlan.title}”. Dark bar: spent on Meta so far{meta.data ? '' : ' (loading)'}.
              </p>
              {d.finance.adPlan.projects.length ? (
                <BudgetBullets
                  rows={d.finance.adPlan.projects.map((p) => ({ project: p.project, plan: p.monthly, actual: spentBy ? Math.round(spentBy[p.project] ?? 0) : null }))}
                />
              ) : (
                <p className="muted">No ad budget sheet found.</p>
              )}
              <p className="muted fine">
                Planned {compactRupees(d.finance.adPlan.monthly)} + GST = {compactRupees(d.finance.adPlan.total)} payable.
              </p>
              <ChartSource from="Konu_Meta_Ads_Budget sheet and Meta Ads" detail="plan from the Summary tab, spend from Ads Manager" />
            </section>
            <section className="panel" aria-labelledby="pipe-rev-h">
              <h2 id="pipe-rev-h" className="panel-title">
                Revenue still in the pipeline
              </h2>
              <p className="muted panel-sub">“Closing revenue” on open leads, by stage · {compactRupees(d.finance.pipelineRevenue.total)} in total</p>
              <ul className="revstages">
                {d.finance.pipelineRevenue.byStage.map((s) => {
                  const peak = Math.max(1, ...d.finance.pipelineRevenue.byStage.map((x) => x.amount))
                  return (
                    <li key={s.stage}>
                      <span className="rb-l">{s.stage}</span>
                      <span className="rb-t" aria-hidden>
                        <span style={{ width: `${(s.amount / peak) * 100}%`, background: STAGE_COLOR[s.stage] }} />
                      </span>
                      <span className="rb-v">
                        {compactRupees(s.amount)} <span className="muted">· {s.count}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
              {d.finance.revenuePlan.byMonth.length > 0 && (
                <>
                  <h3 className="sub-h">
                    Revenue plan by expected month
                    {d.finance.revenuePlan.lastModified && <span className="muted stale"> · last updated {shortDate(d.finance.revenuePlan.lastModified)}</span>}
                  </h3>
                  <MiniBars items={d.finance.revenuePlan.byMonth.map((m) => ({ label: monthLabel(m.month), value: m.amount }))} format={compactRupees} />
                </>
              )}
              <ChartSource from="Active Leads Sheet and KONU BUDGET" detail="“Leads” tab: Closing revenue; month plan from “Master Data”" />
            </section>
          </div>

          <section className="panel src-panel" aria-labelledby="fsrc-h">
            <h2 id="fsrc-h" className="panel-title">
              Where these numbers come from
            </h2>
            <p className="muted panel-sub">Closures and pipeline from the Active Leads Sheet; plans from the budget sheets; actual ad spend from Meta Ads.</p>
            <Sources sources={d.sources} keys={['active', 'adPlan', 'budget']} />
          </section>
        </>
      )}
    </>
  )
}
