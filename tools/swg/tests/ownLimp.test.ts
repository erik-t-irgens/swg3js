// A wreck got going where it lay goes slower until a garage has had it (`Vehicle.setLimp`): the game's own hull driven over a real
// Rapier floor, on its springs and in the race drive, beside the same one whole. Nothing is game data: boxes and flat ground.
//
// Run: node tools/swg/tests/ownLimp.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Physics } from '../../../src/core/physics.ts';
import { Vehicle, specFor, type DriveInput, type VehicleKind } from '../../../src/vehicles/vehicle.ts';
import { attachRace } from '../../../src/vehicles/raceDrive.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const SIZES: Record<string, { min: [number, number, number]; max: [number, number, number] }> = {
  flyer: { min: [-1, 0, -2], max: [1, 1.3, 2] },
  ground: { min: [-1, 0, -2], max: [1, 2, 2] },
  speederbike: { min: [-0.45, 0, -2.05], max: [0.45, 1.16, 2.05] },
  podracer: { min: [-3, 0, -6], max: [3, 2.5, 6] },
};

/** The most speed one comes to in ten seconds at full throttle over flat ground, given a share of it to go at and what is left of its hull. */
async function top(kind: VehicleKind, drive: '' | 'racing' | 'traversal', share: number, whole = 1, late = false): Promise<number> {
  const physics = await Physics.create();
  physics.createHeightfield(-4096, -4096, 8192, 64, new Float32Array(65 * 65));
  const spec = specFor(kind, 'test', 'test', SIZES[kind]);
  if (drive) {
    spec.hull = 'box';
    spec.raceBox = kind === 'podracer' ? [7, 3, 15] : [1, 1.3, 3.6];
  }
  const v = new Vehicle(spec, new THREE.Group(), physics, new THREE.Scene(), 0, spec.hover + 0.2, -3000, 0);
  physics.stepOnce();
  if (drive) {
    const race = attachRace(v, kind === 'podracer' ? 'pod' : 'bike', { ground: { near: () => 0, far: () => 0, farStep: 16, farX: () => 0, farZ: () => 0, water: () => -Infinity } });
    assert.ok(race, 'it has a race drive');
    race!.setLevels('stock', v);
    if (race!.modes) race!.setMode(v, drive);
    race!.ridden = true;
  }
  v.hp = v.maxHp * whole;
  if (!late) v.setLimp(share);
  const input: DriveInput = { throttle: 1, steer: 0, heading: null, boost: false, hop: false, up: false, down: false, vertical: 0 };
  let most = 0;
  for (let i = 0; i < 600; i++) {
    if (late && i === 60) v.setLimp(share);
    v.update(1 / 60, physics, input, () => 0);
    physics.step(1 / 60);
    const at = v.body.linvel();
    if (i > 420) most = Math.max(most, Math.hypot(at.x, at.z));
  }
  return most;
}

for (const [name, kind, drive] of [['a speeder on its springs', 'flyer', ''], ['a walker or an animal', 'ground', ''], ['a bike getting about', 'speederbike', 'traversal'], ['a bike racing', 'speederbike', 'racing'], ['a pod', 'podracer', 'racing']] as const) {
  const whole = await top(kind, drive, 1);
  const half = await top(kind, drive, 0.5);
  const late = await top(kind, drive, 0.5, 1, true);
  const hurt = await top(kind, drive, 0.5, 0.3);
  console.log(`note ${name}: whole ${(whole * 3.6).toFixed(0)} km/h, at half ${(half * 3.6).toFixed(0)}, told of it under way ${(late * 3.6).toFixed(0)}, at half with 30 of 100 left ${(hurt * 3.6).toFixed(0)}`);
  ok(whole > 3 && Math.abs(half / whole - 0.5) < 0.08, `${name} limps at the half it is given`);
  ok(Math.abs(late / half - 1) < 0.08, `and comes down to it when it is told under way`);
  ok(hurt > 1 && hurt <= half * 1.02, 'and still goes, as battered as it is');
}
console.log(`ownLimp: ${checks} checks`);
