import { ArrowLeft } from 'lucide-react'
import { DECISIONS, type TeamId } from './data'
import { HourlyBars, ICONS, STATUS_WORD, SourceList, href, teamLabel, useLiveTeams } from './shared'

export function TeamSwitcher({ current }: { current: TeamId }) {
  const { teams } = useLiveTeams()
  return (
    <nav className="switcher" aria-label="Teams">
      {teams.map((t) => {
        const Icon = ICONS[t.id]
        return (
          <a
            key={t.id}
            href={href.team(t.id)}
            className={`switch is-${t.status}`}
            aria-current={t.id === current ? 'page' : undefined}
          >
            <span className="switch-disc">
              <Icon size={18} strokeWidth={1.75} aria-hidden />
            </span>
            <span className="switch-name">{t.name}</span>
          </a>
        )
      })}
    </nav>
  )
}

function Trend({ label, months, values }: { label: string; months: string[]; values: number[] }) {
  const peak = Math.max(...values)
  return (
    <section className="panel" aria-labelledby="trend-h">
      <h2 id="trend-h" className="panel-title">
        {label}
      </h2>
      <p className="muted panel-sub">Last 6 months</p>
      <div className="trend" role="img" aria-label={`${label}: ${months.map((m, i) => `${m} ${values[i]}`).join(', ')}`}>
        {values.map((v, i) => (
          <div key={months[i]} className="trend-col">
            <span className="trend-val">{v}</span>
            <span className="trend-bar" style={{ height: `${(v / peak) * 100}%` }} />
            <span className="trend-month muted">{months[i]}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function TeamPage({ id }: { id: TeamId }) {
  const { teams, alerts: allAlerts } = useLiveTeams()
  const team = teams.find((t) => t.id === id)!
  const Icon = ICONS[id]
  const alerts = allAlerts.filter((a) => a.team === id)
  const decisions = DECISIONS.filter((d) => d.team === id)

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current={id} />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <Icon size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div>
          <h1 className="page-title">{teamLabel(team)}</h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden /> {STATUS_WORD[team.status]} · {team.headline}
          </p>
        </div>
      </div>

      <section className="figures" aria-label={`${team.name} numbers`}>
        {team.metrics.map((m) => (
          <div key={m.label} className="figure">
            <p className="kpi-label">{m.label}</p>
            <p className="kpi-value">{m.value}</p>
            {m.note && <p className={`metric-note ${m.status ? `is-${m.status}` : 'muted'}`}>{m.note}</p>}
          </div>
        ))}
      </section>

      <div className="team-grid">
        <Trend {...team.trend} />

        <section className="panel" aria-labelledby="detail-h">
          <h2 id="detail-h" className="panel-title">
            {team.detail.title}
          </h2>
          {id === 'data' ? (
            <>
              <p className="muted panel-sub">Rows per hour, last 24 hours</p>
              <HourlyBars />
              <SourceList />
            </>
          ) : (
            <ul className="rows">
              {team.detail.rows.map((r) => (
                <li key={r.label} className="row">
                  <span className="row-label">{r.label}</span>
                  <span className="row-track" aria-hidden>
                    <span
                      className={`row-fill ${r.status ? `is-${r.status}` : ''}`}
                      style={{ transform: `scaleX(${r.share ?? 0})` }}
                    />
                  </span>
                  <span className="row-value">{r.value}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="panel" aria-labelledby="team-alerts-h">
          <h2 id="team-alerts-h" className="panel-title">
            Needs attention
          </h2>
          {alerts.length === 0 ? (
            <p className="empty">
              <span className="dot is-ok" aria-hidden /> Nothing needs you here.
            </p>
          ) : (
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
          )}

          {decisions.length > 0 && (
            <>
              <h3 className="sub-h">Your decisions</h3>
              <ul className="decisions">
                {decisions.map((d) => (
                  <li key={d.id} className="decision">
                    <span>{d.text}</span>
                    <span className="muted">due {d.due}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </>
  )
}
