import { ArrowLeft, Plug, Sparkles } from 'lucide-react'
import type { TeamId } from './data'
import { ICONS, href, teamLabel, useLiveTeams } from './shared'

export function TeamSwitcher({ current }: { current: TeamId }) {
  const { teams } = useLiveTeams()
  return (
    <nav className="switcher" aria-label="Teams">
      {teams.map((t) => {
        const Icon = ICONS[t.id]
        return (
          <a key={t.id} href={href.team(t.id)} className={`switch is-${t.status}`} aria-current={t.id === current ? 'page' : undefined}>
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

// What each not-yet-connected team will show, and what it needs.
export const SOON: Partial<Record<TeamId, { promise: string; shows: string[]; connect: string }>> = {
  tech: {
    promise: 'The PeopleTech build, live: what shipped, what is blocked, and what lands next.',
    shows: ['BRD features done, module by module', 'Urgent bugs blocking a release', 'Sprint delivered vs committed', 'Tests passing and uptime', 'Next release and its date'],
    connect: 'the PeopleTech task tracker (Jira, GitHub or a shared sheet)',
  },
  data: {
    promise: 'The scraping pipeline, live: every row collected from government and property sites.',
    shows: ['Rows collected today, by source', 'Columns captured per source', 'Duplicates merged and fresh records', 'Sources running late', 'TG-RERA match rate'],
    connect: 'the scraping run log (the table or folder each run writes to)',
  },
}

export default function ComingSoonPage({ id }: { id: TeamId }) {
  const { teams } = useLiveTeams()
  const team = teams.find((t) => t.id === id)!
  const Icon = ICONS[id]
  const info = SOON[id]

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current={id} />
      </div>

      <div className="team-head">
        <span className="team-disc is-soon">
          <Icon size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">{teamLabel(team)}</h1>
          <p className="team-status is-soon">
            <span className="dot is-soon" aria-hidden /> Coming soon
          </p>
        </div>
      </div>

      <section className="soon-hero" aria-labelledby="soon-h">
        <div className="soon-ghost" aria-hidden>
          {[46, 72, 38, 88, 60, 94, 54, 78, 66, 100, 70, 84].map((h, i) => (
            <span key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="soon-copy">
          <span className="soon-badge">
            <Sparkles size={14} aria-hidden /> Coming soon
          </span>
          <h2 id="soon-h" className="soon-title">
            {info?.promise ?? 'Live numbers for this team are on the way.'}
          </h2>
          {info && (
            <>
              <ul className="soon-list">
                {info.shows.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p className="soon-connect">
                <Plug size={16} aria-hidden /> <span>Switches on when we connect {info.connect}.</span>
              </p>
            </>
          )}
        </div>
      </section>
    </>
  )
}
