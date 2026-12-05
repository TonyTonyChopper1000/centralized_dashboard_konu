import { useState } from 'react'
import { ChevronRight, Database, ExternalLink, Info } from 'lucide-react'
import { ChartSource, useLiveTeams } from './shared'
import { AlertList, KpiCard, KpiGrid, PageHeader, SnapshotPill, StatusIcon } from './ui'
import { Nil } from './bits'
import { count, shortDate } from './meta'
import { RankBars } from './bizcharts'
import {
  BHU,
  CAVEATS,
  DATA_AS_OF,
  DATA_DETAIL,
  DATA_SOURCE,
  DATA_SOURCE_URL,
  SCRAPE_DASHBOARD_URL,
  HMDA,
  INV,
  KHATA,
  NOT_COLLECTED,
  SITES,
  SOURCES,
  TGRAC_CATALOGUE,
  TGRAC_FOLDERS,
  UNFINISHED,
  type SourceState,
} from './datainv'

const Src = () => <ChartSource from={DATA_SOURCE} detail={DATA_DETAIL} />
export const millions = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : count(n))
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e4 ? `${Math.round(n / 1e3)} K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} K` : count(n))
const STATE_WORD: Record<SourceState, string> = { done: 'Complete', partial: 'Partial', running: 'Running', stopped: 'Stopped' }

/* ---------- every source in one table: what it gave and where it stands ---------- */

type Row = { name: string; kind: string; metric: string | null; filter: Filter; word: string; note: string | null; level: 'ok' | 'warn' | 'bad' | 'soon' }
type Filter = 'done' | 'partial' | 'stopped' | 'captcha' | 'other'
const FILTERS: { id: 'all' | Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'done', label: 'Complete' },
  { id: 'partial', label: 'Partial' },
  { id: 'stopped', label: 'Stopped' },
  { id: 'captcha', label: 'Blocked by CAPTCHA' },
  { id: 'other', label: 'Not collected' },
]
const ROWS: Row[] = [
  ...SOURCES.map((s) => ({
    name: s.name,
    kind: s.kind,
    metric: s.metric,
    filter: (s.state === 'running' ? 'partial' : s.state) as Filter,
    word: STATE_WORD[s.state],
    note: s.note !== 'Complete' ? s.note : null,
    level: (s.state === 'done' ? 'ok' : s.state === 'stopped' ? 'bad' : s.state === 'partial' ? 'warn' : 'ok') as Row['level'],
  })),
  ...NOT_COLLECTED.map((n) => ({
    name: n.source,
    kind: n.reason,
    metric: null,
    filter: (n.captcha ? 'captcha' : 'other') as Filter,
    word: n.captcha ? 'Blocked' : 'Not collected',
    note: n.captcha ? 'CAPTCHA' : null,
    level: (n.captcha ? 'bad' : 'soon') as Row['level'],
  })),
]

function SourceTable() {
  const [f, setF] = useState<'all' | Filter>('all')
  const rows = f === 'all' ? ROWS : ROWS.filter((r) => r.filter === f)
  return (
    <>
      <div className="fchips dsrc-chips" role="radiogroup" aria-label="Show sources">
        {FILTERS.map((x) => {
          const n = x.id === 'all' ? ROWS.length : ROWS.filter((r) => r.filter === x.id).length
          if (!n) return null
          return (
            <button key={x.id} role="radio" aria-checked={f === x.id} className="fchip" onClick={() => setF(x.id)}>
              {x.label} <span className="fchip-n">{n}</span>
            </button>
          )
        })}
      </div>
      <ul className="dsrc" aria-live="polite">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="dsrc-name">
              <strong>{r.name}</strong>
              <span className="muted">{r.kind}</span>
            </span>
            <span className="dsrc-metric">{r.metric ?? <span className="muted">Nothing saved</span>}</span>
            <span className={`dstate is-${r.filter}`}>
              <StatusIcon level={r.level} size={14} />
              {r.word}
              {r.note && <span> · {r.note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

// rounded down, so 99.99% never reads as 100%
const pctText = (p: number) => (p >= 99 && p < 100 ? `${(Math.floor(p * 100) / 100).toFixed(2)}%` : p >= 10 ? `${p.toFixed(1)}%` : `${p.toFixed(2)}%`)

function Progress({ label, done, total, note, tone }: { label: string; done: number; total: number; note: string; tone: 'ok' | 'warn' | 'bad' }) {
  const p = (done / total) * 100
  return (
    <div className="dprog">
      <div className="dprog-head">
        <span>{label}</span>
        <strong>{pctText(p)}</strong>
      </div>
      <span className="dprog-t" aria-hidden>
        <span className={`is-${tone}`} style={{ width: `${Math.max(p, 0.6)}%` }} />
      </span>
      <span className="muted dprog-note">{note}</span>
    </div>
  )
}

export default function DataPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'data')!
  const mine = alerts.filter((a) => a.team === 'data')
  const parcelPct = (INV.parcelsSaved / INV.parcelsExpected) * 100

  const items = [
    { k: 'rows', label: 'Rows saved', value: `~${millions(INV.csvRows)}`, note: 'Structured rows as CSV' },
    { k: 'links', label: 'Sources collected', value: `${INV.collected} of ${INV.links}`, note: `${INV.captcha} blocked by CAPTCHA`, tone: 'warn' as const },
    { k: 'parcels', label: 'Parcel outlines', value: pctText(parcelPct), note: `${millions(INV.parcelsSaved)} of ${millions(INV.parcelsExpected)}` },
    { k: 'docs', label: 'Documents', value: count(INV.documents), note: `${INV.documentsGb} GB of PDFs and images` },
    { k: 'pages', label: 'Web pages read', value: count(INV.pages), note: `${INV.tables} tables pulled out` },
    { k: 'disk', label: 'On disk', value: `${INV.diskGb} GB`, note: 'Crawled 26–29 Nov' },
  ]

  return (
    <>
      <PageHeader
        icon={Database}
        title="Data"
        status={team.status}
        reason={team.headline}
        fresh={<SnapshotPill date={`${shortDate(DATA_AS_OF)}, 14:09`} />}
        actions={
          <>
            <a className="btn" href={DATA_SOURCE_URL} target="_blank" rel="noreferrer noopener">
              Open the data inventory <ExternalLink size={14} aria-hidden />
            </a>
            <a className="btn" href={SCRAPE_DASHBOARD_URL} target="_blank" rel="noreferrer noopener">
              Open the scraping dashboard <ExternalLink size={14} aria-hidden />
            </a>
          </>
        }
      />

      <KpiGrid label="Data collection numbers">
        {items.map((f) => (
          <KpiCard key={f.k} label={f.label} value={f.value} note={f.note} tone={f.tone} />
        ))}
      </KpiGrid>

      <section className="panel alerts-wide">
        <AlertList alerts={mine} headingId="d-alerts-h" />
      </section>

      <section className="panel dsrc-panel" aria-labelledby="d-src-h">
        <h2 id="d-src-h" className="panel-title">
          Every source in the brief
        </h2>
        <p className="muted panel-sub">
          {INV.collected} of {INV.links} brief links collected · biggest first · what each source gave and where it stands
        </p>
        <SourceTable />
        <Src />
      </section>

      <div className="mk-grid two">
        <section className="panel is-spread" aria-labelledby="d-cov-h">
          <h2 id="d-cov-h" className="panel-title">
            The big jobs
          </h2>
          <p className="muted panel-sub">How far the three largest downloads got</p>
          <div className="dprogs">
            <Progress label="Parcel outlines" done={INV.parcelsSaved} total={INV.parcelsExpected} note={`Complete · ${INV.parcelsNoOutline} without a usable outline`} tone="ok" />
            <Progress label="TGRAC map folders" done={9} total={49} note="9 of 49 folders downloaded" tone="warn" />
            <Progress label="Khata numbers" done={KHATA.villagesDone} total={KHATA.villages} note={`${KHATA.villagesDone} of ${count(KHATA.villages)} villages · stopped`} tone="bad" />
          </div>
          <a className="dlink" href={SCRAPE_DASHBOARD_URL} target="_blank" rel="noreferrer noopener">
            <span>
              <strong>Scraping dashboard</strong>
              <span className="muted">The data team’s own view of every crawl · dashboard-red-one-92.vercel.app</span>
            </span>
            <ExternalLink size={16} aria-hidden />
          </a>
          <Src />
        </section>
        <section className="panel" aria-labelledby="d-run-h">
          <h2 id="d-run-h" className="panel-title">
            Not finished
          </h2>
          <p className="muted panel-sub">What is left and what it takes to finish</p>
          <ul className="dlist">
            {UNFINISHED.map((u) => (
              <li key={u.item}>
                <StatusIcon level={/running/i.test(u.state) ? 'ok' : /stopped/i.test(u.state) ? 'bad' : 'warn'} />
                <span>
                  <strong>
                    {u.item} <span className="dlist-state">· {u.state}</span>
                  </strong>
                  <span className="muted">{u.next}</span>
                </span>
              </li>
            ))}
          </ul>
          <Src />
        </section>
      </div>

      <div className="mk-grid two">
        <div className="stack">
          <section className="panel" aria-labelledby="d-bhu-h">
            <h2 id="d-bhu-h" className="panel-title">
              Bhu Bharati land records index
            </h2>
            <p className="muted panel-sub">Every survey number in the state, district by district</p>
            <ol className="ddrill" aria-label="Districts to survey numbers">
              {BHU.map((b, i) => (
                <li key={b.label}>
                  {i > 0 && <ChevronRight size={16} className="ddrill-arrow" aria-hidden />}
                  <span className="ddrill-n">{b.n >= 1e6 ? millions(b.n) : count(b.n)}</span>
                  <span className="ddrill-l">{b.label}</span>
                </li>
              ))}
            </ol>
            <p className="tnote">
              Plus <strong>605</strong> registrar offices. <strong>169</strong> villages returned no survey numbers. Ownership and registered documents are not collected.
            </p>
            <h3 className="sub-h">Khata numbers</h3>
            <Progress label={`${count(KHATA.rows)} rows so far`} done={KHATA.villagesDone} total={KHATA.villages} note={`About ${KHATA.daysLeft} days for the whole state at 5 requests a second`} tone="bad" />
            <Src />
          </section>
          <section className="panel" aria-labelledby="d-tg-h">
            <h2 id="d-tg-h" className="panel-title">
              TGRAC map service
            </h2>
            <p className="muted panel-sub">7,966,654 rows downloaded from 193 layers · by folder</p>
            <div className="fup-tiles dcat">
              {TGRAC_CATALOGUE.map((c) => (
                <div key={c.label} className="fup-tile is-plain">
                  <span className="fup-n">{c.value}</span>
                  <span className="fup-l">{c.label} in the catalogue</span>
                </div>
              ))}
            </div>
            <h3 className="sub-h">Rows downloaded, by folder</h3>
            <ul className="rbars dfolders">
              {TGRAC_FOLDERS.map((f) => (
                <li key={f.label} title={`${f.holds} · ${f.layers} layers`}>
                  <span className="rb-l">
                    {f.label}
                    <span className="muted dfold-holds">{f.holds}</span>
                  </span>
                  <span className="rb-t" aria-hidden>
                    <span style={{ width: `${Math.max(0.8, (f.count / TGRAC_FOLDERS[0].count) * 100)}%` }} />
                  </span>
                  <span className="rb-v" title={count(f.count)}>{short(f.count)}</span>
                </li>
              ))}
            </ul>
            <p className="muted fine">124 layers have personal-looking columns (21 named for Aadhaar); those columns were left out.</p>
            <Src />
          </section>
        </div>
        <div className="stack">
          <section className="panel is-spread" aria-labelledby="d-wkt-h">
            <h2 id="d-wkt-h" className="panel-title">
              Parcel outlines for GIS
            </h2>
            <p className="muted panel-sub">Survey parcels as map shapes, ready for the GIS work</p>
            <div className="dbig">
              <span className="dbig-n">{pctText(parcelPct)}</span>
              <span className="muted">
                {count(INV.parcelsSaved)} of {count(INV.parcelsExpected)} statewide parcels on the map
              </span>
            </div>
            <span className="dprog-t is-big" aria-hidden>
              <span className="is-ok" style={{ width: `${parcelPct}%` }} />
            </span>
            <div className="fup-tiles dtiles">
              <div className="fup-tile is-plain">
                <span className="fup-n">33</span>
                <span className="fup-l">Districts, 10,852 villages</span>
              </div>
              <div className="fup-tile is-plain">
                <span className="fup-n">96.6%</span>
                <span className="fup-l">Have a survey number</span>
              </div>
              <div className="fup-tile is-plain">
                <span className="fup-n">WGS 84</span>
                <span className="fup-l">Longitude / latitude</span>
              </div>
            </div>
            <p className="tnote">
              Plus GHMC: <strong>{count(INV.ghmcTownSurvey)}</strong> town survey parcels inside the city and <strong>{count(INV.ghmcOrr)}</strong> ORR cadastral parcels out to the Outer Ring Road, kept as their own layers.
            </p>
            <p className="muted fine">Columns: shape, state, district, mandal, village, survey number. Details on the GIS page.</p>
            <Src />
          </section>
          <section className="panel is-fill" aria-labelledby="d-hmda-h">
            <h2 id="d-hmda-h" className="panel-title">
              HMDA permissions
            </h2>
            <p className="muted panel-sub">7,833 rows in 10 planning reports · by type</p>
            <div className="dwide">
              <RankBars items={HMDA} />
            </div>
            <div className="fup-tiles dtiles">
              <div className="fup-tile is-plain">
                <span className="fup-n">1,150</span>
                <span className="fup-l">Proceedings and plans saved</span>
              </div>
              <div className="fup-tile is-warn">
                <span className="fup-n">
                  <StatusIcon level="warn" />
                  84
                </span>
                <span className="fup-l">Missing on HMDA’s server</span>
              </div>
              <div className="fup-tile is-plain">
                <span className="fup-n">1,993</span>
                <span className="fup-l">Website files saved</span>
              </div>
            </div>
            <Src />
          </section>
        </div>
      </div>

      <section className="panel dsites-panel" aria-labelledby="d-sites-h">
        <h2 id="d-sites-h" className="panel-title">
          Government websites read
        </h2>
        <p className="muted panel-sub">485 pages, 168 tables and 3,638 documents saved</p>
        <table className="table dsites">
          <thead>
            <tr>
              <th scope="col">Site</th>
              <th scope="col" className="t-num">
                Pages
              </th>
              <th scope="col" className="t-num">
                Tables
              </th>
              <th scope="col" className="t-num">
                Table rows
              </th>
              <th scope="col" className="t-num">
                Documents saved
              </th>
              <th scope="col" className="t-num">
                Not downloaded
              </th>
            </tr>
          </thead>
          <tbody>
            {SITES.map((s) => (
              <tr key={s.site}>
                <th scope="row">{s.site}</th>
                <td className="t-num" data-label="Pages">{count(s.pages)}</td>
                <td className="t-num" data-label="Tables">{s.tables || <Nil />}</td>
                <td className="t-num" data-label="Table rows">{s.rows ? count(s.rows) : <Nil />}</td>
                <td className="t-num" data-label="Documents saved">
                  {s.saved ? count(s.saved) : <Nil />}
                  {s.size && <span className="muted"> · {s.size}</span>}
                </td>
                <td className="t-num" data-label="Not downloaded">{s.missed || <Nil />}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Src />
      </section>

      <section className="panel dcav-panel" aria-labelledby="d-cav-h">
        <h2 id="d-cav-h" className="panel-title">
          Reading these numbers
        </h2>
        <ul className="dcav">
          {CAVEATS.map((c) => (
            <li key={c.title}>
              <Info size={16} aria-hidden />
              <span>
                <strong>{c.title}.</strong> {c.text}
              </span>
            </li>
          ))}
        </ul>
        <Src />
      </section>

      <p className="muted fine gis-foot">
        This page shows the data inventory measured on {shortDate(DATA_AS_OF)} at 14:09. Connect the scraping run log and it will update by itself.
      </p>
    </>
  )
}
