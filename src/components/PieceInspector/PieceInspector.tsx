import { useEffect, useRef } from 'react'
import { care, material, products } from '@/data/products'
import { set, useAppStore, type Piece } from '@/store/useAppStore'
import { Icon } from '../symbols'
import './PieceInspector.css'
const lights = [
  ['golden', 'Golden Hour'],
  ['studio', 'Estúdio ABUP'],
  ['night', 'Galeria Noturna'],
] as const
export function PieceInspector({
  inspect,
  zoom,
  rotateLight,
}: {
  rotateLight: (degrees: number) => void
  inspect: (id: Piece | null) => void
  zoom: (factor: number) => void
}) {
  const { inspectedPiece: id, moldView, lightPreset } = useAppStore()
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (id) back.current?.focus({ preventScroll: true })
  }, [id])
  if (!id) return null
  const product = products[id],
    other = id === 'folhas' ? 'zafira' : 'folhas'
  return (
    <section
      className={'inspection ' + lightPreset}
      role="dialog"
      aria-modal="true"
      aria-label={'Inspeção 3D · ' + product.name}
    >
      <button ref={back} className="i-btn return" onClick={() => inspect(null)}>
        <Icon name="back" size={18} />
        Voltar ao Ambiente
      </button>
      <button className="i-btn swap" onClick={() => inspect(other)}>
        Ver {products[other].title}
        <Icon name="next" size={18} />
      </button>
      <article className="facts" data-lenis-prevent>
        <p className="eyebrow">{product.type}</p>
        <h2>{product.title}</h2>
        <div className="specs">
          <span>{product.size}</span>
          <span>{material}</span>
        </div>
        <p className="detail">{product.detail}</p>
        <fieldset>
          <legend className="eyebrow">Iluminação</legend>
          {lights.map(([key, label]) => (
            <button
              key={key}
              className={key}
              aria-pressed={key === lightPreset}
              onClick={() => set({ lightPreset: key })}
            >
              <i />
              {label}
            </button>
          ))}
        </fieldset>
        <label className="light-turn">
          <Icon name="sun" size={16} />
          Girar luz
          <input
            type="range"
            aria-label="Girar luz"
            min="-180"
            max="180"
            defaultValue="0"
            onChange={(e) => rotateLight(e.currentTarget.valueAsNumber)}
          />
        </label>
        <button className="mold" aria-pressed={moldView} onClick={() => set({ moldView: !moldView })}>
          <Icon name="cube" size={17} />
          Modo Molde / Relevo
          <i />
        </button>
        <details>
          <summary>
            Cuidados de uso
            <Icon name="chevron" size={16} />
          </summary>
          <p>{care}</p>
        </details>
        <span className="badge">
          <Icon name="recycle" size={16} />
          Economia circular
        </span>
      </article>
      <div className="orbitbar">
        <button aria-label="Afastar" onClick={() => zoom(1.15)}>
          <Icon name="minus" size={17} />
        </button>
        <span>
          <Icon name="orbit" size={19} />
          Arraste para girar
        </span>
        <button aria-label="Aproximar" onClick={() => zoom(0.86)}>
          <Icon name="plus" size={17} />
        </button>
      </div>
    </section>
  )
}
