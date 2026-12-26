// How hard a machine's engines burn (src/vehicles/engineThrust.ts) and which of them are drawn (src/vehicles/engineLook.ts), with
// machines made up here: the light comes up, falls and leaps the same at 30, 60 and 144 frames a second; a big ship lights one engine
// after another; a nozzle cools through red; a ship met in flight is alight at once; the buffer every draw reads holds the nearest
// machines first, never more than there are places, fading out at the end of a crowded row and not at all otherwise; a hidden or cold
// machine and one behind the eye are left out; and what the moving air is blown with is what it was: each engine's place, straight
// back along the machine, as hard as its kind and its heat say.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { EngineLook, FLOATS } from '../../../src/vehicles/engineLook.ts';
import { nearRidesIn, newNearRides, RIDE_KIND } from '../../../src/net/nearRides.ts';
import { newEngineSet, stepEngines, type EngineSet } from '../../../src/vehicles/drivetrain.ts';
import { engineHeatOf,EngineThrust, runEngines, runPeerEngines, showOf, standEngines, type EngineShow } from '../../../src/vehicles/engineThrust.ts';
import { ENGINE_LOOK, FAMILY_COLOURS, MOST_PLACES } from '../../../src/vehicles/engineTune.ts';
import { PlumeBuffer, PLUME_FLOATS, plumeNoiseFrequency } from '../../../src/world/heatSources.ts';
import type { MachineNozzles, Nozzle } from '../../../src/vehicles/nozzles.ts';
import type { Vehicle } from '../../../src/vehicles/vehicle.ts';
import { pushEngines } from '../../../src/world/volumetrics/airEngines.ts';
import type { AirForces } from '../../../src/world/volumetrics/airForces.ts';
import { AIR_TUNE } from '../../../src/world/volumetrics/airTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
const SRC = new URL('../../../src/', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, SRC), 'utf8');

// --- 1: the thrust, at three frame rates -----------------------------------------------------------------------------------------
{
  /** Two seconds at rest, two flat out, one on boost, two coasting, three switched off: what it reads at the end of each, and the highest leap. */
  const fly = (rate: number) => {
    const t = new EngineThrust();
    t.set(2, 12);
    const out: number[] = [];
    let leap = 0;
    const part = (seconds: number, running: boolean, share: number, throttle: number, boosting: boolean) => {
      t.running = running;
      t.share = share;
      t.throttle = throttle;
      t.boosting = boosting;
      const n = Math.round(seconds * rate);
      for (let i = 0; i < n; i++) {
        t.step(1 / rate);
        if (t.long > leap) leap = t.long;
      }
      out.push(t.level, t.boost, t.surge, t.hot, t.long);
    };
    part(2, true, 0, 0, false);
    part(0.5, true, 1, 1, false);
    part(1.5, true, 1, 1, false);
    part(1, true, 1, 1, true);
    part(2, true, 0.4, 0, false);
    part(3, false, 0, 0, false);
    return { out, leap };
  };
  const [a, b, c] = [30, 60, 144].map(fly);
  // The leap itself starts on a step, so it may lie a step apart; everything else is the same curve.
  ok(a.out.every((v, i) => near(v, b.out[i], 0.03) && near(v, c.out[i], 0.04)), `30, 60 and 144 frames a second burn alike (furthest apart ${Math.max(...a.out.map((v, i) => Math.abs(v - c.out[i]))).toFixed(4)})`);
  const at = (part: number, what: number) => b.out[part * 5 + what];
  ok(near(at(0, 0), ENGINE_LOOK.idle, 0.01), 'an engine that runs and does nothing burns at its least');
  ok(at(1, 0) > ENGINE_LOOK.idle + 0.2 && at(1, 0) < 0.95 && at(2, 0) > 0.99, 'the throttle opened: it comes up over a moment, not in one frame');
  ok(at(3, 1) > 0.99 && b.leap > at(3, 4) * 1.2, `a boost leaps and settles (${b.leap.toFixed(2)} widths at its longest, ${at(3, 4).toFixed(2)} a second on)`);
  ok(at(5, 0) < 0.03 && at(5, 3) > at(5, 0), 'switched off, the light goes first and the metal cools after it');
  ok(near(at(2, 4), ENGINE_LOOK.full, 0.05) && near(at(0, 4), ENGINE_LOOK.short + (ENGINE_LOOK.full - ENGINE_LOOK.short) * ENGINE_LOOK.idle ** ENGINE_LOOK.grows, 0.02), 'the plume is as long as the numbers say, idling and flat out');
  const met = new EngineThrust();
  met.set(2, 12);
  met.running = true;
  met.share = met.throttle = 1;
  met.step(1 / 60);
  ok(met.level === 1 && met.hot === 1, 'a machine met in flight is alight from its first step');
  const cold = new EngineThrust();
  cold.set(2, 12);
  cold.step(1 / 60);
  ok(cold.level === 0 && cold.hot === 0 && cold.boost === 0, 'one that stands with its engines off is dark');
}
{
  const t = new EngineThrust();
  t.set(8, 150);
  t.step(1 / 60);
  t.running = true;
  t.throttle = 1;
  const order: number[] = [];
  for (let k = 0; k < 240; k++) {
    t.step(1 / 60);
    for (let i = 0; i < 8; i++) if (t.lights[i] > 0.5 && !order.includes(i)) order.push(i);
  }
  ok(order.join() === '0,1,2,3,4,5,6,7' && t.lights.subarray(0, 8).every((l) => l === 1), 'a ship a hundred and fifty metres long lights its engines one after another, all of them in the end');
  t.set(8, 12);
  ok(t.lights.every((l) => l === 1), 'a small one lights them together');
}

// --- 2: what stands in the buffer ------------------------------------------------------------------------------------------------
const nozzle = (group: THREE.Object3D, x: number, y: number, z: number, more: Partial<Nozzle> = {}): Nozzle => {
  const object = new THREE.Object3D();
  object.position.set(x, y, z);
  object.rotation.y = Math.PI;
  object.updateMatrix();
  group.add(object);
  return { object, a: 0.4, b: 0.4, band: false, ends: 1, bow: 0, spike: [0, 0, 0], booster: false, seed: 0.3, side: x < 0 ? 1 : 0, ...more } as Nozzle;
};
const machine = (z: number, engines = 4, boosters = 0): EngineShow => {
  const group = new THREE.Group();
  group.position.set(0, 0, z);
  const nozzles: Nozzle[] = [];
  for (let i = 0; i < engines; i++) nozzles.push(nozzle(group, i - engines / 2, 0, -5));
  for (let i = 0; i < boosters; i++) nozzles.push(nozzle(group, i, 1, -5, { booster: true }));
  group.updateMatrixWorld(true);
  const show = showOf(group, { nozzles, family: 'corvette', long: 10 } as MachineNozzles)!;
  show.thrust.running = true;
  show.thrust.share = 1;
  show.thrust.step(1 / 60);
  return show;
};
const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 40000);
camera.updateMatrixWorld(true);
const scene = new THREE.Scene();
const look = new EngineLook(scene);
const F = (k: number, i: number) => look.data[k * FLOATS + i];
{
  ok(scene.children.length === 3 && [look.nozzles, look.plumes, look.flares].every((m, i) => scene.children[i] === m && !m.visible), 'three draws for everybody, in the scene from the start and hidden while nothing burns');
  const one = machine(-50, 2, 2);
  look.update(1 / 60, camera, [{ engineShow: one }, { engineShow: null }]);
  ok(look.count === 2 && look.nozzles.visible && look.plumes.visible && look.flares.visible && look.wanted === 4, 'a machine flat out shows its two engines and not its boosters');
  ok(near(F(0, 2), -55, 1e-4) && near(F(0, 0), -1, 1e-4) && near(Math.abs(F(0, 4)), 0.4, 1e-6) && near(F(0, 9), 0.4, 1e-6), 'each where it stands from the eye, as wide and as high as it is');
  const cone = machine(-50, 1);
  (cone.nozzles[0] as { spike: Nozzle['spike'] }).spike = [0.2, 0.8, 1.5];
  look.update(1 / 60, camera, [{ engineShow: cone }]);
  ok(near(F(0, 28), 0.2, 1e-6) && near(F(0, 29), 0.25, 1e-6) && near(F(0, 30), 0.5, 1e-6) && near(F(0, 31), 1.5, 1e-6), "a cone in a nozzle's middle: its radius, how it thins, its share of the nozzle's width and its end");
  // The bell behind each: the family's, but none round a cone, whose own metal is the inside, and nothing lies on a long band's plate.
  const bells = machine(-50, 3);
  (bells.nozzles[1] as { spike: Nozzle['spike'] }).spike = [0.2, 0.8, 1.5];
  Object.assign(bells.nozzles[2], { band: true, a: 2 });
  look.update(1 / 60, camera, [{ engineShow: bells }]);
  const own = ENGINE_LOOK.families.corvette;
  ok(near(F(0, 32), 2 * own.bell, 1e-6) && near(F(0, 33), own.plate, 1e-6) && F(0, 34) === own.face && own.face > 0, "every nozzle's row says how deep its bell is, how wide the plate in it and what lies on that");
  ok(F(1, 32) < 0.1 && F(1, 33) === 1 && F(1, 34) === 0 && near(F(2, 32), 2 * own.bell, 1e-6) && F(2, 34) === 0, 'round a cone there is none, and on a long band nothing lies');
  one.thrust.boosting = true;
  for (let i = 0; i < 40; i++) one.thrust.step(1 / 60);
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.count === 4 && F(2, 19) > 0, 'on boost the boosters burn too');
  const { plume, pushed } = FAMILY_COLOURS.corvette;
  const flame = (k: number, c: readonly number[], by = 2e-3) => [0, 1, 2].every((i) => near(F(k, 16 + i), c[i], by));
  ok(one.thrust.boost > 0.8 && [0, 1, 2, 3].every((k) => flame(k, plume.map((v, i) => v + (pushed[i] - v) * one.thrust.boost))) && [1, 2].every((i) => Math.abs(plume[i] - pushed[i]) > 0.02), "and the great rebel ship's plumes have turned to what its row gives them at full push");
  one.thrust.boosting = false;
  for (let i = 0; i < 600; i++) one.thrust.step(1 / 60);
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.count === 2 && flame(0, plume), 'and back to the flame once it is over');
  one.thrust.boosting = true;
  for (let i = 0; i < 40; i++) one.thrust.step(1 / 60);
  one.group.visible = false;
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.count === 0 && !look.nozzles.visible && !look.plumes.visible && !look.flares.visible, 'a machine that is hidden shows nothing, and then nothing is drawn');
  one.group.visible = true;
  const was = ENGINE_LOOK.plume;
  ENGINE_LOOK.plume = 0;
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.nozzles.visible && !look.plumes.visible, 'with the length at nought the plume is not drawn and the nozzle is');
  ENGINE_LOOK.plume = was;
  const flare = ENGINE_LOOK.flare;
  ENGINE_LOOK.flare = 0;
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.nozzles.visible && look.plumes.visible && !look.flares.visible, 'and with the flare at nought there is no draw for it');
  ENGINE_LOOK.flare = flare;
  look.lens = false;
  look.update(1 / 60, camera, [{ engineShow: one }]);
  ok(look.nozzles.visible && look.plumes.visible && !look.flares.visible, "nor with the player's Lens flare switched off, whatever the slider says");
  look.lens = true;
  const app = read('main.ts');
  ok(app.split('this.world.engineLook.lens = S.lensFlare;').length === 3 && /case 'lensFlare':\s+this\.world\.engineLook\.lens = S\.lensFlare;\s+this\.queueEffects\(\);/.test(app), 'which the App hands over as it starts and as the setting changes, and the picture is still told of it');
  look.update(1 / 60, camera, [], [one]);
  ok(look.count === 4, "another player's machine is drawn from the same record");
  const behind = machine(60);
  look.update(1 / 60, camera, [{ engineShow: behind }]);
  ok(look.count === 0, 'a machine behind the eye takes no place');
  const far = machine(-ENGINE_LOOK.reach - 100);
  look.update(1 / 60, camera, [{ engineShow: far }]);
  ok(look.count === 0, 'nor one past the reach');
}
{
  // Fifty machines of four nozzles, handed in from the furthest to the nearest: 200 for 160 places.
  const many = Array.from({ length: 50 }, (_, i) => ({ engineShow: machine(-2000 + i * 39) }));
  look.update(1 / 60, camera, many);
  const places = ENGINE_LOOK.places;
  let sorted = true;
  for (let k = 4; k < look.count; k += 4) if (F(k, 2) > F(k - 4, 2) + 1e-3) sorted = false;
  ok(look.wanted === 200 && look.count === places && sorted && near(F(0, 2), many[49].engineShow.group.position.z - 5, 1e-3), `more machines than places: the nearest ${places / 4} have theirs, nearest first`);
  const fade = Array.from({ length: look.count }, (_, k) => F(k, 26));
  ok(fade[0] === 1 && fade[Math.floor(places * 0.8)] === 1 && fade[look.count - 1] < 0.1 && fade.every((v, k) => k === 0 || v <= fade[k - 1]), 'the last of them fade toward the end of the row, so one that loses its place is already dark');
  look.update(1 / 60, camera, many.slice(20));
  ok(look.count === 120 && F(119, 26) === 1, 'with room for all, nobody fades');
  // One more ship at a time while the row fills: the same light, the last but one ship's, never steps.
  const seen: number[] = [];
  for (let n = 34; n <= 44; n++) {
    look.update(1 / 60, camera, many.slice(50 - n));
    seen.push(F(34 * 4 - 1, 26), F(Math.min(look.count, places) - 5, 26));
  }
  const steps = seen.map((v, i) => (i > 1 ? Math.abs(v - seen[i - 2]) : 0));
  ok(Math.max(...steps) < 0.35 && seen[0] === 1 && seen[seen.length - 1] < 0.35, `and the row filling up dims its end a little at a time (the largest step ${Math.max(...steps).toFixed(2)})`);
  ENGINE_LOOK.places = 9999;
  look.update(1 / 60, camera, Array.from({ length: 80 }, (_, i) => ({ engineShow: machine(-50 - i * 10) })));
  ok(look.count === MOST_PLACES, 'a slider past the buffer takes no more than the buffer holds');
  ENGINE_LOOK.places = places;
}
{
  // A ship's engines burn a little unlike one another, slowly, and alike with the slider at nought.
  const show = machine(-50, 6);
  show.nozzles.forEach((n, i) => ((n as { seed: number }).seed = (i * 0.618034) % 1));
  const [flicker, apart] = [ENGINE_LOOK.flicker, ENGINE_LOOK.apart];
  ENGINE_LOOK.flicker = 0;
  const lights = (): number[] => {
    look.update(1 / 60, camera, [{ engineShow: show }]);
    return Array.from({ length: 6 }, (_, k) => F(k, 3));
  };
  const spread = (l: number[]): number => (Math.max(...l) - Math.min(...l)) / l[0];
  const first = lights();
  let quickest = 0;
  for (let i = 0, was = first; i < 120; i++) {
    const now = lights();
    quickest = Math.max(quickest, ...now.map((v, k) => Math.abs(v - was[k])));
    was = now;
  }
  ok(spread(first) > ENGINE_LOOK.apart * 0.5 && spread(first) < ENGINE_LOOK.apart * 2.2 && quickest < ENGINE_LOOK.apart * 0.03, `a ship's engines burn a little unlike one another (${first.map((v) => v.toFixed(2)).join(', ')}), and it changes slowly (${quickest.toFixed(4)} in a frame)`);
  ENGINE_LOOK.apart = 0;
  ok(spread(lights()) < 1e-6, 'with that slider at nought they are all alike');
  Object.assign(ENGINE_LOOK, { flicker, apart });
}
{
  // A wing that has moved since the last frame, and a pod with one engine half dead.
  const show = machine(-50, 2);
  show.group.children[0].position.y = 0;
  const wing = new THREE.Group();
  show.group.add(wing);
  wing.add(show.nozzles[0].object);
  wing.position.y = 3;
  look.update(1 / 60, camera, [{ engineShow: show }]);
  ok(near(F(0, 1), 3, 1e-4) && near(F(1, 1), 0, 1e-4), 'a nozzle is drawn where its wing is now, not where it was');
  wing.position.y = 0;
  show.sides[0] = 0.25;
  look.update(1 / 60, camera, [{ engineShow: show }]);
  const left = show.nozzles[0].side === 0 ? 0 : 1;
  ok(near(F(left, 3) / F(1 - left, 3), 0.25, 0.05) && F(left, 19) < F(1 - left, 19) * 0.4, "a pod's hurt engine burns less, and shorter, than the other");
}

{
  // The hot air behind them: the very rows drawn, told to the heat haze.
  const heat = new PlumeBuffer(48);
  const told = (): number => {
    heat.reset(camera.position);
    look.shimmer(heat);
    return heat.count;
  };
  const H = (k: number, i: number) => heat.data[k * PLUME_FLOATS + i];
  const show = machine(-50, 2);
  (show.nozzles[1] as { a: number }).a = 2.4;
  look.update(1 / 60, camera, [{ engineShow: show }]);
  ok(told() === 2 && [0, 1, 2].every((i) => near(H(0, i), F(0, i), 1e-5)) && near(H(0, 6), -1, 1e-6), 'the shimmer leaves every nozzle that is lit, straight back out of it');
  ok(near(H(0, 8), 0.4, 1e-6) && near(H(0, 9), 0.4 * ENGINE_LOOK.shimmerWide, 1e-6) && H(0, 15) === 0 && near(H(1, 15), 2, 1e-6) && near(Math.abs(H(1, 12)), 1, 1e-6), "as wide as the nozzle, and a long band's as long as the band");
  const long = H(0, 3);
  ok(near(long, F(0, 19) * ENGINE_LOOK.shimmerLong, long * 0.06), `it reaches past the plume, which goes out sooner (${long.toFixed(2)} m behind ${F(0, 19).toFixed(2)} m of light)`);
  const was = ENGINE_LOOK.plume;
  ENGINE_LOOK.plume = 0;
  look.update(1 / 60, camera, [{ engineShow: show }]);
  ok(told() === 2 && near(H(0, 3), long, 1e-4), "and stays when the plume's own slider takes the light away");
  ENGINE_LOOK.plume = was;
  // Its noise streams away from the nozzle as fast as the numbers say.
  const phase = H(0, 11);
  show.thrust.step(1 / 60);
  look.update(1 / 60, camera, [{ engineShow: show }]);
  told();
  const moved = (H(0, 11) - phase + 1) % 1;
  ok(near(moved, (ENGINE_LOOK.stream / 60) * plumeNoiseFrequency(0.4 * ENGINE_LOOK.shimmerWide), 1e-4), `its noise is carried ${ENGINE_LOOK.stream} m a second flat out`);
  const strong = ENGINE_LOOK.shimmer;
  ENGINE_LOOK.shimmer = 0;
  ok(told() === 0, 'with its slider at nought there is none');
  ENGINE_LOOK.shimmer = strong;
  show.group.visible = false;
  look.update(1 / 60, camera, [{ engineShow: show }]);
  ok(told() === 0, 'nor behind a machine that is hidden');
}

// --- 3: the moving air, and the places everything else follows ---------------------------------------------------------------------
{
  const vehicle = (kind: string, ship: boolean) => {
    const group = new THREE.Group();
    group.position.set(100, 20, -30);
    group.rotation.y = 0.7;
    return { group, spec: { bounds: { min: [-3, 0, -6], max: [3, 2, 6] }, ship: ship ? {} : undefined, kind, maxSpeed: 100 }, engines: [], engineShow: null, engineHeat: 0, speed: 80, airborne: true, powered: true, landed: false, boosting: false, overheated: 0, hp: 10, maxHp: 10, race: null, altitude: 0, pos: group.position } as unknown as Vehicle;
  };
  const blown = (v: Vehicle): number[][] => {
    const got: number[][] = [];
    const forces = { active: true, fromEngines: true, arg: new Float64Array(10), beginFrame() {}, engineArgs() { got.push(Array.from(this.arg)); } };
    pushEngines([v], forces as unknown as AirForces);
    return got;
  };
  const v = vehicle('ship', true);
  const nozzles = [nozzle(v.group, 1.5, 0.5, -5.6), nozzle(v.group, -1.5, 0.5, -5.6), nozzle(v.group, 0, 1, -5, { booster: true })];
  standEngines(v, { nozzles, family: 'corvette', long: 12 } as MachineNozzles);
  ok(v.engines.length === 2 && v.engines[0].object === nozzles[0].object && v.engineShow?.nozzles.length === 3, 'the moving air follows the engines, not the boosters');
  runEngines(v, 1 / 60, { throttle: 0.6, steer: 0, boost: false } as never);
  ok(v.engineHeat === engineHeatOf(true, 0.8, 0.6, false, false), 'how hard they blow is the reckoning the air always had');
  // The ship also blows down under itself (the last word of the air's list); the engines come first.
  const air = blown(v).slice(0, 2);
  const nose = new THREE.Vector3(0, 0, 1).transformDirection(v.group.matrixWorld);
  const p = nozzles[0].object.getWorldPosition(new THREE.Vector3());
  const exit = Math.min(AIR_TUNE.engine.exitCap, AIR_TUNE.engine.exitShip * v.engineHeat);
  ok(near(air[0][0], p.x, 1e-6) && near(air[0][1], p.y, 1e-6) && near(air[0][2], p.z, 1e-6), 'the air is blown from the nozzle');
  ok(near(air[0][3], -nose.x, 1e-6) && near(air[0][5], -nose.z, 1e-6) && near(air[0][6], exit, 1e-9) && near(air[1][6], exit, 1e-9), 'straight back, as hard as the kind and the heat say');
  // Raced with its left engine half gone: that one burns less, by the same reckoning its handling goes by, and out of the race both are whole.
  const engines = newEngineSet('pod');
  for (let i = 0; i < 3; i++) engines.parts[i].d = 0.6;
  engines.dt = 1 / 60;
  stepEngines(engines);
  const raced = v as unknown as { race: { engines: EngineSet; active: boolean } | null };
  raced.race = { engines, active: true };
  runEngines(v, 1 / 60, { throttle: 0.6, steer: 0, boost: false } as never);
  const sides = v.engineShow!.sides;
  const leftOne = nozzles.findIndex((n) => v.group.worldToLocal(n.object.getWorldPosition(new THREE.Vector3())).x > 1);
  ok(near(sides[nozzles[leftOne].side], 0.4, 0.05) && near(sides[1 - nozzles[leftOne].side], 1, 0.01), `a raced pod's hurt left engine burns at ${sides[nozzles[leftOne].side].toFixed(2)} of the right one's`);
  raced.race.active = false;
  runEngines(v, 1 / 60, { throttle: 0.6, steer: 0, boost: false } as never);
  ok(sides[0] === 1 && sides[1] === 1, 'and out of the race both burn alike');
  raced.race = null;
  // A refit: the record is written over, never a second one beside it.
  const show = v.engineShow;
  standEngines(v, { nozzles: nozzles.slice(0, 1), family: 'corvette', long: 12 } as MachineNozzles);
  ok(v.engineShow === show && show?.nozzles.length === 1 && v.engines.length === 1, 'a refit writes the same record over');
  const bare = vehicle('speederbike', false);
  const none = { nozzles: [], family: 'speeder', long: 3 } as unknown as MachineNozzles;
  standEngines(bare, none);
  standEngines(bare, none);
  ok(bare.engineShow === null && bare.engines.length === 2 && bare.group.children.length === 2, 'a speeder with no nozzle has no light and stirs the air from the rear of its box, once');
  const walker = vehicle('ground', false);
  standEngines(walker, none);
  ok(walker.engines.length === 0 && walker.engineShow === null, 'a walker has no engine');
}

// --- 4: another player's, reckoned from how fast it goes ------------------------------------------------------------------------------
{
  const P = AIR_TUNE.peers;
  const show = machine(-50, 2);
  const ride = { landed: false, dock: null as unknown, reckoned: true, sentVel: new THREE.Vector3(), vel: new THREE.Vector3(), airKind: RIDE_KIND.speeder as number, role: 'ride' };
  const settle = (seconds = 6) => {
    for (let i = 0; i < seconds * 60; i++) runPeerEngines(show, ride, 1 / 60);
    return show.thrust;
  };
  ok(settle().level < 0.01, 'a speeder that stands has its engines off');
  ride.sentVel.set(0, 0, P.fullAt * 0.5);
  const half = settle().level;
  ok(near(half, ENGINE_LOOK.idle + (1 - ENGINE_LOOK.idle) * 0.5, 0.01), "at half the speed the moving air takes for flat out, it burns half way up from its least");
  ride.sentVel.set(P.fullAt, 0, P.fullAt);
  ok(settle().level > 0.99 && show.thrust.boost === 0, 'and past it, flat out; nobody is told of a boost');
  // What the air blows with, off the very same ride, is flat out at the same speed.
  const blown: number[] = [];
  const air = newNearRides(2);
  nearRidesIn([{ group: { visible: true }, vehicle: { ...ride, obj: { id: 1, position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, airFloor: 0, size: null, box: null } }], air);
  pushEngines([], { active: true, fromEngines: true, engineCount: 0, counts: { peers: 0 }, arg: new Float64Array(10), beginFrame() {}, overGroundArgs: () => false, engineArgs() { blown.push(this.arg[6]); } } as unknown as AirForces, air);
  ok(blown[0] === P.speeder, 'as the moving air has it of the same ride');
  ride.reckoned = false;
  ok(settle().level < 0.01, 'drawn by its glide, it is the speed of the glide that counts');
  ride.vel.set(0, 30, 0);
  ok(settle().level > 0.99, 'and a climb is speed too');
  ride.landed = true;
  ok(settle(1).level < 0.4 && settle().level < 0.01, 'set down, its engines go out');
  ride.landed = false;
  ride.dock = { to: 3 };
  ok(settle().level < 0.01, 'as they do clamped onto another ship');
  ride.dock = null;
  ride.vel.set(0, 0, 0);
  ride.airKind = RIDE_KIND.ship;
  ok(near(settle().level, ENGINE_LOOK.idle, 0.01), 'a ship with its pilot in it that hangs still idles');
  ride.role = 'aboard';
  ok(settle().level < 0.01, 'and one nobody flies does not');
  const peers = read('net/remotePlayers.ts');
  ok(/if \(rv\.engineShow\) runPeerEngines\(rv\.engineShow, rv, dt\);/.test(peers) && /this\.standEngines\(rv, obj, engines\);/.test(peers) && /if \(r\.vehicle\.obj\) this\.standEngines\(r\.vehicle, r\.vehicle\.obj, null\);/.test(peers), "a ride's engines stand with its picture, are stepped with it and go with it");
  ok(/removeFromParent\(\);\n\s*s\.commit\(\);\n\s*if \(rv\.obj\) this\.standEngines\(rv, rv\.obj, g\.nozzles\.hang\(/.test(peers.replace(/\r/g, '')), 'and are found again when its fit changes');
  ok(/this\.world\.peerEngines = this\.remotes\.engineShows;/.test(read('main.ts')), 'the world draws them with its own');
}

// --- 5: where it is called ----------------------------------------------------------------------------------------------------------
{
  const world = read('world/world.ts');
  ok(/this\.weaponFx\.update\([^\n]*\n(?:[^\n]*\n){0,3}?[^\n]*this\.engineLook\.update\(dt, this\.camera, this\.vehicles, this\.peerEngines\);/.test(world), "the world draws the engines with the weapons, ours and the other players', from the camera of this frame");
  const garage = read('vehicles/garage.ts');
  ok(!/SpriteMaterial|EngineTrail|glowShare/.test(garage) && /standEngines\(v, this\.nozzles\.hang\(/.test(garage), 'no sprite and no ribbon is left at an engine, and a refit hangs the nozzles again');
  const code = ['vehicles/engineLook.ts', 'vehicles/engineThrust.ts', 'core/gpu/gpuEngines.ts'].map(read).join('\n').replace(/\/\/.*$/gm, '');
  ok(!/Math\.random|PointLight|SpotLight|Math\.hypot/.test(code), 'nothing here rolls a die, casts a light or makes a number');
}

console.log(`\nengineLook: ${checks} checks passed`);
