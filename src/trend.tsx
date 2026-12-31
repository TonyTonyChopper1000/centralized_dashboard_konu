/* The trend card on Today: enquiries by week from Zoho, and ad leads, cost per lead and ad spend by month from
   Meta. One measure at a time, on its own scale: a line for a level that moves (enquiries, cost), blocks for an
   amount that adds up (leads, spend). The last point is still running, so it is drawn open and says "so far". Every figure is one the Sales or Marketing page already shows; nothing is estimated. */
import { useState, type ReactNode } from 'react'
import { Area, Blocks } from './viz'
import { count, leadCost, rupees, shortDate, useMeta, type MetaOk } from './meta'
import { ChartSource } from './shared'
import { useZoho, type ZohoOk } from './zoho'

type Point = { full: string; tick: string; v: number | null }
type View = { points: Point[]; fmt: (n: number) => string; line: ReactNode; from: string; detail: string }
type Key = 'enquiries' | 'leads' | 'cost' | 'spend'

const TABS: { key: Key; label: string }[] = [
  { key: 'enquiries', label: 'Enquiries' },
  { key: 'leads', label: 'Ad leads' },
  { key: 'cost', label: 'Cost per lead' },
  { key: 'spend', label: 'Ad spend' },
]

const month = (m: string, style: 'long' | 'short') => new Intl.DateTimeFormat('en-IN', { month: style, timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

function enquiries(d: ZohoOk): View {
  const e = d.enquiries
  return {
    points: e.weekly.map((w) => ({ full: `Week of ${shortDate(w.week)}`, tick: shortDate(w.week), v: w.count })),
    fmt: count,
    line: (
      <>
        <strong>{count(e.new30)}</strong> in the last 30 days, {count(e.prev30)} in the 30 before
      </>
    ),
    from: 'Zoho CRM',
    detail: 'new enquiries by week, last 12 weeks',
  }
}

function monthly(d: MetaOk, key: Exclude<Key, 'enquiries'>): View {
  const pick = { leads: (m: MetaOk['monthly'][number]) => m.leads, cost: (m: MetaOk['monthly'][number]) => leadCost(m), spend: (m: MetaOk['monthly'][number]) => m.spend }[key]
  const now = key === 'cost' ? leadCost(d.thisMonth) : d.thisMonth[key]
  const before = key === 'cost' ? leadCost(d.lastMonth) : d.lastMonth[key]
  const fmt = key === 'leads' ? count : rupees
  return {
    points: d.monthly.map((m) => ({ full: month(m.month, 'long'), tick: month(m.month, 'short'), v: pick(m) })),
    fmt,
    line: (
      <>
        <strong>{now === null ? 'No leads yet' : fmt(now)}</strong> this month so far, {before === null ? 'no leads' : fmt(before)} in all of last month
      </>
    ),
    from: 'Meta Ads',
    detail: key === 'spend' ? 'all ads by month, hiring ads included' : 'by month, hiring ads left out',
  }
}

export function TrendCard() {
  const zoho = useZoho()
  const meta = useMeta()
  const [key, setKey] = useState<Key>('enquiries')
  const src = key === 'enquiries' ? zoho : meta
  const view = key === 'enquiries' ? zoho.data && enquiries(zoho.data) : meta.data && monthly(meta.data, key)
  const label = TABS.find((t) => t.key === key)!.label
  return (
    <section className="panel trend-card" aria-labelledby="trend-h">
      <div className="trend-head">
        <div>
          <h2 id="trend-h" className="panel-title">
            {label}
          </h2>
          {view && <p className="trend-line">{view.line}</p>}
        </div>
        <div className="seg seg-sm" role="radiogroup" aria-label="Measure">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="radio" aria-checked={key === t.key} className="seg-btn" onClick={() => setKey(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {view ? (
        <>
          {key === 'enquiries' || key === 'cost' ? (
            <Area
              key={key}
              points={view.points.map((p) => ({ key: p.full, tick: p.tick, full: p.full, v: p.v }))}
              format={view.fmt}
              label={label}
              pin={key === 'cost' ? 'low' : 'high'}
              none="No leads"
              height={300}
              running
            />
          ) : (
            <div className="trend-blocks">
              <Blocks key={key} items={view.points.map((p) => ({ label: p.tick, full: p.full, value: p.v }))} format={view.fmt} label={label} noun={key === 'leads' ? 'lead' : undefined} rows={10} running />
            </div>
          )}
          <ChartSource from={view.from} detail={`${view.detail}; the last ${key === 'enquiries' ? 'week' : 'month'} is still running`} />
        </>
      ) : (
        <p className="trend-wait" role="status">
          {src.error ? `${key === 'enquiries' ? 'Zoho CRM' : 'Meta Ads'} could not load, so there is no chart to show.` : 'Loading…'}
        </p>
      )}
    </section>
  )
}
