// Row 16e (5 December, his "the world beneath it and water renders through it too easily"): the water under a cloud. The water is
// see-through, so its light went into the see-through layer, and the clouds' composite laid that layer back over the cloud
// undimmed: a lake or the sea under a full overcast showed at full light. The water's light now goes besides into the layer's
// world share, which the composite takes back down to what gets through the cloud (`airHazeMath.ts`' `worldShareIn` and
// `cloudLayIn`). The composite's sum is run from its own lines (`cloudMarch.ts`' `const solid = …` and `const outC = …`, over
// `tslRun.ts`' stand-in of TSL's vectors), today's out of the file and wave 1's out of git at the row's base:
//   1. the composite's lines, run in doubles, are `cloudLayIn`'s to the bit (so 2 to 4, run on `cloudLayIn`, hold for them);
//      where no cloud stands in front (its transmittance one), or no water is drawn, every pixel is wave 1's lines' to the bit,
//      in doubles and in the card's single floats (or, where git cannot answer, its trace's hash recorded from them);
//   2. for the same cloud in front, the water's remaining share of its light is the sky's and the ground's (wave 1 left it whole);
//   3. a bolt, a glow or a model's own glass (no mark) lies over the cloud as before, to the bit;
//   4. a whole pixel through the haze pass and the composite: the water over the sea bed, a glow over it, a cloud in front.
//
// Run: node tools/swg/tests/cloudThrough.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudLayIn, hazePixelIn, layerStackIn, worldShareIn, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';
import { TslV, tslLines, tslMakers, tslRun } from './tslRun.ts';

let checks = 0;
function ok(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`FAIL ${msg}`);
    process.exit(1);
  }
  checks++;
  console.log(`ok   ${msg}`);
}

let seed = 1605;
const rnd = (): number => {
  seed = (seed * 1103515245 + 12345) >>> 0;
  return seed / 4294967296;
};
/** A light as the scene holds it: mostly small, now and then a highlight thousands of times brighter. */
const light = (): number => (rnd() < 0.1 ? rnd() * 4000 : rnd() * rnd() * 3);

type Sum = (c: number[], s: number[], w: number[], tc: number, cloud: number[], out: number[]) => void;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The commit the row was cut from: the composite's sum as wave 1 left it, before the world share. */
const ROW_BASE = 'f41018c233b2aa389bc9ec1db4db1cc0fe47904b';
/**
 * The hash of wave 1's lines' trace over section 1's pixels (`traceHash` below), recorded from them out of git at `ROW_BASE`:
 * where git cannot hand the base over (a release, a shallow clone), today's lines are held to it instead.
 */
const BASE_TRACE = '80fadf32b021';
/**
 * The composite's sum of one pixel run from its own lines in a copy of `cloudMarch.ts`' text (`c` the haze pass's picture, `s`
 * the layer, `w` its world share, `tc` what gets through the cloud, `cloud` the cloud's light): in doubles, or each operation
 * rounded to a single float as the card rounds it. Wave 1's lines read no `wv` and so take the share as nothing.
 */
function compositeOf(src: string, single: boolean): Sum {
  const at = src.indexOf('export function compositeGraph(');
  if (at < 0) throw new Error('no compositeGraph in the source');
  const body = `${tslLines(src.slice(at, src.indexOf('\n}\n', at)), ['const solid = ', 'const outC = '])}\nreturn outC;`;
  const T = tslMakers(single);
  return (c, s, w, tc, cloud, out) => {
    const r = tslRun(body, { max: T.max, vec3: T.vec3, vec4: T.vec4, float: T.float, c: T.vec4(c[0], c[1], c[2], 1), sv: T.vec4(s[0], s[1], s[2], 1), Tc: T.float(tc), cloud: T.vec3(cloud[0], cloud[1], cloud[2]), wv: T.vec3(w[0], w[1], w[2]) });
    if (!(r instanceof TslV) || r.n.length !== 3) throw new Error('the composite\'s sum is not a vec3');
    for (let i = 0; i < 3; i++) out[i] = r.n[i];
  };
}
const todaySrc = readFileSync(join(root, 'src/sky/clouds/cloudMarch.ts'), 'utf8');
let baseSrc: string | null = null;
try {
  baseSrc = execFileSync('git', ['show', `${ROW_BASE}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
} catch {
  baseSrc = null;
}
const nowD = compositeOf(todaySrc, false);
const nowF = compositeOf(todaySrc, true);
const NONE = [0, 0, 0];
/**
 * Wave 1's sum in doubles: its own lines out of git, or where git cannot answer today's with no water drawn, which section 1
 * holds to the trace recorded from wave 1's lines.
 */
const baseIn: Sum = baseSrc ? compositeOf(baseSrc, false) : (c, s, _w, tc, cloud, out) => nowD(c, s, NONE, tc, cloud, out);
const baseF: Sum | null = baseSrc ? compositeOf(baseSrc, true) : null;

// ---------------------------------------------------------------- 1. no cloud in front, or no water: wave 1's to the bit
{
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  let differRef = 0;
  let differ = 0;
  let differF = 0;
  let differDry = 0;
  const N = 200_000;
  // What the bit claims rest on, as the lines leave it (today's; where git answers, each checked against wave 1's): with water
  // and the cloud's transmittance one, in doubles and singles; with no water under any cloud, likewise.
  const trace = new Float64Array(N * 12);
  const keep = (n: number, k: number, v: number[]): void => {
    for (let i = 0; i < 3; i++) trace[n * 12 + k * 3 + i] = v[i];
  };
  for (let n = 0; n < N; n++) {
    const c = [light(), light(), light()];
    const s = [light(), light(), light()];
    const w = [s[0] * rnd(), s[1] * rnd(), s[2] * rnd()];
    const cloud = [rnd() < 0.5 ? 0 : light(), light(), light()];
    const tc = rnd();
    // The composite's own lines against the reference the later sections run, under any cloud, with the water.
    nowD(c, s, w, tc, cloud, a);
    cloudLayIn(c, s, w, tc, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differRef++;
    // Where the cloud lets everything through.
    nowD(c, s, w, 1, cloud, a);
    keep(n, 0, a);
    if (baseSrc) {
      baseIn(c, s, w, 1, cloud, b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
    }
    nowF(c, s, w, 1, cloud, a);
    keep(n, 1, a);
    if (baseF) {
      baseF(c, s, w, 1, cloud, b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differF++;
    }
    // Where no water is drawn, whatever the cloud.
    nowD(c, s, NONE, tc, cloud, a);
    keep(n, 2, a);
    if (baseSrc) {
      baseIn(c, s, NONE, tc, cloud, b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
    }
    nowF(c, s, NONE, tc, cloud, a);
    keep(n, 3, a);
    if (baseF) {
      baseF(c, s, NONE, tc, cloud, b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
    }
  }
  const traceHash = createHash('sha1').update(new Uint8Array(trace.buffer)).digest('hex').slice(0, 12);
  ok(differRef === 0, `1. the composite's own lines, run in doubles, are \`cloudLayIn\`'s to the bit over ${N.toLocaleString('en')} pixels with water under any cloud (${differRef} channels differ), so the sections below hold for them`);
  if (baseSrc) {
    ok(differ === 0, `1. where the cloud's transmittance is one, ${N.toLocaleString('en')} pixels with water in the layer are wave 1's lines' (out of git at the row's base) to the bit in doubles (${differ} channels differ)`);
    ok(differF === 0, `1. and in single floats, each operation of both rounded as the card rounds it (${differF} channels differ)`);
    ok(differDry === 0, `1. where no water is drawn (its share nought), every pixel under any cloud is wave 1's lines' to the bit, doubles and single floats (${differDry} differ)`);
    ok(traceHash === BASE_TRACE, `1. and the trace those claims rest on is the one recorded from wave 1's lines (${traceHash}), for where git cannot answer`);
  } else {
    ok(traceHash === BASE_TRACE, `1. (git cannot hand over the row's base) the trace of today's lines where the cloud lets everything through or no water is drawn, doubles and single floats, is the one recorded from wave 1's lines (${traceHash})`);
  }
}

// ---------------------------------------------------------------- 2. the same cloud in front: the water's share is the sky's
{
  let worst = 0;
  let worstBase = 0;
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  for (let n = 0; n < 20_000; n++) {
    const tc = rnd();
    const cloud = [light(), light(), light()];
    // The sky (or the ground: a solid pixel, hazed by the haze pass, in the colour the composite dims), its light `x`.
    const x = [light(), light(), light()];
    cloudLayIn(x, [0, 0, 0], [0, 0, 0], tc, cloud, a);
    // The water over the bed: the bed's light under it in the colour (times what the water lets through), the water's own light
    // in the layer and its world share alike, and the same cloud in front.
    const bed = [light(), light(), light()];
    const wa = rnd();
    const water = [light(), light(), light()];
    const c = [bed[0] * (1 - wa) + water[0], bed[1] * (1 - wa) + water[1], bed[2] * (1 - wa) + water[2]];
    cloudLayIn(c, water, water, tc, cloud, b);
    const bBase = [0, 0, 0];
    baseIn(c, water, water, tc, cloud, bBase);
    for (let i = 0; i < 3; i++) {
      const skyShare = (a[i] - cloud[i]) / x[i];
      const waterShare = (b[i] - cloud[i]) / (c[i] || 1);
      const scale = Math.max(1, x[i], c[i], cloud[i]);
      worst = Math.max(worst, Math.abs(skyShare - tc) * x[i] / scale, Math.abs(waterShare - tc) * c[i] / scale);
      worstBase = Math.max(worstBase, Math.abs((bBase[i] - cloud[i]) - bed[i] * (1 - wa) * tc - water[i]) / Math.max(1, cloud[i], bed[i], water[i]));
    }
  }
  ok(worst < 1e-12, `2. under the same cloud the water's and the bed's remaining share is the cloud's transmittance, the sky's and the ground's (worst ${worst.toExponential(1)})`);
  ok(worstBase < 1e-12, `2. where wave 1 left the water's own light whole under any cloud (its share one, worst ${worstBase.toExponential(1)} off it): the bug`);
}

// ---------------------------------------------------------------- 3. what is not the world's lies over the cloud as before
{
  let differ = 0;
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  for (let n = 0; n < 50_000; n++) {
    const tc = rnd();
    const cloud = [light(), light(), light()];
    const bed = [light(), light(), light()];
    const wa = rnd();
    const water = [light(), light(), light()];
    const glow = [light(), light(), light()];
    // The water over the bed and a bolt or a glow added over the water: the layer holds both, the share the water alone.
    const s = [water[0] + glow[0], water[1] + glow[1], water[2] + glow[2]];
    const c = [bed[0] * (1 - wa) + s[0], bed[1] * (1 - wa) + s[1], bed[2] * (1 - wa) + s[2]];
    cloudLayIn(c, s, water, tc, cloud, b);
    // The same pixel with no glow: what the glow adds is the difference, and it is its own light whole.
    const s0 = water;
    const c0 = [bed[0] * (1 - wa) + water[0], bed[1] * (1 - wa) + water[1], bed[2] * (1 - wa) + water[2]];
    cloudLayIn(c0, s0, water, tc, cloud, a);
    for (let i = 0; i < 3; i++) if (Math.abs(b[i] - a[i] - glow[i]) > 1e-9 * Math.max(1, b[i])) differ++;
    // And with no water at all, the glow over the ground is wave 1's to the bit.
    const cg = [bed[0] + glow[0], bed[1] + glow[1], bed[2] + glow[2]];
    baseIn(cg, glow, NONE, tc, cloud, a);
    cloudLayIn(cg, glow, [0, 0, 0], tc, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
  }
  ok(differ === 0, '3. a glow, a bolt or a model\'s own glass lies over the cloud with its whole light, over the water or not, as wave 1 laid it (his word of 5 December leaves them to the effects pass)');
}

// ---------------------------------------------------------------- 4. a whole pixel: the stack, the haze pass, the composite
{
  // The sea bed (a solid), the water over it ('over', the world's), a glow added over it, the air's at the bed's distance.
  let worst = 0;
  let base1 = 0;
  for (let n = 0; n < 5000; n++) {
    const bed = [light(), light(), light()];
    const ta = 0.3 + 0.7 * rnd();
    const la = [rnd(), rnd(), rnd()];
    const layers: { kind: SeeKind; rgb: number[]; a: number; t: number; l: number[]; world: boolean }[] = [
      { kind: 'over', rgb: [light(), light(), light()], a: 0.2 + 0.8 * rnd(), t: 0.5 + 0.5 * rnd(), l: [rnd() * 0.1, rnd() * 0.1, rnd() * 0.1], world: true },
      { kind: 'add', rgb: [light(), light(), light()], a: rnd(), t: 0.5 + 0.5 * rnd(), l: [0, 0, 0], world: false },
    ];
    const c = [...bed];
    const s = [0, 0, 0, 1];
    layerStackIn(layers, c, s);
    const w = [0, 0, 0];
    worldShareIn(layers, w);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, ta, la, true, hz);
    const tc = rnd();
    const cloud = [light(), light(), light()];
    const out = [0, 0, 0];
    cloudLayIn(hz, s, w, tc, cloud, out);
    // The same pixel by parts: what is behind the glow (the hazed bed and the water over it, with the air in front of the bed)
    // times what gets through the cloud, the cloud, and the glow whole.
    const glow = [0, 0, 0];
    worldShareIn(layers.map((ly) => ({ ...ly, world: !ly.world })), glow);
    const one = [0, 0, 0];
    cloudLayIn(hz, s, w, 1, [0, 0, 0], one);
    for (let i = 0; i < 3; i++) {
      const behind = one[i] - glow[i];
      const want = behind * tc + cloud[i] + glow[i];
      worst = Math.max(worst, Math.abs(out[i] - want) / Math.max(1, Math.abs(want)));
      const b = [0, 0, 0];
      baseIn(hz, s, w, 1, [0, 0, 0], b);
      base1 = Math.max(base1, Math.abs(one[i] - b[i]));
    }
  }
  ok(base1 === 0, '4. a whole pixel with no cloud in front (the bed, the water, a glow, the haze pass) is wave 1\'s to the bit');
  ok(worst < 1e-12, `4. and under a cloud it is what was behind the glow times what gets through, the cloud, and the glow whole (worst ${worst.toExponential(1)})`);
}

console.log(`cloudThrough: ${checks} checks passed`);
