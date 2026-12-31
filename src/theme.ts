/* Light or dark, chosen with the switch in the sidebar (the top bar on small screens) and kept in this browser.
   The choice applies inside the dashboard only; the front door keeps its own look. */
import { useLayoutEffect, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'konu:theme'
const BAR = { light: '#f4f5f6', dark: '#0e1114' } // the browser's own bar follows the page

function saved(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

// one choice shared by every switch on the page
let current: Theme | null = null
const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const read = () => (current ??= saved())
function setTheme(t: Theme) {
  current = t
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* private mode: the choice lasts this visit */
  }
  listeners.forEach((l) => l())
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, read), setTheme] as const
}

/* Paints the choice on the page; the dashboard calls it once */
export function usePaintTheme() {
  const [theme] = useTheme()
  useLayoutEffect(() => {
    const root = document.documentElement
    // swap every colour in one frame rather than letting each card fade on its own
    root.classList.add('theme-swap')
    root.dataset.theme = theme
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-swap')))
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
    return () => {
      cancelAnimationFrame(raf)
      root.classList.remove('theme-swap')
      delete root.dataset.theme
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR.light)
    }
  }, [theme])
}
