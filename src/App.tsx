import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { DECISIONS, KPIS, PERIODS, SOURCES, type Kpi, type Period, type TeamId } from './data'
import { leadCost, rupees, useMeta } from './meta'
import {
  HourlyBars,
  ICONS,
  LOGO_SRC,
  STATUS_WORD,
  SourceList,
  formatInr,
  go,
  href,
  inr,
  teamById,
  teamLabel,
  useLiveRows,
  useLiveTeams,
  useRoute,
} from './shared'
import TeamPage from './TeamPage'
import OverviewPage from './OverviewPage'
import MarketingPage from './MarketingPage'
import './App.css'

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
      </nav>

      <span className="chip" title="Marketing shows live Meta Ads data. Other teams show placeholders until their data is connected.">
        Sample data · Marketing live
      </span>
    </header>
  )
}

/* ---------- home ---------- */

function formatKpi(k: Kpi, scale: number) {
  const v = k.flow ? k.value * scale : k.value
  switch (k.format) {
    case 'inr':
      return formatInr(v)
    case 'inrUnit':
      return `₹${inr.format(Math.round(v))}`
    case 'count':
      return inr.format(Math.round(v))
    case 'pct':
      return `${Math.round(v * 100)}%`
    case 'months':
      return `${v} mo`
  }
}

function MetaCplKpi() {
  const { data, error } = useMeta()
  const now = data ? leadCost(data.thisMonth) : null
  const before = data ? leadCost(data.lastMonth) : null
  const change = now && before ? now / before - 1 : null
  const Arrow = change !== null && change >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <a className="kpi" href={href.team('marketing')}>
      <span className="kpi-label">
        Cost per lead <span className="live-tag">Meta · live</span>
      </span>
      <span className="kpi-value">{now ? rupees(now) : '—'}</span>
      {change !== null ? (
        <span className={`kpi-delta ${change <= 0 ? 'is-ok' : 'is-bad'}`}>
          <Arrow size={14} aria-hidden />
          <span>{Math.abs(Math.round(change * 100))}%</span>
          <span className="muted">vs last month</span>
        </span>
      ) : (
        <span className="kpi-delta muted">{error ? 'Could not load' : data ? 'No leads yet this month' : 'Loading'}</span>
      )}
    </a>
  )
}

function KpiStrip({ scale }: { scale: number }) {
  return (
    <section className="kpis" aria-label="Key numbers">
      {KPIS.map((k) => {
        if (k.id === 'M-05') return <MetaCplKpi key={k.id} />
        const good = k.higherIsBetter ? k.vsTarget >= 0 : k.vsTarget <= 0
        const Arrow = k.vsTarget >= 0 ? ArrowUpRight : ArrowDownRight
        return (
          <a className="kpi" key={k.id} href={href.team(k.team)}>
            <span className="kpi-label">{k.label}</span>
            <span className="kpi-value">{formatKpi(k, scale)}</span>
            <span className={`kpi-delta ${good ? 'is-ok' : 'is-bad'}`}>
              <Arrow size={14} aria-hidden />
              <span>{Math.abs(Math.round(k.vsTarget * 100))}%</span>
              <span className="muted">vs target</span>
            </span>
          </a>
        )
      })}
    </section>
  )
}

function DataFeed() {
  const rows = useLiveRows()
  const total = rows.reduce((a, b) => a + b, 0)
  const columns = Math.max(...SOURCES.map((s) => s.columns))
  const live = SOURCES.filter((s) => s.status === 'ok').length

  return (
    <section className="panel feed" aria-labelledby="feed-h">
      <div className="panel-head">
        <h2 id="feed-h">Data collected</h2>
        <span className="live">
          <span className="live-dot" aria-hidden /> Live
        </span>
      </div>
      <p className="feed-total num">{inr.format(total)}</p>
      <p className="muted feed-sub">Rows from government and property sites</p>
      <p className="feed-stats">
        <span>
          <span className="num">{columns}</span> columns
        </span>
        <span>
          <span className="num">{live}</span> of {SOURCES.length} sources live
        </span>
      </p>
      <HourlyBars />
      <SourceList />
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
          <circle cx="50" cy="50" r={R} className="ring" />
          {nodes.map(({ team, x, y }, i) => (
            <g key={team.id} style={{ ['--i' as string]: i }}>
              <line x1={x} y1={y} x2="50" y2="50" className={`spoke ${preview === team.id ? 'is-on' : ''}`} />
              <line x1={x} y1={y} x2="50" y2="50" className={`pulse is-${team.status}`} pathLength={100} />
            </g>
          ))}
        </svg>

        <a className="core" href={href.overview} aria-label="Konu, open the overview">
          <img src={LOGO_SRC} alt="" width={124} height={30} />
          <span className="core-hint">Overview</span>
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
        {team.live && <span className="live-tag">Meta · live</span>}
      </div>
      <p className={`team-status is-${team.status}`}>
        <span className={`dot is-${team.status}`} aria-hidden /> {STATUS_WORD[team.status]} · {team.headline}
      </p>
      <dl className="metrics">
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

      <div className="panel-head decisions-head">
        <h2>Your decisions</h2>
        <span className="count">{DECISIONS.length}</span>
      </div>
      <ul className="decisions">
        {DECISIONS.map((d) => (
          <li key={d.id} className="decision">
            <span>{d.text}</span>
            <span className="muted">
              {teamById(d.team).name} · due {d.due}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function HomePage() {
  const [period, setPeriod] = useState<Period>('mtd')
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
  const scale = useMemo(() => PERIODS.find((p) => p.id === period)!.scale, [period])

  return (
    <>
      <div className="page-bar">
        <h1 className="page-title">Today at Konu</h1>
        <div className="seg" role="radiogroup" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              role="radio"
              aria-checked={period === p.id}
              className="seg-btn"
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <KpiStrip scale={scale} />
      <div className="stage">
        <DataFeed />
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
        {route.page === 'team' && (route.id === 'marketing' ? <MarketingPage /> : <TeamPage id={route.id} />)}
      </main>
    </div>
  )
}
