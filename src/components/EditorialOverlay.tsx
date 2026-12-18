'use client';

import type { RefObject } from 'react';
import { useAppStore } from '@/store/appStore';
import { PRODUCTS, type ProductId } from '@/data/products';
import { soundEngine } from '@/audio/SoundEngine';
import './EditorialOverlay.css';

interface EditorialOverlayProps {
  beatIndex: number; // 0 = Portal, 1 = Galeria, 2 = Folhas, 3 = Zafira, 4 = Act 5 (hidden)
  progressThumbRef: RefObject<HTMLDivElement | null>;
  onInspect: (id: ProductId) => void;
}

interface EditorialBeat {
  eyebrow: string;
  title: string;
  body: string;
  pieceId?: ProductId;
}

const BEATS: readonly EditorialBeat[] = [
  {
    eyebrow: 'ABUP 2027 · SHOWROOM INTERATIVO',
    title: 'Vidro 100% Reciclado. Luz Brasileira.',
    body: 'Role para abrir o portal de freijó e percorrer a coleção Vitazza em escala real.',
  },
  {
    eyebrow: '01 · ECONOMIA CIRCULAR',
    title: 'Da Cooperativa ao Forno em Mogi das Cruzes',
    body: 'Cacos de vidro 100% reciclados ganham nova forma em tonalidade verde-água natural, sem pigmentação artificial.',
  },
  {
    eyebrow: '02 · SALA DE JANTAR · LINHA FOLHAS',
    title: PRODUCTS.folhas.name,
    body: '24 pétalas radiais (12 folhas com nervuras de samambaia no verso + 12 pétalas lisas intercaladas). Ø 39 cm × 9,5 cm.',
    pieceId: 'folhas',
  },
  {
    eyebrow: '03 · LOUNGE & APARADOR · LINHA ZAFIRA',
    title: PRODUCTS.zafira.name,
    body: 'Malha densa de losangos facetados no verso, anel concêntrico espesso e pedestal campânula com 52 caneluras verticais.',
    pieceId: 'zafira',
  },
];

export function EditorialOverlay({
  beatIndex,
  progressThumbRef,
  onInspect,
}: EditorialOverlayProps) {
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const loadingProgress = useAppStore((s) => s.loadingProgress);

  if (inspectedPiece !== null || loadingProgress < 1 || beatIndex >= 4) {
    return null;
  }

  const beat = BEATS[beatIndex] ?? BEATS[0];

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
          ref={progressThumbRef}
          className="editorial-progress-thumb"
          style={{ transform: 'scaleY(0.03)' }}
        />
      </div>
    </aside>
  );
}
