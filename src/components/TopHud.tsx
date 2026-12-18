'use client';

import { CHAPTERS } from '@/data/products';
import { useAppStore, type QualityMode } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import './TopHud.css';

interface TopHudProps {
  onSelectChapter: (scrollT: number) => void;
  onToggleSound: () => void;
  onToggleAutoTour: () => void;
  onToggleQuality: (next: QualityMode) => void;
}

export function TopHud({
  onSelectChapter,
  onToggleSound,
  onToggleAutoTour,
  onToggleQuality,
}: TopHudProps) {
  const activeChapter = useAppStore((s) => s.activeChapter);
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const autoTour = useAppStore((s) => s.autoTour);
  const quality = useAppStore((s) => s.quality);

  if (inspectedPiece !== null) return null;

  return (
    <header className="top-hud" aria-label="Navegação do Showroom Vitazza">
      <div className="top-hud-brand">
        <span className="top-hud-logo">VITAZZA</span>
        <span className="top-hud-sep" aria-hidden="true">·</span>
        <span className="top-hud-event">ABUP 2027</span>
      </div>

      <nav className="top-hud-chapters" aria-label="Capítulos do percurso">
        {CHAPTERS.map((chapter) => {
          const isActive = activeChapter === chapter.id;
          return (
            <button
              key={chapter.id}
              type="button"
              className={`top-hud-pill${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playClick();
                onSelectChapter(chapter.scrollT);
              }}
            >
              <span className="top-hud-code">{chapter.code}</span>
              <span className="top-hud-label">{chapter.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="top-hud-actions">
        <button
          type="button"
          className={`top-hud-action${autoTour ? ' is-on' : ''}`}
          aria-pressed={autoTour}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            onToggleAutoTour();
          }}
          title="Modo Tour Automático para estande (pausa ao toque/mouse)"
        >
          <span className="top-hud-led" aria-hidden="true" />
          <span>{autoTour ? 'Tour Ativo' : 'Tour Auto'}</span>
        </button>

        <button
          type="button"
          className={`top-hud-action${soundEnabled ? ' is-on' : ''}`}
          aria-pressed={soundEnabled}
          onClick={onToggleSound}
          title="Ativar ou silenciar áudio procedural"
        >
          <span>Som {soundEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          className="top-hud-action"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            onToggleQuality(quality === 'high' ? 'eco' : 'high');
          }}
          title="Alternar qualidade gráfica"
        >
          <span>{quality === 'high' ? 'Alta' : 'Eco'}</span>
        </button>
      </div>
    </header>
  );
}
