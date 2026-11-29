import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Building2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  IndianRupee,
  Megaphone,
  PenLine,
  RefreshCw,
  Search,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { FileGroup, TeamFile } from '../api/excel'
import { refreshFiles, useFiles, type FileMark } from './files'
import { ago } from './meta'

const SHOW = 5
const DAY = 86_400_000

const GROUP_ICON: Record<string, LucideIcon> = {
  'campaign-leads': Megaphone,
  'sales-leads': TrendingUp,
  ads: IndianRupee,
  content: PenLine,
  finance: Wallet,
  property: Building2,
  data: Database,
  other: Folder,
}

type When = 'any' | '7d' | '30d' | 'marked'
const WHEN: { id: When; label: string }[] = [
  { id: 'any', label: 'Any time' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'marked', label: 'New & updated' },
]

// "changed 3 days ago" for recent files, a plain date for older ones
function changedLabel(iso: string) {
  const d = new Date(iso)
  if (Date.now() - d.getTime() < 30 * DAY) return `changed ${ago(iso)}`
  return `last changed ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d)}`
}

// wraps the matched part of the text in <mark>
function highlight(text: string, q: string): ReactNode {
  if (!q) return text
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

function FileRow({ f, mark, q, group }: { f: TeamFile; mark?: FileMark; q: string; group?: FileGroup }) {
  const GIcon = group ? GROUP_ICON[group.id] ?? Folder : null
  return (
    <li className={`frow ${mark ? 'is-marked' : ''}`}>
      <FileSpreadsheet size={18} strokeWidth={1.75} className="ficon" aria-hidden />
      <span className="ftext">
        <span className="fname" title={f.name}>
          <span className="fname-text">{highlight(f.name, q)}</span>
          {mark && <span className={`fbadge is-${mark}`}>{mark === 'new' ? 'New' : 'Updated'}</span>}
        </span>
        <span className="muted fmeta">
          {highlight(f.owner, q)} · {f.lastModified ? changedLabel(f.lastModified) : 'date unknown'}
          {f.copies > 1 && ` · ${f.copies} copies, newest shown`}
        </span>
      </span>
      {group && GIcon && (
        <span className="fgroup-tag">
          <GIcon size={13} strokeWidth={2} aria-hidden /> {group.name}
        </span>
      )}
      <a className="fopen" href={f.url} target="_blank" rel="noreferrer noopener" aria-label={`Open ${f.name} in SharePoint (new tab)`}>
        Open <ExternalLink size={14} aria-hidden />
      </a>
    </li>
  )
}

function GroupCard({ group, marks }: { group: FileGroup; marks: Record<string, FileMark> }) {
  const [all, setAll] = useState(false)
  const Icon = GROUP_ICON[group.id] ?? Folder
  // changed files first, then newest
  const files = [...group.files].sort(
    (a, b) => Number(!!marks[b.id]) - Number(!!marks[a.id]) || (b.lastModified ?? '').localeCompare(a.lastModified ?? ''),
  )
  const list = all ? files : files.slice(0, SHOW)
  const changed = group.files.filter((f) => marks[f.id]).length
  const latest = files.reduce<string | null>((m, f) => (f.lastModified && (!m || f.lastModified > m) ? f.lastModified : m), null)
  return (
    <section className="fgroup" aria-labelledby={`fg-${group.id}`}>
      <div className="fgroup-head">
        <span className="fgroup-icon" aria-hidden>
          <Icon size={18} strokeWidth={1.75} />
        </span>
        <div className="fgroup-title">
          <h3 id={`fg-${group.id}`}>{group.name}</h3>
          <p className="muted">
            {group.files.length} sheet{group.files.length === 1 ? '' : 's'}
            {latest && ` · latest ${ago(latest)}`}
          </p>
        </div>
        {changed > 0 && <span className="fbadge is-updated">{changed} changed</span>}
      </div>
      <ul className="flist">
        {list.map((f) => (
          <FileRow key={f.id} f={f} mark={marks[f.id]} q="" />
        ))}
      </ul>
      {files.length > SHOW && (
        <button className="btn-quiet fmore" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all ${files.length}`}
        </button>
      )}
    </section>
  )
}

export default function TeamFiles() {
  const s = useFiles()
  const d = s.data
  const marks = s.marks
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<string>('all')
  const [when, setWhen] = useState<When>('any')
  const input = useRef<HTMLInputElement>(null)

  // "/" jumps to search, like most search boxes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const newCount = Object.values(marks).filter((m) => m === 'new').length
  const updCount = Object.values(marks).filter((m) => m === 'updated').length
  const query = q.trim()
  const filtering = query !== '' || group !== 'all' || when !== 'any'

  const results = useMemo(() => {
    if (!d) return []
    const now = Date.now()
    const out: { f: TeamFile; g: FileGroup }[] = []
    for (const g of d.groups) {
      if (group !== 'all' && g.id !== group) continue
      for (const f of g.files) {
        if (query && !`${f.name} ${f.owner}`.toLowerCase().includes(query.toLowerCase())) continue
        const age = f.lastModified ? now - new Date(f.lastModified).getTime() : Infinity
        if (when === '7d' && age > 7 * DAY) continue
        if (when === '30d' && age > 30 * DAY) continue
        if (when === 'marked' && !marks[f.id]) continue
        out.push({ f, g })
      }
    }
    return out.sort((a, b) => (b.f.lastModified ?? '').localeCompare(a.f.lastModified ?? ''))
  }, [d, group, query, when, marks])

  const reset = () => {
    setQ('')
    setGroup('all')
    setWhen('any')
  }

  return (
    <section className="team-files" aria-labelledby="files-h">
      <div className="files-bar">
        <div>
          <h2 id="files-h" className="section-title">
            Team files
          </h2>
          <p className="muted panel-sub">
            {d ? `${d.total} Excel sheets from SharePoint and OneDrive.` : 'Excel sheets from SharePoint and OneDrive.'} Opens with your own Microsoft sign-in.
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="muted">{s.checkedAt ? `Checked ${ago(s.checkedAt)}` : 'Checking…'}</span>
            <button className="btn-quiet" onClick={() => refreshFiles(true)} disabled={s.loading} aria-busy={s.loading}>
              <RefreshCw size={15} aria-hidden className={s.loading ? 'spin' : ''} /> {s.loading ? 'Checking' : 'Refresh'}
            </button>
          </span>
        </div>
      </div>

      {s.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not load the files.</strong> {s.error}.
        </div>
      )}

      {d && (newCount > 0 || updCount > 0) && (
        <div className="changes" role="status">
          <span className="changes-title">Since your last visit</span>
          <ul>
            {newCount > 0 && <li className="change is-up">{newCount} new sheet{newCount > 1 ? 's' : ''}</li>}
            {updCount > 0 && <li className="change is-info">{updCount} updated</li>}
          </ul>
          <button className="btn-quiet changes-btn" onClick={() => setWhen('marked')}>
            Show them
          </button>
        </div>
      )}
      {d && s.firstVisit && <p className="muted files-first">From your next visit, new and changed sheets are marked here.</p>}

      {!d && !s.error && <div className="skeleton files-skeleton" aria-hidden />}

      {d && (
        <>
          <div className="ftools">
            <label className="fsearch">
              <Search size={17} aria-hidden />
              <span className="sr-only">Search sheets by name or owner</span>
              <input
                ref={input}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur(), e.stopPropagation())}
                placeholder="Search sheets or owners"
                autoComplete="off"
                spellCheck={false}
              />
              {q ? (
                <button className="fsearch-clear" onClick={() => setQ('')} aria-label="Clear search">
                  <X size={15} aria-hidden />
                </button>
              ) : (
                <kbd aria-hidden>/</kbd>
              )}
            </label>
            <div className="seg seg-sm fwhen" role="radiogroup" aria-label="Changed">
              {WHEN.map((w) => (
                <button key={w.id} role="radio" aria-checked={when === w.id} className="seg-btn" onClick={() => setWhen(w.id)}>
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="fchips" role="radiogroup" aria-label="Group">
            <button role="radio" aria-checked={group === 'all'} className="fchip" onClick={() => setGroup('all')}>
              <Folder size={15} strokeWidth={1.75} aria-hidden /> All <span className="fchip-n">{d.total}</span>
            </button>
            {d.groups.map((g) => {
              const Icon = GROUP_ICON[g.id] ?? Folder
              return (
                <button key={g.id} role="radio" aria-checked={group === g.id} className="fchip" onClick={() => setGroup(group === g.id ? 'all' : g.id)}>
                  <Icon size={15} strokeWidth={1.75} aria-hidden /> {g.name} <span className="fchip-n">{g.files.length}</span>
                </button>
              )
            })}
          </div>

          {filtering ? (
            <section className="fresults" aria-live="polite" aria-label="Matching sheets">
              <div className="fresults-head">
                <p>
                  <strong>{results.length}</strong> sheet{results.length === 1 ? '' : 's'}
                  {query && (
                    <>
                      {' '}
                      matching “{query}”
                    </>
                  )}
                </p>
                <button className="btn-quiet" onClick={reset}>
                  Reset filters
                </button>
              </div>
              {results.length === 0 ? (
                <div className="fempty">
                  <p>No sheets match these filters.</p>
                  <p className="muted">Try another word, or a wider time range.</p>
                </div>
              ) : (
                <ul className="flist">
                  {results.map(({ f, g }) => (
                    <FileRow key={f.id} f={f} mark={marks[f.id]} q={query} group={g} />
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <div className="fgrid">
              {d.groups.map((g) => (
                <GroupCard key={g.id} group={g} marks={marks} />
              ))}
            </div>
          )}

          {d.hidden > 0 && (
            <p className="muted files-hidden">
              {d.hidden} sheets with personal data (salaries, candidates, hiring, timesheets) are not listed here.
            </p>
          )}
        </>
      )}
    </section>
  )
}
