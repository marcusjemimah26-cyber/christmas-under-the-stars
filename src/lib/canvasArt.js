// Shared drawing helpers for the photo frame and raffle tickets.

export const PALETTE = {
  night: '#16030a',
  burgundyDeep: '#2a0610',
  burgundy: '#4a0d1d',
  burgundyLight: '#6e1529',
  red: '#c4142f',
  gold: '#d6b46c',
  goldLight: '#f0dcae',
  goldDeep: '#a8823e',
  cream: '#fbf6ee',
  white: '#ffffff',
}

/** Deterministic PRNG so the decorative stars are identical on every device. */
export function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function goldGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, PALETTE.goldDeep)
  g.addColorStop(0.35, PALETTE.goldLight)
  g.addColorStop(0.6, PALETTE.gold)
  g.addColorStop(1, PALETTE.goldDeep)
  return g
}

/** Four-point sparkle star with a soft glow. */
export function drawSparkle(ctx, x, y, r, color = PALETTE.goldLight, glow = true) {
  ctx.save()
  if (glow) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6)
    g.addColorStop(0, 'rgba(255,236,190,0.45)')
    g.addColorStop(1, 'rgba(255,236,190,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r * 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = color
  ctx.beginPath()
  const w = r * 0.16
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x + w, y - w, x + r, y)
  ctx.quadraticCurveTo(x + w, y + w, x, y + r)
  ctx.quadraticCurveTo(x - w, y + w, x - r, y)
  ctx.quadraticCurveTo(x - w, y - w, x, y - r)
  ctx.fill()
  ctx.restore()
}

export function drawStarfield(ctx, { x = 0, y = 0, w, h, seed = 7, count = 120, sparkles = 6, maxR = 2.4, sparkleMin = 8, sparkleMax = 20 }) {
  const rnd = seededRandom(seed)
  ctx.save()
  for (let i = 0; i < count; i++) {
    const sx = x + rnd() * w
    const sy = y + rnd() * h
    const r = 0.6 + rnd() * (maxR - 0.6)
    const a = 0.15 + rnd() * 0.7
    ctx.fillStyle = rnd() > 0.75 ? `rgba(240,220,174,${a})` : `rgba(255,255,255,${a})`
    ctx.beginPath()
    ctx.arc(sx, sy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < sparkles; i++) {
    drawSparkle(ctx, x + rnd() * w, y + rnd() * h, sparkleMin + rnd() * (sparkleMax - sparkleMin))
  }
  ctx.restore()
}

/** Text with manual letter-spacing (works in every browser, unlike ctx.letterSpacing). */
export function spacedText(ctx, text, x, y, spacing = 0, align = 'center', mode = 'fill') {
  const chars = [...text]
  const widths = chars.map((c) => ctx.measureText(c).width)
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const prevAlign = ctx.textAlign
  ctx.textAlign = 'left'
  chars.forEach((c, i) => {
    if (mode === 'stroke') ctx.strokeText(c, cx, y)
    else ctx.fillText(c, cx, y)
    cx += widths[i] + spacing
  })
  ctx.textAlign = prevAlign
  return total
}

export function measureSpaced(ctx, text, spacing = 0) {
  const chars = [...text]
  return chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + spacing * (chars.length - 1)
}

/** Largest font size (<= max) at which text fits in maxWidth. fontTpl uses {size}. */
export function fitFont(ctx, text, fontTpl, max, min, maxWidth, spacing = 0) {
  let size = max
  for (; size > min; size -= 2) {
    ctx.font = fontTpl.replace('{size}', size)
    if (measureSpaced(ctx, text, spacing) <= maxWidth) break
  }
  ctx.font = fontTpl.replace('{size}', size)
  return size
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** Arch: semicircular top, gently rounded bottom corners. */
export function archPath(ctx, x, y, w, h, bottomR = 36) {
  const r = w / 2
  ctx.beginPath()
  ctx.moveTo(x, y + r)
  ctx.arc(x + r, y + r, r, Math.PI, 0, false)
  ctx.lineTo(x + w, y + h - bottomR)
  ctx.arcTo(x + w, y + h, x + w - bottomR, y + h, bottomR)
  ctx.lineTo(x + bottomR, y + h)
  ctx.arcTo(x, y + h, x, y + h - bottomR, bottomR)
  ctx.closePath()
}

/** Thin gold rule with a sparkle in the middle. */
export function drawDivider(ctx, cx, y, halfWidth, sparkleR = 12) {
  ctx.save()
  const gl = ctx.createLinearGradient(cx - halfWidth, y, cx, y)
  gl.addColorStop(0, 'rgba(214,180,108,0)')
  gl.addColorStop(1, 'rgba(214,180,108,0.9)')
  const gr = ctx.createLinearGradient(cx, y, cx + halfWidth, y)
  gr.addColorStop(0, 'rgba(214,180,108,0.9)')
  gr.addColorStop(1, 'rgba(214,180,108,0)')
  ctx.lineWidth = 2
  ctx.strokeStyle = gl
  ctx.beginPath()
  ctx.moveTo(cx - halfWidth, y)
  ctx.lineTo(cx - sparkleR * 2, y)
  ctx.stroke()
  ctx.strokeStyle = gr
  ctx.beginPath()
  ctx.moveTo(cx + sparkleR * 2, y)
  ctx.lineTo(cx + halfWidth, y)
  ctx.stroke()
  ctx.restore()
  drawSparkle(ctx, cx, y, sparkleR, PALETTE.goldLight, false)
}
