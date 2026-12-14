import { useEffect } from 'react'
import { Icon } from './Icons'

export default function Modal({ title, onClose, children, wide = false, dismissable = true }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) onClose?.() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose, dismissable])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && dismissable) onClose?.() }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          {dismissable && (
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close"><Icon.Close /></button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}
