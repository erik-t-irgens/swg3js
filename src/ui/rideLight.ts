// A kept ride or ship as light: turning on the datapad's stage, and one still of each for the ring a held key brings up. Both are the
// hologram display's own projector (`HoloProjector.shot`), which draws a model in three's own context off the screen; what it drew is
// copied here at once, in the same breath, so the display's own pictures of the next frame are not touched.
//
// The model is the garage's, hung with its parts and never stood: nothing of the world's programs is asked for it. What moves by joints
// (an animal, a pod) is drawn as it stands at rest, since the projector knows no joints. A few are kept, the last looked at, and the
// rest are let go of.
import * as THREE from 'three';
import { COL, colourOf } from '../core/palette.ts';
import { SHOT_FOE, type HoloProjector, type ProjectorCanvas, type ShotLook } from './holo/holoProjector.ts';

/** Where the projector's square goes on a canvas of ours: it asks a display's own canvas for a place first, and here the place is known. */
class Lay implements ProjectorCanvas {
  to: CanvasRenderingContext2D | null = null;
  x = 0;
  y = 0;
  side = 0;
  at(): this {
    return this;
  }
  tall(): this {
    return this;
  }
  faint(): this {
    return this;
  }
  image(pic: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): void {
    this.to?.drawImage(pic, sx, sy, sw, sh, this.x, this.y, this.side, this.side);
  }
}

/** How many models are kept ready, and how many shots a still waits for: a big model goes up to the projector a piece a shot. */
const KEPT = 8;
const STILL_AFTER = 14;
/** A still's own size (px). */
const STILL_W = 240;
const STILL_H = 180;

export interface RideLightDeps {
  /** The projector, once its programs are built; null without one. */
  projector(): HoloProjector | null;
  /** The model of a thing, its parts on it; null where there is none. */
  model(key: string): Promise<THREE.Object3D | null>;
}

interface Kept {
  root: THREE.Object3D | null;
  shots: number;
}

export class RideLight {
  private readonly deps: RideLightDeps;
  private readonly kept = new Map<string, Kept>();
  private readonly loading = new Set<string>();
  private readonly stills = new Map<string, string>();
  private readonly turned = new THREE.Quaternion();
  private readonly look: ShotLook = { colour: COL.accent, hot: COL.bad, lean: 0.3, mark: 0, jolt: 0, body: 0.4, line: 0.85, rake: 0.2, hurt: null };
  private readonly lay = new Lay();

  constructor(deps: RideLightDeps) {
    this.deps = deps;
  }

  /** A theme switched: the stills are drawn again in its colours as they are next asked for. */
  repaint(): void {
    this.stills.clear();
    for (const k of this.kept.values()) k.shots = 0;
  }

  /** One that was fitted or painted afresh is another model. */
  forget(key: string): void {
    this.kept.delete(key);
    this.stills.delete(key);
  }

  private of(key: string): Kept | null {
    const k = this.kept.get(key);
    if (k) {
      // The last looked at is the last to go.
      this.kept.delete(key);
      this.kept.set(key, k);
      return k;
    }
    if (this.loading.has(key)) return null;
    this.loading.add(key);
    void this.deps
      .model(key)
      .catch(() => null)
      .then((root) => {
        this.loading.delete(key);
        this.kept.set(key, { root: root ? atRest(root) : null, shots: 0 });
        for (const old of this.kept.keys()) {
          if (this.kept.size <= KEPT) break;
          this.kept.delete(old);
        }
      });
    return null;
  }

  /** One shot of a thing, turned so far; false while its model is on the way, or where there is none or no projector. */
  private shoot(key: string, turn: number): Kept | null {
    const pr = this.deps.projector();
    if (!pr || pr.failed || !pr.ready) return null;
    const k = this.of(key);
    if (!k?.root) return null;
    this.turned.setFromAxisAngle(UP, turn);
    if (!pr.shot(SHOT_FOE, k.root, this.turned, this.look)) return null;
    k.shots++;
    return k;
  }

  /** What the projector has just drawn, copied onto a canvas of ours. */
  private put(c: CanvasRenderingContext2D, x: number, y: number, side: number): void {
    this.lay.to = c;
    this.lay.x = x;
    this.lay.y = y;
    this.lay.side = side;
    this.deps.projector()!.put(this.lay, SHOT_FOE);
    this.lay.to = null;
  }

  /** The thing on the stage, on a round of light. False while there is nothing of it to draw. */
  stage(canvas: HTMLCanvasElement, key: string, turn: number): boolean {
    if (!this.shoot(key, turn)) return false;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const box = canvas.parentElement?.getBoundingClientRect();
    const w = Math.round((box?.width ?? 0) * sharp);
    const h = Math.round((box?.height ?? 0) * sharp);
    if (w < 40 || h < 40) return false;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const c = canvas.getContext('2d');
    if (!c) return false;
    c.clearRect(0, 0, w, h);
    const side = Math.min(w * 0.96, h * 1.2);
    const cy = h * 0.56;
    plate(c, w / 2, cy + side * 0.16, side * 0.43, sharp);
    this.put(c, (w - side) / 2, cy - side / 2, side);
    return true;
  }

  /**
   * A still of a thing for the ring, as a picture's address, or '' while there is none: asked for again and again, a shot each time, it
   * is there once the whole model has gone up.
   */
  still(key: string): string {
    const had = this.stills.get(key);
    if (had !== undefined) return had;
    const k = this.shoot(key, 0.8);
    if (!k || k.shots < STILL_AFTER) return '';
    const sheet = document.createElement('canvas');
    sheet.width = STILL_W;
    sheet.height = STILL_H;
    const c = sheet.getContext('2d');
    if (!c) return '';
    const side = STILL_W * 1.1;
    this.put(c, (STILL_W - side) / 2, (STILL_H - side) / 2, side);
    const url = sheet.toDataURL();
    this.stills.set(key, url);
    return url;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** The round a thing stands on: a rim with its marks, a smaller one, and light let down into it. */
function plate(c: CanvasRenderingContext2D, x: number, y: number, r: number, sharp: number): void {
  c.save();
  c.translate(x, y);
  c.scale(1, 0.34);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, r);
  const accent = colourOf(COL.accent);
  light.addColorStop(0, accent);
  light.addColorStop(1, 'transparent');
  c.globalAlpha = 0.22;
  c.fillStyle = light;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = accent;
  c.lineWidth = 1.2 * sharp;
  c.globalAlpha = 0.75;
  c.stroke();
  c.globalAlpha = 0.4;
  c.beginPath();
  c.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const far = r * (i % 6 ? 1.03 : 1.06);
    c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
  }
  c.stroke();
  c.restore();
}

/** A model the projector can draw: as it is, but for what hangs on joints, whose points are put where they stand at rest. */
export function atRest(root: THREE.Object3D): THREE.Object3D {
  root.updateMatrixWorld(true);
  const jointed: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) jointed.push(o as THREE.SkinnedMesh);
  });
  if (!jointed.length) return root;
  const still = new THREE.Group();
  for (const o of jointed) {
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!shown(o) || mats[0]?.visible === false || mats[0]?.transparent) continue;
    const m = new THREE.Mesh(o.geometry, PLAIN);
    m.matrixAutoUpdate = false;
    m.matrix.copy(o.matrixWorld);
    still.add(m);
  }
  // What stands still on it (a saddle, a cockpit's frame) is carried across as it is.
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || !shown(o)) return;
    const copy = new THREE.Mesh(m.geometry, m.material);
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(m.matrixWorld);
    still.add(copy);
  });
  still.updateMatrixWorld(true);
  return still;
}
/** Only ever asked what it is: the projector draws in a material of its own. */
const PLAIN = new THREE.MeshStandardMaterial();

function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
