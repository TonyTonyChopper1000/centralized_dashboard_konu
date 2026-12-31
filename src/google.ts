/* Google Ads, read through api/google.ts. Google counts "conversions" (whatever the account marks as one: a form,
   a call), which is not the same thing as a Meta lead, so the two are shown side by side and never added up. */
import type { GSum, GoogleSummary } from '../api/google'
import type { DayPoint } from '../api/meta'
import type { Alert } from './data'
import { createLive } from './live'
import { ago, count, rupees } from './meta'

export type GoogleOk = Extract<GoogleSummary, { ok: true; connected: true }>

const live = createLive<GoogleSummary, object>({ path: '/api/google', name: 'Google Ads', poll: 5 * 60_000, empty: {}, onRead: () => ({}) })
export const refreshGoogle = live.refresh
export function useGoogle() {
  const s = live.useLive()
  return { ...s, ads: s.data?.connected ? s.data : null, off: s.data && !s.data.connected ? s.data : null }
}

export const moneyIn = (currency: string) => (n: number) =>
  currency === 'INR' ? rupees(n) : new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
// Google can credit part of a conversion to an ad, so 12.5 is a real figure
export const conv = (n: number) => (Number.isInteger(n) ? count(n) : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(n))

const HIRING = 'Hiring'
type Total = GSum & { bizSpend: number; bizConversions: number } // biz: without hiring ads, as for Meta
const sumDays = (days: GoogleOk['days'], project: string | null): Total => {
  const t: Total = { spend: 0, impressions: 0, clicks: 0, conversions: 0, bizSpend: 0, bizConversions: 0 }
  for (const d of days)
    for (const [name, x] of Object.entries(d.byProject)) {
      if (project && name !== project) continue
      t.spend += x.spend
      t.impressions += x.impressions
      t.clicks += x.clicks
      t.conversions += x.conversions
      if (name === HIRING && !project) continue
      t.bizSpend += x.spend
      t.bizConversions += x.conversions
    }
  return t
}
export const costPer = (t: Total) => (t.bizConversions > 0 ? t.bizSpend / t.bizConversions : null)

export function scopeGoogle(d: GoogleOk, days: 7 | 30 | 90, project: string | null) {
  const campaigns = d.campaigns.filter((c) => !project || c.project === project)
  const live = campaigns.filter((c) => c.running)
  const range = d.days.slice(-days)
  // the day chart speaks of spend and leads; here a "lead" is a conversion
  const daily: DayPoint[] = range.map((x) => {
    const all = Object.entries(x.byProject).filter(([name]) => !project || name === project)
    return {
      date: x.date,
      spend: all.reduce((t, [, v]) => t + v.spend, 0),
      leads: all.reduce((t, [, v]) => t + v.conversions, 0),
      hiring: 0,
      byProject: Object.fromEntries(all.map(([name, v]) => [name, { spend: v.spend, leads: v.conversions }])),
    }
  })
  const spent = new Map<string, number>()
  for (const x of daily) for (const [name, v] of Object.entries(x.byProject)) spent.set(name, (spent.get(name) ?? 0) + v.spend)
  return {
    now: sumDays(range, project),
    before: sumDays(d.days.slice(-days * 2, -days), project),
    daily,
    projects: [...spent].filter(([name, s]) => s > 0 && name !== 'Other').sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name),
    campaigns,
    running: project
      ? { campaigns: live.length, total: campaigns.length, dailyBudget: live.reduce((t, c) => t + c.dailyBudget, 0) }
      : d.running,
  }
}

export const googleProjects = (d: GoogleOk) => {
  const names = new Set<string>()
  for (const x of d.days.slice(-90)) for (const [name, v] of Object.entries(x.byProject)) if (v.spend > 0) names.add(name)
  return [...names]
}

export const googleAlerts = (d: GoogleOk): Alert[] =>
  d.alerts.map((a) => ({ id: `google-${a.id}`, team: 'marketing', level: a.level, text: a.text, ago: ago(a.since), source: 'Google Ads', since: a.since }))
