// Organic social engagement for the Marketing section: Facebook Page, Instagram, YouTube, LinkedIn and X.
// Read-only; tokens never reach the browser, only counts, captions and picture links do.
//   GET /api/social                               the last 30 days per platform, in totals
//   GET /api/social?month=2026-12                 every post of one month on all of them, for the content calendar
//   GET /api/social?plan=1                        the team's content plan, from their Google Sheet (api/_plan.ts)
//   GET /api/social?posts=instagram&after=…       every post with its own engagement, 48 at a time, newest first
//   GET /api/social?insights=<Instagram post id>  reach, views, saves and shares of one Instagram post
//
// Facebook and Instagram use the Meta token the ads already use, which needs the Page permissions
// pages_show_list, pages_read_engagement and (for Instagram) instagram_basic; reach, saves and shares of an
// Instagram post also need instagram_manage_insights:
//   META_ACCESS_TOKEN (required), META_PAGE_ID (optional: which Page, when the token sees several), META_API_VERSION
// YouTube uses a YouTube Data API key and the channel's id (public counts only):
//   YOUTUBE_API_KEY, YOUTUBE_CHANNEL_ID
// LinkedIn and X: see api/_x-linkedin.ts

import { contentPlan } from './_plan.js'
import { linkedinPosts, linkedinProfile, xPosts, xProfile, type Range } from './_x-linkedin.js'

type Env = Record<string, string | undefined>

export type PlatformKey = 'instagram' | 'youtube' | 'facebook' | 'linkedin' | 'x'
export type SocialPost = { title: string; date: string; engagement: number; url: string | null }
export type SocialPlatform =
  | {
      key: PlatformKey
      ok: true
      name: string
      url: string | null
      followers: number | null
      posts30: number
      engagement30: number // Instagram and YouTube: likes + comments; the others: with shares too
      uncounted?: number // posts in the 30 days whose counts the platform didn't give, so not in the engagement
      views30: number | null // YouTube only: views of the videos posted in the last 30 days
      daily: number[] // engagement by the day each post went up, last 30 days, oldest first
      top: SocialPost[]
    }
  | { key: PlatformKey; ok: false; error: string; missing?: string[] }

/* one post, with the counts its platform gives; null where the platform doesn't say */
export type Post = {
  id: string
  kind: 'photo' | 'video' | 'reel' | 'album' | 'text' | 'article' | 'poll' | 'document'
  date: string
  text: string
  url: string | null
  image: string | null
  media: { type: 'image' | 'video'; url: string }[] // what opens: an album has several
  // LinkedIn and X: the link, document or poll that came with the words
  card?: { title: string | null; site: string | null; link: string | null; poll: { label: string; votes: number | null }[] | null; shared: boolean }
  seconds: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  views: number | null
}
export type PostsPage = { ok: true; fetchedAt: string; posts: Post[]; next: string | null } | { ok: false; error: string; missing?: string[] }
export type PostInsights = { ok: true; reach: number | null; views: number | null; saves: number | null; shares: number | null } | { ok: false; error: string }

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

function summarise(key: PlatformKey, name: string, url: string | null, followers: number | null, posts: (SocialPost & { t: number })[], now: number, views30: number | null = null): SocialPlatform {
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

type Off = { error: string; missing?: string[] }
type Graph = { g: <T>(path: string, params: Record<string, string>) => Promise<T>; page: Page }
let pageCache: { at: number; for: string; graph: Graph } | null = null

// the Facebook Page the token manages, and a reader signed in as that Page
async function findPage(env: Env): Promise<Graph | Off> {
  const token = env.META_ACCESS_TOKEN?.trim()
  const version = env.META_API_VERSION?.trim() || 'v21.0'
  if (!token) return { error: 'The Meta token is not set', missing: ['META_ACCESS_TOKEN'] }
  const wanted = env.META_PAGE_ID?.trim()
  const same = `${token}|${wanted}|${version}`
  if (pageCache && pageCache.for === same && Date.now() - pageCache.at < 5 * 60_000) return pageCache.graph
  const as = (tk: string) => <T,>(path: string, params: Record<string, string>) =>
    getJson<T>(`https://graph.facebook.com/${version}/${path}?${new URLSearchParams(params)}`, { Authorization: `Bearer ${tk}` })
  const pageFields = 'id,name,link,access_token,followers_count,fan_count,instagram_business_account'
  let page: Page | undefined
  try {
    const list = await as(token)<{ data: Page[] }>('me/accounts', { fields: pageFields, limit: '50' }).catch(() => ({ data: [] as Page[] }))
    page = wanted ? list.data.find((p) => p.id === wanted) : list.data[0]
    if (!page && wanted) page = await as(token)<Page>(wanted, { fields: pageFields })
  } catch (e) {
    return { error: `The Meta token can’t read the Facebook Page: ${(e as Error).message}` }
  }
  if (!page) return { error: 'The Meta token can’t see a Facebook Page. Give it the pages_show_list and pages_read_engagement permissions, or set META_PAGE_ID.', missing: ['META_PAGE_ID'] }
  const graph = { g: as(page.access_token ?? token), page }
  pageCache = { at: Date.now(), for: same, graph }
  return graph
}

async function meta(env: Env, now: number): Promise<SocialPlatform[]> {
  const found = await findPage(env)
  if ('error' in found) return (['facebook', 'instagram'] as const).map((key) => ({ key, ok: false as const, ...found }))
  const { g, page } = found
  const since = String(Math.floor((now - 30 * DAY) / 1000))

  const fb = (async (): Promise<SocialPlatform> => {
    try {
      type FbPost = { id: string; created_time: string; message?: string; permalink_url?: string; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; shares?: { count?: number } }
      const body = await g<{ data: FbPost[] }>(
        `${page.id}/posts`,
        { fields: 'id,created_time,message,permalink_url,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares', since, limit: '100' },
      )
      const posts = body.data.map((p) => ({
        t: Date.parse(p.created_time),
        date: p.created_time,
        title: short(p.message, 'Post without text'),
        url: p.permalink_url ?? null,
        engagement: n(p.reactions?.summary?.total_count) + n(p.comments?.summary?.total_count) + n(p.shares?.count),
      }))
      return summarise('facebook', page.name, page.link ?? null, page.followers_count ?? page.fan_count ?? null, posts, now)
    } catch (e) {
      return { key: 'facebook', ok: false, error: `Couldn’t read the Page’s posts: ${(e as Error).message}` }
    }
  })()

  const ig = (async (): Promise<SocialPlatform> => {
    const igId = page.instagram_business_account?.id
    if (!igId) return { key: 'instagram', ok: false, error: 'No Instagram business account is linked to the Facebook Page, or the token lacks instagram_basic.' }
    try {
      type IgMedia = { id: string; timestamp: string; caption?: string; permalink?: string; like_count?: number; comments_count?: number }
      const [acct, media] = await Promise.all([
        g<{ username?: string; followers_count?: number }>(igId, { fields: 'username,followers_count' }),
        g<{ data: IgMedia[] }>(`${igId}/media`, { fields: 'id,timestamp,caption,permalink,like_count,comments_count', limit: '100' }),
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

/* ---------- every post, a page at a time ---------- */

const PER_PAGE = '48'
// Meta writes +0000, which some browsers can't read as a date
const when = (s: string | undefined) => (Number.isNaN(Date.parse(s ?? '')) ? '' : new Date(s!).toISOString())
const maybe = (v: unknown) => (v === undefined || v === null || v === '' ? null : n(v))
const text = (s: string | undefined) => (s ?? '').trim().slice(0, 2200)

type IgChild = { media_type?: string; media_url?: string; thumbnail_url?: string }
const igFile = (m: IgChild): Post['media'] => {
  if (m.media_type === 'VIDEO') return m.media_url ? [{ type: 'video', url: m.media_url }] : m.thumbnail_url ? [{ type: 'image', url: m.thumbnail_url }] : []
  return m.media_url ? [{ type: 'image', url: m.media_url }] : []
}

async function instagramPosts(env: Env, after: string): Promise<PostsPage> {
  const found = await findPage(env)
  if ('error' in found) return { ok: false, ...found }
  const igId = found.page.instagram_business_account?.id
  if (!igId) return { ok: false, error: 'No Instagram business account is linked to the Facebook Page, or the token lacks instagram_basic.' }
  type Media = IgChild & { id: string; timestamp: string; caption?: string; permalink?: string; media_product_type?: string; like_count?: number; comments_count?: number; children?: { data?: IgChild[] } }
  const body = await found.g<{ data: Media[]; paging?: { cursors?: { after?: string }; next?: string } }>(`${igId}/media`, {
    fields: 'id,timestamp,caption,permalink,media_type,media_product_type,media_url,thumbnail_url,like_count,comments_count,children{media_type,media_url,thumbnail_url}',
    limit: PER_PAGE,
    ...(after ? { after } : {}),
  })
  return {
    ok: true,
    fetchedAt: new Date().toISOString(),
    next: body.paging?.next ? (body.paging.cursors?.after ?? null) : null,
    posts: body.data.map((m) => {
      const kids = m.children?.data ?? []
      const media = kids.length ? kids.flatMap(igFile) : igFile(m)
      return {
        id: m.id,
        kind: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'album' : m.media_type === 'VIDEO' ? 'video' : 'photo',
        date: when(m.timestamp),
        text: text(m.caption),
        url: m.permalink ?? null,
        image: m.thumbnail_url ?? (m.media_type === 'VIDEO' ? null : m.media_url) ?? kids[0]?.thumbnail_url ?? media.find((x) => x.type === 'image')?.url ?? null,
        media,
        seconds: null,
        likes: maybe(m.like_count), // left out by Instagram when the likes are hidden
        comments: maybe(m.comments_count),
        shares: null,
        views: null,
      }
    }),
  }
}

async function facebookPosts(env: Env, after: string): Promise<PostsPage> {
  const found = await findPage(env)
  if ('error' in found) return { ok: false, ...found }
  type FbPost = { id: string; created_time: string; message?: string; permalink_url?: string; full_picture?: string; attachments?: { data?: { media_type?: string }[] }; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; shares?: { count?: number } }
  const body = await found.g<{ data: FbPost[]; paging?: { cursors?: { after?: string }; next?: string } }>(`${found.page.id}/posts`, {
    fields: 'id,created_time,message,permalink_url,full_picture,attachments{media_type},reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares',
    limit: PER_PAGE,
    ...(after ? { after } : {}),
  })
  return {
    ok: true,
    fetchedAt: new Date().toISOString(),
    next: body.paging?.next ? (body.paging.cursors?.after ?? null) : null,
    posts: body.data.map((p) => {
      const type = p.attachments?.data?.[0]?.media_type
      return {
        id: p.id,
        kind: type === 'video' ? 'video' : type === 'album' ? 'album' : p.full_picture ? 'photo' : 'text',
        date: when(p.created_time),
        text: text(p.message),
        url: p.permalink_url ?? null,
        image: p.full_picture ?? null,
        media: p.full_picture ? [{ type: 'image', url: p.full_picture }] : [],
        seconds: null,
        likes: n(p.reactions?.summary?.total_count),
        comments: n(p.comments?.summary?.total_count),
        shares: n(p.shares?.count),
        views: null,
      }
    }),
  }
}

const secondsOf = (iso: string | undefined) => {
  const m = iso?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  return m ? n(m[1]) * 86_400 + n(m[2]) * 3600 + n(m[3]) * 60 + n(m[4]) : null
}

async function youtubePosts(env: Env, after: string): Promise<PostsPage> {
  const key = env.YOUTUBE_API_KEY?.trim()
  const channel = env.YOUTUBE_CHANNEL_ID?.trim()
  const missing = [!key && 'YOUTUBE_API_KEY', !channel && 'YOUTUBE_CHANNEL_ID'].filter(Boolean) as string[]
  if (missing.length) return { ok: false, error: 'YouTube is not connected yet', missing }
  const yt = <T,>(path: string, params: Record<string, string>) => getJson<T>(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key: key! })}`)
  const ch = await yt<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>('channels', { part: 'contentDetails', id: channel! })
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  if (!uploads) return { ok: false, error: 'No YouTube channel has that id. Check YOUTUBE_CHANNEL_ID.' }
  const list = await yt<{ nextPageToken?: string; items?: { contentDetails?: { videoId?: string } }[] }>('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: PER_PAGE, ...(after ? { pageToken: after } : {}) })
  const ids = (list.items ?? []).map((i) => i.contentDetails?.videoId).filter((x): x is string => !!x)
  type Thumb = { url?: string }
  type Vid = { id: string; snippet?: { title?: string; publishedAt?: string; thumbnails?: { medium?: Thumb; high?: Thumb; standard?: Thumb } }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }
  const vids = ids.length ? ((await yt<{ items?: Vid[] }>('videos', { part: 'snippet,contentDetails,statistics', id: ids.join(',') })).items ?? []) : []
  return {
    ok: true,
    fetchedAt: new Date().toISOString(),
    next: list.nextPageToken ?? null,
    posts: vids
      .map((v): Post => {
        const t = v.snippet?.thumbnails
        return {
          id: v.id,
          kind: 'video',
          date: when(v.snippet?.publishedAt),
          text: text(v.snippet?.title),
          url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`,
          image: t?.medium?.url ?? t?.high?.url ?? null,
          media: [],
          seconds: secondsOf(v.contentDetails?.duration),
          likes: maybe(v.statistics?.likeCount),
          comments: maybe(v.statistics?.commentCount), // left out when comments are switched off
          shares: null,
          views: maybe(v.statistics?.viewCount),
        }
      })
      .sort((a, b) => b.date.localeCompare(a.date)),
  }
}

const READ = { instagram: instagramPosts, facebook: facebookPosts, youtube: youtubePosts, linkedin: linkedinPosts, x: xPosts }
const pages = new Map<string, { at: number; data: PostsPage }>()

// X charges for reads and LinkedIn allows few a day, so for these two one read is shared by everything on the page and
// kept for 25 minutes (5 when someone presses Refresh). A refusal is kept for 2, so a closed door isn't knocked on.
const METERED = ['linkedin', 'x']
const reading = new Map<string, Promise<PostsPage>>()
function meteredPosts(env: Env, platform: 'linkedin' | 'x', after: string, force: boolean, range?: Range): Promise<PostsPage> {
  const id = `${platform}|${after}|${range?.from ?? ''}`
  const kept = pages.get(id)
  if (kept && Date.now() - kept.at < (!kept.data.ok ? 2 : force ? 5 : 25) * 60_000) return Promise.resolve(kept.data)
  const busy = reading.get(id)
  if (busy) return busy
  const job = (platform === 'x' ? xPosts(env, after, range) : linkedinPosts(env, after))
    .catch((e: Error): PostsPage => ({ ok: false, error: `Couldn’t read the posts: ${e.message}` }))
    .then((data) => {
      if (pages.size > 200) pages.clear()
      pages.set(id, { at: Date.now(), data })
      return data
    })
    .finally(() => reading.delete(id))
  reading.set(id, job)
  return job
}

export async function socialPosts(env: Env, platform: string, after = '', force = false, range?: Range): Promise<PostsPage> {
  if (!Object.hasOwn(READ, platform) || after.length > 600) return { ok: false, error: 'There is no such list of posts' }
  if (METERED.includes(platform)) return meteredPosts(env, platform as 'linkedin' | 'x', after, force, range)
  const id = `${platform}|${after}`
  const kept = pages.get(id)
  if (!force && kept && Date.now() - kept.at < 5 * 60_000) return kept.data
  try {
    const data = await READ[platform as keyof typeof READ](env, after)
    if (pages.size > 200) pages.clear()
    if (data.ok) pages.set(id, { at: Date.now(), data })
    return data
  } catch (e) {
    return { ok: false, error: `Couldn’t read the posts: ${(e as Error).message}` }
  }
}

/* ---------- one month of posts, for the content calendar ---------- */

export type MonthPlatform =
  | { key: PlatformKey; ok: true; complete: boolean; posts: Post[] } // complete: every post back to the start of the month was read
  | { key: PlatformKey; ok: false; error: string; missing?: string[] }
export type SocialMonth = { ok: true; month: string; fetchedAt: string; platforms: MonthPlatform[] } | { ok: false; error: string }

const EDGE = 3 * DAY // a few days either side, so a post that went out late still finds its plan

// newest first, a page at a time, until the month's first day is passed. Pages are kept, so a far month that runs out
// of time carries on from there on the next try
async function monthOf(env: Env, key: PlatformKey, month: string, force: boolean, until: number): Promise<MonthPlatform> {
  const from = Date.parse(`${month}-01T00:00:00+05:30`) - EDGE
  const to = Date.parse(`${month}-01T00:00:00+05:30`) + 31 * DAY + EDGE
  const range = key === 'x' ? { from, to } : undefined // X can be asked for just these days, and is paid by the post
  const posts: Post[] = []
  let after = ''
  for (;;) {
    const page = await socialPosts(env, key, after, force, range)
    if (!page.ok) return after ? { key, ok: true, complete: false, posts } : { key, ...page }
    posts.push(...page.posts.filter((p) => Date.parse(p.date) >= from && Date.parse(p.date) < to))
    const passed = page.posts.some((p) => Date.parse(p.date) < from)
    if (passed || !page.next) return { key, ok: true, complete: true, posts }
    if (Date.now() > until) return { key, ok: true, complete: false, posts }
    after = page.next
  }
}

export async function socialMonth(env: Env, month: string, force = false): Promise<SocialMonth> {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: 'There is no such month' }
  const until = Date.now() + 25_000
  const platforms = await Promise.all((['instagram', 'youtube', 'facebook', 'linkedin', 'x'] as const).map((k) => monthOf(env, k, month, force, until)))
  return { ok: true, month, fetchedAt: new Date().toISOString(), platforms }
}

/* Instagram gives reach, saves and shares one post at a time, so they are read when a post is opened */
export async function postInsights(env: Env, id: string): Promise<PostInsights> {
  if (!/^\d{5,30}$/.test(id)) return { ok: false, error: 'There is no such post' }
  const found = await findPage(env)
  if ('error' in found) return { ok: false, error: found.error }
  type Body = { data?: { name: string; values?: { value?: number }[]; total_value?: { value?: number } }[] }
  const read = (metric: string) => found.g<Body>(`${id}/insights`, { metric })
  try {
    // older posts and older API versions have no "views", and one unknown name fails the whole request
    const body = await read('reach,saved,shares,views').catch(() => read('reach,saved'))
    const of = (name: string) => {
      const m = body.data?.find((x) => x.name === name)
      return maybe(m?.values?.[0]?.value ?? m?.total_value?.value)
    }
    return { ok: true, reach: of('reach'), views: of('views'), saves: of('saved'), shares: of('shares') }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

/* ---------- summary ---------- */

type Query = { month?: string; plan?: string; posts?: string; after?: string; insights?: string; fresh?: string }
export function socialAnswer(env: Env, q: Query) {
  if (q.insights) return postInsights(env, q.insights)
  if (q.plan) return contentPlan(env, q.fresh === '1')
  if (q.month) return socialMonth(env, q.month, q.fresh === '1')
  if (q.posts) return socialPosts(env, q.posts, q.after, q.fresh === '1')
  return socialSummary(env, q.fresh === '1')
}

// LinkedIn and X: the same pages the post list and calendar use, so the summary costs nothing extra
async function fromPages(env: Env, key: 'linkedin' | 'x', now: number, force: boolean): Promise<{ p: SocialPlatform; at: string | null }> {
  try {
    const [first, who] = await Promise.all([socialPosts(env, key, '', force), key === 'x' ? xProfile(env) : linkedinProfile(env)])
    if (!first.ok) return { p: { key, ...first }, at: null }
    if (!who.ok) return { p: { key, ...who }, at: null }
    const from = now - 30 * DAY
    const posts = [...first.posts]
    let { next } = first
    for (let i = 0; next && i < 8 && !posts.some((p) => Date.parse(p.date) < from); i++) {
      const page = await socialPosts(env, key, next, force)
      if (!page.ok) return { p: { key, ...page }, at: null } // half a month would read as a bad month
      posts.push(...page.posts)
      next = page.next
    }
    const recent = posts.filter((p) => Date.parse(p.date) >= from)
    const p = summarise(
      key,
      who.name,
      who.url,
      who.followers,
      recent.map((p) => ({ t: Date.parse(p.date), date: p.date, title: short(p.text || p.card?.title || '', 'Post without text'), url: p.url, engagement: n(p.likes) + n(p.comments) + n(p.shares) })),
      now,
    )
    return { p: { ...p, uncounted: recent.filter((p) => p.likes === null).length } as SocialPlatform, at: first.fetchedAt }
  } catch (e) {
    return { p: { key, ok: false, error: `Couldn’t read ${key === 'x' ? 'X' : 'LinkedIn'}: ${(e as Error).message}` }, at: null }
  }
}

let cache: { at: number; data: SocialSummary } | null = null

export async function socialSummary(env: Env, force = false): Promise<SocialSummary> {
  if (!force && cache && Date.now() - cache.at < 5 * 60_000) return cache.data
  const now = Date.now()
  const [fbIg, yt, li, x] = await Promise.all([meta(env, now), youtube(env, now), fromPages(env, 'linkedin', now, force), fromPages(env, 'x', now, force)])
  // as old as the oldest part of it
  const fetchedAt = [new Date(now).toISOString(), li.at, x.at].filter((s): s is string => !!s).sort()[0]
  const data: SocialSummary = { ok: true, fetchedAt, days: window30(now).days, platforms: [...fbIg, yt, li.p, x.p] }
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
  const one = (k: keyof Query) => [req.query?.[k]].flat()[0]
  const data = await socialAnswer(env, { month: one('month'), plan: one('plan'), posts: one('posts'), after: one('after'), insights: one('insights'), fresh: one('fresh') })
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json(data)
}
