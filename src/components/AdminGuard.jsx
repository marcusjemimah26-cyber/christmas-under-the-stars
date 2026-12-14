import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

/** Renders children only for a signed-in user listed in public.admins. */
export default function AdminGuard({ children }) {
  const [state, setState] = useState('checking')
  const location = useLocation()

  useEffect(() => {
    if (!supabase) { setState('out'); return }
    let alive = true
    const check = async (session) => {
      if (!session) { if (alive) setState('out'); return }
      const { data, error } = await supabase.rpc('is_admin')
      if (!alive) return
      if (error || !data) { await supabase.auth.signOut(); setState('out') } else setState('in')
    }
    supabase.auth.getSession().then(({ data }) => check(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setState('out')
      else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') check(session)
    })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [])

  if (state === 'checking') {
    return <div className="empty-state"><div className="spinner" style={{ margin: '0 auto' }} /><p>Checking access…</p></div>
  }
  if (state === 'out') return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return children
}
