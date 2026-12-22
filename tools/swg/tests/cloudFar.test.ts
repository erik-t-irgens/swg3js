// Wave 7 (21 December; the brief `pass3-design\clouds-rebuild\W7.md`, its foundation `W7-foundation.md` with the check's mends, and the
// reference `w7-reference.md`): the light's far part. The light march looks 1,800 m toward the light; past it the light bake's far grid
// holds the cloud to the top (G). Built, each behind a dial that starts on: G times "On lower clouds" (`longShadows`, now a strength 0 to
// 1) takes the sun's direct beam, e^(-sG) on its plain depth; the light that came through it scattered is the two-stream's difference
// form at the droplets' g, beside the sky's light (`longDiffuse`); and a deck's underside lights the cloud below from above (`deckSky`).
// Everything here runs the game's own code: the curve's functions out of `cloudLight.ts`, the frame's writer `writeDials`, and the march's
// own lines out of `cloudMarch.ts` (the bake's read and the lit sample's light, from the bake read to the source), over the march walk's
// stand-in of TSL's nodes (`marchWalk.ts`), in doubles and in single floats rounded as the card rounds; the lines before the wave out of
// git at the ghost wave's commit, or a trace hash recorded from them where git cannot answer.
//   1. the frame's numbers: the droplets' g from the fit (and the phase's own mean cosine), the curve's A, C and D, the gains, each dial's
//      nought, the lanes `writeDials` writes them into;
//   2. the two-stream curve's shape and values against the photon counts (the foundation's slab, the droplets' own phase);
//   3. the difference form: the foundation's table, the reference's photon counts at its scenes, nought without far cloud, falling with
//      the near depth, never over the light through the far cloud alone; the deck's sky light against the count for light from the sky;
//   4. the bake's read split: R alone the build before's read, R and G together its long shadows' read, to the bit;
//   5. the lit sample's light: every dial at nought the build before's to the bit, each dial's nought its own, today's program untouched,
//      and the starts where nothing lies past the reach and no deck stands the build before's too, a card's exp at nought included;
//   6. failure 17 (the foundation's: more cloud toward the light brightens a deep sample beside today's octaves): wave 7's lines out of
//      git (its commit) beside wave 7a's, and gated now: with the cap no sample comes out brighter than with clear air sunward;
//   7. the switch form gone: the bake's programs by their live steps, no `long` anywhere, the dials' place and words;
//   8. wave 7a, the cap (the brief `pass3-design\clouds-rebuild\W7AC.md`): the light under decks held to what the far cloud took from
//      the sample's own direct light, one min a body. Its gate over the near depth, the far depth, the light's height and the view:
//      the sun's light at a sample never over its light with clear air sunward, and never rising again as the far depth grows (in
//      doubles, past rounding); the far part's nought and "Light under decks"' nought wave 7's to the bit (doubles, single
//      floats, and single floats with a card's exp a last place over and under, against wave 7's lines out of git or a trace
//      recorded from them); the cap's form worked apart; where it does not bind, wave 7's light; under a deck a low layer still grey.
//
// Run: node tools/swg/tests/cloudFar.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_LOOK, SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { DIFFUSE_MU, FAR_LIGHT, FAR_MU_LEAST, LIGHT_NUM, ambientShareOf, deckSkyOf, depthLightOf, dropletFitInto, farDiffuseOf, farLightInto, octaveFallsOf, octavesWith, phaseOf, rayPhasesOf, skyLightOf, type DropletFit, type LightLook, type LightOps } from '../../../src/sky/clouds/cloudLight.ts';
import { PROFILE_DIM_STEPS, ambientDepthOf, depthGlowOf, type ProfileLook } from '../../../src/sky/clouds/cloudProfile.ts';
import { BAKE_GRIDS, BAKE_N, BAKE_R, bakePartOf } from '../../../src/sky/clouds/cloudBake.ts';
import { CLOUD_SHADOWS_GROUP, marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import * as MA from '../../../src/sky/clouds/cloudMarch.ts';
import { FAR_LANES } from './leanLanes.ts';
import { KITS, MARCH_TEXT, Nd, marchLiteralOf, standInMakers } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
function ok(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`FAIL ${msg}`);
    process.exit(1);
  }
  checks++;
  console.log(`ok   ${msg}`);
}
const f3 = (x: number): string => x.toFixed(3);
const f4 = (x: number): string => x.toFixed(4);
const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The ghost wave's commit, the wave's base: the march as it stood before wave 7. */
const BASE = '71db0b5169891b46f15491e5ba9156d446c69908';
/**
 * The hash of the base's lines' answers over section 4's and section 5's cases (doubles and single floats), recorded from them out of
 * git at `BASE`: where git cannot hand the base over (a release, a shallow clone), today's lines at the dials' nought are held to it.
 */
const BASE_TRACE = '45908a1f1052';
let baseText: string | null = null;
try {
  baseText = execFileSync('git', ['show', `${BASE}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  baseText = null;
}
ok(MARCH_TEXT.includes('const bk = v.bake > 0 ? bakeReadNodes(BKT, BK, p, y) : null;') && (baseText === null || baseText.includes('bakeReadNodes(BKT, BK, p, y, v.long)')), `the march is wave 7's today${baseText ? ", the ghost wave's before it (out of git)" : ' (git cannot hand the base over: its recorded trace stands in)'}`);
/** Wave 7's commit (the far part as it landed, before wave 7a's cap): its lit sample's lines, for failure 17's table and section 8. */
const W7 = '00066bc88abf93b9839071f1d929e5454be176fa';
/** The hash of section 8's answers at the off values (doubles, single floats, a card's exp), recorded from wave 7's lines out of git. */
const W7_TRACE = '346ba30e0e24';
let w7Text: string | null = null;
try {
  w7Text = execFileSync('git', ['show', `${W7}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  w7Text = null;
}
ok(MARCH_TEXT.includes(".toVar('swgCloudFarTook');") && (w7Text === null || (w7Text.includes('const bk = v.bake > 0 ? bakeReadNodes(BKT, BK, p, y) : null;') && !w7Text.includes('swgCloudFarTook'))), `the march is wave 7a's today${w7Text ? ", wave 7's before it (out of git)" : " (git cannot hand wave 7 over: its recorded trace stands in)"}`);

// A deterministic stream of numbers (the same cases every run, so a trace of them can be recorded).
let seed = 0x9e3779b9;
const rnd = (): number => {
  seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0;
  return ((seed >>> 0) % 1_000_000) / 1_000_000;
};
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length) % a.length];

// ---------------------------------------------------------------- 1. the frame's numbers
/** The droplets' fit at `d` micrometres (the game's `dropletFitInto`), a record of its own. */
const fitAt = (d: number): DropletFit => dropletFitInto({ droplet: d, spikeMost: CLOUD_LOOK.spikeMost }, { spikeG: 0.5, draineG: 0.5, draineAlpha: 0.5, draineShare: 0.5 });
const farAt = (d: number, y: number, dials: { longShadows: number; longDiffuse: number; deckSky: number } = { longShadows: 1, longDiffuse: 1, deckSky: 1 }) =>
  farLightInto(dials, fitAt(d), { y }, { strength: 0.5, a: 0.5, c: 0.5, d: 0.5, k: 0.5, deck: 0.5, deckC: 0.5, g: 0.5, mu: 0.5 });
{
  // The foundation's table (`W7-foundation.md` section 2, the checker's own script agreeing): the whole phase's mean cosine by size.
  const want: [number, number][] = [[5, 0.8434], [10, 0.8642], [20, 0.8793], [30, 0.8856], [50, 0.8912]];
  const got = want.map(([d]) => farAt(d, 0.5).g);
  ok(want.every(([, g], i) => Math.abs(got[i] - g) < 6e-5), `the droplets' g from the fit, 5 to 50 micrometres: ${got.map(f4).join(', ')} (the foundation's ${want.map(([, g]) => g).join(', ')})`);
  // ...and the game's own phase's mean cosine over the sphere, on steps shrinking toward the forward spike (its normalised integral).
  const fit = fitAt(5);
  const look: LightLook<number> = { ...fit, octaveExtinction: 0, octaveLight: 0, octavePhase: 0, powder: 0, octaveGain: 1 };
  let norm = 0;
  let mom = 0;
  const add = (a: number, b: number): void => {
    const m = (a + b) / 2;
    const fa = phaseOf(LIGHT_NUM, look, a);
    const fm = phaseOf(LIGHT_NUM, look, m);
    const fb = phaseOf(LIGHT_NUM, look, b);
    norm += ((fa + 4 * fm + fb) / 6) * (b - a);
    mom += ((fa * a + 4 * fm * m + fb * b) / 6) * (b - a);
  };
  for (let i = 0; i < 4000; i++) add(-1 + i / 4000, -1 + (i + 1) / 4000);
  let prevU = 1;
  for (let i = 1; i <= 40000; i++) {
    const u = Math.exp((Math.log(1e-14) * i) / 40000);
    add(1 - prevU, 1 - u);
    prevU = u;
  }
  const gI = mom / norm;
  ok(Math.abs(2 * Math.PI * norm - 1) < 2e-3 && Math.abs(gI - farAt(5, 0.5).g) < 1e-3, `the g handed to the curve is the droplets' own phase's mean cosine (integrated ${f4(gI)}, norm ${f4(2 * Math.PI * norm)}), the rim's lobe left out of it`);
}
{
  const F = farAt(5, 0.5);
  const g = F.g;
  ok(F.mu === 0.5 && F.a === 0.5 + 0.75 * 0.5 && Math.abs(F.c - 0.75 * (1 - g) * 0.5) < 1e-15 && Math.abs(F.d - (1 - g * g)) < 1e-15 && Math.abs(F.k - 0.5 / Math.PI) < 1e-15 && Math.abs(F.deck - (0.5 + 0.75 * DIFFUSE_MU)) < 1e-15 && Math.abs(F.deckC - 0.75 * (1 - g)) < 1e-15 && F.strength === 1, `the curve's A = 1/2 + 3/4 mu0, C = 3/4 (1 - g) mu0, D = 1 - g^2, the gain mu0/pi, the deck's A' ${f4(F.deck)} and C' 3/4 (1 - g) (mu0 0.5: A ${F.a}, C ${f4(F.c)}, D ${f4(F.d)})`);
  const low = farAt(5, -0.3);
  const lo2 = farAt(5, 0.05);
  ok(low.mu === FAR_MU_LEAST && lo2.mu === FAR_MU_LEAST && FAR_MU_LEAST === 0.1 && low.a === 0.5 + 0.075, "the light's height is held to 0.1 (a sun under 5.7 degrees, or under the horizon at dusk)");
  ok(farAt(5, 0.5, { longShadows: 0, longDiffuse: 1, deckSky: 1 }).k === 0 && farAt(5, 0.5, { longShadows: 0, longDiffuse: 1, deckSky: 1 }).strength === 0, "at the far part's nought the light under decks' gain is nought whatever its own dial says (it moves nothing then)");
  ok(farAt(5, 0.5, { longShadows: 1, longDiffuse: 0, deckSky: 1 }).k === 0 && farAt(5, 0.5, { longShadows: 1, longDiffuse: 1, deckSky: 0 }).deck === 0, "each gain's own dial at nought gives nought");
  ok(farAt(5, 0.5, { longShadows: 7, longDiffuse: 1, deckSky: 1 }).strength === 1 && farAt(5, 0.5, { longShadows: -1, longDiffuse: 1, deckSky: 1 }).strength === 0, 'the strength held to 0 to 1');
  // The frame's writer: the dials into the lanes (the session's uniforms, the light's way as `prepare` writes it before `writeDials`).
  const T = CLOUD_TUNE as Any;
  const keep = { ...T };
  const u = MA.CLOUD_U;
  const lightY = u.light.y;
  u.light.y = 0.42;
  Object.assign(T, { longShadows: 0.7, longDiffuse: 0.6, deckSky: 0.3 });
  MA.writeDials(u);
  const want = farAt(CLOUD_LOOK.droplet, 0.42, { longShadows: 0.7, longDiffuse: 0.6, deckSky: 0.3 });
  ok(u.l4.x === want.strength && u.l5.x === want.a && u.l5.z === want.c && u.l5.w === want.d && u.l7.w === want.k && u.l12.y === want.deck && u.l12.z === want.deckC, `\`writeDials\` writes the far part's numbers into l4.x, l5.xzw, l7.w and l12.yz, each the record's (strength ${u.l4.x}, gain ${f4(u.l7.w)}, deck ${f4(u.l12.y)})`);
  ok(u.l5.y === CLOUD_LOOK.tallness && u.l12.x !== undefined && u.l12.w === CLOUD_LOOK.octaveGain && u.l13.z === 0.5, "the lanes beside them keep their own (the tallness, the octaves' gain), and l13.z is still free");
  const lanes = [...FAR_LANES].sort().join();
  ok(lanes === ['u.l12.y', 'u.l12.z', 'u.l4.x', 'u.l5.w', 'u.l5.x', 'u.l5.z', 'u.l7.w'].sort().join(), `the lean suites leave these seven lanes out of their comparisons with older commits by name (\`FAR_LANES\`: ${lanes})`);
  Object.assign(T, keep);
  u.light.y = lightY;
  MA.writeDials(u);
  ok(T.longShadows === 1 && T.longDiffuse === 1 && T.deckSky === 1, 'every new dial starts on (his answer of 19 December: he compares the wave with the build before directly)');
  ok(CLOUD_TUNE_RANGE.longShadows.join() === '0,1' && CLOUD_TUNE_RANGE.longDiffuse.join() === '0,1' && CLOUD_TUNE_RANGE.deckSky.join() === '0,1', 'each a share, 0 to 1');
  const said = tuneMarch({ longShadows: 'on' });
  ok(said.length === 1 && /longShadows wants a number/.test(said[0]) && T.longShadows === 1, `"On lower clouds" is a number now, its old words said so (${said[0]})`);
}

// ---------------------------------------------------------------- 2. the two-stream curve against the photon counts
/**
 * The two-stream curve itself, T_diff at slant depth `s`, as the march draws it: the difference form (`farDiffuseOf`, the march's own
 * function) at no near depth, the far cloud alone (its near term A + (1 - A) is exactly one for A between a half and two, so this is
 * `(A + (1 - A) e^(-D s)) / (1 + C s) - e^(-s)` to the bit).
 */
const curveOf = (F: { a: number; c: number; d: number }, s: number): number => farDiffuseOf(LIGHT_NUM, F.a, F.c, F.d, 0, s, Math.exp(-s));
{
  // The foundation's own count of a slab that absorbs nothing, black ground, the droplets' own phase at 5 micrometres (spike and Draine),
  // `scratch\clouds-rebuild\foundations\w7\twostream-mc-out.txt` (its second table): T_diff and its standard error, by vertical depth.
  const TAUS = [1, 5, 10, 40, 100, 300];
  const MC: Record<string, [number, number][]> = {
    '0.1': [[0.4633, 7.88e-4], [0.2882, 8.27e-4], [0.2094, 9.1e-4], [0.0828, 8.71e-4], [0.0366, 7.67e-4], [0.0116, 6.18e-4]],
    '0.5': [[0.6975, 7.26e-4], [0.5315, 9.11e-4], [0.3862, 0.0011], [0.1503, 0.0011], [0.0672, 0.001], [0.0246, 8.94e-4]],
    '1': [[0.5829, 7.8e-4], [0.743, 7.98e-4], [0.566, 0.0011], [0.2211, 0.0013], [0.0988, 0.0012], [0.0364, 0.0011]],
  };
  {
    // At no near depth the difference form is the curve as written out, to the bit (over sizes, heights and slant depths).
    let apart = 0;
    for (const d of [5, 20, 50])
      for (const mu of [0.05, 0.1, 0.35, 0.5, 0.7, 1]) {
        const F = farAt(d, mu);
        for (let s = 0; s < 3000; s = s < 0.01 ? s + 0.001 : s * 1.07) {
          const written = (F.a + (1 - F.a) * Math.exp(-(F.d * s))) / (1 + F.c * s) - Math.exp(-s);
          if (!Object.is(curveOf(F, s), Math.max(written, 0))) apart++;
        }
      }
    ok(apart === 0, `at no near depth the difference form is the curve written out, (A + (1 - A) e^(-D s)) / (1 + C s) - e^(-s), to the bit (${apart} apart)`);
  }
  for (const mu of [0.5, 1]) {
    const F = farAt(5, mu);
    const r = TAUS.map((t, i) => curveOf(F, t / mu) / MC[String(mu)][i][0]);
    const bad = r.filter((x, i) => Math.abs(x - 1) > 0.05 + (2 * MC[String(mu)][i][1]) / MC[String(mu)][i][0]);
    ok(bad.length === 0, `mu0 ${mu}: the curve within 5% (and the count's own two errors) of the photon count at vertical depths ${TAUS.join(', ')} (over the count: ${r.map(f3).join(', ')})`);
  }
  {
    // The two-stream's known weak spot (the foundation's failure 14): a sun under 10 degrees reads 15 to 40% over the count, his dial's.
    const F = farAt(5, 0.1);
    const r = TAUS.map((t, i) => curveOf(F, t / 0.1) / MC['0.1'][i][0]);
    ok(r.every((x) => x > 1 && x < 1.45), `mu0 0.1: over the count by ${r.map((x) => `${Math.round((x - 1) * 100)}%`).join(', ')} (the known weak spot, never under it, under 45%)`);
  }
  // Its shape: nought with no depth, the light through never more than all of it, one over the depth deep in.
  let worstTot = 0;
  let worst0 = 0;
  for (const d of [5, 50])
    for (const mu of [0.1, 0.2, 0.35, 0.5, 0.7, 0.85, 1]) {
      const F = farAt(d, mu);
      worst0 = Math.max(worst0, Math.abs(curveOf(F, 0)));
      for (let s = 0.001; s < 5000; s *= 1.05) worstTot = Math.max(worstTot, curveOf(F, s) + Math.exp(-s));
    }
  ok(worst0 < 1e-15 && worstTot <= 1 + 1e-12, `nought at no depth (${worst0.toExponential(1)}) and the light through, scattered and direct, never over all of it (most ${worstTot.toFixed(6)}): delta-Eddington's, which plain Eddington's thin end breaks`);
  const tails = [0.1, 0.5, 1].map((mu) => {
    const F = farAt(5, mu);
    const s = 1e6;
    return (curveOf(F, s) * s * mu * (1 - F.g)) / (2 / 3 + mu);
  });
  ok(tails.every((x) => Math.abs(x - 1) < 1e-4), `deep in, one over the depth: T_diff (1 - g) tau / (2/3 + mu0) -> 1 (${tails.map((x) => x.toFixed(5)).join(', ')}), never exponential`);
}

// ---------------------------------------------------------------- 3. the difference form
{
  const o = LIGHT_NUM;
  const at = (mu: number, tl: number, G: number): number => {
    const F = farAt(5, mu);
    return farDiffuseOf(o, F.a, F.c, F.d, tl, G, Math.exp(-G));
  };
  const s35 = Math.sin((35 * Math.PI) / 180);
  const s60 = Math.sin((60 * Math.PI) / 180);
  // The foundation's section 2 table (the difference form, delta-Eddington at the fit's g; the checker's script agreeing to 3 decimals).
  const table: [number, number, number, number][] = [
    [s35, 22.2, 3.5, 0.329], [s35, 50, 3.5, 0.196], [s35, 0.5, 3.5, 0.721], [0.5, 0.5, 40, 0.259], [0.5, 6, 40, 0.236], [0.5, 30, 40, 0.171],
    [0.5, 1, 150, 0.089], [0.5, 15, 150, 0.082], [s60, 2, 0.3, 0.213], [0.7, 10, 0, 0],
  ];
  const got = table.map(([mu, tl, G]) => at(mu, tl, G));
  ok(table.every(([, , , w], i) => Math.abs(got[i] - w) < 6e-4), `the foundation's table, to its third decimal: ${got.map(f3).join(', ')}`);
  // The reference's photon count in its own geometry (a slab, the point at its bottom, 2,000,000 paths a point: `w7-reference.md`'s
  // table, L1 behind a storm and L2b under a thick deck, a 30-degree sun), the down-flux first scattered past the reach over mu0.
  const mc: [string, number, number, number, number][] = [
    ['L1 heart2', 41.6, 11.9, 0.206, 0.02], ['L1 shade2', 52.4, 12.0, 0.181, 0.03], ['L1 shade1', 60.7, 171, 0.057, 0.04], ['L2b shade1', 55.6, 4.9, 0.192, 0.03], ['L2b shade2', 61.3, 4.5, 0.178, 0.03],
  ];
  const r = mc.map(([, tl, G, w]) => at(0.5, tl, G) / w);
  ok(mc.every(([, , , , e], i) => Math.abs(r[i] - 1) < e + 0.05), `the reference's photon count at its points within its own error and 5% (${mc.map(([n], i) => `${n} ${f3(r[i])}`).join(', ')})`);
  // The handoff's form (the light through the far cloud alone, no near cloud) at the same points, 2.4 to 4 times the count deep in.
  const hand = mc.map(([, , G, w]) => curveOf(farAt(5, 0.5), G) / w);
  ok([0, 1, 3, 4].every((i) => hand[i] > 2.3), `the handoff's form, which counts no near cloud, reads ${hand.map((x) => f3(x)).join(', ')} times the count there (the difference form's reason)`);
  // Nought where nothing lies past the reach, to the bit; falls with the near depth; never over the far cloud's own light; never under
  // nought (a grid over sizes, heights, far and near depths).
  let rises = 0;
  let overs = 0;
  let unders = 0;
  let zeros = 0;
  for (const d of [5, 20, 50])
    for (const mu of [0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 1]) {
      const F = farAt(d, mu);
      for (const tl of [0, 0.3, 1, 5, 20, 80]) if (farDiffuseOf(o, F.a, F.c, F.d, tl, 0, 1) !== 0) zeros++;
      for (const G of [0.01, 0.1, 0.3, 1, 3, 10, 40, 150, 500]) {
        let prev = Infinity;
        for (let x = 0; x <= 200; x += x < 2 ? 0.02 : x < 20 ? 0.2 : 2) {
          const v = farDiffuseOf(o, F.a, F.c, F.d, x, G, Math.exp(-G));
          if (v > prev + 1e-12) rises++;
          if (v > curveOf(F, G) + 1e-12) overs++;
          if (v < 0) unders++;
          prev = v;
        }
      }
    }
  ok(zeros === 0 && rises === 0 && overs === 0 && unders === 0, `nought to the bit with no far cloud (${zeros} apart), falling as the near depth grows (${rises} rises), never over the far cloud's own scattered light (${overs}), never under nought (${unders})`);
  // The deck's sky light: under a deck (no cloud of the sample's own above it, `least` nought, `above` one), today's sky light plus the
  // deck's is the light a slab lets through from a whole sky, against the foundation's count for diffuse light coming in (T_tot).
  const MCD = [0.8633, 0.6038, 0.4442, 0.1745, 0.0782, 0.0271];
  const F = farAt(5, 0.5);
  const dr = [1, 5, 10, 40, 100, 300].map((t, i) => {
    const sky = skyLightOf(o, t, 1, 0);
    return (sky + deckSkyOf(o, F.deck, F.deckC * t, 1, 0, sky)) / MCD[i];
  });
  ok(dr.every((x, i) => Math.abs(x - 1) < (i === 0 ? 0.1 : 0.05)), `a deck's covered sky plus its underside's light against the count for light from the whole sky, vertical depths 1 to 300: ${dr.map(f3).join(', ')} (its thinnest 8% over, today's cover share and the stand-in's)`);
  const none = [0, 0.5, 2].map((dz) => {
    const sky = skyLightOf(o, dz, 1, 0.08);
    return deckSkyOf(o, F.deck, 0, Math.exp(-dz), 0.08, sky);
  });
  ok(none.every((x) => x >= 0 && x < 1e-15), `no deck over the sample, no deck's light (${none.map((x) => x.toExponential(1)).join(', ')})`);
  // Its form as written: today's sky light is `least + (1 - least) u v` (u the sample's own column's share, v the deck's); the deck's
  // light is `(1 - least) u (1 - v)` of it, lit by the light it passes, `gain / (1 + C' tauD)`.
  let worstForm = 0;
  for (const least of [0, 0.08, 0.3])
    for (const dz of [0, 0.4, 2])
      for (const tD of [0.2, 3, 30]) {
        const sky = skyLightOf(o, dz + tD, 1, least);
        const u = Math.exp(-dz);
        const want = (F.deck * (1 - least) * u * (1 - Math.exp(-tD))) / (1 + F.deckC * tD);
        worstForm = Math.max(worstForm, Math.abs(deckSkyOf(o, F.deck, F.deckC * tD, u, least, sky) - want));
      }
  ok(worstForm < 1e-12, `the deck's light is (1 - least) u (1 - v) of today's sky light, times gain / (1 + C' tauD), at every least sky light, own column and deck (worst ${worstForm.toExponential(1)})`);
}

// ---------------------------------------------------------------- the runners of the march's own lines
/** The march's graph maker's code (comments out), from a text of `cloudMarch.ts`. */
const graphCode = (text: string): string => {
  const at = text.indexOf('export function marchGraph(');
  return text.slice(at, text.indexOf('\n}\n', at)).replace(/\/\/[^\n]*/g, '');
};
/** From the one place `a` stands to the first `b` after it, both kept. */
const sliceOf = (code: string, a: string, b: string): string => {
  const i = code.indexOf(a);
  if (i < 0 || code.indexOf(a, i + 1) >= 0) throw new Error(`${i < 0 ? 'no' : 'more than one'} ${JSON.stringify(a)}`);
  const j = code.indexOf(b, i);
  if (j < 0) throw new Error(`no ${JSON.stringify(b)} after ${JSON.stringify(a)}`);
  return code.slice(i, j + b.length);
};
/** The lines' type words taken out (plain stripping, as node does for a file). */
const plain = (t: string): string =>
  t.replace(/\): Any =>/g, ') =>').replace(/: Any\[\] \| null/g, '').replace(/: Any\[\]/g, '').replace(/: Any\b/g, '').replace(/: number\b/g, '').replace(/: string\b/g, '').replace(/ as Any\b/g, '');
/** A module-level function's body (from its first line's brace to its closing one), of a text of `cloudMarch.ts`. */
const bodyOf = (text: string, head: string): string => {
  const at = text.indexOf(head);
  if (at < 0) throw new Error(`no ${head}`);
  const open = text.indexOf('{\n', at) + 1;
  return text.slice(open, text.indexOf('\n}\n', open));
};

/** One arithmetic's makers (the walk's, and the light lines' exp, sqrt, fract, dot) and the march's own operations over them. */
interface Kit {
  single: boolean;
  m: Record<string, Any>;
  LN: LightOps<Nd>;
  SN: Any;
  JN: Any;
}
/** A single float `v` (over nought) moved `by` last places (a card's exp within WGSL's own bound: it need not give one at nought). */
const lastPlaces = (v: number, by: number): number => {
  const f = new Float32Array([v]);
  new Int32Array(f.buffer)[0] += by;
  return f[0];
};
/** A kit: the walk's makers in single floats or doubles, its exp a card's `expBy` last places off (nought: the arithmetic's own). */
const kitOf = (single: boolean, expBy: number): Kit => {
  const base = standInMakers(single) as Record<string, Any>;
  const lift = (a: Nd | number): Nd => (typeof a === 'number' ? new Nd([a], single) : a);
  const each = (fn: (a: number) => number) => (a: Nd | number): Nd => new Nd(lift(a).n.map(fn), single);
  const m: Record<string, Any> = {
    ...base,
    exp: each(expBy === 0 ? Math.exp : (x) => lastPlaces(Math.exp(x), expBy)),
    sqrt: each(Math.sqrt),
    fract: each((x) => x - Math.floor(x)),
    dot: (a: Nd, b: Nd): Nd => {
      let s = new Nd([0], single);
      for (let i = 0; i < a.n.length; i++) s = s.add(a.part(i).mul(b.part(i)));
      return s;
    },
  };
  // A branch with its chain (`If(...).ElseIf(...)`), as the bake's read writes it.
  m.If = (c: Nd, body: () => void): Any => {
    let done = false;
    if (c.n[0]) {
      body();
      done = true;
    }
    const chain = {
      ElseIf: (c2: Nd, b2: () => void): Any => {
        if (!done && c2.n[0]) {
          b2();
          done = true;
        }
        return chain;
      },
      Else: (b3: () => void): void => {
        if (!done) b3();
      },
    };
    return chain;
  };
  const LN = new Function('float', 'max', 'exp', 'sqrt', 'mix', `return ${marchLiteralOf('LIGHT_NODE')};`)(m.float, m.max, m.exp, m.sqrt, m.mix) as LightOps<Nd>;
  const SN = new Function('float', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', `return ${marchLiteralOf('SHAPE_NODE')};`)(m.float, m.min, m.max, m.pow, m.clamp, m.smoothstep, m.mix);
  const JN = KITS.find((k) => k.single === single)!.jn;
  return { single, m, LN, SN, JN };
};
const kits: Kit[] = [true, false].map((single) => kitOf(single, 0));
/** Single floats with a card's exp, a last place over and under (section 5's starts). */
const CARD_KITS: Kit[] = [1, -1].map((by) => kitOf(true, by));
const N = (k: Kit, v: number[]): Nd => new Nd(v, k.single);
const V4 = (k: Kit, v: { x: number; y: number; z: number; w: number }): Nd => N(k, [v.x, v.y, v.z, v.w]);

// ---- the bake's read (`bakeReadNodes`), today's and the base's
const READ_NAMES = ['T', 'B', 'p', 'y', 'long', 'float', 'max', 'abs', 'BAKE_WINDOW', 'BAKE_GRIDS', 'bakePartOf', 'JUMP_NODE', 'BAKE_R', 'vec3', 'vec4', 'bakeAcross', 'If', 'select'];
const readOf = (text: string, head: string): ((...a: unknown[]) => Any) => new Function(...READ_NAMES, plain(bodyOf(text, head))) as (...a: unknown[]) => Any;
const READ_NOW = readOf(MARCH_TEXT, 'function bakeReadNodes(');
const READ_BASE = baseText ? readOf(baseText, 'function bakeReadNodes(') : null;
const acrossOf = (k: Kit): ((nx: Nd, nz: Nd, b: Nd) => Nd) => new Function('vec2', 'BAKE_N', 'nx', 'nz', 'b', plain(bodyOf(MARCH_TEXT, 'function bakeAcross('))).bind(null, k.m.vec2, BAKE_N) as Any;
const WINDOW = BAKE_N / 2 - 1.5;
ok(/const BAKE_WINDOW = BAKE_N \/ 2 - 1\.5;/.test(MARCH_TEXT), "the read's window as the march holds it");

// ---- the lit sample's light, from the bake read to the source
const LIT_NAMES = ['v', 'bakeReadNodes', 'BKT', 'BK', 'p', 'y', 'tau', 'max', 'fract', 'd', 'floor', 'PROFILE_DIM_STEPS', 'octaveFallsOf', 'LIGHT_NODE', 'look', 'L13', 'mix', 'float', 'depthGlowOf', 'SHAPE_NODE', 'plookL', 'cL', 'vec3', 'tables', 'octavesWith', 'n', 'phS', 'phS2', 'phM', 'L11', 'dot', 'exp', 'select', 'L4', 'L5', 'L7', 'farDiffuseOf', 'depthLightOf', 'PL4', 'tauN', 'Ldir', 'skyLightOf', 'bakeOpenNodes', 'face', 'L8', 'L12', 'deckSkyOf', 'ambUp', 'ambSun', 'ambientShareOf', 'msCamL', 'ambientDepthOf', 'bounce', 'L2', 'min'];
const LIT_NOW_TEXT = plain(sliceOf(graphCode(MARCH_TEXT), 'const bk = v.bake > 0 ? bakeReadNodes(BKT, BK, p, y) : null;', ".toVar('swgCloudS');"));
const LIT_NOW = new Function(...LIT_NAMES, `${LIT_NOW_TEXT}\nreturn { S, sky, sky0, Ls, LsF, underDecks, top0: tops && tops[0], top1: tops && tops[1], top2: tops && tops[2] };`) as (...a: unknown[]) => Any;
const LIT_BASE = baseText ? (new Function(...LIT_NAMES, `${plain(sliceOf(graphCode(baseText), 'if (v.bake > 0) tau.addAssign(bakeReadNodes(BKT, BK, p, y, v.long));', ".toVar('swgCloudS');"))}\nreturn { S, sky, Ls };`) as (...a: unknown[]) => Any) : null;
/** Wave 7's lit sample's lines out of git at its commit (no cap), run as today's are. */
const LIT_W7 = w7Text ? (new Function(...LIT_NAMES, `${plain(sliceOf(graphCode(w7Text), 'const bk = v.bake > 0 ? bakeReadNodes(BKT, BK, p, y) : null;', ".toVar('swgCloudS');"))}\nreturn { S, sky, sky0, Ls, LsF, underDecks };`) as (...a: unknown[]) => Any) : null;
const LOOK_OF = new Function('L2', 'L3', 'L12', 'L13', `${sliceOf(graphCode(MARCH_TEXT), 'const look = {', '};')} return look;`) as (...a: Nd[]) => LightLook<Nd>;
const PLOOK_OF = new Function('P', plain(bodyOf(MARCH_TEXT, 'function profileLookNodes('))) as (P: Any) => Any;

/** One lit sample's numbers (the case), every one a plain number, made into a kit's nodes at the call. */
interface LitCase {
  tau0: number;
  R: number;
  G: number;
  O: number;
  tauN: number;
  d: [number, number, number, number];
  cL: number;
  y: number;
  bodies: number[][];
  amb: number[][];
  msCam: number;
  openness: number;
}
const litCase = (): LitCase => {
  const tau0 = rnd() * 3;
  const R = pick([0, 0, rnd() * 2, rnd() * 40]);
  return {
    tau0,
    R,
    G: pick([0, rnd() * 0.5, rnd() * 5, rnd() * 200]),
    O: pick([0, rnd() * 3, rnd() * 40]),
    tauN: rnd() * (tau0 + R),
    d: [rnd(), Math.floor(rnd() * 1024) + rnd() * 0.999, pick([0, rnd() * 4]), Math.floor(rnd() * 4)],
    cL: rnd() * 2 - 1,
    y: 300 + rnd() * 12000,
    bodies: [0, 1, 2].map((b) => [b === 2 ? 0.02 * rnd() : 2 + rnd() * 20, 1.5 + rnd() * 15, 1 + rnd() * 12, rnd() * 2 - 0.3]),
    amb: [0, 1, 2].map(() => [rnd() * 0.4, rnd() * 0.5, rnd() * 0.7]),
    msCam: 0.01 + rnd() * 0.2,
    openness: pick([0, 1, 1, 2.5]),
  };
};
/** The frame's lanes as the game writes them for a set of the new dials and a light's height (`writeDials` and its kin). */
const lanesFor = (dials: { longShadows: number; longDiffuse: number; deckSky: number }, lightY: number): Record<string, { x: number; y: number; z: number; w: number }> => {
  const T = CLOUD_TUNE as Any;
  const keep = { longShadows: T.longShadows, longDiffuse: T.longDiffuse, deckSky: T.deckSky };
  const u = MA.CLOUD_U;
  const was = u.light.y;
  u.light.y = lightY;
  Object.assign(T, dials);
  MA.writeDials(u);
  MA.writeProfileDials(u);
  MA.EVOLVE_IN[0] = 0;
  MA.EVOLVE_IN[1] = lightY;
  MA.writeEvolveKept(u);
  // (The rim's share now at a sun over 15 degrees is the dial's own, `writeRimNow`'s: the phases are the same for both lines alike.)
  u.l7.x = CLOUD_LOOK.rim;
  const out: Record<string, { x: number; y: number; z: number; w: number }> = {};
  for (const k of ['l2', 'l3', 'l4', 'l5', 'l7', 'l8', 'l11', 'l12', 'l13', 'pl0', 'pl2', 'pl3', 'pl4'] as const) {
    const v = (u as Any)[k];
    out[k] = { x: v.x, y: v.y, z: v.z, w: v.w };
  }
  Object.assign(T, keep);
  u.light.y = was;
  MA.writeDials(u);
  return out;
};
/** The stand-in air's transmittance at the ground, a channel (its fall with height and its rise with the way's height in `runLit`). */
const AIR_TA = [0.62, 0.55, 0.4];
/** Run a lit sample's lines (today's or the base's) in a kit, at its lanes; answers what they return, their parts as numbers. */
const runLit = (fn: (...a: unknown[]) => Any, k: Kit, c: LitCase, lanes: Record<string, { x: number; y: number; z: number; w: number }>, bake: number, over: Partial<Record<string, number[]>> = {}): Record<string, number[] | null> => {
  const L = (name: string): Nd => (over[name] ? N(k, over[name]!) : V4(k, lanes[name]));
  const L2 = L('l2');
  const L3 = L('l3');
  const L4 = L('l4');
  const L5 = L('l5');
  const L7 = L('l7');
  const L8 = L('l8');
  const L11 = L('l11');
  const L12 = L('l12');
  const L13 = L('l13');
  const look = LOOK_OF(L2, L3, L12, L13);
  const plookL = PLOOK_OF({ pl0: L('pl0'), pl2: L('pl2'), pl3: L('pl3'), pl4: L('pl4') });
  const PL4 = L('pl4');
  const cL = N(k, [c.cL]);
  const phase = (cos: number): Nd[] => rayPhasesOf(k.LN, look, N(k, [cos]), L7.x, L7.y, [0, 0, 0, 0] as Any).map((v: Nd) => k.m.float(v));
  const dirs = c.bodies.map((b) => N(k, [0.3, b[3], 0.2]));
  const n = { sunDir: dirs[0], sunTop: N(k, c.bodies[0].slice(0, 3)), sun2Dir: dirs[1], sun2Top: N(k, c.bodies[1].slice(0, 3)), moonDir: dirs[2], moonTop: N(k, c.bodies[2].slice(0, 3)) };
  const tables = {
    transmittanceAt: (h: Nd, dy: Nd): Nd => N(k, AIR_TA).add(dy.mul(0.3)).sub(h.mul(0.01)),
    multiScatterAt: (h: Nd, dy: Nd): Nd => N(k, [0.05, 0.07, 0.11]).add(dy.mul(0.02)).add(h.mul(0.003)),
  };
  const read = (...a: unknown[]): Any => {
    if (a.length === 5) return a[4] ? N(k, [c.R]).add(N(k, [c.G])).toVar() : N(k, [c.R]).toVar();
    return { r: N(k, [c.R]).toVar(), g: N(k, [c.G]).toVar() };
  };
  const open = (): Nd => N(k, [c.O]).toVar();
  const tau = N(k, [c.tau0]).toVar();
  const r = fn(
    { bake, long: false }, read, null, { bk3: N(k, [0, 150000, c.openness, 1]) }, N(k, [10, 20, 30]), N(k, [c.y]), tau, k.m.max, k.m.fract, N(k, c.d), k.m.floor, PROFILE_DIM_STEPS, octaveFallsOf, k.LN, look, L13, k.m.mix, k.m.float, depthGlowOf, k.SN, plookL, cL, k.m.vec3, tables, octavesWith, n, phase(c.cL), phase(c.cL * 0.98), phase(-c.cL), L11, k.m.dot, k.m.exp, k.m.select,
    L4, L5, L7, farDiffuseOf, depthLightOf, PL4, N(k, [c.tauN]), N(k, [0.3, c.bodies[0][3], 0.2]), skyLightOf, open, null, L8, L12, deckSkyOf, N(k, c.amb[0]), N(k, c.amb[1]), ambientShareOf, N(k, [c.msCam]), ambientDepthOf, N(k, c.amb[2]), L2, k.m.min,
  );
  const out: Record<string, number[] | null> = {};
  for (const [key, v] of Object.entries(r)) out[key] = v === null || v === undefined ? null : (v as Nd).n.slice();
  return out;
};

/**
 * The light under decks a lit sample's lines should give at a case and its lanes, worked apart from them in doubles with the game's own
 * functions over plain numbers (`LIGHT_NUM`, `SHAPE_NUM`): the octaves' falls and each body's phases (the sun's at the case's cosine, the
 * second sun's at 0.98 of it, the moon's at its turn, as `runLit` hands them), the glow by depth, the depth light and the curve. Each
 * body's light is its top times the stand-in air's transmittance at the sample's height along its way (never the lines' own `tops`). The
 * suns' light toward white by `sunNeutral` (l11.y), the moon's times `moonLight` (l11.w). `uncapped` is wave 7's (every body times the
 * gain kd); `capped` wave 7a's (each body's gain held to (1 - e^(-sG)) times the depth light times its octaves, what the far cloud took
 * from its direct light); `bind` says which bodies' gains the cap held; `direct` is the bodies' direct light with clear air sunward
 * (the beam at G 0, Ls times dl), the cap's own bound.
 */
const underWant = (c: LitCase, lanes: Record<string, { x: number; y: number; z: number; w: number }>): { uncapped: number[]; capped: number[]; bind: boolean[]; direct: number[] } => {
  const k = kits[1];
  const L = (name: string): Nd => V4(k, lanes[name]);
  const lookNd = LOOK_OF(L('l2'), L('l3'), L('l12'), L('l13')) as unknown as Record<string, Nd>;
  const look = Object.fromEntries(Object.entries(lookNd).map(([key, v]) => [key, v.n[0]])) as unknown as LightLook<number>;
  const plookNd = PLOOK_OF({ pl0: L('pl0'), pl2: L('pl2'), pl3: L('pl3'), pl4: L('pl4') }) as Record<string, Nd>;
  const plook = Object.fromEntries(Object.entries(plookNd).map(([key, v]) => [key, v.n[0]])) as unknown as ProfileLook<number>;
  const o = LIGHT_NUM;
  const l = lanes;
  const tau = c.tau0 + c.R;
  const dY = c.d[1] - Math.floor(c.d[1]);
  const dimP = Math.floor(c.d[1]) * (1 / PROFILE_DIM_STEPS);
  const falls = octaveFallsOf(o, look, tau, [0, 0, 0, 0], o.mix(l.l13.y, 1, dY));
  const glowP = depthGlowOf(SHAPE_NUM, plook, dimP, dY, tau, c.cL);
  const dl = depthLightOf(o, look, l.l7.z * l.pl4.w, c.tauN, c.cL);
  const sG = c.G * l.l4.x;
  const eG = Math.exp(-sG);
  const kd = farDiffuseOf(o, l.l5.x, l.l5.z, l.l5.w, tau, sG, eG) * l.l7.w;
  const hKm = Math.max(c.y * 0.001, 0.001);
  const cosOf = [c.cL, c.cL * 0.98, -c.cL];
  const t: number[][] = [];
  const oct: number[] = [];
  for (let b = 0; b < 3; b++) {
    const ph = rayPhasesOf(o, look, cosOf[b], l.l7.x, l.l7.y, [0, 0, 0, 0]);
    oct.push(octavesWith(o, falls, ph) + glowP * ph[1]);
    t.push(AIR_TA.map((a, i) => c.bodies[b][i] * (a + c.bodies[b][3] * 0.3 - hKm * 0.01)));
  }
  const gains = oct.map((ob) => Math.min(kd, (1 - eG) * dl * ob));
  const toWhite = (v: number[]): number[] => {
    const lum = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    return v.map((x) => x * (1 - l.l11.y) + lum * l.l11.y);
  };
  const lightWith = (g: readonly number[]): number[] => {
    const s = toWhite([0, 1, 2].map((i) => t[0][i] * g[0] + t[1][i] * g[1]));
    return s.map((x, i) => x + t[2][i] * l.l11.w * g[2]);
  };
  return { uncapped: lightWith([kd, kd, kd]), capped: lightWith(gains), bind: gains.map((g) => g < kd), direct: lightWith(oct.map((ob) => ob * dl)) };
};

// ---------------------------------------------------------------- 4. the bake's read split
const trace: number[] = [];
{
  // A grid of samples: inside the near grid (and so the far one), inside the far grid alone, past both; low, high, past the grids' top.
  const pts: [number, number, number][] = [];
  for (const r of [0, 4000, 14000, 15600, 20000, 45000, 62000, 63600, 70000])
    for (const a of [0.3, 1.9, 4.1])
      for (const y of [-200, 900, 5200, 12900, 14500]) pts.push([r * Math.cos(a), y, r * Math.sin(a)]);
  let apart = 0;
  let sums = 0;
  let farZero = 0;
  let nearG = 0;
  let farOnly = 0;
  for (const k of kits) {
    const B = { bk0: N(k, [130, -70, 17, 230]), bk1: N(k, [-400, 260, 40, 129]), bk2: N(k, [600, 125, 500, 13600]), bk3: N(k, [0, 150000, 1, 1]) };
    // The bake's picture: each tap a vec4 of its place, distinct a channel (the read's choice of channel and its sum both show).
    const T = { sample: (uv: Nd) => ({ level: () => N(k, [1 + uv.n[0] * 3 + uv.n[2], 2 + uv.n[1] * 5 + uv.n[2] * 2, 3 + uv.n[0] * 7 + uv.n[2] * 3, 4 + (uv.n[0] + uv.n[1] + uv.n[2]) * 11]) }) };
    const across = acrossOf(k);
    const call = (fn: (...a: unknown[]) => Any, p: [number, number, number], long: boolean | undefined): Any =>
      fn(T, B, N(k, p), N(k, [p[1]]), long, k.m.float, k.m.max, k.m.abs, WINDOW, BAKE_GRIDS, bakePartOf, k.JN, BAKE_R, k.m.vec3, k.m.vec4, across, k.m.If, k.m.select);
    for (const p of pts) {
      const now = call(READ_NOW, p, undefined);
      const r = (now.r as Nd).n[0];
      const g = (now.g as Nd).n[0];
      const sum = (now.r as Nd).add(now.g as Nd).n[0];
      trace.push(r, g, sum);
      const fx = (p[0] - B.bk1.n[0]) / B.bk2.n[2];
      const fz = (p[2] - B.bk1.n[1]) / B.bk2.n[2];
      const nx = (p[0] - B.bk0.n[0]) / B.bk2.n[1];
      const nz = (p[2] - B.bk0.n[1]) / B.bk2.n[1];
      const inFar = Math.max(Math.abs(fx + 0.5), Math.abs(fz + 0.5)) < WINDOW;
      const inNear = Math.max(Math.abs(nx + 0.5), Math.abs(nz + 0.5)) < WINDOW;
      if (!inFar && g !== 0) farZero++;
      if (inNear && inFar) nearG++;
      if (!inNear && inFar) farOnly++;
      if (READ_BASE) {
        const plainR = (call(READ_BASE, p, false) as Nd).n[0];
        const longR = (call(READ_BASE, p, true) as Nd).n[0];
        if (!Object.is(plainR, r)) apart++;
        if (!Object.is(longR, sum)) sums++;
      }
    }
  }
  ok(nearG > 0 && farOnly > 0 && farZero === 0, `the read's samples stand in both grids (${nearG}), in the far grid alone (${farOnly}) and past both, where G is nought (${farZero} not)`);
  if (READ_BASE) ok(apart === 0 && sums === 0, `R alone is the build before's read to the bit, and R + G its long shadows' read to the bit, in doubles and single floats (${apart} and ${sums} apart over ${pts.length * 2} samples)`);
  const reads = bodyOf(MARCH_TEXT, 'function bakeReadNodes(');
  ok((reads.match(/T\.sample\(/g) ?? []).length === 3 && /outG\.assign\(vec4\(T\.sample\(uvF\)\.level\(0\)\)\.w\);/.test(reads) && /outG\.assign\(t\.w\);/.test(reads), "G is born where it is read: the far grid's own tap's fourth channel, and in the near grid's branch one filtered tap of the far grid's (the long shadows' tap, in every bake program now)");
}

// ---------------------------------------------------------------- 5. the lit sample's light
{
  const cases = Array.from({ length: 160 }, litCase);
  const OFF = { longShadows: 0, longDiffuse: 0, deckSky: 0 };
  const lightYs = [0.5, 0.17, 0.85, -0.05];
  let apartOff = 0;
  let apartSky = 0;
  let apartPlain = 0;
  let apartL4 = 0;
  let apartDeck = 0;
  let apartDiff = 0;
  let noFar = 0;
  let startsRun = 0;
  let deckAbove = 0;
  let beam = 0;
  let underBad = 0;
  let deckOn = 0;
  let underOn = 0;
  let worstUnder = 0;
  let worstHalf = 0;
  let worstDeck = 0;
  for (const k of kits) {
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const ly = lightYs[i % lightYs.length];
      const off = lanesFor(OFF, ly);
      const now = runLit(LIT_NOW, k, c, off, 3);
      trace.push(...now.S!, ...now.sky!);
      if (LIT_BASE) {
        const base = runLit(LIT_BASE, k, c, off, 3);
        if (!same(now.S!, base.S!)) apartOff++;
        if (!same(now.sky!, base.sky!)) apartSky++;
      }
      // Today's program (no bake): its lines read none of the new lanes, so at the dials' starts it is the build before's to the bit.
      const plainNow = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1 }, ly), 0);
      if (plainNow.underDecks !== null || !same(plainNow.LsF!, plainNow.Ls!) || !same(plainNow.sky!, plainNow.sky0!)) apartPlain++;
      if (LIT_BASE) {
        const plainBase = runLit(LIT_BASE, k, c, off, 0);
        if (!same(plainNow.S!, plainBase.S!)) apartPlain++;
      }
      // "On lower clouds" at nought: the light under decks moves nothing, to the bit (its gain nought by the writer, the choice by it).
      const s0a = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0, longDiffuse: 1, deckSky: 1 }, ly), 3);
      const s0b = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0, longDiffuse: 0, deckSky: 1 }, ly), 3);
      if (!same(s0a.S!, s0b.S!) || !same(s0a.LsF!, s0a.Ls!)) apartL4++;
      // `deckSky` at nought: the sky's light is today's, whatever the rest.
      const d0 = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, ly), 3);
      if (!same(d0.sky!, d0.sky0!)) apartDeck++;
      // `longDiffuse` at nought: nothing of the curve reaches the light (its numbers scrambled, the answer the same to the bit).
      const ldLanes = lanesFor({ longShadows: 1, longDiffuse: 0, deckSky: 1 }, ly);
      const ld0 = runLit(LIT_NOW, k, c, ldLanes, 3);
      const ld0b = runLit(LIT_NOW, k, c, ldLanes, 3, { l5: [0.9, ldLanes.l5.y, 0.37, 0.11] });
      if (!same(ld0.S!, ld0b.S!)) apartDiff++;
      // At the starts: where nothing lies past the reach the far part changes nothing, and where no deck stands over the sample (O
      // nought, or the openness) neither does the deck's light, to the bit with every dial on: each term is chosen away by its own
      // depth's nought, never left to a product by e^(-0) or to a cover worked from today's sky light. Held against every dial at nought
      // (the build before's, above) in this arithmetic and, in single floats, in two more whose exp is a card's (a last place over, and
      // under: WGSL's exp need not give one at nought), where either would show.
      const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, ly);
      const starts = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1 }, ly);
      for (const kk of k.single ? [k, ...CARD_KITS] : [k]) {
        for (const [cc, lanes] of [[{ ...c, G: 0 }, on], [{ ...c, G: 0, O: 0 }, starts], [{ ...c, G: 0, openness: 0 }, starts]] as [LitCase, typeof on][]) {
          const r0 = runLit(LIT_NOW, kk, cc, lanes, 3);
          const r00 = runLit(LIT_NOW, kk, cc, off, 3);
          if (!same(r0.S!, r00.S!) || !same(r0.sky!, r00.sky!) || !same(r0.LsF!, r00.Ls!)) noFar++;
          startsRun++;
        }
      }
      // The direct beam is today's times e^(-sG) on the plain depth, exactly.
      const r1 = runLit(LIT_NOW, k, c, on, 3);
      const eG = k.m.exp(N(k, [c.G]).mul(N(k, [on.l4.x])).mul(-1));
      if (!same(r1.LsF!, N(k, r1.Ls!).mul(eG).n)) beam++;
      // The light under decks: the bodies' light times the gain times the difference form (run apart from the lines, the same functions).
      if (r1.underDecks) {
        const F = farLightInto({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, fitAt(CLOUD_LOOK.droplet), { y: ly }, { ...FAR_LIGHT });
        const kd = farDiffuseOf(LIGHT_NUM, F.a, F.c, F.d, c.tau0 + c.R, c.G, Math.exp(-c.G)) * F.k;
        const sumU = r1.underDecks.reduce((a, b) => a + b, 0);
        // (Where the curve's light is a sliver, under a millionth, single floats may round it to nought: neither way is wrong there.)
        if (kd === 0 ? sumU !== 0 : kd > 1e-6 && !(sumU > 0)) underBad++;
        if (sumU > 0) underOn++;
        worstUnder = Math.max(worstUnder, kd);
      }
      const dk = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1 }, ly), 3);
      if (c.O > 0 && c.openness > 0 && dk.sky![0] > dk.sky0![0]) deckOn++;
      // At half the strength, in doubles: the light under decks is the bodies' light (both suns toward white, the moon times
      // `moonLight`) times the gain times the curve on the strength-scaled G, each body's gain held to what the far cloud took from its
      // direct light (wave 7a's cap, `underWant`, worked apart from the lines), and it reaches the source beside the sky's light alone,
      // times the albedo (never the depth light or the sky's share).
      if (!k.single) {
        const half = lanesFor({ longShadows: 0.5, longDiffuse: 1, deckSky: 0 }, ly);
        const h1 = runLit(LIT_NOW, k, c, half, 3);
        const h0 = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0.5, longDiffuse: 0, deckSky: 0 }, ly), 3);
        // (Each body's light worked from the case, its top times the stand-in air's transmittance at the sample's height along its own
        // way, never taken from the lines' own: a sunset's reddening by the air must reach the light under decks too.)
        const want = underWant(c, half).capped;
        const errU = Math.max(...want.map((w, i) => Math.abs(h1.underDecks![i] - w) / Math.max(1e-30, Math.abs(w))));
        const errS = Math.max(...[0, 1, 2].map((i) => Math.abs(h1.S![i] - h0.S![i] - h1.underDecks![i] * half.l2.w) / Math.max(1e-12, Math.abs(h1.S![i]))));
        worstHalf = Math.max(worstHalf, Number.isFinite(errU) ? errU : 1, errS);
        // The deck's light over today's sky light: the sample's own column's share e^(-above d.z), the deck's depth from O times the
        // openness, today's sky light itself (in doubles, the same functions), at "skyAbove"'s start and, every other case, at 0.6 (so
        // the own column's share is seen to take it).
        const dl = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1 }, ly);
        const above = i % 2 === 0 ? dl.l8.x : 0.6;
        const dka = runLit(LIT_NOW, k, c, dl, 3, { l8: [above, dl.l8.y, dl.l8.z, dl.l8.w] });
        const wantD = deckSkyOf(LIGHT_NUM, dl.l12.y, dl.l12.z * c.openness * c.O, Math.exp(-(c.d[2] * above)), dl.l8.z, dka.sky0![0]);
        worstDeck = Math.max(worstDeck, Math.abs(dka.sky![0] - dka.sky0![0] - wantD) / Math.max(1e-12, dka.sky![0]));
        if (above !== dl.l8.x && c.d[2] > 0 && c.O > 0 && c.openness > 0) deckAbove++;
      }
    }
  }
  if (LIT_BASE) ok(apartOff === 0 && apartSky === 0, `every dial at nought: the lit sample's source and sky light are the build before's to the bit, in doubles and single floats (${apartOff} and ${apartSky} apart over ${cases.length * 2})`);
  ok(apartPlain === 0, `today's program (no bake) at the dials' starts: the build before's lines to the bit, nothing of the far part in it (${apartPlain} apart)`);
  ok(apartL4 === 0, `"On lower clouds" at nought: the light under decks moves nothing and the beam is today's, to the bit (${apartL4} apart)`);
  ok(apartDeck === 0 && apartDiff === 0, `"A deck's underside" at nought leaves the sky's light today's, and "Light under decks" at nought leaves the curve out, to the bit (${apartDeck}, ${apartDiff} apart)`);
  ok(noFar === 0 && startsRun === cases.length * 3 * (1 + CARD_KITS.length + 1), `at the starts, with nothing past the reach the far part changes nothing, and with no deck over the sample neither does the deck's light: every dial at nought's source, sky light and beam to the bit, in doubles, single floats and single floats with a card's exp a last place over and under (${noFar} apart over ${startsRun})`);
  ok(beam === 0 && underBad === 0 && underOn > 0 && deckOn > 0, `the direct beam is today's times e^(-sG) exactly (${beam} apart); the light under decks stands where the curve gives light and nowhere else (${underBad} wrong, ${underOn} lit, most gain-times-curve ${f4(worstUnder)}); a deck's underside adds light under a deck (${deckOn})`);
  ok(worstHalf < 1e-9, `at half the strength the light under decks is the beam's bodies' light times the gain times the curve on half of G, each body's gain held to what the far cloud took from its direct light (the cap), and it joins the source beside the sky's light, times the albedo alone (worst ${worstHalf.toExponential(1)})`);
  ok(worstDeck < 1e-9 && deckAbove > 0, `the deck's light is \`deckSkyOf\` on the sample's own column's share at "skyAbove" (its start, and 0.6 on ${deckAbove} cases with an own column and a deck), the deck's depth from O times the openness and today's sky light (worst ${worstDeck.toExponential(1)})`);
  // What node's arithmetic shows only through the card's exp above: each nought is a choice, in the text, the beam's and the light
  // under decks' on the far depth sG (nought at the strength's nought), the light under decks' on its gain too, the deck's on its dial
  // and its own depth.
  ok(/LsF = select\(sG\.greaterThan\(0\), Ls\.mul\(eG\), Ls\)/.test(LIT_NOW_TEXT) && /underOn = L7\.w\.greaterThan\(0\)\.and\(sG\.greaterThan\(0\)\);/.test(LIT_NOW_TEXT) && /select\(underOn, amb\.add\(underDecks\), amb\)/.test(LIT_NOW_TEXT) && /select\(L12\.y\.greaterThan\(0\)\.and\(BK\.bk3\.z\.mul\(openO\)\.greaterThan\(0\)\), sky0\.add\(deckSkyOf\(/.test(LIT_NOW_TEXT), "each nought is a choice, never a product by e^(-0): the beam on the far depth sG, the light under decks on its gain (L7.w) and sG, the deck's on its dial (L12.y) and its own depth");
}

// The trace: the base's answers recorded (both arithmetics), where git cannot hand the base over today's at the dials' nought stand in.
{
  const h = createHash('sha256').update(Buffer.from(Float64Array.from(trace).buffer)).digest('hex').slice(0, 12);
  console.log(`trace ${h}`);
  if (baseText === null) ok(h === BASE_TRACE, `today's read split and lit lines at the dials' nought give the base's recorded trace (${h})`);
  else ok(h === BASE_TRACE, `the trace of today's read and lit lines at the dials' nought (${h}) is the one recorded from the base`);
}

// ---------------------------------------------------------------- 6. failure 17: wave 7 beside wave 7a
{
  // The foundation's failure 17: today's octaves fall exponentially, the two-stream like one over the depth, so beside them wave 7's far
  // term brightens a deep sample as G grows. At the look's starts, a 35-degree sun, the view side-on (cosine 0), a heart (the profile's
  // depth one, its height a half): the sun's part of the light (the beam through the far cloud and the light under decks; the sky's taken
  // out) at G over the same at no G, on wave 7's lines out of git and on today's (wave 7a, the cap: never over one). Then the reference's
  // own points (`w7-reference.md`, a 30-degree sun, their near and far depths, the same heart side-on).
  const k = kits[1];
  const f17 = (fn: (...a: unknown[]) => Any, sunDeg: number, tl: number, G: number): number => {
    const ly = Math.sin((sunDeg * Math.PI) / 180);
    const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, ly);
    const at = (g: number): number => {
      const c: LitCase = { tau0: tl, R: 0, G: g, O: 0, tauN: tl, d: [0, 1023 + 0.5, 0, 0], cL: 0, y: 2000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 };
      return runLit(fn, k, c, on, 3).S![1];
    };
    return at(G) / at(0);
  };
  const fmt = (x: number): string => (x >= 10 ? x.toFixed(0) : x.toFixed(2));
  const GS = [1, 3.5, 10, 40];
  const rows7: string[] = [];
  const rows7a: string[] = [];
  let brighter7 = 0;
  let worst7a = 0;
  for (const tl of [1, 5, 10, 22.2, 50]) {
    const now = GS.map((G) => f17(LIT_NOW, 35, tl, G));
    worst7a = Math.max(worst7a, ...now);
    rows7a.push(`tauL ${tl}: ${now.map(fmt).join(' / ')}`);
    if (LIT_W7) {
      const was = GS.map((G) => f17(LIT_W7, 35, tl, G));
      if (was.some((x) => x > 1)) brighter7++;
      rows7.push(`tauL ${tl}: ${was.map(fmt).join(' / ')}`);
    }
  }
  console.log(`failure 17 (G 1 / 3.5 / 10 / 40 over no G, a heart side-on, 35-degree sun):\n  wave 7  ${rows7.join('; ') || '(git cannot hand wave 7 over)'}\n  wave 7a ${rows7a.join('; ')}`);
  if (LIT_W7) ok(brighter7 >= 3, `wave 7's lines out of git brighten a deep sample as cloud is added toward the light at ${brighter7} of 5 depths (${rows7.join('; ')})`);
  ok(worst7a <= 1 + 1e-12, `wave 7a: with the cap no depth comes out brighter than with clear air sunward (most ${worst7a.toFixed(15)}; ${rows7a.join('; ')})`);
  // The reference's points (its photon counts' stands; near depth, far depth): their light at the far depth over the light with none.
  const pts: [string, number, number][] = [['L1 heart2', 41.6, 11.9], ['L1 shade1', 60.7, 171], ['L1 shade2', 52.4, 12.0], ['L1 in30', 25.2, 398], ['L2b shade1', 55.6, 4.9], ['L2b shade2', 61.3, 4.5]];
  const ref: string[] = [];
  let worstRef = 0;
  for (const [name, tl, G] of pts) {
    const now = f17(LIT_NOW, 30, tl, G);
    worstRef = Math.max(worstRef, now);
    ref.push(`${name} ${LIT_W7 ? `${fmt(f17(LIT_W7, 30, tl, G))} -> ` : ''}${fmt(now)}`);
  }
  console.log(`failure 17 at the reference's points (30-degree sun, side-on, wave 7 -> wave 7a): ${ref.join('; ')}`);
  ok(worstRef <= 1 + 1e-12, `at the reference's points, wave 7 -> wave 7a: ${ref.join('; ')}`);
  // (Printed, not gated: the reference's hearts and shaded sides as light, not as ratios, beside its photon count (`w7-reference.md`
  // section 5, the mean intensity of all diffuse light per unit of the sun's), on the lines the way wave 7c's section 12 reads them:
  // side-on, a heart's profile for hearts and none for the rest, the first steps' depth the whole, the sun's part per unit of its light.
  // Where the cap binds a sample keeps its light with clear air sunward, today's octaves': under far cloud deep in that is near black.)
  const MC: [string, number, number, number, number][] = [
    ['Tatooine heart1', 0.5736, 22.89, 0, 0.120], ['Tatooine heart2', 0.5736, 13.41, 0, 0.104], ['Tatooine heart3', 0.5736, 13.25, 0, 0.114],
    ['Tatooine shade1', 0.5736, 16.88, 0, 0.0505], ['Tatooine shade2', 0.5736, 18.03, 0, 0.0289], ['Tatooine shade3', 0.5736, 16.69, 0, 0.0320],
    ['L1 heart1', 0.5, 121.44, 0, 0.162], ['L1 heart2', 0.5, 41.59, 11.91, 0.0504], ['L1 shade1', 0.5, 60.69, 170.63, 0.0595], ['L1 shade2', 0.5, 52.38, 12.04, 0.0188],
    ['L2 heart1', 0.5, 3.02, 0, 0.0994], ['L2 heart2', 0.5, 3.67, 0, 0.0823],
    ['L2b heart1', 0.5, 79.81, 0, 0.0626], ['L2b heart2', 0.5, 70.69, 0, 0.0712], ['L2b shade1', 0.5, 55.63, 4.86, 0.0360], ['L2b shade2', 0.5, 61.25, 4.47, 0.0295],
  ];
  const lightOf = (fn: (...a: unknown[]) => Any, name: string, ly: number, tl: number, G: number): number => {
    const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, ly);
    const ta = AIR_TA.map((t) => t + ly * 0.3 - 2 * 0.01);
    const c: LitCase = { tau0: tl, R: 0, G, O: 0, tauN: tl, d: [0, (/heart/.test(name) ? 1023 : 0) + 0.5, 0, 0], cL: 0, y: 2000, bodies: [ta.map((t) => 1 / t).concat(ly), [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 };
    return runLit(fn, k, c, lanes, 3).S![1] / lanes.l2.w;
  };
  const lights = MC.map(([name, ly, tl, G, mc]) => `${name} ${mc} / ${LIT_W7 ? `wave 7 ${lightOf(LIT_W7, name, ly, tl, G).toPrecision(2)} / ` : ''}7a ${lightOf(LIT_NOW, name, ly, tl, G).toPrecision(2)}`);
  console.log(`the reference's hearts and shaded sides as light (the count / wave 7 / wave 7a): ${lights.join('; ')}`);
}

// ---------------------------------------------------------------- 7. the switch form gone, the dials' place and words
{
  const code = MARCH_TEXT.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/\blong\s*[:?]|v\.long|\.long\b/.test(code) && !/'longShadows'/.test(readFileSync(join(root, 'src/sky/clouds/cloudTune.ts'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\/[^\n]*/g, '').split('const SWITCH_KEYS')[1].split('\n')[0]), "no long shadows' program anywhere: no `long` in the variant, the read, the probe or the report, and \"On lower clouds\" no switch's word");
  const T = CLOUD_TUNE as Any;
  const keep = { ...T };
  T.lightBake = 1;
  T.liveSteps = 3;
  const was = [0, 0.5, 1].map((s) => {
    T.longShadows = s;
    return MA.bakeWantOf();
  });
  Object.assign(T, keep);
  ok(was.every((w) => w === MA.bakeWantOf()) && [1, 2, 3].every((n) => MA.bakeVariantOf(n).bake === n), `the bake's program is its live steps alone, whatever the far part's strength (${was.join(', ')}): moving it builds nothing`);
  const probe = MA.cloudProgramsProbe({ a: {}, b: { bake: 3, long: true } }) as Any;
  ok(probe.programs === 'refused' && /no such field \(reads, bake, calm, jump\)/.test(String(probe.why)), `the programs probe refuses \`long\` in words (${String(probe.why).slice(0, 80)})`);
  const groups = marchDialGroups();
  const shadows = groups.find((g) => g.title === CLOUD_SHADOWS_GROUP)!;
  const byKey = (key: string): Any => shadows.dials.find((d) => d.key === `tune.march.${key}`);
  ok(byKey('longShadows').label === 'On lower clouds' && byKey('longDiffuse').label === 'Light under decks' && byKey('deckSky').label === "A deck's underside lights the cloud below", "the dials in \"Cloud shadows\" by their plain names: On lower clouds (now a strength), Light under decks, A deck's underside lights the cloud below");
  ok(/'On lower clouds' is at nought/.test(byKey('longDiffuse').note) && /\(to start\)/.test(byKey('longDiffuse').note) && /\(to start\)/.test(byKey('deckSky').note) && /\(to start\)/.test(byKey('longShadows').note), 'each note says what it does, its start and that the light under decks needs the far part');
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  ok(/longDiffuse/.test(readme) && /deckSky/.test(readme) && /march\.pass\.bake\.far/.test(readme), "the README's debug lines name the new dials and the far part's numbers (`clouds().march.pass.bake.far`)");
}

// ---------------------------------------------------------------- 8. wave 7a, the cap
// The light under decks at a sample never passes what the far cloud took from that sample's own direct light: kd at most (1 - e^(-sG))
// times each body's octaves (the glow by depth with them) times the depth light, one min a body. Today's octaves untouched; no dial.
const trace7: number[] = [];
{
  // 8a. The off values: the far part's nought, "Light under decks"' nought (each with the other dials on and off), wave 7's lines' source,
  // sky light and beam to the bit, in doubles, single floats and single floats with a card's exp a last place over and under.
  const cases = Array.from({ length: 160 }, litCase);
  const lightYs = [0.5, 0.17, 0.85, -0.05, 0.02];
  const OFFS = [
    { longShadows: 0, longDiffuse: 1, deckSky: 1 },
    { longShadows: 1, longDiffuse: 0, deckSky: 1 },
    { longShadows: 0.5, longDiffuse: 0, deckSky: 0 },
    { longShadows: 0, longDiffuse: 0, deckSky: 0 },
  ];
  let apart = 0;
  let runs = 0;
  const traceW7: number[] = [];
  for (let i = 0; i < cases.length; i++) {
    const ly = lightYs[i % lightYs.length];
    for (const dials of OFFS) {
      const lanes = lanesFor(dials, ly);
      for (const kk of [kits[0], ...CARD_KITS, kits[1]]) {
        const now = runLit(LIT_NOW, kk, cases[i], lanes, 3);
        trace7.push(...now.S!, ...now.sky!, ...now.LsF!);
        if (LIT_W7) {
          const was = runLit(LIT_W7, kk, cases[i], lanes, 3);
          traceW7.push(...was.S!, ...was.sky!, ...was.LsF!);
          if (!same(now.S!, was.S!) || !same(now.sky!, was.sky!) || !same(now.LsF!, was.LsF!)) apart++;
        }
        runs++;
      }
    }
  }
  if (LIT_W7) ok(apart === 0, `the far part's nought or "Light under decks"' nought: wave 7's source, sky light and beam to the bit, in doubles, single floats and single floats with a card's exp a last place over and under (${apart} apart over ${runs})`);
  const hashOf = (t: number[]): string => createHash('sha256').update(Buffer.from(Float64Array.from(t).buffer)).digest('hex').slice(0, 12);
  const h = hashOf(trace7);
  console.log(`trace of wave 7a's off values ${h}`);
  if (LIT_W7) ok(hashOf(traceW7) === W7_TRACE, `wave 7's own lines out of git give the trace recorded from them at the off values (${hashOf(traceW7)})`);
  ok(h === W7_TRACE, w7Text === null ? `today's lines at the off values give wave 7's recorded trace (${h})` : `the trace of today's lines at the off values (${h}) is the one recorded from wave 7's`);
}
{
  // 8b. The form, worked apart (`underWant`, doubles): each body's gain held to what the far cloud took from its own direct light, over
  // the random cases at the starts and at a strength of 0.7; and where no body's cap binds, wave 7's light under decks within rounding
  // (doubles and single floats), where one binds, never more than wave 7's.
  const cases = Array.from({ length: 200 }, () => {
    const c = litCase();
    // (Every other case lights the moon as brightly as a sun, so the three bodies' caps bind apart.)
    return rnd() < 0.5 ? { ...c, bodies: c.bodies.map((b, j) => (j === 2 ? [2 + rnd() * 10, 2 + rnd() * 10, 2 + rnd() * 10, b[3]] : b)) } : c;
  });
  const lightYs = [0.5, 0.17, 0.85, 0.02, 0.33];
  let worstForm = 0;
  let worstFree = [0, 0];
  let over = 0;
  let binds = 0;
  let free = 0;
  let mixed = 0;
  let sumWorst = 0;
  let borrowed = 0;
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const lanes = lanesFor({ longShadows: i % 3 === 0 ? 0.7 : 1, longDiffuse: 1, deckSky: 0 }, lightYs[i % lightYs.length]);
    const want = underWant(c, lanes);
    const r = runLit(LIT_NOW, kits[1], c, lanes, 3);
    if (!r.underDecks) continue;
    worstForm = Math.max(worstForm, ...want.capped.map((w, j) => Math.abs(r.underDecks![j] - w) / Math.max(1e-30, Math.abs(w))));
    const nb = want.bind.filter(Boolean).length;
    if (nb > 0) binds++;
    if (nb > 0 && nb < 3) mixed++;
    // A min on the bodies' summed light (min(wave 7's light, (1 - e^(-sG)) Ls dl), a part at a time) would give more wherever one
    // body's cap binds and another's does not: that body would borrow the other's beam.
    const eG = Math.exp(-c.G * lanes.l4.x);
    const summed = want.uncapped.map((u, j) => Math.min(u, (1 - eG) * want.direct[j]));
    if (summed.some((s, j) => s > want.capped[j] * (1 + 1e-9) + 1e-300)) borrowed++;
    // Each body alone: the light under decks of the three is the sum of each one's (a min a body, so it adds).
    const alone = [0, 1, 2].map((b) => runLit(LIT_NOW, kits[1], { ...c, bodies: c.bodies.map((x, j) => (j === b ? x : [0, 0, 0, x[3]])) }, lanes, 3).underDecks!);
    sumWorst = Math.max(sumWorst, ...[0, 1, 2].map((j) => Math.abs(alone[0][j] + alone[1][j] + alone[2][j] - r.underDecks![j]) / Math.max(1e-300, Math.abs(r.underDecks![j]))));
    for (const [ki, k] of kits.entries()) {
      const a = k.single ? runLit(LIT_NOW, k, c, lanes, 3).underDecks! : r.underDecks!;
      const was = LIT_W7 ? runLit(LIT_W7, k, c, lanes, 3).underDecks! : null;
      if (!was) continue;
      if (nb === 0) {
        if (ki === 0) free++;
        worstFree[ki] = Math.max(worstFree[ki], ...a.map((x, j) => Math.abs(x - was[j]) / Math.max(1e-30, Math.abs(was[j]))));
      } else if (a.some((x, j) => x > was[j] * (1 + (k.single ? 1e-5 : 1e-12)))) over++;
    }
  }
  ok(worstForm < 1e-9 && binds > 0 && mixed > 0, `the light under decks is each body's light times its gain held to (1 - e^(-sG)) times the depth light times its octaves, worked apart from the lines (worst ${worstForm.toExponential(1)}; the cap binds at ${binds} of ${cases.length} cases, for some bodies and not others at ${mixed})`);
  ok(sumWorst < 1e-12 && borrowed > 0, `one min a body: the three bodies' light under decks is the sum of each one's alone (worst ${sumWorst.toExponential(1)}), where a min on their summed light would let one body borrow another's beam (${borrowed} cases)`);
  if (LIT_W7) ok(free > 0 && worstFree[1] < 1e-13 && worstFree[0] < 4e-6 && over === 0, `where no cap binds the light under decks is wave 7's within rounding (${free} cases; worst ${worstFree[1].toExponential(1)} in doubles, ${worstFree[0].toExponential(1)} in single floats), and where one binds never more than wave 7's (${over} over)`);
}
{
  // 8c. The gate: over the near depth, the far depth, the light's height (0.02 to 1, held at 0.1 as wave 7 holds it) and the view (the
  // cosine between the light's way and the view's, -1 to 1), one sun, Tatooine's two, a sun with a bright moon, and the moon alone, the
  // sun's light at a sample (the beam through the far cloud and the light under decks, the sky's, the ambient's and the ground's taken
  // out) never over its light with clear air sunward. Doubles and single floats. Over the same sweep, in doubles, it never rises again
  // as the far depth grows (past rounding, a billionth of its light with clear air sunward), as the lesson and STATUS say.
  const TAUL = [0, 0.03, 0.1, 0.3, 0.6, 1, 1.5, 2, 3, 5, 10, 22.2, 50, 100, 200];
  // (Nought, then 48 far depths spread evenly by their logarithm from a thousandth to 500; single floats take every fourth.)
  const GG = [0, ...Array.from({ length: 48 }, (_, i) => 0.001 * 500000 ** (i / 47))];
  const MUS = [0.02, 0.05, 0.1, 0.2, 0.35, 0.574, 0.7, 1];
  const COS = [-1, -0.6, -0.2, 0, 0.3, 0.7, 0.95, 1];
  const BODY_SETS: [string, (y: number) => number[][]][] = [
    ['one sun', (y) => [[10, 9, 8, y], [0, 0, 0, y], [0, 0, 0, -0.5]]],
    ["Tatooine's two suns", (y) => [[10, 9, 8, y], [6, 5, 4, y], [0, 0, 0, -0.5]]],
    ['a sun and a bright moon', (y) => [[10, 9, 8, y], [0, 0, 0, y], [3, 3, 4, 0.4]]],
    ['the moon alone', (y) => [[0, 0, 0, -0.3], [0, 0, 0, -0.3], [0.5, 0.5, 0.6, y]]],
  ];
  const PROFILES: [number, number, number, number][] = [[0, 1023.5, 0, 0], [0, 511.3, 0, 0], [0, 0.7, 0, 0]];
  const runs = [0, 0];
  const worstOver = [0, 0];
  let worstOverAt = '';
  let rises = 0;
  let worstRise = 0;
  let worstRiseAt = '';
  let curves = 0;
  for (const mu of MUS) {
    const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, mu);
    for (const [bi, [bname, bodiesOf]] of BODY_SETS.entries())
      for (const [ci, cos] of COS.entries())
        for (const [ti, tl] of TAUL.entries()) {
          const d = PROFILES[(ti + ci + bi) % PROFILES.length];
          const tauN = (ti + ci) % 2 === 0 ? tl : Math.min(tl, 1);
          const base: LitCase = { tau0: tl, R: 0, G: 0, O: 0, tauN, d, cL: cos, y: 1500 + 300 * ti, bodies: bodiesOf(mu), amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 };
          for (const [ki, k] of kits.entries()) {
            // (Single floats on every other depth and every fourth far depth: the whole sweep twice over is the suite's longest part.)
            if (k.single && ti % 2 === 1) continue;
            const gs = k.single ? GG.filter((_, gi) => gi % 4 === 0) : GG;
            const f = gs.map((G) => runLit(LIT_NOW, k, { ...base, G }, lanes, 3).S!);
            runs[ki] += gs.length;
            const f0 = f[0];
            for (let gi = 1; gi < gs.length; gi++)
              for (let j = 0; j < 3; j++) {
                if (!(f0[j] > 0)) continue;
                // (In single floats counted in last places of the light with clear air sunward, 2^(its exponent - 23).)
                const ex = k.single ? (f[gi][j] - f0[j]) / 2 ** (Math.floor(Math.log2(f0[j])) - 23) : (f[gi][j] - f0[j]) / f0[j];
                if (ex > worstOver[ki]) {
                  worstOver[ki] = ex;
                  if (!k.single) worstOverAt = `${bname}, mu0 ${mu}, cosine ${cos}, tauL ${tl}, G ${gs[gi].toPrecision(3)}`;
                }
              }
            if (k.single) continue;
            // Whether it ever rises again as G grows (in doubles, each channel): the most any later G stands over the least before it,
            // over the light with clear air sunward.
            curves++;
            let curveRise = 0;
            let at = '';
            for (let j = 0; j < 3; j++) {
              if (!(f0[j] > 0)) continue;
              let least = f0[j];
              let leastAt = 0;
              for (let gi = 1; gi < gs.length; gi++) {
                const rise = (f[gi][j] - least) / f0[j];
                if (rise > curveRise) {
                  curveRise = rise;
                  at = `${bname}, mu0 ${mu}, cosine ${cos}, tauL ${tl}, tauN ${tauN}, channel ${j}, from G ${gs[leastAt].toPrecision(3)} (${(least / f0[j]).toFixed(4)}) to G ${gs[gi].toPrecision(3)} (${(f[gi][j] / f0[j]).toFixed(4)})`;
                }
                if (f[gi][j] < least) {
                  least = f[gi][j];
                  leastAt = gi;
                }
              }
            }
            if (curveRise > 1e-9) rises++;
            if (curveRise > worstRise) {
              worstRise = curveRise;
              worstRiseAt = at;
            }
          }
        }
  }
  ok(worstOver[1] < 1e-12 && worstOver[0] <= 4, `the gate: the sun's light at a sample never over its light with clear air sunward, over ${TAUL.length} near depths, ${GG.length - 1} far depths, ${MUS.length} light heights, ${COS.length} views and ${BODY_SETS.length} sets of bodies (${runs[1]} runs in doubles, most over ${worstOver[1].toExponential(1)} of it${worstOverAt ? `, at ${worstOverAt}` : ''}; ${runs[0]} in single floats, most ${worstOver[0].toFixed(1)} last places over)`);
  console.log(`the cap: the sun's light against the far depth rises again on ${rises} of ${curves} curves (doubles, each channel), at most by ${worstRise.toExponential(2)} of its light with clear air sunward${worstRiseAt ? ` (${worstRiseAt})` : ''}`);
  ok(curves > 0 && rises === 0, `monotonic: the sun's light never rises again as the far depth grows, past a billionth of its light with clear air sunward (${rises} of ${curves} curves, at most ${worstRise.toExponential(2)}${worstRiseAt ? `, at ${worstRiseAt}` : ''})`);
}
{
  // 8d. Under a deck a low layer's top still goes grey: the foundation's L2 (a low layer under a deck of vertical depth 20, a 30-degree
  // sun, mu0 0.5) and the reference's L2b tops (its near depths, the far depth 76 to 129), seen from above (the light behind the eye a
  // third, cosine -0.5) and side-on: the cap does not bind there (wave 7's light within rounding), and the top is darker than with clear
  // air sunward and not black. Deep in the low layer (the foundation's L2 deep, a near depth of 30) the octaves are darker than the
  // curve's light there and the cap binds: its light stays its light with clear air sunward (printed beside wave 7's).
  const ly = 0.5;
  const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0 }, ly);
  const caseOf = (tl: number, G: number, cos: number): LitCase => ({ tau0: tl, R: 0, G, O: 0, tauN: Math.min(tl, 1), d: [0, 300.9, 0, 0], cL: cos, y: 1000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 });
  const ratioOf = (fn: (...a: unknown[]) => Any, c: LitCase): number => runLit(fn, kits[1], c, lanes, 3).S![1] / runLit(fn, kits[1], { ...c, G: 0 }, lanes, 3).S![1];
  const tops: [string, number, number][] = [['L2 top', 0.5, 40], ['L2b top', 0, 76], ['L2b top', 1, 100], ['L2b 250 m under', 2, 129]];
  const rows: string[] = [];
  let bad = 0;
  for (const [name, tl, G] of tops)
    for (const cos of [-0.5, 0]) {
      const c = caseOf(tl, G, cos);
      const ratio = ratioOf(LIT_NOW, c);
      const was = LIT_W7 ? ratioOf(LIT_W7, c) : ratio;
      if (underWant(c, lanes).bind.some(Boolean) || Math.abs(ratio - was) > 1e-12 * Math.abs(was) || !(ratio < 0.7 && ratio > 0.01)) bad++;
      rows.push(`${name} (tauL ${tl}, G ${G}, cosine ${cos}) ${ratio.toFixed(3)}`);
    }
  ok(bad === 0, `under a deck a low layer's top still goes grey, the cap not binding there, wave 7's light (its light over clear air sunward: ${rows.join('; ')})`);
  const deep = [-0.5, 0].map((cos) => {
    const c = caseOf(30, 40, cos);
    return `cosine ${cos}: ${LIT_W7 ? `wave 7 ${ratioOf(LIT_W7, c).toFixed(2)}, ` : ''}wave 7a ${ratioOf(LIT_NOW, c).toFixed(3)}`;
  });
  console.log(`deep in the low layer under the deck (tauL 30, G 40), over clear air sunward: ${deep.join('; ')}`);
}
{
  // 8e. The cap in the text: one min a body on the far cloud's take of its direct light (its value is held by 8b and 8c, not here), the
  // octaves kept only by a bake program (what no value of the bake program shows: today's program's text).
  ok(/const took = [^\n]*\.toVar\('swgCloudFarTook'\);/.test(LIT_NOW_TEXT) && (LIT_NOW_TEXT.match(/= min\(kd, took\.mul\(octs\[[012]\]\)\);/g) ?? []).length === 3, 'the cap in the lines: one min a body on what the far cloud took times its octaves');
  ok(/const octs: Any\[\] \| null = bk !== null \? \[\] : null;/.test(MARCH_TEXT) && /if \(octs === null\) return o;/.test(MARCH_TEXT), "each body's octaves kept by a bake program alone (today's program keeps none, its lines the build before's call for call)");
}

console.log(`\ncloudFar: ${checks} checks passed`);
