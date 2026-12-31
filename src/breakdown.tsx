import { HEX, categoryColors, isUnknown } from './palette'
import { count } from './meta'

// white label text needs 4.5:1; on lighter fills (violet, teal, ochre, pale ramps) it sits on a dark chip
const VAR_HEX: Record<string, string> = {
  '--cat-1': HEX.blue, '--cat-2': HEX.violet, '--cat-3': HEX.teal, '--cat-4': HEX.magenta, '--cat-5': HEX.slate, '--cat-6': HEX.ochre,
  '--ramp-1': '#9db8f0', '--ramp-2': '#6c93e6', '--ramp-3': '#3f70d8', '--ramp-4': '#1f55c4', '--ramp-5': '#163f94', '--ramp-6': '#102e6c',
}
function whiteFails(color: string) {
  const hex = color.startsWith('var(') ? VAR_HEX[color.slice(4, -1).trim()] : color
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return false
  const lin = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  return 1.05 / (L + 0.05) < 4.5
}

/* One bar split into parts, with a tight legend ("■ Cold 99 · 66%").
   Parts of 8% or more carry their label on the bar itself. */
export function Breakdown({ items, label }: { items: { label: string; count: number; color?: string }[]; label?: string }) {
  const total = items.reduce((n, i) => n + i.count, 0) || 1
  const auto = categoryColors(items.map((i) => i.label))
  const rows = items.map((i) => ({ ...i, color: i.color ?? auto[i.label], pct: Math.round((i.count / total) * 100) }))
  return (
    <div className="bd">
      <div className="bd-bar" role="img" aria-label={`${label ? `${label}: ` : ''}${rows.map((r) => `${r.label} ${count(r.count)}, ${r.pct}%`).join('; ')}`}>
        {rows.map((r) =>
          r.count ? (
            <span key={r.label} className={`bd-seg ${isUnknown(r.label) ? 'is-unknown' : ''}`} style={{ flexGrow: r.count, background: r.color }} title={`${r.label}: ${count(r.count)} · ${r.pct}%`}>
              {r.pct >= 8 && (
                <span className={`bd-seg-l ${whiteFails(r.color) ? 'is-chip' : ''}`} aria-hidden>
                  {r.label} {r.pct}%
                </span>
              )}
            </span>
          ) : null,
        )}
      </div>
      <ul className="bd-keys">
        {rows.map((r) => (
          <li key={r.label}>
            <i className={isUnknown(r.label) ? 'is-unknown' : ''} style={{ background: r.color }} aria-hidden />
            <span>{r.label}</span>
            <strong>{count(r.count)}</strong>
            <span className="meta">· {r.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
