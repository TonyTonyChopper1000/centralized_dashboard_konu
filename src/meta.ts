import type { MetaSummary } from '../api/meta'
import type { Alert, Metric, Status, Team } from './data'
import { createLive } from './live'

export type MetaOk = Extract<MetaSummary, { ok: true }>
export type Change = { key: string; text: string; tone: 'up' | 'down' | 'info' }

const STORE_KEY = 'konu.meta.snapshot.v1'

/* ---------- formatting ---------- */

const inr = new Intl.NumberFormat('en-IN')
export const rupees = (n: number) => `₹${inr.format(Math.round(n))}`
export const count = (n: number) => inr.format(Math.round(n))
export const cpl = (spend: number, leads: number) => (leads > 0 ? spend / leads : null)
// Cost per business lead: hiring-ad spend is excluded, as hiring applicants are not counted as leads.
export const leadCost = (t: { spend: number; hiringSpend: number; leads: number }) => cpl(t.spend - t.hiringSpend, t.leads)

export function compactRupees(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`
  return rupees(n)
}

export function shortDate(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(iso.length === 10 ? `${iso}T12:00:00+05:30` : iso))
}

export function ago(iso: string | number) {
  const ms = Date.now() - new Date(iso).getTime()
  const m = Math.round(ms / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

/* ---------- change detection ---------- */

type Snapshot = {
  spend: number
  leads: number
  hiring: number
  running: number
  budget: number
  lastEdit: string | null
  runningIds: string[]
}

function snapshot(d: MetaOk): Snapshot {
  return {
    spend: d.thisMonth.spend,
    leads: d.thisMonth.leads,
    hiring: d.thisMonth.hiring,
    running: d.running.campaigns,
    budget: d.running.dailyBudget,
    lastEdit: d.recentEdits[0]?.when ?? null,
    runningIds: d.campaigns.filter((c) => c.running).map((c) => c.id),
  }
}

function diff(prev: Snapshot, d: MetaOk): { changes: Change[]; keys: string[] } {
  const now = snapshot(d)
  const changes: Change[] = []
  const keys: string[] = []
  const signed = (n: number, f: (x: number) => string) => `${n > 0 ? '+' : '−'}${f(Math.abs(n))}`

  if (Math.abs(now.spend - prev.spend) >= 1) {
    changes.push({ key: 'spend', text: `Spend ${signed(now.spend - prev.spend, rupees)}`, tone: 'info' })
    keys.push('spend')
  }
  if (now.leads !== prev.leads) {
    changes.push({ key: 'leads', text: `${signed(now.leads - prev.leads, count)} business lead${Math.abs(now.leads - prev.leads) === 1 ? '' : 's'}`, tone: now.leads > prev.leads ? 'up' : 'down' })
    keys.push('leads', 'cpl')
  }
  if (now.hiring !== prev.hiring) {
    changes.push({ key: 'hiring', text: `${signed(now.hiring - prev.hiring, count)} hiring applicants`, tone: 'info' })
    keys.push('hiring')
  }
  const started = d.campaigns.filter((c) => c.running && !prev.runningIds.includes(c.id))
  const stopped = prev.runningIds.filter((id) => !now.runningIds.includes(id))
  for (const c of started) changes.push({ key: `start-${c.id}`, text: `Started: ${c.name}`, tone: 'up' })
  if (stopped.length) changes.push({ key: 'stopped', text: `${stopped.length} campaign${stopped.length > 1 ? 's' : ''} paused`, tone: 'down' })
  if (started.length || stopped.length) keys.push('running')
  if (Math.abs(now.budget - prev.budget) >= 1) {
    changes.push({ key: 'budget', text: `Daily budget ${signed(now.budget - prev.budget, rupees)}`, tone: 'info' })
    keys.push('budget')
  }
  if (now.lastEdit && (!prev.lastEdit || now.lastEdit > prev.lastEdit)) {
    const edits = d.recentEdits.filter((e) => !prev.lastEdit || e.when > prev.lastEdit)
    changes.push({ key: 'edits', text: `${edits.length} edit${edits.length > 1 ? 's' : ''} in Meta Ads`, tone: 'info' })
    keys.push('edits')
  }
  return { changes, keys }
}

function readSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as Snapshot) : null
  } catch {
    return null
  }
}

function saveSnapshot(s: Snapshot) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s))
  } catch {
    /* private mode: highlights then cover this visit only */
  }
}

/* ---------- fetching ---------- */

const live = createLive<MetaSummary, { changes: Change[]; changedKeys: string[] }>({
  path: '/api/meta',
  name: 'Meta',
  poll: 5 * 60_000,
  empty: { changes: [], changedKeys: [] },
  onDrop: { changes: [], changedKeys: [] },
  onRead: (body, was) => {
    const prev = was.data ? snapshot(was.data) : readSnapshot()
    const { changes, keys } = prev ? diff(prev, body) : { changes: [], keys: [] }
    saveSnapshot(snapshot(body))
    // keep the last list of changes on screen until something new moves
    return { changes: changes.length ? changes : was.changes, changedKeys: keys }
  },
})
export const refreshMeta = live.refresh
export const useMeta = live.useLive

/* ---------- Marketing, derived from live data ---------- */

export function marketingStatus(d: MetaOk): { status: Status; headline: string } {
  // Status follows the server's alerts, so it changes by itself as the data changes.
  const worst = d.alerts.find((a) => a.level === 'bad') ?? d.alerts[0]
  if (worst) {
    const short = worst.id === 'none-running' ? worst.text.replace('No Meta ads', 'No ads') : worst.text
    return { status: worst.level, headline: short }
  }
  return { status: 'ok', headline: `${d.running.campaigns} campaign${d.running.campaigns === 1 ? '' : 's'} live` }
}

export function liveMarketingTeam(base: Team, d: MetaOk): Team {
  const { status, headline } = marketingStatus(d)
  const now = leadCost(d.thisMonth)
  const before = leadCost(d.lastMonth)
  const metrics: Metric[] = [
    {
      label: 'Cost per lead',
      value: now ? rupees(now) : '—',
      note: before ? `Last month ${rupees(before)}` : undefined,
      status: now && before ? (now <= before ? 'ok' : 'warn') : undefined,
    },
    { label: 'Ad spend this month', value: rupees(d.thisMonth.spend), note: `Last month ${rupees(d.lastMonth.spend)}` },
    { label: 'Business leads this month', value: count(d.thisMonth.leads), note: `Last month ${count(d.lastMonth.leads)}` },
    {
      label: 'Ads running',
      value: `${d.running.campaigns} of ${d.totalCampaigns}`,
      note: d.running.campaigns === 0 && d.lastSpendDate ? `Last spend ${shortDate(d.lastSpendDate)}` : `${rupees(d.running.dailyBudget)} a day`,
      status: d.running.campaigns === 0 ? 'warn' : 'ok',
    },
  ]
  return { ...base, status, headline, metrics, live: true }
}

export function liveMarketingAlerts(d: MetaOk): Alert[] {
  return d.alerts.map((a) => ({ id: `meta-${a.id}`, team: 'marketing', level: a.level, text: a.text, ago: ago(a.since), source: 'Meta Ads', since: a.since }))
}
