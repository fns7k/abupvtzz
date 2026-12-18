import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { assetUrl } from '@/lib/assetPath';

export interface ShowroomAssets {
  root: THREE.Group;
  doorLeft: THREE.Object3D | null;
  doorRight: THREE.Object3D | null;
  glassMaterials: THREE.Material[];
}

export interface ReflectionEnvs {
  folhasEnv: THREE.Texture;
  zafiraEnv: THREE.Texture;
  studioEnv: THREE.Texture;
  galleryEnv: THREE.Texture;
}

/**
 * 100% Offline Asset & Environment Manager.
 * - DRACOLoader strictly bound to local /draco/
 * - KTX2Loader strictly bound to local /basis/ + detectSupport(renderer)
 * - Promise caching Map (evicts only on error for safe retry)
 * - Captures real per-piece CubeCamera -> PMREMGenerator reflection maps inside the showroom
 */
export class EnvironmentLoader {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly gltfLoader: GLTFLoader;
  private readonly dracoLoader: DRACOLoader;
  private readonly ktx2Loader: KTX2Loader;
  private readonly textureLoader: THREE.TextureLoader;
  private readonly gltfCache = new Map<string, Promise<GLTF>>();
  private readonly textureCache = new Map<string, Promise<THREE.Texture>>();
  private readonly disposableTextures = new Set<THREE.Texture>();
  private readonly disposableTargets = new Set<THREE.WebGLRenderTarget>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(assetUrl('/draco/'));
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });
    this.dracoLoader.preload();

    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath(assetUrl('/basis/'));
    this.ktx2Loader.detectSupport(renderer);

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);

    this.textureLoader = new THREE.TextureLoader();
  }

  public loadGLTF(url: string): Promise<GLTF> {
    const resolved = assetUrl(url);
    const existing = this.gltfCache.get(resolved);
    if (existing) return existing;

    const promise = new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(
        resolved,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          this.gltfCache.delete(resolved);
          reject(err);
        },
      );
    });
    this.gltfCache.set(resolved, promise);
    return promise;
  }

  public loadTexture(
    url: string,
    options: {
      srgb?: boolean;
      repeat?: [number, number];
      wrap?: THREE.Wrapping;
      flipY?: boolean;
    } = {},
  ): Promise<THREE.Texture> {
    const resolved = assetUrl(url);
    const key = `${resolved}|${options.srgb ? 's' : 'l'}|${options.repeat?.join(',') ?? '1,1'}|${options.flipY ?? true}`;
    const existing = this.textureCache.get(key);
    if (existing) return existing;

    const promise = new Promise<THREE.Texture>((resolve, reject) => {
      this.textureLoader.load(
        resolved,
        (tex) => {
          tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          const wrap = options.wrap ?? THREE.RepeatWrapping;
          tex.wrapS = wrap;
          tex.wrapT = wrap;
          if (options.repeat) {
            tex.repeat.set(options.repeat[0], options.repeat[1]);
          }
          if (options.flipY !== undefined) {
            tex.flipY = options.flipY;
          }
          tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
          tex.needsUpdate = true;
          this.disposableTextures.add(tex);
          resolve(tex);
        },
        undefined,
        (err) => {
          this.textureCache.delete(key);
          reject(err);
        },
      );
    });
    this.textureCache.set(key, promise);
    return promise;
  }

  public async loadShowroom(onProgress?: (fraction: number) => void): Promise<ShowroomAssets> {
    const [
      gltf,
      travAlbedo, travNormal, travRough,
      freijoAlbedo, freijoNormal, freijoRough,
      plasterAlbedo, plasterNormal, plasterRough,
      sandAlbedo, sandNormal, sandRough,
      floorAlbedo, floorNormal, floorRough, floorLightmap,
      marbleAlbedo, marbleNormal, marbleRough,
      linenAlbedo, linenNormal,
      fiberAlbedo, fiberNormal,
      gal01, gal02, gal03, gal04,
    ] = await Promise.all([
      this.loadGLTF('/models/vitazza-showroom.glb'),
      this.loadTexture('/textures/arch_travertine_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_travertine_normal.png'),
      this.loadTexture('/textures/arch_travertine_rough.png'),
      this.loadTexture('/textures/arch_freijo_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_freijo_normal.png'),
      this.loadTexture('/textures/arch_freijo_rough.png'),
      this.loadTexture('/textures/arch_plaster_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_plaster_normal.png'),
      this.loadTexture('/textures/arch_plaster_rough.png'),
      this.loadTexture('/textures/arch_sandstone_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_sandstone_normal.png'),
      this.loadTexture('/textures/arch_sandstone_rough.png'),
      this.loadTexture('/textures/arch_floor_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_floor_normal.png'),
      this.loadTexture('/textures/arch_floor_rough.png'),
      this.loadTexture('/textures/arch_floor_lightmap.png', { wrap: THREE.ClampToEdgeWrapping, flipY: false }),
      this.loadTexture('/textures/arch_marble_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_marble_normal.png'),
      this.loadTexture('/textures/arch_marble_rough.png'),
      this.loadTexture('/textures/arch_linen_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_linen_normal.png'),
      this.loadTexture('/textures/arch_fiber_albedo.png', { srgb: true }),
      this.loadTexture('/textures/arch_fiber_normal.png'),
      this.loadTexture('/textures/arch_gallery_01.png', { srgb: true, wrap: THREE.ClampToEdgeWrapping, flipY: false }),
      this.loadTexture('/textures/arch_gallery_02.png', { srgb: true, wrap: THREE.ClampToEdgeWrapping, flipY: false }),
      this.loadTexture('/textures/arch_gallery_03.png', { srgb: true, wrap: THREE.ClampToEdgeWrapping, flipY: false }),
      this.loadTexture('/textures/arch_gallery_04.png', { srgb: true, wrap: THREE.ClampToEdgeWrapping, flipY: false }),
    ]);

    onProgress?.(0.55);

    const root = gltf.scene.clone(true);
    const glassMaterials: THREE.Material[] = [];

    const matLibrary: Record<string, THREE.Material> = {
      MAT_floor: new THREE.MeshStandardMaterial({
        map: floorAlbedo,
        normalMap: floorNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: floorRough,
        roughness: 0.72,
        metalness: 0.0,
        lightMap: floorLightmap,
        lightMapIntensity: 0.85,
      }),
      MAT_plaster: new THREE.MeshStandardMaterial({
        map: plasterAlbedo,
        normalMap: plasterNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: plasterRough,
        roughness: 0.92,
        metalness: 0.0,
      }),
      MAT_sandstone: new THREE.MeshStandardMaterial({
        map: sandAlbedo,
        normalMap: sandNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: sandRough,
        roughness: 0.88,
        metalness: 0.0,
      }),
      MAT_freijo: new THREE.MeshStandardMaterial({
        map: freijoAlbedo,
        normalMap: freijoNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: freijoRough,
        roughness: 0.62,
        metalness: 0.0,
      }),
      MAT_travertine: new THREE.MeshStandardMaterial({
        map: travAlbedo,
        normalMap: travNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: travRough,
        roughness: 0.78,
        metalness: 0.0,
      }),
      MAT_marble: new THREE.MeshStandardMaterial({
        map: marbleAlbedo,
        normalMap: marbleNormal,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: marbleRough,
        roughness: 0.52,
        metalness: 0.0,
      }),
      MAT_bronze: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#5a4634'),
        roughness: 0.36,
        metalness: 0.84,
      }),
      MAT_linen: new THREE.MeshPhysicalMaterial({
        map: linenAlbedo,
        normalMap: linenNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.92,
        metalness: 0.0,
        sheen: 0.38,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#f7f2e8'),
      }),
      MAT_fiber: new THREE.MeshPhysicalMaterial({
        map: fiberAlbedo,
        normalMap: fiberNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.22,
        sheenRoughness: 0.9,
        sheenColor: new THREE.Color('#dfd0b6'),
      }),
      MAT_ceramic: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d2c8ba'),
        normalMap: plasterNormal,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.76,
        metalness: 0.0,
      }),
      MAT_foliage: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#3a5b34'),
        normalMap: linenNormal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: 0.48,
        metalness: 0.0,
      }),
      MAT_stems: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#475734'),
        roughness: 0.72,
        metalness: 0.0,
      }),
      MAT_arch_glass: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#edf5f2'),
        roughness: 0.05,
        metalness: 0.0,
        transparent: true,
        opacity: 0.16,
        reflectivity: 0.9,
        depthWrite: false,
      }),
      MAT_door_glass: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#d4e7e0'),
        roughness: 0.08,
        metalness: 0.0,
        transparent: true,
        opacity: 0.30,
        reflectivity: 0.95,
        depthWrite: false,
      }),
      MAT_sconce_glow: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff5e0'),
        emissive: new THREE.Color('#ffcf86'),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
      MAT_gallery_01: new THREE.MeshStandardMaterial({
        map: gal01,
        emissiveMap: gal01,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.42,
        roughness: 0.38,
      }),
      MAT_gallery_02: new THREE.MeshStandardMaterial({
        map: gal02,
        emissiveMap: gal02,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.42,
        roughness: 0.38,
      }),
      MAT_gallery_03: new THREE.MeshStandardMaterial({
        map: gal03,
        emissiveMap: gal03,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.42,
        roughness: 0.38,
      }),
      MAT_gallery_04: new THREE.MeshStandardMaterial({
        map: gal04,
        emissiveMap: gal04,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.42,
        roughness: 0.38,
      }),
    };

    glassMaterials.push(matLibrary.MAT_arch_glass, matLibrary.MAT_door_glass);

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const oldMat = obj.material as THREE.Material;
      let matKey = oldMat.name;
      // Explicit mesh-name binding for the 4 distinct backlit gallery frames
      if (obj.name === 'GALLERY_Frame_01') matKey = 'MAT_gallery_01';
      else if (obj.name === 'GALLERY_Frame_02') matKey = 'MAT_gallery_02';
      else if (obj.name === 'GALLERY_Frame_03') matKey = 'MAT_gallery_03';
      else if (obj.name === 'GALLERY_Frame_04') matKey = 'MAT_gallery_04';

      const replacement = matLibrary[matKey];
      if (replacement) {
        oldMat.dispose();
        obj.material = replacement;
      }
      const isGlass = obj.name.includes('Glass') || matKey.includes('glass');
      const isStaticSmall =
        obj.name.includes('Linen') ||
        obj.name.includes('Fiber') ||
        obj.name.includes('Foliage') ||
        obj.name.includes('Stems') ||
        obj.name.includes('Bronze') ||
        obj.name.includes('Gallery');
      obj.castShadow = !isGlass && !isStaticSmall && !obj.name.includes('Floor');
      obj.receiveShadow = !isGlass;
      if (!obj.name.startsWith('DOOR_')) {
        obj.updateMatrix();
        obj.matrixAutoUpdate = false;
      }
      if (isGlass) {
        obj.renderOrder = 3;
      }
    });

    const doorLeft = root.getObjectByName('DOOR_Left') ?? null;
    const doorRight = root.getObjectByName('DOOR_Right') ?? null;

    return { root, doorLeft, doorRight, glassMaterials };
  }

  /**
   * Captures real PMREM environment maps inside the 3D showroom at the exact positions
   * of Folhas (Dining Table) and Zafira (Lounge Sideboard), plus calibrated Studio ABUP
   * and Galeria Noturna PMREM reflection maps for the 3D Inspector presets.
   */
  public bakeReflectionEnvironments(
    scene: THREE.Scene,
    folhasPos: THREE.Vector3,
    zafiraPos: THREE.Vector3,
    hideDuringCapture: THREE.Object3D[],
  ): ReflectionEnvs {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileCubemapShader();

    const prevVis = hideDuringCapture.map((o) => o.visible);
    hideDuringCapture.forEach((o) => {
      o.visible = false;
    });

    const captureAt = (pos: THREE.Vector3, res: number): THREE.Texture => {
      const cubeRt = new THREE.WebGLCubeRenderTarget(res, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      const cubeCam = new THREE.CubeCamera(0.05, 45, cubeRt);
      cubeCam.position.copy(pos);
      cubeCam.update(this.renderer, scene);
      const envRt = pmrem.fromCubemap(cubeRt.texture);
      cubeRt.dispose();
      this.disposableTargets.add(envRt);
      return envRt.texture;
    };

    const folhasEnv = captureAt(folhasPos.clone().add(new THREE.Vector3(0, 0.14, 0)), 256);
    const zafiraEnv = captureAt(zafiraPos.clone().add(new THREE.Vector3(0, 0.14, 0)), 256);

    hideDuringCapture.forEach((o, idx) => {
      o.visible = prevVis[idx];
    });

    // Studio ABUP neutral photographic softbox PMREM (crisp white overhead & side strips)
    const studioEnv = this.buildProceduralLightRigEnv(pmrem, 'studio');
    // Galeria Noturna dramatic sculptural museum PMREM
    const galleryEnv = this.buildProceduralLightRigEnv(pmrem, 'gallery');

    pmrem.dispose();
    return { folhasEnv, zafiraEnv, studioEnv, galleryEnv };
  }

  private buildProceduralLightRigEnv(
    pmrem: THREE.PMREMGenerator,
    mode: 'studio' | 'gallery',
  ): THREE.Texture {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(mode === 'studio' ? '#dcd8d1' : '#111514');

    const addPanel = (
      pos: [number, number, number],
      rot: [number, number, number],
      size: [number, number],
      color: string,
      intensity: number,
    ) => {
      const geom = new THREE.PlaneGeometry(size[0], size[1]);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(mesh);
    };

    if (mode === 'studio') {
      // Soft architectural neutral daylight booth softboxes
      addPanel([0, 6, 0], [Math.PI / 2, 0, 0], [10, 10], '#ffffff', 2.4);
      addPanel([-7, 2.5, 2], [0, Math.PI / 2.2, 0], [8, 4.5], '#f5f8f7', 2.0);
      addPanel([7, 2.5, -2], [0, -Math.PI / 2.2, 0], [7, 4.0], '#fff7ed', 1.6);
      addPanel([0, 2.5, -7], [0, 0, 0], [9, 3.5], '#eef3f1', 1.2);
      addPanel([0, -5, 0], [-Math.PI / 2, 0, 0], [12, 12], '#c9c4bc', 0.85);
    } else {
      // Dramatic Galeria Noturna museum spotlighting + warm rim accents
      addPanel([0, 6.5, 0], [Math.PI / 2, 0, 0], [3.2, 3.2], '#fff0d6', 3.4);
      addPanel([-6.5, 2.6, 3.0], [0, Math.PI / 2.5, 0], [1.8, 5.2], '#ffd8a0', 2.8);
      addPanel([6.5, 2.0, -3.5], [0, -Math.PI / 2.4, 0], [1.6, 4.5], '#9cc8bc', 1.9);
      addPanel([0, -5, 0], [-Math.PI / 2, 0, 0], [10, 10], '#1d2220', 0.5);
    }

    const rt = pmrem.fromScene(envScene, 0.035);
    envScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.disposableTargets.add(rt);
    return rt.texture;
  }

  public dispose(): void {
    this.disposableTextures.forEach((tex) => tex.dispose());
    this.disposableTextures.clear();
    this.disposableTargets.forEach((rt) => rt.dispose());
    this.disposableTargets.clear();
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
    this.gltfCache.clear();
    this.textureCache.clear();
  }
}
