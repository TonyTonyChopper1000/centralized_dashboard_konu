// The marketing team's content plan, read from their Google Sheet: GET /api/social?plan=1. Read-only.
//
// Env: CONTENT_SHEET_URL  the sheet's link (or its id), shared with the service account's e-mail as Viewer
//      GOOGLE_ADS_KEY     the same service account key as Google Ads; its project also needs the Google Sheets API
//
// The layout isn't fixed: on every visible tab the heading row is found by its words, and a tab without a date
// column is left alone. A row whose date can't be read is counted in `skipped`, never guessed.

import { accessToken, readKey } from './_google-key.js'

type Env = Record<string, string | undefined>

export type PlanPlatform = 'instagram' | 'youtube' | 'facebook' | 'linkedin' | 'x' | 'other'
export type PlanItem = {
  id: string
  date: string // YYYY-MM-DD, as written in the sheet (India)
  time: string | null // HH:MM
  platforms: PlanPlatform[] // empty: the sheet doesn't say
  title: string
  format: string | null
  status: string | null
  owner: string | null
  link: string | null
}
export type ContentPlan =
  | { ok: true; connected: false; missing: string[]; note: string }
  | { ok: true; connected: true; fetchedAt: string; name: string; url: string; items: PlanItem[]; skipped: number }
  | { ok: false; error: string }

const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return y > 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/* A real date cell arrives as a day number. Typed text is read day first, the Indian way; without a year it takes the
   one that puts it nearest to today. */
export function dateOf(v: unknown, today: string): string | null {
  if (typeof v === 'number') return v > 36_526 && v < 73_050 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000).toISOString().slice(0, 10) : null
  const s = String(v ?? '').trim().toLowerCase()
  let m = s.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) return iso(+m[1], +m[2], +m[3])
  const near = (mo: number, d: number) => {
    const y = +today.slice(0, 4)
    const all = [y - 1, y, y + 1].map((x) => iso(x, mo, d)).filter((x): x is string => !!x)
    return all.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0] ?? null
  }
  const full = (y: string | undefined, mo: number, d: number) => (y ? iso(+y < 100 ? 2000 + +y : +y, mo, d) : near(mo, d))
  m = s.match(/\b(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?\b/)
  if (m) return full(m[3], +m[2], +m[1])
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(?:of\s+)?([a-z]{3})[a-z]*\.?(?:[\s,-]+'?(\d{4}|\d{2}))?\b/)
  if (m && MONTHS.includes(m[2])) return full(m[3], MONTHS.indexOf(m[2]) + 1, +m[1])
  m = s.match(/\b([a-z]{3})[a-z]*\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?\b(?:[\s,-]+(\d{4}))?/)
  if (m && MONTHS.includes(m[1])) return full(m[3], MONTHS.indexOf(m[1]) + 1, +m[2])
  return null
}

export function clockOf(v: unknown): string | null {
  const at = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  if (typeof v === 'number') return v % 1 ? at(Math.round((v % 1) * 1440) % 1440) : null
  const m = String(v ?? '').toLowerCase().match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/)
  if (!m || (!m[2] && !m[3])) return null
  const h = m[3] ? (+m[1] % 12) + (m[3].startsWith('p') ? 12 : 0) : +m[1]
  return h < 24 && +(m[2] ?? 0) < 60 ? at(h * 60 + +(m[2] ?? 0)) : null
}

const PLATFORM: [PlanPlatform, RegExp][] = [
  ['instagram', /\binsta(gram)?\b|\big\b/],
  ['youtube', /\byou\s?tube\b|\byt\b/],
  ['facebook', /\bface\s?book\b|\bfb\b/],
  ['linkedin', /\blinked\s?in\b|\bli\b/],
  ['x', /\btwitter\b|\bx\b/],
]
export function platformsOf(v: unknown): PlanPlatform[] {
  const s = String(v ?? '').trim().toLowerCase()
  if (!s) return []
  if (/\ball\b/.test(s)) return ['instagram', 'youtube', 'facebook']
  const found = PLATFORM.filter(([, re]) => re.test(s)).map(([k]) => k)
  if (!found.includes('facebook') && /\bmeta\b/.test(s)) found.push('facebook')
  return found.length ? found : ['other']
}

// the first heading that fits wins, tried in this order
const COLUMN = {
  date: [/\b(publish|post|posting|go.?live|live|release|schedule[d]?)\w*\b.*\bdate\b/, /^date\b/, /\bdate\b/],
  time: [/\btime\b/],
  platform: [/\bplatforms?\b/, /\bchannels?\b/, /\bsocial\b/],
  title: [/\b(title|topic|headline|subject)\b/, /\b(content|post|video|reel) (idea|name|description)\b/, /^(content|post|idea|concept|theme)s?$/, /\b(caption|description|content)\b/],
  format: [/\b(format|type|category)\b/],
  status: [/\b(status|stage)\b/],
  owner: [/\b(owner|assigned|assignee|responsible|creator|by)\b/],
  link: [/\b(live|post|published|insta\w*|youtube) (link|url)\b/, /^(link|url)$/],
} satisfies Record<string, RegExp[]>
type Col = keyof typeof COLUMN

function headings(row: unknown[]): Partial<Record<Col, number>> | null {
  const names = row.map((c) => (typeof c === 'string' ? c.trim().toLowerCase().replace(/[_\n]+/g, ' ') : ''))
  const at: Partial<Record<Col, number>> = {}
  const used = new Set<number>()
  for (const key of Object.keys(COLUMN) as Col[])
    for (const re of COLUMN[key]) {
      const i = names.findIndex((x, j) => x.length > 0 && x.length < 40 && !used.has(j) && re.test(x))
      if (i >= 0) {
        at[key] = i
        used.add(i)
        break
      }
    }
  return at.date !== undefined && (at.title !== undefined || at.platform !== undefined) ? at : null
}

export function readTab(tab: string, rows: unknown[][], today: string): { items: PlanItem[]; skipped: number } | null {
  let head = -1
  let at: Partial<Record<Col, number>> | null = null
  for (let i = 0; i < Math.min(rows.length, 12) && !at; i++) {
    at = headings(rows[i])
    head = i
  }
  if (!at) return null
  const items: PlanItem[] = []
  let skipped = 0
  let last: string | null = null // a merged date cell only fills its first row
  rows.slice(head + 1).forEach((row, i) => {
    const get = (k: Col) => (at![k] === undefined ? undefined : row[at![k]!])
    const say = (k: Col, max = 80) => String(get(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null
    const title = say('title', 200)
    if (!title && !say('platform') && !say('link')) return
    const raw = get('date')
    const blank = raw === undefined || raw === null || String(raw).trim() === ''
    const date = blank ? last : dateOf(raw, today)
    if (!blank) last = date
    if (!date) return void skipped++
    const link = say('link', 400)
    items.push({
      id: `${tab}:${head + i + 2}`,
      date,
      time: clockOf(get('time')),
      platforms: platformsOf(get('platform')),
      title: title ?? 'Planned post without a title',
      format: say('format'),
      status: say('status'),
      owner: say('owner'),
      link: link && /^https?:\/\//.test(link) ? link : null,
    })
  })
  return { items, skipped }
}

let cache: { at: number; for: string; data: ContentPlan } | null = null

export async function contentPlan(env: Env, force = false): Promise<ContentPlan> {
  const sheet = env.CONTENT_SHEET_URL?.trim()
  const raw = env.GOOGLE_ADS_KEY?.trim()
  const missing = [!sheet && 'CONTENT_SHEET_URL', !raw && 'GOOGLE_ADS_KEY'].filter(Boolean) as string[]
  if (missing.length) return { ok: true, connected: false, missing, note: 'The team’s content sheet isn’t connected yet' }
  const id = sheet!.match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1] ?? (/^[\w-]{20,}$/.test(sheet!) ? sheet! : null)
  if (!id) return { ok: false, error: 'CONTENT_SHEET_URL is not a Google Sheets link' }
  if (!force && cache && cache.for === id && Date.now() - cache.at < 5 * 60_000) return cache.data
  try {
    const key = readKey(raw!)
    const token = await accessToken(key, 'spreadsheets.readonly')
    const get = async <T,>(path: string): Promise<T> => {
      const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) })
      const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string; details?: { reason?: string }[] } }
      if (res.ok) return body
      if (body.error?.details?.some((d) => d.reason === 'SERVICE_DISABLED')) throw new Error('The Google Sheets API is switched off in the key’s Google Cloud project. Enable it there, then try again')
      if (res.status === 403 || res.status === 404) throw new Error(`The dashboard can’t open the sheet. Share it with ${key.client_email} as Viewer`)
      if (res.status === 400 && /not supported/i.test(body.error?.message ?? '')) throw new Error('That link is an Excel file kept in Drive. Open it and choose File > Save as Google Sheets, then use the new link')
      throw new Error(body.error?.message ?? `HTTP ${res.status}`)
    }
    const book = await get<{ properties?: { title?: string }; sheets?: { properties?: { title?: string; hidden?: boolean; sheetType?: string } }[] }>('?fields=properties.title,sheets.properties(title,hidden,sheetType)')
    const tabs = (book.sheets ?? []).map((s) => s.properties).filter((p) => p?.title && !p.hidden && (p.sheetType ?? 'GRID') === 'GRID').map((p) => p!.title!).slice(0, 40)
    const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' })
    for (const t of tabs) q.append('ranges', `'${t.replace(/'/g, "''")}'!A1:Z2000`)
    const body = tabs.length ? await get<{ valueRanges?: { values?: unknown[][] }[] }>(`/values:batchGet?${q}`) : {}
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
    const read = tabs.map((t, i) => readTab(t, body.valueRanges?.[i]?.values ?? [], today)).filter((x) => x !== null)
    if (!read.length) return { ok: false, error: 'No tab in the sheet has a heading row with a date column and a title or platform column' }
    const data: ContentPlan = {
      ok: true,
      connected: true,
      fetchedAt: new Date().toISOString(),
      name: book.properties?.title ?? 'Content plan',
      url: `https://docs.google.com/spreadsheets/d/${id}/edit`,
      items: read.flatMap((r) => r.items),
      skipped: read.reduce((n, r) => n + r.skipped, 0),
    }
    cache = { at: Date.now(), for: id, data }
    return data
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}
