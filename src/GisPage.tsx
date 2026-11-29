import { useState } from 'react'
import { ChartSource } from './shared'
import { ArrowLeft, Check, ExternalLink, Map as MapIcon, TriangleAlert } from 'lucide-react'
import { STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import { shortDate } from './meta'
import { DISTRICT_NOTE, DONE, DUPLICATES, GAPS, GIS_AS_OF, GIS_SOURCE_URL, GIS_TOTALS as T, MISSING, VILLAGES } from './gis'

const fmt = new Intl.NumberFormat('en-IN')
const pct = (n: number, d: number) => (d ? (n / d) * 100 : 0)
const p1 = (n: number) => `${n.toFixed(1)}%`

// usable · boundary fine but no survey number · boundary cut off (these three add up to every parcel)
const PART = {
  usable: { label: 'Fully usable', color: '#1d7f52' },
  noSurvey: { label: 'Boundary OK, no survey no.', color: '#d9a441' },
  cut: { label: 'Boundary cut off', color: '#e3a08f' },
}

/* ---------- readiness ring ---------- */

function Readiness() {
  const r = 70
  const c = 2 * Math.PI * r
  const now = T.usable / T.parcels
  const after = T.withSurvey / T.parcels
  return (
    <div className="ready">
      <svg viewBox="0 0 180 180" className="ready-ring" role="img" aria-label={`${p1(now * 100)} of parcels usable today; about ${p1(after * 100)} after the boundary re-export`}>
        <circle cx="90" cy="90" r={r} className="rr-track" />
        <circle cx="90" cy="90" r={r} className="rr-after" strokeDasharray={`${after * c} ${c}`} />
        <circle cx="90" cy="90" r={r} className="rr-now" strokeDasharray={`${now * c} ${c}`} />
      </svg>
      <div className="ready-center">
        <span className="ready-pct">{Math.round(now * 100)}%</span>
        <span className="muted">usable today</span>
      </div>
      <div className="ready-keys">
        <p>
          <i className="k-now" /> <strong>{fmt.format(T.usable)}</strong> parcels usable now
        </p>
        <p>
          <i className="k-fix" /> <strong>{fmt.format(T.parcels - T.usable)}</strong> need a fix
        </p>
        <p>
          <i className="k-after" /> about <strong>{Math.round(after * 100)}%</strong> once boundaries are re-exported
        </p>
      </div>
    </div>
  )
}

/* ---------- the main chart: one stacked bar per village ---------- */

type Sort = 'parcels' | 'usable'

function VillageBars() {
  const [sort, setSort] = useState<Sort>('parcels')
  const [hover, setHover] = useState<string | null>(null)
  const rows = [...VILLAGES].sort((a, b) => (sort === 'parcels' ? b.parcels - a.parcels : b.usable / b.parcels - a.usable / a.parcels))
  const peak = Math.max(...VILLAGES.map((v) => v.parcels))
  return (
    <>
      <div className="vb-top">
        <div className="seg seg-sm" role="radiogroup" aria-label="Sort villages">
          <button role="radio" aria-checked={sort === 'parcels'} className="seg-btn" onClick={() => setSort('parcels')}>
            By size
          </button>
          <button role="radio" aria-checked={sort === 'usable'} className="seg-btn" onClick={() => setSort('usable')}>
            By readiness
          </button>
        </div>
        <p className="slegend vb-legend">
          {Object.values(PART).map((p) => (
            <span key={p.label}>
              <i style={{ background: p.color }} /> {p.label}
            </span>
          ))}
        </p>
      </div>
      <ul className="vbars">
        {rows.map((v) => {
          const parts = [
            { k: 'usable', n: v.usable, ...PART.usable },
            { k: 'noSurvey', n: v.complete - v.usable, ...PART.noSurvey },
            { k: 'cut', n: v.truncated, ...PART.cut },
          ]
          return (
            <li key={v.name} className={`vrow ${hover === v.name ? 'is-on' : ''}`} onMouseEnter={() => setHover(v.name)} onMouseLeave={() => setHover(null)}>
              <span className="vname">
                {v.name}
                {DISTRICT_NOTE[v.name] && <span className="muted vdist"> · {DISTRICT_NOTE[v.name]}</span>}
              </span>
              <span
                className="vbar"
                style={{ width: `${(v.parcels / peak) * 100}%` }}
                role="img"
                aria-label={`${v.name}: ${v.parcels} parcels, ${v.usable} usable, ${v.complete - v.usable} with boundary but no survey number, ${v.truncated} boundary cut off`}
              >
                {parts.map((p) => (p.n ? <span key={p.k} style={{ flexGrow: p.n, background: p.color }} /> : null))}
              </span>
              <span className="vnum">{fmt.format(v.parcels)}</span>
              <span className={`vpct ${v.usable / v.parcels >= 0.25 ? 'is-good' : v.usable / v.parcels < 0.05 ? 'is-low' : ''}`}>{p1(pct(v.usable, v.parcels))}</span>
              {hover === v.name && (
                <span className="vtip" role="status">
                  <strong>{v.name}</strong>
                  {parts.map((p) => (
                    <span key={p.k}>
                      <i style={{ background: p.color }} /> {p.label} {fmt.format(p.n)}
                    </span>
                  ))}
                  <span>Blank survey no. {v.blankSurvey}</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="muted fine vb-head">Bar length = parcels · last column = share fully usable</p>
    </>
  )
}

/* ---------- ranked readiness ---------- */

function RankedUsable() {
  const avg = T.usable / T.parcels
  const rows = [...VILLAGES].sort((a, b) => b.usable / b.parcels - a.usable / a.parcels)
  const max = 0.35
  return (
    <div className="rank">
      <ul>
        {rows.map((v) => {
          const share = v.usable / v.parcels
          return (
            <li key={v.name}>
              <span className="rk-l">{v.name}</span>
              <span className="rk-t">
                <span className={`rk-fill ${share >= avg ? 'is-above' : ''}`} style={{ width: `${(share / max) * 100}%` }} />
                <span className="rk-avg" style={{ left: `${(avg / max) * 100}%` }} aria-hidden />
              </span>
              <span className="rk-v">{p1(share * 100)}</span>
            </li>
          )
        })}
      </ul>
      <p className="muted fine">
        <span className="rk-avg-key" aria-hidden /> Mandal average {p1(avg * 100)} · darker bars are above average
      </p>
    </div>
  )
}

export default function GisPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'gis')!
  const mine = alerts.filter((a) => a.team === 'gis')
  const items = [
    { k: 'parcels', label: 'Parcels digitised', value: fmt.format(T.parcels), note: 'Nawabpet Mandal', tone: 'muted' },
    { k: 'villages', label: 'Villages covered', value: String(T.villages), note: '1 mandal · 2 districts', tone: 'is-ok' },
    { k: 'complete', label: 'Complete boundary', value: p1(pct(T.complete, T.parcels)), note: `${fmt.format(T.complete)} parcels`, tone: 'is-bad' },
    { k: 'survey', label: 'Survey number present', value: p1(pct(T.withSurvey, T.parcels)), note: `${fmt.format(T.blankSurvey)} blank`, tone: 'is-ok' },
    { k: 'usable', label: 'Fully usable', value: p1(pct(T.usable, T.parcels)), note: `${fmt.format(T.usable)} of ${fmt.format(T.parcels)}`, tone: 'is-bad', valueTone: 'is-bad' },
    { k: 'issues', label: 'Numbering issues', value: String(T.duplicates + T.gaps), note: `${T.duplicates} duplicates · ~${T.gaps} gaps`, tone: 'is-warn' },
  ]

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="gis" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <MapIcon size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">GIS</h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden /> {STATUS_WORD[team.status]} · {team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="sample-tag">Snapshot · {shortDate(GIS_AS_OF)}</span>
          </span>
          <span className="source-line">
            <a className="btn-quiet" href={GIS_SOURCE_URL} target="_blank" rel="noreferrer noopener">
              Open the GIS check <ExternalLink size={14} aria-hidden />
            </a>
          </span>
        </div>
      </div>

      <section className="figures" aria-label="GIS numbers">
        {items.map((f) => (
          <div key={f.k} className="figure">
            <p className="kpi-label">{f.label}</p>
            <p className={`kpi-value ${f.valueTone ?? ''}`}>{f.value}</p>
            <p className={`metric-note ${f.tone}`}>{f.note}</p>
          </div>
        ))}
      </section>

      <div className="mk-grid">
        <section className="panel" aria-labelledby="ready-h">
          <h2 id="ready-h" className="panel-title">
            How much of the parcel data is ready
          </h2>
          <p className="muted panel-sub">Usable means a complete boundary and a survey number</p>
          <Readiness />
          <div className="nextstep">
            <TriangleAlert size={18} aria-hidden />
            <p>
              <strong>Biggest win: re-export the boundaries.</strong> 81% are cut off at 254 characters, which looks like an export limit. Fixing it alone lifts usable parcels
              from 14% to about 89%.
            </p>
          </div>
          <ChartSource from="GIS analysis doc" detail="Nawabpet parcel check, 29 Nov" />
        </section>
        <aside className="panel" aria-labelledby="g-alerts-h">
          <h2 id="g-alerts-h" className="panel-title">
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

      <section className="panel gis-main" aria-labelledby="vill-h">
        <h2 id="vill-h" className="panel-title">
          Village by village
        </h2>
        <p className="muted panel-sub">Every parcel in each village, split by what is ready · point at a village for its numbers</p>
        <VillageBars />
        <ChartSource from="GIS analysis doc" detail="Nawabpet parcel check, 29 Nov" />
      </section>

      <div className="mk-grid two">
        <section className="panel" aria-labelledby="rank-h">
          <h2 id="rank-h" className="panel-title">
            Readiness ranking
          </h2>
          <p className="muted panel-sub">Share of each village’s parcels fully usable, best to worst</p>
          <RankedUsable />
          <ChartSource from="GIS analysis doc" detail="Nawabpet parcel check, 29 Nov" />
        </section>
        <div className="stack">
          <section className="panel" aria-labelledby="iss-h">
            <h2 id="iss-h" className="panel-title">
              Survey number issues
            </h2>
            <p className="muted panel-sub">Gaps assume each village numbers 1 to its highest number without breaks: an indicator, not a fact</p>
            <div className="issues">
              <div>
                <h3 className="sub-h">Duplicated · {T.duplicates}</h3>
                <ul className="rbars">
                  {DUPLICATES.map((x) => (
                    <li key={x.village}>
                      <span className="rb-l">{x.village}</span>
                      <span className="rb-t" aria-hidden>
                        <span style={{ width: `${(x.count / 25) * 100}%`, background: '#c03a14' }} />
                      </span>
                      <span className="rb-v">{x.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="sub-h">Likely skipped · ~{T.gaps}</h3>
                <ul className="rbars">
                  {GAPS.map((x) => (
                    <li key={x.village}>
                      <span className="rb-l">{x.village}</span>
                      <span className="rb-t" aria-hidden>
                        <span style={{ width: `${(x.count / 38) * 100}%`, background: '#d9a441' }} />
                      </span>
                      <span className="rb-v">{x.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <ChartSource from="GIS analysis doc" detail="Nawabpet parcel check, 29 Nov" />
          </section>
          <section className="panel" aria-labelledby="dm-h">
            <h2 id="dm-h" className="panel-title">
              Done and missing
            </h2>
            <div className="donemiss">
              <ul>
                {DONE.map((t) => (
                  <li key={t}>
                    <Check size={16} strokeWidth={2.5} className="is-ok" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
              <ul>
                {MISSING.map((t) => (
                  <li key={t}>
                    <TriangleAlert size={16} strokeWidth={2} className="is-warn" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <ChartSource from="GIS analysis doc" detail="Nawabpet parcel check, 29 Nov" />
          </section>
        </div>
      </div>

      <p className="muted fine gis-foot">
        A map coloured by readiness comes after the boundaries are fixed; drawn from cut-off shapes it would mislead. This page shows the GIS check of {shortDate(GIS_AS_OF)}; connect
        the parcel file and it will update by itself.
      </p>
    </>
  )
}
