// The haze floor (19 December; the brief A:\swg3js\port\pass3-design\haze-talk\FLOOR.md, the cause in `account.md` beside it):
// the haze volume's march no longer stops at the planet's sphere at world y 0, and takes the camera's own height. The game's
// own code under node:
//   1. the node model of the march (`hazeFloorCases.ts`: the compute's own lines, run): at the account's views the far ground's
//      haze goes from about half to all of it, the tilt sweep stops pumping, a banked view's horizon is even, the sea below 0
//      seen from Theed and a camera below 0 take the plains' haze at the same distance;
//   2. the comparison switch on is the code before the change to the bit: the march's every number, in doubles and in single
//      floats, held to a hash of the same cases over the code before (`BASE`, recorded from a pristine archive);
//   3. the twin follows where it mirrors the haze (`viewRadiance`'s `pastGround`): off, the sky's march to the bit as before; on,
//      run to the slice past the sphere, a sample under it lit and filled as at the sphere, and the compute's slices held to it;
//   4. the program text: the compute's three choices on the switch and its loops' bounds, everything else of the graphs as
//      before (its code to a hash), the sky's own marches keep the sphere and the held height, every light a sample takes
//      clamped at the sphere by its reader; the wiring of the camera's own height, the run's by its own frame under node and
//      the tables' by its one write; the probe's read-back handing both heights and the switch;
//   5. the switch: off to start, its range, the console's form, its slider beside the haze tests, its words.
//   node tools/swg/tests/hazeFloor.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { F, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import { AirLights, DEPTH_FLOATS, PSI_FLOATS, buildDepthTable, buildPsiTable, lightTransmittance, psiAt, viewRadiance } from '../../../src/sky/air/airTwin.ts';
import { AIR, AIR_UNITS, HAZE_REACH_M, makeAirFrame } from '../../../src/sky/air/airApi.ts';
import { AirRun } from '../../../src/sky/air/airRun.ts';
import { fitReply, fitSkyOf, pictureSampler, type FitRow } from '../../../src/sky/air/airFit.ts';
import { HAZE_TEST, HAZE_TEST_RANGE, HAZE_TEST_STATE, hazeTestAtStart, hazeTestInto, hazeTestWords, tuneHazeTest } from '../../../src/sky/air/hazeTest.ts';
import { hazeFloorGroup, hazeTestGroup, registerAirDials, skyAirArgument } from '../../../src/sky/air/airDials.ts';
import { skyDialSet } from '../../../src/sky/skyDials.ts';
import { groundPoint, graphsOutsideHaze, hazeTexts, marchIn, marchProgram, traceNumbers, twinSkyNumbers, type FloorMods } from './hazeFloorCases.ts';
import { codeOf, numbersHash, textHash } from './smallFixes1Cases.ts';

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

/**
 * The code before the change (`119de8b` with the haze volume's resize fix, `haze-final.patch`), its numbers recorded by running
 * these cases over a pristine archive of it (`A:\swg3js\port\scratch\haze-floor\maker\record-base.mts`, its log beside it):
 * the march's trace in doubles and in single floats, the twin's sky march, and the graphs' code but the haze compute's.
 */
const BASE = {
  traceDouble: 'f0024c8c18bbbdbb16bc426f6a1c19c4545a8541aba2351f3bb6cb330cfe800e',
  traceSingle: '16c3b07756a1e158bea82bdb5696debf8fa04c6f23bb2ae0b44691aa64362daf',
  twinSky: '6295f3149aad8e1752080464b580b567728f608a8524912419460b2532574877',
  graphsCode: '6f1f228ee70f87bad177967840fc017e66ade37ce158727eada7309a351d118d',
};

const SRC = text('src/sky/air/airTables.ts');
const MODS: FloorMods = { worldRecord: worldRecord as Any, setVisibility: setVisibility as Any, F: F as unknown as Record<string, number>, AIR_UNITS, HAZE_REACH_M, hazeTestInto: hazeTestInto as Any, viewRadiance: viewRadiance as Any, AirLights, buildDepthTable: buildDepthTable as Any, buildPsiTable: buildPsiTable as Any, DEPTH_FLOATS, PSI_FLOATS };
const rec = worldRecord('naboo');
setVisibility(rec, 40);
const R = rec[F.bottom];

/** The march as the dials have it now (the switch put as asked), a camera at `heightM`, pitched and rolled. */
function program(src: string, heightM: number, pitchDeg: number, rollDeg: number, oldFloor: number, single = false): { p: ReturnType<typeof marchProgram>; cam: ReturnType<typeof marchIn>['cam'] } {
  const m = marchIn(MODS, rec, heightM, pitchDeg, rollDeg, oldFloor, single);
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
function share(src: string, camM: number, groundM: number, dk: number, pitchDeg: number, rollDeg: number, yawDeg: number, oldFloor: number): { s: number; read: number; truth: number; onScreen: boolean } {
  const { p, cam } = program(src, camM, pitchDeg, rollDeg, oldFloor);
  const g = groundPoint(cam.camera, R, camM, groundM, dk, yawDeg);
  const read = 1 - p.read(g.ndc[0], g.ndc[1], Math.min(g.distanceM, HAZE_REACH_M));
  const t = truth(camM, g.dir, Math.min(g.distanceM, HAZE_REACH_M));
  return { s: read / t, read, truth: t, onScreen: g.onScreen };
}

// ---------------------------------------------------------------- 1. the node model at the account's views
{
  const p0 = program(SRC, 5, 0, 0, 0).p;
  ok(p0.floorLines, "the compute holds the floor's lift and its switch (the cases run the source's own lines)");
  // The level camera over ground at +3 m (Keren's plains), by eye height and distance.
  const rows: string[] = [];
  let worstFix = 1;
  let worstOld = 9;
  let bestOld = -9;
  for (const camY of [2, 5, 9, 20, 50, 100, 200, 400]) {
    const row: string[] = [];
    for (const dk of [1, 2, 5, 10, 20]) {
      const o = share(SRC, camY, 3, dk, 0, 0, 0, 1);
      const n = share(SRC, camY, 3, dk, 0, 0, 0, 0);
      if (!n.onScreen) continue;
      row.push(`${dk} km ${f2(o.s)}->${n.s.toFixed(3)}`);
      if (Math.abs(n.s - 1) > Math.abs(worstFix - 1)) worstFix = n.s;
      if (camY <= 9 && dk >= 5) {
        worstOld = Math.min(worstOld, o.s);
        bestOld = Math.max(bestOld, o.s);
      }
    }
    rows.push(`eye ${camY} m: ${row.join(', ')}`);
  }
  console.log(`     level camera, ground +3 m, share of its haze, old floor -> fix:\n       ${rows.join('\n       ')}`);
  ok(worstOld < 0.6 && bestOld < 0.7, `with the old floor, far low ground from eye height takes about half its haze (${f2(worstOld)} to ${f2(bestOld)} from 2 to 9 m up, 5 to 20 km off: the account's 0.45 to 0.60)`);
  const hill = share(SRC, 5, 3, 10, 0, 0, 0, 0);
  const hillOld = share(SRC, 5, 3, 10, 0, 0, 0, 1);
  ok(hillOld.s < 0.5 && hill.s >= 0.98, `the account's hill foot 10 km off from an eye 5 m up: ${hillOld.s.toFixed(3)} of its haze with the old floor, ${hill.s.toFixed(3)} with the fix`);
  // What is left at 20 km from a low eye (0.980 there) is the rows', not the floor's: the row over the horizon's ray climbs some
  // 300 m by then into thinner air, and the far ground is read half from it; the volume's height across the view is Pass 4's.
  ok(worstFix >= 0.975 && worstFix <= 1.01, `with the fix, every case from 2 to 400 m up and 1 to 20 km off takes 0.975 to 1.01 of its haze (the furthest from 1: ${worstFix.toFixed(4)}, at 20 km from a low eye)`);
  // The tilt sweep: eye at 5 m, ground +3 m at 10 km, pitched 0 to -6 degrees in quarter degrees.
  const sweep = (old: number): number[] => {
    const out: number[] = [];
    for (let pd = 0; pd >= -6; pd -= 0.25) {
      const s = share(SRC, 5, 3, 10, pd, 0, 0, old);
      if (s.onScreen) out.push(s.s);
    }
    return out;
  };
  const so = sweep(1);
  const sn = sweep(0);
  const span = (a: number[]): [number, number] => [Math.min(...a), Math.max(...a)];
  const [oLo, oHi] = span(so);
  const [nLo, nHi] = span(sn);
  console.log(`     tilt sweep (0 to -6 degrees, quarter steps): old ${so.map(f2).join(' ')}\n                                                  fix ${sn.map(f2).join(' ')}`);
  ok(so.length >= 20 && oHi - oLo > 0.5, `with the old floor the far ground's haze pumps with the pitch (${f2(oLo)} to ${f2(oHi)} over the sweep: the account's 0.24 to 0.95)`);
  ok(sn.length === so.length && nHi - nLo < 0.02 && nLo >= 0.98, `with the fix it holds (${f2(nLo)} to ${f2(nHi)} over the same ${sn.length} pitches): no pumping`);
  // A banked view: 100 m up, rolled 15 degrees, ground at 10 km across the screen.
  const bank = (old: number): number[] => {
    const out: number[] = [];
    for (let yaw = -40; yaw <= 40; yaw += 5) {
      const s = share(SRC, 100, 3, 10, 0, 15, yaw, old);
      if (s.onScreen) out.push(s.s);
    }
    return out;
  };
  const bo = bank(1);
  const bn = bank(0);
  ok(bo.length >= 10 && Math.max(...bo) - Math.min(...bo) > 0.15 && Math.max(...bn) - Math.min(...bn) < 0.02, `a banked view (100 m up, rolled 15 degrees): the old floor's stripes along the horizon (${f2(Math.min(...bo))} to ${f2(Math.max(...bo))}) are gone (${f2(Math.min(...bn))} to ${f2(Math.max(...bn))})`);
  // The northern sea at -210 m from Theed's side (eye 5 m), and from 60 m pitched 2 degrees down.
  const sea: string[] = [];
  let seaOldMost = 0;
  let seaFixLeast = 9;
  let seaVsPlains = 0;
  for (const [camY, pd, dk] of [[5, 0, 3], [5, 0, 8], [5, 0, 16], [60, -2, 8], [30, -1, 8]] as const) {
    const o = share(SRC, camY, -210, dk, pd, 0, 0, 1);
    const n = share(SRC, camY, -210, dk, pd, 0, 0, 0);
    const plains = share(SRC, camY, 3, dk, pd, 0, 0, 0);
    sea.push(`eye ${camY} m, ${dk} km: ${f2(o.s)}->${f2(n.s)} (opacity ${f2(n.read)}, the plains' ${f2(plains.read)})`);
    seaOldMost = Math.max(seaOldMost, camY === 5 ? o.s : 0);
    seaFixLeast = Math.min(seaFixLeast, n.s);
    seaVsPlains = Math.max(seaVsPlains, Math.abs(n.read / plains.read - 1));
  }
  console.log(`     the sea at -210 m, share old -> fix:\n       ${sea.join('\n       ')}`);
  ok(seaOldMost < 0.2, `with the old floor the sea from Theed's height takes at most ${f2(seaOldMost)} of its haze (the account's 0.03 to 0.12)`);
  ok(seaFixLeast >= 0.98 && seaVsPlains < 0.02, `with the fix the sea takes ${f2(seaFixLeast)} or more of its haze, and its haze is the plains' at the same distance within ${(seaVsPlains * 100).toFixed(1)}%`);
  // A camera below 0: 2 m to 200 m over the sea (y -208 to -10), the sea at 2, 5 and 10 km, level.
  const under: string[] = [];
  let underOldMost = 0;
  let underFixLeast = 9;
  let underVsPlains = 0;
  for (const over of [2, 50, 200]) {
    for (const dk of [2, 5, 10]) {
      const camY = -210 + over;
      const o = share(SRC, camY, -210, dk, 0, 0, 0, 1);
      const n = share(SRC, camY, -210, dk, 0, 0, 0, 0);
      // (The plains from an eye 5 m over them: under the datum the air is held at its density there, the brief's question 1.)
      const plains = share(SRC, 5, 3, dk, 0, 0, 0, 0);
      if (!n.onScreen) continue;
      under.push(`${over} m over, ${dk} km: ${f2(o.s)}->${f2(n.s)}`);
      underOldMost = Math.max(underOldMost, o.s);
      underFixLeast = Math.min(underFixLeast, n.s);
      underVsPlains = Math.max(underVsPlains, Math.abs(n.read / plains.read - 1));
    }
  }
  console.log(`     a camera below 0 over the sea, share old -> fix: ${under.join(', ')}`);
  ok(underOldMost < 0.5 && underFixLeast >= 0.98 && underVsPlains < 0.02, `a camera below 0 over the sea: the old floor gave the sea at most ${f2(underOldMost)} of its haze; the fix ${f2(underFixLeast)} or more, the haze of Keren's plains from eye height at the same distance within ${(underVsPlains * 100).toFixed(1)}%`);
}

// ---------------------------------------------------------------- 2. the switch on: the code before the change, to the bit
{
  // The cases a record runs (and the code before ran): three cameras, a row of cells down the middle column and a few across, each
  // cell's whole trace (its ray, radius and cut, and every step's end, length, middle, radius and what gets through).
  const traceOf = (src: string, oldFloor: number, single: boolean): Promise<string> => numbersHash(traceNumbers(src, MODS, oldFloor, single));
  const d = await traceOf(SRC, 1, false);
  const s = await traceOf(SRC, 1, true);
  console.log(`     the switch on: doubles ${d}, singles ${s}`);
  if (BASE.traceDouble) {
    ok(d === BASE.traceDouble, "the switch on: every number of the march in doubles is the code before the change's, to a hash of it (three cameras, 33 cells, every step)");
    ok(s === BASE.traceSingle, 'and in single floats, each operation rounded as the card rounds it');
  }
  const n = await traceOf(SRC, 0, false);
  ok(n !== d, 'the switch off (the fix) marches otherwise');
}

// ---------------------------------------------------------------- 3. the twin, where it mirrors the haze
const depth = new Float64Array(DEPTH_FLOATS);
buildDepthTable(rec, depth);
const psi = new Float64Array(PSI_FLOATS);
buildPsiTable(rec, depth, psi);
const lights = new AirLights();
const DEG = Math.PI / 180;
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
  // Off: the sky's own march as before, to a hash of the code before's numbers over rays up, level and into the ground.
  const h = await numbersHash(twinSkyNumbers(MODS));
  console.log(`     the twin's sky march: ${h}`);
  if (BASE.twinSky) ok(h === BASE.twinSky, "the twin's march without `pastGround` (the sky's) is the code before's to a hash of its numbers: 63 rays, three suns, up, level and into the ground");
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
  ok(T1[1] > 0.97 && T2[1] < 0.8, `a ray from 5 m pitched 2 degrees down to 8 km: stopped at the sphere it lets ${f2(T1[1])} through (the old floor), past it ${f2(T2[1])} (the haze to its own distance)`);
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
  // The compute's slices held to the twin's march past the sphere along the same cell's ray, slice by slice.
  const { p } = program(SRC, 5, -3, 0, 0);
  const tr2 = p.trace(16, 13);
  const d0: [number, number, number] = [tr2[0], tr2[1], tr2[2]];
  const col: number[] = [];
  p.column(16, 13, col);
  let worst = 0;
  for (let i = 0; i < col.length; i++) {
    const w = (i + 0.5) / col.length;
    const t = truth(5, d0, w * w * HAZE_REACH_M);
    worst = Math.max(worst, Math.abs(1 - col[i] - t));
  }
  ok(worst < 2e-3, `the compute's 32 slices along a cell's ray under the horizon hold to the twin's march past the sphere to each slice's end (opacity within ${worst.toExponential(1)}, a half float's step)`);
}

// ---------------------------------------------------------------- 4. the program text
{
  const hz = hazeTexts(SRC).body;
  ok(hz.includes("const r = select(hzStep.w.greaterThan(0.5), bottom.add(max(heightKm, 0.001)), bottom.add(hzFoot.z)).toVar('airHzR');"), "the compute's camera: the held height on the switch, the camera's own (`hzFoot.z`) off");
  ok(hz.includes("const len = select(hzStep.w.greaterThan(0.5), rayLength(r, d.y), float(reachKm)).toVar('airHzLen');") && hz.includes("const slice = min(w.mul(w).mul(reachKm), len).toVar('airHzSlice');"), "the compute's cut: the sphere's on the switch, the reach off, so every slice runs to its own w² · reach");
  ok(hz.includes('p.mulAssign(select(hzStep.w.greaterThan(0.5), float(1), max(bottom.div(p.length()), 1)));') && hz.indexOf('p.mulAssign(') < hz.indexOf("toVar('airHR')") && hz.indexOf("toVar('airHP')") < hz.indexOf('p.mulAssign('), 'a sample under the sphere taken at the sphere straight over it, before its radius is read (its medium and every light take that radius); scaled by 1 on the switch');
  ok((hz.match(/hzStep\.w\.greaterThan\(0\.5\)/g) ?? []).length === 3 && !/\bIf\(hzStep\.w/.test(hz), "the switch is three choices on one number every thread reads alike (three `select`s, which three writes as branches every thread takes the same way; no TSL `If` of its own): no program and no key moves with it");
  // The cases loop the slices and the sub-steps themselves (node builds no `Loop`): the compute's two loops' bounds held by text.
  ok(hz.includes("Loop({ start: 0, end: int(slices), type: 'int', condition: '<' }, ({ i }: Any) => {") && hz.includes("Loop({ start: 0, end: int(sub), type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {") && hz.includes('const slices = hzGrid.z;') && hz.includes('const sub = hzGrid.w;'), "the compute's loops run 0 to the slices and 0 to the sub-steps, as the cases loop them");
  // Every light a sample takes reads its height clamped at the sphere by its own reader, so the lift needs no second rule.
  ok(SRC.includes('const rr = clamp(r, bottom, top);') && SRC.includes('unitToTexel(clamp(r.sub(bottom).div(top.sub(bottom)), 0, 1), MH)') && SRC.includes('const smokeAt = (h: Any): Any => max(float(0), float(1).sub(abs(max(h, 0).sub(smokeC)).div(smokeW)));') && SRC.includes('const hh = max(h, 0);\n    const cR = rayH.mul('), "the transmittance's and the multiple scattering's reads clamp the height at the sphere, the smoke and the glow from below hold it at nought");
  // The sky's own marches keep the sphere and the held height.
  ok(SRC.includes("const r = bottom.add(max(heightKm, 0.001)).toVar('airSvR');") && SRC.includes('const len = min(rayLength(r, d.y), maxT);') && SRC.includes("const len = rayLength(r, d.y).toVar('airMsLen');") && SRC.includes('const camR = (): Any => bottom.add(max(heightKm, 0.001));') && SRC.includes("const len = toTop(r, mu).toVar('airTLen');"), "the sky view, the multiple scattering, the transmittance and the readers' camera keep the sphere and the 1 m hold");
  // The tables' one write of the camera's own height, beside the held one in `writeFrame` (which both of `frame`'s paths run
  // before the compute), so no later write can stand over it; and the switch's with the haze's tests.
  const lfSrc = SRC.replace(/\r\n/g, '\n');
  const wf0 = lfSrc.indexOf('  private writeFrame(): void {');
  const writeFrame = wf0 < 0 ? '' : lfSrc.slice(wf0, lfSrc.indexOf('\n  }\n', wf0));
  const footWrites = (SRC.match(/uHazeFoot\.z\s*=(?!=)/g) ?? []).length;
  ok(writeFrame.includes('this.uView.set(f.heightKm > 0.001 ? f.heightKm : 0.001, f.overcast,') && writeFrame.includes('this.uHazeFoot.z = f.trueHeightKm;') && footWrites === 1 && SRC.includes('this.uHazeStep.set(n.stepX, n.stepY, n.blur, n.oldFloor);'), "the tables write the held height for the sky and the camera's own for the haze side by side in `writeFrame`, the latter its one write (" + footWrites + '), the switch with the haze\'s tests');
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
  // The probe's read-back hands what the march started from and read (its camera's own height and the switch), so a probe
  // holding the volume to the twin marches from the true height past the sphere unless the switch is on.
  ok(SRC.includes('trueHeightKm: this.uHazeFoot.z,') && SRC.includes('oldFloor: this.uHazeStep.w,') && /async readHaze\(\): Promise<\{[^}]*trueHeightKm: number; oldFloor: number;/.test(SRC), "the haze probe's read-back (`readHaze`) hands the camera's own height and the switch beside the held height");
  const fr = makeAirFrame();
  ok(fr.trueHeightKm === 0.5 && fr.heightKm === 0.5, "the frame's own height starts as a fraction (a field that will hold a fraction starts as one)");
  // Everything of the graphs but the haze compute is the code before's (its code with the comments out).
  const gh = await textHash(codeOf(graphsOutsideHaze(SRC)));
  console.log(`     the graphs' code but the haze compute's: ${gh}`);
  if (BASE.graphsCode) ok(gh === BASE.graphsCode, "every graph but the haze compute (the transmittance, the multiple scattering, the sky view, the readers, the probe's) is the code before's to the byte, its comments out");
}

// ---------------------------------------------------------------- 5. the switch
{
  ok(HAZE_TEST.oldFloor === 0 && HAZE_TEST_RANGE.oldFloor[0] === 0 && HAZE_TEST_RANGE.oldFloor[1] === 1 && hazeTestAtStart(), 'the switch starts off (the fix in force), 0 or 1');
  const n = { cols: 0, rows: 0, slices: 0, sub: 0, stepX: 0, stepY: 0, blur: 0, oldFloor: 0.5 };
  hazeTestInto(n);
  ok(n.oldFloor === 0, 'off, the compute reads 0');
  const v0 = HAZE_TEST_STATE.version;
  const said = skyAirArgument({ haze: { oldFloor: 1 } });
  hazeTestInto(n);
  ok(said.length === 0 && HAZE_TEST.oldFloor === 1 && n.oldFloor === 1 && HAZE_TEST_STATE.version === v0 + 1 && hazeTestAtStart(), "`sky({ air: { haze: { oldFloor: 1 } } })` brings back the old floor (the tables read the dials again), the volume's size untouched (the probe still reads it)");
  const w = hazeTestWords();
  ok(w.oldFloor === 1 && /^the old floor/.test(String(w.floor)), `the tables' report says so (${w.floor})`);
  ok(tuneHazeTest({ oldFloor: 7 }).some((s) => /held to 1/.test(s)) && HAZE_TEST.oldFloor === 1 && tuneHazeTest({ oldFloor: 0 }).length === 0 && HAZE_TEST.oldFloor === 0 && /^the fix/.test(String(hazeTestWords().floor)), 'held to its range, and back to 0 (the fix, as the report says)');
  const g = hazeFloorGroup();
  const dl = g.dials[0] as Any;
  ok(g.dials.length === 1 && dl.key === 'air.haze.oldFloor' && dl.kind === 'number' && dl.min === 0 && dl.max === 1 && dl.step === 1 && dl.unit === '' && dl.get() === 0 && dl.label === 'Old haze floor' && dl.note.length > 40 && dl.text(1) === 'on: the old floor' && dl.text(0) === 'off (the fix)', "its slider: the key the copied line writes (`sky({ air: { haze: { oldFloor } } })`), 0 or 1, a label, a note, its value in words");
  dl.set(1);
  ok(HAZE_TEST.oldFloor === 1, 'the slider sets it through the console\'s own setter');
  dl.set(0);
  registerAirDials();
  const set = skyDialSet();
  const titles = set.groups.map((x) => x.title);
  const at = titles.indexOf(hazeTestGroup().title);
  ok(at >= 0 && titles[at + 1] === g.title && set.shipped.get('air.haze.oldFloor') === 0, "in the sky's sliders right after the haze volume's tests, its shipped value 0 (what Reset puts back; the undo steps through it as any dial's)");
}

console.log(`\nhazeFloor: ${checks} checks passed`);
