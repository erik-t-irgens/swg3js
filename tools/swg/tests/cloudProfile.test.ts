// The shape proof's preparation (`A:\swg3js\port\SHAPE-PROOF-W.md`): the profile density model (`cloudProfile.ts`, since the
// shape rebuild's step 2 the march's one model, drawn in Guerrilla's order) and the map's third slice (`cloudMap.ts`'
// `profileTexelInto`, `cloudMapGpu.ts`' third picture). Every check runs the game's own code:
//   1. each type's profile has the shared flat base and its own top (domes narrow upward over a graded cover, slabs do not);
//   2. thin parts come out thin and opacity grows with depth: Beer's law through the graded density of a heap, a thin type;
//   3. the erosion can take an edge whole and never a whole heart;
//   4. a sharpening power of one gives the eroded ramp back to the bit (today's softness), under one firms the skin;
//   5. the light by depth: the ambient falls into the profile, the glow grows with it and relaxes toward the sun;
//   6. the per-cloud scale varies naturally (small heaps thinner, tall ones denser, neighbours apart), is seeded, and never
//      jumps; the grade never passes the cover and a whole deck is whole;
//   7. the map's twin: the texel's tracking is the helper's to the bit, the third slice is the profile's functions over
//      numbers, and the card's text calls the same functions over nodes, line for line with the twin;
//   8. today's outputs are unchanged: the map's first two slices against the map of the commit before (aa35775, read out of
//      git), to the bit.
//
// Run: node tools/swg/tests/cloudProfile.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, CLOUD_TYPE_TUNE, cleanLayer, packTypes, type CloudTypeId } from '../../../src/sky/clouds/cloudLayers.ts';
import {
  CLOUD_MAP_TUNE,
  CLOUD_MAP_TUNE_RANGE,
  CloudMapFrame,
  LAT,
  LAYOUT_N,
  LAYOUT_SALT0,
  LUT_HEAP,
  MAP_LUTS,
  MAP_TUNE_FLOATS,
  RANK_END,
  lutRead,
  RING_FLOATS,
  RING_LAT0,
  RING_STEP0,
  TexelOut,
  evalRing,
  evalTexel,
  packMapTune,
  peakFloor,
  peaksApexInto,
  peaksPairInto,
  profileTexelInto,
  texelLeastInto,
  saltOf,
} from '../../../src/sky/clouds/cloudMap.ts';
import {
  PROFILE_CALLS,
  PROFILE_CURVE_RANGE,
  PROFILE_LOOK,
  PROFILE_LOOK_RANGE,
  PROFILE_SCALE_ENC,
  PROFILE_TYPE_FLOATS,
  PROFILE_TYPE_TUNE,
  ambientDepthOf,
  blendProfileType,
  bottomOf,
  depthGlowOf,
  newProfileAt,
  newProfileType,
  packProfileTypes,
  profileAt,
  profileLookNumbers,
  sharpenOf,
  topOf,
  tuneProfile,
  valueErodeOf,
  verticalOf,
  type ProfileIn,
  type ProfileType,
} from '../../../src/sky/clouds/cloudProfile.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';
import { CLOUD_GROUND, clearGround, setGround } from '../../../src/sky/clouds/cloudGround.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { extractOldSrc } from './airTrees.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
/** The commit the shape proof's preparation was cut from: "today", for the proof that today's map is unchanged. */
const TODAY = 'aa35775';

const look = profileLookNumbers();
const curves = new Float32Array(PROFILE_TYPE_FLOATS);
packProfileTypes(curves);
const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
packTypes(typesF);
/** A layer of one type's blended record, as the march would blend it (one weight whole). */
const typeOf = (id: CloudTypeId): ProfileType<number> => {
  const i = CLOUD_TYPES.indexOf(id);
  return blendProfileType(curves, typesF, i, i, i, 1, 0, 0, newProfileType());
};
/** A point's inputs: the noise at its mean unless handed (each channel high where it takes cloud away), the base shape whole. */
const pin = (o: Partial<ProfileIn<number>>): ProfileIn<number> => ({ h: 0.5, top: 1, grade: 1, base: 1, cloudScale: 1, layerDensity: 1, wispy: 0.5, wispyFine: 0.5, billowy: 0.5, billowyFine: 0.5, ...o });

// ---------------------------------------------------------------------------------------------- 1. the types' profiles
{
  ok(CLOUD_TYPES.every((id) => id in PROFILE_TYPE_TUNE && (Object.keys(PROFILE_CURVE_RANGE) as (keyof typeof PROFILE_CURVE_RANGE)[]).every((k) => PROFILE_TYPE_TUNE[id][k] >= PROFILE_CURVE_RANGE[k][0] && PROFILE_TYPE_TUNE[id][k] <= PROFILE_CURVE_RANGE[k][1])), 'every one of the eleven types has a bottom curve and a top curve, each in its range');
  const rows = new Set(CLOUD_TYPES.map((id) => JSON.stringify(PROFILE_TYPE_TUNE[id])));
  ok(rows.size === CLOUD_TYPES.length, 'and each type its own (no two rows alike)');
  ok(CLOUD_TYPES.every((id) => {
    const t = typeOf(id);
    const p = PROFILE_TYPE_TUNE[id];
    const r = CLOUD_TYPE_TUNE[id];
    return Math.abs(t.baseFloor - p.baseFloor) < 1e-6 && Math.abs(t.topMid - p.topMid) < 1e-6 && Math.abs(t.wispyAt - p.wispyAt) < 1e-6 && Math.abs(t.billow - r.billow) < 1e-6 && Math.abs(t.density - r.density) < 1e-6 && t.reach === 1;
  }), "a layer of one type blends to that type's own curves and its row of the types' table (the march's blend, packed)");
  // The vertical profile at the column's ends: nought under the base and at the top for every type.
  ok(CLOUD_TYPES.every((id) => verticalOf(SHAPE_NUM, look, typeOf(id), 0) === 0 && verticalOf(SHAPE_NUM, look, typeOf(id), 1) === 0), 'every profile is nought at its base and at its column\'s top');
  // The shared step: the bottom curve over its floor is the same smoothstep of the height for every type, whole by `baseStep`.
  const stepAt = (id: CloudTypeId, hc: number): number => {
    const ty = typeOf(id);
    return bottomOf(SHAPE_NUM, look, ty, hc) / SHAPE_NUM.mix(ty.baseFloor, 1, SHAPE_NUM.smoothstep(0, Math.max(ty.baseRamp, 1e-3), hc));
  };
  ok([0.25, 0.5, 0.75, 1].every((f) => CLOUD_TYPES.every((id) => Math.abs(stepAt(id, f * look.baseStep) - stepAt('cumulus', f * look.baseStep)) < 1e-12)), `the base step is one for every type (whole by ${look.baseStep} of the column)`);
  /** Over a graded cover `g`, the lowest and the highest share of the column where the profile times it passes `thr`. */
  const span = (id: CloudTypeId, g: number, thr: number): [number, number] => {
    let lo = -1;
    let hi = -1;
    for (let i = 0; i <= 10000; i++) {
      const hc = i / 10000;
      if (verticalOf(SHAPE_NUM, look, typeOf(id), hc) * g >= thr) {
        if (lo < 0) lo = hc;
        hi = hc;
      }
    }
    return [lo, hi];
  };
  // Flat bases: the base stands at the same height whatever the grade, within the step, for every heap and deck type.
  const based: CloudTypeId[] = ['cumulus', 'towering', 'cumulonimbus', 'stratocumulus', 'altocumulus', 'cirrocumulus', 'stratus', 'nimbostratus', 'altostratus'];
  const baseSpread = based.map((id) => {
    const b = [0.5, 0.75, 1].map((g) => span(id, g, 0.12)[0]);
    return Math.max(...b) - Math.min(...b);
  });
  ok(baseSpread.every((d) => d >= 0 && d <= look.baseStep), `flat bases: over grades a half to whole the base of every heap and deck stands within the step (most ${Math.max(...baseSpread).toFixed(4)} of the column)`);
  // Each its own top: a dome narrows upward (a thinner grade ends lower), a slab and an anvil end at one height.
  const fall = (id: CloudTypeId): number => span(id, 1, 0.15)[1] - span(id, 0.4, 0.15)[1];
  const domes: CloudTypeId[] = ['cumulus', 'altocumulus'];
  const slabs: CloudTypeId[] = ['stratus', 'nimbostratus', 'altostratus', 'cumulonimbus'];
  ok(domes.every((id) => fall(id) > 0.1) && slabs.every((id) => fall(id) < 0.06), `domes narrow upward over a graded cover (${domes.map((id) => `${id} ${fall(id).toFixed(2)}`).join(', ')}), slabs and an anvil keep a flat top (${slabs.map((id) => `${id} ${fall(id).toFixed(3)}`).join(', ')})`);
  ok(CLOUD_TYPES.every((id) => topOf(SHAPE_NUM, typeOf(id), PROFILE_TYPE_TUNE[id].topFrom * 0.999) > 0.999 || PROFILE_TYPE_TUNE[id].topFrom > 1 - PROFILE_TYPE_TUNE[id].topCut), 'each top curve is whole up to its own `topFrom`');
  // A heap's column is the map's top times the types' reach: a heap of top 0.4 ends at four tenths of the layer.
  const cu = typeOf('cumulus');
  const at = (h: number, top: number): number => profileAt(SHAPE_NUM, pin({ h, top, wispy: 0, wispyFine: 0, billowy: 0, billowyFine: 0 }), cu, look, newProfileAt()).sigma;
  ok(at(0.2, 0.4) > 0 && at(0.41, 0.4) === 0 && at(-0.01, 0.4) === 0, 'a heap of top 0.4 is cloud inside its own column and nothing over its top or under its base');
}

// ---------------------------------------------------------------------------------------------- 2. Beer's law through the graded density
{
  const cu = typeOf('cumulus');
  const R = 800;
  /** The extinction at a place `r` metres from a heap's middle (its grade a cone from the rim to the heart), mid-column. */
  const sigAt = (r: number, scale = 1, l = look): number => profileAt(SHAPE_NUM, pin({ h: 0.2, top: 0.4, grade: Math.max(0, 1 - r / R), cloudScale: scale }), cu, l, newProfileAt()).sigma;
  /** What gets through a chord `b` metres off the middle, stepped by a metre. */
  const through = (b: number, scale = 1): number => {
    const half = Math.sqrt(Math.max(0, R * R - b * b));
    let tau = 0;
    for (let s = -half; s < half; s += 1) tau += sigAt(Math.sqrt(b * b + (s + 0.5) * (s + 0.5)), scale);
    return Math.exp(-tau);
  };
  // The cover is cut after the base shape (Guerrilla's order, the one model since the shape rebuild's step 2), so a heap's edge is
  // firm: the chords that are partly see-through lie within a few tens of metres, sampled here every two metres.
  const offs = [0.97, 0.9, 0.8, 0.7, 0.6, ...Array.from({ length: 21 }, (_, i) => 0.57 - i * 0.0025), 0.5, 0.4, 0.3, 0.2, 0.1, 0];
  const T = offs.map((f) => through(f * R));
  ok(T[0] > 0.5, `a chord grazing a heap's edge is see-through (${T[0].toFixed(3)} gets through)`);
  ok(T[T.length - 1] < 0.01, `a chord through its heart is opaque (${T[T.length - 1].toExponential(2)} gets through)`);
  ok(T.every((v, i) => i === 0 || v <= T[i - 1] + 1e-12), `and what gets through falls the deeper the chord (${T.map((v) => v.toFixed(3)).join(', ')})`);
  const graded = offs.filter((f, i) => T[i] > 0.05 && T[i] < 0.95);
  ok(graded.length >= 2, `with chords between that are partly see-through: the edge is graded over ${((Math.max(...graded) - Math.min(...graded)) * R).toFixed(0)} m of the chord's offset, not a wall`);
  // Along the middle ray from the rim inward: the extinction never falls, and opacity is reached well inside the heap's radius.
  let first = -1;
  let tau = 0;
  let reached = -1;
  let mono = true;
  let last = 0;
  for (let r = R; r >= 0; r -= 1) {
    const s = sigAt(r);
    if (s + 1e-15 < last) mono = false;
    last = s;
    if (s > 0 && first < 0) first = r;
    tau += s;
    if (reached < 0 && tau > 4.6) reached = r;
  }
  ok(mono, 'the extinction grows with depth from the rim to the heart (the graded body: thin parts thin)');
  ok(first > 0 && reached > 0 && first - reached < R / 2, `opaque (1% left) ${first - reached} m inside the visible edge of an 800 m heap, well inside its radius`);
  // A young, small heap (its own scale the map's least: `smallScale` times `tallLeast`) lets more through the same chord.
  const small = CLOUD_MAP_TUNE.smallScale * CLOUD_MAP_TUNE.tallLeast;
  ok(through(0.5 * R, small) > through(0.5 * R) * 1.5, `a small young heap (scale ${small.toFixed(2)}) is more see-through than a full one along the same chord (${through(0.5 * R, small).toFixed(3)} against ${through(0.5 * R).toFixed(3)})`);
  // A thin type: a cirrus deck's whole thickness (1.5 km) at its heart.
  const ci = typeOf('cirrus');
  let tc = 0;
  for (let y = 0; y < 1500; y += 1) tc += profileAt(SHAPE_NUM, pin({ h: (y + 0.5) / 1500, top: 1, grade: 1 }), ci, look, newProfileAt()).sigma;
  ok(Math.exp(-tc) > 0.3, `a cirrus deck seen straight through its heart is see-through (${Math.exp(-tc).toFixed(3)} gets through, optical depth ${tc.toFixed(2)})`);
  // Opacity is extinction times path: twice the path through the same graded cloud lets through the square.
  const slab = (len: number): number => {
    let tau2 = 0;
    for (let s = 0; s < len; s += 1) tau2 += sigAt(0.4 * R);
    return Math.exp(-tau2);
  };
  ok(Math.abs(slab(200) - slab(100) ** 2) < 1e-12 && slab(100) < slab(50), `opacity is extinction times path: 100 m of the same cloud lets ${slab(100).toFixed(3)} through, 200 m its square`);
}

// ---------------------------------------------------------------------------------------------- 3. erosion takes an edge whole, never a heart
{
  const cu = typeOf('cumulus');
  ok([0.05, 0.2, 0.3, 0.45].every((d) => valueErodeOf(SHAPE_NUM, d, 0.5) === 0), 'where the noise\'s bite stands over the profile, the profile is eaten whole (exactly nought)');
  ok([0, 0.2, 0.5, 0.9, 0.99].every((b) => valueErodeOf(SHAPE_NUM, 1, b) === 1), 'and where the profile is whole nothing is taken, whatever the noise');
  const sAt = (grade: number, n: number): number => profileAt(SHAPE_NUM, pin({ h: 0.2, top: 0.4, grade, wispy: n, wispyFine: n, billowy: n, billowyFine: n }), cu, look, newProfileAt()).sigma;
  ok(sAt(0.35, 1) === 0 && sAt(0.35, 0) > 0, 'an edge (grade 0.35) is gone whole under the noise at its most and stands under its least');
  ok(sAt(1, 1) > 0, 'a heart stands under the noise at its most');
  // How far in the noise can eat: along a heap's middle ray, the visible edge moves inward by over a hundred metres.
  const edgeAt = (n: number): number => {
    for (let r = 800; r >= 0; r -= 1) if (sAt(Math.max(0, 1 - r / 800), n) > 0) return r;
    return -1;
  };
  ok(edgeAt(0) - edgeAt(1) > 100, `the noise eats an 800 m heap's edge ${edgeAt(0) - edgeAt(1)} m in where it bites hardest (today's erosion stops at a third of its band)`);
  // Wispy below each type's own band, billowy above it.
  const biteAt = (h: number, wisp: number, billow: number): number => profileAt(SHAPE_NUM, pin({ h, top: 0.4, grade: 1, wispy: wisp, wispyFine: wisp, billowy: billow, billowyFine: billow }), cu, look, newProfileAt()).bite;
  ok(Math.abs(biteAt(0.01, 1, 0) - cu.erosion) < 1e-9 && biteAt(0.3, 1, 0) < 1e-9 && Math.abs(biteAt(0.3, 0, 1) - cu.erosion) < 1e-9, 'a cumulus erodes by its wispy channels at its base and by its billowy ones above its band');
  const ci = typeOf('cirrus');
  ok(Math.abs(profileAt(SHAPE_NUM, pin({ h: 0.9, grade: 1, wispy: 1, wispyFine: 1, billowy: 0, billowyFine: 0 }), ci, look, newProfileAt()).bite - ci.erosion) < 1e-9, 'a cirrus (never billowy) wisps through its whole depth');
  // Finer toward the heart: the wisps hand over to their finer channel as the profile rises.
  // (wispy 1, its finer channel 0, at the base where a cumulus wisps: the bite's shortfall is the finer channel's share)
  const fineShare = (grade: number): number => 1 - profileAt(SHAPE_NUM, pin({ h: 0.01, top: 0.4, grade, wispy: 1, wispyFine: 0 }), cu, look, newProfileAt()).bite / cu.erosion;
  ok(fineShare(0.9) > fineShare(0.3), 'and the detail turns finer toward the heart (the finer channel\'s share grows with the profile)');
}

// ---------------------------------------------------------------------------------------------- 4. the sharpening power
{
  const xs = Array.from({ length: 201 }, (_, i) => i / 200);
  ok(xs.every((x) => Object.is(sharpenOf(SHAPE_NUM, x, 1), x)), 'a power of one gives every eroded density back to the bit, nought included');
  const cu = typeOf('cumulus');
  const one = { ...look, sharpen: 1 };
  let same = true;
  for (let i = 0; i < 400; i++) {
    const a = profileAt(SHAPE_NUM, pin({ h: (i % 20) / 50, top: 0.4, grade: (i % 37) / 36, wispy: (i % 7) / 6, billowy: (i % 11) / 10, wispyFine: 0.3, billowyFine: 0.6 }), cu, one, newProfileAt());
    if (!Object.is(a.density, a.eroded)) same = false;
  }
  ok(same, "so the profile at a power of one draws the eroded ramp itself: today's linear softness, his \"keep the soft edges\" a setting");
  ok(xs.every((x) => sharpenOf(SHAPE_NUM, x, 0.5) >= x && sharpenOf(SHAPE_NUM, x, 0.5) <= 1) && sharpenOf(SHAPE_NUM, 0, 0.5) === 0, 'under one the eroded density is lifted toward one, and nought stays nought');
  // The skin: along a heap's middle ray, the depth from the visible edge to half the heart's density is shorter sharpened.
  const skin = (l: typeof look): number => {
    const d = (r: number): number => profileAt(SHAPE_NUM, pin({ h: 0.2, top: 0.4, grade: Math.max(0, 1 - r / 800) }), cu, l, newProfileAt()).density;
    const heart = d(0);
    let a = -1;
    let b = -1;
    for (let r = 800; r >= 0; r -= 1) {
      if (a < 0 && d(r) > 0) a = r;
      if (b < 0 && d(r) >= 0.5 * heart) b = r;
    }
    return a - b;
  };
  ok(skin(look) < skin(one), `the skin firms: half the heart's density ${skin(look)} m inside the visible edge at the start (${look.sharpen}), ${skin(one)} m at one`);
  ok(PROFILE_LOOK.sharpen >= 0.3 && PROFILE_LOOK.sharpen <= 0.6, "the power starts inside the 2023 talk's 0.3 to 0.6");
}

// ---------------------------------------------------------------------------------------------- 5. the light by depth
{
  const dims = Array.from({ length: 101 }, (_, i) => i / 100);
  const amb = dims.map((d) => ambientDepthOf(SHAPE_NUM, look, d));
  ok(amb[0] === 1 && amb.every((v, i) => i === 0 || v <= amb[i - 1] + 1e-15) && Math.abs(amb[100] - look.ambientLeast) < 1e-3, `the ambient falls with depth into the profile, from whole at the rim to ${look.ambientLeast} at a heart`);
  ok(dims.every((d) => ambientDepthOf(SHAPE_NUM, { ...look, ambientDepth: 0 }, d) === 1), 'and at a depth share of nought it is the ambient as today takes it');
  const g = (d: number, tau: number, c: number, h = 1): number => depthGlowOf(SHAPE_NUM, look, d, h, tau, c);
  ok(g(0, 3, 1) === 0 && g(0, 3, -1) === 0, 'the glow is nought at the rim (the dark edges stay dark)');
  ok(dims.every((d, i) => i === 0 || g(d, 0, 0) >= g(dims[i - 1], 0, 0)), 'it grows with depth into the profile');
  ok(g(0.8, 10, 1) > g(0.8, 10, -1) && g(0.8, 10, 1) > g(0.3, 10, 1) * 2, 'toward the sun its extinction relaxes, the more the deeper (the cotton sheet with a light behind it)');
  ok(g(0.8, 20, 1) < g(0.8, 5, 1) && g(0.8, 5, 1, 0) < g(0.8, 5, 1, 1), 'it falls with the depth toward the light, and is less at a layer\'s base than its top');
}

// ---------------------------------------------------------------------------------------------- the map's twin, stood as the game stands it
const I = CLOUD_IN;
const run = CLOUD_RUN;
I.tau = 1_795_988_000.5;
I.dayTime = 0.55;
I.camX = 1200.5;
I.camZ = -3400.5;
I.wFollow = 1;
run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
const T = CLOUD_MAP_TUNE;
function stand(layers: Record<string, unknown>[], level: number): void {
  run.setLayers(layers.map((l) => cleanLayer(l as never, null)));
  run.setRegions([]);
  run.holdLevel(level);
  I.tau += 1000;
  run.frame();
}
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });
const t = new TexelOut();
/** The twin's texel at a place of layer `l`'s near ring, with its third slice. */
const at = (l: number, tx: number, tz: number, ring = 0): TexelOut => {
  evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, l, ring, tx, tz, t);
  // (Step 3's part 3: a storm layer's least allowance, which its third slice's cover takes, as `evalRing` writes it.)
  texelLeastInto(run.stackF, run.planF, l, ring, tx, tz, t);
  profileTexelInto(t, T);
  return t;
};
/** The heap's own size as the scale reads it (its apex's rank over the cut), for the survey. */
const sizeOf = (x: TexelOut): number => {
  const room = Math.max(1 - x.cut, 1e-4);
  return Math.min(1, Math.max(0, (RANK_END + (1 - 2 * RANK_END) * lutRead(MAP_LUTS, LUT_HEAP, x.apexA) - x.cut) / room));
};

// ---------------------------------------------------------------------------------------------- 6. the per-cloud scale, the grade
{
  stand([deck(['cumulus'], 0.35, { seed: 4242, base: 1000, thickness: 1500 })], 1);
  const sc: number[] = [];
  const sz: number[] = [];
  const tp: number[] = [];
  const heaps = new Map<number, number[]>();
  let over = 0;
  let zeroCover = 0;
  let zeroBad = 0;
  for (let j = -100; j < 100; j += 2) {
    for (let i = -100; i < 100; i += 2) {
      const x = at(0, i, j);
      if (x.grade > x.cover + 1e-12) over++;
      if (x.cover === 0) {
        zeroCover++;
        if (x.grade !== 0) zeroBad++;
      }
      if (x.cover > 0.9) {
        sc.push(x.scale);
        sz.push(sizeOf(x));
        tp.push(x.top);
        if (x.seam >= 1) {
          const k = x.hashA;
          const a = heaps.get(k) ?? [];
          a.push(x.scale);
          heaps.set(k, a);
        }
      }
    }
  }
  ok(over === 0 && zeroCover > 100 && zeroBad === 0, `the grade never passes the cover, and is nought wherever the cover is (${zeroCover} clear texels)`);
  const sorted = [...sc].sort((a, b) => a - b);
  const q = (f: number): number => sorted[Math.floor(f * (sorted.length - 1))];
  const lo = T.smallScale * T.tallLeast * (1 - T.cloudSpread);
  const hi = T.tallMost * (1 + T.cloudSpread) * (1 + T.rainDensity);
  ok(sc.length > 500 && q(0.1) < 0.85 * q(0.5) && q(0.9) > 1.15 * q(0.5) && sorted[0] >= lo - 1e-9 && sorted[sorted.length - 1] <= hi + 1e-9, `the per-cloud scale varies over a fair cumulus deck: a tenth under ${q(0.1).toFixed(2)}, the median ${q(0.5).toFixed(2)}, a tenth over ${q(0.9).toFixed(2)}, all within its dials' ${lo.toFixed(2)} to ${hi.toFixed(2)} (${sc.length} texels in heaps)`);
  const meanWhere = (pick: (i: number) => boolean): number => {
    let s = 0;
    let n = 0;
    for (let i = 0; i < sc.length; i++) if (pick(i)) {
      s += sc[i];
      n++;
    }
    return n ? s / n : Number.NaN;
  };
  const smallM = meanWhere((i) => sz[i] < 0.3);
  const bigM = meanWhere((i) => sz[i] > 0.7);
  ok(smallM < bigM, `small young heaps are thinner than large ones (mean scale ${smallM.toFixed(2)} against ${bigM.toFixed(2)})`);
  const tops = [...tp].sort((a, b) => a - b);
  const lowM = meanWhere((i) => tp[i] <= tops[Math.floor(tops.length / 3)]);
  const tallM = meanWhere((i) => tp[i] >= tops[Math.floor((2 * tops.length) / 3)]);
  ok(lowM < tallM, `taller columns are denser (mean scale ${lowM.toFixed(2)} in the lowest third of tops, ${tallM.toFixed(2)} in the tallest)`);
  const perHeap = [...heaps.values()].filter((a) => a.length >= 4).map((a) => a.reduce((x, y) => x + y, 0) / a.length);
  const pm = perHeap.reduce((x, y) => x + y, 0) / Math.max(perHeap.length, 1);
  const psd = Math.sqrt(perHeap.reduce((x, y) => x + (y - pm) * (y - pm), 0) / Math.max(perHeap.length, 1));
  ok(perHeap.length >= 20 && psd > 0.1, `neighbouring heaps differ: ${perHeap.length} heaps, their mean scales spread ${psd.toFixed(2)} about ${pm.toFixed(2)}`);
  // Seeded: the same seed at the same moment lays the same scales (no hidden state: a function of the world, the clock and the
  // seed, as the whole map is); another seed in the layer's slot (s4.w), others at the same places, the moment held.
  const again: number[] = [];
  for (let j = -100; j < 100; j += 2) for (let i = -100; i < 100; i += 2) {
    const x = at(0, i, j);
    if (x.cover > 0.9) again.push(x.scale);
  }
  ok(again.length === sc.length && again.every((v, i) => Object.is(v, sc[i])), 'seeded: the same layer at the same moment lays the same scales at the same places, to the bit');
  const ref: number[] = [];
  for (let j = -100; j < 100; j += 2) for (let i = -100; i < 100; i += 2) ref.push(at(0, i, j).scale);
  const seedAt = 19;
  const kept = run.stackF[seedAt];
  run.stackF[seedAt] = 777;
  let differ = 0;
  let k = 0;
  for (let j = -100; j < 100; j += 2) for (let i = -100; i < 100; i += 2) if (!Object.is(at(0, i, j).scale, ref[k++])) differ++;
  run.stackF[seedAt] = kept;
  ok(differ > ref.length / 4, `and another seed lays others (${differ} of ${ref.length} places differ)`);
  // Never a jump: along lines through the deck, every step over a hundredth halved to a millimetre closes (grade and scale).
  stand([deck(['cumulus'], 0.35, { seed: 4242, base: 1000, thickness: 1500 }), deck(['stratus', 'stratocumulus'], 0.7, { base: 500, seed: 99 })], 1.5);
  const TEX = CLOUD_MAP_RINGS.near.span / CLOUD_MAP_RINGS.near.size;
  let jumps = 0;
  let steps = 0;
  let worst = '';
  for (const l of [0, 1]) {
    for (const tz of [-37.3, 0.4, 21.7]) {
      const f = (tx: number): [number, number] => {
        const x = at(l, tx, tz);
        return [x.grade, x.scale];
      };
      let a = -60;
      let fa = f(a);
      for (let b = -60 + 0.05; b <= 60; b += 0.05) {
        const fb = f(b);
        steps++;
        for (const c of [0, 1]) {
          if (Math.abs(fb[c] - fa[c]) <= 0.01) continue;
          let lo2 = a;
          let hi2 = b;
          let flo = fa[c];
          let fhi = fb[c];
          while ((hi2 - lo2) * TEX > 1e-3) {
            const m = (lo2 + hi2) / 2;
            const fm = f(m)[c];
            if (Math.abs(fm - flo) > Math.abs(fhi - fm)) {
              hi2 = m;
              fhi = fm;
            } else {
              lo2 = m;
              flo = fm;
            }
          }
          if (Math.abs(fhi - flo) > 0.01) {
            jumps++;
            if (!worst) worst = `layer ${l} channel ${c} at ${lo2.toFixed(4)}, ${tz}: ${flo.toFixed(4)} to ${fhi.toFixed(4)}`;
          }
        }
        a = b;
        fa = fb;
      }
    }
  }
  ok(jumps === 0, `the grade and the scale never jump: ${steps} steps of 6 m over a heap deck and a sheet deck, each over a hundredth halved to a millimetre${worst ? `; first jump ${worst}` : ''}`);
  // A whole deck is whole.
  stand([deck(['nimbostratus'], 1, { base: 600 })], 3);
  let whole = true;
  for (let j = -100; j < 100; j += 7) for (let i = -100; i < 100; i += 7) {
    const x = at(0, i, j);
    if (x.cover >= 1 - 1e-12 && Math.abs(x.grade - 1) > 1e-9) whole = false;
  }
  ok(whole, 'a whole deck is graded whole (no edge, no thin patch)');
  ok(CLOUD_MAP_TUNE.gradeReach === 1 && CLOUD_MAP_TUNE.smallScale === 0.4 && CLOUD_MAP_TUNE.cloudSpread === 0.25 && (['gradeReach', 'gradePower', 'smallScale', 'sizePower', 'tallRef', 'tallLeast', 'tallMost', 'cloudSpread', 'sheetSpread', 'rainDensity'] as const).every((k) => T[k] >= CLOUD_MAP_TUNE_RANGE[k][0] && T[k] <= CLOUD_MAP_TUNE_RANGE[k][1]), "the third slice's dials start in their ranges");
}

// ---------------------------------------------------------------------------------------------- 7. the map's twin and the card's text
{
  stand([deck(['stratocumulus', 'cumulus', 'cumulonimbus'], 0.6, { shares: [1, 1, 1], base: 900, thickness: 9000, seed: 31 }), deck(['cumulus'], 0.3, { seed: 5 })], 2.2);
  // The texel's tracking is the helper's: the highest cone's apex and hash, and the seam, at the lattice place the plan gives.
  const lat = (plan: Float64Array, o: number, k: number, tx: number, tz: number): number[] => {
    const c = o + (RING_LAT0 + k) * 4;
    const st = o + RING_STEP0 * 4 + k * 2;
    return [plan[c], plan[c + 1] + tx * plan[st] - tz * plan[st + 1], plan[c + 2], plan[c + 3] + tx * plan[st + 1] + tz * plan[st]];
  };
  const ref = new Float64Array(4);
  const pair = new Float64Array(2);
  let n = 0;
  let bad = 0;
  let pairBad = 0;
  for (let l = 0; l < run.count; l++) {
    const seed = run.stackF[l * CLOUD_LAYER_VEC4 * 4 + 19];
    for (const ring of [0, 1]) {
      const o = (l * 2 + ring) * RING_FLOATS;
      for (let k = 0; k < 600; k++) {
        const tx = ((k * 37) % 400) - 200 + (ring === 1 && k & 1 ? 0.25 : 0);
        const tz = ((k * 101) % 400) - 200 - (ring === 1 && k & 1 ? 0.25 : 0);
        evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, l, ring, tx, tz, t);
        if (!(t.cells > 0) || !(t.keep > 0)) continue;
        const p = lat(run.planF, o, LAT.peaks, tx, tz);
        const pu = Math.floor(p[1]);
        const pv = Math.floor(p[3]);
        const salt = saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.peaks);
        const fl = peakFloor(T.peakJitter, T.peakFall);
        peaksApexInto((p[0] + pu) & 0xffff, (p[2] + pv) & 0xffff, p[1] - pu, p[3] - pv, salt, run.mf.lifeI, run.mf.lifeF, T.peakJitter, T.peakFall, fl, ref);
        peaksPairInto((p[0] + pu) & 0xffff, (p[2] + pv) & 0xffff, p[1] - pu, p[3] - pv, salt, run.mf.lifeI, run.mf.lifeF, T.peakJitter, T.peakFall, fl, pair);
        if (pair[0] !== ref[0] || pair[1] !== ref[1]) pairBad++;
        const seam = Math.min(1, Math.max(0, (ref[0] - ref[1]) / Math.max(T.creaseWidth, 1e-4)));
        n++;
        if (!Object.is(t.apexA, ref[2]) || !Object.is(t.hashA, ref[3]) || !Object.is(t.seam, seam)) bad++;
      }
    }
  }
  ok(n > 500 && bad === 0 && pairBad === 0, `the texel's highest cone, its apex, its hash and the seam are the helper's to the bit (${n} heap texels, both rings, two layers)`);
  // The third slice is the profile's own functions over numbers (counted), and the ring stores it as the slices are stored.
  const before = PROFILE_CALLS.mapNumbers;
  at(0, 3, 4);
  ok(PROFILE_CALLS.mapNumbers === before + 2, "the twin's third slice is `mapGradeOf` and `mapScaleOf` over numbers (counted)");
  const N = CLOUD_MAP_RINGS.far.size;
  const o1 = new Uint8Array(N * N * 4);
  const o2 = new Uint8Array(N * N * 4);
  const o3 = new Uint8Array(N * N * 4);
  evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 0, 1, o1, o2, o3);
  let ringBad = 0;
  // (The one model, 3 December: this deck is low, so its third slice holds the cut's four (the local cover, the rank, the
  // wetness, the whole top); a high layer's holds the profile's two, held below on a cirrus deck.)
  for (let k = 0; k < 2000; k++) {
    const i = (k * 7919) % N;
    const j = (k * 104729) % N;
    const c = [0, 0, 0, 0];
    for (const d of [-0.25, 0.25]) {
      const x = at(0, i - N / 2 + d, j - N / 2 - d, 1);
      c[0] += 0.5 * x.localCover;
      c[1] += 0.5 * x.rankMix;
      // (Step 3's part 4: the larger of the place's wetness and a storm's there, as the slice is written; nought outside a storm layer.)
      c[2] += 0.5 * Math.max(x.wetPlace, x.stormWet);
      c[3] += 0.5 * x.towerCut;
    }
    const p = (j * N + i) * 4;
    if (c.some((v, q) => o3[p + q] !== Math.round(v * 255))) ringBad++;
  }
  ok(ringBad === 0, "the far ring stores a low layer's third slice (the cut's four) as it stores the others: two samples on the diagonal, half each");
  stand([deck(['cirrus'], 0.6, { seed: 17 })], 2.2);
  evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 0, 1, o1, o2, o3);
  let highBad = 0;
  let graded = 0;
  for (let k = 0; k < 2000; k++) {
    const i = (k * 7919) % N;
    const j = (k * 104729) % N;
    let g = 0;
    let s = 0;
    for (const d of [-0.25, 0.25]) {
      const x = at(0, i - N / 2 + d, j - N / 2 - d, 1);
      g += 0.5 * x.grade;
      s += 0.5 * Math.min(1, Math.max(0, x.scale / PROFILE_SCALE_ENC));
    }
    const p = (j * N + i) * 4;
    if (g > 0) graded++;
    if (o3[p] !== Math.round(g * 255) || o3[p + 1] !== Math.round(s * 255) || o3[p + 2] !== 0 || o3[p + 3] !== 0) highBad++;
  }
  ok(highBad === 0 && graded > 100, `and a high layer's (a cirrus deck: ours draws it) as before: the grade and the scale over its encoding, two spare channels nought (${graded} graded places)`);
  stand([deck(['stratocumulus', 'cumulus', 'cumulonimbus'], 0.6, { shares: [1, 1, 1], base: 900, thickness: 9000, seed: 31 }), deck(['cumulus'], 0.3, { seed: 5 })], 2.2);
  // The card: the same functions over nodes, the same inputs worked line for line.
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  const map = src('src/sky/clouds/cloudMap.ts');
  ok(/const grade = mapGradeOf\(MAP_NODE, pin, plook\);/.test(gpu) && /const pscale = mapScaleOf\(MAP_NODE, pin, plook\);/.test(gpu) && /out3\.assign\(vec4\(grade, pscale\.div\(PROFILE_SCALE_ENC\)\.clamp\(0, 1\), 0, 0\)\);/.test(gpu), "the card's third slice is `mapGradeOf` and `mapScaleOf` over nodes, the scale over its encoding");
  ok(/t\.grade = mapGradeOf\(SHAPE_NUM, S, PROFILE_MAP_LOOK\);/.test(map) && /t\.scale = mapScaleOf\(SHAPE_NUM, S, PROFILE_MAP_LOOK\);/.test(map), 'and the twin\'s the same functions over numbers');
  ok(/const isA = best\.equal\(cone\)\.toVar\(\);\s*apexA\.assign\(select\(isA, hgt, apexA\)\);\s*hashA\.assign\(select\(isA, h, hashA\)\);/.test(gpu) && /const isA = K\[K_BEST\] === cone;\s*K\[K_APEX\] = isA \? hgt : K\[K_APEX\];\s*K\[K_HASH\] = isA \? h : K\[K_HASH\];/.test(map), "the card tracks the highest cone's apex and hash with the twin's rule, read off the highest just written");
  ok(/rankA: lutN\(LUT_HEAP, pApex\)\.mul\(1 - 2 \* RANK_END\)\.add\(RANK_END\),/.test(gpu) && /S\.rankA = RANK_END \+ \(1 - 2 \* RANK_END\) \* lutRead\(MAP_LUTS, LUT_HEAP, t\.apexA\);/.test(map), 'the apex is ranked through the heap table on both sides, as the heaps\' rank is');
  ok(/unitA: unitN\(pcgN\(pHash\.bitXor\(uint\(PROFILE_SPREAD_SALT\)\)\)\),/.test(gpu) && /S\.unitA = unit\(pcg\(\(t\.hashA \^ PROFILE_SPREAD_SALT\) >>> 0\)\);/.test(map), "each heap's own draw is its hash drawn again with the spread's salt on both sides");
  ok(/pSeam\.assign\(pk\.sub\(pk2\)\.mul\(t0v\.x\)\.clamp\(0, 1\)\);/.test(gpu) && /K\[K_SEAM\] = cw;/.test(map), 'the seam is the crease\'s own measure on both sides');
  ok(/pRank\.assign\(US\);\s*pBand\.assign\(ed\);/.test(gpu) && /K\[K_US\] = US;\s*K\[K_ED\] = ed;/.test(map) && /pSheet\.assign\(n\);\s*pSheetBand\.assign\(wd\);/.test(gpu) && /K\[K_WD\] = w;/.test(map), "the heaps' and the sheet's ranks and bands are the cuts' own");
  // The cover before the places that force their weather: written before the regions on both sides.
  const covPreAt = gpu.indexOf('const covPre = cov.clamp(0, 1).toVar();');
  ok(covPreAt > 0 && covPreAt < gpu.indexOf('// The regions, world-fixed.', covPreAt) && map.indexOf('K[K_COVPRE] = K[K_COV];') < map.indexOf('// The regions: world-fixed'), 'the cover before the places forcing their weather is taken before them on both sides');
  ok(/top: float\(1\)\.add\(top\.sub\(1\)\.mul\(keep\)\)\.clamp\(0, 1\),/.test(gpu) && /span: s0\.y\.sub\(s0\.x\),/.test(gpu) && /const reach = w\.x\.mul\(qT0\.w\.sub\(qT0\.z\)\)\.add\(w\.y\.mul\(qT1\.w\.sub\(qT1\.z\)\)\)\.add\(w\.z\.mul\(qT2\.w\.sub\(qT2\.z\)\)\)\.div\(max\(max\(qT0\.w, qT1\.w\), max\(qT2\.w, 1\)\)\);/.test(gpu), "the column's top, the layer's thickness and the types' reach are the first slice's and the march's");
  // The dials reach the card in the order the packing writes them.
  const tuneF = new Float32Array(MAP_TUNE_FLOATS);
  packMapTune(T, new CloudMapFrame(), tuneF);
  const f32 = (v: number): number => Math.fround(v);
  ok(MAP_TUNE_FLOATS === 72 && tuneF[60] === f32(T.gradeReach) && tuneF[61] === f32(T.gradePower) && tuneF[62] === f32(T.smallScale) && tuneF[63] === f32(T.sizePower) && tuneF[64] === f32(1 / T.tallRef) && tuneF[65] === f32(T.tallLeast) && tuneF[66] === f32(T.tallMost) && tuneF[67] === f32(T.cloudSpread) && tuneF[68] === f32(T.sheetSpread) && tuneF[69] === f32(T.rainDensity), 'the dials are packed in t15 to t17');
  ok(/const plook: ProfileMapLook<Any> = \{ gradeReach: t15v\.x, gradePower: t15v\.y, smallScale: t15v\.z, sizePower: t15v\.w, tallInv: t16v\.x, tallLeast: t16v\.y, tallMost: t16v\.z, cloudSpread: t16v\.w, sheetSpread: t17v\.x, rainDensity: t17v\.y \};/.test(gpu), 'and the card reads them in that order');
  // The third picture: written beside the two, read back, and held to the twin by the run's check.
  ok(/const st3 = storageTexture\(target3, ivec2\(i, j\), v3\)\.depth\(l\);/.test(gpu) && /this\.near3 = this\.array\(/.test(gpu) && /slice === 2 \? \(ring === 0 \? this\.near3 : this\.far3\)/.test(gpu), "the card writes the third slice into pictures of its own and reads it back");
  ok(/for \(const slice of \[0, 2\] as const\)/.test(src('src/sky/clouds/cloudRun.ts')) && /evalRing\(snap\.stack, snap\.types, snap\.plan, snap\.mf, snap\.tune, l, ring, twins\[0\], twins\[1\], twins\[2\]\);/.test(src('src/sky/clouds/cloudRun.ts')), "and the run's check holds the card's two slices to the twin (`__debug.clouds({ check: true })` in the game; the second, the rain's, is the twin's alone)");
  ok(/sampleProfile: \(layer: Any, rel: Any\): Any =>/.test(gpu) && /sampleProfile\(layer: Tsl, rel: Tsl\): Tsl;/.test(src('src/sky/clouds/cloudLayers.ts')), "the face reads the third slice for the march's density");
  const keys = (o: object): string => Object.keys(o).sort().join(',');
  const { MAP_NODE } = await import('../../../src/sky/clouds/cloudMapGpu.ts');
  ok(keys(MAP_NODE) === keys(SHAPE_NUM), "the map's node operations are the shape's own set");
}

// ---------------------------------------------------------------------------------------------- 8. today's outputs, unchanged
{
  const oldSrc = extractOldSrc(TODAY);
  const old = (await import(pathToFileURL(join(oldSrc, 'sky', 'clouds', 'cloudMap.ts')).href)) as typeof import('../../../src/sky/clouds/cloudMap.ts');
  const oldGround = (await import(pathToFileURL(join(oldSrc, 'sky', 'clouds', 'cloudGround.ts')).href)) as typeof import('../../../src/sky/clouds/cloudGround.ts');
  ok(!('profileTexelInto' in old) && 'evalTexel' in old, `the map of ${TODAY}, before the third slice, read out of git`);
  const tOld = new old.TexelOut();
  const decks = [
    [deck(['stratocumulus', 'cumulus', 'cumulonimbus'], 0.6, { shares: [1, 1, 1], base: 900, thickness: 9000 }), deck(['nimbostratus'], 0.7, { base: 500 })],
    [deck(['cumulus', 'towering', 'nimbostratus'], 0.45, { base: 900 }), deck(['stratus', 'stratocumulus'], 1, { base: 400 }), deck(['cirrus', 'cirrocumulus'], 0.5, { base: 8000 })],
  ];
  const ridge = new Float64Array(129 * 129);
  for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) ridge[j * 129 + i] = 12.5 + 900 * Math.exp(-(((-16384 + 256 * i - 2000) / 3000) ** 2) / 2) + 200 * Math.sin((-16384 + 256 * j) / 5000);
  let n = 0;
  let bad = 0;
  let worst = '';
  let ringBad = 0;
  const fields = ['cover', 'mix', 'wet', 'top', 'base', 'core', 'tower', 'level', 'shower', 'steady', 'drizzle'] as const;
  for (const [di, layers] of decks.entries()) {
    for (const [lv, gnd] of [[0.6, 0], [2.4, 0], [3.7, 1]] as const) {
      if (gnd) {
        setGround(CLOUD_GROUND, ridge, 129, -16384, -16384, 256, 12.5, 'a test ridge', T.groundSmooth);
        oldGround.setGround(oldGround.CLOUD_GROUND, ridge, 129, -16384, -16384, 256, 12.5, 'a test ridge', T.groundSmooth);
      }
      stand(layers, lv);
      // The old twin is handed the stack as its own packing wrote it: s6.w nought (it read that lane as `overGround`, the share
      // of the ground's rise a layer measured over the ground took; since the one model the lane is the layer's high flag).
      const oldStack = Float32Array.from(run.stackF);
      for (let l = 0; l < run.count; l++) oldStack[l * CLOUD_LAYER_VEC4 * 4 + 27] = 0;
      for (let l = 0; l < run.count; l++) {
        for (const ring of [0, 1]) {
          for (let k = 0; k < 1500; k++) {
            const tx = ((k * 37) % 500) - 250 + (ring === 1 && k & 1 ? 0.25 : 0);
            const tz = ((k * 101) % 500) - 250 - (ring === 1 && k & 1 ? 0.25 : 0);
            evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, l, ring, tx, tz, t);
            old.evalTexel(oldStack, run.typesF, run.planF, run.mf as never, T as never, l, ring, tx, tz, tOld);
            n++;
            const off = fields.find((f) => !Object.is(t[f], tOld[f]));
            if (off) {
              bad++;
              if (!worst) worst = `deck ${di} level ${lv} layer ${l} ring ${ring} at ${tx}, ${tz}: ${off} ${t[off]} against ${tOld[off]}`;
            }
          }
        }
        // And a whole far ring as stored, both slices, to the byte.
        const NF = CLOUD_MAP_RINGS.far.size;
        const a1 = new Uint8Array(NF * NF * 4);
        const a2 = new Uint8Array(NF * NF * 4);
        const a3 = new Uint8Array(NF * NF * 4);
        const b1 = new Uint8Array(NF * NF * 4);
        const b2 = new Uint8Array(NF * NF * 4);
        evalRing(run.stackF, run.typesF, run.planF, run.mf, T, l, 1, a1, a2, a3);
        old.evalRing(oldStack, run.typesF, run.planF, run.mf as never, T as never, l, 1, b1, b2);
        for (let i = 0; i < a1.length; i++) if (a1[i] !== b1[i] || a2[i] !== b2[i]) ringBad++;
      }
      if (gnd) {
        clearGround(CLOUD_GROUND);
        oldGround.clearGround(oldGround.CLOUD_GROUND);
      }
    }
  }
  ok(n > 20000 && bad === 0, `today's map is unchanged: every channel of ${n} texels (five decks, three levels, once over a ground, both rings) is ${TODAY}'s to the bit${worst ? `; first apart ${worst}` : ''}`);
  ok(ringBad === 0, `and every far ring's first two slices are ${TODAY}'s to the byte`);
  // The card's first two slices: its lines as they stood.
  const oldGpu = readFileSync(join(oldSrc, 'sky', 'clouds', 'cloudMapGpu.ts'), 'utf8').replace(/\r\n/g, '\n');
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  // (The base's line less its layer-over-the-ground term, `s6.w`, nought in every world, which went in the shape rebuild's step 2.)
  const lines = oldGpu
    .split('\n')
    .filter((s) => /^\s*(out|out2)\.assign\(vec4\(/.test(s) || /^\s*const (cov|top|wet|keep|hk|tau|base|cs|cc|core|tower|heapTop) = /.test(s))
    .map((s) => s.replace('.add(t12v.z.add(s6.w.mul(float(1).sub(t12v.z))).mul(hRel));', '.add(t12v.z.mul(hRel));'));
  ok(lines.length >= 10 && lines.every((s) => gpu.includes(s)), `the card's first two slices are worked by ${TODAY}'s own lines (${lines.length} lines found again)`);
  const sampleOf = (s: string): string => s.slice(s.indexOf('      sample: (layer: Any, rel: Any): Any => {'), s.indexOf('      // Pass 3, W2b part D (part B\'s checker, item 3)'));
  // (The clouds' consolidation, C2.1: the face reads each ring once, the near read alone inside the fade, blended with the far read by the
  // same smoothstep over the near ring's last tenth, the far read alone past it, nought past the far ring: the same reads and blend as
  // the base's three-way choice, which wrote each ring's read twice. The programs probe holds the two to the byte on the card.)
  const was = sampleOf(oldGpu).slice(0, sampleOf(oldGpu).indexOf('return out;'));
  const ours = sampleOf(gpu).slice(0, sampleOf(gpu).indexOf('return out;'));
  ok(was.length > 200 && ['const out = vec4(0, 0, 0, 1).toVar();', 'out.assign(readN(l, rel));', 'readF(l, rel)', 'smoothstep(fade0, halfN, d)'].every((s) => was.includes(s) && ours.includes(s)) && /If\(d\.lessThan\(halfN\), \(\) => \{\n\s*out\.assign\(readN\(l, rel\)\);\n\s*\}\);\n\s*If\(d\.greaterThanEqual\(fade0\)\.and\(d\.lessThan\(halfF\)\), \(\) => \{\n\s*const f = vec4\(readF\(l, rel\)\)\.toVar\(\);\n\s*If\(d\.lessThan\(halfN\), \(\) => \{\n\s*out\.assign\(mix\(out, f, smoothstep\(fade0, halfN, d\)\)\);\n\s*\}\)\.Else\(\(\) => \{\n\s*out\.assign\(f\);/.test(ours), "and the face's read of the first slice is its own: the same reads, blend and nought, each ring read once (C2.1)");
}

// ---------------------------------------------------------------------------------------------- the dials
{
  // The model switch and the body dial went in the shape rebuild's step 2 (the owner chose one model, 2 December): the console
  // takes the numbers alone and refuses the names that were.
  ok(!('model' in PROFILE_LOOK) && !('body' in PROFILE_LOOK) && !('model' in PROFILE_LOOK_RANGE) && !('body' in PROFILE_LOOK_RANGE), 'the profile has no model switch and no body dial: one model, drawn in Guerrilla\'s order');
  const was = PROFILE_LOOK.sharpen;
  const said = tuneProfile({ model: 'profile', body: 1, sharpen: 2, nope: 1 });
  ok(PROFILE_LOOK.sharpen === PROFILE_LOOK_RANGE.sharpen[1] && said.length === 4 && said.some((x) => x.startsWith('model is not')) && said.some((x) => x.startsWith('body is not')), `the console holds a dial to its range and refuses what is no dial, the switch and the body among them (${said.join('; ')})`);
  tuneProfile({ sharpen: was });
  ok(PROFILE_LOOK.sharpen === was, 'and back');
  ok((Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]).every((k) => PROFILE_LOOK[k] >= PROFILE_LOOK_RANGE[k][0] && PROFILE_LOOK[k] <= PROFILE_LOOK_RANGE[k][1]), 'every profile dial starts in its range');
  const text = src('src/sky/clouds/cloudProfile.ts');
  ok(!/three/.test(text.split('\n').filter((s) => s.startsWith('import')).join('\n')), 'the profile is pure: it imports nothing of three');
}

// ---- The one shape (2 December): Guerrilla's order, the base shape times the height curve and the cover cut after it.
{
  const cu = typeOf('cumulus');
  const L = profileLookNumbers();
  const dimAt = (h: number, grade: number, base: number): number => profileAt(SHAPE_NUM, pin({ h, top: 1, grade, base, wispy: 0, wispyFine: 0, billowy: 0, billowyFine: 0 }), cu, L, newProfileAt()).dim;
  // The body is the formula, to the last bit: (base times the curve, less one less the grade, over the grade, clamped) times the grade.
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const h = (i % 20) / 20;
    const g = (i % 13) / 12;
    const b = (i % 7) / 6;
    const v = profileAt(SHAPE_NUM, pin({ h, top: 1, grade: g, base: b }), cu, L, newProfileAt()).vertical;
    const want = Math.min(1, Math.max(0, (b * v - (1 - g)) / Math.max(g, 1e-3))) * g;
    worst = Math.max(worst, Math.abs(dimAt(h, g, b) - want));
  }
  ok(worst < 1e-12, `the body is Guerrilla's order over every height, grade and base shape (worst ${worst.toExponential(1)})`);
  ok(dimAt(0.2, 0, 1) === 0, 'nought where the map lays nothing');
  // Where the curve falls (toward the top), the cover cut after it narrows the cloud: a dome, not a drum.
  const hTop = [0.5, 0.6, 0.7, 0.8, 0.9].find((h) => profileAt(SHAPE_NUM, pin({ h, top: 1, grade: 1 }), cu, L, newProfileAt()).vertical < 0.5);
  ok(hTop !== undefined, "the cumulus's curve falls under a half high in its column");
  if (hTop !== undefined) {
    ok(dimAt(hTop, 0.4, 1) === 0 && dimAt(0.25, 0.4, 1) > 0, `high in the column a point at grade 0.4 is clear where low it is cloud (${dimAt(0.25, 0.4, 1).toFixed(3)})`);
    // The footprint's width at a height: the least grade that holds any cloud, wider low than high.
    const edgeAt = (h: number): number => { for (let g = 0.01; g <= 1; g += 0.01) if (dimAt(h, g, 1) > 1e-6) return g; return 1; };
    ok(edgeAt(0.25) < edgeAt(hTop), `the footprint is wider low than high (its edge at grade ${edgeAt(0.25).toFixed(2)} against ${edgeAt(hTop).toFixed(2)})`);
  }
  // The base shape carves the outline: two points of one grade and height, one where the base shape is high and one where it is low.
  ok(dimAt(0.25, 0.7, 1) > 0 && dimAt(0.25, 0.7, 0.2) === 0, "the base shape's lobes carve the outline");
}

console.log(`\ncloudProfile: ${checks} checks passed`);
