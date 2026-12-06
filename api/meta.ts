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

export type ProjectDay = { spend: number; leads: number }
export type DayPoint = { date: string; spend: number; leads: number; hiring: number; byProject: Record<string, ProjectDay> }
export type WeekPoint = { week: string; spend: number; leads: number } // business only, week starts Monday
export type MetaAlert = { id: string; level: 'bad' | 'warn'; text: string; since: string }
export type MonthPoint = { month: string; spend: number; hiringSpend: number; leads: number; hiring: number; byProject: Record<string, ProjectDay> }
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
  engagement30: number
  clicks30: number
  impressions30: number
}
// Last 30 days, one value per day per campaign, so spend and engagement can be read side by side
export type CampaignDaily = {
  days: string[] // 30 dates, oldest first
  campaigns: {
    id: string
    name: string
    project: string
    goal: string
    running: boolean
    hiring: boolean
    spend: number[]
    engagement: number[]
    leads: number[]
  }[]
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
      daily: DayPoint[] // last 90 days, oldest first
      weekly: WeekPoint[]
      chartProjects: string[] // up to 3 named series; the rest fold into "Other"
      funnel: { seen: number; clicks: number; leads: number }
      alerts: MetaAlert[]
      monthly: MonthPoint[]
      running: { campaigns: number; adSets: number; dailyBudget: number }
      totalCampaigns: number
      lastSpendDate: string | null
      campaigns: CampaignSummary[]
      campaignDaily: CampaignDaily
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

// Meta's "post engagement": reactions, comments, shares, saves, clicks and video plays on the ad.
function engagementOf(actions: Action[] | undefined) {
  if (!actions) return 0
  const a = actions.find((x) => x.action_type === 'post_engagement') ?? actions.find((x) => x.action_type === 'page_engagement')
  if (a) return num(a.value)
  return actions.filter((x) => ['post_reaction', 'comment', 'post', 'onsite_conversion.post_save', 'link_click', 'video_view'].includes(x.action_type)).reduce((s, x) => s + num(x.value), 0)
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

const shortDay = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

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
    const from90 = addDays(today, -89)
    const thisMonthFrom = monthStart(today)
    const lastMonthFrom = monthStart(today, 1)
    const lastMonthTo = addDays(thisMonthFrom, -1)
    const sixMonthsFrom = monthStart(today, 5)
    const range = (since: string, until: string) => JSON.stringify({ since, until })
    const totalsFields = 'spend,impressions,reach,clicks,actions'

    const [account, campaigns, adSets, dailyRows, monthlyRows, life, thisM, lastM, last30, last7] = await Promise.all([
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
        time_range: range(from90, today),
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
      g.all<InsightRow & { frequency?: string }>(`${accountId}/insights`, {
        level: 'campaign',
        time_range: range(addDays(today, -6), today),
        fields: 'campaign_id,campaign_name,spend,frequency,actions',
      }),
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

    // Daily series, zero-filled for the last 90 days, split by project.
    const days = new Map<string, DayPoint>()
    for (let i = 0; i < 90; i++) {
      const d = addDays(from90, i)
      days.set(d, { date: d, spend: 0, leads: 0, hiring: 0, byProject: {} })
    }
    let lastSpendDate: string | null = null
    const projectSpend90 = new Map<string, number>()
    for (const r of dailyRows) {
      const p = days.get(r.date_start)
      if (!p) continue
      const name = r.campaign_name ?? ''
      const s = num(r.spend)
      const l = leadsOf(r.actions)
      const proj = projectOf(name)
      p.spend = Math.round((p.spend + s) * 100) / 100
      if (isHiring(name)) p.hiring += l
      else p.leads += l
      const pd = (p.byProject[proj] ??= { spend: 0, leads: 0 })
      pd.spend = Math.round((pd.spend + s) * 100) / 100
      if (!isHiring(name)) pd.leads += l
      projectSpend90.set(proj, (projectSpend90.get(proj) ?? 0) + s)
      if (s > 0 && (!lastSpendDate || r.date_start > lastSpendDate)) lastSpendDate = r.date_start
    }
    // Per campaign, last 30 days: spend, engagement and leads per day
    const days30 = Array.from({ length: 30 }, (_, i) => addDays(from30, i))
    const dayIndex = new Map(days30.map((d, i) => [d, i]))
    const perCampaign = new Map<string, { name: string; spend: number[]; engagement: number[]; leads: number[] }>()
    for (const r of dailyRows) {
      const i = dayIndex.get(r.date_start)
      if (i === undefined) continue
      const id = r.campaign_id ?? r.campaign_name ?? ''
      const c = perCampaign.get(id) ?? { name: r.campaign_name ?? '', spend: Array(30).fill(0), engagement: Array(30).fill(0), leads: Array(30).fill(0) }
      c.spend[i] = Math.round((c.spend[i] + num(r.spend)) * 100) / 100
      c.engagement[i] += engagementOf(r.actions)
      c.leads[i] += leadsOf(r.actions)
      perCampaign.set(id, c)
    }

    const chartProjects = [...projectSpend90.entries()]
      .filter(([name, s]) => s > 0 && name !== 'Other')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name)

    // Weekly cost per business lead (weeks start Monday).
    const weeks = new Map<string, WeekPoint>()
    for (const p of days.values()) {
      const dow = (new Date(`${p.date}T00:00:00Z`).getUTCDay() + 6) % 7
      const wk = addDays(p.date, -dow)
      const w = weeks.get(wk) ?? { week: wk, spend: 0, leads: 0 }
      const hiringSpend = Object.entries(p.byProject).find(([k]) => k === 'Hiring')?.[1].spend ?? 0
      w.spend = Math.round((w.spend + p.spend - hiringSpend) * 100) / 100
      w.leads += p.leads
      weeks.set(wk, w)
    }
    const weekly = [...weeks.values()].filter((w) => w.week >= from90)

    // Monthly series, zero-filled for 6 months.
    const months = new Map<string, MonthPoint>()
    for (let i = 5; i >= 0; i--) {
      const m = monthStart(today, i).slice(0, 7)
      months.set(m, { month: m, spend: 0, hiringSpend: 0, leads: 0, hiring: 0, byProject: {} })
    }
    for (const r of monthlyRows) {
      const p = months.get(r.date_start.slice(0, 7))
      if (!p) continue
      p.spend = Math.round((p.spend + num(r.spend)) * 100) / 100
      const pm = (p.byProject[projectOf(r.campaign_name ?? '')] ??= { spend: 0, leads: 0 })
      pm.spend = Math.round((pm.spend + num(r.spend)) * 100) / 100
      if (!isHiring(r.campaign_name ?? '')) pm.leads += leadsOf(r.actions)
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
          engagement30: engagementOf(r?.actions),
          clicks30: num(r?.clicks),
          impressions30: num(r?.impressions),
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

    /* Alerts: worked out from the live data on every check, so they appear and clear by themselves. */
    const rupee = (n: number) => `₹${new Intl.NumberFormat('en-IN').format(Math.round(n))}`
    const alerts: MetaAlert[] = []
    const yesterday = addDays(today, -1)
    if (runningCampaigns.length === 0) {
      alerts.push({
        id: 'none-running',
        level: 'warn',
        text: lastSpendDate ? `No Meta ads running since ${shortDay(lastSpendDate)}` : 'No Meta ads running',
        since: lastSpendDate ? `${lastSpendDate}T23:59:00+05:30` : new Date().toISOString(),
      })
    } else if ((days.get(yesterday)?.spend ?? 0) === 0) {
      alerts.push({ id: 'no-spend', level: 'warn', text: 'Ads are switched on but nothing was spent yesterday', since: `${yesterday}T23:59:00+05:30` })
    }
    const tm = sumRows(thisM)
    const lm = sumRows(lastM)
    const cplNow = tm.leads >= 10 ? (tm.spend - tm.hiringSpend) / tm.leads : null
    const cplBefore = lm.leads > 0 ? (lm.spend - lm.hiringSpend) / lm.leads : null
    if (cplNow && cplBefore && cplNow > cplBefore * 1.25) {
      alerts.push({
        id: 'cpl-rising',
        level: cplNow > cplBefore * 1.5 ? 'bad' : 'warn',
        text: `Cost per lead ${rupee(cplNow)}, up from ${rupee(cplBefore)} last month`,
        since: `${thisMonthFrom}T00:00:00+05:30`,
      })
    }
    const objectiveOf = new Map(campaigns.map((c) => [c.id, c.objective ?? '']))
    for (const r of last7) {
      const name = r.campaign_name ?? ''
      const spend = num(r.spend)
      const pretty = name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
      const leadGoal = /LEAD/.test(objectiveOf.get(r.campaign_id ?? '') ?? '')
      if (leadGoal && !isHiring(name) && spend >= 1000 && leadsOf(r.actions) === 0) {
        alerts.push({
          id: `no-leads-${r.campaign_id}`,
          level: spend >= 5000 ? 'bad' : 'warn',
          text: `${pretty} spent ${rupee(spend)} in 7 days with no leads`,
          since: `${addDays(today, -6)}T00:00:00+05:30`,
        })
      }
      const freq = num(r.frequency)
      if (freq > 3 && spend > 0) {
        alerts.push({
          id: `fatigue-${r.campaign_id}`,
          level: 'warn',
          text: `People see “${pretty}” ${freq.toFixed(1)} times a week; ads may be tiring`,
          since: `${addDays(today, -6)}T00:00:00+05:30`,
        })
      }
    }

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
      thisMonth: { ...tm, from: thisMonthFrom, to: today },
      lastMonth: { ...lm, from: lastMonthFrom, to: lastMonthTo },
      last30: sumRows(last30),
      daily: [...days.values()],
      weekly,
      chartProjects,
      // business campaigns only, so every step counts the same ads
      funnel: thisM
        .filter((r) => !isHiring(r.campaign_name ?? ''))
        .reduce((f, r) => ({ seen: f.seen + num(r.impressions), clicks: f.clicks + num(r.clicks), leads: f.leads + leadsOf(r.actions) }), { seen: 0, clicks: 0, leads: 0 }),
      alerts,
      monthly: [...months.values()],
      running: { campaigns: runningCampaigns.length, adSets: runningAdSets.length, dailyBudget: liveBudget },
      totalCampaigns: campaigns.length,
      lastSpendDate,
      campaigns: campaignList,
      campaignDaily: {
        days: days30,
        campaigns: [...perCampaign.entries()]
          .filter(([, c]) => c.spend.some((s) => s > 0))
          .map(([id, c]) => {
            const meta = campaigns.find((x) => x.id === id || x.name === c.name)
            const pretty = c.name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
            return {
              id,
              name: pretty,
              project: projectOf(c.name),
              goal: GOALS[meta?.objective ?? ''] ?? (meta?.objective ?? '').replace('OUTCOME_', '').toLowerCase(),
              running: meta?.effective_status === 'ACTIVE',
              hiring: isHiring(c.name),
              spend: c.spend,
              engagement: c.engagement,
              leads: c.leads,
            }
          })
          .sort((a, b) => b.spend.reduce((s, x) => s + x, 0) - a.spend.reduce((s, x) => s + x, 0)),
      },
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

type Req = { query?: Record<string, string | string[]>; headers?: Record<string, string | string[] | undefined> }
type Res = {
  setHeader: (k: string, v: string) => void
  status: (code: number) => { json: (body: unknown) => void }
}

/* ---------- only signed-in dashboard users may read this ----------
   The browser sends its Supabase session token; Supabase confirms it, and a confirmed token is trusted for five
   minutes. Repeated in each api/*.ts on purpose: every file here is its own Vercel function. */
const signedIn = new Map<string, number>()
async function signInCheck(env: Env, header: string | string[] | undefined): Promise<'yes' | 'no' | 'unset' | 'down'> {
  const token = [header].flat()[0]?.match(/^Bearer\s+(\S+)$/i)?.[1]
  const url = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL)?.trim().replace(/\/+$/, '')
  const key = (env.SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()
  if (!url || !key) return 'unset'
  if (!token) return 'no'
  if ((signedIn.get(token) ?? 0) > Date.now()) return 'yes'
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8_000) })
    if (res.status === 401 || res.status === 403) return 'no'
    if (!res.ok) return 'down'
    if (signedIn.size > 500) signedIn.clear()
    signedIn.set(token, Date.now() + 5 * 60_000)
    return 'yes'
  } catch {
    return 'down'
  }
}

// answers the request itself and returns false when the caller isn't signed in
async function allowed(env: Env, req: Req, res: Res) {
  const check = await signInCheck(env, req.headers?.authorization)
  if (check === 'yes') return true
  const [code, error] =
    check === 'no'
      ? [401, 'Sign in to the dashboard to see this.']
      : check === 'unset'
        ? [500, 'The sign-in check isn’t set up on the server: add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or the VITE_ ones).']
        : [503, 'Couldn’t confirm the sign-in just now. Try again in a minute.']
  res.setHeader('Cache-Control', 'no-store')
  res.status(code as number).json({ ok: false, step: 'sign-in', error })
  return false
}

export default async function handler(req: Req, res: Res) {
  // process.env holds Vercel's environment variables (META_ACCESS_TOKEN, META_API_VERSION)
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  if (!(await allowed(env, req, res))) return
  const data = await getMetaSummary(env, req.query?.fresh === '1')
  res.setHeader('Cache-Control', 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
