// Ships' and bolts' light on the clouds, a ship's shade on them and a flash inside one: the rules over numbers against the sums they stand for,
// the graph's own lines run over the stand-in of TSL's nodes against those rules, the record's rows made by the game's own code for a made
// town, a made dogfight and made ships, and what binds the twin to its programs. The game's own functions and lines throughout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import { SHEET_NUM } from '../../../src/sky/clouds/cirrusSheet.ts';
import * as C from '../../../src/sky/clouds/cloudGlow.ts';
import { ASK_FLOATS, CUT, CUT_ASKS, CUT_NOW, cutView, sliceAtOf } from '../../../src/sky/clouds/cloudGlowCut.ts';
import * as G from '../../../src/sky/clouds/cloudGlowGpu.ts';
import * as R from '../../../src/sky/clouds/cloudGlowRows.ts';
import { LAID, TOWARD, drawOutline, layOutline, shipOutlineOf, shipOutlineWork, type ShipOutline } from '../../../src/sky/clouds/shipOutline.ts';
import { BAKE_D, BAKE_GRIDS, BAKE_N, bakePartOf } from '../../../src/sky/clouds/cloudBake.ts';
import { BAKE_U } from '../../../src/sky/clouds/cloudBakeGpu.ts';
import { ENGINE_LOOK } from '../../../src/vehicles/engineTune.ts';
import { atBase, stoodAt, withFault } from './atBase.ts';
import { MARCH_TEXT, Nd, marchLiteralOf, standInMakers } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let passed = 0;
function ok(cond: unknown, what: string): void {
  assert.ok(cond, what);
  passed++;
}
const text = (p: string): string => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rnd = ((s: number) => (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; })(20261226);
const N = SHEET_NUM;
const F = G.GLOW_FIXED;
const C_SHADE = C.GLOW_TUNE.shade;
const unit = (v: number[]): number[] => { const l = Math.hypot(...v); return v.map((x) => x / l); };

// ---------------------------------------------------------------- a ship's shade
const SUN = 0.00465;
const PIC = C.OUTLINE.across * C.OUTLINE.up;
/** One filtered read of the pictures in a place of the record, as the card makes it: as they stand now, or as they stand at each read (`live`). */
function readOf(place = 0, live = false): (x: number, y: number) => number {
  const W = C.OUTLINE.across, its = C.CLOUD_GLOW.outlines.subarray(place * PIC, (place + 1) * PIC), had = live ? its : its.slice();
  return (x, y) => {
    const [a, b] = [x - 0.5, y - 0.5], [i, j] = [Math.floor(a), Math.floor(b)], [u, v] = [a - i, b - j];
    assert.ok(i >= 0 && j >= 0 && i < W && j < C.OUTLINE.up, `a read outside the pictures: ${x}, ${y}`);
    const at = (p: number, q: number): number => (p < W && q < C.OUTLINE.up ? THREE.DataUtils.fromHalfFloat(had[q * W + p]) : 0);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
/** A ship of some pieces, each what it hangs from and its geometry, standing somewhere in the world; the pieces' plain triangles come back for the truth. */
function made(...pieces: [THREE.BufferGeometry, THREE.Object3D?][]): { ship: THREE.Group; model: THREE.Group; tris: () => number[] } {
  const ship = new THREE.Group(), model = new THREE.Group();
  ship.add(model);
  for (const [geometry, on] of pieces) {
    if (on && on.parent === null) model.add(on);
    (on ?? model).add(new THREE.Mesh(geometry));
  }
  ship.position.set(4000, 2000, -3000);
  ship.updateMatrixWorld(true);
  return { ship, model, tris: () => {
    const out: number[] = [], v = new THREE.Vector3();
    ship.updateMatrixWorld(true);
    ship.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (!g) return; const at = g.getAttribute('position'), n = g.index?.count ?? at.count; for (let i = 0; i < n; i++) out.push(...v.fromBufferAttribute(at, g.index?.getX(i) ?? i).applyMatrix4(o.matrixWorld).toArray()); });
    return out;
  } };
}
const solidBox = (x: number, y: number, z: number, w: number, h: number, l: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
/** The rules' own row of a ship laid down for a light's way (its pictures drawn first, unless `kept`), and its shade `t` metres behind its middle, `a` across and `b` up the pictures' own plane. */
function shadeOf(o: ShipOutline, light: number[], kept = false, fast = 0.01): { S: G.GlowShape<number>; at: (a: number, t: number, b: number) => number; place: (a: number, t: number, b: number) => number[]; off: number } {
  TOWARD.set(light);
  if (!kept) drawOutline(o, C.CLOUD_GLOW.outlines, 0);
  layOutline(o);
  const [cx, cy, cz, ux, uy, uz, vx, vy, vz, off] = LAID, read = readOf(), n = o.texel;
  const S = { cx, cy, cz, dark: 1 / (1 - Math.exp(-fast)), ux, uy, uz, texel: n, vx, vy, vz, fast };
  // (Two ways square to the light, a metre each.)
  const side = Math.hypot(light[0], light[2]), U = side > 1e-4 ? [light[2] / side, 0, -light[0] / side] : [1, 0, 0], V = [light[1] * U[2], light[2] * U[0] - light[0] * U[2], -light[1] * U[0]];
  const m = new THREE.Vector3(...(Array.from(o.mid) as [number, number, number])).applyMatrix4(o.riders[0].matrixWorld).toArray();
  const place = (a: number, t: number, b: number): number[] => [0, 1, 2].map((k) => m[k] + U[k] * a + V[k] * b - light[k] * t);
  return { S, place, off, at: (a, t, b) => { const q = place(a, t, b); return G.shadeOnOf(N, q[0], q[1], q[2], light[0], light[1], light[2], SUN, 0, S, read); } };
}
/** Whether the light is held back at `a` across and `b` up that plane, by the ship's own triangles: a fine picture of them. */
function trueOf(tris: number[], o: ShipOutline, light: number[], size: number, n = 800): (a: number, b: number) => boolean {
  const { place } = shadeOf(o, light, true), m = place(0, 0, 0), [U, V] = [place(1, 0, 0), place(0, 0, 1)].map((q) => q.map((x, k) => x - m[k]));
  const p2: number[] = [];
  for (let i = 0; i < tris.length; i += 3) for (const W of [U, V]) p2.push(((tris[i] - m[0]) * W[0] + (tris[i + 1] - m[1]) * W[1] + (tris[i + 2] - m[2]) * W[2]) * (n / size) + n / 2);
  const pic = new Uint8Array(n * n);
  for (let i = 0; i < p2.length; i += 6) {
    const [ax, ay, bx, by, qx, qy] = p2.slice(i, i + 6), turn = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
    if (Math.abs(turn) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, qy))); y < Math.min(n, Math.max(ay, by, qy)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, qx))); x < Math.min(n, Math.max(ax, bx, qx)); x++) {
      const [s, r] = [x + 0.5, y + 0.5], u = ((bx - ax) * (r - ay) - (by - ay) * (s - ax)) / turn, v = ((qx - bx) * (r - by) - (qy - by) * (s - bx)) / turn, w = ((ax - qx) * (r - qy) - (ay - qy) * (s - qx)) / turn;
      if (u >= 0 && v >= 0 && w >= 0) pic[y * n + x] = 1;
    }
  }
  return (a, b) => { const x = Math.floor((a / size) * n + n / 2), y = Math.floor((b / size) * n + n / 2); return x >= 0 && y >= 0 && x < n && y < n && pic[y * n + x] > 0; };
}
{
  const slab = made([solidBox(0, 0, 0, 8, 2, 14)]);
  const o = shipOutlineOf(slab.ship, slab.model)!, { at } = shadeOf(o, [0, 1, 0]);
  ok(at(0, 40, 0) > 0.95 && at(0, -40, 0) === 0 && at(12, 40, 0) === 0 && at(0, 0, 0) === 0, 'a ship shades what is behind it and nothing before it, beside it or at its own middle');
  ok(at(0, 200, 0) > 0.95 && at(0, 6000, 0) < 0.12 && at(0, 60000, 0) < 0.002, `its shade is whole behind it, and gone where the sun's own width has passed round it (${[40, 200, 1000, 6000].map((t) => at(0, t, 0).toFixed(2)).join(', ')} of it 40, 200, 1,000 and 6,000 m behind)`);
  // In the cloud the ship itself is in there is none: whole from sixty metres behind it, none from a quarter of that in, no step between; a great ship's hull reaches farther than that.
  {
    const { S, place } = shadeOf(o, [0, 1, 0]), read = readOf(), from = C.GLOW_TUNE.shadeFrom;
    const of = (t: number, far = from): number => { const q = place(0, t, 0); return G.shadeOnOf(N, q[0], q[1], q[2], 0, 1, 0, SUN, far, S, read); };
    let step = 0, last = 0;
    for (let t = 0; t < 90; t += 0.25) { const v = of(t); step = Math.max(step, Math.abs(v - last)); last = v; }
    ok(from === 60 && of(10) === 0 && of(15) < 1e-6 && of(25) < 0.2 && of(50) > 0.8 && of(60) === of(60, 0) && of(200) === of(200, 0) && step < 0.01, `a ship lays no shade on the cloud it is in, and its whole shade on a deck ${from} m under it (${[10, 25, 50, 60].map((t) => of(t).toFixed(2)).join(', ')} of it 10, 25, 50 and 60 m behind)`);
    ok(of(10, 0) > 0.9, '(the dial at nought keeps it there, as it was)');
  }
  // What it takes from the whole deck does not grow with the distance: spread wider, and as much thinner. (Past its softest picture, six kilometres for one so small, where it is a twentieth and less, it only thins.)
  const taken = (t: number): number => {
    const e = 12 + 3 * SUN * t, k = 160;
    let sum = 0;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) sum += at((((i + 0.5) / k) * 2 - 1) * e, t, (((j + 0.5) / k) * 2 - 1) * e);
    return (sum * (2 * e) * (2 * e)) / (k * k);
  };
  const near = taken(60), far = taken(1500), farthest = taken(5000);
  ok(Math.abs(near / 112 - 1) < 0.12 && Math.abs(far / near - 1) < 0.05 && Math.abs(farthest / near - 1) < 0.1 && taken(9000) < far, `however far down it falls it takes the same light in all (${near.toFixed(0)} m² of it from 60 m, ${far.toFixed(0)} from 1,500 and ${farthest.toFixed(0)} from 5,000; the ship's outline is 112)`);
  // Its edge: as wide as the sun's own width makes it, wherever that is wider than the picture's own grain; and across it, and down behind the ship, no step.
  const wide = made([solidBox(0, 0, 0, 60, 2, 60)]), w = shipOutlineOf(wide.ship, wide.model)!, edge = shadeOf(w, [0, 1, 0]).at;
  const spread = (t: number): number => { let [s, m, q] = [0, 0, 0]; const n = 600, [a, b] = [0, 60]; for (let i = 0; i < n; i++) { const x = a + ((i + 0.5) / n) * (b - a), d = edge(x - (b - a) / n / 2, t, 0) - edge(x + (b - a) / n / 2, t, 0); s += d; m += d * x; q += d * x * x; } return Math.sqrt(q / s - (m / s) ** 2); };
  const said = [400, 600, 900, 1500, 2200].map((t) => { const real = (F.shadeEdge + t * SUN) / 2; return spread(t) / Math.sqrt(real * real); });
  ok(said.every((x) => x > 0.93 && x < 1.12), `its edge is as wide as the sun's own width makes it (${said.map((x) => x.toFixed(2)).join(', ')} of that, 400 to 2,200 m behind)`);
  // And it lies where the hull's own does, not a part of a texel outside it, however the hull is turned under the light.
  const over = [0, 0.3, 0.785, 1.2].map((turn) => {
    wide.ship.rotation.y = turn;
    wide.ship.updateMatrixWorld(true);
    const { at: of } = shadeOf(w, [0, 1, 0]), k = 360, e = 60;
    let sum = 0;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) sum += of((((i + 0.5) / k) * 2 - 1) * e, 60, (((j + 0.5) / k) * 2 - 1) * e);
    return (Math.sqrt((sum * 4 * e * e) / (k * k)) - 60) / 2 / w.texel;
  });
  wide.ship.rotation.y = 0;
  wide.ship.updateMatrixWorld(true);
  shadeOf(w, [0, 1, 0]);
  ok(over.every((x) => Math.abs(x) < 0.2), `and lies where the hull's own edge does, however it is turned (${over.map((x) => x.toFixed(2)).join(', ')} of a texel outside it)`);
  let bend = 0, step = 0;
  for (const t of [30, 100, 300, 700, 1500, 4000]) {
    // (A place is a fiftieth of a texel on from the one before it; the edge of the softness there is some texels wide.)
    let a = Number.NaN, b = Number.NaN;
    for (let i = 0; i < 1500; i++) { const x = 24 + i * w.texel * 0.02, v = edge(x, t, 3); if (i > 1) bend = Math.max(bend, Math.abs(v - 2 * b + a)); [a, b] = [b, v]; }
  }
  for (const [x, z] of [[29.2, 0], [30.5, 30.2], [33, 5]]) { let a = Number.NaN; for (let t = 60; t < 60000; t *= 1.0005) { const v = edge(x, t, z); if (t > 60) step = Math.max(step, Math.abs(v - a)); a = v; } }
  ok(bend < 4e-4 && step < 8e-4, `with no corner and no texel in it (${bend.toExponential(1)} the sharpest bend over a fiftieth of a texel), and down behind the ship it widens with no step (${step.toExponential(1)} the most in a two thousandth of the way)`);
  // (One plain read a picture, and no mixing of the two, would show its texels: the checks above see it.)
  const plain = await withFault<typeof G>('src/sky/clouds/cloudGlowGpu.ts', 'return o.mix(o.mix(read(x0, y0), read(x1, y0), a.share), o.mix(read(x0, y1), read(x1, y1), a.share), b.share);', 'return read(o.add(held(x), from), o.add(held(y), o.k(0.5)));');
  const { S, place } = shadeOf(w, [0, 1, 0]), read = readOf();
  let corner = 0;
  { let a = Number.NaN, b = Number.NaN; for (let i = 0; i < 1500; i++) { const q = place(24 + i * w.texel * 0.02, 30, 3), v = plain.shadeOnOf(N, q[0], q[1], q[2], 0, 1, 0, SUN, 0, S, read); if (i > 1) corner = Math.max(corner, Math.abs(v - 2 * b + a)); [a, b] = [b, v]; } }
  ok(corner > bend * 5, `(read by one tap its texels would show: a bend of ${corner.toExponential(1)})`);
  // How dark: what a great ship loses the sun by goes with how much of the sun is hidden, or nearly: its edge lies where the ship's own does.
  const dark = shadeOf(w, [0, 1, 0], false, R.GLOW_ROW_FIXED.shadeFast).at, half = (f: (x: number) => number): number => { let [a, b] = [0, 80]; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) > f(0) / 2) a = m; else b = m; } return a; };
  const lies = [100, 1000].map((t) => half((x) => dark(x, t, 0))), was = half((x) => 1 - Math.pow(Math.max(1 - 0.955 * edge(x, 1000, 0), 1e-4), 14));
  ok(lies.every((x) => Math.abs(x - 30) < 1.8) && was > 34, `and the edge of its shade lies where the ship's own does (${lies.map((x) => x.toFixed(1)).join(' and ')} m from its middle 100 and 1,000 m behind, of 30; by the dial's whole power it would lie at ${was.toFixed(1)})`);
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
  P.equal = function (o: Any): Nd { return this.test(o, (a: number, b: number) => a === b); };
  /** Where a compute's own store of a picture's place goes. */
  let put: (at: number[], v: number[]) => void = () => {};
  /** The thread a compute runs. */
  const thread = nd([0]);
  Object.assign(mk, {
    If, exp: each(Math.exp), sqrt: each(Math.sqrt), atan: each(Math.atan), tan: each(Math.tan),
    normalize: (a: Nd): Nd => a.div(mk.length(a)),
    dot: (a: Nd, b: Nd): Nd => nd([a.n.reduce((s, x, i) => s + x * b.n[i], 0)]),
    ivec3: mk.vec3,
    Fn: (body: () => void) => () => ({ computeKernel: () => ({ at: (i: number): void => { thread.n = [i]; body(); } }) }),
    array: (type: string, n: number) => ({ toVar: () => { const l = Array.from({ length: n }, () => nd(type === 'float' ? [0] : [0, 0, 0, 0])); return { element: (i: Nd): Nd => l[i.n[0]] }; } }),
    storageTexture3D: (_t: Any, at: Nd, v: Nd) => ({ toWriteOnly: () => ({ toStack: () => put(at.n, v.n) }) }),
    instanceIndex: thread,
  });
  const NAMES = ['float', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'select', 'exp', 'sqrt'];
  const SRC = text('src/sky/clouds/cloudGlowGpu.ts');
  const ops: Any = new Function(...NAMES, `const SHAPE_NODE = ${marchLiteralOf('SHAPE_NODE')};\nconst JUMP_NODE = ${marchLiteralOf('JUMP_NODE')};\nreturn { ...JUMP_NODE, ...${marchLiteralOf('LIGHT_NODE')} };`)(...NAMES.map((k) => mk[k]));
  ok(MARCH_TEXT.includes('export const SHEET_NODE: SheetOps<Any> = { ...JUMP_NODE, ...LIGHT_NODE };'), "the light's operations over nodes are the high clouds' sheet's own");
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
  const TURN = { mul: (v: Nd): Nd => v };
  const env: Record<string, Any> = {
    ...mk,
    ...Object.fromEntries(['nearOf', 'shadeOnOf', 'flashOnOf', 'ballPlaceOf', 'ballAtOf', 'roundTapsOf', 'GLOW_U', 'GLOW_FIXED', 'GLOW_GRID', 'GLOW_BALL'].map((k) => [k, (G as Any)[k]])),
    CUT, sliceAtOf,
    uniform: (v: Any) => ({ setGroup: () => (v.isMatrix3 ? TURN : nd([v.x, v.y, v.z, v.w])) }),
    uniformArray: (l: THREE.Vector4[]) => ({ setGroup: () => ({ element: (i: Nd): Nd => { const v = l[i.n[0]]; return nd([v.x, v.y, v.z, v.w]); } }) }),
    renderGroup: null, GLOW_LIGHTS: C.GLOW_LIGHTS, GLOW_SHIPS: C.GLOW_SHIPS, OUTLINE: C.OUTLINE, CLOUD_GLOW: C.CLOUD_GLOW, THREE,
    texture: (t: THREE.DataArrayTexture) => { assert.ok(t.image.data === C.CLOUD_GLOW.outlines && t.image.depth === C.GLOW_SHIPS); return { sample: (uv: Nd) => ({ depth: (i: Nd) => ({ level: () => nd([readOf(i.n[0], true)(uv.n[0] * C.OUTLINE.across, uv.n[1] * C.OUTLINE.up)]) }) }) }; },
    ...Object.fromEntries([...SRC.matchAll(/^const (\w+_VECS) = (\d+);$/gm)].map((m) => [m[1], Number(m[2])])),
    storedOf: () => nd([0.25]), eyeGlowNode: () => nd([0.5]),
    cloudSunNode: () => nd([sunThere]),
  };
  let sunThere = 1;
  const make = (src: string, back: string, more: Record<string, Any> = {}): Any => { const all = { ...env, ...more }, names = Object.keys(all); return new Function(...names, `${stripTypeScriptTypes(src).replace(/^export /gm, '')}\nreturn ${back};`)(...names.map((k) => all[k])); };
  const build = (src: string): Any => make(src, 'glowOver');
  const own = SRC.slice(SRC.indexOf("/** The frame's rows as a program reads them"));
  const over = build(own);
  // The grid of the view and the flash's ball: the computes' own lines, run for the columns and the cells a read asks for, their pictures held in the half floats the card
  // holds them in and read between as it reads them.
  const halved = (v: number[]): number[] => v.map((x) => THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(Math.min(x, 65504))));
  const GRID_SRC = text('src/sky/clouds/cloudGlowGrid.ts');
  const { across: GA, up: GU } = G.GLOW_GRID;
  const DEEP = CUT.most + 1;
  /** Everything of `cloudGlowGrid.ts` below its pictures' making, over the stand-in; `source` is what it is handed. */
  const gridOf = (source: () => Any, src = GRID_SRC): Any => {
    const kept = [new Map<number, number[]>(), new Map<number, number[]>()];
    const texture3D = (t: Any): Any => {
      const its = kept[t.deep === DEEP ? 0 : 1];
      const [a, b, c] = [t.across, t.up, t.deep];
      const texel = (i: number, j: number, k: number): number[] => {
        const key = (k * b + j) * a + i;
        let v = its.get(key);
        if (!v) {
          // (The ball's cells are asked for in the middle of a column's own run.)
          const was = put;
          put =(at, x) => { its.set((at[2] * b + at[1]) * a + at[0], halved(x)); };
          (its === kept[0] ? grid : ball).at(its === kept[0] ? j * a + i : key);
          put = was;
          v = its.get(key)!;
        }
        return v;
      };
      return { sample: (at: Nd) => ({ level: () => {
        const at3 = [a, b, c].map((n, k) => Math.min(Math.max(at.n[k] * n - 0.5, 0), n - 1));
        const lo = at3.map((x, k) => Math.min(Math.floor(x), [a, b, c][k] - 1)), f = at3.map((x, k) => x - lo[k]);
        const out = [0, 0, 0, 0];
        for (let n = 0; n < 8; n++) {
          const d = [n & 1, (n >> 1) & 1, n >> 2], w = d.reduce((p, x, k) => p * (x ? f[k] : 1 - f[k]), 1);
          if (w <= 0) continue;
          const v = texel(lo[0] + d[0], lo[1] + d[1], lo[2] + d[2]);
          for (let k = 0; k < 4; k++) out[k] += w * v[k];
        }
        return nd(out);
      } }) };
    };
    const M = make(src.slice(src.indexOf('/** The places a column keeps')), '{ glowGridNodes, glowBallCompute, glowGridCompute, GLOW_PICTURES, GLOW_DISPATCH }', { picture: (across: number, up: number, deep: number, name: string) => ({ across, up, deep, name }), texture3D, ...make(own, '{ glowRowNodes, coneMeets }') });
    const U = { p0: new THREE.Vector4(0, 0, 1000, 0), p1: new THREE.Vector4(1.1, 0.62, 2560, 1440), turn: new THREE.Matrix3() };
    const ball = M.glowBallCompute(source(), U), grid = M.glowGridCompute(source(), U);
    return { ...M, fresh: () => { kept[0].clear(); kept[1].clear(); }, column: (i: number, j: number): number[][] => { texture3D(M.GLOW_PICTURES.grid).sample(nd([(i + 0.5) / GA, (j + 0.5) / GU, 0])).level(); return Array.from({ length: CUT_NOW.slices + 1 }, (_, k) => kept[0].get((k * GU + j) * GA + i)!); } };
  };
  // What the march hands it: the march's own lines, its one rule of reading the bake among them.
  const lines = (a: string, b: string): string => { const i = MARCH_TEXT.indexOf(a); assert.ok(i > 0 && MARCH_TEXT.indexOf(a, i + 1) < 0, a); return MARCH_TEXT.slice(i, MARCH_TEXT.indexOf(b, i) + b.length); };
  const READS = [['const BAKE_WINDOW = ', ';\n'], ['function bakeUniformNodes(', '\n}\n'], ['function bakeAcross(', '\n}\n'], ['function bakeDensityNodes(', '\n}\n'], ['const GLOW_SOURCE: GlowSource = {', '\n};\n']].map(([a, b]) => lines(a, b)).join('');
  const march: Record<string, Any> = { ...mk, texture3D: () => picture, BAKE_PICTURES: {}, BAKE_U, BAKE_N, BAKE_GRIDS, BAKE_D, bakePartOf, JUMP_NODE: ops, SHEET_NODE: ops, roundTapsOf: G.roundTapsOf, outlineNodes: make(own, 'outlineNodes'), glowGridNodes: (o: Any) => (quick ? NEAR : FULL).glowGridNodes(o) };
  const handedBy = (text: string): Any => { const names = Object.keys(march); return new Function(...names, `${stripTypeScriptTypes(text)}\nreturn GLOW_SOURCE;`)(...names.map((k) => march[k])); };
  const HANDED = handedBy(READS);
  /** The same with the bake's own read taken straight from the field it holds, for the many reads the grid's computes make (that read is held to the field by itself, below). */
  const straight = (q: Nd, y: Nd): Nd => nd([held(q.n[0], y.n[0], q.n[2])]);
  const QUICK = { ...HANDED, bake: () => ({ at: straight, round: straight, /* (asked for by the lines out of git alone) */ cell: nd([125]) }) };
  const FULL = gridOf(() => HANDED), NEAR = gridOf(() => QUICK);
  let quick = true;
  /** The frame's numbers written, and the grid with them: the bake able to say where there is cloud, and the light all in, or not. */
  const write = (whole = true): void => { G.writeGlow(); G.glowStands(whole); FULL.fresh(); NEAR.fresh(); };
  /** What the trace says of the field on a ray: how much gets through, and the one mean distance of all of it. */
  const traceOf = (ndc: number[], end = 60000, step = 5): [number, number] => {
    const d = unit([ndc[0] * 1.1, ndc[1] * 0.62, -1]);
    let through = 1, sum = 0, gone = 0;
    for (let t = step / 2; t < end && through > 1e-5; t += step) { const part = through * (1 - Math.exp(-held(d[0] * t, 1000 + d[1] * t, d[2] * t) * step)); sum += part * t; gone += part; through -= part; }
    return [through, gone > 1e-9 ? sum / gone : 1];
  };
  const view = (tr: number[], m: number, end: number, ndc: number[]): Any => ({ tr: nd(tr), mean: nd([m]), end: nd([end]), ndc: nd(ndc), p1: nd([1.1, 0.62, 2560, 1440]), turn: TURN, eyeY: nd([1000]), sky: nd([0.1, 0.12, 0.16]) });
  for (const [k, v] of [[BAKE_U.bk0, [0, 0, 0, 0]], [BAKE_U.bk1, [0, 0, 0, 0]], [BAKE_U.bk2, [0, 125, 500, 0]], [BAKE_U.bk3, [0, 0, 0, 1]]] as const) (k as THREE.Vector4).set(...(v as unknown as [number, number, number, number]));
  // A place of the sky is read where it stands: out of the near grid's right channel and slice, out of the far one past its window, and nought over the top, under the floor and past both.
  {
    tower = (z, x, y) => 1e-3 + 1e-8 * x + 2e-8 * z + 3e-8 * y;
    let R = Math.random;
    const off = (source: Any): { most: number; far: number; none: number } => {
      const at = source.bake((v: Any) => env.uniform(v).setGroup()).at;
      R = ((s: number) => (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; })(7);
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
    const faults = [['tv.x, select(c.lessThan(1.5), tv.y, tv.z)', 'tv.x, select(c.lessThan(1.5), tv.z, tv.y)'], ['BAKE_D.nearStride, BAKE_D.nearParts', 'BAKE_D.nearStride - 5, BAKE_D.nearParts'], ['bakeAcross(ax, az, B.bk1)', 'bakeAcross(az, ax, B.bk1)'], ['.level(0)).w;', '.level(0)).z;']].map(([a, b]) => { assert.ok(READS.split(a).length === 2, a); return off(handedBy(READS.replace(a, b))).most; });
    ok(faults.every((m) => m > 1e-5), `(two channels changed about, a slice too far apart, the far grid turned and its channel wrong are each seen: ${faults.map((m) => m.toExponential(0)).join(', ')})`);
    // Rounded, for the grid of the view: one cell of cloud alone in the far grid is a round heap of it (a cubic B-spline's), where the plain read makes an eight-cornered one; and what is
    // even or goes evenly up stays what it was.
    const hat = (x: number): number => Math.max(0, 1 - Math.abs(x)), spline = (x: number): number => { const a = Math.abs(x); return a < 1 ? 2 / 3 - a * a * (1 - a / 2) : a < 2 ? (2 - a) ** 3 / 6 : 0; };
    const bake = HANDED.bake((v: Any) => env.uniform(v).setGroup()), [X, Y, Z] = [40000, 6000, -30000];
    const both = (dx: number, dy: number, dz: number): [number, number] => { const q = nd([X + dx * 500, Y - 1000 + dy * 500, Z + dz * 500]), y = nd([Y + dy * 500]); return [bake.round(q, y).n[0], bake.at(q, y).n[0]]; };
    tower = (z, x, y) => hat((x - X) / 500) * hat((y - Y) / 500) * hat((z - Z) / 500);
    let apart = 0;
    const places = Array.from({ length: 400 }, () => [0, 1, 2].map(() => 4.4 * R() - 2.2));
    for (const [a, b, c] of places) {
      // (The stand-in's picture is asked at two places a way and is a hat between cells: a tap between two cells is the two cells' mean by the place, as the card's is.)
      apart = Math.max(apart, Math.abs(both(a, b, c)[0] - spline(a) * spline(b) * spline(c)));
    }
    const straight = both(1, 0, 0), corner = both(Math.SQRT1_2, Math.SQRT1_2, 0);
    tower = (z, x, y) => 1e-3 + 1e-8 * x + 2e-8 * z + 3e-8 * y;
    const even = Math.max(...places.map(([a, b, c]) => { const [r, p] = both(a, b, c); return Math.abs(r - p); }));
    ok(apart < 1e-5 && even < 1e-9 && corner[0] / straight[0] < 1.5 && corner[1] > 0.08 && straight[1] < 1e-9, `rounded, a cell's cloud alone is a round heap (as thick a cell off along its side as over its corner, to ${(corner[0] / straight[0]).toFixed(2)}; read plainly, nought and ${corner[1].toFixed(2)}), and what goes evenly up is what it was`);
    const near = [0, 1, 2].map((k) => { const q = nd([900 * k, 3000 - 1000, -4000]); return Math.abs(bake.round(q, nd([3000])).n[0] - bake.at(q, nd([3000])).n[0]); });
    ok(near.every((d) => d === 0), '(the near grid, whose cells are a quarter as wide, is read plainly either way)');
    tower = 0;
  }
  const G0 = C.CLOUD_GLOW;
  const clear = (): void => { G0.lights = G0.flashes = G0.shapes = 0; G0.eye.fill(0); G0.flashEye.fill(0); G.GLOW_IN.set([0, 0, 0, 0, 1, 0, SUN, 1]); };
  // ---- the grid's own measures: its slices out from the eye and back, and the ball's cells there and back
  {
    /** One to eight lights somewhere, and a flash as well where `flash`. */
    const strew = (flash: boolean): void => {
      clear();
      G0.lights = 1 + Math.floor(8 * rnd());
      for (let i = 0; i < G0.lights; i++) {
        const at = [40000 * (rnd() - 0.5) ** 3, 4000 * (rnd() - 0.5), -40000 * rnd() ** 4];
        G0.light.set([...at, 2, ...at, 100 + 3000 * rnd() ** 3, 1, 1, 1, 100, 0, 0, 1, 0.9], i * 16);
      }
      if (flash) { G0.flashes = 1; G0.flash.set([40000 * (rnd() - 0.5), 2000, -40000 * rnd(), 1000 + 6000 * rnd(), 1, 1, 1, 4, rnd(), -900, 6000]); }
    };
    let back = 0, order = 0, coarse = 0, drawn = 0, sum = 0, lit = 0;
    for (let i = 0; i < 400; i++) {
      strew(i % 2 > 0);
      G.writeGlow();
      const { slices: n, begins: b, litAt } = CUT_NOW, rows = G.GLOW_U.cut;
      if (b[0] !== 0 || b[n] !== CUT.end || n > CUT.most || G.GLOW_U.how.x !== n) order++;
      for (let s = 0; s < n; s++) if (!(b[s + 1] > b[s]) || rows[s].x !== b[s] || rows[s].y !== b[s + 1]) order++;
      for (let k = 0; k < 50; k++) {
        const t = CUT.end * rnd() ** 4, at = sliceAtOf(N, t, n, (s) => ({ from: b[s], to: b[s + 1] })), s = Math.min(Math.floor(at), n - 1);
        back = Math.max(back, Math.abs(b[s] + (at - s) * (b[s + 1] - b[s]) - t) / (1 + t));
      }
      lit = Math.max(lit, Math.abs(litAt - sliceAtOf(N, CUT_NOW.lit, n, (s) => ({ from: b[s], to: b[s + 1] }))));
      // No slice is longer in its looks than any light asks at the slice's middle, wherever that light reaches: but where all is drawn out to have room, by no more than that may be.
      let most = 0;
      for (let k = 0; k < CUT_ASKS.count; k++) {
        const [at, reach, finest, grows] = CUT_ASKS.rows.subarray(k * ASK_FLOATS, (k + 1) * ASK_FLOATS);
        for (let s = 0; s < n - 1; s++) { const mid = (b[s] + b[s + 1]) / 2, by = Math.abs(mid - at); if (by < reach) most = Math.max(most, (b[s + 1] - b[s]) / CUT.looks / (finest + grows * by)); }
      }
      // (Drawn out they come to a slice or two under the most.)
      if (n < CUT.most - 4 ? most > 1 + 1e-9 : most > CUT.drawn) coarse++;
      if (most > 1 + 1e-9) { drawn++; sum = Math.max(sum, most); }
    }
    ok(order === 0 && back < 1e-9 && lit < 1e-9, `the grid's slices go from the eye to the bake's end one after another wherever the lights stand, and a place is found again in the slice it lies in (${back.toExponential(1)} off at the most)`);
    ok(coarse === 0, `none is deeper than any of the lights asks where that one shines, however many others there are and however far off (${drawn} of 400 skies ask for more slices than there are, and have them ${sum.toFixed(2)} times as deep at the most)`);
    // As a flash comes from far off and a ship flies past, every slice's end slides, and none jumps.
    const slides = (by: number): number => {
      let most = 0;
      const was = new Float64Array(CUT.most + 1);
      for (let t = 0; t < 4000; t += by) {
        clear();
        G0.lights = 2;
        G0.light.set([0, 0, -300, 2, 0, 0, -300, 300, 1, 1, 1, 100, 0, 0, 1, 0.9], 0);
        G0.light.set([0, 20, 2000 - t, 2, 0, 20, 2000 - t, 300, 1, 1, 1, 100, 0, 0, 1, 0.9], 16);
        G0.flashes = 1;
        G0.flash.set([0, 2000, -45000 + 10 * t, 5000, 1, 1, 1, 4, 0.3, -900, 6000]);
        G.writeGlow();
        for (let s = 0; s <= CUT.most; s++) {
          const to = s < CUT_NOW.slices ? CUT_NOW.begins[s] : CUT.end;
          if (t > 0) most = Math.max(most, Math.abs(to - was[s]) / (to + 100));
          was[s] = to;
        }
      }
      return most;
    };
    const [wide, small] = [slides(1), slides(0.1)];
    ok(wide < 0.08 && small < 0.2 * wide, `and as a flash and a ship go by, no slice's end jumps (it goes ${(wide * 100).toFixed(1)} parts in 100 of how far off it is at the most for ten metres of the one and one of the other, and ${(small * 100).toFixed(2)} for a tenth of that)`);
    CUT_ASKS.count = 0;
    cutView();
    ok(CUT_NOW.slices < CUT.most / 2 && CUT_NOW.begins[CUT_NOW.slices] === CUT.end, `(with no light at all it would be ${CUT_NOW.slices} slices)`);
    let off = 0, out = 0;
    for (let i = 0; i < 400; i++) {
      const w = unit([rnd() - 0.5, 0.3 * (rnd() - 0.5), rnd() - 0.5]);
      const Fl = { cx: 3000 * rnd(), cy: 2000 * rnd(), cz: -9000 * rnd(), in: 1 / (1000 + 9000 * rnd()), ax: w[0], ay: w[1], az: w[2], along: 1 / F.flashLong ** 2 - 1, foot: -1000, head: 9000 };
      const c = [rnd(), rnd(), rnd()], p = G.ballPlaceOf(N, c[0], c[1], c[2], Fl), q = G.ballAtOf(N, p.x, p.y, p.z, Fl);
      off = Math.max(off, Math.abs(q.x - c[0]), Math.abs(q.y - c[1]), Math.abs(q.z - c[2]));
      // (Every place the ball lights has a cell.)
      const r = 1.6 / Fl.in, s = [Fl.cx + r * (2 * rnd() - 1), -1000 + 10000 * rnd(), Fl.cz + r * (2 * rnd() - 1)];
      if (G.flashOnOf(N, s[0], s[1], s[2], Fl) > 0) { const e = G.ballAtOf(N, s[0], s[1], s[2], Fl); if ([e.x, e.y, e.z].some((x) => x < 0 || x > 1)) out++; }
    }
    ok(off < 1e-9 && out === 0, `every place a flash lights has a cell in its ball's picture, and a cell's place is found again in it (${off.toExponential(1)} off at the most)`);
  }
  // While the bake cannot say where there is cloud nothing is lit and the grid is never asked; once it can, the light comes in, softly, and goes at once where it cannot again.
  {
    const NONE = { ...HANDED, grid: () => ({ one: () => { throw new Error('the grid was asked'); }, round: () => { throw new Error('the grid was asked'); } }) };
    clear();
    tower = (z) => (z < -100 ? 0.01 : 0);
    G0.lights = G0.flashes = 1;
    G0.light.set([20, -30, -160, 2, 20, -30, -160, 400, 1, 1, 1, 500, 0, 0, 1, 0.9], 0);
    G0.flash.set([0, 0, -1200, 1500, 1, 1, 1, 4, 0.3, -1000, 6000]);
    write(false);
    const dark = over(NONE, view([0.2, 0.2, 0.2, 0], 200, 1e9, [0.05, -0.1])).n[0];
    write();
    const whole = over(QUICK, view([0.2, 0.2, 0.2, 0], 200, 1e9, [0.05, -0.1])).n[0] - 0.2;
    G.GLOW_IN[7] = 1 / 60;
    write(false);
    const rises = Array.from({ length: 60 }, () => { write(); return (over(QUICK, view([0.2, 0.2, 0.2, 0], 200, 1e9, [0.05, -0.1])).n[0] - 0.2) / whole; });
    const step = Math.max(...rises.map((x, i) => x - (i ? rises[i - 1] : 0))), took = rises.findIndex((x) => x > 0.999) / 60;
    ok(Math.abs(dark - 0.2) < 1e-6 && whole > 0.01 && step < 0.05 && Math.abs(took - F.comesIn) < 0.03, `while the light bake cannot say where there is cloud nothing is lit and the grid is not asked, and once it can the light comes in over ${took.toFixed(2)} seconds (${(step * 100).toFixed(0)} parts in 100 in a frame at the most)`);
    write(false);
    ok(G.GLOW_U.how.z === 0, 'and is gone at once where it cannot again');
    tower = 0;
  }
  // The card's quick ways out, by the grid's one read and by a shade's widest edge, leave no pixel that had anything on it: against the same lines without them.
  {
    const swaps = [['If(vec4(grid.one(at, HOW.x)).w.greaterThan(0), ', 'If(float(1).greaterThan(0), '], ['If(shaded.greaterThan(0.5), ', 'If(COUNT.z.greaterThan(0.5), '], ['If(under(gs), ', 'If(float(1).greaterThan(0), ']];
    ok(swaps.every(([a]) => own.split(a).length === 2), 'the ways out stand in the lines once each');
    const slow = build(swaps.reduce((s, [a, b]) => s.replace(a, b), own));
    // (Over a grid that has light where a light comes near the ray, and none where none does.)
    let near = 0;
    {
      const f = made([solidBox(0, 0, 0, 3, 2, 14)], [solidBox(0, 0, -4, 12, 1, 4)]), o = shipOutlineOf(f.ship, f.model)!;
      TOWARD.set([0, 1, 0]);
      for (let i = 0; i < 8; i++) drawOutline(o, G0.outlines, i * PIC);
    }
    const PLAIN = { ...HANDED, grid: () => ({ one: () => nd([near, near, near, near ? 0.9 : 0]), round: () => () => nd([near, near, near, 0.9]) }) };
    const some = (n: number): number => (2 * rnd() - 1) * n;
    let off = 0, lights = 0, shades = 0;
    for (let round = 0; round < 60; round++) {
      clear();
      const place = (m: number): number[] => { const x = 2.2 * rnd() - 1.1, y = 1.24 * rnd() - 0.62, l = m / Math.sqrt(x * x + y * y + 1); return [x * l, y * l, -l]; };
      G0.lights = 8;
      for (let i = 0; i < 8; i++) { const a = place(20 + 900 * rnd()), long = i % 2 ? 60 : 0; G0.light.set([...a, 1, a[0] + some(long), a[1] + some(long), a[2] + some(long), 20 + 200 * rnd() ** 2, 1, 0.4, 0.2, 9000, 0, 0, 1, 0.9], i * 16); }
      G0.shapes = 8;
      for (let i = 0; i < 8; i++) { const a = place(60 + 700 * rnd()), h = 400 * rnd(), n = 0.3 + 3 * rnd() ** 2, turn = 7 * rnd(), [c, s] = [Math.cos(turn) / n, Math.sin(turn) / n]; G0.shape.set([a[0], a[1] + h, a[2], c, 0, s, s, 0, -c, n, i === 5 ? 0 : 0.9, 1.5], i * C.SHAPE_FLOATS); }
      write();
      for (let i = 0; i < 80; i++) {
        const ndc = [2 * rnd() - 1, 2 * rnd() - 1], v = view([0.6, 0.6, 0.6, rnd() * 0.9], 20 + 900 * rnd(), 1e9, ndc);
        const d = unit([ndc[0] * 1.1, ndc[1] * 0.62, -1]);
        near = Array.from({ length: 8 }, (_, k) => G.GLOW_U.lights.slice(k * 4, k * 4 + 2)).some(([p, q]) => G.nearOf(N, d[0], d[1], d[2], { ax: p.x, ay: p.y, az: p.z, bx: q.x, by: q.y, bz: q.z }).near2 < q.w * q.w) ? 0.1 : 0;
        const a = over(PLAIN, v).n, b = slow(PLAIN, v).n;
        off = Math.max(off, Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]));
        if (b[0] > 0.602) lights++;
        if (b[2] < 0.598) shades++;
      }
    }
    ok(off === 0 && lights > 300 && shades > 150, `and no pixel is another for them (${lights} lit and ${shades} shaded of 4800, ${off} off at the most)`);
    // Nor over the grid as it is, past the rim of a light, where the one read finds nothing and the rounded one would still have had a little of the last lit column.
    {
      clear();
      tower = (z) => (z < -2500 ? 0.01 : 0);
      G0.lights = 1;
      G0.light.set([0, 0, -2900, 8, 0, 0, -2900, 500, 1, 1, 1, 4000, 0, 0, 1, C.ALL_ROUND], 0);
      write();
      const rays = Array.from({ length: 240 }, (_, i) => view([0, 0, 0, 0], 2520, 1e9, [0.0011 * i, 0.0004 * i]));
      const a = rays.map((v) => over(QUICK, v).n[0]), b = rays.map((v) => slow(QUICK, v).n[0]);
      const most = Math.max(...b), gone = a.filter((x, i) => x === 0 && b[i] > 0).length, off = Math.max(...a.map((x, i) => Math.abs(x - b[i]))) / most;
      ok(a.filter((x) => x > 0).length > 60 && a.filter((x) => x === 0).length > 60 && off < 2e-4, `nor past a light's rim, where the grid's one read finds nothing (${gone} rays there would have had some, ${off.toExponential(1)} of its brightest at the most)`);
      tower = 0;
    }
    // The grid's own four: no light kept for a column by its cone, none asked of a slice it does not reach, no flash of a column that goes past its ball, and no cloud of one that neither a
    // light nor the flash comes near, or once next to nothing gets through.
    const ways = [['If(coneMeets(rows, gm, dir), ', 'If(float(1).greaterThan(0), '], ['If(from.lessThan(q.x.add(q.w)).and(to.greaterThan(q.x.sub(q.w))), ', 'If(float(1).greaterThan(0), '], ['If(inBall.greaterThan(0.5), ', 'If(count.y.greaterThan(0.5), '], ['If(walked.greaterThan(0.5).and(through.greaterThan(K.least)).and(gz.lessThan(int(HOW.x))), ', 'If(gz.lessThan(int(HOW.x)), ']];
    ok(ways.every(([a]) => GRID_SRC.split(a).length === 2), "and the grid's four in its lines");
    const all = gridOf(() => QUICK, ways.reduce((s, [a, b]) => s.replace(a, b), GRID_SRC));
    let apart = 0, lit = 0, left = 0;
    for (let round = 0; round < 18; round++) {
      clear();
      tower = round % 2 ? 0.003 : (z) => (z < -800 ? 0.02 : 0);
      if (round > 11) { G0.flashes = 1; G0.flash.set([some(2500), some(900), -6000 + some(2000), 900 + 1500 * rnd(), 1, 1, 1, 4, rnd(), -900, 6000]); }
      G0.lights = round % 3 ? 3 : 0;
      if (!G0.lights && !G0.flashes) G0.lights = 1;
      for (let i = 0; i < 3; i++) { const p = [some(900), some(500), -200 - 1800 * rnd()]; G0.light.set([...p, 1, ...p, 200 + 700 * rnd(), 1, 1, 1, 3000, 0, 0, 1, 0.9], i * 16); }
      write();
      all.fresh();
      for (let k = 0; k < 16; k++) {
        const at = [Math.floor(256 * rnd()), Math.floor(112 * rnd())];
        const a = NEAR.column(at[0], at[1]), b = all.column(at[0], at[1]);
        const most = Math.max(...b.map((v) => v[0] + 1e-6));
        if (most > 1e-3) lit++;
        // (A column left alone holds nought, its cover too: nothing is lit there, so what is covered is never asked.)
        const none = a.every((v) => v.every((x) => x === 0));
        if (none) left++;
        a.forEach((v, n) => v.forEach((x, c) => { if (c < 3 || !none) apart = Math.max(apart, Math.abs(x - b[n][c]) / (c < 3 ? Math.max(most, 1e-3) : 1)); }));
      }
    }
    ok(lit > 20 && left > 60 && apart < 5e-3, `and no column of the grid is another for its own (${lit} of 288 lit, ${left} left alone, ${apart.toExponential(1)} of a column's most off)`);
    tower = 0;
  }
  // ---- the sums, against the long way
  /** What the clouds on a ray send back of all that stands in the record, summed the long way: each place's cloud in even small steps, and all the cloud between it and each light. */
  const truth = (ndc: number[], end = 60000, step = 20): number => {
    const d = unit([ndc[0] * 1.1, ndc[1] * 0.62, -1]);
    const between = (a: number[], b: number[]): number => {
      const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(300, Math.max(4, Math.ceil(far / 15)));
      let s = 0;
      for (let k = 0; k < n; k++) { const x = (k + 0.5) / n; s += held(a[0] + (b[0] - a[0]) * x, 1000 + a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x); }
      return (s * far) / n;
    };
    const U = G.GLOW_U, [m, , w, h] = U.flash;
    const Fl = { cx: m.x, cy: m.y, cz: m.z, in: m.w, ax: w.x, ay: w.y, az: w.z, along: w.w, foot: h.x, head: h.y };
    let through = 1, sum = 0;
    for (let t = step / 2; t < end && through > 1e-4; t += step) {
      const p = [d[0] * t, d[1] * t, d[2] * t], part = through * (1 - Math.exp(-held(p[0], 1000 + p[1], p[2]) * step));
      through -= part;
      if (!(part > 0)) continue;
      let lit = 0;
      if (U.count.y > 0) { const b = G.flashOnOf(N, p[0], p[1], p[2], Fl); if (b > 0) lit += (U.flash[1].x * b) / (1 + F.cloudHeld * between(p, [m.x, m.y, m.z])); }
      for (let i = 0; i < U.count.x; i++) {
        const [a, b, c, s] = U.lights.slice(i * 4, i * 4 + 4), v = [p[0] - a.x, p[1] - a.y, p[2] - a.z], d2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, left = 1 - d2 / b.w ** 2;
        if (left <= 0) continue;
        const way = 0.5 + 0.5 * ((v[0] * s.x + v[1] * s.y + v[2] * s.z) / Math.sqrt(Math.max(d2, 1e-4)));
        lit += (c.x * left * left * (1 - s.w * (1 - way * way))) / (d2 + a.w ** 2) / (1 + F.cloudHeld * between(p, [a.x, a.y, a.z]));
      }
      sum += part * lit;
    }
    return sum;
  };
  /** The same as the card's lines have it, for the pixel at `ndc`, handed what the trace says of the field there. */
  const seen = (ndc: number[], glow: Any = over, source: Any = QUICK, end = 1e9): number => { const [tc, m] = traceOf(ndc, Math.min(end, 60000)); return glow(source, view([0, 0, 0, tc], m, end, ndc)).n[0] / 0.125; };
  // The lines as they were before there was a grid: a flash and a light at the trace's one mean distance, five looks on the way from there to the flash. (Out of git; where it cannot
  // answer, the same places are held to the long sum and to nothing else.)
  const OLD_AT = '549eb6c4ca4748752b12002f0d61ba427e5e59ff';
  const oldG = await atBase<Any>('src/sky/clouds/cloudGlowGpu.ts', OLD_AT, [], { GLOW_FLASHES: 1, GLOW_SHAPES: 8 });
  const oldText = stoodAt('src/sky/clouds/cloudGlowGpu.ts', OLD_AT);
  const old: Any = oldG && oldText ? make(oldText.slice(oldText.indexOf('/** The reads of the bake on the way'), oldText.indexOf('export const glowNodeOps = ')).replace(/^\/\*\* The operations over nodes: the march's own.*$/m, ''), 'glowOver', { GLOW_FLASHES: 1, GLOW_SHAPES: 8, ...Object.fromEntries(['slabOf', 'nearOf', 'lightOnOf', 'slabFog', 'shadeOnOf', 'shadeLaid', 'flashOnOf', 'GLOW_U', 'GLOW_FIXED'].map((k) => [k, oldG[k]])) }) : null;
  const writeBoth = (): void => { write(); if (oldG) { oldG.GLOW_IN.set(G.GLOW_IN.subarray(0, 7)); oldG.writeGlow(true); } };
  const OLD_HANDED = { ...QUICK, o: { ...ops, atan: mk.atan, tan: mk.tan } };
  /** Rays along a line across the picture: what the long sum, the lines now and the lines as they were have there. */
  const across = (rays: number[][]): { true: number[]; now: number[]; was: number[] | null } => ({ true: rays.map((r) => truth(r)), now: rays.map((r) => seen(r)), was: old ? rays.map((r) => seen(r, old, OLD_HANDED)) : null });
  const apartOf = (a: number[], b: number[]): number => { const most = Math.max(...b); return Math.max(...a.map((x, i) => Math.abs(x - b[i]))) / most; };
  /** The sharpest bend between three rays side by side, of the brightest there: what the eye sees as an edge or a line. */
  const bendOf = (a: number[]): number => { const most = Math.max(...a); let b = 0; for (let i = 1; i + 1 < a.length; i++) b = Math.max(b, Math.abs(a[i - 1] - 2 * a[i] + a[i + 1])); return b / most; };
  const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  {
    // The edge of a storm with a flash in it, and a bank of cloud far behind: across that edge the trace's mean distance slides from the storm to the bank, through the flash's own middle.
    clear();
    tower = (z, x) => (z < -10000 && z > -16000 ? 0.01 * (1 - smooth(0.02, 0.12, x / -z)) : z < -40000 ? 0.01 : 0);
    G0.flashes = 1;
    G0.flash.set([1500, 500, -13000, 6000, 1, 1, 1, 4, 0.3, -800, 9000]);
    writeBoth();
    const rays = Array.from({ length: 90 }, (_, i) => [0.02 + 0.0012 * i, 0.03]);
    const r = across(rays);
    // (It goes from its brightest to nothing within two columns there: as far as the grid can be from it at all.)
    ok(apartOf(r.now, r.true) < 0.25 && Math.max(...r.now) < Math.max(...r.true) * 1.05, `along the edge of a lit storm its light goes out as the cloud does (${(apartOf(r.now, r.true) * 100).toFixed(0)} parts in 100 of the brightest from the long sum)`);
    if (r.was) ok(Math.max(...r.was) > Math.max(...r.true) * 1.5, `(at the trace's one place it stood there as a bright line, ${(Math.max(...r.was) / Math.max(...r.true)).toFixed(1)} times the storm's brightest)`);
  }
  {
    // A dark heap before a lit storm, its edge slanting over the picture: read between the columns by one tap it goes down in stairs a column wide, by the rounded rule it only leans a little to and fro.
    clear();
    tower = (z, x, y) => (z < -7000 && z > -8000 ? 0.05 * smooth(-0.002, 0.002, x / z - (0.6 * (y - 1000)) / z) : z < -10000 && z > -16000 ? 0.004 : 0);
    G0.flashes = 1;
    G0.flash.set([0, 300, -12000, 6000, 1, 1, 1, 4, 0.3, -800, 9000]);
    write();
    const [CX, CY] = [2 / GA, 2 / GU];
    const stairs = (glow: Any, source: Any): number => {
      const rows = Array.from({ length: 33 }, (_, j) => (CY * (j - 16)) / 4);
      // (Where along each row of pixels the light passes half of what it has on the open side.)
      const at = rows.map((v) => {
        const line = (0.6 * v * 0.62) / 1.1, xs = Array.from({ length: 49 }, (_, i) => line + (CX * (i - 24)) / 8), l = xs.map((x) => glow(source, view([0, 0, 0, 0], 7010, 1e9, [x, v])).n[0]), half = (l[0] + l[48]) / 2;
        const i = l.findIndex((x, k) => k > 0 && (x - half) * (l[k - 1] - half) <= 0);
        return (xs[i - 1] + ((xs[i] - xs[i - 1]) * (half - l[i - 1])) / (l[i] - l[i - 1]) - line) / CX;
      });
      // (The sharpest corner of that outline, a quarter of a column from one to the next.)
      return Math.max(...at.slice(1, -1).map((x, i) => Math.abs(at[i] - 2 * x + at[i + 2])));
    };
    const TAPS = 'return mix(mix(tap(x0, y0), tap(x1, y0), x.share), mix(tap(x0, y1), tap(x1, y1), x.share), y.share);';
    assert.ok(GRID_SRC.split(TAPS).length === 2);
    const one = gridOf(() => QUICK, GRID_SRC.replace(TAPS, 'return tap(at.x, at.y);'));
    const now = stairs(over, QUICK), before = stairs(over, { ...QUICK, grid: () => one.glowGridNodes(ops) });
    ok(now < 0.1 && before > 1.8 * now, `the slanting edge of a dark heap before a lit storm has no stair in it (its sharpest corner is ${now.toFixed(3)} of a column; read by one tap ${before.toFixed(3)})`);
    tower = 0;
  }
  {
    // A storm all lumps, and rays side by side over it.
    clear();
    tower = (z, x, y) => (z < -6000 && z > -20000 ? 0.002 + 0.03 * Math.max(0, Math.sin(x / 250) * Math.sin(z / 230) * Math.sin(y / 270) - 0.2) : 0);
    G0.flashes = 1;
    G0.flash.set([400, 800, -11000, 9000, 1, 1, 1, 4, 0.1, -900, 9000]);
    writeBoth();
    const r = across(Array.from({ length: 60 }, (_, i) => [-0.3 + 0.01 * i, 0.05]));
    ok(apartOf(r.now, r.true) < 0.17 && bendOf(r.now) < bendOf(r.true), `and over a storm that is all lumps it is the long sum's, and no rougher (${(apartOf(r.now, r.true) * 100).toFixed(0)} parts in 100 of the brightest from it; its sharpest bend ${bendOf(r.now).toFixed(2)}, the long sum's ${bendOf(r.true).toFixed(2)})`);
    if (r.was) ok(apartOf(r.was, r.true) > 2 * apartOf(r.now, r.true) && bendOf(r.was) > 1.5 * bendOf(r.true), `(five looks from the one place were ${(apartOf(r.was, r.true) * 100).toFixed(0)} from it, with patches of their own: ${bendOf(r.was).toFixed(2)})`);
  }
  {
    // A great ship's engines in broken cloud, as a cloud here and there on the ray and clear air between.
    clear();
    tower = (z, x, y) => (z < -1500 && z > -5000 ? 0.03 * Math.max(0, Math.sin(x / 190 + z / 700) * Math.sin(z / 260) * Math.sin(y / 230) - 0.1) : 0);
    G0.lights = 1;
    G0.light.set([80, 30, -2600, 8, 80, 30, -2600, 1500, 1, 1, 1, 20000, 0, 0, 1, C.ALL_ROUND], 0);
    writeBoth();
    const r = across(Array.from({ length: 160 }, (_, i) => [-0.28 + 0.0035 * i, 0.04]));
    const b = [r.true, r.now, r.was ?? []].map((a) => (a.length ? bendOf(a) : 0));
    ok(b[1] < Math.max(b[0] * 1.5, 0.06), `a great ship's light in broken cloud has no edge the cloud has not (the sharpest bend is ${b[1].toFixed(2)} of its brightest, the long sum's ${b[0].toFixed(2)})`);
    if (r.was) ok(b[2] > 2 * b[1], `(chosen by whether there is cloud at the one place it had some of ${b[2].toFixed(2)})`);
  }
  {
    // A fighter's light in a cloud three kilometres off, as the view turns by parts of a column: in all as bright, wherever between two columns it falls.
    const sums = [0, 0.25, 0.5, 0.75, 1].map((part) => {
      clear();
      tower = (z) => (z < -2500 ? 0.01 : 0);
      const x = part * ((2 * 1.1) / GA) * 3000;
      G0.lights = 1;
      G0.light.set([x, 0, -2900, 1.6, x, 0, -2900, 300, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
      write();
      let sum = 0;
      for (let i = 118; i < 140; i++) for (let j = 48; j < 64; j++) sum += NEAR.column(i, j).at(-1)![0];
      return sum;
    });
    const apart = Math.max(...sums) / Math.min(...sums);
    ok(sums[0] > 0 && apart < 1.05, `and a small ship's far off does not come and go between the grid's columns as the view turns (${((apart - 1) * 100).toFixed(1)} parts in 100)`);
  }
  // ---- no light is another for one that stands elsewhere
  {
    /** The light at the pixel over the first of `lights`, all of them standing; `even` cuts the grid into as many slices all alike, from the eye to the farthest lit place. */
    const first = (lights: number[][], flash: number[] | null, even = false): number => {
      clear();
      G0.lights = lights.length;
      lights.forEach((l, i) => G0.light.set(l, i * 16));
      if (flash) { G0.flashes = 1; G0.flash.set(flash); }
      write();
      if (even) {
        const n = CUT_NOW.slices - 1, U = G.GLOW_U;
        for (let i = 0; i <= n; i++) U.cut[i].set(i < n ? (CUT_NOW.lit * i) / n : CUT_NOW.lit, i < n ? (CUT_NOW.lit * (i + 1)) / n : CUT.end, 0, 0);
        U.how.w = n;
      }
      const [x, y, z] = lights[0];
      return over(QUICK, view([0, 0, 0, 0], -z, 1e9, [x / -z / 1.1, y / -z / 0.62])).n[0];
    };
    const at = (x: number, y: number, z: number, half: number, reach: number, strength: number, aims = 0.9): number[] => [x, y, z, half, x, y, z, reach, 1, 1, 1, strength, 0, 0, 1, aims];
    const fighterBy = at(0, -5, -260, 1.6, 400, 400), corvetteBy = at(30, 20, -2300, 8, 950, 20000), far = at(16000, 500, -25000, 20, 1000, 30000);
    // (A flash thirty-six kilometres off to one side, whose ball neither ray comes near.)
    const flash = [30000, 2000, -20000, 6000, 1, 1, 1, 4, 0.3, -800, 9000];
    // (The bake holds no harder edge than from one of its near cells to the next, 125 m.)
    const from = (z0: number, rho: number) => (z: number): number => rho * Math.min(1, Math.max(0, (z0 - z) / BAKE_GRIDS.near.cell));
    const SCENES: [string, number[], number[][], number[] | null, Field][] = [
      ["a fighter's engines beside a flash 36 km off", fighterBy, [], flash, from(-150, 0.01)],
      ["a corvette's beside it", corvetteBy, [], flash, from(-2000, 0.004)],
      ["a fighter's beside a great ship's 30 km off", fighterBy, [far], null, from(-150, 0.01)],
      ["a fighter's beside a bolt 4 km off", fighterBy, [at(1500, 0, -3700, 0.15, 300, 90, C.ALL_ROUND)], null, from(-150, 0.01)],
      ["one fighter's among eight ships' and that flash", fighterBy, Array.from({ length: 7 }, (_, i) => at((i % 2 ? 1 : -1) * 700 * 1.6 ** i, 100 * i, -500 * 1.7 ** i, 5, 60 + 80 * i, 900)), flash, from(-150, 0.01)],
    ];
    for (const [what, own, others, burst, field] of SCENES) {
      tower = field;
      const alone = first([own], null), beside = first([own, ...others], burst), evenly = first([own, ...others], burst, true);
      ok(alone > 0.01 && Math.abs(beside / alone - 1) < 0.05, `${what} light their cloud as they do alone (${(beside / alone).toFixed(3)} of it; cut into as many slices all alike it would be ${(evenly / alone).toFixed(2)})`);
    }
    // And as a flash comes nearer, or a bolt flies from the eye out of sight, what lies between the slices' ends slides over the cloud and the light does not flutter.
    const near = from(-150, 0.008);
    tower = (z, x, y) => near(z) * (1 + Math.sin(z / 40) * Math.sin(x / 50) * Math.sin(y / 45));
    const still = first([fighterBy], null);
    const passing = Array.from({ length: 160 }, (_, i) => first([fighterBy], [30000 - 100 * i, 2000, -34000 + 100 * i, 5000, 1, 1, 1, 4, 0.3, -800, 9000]) / still), flown = Array.from({ length: 200 }, (_, i) => first([fighterBy, at(20 + 14 * i, 3, -30 - 30 * i, 0.15, 60, 90, C.ALL_ROUND)], null) / still);
    const step = (a: number[]): number => Math.max(...a.map((x, i) => (i ? Math.abs(x - a[i - 1]) : 0)));
    const stray = Math.max(...[...passing, ...flown.slice(20)].map((x) => Math.abs(x - 1)));
    ok(step(passing) < 0.01 && step(flown.slice(20)) < 0.01 && stray < 0.03, `a flash that comes nearer and a bolt that flies away stir an engine's light on a broken cloud by ${(Math.max(step(passing), step(flown.slice(20))) * 100).toFixed(2)} parts in 100 from one place of theirs to the next, and by ${(stray * 100).toFixed(1)} in all`);
    // A heap with no light in it before a storm far off whose flash is behind: dark, and its outline where the cloud's is.
    clear();
    tower = (z, x) => (z < -5000 && z > -5800 ? 0.03 * smooth(-0.004, 0.004, x / -z) : z < -30000 && z > -42000 ? 0.002 : 0);
    G0.flashes = 1;
    G0.flash.set([0, 1500, -36000, 7000, 1, 1, 1, 4, 0.3, -900, 10000]);
    write();
    const rays = [-0.06, -0.03, -0.015, 0.015, 0.03, 0.06].map((x) => [x, 0.05]), got = rays.map((r) => seen(r)), want = rays.map((r) => truth(r));
    ok(got.slice(0, 3).every((x, i) => Math.abs(x / want[i] - 1) < 0.15) && got.slice(3).every((x) => x < 0.03 * got[0]), `a dark heap five kilometres off stands dark before a flash thirty-six kilometres off, and the open sky beside it has the flash whole (${got.map((x, i) => `${(x / got[0]).toFixed(2)} where ${(want[i] / got[0]).toFixed(2)} is so`).join(', ')})`);
    // The eye flies into a cloud with a light before it, half a metre at a time: outside, at its edge and inside it nothing jumps.
    let was = Number.NaN, jump = 0, most = 0;
    for (let x = 200; x > -200; x -= 0.5) {
      const edge = -x, [into, out] = [from(edge + 60, 0.02), from(edge - 400, 0.02)];
      tower = (z) => into(z) - out(z);
      clear();
      G0.lights = 1;
      G0.light.set(at(0, 30, edge - 60, 1, 500, 400, C.ALL_ROUND), 0);
      write();
      const lit = NEAR.column(GA / 2, GU / 2).at(-1)![0];
      if (was === was) jump = Math.max(jump, Math.abs(lit - was) / Math.max(was, lit));
      most = Math.max(most, lit);
      was = lit;
    }
    ok(most > 0 && jump < 0.06, `flying into a cloud the glow in it never jumps (${(jump * 100).toFixed(1)} parts in 100 in half a metre at the most)`);
    // A bolt's light is one streak at any frame rate: a second's flight past a wall of cloud, cut into 30, 60, 144 or 240 lines.
    tower = (z) => (z < -20 && z > -500 ? 0.01 : 0);
    const streak = (fps: number, y: number): number => {
      let sum = 0;
      for (let k = 0; k < fps; k++) {
        const x0 = -300 + (600 * k) / fps, x1 = x0 + 600 / fps;
        clear();
        G0.lights = 1;
        G0.light.set([x0, y, -40, 0.15, x1, y, -40, 400, 1, 1, 1, 90, 0, 0, 1, C.ALL_ROUND], 0);
        write();
        sum += NEAR.column(GA / 2, GU / 2).at(-1)![0] / fps;
      }
      return sum;
    };
    const rates = [5, 30].map((y) => [30, 60, 144, 240].map((f) => streak(f, y))), apart = Math.max(...rates.map((r) => Math.max(...r) / Math.min(...r)));
    ok(apart < 1.35, `a bolt gives a cloud the same light in a second at 30 frames as at 240 (${apart.toFixed(2)} times at the most)`);
    tower = 0;
  }
  // A thin veil 300 m off, a thick cloud 2,000 m off and clear air between, on one ray: the trace's mean distance lies in that clear air.
  {
    const RHO = (z: number): number => (z < -300 && z > -425 ? 0.004 : z < -2000 ? 0.05 : 0);
    let deep = 0, gone = 0, m = 0;
    for (let t = 0.5; t < 3000; t++) { const r = RHO(-t); m += Math.exp(-deep) * r * t; gone += Math.exp(-deep) * r; deep += r; }
    m /= gone;
    const tc = Math.exp(-deep);
    const eyes = (glow: Any, at: number, source = QUICK): number => {
      clear();
      G0.lights = 1;
      G0.light.set([0, -30, -at, 2, 0, -30, -at, 500, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
      tower = RHO;
      write();
      return (glow(source, view([0, 0, 0, tc], m, 1e9, [0, 0])).n[0] / 0.125) / 400;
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
    // (The same with the march's own read of the bake in the grid's lines, for the one pixel.)
    const near = eyes(over, 360);
    quick = false;
    const whole = eyes(over, 360, HANDED);
    quick = true;
    ok(Math.abs(whole / near - 1) < 1e-3, `the march's own read of the bake gives the grid the same light (${(Math.abs(whole / near - 1)).toExponential(1)} off)`);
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
        write();
        return over(QUICK, view([0, 0, 0, Math.exp(-d)], m1 / g1, 1e9, [0, 0])).n[0] / 0.125 / 400 / sum;
      });
      ok(say.every((x) => x > 0.35 && x < 1.6), `a thin veil alone is lit all through its depth and not as a wall at its middle (${say.map((x) => x.toFixed(2)).join(' and ')} of what is so, a light over its near side and over its far one)`);
    }
    // From inside a thin fog a far cloud's outline is not cut out of the glow round the eye: a ray that ends in the sky and one that ends in the cloud are lit alike.
    clear();
    G0.lights = 1;
    G0.light.set([0, -15, -60, 2, 0, -15, -60, 400, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
    tower = (z) => (z > -150 ? 0.004 : z < -2000 ? 0.05 : 0);
    write();
    const sky = over(QUICK, view([0, 0, 0, Math.exp(-0.6)], 72, 1e9, [0, 0])).n[0], before = over(QUICK, view([0, 0, 0, 0], 0.45 * 72 + 0.55 * 2020, 1e9, [0, 0])).n[0];
    ok(sky > 0.001 && before / sky > 0.9 && before / sky < 1.1, `with the eye in a thin fog a far cloud's outline is not cut out of the glow round it (${(before / sky).toFixed(2)} of the sky's beside it)`);
    // Nor where the bake has that outline soft and somewhat off, over several columns, as its cells make it at two kilometres.
    {
      tower = (z, x) => (z > -150 ? 0.004 : z < -2000 && z > -2600 ? 0.02 * smooth(-0.06, 0.08, x / -z) : 0);
      write();
      const steps = (glow: Any): number => {
        const row = Array.from({ length: 41 }, (_, i) => { const x = (0.2 * (i - 20)) / 20, cloud = x > 0; return glow(QUICK, view([0, 0, 0, cloud ? 0 : Math.exp(-0.6)], cloud ? 0.45 * 72 + 0.55 * 2020 : 72, 1e9, [x, 0])).n[0]; });
        return Math.max(...row.map((x, i) => (i ? Math.max(x / row[i - 1], row[i - 1] / x) : 1)));
      };
      const plain = [['min(hides, near).add(past)', 'hides'], ['max(near, hides.mul(K.least))', 'max(all.w, hides.mul(K.least))']];
      assert.ok(plain.every(([a]) => own.split(a).length === 2));
      const now = steps(over), blunt = steps(build(plain.reduce((s, [a, b]) => s.replace(a, b), own)));
      ok(now < 1.12 && blunt > 1.4, `nor where the bake holds that outline soft (${now.toFixed(2)} from one ray to the next across it at the most; put to all the cloud on the ray alike it would be ${blunt.toFixed(2)})`);
    }
    // And in a thick one the glow is a ball round the light, whose light comes to each place and on to the eye through that cloud; a hull before it stands dark.
    const R = 0.03;
    const ball = (x: number, end: number, tc = Math.exp(-R * end)): [number, number] => {
      G0.light.set([0, 0, -30, 2, 0, 0, -30, 400, 1, 1, 1, 400, 0, 0, 1, C.ALL_ROUND], 0);
      tower = R;
      write();
      const got = over(QUICK, view([0, 0, 0, tc], Math.min(33, end / 2), end, [x, 0])).n[0] / 0.125 / 400;
      return [got, truth([x, 0], Math.min(end, 500), 0.25) / 400];
    };
    const at = [0.1, 0.4, 1, 2.5].map((x) => ball(x, 1e9)), hull = ball(0.4, 26), wisp = ball(0.4, 26, 0.85);
    ok(at.every(([g, s]) => g / s > 0.6 && g / s < 1.6), `with the eye in a thick cloud its own engine's glow is a ball round it (${at.map(([g, s]) => (g / s).toFixed(2)).join(', ')} of the long sum, 6, 24, 48 and 70 degrees off it)`);
    ok(hull[0] < at[1][0] * 0.65 && hull[0] / hull[1] > 0.6 && hull[0] / hull[1] < 1.6, `and a hull nearer than the light stands dark before it (${(hull[0] / at[1][0]).toFixed(2)} of the glow beside it)`);
    ok(Math.abs(wisp[0] / hull[0] - 0.15 / (1 - Math.exp(-R * 26))) < 0.02, `and what lies over a hull is lit only by as much as it hides it (${(wisp[0] / hull[0]).toFixed(2)} of it where the cloud hides 15 parts in 100 of the hull)`);
    tower = 0;
  }
  // The shade: sunlight alone, only where the sun comes to the cloud, and none of the sky's.
  clear();
  G0.shapes = 1;
  {
    const f = made([solidBox(0, 0, 0, 40, 2, 40)]);
    f.ship.position.set(0, 200, -100);
    f.ship.updateMatrixWorld(true);
    const o = shipOutlineOf(f.ship, f.model)!;
    TOWARD.set([0, 1, 0]);
    drawOutline(o, G0.outlines, 0);
    layOutline(o);
    G0.shape.set([...LAID.subarray(0, 9), o.texel, R.GLOW_ROW_FIXED.shadeMost / (1 - Math.exp(-1.5)), 1.5]);
  }
  const shadeAt = (glow: Any, sun: number): number[] => { sunThere = sun; write(); return glow(QUICK, view([0.8, 0.8, 0.8, 0], 100, 1e9, [0, 0])).n; };
  const full = shadeAt(over, 1), under = shadeAt(over, 0), half = shadeAt(over, 0.15);
  ok(full.every((x, k) => x > [0.1, 0.12, 0.16][k] && x < 0.4) && under.every((x) => Math.abs(x - 0.8) < 1e-6), `under a ship a sunlit cloud keeps the sky's light and loses most of the sun's (0.80 to ${full.map((x) => x.toFixed(2)).join(', ')}), and one the sun does not come to, under a second deck or on its dark side, loses nothing`);
  ok(half[0] > full[0] + 0.2 && half[0] < 0.79, 'half shaded by cloud already, it loses half');
  const blind = build(own.replace(/clamp\(float\(cloudSunNode\([^;]*\), 0, 1\);/, 'float(1);'));
  ok(shadeAt(blind, 0)[0] < 0.4, "(with the bake's read taken out of the very lines a ship would shade a cloud the sun never sees: the check above sees it)");
  ok(Math.max(...full.map((x, k) => Math.abs((0.8 - x) / (0.8 - [0.1, 0.12, 0.16][k]) - R.GLOW_ROW_FIXED.shadeMost))) < 0.01, `by ${R.GLOW_ROW_FIXED.shadeMost} of the sun's at the most, however great the ship: it is never as dark as a cloud with no sun on it`);
  // Two ships over one another's edge, each with its own pictures: at every pixel the card's lines take what the rule over numbers does, by the darker of the two.
  {
    clear();
    const two = [made([solidBox(0, 0, 0, 3, 2, 14)], [solidBox(0, 0, -4, 12, 1, 4)]), made([new THREE.CylinderGeometry(9, 9, 3, 24)], [solidBox(0, 0, 9, 4, 2, 12)])], L = unit([0.3, 1, 0.2]);
    const S = two.map((f, i) => {
      f.ship.position.set(22 * i - 4, 120 + 60 * i, 15 * i - 150);
      f.ship.rotation.set(0.2, 1.1 * i, 0.3);
      f.ship.updateMatrixWorld(true);
      const o = shipOutlineOf(f.ship, f.model)!;
      TOWARD.set(L);
      drawOutline(o, G0.outlines, i * PIC);
      layOutline(o);
      G0.shape.set([...LAID.subarray(0, 9), o.texel, 0.7 + 0.2 * i, 1.4], i * C.SHAPE_FLOATS);
      return { cx: LAID[0], cy: LAID[1], cz: LAID[2], dark: 0.7 + 0.2 * i, ux: LAID[3], uy: LAID[4], uz: LAID[5], texel: o.texel, vx: LAID[6], vy: LAID[7], vz: LAID[8], fast: 1.4 };
    });
    G0.shapes = 2;
    G.GLOW_IN.set([0, 0, 0, ...L, SUN, 1]);
    write(false);
    sunThere = 1;
    const reads = [readOf(0), readOf(1)];
    let worst = 0, shaded = 0, both = 0;
    for (let i = 0; i < 1500; i++) {
      // (A place somewhere under the one or the other, and the pixel that sees it there.)
      const s = S[i % 2], down = 40 + 120 * rnd(), at = [s.cx, s.cy, s.cz].map((x, k) => x - L[k] * down + 24 * (rnd() - 0.5)), m = Math.hypot(...at), ndc = [at[0] / -at[2] / 1.1, at[1] / -at[2] / 0.62], d = unit([ndc[0] * 1.1, ndc[1] * 0.62, -1]).map((x) => x * m);
      const of = S.map((s, k) => G.shadeOnOf(N, d[0], d[1], d[2], L[0], L[1], L[2], SUN, C.GLOW_TUNE.shadeFrom, s, reads[k])), most = Math.max(...of);
      if (most > 0.05) shaded++;
      if (Math.min(...of) > 0.05) both++;
      worst = Math.max(worst, Math.abs(over(QUICK, view([0.8, 0.8, 0.8, 0], m, 1e9, ndc)).n[0] - (0.8 - 0.7 * (most > 0.002 ? most : 0))));
    }
    ok(worst < 1e-5 && shaded > 200 && both > 10, `the card's lines shade a cloud as the rules do, each ship from its own pictures (${shaded} of 1500 places, ${both} under both; ${worst.toExponential(1)} at the worst)`);
  }
  // The flash: less behind the thick of its storm.
  clear();
  G0.flashes = 1;
  G0.flash.set([0, 0, -1200, 1500, 0.8, 0.9, 1, 4, 0.3, -1000, 6000]);
  // (An opaque cloud whose near side is 600 m off, its trace's mean 20 m in; behind that side a thin one or a thick one.)
  const flashAt = (rho: number): number => { tower = (z) => (z < -600 ? rho : 0); write(); return over(QUICK, view([0.1, 0.1, 0.1, 0], 620, 1e9, [0, 0])).n[2] - 0.1; };
  const open = flashAt(0.002), behind = flashAt(0.05);
  ok(open > 0.05 && behind < open * 0.5, `a thick tower that stands before a flash stays dark (${(behind / open).toFixed(2)} of what a thin cloud gives)`);
  // Wherever in its storm it stands, its middle is as bright as its row says: what the card takes there for the height is given back.
  const middles = [-900, 0, 1500, 3500, 5900].map((y) => {
    G0.flash[1] = y;
    G.writeGlow();
    const [m, c, w, h] = G.GLOW_U.flash;
    return c.z * G.flashOnOf(N, m.x, m.y, m.z, { cx: m.x, cy: m.y, cz: m.z, in: m.w, ax: w.x, ay: w.y, az: w.z, along: w.w, foot: h.x, head: h.y });
  });
  ok(middles.every((m) => Math.abs(m - 4) < 1e-9), `and at the foot of its storm or at its head it is as strong at its middle as its row says (${middles.map((m) => m.toFixed(3)).join(', ')} of 4)`);
  clear();
  ok(!C.glowWanted(), 'an empty record asks for nothing');
}

// ---------------------------------------------------------------- the ships' outlines
/** A made fighter with four wings on pivots: a long thin body, and wings at its rear that open a few degrees. */
function fighter(): ReturnType<typeof made> & { open(a: number): void } {
  const pivots = [-1, 1].flatMap((side) => [-1, 1].map((up) => ({ side, up, node: new THREE.Group() })));
  for (const p of pivots) p.node.userData.wingPivot = true;
  const f = made([solidBox(0, 0, 1, 1.6, 1.6, 12)], ...pivots.map((p): [THREE.BufferGeometry, THREE.Object3D] => [solidBox(p.side * 3.5, p.up * 0.15, -3.2, 5, 0.25, 2.6), p.node]));
  return { ...f, open: (a) => { for (const p of pivots) p.node.rotation.z = p.side * p.up * a; f.ship.updateMatrixWorld(true); } };
}
/** A made freighter: a round hull with two prongs before it, and a gap between them. */
const freighter = (): ReturnType<typeof made> => made([new THREE.CylinderGeometry(12, 12, 4, 40)], [solidBox(-4.5, 0, 15, 5, 3, 12)], [solidBox(4.5, 0, 15, 5, 3, 12)]);
const wedge = (): ReturnType<typeof made> => {
  const [n, a, b, c, d] = [[0, 0, 800], [450, -40, -800], [-450, -40, -800], [300, 120, -800], [-300, 120, -800]];
  return made([new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([n, a, b, n, c, a, n, b, d, n, d, c, a, c, b, b, c, d].flat(), 3))]);
};
const SIDES = [[0.01, 1, 0.02], [0.57, 0.82, 0.01], [0.02, 0.82, 0.57]].map(unit);
{
  /** How much of the places in either outline lie in both: the true one's, and that of the half dark places of `by`'s shade as it lies `t` metres behind. */
  const same = (of: ReturnType<typeof made>, by: ShipOutline, light: number[], t: number): number => {
    const own = shipOutlineOf(of.ship, of.model)!, size = own.texel * 72, inside = trueOf(of.tris(), own, light, size), { at } = shadeOf(by, light), n = 120;
    let [both, either] = [0, 0];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const [a, b] = [(i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5].map((x) => x * size), p = inside(a, b), q = at(a, t, b) > 0.5; if (p && q) both++; if (p || q) either++; }
    return both / either;
  };
  for (const [name, of, t] of [['fighter', fighter(), 50], ['freighter', freighter(), 50], ['great wedge', wedge(), 300]] as const) {
    of.ship.rotation.set(0.1, 0.5, 0.05);
    const own = shipOutlineOf(of.ship, of.model)!, got = SIDES.map((l) => same(of, own, l, t));
    // An ellipsoid as long, as high and as wide, in its place.
    const box = new THREE.Box3().setFromBufferAttribute(new THREE.Float32BufferAttribute((of.ship.rotation.set(0, 0, 0), of.tris()), 3)), s = box.getSize(new THREE.Vector3()), m = box.getCenter(new THREE.Vector3()).sub(of.ship.position);
    const egg = made([new THREE.SphereGeometry(0.5, 40, 24).scale(s.x, s.y, s.z).translate(m.x, m.y, m.z)]);
    for (const x of [of, egg]) { x.ship.rotation.set(0.1, 0.5, 0.05); x.ship.updateMatrixWorld(true); }
    const eggs = SIDES.map((l) => same(of, shipOutlineOf(egg.ship, egg.model)!, l, t));
    ok(got.every((x) => x > 0.87) && eggs.every((x) => x < 0.83), `the shade of a ${name} on a deck ${t} m behind it is its own outline, from above, from the side and from ahead (${got.map((x) => x.toFixed(2)).join(', ')} of the places the same; an ellipsoid in its place: ${eggs.map((x) => x.toFixed(2)).join(', ')})`);
  }
  // What tells a ship from another: the gap between the prongs is light, the prongs dark, and the wings lie to both sides of the body with light behind them.
  const f = freighter(), fr = shadeOf(shipOutlineOf(f.ship, f.model)!, [0, 1, 0]).at;
  // (Straight under, a metre across the plane is one across the ship, and one up it is one toward its rear; its middle lies four and a half metres before the round's.)
  const [gap, left, right, round] = [fr(0, 60, -14), fr(-4.5, 60, -14), fr(4.5, 60, -14), fr(0, 60, 6)];
  ok(gap < 0.35 && left > 0.8 && right > 0.8 && round > 0.95, `between a freighter's two prongs the deck is light (${gap.toFixed(2)} of the shade there, ${left.toFixed(2)} and ${right.toFixed(2)} under them and ${round.toFixed(2)} under the round)`);
}
{
  const f = fighter();
  f.open(0);
  const s = shipOutlineOf(f.ship, f.model)!;
  ok(Math.abs(s.long - 12) < 0.01 && s.riders.length === 5 && s.points.length / 3 > 500 && s.ends.at(-1) === s.points.length, `a fighter is kept as ${s.points.length / 3} points of its plating, each wing's own riding the wing`);
  // The same in steps, as the frame's timers take it: many small ones, and the ship may fly on between them.
  const work = shipOutlineWork(f.ship, f.model);
  let steps = 0;
  let last = work.next();
  for (; !last.done; last = work.next()) {
    steps++;
    f.ship.position.x += 5;
    f.ship.rotation.y += 0.01;
    f.ship.updateMatrixWorld(true);
  }
  ok(steps > 20 && last.value!.points.length === s.points.length && last.value!.points.every((v, i) => Math.abs(v - s.points[i]) < 1e-4), `worked in ${steps} steps while the ship flies on it comes to the same`);
  ok(shipOutlineOf(new THREE.Group(), new THREE.Group()) === null, 'a hull with no plating has none, and lays no shade');
  // Everything it draws stays inside its own picture's rim, and each softer picture holds as much of it as the finest.
  f.ship.rotation.set(0.3, 0.2, 0.7);
  f.open(0.3);
  shadeOf(s, SIDES[1]);
  const had = Array.from(C.CLOUD_GLOW.outlines.subarray(0, PIC), (h) => THREE.DataUtils.fromHalfFloat(h)), O = C.OUTLINE, sums: number[] = [];
  let rim = 0;
  for (let k = 0, x0 = 0; k < O.levels; k++) {
    const side = O.core / 2 ** k + O.rim;
    let sum = 0;
    for (let y = 0; y < O.up; y++) for (let x = 0; x < side; x++) { const v = had[y * O.across + x0 + x]; sum += v; if (x < 2 || y < 2 || x >= side - 2 || y >= side - 2) rim += v; }
    sums.push(sum * 4 ** k);
    x0 += side;
    if (k === O.levels - 1) ok(x0 === O.across, 'the pictures lie side by side and fill their row');
  }
  ok(rim === 0 && sums[0] > 100 && sums.every((x) => Math.abs(x / sums[0] - 1) < 0.03), `nothing of it reaches a picture's rim, and each softer one holds as much of the ship (${sums.map((x) => (x / sums[0]).toFixed(3)).join(', ')})`);
}
{
  // The ship turned: laid by what was drawn before, its shade is the one a picture drawn anew gives; level under the sun for good, rolled until it is asked for again.
  const K = R.GLOW_ROW_FIXED;
  const f = freighter(), s = shipOutlineOf(f.ship, f.model)!, places = Array.from({ length: 300 }, () => [44 * (rnd() - 0.5), 44 * (rnd() - 0.5)]);
  const all = (light: number[], kept: boolean): number[] => { const { at } = shadeOf(s, light, kept, 1.5); return places.map(([a, b]) => at(a, 80, b)); };
  const apart = (light: number[]): number => { const a = all(light, true), b = all(light, false); return Math.max(...a.map((x, i) => Math.abs(x - b[i]))); };
  const noon = [0, 1, 0];
  const turned = (light: number[], turn: () => void): { off: number; step: number } => { f.ship.rotation.set(0, 0, 0); f.ship.updateMatrixWorld(true); shadeOf(s, light); turn(); f.ship.updateMatrixWorld(true); const { off } = shadeOf(s, light, true); return { off, step: apart(light) }; };
  const level = [0.3, 1.2, 3].map((a) => turned(noon, () => { f.ship.rotation.y = a; f.ship.position.x += 500; }));
  ok(level.every((x) => x.off < 2e-3 && x.step < 0.15), `turning level under the sun, and flying on, a ship's shade turns with it for ever by the picture it has (${Math.max(...level.map((x) => x.off)).toExponential(1)} of a texel off; drawn anew it is another by ${Math.max(...level.map((x) => x.step)).toFixed(3)} at the worst place)`);
  let a = 0;
  const L = unit([0.4, 0.8, 0.1]), rolled = turned(L, () => { do { a += 0.002; f.ship.rotation.z = a; f.ship.updateMatrixWorld(true); layOutline(s); } while (LAID[9] < K.redraw); });
  const rough = turned(L, () => { f.ship.rotation.z = 0.5; });
  ok(a > 0.004 && a < 0.2 && rolled.step < 0.1 && rough.off > 2 && rough.step > 0.3, `rolling, it is laid down by the turned picture until that is ${K.redraw} of a texel off, ${((a * 180) / Math.PI).toFixed(1)} degrees on, and drawn anew then steps by ${rolled.step.toFixed(3)} at the worst place (half a radian on by the old picture: ${rough.step.toFixed(2)})`);
  // Wings that open: the picture no longer holds, and drawn again the wings stand apart.
  const x = fighter();
  x.open(0);
  const o = shipOutlineOf(x.ship, x.model)!, ahead = unit([0, 0.25, 1]);
  const shut = shadeOf(o, ahead).at(0, 60, 0) >= 0 ? Array.from({ length: 60 }, (_, i) => shadeOf(o, ahead, true).at(4.5, 60, (i - 30) * 0.2)) : [];
  x.open(0.4);
  const late = shadeOf(o, ahead, true).off, open = shadeOf(o, ahead), line = Array.from({ length: 60 }, (_, i) => open.at(4.5, 60, (i - 30) * 0.2));
  const lumps = (q: number[]): number => q.filter((v, i) => i > 0 && i + 1 < q.length && v > 0.1 && v >= q[i - 1] && v > q[i + 1]).length;
  ok(late > 3 && lumps(shut) === 1 && lumps(line) === 2, `wings that open are seen to (${late.toFixed(1)} texels off by the old picture), and drawn again ${lumps(line)} stand where ${lumps(shut)} lay`);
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
  // The ships that shade: over a deck, by day, no smaller than the slider says; the eight best.
  R.glowRowsNone();
  see(0, 2900, 0);
  const ten = Array.from({ length: 10 }, (_, i) => ship(`s${i}`, i * 40, 2800, -60 * i));
  for (const s of ten) s.engineShow.thrust.level = 0;
  const stands = (): number => { let n = 0; for (let i = 0; i < K.shapes; i++) if (K.shape[i * C.SHAPE_FLOATS + 10] > 0) n++; return n; };
  R.glowRows(ten, [], []);
  ok(stands() === 0, "a ship's outline is worked off the frame, a little at a time, the first time it is over a cloud");
  // (One hull after another, so however many there are a frame waits for one stretch of the work at the most.)
  const until = performance.now() + 20_000;
  const each: number[] = [];
  let most = 0;
  while (stands() < C.GLOW_SHIPS && performance.now() < until) {
    await new Promise((done) => setTimeout(done, 3));
    K.redrawn.fill(0);
    R.glowRows(ten, [], []);
    most = Math.max(most, K.redrawn.reduce((a, b) => a + b, 0));
    if (stands() !== (each.at(-1) ?? 0)) each.push(stands());
  }
  ok(each.at(-1) === 8 && each.length > 3 && most <= R.GLOW_ROW_FIXED.draws, `and one hull after another (${each.join(', ')}), no more than ${R.GLOW_ROW_FIXED.draws} pictures drawn in one frame`);
  for (let i = 0; i < 60; i++) R.glowRows(ten, [], []);
  const said8 = R.glowReport().shades as { of: string; offTexels: number }[];
  ok(K.shapes === 8 && stands() === 8 && new Set(said8.map((s) => s.of)).size === 8 && !said8.some((s) => s.of === 's9'), `of ten ships over a deck the eight whose shade is seen best shade it (${said8.map((s) => s.of).join(', ')})`);
  // Nothing turning, nothing is drawn; everything rolling, the one farthest off first, no more than its share of a frame, and none is left behind.
  K.redrawn.fill(0);
  for (let i = 0; i < 20; i++) R.glowRows(ten, [], []);
  const quiet = K.redrawn.reduce((a, b) => a + b, 0);
  let [late, drew] = [0, 0];
  for (let i = 0; i < 120; i++) {
    for (const s of ten) { s.group.rotation.z += 0.004; s.group.updateMatrixWorld(true); }
    K.redrawn.fill(0);
    R.glowRows(ten, [], []);
    const n = K.redrawn.reduce((a, b) => a + b, 0);
    drew += n;
    most = Math.max(most, n);
    if (i > 10) late = Math.max(late, ...(R.glowReport().shades as { offTexels: number }[]).map((s) => s.offTexels));
  }
  ok(quiet === 0 && drew > 20 && most <= R.GLOW_ROW_FIXED.draws && late < 1, `eight ships that hold still ask for no picture; eight that roll are drawn ${(drew / 120).toFixed(1)} a frame, never more than ${R.GLOW_ROW_FIXED.draws}, and none lies more than ${late.toFixed(2)} of a texel off`);
  // Only what was drawn anew goes to the card.
  {
    K.redrawn.fill(0);
    K.redrawn[3] = K.redrawn[6] = 1;
    const sent: number[][] = [], card = { initTexture: (t: THREE.Texture) => void sent.push([...(t as THREE.DataArrayTexture).layerUpdates]) };
    G.outlinePicture().clearLayerUpdates();
    G.sendOutlines(card);
    G.sendOutlines(card);
    ok(sent.length === 1 && sent[0].join() === '3,6' && K.redrawn.every((x) => x === 0), 'the card is sent the pictures drawn anew, and nothing where none was');
    G.outlinePicture().clearLayerUpdates();
  }
  // How dark: what the slider's power makes of a ship's own share, at the middle of its shade.
  const darkest = (o: number): number => K.shape[o + 10] * (1 - Math.exp(-K.shape[o + 11]));
  const huge = ship('huge', 0, 2800, -900);
  huge.engineShow.thrust.level = 0;
  huge.group.children[0].geometry = new THREE.BoxGeometry(900, 200, 1600);
  const laid = async (shade: number): Promise<number[]> => {
    C.GLOW_TUNE.shade = shade;
    R.glowRowsNone();
    for (let i = 0; i < 400; i++) { R.glowRows([ten[0], huge], [], []); if (i % 10 === 0) await new Promise((done) => setTimeout(done, 2)); }
    return [0, 1].map((i) => darkest(i * C.SHAPE_FLOATS)).sort((a, b) => a - b);
  };
  const life = await laid(1), start = await laid(C_SHADE), top = R.GLOW_ROW_FIXED.shadeMost;
  ok(life[0] < 0.12 && life[1] > 0.75 && start[0] > 0.4 && start[0] < 0.8 && start[1] > top - 0.01 && start[1] <= top + 1e-9, `in life the lit cloud round a fighter's shade fills it in and a great ship's is nearly whole (${life.map((x) => x.toFixed(2)).join(' and ')} of the sun taken); as the slider starts the fighter's is plain too (${start.map((x) => x.toFixed(2)).join(' and ')})`);
  ok(Math.abs(start[0] - top * (1 - (1 - 12 / (12 + 2 * R.GLOW_ROW_FIXED.shadeFill)) ** C_SHADE)) < 1e-6, "by the slider's own power of what it would be in life");
  R.glowRowsNone();
  for (let i = 0; i < 60; i++) R.glowRows(ten, [], []);
  C.GLOW_TUNE.shadeLeast = 20;
  for (let i = 0; i < 60; i++) R.glowRows(ten, [], []);
  ok(K.shapes === 0, 'and none smaller than the slider asks for');
  C.GLOW_TUNE.shadeLeast = 3;
  for (const s of ten) { s.group.position.y = 1000; s.group.updateMatrixWorld(true); }
  for (let i = 0; i < 60; i++) R.glowRows(ten, [], []);
  ok(K.shapes === 0, 'nor a ship with no cloud under it');
  for (const s of ten) { s.group.position.y = 2605; s.group.updateMatrixWorld(true); }
  for (let i = 0; i < 60; i++) { see(0, 2900, 0); R.GLOW_SEE[4] = 1; R.GLOW_SEE[5] = 0.03; R.glowRows(ten, [], []); }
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
  // The plain composite is the graph with every line that asks for the glow taken out: those lines are three, and stand by themselves, beside
  // the one that asks whether the fullest twin has room for the rays, which without the glow it always has.
  const asks = graph.split('\n').filter((l) => /glow/i.test(l) && !/^\s*\/\//.test(l));
  ok(asks.length === 4 && asks[0] === "  if (s.glow) m.name += 'Glow';" && asks[1] === '  const air: AirAsk = { shafts: s.shafts, rays: !(s.sheet && s.glow) || GPU_LIMITS.maxSampledTexturesPerShaderStage >= COMPOSITE_MOST };' && asks[2] === '    if (s.glow) {' && /^      tr\.assign\(vec4\(glowOver\(s\.glow, \{/.test(asks[3]), 'without the glow the composite is the program it always was: nothing of it is asked for outside its own two ifs');
  ok(/const glow = CLOUD_GLOW\.wanted \? \(sheet \? this\.compSheetGlowG : this\.compGlowG\) : null;/.test(march), 'the twin is drawn only on a frame the record asks for it');
  ok((march.match(/this\.glowTwins\(\)/g) ?? []).length === 1 && /void Promise\.all\(\[\.\.\.twins\.jobs, \.\.\.this\.sheetTwins\(\), \.\.\.this\.glowTwins\(\), \.\.\.kept\]\)/.test(march) && /for \(const g of \[\.\.\.both\(this\.compGlowG\), \.\.\.both\(this\.compSheetGlowG\)\]\) out\.push\(/.test(march), "and is built with the clouds' programs and drawn once with them behind the loading screen, never by a frame");
}

console.log(`cloudGlow: ${passed} checks passed`);
