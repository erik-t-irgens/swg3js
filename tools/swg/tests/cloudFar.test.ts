// Wave 7 (21 December; the brief `pass3-design\clouds-rebuild\W7.md`, its foundation `W7-foundation.md` with the check's mends, and the
// reference `w7-reference.md`): the light's far part. The light march looks 1,800 m toward the light; past it the light bake's far grid
// holds the cloud to the top (G). Built, each behind a dial that starts on: G times its strength s takes the sun's direct beam, e^(-sG)
// (s "On lower clouds", `longShadows`, 0 to 1, and since 22 December that times the light's height); the light that came through it
// scattered is what the beam lost, on the two-stream's curve at the droplets' g, beside the sky's light (`longDiffuse`); and a deck's
// underside lights the cloud below from above (`deckSky`).
// What is held against a photon count or against older lines means the far depth at a strength of its own, whatever the hour: those
// checks hand `lanesFor` that strength; the rest run at the frame's own.
// Everything here runs the game's own code: the curve's functions out of `cloudLight.ts`, the frame's writer `writeDials`, and the march's
// own lines out of `cloudMarch.ts` (the bake's read and the lit sample's light, from the bake read to the source), over the march walk's
// stand-in of TSL's nodes (`marchWalk.ts`), in doubles and in single floats rounded as the card rounds; the lines before the wave out of
// git at the ghost wave's commit, or a trace hash recorded from them where git cannot answer.
//   1. the frame's numbers: the droplets' g from the fit (and the phase's own mean cosine), the curve's A, C and D, the gains, each dial's
//      nought, the lanes `writeDials` writes them into;
//   2. the two-stream curve's shape and values against the photon counts (the foundation's slab, the droplets' own phase);
//   3. the light through the far cloud: the foundation's table, the slab's own answer (the difference form), the reference's photon counts
//      at its scenes, nought without far cloud, falling with the near depth, never over the light through the far cloud alone; the deck's
//      sky light against the count for light from the sky;
//   4. the bake's read: R the build before's read to the bit; the far part's light and sG from the clouds' own stretch of the bake's light;
//   5. the lit sample's light ("Deep light" at nought throughout): every dial at nought the build before's to the bit, each dial's nought
//      its own, today's program untouched, and the starts where nothing lies past the reach and no deck stands the build before's too,
//      a card's exp at nought included;
//   6. failure 17 (the foundation's: more cloud toward the light brightens a deep sample beside today's octaves) measured and printed
//      on wave 7's own lines (the deep light chosen away);
//   7. the switch form gone: the bake's programs by their live steps, no `long` anywhere, the dials' place and words.
// Wave 7c (21 December; `pass3-design\clouds-rebuild\W7AC.md`, the maker's report `w7c-maker.md`): the deep light on the curve. Deep in,
// the sample's sun light is the larger of the octaves' light and the same two-stream curve at its near depth (`deepLightOf`), behind "Deep
// light" (`deepLight`, l13.z, start 1), in every march program:
//   8. its numbers, lane, dial and place; the curve the far part's own;
//   9. "Deep light" at nought: wave 7's lit sample (00066bc's lines out of git, or a trace hash recorded from them) to the bit, bake and
//      plain programs, in doubles, single floats and single floats with a card's exp a last place over and under ("Light under decks" at
//      nought too: that light's form is 22 December's, held to wave 7's within a hundredth); and at 1 with nothing past the reach, a bake
//      program's deep light the plain program's to the bit in the same kits;
//  10. the rule as written, the lit skin, the silver lining and the glow round the sun kept, the plain programs lit too;
//  11. the gate: past the curve's peak (and a fifth of an optical depth more at most) a sample never brightens as cloud is added toward the
//      light, at the whole far depth, at half of it and at the frame's own strength, and nowhere does the deep light brighten a sample more
//      than wave 7 does (the lit skin's own residual printed);
//  12. failure 17's table again with 7c's answer, and the hearts and shaded sides against the reference's photon count.
// The shade by the light's height (22 December; `pass3-design\clouds-rebuild\SHADE-BY-HEIGHT.md`, his words on "On lower clouds"):
//  13. the far part's strength is the slider times the light's held height, overhead to under the horizon, in the lane the bake reads,
//      and with the height left out of the writer's own text that check fails; failure 17's hearts at the strengths of the day.
// The clouds' shadows' soft edges (22 December; `pass3-design\clouds-rebuild\GROUND-SHADE.md`): what G lets through is worked in each far
// cell of the bake and blended there with its neighbours', and the lit sample takes that light (`bk.e`) in place of e to the minus the
// depth it blended itself:
//  14. at a far shadow's edge, its cells unlike, 11's gate still holds, the height in the strength and out; there a cloud's lit skin is
//      never brighter than its cells' own answers blended (no bright rim round a far shadow), and the curve worked at the blended depth,
//      planted, fails that; the slider's nought, and the slider moved while the bake still holds its old strength.
//
// Run: node tools/swg/tests/cloudFar.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { DIFFUSE_MU, FAR_LIGHT, FAR_MU_LEAST, LIGHT_NUM, ambientShareOf, deckSkyOf, deepLightOf, depthLightOf, dropletFitInto, farDiffuseOf, farLightInto, octaveFallsOf, octavesWith, phaseOf, rayPhasesOf, skyLightOf, type DropletFit, type LightLook, type LightOps } from '../../../src/sky/clouds/cloudLight.ts';
import { PROFILE_DIM_STEPS, ambientDepthOf, depthGlowOf } from '../../../src/sky/clouds/cloudProfile.ts';
import { BAKE_GRIDS, BAKE_L, BAKE_N, BAKE_R, bakePartOf } from '../../../src/sky/clouds/cloudBake.ts';
import { CLOUD_SHADOWS_GROUP, marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import * as MA from '../../../src/sky/clouds/cloudMarch.ts';
import { DEEP_LANES, FAR_LANES, leanDropped } from './leanLanes.ts';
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
 * (Recorded again on 22 December, every answer in it the base's to the bit: the read's G left it, taken from the bake's light since.)
 */
const BASE_TRACE = '66e44d474c3c';
let baseText: string | null = null;
try {
  baseText = execFileSync('git', ['show', `${BASE}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  baseText = null;
}
ok(MARCH_TEXT.includes('const bk = v.bake > 0 ? bakeReadNodes(BKT, BKL, BK, p, y) : null;') && (baseText === null || baseText.includes('bakeReadNodes(BKT, BK, p, y, v.long)')), `the march is wave 7's today${baseText ? ", the ghost wave's before it (out of git)" : ' (git cannot hand the base over: its recorded trace stands in)'}`);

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
/** The far part's dials and wave 7c's "Deep light", as the frame's writer reads them. */
type FarDials = { longShadows: number; longDiffuse: number; deckSky: number; deepLight: number };
const farAt = (d: number, y: number, dials: FarDials = { longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }) =>
  farLightInto(dials, fitAt(d), { y }, { strength: 0.5, a: 0.5, c: 0.5, d: 0.5, k: 0.5, deck: 0.5, deckC: 0.5, deep: 0.5, g: 0.5, mu: 0.5 });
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
  ok(F.mu === 0.5 && F.a === 0.5 + 0.75 * 0.5 && Math.abs(F.c - 0.75 * (1 - g) * 0.5) < 1e-15 && Math.abs(F.d - (1 - g * g)) < 1e-15 && Math.abs(F.k - 0.5 / Math.PI) < 1e-15 && Math.abs(F.deck - (0.5 + 0.75 * DIFFUSE_MU)) < 1e-15 && Math.abs(F.deckC - 0.75 * (1 - g)) < 1e-15, `the curve's A = 1/2 + 3/4 mu0, C = 3/4 (1 - g) mu0, D = 1 - g^2, the gain mu0/pi, the deck's A' ${f4(F.deck)} and C' 3/4 (1 - g) (mu0 0.5: A ${F.a}, C ${f4(F.c)}, D ${f4(F.d)})`);
  const low = farAt(5, -0.3);
  const lo2 = farAt(5, 0.05);
  ok(low.mu === FAR_MU_LEAST && lo2.mu === FAR_MU_LEAST && FAR_MU_LEAST === 0.1 && low.a === 0.5 + 0.075, "the light's height is held to 0.1 (a sun under 5.7 degrees, or under the horizon at dusk)");
  ok(farAt(5, 0.5, { longShadows: 0, longDiffuse: 1, deckSky: 1, deepLight: 1 }).strength === 0 && farAt(5, 0.5, { longShadows: 0, longDiffuse: 1, deckSky: 1, deepLight: 1 }).k === F.k, "\"On lower clouds\" at nought is a strength of nought and nothing else (the bake then hands the march no far depth, section 5: the light under decks' gain is its own dial's)");
  ok(farAt(5, 0.5, { longShadows: 1, longDiffuse: 0, deckSky: 1, deepLight: 1 }).k === 0 && farAt(5, 0.5, { longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 1 }).deck === 0, "each gain's own dial at nought gives nought");
  ok(farAt(5, 1, { longShadows: 7, longDiffuse: 1, deckSky: 1, deepLight: 1 }).strength === 1 && farAt(5, 1, { longShadows: -1, longDiffuse: 1, deckSky: 1, deepLight: 1 }).strength === 0, 'the strength held to 0 to 1 (the light overhead; by its height in section 13)');
  // The frame's writer: the dials into the lanes (the session's uniforms, the light's way as `prepare` writes it before `writeDials`).
  const T = CLOUD_TUNE as Any;
  const keep = { ...T };
  const u = MA.CLOUD_U;
  const lightY = u.light.y;
  u.light.y = 0.42;
  Object.assign(T, { longShadows: 0.7, longDiffuse: 0.6, deckSky: 0.3, deepLight: 0.4 });
  MA.writeDials(u);
  const want = farAt(CLOUD_LOOK.droplet, 0.42, { longShadows: 0.7, longDiffuse: 0.6, deckSky: 0.3, deepLight: 0.4 });
  ok(u.l4.x === want.strength && u.l5.x === want.a && u.l5.z === want.c && u.l5.w === want.d && u.l7.w === want.k && u.l12.y === want.deck && u.l12.z === want.deckC, `\`writeDials\` writes the far part's numbers into l4.x, l5.xzw, l7.w and l12.yz, each the record's (strength ${u.l4.x}, gain ${f4(u.l7.w)}, deck ${f4(u.l12.y)})`);
  ok(u.l5.y === CLOUD_LOOK.tallness && u.l12.x !== undefined && u.l12.w === CLOUD_LOOK.octaveGain && u.l13.z === want.deep, "the lanes beside them keep their own (the tallness, the octaves' gain), and l13.z is wave 7c's deep light's gain (section 8)");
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
/** The two-stream curve itself, T_diff at slant depth `s`, as the march draws it: the deep light's (`deepLightOf`, the march's own function). */
const curveOf = (F: { a: number; c: number; d: number }, s: number): number => deepLightOf(LIGHT_NUM, F.a, F.c, F.d, s, Math.exp(-s));
/** The slab's own answer for the light through one even far cloud `G` deep at a near depth `tl`: the curve's difference form. */
const slabOf = (F: { a: number; c: number; d: number }, tl: number, G: number): number => curveOf(F, tl + G) - Math.exp(-G) * curveOf(F, tl);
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
    // The march's curve is the one written out, to the bit (over sizes, heights and slant depths).
    let apart = 0;
    for (const d of [5, 20, 50])
      for (const mu of [0.05, 0.1, 0.35, 0.5, 0.7, 1]) {
        const F = farAt(d, mu);
        for (let s = 0; s < 3000; s = s < 0.01 ? s + 0.001 : s * 1.07) {
          const written = (F.a + (1 - F.a) * Math.exp(-(F.d * s))) / (1 + F.c * s) - Math.exp(-s);
          if (!Object.is(curveOf(F, s), written)) apart++;
        }
      }
    ok(apart === 0, `the march's curve is the one written out, (A + (1 - A) e^(-D s)) / (1 + C s) - e^(-s), to the bit (${apart} apart)`);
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

// ---------------------------------------------------------------- 3. the light through the far cloud
{
  const o = LIGHT_NUM;
  /** One even far cloud `G` deep (its beam e^(-G)), the sample `tl` deep in the near cloud. */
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
  ok(table.every(([, , , w], i) => Math.abs(got[i] - w) < 2e-3), `the foundation's table, within 0.002: ${got.map(f3).join(', ')}`);
  {
    // One even far cloud against the slab's own answer, over sizes, heights, near and far depths: what the beam lost, taken at the mean
    // depth of the cloud that took it, is that answer to the first order of the curve's bend, so within a hundredth of the beam.
    let over = 0;
    let under = 0;
    for (const d of [5, 20, 50])
      for (const mu of [0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 1]) {
        const F = farAt(d, mu);
        for (let tl = 0; tl < 60; tl = tl < 2 ? tl + 0.1 : tl * 1.1)
          for (let G = 0.001; G < 500; G *= 1.1) {
            const x = farDiffuseOf(o, F.a, F.c, F.d, tl, G, Math.exp(-G)) - slabOf(F, tl, G);
            over = Math.max(over, x);
            under = Math.max(under, -x);
          }
      }
    ok(over < 0.01 && under < 0.002, `under one even far cloud it is the slab's own answer, T_diff(tl + G) - e^(-G) T_diff(tl), within a hundredth of the beam (over by at most ${f4(over)}, under by ${f4(under)})`);
  }
  // The reference's photon count in its own geometry (a slab, the point at its bottom, 2,000,000 paths a point: `w7-reference.md`'s
  // table, L1 behind a storm and L2b under a thick deck, a 30-degree sun), the down-flux first scattered past the reach over mu0.
  const mc: [string, number, number, number, number][] = [
    ['L1 heart2', 41.6, 11.9, 0.206, 0.02], ['L1 shade2', 52.4, 12.0, 0.181, 0.03], ['L1 shade1', 60.7, 171, 0.057, 0.04], ['L2b shade1', 55.6, 4.9, 0.192, 0.03], ['L2b shade2', 61.3, 4.5, 0.178, 0.03],
  ];
  const r = mc.map(([, tl, G, w]) => at(0.5, tl, G) / w);
  ok(mc.every(([, , , , e], i) => Math.abs(r[i] - 1) < e + 0.05), `the reference's photon count at its points within its own error and 5% (${mc.map(([n], i) => `${n} ${f3(r[i])}`).join(', ')})`);
  // The handoff's form (the light through the far cloud alone, no near cloud) at the same points, 2.4 to 4 times the count deep in.
  const hand = mc.map(([, , G, w]) => curveOf(farAt(5, 0.5), G) / w);
  ok([0, 1, 3, 4].every((i) => hand[i] > 2.3), `the handoff's form, which counts no near cloud, reads ${hand.map((x) => f3(x)).join(', ')} times the count there (why the near depth is in it)`);
  // Nought where nothing lies past the reach, to the bit; falls with the near depth; never over the far cloud's own light; never under
  // nought (a grid over sizes, heights, far and near depths).
  let rises = 0;
  let overs = 0;
  let unders = 0;
  let zeros = 0;
  for (const d of [5, 20, 50])
    for (const mu of [0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 1]) {
      const F = farAt(d, mu);
      // (A beam that lost none of itself, whatever depth stands beside it, too: the slider's old strength still in the picture.)
      for (const tl of [0, 0.3, 1, 5, 20, 80]) for (const G of [0, 0.3, 40]) if (farDiffuseOf(o, F.a, F.c, F.d, tl, G, 1) !== 0) zeros++;
      for (const G of [0.01, 0.1, 0.3, 1, 3, 10, 40, 150, 500]) {
        let prev = Infinity;
        const alone = farDiffuseOf(o, F.a, F.c, F.d, 0, G, Math.exp(-G));
        if (alone > 1 - Math.exp(-G)) overs++;
        for (let x = 0; x <= 200; x += x < 2 ? 0.02 : x < 20 ? 0.2 : 2) {
          const v = farDiffuseOf(o, F.a, F.c, F.d, x, G, Math.exp(-G));
          if (v > prev + 1e-12) rises++;
          if (v > alone + 1e-12) overs++;
          if (v < 0) unders++;
          prev = v;
        }
      }
    }
  ok(zeros === 0 && rises === 0 && overs === 0 && unders === 0, `nought to the bit where the beam lost none (${zeros} apart), falling as the near depth grows (${rises} rises), never over the far cloud's own scattered light nor over what the beam lost (${overs}), never under nought (${unders})`);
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
const READ_NAMES = ['T', 'L', 'B', 'p', 'y', 'long', 'float', 'max', 'abs', 'BAKE_WINDOW', 'BAKE_GRIDS', 'bakePartOf', 'JUMP_NODE', 'BAKE_R', 'BAKE_L', 'vec3', 'vec4', 'bakeAcross', 'If', 'select'];
const readOf = (text: string, head: string): ((...a: unknown[]) => Any) => new Function(...READ_NAMES, plain(bodyOf(text, head))) as (...a: unknown[]) => Any;
const READ_NOW = readOf(MARCH_TEXT, 'function bakeReadNodes(');
const READ_BASE = baseText ? readOf(baseText, 'function bakeReadNodes(') : null;
const acrossOf = (k: Kit): ((nx: Nd, nz: Nd, b: Nd) => Nd) => new Function('vec2', 'BAKE_N', 'nx', 'nz', 'b', plain(bodyOf(MARCH_TEXT, 'function bakeAcross('))).bind(null, k.m.vec2, BAKE_N) as Any;
const WINDOW = BAKE_N / 2 - 1.5;
ok(/const BAKE_WINDOW = BAKE_N \/ 2 - 1\.5;/.test(MARCH_TEXT), "the read's window as the march holds it");

// ---- the lit sample's light, from the bake read to the source
const LIT_NAMES = ['v', 'bakeReadNodes', 'BKT', 'BKL', 'BK', 'p', 'y', 'tau', 'max', 'fract', 'd', 'floor', 'PROFILE_DIM_STEPS', 'octaveFallsOf', 'LIGHT_NODE', 'look', 'L13', 'mix', 'float', 'depthGlowOf', 'SHAPE_NODE', 'plookL', 'cL', 'vec3', 'tables', 'octavesWith', 'n', 'phS', 'phS2', 'phM', 'L11', 'dot', 'exp', 'select', 'L4', 'L5', 'L7', 'farDiffuseOf', 'depthLightOf', 'PL4', 'tauN', 'Ldir', 'skyLightOf', 'bakeOpenNodes', 'face', 'L8', 'L12', 'deckSkyOf', 'ambUp', 'ambSun', 'ambientShareOf', 'msCamL', 'ambientDepthOf', 'bounce', 'L2', 'deepLightOf'];
const LIT_NOW_TEXT = plain(sliceOf(graphCode(MARCH_TEXT), 'const bk = v.bake > 0 ? bakeReadNodes(BKT, BKL, BK, p, y) : null;', ".toVar('swgCloudS');"));
const LIT_NOW = new Function(...LIT_NAMES, `${LIT_NOW_TEXT}\nreturn { S, sky, sky0, Ls, LsF, underDecks, deep, deepB, dl };`) as (...a: unknown[]) => Any;
const LIT_BASE = baseText ? (new Function(...LIT_NAMES, `${plain(sliceOf(graphCode(baseText), 'if (v.bake > 0) tau.addAssign(bakeReadNodes(BKT, BK, p, y, v.long));', ".toVar('swgCloudS');"))}\nreturn { S, sky, Ls };`) as (...a: unknown[]) => Any) : null;
/** Wave 7's commit (`c2016/rebuild-w7`), 7c's base: its lit sample, out of git, "Deep light" at nought must give to the bit (section 9). */
const BASE7 = '00066bc88abf93b9839071f1d929e5454be176fa';
/**
 * The hash of 00066bc's lit lines' answers over section 9's cases, recorded from them out of git (where git cannot hand them over).
 * (Recorded again on 22 December from the same lines, "Light under decks" at nought in every case: that light's form is that day's.)
 */
const BASE7_TRACE = 'b3ade7916d95';
let base7Text: string | null = null;
try {
  base7Text = execFileSync('git', ['show', `${BASE7}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  base7Text = null;
}
const LIT_W7 = base7Text ? (new Function(...LIT_NAMES, `${plain(sliceOf(graphCode(base7Text), 'const bk = v.bake > 0 ? bakeReadNodes(BKT, BK, p, y) : null;', ".toVar('swgCloudS');"))}\nreturn { S, sky, sky0, Ls, LsF, underDecks };`) as (...a: unknown[]) => Any) : null;
const LOOK_OF = new Function('L2', 'L3', 'L12', 'L13', `${sliceOf(graphCode(MARCH_TEXT), 'const look = {', '};')} return look;`) as (...a: Nd[]) => LightLook<Nd>;
const PLOOK_OF = new Function('P', plain(bodyOf(MARCH_TEXT, 'function profileLookNodes('))) as (P: Any) => Any;

/** One lit sample's numbers (the case), every one a plain number, made into a kit's nodes at the call. */
interface LitCase {
  tau0: number;
  R: number;
  G: number;
  /** What of the light G lets through, where the bake blended it from unlike cells (section 14); left out, one even cloud's own e^(-sG). */
  E?: number;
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
/**
 * The frame's lanes as the game writes them for a set of the new dials and a light's height (`writeDials` and its kin). `strength`: the
 * far part's strength itself (l4.x) in place of the frame's own, for a check that means the far depth at that strength at any height.
 */
const lanesFor = (dials: FarDials, lightY: number, strength?: number): Record<string, { x: number; y: number; z: number; w: number }> => {
  const T = CLOUD_TUNE as Any;
  const keep = { longShadows: T.longShadows, longDiffuse: T.longDiffuse, deckSky: T.deckSky, deepLight: T.deepLight };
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
  if (strength !== undefined) out.l4.x = strength;
  Object.assign(T, keep);
  u.light.y = was;
  MA.writeDials(u);
  return out;
};
/** The stand-in air's transmittance at the ground, a channel (its fall with height and its rise with the way's height in `runLit`). */
const AIR_TA = [0.62, 0.55, 0.4];
/**
 * A case's bodies' light at the sample, worked from the case and never taken from the lines: each body's top times the stand-in air's
 * transmittance at the sample's height along its own way (a sunset's reddening by the air reaches it), the suns' toward white by
 * `sunNeutral` (l11.y), the moon's times `moonLight` (l11.w). The light under decks and the deep light both take it.
 */
const bodiesLightOf = (c: LitCase, l11: { y: number; w: number }): number[] => {
  const hKm = Math.max(c.y * 0.001, 0.001);
  const tops = [0, 1, 2].map((b) => AIR_TA.map((t, j) => c.bodies[b][j] * (t + c.bodies[b][3] * 0.3 - hKm * 0.01)));
  const b = [0, 1, 2].map((j) => tops[0][j] + tops[1][j]);
  const lum = 0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2];
  return b.map((x, j) => x * (1 - l11.y) + lum * l11.y + tops[2][j] * l11.w);
};
/**
 * Run a lit sample's lines (today's or the base's) in a kit, at its lanes; answers what they return, their parts as numbers. `far`: another
 * function in `farDiffuseOf`'s place (section 14's planted fault).
 */
const runLit = (fn: (...a: unknown[]) => Any, k: Kit, c: LitCase, lanes: Record<string, { x: number; y: number; z: number; w: number }>, bake: number, over: Partial<Record<string, number[]>> = {}, far: unknown = farDiffuseOf): Record<string, number[] | null> => {
  const L = (name: string): Nd => (over[name] ? N(k, over[name]!) : V4(k, lanes[name]));
  const L2 = L('l2');
  const L3 = L('l3');
  const L4 = L('l4');
  const L5 = L('l5');
  // (The older commits' lines make the inner glow of its strength and its share, l7.z times pl4.w; it is one number now, in l7.z. Theirs are
  // handed a strength whose half is that number, the share they had.)
  const twoGlows = /PL4\.w/.test(String(fn));
  const L7 = twoGlows && !over.l7 ? V4(k, { ...lanes.l7, z: lanes.l7.z / 0.5 }) : L('l7');
  const L8 = L('l8');
  const L11 = L('l11');
  const L12 = L('l12');
  const L13 = L('l13');
  const look = LOOK_OF(L2, L3, L12, L13);
  const plookL = PLOOK_OF({ pl0: L('pl0'), pl2: L('pl2'), pl3: L('pl3'), pl4: L('pl4') });
  const PL4 = twoGlows ? V4(k, { ...lanes.pl4, w: 0.5 }) : L('pl4');
  const cL = N(k, [c.cL]);
  const phase = (cos: number): Nd[] => rayPhasesOf(k.LN, look, N(k, [cos]), L7.x, L7.y, [0, 0, 0, 0] as Any).map((v: Nd) => k.m.float(v));
  const dirs = c.bodies.map((b) => N(k, [0.3, b[3], 0.2]));
  const n = { sunDir: dirs[0], sunTop: N(k, c.bodies[0].slice(0, 3)), sun2Dir: dirs[1], sun2Top: N(k, c.bodies[1].slice(0, 3)), moonDir: dirs[2], moonTop: N(k, c.bodies[2].slice(0, 3)) };
  const tables = {
    transmittanceAt: (h: Nd, dy: Nd): Nd => N(k, AIR_TA).add(dy.mul(0.3)).sub(h.mul(0.01)),
    multiScatterAt: (h: Nd, dy: Nd): Nd => N(k, [0.05, 0.07, 0.11]).add(dy.mul(0.02)).add(h.mul(0.003)),
  };
  const read = (...a: unknown[]): Any => {
    // (The ghost wave's read answers one depth, its last word the long shadows' switch.)
    if (typeof a[4] === 'boolean') return a[4] ? N(k, [c.R]).add(N(k, [c.G])).toVar() : N(k, [c.R]).toVar();
    // (Wave 7's lines take G and its strength apart, today's the bake's product of the two. Every far cell alike, the light the bake
    // blended is one cell's own, in this arithmetic's exp.)
    if (fn === LIT_W7) return { r: N(k, [c.R]).toVar(), g: N(k, [c.G]).toVar() };
    const sG = N(k, [c.G]).mul(L4.x);
    return { r: N(k, [c.R]).toVar(), e: c.E === undefined ? k.m.exp(sG.mul(-1)) : N(k, [c.E]), g: sG.toVar() };
  };
  const open = (): Nd => N(k, [c.O]).toVar();
  const tau = N(k, [c.tau0]).toVar();
  const r = fn(
    { bake, long: false }, read, null, null, { bk3: N(k, [0, 150000, c.openness, 1]) }, N(k, [10, 20, 30]), N(k, [c.y]), tau, k.m.max, k.m.fract, N(k, c.d), k.m.floor, PROFILE_DIM_STEPS, octaveFallsOf, k.LN, look, L13, k.m.mix, k.m.float, depthGlowOf, k.SN, plookL, cL, k.m.vec3, tables, octavesWith, n, phase(c.cL), phase(c.cL * 0.98), phase(-c.cL), L11, k.m.dot, k.m.exp, k.m.select,
    L4, L5, L7, far, depthLightOf, PL4, N(k, [c.tauN]), N(k, [0.3, c.bodies[0][3], 0.2]), skyLightOf, open, null, L8, L12, deckSkyOf, N(k, c.amb[0]), N(k, c.amb[1]), ambientShareOf, N(k, [c.msCam]), ambientDepthOf, N(k, c.amb[2]), L2,
    deepLightOf,
  );
  const out: Record<string, number[] | null> = {};
  for (const [key, v] of Object.entries(r)) out[key] = v === null || v === undefined ? null : (v as Nd).n.slice();
  return out;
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
  let farZero = 0;
  let nearG = 0;
  let farOnly = 0;
  let farOff = 0;
  for (const k of kits) {
    const B = { bk0: N(k, [130, -70, 17, 230]), bk1: N(k, [-400, 260, 40, 129]), bk2: N(k, [600, 125, 500, 13600]), bk3: N(k, [0, 150000, 1, 1]) };
    // The bake's picture: each tap a vec4 of its place, distinct a channel (the read's choice of channel and its sum both show).
    const T = { sample: (uv: Nd) => ({ level: () => N(k, [1 + uv.n[0] * 3 + uv.n[2], 2 + uv.n[1] * 5 + uv.n[2] * 2, 3 + uv.n[0] * 7 + uv.n[2] * 3, 4 + (uv.n[0] + uv.n[1] + uv.n[2]) * 11]) }) };
    // (And the bake's light, the same way.)
    const lightAt = (u: number, v: number, w: number): [number, number] => [7 + u * 3 + v * 5 + w * 2, 8 + u + v * 2 + w * 9];
    const L = { sample: (uv: Nd) => ({ level: () => N(k, [5, 6, ...lightAt(uv.n[0], uv.n[1], uv.n[2])]) }) };
    const across = acrossOf(k);
    const call = (fn: (...a: unknown[]) => Any, p: [number, number, number], long: boolean | undefined): Any =>
      fn(T, L, B, N(k, p), N(k, [p[1]]), long, k.m.float, k.m.max, k.m.abs, WINDOW, BAKE_GRIDS, bakePartOf, k.JN, BAKE_R, BAKE_L, k.m.vec3, k.m.vec4, across, k.m.If, k.m.select);
    for (const p of pts) {
      const now = call(READ_NOW, p, undefined);
      const r = (now.r as Nd).n[0];
      const g = (now.g as Nd).n[0];
      const e = (now.e as Nd).n[0];
      trace.push(r);
      const fx = (p[0] - B.bk1.n[0]) / B.bk2.n[2];
      const fz = (p[2] - B.bk1.n[1]) / B.bk2.n[2];
      const nx = (p[0] - B.bk0.n[0]) / B.bk2.n[1];
      const nz = (p[2] - B.bk0.n[1]) / B.bk2.n[1];
      const inFar = Math.max(Math.abs(fx + 0.5), Math.abs(fz + 0.5)) < WINDOW;
      const inNear = Math.max(Math.abs(nx + 0.5), Math.abs(nz + 0.5)) < WINDOW;
      if (!inFar && (g !== 0 || e !== 1)) farZero++;
      if (inNear && inFar) nearG++;
      if (!inNear && inFar) farOnly++;
      if (inFar) {
        // (Where the clouds' own stretch of the light stands for this point: the far cell across, its slice up from the floor.)
        const slice = Math.min(Math.max((p[1] - B.bk2.n[0]) / B.bk2.n[2], 0), BAKE_GRIDS.far.slices - 1);
        const [wantE, wantG] = lightAt((fx + B.bk1.n[2] + 0.5) / BAKE_N, (fz + B.bk1.n[3] + 0.5) / BAKE_N, (slice + BAKE_L.cloudsAt + 0.5) / BAKE_L.depth);
        if (Math.abs(e - wantE) > (k.single ? 1e-5 : 1e-12) || Math.abs(g - wantG) > (k.single ? 1e-5 : 1e-12)) farOff++;
      }
      if (READ_BASE && !Object.is((call(READ_BASE, p, false) as Nd).n[0], r)) apart++;
    }
  }
  ok(nearG > 0 && farOnly > 0 && farZero === 0, `the read's samples stand in both grids (${nearG}), in the far grid alone (${farOnly}) and past both, where no far cloud stands and all of its light comes through (${farZero} not)`);
  if (READ_BASE) ok(apart === 0, `R is the build before's read to the bit, in doubles and single floats (${apart} apart over ${pts.length * 2} samples)`);
  ok(farOff === 0, `the far part's light and its depth are the clouds' own stretch of the bake's light at the sample's far cell and slice, in either grid (${farOff} off)`);
  const reads = bodyOf(MARCH_TEXT, 'function bakeReadNodes(');
  ok((reads.match(/T\.sample\(/g) ?? []).length === 2 && (reads.match(/L\.sample\(/g) ?? []).length === 1 && !/\bexp\b/.test(reads) && /const sG = bk\.g;/.test(LIT_NOW_TEXT) && /const eG = bk\.e;/.test(LIT_NOW_TEXT) && !/\bexp\((?:sG|bk\b)/.test(LIT_NOW_TEXT) && !/L4\.x/.test(LIT_NOW_TEXT), "one filtered tap of the depths for R (one of its two branches) and one of the light for the far part, two at a lit sample; and the lit sample takes no e to the minus of a far depth itself (the light is blended, never the depth), nor the strength: the beam's share and the depth are the bake's, of one strength whatever the slider has done since");
}

// ---------------------------------------------------------------- 5. the lit sample's light
// (Wave 7's own lines: "Deep light" at nought in every dial set of this section and the next; section 9 holds that against wave 7's own
// commit to the bit.)
{
  const cases = Array.from({ length: 160 }, litCase);
  const OFF = { longShadows: 0, longDiffuse: 0, deckSky: 0, deepLight: 0 };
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
      // Today's program (no bake): its lines read none of wave 7's lanes, so at their starts it is the build before's to the bit.
      const plainNow = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly), 0);
      if (plainNow.underDecks !== null || !same(plainNow.LsF!, plainNow.Ls!) || !same(plainNow.sky!, plainNow.sky0!)) apartPlain++;
      if (LIT_BASE) {
        const plainBase = runLit(LIT_BASE, k, c, off, 0);
        if (!same(plainNow.S!, plainBase.S!)) apartPlain++;
      }
      // "On lower clouds" at nought: the light under decks moves nothing, to the bit (the bake's far depth is nought, and each choice by it).
      const s0a = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly), 3);
      const s0b = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0, longDiffuse: 0, deckSky: 1, deepLight: 0 }, ly), 3);
      if (!same(s0a.S!, s0b.S!) || !same(s0a.LsF!, s0a.Ls!)) apartL4++;
      // `deckSky` at nought: the sky's light is today's, whatever the rest.
      const d0 = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 0 }, ly), 3);
      if (!same(d0.sky!, d0.sky0!)) apartDeck++;
      // `longDiffuse` at nought: nothing of the curve reaches the light (its numbers scrambled, the answer the same to the bit).
      const ldLanes = lanesFor({ longShadows: 1, longDiffuse: 0, deckSky: 1, deepLight: 0 }, ly);
      const ld0 = runLit(LIT_NOW, k, c, ldLanes, 3);
      const ld0b = runLit(LIT_NOW, k, c, ldLanes, 3, { l5: [0.9, ldLanes.l5.y, 0.37, 0.11] });
      if (!same(ld0.S!, ld0b.S!)) apartDiff++;
      // At the starts: where nothing lies past the reach the far part changes nothing, and where no deck stands over the sample (O
      // nought, or the openness) neither does the deck's light, to the bit with every dial on: each term is chosen away by its own
      // depth's nought, never left to a product by e^(-0) or to a cover worked from today's sky light. Held against every dial at nought
      // (the build before's, above) in this arithmetic and, in single floats, in two more whose exp is a card's (a last place over, and
      // under: WGSL's exp need not give one at nought), where either would show.
      const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 0 }, ly);
      const starts = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly);
      for (const kk of k.single ? [k, ...CARD_KITS] : [k]) {
        for (const [cc, lanes] of [[{ ...c, G: 0 }, on], [{ ...c, G: 0, O: 0 }, starts], [{ ...c, G: 0, openness: 0 }, starts]] as [LitCase, typeof on][]) {
          const r0 = runLit(LIT_NOW, kk, cc, lanes, 3);
          const r00 = runLit(LIT_NOW, kk, cc, off, 3);
          if (!same(r0.S!, r00.S!) || !same(r0.sky!, r00.sky!) || !same(r0.LsF!, r00.Ls!)) noFar++;
          startsRun++;
        }
      }
      // The direct beam is today's times e^(-sG), s the frame's own strength (l4.x), exactly.
      const r1 = runLit(LIT_NOW, k, c, on, 3);
      const eG = k.m.exp(N(k, [c.G]).mul(N(k, [on.l4.x])).mul(-1));
      if (!same(r1.LsF!, N(k, r1.Ls!).mul(eG).n)) beam++;
      // The light under decks: the bodies' light times the gain times `farDiffuseOf` (run apart from the lines, the same function).
      if (r1.underDecks) {
        const F = farLightInto({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 0 }, fitAt(CLOUD_LOOK.droplet), { y: ly }, { ...FAR_LIGHT });
        const sG = c.G * F.strength;
        const kd = farDiffuseOf(LIGHT_NUM, F.a, F.c, F.d, c.tau0 + c.R, sG, Math.exp(-sG)) * F.k;
        const sumU = r1.underDecks.reduce((a, b) => a + b, 0);
        // (Where the curve's light is a sliver, under a millionth, single floats may round it to nought: neither way is wrong there.)
        if (kd === 0 ? sumU !== 0 : kd > 1e-6 && !(sumU > 0)) underBad++;
        if (sumU > 0) underOn++;
        worstUnder = Math.max(worstUnder, kd);
      }
      const dk = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly), 3);
      if (c.O > 0 && c.openness > 0 && dk.sky![0] > dk.sky0![0]) deckOn++;
      // At half the strength, in doubles: the light under decks is the bodies' light (both suns toward white, the moon times
      // `moonLight`) times the gain times the curve on the strength-scaled G, and it reaches the source beside the sky's light alone,
      // times the albedo (never the depth light or the sky's share).
      if (!k.single) {
        const half = lanesFor({ longShadows: 0.5, longDiffuse: 1, deckSky: 0, deepLight: 0 }, ly, 0.5);
        const h1 = runLit(LIT_NOW, k, c, half, 3);
        const h0 = runLit(LIT_NOW, k, c, lanesFor({ longShadows: 0.5, longDiffuse: 0, deckSky: 0, deepLight: 0 }, ly, 0.5), 3);
        const sG = c.G * 0.5;
        const kd = farDiffuseOf(LIGHT_NUM, half.l5.x, half.l5.z, half.l5.w, c.tau0 + c.R, sG, Math.exp(-sG)) * half.l7.w;
        // (The bodies' light worked from the case, never taken from the lines' own: `bodiesLightOf`.)
        const want = bodiesLightOf(c, half.l11).map((x) => x * kd);
        const errU = Math.max(...want.map((w, i) => Math.abs(h1.underDecks![i] - w) / Math.max(1e-30, Math.abs(w))));
        const errS = Math.max(...[0, 1, 2].map((i) => Math.abs(h1.S![i] - h0.S![i] - h1.underDecks![i] * half.l2.w) / Math.max(1e-12, Math.abs(h1.S![i]))));
        worstHalf = Math.max(worstHalf, Number.isFinite(errU) ? errU : 1, errS);
        // The deck's light over today's sky light: the sample's own column's share e^(-above d.z), the deck's depth from O times the
        // openness, today's sky light itself (in doubles, the same functions), at "skyAbove"'s start and, every other case, at 0.6 (so
        // the own column's share is seen to take it).
        const dl = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly);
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
  ok(worstHalf < 1e-9, `at half the strength the light under decks is the beam's bodies' light times the gain times the curve on half of G, and it joins the source beside the sky's light, times the albedo alone (worst ${worstHalf.toExponential(1)})`);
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

// ---------------------------------------------------------------- 6. failure 17, measured (not gated)
{
  // The foundation's failure 17: today's octaves fall exponentially, the two-stream like one over the depth, so beside them any far term
  // brightens a deep sample as G grows. At the look's starts, a 35-degree sun, the view side-on (cosine 0), a heart (the profile's depth
  // one, its height a half): the sun's part of the light (the beam through the far cloud and the light under decks; the sky's taken out)
  // at G over the same at no G. Waves 7a (the cap) and 7c (the deep light on the curve) are its cures, his pick (question 11).
  const k = kits[1];
  const ly = Math.sin((35 * Math.PI) / 180);
  const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 0 }, ly, 1);
  const rows: string[] = [];
  let brighter = 0;
  for (const tl of [1, 5, 10, 22.2, 50]) {
    const at = (G: number): number => {
      const c: LitCase = { tau0: tl, R: 0, G, O: 0, tauN: tl, d: [0, 1023 + 0.5, 0, 0], cL: 0, y: 2000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 };
      const r = runLit(LIT_NOW, k, c, on, 3);
      return r.S![1];
    };
    const g0 = at(0);
    const row = [1, 3.5, 10, 40].map((G) => at(G) / g0);
    if (row.some((x) => x > 1)) brighter++;
    rows.push(`tauL ${tl}: ${row.map((x) => (x >= 10 ? x.toFixed(0) : x.toFixed(2))).join(' / ')}`);
  }
  console.log(`failure 17 (G 1 / 3.5 / 10 / 40 over no G, a heart side-on, 35-degree sun): ${rows.join('; ')}`);
  ok(true, `failure 17 measured on wave 7's own lines (the deep light chosen away; 7c's answer in section 12): a deep sample brightens as cloud is added toward the light at ${brighter} of 5 depths (${rows.join('; ')})`);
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
  ok(probe.programs === 'refused' && /no such field \(reads, bake, calm, jump, hero, whole, laid\)/.test(String(probe.why)), `the programs probe refuses \`long\` in words (${String(probe.why).slice(0, 80)})`);
  const groups = marchDialGroups();
  const shadows = groups.find((g) => g.title === CLOUD_SHADOWS_GROUP)!;
  const byKey = (key: string): Any => shadows.dials.find((d) => d.key === `tune.march.${key}`);
  ok(byKey('longShadows').label === 'On lower clouds' && byKey('longDiffuse').label === 'Light under decks' && byKey('deckSky').label === "A deck's underside lights the cloud below", "the dials in \"Cloud shadows\" by their plain names: On lower clouds (now a strength), Light under decks, A deck's underside lights the cloud below");
  ok(['longDiffuse', 'deckSky', 'longShadows'].every((k) => byKey(k).note.length > 30 && byKey(k).idle() === null), 'each note says what it does, and at the starts none is idle');
  {
    const was = CLOUD_TUNE.longShadows;
    CLOUD_TUNE.longShadows = 0;
    const why = byKey('longDiffuse').idle();
    CLOUD_TUNE.longShadows = was;
    ok(why === 'needs On lower clouds above 0', `the light under decks says it needs the far part while that is at nought (${why})`);
  }
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  ok(/longDiffuse/.test(readme) && /deckSky/.test(readme) && /march\.pass\.bake\.far/.test(readme), "the README's debug lines name the new dials and the far part's numbers (`clouds().march.pass.bake.far`)");
}

// ================================================================ wave 7c: the deep light on the physics curve
/** The sun's part of a lit sample's light alone: the case with no sky's light and no ground's (the source is then beam, light under decks
 * and deep light, times the albedo). */
const sunOnly = (c: LitCase): LitCase => ({ ...c, amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] });
/** The curve's peak (its slant depth) at a light's height, from the game's own curve (`deepLightOf`), on a 0.01 grid. */
const peakOf = (ly: number): number => {
  const F = farAt(CLOUD_LOOK.droplet, ly);
  let best = -1;
  let at = 0;
  for (let s = 0; s < 12; s += 0.01) {
    const v = deepLightOf(LIGHT_NUM, F.a, F.c, F.d, s, Math.exp(-s));
    if (v > best) {
      best = v;
      at = s;
    }
  }
  return at;
};
/**
 * The near depth past which more far cloud only dims a sample at a light's height, on a 0.01 grid, from the game's own functions: a trace of
 * far cloud put before it, the deep light through it and the light under decks against the deep light with none. The curve's peak, but that
 * a trace of cloud's light under decks stands an optical depth on (its depth over the share it took), so a little past it.
 */
const dimsOf = (ly: number): number => {
  const F = farAt(CLOUD_LOOK.droplet, ly);
  const G = 1e-4;
  let at = 0;
  for (let s = 0; s < 12; s += 0.01) {
    const none = deepLightOf(LIGHT_NUM, F.a, F.c, F.d, s, Math.exp(-s));
    if (none * Math.exp(-G) + farDiffuseOf(LIGHT_NUM, F.a, F.c, F.d, s, G, Math.exp(-G)) > none) at = s + 0.01;
  }
  return at;
};

// ---------------------------------------------------------------- 8. its numbers, lane, dial and curve
{
  const s35 = Math.sin((35 * Math.PI) / 180);
  const F = farAt(5, s35);
  ok(Math.abs(F.deep - s35 / Math.PI) < 1e-16 && F.deep === F.k, `the deep light's gain is "Deep light" times mu0 over pi (${f4(F.deep)} at a 35-degree sun), the light under decks' own constant`);
  const lowSun = farAt(5, 0.03, { longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0.5 }).deep;
  ok(farAt(5, s35, { longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }).deep === 0 && farAt(5, s35, { longShadows: 0, longDiffuse: 0, deckSky: 0, deepLight: 1 }).deep === F.deep && Math.abs(lowSun - (0.5 * FAR_MU_LEAST) / Math.PI) < 1e-17, "nought at the dial's nought; the far part's dials not in it (the near cloud's own light); mu0 held at 0.1 as the far part's");
  ok(DEEP_LANES.has('u.l13.z') && DEEP_LANES.size === 1 && leanDropped('u.l13.z') && !FAR_LANES.has('u.l13.z'), "l13.z joins the lean suites' sets beside the far part's (`DEEP_LANES`), left out of their comparisons with older commits by name");
  const T = CLOUD_TUNE as Any;
  ok(T.deepLight === 1 && CLOUD_TUNE_RANGE.deepLight.join() === '0,1', '"Deep light" starts on (his rule: a new slider lands on), a share 0 to 1');
  const said = tuneMarch({ deepLight: 3 });
  const held = T.deepLight;
  tuneMarch({ deepLight: 1 });
  ok(said.length === 1 && held === 1 && T.deepLight === 1, `the console holds it to its range (${said[0]})`);
  // Its place: "The look", right after the octaves' last dial, its key the march's; in no other group.
  const groups = marchDialGroups();
  const look = groups.find((g) => g.title === 'The look')!;
  const at = look.dials.findIndex((d) => d.key === 'tune.march.deepLight');
  const dial = look.dials[at] as Any;
  ok(at > 0 && look.dials[at - 1].key === 'tune.look.octaveBase' && groups.filter((g) => g.dials.some((d) => d.key === 'tune.march.deepLight')).length === 1, `"Deep light" stands in "The look" right after the octaves' last dial (${look.dials[at - 1]?.key}), and nowhere else`);
  ok(dial.label === 'Deep light' && dial.kind === 'number' && dial.min === 0 && dial.max === 1 && dial.note.length > 30 && dial.get() === 1, `its plain name, range, start and what it does (${String(dial.note).slice(0, 70)}...)`);
  // The curve: the far part's own. Behind far cloud that lets no beam through at all, a sample's light under decks is the deep light's
  // curve at the whole depth, near and far (over sizes, heights and depths): one curve goes over into the other as far cloud grows.
  // (The deep light leaves the floor at nought to the march's lift, and in doubles it never reads under nought on this grid.)
  let apart = 0;
  let under = 0;
  for (const d of [5, 20, 50])
    for (const mu of [0.05, 0.1, 0.35, 0.5, 0.7, 1]) {
      const G = farAt(d, mu);
      for (let s = 0; s < 3000; s = s < 0.01 ? s + 0.001 : s * 1.07) {
        const v = deepLightOf(LIGHT_NUM, G.a, G.c, G.d, s, Math.exp(-s));
        if (v < 0) under++;
        if (Math.abs(farDiffuseOf(LIGHT_NUM, G.a, G.c, G.d, s, 40, 0) / deepLightOf(LIGHT_NUM, G.a, G.c, G.d, s + 40, 0) - 1) > 1e-14) apart++;
      }
    }
  const lightText = readFileSync(join(root, 'src/sky/clouds/cloudLight.ts'), 'utf8').replace(/\r\n/g, '\n');
  const deepBody = lightText.slice(lightText.indexOf('export function deepLightOf<N>('), lightText.indexOf('\n}\n', lightText.indexOf('export function deepLightOf<N>(')));
  const noFloor = !/o\.max\(/.test(deepBody);
  ok(apart === 0 && under === 0 && noFloor, `the deep light's curve is the far part's own: behind cloud that lets no beam through, the light under decks is that curve at the whole depth (${apart} apart), never under nought (${under}), with no floor of its own (the march's lift is the floor)`);
}

// ---------------------------------------------------------------- 9. "Deep light" at nought: wave 7's lit sample to the bit
const trace7: number[] = [];
{
  const cases = Array.from({ length: 96 }, litCase);
  const lightYs = [0.5, 0.17, 0.85, -0.05];
  // (The light under decks' own form is 22 December's, so it stands at nought where the bits are held; the same sets with it on, after.)
  const sets: FarDials[] = [{ longShadows: 1, longDiffuse: 0, deckSky: 1, deepLight: 0 }, { longShadows: 0, longDiffuse: 0, deckSky: 0, deepLight: 0 }, { longShadows: 0.6, longDiffuse: 0, deckSky: 1, deepLight: 0 }];
  let apart = 0;
  let worstUnder = 0;
  let restApart = 0;
  let deepOn = 0;
  let runs = 0;
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const ly = lightYs[i % lightYs.length];
    for (let si = 0; si < sets.length; si++) {
      // (At the strengths wave 7 drew these sets at, its slider's own, which the recorded trace is of.)
      const lanes = lanesFor(sets[si], ly, sets[si].longShadows);
      for (const bake of [3, 0]) {
        // (The card's exp a last place over and under on wave 7's starts, where a product by e^(-0) would show.)
        for (const k of si === 0 ? [...kits, ...CARD_KITS] : kits) {
          const now = runLit(LIT_NOW, k, c, lanes, bake);
          if (!now.deep!.every((x) => Object.is(x, 0))) deepOn++;
          const w7 = LIT_W7 ? runLit(LIT_W7, k, c, lanes, bake) : null;
          // (The trace is wave 7's own answers where git hands its lines over, today's where it cannot.)
          if (k === kits[0] || k === kits[1]) trace7.push(...(w7 ?? now).S!, ...(w7 ?? now).sky!, ...(w7 ?? now).LsF!);
          if (w7) {
            const parts = ['S', 'sky', 'sky0', 'Ls', 'LsF'] as const;
            if (!parts.every((p) => same(now[p]!, w7[p]!)) || (now.underDecks === null) !== (w7.underDecks === null) || (now.underDecks !== null && !same(now.underDecks, w7.underDecks!))) apart++;
          }
          runs++;
        }
      }
      if (sets[si].longShadows > 0) {
        // The light under decks on, one even far cloud: the rest of the sample wave 7's to the bit, and that light within a hundredth of the
        // bodies' light times its gain (the slab's own answer, section 3).
        const lit = lanesFor({ ...sets[si], longDiffuse: 1 }, ly, sets[si].longShadows);
        const r = runLit(LIT_NOW, kits[1], c, lit, 3);
        const w7 = LIT_W7 ? runLit(LIT_W7, kits[1], c, lit, 3) : null;
        if (w7 && !(['sky', 'sky0', 'Ls', 'LsF'] as const).every((p) => same(r[p]!, w7[p]!))) restApart++;
        const tl = c.tau0 + c.R;
        const slab = slabOf({ a: lit.l5.x, c: lit.l5.z, d: lit.l5.w }, tl, c.G * lit.l4.x) * lit.l7.w;
        bodiesLightOf(c, lit.l11).forEach((x, j) => (worstUnder = Math.max(worstUnder, Math.abs(r.underDecks![j] - x * slab) / (x * lit.l7.w))));
      }
    }
  }
  if (LIT_W7) ok(apart === 0 && deepOn === 0, `"Deep light" and "Light under decks" at nought: the lit sample's source, sky light and beam are wave 7's (00066bc's lines, out of git) to the bit, in the bake and plain programs, at wave 7's starts, its noughts and between, in doubles, single floats and (at the starts) single floats with a card's exp a last place over and under (${apart} apart over ${runs}; the deep light's lift exactly nought in every run)`);
  ok(restApart === 0 && worstUnder > 0 && worstUnder < 0.01, `with "Light under decks" on and one even far cloud the sky light and the beam stay wave 7's to the bit (${restApart} apart) and the light under decks is the slab's own answer within a hundredth of the beam it stands for (${f4(worstUnder)})`);
  const h = createHash('sha256').update(Buffer.from(Float64Array.from(trace7).buffer)).digest('hex').slice(0, 12);
  console.log(`trace7 ${h}`);
  ok(h === BASE7_TRACE, `${LIT_W7 ? "the trace of today's lit lines at \"Deep light\"'s nought" : "git cannot hand wave 7's lines over: today's lit lines at \"Deep light\"'s nought give"} the trace recorded from 00066bc (${h})`);
  // What node cannot see (a card's exp at nought, a fused product and sum): the lift is chosen on its own lane, and it joins the source as
  // one more sum after today's, before the albedo, so today's products and sums keep their shape.
  ok(/const deep = select\(L13\.z\.greaterThan\(0\), max\(deepB\.sub\(LsF\.mul\(dl\)\), vec3\(0\)\), vec3\(0\)\)/.test(LIT_NOW_TEXT) && /const S = LsF\.mul\(dl\)\.add\(ambF\)\.add\(bounce\.mul\(float\(1\)\.sub\(dY\)\)\)\.add\(deep\)\.mul\(L2\.w\)/.test(LIT_NOW_TEXT), "the lift is a choice on its gain's lane (L13.z), never a product by a nought, and joins the source after today's sums, before the albedo: today's products and sums keep their shape");
  // At "Deep light" 1 with nothing past the reach (G and R nought) a bake program's deep light and its lift are the plain program's to
  // the bit, in a card's exp a last place over and under too: the deep light is taken through the far cloud by a choice on sG over
  // nought, as the beam is, never by a product with e^(-0), so the starts keep their exactness where nothing lies past the reach.
  // (Its cases taken from the stream and the stream put back, so the sections after it draw the cases they drew before.)
  const seedWas = seed;
  let deepApart = 0;
  let deepRuns = 0;
  for (let i = 0; i < 48; i++) {
    const c: LitCase = { ...litCase(), G: 0, R: 0 };
    const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }, lightYs[i % lightYs.length]);
    for (const k of [...kits, ...CARD_KITS]) {
      const inBake = runLit(LIT_NOW, k, c, lanes, 3);
      const inPlain = runLit(LIT_NOW, k, c, lanes, 0);
      if (!same(inBake.deepB!, inPlain.deepB!) || !same(inBake.deep!, inPlain.deep!) || inBake.deepB!.every((x) => x === 0)) deepApart++;
      deepRuns++;
    }
  }
  seed = seedWas;
  ok(deepApart === 0, `with nothing past the reach a bake program's deep light and its lift are the plain program's to the bit, in doubles, single floats and single floats with a card's exp a last place over and under (${deepApart} apart over ${deepRuns}): the far cloud's e^(-sG) a choice on sG over nought`);
}

// ---------------------------------------------------------------- 10. the rule as written, the look kept, every program
{
  const k = kits[1];
  const cases = Array.from({ length: 120 }, litCase);
  const lightYs = [0.5, 0.17, 0.85, 0.03, 1];
  let worstRule = 0;
  let worstB = 0;
  let kept = 0;
  let lifted = 0;
  let plainLifted = 0;
  let plainBad = 0;
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const ly = lightYs[i % lightYs.length];
    for (const dd of [1, 0.5]) {
      const on = lanesFor({ longShadows: i % 3 === 0 ? 0.5 : 1, longDiffuse: 1, deckSky: 1, deepLight: dd }, ly);
      const off = lanesFor({ longShadows: i % 3 === 0 ? 0.5 : 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly);
      for (const bake of [3, 0]) {
        const r1 = runLit(LIT_NOW, k, c, on, bake);
        const r0 = runLit(LIT_NOW, k, c, off, bake);
        const sun = r1.LsF!.map((x, j) => x * r1.dl![0]);
        // The rule: the lift is what the curve gives over the octaves' light where it gives more, a colour at a time.
        const lift = r1.deepB!.map((x, j) => Math.max(x - sun[j], 0));
        worstRule = Math.max(worstRule, ...lift.map((x, j) => Math.abs(r1.deep![j] - x) / Math.max(1e-12, Math.abs(r1.S![j]))));
        worstRule = Math.max(worstRule, ...[0, 1, 2].map((j) => Math.abs(r1.S![j] - r0.S![j] - r1.deep![j] * on.l2.w) / Math.max(1e-12, Math.abs(r1.S![j]))));
        // The deep light itself: the bodies' light worked from the case (`bodiesLightOf`, section 5's), times the gain, times the curve
        // at the near depth, through the far cloud's e^(-sG) as the beam (bake programs only).
        const sG = bake > 0 ? c.G * on.l4.x : 0;
        const curve = deepLightOf(LIGHT_NUM, on.l5.x, on.l5.z, on.l5.w, c.tau0 + (bake > 0 ? c.R : 0), Math.exp(-(c.tau0 + (bake > 0 ? c.R : 0))));
        const want = bodiesLightOf(c, on.l11).map((x) => x * curve * on.l13.z * (sG > 0 ? Math.exp(-sG) : 1));
        worstB = Math.max(worstB, ...want.map((w, j) => Math.abs(r1.deepB![j] - w) / Math.max(1e-30, Math.abs(w), Math.abs(r1.deepB![j]))));
        // The octaves kept to the bit wherever they are the brighter in every colour.
        if (r1.deepB!.every((x, j) => x <= sun[j])) {
          if (!same(r1.S!, r0.S!)) kept++;
        } else if (bake > 0) lifted++;
        else if (r1.deep!.some((x) => x > 0)) plainLifted++;
        if (bake === 0 && r1.underDecks !== null) plainBad++;
      }
    }
  }
  ok(worstRule < 1e-12 && worstB < 1e-12, `the rule as written: the source is today's plus the lift, the curve's light over the octaves' where it is more, a colour at a time (worst ${worstRule.toExponential(1)}); the deep light the bodies' light times its gain times the curve at the near depth, through the far cloud's e^(-sG) as the beam (worst ${worstB.toExponential(1)})`);
  ok(kept === 0 && lifted > 0 && plainLifted > 0 && plainBad === 0, `where the octaves are the brighter in every colour the source is today's to the bit (${kept} apart); the curve lifts the others, in the bake programs (${lifted}) and the plain ones too (${plainLifted}), the plain ones with no far part (${plainBad})`);
  // The look kept (the march's own lines, one light, every light height, view, profile, first steps' depth and height up the layer): at a
  // near depth of 0.3 or less nothing moves, and looking within 8 degrees of the light (the silver lining and the glow round the sun)
  // nothing moves to a near depth of 4. (One light: the stand-in's second sun stands at a wider angle than Tatooine's 1.5 degrees.)
  let movedSkin = 0;
  let movedSun = 0;
  let lookRuns = 0;
  for (const ly of [0.02, 0.1, 0.26, 0.5736, 0.866, 1]) {
    const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }, ly);
    const off = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly);
    for (const [cs, taus, tally] of [[[-1, -0.5, 0, 0.5, 0.9, 1], [0, 0.1, 0.2, 0.3], 'skin'], [[0.99, 0.995, 1], [0.5, 1, 2, 3, 4], 'sun']] as [number[], number[], string][])
      for (const cL of cs)
        for (const tl of taus)
          for (const nf of [0, 0.5, 1])
            for (const [dim, dY] of [[0, 0], [0.5, 0.5], [1, 1], [1, 0]]) {
              const c: LitCase = { tau0: tl, R: 0, G: 0, O: 0, tauN: tl * nf, d: [0, Math.floor(dim * 1023) + Math.min(dY, 0.999), 0, 0], cL, y: 2000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0.1, 0.1, 0.2], [0.1, 0.1, 0.1], [0.05, 0.05, 0.05]], msCam: 0.1, openness: 1 };
              const a = runLit(LIT_NOW, k, c, on, 3);
              const b0 = runLit(LIT_NOW, k, c, off, 3);
              if (!same(a.S!, b0.S!)) {
                if (tally === 'skin') movedSkin++;
                else movedSun++;
              }
              lookRuns++;
            }
  }
  ok(movedSkin === 0 && movedSun === 0, `the octaves keep the lit skin (near depth 0.3 or less, any sun, view and profile: ${movedSkin} moved) and the silver lining and the glow round the sun (within 8 degrees of the light, to near depth 4: ${movedSun} moved), to the bit, over ${lookRuns} samples`);
}

// ---------------------------------------------------------------- 11. the gate: more cloud toward the light only dims a deep sample
{
  // The march's own lines in doubles (a quarter of the cases again in single floats past the peak), "Deep light" at 1 against 0 (wave 7's
  // lines), over light heights 0.02 to 1 (held at 0.1), views -1 to 1, near depths 0 to 240 (live steps and R), first steps' depth 0 to
  // the whole, the profile and the height up the layer, both suns and the moon, the far part's strength 1 and a half (handed in) and the
  // frame's own at each height (the slider times it, 0.05 to 1), and "Light under decks" 1, a half and nought; the sun's part alone (no
  // sky's or ground's light), over far depths 0 to 300.
  const Gs = [0, 0.05, 0.2, 0.5, 1, 2, 3.5, 6, 10, 20, 40, 100, 300];
  const lys = [0.02, 0.05, 0.1, 0.17, 0.3, 0.5, 0.5736, 0.7, 0.85, 1];
  const peaks = new Map(lys.map((ly) => [ly, dimsOf(ly)] as [number, number]));
  {
    // Where "deep" starts: within a fifth of an optical depth of the curve's peak at every sun, and in between nothing rises by a thousandth.
    let gap = 0;
    let back = 0;
    let most = 0;
    for (const ly of lys) {
      const F = farAt(CLOUD_LOOK.droplet, ly);
      const from = peakOf(ly);
      gap = Math.max(gap, peaks.get(ly)! - from);
      back = Math.max(back, from - peaks.get(ly)!);
      for (let s = from; s < peaks.get(ly)!; s += 0.02) {
        const none = curveOf(F, s);
        for (let G = 0.01; G < 50; G *= 1.2) most = Math.max(most, (none * Math.exp(-G) + farDiffuseOf(LIGHT_NUM, F.a, F.c, F.d, s, G, Math.exp(-G))) / none - 1);
      }
    }
    ok(gap < 0.2 && back <= 0.0101 && most < 1e-3 && [...peaks.values()].every((x) => x < 3.06), `more far cloud only dims a sample past a near depth of ${[...peaks.values()].map((x) => x.toFixed(2)).join(', ')} at the suns of this section, at most ${gap.toFixed(2)} past the curve's own peak; between the two it brightens by at most ${(100 * most).toFixed(3)}%`);
  }
  let cases = 0;
  let deepCases = 0;
  let deepRises = 0;
  let singleRises = 0;
  let singleRuns = 0;
  let worse = 0;
  let w7Deep = 0;
  let skinRises = 0;
  let worstDeep = { r: 1, at: '' };
  const skinBy = new Map<number, number>();
  for (let i = 0; i < 480; i++) {
    const ly = lys[i % lys.length];
    const tau0 = pick([0, rnd() * 0.5, rnd() * 3]);
    const R = pick([0, rnd() * 2, rnd() * 6, rnd() * 40, rnd() * 240]);
    const c: LitCase = sunOnly({ ...litCase(), tau0, R, tauN: rnd() * (tau0 + R) * pick([0, 1, 1]), cL: pick([-1, 1, 0.9, rnd() * 2 - 1, rnd() * 2 - 1]) });
    const dials: FarDials = { longShadows: pick([1, 1, 0.5]), longDiffuse: pick([1, 1, 0.5, 0]), deckSky: 1, deepLight: 1 };
    const deep = tau0 + R >= peaks.get(ly)!;
    // (The slider's own strength handed in, then the frame's: the slider times the light's held height.)
    for (const strength of [dials.longShadows, undefined]) {
      const on = lanesFor(dials, ly, strength);
      const w7 = lanesFor({ ...dials, deepLight: 0 }, ly, strength);
      const run = (k: Kit, lanes: typeof on): number[][] => Gs.map((G) => runLit(LIT_NOW, k, { ...c, G }, lanes, 3).S!);
      const a = run(kits[1], on);
      const b = run(kits[1], w7);
      cases++;
      if (deep) deepCases++;
      let rose = false;
      let peakR = 1;
      let w7rose = false;
      for (let j = 1; j < Gs.length; j++)
        for (let ch = 0; ch < 3; ch++) {
          const up = a[j][ch] - a[j - 1][ch];
          const up7 = b[j][ch] - b[j - 1][ch];
          const tol = 1e-12 * Math.max(Math.abs(a[j - 1][ch]), 1e-300);
          if (up > tol) {
            rose = true;
            peakR = Math.max(peakR, a[j][ch] / a[0][ch]);
          }
          if (up7 > 1e-12 * Math.max(Math.abs(b[j - 1][ch]), 1e-300)) w7rose = true;
          // Never brighter than wave 7 makes it, step for step.
          if (up > up7 + 1e-12 * Math.max(Math.abs(a[j - 1][ch]), Math.abs(b[j - 1][ch]), 1e-300)) worse++;
        }
      if (deep && rose) {
        deepRises++;
        if (peakR > worstDeep.r) worstDeep = { r: peakR, at: `ly ${ly}, tauL ${f3(tau0 + R)}, c ${f3(c.cL)}` };
      }
      if (deep && w7rose) w7Deep++;
      if (!deep && rose) {
        skinRises++;
        skinBy.set(ly, Math.max(skinBy.get(ly) ?? 1, peakR));
      }
      if (deep && i % 4 === 0) {
        const s = run(kits[0], on);
        singleRuns++;
        for (let j = 1; j < Gs.length; j++) for (let ch = 0; ch < 3; ch++) if (s[j][ch] - s[j - 1][ch] > 4 * 1.2e-7 * Math.abs(s[j - 1][ch])) singleRises++;
      }
    }
  }
  ok(deepCases > 150 && deepRises === 0 && singleRises === 0, `the gate: past that depth (near depth ${[...peaks.values()].map((x) => x.toFixed(2)).join(' to ').replace(/ to .* to /, ' to ')}), "Deep light" at 1, no sample brightens as cloud is added toward the light, over ${deepCases} deep samples of ${cases} (${deepRises} rise; ${singleRuns} again in single floats, ${singleRises} rise past four last places), where wave 7 brightens ${w7Deep} of them`);
  ok(worse === 0, `nowhere does the deep light brighten a sample more than wave 7's own lines do, step for step (${worse})`);
  const skin = [...skinBy.entries()].sort((x, y) => x[0] - y[0]).map(([ly, r]) => `sun ${Math.round((Math.asin(ly) * 180) / Math.PI)} deg ${f3(r)}`);
  // (The lit skin's residual, under the curve's peak, is printed, not gated: wave 7's own, the deep light only lessens it; his look
  // decides.)
  console.log(`the lit skin's residual (under the curve's peak, wave 7's thin far cloud spread as even light): ${skinRises} of ${cases - deepCases} samples brighten, most ${skin.join(', ') || 'none'}`);
}

// ---------------------------------------------------------------- 12. failure 17 with 7c's answer; the hearts and shaded sides
{
  const k = kits[1];
  const ly = Math.sin((35 * Math.PI) / 180);
  const rowsOf = (deepLight: number): number[][] => {
    const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight }, ly, 1);
    return [1, 5, 10, 22.2, 50].map((tl) => {
      const at = (G: number): number => runLit(LIT_NOW, k, { tau0: tl, R: 0, G, O: 0, tauN: tl, d: [0, 1023 + 0.5, 0, 0], cL: 0, y: 2000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 }, on, 3).S![1];
      const g0 = at(0);
      return [1, 3.5, 10, 40].map((G) => at(G) / g0);
    });
  };
  const fmt = (r: number[][]): string => [1, 5, 10, 22.2, 50].map((tl, i) => `tauL ${tl}: ${r[i].map((x) => (x >= 10 ? x.toFixed(0) : x.toFixed(2))).join(' / ')}`).join('; ');
  const w7 = rowsOf(0);
  const c7 = rowsOf(1);
  console.log(`failure 17, wave 7: ${fmt(w7)}`);
  console.log(`failure 17, 7c:     ${fmt(c7)}`);
  ok(c7.every((r) => r.every((x) => x <= 1)) && w7[4][1] > 100, `failure 17's table with 7c's answer: at G 1, 3.5, 10 and 40 over no G a heart only dims (${fmt(c7)}), where wave 7 gave up to ${w7[4][1].toFixed(0)} times`);
  // The hearts and shaded sides against the reference's photon count (`w7-reference.md` section 5, its tables
  // `w7\reference\out\mc\<scene>-final.json`: the mean intensity of all diffuse light from the whole medium, per steradian, sun irradiance
  // one), on the march's own lines: the view side-on, a heart's profile for hearts and none for the rest, the first steps' depth the
  // whole, the sun's part per unit of its light.
  const MC: [string, number, number, number, number][] = [
    // [point, light height, near depth (fine), far depth (fine), the count]
    ['Tatooine heart1', 0.5736, 22.89, 0, 0.120], ['Tatooine heart2', 0.5736, 13.41, 0, 0.104], ['Tatooine heart3', 0.5736, 13.25, 0, 0.114],
    ['Tatooine shade1', 0.5736, 16.88, 0, 0.0505], ['Tatooine shade2', 0.5736, 18.03, 0, 0.0289], ['Tatooine shade3', 0.5736, 16.69, 0, 0.0320],
    ['Tatooine thick', 0.5736, 21.09, 0, 0.0175], ['Tatooine thick+300', 0.5736, 17.2, 0, 0.0335], ['Tatooine thick+700', 0.5736, 7.96, 0, 0.0748], ['Tatooine thick+1200', 0.5736, 1.44, 0, 0.137],
    ['L1 heart1', 0.5, 121.44, 0, 0.162], ['L1 heart2', 0.5, 41.59, 11.91, 0.0504], ['L1 shade1', 0.5, 60.69, 170.63, 0.0595], ['L1 shade2', 0.5, 52.38, 12.04, 0.0188],
    ['L2 heart1', 0.5, 3.02, 0, 0.0994], ['L2 heart2', 0.5, 3.67, 0, 0.0823],
    ['L2b heart1', 0.5, 79.81, 0, 0.0626], ['L2b heart2', 0.5, 70.69, 0, 0.0712], ['L2b shade1', 0.5, 55.63, 4.86, 0.0360], ['L2b shade2', 0.5, 61.25, 4.47, 0.0295],
  ];
  const lightOf = (name: string, ly: number, tl: number, G: number, deepLight: number): number => {
    const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight }, ly, 1);
    const ta = AIR_TA.map((t) => t + ly * 0.3 - 2 * 0.01);
    const heart = /heart/.test(name);
    const c: LitCase = { tau0: tl, R: 0, G, O: 0, tauN: tl, d: [0, (heart ? 1023 : 0) + 0.5, 0, 0], cL: 0, y: 2000, bodies: [ta.map((t) => 1 / t).concat(ly), [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 };
    return runLit(LIT_NOW, k, c, lanes, 3).S![1] / lanes.l2.w;
  };
  const rows: string[] = [];
  let logToday = 0;
  let log7c = 0;
  let tatIn = 0;
  const tatC = MC.filter(([n]) => /Tatooine (heart|shade)/.test(n)).map((m) => m[4]);
  for (const [name, ly, tl, G, mc] of MC) {
    const today = lightOf(name, ly, tl, G, 0);
    const c7 = lightOf(name, ly, tl, G, 1);
    logToday += Math.abs(Math.log(today / mc));
    log7c += Math.abs(Math.log(c7 / mc));
    if (/Tatooine (heart|shade)/.test(name) && c7 >= Math.min(...tatC) && c7 <= Math.max(...tatC)) tatIn++;
    rows.push(`${name} ${mc} / today ${today.toPrecision(2)} / 7c ${c7.toPrecision(2)}`);
  }
  const gmToday = Math.exp(logToday / MC.length);
  const gm7c = Math.exp(log7c / MC.length);
  console.log(`hearts and shaded sides (the count / today / 7c): ${rows.join('; ')}`);
  ok(gm7c < 3 && gm7c < gmToday / 4 && tatIn === 6, `the hearts and shaded sides come toward the photon count: off it by ${gm7c.toFixed(2)} times on the geometric mean of ${MC.length} points (today ${gmToday.toFixed(1)}), Tatooine's six inside the count's own range ${Math.min(...tatC)} to ${Math.max(...tatC)} (${tatIn} of 6); the gaps, a heart against its shaded side at one depth, reported`);
}

// ---------------------------------------------------------------- 13. the shade by the light's height
{
  type Writer = typeof farLightInto;
  const suns = [90, 60, 35, 20, 10, 5, 3, 0, -17];
  const sineOf = (deg: number): number => (deg === 90 ? 1 : Math.sin((deg * Math.PI) / 180));
  const fit = fitAt(5);
  const recordOf = (f: Writer, longShadows: number, y: number) => f({ longShadows, longDiffuse: 1, deckSky: 1, deepLight: 1 }, fit, { y }, { strength: 0.5, a: 0.5, c: 0.5, d: 0.5, k: 0.5, deck: 0.5, deckC: 0.5, deep: 0.5, g: 0.5, mu: 0.5 });
  /** Where a writer's strength is not the slider times the light's height held to a tenth, or the light under decks' gain not the height's. */
  const wrongOf = (f: Writer): string[] => {
    const wrong: string[] = [];
    for (const slider of [1, 0.5, 0.125, 0])
      for (const deg of suns) {
        const y = sineOf(deg);
        const F = recordOf(f, slider, y);
        const height = Math.max(y, 0.1);
        if (Math.abs(F.strength - slider * height) > 1e-15 || Math.abs(F.k - height / Math.PI) > 1e-15) wrong.push(`${slider} at ${deg} deg: ${F.strength}`);
      }
    return wrong;
  };
  const wrong = wrongOf(farLightInto);
  const at = (deg: number): number => recordOf(farLightInto, 1, sineOf(deg)).strength;
  ok(wrong.length === 0 && at(90) === 1 && at(5) === 0.1 && at(3) === 0.1 && at(-17) === 0.1, `the far part's strength is the slider times the light's height, held to a tenth: at 1, ${suns.map((d) => `${d} deg ${f3(at(d))}`).join(', ')}; the light under decks' gain is the height's alone, whatever the slider (${wrong.join('; ') || 'none wrong'})`);
  // The frame hands the bake that number: in its own lane, at the light's way of the frame.
  ok(suns.every((d) => lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }, sineOf(d)).l4.x === at(d)), "the frame writes it into the lane the bake's light is worked at (l4.x), at the light's own height");
  // The planted fault: the writer's own body with the height left out of that one line fails the same check, and as it stands it passes.
  const text = readFileSync(join(root, 'src/sky/clouds/cloudLight.ts'), 'utf8').replace(/\r\n/g, '\n');
  const from = text.indexOf('  const g = dropletMeanCosOf(fit);\n');
  const body = text.slice(from, text.indexOf('\n}\n', from));
  const names = ['dropletMeanCosOf', 'FAR_MU_LEAST', 'INV_PI', 'DIFFUSE_MU', 'dials', 'fit', 'light', 'out'];
  const writerOf = (b: string): Writer => (new Function(...names, b) as Any).bind(null, () => farAt(5, 0.5).g, FAR_MU_LEAST, 1 / Math.PI, DIFFUSE_MU);
  const faulty = body.replace('out.strength = s * mu;', 'out.strength = s;');
  ok(from > 0 && faulty !== body, 'the planted fault finds the line that takes the height');
  const caught = wrongOf(writerOf(faulty));
  ok(wrongOf(writerOf(body)).length === 0 && caught.length === 3 * (suns.length - 1), `with the height left out the check fails at every sun but the one overhead (${caught.length} of ${4 * suns.length}: ${caught[0]}, ...), and the body as it stands passes it`);
  // Failure 17's hearts at the strengths of the day: past the curve's peak more cloud toward the light only dims, at every sun.
  const k = kits[1];
  const rows: string[] = [];
  let rises = 0;
  for (const deg of [90, 60, 35, 15, 5]) {
    const ly = sineOf(deg);
    const on = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 0, deepLight: 1 }, ly);
    for (const tl of [5, 10, 22.2, 50]) {
      const lit = [0, 0.3, 1, 3, 10, 30, 100].map((G) => runLit(LIT_NOW, k, { tau0: tl, R: 0, G, O: 0, tauN: tl, d: [0, 1023 + 0.5, 0, 0], cL: 0, y: 2000, bodies: [[10, 9, 8, ly], [0, 0, 0, ly], [0, 0, 0, -0.5]], amb: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], msCam: 0.1, openness: 1 }, on, 3).S![1]);
      for (let j = 1; j < lit.length; j++) if (lit[j] > lit[j - 1]) rises++;
      if (tl === 10) rows.push(`${deg} deg ${lit.slice(1).map((x) => (x / lit[0]).toFixed(2)).join(' / ')}`);
    }
  }
  ok(rises === 0, `a heart 5 to 50 deep only dims as far cloud of depth 0.3 to 100 is added, at suns of 90 to 5 degrees (${rises} rise; 10 deep, over no far cloud: ${rows.join('; ')})`);
}

// ---------------------------------------------------------------- 14. a far shadow's edge: unlike far cells blended, the light and the depth apart
{
  // The bake hands a lit sample what G lets through and its depth, each blended from the far cells round it by the same shares
  // (`cloudSun.test.ts` runs the bake's own lines for that): at an edge, some cells deep and some empty, so the light is far over e to
  // the minus the blended depth. The gate again on such samples (`runLit`'s `E`), a cell at a time: a cell made deeper, any cell and
  // shares, the frame's own strength (the height in) and the slider's (the height out).
  const deepFrom = new Map<number, number>();
  const rounds = 700;
  const seedWas = seed;
  let deepRuns = 0;
  let rises = 0;
  let singleRises = 0;
  let w7Rises = 0;
  let edges = 0;
  let under = 0;
  for (let i = 0; i < rounds; i++) {
    const ly = pick([0.02, 0.1, 0.17, 0.3, 0.5, 0.7, 0.85, 1]);
    if (!deepFrom.has(ly)) deepFrom.set(ly, dimsOf(ly));
    const near = deepFrom.get(ly)! + rnd() * pick([2, 10, 60]);
    const shares = Array.from({ length: 8 }, () => rnd() ** 2);
    const whole = shares.reduce((a, b) => a + b, 0);
    const cells = shares.map(() => pick([0, 0, rnd() * 3, rnd() * 40, rnd() * 300]));
    const c: LitCase = sunOnly({ ...litCase(), tau0: Math.min(near, 3), R: Math.max(near - 3, 0), tauN: rnd() * near });
    const which = Math.floor(rnd() * cells.length);
    for (const strength of [undefined, pick([1, 0.5])]) {
      const on = lanesFor({ longShadows: strength ?? 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }, ly, strength);
      const w7 = lanesFor({ longShadows: strength ?? 1, longDiffuse: 1, deckSky: 1, deepLight: 0 }, ly, strength);
      const at = (k: Kit, lanes: typeof on, more: number): number[] => {
        const g = cells.map((x, j) => (j === which ? x + more : x));
        const G = g.reduce((a, x, j) => a + (x * shares[j]) / whole, 0);
        const E = g.reduce((a, x, j) => a + (Math.exp(-lanes.l4.x * x) * shares[j]) / whole, 0);
        if (E > 1.5 * Math.exp(-lanes.l4.x * G) && E < 0.95) edges++;
        return runLit(LIT_NOW, k, { ...c, G, E }, lanes, 3).S!;
      };
      const more = [0, 0.05, 0.5, 2, 8, 30, 200];
      const a = more.map((m) => at(kits[1], on, m));
      const s = more.map((m) => at(kits[0], on, m));
      const b = more.map((m) => at(kits[1], w7, m));
      deepRuns++;
      for (let j = 1; j < more.length; j++)
        for (let ch = 0; ch < 3; ch++) {
          if (a[j][ch] > a[j - 1][ch] * (1 + 1e-12)) rises++;
          if (s[j][ch] > s[j - 1][ch] * (1 + 4 * 1.2e-7)) singleRises++;
          if (b[j][ch] > b[j - 1][ch] * (1 + 1e-12)) w7Rises++;
          if (!(a[j][ch] >= 0)) under++;
        }
    }
  }
  // The lit skin at such an edge (a near depth of 3 or less, the lit side of a cloud half in a far cloud's shadow): what a light blended over
  // the cells should give is each cell's own light, worked whole, and blended after. Held against that, the same lines with the curve worked
  // at the blended depth (as this wave first had it: the scattered light at its brightest where the beam is nearly whole) must fail.
  const atBlended = <N>(o: LightOps<N>, A: N, C: N, D: N, tauL: N, G: N, eG: N): N => {
    const T = (s: N): N => o.sub(o.div(o.add(A, o.mul(o.sub(o.k(1), A), o.exp(o.mul(o.mul(D, s), o.k(-1))))), o.add(o.k(1), o.mul(C, s))), o.exp(o.mul(s, o.k(-1))));
    return o.max(o.sub(T(o.add(tauL, G)), o.mul(eG, T(tauL))), o.k(0));
  };
  let skinRuns = 0;
  let skinOver = 0;
  let skinSum = 0;
  let faultOver = 0;
  let rim = 0;
  let rimCells = 0;
  let rimFault = 0;
  const k64 = kits[1];
  for (let i = 0; i < 500; i++) {
    const ly = pick([0.1, 0.17, 0.3, 0.5, 0.7, 0.85, 1]);
    const near = rnd() * pick([0, 1, 3]);
    // (Any unlike cells; and, every other case, the plain edge of a cloud 100 deep, clear cells beside it.)
    const plain = i % 2 === 0;
    const shares = plain ? [rnd(), rnd()] : Array.from({ length: 8 }, () => rnd() ** 2);
    const whole = shares.reduce((a, b) => a + b, 0);
    const cells = plain ? [0, 100] : shares.map(() => pick([0, 0, rnd() * 3, rnd() * 40, rnd() * 300]));
    const c: LitCase = sunOnly({ ...litCase(), tau0: near, R: 0, tauN: near, cL: pick([0, -0.7, rnd() * 2 - 1]) });
    const strength = pick([undefined, 1]);
    const lanes = lanesFor({ longShadows: 1, longDiffuse: 1, deckSky: 1, deepLight: 1 }, ly, strength);
    const G = cells.reduce((a, x, j) => a + (x * shares[j]) / whole, 0);
    const E = cells.reduce((a, x, j) => a + (Math.exp(-lanes.l4.x * x) * shares[j]) / whole, 0);
    const S = runLit(LIT_NOW, k64, { ...c, G, E }, lanes, 3).S![1];
    const fault = runLit(LIT_NOW, k64, { ...c, G, E }, lanes, 3, {}, atBlended).S![1];
    const own = cells.reduce((a, x, j) => a + (runLit(LIT_NOW, k64, { ...c, G: x }, lanes, 3).S![1] * shares[j]) / whole, 0);
    const clear = runLit(LIT_NOW, k64, { ...c, G: 0 }, lanes, 3).S![1];
    skinRuns++;
    skinOver = Math.max(skinOver, S / own);
    skinSum += S / own;
    faultOver = Math.max(faultOver, fault / own);
    if (plain) {
      rim = Math.max(rim, S / clear);
      rimCells = Math.max(rimCells, own / clear);
      rimFault = Math.max(rimFault, fault / clear);
    }
  }
  ok(skinOver < 1.01 && skinSum / skinRuns > 0.9 && faultOver > 1.3, `the lit skin at a far shadow's edge is its cells' own light blended, never over it by a hundredth (at most ${skinOver.toFixed(4)} of it, ${(skinSum / skinRuns).toFixed(3)} on the mean of ${skinRuns} samples of unlike cells); with the curve at the blended depth the same check fails (${faultOver.toFixed(2)})`);
  ok(rim < 1.001 && rimCells < 1.001 && rimFault > 1.4, `round the shadow of a cloud 100 deep the skin is nowhere brighter than with no far cloud (at most ${rim.toFixed(4)} of it, the cells' own ${rimCells.toFixed(4)}); with the curve at the blended depth it stands at up to ${rimFault.toFixed(2)}`);
  // "On lower clouds" moved while the picture still holds the strength before: the slider moves the one lane the bake's light is worked at,
  // which the lit sample reads nowhere (section 4), so no half of the old strength ever stands beside a half of the new (a bright flash).
  const slid = [0, 1].map((s) => lanesFor({ longShadows: s, longDiffuse: 1, deckSky: 1, deepLight: 1 }, 0.5));
  const lanesMoved = Object.keys(slid[0]).flatMap((l) => (['x', 'y', 'z', 'w'] as const).filter((q) => slid[0][l][q] !== slid[1][l][q]).map((q) => `${l}.${q}`));
  ok(lanesMoved.join() === 'l4.x', `"On lower clouds" moves the bake's strength and nothing the march reads (${lanesMoved.join(', ')}): a cell shows the slider once it is baked again, its beam and its scattered light together`);
  seed = seedWas;
  ok(rises === 0 && singleRises === 0 && under === 0 && edges > 1000 && w7Rises > 100, `past the depth of section 11 a sample at a far shadow's edge only dims as any one far cell deepens, the light's height in the strength and out (${rises} and, in single floats, ${singleRises} rise over ${deepRuns} samples of eight unlike cells; ${edges} of their readings an edge, the light over one and a half times e to the minus the blended depth); with the deep light chosen away, wave 7's lines, ${w7Rises} do`);
  // At "On lower clouds"' nought the blended light is never looked at: today's to the bit whatever the picture still holds.
  let apart = 0;
  for (const k of [...kits, ...CARD_KITS])
    for (let i = 0; i < 40; i++) {
      const c = litCase();
      const off = lanesFor({ longShadows: 0, longDiffuse: 1, deckSky: 1, deepLight: 1 }, 0.5);
      if (!same(runLit(LIT_NOW, k, { ...c, E: rnd() }, off, 3).S!, runLit(LIT_NOW, k, { ...c, G: 0, E: 1 }, off, 3).S!)) apart++;
    }
  seed = seedWas;
  ok(apart === 0, `"On lower clouds" at nought: the light with far cloud and without is the same to the bit, whatever light the bake's picture still holds of the slider before (${apart} apart)`);
}

console.log(`\ncloudFar: ${checks} checks passed`);
