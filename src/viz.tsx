/* The chart marks every page shares. Each job has one mark, so a reader learns it once:
     Area     a level over time       a line over fine ticks; the peak and the latest point carry their value
     Blocks   an amount per period    columns of blocks, each worth the amount printed under the chart
     Ticks    a ranking or a share    a bar of ticks; pale ticks appear only when there is a real whole to fill
     Units    parts of a whole        squares: one per record, or one per 1% when there are too many to draw
     HeatDays a daily rhythm          a calendar, darker on busier days
     PairDays two daily measures      one above the line, one below, each on its own labelled scale
   Nothing here estimates: a missing value is a gap, and a running period is drawn open or lighter. */
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useChartHover } from './hover'
import { count } from './meta'

const css = (o: Record<string, string | number>) => o as CSSProperties

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

// a round step, so gridlines and blocks land on easy numbers
function niceStep(raw: number, whole: boolean) {
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)))
  const s = ([1, 2, 2.5, 5, 10].find((k) => raw / p <= k + 1e-9) ?? 10) * p
  return whole ? Math.max(1, Math.ceil(s)) : s
}

/* ---------- Ticks ---------- */

/** share: 0 to 1 of the track. of: how much of the track the pale remainder fills (leave out when there is no whole). */
export function Ticks({ share, of, color, mark, over, label }: { share: number; of?: number; color?: string; mark?: number; over?: boolean; label?: string }) {
  const clamp = (n: number) => `${Math.max(0, Math.min(1, n)) * 100}%`
  return (
    <span className="tk" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {of !== undefined && <span className="tk-of" style={{ width: clamp(of) }} />}
      {share > 0 && <span className="tk-on" style={{ width: clamp(share), background: color }} />}
      {over && mark !== undefined && share > mark && <span className="tk-on is-over" style={{ left: clamp(mark), width: clamp(share - mark) }} />}
      {mark !== undefined && <span className="tk-mark" style={{ left: clamp(mark) }} />}
    </span>
  )
}

/** A ranking with only a few records: one dot each, so 1 against 2 is not drawn as a wall of ticks. */
export function Dots({ n, color }: { n: number; color?: string }) {
  return (
    <span className="dt" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ background: color }} />
      ))}
    </span>
  )
}

/* ---------- Units: parts of a whole ---------- */

export type UnitPart = { label: string; count: number; color: string; hatched?: boolean; pct: number }

/** Shares out n squares by largest remainder; a part with anything in it always keeps at least one. */
export function shareOut(counts: number[], n: number) {
  const total = counts.reduce((a, b) => a + b, 0)
  if (!total) return counts.map(() => 0)
  const raw = counts.map((c) => (c / total) * n)
  const out = raw.map((r, i) => (counts[i] ? Math.max(1, Math.floor(r)) : 0))
  let left = n - out.reduce((a, b) => a + b, 0)
  const byRest = raw.map((r, i) => ({ i, rest: r - Math.floor(r) })).sort((a, b) => b.rest - a.rest)
  for (let k = 0; left > 0; k++, left--) out[byRest[k % byRest.length].i]++
  while (left < 0) {
    out[out.indexOf(Math.max(...out))]--
    left++
  }
  return out
}

export function Units({ parts, label, noun = 'record' }: { parts: UnitPart[]; label: string; noun?: string }) {
  const [on, setOn] = useState<string | null>(null)
  const total = parts.reduce((n, p) => n + p.count, 0)
  if (!total) return <p className="viz-empty">Nothing to show yet.</p>
  const each = total <= 100
  const cells = each ? parts.map((p) => p.count) : shareOut(parts.map((p) => p.count), 100)
  return (
    <div className={`un ${on ? 'has-on' : ''}`} onPointerLeave={() => setOn(null)}>
      <div className={`un-grid ${total <= 30 ? 'is-few' : ''}`} role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${count(p.count)}, ${p.pct}%`).join('; ')}`}>
        {parts.flatMap((p, k) =>
          Array.from({ length: cells[k] }, (_, i) => (
            <i key={`${p.label}-${i}`} className={`${p.hatched ? 'is-hatched' : ''} ${on === p.label ? 'is-on' : ''}`} style={{ background: p.color }} title={`${p.label}: ${count(p.count)} · ${p.pct}%`} onPointerEnter={() => setOn(p.label)} />
          )),
        )}
      </div>
      <ul className="un-keys">
        {parts.map((p) => (
          <li key={p.label} className={on === p.label ? 'is-on' : ''} onPointerEnter={() => setOn(p.label)}>
            <i className={p.hatched ? 'is-hatched' : ''} style={{ background: p.color }} aria-hidden />
            <span className="un-l">{p.label}</span>
            <strong>{count(p.count)}</strong>
            <span className="un-p">{p.count > 0 && p.pct === 0 ? '<1' : p.pct}%</span>
          </li>
        ))}
      </ul>
      <p className="viz-key">{each ? `One square is one ${noun}` : 'One square is about 1%'}</p>
    </div>
  )
}

/* ---------- Blocks: an amount per period or per band ---------- */

export type Block = { label: string; full?: string; value: number | null; part?: number }

export function Blocks({
  items,
  format = count,
  running = false,
  label,
  rows: want = 8,
  whole = true,
  noun,
  note,
}: {
  items: Block[]
  format?: (n: number) => string
  /** the last column is a period still running */
  running?: boolean
  label: string
  rows?: number
  whole?: boolean
  noun?: string
  /** what the solid part means when items carry one */
  note?: { part: string; rest: string }
}) {
  const { hover, setHover, keys } = useChartHover(items.length)
  const last = items.length - 1
  const max = Math.max(0, ...items.map((i) => i.value ?? 0))
  if (!max) return <p className="viz-empty">Nothing to show for this period.</p>
  const step = niceStep(max / want, whole)
  const rows = Math.max(1, Math.ceil(max / step - 1e-9))
  const top = step * rows
  const say = (i: number) => {
    const it = items[i]
    const v = it.value === null ? 'none' : format(it.value)
    return `${it.full ?? it.label}${running && i === last ? ' so far' : ''}: ${v}${it.part !== undefined && note ? `, ${format(it.part)} ${note.part}` : ''}`
  }
  return (
    <div className="bk">
      <div
        className={`bk-plot ${hover === null ? '' : 'has-on'}`}
        {...keys}
        style={css({ '--rows': rows, '--n': items.length })}
        role="group"
        aria-roledescription="chart"
        aria-label={`${label}. ${items.map((_, i) => say(i)).join('; ')}. Use the arrow keys to read each one.`}
      >
        {items.map((it, i) => (
          <div key={it.full ?? it.label} className={`bk-col ${hover === i ? 'is-on' : ''} ${running && i === last ? 'is-now' : ''} ${it.value === max ? 'is-top' : ''}`} onPointerEnter={() => setHover(i)}>
            <span className="bk-v">{it.value === null ? '–' : it.part !== undefined ? `${format(it.part)}/${format(it.value)}` : format(it.value)}</span>
            <span className="bk-slot" aria-hidden>
              <span className="bk-ghost" />
              {!!it.value && <span className={`bk-fill ${it.part !== undefined ? 'is-rest' : ''}`} style={{ height: `${(it.value / top) * 100}%` }} />}
              {!!it.part && <span className="bk-fill" style={{ height: `${(it.part / top) * 100}%` }} />}
            </span>
            <span className="bk-l">{it.label}</span>
            {running && i === last && <span className="bk-so">so far</span>}
          </div>
        ))}
      </div>
      <p className="viz-key">
        {note && (
          <>
            <i className="k-on" aria-hidden /> {note.part} <i className="k-rest" aria-hidden /> {note.rest} ·{' '}
          </>
        )}
        One block is {format(step)}
        {noun ? ` ${step === 1 ? noun : /y$/.test(noun) ? `${noun.slice(0, -1)}ies` : `${noun}s`}` : ''}
      </p>
      <p className="sr-only" aria-live="polite">
        {hover === null ? '' : say(hover)}
      </p>
    </div>
  )
}

/* ---------- Area: a level over time ---------- */

export type AreaPoint = { key: string; tick: string; full: string; v: number | null; weight?: number; more?: ReactNode; moreText?: string }

// a curve that never overshoots: it stays between the two points it joins
function path(pts: { x: number; y: number }[]) {
  if (!pts.length) return ''
  const n = pts.length
  if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('')
  const m = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x))
  const t = pts.map((_, i) => {
    if (i === 0) return m[0]
    if (i === n - 1) return m[n - 2]
    return m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i])
  })
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`
  for (let i = 1; i < n; i++) {
    const h = (pts[i].x - pts[i - 1].x) / 3
    d += `C${(pts[i - 1].x + h).toFixed(1)},${(pts[i - 1].y + t[i - 1] * h).toFixed(1)} ${(pts[i].x - h).toFixed(1)},${(pts[i].y - t[i] * h).toFixed(1)} ${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`
  }
  return d
}

export function Area({
  points,
  format,
  axis = format,
  label,
  running = false,
  pin = 'high',
  none = 'none',
  height = 240,
}: {
  points: AreaPoint[]
  format: (n: number) => string
  axis?: (n: number) => string
  label: string
  running?: boolean
  /** which extreme carries a label: the high for volume, the low for cost */
  pin?: 'high' | 'low'
  none?: string
  height?: number
}) {
  const [box, w] = useWidth<HTMLDivElement>()
  const id = useId().replace(/:/g, '')
  const { hover, setHover, keys } = useChartHover(points.length)
  const last = points.length - 1
  const vals = points.map((p) => p.v).filter((v): v is number => v !== null)
  const say = (i: number) => `${points[i].full}${running && i === last ? ' so far' : ''}: ${points[i].v === null ? none : format(points[i].v!)}${points[i].moreText ? `, ${points[i].moreText}` : ''}`
  if (!vals.length) return <p className="viz-empty">Nothing to draw for this period.</p>

  const step = niceStep(Math.max(...vals) / 3, false)
  const top = step * Math.max(1, Math.ceil((Math.max(...vals) * 1.08) / step))
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const pad = { l: Math.max(...ticks.map((t) => axis(t).length)) * 7 + 12, r: 16, t: 30, b: 28 }
  const iw = Math.max(0, w - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const x = (i: number) => pad.l + (points.length > 1 ? (i / last) * iw : iw / 2)
  const y = (v: number) => pad.t + ih - (v / top) * ih
  const base = pad.t + ih

  // a missing value breaks the line
  const runs: { i: number; x: number; y: number }[][] = []
  points.forEach((p, i) => {
    if (p.v === null) return
    const prev = runs[runs.length - 1]
    const at = { i, x: x(i), y: y(p.v) }
    if (prev && prev[prev.length - 1].i === i - 1) prev.push(at)
    else runs.push([at])
  })
  const open = running && points[last].v !== null
  const full = open ? points.slice(0, last) : points
  const fullVals = full.map((p) => p.v).filter((v): v is number => v !== null)
  const pinned = fullVals.length ? points.findIndex((p) => p.v === (pin === 'high' ? Math.max(...fullVals) : Math.min(...fullVals))) : -1
  const latest = points.reduce((a, p, i) => (p.v === null ? a : i), -1)
  const callouts = hover !== null ? [hover] : [pinned, latest].filter((i, k, a) => i >= 0 && a.indexOf(i) === k)
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(iw / 58))))
  const maxW = Math.max(1, ...points.map((p) => p.weight ?? 0))
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    setHover(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left - pad.l) / Math.max(1, iw)) * last))))
  }
  // labels that would touch: the pinned one leans left, and the lower of the two hangs under its dot when there is room
  const near = callouts.length === 2 && Math.abs(x(callouts[0]) - x(callouts[1])) < 96
  const lower = pin === 'low' ? pinned : latest
  const room = near && base - y(points[lower].v ?? 0) > 44
  const colW = last ? iw / last : iw

  return (
    <div className="ar" ref={box} style={{ height }} {...keys} role="group" aria-roledescription="chart" aria-label={`${label}. ${points.map((_, i) => say(i)).join('; ')}. Use the arrow keys to read each one.`}>
      {w > 0 && (
        <svg width={w} height={height} onPointerMove={move} onPointerDown={move} aria-hidden>
          <defs>
            <pattern id={`p${id}`} width="5" height="8" patternUnits="userSpaceOnUse">
              <rect width="2" height="8" className="ar-hatch" />
            </pattern>
            <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
              <stop offset="1" stopColor="#fff" stopOpacity="0.12" />
            </linearGradient>
            <mask id={`m${id}`}>
              <rect x="0" y={pad.t} width={w} height={ih} fill={`url(#g${id})`} />
            </mask>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'ar-base' : 'ar-grid'} />
              <text x={pad.l - 10} y={y(t)} dy="0.34em" textAnchor="end" className="ar-tick">
                {axis(t)}
              </text>
            </g>
          ))}
          {hover !== null && <rect className="ar-band" x={Math.max(pad.l, x(hover) - Math.min(26, colW / 2))} y={pad.t} width={Math.min(52, colW)} height={ih} rx="6" />}
          {runs.map((r) => (
            <path key={`f${r[0].i}`} d={`${open && r[r.length - 1].i === last && r.length > 1 ? `${path(r.slice(0, -1))}L${r[r.length - 1].x},${r[r.length - 1].y}` : path(r)}L${r[r.length - 1].x},${base}L${r[0].x},${base}Z`} fill={`url(#p${id})`} mask={`url(#m${id})`} />
          ))}
          {runs.map((r) => {
            const cut = open && r[r.length - 1].i === last && r.length > 1
            return (
              <g key={`l${r[0].i}`}>
                <path d={path(cut ? r.slice(0, -1) : r)} className="ar-line" />
                {cut && <path d={`M${r[r.length - 2].x},${r[r.length - 2].y}L${r[r.length - 1].x},${r[r.length - 1].y}`} className="ar-line is-open" />}
              </g>
            )
          })}
          {points.map((p, i) => {
            if (p.v === null) return null
            const big = callouts.includes(i)
            const r = p.weight !== undefined ? 3 + 6 * Math.sqrt(p.weight / maxW) : big ? 5.5 : 3
            return <circle key={p.key} cx={x(i)} cy={y(p.v)} r={hover === i ? r + 1.5 : r} className={`ar-dot ${open && i === last ? 'is-open' : ''}`} />
          })}
          {points.map((p, i) =>
            (last - i) % every === 0 ? (
              <text key={`t${p.key}`} x={x(i)} y={height - 7} textAnchor={i === last ? 'end' : i === 0 ? 'start' : 'middle'} dx={i === last ? 14 : i === 0 ? -8 : 0} className={`ar-tick ${hover === i || (hover === null && i === last) ? 'is-on' : ''}`}>
                {p.tick}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {w > 0 &&
        callouts.map((i) => {
          const p = points[i]
          const px = x(i)
          const under = room && i === lower
          if (near && !room && i !== latest) return null
          const side = `${px < pad.l + 80 ? 'is-start' : px > w - 100 || (near && i !== latest) ? 'is-end' : ''} ${under ? 'is-under' : ''}`
          return (
            <span key={i} className={`ar-tip ${side} ${hover === null ? '' : 'is-hover'}`} style={css({ left: `${px}px`, top: `${p.v === null ? base - 20 : y(p.v)}px` })} aria-hidden>
              <strong>{p.v === null ? none : format(p.v)}</strong>
              {hover === null ? (
                <span>{i === latest ? (open ? 'so far' : 'latest') : pin === 'high' ? 'highest' : 'lowest'}</span>
              ) : (
                <>
                  <span>
                    {p.full}
                    {running && i === last ? ', so far' : ''}
                  </span>
                  {p.more && <span className="ar-more">{p.more}</span>}
                </>
              )}
            </span>
          )
        })}
      <p className="sr-only" aria-live="polite">
        {hover === null ? '' : say(hover)}
      </p>
    </div>
  )
}

/** The same line at KPI size: the shape only, with the current period open. */
export function MiniLine({ values, caption }: { values: (number | null)[]; caption: string }) {
  const top = Math.max(1, ...values.map((v) => v ?? 0))
  const last = values.length - 1
  const pts = values.map((v, i) => (v === null ? null : { x: 5 + (i / Math.max(1, last)) * 180, y: 46 - (v / top) * 38 }))
  const known = pts.filter((p): p is { x: number; y: number } => p !== null)
  const end = pts[last]
  const before = pts[last - 1]
  return (
    <span className="mini" aria-hidden>
    <svg viewBox="0 0 190 50">
      <path d="M5,47H185" className="mini-base" />
      <path d={path(end ? known.slice(0, -1) : known)} className="mini-l" />
      {end && before && <path d={`M${before.x},${before.y}L${end.x},${end.y}`} className="mini-l is-open" />}
      {end && <circle cx={end.x} cy={end.y} r="4" className="mini-d" />}
    </svg>
    <span className="mini-c">{caption}</span>
    </span>
  )
}

/* ---------- days ---------- */

const dayLabel = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
const weekday = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday first
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function HeatDays({ days, noun, format = count }: { days: { date: string; value: number }[]; noun: string; format?: (n: number) => string }) {
  const { hover, setHover, keys } = useChartHover(days.length)
  if (!days.length) return <p className="viz-empty">No days to show.</p>
  const peak = Math.max(...days.map((d) => d.value))
  const total = days.reduce((s, d) => s + d.value, 0)
  const level = (v: number) => (v <= 0 || !peak ? 0 : Math.min(5, Math.ceil((v / peak) * 5)))
  const best = days.find((d) => d.value === peak && peak > 0)
  const on = hover === null ? null : days[hover]
  return (
    <figure className="hd">
      <p className="hd-read" aria-live="polite">
        {on ? (
          <>
            <strong>{format(on.value)}</strong> {noun} on {DOW[weekday(on.date)]} {dayLabel(on.date)}
          </>
        ) : best ? (
          <>
            Busiest day <strong>{dayLabel(best.date)}</strong>: {format(peak)}
          </>
        ) : (
          <>No {noun} on any of these days</>
        )}
      </p>
      <div className="hd-dow" aria-hidden>
        {DOW.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div
        className="hd-grid"
        {...keys}
        role="group"
        aria-roledescription="chart"
        aria-label={`${format(total)} ${noun} over ${days.length} days, ${dayLabel(days[0].date)} to ${dayLabel(days[days.length - 1].date)}${best ? `. Busiest: ${dayLabel(best.date)}, ${format(peak)}` : ''}. Use the arrow keys to read each day.`}
      >
        {days.map((d, i) => (
          <span key={d.date} className={`hd-day l${level(d.value)} ${hover === i ? 'is-on' : ''}`} style={i === 0 ? { gridColumnStart: weekday(d.date) + 1 } : undefined} onPointerEnter={() => setHover(i)}>
            <span className="hd-date">{i === 0 || d.date.endsWith('-01') ? dayLabel(d.date) : Number(d.date.slice(8))}</span>
            <span className="hd-v">{d.value ? format(d.value) : ''}</span>
          </span>
        ))}
      </div>
      <p className="viz-key hd-key" aria-hidden>
        Fewer
        {[1, 2, 3, 4, 5].map((l) => (
          <i key={l} className={`l${l}`} />
        ))}
        More
      </p>
    </figure>
  )
}

type Side = { name: string; values: number[]; format: (n: number) => string; color: string }

export function PairDays({ dates, up, down }: { dates: string[]; up: Side; down: Side }) {
  const { hover, setHover, keys } = useChartHover(dates.length)
  const last = dates.length - 1
  const sum = (s: Side) => s.values.reduce((a, b) => a + b, 0)
  const half = (s: Side, kind: string) => {
    const peak = Math.max(1, ...s.values)
    return (
      <div className={`pd-half is-${kind}`} style={css({ '--c': s.color })}>
        <span className="pd-peak">{Math.max(...s.values) > 0 ? `${s.format(peak)} at most` : 'None'}</span>
        {s.values.map((v, i) => (
          <span key={dates[i]} className={`pd-d ${hover === i ? 'is-on' : ''}`} onPointerEnter={() => setHover(i)}>
            <span style={{ height: v ? `${Math.max(2, (v / peak) * 100)}%` : 0 }} />
          </span>
        ))}
      </div>
    )
  }
  return (
    <div className="pd">
      <p className="pd-read" aria-live="polite">
        <strong>{hover === null ? `${dates.length} days` : dayLabel(dates[hover])}</strong>
        {[up, down].map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} aria-hidden /> {s.format(hover === null ? sum(s) : s.values[hover])} {s.name}
          </span>
        ))}
      </p>
      <div
        className={`pd-plot ${hover === null ? '' : 'has-on'}`}
        {...keys}
        role="group"
        aria-roledescription="chart"
        aria-label={`Each day from ${dayLabel(dates[0])} to ${dayLabel(dates[last])}: ${up.format(sum(up))} ${up.name} above the line, ${down.format(sum(down))} ${down.name} below it, each on its own scale. Use the arrow keys to read each day.`}
      >
        {half(up, 'up')}
        {half(down, 'down')}
      </div>
      <div className="pd-axis" aria-hidden>
        <span>{dayLabel(dates[0])}</span>
        <span>{dayLabel(dates[Math.floor(last / 2)])}</span>
        <span>{dayLabel(dates[last])}</span>
      </div>
      <p className="viz-key">Above and below the line have separate scales, so compare the rhythm, not the heights</p>
    </div>
  )
}
