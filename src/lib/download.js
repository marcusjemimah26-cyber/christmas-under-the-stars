export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), type, quality),
  )
}

/** True when the device can share files natively (most phones) — best way to save to the Photos app. */
export function canShareFile(file) {
  try {
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export async function shareFile(file, text) {
  try {
    await navigator.share({ files: [file], text })
    return true
  } catch (e) {
    if (e?.name === 'AbortError') return false
    throw e
  }
}

export function toCSV(rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    // Guard against spreadsheet formula injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  return rows.map((r) => r.map(esc).join(',')).join('\r\n')
}

export function downloadCSV(rows, filename) {
  downloadBlob(new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8' }), filename)
}
