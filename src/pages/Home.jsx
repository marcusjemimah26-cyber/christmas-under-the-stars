import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EVENT } from '../config'
import { Icon } from '../components/Icons'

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

export default function Home() {
  const c = useCountdown(EVENT.dateISO)
  const pad = (n) => String(n).padStart(2, '0')
  useEffect(() => { document.title = `${EVENT.name} · ${EVENT.organiser} UNILAG` }, [])
  return (
    <>
      <section className="hero container">
        <span className="eyebrow both">{EVENT.organiser} · {EVENT.university} presents</span>
        <h1>
          <span className="line1">CHRISTMAS</span>
          <span className="line2 script gold-text">Under the Stars</span>
        </h1>
        <div className="date-line">
          <span>{EVENT.dateLong}</span>
          {EVENT.time && (<><span className="dot" /><span>{EVENT.time}</span></>)}
          {EVENT.venue && (<><span className="dot" /><span>{EVENT.venue}</span></>)}
        </div>

        {c.done ? (
          <p className="lead" style={{ margin: '30px auto 0' }}>The night is here. See you under the stars.</p>
        ) : (
          <div className="countdown" aria-label="Countdown to the event">
            <div><b>{c.d}</b><span>Days</span></div>
            <div><b>{pad(c.h)}</b><span>Hours</span></div>
            <div><b>{pad(c.m)}</b><span>Mins</span></div>
            <div><b>{pad(c.s)}</b><span>Secs</span></div>
          </div>
        )}

        <div className="hero-ctas">
          <Link to="/ill-be-there" className="btn btn-primary btn-lg"><Icon.Camera />I'll Be There!</Link>
          <Link to="/raffle" className="btn btn-gold btn-lg"><Icon.Ticket />Get My Raffle Tickets</Link>
        </div>
      </section>

      <section className="features container">
        <article className="card feature">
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
        </article>
        <article className="card feature">
          <Icon.Ticket className="feature-art" />
          <span className="eyebrow">Bought raffle tickets?</span>
          <h2>Get Your Raffle Tickets</h2>
          <p className="muted">Collect your numbered digital raffle tickets, each with its own QR code, ready for the live draw on the night.</p>
          <ol>
            <li>Enter your full name and attendee code</li>
            <li>We check them against verified payments</li>
            <li>Download your tickets as images or one PDF</li>
          </ol>
          <p className="privacy"><Icon.Lock />Your tickets are permanently assigned to you. Coming back later shows the same numbers.</p>
          <Link to="/raffle" className="btn btn-gold">Get my tickets <Icon.Arrow /></Link>
        </article>
      </section>
    </>
  )
}
