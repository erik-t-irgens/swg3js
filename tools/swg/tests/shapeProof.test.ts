// The shape proof (`A:\swg3js\port\SHAPE-PROOF-W.md`): the profile density model wired into the march beside today's, behind a
// switch. Every check runs the game's own code (the profile's functions over numbers, the march's frame writers, the console,
// the menu, the noise's bake over a stand-in renderer), and the card's text where only the card's build hands it over:
//   1. the march's two programs: today's and the profile's, both built and compiled against both of the march's targets, the
//      drawn one picked by `PROFILE_LOOK.model`, a switch resetting the history; today's lines kept as they were;
//   2. the profile's density in the march: the third slice read where the cover was read, `profileAt` over the card's
//      operations, the composite read at the pixel's footprint, the light forms at the noise's means, the probe never under
//      the full form, the cover kept for the growth and the column test;
//   3. the margin the static wave's approach reads, the cover lift, and the light's depth packed beside the height share;
//   4. the composite's frame: a sample's noise coordinate a function of its world place whatever the camera;
//   5. the light terms in the profile's lit sample (the ambient by depth, the glow weighted by the profile, today's glow at its
//      share);
//   6. the composite noise: baked beside the shape volume a slab at a time, mipped, its means read back for the light forms;
//   7. the switch on the console and the menu, every dial in its range with a note and a README row.
//
// Run: node tools/swg/tests/shapeProof.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, cleanLayer, newCloudLayer, newStackFrame, packStack, packTypes, type CloudTypeId } from '../../../src/sky/clouds/cloudLayers.ts';
import {
  PROFILE_CURVE_RANGE,
  PROFILE_DIM_STEPS,
  PROFILE_LOOK,
  PROFILE_LOOK_RANGE,
  PROFILE_TYPE_FLOATS,
  PROFILE_TYPE_TUNE,
  blendProfileType,
  liftGradeOf,
  newProfileAt,
  newProfileType,
  packDimHwOf,
  packProfileTypes,
  profileAt,
  profileLookNumbers,
  profileMarginOf,
  type ProfileIn,
} from '../../../src/sky/clouds/cloudProfile.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_U, DETAIL_TURN, streakInto, writeEvolve, writeOffsets, writeProfileDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, CLOUD_NOISE_SPEC, cloudNoise } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_IN, CLOUD_RUN, cloudDialSet, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';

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

// ---------------------------------------------------------------------------------------------- 1. two programs, one switch
{
  ok(/this\.marchG = marchGraph\(CLOUD_U, \{ depth, reversed, noise: this\.noise, face: CLOUD_FACE\.face, history: this\.histIn\.dist \}\);/.test(march) && /this\.marchP = marchGraph\(CLOUD_U, \{ depth, reversed, noise: this\.noise, face: CLOUD_FACE\.face, history: this\.histIn\.dist \}, 1\);/.test(march), "the pass builds the march twice, today's program and the profile's (`model` 1), never a branch on the card");
  ok(/\[this\.quarter, this\.marchG\],\s*\[this\.whole, this\.marchG\],\s*\[this\.quarter, this\.marchP\],\s*\[this\.whole, this\.marchP\],/.test(march), 'both are compiled off the frame against both of the march\'s targets (the fill-in\'s quarter and the whole trace)');
  ok(/out\.push\(\{ material: this\.marchP\.material, object: this\.marchP\.mesh, where: 'target', into: this\.quarter \}\);/.test(march) && /out\.push\(\{ material: this\.marchP\.material, object: this\.marchP\.mesh, where: 'target', into: this\.whole \}\);/.test(march), "and both are handed to the warm-up behind the loading screen (no frame waits on a program)");
  ok(/const model = PROFILE_LOOK\.model >= 0\.5 \? 1 : 0;\s*const moved = F\.version !== this\.layersVersion \|\| model !== this\.modelLast;/.test(march), 'a switch of the model resets the history, as a change of layers does (the other model drawn at once)');
  ok(/r\.render\(\(this\.modelLast === 1 && this\.marchP \? this\.marchP : this\.marchG\)\.mesh, FX_CAMERA\);/.test(march), 'the frame draws the program of the model the switch names');
  ok(/const m = chainMaterial\('fx\.gpu\.clouds\.march'\);\s*\(m as Any\)\.swgCloudModel = model;/.test(march), "each program its own material under the march's one name (the frame's timers sum the march whichever is drawn)");
  // Today's density is today's: the profile's branch answers before today's shape is read, and today's lines stand as they were.
  const body = march.slice(march.indexOf('function densityFn('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  const pAt = body.indexOf('if (P && mq) {');
  const ret = body.indexOf('            return;\n          }', pAt);
  const today = body.indexOf('const o = vec4(R.off.element(li)).toVar(`swgCloud${tag}O`);');
  ok(pAt > 0 && ret > pAt && today > ret && body.includes('const d = shapeOf(') && body.indexOf('const d = shapeOf(') > ret, "the profile's density is a branch the graph's builder takes for its program alone, ending before today's shape is read (today's lines unchanged after it)");
  ok(/const P = model === 1 \? R\.prof : undefined;/.test(body) && /if \(profile\) R\.prof = \{ composite: texture3D\(s\.noise\.composite\),/.test(march), "and the profile's reads exist in its program alone (today's never declares the composite or the profile's dials)");
}

// ---------------------------------------------------------------------------------------------- 2. the profile's density in the march
{
  const body = march.slice(march.indexOf('if (P && mq) {'), march.indexOf('            return;\n          }', march.indexOf('if (P && mq) {')));
  ok(/const mq = P \? vec3\(mp\)\.toVar\(`swgCloud\$\{tag\}Mq`\) : null;/.test(march) && /if \(mq\) mq\.assign\(at2\);/.test(march) && /const g3 = vec4\(face\.sampleProfile\(li, mq\)\)/.test(body), "the third slice is read where the cover was read (the anvil's upwind place where that read wins: an anvil keeps its grade)");
  ok(/const pa = profileAt\(SHAPE_NODE, pin, pt, plook, \{\} as ProfileAt<Any>\);/.test(body) && /const pin: ProfileIn<Any> = \{ h, top: m\.w, grade, cloudScale: g3\.y, layerDensity: s0\.z, wispy: nz\.x, wispyFine: nz\.y, billowy: nz\.z, billowyFine: nz\.w, base: pBase \};/.test(body), "the density is `profileAt` itself over the card's operations: the height share, the cell's top, the graded cover lifted, the cloud's own scale, the layer's density and the composite's four channels");
  ok(/const pt: ProfileType<Any> = \{ baseFloor: c0\.x, baseRamp: c0\.y, topFrom: c0\.z, topMid: c0\.w, topCut: c1\.x, wispyAt: c1\.y, billow: q1\.y, erosion: q1\.z, anvil: q0\.w, density: q2\.x, reach \};/.test(body) && /P\.ptypes\.element\(ta\.mul\(PROFILE_TYPE_VEC4\)\.add\(k\)\)\)\.mul\(w\.x\)/.test(body), "the type's curves blended by the map's weights from their own uniform, its other slots the types' table the march already blends");
  ok(/const lodC = lfp\.sub\(log2\(tile\.mul\(1 \/ CLOUD_NOISE_SIZES\.composite\)\)\)/.test(body) && /nz = vec4\(P\.composite\.sample\(cuv\)\.level\(clamp\(lodC, 0, CLOUD_NOISE_LEVELS\.composite - 1\)\)\)/.test(body), "the composite is read at the level whose texel is the trace pixel's footprint (the static wave's `lfp`, never the step's length)");
  ok(/let nz: Any = P\.pm;\s*if \(detail\) \{/.test(body) && /const plook = profileLookNodes\(P, form === 'probe' \? float\(0\) : undefined\);/.test(body), "the light march's forms take the noise at its means (no read), and the probe erodes nothing");
  ok(/cov\.assign\(max\(cov, m\.x\.mul\(inCol\)\)\);/.test(march) && march.indexOf('cov.assign(max(cov, m.x.mul(inCol)));') < march.indexOf('if (P && mq) {'), "the cover (never the grade) still decides the growth and the column test, for both programs (the grade never passes the cover)");
  // The probe never under the full form, over numbers (the same function the card runs): at random inputs and noise.
  const curves = new Float32Array(PROFILE_TYPE_FLOATS);
  packProfileTypes(curves);
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  const look = profileLookNumbers();
  const probeLook = { ...look, erosion: 0 };
  let s = 0x1234567;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  let under = 0;
  let n = 0;
  for (let i = 0; i < 20000; i++) {
    const a = Math.floor(rnd() * CLOUD_TYPES.length);
    const b = Math.floor(rnd() * CLOUD_TYPES.length);
    const w0 = rnd();
    const t = blendProfileType(curves, typesF, a, b, b, w0, 1 - w0, 0, newProfileType());
    const pin: ProfileIn<number> = { h: rnd() * 1.1 - 0.05, top: rnd(), grade: rnd(), cloudScale: 0.2 + 3 * rnd(), layerDensity: 0.5 + rnd(), wispy: rnd(), wispyFine: rnd(), billowy: rnd(), billowyFine: rnd() };
    const full = profileAt(SHAPE_NUM, pin, t, look, newProfileAt()).sigma;
    const probe = profileAt(SHAPE_NUM, pin, t, probeLook, newProfileAt()).sigma;
    n++;
    if (probe < full) under++;
  }
  ok(under === 0, `the probe (erosion nought) is never under the full form at ${n} random places, types, grades and noises (the edge search cannot miss a cloud the full form draws)`);
}

// ---------------------------------------------------------------------------------------------- 3. the margin, the lift, the packing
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
  ok(PROFILE_TYPE_TUNE.cumulus.coverLift === -0.35 && PROFILE_TYPE_TUNE.cirrus.coverLift === -0.6 && CLOUD_TYPES.every((t) => t === 'cumulus' || t === 'cirrus' || PROFILE_TYPE_TUNE[t].coverLift === 0) && ['V1', 'V2', 'V5', 'IMG_1154', 'IMG_1145', 'IMG_1187', 'IMG_1192'].every((v) => whyT.includes(v)) && /\d+\.\d%/.test(whyT) && /no one lift brings both within a tenth/.test(whyT), "each type's own cover lift: cumulus's and cirrus's measured at the fair comparison's views (the cirrus stands' miss said), every other type's nought");
  ok(profileMarginOf(SHAPE_NUM, 0.7, 0.1, 0, 0.15) === -8 && profileMarginOf(SHAPE_NUM, 0, 0, 0, 0.15) === -8, "outside the cloud's column or the map's grade the margin is far (−8), however low the noise");
  ok(Math.abs(profileMarginOf(SHAPE_NUM, 0.3, 0.3, 1, 0.15)) < 1e-12 && Math.abs(profileMarginOf(SHAPE_NUM, 0.15, 0.3, 1, 0.15) + 1) < 1e-12 && profileMarginOf(SHAPE_NUM, 0.4, 0.3, 1, 0.15) > 0, "inside it, nought at the eroded edge, one band out at minus one, over nought in cloud");
  // The margin's sign is the eroded density's: an empty point is never over nought, a point in cloud never under it.
  const look = profileLookNumbers();
  const curves = new Float32Array(PROFILE_TYPE_FLOATS);
  packProfileTypes(curves);
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  let bad = 0;
  for (let i = 0; i < 400; i++) {
    const ty = CLOUD_TYPES.indexOf(CLOUD_TYPES[i % CLOUD_TYPES.length] as CloudTypeId);
    const t = blendProfileType(curves, typesF, ty, ty, ty, 1, 0, 0, newProfileType());
    const pa = profileAt(SHAPE_NUM, { h: (i % 37) / 40, top: 0.6, grade: (i % 23) / 22, cloudScale: 1, layerDensity: 1, wispy: (i % 7) / 6, wispyFine: (i % 5) / 4, billowy: (i % 11) / 10, billowyFine: (i % 13) / 12 }, t, look, newProfileAt());
    const m = profileMarginOf(SHAPE_NUM, pa.dim, pa.bite, 1, PROFILE_LOOK.nearBand);
    if ((pa.eroded > 0 && m <= 0) || (pa.eroded === 0 && m > 1e-12)) bad++;
  }
  ok(bad === 0, "the margin's sign is the eroded density's (an empty point is never inside, a point in cloud never outside)");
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
  ok(/const dY = profile \? fract\(d\.y\)\.toVar\('swgCloudHwP'\) : d\.y;/.test(march) && /const dimP = profile \? floor\(d\.y\)\.mul\(1 \/ PROFILE_DIM_STEPS\)\.toVar\('swgCloudDimP'\) : null;/.test(march) && /packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\)/.test(march), 'and the march packs it so and reads it so (today\'s program reads its height share as it always has)');
  ok(/marg\.assign\(max\(marg, profileMarginOf\(SHAPE_NODE, pa\.dim, pa\.bite, inside, P\.pl4\.z\)\)\);/.test(march) && /const grade = float\(liftGradeOf\(SHAPE_NODE, g3\.x, P\.pl4\.y\.add\(c1\.z\)\)\)/.test(march), "the march's profile hands the approach this margin (its `nearBand`) and reads the lifted grade (`coverLift`, the look's and the type's own from its curves' c1.z)");
}

// ---------------------------------------------------------------------------------------------- 4. the composite's frame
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
  ok(/const cuv = vec3\(da\.mul\(T3\[0\]\)\.add\(du\.mul\(T3\[1\]\)\)\.add\(dc\.mul\(T3\[2\]\)\)\.add\(pOf\.x\), da\.mul\(T3\[3\]\)\.add\(du\.mul\(T3\[4\]\)\)\.add\(dc\.mul\(T3\[5\]\)\)\.add\(pOf\.y\), da\.mul\(T3\[6\]\)\.add\(du\.mul\(T3\[7\]\)\)\.add\(dc\.mul\(T3\[8\]\)\)\.add\(pOf\.z\)\)\.add\(P\.pn\.xyz\)/.test(march), "the card takes that coordinate as the check works it (the detail's turned frame at the composite's tile), its clock beside it");
  writeEvolve(u, 1_795_988_000.5, 0.5);
  ok([u.pn.x, u.pn.y, u.pn.z].every((v) => v >= 0 && v < 1), "the composite's clock is worked in doubles as a share of its tile, wrapped");
}

// ---------------------------------------------------------------------------------------------- 5. the light terms
{
  const lit = march.slice(march.indexOf("const dY = profile ? fract(d.y).toVar('swgCloudHwP') : d.y;"), march.indexOf("const S = Ls.mul(dl)"));
  ok(/const glowP = plookL && dimP \? float\(depthGlowOf\(SHAPE_NODE, plookL, dimP, dY, tau, cL\)\)\.toVar\('swgCloudGlowP'\) : null;/.test(lit) && /octavesWith\(LIGHT_NODE, falls, ph\)\.add\(glowP\.mul\(ph\[1\]\)\)/.test(lit), "the profile's glow of multiple scattering (by its depth, the light march's optical depth and the ray's cosine to the light) is added to each body's octaves at its first multiple-scattering octave's phase");
  ok(/const amb = plookL && dimP \? amb0\.mul\(ambientDepthOf\(SHAPE_NODE, plookL, dimP\)\) : amb0;/.test(lit), 'the ambient falls with the depth into the profile, on top of today\'s terms');
  ok(/depthLightOf\(LIGHT_NODE, look, PL4 \? L7\.z\.mul\(PL4\.w\) : L7\.z, depthIn, cL\)/.test(lit) && PROFILE_LOOK.todayGlow === 0.5, "today's inner glow is taken at `todayGlow` (a half to start) in the profile's program, whole in today's");
  ok(!/\.sample\(/.test(lit), 'the light terms are arithmetic on numbers the sample has: no read');
}

// ---------------------------------------------------------------------------------------------- 6. the composite noise
{
  ok(CLOUD_NOISE_SIZES.composite === 128 && CLOUD_NOISE_LEVELS.composite === 8, 'the composite is 128 cubed with eight levels');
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
  ok(calls.length === 2 * CLOUD_NOISE_SPEC.slabs + 2 + (CLOUD_NOISE_LEVELS.shape - 1) + (CLOUD_NOISE_LEVELS.detail - 1) + (CLOUD_NOISE_LEVELS.composite - 1), `baked behind the screen a slab at a time beside the shape volume's slab (${calls.length} dispatches: two a slab, the detail and the curl, every level)`);
  ok(noise.meansRead && Math.abs(noise.means[0] - 41 / 255) < 1e-12 && Math.abs(noise.means[3] - 124 / 255) < 1e-12, "its channels' means read back once from its last level (one texel, the mean of all)");
  writeProfileDials(CLOUD_U);
  ok(Math.abs(CLOUD_U.pm.x - 41 / 255) < 1e-12 && Math.abs(CLOUD_U.pm.z - 125 / 255) < 1e-12, "and handed to the light march's forms");
  ok(noise.composite.mipmapsAutoUpdate === false && noise.composite.generateMipmaps === true && noise.composite.minFilter === THREE.LinearMipmapLinearFilter, 'read trilinearly through its own levels, which three never makes over');
}

// ---------------------------------------------------------------------------------------------- 7. the console, the menu, the dials
{
  // The profile's dials into the card's vectors, every one in its slot; each type's curves in theirs.
  PROFILE_LOOK.sharpen = 0.45;
  writeProfileDials(CLOUD_U);
  const u = CLOUD_U;
  ok(u.pl0.x === PROFILE_LOOK.sigma && u.pl1.y === 0.45 && u.pl2.y === PROFILE_LOOK.ambientDepth && u.pl3.x === PROFILE_LOOK.glow && u.pl4.x === PROFILE_LOOK.relaxToward && u.pl4.y === PROFILE_LOOK.coverLift && u.pl4.z === PROFILE_LOOK.nearBand && u.pl4.w === PROFILE_LOOK.todayGlow && u.pn.w === PROFILE_LOOK.noiseTile, "the profile's dials reach the card's vectors, each in its slot");
  PROFILE_LOOK.sharpen = 0.5;
  const ci = CLOUD_TYPES.indexOf('cirrus');
  ok(Math.abs(u.ptypes[ci * 2].x - PROFILE_TYPE_TUNE.cirrus.baseFloor) < 1e-6 && Math.abs(u.ptypes[ci * 2 + 1].y - PROFILE_TYPE_TUNE.cirrus.wispyAt) < 1e-6 && Math.abs(u.ptypes[ci * 2 + 1].z - PROFILE_TYPE_TUNE.cirrus.coverLift) < 1e-6, "each type's curves too, two vectors a type in the types' order, its own cover lift in the second's z");
  // The console.
  CLOUD_IN.tau = 1_795_988_000.5;
  CLOUD_IN.camX = 10.5;
  CLOUD_IN.camZ = -20.5;
  CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  CLOUD_RUN.setLayers([cleanLayer({ name: 'alone', types: ['cumulus'], cover: [0.35, 0.35, 0.35, 0.35, 0.35] } as never, null)]);
  const a = cloudsDebug({ tune: { profile: { model: 'profile', sharpen: 0.4 } } }) as Any;
  ok(PROFILE_LOOK.model === 1 && PROFILE_LOOK.sharpen === 0.4 && a.march.profile.model === 'profile' && a.march.profile.sharpen === 0.4, "`clouds({ tune: { profile: { model: 'profile' } } })` switches to the profile model, and the report says so beside today's look");
  const b = cloudsDebug({ tune: { profile: { model: 'today', sharpen: 0.5 }, profileTypes: { cumulus: { topFrom: 0.42 }, nope: { topFrom: 1 } } } }) as Any;
  ok(PROFILE_LOOK.model === 0 && PROFILE_TYPE_TUNE.cumulus.topFrom === 0.42 && b.march.profileTypes.cumulus.topFrom === 0.42 && (b.said ?? []).some((w: string) => /nope is not a type/.test(w)), "back with 'today'; a type's curve through `profileTypes`, a type that is not one refused in words");
  PROFILE_TYPE_TUNE.cumulus.topFrom = 0.3;
  // The menu: the switch as a choice, every look dial a slider with its note, each type's curves.
  const groups = cloudDialSet().groups;
  const pg = groups.find((g) => g.title === 'The profile model');
  const cg = groups.find((g) => g.title === "The profile's type curves");
  const sw = pg?.dials.find((d) => d.key === 'tune.profile.model');
  ok(!!pg && !!sw && sw.kind === 'choice' && sw.choices.join() === 'today,profile' && sw.get() === 'today', "the menu's Clouds section has the switch (Today / Profile) bound to the model");
  if (sw && sw.kind === 'choice') {
    sw.set('profile');
    ok(PROFILE_LOOK.model === 1 && sw.get() === 'profile', 'and moving it switches the model');
    sw.set('today');
  }
  const keys = (Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]).filter((k) => k !== 'model');
  ok(!!pg && keys.every((k) => pg.dials.some((d) => d.key === `tune.profile.${k}` && d.note.length > 30)), `a slider for every one of the profile's ${keys.length} look dials, each with its note`);
  ok(!!cg && cg.dials.length === CLOUD_TYPES.length * Object.keys(PROFILE_CURVE_RANGE).length, `and each of the eleven types' ${Object.keys(PROFILE_CURVE_RANGE).length} curves (${cg?.dials.length} sliders)`);
  ok(/One type alone: clouds\(\{ layers: \[\{ name: 'alone', types: \['cumulus'\]/.test(pg?.note ?? ''), "the group's note carries the how-to's line (the switch, a type alone, density by type, layer and cloud)");
  ok((Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]).every((k) => PROFILE_LOOK[k] >= PROFILE_LOOK_RANGE[k][0] && PROFILE_LOOK[k] <= PROFILE_LOOK_RANGE[k][1]) && PROFILE_LOOK.model === 0, "every dial starts in its range, today's model on");
  const readme = src('README.md');
  ok(keys.every((k) => readme.includes(`\`${k}\``)) && ['gradeReach', 'gradePower', 'smallScale', 'sizePower', 'tallRef', 'tallLeast', 'tallMost', 'cloudSpread', 'sheetSpread', 'rainDensity'].every((k) => readme.includes(`\`${k}\``)), "every profile dial and the third slice's ten map dials have their README rows");
  ok(/## The shape proof in the game/.test(readme), 'and the README holds the how-to');
}

// ---------------------------------------------------------------------------------------------- 8. the third slice written for the profile alone
{
  const { CLOUD_MAP_TUNE, CloudMapFrame, MAP_TUNE_FLOATS, packMapTune } = await import('../../../src/sky/clouds/cloudMap.ts');
  const tf = new Float32Array(MAP_TUNE_FLOATS);
  PROFILE_LOOK.model = 0;
  packMapTune(CLOUD_MAP_TUNE, new CloudMapFrame(), tf);
  const off = tf[70];
  PROFILE_LOOK.model = 1;
  packMapTune(CLOUD_MAP_TUNE, new CloudMapFrame(), tf);
  const on = tf[70];
  PROFILE_LOOK.model = 0;
  ok(off === 0 && on === 1, "the map's tune says whether the third slice is written (t17.z): only while the profile model is drawn");
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/If\(t17v\.z\.greaterThan\(0\.5\), \(\) => \{\s*const reach = /.test(gpu) && /If\(tune\.element\(int\(17\)\)\.z\.greaterThan\(0\.5\), \(\) => \{\s*const st3 = storageTexture\(target3, ivec2\(i, j\), v3\)\.depth\(l\);/.test(gpu), "the card works the third slice and stores it only then (today's model never reads it: its write cost the map's parts some 0.01 ms)");
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(/const model = PROFILE_LOOK\.model >= 0\.5 \? 1 : 0;\s*if \(model !== this\.modelSeen\) \{\s*this\.modelSeen = model;\s*this\.fullWant = true;/.test(run), 'a switch writes the whole map at the next dispatch, so the profile reads a whole third slice at once');
  ok(/if \(slice === 2 && PROFILE_LOOK\.model < 0\.5\) \{/.test(run), "and the run's check holds the third slice to its twin while the profile is drawn, saying so in today's");
}

console.log(`\nshapeProof: ${checks} checks passed`);
process.exit(0);
