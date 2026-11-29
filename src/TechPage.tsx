import { ArrowLeft, Code2, ExternalLink, TriangleAlert } from 'lucide-react'
import { ChartSource, STATUS_WORD, href, useLiveTeams } from './shared'
import { TeamSwitcher } from './TeamPage'
import { count, rupees, shortDate } from './meta'
import { MiniBars, RankBars } from './bizcharts'
import { ZPipeline } from './zohocharts'
import { BHK, COSTS, FACING, FIELDS, FIXES, FURNISHING, PORTALS, SCRAPE as S, SPREAD, STATUS, TECH_AS_OF, TECH_DETAIL, TECH_SOURCE, TECH_SOURCE_URL } from './tech'

const pct = (n: number, d: number) => Math.round((n / d) * 100)
const trim = (n: number) => String(Number(n.toFixed(2)))
const lakhs = (n: number) => (n >= 1e7 ? `₹${trim(n / 1e7)} Cr` : `₹${trim(n / 1e5)} L`)
const Src = () => <ChartSource from={TECH_SOURCE} detail={TECH_DETAIL} />

/* ---------- one bar split into parts, with a key ---------- */

function SplitBar({ items }: { items: { label: string; count: number; color: string }[] }) {
  const total = items.reduce((n, i) => n + i.count, 0)
  return (
    <div className="ztemp">
      <div className="ztemp-bar tsplit" role="img" aria-label={items.map((i) => `${i.label} ${count(i.count)}`).join(', ')}>
        {items.map((i) => (
          <span key={i.label} style={{ flexGrow: i.count, background: i.color }} title={`${i.label}: ${count(i.count)}`} />
        ))}
      </div>
      <ul className="ztemp-keys">
        {items.map((i) => (
          <li key={i.label}>
            <i style={{ background: i.color }} />
            <span>{i.label}</span>
            <strong>{count(i.count)}</strong>
            <span className="muted">{pct(i.count, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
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
            <div className="tspread-track" role="img" aria-label={`${s.label}: middle half ${fmt(s.unit, s.low)} to ${fmt(s.unit, s.high)}, median ${fmt(s.unit, s.mid)}`}>
              <span className="tspread-band" style={{ left: at(s.low), width: `calc(${at(s.high)} - ${at(s.low)})` }} />
              <span className="tspread-mid" style={{ left: at(s.mid) }} />
            </div>
            <div className="tspread-ends muted">
              <span style={{ left: at(s.low) }}>{fmt(s.unit, s.low)}</span>
              <span style={{ left: at(s.high) }}>{fmt(s.unit, s.high)}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- how complete each field is ---------- */

function FieldFill() {
  const tone = (n: number) => (n >= 90 ? 'is-ok' : n >= 60 ? 'is-warn' : 'is-bad')
  return (
    <ul className="tfill">
      {FIELDS.map((f) => {
        const shown = f.real ?? f.fill
        return (
          <li key={f.label}>
            <span className="tfill-l">
              {f.label}
              {f.note && <span className="muted tfill-note">{f.note}</span>}
            </span>
            <span className="tfill-t" aria-hidden>
              {f.real !== undefined && <span className="tfill-ghost" style={{ width: `${f.fill}%` }} />}
              <span className={`tfill-bar ${tone(shown)}`} style={{ width: `${shown}%` }} />
            </span>
            <span className="tfill-v">
              {Math.round(shown)}%{f.real !== undefined && <span className="muted"> real</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export default function TechPage() {
  const { teams, alerts } = useLiveTeams()
  const team = teams.find((t) => t.id === 'tech')!
  const mine = alerts.filter((a) => a.team === 'tech')
  const perListing = S.linkRows / S.listings

  const items = [
    { k: 'rows', label: 'Rows scraped', value: count(S.rows), note: `${S.columns} columns · ${S.sizeMb} MB`, tone: 'muted' },
    { k: 'portals', label: 'Portals', value: '4', note: 'NoBroker leads with 48%', tone: 'muted' },
    { k: 'listings', label: 'Unique listings', value: count(S.listings), note: `From ${count(S.links)} links`, tone: 'is-warn' },
    { k: 'clean', label: 'Clean rows', value: `${pct(S.clean, S.rows)}%`, note: `${count(S.clean)} usable`, tone: 'is-warn' },
    { k: 'hyd', label: 'In Hyderabad, clean', value: count(S.hyderabad), note: `${pct(S.hyderabad, S.rows)}% of all rows`, tone: 'muted' },
    { k: 'price', label: 'Median price', value: '₹1.25 Cr', note: '₹7,514 per sq ft', tone: 'muted' },
  ]

  return (
    <>
      <div className="crumbs">
        <a className="back" href={href.home}>
          <ArrowLeft size={18} aria-hidden /> Home
        </a>
        <TeamSwitcher current="tech" />
      </div>

      <div className="team-head">
        <span className={`team-disc is-${team.status}`}>
          <Code2 size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">
            Tech <span className="muted page-group">(PeopleTech)</span>
          </h1>
          <p className={`team-status is-${team.status}`}>
            <span className={`dot is-${team.status}`} aria-hidden /> {STATUS_WORD[team.status]} · {team.headline}
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="sample-tag">Snapshot · {shortDate(TECH_AS_OF)}</span>
          </span>
          <span className="source-line">
            <a className="btn-quiet" href={TECH_SOURCE_URL} target="_blank" rel="noreferrer noopener">
              Open the scrape profile <ExternalLink size={14} aria-hidden />
            </a>
          </span>
        </div>
      </div>

      <section className="figures" aria-label="Property scrape numbers">
        {items.map((f) => (
          <div key={f.k} className="figure">
            <p className="kpi-label">{f.label}</p>
            <p className="kpi-value">{f.value}</p>
            <p className={`metric-note ${f.tone}`}>{f.note}</p>
          </div>
        ))}
      </section>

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
        <aside className="panel" aria-labelledby="t-alerts-h">
          <h2 id="t-alerts-h" className="panel-title">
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
            <p className="muted panel-sub">The dark band is the middle half of listings; the line is the median</p>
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
          <p className="muted panel-sub">Share of rows with a value · green 90%+, amber 60–90%, red under 60%</p>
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
                  <span className={`dot is-${f.level}`} aria-hidden /> {f.issue}
                </th>
                <td className="tfix-size">{f.size}</td>
                <td className="muted">{f.fix}</td>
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
