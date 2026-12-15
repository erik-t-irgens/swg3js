// Storm life and the anvil, part 3 (pass 3's shape rebuild, step 3; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`):
// the storm slice, the stand-in and the storm's core. Every check runs the game's own code, and every comparison with the build before
// loads that build's modules out of git (the part 2 commit, 14df55c).
//   1. the slice's composition: the card's per-slot rule (`stormSlotOf`, which the map's compute calls over nodes) and the twin's own in
//      line are one rule; the twin's texel and read follow a stood storm through its life (born at nought, its core one at maturity
//      with its top at the layer's storm top, nought again past raining out); the reach and the slots a texel reads at the starts and at
//      the dials' ends;
//   2. Storms on with no storm in reach: a layer holding cumulonimbus is, to the bit, the build before's own functions handed the build
//      before's packed stack with cumulonimbus's packed numbers replaced by towering's (its reach towering's thickness over the deck's
//      tallest): every map lane of the twin's texels and every number the cut reads (the place through the card's own wiring);
//   3. Storms on: every layer with no cumulonimbus is the build before's to the bit;
//   4. at k one every number the card works from the type weights is cumulonimbus's own to the bit (the curve, his type value, the
//      density, how cellular), and at k nought the stand-in's; the column is the storm's (base to its top) and the allowance at least
//      "Storm core fill";
//   5. more Cover is more cloud at every point with storms in (the clock held);
//   6. while the level follows the schedule, no place's storm allowance moves between two moments a frame apart by more than the eases
//      allow (the bound and its reason below);
//   7. the card's wiring as text where only the card holds it: the march reads the slice once a view sample in a storm layer, beside the
//      pair, and hands its place's least allowance to the light steps; the map's compute is the twin's rule; its two computes are warmed
//      with the map's.
//
// Run: node tools/swg/tests/cloudStormSlice.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanDropped, typeLaneUnread } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

/** The build part 3 was cut from (step 3's part 2, the storm table). */
const BASE = '14df55c';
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
  SC: await load(base, 'sky/clouds/cloudScale.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  RC: await load(base, 'sky/clouds/cloudRecipe.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  SH: await load(base, 'sky/clouds/cloudShape.ts'),
  ST: await load(base, 'sky/clouds/cloudStorm.ts'),
  TB: await load(base, 'sky/clouds/cloudStormTable.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const SL = await load(NEW, 'sky/clouds/cloudStormSlice.ts');
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, CLOUD_TYPE_VEC4 } = N.LY;
const V = CLOUD_LAYER_VEC4 * 4;
const TV = CLOUD_TYPE_VEC4 * 4;
const CB = CLOUD_TYPES.indexOf('cumulonimbus');
const TW = CLOUD_TYPES.indexOf('towering');
const GY = 12.5;
const SN = N.SH.SHAPE_NUM;
let seed = 0x5713;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const setIn = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
// (`stormLeast`, a storm layer's least allowance, is part 3's own, and `stormWet`, its wetness, part 4's: nought outside a storm layer.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
/** (A texel's numbers less the fields only the profile's third slice read, `leanLanes.ts`' `leanDropped`.) */
const layersTexel = (t: Any): [string, number][] => texelNumbers(t).filter(([k]) => !leanDropped(k));
const differing = (a: [string, number][], b: [string, number][]): string[] => {
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) bad.push(`${a[i][0]} ${a[i][1]} / ${b[i][1]}`);
  return bad;
};
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });

// ---------------------------------------------------------------------------------------------- 1. the slice's composition
{
  // The card's per-slot rule over numbers and the twin's own in line: one rule.
  let worst = 0;
  for (let k = 0; k < 4000; k++) {
    const a = [(rnd() - 0.5) * 30000, (rnd() - 0.5) * 30000, rnd() * 1.1 - 0.05, 2000 + rnd() * 9000, 11000 + rnd() * 3000, 1 / (1000 + rnd() * 15000), 1 / (0.001 + rnd() * 0.15), 0.1 + rnd() * 0.8, 1 / (0.01 + rnd() * 0.5)];
    const c = SL.stormSlotOf(SN, ...a, {}) as Any;
    const t = SL.stormSlotNumOf(...a) as Any;
    worst = Math.max(worst, Math.abs(c.k - t.k), Math.abs(c.kd - t.kd) / 1000, Math.abs(c.r - t.r));
  }
  ok(worst < 1e-12, `the card's per-slot rule (\`stormSlotOf\`, the map's compute's over nodes) and the twin's own in line are one rule over 4,000 storms and texels (worst ${worst.toExponential(1)})`);
  // A storm stood at the camera through its life: the twin's read at its core.
  const r = N.RUN.CLOUD_RUN;
  N.SC.CLOUD_SCALE[0] = 1;
  setIn(N.RUN.CLOUD_IN, 1_796_000_000.5, [100.5, 2000, -300.25]);
  r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: N.WS.climateFor('dantooine', 5), groundY: GY, renderer: null });
  r.holdLevel(0);
  r.holdNow();
  const life: string[] = [];
  let lifeOk = true;
  const T = N.ST.STORM_TUNE;
  const sum = T.grow + T.rainOut + T.linger;
  const g = T.grow / sum;
  const rr = T.rainOut / sum;
  for (const age of [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.35, g + 0.25 * rr, g + rr + 0.01, 0.9]) {
    N.RUN.cloudsDebug({ storm: { at: [100.5, -300.25], age } });
    r.frame();
    const l = N.ST.STORM_LAYERS[0] > 0.5 ? 0 : -1;
    SL.READ_IN[0] = Math.max(0, l);
    SL.READ_IN[1] = 0;
    SL.READ_IN[2] = 0;
    SL.stormReadKept(r.planF);
    const k = SL.READ_OUT[2];
    const kd = SL.READ_OUT[3];
    const rec = N.TB.stormSlotRecord(0, Math.floor((100.5 - r.fullDrift[0]) / N.TB.STORM_STATE.side[0]), Math.floor((-300.25 - r.fullDrift[1]) / N.TB.STORM_STATE.side[0]), 0);
    const d = r.stackF[1] - rec.top;
    // (Step 3's part 5: the layer's storm top is the ceiling plus the overshoot's room, "Overshoot" times one plus "Storms differ"; the
    // storm's own top meets the ceiling, its dome the slice's.)
    const dc = N.ST.STORM_LAYERS[1] - rec.top;
    life.push(`${age.toFixed(3)}: k ${k.toFixed(3)}, top under the layer's storm top ${Math.round(d)} m, under the ceiling ${Math.round(dc)} m, kd ${kd.toFixed(1)}`);
    // Born at nought; its core whole between taking hold and raining out, its top at the storm top at maturity; nought past raining out.
    if (age === 0 && k !== 0) lifeOk = false;
    if (age >= 0.1 && age <= 0.35 && !(k > 0.98)) lifeOk = false;
    // (Part 5: the overshoot's room over the ceiling, and the dome the slice folds into kd: at maturity kd is that room less the dome
    // over the core's middle, more than nought and never more than "Overshoot" times the storm's strength.)
    const room = N.SC.CLOUD_SCALE[0] * N.ST.STORM_ANVIL[0] * (1 + T.differ);
    if (age === 0.35 && !(Math.abs(dc) < 0.5 && Math.abs(r.stackF[1] - N.ST.STORM_LAYERS[1] - room) < 0.5 && kd > -0.5 && room - kd > 0 && room - kd <= N.SC.CLOUD_SCALE[0] * N.ST.STORM_ANVIL[0] * rec.strength + 0.5)) lifeOk = false;
    if (age > g + rr && k !== 0) lifeOk = false;
    if (l !== 0) lifeOk = false;
  }
  ok(lifeOk, `a storm stood at the camera (Dantooine's low deck) reads, at its core: born at nought, whole (k one) from taking hold through maturity, its top at its ceiling when mature (the layer's storm top the overshoot's room over it, the dome over its middle the slice's), nought past raining out (${life.join('; ')})`);
  // The allowance is the map's: in a storm layer every texel's cut cover is the larger of its own and "Storm core fill" times k at the
  // place the sampler shows it (both rings, an empty texel's too); in a layer that is no storm layer nothing is added.
  N.RUN.cloudsDebug({ storm: { at: [100.5, -300.25], age: 0.3 } });
  r.frame();
  let leastOk = 0;
  let leastBad = 0;
  let cored = 0;
  const t = new N.MP.TexelOut();
  for (let l = 0; l < r.count; l++) {
    for (const ring of [0, 1]) {
      const o = (l * 2 + ring) * N.MP.RING_FLOATS;
      const tex = r.planF[o + 18];
      for (let k = 0; k < 80; k++) {
        const tx = Math.floor(r.planF[o] / tex - 0.5) + ((k % 9) - 4) * (ring === 0 ? 12 : 2);
        const tz = Math.floor(r.planF[o + 1] / tex - 0.5) + (Math.floor(k / 9) - 4) * (ring === 0 ? 12 : 2);
        N.MP.evalTexel(r.stackF, r.typesF, r.planF, r.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, t);
        N.MP.texelLeastInto(r.stackF, r.planF, l, ring, tx, tz, t);
        const leastHere = t.stormLeast;
        N.MP.cutTexelInto(t, N.MP.CLOUD_MAP_TUNE);
        SL.READ_IN[0] = l;
        SL.READ_IN[1] = (tx + 0.5) * tex - r.planF[o];
        SL.READ_IN[2] = (tz + 0.5) * tex - r.planF[o + 1];
        SL.stormReadKept(r.planF);
        const storm = r.stackF[l * V + 27] < -0.5;
        // (Step 3's parts 5 and 6: the life page's w, "Storm core fill" times the largest of the core's k, the broad base's and the ring's,
        // never under the core's own.)
        const want = storm ? SL.READ_LIFE[3] : 0;
        const coreOk = !storm || want >= T.fill * SL.READ_OUT[2] - 1e-9;
        if (want > 0.4) cored++;
        if (coreOk && Math.abs(leastHere - want) < 1e-12 && t.localCover >= want && (want === 0 || t.localCover === Math.max(t.localCover, want))) leastOk++;
        else leastBad++;
      }
    }
  }
  ok(leastBad === 0 && cored > 10, `the map's twin lays a storm core's allowance in the cut's cover: every texel of a storm layer the larger of its own and "Storm core fill" (${T.fill}) times the slice's weight there (the core's k, the broad base's or the ring's, never under the core's), both rings, nothing added in a layer that is no storm layer (${leastOk} texels, ${cored} in a core)`);
  N.RUN.cloudsDebug({ storm: null });
  r.detach();
  // The reach and the slots a texel reads, at the starts and at the dials' ends.
  // (The reach in cells is the longest egg over a cell's side: the clouds' scale and the lifetime fall out of it, the storms at most,
  // the width and the anvil's two speeds do not.)
  const at = (most: number, scale: number, width: number, spread: number, stream: number): Any => {
    const side = scale * Math.sqrt(2e10 / most);
    const L = T.life * 60;
    const k = N.ST.STORM_SPEED_LIFE / T.life;
    const R = scale * (500 * width + spread * k * L);
    const reach = R + scale * stream * k * L;
    return { side, reach, ...SL.stormSlotsPerTexel(reach, side) };
  };
  const s0 = at(12.5, 1, T.width, T.spread, T.stream);
  const s1 = at(50, 0.25, T.width, T.spread, T.stream);
  const s2 = at(50, 0.25, 30, 20, 30);
  const say = (s: Any): string => `reach ${(s.reach / 1000).toFixed(1)} km over ${(s.side / 1000).toFixed(1)} km cells, ${s.reachCells.toFixed(2)} cells, ${s.leastSide} to ${s.mostSide} cells a side, ${s.least} to ${s.most} slots a texel`;
  console.log(`info the starts: ${say(s0)}; Cloud scale 0.25 and Storms at most 50: ${say(s1)}; and the anvil's dials at their ends (Storm width 30, spread 20, streams 30): ${say(s2)} (held to six cells each side)`);
  ok(s0.least === 50 && s0.most === 72 && s1.least === 200 && s1.most === 242 && s2.reachCells === 6 && s2.most === 338, `a texel reads the cells within the longest egg the dials allow: at the starts ${s0.least} to ${s0.most} slots (5 or 6 cells a side), at Cloud scale 0.25 and Storms at most 50 ${s1.least} to ${s1.most}, at the anvil's dials' ends too ${s2.most} (13 by 13, held to six cells each side)`);
}

// ---------------------------------------------------------------------------------------------- 2. Storms on, no storm: the stand-in, to the bit
/** The base's packed types with cumulonimbus's row towering's (all but its thickness, the deck's tallest): the stand-in by hand. */
const standInByHand = (types: Float32Array): Float32Array => {
  const t = types.slice();
  for (let k = 0; k < 10; k++) t[CB * TV + k] = t[TW * TV + k];
  t[CB * TV + 10] = 0;
  return t;
};
{
  const both = [N, O];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    setIn(T.RUN.CLOUD_IN, 1_796_100_000.5, [1200.5, 650.25, -3400.5]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
    T.ST.STORM_TUNE.on = 1;
    // No storm anywhere (none born: at most nought), so every place is the stand-in's.
    T.ST.STORM_TUNE.most = 0;
  }
  const stacks = [
    [deck(['cumulus', 'towering', 'cumulonimbus'], 0.45, { base: 900, thickness: 9100, shares: [[1, 1, 0.7, 0.5, 0.4], 0.6, [0, 0, 0.2, 0.4, 0.6]] }), deck(['altocumulus'], 0.3, { base: 3800 })],
    [deck(['stratocumulus', 'cumulonimbus'], 0.5, { base: 800, thickness: 9000, shares: [0.6, 0.4] }), { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0.05, 0.1, 0.2]], cover: [0, 0, 0.3, 0.4, 0.5], base: 800, thickness: 9200 }],
  ];
  const texBad: string[] = [];
  const reachBad: string[] = [];
  let texels = 0;
  let stormLayers = 0;
  // The check of step 3: and a storm layer whose one storm stands far from the texels read (one stood 95 km off, in the band's ease past
  // the storm reach, at a level that bears none, the weather field still: its band raised a part of the way) is the stand-in at every
  // texel its storm's spot misses, its top and mark aside.
  let farLayers = 0;
  const amp = [N.MP.CLOUD_MAP_TUNE.weatherAmp, O.MP.CLOUD_MAP_TUNE.weatherAmp];
  const cases: { si: number; stack: Record<string, unknown>[]; level: number; far: boolean }[] = [];
  for (const [si, stack] of stacks.entries()) for (const level of [2.5, 3.8]) cases.push({ si, stack, level, far: false });
  cases.push({ si: 0, stack: stacks[0], level: 0.5, far: true }, { si: 0, stack: stacks[0], level: 1, far: true });
  let lastStack: Record<string, unknown>[] | null = null;
  for (const { si, stack, level, far } of cases) {
    if (stack !== lastStack) for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l) => T.LY.cleanLayer(l as never, null)));
    lastStack = stack;
    {
      for (const [i, T] of both.entries()) {
        T.ST.STORM_TUNE.most = far ? T.ST.STORM_START.most : 0;
        T.MP.CLOUD_MAP_TUNE.weatherAmp = far ? 0 : amp[i];
      }
      if (far) N.RUN.cloudsDebug({ storm: { at: [N.RUN.CLOUD_IN.camX + 95_000, N.RUN.CLOUD_IN.camZ], age: 0.3, layer: 0 } });
      for (const T of both) {
        T.RUN.CLOUD_RUN.holdLevel(level);
        T.RUN.CLOUD_RUN.holdNow();
        T.RUN.CLOUD_RUN.frame();
      }
      const rn = N.RUN.CLOUD_RUN;
      const ro = O.RUN.CLOUD_RUN;
      const typesO = standInByHand(ro.typesF);
      // The tree's types are the base's with the stand-in (its free lane p2.z what cumulonimbus's thickness stands over its own column; the
      // lanes no program reads, a type's anvil, billows and erosion, written nought, `typeLaneUnread`).
      const tn = rn.typesF;
      if (!(tn.every((v: number, k: number) => (typeLaneUnread(k) ? v === 0 : Object.is(v, k === CB * TV + 10 ? tn[CB * TV + 11] - tn[TW * TV + 11] : typesO[k]))))) reachBad.push(`stack ${si} level ${level}: the types' layout`);
      for (let l = 0; l < rn.count; l++) {
        if (N.ST.STORM_LAYERS[l * 4] > 0.5) {
          if (far) farLayers++;
          else stormLayers++;
        }
        // The base handed the same stack as its packing wrote it (the storm mark, minus one in a storm layer's s6.w, is part 3's own).
        const stackO = rn.stackF.slice();
        if (stackO[l * V + 27] < -0.5) stackO[l * V + 27] = 0;
        for (const ring of [0, 1]) {
          for (let k = 0; k < 40; k++) {
            const tx = (rnd() - 0.5) * 80;
            const tz = (rnd() - 0.5) * 80;
            const tN = new N.MP.TexelOut();
            const tO = new O.MP.TexelOut();
            N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
            N.MP.cutTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
            O.MP.evalTexel(stackO, typesO, rn.planF, rn.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
            O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
            // (The reach is towering's thickness over the deck's tallest, which no one packed row of the base's gives: it is held below.
            // The profile's grade and scale are worked from it, and a low layer's slice never stores them.)
            // (The fields only the profile's third slice read, the grade and the scale among them, are out of both, `leanLanes.ts`.)
            const skip = (nm: string): boolean => nm === 'reach' || nm === 'high' || nm === 'stormLeast' || nm === 'stormWet' || leanDropped(nm);
            const a = texelNumbers(tN).filter(([nm]) => !skip(nm));
            const b = texelNumbers(tO).filter(([nm]) => !skip(nm));
            texBad.push(...differing(a, b).map((d) => `stack ${si} level ${level} layer ${l} ring ${ring}: ${d}`));
            // Its reach: towering's thickness over the deck's tallest, by the map's weights.
            const s = l * V;
            const w = new Float64Array(3);
            N.LY.mixDecodeInto(tN.mix, w);
            let num = 0;
            let most = 1;
            for (let j = 0; j < 3; j++) {
              const ty = rn.stackF[s + 4 + j];
              const th = N.LY.CLOUD_TYPE_TUNE[CLOUD_TYPES[ty]].thickness;
              num += w[j] * (ty === CB ? N.LY.CLOUD_TYPE_TUNE.towering.thickness : th);
              most = Math.max(most, th);
            }
            // (Within 1e-6: the twin weighs its types in 32-bit floats, `mixWeights` into a kept Float32Array, the mix decoded here in doubles.)
            if (tN.keep > 0.5 && Math.abs(tN.reach - num / most) > 1e-6 && !(rn.stackF[s + 4] === rn.stackF[s + 5])) reachBad.push(`stack ${si} level ${level} layer ${l}: reach ${tN.reach} / ${num / most}`);
            texels++;
          }
        }
      }
      if (far) N.RUN.cloudsDebug({ storm: null });
    }
  }
  for (const [i, T] of both.entries()) T.MP.CLOUD_MAP_TUNE.weatherAmp = amp[i];
  ok(texels > 500 && stormLayers > 0 && farLayers > 0 && texBad.length === 0, `Storms on with no storm in reach: every channel of the twin's texels in both rings (cover, mix, base, top, rain, core, tower, the cut's cover, rank, wetness and towers' spot, the profile's) is ${BASE}'s own \`evalTexel\` handed its packed stack with cumulonimbus's packed numbers towering's, to the bit, with no storm born (${stormLayers} storm layer frames) and with one storm stood 95 km off, its band raised a part of the way (${farLayers} storm layer frames) (${texels} texels; differing: ${texBad.slice(0, 3).join('; ') || 'none'})`);
  ok(reachBad.length === 0, `and the types' layout is the base's with the stand-in (towering's numbers, cumulonimbus's thickness kept the deck's tallest, its free lane what that stands over towering's), the reach towering's thickness over the deck's tallest (${reachBad.slice(0, 3).join('; ') || 'all'})`);
  // The cut's numbers: the tree's place through the card's own wiring with no storm (k nought) and the base's handed the stand-in's.
  const UN = N.RG.RECIPE_U;
  const UO = O.RG.RECIPE_U;
  const camV = new THREE.Vector3(1200.5, 650.25, -3400.5);
  N.RG.writeRecipeFrame(camV);
  O.RG.writeRecipeFrame(camV);
  // The stand-in in the base's cut lanes by hand (cumulonimbus's curve, value and mark towering's; its sheet lanes towering's).
  for (const k of ['x', 'y', 'z', 'w'] as const) {
    UO.rc[CB][k] = UO.rc[TW][k];
    UO.tp[CB][k] = UO.tp[TW][k];
    UO.tr[CB][k] = UO.tr[TW][k];
  }
  const laneBad: string[] = [];
  for (const nm of ['rc', 'tp', 'tr'] as const) for (let t = 0; t < CLOUD_TYPES.length; t++) for (const k of ['x', 'y', 'z', 'w'] as const) if (!Object.is(UN[nm][t][k], UO[nm][t][k])) laneBad.push(`${nm}[${t}].${k}`);
  ok(laneBad.length === 0, `with Storms on every type's curve, value and sheet lanes the cut reads are the base's, cumulonimbus's towering's (${laneBad.join(', ') || 'all'})`);
  const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
  const pairN = (i: number): readonly [number, number] => [UN.rcut[i].x, UN.rcut[i].y];
  const pairO = (i: number): readonly [number, number] => [UO.rcut[i].x, UO.rcut[i].y];
  let placeBad = 0;
  let places = 0;
  const s0 = new THREE.Vector4(GY + 900, Math.fround(GY + 11000), 1, 0.5);
  const rise = 1500;
  for (let k = 0; k < 600; k++) {
    const g3 = new THREE.Vector4(rnd(), rnd(), rnd(), rnd());
    const w = [rnd(), rnd(), rnd()];
    const ws = w[0] + w[1] + w[2];
    const ty = [TW, CB, CLOUD_TYPES.indexOf('cumulus')];
    const cur = new THREE.Vector4(0, 0, 0, 0);
    for (let j = 0; j < 3; j++) for (const c of ['x', 'y', 'z', 'w'] as const) cur[c] += (w[j] / ws) * UN.rc[ty[j]][c];
    const hb = s0.x + rnd() * 400;
    const reach = rnd();
    const cells = rnd();
    const dens = 1 + rnd();
    const p = N.RC.newRecipePlace();
    const q = O.RC.newRecipePlace();
    const none = { k: 0, kd: 0, fill: 0.5, cells: 1, density: 1.6, gs: 0.75, ge: 1, typeV: 1 };
    N.RC.recipePlaceWiredOf(SN, (_n: string, v: number) => v, s0, g3, cur, hb, reach, cells, dens, rise, UN, rims, Math.floor, pairN, p, none);
    O.RC.recipePlaceWiredOf(O.SH.SHAPE_NUM, (_n: string, v: number) => v, s0, g3, cur, hb, reach, cells, dens, rise, UO, rims, Math.floor, pairO, q);
    const keys = ['base', 'height', 'x', 'W', 'wet', 'gs', 'ge', 'typeV', 'density'];
    if (keys.some((kk) => !Object.is(p[kk], q[kk]))) placeBad++;
    places++;
  }
  ok(placeBad === 0, `with no storm on it (k nought) a place through the card's own wiring is the base's handed the stand-in's numbers, to the bit: its column, allowance, cut, wetness, curve, value and density (${places} places in a storm layer, a cumulonimbus share in each)`);
  for (const T of both) {
    T.ST.STORM_TUNE.most = T.ST.STORM_START.most;
    T.RUN.CLOUD_RUN.detach();
  }
}

// ---------------------------------------------------------------------------------------------- 3. Storms on: no cumulonimbus, the base's
{
  const both = [N, O];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    setIn(T.RUN.CLOUD_IN, 1_796_200_000.5, [-9000.25, 3100.5, 7000.75]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'yavin4', packId: 'yavin4', weights: N.WS.climateFor('yavin4', 5), groundY: GY, renderer: null });
    T.ST.STORM_TUNE.on = 1;
  }
  // (No world starts with its Middle deck: added here by the console's own edit where the base's start holds it, between the low and
  // the high decks, so the deck is compared with the base's as it lays.)
  N.RUN.cloudsDebug({ layer: { add: 'middle', at: 1 } });
  const bad: string[] = [];
  let plain = 0;
  for (const level of [0.5, 2.5, 3.8]) {
    for (const T of both) {
      T.RUN.CLOUD_RUN.holdLevel(level);
      T.RUN.CLOUD_RUN.holdNow();
      T.RUN.CLOUD_RUN.frame();
    }
    const rn = N.RUN.CLOUD_RUN;
    const ro = O.RUN.CLOUD_RUN;
    for (let l = 0; l < rn.count; l++) {
      const s = l * V;
      const holds = [4, 5, 6].some((j) => rn.stackF[s + j] === CB);
      if (holds) continue;
      plain++;
      // (A high deck's flag, s6.w at one in the base, is packed nought here.)
      for (let k = 0; k < V; k++) if (!Object.is(rn.stackF[s + k], ro.stackF[s + k]) && !(k === 27 && ro.stackF[s + k] === 1 && rn.stackF[s + k] === 0)) bad.push(`level ${level} layer ${l} stack ${k}`);
      for (const ring of [0, 1]) {
        for (let k = 0; k < 30; k++) {
          const tx = (rnd() - 0.5) * 60;
          const tz = (rnd() - 0.5) * 60;
          const tN = new N.MP.TexelOut();
          const tO = new O.MP.TexelOut();
          N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
          N.MP.cutTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
          O.MP.evalTexel(ro.stackF, ro.typesF, ro.planF, ro.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
          O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
          bad.push(...differing(layersTexel(tN), layersTexel(tO)).map((d) => `level ${level} layer ${l} ring ${ring}: ${d}`));
        }
      }
    }
  }
  ok(plain > 0 && bad.length === 0, `Storms on: every layer holding no cumulonimbus (Yavin 4's middle and high decks at three levels) is ${BASE}'s to the bit, its stack slot and every channel of its texels (${plain} layer frames; differing: ${bad.slice(0, 3).join('; ') || 'none'})`);
  for (const T of both) T.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 4. at k one, cumulonimbus's own
{
  const U = N.RG.RECIPE_U;
  N.RG.writeRecipeFrame(new THREE.Vector3(0, 0, 0));
  const cbA = U.cb[0];
  const cbB = U.cb[1];
  const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
  const pair = (i: number): readonly [number, number] => [U.rcut[i].x, U.rcut[i].y];
  const s0 = new THREE.Vector4(GY + 900, Math.fround(GY + 11000), 1, 0.5);
  let bad = 0;
  let colBad = 0;
  let leastBad = 0;
  let midBad = 0;
  for (let k = 0; k < 500; k++) {
    const g3 = new THREE.Vector4(rnd() * 0.4, rnd(), rnd(), rnd());
    const cur = new THREE.Vector4(rnd(), 0.5 + rnd() * 0.5, rnd(), 0);
    const cells = rnd();
    const dens = 0.7 + rnd();
    const hb = s0.x + rnd() * 400;
    const d = rnd() * 4000;
    const core = { k: 1, kd: d, fill: cbB.z, cells: cbB.x, density: cbB.y, gs: cbA.x, ge: cbA.y, typeV: cbA.z };
    const p = N.RC.newRecipePlace();
    N.RC.recipePlaceWiredOf(SN, (_n: string, v: number) => v, s0, g3, cur, hb, rnd(), cells, dens, 1500, U, rims, Math.floor, pair, p, core);
    const ceil = N.RC.recipeCeilingOf(SN, { base: p.base, height: p.height, alt: 0, below: 1 }, s0.y, U.rk.y);
    if (!(Object.is(p.gs, cbA.x) && Object.is(p.ge, cbA.y) && Object.is(p.density, cbB.y) && Object.is(p.cells, cbB.x) && Object.is(p.typeV, N.RC.recipeAnvilTypeOf(SN, cbA.z, ceil)))) bad++;
    if (!(Math.abs(p.base + p.height - (s0.y - d)) < 1e-6 * s0.y)) colBad++;
    // (The allowance is the map's: its cover is the larger of its own and the core's least already, so the place keeps the cover it reads.)
    if (!(p.x === g3.x)) leastBad++;
    // Between, each a (1 - k) + b k: inside the two ends.
    const q = N.RC.newRecipePlace();
    const kk = rnd();
    N.RC.recipePlaceWiredOf(SN, (_n: string, v: number) => v, s0, g3, cur, hb, 0.5, cells, dens, 1500, U, rims, Math.floor, pair, q, { ...core, k: kk, kd: kk * d });
    if (!(q.density >= Math.min(dens, cbB.y) - 1e-12 && q.density <= Math.max(dens, cbB.y) + 1e-12 && q.gs >= Math.min(cur.x, cbA.x) - 1e-12 && q.gs <= Math.max(cur.x, cbA.x) + 1e-12)) midBad++;
  }
  ok(bad === 0, `at a mature core (k one) every number the card works from the type weights is cumulonimbus's own to the bit: its curve (${cbA.x}, ${cbA.y}), his type value through the anvil's gate, its density ${cbB.y}, how cellular (500 places of any mix)`);
  ok(colBad === 0 && leastBad === 0, `and the column is the storm's (from the place's base to the storm's top, the layer's storm top less how far under it the top stands), the allowance the map's cover as read (the map writes the larger of its own and "Storm core fill" ${cbB.z} times k: section 1)`);
  ok(midBad === 0, 'between, each blend lies between its two ends (a (1 - k) + b k)');
}

// ---------------------------------------------------------------------------------------------- 5. more Cover is more cloud, storms in
{
  const U = N.RG.RECIPE_U;
  const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
  const pair = (i: number): readonly [number, number] => [U.rcut[i].x, U.rcut[i].y];
  const s0 = new THREE.Vector4(GY + 900, Math.fround(GY + 11000), 1, 0.5);
  let falls = 0;
  let pts = 0;
  for (const heaps of [0, 0.6]) {
    U.rh.x = heaps;
    for (let k = 0; k < 400; k++) {
      const kk = k % 5 === 0 ? 0 : rnd();
      const core = { k: kk, kd: kk * rnd() * 3000, fill: 0.5, cells: 1, density: 1.6, gs: 0.75, ge: 1, typeV: 1 };
      const rank = rnd();
      const wet = rnd();
      const tower = rnd();
      const cur = new THREE.Vector4(rnd() * 0.5, 0.6 + rnd() * 0.4, rnd(), 0);
      const hb = s0.x + rnd() * 300;
      const reach = 0.2 + rnd() * 0.8;
      let prevThr: number[] | null = null;
      for (const cover of [0, 0.15, 0.3, 0.5, 0.7, 0.9, 1]) {
        const g3 = new THREE.Vector4(cover, rank, wet, tower);
        const p = N.RC.newRecipePlace();
        N.RC.recipePlaceWiredOf(SN, (_n: string, v: number) => v, s0, g3, cur, hb, reach, 1, 1.4, 1500, U, rims, Math.floor, pair, p, core);
        const thr: number[] = [];
        for (let j = 0; j <= 20; j++) {
          const y = p.base + (j / 20) * p.height;
          const wd = N.RC.newRecipeWired();
          N.RC.recipeCutWiredOf(SN, (_n: string, v: number) => v, y, p, U, wd);
          thr.push(wd.frame.threshold);
        }
        if (prevThr) for (let j = 0; j < thr.length; j++) if (thr[j] > prevThr[j] + 1e-12) falls++;
        pts += thr.length;
        prevThr = thr;
      }
    }
  }
  U.rh.x = N.RC.RECIPE_TUNE.heapsDraw;
  ok(falls === 0, `more Cover is more cloud at every point with storms in (the threshold never rises as the cover rises, the column held: the storm's core lowers the cut by its fill, never the other way; ${pts} points, "Heaps draw the edge" 0 and 0.6, k nought to one)`);
}

// ---------------------------------------------------------------------------------------------- 6. no jump between frames
{
  // The bound: a place's storm allowance is "Storm core fill" times k as the card's tap reads it. Between two moments dt apart k moves
  // only by its time eases (taking hold and raining out: a smoothstep's steepest slope, 1.5, over each one's share of the life) and by
  // the storm drifting past (the spot's steepest slope, 3 over its radius, the bilinear read's no steeper along a texel's diagonal than
  // the root of two times that, times the layer's drift speed); a birth starts at nought (taking hold) and a storm past raining out holds
  // nought, so nothing else moves it.
  const r = N.RUN.CLOUD_RUN;
  N.SC.CLOUD_SCALE[0] = 1;
  const T = N.ST.STORM_TUNE;
  T.on = 1;
  setIn(N.RUN.CLOUD_IN, 1_796_300_000.5, [0.5, 2000, 0.5]);
  r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: N.WS.climateFor('dantooine', 5), groundY: GY, renderer: null });
  // A deck of cumulonimbus alone laid at every level (its storms born whatever the schedule's level), the level following the schedule
  // (no hold), the life short so ages move fast, many storms a cell.
  r.setLayers([N.LY.cleanLayer({ name: 'storms', types: ['cumulonimbus'], cover: [0.5, 0.5, 0.5, 0.5, 0.5], base: 1200, thickness: 9000 } as never, null)]);
  r.holdLevel(null);
  const keep = { life: T.life, most: T.most };
  T.life = 10;
  T.most = 50;
  let worst = 0;
  let bound = 0;
  let cored = 0;
  const dt = 1 / 60;
  const places: number[][] = [];
  for (let k = 0; k < 120; k++) places.push([(rnd() - 0.5) * 60000, (rnd() - 0.5) * 60000]);
  let tau = 1_796_300_000.5;
  for (let f = 0; f < 240; f++) {
    // Each pair: a frame, then one a sixtieth of a second later; the moment walked on by a minute between pairs.
    const reads: number[][] = [];
    for (const t of [tau, tau + dt]) {
      setIn(N.RUN.CLOUD_IN, t, [0.5, 2000, 0.5]);
      r.frame();
      const row: number[] = [];
      for (let l = 0; l < r.count; l++) {
        for (const [x, z] of places) {
          SL.READ_IN[0] = l;
          SL.READ_IN[1] = x - 0.5;
          SL.READ_IN[2] = z - 0.5;
          SL.stormReadKept(r.planF);
          row.push(T.fill * SL.READ_OUT[2]);
        }
      }
      reads.push(row);
    }
    let v = 0;
    for (let l = 0; l < r.count; l++) v = Math.max(v, Math.hypot(r.fullDrift[l * 4 + 2], r.fullDrift[l * 4 + 3]) * N.SC.CLOUD_SCALE[0]);
    const sum = T.grow + T.rainOut + T.linger;
    const L = T.life * 60;
    const Rs = 0.5 * T.width * 1000 * N.SC.CLOUD_SCALE[0];
    const b = T.fill * (1.5 / (T.hold * L) + 1.5 / ((T.rainOut / sum) * L) + Math.SQRT2 * (3 / Rs) * v) * dt;
    bound = Math.max(bound, b);
    for (let i = 0; i < reads[0].length; i++) {
      const d = Math.abs(reads[1][i] - reads[0][i]);
      if (reads[0][i] > 0) cored++;
      if (d > b) worst = Math.max(worst, d / b);
      worst = Math.max(worst, 0);
    }
    tau += 60;
  }
  T.life = keep.life;
  T.most = keep.most;
  r.detach();
  ok(cored > 100 && worst === 0, `following the schedule no place's storm allowance moves between two frames a sixtieth of a second apart by more than the eases and the drift allow (${cored} place reads under a storm's core over 240 pairs at a 10-minute life; the bound ${bound.toExponential(2)} a frame: "Storm takes hold" and raining out each a smoothstep's 1.5 over its share of the life, the spot's slope 3 over its radius times the root of two times the drift's speed)`);
}

// ---------------------------------------------------------------------------------------------- 7. the card's wiring
{
  const march = src('src/sky/clouds/cloudMarch.ts');
  const body = march.slice(march.indexOf('function cutPlaceNodes('), march.indexOf('function cutReadKit('));
  // (Step 3's parts 5 and 6: its page two besides, only where an anvil's egg or a broad base reaches the place; the place moved where the
  // core's k or the base's kb is over nought.)
  ok(/If\(hi\.lessThan\(-0\.5\), \(\) => \{\s*const sv = vec4\(face\.stormAt\(li, mp\)\)\.toVar\(`swgCloud\$\{t\}Sv`\);/.test(body) && /If\(sv\.x\.greaterThan\(0\)\.or\(sv\.y\.greaterThan\(0\)\), \(\) => \{\s*tw\.assign\(face\.stormTwoAt\(li, mp\)\);/.test(body) && /If\(max\(sv\.z, sv\.y\)\.greaterThan\(0\), \(\) => \{/.test(body) && (body.match(/face\.stormAt\(/g) ?? []).length === 1 && (body.match(/face\.stormTwoAt\(/g) ?? []).length === 1, 'the march reads the storm slice once a view sample, only in a storm layer (its s6.w the storm mark), at the same place as the pair, its second page only under an anvil or a broad base, and moves the place only where k or the base\'s weight is over nought');
  ok(body.includes('const storm: StormCore<Any> = { k: sv.z, kd: sv.w, fill: cbB.z, cells: cbB.x, density: cbB.y, gs: cbA.x, ge: cbA.y, typeV: cbA.z, kb: sv.y, kbd: tw.x };') && body.includes('const a = recipeStormAdjustOf(SHAPE_NODE, place, cur, q1.x, s0, Q, storm, {} as StormAdjust<Any>);') && body.includes('pairAt, {} as RecipePlace<Any>);'), "the slice's core weight and premultiplied top (and the broad base's pair), and the storm block, move the place through the composition the twins and the tests run (`recipeStormAdjustOf`), the place itself the build before's wiring");
  // (Part 4: the blend is `stormSheetOf`'s, part 3's a (1 - k) + max(b, 0) k to the bit with no life change: `cloudStormLife.test.ts`.)
  ok(body.includes('sheet.assign(stormSheetOf(SHAPE_NODE, sheet, cbS, sv.z, rq(int(RQ_AT.cb + 4)).xyz, lv.x, rq(int(RQ_AT.cb + 5)).xyz, lv.y));') && body.includes('const reach = q2.w.sub(q2.z).div('), "the place's own Carving, Wispy edges and Thickness blend toward cumulonimbus's own by k (a (1 - k) + b k), and a type's own column is its thickness less p2.z");
  ok(march.includes("const pc = cutPlaceNodes(R, Q, 'PC', lc, p, y, s0, s1, hiP);") && march.includes('pairAtL, { x: null, W: null, wet: null });'), "the lit sample reads the slice with its place and hands it to its light steps, whose code is the build before's (their own covers are the map's, a storm core's allowance in them: nothing read or worked more in a light step)");
  const gpuText = src('src/sky/clouds/cloudMapGpu.ts');
  // (Part 4: the rings' one tap reads the life page and lay its rain in the wetness too; parts 5 and 6: its w is the allowance itself,
  // "Storm core fill" times the largest of the core's, the broad base's and the ring's weights, the slice's.)
  // (The map's one list with the slice is the gathering one, the slots' reset first and the bound last.)
  ok(gpuText.includes('out3.assign(vec4(max(out3.x, sk.w), out3.y, max(out3.z, sk.z), out3.w));') && gpuText.includes('this.withStorm = [this.jumpResetNode, stormCompute, nearCompute, farCompute, this.jumpConvertNode];'), "the map's rings write a storm layer's cut cover the larger of its own and \"Storm core fill\" times the slice's k (the slice's compute first in the pass), as the twin's `cutTexelInto` does");
  const light = march.slice(march.indexOf('function cutLightFn('), march.indexOf("// ---------------------------------------------------------------- row 24a's item 3: the light bake"));
  ok(!/stormAt|STORM/.test(light), 'the light function itself reads no slice');
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(gpu.includes('const s = stormSlotOf(MAP_NODE, dx, dz, e0.z, e1.w, b.w, g0.y, g0.z, g0.w, g1.x, {} as StormSlot<Any>);') && gpu.includes('const dx = e0.x.sub(px)') && gpu.includes('const score = select(k.greaterThan(0), k, float(-1).sub(s.r));'), "the map's compute is the twin's rule: `stormSlotOf` over nodes, the largest k or, where none is over nought, the nearest");
  // (The empty-air jump's variants of the six, its resets and its bound after them, 3 December: warmed alone, the map's computes.)
  ok(/compileComputeAsync\(\[\.\.\.this\.withStorm, \.\.\.this\.withStormParts\]\);/.test(gpu), "the storm slice's two computes are warmed with the map's (no frame waits on them)");
  ok(/this\.storm = this\.array\(CLOUD_MAP_RINGS\.far\.size, 'clouds\.storm', STORM_SLICE_PAGES, THREE\.HalfFloatType\);/.test(gpu) && SL.STORM_SLICE_PAGES === 3 * CLOUD_LAYER_MAX && SL.STORM_LIFE_PAGE0 === 2 * CLOUD_LAYER_MAX && !('STORM_GATE_PAGE0' in SL), "the slice is a 16-bit float array picture on the far ring, two pages a layer (part 4's life pages after them all; row 24a's item 7's gate pages after those are out with the gate)");
  const st = src('src/sky/clouds/cloudStorm.ts');
  ok(st.includes('for (let k = 0; k < 10; k++) types[c + k] = types[t + k];') && st.includes('types[c + 10] = types[c + 11] - types[t + 11];'), "the stand-in: cumulonimbus's packed row towering's, its thickness kept, its free lane what that stands over towering's");
}

console.log(`\n${checks} checks passed`);
