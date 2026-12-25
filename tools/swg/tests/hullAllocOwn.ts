// What the still rule, the outline and the look ahead for a very big ship's shell add to a vehicle's update, in bytes made: a few
// thousand updates run between two collections, with each and without. Down on its gear, left on its springs and flying past one
// that was left, whole updates of hulls made the old way and the new (`HULL_RULE.parts`): an update makes some of its own either
// way (the springs' rays and their answers), so the new way is held to the old one's. Past a very big ship's deck and down onto
// it, the look ahead alone, with a shell on that ship and with none. Along a wall, clear of it and scraping, the update and the
// engine's step. Run by `shipShapes.test.ts` in processes of its own; prints one line of JSON.
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { Physics, RAPIER, STILL } from '../../../src/core/physics.ts';
import type { DriveInput, Vehicle } from '../../../src/vehicles/vehicle.ts';
import { DT, Yard, carrier, fighter, freighter, inside, way } from './hullYard.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = (): Promise<void> => new Promise((r) => setImmediate(r));
const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

await Physics.create();
const st: { v: Vehicle | null; physics: Physics | null; drive: DriveInput | null; go: { x: number; y: number; z: number } } = { v: null, physics: null, drive: null, go: { x: 0.5, y: 0.5, z: 0.5 } };
const flat = (): number => 0;
const dry = (): number => -Infinity;
/** One update alone, the engine not stepped: the hull is where it was at every one. */
function frame(): void {
  st.v!.update(DT, st.physics!, st.drive, flat, dry);
}
/** The look ahead alone, at the same speed every time: a cut one is a slower ship in the update after. */
function look(): void {
  st.v!.body.setLinvel(st.go, true);
  inside(st.v!).keepOffShells(DT, st.physics!);
}
function run(each: () => void, n: number): void {
  for (let i = 0; i < n; i++) each();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(run)');

const FRAMES = 4000;
/** What one of them makes, bytes, once it has run long enough to be compiled: the least of five looks no collection fell in. */
async function madeBy(each: () => void): Promise<number> {
  run(each, 12000);
  let best = Infinity;
  for (let tries = 0; tries < 5; tries++) {
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(each, FRAMES);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) best = y1 - y0;
  }
  return best / FRAMES;
}

async function measure(now: 'old' | 'new', how: 'down' | 'left' | 'flying'): Promise<number> {
  way(now);
  const y = new Yard();
  const v = y.put(freighter());
  if (how === 'down') y.land(v);
  else y.run(3);
  st.v = v;
  st.physics = y.physics;
  st.drive = null;
  if (how === 'flying') {
    // Past one that was left on its springs, near enough to be asked about every update and not to wake it.
    const by = y.put(freighter(), 300, 0);
    by.pos.y = 200;
    by.body.setTranslation({ x: 300, y: 200, z: 0 }, true);
    by.launch(30);
    st.v = by;
    st.drive = { throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false };
  }
  const made = await madeBy(frame);
  y.free();
  return made;
}

/** A fighter at 200 m/s by a very big ship, that with its shell or without: 14 m over its deck and along it, where it meets nothing, or 3 m over it and slanting down, where every look finds it and cuts its speed. */
async function ahead(shell: boolean, how: 'past' | 'onto'): Promise<number> {
  way('new');
  const y = new Yard();
  const big = y.put(carrier(shell));
  big.hold(null, new THREE.Vector3(0, 200, 0), new THREE.Quaternion());
  y.run(0.2, null, null);
  const v = y.put(fighter(), 4000);
  v.enginesOn();
  v.liftOff();
  v.teleport(new THREE.Vector3(20, how === 'past' ? 254 : 243, 40), new THREE.Quaternion(), 200);
  v.launch(200);
  st.v = v;
  st.physics = y.physics;
  st.go = how === 'past' ? { x: 0.5, y: 0.5, z: 200.5 } : { x: 0.5, y: -190.5, z: 60.5 };
  look();
  assert.equal(inside(v).shellMet !== null, shell && how === 'onto', `a fighter flown ${how} is ${shell && how === 'onto' ? '' : 'not '}cut`);
  const made = await madeBy(look);
  y.free();
  return made;
}

const at = { x: 0, y: 0, z: 0 };
const told = { scrapes: 0, crashes: 0 };
/** One update and the engine's own step, for what a wall does to a ship is the step's to say; near the wall's end it is put back where it began. */
function go(): void {
  const v = st.v!;
  v.hp = 1e6;
  if (v.body.translation(at).x > 900) v.body.setTranslation(st.go, true);
  v.update(DT, st.physics!, st.drive, flat, dry);
  if (v.justHit > 0) v.scraped ? told.scrapes++ : told.crashes++;
  st.physics!.stepOnce();
}

/** A freighter at 60 m/s along a wall, 40 m off it and level with it, or held against it at 8 degrees, so that it scrapes along all the way. */
async function along(scraping: boolean): Promise<number> {
  way('new');
  const y = new Yard();
  y.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1200, 100, 2).setTranslation(0, 40, 2).setCollisionGroups(STILL.outside));
  const v = y.put(freighter(), 0, -100);
  st.v = v;
  st.physics = y.physics;
  st.drive = { throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false };
  st.go = { x: -900.5, y: 60.5, z: scraping ? -20.5 : -40.5 };
  v.teleport(new THREE.Vector3(st.go.x, st.go.y, st.go.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - (scraping ? THREE.MathUtils.degToRad(8) : 0)), 60);
  v.launch(60);
  told.scrapes = told.crashes = 0;
  const made = await madeBy(go);
  assert.ok(told.crashes === 0 && (scraping ? told.scrapes > 100 : told.scrapes === 0), `${told.scrapes} scrapes and ${told.crashes} crashes of a ship ${scraping ? 'against' : 'clear of'} a wall`);
  y.free();
  return made;
}

const out: Record<string, { old: number; now: number }> = {};
for (const how of ['down', 'left', 'flying'] as const) out[how] = { old: await measure('old', how), now: await measure('new', how) };
for (const how of ['past', 'onto'] as const) out[how] = { old: await ahead(false, how), now: await ahead(true, how) };
out.scraping = { old: await along(false), now: await along(true) };
console.log(JSON.stringify(out));
process.exit(0);
