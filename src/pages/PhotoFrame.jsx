import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icons'
import Modal from '../components/Modal'
import { ensureFonts } from '../lib/fonts'
import { loadLogo } from '../lib/logo'
import { FRAME_H, FRAME_W, clampTransform, defaultTransform, loadPhoto, renderComposite, renderFinal } from '../lib/frame'
import { canShareFile, downloadBlob, shareFile } from '../lib/download'
import { EVENT } from '../config'
import confetti from 'canvas-confetti'

const PREVIEW_SCALE = 2 / 3 // preview canvas is 720 × 1280
const MAX_ZOOM = 4
const ACCEPTED = ['image/jpeg', 'image/png', 'image/jpg']
const FILE_NAME = 'ill-be-there-christmas-under-the-stars.jpg'

function isAccepted(file) {
  if (ACCEPTED.includes(file.type)) return true
  return /\.(jpe?g|png)$/i.test(file.name)
}

export default function PhotoFrame() {
  const canvasRef = useRef(null)
  const fileRef = useRef(null)
  const pointers = useRef(new Map())
  const tRef = useRef(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [img, setImg] = useState(null)
  const [transform, setTransformState] = useState(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState(false)
  const [result, setResult] = useState(null) // { url, blob }
  const [generating, setGenerating] = useState(false)

  useEffect(() => { document.title = "I'll Be There! · Christmas Under the Stars" }, [])
  useEffect(() => { Promise.all([ensureFonts(), loadLogo()]).then(() => setFontsReady(true)) }, [])

  const setTransform = useCallback((updater) => {
    setTransformState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      tRef.current = next
      return next
    })
  }, [])

  // Redraw preview
  useEffect(() => {
    if (!fontsReady) return
    const canvas = canvasRef.current
    if (!canvas) return
    const id = requestAnimationFrame(() => {
      const ctx = canvas.getContext('2d')
      ctx.setTransform(PREVIEW_SCALE, 0, 0, PREVIEW_SCALE, 0, 0)
      renderComposite(ctx, { img, transform, name })
    })
    return () => cancelAnimationFrame(id)
  }, [fontsReady, img, transform, name])

  const handleFile = async (file) => {
    setError('')
    if (!file) return
    if (!isAccepted(file)) { setError('Please choose a JPG, JPEG or PNG image.'); return }
    if (file.size > 30 * 1024 * 1024) { setError('That image is too large (max 30 MB). Please choose a smaller photo.'); return }
    setLoading(true)
    try {
      const photo = await loadPhoto(file)
      setImg(photo)
      setTransform(defaultTransform(photo))
    } catch {
      setError("We couldn't read that image. Please try a different JPG or PNG photo.")
    } finally {
      setLoading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // ----- drag / pinch -----
  const toCanvasUnits = () => {
    const rect = canvasRef.current.getBoundingClientRect()
    return FRAME_W / rect.width
  }

  const onPointerDown = (e) => {
    if (!img) { fileRef.current?.click(); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setDragging(true)
  }

  const onPointerMove = (e) => {
    const map = pointers.current
    if (!img || !map.has(e.pointerId)) return
    const prev = map.get(e.pointerId)
    const cur = { x: e.clientX, y: e.clientY }
    const k = toCanvasUnits()
    if (map.size === 1) {
      const dx = (cur.x - prev.x) * k
      const dy = (cur.y - prev.y) * k
      setTransform((t) => clampTransform(img, { ...t, cx: t.cx + dx, cy: t.cy + dy }))
    } else if (map.size === 2) {
      const [otherId] = [...map.keys()].filter((id) => id !== e.pointerId)
      const other = map.get(otherId)
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y)
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y)
      const midDx = ((cur.x - prev.x) / 2) * k
      const midDy = ((cur.y - prev.y) / 2) * k
      if (d0 > 0) {
        setTransform((t) => clampTransform(img, {
          ...t,
          zoom: Math.min(MAX_ZOOM, Math.max(1, t.zoom * (d1 / d0))),
          cx: t.cx + midDx,
          cy: t.cy + midDy,
        }))
      }
    }
    map.set(e.pointerId, cur)
  }

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) setDragging(false)
  }

  // mouse-wheel / trackpad zoom
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !img) return
    const onWheel = (e) => {
      e.preventDefault()
      const factor = Math.exp(-e.deltaY * 0.0015)
      setTransform((t) => clampTransform(img, { ...t, zoom: Math.min(MAX_ZOOM, Math.max(1, t.zoom * factor)) }))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [img, setTransform])

  const setZoom = (z) => setTransform((t) => clampTransform(img, { ...t, zoom: z }))
  const rotate = () => setTransform((t) => clampTransform(img, { ...t, rotation: (t.rotation + 90) % 360 }))
  const reset = () => setTransform(defaultTransform(img))

  const generate = async () => {
    if (!img) return
    setGenerating(true)
    try {
      await ensureFonts()
      const blob = await renderFinal({ img, transform: tRef.current || transform, name })
      if (result) URL.revokeObjectURL(result.url)
      setResult({ blob, url: URL.createObjectURL(blob) })
      confetti({ particleCount: 110, spread: 80, origin: { y: 0.4 }, colors: ['#d6b46c', '#f0dcae', '#c4142f', '#ffffff'], zIndex: 300 })
    } catch {
      setError('Something went wrong creating your picture. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  const file = result ? new File([result.blob], FILE_NAME, { type: 'image/jpeg' }) : null
  const shareable = file && canShareFile(file)

  return (
    <>
      <section className="page-head container">
        <span className="eyebrow both">Christmas Under the Stars</span>
        <h1><span className="script gold-text">I'll Be There!</span></h1>
        <p className="lead">Are you attending Christmas Under the Stars? Let everyone know. Add your photo to the official frame, then share it on your WhatsApp Status or Instagram Story.</p>
      </section>

      <section className="studio container">
        <div>
          <div className="preview-wrap">
            <canvas
              ref={canvasRef}
              width={FRAME_W * PREVIEW_SCALE}
              height={FRAME_H * PREVIEW_SCALE}
              className={`preview-canvas ${img ? '' : 'empty'} ${dragging ? 'dragging' : ''}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-label="Preview of your framed picture. Drag to move your photo, pinch or scroll to zoom."
              role="img"
            />
            {img && <div className="drag-hint">Drag to move · pinch to zoom</div>}
            {(!fontsReady || loading) && (
              <div className="drag-hint" style={{ animation: 'none' }}>
                <span className="spinner" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 8, width: 16, height: 16 }} />
                {loading ? 'Loading photo…' : 'Preparing frame…'}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="steps">
            <span className={!img ? 'on' : ''}>1 · Upload</span>
            <span className={img ? 'on' : ''}>2 · Adjust</span>
            <span className={result ? 'on' : ''}>3 · Download</span>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            className="sr-only"
            id="photo-input"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          {!img ? (
            <label
              htmlFor="photo-input"
              className={`dropzone ${over ? 'over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true) }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); handleFile(e.dataTransfer.files?.[0]) }}
            >
              <Icon.Upload />
              <strong>Upload your photo</strong>
              <span className="muted small">Tap to choose from your gallery or camera · JPG or PNG</span>
            </label>
          ) : (
            <div className="controls">
              <div className="control-row">
                <span className="label">Zoom</span>
                <input
                  type="range" min="1" max={MAX_ZOOM} step="0.01"
                  value={transform?.zoom ?? 1}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  aria-label="Zoom"
                />
              </div>
              <div className="btn-row">
                <button className="btn btn-sm" onClick={rotate}><Icon.Rotate />Rotate</button>
                <button className="btn btn-sm" onClick={reset}><Icon.Reset />Reset</button>
                <label htmlFor="photo-input" className="btn btn-sm" style={{ cursor: 'pointer' }}><Icon.Camera />Change photo</label>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="name">Your name on the frame <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
                <input id="name" className="input" maxLength={28} placeholder="e.g. Adaeze O." value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </div>
          )}

          {error && <div className="alert alert-error mt-2"><Icon.Alert />{error}</div>}

          <button className="btn btn-primary btn-lg btn-block mt-3" disabled={!img || generating} onClick={generate}>
            {generating ? <span className="spinner" /> : <Icon.Star />}
            {generating ? 'Creating…' : 'Generate My Picture'}
          </button>

          <p className="privacy mt-2"><Icon.Shield />Your photo is processed entirely on your device. It is never uploaded or stored on our servers.</p>
        </div>
      </section>

      {result && (
        <Modal title="Your picture is ready!" onClose={() => setResult(null)}>
          <img className="result-img" src={result.url} alt="Your finished I'll Be There graphic" />
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => downloadBlob(result.blob, FILE_NAME)}><Icon.Download />Download</button>
            {shareable && (
              <button className="btn btn-gold" onClick={() => shareFile(file, `I'll be at ${EVENT.name}! ${EVENT.hashtag}`).catch(() => {})}>
                <Icon.Share />Share / Save to Photos
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => setResult(null)}><Icon.Edit />Keep editing</button>
          </div>
          <p className="muted small center mt-2">1080 × 1920 — perfect for WhatsApp Status and Instagram Stories. On iPhone, tap “Share / Save to Photos”, or press and hold the image and choose “Save to Photos”.</p>
        </Modal>
      )}
    </>
  )
}
