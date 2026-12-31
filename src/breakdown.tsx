/* Parts of a whole, drawn as squares (src/viz.tsx Units), with every part named and counted beside them. */
import { categoryColors, isUnknown } from './palette'
import { Units } from './viz'

export function Breakdown({ items, label = 'Split', noun }: { items: { label: string; count: number; color?: string }[]; label?: string; noun?: string }) {
  const total = items.reduce((n, i) => n + i.count, 0) || 1
  const auto = categoryColors(items.map((i) => i.label))
  return (
    <Units
      label={label}
      noun={noun}
      parts={items.map((i) => ({ label: i.label, count: i.count, color: i.color ?? auto[i.label], hatched: isUnknown(i.label), pct: Math.round((i.count / total) * 100) }))}
    />
  )
}
