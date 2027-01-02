// The cabin wave (20 December, `A:\swg3js\port\pass3-design\clouds-rebuild\CABIN.md`; its causes in `regroup\cause-inside.md`,
// `cause-history.md` and `cause-check.md`, whose corrections win): no cloud inside a ship, a cockpit or a building while the camera
// is in it, and the right fog in front of near surfaces. Node builds no WGSL, so the march's own lines are taken out of
// `cloudMarch.ts` word for word and run over a stand-in of TSL's nodes, in the card's float32 and in doubles (`marchWalk.ts`: the
// loop's lines from a step's length to its cut sample, with the operations the graph hands its rules and the game's own
// `steadyShareOf` and `farStepOf`); the frame's reach is `main.ts`' own lines, run; what only the game hands over (the marks on a
// ship's materials, the pass's writer) is pinned as its text; the march before the wave is held by hashes of its lines recorded from a3d4a1b (sha1, base64, its
// first 16 characters; nothing here loads git).
//
// Run: node tools/swg/tests/cloudCabin.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CLOUD_TUNE, steadyShareOf, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_U, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { JUMP_NUM } from '../../../src/sky/clouds/cloudJump.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import RenderObject from 'three/src/renderers/common/RenderObject.js';
import { SEE_HULL, SEE_INSIDE, isSeeInside, isSeePerson, layerKindOf, markSeeInside, markSeePerson } from '../../../src/sky/air/airHazeMath.ts';
import { boxReachOf, createContext, updateContext, type FxFrameInput } from '../../../src/core/fx/context.ts';
import { isPersonMaterial } from '../../../src/world/personKeys.ts';
import { solidSignRunner } from './seeRun.ts';
import { tslLines } from './tslRun.ts';
import { GRAPH_CODE, GRAPH_TEXT, KITS, MAKERS, MARCH_TEXT, STEP_LINES, graphSlice, nd, walkRay, type Kit, type Nd, type WalkSample } from './marchWalk.ts';

const root = new URL('../../../', import.meta.url);
const text = (p: string): string => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
const src = (p: string): string => text(`src/${p}`);

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const hashOf = (s: string): string => createHash('sha1').update(s).digest('base64').slice(0, 16);

const march = MARCH_TEXT;
const graph = GRAPH_TEXT;
const code = GRAPH_CODE;
ok(graph.length > 10_000, 'the march graph is found');
type Run = (...a: unknown[]) => unknown;
const kindOf = (k: Kit): string => (k.single ? 'f32' : 'f64');

// ------------------------------------------------------------------------------------------------ 1. the last step cut at the surface
// (Cause 1, `cause-check.md`'s correction 1: since the 2016 march the one sample before a wall counted its whole step's fog and light.)
{
  // The lines `marchWalk.ts` walks, as the loop writes them: the step and its advance, the gap's carry (the band's start carried with
  // its end), and the end: the ray ends once its step starts at the surface, and a step that reaches past it is cut there, its sample
  // its share into the metres left (its own place less its lead's share of the metres cut), held to the band it was carried into.
  ok(/const lead = len\.mul\(select\(far, jit, steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T11\.z\)\)\)\.toVar\('swgCloudLead'\);\n\s*t\.addAssign\(rest\.add\(lead\)\);\n\s*rest\.assign\(len\.sub\(lead\)\);\n\s*dsNow\.assign\(len\);/.test(STEP_LINES), "the step's lead and its advance, as the loop writes them (`cloud2016.test.ts` section 2c runs the lead's share)");
  ok(/t\.assign\(select\(none, float\(1e9\), nx\.add\(t\.sub\(bandEnd\)\)\)\);\n\s*bandEnd\.assign\(select\(none, float\(2e9\), ne\)\);\n\s*bandFrom\.assign\(nx\);\n\s*\}\);/.test(STEP_LINES) && /const bandFrom = float\(tEnter\)\.toVar\('swgCloudBandFrom'\);/.test(code) && (code.match(/\bbandFrom\b/g) ?? []).length === 3, "the gap's carry takes the start of the band the sample is carried into with its end (the entry's to start)");
  // (The walk's end is the surface's, or nearer where the clouds that are walked end short of it on a look at the sky: `cloudBorder.test.ts`.)
  ok(/const walkEnd = walk === null \? maxT : walk\.end;/.test(code) && /end: min\(maxT, min\(ends, /.test(code) && /const stepFrom = t\.sub\(lead\)\.toVar\('swgCloudFrom'\);\n\s*If\(stepFrom\.greaterThanEqual\(walkEnd\), \(\) => \{\n\s*Break\(\);\n\s*\}\);\n\s*const over = max\(t\.add\(rest\)\.sub\(maxT\), 0\)\.toVar\('swgCloudOver'\);\n\s*const cut = \(kept !== null \? dsNow\.mul\(KEPT_LINES\) : dsNow\.sub\(over\)\)\.toVar\('swgCloudCut'\);\n\s*const tm = max\(t\.sub\(lead\.mul\(over\)\.div\(len\)\), bandFrom\)\.toVar\('swgCloudTm'\);$/.test(STEP_LINES), 'after the step and the carry: the ray ends once its step starts at the surface, a step that reaches past it is cut there, and its sample stands its share into the metres left, never before its band');
  const carryAt = code.indexOf("const nx = float(1e9).toVar('swgCloudNx');");
  ok(code.indexOf('dsNow.assign(len);', code.indexOf('const far = cs.greaterThanEqual(steps);')) < carryAt && carryAt < code.indexOf("const stepFrom = t.sub(lead).toVar('swgCloudFrom');") && code.indexOf(".toVar('swgCloudTm');") < code.indexOf('const p = dir.mul(tm)'), 'in that order in the loop: the step, the gap carried, the cut, and the sample read at `tm`');
  // The sample is lit over `cut`, never the whole step, and nothing else of the loop reads the step's length for its light.
  ok(code.includes('const add = stepLightOf(LIGHT_NODE, S, left, cut);') && code.includes("const e = exp(left.mul(cut).negate()).toVar('swgCloudE');") && !/stepLightOf\([^)]*dsNow\)|(sig|left)\.mul\(dsNow\)/.test(code), "the sample's light and what it lets through are worked over the cut metres");
  // The march before the wave, held by its lines' hashes (a3d4a1b): its light over the whole step, and the same lines with `cut` read
  // as `dsNow` are its own; its sample was `float(t)`, the place the walk reads as `t`.
  const lightNow = ['const add = stepLightOf(LIGHT_NODE, S, left, cut);', "const e = exp(left.mul(cut).negate()).toVar('swgCloudE');"].join('\n');
  ok(hashOf(lightNow.split('cut').join('dsNow').split('left').join('sig')) === 'B00FW3XSn/8VpxPk', "the light's two lines, with `cut` read as the step's length and what is left to the walk as the whole density, are a3d4a1b's (B00FW3XSn/8VpxPk)");

  const R = (() => {
    let a = 20261220 >>> 0;
    return (): number => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = a;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  })();
  /** Every sample whose step ends at or before the surface is the march's before the wave to the bit: the place it read and its whole
   * step (`float(t)` and `dsNow`). */
  const uncutWrong = (w: WalkSample[]): number => w.findIndex((s) => s.over === 0 && (!Object.is(s.tm, s.t) || !Object.is(s.cut, s.dsNow)));

  // Rays of one band from the ray's entry far past the surface, even steps, the start share and the steady reach as `writeDials` fills
  // t11; each step's sample and its metres, until the loop breaks. In float32 and doubles.
  let rays = 0;
  let samples = 0;
  let cutSteps = 0;
  let worstSum = 0;
  let worstAt = '';
  let bitWrong = '';
  let shapeWrong = '';
  let held = 0;
  for (const k of KITS) {
    for (let r = 0; r < 3000; r++) {
      const ds = [47, 5.9, 17, 1 + R() * 80][r % 4];
      const startAt = r % 5 === 0 ? 0 : Math.floor(R() * 16) / 16;
      const steady = r % 3 === 0 ? 0 : r % 3 === 1 ? 300 : R() * 600;
      const tEnter = r % 2 === 0 ? 0 : R() * 900;
      // The surface: a wall a few metres off (the cabin, the cockpit), anywhere in the first steps, or hundreds of metres on.
      const maxT = tEnter + (r % 4 === 0 ? 0.4 + R() * 3 : r % 4 === 1 ? R() * ds * 3 : R() * 1500) + 1e-3;
      const w = walkRay(k, { bands: [[tEnter, tEnter + 4000 * ds]], steps: 4000, farN: 0, evenReach: 4000 * ds, startAt, steady, maxT });
      rays++;
      samples += w.length;
      const at = uncutWrong(w);
      if (at >= 0) bitWrong ||= `${kindOf(k)} ray ${r} sample ${at}: ${w[at].tm} / ${w[at].cut} against ${w[at].t} / ${w[at].dsNow}`;
      let sum = 0;
      for (let i = 0; i < w.length; i++) {
        sum += w[i].cut;
        if (w[i].over === 0) continue;
        cutSteps++;
        // The cut step is the last, it starts in front of the surface, its metres reach the surface exactly (to a float32 unit of its
        // place), and its sample stands within them at the share it took of its whole step.
        const s = w[i];
        const tol = Math.max(1e-6, Math.abs(maxT) * 2.4e-7) * 4;
        const reaches = Math.abs(s.from + s.cut - maxT) <= tol;
        const within = s.tm >= s.from - tol && s.tm <= maxT + tol;
        const share = steadyShareOf(JUMP_NUM, startAt, s.from, steady);
        const atShare = Math.abs(s.tm - (s.from + share * s.cut)) <= tol + 1e-4 * s.cut;
        if (i !== w.length - 1 || !reaches || !within || !atShare || s.from >= maxT) shapeWrong ||= `${kindOf(k)} ray ${r}: sample ${i} of ${w.length}, from ${s.from} cut ${s.cut} at ${s.tm} (share ${share}), surface ${maxT}`;
        if (steady > 0 && s.from < steady && s.tm === s.from) held++;
      }
      // The metres counted are the ray's in-band metres up to the surface, whatever the share: no step past it, none in front lost.
      // Within the float's own rounding of the ray's place, carried step by step (float32: the place, the step's rest and lead and the
      // step's start each rounded once a step, four units of the last bit a step at the most, of the farthest number worked: the last
      // step's end, up to a step past the surface).
      const want = maxT - tEnter;
      const unit = 2 ** (Math.ceil(Math.log2(Math.max(maxT + ds, 1))) - 24);
      const allowed = k.single ? (w.length + 4) * 4 * unit : 1e-9 * Math.max(want, 1);
      if (Math.abs(sum - want) / allowed > worstSum) worstAt = `${kindOf(k)} tEnter ${tEnter} ds ${ds} share ${startAt} reach ${steady} surface ${maxT}: ${w.length} samples, ${sum} against ${want}`;
      worstSum = Math.max(worstSum, Math.abs(sum - want) / allowed);
    }
  }
  ok(bitWrong === '', `every sample whose step ends at or before the surface keeps its place and its whole step, to the bit, in float32 and doubles (${samples} samples over ${rays} rays)${bitWrong ? `: ${bitWrong}` : ''}`);
  ok(shapeWrong === '' && cutSteps > 4000, `the one step that reaches past the surface is the ray's last, starts in front of it, counts the metres to it and keeps its sample at its own share of them (${cutSteps} cut steps)${shapeWrong ? `: ${shapeWrong}` : ''}`);
  ok(worstSum <= 1 && held > 500, `the metres the samples count add up to the ray's own metres to the surface on every ray, within the float's rounding of the ray's place (worst ${worstSum.toFixed(3)} of what that rounding allows${worstSum > 1 ? `: ${worstAt}` : ''}), so a sample behind a wall whose step starts in front is counted and none past it is; within the steady reach the last sample stands at its step's start (${held})`);

  // Rays through one to three bands with gaps between them, far steps on where the even reach is short, the shares turned by tiles and
  // faded by the steady reach, the surface anywhere: in a band, in a gap, past the last. Every sample stands in a band, never in a gap
  // (a step carried over a gap and cut is held to the band it was carried into); no cut is under nought or over its step; and every
  // step that ends before the surface is the march's before the wave to the bit.
  let gapRays = 0;
  let gapSamples = 0;
  let gapCuts = 0;
  let heldToBand = 0;
  let outOfBand = '';
  let cutWrong = '';
  let gapBit = '';
  for (const k of KITS) {
    for (let r = 0; r < 3000; r++) {
      const nb = 1 + Math.floor(R() * 3);
      const bands: [number, number][] = [];
      let at = R() < 0.5 ? 0 : R() * 400;
      for (let b = 0; b < nb; b++) {
        const len = 20 + R() * 3000;
        bands.push([Math.fround(at), Math.fround(at + len)]);
        at += len + 5 + R() * 2000;
      }
      const last = bands[nb - 1][1];
      const kind = R();
      const g = Math.floor(R() * Math.max(nb - 1, 1));
      const b0 = bands[Math.floor(R() * nb)];
      const maxT = Math.fround(kind < 0.4 ? b0[0] + R() * (b0[1] - b0[0]) : kind < 0.7 && nb > 1 ? bands[g][1] + R() * (bands[g + 1][0] - bands[g][1]) : last + R() * 500);
      const evenReach = [12000, 800, 3000][r % 3];
      const w = walkRay(k, { bands, steps: [64, 128, 256][Math.floor(r / 3) % 3], farN: evenReach < 12000 ? 128 : 0, evenReach, startAt: Math.floor(R() * 16) / 16, steady: [0, 60, 300][r % 3 === 0 ? 0 : Math.floor(R() * 3)], jit: R(), maxT });
      gapRays++;
      gapSamples += w.length;
      const bAt = uncutWrong(w);
      if (bAt >= 0) gapBit ||= `${kindOf(k)} ray ${r} sample ${bAt}`;
      const iv = bands.map(([a, b]) => (k.single ? [Math.fround(a), Math.fround(b)] : [a, b]));
      for (const s of w) {
        if (!iv.some(([a, b]) => s.tm >= a && s.tm < b)) outOfBand ||= `${kindOf(k)} ray ${r}: a sample at ${s.tm} in no band of ${JSON.stringify(iv)}`;
        if (s.cut < 0 || s.cut > s.len) cutWrong ||= `${kindOf(k)} ray ${r}: cut ${s.cut} of a step of ${s.len}`;
        if (s.over > 0) {
          gapCuts++;
          if (iv.some(([a]) => s.tm === a && s.from < a)) heldToBand++;
        }
      }
    }
  }
  ok(outOfBand === '' && cutWrong === '' && gapBit === '' && heldToBand > 0, `over ${gapRays} rays through bands with gaps (${gapSamples} samples, ${gapCuts} cut steps, ${heldToBand} held to the start of the band they were carried into), every sample stands in a band, no cut is under nought or over its step, and every step that ends before the surface is the march's before the wave to the bit${outOfBand || cutWrong || gapBit ? `: ${outOfBand || cutWrong || gapBit}` : ''}`);
  // The review's ray (`cabin-review.md`, finding 2): three bands, a far step of 31.95 m carried over the gap from the first into the
  // second, the surface 4.2 m into the second. Its share of the 17.6 m cut put its sample in the gap, which counted no fog; held to the
  // second band's start, it counts them, and the metres in band up to the surface are what the samples count.
  {
    const bands: [number, number][] = [[350.7170715332031, 2010.41162109375], [2173.619140625, 3395.997314453125], [4841.31640625, 7031.47412109375]];
    const maxT = 2177.845703125;
    const w = walkRay(KITS[0], { bands, steps: 256, farN: 128, evenReach: 800, startAt: 0.6875, steady: 300, jit: 0.54686673078686, maxT });
    const s = w[w.length - 1];
    const counted = w.reduce((a, x) => a + x.cut, 0);
    const truth = bands[0][1] - bands[0][0] + (maxT - bands[1][0]);
    ok(s.over > 0 && s.from < bands[1][0] && s.tm === Math.fround(bands[1][0]) && Math.abs(s.cut - 17.6227) < 1e-3 && Math.abs(counted - truth) < 1e-2, `the review's ray: its cut step carried over the gap samples at the second band's start (${s.tm}), counting its ${s.cut.toFixed(2)} m; the samples count ${counted.toFixed(3)} m of band in front of the surface, the truth ${truth.toFixed(3)}`);
  }

  // The cabin's case, said in numbers (`cause-check.md`): a level ray's 47 m step, the camera in a cloud of density one (0.06 a metre),
  // a wall 3 m off, the start share nought (his `jitter: 0`, and every sample within the steady reach). The march before the wave let 6%
  // through; now the 3 m of air let 84%, the brute force's own answer.
  const sigma = 0.06;
  const cabin = walkRay(KITS[0], { bands: [[0, 256 * 47]], steps: 256, farN: 0, evenReach: 256 * 47, startAt: 0, steady: 300, maxT: 3 });
  const tNow = cabin.reduce((a, c) => a * Math.exp(-sigma * c.cut), 1);
  const tBefore = Math.exp(-sigma * 47);
  const tTrue = Math.exp(-sigma * 3);
  ok(cabin.length === 1 && cabin[0].tm === 0 && Math.abs(cabin[0].cut - 3) < 1e-6 && Math.abs(tNow - tTrue) < 1e-6 && tBefore < 0.06, `a wall 3 m off in a dense cloud: one sample at the camera counting 3 m, ${(100 * tNow).toFixed(1)}% let through as the air's own 3 m let (${(100 * tTrue).toFixed(1)}%), where the whole step let ${(100 * tBefore).toFixed(1)}%`);
}

// ------------------------------------------------------------------------------------------------ 2. the inside: the march's test, run
// (Cause 2: the clouds had no idea of inside. The scene's farthest pixel under the trace pixel, its place kept; whether it is marked
// inside, the see-through layer's sign under nought read there once, only for a ray that ends within the frame's inside reach, t11.w.)
{
  // (The loop over the four is `sightFarInto`'s, `cloudSight.ts`, which the program that lays the far clouds' pictures calls too: read there, its own names put back to the march's.)
  const sight = src('sky/clouds/cloudSight.ts');
  const from = sight.indexOf('  for (let j = 0; j <= 1; j++) {', sight.indexOf('export function sightFarInto('));
  const loop = sight.slice(from, sight.indexOf('\n}\n', from));
  const named = ([['const p = ivec2(', 'const at = ivec2('], ['s.depth.load(p)', 'depth.load(at)'], ['if (at !== null) at.assign(select(dist.greaterThanEqual(far), p, at));', 'farAt.assign(select(dist.greaterThanEqual(far), at, farAt));']] as const).reduce((t, [a, b]) => t.replace(a, b), loop).replaceAll('s.p0', 'P0').replaceAll('s.p1', 'P1');
  const CALL = graphSlice('sightFarInto(far, farAt, st, ndc, {', "const maxT = min(far, T1.y).toVar('swgCloudMaxT');").split('\n');
  ok(CALL.length === 2 && CALL[0] === 'sightFarInto(far, farAt, st, ndc, { depth, p0: P0, p1: P1, reversed: s.reversed });', 'the march asks for its look with its own depth, planes and extents, and for the place');
  const TEXEL = [...named.split('\n').map((l) => `  ${l}`), CALL[1]].join('\n').trimStart();
  ok(/const farAt = ivec2\(0\)\.toVar\('swgCloudFarAt'\);/.test(code) && TEXEL.includes("farAt.assign(select(dist.greaterThanEqual(far), at, farAt));\n        far.assign(max(far, dist));"), 'the four texels: the farthest so far takes its own place (the last of equals), then the distance');
  // Without the place's line, the texels' loop is a3d4a1b's to the hash.
  const before = TEXEL.split('\n').filter((l) => !l.includes('farAt.assign(')).join('\n');
  ok(hashOf(`    ${before}`) === 'D9lwBCre+Y/WpAJj', "and with that line out it is a3d4a1b's (D9lwBCre+Y/WpAJj)");
  const PLACE = tslLines(TEXEL, ['farAt.assign(select(dist.greaterThanEqual(far)', 'far.assign(max(far, dist));']);
  const INSIDE = graphSlice("const inside = float(0).toVar('swgCloudInside');", '});');
  ok(/^const inside = float\(0\)\.toVar\('swgCloudInside'\);\n\s*If\(far\.lessThan\(T11\.w\), \(\) => \{\n\s*inside\.assign\(select\(float\(see\.load\(farAt\)\.w\)\.lessThan\(0\), float\(1\), float\(0\)\)\);\n\s*\}\);$/.test(INSIDE), 'inside: a ray that ends within the reach reads the mark of its farthest texel, once; every other is not inside');
  // (By the walk's end, which is the ray's own with every cloud walked.)
  const guard = 'If(tEnter.lessThan(walkEnd).and(evenLen.greaterThan(0)).and(inside.lessThan(0.5)), () => {';
  ok(code.split(guard).length === 2 && hashOf(guard.replace('.and(inside.lessThan(0.5))', '').replace('walkEnd', 'maxT')) === 'm9u/p5LKsRX0YCQU' && (code.match(/\binside\b/g) ?? []).length === 3, "an inside ray takes no step at all, and nothing else reads it: the loop's guard is a3d4a1b's with the test added (m9u/p5LKsRX0YCQU)");
  ok(/const maxT = min\(far, T1\.y\)\.toVar\('swgCloudMaxT'\);/.test(code) && !/maxT\.assign\(/.test(code) && /const endD = min\(maxT, T1\.y\);/.test(code) && /const pointD = float\(historyPointOf\(JUMP_NODE, pastD, pastW, wSum, endD, nearCut\)\)\.toVar\('swgCloudPoint'\);/.test(code), "an inside ray's end is still its surface's (its depth match and its history point the wall's, as a ray that met no cloud): the history and the composite are unchanged");
  const placeRun = new Function(...MAKERS, 'at', 'dist', 'far', 'farAt', `${PLACE}\nreturn 0;`) as Run;
  const insideRun = new Function(...MAKERS, 'far', 'farAt', 'T11', 'see', `${INSIDE}\nreturn inside;`) as Run;
  /** The march's answer for four texels (distance, sign) at a reach, and how often it read the layer. Texel i stands at (i + 1, 7). */
  const answer = (k: Kit, texels: [number, number][], reach: number): { inside: number; loads: number } => {
    const far = nd(k, [0]);
    const farAt = nd(k, [0, 0]);
    texels.forEach(([d], i) => placeRun(...k.mk, nd(k, [i + 1, 7]), nd(k, [d]), far, farAt));
    let loads = 0;
    const see = {
      load: (a: Nd): Nd => {
        loads++;
        const i = a.n[0] - 1;
        if (a.n[1] !== 7 || !(i >= 0 && i < texels.length)) throw new Error(`the layer read where no texel stands (${a.n.join(', ')})`);
        return nd(k, [0, 0, 0, texels[i][1]]);
      },
    };
    const inside = (insideRun(...k.mk, far, farAt, nd(k, [1, 0, 300, reach]), see) as Nd).n[0];
    return { inside, loads };
  };
  const SKY = 1e9;
  for (const k of KITS) {
    const w = k.single ? 'float32' : 'doubles';
    const out = answer(k, [[3, -1], [3.1, -1], [2.9, -1], [3.05, -1]], 0);
    ok(out.inside === 0 && out.loads === 0, `${w}: outside every hull and building (reach nought) no ray is cleared, marked or not, and the layer is never read`);
    const wall = answer(k, [[3, -1], [3.1, -1], [2.9, -1], [3.05, -1]], 40);
    ok(wall.inside === 1 && wall.loads === 1, `${w}: a cabin's wall 3 m off, every texel marked, within the rooms' reach: no cloud (the layer read once)`);
    ok(answer(k, [[0.5, 1], [3.1, -1], [0.6, 1], [3.05, -1]], 40).inside === 1, `${w}: a hand in front of a marked wall: the farthest is the wall, so cleared`);
    const edge = answer(k, [[3, -1], [SKY, 1], [2.9, -1], [800, 1]], 40);
    ok(edge.inside === 0 && edge.loads === 0, `${w}: a window's edge, the sky or the land past it the farthest: marched as before`);
    const far = answer(k, [[120, -1], [121, -1], [119, -1], [120.5, -1]], 40);
    ok(far.inside === 0 && far.loads === 0, `${w}: another ship's marked cockpit 120 m off, past the reach: its cloud is kept (no hole)`);
    ok(answer(k, [[3, Number.NaN], [3.1, Number.NaN], [2.9, Number.NaN], [3.05, Number.NaN]], 40).inside === 0, `${w}: a layer that is not a number reads as unmarked`);
    ok(answer(k, [[3, -1], [3, 1]], 40).inside === 0 && answer(k, [[3, 1], [3, -1]], 40).inside === 1, `${w}: of two at one distance, the later texel's mark (a choice, either way a surface at that distance)`);
  }
  // Every case against the rule as said (the farthest texel's mark, the last of equals, and its distance under the reach), over random
  // texels of each kind: walls, hands, glass to the sky and land, far marked hulls, at reaches nought to a building's width; the layer
  // read once where the ray ends within the reach and never elsewhere.
  let wrong = '';
  let cases = 0;
  let cleared = 0;
  let s = 7;
  const rnd = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
  for (const k of KITS) {
    for (let c = 0; c < 20000 && !wrong; c++) {
      const texels: [number, number][] = [];
      for (let i = 0; i < 4; i++) {
        const kind = Math.floor(rnd() * 5);
        texels.push(kind === 0 ? [SKY, 1] : kind === 1 ? [0.3 + rnd() * 2, 1] : kind === 2 ? [0.5 + rnd() * 30, -1] : kind === 3 ? [50 + rnd() * 5000, -1] : [1 + rnd() * 4000, 1]);
      }
      const reach = [0, 12, 40, 200][c % 4];
      let far = 0;
      let mark = 0;
      for (const [d, sign] of texels) {
        const dd = k.single ? Math.fround(d) : d;
        if (dd >= far) mark = sign < 0 ? 1 : 0;
        far = Math.max(far, dd);
      }
      const want = mark === 1 && far < reach ? 1 : 0;
      const got = answer(k, texels, reach);
      cases++;
      cleared += got.inside;
      if (got.inside !== want || got.loads !== (far < reach ? 1 : 0)) wrong = `${kindOf(k)} case ${c}: ${JSON.stringify(texels)} at reach ${reach}: ${got.inside} (${got.loads} reads), the rule says ${want}`;
    }
  }
  ok(wrong === '' && cleared > 300 && cleared < cases / 4, `over ${cases} random sets of four texels the march clears a ray exactly where its farthest texel is marked and within the reach, reading the layer once there and nowhere else (${cleared} cleared)${wrong ? `: ${wrong}` : ''}`);

  // The people aboard (22 December, `CABIN-BODIES.md`), the game's own lines end to end: whose material is a body's (the world's
  // adoption), the frame's word and its reach (`writeInsideReach`), the sign a solid writes (`airSee.ts`) and the march's test above.
  const world = src('world/world.ts');
  const adoptAt = world.indexOf('if (isPersonMaterial(m, o)) {');
  const adoptRun = new Function('m', 'o', 'isPersonMaterial', 'markSeePerson', 'normalisePerson', world.slice(adoptAt, world.indexOf('}', adoptAt) + 1)) as Run;
  const adopted = (mat: THREE.MeshStandardMaterial, o: THREE.Object3D): THREE.MeshStandardMaterial => {
    adoptRun(mat, o, isPersonMaterial, markSeePerson, () => false);
    return mat;
  };
  const g = new THREE.BufferGeometry();
  const std = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial();
  const worn = adopted(std(), new THREE.SkinnedMesh(g));
  const rifle = std();
  rifle.userData.swgRack = true;
  adopted(rifle, new THREE.Mesh(g));
  // A warm-up's copy of a held thing's material drops the mark with every own field and takes it again as it is adopted.
  const twin = rifle.clone();
  const dropped = !isSeePerson(twin);
  adopted(twin, new THREE.Mesh(g));
  const wing = adopted(std(), new THREE.Mesh(g));
  const wall = adopted(markSeeInside(std()), new THREE.Mesh(g));
  ok(isSeePerson(worn) && isSeePerson(rifle) && dropped && isSeePerson(twin) && !isSeePerson(wing) && !isSeePerson(wall) && isSeeInside(wall), "the world's adoption marks what a skinned mesh wears and what the rack holds as a body's, a warm-up's copy again, and never a hull's own wing or a ship's wall");
  const player = src('player/player.ts');
  ok(/const metal = markSeePerson\(new THREE\.MeshStandardMaterial\([^\n]*\)\);\n\s*const dark = markSeePerson\(new THREE\.MeshStandardMaterial\([^\n]*\)\);/.test(player) && /const hilt = new THREE\.Mesh\([^\n]*, metal\);/.test(player) && /const stock = new THREE\.Mesh\([^\n]*, dark\);/.test(player) && /const barrel = new THREE\.Mesh\([^\n]*, metal\);/.test(player), "and the player's stand-in hilt and rifle, which come from no rack, are marked where they are made");

  const main = src('main.ts');
  const reachAt = main.indexOf('  private writeInsideReach(f: FxFrameInput, view: Building | null): void {');
  const reachLines = main.slice(main.indexOf('{', reachAt) + 1, main.indexOf('\n  }\n', reachAt)).replace(/ as import\('[^']*'\)\.\w+/g, '');
  const reachRun = new Function('f', 'view', 'isSurfaceRoom', 'boxReachOf', 'SEE_HULL', reachLines) as Run;
  // The one question it asks of the app itself: whose cockpit the camera looks out of.
  const outOf = '  private cockpitLookedOutOf(): Vehicle | null {';
  const outOfAt = main.indexOf(outOf);
  const cockpitLookedOutOf = new Function(main.slice(outOfAt + outOf.length, main.indexOf('\n  }\n', outOfAt))) as () => object | null;
  const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 3, y: 4, z: 12 } };
  const one = { x: 1, y: 1, z: 1 };
  const yacht = { bounds: box, vehicle: { group: { scale: one } } };
  const fighter = { eyeSeat: true, cockpitFrame: { visible: true }, spec: { bounds: { min: [0, 0, 0], max: [6, 8, 24] } }, group: { scale: one } };
  const surface = { surface: true };
  /**
   * The frame's reach and word for where the camera is (`view`, its building) and the player (`room`, in a building's rooms: where the
   * camera is, unless said), by the game's lines; the word is left as they wrote it.
   */
  const frameOf = (at: { view?: object | null; room?: boolean; aboard?: object; inHull?: boolean; mounted?: object; first?: boolean }): number => {
    const f = { cameraInHull: at.inHull === true, insideReach: 0.5 };
    reachRun.call({ player: { aboard: at.aboard ?? null, mounted: at.mounted ?? null }, cam: { firstPerson: at.first === true }, world: { inside: at.room ?? !!at.view }, cockpitLookedOutOf }, f, at.view ?? null, (r: unknown) => r === surface, boxReachOf, SEE_HULL);
    return f.insideReach;
  };
  const signs = solidSignRunner(src('sky/air/airSee.ts'));
  /** A body 3 m off and a wall 4 m behind it, the way the camera's place has them drawn: what each signs, and whether its ray is cleared. */
  const seen = (at: Parameters<typeof frameOf>[0], m: THREE.Material, d: number, rooms = false): string => {
    const reach = frameOf(at);
    const sign = signs(rooms)({ material: m });
    return `${sign}:${answer(KITS[0], [[d, sign], [d, sign], [d, sign], [d, sign]], reach).inside}`;
  };
  const aboard = { aboard: yacht, inHull: true };
  const eye = { mounted: fighter, first: true };
  const house = { view: { radius: 16.9 } };
  // The reach itself: the building's width, the rooms' box and the hull's by their hull's own scale, the largest that holds, else nought.
  const twice = { x: 2, y: 2, z: 2 };
  const reaches = [{}, house, aboard, eye, { ...aboard, aboard: { ...yacht, vehicle: { group: { scale: twice } } } }, { ...eye, mounted: { ...fighter, group: { scale: twice } } }, { ...eye, ...house }, { ...eye, view: { radius: 5 } }].map(frameOf);
  ok(reaches.join(', ') === '0, 33.8, 13, 26, 26, 52, 33.8, 26', `the frame's reach: nought outdoors, twice a building's radius, the rooms' box among a ship's rooms, the hull's at a cockpit's eye, each by its hull's scale, the largest that holds (${reaches.join(', ')})`);
  const clear = [worn, rifle, twin, wall].map((m) => [seen(aboard, m, 3), seen(eye, m, 3)].join(' ')).join(' ');
  ok(clear === Array(8).fill('-1:1').join(' '), `among a ship's rooms and at a cockpit's eye a body, what it holds and the wall behind it are as clear as each other (${clear})`);
  ok(seen(aboard, wing, 9) === '1:0' && seen(eye, wing, 9) === '1:0' && seen(aboard, worn, 60) === '-1:0', "there the ship's own wing keeps its cloud, and so does a body past the reach");
  const outside = [{}, { aboard: yacht }, { aboard: surface, inHull: true }, { mounted: fighter }, { mounted: { ...fighter, cockpitFrame: { visible: false } }, first: true }, { mounted: { ...fighter, cockpitFrame: null }, first: true }, { mounted: { ...fighter, eyeSeat: false }, first: true }].map((at) => [worn, rifle, wing].map((m) => seen(at, m, 3)).join(' ') + ` ${SEE_HULL.inside}`);
  ok(outside.every((s) => s === '1:0 1:0 1:0 false'), `out of doors, chasing the ship aboard, on a surface, in the chase view and in a ship with no cockpit shown or not seated by the eye, a body signs and is marched as the ship's wing is (${outside[0]})`);
  // In a building the reach stands (33.8 m in the browser's house) and the haze reads the sign: a person seen out of the door signs plus
  // one, so keeps both; a person in the room is the rooms pass's, clear as before.
  const door = seen(house, worn, 9);
  ok(!SEE_HULL.inside && door === '1:0' && seen(house, worn, 3, true) === '-1:1', `in a building the reach is no word for a body: one outdoors keeps its haze and its cloud (${door}), one in the room is clear by the rooms' sign`);
  // A fighter stood in a hangar (`World.spawnVehicle`), its pilot at the cockpit's eye: the reach asks for the camera's building and the
  // haze for the player's, so the word stays down while either is in one (the nose out of the door, or in at it).
  const hangar = [house, { view: null, room: true }, { ...house, room: false }].map((at) => `${seen({ ...eye, ...at }, worn, 9)} ${SEE_HULL.inside}`);
  ok(hangar.every((s) => s === '1:0 false') && seen({ ...eye, ...house }, worn, 3, true) === '-1:1', `at a cockpit's eye in a building the same, with the camera, the player or both in it (${hangar.join(', ')})`);
  frameOf(eye);
  const up = SEE_HULL.inside;
  frameOf({});
  ok(up && !SEE_HULL.inside, 'the word comes down the frame the camera is out');
  // The word is read as the scene is drawn, so it is written before, once.
  const drawn = main.slice(main.indexOf('  private drawFrameRouted('), main.indexOf('this.portals.render(this.scene, cam, view, this.world.buildings);'));
  ok(/f\.cameraInHull = ra\.cameraInHull = this\.cameraInHull\(\);\n\s*this\.writeInsideReach\(f, view\);/.test(drawn) && (main.match(/this\.writeInsideReach\(/g) ?? []).length === 1 && (main.match(/this\.cameraInHull\(\)/g) ?? []).length === 1 && (main.match(/SEE_HULL\.inside = /g) ?? []).length === 1, "the camera's place in the hull is worked once a frame, before the scene is drawn, and the word has the one writer");
}

// ------------------------------------------------------------------------------------------------ 3. the mark and the program key
{
  const solid = new THREE.MeshStandardMaterial();
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 });
  ok(!isSeeInside(solid) && markSeeInside(solid) === solid && isSeeInside(solid) && (solid as unknown as Record<string, unknown>)[SEE_INSIDE] === true, 'a material is marked as a ship\'s inside by an own field');
  markSeeInside(glass);
  ok(layerKindOf(solid) === 'solid' && layerKindOf(glass) === 'over', 'the mark changes no kind: a marked solid is a solid, marked glass still blends over (it writes no sign of its own, so a window shows the sky behind it)');
  // Three's render-object key: every own key of the material but those its rule leaves out (pinned from three's own text, as
  // `cloudBugs.test.ts` pins it for the sky's mark).
  const ro = text('node_modules/three/src/renderers/common/RenderObject.js');
  const m = /if \( (\/\^\(is\[A-Z\]\|_\)\|\^\([^)]*\)\$\/)\.test\( property \) \) continue;/.exec(ro);
  const rule = m ? new RegExp(m[1].slice(1, -1)) : null;
  ok(rule !== null && Object.keys(solid).includes(SEE_INSIDE) && !rule.test(SEE_INSIDE) && rule.test('userData'), "the mark is an own key three's material key reads (a marked material builds its own program; a mark in userData would not)");
  // Three writes a field's value into its key and never its name, so the body's mark is a word of its own: with `true` a rifle and a
  // ship's wall of the same maps would be one program and share one sign. Three's own key, run.
  const keyOf = (mark: (mat: THREE.Material) => THREE.Material): number =>
    (RenderObject as unknown as { prototype: { getMaterialCacheKey: () => number } }).prototype.getMaterialCacheKey.call({ object: { receiveShadow: true, count: 1 }, material: mark(new THREE.MeshStandardMaterial()), renderer: { backend: { isWebGPUBackend: true }, currentSamples: 0 }, scene: null, _nodes: { getCustomProgramCacheKey: () => '' }, clippingContextCacheKey: '', context: { buildKey: '' } } as never);
  const keys = [keyOf((mat) => mat), keyOf(markSeeInside), keyOf(markSeePerson)];
  ok(new Set(keys).size === 3 && keyOf(markSeePerson) === keys[2], "three's key tells an unmarked material, a ship's inside and a body apart, so none shares another's program");
  // `Material.clone` carries no own field: a copy must be marked again.
  const copy = solid.clone();
  ok(!isSeeInside(copy), "three's clone drops the mark (so every copy of a marked material is marked by hand)");
  const see = src('sky/air/airSee.ts');
  ok((see.match(/if \(k === 'solid'\) return vec4\(0, 0, 0, solidSign\(builder\)\);/g) ?? []).length === 1 && (see.match(/solidSign\(builder\)/g) ?? []).length === 1 && !/vec4\(0, 0, 0, roomSign\(\)\)/.test(see), "every solid writes `solidSign`'s sign into the layer, at its one place (the rule is run above); nought into the world share (its alpha is the see-through wave's)");
  const haze = src('sky/air/airHaze.ts');
  ok(/const room = s\.a\.lessThan\(0\)\.and\(p0\.z\.greaterThan\(0\.5\)\);/.test(haze) && /u\.p0\.z = ctx\.inside \? 1 : 0;/.test(haze), "the haze reads the sign only with the camera in a building, as before (a ship's inside is hazed as it was)");
  // Where the ship's materials are marked: the hull's rooms' own copies, an interior model's materials, the cockpit frame's, and the
  // paint's copies of a marked material; each before the preparation that builds its programs.
  const garage = src('vehicles/garage.ts');
  ok(/c = markSeeInside\(mat\.clone\(\)\);\n\s*c\.userData\.dry = true;/.test(garage) && /if \(cellIndexOf\(o\) > 0\) m\.material = Array\.isArray\(m\.material\) \? m\.material\.map\(roomCopy\) : roomCopy\(m\.material\);/.test(garage), "a hull's rooms (its cells past the shell) wear their own marked copies, made once a model before any spawn (the shell's own materials stay unmarked)");
  const frameAt = garage.indexOf('const fitted = await this.cockpitOf(def, def.cockpit.file);');
  const markAt = garage.indexOf('for (const mat of Array.isArray(m.material) ? m.material : [m.material]) markSeeInside(mat);', frameAt);
  const prepAt = garage.indexOf('await opts.prepare([model]);', frameAt);
  ok(frameAt > 0 && markAt > frameAt && prepAt > markAt, "the cockpit frame's materials are marked as it is hung, before the assembly is prepared");
  const furnAt = garage.indexOf('private async hangFurniture(');
  const furnBody = garage.slice(furnAt, garage.indexOf('\n  }\n', furnAt));
  const hungAt = garage.indexOf('if (def.furniture?.length) unresolved.push(...(await this.hangFurniture(def, model)));');
  ok(furnAt > 0 && /node\.userData\.furniture = true;\n\s*if \(isEscapeHatch\(f\)\) node\.userData\.escapeHatch = true;\n\s*if \(isPilotChair\(f\)\) node\.userData\.pilotChair = true;\n(\s*\/\/[^\n]*\n)*\s*node\.traverse\(\(o\) => \{\n\s*const m = o as THREE\.Mesh;\n\s*if \(m\.isMesh\) for \(const mat of Array\.isArray\(m\.material\) \? m\.material : \[m\.material\]\) markSeeInside\(mat\);/.test(furnBody) && hungAt > 0 && hungAt < prepAt, "a room's furniture is marked as its room is, hung before the assembly is prepared");
  const interior = src('vehicles/interior.ts');
  const loadAt = interior.indexOf('static async load(');
  ok(loadAt > 0 && interior.indexOf('markSeeInside(mat);', loadAt) > loadAt && interior.indexOf('markSeeInside(mat);', loadAt) < interior.indexOf('if (opts.prepare) await opts.prepare([gltf.scene]);', loadAt), "an interior model's materials (its own load's alone) are marked before its preparation");
  const paint = src('vehicles/shipPaint.ts');
  ok(/const copy = src\.clone\(\);\n\s*copy\.userData = \{ \.\.\.src\.userData \};\n(\s*\/\/[^\n]*\n)*\s*if \(isSeeInside\(src\)\) markSeeInside\(copy\);/.test(paint), "a paint's copy of a marked material is marked again (its program the source's)");
  // (Small fixes 2, item 1: the panes are made by `makePanes`, before the vehicle exists, where `collectPanes` made them after.)
  const panesAt = garage.indexOf('function makePanes(');
  const panes = panesAt >= 0 ? garage.slice(panesAt, garage.indexOf('function adoptPanes(')) : '';
  ok(/if \(!m\.isMesh \|\| cellIndexOf\(o\) > 0 \|\| m\.userData\.cockpit\) return;/.test(panes), "the hull's clear panes are never a room's or the frame's (their copies need no mark)");
}

// ------------------------------------------------------------------------------------------------ 4. the reach: the frame's, the pass's
{
  const sceneTarget = { width: 4, height: 4, texture: new THREE.Texture(), depthTexture: new THREE.DepthTexture(4, 4) } as unknown as THREE.WebGLRenderTarget;
  const ctx = createContext({} as THREE.WebGLRenderer, {} as never, sceneTarget);
  ok(ctx.insideReach === 0, 'the context starts outside (begun as a fraction, then nought)');
  const input = { camera: new THREE.PerspectiveCamera(), dt: 1 / 60, sun: null, portalView: false, cameraInHull: false, inside: false, aboard: false, space: false, fog: null, daylight: 1, dayIndex: 0, lighting: null, planetId: '', followFar: 0, underwaterColor: new THREE.Color() } as unknown as FxFrameInput;
  const size = new THREE.Vector2(4, 4);
  updateContext(ctx, input, size);
  const absent = ctx.insideReach;
  input.insideReach = 37.5;
  updateContext(ctx, input, size);
  const some = ctx.insideReach;
  input.insideReach = -2;
  updateContext(ctx, input, size);
  const less = ctx.insideReach;
  input.insideReach = Number.NaN;
  updateContext(ctx, input, size);
  ok(absent === 0 && some === 37.5 && less === 0 && ctx.insideReach === 0, `the frame's reach is copied in, nought where a caller hands none, less or not a number (${absent}, ${some}, ${less}, ${ctx.insideReach})`);
  // The pass writes it into t11.w each frame, nought or more (a context the clouds' suites build by hand lacks the field), its one
  // writer (`cloud2016.test.ts` holds the march's one read of the lane).
  const prep = march.slice(march.indexOf('  prepare(ctx: FxFrameContext): void {'), march.indexOf('this.prepareReuse(ctx);'));
  const bareMarch = march.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
  ok(/const ir = ctx\.insideReach;\n\s*u\.t11\.w = ir > 0 \? ir : 0;/.test(prep) && (bareMarch.match(/\.t11\.w\s*=(?!=)/g) ?? []).length === 1, "the pass writes the frame's reach into t11.w, nought or more, its one writer");
  const kept = { steadyNear: CLOUD_TUNE.steadyNear, scale: CLOUD_SCALE[0] };
  CLOUD_U.t11.w = 12.5;
  tuneMarch({ steadyNear: 150 });
  CLOUD_SCALE[0] = 2;
  writeDials(CLOUD_U);
  const lanes = [CLOUD_U.t11.z, CLOUD_U.t11.w];
  tuneMarch({ steadyNear: kept.steadyNear });
  CLOUD_SCALE[0] = kept.scale;
  writeDials(CLOUD_U);
  CLOUD_U.t11.w = 0;
  ok(lanes[0] === 300 && lanes[1] === 12.5, `the dials' writer leaves t11.w alone (the frame's, never a dial's, and never the clouds' scale) beside the steady reach (${lanes.join(', ')})`);
  // A box's reach, run: its diagonal times the largest of its group's scales, whatever their signs.
  const reaches = [boxReachOf(3, 4, 12, { x: 1, y: 1, z: 1 }), boxReachOf(3, 4, 12, { x: 2, y: -3, z: 1 }), boxReachOf(3, 4, 12, { x: 0.5, y: 0.5, z: 0.25 }), boxReachOf(0, 0, 0, { x: 4, y: 4, z: 4 })];
  ok(reaches.join(', ') === '13, 39, 6.5, 0', `a box's reach is its diagonal times its group's largest scale (${reaches.join(', ')})`);
  // The game's reach is run in section 2 (`frameOf`); that it makes nothing a frame is its text's.
  const main = src('main.ts');
  const wAt = main.indexOf('  private writeInsideReach(f: FxFrameInput, view: Building | null): void {');
  const w = main.slice(wAt, main.indexOf('\n  }\n', wAt)).replace(/\/\/[^\n]*/g, '');
  ok(wAt > 0 && !/new THREE|\.clone\(|Math\.hypot/.test(w), "the reach and the word are written into kept records, nothing made");
  ok(/cameraInHull: false, insideReach: 0\.5, inside: false/.test(main), "the record's field begun as a fraction");
}

// ------------------------------------------------------------------------------------------------ 5. the picture the march reads
{
  // The see-through layer is a nearest picture read by `load`, so three binds it no sampler (its rule: a sampler only for a picture it
  // may filter); `bindingCensus.test.ts` holds the march's count.
  const see = src('sky/air/airSee.ts');
  ok(/s\.name = SEE_NAME;\n\s*s\.minFilter = THREE\.NearestFilter;\n\s*s\.magFilter = THREE\.NearestFilter;/.test(see), 'the layer is a nearest picture');
  const wgsl = text('node_modules/three/src/renderers/webgpu/nodes/WGSLNodeBuilder.js');
  ok(/_needsSampler\( textureNode \) \{[\s\S]*?this\.isUnfilterable\( texture \) === false/.test(wgsl) && /isUnfilterable\( texture \) \{[\s\S]*?texture\.minFilter === NearestFilter && texture\.magFilter === NearestFilter/.test(wgsl), "three binds a sampler only for a picture it may filter (a nearest one is not)");
  ok(/const see = texture\(s\.see\);/.test(graph) && /textures: \{ depth, curl, blue, see \}/.test(graph) && (code.match(/\bsee\.load\(/g) ?? []).length === 1 && !/\bsee\.sample\(/.test(code), 'the march reads the layer by `load` alone');
}

console.log(`\ncloudCabin: ${checks} checks passed`);
