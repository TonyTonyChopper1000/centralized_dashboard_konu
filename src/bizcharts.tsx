import { useEffect, useState } from 'react'
import { Breakdown } from './breakdown'
import { StatusIcon } from './ui'
import { Check, ExternalLink, FileSpreadsheet } from 'lucide-react'
import type { Count, SourceRef, Stage } from '../api/excel'
import { ago, compactRupees, count, rupees, shortDate } from './meta'
import { Nil } from './bits'

/* Pipeline stages are ordered, so they use one blue ramp light → dark (dataviz ordinal ramp, step 250 → 650).
   Lost is a warm grey; "Not mentioned" is a pale outline so gaps in the sheet stay visible. */
export const STAGE_COLOR: Record<Stage, string> = {
  New: 'var(--ramp-1)',
  'In discussion': 'var(--ramp-2)',
  'Site visit': 'var(--ramp-3)',
  Negotiation: 'var(--ramp-4)',
  'On hold': '#cbb27a',
  Closed: 'var(--ramp-5)',
  Lost: '#8f897e',
  'Not mentioned': 'var(--hatch)',
  Other: '#d6d1c7',
}
export const STAGE_ORDER: Stage[] = ['New', 'In discussion', 'Site visit', 'Negotiation', 'On hold', 'Closed', 'Lost', 'Not mentioned', 'Other']

/* ---------- pipeline by stage: bars with share, hover shows the sheet's own labels ---------- */

export function StageBars({ stages, raw, total }: { stages: { stage: Stage; count: number }[]; raw: Count[]; total: number }) {
  const [open, setOpen] = useState<Stage | null>(null)
  const peak = Math.max(1, ...stages.map((s) => s.count))
  const ordered = STAGE_ORDER.map((st) => stages.find((s) => s.stage === st)).filter((x): x is { stage: Stage; count: number } => !!x)
  return (
    <ul className="sbars">
      {ordered.map((s) => {
        const labels = raw.filter((r) => r.stage === s.stage)
        return (
          <li
            key={s.stage}
            className={`sbar-row ${open === s.stage ? 'is-open' : ''}`}
            onMouseEnter={() => setOpen(s.stage)}
            onMouseLeave={() => setOpen(null)}
          >
            <button className="sbar-btn" onClick={() => setOpen(open === s.stage ? null : s.stage)} aria-expanded={open === s.stage}>
              <span className="sbar-label">{s.stage}</span>
              <span className="sbar-track" aria-hidden>
                <span
                  className={`sbar-fill ${s.stage === 'Not mentioned' ? 'is-empty' : ''}`}
                  style={{ width: `${(s.count / peak) * 100}%`, background: STAGE_COLOR[s.stage] }}
                />
              </span>
              <span className="sbar-val">
                {s.count}
                <span className="muted"> · {total ? Math.round((s.count / total) * 100) : 0}%</span>
              </span>
            </button>
            {open === s.stage && labels.length > 0 && (
              <p className="sbar-detail muted">
                In the sheet: {labels.map((l) => `“${l.label}” ${l.count}`).join(' · ')}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- owner scoreboard: one stacked bar per person, by stage ---------- */

export function OwnerStack({ owners }: { owners: { owner: string; total: number; stages: Partial<Record<Stage, number>> }[] }) {
  const [hover, setHover] = useState<string | null>(null)
  useEffect(() => {
    if (!hover) return
    const off = () => setHover(null)
    window.addEventListener('scroll', off, { passive: true })
    return () => window.removeEventListener('scroll', off)
  }, [hover])
  const peak = Math.max(1, ...owners.map((o) => o.total))
  const used = STAGE_ORDER.filter((st) => owners.some((o) => o.stages[st]))
  return (
    <div className="ostack">
      <ul>
        {owners.map((o) => (
          <li
            key={o.owner}
            className={`orow ${hover === o.owner ? 'is-on' : ''}`}
            tabIndex={0}
            aria-label={`${o.owner}: ${o.total} leads. ${used.filter((st) => o.stages[st]).map((st) => `${st} ${o.stages[st]}`).join(', ')}`}
            onMouseEnter={() => setHover(o.owner)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(o.owner)}
            onBlur={() => setHover(null)}
          >
            <span className="oname">{o.owner}</span>
            <span className="obar" style={{ width: `${(o.total / peak) * 100}%` }} aria-hidden>
              {used.map((st) =>
                o.stages[st] ? <span key={st} className="oseg" style={{ flexGrow: o.stages[st], background: STAGE_COLOR[st] }} title={`${st}: ${o.stages[st]}`} /> : null,
              )}
            </span>
            <span className="ototal">{o.total}</span>
            {hover === o.owner && (
              <span className="otip" aria-hidden>
                {used.filter((st) => o.stages[st]).map((st) => (
                  <span key={st}>
                    <i style={{ background: STAGE_COLOR[st] }} /> {st} {o.stages[st]}
                  </span>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="slegend">
        {used.map((st) => (
          <span key={st}>
            <i style={{ background: STAGE_COLOR[st] }} className={st === 'Not mentioned' ? 'is-empty' : ''} /> {st}
          </span>
        ))}
      </p>
    </div>
  )
}

/* ---------- follow-ups: status tiles + the next 14 days ---------- */

export function FollowUps({
  f,
  calendar,
}: {
  f: { overdue: number; today: number; next7: number; later: number; none: number }
  calendar: { date: string; count: number }[]
}) {
  const peak = Math.max(1, ...calendar.map((c) => c.count))
  const tiles = [
    { k: 'overdue', label: 'Overdue', n: f.overdue, tone: f.overdue ? 'bad' : 'plain' },
    { k: 'today', label: 'Due today', n: f.today, tone: 'plain' },
    { k: 'next7', label: 'Next 7 days', n: f.next7, tone: 'plain' },
    { k: 'later', label: 'Later', n: f.later, tone: 'plain' },
    { k: 'none', label: 'Date not mentioned', n: f.none, tone: f.none ? 'warn' : 'plain' },
  ]
  return (
    <div className="fups">
      <div className="fup-tiles">
        {tiles.map((t) => (
          <div key={t.k} className={`fup-tile is-${t.tone}`}>
            <span className="fup-n">
              {(t.tone === 'bad' || t.tone === 'warn') && <StatusIcon level={t.tone} size={16} />}
              {t.n}
            </span>
            <span className="fup-l">{t.label}</span>
          </div>
        ))}
      </div>
      <div className="fcal" role="img" aria-label={`Follow-ups in the next 14 days: ${calendar.filter((c) => c.count).map((c) => `${shortDate(c.date)} ${c.count}`).join(', ') || 'none'}`}>
        {calendar.map((c, i) => {
          const d = new Date(`${c.date}T12:00:00+05:30`)
          const dow = new Intl.DateTimeFormat('en-IN', { weekday: 'narrow', timeZone: 'Asia/Kolkata' }).format(d)
          return (
            <div key={c.date} className={`fday ${i === 0 ? 'is-today' : ''}`} title={`${shortDate(c.date)}: ${c.count} follow-up${c.count === 1 ? '' : 's'}`}>
              <span className="fday-bar">
                <span style={{ height: c.count ? `${20 + (c.count / peak) * 80}%` : '0%' }} />
              </span>
              <span className="fday-n">{c.count || ''}</span>
              <span className="fday-d">{dow}</span>
              <span className="fday-date">{d.getDate()}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- ad leads followed up, per project ---------- */

export function AdFollowUp({ projects }: { projects: { project: string; leads: number; followedUp: number }[] }) {
  return (
    <ul className="adfu">
      {projects.map((p) => {
        const pct = p.leads ? p.followedUp / p.leads : 0
        return (
          <li key={p.project} className="adfu-row">
            <span className="adfu-name">{p.project}</span>
            <span className="adfu-track" role="img" aria-label={`${p.project}: ${p.followedUp} of ${p.leads} followed up`}>
              <span className="adfu-fill" style={{ width: `${pct * 100}%` }} />
            </span>
            <span className="adfu-val">
              <strong>{Math.round(pct * 100)}%</strong>
              <span className="muted">
                {' '}
                {p.followedUp}/{p.leads}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- simple single-hue bars (months, requirements) ---------- */

/** latest: the last bar is the current period and stands out; off for categories or future months */
export function MiniBars({ items, format = count, latest = true }: { items: { label: string; value: number }[]; format?: (n: number) => string; latest?: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  const peak = Math.max(1, ...items.map((i) => i.value))
  return (
    <div className={`mbars ${latest ? '' : 'is-flat'}`} onMouseLeave={() => setHover(null)}>
      {items.map((it, i) => (
        <div key={it.label} className={`mbar ${hover === i ? 'is-on' : ''}`} onMouseEnter={() => setHover(i)}>
          <span className="mbar-v">{format(it.value)}</span>
          <span className="mbar-col">
            <span style={{ height: `${Math.max(4, (it.value / peak) * 100)}%` }} />
          </span>
          <span className="mbar-l">{it.label}</span>
        </div>
      ))}
    </div>
  )
}

/* ---------- one bar per day (30 days): a label once a week, the value on hover ---------- */

const dayLabel = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

export function DailyBars({ days, noun, format = count }: { days: { date: string; value: number }[]; noun: string; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null)
  const peak = Math.max(1, ...days.map((d) => d.value))
  const total = days.reduce((s, d) => s + d.value, 0)
  const on = hover === null ? null : days[hover]
  return (
    <figure className="dbars" aria-label={`${format(total)} ${noun} over ${days.length} days, ${dayLabel(days[0].date)} to ${dayLabel(days[days.length - 1].date)}`}>
      <p className="dbars-read" aria-hidden>
        {on ? (
          <>
            <strong>{format(on.value)}</strong> {noun} on {dayLabel(on.date)}
          </>
        ) : (
          <>
            Peak <strong>{format(peak === 1 && total === 0 ? 0 : peak)}</strong> in a day · point at a day
          </>
        )}
      </p>
      <div className="dbars-plot" onMouseLeave={() => setHover(null)} aria-hidden>
        {days.map((d, i) => (
          <span key={d.date} className={`dbar ${hover === i ? 'is-on' : ''} ${d.value === 0 ? 'is-zero' : ''}`} onMouseEnter={() => setHover(i)}>
            <span style={{ height: `${d.value ? Math.max(4, (d.value / peak) * 100) : 0}%` }} />
          </span>
        ))}
      </div>
      <div className="dbars-axis" aria-hidden>
        {days.map((d, i) => (
          <span key={d.date}>{(days.length - 1 - i) % 7 === 0 ? dayLabel(d.date) : ''}</span>
        ))}
      </div>
    </figure>
  )
}

export function RankBars({ items }: { items: { label: string; count: number }[] }) {
  const peak = Math.max(1, ...items.map((i) => i.count))
  return (
    <ul className="rbars">
      {items.map((it) => (
        <li key={it.label}>
          <span className="rb-l">{it.label}</span>
          <span className="rb-t" aria-hidden>
            <span style={{ width: `${(it.count / peak) * 100}%` }} />
          </span>
          <span className="rb-v">{count(it.count)}</span>
        </li>
      ))}
    </ul>
  )
}

/* ---------- site visits: one split bar ---------- */

export function SiteVisitSplit({ done, pending, rejected }: { done: number; pending: number; rejected: number }) {
  return (
    <Breakdown
      label="Site visits"
      items={[
        { label: 'Done', count: done, color: STAGE_COLOR['Site visit'] },
        { label: 'Yet to complete', count: pending, color: STAGE_COLOR['In discussion'] },
        { label: 'Rejected', count: rejected, color: STAGE_COLOR.Lost },
      ]}
    />
  )
}

/* ---------- Finance: each closed deal's path to cash ---------- */

type Deal = {
  label: string
  dealValue: number | null
  commission: number | null
  token: number | null
  invoiced: boolean
  paid: boolean
  expectedBy: string | null
  payment: string
}

function StepMark({ done, label }: { done: boolean; label: string }) {
  return done ? (
    <span className="dstep is-done" title={`${label}: done`}>
      <Check size={13} strokeWidth={3} aria-hidden />
      <span className="sr-only">done</span>
    </span>
  ) : (
    <span className="dstep" title={`${label}: not yet`}>
      <span aria-hidden>–</span>
      <span className="sr-only">not yet</span>
    </span>
  )
}

// one row per closed deal: value, commission, and the three steps to cash as ticks
export function DealLadder({ items, today }: { items: Deal[]; today: string }) {
  return (
    <div className="table-wrap">
      <table className="table dtable">
        <thead>
          <tr>
            <th scope="col">Deal</th>
            <th scope="col" className="num">
              Value
            </th>
            <th scope="col" className="num">
              Commission
            </th>
            <th scope="col" className="ctr">
              Token
            </th>
            <th scope="col" className="ctr">
              Invoice
            </th>
            <th scope="col" className="ctr">
              Paid
            </th>
            <th scope="col">Payment</th>
          </tr>
        </thead>
        <tbody>
          {items.map((d) => {
            const late = !d.paid && d.expectedBy && d.expectedBy < today
            return (
              <tr key={d.label} className={d.paid ? 'is-paid' : late ? 'is-late' : undefined}>
                <th scope="row" className="dname" title={d.label}>
                  {d.label}
                </th>
                <td className="num dvalue" data-l="Value">{d.dealValue !== null ? compactRupees(d.dealValue) : <Nil />}</td>
                <td className="num" data-l="Commission">{d.commission !== null ? compactRupees(d.commission) : <Nil />}</td>
                <td className="ctr" data-l="Token">
                  <StepMark done={(d.token ?? 0) > 0} label="Token" />
                </td>
                <td className="ctr" data-l="Invoice">
                  <StepMark done={d.invoiced} label="Invoice" />
                </td>
                <td className="ctr" data-l="Paid">
                  <StepMark done={d.paid} label="Paid" />
                </td>
                <td className={`dpay ${late ? 'is-bad' : ''}`}>
                  {late && <StatusIcon level="bad" size={14} />}
                  <span>
                    {d.paid ? 'Received' : d.expectedBy ? `${late ? 'Overdue · expected' : 'Expected by'} ${shortDate(d.expectedBy)}` : d.payment || 'Date not mentioned'}
                    {d.token ? <span className="muted"> · token {rupees(d.token)}</span> : null}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Finance: planned ad budget vs actual Meta spend (bullet chart) ---------- */

export function BudgetBullets({ rows }: { rows: { project: string; plan: number; actual: number | null }[] }) {
  const peak = Math.max(1, ...rows.map((r) => Math.max(r.plan, r.actual ?? 0)))
  return (
    <ul className="bullets">
      {rows.map((r) => {
        const used = r.actual !== null && r.plan ? r.actual / r.plan : null
        return (
          <li key={r.project} className="bullet">
            <span className="bl-name">{r.project}</span>
            <span className="bl-track" role="img" aria-label={`${r.project}: planned ${rupees(r.plan)}, spent ${r.actual !== null ? rupees(r.actual) : 'unknown'}`}>
              <span className="bl-plan" style={{ width: `${(r.plan / peak) * 100}%` }} />
              {r.actual !== null && <span className={`bl-actual ${used !== null && used > 1 ? 'is-over' : ''}`} style={{ width: `${(r.actual / peak) * 100}%` }} />}
            </span>
            <span className="bl-val">
              <strong>{r.actual !== null ? compactRupees(r.actual) : '—'}</strong>
              <span className="muted"> of {compactRupees(r.plan)}</span>
              {used !== null && <span className={`bl-pct ${used > 1 ? 'is-bad' : ''}`}>{Math.round(used * 100)}%</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- where the numbers come from ---------- */

export function Sources({ sources, keys }: { sources: SourceRef[]; keys: string[] }) {
  const list = sources.filter((s) => keys.includes(s.key))
  return (
    <ul className="srcs">
      {list.map((s) => (
        <li key={s.key} className="src">
          <FileSpreadsheet size={18} strokeWidth={1.75} className="ficon" aria-hidden />
          <span className="ftext">
            <span className="fname">
              <span className="fname-text">{s.name}</span>
            </span>
            <span className="muted fmeta">
              {s.owner} · {s.lastModified ? `updated ${ago(s.lastModified)}` : 'date unknown'} · tabs: {s.tabs.filter(Boolean).join(', ')}
            </span>
          </span>
          <a className="fopen" href={s.url} target="_blank" rel="noreferrer noopener" aria-label={`Open ${s.name} in SharePoint (new tab)`}>
            Open <ExternalLink size={14} aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  )
}
