/* Whether the assistant is open, and a question handed to it from the page. Any control can open it
   (the top bar, the brief on Today, Cmd or Ctrl K); src/chat.tsx draws it. */
import { useSyncExternalStore } from 'react'

type State = {
  open: boolean
  calm: boolean // opened from the keyboard: no entrance motion
  ask: { q: string; n: number } | null // a question to send as soon as the panel is up
}

let state: State = { open: false, calm: false, ask: null }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

let n = 0
export const openAssistant = (calm = false) => emit({ open: true, calm })
export const askAssistant = (q: string) => emit({ open: true, calm: false, ask: { q, n: ++n } })
export const closeAssistant = () => emit({ open: false, ask: null })
export const useAssistant = () => useSyncExternalStore(subscribe, () => state)

/* A media query as state */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
  )
}

/* From this width the assistant docks beside the page; below it, it opens over the page */
export const DOCK = '(min-width: 1200px)'
