import { useAppStore, type Piece } from '@/store/useAppStore'
import { products } from '@/data/products'
import { Icon } from '../symbols'
import './SceneHotspots.css'
export function SceneHotspots({ inspect }: { inspect: (id: Piece) => void }) {
  const { inspectedPiece, activeChapter } = useAppStore()
  const id = activeChapter === 2 ? 'folhas' : 'zafira'
  return (
    <div hidden={!!inspectedPiece || activeChapter === 4 || activeChapter === 1}>
      <button
        id="spot"
        className="spot"
        aria-label={'Explorar ' + products[id].name + ' em 3D'}
        onClick={() => inspect(id)}
      >
        <span className="spot-ring">
          <Icon name="plus" size={21} />
        </span>
        <span>Clique para explorar em 3D</span>
      </button>
      <div id="magnet" className="magnet" aria-hidden>
        <i />
        <span>{products[id].name}</span>
      </div>
    </div>
  )
}
