// Excel workbooks in SharePoint / OneDrive, read through Microsoft Graph with an Azure (Entra ID) app.
// GET /api/excel?check=1 lists each workbook's sheets, column headings and row counts (no row data),
// so the real structure can be confirmed before anything is built on it.
//
// Env: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET (app needs Graph application permission
//      Files.Read.All or Sites.Read.All, with admin consent), SHAREPOINT_WORKBOOK_URLS (see parseWorkbooks).

type Env = Record<string, string | undefined>

export type WorkbookRef = { url: string; category: string }
export type SheetInfo = { name: string; rows: number; columns: number; headers: string[] }
export type WorkbookInfo = {
  category: string
  ok: boolean
  error?: string
  name?: string
  lastModified?: string
  sheets?: SheetInfo[]
}
export type FoundFile = { site: string; name: string; path: string; lastModified?: string; url: string; driveId?: string; itemId?: string }
export type ExcelCheck =
  | {
      ok: true
      checkedAt: string
      permissions: string[]
      workbooks: WorkbookInfo[]
      // when no links are set: the Excel files the app can see, to pick from
      found?: { sites: number; files: FoundFile[]; note?: string }
    }
  | { ok: false; error: string; missing?: string[] }

const REQUIRED = ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET'] as const

// SHAREPOINT_WORKBOOK_URLS accepts either
//   a JSON list: [{"url":"https://...","category":"targets"}, ...]
//   or plain links separated by commas / new lines, each optionally prefixed "category=": targets=https://...
export function parseWorkbooks(raw: string | undefined): WorkbookRef[] {
  const text = raw?.trim()
  if (!text) return []
  if (text.startsWith('[')) {
    try {
      const list = JSON.parse(text) as Array<string | { url?: string; category?: string }>
      return list
        .map((x) => (typeof x === 'string' ? { url: x, category: 'unknown' } : { url: x.url ?? '', category: x.category ?? 'unknown' }))
        .filter((x) => x.url)
    } catch {
      /* fall through to plain parsing */
    }
  }
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^([a-z_]+)=(https:\/\/.+)$/i)
      return m ? { url: m[2], category: m[1].toLowerCase() } : { url: s, category: 'unknown' }
    })
}

const ALLOWED_HOST = /(^|\.)sharepoint\.com$|(^|\.)onedrive\.live\.com$|^1drv\.ms$/

// Graph "shares" id: "u!" + base64url of the sharing link.
function shareId(url: string) {
  const bytes = new TextEncoder().encode(url)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `u!${btoa(bin).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-')}`
}

function rolesOf(token: string): string[] {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = JSON.parse(atob(part)) as { roles?: string[]; scp?: string }
    return json.roles ?? json.scp?.split(' ') ?? []
  } catch {
    return []
  }
}

let tokenCache: { token: string; expires: number } | null = null

async function graphToken(env: Env) {
  if (tokenCache && Date.now() < tokenCache.expires - 60_000) return tokenCache.token
  const tenant = env.AZURE_TENANT_ID!.trim()
  if (!/^[\w.-]+$/.test(tenant)) throw new Error('AZURE_TENANT_ID is not a valid tenant id')
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.AZURE_CLIENT_ID!.trim(),
      client_secret: env.AZURE_CLIENT_SECRET!.trim(),
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string }
  if (!res.ok || !body.access_token) {
    // first line only: Microsoft's messages carry trace ids, never the secret
    throw new Error(`Microsoft sign-in failed: ${(body.error_description ?? body.error ?? `HTTP ${res.status}`).split('\n')[0]}`)
  }
  tokenCache = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3599) * 1000 }
  return body.access_token
}

async function graph<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  })
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } }
  if (!res.ok) throw new Error(`Microsoft Graph ${res.status}: ${body.error?.message ?? body.error?.code ?? 'request failed'}`)
  return body
}

const cell = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

async function inspectWorkbook(token: string, ref: WorkbookRef & { driveId?: string; itemId?: string }): Promise<WorkbookInfo> {
  try {
    const host = new URL(ref.url).hostname
    if (!ALLOWED_HOST.test(host)) throw new Error(`Not a SharePoint or OneDrive link (${host})`)
    const item =
      ref.driveId && ref.itemId
        ? await graph<{ id: string; name: string; lastModifiedDateTime?: string; parentReference?: { driveId?: string } }>(
            token,
            `/drives/${encodeURIComponent(ref.driveId)}/items/${encodeURIComponent(ref.itemId)}?$select=id,name,lastModifiedDateTime,parentReference`,
          )
        : await graph<{ id: string; name: string; lastModifiedDateTime?: string; parentReference?: { driveId?: string } }>(
            token,
            `/shares/${shareId(ref.url)}/driveItem?$select=id,name,lastModifiedDateTime,parentReference`,
          )
    const drive = item.parentReference?.driveId ?? ref.driveId
    if (!drive) throw new Error('Could not find the file’s drive')
    const base = `/drives/${encodeURIComponent(drive)}/items/${encodeURIComponent(item.id)}/workbook`
    const list = await graph<{ value: { id: string; name: string; visibility?: string }[] }>(token, `${base}/worksheets?$select=id,name,visibility`)
    const sheets: SheetInfo[] = []
    for (const ws of list.value.filter((w) => w.visibility !== 'Hidden' && w.visibility !== 'VeryHidden')) {
      const used = await graph<{ values?: unknown[][] }>(token, `${base}/worksheets('${encodeURIComponent(ws.id)}')/usedRange(valuesOnly=true)?$select=values`)
      const values = used.values ?? []
      // header row: first of the top 5 rows with at least two filled cells
      const hi = Math.max(0, values.slice(0, 5).findIndex((r) => r.filter((c) => cell(c)).length >= 2))
      const headers = (values[hi] ?? []).map(cell).filter(Boolean)
      const rows = values.slice(hi + 1).filter((r) => r.some((c) => cell(c))).length
      sheets.push({ name: ws.name, rows, columns: headers.length, headers })
    }
    return { category: ref.category, ok: true, name: item.name, lastModified: item.lastModifiedDateTime, sheets }
  } catch (e) {
    return { category: ref.category, ok: false, error: e instanceof Error ? e.message : 'Could not read workbook' }
  }
}

// Lists SharePoint sites the app can read and the Excel files in each site's main document library.
async function findExcelFiles(token: string): Promise<{ sites: number; files: FoundFile[]; note?: string }> {
  try {
    const sites = await graph<{ value: { id: string; displayName?: string; name?: string }[] }>(token, '/sites?search=*&$select=id,displayName,name&$top=50')
    const files: FoundFile[] = []
    for (const site of sites.value.slice(0, 25)) {
      try {
        const hits = await graph<{
          value: { name: string; webUrl: string; lastModifiedDateTime?: string; parentReference?: { path?: string }; file?: unknown }[]
        }>(token, `/sites/${encodeURIComponent(site.id)}/drive/root/search(q='xlsx')?$select=name,webUrl,lastModifiedDateTime,parentReference,file&$top=50`)
        for (const f of hits.value.filter((h) => h.file && /\.xlsx?$/i.test(h.name))) {
          files.push({
            site: site.displayName ?? site.name ?? site.id,
            name: f.name,
            path: (f.parentReference?.path ?? '').replace(/^\/drives\/[^/]+\/root:?/, '') || '/',
            lastModified: f.lastModifiedDateTime,
            url: f.webUrl,
          })
        }
      } catch {
        /* a site without a document library, or no access: skip */
      }
    }
    files.sort((a, b) => (b.lastModified ?? '').localeCompare(a.lastModified ?? ''))
    return { sites: sites.value.length, files: files.slice(0, 60) }
  } catch (e) {
    // Listing sites needs Sites.Read.All. With only Files.Read.All, Microsoft Search still finds files.
    const viaSearch = await searchExcelFiles(token)
    if (viaSearch.files.length || !viaSearch.note) return viaSearch
    return { sites: 0, files: [], note: `${e instanceof Error ? e.message : 'Could not list sites'}; search: ${viaSearch.note}` }
  }
}

// Microsoft Search for Excel files (works with Files.Read.All). App-only search needs the tenant's
// data region; try the common ones until Microsoft accepts one.
/* ---------- sites the dashboard leaves out ----------
   Locked or retired places (a departed user's OneDrive, an archived site) are an exception, not an error:
   their files are skipped and the newest copy elsewhere is used. Add more with SKIP_SHAREPOINT_SITES
   (comma-separated parts of a link, e.g. "/personal/someone_konu_co_in/"). */
const SKIP_SITES = ['/personal/vijay_konu_co_in/']
const lockedSites = new Map<string, number>() // sites Microsoft answered 423 for → when to try them again
const LOCKED_MS = 10 * 60_000 // a short lock must not leave an older copy in use

const siteRoot = (url: string) => decodeURIComponent(url).match(/^https?:\/\/[^/]+\/(?:personal|sites|teams)\/[^/]+\//i)?.[0].toLowerCase() ?? ''

function skippedSite(url: string) {
  const u = decodeURIComponent(url).toLowerCase()
  const fromEnv = ((globalThis as unknown as { process?: { env?: Env } }).process?.env?.SKIP_SHAREPOINT_SITES ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
  if ([...SKIP_SITES, ...fromEnv].some((part) => u.includes(part.toLowerCase()))) return true
  const root = siteRoot(url)
  return !!root && (lockedSites.get(root) ?? 0) > Date.now()
}

async function searchExcelFiles(token: string): Promise<{ sites: number; files: FoundFile[]; note?: string }> {
  let lastError = ''
  for (const region of ['IND', 'APC', 'NAM', 'EUR', 'GBR']) {
    const first = await searchPage(token, region, 0)
    if (!first.ok) {
      lastError = first.error
      if (/region/i.test(lastError)) continue // wrong region: try the next
      return { sites: 0, files: [], note: `Microsoft Search: ${lastError}` }
    }
    const all = [...first.files]
    for (let from = 100; from < 400 && first.more; from += 100) {
      const next = await searchPage(token, region, from)
      if (!next.ok) break
      all.push(...next.files)
      if (!next.more) break
    }
    const files = all.filter((f) => !skippedSite(f.url)).sort((a, b) => (b.lastModified ?? '').localeCompare(a.lastModified ?? ''))
    return { sites: new Set(files.map((f) => f.site)).size, files, note: `found with Microsoft Search (region ${region})` }
  }
  return { sites: 0, files: [], note: lastError || 'Microsoft Search found nothing' }
}

async function searchPage(
  token: string,
  region: string,
  from: number,
): Promise<{ ok: true; files: FoundFile[]; more: boolean } | { ok: false; error: string }> {
  {
    const res = await fetch('https://graph.microsoft.com/v1.0/search/query', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [{ entityTypes: ['driveItem'], query: { queryString: 'filetype:xlsx' }, region, from, size: 100 }],
      }),
      signal: AbortSignal.timeout(20_000),
    })
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string }
      value?: {
        hitsContainers?: {
          moreResultsAvailable?: boolean
          hits?: {
            resource?: {
              id?: string
              name?: string
              webUrl?: string
              lastModifiedDateTime?: string
              parentReference?: { siteId?: string; driveId?: string; path?: string }
            }
          }[]
        }[]
      }[]
    }
    if (!res.ok) return { ok: false, error: body.error?.message ?? `HTTP ${res.status}` }
    const container = body.value?.[0]?.hitsContainers?.[0]
    const hits = container?.hits ?? []
    const files: FoundFile[] = hits
      .map((h) => h.resource)
      .filter((r): r is NonNullable<typeof r> => !!r?.name && !!r.webUrl)
      .map((r) => {
        const site = r.webUrl!.match(/\/sites\/([^/]+)/)?.[1] ?? r.webUrl!.match(/https:\/\/([^/]+)/)?.[1] ?? ''
        return {
          site: decodeURIComponent(site),
          name: r.name!,
          path: '',
          lastModified: r.lastModifiedDateTime,
          url: r.webUrl!,
          driveId: r.parentReference?.driveId,
          itemId: r.id,
        }
      })
    return { ok: true, files, more: !!container?.moreResultsAvailable }
  }
}

/* Workbooks the dashboard can use, picked by file name from the search results (newest copy wins).
   Payroll, candidate and other personal-data sheets are never picked, per the BRD's privacy rules. */
const CANDIDATES: { category: string; match: RegExp }[] = [
  { category: 'active_leads', match: /^active leads sheet\.xlsx$/i },
  { category: 'active_leads', match: /^active leads\.xlsx$/i },
  { category: 'campaign_leads', match: /^leads of both campaign\.xlsx$/i },
  { category: 'campaign_leads', match: /^campaign leadsspreadsheet\.xlsx$/i },
  { category: 'campaign_leads', match: /^campaign leads\.xlsx$/i },
  { category: 'marketing_budget', match: /^ads_budget_trevita_godrej_konu/i },
  { category: 'marketing_budget', match: /^konu_meta_ads_budget_nov2026/i },
  { category: 'marketing_budget', match: /^meta_ads_monthly_budget/i },
  { category: 'company_budget', match: /^konu budget\.xlsx$/i },
  { category: 'scraped_data', match: /^scraped data for real estate agents/i },
]
const NEVER = /salary|payroll|candidate|hiring|reimburse|timesheet|students|schedule|contacts_|customer\.xlsx/i

export async function inspectCandidates(env: Env): Promise<ExcelCheck> {
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) return { ok: false, error: 'Azure app details are not set', missing }
  try {
    const token = await graphToken(env)
    const found = await searchExcelFiles(token)
    const picks: (WorkbookRef & { driveId?: string; itemId?: string })[] = []
    for (const c of CANDIDATES) {
      const hit = found.files.find((f) => c.match.test(f.name) && !NEVER.test(f.name)) // newest first
      if (hit) picks.push({ url: hit.url, category: c.category, driveId: hit.driveId, itemId: hit.itemId })
    }
    const workbooks = await Promise.all(picks.map((p) => inspectWorkbook(token, p)))
    return { ok: true, checkedAt: new Date().toISOString(), permissions: rolesOf(token), workbooks }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Microsoft request failed' }
  }
}

/* ---------- Team files: every Excel file, grouped, for the Overview page ---------- */

export type TeamFile = { id: string; name: string; url: string; owner: string; lastModified: string | null; copies: number }
export type FileGroup = { id: string; name: string; files: TeamFile[] }
export type TeamFiles =
  | { ok: true; checkedAt: string; groups: FileGroup[]; total: number; hidden: number }
  | { ok: false; error: string; missing?: string[] }

// First match wins, so the more specific groups come first.
const GROUPS: { id: string; name: string; match: RegExp }[] = [
  { id: 'campaign-leads', name: 'Campaign leads', match: /campaign\s?leads|leads of both campaign|leads from meta|leads forms/i },
  { id: 'sales-leads', name: 'Sales leads & clients', match: /active leads|agent leads|co-?working leads|cold calling|client|investor/i },
  { id: 'ads', name: 'Ad budgets & campaigns', match: /ads?[\s_]+budget|meta[\s_]+ads|active-campaigns|campaign[\s_]+template/i },
  { id: 'content', name: 'Content & social', match: /content|linke?d?in/i },
  { id: 'finance', name: 'Finance & budgets', match: /p&l|konu budget|assets tracking/i },
  { id: 'property', name: 'Properties & land', match: /land bank|plot|residential|k report|propert/i },
  { id: 'data', name: 'Data', match: /scraped|research|rescarch/i },
]

// From ".../personal/suresh_karupolu_konu_co_in/Documents/..." to "Suresh Karupolu".
// plain words for where a file lives: someone's OneDrive or a named SharePoint site
function whereIs(url: string) {
  const u = decodeURIComponent(url)
  if (/\/personal\//.test(u)) return `${ownerOf(url)}’s OneDrive`
  const site = u.match(/\/(?:sites|teams)\/([^/?#]+)/)?.[1]
  return site ? `the “${site}” SharePoint site` : 'the main SharePoint site'
}

function ownerOf(url: string) {
  const m = decodeURIComponent(url).match(/\/personal\/([^/]+)/)
  if (!m) return 'Shared'
  return m[1]
    .replace(/_konu_co_in\d*$/, '')
    .split('_')
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ')
}

let filesCache: { at: number; data: TeamFiles } | null = null

export async function teamFiles(env: Env, force = false): Promise<TeamFiles> {
  if (!force && filesCache && Date.now() - filesCache.at < 120_000) return filesCache.data
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) return { ok: false, error: 'Azure app details are not set', missing }
  try {
    const token = await graphToken(env)
    const found = await searchExcelFiles(token)
    if (!found.files.length && found.note && !/found with/.test(found.note)) return { ok: false, error: found.note }

    // one entry per file name: the newest copy, with how many copies exist
    const byName = new Map<string, TeamFile>()
    let hidden = 0
    for (const f of found.files) {
      if (NEVER.test(f.name)) {
        hidden++
        continue
      }
      const key = f.name.toLowerCase().replace(/\s*\(\d+\)(?=\.xlsx?$)/, '')
      const prev = byName.get(key)
      if (prev) {
        prev.copies++
        continue // files arrive newest first
      }
      byName.set(key, {
        id: f.itemId ?? f.url,
        name: f.name.replace(/\.xlsx?$/i, '').replace(/\s*\(\d+\)$/, '').replace(/_+/g, ' ').trim(),
        url: f.url,
        owner: ownerOf(f.url),
        lastModified: f.lastModified ?? null,
        copies: 1,
      })
    }
    const groups: FileGroup[] = [...GROUPS.map((g) => ({ id: g.id, name: g.name, files: [] as TeamFile[] })), { id: 'other', name: 'Other', files: [] }]
    for (const f of byName.values()) {
      const g = GROUPS.find((x) => x.match.test(f.name)) ?? { id: 'other' }
      groups.find((x) => x.id === g.id)!.files.push(f)
    }
    const data: TeamFiles = {
      ok: true,
      checkedAt: new Date().toISOString(),
      groups: groups.filter((g) => g.files.length),
      total: byName.size,
      hidden,
    }
    filesCache = { at: Date.now(), data }
    return data
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Microsoft request failed' }
  }
}

export async function checkExcel(env: Env): Promise<ExcelCheck> {
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) return { ok: false, error: 'Azure app details are not set', missing }
  try {
    const token = await graphToken(env)
    const refs = parseWorkbooks(env.SHAREPOINT_WORKBOOK_URLS)
    const workbooks = await Promise.all(refs.map((r) => inspectWorkbook(token, r)))
    const found = refs.length === 0 ? await findExcelFiles(token) : undefined
    return { ok: true, checkedAt: new Date().toISOString(), permissions: rolesOf(token), workbooks, found }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Microsoft request failed' }
  }
}

/* =====================================================================================
   Business data: Sales and Finance, read live from the team's sheets.
   Only totals leave the server: no client names, phone numbers or e-mails.
   ===================================================================================== */

type Grid = { name: string; headers: string[]; rows: { v: unknown[]; t: string[] }[]; asOf: string | null }
export type SourceRef = { key: string; name: string; url: string; lastModified: string | null; owner: string; tabs: string[] }
export type Count = { label: string; count: number; stage?: Stage }
export type Stage = 'New' | 'In discussion' | 'Site visit' | 'Negotiation' | 'On hold' | 'Closed' | 'Lost' | 'Not mentioned' | 'Other'
export const STAGES: Stage[] = ['New', 'In discussion', 'Site visit', 'Negotiation', 'On hold', 'Closed', 'Lost', 'Not mentioned', 'Other']

export type SalesSummary = {
  pipeline: {
    total: number
    stages: { stage: Stage; count: number }[]
    raw: Count[]
    byOwner: { owner: string; total: number; stages: Partial<Record<Stage, number>> }[]
    byRequirement: Count[]
    mandates: number
    kReport: Count[]
    asOf: string | null
  }
  leads: {
    total: number
    stages: { stage: Stage; count: number }[]
    raw: Count[]
    bySalesPerson: { name: string; total: number; overdue: number; revenue: number }[]
    expectedRevenue: number
    followUps: { overdue: number; today: number; next7: number; later: number; none: number }
    unreadDates: string[] // follow-up entries that are not a readable date, so they can be fixed in the sheet
    calendar: { date: string; count: number }[] // next 14 days
  }
  siteVisits: { leads: number; done: number; pending: number; rejected: number; sourced: number; upcoming: { date: string; count: number }[] }
  calling: { total: number; raw: Count[]; stages: { stage: Stage; count: number }[] }
  campaigns: {
    total: number
    followedUp: number
    projects: { project: string; leads: number; followedUp: number; stages: { stage: Stage; count: number }[] }[]
    byMonth: { month: string; count: number }[]
    inventoryRequests: number
  }
}

export type FinanceSummary = {
  closures: {
    deals: number
    dealValue: number
    commission: number
    tokens: number
    received: number
    invoiced: number
    paid: number
    items: {
      label: string
      dealValue: number | null
      commission: number | null
      token: number | null
      invoiced: boolean
      paid: boolean
      expectedBy: string | null
      payment: string
    }[]
  }
  pipelineRevenue: { total: number; byStage: { stage: Stage; amount: number; count: number }[] }
  revenuePlan: { total: number; byMonth: { month: string; amount: number; count: number }[]; lastModified: string | null }
  adPlan: { title: string; projects: { project: string; daily: number; monthly: number; gst: number; total: number }[]; monthly: number; total: number; lastModified: string | null }
}

export type BizAlert = { id: string; team: 'sales' | 'finance'; level: 'bad' | 'warn'; text: string; since: string }
// a sheet the server found but Microsoft would not open (locked site, departed user's OneDrive, no access)
export type BlockedSheet = { key: string; name: string; url: string; where: string; error: string }

export type Business =
  | { ok: true; checkedAt: string; sales: SalesSummary; finance: FinanceSummary; alerts: BizAlert[]; sources: SourceRef[]; unmapped: string[]; blocked: BlockedSheet[] }
  | { ok: false; error: string; missing?: string[] }

/* ---------- parsing helpers ---------- */

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

// Indian money: "₹ 1,20,000/-", "1.2 L", "50 lakhs", "1 Cr", "12k"; numbers pass through.
export function money(v: unknown, t = ''): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const s = (t || cell(v)).toLowerCase().replace(/rs\.?|inr|₹|\/-|,|\s/g, '')
  const m = s.match(/^(-?\d+(?:\.\d+)?)(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)?$/)
  if (!m) return null
  const n = Number(m[1])
  const unit = m[2] ?? ''
  if (/^c/.test(unit)) return n * 1e7
  if (/^l/.test(unit)) return n * 1e5
  if (unit === 'k') return n * 1e3
  return n
}

const pct = (t: string) => {
  const m = t.replace(/\s/g, '').match(/^(\d+(?:\.\d+)?)%$/)
  return m ? Number(m[1]) / 100 : null
}

const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 ? dt.toISOString().slice(0, 10) : null
}

// Excel serial dates, Indian day-first formats, ISO and "28 Nov 2026".
export function date(v: unknown, t = ''): string | null {
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000).toISOString().slice(0, 10)
  }
  const s = (t || cell(v)).trim()
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  // no year written ("5th Dec", "Dec 5", "05/12"): the nearest such date to today
  const thisYear = new Date(Date.now() + 5.5 * 3600_000).getUTCFullYear()
  const nearest = (mon: number, day: number) => {
    const cands = [thisYear - 1, thisYear, thisYear + 1].map((y) => iso(y, mon, day)).filter((x): x is string => !!x)
    const now = Date.now()
    return cands.sort((x, y) => Math.abs(Date.parse(x) - now) - Math.abs(Date.parse(y) - now))[0] ?? null
  }
  const monIdx = (w: string) => 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(w.slice(0, 3).toLowerCase()) / 3 + 1
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[-\s.]*([a-z]{3,9})\.?$/i)
  if (m && monIdx(m[2]) >= 1) return nearest(monIdx(m[2]), +m[1])
  m = s.match(/^([a-z]{3,9})\.?[-\s]*(\d{1,2})(?:st|nd|rd|th)?$/i)
  if (m && monIdx(m[1]) >= 1) return nearest(monIdx(m[1]), +m[2])
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})$/)
  if (m) return nearest(+m[2], +m[1])
  m = s.match(/^([a-z]{3,9})[-\s,']*(\d{2,4})$/i) // "Apr 2026", "April-26": first of the month
  if (m) {
    const mon = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].slice(0, 3).toLowerCase())
    if (mon >= 0) return iso(m[2].length === 2 ? 2000 + +m[2] : +m[2], mon / 3 + 1, 1)
  }
  m = s.match(/^(\d{1,2})[-\s]([a-z]{3,9})[-\s,]*(\d{2,4})/i)
  if (m) {
    const mon = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].slice(0, 3).toLowerCase())
    if (mon >= 0) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], mon / 3 + 1, +m[1])
  }
  return null
}

// Free-text status → pipeline stage. "Lost" is checked first so "closed lost" never counts as a win.
export function stageOf(label: string): Stage {
  const s = norm(label)
  if (!s || s === '-' || s === 'na' || s === 'n/a' || s === 'not updated') return 'Not mentioned'
  // an amount typed into the status column is a data slip, not a status
  if (money(undefined, label.replace(/[–-]\s*[\d.]+\s*(l|cr|k)?$/i, '')) !== null) return 'Not mentioned'
  if (/not interested|not intrested|lost|reject|dead|drop|dnd|wrong|invalid|junk|fake|not reachable|unreachable|switch(ed)? off|no response|not responding|not answering|rnr|busy|cold|spam|duplicate|already (bought|purchased)|no prospect/.test(s)) return 'Lost'
  if (/\bhold\b|paused|on hold/.test(s)) return 'On hold'
  if (/closed|closure|won|booked|booking|registered|registration|deal done|token|sold|agreement/.test(s)) return 'Closed'
  if (/negotiat|price discuss|offer|final(i[sz]ed|ising|izing|ised)/.test(s)) return 'Negotiation'
  if (/site ?visit|visit|visited|sv done|sv |inspection|showed|shown|shor?t ?listed/.test(s)) return 'Site visit'
  if (/inte?r?est|hot|warm|follow|call|in progress|active|discussion|meeting|shared?|send|sourc|inventory|requirement|options|considering|thinking|positive|budget|mandate|pending|available|k ?report|potential|looking for|covered|suitable|working on/.test(s)) return 'In discussion'
  if (/new|fresh|yet to|not (yet )?contacted|to be called|open/.test(s)) return 'New'
  return 'Other'
}

const truthy = (t: string) => /^(yes|y|done|completed|complete|true|raised|paid|received|visited|✓|✔)/i.test(t.trim())

function countBy(values: string[], withStage = true): Count[] {
  const map = new Map<string, Count>()
  for (const raw of values) {
    const label = raw.trim() || 'Not mentioned'
    const key = norm(label)
    const c = map.get(key) ?? { label, count: 0, ...(withStage ? { stage: stageOf(raw) } : {}) }
    c.count++
    map.set(key, c)
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}

function stageTotals(counts: Count[]) {
  return STAGES.map((stage) => ({ stage, count: counts.filter((c) => c.stage === stage).reduce((s, c) => s + c.count, 0) })).filter((x) => x.count > 0)
}

// Column index by header pattern (headers carry dates that change, e.g. "Latest Follow-up (28-11-2026)").
const colOf = (g: Grid, re: RegExp) => g.headers.findIndex((h) => re.test(h))
const textAt = (r: Grid['rows'][number], i: number) => (i < 0 ? '' : (r.t[i] ?? cell(r.v[i])).trim())
const valAt = (r: Grid['rows'][number], i: number) => (i < 0 ? undefined : r.v[i])

const titleCase = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase())

/* ---------- reading sheets ---------- */

async function readGrids(token: string, f: FoundFile): Promise<Grid[]> {
  if (!f.driveId || !f.itemId) return []
  const base = `/drives/${encodeURIComponent(f.driveId)}/items/${encodeURIComponent(f.itemId)}/workbook`
  const list = await graph<{ value: { id: string; name: string; visibility?: string }[] }>(token, `${base}/worksheets?$select=id,name,visibility`)
  const grids: Grid[] = []
  for (const ws of list.value.filter((w) => w.visibility !== 'Hidden' && w.visibility !== 'VeryHidden')) {
    const used = await graph<{ values?: unknown[][]; text?: string[][] }>(
      token,
      `${base}/worksheets('${encodeURIComponent(ws.id)}')/usedRange(valuesOnly=true)?$select=values,text`,
    )
    const values = used.values ?? []
    const text = used.text ?? []
    const hi = Math.max(0, values.slice(0, 5).findIndex((r) => r.filter((c) => cell(c)).length >= 2))
    const headers = (values[hi] ?? []).map(cell)
    const rows = values
      .slice(hi + 1)
      .map((v, i) => ({ v, t: (text[hi + 1 + i] ?? []).map((x) => String(x ?? '')) }))
      .filter((r) => r.v.some((c) => cell(c)))
    const asOfHeader = headers.map((h) => date(undefined, h.match(/\(([^)]+)\)/)?.[1] ?? '')).find(Boolean) ?? null
    grids.push({ name: ws.name.trim(), headers, rows, asOf: asOfHeader })
  }
  return grids
}

const tab = (grids: Grid[], re: RegExp) => grids.find((g) => re.test(g.name))

/* ---------- Sales ---------- */

function salesFrom(active: Grid[], campaignBooks: Grid[][], today: string): SalesSummary {
  const in7 = addDaysIso(today, 7)

  // 1. Active pipeline
  const pl = tab(active, /^active leads$/i)
  const plCol = pl ? { lead: colOf(pl, /^lead$/i), req: colOf(pl, /^requirement$/i), mandate: colOf(pl, /mandate/i), poc: colOf(pl, /^poc$/i), status: colOf(pl, /pipeline status/i), k: colOf(pl, /k report/i) } : null
  const plRows = pl && plCol ? pl.rows.filter((r) => textAt(r, plCol.lead)) : []
  const plRaw = countBy(plRows.map((r) => textAt(r, plCol!.status)))
  const owners = new Map<string, { owner: string; total: number; stages: Partial<Record<Stage, number>> }>()
  for (const r of plRows) {
    const owner = titleCase(textAt(r, plCol!.poc)) || 'Not mentioned'
    const o = owners.get(owner) ?? { owner, total: 0, stages: {} }
    const st = stageOf(textAt(r, plCol!.status))
    o.total++
    o.stages[st] = (o.stages[st] ?? 0) + 1
    owners.set(owner, o)
  }
  const mandateTab = tab(active, /^mandates?$/i)

  // 2. Leads with follow-up dates and expected revenue
  const ld = tab(active, /^leads$/i)
  const ldCol = ld ? { name: colOf(ld, /lead name/i), status: colOf(ld, /^status$/i), sp: colOf(ld, /sales ?person/i), rev: colOf(ld, /closing revenue|revenue/i), fu: colOf(ld, /follow ?up date/i) } : null
  const ldRows = ld && ldCol ? ld.rows.filter((r) => textAt(r, ldCol.name)) : []
  const ldRaw = countBy(ldRows.map((r) => textAt(r, ldCol!.status)))
  const fu = { overdue: 0, today: 0, next7: 0, later: 0, none: 0 }
  const cal = new Map<string, number>()
  const people = new Map<string, { name: string; total: number; overdue: number; revenue: number }>()
  let expectedRevenue = 0
  const unreadDates = new Set<string>()
  for (const r of ldRows) {
    const st = stageOf(textAt(r, ldCol!.status))
    const open = st !== 'Closed' && st !== 'Lost'
    const d = date(valAt(r, ldCol!.fu), textAt(r, ldCol!.fu))
    if (!d && textAt(r, ldCol!.fu)) unreadDates.add(textAt(r, ldCol!.fu).slice(0, 40))
    const rev = money(valAt(r, ldCol!.rev), textAt(r, ldCol!.rev)) ?? 0
    if (open) expectedRevenue += rev
    const who = titleCase(textAt(r, ldCol!.sp)) || 'Not mentioned'
    const p = people.get(who) ?? { name: who, total: 0, overdue: 0, revenue: 0 }
    p.total++
    p.revenue += rev
    if (open) {
      if (!d) fu.none++
      else if (d < today) {
        fu.overdue++
        p.overdue++
      } else if (d === today) fu.today++
      else if (d <= in7) fu.next7++
      else fu.later++
      if (d && d >= today && d <= addDaysIso(today, 13)) cal.set(d, (cal.get(d) ?? 0) + 1)
    }
    people.set(who, p)
  }

  // 3. Site visits
  const sv = tab(active, /site ?visit/i)
  const svCol = sv ? { lead: colOf(sv, /^lead$/i), sourced: colOf(sv, /property sourced/i), rejected: colOf(sv, /rejected/i), done: colOf(sv, /^site visit$/i), ytc: colOf(sv, /ytc|yet to/i), exp: colOf(sv, /expected date/i) } : null
  const svRows = sv && svCol ? sv.rows.filter((r) => textAt(r, svCol.lead)) : []
  const amount = (r: Grid['rows'][number], i: number) => {
    const t = textAt(r, i)
    const n = money(valAt(r, i), t)
    return n !== null ? n : truthy(t) ? 1 : 0
  }
  const svUpcoming = new Map<string, number>()
  for (const r of svRows) {
    const d = date(valAt(r, svCol!.exp), textAt(r, svCol!.exp))
    if (d && d >= today) svUpcoming.set(d, (svUpcoming.get(d) ?? 0) + 1)
  }

  // 4. Interns' calling
  const cs = tab(active, /calling/i)
  const csStatus = cs ? colOf(cs, /status|action/i) : -1
  const csName = cs ? colOf(cs, /^name$/i) : -1
  const csRows = cs ? cs.rows.filter((r) => textAt(r, csName)) : []
  const csRaw = countBy(csRows.map((r) => textAt(r, csStatus)))

  // 5. Ad leads and how well they were followed up
  const projects = new Map<string, { project: string; leads: number; followedUp: number; counts: string[] }>()
  const months = new Map<string, number>()
  let inventoryRequests = 0
  for (const book of campaignBooks) {
    for (const g of book) {
      if (/inventory/i.test(g.name)) {
        inventoryRequests += g.rows.length
        continue
      }
      const created = colOf(g, /^created_time$/i)
      if (created < 0) continue
      const status = (() => {
        const c = colOf(g, /^client status$/i)
        return c >= 0 ? c : colOf(g, /^lead_status$/i)
      })()
      const notes = g.headers.map((h, i) => (/remark|update|follow ?up|requirement/i.test(h) ? i : -1)).filter((i) => i >= 0)
      const campCol = colOf(g, /^campaign_name$/i)
      for (const r of g.rows) {
        const d = date(valAt(r, created), textAt(r, created))
        if (d) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1)
        const proj = projectOf(`${g.name} ${textAt(r, campCol)}`)
        const p = projects.get(proj) ?? { project: proj, leads: 0, followedUp: 0, counts: [] }
        const st = textAt(r, status)
        p.leads++
        // Meta fills lead_status itself; only a person-written status or note counts as followed up
        const human = colOf(g, /^client status$/i) >= 0 ? st : ''
        if (human || notes.some((i) => textAt(r, i))) p.followedUp++
        p.counts.push(st)
        projects.set(proj, p)
      }
    }
  }
  const projList = [...projects.values()]
    .map((p) => ({ project: p.project, leads: p.leads, followedUp: p.followedUp, stages: stageTotals(countBy(p.counts)) }))
    .sort((a, b) => b.leads - a.leads)

  return {
    pipeline: {
      total: plRows.length,
      stages: stageTotals(plRaw),
      raw: plRaw,
      byOwner: [...owners.values()].sort((a, b) => b.total - a.total),
      byRequirement: countBy(plRows.map((r) => titleCase(textAt(r, plCol!.req))), false).slice(0, 8),
      mandates: mandateTab ? mandateTab.rows.length : plRows.filter((r) => /mandate|yes/i.test(textAt(r, plCol!.mandate))).length,
      kReport: countBy(plRows.map((r) => textAt(r, plCol!.k)), false),
      asOf: pl?.asOf ?? null,
    },
    leads: {
      total: ldRows.length,
      stages: stageTotals(ldRaw),
      raw: ldRaw,
      bySalesPerson: [...people.values()].sort((a, b) => b.total - a.total),
      expectedRevenue,
      followUps: fu,
      unreadDates: [...unreadDates].slice(0, 12),
      calendar: Array.from({ length: 14 }, (_, i) => {
        const d = addDaysIso(today, i)
        return { date: d, count: cal.get(d) ?? 0 }
      }),
    },
    siteVisits: {
      leads: svRows.length,
      done: svRows.reduce((s, r) => s + amount(r, svCol!.done), 0),
      pending: svRows.reduce((s, r) => s + amount(r, svCol!.ytc), 0),
      rejected: svRows.reduce((s, r) => s + amount(r, svCol!.rejected), 0),
      sourced: svRows.reduce((s, r) => s + amount(r, svCol!.sourced), 0),
      upcoming: [...svUpcoming.entries()].sort().map(([date, count]) => ({ date, count })),
    },
    calling: { total: csRows.length, raw: csRaw, stages: stageTotals(csRaw) },
    campaigns: {
      total: projList.reduce((s, p) => s + p.leads, 0),
      followedUp: projList.reduce((s, p) => s + p.followedUp, 0),
      projects: projList,
      byMonth: [...months.entries()].sort().map(([month, count]) => ({ month, count })),
      inventoryRequests,
    },
  }
}

/* ---------- Finance ---------- */

function financeFrom(active: Grid[], leads: SalesSummary['leads'], ldGrid: Grid | undefined, budget: Grid[], budgetModified: string | null, adBook: Grid[], adModified: string | null, adName: string): FinanceSummary {
  // Closures: deal value → commission → token → 20% → invoice → payment
  const cl = tab(active, /clos/i)
  const items: FinanceSummary['closures']['items'] = []
  if (cl) {
    const c = {
      name: colOf(cl, /client/i),
      deal: colOf(cl, /deal value/i),
      comm: colOf(cl, /commission/i),
      token: colOf(cl, /token/i),
      twenty: colOf(cl, /20 ?%/i),
      inv: colOf(cl, /invoice/i),
      exp: colOf(cl, /expected/i),
      pay: colOf(cl, /^payment$/i),
    }
    cl.rows
      .filter((r) => textAt(r, c.name) || textAt(r, c.deal))
      .forEach((r, i) => {
        const deal = money(valAt(r, c.deal), textAt(r, c.deal))
        const commText = textAt(r, c.comm)
        const rate = pct(commText)
        const commission = rate !== null && deal !== null ? deal * rate : money(valAt(r, c.comm), commText)
        const payText = textAt(r, c.pay)
        const paidAmount = money(valAt(r, c.pay), payText)
        items.push({
          label: `Deal ${i + 1}`,
          dealValue: deal,
          commission,
          token: money(valAt(r, c.token), textAt(r, c.token)),
          invoiced: truthy(textAt(r, c.inv)) || money(valAt(r, c.inv), textAt(r, c.inv)) !== null,
          paid: truthy(payText) || (paidAmount !== null && paidAmount > 0),
          expectedBy: date(valAt(r, c.exp), textAt(r, c.exp)),
          payment: paidAmount !== null ? '' : payText,
        })
      })
  }
  const sum = (f: (x: (typeof items)[number]) => number | null) => items.reduce((s, x) => s + (f(x) ?? 0), 0)

  // Revenue still in the pipeline (Leads tab "Closing revenue"), by stage
  const byStage = new Map<Stage, { stage: Stage; amount: number; count: number }>()
  if (ldGrid) {
    const st = colOf(ldGrid, /^status$/i)
    const rv = colOf(ldGrid, /closing revenue|revenue/i)
    const nm = colOf(ldGrid, /lead name/i)
    for (const r of ldGrid.rows.filter((x) => textAt(x, nm))) {
      const a = money(valAt(r, rv), textAt(r, rv))
      if (!a) continue
      const s = stageOf(textAt(r, st))
      const e = byStage.get(s) ?? { stage: s, amount: 0, count: 0 }
      e.amount += a
      e.count++
      byStage.set(s, e)
    }
  }

  // Revenue plan (KONU BUDGET → Master Data): revenue by expected month
  const md = tab(budget, /master/i)
  const plan = new Map<string, { month: string; amount: number; count: number }>()
  if (md) {
    const rv = colOf(md, /^revenue$/i)
    const em = colOf(md, /expected month/i)
    for (const r of md.rows) {
      const a = money(valAt(r, rv), textAt(r, rv))
      if (!a) continue
      const raw = textAt(r, em)
      const d = date(valAt(r, em), raw)
      const month = d ? d.slice(0, 7) : raw || 'No month'
      const e = plan.get(month) ?? { month, amount: 0, count: 0 }
      e.amount += a
      e.count++
      plan.set(month, e)
    }
  }

  // Planned ad spend per project (Konu_Meta_Ads_Budget → Summary)
  const sm = tab(adBook, /summary/i)
  const adProjects: FinanceSummary['adPlan']['projects'] = []
  if (sm) {
    const c = { p: colOf(sm, /^project$/i), d: colOf(sm, /daily/i), m: colOf(sm, /monthly/i), g: colOf(sm, /gst/i), t: colOf(sm, /total/i) }
    for (const r of sm.rows) {
      const name = textAt(r, c.p)
      if (!name || /total|grand/i.test(name)) continue
      const monthly = money(valAt(r, c.m), textAt(r, c.m))
      if (monthly === null) continue
      adProjects.push({
        project: projectOf(name) === 'Other' ? titleCase(name) : projectOf(name),
        daily: money(valAt(r, c.d), textAt(r, c.d)) ?? 0,
        monthly,
        gst: money(valAt(r, c.g), textAt(r, c.g)) ?? 0,
        total: money(valAt(r, c.t), textAt(r, c.t)) ?? monthly,
      })
    }
  }

  return {
    closures: {
      deals: items.length,
      dealValue: sum((x) => x.dealValue),
      commission: sum((x) => x.commission),
      tokens: sum((x) => x.token),
      received: items.filter((x) => x.paid).reduce((s, x) => s + (x.commission ?? 0), 0),
      invoiced: items.filter((x) => x.invoiced).length,
      paid: items.filter((x) => x.paid).length,
      items,
    },
    // only money that can still come in: closed deals sit in Closures, lost ones are gone
    pipelineRevenue: (() => {
      const open = STAGES.filter((s) => s !== 'Lost' && s !== 'Closed')
        .map((s) => byStage.get(s))
        .filter((x): x is NonNullable<typeof x> => !!x)
      return { total: open.reduce((s, x) => s + x.amount, 0) || leads.expectedRevenue, byStage: open }
    })(),
    revenuePlan: {
      total: [...plan.values()].reduce((s, x) => s + x.amount, 0),
      byMonth: [...plan.values()].sort((a, b) => monthRank(a.month) - monthRank(b.month) || a.month.localeCompare(b.month)),
      lastModified: budgetModified,
    },
    adPlan: {
      title: adName.replace(/\.xlsx?$/i, '').replace(/_+/g, ' '),
      projects: adProjects,
      monthly: adProjects.reduce((s, x) => s + x.monthly, 0),
      total: adProjects.reduce((s, x) => s + x.total, 0),
      lastModified: adModified,
    },
  }
}

// "2026-04" sorts by date; "April" by calendar order; anything else last
function monthRank(m: string) {
  if (/^\d{4}-\d{2}$/.test(m)) return Number(m.replace('-', ''))
  const i = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m.trim().slice(0, 3).toLowerCase())
  return i >= 0 ? 300000 + i : 999999
}

/* ---------- alerts: computed on every check, so they appear and clear by themselves ---------- */

function bizAlerts(sales: SalesSummary, fin: FinanceSummary, activeModified: string | null, today: string): BizAlert[] {
  const out: BizAlert[] = []
  const rupee = (n: number) => `₹${new Intl.NumberFormat('en-IN').format(Math.round(n))}`
  const f = sales.leads.followUps
  if (f.overdue > 0) out.push({ id: 'fu-overdue', team: 'sales', level: f.overdue > 5 ? 'bad' : 'warn', text: `${f.overdue} follow-up${f.overdue > 1 ? 's' : ''} overdue`, since: `${today}T00:00:00+05:30` })
  const c = sales.campaigns
  const notFollowed = c.total - c.followedUp
  if (c.total >= 10 && notFollowed / c.total > 0.4) {
    out.push({ id: 'ad-leads-idle', team: 'sales', level: 'warn', text: `${notFollowed} of ${c.total} ad leads have no follow-up noted`, since: `${today}T00:00:00+05:30` })
  }
  if (activeModified && Date.now() - new Date(activeModified).getTime() > 3 * 86_400_000) {
    out.push({ id: 'sheet-stale', team: 'sales', level: 'warn', text: 'Active Leads Sheet not updated for 3+ days', since: activeModified })
  }
  for (const x of fin.closures.items) {
    if (!x.paid && x.expectedBy && x.expectedBy < today) {
      out.push({ id: `pay-${x.label}`, team: 'finance', level: 'bad', text: `${x.label}: payment${x.commission ? ` of ${rupee(x.commission)}` : ''} was expected by ${x.expectedBy.split('-').reverse().join('-')}`, since: `${x.expectedBy}T00:00:00+05:30` })
    }
    if (!x.invoiced && (x.token ?? 0) > 0) {
      out.push({ id: `inv-${x.label}`, team: 'finance', level: 'warn', text: `${x.label}: token received but no invoice raised`, since: `${today}T00:00:00+05:30` })
    }
  }
  if (fin.revenuePlan.lastModified && Date.now() - new Date(fin.revenuePlan.lastModified).getTime() > 60 * 86_400_000) {
    out.push({ id: 'plan-stale', team: 'finance', level: 'warn', text: 'Revenue plan (KONU BUDGET) not updated for 2+ months', since: fin.revenuePlan.lastModified })
  }
  return out
}

function addDaysIso(isoDate: string, n: number) {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// same project names as the Meta connector, so sheets and ads line up
const BIZ_PROJECTS: [RegExp, string][] = [
  [/rainbow|navin|naveen|_rm_/i, 'Rainbow Meadows'],
  [/my_?\s?secure/i, 'MySecure'],
  [/mango|hitend/i, 'Mango Leaf Villa'],
  [/patiganapur/i, 'Patiganapur'],
  [/sai\s?krishna/i, 'Sri Sai Krishna'],
  [/trevita/i, 'Trevita'],
  [/godrej/i, 'Godrej'],
  [/cyber\s?city/i, 'Cyber City Opus'],
  [/konu/i, 'Konu brand'],
]
const projectOf = (s: string) => BIZ_PROJECTS.find(([re]) => re.test(s))?.[1] ?? 'Other'

/* ---------- the endpoint ---------- */

const SOURCES: { key: string; match: RegExp }[] = [
  { key: 'active', match: /^active leads sheet\.xlsx$/i },
  { key: 'campaignA', match: /^leads of both campaign\.xlsx$/i },
  { key: 'campaignB', match: /^campaign leads\.xlsx$/i },
  { key: 'budget', match: /^konu budget\.xlsx$/i },
  { key: 'adPlan', match: /^konu_meta_ads_budget/i },
]

let bizCache: { at: number; data: Business } | null = null

export async function business(env: Env, force = false): Promise<Business> {
  if (!force && bizCache && Date.now() - bizCache.at < 120_000) return bizCache.data
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) return { ok: false, error: 'Azure app details are not set', missing }
  try {
    const token = await graphToken(env)
    const found = await searchExcelFiles(token)
    const copies = (re: RegExp) => found.files.filter((f) => re.test(f.name)) // newest copy first
    const files = Object.fromEntries(SOURCES.map((s) => [s.key, copies(s.match)[0]])) as Record<string, FoundFile | undefined>
    if (!files.active) return { ok: false, error: 'Could not find “Active Leads Sheet.xlsx” in SharePoint' }

    // read each sheet on its own. A locked site (423) is skipped quietly and the next copy elsewhere is tried;
    // any other failure names the file, so one bad sheet never hides every number
    const blocked: BlockedSheet[] = []
    const read = async (key: string): Promise<Grid[]> => {
      const match = SOURCES.find((s) => s.key === key)!.match
      for (const f of copies(match)) {
        if (skippedSite(f.url)) continue
        try {
          const grids = await readGrids(token, f)
          files[key] = f
          return grids
        } catch (e) {
          const error = (e instanceof Error ? e.message : 'Microsoft request failed').replace(/\.+$/, '')
          if (/Graph 423/.test(error)) {
            lockedSites.set(siteRoot(f.url), Date.now() + LOCKED_MS)
            continue
          }
          files[key] = f
          blocked.push({ key, name: f.name, url: f.url, where: whereIs(f.url), error })
          return []
        }
      }
      files[key] = undefined // no readable copy: the page shows that part as empty
      return []
    }
    const [active, campA, campB, budget, adBook] = await Promise.all(['active', 'campaignA', 'campaignB', 'budget', 'adPlan'].map(read))
    if (!files.active) return { ok: false, error: 'Every copy of “Active Leads Sheet.xlsx” is on a locked or skipped site' }
    const activeBlocked = blocked.find((x) => x.key === 'active')
    if (activeBlocked) {
      const others = blocked.filter((x) => x.key !== 'active').map((x) => `“${x.name}” (${x.where})`)
      return {
        ok: false,
        error: `“${activeBlocked.name}” in ${activeBlocked.where} could not be opened: ${activeBlocked.error}${others.length ? `. Also blocked: ${others.join(', ')}` : ''}`,
      }
    }

    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
    const sales = salesFrom(active, [campA, campB], today)
    const finance = financeFrom(active, sales.leads, tab(active, /^leads$/i), budget, files.budget?.lastModified ?? null, adBook, files.adPlan?.lastModified ?? null, files.adPlan?.name ?? '')
    const alerts = bizAlerts(sales, finance, files.active.lastModified ?? null, today)

    const sources: SourceRef[] = SOURCES.flatMap((s) => {
      const f = files[s.key]
      if (!f) return []
      const grids = { active, campaignA: campA, campaignB: campB, budget, adPlan: adBook }[s.key] ?? []
      return [{ key: s.key, name: f.name.replace(/\.xlsx?$/i, ''), url: f.url, lastModified: f.lastModified ?? null, owner: ownerOf(f.url), tabs: grids.map((g) => g.name) }]
    })
    // status labels that matched no stage, so the keyword list can be tuned
    const unmapped = [...sales.pipeline.raw, ...sales.leads.raw, ...sales.calling.raw].filter((c) => c.stage === 'Other').map((c) => c.label)

    const data: Business = { ok: true, checkedAt: new Date().toISOString(), sales, finance, alerts, sources, unmapped: [...new Set(unmapped)], blocked }
    bizCache = { at: Date.now(), data }
    return data
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Microsoft request failed' }
  }
}

/* ---------- Vercel handler: GET /api/excel?check=1 ---------- */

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
  if (req.query?.business === '1') {
    const biz = await business(env, req.query?.fresh === '1')
    res.setHeader('Cache-Control', 'no-store')
    res.status(biz.ok ? 200 : 502).json(biz)
    return
  }
  if (req.query?.files === '1') {
    const files = await teamFiles(env, req.query?.fresh === '1')
    res.setHeader('Cache-Control', 'no-store')
    res.status(files.ok ? 200 : 502).json(files)
    return
  }
  const data = req.query?.inspect === '1' ? await inspectCandidates(env) : await checkExcel(env)
  res.setHeader('Cache-Control', 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
