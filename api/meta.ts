// Meta Ads summary for the Marketing section.
// Runs as a Vercel server function (GET /api/meta) and, in local dev, through the Vite middleware.
// The access token never reaches the browser: only the computed summary is returned.
//
// Env: META_ACCESS_TOKEN (required), META_API_VERSION (default v21.0),
//      META_AD_ACCOUNT_ID (optional; the first ad account the token can see is used otherwise).

type Env = Record<string, string | undefined>
type Action = { action_type: string; value: string }
type InsightRow = {
  campaign_id?: string
  campaign_name?: string
  spend?: string
  impressions?: string
  reach?: string
  clicks?: string
  actions?: Action[]
  date_start: string
  date_stop: string
}
type CampaignRow = {
  id: string
  name: string
  objective?: string
  effective_status: string
  daily_budget?: string
  lifetime_budget?: string
  updated_time?: string
}
type AdSetRow = {
  id: string
  name: string
  campaign_id: string
  effective_status: string
  daily_budget?: string
  lifetime_budget?: string
  updated_time?: string
}

export type DayPoint = { date: string; spend: number; leads: number; hiring: number }
export type MonthPoint = { month: string; spend: number; hiringSpend: number; leads: number; hiring: number }
export type CampaignSummary = {
  id: string
  name: string
  project: string
  goal: string
  hiring: boolean
  running: boolean
  dailyBudget: number
  spend30: number
  leads30: number
  updated: string | null
}
export type ProjectSummary = { name: string; spend30: number; leads30: number; running: boolean; hiring: boolean }
// spend includes hiring ads; hiringSpend is the part spent on recruitment, so cost per lead = (spend - hiringSpend) / leads
export type Totals = { spend: number; hiringSpend: number; impressions: number; reach: number; clicks: number; leads: number; hiring: number }

export type MetaSummary =
  | {
      ok: true
      fetchedAt: string
      apiVersion: string
      account: { id: string; name: string; currency: string; timezone: string }
      lifetime: Totals & { since: string }
      thisMonth: Totals & { from: string; to: string }
      lastMonth: Totals & { from: string; to: string }
      last30: Totals
      daily: DayPoint[]
      monthly: MonthPoint[]
      running: { campaigns: number; adSets: number; dailyBudget: number }
      totalCampaigns: number
      lastSpendDate: string | null
      campaigns: CampaignSummary[]
      projects: ProjectSummary[]
      recentEdits: { name: string; when: string }[]
    }
  | { ok: false; error: string; missing?: string[] }

/* ---------- helpers ---------- */

const num = (s: string | undefined) => (s ? Number(s) || 0 : 0)

// Meta's own "lead" action already merges on-Facebook forms and pixel leads; use it, never sum both.
function leadsOf(actions: Action[] | undefined) {
  if (!actions) return 0
  const a = actions.find((x) => x.action_type === 'lead') ?? actions.find((x) => x.action_type === 'onsite_conversion.lead_grouped')
  return a ? num(a.value) : 0
}

const isHiring = (name: string) => /hiring|recruit|intern/i.test(name)

// Campaign names carry the project; map them to names a CEO recognises.
const PROJECTS: [RegExp, string][] = [
  [/hiring|recruit|intern/i, 'Hiring'],
  [/rainbow|naveen|_rm_/i, 'Rainbow Meadows'],
  [/cyber\s?city/i, 'Cyber City Opus'],
  [/kanakamamidi|open land/i, 'Open Land Chevella'],
  [/fortune/i, 'Fortune Valley'],
  [/my\s?casa/i, 'My Casa'],
  [/my_?\s?secure/i, 'MySecure'],
  [/mango/i, 'Mango Leaf Villa'],
  [/patiganapur/i, 'Patiganapur'],
  [/sai\s?krishna/i, 'Sri Sai Krishna'],
  [/leasing/i, 'Leasing'],
  [/influencer/i, 'Influencer collabs'],
  [/konu/i, 'Konu brand'],
]
const projectOf = (name: string) => PROJECTS.find(([re]) => re.test(name))?.[1] ?? 'Other'

const GOALS: Record<string, string> = {
  OUTCOME_LEADS: 'Leads',
  OUTCOME_AWARENESS: 'Awareness',
  OUTCOME_TRAFFIC: 'Website visits',
  OUTCOME_ENGAGEMENT: 'Engagement',
  OUTCOME_SALES: 'Sales',
  OUTCOME_APP_PROMOTION: 'App installs',
  // older objective codes
  LINK_CLICKS: 'Website visits',
  POST_ENGAGEMENT: 'Engagement',
  PAGE_LIKES: 'Page likes',
  LEAD_GENERATION: 'Leads',
  BRAND_AWARENESS: 'Awareness',
  REACH: 'Awareness',
  VIDEO_VIEWS: 'Video views',
  MESSAGES: 'Messages',
  CONVERSIONS: 'Sales',
}

// Dates in IST, the account's time zone.
function istDate(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)
}
function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
function monthStart(iso: string, back = 0) {
  const d = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - back)
  return d.toISOString().slice(0, 10)
}

function emptyTotals(): Totals {
  return { spend: 0, hiringSpend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, hiring: 0 }
}

/* ---------- Graph API ---------- */

class Graph {
  token: string
  version: string
  constructor(token: string, version: string) {
    this.token = token
    this.version = version
  }

  async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = path.startsWith('https://')
      ? path
      : `https://graph.facebook.com/${this.version}/${path}?${new URLSearchParams(params).toString()}`
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${this.token}` },
      signal: AbortSignal.timeout(15_000),
    })
    const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } }
    if (!res.ok || body.error) {
      const msg = body.error?.message ?? `HTTP ${res.status}`
      throw new Error(`Meta API: ${msg}`)
    }
    return body
  }

  // Follows paging.next until done (max 20 pages as a safety stop).
  async all<T>(path: string, params: Record<string, string>): Promise<T[]> {
    const out: T[] = []
    let page = await this.get<{ data: T[]; paging?: { next?: string } }>(path, { limit: '500', ...params })
    out.push(...page.data)
    for (let i = 0; i < 20 && page.paging?.next; i++) {
      page = await this.get(page.paging.next)
      out.push(...page.data)
    }
    return out
  }
}

/* ---------- summary ---------- */

let cache: { at: number; data: MetaSummary } | null = null
const CACHE_MS = 60_000

export async function getMetaSummary(env: Env, force = false): Promise<MetaSummary> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data

  const token = env.META_ACCESS_TOKEN?.trim()
  const version = env.META_API_VERSION?.trim() || 'v21.0'
  if (!token) return { ok: false, error: 'Meta access token is not set', missing: ['META_ACCESS_TOKEN'] }

  const g = new Graph(token, version)

  try {
    // Ad account: from env, else the first the token can see.
    let accountId = env.META_AD_ACCOUNT_ID?.trim()
    if (!accountId) {
      const accs = await g.get<{ data: { id: string }[] }>('me/adaccounts', { fields: 'id', limit: '5' })
      accountId = accs.data[0]?.id
      if (!accountId) return { ok: false, error: 'The Meta token cannot see any ad account' }
    }
    if (!accountId.startsWith('act_')) accountId = `act_${accountId}`

    const today = istDate()
    const from30 = addDays(today, -29)
    const thisMonthFrom = monthStart(today)
    const lastMonthFrom = monthStart(today, 1)
    const lastMonthTo = addDays(thisMonthFrom, -1)
    const sixMonthsFrom = monthStart(today, 5)
    const range = (since: string, until: string) => JSON.stringify({ since, until })
    const totalsFields = 'spend,impressions,reach,clicks,actions'

    const [account, campaigns, adSets, dailyRows, monthlyRows, life, thisM, lastM, last30] = await Promise.all([
      g.get<{ id: string; name: string; currency: string; timezone_name: string }>(accountId, {
        fields: 'id,name,currency,timezone_name',
      }),
      g.all<CampaignRow>(`${accountId}/campaigns`, {
        fields: 'id,name,objective,effective_status,daily_budget,lifetime_budget,updated_time',
      }),
      g.all<AdSetRow>(`${accountId}/adsets`, {
        fields: 'id,name,campaign_id,effective_status,daily_budget,lifetime_budget,updated_time',
      }),
      g.all<InsightRow>(`${accountId}/insights`, {
        level: 'campaign',
        time_increment: '1',
        time_range: range(from30, today),
        fields: 'campaign_id,campaign_name,spend,actions',
      }),
      g.all<InsightRow>(`${accountId}/insights`, {
        level: 'campaign',
        time_increment: 'monthly',
        time_range: range(sixMonthsFrom, today),
        fields: 'campaign_id,campaign_name,spend,actions',
      }),
      g.all<InsightRow>(`${accountId}/insights`, { date_preset: 'maximum', fields: totalsFields }),
      g.all<InsightRow>(`${accountId}/insights`, { level: 'campaign', time_range: range(thisMonthFrom, today), fields: `campaign_name,${totalsFields}` }),
      g.all<InsightRow>(`${accountId}/insights`, { level: 'campaign', time_range: range(lastMonthFrom, lastMonthTo), fields: `campaign_name,${totalsFields}` }),
      g.all<InsightRow>(`${accountId}/insights`, { level: 'campaign', time_range: range(from30, today), fields: `campaign_name,${totalsFields}` }),
    ])

    // Note: reach is not additive across campaigns, so period reach is an upper bound; the UI shows it only for lifetime.
    const sumRows = (rows: InsightRow[]): Totals => {
      const t = emptyTotals()
      for (const r of rows) {
        const leads = leadsOf(r.actions)
        t.spend += num(r.spend)
        t.impressions += num(r.impressions)
        t.reach += num(r.reach)
        t.clicks += num(r.clicks)
        if (isHiring(r.campaign_name ?? '')) {
          t.hiring += leads
          t.hiringSpend += num(r.spend)
        } else t.leads += leads
      }
      t.spend = Math.round(t.spend * 100) / 100
      t.hiringSpend = Math.round(t.hiringSpend * 100) / 100
      return t
    }

    // Daily series, zero-filled for the last 30 days.
    const days = new Map<string, DayPoint>()
    for (let i = 0; i < 30; i++) {
      const d = addDays(from30, i)
      days.set(d, { date: d, spend: 0, leads: 0, hiring: 0 })
    }
    let lastSpendDate: string | null = null
    for (const r of dailyRows) {
      const p = days.get(r.date_start)
      if (!p) continue
      const s = num(r.spend)
      p.spend += s
      if (isHiring(r.campaign_name ?? '')) p.hiring += leadsOf(r.actions)
      else p.leads += leadsOf(r.actions)
      if (s > 0 && (!lastSpendDate || r.date_start > lastSpendDate)) lastSpendDate = r.date_start
    }

    // Monthly series, zero-filled for 6 months.
    const months = new Map<string, MonthPoint>()
    for (let i = 5; i >= 0; i--) {
      const m = monthStart(today, i).slice(0, 7)
      months.set(m, { month: m, spend: 0, hiringSpend: 0, leads: 0, hiring: 0 })
    }
    for (const r of monthlyRows) {
      const p = months.get(r.date_start.slice(0, 7))
      if (!p) continue
      p.spend = Math.round((p.spend + num(r.spend)) * 100) / 100
      if (isHiring(r.campaign_name ?? '')) {
        p.hiring += leadsOf(r.actions)
        p.hiringSpend = Math.round((p.hiringSpend + num(r.spend)) * 100) / 100
      } else p.leads += leadsOf(r.actions)
    }

    // Budgets: Meta stores them in the currency's smallest unit (paise for INR).
    const runningAdSets = adSets.filter((a) => a.effective_status === 'ACTIVE')
    const runningCampaigns = campaigns.filter((c) => c.effective_status === 'ACTIVE')
    const campaignBudget = (c: CampaignRow) => {
      if (c.daily_budget) return num(c.daily_budget) / 100
      return adSets
        .filter((a) => a.campaign_id === c.id && (c.effective_status !== 'ACTIVE' || a.effective_status === 'ACTIVE'))
        .reduce((s, a) => s + num(a.daily_budget) / 100, 0)
    }
    const liveBudget =
      runningCampaigns.reduce((s, c) => s + (c.daily_budget ? num(c.daily_budget) / 100 : 0), 0) +
      runningAdSets
        .filter((a) => !runningCampaigns.find((c) => c.id === a.campaign_id)?.daily_budget)
        .reduce((s, a) => s + num(a.daily_budget) / 100, 0)

    // Per-campaign last-30-day results.
    const by30 = new Map(last30.map((r) => [r.campaign_name ?? '', r]))
    const campaignList: CampaignSummary[] = campaigns
      .map((c) => {
        const r = by30.get(c.name)
        return {
          id: c.id,
          name: c.name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim(),
          project: projectOf(c.name),
          goal: GOALS[c.objective ?? ''] ?? (c.objective ?? '').replace('OUTCOME_', '').toLowerCase(),
          hiring: isHiring(c.name),
          running: c.effective_status === 'ACTIVE',
          dailyBudget: campaignBudget(c),
          spend30: Math.round(num(r?.spend) * 100) / 100,
          leads30: leadsOf(r?.actions),
          updated: c.updated_time ?? null,
        }
      })
      .sort((a, b) => Number(b.running) - Number(a.running) || b.spend30 - a.spend30 || (b.updated ?? '').localeCompare(a.updated ?? ''))

    const projectMap = new Map<string, ProjectSummary>()
    for (const c of campaignList) {
      const p = projectMap.get(c.project) ?? { name: c.project, spend30: 0, leads30: 0, running: false, hiring: c.hiring }
      p.spend30 = Math.round((p.spend30 + c.spend30) * 100) / 100
      p.leads30 += c.leads30
      p.running ||= c.running
      projectMap.set(c.project, p)
    }
    const projects = [...projectMap.values()].filter((p) => p.spend30 > 0 || p.running).sort((a, b) => b.spend30 - a.spend30)

    const recentEdits = [...campaigns, ...adSets]
      .filter((x) => x.updated_time)
      .sort((a, b) => (b.updated_time ?? '').localeCompare(a.updated_time ?? ''))
      .slice(0, 6)
      .map((x) => ({ name: x.name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim(), when: x.updated_time as string }))

    const lifeRow = life[0]
    const data: MetaSummary = {
      ok: true,
      fetchedAt: new Date().toISOString(),
      apiVersion: version,
      account: { id: account.id, name: account.name, currency: account.currency, timezone: account.timezone_name },
      lifetime: {
        ...emptyTotals(),
        spend: num(lifeRow?.spend),
        impressions: num(lifeRow?.impressions),
        reach: num(lifeRow?.reach),
        clicks: num(lifeRow?.clicks),
        leads: leadsOf(lifeRow?.actions),
        since: lifeRow?.date_start ?? '',
      },
      thisMonth: { ...sumRows(thisM), from: thisMonthFrom, to: today },
      lastMonth: { ...sumRows(lastM), from: lastMonthFrom, to: lastMonthTo },
      last30: sumRows(last30),
      daily: [...days.values()],
      monthly: [...months.values()],
      running: { campaigns: runningCampaigns.length, adSets: runningAdSets.length, dailyBudget: liveBudget },
      totalCampaigns: campaigns.length,
      lastSpendDate,
      campaigns: campaignList,
      projects,
      recentEdits,
    }
    cache = { at: Date.now(), data }
    return data
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Meta request failed' }
  }
}

/* ---------- Vercel handler: GET /api/meta ---------- */

type Req = { query?: Record<string, string | string[]> }
type Res = {
  setHeader: (k: string, v: string) => void
  status: (code: number) => { json: (body: unknown) => void }
}

export default async function handler(req: Req, res: Res) {
  // process.env holds Vercel's environment variables (META_ACCESS_TOKEN, META_API_VERSION)
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  const data = await getMetaSummary(env, req.query?.fresh === '1')
  res.setHeader('Cache-Control', data.ok ? 's-maxage=120, stale-while-revalidate=300' : 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
