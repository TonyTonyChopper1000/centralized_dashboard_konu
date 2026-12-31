// Google Ads summary for the Marketing section: GET /api/google. Read-only; the key never reaches the browser.
//
// Env: GOOGLE_ADS_KEY          (required) the whole JSON key file of a Google Cloud service account that was added,
//                              with read-only access, under Admin > Access and security in Google Ads
//      GOOGLE_ADS_CUSTOMER_ID  (optional) the ads account, 123-456-7890; needed when the key sees more than one
//      GOOGLE_ADS_MANAGER_ID   (optional) the manager account, when access was given there and not on the account
//      GOOGLE_ADS_API_VERSION  (optional) default v26, which Google expects to retire around November 2027
// Google retired developer tokens in September 2026: access now belongs to the key's Cloud project.

import { isHiring, projectOf } from './_projects.js'

type Env = Record<string, string | undefined>

export type GSum = { spend: number; impressions: number; clicks: number; conversions: number }
export type GoogleDay = { date: string; byProject: Record<string, GSum> }
export type GoogleCampaign = {
  id: string
  name: string
  project: string
  type: string
  hiring: boolean
  running: boolean
  status: string
  dailyBudget: number // 0 when the campaign has a fixed total instead
  sharedBudget: boolean
  last: Record<'7' | '30' | '90', GSum>
}
export type GoogleAlert = { id: string; level: 'bad' | 'warn'; text: string; since: string }
export type GoogleSummary =
  | { ok: true; connected: false; missing: string[]; note: string }
  | {
      ok: true
      connected: true
      fetchedAt: string
      account: { id: string; name: string; currency: string; timezone: string }
      thisMonth: GSum & { from: string; to: string }
      lastMonth: GSum & { from: string; to: string }
      days: GoogleDay[] // the last 180 days, oldest first, so 90 days can be compared with the 90 before
      campaigns: GoogleCampaign[]
      running: { campaigns: number; total: number; dailyBudget: number }
      lastSpendDate: string | null
      alerts: GoogleAlert[]
    }
  | { ok: false; error: string }

/* ---------- helpers ---------- */

const num = (v: unknown) => Number(v ?? 0) || 0 // Google sends whole numbers as text, and leaves zeros out
const r2 = (n: number) => Math.round(n * 100) / 100
const zero = (): GSum => ({ spend: 0, impressions: 0, clicks: 0, conversions: 0 })
const add = (t: GSum, x: GSum) => {
  t.spend = r2(t.spend + x.spend)
  t.impressions += x.impressions
  t.clicks += x.clicks
  t.conversions = r2(t.conversions + x.conversions)
}
const pretty = (s: string) => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '')
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// today where the ads account is, since Google counts its days there
const todayIn = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const shortDay = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

const TYPES: Record<string, string> = {
  SEARCH: 'Search',
  DISPLAY: 'Display',
  VIDEO: 'YouTube video',
  PERFORMANCE_MAX: 'Performance Max',
  DEMAND_GEN: 'Demand Gen',
  SMART: 'Smart',
  LOCAL: 'Local',
  LOCAL_SERVICES: 'Local services',
  SHOPPING: 'Shopping',
  MULTI_CHANNEL: 'App',
}
const RUNNING = ['ELIGIBLE', 'LIMITED', 'LEARNING']
const BLOCKED = ['MISCONFIGURED', 'NOT_ELIGIBLE']

/* ---------- signing in with the service account ---------- */

type Key = { client_email: string; private_key: string }

function readKey(raw: string): Key {
  let k: Partial<Key>
  try {
    k = JSON.parse(raw) as Partial<Key>
  } catch {
    throw new Error('GOOGLE_ADS_KEY is not the JSON key file. Paste the whole file, from { to }')
  }
  if (!k?.client_email || !k.private_key) throw new Error('GOOGLE_ADS_KEY is not a service account key: client_email or private_key is missing')
  return k as Key
}

const bytes = (s: string) => new TextEncoder().encode(s)
const b64 = (data: Uint8Array) => btoa(Array.from(data, (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

let token: { value: string; until: number; who: string } | null = null
async function accessToken(key: Key): Promise<string> {
  if (token && token.who === key.client_email && token.until > Date.now()) return token.value
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64(bytes(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64(
    bytes(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/adwords', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })),
  )}`
  let signature: ArrayBuffer
  try {
    const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')), (c) => c.charCodeAt(0))
    const pk = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
    signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pk, bytes(body))
  } catch {
    throw new Error('The private key inside GOOGLE_ADS_KEY can’t be read. Paste the key file again, unchanged')
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${b64(new Uint8Array(signature))}` }),
    signal: AbortSignal.timeout(15_000),
  })
  const out = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string }
  if (!out.access_token) throw new Error(`Google did not accept the key: ${out.error_description ?? out.error ?? `HTTP ${res.status}`}`)
  token = { value: out.access_token, until: Date.now() + (num(out.expires_in) - 120) * 1000, who: key.client_email }
  return token.value
}

/* ---------- Google Ads API (REST) ---------- */

type Row = {
  customer?: { id?: string; descriptiveName?: string; currencyCode?: string; timeZone?: string; manager?: boolean }
  campaign?: { id?: string; name?: string; status?: string; primaryStatus?: string; advertisingChannelType?: string }
  campaignBudget?: { id?: string; amountMicros?: string; period?: string; explicitlyShared?: boolean }
  metrics?: { costMicros?: string; impressions?: string; clicks?: string; conversions?: number }
  segments?: { date?: string }
}
type Failure = { error?: { message?: string; details?: { errors?: { message?: string; errorCode?: Record<string, string> }[] }[] } }

function reason(body: unknown, status: number, email: string) {
  const e = ([body].flat()[0] as Failure | undefined)?.error
  const first = e?.details?.flatMap((d) => d.errors ?? [])[0]
  const code = Object.values(first?.errorCode ?? {})[0]
  if (code === 'USER_PERMISSION_DENIED' || code === 'NOT_ADS_USER')
    return `${email} has no access to this account yet. Add it under Admin > Access and security in Google Ads${code === 'USER_PERMISSION_DENIED' ? ', or set GOOGLE_ADS_MANAGER_ID if it was added to a manager account' : ''}`
  return first?.message ?? e?.message ?? `HTTP ${status}`
}

/* ---------- summary ---------- */

let cache: { at: number; data: GoogleSummary } | null = null
const CACHE_MS = 60_000

export async function getGoogleSummary(env: Env, force = false): Promise<GoogleSummary> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data
  const raw = env.GOOGLE_ADS_KEY?.trim()
  if (!raw) return { ok: true, connected: false, missing: ['GOOGLE_ADS_KEY'], note: 'The key that lets the dashboard read Google Ads isn’t set.' }
  const version = env.GOOGLE_ADS_API_VERSION?.trim() || 'v26'
  const manager = digits(env.GOOGLE_ADS_MANAGER_ID)

  try {
    const key = readKey(raw)
    const auth = await accessToken(key)
    const call = async <T>(path: string, query?: string): Promise<T> => {
      const res = await fetch(`https://googleads.googleapis.com/${version}/${path}`, {
        method: query ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json', ...(manager ? { 'login-customer-id': manager } : {}) },
        body: query ? JSON.stringify({ query }) : undefined,
        signal: AbortSignal.timeout(25_000),
      })
      const body: unknown = await res.json().catch(() => null)
      if (!res.ok || !body) throw new Error(`Google Ads: ${reason(body, res.status, key.client_email)}`)
      return body as T
    }

    let id = digits(env.GOOGLE_ADS_CUSTOMER_ID)
    if (!id) {
      const seen = (await call<{ resourceNames?: string[] }>('customers:listAccessibleCustomers')).resourceNames ?? []
      if (!seen.length) return { ok: false, error: `${key.client_email} can’t see any Google Ads account yet. Add it under Admin > Access and security in Google Ads` }
      if (seen.length > 1) return { ok: true, connected: false, missing: ['GOOGLE_ADS_CUSTOMER_ID'], note: `The key can see ${seen.length} ads accounts, so it needs to know which one to read.` }
      id = digits(seen[0])
    }
    const search = async (query: string) => (await call<{ results?: Row[] }[]>(`customers/${id}/googleAds:searchStream`, query)).flatMap((b) => b.results ?? [])

    const customer = (await search('SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager FROM customer LIMIT 1'))[0]?.customer
    if (!customer) return { ok: false, error: 'Google Ads sent back no account details' }
    if (customer.manager) return { ok: true, connected: false, missing: ['GOOGLE_ADS_CUSTOMER_ID'], note: 'The key opens a manager account, which has no ads of its own. Set the id of the ads account inside it.' }

    const timezone = customer.timeZone || 'Asia/Kolkata'
    const today = todayIn(timezone)
    const from = addDays(today, -179)
    const [list, daily] = await Promise.all([
      search(
        "SELECT campaign.id, campaign.name, campaign.status, campaign.primary_status, campaign.advertising_channel_type, campaign_budget.id, campaign_budget.amount_micros, campaign_budget.period, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status != 'REMOVED'",
      ),
      search(
        `SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign WHERE segments.date BETWEEN '${from}' AND '${today}'`,
      ),
    ])

    // every day of the 180, so a day with nothing is a real zero on the chart
    const days = new Map<string, GoogleDay>(Array.from({ length: 180 }, (_, i) => addDays(from, i)).map((date) => [date, { date, byProject: {} }]))
    const last = new Map<string, GoogleCampaign['last']>()
    const from7 = addDays(today, -6)
    const from30 = addDays(today, -29)
    const from90 = addDays(today, -89)
    const monthFrom = `${today.slice(0, 7)}-01`
    const lastTo = addDays(monthFrom, -1)
    const lastFrom = `${lastTo.slice(0, 7)}-01`
    const thisMonth = zero()
    const lastMonth = zero()
    const all = zero()
    let lastSpendDate: string | null = null
    for (const r of daily) {
      const date = r.segments?.date ?? ''
      const day = days.get(date)
      if (!day) continue
      const x: GSum = { spend: num(r.metrics?.costMicros) / 1e6, impressions: num(r.metrics?.impressions), clicks: num(r.metrics?.clicks), conversions: num(r.metrics?.conversions) }
      add((day.byProject[projectOf(r.campaign?.name ?? '')] ??= zero()), x)
      add(all, x)
      if (date >= monthFrom) add(thisMonth, x)
      else if (date >= lastFrom && date <= lastTo) add(lastMonth, x)
      if (x.spend > 0 && (!lastSpendDate || date > lastSpendDate)) lastSpendDate = date
      const cid = r.campaign?.id ?? ''
      const c = last.get(cid) ?? { '7': zero(), '30': zero(), '90': zero() }
      if (date >= from7) add(c['7'], x)
      if (date >= from30) add(c['30'], x)
      if (date >= from90) add(c['90'], x)
      last.set(cid, c)
    }

    const budgets = new Map<string, number>() // a shared budget is counted once, however many campaigns use it
    const campaigns: GoogleCampaign[] = list
      .map((r) => {
        const c = r.campaign ?? {}
        const primary = c.primaryStatus ?? ''
        const running = c.status === 'ENABLED' && RUNNING.includes(primary)
        const dailyBudget = r.campaignBudget?.period === 'CUSTOM_PERIOD' ? 0 : num(r.campaignBudget?.amountMicros) / 1e6
        if (running) budgets.set(r.campaignBudget?.id ?? c.id ?? '', dailyBudget)
        return {
          id: c.id ?? '',
          name: pretty(c.name ?? ''),
          project: projectOf(c.name ?? ''),
          type: TYPES[c.advertisingChannelType ?? ''] ?? pretty((c.advertisingChannelType ?? '').toLowerCase()),
          hiring: isHiring(c.name ?? ''),
          running,
          status: running ? (primary === 'LIMITED' ? 'Running, limited' : 'Running') : c.status === 'PAUSED' ? 'Paused' : primary === 'ENDED' ? 'Ended' : primary === 'PENDING' ? 'Starts later' : BLOCKED.includes(primary) ? 'Can’t show' : 'Not running',
          dailyBudget,
          sharedBudget: !!r.campaignBudget?.explicitlyShared,
          last: last.get(c.id ?? '') ?? { '7': zero(), '30': zero(), '90': zero() },
        }
      })
      .sort((a, b) => Number(b.running) - Number(a.running) || b.last['30'].spend - a.last['30'].spend)
    const live = campaigns.filter((c) => c.running)

    /* Alerts: worked out from the live data on every check, so they appear and clear by themselves. */
    const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: customer.currencyCode || 'INR', maximumFractionDigits: 0 }).format(n)
    const alerts: GoogleAlert[] = []
    const yesterday = addDays(today, -1)
    const since = `${from7}T00:00:00+05:30`
    for (const c of campaigns.filter((x) => x.status === 'Can’t show'))
      alerts.push({ id: `blocked-${c.id}`, level: 'warn', text: `Google ad “${c.name}” is switched on but can’t show`, since: new Date().toISOString() })
    if (live.length && !Object.values(days.get(yesterday)!.byProject).some((x) => x.spend > 0))
      alerts.push({ id: 'no-spend', level: 'warn', text: 'Google ads are switched on but nothing was spent yesterday', since: `${yesterday}T23:59:00+05:30` })
    if (all.spend > 0 && all.conversions === 0)
      alerts.push({ id: 'no-tracking', level: 'warn', text: `Google Ads has recorded no conversions in 180 days; check that conversion tracking is set up`, since })
    else
      for (const c of live)
        if (c.last['7'].spend >= 1000 && c.last['7'].conversions === 0)
          alerts.push({ id: `no-conv-${c.id}`, level: c.last['7'].spend >= 5000 ? 'bad' : 'warn', text: `Google ad “${c.name}” spent ${money(c.last['7'].spend)} in 7 days with no conversions`, since })
    if (!live.length && lastSpendDate && lastSpendDate >= from30)
      alerts.push({ id: 'none-running', level: 'warn', text: `No Google ads running since ${shortDay(lastSpendDate)}`, since: `${lastSpendDate}T23:59:00+05:30` })

    const data: GoogleSummary = {
      ok: true,
      connected: true,
      fetchedAt: new Date().toISOString(),
      account: { id, name: customer.descriptiveName || id, currency: customer.currencyCode || 'INR', timezone },
      thisMonth: { ...thisMonth, from: monthFrom, to: today },
      lastMonth: { ...lastMonth, from: lastFrom, to: lastTo },
      days: [...days.values()],
      campaigns,
      running: { campaigns: live.length, total: campaigns.length, dailyBudget: r2([...budgets.values()].reduce((t, x) => t + x, 0)) },
      lastSpendDate,
      alerts,
    }
    cache = { at: Date.now(), data }
    return data
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Google Ads request failed' }
  }
}

/* ---------- Vercel handler: GET /api/google ---------- */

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
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  if (!(await allowed(env, req, res))) return
  const data = await getGoogleSummary(env, req.query?.fresh === '1')
  res.setHeader('Cache-Control', 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
