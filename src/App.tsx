import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DOCK, useAssistant, useMedia } from './assistant'
import { watchBalance } from './balance'
import { ChatPanel } from './chat'
import { href, go, useRoute } from './shared'
import { Sidebar, TabBar, TopBar, useRail } from './shell'
import { usePaintTheme } from './theme'
import TodayPage from './TodayPage'
import TeamPage from './TeamPage'
import MarketingPage from './MarketingPage'
import SalesPage from './SalesPage'
import FinancePage from './FinancePage'
import GisPage from './GisPage'
import TechPage from './TechPage'
import DataPage from './DataPage'
import FilesPage from './FilesPage'
import './App.css'
import './redesign.css'
import './shell.css'
import './today.css'
import './viz.css'
import './marketing.css'

const AgentsPage = lazy(() => import('./AgentsPage'))
const AgentMapPage = lazy(() => import('./AgentMapPage'))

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

/* ---------- app ---------- */

export default function App() {
  const route = useRoute()
  usePaintTheme()
  const { open } = useAssistant()
  const [full, setFull] = useState(false) // the assistant over the whole window
  const docked = useMedia(DOCK) && open && !full
  const { rail, toggle } = useRail(docked)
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
      {/* not a plain #main link: the hash is the router's */}
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <div className="shell" data-rail={rail || undefined} data-dock={docked || undefined}>
        <Sidebar route={route} rail={rail} />
        <TopBar route={route} rail={rail} onToggle={toggle} />
        {/* the page answers to this box's width, not the window's: the sidebar and the assistant both change it */}
        <div className="page">
          <main className={`app${settled === key ? '' : ' is-entering'}`} id="main" key={key} tabIndex={-1}>
        {route.page === 'home' && <TodayPage />}
        {route.page === 'files' && <FilesPage />}
        {(route.page === 'agents' || route.page === 'agentmap') && (
          <Suspense fallback={<p className="meta page-loading">Loading…</p>}>{route.page === 'agents' ? <AgentsPage /> : <AgentMapPage area={route.area} />}</Suspense>
        )}
        {route.page === 'team' &&
          (route.id === 'marketing' ? <MarketingPage /> : route.id === 'sales' ? <SalesPage /> : route.id === 'finance' ? <FinancePage /> : route.id === 'gis' ? <GisPage /> : route.id === 'tech' ? <TechPage /> : route.id === 'data' ? <DataPage /> : <TeamPage id={route.id} />)}
          </main>
        </div>
        <ChatPanel route={route} full={full} setFull={setFull} />
        <TabBar route={route} />
      </div>
    </>
  )
}
