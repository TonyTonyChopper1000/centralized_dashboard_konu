/* The trend card on Today: enquiries by week from Zoho, and ad leads, cost per lead and ad spend by month from
   Meta. One measure at a time, on its own scale. The last point is still running, so it is drawn lighter and
   says "so far". Every figure is one the Sales or Marketing page already shows; nothing is estimated. */
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useChartHover } from './hover'
import { count, leadCost, rupees, shortDate, useMeta, type MetaOk } from './meta'
import { ChartSource } from './shared'
import { useZoho, type ZohoOk } from './zoho'

type Point = { full: string; tick: string; v: number | null }
type View = { points: Point[]; fmt: (n: number) => string; unit: string; line: ReactNode; from: string; detail: string }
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
    unit: 'enquiries',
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
    unit: key === 'leads' ? 'business leads' : key === 'cost' ? 'per lead' : 'spent on ads',
    line: (
      <>
        <strong>{now === null ? 'No leads yet' : fmt(now)}</strong> this month so far, {before === null ? 'no leads' : fmt(before)} in all of last month
      </>
    ),
    from: 'Meta Ads',
    detail: key === 'spend' ? 'all ads by month, hiring ads included' : 'by month, hiring ads left out',
  }
}

// a round top for the scale, so the gridlines land on easy numbers
function niceMax(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return ([1, 2, 4, 5, 10].find((k) => v / p <= k) ?? 10) * p
}

function Bars({ view, label }: { view: View; label: string }) {
  const { points, fmt } = view
  const { hover, setHover, keys } = useChartHover(points.length)
  const last = points.length - 1
  const max = niceMax(Math.max(0, ...points.map((p) => p.v ?? 0)))
  const say = (i: number) => `${points[i].full}${i === last ? ' so far' : ''}: ${points[i].v === null ? 'no leads' : fmt(points[i].v)}`
  return (
    <div className="trend-plot">
      <div className="trend-axis" aria-hidden>
        {[max, max / 2, 0].map((v) => (
          <span key={v}>{fmt(v)}</span>
        ))}
      </div>
      <div className="trend-bars" {...keys} role="group" aria-roledescription="chart" aria-label={`${label}. ${points.map((_, i) => say(i)).join('; ')}. Use the arrow keys to read each one.`}>
        {points.map((p, i) => (
          <div key={p.full} className={`trend-col ${hover === i ? 'is-on' : ''} ${i === last ? 'is-now' : ''}`} onPointerEnter={() => setHover(i)} style={{ '--h': (p.v ?? 0) / max } as CSSProperties}>
            <span className="trend-slot">
              {p.v === null ? <span className="trend-none">none</span> : <span className="trend-bar" />}
              {hover === i && (
                <span className={`trend-tip ${i < points.length / 4 ? 'is-start' : i > (points.length * 3) / 4 - 1 ? 'is-end' : ''}`}>
                  <strong>{p.v === null ? 'No leads' : fmt(p.v)}</strong>
                  <span>
                    {p.full}
                    {i === last ? ', so far' : ''}
                  </span>
                </span>
              )}
            </span>
            <span className={`trend-tick ${(last - i) % 2 ? 'is-odd' : ''}`}>{p.tick}</span>
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {hover === null ? '' : say(hover)}
      </p>
    </div>
  )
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
          <Bars key={key} view={view} label={label} />
          <ChartSource from={view.from} detail={`${view.detail}; the lighter bar is still running`} />
        </>
      ) : (
        <p className="trend-wait" role="status">
          {src.error ? `${key === 'enquiries' ? 'Zoho CRM' : 'Meta Ads'} could not load, so there is no chart to show.` : 'Loading…'}
        </p>
      )}
    </section>
  )
}
