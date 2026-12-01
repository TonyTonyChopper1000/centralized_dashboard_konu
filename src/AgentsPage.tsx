import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowRight, ExternalLink, MapPin, Search, TriangleAlert, X } from 'lucide-react'
import { ChartSource, href } from './shared'
import { count, shortDate } from './meta'
import { RankBars } from './bizcharts'
import { ZPipeline } from './zohocharts'
import { AGENTS_AS_OF, AGENTS_SHEET_URL, AGENTS_SOURCE, AREAS, FORM, LEADS, ONBOARDED, RAW_ROWS, type Group, type LeadStatus } from './agents'
import { BY_AREA, BY_GROUP, GROUP_LABEL, KIND_KEYS, STATUS_LABEL, STATUS_TONE, SUM, areaName } from './agentview'

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)
const Src = ({ detail }: { detail?: string }) => <ChartSource from={AGENTS_SOURCE} detail={detail ?? `read ${shortDate(AGENTS_AS_OF)}`} />
const GROUPS: Group[] = ['agent', 'developer', 'project', 'workspace', 'untyped', 'other']
const STATUSES: LeadStatus[] = ['new', 'tier1', 'callback', 'onboarded', 'declined']
const PAGE = 40

/* ---------- kind of business, one bar ---------- */

function Kinds() {
  const items = KIND_KEYS.map((k) => ({ ...k, n: k.groups.reduce((t, g) => t + (BY_GROUP.get(g) ?? 0), 0) })).filter((i) => i.n)
  return (
    <div className="ztemp">
      <div className="ztemp-bar tsplit" role="img" aria-label={items.map((i) => `${i.label} ${i.n}`).join(', ')}>
        {items.map((i) => (
          <span key={i.label} style={{ flexGrow: i.n, background: i.color }} title={`${i.label}: ${i.n}`} />
        ))}
      </div>
      <ul className="ztemp-keys">
        {items.map((i) => (
          <li key={i.label}>
            <i style={{ background: i.color }} />
            <span>{i.label}</span>
            <strong>{count(i.n)}</strong>
            <span className="muted">{pct(i.n, SUM.leads)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- every lead, searchable ---------- */

function LeadTable() {
  const [q, setQ] = useState('')
  const [area, setArea] = useState('all')
  const [group, setGroup] = useState<'all' | Group>('agent')
  const [status, setStatus] = useState<'all' | LeadStatus>('all')
  const [shown, setShown] = useState(PAGE)
  const query = useDeferredValue(q.trim().toLowerCase())

  const rows = useMemo(
    () =>
      LEADS.filter(
        (l) =>
          (area === 'all' || l.area === area) &&
          (group === 'all' || l.group === group) &&
          (status === 'all' || l.status === status) &&
          (!query || l.name.toLowerCase().includes(query) || l.type.toLowerCase().includes(query)),
      ).sort((a, b) => STATUSES.indexOf(b.status) - STATUSES.indexOf(a.status) || a.name.localeCompare(b.name)),
    [area, group, status, query],
  )
  const areas = useMemo(() => [...AREAS].sort((a, b) => a.name.localeCompare(b.name)), [])
  const reset = (f: () => void) => {
    f()
    setShown(PAGE)
  }

  return (
    <>
      <div className="ag-filters">
        <label className="fsearch ag-search">
          <Search size={18} aria-hidden />
          <input type="search" value={q} onChange={(e) => reset(() => setQ(e.target.value))} placeholder="Search by name or type" aria-label="Search leads" />
          {q && (
            <button className="fsearch-clear" onClick={() => reset(() => setQ(''))} aria-label="Clear search">
              <X size={16} aria-hidden />
            </button>
          )}
        </label>
        <label className="ag-select">
          <span className="muted">Kind</span>
          <select value={group} onChange={(e) => reset(() => setGroup(e.target.value as 'all' | Group))}>
            <option value="all">All kinds</option>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {GROUP_LABEL[g]} ({BY_GROUP.get(g) ?? 0})
              </option>
            ))}
          </select>
        </label>
        <label className="ag-select">
          <span className="muted">Area</span>
          <select value={area} onChange={(e) => reset(() => setArea(e.target.value))}>
            <option value="all">All areas</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({BY_AREA.get(a.id) ?? 0})
              </option>
            ))}
          </select>
        </label>
        <label className="ag-select">
          <span className="muted">Status</span>
          <select value={status} onChange={(e) => reset(() => setStatus(e.target.value as 'all' | LeadStatus))}>
            <option value="all">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted fine ag-count" aria-live="polite">
        {count(rows.length)} {rows.length === 1 ? 'lead' : 'leads'}
        {area !== 'all' && (
          <>
            {' · '}
            <a className="ag-maplink" href={href.agentMap(area)}>
              See {areaName(area)} on the map
            </a>
          </>
        )}
      </p>
      <div className="table-scroll">
        <table className="table ag-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Area</th>
              <th scope="col">Phone</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((l, i) => (
              <tr key={`${l.name}-${i}`}>
                <th scope="row" className="ag-name">
                  {l.name}
                </th>
                <td className="muted">{l.type || GROUP_LABEL[l.group]}</td>
                <td>
                  {areaName(l.area)}
                  {l.located === 'search' && <span className="ag-approx" title="Placed only by the area the tab searched for"> approx.</span>}
                </td>
                <td>{l.phone ? 'On file' : <span className="muted">None</span>}</td>
                <td>
                  <span className={`ag-status ${STATUS_TONE[l.status]}`}>{STATUS_LABEL[l.status]}</span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="muted ag-empty">
                  No leads match. Clear the search or pick “All” in a filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button className="btn-quiet ag-more" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - shown)} more of {count(rows.length - shown)}
        </button>
      )}
    </>
  )
}

/* ---------- page ---------- */

export default function AgentsPage() {
  const formsInHyd = FORM.inHyderabad
  const items = [
    { k: 'leads', label: 'Leads in the sheet', value: count(SUM.leads), note: `${count(RAW_ROWS - SUM.leads)} repeats removed from ${count(RAW_ROWS)} rows`, tone: 'muted' },
    { k: 'agents', label: 'Agents and brokers', value: count(SUM.agents), note: `${pct(SUM.agents, SUM.leads)}% of leads; the rest are builders, projects, offices`, tone: 'muted' },
    { k: 'phone', label: 'Phone on file', value: `${pct(SUM.withPhone, SUM.leads)}%`, note: `${count(SUM.leads - SUM.withPhone)} leads have no number`, tone: 'is-warn' },
    { k: 'worked', label: 'Leads with a status', value: count(SUM.leads - SUM.noStatus), note: `${count(SUM.noStatus)} not yet marked`, tone: 'is-bad' },
    { k: 'onb', label: 'Agents onboarded', value: count(SUM.onboarded), note: `Of ${SUM.called} called · ${SUM.callback} to call back`, tone: 'is-ok' },
    { k: 'form', label: 'Intake forms back', value: count(FORM.replies), note: `${formsInHyd} from Hyderabad, vs ${SUM.onboarded} onboarded`, tone: 'is-bad' },
  ]
  const topAreas = [...BY_AREA.entries()]
    .filter(([id]) => id !== 'unknown')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id, n]) => ({ label: areaName(id), count: n }))
  const alerts = [
    { id: 'status', level: 'bad', text: `${count(SUM.noStatus)} of ${count(SUM.leads)} leads have no status: no call result, date or next step.` },
    { id: 'form', level: 'bad', text: `${FORM.replies} intake forms back (${formsInHyd} from Hyderabad) for ${SUM.onboarded} onboarded agents.` },
    { id: 'cb', level: 'warn', text: `${SUM.callback} agents said they would call back; 1 declined.` },
    { id: 'approx', level: 'warn', text: `${count(SUM.approx)} leads have no area of their own; the map places them by the area searched.` },
    { id: 'kind', level: 'warn', text: `${count(SUM.leads - SUM.agents - (BY_GROUP.get('developer') ?? 0))} leads are buildings, offices or other, not agents.` },
  ]

  return (
    <>
      <div className="team-head ag-head">
        <span className="team-disc is-warn">
          <MapPin size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="team-head-text">
          <h1 className="page-title">Agents and developers</h1>
          <p className="team-status is-warn">
            <span className="dot is-warn" aria-hidden /> Watch · {SUM.onboarded} onboarded from {count(SUM.leads)} leads in Hyderabad
          </p>
        </div>
        <div className="src-info">
          <span className="source-line">
            <span className="sample-tag">Snapshot · {shortDate(AGENTS_AS_OF)}</span>
          </span>
          <span className="source-line ag-links">
            <a className="btn-quiet" href={href.agentMap()}>
              Open the map <ArrowRight size={14} aria-hidden />
            </a>
            <a className="btn-quiet" href={AGENTS_SHEET_URL} target="_blank" rel="noreferrer noopener">
              Open the sheet <ExternalLink size={14} aria-hidden />
            </a>
          </span>
        </div>
      </div>

      <section className="figures" aria-label="Agent numbers">
        {items.map((f) => (
          <div key={f.k} className="figure">
            <p className="kpi-label">{f.label}</p>
            <p className="kpi-value">{f.value}</p>
            <p className={`metric-note ${f.tone}`}>{f.note}</p>
          </div>
        ))}
      </section>

      <div className="mk-grid">
        <section className="panel" aria-labelledby="ag-funnel-h">
          <h2 id="ag-funnel-h" className="panel-title">
            From lead to partner
          </h2>
          <p className="muted panel-sub">Each step out of the one before it</p>
          <ZPipeline
            steps={[
              { k: 'leads', label: 'Leads found', n: SUM.leads, note: 'Google Maps search by area' },
              { k: 'agents', label: 'Agents and brokers', n: SUM.agents, note: 'Builders, buildings and offices out' },
              { k: 'phone', label: 'With a phone', n: SUM.agentsWithPhone, note: 'Agents that can be called' },
              { k: 'called', label: 'Called', n: SUM.called, note: 'On the onboarding list' },
              { k: 'onb', label: 'Onboarded', n: SUM.onboarded, note: 'Said yes on the call' },
              { k: 'form', label: 'Form filled', n: formsInHyd, note: 'Intake form, Hyderabad' },
            ]}
            changed={[]}
            label="From lead to partner"
          />
          <div className="nextstep">
            <TriangleAlert size={18} aria-hidden />
            <p>
              <strong>Only {SUM.called} of {count(SUM.agentsWithPhone)} callable agents have been called.</strong> Add a status, date and next step to every row, and send the intake form
              right after each yes.
            </p>
          </div>
          <Src />
        </section>
        <aside className="panel" aria-labelledby="ag-alerts-h">
          <h2 id="ag-alerts-h" className="panel-title">
            Needs attention
          </h2>
          <ul className="alerts">
            {alerts.map((a) => (
              <li key={a.id} className="alert is-static">
                <span className={`dot is-${a.level}`} aria-hidden />
                <span className="alert-text">
                  <span>{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <div className="mk-grid two">
        <section className="panel" aria-labelledby="ag-kind-h">
          <h2 id="ag-kind-h" className="panel-title">
            What kind of business
          </h2>
          <p className="muted panel-sub">From the Google Maps category on each lead</p>
          <Kinds />
          <p className="tnote">
            Google tags many brokers as “industrial real estate agency”; they are counted as agents here. Gated communities, apartment buildings, coworking spaces and hotels are not
            agents and should leave the call list.
          </p>
          <Src />
        </section>
        <section className="panel ag-area" aria-labelledby="ag-area-h">
          <div className="panel-head ag-panel-head">
            <div>
              <h2 id="ag-area-h" className="panel-title">
                Where they are
              </h2>
              <p className="muted panel-sub">Top 12 areas by number of leads</p>
            </div>
            <a className="btn-quiet" href={href.agentMap()}>
              Map <ArrowRight size={14} aria-hidden />
            </a>
          </div>
          <RankBars items={topAreas} />
          <Src detail="area from plus code, sub-area or address; else the area searched" />
        </section>
      </div>

      <section className="panel" aria-labelledby="ag-onb-h">
        <h2 id="ag-onb-h" className="panel-title">
          Agents on the onboarding list
        </h2>
        <p className="muted panel-sub">
          The “On Boarded (Agents)” tab · status read from the call notes · {SUM.onboarded} onboarded, {SUM.callback} to call back, {SUM.declined} declined
        </p>
        <div className="table-scroll">
          <table className="table ag-table">
            <thead>
              <tr>
                <th scope="col">Agent</th>
                <th scope="col">Covers</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {ONBOARDED.map((o) => (
                <tr key={o.name}>
                  <th scope="row" className="ag-name">
                    {o.name}
                  </th>
                  <td className="muted">{o.covers}</td>
                  <td>
                    <span className={`ag-status ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Src detail="phone numbers stay in the sheet" />
      </section>

      <section className="panel ag-all" aria-labelledby="ag-all-h">
        <h2 id="ag-all-h" className="panel-title">
          Every lead
        </h2>
        <p className="muted panel-sub">Shows agents and brokers first; change “Kind” to see builders and the rest. Phone numbers stay in the sheet.</p>
        <LeadTable />
        <Src />
      </section>

      <p className="muted fine gis-foot">
        This page shows the sheet as read on {shortDate(AGENTS_AS_OF)}. Repeats were removed by phone number, then by name. Statuses come from the Tier-1 and “On Boarded (Agents)”
        tabs.
      </p>
    </>
  )
}
