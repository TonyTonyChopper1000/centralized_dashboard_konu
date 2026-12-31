// Labels and counts shared by the Agents page and the Agent map.
import type { Status } from './data'
import { AREAS, FORM, LEADS, ONBOARDED, type Group, type LeadStatus, type Located } from './agents'
import { HEX } from './palette'

export const GROUP_LABEL: Record<Group, string> = {
  agent: 'Agents and brokers',
  developer: 'Developers and builders',
  project: 'Projects and buildings',
  workspace: 'Offices and coworking',
  untyped: 'Not typed',
  other: 'Other',
}

// Category slots from src/palette.ts, as hex because the map draws on a canvas.
// Offices, untyped and other fold into one slate "rest".
export const GROUP_COLOR: Record<Group, string> = {
  agent: HEX.blue,
  developer: HEX.violet,
  project: HEX.teal,
  workspace: HEX.slate,
  untyped: HEX.slate,
  other: HEX.slate,
}

/* the kinds as shown in legends: three hues plus one grey "rest" */
export const KIND_KEYS: { label: string; color: string; groups: Group[] }[] = [
  { label: 'Agents and brokers', color: GROUP_COLOR.agent, groups: ['agent'] },
  { label: 'Developers and builders', color: GROUP_COLOR.developer, groups: ['developer'] },
  { label: 'Projects and buildings', color: GROUP_COLOR.project, groups: ['project'] },
  { label: 'Offices, untyped, other', color: GROUP_COLOR.other, groups: ['workspace', 'untyped', 'other'] },
]

// Leads per area on the map: one hue (violet), light to dark as the count grows
export const AREA_STEPS: { min: number; color: string; label: string }[] = [
  { min: 50, color: '#45289f', label: '50+' },
  { min: 20, color: '#6a4ce2', label: '20–49' },
  { min: 8, color: '#9c88ee', label: '8–19' },
  { min: 0, color: '#c7bdf5', label: '1–7' },
]
export const areaColor = (n: number) => AREA_STEPS.find((s) => n >= s.min)!.color
export const COVER_COLOR = HEX.magenta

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

// The Agents status on Today and on its own page: Act now while either of the page's Act now alerts is open
export const FORMS_BEHIND = FORM.replies < SUM.onboarded
export const AGENTS_STATUS: Status = SUM.noStatus > 0 || FORMS_BEHIND ? 'bad' : 'warn'
