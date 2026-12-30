// Step 6 of the shape rebuild (4 December, his "frames are pretty rough on my mac ... we should limit the amount of clouds in the sky ...
// or authoring the system in a way that only renders things when you can actually see them"): the clouds cost less. Every check runs the
// game's own code, or reads its source where node builds no WGSL; the comparison with the build before reads it out of git (ceabf53).
//   1. the light reads: `lightReadsOf` holds a count whole within 3 to 6 (6 for anything not a number); the march's light steps, with
//      all six read, are the build before's source to the letter (the step-6 lines taken out), and with fewer the cone's own span is read
//      in fewer, longer steps (always ending at the third's end and the sixth's), the far step as before and Ultra's eighth not written;
//      the count is the program's, never a lane a lit sample reads;
//   2. the pass: it builds its pair at the tier's count, follows a moved count each frame off the frame (compiled with `compileAsync`
//      (as the first build compiles its own), the pair before drawn until the new one has landed, then swapped in and the old disposed), and the tier's
//      curtain waits the new pair out (`CLOUD_READS`), and a tier move writes the clouds' row only when their tier is another, behind
//      the curtain even when no other setting moved;
//   3. the tiers (`qualityTiers.ts`' one table): High's row is every dial's start (today's march), Ultra's High's but its eighth light step,
//      its bands, its light worked out sooner and its more even steps, and Medium and Low cut the trace, the steps, the reach and the
//      light's reads;
//      `standAtQuality` writes each;
//   4. the dial: on the march's shelf in whole reads, the console's setter holding it to 3..6.
// (C3.4's loop: its numbers are held below, the whole cone held to its run.)
//
// Run: node tools/swg/tests/cloudStep6.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const BEFORE = 'ceabf53';
const old = (p: string): string => execFileSync('git', ['show', `${BEFORE}:${p}`], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).replace(/\r\n/g, '\n');

const TU = await import('../../../src/sky/clouds/cloudTune.ts');
const DI = await import('../../../src/sky/clouds/cloudDials.ts');
const { tierStart } = await import('../../../src/ui/qualityTiers.ts');
const { QUALITY_NOW, standAtQuality } = await import('../../../src/ui/qualityStarts.ts');
const T = TU.CLOUD_TUNE as Any;
const START = { ...T };

// ------------------------------------------------------------------------------------------------ 1. the light reads
{
  const R = TU.lightReadsOf;
  ok(R(6) === 6 && R(5) === 5 && R(4) === 4 && R(3) === 3 && R(2) === 3 && R(0) === 3 && R(9) === 6 && R(4.4) === 4 && R(4.6) === 5 && R(NaN) === 6 && TU.LIGHT_READS_ALL === 6, 'lightReadsOf holds a count whole within 3 to 6, and 6 for anything not a number');
  const now = src('src/sky/clouds/cloudMarch.ts');
  const was = old('src/sky/clouds/cloudMarch.ts');
  const slice = (s: string, end: string): string => {
    const a = s.indexOf("          const cone = LIGHT_STEPS.ends.length - 1;");
    const b = s.indexOf(end);
    return a > 0 && b > a ? s.slice(a, b) : '';
  };
  // (The march carries `Ldir` across the loop as the build before did.)
  const FAR = "            each(p.add(Ldir.mul(T1.z.mul(from.add(1).mul(0.5)))), T1.z.mul(float(1).sub(from)), cone + 1";
  // With all six read (`whole`), the cone's six are one run of the loop, then Ultra's eighth and the far step as the build before wrote
  // them.
  const nowSlice = slice(now, FAR);
  ok(nowSlice.length > 1000 && slice(was, FAR + ');').length > 1000 && !/stepsBefore|MARCH_BEFORE|v\.ceiling|probeToday/.test(nowSlice) && /\n {12}kernelRun\(Array\.from\(\{ length: cone \}, \(_, k\) => k\)\);\n {12}const last = prevEnd;\n {12}If\(xOn, \(\) => \{/.test(nowSlice), "with all six cone reads the cone's six are the loop's one run, then Ultra's eighth and the far step (the steps written out, C3.4's gate, out with the before bits)");
  // (C3.4: the loop's numbers are the steps' own, in their order: the middle and the kernel, the length, the end carried on.)
  const run = /const kernelRun = \(picks: readonly number\[\]\): void => \{\n[\s\S]*?\n {12}\};\n/.exec(nowSlice)?.[0] ?? '';
  ok(/for \(const k of picks\) \{\n {16}const e = LIGHT_STEPS\.ends\[k\];\n {16}const kv = LIGHT_STEPS\.kernel\[k\];\n {16}km\.push\(vec4\(kv\[0\], kv\[1\], kv\[2\], \(prevEnd \+ e\) \* 0\.5\)\);\n {16}ln\.push\(float\(e - prevEnd\)\);\n {16}prevEnd = e;\n/.test(run) && /Loop\(\{ start: int\(0\), end: int\(picks\.length\), type: 'int', condition: '<', name: 'ls' \}, \(\{ ls \}: Any\) => \{\n {16}const s = vec4\(KM\.element\(ls\)\);\n {16}const dist = T1\.z\.mul\(s\.w\);\n {16}run\.i = ls;\n {16}each\(p\.add\(Ldir\.mul\(dist\)\)\.add\(s\.xyz\.mul\(dist\.mul\(L4\.w\)\)\), T1\.z\.mul\(LN\.element\(ls\)\), -1, run\);/.test(run), "the run's loop reads each step's middle, kernel and length from arrays made from the same numbers in the same order, and places it as the step written out does");
  ok(/export function marchGraph\(u: CloudMarchUniforms, s: MarchSources, reads = LIGHT_READS_ALL, v: MarchVariant = MARCH_PLAIN\): ChainGraph/.test(now), "the count is the program's (marchGraph's `reads`, all six by default), never a lane a lit sample reads");
  ok(/if \(!whole\) \{\n {14}kernelRun\(lightPicksOf\(reads\)\);\n {14}each\(p\.add\(Ldir\.mul\(T1\.z\.mul\(\(prevEnd \+ 1\) \* 0\.5\)\)\), T1\.z\.mul\(1 - prevEnd\), cone \+ 1, null\);\n {14}return;\n {12}\}/.test(now), "with fewer, the picked steps then the far step from the sixth's end to the reach, and Ultra's eighth is not written");
  const ends = [0.02, 0.05, 0.1, 0.17, 0.26, 0.38];
  let pb = '';
  for (let n = 3; n <= 6; n++) {
    const pk = TU.lightPicksOf(n);
    if (pk.length !== n || pk[pk.length - 1] !== 5 || !pk.includes(2) || pk.some((k: number, i: number) => i > 0 && k <= pk[i - 1])) pb ||= `${n}: ${pk.join(',')}`;
  }
  ok(pb === '' && TU.lightPicksOf(3).join() === '2,4,5' && TU.lightPicksOf(6).join() === '0,1,2,3,4,5' && ends[TU.lightPicksOf(3)[0]] === 0.1, `the picks for 3 to 6 reads: that many steps in order, each count's ending at the third's end (the rims' depth over the first tenth of the reach kept whole) and at the sixth's, so the far step is the one before${pb ? `: ${pb}` : ''}`);
  ok(!/swgCloudNL|swgCloudReuse|swgCloudTauPrev|lightFromOf|detailOutOf/.test(now), "no count, reuse or detail rule a lit sample chooses at run time is left in the march (each cost the storm views 0.27 to 0.71 ms with nothing moved)");
  const DEPTH = Number(/export const DEPTH_STEPS = (\d+);/.exec(now)?.[1]);
  ok(DEPTH === 3 && TU.CLOUD_TUNE_RANGE.lightCone[0] >= DEPTH, "the fewest reads (3) still covers the three steps the rims' depth is kept over");
}

// ------------------------------------------------------------------------------------------------ 2. the pass
{
  const now = src('src/sky/clouds/cloudMarch.ts');
  const build = now.slice(now.indexOf('  private build(): void {'), now.indexOf('  private followReads()'));
  // (The pass builds the march and its twin with the jump, and the bake's two beside them.)
  ok(/this\.reads = lightReadsOf\(CLOUD_TUNE\.lightCone\);/.test(build) && /recipe: this\.rn \}, this\.reads, laidOf\(MARCH_PLAIN, this\.laid\)\);/.test(build) && /recipe: this\.rn \}, this\.reads, jumpOf\(laidOf\(MARCH_PLAIN, this\.laid\)\)\);/.test(build) && (build.match(/marchGraph\(/g) ?? []).length === 4, "the pass builds both its programs (with the jump and without) at the tier's light reads, and the bake's two beside them where asked");
  const follow = now.slice(now.indexOf('  private followReads()'), now.indexOf('  readsReady(): Promise<void>'));
  ok(/if \(next && next\.landed\) \{[\s\S]*?this\.marchG\?\.material\.dispose\(\);[\s\S]*?this\.marchG = next\.on;[\s\S]*?this\.reads = next\.reads;/.test(follow) && /if \(next\.jon !== this\.marchJump\) this\.marchJump\?\.material\.dispose\(\);[\s\S]*?this\.marchJump = next\.jon;/.test(follow) && !/marchOff/.test(follow), 'a pair built for another count (the program and its twin with the empty-air jump) is swapped in only once it has landed, the pair before disposed');
  const perFrame = follow.slice(0, follow.indexOf('  private readsQueued'));
  ok(!/marchGraph\(/.test(perFrame) && /setTimeout\(this\.startReadsLater, 0\);/.test(perFrame), "the frame only queues a new pair; it is built from a timer, outside the frame's calls (built inside them, the frame was left making 48 bytes ever after)");
  ok(/r\.compileAsync\(g\.mesh, FX_CAMERA\)/.test(follow) && /if \(!plainSame\) jobs\.push\(this\.compiled\(WARM_TRACE, on\)\);/.test(follow) && /made\.landed = true;/.test(follow), 'the new program is compiled off the frame, as the first build does');
  const render = now.slice(now.indexOf('  render(ctx: FxFrameContext'), now.indexOf('  render(ctx: FxFrameContext') + 1000);
  // (And after it a hero storm's own programs, kept at the same count: only while a made shape is loaded.)
  ok(/this\.followReads\(\);\n {4}if \(HERO_RUN\.number > 0\) this\.followHero\(\);\n[^{}]*if \(output === null/.test(render), 'each frame follows the count before the march draws');
  ok(/CLOUD_READS\.ready = \(\) => cloudPassNow\(\)\?\.readsReady\(\) \?\? Promise\.resolve\(\);/.test(now), "the march's module hands the tier's curtain its wait");
  const main = src('src/main.ts');
  const curtain = main.slice(main.indexOf('  private async tierCurtain('), main.indexOf('  private queueEffects(): void'));
  ok(/await this\.world\.compileAllAsync\([\s\S]*?if \(CLOUD_READS\.ready\) \{[\s\S]*?await CLOUD_READS\.ready\(\);/.test(curtain), "the quality tier's curtain waits out the clouds' programs at the tier's light reads after its own compiles");
  // The numbers that start from the quality are laid at the quality's when it is another, and a move that changes those alone still goes
  // behind the curtain. (A number set by hand outlives any move: `qualityStarts.test.ts`.)
  const apply = main.slice(main.indexOf('  private applyQualityTier('), main.indexOf('  private async tierCurtain('));
  ok(/const other = QUALITY_NOW\.name !== tier;\n[^\n]*\n {4}if \(other\) standAtQuality\(tier\);/.test(apply) && (apply.match(/standAtQuality\(/g) ?? []).length === 1, 'a tier move takes the quality, for everything that starts from it, in one call');
  ok(/if \(!moved\.length && !other\) return;\n {4}if \(moved\.length\) saveSettings\(this\.settings\);\n[^\n]*\n {4}this\.tierQueue = this\.tierQueue\.then\(\(\) => this\.tierCurtain\(TIER_LABELS\[tier\], moved, stand\)\)/.test(apply), "a tier move that changes the clouds alone still goes behind the curtain, which lands their light reads before it lifts");
}

// ------------------------------------------------------------------------------------------------ 3. the tiers
{
  const keys: readonly string[] = TU.CLOUD_TIER_KEYS;
  const R = Object.fromEntries((['low', 'medium', 'high', 'ultra'] as const).map((t) => [t, Object.fromEntries(keys.map((k) => [k, tierStart(`clouds.${k}` as 'clouds.trace', t)]))])) as Any;
  let bad = '';
  for (const k of keys) if (!Object.is(R.high[k], (START as Any)[k])) bad ||= `${k}: ${R.high[k]} against its start ${(START as Any)[k]}`;
  ok(bad === '', `High's row is every tier dial's start, today's march (${keys.length} dials)${bad ? `: ${bad}` : ''}`);
  let ub = '';
  for (const k of keys) {
    // (How often the light is worked out whole is the table's own at each quality: `qualityStarts.test.ts`.)
    if (k === 'bakePeriod') continue;
    // (The even steps are the most there are, over High's own metres.)
    const want = k === 'lightExtra' ? 1 : k === 'marchBands' ? 4 : ['raisedSteps', 'raisedStepsHorizon'].includes(k) ? 256 : R.high[k];
    if (R.ultra[k] !== want) ub ||= k;
  }
  ok(ub === '' && !keys.includes('steps') && !keys.includes('stepsHorizon'), `Ultra's row is High's but its eighth light step, (step 6b) its march in four bands, how often its light is worked out whole, and the most even steps there are; no tier carries a second row of steps to give way to (\`cloudDyn.ts\`)${ub ? `: ${ub}` : ''}`);
  ok(R.low.marchBands === 1 && R.medium.marchBands === 1 && R.high.marchBands === 1, 'step 6b: every tier but Ultra marches in one band, as before');
  for (const tier of ['medium', 'low']) {
    const r = R[tier];
    ok(r.trace < R.high.trace && !('flightTrace' in r) && r.raisedSteps < R.high.raisedSteps && r.raisedStepsHorizon <= R.high.raisedStepsHorizon && r.evenReach === R.high.evenReach && r.reach < R.high.reach && r.stormReach < R.high.stormReach && r.lightCone < R.high.lightCone, `${tier} cuts the trace (flying too), the steps (never more than High's, over the same metres), the reach and the storms', and the light's reads`);
    for (const k of keys) {
      const [lo, hi] = (TU.CLOUD_TUNE_RANGE as Any)[k];
      if (!(r[k] >= lo && r[k] <= hi)) bad ||= `${tier}.${k} ${r[k]} outside ${lo}..${hi}`;
    }
  }
  ok(R.low.trace < R.medium.trace && R.low.reach < R.medium.reach && R.low.lightCone < R.medium.lightCone && R.low.raisedSteps < R.medium.raisedSteps && bad === '', `Low cuts further than Medium, and every row's numbers stand in their dials' ranges${bad ? `: ${bad}` : ''}`);
  for (const tier of ['low', 'medium', 'ultra', 'high']) {
    standAtQuality(tier);
    const miss = keys.filter((k) => T[k] !== R[tier][k]);
    ok(miss.length === 0 && QUALITY_NOW.name === tier, `standAtQuality('${tier}') writes every number of its row into the march's dials${miss.length ? `: ${miss.join(', ')}` : ''}`);
  }
  Object.assign(T, START);
}

// ------------------------------------------------------------------------------------------------ 4. the dial
{
  const groups = DI.marchDialGroups() as Any[];
  const march = groups.find((g: Any) => g.title === 'The march').dials;
  const d = march.find((x: Any) => x.key === 'tune.march.lightCone');
  ok(!!d && d.label === 'Light reads a lit sample' && typeof d.note === 'string' && d.note.length > 40 && d.step === 1 && d.min === 3 && d.max === 6, 'the light reads are on the march\'s shelf, labelled in words, in whole reads from 3 to 6');
  TU.tuneMarch({ lightCone: 9 });
  const hi = T.lightCone;
  TU.tuneMarch({ lightCone: 1 });
  ok(hi === 6 && T.lightCone === 3, "the console's setter holds the light reads to 3..6");
  TU.CLOUD_STARTS.free('lightCone');
}

console.log(`\ncloudStep6: ${checks} checks passed`);
