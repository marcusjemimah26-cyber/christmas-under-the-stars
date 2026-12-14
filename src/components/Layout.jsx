import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { EVENT } from '../config'
import { Icon } from './Icons'
import Starfield from './Starfield'
import { Snowfall } from './Festive'

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label={`${EVENT.name} home`}>
      {EVENT.logo ? (
        <span className="brand-logo"><img src={EVENT.logo} alt="CBGSA logo" /></span>
      ) : (
        <span className="brand-mark"><Icon.Star width="16" height="16" /></span>
      )}
      <span className="brand-text">
        <strong>Under the Stars</strong>
        <span>{EVENT.organiser} · UNILAG</span>
      </span>
    </Link>
  )
}

export default function Layout() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const isAdmin = pathname.startsWith('/admin')
  return (
    <div className={`app ${isAdmin ? '' : 'has-mobile-nav'}`}>
      <Starfield />
      {!isAdmin && <Snowfall />}
      <header className="site-header">
        <div className="container">
          <Brand />
          <nav className="nav" aria-label="Main">
            {isAdmin ? (
              <>
                <NavLink to="/admin" end>Dashboard</NavLink>
                <NavLink to="/admin/draw">Live Draw</NavLink>
                <NavLink to="/">Public site</NavLink>
              </>
            ) : (
              <>
                <NavLink to="/" end>Home</NavLink>
                <NavLink to="/ill-be-there">I'll Be There!</NavLink>
                <NavLink to="/raffle">Raffle Tickets</NavLink>
                <NavLink to="/winners">Winners</NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">
          <span>{EVENT.name} · {EVENT.organiserFull}, {EVENT.university}</span>
          <span>{EVENT.dateLong} · <Link to="/admin/login">Organiser login</Link></span>
        </div>
      </footer>
      {!isAdmin && (
        <nav className="mobile-nav" aria-label="Main (mobile)">
          <NavLink to="/" end><Icon.Home />Home</NavLink>
          <NavLink to="/ill-be-there"><Icon.Camera />My Picture</NavLink>
          <NavLink to="/raffle"><Icon.Ticket />Raffle</NavLink>
          <NavLink to="/winners"><Icon.Gift />Winners</NavLink>
        </nav>
      )}
    </div>
  )
}
