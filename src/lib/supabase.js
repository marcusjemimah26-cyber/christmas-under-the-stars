import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_CONFIGURED } from '../config'

export const supabase = SUPABASE_CONFIGURED
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cus-admin-auth' },
    })
  : null

export function requireSupabase() {
  if (!supabase) {
    throw new Error('The site is not connected to its database yet (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')
  }
  return supabase
}

/** Fetch every row of a query, paging past Supabase's 1000-row limit. */
export async function fetchAll(buildQuery, pageSize = 1000) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) break
  }
  return rows
}

export function friendlyError(err) {
  const msg = err?.message || String(err)
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Network problem — please check your connection and try again.'
  if (/JWT|not authori[sz]ed|42501|permission denied/i.test(msg)) return 'Your admin session has expired or you are not authorised. Please log in again.'
  return msg
}
