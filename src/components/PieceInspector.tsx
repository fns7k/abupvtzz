'use client';

import { useState } from 'react';
import { PRODUCTS, PRODUCT_LIST, type ProductId } from '@/data/products';
import { useAppStore, type LightPreset } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import './PieceInspector.css';

interface PieceInspectorProps {
  onClose: () => void;
  onSwitchPiece: (id: ProductId) => void;
  onChangeLight: (preset: LightPreset) => void;
  onToggleMoldView: (enabled: boolean) => void;
}

const LIGHT_PRESETS: Array<{ id: LightPreset; label: string }> = [
  { id: 'golden', label: 'Golden Hour' },
  { id: 'studio', label: 'Estúdio ABUP' },
  { id: 'gallery', label: 'Galeria Noturna' },
];

export function PieceInspector({
  onClose,
  onSwitchPiece,
  onChangeLight,
  onToggleMoldView,
}: PieceInspectorProps) {
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const lightPreset = useAppStore((s) => s.lightPreset);
  const moldView = useAppStore((s) => s.moldView);
  const [sheetExpanded, setSheetExpanded] = useState(true);

  if (inspectedPiece === null) return null;

  const product = PRODUCTS[inspectedPiece];
  const isDarkTheme = lightPreset === 'gallery';

  return (
    <section
      className={`piece-inspector${isDarkTheme ? ' is-dark' : ''}`}
      role="dialog"
      aria-modal="false"
      aria-label={`Inspeção 3D: ${product.name}`}
    >
      {/* Top Bar: Quick Switcher + Voltar ao Ambiente */}
      <div className="inspector-topbar">
        <div className="inspector-switcher" role="tablist" aria-label="Alternar peça em inspeção">
          {PRODUCT_LIST.map((item) => {
            const active = item.id === inspectedPiece;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`inspector-tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  if (!active) {
                    soundEngine.unlock();
                    soundEngine.playClick();
                    onSwitchPiece(item.id);
                  }
                }}
              >
                {item.shortName}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="inspector-close-btn"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            onClose();
          }}
        >
          <span>Voltar ao Ambiente</span>
          <kbd className="inspector-kbd">ESC</kbd>
        </button>
      </div>

      {/* Right Technical Datasheet Glassmorphism Panel */}
      <aside className={`inspector-sheet${sheetExpanded ? ' is-open' : ' is-collapsed'}`}>
        <div className="inspector-sheet-header">
          <div>
            <span className="inspector-line">{product.line} · {product.category}</span>
            <h2 className="inspector-name">{product.name}</h2>
          </div>
          <button
            type="button"
            className="inspector-sheet-toggle"
            aria-expanded={sheetExpanded}
            onClick={() => setSheetExpanded((v) => !v)}
          >
            {sheetExpanded ? 'Ocultar ficha' : 'Ficha técnica'}
          </button>
        </div>

        {sheetExpanded && (
          <div className="inspector-sheet-body">
            <dl className="inspector-specs">
              <div className="inspector-spec-row">
                <dt>Dimensões Reais</dt>
                <dd>{product.dimensionsLabel}</dd>
              </div>
              <div className="inspector-spec-row">
                <dt>Matéria-Prima</dt>
                <dd>{product.material}</dd>
              </div>
              <div className="inspector-spec-row">
                <dt>Tonalidade</dt>
                <dd>{product.finish}</dd>
              </div>
              <div className="inspector-spec-row">
                <dt>Peso Aproximado</dt>
                <dd>{product.weightApprox}</dd>
              </div>
            </dl>

            <div className="inspector-detail-block">
              <h3>Geometria &amp; Relevo</h3>
              <p>{product.reliefSummary}</p>
            </div>

            <div className="inspector-detail-block">
              <h3>Óptica &amp; Reflexo</h3>
              <p>{product.opticalSummary}</p>
            </div>

            <div className="inspector-care-box">
              <h3>Cuidados de Uso</h3>
              <p>{product.careInstructions}</p>
            </div>
          </div>
        )}
      </aside>

      {/* Bottom Floating Light Preset + Mold View Controls */}
      <div className="inspector-bottombar">
        <div className="inspector-controls-group">
          <div className="inspector-lights" role="group" aria-label="Preset de iluminação">
            {LIGHT_PRESETS.map((preset) => {
              const active = lightPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`inspector-light-btn${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playClick();
                    onChangeLight(preset.id);
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`inspector-mold-btn${moldView ? ' is-active' : ''}`}
            aria-pressed={moldView}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              onToggleMoldView(!moldView);
            }}
          >
            <span className="inspector-mold-dot" aria-hidden="true" />
            <span>Modo Molde / Relevo</span>
          </button>
        </div>

        <p className="inspector-hint">
          Arraste 360° (inclusive por baixo para ver o relevo do verso) · Role/pinça para zoom macro
        </p>
      </div>
    </section>
  );
}
