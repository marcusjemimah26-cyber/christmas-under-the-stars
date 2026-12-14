import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import confetti from 'canvas-confetti'
import { Icon } from '../components/Icons'
import Starfield from '../components/Starfield'
import { fetchAll, friendlyError, supabase } from '../lib/supabase'

const MIN_SPIN_MS = 4200
const SLOWDOWN = [70, 80, 95, 110, 130, 155, 185, 220, 265, 320, 390, 480, 600]
const COLORS = ['#d6b46c', '#f0dcae', '#c4142f', '#ffffff', '#e0243f']

function celebrate() {
  const end = Date.now() + 2200
  confetti({ particleCount: 160, spread: 100, startVelocity: 55, origin: { y: 0.45 }, colors: COLORS, scalar: 1.1 })
  ;(function frame() {
    confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: COLORS })
    confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: COLORS })
    if (Date.now() < end) requestAnimationFrame(frame)
  })()
}

export default function RaffleDraw() {
  const [eligible, setEligible] = useState([]) // [{id, ticket_number, name}]
  const [winners, setWinners] = useState([])
  const [loading, setLoading] = useState(true)
  const [phase, setPhase] = useState('idle') // idle | rolling | revealed
  const [display, setDisplay] = useState({ number: 'CUS-···', name: '' })
  const [tickKey, setTickKey] = useState(0)
  const [current, setCurrent] = useState(null)
  const [prize, setPrize] = useState('')
  const [error, setError] = useState('')
  const timer = useRef(null)
  const phaseRef = useRef('idle')

  useEffect(() => { document.title = 'Live Raffle Draw · Christmas Under the Stars' }, [])

  const load = useCallback(async () => {
    try {
      const [tickets, w] = await Promise.all([
        fetchAll(() => supabase.from('tickets').select('id, ticket_number, seq, attendee:attendees(full_name)').order('seq')),
        fetchAll(() => supabase.from('winners').select('*').order('draw_order')),
      ])
      const won = new Set(w.map((x) => x.ticket_id))
      setEligible(tickets.filter((t) => !won.has(t.id)).map((t) => ({ id: t.id, ticket_number: t.ticket_number, name: t.attendee?.full_name ?? '' })))
      setWinners(w)
      setError('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => () => clearTimeout(timer.current), [])

  const setPhaseBoth = (p) => { phaseRef.current = p; setPhase(p) }

  const draw = useCallback(async () => {
    if (phaseRef.current === 'rolling') return
    if (eligible.length === 0) { setError('There are no eligible tickets left to draw.'); return }
    setError('')
    setCurrent(null)
    setPhaseBoth('rolling')

    const pool = eligible
    const show = (t) => { setDisplay({ number: t.ticket_number, name: t.name }); setTickKey((k) => k + 1) }
    const randomFromPool = () => pool[Math.floor(Math.random() * pool.length)] // visual only

    // The winner is chosen on the server with a cryptographically secure RNG.
    let result = null
    let failed = null
    const request = supabase.rpc('draw_winner', { p_prize: prize.trim() || null })
      .then(({ data, error: err }) => {
        if (err) throw err
        if (!data?.ok) throw new Error(data?.error === 'no_eligible_tickets' ? 'There are no eligible tickets left to draw.' : 'The draw failed. Please try again.')
        result = data.winner
      })
      .catch((e) => { failed = e })

    const started = Date.now()
    const fast = () => {
      if (failed) {
        setPhaseBoth('idle')
        setDisplay({ number: 'CUS-···', name: '' })
        setError(friendlyError(failed))
        return
      }
      if (result && Date.now() - started >= MIN_SPIN_MS) { slow(0); return }
      show(randomFromPool())
      timer.current = setTimeout(fast, 55)
    }
    const slow = (i) => {
      if (i < SLOWDOWN.length) {
        show(randomFromPool())
        timer.current = setTimeout(() => slow(i + 1), SLOWDOWN[i])
        return
      }
      setDisplay({ number: result.ticket_number, name: result.attendee_name })
      setCurrent(result)
      setPhaseBoth('revealed')
      celebrate()
      setWinners((w) => [...w, result])
      setEligible((list) => list.filter((t) => t.id !== result.ticket_id))
    }
    fast()
    await request
  }, [eligible, prize])

  // Space / Enter to draw (when not typing)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); draw() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draw])

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }

  return (
    <div className="draw-page">
      <Starfield count={110} seed={99} />
      <section className="draw-stage">
        <div className="draw-topbar">
          <Link to="/admin" className="btn btn-sm btn-ghost"><Icon.Back />Dashboard</Link>
          <div className="btn-row" style={{ gap: 8 }}>
            <button className="btn btn-sm btn-ghost" onClick={() => { setLoading(true); load() }} disabled={phase === 'rolling'} title="Reload tickets"><Icon.Refresh /></button>
            <button className="btn btn-sm btn-ghost" onClick={fullscreen}><Icon.Fullscreen />Full screen</button>
          </div>
        </div>

        <div className="draw-title">
          <div className="caps">CHRISTMAS</div>
          <div className="script gold-text">Under the Stars</div>
          <div className="eyebrow both mt-1">Live Raffle Draw</div>
        </div>

        <div className="eligible-pill" aria-live="polite">
          <b>{loading ? '…' : eligible.length}</b> eligible ticket{eligible.length === 1 ? '' : 's'}
        </div>

        <div className={`reel ${phase}`}>
          {phase === 'revealed' ? <div className="winner-banner">We have a winner!</div> : (
            <div className="reel-label">{phase === 'rolling' ? 'Drawing…' : 'Ready to draw'}</div>
          )}
          <div key={phase === 'revealed' ? 'win' : tickKey} className={`reel-number ${phase === 'rolling' ? 'tick' : ''}`}>
            {display.number}
          </div>
          <div className="reel-name">{phase === 'idle' ? '' : display.name}</div>
          {phase === 'revealed' && current?.prize && <div className="reel-prize">Wins: {current.prize}</div>}
        </div>

        <div className="draw-controls">
          <input className="input prize-input" placeholder="Prize for this draw (optional)" value={prize}
            onChange={(e) => setPrize(e.target.value)} maxLength={80} disabled={phase === 'rolling'} aria-label="Prize" />
          <button className="btn btn-primary btn-lg draw-btn" onClick={draw} disabled={phase === 'rolling' || loading || eligible.length === 0}>
            {phase === 'rolling' ? 'DRAWING…' : phase === 'revealed' ? 'DRAW ANOTHER WINNER' : 'DRAW WINNER'}
          </button>
          {error && <div className="alert alert-error"><Icon.Alert />{error}</div>}
          {!loading && eligible.length === 0 && !error && <p className="muted">No eligible tickets. Tickets appear here once attendees generate them.</p>}
          <span className="kbd">Press <kbd>Space</kbd> to draw · guests can follow along at <b style={{ color: 'var(--gold-light)' }}>{window.location.host}/winners</b></span>
        </div>
      </section>

      <aside className="history">
        <h2>Winners</h2>
        {winners.length === 0 ? <p className="muted">No winners drawn yet.</p> : (
          <ol>
            {[...winners].reverse().map((w) => (
              <li key={w.id}>
                <span className="pos">{w.draw_order}</span>
                <span className="t">{w.ticket_number}</span>
                <span className="n">{w.attendee_name}</span>
                <span className="p">{w.prize ? `${w.prize} · ` : ''}{new Date(w.drawn_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  )
}
