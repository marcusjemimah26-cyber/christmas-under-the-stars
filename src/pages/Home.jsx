import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EVENT } from '../config'
import { Icon } from '../components/Icons'
import { Garland, Reveal, sparkleBurst, spotlight } from '../components/Festive'

function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const diff = Math.max(0, new Date(target).getTime() - now)
  return {
    done: diff === 0,
    d: Math.floor(diff / 864e5),
    h: Math.floor((diff / 36e5) % 24),
    m: Math.floor((diff / 6e4) % 60),
    s: Math.floor((diff / 1e3) % 60),
  }
}

const pad = (n) => String(n).padStart(2, '0')
function Unit({ value, label }) {
  return (
    <div onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 10) }}>
      <b key={value} className="flip">{value}</b><span>{label}</span>
    </div>
  )
}

export default function Home() {
  const c = useCountdown(EVENT.dateISO)
  const [copied, setCopied] = useState(false)
  useEffect(() => { document.title = `${EVENT.name} · ${EVENT.organiser} UNILAG` }, [])

  const share = async () => {
    const data = { title: EVENT.name, text: `${EVENT.name} · ${EVENT.dateLong}${EVENT.time ? `, ${EVENT.time}` : ''}`, url: window.location.origin }
    try {
      if (navigator.share) await navigator.share(data)
      else { await navigator.clipboard.writeText(data.url); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    } catch { /* cancelled */ }
  }

  const ended = Date.now() > new Date(EVENT.dateISO).getTime() + 8 * 36e5

  return (
    <>
      <section className="hero">
        <Garland />
        <div className="container">
          {EVENT.logo && (
            <div><span className="hero-logo"><img src={EVENT.logo} alt="Cell Biology & Genetics Students' Association logo" /></span></div>
          )}
          <span className="eyebrow both">{EVENT.organiser} · {EVENT.university} presents</span>
          <h1 onClick={(e) => sparkleBurst(e.clientX, e.clientY)}>
            <span className="line1">CHRISTMAS</span>
            <span className="line2 script gold-text">Under the Stars</span>
          </h1>
          <div className="date-line">
            <span>{EVENT.dateLong}</span>
            {EVENT.time && (<><span className="dot" /><span>{EVENT.time}</span></>)}
            {EVENT.venue && (<><span className="dot" /><span>{EVENT.venue}</span></>)}
          </div>

          {c.done ? (
            <p className="lead" style={{ margin: '30px auto 0' }}>
              {ended ? 'Thank you for celebrating with us under the stars!' : 'It’s happening now. See you under the stars!'}
            </p>
          ) : (
            <div className="countdown" aria-label="Countdown to the event">
              <Unit value={c.d} label="Days" />
              <Unit value={pad(c.h)} label="Hours" />
              <Unit value={pad(c.m)} label="Mins" />
              <Unit value={pad(c.s)} label="Secs" />
            </div>
          )}

          <div className="hero-ctas">
            <Link to="/ill-be-there" className="btn btn-primary btn-lg"><Icon.Camera />I'll Be There!</Link>
            <Link to="/raffle" className="btn btn-gold btn-lg"><Icon.Ticket />Get My Raffle Tickets</Link>
          </div>
          <button className="btn btn-ghost btn-sm mt-2" onClick={share}><Icon.Share />{copied ? 'Link copied!' : 'Share this event'}</button>
        </div>
      </section>

      <section className="features container">
        <Reveal className="card feature spot" {...spotlight}>
          <Icon.Camera className="feature-art" />
          <span className="eyebrow">Show you're coming</span>
          <h2>I'll Be There!</h2>
          <p className="muted">Put your photo in the official event frame and share it on your WhatsApp Status or Instagram Story.</p>
          <ol>
            <li>Upload a photo from your phone or computer</li>
            <li>Drag and zoom to get it just right</li>
            <li>Download a 1080 × 1920 graphic and post it</li>
          </ol>
          <p className="privacy"><Icon.Shield />Your photo stays on your device. It is never uploaded or stored.</p>
          <Link to="/ill-be-there" className="btn btn-primary">Create my picture <Icon.Arrow /></Link>
        </Reveal>
        <Reveal className="card feature spot" delay={120} {...spotlight}>
          <Icon.Ticket className="feature-art" />
          <span className="eyebrow">Bought raffle tickets?</span>
          <h2>Get Your Raffle Tickets</h2>
          <p className="muted">Collect your numbered digital raffle tickets, each with its own QR code, ready for the live draw on the night.</p>
          <ol>
            <li>Type your full name</li>
            <li>We check them against verified payments</li>
            <li>Download your tickets as images or one PDF</li>
          </ol>
          <p className="privacy"><Icon.Lock />Your tickets are permanently assigned to you. Coming back later shows the same numbers.</p>
          <Link to="/raffle" className="btn btn-gold">Get my tickets <Icon.Arrow /></Link>
        </Reveal>
      </section>

      <section className="container">
        <Reveal className="card spot live-strip" {...spotlight}>
          <div>
            <span className="eyebrow"><span className="live-dot" /> &nbsp;On the night</span>
            <h2 className="mt-1">Follow the live raffle draw</h2>
            <p className="muted" style={{ margin: '6px 0 0' }}>Winners appear on your phone as they’re drawn. Check if your ticket wins!</p>
          </div>
          <Link to="/winners" className="btn btn-primary"><Icon.Gift />See the winners</Link>
        </Reveal>
      </section>
    </>
  )
}
