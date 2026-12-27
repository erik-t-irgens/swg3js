// Ships' and bolts' light on the clouds, a ship's shade on them and a flash inside one: the rules over numbers against the sums they stand for,
// the graph's own lines run over the stand-in of TSL's nodes against those rules, the record's rows made by the game's own code for a made
// town, a made dogfight and made ships, and what binds the twin to its programs. The game's own functions and lines throughout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import * as C from '../../../src/sky/clouds/cloudGlow.ts';
import * as G from '../../../src/sky/clouds/cloudGlowGpu.ts';
import * as R from '../../../src/sky/clouds/cloudGlowRows.ts';
import { SHAPES_MADE, shapesInto, shipShapeOf, shipShapeWork } from '../../../src/sky/clouds/shipEllipsoids.ts';
import { BAKE_D, BAKE_GRIDS, BAKE_N, bakePartOf } from '../../../src/sky/clouds/cloudBake.ts';
import { BAKE_U } from '../../../src/sky/clouds/cloudBakeGpu.ts';
import { ENGINE_LOOK } from '../../../src/vehicles/engineTune.ts';
import type { SolidPart } from '../../../src/vehicles/hullShapes.ts';
import { withFault } from './atBase.ts';
import { MARCH_TEXT, Nd, marchLiteralOf, standInMakers } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let passed = 0;
function ok(cond: unknown, what: string): void {
  assert.ok(cond, what);
  passed++;
}
const text = (p: string): string => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rnd = ((s: number) => (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; })(20261226);
const N = G.GLOW_NUM;
const F = G.GLOW_FIXED;
const C_SHADE = C.GLOW_TUNE.shade;
const unit = (v: number[]): number[] => { const l = Math.hypot(...v); return v.map((x) => x / l); };

// ---------------------------------------------------------------- the fog that stands for a cloud
/** A light on the fog that stands for a cloud, along one ray. */
const onSlab = (d: number[], s: G.Slab<number>, L: G.GlowLight<number>): number => G.lightOnOf(N, d[0], d[1], d[2], s.from, s.to, G.slabFog(N, s), L, G.nearOf(N, d[0], d[1], d[2], s.from, s.to, L));
{
  let mean = 0, thin = 0, inside = 0, jump = 0;
  for (let i = 0; i < 4000; i++) {
    const tc = 0.02 + 0.96 * rnd();
    const m = 20 + 3000 * rnd();
    const s = G.slabOf(N, m, tc, 1e9, F.thick);
    if (!(s.from > 0)) { inside++; continue; }
    // The mean distance of an even fog, weighed by what of each place is seen, summed the long way.
    let a = 0, b = 0;
    const n = 4000, dt = (s.to - s.from) / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * dt, w = Math.exp(-s.thick * t);
      a += w * (s.from + t);
      b += w;
    }
    mean = Math.max(mean, Math.abs(a / b - m) / m);
    thin = Math.max(thin, Math.abs(Math.exp(-s.thick * (s.to - s.from)) - tc));
  }
  ok(mean < 0.02 && thin < 2e-3, `the fog that stands for a cloud lies at the cloud's own mean distance and lets through what it lets through (${(mean * 100).toFixed(2)} parts in 100 off at the worst, ${thin.toExponential(1)})`);
  // The eye in the middle of a cloud thicker than a fair heap: the fog begins at the eye and is as thick as the cloud is.
  const within = [0.04, 0.1, 0.4].flatMap((d) => [100, 25, 4].map((to) => { const tc = Math.exp(-d * to); return { d, s: G.slabOf(N, 1 / d - (to * tc) / (1 - tc), tc, 1e9, F.thick) }; }));
  ok(within.every((q) => q.s.from < 1e-3 && Math.abs(q.s.thick / q.d - 1) < 0.02), 'with the eye in a thick cloud its fog begins at the eye, as thick as the cloud is');
  // Into a cloud and through: the eye flies at a wall of fog; from outside it, at its edge and inside it nothing jumps.
  const L = { ax: 0, ay: 0, az: 60, half: 1, bx: 0, by: 0, bz: 60, reach: 500, wx: 0, wy: 0, wz: 1, aims: C.ALL_ROUND };
  let was = Number.NaN;
  for (let x = 200; x > -200; x -= 0.5) {
    // (Fog of 0.02 a metre from x on, 400 m of it: its mean distance and what gets through, worked the long way.)
    const from = Math.max(x, 0), to = x + 400, d = 0.02;
    const tc = Math.exp(-d * (to - from)), m = from + 1 / d - ((to - from) * tc) / (1 - tc);
    const s = G.slabOf(N, m, tc, 1e9, F.thick);
    const a = onSlab([0, 0, 1], s, { ...L, ay: 30, by: 30, az: x + 60, bz: x + 60 });
    if (was === was) jump = Math.max(jump, Math.abs(a - was) / Math.max(was, 1e-6));
    was = a;
  }
  ok(inside > 0 && jump < 0.06, `flying into a cloud the glow in it never jumps (${(jump * 100).toFixed(1)} parts in 100 in half a metre at the most)`);
}

// ---------------------------------------------------------------- the light on it and in it
/** The same light summed the long way: ten thousand places along the ray. */
function long(d: number[], s: G.Slab<number>, L: G.GlowLight<number>, n: G.GlowNear<number>): number {
  let sum = 0;
  const K = 10000, dt = (s.to - s.from) / K;
  const soft = L.half * L.half + (n.long * Math.sqrt(n.near2 + L.half * L.half)) / Math.PI;
  for (let k = 0; k < K; k++) {
    const t = s.from + (k + 0.5) * dt;
    const x = d[0] * t - n.qx, y = d[1] * t - n.qy, z = d[2] * t - n.qz;
    const d2 = x * x + y * y + z * z;
    const c = (x * L.wx + y * L.wy + z * L.wz) / Math.sqrt(Math.max(d2, 1e-4));
    const way = 0.5 + 0.5 * c;
    const left = Math.max(0, 1 - d2 / (L.reach * L.reach));
    sum += (s.thick * Math.exp(-s.thick * (t - s.from)) * (1 - L.aims * (1 - way * way)) * left * left * dt) / (d2 + soft);
  }
  return sum;
}
{
  let worst = 0, met = 0, most = 0;
  const offs: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const s = G.slabOf(N, 30 + 1500 * rnd(), 0.001 + 0.98 * rnd(), rnd() < 0.2 ? 400 : 1e9, F.thick);
    if (!(s.to - s.from > 1)) continue;
    const d = unit([rnd() - 0.5, rnd() - 0.5, 1]);
    const at = s.from + (rnd() - 0.3) * 200;
    const a = [d[0] * at + (rnd() - 0.5) * 200, d[1] * at + (rnd() - 0.5) * 200, d[2] * at + (rnd() - 0.5) * 200];
    const w = unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    const L = { ax: a[0], ay: a[1], az: a[2], half: 0.5 + 4 * rnd(), bx: a[0], by: a[1], bz: a[2], reach: 150 + 600 * rnd(), wx: w[0], wy: w[1], wz: w[2], aims: i % 2 ? C.ALL_ROUND : 0.9 };
    const n = G.nearOf(N, d[0], d[1], d[2], s.from, s.to, L);
    if (n.near2 > L.reach * L.reach) continue;
    const got = onSlab(d, s, L), want = long(d, s, L, n);
    met++;
    most = Math.max(most, want);
    offs.push(Math.abs(got - want) / Math.max(want, 1e-5));
    worst = Math.max(worst, Math.abs(got - want));
  }
  offs.sort((a, b) => a - b);
  ok(met > 600 && offs[Math.floor(met / 2)] < 0.03 && offs[Math.floor(met * 0.95)] < 0.2, `three places along the ray sum the light in a cloud as ten thousand do (half of ${met} rays within ${(offs[Math.floor(met / 2)] * 100).toFixed(1)} parts in 100, ninety-five in a hundred within ${(offs[Math.floor(met * 0.95)] * 100).toFixed(0)})`);
  // A bolt's light is one streak at any frame rate: a second's flight past a wall of cloud, cut into 30, 60, 144 or 240 lines.
  const wall = G.slabOf(N, 60, 0.01, 1e9, F.thick);
  const lit = (fps: number, y: number): number => {
    let sum = 0;
    for (let k = 0; k < fps; k++) {
      const x0 = -300 + (600 * k) / fps, x1 = x0 + 600 / fps;
      const L = { ax: x0, ay: y, az: 40, half: 0.15, bx: x1, by: y, bz: 40, reach: 400, wx: 0, wy: 0, wz: 1, aims: C.ALL_ROUND };
      sum += onSlab([0, 0, 1], wall, L) / fps;
    }
    return sum;
  };
  const rates = [5, 30].map((y) => [30, 60, 144, 240].map((f) => lit(f, y)));
  const apart = Math.max(...rates.map((r) => Math.max(...r) / Math.min(...r)));
  ok(apart < 1.35, `a bolt gives a cloud the same light in a second at 30 frames as at 240 (${apart.toFixed(2)} times at the most)`);
}

// ---------------------------------------------------------------- a ship's shade
const SUN = 0.00465;
/** An ellipsoid's row, and what `writeGlow` lays down of it for a light's way. */
function ellipseOf(row: number[][], mid: number[], light: number[]): G.GlowShape<number> {
  C.CLOUD_GLOW.eye.fill(0);
  C.CLOUD_GLOW.lights = C.CLOUD_GLOW.flashes = 0;
  C.CLOUD_GLOW.shapes = 1;
  C.CLOUD_GLOW.shape.set([...mid, ...row[0], ...row[1], ...row[2], 1]);
  G.GLOW_IN.set([0, 0, 0, ...light, SUN]);
  G.writeGlow(true);
  const [m, a, b] = G.GLOW_U.shapes;
  return { cx: m.x, cy: m.y, cz: m.z, share: m.w, ax: a.x, ay: a.y, az: a.z, a: a.w, bx: b.x, by: b.y, bz: b.z, b: b.w };
}
{
  let wrong = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    // An ellipsoid turned any way, under a light from any way: the ellipse laid down is the outline the light sees, by where rays meet it.
    const q = new THREE.Quaternion(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    const half = [1 + 8 * rnd(), 0.5 + 3 * rnd(), 1 + 5 * rnd()];
    const row = [0, 1, 2].map((k) => new THREE.Vector3().setComponent(k, half[k]).applyQuaternion(q).toArray());
    const l = unit([rnd() - 0.5, 0.2 + rnd(), rnd() - 0.5]);
    const S = ellipseOf(row, [3, 5, -2], l);
    if (Math.abs(S.ax * l[0] + S.ay * l[1] + S.az * l[2]) > 1e-9 || Math.abs(S.ax * S.bx + S.ay * S.by + S.az * S.bz) > 1e-9) wrong += 100;
    const back = q.clone().invert();
    for (let k = 0; k < 200; k++) {
      const p = [3 + (rnd() - 0.5) * 30, 5 + (rnd() - 0.5) * 30, -2 + (rnd() - 0.5) * 30];
      const o = new THREE.Vector3(p[0] - 3, p[1] - 5, p[2] + 2).applyQuaternion(back), w = new THREE.Vector3(...(l as [number, number, number])).applyQuaternion(back);
      let A = 0, B = 0, D = -1;
      for (let j = 0; j < 3; j++) { const e = half[j]; A += (w.getComponent(j) / e) ** 2; B += (w.getComponent(j) * o.getComponent(j)) / e ** 2; D += (o.getComponent(j) / e) ** 2; }
      const meets = B * B - A * D > 0;
      const u = ((p[0] - S.cx) * S.ax + (p[1] - S.cy) * S.ay + (p[2] - S.cz) * S.az) / S.a, v = ((p[0] - S.cx) * S.bx + (p[1] - S.cy) * S.by + (p[2] - S.cz) * S.bz) / S.b;
      n++;
      if (meets !== u * u + v * v < 1) wrong++;
    }
  }
  ok(wrong === 0, `the ellipse laid down for an ellipsoid is the outline the light sees of it (${n} places round sixty of them, ${wrong} wrong)`);
  const S = ellipseOf([[4, 0, 0], [0, 1, 0], [0, 0, 7]], [0, 0, 0], [0, 1, 0]);
  const at = (x: number, t: number, z: number): number => G.shadeOnOf(N, x, -t, z, 0, 1, 0, SUN, S);
  ok(at(0, 40, 0) > 0.85 && at(0, -40, 0) === 0 && at(9, 40, 0) === 0 && at(0, 0, 0) === 0, 'a ship shades what is behind it and nothing before it, beside it or at its own middle');
  ok(at(0, 200, 0) > 0.75 && at(0, 3000, 0) < 0.25 && at(0, 30000, 0) < 0.01, `its shade is whole behind it, and gone where the sun's own width has passed round it (${[40, 200, 600, 3000].map((t) => at(0, t, 0).toFixed(2)).join(', ')} of it 40, 200, 600 and 3,000 m behind)`);
  // What it takes from the whole deck does not grow with the distance: spread wider, and as much thinner.
  const taken = (t: number): number => {
    const e = 12 + 3 * SUN * t, k = 160;
    let sum = 0;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) sum += at((((i + 0.5) / k) * 2 - 1) * e, t, (((j + 0.5) / k) * 2 - 1) * e);
    return (sum * (2 * e) * (2 * e)) / (k * k);
  };
  const near = taken(60), far = taken(6000);
  ok(Math.abs(near / (Math.PI * 28) - 1) < 0.15 && far / near < 1.3 && far / near > 0.7, `however far down it falls it takes the same light in all (${near.toFixed(0)} m² of it from 60 m, ${far.toFixed(0)} from 6,000; the ship's outline is ${(Math.PI * 28).toFixed(0)})`);
}
{
  const Fl = { cx: 0, cy: 3000, cz: 0, in: 1 / 1000, ax: 1, ay: 0, az: 0, along: 1 / 2.25 - 1, foot: 1000, head: 8000 };
  const f = (x: number, y: number, z: number): number => G.flashOnOf(N, x, y, z, Fl);
  ok(f(0, 3000, 0) > 0.5 && f(1400, 3000, 0) > 0 && f(1501, 3000, 0) === 0 && f(0, 3000, 1001) === 0 && f(0, 3500, 0) > f(0, 2500, 0), 'a flash is a ball, longer one way, nought past its radius, and stronger toward the head of its storm than toward its foot');
}

// ---------------------------------------------------------------- the graph's own lines, run
{
  const mk = standInMakers(true) as Any;
  const nd = (v: number[]): Nd => new Nd(v, true);
  const lift = (a: Any): Nd => (typeof a === 'number' ? nd([a]) : a);
  const each = (f: (a: number) => number) => (a: Any): Nd => nd(lift(a).n.map(f));
  const P = Nd.prototype as Any;
  P.subAssign = function (o: Any): Nd { this.n = this.sub(o).n; return this; };
  P.mulAssign = function (o: Any): Nd { this.n = this.mul(o).n; return this; };
  P.length = function (): Nd { return mk.length(this); };
  const If = (c: Nd, body: () => void): Any => {
    let done = !!c.n[0];
    if (done) body();
    const next = { ElseIf: (d: Nd, b: () => void): Any => { if (!done && d.n[0]) { done = true; b(); } return next; }, Else: (b: () => void): void => { if (!done) b(); } };
    return next;
  };
  Object.assign(mk, {
    If, exp: each(Math.exp), sqrt: each(Math.sqrt), atan: each(Math.atan), tan: each(Math.tan),
    normalize: (a: Nd): Nd => a.div(mk.length(a)),
  });
  const NAMES = ['float', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'select', 'exp', 'sqrt', 'atan', 'tan'];
  const SRC = text('src/sky/clouds/cloudGlowGpu.ts');
  const opsAt = SRC.indexOf('export const glowNodeOps = ');
  const ops: Any = new Function(...NAMES, `const SHAPE_NODE = ${marchLiteralOf('SHAPE_NODE')};\nconst JUMP_NODE = ${marchLiteralOf('JUMP_NODE')};\nconst LIGHT_NODE = ${marchLiteralOf('LIGHT_NODE')};\n${stripTypeScriptTypes(SRC.slice(opsAt)).replace('export ', '')}\nreturn glowNodeOps({ ...JUMP_NODE, ...LIGHT_NODE });`)(...NAMES.map((k) => mk[k]));
  ok(text('src/sky/clouds/cloudMarch.ts').includes('export const GLOW_NODE: GlowOps<Any> = glowNodeOps(SHEET_NODE);'), "the light's operations over nodes are the sheet's and an angle's two");
  // The bake's densities: how much a metre of cloud holds back, everywhere the same or by its place (metres from the camera across, a world height up), as the bake keeps them: each
  // channel of each slice of the picture holds the cell whose turn it is there, the near grid's in three channels and the far one's in the fourth.
  type Field = number | ((z: number, x: number, y: number) => number);
  let tower: Field = 0;
  const held = (x: number, y: number, z: number): number => (typeof tower === 'number' ? tower : tower(z, x, y));
  const picture = { sample: (at: Nd) => ({ level: () => {
    const [i, j, k] = [at.n[0] * BAKE_N - 0.5, at.n[1] * BAKE_N - 0.5, at.n[2] * BAKE_D.depth - 0.5];
    const [n, f] = [BAKE_GRIDS.near.cell, BAKE_GRIDS.far.cell];
    return nd([0, 1, 2, 3].map((c) => (c < BAKE_D.nearParts ? held(i * n, (c * BAKE_D.nearStride + k) * n, j * n) : held(i * f, k * f, j * f))));
  } }) };
  const env: Record<string, Any> = {
    ...mk,
    ...Object.fromEntries(['slabOf', 'nearOf', 'lightOnOf', 'slabFog', 'shadeOnOf', 'shadeLaid', 'flashOnOf', 'GLOW_U', 'GLOW_FIXED'].map((k) => [k, (G as Any)[k]])),
    uniform: (v: THREE.Vector4) => ({ setGroup: () => nd([v.x, v.y, v.z, v.w]) }),
    uniformArray: (l: THREE.Vector4[]) => ({ setGroup: () => ({ element: (i: Nd): Nd => { const v = l[i.n[0]]; return nd([v.x, v.y, v.z, v.w]); } }) }),
    renderGroup: null, GLOW_LIGHTS: C.GLOW_LIGHTS, GLOW_FLASHES: C.GLOW_FLASHES, GLOW_SHAPES: C.GLOW_SHAPES,
    ...Object.fromEntries([...SRC.matchAll(/^const (\w+_VECS) = (\d+);$/gm)].map((m) => [m[1], Number(m[2])])),
    storedOf: () => nd([0.25]), eyeGlowNode: () => nd([0.5]),
    cloudSunNode: () => nd([sunThere]),
  };
  let sunThere = 1;
  const build = (src: string): Any => { const names = Object.keys(env); return new Function(...names, `${stripTypeScriptTypes(src).replace(/^export /gm, '')}\nreturn glowOver;`)(...names.map((k) => env[k])); };
  const own = SRC.slice(SRC.indexOf('/** The reads of the bake on the way'), opsAt);
  const over = build(own);
  // What the march hands it: the march's own lines, its one rule of reading the bake among them.
  const lines = (a: string, b: string): string => { const i = MARCH_TEXT.indexOf(a); assert.ok(i > 0 && MARCH_TEXT.indexOf(a, i + 1) < 0, a); return MARCH_TEXT.slice(i, MARCH_TEXT.indexOf(b, i) + b.length); };
  const READS = [['const BAKE_WINDOW = ', ';\n'], ['function bakeUniformNodes(', '\n}\n'], ['function bakeAcross(', '\n}\n'], ['function bakeDensityNodes(', '\n}\n'], ['const GLOW_SOURCE: GlowSource = {', '\n};\n']].map(([a, b]) => lines(a, b)).join('');
  const march: Record<string, Any> = { ...mk, texture3D: () => picture, BAKE_PICTURES: {}, BAKE_U, BAKE_N, BAKE_GRIDS, BAKE_D, bakePartOf, JUMP_NODE: ops, GLOW_NODE: ops };
  const handedBy = (text: string): Any => { const names = Object.keys(march); return new Function(...names, `${stripTypeScriptTypes(text)}\nreturn GLOW_SOURCE;`)(...names.map((k) => march[k])); };
  const HANDED = handedBy(READS);
  const TURN = { mul: (v: Nd): Nd => v };
  const view = (tr: number[], m: number, end: number, ndc: number[]): Any => ({ tr: nd(tr), mean: nd([m]), end: nd([end]), ndc: nd(ndc), p1: nd([1.1, 0.62, 2560, 1440]), turn: TURN, eyeY: nd([1000]), sky: nd([0.1, 0.12, 0.16]) });
  for (const [k, v] of [[BAKE_U.bk0, [0, 0, 0, 0]], [BAKE_U.bk1, [0, 0, 0, 0]], [BAKE_U.bk2, [0, 125, 500, 0]], [BAKE_U.bk3, [0, 0, 0, 1]]] as const) (k as THREE.Vector4).set(...(v as unknown as [number, number, number, number]));
  // A place of the sky is read where it stands: out of the near grid's right channel and slice, out of the far one past its window, and nought over the top, under the floor and past both.
  {
    tower = (z, x, y) => 1e-3 + 1e-8 * x + 2e-8 * z + 3e-8 * y;
    const off = (source: Any): { most: number; far: number; none: number } => {
      const at = source.bake((v: Any) => env.uniform(v).setGroup()).at;
      const R = ((s: number) => (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; })(7);
      let most = 0, far = 0, none = 0;
      for (let i = 0; i < 600; i++) {
        const w = i % 2 ? 15000 : 60000, x = (2 * R() - 1) * w, z = (2 * R() - 1) * w, y = 13000 * R() - 60;
        const got = at(nd([x, y - 1000, z]), nd([y])).n[0], past = Math.max(Math.abs(x / 125 + 0.5), Math.abs(z / 125 + 0.5)) >= BAKE_N / 2 - 1.5;
        if (y < 0 || y > 12875) { if (got !== 0) none++; continue; }
        most = Math.max(most, Math.abs(got - held(x, past ? Math.min(y, 12500) : y, z)));
        if (past) far++;
      }
      for (const q of [[70000, 3000, 0], [0, 3000, -70000], [0, 13200, 0]]) if (at(nd([q[0], q[1] - 1000, q[2]]), nd([q[1]])).n[0] !== 0) none++;
      return { most, far, none };
    };
    const got = off(HANDED);
    ok(got.most < 2e-7 && got.far > 100 && got.none === 0, `the bake is read where a place stands, near and far (${got.most.toExponential(1)} of 1e-3 off at the most, ${got.far} of the places in the far grid)`);
    const faults = [['tv.x, select(c.lessThan(1.5), tv.y, tv.z)', 'tv.x, select(c.lessThan(1.5), tv.z, tv.y)'], ['BAKE_D.nearStride, BAKE_D.nearParts', 'BAKE_D.nearStride - 5, BAKE_D.nearParts'], ['bakeAcross(fx, fz, B.bk1)', 'bakeAcross(fz, fx, B.bk1)'], ['.level(0)).w);', '.level(0)).z);']].map(([a, b]) => { assert.ok(READS.split(a).length === 2, a); return off(handedBy(READS.replace(a, b))).most; });
    ok(faults.every((m) => m > 1e-5), `(two channels changed about, a slice too far apart, the far grid turned and its channel wrong are each seen: ${faults.map((m) => m.toExponential(0)).join(', ')})`);
    tower = 0;
  }
  const G0 = C.CLOUD_GLOW;
  const clear = (): void => { G0.lights = G0.flashes = G0.shapes = 0; G0.eye.fill(0); G0.flashEye.fill(0); G.GLOW_IN.set([0, 0, 0, 0, 1, 0, SUN]); };
  // Lights alone, at three thousand pixels, against the rules over numbers (the light bake not whole yet: the trace's word is all there is).
  clear();
  G0.lights = 3;
  G0.light.set([20, -30, -160, 2, 20, -30, -160, 400, 1, 0.3, 0.1, 500, 0, 0, 1, 0.9], 0);
  G0.light.set([-60, 10, -300, 0.2, 40, 14, -300, 300, 0.2, 1, 0.3, 90, 0, 0, 1, C.ALL_ROUND], 16);
  G0.light.set([0, 900, -300, 3, 0, 900, -300, 200, 1, 1, 1, 900, 0, 0, 1, C.ALL_ROUND], 32);
  G.writeGlow(false);
  let worst = 0, lit = 0;
  for (let i = 0; i < 3000; i++) {
    const ndc = [2 * rnd() - 1, 2 * rnd() - 1], m = 5 + 900 * rnd(), tc = rnd() < 0.1 ? 1 : rnd(), end = i % 4 ? 1e9 : 600 * rnd() + 1;
    const cloud = [0.2, 0.25, 0.3, tc];
    const got = over(HANDED, view(cloud, m, end, ndc)).n;
    const d = unit([ndc[0] * 1.1, ndc[1] * 0.62, -1]);
    const s = G.slabOf(N, m, tc, end, F.thick);
    const add = [0, 0, 0];
    if (tc < 0.998) for (let k = 0; k < 3; k++) {
      const v = G.GLOW_U.lights.slice(k * 4, k * 4 + 4);
      const L = { ax: v[0].x, ay: v[0].y, az: v[0].z, half: v[0].w, bx: v[1].x, by: v[1].y, bz: v[1].z, reach: v[1].w, wx: v[3].x, wy: v[3].y, wz: v[3].z, aims: v[3].w };
      const n = G.nearOf(N, d[0], d[1], d[2], 0, s.to, L);
      if (n.near2 < L.reach * L.reach) { const x = G.lightOnOf(N, d[0], d[1], d[2], s.from, s.to, G.slabFog(N, s), L, n); add[0] += v[2].x * x; add[1] += v[2].y * x; add[2] += v[2].z * x; }
    }
    if (add[0] > 0.001) lit++;
    for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(got[k] - (cloud[k] + add[k] * 0.125)) / Math.max(0.05, cloud[k] + add[k] * 0.125));
  }
  ok(lit > 500 && worst < 2e-3, `the card's lines light three thousand pixels as the rules do, with the eye's opening taken back off (${lit} lit, ${worst.toExponential(1)} at the worst)`);
  // The card's quick ways out, by a light's cone and a shade's widest edge, leave no pixel that had anything on it: against the same lines without them.
  {
    const swaps = [['If(inCone(gl), ', 'If(float(1).greaterThan(0), '], ['If(met.greaterThan(0.5), ', 'If(COUNT.x.greaterThan(0.5), '], ['If(shaded.greaterThan(0.5), ', 'If(COUNT.z.greaterThan(0.5), '], ['If(under(gs), ', 'If(float(1).greaterThan(0), ']];
    ok(swaps.every(([a]) => own.split(a).length === 2), 'the ways out stand in the lines once each');
    const slow = build(swaps.reduce((s, [a, b]) => s.replace(a, b), own));
    const some = (n: number): number => (2 * rnd() - 1) * n;
    let off = 0, lights = 0, shades = 0;
    for (let round = 0; round < 60; round++) {
      clear();
      tower = round % 3 ? 0.004 : 0;
      const place = (m: number): number[] => { const x = 2.2 * rnd() - 1.1, y = 1.24 * rnd() - 0.62, l = m / Math.sqrt(x * x + y * y + 1); return [x * l, y * l, -l]; };
      G0.lights = 8;
      for (let i = 0; i < 8; i++) { const a = place(20 + 900 * rnd()), long = i % 2 ? 60 : 0; G0.light.set([...a, 1, a[0] + some(long), a[1] + some(long), a[2] + some(long), 20 + 200 * rnd() ** 2, 1, 0.4, 0.2, 300, 0, 0, 1, 0.9], i * 16); }
      G0.shapes = 8;
      for (let i = 0; i < 8; i++) { const a = place(60 + 700 * rnd()), h = 400 * rnd(), w = 2 + 60 * rnd() ** 2; G0.shape.set([a[0], a[1] + h, a[2], w, some(2), 0, 0, 1 + 3 * rnd(), 0, some(w), 0, w * (0.1 + 3 * rnd()), 1], i * 13); }
      G.writeGlow(true);
      for (let i = 0; i < 80; i++) {
        const v = view([0.6, 0.6, 0.6, rnd() * 0.9], 20 + 900 * rnd(), 1e9, [2 * rnd() - 1, 2 * rnd() - 1]);
        const a = over(HANDED, v).n, b = slow(HANDED, v).n;
        off = Math.max(off, Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]));
        if (b[0] > 0.602) lights++;
        if (b[2] < 0.598) shades++;
      }
    }
    ok(off === 0 && lights > 300 && shades > 150, `and no pixel is another for them (${lights} lit and ${shades} shaded of 4800, ${off} off at the most)`);
    tower = 0;
  }
  // A thin veil 300 m off, a thick cloud 2,000 m off and clear air between, on one ray: the trace's mean distance lies in that clear air.
  {
    const RHO = (z: number): number => (z < -300 && z > -425 ? 0.004 : z < -2000 ? 0.05 : 0);
    let deep = 0, gone = 0, m = 0;
    for (let t = 0.5; t < 3000; t++) { const r = RHO(-t); m += Math.exp(-deep) * r * t; gone += Math.exp(-deep) * r; deep += r; }
    m /= gone;
    const tc = Math.exp(-deep);
    const eyes = (glow: Any, at: number): number => {
      clear();
      G0.lights = 1;
      G0.light.set([0, -30, -at, 2, 0, -30, -at, 500, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
      tower = RHO;
      G.writeGlow(true);
      return (glow(HANDED, view([0, 0, 0, tc], m, 1e9, [0, 0])).n[0] / 0.125) / 400;
    };
    /** The same light summed the long way through the veil and the cloud as they stand. */
    const truly = (at: number): number => {
      let sum = 0, d = 0;
      for (let t = 0.5; t < 3000; t++) { const r = RHO(-t), d2 = (t - at) ** 2 + 900, left = Math.max(0, 1 - d2 / 250000); sum += (Math.exp(-d) * r * left * left) / (d2 + 4); d += r; }
      return sum;
    };
    const say = (at: number): string => `${(eyes(over, at) * 1e6).toFixed(1)} where ${(truly(at) * 1e6).toFixed(1)} is so`;
    ok(m > 900 && m < 1800 && tc < 1e-3, `(a veil and a cloud behind it have their one mean distance at ${m.toFixed(0)} m, in clear air)`);
    ok(eyes(over, 360) / truly(360) > 0.5 && eyes(over, 360) / truly(360) < 2, `a ship in the veil lights the veil (${say(360)}, millionths of its strength)`);
    ok(eyes(over, m) < truly(1960) * 0.02, `one in the clear air at that mean distance lights nothing there (${say(m)})`);
    ok(eyes(over, 1960) / truly(1960) > 0.4 && eyes(over, 1960) / truly(1960) < 2.5, `one before the cloud lights the cloud through the veil (${say(1960)})`);
    ok(eyes(over, 2700) < truly(1960) * 0.02, `and one deep in it does not shine through it (${say(2700)})`);
    // The veil with nothing behind it, seen from the clear air before it, and a light over its near side and over its far one.
    {
      const VEIL = (z: number): number => (z < -300 && z > -425 ? 0.004 : 0);
      const say = [300, 425].map((at) => {
        let sum = 0, d = 0, m1 = 0, g1 = 0;
        for (let t = 0.5; t < 500; t++) { const r = VEIL(-t), d2 = (t - at) ** 2 + 100, left = Math.max(0, 1 - d2 / 250000); sum += (Math.exp(-d) * r * left * left) / (d2 + 4); m1 += Math.exp(-d) * r * t; g1 += Math.exp(-d) * r; d += r; }
        clear();
        G0.lights = 1;
        G0.light.set([0, -10, -at, 2, 0, -10, -at, 500, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
        tower = VEIL;
        G.writeGlow(true);
        return over(HANDED, view([0, 0, 0, Math.exp(-d)], m1 / g1, 1e9, [0, 0])).n[0] / 0.125 / 400 / sum;
      });
      ok(say.every((x) => x > 0.35 && x < 1.6), `a thin veil alone is lit all through its depth and not as a wall at its middle (${say.map((x) => x.toFixed(2)).join(' and ')} of what is so, a light over its near side and over its far one)`);
    }
    // From inside a thin fog a far cloud's outline is not cut out of the glow round the eye: a ray that ends in the sky and one that ends in the cloud are lit alike.
    clear();
    G0.lights = 1;
    G0.light.set([0, -15, -60, 2, 0, -15, -60, 400, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
    tower = (z) => (z > -150 ? 0.004 : z < -2000 ? 0.05 : 0);
    G.writeGlow(true);
    const sky = over(HANDED, view([0, 0, 0, Math.exp(-0.6)], 72, 1e9, [0, 0])).n[0], before = over(HANDED, view([0, 0, 0, 0], 0.45 * 72 + 0.55 * 2020, 1e9, [0, 0])).n[0];
    ok(sky > 0.001 && before / sky > 0.9 && before / sky < 1.1, `with the eye in a thin fog a far cloud's outline is not cut out of the glow round it (${(before / sky).toFixed(2)} of the sky's beside it)`);
    // And in a thick one the glow is a ball round the light, whose light comes to each place and on to the eye through that cloud; a hull before it stands dark.
    const R = 0.03;
    const ball = (x: number, end: number, tc = Math.exp(-R * end)): [number, number] => {
      G0.light.set([0, 0, -30, 2, 0, 0, -30, 400, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
      tower = R;
      G.writeGlow(true);
      const got = over(HANDED, view([0, 0, 0, tc], Math.min(33, end / 2), end, [x, 0])).n[0] / 0.125 / 400;
      const d = unit([x * 1.1, 0, -1]);
      let sum = 0;
      for (let k = 0; k < 10000; k++) { const t = ((k + 0.5) / 10000) * Math.min(end, 500), off2 = (d[0] * t) ** 2 + (d[2] * t + 30) ** 2, left = Math.max(0, 1 - off2 / 160000); sum += (R * Math.exp(-F.spread * R * (t + Math.sqrt(off2))) * left * left * (Math.min(end, 500) / 10000)) / (off2 + 4); }
      return [got, sum];
    };
    const at = [0.1, 0.4, 1, 2.5].map((x) => ball(x, 1e9)), hull = ball(0.4, 26), wisp = ball(0.4, 26, 0.85);
    ok(at.every(([g, s]) => g / s > 0.6 && g / s < 1.6), `with the eye in a thick cloud its own engine's glow is a ball round it (${at.map(([g, s]) => (g / s).toFixed(2)).join(', ')} of ten thousand places' sum, 6, 24, 48 and 70 degrees off it)`);
    ok(hull[0] < at[1][0] * 0.65, `and a hull nearer than the light stands dark before it (${(hull[0] / at[1][0]).toFixed(2)} of the glow beside it)`);
    ok(Math.abs(wisp[0] / hull[0] - 0.15 / (1 - Math.exp(-R * 26))) < 0.02, `and what lies over a hull is lit only by as much as it hides it (${(wisp[0] / hull[0]).toFixed(2)} of it where the cloud hides 15 parts in 100 of the hull)`);
    tower = 0;
  }
  // The shade: sunlight alone, only where the sun comes to the cloud, and none of the sky's.
  clear();
  G0.shapes = 1;
  G0.shape.set([0, 200, -100, 6, 0, 0, 0, 1, 0, 0, 0, 9, 1]);
  C.GLOW_TUNE.shade = 1;
  const shadeAt = (glow: Any, sun: number): number[] => { sunThere = sun; G.writeGlow(true); return glow(HANDED, view([0.8, 0.8, 0.8, 0], 100, 1e9, [0, 0])).n; };
  const full = shadeAt(over, 1), under = shadeAt(over, 0), half = shadeAt(over, 0.15);
  ok(full.every((x, k) => x > [0.1, 0.12, 0.16][k] && x < 0.4) && under.every((x) => Math.abs(x - 0.8) < 1e-6), `under a ship a sunlit cloud keeps the sky's light and loses most of the sun's (0.80 to ${full.map((x) => x.toFixed(2)).join(', ')}), and one the sun does not come to, under a second deck or on its dark side, loses nothing`);
  ok(half[0] > full[0] + 0.2 && half[0] < 0.79, 'half shaded by cloud already, it loses half');
  const blind = build(own.replace(/clamp\(float\(cloudSunNode\([^;]*\), 0, 1\);/, 'float(1);'));
  ok(shadeAt(blind, 0)[0] < 0.4, "(with the bake's read taken out of the very lines a ship would shade a cloud the sun never sees: the check above sees it)");
  C.GLOW_TUNE.shade = 30;
  ok(shadeAt(over, 1).every((x, k) => x > [0.1, 0.12, 0.16][k] - 1e-6), 'and at its darkest it is never darker than a cloud with no sun on it');
  C.GLOW_TUNE.shade = C_SHADE;
  // The flash: less behind the thick of its storm; and while the bake cannot say how thick that is, no brighter than behind a great deal of it.
  clear();
  G0.flashes = 1;
  G0.flash.set([0, 0, -2000, 1500, 0.8, 0.9, 1, 4, 0.3, -1000, 6000]);
  const flashAt = (rho: number, whole: boolean, glow: Any = over): number => { tower = rho; G.writeGlow(whole); return glow(HANDED, view([0.1, 0.1, 0.1, 0], 1200, 1e9, [0, 0])).n[2] - 0.1; };
  const open = flashAt(0, true), behind = flashAt(0.05, true), blunt = flashAt(0.05, false);
  ok(open > 0.05 && behind < open * 0.35, `a tower that stands before a flash stays dark (${(behind / open).toFixed(2)} of what clear air gives)`);
  ok(blunt > 0 && blunt < behind && flashAt(0, false) === blunt, `and until the light bake is whole a flash is held back as by a great storm (${(blunt / open).toFixed(2)} of what clear air gives): the sky never goes white with it`);
  const BLIND = 'float(GLOW_FIXED.flashBlind)';
  ok(own.split(BLIND).length === 2 && flashAt(0, false, build(own.replace(BLIND, 'float(0)'))) > behind * 2, '(taken for clear air it would)');
  // Wherever in its storm it stands, its middle is as bright as its row says: what the card takes there for the height is given back.
  const middles = [-900, 0, 1500, 3500, 5900].map((y) => {
    G0.flash[1] = y;
    G.writeGlow(true);
    const [m, c, w, h] = G.GLOW_U.flashes;
    return c.z * G.flashOnOf(N, m.x, m.y, m.z, { cx: m.x, cy: m.y, cz: m.z, in: m.w, ax: w.x, ay: w.y, az: w.z, along: w.w, foot: h.x, head: h.y });
  });
  ok(middles.every((m) => Math.abs(m - 4) < 1e-9), `and at the foot of its storm or at its head it is as strong at its middle as its row says (${middles.map((m) => m.toFixed(3)).join(', ')} of 4)`);
  clear();
  ok(!C.glowWanted(), 'an empty record asks for nothing');
}

// ---------------------------------------------------------------- the ships' ellipsoids
const box = (x: number, y: number, z: number, w: number, h: number, l: number): Float32Array => {
  const p: number[] = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) p.push(x + (i * w) / 2, y + (j * h) / 2, z + (k * l) / 2);
  return Float32Array.from(p);
};
/** A made fighter with four wings on pivots: a long thin body, and wings at its rear that open a few degrees. */
function fighter(): { ship: THREE.Group; parts: SolidPart[]; open(a: number): void } {
  const ship = new THREE.Group();
  const model = new THREE.Group();
  ship.add(model);
  const pivots = [-1, 1].flatMap((side) => [-1, 1].map((up) => ({ side, up, node: new THREE.Group() })));
  for (const p of pivots) {
    p.node.userData.wingPivot = true;
    model.add(p.node);
  }
  const parts: SolidPart[] = [{ points: box(0, 0, 1, 1.6, 1.6, 12), frame: model, moving: false }, ...pivots.map((p) => ({ points: box(p.side * 3, p.up * 0.15, -3.2, 5, 0.25, 2.6), frame: p.node, moving: true }))];
  return { ship, parts, open: (a) => { for (const p of pivots) p.node.rotation.z = p.side * p.up * a; ship.updateMatrixWorld(true); } };
}
const rows = new Float64Array(C.GLOW_SHAPES * C.SHAPE_FLOATS);
{
  const f = fighter();
  f.ship.position.set(1000, 2000, -500);
  f.open(0);
  const s = shipShapeOf(f.ship, f.parts)!;
  ok(s.fit > 0.7 && Math.abs(s.long - 12) < 0.5, `three ellipsoids lie over a fighter's outline from above (${s.fit.toFixed(2)} of it, begun as ${s.way})`);
  // The same in steps, as the frame's timers take it: many small ones, and the ship may fly on between them.
  const work = shipShapeWork(f.ship, f.parts);
  let steps = 0;
  let last = work.next();
  for (; !last.done; last = work.next()) {
    steps++;
    f.ship.position.x += 5;
    f.ship.rotation.y += 0.01;
    f.ship.updateMatrixWorld(true);
  }
  ok(steps > 100 && last.value!.way === s.way && last.value!.three.every((v, i) => Math.abs(v - s.three[i]) < 1e-6 * (1 + Math.abs(v))), `worked in ${steps} steps while the ship flies on it comes to the same`);
  f.ship.position.set(1000, 2000, -500);
  f.ship.rotation.set(0, 0, 0);
  f.open(0);
  shapesInto(s, true, rows, 0);
  const made = SHAPES_MADE[0];
  const wide = (k: number, a: number): number => Math.hypot(rows[k * 13 + 3 + a], rows[k * 13 + 6 + a], rows[k * 13 + 9 + a]);
  const k3 = [0, 1, 2].slice(0, made);
  const body = k3.reduce((b, k) => (wide(k, 2) / wide(k, 0) > wide(b, 2) / wide(b, 0) ? k : b), 0);
  ok(made >= 2 && wide(body, 2) / wide(body, 0) > 1.8 && k3.some((k) => k !== body && rows[k * 13 + 2] < rows[body * 13 + 2] - 2), `a long one for its body (${(wide(body, 2) / wide(body, 0)).toFixed(1)} times as long as wide) and what is left for its wings, at its rear: a ship and no coin`);
  // Its wings opened: the ellipsoids go with them, and the body's stays.
  const high = (k: number): number => wide(k, 1);
  const was = k3.map(high);
  f.open(0.5);
  shapesInto(s, true, rows, 0);
  const now = k3.map(high);
  ok(now.some((h, k) => k !== body && h > was[k] + 0.5) && Math.abs(now[body] - was[body]) < 0.25, 'its wings opened, their ellipsoids open with them and its body stays as it was');
  // Turned and moved, the ship's ellipsoids turn and move with it.
  f.open(0);
  shapesInto(s, false, rows, 0);
  const before = [...rows.subarray(0, 12)];
  f.ship.rotation.y = Math.PI / 2;
  f.ship.position.x += 100;
  f.ship.updateMatrixWorld(true);
  shapesInto(s, false, rows, 0);
  ok(SHAPES_MADE[0] === 1 && Math.abs(rows[0] - before[0] - 100) < 2 && Math.abs(Math.hypot(rows[3], rows[6], rows[9]) - Math.hypot(before[5], before[8], before[11])) < 0.05, 'and turned a quarter and moved, the one that holds it all is as long across as it was along');
  /** An ellipsoid's own nine numbers, whichever three ways carry a ball into it: what each two of its rows come to together. */
  const spread = (k: number): number[] => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => [3, 6, 9].reduce((q, r) => q + rows[k * 13 + r + i] * rows[k * 13 + r + j], 0)));
  f.ship.rotation.y = 0;
  f.ship.updateMatrixWorld(true);
  shapesInto(s, true, rows, 0);
  const still = k3.map(spread);
  f.ship.rotation.set(0.4, 0.7, -0.3);
  f.ship.updateMatrixWorld(true);
  shapesInto(s, true, rows, 0);
  const e = f.ship.matrixWorld.elements;
  let off = 0;
  for (const k of k3) {
    const now3 = spread(k);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let want = 0;
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) want += e[u * 4 + i] * still[k][u * 3 + v] * e[v * 4 + j];
      off = Math.max(off, Math.abs(now3[i * 3 + j] - want));
    }
  }
  ok(off < 0.02, `and pitched, turned and rolled all three go round with it (${off.toExponential(1)} m² off at the most)`);
  // A wedge: three along it, wider toward the rear.
  const wedge = new THREE.Group();
  const w = shipShapeOf(wedge, [{ points: Float32Array.from([0, 0, 800, 450, -40, -800, -450, -40, -800, 300, 120, -800, -300, 120, -800]), frame: wedge, moving: false }])!;
  shapesInto(w, true, rows, 0);
  /** How wide the three are together, from above, on the line across the ship at `z`. */
  const across = (z: number): number => {
    let n = 0;
    for (let x = -600; x < 600; x += 5) for (let k = 0; k < SHAPES_MADE[0]; k++) {
      const o = k * 13;
      let a = 0, b = 0, d = 0;
      for (let q = 3; q < 12; q += 3) { a += rows[o + q] ** 2; b += rows[o + q] * rows[o + q + 2]; d += rows[o + q + 2] ** 2; }
      const u = x - rows[o], v = z - rows[o + 2];
      if ((d * u * u - 2 * b * u * v + a * v * v) / (a * d - b * b) < 1) { n++; break; }
    }
    return n * 5;
  };
  const wides = [500, 0, -550].map(across);
  ok(SHAPES_MADE[0] === 3 && w.fit > 0.72 && wides[0] > 50 && wides[0] < wides[1] * 0.75 && wides[1] < wides[2] * 0.8, `a great wedge is narrow at its nose and wide at its rear (${wides.join(', ')} m, ${w.fit.toFixed(2)} of its outline)`);
  ok(shipShapeOf(new THREE.Group(), []) === null, 'a hull with no parts has none, and lays no shade');
}

// ---------------------------------------------------------------- who is chosen
const nozzle = (carrier: THREE.Object3D, x: number, z: number, a = 0.45): Any => {
  const object = new THREE.Object3D();
  object.position.set(x, 0, z);
  object.rotation.y = Math.PI;
  carrier.add(object);
  object.updateMatrix();
  return { object, point: null, a, b: a, band: false, ends: 1, bow: 0, spike: [0, 0, 0], booster: false, seed: 0.5, side: x > 0 ? 0 : 1 };
};
function ship(id: string, x: number, y: number, z: number, level = 1): Any {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(11, 2, 12));
  group.add(hull);
  group.updateMatrixWorld(true);
  const thrust = { level, boost: 0, surge: 0, hot: 1, ill: 0, lights: new Float32Array(32).fill(1) };
  return { group, spec: { id }, engineShow: { group, nozzles: [nozzle(group, -1.5, -6), nozzle(group, 1.5, -6)], family: 'xwing', long: 12, thrust, sides: new Float32Array([1, 1]) } };
}
const bolt = (p: number[], d: number[], o: Any = {}): Any => ({ pos: new THREE.Vector3(...(p as [number, number, number])), dir: new THREE.Vector3(...(unit(d) as [number, number, number])), speed: 600, age: 0.5, lead: 0.4, fx: null, frame: null, color: 0xff4a2a, size: 1, projectile: { effect: 'x', reach: 19, pack: 'ships' }, ...o });
const see = (x: number, y: number, z: number, dt = 1 / 60): void => { R.GLOW_SEE.set([x, y, z, dt, 0, 1, 0, SUN]); };
const K = C.CLOUD_GLOW;
const strength = (): number[] => Array.from({ length: C.GLOW_LIGHTS }, (_, i) => (i < K.lights ? K.light[i * 16 + 11] : 0));
{
  // Theed at its square: its deck at 1,500 m (its lowest heaps 300 lower), a hundred bolts in the air, ships over the roofs.
  R.glowRowsNone();
  R.GLOW_BANDS.rows = Float32Array.from([1200, 2600, 0, 0, 9000, 9400, 0, 0]);
  R.GLOW_BANDS.n = 2;
  see(0, 12, 0);
  const town = [ship('a', 40, 60, 0), ship('b', -300, 300, 90), ship('c', 200, 8, 100), ship('d', 0, 700, 0)];
  const bolts = Array.from({ length: 100 }, (_, i) => bolt([Math.cos(i) * 80, 10 + (i % 20), Math.sin(i) * 80], [Math.sin(i), 0.1, Math.cos(i)], i % 2 ? {} : { projectile: null, sound: { ship: false } }));
  let on = 0;
  for (let i = 0; i < 40; i++) {
    R.glowRows(town, [], bolts);
    if (C.glowWanted() || K.lights || K.shapes) on++;
  }
  ok(on === 0, 'over a town under a high deck, with a hundred bolts in the air and four ships, nothing is asked of the clouds');
  town[3].group.position.y = 1300;
  town[3].group.updateMatrixWorld(true);
  see(0, 1290, 60);
  R.glowRows(town, [], bolts);
  ok(C.glowWanted() && K.lights === 1 && strength()[0] > 0, 'a ship climbed into the deck is a light in it at once');
  const shot = bolt([0, 1295, 0], [1, 0, 0]);
  R.glowRows(town, [], [...bolts, shot, bolt([0, 1295, 0], [1, 0, 0], { frame: {} })]);
  ok(K.lights === 2 && (K.marks[0] | K.marks[1]) & C.MARK_FAST, "a bolt beside it is one too, and a bolt inside a ship's rooms is none");
  const at = Array.from(K.owner).findIndex((_, i) => K.marks[i] & C.MARK_FAST) * 16;
  const flown = Math.hypot(K.light[at] - K.light[at + 4], K.light[at + 1] - K.light[at + 5], K.light[at + 2] - K.light[at + 6]);
  ok(Math.abs(flown - 10) < 1e-6 && K.light[at + 11] > 0, "a bolt's light is the ten metres it flew in the frame, and is whole from the first");
  ok(K.light[at + 8] === 1 && K.light[at + 9] < 0.1, 'in its own colour');
  // (The eye at 0, 1290, 60 and the bolt drawn at 0, 1295, 0: five metres up and sixty before it.)
  const middle = [0, 1, 2].map((k) => (K.light[at + k] + K.light[at + 4 + k]) / 2);
  const end = [0, 1, 2].map((k) => K.light[at + 4 + k]);
  shot.pos.x += 10;
  R.glowRows(town, [], [...bolts, shot]);
  ok(Math.hypot(middle[0], middle[1] - 5, middle[2] + 60) < 1e-6 && Math.hypot(...end.map((v, k) => v - K.light[at + k])) < 1e-6, "its middle is where the bolt is drawn, and the next frame's begins where it ended");
  // One of the game's own bolts is drawn from its place on to its tip: its light has its middle half way along.
  R.glowRowsNone();
  R.glowRows(town, [], [bolt([0, 1295, 0], [1, 0, 0], { fx: {}, lead: 19 })]);
  const drawn = Array.from(K.owner).findIndex((_, i) => K.marks[i] & C.MARK_FAST) * 16;
  ok(Math.abs((K.light[drawn] + K.light[drawn + 4]) / 2 - 9.5) < 1e-6 && Math.abs(K.light[drawn + 4] - K.light[drawn] - 10) < 1e-6, 'and a bolt drawn ahead of its place, as the game draws its own, is lit about the middle of what is drawn');
}
{
  // An engine's row: the middle of what burns, blowing backward, no wider than they lie apart, and dark when the throttle is shut.
  R.glowRowsNone();
  see(0, 1500, 0);
  const s = ship('a', 0, 1500, -50);
  for (let i = 0; i < 20; i++) R.glowRows([s], [], []);
  const l = K.light;
  ok(Math.abs(l[0]) < 1e-6 && Math.abs(l[2] + 56) < 1e-6 && l[14] < -0.99 && l[3] > 1.4 && l[3] < 1.8 && l[15] > 0.5 && l[15] <= 1, "a ship's engines are one light at the middle of their nozzles, shining backward");
  const full = l[11];
  // One of its two lit half: that one's light climbs as the nozzle's own does.
  s.engineShow.thrust.lights[1] = 0.5;
  R.glowRows([s], [], []);
  ok(Math.abs(l[11] / full - (1 + 0.5 ** ENGINE_LOOK.climbs) / 2) < 1e-9, `an engine lit half gives a cloud what its nozzle gives the eye (${(l[11] / full).toFixed(2)} of both whole)`);
  s.engineShow.thrust.lights[1] = 1;
  s.engineShow.thrust.level = ENGINE_LOOK.idle;
  R.glowRows([s], [], []);
  const idle = l[11];
  s.engineShow.thrust.level = 0;
  for (let i = 0; i < 20; i++) R.glowRows([s], [], []);
  ok(idle > 0 && idle < full * 0.3 && strength()[0] === 0, `idling they give ${(idle / full).toFixed(2)} of what they give flat out, and shut off nothing`);
}
{
  // A made dogfight: fourteen ships and up to forty bolts in a deck, the eye among them, for a minute. No light stands from nothing or goes
  // to nothing at once but a bolt just fired and a thing that is gone, and none changes hands while it burns.
  R.glowRowsNone();
  const ships = Array.from({ length: 14 }, (_, i) => ship(`s${i}`, 0, 0, 0));
  let bolts: Any[] = [];
  let pop = 0, hands = 0, full = 0, most = 0, short = 0;
  // What a ship gives flat out here, and a bolt.
  see(0, 1500, 0);
  const one = ship('flat out', 0, 1500, -50);
  for (let i = 0; i < 20; i++) R.glowRows([one], [], []);
  const flat = K.light[11], shot = R.GLOW_ROW_FIXED.shipBolt * C.GLOW_TUNE.light;
  R.glowRowsNone();
  const was = new Float64Array(8), wasWhole = new Float64Array(8).fill(1), owner = new Int32Array(8), place = new Float64Array(24);
  const dt = 1 / 60;
  for (let f = 0; f < 3600; f++) {
    const t = f * dt;
    const eye = [200 * Math.sin(t * 0.2), 1500 + 50 * Math.sin(t * 0.3), 200 * Math.cos(t * 0.2)];
    see(eye[0], eye[1], eye[2], dt);
    ships.forEach((s, i) => {
      s.group.position.set(500 * Math.sin(t * (0.1 + 0.02 * i) + i), 1500 + 100 * Math.sin(t * 0.2 + i), 500 * Math.cos(t * (0.13 + 0.01 * i) + 2 * i));
      s.group.updateMatrixWorld(true);
      s.engineShow.thrust.level = 0.6 + 0.4 * Math.sin(t + i);
    });
    bolts = bolts.filter((b) => b.age < 1.2);
    for (const b of bolts) { b.pos.addScaledVector(b.dir, b.speed * dt); b.age += dt; }
    if (f % 5 === 0) bolts.push(bolt(ships[f % 14].group.position.toArray(), [rnd() - 0.5, (rnd() - 0.5) * 0.2, rnd() - 0.5], { age: 0 }));
    R.glowRows(ships, [], bolts);
    let n = 0;
    for (let i = 0; i < 8; i++) {
      const e = i < K.lights ? K.light[i * 16 + 11] : 0;
      if (e > 0) n++;
      const x = [0, 1, 2].map((k) => (K.light[i * 16 + k] + K.light[i * 16 + 4 + k]) / 2 + eye[k]);
      const fast = !!(K.marks[i] & C.MARK_FAST), whole = fast ? shot : flat;
      if (e > 0 && owner[i] === K.owner[i]) {
        // The same light: how much of its own whole it changed by, and that it is where it was, moved on.
        pop = Math.max(pop, Math.abs(e - was[i]) / whole);
        if (Math.hypot(...x.map((v, k) => v - place[i * 3 + k])) > 14) hands++;
      } else {
        // Another's, or none: the one before it must have been all but out, and a ship's own comes in from nothing.
        short = Math.max(short, was[i] / wasWhole[i]);
        if (e > 0 && !fast) pop = Math.max(pop, e / whole);
      }
      was[i] = e;
      wasWhole[i] = whole;
      owner[i] = K.owner[i];
      place.set(x, i * 3);
    }
    if (n === 8) full++;
    most = Math.max(most, n);
  }
  ok(most === 8 && full > 1000, `fourteen ships and forty bolts leave all eight places taken in ${full} of 3,600 frames`);
  // (The quickest a light goes is what is gone from the world, in `ends` seconds: by half as much again as that at its steepest, and the last frame of it from no higher than one frame's part.)
  const last = dt / R.GLOW_ROW_FIXED.ends;
  ok(pop < 1.5 * last + 0.02 && hands === 0, `no light in them steps by more than ${(pop * 100).toFixed(0)} parts in 100 of itself in a frame, and none is handed from one to another while it burns`);
  ok(short < last * last * (3 - 2 * last) + 0.02, `a place is handed on only as its light goes out (${(short * 100).toFixed(0)} parts in 100 of it left at the most)`);
}
{
  // A volley in a deck: five ships 300 m off, and forty bolts between them and the eye, every one of them brighter there than any ship. The ships' engines keep half of the places.
  const volley = (M: typeof R): { engines: number; bolts: number; after: number } => {
    M.glowRowsNone();
    Object.assign(M.GLOW_BANDS, R.GLOW_BANDS);
    M.GLOW_SEE.set([0, 1500, 0, 1 / 60, 0, 1, 0, SUN]);
    const five = Array.from({ length: 5 }, (_, i) => ship(`v${i}`, 60 * i - 120, 1500, -300));
    const shots = Array.from({ length: 40 }, (_, i) => bolt([0, 1500, -20], [rnd() - 0.5, 0, rnd() - 0.5], { age: i * 0.03, life: 1.2 }));
    let engines = 8, fired = 0;
    const count = (): [number, number] => {
      let [e, b] = [0, 0];
      for (let i = 0; i < K.lights; i++) if (K.light[i * 16 + 11] > 0) K.marks[i] & C.MARK_FAST ? b++ : e++;
      return [e, b];
    };
    for (let f = 0; f < 240; f++) {
      // (Each fired again from beside the eye as it goes out, a bolt of its own.)
      for (let i = 0; i < 40; i++) {
        const b = shots[i];
        b.pos.addScaledVector(b.dir, 0.4);
        b.age += 1 / 60;
        if (b.age > 1.2) shots[i] = bolt([20 * rnd() - 10, 1500, -20], [rnd() - 0.5, 0, rnd() - 0.5], { age: 0 });
      }
      M.glowRows(five, [], shots);
      const [e, b] = count();
      if (f > 30) engines = Math.min(engines, e);
      fired = Math.max(fired, b);
    }
    for (let f = 0; f < 30; f++) M.glowRows(five, [], []);
    return { engines, bolts: fired, after: count()[0] };
  };
  const now = volley(R);
  ok(now.engines === 4 && now.bolts === 4 && now.after === 5, `forty bolts between the eye and five ships take ${now.bolts} of the eight places and leave ${now.engines} to the ships' engines; the shooting over, all ${now.after} have theirs`);
  R.glowRowsNone();
  const free = await withFault<typeof R>('src/sky/clouds/cloudGlowRows.ts', '  bolts: 4,\n', '  bolts: 8,\n');
  const was = volley(free);
  ok(was.engines === 0 && was.bolts > 4, `(let to all eight they would leave the ships ${was.engines})`);
  free.glowRowsNone();
}
{
  // The ships that shade: over a deck, by day, no smaller than the slider says; the four best, two of them whole.
  R.glowRowsNone();
  see(0, 2900, 0);
  const four = [0, 1, 2, 3, 4, 5].map((i) => ship(`s${i}`, i * 60, 2800, -100 * i));
  for (const s of four) s.engineShow.thrust.level = 0;
  R.glowRows(four, [], []);
  ok(K.shapes === 0, "a ship's ellipsoids are fitted off the frame, a little at a time, the first time it is over a cloud");
  // (One hull after another, so however many there are a frame waits for one stretch of the work at the most: a frame now and then until four are done, and a second after.)
  const until = performance.now() + 20_000;
  const each: number[] = [];
  while (K.shapes < 8 && performance.now() < until) {
    await new Promise((done) => setTimeout(done, 5));
    R.glowRows(four, [], []);
    if (K.shapes !== (each.at(-1) ?? 0)) each.push(K.shapes);
  }
  ok(each.join() === '3,6,7,8', `and one hull after another (${each.join(', ')} ellipsoids)`);
  await new Promise((done) => setTimeout(done, 1500));
  for (let i = 0; i < 60; i++) R.glowRows(four, [], []);
  const as = (R.glowReport().shades as { as: string }[]).map((s) => s.as);
  ok(K.shapes === C.GLOW_SHAPES && as.join() === 'three ellipsoids,three ellipsoids,one ellipsoid,one ellipsoid', `of six ships over a deck four shade it, the two best whole and two as one ellipsoid (${K.shapes} ellipsoids in all)`);
  const takes = K.shape[12], fill = R.GLOW_ROW_FIXED.shadeFill, great = 1600 / (1600 + 2 * fill);
  const laid = [1, C.GLOW_TUNE.shade].map((s) => [takes, great].map((d) => G.shadeLaid(N, d, s)));
  ok(Math.abs(takes - 12 / (12 + 2 * fill)) < 0.01 && laid[0][0] < 0.12 && laid[0][1] > 0.75 && laid[1][0] > 0.4 && laid[1][0] < 0.8 && laid[1][1] > 0.84 && laid[1][1] < 0.9, `in life the lit cloud round a fighter's shade fills it in and a great ship's is nearly whole (${laid[0].map((x) => x.toFixed(2)).join(' and ')} of the sun taken); as the slider starts the fighter's is plain too (${laid[1].map((x) => x.toFixed(2)).join(' and ')})`);
  C.GLOW_TUNE.shadeLeast = 20;
  for (let i = 0; i < 60; i++) R.glowRows(four, [], []);
  ok(K.shapes === 0, 'and none smaller than the slider asks for');
  C.GLOW_TUNE.shadeLeast = 3;
  for (const s of four) { s.group.position.y = 1000; s.group.updateMatrixWorld(true); }
  for (let i = 0; i < 60; i++) R.glowRows(four, [], []);
  ok(K.shapes === 0, 'nor a ship with no cloud under it');
  for (const s of four) { s.group.position.y = 2605; s.group.updateMatrixWorld(true); }
  for (let i = 0; i < 60; i++) { see(0, 2900, 0); R.GLOW_SEE[4] = 1; R.GLOW_SEE[5] = 0.03; R.glowRows(four, [], []); }
  ok(K.shapes === 0, 'nor any with the light at the edge of the world');
  C.glowWanted();
  const said = R.glowReport();
  ok(said.drawn === false && typeof said.why === 'string', 'the console says why nothing is drawn');
}

// ---------------------------------------------------------------- the sliders, and what binds the twin
{
  ok(C.tuneGlow({ light: 1e9, shade: -3 }).length === 0 && C.GLOW_TUNE.light === C.GLOW_RANGE.light[1] && C.GLOW_TUNE.shade === 0 && C.tuneGlow({ lihgt: 3 }).length === 1 && C.tuneGlow({ shade: 'dark' }).length === 1, 'the sliders are held to their ranges and refuse what they do not know');
  const march = text('src/sky/clouds/cloudMarch.ts');
  const from = march.indexOf('export function compositeGraph('), to = march.indexOf('\n}\n', from);
  const graph = march.slice(from, to);
  // The plain composite is the graph with every line that asks for the glow taken out: those lines are three, and stand by themselves.
  const asks = graph.split('\n').filter((l) => /glow/i.test(l));
  ok(asks.length === 3 && asks[0] === "  if (s.glow) m.name += 'Glow';" && asks[1] === '    if (s.glow) {' && /^      tr\.assign\(vec4\(glowOver\(s\.glow, \{/.test(asks[2]), 'without the glow the composite is the program it always was: nothing of it is asked for outside its own two ifs');
  ok(/const glow = CLOUD_GLOW\.wanted \? \(sheet \? this\.compSheetGlowG : this\.compGlowG\) : null;/.test(march), 'the twin is drawn only on a frame the record asks for it');
  ok((march.match(/this\.glowTwins\(\)/g) ?? []).length === 1 && /void Promise\.all\(\[\.\.\.twins\.jobs, \.\.\.this\.sheetTwins\(\), \.\.\.this\.glowTwins\(\)\]\)/.test(march) && /for \(const g of \[this\.compGlowG, this\.compSheetGlowG\]\) if \(g\) out\.push\(/.test(march), "and is built with the clouds' programs and drawn once with them behind the loading screen, never by a frame");
}

console.log(`cloudGlow: ${passed} checks passed`);
