// "Show what things bump into": the solid shapes near the camera drawn as lines over the picture, each kind in a colour of
// its own with a small key that says in plain words what it is and who meets it. It is made to be read by somebody who has
// never seen the code: a ship's simple outline apart from its full hull, buildings and things, the ground, and what is drawn
// with nothing solid in it. Off it is nothing at all: no line, no question asked of the engine, one flag read a frame. On, it
// looks again a few times a second and as the camera moves, a few milliseconds at a time.
//
// What still things meet is drawn in the world's own place, cut to the reach; a hull is drawn whole, in its body's place, so
// it goes where the body goes. Aboard a ship the rooms are another world of shapes in the hull's own frame (`interior.ts`).

import * as THREE from 'three';
import type R from '@dimforge/rapier3d-compat';
import { Group, RAPIER, type Physics } from '../core/physics.ts';
import { COL, COLOURS, onPaletteChange, type PaletteName } from '../core/palette.ts';
import { isShadowOnly } from '../core/fxRegistry.ts';
import { markActor } from '../world/portalRender.ts';

export type BumpKind = 'outline' | 'hull' | 'still' | 'ground' | 'pass';

/** The key: each kind's colour in the interface's own palette, its name, and who meets it. */
export const BUMP_KEY: readonly { kind: BumpKind; colour: PaletteName; name: string; who: string }[] = [
  { kind: 'outline', colour: 'hot', name: 'Simple outline', who: 'What a ship or a speeder hits walls and other ships with. One left standing lets walls be until something moves it, so it may stand in a wall. You walk and shoot straight through it. A very big ship shows the closer one that smaller ships hit; walls and ships as big hit plainer parts, which are not shown.' },
  { kind: 'hull', colour: 'accent', name: 'Full hull', who: 'What people, shots, blades and the grapple meet on a ship or a speeder. Walls do not feel it.' },
  { kind: 'still', colour: 'good', name: 'Buildings and things', who: 'Solid for everybody: people, ships and shots.' },
  { kind: 'ground', colour: 'muted', name: 'Ground', who: 'Solid for people and shots. Ships and speeders are held up above it.' },
  { kind: 'pass', colour: 'bad', name: 'Drawn, but not solid', who: 'You can see it, and everybody goes straight through it.' },
];

export const BUMP_VIEW = {
  /** How far from the camera shapes are drawn, metres. */
  reach: 40,
  /** How often it looks again for shapes that came or went, seconds. */
  again: 0.4,
  /** The most it spends in one frame on shapes it has not drawn yet, milliseconds: a town fills in over a few frames. */
  spend: 4,
  /** An edge is drawn where two faces turn from one another by more than this, degrees, or where a face ends. */
  crease: 24,
  /** How much nearer the eye than their shape the lines are drawn, as a share of their distance: they do not flicker in the face they lie on. */
  lift: 0.004,
};

/** What "drawn, but not solid" asks: how far, how near a shape has to be to a point of the picture, how many of its points, and how small a thing is not asked about (a tuft of grass). */
const PASS = { reach: 40, near: 0.35, points: 12, share: 0.25, least: 0.7 };

/** The kind a shape is drawn as, or null for one nobody is told about (a person, a creature, a corpse, a shape that meets nothing now). */
export function bumpKind(c: R.Collider, physics: Physics): BumpKind | null {
  if (!c.isEnabled() || c.isSensor()) return null;
  const g = c.collisionGroups();
  const member = g >>> 16;
  if (!(g & 0xffff)) return null;
  // (The plain parts inside a very big hull's shell are met by walls and hulls as big alone, and would hide the shell's lines.)
  if (physics.isOutline(c.handle)) return member === Group.bulk || (g & 0xffff) === Group.bulk ? null : 'outline';
  // A person is a member of every group (`defaultGroups`), a hull's skin never of the player's.
  if ((member & (Group.skin | Group.player)) === Group.skin) return 'hull';
  const type = c.shapeType();
  const body = c.parent();
  if (body && !body.isFixed() && !physics.isWall(c.handle) && !(member & Group.prop)) {
    // The old way (`HULL_RULE.parts` off): one shape does both, and it is the hull's own triangles.
    return type === RAPIER.ShapeType.TriMesh ? 'hull' : null;
  }
  return type === RAPIER.ShapeType.HeightField ? 'ground' : 'still';
}

/**
 * A mesh's lines: every edge where its faces turn or one ends, two points a line. Three's own `EdgesGeometry` does nearly this;
 * this one also takes corners two millimetres apart for one corner, and a sheet with both its sides for one face, or most of a
 * building's flat walls would be drawn square by square.
 */
export function creaseLines(vertices: ArrayLike<number>, indices: ArrayLike<number>, crease = BUMP_VIEW.crease): Float32Array {
  const same = new Map<string, number>();
  const at = new Uint32Array(vertices.length / 3);
  const first: number[] = [];
  for (let i = 0; i < at.length; i++) {
    const key = `${Math.round(vertices[i * 3] * 500)},${Math.round(vertices[i * 3 + 1] * 500)},${Math.round(vertices[i * 3 + 2] * 500)}`;
    let n = same.get(key);
    if (n === undefined) same.set(key, (n = first.push(i) - 1));
    at[i] = n;
  }
  const count = first.length;
  const turn = Math.cos((crease * Math.PI) / 180);
  // Each edge's first face, until another face shares it: a sharp one is drawn, a flat one is not, and one left alone is an end.
  const open = new Map<number, number>();
  const normals = new Float32Array(indices.length);
  const out: number[] = [];
  const line = (a: number, b: number): void => {
    const i = first[a] * 3;
    const k = first[b] * 3;
    out.push(vertices[i], vertices[i + 1], vertices[i + 2], vertices[k], vertices[k + 1], vertices[k + 2]);
  };
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const c = [at[indices[t]], at[indices[t + 1]], at[indices[t + 2]]];
    if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue;
    const [a, b, d] = [first[c[0]] * 3, first[c[1]] * 3, first[c[2]] * 3];
    const ux = vertices[b] - vertices[a], uy = vertices[b + 1] - vertices[a + 1], uz = vertices[b + 2] - vertices[a + 2];
    const vx = vertices[d] - vertices[a], vy = vertices[d + 1] - vertices[a + 1], vz = vertices[d + 2] - vertices[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const long = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(long > 1e-9)) continue;
    normals[t] = nx / long;
    normals[t + 1] = ny / long;
    normals[t + 2] = nz / long;
    for (let e = 0; e < 3; e++) {
      const p = Math.min(c[e], c[(e + 1) % 3]);
      const q = Math.max(c[e], c[(e + 1) % 3]);
      const key = p * count + q;
      const other = open.get(key);
      if (other === undefined) {
        open.set(key, t);
        continue;
      }
      open.delete(key);
      const dot = normals[t] * normals[other] + normals[t + 1] * normals[other + 1] + normals[t + 2] * normals[other + 2];
      // Two faces back to back (a sheet with both its sides) are one face.
      if (Math.abs(dot) < turn) line(p, q);
    }
  }
  for (const key of open.keys()) line(Math.floor(key / count), key % count);
  return Float32Array.from(out);
}

/** A ring of `n` sides round the y axis at height `y`, as lines. */
function ring(out: number[], radius: number, y: number, n = 16): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    out.push(Math.cos(a) * radius, y, Math.sin(a) * radius, Math.cos(b) * radius, y, Math.sin(b) * radius);
  }
}

/** The twelve edges of a box from eight corners in the order x, then y, then z counts up. */
const BOX_EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

/** One shape's lines in its own frame, two points a line; none for a shape that is no wall (a segment, a half space). */
export function shapeLines(c: R.Collider): Float32Array {
  const T = RAPIER.ShapeType;
  const type = c.shapeType();
  // A wrap was handed over as points: its faces are the engine's to say.
  if (type === T.ConvexPolyhedron) c.clearShapeCache();
  const s = c.shape as unknown as { vertices: Float32Array; indices: Uint32Array | null; halfExtents: { x: number; y: number; z: number }; radius: number; halfHeight: number; nrows: number; ncols: number; heights: Float32Array; scale: { x: number; y: number; z: number } };
  if (type === T.TriMesh || type === T.ConvexPolyhedron) return s.indices ? creaseLines(s.vertices, s.indices, type === T.TriMesh ? BUMP_VIEW.crease : 1) : new Float32Array(0);
  const out: number[] = [];
  if (type === T.Cuboid) {
    const h = s.halfExtents;
    for (const i of BOX_EDGES) out.push(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z);
  } else if (type === T.Cylinder || type === T.Capsule || type === T.Cone) {
    ring(out, s.radius, -s.halfHeight);
    if (type !== T.Cone) ring(out, s.radius, s.halfHeight);
    for (let i = 0; i < 4; i++) {
      const x = Math.cos((i * Math.PI) / 2) * s.radius;
      const z = Math.sin((i * Math.PI) / 2) * s.radius;
      out.push(x, -s.halfHeight, z, type === T.Cone ? 0 : x, s.halfHeight, type === T.Cone ? 0 : z);
    }
    // A capsule's two round ends: two half circles over each.
    for (let i = 0; type === T.Capsule && i < 8; i++) {
      const [ax, ay, bx, by] = [i, i + 1].flatMap((n) => [Math.cos((n * Math.PI) / 8) * s.radius, Math.sin((n * Math.PI) / 8) * s.radius + s.halfHeight]);
      for (const end of [-1, 1]) out.push(ax, ay * end, 0, bx, by * end, 0, 0, ay * end, ax, 0, by * end, bx);
    }
  } else if (type === T.Ball) {
    ring(out, s.radius, 0);
    const flat = out.slice();
    for (let i = 0; i < flat.length; i += 3) out.push(flat[i], flat[i + 2], 0);
    for (let i = 0; i < flat.length; i += 3) out.push(0, flat[i], flat[i + 2]);
  } else if (type === T.HeightField) {
    // Column by column along x, each from the low z up (`Physics.createHeightfield`).
    const rows = s.nrows + 1;
    const cols = s.ncols + 1;
    const point = (x: number, z: number): void => {
      out.push((x / s.ncols - 0.5) * s.scale.x, s.heights[x * rows + z] * s.scale.y, (z / s.nrows - 0.5) * s.scale.z);
    };
    for (let x = 0; x < cols; x++) {
      for (let z = 0; z < rows; z++) {
        if (x + 1 < cols) {
          point(x, z);
          point(x + 1, z);
        }
        if (z + 1 < rows) {
          point(x, z);
          point(x, z + 1);
        }
      }
    }
  }
  return Float32Array.from(out);
}

/** Where shapes are looked for: the world's own, and aboard a ship its rooms', which stand in the hull's frame. */
export interface BumpPlace {
  physics: Physics;
  frame: THREE.Object3D | null;
}

export interface BumpDeps {
  scene: THREE.Scene;
  /** The worlds of shapes there are now, the great one first. */
  places(): readonly BumpPlace[];
  /** The lines' programs built off the frame before any is shown. */
  prepare(objects: THREE.Object3D[]): Promise<void>;
  /** Where the key hangs on the screen. */
  screen: HTMLElement | null;
}

/** Lines that are drawn: one of a kind for all that stands still in a place, one for each hull and kind. */
interface Drawn {
  lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  kind: BumpKind;
  body: R.RigidBody | null;
  /** The world of shapes it was found in, which may be let go of before the next look (a ship's rooms). */
  physics: Physics;
  frame: THREE.Object3D | null;
  /** What it was made of, so a look that finds the same makes nothing again. */
  of: string;
  seen: number;
}

/** One shape found near the camera, with its lines in its own frame once they are made. */
interface Found {
  lines: Float32Array | null;
  seen: number;
}

const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const eyeIn = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const m4 = new THREE.Matrix4();
const lift = new THREE.Matrix4();
const box = new THREE.Box3();

/** Some lines moved by `m`, the ones within `reach` of `eye` added to `out`. */
function near(out: number[], from: Float32Array, m: THREE.Matrix4, eye: THREE.Vector3 | null, reach: number): void {
  const e = m.elements;
  for (let i = 0; i < from.length; i += 6) {
    const ax = e[0] * from[i] + e[4] * from[i + 1] + e[8] * from[i + 2] + e[12];
    const ay = e[1] * from[i] + e[5] * from[i + 1] + e[9] * from[i + 2] + e[13];
    const az = e[2] * from[i] + e[6] * from[i + 1] + e[10] * from[i + 2] + e[14];
    const bx = e[0] * from[i + 3] + e[4] * from[i + 4] + e[8] * from[i + 5] + e[12];
    const by = e[1] * from[i + 3] + e[5] * from[i + 4] + e[9] * from[i + 5] + e[13];
    const bz = e[2] * from[i + 3] + e[6] * from[i + 4] + e[10] * from[i + 5] + e[14];
    if (eye) {
      // How near the line comes to the eye, not either end of it: a wall's long edge goes by with both its ends far off.
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const t = Math.min(1, Math.max(0, ((eye.x - ax) * dx + (eye.y - ay) * dy + (eye.z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
      const ox = ax + dx * t - eye.x, oy = ay + dy * t - eye.y, oz = az + dz * t - eye.z;
      if (ox * ox + oy * oy + oz * oz > reach * reach) continue;
    }
    out.push(ax, ay, az, bx, by, bz);
  }
}

export class BumpView {
  private on = false;
  private ready = false;
  private readonly deps: BumpDeps;
  private readonly materials = new Map<BumpKind, THREE.LineBasicMaterial>();
  private readonly found = new Map<R.Collider, Found>();
  private readonly drawn = new Map<string, Drawn>();
  /** What was asked about each drawn thing: whether it is solid, at the place it stood. */
  private readonly asked = new WeakMap<THREE.Object3D, Map<number, { at: number; pass: boolean }>>();
  private readonly lookedFrom = new THREE.Vector3(Infinity, 0, 0);
  private wait = 0;
  private looks = 0;
  /** Shapes or drawn things still to be worked out: the next frame goes on with them. */
  private more = false;
  private key: HTMLElement | null = null;
  /** How many of each kind are drawn now, for the key's page and the console. */
  readonly counts: Record<BumpKind, number> = { outline: 0, hull: 0, still: 0, ground: 0, pass: 0 };

  constructor(deps: BumpDeps) {
    this.deps = deps;
  }

  get shown(): boolean {
    return this.on;
  }

  /** Turn it on or off. The first time on makes the lines' materials and has their programs built off the frame. */
  show(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (!on) {
      this.clear();
      this.key?.remove();
      this.key = null;
      return;
    }
    if (this.deps.screen) {
      this.key = document.createElement('div');
      this.key.className = 'bump-key';
      drawBumpKey(this.key);
      this.deps.screen.append(this.key);
    }
    this.lookedFrom.set(Infinity, 0, 0);
    if (this.materials.size) return;
    const trial: THREE.Object3D[] = [];
    for (const k of BUMP_KEY) {
      const through = k.kind === 'outline';
      const material = new THREE.LineBasicMaterial({ color: COLOURS[COL[k.colour]], transparent: true, opacity: k.kind === 'ground' ? 0.45 : through ? 1 : 0.8, depthWrite: false, depthTest: !through, fog: false });
      material.name = `bumps ${k.kind}`;
      this.materials.set(k.kind, material);
      trial.push(this.linesOf(k.kind, new Float32Array(6)));
    }
    onPaletteChange(() => {
      for (const k of BUMP_KEY) this.materials.get(k.kind)?.color.set(COLOURS[COL[k.colour]]);
    });
    const done = (): void => {
      for (const o of trial) (o as THREE.LineSegments).geometry.dispose();
      this.ready = true;
    };
    void this.deps.prepare(trial).then(done, (err) => {
      console.warn('bumps: the lines could not be prepared', err);
      done();
    });
  }

  /** Every line taken down, and everything known about the shapes forgotten. */
  private clear(): void {
    for (const d of this.drawn.values()) this.drop(d);
    this.drawn.clear();
    this.found.clear();
    for (const k of BUMP_KEY) this.counts[k.kind] = 0;
    this.more = false;
  }

  private drop(d: Drawn): void {
    this.deps.scene.remove(d.lines);
    d.lines.geometry.dispose();
  }

  private linesOf(kind: BumpKind, points: Float32Array): Drawn['lines'] {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    const lines = new THREE.LineSegments(geometry, this.materials.get(kind)!);
    lines.name = `bumps ${kind}`;
    lines.matrixAutoUpdate = false;
    lines.frustumCulled = false;
    // The outline over everything, last: it lies mostly inside the plating.
    lines.renderOrder = kind === 'outline' ? 13 : 12;
    lines.raycast = () => {};
    markActor(lines);
    return lines;
  }

  /**
   * Once a frame, before the engine's step, while the bodies stand where the frame draws them. Off, nothing is asked and
   * nothing is made.
   */
  update(dt: number, eye: THREE.Vector3): void {
    if (!this.on || !this.ready) return;
    this.wait -= dt;
    if (this.more || this.wait <= 0 || this.lookedFrom.distanceToSquared(eye) > (BUMP_VIEW.reach / 8) ** 2) {
      this.wait = BUMP_VIEW.again;
      this.lookedFrom.copy(eye);
      this.look(eye);
    }
    // Nearer the eye by a hair along the way it is seen, so the picture is the same and a line wins over the face it lies on.
    const k = 1 - BUMP_VIEW.lift;
    lift.makeScale(k, k, k).setPosition(eye.x * (1 - k), eye.y * (1 - k), eye.z * (1 - k));
    const places = this.deps.places();
    for (const [key, d] of this.drawn) {
      // A body put away since the last look, by itself or with the whole of its rooms, takes its lines with it: asked where it
      // stands, the engine panics, and with it goes every world of shapes there is.
      if (d.body && !(places.some((at) => at.physics === d.physics) && d.body.isValid())) {
        this.drop(d);
        this.drawn.delete(key);
        continue;
      }
      d.frame?.updateWorldMatrix(true, false);
      if (d.body) {
        const at = d.body.translation();
        const turn = d.body.rotation();
        m4.compose(p.set(at.x, at.y, at.z), q.set(turn.x, turn.y, turn.z, turn.w), one);
        if (d.frame) m4.premultiply(d.frame.matrixWorld);
      } else if (d.frame) m4.copy(d.frame.matrixWorld);
      else m4.identity();
      d.lines.matrix.multiplyMatrices(lift, m4);
      d.lines.matrixWorld.copy(d.lines.matrix);
    }
  }

  private look(eye: THREE.Vector3): void {
    this.looks++;
    this.more = false;
    const until = performance.now() + BUMP_VIEW.spend;
    for (const k of BUMP_KEY) this.counts[k.kind] = 0;
    const reach = BUMP_VIEW.reach;
    const places = this.deps.places();
    for (let i = 0; i < places.length; i++) {
      const { physics, frame } = places[i];
      eyeIn.copy(eye);
      if (frame) eyeIn.applyMatrix4(m4.copy(frame.matrixWorld).invert());
      const here: R.Collider[] = [];
      physics.world.collidersWithAabbIntersectingAabb(eyeIn, { x: reach, y: reach, z: reach }, (c) => {
        here.push(c);
        return true;
      });
      const still = new Map<BumpKind, R.Collider[]>();
      const hulls = new Map<string, { kind: BumpKind; body: R.RigidBody; of: string; parts: R.Collider[] }>();
      for (const c of here) {
        const kind = bumpKind(c, physics);
        if (!kind) continue;
        let f = this.found.get(c);
        if (!f) this.found.set(c, (f = { lines: null, seen: 0 }));
        f.seen = this.looks;
        if (!f.lines) {
          if (performance.now() > until) {
            this.more = true;
            continue;
          }
          f.lines = shapeLines(c);
        }
        if (f.lines.length) this.counts[kind]++;
        const body = c.parent();
        if (body && !body.isFixed()) {
          const key = `${i} ${kind} ${body.handle}`;
          let h = hulls.get(key);
          if (!h) hulls.set(key, (h = { kind, body, of: '', parts: [] }));
          const w = c.translationWrtParent();
          const r = c.rotationWrtParent();
          // A wing's shapes move on the body as it opens.
          h.of += `${c.handle}${w ? `${w.x.toFixed(2)}${w.y.toFixed(2)}${w.z.toFixed(2)}` : ''}${r ? `${r.x.toFixed(2)}${r.y.toFixed(2)}${r.z.toFixed(2)}` : ''}`;
          h.parts.push(c);
          continue;
        }
        let s = still.get(kind);
        if (!s) still.set(kind, (s = []));
        s.push(c);
      }
      const from = `${eyeIn.x} ${eyeIn.y} ${eyeIn.z} ${reach}`;
      for (const [kind, list] of still) {
        // Nothing came, went or moved, and the eye is where it was: the lines stand as they are.
        const key = `${i} ${kind}`;
        let of = from;
        for (const c of list) of += ` ${c.handle}`;
        const was = this.drawn.get(key);
        if (was?.of === of) {
          was.seen = this.looks;
          continue;
        }
        const points: number[] = [];
        for (const c of list) {
          const at = c.translation();
          const turn = c.rotation();
          near(points, this.found.get(c)!.lines!, m4.compose(p.set(at.x, at.y, at.z), q.set(turn.x, turn.y, turn.z, turn.w), one), eyeIn, reach);
        }
        this.put(key, kind, points, null, physics, frame, of);
      }
      for (const [key, h] of hulls) {
        const was = this.drawn.get(key);
        if (was?.of === h.of) {
          was.seen = this.looks;
          continue;
        }
        const points: number[] = [];
        for (const c of h.parts) {
          const w = c.translationWrtParent();
          const r = c.rotationWrtParent();
          near(points, this.found.get(c)!.lines!, w && r ? m4.compose(p.set(w.x, w.y, w.z), q.set(r.x, r.y, r.z, r.w), one) : m4.identity(), null, 0);
        }
        this.put(key, h.kind, points, h.body, physics, frame, h.of);
      }
      if (!frame) this.put(`${i} pass`, 'pass', this.passing(eye, physics), null, physics, null, '');
    }
    for (const [key, d] of this.drawn) {
      if (d.seen === this.looks || this.more) continue;
      this.drop(d);
      this.drawn.delete(key);
    }
    for (const [c, f] of this.found) if (f.seen !== this.looks) this.found.delete(c);
  }

  /** Lines put up under a name, in place of what stood under it. */
  private put(key: string, kind: BumpKind, points: number[], body: R.RigidBody | null, physics: Physics, frame: THREE.Object3D | null, of: string): void {
    const was = this.drawn.get(key);
    if (was) this.drop(was);
    this.drawn.delete(key);
    if (!points.length) return;
    const lines = this.linesOf(kind, Float32Array.from(points));
    this.deps.scene.add(lines);
    this.drawn.set(key, { lines, kind, body, physics, frame, of, seen: this.looks });
  }

  /**
   * The boxes round what is drawn near the eye and has nothing solid in it: a tree's leaves, a fall of water, a sign nobody
   * bumps into. What the world stands is drawn in copies (`InstancedMesh`), so those are what is asked: a dozen points of each
   * copy, and whether anything solid is by them. Asked once for each copy where it stands, a few of them a frame.
   */
  private passing(eye: THREE.Vector3, physics: Physics): number[] {
    const out: number[] = [];
    const reach = Math.min(BUMP_VIEW.reach, PASS.reach);
    const solidTo = (c: R.Collider): boolean => {
      const k = bumpKind(c, physics);
      return k === 'still' || k === 'ground';
    };
    let asks = 0;
    const until = performance.now() + BUMP_VIEW.spend;
    const corner = new THREE.Vector3();
    this.deps.scene.traverseVisible((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh || isShadowOnly(mesh.layers.mask) || mesh.name === 'plants' || (mesh.material as THREE.Material).visible === false) return;
      const g = mesh.geometry;
      const pos = g.getAttribute('position');
      if (!pos || !(pos as THREE.BufferAttribute).array) return;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingSphere) g.computeBoundingSphere();
      const round = g.boundingSphere!.radius + g.boundingSphere!.center.length();
      let known = this.asked.get(mesh);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4).premultiply(mesh.matrixWorld);
        const e = m4.elements;
        const scale = m4.getMaxScaleOnAxis();
        if (!(scale > 1e-3)) continue;
        const far = reach + round * scale;
        if ((e[12] - eye.x) ** 2 + (e[13] - eye.y) ** 2 + (e[14] - eye.z) ** 2 > far * far) continue;
        box.copy(g.boundingBox!).applyMatrix4(m4);
        if (box.distanceToPoint(eye) > reach || box.max.y - box.min.y < PASS.least) continue;
        const at = e[12] + e[13] * 7.3 + e[14] * 131.7;
        let a = known?.get(i);
        if (!a || a.at !== at) {
          if (asks++ && performance.now() > until) {
            this.more = true;
            continue;
          }
          let solid = 0;
          let asked = 0;
          for (let n = 0; n < PASS.points; n++) {
            p.fromBufferAttribute(pos, Math.floor(((n + 0.5) / PASS.points) * pos.count)).applyMatrix4(m4);
            const hit = physics.world.projectPoint(p, false, undefined, undefined, undefined, undefined, solidTo);
            asked++;
            if (hit && (hit.isInside || p.distanceToSquared(hit.point as THREE.Vector3) < PASS.near ** 2)) solid++;
          }
          a = { at, pass: solid < asked * PASS.share };
          if (!known) this.asked.set(mesh, (known = new Map()));
          known.set(i, a);
        }
        if (!a.pass) continue;
        this.counts.pass++;
        const b = g.boundingBox!;
        for (const k of BOX_EDGES) {
          corner.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(m4);
          out.push(corner.x, corner.y, corner.z);
        }
      }
    });
    return out;
  }

  /** How far it draws, metres. */
  setReach(m: number): void {
    BUMP_VIEW.reach = Math.min(200, Math.max(5, m));
    this.lookedFrom.set(Infinity, 0, 0);
    if (this.key) drawBumpKey(this.key);
  }

  /** What is drawn now, in words and numbers, for the console. */
  report(): Record<string, unknown> {
    return { shown: this.on, reach: BUMP_VIEW.reach, near: { ...this.counts }, key: BUMP_KEY.map((k) => `${k.name}: ${k.who}`) };
  }
}

/** The key itself, for the screen and for the window's page: a line of each colour, what it is, and who meets it. */
export function drawBumpKey(into: HTMLElement): void {
  into.replaceChildren();
  const add = (parent: HTMLElement, tag: string, cls: string, text = ''): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    parent.append(e);
    return e;
  };
  add(into, 'div', 'bump-title', 'What things bump into');
  for (const k of BUMP_KEY) {
    const row = add(into, 'div', 'bump-row');
    add(row, 'i', 'bump-line').style.borderColor = `var(--${k.colour})`;
    const words = add(row, 'div', 'bump-words');
    add(words, 'b', '', k.name);
    add(words, 'span', '', k.who);
  }
  const red = BUMP_VIEW.reach > PASS.reach ? ` (${BUMP_KEY.find((k) => k.kind === 'pass')!.name.toLowerCase()}: ${PASS.reach} m)` : '';
  add(into, 'div', 'bump-foot', `Within ${BUMP_VIEW.reach} m of the camera${red}. People and creatures are left out.`);
}

/** The view's page in the debug window: the switch, how far, and the key. */
export const bumpPage = (view: () => BumpView): { label: string; draw(into: HTMLElement, say: (text: string, tone: '' | 'ok' | 'bad' | 'warn') => void, redraw: () => void): void } => ({
  label: 'Switch and key',
  draw(into, say, redraw) {
    into.replaceChildren();
    const row = document.createElement('div');
    row.className = 'bump-bar';
    const button = (label: string, on: boolean, act: () => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dbg-choice${on ? ' on' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        act();
        redraw();
      });
      row.append(b);
    };
    const v = view();
    button(v.shown ? 'Shown (press to hide)' : 'Hidden (press to show)', v.shown, () => {
      v.show(!v.shown);
      say(v.shown ? 'the lines are on; shut this window and walk about, the key stays on the screen' : 'the lines are off', 'ok');
    });
    for (const m of [20, 40, 80]) button(`${m} m`, BUMP_VIEW.reach === m, () => v.setReach(m));
    const key = document.createElement('div');
    key.className = 'bump-page';
    drawBumpKey(key);
    into.append(row, key);
  },
});
