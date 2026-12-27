// The far storms' cards (`cloudCards.ts`, `cloudCardsGpu.ts`): every check runs the game's own code, and what is compared with the build before
// loads that build's modules out of git.
//   1. The rule by which a storm passes from the march to its card, against a fine march of made-up rays: in doubles, and in the card's floats through
//      the very operations its programs are made with (`CARD_NODE`).
//   2. The window: every place of a storm and its anvil lies inside it, at every age, near, far and overhead; a texel's way and its angles are one another's
//      other way; the places in the picture and their rims never meet; the cards near to far.
//   3. With the cards off, every row of the storms' list, of the slice's numbers, of the bands and of the march's numbers is the build before's to the bit
//      on every world with a climate of its own.
//   4. The two reaches: a storm between them is known (listed, its slice written) and marched by none (no band, no reach); the card's reach is a storm's
//      way in, and one for the march alone moves nothing but the march's.
//   5. The card's frame: whose storm it is, its rows drawn once each, whole in one frame's stead, the same storm made twice the same, its place from the
//      camera as the camera moves and its clouds drift; let go with its storm; no number made in a frame.
//   6. The programs: with the cards off nothing of them is in one, and with them on every one that may be drawn reads them, within the card's bindings.
//
// Run: node tools/swg/tests/cloudCards.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { Nd, standInMakers } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The build the cards were cut from. */
const BASE = '800953b';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);
const tree = async (base: string): Promise<Any> => ({
  CL: await load(base, 'sky/clouds/cloudClimate.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  ST: await load(base, 'sky/clouds/cloudStorm.ts'),
  TB: await load(base, 'sky/clouds/cloudStormTable.ts'),
  SL: await load(base, 'sky/clouds/cloudStormSlice.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  BK: await load(base, 'sky/clouds/cloudBake.ts'),
  MA: await load(base, 'sky/clouds/cloudMarch.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const K = await load(NEW, 'sky/clouds/cloudCards.ts');
const { CARD_NUM, CARD_TUNE, CARD_ASK, CARD_NOW, CARDS, CARD_PIECE } = K;
ok(CARD_TUNE.on === 0 && CARD_TUNE.from === 0, 'the cards start off, storms marched to the quality\'s own reach');
const src = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');
const GPU_TEXT = src('src/sky/clouds/cloudCardsGpu.ts');
const MARCH = src('src/sky/clouds/cloudMarch.ts');

let seed = 7;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const span = (lo: number, hi: number): number => lo + (hi - lo) * rnd();

// ------------------------------------------------------------------------------------------------ 1. the rule
/** The card's operations as its programs are made with them, over the stand-in of its nodes, in floats. */
const NODE: Any = (() => {
  const head = 'export const CARD_NODE: CardOps<Any> = ';
  const at = GPU_TEXT.indexOf(head) + head.length;
  const text = GPU_TEXT.slice(at, GPU_TEXT.indexOf('\n};\n', at) + 2);
  const lift = (a: Any): Nd => (typeof a === 'number' ? new Nd([a], true) : a);
  const each = (fn: (x: number) => number) => (a: Any): Nd => new Nd(lift(a).n.map(fn), true);
  const mk: Record<string, unknown> = { ...standInMakers(true), exp: each(Math.exp), sqrt: each(Math.sqrt), sin: each(Math.sin), cos: each(Math.cos), atan: (y: Any, x: Any) => lift(y).op(lift(x), Math.atan2) };
  const names = Object.keys(mk).filter((k) => new RegExp(`\\b${k}\\(`).test(text));
  return new Function(...names, `return ${text};`)(...names.map((n) => mk[n]));
})();
const flt = (v: number): Nd => new Nd([v], true);
{
  const S0 = 64_000;
  const S1 = 80_000;
  const depth = (lo: number, hi: number): number => Math.exp(span(Math.log(lo), Math.log(hi)));
  type Thing = { a: number; b: number; tau: number; l: number; storm: boolean };
  const storm = (a: number, w: number, tau: number): Thing => ({ a: a * 1000, b: (a + w) * 1000, tau, l: span(0.4, 1), storm: true });
  const heap = (a: number, w: number, tau: number): Thing => ({ a: a * 1000, b: (a + w) * 1000, tau, l: span(0.2, 0.6), storm: false });
  // (Rays through storms and fair heaps in and about the band; each class with the share of its rays that may stand more than a tenth of a storm's light off.)
  const CLASSES: [string, number, () => Thing[]][] = [
    ['one storm, nothing else', 0.004, () => [storm(span(45, 92), span(5, 18), depth(0.3, 500))]],
    ["one thin storm's edge across the start of the band", 0.045, () => [storm(span(54, 63), span(8, 18), depth(0.3, 3))]],
    ['a heap in the band before a storm', 0.001, () => { const h = heap(span(64, 74), span(1, 2.5), depth(0.3, 30)); return [h, storm(h.b / 1000 + span(1, 12), span(5, 18), depth(0.3, 500))]; }],
    ['a heap in the band behind a storm', 0.001, () => { const s = storm(span(58, 68), span(4, 8), depth(0.3, 500)); return [s, heap(s.b / 1000 + span(0.5, 3), span(1, 2), depth(0.3, 30))]; }],
    ['two storms, one behind the other', 0.04, () => { const s = storm(span(58, 74), span(5, 12), depth(0.3, 500)); return [s, storm(s.b / 1000 + span(1, 10), span(5, 14), depth(0.3, 500))]; }],
  ];
  const walk = (things: Thing[], to: number, step: number, jit: number, each: (t: number, ts: number, th: number, l: number) => void): void => {
    for (let t = 40_000 + step * jit; t < to; t += step) {
      let ts = 0;
      let th = 0;
      let ls = 0;
      for (const s of things) {
        const x = Math.min(s.b, t + step, to) - Math.max(s.a, t);
        if (!(x > 0)) continue;
        const q = (s.tau * x) / (s.b - s.a);
        ls += q * s.l;
        if (s.storm) ts += q;
        else th += q;
      }
      if (ts + th > 0) each(t + step / 2, ts, th, ls / (ts + th));
    }
  };
  /** Everything marched finely: what gets through, and the light. */
  const truth = (things: Thing[]): [number, number] => {
    let T = 1;
    let L = 0;
    walk(things.map((s) => (s.storm || s.a < S1 ? s : { ...s, tau: 0 })), 115_000, 40, 0, (_t, ts, th, l) => {
      const e = Math.exp(-(ts + th));
      L += T * (1 - e) * l;
      T *= e;
    });
    return [T, L];
  };
  /** The game's own rule: the cards added up near to far, the march in steps of `step`, and the cards laid as its last step. */
  const drawn = <T>(o: Any, k: (v: number) => T, num: (v: T) => number, things: Thing[], step: number, jit: number): [number, number] => {
    const cards = things
      .filter((s) => s.storm)
      .map((s) => {
        let T1 = 1;
        let dd = 0;
        for (let i = 0; i < 48; i++) {
          const e = Math.exp(-s.tau / 48);
          dd += T1 * (1 - e) * (s.a + ((i + 0.5) / 48) * (s.b - s.a));
          T1 *= e;
        }
        return { a: 1 - T1, l: s.l * (1 - T1), d: dd / (1 - T1) };
      })
      .sort((x, y) => x.d - y.d);
    let S: Any = { C: k(0), W: k(0), D: k(0), P: k(1), dn: k(1e9) };
    for (const c of cards) S = K.cardOnto(o, S, k(c.l), k(c.a), k(c.d), K.cardShareOf(o, k(c.d), k(S0), k(S1)));
    let T1 = k(1);
    let L = k(0);
    let G = k(0);
    let Tn = k(1);
    walk(things, S1, step, jit, (t, ts, th, l) => {
      const q = k(ts / (ts + th));
      const all = k(ts + th);
      const e = o.exp(o.sub(k(0), all));
      const seen = K.cardSeenOf(o, q, K.cardShareOf(o, k(t), k(S0), k(S1)));
      const hid = o.mul(o.mul(T1, o.sub(k(1), e)), seen);
      L = o.add(L, o.mul(hid, k(l)));
      G = o.add(G, hid);
      T1 = o.mul(T1, e);
      Tn = o.mul(Tn, K.cardClearOf(o, k(t), S.dn, k(S0), q, all));
    });
    return [num(K.cardThroughOf(o, G, Tn, S.W)), num(o.add(L, o.mul(S.C, Tn)))];
  };
  const said: string[] = [];
  let bad = 0;
  let apart = 0;
  for (const [name, most, make] of CLASSES) {
    for (const step of [1150, 100]) {
      seed = 7;
      const rays = 3000;
      let off = 0;
      for (let i = 0; i < rays; i++) {
        const things = make();
        const [Ta, La] = truth(things);
        const j = rnd();
        const [T1, L1] = drawn(CARD_NUM, (v: number) => v, (v: number) => v, things, step, j);
        if (Math.max(Math.abs(T1 - Ta), Math.abs(L1 - La)) > 0.1) off++;
        if (step === 1150 && i < 700) {
          const [T2, L2] = drawn(NODE, flt, (v: Nd) => v.n[0], things, step, j);
          apart = Math.max(apart, Math.abs(T2 - T1), Math.abs(L2 - L1));
        }
      }
      if (off / rays > most) bad++;
      said.push(`${name}, ${step} m steps: ${((100 * off) / rays).toFixed(1)}%`);
    }
  }
  ok(bad === 0, `the rule holds a storm whole as it passes to its card: rays more than a tenth off a fine march of them (${said.join('; ')})`);
  ok(apart < 2e-4, `the card's own operations in its own floats give the same (the farthest apart ${apart.toExponential(1)})`);
  // The ends: a march with no card in its way is today's sums to the bit; a storm before the band is the march's alone, one past the reach its card's.
  const one = K.cardSeenOf(CARD_NUM, 0, 0.3) === 1 && K.cardSeenOf(CARD_NUM, 1, 1) === 1 && K.cardShareOf(CARD_NUM, S0, S0, S1) === 1 && K.cardShareOf(CARD_NUM, 1000, S0, S1) === 1 && K.cardShareOf(CARD_NUM, S1, S0, S1) === 0 && K.cardShareOf(CARD_NUM, 1e6, S0, S1) === 0;
  ok(one, 'a storm to the start of the band is the whole of itself in the march and nought of its card, past the reach the other way round, and fair cloud is always whole');
}

// ------------------------------------------------------------------------------------------------ 2. the window
{
  const o = CARD_NUM;
  const I = new K.CardWindowIn();
  const W = new K.CardWindow();
  let out = 0;
  let outCircle = 0;
  let points = 0;
  let turned = 0;
  let widest = 0;
  let inside = 0;
  let overhead = 0;
  let floats = 0;
  for (let c = 0; c < 900; c++) {
    // (Every third overhead or close by; the rest anywhere out to the cards' reach.)
    const d = c % 3 === 0 ? span(0, 14_000) : span(14_000, 110_000);
    const b = span(0, 2 * Math.PI);
    const age = rnd();
    const grown = Math.min(1, age * 3);
    I.x = d * Math.sin(b);
    I.z = d * Math.cos(b);
    // (Every other one from the ground, so a near one stands overhead.)
    const eye = c % 2 === 0 ? span(0, 300) : span(300, 9000);
    I.foot = 600 - eye;
    I.base = 900 - eye;
    I.top = 900 - eye + grown * span(9000, 14_500);
    I.body = span(5000, 13_000);
    const anvil = age > 0.3;
    I.half = anvil ? span(4000, 16_000) : 0;
    I.down = anvil ? span(8000, 26_000) : 0;
    I.up = anvil ? span(2000, 8000) : 0;
    const w = span(0, 2 * Math.PI);
    I.ax = Math.cos(w);
    I.az = Math.sin(w);
    I.under = I.base + 0.5 * (I.top - I.base);
    I.leanX = span(-0.4, 0.4);
    I.leanZ = span(-0.4, 0.4);
    K.cardWindowInto(I, W);
    // (An eye in the storm itself, inside its circle between its foot and its top, has no window that holds it; one under it has.)
    const under = Math.hypot(W.cx, W.cz) < W.r;
    const within = under && I.foot < 0 && I.top > 0;
    if (within) inside++;
    else if (under) overhead++;
    else widest = Math.max(widest, W.da);
    const B = K.cardFrameOf(o, W.hx, W.hz, W.c, W.s);
    for (let i = 0; i < 60; i++) {
      // A place of its body, or of its anvil.
      const t = span(0, 2 * Math.PI);
      const r = Math.sqrt(rnd());
      let x: number;
      let y: number;
      let z: number;
      if (anvil && i % 2 === 0) {
        const l = r * Math.cos(t) * (Math.cos(t) > 0 ? I.down : I.up);
        const q = r * Math.sin(t) * I.half;
        x = l * I.ax - q * I.az;
        z = l * I.az + q * I.ax;
        y = span(I.under, I.top);
      } else {
        x = r * I.body * Math.cos(t);
        z = r * I.body * Math.sin(t);
        y = span(I.foot, I.top);
      }
      const h = Math.max(0, y - I.base);
      x += I.x + I.leanX * h;
      z += I.z + I.leanZ * h;
      points++;
      const [a, e] = K.cardAnglesOf(o, B, x, y, z);
      if (!within && !(a >= W.a0 && a <= W.a0 + W.da && e <= W.e1 && e >= W.e1 - W.de)) out++;
      if ((x - W.cx) ** 2 + (z - W.cz) ** 2 > (W.r * 1.0001) ** 2) outCircle++;
      // The way of those angles is the way to the place.
      const v = K.cardWayOf(o, B, a, e);
      const len = Math.sqrt(x * x + y * y + z * z);
      turned = Math.max(turned, Math.abs(v[0] - x / len), Math.abs(v[1] - y / len), Math.abs(v[2] - z / len));
      if (i === 0) {
        const BN = K.cardFrameOf(NODE, flt(W.hx), flt(W.hz), flt(W.c), flt(W.s));
        const [an, en] = K.cardAnglesOf(NODE, BN, flt(x), flt(y), flt(z));
        const vn = K.cardWayOf(NODE, BN, an, en);
        floats = Math.max(floats, ...[0, 1, 2].map((q) => Math.abs(vn[q].n[0] - v[q])));
      }
    }
  }
  ok(out === 0 && outCircle === 0 && overhead > 50 && inside < 200, `a card's window and its level circle hold every place of its storm and its anvil: ${points} places of 900 storms of every age, to 110 km off, ${overhead} of them overhead (the widest window of one that is not ${((widest * 180) / Math.PI).toFixed(0)} degrees; the ${inside} seen from inside the storm are left out)`);
  ok(turned < 1e-9 && floats < 5e-6, `the way of a place's angles is the way to that place (off by ${turned.toExponential(1)}; in the card's floats ${floats.toExponential(1)})`);
  // The places: none on another, none off the picture, a full picture answers none.
  let clash = 0;
  let none = 0;
  for (let c = 0; c < 200; c++) {
    K.CARD_TAKEN.fill(0);
    const taken: number[][] = [];
    for (let i = 0; i < 30; i++) {
      const w = 1 + Math.floor(rnd() * 4);
      const h = 1 + Math.floor(rnd() * 3);
      K.cardPlaceInto(w, h, 8, 8);
      const [x, y] = K.CARD_AT;
      if (x < 0) {
        none++;
        continue;
      }
      if (x + w > 8 || y + h > 8 || taken.some(([x2, y2, w2, h2]) => x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h)) clash++;
      taken.push([x, y, w, h]);
    }
  }
  ok(clash === 0 && none > 0, `the cards' places in the picture never lie on one another nor over its edge, and one with no room is given none (${none} of 6000)`);
  const d = Float64Array.from({ length: 24 }, () => span(20_000, 110_000));
  const at = new Int32Array(24);
  K.cardOrderInto(d, 24, at);
  ok(new Set(at).size === 24 && at.every((v, i) => i === 0 || d[at[i - 1]] <= d[v]), 'the cards are laid near to far');
}

// ------------------------------------------------------------------------------------------------ a tree's frame as numbers
type Row = [string, ArrayLike<number>];
/** The numbers of a record of vectors, matrices, arrays and typed arrays, a row of them a name (a table's hundred thousand compared as one). */
function numbersOf(v: unknown, path: string, out: Row[]): void {
  if (v instanceof THREE.Vector4) out.push([path, [v.x, v.y, v.z, v.w]]);
  else if (v instanceof THREE.Matrix3) out.push([path, v.elements.slice()]);
  else if (Array.isArray(v)) v.forEach((e, i) => numbersOf(e, `${path}[${i}]`, out));
  else if (ArrayBuffer.isView(v)) out.push([path, (v as unknown as Float64Array).slice()]);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) numbersOf((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  else if (typeof v === 'number') out.push([path, [v]]);
}
/** Everything the card, the march and the slice read of a tree's frame: its list, its slice's numbers, its bands, its stack, its march's uniforms, its bake's floor. */
function frameNumbers(T: Any): Row[] {
  const r = T.RUN.CLOUD_RUN;
  const out: Row[] = [];
  const n = T.TB.STORM_LIST_N[0] as number;
  numbersOf({ n: T.TB.STORM_LIST_N, list: T.TB.STORM_LIST.slice(0, n * T.TB.STORM_LIST_FLOATS), table: T.TB.STORM_TABLE, hero: T.TB.STORM_HERO }, 'storms', out);
  numbersOf({ layers: T.ST.STORM_LAYERS, near: T.ST.STORM_NEAR, band: T.ST.STORM_BAND, bandIn: T.ST.STORM_BAND_IN, count: T.ST.STORM_COUNT, march: T.ST.MARCH_COUNT }, 'deck', out);
  numbersOf({ u: T.SL.STORM_SLICE_U, was: T.SL.STORM_SLICE_WAS, whole: T.SL.STORM_WHOLE, moved: T.SL.STORM_SLICE_MOVED }, 'slice', out);
  numbersOf({ stack: r.stackF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, tops: r.sf.bandTop, drift: r.fullDrift, full: r.fullWant ? 1 : 0, nBands: r.bands }, 'run', out);
  const M = T.MA;
  M.writeDials(M.CLOUD_U);
  M.writeReachInto(M.CLOUD_U, r.stackF, r.count);
  M.writeWayInto(M.CLOUD_U);
  numbersOf(M.CLOUD_U, 'u', out);
  return out;
}
const differing = (a: Row[], b: Row[]): string[] => {
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`${a.length} and ${b.length} rows`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const [n, x] = a[i];
    const [m, y] = b[i];
    if (n !== m || x.length !== y.length) bad.push(`${n} (${x.length}) and ${m} (${y.length})`);
    for (let k = 0; k < Math.min(x.length, y.length); k++) if (!Object.is(x[k], y[k])) bad.push(`${n}[${k}] ${x[k]} / ${y[k]}`);
  }
  return bad;
};
const setIn = (T: Any, tau: number, cam: number[]): void => {
  const I = T.RUN.CLOUD_IN;
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
const attach = (T: Any, world: string, tau: number, cam: number[]): void => {
  setIn(T, tau, cam);
  T.RUN.CLOUD_RUN.attach({ planetId: world, packId: world, weights: T.WS.climateFor(world, 5), groundY: 12.5, renderer: null });
};
const stand = (T: Any, spec: Record<string, unknown> | null): string[] => T.RUN.cloudsDebug({ storm: spec }).said ?? [];

// ------------------------------------------------------------------------------------------------ 3. off: the build before to the bit
{
  const worlds = N.CL.climateWorlds() as string[];
  const bad: string[] = [];
  let frames = 0;
  let listed = 0;
  let storms = 0;
  let numbers = 0;
  for (const w of worlds) {
    const t0 = 1_796_000_000.5 + 977 * frames;
    for (const T of [N, O]) attach(T, w, t0, [100, 120, 200]);
    for (const [level, cam, dt] of [[1, [100, 120, 200], 0], [2.6, [-7000.5, 900.25, 5000.5], 700], [3.7, [31_000.25, 3000.5, -22_000.5], 2100]] as [number, number[], number][]) {
      for (const by of level === 1 ? [null, 45] : [78, 84]) {
        const mine: Row[][] = [];
        for (const T of [N, O]) {
          setIn(T, t0 + dt + (by ?? 0), cam);
          T.RUN.CLOUD_RUN.holdLevel(level);
          T.RUN.CLOUD_RUN.holdNow();
          stand(T, by === null ? null : { at: 'here', km: by, bearing: 40 + by, age: 0.4 });
          for (let f = 0; f < 3; f++) T.RUN.CLOUD_RUN.frame();
          mine.push(frameNumbers(T));
        }
        frames++;
        numbers += mine[0].reduce((s, [, v]) => s + v.length, 0);
        listed += N.TB.STORM_LIST_N[0];
        storms += N.ST.STORM_COUNT[0];
        if (N.ST.STORM_KNOWN[0] !== N.ST.STORM_COUNT[0] || (N.ST.STORM_FAR as Float64Array).some((v) => v !== 0)) bad.push(`${w}: a storm deck flagged past the march`);
        bad.push(...differing(mine[0], mine[1]).map((d) => `${w} level ${level} storm ${by}: ${d}`));
      }
    }
    for (const T of [N, O]) {
      stand(T, null);
      T.RUN.CLOUD_RUN.detach();
    }
  }
  ok(worlds.length === 14 && listed > 200 && storms > 50 && bad.length === 0, `cards off: every row of the storms' list, the slice's numbers, the bands, the stack and the march's numbers are ${BASE}'s to the bit on all ${worlds.length} worlds (${frames} frames, ${listed} storms listed, ${storms} storm decks marched, ${numbers} numbers; differing: ${bad.slice(0, 5).join('; ') || 'none'})`);
}

// ------------------------------------------------------------------------------------------------ 4. the two reaches
const CAM = [100, 120, 200];
const TAU = 1_796_400_000.5;
/** The one world of what follows, a storm alone in it: a level that bears none of its own. */
const alone = (T: Any, km: number, age = 0.4, tau = TAU, cam = CAM): void => {
  setIn(T, tau, cam);
  T.RUN.CLOUD_RUN.holdLevel(0);
  T.RUN.CLOUD_RUN.holdNow();
  stand(T, { at: [CAM[0] + km * 1000, CAM[2]], age });
  for (let f = 0; f < 3; f++) T.RUN.CLOUD_RUN.frame();
};
for (const T of [N, O]) {
  attach(T, 'kashyyyk', TAU, CAM);
  // (A storm is stood in a deck the run has read.)
  T.RUN.CLOUD_RUN.frame();
}
{
  // (Which of the decks holds the storm.)
  alone(N, 100);
  const deck = N.TB.STORM_STAND[1] as number;
  const only = N.ST.STORM_ONLY[deck] > 0.5;
  const off = { known: N.ST.STORM_KNOWN[0], n: N.TB.STORM_LIST_N[0] };
  CARD_TUNE.on = 1;
  /** A storm so far off along its anvil's own way: past nought its anvil lies away from the eye, under it toward the eye. */
  const at = (km: number): Any => {
    alone(N, 100);
    const [ax, az] = N.TB.STORM_STAND.subarray(5, 7);
    stand(N, { at: [CAM[0] + km * 1000 * ax, CAM[2] + km * 1000 * az], age: 0.4 });
    for (let f = 0; f < 3; f++) N.RUN.CLOUD_RUN.frame();
    const M = N.MA;
    M.writeReachInto(M.CLOUD_U, N.RUN.CLOUD_RUN.stackF, N.RUN.CLOUD_RUN.count);
    return { known: N.ST.STORM_KNOWN[0], drawn: N.ST.STORM_COUNT[0], far: N.ST.STORM_FAR[deck], listed: N.TB.STORM_LIST_N[0], top: N.RUN.CLOUD_RUN.sf.bandTop[deck], reach: M.CLOUD_U.rch[deck].x, layer: N.ST.STORM_LAYERS[deck * 4] };
  };
  const far = at(109);
  const part = at(-109);
  const past = at(140);
  const mid = at(60);
  ok(only && off.n === 0 && far.known === 1 && far.drawn === 0 && far.far === 1 && far.listed === 1 && far.layer > 0.5 && far.reach === 0 && far.top === -1e9, `a storm 109 km off is known (listed, its deck a storm layer whose slice is written) while the cards are on, and marched by none: no band, no reach (${JSON.stringify(far)})`);
  ok(part.drawn === 1 && part.far === 0 && part.listed === 1, `as far off with its anvil toward the eye its near end comes within the ease of the march's reach, and its deck keeps a band (${JSON.stringify(part)})`);
  ok(past.known === 0 && past.listed === 0 && mid.drawn === 1 && mid.far === 0 && mid.reach === N.TU.CLOUD_TUNE.stormReach, `one past the cards' reach is not known, and one at 60 km is marched as it was (${JSON.stringify(past)}, ${JSON.stringify(mid)})`);
  // The march's reach alone moved: the list and the slice stand; and no band of the march's ever holds what the list has only for a card.
  CARD_TUNE.from = 30_000;
  const near = at(60);
  CARD_TUNE.from = 0;
  ok(near.known === 1 && near.drawn === 0 && near.listed === 1 && N.TB.LIST_REACH[0] === CARD_TUNE.reach, 'the number the march takes a storm to is its own: at 30 km one at 60 is its card\'s alone');
  // Marched to the band, a deck with a card laid thins nowhere.
  alone(N, 70);
  CARD_NOW[0] = 1;
  N.MA.writeReachInto(N.MA.CLOUD_U, N.RUN.CLOUD_RUN.stackF, N.RUN.CLOUD_RUN.count);
  const r = N.MA.CLOUD_U.rch[deck];
  const plain = N.MA.CLOUD_U.rch.filter((_: Any, i: number) => i !== deck && i < N.RUN.CLOUD_RUN.count);
  ok(Math.abs(r.x - r.y - K.CARD_FADE) < 1e-6 && plain.every((v: Any) => Math.abs(v.x - v.y - K.CARD_FADE) > 0.3) && N.MA.CLOUD_U.t1.y === K.CARD_END, `with a card laid the storm deck thins over no distance (its last ${r.x - r.y} m, the mark its share of a step is known by, which no other layer's fade is), and the ray's end stands past the card`);
  CARD_NOW[0] = 0;
  CARD_TUNE.on = 0;
}

// ------------------------------------------------------------------------------------------------ 5. the card's frame
const four = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());
const make = four(K.CARD_MAKE);
const lay = four(K.CARD_MOST * K.CARD_LAY);
const now = new THREE.Vector4();
{
  const run = N.RUN.CLOUD_RUN;
  CARD_TUNE.on = 1;
  CARD_ASK.can = false;
  alone(N, 100);
  ok(CARDS[K.CARD_MAKING] === 0, 'no card is begun before its program stands');
  CARD_ASK.can = true;
  CARD_ASK.lay = true;
  /** The card made whole from here, the camera at `cam` and moving by `step` a frame: how often each texel was drawn, its frames, and the most texels one drew. */
  const made = (cam: number[], step = 0): { texels: Int32Array; frames: number; most: number; eyes: number[][] } => {
    run.frame();
    const wide = CARDS[K.CARD_MAKING + K.K_W] + 2 * K.CARD_RIM;
    const high = CARDS[K.CARD_MAKING + K.K_H] + 2 * K.CARD_RIM;
    const texels = new Int32Array(wide * high);
    let most = 0;
    const eyes: number[][] = [];
    let frames = 0;
    while (CARDS[K.CARD_MAKING] > 0 && frames < 5000) {
      N.RUN.CLOUD_IN.camX = cam[0] + step * frames;
      N.RUN.CLOUD_IN.tau += 1 / 60;
      run.frame();
      const I = N.RUN.CLOUD_IN;
      K.cardsInto({ x: I.camX, y: I.camY, z: I.camZ }, run.stackF, make, lay, now);
      // (The making eye in the storm's own drifting frame, from the camera's place and the vector the program reads.)
      const io = make[1].w * N.TB.STORM_IN_FLOATS;
      eyes.push([I.camX + make[1].x - N.TB.STORM_IN[io + 1], I.camY + make[1].y, I.camZ + make[1].z - N.TB.STORM_IN[io + 2], make[2].x, make[2].y, make[3].x, make[3].y, make[4].z]);
      K.cardPieceInto();
      const [x, y, w, h] = CARD_PIECE;
      // (Past its last row or column another card may stand, or the picture's edge.)
      if (x + w > wide || y + h > high) texels.fill(-1);
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) texels[j * wide + i]++;
      if (w * h > most) most = w * h;
      K.cardPieceDrawn();
      frames++;
    }
    return { texels, frames, most, eyes };
  };
  const first = made(CAM);
  const kept = CARDS.slice(0, K.CARD_FLOATS);
  ok(CARDS[0] === 2 && CARD_ASK.made === 1 && first.texels.every((v) => v === 1) && first.frames > 20 && first.most <= K.CARD_SIZE.texels, `a storm's card is made over ${first.frames} frames of ${first.most} texels at the most, each of its ${first.texels.length} drawn once (${kept[K.K_W]} by ${kept[K.K_H]} at ${((kept[K.K_SHARP] * Math.PI) / 180).toFixed(0)} a degree), and stands whole at the last`);
  K.cardsInto({ x: CAM[0], y: CAM[1], z: CAM[2] }, run.stackF, make, lay, now);
  ok(now.z === 1 && now.w === 1 && CARD_NOW[0] === 1 && now.y === N.TU.CLOUD_TUNE.stormReach && now.x === K.CARD_BAND_FROM * now.y, 'and is laid from then on, the storm passing to it over the last fifth of the march\'s reach');
  // Flown past at 220 m/s while it is made: every piece's eye is one eye.
  CARD_ASK.again = true;
  setIn(N, TAU, CAM);
  const flown = made(CAM, 220 / 60);
  const spread = Math.max(...flown.eyes[0].map((v, i) => Math.max(...flown.eyes.map((e) => Math.abs(e[i] - v)))));
  ok(flown.frames > 20 && CARD_ASK.made === 2 && spread < 1e-6, `made again while the eye flies by at 220 m/s and the clouds drift, every piece of it is seen from one place (${spread.toExponential(1)} m apart)`);
  // The same storm made twice from the same place and time: the same numbers, whichever of the picture's places it stands in.
  const twice: number[][] = [];
  for (let i = 0; i < 2; i++) {
    setIn(N, TAU, CAM);
    CARD_ASK.again = true;
    made(CAM);
    const c = Array.from(CARDS.slice(0, K.CARD_FLOATS));
    for (const k of [K.K_X, K.K_Y, K.K_SQ, K.K_SQ + 1, K.K_NOW]) c[k] = 0;
    twice.push(c);
  }
  const places = Math.floor(CARDS[K.K_X]) % 4 === K.CARD_RIM && Math.floor(CARDS[K.K_Y]) % 4 === K.CARD_RIM;
  ok(twice[0].every((v, i) => Object.is(v, twice[1][i])) && places, 'the same storm made twice is the same card to the bit but for where in the picture it stands, always at the same place of a four by four tile');
  // Seen from where it was made, the storm's core stands at its own distance and way; moved and drifted, where the storm now is.
  let worst = 0;
  for (const [dx, dy, dz, dt] of [[0, 0, 0, 0], [3000, 200, -2500, 40], [-9000, 1500, 4000, 300]]) {
    setIn(N, TAU + dt, [CAM[0] + dx, CAM[1] + dy, CAM[2] + dz]);
    run.frame();
    const I = N.RUN.CLOUD_IN;
    K.cardsInto({ x: I.camX, y: I.camY, z: I.camZ }, run.stackF, make, lay, now);
    // The storm's core from the camera by the list, against the card's: the camera from the making eye, less the core from the making eye.
    const core = [N.TB.STORM_LIST[1], N.TB.STORM_LIST[2]];
    const mine = [-lay[1].x - CARDS[K.K_EYE], -lay[1].z - CARDS[K.K_EYE + 2]];
    worst = Math.max(worst, Math.abs(core[0] - mine[0]), Math.abs(core[1] - mine[1]));
  }
  ok(N.TB.STORM_LIST_N[0] === 1 && worst < 0.1, `a card stands with its storm as the eye moves and the clouds drift (${worst.toExponential(1)} m off at the most)`);
  // Not laid by programs that do not read it; gone with its storm, and with the switch.
  CARD_ASK.lay = false;
  K.cardsInto({ x: CAM[0], y: CAM[1], z: CAM[2] }, run.stackF, make, lay, now);
  const unread = now.z === 0 && CARD_NOW[0] === 0;
  CARD_ASK.lay = true;
  stand(N, null);
  run.frame();
  run.frame();
  const letGo = CARDS[0] === 0;
  alone(N, 100);
  made(CAM);
  const back = CARDS[0] === 2;
  CARD_TUNE.on = 0;
  run.frame();
  ok(unread && letGo && back && CARDS[0] === 0 && CARD_NOW[0] === 0, 'no card is laid while a program that does not read them may be drawn; one is let go with its storm, and all of them with the switch');
  // A sky with storms of its own: one of them has the card, and the one stood by hand takes it over, whether the other's is laid or still being made.
  CARD_TUNE.on = 1;
  stand(N, null);
  run.holdLevel(4);
  run.holdNow();
  run.frame();
  run.frame();
  const mineAt = [CAM[0] + 85_000, CAM[2] - 9000];
  const coreOff = (o: number): number => Math.hypot(CARDS[o + K.K_CORE] - (N.TB.STORM_STAND[2] as number), CARDS[o + K.K_CORE + 1] - (N.TB.STORM_STAND[3] as number));
  const own = made(CAM).frames > 0 && CARDS[0] === 2;
  const theirs = Array.from(CARDS.slice(K.K_CORE, K.K_CORE + 2));
  stand(N, { at: mineAt, age: 0.4 });
  for (let f = 0; f < 3; f++) run.frame();
  const during = CARDS[0] === 2 && CARDS[K.K_CORE] === theirs[0] && CARDS[K.CARD_MAKING] === 1 && coreOff(K.CARD_MAKING) < 1000 && coreOff(0) > 5000;
  made(CAM);
  const mineLaid = CARDS[0] === 2 && coreOff(0) < 1000;
  run.frame();
  const still = CARDS[K.CARD_MAKING] === 0;
  stand(N, null);
  K.cardsDrop();
  run.frame();
  run.frame();
  const begun = CARDS[K.CARD_MAKING] === 1;
  stand(N, { at: mineAt, age: 0.4 });
  for (let f = 0; f < 4; f++) run.frame();
  const turned = begun && CARDS[K.CARD_MAKING] === 1 && coreOff(K.CARD_MAKING) < 1000;
  ok(own && during && mineLaid && still && turned, `a storm stood by hand takes the card over from one of the sky's own (that one's stays laid till the new one is whole), and none is made of the other's again (${JSON.stringify({ own, during, mineLaid, still, turned, listed: N.TB.STORM_LIST_N[0] })})`);
  CARD_TUNE.on = 0;
  CARD_ASK.can = CARD_ASK.lay = false;
}
for (const T of [N, O]) {
  stand(T, null);
  T.RUN.CLOUD_RUN.detach();
}

{
  // (Past a card's last row and column another card may stand, or the picture's edge: a card of any size is drawn to its last texel and no further, each
  // once, by whole pairs of rows and columns, a frame's piece not dividing it; whether a piece is a part of a pair of rows or many pairs.)
  const o = K.CARD_MAKING;
  const texels = K.CARD_SIZE.texels;
  let wrong = 0;
  let uneven = 0;
  let sizes = 0;
  for (const per of [140, 190, 240, 2500, 9000]) {
    K.CARD_SIZE.texels = per;
    for (let w = 60; w <= 1020; w += 193) {
      for (let h = 40; h <= 508; h += 39) {
        CARDS[o] = 1;
        CARDS[o + K.K_W] = w;
        CARDS[o + K.K_H] = h;
        CARDS[o + K.K_ROWS] = CARDS[o + K.K_COLS] = 0;
        const wide = w + 2 * K.CARD_RIM;
        const high = h + 2 * K.CARD_RIM;
        const seen = new Uint8Array(wide * high);
        for (let k = 0; k < 9000 && CARDS[o] > 0; k++) {
          K.cardPieceInto();
          const [x, y, a, b] = CARD_PIECE;
          if (a * b > per || a < 1 || b < 1 || x % 2 || y % 2 || x + a > wide || y + b > high) wrong++;
          for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) seen[j * wide + i]++;
          K.cardPieceDrawn();
        }
        if (!seen.every((v) => v === 1)) wrong++;
        if (wide % (2 * Math.floor(per / 4))) uneven++;
        sizes++;
      }
    }
  }
  K.CARD_SIZE.texels = texels;
  K.cardsDrop();
  ok(wrong === 0 && uneven > 100, `a card of any size is drawn to its last texel and not past it, each once (${sizes} sizes and pieces, ${uneven} a piece does not divide)`);
}

// ------------------------------------------------------------------------------------------------ 6. the programs
{
  // The console's word, in one call with others.
  {
    const T = N.TU.CLOUD_TUNE;
    const was = [T.stormReach, CARD_TUNE.from];
    const both = N.RUN.cloudsDebug({ tune: { march: { stormReach: 70_000 } }, cards: { on: true, from: 45 } });
    const set = [T.stormReach, CARD_TUNE.on, CARD_TUNE.from, both.storms?.cards?.on, both.said ?? 'none said'];
    const refused = (N.RUN.cloudsDebug({ cards: { from: 300 } }).said ?? []).length + (N.RUN.cloudsDebug({ cards: 'yes' }).said ?? []).length;
    [T.stormReach, CARD_TUNE.from] = was;
    CARD_TUNE.on = 0;
    ok(set.join() === '70000,1,45000,true,none said' && refused === 2, `the console sets the cards and the tune in one call and tells what it refuses (${set.join(', ')}; ${refused} refused)`);
  }
  // Where they are read, made and laid (what only the pass hands over).
  const order = ['r.compute(this.lightC, LIGHT_DISPATCH);', 'this.cardsG!.make(r, FX_CAMERA);', 'this.cardsG!.layOn(r, R.qs.x, R.qs.y);'].map((s) => MARCH.indexOf(s));
  ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), 'a card\'s piece is drawn after the map and the light values of the frame, and the cards are laid after it');
  ok(MARCH.indexOf('this.cardsStep(ctx);\n    writeReachInto(u, F.stack, F.count);') > 0, 'the frame\'s cards are settled before the reaches are written, which read whether one is laid');
  // The rays' record holds every picture the clouds' own budget lets be marched, and past it no card is laid.
  const GPU = await load(NEW, 'sky/clouds/cloudCardsGpu.ts');
  const size = [0, 0];
  const most = [[2560, 1440], [3840, 2160], [5120, 1440], [5120, 2880], [7680, 4320]].map(([w, h]) => {
    N.TU.traceSizeOf(w, h, size);
    return N.TU.quarterOf(size[0]) * N.TU.quarterOf(size[1]);
  });
  ok(most.every((n) => n <= GPU.CARD_RAYS) && most[1] > 262_144 && GPU.CARD_RECORD().array.length === GPU.CARD_RAYS * 4, `the rays' record holds every screen's march to 8K (${most.join(', ')} rays of ${GPU.CARD_RAYS})`);
  // The card's steps: by the march's own rule and numbers (what the program is handed, read from it), a card's ray crosses its storm as the settled march
  // does there: the same length of step at the same distance, from the first on, and it never runs out of them.
  {
    const own = [/const T0 = card !== null \? own\(g\(u\.t0\)\.x, 1, 1, g\(u\.t0\)\.w\) :/, /const T1 = card !== null \? own\(FAR_STEPS_MOST, 1e9,/, /const ST = card !== null \? own\(1, 1,/, /const T14 = card !== null \? own\(g\(u\.t14\)\.x, g\(u\.t14\)\.y, g\(u\.t14\)\.z, 1e6\) :/];
    const T = N.TU.CLOUD_TUNE;
    const { JUMP_NUM } = await load(NEW, 'sky/clouds/cloudJump.ts');
    const step = (at: number, prev: number, growth: number, end: number, left: number): number => N.TU.farStepOf(JUMP_NUM, at, T.grow, T.nearStep, T.farStep, prev, growth, end, left);
    let off = 0;
    let most = 0;
    for (const far of [40, 55, 80, 110]) {
      const from = (far - 28) * 1000;
      const end = (far + 28) * 1000;
      let t = from + 1;
      let prev = 1;
      let k = 0;
      for (; t < end && k < N.TU.FAR_STEPS_MOST; k++) {
        prev = step(t, prev, 1e6, end, N.TU.FAR_STEPS_MOST - k);
        // (The settled march's there: its share of the distance, held.)
        off = Math.max(off, Math.abs(prev / Math.min(Math.max(t * T.grow, T.nearStep), T.farStep) - 1));
        t += prev;
      }
      if (t < end) off = Infinity;
      most = Math.max(most, k);
    }
    ok(own.every((r) => r.test(MARCH)) && off < 1e-9 && most > 60, `a card's ray crosses its storm by the march's own steps at every distance (${off.toExponential(1)} off, ${most} of them at the most)`);
    ok(/const TR = card !== null \? own\(card\.size\.x, card\.size\.y, card\.phase, 1\) :/.test(MARCH) && /cardMeanOf\(card, out, TRACE_OUT\) : out\(\)/.test(MARCH) && /card\.phase\.assign\(float\(cw\)\.div\(CARD_WALKS\)\);/.test(GPU_TEXT) && K.CARD_WALKS === 16, 'and is walked as many times as the fill-in takes to come round, its far steps\' phase at an even place each time, and the mean kept');
  }
  // When a card may be laid: the pass's own step, over a pass of which only what it asks is there.
  {
    const HR = await load(NEW, 'sky/clouds/cloudHeroRun.ts');
    const RS = await load(NEW, 'sky/clouds/cloudResolve.ts');
    const pass = Object.assign(Object.create(N.MA.GpuCloudPass.prototype), { landed: true, cardsRead: true, cardsG: { landed: true, sizeTo() {} }, heroSet: null });
    const was = [HR.HERO_NOW[0], RS.CLOUD_RU.qs.x, RS.CLOUD_RU.qs.y];
    const lay = (set: Any, drawn: number, w = 640, h = 360): boolean => {
      pass.heroSet = set;
      HR.HERO_NOW[0] = drawn;
      RS.CLOUD_RU.qs.x = w;
      RS.CLOUD_RU.qs.y = h;
      pass.cardsStep({ camera: { position: { x: 0.5, y: 0.5, z: 0.5 } } });
      return CARD_ASK.lay;
    };
    const old = { cards: false };
    const got = [lay(null, 0), lay(old, 0), lay(old, 1), lay({ cards: true }, 1), lay(null, 0, 1400, 800)];
    pass.cardsRead = false;
    const off = lay(null, 0);
    [HR.HERO_NOW[0], RS.CLOUD_RU.qs.x, RS.CLOUD_RU.qs.y] = was;
    CARD_ASK.can = CARD_ASK.lay = false;
    ok(got.join() === 'true,true,false,true,false' && !off, 'cards are laid where every program drawn this frame reads them: a big storm\'s made before them stop it only while such a storm is drawn; and none past the rays a record holds');
  }
  const every = [...MARCH.matchAll(/= (?:bake > 0 \? )?marchGraph\(CLOUD_U, .*$/gm)].map((m) => m[0]);
  ok(every.length >= 10 && every.every((l) => /this\.formOf\(|cards \? \{ \.\.\.heroOf\(v\), cards \} : heroOf\(v\)/.test(l)), `every program of the march asked for takes the form the set has, the calm ones, those with the jump, the bake's and a big storm's alike (${every.length} places)`);
  ok(/CARD_TUNE\.on > 0\.5 === this\.cardsRead && lightReadsOf/.test(MARCH) && /s\.cards === this\.cardsRead;/.test(MARCH), 'the switch makes the programs again off the frame, a big storm\'s with them, and until every one that may be drawn reads the cards none is laid');
}

console.log(`cloudCards: ${checks} checks passed`);
