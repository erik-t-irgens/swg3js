// The shape proof (`A:\swg3js\port\SHAPE-PROOF-W.md`) and the shape rebuild's step 2: the profile density model, on Guerrilla's
// body, the one model the march draws. Until step 2 it stood beside an older model behind a switch (`PROFILE_LOOK.model`, two
// programs) and its body was a dial (`body`); the owner chose it on Guerrilla's body, and the switch, the dial, the older model
// and everything only it read went. Every check runs the game's own code (the profile's functions over numbers, the march's frame
// writers, the console, the menu, the noise's bake over a stand-in renderer), and the card's text where only the card's build
// hands it over:
//   1. the march's one program, built and compiled against both of its targets, no switch left;
//   2. the density in the march: the third slice read where the cover was read, `profileAt` over the card's operations with the
//      shape volume's base shape every form reads, the composite read at the pixel's footprint, the light form at the noise's
//      means, the cover kept for the growth and the column test;
//   3. the cut held to the code it was cut from (e5c4fc1, written out of git and run beside the tree's): the density at the
//      body's 1, the light at its shipped switches' sides, and every lane the card still reads, to the bit or within a rounding;
//   4. the cover lift, and the light's depth packed beside the height share (the lean round: the margin the static wave's approach
//      read is out on this branch with the approach);
//   5. the composite's frame: a sample's noise coordinate a function of its world place whatever the camera;
//   6. the light terms in the lit sample (the ambient by depth, the glow weighted by the profile, the look's glow at its share);
//   7. the composite noise: baked beside the shape volume a slab at a time, mipped, its means read back for the light form;
//   8. the dials on the console and the menu, every one in its range with a note and a README row;
//   9. the third slice written always (its gate went with the switch).
//
// Run: node tools/swg/tests/shapeProof.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const march = src('src/sky/clouds/cloudMarch.ts');

/** The commit step 2 was cut from: the profile model on Guerrilla's body there is the dials { profile: { model: 1, body: 1 } }. */
const BASE = 'e5c4fc1';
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
// The tree's modules through the same loader as the old ones (one copy of each: every check below reads these).
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const PR = await load(NEW, 'sky/clouds/cloudProfile.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
const LI = await load(NEW, 'sky/clouds/cloudLight.ts');
const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
const NO = await load(NEW, 'sky/clouds/cloudNoise.ts');
const MP = await load(NEW, 'sky/clouds/cloudMap.ts');
const RS = await load(NEW, 'sky/clouds/cloudResolve.ts');
const RUN = await load(NEW, 'sky/clouds/cloudRun.ts');
const WS = await load(NEW, 'world/weatherSchedule.ts');
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, CLOUD_TYPE_TUNE, cleanLayer, cloudLayerHigh, newCloudLayer, newStackFrame, packStack, packTypes } = LY;
const { PROFILE_CURVE_RANGE, PROFILE_DIM_STEPS, PROFILE_LOOK, PROFILE_LOOK_RANGE, PROFILE_TYPE_FLOATS, PROFILE_TYPE_TUNE, baseShapeOf, blendProfileType, liftGradeOf, newProfileAt, newProfileType, packDimHwOf, packProfileTypes, profileAt, profileLookNumbers } = PR;
const { SHAPE_NUM } = SH;
const { CLOUD_U, DETAIL_TURN, streakInto, writeEvolve, writeOffsets, writeProfileDials } = MA;
const { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, CLOUD_NOISE_SPEC, cloudNoise } = NO;
const { CLOUD_IN, CLOUD_RUN, cloudDialSet, cloudsDebug } = RUN;
const O_LY = await load(OLD, 'sky/clouds/cloudLayers.ts');
const O_PR = await load(OLD, 'sky/clouds/cloudProfile.ts');
const O_SH = await load(OLD, 'sky/clouds/cloudShape.ts');
const O_LI = await load(OLD, 'sky/clouds/cloudLight.ts');
const O_MA = await load(OLD, 'sky/clouds/cloudMarch.ts');
const O_MP = await load(OLD, 'sky/clouds/cloudMap.ts');
const O_RS = await load(OLD, 'sky/clouds/cloudResolve.ts');

/** A small seeded random (the checks' inputs, the same every run). */
let seed = 0x1234567;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

// ---------------------------------------------------------------------------------------------- 1. one program, no switch
{
  // (The one model, 3 December: the march's sources carry his noise, which the cut reads in the same program.)
  // (Step 6, the clouds cost less: both at the tier's light reads, `this.reads`. Row 24a: and the variant, `mv`.)
  // (The lean round: the march built once, the empty-air jump's twin out with the jump. Carried back onto 2b on 13 December as
  // 4240701 built it, a second march with the jump written in, `marchJump`; 2b's own, `marchG`, is built as 2b builds it, to the letter.)
  ok(/this\.marchG = marchGraph\(CLOUD_U, \{ depth, reversed, noise: this\.noise, face: CLOUD_FACE\.face, recipe: this\.rn \}, this\.reads, MARCH_PLAIN\);/.test(march) && /this\.marchJump = marchGraph\(CLOUD_U, \{ depth, reversed, noise: this\.noise, face: CLOUD_FACE\.face, recipe: this\.rn \}, this\.reads, jumpOf\(MARCH_PLAIN\)\);/.test(march) && !/marchOff/.test(march) && !/marchP|marchR|swgCloudModel|modelLast/.test(march), 'the pass builds the march once a model (no second density model, no model on its material, no model remembered): 2b\'s own and its twin with the empty-air jump written in');
  ok(/\[this\.quarter, this\.marchG\],\s*\[this\.whole, this\.marchG\],\s*\[this\.quarter, this\.marchJump\],\s*\[this\.whole, this\.marchJump\],\s*\[this\.hist\[0\], this\.resolveG\],/.test(march), "it is compiled off the frame against both of the march's targets (the fill-in's quarter and the whole trace)");
  ok(/out\.push\(\{ material: this\.marchG\.material, object: this\.marchG\.mesh, where: 'target', into: this\.quarter \}\);/.test(march) && /out\.push\(\{ material: this\.marchG\.material, object: this\.marchG\.mesh, where: 'target', into: this\.whole \}\);/.test(march), 'and handed to the warm-up against both behind the loading screen (no frame waits on a program)');
  // (The one model, 3 December: his recipe's own program and its switch went; the one march draws every layer, ours' profile a
  // high layer and the cut every other. `cloudRecipe.test.ts`.)
  // (Step 6b: the mesh chosen once and drawn in its bands, `marchInBands`.)
  // (Row 24a: the program probe's line stands between, debugging's alone; its item 3, the light bake's pair in place of today's
  // while its grids are whole, the jump's choice the same in either pair; item 7, each pair's calm twin while no storm layer stands.)
  // (The empty-air jump carried back onto 2b: 2b's choice to the letter, each program's twin with the jump in its place only while
  // the jump's lane is on.)
  ok(/const march = \(calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\) : baking \? this\.bakeG! : this\.marchG\)\.mesh;\s*const marchJ = jumping \? \(calm \? \(baking \? this\.bakeCalmJump : this\.calmJump\) : baking \? this\.bakeJump : this\.marchJump\) : null;\s*const drawn = marchJ \? marchJ\.mesh : march;[\s\S]{0,600}?this\.marchInBands\(r, into, drawn, dynBands\(bandsOf\(CLOUD_TUNE\.marchBands\)\)\);/.test(march) && /const jumping = CLOUD_U\.l12\.x > 1\.5 && this\.marchJump !== null;/.test(march) && /const moved = F\.version !== this\.layersVersion;/.test(march), 'the frame draws it (the one model, with the empty-air jump only while its lane is on); a change of layers resets the history');
  // (The graph reads his noise for the cut, from its sources; the density chooses by layer.)
  // (The empty-air jump, 3 December: the march's one switch is whether the jump is written in, `jump`; no density model is chosen.)
// (Step 6, the clouds cost less: and the light reads the program is built with, `reads`, all six by default.)
ok(/export function marchGraph\(u: CloudMarchUniforms, s: MarchSources, reads = LIGHT_READS_ALL, v: MarchVariant = MARCH_PLAIN\): ChainGraph \{/.test(march) && /function densityFn\(R: Reads, Q: RecipeReads, form: DensityForm\): Any \{/.test(march) && /type DensityForm = 'full' \| 'light';/.test(march), "the density takes no model switch (it chooses by layer), and it has two forms (the cheap pass's and the lobes' went with the older model)");
  ok(!('model' in PROFILE_LOOK) && !('body' in PROFILE_LOOK) && !('PROFILE_MODELS' in PR), 'the dials hold no model switch and no body dial');
  const said = PR.tuneProfile({ model: 1, body: 1 });
  ok(said.length === 2 && said.every((w: string) => /is not a profile dial/.test(w)), `the console refuses them in words (${said.join('; ')})`);
}

// ---------------------------------------------------------------------------------------------- 2. the density in the march
{
  const body = march.slice(march.indexOf('function densityFn('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  ok(/const mq = vec3\(mp\)\.toVar\(`swgCloud\$\{tag\}Mq`\);/.test(body) && /mq\.assign\(at2\);/.test(body) && /const g3 = vec4\(face\.sampleProfile\(li, mq\)\)/.test(body), "the third slice is read where the cover was read (the anvil's upwind place where that read wins: an anvil keeps its grade)");
  ok(/const pa = profileAt\(SHAPE_NODE, pin, pt, plook, \{\} as ProfileAt<Any>\);/.test(body) && /const pin: ProfileIn<Any> = \{ h, top: m\.w, grade, cloudScale: g3\.y, layerDensity: s0\.z, wispy: nz\.x, wispyFine: nz\.y, billowy: nz\.z, billowyFine: nz\.w, base: pBase \};/.test(body), "the density is `profileAt` itself over the card's operations: the height share, the cell's top, the graded cover lifted, the cloud's own scale, the layer's density, the composite's four channels and the base shape");
  ok(/const pt: ProfileType<Any> = \{ baseFloor: c0\.x, baseRamp: c0\.y, topFrom: c0\.z, topMid: c0\.w, topCut: c1\.x, wispyAt: c1\.y, billow: q1\.y, erosion: q1\.z, anvil: q0\.w, density: q2\.x, reach \};/.test(body) && /P\.ptypes\.element\(ta\.mul\(PROFILE_TYPE_VEC4\)\.add\(k\)\)\)\.mul\(w\.x\)/.test(body), "the type's curves blended by the map's weights from their own uniform, its other slots the types' table the march already blends");
  ok(/const lodC = lfp\.sub\(log2\(tile\.mul\(1 \/ CLOUD_NOISE_SIZES\.composite\)\)\)/.test(body) && /nz = vec4\(P\.composite\.sample\(cuv\)\.level\(clamp\(lodC, 0, CLOUD_NOISE_LEVELS\.composite - 1\)\)\)/.test(body), "the composite is read at the level whose texel is the trace pixel's footprint (the static wave's `lfp`, never the step's length)");
  ok(/let nz: Any = P\.pm;\s*if \(detail\) \{/.test(body) && /const plook = profileLookNodes\(P\);/.test(body), "the light march's form takes the noise at its means (no read)");
  // Guerrilla's body: the shape volume read in the layer's own frame, by every form (no gate), through the one rule.
  ok(/const low = vec4\(R\.shape\.sample\(suv\)\.level\(clamp\(lodS, 0, CLOUD_NOISE_LEVELS\.shape - 1\)\)\)\.toVar\(`swgCloud\$\{tag\}Low`\);/.test(body) && /const pBase = float\(baseShapeOf\(SHAPE_NODE, low\.x, low\.y, low\.z, low\.w, q1\.y\)\)/.test(body) && !/pl5\.z|P\.pl5/.test(body), "every form reads the shape volume's base shape through `baseShapeOf` (the light form at its own step's level), with no dial or gate before it");
  ok(/const suv = vec3\(along\.div\(sTile\)\.add\(sO\.x\), upM\.div\(sTile\.mul\(R\.l5\.y\)\)\.add\(o2W\.x\), across\.div\(sTile\)\.add\(sO\.y\)\)/.test(body), "in the layer's own frame (its streak axis, its tile, `tallness` times as tall, the main thread's offsets)");
  // (The lean clouds experiment's 2016 version: the growth the cover also decided, and the density's count of it, are out with the
  // growing steps, his even.)
  ok(!/cov\.assign/.test(body) && body.indexOf('If(m.x.greaterThan(1e-3)') > 0 && body.indexOf('If(m.x.greaterThan(1e-3)') < body.indexOf('const g3 ='), 'the cover (never the grade) gates the shape before the third slice is read (the grade never passes the cover)');
  // (The role swap: the light steps take the cut apart, so the light form is ours' alone again and takes the same three inputs.)
  ok(/const above = max\(b0\.add\(colM\)\.sub\(y\), 0\);/.test(body) && /const inputs = \[\s*\{ name: 'p', type: 'vec3' \},\s*\{ name: 'y', type: 'float' \},\s*\{ name: 'fp', type: 'float' \},\s*\];\s*return Fn\(/.test(body), "the column above is read at the sample's own height (its switch and the step's middle went), so both forms take the same three inputs");
}

// ---------------------------------------------------------------------------------------------- 3. the cut held to e5c4fc1
{
  // The density: the tree's `profileAt` against e5c4fc1's at the body's 1 (Guerrilla's order), at random places, types, grades,
  // base shapes and noise. The old form is `mix(flat, cut, 1)`, the new the cut itself, so the two agree within a rounding.
  const curves = new Float32Array(PROFILE_TYPE_FLOATS);
  packProfileTypes(curves);
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  const oCurves = new Float32Array(O_PR.PROFILE_TYPE_FLOATS);
  O_PR.packProfileTypes(oCurves);
  const oTypes = new Float32Array(O_LY.CLOUD_TYPE_FLOATS);
  O_LY.packTypes(oTypes);
  const look = profileLookNumbers();
  const oLook = { ...O_PR.profileLookNumbers(), body: 1 };
  let worst = 0;
  let worstDim = 0;
  let n = 0;
  for (let i = 0; i < 20000; i++) {
    const a = Math.floor(rnd() * CLOUD_TYPES.length);
    const b = Math.floor(rnd() * CLOUD_TYPES.length);
    const w0 = rnd();
    const t = blendProfileType(curves, typesF, a, b, b, w0, 1 - w0, 0, newProfileType());
    const ot = O_PR.blendProfileType(oCurves, oTypes, a, b, b, w0, 1 - w0, 0, O_PR.newProfileType());
    const pin = { h: rnd() * 1.1 - 0.05, top: rnd(), grade: rnd(), cloudScale: 0.2 + 3 * rnd(), layerDensity: 0.5 + rnd(), wispy: rnd(), wispyFine: rnd(), billowy: rnd(), billowyFine: rnd(), base: rnd() };
    const pa = profileAt(SHAPE_NUM, pin, t, look, newProfileAt());
    const po = O_PR.profileAt(O_SH.SHAPE_NUM, pin, ot, oLook, O_PR.newProfileAt());
    worst = Math.max(worst, Math.abs(pa.sigma - po.sigma));
    worstDim = Math.max(worstDim, Math.abs(pa.dim - po.dim));
    n++;
  }
  ok(worst < 1e-12 && worstDim < 1e-12, `the density is e5c4fc1's on Guerrilla's body (body 1) at ${n} random places, types, grades, base shapes and noises (extinction within ${worst.toExponential(1)}, depth within ${worstDim.toExponential(1)})`);
  // The base shape: the rule the march read inline at e5c4fc1, now one function over numbers or nodes.
  const old = src('src/sky/clouds/cloudMarch.ts');
  ok(!old.includes('bLow.y.mul(0.625)'), 'the march no longer writes the base shape inline (it calls `baseShapeOf`)');
  const oldMarch = readFileSync(join(OLD, 'sky/clouds/cloudMarch.ts'), 'utf8');
  ok(oldMarch.includes('const bWf = bLow.y.mul(0.625).add(bLow.z.mul(0.25)).add(bLow.w.mul(0.125));') && oldMarch.includes('const bBillows = clamp(bLow.x.sub(bWf.sub(1)).div(max(float(2).sub(bWf), 1e-5)), 0, 1);') && oldMarch.includes('pBase.assign(mix(bWf, bBillows, q1.y));'), "e5c4fc1's march wrote it so (the octaves' sum, the Perlin-Worley dilated by it, mixed by billow)");
  let worstB = 0;
  for (let i = 0; i < 5000; i++) {
    const l = [rnd(), rnd(), rnd(), rnd()];
    const bl = rnd();
    const wf = l[1] * 0.625 + l[2] * 0.25 + l[3] * 0.125;
    const bil = Math.min(1, Math.max(0, (l[0] - (wf - 1)) / Math.max(2 - wf, 1e-5)));
    worstB = Math.max(worstB, Math.abs(baseShapeOf(SHAPE_NUM, l[0], l[1], l[2], l[3], bl) - (wf + (bil - wf) * bl)));
  }
  ok(worstB === 0, "and `baseShapeOf` works that rule to the bit (the octaves' shares the noise's own fbm)");
  ok(SHAPE_NUM === SH.SHAPE_NUM && CLOUD_NOISE_SPEC.fbm.join() === '0.625,0.25,0.125', "its shares are the shape volume's octaves' (`CLOUD_NOISE_SPEC.fbm`)");

  // The light: the tree's octaves and phases against e5c4fc1's at its shipped sides of the removed switches (the third octave
  // whole, the rim added), at every cosine, rim and depth: the same light within a rounding (the rim's form is `p0 + r·hg`
  // where e5c4fc1 worked `mix(p0, hg, r) + r·p0`).
  const L = LI.lightLookNumbers();
  const OLk = O_LI.lightLookNumbers();
  ok(OLk.octaveThird === 1 && OLk.rimAdd === 1 && OLk.powderDepth === 60 && O_SH.CLOUD_LOOK.rimsByDepth === 1, "e5c4fc1 shipped the third octave whole, the rim added and the rims by depth (the sides kept)");
  let worstL = 0;
  const pN = [0, 0, 0, 0];
  const pO = [0, 0, 0, 0];
  const fN = [0, 0, 0, 0];
  const fO = [0, 0, 0, 0];
  for (const c of [-1, -0.5, 0, 0.4, 0.9, 0.995, 1]) {
    for (const rim of [0, 0.15, 0.5, 0.95]) {
      LI.rayPhasesOf(LI.LIGHT_NUM, L, c, rim, 0.9, pN);
      O_LI.rayPhasesOf(O_LI.LIGHT_NUM, OLk, c, rim, 0.9, pO);
      for (const tau of [0, 0.2, 1, 5, 20, 60]) {
        for (const ramp of [undefined, 0.6, 1]) {
          LI.octaveFallsOf(LI.LIGHT_NUM, L, tau, fN, ramp);
          O_LI.octaveFallsOf(O_LI.LIGHT_NUM, OLk, tau, fO, ramp);
          const a = LI.octavesWith(LI.LIGHT_NUM, fN, pN);
          const b = O_LI.octavesWith(O_LI.LIGHT_NUM, fO, pO);
          worstL = Math.max(worstL, Math.abs(a - b) / Math.max(Math.abs(b), 1e-30));
        }
      }
    }
  }
  ok(worstL < 1e-12, `the light at e5c4fc1's shipped sides to within a rounding (relative ${worstL.toExponential(1)})`);
  // The depth light: e5c4fc1 took `mix(sig · powderDepth, tauN, rimsByDepth)` at 1, the tree the light march's depth itself.
  ok(/const dl = depthLightOf\(LIGHT_NODE, look, L7\.z\.mul\(PL4\.w\), tauN, cL\);/.test(march) && /const depthIn = mix\(sig\.mul\(L4\.x\), tauN, L7\.w\);/.test(oldMarch), "the dark rims and the inner glow read the light march's depth toward the light, the side e5c4fc1 shipped");

  // The types' table: every lane the card still reads is e5c4fc1's to the bit; the lanes freed (the older model's vertical
  // profile and taper) are nought.
  const V = LY.CLOUD_TYPE_VEC4 * 4;
  let lanes = true;
  let freed = true;
  for (let i = 0; i < CLOUD_TYPES.length; i++) {
    for (const k of [3, 4, 5, 6, 7, 8, 9, 11]) if (!Object.is(typesF[i * V + k], oTypes[i * V + k])) lanes = false;
    for (const k of [0, 1, 2, 10]) if (typesF[i * V + k] !== 0) freed = false;
  }
  ok(LY.CLOUD_TYPE_VEC4 === O_LY.CLOUD_TYPE_VEC4 && lanes && freed, "the types' table: anvil, cells, billow, erosion, stretch, density, wet and thickness in e5c4fc1's lanes to the bit, the freed lanes (p0.xyz, p2.z) nought");
  ok(CLOUD_TYPES.every((t: string) => !('rise' in CLOUD_TYPE_TUNE[t]) && !('taper' in CLOUD_TYPE_TUNE[t])), "and the type rows hold no vertical profile of the older model's (each type's is its curves)");

  // The march's uniforms: every lane a graph still reads holds what e5c4fc1's writers put there, after the same frame.
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus'), newCloudLayer('altocumulus')];
  layers[1].turn = 33;
  const f = newStackFrame();
  f.level = 1.5;
  f.groundY = 20;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const count = packStack(layers, f, stack);
  const streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  for (let i = 0; i < count; i++) streakInto(layers[i].types, layers[i].shares, layers[i].seed, layers[i].turn, streaks, i * 2);
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  drift[0] = 12345.25;
  drift[1] = -6789.5;
  drift[4] = -300.75;
  drift[5] = 9001.125;
  const cam = { x: 812.5, z: -1999.75 };
  O_PR.PROFILE_LOOK.model = 1;
  O_PR.PROFILE_LOOK.body = 1;
  for (const M of [MA, O_MA]) {
    M.writeDials(M.CLOUD_U);
    M.writeProfileDials(M.CLOUD_U);
    M.writeEvolve(M.CLOUD_U, 1_795_988_000.5, 0.3);
    M.writeOffsets(M.CLOUD_U, stack, count, drift, streaks, cam);
    M.writeReachInto(M.CLOUD_U, stack, count);
  }
  const u = MA.CLOUD_U;
  const o = O_MA.CLOUD_U;
  const kept: [string, string][] = [
    ['t0', 'x'], ['t1', 'yz'], ['t2', 'yz'], ['l1', 'w'], ['l2', 'xyzw'], ['l3', 'xyzw'], ['l4', 'yzw'], ['l5', 'y'], ['l6', 'xy'],
    // (The lean round: the lanes of the patches out on this branch are no longer read: the hashed jitter's t4, the surface walk's t6 and l14,
    // `surfaceFrom`'s t7.w, `blueNoise` and `jitterStart`'s t8.zw, the straddle's t10, `growSearch`'s t11.z, the approach's t15 (gone whole since),
    // t16.y and pl4.z, the walked jitter's distance pl5.x. The 2016 version, `c2016/2a`: the step rules' lanes are out, t7, t8, t12 and t16
    // whole, t0.w, t1.x, t2.x, t13.xy and t14.yzw no longer written; t0.yz, t1.w and t2.w carry his march's numbers, his exit and his
    // fade's k, held by `cloud2016.test.ts`; after the round's check, `growOverTops`' t11.y is written no longer with the density's count of
    // the cover that read it, `cloudBands.test.ts`.)
    ['l7', 'yz'], ['l8', 'xyzw'], ['l9', 'xyz'], ['l11', 'xyzw'], ['t5', 'w'], ['l12', 'w'], ['l13', 'yw'],
    ['t13', 'zw'],
    ['pl0', 'xyzw'], ['pl1', 'xyzw'], ['pl2', 'xyzw'], ['pl3', 'xyzw'], ['pl4', 'xyw'], ['pl5', 'y'], ['pn', 'xyzw'], ['st', 'xyz'],
  ];
  const off: string[] = [];
  for (const [v, ks] of kept) for (const k of ks) if (!Object.is((u as Any)[v][k], (o as Any)[v][k])) off.push(`${v}.${k}`);
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    for (const k of ['x', 'y']) if (!Object.is(u.off[i][k], o.off[i][k])) off.push(`off[${i}].${k}`);
    for (const k of ['x', 'z', 'w']) if (!Object.is(u.off2[i][k], o.off2[i][k])) off.push(`off2[${i}].${k}`);
    for (const k of ['x', 'y', 'z', 'w']) {
      if (!Object.is(u.streak[i][k], o.streak[i][k])) off.push(`streak[${i}].${k}`);
      if (!Object.is(u.poff[i][k], o.poff[i][k])) off.push(`poff[${i}].${k}`);
      if (!Object.is(u.rch[i][k], o.rch[i][k])) off.push(`rch[${i}].${k}`);
    }
  }
  for (let i = 0; i < u.ptypes.length; i++) for (const k of ['x', 'y', 'z', 'w']) if (!Object.is(u.ptypes[i][k], o.ptypes[i][k])) off.push(`ptypes[${i}].${k}`);
  ok(off.length === 0, `every lane of the march's uniforms a graph still reads is e5c4fc1's to the bit after the same frame (${off.length ? off.join(', ') : 'all of them'})`);
  ok(!('l0' in u) && !('l10' in u) && !('t3' in u) && !('t9' in u) && !('t4' in u) && !('t6' in u) && !('l14' in u) && !('t10' in u) && !('t7' in u) && !('t8' in u) && !('t12' in u) && !('t16' in u), "the vectors only the older model, the removed switches, the lean round's patches and the 2016 version's replaced steps read are gone (l0, l10, t3, t9, t4, t6, l14, t10, t7, t8, t12, t16)");
  // The resolve's dials: the far fill-in's vector went; the 2016 version's history writes his weights' dials in rd0 and rd2 (held by
  // `cloud2016.test.ts`) and drops rd3 to rd5 with the clamp, the fetch's blend and the held keeps; the reactive mark and the depth
  // match, rd1.zw, are e5c4fc1's.
  RS.writeReuseDials(RS.CLOUD_RU);
  O_RS.writeReuseDials(O_RS.CLOUD_RU);
  const ro: string[] = [];
  for (const k of ['z', 'w']) if (!Object.is((RS.CLOUD_RU as Any).rd1[k], (O_RS.CLOUD_RU as Any).rd1[k])) ro.push(`rd1.${k}`);
  ok(ro.length === 0 && !('ff' in RS.CLOUD_RU) && !('farPixelOf' in RS) && !('rd3' in RS.CLOUD_RU) && !('rd4' in RS.CLOUD_RU) && !('rd5' in RS.CLOUD_RU), `the resolve's dials still read are e5c4fc1's (${ro.length ? ro.join(', ') : 'rd1.zw'}); the far fill-in's vector and rule, and the 2016 version's replaced vectors, are gone`);
  // The map's tune: every lane e5c4fc1's with the profile drawn, but t17.z (the third slice's gate, free now) and t17.w.
  const tN = new Float32Array(MP.MAP_TUNE_FLOATS);
  const tO = new Float32Array(O_MP.MAP_TUNE_FLOATS);
  MP.packMapTune(MP.CLOUD_MAP_TUNE, new MP.CloudMapFrame(), tN);
  O_MP.packMapTune(O_MP.CLOUD_MAP_TUNE, new O_MP.CloudMapFrame(), tO);
  const mo: number[] = [];
  for (let i = 0; i < 70; i++) if (!Object.is(tN[i], tO[i])) mo.push(i);
  ok(MP.MAP_TUNE_FLOATS === O_MP.MAP_TUNE_FLOATS && mo.length === 0 && tO[70] === 1 && tN[70] === 0, `the map's tune is e5c4fc1's (with the profile drawn) in every lane read (${mo.length ? mo.join(', ') : 'all 70'}), its gate's lane free`);
  // The stack: every lane e5c4fc1's but s6.w, which held a layer's `overGround` (0 in every world) and since the one model holds
  // the layer's high flag (1 where every type is alto or cirro).
  const sO = new Float32Array(O_LY.CLOUD_STACK_FLOATS);
  const fO2 = O_LY.newStackFrame();
  fO2.level = 1.5;
  fO2.groundY = 20;
  const cO = O_LY.packStack(layers.map((l: Any) => ({ ...l, overGround: 0 })), fO2, sO);
  let sameStack = cO === count;
  let flags = true;
  const VS = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < CLOUD_STACK_FLOATS; i++) {
    const lane = i % VS;
    const li = Math.floor(i / VS);
    if (lane === 27 && li < count) {
      if (sO[i] !== 0 || stack[i] !== (cloudLayerHigh(layers[li].types) ? 1 : 0)) flags = false;
    } else if (!Object.is(stack[i], sO[i])) sameStack = false;
  }
  ok(sameStack && flags, "the packed stack is e5c4fc1's to the bit but s6.w, nought there (`overGround`) and the layer's high flag here");
  // The base channel's scale: e5c4fc1's with no layer over the ground, which no world ever set.
  const G = { on: 1, hRef: 120, hMin: -300, hMax: 900 };
  ok(MP.baseScaleOf(MP.CLOUD_MAP_TUNE, G) === O_MP.baseScaleOf(O_MP.CLOUD_MAP_TUNE, G, 0), "the base channel's scale is e5c4fc1's with no layer riding the ground");
  O_PR.PROFILE_LOOK.model = 0;
  O_PR.PROFILE_LOOK.body = 0;
}

// ---------------------------------------------------------------------------------------------- 4. the lift, the packing
{
  const gs = Array.from({ length: 401 }, (_, i) => i / 400);
  ok(gs.every((g) => Object.is(liftGradeOf(SHAPE_NUM, g, 0), g) || Math.abs(liftGradeOf(SHAPE_NUM, g, 0) - g) < 1e-12), 'a lift of nought gives the grade back');
  ok([0, 0.5, 1.5, 4].every((L) => liftGradeOf(SHAPE_NUM, 0, L) === 0 && Math.abs(liftGradeOf(SHAPE_NUM, 1, L) - 1) < 1e-12), 'the lift keeps nought nought (nothing past the cover\'s footprint) and one one');
  ok([0.5, 1.5, 4].every((L) => gs.every((g, i) => i === 0 || liftGradeOf(SHAPE_NUM, g, L) >= liftGradeOf(SHAPE_NUM, gs[i - 1], L) - 1e-15) && gs.every((g) => liftGradeOf(SHAPE_NUM, g, L) >= g - 1e-15 && liftGradeOf(SHAPE_NUM, g, L) <= 1)), 'it never falls with the grade, lifts it, and never passes one');
  ok(Math.abs(liftGradeOf(SHAPE_NUM, 0.01, 1.5) / 0.01 - 2.5) < 0.05, 'near the rim it is the grade times one and the lift, so the eroded edge stands further out');
  ok([-0.5, -0.8].every((L) => gs.every((g, i) => liftGradeOf(SHAPE_NUM, g, L) <= g + 1e-15 && (i === 0 || liftGradeOf(SHAPE_NUM, g, L) >= liftGradeOf(SHAPE_NUM, gs[i - 1], L) - 1e-15)) && liftGradeOf(SHAPE_NUM, 0, L) === 0 && Math.abs(liftGradeOf(SHAPE_NUM, 1, L) - 1) < 1e-12), 'under nought it lowers the grade, never falling with it, nought and one kept');
  // The fixer: under nought the cover is lowered, the footprint drawn in (the outer share of every grade taken), not the rim
  // thinned to a speckle the erosion eats.
  ok([-0.2, -0.4, -0.6].every((L) => gs.every((g) => (g <= -L + 1e-12 ? liftGradeOf(SHAPE_NUM, g, L) === 0 : Math.abs(liftGradeOf(SHAPE_NUM, g, L) - (g + L) / (1 + L)) < 1e-12))), 'under nought every grade at or under the lowering is nought and the rest is carried from there to one: the footprint drawn in');
  ok(liftGradeOf(SHAPE_NUM, 0.5, -0.99) === liftGradeOf(SHAPE_NUM, 0.5, -0.95) && liftGradeOf(SHAPE_NUM, 0.99, -0.95) > 0, 'held at −0.95, so a heart is never taken whole');
  const prof = src('src/sky/clouds/cloudProfile.ts');
  const why = prof.slice(prof.indexOf('The graded cover lifted (over nought)'), prof.indexOf('coverLift: 0,'));
  ok(PROFILE_LOOK.coverLift === 0 && ['V1', 'V2', 'V5', 'IMG_1154', 'IMG_1145', 'IMG_1187', 'IMG_1192'].every((v) => why.includes(v)) && /\d+\.\d%/.test(why), "the lift's start says the views it was measured at and their numbers (the fair comparison's measure)");
  // The fixer: each type's own lift, cumulus's and cirrus's measured, the rest nought; their reason names the views and numbers.
  const whyT = prof.slice(prof.indexOf("Each type's own `coverLift`"), prof.indexOf('export const PROFILE_TYPE_TUNE'));
  ok(PROFILE_TYPE_TUNE.cumulus.coverLift === -0.35 && PROFILE_TYPE_TUNE.cirrus.coverLift === -0.6 && CLOUD_TYPES.every((t: string) => t === 'cumulus' || t === 'cirrus' || PROFILE_TYPE_TUNE[t].coverLift === 0) && ['V1', 'V2', 'V5', 'IMG_1154', 'IMG_1145', 'IMG_1187', 'IMG_1192'].every((v) => whyT.includes(v)) && /\d+\.\d%/.test(whyT) && /no one lift brings both within a tenth/.test(whyT), "each type's own cover lift: cumulus's and cirrus's measured at the fair comparison's views (the cirrus stands' miss said), every other type's nought");
  // (The lean round: the margin the approach read, `profileMarginOf` over `nearBand`, and its three checks are out on this branch with
  // the approach.)
  ok(!('profileMarginOf' in PR) && !('nearBand' in PROFILE_LOOK), 'no margin is left in the density or its dials');
  // The light's depth and the height share in one number, through the card's 32-bit floats.
  let worstD = 0;
  let worstH = 0;
  for (let i = 0; i <= 200; i++) {
    for (let j = 0; j <= 200; j++) {
      const dim = i / 200;
      const hw = j / 200;
      const y = Math.fround(packDimHwOf(SHAPE_NUM, Math.floor, dim, hw));
      const d2 = Math.floor(y) / PROFILE_DIM_STEPS;
      const h2 = y - Math.floor(y);
      worstD = Math.max(worstD, Math.abs(d2 - dim));
      worstH = Math.max(worstH, Math.abs(h2 - Math.min(hw, 0.9999)));
    }
  }
  ok(worstD <= 1 / PROFILE_DIM_STEPS && worstH < 2e-4, `the depth packs beside the height share and reads back through 32-bit floats (depth within ${worstD.toExponential(2)}, share within ${worstH.toExponential(2)})`);
  ok(/const dY = fract\(d\.y\)\.toVar\('swgCloudHwP'\);/.test(march) && /const dimP = floor\(d\.y\)\.mul\(1 \/ PROFILE_DIM_STEPS\)\.toVar\('swgCloudDimP'\);/.test(march) && /packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\)/.test(march), 'and the march packs it so and reads it so');
  ok(!/\bmarg\b|profileMarginOf/.test(march.replace(/\/\/[^\n]*\n/g, '\n')) && /const grade = float\(liftGradeOf\(SHAPE_NODE, g3\.x, P\.pl4\.y\.add\(c1\.z\)\)\)/.test(march), "the march works no margin and reads the lifted grade (`coverLift`, the look's and the type's own from its curves' c1.z)");
}

// ---------------------------------------------------------------------------------------------- 5. the composite's frame
{
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  layers[1].turn = 33;
  const f = newStackFrame();
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const count = packStack(layers, f, stack);
  const streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  for (let i = 0; i < count; i++) streakInto(layers[i].types, layers[i].shares, layers[i].seed, layers[i].turn, streaks, i * 2);
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  drift[0] = 12345.25;
  drift[1] = -6789.5;
  drift[4] = -300.75;
  drift[5] = 9001.125;
  const u = CLOUD_U;
  /** The card's composite coordinate (`cuv`, before the clock) for a world place `wx, wz` seen from `cam`, curl's bend aside. */
  const cuvAt = (layer: number, cam: { x: number; z: number }, wx: number, wy: number, wz: number): number[] => {
    writeOffsets(u, stack, count, drift, streaks, cam);
    const o2 = u.off2[layer];
    const sk = u.streak[layer];
    const px = wx - cam.x;
    const pz = wz - cam.z;
    const along = (px * o2.z + pz * o2.w) / sk.x;
    const across = pz * o2.z - px * o2.w;
    const tile = PROFILE_LOOK.noiseTile;
    const da = along / tile;
    const du = (wy - stack[layer * CLOUD_LAYER_VEC4 * 4]) / tile;
    const dc = across / tile;
    const T = DETAIL_TURN;
    const po = u.poff[layer];
    return [T[0] * da + T[1] * du + T[2] * dc + po.x, T[3] * da + T[4] * du + T[5] * dc + po.y, T[6] * da + T[7] * du + T[8] * dc + po.z];
  };
  const fr = (v: number): number => v - Math.floor(v);
  let worst = 0;
  for (const layer of [0, 1]) {
    for (const [wx, wz] of [[100.5, -2000.25], [53111.5, 70000.75], [-4000, 812.5]]) {
      const a = cuvAt(layer, { x: 0.5, z: -0.5 }, wx, 1800, wz);
      const b = cuvAt(layer, { x: 812345.5, z: -1999.75 }, wx, 1800, wz);
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(fr(a[k]) - fr(b[k]));
        worst = Math.max(worst, Math.min(d, 1 - d));
      }
    }
  }
  ok(worst < 2e-4, `a sample's place in the composite is a function of its world place, whatever the camera (worst ${worst.toExponential(2)} of a tile between cameras 800 km apart)`);
  ok(/const cuv = vec3\(da\.mul\(T3\[0\]\)\.add\(du\.mul\(T3\[1\]\)\)\.add\(dc\.mul\(T3\[2\]\)\)\.add\(pOf\.x\), da\.mul\(T3\[3\]\)\.add\(du\.mul\(T3\[4\]\)\)\.add\(dc\.mul\(T3\[5\]\)\)\.add\(pOf\.y\), da\.mul\(T3\[6\]\)\.add\(du\.mul\(T3\[7\]\)\)\.add\(dc\.mul\(T3\[8\]\)\)\.add\(pOf\.z\)\)\.add\(P\.pn\.xyz\)/.test(march), "the card takes that coordinate as the check works it (the turned frame at the composite's tile), its clock beside it");
  writeEvolve(u, 1_795_988_000.5, 0.5);
  ok([u.pn.x, u.pn.y, u.pn.z].every((v: number) => v >= 0 && v < 1), "the composite's clock is worked in doubles as a share of its tile, wrapped");
}

// ---------------------------------------------------------------------------------------------- 6. the light terms
{
  const lit = march.slice(march.indexOf("const dY = fract(d.y).toVar('swgCloudHwP');"), march.indexOf('const S = Ls.mul(dl)'));
  ok(/const glowP = float\(depthGlowOf\(SHAPE_NODE, plookL, dimP, dY, tau, cL\)\)\.toVar\('swgCloudGlowP'\);/.test(lit) && /octavesWith\(LIGHT_NODE, falls, ph\)\.add\(glowP\.mul\(ph\[1\]\)\)/.test(lit), "the glow of multiple scattering by the profile's depth (the light march's optical depth and the ray's cosine to the light) is added to each body's octaves at its first multiple-scattering octave's phase");
  ok(/const amb = amb0\.mul\(ambientDepthOf\(SHAPE_NODE, plookL, dimP\)\);/.test(lit), "the ambient falls with the depth into the profile, on top of the light's own terms");
  ok(PROFILE_LOOK.todayGlow === 0.5, "the look's inner glow is taken at `todayGlow` (a half to start)");
  ok(!/\.sample\(/.test(lit), 'the light terms are arithmetic on numbers the sample has: no read');
}

// ---------------------------------------------------------------------------------------------- 7. the composite noise
{
  ok(CLOUD_NOISE_SIZES.composite === 128 && CLOUD_NOISE_LEVELS.composite === 8, 'the composite is 128 cubed with eight levels');
  ok(!('detail' in CLOUD_NOISE_SIZES) && !('detail' in CLOUD_NOISE_LEVELS) && !('detail' in CLOUD_NOISE_SPEC), 'and the detail volume, the older model\'s erosion, is gone');
  ok(CLOUD_NOISE_SPEC.composite.wispy[1] / CLOUD_NOISE_SPEC.composite.wispy[0] >= 1.3 && CLOUD_NOISE_SPEC.composite.wispy[1] / CLOUD_NOISE_SPEC.composite.wispy[0] <= 1.7 && CLOUD_NOISE_SPEC.composite.billowy[1] / CLOUD_NOISE_SPEC.composite.billowy[0] >= 1.3 && CLOUD_NOISE_SPEC.composite.billowy[1] / CLOUD_NOISE_SPEC.composite.billowy[0] <= 1.7, "each finer channel changes 1.3 to 1.7 times faster than its partner (the 2023 readers' measure)");
  const calls: string[] = [];
  const copies: [string, number][] = [];
  const r: Any = {
    compute(nd: Any) {
      calls.push(String(nd?.name ?? 'compute'));
    },
    compileComputeAsync: () => Promise.resolve(),
    copyTextureToTexture(_a: Any, b: Any, _box: THREE.Box3, _at: THREE.Vector3, _sl: number, dl: number) {
      copies.push([b.name, dl]);
    },
    backend: { device: null, copyTextureToBuffer: async () => new Uint8Array([41, 40, 125, 124]) },
  };
  const noise = cloudNoise(r);
  await noise.bakeAll();
  const toComp = copies.filter(([n]) => n === 'clouds-composite-noise').map(([, l]) => l);
  ok(toComp.length === 7 && toComp.every((l, i) => l === i + 1), `its levels are baked by the static wave's box filter and copied into it, levels 1 to 7 (${toComp.join(', ')})`);
  ok(calls.length === 2 * CLOUD_NOISE_SPEC.slabs + 1 + (CLOUD_NOISE_LEVELS.shape - 1) + (CLOUD_NOISE_LEVELS.composite - 1) && !copies.some(([n]) => /detail/.test(n)), `baked behind the screen a slab at a time beside the shape volume's slab (${calls.length} dispatches: two a slab, the curl, every level; no detail volume)`);
  ok(noise.meansRead && Math.abs(noise.means[0] - 41 / 255) < 1e-12 && Math.abs(noise.means[3] - 124 / 255) < 1e-12, "its channels' means read back once from its last level (one texel, the mean of all)");
  writeProfileDials(CLOUD_U);
  ok(Math.abs(CLOUD_U.pm.x - 41 / 255) < 1e-12 && Math.abs(CLOUD_U.pm.z - 125 / 255) < 1e-12, "and handed to the light march's form");
  ok(noise.composite.mipmapsAutoUpdate === false && noise.composite.generateMipmaps === true && noise.composite.minFilter === THREE.LinearMipmapLinearFilter, 'read trilinearly through its own levels, which three never makes over');
}

// ---------------------------------------------------------------------------------------------- 8. the console, the menu, the dials
{
  // The density's dials into the card's vectors, every one in its slot; each type's curves in theirs.
  PROFILE_LOOK.sharpen = 0.45;
  writeProfileDials(CLOUD_U);
  const u = CLOUD_U;
  ok(u.pl0.x === PROFILE_LOOK.sigma && u.pl1.y === 0.45 && u.pl2.y === PROFILE_LOOK.ambientDepth && u.pl3.x === PROFILE_LOOK.glow && u.pl4.x === PROFILE_LOOK.relaxToward && u.pl4.y === PROFILE_LOOK.coverLift && u.pl4.w === PROFILE_LOOK.todayGlow && u.pn.w === PROFILE_LOOK.noiseTile, "the density's dials reach the card's vectors, each in its slot (`nearBand`'s pl4.z and `holdFrom`'s pl5.x out on this branch)");
  PROFILE_LOOK.sharpen = 0.5;
  const ci = CLOUD_TYPES.indexOf('cirrus');
  ok(Math.abs(u.ptypes[ci * 2].x - PROFILE_TYPE_TUNE.cirrus.baseFloor) < 1e-6 && Math.abs(u.ptypes[ci * 2 + 1].y - PROFILE_TYPE_TUNE.cirrus.wispyAt) < 1e-6 && Math.abs(u.ptypes[ci * 2 + 1].z - PROFILE_TYPE_TUNE.cirrus.coverLift) < 1e-6, "each type's curves too, two vectors a type in the types' order, its own cover lift in the second's z");
  // The console.
  CLOUD_IN.tau = 1_795_988_000.5;
  CLOUD_IN.camX = 10.5;
  CLOUD_IN.camZ = -20.5;
  CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
  CLOUD_RUN.setLayers([cleanLayer({ name: 'alone', types: ['cumulus'], cover: [0.35, 0.35, 0.35, 0.35, 0.35] } as never, null)]);
  const a = cloudsDebug({ tune: { profile: { sharpen: 0.4 }, profileTypes: { cumulus: { topFrom: 0.42 }, nope: { topFrom: 1 } } } }) as Any;
  ok(PROFILE_LOOK.sharpen === 0.4 && a.march.profile.sharpen === 0.4 && !('model' in a.march.profile) && PROFILE_TYPE_TUNE.cumulus.topFrom === 0.42 && a.march.profileTypes.cumulus.topFrom === 0.42 && (a.said ?? []).some((w: string) => /nope is not a type/.test(w)), "`clouds({ tune: { profile } })` moves a density dial and the report says so (no model in it); a type's curve through `profileTypes`, a type that is not one refused in words");
  PROFILE_LOOK.sharpen = 0.5;
  PROFILE_TYPE_TUNE.cumulus.topFrom = 0.3;
  // The menu: every density dial a slider with its note, each type's curves; no switch.
  const groups = cloudDialSet().groups;
  const pg = groups.find((g: Any) => g.title === 'The density (alto, cirro)');
  const cg = groups.find((g: Any) => g.title === 'The type curves');
  ok(!!pg && !pg.dials.some((d: Any) => d.kind === 'choice' || d.key === 'tune.profile.model' || d.key === 'tune.profile.body'), "the menu's Clouds section has the density's group with no model switch and no body dial");
  const keys = Object.keys(PROFILE_LOOK) as string[];
  ok(!!pg && keys.every((k) => pg.dials.some((d: Any) => d.key === `tune.profile.${k}` && d.note.length > 30)), `a slider for every one of the density's ${keys.length} dials, each with its note`);
  // The lab-and-menu build: ours' profile draws only a layer whose every type is alto or cirro, so only those five types' curves are its
  // sliders (the low types' profile curves read by nothing were taken out); a low type's curve is the cut's pair.
  const high = CLOUD_TYPES.filter((t) => ['altostratus', 'altocumulus', 'cirrus', 'cirrocumulus', 'cirrostratus'].includes(t));
  ok(!!cg && cg.dials.filter((d: Any) => d.key.startsWith('tune.profileTypes.')).length === high.length * Object.keys(PROFILE_CURVE_RANGE).length && cg.dials.filter((d: Any) => d.key.startsWith('tune.recipe.')).length === 2 * (CLOUD_TYPES.length - high.length), `and each alto and cirro type's ${Object.keys(PROFILE_CURVE_RANGE).length} curves, each low type's two (${cg?.dials.length} sliders)`);
  ok(/One type alone: clouds\(\{ layers: \[\{ name: 'alone', types: \['cirrus'\]/.test(pg?.note ?? ''), "the group's note carries the how-to's line (a type alone)");
  ok(keys.every((k) => (PROFILE_LOOK as Any)[k] >= (PROFILE_LOOK_RANGE as Any)[k][0] && (PROFILE_LOOK as Any)[k] <= (PROFILE_LOOK_RANGE as Any)[k][1]), 'every dial starts in its range');
  const readme = src('README.md');
  ok(keys.every((k) => readme.includes(`\`${k}\``)) && ['gradeReach', 'gradePower', 'smallScale', 'sizePower', 'tallRef', 'tallLeast', 'tallMost', 'cloudSpread', 'sheetSpread', 'rainDensity'].every((k) => readme.includes(`\`${k}\``)), "every density dial and the third slice's ten map dials have their README rows");
  ok(/## The shape proof in the game/.test(readme), 'and the README holds the how-to');
}

// ---------------------------------------------------------------------------------------------- 9. the third slice written always
{
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(!/t17v\.z\.greaterThan|tune\.element\(int\(17\)\)\.z/.test(gpu) && /const st3 = storageTexture\(target3, ivec2\(i, j\), v3\)\.depth\(l\);/.test(gpu) && /out3\.assign\(vec4\(grade, pscale\.div\(PROFILE_SCALE_ENC\)\.clamp\(0, 1\), 0, 0\)\);/.test(gpu), 'the card works the third slice and stores it at every texel (its gate went with the switch)');
  ok(!/near2|far2/.test(gpu.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'and keeps no second slice of its own (no graph read it; the rain at the camera reads the twin)');
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(!/modelSeen|PROFILE_LOOK\.model/.test(run) && /for \(const slice of \[0, 2\] as const\) \{/.test(run), "the run writes no map anew for a model, and its check holds the first and third slices to their twin always");
}

console.log(`\nshapeProof: ${checks} checks passed`);
process.exit(0);
