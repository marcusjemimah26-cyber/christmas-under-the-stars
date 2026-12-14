import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import confetti from 'canvas-confetti'
import { Icon } from '../components/Icons'
import TicketGallery from '../components/TicketGallery'
import { friendlyError, supabase } from '../lib/supabase'

const SESSION_KEY = 'cus-raffle-lookup'

const ERRORS = {
  not_found: "We couldn't find a verified raffle purchase under that name. Please type your full name exactly as you gave it when you paid. If it still doesn't work, please see the CBGSA team.",
  ambiguous: 'More than one person has that name. Please add your middle name, or see the CBGSA team at the event and they will give you your tickets.',
  need_full_name: 'Please type your full name (first name and surname).',
  rate_limited: 'Too many unsuccessful attempts. Please wait 15 minutes and try again.',
  invalid_input: 'Please type your full name.',
}

export default function Raffle() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attendee, setAttendee] = useState(null)
  const restored = useRef(false)

  useEffect(() => { document.title = 'Get Your Raffle Tickets · Christmas Under the Stars' }, [])

  const lookup = async (fullName) => {
    setError('')
    if (!supabase) { setError('The raffle system is not connected yet. Please check back soon.'); return }
    if (fullName.trim().split(/\s+/).length < 2) { setError(ERRORS.need_full_name); return }
    setBusy(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('claim_tickets_by_name', { p_full_name: fullName })
      if (rpcError) throw rpcError
      if (!data?.ok) {
        setError(ERRORS[data?.error] || 'Something went wrong. Please try again.')
        sessionStorage.removeItem(SESSION_KEY)
        return
      }
      setAttendee(data.attendee)
      const nums = data.attendee.tickets.map((t) => t.ticket_number)
      if (nums.length) {
        localStorage.setItem('cus-my-tickets', nums.join(', '))
        if (!restored.current || data.newly_generated > 0 || !sessionStorage.getItem(SESSION_KEY)) {
          confetti({ particleCount: 120, spread: 85, origin: { y: 0.35 }, colors: ['#d6b46c', '#f0dcae', '#c4142f', '#ffffff'] })
        }
      }
      // Keep the lookup for this tab only so a refresh shows the same tickets (it never creates new ones).
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ n: fullName }))
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (restored.current) return
    restored.current = true
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
      if (saved?.n) { setName(saved.n); lookup(saved.n) }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signOut = () => {
    sessionStorage.removeItem(SESSION_KEY)
    setAttendee(null)
    setName('')
  }

  return (
    <>
      <section className="page-head container">
        <span className="eyebrow both">Raffle</span>
        <h1>Get Your <span className="script gold-text">Raffle Tickets</span></h1>
        {!attendee && <p className="lead">Type your full name, as you gave it when you paid, to get your raffle tickets.</p>}
      </section>

      <section className="narrow" style={{ paddingBottom: 60 }}>
        {!attendee ? (
          <form className="card" onSubmit={(e) => { e.preventDefault(); lookup(name) }} noValidate>
            <div className="field">
              <label htmlFor="fullname">Full name</label>
              <input id="fullname" className="input" autoComplete="name" placeholder="e.g. Adaeze Okafor"
                value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
            </div>
            {error && <div className="alert alert-error mb-2" role="alert"><Icon.Alert />{error}</div>}
            <button className="btn btn-gold btn-lg btn-block" disabled={busy}>
              {busy ? <span className="spinner" /> : <Icon.Ticket />}{busy ? 'Checking…' : 'Get My Tickets'}
            </button>
            <p className="privacy mt-2"><Icon.Lock />Tickets are generated once and permanently assigned to you. Checking again will always show the same numbers.</p>
          </form>
        ) : (
          <div className="card welcome">
            <div className="flex between items-center wrap gap-2">
              <div>
                <span className="eyebrow">Verified</span>
                <h2 className="mt-1">Welcome, {attendee.full_name.split(' ')[0]}!</h2>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={signOut}><Icon.Logout />Not you?</button>
            </div>
            {attendee.tickets_purchased === 0 ? (
              <div className="alert alert-info mt-3"><Icon.Alert />There are no raffle tickets on your record yet. If you've paid, please contact the CBGSA team to have your payment verified.</div>
            ) : (
              <>
                <p className="muted mt-2">
                  You have <strong style={{ color: 'var(--gold-light)' }}>{attendee.tickets.length} raffle ticket{attendee.tickets.length === 1 ? '' : 's'}</strong>.
                  {' '}Save them, as you'll need your ticket if your number is called at the live draw.
                </p>
                <div className="alert alert-info mt-2"><Icon.Gift /><span>On the night, follow the draw live on the <Link to="/winners">Winners page</Link>. Your tickets will be highlighted if they win.</span></div>
                <TicketGallery name={attendee.full_name} tickets={attendee.tickets} />
              </>
            )}
          </div>
        )}
      </section>
    </>
  )
}
