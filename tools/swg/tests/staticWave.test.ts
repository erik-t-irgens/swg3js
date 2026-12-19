// The static wave (the GPU port's pass 3, 30 November: the owner's "the flicker/static needs to go"): the clouds' frame-to-frame
// flicker was the jitter re-randomised every frame, which the history averaged only about three quarters away. This holds, as
// the game's own code runs under node. The march now holds his held Bayer offset, his even steps and his history in place of what
// the wave built (`cloud2016.test.ts` holds those), so what is left here is that the wave's rules stay out:
//   1 and 2. the held jitter's distance, the fine steps inside cloud and the strides over clear air are out with their dials;
//   2b. no margin is worked beside the density;
//   3. the noise is the curl picture alone, with no mips, read at level 0, and no noise volume of ours is read at a footprint's level;
//   5. the noise levels' dials and the card's vectors they reached are out.
// Node builds no WGSL: what only the card runs is pinned as the files' text; the bench's pictures and flicker are the proof.
//   node tools/swg/tests/staticWave.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_NOISE_SIZES, CloudNoise } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_U, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const march = src('sky/clouds/cloudMarch.ts');

// ---------------------------------------------------------------- 1 and 2. out
{
  // (His held Bayer offset in place of the held jitter and its distance; his even steps in place of the step rules, the strides and
  // the fine walk.)
  const code = march.replace(/\/\/[^\n]*\n/g, '\n');
  // (`tr.z` is written again, the far steps' phase alone, by `writeFarPhase` from the frame's count, whose steps `cloud2016.test.ts`
  // runs; here only that its one write stands in that function, not a phase walked frame by frame nearer than a held distance.)
  const farPhase = /export function writeFarPhase\([^)]*\): void \{\n[\s\S]*?\n\}\n/.exec(code)?.[0] ?? '';
  ok(['jitterHoldFrom', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost'].every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)) && !/jitterHold\b|clBase|clEnter|halvings|clApp|clEase|clMarg|clMiss|clReach|T15|CLOUD_FINE_ALL/.test(code) && (code.match(/u\.tr\.z = /g) ?? []).length === 1 && (farPhase.match(/u\.tr\.z = /g) ?? []).length === 1, "the held jitter, the step rules, the walk, the approach and the reach are out with their dials; the one phase written is the far steps' (`writeFarPhase`)");
}

// ---------------------------------------------------------------- 2b. the density's margin (what the approach read)
{
  // (The margin, `profileMarginOf` in bands of `nearBand`, was read by the approach alone; `shapeProof.test.ts` holds it gone too.
  // The cut's density draws every layer.)
  ok(!('nearBand' in PROFILE_LOOK) && !/profileMarginOf|const marg = /.test(march.replace(/\/\/[^\n]*\n/g, '\n')), "no margin is worked beside the density in the march or the density's dials");
}

// ---------------------------------------------------------------- 3. the noise: no volume, no mips
{
  // The bake over a stand-in renderer: the curl alone, one dispatch once compiled, no level copied, and nothing more once baked.
  const calls: string[] = [];
  const r: Any = {
    compileComputeAsync: () => Promise.resolve(),
    compute(n: Any) {
      calls.push(`compute ${n?.count ?? '?'}`);
    },
    copyTextureToTexture(a: Any, b: Any) {
      calls.push(`copy ${a.name} -> ${b.name}`);
    },
  };
  const noise = new CloudNoise(r);
  ok(noise.curl.generateMipmaps === false && Object.keys(CLOUD_NOISE_SIZES).join() === 'curl' && !('shape' in noise) && !('composite' in noise) && !('detail' in noise), 'the noise is the curl picture alone, with no mip chain (no volume of ours is read at a footprint\'s level)');
  await noise.compile();
  let guard = 0;
  while (!noise.bakeStep() && guard++ < 100) { /* the pipeline first, then the curl */ }
  ok(noise.baked && calls.length === 1 && calls[0].startsWith('compute'), `baked in play in one dispatch, no level copied (${calls.join('; ')})`);
  const n0 = calls.length;
  noise.bakeStep();
  ok(calls.length === n0, 'once baked, a frame dispatches nothing');
  // One curl read stands, the map read's warp in `cutReadAt`, for every place and light step.
  const code = march.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\blfp\b|mipB|R\.shape\.sample|P\.composite\.sample|R\.t13|PL5|fpLit/.test(code), "the march reads no noise volume of ours at a footprint's level");
  ok((march.match(/R\.curl\.sample\([^;]*?\)\.level\(0\)/g) ?? []).length === 1, 'the curl stays at level 0');
}

// (4. The held cloud's B-spline past 250 m and 6. the resolve's keeps: out, his history in their place.)
// ---------------------------------------------------------------- 5. the dials, the card's vectors
{
  // (The wave's two dials, `noiseMip` and `lightMip`, the card's t13.zw they reached and the trace pixel's angle, t14.x, the frame
  // wrote for the footprint, are out with the density that read them. t14.x carries the near fog's reach since the clouds' rebuild's
  // wave 6b, and `cloud2016.test.ts` holds it to that one writer, `writeDials`', in any spelling.)
  const keys = ['noiseMip', 'lightMip'] as const;
  const dials = marchDialGroups()[0].dials;
  ok(keys.every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE) && !dials.some((d) => d.key === `tune.march.${k}`)), `the wave's ${keys.length} dials are out of the march's dials and the debug menu's march group`);
  const said = tuneMarch({ noiseMip: -20, lightMip: 9 });
  ok(said.length === 2 && said.every((w) => /not/.test(w)), `a line that sets them is told so (${said.join('; ')})`);
  writeDials(CLOUD_U);
  const u = CLOUD_U;
  ok(!('t13' in u) && !('t12' in u) && !('t16' in u), "t13 is out of the card's vectors (t12 and t16 out with the step rules)");
}

console.log(`\nstaticWave: ${checks} checks passed`);
