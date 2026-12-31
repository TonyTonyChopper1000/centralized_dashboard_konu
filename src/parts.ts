/* Every part of the company as Today shows it: the six teams and the agent work, each with its status, one
   sentence, three facts and its open alerts. The list and the map on Today both read this.
   Display only: every value comes from the same stores and page summaries as the team pages. */
import { useEffect, useState } from 'react'
import { MapPinned, Users, type LucideIcon } from 'lucide-react'
import type { Status, TeamId } from './data'
import { count } from './meta'
import { ICONS, href, teamLabel, useLiveTeams } from './shared'

export type SectionKey = 'business' | 'data' | 'agents'

export const SECTION_NAME: Record<SectionKey, string> = { business: 'Business', data: 'Data', agents: 'Agents' }
export const SECTION_NOTE: Record<SectionKey, string> = { business: 'Live', data: 'Snapshot', agents: 'Snapshot' }

type Fact = { label: string; value: string }
export type Part = {
  key: string
  short?: string // the ring's label when the full name is long
  section: SectionKey
  name: string
  icon: LucideIcon
  to: string
  status?: Status
  line: string // one sentence: why it stands where it stands
  facts: Fact[]
  alerts?: number
  also?: { label: string; to: string; icon: LucideIcon } // a second way in, e.g. the agent map
}

// the agent numbers live in the lazily loaded agent bundle; read them only once Today asks
type AgentSum = { leads: number; agents: number; onboarded: number; called: number; placed: number; exact: number; status: Status }
function useAgentSum() {
  const [sum, setSum] = useState<AgentSum | null>(null)
  useEffect(() => {
    let on = true
    import('./agentview').then((m) => on && setSum({ ...m.SUM, status: m.AGENTS_STATUS }))
    return () => {
      on = false
    }
  }, [])
  return sum
}

export function useParts(): Part[] {
  const { teams, alerts } = useLiveTeams()
  const agents = useAgentSum()
  const team = (id: TeamId, section: SectionKey): Part => {
    const t = teams.find((x) => x.id === id)!
    return {
      key: id,
      section,
      name: teamLabel(t),
      short: t.name,
      icon: ICONS[id],
      to: href.team(id),
      status: t.status,
      line: t.headline,
      facts: t.metrics.slice(0, 3).map((m) => ({ label: m.label, value: m.value })),
      alerts: alerts.filter((a) => a.team === id).length,
    }
  }
  return [
    team('sales', 'business'),
    team('marketing', 'business'),
    team('finance', 'business'),
    team('tech', 'data'),
    team('data', 'data'),
    team('gis', 'data'),
    {
      key: 'agents',
      section: 'agents',
      name: 'Agents',
      icon: Users,
      to: href.agents,
      status: agents?.status, // the same status as the Agents page header
      line: agents ? `${agents.onboarded} onboarded from ${count(agents.leads)} leads in Hyderabad` : 'Reading the agent sheet…',
      facts: agents
        ? [
            { label: 'Leads in the sheet', value: count(agents.leads) },
            { label: 'Agents onboarded', value: count(agents.onboarded) },
            { label: 'Leads placed on the map', value: count(agents.placed) },
          ]
        : [],
      also: { label: 'Open the agent map', to: href.agentMap(), icon: MapPinned },
    },
  ]
}
