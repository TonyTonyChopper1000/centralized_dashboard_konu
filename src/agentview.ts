// Labels and counts shared by the Agents page and the Agent map.
import { AREAS, LEADS, ONBOARDED, type Group, type LeadStatus, type Located } from './agents'

export const GROUP_LABEL: Record<Group, string> = {
  agent: 'Agents and brokers',
  developer: 'Developers and builders',
  project: 'Projects and buildings',
  workspace: 'Offices and coworking',
  untyped: 'Not typed',
  other: 'Other',
}

export const GROUP_COLOR: Record<Group, string> = {
  agent: '#17191c',
  developer: '#4f6d8f',
  project: '#b8a98c',
  workspace: '#cfc9bd',
  untyped: '#e3dfd6',
  other: '#e3dfd6',
}

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'No status',
  tier1: 'Tier-1',
  callback: 'Call back',
  onboarded: 'Onboarded',
  declined: 'Declined',
}

export const STATUS_TONE: Record<LeadStatus, string> = {
  new: 'is-none',
  tier1: 'is-info',
  callback: 'is-warn',
  onboarded: 'is-ok',
  declined: 'is-bad',
}

export const LOCATED_LABEL: Record<Located, string> = {
  exact: 'Exact (plus code in the address)',
  area: 'Sub-area given in the sheet',
  address: 'Place named in the address',
  search: 'Only the area the tab searched (approximate)',
  unknown: 'Not known',
}

export const areaName = (id: string) => AREAS.find((a) => a.id === id)?.name ?? 'Area not known'

const tally = <K extends string>(key: (l: (typeof LEADS)[number]) => K) => {
  const m = new Map<K, number>()
  for (const l of LEADS) m.set(key(l), (m.get(key(l)) ?? 0) + 1)
  return m
}

export const BY_GROUP = tally((l) => l.group)
export const BY_STATUS = tally((l) => l.status)
export const BY_LOCATED = tally((l) => l.located)
export const BY_AREA = tally((l) => l.area)

export const SUM = {
  leads: LEADS.length,
  agents: BY_GROUP.get('agent') ?? 0,
  withPhone: LEADS.filter((l) => l.phone).length,
  agentsWithPhone: LEADS.filter((l) => l.group === 'agent' && l.phone).length,
  noStatus: BY_STATUS.get('new') ?? 0,
  placed: LEADS.length - (BY_LOCATED.get('search') ?? 0) - (BY_LOCATED.get('unknown') ?? 0),
  approx: BY_LOCATED.get('search') ?? 0,
  exact: BY_LOCATED.get('exact') ?? 0,
  called: ONBOARDED.length,
  onboarded: ONBOARDED.filter((o) => o.status === 'onboarded').length,
  callback: ONBOARDED.filter((o) => o.status === 'callback').length,
  declined: ONBOARDED.filter((o) => o.status === 'declined').length,
}
