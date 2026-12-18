'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { ProductId } from '@/data/products';
import { appStore, useAppStore, type LightPreset, type QualityMode } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import { SceneManager, type HotspotProjection } from '@/three/SceneManager';
import { Preloader } from './Preloader';
import { TopHud } from './TopHud';
import { SceneHotspots } from './SceneHotspots';
import { EditorialOverlay } from './EditorialOverlay';
import { PieceInspector } from './PieceInspector';
import { PhysicsFooter } from './PhysicsFooter';
import './ShowroomClient.css';

gsap.registerPlugin(ScrollTrigger);

function computeBeatIndex(t: number): number {
  if (t >= 0.79) return 4;
  if (t >= 0.52) return 3;
  if (t >= 0.24) return 2;
  if (t >= 0.08) return 1;
  return 0;
}

export function ShowroomClient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const progressThumbRef = useRef<HTMLDivElement | null>(null);
  const footerSectionRef = useRef<HTMLElement | null>(null);
  const footerHeadlineRef = useRef<HTMLHeadingElement | null>(null);
  const hotspotRefs = useRef<Record<ProductId, HTMLButtonElement | null>>({
    folhas: null,
    zafira: null,
  });

  const savedScrollYRef = useRef(0);
  const autoTourPausedUntilRef = useRef(0);
  const beatIndexRef = useRef(0);
  const scrollProgressRef = useRef(0);
  const rawVelocityRef = useRef(0);
  const smoothWdthRef = useRef(94);

  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  // Only discrete beat transitions trigger React updates (zero 60fps React re-renders during scroll!)
  const [beatIndex, setBeatIndex] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  const markUserActivity = useCallback(() => {
    autoTourPausedUntilRef.current = performance.now() + 8000;
  }, []);

  const handleOpenInspector = useCallback((id: ProductId) => {
    const current = appStore.getState().inspectedPiece;
    if (current === null) {
      savedScrollYRef.current = window.scrollY;
      lenisRef.current?.stop();
      document.documentElement.style.overflow = 'hidden';
    }
    appStore.setState({ inspectedPiece: id });
    sceneRef.current?.inspectPiece(id);
  }, []);

  const handleCloseInspector = useCallback(() => {
    if (appStore.getState().inspectedPiece === null) return;
    appStore.setState({
      inspectedPiece: null,
      moldView: false,
      lightPreset: 'golden',
    });
    sceneRef.current?.closeInspector(() => {
      document.documentElement.style.overflow = '';
      window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      lenisRef.current?.start();
    });
  }, []);

  const handleSwitchPiece = useCallback((id: ProductId) => {
    appStore.setState({ inspectedPiece: id });
    sceneRef.current?.inspectPiece(id);
  }, []);

  const handleChangeLight = useCallback((preset: LightPreset) => {
    appStore.setState({ lightPreset: preset });
    sceneRef.current?.applyLightPreset(preset);
  }, []);

  const handleToggleMoldView = useCallback((enabled: boolean) => {
    appStore.setState({ moldView: enabled });
    sceneRef.current?.setMoldView(enabled);
  }, []);

  const handleSelectChapter = useCallback(
    (scrollT: number) => {
      markUserActivity();
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetY = Math.round(scrollT * maxScroll);
      if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY, { duration: 1.25 });
      } else {
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    },
    [markUserActivity],
  );

  const handleToggleSound = useCallback(() => {
    const next = !appStore.getState().soundEnabled;
    appStore.setState({ soundEnabled: next });
    soundEngine.setEnabled(next);
    if (next) {
      soundEngine.playClick();
    }
  }, []);

  const handleToggleAutoTour = useCallback(() => {
    const next = !appStore.getState().autoTour;
    appStore.setState({ autoTour: next });
    if (next) {
      autoTourPausedUntilRef.current = 0;
    }
  }, []);

  const handleToggleQuality = useCallback((next: QualityMode) => {
    appStore.setState({ quality: next });
    sceneRef.current?.applyQuality(next);
  }, []);

  // Global ESC key handler in capture phase (works even when focus is on a button!)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && appStore.getState().inspectedPiece !== null) {
        ev.preventDefault();
        soundEngine.playClick();
        handleCloseInspector();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleCloseInspector]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return undefined;

    const hotspotWasVisible: Record<ProductId, boolean> = { folhas: false, zafira: false };

    const handleHotspotsFrame = (projections: HotspotProjection[]) => {
      for (const proj of projections) {
        const btn = hotspotRefs.current[proj.id];
        if (!btn) continue;
        if (proj.visible) {
          hotspotWasVisible[proj.id] = true;
          btn.style.opacity = '1';
          btn.style.pointerEvents = 'auto';
          btn.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0)`;
        } else if (hotspotWasVisible[proj.id]) {
          hotspotWasVisible[proj.id] = false;
          btn.style.opacity = '0';
          btn.style.pointerEvents = 'none';
          btn.style.transform = 'translate3d(-999px, -999px, 0)';
        }
      }
    };

    const handleHoverPiece = (piece: ProductId | null, clientX: number, clientY: number) => {
      const el = cursorRef.current;
      if (!el) return;
      if (piece) {
        el.style.setProperty('--cx', `${clientX - 22}px`);
        el.style.setProperty('--cy', `${clientY - 22}px`);
        el.classList.add('is-visible');
      } else {
        el.classList.remove('is-visible');
      }
    };

    const manager = new SceneManager(canvas, {
      onHotspotsFrame: handleHotspotsFrame,
      onHoverPiece: handleHoverPiece,
      onContextLost: setContextLost,
      onRequestInspect: handleOpenInspector,
      onScrollInteraction: markUserActivity,
    });
    sceneRef.current = manager;
    void manager.init();

    // Lenis exclusively for desktop mouse wheel; touch mobile uses native scroll
    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    let lenis: Lenis | null = null;
    if (!isTouchDevice) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        syncTouch: false,
      });
      lenisRef.current = lenis;
      lenis.on('scroll', () => {
        ScrollTrigger.update();
      });
    }

    let lastScrollVal = window.scrollY;
    let lastScrollTime = performance.now();

    const trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        if (appStore.getState().inspectedPiece !== null) return;
        const t = self.progress;
        scrollProgressRef.current = t;
        manager.setScrollProgress(t);

        // Update progress bar directly via DOM (zero React re-render!)
        if (progressThumbRef.current) {
          const s = Math.min(1, Math.max(0.03, t));
          progressThumbRef.current.style.transform = `scaleY(${s.toFixed(4)})`;
        }

        // Only update React state when crossing an Act boundary!
        const nextBeat = computeBeatIndex(t);
        if (nextBeat !== beatIndexRef.current) {
          beatIndexRef.current = nextBeat;
          setBeatIndex(nextBeat);
        }

        const now = performance.now();
        const dtMs = Math.max(16, now - lastScrollTime);
        rawVelocityRef.current = Math.abs(((window.scrollY - lastScrollVal) / dtMs) * 16);
        lastScrollVal = window.scrollY;
        lastScrollTime = now;
      },
    });

    const pauseTour = () => markUserActivity();
    window.addEventListener('wheel', pauseTour, { passive: true });
    window.addEventListener('touchstart', pauseTour, { passive: true });

    let rafScrollId = 0;
    let lastTs = performance.now();
    const tickScroll = (now: number) => {
      rafScrollId = requestAnimationFrame(tickScroll);
      lenis?.raf(now);

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      // Only update Act 5 Manifesto DOM styles when actually in Act 5 (zero idle layout work in Acts 1-4!)
      if (beatIndexRef.current >= 4) {
        rawVelocityRef.current *= Math.exp(-dt * 6.5);
        const targetWdth = 94 + Math.min(12, rawVelocityRef.current * 0.35);
        const nextWdth =
          smoothWdthRef.current + (targetWdth - smoothWdthRef.current) * Math.min(1, dt * 5.5);
        if (Math.abs(nextWdth - smoothWdthRef.current) > 0.08 && footerHeadlineRef.current) {
          smoothWdthRef.current = nextWdth;
          footerHeadlineRef.current.style.fontVariationSettings = `"wdth" ${nextWdth.toFixed(1)}, "wght" 700`;
        }
        if (footerSectionRef.current) {
          const op = Math.min(1, Math.max(0, (scrollProgressRef.current - 0.79) / 0.08));
          footerSectionRef.current.style.opacity = op.toFixed(3);
        }
      }

      // Kiosk Auto-Tour Mode
      const st = appStore.getState();
      if (
        st.autoTour &&
        st.loadingProgress >= 1 &&
        st.inspectedPiece === null &&
        now > autoTourPausedUntilRef.current
      ) {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const curY = window.scrollY;
        const speedPx = maxScroll * 0.032;
        const nextY = curY + speedPx * dt;
        if (nextY >= maxScroll - 2) {
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        } else {
          window.scrollTo({ top: nextY, behavior: 'instant' as ScrollBehavior });
        }
      }
    };
    rafScrollId = requestAnimationFrame(tickScroll);

    return () => {
      cancelAnimationFrame(rafScrollId);
      window.removeEventListener('wheel', pauseTour);
      window.removeEventListener('touchstart', pauseTour);
      trigger.kill();
      lenis?.destroy();
      lenisRef.current = null;
      manager.dispose();
      sceneRef.current = null;
      soundEngine.dispose();
      document.documentElement.style.overflow = '';
    };
  }, [handleOpenInspector, markUserActivity]);

  return (
    <main className="showroom-root">
      <div
        className={`showroom-canvas-wrap${inspectedPiece !== null ? ' is-inspecting' : ''}`}
      >
        <canvas
          ref={canvasRef}
          className="showroom-canvas"
          aria-label="Showroom 3D Interativo Vitazza ABUP 2027"
        />
      </div>

      <div ref={cursorRef} className="magnetic-cursor" aria-hidden="true">
        <span className="magnetic-cursor-dot" />
      </div>

      <div ref={trackRef} className="scroll-story-track" aria-hidden="true" />

      <Preloader />

      <TopHud
        onSelectChapter={handleSelectChapter}
        onToggleSound={handleToggleSound}
        onToggleAutoTour={handleToggleAutoTour}
        onToggleQuality={handleToggleQuality}
      />

      <SceneHotspots hotspotRefs={hotspotRefs} onInspect={handleOpenInspector} />

      <EditorialOverlay
        beatIndex={beatIndex}
        progressThumbRef={progressThumbRef}
        onInspect={handleOpenInspector}
      />

      <PieceInspector
        onClose={handleCloseInspector}
        onSwitchPiece={handleSwitchPiece}
        onChangeLight={handleChangeLight}
        onToggleMoldView={handleToggleMoldView}
      />

      <PhysicsFooter
        visible={beatIndex >= 4}
        sectionRef={footerSectionRef}
        headlineRef={footerHeadlineRef}
        onDropLetters={() => sceneRef.current?.dropFooterLetters()}
      />

      {contextLost && (
        <div className="webgl-fallback" role="alert">
          <div className="webgl-fallback-card">
            <h2>Contexto WebGL interrompido</h2>
            <p>
              O acelerador gráfico do navegador pausou a renderização 3D. Você pode recarregar o
              showroom para continuar a visita com segurança.
            </p>
            <button
              type="button"
              className="webgl-fallback-btn"
              onClick={() => window.location.reload()}
            >
              Recarregar Showroom
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
