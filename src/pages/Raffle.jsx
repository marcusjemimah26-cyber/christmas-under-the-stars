import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icons'
import TicketGallery from '../components/TicketGallery'
import { friendlyError, supabase } from '../lib/supabase'

const SESSION_KEY = 'cus-raffle-lookup'

const ERRORS = {
  not_found: "We couldn't find a verified purchase matching that name and code. Please enter your full name as registered with the CBGSA team and the attendee code you were given.",
  rate_limited: 'Too many unsuccessful attempts. For security, please wait 15 minutes before trying again.',
  invalid_input: 'Please enter both your full name and your attendee code.',
}

export default function Raffle() {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attendee, setAttendee] = useState(null)
  const restored = useRef(false)

  useEffect(() => { document.title = 'Get Your Raffle Tickets · Christmas Under the Stars' }, [])

  const lookup = async (fullName, attendeeCode) => {
    setError('')
    if (!supabase) { setError('The raffle system is not connected yet. Please check back soon.'); return }
    if (fullName.trim().length < 2 || attendeeCode.trim().length < 4) { setError(ERRORS.invalid_input); return }
    setBusy(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('claim_tickets', { p_full_name: fullName, p_code: attendeeCode })
      if (rpcError) throw rpcError
      if (!data?.ok) {
        setError(ERRORS[data?.error] || 'Something went wrong. Please try again.')
        sessionStorage.removeItem(SESSION_KEY)
        return
      }
      setAttendee(data.attendee)
      // Keep the lookup for this tab only so a refresh shows the same tickets (it never creates new ones).
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ n: fullName, c: attendeeCode }))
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
      if (saved?.n && saved?.c) { setName(saved.n); setCode(saved.c); lookup(saved.n, saved.c) }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signOut = () => {
    sessionStorage.removeItem(SESSION_KEY)
    setAttendee(null)
    setName('')
    setCode('')
  }

  return (
    <>
      <section className="page-head container">
        <span className="eyebrow both">Raffle</span>
        <h1>Get Your <span className="script gold-text">Raffle Tickets</span></h1>
        {!attendee && <p className="lead">Enter your full name and the attendee code you received after your payment was verified.</p>}
      </section>

      <section className="narrow" style={{ paddingBottom: 60 }}>
        {!attendee ? (
          <form className="card" onSubmit={(e) => { e.preventDefault(); lookup(name, code) }} noValidate>
            <div className="field">
              <label htmlFor="fullname">Full name</label>
              <input id="fullname" className="input" autoComplete="name" placeholder="As registered, e.g. Adaeze Okafor"
                value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
            </div>
            <div className="field">
              <label htmlFor="code">Attendee code</label>
              <input id="code" className="input code" style={{ fontSize: 18, textTransform: 'uppercase' }} autoComplete="off" autoCapitalize="characters" spellCheck="false"
                placeholder="e.g. CBG-7K4M9P" value={code} onChange={(e) => setCode(e.target.value)} maxLength={30} required />
              <span className="hint">Your unique code was sent to you by the CBGSA team. Lost it? Contact the organisers.</span>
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
                <TicketGallery name={attendee.full_name} tickets={attendee.tickets} />
              </>
            )}
          </div>
        )}
      </section>
    </>
  )
}
