import { gallery, products } from '@/data/products'
import { useAppStore } from '@/store/useAppStore'
import { Icon, Rosette } from '../symbols'
import './EditorialOverlay.css'
export function EditorialOverlay({ travel }: { travel: (p: number) => void }) {
  const { inspectedPiece, activeChapter } = useAppStore()
  const product = activeChapter === 2 ? products.folhas : products.zafira
  return (
    <div className="editorial" hidden={!!inspectedPiece}>
      <div className="intro" id="intro">
        <div className="brand-hero">
          <Rosette />
          <h1>Casa Vitazza</h1>
          <p>Design brasileiro em vidro 100% reciclado.</p>
        </div>
        <button className="enter" onClick={() => travel(0.097)}>
          <span>
            <Icon name="down" size={22} />
          </span>
          <b className="eyebrow">Role para entrar</b>
        </button>
      </div>
      <div className="story" id="story" aria-label="O ciclo do vidro">
        {gallery.map(([name, body], i) => (
          <section key={name}>
            <p className="eyebrow">O ciclo do vidro &nbsp; / &nbsp; 0{i + 1}</p>
            <h2>{name}</h2>
            <p>{body}</p>
          </section>
        ))}
      </div>
      {(activeChapter === 2 || activeChapter === 3) && (
        <section className="piece-label">
          <p className="eyebrow">{product.type}</p>
          <h2>{product.title}</h2>
        </section>
      )}
      <section className="manifesto" id="manifesto">
        <Rosette />
        <span className="eyebrow">Manifesto Vitazza</span>
        <h2>
          O vidro volta
          <br />à mesa.
        </h2>
        <p>
          Em Mogi das Cruzes, transformamos cacos de vidro em peças para a casa brasileira. Cada relevo
          guarda um pouco dessa história. Cada mesa dá continuidade a ela.
        </p>
        <button onClick={() => travel(1)}>
          Solicitar catálogo <Icon name="down" size={16} />
        </button>
      </section>
    </div>
  )
}
