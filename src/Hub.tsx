/* Today's company map: Konu at the centre, every part of the company around it, grouped by
   section on its own coloured arc. Pointing at or focusing a part fills the panel beside the
   orbit; Enter or a click opens it. Phones get the same parts as grouped tiles.
   Display only: every value comes from the same stores and page summaries as before. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, BellRing, MapPinned, Users, type LucideIcon } from 'lucide-react'
import type { Alert, Status, TeamId } from './data'
import { count } from './meta'
import { ICONS, LOGO_SRC, STATUS_WORD, href, teamLabel, useLiveTeams } from './shared'
import { AlertList, StatusIcon, StatusPill } from './ui'

type SectionKey = 'business' | 'data' | 'agents'

const SECTION_NAME: Record<SectionKey, string> = { business: 'Business', data: 'Data', agents: 'Agents' }
const SECTION_NOTE: Record<SectionKey, string> = { business: 'Live', data: 'Snapshot', agents: 'Snapshot' }

type Fact = { label: string; value: string }
type Part = {
  key: string
  short?: string // the ring's label when the full name is long
  section: SectionKey
  name: string
  icon: LucideIcon
  to: string
  status?: Status
  line: string // one sentence: why it stands where it stands
  facts: Fact[]
  alerts?: number
  also?: { label: string; to: string; icon: LucideIcon } // a second way in, e.g. the agent map
}

// the agent numbers live in the lazily loaded agent bundle; read them only once Today asks
type AgentSum = { leads: number; agents: number; onboarded: number; called: number; placed: number; exact: number; status: Status }
function useAgentSum() {
  const [sum, setSum] = useState<AgentSum | null>(null)
  useEffect(() => {
    let on = true
    import('./agentview').then((m) => on && setSum({ ...m.SUM, status: m.AGENTS_STATUS }))
    return () => {
      on = false
    }
  }, [])
  return sum
}

function useParts(): Part[] {
  const { teams, alerts } = useLiveTeams()
  const agents = useAgentSum()
  const team = (id: TeamId, section: SectionKey): Part => {
    const t = teams.find((x) => x.id === id)!
    return {
      key: id,
      section,
      name: teamLabel(t),
      short: t.name,
      icon: ICONS[id],
      to: href.team(id),
      status: t.status,
      line: t.headline,
      facts: t.metrics.slice(0, 3).map((m) => ({ label: m.label, value: m.value })),
      alerts: alerts.filter((a) => a.team === id).length,
    }
  }
  return [
    team('sales', 'business'),
    team('marketing', 'business'),
    team('finance', 'business'),
    team('tech', 'data'),
    team('data', 'data'),
    team('gis', 'data'),
    {
      key: 'agents',
      section: 'agents',
      name: 'Agents',
      icon: Users,
      to: href.agents,
      status: agents?.status, // the same status as the Agents page header
      line: agents ? `${agents.onboarded} onboarded from ${count(agents.leads)} leads in Hyderabad` : 'Reading the agent sheet…',
      facts: agents
        ? [
            { label: 'Leads in the sheet', value: count(agents.leads) },
            { label: 'Agents onboarded', value: count(agents.onboarded) },
            { label: 'Leads placed on the map', value: count(agents.placed) },
          ]
        : [],
      also: { label: 'Open the agent map', to: href.agentMap(), icon: MapPinned },
    },
  ]
}

/* ---------- geometry: seven parts, 360/7° apart, Business across the top ---------- */

const R = 38 // node ring, % of the orbit box
const ANGLE: Record<string, number> = { sales: -141.4, marketing: -90, finance: -38.6, tech: 12.9, data: 64.3, gis: 115.7, agents: 167.1 }
const pos = (deg: number, r = R) => ({ x: 50 + r * Math.cos((deg * Math.PI) / 180), y: 50 + r * Math.sin((deg * Math.PI) / 180) })
// each section's arc reaches 23.7° past its outer parts, leaving a 4° gap to the next
const SECTOR: Record<SectionKey, [number, number]> = { business: [-165.1, -14.9], data: [-10.9, 139.4], agents: [143.4, 190.8] }

// an arc on the svg's 0–100 box, clockwise; `upright` runs it backwards across the bottom
// half so text set along it never reads upside down
function arc(a0: number, a1: number, r: number, upright = false) {
  const mid = (((a0 + a1) / 2) % 360 + 360) % 360
  const flip = upright && mid > 20 && mid < 160
  const rr = flip ? r + 1.9 : r // reversed text hangs inward from its path, so push it out
  const s = pos(flip ? a1 : a0, rr)
  const e = pos(flip ? a0 : a1, rr)
  return `M ${s.x} ${s.y} A ${rr} ${rr} 0 ${a1 - a0 > 180 ? 1 : 0} ${flip ? 0 : 1} ${e.x} ${e.y}`
}

function Peek({ part, siblings, top }: { part: Part; siblings: Part[]; top: Alert[] }) {
  const Icon = part.icon
  return (
    <div className={`hub-peek t-${part.section}`}>
      <div className="hub-peek-top">
        <span className="hub-peek-icon" aria-hidden>
          <Icon size={22} strokeWidth={1.75} />
        </span>
        <div className="hub-peek-title">
          <h3>{part.name}</h3>
          <p className="hub-peek-where">
            {SECTION_NAME[part.section]} · {SECTION_NOTE[part.section]}
          </p>
        </div>
      </div>
      <div className="hub-peek-state">
        {part.status && <StatusPill status={part.status} />}
        {part.alerts ? (
          <span className="hub-peek-alerts">
            <BellRing size={14} aria-hidden /> {part.alerts} open alert{part.alerts === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>
      <p className="hub-peek-line">{part.line}</p>
      {part.facts.length > 0 && (
        <dl className="hub-facts">
          {part.facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {top.length > 0 && (
        <div className="hub-top">
          <p className="hub-more-h">
            Top alerts{part.alerts && part.alerts > top.length ? ` · ${part.alerts} open` : ''}
          </p>
          <ul>
            {top.map((a) => (
              <li key={a.id}>
                <StatusIcon level={a.level} />
                <span>{a.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <a className="hub-go" href={part.to}>
        Open {part.name} <ArrowRight size={16} aria-hidden />
      </a>
      {part.also && (
        <a className="hub-also" href={part.also.to}>
          <part.also.icon size={16} strokeWidth={1.75} aria-hidden /> {part.also.label}
        </a>
      )}
      {siblings.length > 0 && (
        <nav className="hub-more" aria-label={`More in ${SECTION_NAME[part.section]}`}>
          <p className="hub-more-h">More in {SECTION_NAME[part.section]}</p>
          <ul>
            {siblings.map((x) => {
              const Icon = x.icon
              return (
                <li key={x.key}>
                  <a href={x.to}>
                    <Icon size={16} strokeWidth={1.75} aria-hidden className="hub-more-icon" />
                    <span>{x.name}</span>
                    {x.status && <StatusIcon level={x.status} />}
                    {x.status && <span className="sr-only">{STATUS_WORD[x.status]}</span>}
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </div>
  )
}

export default function Hub({ checked }: { checked?: string }) {
  const parts = useParts()
  const { alerts } = useLiveTeams()
  const urgent = parts.find((p) => p.status === 'bad') ?? parts[0]
  const [active, setActive] = useState<string | null>(null)
  const shown = parts.find((p) => p.key === active) ?? urgent
  const nodes = useRef<(HTMLAnchorElement | null)[]>([])
  const orbit = useRef<HTMLDivElement>(null)
  // the ring draws itself in once per visit to the site, not on every return to Today
  const [entering, setEntering] = useState(() => {
    try {
      return !sessionStorage.getItem('hub-seen')
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!entering) return
    try {
      sessionStorage.setItem('hub-seen', '1')
    } catch {
      /* private mode: the entrance simply plays again */
    }
    const t = setTimeout(() => setEntering(false), 1400)
    return () => clearTimeout(t)
  }, [entering])
  // the moving dots stop while the ring is scrolled out of view
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = orbit.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // arrows walk round the ring, the way the eye reads it
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    nodes.current[(i + step + parts.length) % parts.length]?.focus()
  }

  // pointing at an alert lights up its team on the ring
  const fromAlert = (e: { target: EventTarget }) => {
    const a = (e.target as HTMLElement).closest('a[href^="#/team/"]')
    const id = a?.getAttribute('href')?.split('/').pop()
    if (id && parts.some((p) => p.key === id)) setActive(id)
  }

  const toAlerts = () => document.getElementById('hub-alerts-h')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const sections = (['business', 'data', 'agents'] as SectionKey[]).map((s) => ({ s, parts: parts.filter((p) => p.section === s) }))

  return (
    <section className="hub" aria-labelledby="hub-h">
      <h2 id="hub-h" className="sr-only">
        Konu at a glance: every team and tool
      </h2>

      <div className="hub-body">
        <div className="hub-stage">
        <div ref={orbit} className={`hub-orbit ${entering ? 'is-entering' : ''} ${visible ? '' : 'is-paused'}`}>
          <svg className="hub-lines" viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r={R} className="hub-ring" />
            <g className="hub-turn">
              <circle cx="50" cy="50" r="24" className="hub-ring is-inner" />
            </g>
            {sections.map(({ s }) => (
              <g key={s} className={`hub-sector t-${s} ${shown.section === s ? 'is-on' : ''}`}>
                <path d={arc(SECTOR[s][0], SECTOR[s][1], 47)} className="hub-arc" />
                <path id={`hub-arc-${s}`} d={arc(SECTOR[s][0], SECTOR[s][1], 48.6, true)} fill="none" stroke="none" />
                <text className="hub-arc-label">
                  <textPath href={`#hub-arc-${s}`} startOffset="50%" textAnchor="middle">
                    {SECTION_NAME[s].toUpperCase()}
                  </textPath>
                </text>
              </g>
            ))}
            {parts.map((p, i) => {
              const a = pos(ANGLE[p.key], R - 6)
              const b = pos(ANGLE[p.key], 17)
              return (
                <line
                  key={p.key}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  pathLength={100}
                  style={{ ['--i' as string]: i }}
                  className={`hub-spoke t-${p.section} is-${p.status ?? 'none'} ${shown.key === p.key ? 'is-on' : ''}`}
                />
              )
            })}
            {/* data coming in: a dot runs from each part into Konu, steady for live sources, slow for snapshots */}
            {parts.map((p, i) => {
              // from the part's own circle right into Konu's disc, so the trip reads at a glance
              const a = pos(ANGLE[p.key], R - 5)
              const b = pos(ANGLE[p.key], 16)
              const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, pathLength: 100 }
              return (
                <g
                  key={p.key}
                  style={{ ['--i' as string]: i }}
                  className={`hub-packet t-${p.section} ${SECTION_NOTE[p.section] === 'Live' ? 'is-live' : 'is-snap'} ${shown.key === p.key ? 'is-on' : ''}`}
                >
                  <line {...line} className="hub-packet-glow" />
                  <line {...line} className="hub-packet-dot" />
                </g>
              )
            })}
          </svg>

          <span className="hub-wave" aria-hidden />
          <span className="hub-wave" aria-hidden />

          <button className="hub-core" onClick={toAlerts} aria-label={`${alerts.length} open alerts. Show what needs attention`}>
            <img src={LOGO_SRC} alt="" className="hub-core-logo" />
            <span className="hub-core-n">{alerts.length}</span>
            <span className="hub-core-l">open alerts</span>
          </button>

          {parts.map((p, i) => {
            const { x, y } = pos(ANGLE[p.key])
            const Icon = p.icon
            return (
              <a
                key={p.key}
                ref={(el) => {
                  nodes.current[i] = el
                }}
                href={p.to}
                className={`hub-node t-${p.section} ${p.status ? `is-${p.status}` : ''} ${shown.key === p.key ? 'is-on' : ''} ${y > 80 ? 'is-low' : ''}`}
                style={{ left: `${x}%`, top: `${y}%`, ['--i' as string]: i }}
                onPointerEnter={() => setActive(p.key)}
                onFocus={() => setActive(p.key)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <span className="hub-dot">
                  <Icon size={22} strokeWidth={1.75} aria-hidden />
                  {p.status && p.status !== 'ok' && (
                    <span className={`hub-flag is-${p.status}`}>
                      <StatusIcon level={p.status} size={12} />
                    </span>
                  )}
                </span>
                <span className="hub-name">{p.short ?? p.name}</span>
                <span className="sr-only">
                  {p.short && p.short !== p.name ? ` ${p.name.slice(p.short.length).trim()}` : ''}, {SECTION_NAME[p.section]}
                  {p.status ? `, ${STATUS_WORD[p.status]}` : ''}
                </span>
              </a>
            )
          })}
        </div>

        <p className="hub-legend">
          <span className="hub-legend-dot" aria-hidden />
          Moving dots are data coming in to Konu: a steady flow from live sources (Business), a slow one from snapshots (Data, Agents).
        </p>
        </div>

        <div className="hub-side" aria-live="polite">
          <Peek
            part={shown}
            siblings={parts.filter((p) => p.section === shown.section && p.key !== shown.key)}
            top={[...alerts.filter((a) => a.team === shown.key && a.level === 'bad'), ...alerts.filter((a) => a.team === shown.key && a.level === 'warn')].slice(0, 2)}
          />
        </div>

        <div className="hub-alerts" onPointerOver={fromAlert} onFocus={fromAlert}>
          <AlertList alerts={alerts} showTeam link headingId="hub-alerts-h" checked={checked} />
        </div>
      </div>

      {/* phones and narrow tablets: the same parts, grouped */}
      <div className="hub-list">
        {sections.map(({ s, parts: ps }) => (
          <div key={s} className={`hub-group t-${s}`}>
            <h3 className="hub-group-h">
              {SECTION_NAME[s]} <span>{SECTION_NOTE[s]}</span>
            </h3>
            <ul>
              {ps.map((p) => {
                const Icon = p.icon
                return (
                  <li key={p.key}>
                    <a className="hub-tile" href={p.to}>
                      <span className="hub-tile-icon" aria-hidden>
                        <Icon size={20} strokeWidth={1.75} />
                      </span>
                      <span className="hub-tile-text">
                        <span className="hub-tile-name">{p.name}</span>
                        <span className="hub-tile-fact" title={p.facts[0] ? `${p.facts[0].label}: ${p.facts[0].value}` : p.line}>
                          {p.facts[0] ? `${p.facts[0].label}: ${p.facts[0].value}` : p.line}
                        </span>
                      </span>
                      {p.status && <StatusPill status={p.status} />}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
