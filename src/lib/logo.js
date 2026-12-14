// The CBGSA logo (public/cbgsa-logo.jpg) for use on canvas artwork.
import { EVENT } from '../config'

let logoPromise
let logoImg = null

export function loadLogo() {
  if (!logoPromise) {
    logoPromise = new Promise((resolve) => {
      if (!EVENT.logo) return resolve(null)
      const img = new Image()
      img.onload = () => { logoImg = img; resolve(img) }
      img.onerror = () => resolve(null)
      img.src = EVENT.logo
    })
  }
  return logoPromise
}

export const getLogo = () => logoImg

/** Draw the logo as a white rounded "sticker" badge. (cx, cy) is the centre. Returns the badge width. */
export function drawLogoBadge(ctx, cx, cy, height, { padX = 0.16, radius = 0.22, shadow = true } = {}) {
  const img = logoImg
  if (!img) return 0
  const h = height
  const innerH = h * 0.86
  const innerW = innerH * (img.width / img.height)
  const w = innerW + h * padX * 2
  const x = cx - w / 2
  const y = cy - h / 2
  const r = h * radius
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = h * 0.18; ctx.shadowOffsetY = h * 0.04 }
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineWidth = Math.max(1.5, h * 0.02)
  ctx.strokeStyle = 'rgba(214,180,108,0.9)'
  ctx.stroke()
  ctx.drawImage(img, cx - innerW / 2, cy - innerH / 2, innerW, innerH)
  ctx.restore()
  return w
}
