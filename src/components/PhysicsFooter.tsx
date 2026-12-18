'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { BRAND } from '@/data/brand';
import { useAppStore } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import './PhysicsFooter.css';

interface PhysicsFooterProps {
  scrollProgress: number;
  scrollVelocity: number;
  onDropLetters: () => void;
}

export function PhysicsFooter({
  scrollProgress,
  scrollVelocity,
  onDropLetters,
}: PhysicsFooterProps) {
  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>('');

  const isVisible = inspectedPiece === null && scrollProgress >= 0.79;

  // Dynamic variable Archivo font width driven smoothly by scroll velocity
  const velocityBoost = Math.min(28, Math.abs(scrollVelocity) * 1.4);
  const wdth = Math.round(96 + velocityBoost);

  useEffect(() => {
    if (!qrModalOpen || qrSvg) return;
    void QRCode.toString(BRAND.catalogQrUrl, {
      type: 'svg',
      margin: 1,
      width: 220,
      color: {
        dark: '#1b2b25',
        light: '#ffffff',
      },
    }).then((svg) => setQrSvg(svg));
  }, [qrModalOpen, qrSvg]);

  useEffect(() => {
    if (!qrModalOpen) return undefined;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setQrModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [qrModalOpen]);

  if (!isVisible) return null;

  const opacity = Math.min(1, (scrollProgress - 0.79) / 0.08);

  return (
    <section
      className="physics-footer"
      style={{ opacity }}
      aria-label="Manifesto Vitazza e Rodapé Interativo"
    >
      {/* Top Manifesto Header — dynamic Archivo variable width */}
      <div className="physics-manifesto">
        <span className="physics-eyebrow">
          04 · MANIFESTO CIRCULAR · {BRAND.location.toUpperCase()}
        </span>
        <h2
          className="physics-headline"
          style={{ fontVariationSettings: `"wdth" ${wdth}, "wght" 700` }}
        >
          VIDRO QUE RENASCE EM FORMA DE ARTE
        </h2>
        <p className="physics-sub">
          {BRAND.originDescription} Arraste ou arremesse as letras de vidro reciclado abaixo.
        </p>
      </div>

      {/* Center space stays 100% pointer-events:none so user can grab/throw the 3D cannon-es VITAZZA glass letters */}
      <div className="physics-stage-controls">
        <button
          type="button"
          className="physics-drop-btn"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            onDropLetters();
          }}
        >
          Soltar letras VITAZZA novamente
        </button>
      </div>

      {/* Bottom Official Vitazza Footer & Catalog QR Trigger */}
      <footer className="physics-bottom-bar">
        <div className="physics-brand-meta">
          <div className="physics-brand-row">
            <strong>{BRAND.name}</strong>
            <span>·</span>
            <span>{BRAND.location}</span>
            <span>·</span>
            <span>{BRAND.event}</span>
          </div>
          <p className="physics-lines">
            Linhas: {BRAND.portfolioLines.join(' · ')}
          </p>
        </div>

        <div className="physics-links">
          <a href={BRAND.siteUrl} target="_blank" rel="noreferrer" className="physics-link">
            vitazza.com.br
          </a>
          <a href={BRAND.instagramUrl} target="_blank" rel="noreferrer" className="physics-link">
            {BRAND.instagramHandle}
          </a>
          <a href={BRAND.whatsappB2BUrl} target="_blank" rel="noreferrer" className="physics-link">
            WhatsApp B2B
          </a>
          <button
            type="button"
            className="physics-catalog-btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              setQrModalOpen(true);
            }}
          >
            Solicitar Catálogo ABUP 2027
          </button>
        </div>
      </footer>

      {/* Offline Locally-Generated QR Code Modal */}
      {qrModalOpen && (
        <div
          className="qr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          onClick={() => setQrModalOpen(false)}
        >
          <div className="qr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="qr-modal-head">
              <div>
                <span className="qr-modal-kicker">ATENDIMENTO B2B · {BRAND.event}</span>
                <h3 id="qr-modal-title">Catálogo Digital Vitazza</h3>
              </div>
              <button
                type="button"
                className="qr-modal-close"
                aria-label="Fechar modal"
                onClick={() => setQrModalOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="qr-code-frame">
              {qrSvg ? (
                <div
                  className="qr-code-svg"
                  aria-label="QR Code gerado localmente para solicitar o Catálogo ABUP 2027"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="qr-code-loading">Gerando QR Code local…</div>
              )}
            </div>

            <p className="qr-modal-desc">
              Aponte a câmera para acessar o catálogo oficial da Vitazza e conhecer todo o
              portfólio em vidro 100% reciclado ({BRAND.portfolioCategories.slice(0, 5).join(', ')} e mais).
            </p>

            <div className="qr-modal-channels">
              <div className="qr-channel-row">
                <span>Site Oficial</span>
                <strong>{BRAND.siteUrl.replace('https://', '')}</strong>
              </div>
              <div className="qr-channel-row">
                <span>Instagram</span>
                <strong>{BRAND.instagramHandle}</strong>
              </div>
              <div className="qr-channel-row">
                <span>WhatsApp Comercial B2B</span>
                <strong>
                  <a href={BRAND.whatsappB2BUrl} target="_blank" rel="noreferrer">
                    {BRAND.whatsappB2B}
                  </a>
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
