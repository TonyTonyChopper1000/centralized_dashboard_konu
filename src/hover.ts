import { useEffect, useState, type KeyboardEvent } from 'react'

/* Hover state for a chart with n marks. The tooltip closes when the page scrolls or the pointer
   leaves, and the same marks can be walked with the arrow keys once the chart has focus. */
export function useChartHover(n: number) {
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    if (hover === null) return
    const off = () => setHover(null)
    window.addEventListener('scroll', off, { passive: true })
    return () => window.removeEventListener('scroll', off)
  }, [hover])
  const step = (d: number) => setHover((h) => Math.max(0, Math.min(n - 1, (h ?? (d > 0 ? -1 : n)) + d)))
  const keys = {
    tabIndex: 0,
    onFocus: () => setHover((h) => h ?? n - 1),
    onBlur: () => setHover(null),
    onPointerLeave: () => setHover(null),
    onKeyDown: (e: KeyboardEvent) => {
      const map: Record<string, () => void> = {
        ArrowLeft: () => step(-1),
        ArrowUp: () => step(-1),
        ArrowRight: () => step(1),
        ArrowDown: () => step(1),
        Home: () => setHover(0),
        End: () => setHover(n - 1),
        Escape: () => setHover(null),
      }
      if (!map[e.key]) return
      e.preventDefault()
      e.stopPropagation()
      map[e.key]()
    },
  }
  return { hover, setHover, keys }
}
