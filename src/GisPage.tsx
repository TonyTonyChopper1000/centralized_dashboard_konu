import { useState } from 'react'
import { ChartSource } from './shared'
import { ArrowLeft, Check, Map as MapIcon, Search, TriangleAlert } from 'lucide-react'
import { STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import { shortDate } from './meta'
import { DISTRICTS, DONE, GIS_AS_OF, GIS_DETAIL, GIS_SOURCE, GIS_TOTALS as T, MISSING, NAWABPET, ORR_DISTRICTS, SETS, TS_MANDALS } from './gis'

const fmt = new Intl.NumberFormat('en-IN')
const pct = (n: number, d: number) => (d ? (n / d) * 100 : 0)
const p1 = (n: number) => `${n.toFixed(1)}%`
// rounded down, so 99.995% never reads as 100%
const p2 = (n: number) => `${(Math.floor(n * 100) / 100).toFixed(2)}%`
const mil = (n: number) => `${(n / 1e6).toFixed(2)} M`

// with a number · mapped, no number · left out (these three add up to every row in the source)
const PART = {
  num: { label: 'Mapped with a number', color: '#1d7f52' },
  noNum: { label: 'Mapped, no number', color: '#d9a441' },
  out: { label: 'Left out', color: '#c03a14' },
}

function Src() {
  return <ChartSource from={GIS_SOURCE} detail={GIS_DETAIL} />
}

/* ---------- the three data sets ---------- */

function DataSets() {
  return (
    <>
      <p className="slegend gset-legend">
        {Object.values(PART).map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} /> {p.label}
          </span>
        ))}
      </p>
      <ul className="gsets">
        {SETS.map((s) => {
          const parts = [
            { k: 'num', n: s.mapped - s.noNumber, ...PART.num },
            { k: 'noNum', n: s.noNumber, ...PART.noNum },
            { k: 'out', n: s.leftOut, ...PART.out },
          ]
          return (
            <li key={s.id} className="gset">
              <div className="gset-head">
                <span className="gset-name">{s.name}</span>
                <span className="muted gset-covers">{s.covers}</span>
                <span className="gset-n">{fmt.format(s.mapped)}</span>
              </div>
              <span
                className="vbar gset-bar"
                role="img"
                aria-label={`${s.name}: ${fmt.format(s.source)} parcels in the source, ${fmt.format(s.mapped - s.noNumber)} mapped with a number, ${fmt.format(s.noNumber)} mapped without a number, ${fmt.format(s.leftOut)} left out`}
              >
                {parts.map((p) => (p.n ? <span key={p.k} style={{ flexGrow: p.n, background: p.color }} /> : null))}
              </span>
              <p className="muted fine gset-foot">
                {p2(pct(s.mapped, s.source))} of {fmt.format(s.source)} in the source · {p1(pct(s.mapped - s.noNumber, s.mapped))} have a number · {s.areas}
              </p>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/* ---------- the main chart: one stacked bar per district ---------- */

type Sort = 'parcels' | 'gaps'

function DistrictBars() {
  const [sort, setSort] = useState<Sort>('parcels')
  const [hover, setHover] = useState<string | null>(null)
  const share = (d: (typeof DISTRICTS)[number]) => d.noNumber / d.parcels
  const rows = [...DISTRICTS].sort((a, b) => (sort === 'parcels' ? b.parcels - a.parcels : share(b) - share(a)))
  const peak = Math.max(...DISTRICTS.map((d) => d.parcels))
  const avg = T.noNumber / T.mapped
  return (
    <>
      <div className="vb-top">
        <div className="seg seg-sm" role="radiogroup" aria-label="Sort districts">
          <button role="radio" aria-checked={sort === 'parcels'} className="seg-btn" onClick={() => setSort('parcels')}>
            By size
          </button>
          <button role="radio" aria-checked={sort === 'gaps'} className="seg-btn" onClick={() => setSort('gaps')}>
            Most without a number
          </button>
        </div>
        <p className="slegend vb-legend">
          <span>
            <i style={{ background: PART.num.color }} /> With a survey number
          </span>
          <span>
            <i style={{ background: PART.noNum.color }} /> No number
          </span>
        </p>
      </div>
      <ul className="vbars">
        {rows.map((d) => {
          const parts = [
            { k: 'num', n: d.parcels - d.noNumber, label: 'With a number', color: PART.num.color },
            { k: 'noNum', n: d.noNumber, label: 'No number', color: PART.noNum.color },
          ]
          const s = share(d)
          return (
            <li key={d.name} className={`vrow ${hover === d.name ? 'is-on' : ''}`} onMouseEnter={() => setHover(d.name)} onMouseLeave={() => setHover(null)}>
              <span className="vname">{d.name}</span>
              <span
                className="vbar"
                style={{ width: `${(d.parcels / peak) * 100}%` }}
                role="img"
                aria-label={`${d.name}: ${fmt.format(d.parcels)} parcels in ${d.villages} villages, ${fmt.format(d.noNumber)} without a survey number`}
              >
                {parts.map((p) => (p.n ? <span key={p.k} style={{ flexGrow: p.n, background: p.color }} /> : null))}
              </span>
              <span className="vnum">{fmt.format(d.parcels)}</span>
              <span className={`vpct ${s >= 0.045 ? 'is-low' : s <= 0.025 ? 'is-good' : ''}`}>{p1(s * 100)}</span>
              {hover === d.name && (
                <span className="vtip" role="status">
                  <strong>{d.name}</strong>
                  <span>
                    {d.mandals} mandals · {d.villages} villages
                  </span>
                  {parts.map((p) => (
                    <span key={p.k}>
                      <i style={{ background: p.color }} /> {p.label} {fmt.format(p.n)}
                    </span>
                  ))}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="muted fine vb-head">
        Bar length = parcels mapped · last column = share with no survey number (state average {p1(avg * 100)}) · district names as the source gives them
      </p>
    </>
  )
}

/* ---------- simple ranked bars ---------- */

function CountBars({ rows, color }: { rows: { name: string; parcels: number; noNumber: number }[]; color: string }) {
  const peak = Math.max(...rows.map((r) => r.parcels))
  return (
    <ul className="rbars gbars">
      {rows.map((r) => (
        <li key={r.name}>
          <span className="rb-l">{r.name}</span>
          <span className="rb-t" aria-hidden>
            <span style={{ width: `${(r.parcels / peak) * 100}%`, background: color }} />
          </span>
          <span className="rb-v">
            {fmt.format(r.parcels)}
            <span className="muted gbars-gap"> · {p1(pct(r.noNumber, r.parcels))} blank</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function GisPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'gis')!
  const mine = alerts.filter((a) => a.team === 'gis')
  const [tg, ts, orr] = SETS
  const items = [
    { k: 'mapped', label: 'Parcels mapped', value: mil(T.mapped), note: `${p2(pct(T.mapped, T.source))} of the source`, tone: 'is-ok' },
    { k: 'tg', label: 'Statewide parcels', value: fmt.format(tg.mapped), note: `${T.districts} districts`, tone: 'muted' },
    { k: 'villages', label: 'Villages mapped', value: fmt.format(T.villages), note: `Bhu Bharati lists ${fmt.format(T.bhuVillages)}`, tone: 'is-warn' },
    { k: 'num', label: 'Survey number present', value: p1(pct(T.withNumber, T.mapped)), note: `${fmt.format(T.noNumber)} blank`, tone: 'is-ok' },
    { k: 'ts', label: 'GHMC town survey', value: fmt.format(ts.mapped), note: '15 mandals', tone: 'muted' },
    { k: 'orr', label: 'ORR cadastral', value: fmt.format(orr.mapped), note: '279 villages', tone: 'muted' },
  ]
  const tsRows = TS_MANDALS.map((m) => ({ name: m.name, parcels: m.parcels, noNumber: m.noNumber }))
  const nb = NAWABPET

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
        </div>
      </div>

      <section className="figures" aria-label="GIS numbers">
        {items.map((f) => (
          <div key={f.k} className="figure">
            <p className="kpi-label">{f.label}</p>
            <p className="kpi-value">{f.value}</p>
            <p className={`metric-note ${f.tone}`}>{f.note}</p>
          </div>
        ))}
      </section>

      <div className="mk-grid">
        <section className="panel" aria-labelledby="sets-h">
          <h2 id="sets-h" className="panel-title">
            What is mapped, by data set
          </h2>
          <p className="muted panel-sub">Every row in each source file: mapped with a number, mapped without one, or left out</p>
          <DataSets />
          <div className="nextstep">
            <Search size={18} aria-hidden />
            <p>
              <strong>Check next: {T.bhuVillages - T.villages} villages.</strong> The map has {fmt.format(T.villages)} villages; the Bhu Bharati lists have {fmt.format(T.bhuVillages)}. Matching
              the two by name shows which are missing and which are spelled differently.
            </p>
          </div>
          <Src />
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

      <section className="panel gis-main" aria-labelledby="dist-h">
        <h2 id="dist-h" className="panel-title">
          District by district
        </h2>
        <p className="muted panel-sub">Statewide parcels in each district, split by whether they have a survey number · point at a district for its numbers</p>
        <DistrictBars />
        <Src />
      </section>

      <div className="mk-grid two">
        <section className="panel" aria-labelledby="ts-h">
          <h2 id="ts-h" className="panel-title">
            GHMC town survey by mandal
          </h2>
          <p className="muted panel-sub">
            {fmt.format(ts.mapped)} parcels in {TS_MANDALS.length} mandals · numbered by TS number
          </p>
          <CountBars rows={tsRows} color="#4f5bd5" />
          <p className="muted fine">Tirumalagiri is not covered: the layer stops at about latitude 17.456.</p>
          <Src />
        </section>
        <div className="stack">
          <section className="panel" aria-labelledby="orr-h">
            <h2 id="orr-h" className="panel-title">
              ORR cadastral by district
            </h2>
            <p className="muted panel-sub">
              {fmt.format(orr.mapped)} parcels in 279 villages · about {fmt.format(T.overlap)} are also in the statewide set
            </p>
            <CountBars rows={ORR_DISTRICTS} color="#c98a1b" />
            <p className="muted fine">District names as published (before 2016): Patancheruvu under Medak, Malkajgiri under Rangareddy.</p>
            <Src />
          </section>
          <section className="panel" aria-labelledby="nb-h">
            <h2 id="nb-h" className="panel-title">
              Nawabpet, then and now
            </h2>
            <p className="muted panel-sub">The one mandal the earlier check covered (Vikarabad district)</p>
            <div className="fup-tiles dtiles nb-tiles">
              <div className="fup-tile is-plain">
                <span className="fup-n">{fmt.format(nb.before.parcels)}</span>
                <span className="fup-l">
                  Parcels before · {nb.before.villages} villages, {p1(pct(nb.before.complete, nb.before.parcels))} full outlines
                </span>
              </div>
              <div className="fup-tile is-ok">
                <span className="fup-n">{fmt.format(nb.now.parcels)}</span>
                <span className="fup-l">Parcels now · {nb.now.villages} villages, every outline complete</span>
              </div>
            </div>
            <ChartSource from="GIS check of 29 Nov, and Konu GIS map data" />
          </section>
        </div>
      </div>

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
        <Src />
      </section>

      <p className="muted fine gis-foot">
        Outlines come from the TGRAC Bhunaksha parcel map: reference mapping, not a legal survey. This page shows the counts of {shortDate(GIS_AS_OF)}; it changes when the map data is
        rebuilt.
      </p>
    </>
  )
}
