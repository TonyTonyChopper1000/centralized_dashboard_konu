import { Ticks } from './viz'
import { RefreshCw, Wallet } from 'lucide-react'
import { BlockedSheets, ChartSource, useLiveTeams } from './shared'
import { AlertList, InShort, KpiCard, KpiGrid, LastRead, LivePill, PageHeader } from './ui'
import { refreshBusiness, useBusiness, type BizOk } from './business'
import { oldestRead } from './live'
import { ago, compactRupees, refreshMeta, shortDate, useMeta, type MetaOk } from './meta'
import { BudgetBullets, DealLadder, MiniBars, Sources, STAGE_COLOR } from './bizcharts'
import { Chips, PageFilterBar, useSessionFilter } from './pagefilter'
import { ZPipeline } from './zohocharts'

/* ---------- filters: which closed deals, and which project's ad budget ---------- */

type DealPick = 'all' | 'paid' | 'collect' | 'overdue' | 'noinvoice'
type FFilter = { deals: DealPick; project: string | null }
const F_DEFAULT: FFilter = { deals: 'all', project: null }
const DEAL_PICKS: DealPick[] = ['all', 'paid', 'collect', 'overdue', 'noinvoice']
const isFFilter = (v: unknown): v is FFilter =>
  !!v && typeof v === 'object' && DEAL_PICKS.includes((v as FFilter).deals) && ((v as FFilter).project === null || typeof (v as FFilter).project === 'string')
type Closures = BizOk['finance']['closures']
type Deal = Closures['items'][number]
const DEAL_TEST: Record<DealPick, (d: Deal, today: string) => boolean> = {
  all: () => true,
  paid: (d) => d.paid,
  collect: (d) => !d.paid,
  overdue: (d, today) => !d.paid && !!d.expectedBy && d.expectedBy < today,
  noinvoice: (d) => !d.invoiced,
}
const DEAL_LABEL: Record<DealPick, string> = { all: 'All closed deals', paid: 'Paid', collect: 'Still to collect', overdue: 'Overdue', noinvoice: 'Not invoiced' }

// the server's closure totals (api/excel.ts), worked out again for the deals the filter keeps
function closuresOf(items: Deal[]): Closures {
  const sum = (f: (x: Deal) => number | null) => items.reduce((s, x) => s + (f(x) ?? 0), 0)
  return {
    deals: items.length,
    dealValue: sum((x) => x.dealValue),
    commission: sum((x) => x.commission),
    tokens: sum((x) => x.token),
    received: items.filter((x) => x.paid).reduce((s, x) => s + (x.commission ?? 0), 0),
    invoiced: items.filter((x) => x.invoiced).length,
    paid: items.filter((x) => x.paid).length,
    items,
  }
}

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

function Figures({ c, plan, project, metaSpent, changed }: { c: Closures; plan: number; project: string | null; metaSpent: number | null; changed: string[] }) {
  const pending = c.commission - c.received
  const over = metaSpent !== null && metaSpent > plan
  return (
    <KpiGrid label="Finance numbers">
      <KpiCard changed={changed.includes('deals')} label="Closed deal value" value={compactRupees(c.dealValue)} note={`${c.deals} deal${c.deals === 1 ? '' : 's'}`} />
      <KpiCard label="Konu commission" value={compactRupees(c.commission)} note={c.dealValue ? `${((c.commission / c.dealValue) * 100).toFixed(1)}% of deal value` : ''} />
      <KpiCard changed={changed.includes('received')} label="Received" value={compactRupees(c.received)} note={`${c.paid} of ${c.deals} paid`} />
      <KpiCard label="Still to collect" value={compactRupees(pending)} note={`${c.invoiced} of ${c.deals} invoiced`} tone={pending > 0 ? 'warn' : undefined} />
      <KpiCard label="Tokens received" value={compactRupees(c.tokens)} note="Advance from buyers" />
      <KpiCard
        label={project ? `Ad spend vs plan · ${project}` : 'Ad spend vs plan'}
        value={metaSpent !== null ? compactRupees(metaSpent) : '—'}
        note={`of ${compactRupees(plan)} planned this month`}
        tone={over ? 'bad' : undefined}
      />
    </KpiGrid>
  )
}

export default function FinancePage() {
  const b = useBusiness()
  const meta = useMeta()
  const busy = b.loading || meta.loading
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'finance')!
  const d = b.data
  const mine = alerts.filter((a) => a.team === 'finance')
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
  const spentBy = metaSpendByProject(meta.data)
  const [f, setF] = useSessionFilter<FFilter>('konu:fin-filter', F_DEFAULT, isFFilter)
  const projects = d ? d.finance.adPlan.projects.map((p) => p.project) : []
  const project = f.project && projects.includes(f.project) ? f.project : null
  const planRows = d ? d.finance.adPlan.projects.filter((p) => !project || p.project === project) : []
  const plan = project ? planRows.reduce((t, p) => t + p.monthly, 0) : (d?.finance.adPlan.monthly ?? 0)
  const planTotal = project ? planRows.reduce((t, p) => t + p.total, 0) : (d?.finance.adPlan.total ?? 0)
  const metaSpent = spentBy ? (project ? (spentBy[project] ?? 0) : Object.values(spentBy).reduce((a, v) => a + v, 0)) : null
  const allItems = d?.finance.closures.items ?? []
  const cl = d ? (f.deals === 'all' ? d.finance.closures : closuresOf(allItems.filter((x) => DEAL_TEST[f.deals](x, today)))) : undefined
  const changedF = f.deals !== F_DEFAULT.deals || project !== null
  const topStage = d ? [...d.finance.pipelineRevenue.byStage].filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount)[0] : undefined

  return (
    <>
      <PageHeader
        icon={Wallet}
        title="Finance"
        status={team.status}
        reason={team.headline}
        fresh={<LivePill part={!!b.data || !!meta.data} checkedAt={oldestRead(b, meta)} error={b.error ?? meta.error} loading={busy} extra="team sheets and Meta Ads" />}
        actions={
          <button className="btn" onClick={() => { void refreshBusiness(true); void refreshMeta(true) }} disabled={busy} aria-busy={busy}>
            <RefreshCw size={15} aria-hidden className={busy ? 'spin' : ''} /> {busy ? 'Checking' : 'Refresh'}
          </button>
        }
      />

      {b.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not read the finance sheets.</strong> {b.error.replace(/\.+$/, '')}. <LastRead at={b.checkedAt} every={3} />
        </div>
      )}
      {meta.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not read ad spend from Meta Ads.</strong> {meta.error.replace(/\.+$/, '')}. <LastRead at={meta.checkedAt} every={5} />
        </div>
      )}

      {!b.error && <BlockedSheets sheets={d?.blocked} only={['budget', 'adPlan']} />}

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
          <PageFilterBar
            label="Filter this page"
            changed={changedF}
            onReset={() => setF(F_DEFAULT)}
            note={
              <>
                Showing <strong>{DEAL_LABEL[f.deals].toLowerCase()}</strong> and the ad budget for <strong>{project ?? 'all projects'}</strong>. The sheet doesn’t tie a closed deal to a
                project, so the project only changes the ad budget; revenue still in the pipeline always shows every open lead.
              </>
            }
          >
            <Chips
              label="Closed deals"
              value={f.deals}
              onPick={(v) => setF({ ...f, deals: v })}
              choices={DEAL_PICKS.map((k) => ({ value: k, label: DEAL_LABEL[k], n: allItems.filter((x) => DEAL_TEST[k](x, today)).length }))}
            />
            {projects.length > 1 && (
              <Chips
                label="Ad budget project"
                value={project}
                onPick={(v) => setF({ ...f, project: v })}
                choices={[{ value: null as string | null, label: 'All projects' }, ...projects.map((p) => ({ value: p as string | null, label: p }))]}
              />
            )}
          </PageFilterBar>

          <Figures c={cl!} plan={plan} project={project} metaSpent={metaSpent} changed={b.changedKeys.map((k) => (k === 'deals' ? 'deals' : k))} />

          <section className="panel alerts-wide">
            <AlertList alerts={mine} headingId="f-alerts-h" checked={b.checkedAt ? ago(b.checkedAt) : undefined} />
          </section>

          <div className="mk-grid" data-balance>
            <section className="panel" aria-labelledby="deal-h">
              <h2 id="deal-h" className="panel-title">
                Closed deals: path to cash
              </h2>
              <p className="muted panel-sub">Token, invoice and payment for each closure. Client names stay in the sheet.</p>
              {f.deals !== 'all' && <p className="muted fine">{DEAL_LABEL[f.deals]} only · {cl!.deals} of {allItems.length} closed deals</p>}
              {cl && cl.deals > 0 && (
                <InShort>
                  <strong>
                    {cl.deals} deal{cl.deals === 1 ? '' : 's'} closed
                  </strong>{' '}
                  worth {compactRupees(cl.dealValue)}; {cl.paid} paid in full. <strong>{compactRupees(cl.commission - cl.received)}</strong> commission still to collect.
                </InShort>
              )}
              {cl && cl.deals > 0 && (
                <ZPipeline
                  label="From closed deal to cash"
                  changed={[]}
                  steps={[
                    { k: 'closed', label: 'Closed', n: cl.deals, note: `${compactRupees(cl.dealValue)} deal value` },
                    { k: 'invoiced', label: 'Invoiced', n: cl.invoiced, note: 'Commission invoice sent' },
                    { k: 'paid', label: 'Paid in full', n: cl.paid, note: `${compactRupees(cl.received)} received` },
                  ]}
                  rate={(n, prev) => `${n} of ${prev.n}`}
                />
              )}
              {cl!.items.length ? (
                <DealLadder items={cl!.items} today={today} />
              ) : (
                <p className="muted">{allItems.length ? `No closed deals are ${DEAL_LABEL[f.deals].toLowerCase()} right now.` : 'No closures in the sheet yet.'}</p>
              )}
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
                      <Ticks share={s.amount / peak} color={s.stage === 'Not mentioned' ? 'var(--cat-unknown)' : STAGE_COLOR[s.stage]} />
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
                  <MiniBars items={d.finance.revenuePlan.byMonth.map((m) => ({ label: monthLabel(m.month), value: m.amount }))} format={compactRupees} latest={false} label="Planned revenue by expected month" />
                </>
              )}
              <ChartSource from="Active Leads Sheet and KONU BUDGET" detail="“Leads” tab: Closing revenue; month plan from “Master Data”" />
            </section>
          </div>

            <section className="panel" aria-labelledby="bud-h">
              <h2 id="bud-h" className="panel-title">
                Ad budget vs actual, this month{project ? ` · ${project}` : ''}
              </h2>
              <p className="muted panel-sub">
                Pale ticks up to the marker: planned in “{d.finance.adPlan.title}”. Solid ticks: spent on Meta so far{meta.data ? '' : meta.error ? ' (could not be read)' : ' (loading)'}.
              </p>
              {metaSpent !== null && plan > 0 && (
                <InShort>
                  <strong>{compactRupees(metaSpent)}</strong> spent of {compactRupees(plan)} planned so far this month (
                  {Math.round((metaSpent / plan) * 100)}%).
                </InShort>
              )}
              {planRows.length ? (
                <BudgetBullets
                  rows={planRows.map((p) => ({ project: p.project, plan: p.monthly, actual: spentBy ? Math.round(spentBy[p.project] ?? 0) : null }))}
                />
              ) : (
                <p className="muted">No ad budget sheet found.</p>
              )}
              <p className="muted fine">
                Planned {compactRupees(plan)} + GST = {compactRupees(planTotal)} payable.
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
