import { useEffect, useSyncExternalStore } from 'react'
import type { TeamFiles } from '../api/excel'
import { apiFetch } from './session'

type FilesOk = Extract<TeamFiles, { ok: true }>
export type FileMark = 'new' | 'updated'

type State = {
  data: FilesOk | null
  error: string | null
  loading: boolean
  checkedAt: number | null
  marks: Record<string, FileMark> // file id → why it is highlighted
  firstVisit: boolean
}

const POLL_MS = 5 * 60_000
const SEEN_KEY = 'konu.files.seen.v1' // file id → lastModified the founder last saw

let state: State = { data: null, error: null, loading: false, checkedAt: null, marks: {}, firstVisit: false }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

function readSeen(): Record<string, string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? (JSON.parse(raw) as Record<string, string>) : null
  } catch {
    return null
  }
}

function writeSeen(d: FilesOk) {
  try {
    const seen: Record<string, string> = {}
    for (const g of d.groups) for (const f of g.files) seen[f.id] = f.lastModified ?? ''
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
  } catch {
    /* private mode: marks then last for this visit only */
  }
}

// Compare with what was seen last time. Marks stay until the next visit, then reset.
function markChanges(d: FilesOk, seen: Record<string, string>): Record<string, FileMark> {
  const marks: Record<string, FileMark> = {}
  for (const g of d.groups) {
    for (const f of g.files) {
      if (!(f.id in seen)) marks[f.id] = 'new'
      else if ((f.lastModified ?? '') > seen[f.id]) marks[f.id] = 'updated'
    }
  }
  return marks
}

let inflight: Promise<void> | null = null
let baseline: Record<string, string> | null | undefined // what was seen before this visit

export function refreshFiles(force = false) {
  if (inflight) return inflight
  emit({ loading: true })
  inflight = apiFetch(`/api/excel?files=1${force ? '&fresh=1' : ''}`)
    .then(async (r) => {
      const body = (await r.json().catch(() => null)) as TeamFiles | null
      if (!body) throw new Error(`Server returned ${r.status}`)
      if (!body.ok) throw new Error(body.error)
      if (baseline === undefined) baseline = readSeen()
      const firstVisit = baseline === null
      // on later checks in the same visit, keep earlier marks and add anything newer
      const marks = firstVisit ? {} : { ...state.marks, ...markChanges(body, baseline ?? {}) }
      writeSeen(body)
      emit({ data: body, error: null, checkedAt: Date.now(), marks, firstVisit })
    })
    .catch((e: unknown) => emit({ error: e instanceof Error ? e.message : 'Could not reach SharePoint', checkedAt: Date.now() }))
    .finally(() => {
      inflight = null
      emit({ loading: false })
    })
  return inflight
}

let started = false
function start() {
  if (started) return
  started = true
  refreshFiles()
  window.setInterval(() => document.visibilityState === 'visible' && refreshFiles(), POLL_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (!state.checkedAt || Date.now() - state.checkedAt > 60_000)) refreshFiles()
  })
}

export function useFiles(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
