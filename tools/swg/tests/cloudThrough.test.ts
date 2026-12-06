// Row 16e (5 December, his "the world beneath it and water renders through it too easily"): the water under a cloud. The water is
// see-through, so its light went into the see-through layer, and the clouds' composite laid that layer back over the cloud
// undimmed: a lake or the sea under a full overcast showed at full light. The water's light now goes besides into the layer's
// world share, which the composite takes back down to what gets through the cloud (`airHazeMath.ts`' `worldShareIn` and
// `cloudLayIn`, which the composite's sum is, held as text in `cloudMarch.test.ts`):
//   1. where no cloud stands in front (its transmittance one), or no water is drawn, every pixel is wave 1's to the bit, in
//      doubles and in the card's single floats;
//   2. for the same cloud in front, the water's remaining share of its light is the sky's and the ground's (wave 1 left it whole);
//   3. a bolt, a glow or a model's own glass (no mark) lies over the cloud as before, to the bit;
//   4. a whole pixel through the haze pass and the composite: the water over the sea bed, a glow over it, a cloud in front.
//
// Run: node tools/swg/tests/cloudThrough.test.ts
import { cloudLayIn, hazePixelIn, layerStackIn, worldShareIn, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';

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

/** Wave 1's composite of one pixel (the base's sum, `solid · Tc + cloud + s`), in doubles. */
function baseIn(c: number[], s: number[], tc: number, cloud: number[], out: number[]): void {
  for (let i = 0; i < 3; i++) out[i] = Math.max(c[i] - s[i], 0) * tc + cloud[i] + s[i];
}
const f = Math.fround;
/** Wave 1's sum in single floats, each step rounded as the card rounds it. */
function baseF(c: number[], s: number[], tc: number, cloud: number[], out: number[]): void {
  for (let i = 0; i < 3; i++) out[i] = f(f(f(f(Math.max(f(f(c[i]) - f(s[i])), 0)) * f(tc)) + f(cloud[i])) + f(s[i]));
}
/** This row's sum in single floats, the same steps and then the share taken down (`… .sub(wv.mul(float(1).sub(Tc)))`). */
function nowF(c: number[], s: number[], w: number[], tc: number, cloud: number[], out: number[]): void {
  for (let i = 0; i < 3; i++) {
    const x = f(f(f(f(Math.max(f(f(c[i]) - f(s[i])), 0)) * f(tc)) + f(cloud[i])) + f(s[i]));
    out[i] = f(x - f(f(w[i]) * f(1 - f(tc))));
  }
}

// ---------------------------------------------------------------- 1. no cloud in front, or no water: wave 1's to the bit
{
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  let differ = 0;
  let differF = 0;
  let differDry = 0;
  const N = 200_000;
  for (let n = 0; n < N; n++) {
    const c = [light(), light(), light()];
    const s = [light(), light(), light()];
    const w = [s[0] * rnd(), s[1] * rnd(), s[2] * rnd()];
    const cloud = [rnd() < 0.5 ? 0 : light(), light(), light()];
    // Where the cloud lets everything through.
    baseIn(c, s, 1, cloud, a);
    cloudLayIn(c, s, w, 1, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
    baseF(c, s, 1, cloud, a);
    nowF(c, s, w, 1, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differF++;
    // Where no water is drawn, whatever the cloud.
    const tc = rnd();
    baseIn(c, s, tc, cloud, a);
    cloudLayIn(c, s, [0, 0, 0], tc, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
    baseF(c, s, tc, cloud, a);
    nowF(c, s, [0, 0, 0], tc, cloud, b);
    for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differDry++;
  }
  ok(differ === 0, `1. where the cloud's transmittance is one, ${N.toLocaleString('en')} pixels with water in the layer are wave 1's to the bit in doubles (${differ} channels differ)`);
  ok(differF === 0, `1. and in single floats, each step rounded as the card rounds it (${differF} channels differ)`);
  ok(differDry === 0, `1. where no water is drawn (its share nought), every pixel under any cloud is wave 1's to the bit, doubles and single floats (${differDry} differ)`);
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
    baseIn(c, water, tc, cloud, bBase);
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
    baseIn(cg, glow, tc, cloud, a);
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
      baseIn(hz, s, 1, [0, 0, 0], b);
      base1 = Math.max(base1, Math.abs(one[i] - b[i]));
    }
  }
  ok(base1 === 0, '4. a whole pixel with no cloud in front (the bed, the water, a glow, the haze pass) is wave 1\'s to the bit');
  ok(worst < 1e-12, `4. and under a cloud it is what was behind the glow times what gets through, the cloud, and the glow whole (worst ${worst.toExponential(1)})`);
}

console.log(`cloudThrough: ${checks} checks passed`);
