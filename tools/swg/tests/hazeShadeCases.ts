// The haze's two computes (`src/sky/air/airTables.ts`: each cell's light, and the sum down its column) run whole in node from the
// file's own lines, for the shade in the air (`hazeShade.test.ts`): every line of `makeGraphs` down to the second of them, over a
// stand-in of the shading language's values, in doubles, with what stands in the sun's way handed in by the test. For the light shafts
// (`airShafts.test.ts`) the lines after them too, down to the volume's readers. Not a test itself.
//
// The runs take the source's text, so a test may put a fault in a line and see it told.
import * as THREE from 'three';
import { stripTypeScriptTypes } from 'node:module';
import { F, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import * as TWIN from '../../../src/sky/air/airTwin.ts';
import { AIR_SIZES, AIR_UNITS, HAZE_REACH_M, HAZE_SUB } from '../../../src/sky/air/airApi.ts';
import { SHAFTS, SHAFT_FROM_M, SHAFT_ROUND, farSliceEnd, hazePhase, lawNodes, nearSliceAt, nearSliceEnd } from '../../../src/sky/air/airShafts.ts';
import { smoothRead } from '../../../src/sky/air/hazeRead.ts';
import { GROUND_JOINS, mapShade } from '../../../src/sky/air/mapShade.ts';
import { MURK_STORE, MurkHeld, murkOnCard } from '../../../src/sky/air/murkNodes.ts';
import * as PROFILE from '../../../src/sky/look/airProfile.js';
import { readSized } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A value of the stand-in: one number or a few; `whole` marks whole numbers, whose division drops what is left. */
class V {
  n: number[];
  whole: boolean;
  constructor(n: number[], whole = false) {
    this.n = n;
    this.whole = whole;
  }
  op(o: V | number, f: (a: number, b: number) => number): V {
    const a = this.n;
    const b = typeof o === 'number' ? [o] : o.n;
    if (a.length !== 1 && b.length !== 1 && a.length !== b.length) throw new Error(`hazeShadeCases: ${a.length} numbers with ${b.length}`);
    const out = new Array<number>(Math.max(a.length, b.length));
    for (let i = 0; i < out.length; i++) out[i] = f(a[a.length === 1 ? 0 : i], b[b.length === 1 ? 0 : i]);
    return new V(out);
  }
  each(f: (a: number) => number): V {
    return new V(this.n.map(f));
  }
  private both(o: V | number): boolean {
    return this.whole && typeof o === 'object' && o.whole;
  }
  mul(o: V | number): V {
    const q = this.op(o, (a, b) => a * b);
    q.whole = this.both(o);
    return q;
  }
  add(o: V | number): V {
    const q = this.op(o, (a, b) => a + b);
    q.whole = this.both(o);
    return q;
  }
  sub(o: V | number): V {
    return this.op(o, (a, b) => a - b);
  }
  div(o: V | number): V {
    const q = this.op(o, (a, b) => a / b);
    if (!this.both(o)) return q;
    return new V(q.n.map(Math.floor), true);
  }
  mod(o: V | number): V {
    const q = this.op(o, (a, b) => a - b * Math.floor(a / b));
    q.whole = this.whole;
    return q;
  }
  negate(): V {
    return this.each((a) => -a);
  }
  dot(o: V): V {
    return new V([this.n.reduce((s, a, i) => s + a * o.n[i], 0)]);
  }
  length(): V {
    return new V([Math.sqrt(this.dot(this).n[0])]);
  }
  greaterThan(o: V | number): V {
    return this.op(o, (a, b) => +(a > b));
  }
  greaterThanEqual(o: V | number): V {
    return this.op(o, (a, b) => +(a >= b));
  }
  lessThan(o: V | number): V {
    return this.op(o, (a, b) => +(a < b));
  }
  equal(o: V | number): V {
    return this.op(o, (a, b) => +(a === b));
  }
  sign(): V {
    return this.each(Math.sign);
  }
  lessThanEqual(o: V | number): V {
    return this.op(o, (a, b) => +(a <= b));
  }
  and(o: V | number): V {
    return this.op(o, (a, b) => +(!!a && !!b));
  }
  or(o: V | number): V {
    return this.op(o, (a, b) => +(!!a || !!b));
  }
  not(): V {
    return this.each((a) => +!a);
  }
  toVar(): V {
    return new V(this.n.slice(), this.whole);
  }
  assign(o: V | number): void {
    this.n = lift(o).n.slice();
  }
  addAssign(o: V | number): void {
    this.n = this.add(o).n;
  }
  mulAssign(o: V | number): void {
    this.n = this.mul(o).n;
  }
  setGroup(): V {
    return this;
  }
  level(): V {
    return this;
  }
}
const parts = (k: number[]): PropertyDescriptor => ({
  get(this: V): V {
    return new V(
      k.map((j) => {
        if (j >= this.n.length) throw new Error(`hazeShadeCases: part ${j} of ${this.n.length} numbers`);
        return this.n[j];
      }),
      this.whole,
    );
  },
});
Object.defineProperties(V.prototype, { x: parts([0]), y: parts([1]), z: parts([2]), w: parts([3]), a: parts([3]), xy: parts([0, 1]), xz: parts([0, 2]), rgb: parts([0, 1, 2]), xyz: parts([0, 1, 2]) });
const lift = (a: V | number): V => (typeof a === 'number' ? new V([a]) : a);

/** A 4 by 4 matrix over three's own numbers. */
class M4 {
  readonly e: ArrayLike<number>;
  constructor(e: ArrayLike<number>) {
    this.e = e;
  }
  mul(v: V): V {
    return new V([0, 1, 2, 3].map((r) => [0, 1, 2, 3].reduce((s, c) => s + this.e[c * 4 + r] * v.n[c], 0)));
  }
  setGroup(): M4 {
    return this;
  }
}

/** A picture of three numbers a texel, read between its texels' middles. */
interface Picture {
  w: number;
  h: number;
  d: Float64Array;
}

/** No murk anywhere: what the haze is handed where a test says nothing of it. */
const NO_MURK = new MurkHeld();

/** What stands in a light's way at a place (metres off the shade's camera across the land and up): the clouds' share and the land's on the first light, the land's on the second. */
export type InTheWay = (x: number, y: number, z: number) => { cloud: number; land: number; land2: number };

/** One look: a world, a camera, its lights. */
export interface Look {
  world: string;
  km?: number;
  /** The camera's height (m), and the way it looks (degrees up and round). */
  up: number;
  look: readonly [number, number];
  /** Each light by its height and way round (degrees), or none. */
  sun?: readonly [number, number];
  sun2?: readonly [number, number];
  moon?: readonly [number, number];
  /** The murk of the places, its frame's numbers written; none with nothing said. */
  murk?: MurkHeld;
  /** The murk's own lines, where a test hands a faulty copy of them. */
  murkOnCard?: typeof murkOnCard;
  /** The question at the sun's maps, where a test hands a faulty copy of it. */
  mapShade?: typeof mapShade;
}

/** A column's answer, slice by slice (the light and the share through), its flat picture's three numbers and the fourth, what the murk lets through, and its cells' light and what is kept out of them. */
export interface Column {
  slices: number[][];
  flat: number[];
  through: number;
  cells: number[][];
  kept: number[][];
}

/** The light shafts a run works besides (`airShafts.ts`): their columns and rows, their near slices and where those end (metres), their far ones. */
export interface NearCells {
  cols: number;
  rows: number;
  slices: number;
  farSlices: number;
  endM: number;
  /** The haze whose light the lit air is given besides where shade stands about, a km: none with nothing said. */
  haze?: number;
  /** How much of the first sun's shade is asked for: all with nothing said. */
  sun?: number;
  /** The sun's share the maps let through to every near cell and to what stands round it: what the computes made of `ground` with nothing said, and all where there is none. */
  lit?: number;
  round?: number;
  /**
   * What the sun's maps drew, for a sun straight overhead: how high the ground or what stands on it is at a place of the world, metres; how far
   * each map reaches from the eye; and how high over the eye each begins, above which it drew nothing (500 m with nothing said).
   */
  ground?: { top: (x: number, z: number) => number; reachM: readonly [number, number, number]; fromM?: readonly [number, number, number] };
  /** The eye's own place in the world, metres. */
  eye?: readonly [number, number, number];
  looks?: number;
  /** `HAZE_RAYS.far`: whether the light put on goes out with the maps' word. Nought with nothing said. */
  raysFar?: number;
  /** Filled with what the sum writes down for the thin rays, slice by slice: what one sends for each km with all of the sun, the share it was given, and its length (km). */
  sent?: { slice: number; all: number[]; given: number; long: number }[];
}

const RAD = Math.PI / 180;
const way = (el: number, az: number): THREE.Vector3 => new THREE.Vector3(Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(az * RAD));
const kept = new Map<string, { t: Picture; ms: Picture }>();

/** The two slow tables' pictures for a record: what comes through to the top at each texel, and the twin's light from all round. */
export function pictures(key: string, rec: Float64Array): { t: Picture; ms: Picture } {
  const had = kept.get(key);
  if (had) return had;
  const T = TWIN as Any;
  const B = rec[F.bottom];
  const P = rec[F.top];
  const H = Math.sqrt(P * P - B * B);
  const un = (u: number, n: number): number => (u - 0.5 / n) / (1 - 1 / n);
  const depth = new Float64Array(T.DEPTH_FLOATS);
  T.buildDepthTable(rec, depth);
  const psi = new Float64Array(T.PSI_FLOATS);
  T.buildPsiTable(rec, depth, psi);
  const { width: TW, height: TH } = AIR_SIZES.transmittance;
  const { width: MW, height: MH } = AIR_SIZES.multiScatter;
  const t: Picture = { w: TW, h: TH, d: new Float64Array(TW * TH * 3) };
  const ms: Picture = { w: MW, h: MH, d: new Float64Array(MW * MH * 3) };
  const o = new Float64Array(3);
  const through = new Float64Array(3);
  const zero = new Float64Array(T.PSI_FLOATS);
  const none = new T.AirLights();
  for (let y = 0; y < TH; y++)
    for (let x = 0; x < TW; x++) {
      const rho = H * un((y + 0.5) / TH, TH);
      const r = Math.sqrt(rho * rho + B * B);
      const least = P - r;
      const d = least + un((x + 0.5) / TW, TW) * (rho + H - least);
      const mu = d <= 0 ? 1 : Math.min(1, Math.max(-1, (H * H - rho * rho - d * d) / (2 * r * d)));
      T.viewRadiance(rec, zero, zero, r, Math.sqrt(1 - mu * mu), mu, 0, none, 24, d, o, 0, through, null, true);
      for (let c = 0; c < 3; c++) t.d[(y * TW + x) * 3 + c] = through[c];
    }
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      T.psiAt(rec, psi, B + un((y + 0.5) / MH, MH) * (P - B), un((x + 0.5) / MW, MW) * 2 - 1, o, 0);
      for (let c = 0; c < 3; c++) ms.d[(y * MW + x) * 3 + c] = o[c];
    }
  const made = { t, ms };
  kept.set(key, made);
  return made;
}

/** The haze's two programs over one look, out of `src`; `size` is the volume's columns, rows and slices. */
export class HazeRun {
  private readonly U: Any;
  /** Every value made over each of the program's vectors: a run at another strength writes into them. */
  private readonly held = new Map<Any, V[]>();
  private readonly index = new V([0], true);
  private readonly light: () => void;
  private readonly sum: () => void;
  private readonly shafts: { shade: () => void; looks: () => void; round: () => void; sum: () => void } | null;
  private readonly readers: { hazeAt(ndc: V, distanceM: V): V } | null;
  private readonly near: NearCells | null;
  /** What the shafts' own computes laid down: the maps' shade by cell, the shade round about as each cell saw it and laid over its neighbours. */
  private readonly laid: Record<string, Map<string, number[]>> = { shade: new Map(), looks: new Map(), round: new Map() };
  private readonly cells = new Map<string, number[]>();
  private slices: number[][] = [];
  private flat: number[] = [];
  private inTheWay: InTheWay = () => ({ cloud: 1, land: 1, land2: 1 });
  private readonly size: readonly [number, number, number];
  /** `dark` leaves out all the light that comes straight from a light: what the air holds then is what comes from all round. */
  constructor(src: string, v: Look, size: readonly [number, number, number], dark = false, near: NearCells | null = null) {
    this.size = size;
    this.near = near;
    const rec = worldRecord(v.world) as unknown as Float64Array;
    if (v.km) setVisibility(rec as never, v.km);
    const T = pictures(`${v.world} ${v.km ?? 0}`, rec);
    const t = dark ? { ...T.t, d: new Float64Array(T.t.d.length) } : T.t;
    const text = src.replace(/\r\n/g, '\n');
    const z3 = (): THREE.Vector3 => new THREE.Vector3();
    const z4 = (): THREE.Vector4 => new THREE.Vector4();
    const U: Any = (this.U = { record: rec, u0: z4(), u1: z4(), u2: z4(), u3: z4(), u4: z4(), u5: z3(), u6: z4(), u7: z4(), u8: z4() });
    const w0 = text.indexOf('private writeRecord(): void {');
    new Function('F', 'AIR_UNITS', text.slice(text.indexOf('{', w0) + 1, text.indexOf('\n  }\n', w0))).call(U, F, AIR_UNITS);
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
    cam.rotation.set(v.look[0] * RAD, -v.look[1] * RAD, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    const [w, h, d] = size;
    const sun = v.sun ? way(...v.sun) : way(-40, 0);
    const moon = v.moon ? way(...v.moon) : way(-30, 0);
    const p = cam.projectionMatrixInverse.elements;
    Object.assign(U, {
      view: new THREE.Vector4(Math.max(v.up / 1000, 0.001), 0, 1, 0), sun, sun2: v.sun2 ? way(...v.sun2) : way(-40, 0), moon,
      sunTop: z3(), sun2Top: z3(), moonTop: v.moon ? new THREE.Vector3(4e-4, 4.5e-4, 5e-4) : z3(), gain: new THREE.Vector3(1, 1, 1), sunRadius: new THREE.Vector2(0.0047, 0),
      sunAir: v.sun ? new THREE.Vector3(1.4, 1.35, 1.3) : z3(), sun2Air: v.sun2 ? new THREE.Vector3(1, 0.8, 0.6) : z3(),
      store: new THREE.Vector2(1024, 1), camTurn: new THREE.Matrix4().compose(z3(), cam.quaternion, new THREE.Vector3(1, 1, 1)), projInv: cam.projectionMatrixInverse.clone(),
      bodyTop: z3(), ringDir: z4(), ringTop: z4(), sunCam: new THREE.Vector4(1200, 0, -800, v.up), haze: new THREE.Vector4(w, h, d, v.up / 1000),
      rays: new THREE.Vector4(1, (2 * p[0]) / w, (2 * p[5]) / h, 1), whose: v.moon ? new THREE.Vector4(0, 1, 0, 1) : new THREE.Vector4(1, 0, 1, 0), shade: Array.from({ length: 7 }, z4),
      murk: v.murk ?? NO_MURK, volume: 'volume', cells: 'cells', flat: 'flat', pages: new THREE.Vector2(2, 0),
    });
    // The light shafts' numbers, as the tables' own frame writes them (`tellShafts`), for a sun straight overhead where there is ground to ask.
    const eye = near?.eye ?? [0, v.up, 0];
    const begins = near?.ground?.fromM ?? [500, 500, 500];
    if (near)
      Object.assign(U, {
        volumeSize: new THREE.Vector4(near.cols, near.rows, near.slices + near.farSlices, SHAFT_FROM_M),
        near: new THREE.Vector4(near.slices, near.farSlices, near.endM, Math.log(near.endM / SHAFT_FROM_M)),
        nearCell: new THREE.Vector4(near.cols, near.rows, (2 * p[0]) / near.cols, (2 * p[5]) / near.rows),
        nearLight: new THREE.Vector4(near.haze ?? 0, near.sun ?? 1, near.looks ?? SHAFTS.looks, 1),
        round: SHAFT_ROUND.cells.map((edge) => new THREE.Vector4(...eye.map((x) => Math.round(x / edge) * edge - x), edge)),
        // Each map lies flat over the land, its middle under the eye: across it east and south, its depth the height, more of it nearer the sun.
        nearMaps: (near.ground?.reachM ?? [1, 1, 1]).map((r, i) => new THREE.Matrix4().set(0.5 / r, 0, 0, 0.5, 0, 0, -0.5 / r, 0.5, 0, 1 / 1000, 0, 1 - begins[i] / 1000, 0, 0, 0, 1)),
        nearFrom: new THREE.Vector3(1 + (begins[0] - begins[2]) / 1000, 1 + (begins[1] - begins[2]) / 1000, near.raysFar ?? 0),
      });
    const a = text.indexOf('function makeGraphs(');
    const open = text.indexOf('{\n', text.indexOf('GraphReads }', a)) + 2;
    const summed = text.indexOf(', [64]);', text.indexOf('const hazeSum = Fn(', open)) + 8;
    const readersEnd = '\n    },\n';
    const readers = near ? text.indexOf('    hazeAt(ndc: Any, distanceM: Any, shafts?: boolean): Any {', summed) : -1;
    const law = near ? text.indexOf('  const volumeSize = live(U.volumeSize);', summed) : -1;
    const lawEnd = near ? text.indexOf(';\n', text.indexOf('  const screenRead = (', law)) + 2 : -1;
    const last = near ? text.indexOf(', [64]);', text.indexOf('const shaftSum = Fn(', summed)) + 8 : summed;
    if (a < 0 || summed < 8 || last < summed || (near && (law < last || readers < lawEnd || lawEnd < law))) throw new Error("hazeShadeCases: not the haze's computes in the source");
    const more = near ? `${text.slice(law, lawEnd)}const readers: any = {\n${text.slice(readers, text.indexOf(readersEnd, readers) + readersEnd.length)}};\nreturn { hazeLight, hazeSum, shafts: { shade: shaftShade, looks: shaftLooks, round: shaftRound, sum: shaftSum }, readers };` : 'return { hazeLight, hazeSum };';
    const consts = [...text.slice(0, a).matchAll(/^(?:export )?(const AIR_STORE_MOST\b[^=]*= [^;]*;)/gm)].map((m) => stripTypeScriptTypes(m[1])).join('\n');
    const js = stripTypeScriptTypes(`function g(t: any) {\n${text.slice(open, last)}\n${more}\n}`);
    const sized = (k: number) => (...q: (V | number)[]): V => {
      const n = q.flatMap((x) => lift(x).n);
      if (n.length !== 1 && n.length !== k) throw new Error(`hazeShadeCases: ${k} numbers made of ${n.length}`);
      return new V(n.length === 1 ? new Array<number>(k).fill(n[0]) : n);
    };
    const whole = (q: V | number): V => new V([Math.trunc(lift(q).n[0])], true);
    const each = (f: (x: number) => number) => (q: V): V => q.each(f);
    const picture = (p: Picture | THREE.DataTexture, at: V): Any => {
      if (p instanceof THREE.DataTexture && p.mipmaps!.length) return { level: (size: V | number) => new V(readSized(p.mipmaps as Any, at.n[0], at.n[1], lift(size).n[0], THREE.DataUtils.fromHalfFloat)) };
      const map = p instanceof THREE.DataTexture ? p.image : null;
      const q = map ? { w: map.width, h: map.height } : { w: (p as Picture).w, h: (p as Picture).h };
      const lin = (x: number, n: number): [number, number, number] => {
        const s = Math.min(Math.max(x * n - 0.5, 0), n - 1);
        const i = Math.floor(s);
        return [i, Math.min(i + 1, n - 1), s - i];
      };
      const [x0, x1, fx] = lin(at.n[0], q.w);
      const [y0, y1, fy] = lin(at.n[1], q.h);
      const g = (x: number, y: number, c: number): number => (map ? THREE.DataUtils.fromHalfFloat((map.data as Uint16Array)[(y * q.w + x) * 4 + c]) : (p as Picture).d[(y * q.w + x) * 3 + c]);
      return new V(Array.from({ length: map ? 4 : 3 }, (_, c) => (g(x0, y0, c) * (1 - fx) + g(x1, y0, c) * fx) * (1 - fy) + (g(x0, y1, c) * (1 - fx) + g(x1, y1, c) * fx) * fy));
    };
    const put = { toWriteOnly() {}, toStack() {} };
    const env: Record<string, Any> = {
      Fn: (f: () => void) => () => ({ compute: () => f }),
      If: (c: V, f: () => void) => {
        if (c.n[0]) f();
        return { Else: (g: () => void) => void (c.n[0] || g()) };
      },
      Loop: (o: Any, f: (i: Any) => void) => {
        for (let i = 0; i < lift(o.end).n[0]; i++) f({ [o.name ?? 'i']: new V([i], true) });
      },
      abs: each(Math.abs), acos: each(Math.acos), asin: each(Math.asin), cos: each(Math.cos), sin: each(Math.sin), exp: each(Math.exp), log: each(Math.log), sqrt: each(Math.sqrt),
      atan: (q: V, r: V) => q.op(r, Math.atan2), length: (q: V) => q.length(), normalize: (q: V) => q.div(q.length()),
      clamp: (q: V, lo: V | number, hi: V | number) => lift(q).op(lo, Math.max).op(hi, Math.min), max: (q: V, r: V) => lift(q).op(r, Math.max), min: (q: V, r: V) => lift(q).op(r, Math.min),
      select: (c: V, q: V, r: V) => lift(c.n[0] ? q : r), float: (q: V) => new V(lift(q).n.slice()), int: whole, uint: whole, ivec2: (...q: V[]) => q, ivec3: (...q: V[]) => q,
      vec2: sized(2), vec3: sized(3), vec4: sized(4), instanceIndex: this.index, renderGroup: 0, uv: null, texture: picture,
      uniform: (q: Any) => {
        if (q.isMatrix4) return new M4(q.elements);
        const v = new V(q.toArray());
        this.held.set(q, [...(this.held.get(q) ?? []), v]);
        return v;
      },
      storageTexture3D: (what: string, at: V[], q: V) => {
        const [x, y, z] = at.map((s) => s.n[0]);
        if (this.laid[what]) this.laid[what].set(`${x},${y},${z}`, q.n.slice());
        else if (what === 'cells') this.cells.set(`${x},${y},${z}`, q.n.slice());
        else this.slices[z] = q.n.slice();
        return put;
      },
      storageTexture: (_: string, __: V[], q: V) => {
        this.flat = q.n.slice();
        return put;
      },
      texture3DLoad: (what: string, at: V[]) => new V(what === 'shade' ? this.shadeAt(at) : this.cells.get(at.map((s) => s.n[0]).join())!.slice()),
      texture3D: (what: string, at: V) => this.between(what, at),
      // One of the sun's maps: how high the top of what stands there is, a texel a quarter of a metre.
      textureLoad: (i: number) => ({
        load: ([q]: V[]) => {
          const reach = near!.ground!.reachM[i];
          const high = near!.ground!.top(eye[0] + (q.n[0] + 0.5) / 4 - reach, eye[2] + (q.n[1] + 0.5) / 4 - reach) - eye[1];
          return new V([high > begins[i] ? 0 : (high - begins[i]) / 1000 + 1]);
        },
        reach: () => near!.ground!.reachM[i],
      }),
      textureSize: (map: Any) => new V([map.reach() * 8, map.reach() * 8]),
      floor: each(Math.floor), fract: each((x) => x - Math.floor(x)), mix: (q: V, r: V | number, f: V) => lift(q).mul(new V([1]).sub(f)).add(lift(r).mul(f)),
      smoothstep: (lo: V | number, hi: V | number, q: V) => {
        const s = lift(q).sub(lo).div(lift(hi).sub(lo)).each((x) => Math.min(1, Math.max(0, x)));
        return s.mul(s).mul(new V([3]).sub(s.mul(2)));
      },
      // What the sum writes down for the thin rays, kept as it is handed over (`thinFan.ts`' `sentWriter`).
      sentWriter: () => ({ on: new V([near?.sent ? 1 : 0]), keep: (i: V, all: V, given: V, long: V) => near!.sent!.push({ slice: i.n[0], all: all.n.slice(), given: given.n[0], long: long.n[0] }) }),
      smoothRead, SHAFTS: near ? { ...SHAFTS, ...near } : SHAFTS, SHAFT_FROM_M, SHAFT_ROUND, nearSliceAt, nearSliceEnd, farSliceEnd, hazePhase,
      mapShade: (over: Any) => (v.mapShade ?? mapShade)(over, env), GROUND_JOINS,
      sunReach: (place: Any, _: null, which = 1) => {
        const [x, , z] = place.offset.n;
        const said = this.inTheWay(x, place.height.n[0], z);
        return { solid: new V([which === 1 ? said.land : said.land2]), cloud: which === 1 ? new V([said.cloud]) : null };
      },
      murkOnCard: (held: MurkHeld) => (v.murkOnCard ?? murkOnCard)(held, env), MURK_STORE,
      PI: Math.PI, AIR_SIZES, AIR_UNITS, HAZE_REACH_M, HAZE_SUB, TABLE_STEPS: {}, chainMaterial: () => ({}), chainMesh: () => ({}), THREE, ...PROFILE,
    };
    env.TSL = env;
    env.LAW = lawNodes(env);
    const made = new Function(...Object.keys(env), `${consts}\n${js}\nreturn g;`)(...Object.values(env));
    const keeps = Object.fromEntries(['Volume', 'Cell', 'Flat', 'Shade'].map((k) => [`keep${k}Node`, (x: Any) => x]));
    const out = made({ u: U, targets: { t, ms: T.ms }, ...keeps, sunMaps: { keep: (_: number, x: Any) => x }, cellsNow: 'cells', volumeNow: 'volume', flatNow: 'flat', shaftPictures: { shade: 'shade', looks: 'looks', round: 'round', maps: [0, 1, 2] } });
    this.light = out.hazeLight;
    this.sum = out.hazeSum;
    this.shafts = out.shafts ?? null;
    this.readers = out.readers ?? null;
  }
  /** One of the programs run for one thread. */
  private thread(run: () => void, i: number): void {
    const was = this.index.n[0];
    this.index.n[0] = i;
    run();
    this.index.n[0] = was;
  }
  /** What the sun's maps say of a near cell: the test's share, or the shade's own program run for it over the test's ground. */
  private shadeAt(at: V[]): number[] {
    const N = this.near!;
    if (N.lit !== undefined || !N.ground) return [N.lit ?? 1];
    const [x, y, z] = at.map((s) => s.n[0]);
    const key = `${x},${y},${z}`;
    if (!this.laid.shade.has(key)) this.thread(this.shafts!.shade, (z * N.rows + y) * N.cols + x);
    return this.laid.shade.get(key)!;
  }
  /** One cell of the shade round about (`looks`: as it saw it itself; `round`: laid over its neighbours), its program run for it as it is first asked for. */
  roundCell(what: 'looks' | 'round', x: number, y: number, z: number): number[] {
    const key = `${x},${y},${z}`;
    if (!this.laid[what].has(key)) this.thread(this.shafts![what], (z * SHAFT_ROUND.high + y) * SHAFT_ROUND.across + x);
    return this.laid[what].get(key)!;
  }
  /** A picture of cells read between their middles, as the card's filter reads them; each cell worked as it is first asked for. The volume is one column's slices, the same whichever way across. */
  private between(what: string, at: V): V {
    const N = this.near!;
    if (what === 'round' && (N.round !== undefined || !N.ground)) return new V([N.round ?? 1]);
    const [w, h, d] = what === 'cells' ? [this.size[0], this.size[1], this.size[2] * 2] : what === 'volume' ? [1, 1, N.slices + N.farSlices] : [SHAFT_ROUND.across, SHAFT_ROUND.high, SHAFT_ROUND.across * 2];
    const cell = (x: number, y: number, z: number): number[] => {
      if (what === 'volume') return this.slices[z];
      if (what !== 'cells') return this.roundCell(what as 'looks' | 'round', x, y, z);
      const key = `${x},${y},${z}`;
      if (!this.cells.has(key)) this.thread(this.light, ((z % this.size[2]) * h + y) * w + x);
      return this.cells.get(key)!;
    };
    const lin = (x: number, n: number): [number, number, number] => {
      const s = Math.min(Math.max(x * n - 0.5, 0), n - 1);
      const i = Math.floor(s);
      return [i, Math.min(i + 1, n - 1), s - i];
    };
    const [x, y, z] = [lin(at.n[0], w), lin(at.n[1], h), lin(at.n[2], d)];
    const q = [0, 0, 0, 0];
    for (const i of [0, 1])
      for (const j of [0, 1])
        for (const k of [0, 1]) {
          const share = (i ? x[2] : 1 - x[2]) * (j ? y[2] : 1 - y[2]) * (k ? z[2] : 1 - z[2]);
          if (share === 0) continue;
          const c = cell(x[i], y[j], z[k]);
          for (let m = 0; m < 4; m++) q[m] += c[m] * share;
        }
    return new V(q);
  }
  /** One of the shafts' fine columns, summed over the near slices and then the far ones (`near` handed to the run). */
  shaftColumn(ix: number, iy: number, inTheWay: InTheWay): { slices: number[][]; flat: number[]; through: number } {
    this.inTheWay = inTheWay;
    this.cells.clear();
    this.slices = [];
    this.thread(this.shafts!.sum, iy * this.near!.cols + ix);
    const k = this.U.store.x;
    return { slices: this.slices.map((q) => [q[0] / k, q[1] / k, q[2] / k, q[3]]), flat: this.flat.slice(0, 3).map((x) => x / k), through: this.flat[3] };
  }
  /** How much of the sun the maps let through to a near cell. */
  shade(ix: number, iy: number, iz: number): number {
    return this.shadeAt([new V([ix]), new V([iy]), new V([iz])])[0];
  }
  /** What a drawer reads `distanceM` off out of the column last summed (its light, and what gets through). */
  readColumn(distanceM: number): number[] {
    return this.readers!.hazeAt(new V([0, 0]), new V([distanceM])).n;
  }
  /** The unit way through a column's middle. */
  way(ix: number, iy: number): THREE.Vector3 {
    const [w, h] = this.size;
    return new THREE.Vector3(((ix + 0.5) * 2) / w - 1, ((iy + 0.5) * 2) / h - 1, 0.5).applyMatrix4(this.U.projInv).normalize().transformDirection(this.U.camTurn);
  }
  /** One column under what stands in the way, at a strength; `pass` says whether a haze pass stands to take the shade off the sky. */
  column(ix: number, iy: number, inTheWay: InTheWay, strength = 1, pass = true): Column {
    const [w, h, d] = this.size;
    this.inTheWay = inTheWay;
    for (const v of this.held.get(this.U.rays)!) v.n[0] = strength;
    for (const v of this.held.get(this.U.store)!) v.n[1] = pass ? 1 : 0;
    this.cells.clear();
    this.slices = [];
    for (let z = 0; z < d; z++) {
      this.index.n[0] = (z * h + iy) * w + ix;
      this.light();
    }
    this.index.n[0] = iy * w + ix;
    this.sum();
    const k = this.U.store.x;
    const off = (q: number[]): number[] => [q[0] / k, q[1] / k, q[2] / k, q[3]];
    const page = (z: number): number[] => off(this.cells.get(`${ix},${iy},${z}`)!).slice(0, 3);
    return { slices: this.slices.map(off), flat: this.flat.slice(0, 3).map((x) => x / k), through: this.flat[3], cells: Array.from({ length: d }, (_, z) => page(z)), kept: Array.from({ length: d }, (_, z) => page(z + d)) };
  }
}
