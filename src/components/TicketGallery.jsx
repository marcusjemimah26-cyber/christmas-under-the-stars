import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icons'
import { renderTicket, ticketToBlob, ticketsToPdf } from '../lib/tickets'
import { downloadBlob } from '../lib/download'

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Renders each ticket to an image (in the browser) with PNG + PDF downloads. */
export default function TicketGallery({ name, tickets }) {
  const [items, setItems] = useState([]) // { number, url, blob, canvas }
  const [pdfBusy, setPdfBusy] = useState(false)
  const [err, setErr] = useState('')
  const urls = useRef([])

  const key = tickets.map((t) => t.ticket_number).join(',')

  useEffect(() => {
    let alive = true
    setItems([])
    setErr('')
    ;(async () => {
      try {
        for (let i = 0; i < tickets.length; i++) {
          const canvas = await renderTicket({ ticketNumber: tickets[i].ticket_number, name, index: i + 1, total: tickets.length })
          const blob = await ticketToBlob(canvas)
          if (!alive) return
          const url = URL.createObjectURL(blob)
          urls.current.push(url)
          setItems((prev) => [...prev, { number: tickets[i].ticket_number, url, blob, canvas }])
        }
      } catch (e) {
        console.error(e)
        if (alive) setErr('Could not draw your tickets on this device. Please try another browser.')
      }
    })()
    return () => {
      alive = false
      urls.current.forEach((u) => URL.revokeObjectURL(u))
      urls.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, name])

  const downloadPdf = async () => {
    setPdfBusy(true)
    try {
      const blob = await ticketsToPdf(items.map((i) => i.canvas), name)
      downloadBlob(blob, `raffle-tickets-${slug(name)}.pdf`)
    } catch (e) {
      console.error(e)
      setErr('Could not create the PDF. Please download the tickets individually.')
    } finally {
      setPdfBusy(false)
    }
  }

  const ready = items.length === tickets.length

  return (
    <div>
      <div className="chips mt-2">
        {tickets.map((t) => <span key={t.ticket_number} className="chip">{t.ticket_number}</span>)}
      </div>
      <div className="btn-row mt-3">
        <button className="btn btn-primary" onClick={downloadPdf} disabled={!ready || pdfBusy}>
          {pdfBusy ? <span className="spinner" /> : <Icon.File />}
          {ready ? `Download all as PDF` : `Preparing tickets… ${items.length}/${tickets.length}`}
        </button>
      </div>
      {err && <div className="alert alert-error mt-2"><Icon.Alert />{err}</div>}
      <div className="ticket-list">
        {tickets.map((t, i) => {
          const item = items[i]
          return (
            <div className="ticket-item" key={t.ticket_number}>
              {item ? <img src={item.url} alt={`Raffle ticket ${t.ticket_number} for ${name}`} /> : <div className="skeleton-ticket" />}
              <div className="row">
                <span className="ticket-num">{t.ticket_number}</span>
                <button className="btn btn-sm" disabled={!item} onClick={() => downloadBlob(item.blob, `${t.ticket_number}-${slug(name)}.png`)}>
                  <Icon.Download />Download image
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
