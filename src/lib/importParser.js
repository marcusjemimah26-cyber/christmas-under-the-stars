// Parse an uploaded Excel / CSV list of verified payments.
import Papa from 'papaparse'

/** Same rule as the database's name_key(): case/punctuation/word-order insensitive. */
export function nameKey(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ')
}

const cellText = (v) => {
  if (v == null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v).trim()
}

export async function readSpreadsheet(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (ext === 'csv' || ext === 'txt' || file.type === 'text/csv') {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        skipEmptyLines: 'greedy',
        complete: (res) => resolve(res.data.map((r) => r.map(cellText))),
        error: reject,
      })
    })
  }
  if (ext === 'xlsx') {
    const { readSheet } = await import('read-excel-file/universal-single-thread')
    const data = await readSheet(file)
    return data
      .map((r) => r.map(cellText))
      .filter((r) => r.some((c) => c !== ''))
  }
  if (ext === 'xls') {
    throw new Error('Old .xls files are not supported. In Excel choose File → Save As → "Excel Workbook (.xlsx)" or "CSV", then upload again.')
  }
  throw new Error('Please upload a .xlsx or .csv file.')
}

const NAME_RE = /full\s*name|^name$|names?|attendee|participant|student/i
const FIRST_RE = /first\s*name|given/i
const LAST_RE = /last\s*name|surname|family/i
const TICKETS_RE = /ticket|qty|quantity|no\.?\s*of|number|count|units|raffle/i
const CODE_RE = /code|attendee\s*id|^id$|reference|ref/i

/** Guess which columns hold the data. Returns indexes (or -1). */
export function guessMapping(rows) {
  const header = rows[0] || []
  const isHeader = header.some((h) => /[a-z]/i.test(h)) && !header.some((h) => /^\d+$/.test(h))
  const find = (re, exclude = []) => header.findIndex((h, i) => !exclude.includes(i) && re.test(h))
  if (!isHeader) {
    return { hasHeader: false, name: 0, surname: -1, tickets: rows[0]?.length > 1 ? 1 : -1, code: rows[0]?.length > 2 ? 2 : -1 }
  }
  let first = find(FIRST_RE)
  let last = find(LAST_RE)
  let name = find(/full\s*name/i)
  if (name < 0 && first >= 0) name = first
  if (name < 0) name = find(NAME_RE, [last])
  const surname = name === first && last >= 0 ? last : -1
  const tickets = find(TICKETS_RE, [name, surname])
  const code = find(CODE_RE, [name, surname, tickets])
  return { hasHeader: true, name: name < 0 ? 0 : name, surname, tickets, code }
}

export function parseTickets(v) {
  const s = String(v ?? '').replace(/[,\s]/g, '')
  if (s === '') return null
  if (!/^\d+(\.0+)?$/.test(s)) return NaN
  return parseInt(s, 10)
}

/**
 * Build clean records. Rows with the same name (and no code) are merged and their tickets summed —
 * handy when someone paid in more than one transaction.
 */
export function buildRecords(rows, mapping) {
  const body = mapping.hasHeader ? rows.slice(1) : rows
  const problems = []
  const byKey = new Map()
  let merged = 0
  body.forEach((r, idx) => {
    const rowNo = idx + (mapping.hasHeader ? 2 : 1)
    let name = cellText(r[mapping.name])
    if (mapping.surname >= 0) name = `${name} ${cellText(r[mapping.surname])}`
    name = name.replace(/\s+/g, ' ').trim()
    const tickets = mapping.tickets >= 0 ? parseTickets(r[mapping.tickets]) : null
    const code = mapping.code >= 0 ? cellText(r[mapping.code]).toUpperCase().replace(/\s+/g, '') : ''
    if (!name && (tickets == null || Number.isNaN(tickets))) return // blank row
    if (name.length < 2) { problems.push({ row: rowNo, reason: 'Missing name' }); return }
    if (name.length > 120) { problems.push({ row: rowNo, name, reason: 'Name too long' }); return }
    if (tickets == null || Number.isNaN(tickets)) { problems.push({ row: rowNo, name, reason: `Ticket number "${cellText(r[mapping.tickets])}" is not a whole number` }); return }
    if (tickets > 1000) { problems.push({ row: rowNo, name, reason: 'More than 1000 tickets' }); return }
    if (code && !/^[A-Z0-9-]{4,24}$/.test(code)) { problems.push({ row: rowNo, name, reason: `Invalid code "${code}"` }); return }
    const key = code ? `code:${code}` : `name:${nameKey(name)}`
    const existing = byKey.get(key)
    if (existing) {
      existing.tickets += tickets
      existing.rows.push(rowNo)
      merged++
    } else {
      byKey.set(key, { full_name: name, tickets, code: code || null, rows: [rowNo] })
    }
  })
  return { records: [...byKey.values()], problems, merged }
}
