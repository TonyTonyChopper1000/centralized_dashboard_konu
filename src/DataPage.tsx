import { ArrowLeft, ChevronRight, Database, ExternalLink, Info } from 'lucide-react'
import { ChartSource, STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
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

/* ---------- the 20 links in the brief, one tile each ---------- */

export function Coverage({ compact = false }: { compact?: boolean }) {
  const tiles = [
    ...Array.from({ length: INV.collected }, () => 'is-done'),
    ...Array.from({ length: INV.captcha }, () => 'is-captcha'),
    ...Array.from({ length: INV.other }, () => 'is-other'),
  ]
  return (
    <div className={`dcov ${compact ? 'is-compact' : ''}`}>
      <div className="dcov-grid" role="img" aria-label={`${INV.collected} of ${INV.links} links collected, ${INV.captcha} blocked by CAPTCHA, ${INV.other} not collected for other reasons`}>
        {tiles.map((t, i) => (
          <span key={i} className={t} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>
      <ul className="dcov-keys">
        <li>
          <i className="is-done" /> <strong>{INV.collected}</strong> collected
        </li>
        <li>
          <i className="is-captcha" /> <strong>{INV.captcha}</strong> blocked by CAPTCHA
        </li>
        <li>
          <i className="is-other" /> <strong>{INV.other}</strong> other reasons
        </li>
      </ul>
    </div>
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
    { k: 'rows', label: 'Rows saved', value: `~${millions(INV.csvRows)}`, note: 'Structured rows as CSV', tone: 'muted' },
    { k: 'links', label: 'Sources collected', value: `${INV.collected} of ${INV.links}`, note: `${INV.captcha} blocked by CAPTCHA`, tone: 'is-warn' },
    { k: 'parcels', label: 'Parcel outlines', value: pctText(parcelPct), note: `${millions(INV.parcelsSaved)} of ${millions(INV.parcelsExpected)}`, tone: 'is-ok' },
    { k: 'docs', label: 'Documents', value: count(INV.documents), note: `${INV.documentsGb} GB of PDFs and images`, tone: 'muted' },
    { k: 'pages', label: 'Web pages read', value: count(INV.pages), note: `${INV.tables} tables pulled out`, tone: 'muted' },
    { k: 'disk', label: 'On disk', value: `${INV.diskGb} GB`, note: 'Crawled 26–29 Nov', tone: 'muted' },
  ]

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="data" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <Database size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">Data</h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden /> {STATUS_WORD[team.status]} · {team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="sample-tag">Snapshot · {shortDate(DATA_AS_OF)}, 14:09</span>
          </span>
          <span className="source-line">
            <a className="btn-quiet" href={DATA_SOURCE_URL} target="_blank" rel="noreferrer noopener">
              Open the data inventory <ExternalLink size={14} aria-hidden />
            </a>
            <a className="btn-quiet" href={SCRAPE_DASHBOARD_URL} target="_blank" rel="noreferrer noopener">
              Open the scraping dashboard <ExternalLink size={14} aria-hidden />
            </a>
          </span>
        </div>
      </div>

      <section className="figures" aria-label="Data collection numbers">
        {items.map((f) => (
          <div key={f.k} className="figure">
            <p className="kpi-label">{f.label}</p>
            <p className="kpi-value">{f.value}</p>
            <p className={`metric-note ${f.tone}`}>{f.note}</p>
          </div>
        ))}
      </section>

      <div className="mk-grid">
        <section className="panel" aria-labelledby="d-cov-h">
          <h2 id="d-cov-h" className="panel-title">
            How much of the brief is collected
          </h2>
          <p className="muted panel-sub">One tile for each of the {INV.links} source links in the brief</p>
          <Coverage />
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
        <aside className="panel" aria-labelledby="d-alerts-h">
          <h2 id="d-alerts-h" className="panel-title">
            Needs attention
          </h2>
          <ul className="alerts">
            {mine.map((a) => (
              <li key={a.id} className="alert is-static">
                <span className={`dot is-${a.level}`} aria-hidden />
                <span className="alert-text">
                  <span>{a.text}</span>
                  <span className="muted">{a.ago}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <section className="panel dsrc-panel" aria-labelledby="d-src-h">
        <h2 id="d-src-h" className="panel-title">
          Sources at a glance
        </h2>
        <p className="muted panel-sub">Biggest first · what each source gave and where it stands</p>
        <ul className="dsrc">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <span className="dsrc-name">
                <strong>{s.name}</strong>
                <span className="muted">{s.kind}</span>
              </span>
              <span className="dsrc-metric">{s.metric}</span>
              <span className={`dstate is-${s.state}`}>
                {STATE_WORD[s.state]}
                {s.note !== 'Complete' && <span> · {s.note}</span>}
              </span>
            </li>
          ))}
        </ul>
        <Src />
      </section>

      <div className="mk-grid two">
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
        <section className="panel" aria-labelledby="d-wkt-h">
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
      </div>

      <div className="mk-grid two">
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
        <section className="panel" aria-labelledby="d-hmda-h">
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
              <span className="fup-n">84</span>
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
                <td className="t-num" data-label="Tables">{s.tables || '—'}</td>
                <td className="t-num" data-label="Table rows">{s.rows ? count(s.rows) : '—'}</td>
                <td className="t-num" data-label="Documents saved">
                  {s.saved ? count(s.saved) : '—'}
                  {s.size && <span className="muted"> · {s.size}</span>}
                </td>
                <td className={`t-num ${s.missed ? 'is-warn' : 'muted'}`} data-label="Not downloaded">{s.missed || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Src />
      </section>

      <div className="mk-grid two">
        <section className="panel" aria-labelledby="d-no-h">
          <h2 id="d-no-h" className="panel-title">
            Not collected
          </h2>
          <p className="muted panel-sub">Sources in the brief with nothing saved, and why</p>
          <ul className="dlist">
            {NOT_COLLECTED.map((n) => (
              <li key={n.source}>
                <span className={`dot is-${n.captcha ? 'bad' : 'soon'}`} aria-hidden />
                <span>
                  <strong>{n.source}</strong>
                  <span className="muted">{n.reason}</span>
                </span>
              </li>
            ))}
          </ul>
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
                <span className={`dot is-${/running/i.test(u.state) ? 'ok' : /stopped/i.test(u.state) ? 'bad' : 'warn'}`} aria-hidden />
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
