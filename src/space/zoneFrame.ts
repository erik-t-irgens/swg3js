// A space zone in true orbit, moved once a frame: what `zoneOrbit.ts`' `orbitStep` works out for the moment, laid on everything the
// zone's sky is drawn from. The world makes one of these behind the loading screen of a zone that hangs so (`World.loadSpaceBodies`)
// and none anywhere else; a zone as SWG has it, and one with its system hung round it as it stood when one arrived, stand still and
// never come here.
//
// **What moves, and by what:**
//   - the bodies: each a sphere hung at the sky's reach along its way, built as wide as it is ever seen and scaled to what it is
//     now, which its look's card reads its place and its size from (`lookBody.ts`), with its pose, its star and the other bodies'
//     shadows on it (`look`); one with no look to be drawn in is that sphere, lit by its own star (`plainBody.ts`);
//   - its depth: a cap of a sphere centred on the camera, as every zone's body has (`suns.ts`), but one cap shared by all of them and
//     stretched to each one's width (`standCap`), since a body here grows and shrinks;
//   - the order: the farthest drawn first, worked again each frame, since a moon passes before its world and then behind it;
//   - the light on the ships, and how much of it the shadow takes (`zoneLight.ts`);
//   - the discs the eye in space meters by (`spaceStars.ts`), how much of each sun they leave uncovered (`seen`: the flare's), and
//     the stars' frame (`stars`).
//
// The zone's own motion alone is read here, never the ground's (`SKY_MOTION.now`), which is empty over a zone.
//
// Three's own objects and no graph: the node tests step the real thing. A frame allocates nothing: kept arrays and fields, and no
// number handed to or back from a call that is not built in.
import * as THREE from 'three';
import type { LookBodyPlan, LookMotion } from '../sky/bodies/lookBody.ts';
import { SPACE_DISCS } from '../sky/night/spaceStars.ts';
import { NIGHT_STATE, tiltOf } from '../sky/night/nightTune.ts';
import { celestialFrameInto, tiltFrameInto } from '../sky/night/skyTurn.ts';
import { orbitStep, type ZoneOrbit } from '../sky/system/zoneOrbit.ts';
import type { OrbitSky, SkyLighting } from '../world/sky.ts';
import { SPACE_BODY_ORDER } from './suns.ts';
import { ZoneLight } from './zoneLight.ts';

const HALF = Math.PI / 360;

/**
 * The shared cap: how many sides it has round its edge, and how far from its middle its edge stands on the sphere it is cut from,
 * radians. Stretched to a body's own width it keeps its edge exactly at that width and at its distance from the camera; between, it
 * leaves that sphere by a few hundredths of the distance under the widest body, and no depth in a zone is that near it.
 */
const CAP = { sides: 64, rings: 16, angle: 0.7 };
const CAP_SIN = Math.sin(CAP.angle);
const CAP_FLAT = 1 - Math.cos(CAP.angle);
/** An edge of flat sides lies inside its circle by this much at the middle of a side: the cap is that much wider, so it covers the disc. */
const CAP_OVER = 1 / Math.cos(Math.PI / CAP.sides);

/** The cap every moving body's depth is written by, about +Y (`ZoneFrame.stepBodies` stretches and turns it). */
export function standCap(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, CAP.sides, CAP.rings, 0, Math.PI * 2, 0, CAP.angle);
}

/** A plain sphere's light, where a body has no look to be drawn in (`plainBody.ts`): its two vectors, written in place. */
export interface PlainLight {
  /** The way toward its star. */
  readonly sun: THREE.Vector3;
  /** The star's light on it, over pi. */
  readonly light: THREE.Vector3;
}

/** What the zone's gas ends at (`spaceVolumes.ts`' planets): its distance moves with the body. */
export interface HungRecord {
  distance: number;
}

/** One body as the world hung it. */
export interface HungBody {
  readonly mesh: THREE.Mesh;
  /** The way the zone tells everyone it hangs (`World.spaceBodyDirs`), written in place. */
  readonly dir: THREE.Vector3;
  /** Its place among the zone's discs, in the order they were hung. */
  readonly disc: number;
  /** Its depth's cap, a mesh of `standCap`'s, where it moves. */
  readonly stand: THREE.Mesh | null;
  readonly plain: PlainLight | null;
  readonly brightness: number;
  readonly hung: HungRecord | null;
}

/** A body and what is worked out for it once. */
interface Mover extends HungBody {
  readonly row: number;
  /** One over the sine of its half width as it was built. */
  readonly built: number;
}

type Shades = { n: number; sunRad: number; ring: number; strength: number; readonly c: Float64Array };

export class ZoneFrame {
  readonly orbit: ZoneOrbit;
  readonly light = new ZoneLight();
  /** What the zone's sky turns by (`SwgSky.orbitSuns`): its suns, how much of each is uncovered and comes through, and the galaxy's frame. */
  readonly sky: OrbitSky;
  /** What the bodies' looks are drawn by (`LookBodies.frame`), a row an item. */
  readonly look: LookMotion & { T: number };
  private readonly reach: number;
  private readonly standAt: number;
  private readonly strength: number;
  private readonly movers: Mover[] = [];
  /** The spheres of SWG's own that the owner brought back, which stand still, lit by the zone's sun. */
  private readonly still: PlainLight[] = [];
  /** The moving bodies farthest first, by their place in `movers`. */
  private readonly order: Int32Array;
  private moving = 0;
  /** The bodies that shade each row, as the zone's own motion writes them, and the same turned into the zone's sky. */
  private readonly casts: (Readonly<Shades> | null)[] = [];
  private readonly shades: (Shades | null)[] = [];
  /** How much of each row's face those bodies leave in the sun. */
  private readonly faces: Float64Array;
  /** What the sun's light on every body but a station is multiplied by (`ZoneOrbit.bright`), as the looks read it. */
  private readonly bright = new Float64Array([0.5]);
  private readonly tilt = new Float64Array(9);
  private tiltSeen = -1;

  /**
   * `reach`: how far out the sky's bodies hang; `standAt`: how far out their depth is written (`spaceBodyStandIn`); `strength`: the
   * main light's (`World`'s `SWG_MAIN_LIGHT`), which a plain sphere's light is worked from.
   */
  constructor(orbit: ZoneOrbit, reach: number, standAt: number, strength: number) {
    this.orbit = orbit;
    this.reach = reach;
    this.standAt = standAt;
    this.strength = strength;
    this.order = new Int32Array(orbit.n);
    this.sky = { suns: orbit.suns, sun: orbit.sun, seen: new Float64Array([0.5, 0.5]), through: new Float64Array(6).fill(1), stars: new Float64Array(9).fill(0.5), sunRadius: new Float64Array([0.01, 0.01]) };
    this.faces = new Float64Array(orbit.n).fill(1);
    const casters = orbit.motion.shade;
    for (let i = 0; i < orbit.n; i++) {
      const j = orbit.item[i];
      // (the world it hangs over takes its moons' shadows and its giant's as its moons take one another's)
      const from = casters === null ? null : j >= 0 ? casters.items[j] ?? null : j === -1 ? casters.world : null;
      this.casts.push(from);
      this.shades.push(from ? { n: 0, sunRad: 0.5, ring: 0.5, strength: 0.5, c: new Float64Array(from.c.length) } : null);
    }
    this.look = {
      dir: orbit.dir,
      light: orbit.light,
      spinTurn: orbit.spinTurn,
      items: orbit.rows.map((r, i) => ({ drawn: true, sizeDeg: r.size, spinDeg: orbit.item[i] >= 0 ? 360 : 0 })),
      T: 0.5,
      pose: orbit.pose,
      shade: casters ? { items: this.shades } : null,
      faces: this.faces,
      // (a station beside the ships goes as dark as they do)
      held: this.light.left,
      bright: this.bright,
    };
    this.light.step(orbit);
  }

  /** Whether row `i` is one of the system's (the world it hangs over among them), and not one of the owner's own, which stand still. */
  moves(i: number): boolean {
    return this.orbit.item[i] >= -1;
  }

  /** Row `i` as the world hung it. */
  hang(i: number, body: HungBody): void {
    this.movers.push({ ...body, row: i, built: 1 / Math.sin(this.orbit.largest[i] * HALF) });
    if (this.moves(i)) this.order[this.moving++] = this.movers.length - 1;
  }

  /** A sphere of SWG's own that the owner brought back: it stands still, lit by the zone's sun. */
  hangStill(plain: PlainLight): void {
    this.still.push(plain);
  }

  /**
   * The bodies that stand still ranked after every one that moves, the farthest of them first: they are the owner's own and SWG's he
   * brought back, which stand before the system's sky. `hung` every body of the zone, moving or not.
   */
  rank(hung: readonly { mesh: THREE.Mesh; distance: number }[]): void {
    const moves = new Set<THREE.Mesh>();
    for (const m of this.movers) if (this.moves(m.row)) moves.add(m.mesh);
    const rest = hung.filter((h) => !moves.has(h.mesh)).map((h, i) => ({ h, i }));
    rest.sort((a, b) => b.h.distance - a.h.distance || a.i - b.i);
    const O = SPACE_BODY_ORDER;
    rest.forEach((r, k) => {
      r.h.mesh.renderOrder = O.first + O.step * Math.min(this.moving + k, O.most);
    });
  }

  /** The rows' looks as this zone draws them: a body of the system by its row in `look`, framed as at the widest it is seen. */
  plans(plans: readonly LookBodyPlan[]): LookBodyPlan[] {
    return plans.map((p) => {
      const m = this.movers.find((x) => x.mesh === p.mesh);
      return m && this.moves(m.row) ? { ...p, item: m.row, halfRad: this.orbit.largest[m.row] * HALF } : p;
    });
  }

  /** Once a frame, before the day reads its sun: the record stepped to the day's moment, and everything laid from it. */
  step(day: { readonly count: number }): void {
    orbitStep(this.orbit, day);
    this.place();
  }

  /** Everything laid from the record as it stands. */
  place(): void {
    this.stepShades();
    this.stepFaces();
    this.light.step(this.orbit);
    this.stepBodies();
    this.stepOrder();
    this.stepSeen();
    const share = this.orbit.share;
    const through = this.sky.through;
    for (let k = 0; k < share.length && k < through.length; k++) through[k] = share[k];
    this.stepStars();
    this.look.T = this.orbit.motion.T;
    this.bright[0] = this.orbit.bright;
  }

  /** The frame's lights as the sky has just written them: the plain spheres take the sun as the looks do, no shadow on it, and then the ships' share is all that is left. */
  lit(L: SkyLighting): void {
    const k = (this.strength * L.mainScale * this.orbit.bright) / Math.PI;
    const r = L.main.r * k;
    const g = L.main.g * k;
    const b = L.main.b * k;
    for (let n = 0; n < this.movers.length; n++) {
      const m = this.movers[n];
      const p = m.plain;
      if (p === null) continue;
      p.light.x = r * m.brightness;
      p.light.y = g * m.brightness;
      p.light.z = b * m.brightness;
    }
    for (let n = 0; n < this.still.length; n++) {
      const l = this.still[n].light;
      l.x = r;
      l.y = g;
      l.z = b;
    }
    this.light.dim(L);
  }

  private stepBodies(): void {
    const o = this.orbit;
    const dir = o.dir;
    const R = this.reach;
    const S = this.standAt;
    const D = SPACE_DISCS;
    for (let n = 0; n < this.movers.length; n++) {
      const m = this.movers[n];
      const i = m.row;
      const i3 = 3 * i;
      const x = dir[i3];
      const y = dir[i3 + 1];
      const z = dir[i3 + 2];
      const p = m.plain;
      if (p !== null) {
        p.sun.x = o.light[i3];
        p.sun.y = o.light[i3 + 1];
        p.sun.z = o.light[i3 + 2];
      }
      if (o.item[i] < -1) continue;
      const half = o.size[i] * HALF;
      const at = m.mesh.position;
      at.x = x * R;
      at.y = y * R;
      at.z = z * R;
      const s = Math.sin(half) * m.built;
      const sc = m.mesh.scale;
      sc.x = s;
      sc.y = s;
      sc.z = s;
      m.dir.x = x;
      m.dir.y = y;
      m.dir.z = z;
      if (m.hung !== null) m.hung.distance = o.dist[i];
      const d = m.disc;
      if (d >= 0 && d < D.radius.length) {
        D.dir[3 * d] = x;
        D.dir[3 * d + 1] = y;
        D.dir[3 * d + 2] = z;
        D.radius[d] = half;
        D.solid[d] = 2 * Math.PI * (1 - Math.cos(half));
      }
      const c = m.stand;
      if (c === null) continue;
      // the cap: across the way by the edge's own width, along it so its middle and its edge both stand `S` from the camera
      const a = half * CAP_OVER;
      const wide = (S * Math.sin(a)) / CAP_SIN;
      const deep = (S * (1 - Math.cos(a))) / CAP_FLAT;
      const cs = c.scale;
      cs.x = wide;
      cs.y = deep;
      cs.z = wide;
      const cp = c.position;
      cp.x = x * (S - deep);
      cp.y = y * (S - deep);
      cp.z = z * (S - deep);
      // turned from +Y onto the way by the shortest turn; half a turn about +X for a body straight below
      const q = c.quaternion as unknown as { _x: number; _y: number; _z: number; _w: number };
      const w = 1 + y;
      const l = Math.sqrt(z * z + x * x + w * w);
      if (l > 1e-9) {
        q._x = z / l;
        q._z = -x / l;
        q._w = w / l;
      } else {
        q._x = 1;
        q._z = 0;
        q._w = 0;
      }
    }
    for (let n = 0; n < this.still.length; n++) {
      const v = this.still[n].sun;
      v.x = o.sun[0];
      v.y = o.sun[1];
      v.z = o.sun[2];
    }
  }

  /** The moving bodies farthest first: an insertion sort from the last frame's order, so a frame in which nothing passes anything moves nothing. */
  private stepOrder(): void {
    const at = this.order;
    const dist = this.orbit.dist;
    const M = this.movers;
    const n = this.moving;
    for (let a = 1; a < n; a++) {
      const m = at[a];
      const d = dist[M[m].row];
      let b = a - 1;
      while (b >= 0 && dist[M[at[b]].row] < d) {
        at[b + 1] = at[b];
        b--;
      }
      at[b + 1] = m;
    }
    const O = SPACE_BODY_ORDER;
    for (let k = 0; k < n; k++) {
      const o = O.first + O.step * (k < O.most ? k : O.most);
      const mesh = M[at[k]].mesh;
      if (mesh.renderOrder !== o) mesh.renderOrder = o;
    }
  }

  /** The other bodies' shadows on each: the ground sky's own casters, their middles turned into the zone's sky. */
  private stepShades(): void {
    const Q = this.orbit.turn;
    for (let i = 0; i < this.shades.length; i++) {
      const to = this.shades[i];
      const from = this.casts[i];
      if (to === null || from === null) continue;
      to.n = from.n;
      to.sunRad = from.sunRad;
      to.ring = from.ring;
      to.strength = from.strength;
      const a = from.c;
      const b = to.c;
      const n = from.n * 12;
      for (let k = 0; k < n; k += 12) {
        const x = a[k];
        const y = a[k + 1];
        const z = a[k + 2];
        b[k] = Q[0] * x + Q[1] * y + Q[2] * z;
        b[k + 1] = Q[3] * x + Q[4] * y + Q[5] * z;
        b[k + 2] = Q[6] * x + Q[7] * y + Q[8] * z;
        for (let v = 3; v < 12; v++) b[k + v] = a[k + v];
      }
    }
  }

  /**
   * How much of each body's face its casters leave in the sun, for its line of air, and the world's own for its shine: each a disc laid
   * over the body's, its middle where the line from it down the sunlight passes the body's own, from whole where the two first touch to
   * nothing where a giant has it all.
   */
  private stepFaces(): void {
    const l = this.orbit.light;
    for (let i = 0; i < this.shades.length; i++) {
      const w = this.shades[i];
      if (w === null) continue;
      let left = 1;
      const at = 3 * i;
      const c = w.c;
      const n = w.n * 12;
      for (let k = 0; k < n; k += 12) {
        const along = c[k] * l[at] + c[k + 1] * l[at + 1] + c[k + 2] * l[at + 2];
        if (along <= 0) continue;
        const x = c[k] - along * l[at];
        const y = c[k + 1] - along * l[at + 1];
        const z = c[k + 2] - along * l[at + 2];
        const apart = Math.sqrt(x * x + y * y + z * z);
        const R = c[k + 3];
        const hi = R + 1;
        if (apart >= hi) continue;
        const lo = R > 1 ? R - 1 : 1 - R;
        const t = apart > lo ? (apart - lo) / (hi - lo) : 0;
        const most = R < 1 ? R * R : 1;
        left *= 1 - most * w.strength * (1 - t * t * (3 - 2 * t));
      }
      this.faces[i] = left;
    }
    // (the world is the first row)
    this.light.face[0] = this.faces[0];
  }

  /**
   * How much of each sun's picture is uncovered, by the zone's discs as they hang now: from whole where a body's edge first touches
   * it to nothing where the body has it all, or what is left round a body narrower than it.
   */
  private stepSeen(): void {
    const s = this.sky;
    const D = SPACE_DISCS;
    const n = D.count;
    for (let k = 0; k < s.suns; k++) {
      const sx = s.sun[3 * k];
      const sy = s.sun[3 * k + 1];
      const sz = s.sun[3 * k + 2];
      const r = s.sunRadius[k];
      let left = 1;
      for (let i = 0; i < n; i++) {
        const R = D.radius[i];
        const cos = sx * D.dir[3 * i] + sy * D.dir[3 * i + 1] + sz * D.dir[3 * i + 2];
        const apart = Math.acos(cos < -1 ? -1 : cos > 1 ? 1 : cos);
        const hi = R + r;
        if (apart >= hi) continue;
        const lo = R > r ? R - r : r - R;
        const t = apart > lo ? (apart - lo) / (hi - lo) : 0;
        const most = R < r ? (R * R) / (r * r) : 1;
        left *= 1 - most * (1 - t * t * (3 - 2 * t));
      }
      s.seen[k] = left;
    }
  }

  /** The stars' frame: the ground's own, its world's tilt against the galaxy (`tiltOf`) carried by the world's turn, as the ground's night has it. */
  private stepStars(): void {
    if (this.tiltSeen !== NIGHT_STATE.version) {
      const t = tiltOf(this.orbit.motion.planet);
      tiltFrameInto(t.tiltDeg, t.nodeDeg, this.tilt);
      this.tiltSeen = NIGHT_STATE.version;
    }
    celestialFrameInto(this.tilt, this.orbit.celestial, this.sky.stars);
  }
}
