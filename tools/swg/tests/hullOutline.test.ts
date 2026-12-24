// A hull's simple outline, made and read (tools/swg/hullshapes.mjs, src/vehicles/hullShapes.ts): the wrap, the fewest parts that
// stand near enough to a model's plating, the file beside the packs and what `status` says of it, the parts of a vehicle put
// together, and the lookups that must pass over an outline they can find. Everything here is boxes of our own.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { strikeSweep, type Striker } from '../../../src/combat/sweep.ts';
import { FITTINGS, hullShapesNote, markShapes, setHullShapes, shellOf, solidParts, type HullShape, type SolidPart } from '../../../src/vehicles/hullShapes.ts';
import { HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, PART_CORNERS, depthIn, packShell, unpackShell, wrapOf, type Wrap } from '../../../src/vehicles/hullWrap.ts';
import { buildHybrid } from '../../../src/vehicles/podHybrid.ts';
import { hangAttachments } from '../../../src/vehicles/shipAssembly.ts';
import { GAP, fewerTris, gapsIn, placesRound, shellRound } from '../hullgaps.mjs';
import { FIT, SIMPLER, fitOf, flownRound, hullFiles, hullShapesWant, joinedTo, makeHullShapes, offBy, outlineOf, platingOf, pointsOver, shipSide, simplerOf } from '../hullshapes.mjs';
import { TRIM, trimOf } from '../hulltrim.mjs';
import { madeUpPod } from './podFixtures.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (rel: string): string => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
await Physics.create();

/** A box's triangles, nine numbers each, cut fine enough that points on its faces are corners too. */
function box(x: number, y: number, z: number, w: number, h: number, d: number): number[] {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3).translate(x, y, z).toNonIndexed();
  return Array.from(g.getAttribute('position').array);
}
const sides = (p: ArrayLike<number>): number[] => [0, 1, 2].map((k) => {
  const c = Array.from(p).filter((_, i) => i % 3 === k);
  return Math.max(...c) - Math.min(...c);
});

// ---- 1: the wrap ----------------------------------------------------------------------------------
{
  const cube = wrapOf(box(1, 2, 3, 2, 4, 6), 0.001)!;
  ok(cube.corners.length === 24 && depthIn(cube, 1, 2, 3) > 0.99 && depthIn(cube, 2.5, 2, 3) < -0.49, '1: a box is wrapped by its eight corners, and a point is told in or out of it');
  const ball = Array.from(new THREE.SphereGeometry(5, 40, 30).getAttribute('position').array);
  const round = wrapOf(ball, 0.001)!;
  ok(round.corners.length / 3 === PART_CORNERS && sides(round.corners).every((s) => s > 9.5), `1: a round thing gets ${PART_CORNERS} corners at the most, and keeps its size`);
  const plate = wrapOf([0, 0, 0, 4, 0, 0, 4, 0, 3, 0, 0, 3], 0.001);
  ok(!!plate && RAPIER.ColliderDesc.convexHull(Float32Array.from(plate.corners)) !== null, '1: a flat plate is given a little thickness, so the engine takes it');
  ok(wrapOf([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0], 0.001) === null, '1: points along a line have no wrap');
}

// ---- 2: the fewest parts that are near enough -----------------------------------------------------
{
  const one = outlineOf(RAPIER, Float32Array.from(box(0, 0, 0, 3, 2, 8)), 0.24)!;
  ok(one.wraps.length === 1 && offBy(one.fit) < 0.05, '2: a box is one part');
  const guns = Float32Array.from([...box(-3, 0, 0, 0.4, 0.4, 4), ...box(3, 0, 0, 0.4, 0.4, 4)]);
  const two = outlineOf(RAPIER, guns, 0.3)!;
  ok(two.wraps.length === 2 && offBy(two.fit) <= 0.3, '2: two guns apart are two parts, not one sheet between them');
  const plating = platingOf(RAPIER, guns);
  const sheet = fitOf([wrapOf(guns, 0.01)!], plating, pointsOver(guns, 800));
  ok(sheet[1] < 0.3 && sheet[3] > 1 && offBy(sheet) > 0.3, '2: though every point of the guns is near the face of that sheet: how far the sheet stands from the guns is what says no');
  plating.free();
  // Two long pods held apart by a bar: something to fly between them.
  const gate = Float32Array.from([...box(-5, 0, 0, 2, 2, 12), ...box(5, 0, 0, 2, 2, 12), ...box(0, 0, -5, 8, 1, 1)]);
  const three = outlineOf(RAPIER, gate, 0.36)!;
  ok(offBy(three.fit) <= 0.36 && three.wraps.length <= 6 && !three.wraps.some((w: { planes: Float64Array }) => depthIn(w as never, 0, 0, 3) > 0), `2: a hull with a gap in it keeps the gap (${three.wraps.length} parts)`);
  const held = outlineOf(RAPIER, gate, 0.001, 2)!;
  ok(held.wraps.length <= 2, '2: and never more parts than it is allowed, near enough or not');
}

// ---- 2a: fewer parts than the fit asks, for what catches on walls ---------------------------------
{
  const inAny = (wraps: Wrap[], x: number, y: number, z: number): boolean => wraps.some((w) => depthIn(w, x, y, z) > 1e-6);
  const over = (wraps: Wrap[]): number[] => sides(wraps.flatMap((w) => [...w.corners]));
  // A fighter with a panel either side of its ball: a corner goes in between a panel and the ball, and stays there.
  const fighter = Float32Array.from([...box(0, 0, 0, 2, 2, 2), ...box(-3, 0, 0, 0.2, 6, 5), ...box(3, 0, 0, 0.2, 6, 5), ...box(0, 0, 0, 6, 0.4, 0.4)]);
  const fits = outlineOf(RAPIER, fighter, 0.2)!.wraps as Wrap[];
  const held = outlineOf(RAPIER, fighter, 0.2, FIT.parts, 1)!;
  ok(fits.length > 2 && !inAny(fits, 2, 2, 0) && held.wraps.length === 1 && inAny(held.wraps, 2, 2, 0), `2a: a fighter's panels stand apart in its ${fits.length} parts, and held to one the notch between them is shut`);
  ok(over(held.wraps).every((s, k) => Math.abs(s / [6.2, 6, 5][k] - 1) < 0.01), '2a: and it is still as wide, as high and as long as it was');
  ok(offBy(held.fit) > offBy(outlineOf(RAPIER, fighter, 0.2)!.fit), '2a: how far the shut one stands from the plating is said as it is');

  // A wedge in slices with a tower on its rear: what it is held to is the wedge and the tower, not the tower and the deck behind it.
  const slices = [0, 1, 2, 3, 4, 5].map((i) => [...box(0, 0, i * 10, 10 + i * 12, 4 + i * 2, 10)]);
  const tower = box(0, 14, 50, 8, 12, 6);
  const pieces = [...slices, tower].map((p) => wrapOf(p, 0)!);
  const pair = joinedTo(pieces, 2) as Wrap[];
  ok(pair.length === 2 && inAny(pair, 0, 19, 50) && !inAny(pair, 20, 12, 50) && [...slices, tower].flat().every((_, i, all) => i % 3 !== 0 || pair.some((w) => depthIn(w, all[i], all[i + 1], all[i + 2]) > -1e-4)), '2a: a wedge with a tower held to two is the wedge and the tower, every corner of both inside');

  ok(simplerOf('ships/tie_fighter.glb') === 1 && simplerOf('ships/kse_firespray_body.glb') === 'whole' && simplerOf('ships/ywing_body.glb') === undefined, "2a: the table is asked by a model's name, and a model it does not name keeps its fit");
  // What each line is worth, from flying a vehicle that wears the models at walls: runs stuck and runs that met one with the parts
  // the fit asks, and the same as the table has it. (Of a part made in two builds one was flown.) A new line is flown first.
  const FLOWN: Record<string, readonly [number, number, number, number]> = {
    'ships/tie_fighter ships/tie_fighter_in': [32, 406, 11, 409],
    'ships/tie_fighter_modified': [20, 403, 6, 407],
    'ships/tie_interceptor': [55, 417, 13, 404],
    'ships/tie_interceptor_imperial_guard': [56, 414, 17, 401],
    'ships/tie_defender': [93, 415, 27, 403],
    'ships/tie_aggressor': [25, 403, 9, 405],
    'ships/tie_bomber_b': [19, 401, 7, 402],
    'ships/vwing_wing_top ships/vwing_wing_bottom': [85, 419, 31, 419],
    'ships/snowspeeder_ship': [35, 400, 19, 414],
    'ships/arc170_body': [66, 404, 33, 412],
    'ships/a_havoc_nyms': [61, 405, 25, 406],
    'ships/twing_engine_01 ships/twing_engine_02': [87, 409, 42, 410],
    'ships/naboo_engine_s01 ships/naboo_engine_s02': [25, 398, 12, 398],
    'ships/probe_droid_pod': [151, 420, 30, 420],
    'ships/hutt_transport': [35, 386, 18, 386],
    'ships/ykl37r ships/ykl37r_engine_s01 ships/ykl37r_engine_s02': [41, 356, 24, 359],
    'ships/ykl37r_npc': [40, 351, 24, 362],
    'ships/vt49': [51, 372, 30, 387],
    'ships/vt49_npc': [50, 372, 33, 389],
    'gallery/enclosed_military_vehicle': [52, 416, 24, 416],
    'gallery/swamp_speeder': [188, 426, 149, 426],
    'gallery/mechno_chair': [143, 432, 110, 432],
    'gallery/pv_ma3_mark_2_vehicle': [194, 404, 169, 405],
    'ships/kse_firespray_body': [131, 383, 51, 387],
    'ships/z95_body': [49, 385, 26, 391],
    'ships/hutt_fighter_heavy_body_s01': [51, 378, 22, 378],
    'ships/hutt_fighter_heavy_body_s03': [47, 369, 27, 374],
    'ships/black_sun_fighter_light_body_s02': [48, 389, 27, 399],
    'ships/black_sun_fighter_heavy_body_s01': [26, 384, 13, 386],
    'ships/black_sun_fighter_heavy_body_s02': [47, 388, 24, 390],
    'ships/kessel_mine_turret_main_s01': [87, 396, 14, 402],
  };
  /** Freed in five more of a hundred runs, or in three where that is a third of all that stuck, to a tenth of a run. */
  const worthIt = ([stuck, met, stuckNow, metNow]: readonly number[]): boolean => {
    const was = (100 * stuck) / met;
    const freed = Math.round(10 * (was - (100 * stuckNow) / metNow)) / 10;
    return freed >= 5 || (freed >= 3 && freed >= was / 3);
  };
  // The YT-2400, Grievous's starship, and, with the fewest parts that shut no gap, the yacht and the two Black Sun transports.
  const short = [[39, 379, 30, 381], [20, 397, 10, 397], [50, 346, 38, 358], [64, 362, 46, 361], [66, 361, 57, 362]];
  ok(!short.some(worthIt), `2a: by the rule for a line ${short.length} that came near it keep the parts their fit asks`);
  const flown = new Map(Object.entries(FLOWN).flatMap(([names, runs]) => names.split(' ').map((n) => [`${n}.glb`, runs] as const)));
  const named = SIMPLER.flatMap((g: { files: object }) => Object.keys(g.files)) as string[];
  const idle = named.filter((n) => !worthIt(flown.get(n) ?? [0, 1, 0, 1]));
  ok(idle.length === 0, `2a: each of the table's ${named.length} models freed a vehicle more often than chance does${idle.length ? `, but for ${idle.join(', ')}` : ''}`);
  ok(new Set(named).size === named.length && SIMPLER.every((g: { why: string; files: object }) => g.why.length > 20 && Object.values(g.files).every((n) => n === 'whole' || (Number.isInteger(n) && n >= 1))), '2a: and is there once, with a reason');
}

// ---- 2a2: no part fills a gap a fighter flies into ---------------------------------------------------
{
  const inAny = (wraps: Wrap[], x: number, y: number, z: number): boolean => wraps.some((w) => depthIn(w, x, y, z) > 1e-6);
  /** How deep a fighter can still get into some wraps of a hull, metres, by the converter's own rule. */
  const fills = (tris: ArrayLike<number>, wraps: Wrap[], near: number): number => {
    const plating = platingOf(RAPIER, Float32Array.from(tris));
    const all = wrapOf(tris, 0)!;
    const b = [0, 1, 2].map((k) => Array.from(tris).filter((_, i) => i % 3 === k));
    const deep = gapsIn(plating, { min: b.map((c) => Math.min(...c)), max: b.map((c) => Math.max(...c)) }, all, near * FIT.empty).deepest(wraps);
    plating.free();
    return deep;
  };
  // A shuttle: a body, and under it two wings standing down, fourteen metres apart.
  const shuttle = Float32Array.from([...box(0, 0, 0, 5, 4, 18), ...box(0, -1, 0, 14, 0.6, 9), ...box(-7, -8, 0, 0.6, 14, 9), ...box(7, -8, 0, 0.6, 14, 9)]);
  const near = 18 * FIT.share;
  const asked = outlineOf(RAPIER, shuttle, near, FIT.parts, 1)!;
  const was = joinedTo(asked.wraps, 1) as Wrap[];
  ok(fills(shuttle, was, near) > 4 && inAny(was, 0, -9, 0), `2a: one wrap round a shuttle fills the room between its two lower wings (a fighter ${fills(shuttle, was, near).toFixed(1)} m deep in it)`);
  ok(asked.fills === 0 && flownRound(asked) && fills(shuttle, asked.wraps, near) === 0 && !inAny(asked.wraps, 0, -9, 0) && inAny(asked.wraps, 7, -8, 0) && inAny(asked.wraps, 0, 0, 0), `2a: so, held to one, it still gets the ${asked.wraps.length} that keep it open, wings and body solid`);
  ok(asked.wraps.length > 1 && Array.from({ length: asked.wraps.length - 2 }, (_, i) => i + 2).every((n) => !flownRound({ fit: [0, 0, 0, 0], fills: fills(shuttle, joinedTo(outlineOf(RAPIER, shuttle, near)!.wraps, n), near) })), '2a: and no fewer would');
  ok((outlineOf(RAPIER, shuttle, near, FIT.parts, 1, true)!.wraps as Wrap[]).length === 1, '2a: hung on a hull, where the hull itself may stand between, the same model is not asked about gaps');
  // The same shuttle a third the size: nothing flies between wings four metres apart, and one part does.
  const small = shuttle.map((x) => x / 3);
  ok(outlineOf(RAPIER, small, near / 3, FIT.parts, 1)!.wraps.length === 1, '2a: a gap too narrow for a fighter is no gap');

  // Where the ball can get: not into a hall with no door, nor by a door narrower than it is; by a wide one it can.
  const reached = (door: number): boolean => {
    const walls = [...box(0, 15, 0, 32, 1, 32), ...box(0, -15, 0, 32, 1, 32), ...box(-15.5, 0, 0, 1, 30, 32), ...box(15.5, 0, 0, 1, 30, 32), ...box(0, 0, -15.5, 32, 30, 1)];
    const side = (32 - door) / 2;
    if (door) walls.push(...box(-(door + side) / 2, 0, 15.5, side, 30, 1), ...box((door + side) / 2, 0, 15.5, side, 30, 1));
    else walls.push(...box(0, 0, 15.5, 32, 30, 1));
    const plating = platingOf(RAPIER, Float32Array.from(walls));
    const { open, n, at } = placesRound(plating, { min: [-16, -15.5, -16], max: [16, 15.5, 16] });
    plating.free();
    const near = (k: number): number => Array.from({ length: n[k] }, (_, i) => i).reduce((best, i) => (Math.abs(at(i, k)) < Math.abs(at(best, k)) ? i : best), 0);
    return open[(near(0) * n[1] + near(1)) * n[2] + near(2)] === 2;
  };
  ok(!reached(0) && !reached(2 * GAP.ball - 1) && reached(2 * GAP.ball + 3), '2a: a hall with no door, or one narrower than a fighter, is no place a fighter gets to; one with a wide door is');
}

// ---- 2a3: the shell of a hull no number of parts keeps open ---------------------------------------------
{
  // A station: a round hall two hundred metres wide with one open end. Few flat parts cannot follow its wall.
  const station = Float32Array.from(new THREE.LatheGeometry([[0, -100], [130, -100], [130, 100], [100, 100], [100, -70], [0, -70]].map(([x, y]) => new THREE.Vector2(x, y)), 48).toNonIndexed().getAttribute('position').array);
  const b = { min: [-130, -100, -130], max: [130, 100, 130] };
  const plating = platingOf(RAPIER, station);
  const gaps = gapsIn(plating, b, wrapOf(station, 0)!, 2);
  ok(gaps.deepest([wrapOf(station, 0)!]) > 90, "2a: one wrap round a station fills its docking hall");
  const shell = shellRound(plating, b);
  const edges = new Map<string, number>();
  let room = 0;
  for (let t = 0; t < shell.tris.length; t += 3) {
    const c = [0, 1, 2].map((k) => shell.tris[t + k]);
    for (let e = 0; e < 3; e++) edges.set(`${c[e]} ${c[(e + 1) % 3]}`, (edges.get(`${c[e]} ${c[(e + 1) % 3]}`) ?? 0) + 1);
    const [p, q, r] = c.map((v) => new THREE.Vector3().fromArray(shell.points, v * 3));
    room += p.dot(q.cross(r)) / 6;
  }
  const closed = (e: Map<string, number>): boolean => [...e].every(([k, n]) => n === 1 && e.get(k.split(' ').reverse().join(' ')) === 1);
  const real = Math.PI * (130 * 130 * 200 - 100 * 100 * 170);
  ok(closed(edges) && Math.abs(room / real - 1) < 0.05, `2a: its shell is one closed surface, outward side out, that shuts in what the station does and not its hall (${shell.tris.length / 3} triangles)`);
  const corners = shell.tris.flatMap((c: number) => [shell.points[c * 3], shell.points[c * 3 + 1], shell.points[c * 3 + 2]]);
  const face = pointsOver(corners, 3000);
  const off: number[] = [];
  for (let i = 0; i < face.length; i += 3) off.push(plating.away(face[i], face[i + 1], face[i + 2]));
  off.sort((x, y) => x - y);
  ok(off[Math.floor(off.length * 0.9)] < FIT.close[0] && off[off.length - 1] < FIT.close[1], `2a: and it stands close by the plating (nine in ten of it within ${off[Math.floor(off.length * 0.9)].toFixed(2)} m, the worst ${off[off.length - 1].toFixed(2)})`);
  const back = unpackShell(packShell(shell));
  ok(back.tris.length === shell.tris.length && back.tris.every((c, i) => c === shell.tris[i]) && back.points.every((x, i) => Math.abs(x - shell.points[i]) < 130 / 32767), '2a: written down and read back it is the same, to the step it is written in');
  // Thinned harder it is of fewer triangles still, and no less closed.
  const fewer = fewerTris(shell.points, Int32Array.from(shell.tris), 4);
  const e2 = new Map<string, number>();
  for (let t = 0; t < fewer.tris.length; t += 3) for (let e = 0; e < 3; e++) { const k = `${fewer.tris[t + e]} ${fewer.tris[t + ((e + 1) % 3)]}`; e2.set(k, (e2.get(k) ?? 0) + 1); }
  ok(fewer.tris.length < shell.tris.length && closed(e2), `2a: drawn with fewer triangles (${fewer.tris.length / 3}) it stays closed`);
  plating.free();
}

// ---- 2b: what is too small for an outline ---------------------------------------------------------
{
  /** Which of some pieces the trim takes, a letter for each: `x` all of it, `-` none, `?` some. */
  const taken = (side: number, ...pieces: number[][]): string => {
    const { gone } = trimOf(Float32Array.from(pieces.flat()), side);
    let at = 0;
    return pieces.map((p) => {
      const own = gone.subarray(at, (at += p.length / 9));
      return own.every((g) => g === 1) ? 'x' : own.every((g) => g === 0) ? '-' : '?';
    }).join('');
  };
  const hull = box(0, 0, 0, 3, 2, 10);
  ok(taken(10, hull, box(0, 1.8, 0, 0.08, 1.6, 0.08), box(1, 0, 5.9, 0.08, 0.08, 2)) === '-xx', '2b: a mast on the roof and a gun barrel at the nose are too small for an outline');
  ok(taken(10, hull, box(0, 1.8, 0, 0.08, 1.6, 0.08), box(0, 2.7, 0, 0.3, 0.3, 0.3)) === '-xx', "2b: and a mast's lamp goes with the mast");
  ok(taken(10, hull, box(4, 0, 0, 5, 0.05, 2), box(0, 2, -4, 0.05, 2, 1.5)) === '---', '2b: a wing and a fin are thin one way only, and stay');
  ok(taken(10, hull, box(0, 1.03, 0, 0.1, 0.06, 6)) === '--', "2b: a rail lying along the roof stays the hull's");
  const spike = Array.from(new THREE.ConeGeometry(0.5, 5, 12, 10).toNonIndexed().getAttribute('position').array);
  ok(taken(10, spike) === '-', '2b: a tapering nose stays to its tip');
  // One piece, turned as on a lathe: a drum with its barrel grown out of it, from three metres up.
  const drum = Array.from(new THREE.LatheGeometry([[0.45, -3], [0.45, 3], [0.04, 3], [0.04, 6]].map(([x, y]) => new THREE.Vector2(x, y)), 12).toNonIndexed().getAttribute('position').array);
  const drawn = trimOf(Float32Array.from(drum), 10).gone;
  ok(drawn.every((g: number, t: number) => g === Number([1, 4, 7].every((k) => drum[t * 9 + k] > 2.9) && [1, 4, 7].some((k) => drum[t * 9 + k] > 3.1))), '2b: of a drum and barrel all in one piece the barrel goes and the drum stays');

  // A speeder bike: vanes held out ahead on two arms as thin as a barrel. With the vanes gone the arms hold nothing, and go.
  const bike = box(0, 0, 0, 0.6, 0.6, 2.2);
  const arms = [-0.2, 0.2].map((x) => box(x, 0, 1.6, 0.03, 0.03, 1));
  const vanes = [-0.2, 0.2].map((x) => box(x, 0, 2.3, 0.02, 0.3, 0.42));
  ok(taken(4, bike, ...arms, ...vanes) === '-----', "2b: a speeder bike's vanes stay, and the arms that hold them");
  ok(taken(4, bike, ...arms) === '-xx', '2b: the same arms with nothing on them are trimmed');

  // A pod: two engines and a cockpit tied by cables. The cables go, and nothing is left between the three.
  const engines = [-2, 2].map((x) => box(x, 0, 2, 1.4, 1.4, 7));
  const cockpit = box(0, 0.5, -8, 1.6, 1.2, 3);
  const cables = [-1, 1].map((x) => {
    const g = new THREE.BoxGeometry(0.06, 0.06, 6.2, 1, 1, 12).rotateY(x * 0.24).translate(x * 1.3, 0.2, -4).toNonIndexed();
    return Array.from(g.getAttribute('position').array);
  });
  ok(taken(15, ...engines, cockpit, ...cables) === '---xx', "2b: a pod's cables hold nothing up, and go");
  const pod = Float32Array.from([...engines, cockpit, ...cables].flat());
  const { gone } = trimOf(pod, 15);
  const apart = outlineOf(RAPIER, pod.filter((_, i) => !gone[Math.floor(i / 9)]), 0.45)!;
  ok(apart.wraps.length === 3 && !apart.wraps.some((w: { planes: Float64Array }) => depthIn(w as never, 0, 0, 2) > 0 || depthIn(w as never, 1, 0.2, -4) > 0), '2b: so its engines and its cockpit are three parts with nothing between them');

  // Small beside the vehicle, but not small to whoever flies into it.
  const station = box(0, 0, 0, 300, 100, 900);
  ok(taken(900, station, box(0, 100, 0, 1.5, 100, 1.5), box(0, 100, 200, 6, 100, 6)) === '-x-' && TRIM.most === 5, "2b: a station's mast of a metre and a half goes, its spire of six metres stays");
}

// ---- 3: a vehicle put together --------------------------------------------------------------------
const mesh = (w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
  m.position.set(x, y, z);
  return m;
};
/** A hull with a wing on a pivot, an engine and a lamp, each a model of its own. */
function ship(): THREE.Object3D {
  const model = new THREE.Group();
  model.add(mesh(3, 2, 10));
  markShapes(model, 'assets-private/ships/hull.glb');
  const hang = (file: string, m: THREE.Mesh, on: THREE.Object3D): THREE.Object3D => {
    const g = new THREE.Group();
    g.add(m);
    g.userData.attachment = 0;
    markShapes(g, file);
    on.add(g);
    return g;
  };
  const pivot = new THREE.Object3D();
  pivot.userData.wingPivot = true;
  pivot.position.set(1.5, 0, 0);
  model.add(pivot);
  hang('ships/wing.glb', mesh(5, 0.2, 3, 2.5), pivot);
  hang('ships/engine.glb', mesh(1, 1, 2, -2, 0, -5), model);
  hang('ships/lamp.glb', mesh(0.2, 0.2, 0.2, 0, 0.905, 0), model);
  return model;
}
const corners = (w: number, h: number, d: number, x = 0, y = 0, z = 0): number[] => Array.from(wrapOf(box(x, y, z, w, h, d), 0.001)!.corners);
const entry = (...parts: number[][]): { bytes: number; parts: number[][] } => ({ bytes: 1, parts });
/** A part's corners in the vehicle's own frame. */
const placed = (p: SolidPart, model: THREE.Object3D): number[] => {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const out: number[] = [];
  for (let i = 0; i < p.points.length; i += 3) out.push(...v.fromArray(p.points, i).applyMatrix4(p.frame.matrixWorld).toArray());
  return out;
};
{
  setHullShapes(null);
  const m = ship();
  const bare = solidParts(m);
  ok(bare.length === 2 && bare.filter((p) => p.moving).length === 1, '3: with no shapes file a hull is one wrap and its wing another');
  const armed = ship();
  const gun = new THREE.Group();
  // Two barrels, one high on one side and one low on the other: a wrap round both is as thick as a turret.
  gun.add(mesh(0.2, 0.2, 4, -0.8, 0.8, 6.5), mesh(0.2, 0.2, 4, 0.8, -0.8, 6.5));
  Object.assign(gun.userData, { attachment: 'component', slot: 'weapon_0' });
  markShapes(gun, 'ships/gun.glb');
  armed.add(gun);
  ok(sides(solidParts(armed).flatMap((p) => placed(p, armed))).every((s, k) => Math.abs(s - sides(bare.flatMap((p) => placed(p, m)))[k]) < 1e-6), '3: and a pair of guns is in neither, as with a file');
  ok(hullShapesNote.models === 0 && hullShapesNote.why === 'no file', '3: and the reader knows why');
  const barrel = new THREE.Group();
  barrel.add(new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 3, 40, 3), new THREE.MeshBasicMaterial()));
  const once = wrapOf(barrel.children.flatMap((c) => Array.from((c as THREE.Mesh).geometry.getAttribute('position').array)), 0.01)!;
  const alone = solidParts(barrel);
  ok(alone.length === 1 && alone[0].points.length === once.corners.length && alone[0].points.every((x, i) => Math.abs(x - once.corners[i]) < 1e-5), '3: a hull of one wrap is that wrap, point for point, and is not wrapped again');

  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(corners(3, 2, 5, 0, 0, 2.5), corners(3, 2, 5, 0, 0, -2.5)), 'ships/wing.glb': entry(corners(5, 0.2, 3, 2.5)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(corners(0.2, 0.2, 0.2, 0, 0.905, 0)) } });
  const parts = solidParts(m);
  ok(hullShapesNote.models === 4 && parts.length === 4, "3: with the file each model's own parts are used, and a lamp far smaller than the ship gets none");
  const wing = parts.filter((p) => p.moving);
  ok(wing.length === 1 && sides(placed(wing[0], m)).every((s, k) => Math.abs(s - [5, 0.2, 3][k]) < 0.01), '3: the wing is the one part that moves');
  const all = parts.flatMap((p) => placed(p, m));
  const whole = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).toArray();
  ok(sides(all).every((s, k) => Math.abs(s / whole[k] - 1) <= FITTINGS.reach + 0.06), '3: the outline is as long, as wide and as high as the ship');
  (m.children.find((c) => c.userData.wingPivot) as THREE.Object3D).rotation.z = 1;
  ok(sides(placed(wing[0], m))[1] > 3, '3: turned on its pivot, the wing takes its part with it');

  // What is too small for a part of its own is asked of the whole thing hung there, and of an engine less strictly than of a box.
  const withThing = (slot: string, thick: number, ...halves: number[][]): number => {
    const m = ship();
    const g = new THREE.Group();
    for (const [z, d] of halves) g.add(mesh(thick, thick, d, -1.8, 0.5, z));
    Object.assign(g.userData, { attachment: 'component', slot });
    markShapes(g, 'ships/thing.glb');
    m.add(g);
    setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(corners(3, 2, 10)), 'ships/wing.glb': entry(corners(5, 0.2, 3, 2.5)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(), 'ships/thing.glb': entry(...halves.map(([z, d]) => corners(thick, thick, d, -1.8, 0.5, z))) } });
    return solidParts(m).length - 3;
  };
  ok(withThing('cargo_hold', 0.2, [0, 0.8]) === 0 && withThing('booster', 0.2, [0, 0.8]) === 1, '3: a short box hung on the hull gets no part of its own, a booster as short does');
  ok(withThing('cargo_hold', 0.2, [-0.5, 1], [0.5, 1]) === 2 && withThing('booster', 0.2, [0, 0.3]) === 0, '3: a long one made of two short halves gets both, and a booster of a thirtieth of the ship none');
  ok(withThing('weapon_0', 0.2, [3, 7]) === 0 && withThing('cargo_hold', 0.2, [3, 7]) === 1, '3: a gun gets no part, however long it is and though it reaches past the nose');
  ok(withThing('weapon_0', 1.4, [0, 2]) === 1, '3: but a turret as thick as an eighth of the ship does');

  // A dish on its arm, both small beside the ship and the dish standing well off the hull: no plate is left alone in the air.
  const radar = ship();
  const dish = new THREE.Group();
  dish.add(mesh(0.2, 1, 0.2, 0, 1.5, 0), mesh(1, 0.2, 1, 0, 2.1, 0));
  dish.userData.attachment = 'component';
  markShapes(dish, 'ships/dish.glb');
  radar.add(dish);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(corners(3, 2, 10)), 'ships/wing.glb': entry(corners(5, 0.2, 3, 2.5)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(), 'ships/dish.glb': entry(corners(0.2, 1, 0.2, 0, 1.5, 0), corners(1, 0.2, 1, 0, 2.1, 0)) } });
  ok(solidParts(radar).length === 3 && sides(solidParts(radar).flatMap((p) => placed(p, radar)))[1] < 2.01, '3: a small dish on an arm gets no part, though it stands higher than all the rest');

  // A hull the file calls whole: what hangs on it is shut in one wrap with it, and what rides the wing in the wing's.
  const shut = (whole?: boolean): Record<string, HullShape> => ({ 'ships/hull.glb': { ...entry(corners(3, 2, 5, 0, 0, 2.5), corners(3, 2, 5, 0, 0, -2.5)), whole }, 'ships/wing.glb': entry(corners(2.5, 0.2, 3, 1.25), corners(2.5, 0.2, 3, 3.75)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(corners(0.2, 0.2, 0.2, 0, 0.905, 0)) });
  const both = [true, undefined].map((s) => {
    setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: shut(s) });
    const it = ship();
    return { it, parts: solidParts(it) };
  });
  const [one, asFits] = both.map(({ it, parts }) => parts.flatMap((p) => placed(p, it)));
  ok(both[0].parts.length === 2 && both[1].parts.length === 5 && both[0].parts.filter((p) => p.moving && p.frame.userData.wingPivot).length === 1, '3: a hull called whole is one part and its wing another, however many the file has for them');
  ok(sides(one).every((s, k) => Math.abs(s - sides(asFits)[k]) < 1e-3), '3: together they are as long, as wide and as high as the parts were');
  const still = both[0].parts.find((p) => !p.moving)!;
  ok(depthIn(wrapOf(placed(still, both[0].it), 0)!, -2, 0, -3.5) > 0, '3: and the notch between the hull and its engine is shut');
  const engineSaysSo = shut();
  engineSaysSo['ships/engine.glb'].whole = true;
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: engineSaysSo });
  ok(solidParts(ship()).length === 5, "3: it is the hull's own file that says so, never one of a thing hung on it");

  // A shell is in the hull's own entry, and stands beside its few parts, not in place of them.
  const cube = { points: [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], tris: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
  const shelled = shut();
  shelled['ships/hull.glb'].shell = packShell(cube);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: shelled });
  const read = shellOf(ship());
  ok(!!read && read.tris.length === 36 && read.points.every((x, i) => Math.abs(x - cube.points[i]) < 1e-4) && solidParts(ship()).length === 5, "3: a hull's shell is read out of its entry, and its parts are what they were");
  shelled['ships/engine.glb'].shell = shelled['ships/hull.glb'].shell;
  delete shelled['ships/hull.glb'].shell;
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: shelled });
  ok(shellOf(ship()) === null, '3: no other model has one, nor a hull one of what hangs on it');

  // An engine's glow is light: nothing stands there.
  const glowing = ship();
  const glow = new THREE.Group();
  glow.add(mesh(1, 1, 6, 0, 0, -8));
  Object.assign(glow.userData, { attachment: 'engine', on: 'engine' });
  markShapes(glow, 'ships/engine_glow.glb');
  glowing.add(glow);
  ok(sides(solidParts(glowing).flatMap((p) => placed(p, glowing)))[2] < 11.01, "3: an engine's glow is no part of the outline, whatever its file is called");

  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(), 'ships/wing.glb': entry(), 'ships/engine.glb': entry(), 'ships/lamp.glb': entry() } });
  ok(solidParts(ship()).length === 0, '3: a model the file says has no body gets no outline');
  setHullShapes({ format: HULL_SHAPES_FORMAT + 1, shapes: {} } as never);
  ok(hullShapesNote.models === 0 && /format/.test(hullShapesNote.why) && solidParts(ship()).length === 2, '3: a file of another format is not read, and the wraps stand in');
  setHullShapes(null);

  // A pod put together from two: an engine either side and the cockpit behind, tied by cables that ride joints of their own.
  // The cockpit is far smaller than the engines, as Anakin's is on Sebulba's: it is no cable for that.
  const riding = (joints: [string, string, string], tris: number[]) => Array.from({ length: tris.length / 9 }, (_, t) => ({ joints, corners: [0, 3, 6].map((k) => tris.slice(t * 9 + k, t * 9 + k + 3) as [number, number, number]) }));
  const all3 = (j: string): [string, string, string] => [j, j, j];
  const triangles = [
    ...riding(all3('body'), box(0, 2, -8, 0.8, 0.5, 1.2)),
    ...[['lft_engine', 'lft_leg', 2], ['rght_engine', 'rght_leg', -2]].flatMap(([engine, leg, x]) => [
      ...riding(all3(engine as string), box(x as number, 2, 2, 1.5, 1.5, 7)),
      ...riding(all3(leg as string), box(x as number, 2, -2, 0.1, 0.1, 2)),
      { joints: [engine, leg, 'body'] as [string, string, string], corners: [[x, 2, -1], [x, 2, -3], [0, 2, -7]] as [number, number, number][] },
    ]),
  ];
  const pod = (): { scene: THREE.Group } => madeUpPod({ triangles, points: [] });
  const pair = buildHybrid(pod(), pod(), { cockpit: 'one', engines: 'two' }).model;
  const three = solidParts(pair).map((p) => sides(placed(p, pair)).map((s) => Math.round(s * 10) / 10).join(' ')).sort();
  ok(three.join(', ') === '0.8 0.5 1.2, 1.5 1.5 7, 1.5 1.5 7', `3: a pod put together from two is its engines and its cockpit, with nothing between them (${three.join(', ')})`);
}

// ---- 4: the file beside the packs ------------------------------------------------------------------
interface Spot {
  name: string;
  translation: number[];
  rotation: number[];
}
/** A model file of plain triangles, the least a GLB can be, with any hardpoints it has. */
function glb(tris: number[], spots: Spot[] = []): Buffer {
  const pos = Buffer.from(Float32Array.from(tris).buffer);
  const min = [0, 1, 2].map((k) => Math.min(...tris.filter((_, i) => i % 3 === k)));
  const max = [0, 1, 2].map((k) => Math.max(...tris.filter((_, i) => i % 3 === k)));
  let json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, children: spots.map((_, i) => i + 1) }, ...spots], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: tris.length / 3, type: 'VEC3', min, max }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }], buffers: [{ byteLength: pos.length }] });
  json += ' '.repeat((4 - (json.length % 4)) % 4);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + pos.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(pos.length, 0);
  bin.write('BIN\0', 4);
  return Buffer.concat([head, Buffer.from(json), bin, pos]);
}
{
  const dir = mkdtempSync(join(tmpdir(), 'swg3js-shapes-'));
  try {
    ok(hullShapesWant(dir) === null, '4: with no ships and no speeders nothing is asked for');
    mkdirSync(join(dir, 'ships'));
    writeFileSync(join(dir, 'ships/manifest.json'), JSON.stringify({ ships: [{ id: 'made_up', file: 'made_up.glb', attachments: [{ file: 'flame.glb', on: 'engine' }, { file: 'gun.glb' }] }] }));
    writeFileSync(join(dir, 'ships/made_up.glb'), glb(box(0, 0, 0, 3, 2, 10)));
    writeFileSync(join(dir, 'ships/gun.glb'), glb(box(0, 1, 5, 0.4, 0.4, 3)));
    ok([...hullFiles(dir).keys()].sort().join(' ') === 'ships/gun.glb ships/made_up.glb', "4: a hull and what hangs on it are outlined, an engine's flame is not");
    ok(/no simple outlines yet/.test(hullShapesWant(dir) ?? ''), '4: status asks for the file while there is none');
    const quiet = (): void => {};
    const a = await makeHullShapes(dir, { log: quiet });
    const file = JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8'));
    ok(a.files === 2 && a.made === 2 && a.parts === 2 && file.format === HULL_SHAPES_FORMAT && file.shapes['ships/made_up.glb'].parts[0].length === 24, '4: the command writes a part for each');
    ok(Math.abs(file.shapes['ships/gun.glb'].near - 11.5 * FIT.share) < 0.02, "4: how near a gun has to be is the whole ship's length to say, not its own");
    ok(hullShapesWant(dir) === null, '4: and status is content');
    writeFileSync(join(dir, 'ships/gun.glb'), glb([...box(0, 1, 5, 0.4, 0.4, 3), ...box(0, 2, 5, 0.4, 0.4, 3)]));
    ok(/1 ship or speeder models/.test(hullShapesWant(dir) ?? ''), '4: a model converted again is asked for');
    const b = await makeHullShapes(dir, { log: quiet });
    ok(b.files === 2 && b.made === 1, '4: and only that one is worked out again');
    const c = await makeHullShapes(dir, { only: 'gun', log: quiet });
    ok(c.files === 1 && Object.keys(JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8')).shapes).length === 2, '4: --only leaves the rest of the file as it was');

    // A model the table names, one it names that a fighter flies between the wings of, and one it does not name, a wedge with a
    // tower on it, a bridge across the tower and a hangar in its belly: the command itself makes the first simpler, gives the
    // second the parts it needs, and the third a shell.
    const wedge = [[-60, 100], [60, 100], [0, -200]];
    const hole = [[-14, 0], [14, 0], [14, 40], [-14, 40]];
    // The belly is cut round the hangar's mouth.
    const plate = new THREE.ShapeGeometry(new THREE.Shape(wedge.map(([x, z]) => new THREE.Vector2(x, z))));
    const cut = new THREE.Shape(wedge.map(([x, z]) => new THREE.Vector2(x, z)));
    cut.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, z))));
    const flat = (g: THREE.BufferGeometry, y: number): number[] => {
      const p = g.toNonIndexed().getAttribute('position').array;
      return Array.from({ length: p.length }, (_, i) => (i % 3 === 0 ? p[i] : i % 3 === 1 ? y : p[i - 1]));
    };
    const sidesOf = wedge.flatMap(([x, z], i) => {
      const [u, w] = wedge[(i + 1) % 3];
      return [x, 0, z, u, 0, w, u, 40, w, x, 0, z, u, 40, w, x, 40, z];
    });
    const hull = [...flat(new THREE.ShapeGeometry(cut), 0), ...flat(plate, 40), ...sidesOf, ...box(0, 55, 60, 12, 30, 16), ...box(0, 77, 60, 70, 14, 20)];
    const hall = (...more: number[]): Buffer => glb([...box(0, 12.5, 0, 30, 1, 42), ...box(-14.5, 5, 0, 1, 16, 42), ...box(14.5, 5, 0, 1, 16, 42), ...box(0, 5, -20.5, 30, 16, 1), ...box(0, 5, 20.5, 30, 16, 1), ...more]);
    writeFileSync(join(dir, 'ships/manifest.json'), JSON.stringify({ ships: [{ id: 'panels', file: 'tie_fighter.glb' }, { id: 'winged', file: 'ykl37r.glb' }, { id: 'wedge', file: 'wedge.glb', attachments: [{ file: 'wedge_hall.glb', hardpoint: 'Belly', parent: null }] }] }));
    writeFileSync(join(dir, 'ships/tie_fighter.glb'), glb([...box(0, 0, 0, 2, 2, 2), ...box(-3, 0, 0, 0.2, 6, 5), ...box(3, 0, 0, 0.2, 6, 5), ...box(0, 0, 0, 6, 0.4, 0.4)]));
    writeFileSync(join(dir, 'ships/ykl37r.glb'), glb([...box(0, 0, 0, 5, 4, 18), ...box(0, -1, 0, 14, 0.6, 9), ...box(-7, -8, 0, 0.6, 14, 9), ...box(7, -8, 0, 0.6, 14, 9)]));
    writeFileSync(join(dir, 'ships/wedge.glb'), glb(hull, [{ name: 'hp:belly', translation: [0, 0, 20], rotation: [0, 0, 0, 1] }]));
    writeFileSync(join(dir, 'ships/wedge_hall.glb'), hall());
    const d = await makeHullShapes(dir, { log: quiet });
    const made = JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8'));
    ok(d.simpler === 2 && made.shapes['ships/tie_fighter.glb'].parts.length === 1 && made.shapes['ships/tie_fighter.glb'].simpler === 1, '4: a model the table names gets the few parts it is held to, and the file says so');
    ok(simplerOf('ships/ykl37r.glb') === 1 && made.shapes['ships/ykl37r.glb'].parts.length > 1 && made.shapes['ships/ykl37r.glb'].fills === undefined && !made.shapes['ships/ykl37r.glb'].shell, `4: one whose line would fill the gap between its wings gets more (${made.shapes['ships/ykl37r.glb'].parts.length}), and needs no shell`);
    // What a fighter meets at a place on the wedge: its shell where it has one, else its parts.
    const big = made.shapes['ships/wedge.glb'] as HullShape;
    const few = big.parts.map((p) => wrapOf(p, 0)!);
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const { points, tris } = unpackShell(big.shell!);
    const shell = world.createCollider(RAPIER.ColliderDesc.trimesh(points, tris, RAPIER.TriMeshFlags.ORIENTED | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    const ball = new RAPIER.Ball(GAP.ball);
    const meets = (x: number, y: number, z: number): boolean => shell.intersectsShape(ball, { x, y, z }, { x: 0, y: 0, z: 0, w: 1 });
    ok(few.length > 1 && few.length <= FIT.shelledParts && d.shells === 1 && big.fills! > 2, `4: the wedge is ${few.length} plain parts to a wall, which stand ${big.fills} m deep over a place a fighter gets to`);
    ok(!meets(0, 6, 20) && !meets(0, -5, 20) && !meets(15, 60, 60) && !meets(-15, 60, 60), '4: and has a shell, by which a fighter goes up into the hangar and through under the bridge');
    ok([[0, 14, 20], [16, 6, 20], [0, 55, 48], [25, 66, 60], [25, 44, 60], [0, 40, 0], [30, 0, 80]].every(([x, y, z]) => meets(x, y, z)), "4: and is stopped at the hangar's roof and wall, the tower, the bridge, the deck and the belly");
    world.free();
    ok(hullShapesWant(dir) === null, '4: and status is content');
    made.shapes['ships/tie_fighter.glb'].simpler = 3;
    writeFileSync(join(dir, HULL_SHAPES_FILE), JSON.stringify(made));
    ok(/^1 ship or speeder models/.test(hullShapesWant(dir) ?? '') && (await makeHullShapes(dir, { log: quiet })).made === 1 && hullShapesWant(dir) === null, '4: one held to another number than the table says today is asked for, and made again');
    // What hangs on a hull is in its shell, so one converted again asks for the shell too.
    writeFileSync(join(dir, 'ships/wedge_hall.glb'), hall(...box(0, 8, 0, 1, 1, 1)));
    const asked = hullShapesWant(dir) ?? '';
    const again = await makeHullShapes(dir, { log: quiet });
    // Two are made: the wedge, and the hangar, which has an outline of its own.
    ok(/^2 ship or speeder models/.test(asked) && again.made === 2 && hullShapesWant(dir) === null, '4: so is a hull whose shell was made round a hangar that was converted again');

    // Four hulls the table calls `whole`, one wrap round all that hangs still on them: with engines close by, and with thin guns
    // held out wide, which the game leaves out, they get it; with engines that a fighter flies between, or guns as thick as that,
    // the one wrap would shut the gap, and they keep their parts.
    const pair = (file: string, at: number, down: number, slot: string): object[] => [-at, at].map((x) => ({ file, slot, kind: 'component', parent: null, hardpoint: null, place: [x, down, 0] }));
    const bodies = ['kse_firespray_body', 'z95_body', 'hutt_fighter_heavy_body_s01', 'hutt_fighter_heavy_body_s03'];
    const hung = [pair('engine_close.glb', 3.6, 0, 'engine'), pair('engine_wide.glb', 7, -8, 'engine'), pair('gun_thin.glb', 7, -13, 'weapon_0'), pair('gun_thick.glb', 7, -8, 'weapon_0')];
    writeFileSync(join(dir, 'ships/manifest.json'), JSON.stringify({ ships: bodies.map((b, i) => ({ id: b, file: `${b}.glb`, attachments: hung[i] })) }));
    for (const b of bodies) writeFileSync(join(dir, `ships/${b}.glb`), glb(box(0, 0, 0, 5, 4, 18)));
    for (const [file, size] of [['engine_close', [2, 2, 6]], ['engine_wide', [0.6, 14, 9]], ['gun_thin', [0.6, 0.6, 9]], ['gun_thick', [2, 14, 9]]] as const) writeFileSync(join(dir, `ships/${file}.glb`), glb(box(0, 0, 0, size[0], size[1], size[2])));
    await makeHullShapes(dir, { log: quiet });
    const all = JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8')).shapes as Record<string, HullShape>;
    const said = bodies.map((b) => all[`ships/${b}.glb`].whole === true);
    ok(bodies.every((b) => simplerOf(`ships/${b}.glb`) === 'whole') && said[0] && !said[1], '4: a hull the table calls whole is called so in the file with its engines close by it, and is not with two that a fighter flies between');
    ok(said[2] && !said[3], '4: nor with two guns as thick as the game gives a part, and is with thin ones, which the game leaves out');
    writeFileSync(join(dir, HULL_SHAPES_FILE), JSON.stringify({ ...JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8')), format: HULL_SHAPES_FORMAT - 1 }));
    ok(/older converter/.test(hullShapesWant(dir) ?? ''), '4: and a file of the format before is asked for whole');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // How big a ship is with its parts on: the converter's own rule against the game's assembly, on a ship hung every way there is.
  {
    const at = (name: string, x: number, y: number, z: number, turn: THREE.Euler): Spot => ({ name: `hp:${name}`, translation: [x, y, z], rotation: new THREE.Quaternion().setFromEuler(turn).toArray() });
    const files: Record<string, { box: number[]; spots: Spot[] }> = {
      'hull.glb': { box: [0, 0, 0, 3, 2, 10], spots: [at('Wing_Left', 1.5, 0.3, -1, new THREE.Euler(0.2, 0.4, 0.1))] },
      'wing.glb': { box: [4, 0, 0, 8, 0.2, 3], spots: [at('gun1', 7.5, 0, 1, new THREE.Euler(0, 0.9, 0.3))] },
      'gun.glb': { box: [0, 0, 3, 0.3, 0.3, 6], spots: [] },
      'glow_on.glb': { box: [0, 0, -40, 1, 1, 1], spots: [] },
    };
    const attachments = [
      { kind: 'engine', file: 'glow_on.glb', on: 'engine', parent: null, hardpoint: null, place: null },
      { kind: 'wing', file: 'wing.glb', parent: null, hardpoint: 'wing_left', place: [1, 0.5, -2, 30, 10, -20], turn: { angle: 14, time: 3 } },
      { kind: 'component', file: 'gun.glb', parent: 1, hardpoint: 'gun1', place: null, slot: 'weapon_0' },
      { kind: 'component', file: 'gun.glb', parent: null, hardpoint: 'not_there', place: null, slot: 'weapon_1' },
      { kind: 'engine', file: 'wing.glb', parent: null, hardpoint: null, place: [-60, 0, 0, 0, 0, 0], standInFor: 'weapon' },
    ];
    const made = mkdtempSync(join(tmpdir(), 'swg3js-side-'));
    try {
      mkdirSync(join(made, 'ships'));
      for (const [name, f] of Object.entries(files)) writeFileSync(join(made, 'ships', name), glb(box(...(f.box as [number, number, number, number, number, number])), f.spots));
      const stand = (name: string): THREE.Object3D => {
        const [x, y, z, w, h, d] = files[name].box;
        const g = new THREE.Group();
        g.add(mesh(w, h, d, x, y, z));
        for (const s of files[name].spots) {
          const o = new THREE.Object3D();
          o.name = s.name;
          o.position.fromArray(s.translation);
          o.quaternion.fromArray(s.rotation);
          g.add(o);
        }
        return g;
      };
      const hull = stand('hull.glb');
      const got = await hangAttachments(hull, attachments as never, async (f) => stand(f));
      got.parts[0]!.removeFromParent();
      hull.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(hull, true).getSize(new THREE.Vector3());
      const ours = shipSide(made, { file: 'hull.glb', attachments });
      ok(got.hung === 3 && ours > 11 && Math.abs(ours - Math.max(size.x, size.y, size.z)) < 1e-4, `4: a ship is as big to the converter as the game puts it together (${ours.toFixed(3)} m, ${got.hung} parts on, the game's ${Math.max(size.x, size.y, size.z).toFixed(3)})`);
    } finally {
      rmSync(made, { recursive: true, force: true });
    }
  }
  const cli = src('tools/swg/cli.mjs');
  ok(/case 'shapes'/.test(cli) && /need\(`shapes \$\{dir\}`, why\)/.test(cli), '4: the command is there, and status names it');
}

// ---- 5: the lookups that name no group ---------------------------------------------------------------
{
  // A blade swung through the air beside a hull, where only its outline stands: it cuts nothing. The same blade at the plating does.
  const physics = await Physics.create();
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const outline = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 2), body);
  physics.markOutline(outline, true);
  const plating = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setTranslation(6, 0, 0), body);
  physics.stepOnce();
  let cut = 0;
  const target = { pos: new THREE.Vector3(), halfHeight: 0, hp: 1, damage: () => cut++ };
  const who = { physics, hittableAt: () => target, effects: null, source: null, from: new THREE.Vector3(), exclude: undefined, spare: null, radius: 0.1, damage: 1, push: 0, color: 0, now: 0, matrix: null, kind: 'melee' } as unknown as Striker;
  strikeSweep(who, { x: 0, y: 0, z: -1 } as never, { x: 0, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 0, '5: a blade passes through the outline round a hull');
  strikeSweep(who, { x: 6, y: 0, z: -1 } as never, { x: 6, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 1, '5: and cuts the plating');
  physics.markOutline(outline, false);
  strikeSweep(who, { x: 0, y: 0, z: -1 } as never, { x: 0, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 2, '5: which it is only because the shape is filed as an outline');
  // Each of the rest asks by the shape itself, and never by naming a group: that would hide every other player's body.
  ok(/passable = \(c: RAPIER\.Collider\): boolean => c\.collisionGroups\(\) !== 0 && !this\.peers\?\.isOutline\(c\.handle\)/.test(src('src/combat/bolts.ts')), '5: a bolt flies through an outline and still finds another player');
  ok((src('src/combat/bountyHunter.ts').match(/physics\.world\.castRay\(ray, \d+, true, undefined, undefined, undefined, player\.body, physics\.notOutline\)/g) ?? []).length === 2, "5: the hunter's aim and shot pass over it");
  ok(/solidOnly = .*!this\.rayWorld\?\.isOutline\(c\.handle\)/.test(src('src/space/npcBrain.ts')), '5: and a ship looking where it flies sees the hull ahead by its plating');
}
console.log(`hullOutline: ${checks} checks passed`);
