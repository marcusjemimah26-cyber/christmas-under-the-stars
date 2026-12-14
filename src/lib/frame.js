// The official "I'll Be There!" frame — 1080 × 1920 (WhatsApp Status / Instagram Story).
// The frame is drawn in code so it is identical for everyone and stays razor sharp.
import { EVENT } from '../config'
import { drawLogoBadge, getLogo } from './logo'
import {
  PALETTE, archPath, drawDivider, drawSparkle, drawStarfield, fitFont, goldGradient, roundRectPath, spacedText,
} from './canvasArt'

export const FRAME_W = 1080
export const FRAME_H = 1920
// Photo window (arch)
export const WIN = { x: 150, y: 418, w: 780, h: 982 }

let overlayCache = null

function drawBackground(ctx) {
  const bg = ctx.createRadialGradient(540, 820, 60, 540, 900, 1250)
  bg.addColorStop(0, PALETTE.burgundyLight)
  bg.addColorStop(0.45, PALETTE.burgundy)
  bg.addColorStop(0.8, PALETTE.burgundyDeep)
  bg.addColorStop(1, PALETTE.night)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, FRAME_W, FRAME_H)

  // warm red glow behind the photo
  const glow = ctx.createRadialGradient(540, 900, 100, 540, 900, 720)
  glow.addColorStop(0, 'rgba(196,20,47,0.42)')
  glow.addColorStop(1, 'rgba(196,20,47,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, FRAME_W, FRAME_H)

  drawStarfield(ctx, { w: FRAME_W, h: FRAME_H, seed: 1215, count: 170, sparkles: 0 })
  // a few hand-placed sparkles
  ;[[118, 520, 20], [968, 460, 26], [92, 1180, 14], [990, 1090, 16], [180, 120, 10], [900, 110, 12], [960, 1480, 18], [120, 1500, 12]]
    .forEach(([x, y, r]) => drawSparkle(ctx, x, y, r))
}

function drawBorder(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(214,180,108,0.55)'
  ctx.lineWidth = 2
  roundRectPath(ctx, 40, 40, FRAME_W - 80, FRAME_H - 80, 28)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(214,180,108,0.22)'
  ctx.lineWidth = 1.5
  roundRectPath(ctx, 54, 54, FRAME_W - 108, FRAME_H - 108, 20)
  ctx.stroke()
  ctx.restore()
  ;[[40, 40], [FRAME_W - 40, 40], [40, FRAME_H - 40], [FRAME_W - 40, FRAME_H - 40]].forEach(([x, y]) => drawSparkle(ctx, x, y, 14, PALETTE.goldLight, false))
}

function drawTexts(ctx) {
  ctx.textBaseline = 'alphabetic'
  // Organiser: logo badge (falls back to text if the logo is missing)
  if (getLogo()) {
    drawLogoBadge(ctx, 540, 138, 142)
  } else {
    ctx.fillStyle = PALETTE.gold
    ctx.font = '700 25px Manrope'
    spacedText(ctx, `${EVENT.organiser}  ·  ${EVENT.university.toUpperCase()}`, 540, 140, 7)
  }

  // Headline
  ctx.fillStyle = PALETTE.white
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 18
  ctx.font = getLogo() ? '400 138px "Pinyon Script"' : '400 150px "Pinyon Script"'
  ctx.textAlign = 'center'
  ctx.fillText("I'll Be There!", 540, getLogo() ? 340 : 318)
  ctx.shadowBlur = 0

  // Event title
  ctx.fillStyle = PALETTE.white
  ctx.font = '600 104px "Cormorant Garamond"'
  spacedText(ctx, 'CHRISTMAS', 540, 1548, 22)
  ctx.fillStyle = goldGradient(ctx, 250, 0, 830, 0)
  ctx.font = '400 118px "Pinyon Script"'
  ctx.textAlign = 'center'
  ctx.fillText('Under the Stars', 540, 1665)

  drawDivider(ctx, 540, 1718, 260, 11)

  ctx.fillStyle = PALETTE.cream
  ctx.font = '700 30px Manrope'
  spacedText(ctx, EVENT.dateLong.toUpperCase().replace(', ', '  ·  '), 540, 1790, 6)
  ctx.fillStyle = 'rgba(240,220,174,0.75)'
  ctx.font = '600 24px Manrope'
  spacedText(ctx, `${EVENT.university.toUpperCase()}  ·  ${EVENT.hashtag}`, 540, 1840, 2)
}

function drawWindowBorder(ctx) {
  const { x, y, w, h } = WIN
  ctx.save()
  ctx.strokeStyle = 'rgba(214,180,108,0.45)'
  ctx.lineWidth = 2
  archPath(ctx, x - 22, y - 22, w + 44, h + 44, 54)
  ctx.stroke()
  ctx.strokeStyle = goldGradient(ctx, x, y, x + w, y + h)
  ctx.lineWidth = 7
  archPath(ctx, x, y, w, h, 36)
  ctx.stroke()
  ctx.restore()
  drawSparkle(ctx, x + w / 2, y - 22, 18)
}

/** The frame with a transparent photo window. Built once and cached. */
export function getFrameOverlay() {
  if (overlayCache) return overlayCache
  const c = document.createElement('canvas')
  c.width = FRAME_W
  c.height = FRAME_H
  const ctx = c.getContext('2d')
  drawBackground(ctx)
  drawBorder(ctx)
  drawTexts(ctx)
  // punch out the photo window
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  archPath(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 36)
  ctx.fill()
  ctx.restore()
  drawWindowBorder(ctx)
  overlayCache = c
  return c
}

export function coverScale(img, rotation) {
  const sideways = rotation % 180 !== 0
  const iw = sideways ? img.height : img.width
  const ih = sideways ? img.width : img.height
  return { scale: Math.max(WIN.w / iw, WIN.h / ih), iw, ih }
}

/** Keep the photo covering the whole window. Returns a corrected transform. */
export function clampTransform(img, t) {
  const { scale, iw, ih } = coverScale(img, t.rotation)
  const s = scale * t.zoom
  const halfW = (iw * s) / 2
  const halfH = (ih * s) / 2
  const minX = WIN.x + WIN.w - halfW
  const maxX = WIN.x + halfW
  const minY = WIN.y + WIN.h - halfH
  const maxY = WIN.y + halfH
  return { ...t, cx: Math.min(maxX, Math.max(minX, t.cx)), cy: Math.min(maxY, Math.max(minY, t.cy)) }
}

export function defaultTransform(img) {
  const t = { zoom: 1, rotation: 0, cx: WIN.x + WIN.w / 2, cy: WIN.y + WIN.h / 2 }
  // Portraits: bias slightly upward so faces sit nicely in the arch
  const { scale, ih } = coverScale(img, 0)
  if (ih * scale > WIN.h * 1.05) t.cy += Math.min((ih * scale - WIN.h) / 2, WIN.h * 0.12)
  return clampTransform(img, t)
}

function drawNamePlate(ctx, name) {
  const text = name.trim()
  if (!text) return
  const cx = WIN.x + WIN.w / 2
  const cy = WIN.y + WIN.h
  ctx.save()
  fitFont(ctx, text, 'italic 600 {size}px "Cormorant Garamond"', 54, 30, 560)
  const tw = ctx.measureText(text).width
  const w = tw + 110
  const h = 86
  roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2)
  const fill = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2)
  fill.addColorStop(0, '#7a1630')
  fill.addColorStop(1, '#3d0918')
  ctx.fillStyle = fill
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 6
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = goldGradient(ctx, cx - w / 2, 0, cx + w / 2, 0)
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = PALETTE.white
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, cy + 3)
  ctx.restore()
}

function drawPlaceholder(ctx) {
  const { x, y, w, h } = WIN
  ctx.save()
  archPath(ctx, x, y, w, h, 36)
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, 'rgba(255,255,255,0.08)')
  g.addColorStop(1, 'rgba(255,255,255,0.02)')
  ctx.fillStyle = '#3a0a17'
  ctx.fill()
  ctx.fillStyle = g
  ctx.fill()
  // simple person silhouette
  ctx.fillStyle = 'rgba(240,220,174,0.18)'
  ctx.beginPath()
  ctx.arc(x + w / 2, y + h * 0.42, 120, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(x + w / 2, y + h * 0.86, 260, 190, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = 'rgba(240,220,174,0.75)'
  ctx.font = '600 34px Manrope'
  ctx.textAlign = 'center'
  ctx.fillText('Your photo goes here', x + w / 2, y + h * 0.64)
  ctx.restore()
}

/**
 * Draw the full composite (photo + frame + optional name) onto ctx.
 * ctx may be scaled (for a smaller live preview) — all coordinates are in 1080×1920 space.
 */
export function renderComposite(ctx, { img, transform, name = '' }) {
  ctx.save()
  ctx.fillStyle = PALETTE.burgundyDeep
  ctx.fillRect(0, 0, FRAME_W, FRAME_H)
  if (img && transform) {
    const { scale } = coverScale(img, transform.rotation)
    const s = scale * transform.zoom
    ctx.save()
    archPath(ctx, WIN.x - 4, WIN.y - 4, WIN.w + 8, WIN.h + 8, 38)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.translate(transform.cx, transform.cy)
    ctx.rotate((transform.rotation * Math.PI) / 180)
    ctx.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s)
    ctx.restore()
  } else {
    drawPlaceholder(ctx)
  }
  ctx.drawImage(getFrameOverlay(), 0, 0, FRAME_W, FRAME_H)
  drawNamePlate(ctx, name)
  ctx.restore()
}

/** Produce the final full-resolution JPEG. */
export async function renderFinal({ img, transform, name }) {
  const c = document.createElement('canvas')
  c.width = FRAME_W
  c.height = FRAME_H
  renderComposite(c.getContext('2d'), { img, transform, name })
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), 'image/jpeg', 0.95))
}

/** Load a user file into a (downscaled if huge) canvas for fast, smooth editing. */
export async function loadPhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const MAX = 3200
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}
