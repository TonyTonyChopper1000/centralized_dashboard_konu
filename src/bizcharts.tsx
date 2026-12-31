import { useState, type CSSProperties } from 'react'
import { Breakdown } from './breakdown'
import { StatusIcon } from './ui'
import { Check, ExternalLink, FileSpreadsheet } from 'lucide-react'
import type { Count, SourceRef, Stage } from '../api/excel'
import { ago, compactRupees, count, rupees, shortDate } from './meta'
import { Nil } from './bits'
import { Blocks, Dots, HeatDays, Ticks } from './viz'

/* Pipeline stages are ordered, so they use one blue ramp light → dark (dataviz ordinal ramp, step 250 → 650).
   Lost is a warm grey; "Not mentioned" is a pale outline so gaps in the sheet stay visible. */
export const STAGE_COLOR: Record<Stage, string> = {
  New: 'var(--ramp-1)',
  'In discussion': 'var(--ramp-2)',
  'Site visit': 'var(--ramp-3)',
  Negotiation: 'var(--ramp-4)',
  'On hold': 'var(--cat-6)',
  Closed: 'var(--ramp-5)',
  Lost: 'var(--cat-5)',
  'Not mentioned': 'var(--hatch)',
  Other: 'var(--cat-unknown)',
}
export const STAGE_ORDER: Stage[] = ['New', 'In discussion', 'Site visit', 'Negotiation', 'On hold', 'Closed', 'Lost', 'Not mentioned', 'Other']

/* ---------- pipeline by stage: bars with share, hover shows the sheet's own labels ---------- */

export function StageBars({ stages, raw, total }: { stages: { stage: Stage; count: number }[]; raw: Count[]; total: number }) {
  const [open, setOpen] = useState<Stage | null>(null)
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
              <Ticks share={total ? s.count / total : 0} of={1} color={s.stage === 'Not mentioned' ? 'var(--cat-unknown)' : STAGE_COLOR[s.stage]} />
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

/* ---------- who holds what: people down, stages across, darker where there are more leads ---------- */

export function OwnerStack({ owners }: { owners: { owner: string; total: number; stages: Partial<Record<Stage, number>> }[] }) {
  const used = STAGE_ORDER.filter((st) => owners.some((o) => o.stages[st]))
  const peak = Math.max(1, ...owners.flatMap((o) => used.map((st) => o.stages[st] ?? 0)))
  const level = (n: number) => (n ? Math.min(5, Math.ceil((n / peak) * 5)) : 0)
  if (!owners.length) return <p className="viz-empty">No owner is named in the sheet yet.</p>
  return (
    <div className="mx-wrap" role="region" aria-label="Leads by owner and stage" tabIndex={0}>
      <table className="mx" style={{ '--n': used.length } as CSSProperties}>
        <thead>
          <tr>
            <th scope="col">Owner</th>
            {used.map((st) => (
              <th key={st} scope="col">
                {st}
              </th>
            ))}
            <th scope="col">All</th>
          </tr>
        </thead>
        <tbody>
          {owners.map((o) => (
            <tr key={o.owner}>
              <th scope="row">{o.owner}</th>
              {used.map((st) => {
                const n = o.stages[st] ?? 0
                return (
                  <td key={st} title={`${o.owner}, ${st}: ${n}`}>
                    <span className={`mx-c l${level(n)}`}>{n || <span className="sr-only">0</span>}</span>
                  </td>
                )
              })}
              <td className="mx-all">{o.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
  // one dot is one follow-up, unless a day has more than ten
  const per = Math.max(1, Math.ceil(Math.max(0, ...calendar.map((c) => c.count)) / 10))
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
              <span className="fday-dots">
                {Array.from({ length: Math.ceil(c.count / per) }, (_, k) => (
                  <i key={k} />
                ))}
              </span>
              <span className="fday-n">{c.count || ''}</span>
              <span className="fday-d">{dow}</span>
              <span className="fday-date">{d.getDate()}</span>
            </div>
          )
        })}
      </div>
      <p className="viz-key">Next 14 days · one dot is {per === 1 ? 'one follow-up' : `up to ${per} follow-ups`}</p>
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
            <Ticks share={pct} of={1} label={`${p.project}: ${p.followedUp} of ${p.leads} followed up`} />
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

/* ---------- amounts by month or by size, and counts by day ---------- */

/** latest: the last column is the current period, still running; off for categories or future months */
export function MiniBars({ items, format = count, latest = true, label = 'Amounts', noun }: { items: { label: string; value: number }[]; format?: (n: number) => string; latest?: boolean; label?: string; noun?: string }) {
  return <Blocks items={items} format={format} running={latest} label={label} noun={noun} />
}

export const DailyBars = HeatDays

export function RankBars({ items }: { items: { label: string; count: number }[] }) {
  const peak = Math.max(1, ...items.map((i) => i.count))
  return (
    <ul className="rbars">
      {items.map((it) => (
        <li key={it.label}>
          <span className="rb-l">{it.label}</span>
          {peak <= 12 ? <Dots n={it.count} color={it.count === peak ? 'var(--ramp-4)' : 'var(--ramp-2)'} /> : <Ticks share={it.count / peak} color={it.count === peak ? 'var(--ramp-4)' : 'var(--ramp-2)'} />}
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
            <Ticks share={(r.actual ?? 0) / peak} of={r.plan / peak} mark={r.plan / peak} over label={`${r.project}: planned ${rupees(r.plan)}, spent ${r.actual !== null ? rupees(r.actual) : 'unknown'}`} />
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
