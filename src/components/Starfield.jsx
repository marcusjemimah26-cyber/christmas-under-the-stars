import { useMemo } from 'react'
import { seededRandom } from '../lib/canvasArt'

export default function Starfield({ count = 70, seed = 12 }) {
  const stars = useMemo(() => {
    const r = seededRandom(seed)
    return Array.from({ length: count }, (_, i) => {
      const size = 1 + r() * 2.2
      return {
        key: i,
        g: r() > 0.7,
        style: {
          left: `${r() * 100}%`, top: `${r() * 100}%`, width: size, height: size,
          '--o': (0.25 + r() * 0.6).toFixed(2), '--d': `${3 + r() * 5}s`, '--delay': `${-r() * 6}s`,
        },
      }
    })
  }, [count, seed])
  return (
    <div className="starfield" aria-hidden="true">
      {stars.map((s) => <i key={s.key} className={s.g ? 'g' : ''} style={s.style} />)}
    </div>
  )
}
