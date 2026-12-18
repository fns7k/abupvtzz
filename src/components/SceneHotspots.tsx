'use client';

import type { RefObject } from 'react';
import { PRODUCT_LIST, type ProductId } from '@/data/products';
import { useAppStore } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import './SceneHotspots.css';

interface SceneHotspotsProps {
  hotspotRefs: RefObject<Record<ProductId, HTMLButtonElement | null>>;
  onInspect: (id: ProductId) => void;
}

export function SceneHotspots({ hotspotRefs, onInspect }: SceneHotspotsProps) {
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);

  if (inspectedPiece !== null) return null;

  return (
    <div className="scene-hotspots" aria-label="Peças interativas em destaque">
      {PRODUCT_LIST.map((product) => (
        <button
          key={product.id}
          ref={(el) => {
            if (hotspotRefs.current) {
              hotspotRefs.current[product.id] = el;
            }
          }}
          type="button"
          className="scene-hotspot-btn"
          data-product-id={product.id}
          style={{ opacity: 0, transform: 'translate3d(-999px, -999px, 0)' }}
          onMouseEnter={() => soundEngine.playHover()}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            onInspect(product.id);
          }}
        >
          <span className="scene-hotspot-pulse" aria-hidden="true" />
          <span className="scene-hotspot-text">
            <span className="scene-hotspot-name">{product.shortName}</span>
            <span className="scene-hotspot-cta">{product.hotspotLabel}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
