// The shape proof's preparation (`A:\swg3js\port\SHAPE-PROOF-W.md`): what is left of the profile density model (`cloudProfile.ts`)
// since the clouds' layers experiment (14 December) took ours' profile, which drew a layer whose every type was alto or cirro, out of
// every program: the light by depth the cut's clouds take, the extinction's and its dials, and the map's first two slices. Every check
// runs the game's own code:
//   5. the light by depth: the ambient falls into the cloud, the glow grows with it and relaxes toward the sun;
//   7. the map's node operations are the shape's own set;
//   8. today's outputs are unchanged: the map's first two slices against the map of the commit before the third slice (aa35775, read
//      out of git), to the bit.
// (The layers experiment: the checks of ours' profile itself, its types' curves (1), Beer's law through its graded density (2), its
// erosion (3), its sharpening power (4), its per-cloud scale and grade (6), the map twin's tracking of its third slice and the card's
// text of it (7), the face's read of the first slice it alone made (8's last), and its one shape in Guerrilla's order, pinned what is out
// on this branch with it, and are out with it; the numbers are kept above them.)
//
// Run: node tools/swg/tests/cloudProfile.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, cleanLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE, TexelOut, evalRing, evalTexel } from '../../../src/sky/clouds/cloudMap.ts';
import { PROFILE_LOOK, PROFILE_LOOK_RANGE, ambientDepthOf, depthGlowOf, profileLookNumbers, tuneProfile } from '../../../src/sky/clouds/cloudProfile.ts';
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

// ---------------------------------------------------------------------------------------------- 7. the map's node operations
{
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
      // of the ground's rise a layer measured over the ground took; since the layers experiment the lane is nought as packed).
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
  // (The layers experiment: the face's read of the first slice through the far ring's cubic B-spline, `sample`, ours' profile's alone, is
  // out on this branch with ours; the cut reads the first slice by `cutPair`.)
  ok(!/\bsample: \(layer: Any, rel: Any\): Any =>/.test(gpu) && !/\bsample\(layer: Tsl, rel: Tsl\): Tsl;/.test(src('src/sky/clouds/cloudLayers.ts')) && /cutPair: \(layer: Any, rel: Any, out: \[Any, Any\]\): void =>/.test(gpu), "the face reads the first slice as the cut reads it alone (`cutPair`): ours' profile's read is out with it");
}

// ---------------------------------------------------------------------------------------------- the dials
{
  // The model switch and the body dial went in the shape rebuild's step 2 (the owner chose one model, 2 December), and ours' profile's
  // own dials with it in the layers experiment: the console takes the numbers left alone and refuses the names that were.
  ok(!('model' in PROFILE_LOOK) && !('body' in PROFILE_LOOK) && !('model' in PROFILE_LOOK_RANGE) && !('body' in PROFILE_LOOK_RANGE), 'the profile has no model switch and no body dial: one model, drawn in Guerrilla\'s order');
  ok(['baseStep', 'erosion', 'wispyBand', 'billowFine', 'sharpen', 'anvilFrom', 'anvilTo', 'anvilPower', 'noiseTile', 'coverLift', 'stepMip'].every((k) => !(k in PROFILE_LOOK) && !(k in PROFILE_LOOK_RANGE)), "ours' profile's own dials are out with it (the layers experiment)");
  const was = PROFILE_LOOK.glow;
  const said = tuneProfile({ model: 'profile', body: 1, glow: 9, sharpen: 0.4 });
  ok(PROFILE_LOOK.glow === PROFILE_LOOK_RANGE.glow[1] && said.length === 4 && said.some((x) => x.startsWith('model is not')) && said.some((x) => x.startsWith('body is not')) && said.some((x) => x.startsWith('sharpen is not')), `the console holds a dial to its range and refuses what is no dial, the switch, the body and ours' sharpening among them (${said.join('; ')})`);
  tuneProfile({ glow: was });
  ok(PROFILE_LOOK.glow === was, 'and back');
  ok((Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]).every((k) => PROFILE_LOOK[k] >= PROFILE_LOOK_RANGE[k][0] && PROFILE_LOOK[k] <= PROFILE_LOOK_RANGE[k][1]), 'every profile dial starts in its range');
  const text = src('src/sky/clouds/cloudProfile.ts');
  ok(!/three/.test(text.split('\n').filter((s) => s.startsWith('import')).join('\n')), 'the profile is pure: it imports nothing of three');
}

console.log(`\ncloudProfile: ${checks} checks passed`);
