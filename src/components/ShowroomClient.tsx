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

export function ShowroomClient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const hotspotRefs = useRef<Record<ProductId, HTMLButtonElement | null>>({
    folhas: null,
    zafira: null,
  });

  const savedScrollYRef = useRef(0);
  const autoTourPausedUntilRef = useRef(0);

  const inspectedPiece = useAppStore((s) => s.inspectedPiece);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrollVelocity, setScrollVelocity] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  const markUserActivity = useCallback(() => {
    // Pause Auto-Tour for 8 seconds whenever user scrolls, clicks, or touches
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

  const handleSelectChapter = useCallback((scrollT: number) => {
    markUserActivity();
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = Math.round(scrollT * maxScroll);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetY, { duration: 1.35 });
    } else {
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  }, [markUserActivity]);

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

  // Global ESC key handler in capture phase (works even if a button currently has keyboard focus!)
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

  // Initialize Three.js SceneManager + Lenis (desktop wheel only) + GSAP ScrollTrigger
  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return undefined;

    const handleHotspotsFrame = (projections: HotspotProjection[]) => {
      for (const proj of projections) {
        const btn = hotspotRefs.current[proj.id];
        if (!btn) continue;
        if (proj.visible) {
          btn.style.opacity = '1';
          btn.style.pointerEvents = 'auto';
          btn.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0)`;
        } else {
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

    // Detect touch/coarse pointer: Lenis runs EXCLUSIVELY for desktop mouse wheel (zero touch conflict!)
    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    let lenis: Lenis | null = null;
    if (!isTouchDevice) {
      lenis = new Lenis({
        duration: 1.15,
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
        manager.setScrollProgress(t);
        setScrollProgress(t);

        const now = performance.now();
        const dtMs = Math.max(16, now - lastScrollTime);
        const vel = ((window.scrollY - lastScrollVal) / dtMs) * 16;
        lastScrollVal = window.scrollY;
        lastScrollTime = now;
        setScrollVelocity(vel);
      },
    });

    // User wheel/touch pauses Auto-Tour immediately
    const pauseTour = () => markUserActivity();
    window.addEventListener('wheel', pauseTour, { passive: true });
    window.addEventListener('touchstart', pauseTour, { passive: true });

    let rafScrollId = 0;
    let lastTourTs = performance.now();
    const tickScroll = (now: number) => {
      rafScrollId = requestAnimationFrame(tickScroll);
      lenis?.raf(now);

      // Kiosk Auto-Tour Mode (auto-advances smoothly when active & user is idle)
      const st = appStore.getState();
      const dt = Math.min(0.05, (now - lastTourTs) / 1000);
      lastTourTs = now;
      if (
        st.autoTour &&
        st.loadingProgress >= 1 &&
        st.inspectedPiece === null &&
        now > autoTourPausedUntilRef.current
      ) {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const curY = window.scrollY;
        const speedPx = maxScroll * 0.032; // Gentle museum walkthrough (~31s full tour)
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

      {/* Magnetic hover ring over hero glass pieces */}
      <div ref={cursorRef} className="magnetic-cursor" aria-hidden="true">
        <span className="magnetic-cursor-dot" />
      </div>

      {/* Scroll narrative spacer driving 5-Act CameraRig */}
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
        scrollProgress={scrollProgress}
        onInspect={handleOpenInspector}
      />

      <PieceInspector
        onClose={handleCloseInspector}
        onSwitchPiece={handleSwitchPiece}
        onChangeLight={handleChangeLight}
        onToggleMoldView={handleToggleMoldView}
      />

      <PhysicsFooter
        scrollProgress={scrollProgress}
        scrollVelocity={scrollVelocity}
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
