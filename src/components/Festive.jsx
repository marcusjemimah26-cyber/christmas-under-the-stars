import { useEffect, useRef, useState } from 'react'

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Gentle falling snow with a few golden flecks. */
export function Snowfall({ density = 1 }) {
  const ref = useRef(null)
  useEffect(() => {
    if (reducedMotion()) return
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    let w, h, dpr, raf
    let flakes = []
    const make = (initial) => ({
      x: Math.random() * w,
      y: initial ? Math.random() * h : -10,
      r: 0.8 + Math.random() * 2.4,
      vy: 0.25 + Math.random() * 0.75,
      phase: Math.random() * Math.PI * 2,
      sway: 0.3 + Math.random() * 0.8,
      gold: Math.random() < 0.22,
      a: 0.35 + Math.random() * 0.55,
    })
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.round((w < 700 ? 45 : 90) * density)
      flakes = Array.from({ length: n }, () => make(true))
    }
    const tick = (t) => {
      ctx.clearRect(0, 0, w, h)
      for (const f of flakes) {
        f.y += f.vy
        f.x += Math.sin(t / 1600 + f.phase) * f.sway * 0.35
        if (f.y > h + 10) Object.assign(f, make(false))
        ctx.beginPath()
        ctx.fillStyle = f.gold ? `rgba(240,220,174,${f.a})` : `rgba(255,255,255,${f.a * 0.85})`
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick) }
    resize()
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVis)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis) }
  }, [density])
  return <canvas ref={ref} className="snowfall" aria-hidden="true" />
}

/** Little burst of golden sparkles at a screen position. */
export function sparkleBurst(x, y, count = 14) {
  if (reducedMotion()) return
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span')
    s.className = 'burst'
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4
    const dist = 30 + Math.random() * 55
    s.style.left = `${x}px`
    s.style.top = `${y}px`
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`)
    s.style.setProperty('--dy', `${Math.sin(angle) * dist}px`)
    s.style.setProperty('--s', (0.5 + Math.random() * 0.9).toFixed(2))
    if (Math.random() < 0.3) s.classList.add('red')
    document.body.appendChild(s)
    setTimeout(() => s.remove(), 900)
  }
}

// --- Garland of lights with hanging ornaments -------------------------------
const SCALLOPS = 6 // each 200 units wide in a 1200-unit wire
const wireY = (t) => (1 - t) ** 2 * 14 + 2 * t * (1 - t) * 58 + t ** 2 * 14
const BULB_COLORS = ['red', 'gold', 'white', 'gold']
const BULBS = []
for (let k = 0; k < SCALLOPS; k++) {
  ;[0.25, 0.5, 0.75].forEach((t, j) => {
    BULBS.push({ x: ((200 * k + 200 * t) / 1200) * 100, y: wireY(t), c: BULB_COLORS[(k * 3 + j) % 4], d: ((k * 3 + j) * 0.37) % 2.4 })
  })
}
const ORNAMENTS = [
  { x: 4.5, len: 46, size: 34, c: 'red' },
  { x: 16.67, len: 92, size: 44, c: 'gold' },
  { x: 27, len: 40, size: 28, c: 'burgundy', hideSm: true },
  { x: 73, len: 52, size: 30, c: 'gold', hideSm: true },
  { x: 83.33, len: 104, size: 46, c: 'red' },
  { x: 95.5, len: 44, size: 32, c: 'gold' },
]

function Ornament({ o, i }) {
  const [swing, setSwing] = useState(0)
  const hit = (e) => {
    setSwing((s) => s + 1)
    const r = e.currentTarget.getBoundingClientRect()
    sparkleBurst(r.left + r.width / 2, r.bottom - o.size / 2)
  }
  return (
    <button
      type="button"
      className={`ornament ${o.c} ${o.hideSm ? 'hide-sm' : ''}`}
      style={{ left: `${o.x}%`, '--len': `${o.len}px`, '--size': `${o.size}px`, '--delay': `${-i * 0.7}s` }}
      onClick={hit}
      aria-label="Christmas ornament"
      tabIndex={-1}
    >
      <span key={swing} className={`ornament-swing ${swing ? 'swinging' : ''}`}>
        <span className="string" />
        <span className="cap" />
        <span className="ball" />
      </span>
    </button>
  )
}

export function Garland() {
  return (
    <div className="garland" aria-hidden="false">
      <svg className="wire" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true">
        <path
          d={`M0,14 ${Array.from({ length: SCALLOPS }, (_, k) => `Q${200 * k + 100},58 ${200 * k + 200},14`).join(' ')}`}
          fill="none" stroke="rgba(214,180,108,0.55)" strokeWidth="1.6" vectorEffect="non-scaling-stroke"
        />
      </svg>
      {BULBS.map((b, i) => (
        <span key={i} className={`bulb ${b.c} ${i % 2 ? 'hide-sm' : ''}`} style={{ left: `${b.x}%`, top: `${b.y}px`, '--d': `${b.d}s` }} />
      ))}
      {ORNAMENTS.map((o, i) => <Ornament key={i} o={o} i={i} />)}
    </div>
  )
}

/** Fade/slide children in when they scroll into view. */
export function Reveal({ children, className = '', delay = 0, as: Tag = 'div', ...rest }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) { setShown(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag ref={ref} className={`reveal ${shown ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  )
}

/** Soft spotlight that follows the pointer across a card. */
export const spotlight = {
  onPointerMove: (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
  },
}
