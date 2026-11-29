import { useState } from 'react'
import { ExternalLink, FileSpreadsheet, RefreshCw } from 'lucide-react'
import type { FileGroup } from '../api/excel'
import { refreshFiles, useFiles, type FileMark } from './files'
import { ago } from './meta'

const SHOW = 5
const MONTH = 30 * 86_400_000

// "changed 3 days ago" for recent files, a plain date for older ones
function changedLabel(iso: string) {
  const d = new Date(iso)
  if (Date.now() - d.getTime() < MONTH) return `changed ${ago(iso)}`
  return `last changed ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d)}`
}

function Group({ group, marks }: { group: FileGroup; marks: Record<string, FileMark> }) {
  const [all, setAll] = useState(false)
  // changed files first, then newest
  const files = [...group.files].sort((a, b) => Number(!!marks[b.id]) - Number(!!marks[a.id]) || (b.lastModified ?? '').localeCompare(a.lastModified ?? ''))
  const list = all ? files : files.slice(0, SHOW)
  const changed = group.files.filter((f) => marks[f.id]).length
  return (
    <section className="fgroup" aria-labelledby={`fg-${group.id}`}>
      <div className="fgroup-head">
        <h3 id={`fg-${group.id}`}>{group.name}</h3>
        <span className="count">{group.files.length}</span>
        {changed > 0 && <span className="fbadge is-updated">{changed} changed</span>}
      </div>
      <ul className="flist">
        {list.map((f) => (
          <li key={f.id} className={`frow ${marks[f.id] ? 'is-marked' : ''}`}>
            <FileSpreadsheet size={18} strokeWidth={1.75} className="ficon" aria-hidden />
            <span className="ftext">
              <span className="fname" title={f.name}>
                <span className="fname-text">{f.name}</span>
                {marks[f.id] && <span className={`fbadge is-${marks[f.id]}`}>{marks[f.id] === 'new' ? 'New' : 'Updated'}</span>}
              </span>
              <span className="muted fmeta">
                {f.owner} · {f.lastModified ? changedLabel(f.lastModified) : 'date unknown'}
                {f.copies > 1 && ` · ${f.copies} copies, newest shown`}
              </span>
            </span>
            <a className="fopen" href={f.url} target="_blank" rel="noreferrer noopener" aria-label={`Open ${f.name} in SharePoint (new tab)`}>
              Open <ExternalLink size={14} aria-hidden />
            </a>
          </li>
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
  const newCount = Object.values(marks).filter((m) => m === 'new').length
  const updCount = Object.values(marks).filter((m) => m === 'updated').length

  return (
    <section className="team-files" aria-labelledby="files-h">
      <div className="files-bar">
        <div>
          <h2 id="files-h" className="section-title">
            Team files
          </h2>
          <p className="muted panel-sub">
            {d ? `${d.total} Excel sheets from SharePoint and OneDrive, grouped by what they hold.` : 'Excel sheets from SharePoint and OneDrive.'} Opens with your own Microsoft sign-in.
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
        </div>
      )}
      {d && s.firstVisit && <p className="muted files-first">From your next visit, new and changed sheets are marked here.</p>}

      {!d && !s.error && <div className="skeleton files-skeleton" aria-hidden />}

      {d && (
        <>
          <div className="fgrid">
            {d.groups.map((g) => (
              <Group key={g.id} group={g} marks={marks} />
            ))}
          </div>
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
