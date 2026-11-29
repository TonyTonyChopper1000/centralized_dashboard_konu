import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ClipboardCheck,
  Database,
  Map,
  Megaphone,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  ALERTS,
  DECISIONS,
  HOURLY,
  KPIS,
  MICRO_MARKETS,
  PERIODS,
  SOURCES,
  TEAMS,
  type Kpi,
  type Period,
  type Status,
  type Team,
  type TeamId,
} from './data'
import './App.css'

const LOGO_URL = 'https://stcustomerapptest.blob.core.windows.net/template-library/assets/logo.png'

const ICONS: Record<TeamId, LucideIcon> = {
  sales: TrendingUp,
  marketing: Megaphone,
  finance: Wallet,
  operations: ClipboardCheck,
  data: Database,
  gis: Map,
}

const STATUS_WORD: Record<Status, string> = { ok: 'On track', warn: 'Watch', bad: 'Act now' }

/* ---------- formatting ---------- */

const inr = new Intl.NumberFormat('en-IN')

function formatInr(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`
  return `₹${inr.format(Math.round(n))}`
}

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

/* ---------- live sample feed ---------- */

function useLiveRows() {
  const [rows, setRows] = useState(() => SOURCES.map((s) => s.rows))
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => {
      setRows((prev) =>
        prev.map((r, i) => r + Math.round(SOURCES[i].rate * (0.6 + Math.random() * 0.8))),
      )
      setTick((t) => t + 1)
    }, 2500)
    return () => window.clearInterval(id)
  }, [])
  return { rows, tick }
}

/* ---------- pieces ---------- */

function Header({ period, setPeriod, onGis }: { period: Period; setPeriod: (p: Period) => void; onGis: () => void }) {
  const today = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())

  return (
    <header className="top">
      <div className="top-id">
        <img
          className="top-logo"
          src={LOGO_URL}
          alt="Konu"
          onError={(e) => (e.currentTarget.style.display = 'none')}
        />
        <div>
          <h1>CEO 360°</h1>
          <p className="muted">{today} · Hyderabad</p>
        </div>
      </div>

      <div className="top-tools">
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
        <button className="btn-ghost" onClick={onGis}>
          <Map size={16} aria-hidden /> GIS
        </button>
        <span className="chip" title="Values are placeholders until live data is connected">
          Sample data
        </span>
      </div>
    </header>
  )
}

function KpiStrip({ scale }: { scale: number }) {
  return (
    <section className="kpis" aria-label="Key numbers">
      {KPIS.map((k) => {
        const good = k.higherIsBetter ? k.vsTarget >= 0 : k.vsTarget <= 0
        const Arrow = k.vsTarget >= 0 ? ArrowUpRight : ArrowDownRight
        return (
          <div className="kpi" key={k.id}>
            <p className="kpi-label">{k.label}</p>
            <p className="kpi-value num">{formatKpi(k, scale)}</p>
            <p className={`kpi-delta ${good ? 'is-ok' : 'is-bad'}`}>
              <Arrow size={14} aria-hidden />
              <span className="num">{Math.abs(Math.round(k.vsTarget * 100))}%</span>
              <span className="muted">vs target</span>
            </p>
          </div>
        )
      })}
    </section>
  )
}

function DataFeed() {
  const { rows } = useLiveRows()
  const total = rows.reduce((a, b) => a + b, 0)
  const columns = Math.max(...SOURCES.map((s) => s.columns))
  const live = SOURCES.filter((s) => s.status === 'ok').length
  const peak = Math.max(...HOURLY)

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

      <div className="bars" role="img" aria-label="Rows collected per hour, last 24 hours">
        {HOURLY.map((h, i) => (
          <span key={i} className="bar" style={{ height: `${(h / peak) * 100}%` }} />
        ))}
      </div>
      <div className="bars-axis muted">
        <span>24 h ago</span>
        <span>Now</span>
      </div>

      <ul className="sources">
        {SOURCES.map((s, i) => (
          <li key={s.id} className="source">
            <span className={`dot is-${s.status}`} aria-hidden />
            <div className="source-name">
              <p>{s.name}</p>
              <p className="muted">
                {s.columns} columns · {s.lastRun}
              </p>
            </div>
            <p className="num source-rows">{inr.format(rows[i])}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Orbit({ selected, onSelect }: { selected: TeamId | null; onSelect: (t: TeamId | null) => void }) {
  const R = 37 // ring radius, % of the orbit box
  const nodes = TEAMS.map((t, i) => {
    const a = (-90 + i * (360 / TEAMS.length)) * (Math.PI / 180)
    return { team: t, x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) }
  })
  const alertCount = (id: TeamId) => ALERTS.filter((a) => a.team === id).length
  const [logoOk, setLogoOk] = useState(true)

  return (
    <section className="orbit-wrap" aria-label="Teams">
      <div className="orbit">
        <svg className="orbit-lines" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r={R} className="ring" />
          {nodes.map(({ team, x, y }, i) => (
            <g key={team.id} style={{ ['--i' as string]: i }}>
              <line x1={x} y1={y} x2="50" y2="50" className={`spoke ${selected === team.id ? 'is-on' : ''}`} />
              <line x1={x} y1={y} x2="50" y2="50" className={`pulse is-${team.status}`} pathLength={100} />
            </g>
          ))}
        </svg>

        <button
          className="core"
          onClick={() => onSelect(null)}
          aria-label="Konu, show all alerts"
        >
          {logoOk ? (
            <img src={LOGO_URL} alt="" onError={() => setLogoOk(false)} />
          ) : (
            <span className="core-word">konu</span>
          )}
        </button>

        {nodes.map(({ team, x, y }, i) => {
          const Icon = ICONS[team.id]
          const n = alertCount(team.id)
          return (
            <button
              key={team.id}
              className={`node is-${team.status} ${selected === team.id ? 'is-selected' : ''}`}
              style={{ left: `${x}%`, top: `${y}%`, ['--i' as string]: i }}
              onClick={() => onSelect(selected === team.id ? null : team.id)}
              aria-pressed={selected === team.id}
              aria-label={`${team.name}: ${STATUS_WORD[team.status]}${n ? `, ${n} alert${n > 1 ? 's' : ''}` : ''}`}
            >
              <span className="node-disc">
                <Icon size={26} strokeWidth={1.75} aria-hidden />
                {n > 0 && <span className="badge num">{n}</span>}
              </span>
              <span className="node-name">{team.name}</span>
              <span className="node-status">{STATUS_WORD[team.status]}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function AlertsView({ onPick }: { onPick: (t: TeamId) => void }) {
  const sorted = [...ALERTS].sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1))
  return (
    <>
      <div className="panel-head">
        <h2 id="side-h">Needs attention</h2>
        <span className="count num">{ALERTS.length}</span>
      </div>
      <ul className="alerts">
        {sorted.map((a) => {
          const team = TEAMS.find((t) => t.id === a.team)!
          return (
            <li key={a.id}>
              <button className="alert" onClick={() => onPick(a.team)}>
                <span className={`dot is-${a.level}`} aria-hidden />
                <span className="alert-text">
                  <span>{a.text}</span>
                  <span className="muted">
                    {team.name} · {a.ago} ago
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="panel-head decisions-head">
        <h2>Your decisions</h2>
        <span className="count num">{DECISIONS.length}</span>
      </div>
      <ul className="decisions">
        {DECISIONS.map((d) => (
          <li key={d.id} className="decision">
            <span>{d.text}</span>
            <span className="muted">
              {d.team} · due {d.due}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function TeamView({ team, onClose }: { team: Team; onClose: () => void }) {
  const Icon = ICONS[team.id]
  const alerts = ALERTS.filter((a) => a.team === team.id)
  return (
    <>
      <div className="panel-head">
        <h2 id="side-h" className="team-title">
          <Icon size={20} strokeWidth={1.75} aria-hidden /> {team.name}
        </h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close, back to all alerts">
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className={`team-status is-${team.status}`}>
        <span className={`dot is-${team.status}`} aria-hidden /> {team.headline}
      </p>

      <dl className="metrics">
        {team.metrics.map((m) => (
          <div key={m.label} className="metric">
            <dt className="muted">{m.label}</dt>
            <dd className="num metric-value">{m.value}</dd>
            {m.note && <dd className={`metric-note ${m.status ? `is-${m.status}` : 'muted'}`}>{m.note}</dd>}
          </div>
        ))}
      </dl>

      {team.id === 'gis' && (
        <>
          <h3 className="sub-h">Area coverage</h3>
          <ul className="areas">
            {MICRO_MARKETS.map((m) => (
              <li key={m.name} className="area">
                <span>{m.name}</span>
                <span className="area-track" aria-hidden>
                  <span
                    className={`area-fill ${m.coverage < 0.65 ? 'is-warn' : ''}`}
                    style={{ transform: `scaleX(${m.coverage})` }}
                  />
                </span>
                <span className="num">{Math.round(m.coverage * 100)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {alerts.length > 0 && (
        <>
          <h3 className="sub-h">Alerts</h3>
          <ul className="alerts">
            {alerts.map((a) => (
              <li key={a.id} className="alert is-static">
                <span className={`dot is-${a.level}`} aria-hidden />
                <span className="alert-text">
                  <span>{a.text}</span>
                  <span className="muted">{a.ago} ago</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/* ---------- app ---------- */

export default function App() {
  const [period, setPeriod] = useState<Period>('mtd')
  const [selected, setSelected] = useState<TeamId | null>(null)
  const scale = useMemo(() => PERIODS.find((p) => p.id === period)!.scale, [period])
  const team = TEAMS.find((t) => t.id === selected) ?? null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <Header period={period} setPeriod={setPeriod} onGis={() => setSelected('gis')} />
      <main>
        <KpiStrip scale={scale} />
        <div className="stage">
          <DataFeed />
          <Orbit selected={selected} onSelect={setSelected} />
          <aside className="panel side" aria-labelledby="side-h">
            <div className="swap" key={selected ?? 'all'}>
              {team ? (
                <TeamView team={team} onClose={() => setSelected(null)} />
              ) : (
                <AlertsView onPick={setSelected} />
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
