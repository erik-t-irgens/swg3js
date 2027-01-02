// The grip handling's own code over whole frames, and the close view's, in a node process of its own, the engine's answers kept:
// `gripAlloc.test.ts` runs this a dozen at once and reads the one line of JSON it prints. Not a test itself.
//
// One hull a process, named by the argument: `pod` and `bike` racing over hills with cliffs and ditches, rising, falling, landing
// and rubbing along the cliffs; `travel` and `seated`, a speeder and a landspeeder getting about; `stones`, a pod among rocks that
// its feelers find; `walls`, a pod down a winding lane of race walls; `held`, the rubbing model alone, a hull hardly moving at a wall with
// the steer over once the compiler has seen that seldom; `view`, the steering by the way it goes and the close view.
// A pod is in its pieces, as the game's are: a made-up one of the stock pod's sizes, its pieces stepped with it and its joints moved every frame.
// The body and the physics are stand-ins with kept answers, as in `raceAllocOwn.ts` (Rapier's own wrapper makes an object for every
// vector it hands back, which is the engine's), and the ground is whole metres, which the engine hands back without making a number:
// what is measured is the drive's own code between those answers. With `world` after the hull the ground is a real one instead, half a
// kilometre of a converted world over and over, read as the game reads it: fractions, near blocks, the far lattice and the water.
//
// Run: node --expose-gc --allow-natives-syntax tools/swg/tests/gripAllocOwn.ts <hull> [world] [profile]
import * as THREE from 'three';
import { tell } from './allocLoop.ts';
import { Kept3, KeptGround, KeptTurn } from '../../../src/core/keptRecords.ts';
import { GRINDS, TOUCH, newGrind, newGrindAsk, stepGrindOf } from '../../../src/vehicles/grindModel.ts';
import { PodRig, measurePod } from '../../../src/vehicles/podRig.ts';
import { RaceDrive, type RaceDeps } from '../../../src/vehicles/raceDrive.ts';
import { RACE_TUNE } from '../../../src/vehicles/raceTune.ts';
import { COURSE_TUNE } from '../../../src/race/courseTune.ts';
import { buildWallSet } from '../../../src/race/raceWalls.ts';
import { closeSeatOf, newCloseInput, newClosePlace, newCloseView, newRaceView, newRaceViewOut, steerRaceView, stepCloseViewOf, type CloseAsk, type RaceViewInput } from '../../../src/vehicles/raceView.ts';
import type { DriveInput, Vehicle } from '../../../src/vehicles/vehicle.ts';
import type { Physics } from '../../../src/core/physics.ts';
import { Terrain } from '../../../src/world/terrain.ts';
import { jointBox, madeUpPod } from './podFixtures.ts';

const HULL = process.argv[2] ?? 'pod';
const FIXED = 1 / 60;
const POD = HULL === 'pod' || HULL === 'stones' || HULL === 'walls';
const TRAVEL = HULL === 'travel' || HULL === 'seated';
RACE_TUNE.handling = 'grip';
RACE_TUNE.chase = 'close';
RACE_TUNE.travel = TRAVEL ? 'grip' : 'springs';

// Hills of whole metres, over and over every 512 m; a ditch 8 m deep across the way, and a cliff 20 m high along it every 256 m, met at a
// slant and left again as the hull weaves. (Flat down the walls' lane.) Laid in a table and read by as little as can be, so that the
// reader is built into whoever asks: one a few operations longer was left out, and made the numbers it was handed and not the drive.
const SIDE = 512;
const TABLE = new Int8Array(SIDE * SIDE);
if (HULL !== 'walls') {
  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++) {
      const pit = j > 300 && j < 340 ? -8 : 0;
      const cliff = (i & 255) > 228 ? 20 : 0;
      TABLE[j * SIDE + i] = Math.round(2 * Math.sin((i / SIDE) * 6 * Math.PI) + 3 * Math.sin((j / SIDE) * 4 * Math.PI)) + pit + cliff;
    }
  }
}
// The real one: the blocks of half a kilometre made and kept, and every place asked brought back into it.
const real = process.argv.includes('world') ? await (await import('./horizonWorld.ts')).loadBaked((await import('./horizonWorld.ts')).bakedWorlds()[0]) : null;
const swg = real?.swg ?? null;
if (swg) {
  for (let x = -268; x <= 268; x += 16) for (let z = -268; z <= 268; z += 16) swg.heightAt(x, z);
  const sh = swg.groundShift;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) swg.farGrid(i * 512 + sh.x, j * 512 + sh.z, 512, 32, true);
}
const terrain = Object.assign(Object.create(Terrain.prototype) as Terrain, { swg, dem: null });
const folded = new KeptGround();
function fold(q: { x: number; z: number }): void {
  folded.x = q.x - Math.floor((q.x + 256) / 512) * 512;
  folded.z = q.z - Math.floor((q.z + 256) / 512) * 512;
}
const ground = swg ? (x: number, z: number): number => swg.heightAt(x - Math.floor((x + 256) / 512) * 512, z - Math.floor((z + 256) / 512) * 512) : (x: number, z: number): number => TABLE[(((z | 0) & 511) << 9) | ((x | 0) & 511)];

const t = new Kept3(0.5, 3.5, 0.5);
const lv = new Kept3(0.5, 0.5, 0.5);
const av = new Kept3();
const rot = new KeptTurn(0.5, 0.5, 0.5, 0.5);
const kept = { gravity: 1, damping: 0.12 };
const body = {
  isValid: () => true,
  gravityScale: () => kept.gravity,
  setGravityScale: (g: number) => {
    kept.gravity = g;
  },
  linearDamping: () => kept.damping,
  setLinearDamping: (d: number) => {
    kept.damping = d;
  },
  translation: () => t,
  linvel: () => lv,
  angvel: () => av,
  setTranslation: () => {},
  setRotation: (q: { x: number; y: number; z: number; w: number }) => {
    rot.x = q.x;
    rot.y = q.y;
    rot.z = q.z;
    rot.w = q.w;
  },
  setLinvel: (v: { x: number; y: number; z: number }) => {
    lv.x = v.x;
    lv.y = v.y;
    lv.z = v.z;
  },
  setAngvel: () => {},
};
const SIZE = POD ? { min: [-3, 0, -6], max: [3, 2.5, 6], box: [7, 3, 15] } : HULL === 'seated' ? { min: [-1.1, 0, -2.6], max: [1.1, 1.5, 2.6], box: [2.2, 1.6, 5] } : { min: [-0.45, 0, -2.05], max: [0.45, 1.16, 2.05], box: [1, 1.3, 3.6] };
const vehicle = {
  body,
  pos: new THREE.Vector3(0.5, 3.5, 0.5),
  group: new THREE.Group(),
  heading: 0.5,
  spec: { bounds: { min: SIZE.min, max: SIZE.max }, raceBox: SIZE.box, maxSpeed: 85, boostSpeed: 125, ship: false, hop: !POD },
  quaternion: (out: THREE.Quaternion) => out.set(rot.x, rot.y, rot.z, rot.w),
  raceBoxCollider: { collisionGroups: () => 0x10001 },
  setRaceHull: () => {},
  handBack: () => {},
  inRoom: false,
  held: false,
  holding: false,
  ghosted: false,
  destroyed: false,
  disposed: false,
  drift: false,
  between: false,
  speed: 0.5,
  steer: 0.5,
  boosting: false,
  meter: 0.5,
  overheated: 0.5,
  groundedPoints: 4,
  onWater: false,
  upsideDown: false,
  flipped: false,
  lean: 0.5,
  justHit: 0.5,
  hp: 100,
  raceHurt: () => {},
  raceWreck: () => {},
} as unknown as Vehicle;

// A rock off one side of the hull for a stretch, at a distance that comes and goes: a kept answer, as the body's are.
const clock = { acc: 0.5, steps: 1, hits: 0 };
clock.acc = 0;
const hit = { timeOfImpact: 4.5, normal: new Kept3(0.6, 0.1, 0.8) };
const rock = {} as object;
const world = {
  intersectionWithShape: () => (HULL === 'stones' && (k & 1023) < 500 ? rock : null),
  castRayAndGetNormal: (ray: { dir: { x: number; z: number } }) => {
    if (ray.dir.x * hit.normal.x + ray.dir.z * hit.normal.z > -0.2) return null;
    clock.hits++;
    return hit;
  },
  contactPairsWith: () => {},
};
class StandIn {
  readonly world = world;
  get steps(): number {
    return clock.steps;
  }
  get behind(): number {
    return clock.acc;
  }
  stepsAhead(dt: number): number {
    let a = clock.acc + dt;
    let n = 0;
    while (a >= FIXED && n < 4) {
      a -= FIXED;
      n++;
    }
    return n;
  }
  step(dt: number): void {
    clock.acc += dt;
    let n = 0;
    while (clock.acc >= FIXED && n < 4) {
      t.x += lv.x * FIXED;
      t.y += lv.y * FIXED;
      t.z += lv.z * FIXED;
      clock.acc -= FIXED;
      n++;
      clock.steps++;
    }
    if (n === 4) clock.acc = 0;
  }
  topSurface(_x: number, z: number): number | null {
    return ((z | 0) & 511) < 60 ? 7 : null;
  }
}
const physics = new StandIn() as unknown as Physics;

const NONE = Number.NaN;
const DRY = -Infinity;
const deps: RaceDeps = { ground: { near: (x, z) => (((x | 0) & 255) < 40 ? null : TABLE[(((z | 0) & 511) << 9) | ((x | 0) & 511)]), far: (i, j) => ground(i * 16, j * 16), farStep: 16, farX: () => 0, farZ: () => 0, water: () => -Infinity,
  nearInto: (q) => {
    q.y = TABLE[(((q.z | 0) & 511) << 9) | ((q.x | 0) & 511)];
    if (((q.x | 0) & 255) < 40) q.y = NONE;
    return true;
  },
  waterInto: (q) => {
    q.y = DRY;
    if (((q.z | 0) & 511) > 440) q.y = 1.5;
    return true;
  } } };
if (swg) {
  // As `World.raceGround` has it, and a strip of it without blocks for the far lattice to answer.
  deps.ground = {
    near: (x, z) => swg.nearHeightIfCached(x - Math.floor((x + 256) / 512) * 512, z - Math.floor((z + 256) / 512) * 512),
    far: (i, j) => swg.farSampleAt(i & 31, j & 31, 512, 32),
    farStep: 16,
    farX: () => swg.groundShift.x,
    farZ: () => swg.groundShift.z,
    water: (x, z) => swg.waterAt(x, z),
    nearInto: (q) => {
      fold(q);
      terrain.nearInto(folded);
      q.y = folded.y;
      if (((q.x | 0) & 127) < 24 && Math.abs(q.x - t.x) + Math.abs(q.z - t.z) > 30) q.y = NONE;
      return true;
    },
    farInto: (q) => {
      q.x &= 31;
      q.z &= 31;
      return terrain.farSampleInto(q, 512, 32);
    },
    waterInto: (q) => {
      return terrain.waterInto(q);
    },
  };
}
if (HULL === 'walls') {
  COURSE_TUNE.walls = 'racing';
  const walls = [];
  for (const side of [-1, 1]) for (let w = 0; w < 6; w++) walls.push({ name: `w${side}${w}`, high: 30, lean: 0, points: Array.from({ length: 10 }, (_, j) => ({ x: side * (j & 1 ? 24 : 17), y: -5, z: -100 + w * 1080 + j * 120 })) });
  deps.walls = { all: buildWallSet([{ track: 'alloc', walls }], (x, z, out) => {
    out.x = x;
    out.z = z;
  }, 2) };
}
const water = (): number => -Infinity;
const model = madeUpPod({ triangles: [...jointBox('lft_engine', 2.05, 0.95, 3.1, 1.9, 1.9, 6.7), ...jointBox('rght_engine', -2.05, 0.95, 3.1, 1.9, 1.9, 6.7), ...jointBox('body', 0, 0.85, -5.4, 1.7, 1.7, 3.5)], points: [] }).scene;
const rig = new PodRig(model, measurePod(model)!, { min: SIZE.min, max: SIZE.max }, 1);
const race = new RaceDrive(POD ? 'pod' : 'bike', deps, POD ? rig.pod.shape : undefined);
if (POD) race.pieces = rig.pieces;
race.rng = () => 0.4;
race.seated = HULL === 'seated';
race.ridden = true;
if (!POD && !TRAVEL) race.setMode(vehicle, 'racing');
const drive: DriveInput = { throttle: 1, steer: 0, heading: 0.5, boost: true, hop: false, up: false, down: false, vertical: 0, slide: false, lean: 0, pitch: 0.5, repair: false };
// Frame times that cross the fixed steps every way (kept as the engine's own numbers, as in `raceAllocOwn.ts`).
const DTS: unknown[] = [1 / 144, 1 / 75, 1 / 40, 'not a number'];
const BRAKE: unknown[] = [1, 0, -1, 0.5, 'not a number'];
let k = 0;
const counts = { planned: 0, landed: 0, rubbed: 0, near: 0, aired: 0, hopped: 0, pieced: 0, held: 0 };
function frame(): void {
  const dt = DTS[k++ % 3] as number;
  drive.heading = Math.sin(k / 400) * 0.6;
  drive.slide = (k & 1023) < 100;
  drive.hop = (k & 511) === 60;
  drive.lean = (k & 2047) < 300 ? 1 : 0;
  drive.throttle = BRAKE[(k & 4095) < 3600 ? 0 : (k >> 7) & 3] as number;
  drive.steer = (k & 2047) > 1900 ? 1 : 0;
  drive.boost = (k & 1023) > 300;
  race.step(vehicle, dt, drive, ground, water, null, physics);
  const g = race.grip;
  if (race.planned > 0) counts.planned++;
  if (g.ride.landed > 0) counts.landed++;
  if (g.rub.press > 0.05) counts.rubbed++;
  if (g.ride.nears > 0) counts.near++;
  if (g.ride.air) counts.aired++;
  // (As `hangPieces` does round the pod's clips.)
  if (race.inPieces) {
    rig.undo();
    rig.draw();
    counts.pieced++;
  }
  physics.step(dt);
}

const view = newRaceView();
const out = newRaceViewOut();
const close = newCloseView();
const cin = newCloseInput();
const at = newClosePlace();
const vin: RaceViewInput = { heading: 0.5, mouseDX: 0.5, k: 0.0025, keys: false, alt: false, orbitYaw: Math.PI, speed: 100.5, ceiling: 166.7, seatY: 1.5, dt: 0.5, aim: { way: 0.5, turning: 0.5, stick: 0.5 } };
// What is behind the view and under it: the game's own answer is a ray and a height, so these are kept and whole.
const behind: CloseAsk = {
  fx: 0.5, fy: 0.5, fz: 0.5, tx: 0.5, ty: 0.5, tz: 0.5, clear: 0.5, x: 0.5, z: 0.5, y: 0.5,
  line: () => {
    behind.clear = (k & 255) < 60 ? 0.2 : 1;
  },
  under: () => {
    behind.y = 0;
  },
};
// What the game hands it, worked out beforehand (a number chosen in the frame here would be this file's and not the view's): four
// thousand frames over and over, at every speed, with the mouse, the keys and Alt by turns.
const SHOWN = 4096;
const row = (f: (i: number) => number): Float64Array => Float64Array.from({ length: SHOWN }, (_, i) => f(i));
const heads = row((i) => Math.sin(i / 300));
const ways = row((i) => Math.sin(i / 300) + 0.1 * Math.sin(i / 50));
const sticks = row((i) => ((i & 511) < 80 ? 0.5 : 0.001));
const speeds = row((i) => 75 + 75 * Math.sin(i / 200));
const looks = row((i) => ((i & 1023) < 200 ? Math.sin(i / 300) + Math.PI : Number.NaN));
const dts = row((i) => [1 / 144, 1 / 75, 1 / 40][i % 3]);
const seats = row((i) => 4 + 3 * Math.sin(i / 90));
const hull = new THREE.Group();
const seat = new THREE.Matrix4();
const seatAt = new THREE.Vector3();
const seatTurn = new THREE.Quaternion();
rig.draw();
function viewFrame(): void {
  k = (k + 1) & (SHOWN - 1);
  vin.heading = heads[k];
  vin.aim!.way = ways[k];
  vin.aim!.turning = heads[k] / 3;
  vin.aim!.stick = sticks[k];
  vin.mouseDX = ((k * 7) % 13) - 6.5;
  vin.keys = (k & 511) < 40;
  vin.alt = (k & 1023) < 200;
  vin.orbitYaw = vin.heading + Math.PI;
  vin.speed = speeds[k];
  steerRaceView(view, vin, RACE_TUNE, out);
  cin.dt = dts[k];
  cin.pod = (k & 4095) < 2048;
  cin.x = 100 * Math.sin(k / 700);
  cin.z = 100 * Math.cos(k / 700);
  cin.low = 3 * Math.sin(k / 90);
  cin.heading = vin.heading;
  cin.way = vin.aim!.way;
  cin.turning = vin.aim!.turning;
  cin.bank = 0.4 * Math.sin(k / 70);
  cin.pitch = 0.2 * Math.sin(k / 80);
  cin.speed = vin.speed;
  cin.top = 130.5;
  cin.cap = 166.5;
  cin.gain = 30 * Math.sin(k / 60);
  cin.boosting = (k & 1023) < 200;
  cin.dip = 0.2 * Math.sin(k / 30);
  cin.landed = (k & 255) / 300;
  cin.scraped = (k & 511) / 600;
  cin.rough = (k & 127) / 100;
  cin.loose = (k & 63) / 64;
  cin.lift = 0.01 * Math.sin(k / 40);
  cin.wheel = 7 + Math.sin(k / 200);
  if (cin.pod) {
    cin.tail = 8.1;
    hull.position.y = cin.low;
    hull.quaternion.z = 0.3 * ways[k];
    hull.quaternion.w = Math.sqrt(1 - hull.quaternion.z * hull.quaternion.z);
    seat.elements[13] = cin.low + seats[k];
    closeSeatOf(cin, seat, hull, rig, seatAt, seatTurn);
  }
  cin.look = looks[k];
  cin.target = view.target;
  stepCloseViewOf(close, cin, behind, at);
}

// Fourteen walls about a hull, touched now and then as it drives by; then it stands at them for good, turning, and they slide it off.
const rubbing = newGrind();
const rubbed = { ...GRINDS.pod, length: 15, half: 3.4 };
const rubIn = newGrindAsk();
const sides = new Float64Array(14 * TOUCH);
for (let j = 0; j < 14; j++) sides.set([0.05 + 0.01 * j, j & 1 ? -1 : 1, 0.02 * (j % 5), j & 1 ? 3.1 : -3.1, (j >> 1) - 3], j * TOUCH);
function heldFrame(): void {
  k++;
  const held = k > 50_000 || k % 400 === 0;
  if (k > 50_000) counts.held++;
  rubIn.n = held ? 14 : k & 7 ? 0 : 6;
  rubIn.vx = held ? 0.3 : 4 * Math.sin(k * 0.01);
  rubIn.vz = held ? 1.5 : 60.5;
  rubIn.w = held ? 0.5 : 0.1;
  rubIn.heading = 0.1;
  rubIn.steer = held ? 0.9 : 0;
  stepGrindOf(rubbing, rubbed, sides, rubIn, 1 / 120);
}

const step = HULL === 'view' ? viewFrame : HULL === 'held' ? heldFrame : frame;
await tell(step, () => ({ hits: clock.hits, ...counts }));
