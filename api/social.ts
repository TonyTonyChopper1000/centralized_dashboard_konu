// Organic social engagement for the Marketing section: Facebook Page, Instagram account and YouTube channel.
// GET /api/social. Read-only; tokens never reach the browser, only counts and post titles do.
//
// Facebook and Instagram use the Meta token the ads already use, which needs the Page permissions
// pages_show_list, pages_read_engagement and (for Instagram) instagram_basic:
//   META_ACCESS_TOKEN (required), META_PAGE_ID (optional: which Page, when the token sees several), META_API_VERSION
// YouTube uses a YouTube Data API key and the channel's id (public counts only):
//   YOUTUBE_API_KEY, YOUTUBE_CHANNEL_ID

type Env = Record<string, string | undefined>

export type SocialPost = { title: string; date: string; engagement: number; url: string | null }
export type SocialPlatform =
  | {
      key: 'facebook' | 'instagram' | 'youtube'
      ok: true
      name: string
      url: string | null
      followers: number | null
      posts30: number
      engagement30: number // FB: reactions + comments + shares; Instagram and YouTube: likes + comments
      views30: number | null // YouTube only: views of the videos posted in the last 30 days
      daily: number[] // engagement by the day each post went up, last 30 days, oldest first
      top: SocialPost[]
    }
  | { key: 'facebook' | 'instagram' | 'youtube'; ok: false; error: string; missing?: string[] }

export type SocialSummary = { ok: true; fetchedAt: string; days: string[]; platforms: SocialPlatform[] }

const DAY = 86_400_000
const istDate = (t: number) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10)
const n = (v: unknown) => (typeof v === 'number' ? v : Number(v)) || 0
const short = (s: string | undefined, fallback: string) => {
  const one = (s ?? '').replace(/\s+/g, ' ').trim()
  return one ? (one.length > 90 ? `${one.slice(0, 88)}…` : one) : fallback
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) })
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } | string }
  if (!res.ok || (body as { error?: unknown }).error) {
    const e = (body as { error?: { message?: string } | string }).error
    throw new Error(typeof e === 'string' ? e : e?.message ?? `HTTP ${res.status}`)
  }
  return body
}

function window30(now: number) {
  const days = Array.from({ length: 30 }, (_, i) => istDate(now - (29 - i) * DAY))
  const index = new Map(days.map((d, i) => [d, i]))
  return { days, index, from: now - 30 * DAY }
}

function summarise(key: 'facebook' | 'instagram' | 'youtube', name: string, url: string | null, followers: number | null, posts: (SocialPost & { t: number })[], now: number, views30: number | null = null): SocialPlatform {
  const { index, from } = window30(now)
  const recent = posts.filter((p) => p.t >= from)
  const daily = Array(30).fill(0) as number[]
  for (const p of recent) {
    const i = index.get(istDate(p.t))
    if (i !== undefined) daily[i] += p.engagement
  }
  return {
    key,
    ok: true,
    name,
    url,
    followers,
    posts30: recent.length,
    engagement30: recent.reduce((s, p) => s + p.engagement, 0),
    views30,
    daily,
    top: [...recent].sort((a, b) => b.engagement - a.engagement).slice(0, 3).map(({ title, date, engagement, url }) => ({ title, date, engagement, url })),
  }
}

/* ---------- Facebook Page and Instagram (Meta Graph API) ---------- */

type Page = { id: string; name: string; link?: string; access_token?: string; followers_count?: number; fan_count?: number; instagram_business_account?: { id: string } }

async function meta(env: Env, now: number): Promise<SocialPlatform[]> {
  const token = env.META_ACCESS_TOKEN?.trim()
  const version = env.META_API_VERSION?.trim() || 'v21.0'
  if (!token)
    return (['facebook', 'instagram'] as const).map((key) => ({ key, ok: false as const, error: 'The Meta token is not set', missing: ['META_ACCESS_TOKEN'] }))
  const g = <T>(path: string, params: Record<string, string>, tk = token) =>
    getJson<T>(`https://graph.facebook.com/${version}/${path}?${new URLSearchParams(params)}`, { Authorization: `Bearer ${tk}` })
  const pageFields = 'id,name,link,access_token,followers_count,fan_count,instagram_business_account'
  let page: Page | undefined
  try {
    const wanted = env.META_PAGE_ID?.trim()
    const list = await g<{ data: Page[] }>('me/accounts', { fields: pageFields, limit: '50' }).catch(() => ({ data: [] as Page[] }))
    page = wanted ? list.data.find((p) => p.id === wanted) : list.data[0]
    if (!page && wanted) page = await g<Page>(wanted, { fields: pageFields })
  } catch (e) {
    const msg = `The Meta token can’t read the Facebook Page: ${(e as Error).message}`
    return (['facebook', 'instagram'] as const).map((key) => ({ key, ok: false as const, error: msg }))
  }
  if (!page) {
    const msg = 'The Meta token can’t see a Facebook Page. Give it the pages_show_list and pages_read_engagement permissions, or set META_PAGE_ID.'
    return (['facebook', 'instagram'] as const).map((key) => ({ key, ok: false as const, error: msg, missing: ['META_PAGE_ID'] }))
  }
  const pageToken = page.access_token ?? token
  const since = String(Math.floor((now - 30 * DAY) / 1000))

  const fb = (async (): Promise<SocialPlatform> => {
    try {
      type FbPost = { id: string; created_time: string; message?: string; permalink_url?: string; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; shares?: { count?: number } }
      const body = await g<{ data: FbPost[] }>(
        `${page!.id}/posts`,
        { fields: 'id,created_time,message,permalink_url,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares', since, limit: '100' },
        pageToken,
      )
      const posts = body.data.map((p) => ({
        t: Date.parse(p.created_time),
        date: p.created_time,
        title: short(p.message, 'Post without text'),
        url: p.permalink_url ?? null,
        engagement: n(p.reactions?.summary?.total_count) + n(p.comments?.summary?.total_count) + n(p.shares?.count),
      }))
      return summarise('facebook', page!.name, page!.link ?? null, page!.followers_count ?? page!.fan_count ?? null, posts, now)
    } catch (e) {
      return { key: 'facebook', ok: false, error: `Couldn’t read the Page’s posts: ${(e as Error).message}` }
    }
  })()

  const ig = (async (): Promise<SocialPlatform> => {
    const igId = page!.instagram_business_account?.id
    if (!igId) return { key: 'instagram', ok: false, error: 'No Instagram business account is linked to the Facebook Page, or the token lacks instagram_basic.' }
    try {
      type IgMedia = { id: string; timestamp: string; caption?: string; permalink?: string; like_count?: number; comments_count?: number }
      const [acct, media] = await Promise.all([
        g<{ username?: string; followers_count?: number }>(igId, { fields: 'username,followers_count' }, pageToken),
        g<{ data: IgMedia[] }>(`${igId}/media`, { fields: 'id,timestamp,caption,permalink,like_count,comments_count', limit: '100' }, pageToken),
      ])
      const posts = media.data.map((m) => ({
        t: Date.parse(m.timestamp),
        date: m.timestamp,
        title: short(m.caption, 'Post without caption'),
        url: m.permalink ?? null,
        engagement: n(m.like_count) + n(m.comments_count),
      }))
      const handle = acct.username ? `@${acct.username}` : 'Instagram'
      return summarise('instagram', handle, acct.username ? `https://www.instagram.com/${acct.username}/` : null, acct.followers_count ?? null, posts, now)
    } catch (e) {
      return { key: 'instagram', ok: false, error: `Couldn’t read the Instagram account: ${(e as Error).message}` }
    }
  })()

  return Promise.all([fb, ig])
}

/* ---------- YouTube (Data API v3, public counts) ---------- */

async function youtube(env: Env, now: number): Promise<SocialPlatform> {
  const key = env.YOUTUBE_API_KEY?.trim()
  const channel = env.YOUTUBE_CHANNEL_ID?.trim()
  const missing = [!key && 'YOUTUBE_API_KEY', !channel && 'YOUTUBE_CHANNEL_ID'].filter(Boolean) as string[]
  if (missing.length) return { key: 'youtube', ok: false, error: 'YouTube is not connected yet', missing }
  const yt = <T>(path: string, params: Record<string, string>) => getJson<T>(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key: key! })}`)
  try {
    type Ch = { items?: { id: string; snippet?: { title?: string; customUrl?: string }; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }
    const ch = (await yt<Ch>('channels', { part: 'snippet,statistics,contentDetails', id: channel! })).items?.[0]
    if (!ch) return { key: 'youtube', ok: false, error: 'No YouTube channel has that id. Check YOUTUBE_CHANNEL_ID.' }
    const uploads = ch.contentDetails?.relatedPlaylists?.uploads
    type Pl = { items?: { contentDetails?: { videoId?: string; videoPublishedAt?: string } }[] }
    const list = uploads ? await yt<Pl>('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50' }) : { items: [] }
    const ids = (list.items ?? [])
      .map((i) => i.contentDetails)
      .filter((c) => c?.videoId && c.videoPublishedAt && Date.parse(c.videoPublishedAt) >= now - 30 * DAY)
      .map((c) => c!.videoId!)
    type Vid = { items?: { id: string; snippet?: { title?: string; publishedAt?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[] }
    const vids = ids.length ? (await yt<Vid>('videos', { part: 'snippet,statistics', id: ids.join(',') })).items ?? [] : []
    const posts = vids.map((v) => ({
      t: Date.parse(v.snippet?.publishedAt ?? ''),
      date: v.snippet?.publishedAt ?? '',
      title: short(v.snippet?.title, 'Untitled video'),
      url: `https://www.youtube.com/watch?v=${v.id}`,
      engagement: n(v.statistics?.likeCount) + n(v.statistics?.commentCount),
    }))
    const views = vids.reduce((s, v) => s + n(v.statistics?.viewCount), 0)
    const subs = ch.statistics?.hiddenSubscriberCount ? null : n(ch.statistics?.subscriberCount)
    const handle = ch.snippet?.customUrl ? `https://www.youtube.com/${ch.snippet.customUrl}` : `https://www.youtube.com/channel/${ch.id}`
    return summarise('youtube', ch.snippet?.title ?? 'YouTube', handle, subs, posts, now, views)
  } catch (e) {
    return { key: 'youtube', ok: false, error: `Couldn’t read YouTube: ${(e as Error).message}` }
  }
}

/* ---------- summary ---------- */

let cache: { at: number; data: SocialSummary } | null = null

export async function socialSummary(env: Env, force = false): Promise<SocialSummary> {
  if (!force && cache && Date.now() - cache.at < 5 * 60_000) return cache.data
  const now = Date.now()
  const [fbIg, yt] = await Promise.all([meta(env, now), youtube(env, now)])
  const data: SocialSummary = { ok: true, fetchedAt: new Date(now).toISOString(), days: window30(now).days, platforms: [...fbIg, yt] }
  if (data.platforms.some((p) => p.ok)) cache = { at: Date.now(), data }
  return data
}

/* ---------- Vercel handler ---------- */

type Req = { query?: Record<string, string | string[]>; headers?: Record<string, string | string[] | undefined> }
type Res = { setHeader: (k: string, v: string) => void; status: (code: number) => { json: (body: unknown) => void } }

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
  const data = await socialSummary(env, req.query?.fresh === '1')
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json(data)
}
