import { useState } from 'react'
import { ChartSource } from './shared'
import { Check, Map as MapIcon, Search, TriangleAlert } from 'lucide-react'
import { useLiveTeams } from './shared'
import { AlertList, InShort, KpiCard, KpiGrid, PageHeader, SnapshotPill, StatusIcon } from './ui'
import { useChartHover } from './hover'
import { Ticks } from './viz'
import { shortDate } from './meta'
import { DISTRICTS, DONE, GIS_AS_OF, GIS_DETAIL, GIS_SOURCE, GIS_TOTALS as T, MISSING, NAWABPET, ORR_DISTRICTS, SETS, TS_MANDALS } from './gis'

const fmt = new Intl.NumberFormat('en-IN')
const pct = (n: number, d: number) => (d ? (n / d) * 100 : 0)
const p1 = (n: number) => `${n.toFixed(1)}%`
// rounded down, so 99.995% never reads as 100%
const p2 = (n: number) => `${(Math.floor(n * 100) / 100).toFixed(2)}%`
const mil = (n: number) => `${(n / 1e6).toFixed(2)} M`

// with a number · mapped, no number · left out (these three add up to every row in the source)
// category colours, not status: teal for a number, hatched for "no number recorded", slate for left out
const PART = {
  num: { label: 'Mapped with a number', color: 'var(--cat-3)' },
  noNum: { label: 'Mapped, no number', color: 'var(--hatch)' },
  out: { label: 'Left out', color: 'var(--cat-5)' },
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

const TOP = 10

/* every district as a dot: further right is bigger, higher up has more parcels with no number */
function DistrictMap({ on, pick, avg, shown }: { on: string | null; pick: (name: string | null) => void; avg: number; shown: string[] }) {
  const xTop = Math.ceil(Math.max(...DISTRICTS.map((d) => d.parcels)) / 50000) * 50000
  const yTop = Math.ceil((Math.max(...DISTRICTS.map((d) => d.noNumber / d.parcels)) * 100) / 2) * 2
  const at = (d: (typeof DISTRICTS)[number]) => ({ left: `${(d.parcels / xTop) * 100}%`, bottom: `${((d.noNumber / d.parcels) * 100 * 100) / yTop}%` })
  const big = DISTRICTS.reduce((a, b) => (b.parcels > a.parcels ? b : a)).name
  const gap = DISTRICTS.reduce((a, b) => (b.noNumber / b.parcels > a.noNumber / a.parcels ? b : a)).name
  // every dot can be read here, not only the ten in the list
  const [own, setOwn] = useState<string | null>(null)
  const at1 = own ?? on
  const named = at1 ? [at1] : [big, gap]
  return (
    <figure className="sc">
      <figcaption className="sc-y">Share with no survey number</figcaption>
      <div className="sc-body">
        <div className="sc-ticks" aria-hidden>
          <span>{yTop}%</span>
          <span>{yTop / 2}%</span>
          <span>0%</span>
        </div>
        <div className="sc-plot" role="img" aria-label={`${DISTRICTS.length} districts by size and share with no survey number. ${big} is the biggest; ${gap} has the largest share with no number. The list beside this chart has every value.`} onPointerLeave={() => {
            setOwn(null)
            pick(null)
          }}>
          <span className="sc-avg" style={{ bottom: `${(avg * 100 * 100) / yTop}%` }} />
          {DISTRICTS.map((d) => (
            <span key={d.name} className={`sc-dot ${at1 === d.name ? 'is-on' : ''} ${named.includes(d.name) ? 'is-named' : ''} ${d.noNumber / d.parcels >= 0.045 ? 'is-high' : ''} ${at1 && at1 !== d.name ? 'is-dim' : ''}`} style={at(d)} onPointerEnter={() => {
                setOwn(d.name)
                pick(shown.includes(d.name) ? d.name : null)
              }}>
              {named.includes(d.name) && <span className={`sc-name ${d.parcels / xTop > 0.7 ? 'is-end' : ''}`}>{d.name}{at1 === d.name && `: ${fmt.format(d.parcels)}, ${p1((d.noNumber / d.parcels) * 100)} blank`}</span>}
            </span>
          ))}
        </div>
        <div className="sc-x" aria-hidden>
          <span>0</span>
          <span>{fmt.format(xTop / 2)}</span>
          <span>{fmt.format(xTop)}</span>
        </div>
      </div>
      <p className="viz-key">Further right: more parcels. Orange: 4.5% or more with no number. Dashed line: state average {p1(avg * 100)}.</p>
    </figure>
  )
}

function DistrictBars() {
  const [sort, setSort] = useState<Sort>('parcels')
  const share = (d: (typeof DISTRICTS)[number]) => d.noNumber / d.parcels
  const [all, setAll] = useState(false)
  const sorted = [...DISTRICTS].sort((a, b) => (sort === 'parcels' ? b.parcels - a.parcels : share(b) - share(a)))
  const rows = all ? sorted : sorted.slice(0, TOP) // the ten biggest, or the ten with most gaps; the rest one click away
  const { hover: at, setHover: setAt, keys } = useChartHover(rows.length)
  const hover = at === null ? null : rows[at]?.name
  const setHover = (name: string | null) => setAt(name === null ? null : rows.findIndex((r) => r.name === name))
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
      <div className="dsplit">
      <DistrictMap on={hover} pick={setHover} avg={avg} shown={rows.map((r) => r.name)} />
      <ul className="vbars" {...keys} aria-label="Districts. Use the arrow keys to read each district.">
        {rows.map((d) => {
          const parts = [
            { k: 'num', n: d.parcels - d.noNumber, label: 'With a number', color: PART.num.color },
            { k: 'noNum', n: d.noNumber, label: 'No number', color: PART.noNum.color },
          ]
          const s = share(d)
          return (
            <li key={d.name} className={`vrow ${hover === d.name ? 'is-on' : ''}`} onMouseEnter={() => setHover(d.name)} onMouseLeave={() => setHover(null)}>
              <span className="vname" title={d.name}>
                {d.name}
              </span>
              <span
                className="vbar"
                style={{ width: `${(d.parcels / peak) * 100}%` }}
                role="img"
                aria-label={`${d.name}: ${fmt.format(d.parcels)} parcels in ${d.villages} villages, ${fmt.format(d.noNumber)} without a survey number`}
              >
                {parts.map((p) => (p.n ? <span key={p.k} style={{ flexGrow: p.n, background: p.color }} /> : null))}
              </span>
              <span className="vnum">{fmt.format(d.parcels)}</span>
              <span className={`vpct ${s >= 0.045 ? 'is-low' : ''}`}>
                {s >= 0.045 && <StatusIcon level="warn" size={13} />}
                {p1(s * 100)}
              </span>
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
      </div>
      {sorted.length > TOP && (
        <button className="btn vb-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? `Show the top ${TOP}` : `Show all ${sorted.length} districts`}
        </button>
      )}
      <p className="muted fine vb-head">
        Bar length = parcels mapped · last column = share with no survey number (state average {p1(avg * 100)}) · district names as the source gives them
      </p>
    </>
  )
}

/* ---------- simple ranked bars ---------- */

function CountBars({ rows: all, color, top, noun }: { rows: { name: string; parcels: number; noNumber: number }[]; color: string; top?: number; noun?: string }) {
  const [open, setOpen] = useState(false)
  const peak = Math.max(...all.map((r) => r.parcels))
  const rows = top && !open ? all.slice(0, top) : all
  return (
    <>
      <ul className="rbars gbars">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="rb-l">{r.name}</span>
            <Ticks share={r.parcels / peak} color={color} />
            <span className="rb-v">
              {fmt.format(r.parcels)}
              <span className="muted gbars-gap"> · {p1(pct(r.noNumber, r.parcels))} blank</span>
            </span>
          </li>
        ))}
      </ul>
      {top && all.length > top && (
        <button className="btn vb-more" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? `Show the top ${top}` : `Show all ${all.length} ${noun ?? 'rows'}`}
        </button>
      )}
    </>
  )
}

export default function GisPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'gis')!
  const mine = alerts.filter((a) => a.team === 'gis')
  const [tg, ts, orr] = SETS
  const items = [
    { k: 'mapped', label: 'Parcels mapped', value: mil(T.mapped), note: `${p2(pct(T.mapped, T.source))} of the source` },
    { k: 'tg', label: 'Statewide parcels', value: fmt.format(tg.mapped), note: `${T.districts} districts` },
    { k: 'villages', label: 'Villages mapped', value: fmt.format(T.villages), note: `Bhu Bharati lists ${fmt.format(T.bhuVillages)}`, tone: 'warn' as const },
    { k: 'num', label: 'Survey number present', value: p1(pct(T.withNumber, T.mapped)), note: `${fmt.format(T.noNumber)} blank` },
    { k: 'ts', label: 'GHMC town survey', value: fmt.format(ts.mapped), note: '15 mandals' },
    { k: 'orr', label: 'ORR cadastral', value: fmt.format(orr.mapped), note: '279 villages' },
  ]
  const bigDistrict = DISTRICTS.reduce((a, b) => (b.parcels > a.parcels ? b : a))
  const gapDistricts = DISTRICTS.filter((d) => d.noNumber / d.parcels >= 0.045).length
  const tsRows = TS_MANDALS.map((m) => ({ name: m.name, parcels: m.parcels, noNumber: m.noNumber })).sort((a, b) => b.parcels - a.parcels)
  const tsTop = tsRows[0]
  const orrTop = ORR_DISTRICTS.reduce((a, b) => (b.parcels > a.parcels ? b : a))
  const nb = NAWABPET

  return (
    <>
      <PageHeader icon={MapIcon} title="GIS" status={team.status} reason={team.headline} fresh={<SnapshotPill date={shortDate(GIS_AS_OF)} />} />

      <KpiGrid label="GIS numbers">
        {items.map((f) => (
          <KpiCard key={f.k} label={f.label} value={f.value} note={f.note} tone={f.tone} />
        ))}
      </KpiGrid>

      <div className="mk-grid">
        <section className="panel is-spread" aria-labelledby="sets-h">
          <div className="panel-hd">
            <h2 id="sets-h" className="panel-title">
              What is mapped, by data set
            </h2>
            <p className="muted panel-sub">Every row in each source file: mapped with a number, mapped without one, or left out</p>
          </div>
          <InShort>
            <strong>{mil(T.mapped)} parcels</strong> are on the map from {SETS.length} data sets, <strong>{p2(pct(T.mapped, T.source))}</strong> of the source rows.{' '}
            {p1(pct(T.withNumber, T.mapped))} have a survey number.
          </InShort>
          <DataSets />
          <div className="nextstep">
            <Search size={18} aria-hidden />
            <p>
              <strong>Check next: {T.bhuVillages - T.villages} villages.</strong> The map has {fmt.format(T.villages)} villages; the Bhu Bharati lists have{' '}
              {fmt.format(T.bhuVillages)}. Matching the two by name shows which are missing and which are spelled differently.
            </p>
          </div>
          <Src />
        </section>
        <div className="stack">
          <aside className="panel">
            <AlertList alerts={mine} headingId="g-alerts-h" />
          </aside>
          <section className="panel is-spread" aria-labelledby="nb-h">
            <div className="panel-hd">
              <h2 id="nb-h" className="panel-title">
                Nawabpet, then and now
              </h2>
              <p className="muted panel-sub">The one mandal the earlier check covered (Vikarabad district)</p>
            </div>
            <div className="fup-tiles dtiles nb-tiles">
              <div className="fup-tile is-plain">
                <span className="fup-n">{fmt.format(nb.before.parcels)}</span>
                <span className="fup-l">
                  Parcels before · {nb.before.villages} villages, {p1(pct(nb.before.complete, nb.before.parcels))} full outlines
                </span>
              </div>
              <div className="fup-tile is-plain">
                <span className="fup-n">{fmt.format(nb.now.parcels)}</span>
                <span className="fup-l">Parcels now · {nb.now.villages} villages, every outline complete</span>
              </div>
            </div>
            <ChartSource from="GIS check of 29 Nov, and Konu GIS map data" />
          </section>
        </div>
      </div>

      <section className="panel gis-main" aria-labelledby="dist-h">
        <h2 id="dist-h" className="panel-title">
          District by district
        </h2>
        <p className="muted panel-sub">Statewide parcels in each district, split by whether they have a survey number · point at a district for its numbers</p>
        <InShort>
          <strong>{bigDistrict.name}</strong> has the most parcels ({fmt.format(bigDistrict.parcels)}). <strong>{gapDistricts}</strong> of {DISTRICTS.length} districts have 4.5% or
          more without a survey number; the state average is {p1((T.noNumber / T.mapped) * 100)}.
        </InShort>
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
          <InShort>
            <strong>{tsTop.name}</strong> has the most town survey parcels ({fmt.format(tsTop.parcels)}); Tirumalagiri is not covered yet.
          </InShort>
          <CountBars rows={tsRows} color="var(--cat-1)" top={5} noun="mandals" />
          <p className="muted fine">Tirumalagiri is not covered: the layer stops at about latitude 17.456.</p>
          <Src />
        </section>
        <section className="panel is-spread" aria-labelledby="orr-h">
          <div className="panel-hd">
            <h2 id="orr-h" className="panel-title">
              ORR cadastral by district
            </h2>
            <p className="muted panel-sub">
              {fmt.format(orr.mapped)} parcels in 279 villages · about {fmt.format(T.overlap)} are also in the statewide set
            </p>
          </div>
          <InShort>
            <strong>{orrTop.name}</strong> holds most of the ORR parcels ({fmt.format(orrTop.parcels)} of {fmt.format(orr.mapped)}).
          </InShort>
          <CountBars rows={ORR_DISTRICTS} color="var(--cat-6)" />
          <p className="muted fine">District names as published (before 2016): Patancheruvu under Medak, Malkajgiri under Rangareddy.</p>
          <Src />
        </section>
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
        Outlines come from the TGRAC Bhunaksha parcel map: reference mapping, not a legal survey. This page shows the counts of {shortDate(GIS_AS_OF)}; it changes when the map data
        is rebuilt.
      </p>
    </>
  )
}
