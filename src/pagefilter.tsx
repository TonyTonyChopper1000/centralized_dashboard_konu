/* A filter bar shared by Finance and Agents: one row of choices per filter, a Reset, and a line saying what is
   shown. The pages do their own cutting; this only draws the controls and keeps the choice for the session. */
import { useEffect, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function useSessionFilter<T>(key: string, initial: T, valid: (v: unknown) => v is T) {
  const [f, setF] = useState<T>(() => {
    try {
      const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (valid(v)) return v
    } catch {
      /* a broken saved filter just falls back to the default */
    }
    return initial
  })
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(f))
    } catch {
      /* private mode */
    }
  }, [key, f])
  return [f, setF] as const
}

export type Choice<V> = { value: V; label: string; n?: number }

export function Chips<V>({ label, value, choices, onPick }: { label: string; value: V; choices: Choice<V>[]; onPick: (v: V) => void }) {
  return (
    <div className="fchips fbar-chips" role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <button key={String(c.value)} role="radio" aria-checked={value === c.value} className="fchip" onClick={() => onPick(c.value)}>
          {c.label}
          {c.n !== undefined && <span className="fchip-n">{c.n}</span>}
        </button>
      ))}
    </div>
  )
}

export function PickList({ label, value, choices, onPick }: { label: string; value: string; choices: Choice<string>[]; onPick: (v: string) => void }) {
  return (
    <label className="ag-select fbar-select">
      <span className="muted">{label}</span>
      <select value={value} onChange={(e) => onPick(e.target.value)}>
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
            {c.n !== undefined ? ` (${c.n})` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

export function PageFilterBar({ label, changed, onReset, note, children }: { label: string; changed: boolean; onReset: () => void; note: ReactNode; children: ReactNode }) {
  return (
    <section className="fbar" aria-label={label}>
      <div className="fbar-in">
        {children}
        {changed && (
          <button className="btn-quiet fbar-reset" onClick={onReset}>
            <X size={14} aria-hidden /> Reset
          </button>
        )}
      </div>
      <p className="fbar-note muted" aria-live="polite">
        {note}
      </p>
    </section>
  )
}
