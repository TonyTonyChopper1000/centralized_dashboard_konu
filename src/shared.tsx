import { useEffect, useSyncExternalStore } from 'react'
import {
  Code2,
  Database,
  Map,
  Megaphone,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { ALERTS, HOURLY, SOURCES, TEAMS, type Alert, type Status, type Team, type TeamId } from './data'
import { liveMarketingAlerts, liveMarketingTeam, useMeta } from './meta'
import { liveBizAlerts, liveFinanceTeam, liveSalesTeam, useBusiness } from './business'

export const LOGO_SRC = '/konu-logo.png'

export const ICONS: Record<TeamId, LucideIcon> = {
  sales: TrendingUp,
  marketing: Megaphone,
  finance: Wallet,
  tech: Code2,
  data: Database,
  gis: Map,
}

export const STATUS_WORD: Record<Status, string> = { ok: 'On track', warn: 'Watch', bad: 'Act now' }

export const teamById = (id: TeamId) => TEAMS.find((t) => t.id === id) as Team

/* Teams and alerts with live sources swapped in. Marketing comes from Meta Ads;
   while it loads or fails it says so, and never falls back to sample numbers. */
export function useLiveTeams(): { teams: Team[]; alerts: Alert[] } {
  const meta = useMeta()
  const biz = useBusiness()
  const pending = (t: Team, failed: boolean, what: string): Team => ({
    ...t,
    live: true,
    status: 'warn' as Status,
    headline: failed ? `${what} unavailable` : `Loading ${what}`,
    metrics: t.metrics.slice(0, 4).map((m) => ({ label: m.label, value: '—' })),
  })
  const teams = TEAMS.map((t) => {
    if (t.id === 'marketing') return meta.data ? liveMarketingTeam(t, meta.data) : pending(t, !!meta.error, 'Meta data')
    if (t.id === 'sales') return biz.data ? liveSalesTeam(t, biz.data) : pending(t, !!biz.error, 'sheet data')
    if (t.id === 'finance') return biz.data ? liveFinanceTeam(t, biz.data) : pending(t, !!biz.error, 'sheet data')
    return t
  })
  const LIVE: TeamId[] = ['marketing', 'sales', 'finance']
  const alerts = [
    ...(meta.data ? liveMarketingAlerts(meta.data) : []),
    ...(meta.error ? [{ id: 'meta-error', team: 'marketing' as TeamId, level: 'warn' as const, text: 'Meta Ads data could not load', ago: 'just now' }] : []),
    ...(biz.data ? liveBizAlerts(biz.data) : []),
    ...(biz.error ? [{ id: 'biz-error', team: 'sales' as TeamId, level: 'warn' as const, text: 'Sales sheets could not load', ago: 'just now' }] : []),
    ...ALERTS.filter((a) => !LIVE.includes(a.team)),
  ]
  return { teams, alerts }
}
export const teamLabel = (t: Team) => (t.group ? `${t.name} (${t.group})` : t.name)

/* ---------- formatting ---------- */

export const inr = new Intl.NumberFormat('en-IN')

export function formatInr(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`
  return `₹${inr.format(Math.round(n))}`
}

/* ---------- hash router: #/  #/overview  #/team/sales ---------- */

export type Route = { page: 'home' } | { page: 'overview' } | { page: 'team'; id: TeamId }

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/')
  if (parts[0] === 'overview') return { page: 'overview' }
  if (parts[0] === 'team' && TEAMS.some((t) => t.id === parts[1])) return { page: 'team', id: parts[1] as TeamId }
  return { page: 'home' }
}

const subscribeHash = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash)
  return parse(hash)
}

export const href = {
  home: '#/',
  overview: '#/overview',
  team: (id: TeamId) => `#/team/${id}`,
}

export function go(to: string) {
  window.location.hash = to.slice(1)
  window.scrollTo({ top: 0 })
}

/* ---------- live sample feed (one shared ticker, keeps counting across pages) ---------- */

let rows = SOURCES.map((s) => s.rows)
const listeners = new Set<() => void>()
let timer: number | undefined

function start() {
  if (timer) return
  timer = window.setInterval(() => {
    rows = rows.map((r, i) => r + Math.round(SOURCES[i].rate * (0.6 + Math.random() * 0.8)))
    listeners.forEach((l) => l())
  }, 2500)
}

export function useLiveRows() {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => rows,
  )
}

/* ---------- small shared views ---------- */

export function HourlyBars() {
  const peak = Math.max(...HOURLY)
  return (
    <>
      <div className="bars" role="img" aria-label="Rows collected per hour, last 24 hours">
        {HOURLY.map((h, i) => (
          <span key={i} className="bar" style={{ height: `${(h / peak) * 100}%` }} />
        ))}
      </div>
      <div className="bars-axis muted">
        <span>24 h ago</span>
        <span>Now</span>
      </div>
    </>
  )
}

export function SourceList() {
  const live = useLiveRows()
  return (
    <ul className="sources">
      {SOURCES.map((s, i) => (
        <li key={s.id} className="source">
          <span className={`dot is-${s.status}`} aria-hidden />
          <div className="source-name">
            <p>{s.name}</p>
            <p className="muted">
              {s.columns} columns · {s.lastRun}
            </p>
          </div>
          <p className="num source-rows">{inr.format(live[i])}</p>
        </li>
      ))}
    </ul>
  )
}
