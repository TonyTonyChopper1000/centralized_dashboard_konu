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
    const files = all.sort((a, b) => (b.lastModified ?? '').localeCompare(a.lastModified ?? ''))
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

/* ---------- Vercel handler: GET /api/excel?check=1 ---------- */

type Req = { query?: Record<string, string | string[]> }
type Res = {
  setHeader: (k: string, v: string) => void
  status: (code: number) => { json: (body: unknown) => void }
}

export default async function handler(req: Req, res: Res) {
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  if (req.query?.files === '1') {
    const files = await teamFiles(env, req.query?.fresh === '1')
    res.setHeader('Cache-Control', files.ok ? 's-maxage=60, stale-while-revalidate=240' : 'no-store')
    res.status(files.ok ? 200 : 502).json(files)
    return
  }
  const data = req.query?.inspect === '1' ? await inspectCandidates(env) : await checkExcel(env)
  res.setHeader('Cache-Control', 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
