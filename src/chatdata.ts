/* What Chat sends to Claude: the numbers the dashboard has loaded, as they are on screen.
   Totals only. The CRM and sheet reads already hold no client names, phones or e-mails, and the agent
   list goes as counts, never names. Built when a chat starts, and again once it is 30 minutes old. */
import type { Alert, Team } from './data'
import type { GoogleSummary } from '../api/google'
import { apiFetch } from './session'
import * as inv from './datainv'
import * as gis from './gis'
import * as tech from './tech'

type Live<T> = { data: T | null; error: string | null; checkedAt: number | null }
const live = <T,>(name: string, s: Live<T>) => ({
  source: name,
  status: s.data ? 'loaded' : s.error ? `failed: ${s.error}` : 'still loading',
  readAt: s.checkedAt ? new Date(s.checkedAt).toISOString() : null,
  data: s.data,
})

const counts = <K extends string>(m: Map<K, number>, label?: Record<string, string>) => Object.fromEntries([...m].map(([k, v]) => [label?.[k] ?? k, v]))

export async function dashboardSnapshot(input: { teams: Team[]; alerts: Alert[]; meta: Live<unknown>; google: Live<GoogleSummary>; biz: Live<unknown>; zoho: Live<unknown> }) {
  const [social, ag, av] = await Promise.all([
    apiFetch('/api/social')
      .then((r) => (r.ok ? r.json() : { ok: false, error: `Server returned ${r.status}` }))
      .catch(() => ({ ok: false, error: 'Could not reach the social media check' })),
    import('./agents'),
    import('./agentview'),
  ])
  return {
    today: {
      teams: input.teams.map((t) => ({ team: t.name, status: t.status === 'bad' ? 'Act now' : t.status === 'warn' ? 'Watch' : 'On track', headline: t.headline, live: !!t.live, numbers: t.metrics })),
      openAlerts: input.alerts.map((a) => ({ team: a.team, level: a.level === 'bad' ? 'Act now' : 'Watch', text: a.text, when: a.ago, source: a.source })),
    },
    sales: live('Zoho CRM (live)', input.zoho),
    sheets: live('Team sheets in SharePoint: sales and finance (live)', input.biz),
    marketing: live('Meta Ads (live)', input.meta),
    // months and campaigns are enough to answer from; the 180 single days are left out
    googleAds: live('Google Ads (live)', { ...input.google, data: input.google.data && 'days' in input.google.data ? { ...input.google.data, days: undefined } : input.google.data }),
    social: { source: 'Facebook, Instagram, YouTube, LinkedIn, X (live, last 30 days)', data: social },
    agents: {
      source: `${ag.AGENTS_SOURCE}, snapshot ${ag.AGENTS_AS_OF}, not verified`,
      rowsInSheet: ag.RAW_ROWS,
      formReplies: ag.FORM,
      totals: av.SUM,
      byKind: counts(av.BY_GROUP, av.GROUP_LABEL),
      byStatus: counts(av.BY_STATUS, av.STATUS_LABEL),
      byArea: Object.fromEntries([...av.BY_AREA].map(([k, v]) => [av.areaName(k), v])),
    },
    data: {
      source: `${inv.DATA_SOURCE}, ${inv.DATA_DETAIL}`,
      totals: inv.INV,
      sources: inv.SOURCES,
      khata: inv.KHATA,
      hmda: inv.HMDA,
      tgracFolders: inv.TGRAC_FOLDERS,
      bhuBharati: inv.BHU,
      notCollected: inv.NOT_COLLECTED,
      unfinished: inv.UNFINISHED,
      caveats: inv.CAVEATS,
    },
    gis: { source: `${gis.GIS_SOURCE}, ${gis.GIS_DETAIL}`, sets: gis.SETS, totals: gis.GIS_TOTALS, districts: gis.DISTRICTS, done: gis.DONE, missing: gis.MISSING },
    tech: {
      source: `${tech.TECH_SOURCE}, ${tech.TECH_DETAIL}`,
      scrape: tech.SCRAPE,
      portals: tech.PORTALS,
      bedrooms: tech.BHK,
      constructionStage: tech.STATUS,
      furnishing: tech.FURNISHING,
      facing: tech.FACING,
      fieldReadiness: tech.FIELDS,
      fixes: tech.FIXES,
    },
  }
}

export function todayLabel(now = new Date()) {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(now) + ' IST'
}
