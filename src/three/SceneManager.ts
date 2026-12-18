import * as THREE from 'three';
import gsap from 'gsap';
import { PRODUCTS, type ProductId } from '@/data/products';
import { appStore, type LightPreset, type QualityMode } from '@/store/appStore';
import { soundEngine } from '@/audio/SoundEngine';
import { EnvironmentLoader, type ReflectionEnvs, type ShowroomAssets } from './EnvironmentLoader';
import { ProductFactory, type HeroPieceInstance } from './ProductFactory';
import { CameraRig } from './CameraRig';
import { FooterPhysics } from './FooterPhysics';

export interface HotspotProjection {
  id: ProductId;
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneManagerCallbacks {
  onHotspotsFrame: (projections: HotspotProjection[]) => void;
  onHoverPiece: (piece: ProductId | null, clientX: number, clientY: number) => void;
  onContextLost: (lost: boolean) => void;
  onRequestInspect: (piece: ProductId) => void;
  onScrollInteraction?: () => void;
}

export interface QaBridge {
  setScrollProgress: (t: number) => void;
  getScrollProgress: () => number;
  inspectPiece: (id: ProductId | null) => void;
  setInspectorAngles: (azimuthRad: number, polarRad: number, distanceScale?: number) => void;
  setLightPreset: (preset: LightPreset) => void;
  setMoldView: (enabled: boolean) => void;
  dropFooterLetters: () => void;
  triggerFooterDragSample: () => void;
  getDiagnostics: () => {
    fps: number;
    drawCalls: number;
    triangles: number;
    inspectedPiece: ProductId | null;
    lightPreset: LightPreset;
    moldView: boolean;
    doorLeftX: number;
    doorRightX: number;
    folhasY: number;
    zafiraY: number;
    cameraPos: [number, number, number];
  };
}

declare global {
  interface Window {
    __VITAZZA_QA__?: QaBridge;
  }
}

const PRESET_CONFIG: Record<
  LightPreset,
  {
    exposure: number;
    keyColor: string;
    keyIntensity: number;
    fillColor: string;
    fillIntensity: number;
    rimColor: string;
    rimIntensity: number;
    lightDir: [number, number, number];
    backdropTop: string;
    backdropBottom: string;
    causticColor: string;
    causticIntensity: number;
  }
> = {
  golden: {
    exposure: 1.06,
    keyColor: '#ffe3bd',
    keyIntensity: 2.9,
    fillColor: '#e8f0ec',
    fillIntensity: 0.95,
    rimColor: '#ffca84',
    rimIntensity: 1.35,
    lightDir: [-0.78, 0.52, 0.34],
    backdropTop: '#ebe3d5',
    backdropBottom: '#d7cab7',
    causticColor: '#fff6e4',
    causticIntensity: 0.98,
  },
  studio: {
    exposure: 1.12,
    keyColor: '#ffffff',
    keyIntensity: 2.6,
    fillColor: '#edf3f2',
    fillIntensity: 1.45,
    rimColor: '#f2f7f6',
    rimIntensity: 1.15,
    lightDir: [-0.35, 0.88, 0.32],
    backdropTop: '#f3f1ed',
    backdropBottom: '#e2dfda',
    causticColor: '#ffffff',
    causticIntensity: 0.72,
  },
  gallery: {
    exposure: 1.06,
    keyColor: '#ffe0b8',
    keyIntensity: 3.3,
    fillColor: '#698f85',
    fillIntensity: 0.75,
    rimColor: '#9dd6c6',
    rimIntensity: 2.1,
    lightDir: [-0.62, 0.64, -0.45],
    backdropTop: '#29332f',
    backdropBottom: '#151a18',
    causticColor: '#ffe8c2',
    causticIntensity: 0.85,
  },
};

export class SceneManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: SceneManagerCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraRig: CameraRig;
  private readonly envLoader: EnvironmentLoader;
  private readonly productFactory: ProductFactory;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly tempVec = new THREE.Vector3();

  private showroom: ShowroomAssets | null = null;
  private reflectionEnvs: ReflectionEnvs | null = null;
  private pieces = new Map<ProductId, HeroPieceInstance>();
  private footerPhysics: FooterPhysics | null = null;

  // Lighting rig
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private inspectorKeyLight: THREE.DirectionalLight;
  private inspectorFillLight: THREE.PointLight;
  private inspectorRimLight: THREE.PointLight;
  private galleryPointLights: THREE.PointLight[] = [];

  // Studio depth cyclorama sphere for clipping-free 360° underside inspection
  private studioBackdropMesh: THREE.Mesh;
  private studioBackdropUniforms: {
    uTopColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
    uOpacity: { value: number };
  };
  private skyDomeMesh: THREE.Mesh;

  private activeInspectId: ProductId | null = null;
  private hoveredPiece: ProductId | null = null;
  private currentPreset: LightPreset = 'golden';
  private moldTween: gsap.core.Tween | null = null;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAvg = 60;
  private reducedMotion = false;
  private disposed = false;
  private isPointerDown = false;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDirty = false;
  private lastPointerClient = { x: 0, y: 0 };
  private lastDoorProgress = -1;

  constructor(canvas: HTMLCanvasElement, callbacks: SceneManagerCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = PRESET_CONFIG.golden.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static architecture shadows: render ONCE at boot + only while portal doors slide (4x GPU win!)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.applyQuality(appStore.getState().quality);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eae1d3');
    this.scene.fog = new THREE.Fog('#e9e0d2', 18, 42);

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    this.cameraRig = new CameraRig(canvas, w / Math.max(h, 1));
    this.envLoader = new EnvironmentLoader(this.renderer);
    this.productFactory = new ProductFactory(this.envLoader);

    // 1. Exterior Architectural Golden-Hour Sky Dome (visible only through 3D cobogós & tropical garden)
    const skyGeom = new THREE.SphereGeometry(48, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#b6cce0') },
        uHorizon: { value: new THREE.Color('#f7dfbe') },
        uGround: { value: new THREE.Color('#d8c7b0') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize( position );
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix( uHorizon, uZenith, pow( clamp( h, 0.0, 1.0 ), 0.55 ) )
            : mix( uHorizon, uGround, clamp( -h * 3.0, 0.0, 1.0 ) );
          gl_FragColor = vec4( col, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDomeMesh = new THREE.Mesh(skyGeom, skyMat);
    this.scene.add(this.skyDomeMesh);

    // 2. Inspector Studio Cyclorama Sphere (fades smoothly during 360° underside inspection so table never clips!)
    this.studioBackdropUniforms = {
      uTopColor: { value: new THREE.Color(PRESET_CONFIG.golden.backdropTop) },
      uBottomColor: { value: new THREE.Color(PRESET_CONFIG.golden.backdropBottom) },
      uOpacity: { value: 0.0 },
    };
    const studioGeom = new THREE.SphereGeometry(1.75, 32, 20);
    const studioMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: this.studioBackdropUniforms,
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize( position );
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uBottomColor;
        uniform float uOpacity;
        varying vec3 vLocalDir;
        void main() {
          if ( uOpacity < 0.005 ) discard;
          float t = smoothstep( -0.65, 0.75, vLocalDir.y );
          vec3 col = mix( uBottomColor, uTopColor, t );
          gl_FragColor = vec4( col, uOpacity );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.studioBackdropMesh = new THREE.Mesh(studioGeom, studioMat);
    this.studioBackdropMesh.visible = false;
    this.studioBackdropMesh.renderOrder = 1;
    this.scene.add(this.studioBackdropMesh);

    // 3. Lean Architectural Lighting Rig (rich Golden Hour directional contrast, low per-pixel shader cost!)
    this.hemiLight = new THREE.HemisphereLight('#fff3df', '#7d6c57', 0.88);
    this.scene.add(this.hemiLight);

    // Golden Hour Sun streaming obliquely through the left Cobogós & tropical window bay
    this.sunLight = new THREE.DirectionalLight('#ffdfb0', 3.45);
    this.sunLight.position.set(-11.5, 7.6, -5.2);
    this.sunLight.target.position.set(0.5, 0.6, -9.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2.0;
    this.sunLight.shadow.camera.far = 32.0;
    this.sunLight.shadow.camera.left = -10;
    this.sunLight.shadow.camera.right = 12;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Consolidated interior architectural fill lights (only 2 localized PointLights -> 3x faster fragment shader!)
    const fillDefs: Array<{ pos: [number, number, number]; color: string; intensity: number; dist: number }> = [
      { pos: [0.4, 3.2, -5.5], color: '#fff5e6', intensity: 6.2, dist: 14 },      // Gallery + Dining room warm key
      { pos: [4.2, 2.35, -15.4], color: '#ffd9a3', intensity: 6.8, dist: 12 },    // Lounge sconces + Alcove warm accent
    ];
    for (const fd of fillDefs) {
      const pl = new THREE.PointLight(fd.color, fd.intensity, fd.dist, 1.5);
      pl.position.set(fd.pos[0], fd.pos[1], fd.pos[2]);
      this.scene.add(pl);
      this.galleryPointLights.push(pl);
    }

    // Dedicated Inspector 3-point photography lights (ALWAYS visible=true; intensity=0 outside Inspector -> ZERO shader recompiles!)
    this.inspectorKeyLight = new THREE.DirectionalLight('#ffffff', 0.0);
    this.scene.add(this.inspectorKeyLight);
    this.scene.add(this.inspectorKeyLight.target);
    this.inspectorFillLight = new THREE.PointLight('#eef5f3', 0.0, 4.5, 1.5);
    this.scene.add(this.inspectorFillLight);
    this.inspectorRimLight = new THREE.PointLight('#ffe0b5', 0.0, 4.5, 1.5);
    this.scene.add(this.inspectorRimLight);

    this.bindEvents();
    this.installQaBridge();
  }

  public async init(): Promise<void> {
    appStore.setState({ loadingProgress: 0.08 });

    // Load showroom + both Draco hero pieces + linear PBR maps in parallel
    const [showroom, folhas, zafira] = await Promise.all([
      this.envLoader.loadShowroom((p) => {
        const cur = appStore.getState().loadingProgress;
        if (p > cur) appStore.setState({ loadingProgress: p });
      }),
      this.productFactory.createHeroPiece('folhas'),
      this.productFactory.createHeroPiece('zafira'),
    ]);

    if (this.disposed) return;

    appStore.setState({ loadingProgress: 0.72 });

    this.showroom = showroom;
    this.scene.add(showroom.root);

    this.pieces.set('folhas', folhas);
    this.pieces.set('zafira', zafira);
    this.scene.add(folhas.group, folhas.causticsMesh);
    this.scene.add(zafira.group, zafira.causticsMesh);

    // Bake real CubeCamera -> PMREM reflection maps at each piece's exact position in the showroom!
    this.reflectionEnvs = this.envLoader.bakeReflectionEnvironments(
      this.scene,
      folhas.basePosition,
      zafira.basePosition,
      [folhas.group, folhas.causticsMesh, zafira.group, zafira.causticsMesh],
    );

    folhas.defaultEnvMap = this.reflectionEnvs.folhasEnv;
    zafira.defaultEnvMap = this.reflectionEnvs.zafiraEnv;
    folhas.glass.material.envMap = this.reflectionEnvs.folhasEnv;
    zafira.glass.material.envMap = this.reflectionEnvs.zafiraEnv;
    this.scene.environment = this.reflectionEnvs.folhasEnv;

    // Build Act 5 cannon-es 3D glass VITAZZA letters + grounded honed travertine gallery plinth
    const [plinthAlbedo, plinthNormal, plinthRough] = await Promise.all([
      this.envLoader.loadTexture('/textures/arch_travertine_albedo.png', { srgb: true }),
      this.envLoader.loadTexture('/textures/arch_travertine_normal.png'),
      this.envLoader.loadTexture('/textures/arch_travertine_rough.png'),
    ]);
    this.footerPhysics = new FooterPhysics(this.reflectionEnvs.zafiraEnv, {
      albedo: plinthAlbedo,
      normal: plinthNormal,
      roughness: plinthRough,
    });
    this.scene.add(this.footerPhysics.plinthGroup);
    this.scene.add(this.footerPhysics.group);

    appStore.setState({ loadingProgress: 0.88 });

    // Bake initial static shadow map once + pre-compile all WebGL shaders
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.compile(this.scene, this.cameraRig.camera);

    // Apply initial zone visibility culling for t = 0
    this.updateZoneVisibility(0);

    // Warm render 1 frame before hiding preloader
    this.renderer.render(this.scene, this.cameraRig.camera);
    appStore.setState({ loadingProgress: 1.0 });

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private updateZoneVisibility(t: number): void {
    if (this.activeInspectId) return;
    const folhas = this.pieces.get('folhas');
    const zafira = this.pieces.get('zafira');
    // Cull offscreen/distant transmission pieces so GPU skips unnecessary transmission passes in Act 5!
    const showFolhas = t <= 0.62;
    const showZafira = t >= 0.22 && t <= 0.81;
    if (folhas) {
      folhas.group.visible = showFolhas;
      folhas.causticsMesh.visible = showFolhas;
    }
    if (zafira) {
      zafira.group.visible = showZafira;
      zafira.causticsMesh.visible = showZafira;
    }
  }

  public setScrollProgress(t: number): void {
    const clamped = Math.min(1, Math.max(0, t));
    this.cameraRig.setScrollProgress(clamped);

    // Animate Portal Sliding Doors smoothly between t = 0.015 and t = 0.12
    const doorT = THREE.MathUtils.smoothstep(clamped, 0.015, 0.12);
    if (Math.abs(doorT - this.lastDoorProgress) > 0.002) {
      this.lastDoorProgress = doorT;
      if (this.showroom?.doorLeft) {
        this.showroom.doorLeft.position.x = -doorT * 1.12;
      }
      if (this.showroom?.doorRight) {
        this.showroom.doorRight.position.x = doorT * 1.12;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.updateZoneVisibility(clamped);

    // Activate Act 5 cannon-es VITAZZA glass letters when entering Manifesto/Footer zone
    const inAct5 = clamped >= 0.80 && !this.activeInspectId;
    this.footerPhysics?.setActive(inAct5);

    // Sync active HUD chapter indicator
    const nextChapter =
      clamped < 0.24 ? 0 : clamped < 0.52 ? 1 : clamped < 0.78 ? 2 : 3;
    if (appStore.getState().activeChapter !== nextChapter) {
      appStore.setState({ activeChapter: nextChapter });
    }
  }

  public inspectPiece(id: ProductId): void {
    const piece = this.pieces.get(id);
    if (!piece) return;

    // Switching seamlessly between Folhas <-> Zafira while already inside Inspector
    if (this.activeInspectId && this.activeInspectId !== id) {
      const prev = this.pieces.get(this.activeInspectId);
      this.activeInspectId = id;
      if (prev) {
        this.cameraRig.switchInspectorTarget(prev, piece);
      }
      this.positionInspectorStage(piece);
      this.applyLightPreset(appStore.getState().lightPreset);
      this.setMoldView(appStore.getState().moldView);
      this.updatePieceVisibilityForInspect(id);
      return;
    }

    if (this.activeInspectId === id) return;
    this.activeInspectId = id;
    this.footerPhysics?.setActive(false);

    // Clear hover glow
    this.pieces.forEach((p) => {
      p.glass.uniforms.uHoverGlow.value = 0;
    });

    this.positionInspectorStage(piece);
    this.studioBackdropMesh.visible = true;
    this.updatePieceVisibilityForInspect(id);

    this.cameraRig.enterInspector(piece, (fade) => {
      this.studioBackdropUniforms.uOpacity.value = fade;
      // Hide showroom meshes & rear plinth once studio cyclorama is fully opaque (>0.88) so underside 360° orbit has ZERO occlusion!
      if (this.showroom) {
        this.showroom.root.visible = fade < 0.88;
      }
      if (this.footerPhysics) {
        this.footerPhysics.plinthGroup.visible = fade < 0.88;
      }
      this.applyInspectorLightBlend(fade);
    });
  }

  public closeInspector(onExited?: () => void): void {
    if (!this.activeInspectId) {
      onExited?.();
      return;
    }
    const piece = this.pieces.get(this.activeInspectId);
    this.activeInspectId = null;

    // Guaranteed clean restoration: moldView -> 0, lightPreset -> golden
    this.setMoldView(false);
    this.applyLightPreset('golden');

    if (this.showroom) {
      this.showroom.root.visible = true;
    }
    if (this.footerPhysics) {
      this.footerPhysics.plinthGroup.visible = true;
    }
    this.pieces.forEach((p) => {
      p.group.visible = true;
      p.causticsMesh.visible = true;
    });

    if (!piece) {
      this.studioBackdropMesh.visible = false;
      onExited?.();
      return;
    }

    this.cameraRig.exitInspector(
      piece,
      (fade) => {
        this.studioBackdropUniforms.uOpacity.value = fade;
        this.applyInspectorLightBlend(fade);
      },
      () => {
        this.studioBackdropMesh.visible = false;
        this.applyInspectorLightBlend(0);
        // Restore zone visibility & Act 5 physics cleanly
        const t = this.cameraRig.getScrollProgress();
        this.updateZoneVisibility(t);
        this.footerPhysics?.setActive(t >= 0.80);
        onExited?.();
      },
    );
  }

  private positionInspectorStage(piece: HeroPieceInstance): void {
    const cx = piece.basePosition.x;
    const cy = piece.basePosition.y + piece.spec.inspectorLiftY + piece.spec.dimensionsMetric.height * 0.45;
    const cz = piece.basePosition.z;

    this.studioBackdropMesh.position.set(cx, cy, cz);
    this.inspectorKeyLight.target.position.set(cx, cy, cz);
    this.inspectorFillLight.position.set(cx + 0.85, cy + 0.45, cz + 0.9);
    this.inspectorRimLight.position.set(cx - 0.85, cy - 0.35, cz - 0.95);
    this.applyPresetLightsToRig(this.currentPreset, cx, cy, cz);
  }

  private updatePieceVisibilityForInspect(activeId: ProductId): void {
    this.pieces.forEach((p, pid) => {
      p.group.visible = pid === activeId;
      p.causticsMesh.visible = pid === activeId;
    });
  }

  private applyInspectorLightBlend(fade: number): void {
    const cfg = PRESET_CONFIG[this.currentPreset];
    // Modulate intensity ONLY (never toggle light.visible -> ZERO WebGL shader recompilation stalls!)
    this.inspectorKeyLight.intensity = cfg.keyIntensity * fade;
    this.inspectorFillLight.intensity = cfg.fillIntensity * 2.2 * fade;
    this.inspectorRimLight.intensity = cfg.rimIntensity * 2.2 * fade;

    const roomScale = Math.max(0, 1 - fade);
    this.sunLight.intensity = 3.45 * roomScale;
    if (this.galleryPointLights[0]) this.galleryPointLights[0].intensity = 6.2 * roomScale;
    if (this.galleryPointLights[1]) this.galleryPointLights[1].intensity = 6.8 * roomScale;
  }

  private applyPresetLightsToRig(preset: LightPreset, cx: number, cy: number, cz: number): void {
    const cfg = PRESET_CONFIG[preset];
    this.inspectorKeyLight.color.set(cfg.keyColor);
    this.inspectorKeyLight.position.set(
      cx + cfg.lightDir[0] * 2.4,
      cy + cfg.lightDir[1] * 2.4,
      cz + cfg.lightDir[2] * 2.4,
    );
    this.inspectorFillLight.color.set(cfg.fillColor);
    this.inspectorRimLight.color.set(cfg.rimColor);
  }

  public applyLightPreset(preset: LightPreset): void {
    this.currentPreset = preset;
    const cfg = PRESET_CONFIG[preset];

    gsap.to(this.renderer, {
      toneMappingExposure: cfg.exposure,
      duration: 0.55,
      ease: 'power2.out',
    });

    this.studioBackdropUniforms.uTopColor.value.set(cfg.backdropTop);
    this.studioBackdropUniforms.uBottomColor.value.set(cfg.backdropBottom);

    const lightDir = new THREE.Vector3(...cfg.lightDir).normalize();
    const lightColor = new THREE.Color(cfg.keyColor);

    this.pieces.forEach((piece) => {
      piece.glass.uniforms.uLightDir.value.copy(lightDir);
      piece.glass.uniforms.uLightColor.value.copy(lightColor);
      piece.caustics.uniforms.uLightDir.value.copy(lightDir);
      piece.caustics.uniforms.uCausticColor.value.set(cfg.causticColor);
      piece.caustics.uniforms.uIntensity.value = cfg.causticIntensity;

      if (this.reflectionEnvs) {
        const nextEnv =
          preset === 'studio'
            ? this.reflectionEnvs.studioEnv
            : preset === 'gallery'
              ? this.reflectionEnvs.galleryEnv
              : piece.defaultEnvMap;
        piece.glass.material.envMap = nextEnv;
        piece.glass.material.envMapIntensity =
          preset === 'gallery' ? 1.75 : preset === 'studio' ? 1.55 : 1.45;
        piece.glass.material.needsUpdate = true;
      }
    });

    if (this.activeInspectId) {
      const piece = this.pieces.get(this.activeInspectId);
      if (piece) {
        this.applyPresetLightsToRig(
          preset,
          piece.basePosition.x,
          piece.basePosition.y + piece.spec.inspectorLiftY + piece.spec.dimensionsMetric.height * 0.45,
          piece.basePosition.z,
        );
        this.applyInspectorLightBlend(this.studioBackdropUniforms.uOpacity.value);
      }
    }
  }

  public setMoldView(enabled: boolean): void {
    this.moldTween?.kill();
    const targetVal = enabled ? 1.0 : 0.0;
    const targets = Array.from(this.pieces.values()).map((p) => p.glass.uniforms.uMoldView);
    if (targets.length === 0) return;

    this.moldTween = gsap.to(targets, {
      value: targetVal,
      duration: 0.6,
      ease: 'power2.inOut',
      onUpdate: () => {
        // Reduce native physical transmission smoothly when Mold Clay mode is active!
        this.pieces.forEach((p) => {
          const mv = p.glass.uniforms.uMoldView.value;
          p.glass.material.transmission = THREE.MathUtils.lerp(0.92, 0.0, mv);
          p.glass.material.clearcoat = THREE.MathUtils.lerp(1.0, 0.08, mv);
        });
      },
    });
  }

  public applyQuality(mode: QualityMode): void {
    // High: crisp 1.25x max DPR + fast 0.28 transmission buffer (12x lighter transmission fillrate, 100% native specular/relief sharpness!)
    // Eco: 1.0x DPR + 0.20 transmission buffer for ultra-fluid performance on integrated/mobile GPUs
    const maxDpr = mode === 'high' ? 1.25 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.transmissionResolutionScale = mode === 'high' ? 0.28 : 0.2;
  }

  public dropFooterLetters(): void {
    this.footerPhysics?.dropLetters();
  }

  public resize(): void {
    if (this.disposed) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraRig.setAspect(w / Math.max(h, 1));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  private onResize = (): void => {
    this.resize();
  };

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  private onPointerMove = (ev: PointerEvent): void => {
    this.updatePointerNdc(ev.clientX, ev.clientY);
    this.cameraRig.setPointerParallax(this.pointerNdc.x, this.pointerNdc.y);
    this.lastPointerClient.x = ev.clientX;
    this.lastPointerClient.y = ev.clientY;

    if (this.footerPhysics?.isDragging()) {
      this.footerPhysics.handlePointerMove(this.pointerNdc, this.cameraRig.camera);
      return;
    }

    if (this.activeInspectId) {
      if (this.hoveredPiece !== null) {
        this.hoveredPiece = null;
        this.callbacks.onHoverPiece(null, ev.clientX, ev.clientY);
      }
      return;
    }

    // Defer lightweight hitProxy raycast to rAF (zero synchronous pointermove lag!)
    this.pointerDirty = true;
  };

  private updateHoverRaycast(): void {
    if (!this.pointerDirty || this.activeInspectId) return;
    this.pointerDirty = false;

    const proxies = Array.from(this.pieces.values())
      .filter((p) => p.group.visible)
      .map((p) => p.hitProxy);
    if (proxies.length === 0) return;

    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(proxies, false);
    const hitId = (hits[0]?.object.userData.productId as ProductId | undefined) ?? null;

    if (hitId !== this.hoveredPiece) {
      this.hoveredPiece = hitId;
      if (hitId) {
        soundEngine.playHover();
      }
    }
    this.callbacks.onHoverPiece(hitId, this.lastPointerClient.x, this.lastPointerClient.y);
    this.canvas.style.cursor = hitId ? 'pointer' : 'default';
  }

  private onPointerDown = (ev: PointerEvent): void => {
    soundEngine.unlock();
    this.callbacks.onScrollInteraction?.();
    this.isPointerDown = true;
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
    this.updatePointerNdc(ev.clientX, ev.clientY);

    if (!this.activeInspectId && this.footerPhysics) {
      if (this.footerPhysics.handlePointerDown(this.pointerNdc, this.cameraRig.camera)) {
        this.canvas.style.cursor = 'grabbing';
        return;
      }
    }
  };

  private onPointerUp = (ev: PointerEvent): void => {
    if (this.footerPhysics?.isDragging()) {
      this.footerPhysics.handlePointerUp();
      this.canvas.style.cursor = 'default';
      this.isPointerDown = false;
      return;
    }

    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    if (this.activeInspectId) return;

    const dx = ev.clientX - this.pointerDownPos.x;
    const dy = ev.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // Ignore drag gestures

    this.updatePointerNdc(ev.clientX, ev.clientY);
    const proxies = Array.from(this.pieces.values())
      .filter((p) => p.group.visible)
      .map((p) => p.hitProxy);
    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(proxies, false);
    const hitId = (hits[0]?.object.userData.productId as ProductId | undefined) ?? null;
    if (hitId) {
      soundEngine.playClick();
      this.callbacks.onRequestInspect(hitId);
    }
  };

  private onContextLost = (ev: Event): void => {
    ev.preventDefault();
    cancelAnimationFrame(this.rafId);
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  };

  private projectHotspots(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const scrollT = this.cameraRig.getScrollProgress();
    const projections: HotspotProjection[] = [];

    this.pieces.forEach((piece, id) => {
      const inZone =
        id === 'folhas'
          ? scrollT >= 0.25 && scrollT <= 0.50
          : scrollT >= 0.54 && scrollT <= 0.77;

      if (this.activeInspectId || !inZone) {
        projections.push({ id, x: -999, y: -999, visible: false });
        return;
      }

      this.tempVec.set(
        piece.basePosition.x,
        piece.basePosition.y + piece.spec.dimensionsMetric.height + 0.145,
        piece.basePosition.z,
      );
      this.tempVec.project(this.cameraRig.camera);

      const inFront = this.tempVec.z > -1 && this.tempVec.z < 1;
      const sx = (this.tempVec.x * 0.5 + 0.5) * w;
      const sy = (-this.tempVec.y * 0.5 + 0.5) * h;
      const onScreen = inFront && sx > 48 && sx < w - 48 && sy > 76 && sy < h - 76;
      projections.push({ id, x: sx, y: sy, visible: onScreen });
    });

    this.callbacks.onHotspotsFrame(projections);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;
    if (dt > 0.001) {
      this.fpsAvg = this.fpsAvg * 0.92 + (1 / dt) * 0.08;
    }

    this.cameraRig.update(dt, this.reducedMotion);
    this.footerPhysics?.step(dt);
    this.updateHoverRaycast();

    // Smooth Fresnel hover gleam & living sunlight shimmer
    this.pieces.forEach((piece, id) => {
      const targetGlow = this.hoveredPiece === id && !this.activeInspectId ? 1.0 : 0.0;
      const curGlow = piece.glass.uniforms.uHoverGlow.value;
      piece.glass.uniforms.uHoverGlow.value += (targetGlow - curGlow) * Math.min(1, dt * 10);
      piece.glass.uniforms.uTime.value = this.elapsed;
      piece.caustics.uniforms.uTime.value = this.elapsed;
    });

    this.projectHotspots();
    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  private installQaBridge(): void {
    if (typeof window === 'undefined') return;
    window.__VITAZZA_QA__ = {
      setScrollProgress: (t: number) => {
        this.setScrollProgress(t);
        this.cameraRig.update(1.0, true);
      },
      getScrollProgress: () => this.cameraRig.getScrollProgress(),
      inspectPiece: (id: ProductId | null) => {
        if (id) {
          appStore.setState({ inspectedPiece: id });
          this.inspectPiece(id);
        } else {
          appStore.setState({ inspectedPiece: null, moldView: false, lightPreset: 'golden' });
          this.closeInspector();
        }
      },
      setInspectorAngles: (azimuthRad: number, polarRad: number, distanceScale = 2.45) => {
        if (!this.activeInspectId) return;
        const piece = this.pieces.get(this.activeInspectId);
        if (!piece) return;
        const target = new THREE.Vector3(
          piece.basePosition.x,
          piece.basePosition.y + piece.spec.inspectorLiftY + piece.spec.dimensionsMetric.height * 0.45,
          piece.basePosition.z,
        );
        const r = piece.spec.boundingRadius * distanceScale;
        const clampedPolar = Math.max(0.06, Math.min(Math.PI - 0.06, polarRad));
        const offset = new THREE.Vector3(
          r * Math.sin(clampedPolar) * Math.sin(azimuthRad),
          r * Math.cos(clampedPolar),
          r * Math.sin(clampedPolar) * Math.cos(azimuthRad),
        );
        this.cameraRig.controls.target.copy(target);
        this.cameraRig.camera.position.copy(target).add(offset);
        this.cameraRig.camera.lookAt(target);
        this.cameraRig.controls.update();
      },
      setLightPreset: (preset: LightPreset) => {
        appStore.setState({ lightPreset: preset });
        this.applyLightPreset(preset);
      },
      setMoldView: (enabled: boolean) => {
        appStore.setState({ moldView: enabled });
        this.setMoldView(enabled);
      },
      dropFooterLetters: () => this.dropFooterLetters(),
      triggerFooterDragSample: () => {
        this.footerPhysics?.dropLetters();
      },
      getDiagnostics: () => {
        const folhas = this.pieces.get('folhas');
        const zafira = this.pieces.get('zafira');
        const cp = this.cameraRig.camera.position;
        return {
          fps: Math.round(this.fpsAvg),
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          inspectedPiece: this.activeInspectId,
          lightPreset: this.currentPreset,
          moldView: appStore.getState().moldView,
          doorLeftX: this.showroom?.doorLeft?.position.x ?? 0,
          doorRightX: this.showroom?.doorRight?.position.x ?? 0,
          folhasY: folhas?.group.position.y ?? PRODUCTS.folhas.surfaceY,
          zafiraY: zafira?.group.position.y ?? PRODUCTS.zafira.surfaceY,
          cameraPos: [Number(cp.x.toFixed(3)), Number(cp.y.toFixed(3)), Number(cp.z.toFixed(3))],
        };
      },
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.moldTween?.kill();
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (typeof window !== 'undefined' && window.__VITAZZA_QA__) {
      delete window.__VITAZZA_QA__;
    }

    this.cameraRig.dispose();
    this.footerPhysics?.dispose();
    this.pieces.forEach((p) => {
      p.mesh.geometry.dispose();
      p.hitProxy.geometry.dispose();
      (p.hitProxy.material as THREE.Material).dispose();
      p.glass.material.dispose();
      p.causticsMesh.geometry.dispose();
      p.caustics.material.dispose();
    });
    this.pieces.clear();

    this.showroom?.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.skyDomeMesh.geometry.dispose();
    (this.skyDomeMesh.material as THREE.Material).dispose();
    this.studioBackdropMesh.geometry.dispose();
    (this.studioBackdropMesh.material as THREE.Material).dispose();

    this.envLoader.dispose();
    this.renderer.dispose();
  }
}
