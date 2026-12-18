import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createFooterGlassLetterMaterial } from './shaders/recycledGlass.glsl';
import { soundEngine } from '@/audio/SoundEngine';

interface LetterEntity {
  char: string;
  mesh: THREE.Mesh;
  body: CANNON.Body;
  homeX: number;
}

/**
 * Act 5 interactive cannon-es rigid-body physics for the 7 translucent
 * recycled sea-green glass letters "V I T A Z Z A".
 * Supports mouse & touch drag/fling + velocity-proportional Web Audio glass impacts.
 */
export class FooterPhysics {
  public readonly group = new THREE.Group();
  private readonly world: CANNON.World;
  private readonly letters: LetterEntity[] = [];
  private readonly material: THREE.MeshPhysicalMaterial;
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 21.35);
  private readonly raycaster = new THREE.Raycaster();
  private readonly dragHit = new THREE.Vector3();

  private active = false;
  private hasDropped = false;
  private dragged: LetterEntity | null = null;
  private dragVelocity = new THREE.Vector3();
  private lastDragPos = new THREE.Vector3();

  // World-space arena directly in front of the Act 5 Manifesto camera (x=1.85, y=1.54, z=-19.05 -> looking at z=-21.5)
  private readonly arenaCenterX = 1.85;
  private readonly arenaZ = -21.35;
  private readonly floorY = 0.72;
  private readonly halfWidth = 1.65;

  constructor(envMap: THREE.Texture | null) {
    this.group.name = 'ACT5_Physics_VITAZZA';
    this.material = createFooterGlassLetterMaterial(envMap);

    this.world = new CANNON.World();
    this.world.gravity.set(0, -10.8, 0);
    this.world.broadphase = new CANNON.NaiveBroadphase();
    this.world.allowSleep = true;

    const glassMat = new CANNON.Material('glass');
    const wallMat = new CANNON.Material('wall');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(glassMat, glassMat, {
        friction: 0.28,
        restitution: 0.44,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(glassMat, wallMat, {
        friction: 0.36,
        restitution: 0.38,
      }),
    );

    // Arena containment bounds (floor + left/right + front/back z-slab so letters stay cleanly framed)
    this.addStaticPlane(
      new CANNON.Vec3(0, this.floorY, 0),
      new CANNON.Quaternion().setFromEuler(-Math.PI / 2, 0, 0),
      wallMat,
    );
    this.addStaticPlane(
      new CANNON.Vec3(this.arenaCenterX - this.halfWidth, 0, 0),
      new CANNON.Quaternion().setFromEuler(0, Math.PI / 2, 0),
      wallMat,
    );
    this.addStaticPlane(
      new CANNON.Vec3(this.arenaCenterX + this.halfWidth, 0, 0),
      new CANNON.Quaternion().setFromEuler(0, -Math.PI / 2, 0),
      wallMat,
    );
    // Keep letters constrained neatly in a 0.36 m Z corridor
    this.addStaticPlane(
      new CANNON.Vec3(0, 0, this.arenaZ - 0.18),
      new CANNON.Quaternion(),
      wallMat,
    );
    this.addStaticPlane(
      new CANNON.Vec3(0, 0, this.arenaZ + 0.18),
      new CANNON.Quaternion().setFromEuler(0, Math.PI, 0),
      wallMat,
    );

    // Create 7 sculpted beveled 3D extruded glass letters: V I T A Z Z A
    const word = ['V', 'I', 'T', 'A', 'Z', 'Z', 'A'];
    const spacing = 0.41;
    const startX = this.arenaCenterX - ((word.length - 1) * spacing) / 2;

    word.forEach((ch, idx) => {
      const geom = this.createLetterGeometry(ch);
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.name = `VITAZZA_Letter_${idx}_${ch}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.renderOrder = 7;

      geom.computeBoundingBox();
      const box = geom.boundingBox!;
      const size = new THREE.Vector3();
      box.getSize(size);

      const homeX = startX + idx * spacing;
      const body = new CANNON.Body({
        mass: 1.35,
        material: glassMat,
        shape: new CANNON.Box(new CANNON.Vec3(size.x * 0.48, size.y * 0.48, size.z * 0.5)),
        position: new CANNON.Vec3(homeX, this.floorY + 2.4 + idx * 0.24, this.arenaZ),
        linearDamping: 0.14,
        angularDamping: 0.22,
      });

      body.addEventListener('collide', (ev: { contact: CANNON.ContactEquation }) => {
        if (!this.active) return;
        const speed = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (speed > 0.65) {
          soundEngine.playGlassImpact(speed);
        }
      });

      body.sleep();
      this.world.addBody(body);
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      this.group.add(mesh);
      this.letters.push({ char: ch, mesh, body, homeX });
    });

    this.group.visible = false;
  }

  private addStaticPlane(pos: CANNON.Vec3, quat: CANNON.Quaternion, mat: CANNON.Material): void {
    const b = new CANNON.Body({ mass: 0, material: mat, shape: new CANNON.Plane() });
    b.position.copy(pos);
    b.quaternion.copy(quat);
    this.world.addBody(b);
  }

  public setEnvMap(envMap: THREE.Texture | null): void {
    this.material.envMap = envMap;
    this.material.needsUpdate = true;
  }

  public setActive(isAct5: boolean): void {
    this.active = isAct5;
    this.group.visible = isAct5;
    if (isAct5 && !this.hasDropped) {
      this.dropLetters();
    }
  }

  public dropLetters(): void {
    this.hasDropped = true;
    this.letters.forEach((ent, idx) => {
      ent.body.wakeUp();
      ent.body.position.set(
        ent.homeX + (Math.random() - 0.5) * 0.08,
        this.floorY + 1.55 + idx * 0.22,
        this.arenaZ + (Math.random() - 0.5) * 0.05,
      );
      ent.body.velocity.set((Math.random() - 0.5) * 0.35, -0.8, 0);
      ent.body.angularVelocity.set(
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.5) * 1.8,
      );
      ent.body.quaternion.setFromEuler(
        (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 0.4,
      );
    });
  }

  public getLetterMeshes(): THREE.Mesh[] {
    return this.letters.map((l) => l.mesh);
  }

  public handlePointerDown(ndc: THREE.Vector2, camera: THREE.Camera): boolean {
    if (!this.active) return false;
    this.raycaster.setFromCamera(ndc, camera);
    const hits = this.raycaster.intersectObjects(this.getLetterMeshes(), false);
    if (hits.length === 0) return false;

    const hitMesh = hits[0].object;
    const found = this.letters.find((l) => l.mesh === hitMesh);
    if (!found) return false;

    this.dragged = found;
    found.body.wakeUp();
    found.body.type = CANNON.Body.KINEMATIC;
    found.body.velocity.setZero();
    found.body.angularVelocity.setZero();
    this.lastDragPos.set(found.body.position.x, found.body.position.y, found.body.position.z);
    this.dragVelocity.set(0, 0, 0);
    soundEngine.playHover();
    return true;
  }

  public handlePointerMove(ndc: THREE.Vector2, camera: THREE.Camera): boolean {
    if (!this.dragged || !this.active) return false;
    this.raycaster.setFromCamera(ndc, camera);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
      const cx = Math.min(
        this.arenaCenterX + this.halfWidth - 0.16,
        Math.max(this.arenaCenterX - this.halfWidth + 0.16, this.dragHit.x),
      );
      const cy = Math.min(this.floorY + 2.1, Math.max(this.floorY + 0.18, this.dragHit.y));
      this.dragVelocity
        .set(cx - this.lastDragPos.x, cy - this.lastDragPos.y, 0)
        .multiplyScalar(22);
      this.lastDragPos.set(cx, cy, this.arenaZ);
      this.dragged.body.position.set(cx, cy, this.arenaZ);
    }
    return true;
  }

  public handlePointerUp(): void {
    if (!this.dragged) return;
    const b = this.dragged.body;
    b.type = CANNON.Body.DYNAMIC;
    b.wakeUp();
    b.velocity.set(
      Math.max(-6, Math.min(6, this.dragVelocity.x)),
      Math.max(-6, Math.min(6, this.dragVelocity.y)),
      (Math.random() - 0.5) * 0.5,
    );
    b.angularVelocity.set(
      (Math.random() - 0.5) * 2.5,
      (Math.random() - 0.5) * 2.5,
      -this.dragVelocity.x * 1.1,
    );
    this.dragged = null;
  }

  public isDragging(): boolean {
    return this.dragged !== null;
  }

  public step(dt: number): void {
    if (!this.active) return;
    const safeDt = Math.min(dt, 1 / 30);
    this.world.step(1 / 60, safeDt, 3);

    for (const ent of this.letters) {
      ent.mesh.position.set(ent.body.position.x, ent.body.position.y, ent.body.position.z);
      ent.mesh.quaternion.set(
        ent.body.quaternion.x,
        ent.body.quaternion.y,
        ent.body.quaternion.z,
        ent.body.quaternion.w,
      );
    }
  }

  /**
   * Sculptural architectural beveled 3D vector letterforms for V I T A Z Z A (100% procedural, zero font JSON).
   */
  private createLetterGeometry(char: string): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    const s = 0.34; // ~34 cm tall monumental glass letterforms

    if (char === 'V') {
      shape.moveTo(-0.46 * s, 0.5 * s);
      shape.lineTo(-0.22 * s, 0.5 * s);
      shape.lineTo(0.0, -0.18 * s);
      shape.lineTo(0.22 * s, 0.5 * s);
      shape.lineTo(0.46 * s, 0.5 * s);
      shape.lineTo(0.12 * s, -0.5 * s);
      shape.lineTo(-0.12 * s, -0.5 * s);
      shape.closePath();
    } else if (char === 'I') {
      shape.moveTo(-0.14 * s, -0.5 * s);
      shape.lineTo(0.14 * s, -0.5 * s);
      shape.lineTo(0.14 * s, 0.5 * s);
      shape.lineTo(-0.14 * s, 0.5 * s);
      shape.closePath();
    } else if (char === 'T') {
      shape.moveTo(-0.44 * s, 0.5 * s);
      shape.lineTo(0.44 * s, 0.5 * s);
      shape.lineTo(0.44 * s, 0.27 * s);
      shape.lineTo(0.13 * s, 0.27 * s);
      shape.lineTo(0.13 * s, -0.5 * s);
      shape.lineTo(-0.13 * s, -0.5 * s);
      shape.lineTo(-0.13 * s, 0.27 * s);
      shape.lineTo(-0.44 * s, 0.27 * s);
      shape.closePath();
    } else if (char === 'A') {
      shape.moveTo(-0.46 * s, -0.5 * s);
      shape.lineTo(-0.14 * s, 0.5 * s);
      shape.lineTo(0.14 * s, 0.5 * s);
      shape.lineTo(0.46 * s, -0.5 * s);
      shape.lineTo(0.22 * s, -0.5 * s);
      shape.lineTo(0.14 * s, -0.22 * s);
      shape.lineTo(-0.14 * s, -0.22 * s);
      shape.lineTo(-0.22 * s, -0.5 * s);
      shape.closePath();

      const hole = new THREE.Path();
      hole.moveTo(-0.085 * s, -0.02 * s);
      hole.lineTo(0.085 * s, -0.02 * s);
      hole.lineTo(0.0, 0.26 * s);
      hole.closePath();
      shape.holes.push(hole);
    } else {
      // 'Z'
      shape.moveTo(-0.42 * s, 0.5 * s);
      shape.lineTo(0.42 * s, 0.5 * s);
      shape.lineTo(0.42 * s, 0.29 * s);
      shape.lineTo(-0.12 * s, -0.28 * s);
      shape.lineTo(0.42 * s, -0.28 * s);
      shape.lineTo(0.42 * s, -0.5 * s);
      shape.lineTo(-0.42 * s, -0.5 * s);
      shape.lineTo(-0.42 * s, -0.29 * s);
      shape.lineTo(0.12 * s, 0.28 * s);
      shape.lineTo(-0.42 * s, 0.28 * s);
      shape.closePath();
    }

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 8,
    });
    geom.center();
    geom.computeVertexNormals();
    return geom;
  }

  public dispose(): void {
    this.letters.forEach((l) => l.mesh.geometry.dispose());
    this.material.dispose();
  }
}
