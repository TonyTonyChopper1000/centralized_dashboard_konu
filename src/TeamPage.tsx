import { Plug } from 'lucide-react'
import type { TeamId } from './data'
import { ICONS, teamLabel, useLiveTeams } from './shared'
import { PageHeader } from './ui'

// What each not-yet-connected team will show, and what it needs.
export const SOON: Partial<Record<TeamId, { promise: string; shows: string[]; connect: string }>> = {}

export default function ComingSoonPage({ id }: { id: TeamId }) {
  const { teams } = useLiveTeams()
  const team = teams.find((t) => t.id === id)!
  const info = SOON[id]

  return (
    <>
      <PageHeader icon={ICONS[id]} title={teamLabel(team)} status="soon" reason="Live numbers for this team are on the way." />
      <section className="card soon-card" aria-labelledby="soon-h">
        <h2 id="soon-h" className="card-title">
          {info?.promise ?? 'Nothing is connected for this team yet.'}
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
      </section>
    </>
  )
}
