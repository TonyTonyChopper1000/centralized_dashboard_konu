import type { TeamFiles } from '../api/excel'
import { createLive } from './live'

type FilesOk = Extract<TeamFiles, { ok: true }>
export type FileMark = 'new' | 'updated'

const SEEN_KEY = 'konu.files.seen.v1' // file id → lastModified the founder last saw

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

let baseline: Record<string, string> | null | undefined // what was seen before this visit

const live = createLive<TeamFiles, { marks: Record<string, FileMark>; firstVisit: boolean }>({
  path: '/api/excel?files=1',
  name: 'SharePoint',
  poll: 5 * 60_000,
  empty: { marks: {}, firstVisit: false }, // marks: file id → why it is highlighted
  onRead: (body, was) => {
    if (baseline === undefined) baseline = readSeen()
    const firstVisit = baseline === null
    // on later checks in the same visit, keep earlier marks and add anything newer
    const marks = firstVisit ? {} : { ...was.marks, ...markChanges(body, baseline ?? {}) }
    writeSeen(body)
    return { marks, firstVisit }
  },
})
export const refreshFiles = live.refresh
export const useFiles = live.useLive
