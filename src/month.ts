/* The content calendar's data: one month of real posts, the team's plan, and which plan each post belongs to. */
import { useEffect, useReducer } from 'react'
import type { ContentPlan, PlanItem, PlanPlatform } from '../api/_plan'
import type { Post, SocialMonth } from '../api/social'
import { createLive, readLive, tooOld } from './live'
import type { Platform } from './posts'

/* ---------- reading ---------- */

type Month = Extract<SocialMonth, { ok: true }>
type Kept = { at: number | null; triedAt: number; data: Month | null; error: string | null; busy: boolean }
const kept = new Map<string, Kept>()
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())
const POLL = 10 * 60_000

async function read(month: string, fresh = false) {
  const was = kept.get(month)
  if (was?.busy) return
  const now: Kept = { at: null, data: null, error: null, ...was, triedAt: Date.now(), busy: true }
  kept.set(month, now)
  tell()
  try {
    now.data = await readLive<SocialMonth>(`/api/social?month=${month}${fresh ? '&fresh=1' : ''}`, 'the content calendar')
    now.at = Date.now()
    now.error = null
  } catch (e) {
    now.error = e instanceof Error ? e.message : 'Could not reach the server'
  }
  now.busy = false
  tell()
}

const plan = createLive<ContentPlan, object>({ path: '/api/social?plan=1', name: 'the content sheet', poll: POLL, empty: {}, onRead: () => ({}) })
export const usePlan = plan.useLive

let open: string | null = null
export function refreshCalendar() {
  void plan.refresh(true)
  if (open) void read(open, true)
}

// only the month on screen is read and kept up to date; the 30-minute rule is the same as in live.ts
export function useMonth(month: string) {
  const [, draw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    open = month
    listeners.add(draw)
    const check = (wait = POLL) => {
      const k = kept.get(month)
      const old = !!k && tooOld(k.at)
      if (k && old) {
        Object.assign(k, { at: null, data: null })
        tell()
      }
      if (document.visibilityState === 'visible' && (!k || Date.now() - k.triedAt >= wait)) void read(month, old)
    }
    check()
    const timer = window.setInterval(check, 10_000, POLL)
    const back = () => check(60_000)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      open = null
      listeners.delete(draw)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [month])
  const k = kept.get(month)
  const fine = k && !tooOld(k.at)
  return { data: fine ? k.data : null, checkedAt: fine ? k.at : null, error: k?.error ?? null }
}

/* ---------- days ---------- */

export const istDay = (t: number | string) => new Date(new Date(t).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10)
export const addMonths = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7)
export const daysOf = (m: string) => {
  const first = `${m}-01`
  const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()
  return Array.from({ length: n }, (_, i) => addDays(first, i))
}
const gap = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000)

/* ---------- plan against posts ---------- */

/* posted: found, `days` after its planned day (minus: before). byDay: matched only because it is the same platform on
   the same day. missing: its day has passed and the platform, read in full, has no such post. unknown: can't be checked. */
export type State = 'posted' | 'planned' | 'missing' | 'dropped' | 'unknown'
export type Entry = {
  id: string
  day: string
  platform: PlanPlatform | null
  post: Post | null
  plan: PlanItem | null
  state: State
  days: number
  byDay: boolean
}

const words = (s: string) => new Set(s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [])
// how much of the shorter text's wording is in the other: a plan's title is usually a piece of the caption
function alike(a: string, b: string) {
  const x = words(a)
  const y = words(b)
  const small = Math.min(x.size, y.size)
  if (small < 2) return x.size === 1 && y.size === 1 && [...x][0] === [...y][0] ? 1 : 0
  return [...x].filter((w) => y.has(w)).length / small
}
// the code inside a post's address, whatever comes around it
const codeOf = (url: string | null) => url?.match(/(?:\/(?:p|reel|reels|tv|shorts|live|videos|posts|status)\/|urn:li:(?:share|ugcPost):|[?&]v=|youtu\.be\/)([\w-]{6,})/)?.[1] ?? null
const DROPPED = /\b(cancel|drop|reject|skip|postpone|on hold|not going)/i
const NEAR = 3
// a plan that names no platform is only called missed when these were all read
const CORE: Platform[] = ['instagram', 'youtube', 'facebook']

export function lineUp(month: string, today: string, feeds: { key: Platform; complete: boolean; posts: Post[] }[], items: PlanItem[] | null): Entry[] {
  const posts = feeds.flatMap((f) => f.posts.map((post) => ({ key: f.key, post, day: istDay(post.date) })))
  const from = addDays(`${month}-01`, -NEAR)
  const to = addDays(daysOf(month).at(-1)!, NEAR)
  const slots = (items ?? [])
    .filter((p) => p.date >= from && p.date <= to)
    .flatMap((plan) => (plan.platforms.length ? plan.platforms : [null]).map((platform) => ({ plan, platform, out: DROPPED.test(plan.status ?? '') })))

  // the surest pairs first; a post and a plan are each used once
  const pairs = slots.flatMap((s, i) =>
    posts.flatMap((p, j) => {
      if (s.platform && s.platform !== p.key) return []
      const code = codeOf(s.plan.link)
      const same = !!code && code === codeOf(p.post.url)
      const off = gap(p.day, s.plan.date)
      if (!same && (Math.abs(off) > NEAR || s.out)) return []
      const like = alike(s.plan.title, p.post.text)
      if (!same && like < 0.5 && off !== 0) return []
      return [{ i, j, off, byDay: !same && like < 0.5, score: same ? 100 : like * 10 - Math.abs(off) }]
    }),
  )
  pairs.sort((a, b) => b.score - a.score)
  const slotTo = new Map<number, (typeof pairs)[number]>()
  const postTo = new Set<number>()
  for (const p of pairs)
    if (!slotTo.has(p.i) && !postTo.has(p.j)) {
      slotTo.set(p.i, p)
      postTo.add(p.j)
    }

  const entries: Entry[] = slots.map(({ plan, platform, out }, i) => {
    const hit = slotTo.get(i)
    const id = `plan:${plan.id}:${platform ?? 'any'}`
    if (hit) return { id, day: posts[hit.j].day, platform: posts[hit.j].key, post: posts[hit.j].post, plan, state: 'posted', days: hit.off, byDay: hit.byDay }
    const read = platform ? feeds.some((f) => f.key === platform && f.complete) : CORE.every((k) => feeds.some((f) => f.key === k)) && feeds.every((f) => f.complete)
    const state: State = out ? 'dropped' : plan.date >= today ? 'planned' : read ? 'missing' : 'unknown'
    return { id, day: plan.date, platform, post: null, plan, state, days: 0, byDay: false }
  })
  posts.forEach((p, j) => {
    if (!postTo.has(j)) entries.push({ id: `post:${p.post.id}`, day: p.day, platform: p.key, post: p.post, plan: null, state: 'posted', days: 0, byDay: false })
  })
  const at = (e: Entry) => (e.post ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(e.post.date)) : (e.plan?.time ?? '24:00'))
  return entries.filter((e) => e.day.startsWith(month)).sort((a, b) => a.day.localeCompare(b.day) || at(a).localeCompare(at(b)))
}
