import { useCallback, useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { Icon } from '../components/Icons'
import { Reveal } from '../components/Festive'
import { supabase } from '../lib/supabase'
import { EVENT } from '../config'

const POLL_MS = 5000
const COLORS = ['#d6b46c', '#f0dcae', '#c4142f', '#ffffff']
const normTicket = (s) => {
  const d = String(s).toUpperCase().replace(/[^0-9]/g, '')
  if (!d) return ''
  const n = parseInt(d, 10)
  return `CUS-${n < 1000 ? String(n).padStart(3, '0') : n}`
}

export default function Winners() {
  const [winners, setWinners] = useState(null)
  const [total, setTotal] = useState(0)
  const [fresh, setFresh] = useState(false)
  const [offline, setOffline] = useState(false)
  const [mine, setMine] = useState(() => localStorage.getItem('cus-my-tickets') || '')
  const lastCount = useRef(null)

  useEffect(() => { document.title = 'Live Raffle Winners · Christmas Under the Stars' }, [])

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.rpc('get_public_winners')
    if (error) { setOffline(true); return }
    setOffline(false)
    const list = data.winners || []
    if (lastCount.current !== null && list.length > lastCount.current) {
      setFresh(true)
      setTimeout(() => setFresh(false), 1300)
      confetti({ particleCount: 140, spread: 90, origin: { y: 0.35 }, colors: COLORS })
      navigator.vibrate?.(120)
    }
    lastCount.current = list.length
    setWinners(list)
    setTotal(data.total_tickets || 0)
  }, [])

  useEffect(() => {
    load()
    let id = setInterval(load, POLL_MS)
    const onVis = () => {
      clearInterval(id)
      if (!document.hidden) { load(); id = setInterval(load, POLL_MS) }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [load])

  const myTickets = mine.split(/[\s,]+/).map(normTicket).filter(Boolean)
  const myWins = (winners || []).filter((w) => myTickets.includes(w.ticket_number))
  const saveMine = (v) => { setMine(v); localStorage.setItem('cus-my-tickets', v) }

  const latest = winners?.length ? winners[winners.length - 1] : null

  return (
    <>
      <section className="page-head container">
        <span className="live-badge"><span className="live-dot" /> Live</span>
        <h1 className="mt-2">Raffle <span className="script gold-text">Winners</span></h1>
        <p className="lead">This page updates by itself. Keep it open during the live draw on {EVENT.dateLong}{EVENT.time ? ` from ${EVENT.time}` : ''}.</p>
      </section>

      <section className="narrow" style={{ paddingBottom: 60 }}>
        {offline && <div className="alert alert-error mb-2"><Icon.Alert />Connection lost. Retrying…</div>}

        {winners === null ? (
          <div className="empty-state"><div className="spinner" style={{ margin: '0 auto' }} /></div>
        ) : latest ? (
          <div className={`card spotlight-winner ${fresh ? 'fresh' : ''}`}>
            <span className="eyebrow both">Latest winner · Draw #{latest.draw_order}</span>
            <div className="num">{latest.ticket_number}</div>
            <div className="who">{latest.attendee_name}</div>
            {latest.prize && <p className="mt-1" style={{ fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase' }}>Wins: {latest.prize}</p>}
          </div>
        ) : (
          <div className="card spotlight-winner">
            <Icon.Gift width="44" height="44" style={{ color: 'var(--gold)', margin: '0 auto' }} />
            <h2 className="mt-2" style={{ fontSize: 34 }}>The draw hasn’t started yet</h2>
            <p className="muted">{total > 0 ? `${total} raffle tickets are in the draw. ` : ''}Winners will appear here automatically. No need to refresh.</p>
          </div>
        )}

        <Reveal className="card mt-3">
          <h2 style={{ fontSize: 28 }}>Did I win?</h2>
          <p className="muted small" style={{ marginTop: 6 }}>Type your ticket numbers (for example <span className="code">CUS-004, 12</span>). We’ll highlight them if they’re drawn. They’re only saved on this phone.</p>
          <div className="check-row">
            <input className="input" placeholder="Your ticket numbers" value={mine} onChange={(e) => saveMine(e.target.value)} aria-label="Your ticket numbers" />
          </div>
          {myTickets.length > 0 && (
            myWins.length ? (
              <div className="alert alert-ok mt-2"><Icon.Check /><span><b>Congratulations!</b> {myWins.map((w) => w.ticket_number).join(', ')} {myWins.length > 1 ? 'have' : 'has'} won! Go to the organisers’ desk with your ticket.</span></div>
            ) : (
              <p className="small muted mt-2">Watching {myTickets.join(', ')}. Not drawn yet. Fingers crossed! 🤞</p>
            )
          )}
        </Reveal>

        {winners?.length > 0 && (
          <div className="mt-3">
            <h2 style={{ fontSize: 28 }}>All winners ({winners.length})</h2>
            <ol className="win-list">
              {[...winners].reverse().map((w) => (
                <li key={w.draw_order} className={myTickets.includes(w.ticket_number) ? 'mine' : ''}>
                  <span className="pos">{w.draw_order}</span>
                  <span><span className="t">{w.ticket_number}</span><br /><span className="n">{w.attendee_name}</span></span>
                  <span className="p">{w.prize ? <>{w.prize}<br /></> : null}{new Date(w.drawn_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </>
  )
}
