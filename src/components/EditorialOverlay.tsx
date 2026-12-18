'use client';

import { useAppStore } from '@/store/appStore';
import { PRODUCTS, type ProductId } from '@/data/products';
import { soundEngine } from '@/audio/SoundEngine';
import './EditorialOverlay.css';

interface EditorialOverlayProps {
  scrollProgress: number;
  onInspect: (id: ProductId) => void;
}

interface EditorialBeat {
  eyebrow: string;
  title: string;
  body: string;
  pieceId?: ProductId;
}

export function EditorialOverlay({ scrollProgress, onInspect }: EditorialOverlayProps) {
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const loadingProgress = useAppStore((s) => s.loadingProgress);

  if (inspectedPiece !== null || loadingProgress < 1 || scrollProgress >= 0.79) {
    return null;
  }

  let beat: EditorialBeat;
  if (scrollProgress < 0.08) {
    beat = {
      eyebrow: 'ABUP 2027 · SHOWROOM INTERATIVO',
      title: 'Vidro 100% Reciclado. Luz Brasileira.',
      body: 'Role para abrir o portal de freijó e percorrer a coleção Vitazza em escala real.',
    };
  } else if (scrollProgress < 0.24) {
    beat = {
      eyebrow: '01 · ECONOMIA CIRCULAR',
      title: 'Da Cooperativa ao Forno em Mogi das Cruzes',
      body: 'Cacos de vidro 100% reciclados ganham nova forma em tonalidade verde-água natural, sem pigmentação artificial.',
    };
  } else if (scrollProgress < 0.52) {
    beat = {
      eyebrow: '02 · SALA DE JANTAR · LINHA FOLHAS',
      title: PRODUCTS.folhas.name,
      body: '24 pétalas radiais (12 folhas com nervuras de samambaia no verso + 12 pétalas lisas intercaladas). Ø 39 cm × 9,5 cm.',
      pieceId: 'folhas',
    };
  } else {
    beat = {
      eyebrow: '03 · LOUNGE & APARADOR · LINHA ZAFIRA',
      title: PRODUCTS.zafira.name,
      body: 'Malha densa de losangos facetados no verso, anel concêntrico espesso e pedestal campânula com 52 caneluras verticais.',
      pieceId: 'zafira',
    };
  }

  return (
    <aside className="editorial-overlay" aria-live="polite">
      <div className="editorial-card">
        <span className="editorial-eyebrow">{beat.eyebrow}</span>
        <h1 className="editorial-title">{beat.title}</h1>
        <p className="editorial-body">{beat.body}</p>

        {beat.pieceId ? (
          <button
            type="button"
            className="editorial-cta"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              onInspect(beat.pieceId!);
            }}
          >
            Inspecionar em 3D (360° + Verso)
          </button>
        ) : (
          <div className="editorial-scroll-cue" aria-hidden="true">
            <span className="editorial-scroll-line" />
            <span>Role para avançar</span>
          </div>
        )}
      </div>

      <div className="editorial-progress-rail" aria-hidden="true">
        <div
          className="editorial-progress-thumb"
          style={{ transform: `scaleY(${Math.min(1, Math.max(0.03, scrollProgress))})` }}
        />
      </div>
    </aside>
  );
}
