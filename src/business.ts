import { useEffect, useSyncExternalStore } from 'react'
import type { Business, Stage } from '../api/excel'
import type { Alert, Metric, Status, Team } from './data'
import { ago, compactRupees, count, rupees, type Change } from './meta'
import { apiFetch } from './session'

export type BizOk = Extract<Business, { ok: true }>

type State = {
  data: BizOk | null
  error: string | null
  loading: boolean
  checkedAt: number | null
  changes: Change[]
  changedKeys: string[]
}

const POLL_MS = 3 * 60_000
const STORE_KEY = 'konu.biz.snapshot.v1'

let state: State = { data: null, error: null, loading: false, checkedAt: null, changes: [], changedKeys: [] }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

/* ---------- what moved since the last check ---------- */

type Snapshot = {
  pipeline: number
  stages: Partial<Record<Stage, number>>
  overdue: number
  adLeads: number
  followed: number
  deals: number
  dealValue: number
  received: number
  files: Record<string, string | null>
}

function snapshot(d: BizOk): Snapshot {
  return {
    pipeline: d.sales.pipeline.total,
    stages: Object.fromEntries(d.sales.pipeline.stages.map((s) => [s.stage, s.count])),
    overdue: d.sales.leads.followUps.overdue,
    adLeads: d.sales.campaigns.total,
    followed: d.sales.campaigns.followedUp,
    deals: d.finance.closures.deals,
    dealValue: d.finance.closures.dealValue,
    received: d.finance.closures.received,
    files: Object.fromEntries(d.sources.map((s) => [s.key, s.lastModified])),
  }
}

function diff(prev: Snapshot, d: BizOk): { changes: Change[]; keys: string[] } {
  const now = snapshot(d)
  const changes: Change[] = []
  const keys: string[] = []
  const signed = (n: number) => `${n > 0 ? '+' : '−'}${count(Math.abs(n))}`
  if (now.pipeline !== prev.pipeline) {
    changes.push({ key: 'pipeline', text: `${signed(now.pipeline - prev.pipeline)} active leads`, tone: now.pipeline > prev.pipeline ? 'up' : 'down' })
    keys.push('pipeline')
  }
  for (const st of ['Site visit', 'Negotiation', 'Closed'] as Stage[]) {
    const delta = (now.stages[st] ?? 0) - (prev.stages[st] ?? 0)
    if (delta > 0) {
      changes.push({ key: `stage-${st}`, text: `${delta} moved to ${st}`, tone: 'up' })
      keys.push('stages')
    }
  }
  if (now.overdue !== prev.overdue) {
    changes.push({ key: 'overdue', text: `Overdue follow-ups ${signed(now.overdue - prev.overdue)}`, tone: now.overdue > prev.overdue ? 'down' : 'up' })
    keys.push('overdue')
  }
  if (now.adLeads !== prev.adLeads) {
    changes.push({ key: 'adleads', text: `${signed(now.adLeads - prev.adLeads)} ad leads in the sheets`, tone: 'info' })
    keys.push('adleads')
  }
  if (now.followed > prev.followed) {
    changes.push({ key: 'followed', text: `${now.followed - prev.followed} more ad leads followed up`, tone: 'up' })
    keys.push('followed')
  }
  if (now.deals !== prev.deals || Math.abs(now.dealValue - prev.dealValue) >= 1) {
    changes.push({ key: 'deals', text: `Closed deal value ${now.dealValue >= prev.dealValue ? '+' : '−'}${compactRupees(Math.abs(now.dealValue - prev.dealValue))}`, tone: now.dealValue >= prev.dealValue ? 'up' : 'down' })
    keys.push('deals')
  }
  if (now.received > prev.received) {
    changes.push({ key: 'received', text: `${rupees(now.received - prev.received)} payment received`, tone: 'up' })
    keys.push('received')
  }
  const edited = d.sources.filter((s) => s.lastModified && prev.files[s.key] && s.lastModified > (prev.files[s.key] ?? ''))
  if (edited.length) {
    changes.push({ key: 'edited', text: `${edited.map((s) => s.name).join(', ')} edited`, tone: 'info' })
    keys.push('sources')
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
    /* private mode */
  }
}

/* ---------- fetching ---------- */

let inflight: Promise<void> | null = null

export function refreshBusiness(force = false) {
  if (inflight) return inflight
  emit({ loading: true })
  inflight = apiFetch(`/api/excel?business=1${force ? '&fresh=1' : ''}`)
    .then(async (r) => {
      const body = (await r.json().catch(() => null)) as Business | null
      if (!body) throw new Error(`Server returned ${r.status}`)
      if (!body.ok) throw new Error(body.error)
      const prev = state.data ? snapshot(state.data) : readSnapshot()
      const { changes, keys } = prev ? diff(prev, body) : { changes: [], keys: [] }
      saveSnapshot(snapshot(body))
      emit({ data: body, error: null, checkedAt: Date.now(), changes: changes.length ? changes : state.changes, changedKeys: keys })
    })
    .catch((e: unknown) => emit({ error: e instanceof Error ? e.message : 'Could not reach SharePoint', checkedAt: Date.now() }))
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
  refreshBusiness()
  window.setInterval(() => document.visibilityState === 'visible' && refreshBusiness(), POLL_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (!state.checkedAt || Date.now() - state.checkedAt > 60_000)) refreshBusiness()
  })
}

export function useBusiness(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/* ---------- Sales and Finance teams for the ring, previews and Overview ---------- */

function statusFrom(d: BizOk, team: 'sales' | 'finance', fallback: string): { status: Status; headline: string } {
  const list = d.alerts.filter((a) => a.team === team)
  const worst = list.find((a) => a.level === 'bad') ?? list[0]
  return worst ? { status: worst.level, headline: worst.text } : { status: 'ok', headline: fallback }
}

export function liveSalesTeam(base: Team, d: BizOk): Team {
  const s = d.sales
  const pct = s.campaigns.total ? Math.round((s.campaigns.followedUp / s.campaigns.total) * 100) : 0
  const metrics: Metric[] = [
    { label: 'Active leads', value: count(s.pipeline.total), note: `${s.pipeline.stages.find((x) => x.stage === 'Site visit')?.count ?? 0} at site visit` },
    {
      label: 'Follow-ups overdue',
      value: count(s.leads.followUps.overdue),
      note: `${s.leads.followUps.today} due today`,
      status: s.leads.followUps.overdue > 0 ? 'warn' : 'ok',
    },
    { label: 'Ad leads followed up', value: `${pct}%`, note: `${count(s.campaigns.followedUp)} of ${count(s.campaigns.total)}`, status: pct >= 60 ? 'ok' : 'warn' },
    { label: 'Expected revenue', value: compactRupees(s.leads.expectedRevenue), note: 'Open leads, from the sheet' },
  ]
  return { ...base, ...statusFrom(d, 'sales', `${count(s.pipeline.total)} active leads`), metrics, live: true }
}

export function liveFinanceTeam(base: Team, d: BizOk): Team {
  const c = d.finance.closures
  const pending = c.commission - c.received
  const metrics: Metric[] = [
    { label: 'Closed deal value', value: compactRupees(c.dealValue), note: `${c.deals} deal${c.deals === 1 ? '' : 's'}` },
    { label: 'Konu commission', value: compactRupees(c.commission), note: `${compactRupees(c.received)} received` },
    { label: 'Pending to collect', value: compactRupees(pending), status: pending > 0 ? 'warn' : 'ok', note: `${c.deals - c.paid} payment${c.deals - c.paid === 1 ? '' : 's'} open` },
    { label: 'Ad budget this month', value: compactRupees(d.finance.adPlan.total), note: 'Planned, incl. GST' },
  ]
  return { ...base, ...statusFrom(d, 'finance', 'Collections on track'), metrics, live: true }
}

export function liveBizAlerts(d: BizOk): Alert[] {
  return d.alerts.map((a) => ({ id: `biz-${a.id}`, team: a.team, level: a.level, text: a.text, ago: ago(a.since), source: 'Team sheets', since: a.since }))
}
