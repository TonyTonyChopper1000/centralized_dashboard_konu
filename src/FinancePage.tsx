import { RefreshCw, Wallet } from 'lucide-react'
import { ChartSource, useLiveTeams } from './shared'
import { AlertList, InShort, KpiCard, KpiGrid, LivePill, PageHeader } from './ui'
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
  const over = metaSpent !== null && metaSpent > d.finance.adPlan.monthly
  return (
    <KpiGrid label="Finance numbers">
      <KpiCard changed={changed.includes('deals')} label="Closed deal value" value={compactRupees(c.dealValue)} note={`${c.deals} deal${c.deals === 1 ? '' : 's'}`} />
      <KpiCard label="Konu commission" value={compactRupees(c.commission)} note={c.dealValue ? `${((c.commission / c.dealValue) * 100).toFixed(1)}% of deal value` : ''} />
      <KpiCard changed={changed.includes('received')} label="Received" value={compactRupees(c.received)} note={`${c.paid} of ${c.deals} paid`} />
      <KpiCard label="Still to collect" value={compactRupees(pending)} note={`${c.invoiced} of ${c.deals} invoiced`} tone={pending > 0 ? 'warn' : undefined} />
      <KpiCard label="Tokens received" value={compactRupees(c.tokens)} note="Advance from buyers" />
      <KpiCard
        label="Ad spend vs plan"
        value={metaSpent !== null ? compactRupees(metaSpent) : '—'}
        note={`of ${compactRupees(d.finance.adPlan.monthly)} planned this month`}
        tone={over ? 'bad' : undefined}
      />
    </KpiGrid>
  )
}

export default function FinancePage() {
  const b = useBusiness()
  const meta = useMeta()
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'finance')!
  const d = b.data
  const mine = alerts.filter((a) => a.team === 'finance')
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
  const spentBy = metaSpendByProject(meta.data)
  const metaSpent = spentBy ? Object.values(spentBy).reduce((a, v) => a + v, 0) : null
  const cl = d?.finance.closures
  const topStage = d ? [...d.finance.pipelineRevenue.byStage].filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount)[0] : undefined

  return (
    <>
      <PageHeader
        icon={Wallet}
        title="Finance"
        status={team.status}
        reason={team.headline}
        fresh={<LivePill checkedAt={b.checkedAt} error={b.error} loading={b.loading} extra="team sheets and Meta Ads" />}
        actions={
          <button className="btn" onClick={() => refreshBusiness(true)} disabled={b.loading} aria-busy={b.loading}>
            <RefreshCw size={15} aria-hidden className={b.loading ? 'spin' : ''} /> {b.loading ? 'Checking' : 'Refresh'}
          </button>
        }
      />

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

          <section className="panel alerts-wide">
            <AlertList alerts={mine} headingId="f-alerts-h" checked={b.checkedAt ? ago(b.checkedAt) : undefined} />
          </section>

          <div className="mk-grid">
            <section className="panel" aria-labelledby="deal-h">
              <h2 id="deal-h" className="panel-title">
                Closed deals: path to cash
              </h2>
              <p className="muted panel-sub">Token, invoice and payment for each closure. Client names stay in the sheet.</p>
              {cl && cl.deals > 0 && (
                <InShort>
                  <strong>
                    {cl.deals} deal{cl.deals === 1 ? '' : 's'} closed
                  </strong>{' '}
                  worth {compactRupees(cl.dealValue)}; {cl.paid} paid in full. <strong>{compactRupees(cl.commission - cl.received)}</strong> commission still to collect.
                </InShort>
              )}
              {d.finance.closures.items.length ? <DealLadder items={d.finance.closures.items} today={today} /> : <p className="muted">No closures in the sheet yet.</p>}
              <ChartSource from="Active Leads Sheet" detail="“Closure Leads” tab: token, invoice and payment" />
            </section>
            <section className="panel" aria-labelledby="pipe-rev-h">
              <h2 id="pipe-rev-h" className="panel-title">
                Revenue still in the pipeline
              </h2>
              <p className="muted panel-sub">“Closing revenue” on open leads, by stage</p>
              {topStage && (
                <InShort>
                  <strong>{compactRupees(d.finance.pipelineRevenue.total)}</strong> is still in open leads. <strong>{topStage.stage}</strong> holds the most ({compactRupees(topStage.amount)}
                  , {topStage.count} {topStage.count === 1 ? 'lead' : 'leads'}).
                </InShort>
              )}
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

            <section className="panel" aria-labelledby="bud-h">
              <h2 id="bud-h" className="panel-title">
                Ad budget vs actual, this month
              </h2>
              <p className="muted panel-sub">
                Pale bar: planned in “{d.finance.adPlan.title}”. Solid bar: spent on Meta so far{meta.data ? '' : ' (loading)'}.
              </p>
              {metaSpent !== null && d.finance.adPlan.monthly > 0 && (
                <InShort>
                  <strong>{compactRupees(metaSpent)}</strong> spent of {compactRupees(d.finance.adPlan.monthly)} planned so far this month (
                  {Math.round((metaSpent / d.finance.adPlan.monthly) * 100)}%).
                </InShort>
              )}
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
