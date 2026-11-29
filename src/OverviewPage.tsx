import { ArrowLeft, ChevronRight } from 'lucide-react'
import type { Status } from './data'
import { ICONS, STATUS_WORD, href, teamLabel, useLiveTeams } from './shared'
import TeamFiles from './TeamFiles'

const ORDER: Record<Status, number> = { bad: 0, warn: 1, ok: 2, soon: 3 }

export default function OverviewPage() {
  const { teams: all, alerts } = useLiveTeams()
  const teams = [...all].sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const count = (s: Status) => all.filter((t) => t.status === s).length

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
      </div>

      <div className="page-bar">
        <h1 className="page-title">Overview</h1>
      </div>

      <section className="tally" aria-label="Teams by status" style={{ "--n": count("soon") > 0 ? 5 : 4 } as React.CSSProperties}>
        {(['bad', 'warn', 'ok'] as Status[]).map((s) => (
          <div key={s} className={`tally-item is-${s}`}>
            <span className="tally-num">{count(s)}</span>
            <span className="tally-word">{STATUS_WORD[s]}</span>
          </div>
        ))}
        <div className="tally-item">
          <span className="tally-num">{alerts.length}</span>
          <span className="tally-word muted">Alerts open</span>
        </div>
        {count('soon') > 0 && (
          <div className="tally-item is-soon">
            <span className="tally-num">{count('soon')}</span>
            <span className="tally-word">Coming soon</span>
          </div>
        )}
      </section>

      <section className="board" aria-label="All teams">
        <div className="board-head muted" aria-hidden>
          <span>Team</span>
          <span>Status</span>
          <span>Key number</span>
          <span>Second number</span>
          <span>Alerts</span>
          <span />
        </div>
        <ul>
          {teams.map((t) => {
            const Icon = ICONS[t.id]
            const n = alerts.filter((a) => a.team === t.id).length
            const [m1, m2] = t.metrics
            return (
              <li key={t.id}>
                <a className="board-row" href={href.team(t.id)}>
                  <span className="board-team">
                    <span className={`switch-disc is-${t.status}`}>
                      <Icon size={18} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="board-name">{teamLabel(t)}</span>
                  </span>
                  <span className={`board-status is-${t.status}`}>
                    <span className={`dot is-${t.status}`} aria-hidden />
                    <span>
                      {STATUS_WORD[t.status]}
                      <span className="muted board-headline">{t.status === 'soon' ? t.headline.replace('Coming soon · ', 'Connecting the ') : t.headline}</span>
                    </span>
                  </span>
                  {m1 ? (
                    <span className="board-metric m1">
                      <span className="board-value">{m1.value}</span>
                      <span className="muted">{m1.label}</span>
                    </span>
                  ) : (
                    <span className="board-metric m1 board-soon">Live numbers land here soon</span>
                  )}
                  {m2 ? (
                    <span className="board-metric m2">
                      <span className="board-value">{m2.value}</span>
                      <span className="muted">{m2.label}</span>
                    </span>
                  ) : (
                    <span className="board-metric m2" />
                  )}
                  <span className="board-alerts">{n > 0 ? <span className={`pill is-${t.status}`}>{n}</span> : <span className="muted">None</span>}</span>
                  <ChevronRight className="board-go" size={18} aria-hidden />
                </a>
              </li>
            )
          })}
        </ul>
      </section>

      <TeamFiles />
    </>
  )
}
