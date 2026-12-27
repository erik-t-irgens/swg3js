// The shape proof (`A:\swg3js\port\SHAPE-PROOF-W.md`) and the shape rebuild's step 2: the profile density model, on Guerrilla's
// body, is out of every program, and the cut on our map draws every layer. What is left of it is the light by depth every cloud
// takes and the extinction. Every check runs the game's own code (the profile's functions over numbers, the march's frame writers,
// the console, the menu, the noise's bake over a stand-in renderer), and the card's text where only the card's build hands it over:
//   1. the march's one program, built and compiled against both of its targets, no switch left, one form of the density;
//   3. the cut held to the code it was cut from (e5c4fc1, written out of git and run beside the tree's): the light at its shipped
//      switches' sides, and every lane the card still reads, to the bit or within a rounding;
//   4. the light's depth packed beside the height share;
//   6. the light terms in the lit sample (the ambient by depth, the glow weighted by the depth, the look's glow at its share);
//   7. the noise: the curl picture alone, baked in one dispatch;
//   8. the dials on the console and the menu, every one in its range with a note and a README row;
//   9. the third slice is the cut's, written always.
// (Parts 2 and 5, the profile's density in the march and the composite's frame, went with the profile's density; the numbers are
// kept above them.)
//
// Run: node tools/swg/tests/shapeProof.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanStartsHeld } from './leanLanes.ts';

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
const { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, CLOUD_TYPE_TUNE, cleanLayer, newCloudLayer, newStackFrame, packStack, packTypes } = LY;
const { PROFILE_DIM_STEPS, PROFILE_LOOK, PROFILE_LOOK_RANGE, packDimHwOf } = PR;
const { SHAPE_NUM } = SH;
const { CLOUD_U, streakInto, writeProfileDials } = MA;
const { CLOUD_NOISE_SIZES, CLOUD_NOISE_SPEC, cloudNoise } = NO;
const { CLOUD_IN, CLOUD_RUN, cloudDialSet, cloudsDebug } = RUN;
const O_LY = await load(OLD, 'sky/clouds/cloudLayers.ts');
const O_PR = await load(OLD, 'sky/clouds/cloudProfile.ts');
const O_SH = await load(OLD, 'sky/clouds/cloudShape.ts');
const O_LI = await load(OLD, 'sky/clouds/cloudLight.ts');
const O_MA = await load(OLD, 'sky/clouds/cloudMarch.ts');
const O_MP = await load(OLD, 'sky/clouds/cloudMap.ts');
const O_RS = await load(OLD, 'sky/clouds/cloudResolve.ts');

// ---------------------------------------------------------------------------------------------- 1. one program, no switch
{
  // (The one model, 3 December: the march's sources carry his noise, which the cut reads in the same program.)
  // (Step 6, the clouds cost less: both at the tier's light reads, `this.reads`. Row 24a: and the variant, `mv`.)
  // (The empty-air jump: a second march with the jump written in, `marchJump`, beside the march, `marchG`.)
  // (The far storms' cards: each in the form its set has, `formOf`; off, the very variant, `cloudCards.test.ts`.)
  ok(/this\.marchG = marchGraph\(CLOUD_U, \{ depth, see: this\.see!, reversed, noise: this\.noise, face: CLOUD_FACE\.face, recipe: this\.rn \}, this\.reads, this\.formOf\(MARCH_PLAIN\)\);/.test(march) && /this\.marchJump = marchGraph\(CLOUD_U, \{ depth, see: this\.see!, reversed, noise: this\.noise, face: CLOUD_FACE\.face, recipe: this\.rn \}, this\.reads, this\.formOf\(jumpOf\(MARCH_PLAIN\)\)\);/.test(march) && !/marchOff/.test(march) && !/marchP|marchR|swgCloudModel|modelLast/.test(march), 'the pass builds the march once a model (no second density model, no model on its material, no model remembered): the march and its twin with the empty-air jump written in');
  ok(/for \(const g of \[this\.marchG, this\.marchJump, this\.resolveG, [^\]]*\]\) if \(g\) jobs\.push\(this\.compiled\(WARM_TRACE, g\)\);/.test(march), "it is compiled off the frame against the kind of the pictures it is drawn into (the fill-in's quarter and the whole trace, one kind)");
  ok(/for \(const g of \[this\.marchG, this\.calmG, this\.marchJump, this\.calmJump, this\.resolveG\]\) if \(g\) out\.push\(\{ material: g\.material, object: g\.mesh, where: 'target', into: WARM_TRACE \}\);/.test(march), 'and handed to the warm-up behind the loading screen (no frame waits on a program)');
  // (Step 6b: the mesh chosen once and drawn in its bands, `marchInBands`.)
  // (Row 24a: the program probe's line stands between, debugging's alone; its item 3, the light bake's pair in place of today's
  // while its grids are whole, the jump's choice the same in either pair; item 7, each pair's calm twin while no storm layer stands.)
  // (The empty-air jump: each program's twin with the jump in its place only while the jump's lane is on.)
  // (A hero storm: its own programs in the plain ones' place while one is drawn, never the calm twin.)
  ok(/const march = \(hero !== null \? \(baking \? hero\.bon! : hero\.on!\) : calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\) : baking \? this\.bakeG! : this\.marchG\)\.mesh;\s*const marchJ = !jumping \? null : hero !== null \? \(baking \? hero\.bjon : hero\.jon\) : calm \? \(baking \? this\.bakeCalmJump : this\.calmJump\) : baking \? this\.bakeJump : this\.marchJump;\s*const drawn = marchJ \? marchJ\.mesh : march;[\s\S]{0,600}?this\.marchInBands\(r, into, drawn, dynBands\(bandsOf\(CLOUD_TUNE\.marchBands\)\)\);/.test(march) && /const jumping = CLOUD_U\.l12\.x > 1\.5 && this\.marchJump !== null;/.test(march) && /const moved = F\.version !== this\.layersVersion;/.test(march), 'the frame draws it (the one model, with the empty-air jump only while its lane is on); a change of layers resets the history');
  // (One form of the density, the cut's, which takes the sample's place and height.)
  ok(/export function marchGraph\(u: CloudMarchUniforms, s: MarchSources, reads = LIGHT_READS_ALL, v: MarchVariant = MARCH_PLAIN\): ChainGraph \{/.test(march) && /function densityFn\(R: Reads, Q: RecipeReads\): Any \{/.test(march) && !/DensityForm|swgCloudDensityLight/.test(march), "the density takes no model switch and has one form, the cut's (ours' light form out with ours)");
  ok(!/profileAt|baseShapeOf|liftGradeOf|sampleProfile|P\.ptypes|P\.composite|R\.shape\b/.test(march.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')), "and no line of the march's code reads ours' profile, its base shape, its lift, its third slice, its curves, its composite or the shape volume");
  ok(!('model' in PROFILE_LOOK) && !('body' in PROFILE_LOOK) && !('PROFILE_MODELS' in PR), 'the dials hold no model switch and no body dial');
  const said = PR.tuneProfile({ model: 1, body: 1 });
  ok(said.length === 2 && said.every((w: string) => /is not a profile dial/.test(w)), `the console refuses them in words (${said.join('; ')})`);
}

// ---------------------------------------------------------------------------------------------- 3. the cut held to e5c4fc1
{
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  const oTypes = new Float32Array(O_LY.CLOUD_TYPE_FLOATS);
  O_LY.packTypes(oTypes);
  const oldMarch = readFileSync(join(OLD, 'sky/clouds/cloudMarch.ts'), 'utf8');

  // The light against e5c4fc1's at its shipped sides of the removed switches (the third octave whole, the rim added). The phase
  // scattered once is the droplets' since 15 December, in place of e5c4fc1's two lobes (`cloudMarch.test.ts` holds it), and the
  // octaves' light starts at his 0.7 since then: so the falls are held at e5c4fc1's own dials, at every depth and ramp, and the rim
  // added is held by its form over each one's own body phase (`p0 + r·hg` where e5c4fc1 worked `mix(p0, hg, r) + r·p0`).
  const L = LI.lightLookNumbers();
  const OLk = O_LI.lightLookNumbers();
  ok(OLk.octaveThird === 1 && OLk.rimAdd === 1 && OLk.powderDepth === 60 && O_SH.CLOUD_LOOK.rimsByDepth === 1, "e5c4fc1 shipped the third octave whole, the rim added and the rims by depth (the sides kept)");
  const Lthen = { ...L, octaveExtinction: OLk.octaveExtinction, octaveLight: OLk.octaveLight, octaveGain: OLk.octaveGain };
  let worstF = 0;
  let worstR = 0;
  const pN = [0, 0, 0, 0];
  const pO = [0, 0, 0, 0];
  const fN = [0, 0, 0, 0];
  const fO = [0, 0, 0, 0];
  for (const tau of [0, 0.2, 1, 5, 20, 60]) {
    for (const ramp of [undefined, 0.6, 1]) {
      LI.octaveFallsOf(LI.LIGHT_NUM, Lthen, tau, fN, ramp);
      O_LI.octaveFallsOf(O_LI.LIGHT_NUM, OLk, tau, fO, ramp);
      for (let k = 0; k < 4; k++) worstF = Math.max(worstF, Math.abs(fN[k] - fO[k]) / Math.max(Math.abs(fO[k]), 1e-30));
    }
  }
  for (const c of [-1, -0.5, 0, 0.4, 0.9, 0.995, 1]) {
    for (const rim of [0, 0.15, 0.5, 0.95]) {
      LI.rayPhasesOf(LI.LIGHT_NUM, L, c, rim, 0.9, pN);
      O_LI.rayPhasesOf(O_LI.LIGHT_NUM, OLk, c, rim, 0.9, pO);
      const rimN = pN[0] - LI.phaseOf(LI.LIGHT_NUM, L, c);
      const rimO = pO[0] - O_LI.phaseOf(O_LI.LIGHT_NUM, OLk, 1, c);
      worstR = Math.max(worstR, Math.abs(rimN - rimO) / Math.max(pN[0], pO[0], 1));
    }
  }
  ok(worstF < 1e-12 && worstR < 1e-12, `at e5c4fc1's dials its shipped falls within a rounding (relative ${worstF.toExponential(1)}), and the rim added on top of the body phase as it added it (${worstR.toExponential(1)})`);
  // The depth light: e5c4fc1 took `mix(sig · powderDepth, tauN, rimsByDepth)` at 1, the tree the light march's depth itself.
  ok(/const dl = depthLightOf\(LIGHT_NODE, look, L7\.z, tauN, cL\);/.test(march) && /const depthIn = mix\(sig\.mul\(L4\.x\), tauN, L7\.w\);/.test(oldMarch), "the dark rims and the inner glow read the light march's depth toward the light, the side e5c4fc1 shipped");

  // The types' table: every lane still packed is e5c4fc1's to the bit; the lanes freed (the older models' vertical profile and taper,
  // and the anvil, billows and erosion only the profile's density read) are nought.
  const V = LY.CLOUD_TYPE_VEC4 * 4;
  let lanes = true;
  let freed = true;
  for (let i = 0; i < CLOUD_TYPES.length; i++) {
    for (const k of [4, 7, 8, 9, 11]) if (!Object.is(typesF[i * V + k], oTypes[i * V + k])) lanes = false;
    for (const k of [0, 1, 2, 3, 5, 6, 10]) if (typesF[i * V + k] !== 0) freed = false;
  }
  ok(LY.CLOUD_TYPE_VEC4 === O_LY.CLOUD_TYPE_VEC4 && lanes && freed, "the types' table: cells, stretch, density, wet and thickness in e5c4fc1's lanes to the bit, the freed lanes (p0, p1.yz, p2.z) nought");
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
  // Multiple scattering's light and phase start at his values with the droplets since e5c4fc1's 0.55 and 0.6 (starts moved, not the
  // writers): held at e5c4fc1's while the writers are compared (`leanStartsHeld`), and put back after.
  const octBack = leanStartsHeld(SH.CLOUD_LOOK, O_SH.CLOUD_LOOK);
  for (const M of [MA, O_MA]) {
    M.writeDials(M.CLOUD_U);
    M.writeProfileDials(M.CLOUD_U);
    M.writeEvolve(M.CLOUD_U, 1_795_988_000.5, 0.3);
    M.writeOffsets(M.CLOUD_U, stack, count, drift, streaks, cam);
    M.writeReachInto(M.CLOUD_U, stack, count);
  }
  const u = MA.CLOUD_U;
  const o = O_MA.CLOUD_U;
  // (t0.x, which no program read, carries the tile's shift now (`tileShift`), t11.z the steady samples' reach (`steadyNear`), both
  // held by `cloud2016.test.ts`, and the steps' lanes st.xy are the way's alone, `writeWayInto`, which this frame does not run;
  // `cloudWay.test.ts` and `cloudDyn.test.ts` hold them.)
  // (l2.xyz and l13.x carry the droplets' fit since 15 December, in place of e5c4fc1's two lobes' dials and a free lane:
  // `cloudMarch.test.ts` holds them to the fit.)
  const kept: [string, string][] = [
    ['t1', 'yz'], ['t2', 'yz'], ['l2', 'w'], ['l3', 'xyzw'], ['l4', 'yzw'], ['l5', 'y'],
    // (The lanes of the march's dropped rules are no longer read: the hashed jitter's t4, the surface walk's t6 and l14, `surfaceFrom`'s
    // t7.w, `blueNoise` and `jitterStart`'s t8.zw, the straddle's t10, `growSearch`'s t11.z (the steady samples' reach now, above), the
    // approach's t15 (gone whole since), t16.y
    // and pl4.z, the walked jitter's distance pl5.x; the step rules' lanes, t7, t8, t12 and t16 whole, t0.w, t1.x, t2.x, t13.xy and
    // t14.yzw no longer written; t0.yz, t1.w and t2.w carry his march's numbers, his exit and his fade's k, held by `cloud2016.test.ts`;
    // `growOverTops`' t11.y is written no longer with the density's count of the cover that read it, `cloudBands.test.ts`. The profile's
    // density's lanes are out with it, the curl's turn l1, the anvil's window l6, the anvil's reach l9.y, the composite's clock t5, the
    // mips t13, its own dials pl0.yzw, pl1, pl2.x, pl4.y and pl5, its composite's tile and means pn and pm, the shape's and the
    // composite's frames off and poff, and its types' curves ptypes.)
    // (The inner glow, l7.z, is one dial now, held below to the product e5c4fc1's shader made of its two, and its share's lane pl4.w is free.)
    ['l7', 'y'], ['l8', 'xyzw'], ['l9', 'xz'], ['l11', 'xyzw'], ['l12', 'w'], ['l13', 'yw'],
    ['pl0', 'x'], ['pl2', 'yzw'], ['pl3', 'xyzw'], ['pl4', 'x'], ['st', 'z'],
  ];
  const off: string[] = [];
  if (!Object.is((u as Any).l7.z, (o as Any).l7.z * (o as Any).pl4.w)) off.push('l7.z');
  for (const [v, ks] of kept) for (const k of ks) if (!Object.is((u as Any)[v][k], (o as Any)[v][k])) off.push(`${v}.${k}`);
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    for (const k of ['x', 'z', 'w']) if (!Object.is(u.off2[i][k], o.off2[i][k])) off.push(`off2[${i}].${k}`);
    for (const k of ['x', 'y', 'z', 'w']) {
      if (!Object.is(u.streak[i][k], o.streak[i][k])) off.push(`streak[${i}].${k}`);
      // (The cirrus layer is drawn as a flat sheet of ice, so the march lets it go: its reach nought, no height of its own.)
      const let1 = i === 1 ? { x: 0, y: o.rch[i].y, z: 1e9, w: -1e9 }[k] : o.rch[i][k];
      if (!Object.is(u.rch[i][k], let1)) off.push(`rch[${i}].${k}`);
    }
  }
  octBack();
  MA.writeDials(MA.CLOUD_U);
  ok(off.length === 0, `every lane of the march's uniforms a graph still reads is e5c4fc1's to the bit after the same frame, the cirrus layer's reach alone let go (${off.length ? off.join(', ') : 'all of them'})`);
  ok(!('l0' in u) && !('l10' in u) && !('t3' in u) && !('t9' in u) && !('t4' in u) && !('t6' in u) && !('l14' in u) && !('t10' in u) && !('t7' in u) && !('t8' in u) && !('t12' in u) && !('t16' in u), "the vectors only the older model, the removed switches, the march's dropped patches and its replaced steps read are gone (l0, l10, t3, t9, t4, t6, l14, t10, t7, t8, t12, t16)");
  ok(['l1', 'l6', 't5', 't13', 'pl1', 'pl5', 'pn', 'pm', 'off', 'poff', 'ptypes'].every((k) => !(k in u)), "and those only the profile's density read (l1, l6, t5, t13, pl1, pl5, pn, pm, off, poff, ptypes)");
  // The resolve's dials: the far fill-in's vector went; his history writes his weights' dials in rd0 and rd2 (held by
  // `cloud2016.test.ts`) and drops rd3 to rd5 with the clamp, the fetch's blend and the held keeps; the reactive mark and the depth
  // match, rd1.zw, are e5c4fc1's.
  RS.writeReuseDials(RS.CLOUD_RU);
  O_RS.writeReuseDials(O_RS.CLOUD_RU);
  const ro: string[] = [];
  for (const k of ['z', 'w']) if (!Object.is((RS.CLOUD_RU as Any).rd1[k], (O_RS.CLOUD_RU as Any).rd1[k])) ro.push(`rd1.${k}`);
  ok(ro.length === 0 && !('ff' in RS.CLOUD_RU) && !('farPixelOf' in RS) && !('rd3' in RS.CLOUD_RU) && !('rd4' in RS.CLOUD_RU) && !('rd5' in RS.CLOUD_RU), `the resolve's dials still read are e5c4fc1's (${ro.length ? ro.join(', ') : 'rd1.zw'}); the far fill-in's vector and rule, and the replaced vectors, are gone`);
  // The map's tune: every lane e5c4fc1's with the profile drawn but t15 to t17 (the third slice's ten dials of the profile's and its
  // gate, all nought and free now).
  const tN = new Float32Array(MP.MAP_TUNE_FLOATS);
  const tO = new Float32Array(O_MP.MAP_TUNE_FLOATS);
  MP.packMapTune(MP.CLOUD_MAP_TUNE, new MP.CloudMapFrame(), tN);
  O_MP.packMapTune(O_MP.CLOUD_MAP_TUNE, new O_MP.CloudMapFrame(), tO);
  const mo: number[] = [];
  for (let i = 0; i < 60; i++) if (!Object.is(tN[i], tO[i])) mo.push(i);
  let freedT = true;
  for (let i = 60; i < 70; i++) if (tN[i] !== 0) freedT = false;
  ok(MP.MAP_TUNE_FLOATS === O_MP.MAP_TUNE_FLOATS && mo.length === 0 && tO[70] === 1 && tN[70] === 0 && freedT, `the map's tune is e5c4fc1's (with the profile drawn) in every lane read (${mo.length ? mo.join(', ') : 'all 60'}), ours' ten nought, its gate's lane (now the cut's groupsGather, nought to start) as before`);
  // The stack: every lane e5c4fc1's, s6.w included, which held a layer's `overGround` (0 in every world), then the layer's high flag,
  // and is nought again as packed (the storms' mark written over it) but for the layer the sheet of ice draws, whose mark is one.
  const sO = new Float32Array(O_LY.CLOUD_STACK_FLOATS);
  const fO2 = O_LY.newStackFrame();
  fO2.level = 1.5;
  fO2.groundY = 20;
  const cO = O_LY.packStack(layers.map((l: Any) => ({ ...l, overGround: 0 })), fO2, sO);
  let sameStack = cO === count;
  const markAt = LY.CLOUD_LAYER_VEC4 * 4 + LY.STACK_MARK;
  for (let i = 0; i < CLOUD_STACK_FLOATS; i++) if (!Object.is(stack[i], i === markAt ? LY.SHEET_MARK : sO[i])) sameStack = false;
  ok(sameStack && sO[markAt] === 0, "the packed stack is e5c4fc1's to the bit, s6.w nought as there but for the cirrus layer's mark");
  // The base channel's scale: e5c4fc1's with no layer over the ground, which no world ever set.
  const G = { on: 1, hRef: 120, hMin: -300, hMax: 900 };
  ok(MP.baseScaleOf(MP.CLOUD_MAP_TUNE, G) === O_MP.baseScaleOf(O_MP.CLOUD_MAP_TUNE, G, 0), "the base channel's scale is e5c4fc1's with no layer riding the ground");
  O_PR.PROFILE_LOOK.model = 0;
  O_PR.PROFILE_LOOK.body = 0;
}

// ---------------------------------------------------------------------------------------------- 4. the packing
{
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
  ok(!/\bmarg\b|profileMarginOf/.test(march.replace(/\/\/[^\n]*\n/g, '\n')) && !('profileMarginOf' in PR) && !('nearBand' in PROFILE_LOOK), 'the march works no margin, and none is left in the dials');
}

// ---------------------------------------------------------------------------------------------- 6. the light terms
{
  // (Wave 7: the source's line takes the far part's direct beam, `LsF`, today's `Ls` itself in today's program.)
  const lit = march.slice(march.indexOf("const dY = fract(d.y).toVar('swgCloudHwP');"), march.indexOf('const S = LsF.mul(dl)'));
  ok(/const glowP = float\(depthGlowOf\(SHAPE_NODE, plookL, dimP, dY, tau, cL\)\)\.toVar\('swgCloudGlowP'\);/.test(lit) && /octavesWith\(LIGHT_NODE, falls, ph\)\.add\(glowP\.mul\(ph\[1\]\)\)/.test(lit), "the glow of multiple scattering by the depth (the light march's optical depth and the ray's cosine to the light) is added to each body's octaves at its first multiple-scattering octave's phase");
  ok(/const amb = amb0\.mul\(ambientDepthOf\(SHAPE_NODE, plookL, dimP\)\);/.test(lit), "the ambient falls with the depth into the cloud, on top of the light's own terms");
  ok(SH.CLOUD_LOOK.innerGlow === 0.2 && !('todayGlow' in PROFILE_LOOK) && !('glow' in SH.CLOUD_LOOK), "the look's inner glow is one dial, 0.2 to start (its older strength 0.4 times its share, a half)");
  ok(!/\.sample\(/.test(lit), 'the light terms are arithmetic on numbers the sample has: no read');
}

// ---------------------------------------------------------------------------------------------- 7. the noise
{
  ok(Object.keys(CLOUD_NOISE_SIZES).join() === 'curl' && !('composite' in CLOUD_NOISE_SPEC) && !('detail' in CLOUD_NOISE_SPEC), 'the noise is the curl picture alone: the composite and the detail volume, the density models\' erosion, are gone');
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
  ok(calls.length === 1 && copies.length === 0 && noise.baked, `baked behind the screen in one dispatch, nothing copied (${calls.length} dispatch, ${copies.length} copies)`);
}

// ---------------------------------------------------------------------------------------------- 8. the console, the menu, the dials
{
  // The extinction's and the light by depth's dials into the card's vectors, every one in its slot.
  const was = PROFILE_LOOK.glow;
  PROFILE_LOOK.glow = 1.25;
  writeProfileDials(CLOUD_U);
  const u = CLOUD_U;
  ok(u.pl0.x === PROFILE_LOOK.sigma && u.pl2.y === PROFILE_LOOK.ambientDepth && u.pl3.x === 1.25 && u.pl4.x === PROFILE_LOOK.relaxToward, "the extinction's and the light by depth's dials reach the card's vectors, each in its slot (ours' own out with it)");
  PROFILE_LOOK.glow = was;
  // The console.
  CLOUD_IN.tau = 1_795_988_000.5;
  CLOUD_IN.camX = 10.5;
  CLOUD_IN.camZ = -20.5;
  CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
  CLOUD_RUN.setLayers([cleanLayer({ name: 'alone', types: ['cumulus'], cover: [0.35, 0.35, 0.35, 0.35, 0.35] } as never, null)]);
  const a = cloudsDebug({ tune: { profile: { glow: 1.25, sharpen: 0.4 }, profileTypes: { cumulus: { topFrom: 0.42 } } } }) as Any;
  ok(PROFILE_LOOK.glow === 1.25 && a.march.profile.glow === 1.25 && !('model' in a.march.profile) && !('sharpen' in a.march.profile) && !('profileTypes' in a.march) && (a.said ?? []).some((w: string) => /sharpen is not/.test(w)) && (a.said ?? []).some((w: string) => /profileTypes/.test(w)), "`clouds({ tune: { profile } })` moves a light dial and the report says so; the profile's density's own dials and its types' curves, `profileTypes`, are refused in words");
  PROFILE_LOOK.glow = was;
  // The menu: every light dial a slider with its note; each type's curve on its own page; no switch.
  const groups = cloudDialSet().groups;
  const pg = groups.find((g: Any) => g.title === 'The light by depth');
  const curves = groups.flatMap((g: Any) => g.dials).filter((d: Any) => /^tune\.sheets\.\w+\.base\.(from|to)$/.test(d.key));
  ok(!!pg && !groups.some((g: Any) => g.title === 'The density (alto, cirro)') && !pg.dials.some((d: Any) => d.kind === 'choice' || d.key === 'tune.profile.model' || d.key === 'tune.profile.body'), "the menu's Clouds section has the light by depth's group, no density group of ours, no model switch and no body dial");
  const keys = Object.keys(PROFILE_LOOK) as string[];
  ok(!!pg && keys.every((k) => pg.dials.some((d: Any) => d.key === `tune.profile.${k}` && d.note.length > 30)), `a slider for every one of its ${keys.length} dials, each with its note`);
  // Every type's curve is the cut's pair; an alto type takes stratocumulus's, whose page holds it, and so does a high ice type, which the cut
  // meets only mixed into a lower layer (cirrus's own pair went with the high clouds' move to a flat sheet, which has no height to curve over).
  const own = CLOUD_TYPES.filter((t: string) => curves.some((d: Any) => d.key === `tune.sheets.${t}.base.from`));
  ok(!groups.some((g: Any) => g.dials.some((d: Any) => d.key.startsWith('tune.profileTypes.') || /^tune\.recipe\.\w+(From|To)$/.test(d.key.replace('denseFrom', '')))) && curves.length === 2 * own.length && own.length === 6 && !own.some((t: string) => /^cirr/.test(t)), `and each low type's curve is on its own page and nowhere else, two sliders each (${curves.length})`);
  ok(keys.every((k) => (PROFILE_LOOK as Any)[k] >= (PROFILE_LOOK_RANGE as Any)[k][0] && (PROFILE_LOOK as Any)[k] <= (PROFILE_LOOK_RANGE as Any)[k][1]), 'every dial starts in its range');
  const readme = src('README.md');
  ok(keys.every((k) => readme.includes(`\`${k}\``)), 'every light dial has its README row');
  ok(/## The shape proof in the game/.test(readme), 'and the README holds the how-to');
}

// ---------------------------------------------------------------------------------------------- 9. the third slice is the cut's, written always
{
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(!/t17v\.z\.greaterThan|tune\.element\(int\(17\)\)\.z/.test(gpu) && /const st3 = storageTexture\(target, ivec2\(i, j\), v3\)\.depth\(l\.add\(CUT_PAGE0\)\);/.test(gpu) && !/PROFILE_SCALE_ENC|mapGradeOf|mapScaleOf/.test(gpu.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')) && /cutPlaceOf\(/.test(gpu), "the card works the third slice, the cut's four, and stores it at every texel (ours' two out with ours)");
  ok(!/near2|far2/.test(gpu.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'and keeps no second slice of its own (no graph read it; the rain at the camera reads the twin)');
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(!/modelSeen|PROFILE_LOOK\.model/.test(run) && /for \(const slice of \[0, 2\] as const\) \{/.test(run), "the run writes no map anew for a model, and its check holds the first and third slices to their twin always");
}

console.log(`\nshapeProof: ${checks} checks passed`);
process.exit(0);
