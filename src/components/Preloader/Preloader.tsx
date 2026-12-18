import { useAppStore } from '@/store/useAppStore'
import { Rosette } from '../symbols'
import './Preloader.css'
export function Preloader() {
  const { loadingProgress: p } = useAppStore()
  return (
    <div
      role="progressbar"
      aria-label="Preparando showroom"
      aria-valuenow={p}
      className={'preload' + (p === 100 ? ' ready' : '')}
    >
      <Rosette />
      <span style={{ fontVariationSettings: '"wdth" ' + (75 + p * 0.5) }}>{p}%</span>
      <div>
        <i style={{ transform: 'scaleX(' + p / 100 + ')' }} />
      </div>
      <p className="eyebrow">Vitazza · ABUP 2027</p>
    </div>
  )
}
