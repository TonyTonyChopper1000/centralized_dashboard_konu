/* The frame around every page: the sidebar, the top bar and, on phones and small tablets, the bottom tabs.
   Every place in the app is one press away in the sidebar, with each team's status beside its name. */
import { useEffect, useState } from 'react'
import { Briefcase, Database, FolderOpen, House, LogOut, MapPin, MapPinned, MessageCircle, Moon, PanelLeftClose, PanelLeftOpen, Sun, Users, type LucideIcon } from 'lucide-react'
import { DOCK, closeAssistant, openAssistant, useAssistant, useMedia } from './assistant'
import type { TeamId } from './data'
import { signOut } from './session'
import { ICONS, LOGO_SRC, STATUS_WORD, href, useLiveTeams, type Route } from './shared'
import { useTheme } from './theme'
import { StatusIcon } from './ui'

/* ---------- the map of the app ---------- */

type Sub = { key: string; label: string; to: string; icon: LucideIcon; team?: TeamId }
type Sect = { key: string; label: string; icon: LucideIcon; to: string; note?: string; subs?: Sub[] }

const team = (id: TeamId, label: string): Sub => ({ key: id, label, to: href.team(id), icon: ICONS[id], team: id })

const SECTIONS: Sect[] = [
  { key: 'today', label: 'Today', icon: House, to: href.home },
  { key: 'business', label: 'Business', icon: Briefcase, to: href.team('sales'), note: 'Live', subs: [team('sales', 'Sales'), team('marketing', 'Marketing'), team('finance', 'Finance')] },
  {
    key: 'agents',
    label: 'Agents',
    icon: MapPin,
    to: href.agents,
    note: 'Agent onboarding',
    subs: [
      { key: 'agents', label: 'List', to: href.agents, icon: Users },
      { key: 'agentmap', label: 'Map', to: href.agentMap(), icon: MapPinned },
    ],
  },
  { key: 'data', label: 'Data', icon: Database, to: href.team('tech'), note: 'Snapshot', subs: [team('tech', 'Tech'), team('data', 'Data'), team('gis', 'GIS')] },
  { key: 'files', label: 'All files', icon: FolderOpen, to: href.files },
]

function where(route: Route): { sect: string; sub: string } {
  if (route.page === 'home') return { sect: 'today', sub: '' }
  if (route.page === 'files') return { sect: 'files', sub: '' }
  if (route.page === 'agents' || route.page === 'agentmap') return { sect: 'agents', sub: route.page }
  return { sect: ['sales', 'marketing', 'finance'].includes(route.id) ? 'business' : 'data', sub: route.id }
}

/* ---------- wide or narrow sidebar ----------
   The choice is kept in this browser. When room is short (a small laptop, or the assistant docked beside the
   page) the sidebar narrows by itself; opening it again there holds until the room changes. */

const NAV_KEY = 'konu:nav'
const savedRail = () => {
  try {
    return localStorage.getItem(NAV_KEY) === 'rail'
  } catch {
    return false
  }
}

export function useRail(docked: boolean) {
  const small = useMedia('(max-width: 1199px)')
  const mid = useMedia('(max-width: 1599px)')
  const tight = small || (docked && mid)
  const [pref, setPref] = useState(savedRail)
  const [held, setHeld] = useState<boolean | null>(null) // the choice made while room is short
  const [wasTight, setWasTight] = useState(tight)
  if (wasTight !== tight) {
    setWasTight(tight)
    setHeld(null)
  }
  const rail = tight ? (held ?? true) : pref
  const toggle = () => {
    if (tight) return setHeld(!rail)
    setPref(!rail)
    try {
      localStorage.setItem(NAV_KEY, rail ? 'open' : 'rail')
    } catch {
      /* private mode: the choice lasts this visit */
    }
  }
  return { rail, toggle }
}

/* ---------- sidebar ---------- */

function SideLink({ to, icon: Icon, label, spoken, here, status }: { to: string; icon: LucideIcon; label: string; spoken?: string; here: boolean; status?: 'ok' | 'warn' | 'bad' | 'soon' }) {
  return (
    <li>
      <a className="side-link" href={to} aria-current={here ? 'page' : undefined}>
        <Icon size={18} strokeWidth={1.75} aria-hidden className="side-icon" />
        <span className="side-label">
          {spoken && <span className="sr-only">{spoken} </span>}
          {label}
        </span>
        {status && (
          <span className={`side-status is-${status}`}>
            <StatusIcon level={status} size={14} />
            <span className="sr-only">, {STATUS_WORD[status]}</span>
          </span>
        )}
      </a>
    </li>
  )
}

export function Sidebar({ route, rail }: { route: Route; rail: boolean }) {
  const { teams } = useLiveTeams()
  const { sect, sub } = where(route)
  const [theme, setTheme] = useTheme()
  const dark = theme === 'dark'
  return (
    <aside className="side" id="sidebar">
      <a className="brand side-brand" href={href.home} aria-label="Konu Pulse, Today">
        {rail ? <img className="side-mark" src="/konu-mark.png" alt="" width={36} height={36} /> : <img className="brand-logo" src={LOGO_SRC} alt="Konu" width={99} height={24} />}
        {!rail && <span className="brand-name">Pulse</span>}
      </a>
      <nav className="side-nav" aria-label="Main">
        {SECTIONS.map((s) =>
          s.subs ? (
            <div key={s.key} className="side-group">
              <p className="side-h" id={`side-${s.key}`}>
                {s.label} {s.note && <span>{s.note}</span>}
              </p>
              <ul aria-labelledby={`side-${s.key}`}>
                {s.subs.map((x) => (
                  <SideLink key={x.key} to={x.to} icon={x.icon} label={x.label} spoken={s.key === 'agents' ? 'Agent' : undefined} here={x.key === sub} status={teams.find((t) => t.id === x.team)?.status} />
                ))}
              </ul>
            </div>
          ) : (
            <ul key={s.key} className={s.key === 'files' ? 'side-last' : undefined}>
              <SideLink to={s.to} icon={s.icon} label={s.label} here={s.key === sect} />
            </ul>
          ),
        )}
      </nav>
      <div className="side-foot">
        <button type="button" role="switch" className="side-link" aria-checked={dark} aria-label="Dark theme" onClick={() => setTheme(dark ? 'light' : 'dark')}>
          {dark ? <Moon size={18} strokeWidth={1.75} aria-hidden className="side-icon" /> : <Sun size={18} strokeWidth={1.75} aria-hidden className="side-icon" />}
          <span className="side-label">{rail ? 'Theme' : dark ? 'Dark theme' : 'Light theme'}</span>
        </button>
        <button type="button" className="side-link" onClick={signOut}>
          <LogOut size={18} strokeWidth={1.75} aria-hidden className="side-icon" />
          <span className="side-label">Sign out</span>
        </button>
      </div>
    </aside>
  )
}

/* ---------- top bar ---------- */

const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent)

export function TopBar({ route, rail, onToggle }: { route: Route; rail: boolean; onToggle: () => void }) {
  const { teams } = useLiveTeams()
  const { open } = useAssistant()
  const { sect, sub } = where(route)
  const current = SECTIONS.find((s) => s.key === sect)!
  const here = current.subs?.find((s) => s.key === sub)
  const docks = useMedia(DOCK)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  // Cmd or Ctrl K asks a question from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openAssistant(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const Toggle = rail ? PanelLeftOpen : PanelLeftClose

  return (
    <header className={`top ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="top-row">
        <button type="button" className="top-icon top-toggle" onClick={onToggle} aria-expanded={!rail} aria-controls="sidebar" aria-label="Full sidebar" title={rail ? 'Widen the sidebar' : 'Narrow the sidebar'}>
          <Toggle size={18} strokeWidth={1.75} aria-hidden />
        </button>
        <p className="crumb">
          {here ? (
            <>
              <span>{current.label}</span> <span aria-hidden>/</span> <strong>{here.label}</strong>
            </>
          ) : (
            <strong>{current.label}</strong>
          )}
        </p>
        <a className="brand top-brand" href={href.home} aria-label="Konu Pulse, Today">
          <img className="brand-logo" src={LOGO_SRC} alt="Konu" width={99} height={24} />
          <span className="brand-name">Pulse</span>
        </a>
        <button
          type="button"
          id="ask-pulse"
          className="top-ask"
          onClick={() => (open && docks ? closeAssistant() : openAssistant())}
          aria-expanded={open}
          aria-controls="assistant"
          aria-haspopup={docks ? undefined : 'dialog'}
        >
          <MessageCircle size={18} strokeWidth={1.75} aria-hidden />
          <span className="top-ask-l">Ask Pulse</span>
          <span className="top-ask-hint" aria-hidden>
            about leads, ads, deals
          </span>
          <kbd aria-hidden>{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <a className="top-icon top-narrow" href={href.files} aria-label="All files" aria-current={sect === 'files' ? 'page' : undefined}>
          <FolderOpen size={18} strokeWidth={1.75} aria-hidden />
        </a>
        <NarrowTheme />
        <button type="button" className="top-icon top-narrow" onClick={signOut} aria-label="Sign out">
          <LogOut size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      {/* small screens: the pages of this section, under the bar */}
      {current.subs && (
        <nav className="subnav" aria-label={`${current.label} pages`}>
          {current.subs.map((s) => {
            const st = teams.find((t) => t.id === s.team)?.status
            return (
              <a key={s.key} className="subnav-link" href={s.to} aria-current={s.key === sub ? 'page' : undefined}>
                {st && <StatusIcon level={st} size={14} />}
                {s.label}
                {st && <span className="sr-only">, {STATUS_WORD[st]}</span>}
              </a>
            )
          })}
        </nav>
      )}
    </header>
  )
}

function NarrowTheme() {
  const [theme, setTheme] = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" role="switch" className="top-icon top-narrow" aria-checked={dark} aria-label="Dark theme" onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Moon size={18} strokeWidth={1.75} aria-hidden /> : <Sun size={18} strokeWidth={1.75} aria-hidden />}
    </button>
  )
}

/* ---------- phones and small tablets: the main sections as a bottom tab bar ---------- */

export function TabBar({ route }: { route: Route }) {
  const { sect } = where(route)
  return (
    <nav className="tabbar" aria-label="Main">
      {SECTIONS.filter((s) => s.key !== 'files').map((s) => {
        const Icon = s.icon
        return (
          <a key={s.key} className="tabbar-link" href={s.to} aria-current={s.key === sect ? (s.subs ? 'true' : 'page') : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden />
            <span>{s.label}</span>
          </a>
        )
      })}
    </nav>
  )
}
