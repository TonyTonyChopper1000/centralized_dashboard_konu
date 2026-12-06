/* The chart format Chat accepts from Claude (written out in api/_chat-prompt.ts), and its check.
   Anything that doesn't add up is turned into a short note, never drawn as a guess. */

export type ChartSpec = {
  type: 'bar' | 'column' | 'line'
  title: string
  unit: 'rupees' | 'count' | 'percent'
  x: string[]
  series: { name: string; values: (number | null)[] }[]
}

const LIMITS = { bar: { series: 1, points: 15 }, column: { series: 2, points: 24 }, line: { series: 3, points: 60 } } as const

export function readChart(raw: string): ChartSpec | string {
  let s: Partial<ChartSpec>
  try {
    s = JSON.parse(raw)
  } catch {
    return 'This chart could not be read.'
  }
  if (!s || typeof s !== 'object') return 'This chart could not be read.'
  if (s.type !== 'bar' && s.type !== 'column' && s.type !== 'line') return 'This chart is of a kind I can’t draw.'
  if (s.unit !== 'rupees' && s.unit !== 'count' && s.unit !== 'percent') return 'This chart has no unit, so it isn’t drawn.'
  if (!Array.isArray(s.x) || s.x.length === 0 || !s.x.every((l) => typeof l === 'string')) return 'This chart has no labels.'
  if (!Array.isArray(s.series) || s.series.length === 0) return 'This chart has no numbers.'
  const lim = LIMITS[s.type]
  if (s.series.length > lim.series || s.x.length > lim.points) return 'This chart has more in it than fits; ask for a narrower one.'
  for (const se of s.series) {
    if (!se || typeof se.name !== 'string' || !Array.isArray(se.values) || se.values.length !== s.x.length) return 'This chart’s numbers don’t line up with its labels.'
    if (!se.values.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)))) return 'This chart has a value that isn’t a number.'
    if (s.type !== 'line' && se.values.some((v) => v !== null && v < 0)) return 'Bars can’t show values below zero.'
  }
  if (s.series.every((se) => se.values.every((v) => v === null))) return 'This chart has no numbers.'
  return {
    type: s.type,
    title: typeof s.title === 'string' ? s.title.slice(0, 120) : '',
    unit: s.unit,
    x: s.x.map((l) => l.slice(0, 40)),
    series: s.series.map((se) => ({ name: se.name.slice(0, 40), values: se.values })),
  }
}
