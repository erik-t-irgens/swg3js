// The line of a shot that lands the instant it is fired (a disruptor's, a bolt of lightning's): from the muzzle to the mark, thinning away.
//
// Each beam has two materials of its own, since it fades by itself, and they are kept and used again: a material made for a shot is a
// program built by that shot's first draw on WebGPU, in the middle of a fight. A few stand ready from the loading screen on (`warmUp`), and
// one made because more are up at once than ever before is told (`onMade`), so it is built before a frame meets it.
//
// Pure but for three, so node runs it (`tools/swg/tests/beams.test.ts`).
import * as THREE from 'three';

interface Beam {
  mesh: THREE.Group;
  core: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  width: number;
}

/** How many stand ready: two rifles fired by turns, and an ion gun's jump beside them. */
export const BEAMS_READY = 6;

const Z = new THREE.Vector3(0, 0, 1);
const WHITE = new THREE.Color(0xffffff);
const along = new THREE.Vector3();
const far = new THREE.Vector3(0, -900, 0);
const farther = new THREE.Vector3(0, -901, 0);

export class Beams {
  /** Those in the air now, and those put by. */
  private readonly up: Beam[] = [];
  private readonly spare: Beam[] = [];
  private readonly coreShape = new THREE.CylinderGeometry(0.012, 0.012, 1, 5, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private readonly glowShape = new THREE.CylinderGeometry(0.045, 0.045, 1, 8, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  /** Told each beam as it is made, and the warm-up's at every arrival (`Bolts.onMade`). */
  onMade: ((meshes: THREE.Object3D[]) => void) | null = null;
  /** How many were ever made, for the console. */
  made = 0;
  private readonly scene: THREE.Scene;
  /** What marks a mesh as one of the things that move about, for every pass that draws those (`markActor`). */
  private readonly mark: (o: THREE.Object3D) => void;

  constructor(scene: THREE.Scene, mark: (o: THREE.Object3D) => void) {
    this.scene = scene;
    this.mark = mark;
  }

  /** One more, from `from` to `to`, thinning away over `life` seconds; `width` is over the plain beam's. */
  fire(from: THREE.Vector3, to: THREE.Vector3, color: number, life: number, width: number): void {
    along.copy(to).sub(from);
    const len = along.length();
    if (len < 1e-3) return;
    let b = this.spare.pop();
    const fresh = b === undefined;
    b ??= this.make();
    b.age = 0;
    b.life = life;
    b.width = width;
    b.core.color.set(color).lerp(WHITE, 0.7).multiplyScalar(1.6);
    b.glow.color.set(color).multiplyScalar(1.3);
    b.glow.opacity = 0.9;
    b.mesh.position.copy(from);
    b.mesh.quaternion.setFromUnitVectors(Z, along.divideScalar(len));
    b.mesh.scale.set(width, width, len);
    this.scene.add(b.mesh);
    this.up.push(b);
    if (fresh && !this.warming) this.onMade?.([b.mesh]);
  }

  private make(): Beam {
    const core = new THREE.MeshBasicMaterial({ toneMapped: false });
    const glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    // Out of the shadows' maps and never rained on, as a bolt's own are (`Bolts.materialsFor`): both are in a program's key.
    for (const m of [core, glow]) {
      m.userData.unlit = true;
      m.userData.dry = true;
    }
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(this.coreShape, core), new THREE.Mesh(this.glowShape, glow));
    this.mark(mesh);
    this.made++;
    return { mesh, core, glow, age: 0, life: 1, width: 1 };
  }
  private warming = false;

  /** Far under the world and gone at the next step, at each arrival, as the bolts' own warm-up is: each is told at once. */
  warmUp(): void {
    this.warming = true;
    const was = this.up.length;
    try {
      for (let i = 0; i < BEAMS_READY; i++) this.fire(far, farther, 0xff6030, 1e-6, 1);
    } finally {
      this.warming = false;
    }
    this.onMade?.(this.up.slice(was).map((b) => b.mesh));
  }

  step(dt: number): void {
    for (let i = this.up.length - 1; i >= 0; i--) {
      const b = this.up[i];
      b.age += dt;
      const t = b.age / b.life;
      if (t >= 1) {
        this.put(i);
        continue;
      }
      const w = b.width * (1 - t * t);
      b.mesh.scale.x = w;
      b.mesh.scale.y = w;
      b.glow.opacity = (1 - t) * 0.9;
    }
  }

  private put(i: number): void {
    const b = this.up[i];
    this.scene.remove(b.mesh);
    this.up.splice(i, 1);
    this.spare.push(b);
  }

  /** All of them out of the air (leaving a planet), kept for the next. */
  clear(): void {
    for (let i = this.up.length - 1; i >= 0; i--) this.put(i);
  }

  dispose(): void {
    this.clear();
    for (const b of this.spare) {
      b.core.dispose();
      b.glow.dispose();
    }
    this.spare.length = 0;
    this.coreShape.dispose();
    this.glowShape.dispose();
  }
}
