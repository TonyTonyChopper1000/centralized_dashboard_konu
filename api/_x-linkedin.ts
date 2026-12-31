// X (Twitter) and LinkedIn for the Marketing section, read-only, in the same shape as the other platforms' posts.
//
// X charges per post read (each post once a day, however often it is asked for), so pages are small and a month is
// asked for by its dates:
//   X_BEARER_TOKEN, X_USERNAME
// LinkedIn's first access level allows about 100 calls a day and no batch reads, so little is asked for and kept:
//   LINKEDIN_ORGANIZATION_ID, and either LINKEDIN_ACCESS_TOKEN (lasts 60 days) or, where LinkedIn gives the app
//   refresh tokens, LINKEDIN_CLIENT_ID + LINKEDIN_CLIENT_SECRET + LINKEDIN_REFRESH_TOKEN. LINKEDIN_API_VERSION is optional.

import type { Post, PostsPage } from './social.js'

type Env = Record<string, string | undefined>
export type Range = { from: number; to: number }
type Off = { ok: false; error: string; missing: string[] }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : null)
const siteOf = (url: string | undefined) => {
  try {
    return new URL(url!).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}
const web = (url: string | undefined) => (/^https?:\/\//.test(url ?? '') ? url! : null)
const clip = (s: string) => s.trim().slice(0, 2200)

class Refused extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

async function ask<T>(url: string, init: RequestInit, who: string): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
  const body = (await res.json().catch(() => ({}))) as T & { message?: string; detail?: string; title?: string; error_description?: string; errors?: { message?: string; detail?: string }[] }
  if (res.ok) return body
  const said = body.detail ?? body.message ?? body.error_description ?? body.errors?.[0]?.message ?? body.title ?? `HTTP ${res.status}`
  const why = res.status === 429 ? `${who}’s limit on reads has been reached; it opens again later` : said
  throw new Refused(res.status, why)
}

/* ---------- X ---------- */

type XUser = { id: string; name: string; username: string; public_metrics?: { followers_count?: number } }
type XMedia = { media_key: string; type: 'photo' | 'video' | 'animated_gif'; url?: string; preview_image_url?: string; duration_ms?: number; variants?: { content_type?: string; bit_rate?: number; url?: string }[] }
type XUrl = { url?: string; expanded_url?: string; unwound_url?: string; title?: string; media_key?: string; images?: { url?: string; width?: number }[] }
type XPoll = { id: string; options?: { position: number; label: string; votes?: number }[] }
type XPost = {
  id: string
  text: string
  created_at?: string
  entities?: { urls?: XUrl[] }
  note_tweet?: { text?: string; entities?: { urls?: XUrl[] } }
  attachments?: { media_keys?: string[]; poll_ids?: string[] }
  referenced_tweets?: { type: string }[]
  public_metrics?: { retweet_count?: number; reply_count?: number; like_count?: number; quote_count?: number; impression_count?: number }
}

function xSetup(env: Env): { token: string; handle: string } | Off {
  const token = env.X_BEARER_TOKEN?.trim()
  const name = env.X_USERNAME?.trim()
  const missing = [!token && 'X_BEARER_TOKEN', !name && 'X_USERNAME'].filter(Boolean) as string[]
  if (!token || !name) return { ok: false, error: 'X (Twitter) is not connected yet', missing }
  const handle = name.match(/^(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com\/)?@?(\w{1,15})\/?(?:\?.*)?$/)?.[1]
  if (!handle) return { ok: false, error: 'X_USERNAME should be the account’s name, like @konu', missing: ['X_USERNAME'] }
  return { token, handle }
}

const x = <T,>(token: string, path: string, params: Record<string, string>) => ask<T>(`https://api.x.com/2/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } }, 'X')

let xUser: { at: number; for: string; user: XUser } | null = null
async function xAccount(token: string, handle: string): Promise<XUser> {
  const same = `${token}|${handle}`
  if (xUser?.for === same && Date.now() - xUser.at < 25 * 60_000) return xUser.user
  const body = await x<{ data?: XUser }>(token, `users/by/username/${handle}`, { 'user.fields': 'public_metrics' })
  if (!body.data) throw new Error(`X has no account called @${handle}. Check X_USERNAME.`)
  xUser = { at: Date.now(), for: same, user: body.data }
  return body.data
}

export async function xProfile(env: Env) {
  const s = xSetup(env)
  if ('ok' in s) return s
  const u = await xAccount(s.token, s.handle)
  return { ok: true as const, name: `@${u.username}`, url: `https://x.com/${u.username}`, followers: num(u.public_metrics?.followers_count) }
}

const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const stamp = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z')

export async function xPosts(env: Env, after: string, range?: Range): Promise<PostsPage> {
  const s = xSetup(env)
  if ('ok' in s) return s
  const now = Date.now()
  const fetchedAt = new Date(now).toISOString()
  if (range && range.from >= now) return { ok: true, fetchedAt, posts: [], next: null }
  const u = await xAccount(s.token, s.handle)
  const body = await x<{ data?: XPost[]; includes?: { media?: XMedia[]; polls?: XPoll[] }; meta?: { next_token?: string } }>(s.token, `users/${u.id}/tweets`, {
    max_results: '25',
    exclude: 'replies,retweets',
    'tweet.fields': 'created_at,public_metrics,attachments,note_tweet,entities,referenced_tweets',
    expansions: 'attachments.media_keys,attachments.poll_ids',
    'poll.fields': 'options',
    'media.fields': 'type,url,preview_image_url,variants,duration_ms',
    ...(range ? { start_time: stamp(range.from), ...(range.to < now - 60_000 ? { end_time: stamp(range.to) } : {}) } : {}),
    ...(after ? { pagination_token: after } : {}),
  })
  const files = new Map((body.includes?.media ?? []).map((m) => [m.media_key, m]))
  const polls = new Map((body.includes?.polls ?? []).map((q) => [q.id, q]))
  return {
    ok: true,
    fetchedAt,
    next: body.meta?.next_token ?? null,
    posts: (body.data ?? []).map((p): Post => {
      const mine = (p.attachments?.media_keys ?? []).flatMap((k) => files.get(k) ?? [])
      const film = mine.find((m) => m.type !== 'photo')
      const media = mine.flatMap((m): Post['media'] => {
        if (m.type === 'photo') return m.url ? [{ type: 'image', url: m.url }] : []
        // the sharpest file that still starts quickly
        const mp4 = (m.variants ?? []).filter((v) => v.content_type === 'video/mp4' && v.url).sort((a, b) => (b.bit_rate ?? 0) - (a.bit_rate ?? 0))
        const file = mp4.find((v) => (v.bit_rate ?? 0) <= 2_500_000) ?? mp4.at(-1)
        return file ? [{ type: 'video', url: file.url! }] : m.preview_image_url ? [{ type: 'image', url: m.preview_image_url }] : []
      })
      const c = p.public_metrics
      const urls = [...(p.note_tweet?.entities?.urls ?? []), ...(p.entities?.urls ?? [])]
      // t.co says nothing to a reader: put the real address back, and drop the one that only points at the post's own picture
      const words = urls.reduce((s, l) => (l.url ? s.replaceAll(l.url, l.media_key ? '' : (web(l.expanded_url) ?? l.url)) : s), plain(p.note_tweet?.text ?? p.text))
      const poll = (p.attachments?.poll_ids ?? []).flatMap((k) => polls.get(k)?.options ?? []).sort((a, b) => a.position - b.position)
      const shared = !!p.referenced_tweets?.some((r) => r.type === 'quoted')
      const link = urls.find((l) => !l.media_key && l.title && web(l.unwound_url ?? l.expanded_url))
      const to = link && web(link.unwound_url ?? link.expanded_url)
      const preview = [...(link?.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url
      return {
        id: p.id,
        kind: mine.length > 1 ? 'album' : film ? 'video' : mine.length ? 'photo' : poll.length ? 'poll' : link ? 'article' : 'text',
        date: p.created_at ? new Date(p.created_at).toISOString() : '',
        text: clip(mine.length ? words.replace(/\s*https:\/\/t\.co\/\w+$/, '') : words), // X ends the text with a link to its own picture
        url: `https://x.com/${u.username}/status/${p.id}`,
        image: mine[0]?.url ?? mine[0]?.preview_image_url ?? preview ?? null,
        ...(poll.length || link || shared ? { card: { title: poll.length ? null : link ? plain(link.title!) : null, site: poll.length ? null : siteOf(to ?? undefined), link: to ?? null, poll: poll.length ? poll.map((o) => ({ label: plain(o.label), votes: num(o.votes) })) : null, shared } } : {}),
        media,
        seconds: film?.duration_ms ? Math.round(film.duration_ms / 1000) : null,
        likes: num(c?.like_count),
        comments: num(c?.reply_count),
        shares: c ? (num(c.retweet_count) ?? 0) + (num(c.quote_count) ?? 0) : null,
        views: num(c?.impression_count),
      }
    }),
  }
}

/* ---------- LinkedIn ---------- */

type LiSetup = { org: string; version: string; token: () => Promise<string> }
let liToken: { for: string; until: number; token: string } | null = null

function liSetup(env: Env): LiSetup | Off {
  const v = (k: string) => env[k]?.trim() || ''
  const org = v('LINKEDIN_ORGANIZATION_ID').match(/^(?:urn:li:organization:|https:\/\/www\.linkedin\.com\/company\/)?(\d+)(?:\/.*)?$/)?.[1]
  const renew = v('LINKEDIN_CLIENT_ID') && v('LINKEDIN_CLIENT_SECRET') && v('LINKEDIN_REFRESH_TOKEN')
  const missing = [!v('LINKEDIN_ACCESS_TOKEN') && !renew && 'LINKEDIN_ACCESS_TOKEN', !org && 'LINKEDIN_ORGANIZATION_ID'].filter(Boolean) as string[]
  if (!org && v('LINKEDIN_ORGANIZATION_ID')) return { ok: false, error: 'LINKEDIN_ORGANIZATION_ID should be the number in the Page’s admin address', missing }
  if (missing.length || !org) return { ok: false, error: 'LinkedIn is not connected yet', missing }
  return {
    org,
    version: v('LINKEDIN_API_VERSION') || '202611',
    token: async () => {
      if (!renew) return v('LINKEDIN_ACCESS_TOKEN')
      if (liToken?.for === renew && liToken.until > Date.now()) return liToken.token
      const body = await ask<{ access_token: string; expires_in?: number }>(
        'https://www.linkedin.com/oauth/v2/accessToken',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: v('LINKEDIN_REFRESH_TOKEN'), client_id: v('LINKEDIN_CLIENT_ID'), client_secret: v('LINKEDIN_CLIENT_SECRET') }).toString(),
        },
        'LinkedIn',
      )
      liToken = { for: renew, until: Date.now() + Math.min((body.expires_in ?? 3600) - 300, 86_400) * 1000, token: body.access_token }
      return body.access_token
    },
  }
}

// the query is written out by hand: LinkedIn wants List(…) with plain brackets, which URLSearchParams would encode
async function li<T>(s: LiSetup, path: string, headers: Record<string, string> = {}): Promise<T> {
  try {
    return await ask<T>(`https://api.linkedin.com/rest/${path}`, { headers: { Authorization: `Bearer ${await s.token()}`, 'Linkedin-Version': s.version, 'X-Restli-Protocol-Version': '2.0.0', ...headers } }, 'LinkedIn')
  } catch (e) {
    if (e instanceof Refused && e.code === 401) throw new Error('The LinkedIn token has run out or was withdrawn. They last 60 days: make a new one and update it in Vercel.')
    if (e instanceof Refused && e.code === 426) throw new Error(`LinkedIn has retired version ${s.version} of its API. Set LINKEDIN_API_VERSION to a newer month, like 202706.`)
    throw e
  }
}

const orgUrn = (s: LiSetup) => encodeURIComponent(`urn:li:organization:${s.org}`)
const listOf = (urns: string[]) => `List(${urns.map(encodeURIComponent).join(',')})`

let followers: { at: number; for: string; n: number | null } | null = null
export async function linkedinProfile(env: Env) {
  const s = liSetup(env)
  if ('ok' in s) return s
  if (followers?.for !== s.org || Date.now() - followers.at > 12 * 3600_000) {
    // the count is a bonus: without it the card shows a dash
    const n = await li<{ firstDegreeSize?: number }>(s, `networkSizes/${orgUrn(s)}?edgeType=COMPANY_FOLLOWED_BY_MEMBER`).then(
      (b) => num(b.firstDegreeSize),
      () => null,
    )
    followers = { at: n === null ? Date.now() - 11.5 * 3600_000 : Date.now(), for: s.org, n }
  }
  return { ok: true as const, name: 'Company Page', url: `https://www.linkedin.com/company/${s.org}/`, followers: followers.n }
}

type LiContent = { media?: { id?: string; title?: string }; multiImage?: { images?: { id?: string }[] }; article?: { title?: string; thumbnail?: string; source?: string }; poll?: { question?: string; options?: { text?: string; voteCount?: number }[] } }
type LiPost = { id: string; commentary?: string; publishedAt?: number; createdAt?: number; lifecycleState?: string; distribution?: { feedDistribution?: string }; content?: LiContent; reshareContext?: { parent?: string } }
type Counts = { likeCount?: number; commentCount?: number; shareCount?: number; impressionCount?: number }

// LinkedIn's text format: \( for a bracket, @[Name](urn) for a mention, {hashtag|\#|word} for a hashtag
const liText = (s: string) =>
  s
    .replace(/\{hashtag\|\\?#\|([^}]*)\}/g, '#$1')
    .replace(/@\[((?:\\.|[^\]\\])*)\]\((?:\\.|[^)\\])*\)/g, '$1')
    .replace(/\\([\\|{}@[\]()<>#*_~])/g, '$1')

async function liCounts(s: LiSetup, ids: string[]) {
  const found = new Map<string, Counts>()
  const kinds = [
    ['shares', ids.filter((i) => i.startsWith('urn:li:share:'))],
    ['ugcPosts', ids.filter((i) => i.startsWith('urn:li:ugcPost:'))],
  ] as const
  const asked = kinds.filter(([, list]) => list.length)
  const errors: Error[] = []
  await Promise.all(
    asked.map(([key, list]) =>
      li<{ elements?: { share?: string; ugcPost?: string; totalShareStatistics?: Counts }[] }>(s, `organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${orgUrn(s)}&${key}=${listOf(list)}`).then(
        (b) => b.elements?.forEach((e) => (e.share ?? e.ugcPost) && e.totalShareStatistics && found.set((e.share ?? e.ugcPost)!, e.totalShareStatistics)),
        (e: Error) => void errors.push(e),
      ),
    ),
  )
  // one kind missing leaves those posts without counts, and the page says so; with none at all there is nothing to show
  if (asked.length && errors.length === asked.length) throw new Error(`the posts’ counts were refused: ${errors[0].message}`)
  return found
}

let noPictures = 0 // LinkedIn's first access level refuses batch reads; don't spend a call on asking each time
async function liPictures(s: LiSetup, ids: string[]) {
  if (!ids.length || noPictures > Date.now()) return new Map<string, string>()
  try {
    const b = await li<{ results?: Record<string, { downloadUrl?: string }> }>(s, `images?ids=${listOf(ids)}`, { 'X-RestLi-Method': 'BATCH_GET' })
    return new Map(Object.entries(b.results ?? {}).flatMap(([k, v]) => (v.downloadUrl ? [[k, v.downloadUrl] as const] : [])))
  } catch {
    noPictures = Date.now() + 6 * 3600_000
    return new Map<string, string>()
  }
}

const LI_PAGE = 48
export async function linkedinPosts(env: Env, after: string): Promise<PostsPage> {
  const s = liSetup(env)
  if ('ok' in s) return s
  if (after && !/^\d{1,6}$/.test(after)) return { ok: false, error: 'There is no such page of posts' }
  const start = Number(after || 0)
  const fetchedAt = new Date().toISOString()
  const body = await li<{ elements?: LiPost[]; paging?: { links?: { rel?: string }[] } }>(s, `posts?author=${orgUrn(s)}&q=author&count=${LI_PAGE}&start=${start}&sortBy=CREATED`, { 'X-RestLi-Method': 'FINDER' })
  const got = body.elements ?? []
  // adverts that never appear on the Page itself are not the Page's posts
  const list = got.filter((p) => (p.lifecycleState ?? 'PUBLISHED') === 'PUBLISHED' && p.distribution?.feedDistribution !== 'NONE')
  const pics = (c?: LiContent) => [c?.media?.id, ...(c?.multiImage?.images ?? []).map((i) => i.id), c?.article?.thumbnail].filter((i): i is string => !!i?.startsWith('urn:li:image:'))
  const [counts, files] = await Promise.all([liCounts(s, list.map((p) => p.id)), liPictures(s, [...new Set(list.flatMap((p) => pics(p.content)))])])
  return {
    ok: true,
    fetchedAt,
    next: body.paging?.links?.some((l) => l.rel === 'next') || got.length === LI_PAGE ? String(start + LI_PAGE) : null,
    posts: list
      .map((p): Post => {
        const c = p.content
        const images = pics(c).flatMap((i) => files.get(i) ?? [])
        const n = counts.get(p.id)
        const is = (t: string) => !!c?.media?.id?.startsWith(`urn:li:${t}:`)
        const shared = !!p.reshareContext?.parent
        const title = c?.poll?.question ?? c?.article?.title ?? c?.media?.title ?? null
        return {
          id: p.id,
          kind: c?.multiImage ? 'album' : is('video') ? 'video' : is('image') ? 'photo' : is('document') ? 'document' : c?.poll ? 'poll' : c?.article ? 'article' : 'text',
          date: new Date(p.publishedAt ?? p.createdAt ?? 0).toISOString(),
          text: clip(liText(p.commentary ?? '')),
          url: `https://www.linkedin.com/feed/update/${p.id}/`,
          image: images[0] ?? null,
          media: c?.article ? [] : images.map((url) => ({ type: 'image', url })),
          ...(title || shared
            ? {
                card: {
                  title,
                  site: c?.article ? siteOf(c.article.source) : is('document') ? 'Document' : null,
                  link: web(c?.article?.source),
                  poll: c?.poll?.options?.map((o) => ({ label: o.text ?? '', votes: num(o.voteCount) })) ?? null,
                  shared,
                },
              }
            : {}),
          seconds: null,
          likes: num(n?.likeCount),
          comments: num(n?.commentCount),
          shares: num(n?.shareCount),
          views: num(n?.impressionCount),
        }
      })
      .sort((a, b) => b.date.localeCompare(a.date)),
  }
}
