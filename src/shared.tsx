import { useSyncExternalStore } from 'react'
import {
  Code2,
  Database,
  Map,
  Megaphone,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { ALERTS, TEAMS, type Alert, type Status, type Team, type TeamId } from './data'
import { googleAlerts, useGoogle } from './google'
import { liveMarketingAlerts, liveMarketingTeam, useMeta } from './meta'
import { liveBizAlerts, liveFinanceTeam, liveSalesTeam, useBusiness } from './business'
import { liveZohoAlerts, useZoho, withZoho } from './zoho'

// sheets Microsoft would not open: name each one and where it lives, so the admin knows what to unlock
export function BlockedSheets({ sheets, only }: { sheets?: { key: string; name: string; url: string; where: string; error: string }[]; only?: string[] }) {
  const list = (sheets ?? []).filter((x) => !only || only.includes(x.key))
  if (!list.length) return null
  return (
    <div className="notice is-warn" role="alert">
      <strong>{list.length === 1 ? 'One sheet is blocked' : `${list.length} sheets are blocked`}, so the numbers from it are missing.</strong>
      <ul className="blocked-list">
        {list.map((x) => (
          <li key={x.key}>
            <a href={x.url} target="_blank" rel="noreferrer">{x.name}</a> in {x.where}: {x.error}
          </li>
        ))}
      </ul>
      Ask your Microsoft 365 admin to unlock that site, or move the file to a shared site.
    </div>
  )
}

export const LOGO_SRC = '/konu-logo.png'

export const ICONS: Record<TeamId, LucideIcon> = {
  sales: TrendingUp,
  marketing: Megaphone,
  finance: Wallet,
  tech: Code2,
  data: Database,
  gis: Map,
}

export const STATUS_WORD: Record<Status, string> = { ok: 'On track', warn: 'Watch', bad: 'Act now', soon: 'Coming soon' }

export const teamById = (id: TeamId) => TEAMS.find((t) => t.id === id) as Team

/* Teams and alerts with live sources swapped in. Marketing comes from Meta Ads and Google Ads;
   while it loads or fails it says so, and never falls back to sample numbers. */
export function useLiveTeams(): { teams: Team[]; alerts: Alert[] } {
  const meta = useMeta()
  const google = useGoogle()
  const biz = useBusiness()
  const zoho = useZoho()
  const pending = (t: Team, failed: boolean, what: string): Team => ({
    ...t,
    live: true,
    status: 'warn' as Status,
    headline: failed ? `${what} unavailable` : `Loading ${what}`,
    metrics: t.metrics.slice(0, 4).map((m) => ({ label: m.label, value: '—' })),
  })
  const zohoAlerts = [
    ...(zoho.data ? liveZohoAlerts(zoho.data) : []),
    ...(zoho.error ? [{ id: 'zoho-error', team: 'sales' as TeamId, level: 'warn' as const, text: 'Zoho CRM could not load', ago: 'just now', source: 'Zoho CRM' }] : []),
  ]
  const teams = TEAMS.map((t) => {
    if (t.id === 'sales' && biz.data && zoho.data) return withZoho(liveSalesTeam(t, biz.data), zoho.data, zohoAlerts)
    if (t.id === 'marketing') {
      const team = meta.data ? liveMarketingTeam(t, meta.data) : pending(t, !!meta.error, 'Meta data')
      // a worse Google alert leads; otherwise Meta's own status stands
      const g = google.ads ? googleAlerts(google.ads) : []
      const worst = g.find((a) => a.level === 'bad') ?? g[0]
      return worst && meta.data && team.status !== 'bad' && (team.status === 'ok' || worst.level === 'bad') ? { ...team, status: worst.level, headline: worst.text } : team
    }
    if (t.id === 'sales') return biz.data ? liveSalesTeam(t, biz.data) : pending(t, !!biz.error, 'sheet data')
    if (t.id === 'finance') return biz.data ? liveFinanceTeam(t, biz.data) : pending(t, !!biz.error, 'sheet data')
    // snapshot teams: an open Act now alert always shows on the team, whatever status src/data.ts gives it
    return ALERTS.some((x) => x.team === t.id && x.level === 'bad') ? { ...t, status: 'bad' as Status } : t
  })
  const LIVE: TeamId[] = ['marketing', 'sales', 'finance']
  const alerts = [
    ...(meta.data ? liveMarketingAlerts(meta.data) : []),
    ...(meta.error ? [{ id: 'meta-error', team: 'marketing' as TeamId, level: 'warn' as const, text: 'Meta Ads data could not load', ago: 'just now', source: 'Meta Ads' }] : []),
    ...(google.ads ? googleAlerts(google.ads) : []),
    ...(google.error ? [{ id: 'google-error', team: 'marketing' as TeamId, level: 'warn' as const, text: 'Google Ads data could not load', ago: 'just now', source: 'Google Ads' }] : []),
    ...(biz.data ? liveBizAlerts(biz.data) : []),
    ...(biz.error ? [{ id: 'biz-error', team: 'sales' as TeamId, level: 'warn' as const, text: 'Sales sheets could not load', ago: 'just now', source: 'Team sheets' }] : []),
    ...zohoAlerts,
    ...ALERTS.filter((a) => !LIVE.includes(a.team)),
  ]
  return { teams, alerts }
}
/* Every chart names the input it is read from */
export function ChartSource({ from, detail }: { from: string; detail?: string }) {
  return (
    <p className="chart-src">
      <span className="chart-src-k">Source</span>
      <span>
        {from}
        {detail && <span className="muted"> · {detail}</span>}
      </span>
    </p>
  )
}

export const teamLabel = (t: Team) => (t.group ? `${t.name} (${t.group})` : t.name)

/* ---------- formatting ---------- */

export const inr = new Intl.NumberFormat('en-IN')

// One money style everywhere: ₹4.22 Cr · ₹6.40 L · ₹5,274 (same as compactRupees in meta.ts)
export function formatInr(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`
  return `₹${inr.format(Math.round(n))}`
}

/* ---------- hash router: #/  #/overview  #/team/sales ---------- */

export type Route = { page: 'home' } | { page: 'files' } | { page: 'agents' } | { page: 'agentmap'; area?: string } | { page: 'team'; id: TeamId }

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/')
  // the old Overview merged into Today; its links still land there
  if (parts[0] === 'files') return { page: 'files' }
  if (parts[0] === 'agents' && parts[1] === 'map') return { page: 'agentmap', area: parts[2] ? decodeURIComponent(parts[2]) : undefined }
  if (parts[0] === 'agents') return { page: 'agents' }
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
  files: '#/files',
  agents: '#/agents',
  agentMap: (area?: string) => (area ? `#/agents/map/${encodeURIComponent(area)}` : '#/agents/map'),
  team: (id: TeamId) => `#/team/${id}`,
}

export function go(to: string) {
  window.location.hash = to.slice(1)
}
