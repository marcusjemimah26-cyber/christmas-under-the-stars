import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icons'
import Modal from '../components/Modal'
import TicketGallery from '../components/TicketGallery'
import { fetchAll, friendlyError, supabase } from '../lib/supabase'
import { downloadCSV } from '../lib/download'
import { buildRecords, guessMapping, nameKey, readSpreadsheet } from '../lib/importParser'
import { EVENT } from '../config'

const PAGE = 100
const today = () => new Date().toISOString().slice(0, 10)

function niceDbError(e) {
  const msg = friendlyError(e)
  if (/attendees_code_key_idx|duplicate key/i.test(msg)) return 'That attendee code is already used by someone else.'
  if (/attendees_attendee_code_check/i.test(msg)) return 'Codes may only contain letters, numbers and dashes (4–24 characters).'
  if (/full_name_check/i.test(msg)) return 'Please enter a name between 2 and 120 characters.'
  if (/tickets_purchased_check/i.test(msg)) return 'Tickets must be a whole number between 0 and 1000.'
  return msg
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('name')
  const [limit, setLimit] = useState(PAGE)
  const [modal, setModal] = useState(null) // { type, row? }

  useEffect(() => { document.title = 'Admin dashboard · Christmas Under the Stars' }, [])

  const load = useCallback(async () => {
    setError('')
    try {
      const [list, st] = await Promise.all([
        fetchAll(() => supabase.from('attendee_overview').select('*').order('full_name').order('id')),
        supabase.rpc('admin_stats'),
      ])
      if (st.error) throw st.error
      setRows(list)
      setStats(st.data)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const flash = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 5000) }

  const filtered = useMemo(() => {
    const q = query.trim()
    let list = rows
    if (q) {
      const tokens = nameKey(q).split(' ').filter(Boolean)
      const qUpper = q.toUpperCase().replace(/\s+/g, '')
      list = rows.filter((r) => {
        const nk = nameKey(r.full_name)
        if (tokens.length && tokens.every((t) => nk.includes(t))) return true
        if (r.attendee_code.replace(/-/g, '').includes(qUpper.replace(/-/g, ''))) return true
        return r.ticket_numbers.some((t) => t.includes(qUpper))
      })
    }
    const sorted = [...list]
    if (sort === 'newest') sorted.sort((a, b) => b.created_at.localeCompare(a.created_at))
    if (sort === 'tickets') sorted.sort((a, b) => b.tickets_purchased - a.tickets_purchased)
    if (sort === 'pending') sorted.sort((a, b) => (b.tickets_purchased - b.tickets_generated) - (a.tickets_purchased - a.tickets_generated))
    return sorted
  }, [rows, query, sort])

  const logout = async () => { await supabase.auth.signOut(); navigate('/admin/login') }

  const close = () => setModal(null)
  const afterChange = async (msg) => { close(); if (msg) flash(msg); await load() }

  return (
    <div className="admin-shell container">
      <div className="admin-top">
        <div>
          <span className="eyebrow">Organiser dashboard</span>
          <h1 className="mt-1">Raffle database</h1>
        </div>
        <div className="btn-row">
          <Link to="/admin/draw" className="btn btn-primary"><Icon.Gift />Live Raffle Draw</Link>
          <button className="btn btn-ghost" onClick={logout}><Icon.Logout />Log out</button>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{stats?.attendees ?? '–'}</b><span>Attendees</span></div>
        <div className="stat"><b>{stats?.tickets_sold ?? '–'}</b><span>Tickets sold</span></div>
        <div className="stat"><b>{stats?.tickets_generated ?? '–'}</b><span>Tickets generated</span></div>
        <div className="stat"><b>{stats?.winners ?? '–'}</b><span>Winners drawn</span></div>
      </div>

      {error && <div className="alert alert-error mb-2"><Icon.Alert />{error}</div>}
      {notice && <div className="alert alert-ok mb-2"><Icon.Check />{notice}</div>}

      <div className="toolbar">
        <div className="search">
          <Icon.Search />
          <input className="input" placeholder="Search name, attendee code or ticket number…" value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(PAGE) }} aria-label="Search attendees" />
        </div>
        <select className="input" style={{ width: 'auto', minHeight: 46 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="name">Name A–Z</option>
          <option value="newest">Newest first</option>
          <option value="tickets">Most tickets</option>
          <option value="pending">Not yet generated</option>
        </select>
        <button className="btn" onClick={() => setModal({ type: 'add' })}><Icon.Plus />Add attendee</button>
        <button className="btn" onClick={() => setModal({ type: 'import' })}><Icon.Upload />Import Excel/CSV</button>
        <ExportMenu rows={rows} onError={setError} />
        <button className="btn btn-icon btn-ghost" title="Refresh" aria-label="Refresh" onClick={() => { setLoading(true); load() }}><Icon.Refresh /></button>
      </div>

      <p className="muted small" style={{ margin: '0 0 10px' }}>
        Showing {Math.min(limit, filtered.length)} of {filtered.length}{query ? ` matching “${query}”` : ''} · {rows.length} total
      </p>

      {loading ? (
        <div className="empty-state"><div className="spinner" style={{ margin: '0 auto' }} /></div>
      ) : rows.length === 0 ? (
        <div className="card empty-state">
          <h2 style={{ fontSize: 30 }}>No attendees yet</h2>
          <p>Import your verified payments list (Excel or CSV), or add attendees one by one.</p>
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            <button className="btn btn-gold" onClick={() => setModal({ type: 'import' })}><Icon.Upload />Import file</button>
            <button className="btn" onClick={() => setModal({ type: 'add' })}><Icon.Plus />Add attendee</button>
          </div>
        </div>
      ) : (
        <>
          <div className="table-wrap responsive">
            <table className="data">
              <thead>
                <tr>
                  <th>Full name</th><th>Attendee code</th><th className="num">Purchased</th><th className="num">Generated</th><th>Ticket numbers</th><th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, limit).map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.full_name}</td>
                    <td><span className="code">{r.attendee_code}</span></td>
                    <td className="num">{r.tickets_purchased}</td>
                    <td className="num"><Status r={r} /></td>
                    <td style={{ maxWidth: 280 }}><TicketNums nums={r.ticket_numbers} /></td>
                    <td><RowActions r={r} setModal={setModal} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mobile-cards">
            {filtered.slice(0, limit).map((r) => (
              <div className="att-card" key={r.id}>
                <div className="top">
                  <div>
                    <h3>{r.full_name}</h3>
                    <span className="code">{r.attendee_code}</span>
                  </div>
                  <Status r={r} />
                </div>
                <div className="meta"><span>Purchased: <b>{r.tickets_purchased}</b></span><span>Generated: <b>{r.tickets_generated}</b></span></div>
                {r.ticket_numbers.length > 0 && <TicketNums nums={r.ticket_numbers} />}
                <RowActions r={r} setModal={setModal} />
              </div>
            ))}
          </div>
          {filtered.length > limit && (
            <div className="center mt-2"><button className="btn" onClick={() => setLimit((l) => l + PAGE)}>Show more</button></div>
          )}
        </>
      )}

      <DangerZone onDone={afterChange} />

      {modal?.type === 'add' && <AttendeeForm onClose={close} onSaved={afterChange} />}
      {modal?.type === 'edit' && <AttendeeForm row={modal.row} onClose={close} onSaved={afterChange} />}
      {modal?.type === 'delete' && <DeleteModal row={modal.row} onClose={close} onDone={afterChange} />}
      {modal?.type === 'import' && <ImportModal onClose={close} onDone={afterChange} />}
      {modal?.type === 'share' && <ShareModal row={modal.row} onClose={close} />}
      {modal?.type === 'tickets' && <TicketsModal row={modal.row} onClose={close} onChanged={load} />}
    </div>
  )
}

function Status({ r }) {
  if (r.tickets_purchased === 0) return <span className="badge none">0</span>
  if (r.tickets_generated >= r.tickets_purchased) return <span className="badge ok">{r.tickets_generated} ✓</span>
  return <span className="badge pending" title="Not all tickets generated yet">{r.tickets_generated}/{r.tickets_purchased}</span>
}

function TicketNums({ nums }) {
  const [open, setOpen] = useState(false)
  if (!nums.length) return <span className="muted small">—</span>
  const shown = open ? nums : nums.slice(0, 4)
  return (
    <div className="chips">
      {shown.map((n) => <span key={n} className="chip" style={{ fontSize: 12, padding: '3px 9px' }}>{n}</span>)}
      {nums.length > 4 && (
        <button className="chip" style={{ cursor: 'pointer', background: 'none', fontSize: 12, padding: '3px 9px' }} onClick={() => setOpen(!open)}>
          {open ? 'less' : `+${nums.length - 4} more`}
        </button>
      )}
    </div>
  )
}

function RowActions({ r, setModal }) {
  return (
    <div className="actions">
      <button className="btn btn-sm btn-ghost" title="Send code" aria-label={`Send code to ${r.full_name}`} onClick={() => setModal({ type: 'share', row: r })}><Icon.Message /></button>
      <button className="btn btn-sm btn-ghost" title="View / generate tickets" aria-label={`Tickets for ${r.full_name}`} onClick={() => setModal({ type: 'tickets', row: r })}><Icon.Ticket /></button>
      <button className="btn btn-sm btn-ghost" title="Edit" aria-label={`Edit ${r.full_name}`} onClick={() => setModal({ type: 'edit', row: r })}><Icon.Edit /></button>
      <button className="btn btn-sm btn-ghost" title="Delete" aria-label={`Delete ${r.full_name}`} onClick={() => setModal({ type: 'delete', row: r })}><Icon.Trash /></button>
    </div>
  )
}

// ------------------------------------------------------------------
function AttendeeForm({ row, onClose, onSaved }) {
  const editing = Boolean(row)
  const [name, setName] = useState(row?.full_name ?? '')
  const [tickets, setTickets] = useState(row?.tickets_purchased ?? 1)
  const [code, setCode] = useState(row?.attendee_code ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const n = parseInt(tickets, 10)
    if (name.trim().length < 2) return setError('Please enter the full name.')
    if (!Number.isInteger(n) || n < 0 || n > 1000) return setError('Tickets must be a whole number between 0 and 1000.')
    if (editing && n < row.tickets_generated) return setError(`This attendee already has ${row.tickets_generated} generated ticket(s), so the number can't go below that.`)
    const payload = { full_name: name.trim(), tickets_purchased: n, attendee_code: code.trim() ? code.trim().toUpperCase() : null }
    setBusy(true)
    try {
      const q = editing
        ? supabase.from('attendees').update({ ...payload, attendee_code: payload.attendee_code || row.attendee_code }).eq('id', row.id)
        : supabase.from('attendees').insert(payload)
      const { error: err } = await q
      if (err) throw err
      onSaved(editing ? `Updated ${payload.full_name}.` : `Added ${payload.full_name}.`)
    } catch (err) {
      setError(niceDbError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Edit attendee' : 'Add attendee'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="f-name">Full name</label>
          <input id="f-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="f-tickets">Raffle tickets purchased</label>
          <input id="f-tickets" className="input" type="number" inputMode="numeric" min={editing ? row.tickets_generated : 0} max={1000} value={tickets} onChange={(e) => setTickets(e.target.value)} />
          {editing && row.tickets_generated > 0 && <span className="hint">{row.tickets_generated} already generated — you can increase but not reduce below this.</span>}
        </div>
        <div className="field">
          <label htmlFor="f-code">Attendee code</label>
          <input id="f-code" className="input code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={24} placeholder={editing ? '' : 'Leave blank to auto-generate'} />
          <span className="hint">{editing ? 'Changing the code means the attendee must use the new one.' : 'A secure code like CBG-7K4M9P is created automatically.'}</span>
        </div>
        {error && <div className="alert alert-error mb-2"><Icon.Alert />{error}</div>}
        <div className="btn-row">
          <button className="btn btn-gold" disabled={busy}>{busy ? <span className="spinner" /> : <Icon.Check />}{editing ? 'Save changes' : 'Add attendee'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}

// ------------------------------------------------------------------
function DeleteModal({ row, onClose, onDone }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const del = async () => {
    setBusy(true)
    try {
      const { error: err } = await supabase.from('attendees').delete().eq('id', row.id)
      if (err) throw err
      onDone(`Deleted ${row.full_name}.`)
    } catch (e) {
      setError(niceDbError(e))
      setBusy(false)
    }
  }
  return (
    <Modal title="Delete attendee?" onClose={onClose}>
      <p>You are about to delete <strong>{row.full_name}</strong> ({row.attendee_code}).</p>
      {row.tickets_generated > 0 && (
        <div className="alert alert-error mb-2"><Icon.Alert />Their {row.tickets_generated} generated ticket(s) ({row.ticket_numbers.join(', ')}) will be permanently removed from the draw. Ticket numbers are never reused.</div>
      )}
      {error && <div className="alert alert-error mb-2"><Icon.Alert />{error}</div>}
      <div className="btn-row">
        <button className="btn btn-danger" onClick={del} disabled={busy}>{busy ? <span className="spinner" /> : <Icon.Trash />}Delete</button>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------
function ShareModal({ row, onClose }) {
  const url = `${window.location.origin}/raffle`
  const first = row.full_name.split(' ')[0]
  const message = `Hello ${first}! Your raffle ticket purchase for ${EVENT.name} (${EVENT.organiser}, ${EVENT.university}) has been verified.

Full name: ${row.full_name}
Attendee code: ${row.attendee_code}
Raffle tickets: ${row.tickets_purchased}

Get your tickets here: ${url}

The live draw is on ${EVENT.dateLong}. See you under the stars!`
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* ignore */ }
  }
  return (
    <Modal title="Send attendee code" onClose={onClose}>
      <textarea className="input" rows={10} readOnly value={message} style={{ resize: 'vertical', fontSize: 14 }} />
      <div className="btn-row mt-2">
        <button className="btn btn-gold" onClick={copy}><Icon.Copy />{copied ? 'Copied!' : 'Copy message'}</button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><Icon.Message />Open in WhatsApp</a>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------
function TicketsModal({ row, onClose, onChanged }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = row.tickets_purchased - (data ? data.tickets.length : row.tickets_generated)

  useEffect(() => {
    // load existing tickets without generating
    supabase.from('tickets').select('ticket_number, created_at').eq('attendee_id', row.id).order('seq')
      .then(({ data: t, error: err }) => {
        if (err) setError(friendlyError(err))
        else setData({ full_name: row.full_name, tickets: t })
      })
  }, [row])

  const generate = async () => {
    setBusy(true)
    setError('')
    try {
      const { data: res, error: err } = await supabase.rpc('admin_generate_tickets', { p_attendee_id: row.id })
      if (err) throw err
      setData(res.attendee)
      onChanged()
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Tickets · ${row.full_name}`} onClose={onClose} wide>
      <p className="muted">Purchased {row.tickets_purchased} · Code <span className="code">{row.attendee_code}</span></p>
      {error && <div className="alert alert-error mb-2"><Icon.Alert />{error}</div>}
      {pending > 0 && (
        <div className="alert alert-info mb-2" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span>{pending} ticket(s) not generated yet. Generate them now, e.g. for an attendee without a phone.</span>
          <button className="btn btn-sm btn-gold" onClick={generate} disabled={busy}>{busy ? <span className="spinner" /> : <Icon.Ticket />}Generate {pending}</button>
        </div>
      )}
      {!data ? <div className="spinner" /> : data.tickets.length === 0 ? <p className="muted">No tickets generated yet.</p> : <TicketGallery name={row.full_name} tickets={data.tickets} />}
    </Modal>
  )
}

// ------------------------------------------------------------------
function ColumnSelect({ mapping, setMapping, columns, colName, field, label, optional }) {
  return (
    <div className="field" style={{ marginBottom: 0 }}>
      <label>{label}</label>
      <select className="input" value={mapping[field]} onChange={(e) => setMapping({ ...mapping, [field]: parseInt(e.target.value, 10) })}>
        {optional && <option value={-1}>— none —</option>}
        {Array.from({ length: columns }, (_, i) => <option key={i} value={i}>{colName(i)}</option>)}
      </select>
    </div>
  )
}

function ImportModal({ onClose, onDone }) {
  const [rows, setRows] = useState(null)
  const [fileName, setFileName] = useState('')
  const [mapping, setMapping] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const inputRef = useRef(null)

  const onFile = async (file) => {
    setError('')
    setResult(null)
    if (!file) return
    try {
      const data = await readSpreadsheet(file)
      if (!data.length) throw new Error('That file looks empty.')
      setRows(data)
      setFileName(file.name)
      setMapping(guessMapping(data))
    } catch (e) {
      setError(e.message || 'Could not read that file.')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const built = useMemo(() => (rows && mapping ? buildRecords(rows, mapping) : null), [rows, mapping])
  const columns = rows ? Math.max(...rows.slice(0, 50).map((r) => r.length)) : 0
  const colName = (i) => (mapping?.hasHeader ? rows[0][i] || `Column ${i + 1}` : `Column ${i + 1}`)

  const runImport = async () => {
    if (!built?.records.length) return
    setBusy(true)
    setError('')
    const total = { inserted: 0, updated: 0, unchanged: 0, skipped: [] }
    try {
      const recs = built.records.map(({ full_name, tickets, code }) => ({ full_name, tickets, code }))
      for (let i = 0; i < recs.length; i += 400) {
        const { data, error: err } = await supabase.rpc('admin_import_attendees', { p_rows: recs.slice(i, i + 400) })
        if (err) throw err
        total.inserted += data.inserted
        total.updated += data.updated
        total.unchanged += data.unchanged
        total.skipped.push(...data.skipped)
      }
      setResult(total)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <Modal title="Import complete" onClose={() => onDone('')}>
        <div className="kv">
          <div className="stat"><b>{result.inserted}</b><span>New attendees</span></div>
          <div className="stat"><b>{result.updated}</b><span>Updated</span></div>
          <div className="stat"><b>{result.unchanged}</b><span>Unchanged</span></div>
        </div>
        {result.skipped.length > 0 && (
          <>
            <h3 className="mt-3" style={{ fontFamily: 'var(--sans)', fontSize: 15 }}>Skipped ({result.skipped.length})</h3>
            <div className="table-wrap preview-table mt-1">
              <table className="data"><tbody>{result.skipped.map((s, i) => <tr key={i}><td>{s.name}</td><td className="muted">{s.reason}</td></tr>)}</tbody></table>
            </div>
          </>
        )}
        <p className="muted small mt-2">Next: use the message button next to each attendee to send them their code, or export the attendee list.</p>
        <button className="btn btn-gold mt-2" onClick={() => onDone(`Import finished: ${result.inserted} added, ${result.updated} updated.`)}>Done</button>
      </Modal>
    )
  }

  return (
    <Modal title="Import verified payments" onClose={onClose} wide dismissable={!busy}>
      <input ref={inputRef} type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" id="import-file" onChange={(e) => onFile(e.target.files?.[0])} />
      {!rows ? (
        <>
          <label htmlFor="import-file" className="dropzone">
            <Icon.Upload />
            <strong>Choose an Excel (.xlsx) or CSV file</strong>
            <span className="muted small">One row per attendee, with a <b>name</b> column and a <b>number of tickets</b> column. An <b>attendee code</b> column is optional — codes are generated automatically.</span>
          </label>
          <div className="alert alert-info mt-2"><Icon.Alert /><span>If a name is already in the database, its ticket count is <b>updated</b> to the number in the file (never below tickets already generated). Duplicate names inside the file are combined and their tickets added together.</span></div>
        </>
      ) : (
        <>
          <div className="flex between items-center wrap gap-1 mb-2">
            <span className="muted"><Icon.File width="16" style={{ display: 'inline', verticalAlign: 'middle' }} /> {fileName} · {rows.length} rows</span>
            <label htmlFor="import-file" className="btn btn-sm" style={{ cursor: 'pointer' }}>Choose another file</label>
          </div>
          <div className="kv mb-2">
            <ColumnSelect mapping={mapping} setMapping={setMapping} columns={columns} colName={colName} field="name" label="Name column" />
            <ColumnSelect mapping={mapping} setMapping={setMapping} columns={columns} colName={colName} field="surname" label="Surname column" optional />
            <ColumnSelect mapping={mapping} setMapping={setMapping} columns={columns} colName={colName} field="tickets" label="Tickets column" optional />
            <ColumnSelect mapping={mapping} setMapping={setMapping} columns={columns} colName={colName} field="code" label="Code column" optional />
          </div>
          <label className="flex items-center gap-1 small mb-2" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={mapping.hasHeader} onChange={(e) => setMapping({ ...mapping, hasHeader: e.target.checked })} />
            First row is a header
          </label>
          {mapping.tickets < 0 && <div className="alert alert-error mb-2"><Icon.Alert />Please choose the column that holds the number of tickets.</div>}
          {built && mapping.tickets >= 0 && (
            <>
              <p className="small muted">
                Ready to import <b style={{ color: 'var(--gold-light)' }}>{built.records.length}</b> attendees
                ({built.records.reduce((a, r) => a + r.tickets, 0)} tickets)
                {built.merged > 0 && ` · ${built.merged} duplicate row(s) combined`}
                {built.problems.length > 0 && ` · ${built.problems.length} row(s) with problems will be skipped`}
              </p>
              <div className="table-wrap preview-table">
                <table className="data">
                  <thead><tr><th>Name</th><th className="num">Tickets</th><th>Code</th><th>Rows</th></tr></thead>
                  <tbody>
                    {built.records.slice(0, 200).map((r, i) => (
                      <tr key={i}><td>{r.full_name}</td><td className="num">{r.tickets}</td><td className="code">{r.code || <span className="muted small">auto</span>}</td><td className="muted small">{r.rows.join(', ')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {built.records.length > 200 && <p className="muted small">…and {built.records.length - 200} more</p>}
              {built.problems.length > 0 && (
                <details className="mt-2">
                  <summary className="small" style={{ cursor: 'pointer', color: 'var(--danger)' }}>View {built.problems.length} problem row(s)</summary>
                  <ul className="small muted">{built.problems.map((p, i) => <li key={i}>Row {p.row}{p.name ? ` (${p.name})` : ''}: {p.reason}</li>)}</ul>
                </details>
              )}
            </>
          )}
          {error && <div className="alert alert-error mt-2"><Icon.Alert />{error}</div>}
          <div className="btn-row mt-3">
            <button className="btn btn-gold" disabled={busy || !built?.records.length || mapping.tickets < 0} onClick={runImport}>
              {busy ? <span className="spinner" /> : <Icon.Upload />}{busy ? 'Importing…' : `Import ${built?.records.length ?? 0} attendees`}
            </button>
            <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          </div>
        </>
      )}
      {!rows && error && <div className="alert alert-error mt-2"><Icon.Alert />{error}</div>}
    </Modal>
  )
}

// ------------------------------------------------------------------
function ExportMenu({ rows, onError }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const run = async (kind) => {
    setOpen(false)
    setBusy(true)
    try {
      if (kind === 'attendees') {
        downloadCSV([
          ['Full name', 'Attendee code', 'Tickets purchased', 'Tickets generated', 'Ticket numbers'],
          ...rows.map((r) => [r.full_name, r.attendee_code, r.tickets_purchased, r.tickets_generated, r.ticket_numbers.join(' ')]),
        ], `cus-attendees-${today()}.csv`)
      } else if (kind === 'tickets') {
        const [tickets, winners] = await Promise.all([
          fetchAll(() => supabase.from('tickets').select('id, ticket_number, seq, created_at, attendee:attendees(full_name, attendee_code)').order('seq')),
          fetchAll(() => supabase.from('winners').select('ticket_id, draw_order').order('draw_order')),
        ])
        const won = new Map(winners.map((w) => [w.ticket_id, w.draw_order]))
        downloadCSV([
          ['Ticket number', 'Attendee', 'Attendee code', 'Generated at', 'Winner (draw #)'],
          ...tickets.map((t) => [t.ticket_number, t.attendee?.full_name, t.attendee?.attendee_code, new Date(t.created_at).toLocaleString(), won.get(t.id) ?? '']),
        ], `cus-raffle-tickets-${today()}.csv`)
      } else if (kind === 'winners') {
        const winners = await fetchAll(() => supabase.from('winners').select('*').order('draw_order'))
        downloadCSV([
          ['Draw #', 'Ticket number', 'Winner', 'Prize', 'Drawn at'],
          ...winners.map((w) => [w.draw_order, w.ticket_number, w.attendee_name, w.prize ?? '', new Date(w.drawn_at).toLocaleString()]),
        ], `cus-raffle-winners-${today()}.csv`)
      }
    } catch (e) {
      onError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="menu" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} disabled={busy}>{busy ? <span className="spinner" /> : <Icon.Download />}Export</button>
      {open && (
        <div className="menu-pop">
          <button onClick={() => run('attendees')}>Attendees (CSV)<small>Names, codes, ticket counts & numbers</small></button>
          <button onClick={() => run('tickets')}>All raffle tickets (CSV)<small>One row per ticket, with owner</small></button>
          <button onClick={() => run('winners')}>Winners (CSV)<small>Full draw history</small></button>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------
function DangerZone({ onDone }) {
  const [which, setWhich] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cfg = {
    winners: { title: 'Reset winners', phrase: 'RESET WINNERS', fn: 'admin_reset_winners', desc: 'Clears the winners history so every ticket becomes eligible again. Use after a rehearsal.' },
    all: { title: 'Delete ALL data', phrase: 'DELETE EVERYTHING', fn: 'admin_clear_all', desc: 'Deletes every attendee, ticket and winner and restarts numbering at CUS-001. Use only to clear test data before the real upload.' },
  }
  const c = which && cfg[which]
  const go = async () => {
    setBusy(true)
    setError('')
    try {
      const { error: err } = await supabase.rpc(c.fn, { p_confirm: text })
      if (err) throw err
      setWhich(null)
      setText('')
      onDone(`${c.title}: done.`)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="danger-zone">
      <h3>Danger zone</h3>
      <p className="muted small">For rehearsals and clearing test data. These actions cannot be undone — export first.</p>
      <div className="btn-row">
        <button className="btn btn-sm btn-danger" onClick={() => setWhich('winners')}>Reset winners</button>
        <button className="btn btn-sm btn-danger" onClick={() => setWhich('all')}>Delete all data</button>
      </div>
      {c && (
        <Modal title={c.title} onClose={() => { setWhich(null); setText(''); setError('') }}>
          <p>{c.desc}</p>
          <div className="field">
            <label htmlFor="confirm-text">Type <span className="code">{c.phrase}</span> to confirm</label>
            <input id="confirm-text" className="input" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
          </div>
          {error && <div className="alert alert-error mb-2"><Icon.Alert />{error}</div>}
          <button className="btn btn-danger" disabled={text !== c.phrase || busy} onClick={go}>{busy ? <span className="spinner" /> : <Icon.Trash />}{c.title}</button>
        </Modal>
      )}
    </div>
  )
}
