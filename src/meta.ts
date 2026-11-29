import { useEffect, useSyncExternalStore } from 'react'
import type { MetaSummary } from '../api/meta'
import type { Alert, Metric, Status, Team } from './data'

export type MetaOk = Extract<MetaSummary, { ok: true }>
export type Change = { key: string; text: string; tone: 'up' | 'down' | 'info' }

type State = {
  data: MetaOk | null
  error: string | null
  loading: boolean
  checkedAt: number | null
  changes: Change[] // what moved since the previous snapshot
  changedKeys: string[] // figures to highlight
}

const POLL_MS = 5 * 60_000
const STORE_KEY = 'konu.meta.snapshot.v1'

let state: State = { data: null, error: null, loading: false, checkedAt: null, changes: [], changedKeys: [] }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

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

let inflight: Promise<void> | null = null

export function refreshMeta(force = false) {
  if (inflight) return inflight
  emit({ loading: true })
  inflight = fetch(`/api/meta${force ? '?fresh=1' : ''}`, { headers: { Accept: 'application/json' } })
    .then(async (r) => {
      const body = (await r.json().catch(() => null)) as MetaSummary | null
      if (!body) throw new Error(`Server returned ${r.status}`)
      if (!body.ok) throw new Error(body.error)
      const prev = state.data ? snapshot(state.data) : readSnapshot()
      const { changes, keys } = prev ? diff(prev, body) : { changes: [], keys: [] }
      saveSnapshot(snapshot(body))
      emit({
        data: body,
        error: null,
        checkedAt: Date.now(),
        // keep the last list of changes on screen until something new moves
        changes: changes.length ? changes : state.changes,
        changedKeys: keys,
      })
    })
    .catch((e: unknown) => emit({ error: e instanceof Error ? e.message : 'Could not reach Meta', checkedAt: Date.now() }))
    .finally(() => {
      inflight = null
      emit({ loading: false })
    })
  return inflight
}

let started = false
function start() {
  if (started) return
  started = true
  refreshMeta()
  window.setInterval(() => document.visibilityState === 'visible' && refreshMeta(), POLL_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (!state.checkedAt || Date.now() - state.checkedAt > 60_000)) refreshMeta()
  })
}

export function useMeta(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/* ---------- Marketing, derived from live data ---------- */

export function marketingStatus(d: MetaOk): { status: Status; headline: string } {
  if (d.running.campaigns === 0) {
    return { status: 'warn', headline: d.lastSpendDate ? `No ads running since ${shortDate(d.lastSpendDate)}` : 'No ads running' }
  }
  const now = leadCost(d.thisMonth)
  const before = leadCost(d.lastMonth)
  if (now && before && now > before * 1.25) return { status: 'warn', headline: 'Cost per lead rising' }
  return { status: 'ok', headline: `${d.running.campaigns} campaign${d.running.campaigns > 1 ? 's' : ''} live` }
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
  const out: Alert[] = []
  if (d.running.campaigns === 0) {
    out.push({
      id: 'meta-none-running',
      team: 'marketing',
      level: 'warn',
      text: d.lastSpendDate ? `No Meta ads running since ${shortDate(d.lastSpendDate)}` : 'No Meta ads running',
      ago: d.lastSpendDate ? ago(`${d.lastSpendDate}T23:59:00+05:30`) : '',
    })
  }
  const now = leadCost(d.thisMonth)
  const before = leadCost(d.lastMonth)
  if (now && before && now > before * 1.25) {
    out.push({ id: 'meta-cpl', team: 'marketing', level: 'warn', text: `Cost per lead ${rupees(now)}, was ${rupees(before)}`, ago: 'this month' })
  }
  return out
}
