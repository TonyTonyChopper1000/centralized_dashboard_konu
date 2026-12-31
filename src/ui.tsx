/* The shared building blocks every page uses: status pill, freshness pill, page header,
   KPI card and the alert list. Display only: they never compute a business number. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, CircleCheck, CircleDashed, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { Alert, Status, TeamId } from './data'
import { ago } from './meta'
import { STATUS_WORD, href, teamById, teamLabel } from './shared'

/* ---------- status: icon + word + colour, never colour alone ---------- */

const STATUS_ICON: Record<Status, LucideIcon> = { bad: OctagonAlert, warn: TriangleAlert, ok: CircleCheck, soon: CircleDashed }

export function StatusIcon({ level, size = 16 }: { level: Status; size?: number }) {
  const Icon = STATUS_ICON[level]
  return <Icon className={`st-icon is-${level}`} size={size} strokeWidth={2} aria-hidden />
}

export function StatusPill({ status, label }: { status: Status; label?: string }) {
  return (
    <span className={`st-pill is-${status}`}>
      <StatusIcon level={status} size={14} />
      {label ?? STATUS_WORD[status]}
    </span>
  )
}

/* ---------- freshness: neutral grey, a blue dot only when live ---------- */

export function LivePill({ checkedAt, error, loading, extra, part }: { part?: boolean; checkedAt: number | null; error?: string | null; loading?: boolean; extra?: string }) {
  if (error && !checkedAt) return <span className="fresh">{part ? 'Part of this could not load' : 'Could not load'}</span>
  if (!checkedAt) return <span className="fresh">{loading ? 'Checking…' : 'Waiting for data'}</span>
  return (
    <span className="fresh is-live" title={new Date(checkedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}>
      <span className="fresh-dot" aria-hidden />
      Live · checked {ago(checkedAt)}
      {error ? ' · last check failed' : ''}
      {extra ? ` · ${extra}` : ''}
    </span>
  )
}

/* after a failed read: how old the numbers on screen are, or that none are shown */
export function LastRead({ at, every }: { at: number | null; every: number }) {
  return at ? <>These numbers were read {ago(at)}; they are removed once they are 30 minutes old.</> : <>Trying again every {every} minutes. No old numbers are shown.</>
}

export function SnapshotPill({ date }: { date: string }) {
  return <span className="fresh">Snapshot · {date}</span>
}

/* ---------- page header: identical on every page ---------- */

export function PageHeader({
  icon: Icon,
  title,
  group,
  status,
  reason,
  fresh,
  actions,
}: {
  icon: LucideIcon
  title: string
  group?: string
  status?: Status
  reason?: ReactNode
  fresh?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="ph">
      <div className="ph-main">
        <span className="ph-icon" aria-hidden>
          <Icon size={22} strokeWidth={1.75} />
        </span>
        <div className="ph-text">
          <h1 className="ph-title">
            {title}
            {group && <span className="ph-group"> ({group})</span>}
          </h1>
          {(status || reason) && (
            <p className="ph-status">
              {status && <StatusPill status={status} />}
              {reason && <span className="ph-reason">{reason}</span>}
            </p>
          )}
        </div>
      </div>
      {(fresh || actions) && (
        <div className="ph-side">
          {fresh}
          {actions && <div className="ph-actions">{actions}</div>}
        </div>
      )}
    </header>
  )
}

/* ---------- KPI cards ---------- */

export function KpiGrid({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <section className={`kgrid ${className ?? ''}`} aria-label={label}>
      {children}
    </section>
  )
}

export type KpiProps = {
  label: string
  value: string
  source?: string
  note?: string // the comparison or context, written as before
  dir?: 'up' | 'down' // which way the value moved against the comparison
  tone?: 'bad' | 'warn' // only when the note marks a real problem
  href?: string
  changed?: boolean
  valueTitle?: string
  chart?: ReactNode // a small shape beside the number, decoration for a series shown in full elsewhere
}

export function KpiCard({ label, value, source, note, dir, tone, href: to, changed, valueTitle, chart }: KpiProps) {
  const Arrow = dir === 'up' ? ArrowUp : dir === 'down' ? ArrowDown : null
  const body = (
    <>
      <span className="k-label">
        <span className="k-label-text" title={label}>
          {label}
        </span>
        {source && <span className="src-chip">{source}</span>}
      </span>
      <span className="k-value" title={valueTitle ?? (value === '—' ? 'Not recorded' : undefined)}>
        {value}
      </span>
      {note && (
        <span className={`k-note ${tone ? `is-${tone}` : ''}`}>
          {tone && <StatusIcon level={tone} size={14} />}
          {Arrow && <Arrow size={14} strokeWidth={2.25} aria-hidden className="k-arrow" />}
          {dir && <span className="sr-only">{dir === 'up' ? 'Up.' : 'Down.'} </span>}
          <span>{note}</span>
        </span>
      )}
      {chart}
    </>
  )
  const cls = `kcard ${changed ? 'is-changed' : ''}`
  return to ? (
    <a className={`${cls} is-link`} href={to}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/* ---------- alerts: Act now first, then Watch; 5 rows, then "Show all N" ---------- */

const fullDate = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso))
    : undefined

// static alerts carry "Source, date" in `ago`; live ones carry source and since
function metaOf(a: Alert) {
  if (a.source) return { source: a.source, age: a.ago }
  const i = a.ago.lastIndexOf(', ')
  return i > 0 ? { source: a.ago.slice(0, i), age: a.ago.slice(i + 2) } : { source: '', age: a.ago }
}

export function AlertList({
  alerts,
  showTeam = false,
  link = false,
  checked,
  title = 'Needs attention',
  headingId,
}: {
  alerts: Alert[]
  showTeam?: boolean
  link?: boolean
  checked?: string
  title?: string
  headingId: string
}) {
  const sorted = [...alerts.filter((a) => a.level === 'bad'), ...alerts.filter((a) => a.level === 'warn')]
  const groups = (['bad', 'warn'] as const)
    .map((lv) => ({ lv, rows: sorted.filter((a) => a.level === lv) }))
    .filter((g) => g.rows.length)

  if (sorted.length === 0)
    return (
      <section className="alist is-empty" aria-labelledby={headingId}>
        <h2 id={headingId} className="card-title">
          {title}
        </h2>
        <p className="alist-empty">Nothing needs attention{checked ? ` · checked ${checked}` : ''}</p>
      </section>
    )

  return (
    <section className="alist" aria-labelledby={headingId}>
      <div className="card-head">
        <h2 id={headingId} className="card-title">
          {title}
        </h2>
        <span className="count" aria-label={`${sorted.length} open`}>
          {sorted.length}
        </span>
      </div>
      <Scroller label={`${title}: all ${sorted.length}`} className="alist-scroll">
        {groups.map((g) => (
          <div key={g.lv} className="alist-group">
          <h3 className={`alist-gh is-${g.lv}`}>
            {STATUS_WORD[g.lv]} <span className="alist-gn">{g.rows.length}</span>
          </h3>
          <ul className="alist-rows">
            {g.rows.map((a) => {
              const m = metaOf(a)
              const meta = [showTeam ? teamLabel(teamById(a.team as TeamId)) : '', m.source, m.age].filter(Boolean).join(' · ')
              const inner = (
                <>
                  <StatusIcon level={a.level} />
                  <span className="arow-text">
                    <span className="arow-title">{a.text}</span>
                    <span className="arow-meta" title={fullDate(a.since) ?? m.age}>
                      {meta}
                    </span>
                  </span>
                </>
              )
              return (
                <li key={a.id}>
                  {link ? (
                    <a className="arow is-link" href={href.team(a.team)}>
                      {inner}
                    </a>
                  ) : (
                    <div className="arow">{inner}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        ))}
      </Scroller>
    </section>
  )
}

/* ---------- a box that scrolls inside itself, so a long list keeps its card a sensible size ----------
   It becomes a focusable, labelled region only when its content is taller than the box (so keyboard users
   can scroll it), and fades its bottom edge while more is below. */

export function Scroller({ label, max, className = '', children }: { label: string; max?: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const cap = useRef(0)
  const [st, setSt] = useState({ over: false, end: true, lift: false })
  const read = () => {
    const el = ref.current
    if (!el) return
    if (!el.style.maxHeight) {
      const m = getComputedStyle(el).maxHeight
      cap.current = m === 'none' ? 0 : parseFloat(m)
    }
    // a box that would hide only a line or two simply grows instead: scrolling for a few pixels feels broken
    const lift = cap.current > 0 && el.scrollHeight <= cap.current + 64
    const over = !lift && el.scrollHeight > el.clientHeight + 1
    const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
    setSt((s) => (s.over === over && s.end === end && s.lift === lift ? s : { over, end, lift }))
  }
  useLayoutEffect(read) // after every render: the content may have grown or shrunk
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('scroll', read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', read)
      ro.disconnect()
    }
  }, [])
  return (
    <div
      ref={ref}
      className={`scrolly ${className}`}
      data-over={st.over || undefined}
      data-end={st.end || undefined}
      tabIndex={st.over ? 0 : undefined}
      role={st.over ? 'region' : undefined}
      aria-label={st.over ? label : undefined}
      style={{ ...(max ? { '--scroll-max': max } : {}), ...(st.lift ? { maxHeight: 'none' } : {}) } as CSSProperties}
    >
      {children}
    </div>
  )
}

/* ---------- long names: shortened in the middle so the end stays visible ---------- */

export function MidTrunc({ text, keep = 14 }: { text: string; keep?: number }) {
  if (text.length <= keep * 2 + 6) return <span className="mid">{text}</span>
  return (
    <span className="mid is-cut" title={text}>
      <span className="mid-a">{text.slice(0, -keep)}</span>
      <span className="mid-b">{text.slice(-keep)}</span>
    </span>
  )
}

/* ---------- source chip used in KPI labels ---------- */

export function Section({
  title,
  id,
  children,
  actions,
  sub,
  className,
}: {
  title: string
  id: string
  children: ReactNode
  actions?: ReactNode
  sub?: ReactNode
  className?: string
}) {
  return (
    <section className={`sect ${className ?? ''}`} aria-labelledby={id}>
      <div className="sect-head">
        <div>
          <h2 id={id} className="sect-title">
            {title}
          </h2>
          {sub && <p className="sect-sub">{sub}</p>}
        </div>
        {actions && <div className="sect-actions">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/* ---------- simple first, everything on request ---------- */

// one plain sentence a founder can read in five seconds; the numbers in it come from the page's own data
export function InShort({ children }: { children: ReactNode }) {
  return (
    <p className="inshort">
      <span className="sr-only">In short: </span>
      {children}
    </p>
  )
}

// the full detail, one press away; nothing is removed, only folded
export function Details({ label = 'Show details', openLabel = 'Hide details', children }: { label?: string; openLabel?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={`details ${open ? 'is-open' : ''}`}>
      <button type="button" className="details-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {open ? openLabel : label}
        <ChevronDown size={16} className="details-chev" aria-hidden />
      </button>
      <div id={id} className="details-body" hidden={!open}>
        {children}
      </div>
    </div>
  )
}

// a page part that answers one founder question: a heading, its plain answer, then the cards
// with `fold`, a phone shows only the heading and its answer until asked: a long page becomes a short list of answers
const onPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
export function Group({ id, title, summary, fold, children }: { id: string; title: string; summary: ReactNode; fold?: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => !fold || !onPhone())
  const bodyId = `${id}-body`
  return (
    <section className="qgroup" aria-labelledby={id}>
      <header className="qgroup-head">
        <div>
          <h2 id={id} className="qgroup-title">
            {title}
          </h2>
          <p className="qgroup-sum">{summary}</p>
          {fold && (
            <button type="button" className={`details-btn qgroup-fold ${open ? 'is-open' : ''}`} aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
              {open ? 'Hide the detail' : fold}
              <ChevronDown size={16} className="details-chev" aria-hidden />
            </button>
          )}
        </div>
      </header>
      <div id={bodyId} className="qgroup-body" hidden={!open}>
        {children}
      </div>
    </section>
  )
}

/* ---------- a long page's parts, one press away; it stays under the top bar and marks where you are ---------- */

export function JumpNav({ label, items }: { label: string; items: { id: string; label: string }[] }) {
  const [here, setHere] = useState(items[0]?.id)
  const bar = useRef<HTMLElement>(null)
  const ids = items.map((i) => i.id).join(' ')
  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const line = (bar.current?.getBoundingClientRect().bottom ?? 0) + 48
      const all = ids.split(' ')
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const past = all.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line)
      setHere(atEnd && past.length ? all[all.length - 1] : (past.pop() ?? all[0]))
    }
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    window.addEventListener('scroll', on, { passive: true })
    return () => {
      window.removeEventListener('scroll', on)
      cancelAnimationFrame(raf)
    }
  }, [ids])
  const jump = (id: string) => {
    const h = document.getElementById(id)
    if (!h) return
    h.tabIndex = -1
    h.focus({ preventScroll: true })
    ;(h.closest('.qgroup') ?? h).scrollIntoView({ block: 'start' })
  }
  return (
    <nav className="jump" aria-label={label} ref={bar}>
      {items.map((i) => (
        <button key={i.id} type="button" className="jump-btn" aria-current={here === i.id ? 'true' : undefined} onClick={() => jump(i.id)}>
          {i.label}
        </button>
      ))}
    </nav>
  )
}

// shown on the agent pages until the source data has been rechecked
export function UnverifiedNote({ asOf }: { asOf: string }) {
  return (
    <p className="notice is-warn unverified" role="note">
      <StatusIcon level="warn" size={16} />
      <span>
        <strong>Not verified yet.</strong> These numbers and locations come from the agent data shared by Rohith (read {asOf}). It is being rechecked, so treat them as a draft for now.
      </span>
    </p>
  )
}
