// How hard a machine's engines burn, one record a machine, eased the same at any frame rate: up quickly when the throttle opens,
// down slowly when it shuts, a leap the moment a boost is lit, and on a big ship one engine after another. Read by what draws them
// (`engineLook.ts`), the light, the plume and the shimmer behind it alike; the moving air and the sound have their own word for it
// (`engineHeatOf`, the race drive).
//
// Whoever flies the machine writes what it does into the record each step and calls `step` (`runEngines`); another player's, whose
// picture only has a speed, is reckoned from that (`runPeerEngines`). Numbers go in through fields, so a step makes none.
import * as THREE from 'three';
import { RIDE_KIND, type RideOf } from '../net/nearRides.ts';
import { AIR_TUNE } from '../world/volumetrics/airTune.ts';
import { ENGINE_LOOK } from './engineTune.ts';
import type { EngineFamily, MachineNozzles, Nozzle } from './nozzles.ts';
import type { DriveInput, Vehicle } from './vehicle';

/** The most engines lit one after another: a machine with more lights the rest with the last. */
const MOST_IN_TURN = 32;

export class EngineThrust {
  /** What the machine does now: whether its engines run, its share of its top speed, its throttle (both 0 to 1), whether it boosts, how ill it runs (0 well, 1 overheated or at its last). */
  running = false;
  share = 0.5;
  throttle = 0.5;
  boosting = false;
  unwell = 0.5;
  /** The main engines' light, 0 to 1; the boosters'; and the leap of a boost just lit, which dies away. */
  level = 0.5;
  boost = 0.5;
  surge = 0.5;
  /** How hot the nozzles still are, 0 to 1: they glow red a while after the light is gone. */
  hot = 0.5;
  /** How ill it runs, eased. */
  ill = 0.5;
  /** The plume's length in nozzle widths, before its family's share and the slider's. */
  long = 0.5;
  /** Metres its hot air has streamed since it was made, for the shimmer's noise to be carried by. */
  blown = 0.5;
  /** How far each engine is lit, 0 to 1, of those that light one after another. */
  readonly lights = new Float32Array(MOST_IN_TURN).fill(1);
  /** Seconds since the first engine was lit, held once the last one burns. */
  private lit = 0.5;
  private boosted = false;
  private fresh = true;
  /** How many engines it lights one after another: 1 for a machine that lights them together. */
  private inTurn = 1;

  constructor() {
    // Fields that will hold a fraction are born as one, so writing them later makes nothing.
    this.share = this.throttle = this.unwell = this.level = this.boost = this.surge = this.hot = this.ill = this.lit = this.long = this.blown = 0;
  }

  /** Its engines, when it is made and after a refit: how many there are, and whether it is long enough to light them in turn. */
  set(engines: number, long: number): void {
    this.inTurn = long > ENGINE_LOOK.big ? Math.min(MOST_IN_TURN, Math.max(1, engines)) : 1;
    this.lights.fill(1);
  }

  /** One step of `dt` seconds. The first one stands everything where it would have come to, so a ship met in flight is alight. */
  step(dt: number): void {
    const T = ENGINE_LOOK;
    const work = this.share + this.throttle * 0.3;
    const want = this.running ? T.idle + (1 - T.idle) * (work < 1 ? work : 1) : 0;
    const boost = this.running && this.boosting ? 1 : 0;
    const whole = (this.inTurn - 1) * T.gap + T.light;
    if (this.fresh) {
      this.fresh = false;
      this.level = want;
      this.boost = boost;
      this.hot = this.running ? 1 : 0;
      this.ill = this.unwell;
      this.lit = this.running ? whole : 0;
      this.boosted = boost > 0;
      this.measure();
      return;
    }
    this.level += (want - this.level) * (1 - Math.exp(-dt / (want > this.level ? T.up : T.down)));
    this.boost += (boost - this.boost) * (1 - Math.exp(-dt / (boost > this.boost ? T.up * 0.5 : T.down * 0.5)));
    this.surge *= Math.exp(-dt / T.settle);
    if (boost > 0 && !this.boosted) this.surge = 1;
    this.boosted = boost > 0;
    this.hot += ((this.running ? 1 : 0) - this.hot) * (1 - Math.exp(-dt / (this.running ? T.up : T.cool)));
    this.ill += (this.unwell - this.ill) * (1 - Math.exp(-dt / T.up));
    this.lit = this.running ? Math.min(whole, this.lit + dt) : Math.max(0, this.lit - dt * 2);
    this.blown += dt * T.stream * (0.25 + 0.75 * this.level);
    this.measure();
  }

  private measure(): void {
    const T = ENGINE_LOOK;
    if (this.inTurn > 1) {
      for (let i = 0; i < this.inTurn; i++) {
        const t = Math.min(1, Math.max(0, (this.lit - i * T.gap) / T.light));
        this.lights[i] = t * t * (3 - 2 * t);
      }
    }
    this.long = (T.short + (T.full - T.short) * Math.pow(this.level, T.grows)) * (1 + T.boosted * this.boost + T.leap * this.surge);
  }
}

/** One machine's engines as they are drawn: whoever has the machine keeps this record, steps its thrust and hands it to `EngineLook.update` each frame. */
export interface EngineShow {
  /** What the machine hangs under; while it is not shown, neither are its engines. */
  readonly group: THREE.Object3D;
  /** The engines, then the boosters. */
  nozzles: readonly Nozzle[];
  family: EngineFamily;
  long: number;
  readonly thrust: EngineThrust;
  /** What each side's engine gives of it, 0 to 1 (left, right): a pod with one engine hurt burns unevenly. */
  readonly sides: Float32Array;
}

/** Whether a thing and everything above it is shown. */
export function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * How hard one nozzle burns now, into `BURN`: [0] its light, with the boost and the leap of one in it; [1] what its turn and its side let it give, which its plume's
 * length goes by; [2] its turn alone, among those lit one after another, which its heat goes by.
 */
export const BURN = new Float64Array([0.5, 0.5, 0.5]);
export function burnOf(show: EngineShow, i: number): void {
  const T = ENGINE_LOOK;
  const thrust = show.thrust;
  const z = show.nozzles[i];
  BURN[2] = z.booster || i >= thrust.lights.length ? 1 : thrust.lights[i];
  BURN[1] = BURN[2] * show.sides[z.side];
  BURN[0] = (z.booster ? thrust.boost : thrust.level * (1 + T.boostLight * thrust.boost)) * (1 + T.leapLight * thrust.surge) * BURN[1];
}

/**
 * Where a nozzle is now, into `NOZZLE_AT`: what carries it has moved since the last picture. `carrier` is what carried the one before it (null for the first), whose
 * place is worked once for all it carries; back comes what carries this one.
 */
export const NOZZLE_AT = new THREE.Matrix4();
export function nozzleAt(object: THREE.Object3D, carrier: THREE.Object3D | null): THREE.Object3D | null {
  const by = object.parent;
  if (by !== carrier && by !== null) by.updateWorldMatrix(true, false);
  if (by !== null) NOZZLE_AT.multiplyMatrices(by.matrixWorld, object.matrix);
  else NOZZLE_AT.copy(object.matrix);
  return by;
}

/** A machine's record made, or written over after a refit (`was`); null for one with no nozzle. */
export function showOf(group: THREE.Object3D, m: MachineNozzles, was: EngineShow | null = null): EngineShow | null {
  if (!m.nozzles.length) return null;
  const show = was ?? { group, nozzles: m.nozzles, family: m.family, long: m.long, thrust: new EngineThrust(), sides: new Float32Array([1, 1]) };
  show.nozzles = m.nozzles;
  show.family = m.family;
  show.long = m.long;
  let engines = 0;
  for (const n of m.nozzles) if (!n.booster) engines++;
  show.thrust.set(engines, m.long);
  return show;
}

/**
 * A vehicle's engines stood on its nozzles, when it is made and after a refit: what is drawn (`engineShow`) and the places the moving
 * air and a damaged engine's smoke follow (`engines`). A machine that hovers and shows no nozzle has none lit, and still stirs the
 * air from two places at the rear of its box.
 */
export function standEngines(v: Vehicle, m: MachineNozzles): void {
  const b = v.spec.bounds;
  for (const e of v.engines) if (e.object.name === REAR) e.object.removeFromParent();
  v.engines.length = 0;
  v.engineShow = showOf(v.group, m, v.engineShow);
  for (const n of m.nozzles) if (!n.booster) v.engines.push({ object: n.object, point: n.point });
  if (v.engines.length || v.spec.ship || v.spec.kind === 'ground') return;
  for (const side of b.max[0] - b.min[0] > REAR_PLACE.alone ? [-1, 1] : [0]) {
    const object = new THREE.Object3D();
    object.name = REAR;
    rearPlace(b, side, object.position);
    v.group.add(object);
    v.engines.push({ object, point: null });
  }
}
const REAR = 'engine with no nozzle';

/** Where an engine is taken to be at the rear of a box: so far out from its middle and so high, as shares of it; one alone in the middle of one narrower than `alone` metres. */
export const REAR_PLACE = { out: 0.28, up: 0.45, alone: 1.2 };
export function rearPlace(b: { readonly min: readonly number[]; readonly max: readonly number[] }, side: number, into: THREE.Vector3): THREE.Vector3 {
  return into.set((b.min[0] + b.max[0]) / 2 + side * (b.max[0] - b.min[0]) * REAR_PLACE.out, b.min[1] + (b.max[1] - b.min[1]) * REAR_PLACE.up, b.min[2] - 0.05);
}

const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0);

/**
 * How hard the engines blow for the moving air: 0 when the drive is not running; else 0.3 + 0.7 × the share of top speed + 0.3 × the
 * throttle, +0.5 boosting, at most 1.6, and halved while overheated.
 */
export function engineHeatOf(running: boolean, share: number, throttle: number, boosting: boolean, overheated: boolean): number {
  if (!running) return 0;
  let h = 0.3 + 0.7 * clamp01(share) + 0.3 * clamp01(throttle) + (boosting ? 0.5 : 0);
  if (h > 1.6) h = 1.6;
  return overheated ? h * 0.5 : h;
}

/** One step of a vehicle's engines: how hard they blow for the moving air, and how hard they burn for the eye. */
export function runEngines(v: Vehicle, dt: number, drive: DriveInput | null): void {
  const throttle = drive ? Math.max(0, drive.throttle) : 0;
  const share = Math.min(1, Math.abs(v.speed) / v.spec.maxSpeed);
  const running = throttle > 0 || v.airborne || Math.abs(v.speed) > 1;
  v.engineHeat = engineHeatOf(running, share, throttle, v.boosting, v.overheated > 0);
  const show = v.engineShow;
  if (!show) return;
  const t = show.thrust;
  t.running = running;
  t.share = share;
  t.throttle = Math.min(1, throttle);
  t.boosting = v.boosting;
  const hull = v.hp / v.maxHp;
  t.unwell = v.overheated > 0 ? 1 : hull < 0.5 ? 1 - 2 * hull : 0;
  t.step(dt);
  // A racing pod's or bike's two engines each burn as hard as their own parts let them.
  const race = v.race;
  const own = race !== null && race.active;
  show.sides[0] = own ? race.engines.thrust[0] : 1;
  show.sides[1] = own ? race.engines.thrust[1] : 1;
}

/**
 * One step of another player's engines, by the only thing their game sends of them, how fast the machine goes: they run while it moves
 * and are flat out from the speed at which the moving air takes them to be (`AIR_TUNE.peers`: the same two numbers, over the whole
 * speed here and over the part along the ground there). A ship somebody sits in that has not been set down idles at a stop as well,
 * since it is holding itself up; one set down, or clamped onto another, is off. Whether they boost, or how ill they run, nobody is told.
 */
export function runPeerEngines(show: EngineShow, ride: PeerRide, dt: number): void {
  const P = AIR_TUNE.peers;
  const v = ride.reckoned ? ride.sentVel : ride.vel;
  const speed = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  const t = show.thrust;
  const held = ride.airKind === RIDE_KIND.ship && (ride.role === 'ride' || ride.role === 'pilot');
  t.running = !ride.landed && ride.dock === null && (held || speed > P.runFrom);
  t.share = Math.min(1, speed / (P.fullAt > 1e-3 ? P.fullAt : 1e-3));
  t.throttle = 0;
  t.boosting = false;
  t.unwell = 0;
  t.step(dt);
}
/** What of another player's ride its engines are reckoned from (`remotePlayers.ts` keeps it). */
export type PeerRide = Pick<RideOf, 'landed' | 'dock' | 'reckoned' | 'sentVel' | 'vel' | 'airKind' | 'role'>;
