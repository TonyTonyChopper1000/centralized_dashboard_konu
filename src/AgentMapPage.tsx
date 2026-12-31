import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ArrowRight, MapPin, X } from 'lucide-react'
import { HEX } from './palette'
import { PageHeader, SnapshotPill, UnverifiedNote } from './ui'
import { ChartSource, href } from './shared'
import { count, shortDate } from './meta'
import { AGENTS_AS_OF, AGENTS_VERIFIED, AGENTS_SOURCE, AREAS, LEADS, ONBOARDED, PLACES, type Group, type Lead } from './agents'
import { AREA_STEPS, COVER_COLOR, GROUP_COLOR, GROUP_LABEL, KIND_KEYS, STATUS_LABEL, STATUS_TONE, SUM, areaColor, areaName } from './agentview'

type Kind = 'agents' | 'all'
const HYD: L.LatLngTuple = [17.42, 78.45]
const OSM_ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
type Base = 'osm' | 'light'
const BASES: Record<Base, { label: string; url: string; attribution: string; subdomains?: string; maxZoom: number }> = {
  osm: { label: 'Streets', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_ATTRIB, maxZoom: 19 },
  light: {
    label: 'Light',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: `${OSM_ATTRIB} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
    subdomains: 'abcd',
    maxZoom: 19,
  },
}
const BRAND = HEX.brand
const coarse = () => window.matchMedia('(pointer: coarse)').matches
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const radius = (n: number) => 5 + Math.sqrt(n) * 2.6
// small tooltips that sit just above the mark instead of on top of it
const tip = (r: number): L.TooltipOptions => ({ className: 'am-tip', direction: 'top', offset: [0, -r - 2], opacity: 1 })

// which onboarded agents cover each place
const COVERAGE = (() => {
  const m = new Map<string, string[]>()
  for (const o of ONBOARDED) if (o.status === 'onboarded') for (const p of o.places) m.set(p, [...(m.get(p) ?? []), o.name])
  return m
})()
const CITYWIDE = ONBOARDED.filter((o) => o.status === 'onboarded' && o.citywide && o.places.length === 0)

export default function AgentMapPage({ area }: { area?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layers = useRef<{ areas: L.LayerGroup; points: L.LayerGroup; cover: L.LayerGroup } | null>(null)
  const tiles = useRef<L.TileLayer | null>(null)
  const [base, setBase] = useState<Base>('osm')
  const [kind, setKind] = useState<Kind>('agents')
  const [show, setShow] = useState({ areas: true, points: true, cover: true })
  // the map only takes the wheel or a finger once it has been clicked or tapped; until then the page scrolls
  const [active, setActive] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const hintTimer = useRef(0)
  const selected = area && AREAS.some((a) => a.id === area) ? area : null

  const pick = (id: string | null) => {
    window.location.hash = (id ? href.agentMap(id) : href.agentMap()).slice(1)
  }

  const leads = useMemo(() => LEADS.filter((l) => kind === 'all' || l.group === 'agent'), [kind])
  const byArea = useMemo(() => {
    const m = new Map<string, Lead[]>()
    for (const l of leads) if (l.area !== 'unknown') m.set(l.area, [...(m.get(l.area) ?? []), l])
    return m
  }, [leads])

  // create the map once
  useEffect(() => {
    if (!box.current || map.current) return
    const touch = coarse()
    const m = L.map(box.current, {
      center: HYD,
      zoom: 11,
      minZoom: 8,
      maxZoom: 17,
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
      dragging: !touch, // on touch screens one finger scrolls the page; two fingers move the map once it is active
      touchZoom: false,
    })
    const el = box.current
    const flash = (text: string) => {
      setHint(text)
      window.clearTimeout(hintTimer.current)
      hintTimer.current = window.setTimeout(() => setHint(null), 1400)
    }
    // Ctrl/⌘ + wheel always zooms the map; a plain wheel zooms only after a click
    const onWheel = (e: WheelEvent) => {
      const on = el.dataset.active === '1'
      if (!(e.ctrlKey || e.metaKey || on)) {
        flash(navigator.platform.includes('Mac') ? '⌘ + scroll to zoom the map' : 'Ctrl + scroll to zoom the map')
        return
      }
      e.preventDefault()
      const z = m.getZoom() + (e.deltaY < 0 ? 1 : -1)
      m.setZoomAround(m.mouseEventToContainerPoint(e as unknown as MouseEvent), z)
    }
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length === 1 && el.dataset.active !== '1') flash('Tap the map, then use two fingers to move it')
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', onTouch, { passive: true })
    const cover = L.layerGroup().addTo(m)
    const areas = L.layerGroup().addTo(m)
    const points = L.layerGroup().addTo(m)
    layers.current = { areas, points, cover }
    map.current = m
    // the sidebar and the docked assistant change the map's width without a window resize
    const ro = new ResizeObserver(() => m.invalidateSize({ pan: false }))
    ro.observe(el)
    return () => {
      ro.disconnect()
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', onTouch)
      window.clearTimeout(hintTimer.current)
      m.remove()
      map.current = null
      tiles.current = null
      layers.current = null
    }
  }, [])

  // click or tap to let the map take the wheel and two-finger gestures; leaving it hands them back
  useEffect(() => {
    const m = map.current
    const el = box.current
    if (!m || !el) return
    el.dataset.active = active ? '1' : ''
    if (active) m.touchZoom.enable()
    else m.touchZoom.disable()
  }, [active])

  // the street map underneath: OpenStreetMap by default, or the lighter CARTO style
  useEffect(() => {
    const m = map.current
    if (!m) return
    tiles.current?.remove()
    const b = BASES[base]
    tiles.current = L.tileLayer(b.url, { attribution: b.attribution, maxZoom: b.maxZoom, ...(b.subdomains ? { subdomains: b.subdomains } : {}) }).addTo(m)
    tiles.current.bringToBack()
  }, [base])

  // draw the layers
  useEffect(() => {
    const g = layers.current
    if (!g) return
    g.areas.clearLayers()
    g.points.clearLayers()
    g.cover.clearLayers()

    if (show.cover)
      for (const [id, names] of COVERAGE) {
        const p = PLACES[id]
        if (!p) continue
        L.circleMarker([p.lat, p.lng], { radius: 9 + names.length * 3, color: COVER_COLOR, weight: 1.5, fillColor: COVER_COLOR, fillOpacity: 0.1, dashArray: '3 3' })
          .bindTooltip(
            `<strong>${esc(p.name)}</strong><span>${names.length} onboarded agent${names.length > 1 ? 's' : ''}: ${names.slice(0, 2).map(esc).join(', ')}${names.length > 2 ? ` +${names.length - 2} more` : ''}</span>`,
            tip(9 + names.length * 3),
          )
          .addTo(g.cover)
      }

    if (show.areas)
      for (const a of AREAS) {
        const list = byArea.get(a.id)
        if (!list?.length) continue
        const exact = list.filter((l) => l.located !== 'search').length
        const on = a.id === selected
        L.circleMarker([a.lat, a.lng], {
          radius: radius(list.length),
          color: on ? BRAND : '#fff',
          weight: on ? 3 : 2,
          fillColor: areaColor(list.length),
          fillOpacity: 0.82,
        })
          .bindTooltip(`<strong>${esc(a.name)}</strong><span>${list.length} lead${list.length > 1 ? 's' : ''}${list.length - exact ? ` · ${list.length - exact} approx.` : ''}</span>`, tip(radius(list.length)))
          .on('click', () => pick(on ? null : a.id))
          .addTo(g.areas)
      }

    if (show.points)
      for (const l of leads) {
        if (!l.point) continue
        L.circleMarker(l.point, { radius: 5, color: '#fff', weight: 2, fillColor: GROUP_COLOR[l.group], fillOpacity: 1 })
          .bindTooltip(`<strong>${esc(l.name)}</strong><span>${esc(l.type || GROUP_LABEL[l.group])}</span>`, tip(5))
          .addTo(g.points)
      }
  }, [show, byArea, leads, selected])

  // fly to the selected area
  useEffect(() => {
    const m = map.current
    if (!m) return
    const a = AREAS.find((x) => x.id === selected)
    if (a) m.flyTo([a.lat, a.lng], Math.max(m.getZoom(), 13), { duration: 0.6 })
  }, [selected])

  const ranked = [...byArea.entries()].sort((a, b) => b[1].length - a[1].length)
  const list = selected ? (byArea.get(selected) ?? []) : []
  const toggles: { k: keyof typeof show; label: string; sw: string }[] = [
    { k: 'areas', label: 'Leads by area', sw: 'am-sw-area' },
    { k: 'points', label: `Exact points (${leads.filter((l) => l.point).length})`, sw: 'am-sw-point' },
    { k: 'cover', label: 'Where onboarded agents work', sw: 'am-sw-cover' },
  ]

  return (
    <>
      <PageHeader
        icon={MapPin}
        title="Agent map"
        reason={`${count(leads.length)} ${kind === 'agents' ? 'agents and brokers' : 'leads'} in ${byArea.size} areas · ${SUM.onboarded} onboarded agents`}
        fresh={<SnapshotPill date={shortDate(AGENTS_AS_OF)} />}
        actions={
          <div className="seg seg-sm" role="radiogroup" aria-label="Which leads">
            <button role="radio" aria-checked={kind === 'agents'} className="seg-btn" onClick={() => setKind('agents')}>
              Agents only
            </button>
            <button role="radio" aria-checked={kind === 'all'} className="seg-btn" onClick={() => setKind('all')}>
              All leads
            </button>
          </div>
        }
      />

      {!AGENTS_VERIFIED && <UnverifiedNote asOf={shortDate(AGENTS_AS_OF)} />}

      <div className="mk-grid am-grid">
        <section className="panel am-map-panel" aria-label="Map of agents in Hyderabad">
          <div className="am-toolbar">
            <fieldset className="am-layers">
              <legend className="sub-h am-legend-h">On the map</legend>
              {toggles.map((t) => (
                <label key={t.k} className="am-toggle">
                  <input type="checkbox" checked={show[t.k]} onChange={(e) => setShow((s) => ({ ...s, [t.k]: e.target.checked }))} />
                  <span className={`am-sw ${t.sw}`} aria-hidden />
                  <span>{t.label}</span>
                </label>
              ))}
            </fieldset>
            <div className="am-base">
              <span className="sub-h am-legend-h">Map style</span>
              <div className="seg seg-sm" role="radiogroup" aria-label="Map style">
                {(Object.keys(BASES) as Base[]).map((k) => (
                  <button key={k} role="radio" aria-checked={base === k} className="seg-btn" onClick={() => setBase(k)}>
                    {BASES[k].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={`am-map-wrap ${active ? 'is-active' : ''}`} onMouseLeave={() => setActive(false)}>
            <div ref={box} className="am-map" onClick={() => setActive(true)} />
            <p className={`am-hint ${hint ? 'is-on' : ''}`} aria-live="polite">
              {hint}
            </p>
            {!active && <span className="am-tap meta">{coarse() ? 'Tap to use the map' : 'Click the map to zoom with the wheel'}</span>}
          </div>
          <div className="am-legend">
            <div className="am-key">
              <p className="am-key-h">Leads in an area</p>
              <ul className="am-key-row">
                {[...AREA_STEPS].reverse().map((s) => (
                  <li key={s.label}>
                    <i className="am-key-bubble" style={{ background: s.color }} /> {s.label}
                  </li>
                ))}
              </ul>
              <p className="am-key-h">Exact points, by kind</p>
              <ul className="am-key-row">
                {KIND_KEYS.filter((k) => kind === 'all' || k.groups.includes('agent')).map((k) => (
                  <li key={k.label}>
                    <i className="am-key-dot" style={{ background: k.color }} /> {k.label}
                  </li>
                ))}
              </ul>
            </div>
            <p className="meta am-note">Bigger and darker bubbles hold more leads. Area centres are approximate; dots are exact.</p>
          </div>
        </section>

        <aside className="panel am-side" aria-labelledby="am-side-h">
          {selected ? (
            <div className="am-detail" key={selected}>
              <div className="panel-head am-detail-head">
                <h2 id="am-side-h" className="panel-title">
                  {areaName(selected)}
                </h2>
                <button className="am-close" onClick={() => pick(null)} aria-label="Close area">
                  <X size={16} aria-hidden />
                </button>
              </div>
              <p className="muted panel-sub">
                {list.length} {list.length === 1 ? 'lead' : 'leads'} · {list.filter((l) => l.phone).length} with a phone · {list.filter((l) => l.status !== 'new').length} with a status
              </p>
              <ul className="am-list">
                {list
                  .slice()
                  .sort((a, b) => Number(b.status !== 'new') - Number(a.status !== 'new') || a.name.localeCompare(b.name))
                  .map((l, i) => (
                    <li key={`${l.name}-${i}`}>
                      <span className="am-dot" style={{ background: GROUP_COLOR[l.group] as string }} aria-hidden />
                      <span className="am-li-text">
                        <span className="am-li-name">{l.name}</span>
                        <span className="muted">
                          {l.type || GROUP_LABEL[l.group as Group]}
                          {l.located === 'search' ? ' · approx.' : ''}
                        </span>
                      </span>
                      {l.status !== 'new' && <span className={`ag-status ${STATUS_TONE[l.status]}`}>{STATUS_LABEL[l.status]}</span>}
                    </li>
                  ))}
              </ul>
            </div>
          ) : (
            <div className="am-detail" key="all">
              <h2 id="am-side-h" className="panel-title">
                Areas with the most leads
              </h2>
              <p className="muted panel-sub">Pick one, or click a bubble, to list its leads</p>
              <ul className="am-rank">
                {ranked.slice(0, 10).map(([id, l]) => {
                  const onb = l.filter((x) => x.status === 'onboarded').length
                  const has = l.filter((x) => x.status !== 'new' && x.status !== 'onboarded').length
                  const none = l.length - onb - has
                  return (
                    <li key={id}>
                      <button onClick={() => pick(id)} aria-label={`${areaName(id)}: ${l.length} leads, ${onb} onboarded, ${has} with a status, ${none} with no status yet`}>
                        <span className="am-rank-name">{areaName(id)}</span>
                        <strong>{l.length}</strong>
                        <ArrowRight size={14} aria-hidden />
                        <span className="am-split" aria-hidden>
                          {onb > 0 && <i className="is-onb" style={{ flexGrow: onb }} />}
                          {has > 0 && <i className="is-has" style={{ flexGrow: has }} />}
                          {none > 0 && <i className="is-none" style={{ flexGrow: none }} />}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <p className="am-split-key" aria-hidden>
                <span>
                  <i className="is-onb" /> Onboarded
                </span>
                <span>
                  <i className="is-has" /> Has a status
                </span>
                <span>
                  <i className="is-none" /> No status yet
                </span>
              </p>
              {CITYWIDE.length > 0 && (
                <p className="tnote am-city">
                  <strong>{CITYWIDE.length} more onboarded agents</strong> cover the whole city, so they have no area on the map: {CITYWIDE.map((o) => o.name).join(', ')}.
                </p>
              )}
            </div>
          )}
          <ChartSource from={AGENTS_SOURCE} detail={`read ${shortDate(AGENTS_AS_OF)}`} />
        </aside>
      </div>
    </>
  )
}
