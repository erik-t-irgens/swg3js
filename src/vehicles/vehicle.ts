// Vehicles: one body kept up by hover springs or feet, driven by a spec that says how it handles.
// Four kinds, after what the game's models are: podracers and speeder bikes handle like Star
// Wars: Racer (fast, drifting, banking, a boost that heats or burns out), ground vehicles (walkers,
// animal mounts) turn in place and stay on their feet, flyers (landspeeders as flying cars, gunships
// and airspeeders as aircraft) climb and sink on Space and Ctrl and hold their height over the ground.
import * as THREE from 'three';
import { cleanTrimesh, FIXED_DT, Group, groups, HULL_SOLVER, RAPIER, TRIMESH_FLAGS, type Physics } from '../core/physics.ts';
import { WING_RULE, WingSet, easeWing, wingTopFactor, wingWant } from './wings.ts';
import { hardpointName, ownHardpoint, partOf, underPivot } from './shipAssembly.ts';
import { partnerLoss } from '../space/shipDamage.ts';
import { LANDING, SHIP_GROUND, SHIP_ROOM, SPACE_LANDING, catchDistance, fitFloor, floorOut, floorUnder, heldPose, landingFoot, landingLiquid, landingLiquidNote, pastEdge, poseInFrame, restPose, settleEase, surfacePose, surfaceUp, withFilter, type FloorPlane, type LandingLiquid } from './landing.ts';
import { cellIndexOf } from './cells.ts';
import { letGoDrawn } from '../world/letGo.ts';
import { RACE_TUNE } from './raceTune.ts';
import { SHIP_CEILING } from './shipCeiling.ts';
import { HULL_RULE, strikeOf } from './hullRule.ts';
import { HIT_CRASH, HIT_SCRAPE } from './raceMath.ts';
import { shellOf, solidParts, type SolidPart } from './hullShapes.ts';
import { forgetShell, insideShell, SHELL_FLAGS, SHELL_STILL, SHELLED, shellOn, shutIn, shutInBy, type Shelled } from './shells.ts';
import { WAY_ROW, WayIn } from './wayIn.ts';
import { FLIGHT_TUNE, airframe, stepFlightOf } from '../space/shipFlight.ts';
import { SHIP_FLIGHT, leanShare, markAtNose, slowHand, stepHandOf, stepHandSlowOf, takeShip, tellHand, turnHand, type ShipFlightTune, type ShipHand } from '../space/shipHand.ts';
import { BIG_SHIP } from './shipSize.ts';

/**
 * A vehicle's hull meets everything but the ground: the springs hold it off the terrain from
 * their own rays, and a hull that also collided with the heightfield dug its underside or its
 * feet into every slope the springs did not pitch it to, snagging and jolting there.
 *
 * These two are the old way's (`HULL_RULE.parts` false), an animal's box's and the race box's: one shape that meets it all.
 */
const HULL_GROUPS = groups(Group.all, Group.all & ~Group.terrain);
/**
 * A hull standing in a building's rooms, the filter the mobiles use inside: the shells go too, since
 * a room is often larger than the hull around it and a ship in a hangar would wedge on the shell
 * wherever the room pokes through it.
 */
const HULL_INSIDE = groups(Group.all, Group.all & ~(Group.terrain | Group.exterior));
/**
 * The new way's two shapes (`HULL_RULE.parts`, hullRule.ts). The skin is a member of the still world's groups as well as its
 * own, so every lookup that names one of them finds a hull as it always did; it meets nothing that stands still and no other
 * skin, only people, creatures, corpses, loose props and the like. In a room it leaves the loose props out too: they lie
 * outdoors, and a hull in a room never met them.
 */
const SKIN_IS = Group.terrain | Group.exterior | Group.interior | Group.skin;
const SKIN_OUTSIDE = groups(SKIN_IS, (Group.all & ~SKIN_IS) | Group.prop);
const SKIN_INSIDE = groups(SKIN_IS, Group.all & ~SKIN_IS);
/**
 * The outline: walls, other outlines and the shells of very big hulls; in a room the room's own walls. Standing still it is what
 * a wall is to the outline of a hull on the move, from both sides of a building's walls, and it meets nothing else but a shell
 * on the move: no wall, and no other hull that stands still.
 */
const SOLID_OUTSIDE = groups(Group.solid, Group.exterior | Group.interior | Group.solid | Group.shell);
const SOLID_INSIDE = groups(Group.solid, Group.interior | Group.solid | Group.shell);
const SOLID_STILL = groups(Group.exterior | Group.interior | Group.stood, Group.solid | Group.shell);
/**
 * A hull so big that smaller ships fly in its hollows has a shell besides (`shellOf`, hullShapes.ts): what a smaller ship's
 * outline meets, on the move or standing, and nothing else does. Its plain parts, which fill some of those hollows, then have
 * groups of their own, so they meet the same walls and the parts of another such hull, and nothing smaller.
 */
const SHELL_MOVING = groups(Group.shell, Group.solid | Group.stood);
const BULK_OUTSIDE = groups(Group.bulk, Group.exterior | Group.interior | Group.bulk);
const BULK_INSIDE = groups(Group.bulk, Group.interior | Group.bulk);
const BULK_STILL = groups(Group.exterior | Group.interior, Group.bulk);
/** What a floor ray may find: everything outside, and neither the terrain nor a building's shell inside. */
const FLOOR_OUTSIDE = groups(Group.all, Group.all);
const FLOOR_INSIDE = groups(Group.all, Group.all & ~(Group.terrain | Group.exterior));
/**
 * The floor under a body is only what stands still: cast from inside a hull, a ray that took moving
 * bodies would find the hull itself, or another ship, and call it the ground.
 */
const standsStill = (c: RAPIER.Collider): boolean => {
  const b = c.parent();
  return !b || b.isFixed();
};

export type VehicleKind = 'podracer' | 'speederbike' | 'ground' | 'flyer' | 'ship';

/** One engine's nozzle, for what follows the exhaust (the moving air, the smoke at a damaged engine). */
export interface EngineSpot {
  /** Stands at the nozzle, under whatever carries it: its world matrix is where the exhaust leaves. */
  readonly object: THREE.Object3D;
  /** The game's own point there, turned as the game turned it, which its own effects blow by; null where it has none, and the vehicle's own turn does. */
  readonly point: THREE.Object3D | null;
}

export interface DriveInput {
  throttle: number;
  /** Steering from the keys, -1 left to 1 right; added to any steering toward `heading`. */
  steer: number;
  /** A heading (rad, the vehicle's own convention) to turn toward: the camera's, so the mouse steers. */
  heading?: number | null;
  boost: boolean;
  hop: boolean;
  /** Flyers: climb and sink from the keys, and a rate from the mouse's pitch (-1 sink to 1 climb). */
  up: boolean;
  down: boolean;
  vertical?: number;
  /** A hovering ship: sideways, -1 left to 1 right, as a VTOL slides. */
  strafe?: number;
  /**
   * A ship in flight: the stick, held where it is put for as long as it is given (-1..1): x turns right, y pushes the nose
   * down. The player's mouse cursor gives it (space/mouseFlight.ts), an NPC pilot's hand; absent, it comes back to the middle.
   */
  stickX?: number;
  stickY?: number;
  /** An autopilot's wanted cruise (m/s): the cruise eases toward it rather than following W and S. */
  cruise?: number;
  /** A race-driven hull (src/vehicles/raceDrive.ts): the slide held, the lean (-1 left to 1 right), and the nose trim from the view (-1 down to 1 up). */
  slide?: boolean;
  lean?: number;
  pitch?: number;
  /** The repair key held (a race-driven hull's engines, src/vehicles/drivetrain.ts). */
  repair?: boolean;
  /**
   * A ship flown by pointing (src/space/shipHand.ts): the pilot's hands, whose mark the ship brings its nose to, over the
   * flight in src/space/shipFlight.ts. The stick is then theirs and `stickX` and `stickY` are not read; `pull` is the stick
   * hard back (1) or hard forward (-1), and `drift` lets the tail go. Absent, `flyShip` flies as it always has.
   */
  hand?: ShipHand;
  pull?: number;
  drift?: boolean;
  /** A computer pilot's (src/space/pilotHand.ts): the share of the hull's turn it dares (absent: all of it), and the dials it flies by (absent: the player's, `SHIP_FLIGHT`). */
  share?: number;
  tune?: ShipFlightTune;
}

export interface VehicleSpec {
  id: string;
  label: string;
  kind: VehicleKind;
  /** The model's extent: half sizes and centre, in metres, as it stands. */
  bounds: { min: [number, number, number]; max: [number, number, number] };
  mass: number;
  /** Ride height above the ground, from the model's underside. */
  hover: number;
  maxSpeed: number;
  boostSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  /** Turn rate at full authority (rad/s), and the speed at which authority is full (0: turns in place). */
  turnRate: number;
  turnAuthorityAt: number;
  /** How fast sideways velocity bleeds off (1/s): low drifts, high grips. */
  grip: number;
  /** Roll into a turn at full steer and speed (rad). */
  bank: number;
  boost: 'none' | 'burst' | 'heat';
  hop: boolean;
  /** Flyers: vertical speed, the most height above the ground, and the least. */
  /** Pass 3, wave 2 (maker B): `deck` true, the ceiling is the ships' dial (`SHIP_CEILING.now`, `shipCeiling.ts`) in place of `ceiling`. */
  fly: { climb: number; ceiling: number; floor: number; deck?: boolean } | null;
  /** A living mount: it swims chest-deep rather than floating, and kicks up no dust. */
  animal: boolean;
  /** A starship: flies free of the ground once it has speed (a first flight model), lands as a flyer. */
  ship?: boolean;
  /** A big ship, by `isBigShip` (shipSize.ts): it handles, and is strong, as a freighter and not as a fighter. */
  big?: boolean;
  /** A ship's turning inertia: seconds for a turn to build up or die away after the stick moves. */
  inertia?: number;
  /** Where the rider sits, in the model's frame. */
  seat: [number, number, number];
  /** The vehicle's own half-size for the chase camera and the boarding range when its bounds are wider than it (a ship framed on its hull, whose bounds reach its farthest wing either side). */
  reach?: number;
  /**
   * A vehicle raced as a pod or a bike: 'box' builds the race box (`raceBox`, width, height and length) beside its own
   * hull, disabled, swapped in while the race drive holds the hull and out again when it lets go (`setRaceHull`).
   * Absent, nothing is built beside the hull.
   */
  hull?: 'mesh' | 'box';
  raceBox?: [number, number, number];
  /**
   * A pack worn on the back (a jetpack): where its wearer's feet and head are in the vehicle's frame, and the middle of the
   * body between them, for somebody of a person's size. It lies on the ground with nobody in it, and while somebody wears it
   * it stands over the ground by their legs (`Vehicle.wear`).
   */
  worn?: { feet: number; head: number; middle: [number, number] };
}

/** A ship's gun: where it fires from and which way in the vehicle's frame at spawn, and the muzzle node it is read from live (a wing that turned carries it). */
export interface ShipGun {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  node?: THREE.Object3D;
  /** The hardpoint the gun's part hangs on (weapon1_pos1), else its muzzle's own name. */
  hardpoint?: string;
  /** A turret's muzzle (fired along the nose, as the turrets do not turn). */
  turret?: boolean;
  /** The chassis slot whose component the gun belongs to (weapon_0), or null for a gun on the hull itself. */
  slot?: string | null;
  /** What this gun fires, from its slot's component (a fitted ship); absent: the ship's `weapon`. */
  weapon?: { name: string; projectile: number; speed: number; range: number } | null;
}

/** The kind a vehicle is, from its name (the game's template or model name). Null when nothing fits. */
export function vehicleKindOf(name: string): VehicleKind | null {
  const n = name.toLowerCase();
  if (/pod_?racer|podracer/.test(n)) return 'podracer';
  if (/speederbike|speeder_bike|swoop|stap|barc|flash_speeder|speeder_ric|ric_920/.test(n)) return 'speederbike';
  if (/at_st|at_rt|at_pt|at_xt|at_at|walker|mech|wheel_bike|droideka|tank|hailfire|atst/.test(n)) return 'ground';
  if (/jetpack|gunship|airspeeder|xj6|xj_6|starfighter|air_?speeder|flying/.test(n)) return 'flyer';
  if (/landspeeder|speeder|hover|skiff|levitator|koro|organa|tantive|usv5|v35|x31|x34|xp38|ab1|av21|sorob|lars|luke|bail/.test(n)) return 'flyer';
  return null;
}

/**
 * How a big hull's turn falls off with its size (ours, the owner's to judge: every hull over 18 m used to turn at one
 * rate, a capital ship as fast as a gunboat). A hull whose larger of length and height is over `from` metres turns at
 * `(from / size) ^ power` of a big hull's rate, never under `least` of it: a 150 m corvette about two fifths, a 1.6 km
 * Star Destroyer the least. Read when a hull is spawned, so a change reaches the next one stood
 * (`__debug.bigShipTurn({ ... })`).
 */
export const BIG_SHIP_TURN = { from: 40, power: 0.7, least: 0.06 };

/** The share of a big hull's turn rate a hull of this size keeps (`BIG_SHIP_TURN`); 1 at or under `from` metres. */
export function bigShipTurnShare(size: number, tune = BIG_SHIP_TURN): number {
  if (!(size > tune.from)) return 1;
  return Math.max(tune.least, (tune.from / size) ** tune.power);
}

/**
 * How far under the height it is asked for a hull settles on its springs: a quarter of that height, and never less than
 * this many metres. So one asked for `SETTLE_LEAST` lies on the ground.
 */
const SETTLE_SHARE = 0.25;
export const SETTLE_LEAST = 0.15;

/** Whether a flyer is a hover car (a landspeeder, a skiff) rather than an aircraft. */
export function isHoverCar(name: string): boolean {
  return !/jetpack|gunship|airspeeder|xj6|xj_6|starfighter|air_?speeder|flying/.test(name.toLowerCase());
}

/**
 * The handling for a kind, sized to a model's bounds; `animal` marks a ground vehicle that is a mount rather than a
 * machine, and `hoverCar` says whether a flyer is a hover car or an aircraft (the garage's table, `vehicleKinds.ts`;
 * left out, the name decides, as it always did). `big` says whether a ship is a big one (`isBigShip`; left out, its length does).
 */
export function specFor(kind: VehicleKind, id: string, label: string, bounds: VehicleSpec['bounds'], { animal = false, hoverCar: hoverCarSaid, big: bigSaid }: { animal?: boolean; hoverCar?: boolean; big?: boolean } = {}): VehicleSpec {
  const length = bounds.max[2] - bounds.min[2];
  const height = bounds.max[1] - bounds.min[1];
  const seat: [number, number, number] = [0, bounds.min[1] + height * 0.62, -length * 0.08];
  const base = { id, label, kind, bounds, seat, fly: null as VehicleSpec['fly'], animal };
  switch (kind) {
    case 'podracer':
      return { ...base, mass: 900, hover: 1.2, maxSpeed: 85, boostSpeed: 125, reverseSpeed: 6, accel: 30, brake: 45, turnRate: 1.7, turnAuthorityAt: 10, grip: 1.3, bank: 0.55, boost: 'heat', hop: false };
    case 'speederbike':
      // A bike past 75 km/h is unruly on this ground: 65 flat out, 75 on the boost.
      return { ...base, mass: 320, hover: 0.65, maxSpeed: 18, boostSpeed: 21, reverseSpeed: 6, accel: 14, brake: 24, turnRate: 2.3, turnAuthorityAt: 4, grip: 2.8, bank: 0.45, boost: 'burst', hop: true };
    case 'ground':
      return animal
        ? { ...base, mass: 700, hover: 0.15, maxSpeed: 14, boostSpeed: 20, reverseSpeed: 3, accel: 8, brake: 14, turnRate: 1.6, turnAuthorityAt: 0, grip: 9, bank: 0, boost: 'burst', hop: true }
        : { ...base, mass: 2600, hover: 0.2, maxSpeed: 9, boostSpeed: 9, reverseSpeed: 3, accel: 5, brake: 10, turnRate: 1.1, turnAuthorityAt: 0, grip: 10, bank: 0, boost: 'none', hop: false };
    case 'flyer': {
      const hoverCar = hoverCarSaid ?? isHoverCar(id);
      return {
        ...base,
        mass: 800,
        hover: 0.5,
        // A landspeeder keeps to the bikes' pace; an aircraft flies.
        maxSpeed: hoverCar ? 17 : 70,
        boostSpeed: hoverCar ? 21 : 95,
        reverseSpeed: 8,
        accel: hoverCar ? 16 : 22,
        brake: 22,
        turnRate: 1.5,
        turnAuthorityAt: 4,
        grip: hoverCar ? 2.2 : 1.6,
        bank: 0.35,
        boost: 'burst',
        hop: false,
        // A flying car climbs slowly and not far; a gunship or an airspeeder is an aircraft.
        fly: hoverCar ? { climb: 6, ceiling: 60, floor: 0.5 } : { climb: 14, ceiling: 260, floor: 0.5 },
      };
    }
    case 'ship': {
      // Sized by length: a fighter is nimble, a freighter ponderous. Speeds are what the ground can
      // show; space flight is for later.
      const big = bigSaid ?? length > BIG_SHIP;
      // A pack's bounds may carry their corners swapped (the BOX lesson), so the size is taken as a magnitude.
      const turnShare = big ? bigShipTurnShare(Math.max(Math.abs(length), Math.abs(height))) : 1;
      return {
        ...base,
        ship: true,
        big,
        inertia: big ? 1.4 : 0.55,
        mass: big ? 40000 : 9000,
        hover: 1.5,
        maxSpeed: big ? 90 : 140,
        boostSpeed: big ? 130 : 220,
        reverseSpeed: 6,
        accel: big ? 14 : 30,
        brake: big ? 18 : 40,
        turnRate: big ? 0.5 * turnShare : 1.1,
        turnAuthorityAt: 0,
        grip: 1,
        bank: big ? 0.5 : 1.0,
        boost: 'burst',
        hop: false,
        // Hovering, the ship rises and sinks on the keys at a VTOL's pace; in flight the stick has it.
        // Pass 3, wave 2 (maker B): its ceiling the ships' dial over the low deck's fair-weather top (`deck`), never under 1,500 m.
        fly: { climb: big ? 6 : 10, ceiling: 1500, floor: 1.5, deck: true },
      };
    }
  }
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const p = new THREE.Vector3();
const rel = new THREE.Vector3();
const av = new THREE.Vector3();
const lv = new THREE.Vector3();
const tmp = new THREE.Vector3();
const lat = new THREE.Vector3();
const alpha = new THREE.Vector3();
const qInv = new THREE.Quaternion();
const e = new THREE.Euler();
const qTmp = new THREE.Quaternion();
const axis = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
/** No motion, for a held hull's velocities (Rapier reads it and keeps nothing). */
const STILL = { x: 0, y: 0, z: 0 } as const;
const torque = new THREE.Vector3();
/** Scratch for the wings' colliders and the live muzzles: nothing is allocated per frame. */
const noseTmp = new THREE.Vector3();
const muzzleQ = new THREE.Quaternion();
const wingInv = new THREE.Matrix4();
const wingRel = new THREE.Matrix4();
const wingP = new THREE.Vector3();
const wingQ = new THREE.Quaternion();
const wingS = new THREE.Vector3();
const wantUp = new THREE.Vector3();
const right = new THREE.Vector3();
/** Scratch for the landing: the floor samples, the plane fitted to them, and the pose it gives. */
const floorSamples = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const floorTaken: THREE.Vector3[] = [];
const floorPlane: FloorPlane = { a: 0, b: 0, c: 0 };
const footWorld = new THREE.Vector3();
const holdWorld = new THREE.Vector3();
const holdTurn = new THREE.Quaternion();
/**
 * Scratch for a set-down in space, where the surface has an up of its own: the one ray every look re-uses,
 * the points it found under the hull, and the vectors the pose is built from. Nothing is allocated per step.
 */
const spaceRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
const spaceSamples = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const spaceTaken: THREE.Vector3[] = [];
const spaceDown = new THREE.Vector3();
const spaceNose = new THREE.Vector3();
const spaceAcross = new THREE.Vector3();
const spaceUp = new THREE.Vector3();
const spacePoint = new THREE.Vector3();
const spaceFrom = new THREE.Vector3();
const spaceHit = new THREE.Vector3();
const spaceNormal = new THREE.Vector3();
const ONE_SCALE = new THREE.Vector3(1, 1, 1);
/**
 * Velocity lost in one step past which a vehicle on its springs has hit something (m/s); what is lost beyond it is what hurts
 * (`HULL_RULE`). A little over a flying ship's (`SHIP_HIT_LOSS`), whose speed is told it: a brake, a slope and its own springs take
 * some off this one in a step as well.
 */
const HIT_THRESHOLD = 6;
/** How thick (m, from the middle) the body of whoever wears a pack is where it meets walls and roofs: a person across the shoulders, front to back. */
const WEARER_THICK = 0.25;
/**
 * How long (s) a scrape keeps a flying hull's command off the wall it touched, so that it slides along it and is not driven into
 * it at every step, and the most a scrape is shown as (m/s, for the sparks). As in a race, by numbers of their own: the race's are
 * `RACE_TUNE.scrapeHold` and the 20 its drive shows a scrape at (raceDrive.ts).
 */
const SCRAPE_HOLD = 0.2;
const SCRAPE_SHOWN = 20;
/**
 * In that moment (`alongScrape`): how fast a hull is eased out of a wall it was driven into (m/s; or as fast as it went in, where
 * that was faster); in the last seconds of it, how fast it leans on the wall to feel whether that is still there; and how much of
 * that lean the wall must take off it to be felt (m/s: a quarter, for a wall gives way a little).
 */
const SCRAPE_OUT = 5;
const SCRAPE_FEEL = 0.06;
const SCRAPE_LEAN = 2;
const SCRAPE_FELT = SCRAPE_LEAN / 4;
/** What the air takes of a body's speed (a share a second; the engine's linear damping). */
const AIR_DRAG = 0.12;
/**
 * What a wall must take off a flying hull for it to be at one at all (m/s), over what the air takes of its speed in a step (a
 * share). Pressed at less than this into a wall it sinks into it, for the engine gives way a little at every step; and what no
 * crash would count (`SHIP_HIT_LOSS`) is a scrape already.
 */
const SCRAPE_LEAST = 1;
const AIR_TAKES = AIR_DRAG * FIXED_DT;
/** Further than this between two frames (m) a hovering ship was put there and did not go there: the most steps a frame takes (4) at 90 m/s. */
const DRAWN_ON = 6;
/**
 * A ship is held short (`heldShort`) when it went less than this share of what it was told to in a step (it meets the thing somewhere
 * along that step, and by the next has none of it left), and its turn waits so many steps before it is turned for one again: the
 * touch comes with the first after it, or, on a corner, with the second.
 */
const SHORT_OF = 0.4;
const SHORT_WAITS = 2;
/** A hover machine in the air: the share of its weight the repulsor still carries, the fall (m/s) it settles to, and how high over the ground it still does so. */
const GLIDE_LIFT = 0.5;
const GLIDE_FALL = 5;
const GLIDE_CEILING = 30;
/** Speed (m/s) a step may take off a flying hull before it counts as having hit something. */
const SHIP_HIT_LOSS = 5;
/**
 * The fastest the physics engine moves a body: Rapier cuts every linear velocity to 400 m/s (times its
 * integrationParameters.lengthUnit, 1 here; measured). A velocity asked past it is cut each step, which the hit test
 * reads as a crash. 399 keeps an invented metre a second under it.
 */
export const BODY_SPEED_CAP = 399;
/** How long (s) the contacts, and not the pilot, have a flying hull after a crash. */
const SHIP_HIT_FREE = 0.4;
/**
 * How fast (m/s) the engine may put a ship out of a wall it came at slower than that (`notThrown`): as fast as the ends of a ship
 * of 30 m swing when it turns, or it would sink on into it; and what a step may add to that (m/s), which a falling ship gains.
 */
const PUT_OUT = 12;
const PUT_MORE = 0.2;
/**
 * Two ships' outlines are several parts each, which meet one after another, a wing first and the body behind it (`restOfBlow`):
 * the least a later step must take off the hull to be more of the blow, and the least that is charged at once (m/s: over what
 * the damping takes in a step, or two hulls rubbing along).
 */
const SHIP_BLOW_LEAST = 1;
/**
 * A ship skidding on its gear (`stepSkid`): how near the floor its foot counts as on it (m), how far ahead it reads the floor
 * (s), how fast it closes on it (1/s), and how much faster than the floor it must rise to leave it (m/s).
 */
const SKID_GAP = 0.3;
const SKID_LOOK = 0.1;
const SKID_FOLLOW = 8;
const SKID_HOP = 1;
/** How much of the ground's slope a hover kind takes on: 1 lies flat on it, 0 stays level. */
const SLOPE_FOLLOW = 0.85;
/** How hard a hull is turned back toward the way it wants to stand (a turning acceleration per unit of lean). */
const RIGHTING = 40;

/**
 * How a machine on its springs keeps its feet, and how its speed comes down when its top speed drops
 * under it. The owner's rule is that a speeder may go over in the air and never on the ground.
 *
 * The springs used to push at the four corners of the underside. The middle of the mass sits at the
 * middle of the box, so once a hull leaned past the angle whose tangent is the corner's reach over
 * half the height (32 degrees on a speeder bike, 21 on a STAP, 46 to 66 on a pod), all four corners
 * stood on the same side of the mass and every spring rolled it further over: measured with this very
 * class over a heightfield, a bike flipped eleven times in forty seconds on rolling hills, all four
 * springs touching the ground the whole way over. Pushed at the corner raised along the hull's own up
 * to the height of the mass, a spring can only ever level the hull against the ground under it, so
 * that is where they push now; in the air nothing changes, as no spring reaches the ground there.
 *
 * Beside that, a guard for the rule itself, on the ground only and only while the hull is still the
 * right way up: the righting is steered by the angle rather than its sine (the sine peaks at a right
 * angle and fades past it), and any turning that would carry the hull past `tipLimit` from the way it
 * wants to stand is taken away. A hull that comes down on its back after a jump is left on its back,
 * and its rider is thrown after a moment, as before.
 *
 * The cap: a top speed that falls under the hull (a boost let go, an engine burnt out) was snapped in
 * one step, and the next step's hit test read the speed it took off as a crash: a pod let off its
 * boost lost 40 m/s at once, the hull took the whole of it and blew up under its rider. Now the cap
 * comes down at the hull's own brake from the speed it has, as a ship's cruise does, and what it
 * takes off is the update's own doing, which the hit test no longer counts.
 *
 * `springsAt: 'corner'`, `tipLimit: 0`, `rightByAngle: false` and `easeCap: false` together are the
 * old rules, to put side by side (`__debug.hover`). The 50 degrees are ours.
 */
export const HOVER_TUNE = {
  /** Where each spring pushes: 'mass', its corner raised to the height of the hull's middle; 'corner', the underside, as it was. */
  springsAt: 'mass' as 'mass' | 'corner',
  /** On the ground, the furthest a hull may lean from the way it wants to stand (degrees); 0 turns the guard off. */
  tipLimit: 50,
  /** On the ground, the righting grows with the lean itself rather than its sine. */
  rightByAngle: true,
  /** A top speed that falls under the hull comes down at its brake; false snaps it in one step, as it was. */
  easeCap: true,
};
/** Where a spring pushes this step: scratch, so nothing is made per corner. */
const springAt = new THREE.Vector3();
/** Every vehicle's colliders by handle, so a hull that hit something can tell another ship from a station. Filled by the constructor, emptied by dispose. */
const HULLS = new Map<number, Vehicle>();
/** The hulls standing still on their springs, with no walls round them (`Vehicle.still`): what a moving hull wakes on its way (`wakeNear`). */
const STILL_HULLS: Vehicle[] = [];
/** A hull standing still that has gone less than this in a second (m, at its middle or its ends) is only creeping on its springs (`stepStill`). */
const STILL_CREEP = 0.01;
/** Slower than this (m/s) a hull nobody flies, with walls against it, is being worked at by them and not going anywhere (`stepWedged`). */
const WEDGED_SLOW = 2;
/** Slower than this (m/s) a ship in the air hangs there and is going nowhere (`flyOn`). */
const HANGS = 1;
/** How far a ship left in flight goes on (m), past all one sees from where it was left: over open sea or out in space nothing else would end it. */
const LEFT_FAR = 8000;
/** What the engine writes a body's place, turn and speeds into for the still rule, every update of every hull: kept, so none is made. */
const bodyAt = { x: 0.5, y: 0.5, z: 0.5 };
const bodyTurn = { x: 0.5, y: 0.5, z: 0.5, w: 0.5 };
const bodyGo = { x: 0.5, y: 0.5, z: 0.5 };
/** What a step took off a hull that hit something, the way it took it (into what was met), and how it and another came together: written on a hit. */
const hitLost = new THREE.Vector3();
const hitBy = new THREE.Vector3();
const hitWay = new THREE.Vector3();
/**
 * What a hull that hit something met (`Vehicle.strike`): the way straight into it, how deep in it the hull is (m, under nought: how
 * far off), the ship it is, or the body it belongs to, how fast the two came together that way, what the other ship lost (m/s),
 * whether it was only a seam of the wall the hull went along, and whether it met nothing at all and was shoved (a Force power). `on`
 * is the shape it touched and `points` counts the places of the touch, which are in `hitPoints` (x, y, z each, on that shape); the
 * wall is told by `wall` and `wallWay` as `way` and `deep` tell of the touch, and by a place on its face.
 */
const met = {
  way: new THREE.Vector3(),
  deep: 0.5,
  points: 0,
  on: null as RAPIER.Collider | null,
  ship: null as Vehicle | null,
  body: null as RAPIER.RigidBody | null,
  into: 0.5,
  theirs: 0.5,
  seam: false,
  shoved: false,
  wall: 0.5,
  wallWay: new THREE.Vector3(),
  wallAt: new THREE.Vector3(),
};
const hitPoints = new Float64Array(24);
const hitPoint = new THREE.Vector3();
const hitTurn = new THREE.Quaternion();
const seamRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
/** The least a touch must face the way the speed was taken to be what took it (a cosine: 45 degrees; any friction leans it a little). */
const MET_ALIKE = 0.7;
/** Two walls face one another across a hull when the ways into them are this far apart (a cosine: 102 degrees; a seam's is square to its wall's). */
const CLOSED_IN = -0.2;
/**
 * A hull is at a wall from this far off it (m), about what it keeps as it slides. What stops it and stands no further out of the
 * wall's face than `SEAM_FLAT` (m) is a seam of the wall, and the hull is eased as far off it, or it would only meet the same one again;
 * a ledge stands out further. The tip of a nose touches the wall round a corner no further out than that either, so there is a look
 * for whatever stands `SEAM_LOOK` (m) out of it besides. Where the engine has lost the touch and none of that can be asked, what
 * stops it twice within `SEAM_PLACE` (m) is a post: less than the walls' triangles are wide, more than it bounces off in a step.
 */
const WALL_NEAR = 0.05;
const SEAM_FLAT = 0.1;
const SEAM_LOOK = 0.3;
const SEAM_PLACE = 0.5;
/** Two touches whose ways are no further apart than this (a cosine: 8 degrees) are on one face. */
const SAME_FACE = 0.99;

/** The place of the touch `m`'s point `k` on `other`'s own surface (world): kept, so it is read before the next is asked. */
function placeOn(m: RAPIER.TempContactManifold, flipped: boolean, k: number, other: RAPIER.Collider): THREE.Vector3 {
  if (flipped) m.localContactPoint1(k, hitPoint);
  else m.localContactPoint2(k, hitPoint);
  return hitPoint.applyQuaternion(other.rotation(hitTurn) as THREE.Quaternion).add(other.translation(bodyAt) as THREE.Vector3);
}

/**
 * Whether what stopped the hull (`hitPoints`) lies in the face of the wall it goes along (`met.wallAt`, `met.wallWay`) and nothing stands
 * out of that face there: a look along the wall, `SEAM_LOOK` out from it, past each place of the touch. Asked only on a hit.
 */
function inFace(): boolean {
  const along = hitBy.copy(met.way).addScaledVector(met.wallWay, -met.way.dot(met.wallWay));
  const slips = along.length() > 0.05;
  along.normalize();
  for (let k = 0; k < met.points; k++) {
    if (Math.abs(hitPoint.fromArray(hitPoints, 3 * k).sub(met.wallAt).dot(met.wallWay)) > SEAM_FLAT) return false;
    if (!slips || !met.on) continue;
    seamRay.origin = hitPoint.add(met.wallAt).addScaledVector(met.wallWay, -SEAM_LOOK).addScaledVector(along, -SEAM_LOOK);
    seamRay.dir = along;
    if (met.on.intersectsRay(seamRay, 2 * SEAM_LOOK)) return false;
  }
  return true;
}

/** What the engine answers a ship that looks ahead for shells in (`keepOffShells`). */
const shellGo = { x: 0.5, y: 0.5, z: 0.5 };
const shellTurn = new THREE.Quaternion();
const shellWay = new THREE.Vector3();
const shellMid = new THREE.Vector3();
const shellGone = new THREE.Vector3();
const shellAsk = new THREE.Vector3();
const shellPose = new THREE.Quaternion();
const shellHit = new RAPIER.ColliderShapeCastHit(null as unknown as RAPIER.Collider, 0.5, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
/**
 * How often a hull near a shell is asked whether it is inside (s): a ship held by one for less is not seen to be. And how often one
 * let go in the air among things is asked whether it is out of them (`setGhost`).
 */
const INSIDE_EVERY = 0.1;
/**
 * A hull on its springs is held at a wall when for `PRESS_AFTER` (s: longer than any takes to get under way) its engine has pushed it
 * and it goes that way slower than `PRESS_SLOW` (m/s), or it has been steered to turn faster than `PRESS_TURN` (rad/s) and turns at
 * under a third of what is asked. The wall is asked for every `PRESS_EVERY` (s) then, and `PRESS_LEAN` is the share of the push that
 * still goes into it: a tenth, which the weakest steering turns against.
 */
const PRESS_AFTER = 0.25;
const PRESS_SLOW = 0.5;
const PRESS_TURN = 0.2;
const PRESS_EVERY = 0.1;
const PRESS_LEAN = 0.1;
/**
 * A hull that has gone no further than `OUT_GONE` (m) nor turned past `OUT_TURNED` (the squared cosine of half of it: 11 degrees) has
 * got nowhere (`stepOut`); one that flies asks to be let out with its stick over past `OUT_STICK` (a share of all of it: half, where
 * a hand that only holds a course does not have it). Let out, it is at a place of its way in from `OUT_NEAR` (m) off, passes over one
 * it has not come to `OUT_LATE` (s) after it should have, and is asked every `OUT_EVERY` (s) whether it is free, once it has gone
 * `OUT_LEAST` (m).
 */
const OUT_GONE = 0.5;
const OUT_TURNED = 0.99;
const OUT_STICK = 0.5;
const OUT_NEAR = 0.1;
const OUT_LATE = 0.5;
const OUT_EVERY = 0.1;
const OUT_LEAST = 1;
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
/** A ship that goes less than this in a step (m) is stopped by its contacts alone, and one that would go into a shell is let go this much further than touching it (m), so that they have it. */
const SHELL_AHEAD = 0.5;
const SHELL_INTO = 0.05;
/** How many times over what is left of its speed is asked about, and how much of it (m/s) is no matter. */
const SHELL_TRIES = 10;
const SHELL_SLACK = 0.1;

/**
 * The vehicle a collider belongs to, or null: how the grapple's dart and mark tell a hull it struck from anything else
 * (a lookup in the map the constructor fills and `dispose` empties, so a disposed hull's colliders answer null).
 */
export function vehicleOfCollider(handle: number): Vehicle | null {
  return HULLS.get(handle) ?? null;
}

/** A hull's weight as its box has it: the mass, its inertia about its own axes, and its centre in the vehicle's frame. */
interface HullMass {
  m: number;
  inertia: THREE.Vector3;
  centre: { x: number; y: number; z: number };
}

/** The hull's whole weight on one collider standing at `at`, turned by `turn`: the mass properties are in the collider's own frame, so the box's centre is moved back into it. */
function weigh(desc: RAPIER.ColliderDesc, mass: HullMass, at: THREE.Vector3, turn: THREE.Quaternion): void {
  const c = new THREE.Vector3(mass.centre.x, mass.centre.y, mass.centre.z).sub(at).applyQuaternion(turn.clone().invert());
  desc.setMassProperties(mass.m, { x: c.x, y: c.y, z: c.z }, { x: mass.inertia.x, y: mass.inertia.y, z: mass.inertia.z }, { x: 0, y: 0, z: 0, w: 1 });
}

/** A pull's impulse and where it is put, handed over by the one caller in kept records (`Vehicle.pulled`). */
export interface PullVector {
  x: number;
  y: number;
  z: number;
}

export class Vehicle {
  readonly group = new THREE.Group();
  readonly seat = new THREE.Object3D();
  readonly body: RAPIER.RigidBody;
  readonly pos = new THREE.Vector3();
  groundedPoints = 0;
  speed = 0;
  /** The steering in effect this step, -1 left to 1 right, keys and mouse together. */
  steer = 0;
  /** Over water rather than ground this step. */
  onWater = false;
  /** A ship: the speed the throttle has built (m/s), and its attitude in flight (free to roll and loop). */
  cruise = 0;
  /** Metres it still goes on by itself, left in flight (`flyOn`); nought on every other. */
  private leftFor = 0;
  /**
   * A ship: the plain top (m/s, space's doubling in) at its last step in flight, and the top it stood
   * at before its own numbers last lowered it (a nebula's hold on the engines, a part knocked down),
   * kept until the cruise is down to the new top: a cruise in between eases down at the brake.
   */
  private lastPlainTop = 0;
  private easeFrom = 0;
  readonly attitude = new THREE.Quaternion();
  /** The virtual stick the mouse moves (-1 to 1, self-centring) and the turning rates it has built (rad/s). */
  readonly stick = new THREE.Vector2();
  readonly spin = new THREE.Vector3();
  /** A ship in free flight this step (not on its landing gear). */
  airborne = false;
  /** A ship that just flew into the ground: the speed it hit at, read once by the game for the damage. */
  crashed = 0;
  /** On its back now, and for long enough that the rider is thrown. */
  upsideDown = false;
  flipped = false;
  private overFor = 0;
  /** How far the hull leaned from the way it wants to stand on the last step on its springs (rad), for the console. */
  lean = 0;
  /**
   * The top speed the hull was held to on the last step on its springs (m/s): the spec's, or on its way
   * down to it at the brake after the spec's fell under the hull (HOVER_TUNE.easeCap). Infinity before
   * the first step, so a hull that arrives moving is never snapped.
   */
  speedCap = Infinity;

  /** Turn a machine on its back the right way up where it lies (E on it), as a Halo warthog is flipped. */
  rightSelf(): void {
    this.takeHold();
    const s = this.spec;
    e.set(0, this.heading, 0, 'YXZ');
    q.setFromEuler(e);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    const height = s.bounds.max[1] - s.bounds.min[1];
    this.pos.y += height * 0.5 + s.hover;
    this.body.setTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.overFor = 0;
    this.flipped = false;
    this.upsideDown = false;
    this.skipHitCheck = true;
  }
  /** The cockpit, in the model's frame, for the first-person view: a hardpoint's place or the front of the hull. */
  cockpit: [number, number, number] | null = null;
  /** The boost meter: a burst's charge left, or a heat boost's heat, 0 to 1. */
  meter = 0;
  /** A heat boost that has burnt out: seconds until the engine comes back. */
  overheated = 0;
  boosting = false;
  /** Flyers: the height above the ground held, within the spec's floor and ceiling. */
  altitude = 0;
  /** The hull's condition: hard hits take from it, and at nothing the vehicle is done for. */
  hp = 100;
  readonly maxHp = 100;
  /**
   * A flow cannot hurt this hull: the client's own terrain table names its template. Joined once,
   * when the vehicle is spawned (`lavaImmuneTemplate` in `src/world/lavaImmunity.ts`), never looked
   * up in a frame; false for anything with no garage entry behind it (the placeholder, a stand-in
   * for a hull another player flies), which is right, since none of those stands in a flow.
   */
  lavaImmune = false;
  /**
   * Nothing hurts this hull: no blow, no bolt, no collision, no crash. A shuttle drawn on its travel rig,
   * which carries passengers and is nobody's to shoot out from under them; it never joins the fight
   * either (`joinsTheFight` in shipCombat.ts).
   */
  invulnerable = false;
  /**
   * Whatever flies this hull keeps its own line over the ground, so flyShip leaves the ground to it: no
   * easing of the nose near the ground or the ceiling, no crash, no floor under a sinking hull. A shuttle's
   * own clips dip under the raw ground where the game's did, and its pilot plans its height itself.
   */
  groundByPilot = false;
  /** The travel rig this hull is built on (a shuttle's), whose clips pose its struts and its door; null for anything else. */
  rig: import('./rigHull').RigHull | null = null;
  /** The speed lost in a hard hit this step (m/s), read once by the game for the sparks and the damage shown; 0 otherwise. */
  justHit = 0;
  /** Whether that hit was a scrape: sparks, a little off the hull, and nobody aboard is jolted by it. */
  scraped = false;
  /** In flight, the velocity the last step was told to fly at; what the step took off it is a hit. */
  private readonly commanded = new THREE.Vector3();
  private commandedValid = false;
  /** Seconds left in which the contacts, not the throttle, have the hull after a crash. */
  private hitCooldown = 0;
  /** How fast (m/s) this ship's last update left it, or Infinity where that says nothing: held, struck, pulled or put somewhere else (`notThrown`). */
  private leftWith = Infinity;
  /**
   * A scrape: the seconds left in which the flight's command is kept off what it touched (under nought, how long since), the way
   * into that, how deep in it the hull still is (m), and the speed this touch has been charged for, nought with none going on
   * (`stepScrape`). A pilot who presses on into a wall slides along it in one long touch, charged once.
   */
  private scrapeFor = 0;
  private readonly scrapeWay = new THREE.Vector3();
  private scrapeDeep = 0;
  private scrapeTaken = 0;
  /** Where the hull was when, in this same touch, it was last stopped by what was taken for a seam of the wall it goes along (`strike`). */
  private readonly seamAt = new THREE.Vector3().setScalar(Infinity);
  /** The ship its last blow was with, while that blow may still be going on: the speed it has been charged for, and what it flew at a step ago (`restOfBlow`). */
  private blowWith: Vehicle | null = null;
  private blowTaken = 0;
  private readonly blowSeen = new THREE.Vector3();
  /** A collision another ship found first and worked out for this one (m/s lost), shown as this hull's `justHit` on its next step when it had not stepped yet this frame. */
  private keptHit = 0;
  private keptScrape = false;
  /** `Physics.steps` when this vehicle last stepped: whether it has stepped in the frame another ship's collision is found. */
  private steppedAt = -1;
  /** How many steps the engine has made since this vehicle's own last one (told as one on a frame with none, `idle`), and how far one of them moved it (m). */
  private ran = 1;
  private idle = false;
  private readonly went = new THREE.Vector3();
  /** How many steps running the engine has held it short of where it was told to go and told it of nothing; the last turn it got on with; and whether, along a wall, it is kept to that (`turnBy`). */
  private short = 0;
  private readonly freeTurn = new THREE.Quaternion();
  private pinned = false;
  /** The share of its speed a hull goes at: 1, but for a wreck that was got going where it lay and has seen no garage since (`setLimp`). Started on a fraction, which it may come to hold, and made 1 as the hull is made. */
  limp = 1.5;
  setLimp(share: number): void {
    this.limp = share;
    this.race?.slow(share, this);
  }
  /** At no hull left: the game blows it up and takes the rider off. */
  get destroyed(): boolean {
    return this.hp <= 0;
  }
  private readonly prevVel = new THREE.Vector3();
  private prevVelValid = false;
  /**
   * The downward speed (m/s, never negative) a grappling rope's pull put on the hull (`pulled`) that the hull still falls
   * with: the hard floor reads the fall less this, and only while it is not nought, so a rope hauling a parked speeder down
   * against the ground is not taken for a fall onto it. Each update holds it to the hull's own downward speed then and
   * lets it go once the hull falls no more (a pull's speed can take a few steps to bring a corner under the ground, while
   * the springs slow it). Nought on every hull nobody ropes.
   */
  toldDown = 0;
  /** Raised each time the garage refits the hull (a part swapped, the paint changed): a grapple anchored on it lets go. */
  refits = 0;
  /** A step whose own impulse (a hop, a spawn) must not read as a hit. */
  private skipHitCheck = true;
  private hopCd = 0;
  private readonly hoverPoints: THREE.Vector3[];
  /** The collider's centre in the model's frame, where the ground rays start (inside the body, so a buried corner still finds the ground). */
  private readonly centre: THREE.Vector3;
  /** The body's angular inertia about its own axes, so a torque can be asked for as a turning acceleration whatever the size. */
  private readonly inertia: THREE.Vector3;
  /** Half the footprint's longer side: the distance from the centre to the side, for mounting and placing. */
  readonly radius: number;
  /** The game's hardpoint names the model carries (hp:<name> nodes), for finding seats and engines. */
  hardpoints: string[] = [];
  /** Something to move with the vehicle (an animal's mixer, a pod's own clips). */
  onUpdate: ((dt: number, v: Vehicle, drive: DriveInput | null) => void) | null = null;
  /** A ship's interior, a room of its own inside the hull, once loaded. */
  interior: import('./interior').ShipInterior | null = null;
  /** The cockpit frame drawn around the pilot (the game's cockpit file), hung in the hull at the cockpit point; shown while someone is at the controls. */
  cockpitFrame: THREE.Object3D | null = null;
  /** The first-person view's offset from the cockpit point, from the cockpit file (its 1OFF, X mirrored as the converter mirrors the model). */
  cockpitOffset: [number, number, number] = [0, 0, 0];
  /**
   * The share of `cockpitOffset` the view takes (COCKPIT_OFFSET_SHARE: the B-wing's half, 1 elsewhere). The seated body
   * follows it: Player.syncMount hangs the body from cockpitEye() less the whole offset plus the file's own 1OFF, which is
   * this same point while `cockpitOffset` is the whole 1OFF.
   */
  cockpitShare = 1;
  /** A ship from the ships pack: the pilot's eyes go to the cockpit eye (cockpitEye()) and the body sits on the seat under it. */
  eyeSeat = false;
  /** Where the cockpit eye came from, for the console: 'hp:camera', 'frame middle', 'chair', 'bridge', 'hardpoint <name>' or 'hull'. */
  eyeSource = 'hull';
  /** How far under the cockpit eye the frame's seat cushion is (metres) as the body is placed by it: null under SEAT_RULE's 'eyes' (the eyes on the eye), or with no cushion found. */
  seatDrop: number | null = null;
  /** The cushion measured under the cockpit eye (metres), whatever the rule; null when none was found. For the console and a switch of SEAT_RULE. */
  cushionDrop: number | null = null;
  /** A seated rider not drawn: a ship without a cockpit frame, where the game never drew a pilot. */
  riderHidden = false;
  /** A correction of the body under the eye, in the hull's frame: the frame's COCKPIT_BODY_NUDGE, then __debug.seat's. The eye stays put. Lost when the hull is spawned again (travel, respawn). */
  readonly bodyNudge: [number, number, number] = [0, 0, 0];
  /** The engines as they are drawn (`engineLook.ts`), their thrust stepped by the vehicle's update; null for what shows none. */
  engineShow: import('./engineThrust').EngineShow | null = null;
  /** The engines' nozzles (empty for an animal), for the moving air. The exhaust leaves along the group's -Z, the nose being +Z. */
  readonly engines: EngineSpot[] = [];
  /** How hard the engines blow this step, for the moving air: 0 off, 1 flat out, up to 1.6 boosting; halved while overheated. Set by `runEngines`. */
  engineHeat = 0;
  /** A ship's guns: each one's muzzle node (read live by `muzzle`), and where it fired from and the way it pointed at spawn, in the vehicle's frame. */
  guns: ShipGun[] = [];
  /** Seconds until the guns can fire again, and which gun fires next. */
  gunCooldown = 0;
  gunNext = 0;
  /** The colour of the ship's plain bolts: green for the Empire's, red for everyone else's. One drawn as the game's own effect has that effect's (`boltColour`). */
  boltColor = 0xff4a2a;
  /** How the rider sits, the game's rider pose (vehicle_speeder_bike, saddle_body2_wide, space_sitting): the riding clip's selector value. */
  riderPose: string | null = null;
  /** The garage entry this was spawned from, so it can be spawned again elsewhere (a ship carried into space). */
  def: import('./garage').VehicleDef | null = null;
  /** In a space zone: no ceiling, no landing, twice the speed. */
  space = false;
  /**
   * The seat is where the rider's pelvis goes rather than the rider's origin: the riding clip's
   * own root offset is taken off, so a pose authored for a chair whose origin is under the seat
   * (space_sitting, half a metre below the pelvis) still lands the pelvis on the seat. A vehicle
   * from the game keeps the game's own convention: the rider at the vehicle's origin, the clip's
   * root offset placing the pelvis (a speeder bike's rider hardpoint is exactly its clip's root).
   */
  seatPelvis = false;
  /** The seat rides a bone of the model's skeleton (an animal's back), so the rider moves with its gait; its world turn is then the rider's. */
  seatFollows = false;
  /**
   * A pod's seat riding its cockpit joint: that joint's place in the vehicle's frame when the seat was
   * hung (the idle's first frame), through which `__debug.seat` nudges and reads it in the vehicle's
   * frame (`nudgeSeat`, `seatInVehicle` in podSeat.ts). Null for every other seat.
   */
  seatBind: THREE.Matrix4 | null = null;
  /** A pod's engines and cockpit on springs of their own, on its model's joints (`podRig.ts`, the garage hangs it); null for anything else. */
  podRig: import('./podRig').PodRig | null = null;
  /** Which rule placed a pod's seat (the owner's table, the game's player point, the cockpit joint, the mesh guess); null for anything else. */
  seatRule: import('./podSeat').PodSeatRule | null = null;
  /** A mount's saddle model, hung on the creature (hidden by the world until its shaders are ready). */
  saddle: THREE.Object3D | null = null;
  /** How the rider's seat was found (a creature's): its saddle hardpoint, its own rider point, a guessed saddle, or the back alone. */
  seatFrom: import('./saddle').SeatFrom | null = null;
  /** The gun a ship fires, from the game's weapon table: its projectile (an index into the projectile table), speed and range in metres. */
  weapon: { name: string; projectile: number; speed: number; range: number } | null = null;
  /** The handles of the body's colliders, so a bolt's hit can be traced back to the vehicle. */
  readonly colliderHandles: number[] = [];
  /** Damage taken from bolts since the game last looked (read once by the game, for the pilot's jolt). */
  struck = 0;
  /** The wings that open, each on its own clock (the garage fills it). */
  wings = new WingSet();
  /** How open the wings are on average, for the console. */
  get wingsOpen(): number {
    return this.wings.progress;
  }
  /** The chassis's wing_open_speed_factor (0.95 on the X-wing, advanced X-wing, B-wing, V-wing; 1 elsewhere). */
  wingOpenFactor = 1;
  /** Metres the open wings reach below the closed belly (0 when under WING_DROP_MIN). */
  wingDrop = 0;
  /** Metres of air a planet must leave under the closed belly before the wings open: wingDrop + WING_TIP_ROOM, or 0. */
  wingClearance = 0;
  /** Metres from the closed belly to the ground this step (ships; set by flyShip every step). */
  aboveGround = Infinity;
  /** How far the wings hang below the closed belly now (their drop times how far they have swung). */
  get wingBelow(): number {
    return this.wingDrop * this.wings.reach;
  }
  /** What the garage could not hang, for the console. */
  unhung: string[] = [];
  /** A ship's fitted components, droid and paint, resolved against its chassis; null for anything else (and a pack without fits). */
  fit: import('./shipFit').ResolvedFit | null = null;
  /** The model and the fitted parts hung on it per slot, for a refit; null for anything else. */
  build: import('./shipMounts').ShipBuild | null = null;
  /** The ship's paint (its own copies of the paint materials once it is given custom paint), or null. */
  paint: import('./shipPaint').ShipPaint | null = null;
  /** Hull colliders under a wing's pivot, moved with it. Must stay a field initialiser: hullColliders fills it from the constructor. */
  private readonly movingPieces: { collider: RAPIER.Collider; mesh: THREE.Object3D }[] = [];
  /** The model the constructor was given (the hull, with its parts hung on it), for the wings' report. */
  private readonly hull: THREE.Object3D;
  /** Whether someone is in the hull's rooms; with a pilot at the controls, what clears the glass. */
  occupied = false;
  /**
   * The hull's window panes (glass marked by the converter): each with its solid material, the
   * game's own for a hull with nobody in it, and a clear copy shown while someone is aboard or
   * at the controls, so those outside see in. The clear copies ride on hidden stand-in meshes
   * so the background compile has their shaders ready before the first boarding.
   */
  readonly panes: { mesh: THREE.Mesh; index: number; solid: THREE.Material; clear: THREE.Material }[] = [];
  /** The windows painted on the hull's skin where it has no glass: the skin's own part, and the clear pane drawn in its place, casting nothing, whenever the glass is clear. */
  readonly paintedWindows: { skin: THREE.Mesh; pane: THREE.Mesh }[] = [];
  /** The hull's own parts that have faces standing in the cockpit (`inCockpit`, cockpitShell.ts), each as it is and without them: drawn without while the cockpit is there. */
  readonly cockpitCuts: { mesh: THREE.Mesh; whole: THREE.BufferGeometry; cut: THREE.BufferGeometry }[] = [];
  /** The inside of the metal round such a window (`makeLinings`, garage.ts): shown while the window is clear, to whoever looks in. */
  readonly linings: THREE.Mesh[] = [];
  /** A cockpit its hull has no room for (`HULLS_WITHOUT_ROOM`): what is drawn to the pilot's own eye alone, and what of the hull to every other. Empty for any other ship. */
  readonly seatAlone: THREE.Object3D[] = [];
  readonly outsideAlone: THREE.Object3D[] = [];
  private glassClear = false;
  /** Whether the picture is taken from the seat behind the glass: its pilot looks out through the metal, as always. */
  private fromSeat = false;
  /** Let go: no springs, no righting, no gravity; the body keeps whatever motion it was given (for testing the room inside). */
  drift = false;
  /** The jump holds the hull where it is: no motion, no flight. */
  held = false;
  /** A ship set down: held at its rest pose on the ground, springs off, until the throttle or Space lifts it. */
  landed = false;
  /** A ship's engines: cut, nothing holds it up and it comes down. The throttle or Space starts them again. */
  powered = true;
  /** Why the last put-down was refused (too steep, or water under the hull), for the prompt and the message line; cleared when the ship lifts off or lands. */
  landNote = '';
  /** Metres from the foot to the floor under it, as the last step read it (Infinity with no floor found). */
  footGap = Infinity;
  /** The settle onto the rest pose: seconds left of it, and where it is going. */
  private settleLeft = 0;
  private readonly restAt = new THREE.Vector3();
  private readonly restTurn = new THREE.Quaternion();
  private readonly settleFrom = new THREE.Vector3();
  private readonly settleFromTurn = new THREE.Quaternion();
  /** Seconds the pilot has held the ship down at the bottom of its hover band. */
  private downFor = 0;
  /** Where the hull rests on the ground, in the hull's frame (a ship's landing point, or its underside); null for anything else. */
  readonly foot: THREE.Vector3 | null = null;
  /** Whether that foot is the model's own landing point rather than the middle of its underside (for the report). */
  private footFromPoint = false;
  /**
   * In space: something under the hull to set down on, as the last look saw it, for the prompt. Out there
   * "under" is the hull's own down, so any face of a rock will do, and the hull lands on whichever it is over.
   */
  setDownNear = false;
  /** A set-down asked for out in space, taken on the next step that finds a surface; a second ask while down lifts off. */
  private setDownAsked = false;
  /** What a hull set down in space stands on: its live frame, so a surface that moves carries the hull with it. */
  private landedOn: RAPIER.RigidBody | null = null;
  private readonly landedFrame = new THREE.Matrix4();
  private readonly landedAt = new THREE.Vector3();
  private readonly landedTurn = new THREE.Quaternion();
  /** In a building's rooms: the floor is a ray among what stands still, and the hull ignores the shells. */
  inRoom = false;
  /** The physics the hull is in and the terrain of the step now running, so a floor ray can be cast from the ground functions. */
  private stepPhysics: Physics | null = null;
  private stepGround: ((x: number, z: number) => number) | null = null;
  /**
   * The water surface over a column as the terrain answers it, lava tables and all, and whether that
   * column's liquid is a flow: what the landing refusal reads, kept from the step that was handed them
   * so the console's report can ask the same question between steps. Both are the callers' own bound
   * fields, so nothing is made here.
   */
  private stepLiquid: ((x: number, z: number) => number) | null = null;
  private stepLava: ((x: number, z: number) => boolean) | null = null;
  /** The floor under a point while the vehicle stands in a room: a ray among what stands still. A field, so no closure is made per step. */
  private readonly roomFloorAt = (x: number, z: number): number => this.floorRay(x, z);
  /** A hold on the hull: it is written to this pose before every step, in a frame (a live matrix) or in the world. */
  private holdOn = false;
  private holdFrame: THREE.Matrix4 | null = null;
  private readonly holdPos = new THREE.Vector3();
  private readonly holdQuat = new THREE.Quaternion();
  /** The speed a held hull is said to move at, for whatever reads `speed` (the camera, the sounds): 0 for a hull held still. */
  private holdSpeed = 0;
  /** Drawn this frame between the physics' steps and not at its body's place (the race drive's grip handling, a hovering ship). */
  between = false;
  /** The last two places the steps put a hovering ship's body at, how many steps apart, and the step of the later (`drawBetween`). */
  private readonly stepFrom = new THREE.Vector3();
  private readonly stepFromQ = new THREE.Quaternion();
  private readonly stepTo = new THREE.Vector3();
  private readonly stepToQ = new THREE.Quaternion();
  private stepsApart = 1;
  private stepOf = -1;
  /** It was drawn so on the last frame. */
  private wasBetween = false;
  /** How far past its box what is drawn of it may stand now (m): a pod's pieces on their springs. */
  swing = 0;
  /** How far what is drawn of it moved against its group since the frame before (m), for its shade: a pod's pieces. */
  stir = 0;
  /** Whether something holds the hull at a pose of its own (a landing, and later a dock or a carrier). */
  get holding(): boolean {
    return this.holdOn;
  }

  /**
   * Fix the hull at a pose, in `frame` (another object's live matrix, read every step) or in the world when it is
   * null. Call it again to move it: the pose is written before the physics step, so nothing lags a frame. The hull
   * keeps its colliders, so a body may still walk on it; `setGhost` is the separate question of what may hit it.
   * `speed` is what `speed` reads while it is held there: a hull carried along a path by its holder is moving, and
   * one held still is not.
   */
  hold(frame: THREE.Matrix4 | null, pos: THREE.Vector3, quat: THREE.Quaternion, speed = 0): void {
    this.holdFrame = frame;
    this.holdPos.copy(pos);
    this.holdQuat.copy(quat);
    this.holdSpeed = speed;
    if (!this.holdOn) {
      this.holdOn = true;
      if (this.body.isValid()) this.body.setGravityScale(0, true);
    }
    this.writeHold();
  }

  /**
   * The walls again, before anything moves the hull: the one thing every way of moving a hull calls first (a drive given, a
   * lift-off, a release, a teleport, a launch, a turn, a ram, a rope's pull, the Force, a hunter's rope, the console). It may be
   * called at any time and costs nothing where there is nothing to do.
   *
   * A ship down on a planet comes loose with it: it was held to its place, so a shove went nowhere. Now the shove has it, and it
   * skids on its gear until it is slow, and sets down where it stopped (`stepSkid`). Out in space a ship set down keeps its
   * place, as it always did: it is in the frame of what it stands on.
   */
  takeHold(): void {
    if (!this.solids.length) return;
    this.wallsBack();
    if (!this.landed || this.space || !this.holdOn || this.holdFrame || this.invulnerable) return;
    this.landed = false;
    this.loose = true;
    this.release(null);
  }

  /** The walls alone, for the hull's own ways of moving; everything outside the class asks `takeHold`. */
  private wallsBack(): void {
    this.stillFor = 0;
    this.wedgedFor = 0;
    this.setStill(false);
  }

  /** Let go of the walls or take hold of them again (`still`): the outline's groups, and the list a moving hull looks through. */
  private setStill(on: boolean): void {
    if (on === this.still) return;
    this.still = on;
    if (!on && this.wedged) {
      this.wedged = false;
      if (this.body.isValid()) this.body.setGravityScale(1, true);
    }
    const at = STILL_HULLS.indexOf(this);
    if (on && !this.holdOn && at < 0) STILL_HULLS.push(this);
    else if (!on && at >= 0) STILL_HULLS.splice(at, 1);
    if (this.body.isValid()) this.putOutline();
  }

  /** The outline's groups as the hull stands: ghosted, still, in a room or out. */
  private putOutline(): void {
    const big = this.shell !== null;
    let g = this.ghost ? 0 : this.still ? (big ? BULK_STILL : SOLID_STILL) : this.inRoom ? (big ? BULK_INSIDE : SOLID_INSIDE) : big ? BULK_OUTSIDE : SOLID_OUTSIDE;
    if (this.insideOf) g = (g & ~Group.shell) >>> 0;
    for (let i = 0; i < this.solids.length; i++) this.solids[i].setCollisionGroups(g);
    this.shell?.setCollisionGroups(this.ghost ? 0 : this.still ? SHELL_STILL : SHELL_MOVING);
  }

  /** Both shapes' groups as the hull stands. The old way's one shape is not touched here: `setInRoom` and `setGhost` write it. */
  private putGroups(): void {
    if (!this.solids.length) return;
    const g = this.ghost ? 0 : this.inRoom ? SKIN_INSIDE : SKIN_OUTSIDE;
    for (let i = 0; i < this.skins.length; i++) this.skins[i].setCollisionGroups(g);
    this.putOutline();
  }

  /**
   * Whether the hull may stand without walls, asked once an update before anything moves it. A ship down on the ground, or on
   * something in space that cannot move, may at once: it is written back to its place every step. Any other hull nobody flies
   * (on its springs, or held by a dock) may once it has kept its place for `HULL_RULE.stillAfter`, and has its walls back the
   * update it is found to have stirred by `HULL_RULE.stillRoom`: so it can never go through one. On moving water, in the air,
   * in a race, in a jump, or held to something that moves, never. One the walls themselves keep moving is `stepWedged`'s.
   */
  private stepStill(dt: number, drive: DriveInput | null): void {
    if (!this.solids.length) return;
    if (this.landed) {
      this.setStill(!this.space || !this.landedOn || !this.landedOn.isValid() || this.landedOn.isFixed());
      return;
    }
    const low = !this.spec.fly || this.altitude <= this.spec.fly.floor + 0.05;
    const left = !this.holdOn && !drive && !this.autopilot && !this.held && !this.drift && !this.airborne && !this.onWater && !this.race?.active && low;
    if (this.wedged && left) return;
    const parked = this.holdOn ? !this.holdFrame && this.holdSpeed === 0 && this.settleLeft <= 0 : left && !this.loose && this.groundedPoints >= 2;
    if (!parked) {
      if (!left) this.wedgedFor = 0;
      this.stillFor = 0;
      this.setStill(false);
      if (left) this.stepWedged(dt);
      return;
    }
    const t = this.body.translation(bodyAt);
    const r = this.body.rotation(bodyTurn);
    const at = this.stillAt;
    const turn = this.stillTurn;
    const dx = t.x - at.x;
    const dy = t.y - at.y;
    const dz = t.z - at.z;
    // The most a corner of it has moved: how far the middle went, and what its turn makes of the hull's own reach. The turn is
    // read off the difference of the two (either may be the other's opposite), which is nought when nothing turned: their
    // product rounds, and on a hull of 150 m that rounding alone reads as more than it may stir.
    const same = r.x * turn.x + r.y * turn.y + r.z * turn.z + r.w * turn.w < 0 ? -1 : 1;
    const ex = r.x - same * turn.x;
    const ey = r.y - same * turn.y;
    const ez = r.z - same * turn.z;
    const ew = r.w - same * turn.w;
    const turned = 2 * Math.sqrt(ex * ex + ey * ey + ez * ez + ew * ew) * this.radius;
    if (!(Math.sqrt(dx * dx + dy * dy + dz * dz) + turned <= HULL_RULE.stillRoom)) {
      at.set(t.x, t.y, t.z);
      turn.set(r.x, r.y, r.z, r.w);
      this.stillFor = 0;
      this.setStill(false);
      if (left) this.stepWedged(dt);
      return;
    }
    this.stillFor += dt;
    if (this.still) {
      // Its springs push a lopsided hull along and round by a hair (half a millimetre a second, 20 degrees an hour), so once a
      // second it is put back over the place it stopped at, and a ship left for a day is where it was left. Anything faster
      // moved it, and is let be.
      if (this.holdOn || this.stillFor < 1) return;
      this.stillFor = 0;
      if (Math.sqrt(dx * dx + dz * dz) + turned > STILL_CREEP) return;
      t.x = at.x;
      t.z = at.z;
      this.body.setTranslation(t, true);
      this.body.setRotation(turn, true);
      return;
    }
    if (this.stillFor < HULL_RULE.stillAfter) {
      if (left) this.stepWedged(dt);
      return;
    }
    // Where it stopped, now its springs have settled: what it is measured from, and put back over, for as long as it stands.
    at.set(t.x, t.y, t.z);
    turn.set(r.x, r.y, r.z, r.w);
    this.stillFor = 0;
    this.wedgedFor = 0;
    this.setStill(true);
  }

  /**
   * A hull nobody flies that has not come to rest: after `HULL_RULE.wedgedAfter` of it, slow and with a wall against it, it is
   * the walls that keep moving it (it was called up among them, or came down across a roof's edge), and it would creep and pay
   * for them for ever. It lets go of them where it is and stays there, off its springs and without its weight, until something
   * takes hold of it. One on a lift, or slow for some other reason, is left alone and asked about again as long after.
   */
  private stepWedged(dt: number): void {
    this.wedgedFor += dt;
    if (this.wedgedFor < HULL_RULE.wedgedAfter) return;
    const go = this.body.linvel(bodyGo);
    if (go.x * go.x + go.y * go.y + go.z * go.z > WEDGED_SLOW * WEDGED_SLOW) return;
    this.wedgedFor = 0;
    if (!this.stepPhysics || !this.wallTouched(this.stepPhysics.world)) return;
    this.setStill(true);
    this.wedged = true;
    this.speed = 0;
    this.prevVelValid = false;
    this.body.setGravityScale(0, true);
  }

  /**
   * What stands still gives nobody speed. A ship is turned by hand, whatever is in its way (`flyShip`), and the engine puts one that
   * was turned into a wall out of it as fast as it likes, hundreds of metres a second, and with nothing rubbing nothing holds it. So a
   * ship that a wall touches, and nothing that moves, went no faster in the last steps than it was left with, or than `PUT_OUT`:
   * if it did, it is put back on the way it went to where that would have brought it, and goes on no faster. (Faster than the
   * engine moves anything, it was put where it is by hand.)
   */
  private notThrown(world: RAPIER.World): void {
    const go = this.body.linvel(bodyGo);
    const speed = Math.sqrt(go.x * go.x + go.y * go.y + go.z * go.z);
    const step = Math.sqrt(this.went.x * this.went.x + this.went.y * this.went.y + this.went.z * this.went.z) / FIXED_DT;
    const most = Math.max(this.leftWith, PUT_OUT) + PUT_MORE * this.ran;
    if ((speed <= most && step <= most) || step > BODY_SPEED_CAP + 1 || !(this.wallTouched(world, true) || this.wasInWall(world))) return;
    if (step > most) {
      this.went.multiplyScalar(most / step);
      this.body.setTranslation(tmp.copy(this.pos).addScaledVector(this.went, this.ran), true);
    }
    if (speed > most) this.body.setLinvel(tmp.set(go.x, go.y, go.z).multiplyScalar(most / speed), true);
  }

  /** Whether the outline was in a wall where the last update left it: a slow frame is several steps, of which the first may have put it out and the last touched nothing. */
  private wasInWall(world: RAPIER.World): boolean {
    return this.outlineIn(world, -this.ran, RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  }

  /** Whether any part of the outline is in something, `steps` steps along its way from where the hull is: something it meets now, or would with the groups `meets`. */
  private outlineIn(world: RAPIER.World, steps: number, flags: RAPIER.QueryFilterFlags, meets?: number): boolean {
    for (let i = 0; i < this.solids.length; i++) {
      const c = this.solids[i];
      const at = tmp.copy(c.translation() as THREE.Vector3).addScaledVector(this.went, steps);
      if (world.intersectionWithShape(at, c.rotation(), c.shape, flags, meets ?? c.collisionGroups(), undefined, this.body)) return true;
    }
    return false;
  }

  /**
   * Whether a wall touches the outline, and nothing that moves of itself (a lift) does; with `alone`, nor another vehicle. Asked ten
   * times a second at most, and only of a hull that gets nowhere (`stepWedged`, `stepOut`) or is thrown (`notThrown`), so the
   * closures it makes are not per frame.
   */
  private wallTouched(world: RAPIER.World, alone = false): boolean {
    let wall = false;
    let carried = false;
    for (let i = 0; i < this.solids.length; i++) {
      const mine = this.solids[i];
      world.contactPairsWith(mine, (other) => {
        const on = other.parent();
        if (!alone && on?.isDynamic()) return;
        world.contactPair(mine, other, (m) => {
          if (m.numContacts() === 0) return;
          if (!on || on.isFixed()) wall = true;
          else carried = true;
        });
      });
    }
    return wall && !carried;
  }

  /** A hull on the move gives the still ones on its way their walls back, so a hull it strikes is stopped by the wall behind it from the first step. */
  private wakeNear(): void {
    if (!STILL_HULLS.length || this.ghost || this.still || this.landed) return;
    const v = this.body.linvel(bodyGo);
    const go = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (go < 0.5) return;
    const t = this.body.translation(bodyAt);
    for (let i = STILL_HULLS.length - 1; i >= 0; i--) {
      const other = STILL_HULLS[i];
      const dx = other.pos.x - t.x;
      const dy = other.pos.y - t.y;
      const dz = other.pos.z - t.z;
      const near = this.radius + other.radius + this.halfHeight + other.halfHeight + go * HULL_RULE.wakeAhead;
      if (dx * dx + dy * dy + dz * dz < near * near) other.takeHold();
    }
  }

  /** Let go of a held hull, flying on at `velocity` (nothing given: standing still). */
  release(velocity?: THREE.Vector3 | null): void {
    if (!this.holdOn) return;
    // Its walls first, whatever moves it next.
    this.wallsBack();
    this.holdOn = false;
    this.holdFrame = null;
    this.holdSpeed = 0;
    if (!this.body.isValid()) return;
    this.body.setGravityScale(1, true);
    this.body.setLinvel(velocity ? { x: velocity.x, y: velocity.y, z: velocity.z } : STILL, true);
    this.body.setAngvel(STILL, true);
    this.forgetFlight();
    this.skipHitCheck = true;
  }

  /** The velocity it was last told to fly at no longer says anything of what it hit: held, set down, struck by another, or put somewhere else. */
  private forgetFlight(): void {
    this.commandedValid = false;
    this.leftWith = Infinity;
    this.blowWith = null;
    this.leftFor = 0;
  }

  /**
   * Whoever flew it has got out. One in the air and going somewhere goes on as it goes, its speed and its course kept with nobody
   * to brake it or to lift its nose over the ground, until somebody has its controls, it hits something, or `LEFT_FAR`. Whether
   * it does.
   */
  flyOn(): boolean {
    if (!this.airborne || this.cruise <= HANGS) return false;
    this.leftFor = LEFT_FAR;
    return true;
  }

  /** Write the held pose onto the body and the drawn group: the frame's matrix now, times the pose. */
  private writeHold(): void {
    const body = this.body;
    if (!body.isValid()) return;
    heldPose(this.holdFrame, this.holdPos, this.holdQuat, holdWorld, holdTurn);
    body.setTranslation({ x: holdWorld.x, y: holdWorld.y, z: holdWorld.z }, true);
    body.setRotation({ x: holdTurn.x, y: holdTurn.y, z: holdTurn.z, w: holdTurn.w }, true);
    body.setLinvel(STILL, true);
    body.setAngvel(STILL, true);
    this.pos.copy(holdWorld);
    this.group.position.copy(holdWorld);
    this.group.quaternion.copy(holdTurn);
    this.speed = this.holdSpeed;
    this.forgetFlight();
  }

  /**
   * In a building's rooms or out of them: the hull's colliders take the inside filter (no terrain, no shells)
   * or the outside one, and its floor becomes a ray in the room rather than the terrain. Nothing is rebuilt.
   */
  setInRoom(inside: boolean): void {
    if (inside === this.inRoom) return;
    this.inRoom = inside;
    // Only the filter half is written: each collider keeps the memberships it was made with, which is
    // what `setGhost` promises to put back and what a part with groups of its own would rely on.
    const want = inside ? HULL_INSIDE : HULL_GROUPS;
    if (!this.body.isValid()) return;
    const n = this.body.numColliders();
    // Ghosted (a jump): the colliders are in no group at all, so the new filter goes into what is restored.
    if (this.ghost) {
      for (let i = 0; i < this.groupsBeforeGhost.length; i++) this.groupsBeforeGhost[i] = withFilter(this.groupsBeforeGhost[i], want);
      return;
    }
    for (let i = 0; i < n; i++) {
      const c = this.body.collider(i);
      c.setCollisionGroups(withFilter(c.collisionGroups(), want));
    }
    // The new way's two shapes have filters of their own in a room, written over that.
    this.putGroups();
  }

  /** Cut a ship's engines: nothing holds it up, and it comes down under its own weight (the crash rules apply to what follows). */
  cutEngines(): void {
    if (!this.spec.ship || this.landed) return;
    this.powered = false;
    this.jumpCruise = null;
  }

  /** The engines again (the throttle, Space, or a lift-off). */
  enginesOn(): void {
    this.powered = true;
  }

  /** Off the ground again: the hold goes, the springs take the hull back, and it flies as before. */
  liftOff(): void {
    if (!this.landed && this.settleLeft <= 0) {
      this.wallsBack();
      this.powered = true;
      return;
    }
    this.landed = false;
    this.settleLeft = 0;
    this.downFor = 0;
    this.powered = true;
    this.landNote = '';
    // (Letting go of the hold takes hold of the walls.)
    this.release(null);
    if (this.spec.fly) this.altitude = this.spec.fly.floor;
    this.skipHitCheck = true;
  }

  /** How the ship stands on the ground now, for the console and the prompt. */
  landReport(): Record<string, unknown> {
    const n2 = (n: number) => Number(n.toFixed(2));
    return {
      ship: this.spec.id,
      rule: SHIP_GROUND.rule,
      landed: this.landed,
      settling: n2(this.settleLeft),
      powered: this.powered,
      holding: this.holdOn,
      inRoom: this.inRoom,
      foot: this.foot ? this.foot.toArray().map(n2) : null,
      footFrom: this.foot ? (this.footFromPoint ? 'its landing point' : 'its underside') : null,
      standsOff: this.foot ? n2(Math.min(this.spec.bounds.min[1], this.spec.bounds.max[1]) - this.foot.y) : null,
      gap: Number.isFinite(this.footGap) ? n2(this.footGap) : null,
      airborne: this.airborne,
      note: this.landNote,
      // What stands over the floor under the foot now: `kind` is what a put-down would be refused for
      // ('' is nothing in the way) and `over` how deep it lies over that floor, against `LANDING.wet`.
      under: this.liquidUnder(),
      // What it is standing on, not what the last look happened to find: every probe writes `landedOn`,
      // including the one a merely-slow hull runs each step, so it means nothing until the hull is down.
      space: this.space ? { near: this.setDownNear, asked: this.settingDown, on: !this.landed && this.settleLeft <= 0 ? null : this.landedOn ? 'something that can move' : 'the world' } : null,
      tune: { ...LANDING, room: { ...SHIP_ROOM }, space: { ...SPACE_LANDING } },
    };
  }
  /** The cruise a jump commands (m/s), over the throttle; null when no jump is flying the hull. */
  jumpCruise: number | null = null;
  /** The hull's colliders are in no group: a jump flies it, a dock or a trip has it, or it has arrived and the place is still loading (`setGhost`). */
  private ghost = false;
  /** Let go in the air where something stands: a ghost until it is out of it, and how long until that is asked again (s; `setGhost`). */
  private outFirst = false;
  private outFirstAsk = 0;
  /** Each collider's groups as they were when the hull was ghosted, restored exactly. */
  private readonly groupsBeforeGhost: number[] = [];
  /** Ghosted: not there for bolts, targets or the hit test. */
  get ghosted(): boolean {
    return this.ghost;
  }
  /** A ship's fight (shields, armour, parts, chassis), once the world's ship contacts adopt it; null for anything else. */
  combat: import('../space/shipCombat').ShipCombat | null = null;
  /**
   * What flies it when nobody does (an NPC ship's brain, a shuttle's run): its drive is read in place of a pilot's.
   * `unpaused` says it flies on while play is paused (a shuttle carrying somebody keeps its timetable with a panel
   * open). Null for any other vehicle.
   */
  autopilot: { readonly drive: DriveInput; readonly unpaused?: boolean } | null = null;
  /**
   * The race drive (src/vehicles/raceDrive.ts), attached by the garage to a vehicle spawned as a pod or a bike and never
   * by the constructor, so a vehicle made with none drives exactly as it always did. While it holds the hull `update`
   * runs it and nothing of the springs.
   */
  race: import('./raceDrive').RaceDrive | null = null;
  /** The race box built beside the hull's own colliders (`VehicleSpec.raceBox`), disabled until the race drive holds the hull; null with none. */
  raceBoxCollider: RAPIER.Collider | null = null;
  /** The hull's own colliders, as the constructor built them: what the race box takes over from while it races. */
  private readonly ownHull: RAPIER.Collider[] = [];
  /** What `putRub` last wrote on them of `HULL_RULE.wallHold`, whether a race's own is on them, and whether it lies or stands where it is: a ship with its engines cut, or a hull that nobody flies or drives. */
  private rubNow = NaN;
  private raceRub = false;
  private lies = false;
  /**
   * The new way's two shapes (`HULL_RULE.parts`): the skin, which is the hull's own triangles or, for a skinned pod or walker,
   * its box; and the outline, whose handles are never in `colliderHandles`, since nothing that asks "whose hull did I strike"
   * can strike it. Both empty for a hull made the old way, for an animal and for a model with nothing to outline.
   */
  private readonly skins: RAPIER.Collider[] = [];
  private readonly solids: RAPIER.Collider[] = [];
  /** What smaller ships meet on a hull they can fly in the hollows of, in place of its outline; null for every other hull. */
  private shell: RAPIER.Collider | null = null;
  /** The shell that took speed off this hull ahead of the last step (`keepOffShells`): there may be no contact to say whom it met. */
  private shellMet: Shelled | null = null;
  /** The shell this hull's middle is inside, which it then does not meet, and how long until that is asked again (s; `stepInside`). */
  private insideOf: Shelled | null = null;
  private insideAsk = 0;
  /**
   * How long (s) its engine has pushed it and it has not gone or not turned as it was steered (`turnHeld`), whether it is held at a
   * wall so and the way into that wall, and how long until the engine is asked again (`offWall`).
   */
  private pressFor = 0;
  private turnHeld = false;
  private pressOn = false;
  private pressAsk = 0;
  private readonly pressWay = new THREE.Vector3();
  /**
   * The way it came; how long it has got nowhere with its pilot at the keys (s), and from where; and, while it is let out, which place
   * of that way it is going back to (under nought: it is not), how long that may take it, and how long until it is asked whether
   * it is free (`stepOut`).
   */
  private readonly wayIn = new WayIn();
  private nowhereFor = 0;
  private readonly nowhereAt = new THREE.Vector3();
  private readonly nowhereTurn = new THREE.Quaternion();
  private outTo = -1;
  private outFor = 0;
  private outAsk = 0;
  /** Just let out, with its pilot looking back over it, or, in the air, with the stick still held over: its engine waits till it has come round. */
  private outTurn = false;
  /** The round it sweeps as it turns, made the first time it is let out (`roomToTurn`). */
  private outRoom: RAPIER.Cylinder | null = null;
  /** Standing where it was left, with no walls round it: its outline meets the outlines of hulls on the move and nothing else (`stepStill`, `takeHold`). */
  private still = false;
  /** How long it has kept its place (s; standing still, how long since it was last put back over it), and the place and turn it is measured from. */
  private stillFor = 0;
  private readonly stillAt = new THREE.Vector3();
  private readonly stillTurn = new THREE.Quaternion();
  /** How long nobody has flown it without its coming to rest (s), and whether it stands still because the walls would not let it (`stepWedged`). */
  private wedgedFor = 0;
  private wedged = false;
  /** A ship shoved off the place it was set down in, skidding on its gear until it sets down again (`stepSkid`). */
  private loose = false;
  /** Whether the hull has let go of the walls, for the tests. */
  get hasLetGo(): boolean {
    return this.still;
  }
  /** What the hull meets the world with, for the console and the tests: how many shapes of each kind, and what they are doing. */
  shapeReport(): { way: 'old' | 'new'; full: number; outline: number; shell: boolean; walls: 'none, it stands still' | 'none, it was wedged among them' | 'none, it is in a jump, docked or arriving' | 'none, it is flying out of what it was let go in' | 'met'; shoved: boolean } {
    return {
      way: this.solids.length ? 'new' : 'old',
      full: this.solids.length ? this.skins.length : this.ownHull.length,
      outline: this.solids.length,
      shell: this.shell !== null,
      walls: this.outFirst ? 'none, it is flying out of what it was let go in' : this.ghost ? 'none, it is in a jump, docked or arriving' : this.wedged ? 'none, it was wedged among them' : this.still ? 'none, it stands still' : 'met',
      shoved: this.loose,
    };
  }
  /** Set first thing in `dispose`: whoever holds the vehicle drops it. */
  disposed = false;
  /** Materials made for this vehicle alone (its glow sprite's, each trail's, each clear pane's): World.disposeVehicle forgets and disposes them. */
  readonly ownedMaterials: THREE.Material[] = [];

  /** How it handles, sized to its model. Written out rather than a parameter property, so node's type stripping can load the class for its test. */
  readonly spec: VehicleSpec;

  constructor(spec: VehicleSpec, model: THREE.Object3D, physics: Physics, scene: THREE.Scene, x: number, y: number, z: number, heading: number) {
    this.spec = spec;
    this.limp = 1;
    this.hull = model;
    this.stepPhysics = physics;
    this.group.add(model);
    // Whether it weathers is not marked here: the spawn kind can differ from the model's (the
    // garage's "as…"), and the material scan judges a shared material once for every copy, so the
    // garage marks a ship's own materials dry when it loads the model, and a ground vehicle's stay wettable.
    const b = spec.bounds;
    const w = b.max[0] - b.min[0];
    const h = b.max[1] - b.min[1];
    const l = b.max[2] - b.min[2];
    this.seat.position.set(spec.seat[0], spec.seat[1], spec.seat[2]);
    this.group.add(this.seat);
    scene.add(this.group);
    // Springs at the corners of the footprint, on the underside. The footprint is no smaller than a
    // bike's, so a tiny or mis-measured model still stands on a base wide enough to right it.
    const fw = Math.max(0.8, w);
    const fl = Math.max(1.6, l);
    this.hoverPoints = [
      new THREE.Vector3(-fw * 0.4, b.min[1], fl * 0.4),
      new THREE.Vector3(fw * 0.4, b.min[1], fl * 0.4),
      new THREE.Vector3(-fw * 0.4, b.min[1], -fl * 0.4),
      new THREE.Vector3(fw * 0.4, b.min[1], -fl * 0.4),
    ];
    this.meter = spec.boost === 'burst' ? 1 : 0;
    this.altitude = spec.fly ? spec.fly.floor : 0;
    if (spec.ship) this.cockpit = [0, b.min[1] + h * 0.7, b.min[2] + l * 0.72];
    const world = physics.world;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) })
        .setLinearDamping(AIR_DRAG)
        .setAngularDamping(1.5)
        .setCcdEnabled(true),
    );
    const cx = (b.min[0] + b.max[0]) / 2;
    const cy = (b.min[1] + b.max[1]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    this.centre = new THREE.Vector3(cx, cy, cz);
    this.radius = spec.reach ?? Math.max(w, l) / 2;
    // A box's inertia, on extents no smaller than a bike's, so a tiny or a mis-measured model
    // still turns like a vehicle rather than a top.
    const ew = fw;
    const eh = Math.max(0.6, h);
    const el = fl;
    const m = spec.mass;
    this.inertia = new THREE.Vector3((m / 12) * (eh * eh + el * el), (m / 12) * (ew * ew + el * el), (m / 12) * (ew * ew + eh * eh));
    // The collision is the model's own triangles (a machine's hull, a portal building's shell:
    // the rooms inside it have a world of their own), so a figure walking up to a ship meets its
    // skin, not a box around it. The mass is the box's, on the first piece; the rest weigh nothing.
    // An animal keeps the box: its mesh is skinned and moves with its clips.
    //
    // The new way (`HULL_RULE.parts`) puts a second shape on the same body, the simple outline, which has the weight and meets
    // the walls, while the triangles weigh nothing and meet people and shots. A model with nothing to outline keeps the old way.
    const mass = { m, inertia: this.inertia, centre: { x: cx, y: cy, z: cz } };
    const outline = HULL_RULE.parts && !spec.animal ? solidParts(model) : [];
    const two = outline.length > 0;
    const pieces = spec.animal ? 0 : this.hullColliders(model, world, two ? null : mass);
    if (!pieces) {
      const desc = this.boxDesc()
        .setTranslation(cx, cy, cz)
        .setRestitution(0.1)
        .setCollisionGroups(two ? SKIN_OUTSIDE : HULL_GROUPS)
        .setSolverGroups(HULL_SOLVER);
      // The mass properties are in the collider's own frame, so the centre of mass is its centre.
      if (two) desc.setDensity(0);
      else desc.setMassProperties(m, { x: 0, y: 0, z: 0 }, { x: this.inertia.x, y: this.inertia.y, z: this.inertia.z }, { x: 0, y: 0, z: 0, w: 1 });
      const box = world.createCollider(desc, this.body);
      this.colliderHandles.push(box.handle);
    }
    if (two) {
      for (let i = 0; i < this.body.numColliders(); i++) this.skins.push(this.body.collider(i));
      this.outlineColliders(outline, physics, mass);
      this.shellCollider(model, physics);
    }
    // A vehicle raced as a pod or a bike: its race box beside the hull, built now and disabled until the race drive holds
    // the hull, so the hull is today's at every other moment and nothing is added to the body or taken off it at a
    // switch. It stands on the model's lowest point, centred across and along, carries the same mass as the hull (a
    // disabled collider carries none, so the body's mass never changes), and takes nothing off the speed along a wall:
    // its friction is the tune's under the Min rule, since the default Average would leave half a wall's own. A collider
    // laid on a body adds its mass at once, disabled or not, and the engine takes a disabled one's off only at its next
    // step, so the body's mass is worked out again from what is enabled the moment the box is on it: otherwise the
    // springs' first update (at a spawn, before any step) read the body at twice its mass.
    for (let i = 0; i < this.body.numColliders(); i++) this.ownHull.push(this.body.collider(i));
    if (spec.worn) this.wearerCollider(physics, spec.worn);
    this.putRub();
    if (spec.hull === 'box' && spec.raceBox) {
      const [bw, bh, bl] = spec.raceBox;
      const by = b.min[1] + bh / 2;
      const raceBox = world.createCollider(
        RAPIER.ColliderDesc.cuboid(Math.max(0.1, bw / 2), Math.max(0.1, bh / 2), Math.max(0.1, bl / 2))
          .setTranslation(cx, by, cz)
          .setMassProperties(m, { x: 0, y: cy - by, z: 0 }, { x: this.inertia.x, y: this.inertia.y, z: this.inertia.z }, { x: 0, y: 0, z: 0, w: 1 })
          .setFriction(RACE_TUNE.wallFriction)
          .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setRestitution(0.1)
          .setCollisionGroups(HULL_GROUPS)
          .setSolverGroups(HULL_SOLVER)
          .setEnabled(false),
        this.body,
      );
      this.body.recomputeMassPropertiesFromColliders();
      this.raceBoxCollider = raceBox;
      this.colliderHandles.push(raceBox.handle);
    }
    for (const h of this.colliderHandles) HULLS.set(h, this);
    // The outline's too: two ships that meet, meet by their outlines (`touched`).
    for (const c of this.solids) HULLS.set(c.handle, this);
    if (this.shell) {
      HULLS.set(this.shell.handle, this);
      shellOn(this, this.shell, 1.5 * this.radius + this.halfHeight);
    }
    this.pos.set(x, y, z);
    // Where the hull will rest on the ground: the game's own point under it (its own, never a part's),
    // read in the hull's frame once, since nothing on the hull moves it afterwards.
    if (spec.ship) {
      const node = ownHardpoint(model, 'landing1');
      let point: THREE.Vector3 | null = null;
      if (node) {
        this.group.updateMatrixWorld(true);
        point = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(this.group.matrixWorld).invert());
      }
      this.foot = landingFoot(point, b, new THREE.Vector3());
      this.footFromPoint = !!node;
    }
  }

  /**
   * The floor straight down from a point, for a hull standing in a building's rooms: the nearest surface
   * that stands still, the room's own and not the terrain under the building. -Infinity when nothing is
   * under it, which reads as "no ground" everywhere the height is used.
   */
  private floorRay(x: number, z: number): number {
    const ph = this.stepPhysics;
    if (!ph) return -Infinity;
    const from = this.pos.y + this.centre.y;
    const hit = ph.topSurface(x, z, from, LANDING.floorReach, this.inRoom ? FLOOR_INSIDE : FLOOR_OUTSIDE, standsStill);
    return hit ?? -Infinity;
  }

  /**
   * The floor under the foot now, for the put-down: a ray among what stands still, and the terrain under
   * it outside (a hull outside a room may stand on the open ground, where there is no collider to find
   * until the terrain's own chunk is in).
   */
  private floorUnder(x: number, z: number): number {
    return floorUnder(this.inRoom, this.floorRay(x, z), this.stepGround?.(x, z) ?? -Infinity);
  }
  /** The same, to hand on. */
  private readonly floorHere = (x: number, z: number): number => this.floorUnder(x, z);

  /** The middle of the hull in the world, as it is drawn: `pos` is the model's own nought, which is at its underside. */
  middle(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.centre).applyQuaternion(this.group.quaternion).add(this.group.position);
  }

  /**
   * The way it goes and how fast, in the world (m/s), which is not the way its nose points: a ship flown by pointing slides up to
   * thirty degrees off it in a hard turn, and one that was struck goes where the blow sent it. A ship in flight goes as it was last
   * told to, which is read here and not asked of the engine, whose answer makes three numbers a call (a fight asks for every ship
   * about every ship). A hull held at a pose stands still to the engine, and is going at the speed its holder says.
   */
  going(out: THREE.Vector3): THREE.Vector3 {
    if (this.commandedValid) return out.copy(this.commanded);
    if (this.holdOn) return out.set(0, 0, 1).applyQuaternion(this.group.quaternion).multiplyScalar(this.speed);
    return this.body.linvel(out) as THREE.Vector3;
  }

  /** The foot's place in the world now (the hull's pose times the foot), with the hull's turn `q`. */
  private footAt(turn: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.foot!).applyQuaternion(turn).add(this.pos);
  }

  /**
   * Put the ship down where it stands: five floor samples round the foot fitted to a plane (those past the edge of
   * what it stands on left out: `floorOut`), the hull turned onto it with its heading kept, and an ease onto that pose. A slope
   * past `LANDING.tilt` is refused (`clamp` for a hull with its engines cut, which has nowhere else to go). Returns whether it is coming down.
   */
  private beginLanding(clamp: boolean, impact: number): boolean {
    const s = this.spec;
    if (!this.foot) return false;
    this.quaternion(q);
    this.footAt(q, footWorld);
    const w = Math.max(1, (s.bounds.max[0] - s.bounds.min[0]) * LANDING.spread);
    const l = Math.max(1, (s.bounds.max[2] - s.bounds.min[2]) * LANDING.spread);
    fwd.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    right.crossVectors(WORLD_UP, fwd);
    floorTaken.length = 0;
    // Five samples: the foot and one out each way. Invented, and the fit takes however many find the floor the foot is over.
    let atFoot = -Infinity;
    for (let i = 0; i < floorSamples.length; i++) {
      const along = i === 1 ? 1 : i === 2 ? -1 : 0;
      const across = i === 3 ? 1 : i === 4 ? -1 : 0;
      const dx = fwd.x * along + right.x * across;
      const dz = fwd.z * along + right.z * across;
      const far = i === 0 ? 0 : i < 3 ? l : w;
      const y = i === 0 ? this.floorUnder(footWorld.x, footWorld.z) : floorOut(this.floorHere, footWorld, atFoot, dx, dz, far);
      if (i === 0) atFoot = y;
      if (!Number.isFinite(y)) continue;
      floorTaken.push(floorSamples[i].set(footWorld.x + dx * far, y, footWorld.z + dz * far));
    }
    if (!floorTaken.length) return false;
    fitFloor(floorTaken, floorPlane);
    const tilt = restPose(floorPlane, this.foot, this.pos.x, this.pos.z, this.heading, THREE.MathUtils.degToRad(LANDING.tilt), this.restAt, this.restTurn, clamp);
    if (tilt === null) {
      this.landNote = 'too steep to set down here';
      this.downFor = 0;
      return false;
    }
    this.landNote = '';
    this.settleFrom.copy(this.pos);
    this.settleFromTurn.copy(q);
    this.settleLeft = LANDING.settle;
    this.airborne = false;
    this.cruise = 0;
    this.speed = 0;
    this.forgetFlight();
    // Down hard: the hull takes it as a crash, as flying into the ground does.
    if (impact > LANDING.hard) {
      this.crashed = this.invulnerable ? 0 : Math.max(this.crashed, impact);
      this.justHit = Math.max(this.justHit, impact);
      this.scraped = false;
      this.hurtHull((impact - LANDING.hard) * HULL_RULE.crashHull);
      this.landNote = 'a hard landing';
    }
    return true;
  }

  /** One step of the settle onto the rest pose; the hull is held there from the moment it arrives. */
  private stepSettle(dt: number): void {
    this.settleLeft = Math.max(0, this.settleLeft - dt);
    const k = settleEase(1 - this.settleLeft / Math.max(0.001, LANDING.settle));
    tmp.copy(this.settleFrom).lerp(this.restAt, k);
    qTmp.copy(this.settleFromTurn).slerp(this.restTurn, k);
    this.hold(null, tmp, qTmp);
    if (this.settleLeft <= 0) {
      this.landed = true;
      this.powered = false;
      this.wings.snap(false);
      this.followWings();
    }
  }

  /**
   * A ship meeting the ground on a planet, under the landing rule: the hold while it is down, the ease while
   * it comes down, the fall with the engines cut, and the put-down itself. Returns whether it took this step;
   * false leaves the hull hovering on its springs, as it always did.
   */
  private groundShip(dt: number, drive: DriveInput | null): boolean {
    const s = this.spec;
    // The older springs rule put back under a ship that is already down: let go of the hull at once.
    // Nothing else would, and it would be held at its rest pose with no way off the ground.
    if (SHIP_GROUND.rule !== 'landing') {
      if (this.landed || this.settleLeft > 0) this.liftOff();
      return false;
    }
    // Out in space there is no ground and no up: the surface under the hull is whatever it is over.
    if (this.space) return this.groundSpace(dt, drive);
    if (!this.foot) return false;
    const wantsUp = !!drive && (drive.throttle > 0 || drive.up);
    if (this.landed) {
      if (wantsUp) {
        this.liftOff();
        return false;
      }
      this.writeHold();
      this.groundedPoints = 4;
      this.airborne = false;
      return true;
    }
    if (this.settleLeft > 0) {
      // Called off: the pilot opened up again before it was down.
      if (wantsUp) {
        this.settleLeft = 0;
        this.release(null);
        this.powered = true;
        return false;
      }
      this.stepSettle(dt);
      return true;
    }
    if (wantsUp) this.powered = true;
    if (this.powered) this.loose = false;
    const t = this.body.translation();
    this.pos.set(t.x, t.y, t.z);
    this.quaternion(q);
    this.footAt(q, footWorld);
    const floor = this.floorUnder(footWorld.x, footWorld.z);
    this.footGap = Number.isFinite(floor) ? footWorld.y - floor : Infinity;
    const lv = this.body.linvel();
    if (!this.powered) {
      // The engines are cut: gravity and the contacts have the hull, and it is caught as the floor comes up.
      this.airborne = false;
      // Unless it was standing there and something shoved it: it skids first, and is down again when it is slow.
      if (this.loose && this.footGap <= LANDING.reach) return this.stepSkid(dt, floor);
      this.body.setGravityScale(1, true);
      // What it arrives with is its whole speed, not only its fall. Nothing flies a hull with its
      // engines out and nothing bleeds its speed off, and the flight model's own crash test is not
      // running, so a hull still travelling fast is flying into the ground: that is a crash.
      const impact = Math.hypot(lv.x, lv.y, lv.z);
      if (this.footGap <= catchDistance(-lv.y) && this.beginLanding(true, impact)) {
        // Held from this step on, so no step passes with neither the springs nor the hold under it.
        this.stepSettle(0);
        return true;
      }
      this.groundedPoints = 0;
      this.cruise = 0;
      this.speed = 0;
      // The drawn hull follows the body down (nothing after this writes it this step).
      this.group.position.copy(this.pos);
      this.group.quaternion.copy(q);
      return true;
    }
    // Powered: the pilot holds it down at the bottom of its band until it sets down.
    const atBottom = !!s.fly && this.altitude <= s.fly.floor + LANDING.bandSlack;
    const down = !!drive?.down && atBottom && !this.airborne;
    this.downFor = down ? this.downFor + dt : 0;
    // A refusal is the answer to one attempt: it goes as soon as the pilot stops asking for down,
    // or "too steep to set down here" would follow the ship about until it next landed somewhere.
    if (!drive?.down && this.landNote) this.landNote = '';
    if (this.downFor >= LANDING.hold) {
      // Water under the hull: refused here, before the floor is anywhere near, because the sea's own
      // bed lies far below `LANDING.reach` in anything but the shallows, so `footGap` would never come
      // inside it for the put-down to be tried at all -- and the pilot would hold down over the open
      // sea, be refused by nothing, and be told nothing either. The
      // floor is the one this step already read for the gap, so the refusal costs one water lookup
      // and nothing else, and only while the pilot is asking. `landNote` is how the too-steep refusal
      // already reaches the message line, and the line says a note once when it changes.
      const wet = landingLiquid(floor, this.stepLiquid?.(footWorld.x, footWorld.z) ?? -Infinity, this.stepLava?.(footWorld.x, footWorld.z) ?? false, false, this.inRoom);
      if (wet) {
        this.landNote = landingLiquidNote(wet);
        this.downFor = 0;
        return false;
      }
      if (this.footGap <= LANDING.reach && this.beginLanding(false, 0)) {
        this.stepSettle(0);
        return true;
      }
    }
    return false;
  }

  /**
   * One step of a ship shoved off the place it was set down in (`takeHold`): it keeps to the floor on its gear, drags
   * (`HULL_RULE.skidDrag`), is stopped by whatever its outline meets, and sets down where it is once it is slow. A drop under it
   * is a fall, and the cut engines' own rule has that. Reads what `groundShip` has just written: the place, the foot, `footGap`.
   */
  private stepSkid(dt: number, floor: number): boolean {
    const body = this.body;
    const v = body.linvel();
    const flat = Math.sqrt(v.x * v.x + v.z * v.z);
    this.cruise = 0;
    this.speed = flat;
    this.groundedPoints = 4;
    if (flat <= HULL_RULE.skidEnd) {
      this.loose = false;
      if (this.beginLanding(true, Math.max(0, -v.y))) this.stepSettle(0);
      return true;
    }
    // Up and down with the floor on its way: how fast that rises under it, and what it still stands off or sinks in. Never
    // steeper than one in one, or a cliff would be a ramp; and level up to an edge (`pastEdge`), or it would be pressed into
    // the deck it is about to leave and stopped by it.
    const ahead = this.floorUnder(footWorld.x + v.x * SKID_LOOK, footWorld.z + v.z * SKID_LOOK);
    const rise = Number.isFinite(ahead) && !pastEdge(floor, ahead, flat * SKID_LOOK) ? (ahead - floor) / SKID_LOOK : 0;
    const follow = THREE.MathUtils.clamp(rise - this.footGap * SKID_FOLLOW, -flat, flat);
    // Thrown up off it (the Force lifts as it shoves), or over a dip: in the air, where nothing drags and its weight has it.
    const onGear = this.footGap < SKID_GAP && v.y <= Math.max(0, rise) + SKID_HOP;
    const keep = onGear ? Math.max(0, flat - HULL_RULE.skidDrag * dt) / flat : 1;
    body.setGravityScale(onGear ? 0 : 1, true);
    if (onGear) body.setLinvel({ x: v.x * keep, y: follow, z: v.z * keep }, true);
    // It may be turned about by where it was struck, and never tipped over: the settle lays it on the floor's own slope.
    body.setAngvel({ x: 0, y: body.angvel().y * keep, z: 0 }, true);
    this.group.position.copy(this.pos);
    this.group.quaternion.copy(q);
    return true;
  }

  /**
   * What liquid stands over the floor under the hull's foot now, for the console's report: the kind the
   * refusal would name and how deep it is over the floor, or null where the column has none. It casts the
   * put-down's own floor ray, so it is a report and never a step's work.
   */
  private liquidUnder(): { kind: LandingLiquid; over: number | null } | null {
    if (!this.foot || !this.stepLiquid) return null;
    this.quaternion(q);
    this.footAt(q, footWorld);
    const liquid = this.stepLiquid(footWorld.x, footWorld.z);
    if (!Number.isFinite(liquid)) return null;
    const floor = this.floorUnder(footWorld.x, footWorld.z);
    const over = liquid - floor;
    return {
      kind: landingLiquid(floor, liquid, this.stepLava?.(footWorld.x, footWorld.z) ?? false, false, this.inRoom),
      over: Number.isFinite(over) ? Number(over.toFixed(2)) : null,
    };
  }

  /**
   * The pilot's ask, out in space: set the hull down on whatever is under it, or, once it is down, lift it
   * off again along the surface's own up. It is taken on a step that finds something within reach; the ask
   * is dropped if nothing is found, so a press over empty space does not wait about.
   */
  askSetDown(): void {
    if (!this.spec.ship || !this.space) return;
    if (this.landed || this.settleLeft > 0) {
      this.liftFromSurface();
      return;
    }
    this.setDownAsked = true;
  }

  /** Whether a set-down is being asked for now, for the prompt. */
  get settingDown(): boolean {
    return this.setDownAsked || this.settleLeft > 0;
  }

  /**
   * What lies along a direction from a point, for a set-down in space: the first thing that is neither this
   * hull nor a corpse. The hit's place goes in `spacePoint` and its normal in `spaceUp`; the answer is the
   * distance, or -1 for nothing within reach. One ray, re-used, so nothing is allocated per step.
   */
  private lookAlong(physics: Physics, from: THREE.Vector3, dir: THREE.Vector3, reach: number): number {
    spaceRay.origin.x = from.x;
    spaceRay.origin.y = from.y;
    spaceRay.origin.z = from.z;
    spaceRay.dir.x = dir.x;
    spaceRay.dir.y = dir.y;
    spaceRay.dir.z = dir.z;
    const hit = physics.world.castRayAndGetNormal(spaceRay, reach, true, undefined, groups(Group.all, Group.all), undefined, this.body, (c) => !physics.isRagdoll(c.handle));
    if (!hit) return -1;
    const t = hit.timeOfImpact;
    spacePoint.set(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
    spaceUp.set(hit.normal.x, hit.normal.y, hit.normal.z);
    if (spaceUp.lengthSq() < 1e-6) spaceUp.copy(dir).negate();
    if (spaceUp.dot(dir) > 0) spaceUp.negate();
    this.landedOn = hit.collider.parent();
    return t;
  }

  /**
   * A ship meeting a surface in space: the hold while it is down, the ease onto it, and the put-down itself.
   * Nothing is under it unless the hull is over something within reach, and nothing happens until the pilot
   * asks. Returns whether it took this step; false leaves the hull to the flight model as before.
   */
  private groundSpace(dt: number, drive: DriveInput | null): boolean {
    if (!this.foot) return false;
    const physics = this.stepPhysics;
    const wantsUp = !!drive && drive.throttle > 0;
    if (this.landed) {
      this.setDownNear = false;
      if (wantsUp) {
        this.liftFromSurface();
        return false;
      }
      this.holdOnSurface();
      this.airborne = false;
      this.groundedPoints = 4;
      return true;
    }
    if (this.settleLeft > 0) {
      if (wantsUp) {
        this.settleLeft = 0;
        this.landedOn = null;
        this.release(null);
        return false;
      }
      this.stepSettle(dt);
      // Down: from here the hull is held in the surface's own frame, so one that moves carries it.
      if (this.landed) this.keepSurfacePose();
      return true;
    }
    // A set-down is only ever offered to a hull that has nearly stopped; NPC ships never slow down this far.
    this.setDownNear = false;
    if (!physics || Math.abs(this.speed) > SPACE_LANDING.speed) {
      this.setDownAsked = false;
      return false;
    }
    // Read the hull where the body has it, as the planet's own path does above: this runs before the flight
    // model writes `pos`, so without it the looks would start from where the hull was a step ago.
    const t = this.body.translation();
    this.pos.set(t.x, t.y, t.z);
    this.quaternion(q);
    spaceDown.set(0, -1, 0).applyQuaternion(q);
    this.footAt(q, footWorld);
    const found = this.lookAlong(physics, footWorld, spaceDown, SPACE_LANDING.reach);
    this.footGap = found < 0 ? Infinity : found;
    this.setDownNear = found >= 0;
    if (found < 0) {
      this.setDownAsked = false;
      this.landNote = '';
      this.landedOn = null;
      return false;
    }
    // Nothing is being stood on until something is: the look above writes what it found, and a hull merely
    // hovering near a rock would otherwise go on reporting it as the thing it is resting on.
    if (!this.setDownAsked) {
      this.landedOn = null;
      return false;
    }
    this.setDownAsked = false;
    if (!this.beginSpaceLanding(physics, found)) return false;
    // Held from this step on, so no step passes with nothing under the hull.
    this.stepSettle(0);
    return true;
  }

  /**
   * Put the ship down on the face under it: five looks along the hull's own down, fitted to a surface the way
   * a floor is fitted on the ground, the hull turned so its up is that face's, and an ease onto the pose. The
   * hit's own normal stands in when too few looks find anything. Returns whether it is coming down.
   */
  private beginSpaceLanding(physics: Physics, centre: number): boolean {
    const s = this.spec;
    // The first look's own place and normal, kept: every look after this one writes over them.
    spaceHit.copy(spacePoint);
    spaceNormal.copy(spaceUp);
    const stoodOn = this.landedOn;
    const w = Math.max(1, (s.bounds.max[0] - s.bounds.min[0]) * SPACE_LANDING.spread);
    const l = Math.max(1, (s.bounds.max[2] - s.bounds.min[2]) * SPACE_LANDING.spread);
    spaceNose.set(0, 0, 1).applyQuaternion(q);
    spaceAcross.set(1, 0, 0).applyQuaternion(q);
    spaceTaken.length = 0;
    spaceTaken.push(spaceSamples[0].copy(spaceHit));
    // Four more looks round the foot, each along the hull's own down; the fit takes whichever found a face.
    for (let i = 1; i < spaceSamples.length; i++) {
      const along = i === 1 ? l : i === 2 ? -l : 0;
      const across = i === 3 ? w : i === 4 ? -w : 0;
      spaceFrom.copy(footWorld).addScaledVector(spaceNose, along).addScaledVector(spaceAcross, across);
      const d = this.lookAlong(physics, spaceFrom, spaceDown, SPACE_LANDING.reach + Math.abs(along) + Math.abs(across));
      if (d < 0) continue;
      spaceTaken.push(spaceSamples[i].copy(spacePoint));
    }
    // The face the hull will stand on: fitted to what the looks found, or the first one's own normal.
    this.landedOn = stoodOn;
    if (!surfaceUp(spaceTaken, q, spaceUp)) spaceUp.copy(spaceNormal);
    if (spaceUp.dot(spaceNormal) < 0) spaceUp.negate();
    if (!surfacePose(spaceHit, spaceUp, spaceNose, this.foot!, this.restAt, this.restTurn)) return false;
    this.landNote = '';
    this.settleFrom.copy(this.pos);
    this.settleFromTurn.copy(q);
    this.settleLeft = LANDING.settle;
    this.airborne = false;
    this.cruise = 0;
    this.speed = 0;
    this.footGap = centre;
    this.forgetFlight();
    return true;
  }

  /** The pose a hull set down in space keeps, in the frame of what it stands on, so a surface that moves carries it. */
  private keepSurfacePose(): void {
    const on = this.landedOn;
    if (!on || !on.isValid()) {
      this.landedOn = null;
      this.landedAt.copy(this.restAt);
      this.landedTurn.copy(this.restTurn);
      return;
    }
    const t = on.translation();
    const r = on.rotation();
    this.landedFrame.compose(tmp.set(t.x, t.y, t.z), qTmp.set(r.x, r.y, r.z, r.w), ONE_SCALE);
    poseInFrame(this.landedFrame, this.restAt, this.restTurn, this.landedAt, this.landedTurn);
  }

  /** One step of the hold on a surface: the frame is read again, so the hull rides whatever it is standing on. */
  private holdOnSurface(): void {
    const on = this.landedOn;
    if (!on || !on.isValid()) {
      this.writeHold();
      return;
    }
    const t = on.translation();
    const r = on.rotation();
    this.landedFrame.compose(tmp.set(t.x, t.y, t.z), qTmp.set(r.x, r.y, r.z, r.w), ONE_SCALE);
    this.hold(this.landedFrame, this.landedAt, this.landedTurn);
  }

  /** Off a surface in space: the hold goes and the hull leaves along the face's own up, so it clears what it stood on. */
  private liftFromSurface(): void {
    if (!this.landed && this.settleLeft <= 0) return;
    this.quaternion(q);
    up.copy(WORLD_UP).applyQuaternion(q);
    const on = this.landedOn;
    this.landedOn = null;
    this.liftOff();
    // Whatever it stood on was doing, plus the push off it: a hull leaving something that moves keeps up with it.
    tmp.copy(up).multiplyScalar(SPACE_LANDING.clear);
    if (on && on.isValid()) {
      const lv = on.linvel();
      tmp.x += lv.x;
      tmp.y += lv.y;
      tmp.z += lv.z;
    }
    if (this.body.isValid()) this.body.setLinvel({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
    this.airborne = true;
    this.setDownNear = false;
  }

  /** Half the hull's height, as a bolt's target (the Hittable contract). */
  get halfHeight(): number {
    return (this.spec.bounds.max[1] - this.spec.bounds.min[1]) / 2;
  }

  get dead(): boolean {
    return this.destroyed;
  }

  /**
   * A blow (a saber, a blast, a bolt the plain way): the hull takes it, through its shields and armour when
   * it has a fight (`combat`), and `source` is remembered there; a vehicle is too heavy for it to shove.
   */
  damage(amount: number, from?: THREE.Vector3, _push?: number, source?: import('../combat/kit').Living | null): void {
    if (this.invulnerable || this.destroyed) return;
    this.struck += amount;
    if (this.combat) this.combat.take(amount, from, source ?? null);
    else this.hp = Math.max(0, this.hp - amount);
  }

  /** A bolt struck the hull at `point` (the Hittable contract): a ship with a fight takes it whole ('shown' when its layer's hit effect played, 'taken' when the bolt's own should); false lets the bolt hurt it the plain way. */
  takeBolt(bolt: import('../combat/bolts').Bolt, point: THREE.Vector3, normal: THREE.Vector3): false | 'taken' | 'shown' {
    // A hull nothing hurts stops the bolt, which bursts on it with its own effect, and takes nothing.
    if (this.invulnerable) return 'taken';
    if (!this.combat) return false;
    if (this.destroyed) return 'taken';
    this.struck += bolt.damage;
    return this.combat.takeBolt(bolt, point, normal);
  }

  /** A collision's damage: onto the armour of a ship with a fight (with `other`, the ship it met, if it met one: only that is capped), else straight off the hull. */
  private hurtHull(amount: number, other: Vehicle | null = null): void {
    if (this.invulnerable || amount <= 0) return;
    if (this.combat) this.combat.collide(amount, other ? other.body.handle : null);
    else this.hp = Math.max(0, this.hp - amount);
  }

  /**
   * The ship whose hull this one's touched in the last step (a contact with points between their colliders, or a shell that
   * stopped it just short of one), or null: a station, an asteroid or anything else is not a ship, and a ghosted or disposed
   * hull is left out. Asked only on a hit, so the closures it makes are not per frame.
   *
   * `met` is written besides, for a hull that went as `going` says and had `hitLost` taken off it: the touch, that ship's or
   * anything's, that pushed it the way the speed was taken; and the wall it was going along, if there is one.
   */
  private touched(world: RAPIER.World, going: THREE.Vector3): Vehicle | null {
    const body = this.body;
    const speed = going.length();
    const lost = hitLost.length();
    let found: Vehicle | null = null;
    let best = MET_ALIKE;
    met.way.copy(hitLost).divideScalar(Math.max(1e-6, lost));
    met.deep = 0;
    met.points = 0;
    met.on = null;
    met.body = null;
    met.wall = -Infinity;
    for (let i = 0, n = body.numColliders(); i < n; i++) {
      const mine = body.collider(i);
      world.contactPairsWith(mine, (other) => {
        const their = other.parent();
        const v = HULLS.get(other.handle);
        const ship = v && v !== this && v.spec.ship && !v.ghost && !v.disposed && v.body.isValid() && their?.handle === v.body.handle ? v : null;
        if (found && ship !== found) return;
        world.contactPair(mine, other, (m, flipped) => {
          const points = m.numContacts();
          if (!points) return;
          let deep = -m.contactDist(0);
          let deepest = 0;
          for (let k = 1; k < points; k++) {
            if (-m.contactDist(k) <= deep) continue;
            deep = -m.contactDist(k);
            deepest = k;
          }
          const way = hitWay.copy(m.normal() as THREE.Vector3).multiplyScalar(flipped ? -1 : 1);
          if (ship && !found) {
            found = ship;
            best = MET_ALIKE;
          }
          const alike = way.dot(hitLost) / lost;
          if (alike > best) {
            best = alike;
            met.way.copy(way);
            met.deep = deep;
            met.body = ship ? null : their;
            met.on = other;
            // (The engine tells of places it is still metres off besides those that touch.)
            met.points = 0;
            for (let k = 0; k < points && met.points < 8; k++) if (-m.contactDist(k) >= deep - WALL_NEAR) placeOn(m, flipped, k, other).toArray(hitPoints, 3 * met.points++);
          }
          if (!ship && deep > Math.max(-WALL_NEAR, met.wall) && !their?.isDynamic() && strikeOf(Math.abs(going.dot(way)), speed) === HIT_SCRAPE) {
            met.wall = deep;
            met.wallWay.copy(way);
            met.wallAt.copy(placeOn(m, flipped, deepest, other));
          }
        });
      });
    }
    const stoppedBy = this.shellMet?.hull;
    return found ?? (stoppedBy && stoppedBy.spec.ship && !stoppedBy.ghost && !stoppedBy.disposed ? stoppedBy : null);
  }

  /**
   * A crash or a scrape (`strikeOf`), for a hull that went as `going` says when a step took `lost` m/s (`hitLost`) off it; `met` is
   * written with whom or what it met, the way straight into it and how fast the two came together along that.
   *
   * A wall is many triangles, and a hull that goes along it meets the edge of each next one as if it stood out of the wall:
   * nothing is there, but the engine stops it for one step, as hard as a post would, or throws it aside. What stands out of the
   * wall's face is what tells the two apart: a seam is in it, and is a scrape on that wall whatever it did (`met.seam`).
   */
  private strike(going: THREE.Vector3, lost: number, world: RAPIER.World): number {
    const other = (met.ship = this.touched(world, going));
    met.theirs = other ? partnerLoss(lost, this.body.mass(), other.body.mass()) : 0;
    // The wall it scraped a moment ago is there when it touches nothing of it but a seam, or nothing at all: it is kept a hair off
    // it, and a slow frame is several steps of the engine, of which one after the hit may have carried it off again.
    if (!other && met.wall === -Infinity && this.scrapeTaken > 0 && strikeOf(Math.abs(going.dot(this.scrapeWay)), going.length()) === HIT_SCRAPE) {
      met.wall = 0;
      met.wallWay.copy(this.scrapeWay);
      met.wallAt.fromArray(hitPoints);
    }
    met.seam = !other && met.wall > -Infinity && met.points > 0 && met.way.dot(met.wallWay) < SAME_FACE && inFace();
    const by = this.cameAt(going, other, met.theirs / lost);
    met.into = Math.max(0, by.dot(met.way));
    // It touches nothing, and lost more than anything it flew into could take off it and throw it back with: it was shoved.
    met.shoved = !other && met.points === 0 && met.wall === -Infinity && lost > 2 * met.into;
    if (met.shoved) return HIT_CRASH;
    if (!met.seam) {
      // Kept off one wall and against another on its other side: what closes in on it stops it, however flat it lies to each.
      if (this.scrapeFor > SCRAPE_FEEL && met.way.dot(this.scrapeWay) < CLOSED_IN) return HIT_CRASH;
      if (this.straight(going, by, other)) {
        if (other || met.wall === -Infinity || met.points > 0) return HIT_CRASH;
        if (this.pos.distanceToSquared(this.seamAt) < SEAM_PLACE * SEAM_PLACE) {
          this.seamAt.setScalar(Infinity);
          return HIT_CRASH;
        }
        this.seamAt.copy(this.pos);
        met.seam = true;
      }
    }
    // The wall is what it is deepest in: what pushed it may have been a seam, which pushes any way at all.
    if (!other && met.wall > -Infinity) {
      met.way.copy(met.wallWay);
      met.deep = met.wall;
      met.into = Math.max(0, by.dot(met.way));
    }
    // (What the engine tells of a touch is how it stood before the step, and the step carried the hull on.)
    met.deep += this.went.dot(met.way);
    if (met.seam) met.deep = Math.max(met.deep, SEAM_FLAT);
    if (other) {
      const their = other.body.linvel(bodyGo);
      met.deep -= (their.x * met.way.x + their.y * met.way.y + their.z * met.way.z) * FIXED_DT;
    }
    return HIT_SCRAPE;
  }

  /**
   * Whether a hull that went as `going` says, and came at what it met as `by` says, went straight into it (`strikeOf`). Of two ships
   * that move, one of them must have flown straight at the other besides: two side by side that drift together close in on one
   * another and nothing else, which is straight by that alone, and only brush.
   */
  private straight(going: THREE.Vector3, by: THREE.Vector3, other: Vehicle | null): boolean {
    if (strikeOf(met.into, by.length()) !== HIT_CRASH) return false;
    if (!other || strikeOf(Math.abs(going.dot(met.way)), going.length()) === HIT_CRASH) return true;
    const theirs = hitWay.copy(going).sub(by);
    return strikeOf(Math.abs(theirs.dot(met.way)), theirs.length()) === HIT_CRASH;
  }

  /**
   * A step took `lost` m/s (`hitLost`, the way it took it) off the velocity a ship in flight was told to fly at: a building, an
   * asteroid, a station, another ship.
   *
   * At a slant it is a scrape: the ship is hurt a little, its command is kept off the wall for a moment and its speed along the
   * wall and its controls stay. Straight into it, it is a crash: most of the speed is gone, the hull is hurt by what it lost, and
   * for a moment nothing is commanded, so the contacts can push it clear rather than the throttle driving it deeper in, which
   * wedged it there.
   *
   * With another ship it is how the two came together that says which, so both come to the same answer. The other is hurt by its
   * own part of it, which the momentum the contact moved gives from this hull's loss (times this mass over that one's), whether or
   * not it can measure its own (held by a pause, in its own hit's moment, hovering on its springs). Anything else (a station, an
   * asteroid, the Star Destroyer) hurts only this hull, uncapped. A collision between two ships is capped by each ship's own stats.
   */
  private hitInFlight(lost: number, physics: Physics): void {
    const verdict = this.strike(this.commanded, lost, physics.world);
    const other = met.ship;
    if (verdict === HIT_SCRAPE) {
      const mass = this.body.mass();
      const mine = other ? other.body.mass() / (mass + other.body.mass()) : 1;
      const into = met.into;
      this.scrape(into * mine, SHIP_HIT_LOSS, 1, other, physics.steps);
      this.blowWith = null;
      other?.rammed(this, into * (1 - mine), physics.steps, true);
      return;
    }
    if (lost <= SHIP_HIT_LOSS) return;
    // What stands still takes no more off a hull than it came with, and its bounce: what is over that is the engine putting out one
    // that was turned into a wall (`notThrown`). It is let out by the contacts as after any crash, but it is no blow.
    if (!other && !(met.shoved && !this.wasInWall(physics.world))) lost = Math.min(lost, hitBy.length() * 1.1);
    this.endScrape();
    if (lost > SHIP_HIT_LOSS) {
      this.justHit = lost;
      this.scraped = false;
      this.hurtHull((lost - SHIP_HIT_LOSS) * HULL_RULE.crashHull, other);
    }
    this.cruise = Math.min(this.cruise, Math.max(4, this.cruise * 0.3));
    this.hitCooldown = SHIP_HIT_FREE;
    this.blowWith = this.solids.length ? other : null;
    this.blowTaken = lost;
    this.blowSeen.copy(this.commanded).sub(hitLost);
    other?.rammed(this, met.theirs, physics.steps, false);
  }

  /** Whether a ship told to fly at `told` m/s went where that would have brought it in the last step, or was held short of it (`turnBy`). */
  private heldShort(told: number): void {
    if (this.idle) return;
    const went = this.went;
    const far = told * SHORT_OF * FIXED_DT;
    if (told > SHIP_HIT_LOSS && went.x * went.x + went.y * went.y + went.z * went.z < far * far) this.short++;
    else {
      this.short = 0;
      this.freeTurn.copy(this.attitude);
    }
  }

  /**
   * A ship is turned by hand, whatever stands in its way, to `a`, with its nose along `nose`; and the engine, which carries a fast
   * body only to a hair before what it would go through and tells of nothing, then has it off what it was about to touch, or in the
   * wall it goes along, at every step, and carries it nowhere: it hung there for as long as its pilot turned. So a turn that has it
   * held short is held back.
   *
   * It keeps the turn it has while the touch may yet come (`SHORT_WAITS`): that, and the crash or the scrape that comes of it, is the
   * next step's. And along a wall it has scraped, once it was held so and until that scrape is over, its nose goes no further into the
   * wall than when it last got on: what of the turn would take it there is left out, and the pilot has all the rest of it.
   */
  private turnBy(a: THREE.Quaternion, nose: THREE.Vector3): void {
    const held = this.short > 0;
    this.pinned = this.scrapeFor > 0 && (this.pinned || held);
    if (held && this.short % (SHORT_WAITS + 1) !== 0) nose.set(0, 0, 1).applyQuaternion(a.copy(this.body.rotation(bodyTurn) as THREE.Quaternion));
    if (!this.pinned) return;
    const over = nose.dot(this.scrapeWay) - tmp2.set(0, 0, 1).applyQuaternion(this.freeTurn).dot(this.scrapeWay);
    if (over > 0) a.premultiply(qTmp.setFromUnitVectors(nose, tmp2.copy(nose).addScaledVector(this.scrapeWay, -over).normalize())).normalize();
  }

  /**
   * How a hull that went as `going` says came at what it met, by what each was doing before that. Another ship: what it was told
   * to fly at, or, on its springs or in a hit's moment, what it does now less what this one has just given it (`share` of
   * `hitLost`); one that something holds, or that was left standing, stands still. Something carried along its own way, a lift or
   * another player's ship: how it goes. Anything else that moves, a speeder or a crate: what it does now less what it was given.
   */
  private cameAt(going: THREE.Vector3, other: Vehicle | null, share: number): THREE.Vector3 {
    const by = hitBy.copy(going);
    if (!other) {
      if (met.body && !met.body.isFixed()) by.sub(met.body.linvel(bodyGo) as THREE.Vector3);
      if (met.body?.isDynamic()) by.addScaledVector(hitLost, this.body.mass() / met.body.mass());
    } else if (other.commandedValid) by.sub(other.commanded);
    else if (!other.holdOn && !other.held && !other.still) by.sub(other.body.linvel(bodyGo) as THREE.Vector3).addScaledVector(hitLost, share);
    return by;
  }

  /**
   * A scrape in which `into` m/s of this hull's speed went into what it touched: it is hurt by what of it is past `least`, once
   * for as long as one touch lasts and by the hardest of it, and is slowed as far as a wall holds it (`HULL_RULE.wallHold`; a hull
   * on its springs is slowed by the contact itself). A ship is kept off it for a moment besides (`alongScrape`): that lies along
   * `met.way`, or, for the other of two ships (`side` -1), against it.
   */
  private scrape(into: number, least: number, side: 1 | -1, other: Vehicle | null, steps: number): void {
    if (into > this.scrapeTaken) {
      this.hurtHull((into - Math.max(least, this.scrapeTaken)) * HULL_RULE.scrapeHull, other);
      this.scrapeTaken = into;
    }
    if (this.airborne) this.cruise = Math.max(0, this.cruise - into * HULL_RULE.wallHold);
    this.scrapeWay.copy(met.way).multiplyScalar(side);
    this.scrapeDeep = Math.max(0, met.deep) * (other ? 0.5 : 1);
    this.scrapeFor = SCRAPE_HOLD;
    this.shown(Math.min(SCRAPE_SHOWN, into), steps, true);
  }

  /**
   * The moment a scrape keeps the command off the wall runs out here, and then the ship flies at it again as its pilot has it. If
   * it touches again within as long after that, it is the same touch going on; if not, the touch is over and the next is a new one.
   */
  private stepScrape(dt: number): void {
    this.scrapeFor -= dt;
    // (And a frame more, or on a slow one the touch would be over before it could be felt.)
    if (this.scrapeFor < -SCRAPE_HOLD - dt) this.endScrape();
  }

  /** The touch is over: what comes next is a new one, and may be charged and stopped at this same place again. */
  private endScrape(): void {
    this.scrapeFor = 0;
    this.scrapeTaken = 0;
    this.seamAt.setScalar(Infinity);
  }

  /**
   * A ship's command in a scrape's moment, `time` seconds of steps ahead: what of the course goes into the wall is left out, and
   * the speed along it is flown. First the hull is eased out of the wall as far as it was driven in, for in it every seam stops
   * it (`strike`); at the end of the moment it leans on the wall, ever so little, and is told so by what the step takes off it if
   * the wall is still there: then the scrape goes on. A pilot who has turned straighter into the wall than a scrape is let fly
   * into it.
   */
  private alongScrape(go: THREE.Vector3, time: number): void {
    const into = go.dot(this.scrapeWay);
    if (into <= 0) return;
    let lean = 0;
    if (this.scrapeDeep > 0) {
      lean = -Math.min(Math.max(SCRAPE_OUT, this.scrapeTaken), this.scrapeDeep / time);
      this.scrapeDeep += lean * time;
    } else if (this.scrapeFor < SCRAPE_FEEL && strikeOf(into, go.length()) === HIT_SCRAPE) lean = Math.min(into, SCRAPE_LEAN);
    go.addScaledVector(this.scrapeWay, lean - into);
  }

  /**
   * The rest of a blow with another ship. The first step of it may take a few metres a second and one a moment later most of
   * the speed, as the outlines' parts meet, and the hit test does not listen in between (`SHIP_HIT_FREE`): so for as long as it
   * does not, what that same ship still takes off this one is read against what the hull was flying at before the blow, and
   * both are hurt for the part not yet charged, to the same sum as if it had all come at once. Nothing else is done again: the
   * throttle's cut and the shove belong to the first step. What anything but that ship takes, a wall it bounces into or the
   * air, is not the blow's, and moves what it is read against.
   */
  private restOfBlow(physics: Physics): void {
    const other = this.blowWith!;
    if (this.hitCooldown <= 0 || !this.airborne || this.ghost || this.destroyed || other.disposed || !other.body.isValid()) {
      this.blowWith = null;
      return;
    }
    const lv = this.body.linvel(bodyGo);
    const seen = this.blowSeen;
    const sx = lv.x - seen.x;
    const sy = lv.y - seen.y;
    const sz = lv.z - seen.z;
    seen.set(lv.x, lv.y, lv.z);
    const step = Math.sqrt(sx * sx + sy * sy + sz * sz);
    const lost = hitLost.copy(this.commanded).sub(lv as THREE.Vector3).length();
    if (step < SHIP_BLOW_LEAST || this.touched(physics.world, this.commanded) !== other) {
      this.commanded.x += sx;
      this.commanded.y += sy;
      this.commanded.z += sz;
      return;
    }
    const more = lost - this.blowTaken;
    if (more < SHIP_BLOW_LEAST) return;
    const mine = this.body.mass();
    const theirs = other.body.mass();
    const was = partnerLoss(this.blowTaken, mine, theirs);
    const now = partnerLoss(lost, mine, theirs);
    // Whoever is aboard is jolted by what a hit takes past the threshold, which they have had taken off them once already.
    this.justHit = more + Math.min(this.blowTaken, HIT_THRESHOLD);
    this.scraped = false;
    this.blowTaken = lost;
    this.hurtHull(more * HULL_RULE.crashHull, other);
    if (was <= SHIP_HIT_LOSS) other.rammed(this, now, physics.steps, false);
    else if (!other.ghost && !other.destroyed) {
      other.hurtHull((now - was) * HULL_RULE.crashHull, this);
      other.shown(now - was + Math.min(was, HIT_THRESHOLD), physics.steps, false);
    }
  }

  /** A hit to show, this hull's own or one another ship worked out for it: at once by a hull that has stepped this frame, else on its step. With a crash and a scrape in one step it is a crash. */
  private shown(lost: number, steps: number, scraped: boolean): void {
    if (this.steppedAt === steps) {
      this.scraped = scraped && (this.justHit <= 0 || this.scraped);
      this.justHit = Math.max(this.justHit, lost);
    } else {
      this.keptScrape = scraped && (this.keptHit <= 0 || this.keptScrape);
      this.keptHit = Math.max(this.keptHit, lost);
    }
  }

  /**
   * A collision another ship found first, in which this hull lost `lost` m/s along `hitLost` (worked out by the one that found
   * it): hurt as by its own hit test, by a crash given the contacts' moment, and not measured again by its own test this frame.
   * `steps` is `Physics.steps` now: a hull that has stepped this frame shows the hit at once, one that has not on its
   * step. A ghosted, disposed or destroyed hull takes nothing.
   */
  private rammed(by: Vehicle, lost: number, steps: number, scraped: boolean): void {
    if (this.invulnerable || lost <= SHIP_HIT_LOSS || this.ghost || this.disposed || this.destroyed) return;
    if (scraped) this.scrape(lost, SHIP_HIT_LOSS, -1, by, steps);
    // What it loses from here on is the other's to work out, not its own hit test's nor the rest of a blow of its own.
    this.forgetFlight();
    if (!scraped) {
      this.hitCooldown = SHIP_HIT_FREE;
      if (this.airborne) this.cruise = Math.min(this.cruise, Math.max(4, this.cruise * 0.3));
      this.hurtHull((lost - SHIP_HIT_LOSS) * HULL_RULE.crashHull, by);
      this.shown(lost, steps, false);
    }
    const wayX = hitLost.x;
    const wayZ = hitLost.z;
    // A ship standing where it was left is moved by a ram. One down on its gear is held to its place, which may already have
    // taken off it the speed the collision gave it, so it is given that speed again as it comes loose: along the ground, the
    // way it was struck.
    const down = this.landed;
    this.takeHold();
    if (!down || this.landed) return;
    const flat = Math.sqrt(wayX * wayX + wayZ * wayZ);
    if (flat > 1e-3) this.body.setLinvel({ x: (wayX / flat) * lost, y: 0, z: (wayZ / flat) * lost }, true);
  }

  /**
   * A grappling rope's pull on the hull (the only caller is the grapple, which has already taken a parked hull's brake
   * off it): the impulse `j` put on the body at the world point `at`, and the same change of speed told to both of the
   * hull's own hit tests, so neither reads the rope as a collision -- added to what the next step's test measures from
   * (as the eased cap tells it of its own change), and its downward part kept for the hard floor (`toldDown`). Reads no
   * tune and nothing of the player. A disposed hull's body is never asked anything.
   */
  pulled(j: PullVector, at: PullVector): void {
    if (this.disposed) return;
    const body = this.body;
    if (!body.isValid()) return;
    this.takeHold();
    this.leftWith = Infinity;
    body.applyImpulseAtPoint(j, at, true);
    const m = body.mass();
    if (!(m > 0)) return;
    if (this.prevVelValid) {
      this.prevVel.x += j.x / m;
      this.prevVel.y += j.y / m;
      this.prevVel.z += j.z / m;
    }
    if (j.y < 0) this.toldDown -= j.y / m;
    // A race-driven hull commands its velocity every step and its command wins over the rope, so the grapple hands it
    // none of a catch (`VehicleSource.takesPull`); a pull that reaches one all the same is told to the drive's own hit
    // test, so a hooked racing hull is never hurt by the rope.
    this.race?.told(j.x / m, j.y / m, j.z / m);
  }

  /** Whether the race drive holds the hull now (src/vehicles/raceDrive.ts): what the rider's jolt, the fling and the display ask. */
  get raceDriven(): boolean {
    return !!this.race?.active;
  }

  /**
   * The race box in and the hull's own colliders out, or back again (`raceBoxCollider`; enabling, never adding or
   * removing, so the body's mass never changes and nothing is left behind). A vehicle with no race box keeps its own
   * hull and takes the race box's friction on it instead, given back on the way out.
   */
  setRaceHull(on: boolean): void {
    if (!this.body.isValid()) return;
    const box = this.raceBoxCollider;
    if (box) {
      box.setEnabled(on);
      for (const c of this.ownHull) c.setEnabled(!on);
      return;
    }
    this.raceRub = on;
    this.putRub();
  }

  /**
   * How hard the hull's own shapes are held by what they slide along. The outline, which meets walls and other hulls:
   * `HULL_RULE.wallHold`, or in a race the race's, and under the Min rule either way, since by the engine's default half a wall's
   * own would be left; so has the one box of a machine that has no outline. The Min rule is stronger than the
   * default's, so whoever flies slides on whatever it brushes, by its own shapes alone. Everything else has a grip of 0.4: the full
   * model, which people and loose things meet, an animal and a hull made the old way; what `lies`, or it would slide off anything
   * that slopes; and the shell, for it is a deck to whatever lies on it, and under the Min rule nothing would lie there, still or
   * not.
   */
  private putRub(): void {
    this.rubNow = HULL_RULE.wallHold;
    const box = HULL_RULE.parts && !this.solids.length && !this.spec.animal;
    for (let i = 0; i < this.ownHull.length; i++) {
      const c = this.ownHull[i];
      const slides = this.raceRub || (!this.lies && (box || this.solids.includes(c)));
      c.setFriction(this.raceRub ? RACE_TUNE.wallFriction : slides ? this.rubNow : 0.4);
      c.setFrictionCombineRule(slides ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average);
    }
  }

  /**
   * Back to the springs from the race drive: gravity and damping as the constructor builds them, the hull's own
   * colliders back, the springs' hit test told to skip a step and measure afresh, and the top held at the speed the
   * hull has so `HOVER_TUNE.easeCap` brings it down at the brake rather than snapping it.
   */
  handBack(): void {
    if (!this.body.isValid()) return;
    this.body.setGravityScale(1, true);
    this.body.setLinearDamping(AIR_DRAG);
    this.setRaceHull(false);
    this.skipHitCheck = true;
    this.prevVelValid = false;
    const l = this.body.linvel();
    this.speedCap = Math.hypot(l.x, l.z);
  }

  /** A scrape's or a strike's cost to the hull, never taking it under `floor` (and never raising one already under it). */
  raceHurt(amount: number, floor: number): void {
    if (this.invulnerable || !(amount > 0) || this.hp <= floor) return;
    this.hp = Math.max(floor, this.hp - amount);
  }

  /** A race crash: the hull is gone, and the game's own path takes the vehicle away and throws its rider. */
  raceWreck(): void {
    if (this.invulnerable) return;
    this.hp = 0;
  }

  /**
   * Whether a collider rides one of the hull's wings, and whether that wing is swinging now: `none` for a collider that
   * rides no wing (or is not the hull's), `still` for one on a wing at rest, `moving` for one on a wing on its way open or
   * shut. A grapple anchored on such a piece lets go as its wing starts to move. Walks the piece's parents, nothing made.
   */
  wingStateOf(handle: number): 'none' | 'still' | 'moving' {
    const pieces = this.movingPieces;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.collider.handle !== handle) continue;
      const goal = this.wings.target ? 1 : 0;
      const list = this.wings.list;
      for (let w = 0; w < list.length; w++) {
        const wing = list[w];
        let o: THREE.Object3D | null = p.mesh;
        while (o && o !== wing.pivot) o = o.parent;
        if (o) return wing.open !== goal ? 'moving' : 'still';
      }
      return 'still';
    }
    return 'none';
  }

  /**
   * The wings open in flight with room under them and close on the ground (the flight rule,
   * `wingsWanted`, on last step's height) unless a hand over the rule says otherwise (`wingWant`),
   * each turned about its own Z over its own time, the way the client turns the wing objects it
   * hangs on the hull. Positional, nothing allocated.
   */
  private updateWings(dt: number): void {
    if (!this.wings.length) return;
    const w = this.wings;
    // Every hand on the wings, in the one order `wingWant` keeps: the console, a dock, the pilot, an NPC pilot, the flight rule.
    w.want = wingWant(w, this.airborne, this.space, this.aboveGround, this.wingClearance, Math.abs(this.speed), this.spec.maxSpeed * (this.space ? 2 : 1), this.wingOpenFactor);
    if (w.step(dt)) this.followWings();
  }

  /**
   * Every wing straight to open or shut, with the colliders that ride them: what a dock does to a hull it stands where it
   * is outright (`Docking.park`), so the ship comes back to its dock with them already shut instead of folding them in
   * front of the player as the loading screen lifts. A snap moves nothing that can be seen, so the wings' sound takes no
   * note of it. Nothing allocated.
   */
  snapWings(open: boolean): void {
    if (!this.wings.length) return;
    this.wings.snap(open);
    this.followWings();
  }

  /** The hull colliders under a wing's pivot, moved to where their meshes now stand in the vehicle's frame. */
  private followWings(): void {
    if (!this.movingPieces.length) return;
    this.group.updateMatrixWorld(true);
    wingInv.copy(this.group.matrixWorld).invert();
    for (const p of this.movingPieces) {
      wingRel.multiplyMatrices(wingInv, p.mesh.matrixWorld).decompose(wingP, wingQ, wingS);
      p.collider.setTranslationWrtParent(wingP);
      p.collider.setRotationWrtParent(wingQ);
    }
  }

  /**
   * Where a gun fires from and which way, in the world, now: its node's place and +Z (a wing that turned carries it),
   * else its place from the spawn; a gun pointing away from the nose fires along it. Allocation-free; call after
   * `group.updateMatrixWorld(true)`.
   */
  muzzle(g: ShipGun, outPos: THREE.Vector3, outDir: THREE.Vector3): THREE.Vector3 {
    noseTmp.set(0, 0, 1).applyQuaternion(this.group.quaternion);
    if (g.node) {
      g.node.getWorldPosition(outPos);
      outDir.set(0, 0, 1).applyQuaternion(g.node.getWorldQuaternion(muzzleQ));
    } else {
      outPos.copy(g.pos).applyMatrix4(this.group.matrixWorld);
      outDir.copy(g.dir).applyQuaternion(this.group.quaternion);
    }
    outDir.normalize();
    if (outDir.dot(noseTmp) < 0.5) outDir.copy(noseTmp);
    return outPos;
  }

  /**
   * The wings, their rule and their colliders, for the console (__debug.wings; allocates, console only): each wing's
   * share open and angle now (the client's degrees) and the hull hardpoint its mount stands nearest; each moving
   * collider's distance from its mesh, in the body's frame (`off`, 0.00 once followWings has run) and in the world
   * (`world`: 0.00 parked; in flight the body leads the drawn group by up to a step); the guns and where each fires from now.
   */
  wingReport(): Record<string, unknown> {
    const n2 = (n: number) => Number(n.toFixed(2));
    const s = this.spec;
    const model = this.hull;
    this.group.updateMatrixWorld(true);
    const hullPoints: { name: string; at: THREE.Vector3 }[] = [];
    model.traverse((o) => {
      const name = hardpointName(o);
      if (name !== null && !partOf(o, model)) hullPoints.push({ name, at: o.getWorldPosition(new THREE.Vector3()) });
    });
    const wings = this.wings.list.map((w) => {
      const mount = w.pivot.parent ?? w.pivot;
      const at = mount.getWorldPosition(new THREE.Vector3());
      let best: { name: string; d: number } | null = null;
      for (const h of hullPoints) {
        const d = h.at.distanceTo(at);
        if (!best || d < best.d) best = { name: h.name, d };
      }
      return { file: w.label, open: n2(w.open), deg: n2(-THREE.MathUtils.radToDeg(w.angle) * easeWing(w.open)), stands: best ? `${best.name} (${best.d.toFixed(2)} m)` : 'no hull hardpoint' };
    });
    wingInv.copy(this.group.matrixWorld).invert();
    const colliders = this.movingPieces.map((p) => {
      wingRel.multiplyMatrices(wingInv, p.mesh.matrixWorld).decompose(wingP, wingQ, wingS);
      const t = p.collider.translationWrtParent();
      const off = t ? Math.hypot(t.x - wingP.x, t.y - wingP.y, t.z - wingP.z) : NaN;
      // In the world as well: the collider where the body puts it against the mesh where the group draws it, which
      // also catches a body and a group that disagree (`off` is only the last pose followWings gave it).
      const w = p.collider.translation();
      const mw = p.mesh.getWorldPosition(new THREE.Vector3());
      return { mesh: p.mesh.name || p.mesh.parent?.name || 'unnamed', off: n2(off), world: n2(Math.hypot(w.x - mw.x, w.y - mw.y, w.z - mw.z)) };
    });
    const from = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const guns = this.guns.map((g) => ({ hardpoint: g.hardpoint ?? null, turret: !!g.turret, at: this.muzzle(g, from, dir).toArray().map(n2) }));
    const top = s.maxSpeed * (this.space ? 2 : 1);
    return {
      ship: s.id,
      rule: WING_RULE.speed,
      factor: this.wingOpenFactor,
      topNow: n2(top * wingTopFactor(this.wingOpenFactor, this.wings.progress)),
      drop: n2(this.wingDrop),
      clearance: n2(this.wingClearance),
      aboveGround: Number.isFinite(this.aboveGround) ? n2(this.aboveGround) : null,
      below: n2(this.wingBelow),
      speed: n2(Math.abs(this.speed)),
      airborne: this.airborne,
      want: this.wings.want,
      target: this.wings.target,
      forced: this.wings.force,
      pilot: this.wings.pilot,
      brain: this.wings.brain,
      dockHold: this.wings.dockHold,
      wings,
      colliders,
      guns,
      unhung: this.unhung,
    };
  }

  /**
   * Trimesh colliders on the body from the model's meshes in the vehicle's frame: every mesh of a
   * plain model, and of a portal building only the shell's (cell 0), less those marked
   * `noCollider` (the parts of a hull with more than PART_LIMIT). Built in the closed pose; a mesh
   * under a wing's pivot is a moving piece that `followWings` moves with it, and the mass goes on
   * the first piece that never moves. With `mass` null they are the new way's skin: they weigh nothing, the
   * outline has the weight, and they meet no wall. Returns how many were made.
   */
  private hullColliders(model: THREE.Object3D, world: RAPIER.World, mass: HullMass | null): number {
    this.group.updateMatrixWorld(true);
    const groupInverse = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    let pieces = 0;
    let triangles = 0;
    const meshes: { mesh: THREE.Mesh; moving: boolean }[] = [];
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || cellIndexOf(o) > 0 || mesh.userData.noCollider) return;
      meshes.push({ mesh, moving: underPivot(o, model) });
    });
    // Still pieces first (a stable sort), so the mass lands on one that never moves.
    meshes.sort((a, b) => Number(a.moving) - Number(b.moving));
    for (const { mesh, moving } of meshes) {
      const posAttr = mesh.geometry.getAttribute('position');
      if (!posAttr || posAttr.count < 3 || posAttr.itemSize !== 3 || (posAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
      const idx = mesh.geometry.getIndex();
      const raw = idx ? new Uint32Array(idx.array as ArrayLike<number>) : Uint32Array.from({ length: posAttr.count - (posAttr.count % 3) }, (_, i) => i);
      const clean = cleanTrimesh(new Float32Array(posAttr.array as ArrayLike<number>), raw);
      if (!clean) continue;
      const indices = clean.indices;
      new THREE.Matrix4().copy(groupInverse).multiply(mesh.matrixWorld).decompose(p, q, sc);
      let vertices = clean.vertices;
      if (Math.abs(sc.x - 1) > 1e-4 || Math.abs(sc.y - 1) > 1e-4 || Math.abs(sc.z - 1) > 1e-4) {
        // A scaled node: the scale goes into the vertices, since a collider has none.
        vertices = vertices.slice();
        for (let i = 0; i < vertices.length; i += 3) {
          vertices[i] *= sc.x;
          vertices[i + 1] *= sc.y;
          vertices[i + 2] *= sc.z;
        }
      }
      const desc = RAPIER.ColliderDesc.trimesh(vertices, indices, TRIMESH_FLAGS).setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setRestitution(0.1).setCollisionGroups(mass ? HULL_GROUPS : SKIN_OUTSIDE).setSolverGroups(HULL_SOLVER);
      // Only a hull made of nothing but wings would put the weight on a piece that moves.
      if (mass && pieces === 0) weigh(desc, mass, p, q);
      else desc.setDensity(0);
      const collider = world.createCollider(desc, this.body);
      this.colliderHandles.push(collider.handle);
      if (moving) this.movingPieces.push({ collider, mesh });
      pieces++;
      triangles += indices.length / 3;
    }
    if (pieces) console.info(`${this.spec.id}: hull collision from ${pieces} meshes${this.movingPieces.length ? ` (${this.movingPieces.length} riding the wings)` : ''}, ${triangles} triangles`);
    return pieces;
  }

  /**
   * The outline's colliders on the body: one convex shape a part, where its node stands in the vehicle's frame, those on a wing
   * filed with `movingPieces` so they follow it. The weight goes on the first that never moves. Parts the engine can make
   * nothing of are left out; should that be all of them, one box round the hull stands for them.
   */
  private outlineColliders(parts: readonly SolidPart[], physics: Physics, mass: HullMass): void {
    // Read against the group as it stands, as `hullColliders` reads its meshes.
    this.group.updateMatrixWorld(true);
    const groupInverse = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const at = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const add = (desc: RAPIER.ColliderDesc): RAPIER.Collider => {
      if (this.solids.length === 0) weigh(desc, mass, at, turn);
      else desc.setDensity(0);
      desc.setTranslation(at.x, at.y, at.z).setRotation({ x: turn.x, y: turn.y, z: turn.z, w: turn.w }).setRestitution(0.1).setCollisionGroups(SOLID_OUTSIDE);
      const c = physics.world.createCollider(desc, this.body);
      physics.markOutline(c, true);
      this.solids.push(c);
      return c;
    };
    // Still parts first (a stable sort), so the weight lands on one that never moves.
    for (const part of [...parts].sort((a, b) => Number(a.moving) - Number(b.moving))) {
      new THREE.Matrix4().copy(groupInverse).multiply(part.frame.matrixWorld).decompose(at, turn, sc);
      const points = new Float32Array(part.points.length);
      for (let i = 0; i + 2 < points.length; i += 3) {
        points[i] = part.points[i] * sc.x;
        points[i + 1] = part.points[i + 1] * sc.y;
        points[i + 2] = part.points[i + 2] * sc.z;
      }
      const desc = RAPIER.ColliderDesc.convexHull(points);
      if (!desc) continue;
      const collider = add(desc);
      if (part.moving) this.movingPieces.push({ collider, mesh: part.frame });
    }
    if (this.solids.length) return;
    at.set(mass.centre.x, mass.centre.y, mass.centre.z);
    turn.identity();
    add(this.boxDesc());
  }

  /**
   * The body of whoever wears the pack, as one more part of its outline: their legs hang well under it, and would go through a
   * roof the pack itself clears. It weighs nothing, and is there only while somebody wears it.
   */
  private wearerCollider(physics: Physics, w: NonNullable<VehicleSpec['worn']>): void {
    const half = Math.max(0.05, (w.head - w.feet) / 2 - WEARER_THICK);
    const desc = RAPIER.ColliderDesc.capsule(half, WEARER_THICK)
      .setTranslation(w.middle[0], (w.head + w.feet) / 2, w.middle[1])
      .setDensity(0)
      .setRestitution(0.1)
      .setCollisionGroups(SOLID_OUTSIDE)
      .setEnabled(false);
    this.wearer = physics.world.createCollider(desc, this.body);
    physics.markOutline(this.wearer, true);
  }

  /** The body of whoever wears it (`spec.worn`), off while nobody does; their size against a person's (0: nobody), and the height of the feet it was last stood by. */
  private wearer: RAPIER.Collider | null = null;
  private wornSize = 0;
  private wornFeet = 0;

  /**
   * Who wears the pack: the root of their body, whose scale is their size, or null for nobody. Asked every step, and anything
   * but a pack takes no notice. A pack on the ground goes up onto the back of whoever takes it, their feet a hand over the
   * ground, and down onto the ground when they let it go; one left in the air sinks to the ground as any flyer does.
   */
  wear(by: THREE.Object3D | null): void {
    const w = this.spec.worn;
    const fly = this.spec.fly;
    if (!w || !fly) return;
    const size = by ? by.scale.y : 0;
    if (size === this.wornSize && (size === 0 || this.wornFeet === HULL_RULE.packFeet)) return;
    const put = (size > 0) !== (this.wornSize > 0);
    this.wornSize = size;
    this.wornFeet = HULL_RULE.packFeet;
    const was = fly.floor;
    const stand = size > 0 ? -w.feet * size + HULL_RULE.packFeet : 0;
    // Asked for so much more that it settles where it is to stand; with nobody in it, on the ground.
    this.spec.hover = size > 0 ? stand / (1 - SETTLE_SHARE) : SETTLE_LEAST;
    fly.floor = stand;
    // On the ground it goes with its floor; in the air it keeps the height it has, unless the feet would be under the ground.
    const to = this.altitude <= was + 0.05 ? stand : Math.max(stand, this.altitude);
    const rise = to - this.altitude;
    this.altitude = to;
    if (this.body.isValid() && rise !== 0) {
      const t = this.body.translation(bodyAt);
      t.y += rise;
      this.body.setTranslation(t, true);
      this.skipHitCheck = true;
    }
    if (put) this.putWearer(size > 0);
  }

  /** The wearer's body among the outline's parts, or out of them. */
  private putWearer(on: boolean): void {
    const c = this.wearer;
    if (!c || !this.solids.length) return;
    const at = this.solids.indexOf(c);
    if (on && at < 0) {
      this.solids.push(c);
      this.ownHull.push(c);
      HULLS.set(c.handle, this);
    } else if (!on && at >= 0) {
      this.solids.splice(at, 1);
      const own = this.ownHull.indexOf(c);
      if (own >= 0) this.ownHull.splice(own, 1);
      if (HULLS.get(c.handle) === this) HULLS.delete(c.handle);
    }
    if (!this.body.isValid()) return;
    c.setEnabled(on);
    this.wallsBack();
    this.putOutline();
    this.putRub();
  }

  /** The shell of a hull that has one, laid on the body in the body's own frame. It weighs nothing: the outline has the weight. */
  private shellCollider(model: THREE.Object3D, physics: Physics): void {
    const shell = shellOf(model);
    if (!shell) return;
    const m = new THREE.Matrix4().copy(this.group.matrixWorld).invert().multiply(model.matrixWorld);
    const at = new THREE.Vector3();
    for (let i = 0; i < shell.points.length; i += 3) at.fromArray(shell.points, i).applyMatrix4(m).toArray(shell.points, i);
    const desc = RAPIER.ColliderDesc.trimesh(shell.points, shell.tris, SHELL_FLAGS).setDensity(0).setRestitution(0.1);
    this.shell = physics.world.createCollider(desc, this.body);
    physics.markOutline(this.shell, true);
    this.putOutline();
  }

  /**
   * Fast, a ship goes metres in one step, and a shell is a surface: what is through it by the next step may be too deep to be
   * pushed back. So each part of the ship's outline is carried ahead by what the engine is about to move it, and where it
   * would meet a shell, the speed straight into the shell is cut to what is left to it. The speed along the shell stays, so a
   * ship slides on along a hull it grazes; the hit test reads what was cut as it reads any other loss, off `commanded`.
   */
  private keepOffShells(dt: number, physics: Physics): void {
    const time = physics.stepsAhead(dt) * FIXED_DT;
    // (A frame with no step in it moves nothing, and what the last step met stands.)
    if (time <= 0) return;
    this.shellMet = null;
    if (!SHELLED.length || this.shell || this.ghost) return;
    const go = this.body.linvel(bodyGo);
    for (let i = 0; i < SHELLED.length; i++) {
      const big = SHELLED[i];
      const { shell, hull } = big;
      // (A hull of another world of shapes, a room's, is none of this one's.)
      if (hull?.ghost || big === this.insideOf || physics.world.getCollider(shell.handle) !== shell) continue;
      const their = hull ? hull.body.linvel(shellGo) : STILL;
      const rx = go.x - their.x;
      const ry = go.y - their.y;
      const rz = go.z - their.z;
      const far = Math.sqrt(rx * rx + ry * ry + rz * rz) * time;
      if (far < SHELL_AHEAD) continue;
      // From the big one's middle to its farthest corner, and from this one's underside to its own.
      const reach = big.reach + 1.5 * this.radius + 2 * this.halfHeight + far;
      if (hull) {
        hull.body.rotation(shellTurn);
        shellWay.copy(hull.centre).applyQuaternion(shellTurn).add(hull.pos);
      } else {
        shellTurn.copy(big.turn);
        shellWay.copy(big.middle);
      }
      if (shellWay.distanceToSquared(this.pos) > reach * reach) continue;
      // The engine moves a body's shapes after it at the next step: one put somewhere else since the last would ask from its old place.
      physics.world.propagateModifiedBodyPositionsToColliders();
      // A part is told of the first face it meets and of nothing past it, and what is left of its speed after a cut may meet the
      // next one as fast. So it is asked with a speed of its own, which gives up at every face all that goes into it and leaves
      // that face by a hair (the engine passes over a touch that is being left), until nothing is met; the ship's own speed
      // gives up at each no more than keeps it from going through, and that is asked about last, for it is another way again.
      const ask = shellAsk.set(go.x, go.y, go.z);
      let own = false;
      let met = false;
      let seen = false;
      asked: for (let tries = SHELL_TRIES; tries > 0; tries--) {
        met = false;
        const way = own ? go : ask;
        for (let k = 0; k < this.solids.length; k++) {
          if (!shell.castCollider(their, this.solids[k], way, 0, time, false, shellHit)) continue;
          const n = shellWay.copy(shellHit.normal1 as THREE.Vector3).applyQuaternion(shellTurn);
          const into = (their.x - way.x) * n.x + (their.y - way.y) * n.y + (their.z - way.z) * n.z;
          if (!(into > 0)) continue;
          // The cast tells no side of a face from the other, and from inside every face stands in the way out: a ship that got
          // in is let out.
          if (!seen) {
            this.body.rotation(shellPose);
            if (insideShell(shell, shellMid.copy(this.centre).applyQuaternion(shellPose).add(this.pos), shellGone.set(rx, ry, rz).normalize(), big.faces)) break asked;
          }
          seen = true;
          const soon = shellHit.time_of_impact;
          const most = soon > 1e-6 ? (into * soon + SHELL_INTO) / time : -SHELL_SLACK;
          const off = (their.x - go.x) * n.x + (their.y - go.y) * n.y + (their.z - go.z) * n.z - most;
          if (off > SHELL_SLACK) {
            this.shellMet = big;
            go.x += n.x * off;
            go.y += n.y * off;
            go.z += n.z * off;
          }
          met ||= !own || off > SHELL_SLACK;
          if (!own) ask.addScaledVector(n, into + SHELL_SLACK);
        }
        if (met) continue;
        if (own || !seen) break;
        own = true;
      }
      if (!met) continue;
      // A corner with no way on: no further than its contacts can stop by themselves.
      const dx = go.x - their.x;
      const dy = go.y - their.y;
      const dz = go.z - their.z;
      const left = SHELL_AHEAD / (Math.sqrt(dx * dx + dy * dy + dz * dz) * time);
      if (left >= 1) continue;
      go.x = their.x + dx * left;
      go.y = their.y + dy * left;
      go.z = their.z + dz * left;
      this.shellMet = big;
    }
    if (this.shellMet) this.body.setLinvel(go, true);
  }

  /**
   * A hull whose middle is inside a very big ship: called up in it, run over by it, turned onto by it. Its shell would hold the
   * hull there, so the hull meets no shell until no part of it is in that one any more, and flies out as it likes. Nothing gets
   * in by flying (`keepOffShells`). Asked ten times a second, and only while such a ship stands anywhere: `update` asks that
   * itself, since called at every update this would be built into it, and other calls there would then have their numbers made.
   */
  private stepInside(world: RAPIER.World): void {
    this.insideAsk = INSIDE_EVERY;
    if (this.shell || !this.solids.length) return;
    const middle = shellMid.copy(this.centre).applyQuaternion(shellPose.copy(this.body.rotation(bodyTurn) as THREE.Quaternion)).add(this.body.translation(bodyAt) as THREE.Vector3);
    const was = this.insideOf;
    if (was && !was.hull?.ghost && SHELLED.includes(was)) {
      if (shutIn(was.shell, middle, was.faces)) return;
      for (let i = 0; i < this.solids.length; i++) if (was.shell.contactCollider(this.solids[i], 0)) return;
    }
    this.insideOf = shutInBy(world, middle);
    if (this.insideOf !== was) this.putOutline();
  }

  /**
   * The engine's `push` on a hull on its springs, at a wall. It acts along the nose wherever the pilot looks, and against a wall it
   * holds the hull flat there harder than the steering can turn it: held so, with the throttle down, it never came round. So once a
   * push has got the hull nowhere, or it has not turned as it is steered, for `PRESS_AFTER`, the part of the push that goes into the
   * wall is left out until the hull is off that wall, but for a lean (`PRESS_LEAN`) that keeps it there while the pilot does mean
   * the wall. The engine is asked for the wall only while the hull is held.
   */
  private offWall(push: THREE.Vector3, lv: THREE.Vector3, dt: number, world: RAPIER.World): void {
    if (!HULL_RULE.parts || this.spec.animal) {
      this.pressOn = false;
      return;
    }
    // (An engine that asks no more of it, at its reversing speed, holds it nowhere.)
    if (!this.pressOn && !this.turnHeld && lv.dot(push) >= PRESS_SLOW * push.length()) {
      this.pressFor = 0;
      return;
    }
    this.pressFor += dt;
    if (this.pressFor < PRESS_AFTER) return;
    this.pressAsk -= dt;
    if (this.pressAsk <= 0) {
      this.pressAsk = PRESS_EVERY;
      this.pressWay.set(0, 0, 0);
      let most = 0;
      for (let i = 0, n = this.body.numColliders(); i < n; i++) {
        const mine = this.body.collider(i);
        world.contactPairsWith(mine, (other) => {
          world.contactPair(mine, other, (m, flipped) => {
            let deep = -Infinity;
            for (let k = 0; k < m.numContacts(); k++) deep = Math.max(deep, -m.contactDist(k));
            if (deep < -WALL_NEAR) return;
            const way = hitWay.copy(m.normal() as THREE.Vector3).multiplyScalar(flipped ? -1 : 1);
            const into = way.dot(push);
            if (into <= most) return;
            most = into;
            this.pressWay.copy(way);
          });
        });
      }
      this.pressOn = most > 0;
      if (!this.pressOn) this.pressFor = 0;
    }
    this.easeOff(push);
  }

  /** Leave out what of `push` goes into the wall this hull is held at, but for the lean (`offWall`). */
  private easeOff(push: THREE.Vector3): void {
    const into = push.dot(this.pressWay);
    if (into > 0) push.addScaledVector(this.pressWay, -into * (1 - PRESS_LEAN));
  }

  /**
   * A hull that walls hold while its pilot asks it away from them. Between two posts, or two walls that close in on it, there is no
   * room to turn in, and a ship in the air cannot fly backwards; but there was room the way it came. So once it has got nowhere for
   * `HULL_RULE.outAfter`, it goes back along that way, turned as it was turned, at `HULL_RULE.outSpeed`, until nothing touches it
   * any more and there is room for it to turn (one that its engine drives backwards needs none): given back sooner, a pilot who
   * looks away and holds the throttle drives straight in again. Its walls are as hard as ever all the while, so it goes through
   * none, and it is never faster than that. A pilot who lets go of the keys, or asks for the wall again, has it back at once.
   *
   * Returns whether it is being let out now, and so is flown by nothing else this step. The engine is asked what touches it once in
   * `outAfter`, and ten times a second as it goes, so the closures that makes are not per frame.
   */
  private stepOut(dt: number, drive: DriveInput | null, physics: Physics): boolean {
    if (!drive || !this.solids.length || this.ghost) {
      this.nowhereFor = 0;
      return this.outTo < 0 ? false : this.endOut();
    }
    const body = this.body;
    const t = body.translation(bodyAt);
    const r = body.rotation(bodyTurn);
    const way = this.wayIn;
    if (this.outTo < 0) {
      way.note(t, r, this.went, this.ran);
      const at = this.nowhereAt;
      const turn = this.nowhereTurn;
      const x = t.x - at.x;
      const y = t.y - at.y;
      const z = t.z - at.z;
      const same = r.x * turn.x + r.y * turn.y + r.z * turn.z + r.w * turn.w;
      // (A ship in the air is turned by hand, whatever is in its way: that it turned says nothing of getting anywhere.)
      if (x * x + y * y + z * z > OUT_GONE * OUT_GONE || (same * same < OUT_TURNED && !this.airborne)) {
        at.set(t.x, t.y, t.z);
        turn.copy(r as THREE.Quaternion);
        this.nowhereFor = 0;
        return false;
      }
      this.nowhereFor += dt;
      if (this.nowhereFor < HULL_RULE.outAfter || HULL_RULE.outSpeed <= 0) return false;
      this.nowhereFor = 0;
      if (way.n < 2 || !this.asksOut(drive, way.n - 1) || !this.wallTouched(physics.world)) return false;
      this.outTo = way.n - 1;
      this.outFor = OUT_LATE + OUT_LEAST / HULL_RULE.outSpeed;
      this.outAsk = 0;
    }
    if (!this.asksOut(drive, this.outTo)) return this.endOut();
    this.outAsk -= dt;
    if (this.outAsk <= 0) {
      this.outAsk = OUT_EVERY;
      const gone = tmp.set(t.x, t.y, t.z).distanceTo(this.nowhereAt);
      if (gone >= OUT_LEAST && !this.wallTouched(physics.world) && ((drive.throttle < 0 && !this.airborne) || this.roomToTurn(physics.world))) return this.endOut();
    }
    this.outFor -= dt;
    const a = way.at;
    const speed = HULL_RULE.outSpeed;
    let left = 0;
    let next = false;
    for (;;) {
      const i = this.outTo * WAY_ROW;
      tmp.set(a[i] - t.x, a[i + 1] - t.y, a[i + 2] - t.z);
      qTmp.set(a[i + 3], a[i + 4], a[i + 5], a[i + 6]).multiply(qInv.set(-r.x, -r.y, -r.z, r.w));
      tmp2.set(qTmp.x, qTmp.y, qTmp.z).multiplyScalar(qTmp.w < 0 ? -2 : 2);
      // How far it has yet to go, or its ends have to swing.
      left = Math.max(tmp.length(), tmp2.length() * this.radius);
      if (next) this.outFor = OUT_LATE + left / speed;
      if (left > OUT_NEAR && this.outFor > 0) break;
      way.n = this.outTo + 1;
      if (--this.outTo < 0) return this.endOut();
      next = true;
    }
    const share = 1 / Math.max(left / speed, physics.stepsAhead(dt) * FIXED_DT, FIXED_DT);
    body.setLinvel(tmp.multiplyScalar(share), true);
    body.setAngvel(tmp2.multiplyScalar(share), true);
    this.pos.set(t.x, t.y, t.z);
    q.copy(r as THREE.Quaternion);
    // The attitude goes with the hull: the view from a ship in the air is placed by it, and would stand in the cabin as it was held.
    this.attitude.copy(q);
    this.speed = tmp.dot(fwd.set(0, 0, 1).applyQuaternion(q));
    this.cruise = 0;
    this.endScrape();
    this.pressFor = 0;
    this.pressOn = false;
    this.group.position.copy(this.pos);
    this.group.quaternion.copy(q);
    return true;
  }

  /** Whether it could turn right round where it is: nothing its outline meets is in the round it would sweep, but for what is close over or under it. */
  private roomToTurn(world: RAPIER.World): boolean {
    this.outRoom ??= new RAPIER.Cylinder(this.halfHeight * 0.8, this.radius);
    return !world.intersectionWithShape(this.middle(tmp), UPRIGHT, this.outRoom, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.solids[0].collisionGroups(), undefined, this.body);
  }

  /** The pilot has it back, and no hit is read of what the way out did. */
  private endOut(): boolean {
    this.outTo = -1;
    this.outTurn = !this.spec.ship || this.airborne;
    this.nowhereFor = 0;
    const t = this.body.translation(bodyAt);
    this.nowhereAt.set(t.x, t.y, t.z);
    this.quaternion(this.nowhereTurn);
    this.attitude.copy(this.nowhereTurn);
    this.stick.set(0, 0);
    this.spin.set(0, 0, 0);
    this.body.setAngvel(STILL, true);
    this.forgetFlight();
    this.skipHitCheck = true;
    return false;
  }

  /**
   * Whether what the pilot asks for goes back the way the hull came: backwards, on the way it is steered to look, or up or down.
   * Read against the place of that way a metre and more back from `from`; while it is let out the way may bend, so then only
   * asking for the wall again is a no.
   */
  private asksOut(drive: DriveInput, from: number): boolean {
    if (this.turnsRound(drive)) return true;
    const t = this.body.translation(bodyAt);
    const asked = tmp.set(0, 0, 0);
    if (drive.throttle > 0 && drive.heading !== undefined && drive.heading !== null && !this.spec.ship) asked.set(Math.sin(drive.heading), 0, Math.cos(drive.heading));
    else if (drive.throttle !== 0) asked.set(0, 0, drive.throttle > 0 ? 1 : -1).applyQuaternion(qTmp.copy(this.body.rotation(bodyTurn) as THREE.Quaternion));
    if (drive.up) asked.y += 1;
    if (drive.down) asked.y -= 1;
    if (asked.lengthSq() < 0.25) return false;
    const a = this.wayIn.at;
    for (let k = from; k >= 0; k--) {
      tmp2.set(a[k * WAY_ROW] - t.x, a[k * WAY_ROW + 1] - t.y, a[k * WAY_ROW + 2] - t.z);
      if (tmp2.lengthSq() >= OUT_LEAST * OUT_LEAST) break;
    }
    return asked.dot(tmp2) > (this.outTo < 0 ? 0 : -0.5 * tmp2.length());
  }

  /** Whether the pilot of a ship in the air is turning it away with the throttle open: it has no key for "back", and so asks for the way out with its stick held over, whichever way (`OUT_STICK`). */
  private turnsRound(drive: DriveInput): boolean {
    if (!this.airborne || !(drive.throttle > 0)) return false;
    const x = drive.stickX ?? 0;
    const y = drive.stickY ?? 0;
    return x * x + y * y > OUT_STICK * OUT_STICK;
  }

  /** One box the size of the hull, for a hull with no shape of its own to give. */
  private boxDesc(): RAPIER.ColliderDesc {
    const { min, max } = this.spec.bounds;
    return RAPIER.ColliderDesc.cuboid(Math.max(0.2, (max[0] - min[0]) / 2), Math.max(0.15, (max[1] - min[1]) / 2), Math.max(0.3, (max[2] - min[2]) / 2));
  }

  /** Put a ship straight into flight at `speed` metres a second, on its present heading: arriving from another world in the air. */
  launch(speed: number): void {
    if (!this.spec.ship) return;
    // Off the ground it goes: nothing holds a hull that is launched into flight.
    if (this.landed || this.settleLeft > 0) this.liftOff();
    this.wallsBack();
    this.loose = false;
    this.cruise = speed;
    this.speed = speed;
    this.airborne = true;
    // Arriving in flight, the wings already stand as `wingWant` has them (the ground is not read yet: all the room in the
    // world), from shut: an NPC patrol, whose pilot's hand is shut from the start, arrives with them shut.
    const w = this.wings;
    w.snap(wingWant(w, true, this.space, Infinity, this.wingClearance, speed, this.spec.maxSpeed * (this.space ? 2 : 1), this.wingOpenFactor, false));
    this.followWings();
    this.body.setGravityScale(0, true);
    this.quaternion(this.attitude);
    this.stick.set(0, 0);
    this.spin.set(0, 0, 0);
    this.skipHitCheck = true;
    fwd.set(0, 0, 1).applyQuaternion(this.attitude).multiplyScalar(speed);
    this.body.setLinvel({ x: fwd.x, y: fwd.y, z: fwd.z }, true);
  }

  /**
   * The hull's colliders in no group (the jump flies through what is ahead, as the client's did), or
   * back in exactly the groups each had before (parts hung on the hull keep their own). Trails muted
   * meanwhile. A collider added while ghosted keeps whatever groups it was made with.
   *
   * A ship in the air is solid again only where it has room. Its jump, its dock, its stand or its arrival may leave it in
   * something, and walls closed round it there would hold it or throw it: it flies on out of what it is in first, a ghost still,
   * asked ten times a second (`update`). One that is held, or is down, or is so big that others are inside it, is solid at once.
   */
  setGhost(on: boolean): void {
    this.outFirst = false;
    if (on === this.ghost) return;
    const body = this.body;
    if (!body.isValid()) {
      // The body was removed (the hull disposed): its colliders are gone, and asking for them throws.
      this.ghost = on;
      this.groupsBeforeGhost.length = 0;
      return;
    }
    if (!on && this.airborne && !this.holdOn && !this.shell && this.standsIn()) {
      this.outFirst = true;
      this.outFirstAsk = INSIDE_EVERY;
      return;
    }
    const n = body.numColliders();
    if (on) {
      this.groupsBeforeGhost.length = 0;
      for (let i = 0; i < n; i++) {
        const c = body.collider(i);
        this.groupsBeforeGhost.push(c.collisionGroups());
        c.setCollisionGroups(0);
      }
    } else {
      const kept = Math.min(n, this.groupsBeforeGhost.length);
      for (let i = 0; i < kept; i++) body.collider(i).setCollisionGroups(this.groupsBeforeGhost[i]);
      this.groupsBeforeGhost.length = 0;
    }
    this.ghost = on;
    // The new way's two shapes are written by what the hull is doing now: it may have come into a room, or stopped, meanwhile.
    this.putGroups();
  }

  /** Whether any part of the outline is in something it would meet, where the hull is now, or may be: a thing by it is still to be made solid. */
  private standsIn(): boolean {
    const world = this.stepPhysics?.world;
    if (!world) return false;
    if (this.stepPhysics!.solidsWait?.(this.pos.x, this.pos.z, this.radius)) return true;
    // The engine moves a body's shapes after it at the next step: one put somewhere else since the last would ask from its old place.
    world.propagateModifiedBodyPositionsToColliders();
    return this.outlineIn(world, 0, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.inRoom ? SOLID_INSIDE : SOLID_OUTSIDE);
  }

  /** Put the hull somewhere else at once, facing `quaternion`, flying at `speed` along its nose; hit memory cleared. Nothing allocated. */
  teleport(pos: THREE.Vector3, quaternion: THREE.Quaternion, speed: number): void {
    // Moved somewhere else: whatever held it on the ground lets go, or the hold would put it back.
    if (this.landed || this.settleLeft > 0) this.liftOff();
    else if (this.holdOn) this.release(null);
    this.wallsBack();
    this.loose = false;
    const body = this.body;
    body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    body.setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.attitude.copy(quaternion);
    this.pos.copy(pos);
    this.between = false;
    // The drawn hull, its rooms and anything framed on it follow at once, not on the next update.
    this.group.position.copy(pos);
    this.group.quaternion.copy(quaternion);
    this.group.updateMatrixWorld(true);
    this.stick.set(0, 0);
    this.spin.set(0, 0, 0);
    this.forgetFlight();
    this.skipHitCheck = true;
    this.hitCooldown = 0;
    this.endScrape();
    this.insideAsk = 0;
    if (this.insideOf) {
      this.insideOf = null;
      this.putOutline();
    }
    this.prevVelValid = false;
    fwd.set(0, 0, 1).applyQuaternion(quaternion).multiplyScalar(speed);
    body.setLinvel({ x: fwd.x, y: fwd.y, z: fwd.z }, true);
    this.cruise = speed;
    this.speed = speed;
  }

  /** Back from a pause (`held`): flight goes on at the cruise it had, and the first step is not taken for a collision. */
  resumeFlight(): void {
    this.held = false;
    this.forgetFlight();
  }

  /**
   * Where the first-person view sits, in the model's frame: the cockpit point with the cockpit file's offset. For a ship
   * from the ships pack with a cockpit frame this is the frame's own camera point plus 1OFF (the hull's share of it,
   * `cockpitShare`), the one eye used hovering and flying alike (the seated pilot's eyes are placed on it, and the body under them).
   */
  cockpitEye(out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.cockpit) return null;
    const k = this.cockpitShare;
    return out.set(this.cockpit[0] + this.cockpitOffset[0] * k, this.cockpit[1] + this.cockpitOffset[1] * k, this.cockpit[2] + this.cockpitOffset[2] * k);
  }

  /**
   * Swap the hull's glass between the game's solid pane and the clear copy (a material swap, nothing to compile), a window painted on
   * the skin between that skin and its pane, and what of the hull stands in the cockpit between there and gone (its own points under
   * another index, nothing to compile either).
   */
  setGlassClear(on: boolean): void {
    if (on === this.glassClear) return;
    this.glassClear = on;
    for (const p of this.panes) {
      const want = on ? p.clear : p.solid;
      if (Array.isArray(p.mesh.material)) p.mesh.material[p.index] = want;
      else p.mesh.material = want;
    }
    for (const w of this.paintedWindows) {
      w.skin.visible = !on;
      w.pane.visible = on;
    }
    for (const c of this.cockpitCuts) c.mesh.geometry = on ? c.cut : c.whole;
    this.showInside();
  }

  /** Told every frame by the view, for the vehicle ridden: whether it is seen from its own pilot's eye. */
  setFromSeat(on: boolean): void {
    if (on === this.fromSeat) return;
    this.fromSeat = on;
    this.showInside();
  }

  /** What is for whoever looks in, and what for the pilot looking out; nobody in it, it is seen from outside whatever the view was last told. */
  private showInside(): void {
    const seat = this.glassClear && this.fromSeat;
    for (const m of this.linings) m.visible = this.glassClear && !seat;
    for (const o of this.seatAlone) o.visible = seat;
    for (const o of this.outsideAlone) o.visible = !seat;
  }

  quaternion(out: THREE.Quaternion): THREE.Quaternion {
    const r = this.body.rotation();
    return out.set(r.x, r.y, r.z, r.w);
  }

  /** The turn it is drawn at: its body's, but where it is drawn between the physics' steps (`between`). For whoever is seated in the picture of it. */
  drawnTurn(out: THREE.Quaternion): THREE.Quaternion {
    return this.between ? out.copy(this.group.quaternion) : this.quaternion(out);
  }

  /**
   * Turn a standing hull to face a heading, upright: the body, the flight attitude and the drawn group
   * together. For the moment a vehicle is stood (a ship turned along the room it was spawned in); it is
   * not for a hull in flight, which turns through its own controls.
   */
  faceHeading(heading: number): void {
    this.takeHold();
    e.set(0, heading, 0, 'YXZ');
    q.setFromEuler(e);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setAngvel(STILL, true);
    this.attitude.copy(q);
    this.between = false;
    this.group.quaternion.copy(q);
    this.group.updateMatrixWorld(true);
  }

  /** The way the vehicle faces (rad): 0 along +z, growing toward +x, as the player's heading; a ship's is its nose's bearing whatever its bank. */
  get heading(): number {
    // A race-driven hull keeps its own heading: its body leans and pitches, which the plain reading below takes for a turn.
    if (this.race?.active) return this.race.heading;
    const r = this.body.rotation();
    if (this.spec.ship) {
      qTmp.set(r.x, r.y, r.z, r.w);
      const f = tmp2.set(0, 0, 1).applyQuaternion(qTmp);
      if (Math.hypot(f.x, f.z) > 1e-3) return Math.atan2(f.x, f.z);
    }
    return 2 * Math.atan2(r.y, r.w);
  }

  /** The speed as a share of the boosted top speed, for the HUD and the camera. */
  get speedShare(): number {
    return Math.min(1, Math.abs(this.speed) / this.spec.boostSpeed);
  }

  /**
   * One step. `groundAt` is the terrain's height and `waterAt` the water surface's (or -Infinity):
   * a machine floats on water at its ride height, an animal swims with its body chest-deep. `lavaAt`
   * says whether the liquid over a column is a flow rather than water; it changes nothing a hull does
   * and only chooses the words a refused landing says, so a caller that has no answer may leave it out.
   *
   * `seaAt` is the **second** water reader (`World.seaAt`): the same surface with the swell in it, so
   * a hull riding the open sea bobs, pitches and rolls with the waves instead of sitting on a plane
   * through the middle of them. The hover springs read it, and so does `onWater` -- not because
   * `onWater` is about floating but because it measures **the hull's own height** against a surface,
   * and the hull's height now breathes. The two must be read against the same water or the margin
   * between them is eaten by the wave (see the rule itself, below). `flyShip`'s floor keeps the flat
   * reader, since `h < 0` there is a crash and a ship skimming the sea must not crash on a crest
   * standing a metre over the table. Left out (an older caller, a test) the springs read `waterAt` as
   * they always did, and so they do wherever the swell does not reach: a lake, a pool, the shallows,
   * a flow, or the switch turned off.
   */
  update(dt: number, physics: Physics, drive: DriveInput | null, groundAt?: (x: number, z: number) => number, waterAt?: (x: number, z: number) => number, lavaAt?: (x: number, z: number) => boolean, seaAt?: (x: number, z: number, groundY?: number) => number): void {
    const s = this.spec;
    const body = this.body;
    body.resetForces(true);
    body.resetTorques(true);
    // A collision another ship found before this one stepped is shown as this step's hit.
    const kept = this.keptHit;
    const keptScrape = this.keptScrape;
    this.scraped = keptScrape;
    this.keptHit = 0;
    this.keptScrape = false;
    this.wasBetween = this.between;
    this.between = false;
    this.idle = physics.steps === this.steppedAt;
    this.ran = Math.max(1, physics.steps - this.steppedAt);
    const now = body.translation(bodyAt);
    this.went.copy(now as THREE.Vector3).sub(this.pos).divideScalar(this.ran);
    this.steppedAt = physics.steps;
    if (this.scrapeTaken > 0 || this.scrapeFor > 0) this.stepScrape(dt);
    // The owner's slider reaches a hull that stands already; and one with its engines cut lies on its gear, as one that nobody
    // flies stands where it was left.
    const lies = (!!s.ship && !this.powered && SHIP_GROUND.rule === 'landing') || (!drive && !this.airborne);
    if (lies !== this.lies || this.rubNow !== HULL_RULE.wallHold) {
      this.lies = lies;
      this.putRub();
    }
    // The floor this step: the terrain outside, the room's own surfaces while the vehicle stands in a
    // building (a room overhangs its shell, so the terrain under it is not its floor, and the terrain's
    // own reset must not fire there). The room's is a bound field, so no closure is made per step.
    this.stepPhysics = physics;
    this.stepGround = groundAt ?? null;
    this.stepLiquid = waterAt ?? null;
    this.stepLava = lavaAt ?? null;
    const ground = this.inRoom ? this.roomFloorAt : groundAt;
    const water = this.inRoom ? undefined : waterAt;
    // What the springs float on: the swell-aware reader where the caller has one, the flat table
    // otherwise. A room has no water at all, so a hull standing in one floats on neither. Typed
    // outright, since a reader that takes only x and z is assignable to one that also takes a ground.
    const sea: ((x: number, z: number, groundY?: number) => number) | undefined = this.inRoom ? undefined : (seaAt ?? waterAt);
    // Whether it may stand without walls round it, before anything below moves it; and the still hulls on its own way.
    if (this.outFirst && (this.outFirstAsk -= dt) <= 0) this.setGhost(false);
    if ((SHELLED.length || this.insideOf) && (this.insideAsk -= dt) <= 0) this.stepInside(physics.world);
    this.stepStill(dt, drive);
    this.wakeNear();
    // A ship that is down, or coming down, is the landing rule's before anything else reads the hull;
    // it gives the hull back (false) when the pilot opens up again.
    if (s.ship && (this.landed || this.settleLeft > 0) && this.groundShip(dt, drive)) {
      this.justHit = kept;
      this.onUpdate?.(dt, this, drive);
      return;
    }
    if (this.holdOn) {
      // Something else holds the hull at a pose of its own: written before the step, so nothing lags a frame.
      this.writeHold();
      // A dock that holds the hull (at a station, or clamped onto another's back) holds its wings shut, and they fold
      // while it holds it: a hull parked straight at a dock, or brought alongside a carrier with them open, would
      // otherwise keep them as they stood. Any other hold leaves the wings where they are, as it always has.
      if (this.wings.dockHold) this.updateWings(dt);
      this.justHit = kept;
      this.onUpdate?.(dt, this, drive);
      return;
    }
    if (this.held || this.wedged) {
      // A jump holds the hull still where it is (in the tunnel, or waiting for the world ahead): no flight, no wings. So does
      // having stood it still among walls that would not let it settle (`stepWedged`).
      body.setLinvel(STILL, true);
      body.setAngvel(STILL, true);
      const t = body.translation();
      this.pos.set(t.x, t.y, t.z);
      this.quaternion(q);
      this.justHit = kept;
      this.forgetFlight();
      this.group.position.copy(this.pos);
      this.group.quaternion.copy(q);
      this.onUpdate?.(dt, this, null);
      return;
    }
    // A pod, or a bike in racing mode, is driven by its race drive, which the garage attaches: nothing of the springs
    // runs while it holds the hull, and it hands the hull back to them (`handBack`) when it lets go.
    const race = this.race;
    if (race && !s.ship) {
      if (race.wants(this)) {
        this.justHit = kept;
        race.step(this, dt, drive, ground ?? null, water ?? null, lavaAt ?? null, physics);
        this.onUpdate?.(dt, this, drive);
        return;
      }
      if (race.active) {
        // Destroyed while the drive held it, by something other than its own crash (a flow's tick, a bolt, a blast
        // between its steps): it stays the drive's until the game takes it away later in this very step, so the rider
        // is still thrown no harder than `flingMost` (`raceFling`). Handed back here, it threw them at its racing speed.
        if (this.destroyed) {
          this.justHit = kept;
          this.onUpdate?.(dt, this, drive);
          return;
        }
        race.release(this);
      }
    }
    this.hopCd = Math.max(0, this.hopCd - dt);
    this.updateWings(dt);
    // With its engines cut there is nothing to fly it with: gravity and the contacts have the hull.
    const cutOut = !!s.ship && !this.powered && !this.space && SHIP_GROUND.rule === 'landing';
    // Out in space a ship once flying stays flying however slow, so the set-down is asked before the flight
    // model runs; it says no to everything except a hull that has nearly stopped over something within reach.
    if (s.ship && this.space && SHIP_GROUND.rule === 'landing' && this.groundShip(dt, drive)) {
      this.justHit = kept;
      this.onUpdate?.(dt, this, drive);
      return;
    }
    if (this.leftWith < Infinity && this.solids.length && !this.ghost) this.notThrown(physics.world);
    if (!cutOut && this.stepOut(dt, drive, physics)) {
      this.justHit = kept;
      this.onUpdate?.(dt, this, drive);
      return;
    }
    if (s.ship && !cutOut && this.flyShip(dt, drive, physics, ground, water)) {
      if (kept > 0) this.shown(kept, this.steppedAt, keptScrape);
      this.group.position.copy(this.pos);
      this.group.quaternion.copy(q);
      this.onUpdate?.(dt, this, drive);
      return;
    }
    // Not flying: the landing rule puts it down when the pilot asks, and catches a hull coming down
    // with its engines cut. It gives the hull back (false) to hover on its springs as it always did.
    if (s.ship && this.groundShip(dt, drive)) {
      this.justHit = kept;
      this.onUpdate?.(dt, this, drive);
      return;
    }

    const t = body.translation();
    this.pos.set(t.x, t.y, t.z);
    this.quaternion(q);
    const l = body.linvel();
    const a = body.angvel();
    lv.set(l.x, l.y, l.z);
    // What a grappling rope's pull put downward on the hull and the hull still falls with, for the hard floor below:
    // never more than its downward speed now, and let go of once it falls no more. Read only while there is any.
    let told = 0;
    if (this.toldDown !== 0) {
      if (lv.y < 0) {
        if (this.toldDown > -lv.y) this.toldDown = -lv.y;
        told = this.toldDown;
      } else this.toldDown = 0;
    }
    av.set(a.x, a.y, a.z);
    up.copy(WORLD_UP).applyQuaternion(q);
    fwd.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    const m = body.mass();
    const g = -physics.world.gravity.y;
    // A hard hit: the velocity lost since the last step beyond what braking or a slope can take
    // off in one, read as damage by the speed lost: a crash, or a scrape at a slant, by the rule a ship in
    // flight goes by (`strike`). Nothing holds this one to a course, so its walls turn it along them by
    // themselves. A step that started an impulse of its own (a hop, the first after a spawn) is let by.
    this.justHit = kept;
    if (this.prevVelValid && !this.skipHitCheck && !s.ship) {
      const lost = hitLost.copy(this.prevVel).sub(lv).length();
      const came = this.prevVel.length();
      // (Going slower than the threshold, it may be stopped dead and lose no more.)
      if (lost > Math.min(HIT_THRESHOLD, Math.max(1, came / 2))) {
        const crash = this.strike(this.prevVel, lost, physics.world) === HIT_CRASH;
        if (met.seam) {
          // Nothing was there: what it lost is given back, but for what went into the wall.
          lv.copy(this.prevVel).addScaledVector(met.way, -met.into);
          av.set(0, 0, 0);
          body.setLinvel(lv, true);
          body.setAngvel(av, true);
        }
        if (lost <= HIT_THRESHOLD) {
          // No faster than a wall may stop it unhurt.
        } else if (crash) {
          this.justHit = lost;
          this.scraped = false;
          this.hurtHull((lost - HIT_THRESHOLD) * HULL_RULE.crashHull);
        } else this.scrape(met.into, HIT_THRESHOLD, 1, null, this.steppedAt);
      }
    }
    this.skipHitCheck = false;
    const ride = s.hover + (s.fly ? this.altitude - s.fly.floor : 0);
    // Stiff springs, well damped: a corner pressed to the ground pushes back with the whole
    // weight, so the hull is held off the ground rather than wallowing in it.
    const k = (m * g) / (4 * Math.max(SETTLE_LEAST, ride * SETTLE_SHARE));
    const c = 2 * Math.sqrt(k * (m / 4)) * 0.75;

    // Height: springs off the ground at the corners (hover kinds and feet alike), or, for a flyer
    // above its floor, a hold on the height over the terrain.
    this.groundedPoints = 0;
    const flying = !!s.fly && this.altitude > s.fly.floor + 0.05;
    const drop = this.centre.y - s.bounds.min[1];
    // The water is a floor too: a machine rides on it, an animal sinks in to its chest.
    //
    // `waterAt` here is the terrain's own height, lava tables and all, and that is **deliberate**:
    // a flow holds a speeder up exactly as a lake does, and what a flow costs is taken off the hull
    // instead (the world's hazard tick, which the client's own immunity list can excuse -- see
    // `lavaImmune` above). Filtering lava out here -- as the feet, the ripples and the swim line all
    // do -- would drop the hull through the flow onto the bed, which is not what riding over one
    // looks like.
    //
    // The surface the springs float on is `sea`, which is the swell-aware reader where the caller
    // gave one and the flat table everywhere else, so a hull on the open water rides the waves it can
    // see. The ground under each corner is worked out here in any case, so it is handed over rather
    // than asked for again: the swell dies in the shallows and the depth is what says where.
    const height = s.bounds.max[1] - s.bounds.min[1];
    const floorAt = (x: number, z: number) => {
      const solid = ground ? ground(x, z) : -Infinity;
      const wet = sea ? sea(x, z, solid) : -Infinity;
      return Math.max(solid, s.animal ? wet - height * 0.55 : wet);
    };
    // Over water, and low enough over it to be riding it rather than flying over it.
    //
    // Whether the column is wet at all stays the **flat** table's answer against the ground: that is
    // a verdict, and a verdict wants the steady reader. The height test is against the **sea**, the
    // very surface the springs below float the hull on, because the hull's own height now breathes
    // with the swell and a test that compares a breathing height against a plane breathes with it.
    // The arithmetic: the springs settle a corner 0.75 * ride over the floor, so on flat water the
    // margin left here is 0.85 * ride + 0.3 -- 0.85 m at hover 0.65, 0.72 m at 0.5, 0.43 m at 0.15 --
    // while the sea's own r.m.s. is 0.35 m and its crests reach about 1.07 m. Measured against the
    // flat table a hull would therefore stop being "on water" exactly while it rode a crest, which
    // drops it out of the wake field, silences its water engine loop and lets it raise dust over the
    // open sea. Measured against the sea the difference is bit for bit what it was on a flat plane,
    // whatever the wave is doing under it.
    this.onWater = false;
    if (water && ground) {
      const bedY = ground(this.pos.x, this.pos.z);
      const flatTop = water(this.pos.x, this.pos.z);
      if (flatTop > bedY + 0.05) {
        // The ground is already in hand, so the sea reader does not walk the terrain for a depth.
        const top = sea ? sea(this.pos.x, this.pos.z, bedY) : flatTop;
        this.onWater = this.pos.y - s.bounds.min[1] < top + ride * 1.6 + 0.3;
      }
    }
    if (!flying) {
      for (const hp of this.hoverPoints) {
        p.copy(hp).applyQuaternion(q).add(this.pos);
        // The ray starts at the collider's centre height over the corner, so a corner pushed
        // into the ground still reads a (negative) distance and is lifted out.
        // Inside a building the shells and the terrain are not its floor, as they are not the mobiles'.
        const hit = physics.groundDistance(p.x, p.y + drop, p.z, drop + ride * 2.2 + 0.5, body, this.inRoom ? FLOOR_INSIDE : undefined);
        let dist = hit === null ? null : hit - drop;
        if (sea) {
          const toWater = p.y - floorAt(p.x, p.z);
          if (dist === null || toWater < dist) dist = toWater;
        }
        if (dist === null || dist > ride * 1.6 + 0.3) continue;
        this.groundedPoints++;
        rel.copy(p).sub(this.pos);
        const vPointY = lv.y + tmp.crossVectors(av, rel).y;
        // No more than a few g per corner: a corner well under the floor (a spawn under the
        // water, a slope streamed in late) rises out rather than being launched skyward.
        const f = THREE.MathUtils.clamp(k * (ride - dist) - c * vPointY, 0, m * g * 1.5);
        // Pushed at the corner raised along the hull's up to the height of its mass (HOVER_TUNE): a
        // spring there only ever levels the hull against the ground, where one on the underside rolls
        // a hull leaning past its tipping angle further over. The corner itself still measures.
        springAt.copy(p);
        if (HOVER_TUNE.springsAt === 'mass') springAt.addScaledVector(up, drop);
        body.addForceAtPoint({ x: 0, y: f, z: 0 }, { x: springAt.x, y: springAt.y, z: springAt.z }, true);
      }
      // The ground is a hard floor: a corner that has got under it is lifted out at once, and
      // the speed it went in at is a hit, so a hull cannot sink into a slope as into water.
      if (ground && !s.animal) {
        let under = 0;
        for (const hp of this.hoverPoints) {
          p.copy(hp).applyQuaternion(q).add(this.pos);
          const floor = ground(p.x, p.z);
          if (Number.isFinite(floor)) under = Math.max(under, floor - p.y);
        }
        if (under > 0.08) {
          this.pos.y += under + 0.02;
          body.setTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, true);
          // A fall onto the ground, less what a grappling rope pulled it down by (read only while there is any).
          const fall = told !== 0 ? lv.y + told : lv.y;
          if (fall < -HIT_THRESHOLD) {
            this.justHit = Math.max(this.justHit, -fall);
            this.scraped = false;
            this.hurtHull((-fall - HIT_THRESHOLD) * HULL_RULE.crashHull);
          }
          if (lv.y < 0) {
            lv.y = 0;
            body.setLinvel({ x: lv.x, y: 0, z: lv.z }, true);
            this.skipHitCheck = true;
          }
        }
      }
    } else if (ground) {
      const floor = floorAt(this.pos.x, this.pos.z);
      const h = this.pos.y - s.bounds.min[1] - floor;
      const f = m * (g + 6 * (this.altitude - h) - 3.5 * lv.y);
      if (Number.isFinite(f)) body.addForce({ x: 0, y: f, z: 0 }, true);
      this.groundedPoints = 4;
    }
    // The terrain's own height is a floor under everything: a fast vehicle can outrun the physics
    // ground being streamed in, and a spawn can land a hair inside a slope. Near or below that
    // height with nothing under the corners, hold the ride height off the terrain instead of falling.
    if (ground && this.groundedPoints < 2) {
      const floor = floorAt(this.pos.x, this.pos.z);
      const h = this.pos.y - s.bounds.min[1] - floor;
      if (h < ride * 1.6 + 0.3) {
        const f = m * THREE.MathUtils.clamp(g + 6 * (ride - h) - 3.5 * lv.y, 0, g * 3.5);
        body.addForce({ x: 0, y: f, z: 0 }, true);
        this.groundedPoints = 4;
      }
    }
    // Off the ground, a repulsor still fights gravity: past its cushion the machine sinks at a
    // walking pace rather than dropping, so a ramp gives a glide. Never more than its weight,
    // and only near the ground, so it is not a flyer.
    if (ground && !flying && !s.animal && s.hover >= 0.3 && this.groundedPoints < 2) {
      const h = this.pos.y - s.bounds.min[1] - floorAt(this.pos.x, this.pos.z);
      if (h < GLIDE_CEILING) {
        let f = m * g * GLIDE_LIFT;
        if (lv.y < -GLIDE_FALL) f += m * (-GLIDE_FALL - lv.y) * 2.5;
        body.addForce({ x: 0, y: Math.min(f, m * g * 0.95), z: 0 }, true);
      }
    }
    const grounded = this.groundedPoints >= 2;
    this.prevVel.copy(lv);
    this.prevVelValid = true;
    if (s.ship) this.leftWith = Math.sqrt(lv.x * lv.x + lv.y * lv.y + lv.z * lv.z);
    // On its back (a machine, not a mount) for more than a moment: the rider comes off, and E
    // on it turns it back over rather than climbing on.
    this.overFor = up.y < -0.2 && !s.animal ? this.overFor + dt : 0;
    this.upsideDown = up.y < -0.2 && !s.animal;
    this.flipped = this.overFor > 0.6;

    // Attitude: upright, banked into the turn for the kinds that lean; damp the rest.
    const speedFwd = lv.dot(fwd);
    this.speed = speedFwd;
    const share = Math.min(1, Math.abs(speedFwd) / Math.max(1, s.maxSpeed));
    // Steering: the keys when held, else a turn toward the heading asked for (the camera's, so
    // the mouse steers): full lock beyond 20 degrees off, easing in under it.
    let steer = drive?.steer ?? 0;
    if (steer === 0 && drive?.heading !== undefined && drive.heading !== null) {
      let diff = drive.heading - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      steer = THREE.MathUtils.clamp(steer - diff / 0.35, -1, 1);
    }
    this.steer = steer;
    wantUp.copy(WORLD_UP);
    // A hover kind pitches and rolls to the ground under it, as its cushion does: the ground a
    // length ahead and behind, and a width either side, give the slope, so a rise ahead lifts the
    // nose before the hull meets it rather than the nose ploughing in.
    if (ground && grounded && !flying && !s.animal && s.kind !== 'ground') {
      const L = Math.max(1.2, (s.bounds.max[2] - s.bounds.min[2]) * 0.6);
      const W = Math.max(0.8, (s.bounds.max[0] - s.bounds.min[0]) * 0.6);
      right.crossVectors(fwd, WORLD_UP).normalize();
      const ahead = ground(this.pos.x + fwd.x * L, this.pos.z + fwd.z * L);
      const behind = ground(this.pos.x - fwd.x * L, this.pos.z - fwd.z * L);
      const toRight = ground(this.pos.x + right.x * W, this.pos.z + right.z * W);
      const toLeft = ground(this.pos.x - right.x * W, this.pos.z - right.z * W);
      const pitch = THREE.MathUtils.clamp((ahead - behind) / (2 * L), -0.7, 0.7);
      const roll = THREE.MathUtils.clamp((toRight - toLeft) / (2 * W), -0.7, 0.7);
      // The surface normal, tilted back from level by the slopes (a room's floor may answer with nothing).
      if (Number.isFinite(pitch) && Number.isFinite(roll)) wantUp.addScaledVector(fwd, -pitch * SLOPE_FOLLOW).addScaledVector(right, -roll * SLOPE_FOLLOW).normalize();
    }
    // A pod racer on the keys yaws hard, its nose swinging round the way a Racer pod's does
    // under the air brakes, banking further and sliding wide while it does; the mouse steers it
    // as it steers everything else.
    const podYaw = s.kind === 'podracer' && (drive?.steer ?? 0) !== 0;
    // Lean into the turn, as a rider does.
    if (s.bank > 0 && steer !== 0) wantUp.applyAxisAngle(fwd, steer * s.bank * share * (podYaw ? 1.6 : 1));
    // Torques are asked for as turning accelerations (rad/s²) and scaled by the inertia below, so
    // a barge and a bike right themselves alike; the rates stay well under the step's stability limit.
    alpha.crossVectors(up, wantUp);
    const lean = up.angleTo(wantUp);
    this.lean = lean;
    // On the ground and still the right way up, the owner's rule holds: no tipping over (HOVER_TUNE).
    // A hull on its back came down that way from the air, and is left to the old rule and its rider thrown.
    if (grounded && !this.upsideDown && HOVER_TUNE.tipLimit > 0) {
      const sin = alpha.length();
      if (sin > 1e-6) {
        // `axis` turns the hull's up toward the way it wants to stand; along it, a negative rate turns it away.
        axis.copy(alpha).divideScalar(sin);
        // The righting by the angle itself, so it never fades as the lean grows past a right angle.
        if (HOVER_TUNE.rightByAngle) alpha.copy(axis).multiplyScalar(lean);
        // Turning that would carry it past the limit within this step is taken away, and only that.
        const toward = av.dot(axis);
        const away = Math.max(0, THREE.MathUtils.degToRad(HOVER_TUNE.tipLimit) - lean) / Math.max(dt, 1e-3);
        if (-toward > away) {
          av.addScaledVector(axis, -toward - away);
          body.setAngvel({ x: av.x, y: av.y, z: av.z }, true);
        }
      }
    }
    alpha.multiplyScalar(RIGHTING);
    alpha.x -= av.x * 8;
    alpha.z -= av.z * 8;
    alpha.y = -av.y * 3;

    // The boost: a burst that recharges, or heat that builds while boosting (about four seconds'
    // worth) and, at the top, burns the engine out: a few seconds limping at a third of the power
    // with no boost, as a Racer pod does, and the heat has to fall before it can boost again.
    this.boosting = false;
    if (this.overheated > 0) this.overheated = Math.max(0, this.overheated - dt);
    const wantsBoost = !!drive && drive.boost && drive.throttle > 0 && this.overheated <= 0;
    if (s.boost === 'burst') {
      if (wantsBoost && this.meter > 0.02) {
        this.boosting = true;
        this.meter = Math.max(0, this.meter - dt * 0.45);
      } else this.meter = Math.min(1, this.meter + dt * 0.22);
    } else if (s.boost === 'heat') {
      if (wantsBoost && this.meter < 1) {
        this.boosting = true;
        this.meter = Math.min(1, this.meter + dt * 0.25);
        if (this.meter >= 1) {
          this.overheated = 3;
          this.boosting = false;
        }
      } else this.meter = Math.max(0, this.meter - dt * (this.overheated > 0 ? 0.2 : 0.35));
    }
    // A battered hull drives worse: sluggish at two thirds, limping at a third.
    const condition = this.hp / this.maxHp;
    const power = (this.overheated > 0 ? 0.35 : 1) * (condition < 0.34 ? 0.55 : condition < 0.67 ? 0.8 : 1);

    if (drive) {
      if (this.outTurn) this.outTurn = drive.throttle > 0 && drive.heading !== undefined && drive.heading !== null && Math.cos(drive.heading - this.heading) < 0;
      if (this.outTurn) {
        // Let out of a tight place and looking away from it: it comes round first, or it would drive straight in again.
      } else if (drive.throttle > 0) {
        tmp.copy(fwd).multiplyScalar(m * s.accel * power * drive.throttle * (this.boosting ? 1.7 : 1) * (grounded ? 1 : 0.5));
        this.offWall(tmp, lv, dt, physics.world);
        body.addForce({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
      } else if (drive.throttle < 0) {
        // Brake while rolling forward; reverse, slowly, once stopped.
        const wantsReverse = speedFwd < 1;
        const push = wantsReverse ? -s.accel * 0.4 * (Math.abs(speedFwd) < s.reverseSpeed ? 1 : 0) : -s.brake;
        tmp.copy(fwd).multiplyScalar(m * push);
        this.offWall(tmp, lv, dt, physics.world);
        body.addForce({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
      } else {
        this.pressFor = 0;
        this.pressOn = false;
      }
      this.turnHeld = false;
      if (steer !== 0) {
        // Steer toward a yaw rate: the spec's turn rate, with less authority below the speed the
        // control surfaces bite at, and a wider turn again once boosting past the top speed.
        const authority = s.turnAuthorityAt <= 0 ? 1 : THREE.MathUtils.clamp(Math.abs(speedFwd) / s.turnAuthorityAt, 0.3, 1);
        const wide = 1 - 0.3 * THREE.MathUtils.clamp((Math.abs(speedFwd) - s.maxSpeed) / Math.max(1, s.boostSpeed - s.maxSpeed), 0, 1);
        const sign = speedFwd < -0.5 ? -1 : 1;
        const want = -steer * s.turnRate * (podYaw ? 1.9 : authority) * wide * sign;
        this.turnHeld = Math.abs(want) > PRESS_TURN && av.y / want < 0.3;
        alpha.y = (want - av.y) * (podYaw ? 12 : 8);
      }
      // A hovering ship slides sideways on its keys, as a VTOL does, at a share of its thrust.
      if (drive.strafe && s.ship) {
        right.crossVectors(fwd, WORLD_UP).normalize();
        tmp.copy(right).multiplyScalar(m * s.accel * 0.6 * power * drive.strafe);
        body.addForce({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
      }
      if (drive.hop && s.hop && grounded && this.hopCd <= 0) {
        body.applyImpulse({ x: 0, y: m * 7.5, z: 0 }, true);
        this.hopCd = 0.9;
        this.skipHitCheck = true;
      }
      if (s.fly) {
        const rate = (drive.up ? 1 : 0) - (drive.down ? 1 : 0) + (drive.vertical ?? 0);
        this.altitude = THREE.MathUtils.clamp(this.altitude + s.fly.climb * THREE.MathUtils.clamp(rate, -1, 1) * dt, s.fly.floor, s.fly.deck === true ? SHIP_CEILING.now : s.fly.ceiling);
      }
    } else if (s.fly && !drive) {
      // A pack has no cushion to come down onto, so it slows as the ground comes near; anything else sinks as fast to the last.
      const sink = s.worn ? Math.min(s.fly.climb * 0.5, 1 + this.altitude) : s.fly.climb * 0.5;
      this.altitude = Math.max(s.fly.floor, this.altitude - sink * dt);
    }
    // Torque = inertia × acceleration, about the body's own axes.
    torque.copy(alpha).applyQuaternion(qInv.copy(q).invert()).multiply(this.inertia).applyQuaternion(q);
    body.addTorque({ x: torque.x, y: torque.y, z: torque.z }, true);

    // Grip: sideways speed is turned back into forward speed at the spec's rate (a turn redirects
    // the vehicle rather than scrubbing its speed off), with a little of it lost to the slide. A pod
    // drifts wide, a bike bites, a walker does not slide at all; in the air there is little to grip.
    lat.copy(lv).addScaledVector(fwd, -speedFwd).setY(0);
    const gripRate = Math.min(1 / dt, grounded ? s.grip * (podYaw ? 0.3 : 1) : s.grip * 0.15);
    tmp.copy(lat).multiplyScalar(-m * gripRate);
    // Along a wall the slide never ends, and what it gave back would drive the hull on by itself: none is given at a wall it is
    // held at, nor past the speed it reverses at.
    const driven = HULL_RULE.parts && (this.pressOn || ((drive?.throttle ?? 0) < 0 && -speedFwd >= s.reverseSpeed));
    if (!driven) tmp.addScaledVector(fwd, lat.length() * m * gripRate * 0.85 * Math.sign(speedFwd || 1));
    // (And what turns its speed toward its nose turns it into that wall.)
    if (this.pressOn) this.easeOff(tmp);
    body.addForce({ x: tmp.x, y: tmp.y, z: tmp.z }, true);

    const hSpeed = Math.hypot(lv.x, lv.z);
    const maxSpeed = (this.boosting ? s.boostSpeed : s.maxSpeed) * (this.overheated > 0 ? 0.6 : 1) * this.limp;
    // Drag when coasting. Over the top speed it is the cap's to bring the hull down, and the two are
    // not added: at a pod's boosted speed the coast's drag alone takes about 6 m/s off in a twentieth
    // of a second, which is the hit test's whole allowance.
    if ((!drive || drive.throttle === 0 || this.outTurn) && !(HOVER_TUNE.easeCap && hSpeed > maxSpeed)) {
      tmp.copy(fwd).multiplyScalar(-speedFwd * m * (grounded ? 0.9 : 0.15));
      body.addForce({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
    }

    // A top speed that fell under the hull (a boost let go, the engine burnt out) comes down at the
    // brake from the speed the hull has, never above it, so anything that slows it faster is not added
    // to; snapped in one step, the hit test read it as a crash (HOVER_TUNE).
    const cap = HOVER_TUNE.easeCap ? Math.max(maxSpeed, Math.min(this.speedCap - s.brake * dt, hSpeed)) : maxSpeed;
    this.speedCap = cap;
    if (hSpeed > cap) {
      const sc = cap / hSpeed;
      body.setLinvel({ x: lv.x * sc, y: lv.y, z: lv.z * sc }, true);
      // The speed the cap takes off is the update's own doing, not something the hull ran into, so the
      // next step's hit test measures from what is left. With easeCap off this is the old snap, crash and all.
      if (HOVER_TUNE.easeCap) this.prevVel.set(lv.x * sc, lv.y, lv.z * sc);
    }

    if (s.ship) this.drawBetween(physics);
    else {
      this.group.position.copy(this.pos);
      this.group.quaternion.copy(q);
    }
    this.onUpdate?.(dt, this, drive);
  }

  /**
   * A hovering ship drawn between the last two places the physics' steps put its body at. Hovering, lifting off and coming down
   * its springs and its turn are the engine's, which moves it on whole sixtieths of a second, while in flight it is turned on
   * every frame; and its pilot's eye is fixed in it. So on a screen faster than sixty the whole world outside the glass stood
   * still on every other frame and jumped by two frames' worth on the next (0.9 degrees in a turn), which an eye sees as
   * everything twice. Drawn one step behind, from place to place by the time the steps have left over, it goes evenly at any rate.
   * `pos` and the body stay the engine's. Not drawn so on the last frame, it begins where it stands.
   */
  private drawBetween(physics: Physics): void {
    const g = this.group;
    const at = physics.steps;
    const from = this.stepFrom;
    const to = this.stepTo;
    const apart = at - this.stepOf;
    const dx = this.pos.x - to.x;
    const dy = this.pos.y - to.y;
    const dz = this.pos.z - to.z;
    // Put somewhere else between two frames, or not stepped for longer than a slow frame takes: nothing to go on from.
    if (!this.wasBetween || apart < 0 || apart > 8 || dx * dx + dy * dy + dz * dz > DRAWN_ON * DRAWN_ON) {
      from.copy(this.pos);
      this.stepFromQ.copy(q);
      to.copy(this.pos);
      this.stepToQ.copy(q);
      this.stepsApart = 1;
    } else if (apart > 0) {
      from.copy(to);
      this.stepFromQ.copy(this.stepToQ);
      to.copy(this.pos);
      this.stepToQ.copy(q);
      this.stepsApart = apart;
    }
    this.stepOf = at;
    this.between = true;
    const k = (this.stepsApart - 1 + physics.behind / FIXED_DT) / this.stepsApart;
    // (At rest it is left at the very numbers of its body, so nothing of it is taken for moved.)
    if (k >= 1 || (from.equals(to) && this.stepFromQ.equals(this.stepToQ))) {
      g.position.copy(to);
      g.quaternion.copy(this.stepToQ);
      return;
    }
    g.position.x = from.x + (to.x - from.x) * k;
    g.position.y = from.y + (to.y - from.y) * k;
    g.position.z = from.z + (to.z - from.z) * k;
    g.quaternion.copy(this.stepFromQ).slerp(this.stepToQ, k);
  }

  /** Who flies this hull by pointing this step, and the last who did, let go of when nobody does. */
  private handOn: ShipHand | null = null;
  private handNow(drive: DriveInput | null): ShipHand | null {
    const hand = drive?.hand ?? null;
    if (this.handOn !== hand) {
      if (this.handOn) this.handOn.on = false;
      if (hand) hand.on = false;
      this.handOn = hand;
    }
    return hand;
  }

  /**
   * A step of the flight of src/space/shipFlight.ts under the pilot's hands, or of their hands alone over the flight below.
   * Slow, hovering, landing, in a jump, in a hit's moment or let out of a tight place, the flight below has the ship and the
   * hands only hold its stick; past `SHIP_FLIGHT.slow` the new one takes it up at the speed and the attitude it has. Whether
   * it flew: then `attitude`, `spin`, `cruise` and `speed` are its, and its velocity is the hands' `flight.vel`.
   */
  private flyByHand(hand: ShipHand, drive: DriveInput, dt: number): boolean {
    const s = this.spec;
    const a = this.attitude;
    const pull = drive.pull === undefined ? 0 : drive.pull;
    const inertia = s.inertia === undefined ? 0.5 : s.inertia;
    const numbers = this.handNumbers;
    const now = hand.now;
    const tune = drive.tune ?? SHIP_FLIGHT;
    const fast = this.cruise > tune.slow * (hand.on ? 0.7 : 1) && this.jumpCruise === null && this.hitCooldown <= 0 && !this.outTurn;
    if (!fast) {
      hand.on = false;
      // Space and X pitch it as they always have, and the mark goes with the nose.
      if (pull) markAtNose(hand, a);
      now.rate = s.turnRate * 1.5;
      now.inertia = inertia;
      now.dt = dt;
      stepHandSlowOf(hand, a, this.spin, tune);
      return false;
    }
    const wing = wingTopFactor(this.wingOpenFactor, this.wings.progress);
    numbers.maxSpeed = s.maxSpeed * wing;
    numbers.boostSpeed = s.boostSpeed * wing;
    numbers.accel = s.accel;
    numbers.brake = s.brake;
    numbers.turnRate = s.turnRate * (drive.share ?? 1);
    numbers.inertia = inertia;
    const frame = airframe(numbers, this.space, hand.frame);
    const f = hand.flight;
    const air = this.space ? 0 : 1;
    if (!hand.on) takeShip(hand, a, tmp2.set(0, 0, 1).applyQuaternion(a).multiplyScalar(this.cruise), this.spin, this.cruise / Math.max(1, frame.top), (drive.throttle ?? 0) > 0);
    // Whatever took speed off the hull since (a hit, a wall scraped) took it off the way it goes.
    else if (this.cruise < hand.told - 0.01) slowHand(hand, this.cruise / Math.max(0.01, hand.told));
    const i = hand.input;
    i.throttle = drive.throttle;
    i.boost = drive.boost;
    i.drift = drive.drift ?? false;
    now.air = air;
    now.grip = FLIGHT_TUNE.grip;
    i.pull = pull;
    i.roll = drive.steer;
    // (A long fighter leans as a fighter does.)
    const length = s.bounds.max[2] - s.bounds.min[2];
    now.lean = (tune.bankDeg * Math.PI / 180) * leanShare(s.big ? length : Math.min(length, BIG_SHIP), (s.maxSpeed < 120));
    // In small steps whatever the frame's length, so it flies the same at any frame rate.
    const n = Math.max(1, Math.ceil(dt * 120));
    now.dt = dt / n;
    for (let k = 0; k < n; k++) {
      stepHandOf(hand, tune);
      stepFlightOf(f, frame, i, now);
    }
    a.copy(f.q as unknown as THREE.Quaternion);
    this.spin.copy(f.spin as THREE.Vector3);
    this.cruise = f.speed;
    this.speed = f.speed;
    hand.on = true;
    return true;
  }
  private readonly handNumbers = { maxSpeed: 0.5, boostSpeed: 0.5, accel: 0.5, brake: 0.5, turnRate: 0.5, inertia: 0.5 };

  /**
   * A ship's flight, a first model: W builds speed and S bleeds it, the stick (the mouse's cursor)
   * turns and pitches the ship, A/D roll; the body is flown by hand (no gravity, its velocity
   * and attitude set each step) and stays above the ground. Below a few metres a second with the
   * gear near the ground it lands and is a flyer on its springs again. Returns whether it flew.
   */
  private flyShip(dt: number, drive: DriveInput | null, physics: Physics, groundAt?: (x: number, z: number) => number, waterAt?: (x: number, z: number) => number): boolean {
    const s = this.spec;
    const body = this.body;
    const t = body.translation();
    this.pos.set(t.x, t.y, t.z);
    this.quaternion(q);
    const floor = Math.max(groundAt ? groundAt(this.pos.x, this.pos.z) : -Infinity, waterAt ? waterAt(this.pos.x, this.pos.z) : -Infinity);
    const h = this.pos.y - s.bounds.min[1] - floor;
    // The wings' rule reads the closed belly's height; the ground easing and the slow hold read the
    // lowest point of the wings as they hang now (`hw`). The crash and the landing stay on the belly.
    this.aboveGround = h;
    const hw = h - this.wingBelow;
    const throttle = drive?.throttle ?? 0;
    // Something solid was hit: the step took speed off the hull that the last frame commanded (`hitInFlight`).
    this.justHit = 0;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    // A hull in a jump (ghosted) is not tested: at jump speed a slow frame's damping alone reads as a crash.
    if (this.airborne && this.commandedValid && this.hitCooldown <= 0 && !this.ghost) {
      const lost = hitLost.copy(this.commanded).sub(body.linvel(bodyGo) as THREE.Vector3).length();
      const told = this.commanded.length();
      this.heldShort(told);
      if (lost > SCRAPE_LEAST + AIR_TAKES * told * this.ran) this.hitInFlight(lost, physics);
      else if (this.scrapeFor > 0 && hitLost.dot(this.scrapeWay) > SCRAPE_FELT) {
        // It leaned on what it scraped, which is still there.
        met.way.copy(this.scrapeWay);
        met.deep = this.went.dot(this.scrapeWay);
        this.scrape(this.scrapeTaken, SHIP_HIT_LOSS, 1, null, physics.steps);
      }
    } else {
      this.short = 0;
      this.freeTurn.copy(this.attitude);
      if (this.blowWith) this.restOfBlow(physics);
    }
    this.commandedValid = false;
    // A ship flown by pointing (src/space/shipHand.ts): what it goes at is that flight's own, so the keys below do not write it.
    const hand = this.handNow(drive);
    const handCruise = this.cruise;
    this.leftFor = drive || this.justHit > 0 ? 0 : Math.max(0, this.leftFor - this.cruise * dt);
    const left = this.leftFor > 0;
    // Space has the room for twice the speed the ground shows.
    // With the wings open, a chassis with a wing_open_speed_factor pays it off the top (eased in as they open).
    const over = this.space ? 2 : 1;
    const top = (drive?.boost ? s.boostSpeed : s.maxSpeed) * over * wingTopFactor(this.wingOpenFactor, this.wings.progress);
    this.boosting = !!drive?.boost && throttle > 0;
    // The hull's own numbers lowering its top (a nebula's hold on the engines, a part knocked down: the
    // spec is written again in one step) leave a cruise between the new top and the old one to ease
    // down at the brake, with W held or not, rather than cut to the new top in one step with W held and
    // kept above it for good with W up. A boost's coast above the old top is left as it always was.
    const plainTop = s.maxSpeed * over;
    if (plainTop < this.lastPlainTop) this.easeFrom = Math.max(this.easeFrom, this.lastPlainTop);
    this.lastPlainTop = plainTop;
    const lowered = !drive?.boost && this.cruise > top && this.cruise <= this.easeFrom;
    if (drive?.cruise !== undefined) {
      // An autopilot asks for a speed: the cruise eases toward it at the engines' own rates, within the top speed.
      const want = Math.max(0, Math.min(top, drive.cruise));
      this.cruise = this.cruise < want ? Math.min(want, this.cruise + s.accel * dt) : Math.max(want, this.cruise - s.brake * dt);
    } else if (throttle > 0) this.cruise = lowered ? Math.max(top, this.cruise - s.brake * dt) : Math.min(top, this.cruise + s.accel * dt);
    else if (throttle < 0) this.cruise = Math.max(0, this.cruise - s.brake * dt);
    else if (!drive && !left) this.cruise = Math.max(0, this.cruise - s.brake * 0.5 * dt);
    // Open wings cost their share of the top speed with W up as well (a ship launched at full speed, its wings then
    // opening): a cruise between the open top and the closed one eases down at the brake. A coast above the closed
    // top after a boost is left as it always was. A pilot's coast above a lowered top eases down the same way (an
    // autopilot's own cruise already eases toward what it asks for).
    if (throttle === 0 && drive && !drive.boost && this.wingOpenFactor < 1 && this.cruise > top && this.cruise <= plainTop) this.cruise = Math.max(top, this.cruise - s.brake * dt);
    else if (throttle === 0 && drive && drive.cruise === undefined && lowered) this.cruise = Math.max(top, this.cruise - s.brake * dt);
    // Down to the top: nothing left to ease.
    if (this.cruise <= top) this.easeFrom = 0;
    if (hand && (hand.on || handCruise > (drive!.tune ?? SHIP_FLIGHT).slow)) this.cruise = handCruise;
    if (this.outTurn) {
      // Let out of a tight place with the stick still over: it comes a quarter round first, or it would fly straight in again.
      const same = this.attitude.dot(this.nowhereTurn);
      this.outTurn = !!drive && this.turnsRound(drive) && same * same > 0.5;
      if (this.outTurn) this.cruise = 0;
    }
    // A jump's cruise over all of that: not clamped to the ship's top speed, not bled by the idle brake.
    if (this.jumpCruise !== null) this.cruise = this.jumpCruise;
    this.speed = this.cruise;
    const wasAirborne = this.airborne;
    // In space a ship once flying stays in flight however slow (nothing to land on: see the floor below).
    this.airborne = this.cruise > 4 || (wasAirborne && (this.space || h > s.fly!.floor + 1));
    if (!this.airborne) {
      if (wasAirborne) {
        // Down on the gear: level, keeping the heading, and back on the springs.
        body.setGravityScale(1, true);
        e.set(0, this.heading, 0, 'YXZ');
        q.setFromEuler(e);
        body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        this.altitude = s.fly!.floor;
      }
      return false;
    }
    if (!wasAirborne) {
      body.setGravityScale(0, true);
      // On from the turn it was last drawn at, a step behind its body's: taken up in a turn, the view would else jump by that step.
      this.attitude.copy(this.wasBetween ? this.group.quaternion : q);
      this.stick.set(0, 0);
      this.spin.set(0, 0, 0);
    }
    // Flown like a flight sim: the stick asks for turning rates about the ship's own axes, and the
    // ship's inertia lets those rates build up and die away over a moment, so a turn carries on a
    // little after the stick comes back and a freighter takes longer to answer than a fighter. The
    // stick is held where the drive puts it (the player's mouse cursor, an NPC pilot's hand) for as
    // long as it is given; with none given it comes back to the middle. A and D roll, Space and X
    // pitch, and nothing levels it out: it can fly on its back and loop.
    const rate = s.turnRate;
    const stick = this.stick;
    const byHand = hand !== null && this.flyByHand(hand, drive!, dt);
    if (hand) stick.set(hand.input.stickX, byHand && hand.input.pull ? -hand.input.pull : hand.input.stickY);
    else if (drive?.stickX !== undefined) {
      stick.set(THREE.MathUtils.clamp(drive.stickX, -1, 1), THREE.MathUtils.clamp(drive.stickY ?? 0, -1, 1));
    } else {
      const centre = Math.min(1, 2.5 * dt);
      stick.x -= stick.x * centre;
      stick.y -= stick.y * centre;
    }
    const wantYaw = -stick.x * rate * 1.5;
    const wantPitch = stick.y * rate * 1.5 - ((drive?.up ? 1 : 0) - (drive?.down ? 1 : 0)) * rate;
    const wantRoll = (drive?.steer ?? 0) * rate * 1.6;
    const ease = Math.min(1, dt / Math.max(0.05, s.inertia ?? 0.5));
    // A roll answers twice as quickly as a turn: the hull spins about its long axis more readily than it swings.
    const easeRoll = Math.min(1, (2 * dt) / Math.max(0.05, s.inertia ?? 0.5));
    const spin = this.spin;
    const a = this.attitude;
    if (!byHand) {
      spin.y += (wantYaw - spin.y) * ease;
      spin.x += (wantPitch - spin.x) * ease;
      spin.z += (wantRoll - spin.z) * easeRoll;
      const yawDelta = spin.y * dt;
      const pitchDelta = spin.x * dt;
      const rollDelta = spin.z * dt;
      if (yawDelta) a.multiply(qTmp.setFromAxisAngle(AXIS_Y, yawDelta));
      if (pitchDelta) a.multiply(qTmp.setFromAxisAngle(AXIS_X, pitchDelta));
      if (rollDelta) a.multiply(qTmp.setFromAxisAngle(AXIS_Z, rollDelta));
    }
    fwd.set(0, 0, 1).applyQuaternion(a);
    // A light hand near the ground and the ceiling: within a few seconds of the ground on the
    // present course the nose is eased toward the horizon, gently and only while the stick is
    // slack, so a pilot who keeps pushing can fly into it; the ceiling is eased the same way.
    // A hull whose pilot keeps its own line over the ground (`groundByPilot`) is left to it.
    const minH = s.fly!.floor + 2;
    if (!this.groundByPilot) {
      let toGround = fwd.y < -0.02 ? hw / (-fwd.y * Math.max(this.cruise, 1)) : Infinity;
      // The ground ahead as well as below: a slope or a cliff on the course, within a couple of
      // seconds' flying, counts as ground coming up, so the nose is eased over it.
      if (!this.space && groundAt && this.cruise > 4) {
        const ahead = Math.min(2.5 * this.cruise, 200);
        const gAhead = groundAt(this.pos.x + fwd.x * ahead, this.pos.z + fwd.z * ahead);
        const belly = this.pos.y + s.bounds.min[1] - this.wingBelow + fwd.y * ahead;
        if (gAhead + minH > belly) toGround = Math.min(toGround, THREE.MathUtils.clamp(((belly - gAhead) / minH) * 2.5, 0, 2.5));
      }
      const tooLow = !this.space && !left && (hw < minH || toGround < 2.5);
      // Pass 3, wave 2 (maker B): a ship's ceiling is the dial over the low deck (`SHIP_CEILING.now`), read as a field.
      const tooHigh = !this.space && h > (s.fly!.deck === true ? SHIP_CEILING.now : s.fly!.ceiling);
      const slack = Math.abs(stick.y) < 0.15;
      if (((tooLow && fwd.y < 0.1) || (tooHigh && fwd.y > 0)) && slack) {
        const want = tooLow ? 0.1 : -0.05;
        axis.crossVectors(fwd, WORLD_UP);
        if (axis.lengthSq() > 1e-6) {
          const pull = tooLow ? THREE.MathUtils.clamp(1 - toGround / 2.5, 0.25, 1) : 0.5;
          const angle = THREE.MathUtils.clamp((want - fwd.y) * 1.5 * dt, -rate * 0.5 * dt, rate * 0.5 * dt) * pull;
          qTmp.setFromAxisAngle(axis.normalize(), angle);
          a.premultiply(qTmp);
          fwd.set(0, 0, 1).applyQuaternion(a);
          // The light hand turns the way a pointed ship goes, and the mark with it, or its pilot's hand would bring it back.
          if (hand) turnHand(hand, qTmp, byHand);
        }
      }
    }
    // Into the ground: a crash. The ship stops dead where it hit and drops onto its gear, and
    // the rider is thrown about by the speed (the game reports it as damage). Flown into a
    // slope sideways (the hull ignores the ground's own collider) it is inside the ground with
    // the nose level: that is a crash too, and the hull is lifted back onto the surface. Not for
    // a hull whose pilot has the ground: a shuttle's own clips pass under the raw ground in places.
    const inGround = !this.space && h < 0;
    if (!this.groundByPilot && (inGround || (!this.space && h < s.fly!.floor * 0.5 && fwd.y < -0.05 && this.cruise > 8))) {
      this.crashed = this.invulnerable ? 0 : Math.max(this.cruise, inGround ? 8 : 0);
      this.cruise = 0;
      this.leftFor = 0;
      this.airborne = false;
      body.setGravityScale(1, true);
      e.set(0, this.heading, 0, 'YXZ');
      q.setFromEuler(e);
      body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      if (inGround) {
        this.pos.y = floor - s.bounds.min[1] + 0.3;
        body.setTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, true);
      }
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.altitude = s.fly!.floor;
      return false;
    }
    a.normalize();
    if (byHand) tmp.copy(hand.flight.vel as THREE.Vector3);
    else tmp.copy(fwd).multiplyScalar(this.cruise);
    // Slow, the ship holds a few metres up; with the throttle off it settles down and lands.
    // Space has no ground: its procedural ground is a plane at the zone's base, 3 km down, never built but still what
    // `groundAt` answers, and holding a slow ship over it or stopping a sinking one there made an invisible floor with
    // half the stations under it. There a slow or stopped ship hangs where it is.
    // Stopped with the engines running, a ship holds the height it is at rather than sinking (the landing
    // rule), but the pilot still flies it up and down by hand at the rate it always sank at: Ctrl sinks
    // it, which is what brings it down to where it can be set down, and Space lifts it. With the engines
    // out, and under the older springs rule, it sinks as it always did.
    const vtol = SHIP_GROUND.rule === 'landing' && this.powered ? (drive?.down ? -1.5 : drive?.up ? 1.5 : 0) : -1.5;
    if (this.cruise < 8 && !this.space) tmp.y += this.cruise < 2 ? vtol : THREE.MathUtils.clamp((minH - hw) * 1.5, -2, 4);
    const noLower = !this.groundByPilot && !this.space && !left && h < s.fly!.floor + 0.5;
    if (noLower && tmp.y < 0) tmp.y = 0;
    // Never ask the engine for more than it will move a body (a boost in space asks 440): the cut would read as a hit.
    if (tmp.lengthSq() > BODY_SPEED_CAP * BODY_SPEED_CAP) tmp.setLength(BODY_SPEED_CAP);
    if (this.scrapeFor > 0) {
      this.alongScrape(tmp, physics.stepsAhead(dt) * FIXED_DT);
      if (noLower && tmp.y < 0) tmp.y = 0;
    }
    if (this.hitCooldown > 0) {
      // Just hit: the contacts have the hull for a moment; the attitude follows where they leave it.
      this.quaternion(q);
      a.copy(q);
      const go = body.linvel(bodyGo);
      this.leftWith = Math.sqrt(go.x * go.x + go.y * go.y + go.z * go.z);
    } else {
      this.turnBy(a, fwd);
      body.setRotation({ x: a.x, y: a.y, z: a.z, w: a.w }, true);
      q.copy(a);
      body.setLinvel({ x: tmp.x, y: tmp.y, z: tmp.z }, true);
      this.commanded.copy(tmp);
      this.commandedValid = true;
      this.leftWith = Math.sqrt(tmp.x * tmp.x + tmp.y * tmp.y + tmp.z * tmp.z);
      // What was asked of the engine is what the flight goes on from: a wall it is held along, a floor, the most a body moves.
      if (byHand) tellHand(hand, a, tmp, this.cruise);
    }
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.keepOffShells(dt, physics);
    this.groundedPoints = 0;
    this.onWater = false;
    this.meter = Math.min(1, this.meter + dt * 0.2);
    return true;
  }

  dispose(physics: Physics, scene: THREE.Scene): void {
    // First, so whoever holds the vehicle (an NPC ship's manager, the ship contacts) drops it.
    this.disposed = true;
    // The step's physics and terrain are kept only for the length of a step: held on a disposed hull
    // they would keep a whole world and its terrain alive behind it.
    this.stepPhysics = null;
    this.stepGround = null;
    this.stepLiquid = null;
    this.stepLava = null;
    this.holdFrame = null;
    for (const h of this.colliderHandles) if (HULLS.get(h) === this) HULLS.delete(h);
    for (const c of this.solids) {
      if (HULLS.get(c.handle) === this) HULLS.delete(c.handle);
      physics.markOutline(c, false);
    }
    if (this.wearer) physics.markOutline(this.wearer, false);
    if (this.shell) {
      if (HULLS.get(this.shell.handle) === this) HULLS.delete(this.shell.handle);
      forgetShell(physics, this.shell);
      this.shell = null;
    }
    const stood = STILL_HULLS.indexOf(this);
    if (stood >= 0) STILL_HULLS.splice(stood, 1);
    this.combat?.dispose();
    this.combat = null;
    this.interior?.dispose();
    this.interior = null;
    // A shuttle's rig lets go of its mixer; its pieces' geometry and materials are the garage's and stay.
    this.rig?.dispose();
    // The paint's own copies leave the world's material sets (its `forget`) and are disposed; the GLB's materials stay.
    this.paint?.dispose();
    this.paint = null;
    // Never a body the world no longer holds: a second dispose would otherwise be a panic that breaks the
    // whole world (src/core/physics.ts, `removeBody`).
    physics.removeBody(this.body);
    scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && !(m.userData.shared as boolean | undefined)) m.geometry.dispose();
    });
    // Pass 2, wave 5 (agent P): and let go by three's WebGPU renderer, whose render objects of its pieces (on the garage's own
    // materials and the shadow pass's, which outlive it) otherwise held the whole hull for the session (`letGo.ts`).
    letGoDrawn(this.group);
  }
}
