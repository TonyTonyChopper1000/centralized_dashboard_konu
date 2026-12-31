import { useState, type CSSProperties } from 'react'
import type { DayPoint, WeekPoint } from '../api/meta'
import { count, cpl, rupees, shortDate } from './meta'
import { categoryColors } from './palette'
import { useChartHover } from './hover'
import { Area } from './viz'

/* A project keeps its colour on every chart (src/palette.ts); smaller projects fold into "Other". */
export const OTHER = 'Other'

export function projectColors(projects: string[]) {
  return categoryColors([...projects, OTHER])
}

/* ---------- 1. Spend or leads per day: one row per project, so each keeps its own rhythm ---------- */

type Metric = 'spend' | 'leads'
const RANGES = [7, 30, 90] as const

type Days = { daily: DayPoint[]; projects: string[]; range?: number; result?: 'leads' | 'conversions'; money?: (n: number) => string; source?: string }
export function ProjectDays({ daily, projects, range: fixed, result = 'leads', money = rupees, source = 'Meta' }: Days) {
  const Result = result === 'leads' ? 'Business leads' : 'Conversions'
  const one = result === 'leads' ? 'business lead' : 'conversion'
  const [metric, setMetric] = useState<Metric>('spend')
  const [own, setRange] = useState<(typeof RANGES)[number]>(30)
  const range = fixed ?? own // the page's filter sets the range when it has one
  const [hidden, setHidden] = useState<string[]>([])

  const colors = projectColors(projects)
  const days = daily.slice(-range)
  const { hover, setHover, keys } = useChartHover(days.length)
  const fmt = metric === 'spend' ? money : count

  // value of one series on one day
  const val = (d: DayPoint, s: string) => {
    if (s === OTHER) {
      return Object.entries(d.byProject)
        .filter(([k]) => !projects.includes(k))
        .reduce((t, [, v]) => t + v[metric], 0)
    }
    return d.byProject[s]?.[metric] ?? 0
  }
  // "Other" only when a smaller project did spend or bring something in
  const series = !projects.length || days.some((d) => Object.entries(d.byProject).some(([k, v]) => !projects.includes(k) && (v.spend || v.leads))) ? [...projects, OTHER] : projects
  const visible = series.filter((s) => !hidden.includes(s))
  const totals = days.map((d) => visible.reduce((t, s) => t + val(d, s), 0))
  const top = Math.max(0, ...visible.flatMap((s) => days.map((d) => val(d, s))))
  const peak = Math.max(1, top)
  const seriesTotal = (s: string) => days.reduce((t, d) => t + val(d, s), 0)
  const grand = totals.reduce((a, b) => a + b, 0)
  // one row of day marks: its own name, its total (or the picked day's value), and a bar a day
  const row = (name: string, values: number[], scale: number, color: string, all = false) => (
    <div key={name} className={`rd-row ${all ? 'is-all' : ''}`} style={{ '--c': color } as CSSProperties}>
      <span className="rd-name">{name}</span>
      <span className="rd-v">{fmt(hover === null ? values.reduce((a, b) => a + b, 0) : values[hover])}</span>
      <span className="rd-days" aria-hidden>
        {values.map((v, i) => (
          <span key={days[i].date} className={`rd-d ${hover === i ? 'is-on' : ''}`} onPointerEnter={() => setHover(i)}>
            <span style={{ height: v ? `${Math.max(5, (v / scale) * 100)}%` : 0 }} />
          </span>
        ))}
      </span>
    </div>
  )
  const toggle = (s: string) => setHidden((h) => (h.includes(s) ? h.filter((x) => x !== s) : visible.length > 1 ? [...h, s] : h))
  if (!days.length) return <p className="viz-empty">{source} returned no days for this period.</p>

  return (
    <div className="pchart">
      <div className="pchart-controls">
        <div className="seg seg-sm" role="radiogroup" aria-label="Measure">
          {(['spend', 'leads'] as Metric[]).map((m) => (
            <button key={m} role="radio" aria-checked={metric === m} className="seg-btn" onClick={() => setMetric(m)}>
              {m === 'spend' ? 'Spend' : result === 'leads' ? 'Leads' : 'Conversions'}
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
          <span className="muted">{metric === 'spend' ? 'Spent' : Result}</span> {fmt(grand)}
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

      <div className={`rd ${hover === null ? '' : 'has-on'}`}>
        <div
          className="rd-rows"
          {...keys}
          role="group"
          aria-roledescription="chart"
          aria-label={`${metric === 'spend' ? 'Spend' : Result} per day for the last ${days.length} days, by project. Total ${fmt(grand)}. Use the arrow keys to read each day.`}
        >
          {visible.length > 1 && row('All shown', totals, Math.max(1, ...totals), 'var(--ink)', true)}
          {visible.map((s) => row(s, days.map((d) => val(d, s)), peak, colors[s]))}
        </div>
        <div className="pd-axis" aria-hidden>
          <span>{shortDate(days[0].date)}</span>
          <span>{shortDate(days[Math.floor(days.length / 2)].date)}</span>
          <span>{shortDate(days[days.length - 1].date)}</span>
        </div>
        <p className="viz-key" aria-live="polite">
          {hover === null
            ? !top
              ? `No ${metric === 'spend' ? 'spend' : result} on any of these days`
              : `Projects share one scale (${fmt(top)} at most in a day)${visible.length > 1 ? '; the top row has its own' : ''}`
            : `${shortDate(days[hover].date)}: ${metric === 'spend' ? `${count(days[hover].leads)} ${one}${days[hover].leads === 1 ? '' : 's'}` : `${money(days[hover].spend)} spent`}, all projects`}
        </p>
      </div>
    </div>
  )
}

/* ---------- 2. Cost per lead, week by week ---------- */

/* The bigger the dot, the more leads that week: a cheap week on two leads says less than one on forty. */
export function WeeklyCpl({ weekly }: { weekly: WeekPoint[] }) {
  return (
    <>
      <Area
        label="Cost per lead by week"
        pin="low"
        none="No leads"
        format={rupees}
        points={weekly.map((w) => {
          const more = `${rupees(w.spend)} spent, ${w.leads} lead${w.leads === 1 ? '' : 's'}`
          return { key: w.week, tick: shortDate(w.week), full: `Week of ${shortDate(w.week)}`, v: cpl(w.spend, w.leads), weight: w.leads, more, moreText: more }
        })}
      />
      <p className="viz-key">A bigger dot means more leads that week</p>
    </>
  )
}
