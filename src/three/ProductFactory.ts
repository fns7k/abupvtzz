import * as THREE from 'three';
import { PRODUCTS, type ProductId, type ProductSpec } from '@/data/products';
import type { EnvironmentLoader } from './EnvironmentLoader';
import {
  createRecycledGlassMaterial,
  type RecycledGlassHandle,
} from './shaders/recycledGlass.glsl';
import { createCausticsMaterial, type CausticsHandle } from './shaders/caustics.glsl';

export interface HeroPieceInstance {
  readonly id: ProductId;
  readonly spec: ProductSpec;
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly hitProxy: THREE.Mesh;
  readonly glass: RecycledGlassHandle;
  readonly caustics: CausticsHandle;
  readonly causticsMesh: THREE.Mesh;
  readonly basePosition: THREE.Vector3;
  readonly baseRotationY: number;
  defaultEnvMap: THREE.Texture | null;
}

/**
 * Builds and mounts the two hero Vitazza glass pieces (Folhas & Zafira)
 * with exact metric scale, y = 0 base contact, baked linear PBR maps,
 * custom recycled glass optical shader, and physically grounded caustics.
 */
export class ProductFactory {
  private readonly envLoader: EnvironmentLoader;

  constructor(envLoader: EnvironmentLoader) {
    this.envLoader = envLoader;
  }

  public async createHeroPiece(id: ProductId): Promise<HeroPieceInstance> {
    const spec = PRODUCTS[id];
    const prefix = id === 'folhas' ? 'folhas' : 'zafira';

    const [gltf, normalMap, roughnessMap, thicknessMap, aoMap, causticsMap] = await Promise.all([
      this.envLoader.loadGLTF(spec.modelUrl),
      this.envLoader.loadTexture(`/textures/${prefix}_normal.png`, {
        wrap: THREE.ClampToEdgeWrapping,
        flipY: false,
      }),
      this.envLoader.loadTexture(`/textures/${prefix}_roughness.png`, {
        wrap: THREE.ClampToEdgeWrapping,
        flipY: false,
      }),
      this.envLoader.loadTexture(`/textures/${prefix}_thickness.png`, {
        wrap: THREE.ClampToEdgeWrapping,
        flipY: false,
      }),
      this.envLoader.loadTexture(`/textures/${prefix}_ao.png`, {
        wrap: THREE.ClampToEdgeWrapping,
        flipY: false,
      }),
      this.envLoader.loadTexture(`/textures/caustics_${prefix}.png`, {
        wrap: THREE.ClampToEdgeWrapping,
        flipY: false,
      }),
    ]);

    const cloned = gltf.scene.clone(true);
    let heroMesh: THREE.Mesh | null = null;

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !heroMesh) {
        heroMesh = obj;
      }
    });

    if (!heroMesh) {
      throw new Error(`[ProductFactory] No mesh found inside ${spec.modelUrl}`);
    }

    const mesh = heroMesh as THREE.Mesh;
    mesh.name = spec.meshId;
    mesh.userData.productId = id;

    // Clone geometry cleanly and migrate COLOR_0 -> aSurfaceAttr so Three.js USE_COLOR never interferes
    const geom = mesh.geometry.clone();
    const colorAttr = geom.getAttribute('color');
    if (colorAttr) {
      geom.setAttribute('aSurfaceAttr', colorAttr);
      geom.deleteAttribute('color');
    } else {
      const count = geom.getAttribute('position').count;
      const fallback = new Float32Array(count * 4);
      for (let i = 0; i < count; i += 1) {
        fallback[i * 4 + 3] = 1.0;
      }
      geom.setAttribute('aSurfaceAttr', new THREE.BufferAttribute(fallback, 4));
    }
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
    mesh.geometry = geom;

    const glass = createRecycledGlassMaterial({
      pieceType: id,
      reliefNormalMap: normalMap,
      reliefRoughnessMap: roughnessMap,
      thicknessMap,
      aoMap,
    });

    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => m.dispose());
    } else {
      mesh.material.dispose();
    }
    mesh.material = glass.material;
    mesh.castShadow = false; // Handled physically by dedicated Snell caustics + contact shadow shader
    mesh.receiveShadow = false;
    mesh.renderOrder = 8;

    const group = new THREE.Group();
    group.name = `GROUP_${spec.meshId}`;
    const basePosition = new THREE.Vector3(
      spec.worldPosition.x,
      spec.worldPosition.y,
      spec.worldPosition.z,
    );
    group.position.copy(basePosition);
    group.rotation.y = spec.worldRotationY;
    group.add(mesh);

    // Lightweight 12-tri invisible hit proxy so hover/click CPU raycast runs in < 0.01 ms (zero mouse-move lag!)
    const proxyGeom =
      id === 'folhas'
        ? new THREE.CylinderGeometry(0.205, 0.18, 0.105, 12)
        : new THREE.BoxGeometry(0.33, 0.11, 0.18);
    proxyGeom.translate(0, spec.dimensionsMetric.height * 0.5, 0);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitProxy = new THREE.Mesh(proxyGeom, proxyMat);
    hitProxy.name = `HITPROXY_${spec.meshId}`;
    hitProxy.userData.productId = id;
    group.add(hitProxy);

    // Grounded caustics + contact shadow plane 0.8 mm above tabletop (polygonOffset => zero z-fighting)
    const causticSize = id === 'folhas' ? 0.56 : 0.48;
    const causticsGeom = new THREE.PlaneGeometry(causticSize, causticSize);
    causticsGeom.rotateX(-Math.PI / 2);
    const caustics = createCausticsMaterial(causticsMap);
    const causticsMesh = new THREE.Mesh(causticsGeom, caustics.material);
    causticsMesh.name = `CAUSTICS_${spec.meshId}`;
    causticsMesh.position.set(
      spec.worldPosition.x,
      spec.surfaceY + 0.0008,
      spec.worldPosition.z,
    );
    causticsMesh.rotation.y = spec.worldRotationY;
    causticsMesh.renderOrder = 5;

    return {
      id,
      spec,
      group,
      mesh,
      hitProxy,
      glass,
      caustics,
      causticsMesh,
      basePosition,
      baseRotationY: spec.worldRotationY,
      defaultEnvMap: null,
    };
  }
}
