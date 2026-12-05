/* The login's left panel: "the heartbeat". Decorative only (aria-hidden); the words below the orbit are the content.
   Layers, back to front:
   1. Ground: two soft glows drift, and a light band sweeps diagonally over the grid (transform only).
   2. Orbit: rings draw in once; the seven team nodes turn once a minute (labels counter-turn to stay upright);
      the dashed inner ring turns the other way, slower.
   3. Packets: small lights travel from a team to the core along curved paths (Web Animations API, transform + opacity).
   4. Core: a double beat (lub-dub) every 1.6s, each beat sending out a ripple.
   5. ECG: a heartbeat line between the orbit and the headline, drawn on the same 1.6s clock as the core.
   Everything stops for prefers-reduced-motion, and pauses while the tab is hidden. */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Activity } from 'lucide-react'
import './login-hero.css'

const R = 38 // node orbit radius, % of the orbit square
const CORE_EDGE = 13 // where packets land, % of the orbit square
const NODE_DELAYS = [0, 80, 155, 225, 290, 350, 405] // ms, gaps shrink so the ring closes like a wave

type Pt = [number, number]
const polar = (deg: number, r: number): Pt => [50 + r * Math.cos((deg * Math.PI) / 180), 50 + r * Math.sin((deg * Math.PI) / 180)]

// one curved path per team: from the node to the edge of the core, bowing to one side
function curve(deg: number, i: number) {
  const p0 = polar(deg, R)
  const p2 = polar(deg, CORE_EDGE)
  const bend = i % 2 ? 9 : -9
  const mid = polar(deg, (R + CORE_EDGE) / 2)
  const rad = ((deg + 90) * Math.PI) / 180
  const c: Pt = [mid[0] + bend * Math.cos(rad), mid[1] + bend * Math.sin(rad)]
  const at = (t: number): Pt => [
    (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0],
    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1],
  ]
  return { d: `M${p0[0].toFixed(2)} ${p0[1].toFixed(2)} Q${c[0].toFixed(2)} ${c[1].toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`, at }
}

// ECG trace in a 1000x100 box: two beats. The R peaks sit at 28.63 and 70.80 of pathLength 100,
// 42.17 apart; the head travels 126.5 units per 4.8s (three beats), so a peak passes every 1.6s.
function beat(x: number) {
  return `L${x} 60 L${x + 12} 52 L${x + 24} 60 L${x + 40} 60 L${x + 46} 68 L${x + 56} 8 L${x + 66} 78 L${x + 74} 60 L${x + 100} 60 L${x + 120} 48 L${x + 140} 60`
}
const ECG = `M0 60 ${beat(250)} ${beat(650)} L1000 60`

export default function LoginHero({ teams }: { teams: string[] }) {
  const packets = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLSpanElement>(null)
  const halos = useRef<(HTMLSpanElement | null)[]>([])
  const [hot, setHot] = useState(-1)
  const [paused, setPaused] = useState(false)

  const angles = teams.map((_, i) => (360 / teams.length) * i - 90)
  const paths = angles.map((a, i) => curve(a, i))

  // pause everything while the tab is hidden
  useEffect(() => {
    const on = () => setPaused(document.hidden)
    on()
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  // packets: 2-3 in flight, from a random team into the core
  useEffect(() => {
    const layer = packets.current
    if (!layer) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const narrow = window.matchMedia('(max-width: 960px)')
    const live = new Set<Animation>()
    let timer = 0
    let last = -1

    const send = () => {
      if (!document.hidden && !calm.matches && !narrow.matches) {
        let i = Math.floor(Math.random() * paths.length)
        if (i === last) i = (i + 1) % paths.length
        last = i
        const el = document.createElement('div')
        el.className = 'hero-packet'
        el.appendChild(document.createElement('i'))
        layer.appendChild(el)
        const frames: Keyframe[] = []
        for (let k = 0; k <= 14; k++) {
          const t = k / 14
          const [x, y] = paths[i].at(t)
          frames.push({ transform: `translate(${x}%, ${y}%)`, opacity: t < 0.12 ? t / 0.12 : t > 0.86 ? (1 - t) / 0.14 : 1 })
        }
        const run = el.animate(frames, { duration: 1700 + Math.random() * 500, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' })
        live.add(run)
        halos.current[i]?.animate(
          [
            { opacity: 0, transform: 'scale(1)' },
            { opacity: 0.8, transform: 'scale(1.6)', offset: 0.3 },
            { opacity: 0, transform: 'scale(2.3)' },
          ],
          { duration: 700, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        )
        run.onfinish = () => {
          live.delete(run)
          el.remove()
          glow.current?.animate([{ opacity: 0 }, { opacity: 0.6, offset: 0.2 }, { opacity: 0 }], { duration: 800, easing: 'ease-out' })
        }
      }
      timer = window.setTimeout(send, 550 + Math.random() * 450)
    }

    const vis = () => live.forEach((a) => (document.hidden ? a.pause() : a.play()))
    document.addEventListener('visibilitychange', vis)
    timer = window.setTimeout(send, 1600) // after the entrance has settled
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', vis)
      live.forEach((a) => a.cancel())
      layer.replaceChildren()
    }
    // paths are derived from teams, which never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`login-stage hero${paused ? ' is-paused' : ''}`}>
      <div className="hero-ground" aria-hidden>
        <span className="hero-glow is-a" />
        <span className="hero-glow is-b" />
        <span className="hero-sweep">
          <span className="hero-sweep-grid" />
        </span>
      </div>

      <div className="hero-orbit" aria-hidden>
        <svg className="hero-rings" viewBox="0 0 100 100">
          <circle className="hero-ring is-outer" cx="50" cy="50" r="47" pathLength={1} transform="rotate(-90 50 50)" />
          <circle className="hero-ring is-main" cx="50" cy="50" r={R} pathLength={1} transform="rotate(-90 50 50)" />
        </svg>
        <svg className="hero-dash" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="24" />
        </svg>

        <div className="hero-spin">
          <svg className="hero-paths" viewBox="0 0 100 100">
            {paths.map((p, i) => (
              <path key={teams[i]} d={p.d} className={hot === i ? 'is-hot' : undefined} />
            ))}
          </svg>
          <div ref={packets} className="hero-packets" />
          {teams.map((t, i) => {
            const [x, y] = polar(angles[i], R)
            return (
              <span
                key={t}
                className="hero-node"
                style={{ left: `${x}%`, top: `${y}%`, '--d': `${320 + NODE_DELAYS[i]}ms` } as CSSProperties}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHot(i)}
                onPointerLeave={() => setHot(-1)}
              >
                <span className="hero-node-turn">
                  <span className="hero-node-pop">
                    <span className="hero-halo" ref={(el) => void (halos.current[i] = el)} />
                    <i className="hero-dot" />
                    <b>{t}</b>
                  </span>
                </span>
              </span>
            )
          })}
        </div>

        <span className="hero-core">
          <span className="hero-core-glow" ref={glow} />
          <span className="hero-ripple" />
          <span className="hero-ripple is-dub" />
          <span className="hero-core-face">
            <Activity strokeWidth={2.25} />
          </span>
        </span>
      </div>

      <div className="hero-ecg" aria-hidden>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <path className="hero-ecg-base" d={ECG} pathLength={100} />
          <path className="hero-ecg-trace is-tail" d={ECG} pathLength={100} />
          <path className="hero-ecg-trace is-mid" d={ECG} pathLength={100} />
          <path className="hero-ecg-trace is-head" d={ECG} pathLength={100} />
        </svg>
      </div>

      <div className="login-pitch">
        <p className="login-kicker hero-in" style={{ '--d': '760ms' } as CSSProperties}>
          Konu Pulse
        </p>
        <p className="login-big">
          <span className="hero-line" style={{ '--d': '820ms' } as CSSProperties}>
            Every team.
          </span>
          <span className="hero-line" style={{ '--d': '900ms' } as CSSProperties}>
            One heartbeat.
          </span>
        </p>
        <p className="login-small hero-in" style={{ '--d': '1020ms' } as CSSProperties}>
          Leads, ads, deals, data and maps, read live from where your teams already work.
        </p>
      </div>
    </div>
  )
}
