// Row 16e (5 December, his "the world beneath it and water renders through it too easily"): the water under a cloud. The water is
// see-through, so its light went into the see-through layer, and the clouds' composite laid that layer back over the cloud
// undimmed: a lake or the sea under a full overcast showed at full light. The water's light now goes besides into the layer's
// world share, which the composite takes back down to what gets through the cloud (`airHazeMath.ts`' `worldShareIn` and
// `cloudLayIn`). The composite's sum is run from its own lines (`cloudMarch.ts`' composite, `compositeRun.ts` over `tslRun.ts`'
// stand-in of TSL's vectors), today's out of the file and wave 1's out of git at the row's base. Since the see-through wave
// (20 December, `cloudSee.test.ts`) the sum splits the cloud at the nearest see-through thing's distance; what is not the world's
// lies over the cloud only where it stands in front of it.
//   1. the composite's lines, run in doubles, are `cloudLayIn`'s to the bit (so 2 to 4, run on `cloudLayIn`, hold for them);
//      where no cloud stands in front (its transmittance one), or no water is drawn, with what the layer holds standing in front of
//      the cloud and covering nothing (a glow before it, which leaves the see-through wave's terms nought), every pixel is wave 1's
//      lines' to the bit, in doubles and in the card's single floats (or, where git cannot answer, its trace's hash recorded from them);
//   2. for the same cloud in front, the water's remaining share of its light is the sky's and the ground's (wave 1 left it whole);
//   3. a bolt, a glow or a model's own glass (no mark) in front of the cloud lies over it as before, to the bit; behind it, its light
//      is taken down to what gets through, as the water's is;
//   4. a whole pixel through the haze pass and the composite: the water over the sea bed, a glow over it, a cloud in front.
//
// Run: node tools/swg/tests/cloudThrough.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudLayIn, hazePixelIn, layerStackIn, worldShareIn, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { seeFrontOf } from '../../../src/sky/clouds/cloudTune.ts';
import { compositeOf, type CompositePixel } from './compositeRun.ts';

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
/** A second stream for the see-through wave's inputs in section 1, so its pixels (and the trace recorded from them) stay row 16e's. */
let seed2 = 2012;
const rnd2 = (): number => {
  seed2 = (seed2 * 1103515245 + 12345) >>> 0;
  return seed2 / 4294967296;
};
/** A light as the scene holds it: mostly small, now and then a highlight thousands of times brighter. */
const light = (): number => (rnd() < 0.1 ? rnd() * 4000 : rnd() * rnd() * 3);

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The commit the row was cut from: the composite's sum as wave 1 left it, before the world share. */
const ROW_BASE = 'f41018c233b2aa389bc9ec1db4db1cc0fe47904b';
/**
 * The hash of wave 1's lines' trace over section 1's pixels (`traceHash` below), recorded from them out of git at `ROW_BASE`:
 * where git cannot hand the base over (a release, a shallow clone), today's lines are held to it instead.
 */
const BASE_TRACE = '80fadf32b021';
const todaySrc = readFileSync(join(root, 'src/sky/clouds/cloudMarch.ts'), 'utf8').replace(/\r\n/g, '\n');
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
 * A pixel whose layer stands in front of the cloud and covers nothing (its alpha's size one, the share's alpha a thing 1 m off, the
 * cloud's mean distance a kilometre: the see-through wave's split nought): today's sum is row 16e's there.
 */
const before = (c: number[], s: number[], w: number[], tc: number, cloud: number[]): CompositePixel => ({ c, s: [s[0], s[1], s[2], 1], w, tc, cloud, inv: 1000, meanD: 1000, band: 250 });
const baseD = baseSrc ? compositeOf(baseSrc, false) : null;
const baseF = baseSrc ? compositeOf(baseSrc, true) : null;
/**
 * Wave 1's sum in doubles: its own lines out of git (built once, above), or where git cannot answer today's with no water drawn,
 * which section 1 holds to the trace recorded from wave 1's lines.
 */
const baseIn = (c: number[], s: number[], w: number[], tc: number, cloud: number[], out: number[]): void => {
  if (baseD) baseD(before(c, s, w, tc, cloud), out);
  else nowD(before(c, s, NONE, tc, cloud), out);
};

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
    // The composite's own lines against the reference the later sections run, under any cloud, with the water, the layer's alpha
    // and the thing's distance anywhere, the band any of the dial's.
    const sa = (rnd2() * 2 - 1) * (rnd2() < 0.2 ? 1 : rnd2());
    const p: CompositePixel = { c, s: [s[0], s[1], s[2], sa], w: rnd2() < 0.3 ? NONE : w, tc, cloud, inv: rnd2() < 0.2 ? 0 : 1000 / (1 + rnd2() * 60_000), meanD: rnd2() * 60_000, band: rnd2() * 2000 };
    nowD(p, a);
    cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, seeFrontOf(SHAPE_NUM, p.inv, p.meanD, p.band), b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differRef++;
    // Where the cloud lets everything through.
    nowD(before(c, s, w, 1, cloud), a);
    keep(n, 0, a);
    if (baseD) {
      baseD(before(c, s, w, 1, cloud), b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
    }
    nowF(before(c, s, w, 1, cloud), a);
    keep(n, 1, a);
    if (baseF) {
      baseF(before(c, s, w, 1, cloud), b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differF++;
    }
    // Where no water is drawn, whatever the cloud.
    nowD(before(c, s, NONE, tc, cloud), a);
    keep(n, 2, a);
    if (baseD) {
      baseD(before(c, s, NONE, tc, cloud), b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
    }
    nowF(before(c, s, NONE, tc, cloud), a);
    keep(n, 3, a);
    if (baseF) {
      baseF(before(c, s, NONE, tc, cloud), b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
    }
  }
  const traceHash = createHash('sha1').update(new Uint8Array(trace.buffer)).digest('hex').slice(0, 12);
  ok(differRef === 0, `1. the composite's own lines, run in doubles, are \`cloudLayIn\`'s to the bit over ${N.toLocaleString('en')} pixels with water or none under any cloud, the see-through wave's split anywhere (${differRef} channels differ), so the sections below hold for them`);
  if (baseSrc) {
    ok(differ === 0, `1. where the cloud's transmittance is one, ${N.toLocaleString('en')} pixels with water in the layer and the rest of it in front covering nothing are wave 1's lines' (out of git at the row's base) to the bit in doubles (${differ} channels differ)`);
    ok(differF === 0, `1. and in single floats, each operation of both rounded as the card rounds it (${differF} channels differ)`);
    ok(differDry === 0, `1. where no water is drawn (its share nought) and the layer stands in front covering nothing, every pixel under any cloud is wave 1's lines' to the bit, doubles and single floats (${differDry} differ)`);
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
    // The sky (or the ground: a solid pixel, hazed by the haze pass, in the colour the composite dims), its light `x`; nothing
    // see-through in the layer, so the see-through wave's split (any) changes nothing.
    const x = [light(), light(), light()];
    cloudLayIn(x, [0, 0, 0, 1], [0, 0, 0], tc, cloud, rnd(), a);
    // The water over the bed: the bed's light under it in the colour (times what the water lets through), the water's own light
    // in the layer and its world share alike, the layer's alpha one less the water's, and the same cloud in front (the water reads
    // as past every cloud: its split one).
    const bed = [light(), light(), light()];
    const wa = rnd();
    const water = [light(), light(), light()];
    const c = [bed[0] * (1 - wa) + water[0], bed[1] * (1 - wa) + water[1], bed[2] * (1 - wa) + water[2]];
    cloudLayIn(c, [water[0], water[1], water[2], 1 - wa], water, tc, cloud, 1, b);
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

// ---------------------------------------------------------------- 3. what is not the world's: over the cloud in front, under it behind
{
  let differ = 0;
  let worstBehind = 0;
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  for (let n = 0; n < 50_000; n++) {
    const tc = rnd();
    const cloud = [light(), light(), light()];
    const bed = [light(), light(), light()];
    const wa = rnd();
    const water = [light(), light(), light()];
    const glow = [light(), light(), light()];
    // The water over the bed and a bolt or a glow added over the water: the layer holds both, the share the water alone; the glow's
    // adding leaves the layer's alpha one less the water's.
    const s = [water[0] + glow[0], water[1] + glow[1], water[2] + glow[2], 1 - wa];
    const c = [bed[0] * (1 - wa) + s[0], bed[1] * (1 - wa) + s[1], bed[2] * (1 - wa) + s[2]];
    // The same pixel with no glow: what the glow adds is the difference.
    const c0 = [bed[0] * (1 - wa) + water[0], bed[1] * (1 - wa) + water[1], bed[2] * (1 - wa) + water[2]];
    cloudLayIn(c0, [water[0], water[1], water[2], 1 - wa], water, tc, cloud, 1, a);
    // In front of the cloud (its split nought): its own light whole.
    cloudLayIn(c, s, water, tc, cloud, 0, b);
    for (let i = 0; i < 3; i++) if (Math.abs(b[i] - a[i] - glow[i]) > 1e-9 * Math.max(1, b[i])) differ++;
    // Behind it (its split one): taken down to what gets through, as the water is.
    cloudLayIn(c, s, water, tc, cloud, 1, b);
    for (let i = 0; i < 3; i++) worstBehind = Math.max(worstBehind, Math.abs(b[i] - a[i] - glow[i] * tc) / Math.max(1, b[i], glow[i]));
    // And with no water at all, a glow over the ground in front of the cloud is wave 1's to the bit.
    const cg = [bed[0] + glow[0], bed[1] + glow[1], bed[2] + glow[2]];
    baseIn(cg, glow, NONE, tc, cloud, a);
    cloudLayIn(cg, [glow[0], glow[1], glow[2], 1], [0, 0, 0], tc, cloud, 0, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
  }
  ok(differ === 0, '3. a glow, a bolt or a model\'s own glass in front of the cloud lies over it with its whole light, over the water or not, as wave 1 laid it');
  ok(worstBehind < 1e-12, `3. and behind it (the see-through wave) its light is taken down to what gets through the cloud, as the water's is (worst ${worstBehind.toExponential(1)})`);
}

// ---------------------------------------------------------------- 4. a whole pixel: the stack, the haze pass, the composite
{
  // The sea bed (a solid), the water over it ('over', the world's), a glow added over it, the air's at the bed's distance.
  let worst = 0;
  let worstBehind = 0;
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
    cloudLayIn(hz, s, w, tc, cloud, 0, out);
    // The same pixel by parts: what is behind the glow (the hazed bed and the water over it, with the air in front of the bed)
    // times what gets through the cloud, the cloud, and the glow whole (in front of the cloud) or times what gets through (behind).
    const glow = [0, 0, 0];
    worldShareIn(layers.map((ly) => ({ ...ly, world: !ly.world })), glow);
    const one = [0, 0, 0];
    cloudLayIn(hz, s, w, 1, [0, 0, 0], 0, one);
    const outBehind = [0, 0, 0];
    cloudLayIn(hz, s, w, tc, cloud, 1, outBehind);
    for (let i = 0; i < 3; i++) {
      const behind = one[i] - glow[i];
      const want = behind * tc + cloud[i] + glow[i];
      worst = Math.max(worst, Math.abs(out[i] - want) / Math.max(1, Math.abs(want)));
      const wantBehind = (behind + glow[i]) * tc + cloud[i];
      worstBehind = Math.max(worstBehind, Math.abs(outBehind[i] - wantBehind) / Math.max(1, Math.abs(wantBehind)));
      const b = [0, 0, 0];
      baseIn(hz, s, w, 1, [0, 0, 0], b);
      base1 = Math.max(base1, Math.abs(one[i] - b[i]));
    }
  }
  ok(base1 === 0, '4. a whole pixel with no cloud in front (the bed, the water, a glow, the haze pass) is wave 1\'s to the bit');
  ok(worst < 1e-12, `4. and under a cloud, the glow in front of it, it is what was behind the glow times what gets through, the cloud, and the glow whole (worst ${worst.toExponential(1)})`);
  ok(worstBehind < 1e-12, `4. and the glow behind the cloud: all of it times what gets through, then the cloud (worst ${worstBehind.toExponential(1)})`);
}

console.log(`cloudThrough: ${checks} checks passed`);
