// Digital raffle ticket artwork (1800 × 700) + PNG / PDF export.
import QRCode from 'qrcode'
import { EVENT } from '../config'
import { ensureFonts } from './fonts'
import { drawLogoBadge, getLogo, loadLogo } from './logo'
import {
  PALETTE, drawDivider, drawSparkle, drawStarfield, fitFont, goldGradient, roundRectPath, spacedText,
} from './canvasArt'

export const TICKET_W = 1800
export const TICKET_H = 700
const STUB_X = 1290
const NOTCH_R = 34

async function qrCanvas(text) {
  const c = document.createElement('canvas')
  await QRCode.toCanvas(c, text, {
    width: 300,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#3b0a16', light: '#ffffff' },
  })
  return c
}

/**
 * @param {{ticketNumber:string, name:string, index:number, total:number}} t
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderTicket({ ticketNumber, name, index, total }) {
  await Promise.all([ensureFonts(), loadLogo()])
  const c = document.createElement('canvas')
  c.width = TICKET_W
  c.height = TICKET_H
  const ctx = c.getContext('2d')

  // ----- main body -----
  ctx.save()
  roundRectPath(ctx, 0, 0, TICKET_W, TICKET_H, 40)
  ctx.clip()

  const bg = ctx.createLinearGradient(0, 0, STUB_X, TICKET_H)
  bg.addColorStop(0, '#5c1124')
  bg.addColorStop(0.55, PALETTE.burgundy)
  bg.addColorStop(1, PALETTE.burgundyDeep)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, STUB_X, TICKET_H)
  const glow = ctx.createRadialGradient(1050, 120, 20, 1050, 120, 600)
  glow.addColorStop(0, 'rgba(196,20,47,0.45)')
  glow.addColorStop(1, 'rgba(196,20,47,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, STUB_X, TICKET_H)
  drawStarfield(ctx, { w: STUB_X, h: TICKET_H, seed: 2026, count: 90, sparkles: 0, maxR: 2 })
  drawSparkle(ctx, 1150, 120, 22)
  drawSparkle(ctx, 1210, 230, 12)
  drawSparkle(ctx, 1010, 70, 10)

  // stub
  ctx.fillStyle = PALETTE.cream
  ctx.fillRect(STUB_X, 0, TICKET_W - STUB_X, TICKET_H)
  ctx.fillStyle = 'rgba(122,22,48,0.06)'
  for (let y = 0; y < TICKET_H; y += 14) ctx.fillRect(STUB_X, y, TICKET_W - STUB_X, 1)
  ctx.restore()

  // inner gold border on main body
  ctx.save()
  ctx.strokeStyle = 'rgba(214,180,108,0.6)'
  ctx.lineWidth = 2
  roundRectPath(ctx, 26, 26, STUB_X - 52, TICKET_H - 52, 22)
  ctx.stroke()
  ctx.restore()

  // ----- main text -----
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = PALETTE.gold
  ctx.font = '700 22px Manrope'
  if (getLogo()) {
    const bh = 96
    const img = getLogo()
    const bw = bh * 0.86 * (img.width / img.height) + bh * 0.32
    drawLogoBadge(ctx, 84 + bw / 2, 94, bh, { shadow: false })
    spacedText(ctx, EVENT.university.toUpperCase(), 84 + bw + 24, 102, 6, 'left')
  } else {
    spacedText(ctx, `${EVENT.organiser}  ·  ${EVENT.university.toUpperCase()}`, 84, 100, 6, 'left')
  }

  // "RAFFLE TICKET" pill
  ctx.font = '800 20px Manrope'
  const pillW = 250
  ctx.strokeStyle = PALETTE.gold
  ctx.lineWidth = 2
  roundRectPath(ctx, STUB_X - 84 - pillW, 66, pillW, 48, 24)
  ctx.stroke()
  ctx.fillStyle = PALETTE.goldLight
  spacedText(ctx, 'RAFFLE TICKET', STUB_X - 84 - pillW / 2, 98, 5)

  ctx.fillStyle = PALETTE.white
  ctx.font = '600 98px "Cormorant Garamond"'
  spacedText(ctx, 'CHRISTMAS', 84, 232, 16, 'left')
  ctx.fillStyle = goldGradient(ctx, 84, 0, 700, 0)
  ctx.font = '400 104px "Pinyon Script"'
  ctx.textAlign = 'left'
  ctx.fillText('Under the Stars', 110, 340)

  drawDivider(ctx, STUB_X / 2, 410, 520, 10)

  // info columns
  const labelY = 478
  const valueY = 548
  const label = (t, x) => {
    ctx.fillStyle = 'rgba(240,220,174,0.85)'
    ctx.font = '700 18px Manrope'
    spacedText(ctx, t, x, labelY, 4, 'left')
  }
  label('ISSUED TO', 84)
  ctx.fillStyle = PALETTE.white
  fitFont(ctx, name, '600 {size}px "Cormorant Garamond"', 58, 30, 600)
  ctx.textAlign = 'left'
  ctx.fillText(name, 84, valueY)

  label('EVENT DATE', 740)
  ctx.fillStyle = PALETTE.white
  ctx.font = '700 36px Manrope'
  ctx.fillText('15 Dec 2026', 740, valueY - 4)

  label('TICKET', 1030)
  ctx.font = '700 36px Manrope'
  ctx.fillText(`${index} of ${total}`, 1030, valueY - 4)

  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = '500 18px Manrope'
  ctx.fillText('Present this ticket (on your phone or printed) if your number is drawn. Non-transferable.', 84, 622)

  // ----- stub content -----
  const sx = STUB_X + (TICKET_W - STUB_X) / 2
  ctx.fillStyle = 'rgba(74,13,29,0.7)'
  ctx.font = '800 18px Manrope'
  spacedText(ctx, 'TICKET NO.', sx, 92, 5)
  ctx.fillStyle = PALETTE.burgundy
  fitFont(ctx, ticketNumber, '800 {size}px Manrope', 66, 36, 420)
  ctx.textAlign = 'center'
  ctx.fillText(ticketNumber, sx, 168)

  const qr = await qrCanvas(ticketNumber)
  const qs = 300
  ctx.fillStyle = '#ffffff'
  roundRectPath(ctx, sx - qs / 2 - 14, 200, qs + 28, qs + 28, 18)
  ctx.fill()
  ctx.strokeStyle = 'rgba(168,130,62,0.6)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, sx - qs / 2, 214, qs, qs)
  ctx.imageSmoothingEnabled = true

  ctx.fillStyle = 'rgba(74,13,29,0.75)'
  ctx.font = '700 17px Manrope'
  spacedText(ctx, 'CHRISTMAS UNDER THE STARS', sx, 586, 3)
  ctx.font = '600 17px Manrope'
  ctx.fillStyle = 'rgba(74,13,29,0.55)'
  spacedText(ctx, EVENT.organiser + ' · UNILAG', sx, 618, 3)

  // ----- perforation + notches -----
  ctx.save()
  ctx.strokeStyle = 'rgba(168,130,62,0.75)'
  ctx.lineWidth = 3
  ctx.setLineDash([10, 12])
  ctx.beginPath()
  ctx.moveTo(STUB_X, NOTCH_R + 14)
  ctx.lineTo(STUB_X, TICKET_H - NOTCH_R - 14)
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ;[0, TICKET_H].forEach((y) => {
    ctx.beginPath()
    ctx.arc(STUB_X, y, NOTCH_R, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.restore()
  return c
}

export function ticketToBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), 'image/png'))
}

/** Build a single A4 PDF with every ticket (3 per page). */
export async function ticketsToPdf(canvases, name) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  const pageW = 210
  const margin = 15
  const w = pageW - margin * 2
  const h = (w * TICKET_H) / TICKET_W
  const gap = 12
  const perPage = 3
  canvases.forEach((canvas, i) => {
    const slot = i % perPage
    if (i > 0 && slot === 0) doc.addPage()
    if (slot === 0) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(74, 13, 29)
      doc.text(`Christmas Under the Stars  —  Raffle tickets for ${name}`, margin, 14)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(120, 90, 90)
      doc.text(`${EVENT.organiser}, ${EVENT.university}  ·  ${EVENT.dateLong}`, margin, 19)
    }
    // flatten onto white so the notches print cleanly as JPEG
    const flat = document.createElement('canvas')
    flat.width = canvas.width
    flat.height = canvas.height
    const fctx = flat.getContext('2d')
    fctx.fillStyle = '#ffffff'
    fctx.fillRect(0, 0, flat.width, flat.height)
    fctx.drawImage(canvas, 0, 0)
    const y = 26 + slot * (h + gap)
    doc.addImage(flat.toDataURL('image/jpeg', 0.92), 'JPEG', margin, y, w, h)
  })
  return doc.output('blob')
}
