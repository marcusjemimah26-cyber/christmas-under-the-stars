// LOCAL TESTING ONLY. A tiny stand-in for Supabase's gateway:
//  /rest/v1/*  -> proxied to a local PostgREST (the same engine Supabase uses)
//  /auth/v1/*  -> minimal password login issuing HS256 JWTs
import http from 'node:http'
import crypto from 'node:crypto'

const SECRET = process.env.JWT_SECRET
const PGRST = process.env.PGRST_URL || 'http://127.0.0.1:3001'
const PORT = Number(process.env.PORT || 54321)
const USERS = [
  { id: '11111111-1111-1111-1111-111111111111', email: 'admin@test.com', password: 'Admin123!' },
  { id: '22222222-2222-2222-2222-222222222222', email: 'notadmin@test.com', password: 'User123!' },
]
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
export const sign = (payload) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' })
  const p = b64(payload)
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`
}
const verify = (t) => {
  const [h, p, s] = (t || '').split('.')
  if (!s || crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url') !== s) return null
  return JSON.parse(Buffer.from(p, 'base64url').toString())
}
const userObj = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() })
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return { access_token: sign({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, exp }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `r_${u.id}`, user: userObj(u) }
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Location, X-Total-Count',
}
const send = (res, code, body) => { res.writeHead(code, { ...cors, 'Content-Type': 'application/json' }); res.end(body == null ? '' : JSON.stringify(body)) }
const readBody = (req) => new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d)) })

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  const url = new URL(req.url, 'http://x')
  if (url.pathname.startsWith('/rest/v1')) {
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req)
    const headers = {}
    for (const k of ['authorization', 'content-type', 'accept', 'prefer', 'range', 'range-unit', 'content-profile', 'accept-profile']) if (req.headers[k]) headers[k] = req.headers[k]
    headers['x-forwarded-for'] = req.socket.remoteAddress
    const r = await fetch(PGRST + url.pathname.replace('/rest/v1', '') + url.search, { method: req.method, headers, body })
    const out = Buffer.from(await r.arrayBuffer())
    const h = { ...cors }
    r.headers.forEach((v, k) => { if (!['content-encoding', 'transfer-encoding', 'connection'].includes(k)) h[k] = v })
    res.writeHead(r.status, h)
    return res.end(out)
  }
  if (url.pathname === '/auth/v1/token') {
    const body = JSON.parse((await readBody(req)) || '{}')
    if (url.searchParams.get('grant_type') === 'password') {
      const u = USERS.find((x) => x.email === body.email && x.password === body.password)
      return u ? send(res, 200, session(u)) : send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials', code: 'invalid_credentials' })
    }
    const u = USERS.find((x) => `r_${x.id}` === body.refresh_token)
    return u ? send(res, 200, session(u)) : send(res, 400, { error: 'invalid_grant' })
  }
  if (url.pathname === '/auth/v1/user') {
    const claims = verify((req.headers.authorization || '').replace('Bearer ', ''))
    const u = claims && USERS.find((x) => x.id === claims.sub)
    return u ? send(res, 200, userObj(u)) : send(res, 401, { msg: 'invalid JWT' })
  }
  if (url.pathname === '/auth/v1/logout') return send(res, 204)
  send(res, 404, { msg: 'not found' })
}).listen(PORT, () => console.log(`fake supabase on :${PORT}`))
