import { Code2, ExternalLink, TriangleAlert } from 'lucide-react'
import { ChartSource, useLiveTeams } from './shared'
import { AlertList, KpiCard, KpiGrid, PageHeader, SnapshotPill, StatusIcon } from './ui'
import { Breakdown } from './breakdown'
import { compactRupees, count, rupees, shortDate } from './meta'
import { MiniBars, RankBars } from './bizcharts'
import { ZPipeline } from './zohocharts'
import { BHK, COSTS, FACING, FIELDS, FIXES, FURNISHING, PORTALS, SCRAPE as S, SPREAD, STATUS, TECH_AS_OF, TECH_DETAIL, TECH_SOURCE, TECH_SOURCE_URL } from './tech'

const pct = (n: number, d: number) => Math.round((n / d) * 100)
const lakhs = compactRupees // one money style on every page
const Src = () => <ChartSource from={TECH_SOURCE} detail={TECH_DETAIL} />

/* ---------- one bar split into parts, with a key ---------- */

function SplitBar({ items }: { items: { label: string; count: number; color?: string }[] }) {
  return <Breakdown items={items} />
}

/* ---------- middle half and median on a scale ---------- */

function Spread() {
  const fmt = (unit: string, n: number) => (unit === 'sqft' ? `${count(n)} sq ft` : n >= 1e5 ? lakhs(n) : rupees(n))
  return (
    <ul className="tspread">
      {SPREAD.map((s) => {
        const at = (n: number) => `${((n - s.min) / (s.max - s.min)) * 100}%`
        return (
          <li key={s.k}>
            <div className="tspread-head">
              <span className="tspread-l">{s.label}</span>
              <strong>{fmt(s.unit, s.mid)}</strong>
              <span className="muted">median</span>
            </div>
            <div className="tspread-track" role="img" aria-label={`${s.label}: middle half ${fmt(s.unit, s.low)} to ${fmt(s.unit, s.high)}, median ${fmt(s.unit, s.mid)}, scale ${fmt(s.unit, s.min)} to ${fmt(s.unit, s.max)}`}>
              <span className="tspread-band" style={{ left: at(s.low), width: `calc(${at(s.high)} - ${at(s.low)})` }} />
              <span className="tspread-mid" style={{ left: at(s.mid) }} />
            </div>
            <div className="tspread-axis meta" aria-hidden>
              <span className="tspread-end">{fmt(s.unit, s.min)}</span>
              <span className="tspread-tick" style={{ left: at(s.low) }}>
                {fmt(s.unit, s.low)}
              </span>
              <span className="tspread-tick" style={{ left: at(s.high) }}>
                {fmt(s.unit, s.high)}
              </span>
              <span className="tspread-end is-max">{fmt(s.unit, s.max)}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- how complete each field is ---------- */

// grouped by readiness: the weak fields first as bars, the rest as compact chips
const BANDS = [
  { id: 'low', title: 'Needs work', sub: 'under 60% filled', test: (n: number) => n < 60 },
  { id: 'mid', title: 'Usable', sub: '60–90% filled', test: (n: number) => n >= 60 && n < 90 },
  { id: 'ok', title: 'Ready', sub: '90% or more filled', test: (n: number) => n >= 90 },
] as const

function FieldFill() {
  const shownOf = (f: (typeof FIELDS)[number]) => f.real ?? f.fill
  return (
    <div className="tbands">
      {BANDS.map((band) => {
        const rows = FIELDS.filter((f) => band.test(shownOf(f))).sort((x, y) => shownOf(x) - shownOf(y))
        if (!rows.length) return null
        return (
          <section key={band.id} className={`tband tband-${band.id}`} aria-labelledby={`tband-${band.id}`}>
            <h3 id={`tband-${band.id}`} className="tband-h">
              {band.id === 'low' && <StatusIcon level="warn" size={14} />}
              {band.title} <span className="tband-n">{rows.length}</span>
              <span className="muted tband-sub">{band.sub}</span>
            </h3>
            {band.id === 'low' ? (
              <ul className="tfill">
                {rows.map((f) => {
                  const shown = shownOf(f)
                  return (
                    <li key={f.label}>
                      <span className="tfill-l">
                        {f.label}
                        {f.note && <span className="muted tfill-note">{f.note}</span>}
                      </span>
                      <span className="tfill-t" aria-hidden>
                        {f.real !== undefined && <span className="tfill-ghost" style={{ width: `${f.fill}%` }} />}
                        <span className="tfill-bar is-low" style={{ width: `${shown}%` }} />
                      </span>
                      <span className="tfill-v">
                        {Math.round(shown)}%{f.real !== undefined && <span className="muted"> real</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <ul className="tchips">
                {rows.map((f) => {
                  const shown = shownOf(f)
                  return (
                    <li key={f.label} className="tchip">
                      <span className="tchip-top">
                        <span>{f.label}</span>
                        <strong>
                          {Math.round(shown)}%{f.real !== undefined && <span className="muted"> real</span>}
                        </strong>
                      </span>
                      {f.note && <span className="tchip-note">{f.note}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

export default function TechPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'tech')!
  const mine = alerts.filter((a) => a.team === 'tech')
  const perListing = S.linkRows / S.listings

  const items = [
    { k: 'rows', label: 'Rows scraped', value: count(S.rows), note: `${S.columns} columns · ${S.sizeMb} MB` },
    { k: 'portals', label: 'Portals', value: '4', note: 'NoBroker leads with 48%' },
    { k: 'listings', label: 'Unique listings', value: count(S.listings), note: `From ${count(S.links)} links` },
    { k: 'clean', label: 'Clean rows', value: `${pct(S.clean, S.rows)}%`, note: `${count(S.clean)} usable` },
    { k: 'hyd', label: 'In Hyderabad, clean', value: count(S.hyderabad), note: `${pct(S.hyderabad, S.rows)}% of all rows` },
    { k: 'price', label: 'Median price', value: '₹1.25 Cr', note: '₹7,514 per sq ft' },
  ]

  return (
    <>
      <PageHeader
        icon={Code2}
        title="Tech"
        group="PeopleTech"
        status={team.status}
        reason={team.headline}
        fresh={<SnapshotPill date={shortDate(TECH_AS_OF)} />}
        actions={
          <a className="btn" href={TECH_SOURCE_URL} target="_blank" rel="noreferrer noopener">
            Open the scrape profile <ExternalLink size={14} aria-hidden />
          </a>
        }
      />

      <KpiGrid label="Property scrape numbers">
        {items.map((f) => (
          <KpiCard key={f.k} label={f.label} value={f.value} note={f.note} />
        ))}
      </KpiGrid>

      <div className="mk-grid">
        <section className="panel" aria-labelledby="t-funnel-h">
          <h2 id="t-funnel-h" className="panel-title">
            From raw scrape to usable rows
          </h2>
          <p className="muted panel-sub">Property listings from NoBroker, MagicBricks, SquareYards and 99acres, mostly in Hyderabad</p>
          <ZPipeline
            steps={[
              { k: 'rows', label: 'Rows scraped', n: S.rows, note: S.mainPeriod },
              { k: 'clean', label: 'Clean rows', n: S.clean, note: 'Duplicates and outliers out' },
              { k: 'hyd', label: 'In Hyderabad', n: S.hyderabad, note: 'Inside the city, by map point' },
            ]}
            changed={[]}
            label="From raw scrape to usable rows"
          />
          <h3 className="sub-h">One listing, many rows</h3>
          <div className="tdup" role="img" aria-label={`${count(S.linkRows)} rows with a link are ${count(S.listings)} listings`}>
            <div>
              <span className="tdup-bar is-rows" style={{ width: '100%' }} />
              <span className="tdup-l">
                <strong>{count(S.linkRows)}</strong> rows with a link
              </span>
            </div>
            <div>
              <span className="tdup-bar is-listings" style={{ width: `${(S.listings / S.linkRows) * 100}%` }} />
              <span className="tdup-l">
                <strong>{count(S.listings)}</strong> real listings
              </span>
            </div>
          </div>
          <div className="nextstep">
            <TriangleAlert size={18} aria-hidden />
            <p>
              <strong>Each listing is scraped {perListing.toFixed(1)} times on average.</strong> Keeping one row per listing per month is the first clean-up; until then, counts of
              “listings” are inflated.
            </p>
          </div>
          <Src />
        </section>
        <aside className="panel">
          <AlertList alerts={mine} headingId="t-alerts-h" />
        </aside>
      </div>

      <div className="mk-grid two">
        <div className="stack">
          <section className="panel" aria-labelledby="t-src-h">
            <h2 id="t-src-h" className="panel-title">
              Where the rows come from
            </h2>
            <p className="muted panel-sub">Portal read from each row’s link · {count(S.rows)} rows</p>
            <SplitBar items={PORTALS} />
            <h3 className="sub-h">When they were listed</h3>
            <p className="tnote">
              <strong>{count(S.mainPeriodRows)}</strong> rows fall in {S.mainPeriod}. <strong>{S.peakMonth.label}</strong> alone holds {count(S.peakMonth.rows)}, the biggest
              month. About {count(S.rentRows)} rows are rentals mixed in with sales.
            </p>
            <Src />
          </section>
          <section className="panel" aria-labelledby="t-price-h">
            <h2 id="t-price-h" className="panel-title">
              Price, rate and size
            </h2>
            <p className="muted panel-sub">The band is the middle half of listings, the line is the median, and the axis marks the scale</p>
            <Spread />
            <h3 className="sub-h">Building costs carried on each row</h3>
            <div className="fup-tiles tcosts">
              {COSTS.map((c) => (
                <div key={c.label} className="fup-tile is-plain">
                  <span className="fup-n">{c.value}</span>
                  <span className="fup-l">
                    {c.label} · {c.unit}
                  </span>
                  <span className="ztile-note">Range {c.range}</span>
                </div>
              ))}
            </div>
            <p className="muted fine">One monthly price repeated on every row, not a price per listing.</p>
            <Src />
          </section>
        </div>
        <section className="panel" aria-labelledby="t-fill-h">
          <h2 id="t-fill-h" className="panel-title">
            How complete each field is
          </h2>
          <p className="muted panel-sub">Share of rows with a value · fields under 60% are flagged · the pale bar is the raw fill before placeholders are removed</p>
          <FieldFill />
          <Src />
        </section>
      </div>

        <section className="panel tmix-panel" aria-labelledby="t-mix-h">
          <h2 id="t-mix-h" className="panel-title">
            What is on the market
          </h2>
          <p className="muted panel-sub">Homes by size, stage and finish, as listed</p>
          <div className="tmix">
            <div>
              <h3 className="sub-h">Bedrooms</h3>
              <MiniBars items={BHK.map((b) => ({ label: b.label, value: b.count }))} />
            </div>
            <div>
              <h3 className="sub-h">Construction stage</h3>
              <SplitBar items={STATUS} />
            </div>
            <div>
              <h3 className="sub-h">Furnishing</h3>
              <RankBars items={FURNISHING} />
            </div>
            <div>
              <h3 className="sub-h">Facing</h3>
              <RankBars items={FACING} />
            </div>
          </div>
          <Src />
        </section>

      <section className="panel tfix-panel" aria-labelledby="t-fix-h">
        <h2 id="t-fix-h" className="panel-title">
          Clean-up before this feeds the dashboard
        </h2>
        <p className="muted panel-sub">The scrape profile’s own list, biggest first. After the first fixes, {count(S.clean)} of {count(S.rows)} rows remain.</p>
        <table className="table tfix">
          <thead>
            <tr>
              <th scope="col">Issue</th>
              <th scope="col">How much</th>
              <th scope="col">Fix</th>
            </tr>
          </thead>
          <tbody>
            {FIXES.map((f) => (
              <tr key={f.issue}>
                <th scope="row">
                  <span className="tfix-issue">
                    <StatusIcon level={f.level as 'bad' | 'warn'} />
                    <span>
                      {f.issue}
                      <span className="sr-only"> ({f.level === 'bad' ? 'Act now' : 'Watch'})</span>
                    </span>
                  </span>
                </th>
                <td className="tfix-size" data-label="How much">
                  {f.size}
                </td>
                <td className="muted" data-label="Fix">
                  {f.fix}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Src />
      </section>

      <p className="muted fine gis-foot">
        This page shows the scrape profile of {shortDate(TECH_AS_OF)}. Connect the cleaned scrape output and it will update by itself.
      </p>
    </>
  )
}
