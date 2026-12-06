/* Chart category colours. The values live in index.css (--cat-1 … --cat-6, --cat-unknown);
   this file only decides which category gets which slot, so a project or portal keeps its colour
   on every chart and page. Red, amber and green are never used here: they mean status.
   Five hues plus slate, a deliberate grey-blue for "Other", hiring and similar background categories.
   Checked with the dataviz palette validator against the chart surface, EVERY pair (not only neighbours),
   light and dark: colour-blind separation >= 9.5, normal-vision >= 15.8, contrast >= 3:1. */

export const CAT = {
  blue: 'var(--cat-1)',
  violet: 'var(--cat-2)',
  teal: 'var(--cat-3)',
  magenta: 'var(--cat-4)',
  slate: 'var(--cat-5)',
  ochre: 'var(--cat-6)',
} as const

/* "Not recorded" and similar: a pale hatched fill, never a hue */
export const UNKNOWN = 'var(--hatch)'
export const SLOTS = [CAT.blue, CAT.violet, CAT.teal, CAT.magenta, CAT.slate, CAT.ochre]

const UNKNOWN_LABELS = /^(not mentioned|unknown|not typed|other reasons|none|—|-|n\/a)$/i
export const isUnknown = (label: string) => UNKNOWN_LABELS.test(label.trim())

/* Projects (Meta Ads campaign names → api/meta.ts PROJECTS) and portals / lead sources.
   One fixed slot each, the same everywhere. */
const FIXED: Record<string, string> = {
  // projects
  'Rainbow Meadows': CAT.blue,
  MySecure: CAT.violet,
  'Cyber City Opus': CAT.teal,
  'Open Land Chevella': CAT.magenta,
  'Fortune Valley': CAT.ochre,
  'My Casa': CAT.teal,
  'Mango Leaf Villa': CAT.magenta,
  Patiganapur: CAT.ochre,
  'Sri Sai Krishna': CAT.violet,
  Leasing: CAT.slate,
  'Influencer collabs': CAT.magenta,
  Hiring: CAT.slate,
  Other: CAT.slate,
  // portals and lead sources
  NoBroker: CAT.blue,
  MagicBricks: CAT.violet,
  SquareYards: CAT.teal,
  '99acres': CAT.magenta,
  'Housing.com': CAT.ochre,
  'Meta Ads': CAT.slate,
  Facebook: CAT.slate,
  Instagram: CAT.ochre,
  Website: CAT.teal,
  // lead warmth (ordered cold → hot, distinct hues, no status colours)
  Cold: CAT.blue,
  Warm: CAT.ochre,
  Hot: CAT.magenta,
  'Not interested': CAT.slate,
  New: CAT.teal,
}

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/* Colours for the categories of one chart: fixed slots first, then free slots, so no two
   categories in one chart share a colour (up to six named ones; unknowns are hatched). */
export function categoryColors(labels: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  const used = new Set<string>()
  for (const l of labels) {
    if (isUnknown(l)) out[l] = UNKNOWN
    else if (FIXED[l] && !used.has(FIXED[l])) {
      out[l] = FIXED[l]
      used.add(FIXED[l])
    }
  }
  for (const l of labels) {
    if (out[l]) continue
    const start = hash(l) % SLOTS.length
    const free = [...SLOTS.slice(start), ...SLOTS.slice(0, start)].find((c) => !used.has(c))
    out[l] = free ?? UNKNOWN
    if (free) used.add(free)
  }
  return out
}

export const colorOf = (label: string) => (isUnknown(label) ? UNKNOWN : (FIXED[label] ?? SLOTS[hash(label) % SLOTS.length]))

/* The same slots as plain hex, for canvas and SVG drawing (Leaflet cannot read CSS variables) */
export const HEX = { blue: '#073fe3', violet: '#9783e7', teal: '#1aa68f', magenta: '#c10a9b', slate: '#4b575f', ochre: '#967a14', unknown: '#bfd0e0', brand: '#0a6fbd' } as const
