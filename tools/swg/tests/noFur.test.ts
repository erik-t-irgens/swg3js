// Pass 3, W2a ("no fur"): the clouds' sampling and their history over frames, as the game's own code runs them under node:
//   - **the star's colour**: the Milky Way band's two populations and the viewer's own drawing of a world's sun through the one
//     `starLinear` and its `starWhite` dial (W1's skeptic found both on the plain black body or white);
//   - **a deeper lit skin**: `sigma` 0.04 at the rim with `coreLift` holding a heart's extinction at W1's 0.06;
//   - **the blue-noise mask**: a permutation over [0, 1), its neighbours far apart (blue: little low-frequency energy);
//   - **the history's rules**: the young history's mean, the cuts by move, turn and zoom;
//   - **the eye's partial metering** is `eye.test.ts`'s; the lens's metre steps `cloudMarch.test.ts`'s;
//   - what only the card runs (the edge search, the far rim, the glow's steps, the jitter, Catmull-Rom, the same-surface rule)
//     is pinned as the files' text; the pictures are the browser's proof.
//   node tools/swg/tests/noFur.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLUE_SIZE, blueNoiseRanks } from '../../../src/sky/clouds/blueNoise.ts';
import { CLOUD_LOOK, SHAPE_NUM, shapeLookNumbers, shapeOf } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { CUT_DIALS, HISTORY_UNIT, STALE_GAIN, historyBlendOf, writeCutDials } from '../../../src/sky/clouds/cloudResolve.ts';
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

// ---------------------------------------------------------------- 2. a deeper lit skin, its heart held
{
  ok(CLOUD_LOOK.sigma === 0.04 && CLOUD_LOOK.coreLift === 1.5 && CLOUD_LOOK.coreFrom === 0.6, 'the rim at 0.04 a metre, the heart lifted 1.5 times over the cut to three fifths');
  const look = shapeLookNumbers();
  const at = (cover: number, low0: number, coreLift: number, sigma: number): number => {
    look.coreLift = coreLift;
    look.sigma = sigma;
    return shapeOf(SHAPE_NUM, { h: 0.5, cover, top: 1, edge: 0.5, layerDensity: 1, low0, low1: 0.5, low2: 0.5, low3: 0.5, det0: 0.5, det1: 0.5, det2: 0.5 }, { rise: 0.1, fallFrom: 0.9, fallTo: 1, anvil: 0, billow: 1, erosion: 0, taper: 0, density: 1, reach: 1 }, look);
  };
  const heart = at(0.9, 1, 1.5, 0.04);
  const heartW1 = at(0.9, 1, 1, 0.06);
  ok(near(heart, heartW1, 1e-9) && heart > 0, `a heart's extinction is W1's (${heart.toFixed(5)} against ${heartW1.toFixed(5)})`);
  let rimNow = 0;
  let rimW1 = 0;
  for (let l = 0.3; l < 1; l += 0.005) {
    const d = at(0.6, l, 1.5, 0.04);
    const w = at(0.6, l, 1, 0.06);
    if (w > 0 && w < 0.3 * heartW1) {
      rimNow += d;
      rimW1 += w;
    }
  }
  ok(rimW1 > 0 && rimNow < 0.75 * rimW1, `and its rim is thinner (the skin deeper): ${(rimNow / rimW1).toFixed(3)} of W1's extinction over its outer band`);
  look.coreLift = CLOUD_LOOK.coreLift;
  look.sigma = CLOUD_LOOK.sigma;
  // W2a's fixer: the far rim widens a band only toward the cover it cuts (`rimReach`), so a soft band (a cirrus's, its band past
  // its cover) keeps its density while a heap's hard rim still softens and its heart stays whole; a thin type takes the heart's
  // extinction throughout (`coreThin`).
  // (`low0` the billows a heap leans on, and the Worley octave a wispy type's shape is: low1 as low0, so one walk serves both)
  const one = (o: { cover: number; low0: number; edge: number; billow: number; density: number; rimWiden?: number; rimReach?: number }): number =>
    shapeOf(SHAPE_NUM, { h: 0.5, cover: o.cover, top: 1, edge: o.edge, layerDensity: 1, low0: o.low0, low1: o.low0, low2: 0.5, low3: 0.5, det0: 0.5, det1: 0.5, det2: 0.5, rimWiden: o.rimWiden, rimReach: o.rimReach }, { rise: 0.1, fallFrom: 0.9, fallTo: 1, anvil: 0, billow: o.billow, erosion: 0, taper: 0, density: o.density, reach: 1 }, look);
  let softSame = true;
  let softHalved = true;
  let soft = 0;
  for (let l = 0.3; l <= 1; l += 0.01) {
    const base = one({ cover: 0.4, low0: l, edge: 1, billow: 0, density: 1 });
    soft += base;
    softSame = softSame && near(one({ cover: 0.4, low0: l, edge: 1, billow: 0, density: 1, rimWiden: CLOUD_TUNE.rimStep, rimReach: CLOUD_TUNE.rimReach }), base, 1e-12);
    if (base > 0) softHalved = softHalved && one({ cover: 0.4, low0: l, edge: 1, billow: 0, density: 1, rimWiden: 1, rimReach: 8 }) < 0.75 * base;
  }
  ok(CLOUD_TUNE.rimReach === 1 && soft > 0 && softSame, "a soft band (a cirrus's, wider than its cover) keeps its density under the far rim's whole widening (`rimReach` 1)");
  ok(softHalved, "and with no most (`rimReach` 8, the wave as it was) the same widening thins it (the dusk cirrus's loss)");
  let hardSoftened = false;
  for (let l = 0.3; l <= 1; l += 0.01) {
    const a = one({ cover: 0.6, low0: l, edge: 0, billow: 1, density: 1 });
    const b = one({ cover: 0.6, low0: l, edge: 0, billow: 1, density: 1, rimWiden: 1, rimReach: CLOUD_TUNE.rimReach });
    if (a > 0 && b < a - 1e-9) hardSoftened = true;
  }
  const heartWide = one({ cover: 0.9, low0: 1, edge: 0, billow: 1, density: 1, rimWiden: 1, rimReach: CLOUD_TUNE.rimReach });
  const heartPlain = one({ cover: 0.9, low0: 1, edge: 0, billow: 1, density: 1 });
  ok(hardSoftened && near(heartWide, heartPlain, 1e-12), "a heap's hard rim is still widened (softer), its heart whole");
  ok(CLOUD_LOOK.coreThin === 0.2, "a type under a fifth of a cumulus's density takes the heart's extinction throughout (`coreThin` 0.2)");
  const thinNow = one({ cover: 0.4, low0: 0.85, edge: 0.5, billow: 0, density: 0.02 });
  look.sigma = 0.06;
  look.coreLift = 1;
  const thinW1 = one({ cover: 0.4, low0: 0.85, edge: 0.5, billow: 0, density: 0.02 });
  look.sigma = CLOUD_LOOK.sigma;
  look.coreLift = CLOUD_LOOK.coreLift;
  look.coreThin = 0;
  const thinOff = one({ cover: 0.4, low0: 0.85, edge: 0.5, billow: 0, density: 0.02 });
  look.coreThin = CLOUD_LOOK.coreThin;
  ok(thinW1 > 0 && near(thinNow, thinW1, 1e-12) && thinOff < 0.9 * thinW1, `a cirrus's extinction is W1's (${thinNow.toExponential(3)} against ${thinW1.toExponential(3)}; ${(thinOff / thinW1).toFixed(3)} of it with \`coreThin\` 0)`);
  const heapNow = one({ cover: 0.6, low0: 0.62, edge: 0, billow: 1, density: 1 });
  look.coreThin = 0;
  const heapOff = one({ cover: 0.6, low0: 0.62, edge: 0, billow: 1, density: 1 });
  look.coreThin = CLOUD_LOOK.coreThin;
  ok(heapNow > 0 && near(heapNow, heapOff, 1e-12), "and a heap's rim keeps the deeper skin (`coreThin` touches no cumulus)");
}

// ---------------------------------------------------------------- 3. the blue-noise mask
{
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
  const march = src('sky/clouds/cloudMarch.ts');
  // (The static wave: the mask's fraction is read once, `bln`, and walked by the golden phase nearer than `jitterHoldFrom`, held
  // past it: `staticWave.test.ts` holds the hold.)
  ok(/const bln = float\(blue\.load\(ivec2\(tp\.x\.mod\(BLUE_SIZE\), tp\.y\.mod\(BLUE_SIZE\)\)\)\.x\)\.toVar\('swgCloudBln'\);\n\s*const jitB = select\(jitOn, fract\(bln\.add\(TR\.z\)\), float\(0\.5\)\)/.test(march) && /const holdAt = PL5 \? PL5\.x : T12\.x;\s*const jitAt = \(tt: Any\): Any => select\(tt\.lessThan\(holdAt\), mix\(select\(tt\.greaterThan\(T4\.w\), jitH, jit\), jitB, T8\.z\), /.test(march), "each ray's jitter from the mask, its phase the golden walk's (nearer than the hold: today's T12.x, the shape proof's profile its own `holdFrom`), taken over the others by `blueNoise`");
  ok(/ds\.mul\(jitAt\(t\)\)\.mul\(select\(sfOn\.greaterThan\(0\.5\)\.or\(clOn\.greaterThan\(0\.5\)\), float\(1\), jitIn\)\)/.test(march) && /tEnter\.add\(T8\.w\.mul\(jitAt\(tEnter\)\)\.mul\(stepOfT\(tEnter\)\)\)/.test(march), "`jitterStart` of it laid at the ray's start, the rest within each step, the skin's and the fine walk's short steps always stratified");
}

// ---------------------------------------------------------------- 4. the march: the edge search, the lens, the glow, the far rim
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (W2b: the straddling step past the walk has a search of its own at the head of the lit branch, held in `cloudBands.test.ts`.)
  ok(/const searching = T7\.z\.greaterThan\(0\.5\)\.and\(tm\.sub\(sfLast\)\.greaterThan\(T6\.x\.mul\(T6\.y\)\)\)/.test(m) && /for \(let k = 0; k < EDGE_SEARCH_MOST; k\+\+\) \{\n\s*If\(searching\.and\(T7\.z\.greaterThan\(k \+ 0\.5\)\), \(\) => \{/.test(m) && /If\(vec4\(dens\(ep, ey, ey, rw, em\.mul\(T14\.x\)\)\)\.x\.greaterThan\(1e-7\), \(\) => \{\n\s*eb\.assign\(em\);\n\s*\}\)\.Else\(\(\) => \{\n\s*ea\.assign\(em\);/.test(m), "the edge is found by halving the whole stretch since the last empty sample with the full shape alone (no light march)");
  ok(/\.and\(ds0\.greaterThan\(T7\.w\)\)\.and\(T\.greaterThan\(L14\.z\)\);/.test(m) && /clamp\(ds0\.div\(T6\.x\), 1, T6\.y\)/.test(m) && CLOUD_TUNE.surfaceSeen === 0, "the skin's lit steps start at the edge found, a share of the distance step never past `surfaceStep`, only past `surfaceFrom` (the lens's steps are skin steps), at every surface to start (`surfaceSeen` a cost dial)");
  ok(/select\(tt\.lessThan\(T0\.z\), min\(T0\.y, T7\.x\.add\(T7\.y\.mul\(tt\)\)\), clamp\(tt\.mul\(T0\.w\), T0\.y, T1\.x\)\)\.mul\(glowK\)/.test(m), "metres at the lens within the near reach (never capping a far step), and every step shorter in the sun's glow");
  ok(/const glowK = float\(1\)\.sub\(T8\.x\.mul\(smoothstep\(T8\.y, float\(0\.995\), dot\(dir, n\.sunDir\)\)\.mul\(smoothstep\(-0\.05, 0\.05, n\.sunDir\.y\)\)\)\)/.test(m), "the glow: rays within `glowDeg` of a risen sun");
  // (The shape proof: in the profile's program the sample's width is never under the step's over 2^`stepMip`; today's as before.)
  ok(/const rw = T9\.x\.mul\(clamp\(ds\.sub\(T9\.y\)\.div\(T9\.z\), 0, 1\)\)/.test(m) && /dens\(p, y, mix\(yMid, y, T10\.y\), rw, PL5 \? max\(tm\.mul\(T14\.x\), fStep\.mul\(PL5\.y\)\) : tm\.mul\(T14\.x\)\)/.test(m), 'the far rim widened by the step the sample is taken at');
  ok(CLOUD_TUNE.edgeSearch === 4 && CLOUD_TUNE.surfaceFrom === 20 && CLOUD_TUNE.lensStep === 3 && CLOUD_TUNE.lensGrow === 0.3 && CLOUD_TUNE.glowStep === 0.35 && CLOUD_TUNE.glowDeg === 25 && CLOUD_TUNE.rimStep === 1, 'the starts: four halvings past 20 m steps, 3 m at the lens growing 0.3, the glow 35 percent within 25 degrees, the rim doubled at a whole step');
  ok(/Copyright \(c\) 2026 Pranshul Chandhok/.test(src('sky/clouds/blueNoise.ts')), "the open game's mask it is adapted from is credited with its notice (MIT)");
}

// ---------------------------------------------------------------- 5. the history: the young mean, the cuts, the fetch
{
  ok(historyBlendOf(0, true, 0.12, 16) === 1 && near(historyBlendOf(1, true, 0.12, 16), 0.5, 1e-12) && near(historyBlendOf(2, true, 0.12, 16), 1 / 3, 1e-12), 'a young pixel averages its first rays evenly: all, a half, a third');
  ok(historyBlendOf(15, true, 0.12, 16) === 0.12 && historyBlendOf(0, true, 0.12, 0) === 0.12, "then its keep's floor, and with `youngMost` 0 the floor from the first frame");
  ok(near(historyBlendOf(0.25, false, 0.02, 16), STALE_GAIN / 0.5, 1e-12), "a neighbours' guess counts a quarter");
  ok(HISTORY_UNIT >= CLOUD_TUNE.youngMost, 'the count is stored under its unit');
  // The cut itself is driven through the pass in `cloudReuse.test.ts` (a camera moved, turned and zoomed in one frame).
  writeCutDials();
  ok(CUT_DIALS[0] === 400 * 400 && near(CUT_DIALS[1], Math.cos((25 * Math.PI) / 180), 1e-12) && CUT_DIALS[2] === 1.33, "the cut's dials kept as the frame reads them: 400 m squared, 25 degrees' cosine, a third's zoom");
  const res = src('sky/clouds/cloudResolve.ts');
  ok(/const sharp = R\.rd2\.y\.mul\(/.test(res) && /H\.assign\(mix\(H, max\(cr, vec4\(0\)\), sharp\)\);/.test(res) && (res.match(/hl\.sample\(/g) ?? []).length >= 6, 'the history fetched by Catmull-Rom in five bilinear taps, blended over the bilinear by `historySharp`');
  // W2a's fixer: the sharp fetch de-ringed (held to its four bilinear texels), faded out with the history's motion, and the
  // clamp eased to its own widening in motion.
  ok(/cr\.assign\(mix\(cr, clamp\(cr, kLo, kHi\), R\.rd5\.x\)\);/.test(res) && /float\(1\)\.sub\(smoothstep\(0, max\(R\.rd5\.y, 1e-3\), motionPx\)\)/.test(res) && /const ext = hi\.sub\(lo\)\.mul\(mix\(R\.rd0\.y, R\.rd5\.z, moving\)\)\.add\(1e-6\);/.test(res), "the sharp fetch held to its texels (`sharpRing`) and faded out in motion (`sharpMove`), the clamp eased to `clampMove` in motion");
  ok(/If\(R\.rd2\.z\.greaterThan\(0\.5\)\.and\(ok\.lessThan\(0\.5\)\)\.and\(onPic\)\.and\(h\.front\), \(\) => \{/.test(res) && /If\(dev\.lessThan\(bestDev\)\.and\(distOkOf\(dq\.x\)\), \(\) => \{/.test(res), 'the same-surface rule: a history that stopped elsewhere takes the nearest of its four texels that stopped at this surface');
  // (The static wave: the young mean is `aNew0`, which a held or far-filled pixel kept whole sets aside: `staticWave.test.ts`.)
  ok(/const aNew0 = select\(young, max\(float\(1\)\.sub\(wFloor\), gain\.div\(n\.add\(gain\)\)\), float\(1\)\.sub\(wFloor\)\);/.test(res), "the card's young mean is the rule above");
  ok(CLOUD_TUNE.distChange === 1 && CLOUD_TUNE.surfaceMatch === 0.12 && CLOUD_TUNE.surfaceMatchM === 4 && /const endTol = re\.mul\(R\.rd4\.x\)/.test(res), "the cloud's own distance tested only loosely (its fringe's mean distance jumps), the scene's surface by the open game's 12 percent and 4 m");
  ok(CLOUD_TUNE.history === 0.88 && CLOUD_TUNE.historyNear === 0.6 && CLOUD_TUNE.historyStale === 0.98 && CLOUD_TUNE.clampWiden === 0.75 && CLOUD_TUNE.historySharp === 1 && CLOUD_TUNE.sameSurface === 1 && CLOUD_TUNE.youngMost === 16, "the starts: the open game's keeps (0.88, 0.6 near, 0.98 stale), its loose clamp (0.75), Catmull-Rom, the same-surface rule and sixteen young samples");
  ok(CLOUD_TUNE.sharpRing === 1 && CLOUD_TUNE.sharpMove === 1 && CLOUD_TUNE.clampMove === 0.75, "the fixer's starts: the sharp fetch held to its texels, gone at a trace pixel a frame of motion, the clamp in motion as at rest");
  const m = src('sky/clouds/cloudMarch.ts');
  // W2a's fixer: the pass's frame hands the flight step and the reach no number across a call (the allocation suite's 24 bytes).
  ok(/fs\.inY = cam\.y;/.test(m) && /const flying = flightStepKept\(fs, CLOUD_FLIGHT\.ship, F\.stack, F\.count\);/.test(m) && /\n    writeReachInto\(u, F\.stack, F\.count\);/.test(m), 'the frame carries the camera height and seconds to the flight step in its record, and the reach is written, not answered');
  ok(/const jumped = this\.hasPrev && \(mx \* mx \+ my \* my \+ mz \* mz > ci\[0\]/.test(m) && /const reset = cut \|\| jumped \|\| missed/.test(m), 'the pass resets the history at such a jump');
}

console.log(`\nnoFur: ${checks} checks passed`);
