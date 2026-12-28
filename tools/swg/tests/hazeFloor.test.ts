// The haze volume's march (`src/sky/air/airTables.ts`): every cell counts the air to its own distances, past the planet's sphere at
// world y 0 and from the camera's own height, the height of each sample told finely, at a size that goes by quality. The game's own
// code under node:
//   1. the node model of the march (`hazeFloorCases.ts`: the compute's own lines, run) at every quality's size: far low ground from
//      eye height takes all of its haze and no pitch of the camera pumps it, a banked view's horizon is even, the sea below 0 seen
//      from Theed and a camera below 0 take the plains' haze at the same distance;
//   2. a sample's height in single floats, as the card works it, goes up without steps, and the two slow tables are read at the very
//      places their own mappings name; a height worked as a distance from the planet's middle less the planet's is told by its steps;
//   3. the twin follows where it mirrors the haze (`viewRadiance`'s `pastGround`): off, the sky's march to the bit; on, run to the
//      slice past the sphere, a sample under it lit and filled as at the sphere, and the compute's slices held to it;
//   4. the two programs: their loops, what they share, what each binds, and the air's three other programs as they were (their text to a hash); the wiring of the camera's own
//      height, the run's by its own frame under node and the tables' by its one write; the probe's read-back handing both heights;
//   5. the size by quality: whole workgroups, the volumes made again by a menu's move alone, with the same programs;
//   6. a line a player kept that names the volume's old test numbers is taken with a word and moves nothing.
//   node tools/swg/tests/hazeFloor.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { F, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import { AirLights, DEPTH_FLOATS, PSI_FLOATS, buildDepthTable, buildPsiTable, lightTransmittance, psiAt, viewRadiance } from '../../../src/sky/air/airTwin.ts';
import { AIR, AIR_SIZES, AIR_UNITS, HAZE_REACH_M, HAZE_SIZES, HAZE_SUB, HAZE_TIER, makeAirFrame, setHazeTier, transmittanceUv, type HazeTier } from '../../../src/sky/air/airApi.ts';
import { AirRun } from '../../../src/sky/air/airRun.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { fitReply, fitSkyOf, pictureSampler, type FitRow } from '../../../src/sky/air/airFit.ts';
import { registerAirDials, skyAirArgument } from '../../../src/sky/air/airDials.ts';
import { skyDialSet } from '../../../src/sky/skyDials.ts';
import { TIER_NAMES } from '../../../src/ui/qualityTiers.ts';
import { groundPoint, hazeTexts, marchIn, marchProgram, twinSkyNumbers, type FloorMods, type MarchIn } from './hazeFloorCases.ts';
import { numbersHash, textHash } from './smallFixes1Cases.ts';
import { computeOf, fragmentOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const f2 = (x: number): string => x.toFixed(2);

/** Recorded from the code before the haze's march was mended: the twin's sky march (`119de8b`), and the texts the card is handed for the air's three other programs (`86138ed`). */
const BASE = {
  twinSky: '6295f3149aad8e1752080464b580b567728f608a8524912419460b2532574877',
  transmittance: 'ca1df9524bb9d75245d8f00b4fa56641e8fbb8e5ca00c7634c34f3d49d5d7d7e',
  multiScatter: '955e86e947a72049eaaafc580266eaf968464c7c659df264fb6b008d1221ef80',
  skyView: 'c1d21ce55c17606ec69d5ed62303fdc5ab3fc188e3038fb5cdef252ab87a3c2f',
};

const SRC = text('src/sky/air/airTables.ts');
const MODS: FloorMods = { worldRecord: worldRecord as Any, setVisibility: setVisibility as Any, F: F as unknown as Record<string, number>, AIR_UNITS, AIR_SIZES, HAZE_REACH_M, HAZE_SUB, viewRadiance: viewRadiance as Any, AirLights, buildDepthTable: buildDepthTable as Any, buildPsiTable: buildPsiTable as Any, DEPTH_FLOATS, PSI_FLOATS };
const rec = worldRecord('naboo');
setVisibility(rec, 40);
const R = rec[F.bottom];
const DEG = Math.PI / 180;

/** The march over a volume of a size, a camera at `heightM`, pitched and rolled. */
function program(src: string, size: MarchIn['size'], heightM: number, pitchDeg: number, rollDeg: number, single = false): { p: ReturnType<typeof marchProgram>; cam: ReturnType<typeof marchIn>['cam'] } {
  const m = marchIn(MODS, rec, size, heightM, pitchDeg, rollDeg, single);
  return { p: marchProgram(src, m.I), cam: m.cam };
}

/** The truth for a ground point: the twin's own march along the pixel's own ray from the true camera to its distance, past the sphere, fine. */
const noLights = new AirLights();
const tr = new Float64Array(3);
const lOut = new Float64Array(3);
const zeros = new Float64Array(Math.max(DEPTH_FLOATS, PSI_FLOATS));
function truth(camM: number, dir: [number, number, number], distanceM: number): number {
  viewRadiance(rec, zeros, zeros, R + camM / 1000, dir[0], dir[1], dir[2], noLights, 4000, distanceM / 1000, lOut, 0, tr, null, true);
  return 1 - (tr[0] + tr[1] + tr[2]) / 3;
}

/** The share of its haze (opacity) a ground point gets from the volume: the read against the truth. */
function share(size: MarchIn['size'], camM: number, groundM: number, dk: number, pitchDeg: number, rollDeg: number, yawDeg: number): { s: number; read: number; onScreen: boolean } {
  const { p, cam } = program(SRC, size, camM, pitchDeg, rollDeg);
  const g = groundPoint(cam.camera, R, camM, groundM, dk, yawDeg);
  const read = 1 - p.read(g.ndc[0], g.ndc[1], Math.min(g.distanceM, HAZE_REACH_M));
  return { s: read / truth(camM, g.dir, Math.min(g.distanceM, HAZE_REACH_M)), read, onScreen: g.onScreen };
}
const span = (a: number[]): [number, number] => [Math.min(...a), Math.max(...a)];

// ---------------------------------------------------------------- 1. the node model at the account's views
for (const tier of TIER_NAMES) {
  const size = HAZE_SIZES[tier];
  // The level camera over ground at +3 m (Keren's plains), by eye height and distance.
  let worst = 1;
  for (const camY of [2, 5, 9, 20, 50, 100, 200, 400]) {
    for (const dk of [1, 2, 5, 10, 20]) {
      const n = share(size, camY, 3, dk, 0, 0, 0);
      if (n.onScreen && Math.abs(n.s - 1) > Math.abs(worst - 1)) worst = n.s;
    }
  }
  // What is left at 20 km from a low eye (0.980 at Low) is the rows': the row over the horizon's ray climbs some 300 m by then into
  // thinner air, and the far ground is read half from it.
  ok(worst >= 0.975 && worst <= 1.01, `${tier}: level ground from 2 to 400 m up and 1 to 20 km off takes 0.975 to 1.01 of its haze (the furthest from 1: ${worst.toFixed(4)})`);
  // The tilt sweep: eye at 5 m, ground +3 m at 10 km, pitched 0 to -6 degrees in quarter degrees.
  const sweep: number[] = [];
  for (let pd = 0; pd >= -6; pd -= 0.25) {
    const s = share(size, 5, 3, 10, pd, 0, 0);
    if (s.onScreen) sweep.push(s.s);
  }
  const [nLo, nHi] = span(sweep);
  ok(sweep.length >= 20 && nHi - nLo < 0.02 && nLo >= 0.98, `${tier}: the far ground's haze holds as the camera is pitched (${nLo.toFixed(3)} to ${nHi.toFixed(3)} over ${sweep.length} pitches): no pumping`);
  // A banked view: 100 m up, rolled 15 degrees, ground at 10 km across the screen.
  const bank: number[] = [];
  for (let yaw = -40; yaw <= 40; yaw += 5) {
    const s = share(size, 100, 3, 10, 0, 15, yaw);
    if (s.onScreen) bank.push(s.s);
  }
  const [bLo, bHi] = span(bank);
  ok(bank.length >= 10 && bHi - bLo < 0.02, `${tier}: a banked view's horizon is even (100 m up, rolled 15 degrees: ${bLo.toFixed(3)} to ${bHi.toFixed(3)})`);
  // The northern sea at -210 m from Theed's side (eye 5 m), and from 60 m pitched 2 degrees down.
  let seaLeast = 9;
  let seaVsPlains = 0;
  for (const [camY, pd, dk] of [[5, 0, 3], [5, 0, 8], [5, 0, 16], [60, -2, 8], [30, -1, 8]] as const) {
    const n = share(size, camY, -210, dk, pd, 0, 0);
    seaLeast = Math.min(seaLeast, n.s);
    seaVsPlains = Math.max(seaVsPlains, Math.abs(n.read / share(size, camY, 3, dk, pd, 0, 0).read - 1));
  }
  ok(seaLeast >= 0.98 && seaVsPlains < 0.02, `${tier}: the sea at -210 m takes ${f2(seaLeast)} or more of its haze, the plains' at the same distance within ${(seaVsPlains * 100).toFixed(1)}%`);
  // A camera below 0: 2 m to 200 m over the sea (y -208 to -10), the sea at 2, 5 and 10 km, level.
  let underLeast = 9;
  let underVsPlains = 0;
  for (const over of [2, 50, 200]) {
    for (const dk of [2, 5, 10]) {
      const n = share(size, -210 + over, -210, dk, 0, 0, 0);
      if (!n.onScreen) continue;
      underLeast = Math.min(underLeast, n.s);
      // (The plains from an eye 5 m over them: under the datum the air is held at its density there.)
      underVsPlains = Math.max(underVsPlains, Math.abs(n.read / share(size, 5, 3, dk, 0, 0, 0).read - 1));
    }
  }
  ok(underLeast >= 0.98 && underVsPlains < 0.02, `${tier}: a camera below 0 over the sea sees ${f2(underLeast)} or more of the sea's haze, the plains' within ${(underVsPlains * 100).toFixed(1)}%`);
}

// ---------------------------------------------------------------- 2. a sample's height, as the card works it
{
  const CELLS = [[48, 0], [48, 20], [48, 26], [48, 27], [48, 28], [48, 40], [0, 27], [95, 30]] as const;
  const CAMERAS = [[5, 0, 0], [60, -4, 0], [3000, -20, 0], [150, 0, 10]] as const;
  const LINE = 'const h = clamp(hz.w.add(tm.mul(r.mul(d.y).mul(2).add(tm)).div(rr.add(r))), 0, airDeep).toVar(`${name}H`);';
  ok(SRC.split(LINE).length === 2, "the compute works a sample's height from the camera's own and what its ray climbed since");
  /** The march's heights in single floats off the true ones (the sample's place in doubles), the most of them in metres, and the most a height falls short of a rising ray's last. */
  const off = (src: string): { most: number; stairs: number } => {
    let most = 0;
    let stairs = 0;
    for (const [camM, pitch, roll] of CAMERAS) {
      const s = program(src, HAZE_SIZES.high, camM, pitch, roll, true).p;
      const d = program(SRC, HAZE_SIZES.high, camM, pitch, roll).p;
      for (const [ix, iy] of CELLS) {
        const a = s.trace(ix, iy);
        const b = d.trace(ix, iy);
        for (let i = 0; i < a.steps.length; i++) {
          // (The way's own rounding moves the place itself, a hair a kilometre: the height is held to the place the ray is at.)
          const tm = a.steps[i].tm;
          const dy = a.d[1];
          const true_ = Math.max(0, camM / 1000 + (tm * (2 * (R + camM / 1000) * dy + tm)) / (Math.hypot(a.d[0] * tm, R + camM / 1000 + dy * tm, a.d[2] * tm) + R + camM / 1000));
          most = Math.max(most, Math.abs(a.steps[i].h - true_) * 1000);
          if (i > 0 && b.steps[i].h > b.steps[i - 1].h && a.steps[i].h === a.steps[i - 1].h && b.steps[i].h - b.steps[i - 1].h > 1e-5) stairs++;
        }
      }
    }
    return { most, stairs };
  };
  const now = off(SRC);
  const fault = off(SRC.replace(LINE, () => 'const h = clamp(rr.sub(bottom), 0, airDeep).toVar(`${name}H`);'));
  ok(now.most < 0.02 && now.stairs === 0, `in single floats a sample's height is the true one within ${(now.most * 1000).toFixed(1)} mm, and rises with its ray at every step (four cameras to 3 km up, eight cells)`);
  ok(fault.most > 0.2 && fault.stairs > 0, `(the same height as a distance off the planet's middle less the planet's stands ${f2(fault.most)} m off and holds still over ${fault.stairs} steps of a rising ray)`);
  // The two slow tables' places by height against their own mappings, and in single floats against themselves in doubles.
  const P = program(SRC, HAZE_SIZES.high, 5, 0, 0).p;
  const Q = program(SRC, HAZE_SIZES.high, 5, 0, 0, true).p;
  const top = rec[F.top];
  let apart = 0;
  let single = 0;
  let shadow = true;
  const uv = [0, 0];
  for (const h of [0, 0.0004, 0.003, 0.05, 0.4, 1.9, 8, 30, 59]) {
    for (const mu of [-0.2, -0.05, -0.012, -0.001, 0, 0.001, 0.02, 0.3, 0.8, 1]) {
      const a = P.tablePlaces(h, mu);
      const b = Q.tablePlaces(h, mu);
      const r = R + h;
      const hit = mu < 0 && r * r * (mu * mu - 1) + R * R >= 0;
      if ((a.through === null) !== hit) shadow = false;
      if (b.through && a.through) single = Math.max(single, Math.abs(b.through[0] - a.through[0]) * AIR_SIZES.transmittance.width, Math.abs(b.through[1] - a.through[1]) * AIR_SIZES.transmittance.height);
      single = Math.max(single, Math.abs(b.round[0] - a.round[0]) * AIR_SIZES.multiScatter.width, Math.abs(b.round[1] - a.round[1]) * AIR_SIZES.multiScatter.height);
      if (!a.through) continue;
      transmittanceUv(r, mu, R, top, uv);
      apart = Math.max(apart, Math.abs(a.through[0] - uv[0]), Math.abs(a.through[1] - uv[1]), Math.abs(a.round[1] - (0.5 / 32 + (h / (top - R)) * (1 - 1 / 32))), Math.abs(a.round[0] - (0.5 / 32 + (mu * 0.5 + 0.5) * (1 - 1 / 32))));
    }
  }
  ok(apart < 1e-7 && shadow, `the transmittance and the multiple scattering are read by a height at the places their own mappings name (within ${apart.toExponential(1)} of the picture), in the planet's shadow where the ray meets it`);
  ok(single < 0.02, `and in single floats within ${single.toFixed(4)} of a texel of them`);
}

// ---------------------------------------------------------------- 3. the twin, where it mirrors the haze
const depth = new Float64Array(DEPTH_FLOATS);
buildDepthTable(rec, depth);
const psi = new Float64Array(PSI_FLOATS);
buildPsiTable(rec, depth, psi);
const lights = new AirLights();
function lightsAt(sunDeg: number): AirLights {
  lights.count = 1;
  lights.dir[0] = Math.cos(sunDeg * DEG);
  lights.dir[1] = Math.sin(sunDeg * DEG);
  lights.dir[2] = 0;
  lights.top[0] = lights.top[1] = lights.top[2] = 1;
  lights.live[0] = 1;
  return lights;
}
{
  // Off: the sky's own march, to a hash of its recorded numbers over rays up, level and into the ground.
  ok((await numbersHash(twinSkyNumbers(MODS))) === BASE.twinSky, "the twin's march without `pastGround` (the sky's) is as recorded, to a hash of its numbers: 63 rays, three suns, up, level and into the ground");
  // A sample under the sphere is lit as at the sphere: the readers' tables read there whatever the height under it.
  let same = true;
  const a = new Float64Array(3);
  const b = new Float64Array(3);
  for (const hm of [-0.001, -0.05, -0.21, -0.5]) {
    for (const mu of [-0.3, -0.01, 0, 0.01, 0.2, 0.7, 1]) {
      lightTransmittance(rec, depth, R + hm, mu, a, 0);
      lightTransmittance(rec, depth, R, mu, b, 0);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) same = false;
      psiAt(rec, psi, R + hm, mu, a, 0);
      psiAt(rec, psi, R, mu, b, 0);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) same = false;
    }
  }
  ok(same, "the twin's transmittance and multiple scattering under the sphere (1 m to 500 m under it) are the sphere's to the bit, the planet's shadow included (a light under the horizon there is in shadow at the sphere too)");
  // A ray wholly under the sphere adds light: lit as at the sphere, not in its shadow, the same from 1 m and from 200 m under.
  lightsAt(20);
  const L1 = new Float64Array(3);
  const L2 = new Float64Array(3);
  const T1 = new Float64Array(3);
  const T2 = new Float64Array(3);
  viewRadiance(rec, depth, psi, R - 0.001, 1, 0, 0, lights, 64, 3, L1, 0, T1, null, true);
  viewRadiance(rec, depth, psi, R - 0.2, 1, 0, 0, lights, 64, 3, L2, 0, T2, null, true);
  const rel = Math.abs(L1[1] - L2[1]) / L1[1];
  ok(L1[1] > 0 && rel < 1e-4 && Math.abs(T1[1] - T2[1]) < 1e-9, `a level ray 1 m and 200 m under the datum, the sun 20 degrees up, adds light (${L1[1].toExponential(3)}, ${L2[1].toExponential(3)}: ${(rel * 100).toFixed(4)}% apart) and the same share through, the medium held at the datum's`);
  // Past the sphere: the ray runs to its slice, and the sphere no longer ends it.
  viewRadiance(rec, depth, psi, R + 0.005, Math.cos(-2 * DEG), Math.sin(-2 * DEG), 0, lights, 64, 8, L1, 0, T1);
  viewRadiance(rec, depth, psi, R + 0.005, Math.cos(-2 * DEG), Math.sin(-2 * DEG), 0, lights, 64, 8, L2, 0, T2, null, true);
  ok(T1[1] > 0.97 && T2[1] < 0.8, `a ray from 5 m pitched 2 degrees down to 8 km: stopped at the sphere, as the sky's is, it lets ${f2(T1[1])} through, past it ${f2(T2[1])} (the haze to its own distance)`);
  // Past the sphere with no finite end (no caller hands one; the sky's own call passes Infinity without the flag): the march
  // ends where the sky's does, never a sum over an endless ray.
  let endless = true;
  for (const el of [30, 0, -2, -20]) {
    const dy = Math.sin(el * DEG);
    viewRadiance(rec, depth, psi, R + 0.005, Math.cos(el * DEG), dy, 0, lights, 64, Infinity, L1, 0, T1);
    viewRadiance(rec, depth, psi, R + 0.005, Math.cos(el * DEG), dy, 0, lights, 64, Infinity, L2, 0, T2, null, true);
    for (let c = 0; c < 3; c++) if (!Number.isFinite(L2[c]) || !Number.isFinite(T2[c]) || L2[c] !== L1[c] || T2[c] !== T1[c]) endless = false;
  }
  ok(endless, "the twin past the sphere handed no finite end ends where the sky's march does (finite, the sky's numbers to the bit, at 30, 0, -2 and -20 degrees)");
  // The compute's slices held to the twin's march past the sphere along the same cell's ray, slice by slice, at every size.
  for (const tier of TIER_NAMES) {
    const size = HAZE_SIZES[tier];
    const { p } = program(SRC, size, 5, -3, 0);
    const cell = [size.width >> 1, Math.floor(size.height * 0.42)] as const;
    const d = p.trace(cell[0], cell[1]).d as [number, number, number];
    const col: number[] = [];
    p.column(cell[0], cell[1], col);
    let worst = 0;
    for (let i = 0; i < col.length; i++) {
      const w = (i + 0.5) / col.length;
      worst = Math.max(worst, Math.abs(1 - col[i] - truth(5, d, w * w * HAZE_REACH_M)));
    }
    ok(d[1] < 0 && worst < 2e-3, `${tier}: the compute's ${col.length} slices along a cell's ray under the horizon hold to the twin's march past the sphere to each slice's end (opacity within ${worst.toExponential(1)}, a half float's step)`);
  }
}

// ---------------------------------------------------------------- 4. the program
const drawn: number[] = [];
const quietRenderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute: (n: Any) => void drawn.push(...n.map((one: Any) => one.count)) };
setHazeTier('high');
const tables = makeAirTables(quietRenderer as never, rec as never) as Any;
{
  const { light, body: sum } = hazeTexts(SRC);
  // The cases loop the slices and the steps themselves (node builds no `Loop`): the computes' loops' bounds held by text.
  const steps = "Loop({ start: 0, end: HAZE_SUB, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {";
  ok(sum.includes("Loop({ start: 0, end: int(hz.z), type: 'int', condition: '<' }, ({ i }: Any) => {") && sum.includes(steps) && light.includes(steps) && (light.match(/\bLoop\(/g) ?? []).length === 1, "the sum's loops run 0 to the slices and 0 to a slice's steps, as the cases loop them, and a cell's light over its own slice's steps alone");
  // Both march the same air: the ray, the slices, the samples, the medium and a step's share through are the same lines in each.
  const alike = ['const d = cellWay(ix, iy);', "const tm = from.add(dt.mul(float(k).add(0.5))).toVar('airHTm');", 'sigma } = airAlong(d, tm);', 'depth.addAssign(sigma.mul(dt));'];
  ok(alike.every((s) => light.includes(s) && sum.includes(s)) && light.includes('const { from, dt } = sliceSteps(iz);') && sum.includes('const { from, dt } = sliceSteps(i);'), "a cell's light and the sum down its column walk the same steps through the same air");
  ok(light.includes('L.div(max(depth, 1e-12))') && light.includes('gone.div(max(depth, 1e-12))') && light.includes('vec4(clamp(v.mul(storeK), -AIR_STORE_MOST, AIR_STORE_MOST), beside)') && /keep\(one, [^;]*, int\(iz\)\);/.test(light) && light.includes('keep(other, lit, int(iz).add(int(hz.z)));') && sum.includes('L.addAssign(Tr.mul(cell.rgb).mul(depth));') && sum.includes('gone.addAssign(Tr.mul(less).mul(depth));'), "a cell keeps its light for each unit of its optical depth, and the sum gives the depth back: a thin cell's light on a dark night keeps its bits");
  ok(light.includes('const place = { offset: sunCam.xyz.add(d.mul(hm)), height: sunCam.w.add(d.y.mul(hm)), air: { tall } };') && light.includes('const told = sunReach(place);') && light.includes('sunReach(place, null, 2).solid') && (light.match(/sunReach\(/g) ?? []).length === 2 && !sum.includes('sunReach(') && light.lastIndexOf('sunReach(') < light.indexOf('If(') && [...(light + sum).matchAll(/\bIf\(([^,]*),/g)].map((m) => m[1]).join() === 'murky,here.thick.greaterThan(0),murky,pages.greaterThan(2.5),murky,murky', "a cell's step asks about each sun at its own place before anything branches, the sum asks nothing, and the branches in either are the murk's and, once a cell, the one that keeps a second sun's page");
  const bound = (n: Any): string[] => [...computeOf(n).matchAll(/var \w+ : (texture_\w+<[^>]*>);/g)].map((m) => m[1]).sort();
  ok(bound(tables.hazeLight).join() === 'texture_2d<f32>,texture_2d<f32>,texture_2d<f32>,texture_2d<f32>,texture_2d<f32>,texture_2d_array<u32>,texture_3d<f32>,texture_storage_3d<rgba16float, write>' && bound(tables.hazeSum).join() === 'texture_3d<f32>,texture_storage_2d<rgba16float, write>,texture_storage_3d<rgba16float, write>', "the light reads the two slow tables, the murk's two pictures and its patches' one, the clouds' shade and the land's and writes the cells; the sum reads the cells alone and writes the volume and the flat picture of what the shade keeps out");
  // The sky's own marches keep the sphere and the held height.
  ok(SRC.includes("const r = bottom.add(max(heightKm, 0.001)).toVar('airSvR');") && SRC.includes('const len = min(rayLength(r, d.y), maxT);') && SRC.includes("const len = rayLength(r, d.y).toVar('airMsLen');") && SRC.includes('const camR = (): Any => bottom.add(max(heightKm, 0.001));') && SRC.includes("const len = toTop(r, mu).toVar('airTLen');"), "the sky view, the multiple scattering, the transmittance and the readers' camera keep the sphere and the 1 m hold");
  // The tables' one write of the camera's own height, beside the held one in `writeFrame` (which both of `frame`'s paths run before the compute).
  const wf0 = SRC.indexOf('  private writeFrame(): void {');
  const writeFrame = wf0 < 0 ? '' : SRC.slice(wf0, SRC.indexOf('\n  }\n', wf0));
  const writes = (SRC.match(/uHaze\.w\s*=(?!=)/g) ?? []).length;
  ok(writeFrame.includes('this.uView.set(f.heightKm > 0.001 ? f.heightKm : 0.001, f.overcast,') && writeFrame.includes('this.uHaze.w = f.trueHeightKm;') && writes === 1, `the tables write the held height for the sky and the camera's own for the haze side by side in \`writeFrame\`, the latter its one write (${writes})`);
  const run = text('src/sky/air/airRun.ts');
  ok(run.includes('const heightKm = hKm > 0.001 ? hKm : 0.001;') && run.includes('f.heightKm = heightKm;') && run.includes('f.trueHeightKm = hKm;') && (run.match(/trueHeightKm\s*=(?!=)/g) ?? []).length === 1, "the run hands the frame both: the held height (the twin's, the sky's) and the camera's own, its one write");
  // And run: the run's own frame under node, the camera stood below the datum, at it and over it (a write over the line is caught).
  {
    const PLAIN: FitRow[] = [
      { name: 'global', weatherIndex: 0, ramp: null, fog: { enabled: true, min: 0.005, max: 0.002 }, gradientSky: null },
      { name: 'global', weatherIndex: 4, ramp: null, fog: { enabled: true, min: 0.043, max: 0.043 }, gradientSky: null },
    ];
    const air = new AirRun('naboo', { sunElevationDegrees: 60, blocks: PLAIN }, (f) => f);
    (air as unknown as { fitAsked: number }).fitAsked = 1;
    (air as unknown as { take(r: unknown): void }).take(fitReply({ id: 1, sky: fitSkyOf('naboo', 60, PLAIN), visibilityKm: 40, gradients: {} }, pictureSampler(new Map())));
    const e = (40 * Math.PI) / 180;
    const sunDir = new THREE.Vector3(Math.cos(e) * 0.6, Math.sin(e), Math.cos(e) * 0.8);
    const day = { sunDir, moonDir: sunDir.clone().negate(), isDay: true };
    const weights = new Float64Array(4);
    weights[0] = 1;
    const mix = { mixLength: 1, mixBlock: (i: number) => (i < 1 ? PLAIN[0] : null), mixWeights: weights };
    const lit = () => ({ ambient: new THREE.Color(0.3, 0.3, 0.3), ambientScale: 1, shadow: new THREE.Color(), main: new THREE.Color(1, 0.9, 0.8), mainScale: 1.2, fill: new THREE.Color(0.2, 0.2, 0.2), fillScale: 0.5, bounce: new THREE.Color(0.1, 0.1, 0.1), bounceScale: 0.7, fog: new THREE.Color(0.7, 0.6, 0.5), fogDensity: 0.004, clear: new THREE.Color(0.5, 0.5, 0.6) });
    const seen: string[] = [];
    let wired = true;
    for (const hM of [-150, -0.4, 0, 0.6, 21.5, 400]) {
      air.heightM = hM;
      air.overcast = 0;
      air.frame(day as Any, mix as Any, lit() as Any);
      const want = hM / 1000;
      const held = want > 0.001 ? want : 0.001;
      if (AIR.frame.trueHeightKm !== want || AIR.frame.heightKm !== held) wired = false;
      seen.push(`${hM} m: ${AIR.frame.trueHeightKm} km, held ${AIR.frame.heightKm}`);
    }
    air.dispose();
    ok(wired, `the run's own frame hands the frame the camera's own height beside the held one (${seen.join('; ')})`);
  }
  // The probe's read-back hands what the march started from, so a probe holding the volume to the twin marches from the true height past the sphere.
  ok(SRC.includes('trueHeightKm: this.uHaze.w,') && /async readHaze\(\): Promise<\{[^}]*trueHeightKm: number;/.test(SRC), "the haze probe's read-back (`readHaze`) hands the camera's own height beside the held height");
  const fr = makeAirFrame();
  ok(fr.trueHeightKm === 0.5 && fr.heightKm === 0.5, "the frame's own height starts as a fraction (a field that will hold a fraction starts as one)");
  // The air's three other programs, as the card is handed them.
  for (const [name, mesh] of [['transmittance', tables.tMesh], ['multiScatter', tables.msMesh], ['skyView', tables.svMesh]] as const) ok((await textHash(fragmentOf(mesh))) === BASE[name], `the ${name} program's text is as recorded, to a hash of it`);
}

// ---------------------------------------------------------------- 5. the size by quality
{
  ok(TIER_NAMES.every((t) => HAZE_SIZES[t] !== undefined) && Object.keys(HAZE_SIZES).length === TIER_NAMES.length, "the volume has a size for each of the quality slider's tiers, and no other");
  const cells = (t: HazeTier): number => HAZE_SIZES[t].width * HAZE_SIZES[t].height * HAZE_SIZES[t].depth;
  ok(TIER_NAMES.every((t) => (HAZE_SIZES[t].width * HAZE_SIZES[t].height) % 64 === 0), 'each is whole workgroups of 64 columns (no thread outside the volume)');
  ok(TIER_NAMES.every((t, i) => i === 0 || cells(t) >= cells(TIER_NAMES[i - 1])) && cells('high') > cells('medium') && cells('ultra') > cells('high'), 'none coarser than the one before, and High and Ultra each finer');
  // A cell wider than it is high lets a far hill's murk breathe as the camera turns: the widest is Medium's, on a screen of 16 by 9.
  ok(TIER_NAMES.every((t) => HAZE_SIZES[t].width >= 64 && Math.abs(HAZE_SIZES[t].width / HAZE_SIZES[t].height - 16 / 9) < 1e-9), "each has the screen's own shape and at least 64 columns, Low too");
  // The tables' own frame, over a renderer that draws nothing: what the compute runs, reads and writes at each tier.
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  camera.updateMatrixWorld(true);
  tables.frame(camera);
  const both = (): string => computeOf(tables.hazeLight) + computeOf(tables.hazeSum);
  const before = both();
  const first = tables.volumeNow;
  ok(first.image.width === 96 && first.image.height === 54 && first.image.depth === 64 && drawn.at(-2) === 96 * 54 * 64 && drawn.at(-1) === 96 * 54, 'made at the tier that stood when the air began (High: 96 by 54 columns, 64 slices), a thread a cell and then a thread a column');
  tables.frame(camera);
  ok(tables.volumeNow === first, 'and kept while the quality stands');
  /** What the three pictures take on the card, as they were made, half floats of four: millions of bytes. */
  const taken = new Map<HazeTier, number>();
  for (const t of ['ultra', 'low', 'medium', 'high', 'low'] as const) {
    setHazeTier(t);
    tables.frame(camera);
    const s = HAZE_SIZES[t];
    const v = tables.volumeNow;
    const u = tables.u.haze;
    const said = tables.report().haze;
    taken.set(t, [v, tables.u.cells, tables.u.flat].reduce((sum, p) => sum + p.image.width * p.image.height * (p.image.depth ?? 1) * 8, 0) / 1e6);
    ok(HAZE_TIER.name === t && v.image.width === s.width && v.image.height === s.height && v.image.depth === s.depth && tables.u.cells.image.width === s.width && tables.u.cells.image.height === s.height && tables.u.cells.image.depth === s.depth * 2 && tables.u.flat.image.width === s.width && tables.u.flat.image.height === s.height && drawn.at(-2) === s.width * s.height * s.depth && drawn.at(-1) === s.width * s.height && u.x === s.width && u.y === s.height && u.z === s.depth && said.quality === t && said.depth === s.depth, `a move to ${t}: the volume, its cells' light and what is kept out of them ${s.width} by ${s.height} by ${s.depth}, the flat picture, the computes' numbers, cells and columns with them, and the report says so`);
  }
  const api = text('src/sky/air/airApi.ts');
  // Each size's line in the source, and the memory told in the note over it.
  const told = (t: HazeTier): string => /(?:^|\s)([\d.]+) MB\.$/.exec(api.slice(0, api.indexOf(`\n  ${t}: {`)))?.[1] ?? 'none';
  ok(taken.get('high')! > 0 && taken.get('high')! < 12 && TIER_NAMES.every((t) => told(t) === String(Number(taken.get(t)!.toFixed(1)))), `the three pictures together take ${TIER_NAMES.map((t) => `${told(t)} MB at ${t}`).join(', ')} on the card, as the sizes' own notes say, and High's are under 12`);
  ok(both() === before, "the haze's two programs are the same text at every size: a move of the quality makes no program");
  const m = text('src/main.ts');
  ok(/standAtQuality\(tierNearest\(S, screenScale\(\)\), S\);\s+\/\/[^\n]*\s+setHazeTier\(QUALITY_NOW\.name\);/.test(m) && (m.match(/setHazeTier\(/g) ?? []).length === 2 && m.slice(m.indexOf('  private applyQualityTier('), m.indexOf('  private async tierCurtain(')).includes('    setHazeTier(tier);'), "the game sets it at the start, from the settings as they stand, and where the quality slider is moved, and nowhere else");
}

// ---------------------------------------------------------------- 6. a kept line that names the old test numbers
{
  const kept = skyAirArgument({ haze: { grid: 2, depth: 64, sub: 2, blur: 1 } });
  ok(kept.length === 1 && kept[0].startsWith('haze: gone') && HAZE_TIER.name === 'low', `a line a player kept that still names them is taken with one word (${kept[0]}), and moves nothing`);
  const both = skyAirArgument({ haze: { oldFloor: 1 }, tatooine: { bogus: 1 } });
  ok(both.length === 2 && both[0] === kept[0] && /bogus/.test(both[1]), "the worlds' dials beside them are read as ever");
  registerAirDials();
  ok(!skyDialSet().groups.some((g) => g.dials.some((d) => d.key.startsWith('air.haze.'))), "and the sky's sliders hold none of them");
}

console.log(`\nhazeFloor: ${checks} checks passed`);
