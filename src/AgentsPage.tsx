import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowRight, ExternalLink, MapPin, Search, TriangleAlert, X } from 'lucide-react'
import type { Alert } from './data'
import { AlertList, Details, InShort, KpiCard, KpiGrid, PageHeader, Scroller, SnapshotPill, StatusIcon, UnverifiedNote } from './ui'
import { Breakdown } from './breakdown'
import { ChartSource, href } from './shared'
import { count, shortDate } from './meta'
import { RankBars } from './bizcharts'
import { ZPipeline } from './zohocharts'
import { AGENTS_AS_OF, AGENTS_VERIFIED, AGENTS_SHEET_URL, AGENTS_SOURCE, AREAS, FORM, LEADS, ONBOARDED, RAW_ROWS, type Group, type LeadStatus } from './agents'
import { BY_AREA, BY_GROUP, GROUP_LABEL, KIND_KEYS, STATUS_LABEL, STATUS_TONE, SUM, areaName } from './agentview'

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)
const Src = ({ detail }: { detail?: string }) => <ChartSource from={AGENTS_SOURCE} detail={detail ?? `read ${shortDate(AGENTS_AS_OF)}`} />
const GROUPS: Group[] = ['agent', 'developer', 'project', 'workspace', 'untyped', 'other']
const STATUSES: LeadStatus[] = ['new', 'tier1', 'callback', 'onboarded', 'declined']
const PAGE = 40

/* ---------- kind of business, one bar ---------- */

// the called agents as a board: where each one stands after the call
const BOARD: { status: LeadStatus; tone: 'ok' | 'warn' | 'bad' }[] = [
  { status: 'onboarded', tone: 'ok' },
  { status: 'callback', tone: 'warn' },
  { status: 'declined', tone: 'bad' },
]

function Kinds() {
  const items = KIND_KEYS.map((k) => ({ label: k.label, color: k.color, count: k.groups.reduce((t, g) => t + (BY_GROUP.get(g) ?? 0), 0) })).filter((i) => i.count)
  return <Breakdown items={items} label="Kind of business" />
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
      <Scroller label="Every lead" max="560px" className="table-wrap">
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
                <td className="muted" data-label="Type">
                  {l.type || GROUP_LABEL[l.group]}
                </td>
                <td data-label="Area">
                  {areaName(l.area)}
                  {l.located === 'search' && (
                    <span className="ag-approx" title="Placed only by the area the tab searched for">
                      {' '}
                      approx.
                    </span>
                  )}
                </td>
                <td data-label="Phone">{l.phone ? 'On file' : <span className="muted">None</span>}</td>
                <td data-label="Status">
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
      </Scroller>
      {rows.length > shown && (
        <button className="btn ag-more" onClick={() => setShown((n) => n + PAGE)}>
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
    { k: 'leads', label: 'Leads in the sheet', value: count(SUM.leads), note: `${count(RAW_ROWS - SUM.leads)} repeats removed from ${count(RAW_ROWS)} rows` },
    { k: 'agents', label: 'Agents and brokers', value: count(SUM.agents), note: `${pct(SUM.agents, SUM.leads)}% of leads; the rest are builders, projects, offices` },
    { k: 'phone', label: 'Phone on file', value: `${pct(SUM.withPhone, SUM.leads)}%`, note: `${count(SUM.leads - SUM.withPhone)} leads have no number`, tone: 'warn' as const },
    { k: 'worked', label: 'Leads with a status', value: count(SUM.leads - SUM.noStatus), note: `${count(SUM.noStatus)} not yet marked`, tone: 'bad' as const },
    { k: 'onb', label: 'Agents onboarded', value: count(SUM.onboarded), note: `Of ${SUM.called} called · ${SUM.callback} to call back` },
    { k: 'form', label: 'Intake forms back', value: count(FORM.replies), note: `${formsInHyd} from Hyderabad, vs ${SUM.onboarded} onboarded`, tone: 'bad' as const },
  ]
  const topAreas = [...BY_AREA.entries()]
    .filter(([id]) => id !== 'unknown')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id, n]) => ({ label: areaName(id), count: n }))
  const read = `read ${shortDate(AGENTS_AS_OF)}`
  const alerts: Alert[] = [
    { id: 'status', level: 'bad', text: `${count(SUM.noStatus)} of ${count(SUM.leads)} leads have no status: no call result, date or next step.` },
    { id: 'form', level: 'bad', text: `${FORM.replies} intake forms back (${formsInHyd} from Hyderabad) for ${SUM.onboarded} onboarded agents.` },
    { id: 'cb', level: 'warn', text: `${SUM.callback} agents said they would call back; 1 declined.` },
    { id: 'approx', level: 'warn', text: `${count(SUM.approx)} leads have no area of their own; the map places them by the area searched.` },
    { id: 'kind', level: 'warn', text: `${count(SUM.leads - SUM.agents - (BY_GROUP.get('developer') ?? 0))} leads are buildings, offices or other, not agents.` },
  ].map((a) => ({ ...a, level: a.level as Alert['level'], team: 'sales' as const, source: 'Agents sheet', ago: read }))

  return (
    <>
      <PageHeader
        icon={MapPin}
        title="Agents and developers"
        status="warn"
        reason={`${SUM.onboarded} onboarded from ${count(SUM.leads)} leads in Hyderabad`}
        fresh={<SnapshotPill date={shortDate(AGENTS_AS_OF)} />}
        actions={
          <a className="btn" href={AGENTS_SHEET_URL} target="_blank" rel="noreferrer noopener">
            Open the sheet <ExternalLink size={14} aria-hidden />
          </a>
        }
      />

      {!AGENTS_VERIFIED && <UnverifiedNote asOf={shortDate(AGENTS_AS_OF)} />}

      <KpiGrid label="Agent numbers">
        {items.map((f) => (
          <KpiCard key={f.k} label={f.label} value={f.value} note={f.note} tone={f.tone} />
        ))}
      </KpiGrid>

      <div className="mk-grid">
        <div className="stack">
          <section className="panel" aria-labelledby="ag-funnel-h">
            <h2 id="ag-funnel-h" className="panel-title">
              From lead to partner
            </h2>
            <p className="muted panel-sub">Each step out of the one before it</p>
            <InShort>
              Of <strong>{count(SUM.agentsWithPhone)}</strong> agents we can call, <strong>{SUM.called}</strong> have been called and <strong>{SUM.onboarded}</strong> said yes.{' '}
              {formsInHyd} {formsInHyd === 1 ? 'has' : 'have'} sent the intake form.
            </InShort>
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
                <strong>Next:</strong> add a status, date and next step to every row, and send the intake form right after each yes.
              </p>
            </div>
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
              <a className="btn" href={href.agentMap()}>
                See the map <ArrowRight size={14} aria-hidden />
              </a>
            </div>
            <RankBars items={topAreas} />
            <Src detail="area from plus code, sub-area or address; else the area searched" />
          </section>
        </div>
        <div className="stack">
          <aside className="panel">
            <AlertList alerts={alerts} headingId="ag-alerts-h" />
          </aside>
          <section className="panel is-spread" aria-labelledby="ag-kind-h">
            <div className="panel-hd">
              <h2 id="ag-kind-h" className="panel-title">
                What kind of business
              </h2>
              <p className="muted panel-sub">From the Google Maps category on each lead</p>
            </div>
            <Kinds />
            <p className="tnote">
              Google tags many brokers as “industrial real estate agency”; they are counted as agents here. Gated communities, apartment buildings, coworking spaces and hotels are
              not agents and should leave the call list.
            </p>
            <Src />
          </section>
        </div>
      </div>

      <section className="panel" aria-labelledby="ag-onb-h">
        <h2 id="ag-onb-h" className="panel-title">
          Agents on the onboarding list
        </h2>
        <p className="muted panel-sub">
          The “On Boarded (Agents)” tab · status read from the call notes
        </p>
        <InShort>
          <strong>{SUM.onboarded} said yes</strong>, {SUM.callback} will call back and {SUM.declined} declined.
        </InShort>
        <div className="ag-board">
          {BOARD.map((col) => {
            const rows = ONBOARDED.filter((o) => o.status === col.status)
            return (
              <section key={col.status} className={`ag-col is-${col.tone}`} aria-labelledby={`ag-col-${col.status}`}>
                <h3 id={`ag-col-${col.status}`} className="ag-col-h">
                  <StatusIcon level={col.tone} size={14} />
                  {STATUS_LABEL[col.status]} <span className="ag-col-n">{rows.length}</span>
                </h3>
                {rows.length ? (
                  <Scroller label={`${STATUS_LABEL[col.status]}: all ${rows.length}`} max="360px">
                    <ul className="ag-col-list">
                      {rows.map((o) => (
                        <li key={o.name}>
                          <span className="ag-col-name">{o.name}</span>
                          <span className="ag-col-covers">{o.covers}</span>
                        </li>
                      ))}
                    </ul>
                  </Scroller>
                ) : (
                  <p className="muted ag-col-empty">None yet</p>
                )}
              </section>
            )
          })}
        </div>
        <Src detail="phone numbers stay in the sheet" />
      </section>

      <section className="panel ag-all" aria-labelledby="ag-all-h">
        <h2 id="ag-all-h" className="panel-title">
          Every lead
        </h2>
        <p className="muted panel-sub">Shows agents and brokers first; change “Kind” to see builders and the rest. Phone numbers stay in the sheet.</p>
        <InShort>
          <strong>{count(SUM.leads)} leads</strong> in the sheet; <strong>{count(SUM.agents)}</strong> are agents or brokers. <strong>{count(SUM.noStatus)}</strong> have no status
          yet.
        </InShort>
        <Details label="Search and filter every lead" openLabel="Hide the lead list">
          <LeadTable />
        </Details>
        <Src />
      </section>

      <p className="muted fine gis-foot">
        This page shows the sheet as read on {shortDate(AGENTS_AS_OF)}. Repeats were removed by phone number, then by name. Statuses come from the Tier-1 and “On Boarded (Agents)”
        tabs.
      </p>
    </>
  )
}
