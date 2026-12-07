import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { watchBalance } from './balance'
import { Briefcase, Database, FolderOpen, House, LogOut, MapPin, MessageCircle, Moon, Sun, type LucideIcon } from 'lucide-react'
import { ChatPanel } from './chat'
import { useTheme } from './theme'
import type { Status, TeamId } from './data'
import { ago, leadCost, rupees, useMeta } from './meta'
import { LOGO_SRC, STATUS_WORD, formatInr, go, href, inr, useLiveTeams, useRoute, type Route } from './shared'
import { KpiCard, KpiGrid, LivePill, SnapshotPill, StatusIcon } from './ui'
import TeamPage from './TeamPage'
import MarketingPage from './MarketingPage'
import SalesPage from './SalesPage'
import FinancePage from './FinancePage'
import GisPage from './GisPage'
import TechPage from './TechPage'
import DataPage, { millions } from './DataPage'
import FilesPage from './FilesPage'
import Hub from './Hub'
import { signOut } from './session'
import { INV } from './datainv'
import { useBusiness } from './business'
import { useZoho } from './zoho'
import './App.css'
import './redesign.css'

const AgentsPage = lazy(() => import('./AgentsPage'))
const AgentMapPage = lazy(() => import('./AgentMapPage'))

/* ---------- navigation: one sticky bar, team pages as its second level ---------- */

type Sub = { key: string; label: string; to: string; team?: TeamId }
type Sect = { key: string; label: string; icon: LucideIcon; to: string; note?: string; subs?: Sub[] }

const SECTIONS: Sect[] = [
  { key: 'today', label: 'Today', icon: House, to: href.home },
  {
    key: 'business',
    label: 'Business',
    icon: Briefcase,
    to: href.team('sales'),
    note: 'Live',
    subs: [
      { key: 'sales', label: 'Sales', to: href.team('sales'), team: 'sales' },
      { key: 'marketing', label: 'Marketing', to: href.team('marketing'), team: 'marketing' },
      { key: 'finance', label: 'Finance', to: href.team('finance'), team: 'finance' },
    ],
  },
  {
    key: 'agents',
    label: 'Agents',
    icon: MapPin,
    to: href.agents,
    note: 'Agent onboarding',
    subs: [
      { key: 'agents', label: 'List', to: href.agents },
      { key: 'agentmap', label: 'Map', to: href.agentMap() },
    ],
  },
  {
    key: 'data',
    label: 'Data',
    icon: Database,
    to: href.team('tech'),
    note: 'Snapshot',
    subs: [
      { key: 'tech', label: 'Tech', to: href.team('tech'), team: 'tech' },
      { key: 'data', label: 'Data', to: href.team('data'), team: 'data' },
      { key: 'gis', label: 'GIS', to: href.team('gis'), team: 'gis' },
    ],
  },
  { key: 'files', label: 'All files', icon: FolderOpen, to: href.files }, // a button at the top right, not a tab
]

function where(route: Route): { sect: string; sub: string } {
  if (route.page === 'home') return { sect: 'today', sub: '' }
  if (route.page === 'files') return { sect: 'files', sub: '' }
  if (route.page === 'agents' || route.page === 'agentmap') return { sect: 'agents', sub: route.page }
  return { sect: ['sales', 'marketing', 'finance'].includes(route.id) ? 'business' : 'data', sub: route.id }
}

function Header({ route }: { route: Route }) {
  const { teams } = useLiveTeams()
  const { sect, sub } = where(route)
  const current = SECTIONS.find((s) => s.key === sect)!
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const statusOf = (id?: TeamId) => teams.find((t) => t.id === id)?.status
  const [theme, setTheme] = useTheme()
  const [chat, setChat] = useState(false)

  return (
    <>
      <header className={`top ${scrolled ? 'is-scrolled' : ''} ${current.subs ? 'has-sub' : ''}`}>
        <div className="top-row">
          <a className="brand" href={href.home} aria-label="Konu Pulse, Today">
            <img className="brand-logo" src={LOGO_SRC} alt="Konu" width={99} height={24} />
            <span className="brand-name">Pulse</span>
          </a>
          <nav className="nav" aria-label="Main">
            {SECTIONS.filter((s) => s.key !== 'files').map((s) => {
              const here = s.key === sect
              // the page itself is marked only once: here when the section has no second level, else in the sub-nav
              return (
                <a key={s.key} className={`nav-link ${here ? 'is-section' : ''}`} href={s.to} aria-current={here ? (s.subs ? 'true' : 'page') : undefined}>
                  {s.label}
                </a>
              )
            })}
          </nav>
          <a className="top-files" href={href.files} aria-current={sect === 'files' ? 'page' : undefined}>
            <FolderOpen size={18} strokeWidth={1.75} aria-hidden />
            <span>All files</span>
          </a>
          <button type="button" className="top-chat" onClick={() => setChat(true)} aria-haspopup="dialog" aria-expanded={chat}>
            <MessageCircle size={18} strokeWidth={1.75} aria-hidden />
            <span>Chat</span>
          </button>
          <button type="button" role="switch" className="theme-switch" aria-checked={theme === 'dark'} aria-label="Dark theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            <span className="theme-knob" aria-hidden>
              {theme === 'dark' ? <Moon size={13} strokeWidth={2.2} /> : <Sun size={13} strokeWidth={2.2} />}
            </span>
          </button>
          <button type="button" className="top-logout" onClick={signOut} aria-label="Sign out">
            <LogOut size={18} strokeWidth={1.75} aria-hidden />
            <span>Sign out</span>
          </button>
        </div>
        {current.subs && (
          <div className="sub-row">
            <nav className="subnav" aria-label={`${current.label} pages`}>
              {current.note && <span className="subnav-note">{current.note}</span>}
              {current.subs.map((s) => {
                const st = statusOf(s.team)
                return (
                  <a key={s.key} className="subnav-link" href={s.to} aria-current={s.key === sub ? 'page' : undefined}>
                    {st && <StatusIcon level={st} size={14} />}
                    {s.label}
                    {st && <span className="sr-only">, {STATUS_WORD[st]}</span>}
                  </a>
                )
              })}
            </nav>
          </div>
        )}
      </header>

      <ChatPanel open={chat} onClose={() => setChat(false)} />

      {/* phones: the main sections as a bottom tab bar */}
      <nav className="tabbar" aria-label="Main">
        {SECTIONS.slice(0, 4).map((s) => {
          const Icon = s.icon
          return (
            <a key={s.key} className="tabbar-link" href={s.to} aria-current={s.key === sect ? (s.subs ? 'true' : 'page') : undefined}>
              <Icon size={20} strokeWidth={1.75} aria-hidden />
              <span>{s.label}</span>
            </a>
          )
        })}
      </nav>
    </>
  )
}

/* ---------- scroll: top on every new page, the old position only on Back and Forward ---------- */

const SCROLL_KEY = 'konu.scroll.v1'
function readPositions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? '{}')
  } catch {
    return {}
  }
}
function useScrollRestore(routeKey: string) {
  const traversing = useRef(false)
  useEffect(() => {
    history.scrollRestoration = 'manual'
    if (!history.state?.k) history.replaceState({ ...history.state, k: crypto.randomUUID() }, '')
    // Back and Forward fire popstate before hashchange; link clicks get a fresh entry with no state
    const onPop = () => (traversing.current = !!history.state?.k)
    let t = 0
    const onScroll = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        const k = history.state?.k
        if (!k) return
        const all = readPositions()
        all[k] = window.scrollY
        try {
          sessionStorage.setItem(SCROLL_KEY, JSON.stringify(all))
        } catch {
          /* private mode */
        }
      }, 120)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  useLayoutEffect(() => {
    const k = history.state?.k
    if (traversing.current && k) {
      const y = readPositions()[k] ?? 0
      // the page may still be loading: try again for a moment until it is tall enough
      let tries = 0
      const restore = () => {
        window.scrollTo(0, y)
        if (Math.abs(window.scrollY - y) > 2 && tries++ < 20) window.setTimeout(restore, 50)
      }
      restore()
    } else {
      if (!k) history.replaceState({ ...history.state, k: crypto.randomUUID() }, '')
      window.scrollTo(0, 0)
    }
    traversing.current = false
  }, [routeKey])
}

/* ---------- Today ---------- */

function StatusStrip() {
  const { teams, alerts } = useLiveTeams()
  const n = (st: Status) => teams.filter((t) => t.status === st).length
  return (
    <ul className="strip" aria-label="Teams by status">
      {(['bad', 'warn', 'ok'] as Status[]).map((s) => (
        <li key={s} className={`strip-item is-${s}`}>
          <StatusIcon level={s} />
          <strong>{n(s)}</strong> {n(s) === 1 ? 'team' : 'teams'} · {STATUS_WORD[s]}
        </li>
      ))}
      <li className="strip-item">
        <strong>{alerts.length}</strong> open alert{alerts.length === 1 ? '' : 's'}
      </li>
    </ul>
  )
}

function SourcesCard() {
  const zoho = useZoho()
  const biz = useBusiness()
  const meta = useMeta()
  const edited = biz.data?.sources.map((x) => x.lastModified).filter((x): x is string => !!x).sort().pop()
  const rows: { name: string; feeds: string; team: TeamId; pill: React.ReactNode }[] = [
    { name: 'Zoho CRM', feeds: 'Sales', team: 'sales', pill: <LivePill checkedAt={zoho.checkedAt} error={zoho.error} loading={zoho.loading} /> },
    {
      name: 'Team sheets',
      feeds: 'Sales, Finance',
      team: 'finance',
      pill: <LivePill checkedAt={biz.checkedAt} error={biz.error} loading={biz.loading} extra={edited ? `edited ${ago(edited)}` : undefined} />,
    },
    { name: 'Meta Ads', feeds: 'Marketing', team: 'marketing', pill: <LivePill checkedAt={meta.checkedAt} error={meta.error} loading={meta.loading} /> },
    { name: 'Property scrape', feeds: 'Tech', team: 'tech', pill: <SnapshotPill date="29 Nov" /> },
    { name: 'Data inventory', feeds: 'Data', team: 'data', pill: <SnapshotPill date="29 Nov, 14:09" /> },
    { name: 'GIS parcel map', feeds: 'GIS', team: 'gis', pill: <SnapshotPill date="29 Nov" /> },
  ]
  return (
    <section className="card srcs-card" aria-labelledby="srcs-h">
      <h2 id="srcs-h" className="card-title">
        Sources and freshness
      </h2>
      <ul className="srclist">
        {rows.map((r) => (
          <li key={r.name}>
            <a href={href.team(r.team)}>
              <span className="srclist-name">
                {r.name} <span className="meta">· {r.feeds}</span>
              </span>
              {r.pill}
            </a>
          </li>
        ))}
      </ul>
      <p className="soon-note">
        <span className="fresh">Coming soon</span> Verified listings arrive with the listings feed.
      </p>
    </section>
  )
}

function LiveKpis() {
  const biz = useBusiness()
  const meta = useMeta()
  const b = biz.data
  const m = meta.data
  const wait = (err: string | null) => (err ? 'Could not load' : 'Loading')
  const cplNow = m ? leadCost(m.thisMonth) : null
  const cplBefore = m ? leadCost(m.lastMonth) : null
  return (
    <KpiGrid label="Key numbers" className="is-strip">
      <KpiCard
        label="Active leads"
        source="Sheets"
        href={href.team('sales')}
        value={b ? inr.format(b.sales.pipeline.total) : '—'}
        note={b ? `${b.sales.leads.followUps.overdue} overdue` : wait(biz.error)}
        tone={b && b.sales.leads.followUps.overdue ? 'bad' : undefined}
      />
      <KpiCard
        label="Closed deal value"
        source="Sheets"
        href={href.team('finance')}
        value={b ? formatInr(b.finance.closures.dealValue) : '—'}
        note={b ? `${b.finance.closures.deals} deals` : wait(biz.error)}
      />
      <KpiCard
        label="Konu commission"
        source="Sheets"
        href={href.team('finance')}
        value={b ? formatInr(b.finance.closures.commission) : '—'}
        note={b ? `${formatInr(b.finance.closures.received)} received` : wait(biz.error)}
      />
      <KpiCard
        label="Ad leads, this month"
        source="Meta"
        href={href.team('marketing')}
        value={m ? inr.format(m.thisMonth.leads) : '—'}
        note={m ? `Last month ${inr.format(m.lastMonth.leads)}` : wait(meta.error)}
      />
      <KpiCard
        label="Cost per lead"
        source="Meta"
        href={href.team('marketing')}
        value={cplNow ? rupees(cplNow) : '—'}
        note={cplNow && cplBefore ? `Last month ${rupees(cplBefore)}` : m ? 'No leads yet' : wait(meta.error)}
        dir={cplNow && cplBefore && cplNow !== cplBefore ? (cplNow > cplBefore ? 'up' : 'down') : undefined}
        tone={cplNow && cplBefore && cplNow > cplBefore ? 'warn' : undefined}
      />
      <KpiCard
        label="Rows collected"
        source="Snapshot"
        href={href.team('data')}
        value={`~${millions(INV.csvRows)}`}
        note={`+ ${millions(INV.parcelsSaved)} parcels`}
      />
    </KpiGrid>
  )
}

function TodayPage() {
  const zoho = useZoho()
  const now = new Date()
  const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now))
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const date = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(now)
  return (
    <>
      <header className="today-head">
        <h1 className="ph-title">
          {greet} <span className="today-date"><span className="today-sep" aria-hidden>· </span>{date}</span>
        </h1>
        <StatusStrip />
      </header>

      <LiveKpis />

      <Hub checked={zoho.checkedAt ? ago(zoho.checkedAt) : undefined} />

      <SourcesCard />
    </>
  )
}

/* ---------- app ---------- */

export default function App() {
  const route = useRoute()
  // picking an area on the map is not a new page, so it keeps its scroll
  const key = route.page === 'team' ? `team-${route.id}` : route.page
  // a fresh page plays its entrance (blocks rise in, bars grow from their baseline) once; after that,
  // filters and live updates repaint without motion
  const [settled, setSettled] = useState<string | null>(null)
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(key), 2400)
    return () => window.clearTimeout(t)
  }, [key])
  useScrollRestore(key)
  // two cards side by side stack when one has become much shorter (src/balance.ts)
  useEffect(() => watchBalance(), [])

  // Esc on any inner page goes to Today
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement).tagName)
      if (e.key === 'Escape' && !typing && route.page !== 'home') go(href.home)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.page])

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header route={route} />
      <main className={`app theme-${where(route).sect}${settled === key ? '' : ' is-entering'}`} id="main" key={key}>
        {route.page === 'home' && <TodayPage />}
        {route.page === 'files' && <FilesPage />}
        {(route.page === 'agents' || route.page === 'agentmap') && (
          <Suspense fallback={<p className="meta page-loading">Loading…</p>}>{route.page === 'agents' ? <AgentsPage /> : <AgentMapPage area={route.area} />}</Suspense>
        )}
        {route.page === 'team' &&
          (route.id === 'marketing' ? <MarketingPage /> : route.id === 'sales' ? <SalesPage /> : route.id === 'finance' ? <FinancePage /> : route.id === 'gis' ? <GisPage /> : route.id === 'tech' ? <TechPage /> : route.id === 'data' ? <DataPage /> : <TeamPage id={route.id} />)}
      </main>
    </>
  )
}
