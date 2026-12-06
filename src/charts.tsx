import { useEffect, useRef, useState } from 'react'
import type { DayPoint, WeekPoint } from '../api/meta'
import { count, cpl, rupees, shortDate } from './meta'
import { categoryColors } from './palette'
import { useChartHover } from './hover'

/* A project keeps its colour on every chart (src/palette.ts); smaller projects fold into "Other". */
export const OTHER = 'Other'

export function projectColors(projects: string[]) {
  return categoryColors([...projects, OTHER])
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

/* ---------- 1. Spend or leads per day, stacked by project ---------- */

type Metric = 'spend' | 'leads'
const RANGES = [7, 30, 90] as const

export function ProjectDays({ daily, projects, range: fixed }: { daily: DayPoint[]; projects: string[]; range?: number }) {
  const [metric, setMetric] = useState<Metric>('spend')
  const [own, setRange] = useState<(typeof RANGES)[number]>(30)
  const range = fixed ?? own // the page's filter sets the range when it has one
  const [hidden, setHidden] = useState<string[]>([])

  const series = [...projects, OTHER]
  const colors = projectColors(projects)
  const days = daily.slice(-range)
  const { hover, setHover, keys } = useChartHover(days.length)
  const fmt = metric === 'spend' ? rupees : count

  // value of one series on one day
  const val = (d: DayPoint, s: string) => {
    if (s === OTHER) {
      return Object.entries(d.byProject)
        .filter(([k]) => !projects.includes(k))
        .reduce((t, [, v]) => t + v[metric], 0)
    }
    return d.byProject[s]?.[metric] ?? 0
  }
  const visible = series.filter((s) => !hidden.includes(s))
  const totals = days.map((d) => visible.reduce((t, s) => t + val(d, s), 0))
  const top = niceMax(Math.max(...totals))
  const seriesTotal = (s: string) => days.reduce((t, d) => t + val(d, s), 0)
  const grand = totals.reduce((a, b) => a + b, 0)
  const toggle = (s: string) => setHidden((h) => (h.includes(s) ? h.filter((x) => x !== s) : visible.length > 1 ? [...h, s] : h))

  return (
    <div className="pchart">
      <div className="pchart-controls">
        <div className="seg seg-sm" role="radiogroup" aria-label="Measure">
          {(['spend', 'leads'] as Metric[]).map((m) => (
            <button key={m} role="radio" aria-checked={metric === m} className="seg-btn" onClick={() => setMetric(m)}>
              {m === 'spend' ? 'Spend' : 'Leads'}
            </button>
          ))}
        </div>
        {fixed === undefined && <div className="seg seg-sm" role="radiogroup" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r} role="radio" aria-checked={range === r} className="seg-btn" onClick={() => setRange(r)}>
              {r} days
            </button>
          ))}
        </div>}
        <p className="pchart-total">
          <span className="muted">{metric === 'spend' ? 'Spent' : 'Business leads'}</span> {fmt(grand)}
        </p>
      </div>

      <div className="legend-chips" aria-label="Projects: press to show or hide">
        {series.map((s) => {
          const off = hidden.includes(s)
          return (
            <button key={s} className={`lchip ${off ? 'is-off' : ''}`} aria-pressed={!off} onClick={() => toggle(s)}>
              <span className="swatch" style={{ background: colors[s] }} aria-hidden />
              {s}
              <span className="lchip-val">{fmt(seriesTotal(s))}</span>
            </button>
          )
        })}
      </div>

      <div className="pbars-wrap">
        <div className="pbars-grid" aria-hidden>
          <span>{fmt(top)}</span>
          <span>{fmt(top / 2)}</span>
          <span>0</span>
        </div>
        <div
          className="pbars"
          {...keys}
          role="group"
          aria-roledescription="chart"
          aria-label={`${metric === 'spend' ? 'Spend' : 'Business leads'} per day for the last ${range} days, by project. Total ${fmt(grand)}. Use the arrow keys to read each day.`}
        >
          {days.map((d, i) => (
            <div key={d.date} className={`pcol ${hover === i ? 'is-on' : ''}`} onMouseEnter={() => setHover(i)}>
              <div className="pstack" style={{ height: `${(totals[i] / top) * 100}%` }}>
                {visible
                  .map((s) => ({ s, v: val(d, s) }))
                  .filter((x) => x.v > 0)
                  .reverse()
                  .map(({ s, v }) => (
                    <span key={s} className="pseg" style={{ flexGrow: v, background: colors[s] }} />
                  ))}
              </div>
            </div>
          ))}
          {hover !== null && (
            <div
              className={`ptip ${hover > days.length * 0.6 ? 'is-left' : ''}`}
              style={{ left: `${((hover + 0.5) / days.length) * 100}%`, top: `clamp(0%, calc(${100 - (totals[hover] / top) * 100}% - 16px), 55%)` }}
              role="status"
            >
              <p className="ptip-date">{shortDate(days[hover].date)}</p>
              {visible.map((s) => {
                const v = val(days[hover], s)
                return v > 0 ? (
                  <p key={s} className="ptip-row">
                    <span className="swatch" style={{ background: colors[s] }} aria-hidden />
                    <span>{s}</span>
                    <strong>{fmt(v)}</strong>
                  </p>
                ) : null
              })}
              <p className="ptip-row ptip-sum">
                <span />
                <span>Total</span>
                <strong>{fmt(totals[hover])}</strong>
              </p>
              {metric === 'spend' ? (
                <p className="ptip-note">{days[hover].leads} business lead{days[hover].leads === 1 ? '' : 's'}</p>
              ) : (
                <p className="ptip-note">{rupees(days[hover].spend)} spent</p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="day-axis muted pbars-axis" aria-hidden>
        <span>{shortDate(days[0].date)}</span>
        <span>{shortDate(days[Math.floor(days.length / 2)].date)}</span>
        <span>{shortDate(days[days.length - 1].date)}</span>
      </div>
    </div>
  )
}

/* ---------- 2. Cost per lead, week by week ---------- */

export function WeeklyCpl({ weekly }: { weekly: WeekPoint[] }) {
  const [box, width] = useWidth<HTMLDivElement>()
  const { hover, setHover, keys } = useChartHover(weekly.length)
  const H = 200
  const pad = { l: 56, r: 12, t: 14, b: 26 }
  const pts = weekly.map((w) => ({ ...w, c: cpl(w.spend, w.leads) }))
  const vals = pts.map((p) => p.c).filter((c): c is number => c !== null)
  const top = niceMax(Math.max(1, ...vals))
  const iw = Math.max(0, width - pad.l - pad.r)
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (pts.length > 1 ? (i / (pts.length - 1)) * iw : iw / 2)
  const y = (v: number) => pad.t + ih - (v / top) * ih

  // line breaks where a week had no leads
  const segs: string[] = []
  let cur = ''
  pts.forEach((p, i) => {
    if (p.c === null) {
      if (cur) segs.push(cur)
      cur = ''
      return
    }
    cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.c).toFixed(1)}`
  })
  if (cur) segs.push(cur)

  const ticks = [0, top / 2, top]
  // keep week labels about 72px apart so they never collide
  const labelEvery = Math.max(1, Math.ceil(pts.length / Math.max(1, Math.floor(iw / 72))))
  const onMove = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
    const rel = e.clientX - rect.left - pad.l
    const i = Math.round((rel / iw) * (pts.length - 1))
    setHover(Math.max(0, Math.min(pts.length - 1, i)))
  }
  const h = hover !== null ? pts[hover] : null

  return (
    <div className="lchart" ref={box} {...keys} role="group" aria-roledescription="chart" aria-label="Cost per lead by week. Use the arrow keys to read each week.">
      {width > 0 && (
        <svg
          width={width}
          height={H}
          onMouseMove={onMove}
          role="img"
          aria-label={`Cost per lead by week: ${pts.map((p) => `${shortDate(p.week)} ${p.c ? rupees(p.c) : 'no leads'}`).join(', ')}`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
                {rupees(t)}
              </text>
            </g>
          ))}
          {pts.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.week} x={x(i)} y={H - 6} textAnchor="middle" className="tick">
                {shortDate(p.week)}
              </text>
            ) : null,
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} className="crosshair" />}
          {segs.map((d) => (
            <path key={d} d={d} className="cpl-line" />
          ))}
          {pts.map((p, i) =>
            p.c !== null ? <circle key={p.week} cx={x(i)} cy={y(p.c)} r={hover === i ? 6 : 4} className="cpl-dot" /> : null,
          )}
        </svg>
      )}
      {h && hover !== null && (
        <div className={`ltip ${hover > pts.length * 0.6 ? 'is-left' : ''}`} style={{ left: x(hover), top: Math.max(0, Math.min(H - 90, (h.c !== null ? y(h.c) : H / 2) - 30)) }} role="status">
          <p className="ptip-date">Week of {shortDate(h.week)}</p>
          <p className="ptip-row">
            <span />
            <span>Cost per lead</span>
            <strong>{h.c ? rupees(h.c) : 'No leads'}</strong>
          </p>
          <p className="ptip-note">
            {rupees(h.spend)} spent · {h.leads} lead{h.leads === 1 ? '' : 's'}
          </p>
        </div>
      )}
    </div>
  )
}

/* ---------- 3. From seen to lead ---------- */

export function Funnel({ seen, clicks, leads, spend }: { seen: number; clicks: number; leads: number; spend: number }) {
  const steps = [
    { label: 'Times seen', value: seen, note: spend && seen ? `${rupees((spend / seen) * 1000)} per 1,000 views` : '' },
    { label: 'Clicks', value: clicks, note: seen ? `1 in ${count(seen / Math.max(clicks, 1))} views` : '' },
    { label: 'Business leads', value: leads, note: clicks ? `1 in ${count(clicks / Math.max(leads, 1))} clicks` : '' },
  ]
  return (
    <ol className="funnel">
      {steps.map((s, i) => (
        <li key={s.label} className={`fstep fstep-${i + 1}`}>
          <span className="flabel">{s.label}</span>
          <span className="fvalue">{count(s.value)}</span>
          <span className="fnote muted">{s.note}</span>
        </li>
      ))}
    </ol>
  )
}
