/* Light or dark, chosen with the switch in the top bar and kept in this browser.
   The choice applies inside the dashboard only; the front door keeps its own look. */
import { useLayoutEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'konu:theme'
const BAR = { light: '#f7f5f0', dark: '#151412' } // the browser's own bar follows the page

function saved(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(saved)
  useLayoutEffect(() => {
    const root = document.documentElement
    // swap every colour in one frame rather than letting each card fade on its own
    root.classList.add('theme-swap')
    root.dataset.theme = theme
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-swap')))
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* private mode: the choice lasts this visit */
    }
    return () => {
      cancelAnimationFrame(raf)
      root.classList.remove('theme-swap')
      delete root.dataset.theme
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR.light)
    }
  }, [theme])
  return [theme, setTheme] as const
}
