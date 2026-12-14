// Pass 3, W2a ("no fur"): the clouds' sampling and their history over frames, as the game's own code runs them under node:
//   - **the star's colour**: the Milky Way band's two populations and the viewer's own drawing of a world's sun through the one
//     `starLinear` and its `starWhite` dial (W1's skeptic found both on the plain black body or white);
//   - **the lit skin**: the older model's deeper skin (`sigma` 0.04 at the rim with `coreLift` holding a heart at W1's 0.06) and
//     its far rim went with it in the shape rebuild's step 2; the density's own extinction is W1's;
//   - **the blue-noise mask** (the 2016 version, `c2016/2a`: the march read none, his held Bayer offset in its place; version 2b:
//     back for the far steps' held jitter past the even part, the lean march's, `cloud2016.test.ts` holds where it is read);
//   - **the history's rules**: the cuts by move, turn and zoom (the 2016 version: the young mean, the fetch and the clamp are out,
//     his history in their place, C3's surface test carried back into it by the versions 2b and 2c's base, `cloud2016.test.ts`);
//   - **the eye's partial metering** is `eye.test.ts`'s (the lens's metre steps went with the growing steps, the 2016 version);
//   - what only the card runs is pinned as the files' text; the pictures are the browser's proof.
//   node tools/swg/tests/noFur.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { CUT_DIALS, writeCutDials } from '../../../src/sky/clouds/cloudResolve.ts';
import { BLUE_SIZE, blueNoiseRanks } from '../../../src/sky/clouds/blueNoise.ts';
import { STAR_WHITE, kelvinToLinear, starLinear } from '../../../src/sky/stars.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- 1. the star's colour
{
  const night = src('sky/night/nightGpu.ts');
  ok(/function kelvinColour[\s\S]{0,120}starLinear\(kelvin, c\);/.test(night) && /kelvinColour\(NIGHT_FIXED\.cool\), kelvinColour\(NIGHT_FIXED\.warm\)/.test(night), "the Milky Way band's two star populations are taken as the air takes a star (`starLinear`, through `starWhite`)");
  // W2a's fixer: the towns' lamps are no star, so their glow keeps the plain black body (`stars.ts`'s rule for `STAR_WHITE`).
  ok(/function plainKelvinColour[\s\S]{0,120}kelvinToLinear\(kelvin, c\);/.test(night) && /const gc = plainKelvinColour\(CITY_GLOW\.kelvin\);/.test(night) && !/kelvinColour\(CITY_GLOW/.test(night.replace(/plainKelvinColour/g, '')), "the towns' lamps keep their plain black body (`kelvinToLinear`), never white-balanced as a star");
  const game = src('sky/look/gameAir.ts');
  const place = src('sky/look/placeview.js');
  ok(/starColour\(out: THREE\.Vector3\): boolean[\s\S]{0,400}casterOf\(run\.planet\)\.kelvin[\s\S]{0,200}starLinear\(k, this\.starRgb\)/.test(game) && /e\.light\.source === 'world-sun' && G && G\.starColour\(b\.built\.LU\.sunColour\.value\)/.test(place), "the viewer's own drawing lights a body by the world's star as the game takes it");
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  STAR_WHITE.share = 0;
  starLinear(9000, a);
  kelvinToLinear(9000, b);
  ok(a.every((v, i) => v === b[i]), 'at a share of 0 the band is the plain black body to the bit');
  STAR_WHITE.share = 1;
  starLinear(4200, a);
  ok(a[0] > a[2], 'at 1 the warm population still reads warm');
}

// ---------------------------------------------------------------- 2. the lit skin (the older model's heart lift and far rim went)
{
  // W2a's deeper skin was the older density model's (`sigma` 0.04 at the rim, `coreLift` holding a heart at W1's 0.06, `coreThin`
  // for the cirrus family), and its far rim widened by the step (`rimStep`, `rimReach`, `rimFrom`, `rimSpan`, `rimErode`) widened
  // that model's cover cut; the profile density sets its own extinction (`PROFILE_LOOK.sigma`, a fair cumulus heart's 0.06 per
  // metre, its edges graded and eroded) and floors its noise's level by the step instead (`stepMip`). Both went with the older
  // model in the shape rebuild's step 2.
  ok(PROFILE_LOOK.sigma === 0.06, "the density's extinction at a density of one is a fair cumulus heart's (0.06 a metre, W1's)");
  ok(!('sigma' in CLOUD_LOOK) && !('coreLift' in CLOUD_LOOK) && !('coreFrom' in CLOUD_LOOK) && !('coreThin' in CLOUD_LOOK), "the older model's rim extinction and heart lift are gone from the look");
  ok(['rimStep', 'rimReach', 'rimFrom', 'rimSpan', 'rimErode'].every((k) => !(k in CLOUD_TUNE)), "and its far rim's dials from the march's");
}
// ---------------------------------------------------------------- 3. the blue-noise mask
{
  // (The 2016 version, `c2016/2a`: the march read the mask no longer, its rays' one held offset his Bayer value, `cloud2016.test.ts`.
  // Version 2b: the far steps past the even part are the lean march's, its held jitter from the mask with them, so the module and its
  // checks are back, `lean/1b`'s; the even part keeps the Bayer share, `cloud2016.test.ts` holds where each is read.)
  const t0 = performance.now();
  const r = blueNoiseRanks(BLUE_SIZE);
  const ms = performance.now() - t0;
  const n = BLUE_SIZE * BLUE_SIZE;
  const seen = new Set<number>();
  for (const v of r) seen.add(Math.round(v * n));
  ok(r.length === n && seen.size === n && Math.min(...r) === 0 && Math.max(...r) < 1, `a permutation of ranks over [0, 1) (${ms.toFixed(0)} ms to make)`);
  // Blue: neighbours' fractions far apart. The mean gap between a texel's rank and its right and lower neighbours', against
  // white noise's mean |a - b| of a third.
  let gap = 0;
  for (let y = 0; y < BLUE_SIZE; y++) {
    for (let x = 0; x < BLUE_SIZE; x++) {
      const v = r[y * BLUE_SIZE + x];
      gap += Math.abs(v - r[y * BLUE_SIZE + ((x + 1) % BLUE_SIZE)]) + Math.abs(v - r[((y + 1) % BLUE_SIZE) * BLUE_SIZE + x]);
    }
  }
  gap /= 2 * n;
  ok(gap > 0.36, `neighbouring texels' fractions stand further apart than white noise's (${gap.toFixed(3)} against 0.333)`);
  const again = blueNoiseRanks(BLUE_SIZE);
  ok(again.every((v, i) => v === r[i]), 'the same mask every session (its seed fixed)');
  ok(existsSync(join(here, '../../../src/sky/clouds/blueNoise.ts')) && /Copyright \(c\) 2026 Pranshul Chandhok/.test(src('sky/clouds/blueNoise.ts')), "the open game's mask it is adapted from is credited with its notice (MIT)");
}

// ---------------------------------------------------------------- 4. the march: the edge search, the lens, the glow, the far rim
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (The 2016 version, `c2016/2a`: the fine walk's edge search, the lens's metre steps and the glow's shorter steps are out with the
  // growing steps they shortened, his even steps in their place, `cloud2016.test.ts`.)
  ok(!/halvings|glowK|T7\b|T8\b/.test(m.replace(/\/\/.*$/gm, '')) && !('edgeSearch' in CLOUD_TUNE) && !('lensStep' in CLOUD_TUNE) && !('glowStep' in CLOUD_TUNE), 'no edge search, no lens steps, no glow steps');
  // (The shape proof: the sample's width is never under the step's over 2^`stepMip`; the far rim the step once widened is gone.)
  ok(!/T9|\brw\b/.test(m) && /dens\(p, y, max\(tm\.mul\(T14\.x\), dsNow\.mul\(PL5\.y\)\)\)/.test(m), "the sample's noise read no finer than its step's floor (the far rim widened by the step went with the older model)");
}

// ---------------------------------------------------------------- 5. the history: the young mean, the cuts, the fetch
{
  // The cut itself is driven through the pass in `cloudReuse.test.ts` (a camera moved, turned and zoomed in one frame).
  writeCutDials();
  ok(CUT_DIALS[0] === 400 * 400 && near(CUT_DIALS[1], Math.cos((25 * Math.PI) / 180), 1e-12) && CUT_DIALS[2] === 1.33, "the cut's dials kept as the frame reads them: 400 m squared, 25 degrees' cosine, a third's zoom");
  // (The 2016 version, `c2016/2a`: Catmull-Rom and its de-ringing, the clamp, the same-surface rule, the young mean and their starts
  // are out, his Lagrange cubic and his weights in their place, `cloud2016.test.ts`.)
  const m = src('sky/clouds/cloudMarch.ts');
  // W2a's fixer: the pass's frame hands the flight step and the reach no number across a call (the allocation suite's 24 bytes).
  // (`lean/1b` took the flight step out; the empty-air jump carried back onto 2b on 13 December brings it back as 4240701 had it.)
  ok(/fs\.inY = cam\.y;/.test(m) && /const flying = flightStepKept\(fs, CLOUD_FLIGHT\.ship, F\.stack, F\.count\);/.test(m) && /\n    writeReachInto\(u, F\.stack, F\.count\);/.test(m), 'the frame carries the camera height and seconds to the flight step in its record, and the reach is written, not answered');
  ok(/const jumped = this\.hasPrev && \(mx \* mx \+ my \* my \+ mz \* mz > ci\[0\]/.test(m) && /const reset = cut \|\| jumped \|\| missed/.test(m), 'the pass resets the history at such a jump');
}

console.log(`\nnoFur: ${checks} checks passed`);
