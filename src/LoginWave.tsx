/* The login's voice wave: soft lobes and fine lines flowing sideways, like an assistant listening. Decorative.
   It swells on the core's beat by reading the core animation's own clock, so the two can't drift apart, and it
   runs taller while the sign-in is being checked. One still frame for prefers-reduced-motion. */
import { useEffect, useRef } from 'react'

const BEAT = 1600 // ms, --beat in login-hero.css

// f: waves across the strip, v: flow in turns a second, a: height, c: colour (rgb)
const LOBES = [
  { f: 1.15, v: 0.2, a: 0.95, c: '255 92 140', o: 0.42 },
  { f: 1.55, v: -0.26, a: 0.78, c: '255 176 150', o: 0.34 },
  { f: 2.05, v: 0.33, a: 0.6, c: '255 235 242', o: 0.32 },
]
const LINES = [
  { f: 1.6, v: 0.3, a: 1, o: 0.95, w: 2 },
  { f: 1.6, v: 0.3, a: 0.62, o: 0.4, w: 1.25 },
  { f: 1.6, v: 0.3, a: 0.3, o: 0.28, w: 1 },
  { f: 1.6, v: 0.3, a: -0.42, o: 0.24, w: 1 },
]

const hump = (p: number, at: number, w: number) => Math.exp(-(((p - at) / w) ** 2))
// the same two peaks as @keyframes hero-lubdub: 10% and 30% of the beat
const swell = (ms: number) => {
  if (ms < 0) return 0
  const p = (ms % BEAT) / BEAT
  return hump(p, 0.12, 0.08) + 0.62 * hump(p, 0.33, 0.1)
}
// full height in the middle, flat at both ends
const taper = (x: number) => (4 / (4 + (x * 2.1) ** 4)) ** 3

export default function LoginWave({ core, busy }: { core: { current: HTMLElement | null }; busy: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const awake = useRef(busy)
  useEffect(() => {
    awake.current = busy
  }, [busy])

  useEffect(() => {
    const el = canvas.current
    const g = el?.getContext('2d')
    if (!el || !g) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let w = 0
    let h = 0
    let raf = 0
    let last = 0
    let t = 0.6 // seconds of flow
    let level = 0

    const draw = () => {
      g.clearRect(0, 0, w, h)
      const mid = h / 2
      const reach = (h / 2 - 3) * level
      const y = (x: number, f: number, v: number, a: number) => Math.sin(((x / 2) * f + t * v) * Math.PI * 2) * a * reach * taper(x)
      const step = 4 / w // two pixels at a time, x runs -1..1
      g.globalCompositeOperation = 'lighter'
      for (const l of LOBES) {
        g.beginPath()
        g.moveTo(0, mid)
        for (let x = -1; x <= 1; x += step) g.lineTo(((x + 1) / 2) * w, mid - Math.abs(y(x, l.f, l.v, l.a)))
        for (let x = 1; x >= -1; x -= step) g.lineTo(((x + 1) / 2) * w, mid + Math.abs(y(x, l.f, l.v, l.a)))
        g.fillStyle = `rgb(${l.c} / ${l.o})`
        g.fill()
      }
      g.globalCompositeOperation = 'source-over'
      for (const l of LINES) {
        g.beginPath()
        for (let x = -1; x <= 1; x += step) g.lineTo(((x + 1) / 2) * w, mid - y(x, l.f, l.v, l.a))
        g.strokeStyle = `rgb(255 255 255 / ${l.o})`
        g.lineWidth = l.w
        g.stroke()
      }
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      const beat = core.current?.getAnimations()[0]
      const ms = beat ? Number(beat.currentTime) - Number(beat.effect?.getTiming().delay ?? 0) : -1
      const want = awake.current ? 0.72 + 0.28 * swell(ms) : 0.36 + 0.64 * swell(ms)
      level += (want - level) * (1 - Math.exp(-dt * 16)) // follows the beat without a corner in it
      t += dt * (awake.current ? 1.8 : 1)
      draw()
      raf = requestAnimationFrame(tick)
    }

    const run = () => {
      cancelAnimationFrame(raf)
      if (calm.matches) {
        level = 0.7
        draw()
      } else {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }
    const fit = new ResizeObserver(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = el.clientWidth
      h = el.clientHeight
      if (!w || !h) return
      el.width = Math.round(w * dpr)
      el.height = Math.round(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      run()
    })
    fit.observe(el)
    calm.addEventListener('change', run)
    return () => {
      cancelAnimationFrame(raf)
      fit.disconnect()
      calm.removeEventListener('change', run)
    }
  }, [core])

  return (
    <div className="hero-wave" aria-hidden>
      <canvas ref={canvas} />
    </div>
  )
}
