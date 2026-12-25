// The sky's layout (the GPU port's pass 3, W2b part B: the brief's items 2 and 4, the chosen design of the layout trials), run
// through the game's own twin (`cloudMap.ts`' `planRings` and `evalTexel`), every place read from a ring's plan as the card
// reads it:
//   1. the rank tables shipped are the builder's to the bit, the heap table built again for its dials and back;
//   2. the peak field held at its floor makes the 3 × 3 search exact (a 5 × 5 search written here agrees to the bit);
//   3. the mean holds: over 4,000 km a layer at a cover is that cover within the verdict's figure, and full cover is whole;
//   4. no seam: every steep step between neighbours 20 m apart, halved to 2 cm, is continuous;
//   5. life: no place moves more than a tenth in a second, and a wide window's cover holds over two hours;
//   6. the weather field: world-fixed (two cameras, and two layers, agree at one place), its mean over the world the run's
//      level on a fair day, never under it on a wet one, narrowed toward it there, and off at a reach of nought;
//   7. a layer the field lays somewhere keeps its slot though the level now holds none of it;
//   8. the second slice: the base, the core, the tower and the level as the card stores them;
//   9. the card's text: the cascade, the one-sided field, the tables, the second slice, line for line with the twin.
//
// Run: node tools/swg/tests/cloudLayout.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CLOUD_LAYER_MAX,
  CLOUD_LAYER_VEC4,
  CLOUD_MAP_RINGS,
  CLOUD_STACK_FLOATS,
  CLOUD_TYPE_FLOATS,
  COVER_FLOATS,
  MEAN_SHIFT,
  MIX_SCALE_START,
  cleanLayer,
  meanShiftInto,
  mixCodeOf,
  mixDecodeInto,
  newCloudLayer,
  newStackFrame,
  packBands,
  packCovers,
  packStack,
  packStackFrame,
  packTypes,
  type CloudLayer,
} from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_GROUND, GROUND_FADE, GROUND_N, clearGround, groundAt, groundEdgeOf, makeGround, setGround } from '../../../src/sky/clouds/cloudGround.ts';
import {
  CLOUD_MAP_TUNE,
  CLOUD_MAP_TUNE_RANGE,
  CloudMapFrame,
  LEVEL_ENC_LO,
  LEVEL_ENC_SPAN,
  LUT_COUNT,
  LUT_FLOATS,
  LUT_HEAP,
  LUT_N,
  peaksPairInto,
  MAP_LUTS,
  MAP_LUT_STATE,
  PLAN_FLOATS,
  RING_FLOATS,
  TexelOut,
  baseScaleOf,
  buildLut,
  ensureHeapLut,
  evalRing,
  evalTexel,
  hash2,
  lifeClockInto,
  living,
  peakFloor,
  peaks,
  planRings,
  saltOf,
  type CloudMapTune,
} from '../../../src/sky/clouds/cloudMap.ts';
import { SHIPPED_HEAP_KEY, SHIPPED_LUTS } from '../../../src/sky/clouds/cloudMapTables.ts';
import { cloudDeckFor, cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = new URL('../../../', import.meta.url);
const src = (p: string): string => readFileSync(new URL(p, root), 'utf8');
const R2x = (i: number): number => (0.5 + 0.7548776662466927 * i) % 1;
const R2z = (i: number): number => (0.5 + 0.5698402909980532 * i) % 1;
const types = new Float32Array(CLOUD_TYPE_FLOATS);
packTypes(types);
const NOW = 1_795_988_000.5;
const TEXEL = CLOUD_MAP_RINGS.near.span / CLOUD_MAP_RINGS.near.size;

/** A world of `layers` at `level` (wetness the run's smoothstep), its frame at shared second `tau`, the aloft drift `aloft`. */
class World {
  stack = new Float32Array(CLOUD_STACK_FLOATS);
  n = 0;
  mf = new CloudMapFrame();
  plan = new Float64Array(PLAN_FLOATS);
  drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  T: CloudMapTune;
  out = new TexelOut();
  private camX = Number.NaN;
  private camZ = Number.NaN;
  constructor(layers: CloudLayer[], level: number, T: Partial<CloudMapTune> = {}, tau = NOW, drifts: number[][] = [], aloft: number[] = [0, 0]) {
    this.T = { ...CLOUD_MAP_TUNE, ...T };
    const f = newStackFrame();
    f.groundY = 0;
    f.level = level;
    f.hour = 0;
    const t = Math.min(1, Math.max(0, (level - this.T.wetFrom) / (this.T.wetFull - this.T.wetFrom)));
    f.wet = t * t * (3 - 2 * t);
    f.reachUp = this.T.weatherAmp * (1 - this.T.wetNarrow * f.wet);
    f.reachDown = f.reachUp * (1 - f.wet);
    // Part D: the run's hold on each deck's mean (its dial), as the run writes it. The W2b fixer (part D's checker, item 4): and
    // its ends (the dial's, not the frame record's start).
    f.hold = this.T.holdMean;
    f.holdEnds = this.T.holdEnds;
    for (let i = 0; i < drifts.length; i++) {
      this.drift[i * 4] = drifts[i][0];
      this.drift[i * 4 + 1] = drifts[i][1];
      // Part D: a layer's wind (m/s), where given: the ground's upwind reads follow it.
      f.drift[i * 4 + 2] = drifts[i][2] ?? 0;
      f.drift[i * 4 + 3] = drifts[i][3] ?? 0;
    }
    this.n = packStack(layers, f, this.stack);
    const clk = new Float64Array(2);
    lifeClockInto(tau, this.T.cellLife, clk, 0);
    this.mf.lifeI = clk[0];
    this.mf.lifeF = clk[1];
    lifeClockInto(tau, this.T.groupLife, clk, 0);
    this.mf.groupI = clk[0];
    this.mf.groupF = clk[1];
    this.mf.level = level;
    this.mf.worldSeed = 0x51a7;
    this.mf.aloftX = aloft[0];
    this.mf.aloftZ = aloft[1];
    this.mf.regionCount = 0;
    this.mf.groundY = 0;
    // The W2b fixer (part D's checker, item 6): the run's one rule, a layer measured over the ground included.
    this.mf.baseScale = baseScaleOf(this.T, CLOUD_GROUND, Math.max(0, ...layers.map((l) => l.overGround ?? 0)));
  }
  /** The camera at (x, z): the plan made there. */
  cam(x: number, z: number): void {
    if (x === this.camX && z === this.camZ) return;
    this.camX = x;
    this.camZ = z;
    planRings(this.stack, this.n, { camX: x, camZ: z }, this.drift, this.T, this.plan, undefined, this.mf);
  }
  /** Layer `l` at world (x, z) through the near ring of the camera stood now. */
  at(x: number, z: number, l = 0): TexelOut {
    const o = l * 2 * RING_FLOATS;
    evalTexel(this.stack, types, this.plan, this.mf, this.T, l, 0, (x - this.camX + this.plan[o]) / TEXEL, (z - this.camZ + this.plan[o + 1]) / TEXEL, this.out);
    return this.out;
  }
  /** Layer `l` at world (x, z), the camera stood on the 10 km square about it (the near ring always holds the place). */
  near(x: number, z: number, l = 0): TexelOut {
    this.cam(Math.round(x / 10000) * 10000, Math.round(z / 10000) * 10000);
    return this.at(x, z, l);
  }
}
const cu = (c: number | number[]): CloudLayer => cleanLayer({ name: 'cu', types: ['cumulus'], shares: [1], cover: typeof c === 'number' ? [c, c, c, c, c] : c }, null);

// ---------------------------------------------------------------------------------------------- 1. the tables
{
  // Part D: five, the sheet's four octaves the fifth (part B's checker, item 1).
  let same = SHIPPED_LUTS.length === LUT_COUNT * LUT_FLOATS && LUT_COUNT === 5;
  for (let w = 0; w < LUT_COUNT && same; w++) {
    const t = buildLut(w, SHIPPED_HEAP_KEY[0], SHIPPED_HEAP_KEY[1], SHIPPED_HEAP_KEY[2]);
    const o = w * LUT_FLOATS;
    if (t.lo !== SHIPPED_LUTS[o] || t.hi !== SHIPPED_LUTS[o + 1]) same = false;
    for (let k = 0; k <= LUT_N && same; k++) if (t.cdf[k] !== SHIPPED_LUTS[o + 2 + k]) same = false;
  }
  ok(same, 'the five rank tables shipped are the builder\'s, every number to the bit (the same in every browser: no transcendental, one sort)');
  ok(SHIPPED_HEAP_KEY[0] === CLOUD_MAP_TUNE.peakJitter && SHIPPED_HEAP_KEY[1] === CLOUD_MAP_TUNE.peakFall && SHIPPED_HEAP_KEY[2] === CLOUD_MAP_TUNE.heapRough, "the heap table was built at the dials' starts");
  ok(MAP_LUTS.every((v, i) => v === SHIPPED_LUTS[i]), 'the map reads the shipped tables at its start');
  const v0 = MAP_LUT_STATE.version;
  const moved = ensureHeapLut({ peakJitter: 0.7, peakFall: 1.5, heapRough: 0.3 });
  const o = LUT_HEAP * LUT_FLOATS;
  const differs = MAP_LUTS[o] !== SHIPPED_LUTS[o] || MAP_LUTS[o + 30] !== SHIPPED_LUTS[o + 30];
  const back = ensureHeapLut(CLOUD_MAP_TUNE);
  ok(moved && differs && back && MAP_LUT_STATE.version === v0 + 2 && MAP_LUTS.every((v, i) => v === SHIPPED_LUTS[i]), 'the heap table is built again when its dials move and is the shipped one again at their starts (the card copies it at each version)');
  ok(!ensureHeapLut(CLOUD_MAP_TUNE), 'and is not built again while they stand');
}

// ---------------------------------------------------------------------------------------------- 2. the floor
{
  const T = CLOUD_MAP_TUNE;
  const floor = peakFloor(T.peakJitter, T.peakFall);
  const salt = saltOf(1234567, 24);
  // A 5 × 5 search, written here: no cone two squares off or more may ever stand over the floor.
  const wide = (gx: number, gz: number): number => {
    const fx0 = Math.floor(gx);
    const fz0 = Math.floor(gz);
    let best = -Infinity;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const h = hash2((fx0 + dx) & 0xffff, (fz0 + dz) & 0xffff, salt);
        const px = dx + 0.5 + ((h & 255) / 256 + 1 / 512 - 0.5) * T.peakJitter;
        const pz = dz + 0.5 + (((h >>> 8) & 255) / 256 + 1 / 512 - 0.5) * T.peakJitter;
        const v = living(h, 777, 0.123, (h >>> 16) / 65536) - T.peakFall * ((gx - fx0 - px) ** 2 + (gz - fz0 - pz) ** 2);
        if (v > best) best = v;
      }
    return best;
  };
  let worst = 0;
  let held = 0;
  for (let i = 0; i < 200000; i++) {
    const gx = R2x(i) * 5000 - 2500;
    const gz = R2z(i) * 5000 - 2500;
    const fx = Math.floor(gx);
    const fz = Math.floor(gz);
    const a = peaks(fx & 0xffff, fz & 0xffff, gx - fx, gz - fz, salt, 777, 0.123, T.peakJitter, T.peakFall, floor);
    const w = wide(gx, gz);
    if (w < floor) held++;
    worst = Math.max(worst, Math.abs(a - (w > floor ? w : floor)));
  }
  ok(worst === 0, `the peak field held at its floor is a 5 × 5 search's at 200,000 places to the bit (the floor held ${held} of them): no heap is cut at a lattice line`);
}

// ---------------------------------------------------------------------------------------------- 3. the mean, and full cover
{
  for (const [c, level] of [[0.15, 0], [0.35, 1], [0.6, 2], [0.85, 3]] as const) {
    const W = new World([cu(c)], level, { weatherAmp: 0 });
    let s = 0;
    const n = 60000;
    for (let i = 0; i < n; i++) s += W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6).cover;
    ok(Math.abs(s / n - c) < 0.012, `a layer at cover ${c} lays ${(s / n).toFixed(4)} over 4,000 km (the verdict's: within 0.009; wave 1's laid 0.064 at 0.15)`);
  }
  const W = new World([cu(1)], 4, { weatherAmp: 0 });
  let least = 1;
  for (let i = 0; i < 40000; i++) least = Math.min(least, W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6).cover);
  ok(least === 1, `full cover is whole at every place over 4,000 km (least ${least}; wave 1's laid 0.475 on average)`);
}

// ---------------------------------------------------------------------------------------------- 4. no seam
{
  const W = new World([cu(0.35)], 1);
  const f = (x: number, z: number): number => W.at(x, z).cover;
  let steep = 0;
  let seams = 0;
  for (let l = 0; l < 120; l++) {
    const x0 = R2x(l) * 40000 - 20000;
    const z0 = R2z(l) * 40000 - 20000;
    W.cam(Math.round(x0 / 1000) * 1000, Math.round(z0 / 1000) * 1000);
    const a = l * 2.399963;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    let pc = f(x0, z0);
    for (let k = 1; k <= 400; k++) {
      const cc = f(x0 + ux * 20 * k, z0 + uz * 20 * k);
      if (Math.abs(cc - pc) > 0.25) {
        steep++;
        let s0 = 20 * (k - 1);
        let s1 = 20 * k;
        let v0 = pc;
        let v1 = cc;
        for (let it = 0; it < 20; it++) {
          const sm = 0.5 * (s0 + s1);
          const vm = f(x0 + ux * sm, z0 + uz * sm);
          if (Math.abs(vm - v0) > Math.abs(v1 - vm)) {
            s1 = sm;
            v1 = vm;
          } else {
            s0 = sm;
            v0 = vm;
          }
        }
        if (Math.abs(v1 - v0) > 0.05) seams++;
      }
      pc = cc;
    }
  }
  ok(seams === 0, `no seam along 960 km of line through the twin's own texel (${steep} steep rims halved to 2 cm, ${seams} seams)`);
}

// ---------------------------------------------------------------------------------------------- 5. life
{
  const a = new World([cu(0.35)], 1, { weatherAmp: 0 }, NOW);
  const b = new World([cu(0.35)], 1, { weatherAmp: 0 }, NOW + 1);
  let worst = 0;
  for (let i = 0; i < 20000; i++) {
    const x = R2x(i) * 200000 - 100000;
    const z = R2z(i) * 200000 - 100000;
    const c0 = a.near(x, z).cover;
    worst = Math.max(worst, Math.abs(b.near(x, z).cover - c0));
  }
  ok(worst < 0.1, `no place moves more than a tenth in a second (most ${worst.toFixed(4)}): heaps grow and fade, nothing pops`);
  const means: number[] = [];
  for (let m = 0; m <= 120; m += 30) {
    const W = new World([cu(0.35)], 1, { weatherAmp: 0 }, NOW + m * 60);
    let s = 0;
    for (let i = 0; i < 20000; i++) s += W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6).cover;
    means.push(s / 20000);
  }
  ok(Math.max(...means) - Math.min(...means) < 0.02, `the cover holds over two hours while heaps and groups live (${means.map((v) => v.toFixed(3)).join(' ')})`);
}

// ---------------------------------------------------------------------------------------------- 6. the weather field
{
  // World-fixed: one place read from two cameras 20 km apart, and by two layers of other cells and drifts, has one level.
  const L2 = cleanLayer({ name: 'alto', types: ['altocumulus'], cover: [0.3, 0.4, 0.5, 0.6, 0.7], cellSize: 700 }, null);
  const W = new World([cu([0.2, 0.35, 0.5, 0.75, 0.95]), L2], 1.3, {}, NOW, [[123456.7, -98765.4], [-55555.5, 22222.25]], [111111.1, -77777.7]);
  let worstCam = 0;
  let worstLayer = 0;
  let spread = 0;
  for (let i = 0; i < 2000; i++) {
    const x = R2x(i) * 60000 - 30000;
    const z = R2z(i) * 60000 - 30000;
    W.cam(-10000, 3000);
    const a = W.at(x, z);
    const la = a.level;
    const ca = a.cover;
    const lb = W.at(x, z, 1).level;
    W.cam(10000, -3000);
    const b = W.at(x, z);
    worstCam = Math.max(worstCam, Math.abs(b.level - la), Math.abs(b.cover - ca));
    worstLayer = Math.max(worstLayer, Math.abs(lb - la));
    spread = Math.max(spread, Math.abs(la - 1.3));
  }
  ok(worstCam < 1e-6, `the field is fixed to the world: one place from two cameras 20 km apart reads one level and one cover (worst ${worstCam.toExponential(2)})`);
  ok(worstLayer < 1e-6, `and one field for the whole sky: two layers of other cells and drifts read one level at a place (worst ${worstLayer.toExponential(2)})`);
  ok(spread > 0.3, `it moves the level by place (up to ${spread.toFixed(2)} levels within 60 km on a fair day)`);
  // Its mean over the world is the run's level on a fair day.
  for (const level of [0.5, 1, 1.4]) {
    const F = new World([cu([0.2, 0.35, 0.5, 0.75, 0.95])], level);
    let s = 0;
    const n = 100000;
    for (let i = 0; i < n; i++) s += F.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6).level;
    ok(Math.abs(s / n - level) < 0.02, `on a fair day (level ${level}) its mean over 4,000 km is the schedule's level: ${(s / n).toFixed(4)} (the field's own mean, 0.006 levels, the verdict's)`);
  }
  // On a wet day it only adds, and narrows toward the level: a steady-rain sky stays overcast to the horizon.
  for (const level of [3.5, 3.8]) {
    const F = new World([cu([0.2, 0.35, 0.5, 0.75, 0.95])], level);
    const wet = F.stack[18];
    const up = F.T.weatherAmp * (1 - F.T.wetNarrow * wet);
    let least = Infinity;
    let most = -Infinity;
    let below = 0;
    let laid = 0;
    const cNow = 0.75 + (level - 3) * 0.2;
    for (let i = 0; i < 40000; i++) {
      const t = F.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6);
      least = Math.min(least, t.level - level);
      most = Math.max(most, t.level - level);
      // Part D (part B's checker, item 7): the deck's cover at each place's own level (its line there, as the map lays it)
      // never under its cover now, and the cover laid on average at least that.
      const lv = Math.min(4, t.level);
      const lineHere = lv <= 4 ? 0.75 + (lv - 3) * 0.2 : 0.95;
      if (lineHere < cNow - 1e-6) below++;
      laid += t.cover;
    }
    ok(wet > 0.99 && least >= 0 && most <= up + 1e-9 && below === 0 && laid / 40000 >= cNow - 0.012, `on a wet day (level ${level}) it never takes weather away and stays within ${up.toFixed(2)} levels over it (${least.toFixed(3)} to ${most.toFixed(3)}); no place's cover line falls under the level's (${below} do), and it lays ${(laid / 40000).toFixed(3)} against ${cNow.toFixed(3)}`);
  }
  // At a reach of nought it is one level everywhere, as before.
  const off = new World([cu(0.4)], 1.7, { weatherAmp: 0 });
  let worstOff = 0;
  for (let i = 0; i < 5000; i++) worstOff = Math.max(worstOff, Math.abs(off.near(R2x(i) * 1e6, R2z(i) * 1e6).level - 1.7));
  ok(worstOff === 0, 'at weatherAmp 0 the level is the run\'s at every place');
}

// ---------------------------------------------------------------------------------------------- 7. the slot the field keeps
{
  // Clear at level 0, cloudy from level 1: the field reaches over a level up at places on a fair day, so the layer keeps its slot.
  const L = cleanLayer({ name: 'mid', types: ['altocumulus'], cover: [0, 0.3, 0.4, 0.5, 0.5] }, null);
  const withField = new World([L], 0);
  const without = new World([L], 0, { weatherAmp: 0 });
  ok(withField.stack[7] > 0 && without.stack[7] === 0, `a layer clear at the level now keeps its slot where the field lays it somewhere (count ${withField.stack[7]}; ${without.stack[7]} with no field)`);
  let cloudy = 0;
  for (let i = 0; i < 20000; i++) if (withField.near(R2x(i) * 1e6, R2z(i) * 1e6).cover > 0.5) cloudy++;
  ok(cloudy > 0, `and lays its cloud where the field raises the level (${cloudy} of 20,000 places)`);
  // The frame's packing keeps the counts packStack makes, with the field's reach.
  const f = newStackFrame();
  f.groundY = 0;
  f.hour = 0.3;
  f.regions = 0;
  const a = new Float32Array(CLOUD_STACK_FLOATS);
  const b = new Float32Array(CLOUD_STACK_FLOATS);
  const covers = new Float64Array(CLOUD_LAYER_MAX * COVER_FLOATS);
  const layers = [L, cu([0.1, 0, 0, 0, 0.2]), cu(0)];
  let worst = 0;
  for (let lv = 0; lv <= 4; lv += 0.25) {
    for (const up of [0, 0.4, 1.2]) {
      f.level = lv;
      f.wet = lv / 4;
      f.reachUp = up;
      f.reachDown = up * (1 - f.wet);
      const n = packStack(layers, f, a);
      f.level = 4 - lv;
      packStack(layers, f, b);
      packCovers(layers, covers);
      f.level = lv;
      packStackFrame(n, covers, f, b);
      for (let i = 0; i < n * CLOUD_LAYER_VEC4 * 4; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    }
  }
  ok(worst === 0, "the frame's packing is packStack's to the bit with the covers by level, the swing and the field's reach");
  ok(a[20] === 0 && a[21] === Math.fround(0.3) && a[25] === Math.fround(0 * 0.3), 'each layer carries its covers by level and its swing now (s5, s6)');
}

// ---------------------------------------------------------------------------------------------- 8. the second slice
{
  const W = new World([cu(0.5)], 1.2);
  W.cam(3000, -7000);
  const N = CLOUD_MAP_RINGS.near.size;
  const a = new Uint8Array(N * N * 4);
  const b = new Uint8Array(N * N * 4);
  evalRing(W.stack, types, W.plan, W.mf, W.T, 0, 0, a, b);
  const t = new TexelOut();
  let worst = 0;
  let towers = 0;
  let cores = 0;
  for (let k = 0; k < 400; k++) {
    const i = (k * 37) % N;
    const j = (k * 101) % N;
    evalTexel(W.stack, types, W.plan, W.mf, W.T, 0, 0, i - N / 2, j - N / 2, t);
    const o = (j * N + i) * 4;
    // Each channel against the texel's own number as the card encodes it. Part C: the base (0.5 + 0.5 · base over the spread)
    // in the first slice's b, beside the cover, so the march reads it with no second picture; the rain rate in the second's r.
    // Part D: at the frame's scale, and the level from −2 to 6 (`LEVEL_ENC_LO`, `LEVEL_ENC_SPAN`).
    const enc = 0.5 + (0.5 * t.base) / W.mf.baseScale;
    worst = Math.max(worst, Math.abs(a[o + 2] / 255 - enc), Math.abs(b[o] / 255 - t.wet), Math.abs(b[o + 1] / 255 - t.core), Math.abs(b[o + 2] / 255 - t.tower), Math.abs(b[o + 3] / 255 - (t.level - LEVEL_ENC_LO) / LEVEL_ENC_SPAN));
    if (t.tower > 0) towers++;
    if (t.core > 0) cores++;
    if (Math.abs(a[o] / 255 - t.cover) > 0.5 / 255 + 1e-9) worst = 1;
  }
  ok(worst <= 0.5 / 255 + 1e-9, 'the first slice holds the base (over the spread) beside the cover, and the second the rain rate, the core, the tower and the level over four, each to half a step');
  ok(towers > 0 && cores > 0 && towers < cores, `some heaps' cores and fewer towers are written (${cores} cores, ${towers} towers of 400 texels)`);
}

// Part D: a line walk for seams (section 4's, for any channel): every step over a quarter between neighbours 20 m apart halved to
// 2 cm, a step still over 0.05 there a true discontinuity.
function seamWalk(W: World, read: (x: number, z: number) => number, lines: number, steps: number, salt = 0): { steep: number; seams: number } {
  let steep = 0;
  let seams = 0;
  for (let l = 0; l < lines; l++) {
    const x0 = R2x(l + salt) * 40000 - 20000;
    const z0 = R2z(l + salt) * 40000 - 20000;
    W.cam(Math.round(x0 / 1000) * 1000, Math.round(z0 / 1000) * 1000);
    const a = (l + salt) * 2.399963;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    let pc = read(x0, z0);
    for (let k = 1; k <= steps; k++) {
      const cc = read(x0 + ux * 20 * k, z0 + uz * 20 * k);
      if (Math.abs(cc - pc) > 0.25) {
        steep++;
        let s0 = 20 * (k - 1);
        let s1 = 20 * k;
        let v0 = pc;
        let v1 = cc;
        for (let it = 0; it < 20; it++) {
          const sm = 0.5 * (s0 + s1);
          const vm = read(x0 + ux * sm, z0 + uz * sm);
          if (Math.abs(vm - v0) > Math.abs(v1 - vm)) {
            s1 = sm;
            v1 = vm;
          } else {
            s0 = sm;
            v0 = vm;
          }
        }
        if (Math.abs(v1 - v0) > 0.05) seams++;
      }
      pc = cc;
    }
  }
  return { steep, seams };
}
const coverNowOf = (L: CloudLayer, lv: number): number => {
  const lo = Math.floor(lv);
  const hi = Math.min(4, lo + 1);
  return Math.min(1, Math.max(0, L.cover[lo] + (lv - lo) * (L.cover[hi] - L.cover[lo])));
};

// ---------------------------------------------------------------------------------------------- 10. the cut's ends (part D)
// Part B's checker, item 1: the sheet's clamped ends (4% of places at exactly 0, 4% at exactly 1) and the heap table's top passed a
// cut shrunk to nothing: pops as the wetness left nought at level 1.5, a speckle in clear regions at `regionK` under 1, true seams
// where the field lifts a rain deck to cover 1, and a sheet that never reached its ends. Now the sheet is ranked through its table
// and every rank is held `RANK_END` inside its ends.
{
  const st = (c: number): CloudLayer => cleanLayer({ name: 'st', types: ['stratus'], shares: [1], cover: [c, c, c, c, c] }, null);
  const flat = { weatherAmp: 0, regionK: 0, fieldK: 0, groupK: 0 };
  const ends: string[] = [];
  let endsOk = true;
  for (const c of [0.001, 0.02, 0.98, 0.999]) {
    const W = new World([st(c)], 1, flat);
    let s = 0;
    const n = 40000;
    for (let i = 0; i < n; i++) s += W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6).cover;
    ends.push(`${c}: ${(s / n).toFixed(4)}`);
    if (Math.abs(s / n - c) > 0.003) endsOk = false;
  }
  ok(endsOk, `the sheet lays its cover to both ends, the cascade flat (${ends.join(', ')}; part B laid 0.040, 0.048 and 0.960 at 0.001, 0.02 and 0.999)`);
  // The pop: the cirrus and middle decks the checker found popping, the level eased by 2e-6 across 1.5 (the wetness leaving nought).
  const decks: CloudLayer[] = [];
  for (const w of ['naboo', 'endor', 'lok', 'tatooine']) {
    const s = cloudStartFor(w, w, null).layers;
    decks.push(s[1]);
    // (No world starts with its Middle deck; held here as it lays when he adds it, `cloudDeckFor`.)
    if (w === 'naboo' || w === 'lok') decks.push(cloudDeckFor('middle', w, w));
  }
  let jumps = 0;
  let places = 0;
  for (const L of decks) {
    const a = new World([L], 1.5 - 1e-6);
    const b = new World([L], 1.5 + 1e-6);
    for (let i = 0; i < 25000; i++) {
      const x = R2x(i) * 4e6 - 2e6;
      const z = R2z(i) * 4e6 - 2e6;
      const ca = a.near(x, z).cover;
      if (Math.abs(b.near(x, z).cover - ca) > 0.5) jumps++;
      places++;
    }
  }
  ok(jumps === 0, `no place pops as the level eases across 1.5, where the wetness leaves nought (${jumps} of ${places} places of ${decks.length} decks jump; part B: 2,256 of 200,000 on the cirrus decks)`);
  // At `regionK` under one a clear region holds a sliver of cover, which must lay a sliver, not a speckle of whole places.
  // (Naboo's High deck, the start's second.)
  const L = cloudStartFor('naboo', 'naboo', null).layers[1];
  const k1 = new World([L], 1, { weatherAmp: 0, regionK: 1 });
  const k9 = new World([L], 1, { weatherAmp: 0, regionK: 0.999 });
  let m1 = 0;
  let m9 = 0;
  let speck = 0;
  for (let i = 0; i < 40000; i++) {
    const x = R2x(i) * 4e6 - 2e6;
    const z = R2z(i) * 4e6 - 2e6;
    const c1 = k1.near(x, z).cover;
    const c9 = k9.near(x, z).cover;
    m1 += c1;
    m9 += c9;
    if (c9 - c1 > 0.5) speck++;
  }
  ok(speck === 0 && Math.abs(m9 - m1) / 40000 < 0.002, `at regionK 0.999 the clear regions lay no speckle (${speck} places more than half cloud where regionK 1 lays clear; means ${(m1 / 40000).toFixed(4)} and ${(m9 / 40000).toFixed(4)})`);
  // The level-4 seams: Naboo's low deck at level 4 with the field on lifted to whole cover along lines.
  const N4 = new World([cloudStartFor('naboo', 'naboo', null).layers[0]], 4);
  const sw = seamWalk(N4, (x, z) => N4.at(x, z).cover, 150, 1000, 300);
  ok(sw.seams === 0, `no seam where the field lifts a rain deck to whole cover: Naboo's low deck at level 4 over 3,000 km of line (${sw.steep} steep rims halved to 2 cm, ${sw.seams} seams; part B: 1)`);
}

// ---------------------------------------------------------------------------------------------- 11. the mean over the field (part D)
// Part B's checker, item 2: the field's level averages the schedule's, but a deck's cover line bends between whole levels, so its
// cover averaged over the field drifted (Taanab's low deck +0.053 at level 2). `meanShiftInto` holds it in closed form.
{
  // The closed form against a fine average over the field's rank (written here: the field moves the level `down · (2u − 1)`
  // under a half and `up · (2u − 1)` over, uniformly in u), the shift making it the cover now.
  const fine = (cov: number[], swing: number, lv: number, up: number, down: number, shift: number): number => {
    let s = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const L = lv + (u < 0.5 ? down : up) * (2 * u - 1);
      const k = Math.min(3, Math.max(0, Math.floor(L)));
      s += Math.min(1, Math.max(0, cov[k] + (L - k) * (cov[k + 1] - cov[k]) + swing - shift));
    }
    return s / n;
  };
  let worst = 0;
  let moved = 0;
  let held = 0;
  const E = CLOUD_MAP_TUNE.holdEnds;
  for (const cov of [[0, 0.1, 0.3, 0.6, 0.8], [0.3, 0.45, 0.55, 0.75, 0.9], [0.5, 0.5, 0.35, 0.2, 0.1], [0.25, 0.2, 0.15, 0.1, 0.1], [0.92, 0.88, 0.85, 0.8, 0.7]]) {
    for (const lv of [0, 0.5, 1, 1.4]) {
      const lo = Math.floor(lv);
      const cNow = Math.min(1, Math.max(0, cov[lo] + (lv - lo) * (cov[lo + 1] - cov[lo]) + 0.05));
      // Held whole only where the cover now stands `holdEnds` inside both ends.
      if (cNow < E || cNow > 1 - E) continue;
      meanShiftInto(cov, 0, 0.05, lv, 1.2, 1.2, 0, 1, E);
      worst = Math.max(worst, Math.abs(fine(cov, 0.05, lv, 1.2, 1.2, MEAN_SHIFT[0]) - cNow));
      moved = Math.max(moved, Math.abs(fine(cov, 0.05, lv, 1.2, 1.2, 0) - cNow));
      held++;
    }
  }
  meanShiftInto([0, 0, 0.3, 0.6, 0.8], 0, 0, 1.5, 1.2, 1.2, 1, 1, E);
  const wetNone = MEAN_SHIFT[0];
  meanShiftInto([0, 0, 0.3, 0.6, 0.8], 0, 0, 1.5, 1.2, 1.2, 0, 0, E);
  const holdNone = MEAN_SHIFT[0];
  meanShiftInto([0, 0, 0.3, 0.6, 0.8], 0, 0, 1.5, 0, 0, 0, 1, E);
  const reachNone = MEAN_SHIFT[0];
  meanShiftInto([0, 0, 0.3, 0.6, 0.8], 0, 0, 0.5, 1.2, 1.2, 0, 1, E);
  const clearNow = MEAN_SHIFT[0];
  ok(held >= 12 && worst < 1e-4 && moved > 0.01 && wetNone === 0 && holdNone === 0 && reachNone === 0 && clearNow === 0, `the shift holds a deck's mean over the field to its cover now on a fair day (${held} decks and levels, worst ${worst.toExponential(1)} against ${moved.toFixed(3)} unheld), and is nought on a wholly wet day, at holdMean 0, at a reach of nought and for a deck clear now (it lays its weather where the field raises the level)`);
  // Laid by the map over 4,000 km: the decks the checker listed, at fair levels and at level 2, the field on.
  const rows: string[] = [];
  let off = 0;
  let offUnheld = 0;
  for (const [w, d] of [['taanab', 0], ['taanab', 1], ['naboo', 0], ['endor', 0], ['kashyyyk', 0]] as const) {
    // (No world starts with its Middle deck; the deck as it lays when he adds it, `cloudDeckFor`, is what this holds.)
    const L = d === 0 ? { ...cloudStartFor(w, w, null).layers[d], on: true } : cloudDeckFor('middle', w, w);
    for (const lv of [0.5, 1.4, 2]) {
      const n = 30000;
      let s = 0;
      let s0 = 0;
      const W = new World([L], lv);
      const U = new World([L], lv, { holdMean: 0 });
      for (let i = 0; i < n; i++) {
        const x = R2x(i) * 4e6 - 2e6;
        const z = R2z(i) * 4e6 - 2e6;
        s += W.near(x, z).cover;
        s0 += U.near(x, z).cover;
      }
      const c = coverNowOf(L, lv);
      off = Math.max(off, Math.abs(s / n - c));
      offUnheld = Math.max(offUnheld, Math.abs(s0 / n - c));
      rows.push(`${w} ${d === 0 ? 'low' : 'middle'} ${lv}: ${(s / n - c).toFixed(3)} (unheld ${(s0 / n - c).toFixed(3)})`);
    }
  }
  ok(off < 0.015 && offUnheld > 0.02, `each deck lays its cover now on average with the field on (worst ${off.toFixed(3)}; unheld ${offUnheld.toFixed(3)}): ${rows.join('; ')}`);
}

// ---------------------------------------------------------------------------------------------- 12. the types by place (part D)
// Part B's checker, item 3: the cuts between a deck's types follow the level the field gives each place, so a far place it raises
// holds its own weather's types; the map stores the weights' type coordinate, the march decodes it.
{
  const L = cleanLayer({ name: 'mixed', types: ['cumulus', 'cumulonimbus'], shares: [[1, 1, 0.5, 0, 0], [0, 0, 0.5, 1, 1]], cover: [0.4, 0.4, 0.4, 0.4, 0.4] }, null);
  const W = new World([L], 0.6);
  const F = new World([L], 0.6, { weatherAmp: 0 });
  let storm = 0;
  let stormFlat = 0;
  for (let i = 0; i < 20000; i++) {
    const x = R2x(i) * 4e6 - 2e6;
    const z = R2z(i) * 4e6 - 2e6;
    const t = W.near(x, z);
    if (t.level > 1.5 && t.mix > 0.3) storm++;
    if (F.near(x, z).mix > 0.3) stormFlat++;
  }
  ok(storm > 0 && stormFlat === 0, `a deck of fair cumulus at level 0.6 holds its storm type where the field raises a place past level 1.5 (${storm} of 20,000 places), and none with the field off`);
  const w = new Float64Array(3);
  let worst = 0;
  for (let a = 0; a <= 1; a += 0.05) {
    mixDecodeInto(mixCodeOf(a, 0), w);
    worst = Math.max(worst, Math.abs(w[0] - (1 - a)), Math.abs(w[1] - a), Math.abs(w[2]));
    mixDecodeInto(mixCodeOf(1 - a, a), w);
    worst = Math.max(worst, Math.abs(w[0]), Math.abs(w[1] - (1 - a)), Math.abs(w[2] - a));
  }
  ok(worst < 1e-12, 'the type coordinate decodes to the weights wherever two neighbouring types blend');
}

// ---------------------------------------------------------------------------------------------- 13. the crease (part D)
// Part B's checker, item 6: a merged mass took one low dome, a flat lens from below; each heap's top now dips toward the seam with
// the next (where the highest and the next highest cone meet).
{
  const W0 = new World([cu(0.7)], 1, { weatherAmp: 0, heapCrease: 0 });
  const W5 = new World([cu(0.7)], 1, { weatherAmp: 0 });
  let cloud = 0;
  let dipped = 0;
  let whole = 0;
  let outside = 0;
  for (let i = 0; i < 40000; i++) {
    const x = R2x(i) * 4e6 - 2e6;
    const z = R2z(i) * 4e6 - 2e6;
    const a = W0.near(x, z);
    const ta = a.top;
    const ca = a.cover;
    const tb = W5.near(x, z).top;
    if (!(ca > 0.99)) continue;
    cloud++;
    const r = tb / ta;
    if (r < 1 - W5.T.heapCrease + 1e-9 - 1e-6 || r > 1 + 1e-9) outside++;
    if (r < 0.8) dipped++;
    if (r > 0.999) whole++;
  }
  ok(outside === 0 && dipped > 0.05 * cloud && whole > 0.05 * cloud, `a merged mass's tops dip toward the seams between its heaps: of ${cloud} cloudy places ${((100 * dipped) / cloud).toFixed(0)}% stand under 0.8 of the one dome's top and ${((100 * whole) / cloud).toFixed(0)}% keep it whole, none under 1 − heapCrease`);
  const sw = seamWalk(W5, (x, z) => W5.at(x, z).top, 60, 400, 500);
  ok(sw.seams === 0, `the tops have no seam (${sw.steep} steep steps halved to 2 cm along 480 km of line, ${sw.seams} seams)`);
  const pair = new Float64Array(2);
  let never = true;
  for (let i = 0; i < 20000; i++) {
    peaksPairInto(i & 0xffff, (i * 7) & 0xffff, R2x(i), R2z(i), saltOf(99, 24), 3, 0.25, 0.9, 1.5, peakFloor(0.9, 1.5), pair);
    if (pair[1] > pair[0]) never = false;
  }
  ok(never, 'the next highest cone never stands over the highest');
}

// ---------------------------------------------------------------------------------------------- 14. the ground (part D)
// The brief's item 5: one coarse height field of the world's own terrain, read alike by the twin, the card and the march; more cloud
// over high ground and on the windward slopes, less in the lee, bases a share of the rise, every term off where no ground is.
{
  clearGround(CLOUD_GROUND);
  const L = cu(0.35);
  const wind = (dx: number): number[][] => [[dx, 0, 10, 0]];
  // A ridge 900 m high running north to south at x = 0, the wind from the west, the world's ground at nought.
  const n = 129;
  const step = 256;
  const x0 = -16384;
  const hts = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hts[j * n + i] = 900 * Math.exp(-(((x0 + i * step) / 2500) ** 2) / 2);
  // Off where none was made, and the dials at nought a true off with one. (A world planned with no ground reads none: its plan's
  // r1 is nought, so the cameras below stay put while the ground is laid.)
  const zeroDials = { orogHigh: 0, orogWind: 0, orogLee: 0, orogTower: 0, baseTerrain: 0 };
  const none = new World([L], 1, { weatherAmp: 0 }, NOW, wind(0));
  none.cam(0.5, 0.5);
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
  const zeroed = new World([L], 1, { weatherAmp: 0, ...zeroDials }, NOW, wind(0));
  zeroed.cam(0.5, 0.5);
  let same = zeroed.plan[6] > 0 && none.plan[6] === 0;
  for (let i = 0; i < 4000 && same; i++) {
    const x = R2x(i) * 30000 - 15000;
    const z = R2z(i) * 30000 - 15000;
    const a = { ...none.at(x, z) };
    const b = zeroed.at(x, z);
    if (!Object.is(a.cover, b.cover) || !Object.is(a.top, b.top) || !Object.is(a.base, b.base) || !Object.is(a.tower, b.tower)) same = false;
  }
  ok(same, 'with every ground dial at nought the map is what it is with no ground, to the bit at 4,000 places');
  // The ridge's say, against the same clouds with no ground: ten drifts of the deck over the ridge, places along 30 km of it.
  const strips: [string, number, number][] = [['far upwind', -15000, -12000], ['windward slope', -3500, -1200], ['the crest', -400, 400], ['the lee', 2500, 8000]];
  const sums = strips.map(() => [0, 0, 0]);
  let baseCrest = 0;
  let baseN = 0;
  for (let d = 0; d < 10; d++) {
    clearGround(CLOUD_GROUND);
    const flat = new World([L], 1, { weatherAmp: 0 }, NOW, wind(d * 7777.7));
    flat.cam(0.5, 0.5);
    setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
    const G = new World([L], 1, { weatherAmp: 0 }, NOW, wind(d * 7777.7));
    G.cam(0.5, 0.5);
    for (let s = 0; s < strips.length; s++) {
      for (let k = 0; k < 400; k++) {
        const x = strips[s][1] + ((strips[s][2] - strips[s][1]) * (k % 20)) / 19;
        const z = -15000 + 1500 * Math.floor(k / 20) + 0.25;
        const a = { ...flat.at(x, z) };
        const b = G.at(x, z);
        sums[s][0] += a.cover;
        sums[s][1] += b.cover;
        sums[s][2]++;
        if (s === 2) {
          baseCrest += b.base - a.base;
          baseN++;
        }
      }
    }
  }
  const mean = strips.map((st, s) => ({ name: st[0], flat: sums[s][0] / sums[s][2], ground: sums[s][1] / sums[s][2] }));
  const words = mean.map((m) => `${m.name} ${m.flat.toFixed(3)} → ${m.ground.toFixed(3)}`).join('; ');
  ok(Math.abs(mean[0].ground - mean[0].flat) < 1e-3 && mean[1].ground > mean[1].flat + 0.05 && mean[2].ground > mean[2].flat + 0.05 && mean[3].ground < mean[3].flat - 0.05, `a ridge 900 m high under a fair cumulus deck, the wind from the west: ${words}`);
  const rise = baseCrest / baseN;
  ok(Math.abs(rise - CLOUD_MAP_TUNE.baseTerrain * groundAt(CLOUD_GROUND, 0, 0)) < 0.3 * CLOUD_MAP_TUNE.baseTerrain * 900, `the bases over the crest stand ${rise.toFixed(0)} m higher (baseTerrain ${CLOUD_MAP_TUNE.baseTerrain} of the ridge's ${groundAt(CLOUD_GROUND, 0, 0).toFixed(0)} m, the bilinear crest)`);
  // World-fixed: one place from two cameras 20 km apart reads one cover over the ridge.
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
  const Wf = new World([L], 1, { weatherAmp: 0 }, NOW, wind(1234.5));
  let worstCam = 0;
  for (let i = 0; i < 2000; i++) {
    const x = R2x(i) * 20000 - 10000;
    const z = R2z(i) * 20000 - 10000;
    Wf.cam(-10000.5, 3000.5);
    const c = Wf.at(x, z).cover;
    Wf.cam(10000.5, -3000.5);
    worstCam = Math.max(worstCam, Math.abs(Wf.at(x, z).cover - c));
  }
  ok(worstCam < 1e-6, `the ground is fixed to the world: two cameras 20 km apart read one cover over the ridge (worst ${worstCam.toExponential(2)})`);
  // Past the grid the ground is the reference (its edge eased to it), so the hook is off there: 60 km away, as with none.
  clearGround(CLOUD_GROUND);
  const Wn = new World([L], 1, { weatherAmp: 0 }, NOW, wind(1234.5));
  Wn.cam(65000.5, 0.5);
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
  Wf.cam(65000.5, 0.5);
  let farSame = Wf.plan[6] > 0;
  for (let i = 0; i < 500 && farSame; i++) {
    const x = 60000 + R2x(i) * 10000;
    const z = R2z(i) * 10000;
    const g = { ...Wf.at(x, z) };
    const h = Wn.at(x, z);
    if (!Object.is(g.cover, h.cover) || !Object.is(g.base, h.base)) farSame = false;
  }
  ok(farSame && groundEdgeOf(CLOUD_GROUND.n, (1e6 - CLOUD_GROUND.x0) / CLOUD_GROUND.step, 10) === 0, 'past the grid the hook is off: 60 km away the map is what it is with no ground (the edge weight nought there)');
  // The W2b fixer (part D's checker, item 2): a plateau 400 m over the world's ground to the grid's very edge, the wind across
  // the edge. The heights stay bare to the edge (no slope made by easing them to the reference), each term fades by its own read's
  // edge weight: with `orogHigh` at nought (a plateau has no slope and no lee) the map is the bare map everywhere, at the edge and
  // within `leeReach` past it, where the lee read 8 km upwind lands on the plateau; with it, only inside the grid.
  {
    const pn = 129;
    const plateau = new Float64Array(pn * pn).fill(400);
    for (const dx of [10, -10]) {
      clearGround(CLOUD_GROUND);
      const bare = new World([L], 1, { weatherAmp: 0 }, NOW, [[0, 0, dx, 0]]);
      bare.cam(16000.5, 0.5);
      setGround(CLOUD_GROUND, plateau, pn, x0, x0, step, 0, 'a plateau', CLOUD_MAP_TUNE.groundSmooth);
      const flatHigh = new World([L], 1, { weatherAmp: 0, orogHigh: 0 }, NOW, [[0, 0, dx, 0]]);
      flatHigh.cam(16000.5, 0.5);
      const high = new World([L], 1, { weatherAmp: 0 }, NOW, [[0, 0, dx, 0]]);
      high.cam(16000.5, 0.5);
      let worstFlat = 0;
      let pastMoved = 0;
      let insideMoved = 0;
      for (let i = 0; i < 4000; i++) {
        const x = 8000 + R2x(i) * (16384 + CLOUD_MAP_TUNE.leeReach + 2000 - 8000);
        const z = R2z(i) * 20000 - 10000;
        const b = bare.at(x, z).cover;
        worstFlat = Math.max(worstFlat, Math.abs(flatHigh.at(x, z).cover - b));
        const h = high.at(x, z).cover;
        if (x > 16384 && h !== b) pastMoved++;
        if (x < 12000 && h > b) insideMoved++;
      }
      ok(worstFlat === 0 && pastMoved === 0 && insideMoved > 0, `a plateau to the grid's edge, the wind ${dx > 0 ? 'off it' : 'onto it'}: no slope or lee is made at its edge (worst ${worstFlat} with \`orogHigh\` 0, at the edge and ${CLOUD_MAP_TUNE.leeReach / 1000} km past it), and its height's say holds inside the grid (${insideMoved} places raised) and nowhere past it`);
    }
  }
  // A full deck stays whole over the ridge and in its lee, a clear deck clear.
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
  const full = new World([cu(1)], 4, { weatherAmp: 0 }, NOW, wind(0));
  const clear = new World([cu(0)], 1, { weatherAmp: 0 }, NOW, wind(0));
  full.cam(0.5, 0.5);
  clear.cam(0.5, 0.5);
  let least = 1;
  let most = 0;
  for (let i = 0; i < 4000; i++) {
    const x = R2x(i) * 20000 - 10000;
    const z = R2z(i) * 20000 - 10000;
    least = Math.min(least, full.at(x, z).cover);
    most = Math.max(most, clear.at(x, z).cover);
  }
  ok(least === 1 && most === 0, `a whole deck stays whole over the ridge and in its lee (least ${least}), a clear one clear (most ${most})`);
  // The grid: its poles the source's inside the fade, its edge the reference; made from a world's heights and from a converted
  // world's raw-frame grid (raw x runs against the game's), each the same at every pole.
  const inside = groundAt(CLOUD_GROUND, x0 + 40 * step, x0 + 50 * step);
  // The W2b fixer: bare to its edge (the ridge's own poles there), its edge weight a fade's width (`GROUND_FADE`) in.
  ok(Math.abs(inside - hts[50 * n + 40]) < 1e-3 && CLOUD_GROUND.data[0] === Math.fround(hts[0]) && GROUND_FADE === 16 && groundEdgeOf(n, 0, 64) === 0 && groundEdgeOf(n, 16, 64) === 1 && groundEdgeOf(n, -3, 64) === 0, 'the grid holds the heights at its poles to its very edge, and the ground\'s say eases in over its outer 16 texels');
  // And its smoothed twin: the bare grid at a spread of nought, a Gaussian's at the dial's (a ridge's crest lowered, its mean kept).
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge', 1500);
  const crest = CLOUD_GROUND.smooth[64 * GROUND_N + 64];
  let sumB = 0;
  let sumS = 0;
  for (let i = 0; i < n; i++) {
    sumB += CLOUD_GROUND.data[64 * GROUND_N + i];
    sumS += CLOUD_GROUND.smooth[64 * GROUND_N + i];
  }
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge', 0);
  const bareSame = CLOUD_GROUND.smooth.every((v, k) => v === CLOUD_GROUND.data[k]);
  ok(bareSame && crest < 900 && crest > 700 && Math.abs(sumS - sumB) < 1e-3 * sumB, `the smoothed grid is the bare one at a spread of nought, and at 1,500 m lowers the 900 m ridge's crest to ${crest.toFixed(0)} m and keeps its section's sum (${sumB.toFixed(0)} against ${sumS.toFixed(0)})`);
  const src = (x: number, z: number): number => 100 + 0.01 * x - 0.02 * z;
  await makeGround(CLOUD_GROUND, { swg: null, heightAt: src, hRef: 7 });
  const fromHeights = CLOUD_GROUND.n > 100 && Math.abs(groundAt(CLOUD_GROUND, 1024, -2048) - src(1024, -2048)) < 1e-3;
  const centre = { x: 300, z: -500 };
  await makeGround(CLOUD_GROUND, {
    swg: { mapWidth: 16384, centerX: centre.x, centerZ: centre.z, grid: async (sx, sz, gn, gs) => ({ heights: Float64Array.from({ length: gn * gn }, (_, k) => src(centre.x - (sx + (k % gn) * gs), sz + Math.floor(k / gn) * gs - centre.z)) }) },
    heightAt: () => Number.NaN,
    hRef: 7,
  });
  const fromGrid = CLOUD_GROUND.from.includes('pole grid') && Math.abs(groundAt(CLOUD_GROUND, 1024, -2048) - src(1024, -2048)) < 1e-3 && Math.abs(groundAt(CLOUD_GROUND, -3072, 5120) - src(-3072, 5120)) < 1e-3;
  ok(fromHeights && fromGrid, "the grid is made the same from a world's heights and from a converted world's raw-frame pole grid (its x turned to the game's)");
  // A layer measured over the ground (`overGround`, written for pass 5's fog and set by no world) went in the shape rebuild's
  // step 2: a layer handed one is cleaned without it, packs nought in s6.w, and its base rides the ground's rise by `baseTerrain`
  // alone, as every layer's does.
  setGround(CLOUD_GROUND, hts, n, x0, x0, step, 0, 'a test ridge');
  const fogL = cleanLayer({ name: 'fog', types: ['stratus'], cover: [1, 1, 1, 1, 1], base: 100, thickness: 300, overGround: 1, seed: 4242 } as never, null);
  const plainL = cleanLayer({ name: 'st', types: ['stratus'], cover: [1, 1, 1, 1, 1], base: 100, thickness: 300, seed: 4242 }, null);
  const Wo = new World([fogL], 1, { weatherAmp: 0 }, NOW, wind(0));
  const Wp = new World([plainL], 1, { weatherAmp: 0 }, NOW, wind(0));
  Wo.cam(0.5, 0.5);
  Wp.cam(0.5, 0.5);
  let sameBase = true;
  let rides = false;
  for (const x of [-6000, -2500, 0, 1200, 4000]) {
    const tx = Math.round(x / TEXEL);
    evalTexel(Wo.stack, types, Wo.plan, Wo.mf, Wo.T, 0, 0, tx, 0, Wo.out);
    const bo = Wo.out.base;
    evalTexel(Wp.stack, types, Wp.plan, Wp.mf, Wp.T, 0, 0, tx, 0, Wp.out);
    if (!Object.is(bo, Wp.out.base)) sameBase = false;
    if (Math.abs(groundAt(CLOUD_GROUND, (tx + 0.5) * TEXEL, 0.5 * TEXEL)) > 10) rides = true;
  }
  ok(!('overGround' in fogL) && Wo.stack[27] === 0 && Wp.stack[27] === 0 && sameBase && rides, "a layer handed `overGround` is cleaned without it (s6.w nought) and its base is any layer's over the ridge, `baseTerrain`'s share of the rise");
  clearGround(CLOUD_GROUND);
}

// ---------------------------------------------------------------------------------------------- 15. the fixer's (W2b's checkers)
{
  // Part C's checker, item 4: a storm type's weight widens the towers' spots (`towerStorm`), so a cumulonimbus deck stands as
  // towers among smaller heaps where part B's spots left it low lenses; a fair cumulus deck keeps `towerShare`'s few.
  const towersOf = (L: CloudLayer, T: Partial<CloudMapTune>): { cloud: number; towers: number } => {
    const W = new World([L], 3, { weatherAmp: 0, ...T });
    let cloud = 0;
    let towers = 0;
    for (let i = 0; i < 20000; i++) {
      const t = W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6);
      if (!(t.cover > 0.5)) continue;
      cloud++;
      if (t.tower > 0.5) towers++;
    }
    return { cloud, towers: towers / Math.max(1, cloud) };
  };
  const cb = cleanLayer({ name: 'cb', types: ['cumulonimbus'], cover: [0.5, 0.5, 0.5, 0.5, 0.5] }, null);
  const cuL = cu(0.5);
  const cbOn = towersOf(cb, {});
  const cbOff = towersOf(cb, { towerStorm: 0 });
  const cuOn = towersOf(cuL, {});
  ok(cbOn.towers > 0.3 && cbOff.towers < 0.1 && Math.abs(cuOn.towers - cbOff.towers) < 0.02, `a cumulonimbus deck stands as towers: ${(cbOn.towers * 100).toFixed(0)}% of its cloud under a tower over half its height at \`towerStorm\` ${CLOUD_MAP_TUNE.towerStorm} (${(cbOff.towers * 100).toFixed(0)}% at nought), a fair cumulus deck ${(cuOn.towers * 100).toFixed(0)}%`);

  // Part D's checker, item 4: what `holdEnds` does. A deck at 0.05 now (its cover line rising with the level), the field on: held
  // whole (`holdEnds` near nought) its mean is 0.05 but the places the field leaves at the schedule's level lose most of their
  // cloud to the shift; eased in over the start's tenth they keep it, and the mean drifts up with the field.
  const thin = cleanLayer({ name: 'thin', types: ['cumulus'], cover: [0, 0.05, 0.3, 0.6, 0.8] }, null);
  const endsOf = (ends: number): { mean: number; atLevel: number } => {
    const W = new World([thin], 1, { holdEnds: ends });
    let s = 0;
    let n = 0;
    let sl = 0;
    let nl = 0;
    for (let i = 0; i < 30000; i++) {
      const t = W.near(R2x(i) * 4e6 - 2e6, R2z(i) * 4e6 - 2e6);
      s += t.cover;
      n++;
      if (Math.abs(t.level - 1) < 0.05) {
        sl += t.cover;
        nl++;
      }
    }
    return { mean: s / n, atLevel: sl / Math.max(1, nl) };
  };
  const e10 = endsOf(CLOUD_MAP_TUNE.holdEnds);
  const e0 = endsOf(0.001);
  ok(Math.abs(e0.mean - 0.05) < 0.006 && e0.atLevel < 0.5 * e10.atLevel && e10.mean > 0.055, `\`holdEnds\` ${CLOUD_MAP_TUNE.holdEnds}: a deck at 0.05 keeps ${e10.atLevel.toFixed(3)} where the field leaves the level and lays ${e10.mean.toFixed(3)} on average; held whole (0.001) it lays ${e0.mean.toFixed(3)} on average but keeps only ${e0.atLevel.toFixed(3)} where the field leaves the level`);
}

// ---------------------------------------------------------------------------------------------- 16. the ground on real worlds (the fixer's)
// Part D's checker, items 1 and 3, on a converted world's own ground where this machine has one (skipped, and said, where not):
// the heaps the ground lays are heaps, not specks; and its say moves a deck's cloud about rather than adding to it.
{
  const H = await import('./terrainHarness.ts');
  const { groundMedianOf } = await import('../../../src/sky/clouds/cloudRun.ts');
  const lw = (H.loadWorld as (n: string) => { sampler: { heightAt(x: number, z: number): number; generate(sx: number, sz: number, n: number, st: number): unknown }; template: { mapWidthInMeters: number } } | null)('dathomir');
  if (!lw) console.log('skip the ground on real worlds: no converted Dathomir on this machine');
  else {
    const lay = JSON.parse(readFileSync(`${H.PACKS}/dathomir/layout.json`, 'utf8')) as { center: { x: number; z: number } };
    const s = lw.sampler;
    const hRef = groundMedianOf((x, z) => s.heightAt(lay.center.x - x, lay.center.z + z));
    await makeGround(CLOUD_GROUND, { swg: { mapWidth: lw.template.mapWidthInMeters, centerX: lay.center.x, centerZ: lay.center.z, grid: async (sx, sz, gn, st) => s.generate(sx, sz, gn, st) as { heights: ArrayLike<number> } }, heightAt: () => Number.NaN, hRef }, () => true, CLOUD_MAP_TUNE.groundSmooth);
    const L = cu([0.15, 0.35, 0.55, 0.7, 0.85]);
    const OFF = { weatherAmp: 0, orogHigh: 0, orogWind: 0, orogLee: 0, orogTower: 0, baseTerrain: 0 };
    const PX = 125;
    const WN = 193;
    const pieces = (mask: Uint8Array): number => {
      const seen = new Uint8Array(WN * WN);
      const q = new Int32Array(WN * WN);
      let count = 0;
      for (let p = 0; p < WN * WN; p++) {
        if (!mask[p] || seen[p]) continue;
        count++;
        let h = 0;
        let t = 0;
        q[t++] = p;
        seen[p] = 1;
        while (h < t) {
          const c = q[h++];
          const i = c % WN;
          const j = (c - i) / WN;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const a = i + di;
            const b = j + dj;
            if (a < 0 || b < 0 || a >= WN || b >= WN) continue;
            const e = b * WN + a;
            if (mask[e] && !seen[e]) {
              seen[e] = 1;
              q[t++] = e;
            }
          }
        }
      }
      return count;
    };
    const mf = (T: Partial<CloudMapTune>, seed: number, tau: number): { pieces: number; cover: number } => {
      const W = new World([{ ...L, seed }], 1, T, tau, [[0, 0, 10, 0]]);
      W.mf.groundY = hRef;
      W.cam(0.5, 0.5);
      const mask = new Uint8Array(WN * WN);
      let cov = 0;
      for (let j = 0; j < WN; j++) {
        for (let i = 0; i < WN; i++) {
          const c = W.at(-12000 + i * PX, -12000 + j * PX).cover;
          cov += c;
          mask[j * WN + i] = c >= 0.5 ? 1 : 0;
        }
      }
      return { pieces: pieces(mask), cover: cov / (WN * WN) };
    };
    let pOff = 0;
    let pOn = 0;
    let cOff = 0;
    let cOn = 0;
    let cRoom0 = 0;
    let k = 0;
    for (const seed of [1234567, 7654321]) {
      for (const tau of [1.2e6 + 437, 1.2e6 + 6437]) {
        const a = mf(OFF, seed, tau);
        const b = mf({ weatherAmp: 0 }, seed, tau);
        const c = mf({ weatherAmp: 0, orogRoom: 0 }, seed, tau);
        pOff += a.pieces;
        pOn += b.pieces;
        cOff += a.cover;
        cOn += b.cover;
        cRoom0 += c.cover;
        k++;
      }
    }
    const km2 = ((WN * PX) / 1000) ** 2 * k;
    const per = (p: number): string => ((p / km2) * 100).toFixed(1);
    ok(pOn <= 1.5 * pOff + 2 * k, `on Dathomir's own ground the heaps the ground lays are heaps, not specks: ${per(pOff)} pieces a 100 km² with its dials at nought, ${per(pOn)} at their starts (part D's bare grid: 35)`);
    ok(Math.abs(cOn - cOff) / k < 0.04 && (cRoom0 - cOff) / k > (cOn - cOff) / k + 0.02, `the ground moves Dathomir's 0.35 deck's cloud about more than it adds to it: ${(cOff / k).toFixed(3)} → ${(cOn / k).toFixed(3)} over the inner 24 km at \`orogRoom\` 1, → ${(cRoom0 / k).toFixed(3)} at 0 (its rise by the deck's own cover)`);
    clearGround(CLOUD_GROUND);
  }
}

// ---------------------------------------------------------------------------------------------- 17. the W2b fix 2's (its checkers')
// Defect 2: a showery deck keeps its gaps on a wet day (`gapShowers`), a rain deck closes as before. Defect 3: the climates'
// lines lay what fec3aca's map laid (its numbers recorded from its own twin, `A:\swg3js\port\scratch\w2b-fix2\calib.json`).
{
  // The spread of 25 km squares' covers over 500 km, and the share of them nearly clear, for a deck at level 3 (wetness 0.84).
  const squares = (W: World): { sd: number; clear: number; mean: number } => {
    const vals: number[] = [];
    for (let bz = -250000; bz < 250000; bz += 25000) {
      for (let bx = -250000; bx < 250000; bx += 25000) {
        let s = 0;
        for (let k = 0; k < 64; k++) s += W.near(bx + ((k % 8) + 0.5) * 3125, bz + (Math.floor(k / 8) + 0.5) * 3125).cover;
        vals.push(s / 64);
      }
    }
    const mean = vals.reduce((p, q) => p + q, 0) / vals.length;
    return { mean, sd: Math.sqrt(vals.reduce((p, q) => p + (q - mean) * (q - mean), 0) / vals.length), clear: vals.filter((v) => v < 0.05).length / vals.length };
  };
  const showery = cleanLayer({ name: 'sh', types: ['cumulus', 'towering', 'cumulonimbus'], shares: [0.5, 0.3, 0.2], cover: [0.3, 0.3, 0.3, 0.3, 0.3] }, null);
  const a = squares(new World([showery], 3, { weatherAmp: 0 }));
  const b = squares(new World([showery], 3, { weatherAmp: 0, gapShowers: 1 }));
  ok(a.sd > 1.6 * b.sd && a.clear > b.clear + 0.05, `a showery deck of heaps at level 3 keeps its clear regions and fields (the 25 km squares' covers spread ${a.sd.toFixed(3)}, ${(100 * a.clear).toFixed(0)}% nearly clear), where faded as a rain deck (\`gapShowers\` 1, part B's) it spread ${b.sd.toFixed(3)} with ${(100 * b.clear).toFixed(0)}% clear`);
  const ns = cleanLayer({ name: 'ns', types: ['nimbostratus'], shares: [1], cover: [0.7, 0.7, 0.7, 0.7, 0.7] }, null);
  const N0 = new World([ns], 3, { gapShowers: 0 });
  const N1 = new World([ns], 3, { gapShowers: 1 });
  let same = true;
  for (let i = 0; i < 4000; i++) {
    const x = R2x(i) * 4e5 - 2e5;
    const z = R2z(i) * 4e5 - 2e5;
    if (!Object.is(N0.near(x, z).cover, N1.near(x, z).cover)) same = false;
  }
  ok(same, 'a sheet deck (nimbostratus) closes as before whatever `gapShowers` (the fade by its whole share), to the bit');
  ok(CLOUD_MAP_TUNE.gapShowers === 0 && CLOUD_MAP_TUNE_RANGE.gapShowers[0] === 0 && CLOUD_MAP_TUNE_RANGE.gapShowers[1] === 1, '`gapShowers` starts at nought, 0 to 1');
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const ss = \(p: Any\): Any => float\(1\)\.sub\(p\.x\.mul\(2\)\.sub\(1\)\.clamp\(0, 1\)\);\s*const sheetDeck = cut0\.mul\(ss\(pT0\)\)\.add\(p1\.mul\(ss\(pT1\)\)\)\.add\(p2\.mul\(ss\(pT2\)\)\)\.toVar\(\);/.test(gpu) && /const fade = float\(1\)\.sub\(t5v\.x\.mul\(wetNow\)\.mul\(t14v\.w\.add\(float\(1\)\.sub\(t14v\.w\)\.mul\(sheetDeck\)\)\)\)\.toVar\(\);/.test(gpu), "the card's fade is the twin's: by the deck's sheet share at the place's level, `gapShowers` (t14.w) of it for a deck of heaps");
  ok(/out\[59\] = T\.gapShowers;/.test(src('src/sky/clouds/cloudMap.ts')), 'the dial reaches the card in t14.w');
  // Defect 3: the low decks of Naboo, Endor, Kashyyyk and Yavin 4 at levels 0 to 2 lay what fec3aca's map laid for their lines of
  // then (its twin's mean over 4,000 km, three seeds, the swing at nought), within 0.025. A deck's region (72 km) moves one
  // camera's 30 km window by about a quarter of its cover, so the mean is taken over 1,000 cameras (its own wander about 0.008).
  const FEC3ACA: Record<string, number[]> = { naboo: [0.1668, 0.2831, 0.418], endor: [0.1716, 0.3086, 0.4395], kashyyyk: [0.1668, 0.2831, 0.4088], yavin4: [0.1632, 0.2743, 0.3133] };
  const laidOf = (L: CloudLayer, lv: number): number => {
    let s = 0;
    let n = 0;
    const W = new World([{ ...L, seed: 1234567, diurnal: 0 }], lv);
    for (let c = 0; c < 1000; c++) {
      const cx = Math.round((R2x(c * 7 + 3) - 0.5) * 4e3) * 1000;
      const cz = Math.round((R2z(c * 7 + 3) - 0.5) * 4e3) * 1000;
      W.cam(cx, cz);
      for (let k = 0; k < 100; k++) {
        s += W.at(cx + (R2x(k + c * 100) - 0.5) * 30000, cz + (R2z(k + c * 100) - 0.5) * 30000).cover;
        n++;
      }
    }
    return s / n;
  };
  const rows: string[] = [];
  let worst = 0;
  for (const [w, want] of Object.entries(FEC3ACA)) {
    const L = cloudStartFor(w, w, null).layers[0];
    const got = [0, 1, 2].map((lv) => laidOf(L, lv));
    worst = Math.max(worst, ...got.map((g, i) => Math.abs(g - want[i])));
    rows.push(`${w} ${got.map((g) => g.toFixed(3)).join('/')} (fec3aca ${want.join('/')})`);
  }
  ok(worst < 0.025, `the climates' low decks at levels 0 to 2 lay what fec3aca's map laid (worst ${worst.toFixed(3)}): ${rows.join('; ')}`);
}

// ---------------------------------------------------------------------------------------------- 9. the card's text, and the starts
{
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const c1 = regionSplitN\(U1, c0, t4v\.x, t4v\.y\.mul\(fade\)\)\.toVar\(\);/.test(gpu) && /const c2 = spreadN\(U2, c1, t4v\.z\.mul\(fade\)\)\.toVar\(\);/.test(gpu) && /const c3 = spreadN\(U3, c2, t4v\.w\)\.toVar\(\);/.test(gpu), "the card's cascade is the twin's: the region, the field and the living group");
  ok(/If\(d\.lessThan\(0\), \(\) => \{\s*d\.assign\(d\.mul\(float\(1\)\.sub\(wetNow\)\)\);/.test(gpu) && /saltN\(wSeed, LAYOUT_SALT0 \+ 11\)/.test(gpu), "the card's weather field is one-sided on a wet day and salted from the world's seed");
  ok(/const lutN = \(which: number, x: Any\): Any => \{/.test(gpu) && /tables\.element\(int\(i\)\.add\(at\)\)/.test(gpu) && /this\.tablesAt !== MAP_LUT_STATE\.version/.test(gpu), "the card reads the rank tables by one index and one lerp, copied whenever a table is written");
  // (The second slice, the rain's, is the twin's alone since the shape rebuild's step 2: no graph read the card's pictures of it.)
  ok(!/\bnear2\b|\bfar2\b|\btarget2\b|\bst2\b/.test(gpu.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')) && /const st3 = storageTexture\(target, ivec2\(i, j\), v3\)\.depth\(l\.add\(CUT_PAGE0\)\);/.test(gpu), "the card writes the first and the third slices, each on a page of its own of the ring's one picture, and keeps no second");
  ok(/const cone = hgt\.sub\(fall\.mul\(ddx\.mul\(ddx\)\.add\(ddz\.mul\(ddz\)\)\)\)\.toVar\(\);\s*best2\.assign\(max\(best2, min\(best, cone\)\)\);\s*best\.assign\(max\(best, cone\)\);/.test(gpu), "the card's peak field is the twin's highest cone held at the floor, and the next highest beside it (part D's crease)");
  // The shape proof's preparation: and the third slice beside them (`cloudProfile.test.ts` holds its rule).
  ok(/\[v, , v3\] = texelN\(l, 0, tx, tz\)/.test(gpu) && /const \[a, , a3\] = texelN\(l, 1, tx\.add\(sd\), tz\.sub\(sd\)\);\s*v\.addAssign\(a\.mul\(0\.5\)\);\s*v3\.addAssign\(a3\.mul\(0\.5\)\);/.test(gpu) && /select\(smp\.equal\(0\), float\(-0\.25\), float\(0\.25\)\)/.test(gpu), "the far ring takes every slice it stores at its two samples on the twin's diagonal, in a loop of two");
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(/sf\.reachUp = reach;\s*sf\.reachDown = reach \* \(1 - sf\.wet\);/.test(run) && /planRings\(this\.stackF, this\.count, I, fd, T, this\.planF, this\.ringIdx, mf\);/.test(run), 'the run hands the field\'s reach to the packing and the aloft drift to the plan');
  ok(/if \(ensureHeapLut\(CLOUD_MAP_TUNE\)\)/.test(run), 'a heap dial moved builds the heap table again off the frame');
  ok(MIX_SCALE_START === 30000 && newCloudLayer('cumulus').mixScale === 30000 && cloudStartFor('naboo', 'naboo', null).layers.every((l) => l.mixScale === 30000), 'the types\' mix scale starts at 30 km, a new layer\'s and every world\'s deck');
  ok(CLOUD_MAP_TUNE.weatherScale === 80000 && CLOUD_MAP_TUNE.regionCells === 45 && CLOUD_MAP_TUNE.heapCells === 1.2 && CLOUD_MAP_TUNE.groupK === 1, "the layout's dials stand at the verdict's starts (the weather's lattice in metres)");
  const gone = ['cellJitter', 'cellPresence', 'cellRadiusMin', 'cellRadiusMax', 'cellSizeJitter', 'cellTopMin', 'cellDome', 'cellGrow', 'cellDecay', 'clusters'];
  ok(gone.every((k) => !(k in CLOUD_MAP_TUNE)), 'wave 1\'s cell dials and the clusters are gone');
}

console.log(`\ncloudLayout: ${checks} checks passed`);
