/* Sales filters: a date range and an enquiry source at the top of the Zoho view.
   The cutting happens in api/zoho.ts (?days= and ?source=), on the same rows and with the same calculations;
   with no filter the page uses the shared Zoho read, so the hub's alerts and cards never change with it. */
import { createContext, useContext, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { ZohoSummary } from '../api/zoho'
import { apiFetch } from './session'
import { useZoho } from './zoho'

type ZohoOk = Extract<ZohoSummary, { ok: true }>
export type SRange = 7 | 30 | 90 | null
export type SFilter = { days: SRange; source: string | null }
export const S_DEFAULT: SFilter = { days: null, source: null }
const KEY = 'konu:sales-filter'

export function useSalesFilter() {
  const [f, setF] = useState<SFilter>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SFilter | null
      if (v && [7, 30, 90, null].includes(v.days)) return { days: v.days, source: typeof v.source === 'string' ? v.source : null }
    } catch {
      /* a broken saved filter just falls back to the default */
    }
    return S_DEFAULT
  })
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(f))
    } catch {
      /* private mode */
    }
  }, [f])
  return [f, setF] as const
}

const isDefault = (f: SFilter) => f.days === null && f.source === null

/* the span the page's "last N days" counts use: the range, or 30 days with no range */
const SpanContext = createContext(30)
export const SpanProvider = SpanContext.Provider
export const useSpan = () => useContext(SpanContext)

/* ---------- the data for one filter ---------- */

type View = {
  data: ZohoOk | null
  loading: boolean
  error: string | null
  checkedAt: number | null
  changedKeys: string[]
}
const cache = new Map<string, { at: number; data: ZohoOk }>()

export function useZohoView(f: SFilter): View {
  const z = useZoho()
  const key = `${f.days ?? ''}|${f.source ?? ''}`
  const [got, setGot] = useState<{ key: string; data: ZohoOk | null; error: string | null; at: number | null; loading: boolean }>({ key: '', data: null, error: null, at: null, loading: false })

  // a filtered read follows the shared one: when Zoho is checked again, so is the filtered view
  useEffect(() => {
    if (isDefault(f)) return
    const hit = cache.get(key)
    if (hit && z.checkedAt !== null && hit.at >= z.checkedAt) {
      setGot({ key, data: hit.data, error: null, at: hit.at, loading: false })
      return
    }
    let live = true
    setGot((g) => ({ key, data: g.key === key ? g.data : (hit?.data ?? null), error: null, at: g.at, loading: true }))
    const q = new URLSearchParams()
    if (f.days) q.set('days', String(f.days))
    if (f.source) q.set('source', f.source)
    apiFetch(`/api/zoho?${q}`)
      .then(async (r) => {
        const body = (await r.json().catch(() => null)) as ZohoSummary | null
        if (!body) throw new Error(`Server returned ${r.status}`)
        if (!body.ok) throw new Error(body.error)
        const at = Date.now()
        cache.set(key, { at, data: body })
        if (live) setGot({ key, data: body, error: null, at, loading: false })
      })
      .catch((e: unknown) => {
        if (live) setGot((g) => ({ ...g, key, error: e instanceof Error ? e.message : 'Could not reach Zoho', loading: false }))
      })
    return () => {
      live = false
    }
  }, [key, z.checkedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  if (isDefault(f)) return { data: z.data, loading: z.loading, error: z.error, checkedAt: z.checkedAt, changedKeys: z.changedKeys }
  const mine = got.key === key
  return {
    data: mine ? got.data : (cache.get(key)?.data ?? null),
    loading: mine ? got.loading : true,
    error: mine ? got.error : null,
    checkedAt: mine ? got.at : null,
    changedKeys: [],
  }
}

/* ---------- the bar ---------- */

const RANGES: { days: SRange; label: string }[] = [
  { days: null, label: 'All time' },
  { days: 90, label: '90 days' },
  { days: 30, label: '30 days' },
  { days: 7, label: '7 days' },
]

export function SalesFilterBar({ f, setF, sources, loading }: { f: SFilter; setF: (f: SFilter) => void; sources: string[]; loading: boolean }) {
  // a source picked earlier stays listed even if it has dropped out of the top ten
  const list = f.source && !sources.includes(f.source) ? [...sources, f.source] : sources
  return (
    <section className="fbar" aria-label="Filter the Zoho numbers" aria-busy={loading}>
      <div className="fbar-in">
        <div className="seg seg-sm" role="radiogroup" aria-label="Date range">
          {RANGES.map((r) => (
            <button key={r.label} role="radio" aria-checked={f.days === r.days} className="seg-btn" onClick={() => setF({ ...f, days: r.days })}>
              {r.label}
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <div className="fchips fbar-chips" role="radiogroup" aria-label="Enquiry source">
            {[null, ...list].map((name) => (
              <button key={name ?? 'all'} role="radio" aria-checked={f.source === name} className="fchip" onClick={() => setF({ ...f, source: name })}>
                {name ?? 'All sources'}
              </button>
            ))}
          </div>
        )}
        {!isDefault(f) && (
          <button className="btn-quiet fbar-reset" onClick={() => setF(S_DEFAULT)}>
            <X size={14} aria-hidden /> Reset
          </button>
        )}
      </div>
      <p className="fbar-note muted" aria-live="polite">
        {loading ? (
          'Reading Zoho for this filter…'
        ) : (
          <>
            Showing <strong>{f.days ? `the last ${f.days} days` : 'all time'}</strong>, <strong>{f.source ?? 'every source'}</strong>.{' '}
            {isDefault(f)
              ? 'Pick a range or a source and every Zoho panel below follows it.'
              : 'Enquiries, clients, deals, calls, notes and follow-ups follow the filter; site visits, offers and tasks always count every record.'}
          </>
        )}
      </p>
    </section>
  )
}
