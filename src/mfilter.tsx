/* Marketing filters: a date range and a project at the top of the page, and the Meta data scoped to them.
   Everything is cut from what api/meta.ts already returns (90 days of daily spend and leads per project,
   30 days per campaign), with the same rules the server uses: hiring spend and applicants are kept apart
   from business leads, weeks start on Monday. No figure is estimated. */
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { DayPoint, WeekPoint } from '../api/meta'
import type { MetaOk } from './meta'

export type MRange = 7 | 30 | 90
export type MFilter = { days: MRange; project: string | null }
export const M_DEFAULT: MFilter = { days: 30, project: null }
const KEY = 'konu:mk-filter'
const HIRING = 'Hiring'

const r2 = (n: number) => Math.round(n * 100) / 100

export function useMarketingFilter() {
  const [f, setF] = useState<MFilter>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as MFilter | null
      if (v && [7, 30, 90].includes(v.days)) return { days: v.days, project: v.project ?? null }
    } catch {
      /* a broken saved filter just falls back to the default */
    }
    return M_DEFAULT
  })
  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(f))
  }, [f])
  return [f, setF] as const
}

export const rangeLabel = (days: MRange) => `Last ${days} days`
export const scopeLabel = (f: MFilter) => `${rangeLabel(f.days)}${f.project ? ` · ${f.project}` : ''}`

// projects that spent anything in the 90 days Meta returns, biggest first
export function projectsOf(d: MetaOk) {
  const spend = new Map<string, number>()
  for (const day of d.daily) for (const [k, v] of Object.entries(day.byProject)) spend.set(k, (spend.get(k) ?? 0) + v.spend)
  for (const c of d.campaigns) if (c.running && !spend.has(c.project)) spend.set(c.project, 0)
  return [...spend.entries()]
    .filter(([, s]) => s > 0)
    .sort((a, b) => (a[0] === HIRING ? 1 : 0) - (b[0] === HIRING ? 1 : 0) || b[1] - a[1])
    .map(([k]) => k)
}

type Sum = { spend: number; hiringSpend: number; leads: number; hiring: number }
const sumDays = (days: DayPoint[]): Sum =>
  days.reduce(
    (t, p) => ({
      spend: r2(t.spend + p.spend),
      hiringSpend: r2(t.hiringSpend + (p.byProject[HIRING]?.spend ?? 0)),
      leads: t.leads + p.leads,
      hiring: t.hiring + p.hiring,
    }),
    { spend: 0, hiringSpend: 0, leads: 0, hiring: 0 },
  )

// one day seen through one project: its spend and leads, and applicants only for the hiring ads
const dayFor = (p: DayPoint, project: string | null): DayPoint => {
  if (!project) return p
  const bp = p.byProject[project] ?? { spend: 0, leads: 0 }
  return { date: p.date, spend: bp.spend, leads: project === HIRING ? 0 : bp.leads, hiring: project === HIRING ? p.hiring : 0, byProject: { [project]: bp } }
}

const mondayOf = (date: string) => {
  const dt = new Date(`${date}T00:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7))
  return dt.toISOString().slice(0, 10)
}

// the server's weekly rule (Monday weeks, business spend and leads only), applied to the scoped days
function weeksOf(days: DayPoint[]): WeekPoint[] {
  const weeks = new Map<string, WeekPoint>()
  for (const p of days) {
    const wk = mondayOf(p.date)
    const w = weeks.get(wk) ?? { week: wk, spend: 0, leads: 0 }
    w.spend = r2(w.spend + p.spend - (p.byProject[HIRING]?.spend ?? 0))
    w.leads += p.leads
    weeks.set(wk, w)
  }
  return [...weeks.values()]
}

export type Scoped = {
  v: MetaOk // the data, cut to the filter
  now: Sum // totals in the range
  before: Sum | null // the same number of days just before, when Meta returned them
  campaignDays: number // per-campaign series only go back 30 days
  funnelSpend: number // spend of the campaigns in the funnel, last 30 days
  running: { campaigns: number; total: number; dailyBudget: number }
}

export function scopeMeta(d: MetaOk, f: MFilter): Scoped {
  const p = f.project
  const all = d.daily.map((x) => dayFor(x, p))
  const days = all.slice(-f.days)
  const before = all.length >= f.days * 2 ? sumDays(all.slice(-f.days * 2, -f.days)) : null
  const inProject = <T extends { project: string; hiring: boolean }>(c: T) => (p ? c.project === p : true)
  const campaigns = d.campaigns.filter(inProject)
  const campaignDays = Math.min(f.days, d.campaignDaily.days.length)
  const cut = <T,>(xs: T[]) => xs.slice(-campaignDays)

  // project cards: at 30 days the server's own (per campaign); otherwise spend and leads in the range from the daily series
  const names = new Set<string>()
  for (const x of days) for (const k of Object.keys(x.byProject)) names.add(k)
  for (const c of campaigns) if (c.running) names.add(c.project)
  const projects =
    f.days === 30
      ? d.projects.filter((x) => !p || x.name === p)
      : [...names]
          .filter((n) => !p || n === p)
          .map((name) => {
            const hiring = name === HIRING
            const spend = r2(days.reduce((t, x) => t + (x.byProject[name]?.spend ?? 0), 0))
            const leads = hiring ? days.reduce((t, x) => t + x.hiring, 0) : days.reduce((t, x) => t + (x.byProject[name]?.leads ?? 0), 0)
            return { name, spend30: spend, leads30: leads, running: d.campaigns.some((c) => c.project === name && c.running), hiring }
          })
          .filter((x) => x.spend30 > 0 || x.running)
          .sort((a, b) => b.spend30 - a.spend30)

  // seen to lead: with all projects it stays the server's figure (this month, business ads); for one project
  // it is that project's campaigns, and Meta gives views and clicks per campaign for the last 30 days only
  const fun = campaigns.filter((c) => !c.hiring || p === HIRING)
  const funnel = p
    ? {
        seen: fun.reduce((t, c) => t + (c.impressions30 ?? 0), 0),
        clicks: fun.reduce((t, c) => t + (c.clicks30 ?? 0), 0),
        leads: fun.reduce((t, c) => t + c.leads30, 0),
      }
    : d.funnel
  const funnelSpend = p ? r2(fun.reduce((t, c) => t + c.spend30, 0)) : r2(d.thisMonth.spend - d.thisMonth.hiringSpend)

  const monthly = p
    ? d.monthly.map((m) => {
        const bp = m.byProject[p] ?? { spend: 0, leads: 0 }
        return { ...m, spend: bp.spend, leads: p === HIRING ? 0 : bp.leads, hiring: p === HIRING ? m.hiring : 0, hiringSpend: p === HIRING ? bp.spend : 0, byProject: { [p]: bp } }
      })
    : d.monthly

  const v: MetaOk = {
    ...d,
    daily: days,
    weekly: !p && f.days === 90 ? d.weekly : weeksOf(all).filter((w) => days.length > 0 && w.week >= mondayOf(days[0].date)),
    chartProjects: p ? (d.chartProjects.includes(p) || p === HIRING ? [p] : []) : d.chartProjects,
    campaigns,
    campaignDaily: {
      days: cut(d.campaignDaily.days),
      campaigns: d.campaignDaily.campaigns.filter(inProject).map((c) => ({ ...c, spend: cut(c.spend), engagement: cut(c.engagement), leads: cut(c.leads) })),
    },
    projects,
    funnel,
    monthly,
  }
  const runningNow = campaigns.filter((c) => c.running)
  return {
    v,
    funnelSpend,
    now: sumDays(days),
    before,
    campaignDays,
    running: {
      campaigns: p ? runningNow.length : d.running.campaigns,
      total: p ? campaigns.length : d.totalCampaigns,
      dailyBudget: p ? r2(runningNow.reduce((t, c) => t + c.dailyBudget, 0)) : d.running.dailyBudget,
    },
  }
}

/* ---------- the bar at the top of the page ---------- */

export function FilterBar({ f, setF, projects }: { f: MFilter; setF: (f: MFilter) => void; projects: string[] }) {
  const changed = f.days !== M_DEFAULT.days || f.project !== M_DEFAULT.project
  return (
    <section className="fbar" aria-label="Filter this page">
      <div className="fbar-in">
        <div className="seg seg-sm" role="radiogroup" aria-label="Date range">
          {([7, 30, 90] as MRange[]).map((n) => (
            <button key={n} role="radio" aria-checked={f.days === n} className="seg-btn" onClick={() => setF({ ...f, days: n })}>
              {n} days
            </button>
          ))}
        </div>
        <div className="fchips fbar-chips" role="radiogroup" aria-label="Project">
          {[null, ...projects].map((name) => (
            <button key={name ?? 'all'} role="radio" aria-checked={f.project === name} className="fchip" onClick={() => setF({ ...f, project: name })}>
              {name ?? 'All projects'}
            </button>
          ))}
        </div>
        {changed && (
          <button className="btn-quiet fbar-reset" onClick={() => setF(M_DEFAULT)}>
            <X size={14} aria-hidden /> Reset
          </button>
        )}
      </div>
      <p className="fbar-note muted" aria-live="polite">
        Showing <strong>the last {f.days} days</strong>, <strong>{f.project ?? 'all projects'}</strong>. Month by month always shows six months; the totals since the start and social media aren’t filtered.
      </p>
    </section>
  )
}
