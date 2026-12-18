'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/store/appStore';
import { BRAND } from '@/data/brand';
import './Preloader.css';

export function Preloader() {
  const progress = useAppStore((s) => s.loadingProgress);
  const [hidden, setHidden] = useState(false);

  const clamped = Math.min(1, Math.max(0, progress));
  const pct = Math.round(clamped * 100);
  // Real loading progress directly drives Archivo variable axis wdth: 75 -> 125
  const wdth = Math.round(75 + clamped * 50);

  useEffect(() => {
    if (clamped >= 1) {
      const timer = window.setTimeout(() => setHidden(true), 620);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [clamped]);

  if (hidden) return null;

  const statusText =
    clamped < 0.4
      ? 'Carregando arquitetura e decodificadores Draco locais'
      : clamped < 0.78
        ? 'Preparando vidro 100% reciclado e mapas ópticos PBR'
        : clamped < 0.99
          ? 'Compilando shaders GLSL e reflexos do showroom'
          : 'Showroom Vitazza ABUP 2027 pronto';

  return (
    <div
      className={`preloader${clamped >= 1 ? ' is-done' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Carregando showroom Vitazza: ${pct}%`}
    >
      <div className="preloader-inner">
        <div className="preloader-eyebrow">
          <span>{BRAND.event}</span>
          <span className="preloader-dot" aria-hidden="true" />
          <span>{BRAND.location}</span>
        </div>

        <div
          className="preloader-wordmark"
          style={{ fontVariationSettings: `"wdth" ${wdth}, "wght" 700` }}
        >
          VITAZZA
        </div>

        <div className="preloader-bar-wrap" aria-hidden="true">
          <div className="preloader-bar-fill" style={{ transform: `scaleX(${clamped})` }} />
        </div>

        <div className="preloader-meta">
          <span className="preloader-status">{statusText}</span>
          <span className="preloader-pct">{String(pct).padStart(3, '0')}%</span>
        </div>
      </div>
    </div>
  );
}
