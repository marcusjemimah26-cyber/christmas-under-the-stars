import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icons'
import { friendlyError, supabase } from '../lib/supabase'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const dest = location.state?.from || '/admin'

  useEffect(() => {
    document.title = 'Organiser login · Christmas Under the Stars'
    supabase?.auth.getSession().then(async ({ data }) => {
      if (!data.session) return
      const { data: ok } = await supabase.rpc('is_admin')
      if (ok) navigate(dest, { replace: true })
    })
  }, [navigate, dest])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!supabase) { setError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'); return }
    setBusy(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (authError) throw new Error(/invalid/i.test(authError.message) ? 'Incorrect email or password.' : authError.message)
      const { data: ok, error: adminError } = await supabase.rpc('is_admin')
      if (adminError) throw adminError
      if (!ok) {
        await supabase.auth.signOut()
        throw new Error('This account does not have organiser access.')
      }
      navigate(dest, { replace: true })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit}>
      <span className="eyebrow">Organisers only</span>
      <h1>Admin login</h1>
      <p className="muted mb-2">Manage attendees, raffle tickets and the live draw.</p>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" className="input" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <div className="alert alert-error mb-2" role="alert"><Icon.Alert />{error}</div>}
      <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? <span className="spinner" /> : <Icon.Lock />}{busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
