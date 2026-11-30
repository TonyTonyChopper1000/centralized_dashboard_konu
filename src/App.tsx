import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { TeamId } from './data'
import { ago, leadCost, rupees, useMeta } from './meta'
import { ICONS, LOGO_SRC, STATUS_WORD, formatInr, go, href, inr, teamById, teamLabel, useLiveTeams, useRoute } from './shared'
import TeamPage, { SOON } from './TeamPage'
import OverviewPage from './OverviewPage'
import MarketingPage from './MarketingPage'
import SalesPage from './SalesPage'
import FinancePage from './FinancePage'
import GisPage from './GisPage'
import TechPage from './TechPage'
import DataPage, { Coverage, millions } from './DataPage'
import { INV } from './datainv'
import { useBusiness } from './business'
import { useZoho } from './zoho'
import './App.css'

const AgentsPage = lazy(() => import('./AgentsPage'))
const AgentMapPage = lazy(() => import('./AgentMapPage'))

/* ---------- header ---------- */

function Header({ page }: { page: string }) {
  const today = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())

  return (
    <header className="top">
      <a className="brand" href={href.home} aria-label="Konu Pulse, home">
        <img className="brand-logo" src={LOGO_SRC} alt="Konu" width={124} height={30} />
        <span className="brand-text">
          <span className="brand-name">Pulse</span>
          <span className="muted">Centralized dashboard · {today}</span>
        </span>
      </a>

      <nav className="tabs" aria-label="Main">
        <a className="tab" href={href.home} aria-current={page === 'home' ? 'page' : undefined}>
          Home
        </a>
        <a className="tab" href={href.overview} aria-current={page === 'overview' ? 'page' : undefined}>
          Overview
        </a>
        <a className="tab" href={href.agents} aria-current={page === 'agents' ? 'page' : undefined}>
          Agents
        </a>
        <a className="tab" href={href.agentMap()} aria-current={page === 'agentmap' ? 'page' : undefined}>
          Agent map
        </a>
      </nav>

      <span className="chip" title="Sales, Marketing and Finance are live (Zoho CRM, team sheets and Meta Ads). Tech, Data and GIS show the 29 Nov snapshots.">
        Live: Sales, Marketing, Finance
      </span>
    </header>
  )
}

/* ---------- home ---------- */

type Tile = { key: string; team: TeamId; label: string; value: string; note: string; tone: 'is-ok' | 'is-bad' | 'muted'; tag: string }

function LiveKpis() {
  const biz = useBusiness()
  const meta = useMeta()
  const b = biz.data
  const m = meta.data
  const wait = (err: string | null) => (err ? 'Could not load' : 'Loading')
  const cplNow = m ? leadCost(m.thisMonth) : null
  const cplBefore = m ? leadCost(m.lastMonth) : null
  const tiles: Tile[] = [
    {
      key: 'active',
      team: 'sales',
      label: 'Active leads',
      value: b ? inr.format(b.sales.pipeline.total) : '—',
      note: b ? `${b.sales.leads.followUps.overdue} follow-ups overdue` : wait(biz.error),
      tone: b && b.sales.leads.followUps.overdue ? 'is-bad' : 'muted',
      tag: 'Sheets',
    },
    {
      key: 'deal',
      team: 'finance',
      label: 'Closed deal value',
      value: b ? formatInr(b.finance.closures.dealValue) : '—',
      note: b ? `${b.finance.closures.deals} deals` : wait(biz.error),
      tone: 'muted',
      tag: 'Sheets',
    },
    {
      key: 'comm',
      team: 'finance',
      label: 'Konu commission',
      value: b ? formatInr(b.finance.closures.commission) : '—',
      note: b ? `${formatInr(b.finance.closures.received)} received` : wait(biz.error),
      tone: 'muted',
      tag: 'Sheets',
    },
    {
      key: 'adleads',
      team: 'marketing',
      label: 'Leads from ads',
      value: m ? inr.format(m.thisMonth.leads) : '—',
      note: m ? `This month · last month ${inr.format(m.lastMonth.leads)}` : wait(meta.error),
      tone: 'muted',
      tag: 'Meta',
    },
    {
      key: 'cpl',
      team: 'marketing',
      label: 'Cost per lead',
      value: cplNow ? rupees(cplNow) : '—',
      note: cplNow && cplBefore ? `Last month ${rupees(cplBefore)}` : m ? 'No leads yet this month' : wait(meta.error),
      tone: cplNow && cplBefore ? (cplNow <= cplBefore ? 'is-ok' : 'is-bad') : 'muted',
      tag: 'Meta',
    },
  ]
  return (
    <section className="kpis" aria-label="Key numbers">
      {tiles.map((t) => (
        <a className="kpi" key={t.key} href={href.team(t.team)}>
          <span className="kpi-label">
            {t.label} <span className="live-tag">{t.tag}</span>
          </span>
          <span className="kpi-value">{t.value}</span>
          <span className={`kpi-delta ${t.tone}`}>{t.note}</span>
        </a>
      ))}
      <a className="kpi kpi-soon" href={href.team('data')}>
        <span className="kpi-label">
          Verified listings <span className="soon-tag">Coming soon</span>
        </span>
        <span className="kpi-value soon-value">In the works</span>
        <span className="kpi-delta muted">Arrives with the listings feed</span>
      </a>
    </section>
  )
}

/* ---------- one line on how the company is doing ---------- */

function TodaySummary() {
  const { teams, alerts } = useLiveTeams()
  const n = (st: string) => teams.filter((t) => t.status === st).length
  const bad = n('bad')
  const warn = n('warn')
  const ok = n('ok')
  return (
    <p className="today">
      {bad > 0 && (
        <span className="today-part is-bad">
          <span className="dot is-bad" aria-hidden /> {bad} team{bad === 1 ? '' : 's'} need{bad === 1 ? 's' : ''} you now
        </span>
      )}
      {warn > 0 && (
        <span className="today-part is-warn">
          <span className="dot is-warn" aria-hidden /> {warn} to watch
        </span>
      )}
      {ok > 0 && (
        <span className="today-part is-ok">
          <span className="dot is-ok" aria-hidden /> {ok} on track
        </span>
      )}
      <span className="today-part muted">
        {alerts.length} open alert{alerts.length === 1 ? '' : 's'}
      </span>
    </p>
  )
}

/* ---------- where every number comes from, and how fresh it is ---------- */

function SourcesCard() {
  const zoho = useZoho()
  const biz = useBusiness()
  const meta = useMeta()
  const edited = biz.data?.sources.map((x) => x.lastModified).filter((x): x is string => !!x).sort().pop()
  const live = (s: { error: string | null; checkedAt: number | null; data: unknown }, extra?: string) =>
    s.error && !s.data
      ? { tone: 'is-bad', word: 'Could not load' }
      : s.data
        ? { tone: 'is-ok', word: `Live · checked ${ago(s.checkedAt ?? Date.now())}${extra ? ` · ${extra}` : ''}` }
        : { tone: 'is-soon', word: 'Checking…' }
  const rows: { name: string; feeds: string; team: TeamId; tone: string; word: string }[] = [
    { name: 'Zoho CRM', feeds: 'Sales', team: 'sales', ...live(zoho) },
    { name: 'Team sheets', feeds: 'Sales, Finance', team: 'finance', ...live(biz, edited ? `edited ${ago(edited)}` : undefined) },
    { name: 'Meta Ads', feeds: 'Marketing', team: 'marketing', ...live(meta) },
    { name: 'Property scrape', feeds: 'Tech', team: 'tech', tone: 'is-snap', word: 'Snapshot · 29 Nov' },
    { name: 'Data inventory', feeds: 'Data', team: 'data', tone: 'is-snap', word: 'Snapshot · 29 Nov, 14:09' },
    { name: 'GIS parcel map', feeds: 'GIS', team: 'gis', tone: 'is-snap', word: 'Snapshot · 29 Nov' },
  ]
  return (
    <section className="panel hsrc" aria-labelledby="hsrc-h">
      <div className="panel-head">
        <h2 id="hsrc-h">Where the numbers come from</h2>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.name}>
            <a href={href.team(r.team)}>
              <span className={`hsrc-dot ${r.tone}`} aria-hidden />
              <span className="hsrc-text">
                <span className="hsrc-name">
                  {r.name} <span className="muted">· {r.feeds}</span>
                </span>
                <span className={`hsrc-state ${r.tone}`}>{r.word}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DataFeed() {
  return (
    <section className="panel feed dfeed" aria-labelledby="feed-h">
      <div className="panel-head">
        <h2 id="feed-h">Data collected</h2>
        <span className="sample-tag">Snapshot · 29 Nov</span>
      </div>
      <p className="dfeed-n">~{millions(INV.csvRows)}</p>
      <p className="muted feed-sub">rows saved from Telangana property sources, plus {millions(INV.parcelsSaved)} parcel outlines</p>
      <Coverage compact />
      <a className="open-link" href={href.team('data')}>
        Open Data <ArrowRight size={16} aria-hidden />
      </a>
    </section>
  )
}

function Orbit({ preview, onPreview }: { preview: TeamId | null; onPreview: (id: TeamId | null) => void }) {
  const { teams, alerts } = useLiveTeams()
  const R = 37 // ring radius, % of the orbit box
  const nodes = teams.map((t, i) => {
    const a = (-90 + i * (360 / teams.length)) * (Math.PI / 180)
    return { team: t, x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) }
  })
  const alertCount = (id: string) => alerts.filter((a) => a.team === id).length

  return (
    <section className="orbit-wrap" aria-label="Teams">
      <div className="orbit">
        <svg className="orbit-lines" viewBox="0 0 100 100" aria-hidden>
          <defs>
            {nodes.map(({ team, x, y }) => (
              <linearGradient key={team.id} id={`spoke-${team.id}`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2="50" y2="50">
                <stop offset="0" className={`spoke-stop is-${team.status}`} stopOpacity="0.9" />
                <stop offset="1" className={`spoke-stop is-${team.status}`} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          <circle cx="50" cy="50" r={R} className="track" />
          <circle cx="50" cy="50" r={R} className="ring" />
          <circle cx="50" cy="50" r="25" className="ring-inner" />
          {nodes.map(({ team, x, y }, i) => (
            <g key={team.id} style={{ ['--i' as string]: i }}>
              <line x1={x} y1={y} x2="50" y2="50" className={`spoke is-${team.status} ${preview === team.id ? 'is-on' : ''}`} style={{ ['--spoke' as string]: `url(#spoke-${team.id})` }} />
              {team.live && <line x1={x} y1={y} x2="50" y2="50" className={`pulse is-${team.status}`} pathLength={100} />}
            </g>
          ))}
        </svg>

        <a className="core" href={href.overview} aria-label="Konu, open the overview">
          <img src={LOGO_SRC} alt="" width={124} height={30} />
          <span className="core-hint">
            Overview <ArrowRight size={13} aria-hidden />
          </span>
          <span className="core-count">
            {teams.length} teams · {alerts.length} alerts
          </span>
        </a>

        {nodes.map(({ team, x, y }, i) => {
          const Icon = ICONS[team.id]
          const n = alertCount(team.id)
          return (
            <a
              key={team.id}
              href={href.team(team.id)}
              className={`node is-${team.status} ${preview === team.id ? 'is-preview' : ''}`}
              style={{ left: `${x}%`, top: `${y}%`, ['--i' as string]: i }}
              onMouseEnter={() => onPreview(team.id)}
              onFocus={() => onPreview(team.id)}
              aria-label={`${teamLabel(team)}: ${STATUS_WORD[team.status]}${n ? `, ${n} alert${n > 1 ? 's' : ''}` : ''}. Open page`}
            >
              <span className="node-disc">
                <Icon size={26} strokeWidth={1.75} aria-hidden />
                {n > 0 && <span className="badge num">{n}</span>}
              </span>
              <span className="node-name">
                {team.name}
                {team.group && <span className="node-group"> ({team.group})</span>}
              </span>
              <span className="node-status">{STATUS_WORD[team.status]}</span>
            </a>
          )
        })}
      </div>
      <p className="orbit-hint muted">Point at a team to preview. Click to open its page.</p>
    </section>
  )
}

function TeamPreview({ id }: { id: TeamId }) {
  const live = useLiveTeams()
  const team = live.teams.find((t) => t.id === id)!
  const Icon = ICONS[id]
  const alerts = live.alerts.filter((a) => a.team === id)
  return (
    <>
      <div className="panel-head">
        <h2 id="side-h" className="preview-title">
          <Icon size={20} strokeWidth={1.75} aria-hidden /> {teamLabel(team)}
        </h2>
        {team.live && <span className="live-tag">{team.id === 'marketing' ? 'Meta' : team.id === 'sales' ? 'Zoho + sheets' : 'Sheets'} · live</span>}
      </div>
      <p className={`team-status is-${team.status}`}>
        <span className={`dot is-${team.status}`} aria-hidden /> {team.status === 'soon' ? 'Coming soon' : `${STATUS_WORD[team.status]} · ${team.headline}`}
      </p>
      {team.status === 'soon' && SOON[id] && (
        <div className="preview-soon">
          <p>{SOON[id]!.promise}</p>
          <ul className="soon-list">
            {SOON[id]!.shows.slice(0, 3).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      <dl className="metrics" hidden={team.metrics.length === 0}>
        {team.metrics.slice(0, 4).map((m) => (
          <div key={m.label} className="metric">
            <dt className="muted">{m.label}</dt>
            <dd className="metric-value">{m.value}</dd>
            {m.note && <dd className={`metric-note ${m.status ? `is-${m.status}` : 'muted'}`}>{m.note}</dd>}
          </div>
        ))}
      </dl>
      {alerts.length > 0 && (
        <>
          <h3 className="sub-h">Needs attention</h3>
          <ul className="alerts">
            {alerts.map((a) => (
              <li key={a.id} className="alert is-static">
                <span className={`dot is-${a.level}`} aria-hidden />
                <span className="alert-text">
                  <span>{a.text}</span>
                  <span className="muted">{a.ago}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <a className="open-link" href={href.team(id)}>
        Open {team.name} page <ArrowRight size={16} aria-hidden />
      </a>
    </>
  )
}

function AttentionList() {
  const { alerts } = useLiveTeams()
  const sorted = [...alerts].sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1))
  return (
    <>
      <div className="panel-head">
        <h2 id="side-h">Needs attention</h2>
        <span className="count">{alerts.length}</span>
      </div>
      <ul className="alerts">
        {sorted.map((a) => (
          <li key={a.id}>
            <a className="alert" href={href.team(a.team)}>
              <span className={`dot is-${a.level}`} aria-hidden />
              <span className="alert-text">
                <span>{a.text}</span>
                <span className="muted">
                  {teamLabel(teamById(a.team))} · {a.ago}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>

    </>
  )
}

function HomePage() {
  const [preview, setPreview] = useState<TeamId | null>(null)
  const leaveTimer = useRef<number | undefined>(undefined)

  // keep the preview while moving between circles or onto the panel; clear it shortly after leaving both
  const hold = () => window.clearTimeout(leaveTimer.current)
  const release = () => {
    hold()
    leaveTimer.current = window.setTimeout(() => setPreview(null), 220)
  }
  const show = (id: TeamId | null) => {
    hold()
    setPreview(id)
  }
  useEffect(() => hold, [])

  return (
    <>
      <div className="page-bar">
        <div className="today-head">
          <h1 className="page-title">Today at Konu</h1>
          <TodaySummary />
        </div>
        <span className="muted home-live">
          <span className="live-dot" aria-hidden /> Live from Meta Ads, Zoho CRM and the team’s sheets
        </span>
      </div>
      <LiveKpis />
      <div className="stage">
        <div className="stage-left">
          <DataFeed />
          <SourcesCard />
        </div>
        <div className="orbit-zone" onMouseEnter={hold} onMouseLeave={release} onBlur={release}>
          <Orbit preview={preview} onPreview={show} />
        </div>
        <aside className="panel side" aria-labelledby="side-h" onMouseEnter={hold} onMouseLeave={release}>
          <div className="swap" key={preview ?? 'all'}>
            {preview ? <TeamPreview id={preview} /> : <AttentionList />}
          </div>
        </aside>
      </div>
    </>
  )
}

/* ---------- app ---------- */

export default function App() {
  const route = useRoute()

  // Esc on any inner page goes home
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement).tagName)
      if (e.key === 'Escape' && !typing && route.page !== 'home') go(href.home)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.page])

  const key = route.page === 'team' ? `team-${route.id}` : route.page

  return (
    <div className="app">
      <Header page={route.page} />
      <main className="view" key={key}>
        {route.page === 'home' && <HomePage />}
        {route.page === 'overview' && <OverviewPage />}
        {(route.page === 'agents' || route.page === 'agentmap') && (
          <Suspense fallback={<p className="muted page-loading">Loading…</p>}>{route.page === 'agents' ? <AgentsPage /> : <AgentMapPage area={route.area} />}</Suspense>
        )}
        {route.page === 'team' &&
          (route.id === 'marketing' ? <MarketingPage /> : route.id === 'sales' ? <SalesPage /> : route.id === 'finance' ? <FinancePage /> : route.id === 'gis' ? <GisPage /> : route.id === 'tech' ? <TechPage /> : route.id === 'data' ? <DataPage /> : <TeamPage id={route.id} />)}
      </main>
    </div>
  )
}
