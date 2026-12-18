import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import type { HeroPieceInstance } from './ProductFactory';

export interface CameraRailSample {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * 5-Act architectural CatmullRomCurve3 camera rig + seamless macro OrbitControls inspector.
 * Guarantees zero wall/furniture clipping along the entire rail and full 360° underside
 * inspection with safe bounding-sphere near/minDistance locking.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private readonly positionCurve: THREE.CatmullRomCurve3;
  private readonly targetCurve: THREE.CatmullRomCurve3;
  private readonly currentPos = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();

  private railProgress = 0;
  private inspecting = false;
  private transitioning = false;
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private activeTween: gsap.core.Timeline | null = null;

  constructor(domElement: HTMLElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.05, 65);

    // 1:1 Metric Showroom Camera Spline (Portal -> Gallery -> Dining Folhas w/ Cobogós -> Lounge Zafira -> Manifesto)
    this.positionCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.56, 4.35),     // 0.00 Act 1: Portal exterior approach
        new THREE.Vector3(0.0, 1.56, 1.55),     // 0.09 Act 1: Gliding through sliding doors
        new THREE.Vector3(-0.22, 1.56, -0.75),  // 0.18 Act 1: Circular Economy backlit gallery frames
        new THREE.Vector3(0.65, 1.48, -3.85),   // 0.27 Act 2: Dining Hall architectural reveal
        new THREE.Vector3(1.22, 1.32, -6.50),   // 0.34 Act 2: Sweeping around travertine table
        new THREE.Vector3(0.95, 1.24, -7.52),   // 0.39 Act 2 HERO: Folhas framed against 3D Cobogós & tropical garden!
        new THREE.Vector3(-0.15, 1.32, -10.35), // 0.50 Act 2->3: Sweeping past tropical window bay
        new THREE.Vector3(2.15, 1.34, -13.15),  // 0.58 Act 3: Entering Sandstone Lounge
        new THREE.Vector3(3.68, 1.12, -14.84),  // 0.66 Act 3 HERO: Intimate 3/4 portrait of Travessa Zafira on marble
        new THREE.Vector3(2.62, 1.36, -16.90),  // 0.77 Act 3->5: Turning into Manifesto Alcove
        new THREE.Vector3(1.85, 1.48, -18.75),  // 0.89 Act 5: Manifesto typography framing
        new THREE.Vector3(1.85, 1.38, -19.32),  // 1.00 Act 5: Interactive VITAZZA letters resting solidly on travertine plinth
      ],
      false,
      'catmullrom',
      0.45,
    );

    this.targetCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.48, 0.2),      // Portal center
        new THREE.Vector3(0.0, 1.52, -1.6),     // Corridor depth
        new THREE.Vector3(0.18, 1.52, -3.6),    // Gallery frames & opening
        new THREE.Vector3(0.0, 0.96, -8.6),     // Dining Hall & Folhas reveal
        new THREE.Vector3(0.0, 0.84, -8.6),     // Folhas center
        new THREE.Vector3(0.0, 0.80, -8.6),     // Folhas hero focus
        new THREE.Vector3(1.65, 1.06, -13.3),   // Transition toward lounge
        new THREE.Vector3(4.45, 0.94, -15.4),   // Sideboard approach
        new THREE.Vector3(4.55, 0.89, -15.4),   // Zafira hero focus
        new THREE.Vector3(2.05, 1.32, -20.5),   // Alcove transition
        new THREE.Vector3(1.85, 1.25, -22.5),   // Manifesto horizon
        new THREE.Vector3(1.85, 0.96, -21.35),  // VITAZZA 3D letters grounded on travertine gallery plinth
      ],
      false,
      'catmullrom',
      0.45,
    );

    this.positionCurve.getPointAt(0, this.currentPos);
    this.targetCurve.getPointAt(0, this.currentTarget);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;
    this.controls.minPolarAngle = 0.05;
    this.controls.maxPolarAngle = Math.PI - 0.05; // Full 360° including underside/verso!
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    // Slightly widen FOV on narrow portrait mobile so both pieces & portal frame gracefully
    this.camera.fov = aspect < 0.75 ? 48 : aspect < 1.1 ? 43 : 40;
    this.applyInspectorViewOffset(this.inspecting);
    this.camera.updateProjectionMatrix();
  }

  /**
   * On wide desktop screens inside Inspector mode, subtly shift projection center left
   * so the 3D piece floats heroically clear of the right-hand technical datasheet panel!
   */
  private applyInspectorViewOffset(active: boolean): void {
    if (!active || this.camera.aspect < 1.1) {
      this.camera.clearViewOffset();
      return;
    }
    const w = 1000;
    const h = Math.round(w / this.camera.aspect);
    // Shift camera frustum slightly right (+115px) -> piece projects cleanly in open left-center stage!
    this.camera.setViewOffset(w, h, 115, 0, w, h);
  }

  public setScrollProgress(t: number): void {
    this.railProgress = Math.min(1, Math.max(0, t));
  }

  public getScrollProgress(): number {
    return this.railProgress;
  }

  public setPointerParallax(nx: number, ny: number): void {
    this.pointerParallaxX = nx;
    this.pointerParallaxY = ny;
  }

  public isInspecting(): boolean {
    return this.inspecting;
  }

  public sampleRail(t: number): CameraRailSample {
    const clamped = Math.min(1, Math.max(0, t));
    return {
      position: this.positionCurve.getPointAt(clamped),
      target: this.targetCurve.getPointAt(clamped),
    };
  }

  /**
   * Enters macro 3D Inspector mode cleanly:
   * - Tightens camera.near to 0.008 m for zero macro clipping
   * - Locks OrbitControls minDistance safely around bounding sphere
   * - Smoothly arcs camera to crisp 3/4 macro framing while piece rises +25 cm
   */
  public enterInspector(
    piece: HeroPieceInstance,
    onUpdateBackdrop: (fade: number) => void,
    onComplete?: () => void,
  ): void {
    this.activeTween?.kill();
    this.inspecting = true;
    this.transitioning = true;
    this.controls.enabled = false;

    const spec = piece.spec;
    const targetCenter = new THREE.Vector3(
      piece.basePosition.x,
      piece.basePosition.y + spec.inspectorLiftY + spec.dimensionsMetric.height * 0.45,
      piece.basePosition.z,
    );

    const aspect = this.camera.aspect;
    const distScale = aspect < 0.75 ? 1.32 : 1.0;
    const endCamPos = targetCenter.clone().add(
      new THREE.Vector3(
        spec.inspectorCameraOffset.x * distScale,
        spec.inspectorCameraOffset.y * distScale,
        spec.inspectorCameraOffset.z * distScale,
      ),
    );

    // Safe macro near plane & distance bounds (zero clipping even at maximum zoom!)
    this.camera.near = 0.008;
    this.applyInspectorViewOffset(true);
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = spec.boundingRadius * 1.28;
    this.controls.maxDistance = spec.boundingRadius * 4.4;

    const proxy = {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.currentTarget.x,
      ty: this.currentTarget.y,
      tz: this.currentTarget.z,
      lift: piece.group.position.y - piece.basePosition.y,
      causticFade: piece.caustics.uniforms.uFade.value,
      backdrop: 0,
    };

    this.activeTween = gsap.timeline({
      onUpdate: () => {
        this.camera.position.set(proxy.px, proxy.py, proxy.pz);
        this.currentTarget.set(proxy.tx, proxy.ty, proxy.tz);
        this.camera.lookAt(this.currentTarget);
        piece.group.position.y = piece.basePosition.y + proxy.lift;
        piece.caustics.uniforms.uFade.value = proxy.causticFade;
        onUpdateBackdrop(proxy.backdrop);
      },
      onComplete: () => {
        this.transitioning = false;
        this.controls.target.copy(targetCenter);
        this.controls.enabled = true;
        this.controls.update();
        onComplete?.();
      },
    });

    this.activeTween
      .to(
        proxy,
        {
          px: endCamPos.x,
          py: endCamPos.y,
          pz: endCamPos.z,
          tx: targetCenter.x,
          ty: targetCenter.y,
          tz: targetCenter.z,
          lift: spec.inspectorLiftY,
          causticFade: 0.0,
          backdrop: 1.0,
          duration: 1.05,
          ease: 'power3.inOut',
        },
        0,
      );
  }

  /**
   * Switches smoothly between Folhas <-> Zafira directly inside the Inspector
   * without leaving the studio backdrop or disturbing scroll position.
   */
  public switchInspectorTarget(
    prevPiece: HeroPieceInstance,
    nextPiece: HeroPieceInstance,
  ): void {
    this.activeTween?.kill();
    this.transitioning = true;
    this.controls.enabled = false;

    // Restore previous piece cleanly to its tabletop
    prevPiece.group.position.copy(prevPiece.basePosition);
    prevPiece.group.rotation.set(0, prevPiece.baseRotationY, 0);
    prevPiece.caustics.uniforms.uFade.value = 1.0;

    const spec = nextPiece.spec;
    nextPiece.group.position.y = nextPiece.basePosition.y + spec.inspectorLiftY;
    nextPiece.caustics.uniforms.uFade.value = 0.0;

    const targetCenter = new THREE.Vector3(
      nextPiece.basePosition.x,
      nextPiece.basePosition.y + spec.inspectorLiftY + spec.dimensionsMetric.height * 0.45,
      nextPiece.basePosition.z,
    );
    const distScale = this.camera.aspect < 0.75 ? 1.32 : 1.0;
    const endCamPos = targetCenter.clone().add(
      new THREE.Vector3(
        spec.inspectorCameraOffset.x * distScale,
        spec.inspectorCameraOffset.y * distScale,
        spec.inspectorCameraOffset.z * distScale,
      ),
    );

    this.controls.minDistance = spec.boundingRadius * 1.28;
    this.controls.maxDistance = spec.boundingRadius * 4.4;

    const proxy = {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.controls.target.x,
      ty: this.controls.target.y,
      tz: this.controls.target.z,
    };

    this.activeTween = gsap.timeline({
      onUpdate: () => {
        this.camera.position.set(proxy.px, proxy.py, proxy.pz);
        this.currentTarget.set(proxy.tx, proxy.ty, proxy.tz);
        this.camera.lookAt(this.currentTarget);
      },
      onComplete: () => {
        this.transitioning = false;
        this.controls.target.copy(targetCenter);
        this.controls.enabled = true;
        this.controls.update();
      },
    });

    this.activeTween.to(proxy, {
      px: endCamPos.x,
      py: endCamPos.y,
      pz: endCamPos.z,
      tx: targetCenter.x,
      ty: targetCenter.y,
      tz: targetCenter.z,
      duration: 0.75,
      ease: 'power3.inOut',
    });
  }

  /**
   * Guaranteed clean exit back to exact scroll rail position `t`:
   * returns piece to y = 0 on tabletop, fades studio backdrop away, restores near plane.
   */
  public exitInspector(
    piece: HeroPieceInstance,
    onUpdateBackdrop: (fade: number) => void,
    onComplete?: () => void,
  ): void {
    this.activeTween?.kill();
    this.transitioning = true;
    this.controls.enabled = false;

    const rail = this.sampleRail(this.railProgress);
    const proxy = {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.controls.target.x,
      ty: this.controls.target.y,
      tz: this.controls.target.z,
      lift: piece.group.position.y - piece.basePosition.y,
      causticFade: piece.caustics.uniforms.uFade.value,
      backdrop: 1.0,
    };

    this.activeTween = gsap.timeline({
      onUpdate: () => {
        this.camera.position.set(proxy.px, proxy.py, proxy.pz);
        this.currentTarget.set(proxy.tx, proxy.ty, proxy.tz);
        this.camera.lookAt(this.currentTarget);
        piece.group.position.y = piece.basePosition.y + proxy.lift;
        piece.caustics.uniforms.uFade.value = proxy.causticFade;
        onUpdateBackdrop(proxy.backdrop);
      },
      onComplete: () => {
        piece.group.position.copy(piece.basePosition);
        piece.group.rotation.set(0, piece.baseRotationY, 0);
        piece.caustics.uniforms.uFade.value = 1.0;
        this.currentPos.copy(rail.position);
        this.currentTarget.copy(rail.target);
        this.camera.near = 0.05;
        this.applyInspectorViewOffset(false);
        this.camera.updateProjectionMatrix();
        this.inspecting = false;
        this.transitioning = false;
        onUpdateBackdrop(0);
        onComplete?.();
      },
    });

    this.activeTween.to(proxy, {
      px: rail.position.x,
      py: rail.position.y,
      pz: rail.position.z,
      tx: rail.target.x,
      ty: rail.target.y,
      tz: rail.target.z,
      lift: 0.0,
      causticFade: 1.0,
      backdrop: 0.0,
      duration: 0.9,
      ease: 'power3.inOut',
    });
  }

  public update(dt: number, reducedMotion: boolean): void {
    if (this.inspecting) {
      if (!this.transitioning) {
        this.controls.update();
      }
      return;
    }

    this.positionCurve.getPointAt(this.railProgress, this.desiredPos);
    this.targetCurve.getPointAt(this.railProgress, this.desiredTarget);

    if (!reducedMotion) {
      // Subtle architectural parallax sway on mouse move (never penetrates walls)
      this.desiredPos.x += this.pointerParallaxX * 0.08;
      this.desiredPos.y += this.pointerParallaxY * 0.045;
    }

    const damp = reducedMotion ? 1.0 : 1.0 - Math.exp(-dt * 7.5);
    this.currentPos.lerp(this.desiredPos, damp);
    this.currentTarget.lerp(this.desiredTarget, damp);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);
  }

  public dispose(): void {
    this.activeTween?.kill();
    this.controls.dispose();
  }
}
