/* One way to read a live source, used by Zoho, the team sheets, Meta Ads, social media and the file list.
   - an open page asks again every `poll` ms, and as soon as someone comes back to it
   - numbers that reach MAX_AGE_MS are removed, then read again past the server's own copy
   - checkedAt is the last read that worked; a failed one never moves it
   - a request that hangs is given up on, so it can't block the next one */
import { useEffect, useSyncExternalStore } from 'react'
import { apiFetch } from './session'

export const MAX_AGE_MS = 30 * 60_000
const TIMEOUT_MS = 90_000

export const tooOld = (at: number | null) => at !== null && Date.now() - at >= MAX_AGE_MS

export type LiveState<T> = { data: T | null; error: string | null; loading: boolean; checkedAt: number | null }

// for a header over several sources: the oldest of their reads, or null while one of them has nothing to show
export const oldestRead = (...from: { checkedAt: number | null }[]) => (from.some((s) => s.checkedAt === null) ? null : Math.min(...from.map((s) => s.checkedAt!)))

type Ok<B> = Extract<B, { ok: true }>

export async function readLive<B extends { ok: boolean; error?: string }>(path: string, name: string): Promise<Ok<B>> {
  let timer = 0
  const late = new Promise<never>((_, no) => {
    timer = window.setTimeout(() => no(new Error(`${name} took too long to answer`)), TIMEOUT_MS)
  })
  try {
    const r = await Promise.race([apiFetch(path, { cache: 'no-store', headers: { Accept: 'application/json' } }), late])
    const body = (await Promise.race([r.json().catch(() => null), late])) as B | null
    if (!body) throw new Error(`Server returned ${r.status}`)
    if (!body.ok) throw new Error(body.error ?? `Server returned ${r.status}`)
    return body as Ok<B>
  } finally {
    window.clearTimeout(timer)
  }
}

/* `empty` is the source's own extra state (what changed, marks); `onRead` works it out from each new read, and
   `onDrop` says what goes when the numbers are removed for being too old. */
export function createLive<B extends { ok: boolean; error?: string }, X extends object>(o: {
  path: string
  name: string
  poll: number
  empty: X
  onRead: (body: Ok<B>, prev: LiveState<Ok<B>> & X) => Partial<X>
  onDrop?: Partial<X>
}) {
  type State = LiveState<Ok<B>> & X
  let state: State = { data: null, error: null, loading: false, checkedAt: null, ...o.empty }
  const listeners = new Set<() => void>()
  const emit = (next: Partial<LiveState<Ok<B>>> | Partial<X>) => {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }

  let inflight: Promise<void> | null = null
  let triedAt = 0
  const refresh = (force = false) => {
    if (inflight) return inflight
    triedAt = Date.now()
    emit({ loading: true })
    inflight = readLive<B>(force ? `${o.path}${o.path.includes('?') ? '&' : '?'}fresh=1` : o.path, o.name)
      .then((body) => emit({ ...o.onRead(body, state), data: body, error: null, checkedAt: Date.now() }))
      .catch((e: unknown) => emit({ error: e instanceof Error ? e.message : `Could not reach ${o.name}` }))
      .finally(() => {
        inflight = null
        emit({ loading: false })
      })
    return inflight
  }

  const check = (wait: number) => {
    if (tooOld(state.checkedAt)) emit({ ...o.onDrop, data: null, checkedAt: null })
    if (document.visibilityState === 'visible' && Date.now() - triedAt >= wait) void refresh(state.checkedAt === null)
  }

  let started = false
  const start = () => {
    if (started) return
    started = true
    void refresh()
    // a short beat, so a computer that slept or a throttled tab catches up within seconds
    window.setInterval(() => check(o.poll), 10_000)
    const back = () => check(60_000)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('pageshow', back)
    window.addEventListener('online', () => check(5_000))
  }

  const subscribe = (cb: () => void) => {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  }
  const useLive = (): State => {
    useEffect(start, [])
    return useSyncExternalStore(subscribe, () => state)
  }
  return { refresh, useLive }
}
