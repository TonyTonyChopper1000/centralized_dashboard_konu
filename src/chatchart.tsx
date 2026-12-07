/* Charts in Chat. Claude writes a small JSON spec in a ```chart block (format in api/_chat-prompt.ts) and this
   draws it. The spec is checked before anything is drawn: a chart that doesn't add up is shown as a note, never
   guessed at. At most three series, in a fixed colour order picked to stay apart for colour-blind readers
   (checked with the dataviz palette validator, light and dark). A series' name always sits beside its colour. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { compactRupees, count, rupees } from './meta'
import type { ChartSpec } from './chatspec'

// axis ticks are round numbers, so they drop the decimals: ₹10 L, not ₹10.00 L
const trim = (s: string) => s.replace(/\.0+(?=\s)|(\.\d*?)0+(?=\s)/, '$1')
const fmt = (unit: ChartSpec['unit'], short = false) => (n: number) =>
  unit === 'rupees' ? (short ? trim(compactRupees(n)) : n >= 1e5 ? compactRupees(n) : rupees(n)) : unit === 'percent' ? `${Number(n.toFixed(1))}%` : short && n >= 1e5 ? `${Number((n / 1e5).toFixed(1))} L` : count(n)

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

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

const Swatch = ({ i, line }: { i: number; line?: boolean }) => <i className={`cc-sw ${line ? 'is-line' : ''}`} style={{ background: `var(--cc-${i + 1})` }} aria-hidden />

/* ---------- a ranking: one series, longest bar first as Claude sent it ---------- */

function Bars({ spec }: { spec: ChartSpec }) {
  const f = fmt(spec.unit)
  const vals = spec.series[0].values
  const peak = Math.max(...vals.map((v) => v ?? 0), 0) || 1
  return (
    <ul className="cc-bars" aria-hidden>
      {spec.x.map((label, i) => (
        <li key={i}>
          <span className="cc-bl">{label}</span>
          <span className="cc-bt">
            <span style={{ width: vals[i] ? `max(4px, ${(vals[i]! / peak) * 100}%)` : 0 }} />
          </span>
          <span className="cc-bv">{vals[i] === null ? '—' : f(vals[i]!)}</span>
        </li>
      ))}
    </ul>
  )
}

/* ---------- over time: columns (one or two series) or lines (up to three), on one axis ---------- */

const H = 168
const PAD = { top: 8, right: 8, bottom: 22, left: 0 }

function Plot({ spec, at, setAt }: { spec: ChartSpec; at: number; setAt: (i: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const short = fmt(spec.unit, true)
  const all = spec.series.flatMap((s) => s.values).filter((v): v is number => v !== null)
  const lo = Math.min(0, ...all)
  const top = niceMax(Math.max(...all, 0))
  const bottom = lo < 0 ? -niceMax(-lo) : 0
  const ticks = [bottom, bottom + (top - bottom) / 2, top]
  const left = Math.max(...ticks.map((t) => short(t).length)) * 6.6 + 8
  const iw = Math.max(0, w - left - PAD.right)
  const n = spec.x.length
  const allNamed = spec.type === 'column' && n <= 8
  const valueOn = allNamed && spec.series.length === 1
  const padTop = PAD.top + (valueOn ? 14 : 0)
  const ih = H - padTop - PAD.bottom
  const y = (v: number) => padTop + ih - ((v - bottom) / (top - bottom)) * ih
  const slot = iw / n
  const cx = (i: number) => left + (spec.type === 'line' ? (n === 1 ? iw / 2 : (i / (n - 1)) * iw) : slot * i + slot / 2)
  // a few columns: every one is named (wrapped onto two lines if need be) and carries its value
  const perLine = Math.max(4, Math.floor((slot - 4) / 6))
  const lines = (l: string): string[] => {
    if (!allNamed || l.length <= perLine) return [l]
    const words = l.split(' ')
    let a = ''
    let i = 0
    while (i < words.length && (a ? a.length + 1 : 0) + words[i].length <= perLine) a = a ? `${a} ${words[i++]}` : words[i++]
    if (!a) return [`${l.slice(0, perLine - 1)}…`]
    const b = words.slice(i).join(' ')
    const room = Math.floor(perLine * 1.3)
    return [a, b.length > room ? `${b.slice(0, room - 1)}…` : b]
  }
  const twoLines = allNamed && spec.x.some((l) => lines(l).length > 1)
  const Hh = H + (twoLines ? 13 : 0)
  const full = fmt(spec.unit, true)
  // otherwise: first, last and a few between, so they never collide at phone width
  const labelW = Math.max(...spec.x.map((l) => l.length)) * 6.4 + 14
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / labelW))))
  const showLabel = (i: number) => allNamed || i === 0 || i === n - 1 || (i % every === 0 && n - 1 - i >= every)

  const move = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const px = clientX - r.left - left
    const i = spec.type === 'line' ? Math.round((px / Math.max(1, iw)) * (n - 1)) : Math.floor(px / Math.max(1, slot))
    setAt(Math.min(n - 1, Math.max(0, i)))
  }

  return (
    <div ref={ref} className="cc-plot">
      {w > 0 && (
        <svg width={w} height={Hh} onPointerMove={(e) => move(e.clientX, e.currentTarget)} onPointerDown={(e) => move(e.clientX, e.currentTarget)} aria-hidden>
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? 'cc-base' : 'cc-grid'} x1={left} x2={w - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="cc-tick" x={left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {short(t)}
              </text>
            </g>
          ))}
          {spec.type === 'column' &&
            spec.series.map((s, si) => {
              const k = spec.series.length
              const bw = Math.max(2, Math.min(28, (slot - 6) / k - (k > 1 ? 1 : 0)))
              return s.values.map((v, i) => {
                if (v === null || v === 0) return null
                const x = cx(i) - (bw * k + (k - 1) * 2) / 2 + si * (bw + 2)
                const y0 = y(0)
                const y1 = y(v)
                const r = Math.min(4, bw / 2, y0 - y1)
                return (
                  <g key={`${si}-${i}`}>
                    <path className={`cc-col ${at === i ? 'is-on' : ''}`} fill={`var(--cc-${si + 1})`} d={`M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + bw - r}Q${x + bw},${y1} ${x + bw},${y1 + r}V${y0}Z`} />
                    {valueOn && (
                      <text className={`cc-val ${at === i ? 'is-on' : ''}`} x={cx(i)} y={(v >= 0 ? y1 : y0) - 5} textAnchor="middle">
                        {full(v)}
                      </text>
                    )}
                  </g>
                )
              })
            })}
          {spec.type === 'line' && (
            <>
              <line className="cc-cross" x1={cx(at)} x2={cx(at)} y1={PAD.top} y2={PAD.top + ih} />
              {spec.series.map((s, si) => {
                // a gap in the data is a gap in the line, never a guessed join
                const d = s.values.map((v, i) => (v === null ? '' : `${i === 0 || s.values[i - 1] === null ? 'M' : 'L'}${cx(i)},${y(v)}`)).join('')
                return <path key={si} className="cc-line" d={d} stroke={`var(--cc-${si + 1})`} />
              })}
              {spec.series.map((s, si) => (s.values[at] === null ? null : <circle key={si} className="cc-dot" cx={cx(at)} cy={y(s.values[at]!)} r={4.5} fill={`var(--cc-${si + 1})`} />))}
            </>
          )}
          {spec.x.map((l, i) =>
            showLabel(i) ? (
              <text key={i} className={`cc-tick ${at === i ? 'is-on' : ''}`} x={cx(i)} y={H - 6} textAnchor={spec.type === 'line' ? (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') : 'middle'}>
                {lines(l).map((t, k) => (
                  <tspan key={k} x={cx(i)} dy={k ? 13 : 0}>
                    {t}
                  </tspan>
                ))}
              </text>
            ) : null,
          )}
        </svg>
      )}
    </div>
  )
}

export function ChatChart({ spec }: { spec: ChartSpec }) {
  const last = spec.x.length - 1
  const [at, setAt] = useState(last)
  const f = fmt(spec.unit)
  const over = spec.type !== 'bar'
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      setAt(Math.min(last, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1))))
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      setAt(e.key === 'Home' ? 0 : last)
    }
  }
  return (
    <figure className={`cc is-${spec.type}`}>
      {spec.title && <figcaption className="cc-title">{spec.title}</figcaption>}
      {over && (
        // the readout names every series beside its colour, so no line or bar relies on colour alone
        <div className="cc-read" aria-hidden onPointerLeave={() => setAt(last)}>
          <span className="cc-at">{spec.x[at]}</span>
          {spec.series.map((s, i) => (
            <span key={i} className="cc-val">
              <Swatch i={i} line={spec.type === 'line'} />
              {spec.series.length > 1 && <span className="cc-name">{s.name}</span>}
              <strong>{s.values[at] === null ? '—' : f(s.values[at]!)}</strong>
            </span>
          ))}
        </div>
      )}
      {over ? (
        <div className="cc-hit" tabIndex={0} role="img" aria-label={`${spec.title || 'Chart'}. Use left and right arrows to read each point; the full numbers are in the table below.`} onKeyDown={key} onPointerLeave={() => setAt(last)}>
          <Plot spec={spec} at={at} setAt={setAt} />
        </div>
      ) : (
        <Bars spec={spec} />
      )}
      <table className="sr-only">
        <caption>{spec.title || 'Chart data'}</caption>
        <thead>
          <tr>
            <th scope="col">{over ? 'When' : 'Item'}</th>
            {spec.series.map((s, i) => (
              <th key={i} scope="col">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.x.map((l, r) => (
            <tr key={r}>
              <th scope="row">{l}</th>
              {spec.series.map((s, i) => (
                <td key={i}>{s.values[r] === null ? 'not recorded' : f(s.values[r]!)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/* While the answer is still streaming the block is unfinished: hold its place instead of drawing half a chart. */
export function ChartPending() {
  return (
    <p className="cc-wait" role="status">
      <span aria-hidden className="cc-wait-bars">
        <i />
        <i />
        <i />
      </span>
      Drawing the chart…
    </p>
  )
}
