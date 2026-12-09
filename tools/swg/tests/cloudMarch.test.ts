// The clouds' march, the types' table, light and noise (the GPU port's pass 3, wave 1, maker V): the table the density reads and
// the light's arithmetic run over numbers as the card's graph runs them over nodes, the march's dials and its switch, the noise frame's
// double-precision offsets (two cameras agree on a cloud's place, the drift's wrap never jumps a layer), the storm fades'
// rule, and a test for each of the September march's four bugs (`docs/lessons/volumetrics.md`). Node builds no WGSL, so what
// only the card runs is pinned as the files' text; the pictures are the browser's proof.
//
// Run: node tools/swg/tests/cloudMarch.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, CLOUD_TYPE_TUNE, newCloudLayer, newStackFrame, packStack, packTypes } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, tuneLook } from '../../../src/sky/clouds/cloudShape.ts';
import { PROFILE_TYPE_FLOATS, blendProfileType, newProfileType, packProfileTypes } from '../../../src/sky/clouds/cloudProfile.ts';
import { LIGHT_NUM, LIGHT_STEPS, ambientShareOf, depthLightOf, hgOf, lightLookNumbers, octaveFallsOf, octavesWith, phaseOf, rayPhasesOf, stepLightOf } from '../../../src/sky/clouds/cloudLight.ts';
import { CLOUD_DRAW, CLOUD_FEED, CLOUD_TUNE, CLOUD_TUNE_RANGE, cloudsMarching, cloudsWhyNot, cloudsWouldDraw, rayEndM, setCloudsOn, stackDraws, stepAt, stormFadeOf, traceSizeOf, traceTexelOf, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { pcg3Number, CLOUD_NOISE_SIZES, CLOUD_NOISE_SPEC } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_U, GpuCloudPass, compositeGraph, streakInto, writeDials, writeOffsets } from '../../../src/sky/clouds/cloudMarch.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { FX_PASSES } from '../../../src/core/fxRegistry.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

// ------------------------------------------------------------------------------------------------ the types' table the density reads
// (The shape rebuild's step 2: the older density model, `cloudShape.ts`' `shapeOf`, and its checks went with it; the density is
// `cloudProfile.ts`' `profileAt`, held by `cloudProfile.test.ts` and, against the code it was cut from, `shapeProof.test.ts`.
// What stays here is the types' table it reads and the look's dials of the map read.)

const types = new Float32Array(CLOUD_TYPE_FLOATS);
packTypes(types);
const curves = new Float32Array(PROFILE_TYPE_FLOATS);
packProfileTypes(curves);
const prof = (t: string): ReturnType<typeof newProfileType> => {
  const i = CLOUD_TYPES.indexOf(t as (typeof CLOUD_TYPES)[number]);
  return blendProfileType(curves, types, i, i, i, 1, 0, 0, newProfileType());
};

{
  const cu = prof('cumulus');
  ok(near(cu.density, CLOUD_TYPE_TUNE.cumulus.density, 1e-6) && near(cu.billow, CLOUD_TYPE_TUNE.cumulus.billow, 1e-6) && near(cu.erosion, CLOUD_TYPE_TUNE.cumulus.erosion, 1e-6) && cu.anvil === 0 && near(prof('cumulonimbus').anvil, 1, 1e-6), "the density reads the contract's packed type slots (density p2.x, billow p1.y, erosion p1.z, anvil p0.w)");
  const st = prof('stratus');
  const mixed = blendProfileType(curves, types, CLOUD_TYPES.indexOf('cumulus'), CLOUD_TYPES.indexOf('stratus'), 0, 0.5, 0.5, 0, newProfileType());
  ok(near(mixed.billow, (cu.billow + st.billow) / 2, 1e-6) && near(mixed.baseFloor, (cu.baseFloor + st.baseFloor) / 2, 1e-6), "a mix's type is its types' slots and curves weighed by the map's weights (half cumulus, half stratus: the mean)");
  const march = src('sky/clouds/cloudMarch.ts');
  ok(march.includes('billow: q1.y, erosion: q1.z, anvil: q0.w, density: q2.x, reach };'), 'the march blends the same slots (q0 to q2 the table\'s p0 to p2 by the weights)');
  ok(CLOUD_TYPES.every((t) => !('rise' in CLOUD_TYPE_TUNE[t]) && !('fallFrom' in CLOUD_TYPE_TUNE[t]) && !('taper' in CLOUD_TYPE_TUNE[t])), "no type row holds the older model's vertical profile or taper (a type's vertical profile is its curves)");
  const i = CLOUD_TYPES.indexOf('cumulus') * 12;
  ok(types[i] === 0 && types[i + 1] === 0 && types[i + 2] === 0 && types[i + 10] === 0, "their lanes (p0.xyz, p2.z) are written nought, every lane read in its place");
}
{
  // A type is a vertical profile and an erosion, never a height: the march reads only the share of its layer.
  const march = src('sky/clouds/cloudMarch.ts');
  // Pass 3, W2b part C: from the heap's own base (the map's b about the layer's, `heapBaseOf`) to the layer's top (`cloudBands.test.ts` runs the rule on numbers).
  ok(march.includes('const b0 = float(heapBaseOf(SHAPE_NODE, s0.x, s0.y, m.z, R.t11.x))') && march.includes('const h = float(heapShareOf(SHAPE_NODE, y, b0, s0.y))'), "the march takes the share from the heap's own base and the layer's top (s0.y), so a cumulus at 8 km draws as a cumulus");
}
{
  // The fixer's: in a mix each type's column stands its thickness over the tallest type's (`reach`), so a deck of fair cumulus
  // with storm towers keeps its heaps their own height; a layer of one type fills its whole thickness.
  const iCu = CLOUD_TYPES.indexOf('cumulus');
  const iCb = CLOUD_TYPES.indexOf('cumulonimbus');
  ok(prof('cumulus').reach === 1 && prof('cirrus').reach === 1, 'a layer of one type: its column is the whole layer');
  const heap = blendProfileType(curves, types, iCu, iCb, iCb, 1, 0, 0, newProfileType());
  const tower = blendProfileType(curves, types, iCu, iCb, iCb, 0, 1, 0, newProfileType());
  ok(near(heap.reach, CLOUD_TYPE_TUNE.cumulus.thickness / CLOUD_TYPE_TUNE.cumulonimbus.thickness, 1e-6) && tower.reach === 1, `in a cumulus and cumulonimbus deck the heaps stand ${heap.reach.toFixed(3)} of it and the towers the whole`);
  const march = src('sky/clouds/cloudMarch.ts');
  ok(march.includes('const reach = q2.w.div(max(max(vec4(face.typeSlot(ta, 2)).w, vec4(face.typeSlot(tb, 2)).w), max(vec4(face.typeSlot(tc, 2)).w, 1)))') && march.includes('density: q2.x, reach };'), "the march's column is the twin's (the blended thickness over the tallest of the layer's three slots')");
  // The anvil's reach downwind reads the look's window (the published method's, credited), never numbers of the march.
  const shape = src('sky/clouds/cloudShape.ts');
  ok(CLOUD_LOOK.anvilFrom === 0.7 && CLOUD_LOOK.anvilTo === 0.8 && /GPU Pro 7/.test(shape), "the anvil's window starts at the published method's, credited");
  ok(march.includes('const aw = smoothstep(R.l6.x.sub(0.15), R.l6.y, h0).mul(anv)') && march.includes('l6.x = L.anvilFrom;') && march.includes('l6.y = L.anvilTo;') && src('sky/clouds/cloudDials.ts').includes('anvilFrom:'), 'the march writes the window, the anvil\'s reach reads it and the menu shows it');
}
{
  const keep = { warp: CLOUD_LOOK.warp, lean: CLOUD_LOOK.lean };
  const said = tuneLook({ warp: 99999, nope: 1, lean: 'x' as unknown as number });
  ok(CLOUD_LOOK.warp === CLOUD_LOOK_RANGE.warp[1] && said.length === 3, `the look's dials are held to their ranges and the rest refused in words (${said.join('; ')})`);
  Object.assign(CLOUD_LOOK, keep);
  ok(!('sigma' in CLOUD_LOOK) && !('carve' in CLOUD_LOOK) && !('lobes' in CLOUD_LOOK) && !('coreLift' in CLOUD_LOOK) && !('detailTile' in CLOUD_LOOK), "the look holds none of the older model's dials (its sigma, carve, lobes, heart lift, detail tile)");
}

// ------------------------------------------------------------------------------------------------ the light

{
  const L = lightLookNumbers();
  for (const g of [-0.25, 0, 0.65]) {
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const c = -1 + (2 * (i + 0.5)) / n;
      sum += hgOf(LIGHT_NUM, g, c) * 2 * Math.PI * (2 / n);
    }
    ok(near(sum, 1, 2e-3), `Henyey-Greenstein's phase at g ${g} sums to one over the sphere (${sum.toFixed(4)})`);
  }
  ok(phaseOf(LIGHT_NUM, L, 1, 1) > 5 * phaseOf(LIGHT_NUM, L, 1, -1), 'the two lobes look toward the light far brighter than away (the silver lining)');
  ok(phaseOf(LIGHT_NUM, L, 1, -1) > hgOf(LIGHT_NUM, L.forward, -1), 'the back lobe lights a face seen with the light behind (more than the forward lobe alone)');
  // The octaves through the march's own two halves (the falls a sample, the phases a ray).
  const ph = rayPhasesOf(LIGHT_NUM, L, 0.3, 0, 0.9, [0, 0, 0, 0]);
  const octaves = (tau: number): number => octavesWith(LIGHT_NUM, octaveFallsOf(LIGHT_NUM, L, tau, [0, 0, 0, 0]), ph);
  let prev = Infinity;
  let falls = true;
  for (let tau = 0; tau < 30; tau += 0.5) {
    const v = octaves(tau);
    if (v > prev + 1e-12) falls = false;
    prev = v;
  }
  ok(falls, 'the octaves only darken as the light march thickens');
  const deep = octaves(20) / (Math.exp(-20) * phaseOf(LIGHT_NUM, L, 1, 0.3));
  ok(deep > 1e3, `deep in a cloud the octaves keep far more light than one scattering would (${deep.toExponential(1)} times)`);
  ok(depthLightOf(LIGHT_NUM, L, 0.4, 0, 1) === 1, 'no powder toward the light (the silver lining is the edge lit)');
  ok(near(depthLightOf(LIGHT_NUM, L, 0.4, 0, -1), 1 - L.powder, 1e-12), "a thin edge seen with the light behind keeps one less the powder's share");
  ok(near(stepLightOf(LIGHT_NUM, 2, 0.05, 1e4), 2, 1e-9) && stepLightOf(LIGHT_NUM, 2, 0, 10) === 0, "a step's light is its source times what the step takes (an opaque step its whole source, a clear one none)");
  ok(ambientShareOf(LIGHT_NUM, 100, 1, 1, 0.45) === 4 && ambientShareOf(LIGHT_NUM, 0.001, 1, 1, 0.45) === 0.25, "the ambient's height factor is held to a quarter and four times the camera's");
  ok(near(ambientShareOf(LIGHT_NUM, 1, 1, 0, 0.45), 0.45, 1e-9) && near(ambientShareOf(LIGHT_NUM, 1, 1, 1, 0.45), 1, 1e-9), "a layer's belly takes the belly's share of the ambient, its top the whole");
  ok(LIGHT_STEPS.ends.length === 7 && LIGHT_STEPS.ends[6] === 1 && LIGHT_STEPS.ends.every((e, i) => i === 0 || e > LIGHT_STEPS.ends[i - 1]), 'the light march is six steps in a cone and one far, their ends rising to the reach');
}
// ------------------------------------------------------------------------------------------------ the march's dials and its switch

{
  const s = [0, 0];
  traceSizeOf(1600, 900, s);
  ok(s[0] === 800 && s[1] === 450, 'the trace of a 1600 by 900 display is 800 by 450 (half each way)');
  traceSizeOf(3840, 2160, s);
  ok(s[0] * s[1] <= CLOUD_TUNE.rayBudget && near(s[0] / s[1], 16 / 9, 0.01), `a 4K display's trace is held to the ray budget, its shape kept (${s[0]} by ${s[1]})`);
  ok(stepAt(10) === CLOUD_TUNE.lensStep + CLOUD_TUNE.lensGrow * 10 && stepAt(0) === CLOUD_TUNE.lensStep && stepAt(999) === CLOUD_TUNE.nearStep, 'the first kilometre from the lens is stepped finely, in metres at the lens (pass 3, W2a)');
  ok(stepAt(100_000) === CLOUD_TUNE.farStep && stepAt(10_000) === 10_000 * CLOUD_TUNE.grow, "past it a step is its distance's share, never past the longest");
  const said = tuneMarch({ steps: 999, reach: 'x' as unknown as number, bogus: 1 });
  ok(CLOUD_TUNE.steps === CLOUD_TUNE_RANGE.steps[1] && said.length === 3, `the march's dials are held to their ranges and the rest refused in words (${said.join('; ')})`);
  CLOUD_TUNE.steps = 128;
}
{
  ok(stormFadeOf(0.8, 0.1, 0, false) === 0.8, 'with the march not drawing the storm fade is the overcast, as it was');
  ok(stormFadeOf(0.8, 0.1, 0, true) === 0.1 && stormFadeOf(0.8, 0.1, 0.6, true) === 0.6, "where the march draws, only a dust storm's and a fog's fades stay (the clouds cover the sky)");
  const world = src('world/world.ts');
  ok(/this\.skyAir\.overcast = wst\.enabled \? stormFadeOf\(wfx\.overcast, wfx\.dust, wst\.kind === 'fog' \? wfx\.overcast : 0, cloudsMarching\(\)\) : 0;/.test(world), "the world's air takes its storm fade through that rule, on WebGPU under our sky alone (inside `GPU.webgpu && this.skyAir`)");
  const main = src('main.ts');
  ok(main.includes('if (sky) sky.sheets = GPU.webgpu ? !cloudsMarching() : true;'), "SWG's sheets stand down on WebGPU while the march draws; WebGL keeps them as it did");
}
{
  // The owner's ask (30 November): the clouds on from the start under our sky, the menu's Clouds row remembered. The module's
  // switch still starts off (the block below), and the game sets it from the setting before the first arrival.
  const settings = src('core/settings.ts');
  ok(/\n  skyClouds: true,\n/.test(settings) && /\n  skyClouds: boolean;\n/.test(settings), 'the Clouds setting is a switch that starts on');
  const menu = src('ui/menu.ts');
  ok(/key: 'skyAir'[^\n]*\n[^\n]*\n\s*\{ key: 'skyClouds', label: 'Clouds \(our sky\)'[^\n]*kind: 'toggle' \}/.test(menu), "its row stands under the Sky row on the Picture page, named apart from the Volumetrics section's older clouds");
  const main = src('main.ts');
  ok(main.includes('if (GPU.webgpu) GPU.rt!.clouds.run.setOn(S.skyClouds && SKY_AT_LOAD.ours, false);'), 'the game sets the switch from it at the start, under our sky alone, building nothing (the first arrival warms the clouds behind its screen)');
  ok(main.includes('if (GPU.webgpu) GPU.rt!.clouds.run.setOn(S.skyClouds && SKY_AT_LOAD.ours, this.inWorld);'), 'a move of the row sets the switch, building in play off the frame as the console does');
  ok(main.includes("if (key === 'skyClouds') return !GPU.webgpu ? { hide: true } : SKY_AT_LOAD.ours ? null :"), "the row is left off the page on WebGL and greyed under SWG's sky");
  const run = src('sky/clouds/cloudRun.ts');
  ok(/setOn\(on: boolean, build: boolean\): boolean \{\n\s*setCloudsOn\(on\);\n\s*if \(on && build\) this\.ensureMap\(\);/.test(run), "the run's setOn is the console's switch, the map built only when asked");
  // The September clouds never draw beside them on WebGPU: the volumetrics' master, which carries them, is held off there.
  ok(main.includes('if (GPU.webgpu) VOL_TUNE.on = false;'), "WebGPU holds the volumetrics' master off, so the Volumetrics section's older clouds never draw with these");
}
{
  setCloudsOn(false);
  CLOUD_DRAW.ready = false;
  ok(!cloudsWouldDraw(false, false, true) && /off/.test(cloudsWhyNot(false, false, true) ?? ''), 'the switch starts off, and says so');
  setCloudsOn(true);
  ok(!cloudsWouldDraw(false, false, true) && /waiting/.test(cloudsWhyNot(false, false, true) ?? ''), 'on but not yet built, nothing draws and it says what it waits on');
  CLOUD_DRAW.ready = true;
  CLOUD_FEED.stack = null;
  ok(!cloudsWouldDraw(false, false, true) && /no layer/.test(cloudsWhyNot(false, false, true) ?? ''), 'ready with no stack, nothing draws');
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const f = newStackFrame();
  f.level = 1;
  f.hour = 0;
  f.groundY = 10;
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  const n = packStack(layers, f, stack);
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = n;
  ok(stackDraws(stack, n) && cloudsWouldDraw(false, false, true) && cloudsMarching(), 'with a layer on and some cover it draws');
  ok(!cloudsWouldDraw(true, false, true) && !cloudsWouldDraw(false, true, true) && !cloudsWouldDraw(false, false, false), "never in space, under water, or where the air is not drawing (SWG's Sky row)");
  layers[0].on = false;
  layers[1].cover = [0, 0, 0, 0, 0];
  packStack(layers, f, stack);
  ok(!stackDraws(stack, n) && !cloudsWouldDraw(false, false, true), 'every layer off or clear: nothing draws (no copy of the picture at full cost)');
  setCloudsOn(false);
  CLOUD_DRAW.ready = false;
  CLOUD_FEED.stack = null;
}

// ------------------------------------------------------------------------------------------------ the noise frame

{
  // Two cameras far apart see one world point at one noise coordinate (the offsets worked in doubles on the main thread).
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const f = newStackFrame();
  const L = [newCloudLayer('cirrus', 'veil')];
  const n = packStack(L, f, stack);
  const streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  streakInto(L[0].types, L[0].shares, L[0].seed, L[0].turn, streaks, 0);
  ok(near(streaks[0], CLOUD_TYPE_TUNE.cirrus.stretch, 1e-9), "a cirrus layer streaks by the cirrus's stretch");
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  const coord = (camX: number, camZ: number, px: number, pz: number): [number, number] => {
    writeOffsets(CLOUD_U, stack, n, drift, streaks, { x: camX, z: camZ });
    const o = CLOUD_U.off[0];
    const o2 = CLOUD_U.off2[0];
    const s = CLOUD_U.streak[0].x;
    const rx = px - camX;
    const rz = pz - camZ;
    const along = (rx * o2.z + rz * o2.w) / s;
    const across = rz * o2.z - rx * o2.w;
    const tile = CLOUD_U.streak[0].y;
    const u = along / tile + o.x;
    const v = across / tile + o.y;
    return [u - Math.floor(u), v - Math.floor(v)];
  };
  drift[0] = 123_456.75;
  drift[1] = -98_765.5;
  const a = coord(1_234_567.25, -2_345_678.5, 1_240_000, -2_350_000);
  const b = coord(1_250_000.5, -2_340_000.25, 1_240_000, -2_350_000);
  const wrapGap = (x: number, y: number): number => Math.min(Math.abs(x - y), 1 - Math.abs(x - y));
  ok(wrapGap(a[0], b[0]) < 1e-6 && wrapGap(a[1], b[1]) < 1e-6, `two cameras 16 km apart, a thousand km from the world's middle, put one point of a streaked layer at one noise place (${wrapGap(a[0], b[0]).toExponential(1)}, ${wrapGap(a[1], b[1]).toExponential(1)} of a tile)`);
  // The full drift crossing the contract's 65,536 m wrap moves the noise by the drift alone, with no jump.
  drift[0] = 65_535.9;
  const c0 = coord(0, 0, 500, 500);
  drift[0] = 65_536.1;
  const c1 = coord(0, 0, 500, 500);
  const moved = Math.hypot(wrapGap(c0[0], c1[0]), wrapGap(c0[1], c1[1])) * CLOUD_U.streak[0].y;
  ok(Math.log2(CLOUD_U.streak[0].y) % 1 === 0 && 65536 % CLOUD_U.streak[0].y === 0, `the layer's shape tile follows its cell size as a power of two dividing the drift's wrap (${CLOUD_U.streak[0].y} m for cells of ${L[0].cellSize} m)`);
  ok(moved < 0.5, `a streaked layer's noise moves ${moved.toFixed(3)} m when its full drift crosses 65,536 m (0.2 m of drift: no jump)`);
  ok([...CLOUD_U.off[0].toArray()].every((v) => v >= 0 && v < 1), "every offset is a share of its tile in [0, 1): nothing measured from the world's middle reaches the card");
  // The map read's warp (2 December, the owner's "cells"): its curl picture is read in its own frame, four shape tiles to a
  // picture, wrapped at those four tiles. One world point reads one warp from any camera, and a camera crossing a shape tile's
  // boundary moves the read by its own few metres, never by a quarter of the picture (as the warp read through the shape's
  // one-tile frame and scaled by a quarter did: every cloud's map read jumped at once).
  const warpAt = (camX: number, camZ: number, px: number, pz: number): [number, number] => {
    writeOffsets(CLOUD_U, stack, n, drift, streaks, { x: camX, z: camZ });
    const o2 = CLOUD_U.off2[0];
    const sk = CLOUD_U.streak[0];
    const rx = px - camX;
    const rz = pz - camZ;
    // The graph's own form, pinned below as text: along over the streak and four tiles, plus the warp's offset.
    const u = (rx * o2.z + rz * o2.w) / sk.x / (sk.y * 4) + sk.z;
    const v = (rz * o2.z - rx * o2.w) / (sk.y * 4) + sk.w;
    return [u - Math.floor(u), v - Math.floor(v)];
  };
  drift[0] = 123_456.75;
  const wA = warpAt(1_234_567.25, -2_345_678.5, 1_240_000, -2_350_000);
  const wB = warpAt(1_250_000.5, -2_340_000.25, 1_240_000, -2_350_000);
  ok(wrapGap(wA[0], wB[0]) < 1e-6 && wrapGap(wA[1], wB[1]) < 1e-6, `two cameras 16 km apart read one point's warp at one place in its picture (${wrapGap(wA[0], wB[0]).toExponential(1)}, ${wrapGap(wA[1], wB[1]).toExponential(1)})`);
  let worst = 0;
  const tileM = CLOUD_U.streak[0].y;
  for (let x = -3 * tileM; x <= 3 * tileM; x += 37) {
    const p = warpAt(x, 250, 1000, 1000);
    const q = warpAt(x + 2, 250, 1000, 1000);
    worst = Math.max(worst, wrapGap(p[0], q[0]), wrapGap(p[1], q[1]));
  }
  // Held to float noise: a read that slid with the camera (its offset left unwritten) moves 2.4e-4 a step, one that jumped a quarter.
  ok(worst < 1e-9, `a camera stepping 2 m at a time across six shape tiles never moves one point's warp read (most ${worst.toExponential(1)} of a picture)`);
  ok([CLOUD_U.streak[0].z, CLOUD_U.streak[0].w].every((v) => v >= 0 && v < 1), "the warp's offsets are shares of its picture in [0, 1)");
  const march = src('sky/clouds/cloudMarch.ts');
  ok(march.includes('const wa = p.x.mul(o2W.z).add(p.z.mul(o2W.w)).div(skW.x).div(skW.y.mul(4)).add(skW.z);') && march.includes('const wc = p.z.mul(o2W.z).sub(p.x.mul(o2W.w)).div(skW.y.mul(4)).add(skW.w);') && !march.includes('vec2(wa, wc).mul(0.25)'), "the graph reads the warp in its own four-tile frame (as the test's form), never the shape's frame scaled by a quarter");
  // Every other read of a picture in a layer's frame is the frame times a whole number (the lobes' power of two, the curls' 4):
  // a wrap of the offsets then moves it by whole pictures. Each `.mul(<number>)` on a read's coordinate is listed here.
  // Each read's own coordinate, from its .sample( to the first .add( or .level( (an offset added after it is a place, not a scale).
  const reads = march.split(/\r?\n/).filter((l) => /R\.(curl|shape|detail)\.sample\(|P\.composite\.sample\(/.test(l)).map((l) => { const s = l.slice(l.indexOf('.sample(')); const cut = [s.indexOf('.add('), s.indexOf('.level(')].filter((i) => i > 0); return s.slice(0, cut.length ? Math.min(...cut) : s.length); });
  // (Four since the shape rebuild's step 2: the warp's curl, the composite's curl, the composite and the shape volume; the
  // detail volume's reads and the lobes' went with the older model.)
  ok(reads.length >= 4 && reads.some((r) => r.startsWith('.sample(suv)')) && reads.some((r) => r.startsWith('.sample(cuv)')), `every picture read in the march is scanned (${reads.length}: the shape volume's and the composite's among them)`);
  const fractions = reads.filter((r) => /\.mul\((0\.\d+|\d+\.\d+)\)/.test(r));
  ok(fractions.length === 0, `no picture in a layer's frame is read at a fraction of its frame (found: ${fractions.join(' | ') || 'none'})`);
  writeDials(CLOUD_U);
  ok(CLOUD_U.t1.y === CLOUD_TUNE.reach && CLOUD_U.l1.w === CLOUD_LOOK.curl && CLOUD_U.l5.y === CLOUD_LOOK.tallness && CLOUD_U.l4.w === CLOUD_LOOK.cone, "the dials reach the card's vectors each frame");
}
{
  const o = [0, 0, 0];
  const p = [0, 0, 0];
  pcg3Number(1, 2, 3, o);
  pcg3Number(1, 2, 3, p);
  ok(o.every((v, i) => v === p[i] && v >= 0 && v < 1), 'the noise hash (PCG3D) is the same every time, in [0, 1)');
  const noise = src('sky/clouds/cloudNoise.ts');
  // (The twin over numbers, `pcg3Number`, lives in the pure `cloudRecipe.ts` since his recipe's noise twin runs it without
  // three; `cloudNoise.ts` re-exports it.)
  const twin = src('sky/clouds/cloudRecipe.ts');
  ok((noise.match(/1664525/g) ?? []).length >= 3 && (noise.match(/1013904223/g) ?? []).length >= 3 && (twin.match(/1664525/g) ?? []).length >= 3 && (twin.match(/1013904223/g) ?? []).length >= 3 && /export \{ pcg3Number \} from '\.\/cloudRecipe\.ts'/.test(noise), "the card's hash and its twin share the paper's constants");
  ok(CLOUD_NOISE_SIZES.shape === 128 && CLOUD_NOISE_SIZES.composite === 128 && CLOUD_NOISE_SIZES.curl === 128 && CLOUD_NOISE_SIZES.shape % CLOUD_NOISE_SPEC.slabs === 0 && !('detail' in CLOUD_NOISE_SIZES), 'the noise: a 128 cubed shape volume and composite baked in whole slabs and a 128 square curl picture (the 32 cubed detail volume went with the older model)');
  ok(CLOUD_NOISE_SPEC.shape.worley.every((f) => Number.isInteger(f)) && Number.isInteger(CLOUD_NOISE_SPEC.shape.perlinFreq), 'every octave is a whole number of cells a tile, so each picture tiles');
  ok(Math.log2(CLOUD_LOOK.shapeTile) % 1 === 0 && 65536 % CLOUD_LOOK.shapeTile === 0, "the shape noise's tile is a power of two of metres dividing the contract's drift wrap");
  ok(/storageTexture3D\(out, ivec3/.test(noise) && /\.compute\(\(N \* N \* per\), \[64\]\)/.test(noise), 'the shape volume is written on compute, a slab at a time');
}

// ------------------------------------------------------------------------------------------------ the September march's four bugs

// A stand-in scene target with its see-through layer, and the air's tables as the graphs' makers read them at their build.
const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 4 });
target.texture.name = 'fx.scene';
markMotionTarget(target);
markSeeTarget(target);
const keepTables = AIR.tables;
AIR.tables = { nodes: {}, ready: true } as Any;
{
  // 1. A full-screen pass writes its target outright: the composite is opaque, never blended, and writes its alpha as one.
  // Pass 3, wave 2 (maker T): the composite reads the trace by `{ value }` (the resolved history, or flight mode's whole trace).
  const trace = new THREE.RenderTarget(8, 8, { type: THREE.HalfFloatType, count: 2 });
  const g = compositeGraph(CLOUD_U, { input: { value: null }, trace: { light: { value: trace.textures[0] }, dist: { value: trace.textures[1] } }, depth, see: target.textures[2], world: target.textures[3], reversed: true });
  ok(g.material.blending === THREE.NoBlending && g.material.transparent === false, "1. the composite is opaque and never blended (an alpha read as coverage drew nothing where the scene's alpha was nought)");
  const march = src('sky/clouds/cloudMarch.ts');
  ok(/return vec4\(clamp\(select\(bad, c\.rgb, outC\), vec3\(0\), vec3\(CHAIN_NUMBERS\.sanitize\.stored\)\), 1\);/.test(march), '1. and its every pixel is written with an alpha of one');
  // Row 16e: the composite reads the layer's world share (the water) and takes it down to what gets through the cloud.
  ok(g.textures === 6 && g.parts.textures.world.value === target.textures[3] && g.parts.textures.see.value === target.textures[2], "row 16e: the composite reads six pictures, the layer's world share among them");
  ok(march.includes('const outC = solid.mul(Tc).add(cloud).add(sv.rgb).sub(wv.mul(float(1).sub(Tc))).toVar(\'swgCloudCOut\');') && march.includes("const wv = vec3(vec4(world.load(px)).rgb).toVar('swgCloudCW');"), "row 16e: the composite's sum is `cloudLayIn`'s, the share taken down to what gets through, read as none where not a number");
  ok(march.includes('world: this.seeWorld ?? WORLD_NONE') && march.includes('this.seeWorld = seeWorldTextureOf(sceneTarget.texture);'), "row 16e: the pass hands the scene target's world share in, a picture of nought where the target has none");
  // 2. A sky pixel is the sky, never a surface at the far plane.
  ok(rayEndM(0, 0.05, 9000, true, 1, 50_000) === 50_000 && rayEndM(1, 0.05, 9000, false, 1, 50_000) === 50_000, '2. a depth texel that holds the clear runs the ray to the reach (50 km), never the far plane (9 km)');
  ok(near(rayEndM(0.05 / 30, 0.05, 9000, true, 1, 50_000), 30, 0.5) && rayEndM(0.5, 0.05, 9000, false, 1.2, 50_000) < 0.2, '2. a solid stops the ray at its own distance');
  ok(march.includes('select(skyDepth(dz, s.reversed), float(1e9), rayLengthOf(') && march.includes('select(skyDepth(dz, s.reversed), T1.y, rayLengthOf('), '2. the march and the composite both read the clear as the sky (the reach), by the same test');
  // 3. The trace is read at its own size, whatever share of the display it is marched at.
  for (const share of [0.25, 0.5, 1]) {
    const w = Math.ceil(1600 * share);
    ok(near(traceTexelOf(0.5, w), w / 2 - 0.5, 1e-9) && near(traceTexelOf(0, w), -0.5, 1e-9), `3. at a trace share of ${share} the screen's middle reads the trace's middle (its own ${w} texels)`);
  }
  // Pass 3, wave 2 (maker T): the taps moved into `cloudResolve.ts`' `traceTapsOf` (the composite's and the motion's one read),
  // handed the size of the very picture read this frame (`CLOUD_RU.ct`: the resolved history's, or the whole trace's with the fill-in
  // off; the lean round's `lean/1b` sizes both alike, the trace's own size, `tr`).
  const resolve = src('sky/clouds/cloudResolve.ts');
  ok(resolve.includes('const tc = st.mul(size).sub(0.5);') && march.includes("traceTapsOf(tl, td, CT.xy, st, dist, T2.y, 'C')") && march.includes('R.ct.x = next.width;') && march.includes('R.ct.x = this.whole.width;') && /CLOUD_U\.tr\.x = hw;\s*\n\s*CLOUD_U\.tr\.y = hh;/.test(march), "3. the composite's taps are the trace's own size, written from the trace as it is sized and read");
  // 4. Nothing to draw draws nothing and says why.
  const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
  const pass = new GpuCloudPass(r, target);
  const ctx: Any = { space: false, cameraUnderwater: true, cameraSubmerged: false };
  setCloudsOn(false);
  ok(!pass.enabled(ctx) && pass.materials().length === 0, '4. with the switch off the pass is never on and asks for no pipeline (the base frame exactly)');
  ok(/off/.test(pass.reason(ctx) ?? ''), `4. and says why ("${pass.reason(ctx)}")`);
  setCloudsOn(true);
  ok(!pass.enabled(ctx) && /waiting/.test(pass.reason(ctx) ?? ''), `4. on, before its parts land, it draws nothing ("${pass.reason(ctx)}")`);
  ok(pass.render(ctx, { width: 64, height: 36, texture: new THREE.Texture() } as Any, {} as Any) === false, '4. and a render with no graph built answers that it drew nothing (the chain passes its picture on)');
  ok(src('sky/clouds/cloudMarch.ts').split('ctx.cameraSubmerged').length === 3 && !src('sky/clouds/cloudMarch.ts').includes('ctx.cameraUnderwater'), 'under water is the camera really submerged (the safe answer with its margin is true in plain air near water, and stood the march down over a street)');
  setCloudsOn(false);
  pass.dispose();
  trace.dispose();
}
AIR.tables = keepTables;

// ------------------------------------------------------------------------------------------------ the chain, the flare and the registry

{
  const at = FX_PASSES.findIndex((p) => p.id === 'clouds');
  const haze = FX_PASSES.findIndex((p) => p.id === 'haze');
  const taa = FX_PASSES.findIndex((p) => p.id === 'taa');
  ok(at > haze && at < taa, "the clouds' pass stands after the haze and before the edge smoothing in the registry");
  const chain = src('core/gpu/gpuChainPasses.ts');
  ok(/\['haze', null\],\n[^\n]*\n\s*\['clouds', null\],\n[^\n]*\n\s*\['taa', null\],/.test(chain), "the WebGPU chain ports it between the haze and the smoothing, the spine's own (`gpuChainPasses.ts` loads no node: held as its text)");
  ok(/if \(skyOurs\(\)\) fx\.registerPass\(new GpuHazePass[^\n]*\n[^\n]*\n[^\n]*\n\s*if \(skyOurs\(\)\) fx\.registerPass\(new GpuCloudPass\(renderer, fx\.sceneTarget\)\);/.test(chain), "the spine registers it right after the haze, under our sky alone (SWG's Sky row has none)");
  const flare = src('sky/night/gpuFlare.ts');
  ok(flare.includes("clear.assign(select(marching.greaterThan(0.5), clamp(cloudT, 0, 1), sheets));"), "the flare reads the cloud's transmittance at the sun's pixel on a frame the march drew, the sheets otherwise");
  ok(flare.includes('onRenderUpdate(() => (CLOUD_DRAW.drew ? 1 : 0))'), "its switch is the march's own word for the frame, a small whole number (never boxed)");
  const march = src('sky/clouds/cloudMarch.ts');
  // (Ours' density alone: the cut on our map's layer body, the one model's, follows it and is held to the same rule by its own
  // suite, `cloudRecipe.test.ts`.)
  const body = march.slice(march.indexOf('function densityFn('), march.indexOf('// ---------------------------------------------------------------- the cut on our map at a point'));
  // (The static wave, part 3: the shape and the composite at a level chosen by the footprint, the curl's two at 0.)
  const samples = body.match(/\.sample\([^;]*?\)\.level\((0|clamp\([^;]*?\))\)/g) ?? [];
  const reads = (body.match(/(?<!face)\.sample\(/g) ?? []).length;
  // The look wave, round 2 to the one-shape proof: five, six, eight and nine (the warp's curl, the finer detail, the lobes, the
  // profile's curl and composite, Guerrilla's base shape beside today's). The shape rebuild's step 2: four, the one model's
  // (the map read's warp by the curl picture, the curl that bends the composite, the composite at the footprint's level, and
  // the shape volume's base shape); the detail volume's reads, the finer detail's and the lobes' went with the older model.
  // (The clouds' consolidation, C1.7(d): the reason corrected. A plain read takes its level from the pixel's neighbours, which a loop
  // or a branch that differs per pixel leaves undefined; three 0.187 writes `diagnostic( off, derivative_uniformity );` at the top of
  // every fragment program on every browser but Firefox, so no compiler here refuses one: it would draw with a wrong level, and these
  // pins are the only guard.)
  ok(body.length > 0 && reads === samples.length && samples.length === 4, `every picture the density reads inside the march's loops is read at a named level (${samples.length} of ${reads}, the map's face apart: a plain read there takes an undefined level, and three turns WGSL's uniformity check off, so nothing but this pin refuses one)`);
  ok(src('sky/clouds/cloudMapGpu.ts').includes('.depth(l).level(0)'), "and so is the map's face, which it calls there (the map's maker's)");
  // C1.7(d): the scan widened to everything the march's programs and the resolve call inside their loops and branches: the cut, the
  // bake's reads, its density and its computes, the light steps and the cut's light, the sun's check, the march graph's own walk (the
  // jump's walk among it, through the map's face), the map's face itself and the resolve. Every `.sample(` names its level; a picture is
  // otherwise read by `.load(` (no level at all); and no node reads one by `texture(picture, place)`, which is a plain read.
  {
    const three = readFileSync(fileURLToPath(new URL('../../../node_modules/three/build/three.webgpu.js', import.meta.url)), 'utf8');
    ok(/diagnostics \+= 'diagnostic\( off, derivative_uniformity \);\\n';/.test(three) && /\/\/ global\n\$\{ diagnostics \}/.test(three.replace(/\r\n/g, '\n')), "three writes the uniformity check off at the top of its fragment programs (on every browser but Firefox): the reason these pins are the guard");
    const scan = (text: string): { reads: number; named: number; plain: number } => ({ reads: (text.match(/(?<!face)\.sample\(/g) ?? []).length, named: (text.match(/(?<!face)\.sample\([^;]*?\)\.level\(/g) ?? []).length, plain: (text.match(/\btexture(3D)?\([^()]*(\([^()]*\))?[^()]*,/g) ?? []).length });
    const prog = march.slice(march.indexOf('function densityFn('), march.indexOf('export function compositeGraph('));
    // (The clouds' consolidation, C2.1: the cut's far-ring tap is one function now, `tap1Of`, where `cutPair` and `cutCover` each wrote
    // their own: eight reads in the face's text, nine before. The lean round: the march's fifteen, seventeen before, the storm light
    // gate's handed read and the light probes' one-grid read out on this branch with them; the face's seven, the gate's page read,
    // `stormGateAt`, out after them.)
    const face = src('sky/clouds/cloudMapGpu.ts');
    const resolve = src('sky/clouds/cloudResolve.ts');
    const at = [scan(prog), scan(face), scan(resolve)];
    ok(prog.includes('export function bakeComputes(') && prog.includes('function cutLightFn(') && prog.includes('export function sunCheckCompute(') && prog.includes('export function marchGraph(') && at.every((s) => s.reads === s.named && s.plain === 0) && at[0].reads >= 15 && at[1].reads >= 7 && at[2].reads >= 10, `every picture the march's programs, the map's face and the resolve read is read at a named level or loaded (${at.map((s) => `${s.named} of ${s.reads}`).join(', ')}), none by a plain texture(picture, place)`);
  }
  // The colour wave (pass 3, W1): the dial's steps and those the fine walk added, so a walked surface never shortens a ray's reach.
  // (The lean round: the surface step's own count, `sfSpent`, is the fine walk's one counter, `spent`, with the surface walk out.)
  ok(march.includes('Loop({ start: int(0), end: int(CLOUD_STEPS_MOST)') && march.includes('cs.greaterThanEqual(steps.add(spent))'), "the march's loop is built to its most and walks the dial's steps and the fine walk's own (a change of steps builds nothing)");
  ok(march.includes('const pa = profileAt(SHAPE_NODE, pin, pt, plook, {} as ProfileAt<Any>);') && !march.includes('shapeOf('), "the march's density is the one density function (`profileAt`) handed nodes");
}

// ------------------------------------------------------------------------------------------------ the clouds' consolidation, C2.3
// Each band's reach worked on the CPU (`bandReachInto`) is the march's start's own a pixel, as the card ran it at C1's tip: every
// number the f32 it is handed, `rb = max(rb, select(rl.z <= band.y && rl.w >= band.x, rl.x, 0))` over the six layers.
{
  const { BAND_REACH, CLOUD_BAND_FLOATS, bandReachInto, packBands } = await import('../../../src/sky/clouds/cloudLayers.ts');
  const { writeReachInto } = await import('../../../src/sky/clouds/cloudMarch.ts');
  const f = Math.fround;
  /** The card's loop over f32 numbers (C1's tip's march, line for line). */
  const cardReach = (bands: Float32Array, rch: readonly THREE.Vector4[]): number[] => {
    const out: number[] = [];
    for (let b = 0; b < CLOUD_LAYER_MAX; b++) {
      const lo = f(bands[b * 4]);
      const hi = f(bands[b * 4 + 1]);
      let rb = 0;
      for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
        const r = rch[l];
        const sel = f(r.z) <= hi && f(r.w) >= lo ? f(r.x) : 0;
        rb = Math.max(rb, sel);
      }
      out.push(rb);
    }
    return out;
  };
  ok(BAND_REACH.rch === CLOUD_U.rch, "the map's upload works the reach from the very vectors the march's writer keeps");
  // Random skies: bands packed from stacks of up to six layers, reaches and band ends as the writer writes them, some layers' tops
  // doubles a hair off an f32 (a storm deck's top, `DECK_TOP`, is one) and some layers outside every band.
  let seed = 12345;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  let worst = 0;
  let cases = 0;
  let roundingMattered = 0;
  for (let k = 0; k < 4000; k++) {
    const bands = new Float32Array(CLOUD_BAND_FLOATS);
    const nb = 1 + Math.floor(rnd() * CLOUD_LAYER_MAX);
    let y = 200 + rnd() * 800;
    for (let b = 0; b < nb; b++) {
      bands[b * 4] = y;
      y += 300 + rnd() * 4000;
      bands[b * 4 + 1] = y;
      y += 100 + rnd() * 2000;
    }
    const rch = Array.from({ length: CLOUD_LAYER_MAX }, () => new THREE.Vector4());
    for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
      const r = rch[l];
      const drawn = rnd() < 0.8;
      r.x = rnd() < 0.3 ? 80000 : 50000 + Math.floor(rnd() * 3) * 0.25;
      r.y = r.x * 0.9 - 1;
      const b = Math.floor(rnd() * nb);
      // A layer's ends at a band's own ends to a hair (the f32's rounding decides), inside it, or across two.
      const pick = rnd();
      r.z = drawn ? (pick < 0.3 ? bands[b * 4 + 1] + (rnd() - 0.5) * 2e-5 : bands[b * 4] + rnd() * 50) : 1e9;
      r.w = drawn ? (pick > 0.7 ? bands[b * 4] - rnd() * 4e-5 : bands[b * 4 + 1] + rnd() * 3000.3) : -1e9;
      if (drawn && (Math.fround(r.w) >= bands[b * 4]) !== (r.w >= bands[b * 4])) roundingMattered++;
    }
    const want = cardReach(bands, rch);
    bandReachInto(bands, rch);
    for (let b = 0; b < CLOUD_LAYER_MAX; b++) worst = Math.max(worst, Math.abs(bands[b * 4 + 2] - want[b]));
    cases++;
  }
  ok(worst === 0 && roundingMattered > 0, `each band's reach on the CPU is the card's to the bit over ${cases} random skies (${roundingMattered} layer ends where a double's compare and the f32's disagree)`);
  // The game's own writer: a packed stack, its bands, the reaches `writeReachInto` writes, then the reach, against the card's loop.
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus'), newCloudLayer('stratocumulus')];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const n = packStack(layers, newStackFrame(), stack);
  const bands = new Float32Array(CLOUD_BAND_FLOATS);
  const nb = packBands(stack, n, bands);
  writeReachInto(CLOUD_U, stack, n);
  const want = cardReach(bands, CLOUD_U.rch);
  bandReachInto(bands, BAND_REACH.rch!);
  ok(nb > 0 && want.slice(0, nb).every((v, b) => v > 0 && bands[b * 4 + 2] === v), `the writer's reaches give each drawn band its reach as the card worked it (${want.slice(0, nb).join(', ')} m)`);
  const march = src('sky/clouds/cloudMarch.ts');
  // (The lean round: C1's tip's loop, built only for the programs probe's `before`, is out on this branch with `before`.)
  ok(/const rb: Any = band\.z;/.test(march) && !/MARCH_BEFORE\.reach/.test(march), "the march's start reads each band's reach from its lane");
}

// ------------------------------------------------------------------------------------------------ the clouds' consolidation, C2.4
// The ray's light values the same at every pixel (the two ambients, the ground's sunlight, the camera's multiple scattering) are worked
// once a frame by a compute of one thread into three vectors the march reads; the compute's expressions are the march's own before it
// (`lightValuesOf`, the text C1's tip wrote at each pixel), the compute lands with the march and runs before it each frame. (The lean
// round: `before`'s `light`, the march's own copy that the programs probe held to the byte, is out on this branch; `lean/1-reread` was its
// last gate, and is out too. Its cheap half is `lean/1c`: the march reads the vectors where the lit sample uses them, with the light's way
// and its cosine to the ray, so none of them is carried across the loop.)
{
  const march = src('sky/clouds/cloudMarch.ts');
  const fn = march.slice(march.indexOf('function lightValuesOf('), march.indexOf('/** C2.4: the compute that works'));
  const flat = (s: string): string => s.replace(/\/\/[^\n]*\n/g, '').replace(/\s+/g, '');
  // Each value's expression in the compute's function (comments and spaces aside).
  const exprs = ["vec3(tables.skyRadiance(vec3(0,1,0))).add(vec3(tables.skyRadiance(normalize(sunAz.negate().add(vec3(0,0.15,0)))))).mul(1/3).add(NIGHT.xyz).toVar('swgCloudAmb')", "vec3(tables.skyRadiance(normalize(sunAz.add(vec3(0,0.15,0))))).mul(1/3).toVar('swgCloudAmbSun')", 'n.sunTop.mul(vec3(tables.transmittanceAt(float(0.001),n.sunDir.y))).mul(max(n.sunDir.y,0)).add(n.sun2Top.mul(vec3(tables.transmittanceAt(float(0.001),n.sun2Dir.y))).mul(max(n.sun2Dir.y,0)))', "normalize(vec3(n.sunDir.x,0,n.sunDir.z).add(vec3(1e-4,0,0))).toVar('swgCloudSunAz')", "dot(vec3(tables.multiScatterAt(P0.w,Ldir.y)),vec3(1/3)).toVar('swgCloudMsCam')"];
  ok(fn.length > 400 && exprs.every((e) => flat(fn).includes(e)), "the compute works the four values and the camera's multiple scattering by the expressions the march's own start worked");
  ok(/const LV = storage\(LIGHT_VALUES, 'vec4', 3\)\.toReadOnly\(\)\.setGroup\(renderGroup\);/.test(march), 'the march reads the three vectors, read only');
  const graph = march.slice(march.indexOf('export function marchGraph('), march.indexOf('\n}\n', march.indexOf('export function marchGraph(')));
  const lit = graph.slice(graph.indexOf("const detL = float(select(T.greaterThan(Q.re.w), float(1), float(0))).toVar('swgCloudRDet');"), graph.indexOf('const sky = skyLightOf('));
  ok(flat(lit).includes("constLdir=normalize(LIGHT.xyz).toVar('swgCloudLDirL');") && flat(lit).includes("constcL=dot(dir,Ldir).toVar('swgCloudCLL');constlv0=vec4(LV.element(int(0))).toVar('swgCloudLv0L');constambUp=lv0.xyz;constmsCamL=lv0.w;constambSun=vec4(LV.element(int(1))).xyz;constbounce=G0.xyz.mul(vec4(LV.element(int(2))).xyz).mul(INV_PI).mul(L13.w);"), 'and reads them at the lit sample, the same lanes and the same bounce, with the light\'s way and its cosine to the ray (`lean/1c`)');
  ok(!/toVar\('swgCloud(LDir|Lv0|Amb|AmbSun|Bounce|CL|MsCam)'\)/.test(graph), 'none of them is made before the loop and carried across it (`lean/1c`: the cheap half of `lean/1-reread`)');
  const build = march.slice(march.indexOf('  private build(): void {'), march.indexOf('    CLOUD_MARCH_STATS.compiles++;', march.indexOf('  private build(): void {')));
  ok(/this\.lightC = lightValuesCompute\(CLOUD_U\);/.test(build) && /jobs\.push\(Promise\.resolve\(r\.compileComputeAsync\(\[this\.lightC\]\)\)\.catch\(\(\) => \{\}\)\);/.test(build), "the compute is made and compiled in the march's build, its landing among the march's");
  // (The wave's check: its compile's failure is swallowed as every compile of the build's is, so a refused compute still lets the march
  // land and the census then stands the clouds down with C1.1's one line, never a landing that fails with nothing to catch it.)
  const pushed = build.split('\n').filter((l) => /jobs\.push\(Promise\.resolve\(/.test(l));
  ok(pushed.length >= 2 && pushed.every((l) => /\.catch\(\(\) => \{\}\)\);\s*$/.test(l)), `every compile the build adds to the landing swallows its failure (${pushed.length} lines)`);
  const frame = march.indexOf('if (this.lightC !== null) r.compute(this.lightC, LIGHT_DISPATCH);');
  const sun = march.indexOf('    this.sunStep(ctx);\n');
  const firstDraw = march.indexOf('let readL: THREE.Texture;');
  ok(frame > sun && sun > 0 && firstDraw > frame, "and dispatched each frame after the shadow's frame, before any of the march's programs is drawn");
}

console.log(`\ncloudMarch: ${checks} checks passed`);
