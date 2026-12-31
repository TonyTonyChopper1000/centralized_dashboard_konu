/* Today: how the company stands, what needs a decision, how it is moving, and a way into every team.
   Display only: every number comes from the same stores as the team pages. */
import { useState, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, MessageCircle } from 'lucide-react'
import { askAssistant } from './assistant'
import { SUGGEST } from './suggest'
import { useBusiness } from './business'
import { oldestRead } from './live'
import type { Status, TeamId } from './data'
import { millions } from './DataPage'
import { INV } from './datainv'
import Hub from './Hub'
import { useGoogle } from './google'
import { ago, leadCost, rupees, useMeta, type MetaOk } from './meta'
import { SECTION_NAME, SECTION_NOTE, useParts, type Part } from './parts'
import { STATUS_WORD, formatInr, href, inr, useLiveTeams } from './shared'
import type { Stage } from '../api/excel'
import { MiniLine } from './viz'
import { TrendCard } from './trend'
import { AlertList, KpiCard, LivePill, SnapshotPill, StatusIcon, StatusPill } from './ui'
import { useZoho } from './zoho'

/* ---------- the brief: where things stand, in one or two sentences built from the counts ---------- */

const teams = (n: number) => `${n} team${n === 1 ? '' : 's'}`

function Brief() {
  const { teams: all, alerts } = useLiveTeams()
  const zoho = useZoho()
  const biz = useBusiness()
  const meta = useMeta()
  const google = useGoogle()
  const now = new Date()
  const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now))
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const date = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(now)

  const n = (st: Status) => all.filter((t) => t.status === st).length
  const reading = [zoho, biz, meta].some((s) => !s.data && !s.error)
  const act = all.filter((t) => t.status === 'bad').map((t) => t.name)
  const urgent = alerts.filter((a) => a.level === 'bad').length
  const missing = [
    { name: 'Zoho CRM', s: zoho },
    { name: 'the team sheets', s: biz },
    { name: 'Meta Ads', s: meta },
    { name: 'Google Ads', s: google },
  ].filter((x) => x.s.error && !x.s.data)
  const list = (names: string[]) => new Intl.ListFormat('en-GB').format(names)
  // what moved since the last check, from the three live sources
  const moved = [...zoho.changes, ...biz.changes, ...meta.changes]

  let line: ReactNode
  if (reading) line = 'Reading the live sources…'
  else if (act.length)
    line = (
      <>
        <strong>{list(act)}</strong> {act.length === 1 ? 'needs' : 'need'} action now. {urgent} of {alerts.length} open alerts {urgent === 1 ? 'is' : 'are'} urgent.
      </>
    )
  else if (n('warn')) line = `Nothing is urgent. ${teams(n('warn'))} ${n('warn') === 1 ? 'is' : 'are'} worth watching.`
  else line = 'Every team is on track.'

  return (
    <header className="brief">
      <h1 className="brief-hi">
        {greet} <span aria-hidden>·</span> {date}
      </h1>
      <p className="brief-line">{line}</p>
      {missing.length > 0 && <p className="brief-moved">This leaves out {list(missing.map((x) => x.name))}, which could not be read.</p>}
      {moved.length > 0 && (
        <p className="brief-moved">
          Since the last check: {moved.slice(0, 3).map((c) => c.text).join(' · ')}
          {moved.length > 3 && ` · ${moved.length - 3} more on the team pages`}
        </p>
      )}
      <ul className="brief-status" aria-label="Teams by status">
        {(['bad', 'warn', 'ok'] as Status[]).map((s) => (
          <li key={s}>
            <StatusIcon level={s} />
            <span>
              <strong>{n(s)}</strong> {n(s) === 1 ? 'team' : 'teams'} · {STATUS_WORD[s]}
            </span>
          </li>
        ))}
        <li>
          <span>
            <strong>{alerts.length}</strong> open alert{alerts.length === 1 ? '' : 's'}
          </span>
        </li>
      </ul>
      <ul className="brief-ask" aria-label="Ask Pulse">
        {SUGGEST.slice(0, 3).map((q) => (
          <li key={q}>
            <button type="button" onClick={() => askAssistant(q)}>
              <MessageCircle size={15} strokeWidth={1.75} aria-hidden /> {q}
            </button>
          </li>
        ))}
      </ul>
    </header>
  )
}

/* ---------- key numbers: money first and largest, then the four that move ---------- */

const wait = (err: string | null) => (err ? 'Could not load' : 'Loading')

function Money() {
  const biz = useBusiness()
  const c = biz.data?.finance.closures
  const due = c ? c.commission - c.received : 0
  const share = c && c.commission > 0 ? Math.min(1, Math.max(0, c.received / c.commission)) : 0
  return (
    <a className="money" href={href.team('finance')}>
      <span className="money-l">
        Closed deal value <ArrowRight size={16} aria-hidden />
      </span>
      <span className="money-v">{c ? formatInr(c.dealValue) : '—'}</span>
      <span className="money-n">{c ? `${c.deals} deals` : wait(biz.error)}</span>
      <span className="money-c">
        <span className="money-row">
          <span>Konu commission</span>
          <strong>{c ? formatInr(c.commission) : '—'}</strong>
        </span>
        {(c || !biz.error) && <Gauge share={share} known={!!c && c.commission > 0} />}
        {c && (
          <span className="money-row is-sub">
            <span>{formatInr(c.received)} received</span>
            <span>{formatInr(due)} still to collect</span>
          </span>
        )}
      </span>
      <span className="money-src">Team sheets</span>
    </a>
  )
}

/* how much of the commission is in: a dial of 48 ticks, filled for the share received */
function Gauge({ share, known }: { share: number; known: boolean }) {
  const n = 48
  const lit = share >= 1 ? n : Math.min(n - 1, Math.max(share > 0 ? 1 : 0, Math.round(share * n)))
  return (
    <span className="gauge" aria-hidden>
      <svg viewBox="0 0 200 108">
        {Array.from({ length: n }, (_, i) => {
          const a = Math.PI * (1 - i / (n - 1))
          const at = (r: number) => `${(100 + r * Math.cos(a)).toFixed(2)},${(102 - r * Math.sin(a)).toFixed(2)}`
          return <path key={i} d={`M${at(72)}L${at(94)}`} className={i < lit ? 'is-lit' : ''} />
        })}
      </svg>
      <span className="gauge-v">
        <strong>{known ? `${share > 0 && share < 0.01 ? '<1' : share < 1 ? Math.min(99, Math.round(share * 100)) : 100}%` : '—'}</strong>
        <span>received</span>
      </span>
    </span>
  )
}

/* the last six months as a small line; the current one is open because it is still running */
function Spark({ d, pick }: { d: MetaOk; pick: (m: MetaOk['monthly'][number]) => number | null }) {
  return <MiniLine values={d.monthly.map(pick)} caption={`${d.monthly.length} months, this one so far`} />
}

/* where the active leads stand: one strip, a shade a stage, with the fullest stage named */
function StageStrip({ stages, total }: { stages: { stage: Stage; count: number }[]; total: number }) {
  const some = stages.filter((s) => s.count > 0)
  if (!total || !some.length) return null
  const top = some.reduce((a, s) => (s.count > a.count ? s : a))
  return (
    <span className="kviz">
      <span className="kviz-strip" aria-hidden>
        {some.map((s) => (
          <span key={s.stage} style={{ flexGrow: s.count, background: s === top ? 'var(--ramp-4)' : 'var(--ramp-1)' }} title={`${s.stage}: ${s.count}`} />
        ))}
      </span>
      <span className="kviz-c">
        Most: {top.stage.toLowerCase()}, {inr.format(top.count)}
      </span>
    </span>
  )
}

function Numbers() {
  const biz = useBusiness()
  const meta = useMeta()
  const b = biz.data
  const m = meta.data
  const cplNow = m ? leadCost(m.thisMonth) : null
  const cplBefore = m ? leadCost(m.lastMonth) : null
  return (
    <section className="numbers" aria-label="Key numbers">
      <Money />
      <div className="numbers-grid">
        <KpiCard
          label="Active leads"
          source="Sheets"
          href={href.team('sales')}
          value={b ? inr.format(b.sales.pipeline.total) : '—'}
          note={b ? `${b.sales.leads.followUps.overdue} overdue` : wait(biz.error)}
          tone={b && b.sales.leads.followUps.overdue ? 'bad' : undefined}
          chart={b && <StageStrip stages={b.sales.pipeline.stages} total={b.sales.pipeline.total} />}
        />
        <KpiCard
          label="Ad leads, this month"
          source="Meta"
          href={href.team('marketing')}
          value={m ? inr.format(m.thisMonth.leads) : '—'}
          note={m ? `Last month ${inr.format(m.lastMonth.leads)}` : wait(meta.error)}
          chart={m && <Spark d={m} pick={(x) => x.leads} />}
        />
        <KpiCard
          label="Rows collected"
          source="Snapshot"
          href={href.team('data')}
          value={`~${millions(INV.csvRows)}`}
          note={`+ ${millions(INV.parcelsSaved)} parcels`}
          chart={
            <span className="kviz">
              <span className="kviz-sq" aria-hidden>
                {Array.from({ length: INV.links }, (_, i) => (
                  <i key={i} className={i < INV.collected ? 'is-lit' : ''} />
                ))}
              </span>
              <span className="kviz-c">
                {INV.collected} of {INV.links} sources in
              </span>
            </span>
          }
        />
        <KpiCard
          label="Cost per lead"
          source="Meta"
          href={href.team('marketing')}
          value={cplNow ? rupees(cplNow) : '—'}
          note={cplNow && cplBefore ? `Last month ${rupees(cplBefore)}` : m ? 'No leads yet' : wait(meta.error)}
          dir={cplNow && cplBefore && cplNow !== cplBefore ? (cplNow > cplBefore ? 'up' : 'down') : undefined}
          tone={cplNow && cplBefore && cplNow > cplBefore ? 'warn' : undefined}
          chart={m && <Spark d={m} pick={leadCost} />}
        />
      </div>
    </section>
  )
}

/* ---------- sources ---------- */

function SourcesCard() {
  const zoho = useZoho()
  const biz = useBusiness()
  const meta = useMeta()
  const google = useGoogle()
  const edited = biz.data?.sources.map((x) => x.lastModified).filter((x): x is string => !!x).sort().pop()
  const rows: { name: string; feeds: string; team: TeamId; pill: ReactNode }[] = [
    { name: 'Zoho CRM', feeds: 'Sales', team: 'sales', pill: <LivePill checkedAt={zoho.checkedAt} error={zoho.error} loading={zoho.loading} /> },
    {
      name: 'Team sheets',
      feeds: 'Sales, Finance',
      team: 'finance',
      pill: <LivePill checkedAt={biz.checkedAt} error={biz.error} loading={biz.loading} extra={edited ? `edited ${ago(edited)}` : undefined} />,
    },
    { name: 'Meta Ads', feeds: 'Marketing', team: 'marketing', pill: <LivePill checkedAt={meta.checkedAt} error={meta.error} loading={meta.loading} /> },
    { name: 'Google Ads', feeds: 'Marketing', team: 'marketing', pill: google.off ? <span className="fresh">Not connected yet</span> : <LivePill checkedAt={google.checkedAt} error={google.error} loading={google.loading} /> },
    { name: 'Property scrape', feeds: 'Tech', team: 'tech', pill: <SnapshotPill date="29 Nov" /> },
    { name: 'Data inventory', feeds: 'Data', team: 'data', pill: <SnapshotPill date="29 Nov, 14:09" /> },
    { name: 'GIS parcel map', feeds: 'GIS', team: 'gis', pill: <SnapshotPill date="29 Nov" /> },
  ]
  return (
    <section className="panel fresh-src" aria-labelledby="fresh-src-h">
      <h2 id="fresh-src-h" className="panel-title">
        Sources and freshness
      </h2>
      <ul>
        {rows.map((r) => (
          <li key={r.name}>
            <a href={href.team(r.team)}>
              <span className="fresh-src-name">
                {r.name} <span className="meta">· {r.feeds}</span>
              </span>
              {r.pill}
            </a>
          </li>
        ))}
      </ul>
      <p className="fresh-src-soon">Coming soon: Verified listings arrive with the listings feed.</p>
    </section>
  )
}

/* ---------- every team: a list to compare, or the map ---------- */

function TeamRow({ p }: { p: Part }) {
  const Icon = p.icon
  return (
    <li className="team">
      <Icon size={20} strokeWidth={1.75} aria-hidden className="team-icon" />
      <div className="team-id">
        {/* the link's box covers the row (today.css), so the whole row opens the team */}
        <a className="team-name" href={p.to}>
          {p.name}
        </a>
        <span className="team-where">
          {SECTION_NAME[p.section]} · {SECTION_NOTE[p.section]}
        </span>
      </div>
      <div className="team-state">
        {p.status && <StatusPill status={p.status} />}
        {p.alerts ? (
          <span className="team-alerts">
            {p.alerts} open alert{p.alerts === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>
      <p className="team-line">{p.line}</p>
      <dl className="team-facts">
        {p.facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      {p.also ? (
        <a className="team-also" href={p.also.to} aria-label={p.also.label} title={p.also.label}>
          <p.also.icon size={18} strokeWidth={1.75} aria-hidden />
        </a>
      ) : (
        <ChevronRight size={18} aria-hidden className="team-go" />
      )}
    </li>
  )
}

function Teams() {
  const parts = useParts()
  const [view, setView] = useState<'list' | 'map'>('list')
  return (
    <section className={`panel teams is-${view}`} aria-labelledby="teams-h">
      <div className="teams-head">
        <h2 id="teams-h" className="panel-title">
          Every team
        </h2>
        <div className="seg seg-sm" role="radiogroup" aria-label="Show teams as">
          {(['list', 'map'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className="seg-btn" onClick={() => setView(v)}>
              {v === 'list' ? 'List' : 'Map'}
            </button>
          ))}
        </div>
      </div>
      <ul className="teams-list">
        {parts.map((p) => (
          <TeamRow key={p.key} p={p} />
        ))}
      </ul>
      {view === 'map' && <Hub parts={parts} />}
    </section>
  )
}

export default function TodayPage() {
  const { alerts } = useLiveTeams()
  const read = oldestRead(useZoho(), useBusiness(), useMeta())
  return (
    <div className="tdy">
      <Brief />
      <Numbers />
      <div className="panel today-alerts">
        <AlertList alerts={alerts} showTeam link headingId="today-alerts-h" checked={read ? ago(read) : undefined} />
      </div>
      <TrendCard />
      <SourcesCard />
      <Teams />
    </div>
  )
}
