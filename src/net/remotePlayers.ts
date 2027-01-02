// The other players: each one a rig of its species, stood where the relay last said, gliding to
// each new place, playing the state the other's rig plays, with a name over its head.
import * as THREE from 'three';
import { COL, colourOf, onPaletteChange } from '../core/palette.ts';
import { CharacterRig, loadPlayerRig, type RigState } from '../player/rig';
import { markActor } from '../world/portalRender';
import { isDanceClip, isFlourishClip, isMusicLoop, loopsEmote } from '../core/emotes';
import type { Hello, PeerState, PeerVehicle } from './net';
import { easeInHull, MIN_GLIDE_SECONDS, peerAboard, placeInHull } from './aboardMath.ts';
import type { Garage } from '../vehicles/garage';
import type { WingSet } from '../vehicles/wings';
import { runPeerEngines, showOf, type EngineShow } from '../vehicles/engineThrust.ts';
import type { MachineNozzles } from '../vehicles/nozzles.ts';
import { stepPodPicture, type PodGait } from '../vehicles/podSeat.ts';
import { PIECES_REACH } from '../vehicles/podRig.ts';
import { PeerPod, type GroundUnder } from './peerPod.ts';
import { disposePodHybrid, parseHybridId } from '../vehicles/podHybrid.ts';
import { changedSlots, fitFromWire, fitKey, type ResolvedFit, type WireFit } from '../vehicles/shipFit.ts';
import type { ShipBuild } from '../vehicles/shipMounts';
import type { ShipPaint } from '../vehicles/shipPaint';
import { applyLookPrepared } from '../player/look';
import { LOOK, unpackPitch } from '../player/lookAt.ts';
import { weaponHolder, type WeaponCatalogue, type WeaponDef } from '../player/weapons';
import type { FxMoverList } from '../core/fx/velocity';
import { RELAY, stepRelayVelocity } from '../core/fx/velocityMath.ts';
import { measureBox, peerBodies, peerLow, peerLying, type PeerBlow, type PeerBox } from './remoteBodies.ts';
import { MX } from '../anim/animRules.ts';
import { ANIM_TUNE } from '../anim/animTune.ts';
import { CARRY_FULL, CARRY_ORIGINAL, LegOpts, carryOf, gunClassIndex } from '../anim/bodyLoco.ts';
import { PeerIn, PeerLoco, PeerPistolCarry } from '../anim/peerLoco.ts';
import { LOCO_TUNE } from '../anim/locoTune.ts';
import { gaitIndex, peerBackState, peerCarryState } from '../anim/locoTable.ts';
import { SwimSink } from '../anim/swimSink.ts';
import { SWIM_DEPTH } from '../player/swimStep.ts';
import { hangHeld } from './peerHands.ts';
import { glidePeerTurn, yawOf } from './peerTurn.ts';
import { newPeerRope, readPeerRope, type PeerRope } from './peerRope.ts';
import { RECKON_TUNE, newReckonState, readReckon, reckonStepIn, reckonsIn, type ReckonState } from './peerReckon.ts';
import { nearRidesIn, rideKindOf, RIDE_KIND, type NearRides } from './nearRides.ts';
import { specFor } from '../vehicles/vehicle.ts';
import { pilotUnseen } from '../vehicles/cockpitSeat.ts';
import { sharedClock } from '../world/sharedClock.ts';
import { listPeerMover, type ShadowMovers } from '../world/shadowCadence.ts';
import { Group, RAPIER, groups } from '../core/physics.ts';
import { FootIk, stairFeetOf, type FootWorld } from '../player/footIk.ts';
import { StairSense, type StairWorld } from '../player/stairSense.ts';
import { isStairPick } from '../anim/locoTable.ts';
import { PeerHang, PeerHangIn, figureScaleOf, isHangState } from '../player/peerHang.ts';
import { PeerWall } from '../player/peerWall.ts';
import { isWallState, wallRateOf, wallClipOf } from '../player/wallClimb.ts';
import { WALL_CLIP_NAMES, wallClipName } from '../anim/wallClips.ts';
import { BraceIn, Crowd, HandBrace } from '../player/brace.ts';
import { LimbPlace } from '../player/limbPlace.ts';
import { CLIMB_TUNE } from '../anim/climbTune.ts';

/** The groups the figures' feet and stairs cast in: every group (a figure's own room is not known here). */
const PEER_FEET_FILTER = groups(Group.all, Group.all);
/** The feet's ray, made once a figure (the engine's own `Ray`, cast straight down). */
const makeFootRay = (): RAPIER.Ray => new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
/** The states another player's figure stands on its feet in (wave 3's feet and stairs): never the air, the water, a seat or lying. */
const OFF_FEET: Set<string> = new Set(['air', 'seated', 'swim', 'float', 'prone', 'proneMove', 'gunProneIdle', 'gunProneMove', 'gunProneReadyIdle', 'gunProneReadyMove', 'gunProneAimIdle', 'gunProneAimMove', 'hangBraced', 'hangFree', 'shimmyBracedL', 'shimmyBracedR', 'shimmyFreeL', 'shimmyFreeR', 'climbUpBraced', 'climbUpFree', 'wallStill', 'wallUp', 'wallDown', 'wallLeft', 'wallRight']);
/** Wave 4: a figure hanging from a ledge, made the first time one is seen hanging (its clip lined up, its hands on a lip found here). */
const makeHangCapsule = (h: number, r: number): RAPIER.Shape => new RAPIER.Capsule(h, r);
/** The hang's frame record, written for each figure in turn (kept, so the pass makes nothing). */
const peerHangIn = new PeerHangIn();
/** Wave 4, item B: the climb's rate and fade a figure's rig is handed on a wall, and the bracing's frame and crowd (kept). */
const PEER_WALL = { rate: 0.5, fade: 0.15 };
const peerBraceIn = new BraceIn();
const peerCrowd = new Crowd();
const makeBraceRay = (): RAPIER.Ray => new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
/** The one limbs' solve a figure has (its ledges', its wall's and its bracing's: a rig has one hook), made the first time it is asked. */
function limbsOf(r: { limbs?: LimbPlace }): LimbPlace {
  return r.limbs ?? (r.limbs = new LimbPlace(makeFootRay));
}
/** The fights that put a figure's hands to its weapon (its stances, a gun up or aimed): no bracing. */
const PEER_FIGHTING: Set<string> = new Set(['stance', 'gunReadyIdle', 'gunReadyWalk', 'gunReadyRun', 'gunAimIdle', 'gunAimWalk', 'gunAimRun']);

/**
 * One peer, as everything that hangs something on a peer sees them: their body in the physics, a
 * blade in their hand, a shot of theirs. It is the whole of what those packages need and none of
 * what they do not, so nothing of them reaches into the peers' own record.
 *
 * The object handed to a watcher is refilled, one per peer, and is never made in a frame: read what
 * is wanted in the call and key anything kept on `id`, never on the view itself.
 */
export interface PeerView {
  /** Their relay id, which is the name everything else knows them by. */
  id: number;
  name: string;
  /** Drawn here at all: on this world, and not in a hyperspace jump. */
  shown: boolean;
  /** The group their figure is drawn under: its origin is their feet, its turn is theirs. */
  group: THREE.Object3D;
  /**
   * How far from the group's origin they sit rather than stand (m, in the group's frame): a riding clip puts the pelvis off the figure's
   * place, on Anakin's pod by twelve metres, and their name and the body a shot meets go with the rider. Nought on foot.
   */
  seated?: THREE.Vector3;
  /** Their rig, once it has loaded and dressed; null before. */
  rig: CharacterRig | null;
  /** The picture of the ride they are on, and its box in that picture's own frame; null for neither. */
  ship: THREE.Object3D | null;
  shipBox: PeerBox | null;
  /**
   * What the relay last said of that ride, copied each frame while there is one (the grapple's rope rides a pose of its own
   * worked out from these, §3.18): the place and turn heard, the relay's own smoothed velocity, and when it was heard
   * (`performance.now()`, ms; 0 before the first). Kept copies, never the ride's own objects.
   */
  shipTarget: THREE.Vector3;
  shipTargetQ: THREE.Quaternion;
  shipVel: THREE.Vector3;
  shipHeardAt: number;
  /**
   * The state the picture of that ride is reckoned from (`src/net/peerReckon.ts`): the motion its own game sent and the
   * moment its place was true. The ride's own record, never a copy: a state is heard between frames and the picture is
   * reckoned from it in the next, and a copy taken as the view was last refilled would hand the rope, in that frame's
   * player's update, the state before it, so on every frame a state came the rope's pose and the picture would part.
   * `has` false while the ride sends none (a relay before `veh: 2`), so the rope's pose on it is the one it rode before.
   */
  shipReck: ReckonState;
  /** The ride is a creature (its garage def's `source` is `'creature'`): a friend's mount is a creature to the rope. */
  shipMount: boolean;
  /** The ride is clamped onto another player's ship (the relay's `dock`): only in space, where nobody on foot fires. */
  shipDocked: boolean;
  /** Their health as their own browser last said it; nothing here ever takes anything off it. */
  hp: number;
  maxHp: number;
  /** Down: their own browser said they died, and the figure is playing the death clip. */
  down: boolean;
  /**
   * Low: the state they last sent is one their own capsule is low in -- crouched, kneeling or prone (`peerLow`) -- so
   * their body here wears that capsule and is aimed at its middle (the AI handoff's step 2). Nothing new on the wire.
   */
  low: boolean;
  /**
   * Lying: the state they last sent is a prone one (`peerLying`), so under this browser's `proneShape` 'lying' their body
   * here is a lying sensor turned by their heading, as yours is (the feedback round, item 3). Nothing new on the wire.
   */
  lying?: boolean;
  /** Their blade is lit, and the colour they lit it. */
  saber: boolean;
  saberColor: number;
  /**
   * What hangs on their hand bones now: the holder in the scene, what the rack says it is, and
   * which hand it is on. The hand is named because this list skips an empty hand, so its order is
   * not the hands'. A lightsaber here is what a blade is drawn from, and its class says whether
   * there is a second blade down the other end of the hilt, so nothing about the style has to go
   * over the wire.
   */
  hands: readonly { node: THREE.Object3D; def: WeaponDef; hand: 'right' | 'left' }[];
  /** Their blade out of their hand and spinning through the air, in world space; null when it is in it. */
  saberThrown: { x: number; y: number; z: number; spin: number } | null;
  /**
   * The live matrix of the hull they are standing in, when they are in one: a blade's smear is
   * remembered in that frame, and a blade they throw in a banked hull is turned by it. Null outside.
   */
  hullFrame: THREE.Matrix4 | null;
  /**
   * Their grappling hook as their last state said it (`src/net/peerRope.ts`): the dart flying or the rope held, every
   * point a world point, and the points riding a third player's vehicle in that vehicle's own frame. The peer's own kept
   * record, refilled in place as each state is heard; kind -1 with none.
   */
  rope: PeerRope;
}

/** What a watcher is told. Every one of them is optional; nothing is called for a peer that has gone. */
export interface PeerWatcher {
  peerAdded?(p: PeerView): void;
  /** Once a frame, after the figure and the picture of their ride have been put where they are drawn. */
  peerMoved?(p: PeerView): void;
  peerRemoved?(id: number): void;
}

/** Everything listening to the peers. Module-level, because the peers themselves are one set for the page. */
const watchers: PeerWatcher[] = [];

/** Listen to the peers; the answer stops listening again. */
export function watchPeers(w: PeerWatcher): () => void {
  watchers.push(w);
  return () => {
    const i = watchers.indexOf(w);
    if (i >= 0) watchers.splice(i, 1);
  };
}

/** The vehicle a peer is on, as a picture: which, where it is heading to, and how it is turned. */
interface RemoteVehicle {
  id: string;
  obj: THREE.Object3D | null;
  target: THREE.Vector3;
  targetQ: THREE.Quaternion;
  pose: string | null;
  /**
   * What the peer is doing on it: seated on a mount or in a cockpit (`ride`), standing at a bridge's
   * controls (`pilot`), or simply aboard. The head's look reads it, because a pilot at a bridge is
   * not seated and their state says so -- without this the one switch the owner is handed
   * (`__debug.headLook({ ride })`) would do nothing at all for half the cases it names.
   */
  role: 'ride' | 'pilot' | 'aboard';
  /** Its world velocity from the relay's messages (m/s): its glide between them is not its speed. */
  vel: THREE.Vector3;
  /** performance.now() of its last message; 0 before the first. */
  heardAt: number;
  /**
   * Its last state as the picture is reckoned from (`src/net/peerReckon.ts`), whether the picture was reckoned this
   * frame (else it glided as before), and the velocity sent with it as a vector, which is the picture's own speed while
   * it is reckoned: what the motion blur and a pod's gait read then.
   */
  reck: ReckonState;
  reckoned: boolean;
  sentVel: THREE.Vector3;
  /** Its wings that open, once the picture is in (moved as the pilot's are); null before, or for a ride with none. */
  wings: WingSet | null;
  /** Whether the pilot's wings are open or opening: the relay's `w`, else (a peer on an older build) whether it is moving. */
  wingsWant: boolean;
  /** Its wings were moving on the last frame, so the picture's box is measured again when they stop. */
  wingsMoved: boolean;
  /** Set down on the ground (the relay's `landed`): the picture is put exactly where it is said to be, with no glide. */
  landed: boolean;
  /**
   * Clamped onto another player's ship (the relay's `dock`): whose, and where it rests in that ship's
   * frame. The picture is then drawn from the carrier's pose times this rather than glided to each
   * message, so it sits still on the hull it rides however the hull moves.
   */
  dock: { to: number; p: THREE.Vector3; q: THREE.Quaternion } | null;
  /** Its hull's box and bounding radius from the garage, for anything that must know how big it is; null before the picture is in. */
  size: { label: string; bounds: { min: number[]; max: number[] }; radius: number } | null;
  /**
   * The picture's own box, measured off its drawn meshes once when it came in, for the body that
   * makes it something a bolt can stop against. It is not `size`, which is the pack's own bounds
   * for how big a hull is judged to be from outside: this is where the picture's triangles are.
   */
  box: PeerBox | null;
  /** A fitted ship's build (its parts per slot, for a restage), its paint (disposed with the picture) and the fit it shows; null before the picture is in, or for a ride without a fit. */
  build: ShipBuild | null;
  paint: ShipPaint | null;
  fit: ResolvedFit | null;
  /** A refit of the picture under way, and the newest fit asked for meanwhile (as their hello carries it; the running pass takes it up when it ends). */
  busy: Promise<void> | null;
  want: WireFit | null;
  /**
   * A pod's own idle and run on the picture, stepped by its glided speed along its nose with the rule the
   * rider's own game uses (`stepPodPicture`), so the pilot it seated in the cockpit sits in the cockpit drawn here; null
   * for anything else, and before the picture is in.
   */
  gait: PodGait | null;
  /** A pod's engines and cockpit on springs of their own here, and its pilot's seat on its cockpit (`peerPod.ts`); null for anything else, and before the picture is in. */
  pod: PeerPod | null;
  /** How far past its box it may be drawn now (m): a pod's pieces. */
  swing: number;
  /** And how far they moved against it since the frame before. */
  stir: number;
  /** Its engines as they are drawn (`src/vehicles/engineLook.ts`), stepped by its speed; null before the picture is in, or for what shows none. */
  engineShow: EngineShow | null;
  /** A creature they ride (the garage def's `source`), known once the picture is in: a creature to the grapple's rope. */
  mount: boolean;
  /** A ship nobody is to be seen in (`pilotUnseen`), known once the picture is in: whoever sits in it is not drawn, as their own game does not draw them. */
  unseen: boolean;
  /** What the ride is to the moving air (`rideKindOf`: nothing, or a speeder's, a pod's, a flyer's or a ship's thrust), known once the picture is in. */
  airKind: number;
  /** The floor its kind flies from (a hull of ours of that kind's own `spec.fly.floor`, `rideFloorOf`), nought for one that does not fly: what the air holds its underside to. */
  airFloor: number;
}

/**
 * A peer standing in a hull somebody else flies: whose (their relay id), where in that hull's own
 * frame the messages put them, and where the glide has got to. The place is eased in the hull's
 * frame and the figure is then carried onto the hull's live pose, so it keeps its seat however the
 * hull moves; a world place eased on its own would swim about the cabin, because the figure and
 * the hull come from two players' messages on two clocks.
 */
interface RemoteAboard {
  ship: number;
  /** Where the last message put them, in the hull's frame, and which way they faced. */
  target: THREE.Vector3;
  heading: number;
  /** Where the glide has got to, in the same frame. */
  at: THREE.Vector3;
  turn: number;
  /** Before the first message of this hull: the glide starts where they are rather than crossing the cabin. */
  first: boolean;
}

interface Remote {
  id: number;
  hello: Hello;
  group: THREE.Group;
  rig: CharacterRig | null;
  /** The rig has its look on and its shaders built: it may be seen. */
  dressed: boolean;
  label: THREE.Sprite;
  target: THREE.Vector3;
  heading: number;
  /** The figure's whole turn, when the peer sends one (aboard a hull, adrift, leaning on a grapple's rope). */
  targetQ: THREE.Quaternion | null;
  /** The figure's turn last came off the wire whole, so its Euler angles are not its heading (`peerTurn.ts`). */
  turned: boolean;
  state: string;
  speed: number;
  saber: boolean;
  /** Seconds since the last state: past a while the figure stands still. */
  silent: number;
  /** The dance loop playing, to come back to after a flourish. */
  dance: string | null;
  vehicle: RemoteVehicle | null;
  /** In a hull somebody else flies; null when they are not. It and `vehicle` are never both set. */
  aboard: RemoteAboard | null;
  /**
   * The figure on a ride whose picture is reckoned: where it sits and how it is turned in that ride's own frame, eased
   * toward what each state says (the figure's place and the ride's both come in one state, so their difference is the
   * seat), and carried onto the picture. Gliding on its own toward the place heard, the figure would trail the reckoned
   * picture by the very lag the reckoning took away. `first` until it has been placed on this ride.
   */
  ride: { at: THREE.Vector3; q: THREE.Quaternion; yaw: number; first: boolean };
  /** The look last put on the rig, so a repeated hello does not dress it again. */
  lookApplied: string | null;
  /** The dress of `lookApplied` while it goes on (resolved once it is on, or given up for a newer one); null before any. */
  lookPending: Promise<void> | null;
  /** The weapons last hung in its hands (`right|left` ids), or null when they are still to be (the rack was not in yet). */
  heldApplied: string | null;
  /** The holders hung on its hand bones, with what the rack says each one is and which hand it is on. */
  heldModels: { node: THREE.Object3D; def: WeaponDef; hand: 'right' | 'left' }[];
  /** Its world velocity from the relay's messages (m/s), for the motion blur: the glide pulses ten times a second. */
  vel: THREE.Vector3;
  /** performance.now() of its last state message. */
  heardAt: number;
  /** In a hyperspace jump (the relay's `j`): neither the figure nor the ship is shown until a state comes without it. */
  jumping: boolean;
  /**
   * Their health, and whether they are down, exactly as their own browser said. Nothing on this
   * side ever takes a number off them: the player who was shot is the only one who does that, and
   * what comes back is what is shown. 100 of 100 and standing until anything says otherwise, which
   * is what a peer on an older build stays.
   */
  hp: number;
  maxHp: number;
  down: boolean;
  /**
   * Where their head is looking, up or down, in radians (positive looks down): the one byte their
   * state carries, turned back into an angle here. Left and right is their heading, which the
   * figure is already turned by, so the head's own turn off the chest is the tilt alone. A peer on
   * an older build sends none and stays at nothing, which is a level head, as it always was.
   */
  headPitch: number;
  /**
   * Whether their head was allowed to look at all on this frame, decided in the pass that poses the
   * figure and applied in a pass of its own after every picture has been placed. The look is built
   * about the body's own up axis read off the figure's live world pose, and the two placement passes
   * below are what put a passenger on a carrier's deck and a clamped hull on its carrier: read
   * before them, a peer standing in a banking hull would have their head turned about last frame's
   * axis.
   */
  lookAllowed: boolean;
  /**
   * Their legs under the speed classes (src/anim/peerLoco.ts): the clip their own game plays for the way they go and
   * their class, worked out from the state, heading and speed they already send. The state its clip was last preferred
   * for, so the preference is taken off when the classes let go; and with a gun the standing pose of the
   * same carry (relaxed, ready or aimed) for the upper body, found once a rig and carry.
   */
  loco: PeerLoco;
  locoState: RigState | null;
  carryRig: CharacterRig | null;
  carryState: string | null;
  carryClip: string | null;
  /**
   * The kind of gun in their right hand (`GUN_CLASSES`' place, -1 for none or anything else), read off the weapon their
   * hello names: with no gun up (their state the relaxed carry), what this player's own `gunCarry` has a pace play.
   */
  gunClass: number;
  /** Whether their rig is asked for a pistol's own carry walk and run (`gunCarry.pistol` 'original'), taken off when the reason goes. */
  pistolCarry: PeerPistolCarry;
  /** How far their treading figure is drawn under where it floats (src/anim/swimSink.ts), as this player's own is. */
  swimSink: SwimSink;
  /**
   * Wave 3: their feet placed on this world's ground as this player's own are (src/player/footIk.ts), within
   * `ik.peerReach` of the camera; and the stairs this side's own rule finds under them along their travel
   * (src/player/stairSense.ts), which their state does not carry.
   */
  feet: FootIk;
  stairs: StairSense;
  /** The stairs wave: where their figure stood along the ground last frame (x, z; NaN for none), for their own distance along the stairs. Made the first time they are on stairs. */
  stairWas?: Float64Array;
  /** Wave 4: hanging from a ledge, their clip lined up and their hands on a lip found here (src/player/peerHang.ts); made the first time they are seen hanging. */
  hang?: PeerHang;
  /** Wave 4, item B: on a wall, their figure leant into a face found here and its hands and feet on it (src/player/peerWall.ts); and their hands bracing by this side's own rule (src/player/brace.ts); with the one limbs' solve a figure has (a rig has one hook), all made the first time they are asked. */
  wall?: PeerWall;
  brace?: HandBrace;
  limbs?: LimbPlace;
  /** The colour their blade is lit in; the game's own default until their own browser says. */
  saberColor: number;
  /** Their blade when it is out of their hand: where it is in the world and how far it has spun. */
  thrown: { x: number; y: number; z: number; spin: number } | null;
  /** Their grappling hook as their last state said it, refilled in place (the view hands the same record on). */
  rope: PeerRope;
  /** The one view handed to the watchers, refilled each frame rather than made. */
  view: PeerView;
}

/**
 * The blade colour a peer is drawn with until their own browser has said otherwise: the game's own
 * default, `DEFAULT_SABER_COLOR` in `src/player/player.ts`, written here as its hex rather than
 * imported. This file is reached from the network side of the game and that one pulls in the saber,
 * the throw, the ragdoll, the deflection and the movement port; a value read out of it while the
 * module is still loading would be silently wrong rather than loudly missing. The test compares the
 * two sources so they cannot drift apart.
 */
const DEFAULT_PEER_SABER = 0x3aa0ff;

/**
 * Which state words off the wire are drawn, and it must be **every** one of `RigState`: anything
 * missing is silently read as `idle`, which is a body standing up. It is written out rather than
 * imported because this file is reached from the network side and importing the rig would pull the
 * saber, the throw, the ragdoll and the movement port in behind it; `remoteBodies.test.ts` reads
 * both files as text and fails when the two lists disagree, which is how this drifted in the first
 * place -- the six prone blaster carries were added to the rig and never added here, so a player
 * lying prone with a blaster was drawn standing on every other screen.
 */
/** The rate and the fade a figure's legs are handed with their state under the speed classes, and the frame as their legs need it: kept records, written before each use. */
const PEER_LEGS = new LegOpts();
const PEER_IN = new PeerIn();

/**
 * The stairs wave: their stairs as this side measured them under their figure, their own distance along them since last
 * frame (as their figure is drawn here), and their legs' clip and its time, into `f` (`PEER_IN`). Nothing made but a
 * figure's two numbers the first time it is on stairs.
 */
function stairFrameOf(r: Remote, f: PeerIn): void {
  const s = r.stairs;
  f.stairKnown = s.known;
  f.stairTread = s.tread;
  f.stairRiser = s.riser;
  f.stairNext = s.next;
  f.stairPrev = s.prev;
  const x = r.group.position.x;
  const z = r.group.position.z;
  let was = r.stairWas;
  if (f.stairs !== 0) {
    if (!was) {
      was = r.stairWas = new Float64Array(2);
      was[0] = Number.NaN;
    }
    f.stairMoved = was[0] === was[0] ? (x - was[0]) * s.ux + (z - was[1]) * s.uz : 0;
    was[0] = x;
    was[1] = z;
  } else {
    f.stairMoved = 0;
    if (was) was[0] = Number.NaN;
  }
  const rig = r.rig;
  const pick = r.loco.pick;
  f.legClip = pick ? pick.clip : '';
  f.legTime = rig && pick && rig.readTime(pick.clip) ? rig.timeOut : Number.NaN;
  f.stairLead = r.feet.leadSide;
  f.stairLeadAt = r.feet.leadAt;
  // Stairs II: this side's hold of their stairs ending (no riser of the way ahead within the longest tread): their stair clip
  // walked off at its next footfall, as this side's own.
  f.stairEnding = f.stairs !== 0 && s.ending;
  f.stairAhead = f.stairs > 0 ? s.ahead.up : f.stairs < 0 ? s.ahead.down : Number.POSITIVE_INFINITY;
  f.stairGap = f.stairs > 0 ? s.ahead.upGap : f.stairs < 0 ? s.ahead.downGap : Number.POSITIVE_INFINITY;
  f.stairBehind = f.stairs > 0 ? s.ahead.upBehind : f.stairs < 0 ? s.ahead.downBehind : Number.POSITIVE_INFINITY;
}
const STATES: Set<string> = new Set(['idle', 'walk', 'run', 'air', 'seated', 'swim', 'float', 'crouch', 'crouchWalk', 'crouchWalkBack', 'stance', 'strafeLeft', 'strafeRight', 'runBack', 'walkBack', 'runSaber', 'walkSaber', 'gunIdle', 'gunWalk', 'gunRun', 'gunReadyIdle', 'gunReadyWalk', 'gunReadyRun', 'gunAimIdle', 'gunAimWalk', 'gunAimRun', 'kneel', 'prone', 'proneMove', 'gunProneIdle', 'gunProneMove', 'gunProneReadyIdle', 'gunProneReadyMove', 'gunProneAimIdle', 'gunProneAimMove', 'hangBraced', 'hangFree', 'shimmyBracedL', 'shimmyBracedR', 'shimmyFreeL', 'shimmyFreeR', 'climbUpBraced', 'climbUpFree', 'wallStill', 'wallUp', 'wallDown', 'wallLeft', 'wallRight']);

export class RemotePlayers {
  private readonly remotes = new Map<number, Remote>();
  /** The world the local player is on: peers elsewhere are kept but not shown. */
  private planet = '';
  private zone: string | undefined;

  /** The garage, for the vehicles the peers ride (loaded the first time one is seen). */
  private garage: Promise<Garage> | null = null;
  /** The engines of every ride whose picture is in: what the world draws with its own (`World.peerEngines`, this very list). */
  readonly engineShows: EngineShow[] = [];

  /**
   * This frame's moment on the shared clock (ms), NaN with no clock shared: the game writes it once at the top of every
   * frame, before anything reads a peer, and the pictures are reckoned to it (`src/net/peerReckon.ts`). The grapple's
   * rope reads the same number off the peers' boxes (`RemoteBodies.stampReckon`), so the pose it rides on a peer's
   * vehicle and the picture drawn here are worked out to one moment.
   */
  reckonAt = Number.NaN;
  /**
   * The world has no ground (a space zone): a peer on foot there who floats is adrift, as this player's own figure
   * is, and takes the same imported loop where their rig has it. Their state says only `float`, on every build.
   */
  adrift = false;
  /**
   * The water's drawn surface at a place in this world (the game hands the world's own in once): how deep a treading
   * peer floats, which says how much of the treading sink they take (`SwimSink`). Null takes every one at the surface.
   */
  surfaceAt: ((x: number, z: number) => number) | null = null;
  /** The ground of this world at a place, as far as it is known here: what keeps another player's pod's engines out of it. */
  groundAt: GroundUnder | null = null;
  /**
   * Wave 3: the world the figures stand on (the game hands its physics' own in), for their feet's rays and their stairs'
   * samples; null places no feet (a test, a world not up yet). And where the camera stood last frame, which says whose
   * feet are near enough to place (`ik.peerReach`).
   */
  feetWorld: (FootWorld & StairWorld) | null = null;
  readonly cameraAt = new THREE.Vector3();
  /** Wave 4, item B: where this player's own feet stand in the world (the game writes it beside `cameraAt`), for another figure's hands to brace on; `playerKnown` false where there is none to (in the editor's flight, aboard, riding). */
  readonly playerAt = new THREE.Vector3();
  playerKnown = false;

  /** Called with a peer's rig once it is dressed, and again when their look changes: the motion blur prepares its shaders for it. */
  onDressed: ((root: THREE.Object3D) => void) | null = null;
  /** The weapons rack, for the weapons the peers hold (null until it is in). */
  weapons: (() => WeaponCatalogue | null) | null = null;
  /** Compile something of a peer's before it is shown (the world's actor preparation and the motion blur's). */
  prepare: ((root: THREE.Object3D) => Promise<void>) | null = null;
  /** Compile a peer's ride before it is shown (the world's vehicle preparation); set by the game after construction, read when a ride arrives. */
  prepareVehicle: ((roots: THREE.Object3D[]) => Promise<void>) | null = null;
  /** Take a peer's ship's paint copies out of the world's material sets when they go (World.forgetMaterials); set by the game after construction, read when a paint is made. */
  forget: ((materials: THREE.Material[]) => void) | null = null;
  /**
   * Where the ship of the player with this relay id stands, for a picture clamped onto it. The game
   * answers for its own id (a peer docked onto the ship this player is on, which is no peer's picture);
   * false for anyone else, and the peers' own pictures are used instead.
   */
  carrierPose: ((to: number, pos: THREE.Vector3, quat: THREE.Quaternion) => boolean) | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly baseUrl: string,
    private readonly loadGarage: () => Promise<Garage>,
  ) {
    // The knob at the foot of this file has no other way to reach the peers; there is one set.
    thePeers = this;
    // A colour theme switched: every name over a head drawn again in the new colours (never in a frame).
    onPaletteChange(() => this.relabelAll());
  }

  /** Every live name over a head drawn again on its own canvas, as a new name is: no material or texture made. */
  private relabelAll(): void {
    for (const r of this.remotes.values()) relabel(r.label, String(r.label.userData.labelText ?? ''));
  }

  /** What the last state said about the hull this player stands in; written once per message at most, never in a frame. */
  private readonly sentAboard = { carrier: 0, p: [0, 0, 0], h: 0, at: 0 };

  /**
   * The game says what its last state carried about standing in somebody's hull, so the knob can
   * report it. Nothing else reads it, and it is called once per message sent, never in a frame.
   */
  noteAboardSent(carrier: number, x: number, y: number, z: number, h: number): void {
    const s = this.sentAboard;
    s.carrier = carrier;
    s.p[0] = x;
    s.p[1] = y;
    s.p[2] = z;
    s.h = h;
    s.at = Date.now();
  }

  /**
   * What this browser last said about the hull it stands in, and who else says they stand in one:
   * whose hull, whether that hull is here to put them in, and where in it they are standing. For
   * `__aboard()` and nothing else, so it allocates freely and reads its own scratch rather than the
   * scratch a frame is using.
   */
  aboardDebug(): Record<string, unknown> {
    const peers: { id: number; name: string; ship: number; here: boolean; at: number[] }[] = [];
    for (const r of this.remotes.values()) {
      const a = r.aboard;
      if (!a) continue;
      peers.push({ id: r.id, name: r.hello.name, ship: a.ship, here: this.carrierShown(a.ship) && this.carrierAt(a.ship, reportPos, reportQuat), at: a.at.toArray().map((n) => Number(n.toFixed(2))) });
    }
    const s = this.sentAboard;
    return {
      // A forced carrier is said to be forced: it is a test override, and a player whose own ship
      // has stopped crossing because they left it on must be able to see why in one word.
      sending: s.carrier > 0 ? (ABOARD_TUNE.carrier > 0 ? 'in (forced)' : 'in') : 'veh',
      sent: { carrier: s.carrier, p: s.p.map((n) => Number(n.toFixed(2))), h: Number(s.h.toFixed(3)), secondsAgo: s.at ? Number(((Date.now() - s.at) / 1000).toFixed(1)) : null },
      peers,
    };
  }

  get count(): number {
    return this.remotes.size;
  }

  /** How many are on this world, and their names. */
  here(): string[] {
    return [...this.remotes.values()].filter((r) => this.sameWorld(r.hello)).map((r) => r.hello.name);
  }

  /**
   * What each figure on this world is doing on its feet, for the console (`__debug.loco()`): the state and the speed
   * its game sent, how its travel lies against the heading it sent, the clip its legs play here and the rate, and the
   * clip the speed classes worked out for it (null: the state's own clip, as before the classes).
   */
  legs(): { name: string; state: string; speed: number; travelDeg: number | null; clip: string | null; upper: string | null; rate: number; classes: string | null; feetWeight: number; dropM: number; stairs: 'up' | 'down' | null }[] {
    const n2 = (v: number) => Number(v.toFixed(2));
    return [...this.remotes.values()].filter((r) => this.sameWorld(r.hello)).map((r) => {
      const d = r.rig?.describe();
      const moving = r.vel.x * r.vel.x + r.vel.z * r.vel.z > 0.09;
      const rel = moving ? (((((Math.atan2(r.vel.x, r.vel.z) - r.heading) * 180) / Math.PI + 180) % 360) + 360) % 360 - 180 : null;
      return { name: r.hello.name, state: r.state, speed: n2(r.speed), travelDeg: rel === null ? null : n2(rel), clip: d?.clip ?? null, upper: d?.upper ?? null, rate: n2(r.rig?.strideNow().rate ?? 0), classes: r.loco.pick?.clip ?? null, feetWeight: n2(r.feet.weight), dropM: Number(r.feet.drop.toFixed(3)), stairs: r.stairs.way > 0 ? 'up' : r.stairs.way < 0 ? 'down' : null };
    });
  }

  setWorld(planet: string, zone: string | undefined): void {
    this.planet = planet;
    this.zone = zone;
    for (const r of this.remotes.values()) r.group.visible = this.shown(r);
  }

  private sameWorld(h: Hello): boolean {
    return h.planet === this.planet && (h.zone ?? undefined) === this.zone;
  }

  /** Shown: on this world and not in a jump. */
  private shown(r: Remote): boolean {
    return !r.jumping && this.sameWorld(r.hello);
  }

  add(id: number, hello: Hello): void {
    this.remove(id);
    const group = new THREE.Group();
    group.visible = this.sameWorld(hello);
    const label = makeLabel(hello.name);
    label.position.y = NAME_OVER;
    group.add(label);
    this.scene.add(group);
    markActor(group);
    const rope = newPeerRope();
    const view: PeerView = { id, name: hello.name, shown: group.visible, group, seated: new THREE.Vector3(), rig: null, ship: null, shipBox: null, shipTarget: new THREE.Vector3(), shipTargetQ: new THREE.Quaternion(), shipVel: new THREE.Vector3(), shipHeardAt: 0, shipReck: NO_RECKON, shipMount: false, shipDocked: false, hp: 100, maxHp: 100, down: false, low: false, saber: false, saberColor: DEFAULT_PEER_SABER, hands: [], saberThrown: null, hullFrame: null, rope };
    const remote: Remote = { id, hello, group, rig: null, dressed: false, label, target: new THREE.Vector3(0, -1000, 0), heading: 0, targetQ: null, turned: false, state: 'idle', speed: 0, saber: false, silent: 0, dance: null, vehicle: null, aboard: null, ride: { at: new THREE.Vector3(), q: new THREE.Quaternion(), yaw: 0, first: true }, lookApplied: null, lookPending: null, heldApplied: null, heldModels: [], vel: new THREE.Vector3(), heardAt: 0, jumping: false, hp: 100, maxHp: 100, down: false, headPitch: 0, lookAllowed: false, loco: new PeerLoco(), locoState: null, carryRig: null, carryState: null, carryClip: null, gunClass: -1, pistolCarry: new PeerPistolCarry(), swimSink: new SwimSink(), feet: new FootIk(LOCO_TUNE.ik, makeFootRay), stairs: new StairSense(), saberColor: DEFAULT_PEER_SABER, thrown: null, rope, view };
    this.remotes.set(id, remote);
    // Told before the rig is fetched: what hangs on a peer decides for itself how much of them it
    // needs, and a body is made on the first frame they are drawn, not here at the origin.
    for (const w of watchers) w.peerAdded?.(this.viewOf(remote));
    void this.dress(remote);
  }

  /** The view of a peer, refilled: it is one object per peer and is never made in a frame. */
  private viewOf(r: Remote): PeerView {
    const v = r.view;
    v.name = r.hello.name;
    // Drawn here, and heard from at least once: before their first state a peer's group still sits
    // at the world's origin, and a body or a blade made for them there would stand in the middle of
    // the map waiting to be shot at.
    v.shown = r.group.visible && r.heardAt > 0;
    v.rig = r.rig;
    v.ship = r.vehicle?.obj ?? null;
    v.shipBox = r.vehicle?.box ?? null;
    // What the relay last said of the ride, copied beside it (the grapple's pose on it reads these, §3.18).
    const rv = r.vehicle;
    if (rv) {
      v.shipTarget.copy(rv.target);
      v.shipTargetQ.copy(rv.targetQ);
      v.shipVel.copy(rv.vel);
      v.shipHeardAt = rv.heardAt;
      v.shipReck = rv.reck;
      v.shipMount = rv.mount;
      v.shipDocked = rv.dock !== null;
    } else {
      v.shipHeardAt = 0;
      v.shipReck = NO_RECKON;
      v.shipMount = false;
      v.shipDocked = false;
    }
    v.hp = r.hp;
    v.maxHp = r.maxHp;
    v.down = r.down;
    v.low = peerLow(r.state);
    v.lying = peerLying(r.state);
    v.saber = r.saber && !r.down;
    v.saberColor = r.saberColor;
    // In `viewOf`, beside the other fields. `dockPos`/`dockQuat` are the module scratch this file
    // already has: `viewOf` runs after `placeAboard` in the same `update`, so nothing else is using
    // them at this point.
    v.hands = r.heldModels;
    v.saberThrown = r.thrown;
    v.hullFrame = r.aboard && this.carrierShown(r.aboard.ship) && this.carrierAt(r.aboard.ship, dockPos, dockQuat) ? hullMatrix.compose(dockPos, dockQuat, ONE) : null;
    return v;
  }

  /**
   * Their health, as their own browser said it. Nothing on this side subtracts anything: the
   * shooter's browser decides a hit and the player who was shot is the only one who takes the
   * number off, so this is where the answer lands and the only place it changes.
   */
  setHealth(id: number, hp: number, maxHp = 100): void {
    const r = this.remotes.get(id);
    if (!r || !Number.isFinite(hp) || !Number.isFinite(maxHp)) return;
    r.hp = Math.max(0, Math.min(maxHp, hp));
    r.maxHp = Math.max(1, maxHp);
    peerBodies().setHealth(id, r.hp, r.maxHp);
  }

  /**
   * The same, as the share of themselves they have left, which is what the wire carries: every
   * player's maximum is their own business and no message says what it is. Here so that whoever
   * reads the wire never has to guess whether this side wants a share or a number -- read as a
   * number, a peer at full health would show as 1 of 100 the moment their first message arrived.
   */
  setHealthShare(id: number, share: number): void {
    const r = this.remotes.get(id);
    if (!r || !Number.isFinite(share)) return;
    this.setHealth(id, Math.max(0, Math.min(1, share)) * r.maxHp, r.maxHp);
  }

  /**
   * They died, or came back. A peer's death is a clip and never a ragdoll: nothing carries bone
   * motion across, so a ragdoll here would end in a different heap from the one on their own
   * screen and on everyone else's. The fighters' own death clip is what plays, held on its last
   * frame; standing up again is an ordinary state.
   */
  setDown(id: number, down: boolean): void {
    const r = this.remotes.get(id);
    if (!r || r.down === down) return;
    r.down = down;
    const rig = r.rig;
    // No rig yet: the flag is kept and the clip goes on at the end of `dress`, or a peer whose death
    // reached this browser before their body did would stand up looking alive for the rest of the
    // page while nothing here could hit them.
    if (!rig) return;
    if (!down) {
      rig.stopOverride(0.2);
      r.dance = null;
      // Standing up out of a held clip: the head's look is put down outright rather than eased away,
      // because the clip that was posing the head is dropped in this same call and an eased turn
      // would be laid on top of whatever the standing pose writes on the very next frame.
      rig.clearLook();
      return;
    }
    this.playDeath(r, 0.08);
  }

  /** The fighters' own death clip, held on its last frame. Nothing else is asked of the figure after it. */
  private playDeath(r: Remote, fadeIn: number): void {
    const rig = r.rig;
    if (!rig) return;
    r.dance = null;
    const clip = rig.firstOf('trn_stand_to_incapacitated', 'BOTH_DEATH1', 'BOTH_DEATH4', 'BOTH_DEAD1');
    if (clip) rig.play(clip, { fadeIn, hold: true });
  }

  /** The colour their blade is lit in, as their own browser said it. */
  setSaberColor(id: number, color: number): void {
    const r = this.remotes.get(id);
    if (r && Number.isFinite(color)) r.saberColor = color >>> 0;
  }

  /**
   * Where a blow struck here against another player goes, and whether it could take anything off
   * them at all. Both belong to whoever reads the wire, and both are here rather than on the bodies
   * themselves so that the wiring needs nothing of the physics: one call, at the end of the game's
   * own network wiring, and every bolt, blade, blast and power that lands on a peer crosses.
   *
   * `hand` is told of each blow and sends what it chooses to send. `may` answers, per peer and as
   * often as every frame, whether a blow could reach them at all -- the server's damage switch, or a
   * duel. It is what keeps the local wildlife from abandoning the player to mob the picture of a
   * friend it can never finish: a peer joins the one list of the living only while it says yes.
   * Called with nothing (no server, an older relay) puts the game back as it is with no wiring.
   */
  sendBlowsTo(hand: ((blow: PeerBlow) => void) | null, may: ((id: number) => boolean) | null = null): void {
    const b = peerBodies();
    b.onBlow = hand;
    b.mayHurt = may;
  }

  /** Their health and whether they are down, for a roster row or a plate; null when they are nobody here. */
  healthOf(id: number): { hp: number; maxHp: number; down: boolean } | null {
    const r = this.remotes.get(id);
    return r ? { hp: r.hp, maxHp: r.maxHp, down: r.down } : null;
  }

  /** The rig of the peer's species, put under its group once it loads (the placeholder is nothing meanwhile). */
  private async dress(remote: Remote): Promise<void> {
    const species = remote.hello.species;
    try {
      const rig = await loadPlayerRig(this.baseUrl, species);
      if (this.remotes.get(remote.id) !== remote || remote.hello.species !== species) {
        rig.letGo();
        return;
      }
      // One of the same species may have landed first (they changed there and back meanwhile): one figure stands.
      this.dropRig(remote);
      rig.root.scale.setScalar(rig.scale);
      // Hidden until its look is on and its shaders compiled, as a fighter is: the first sight of a
      // peer must not be a stall.
      rig.root.visible = false;
      remote.group.add(rig.root);
      markActor(rig.root);
      remote.rig = rig;
      remote.dressed = false;
      // A new rig wears nothing of the old one's: its look goes on afresh, even when the look is the same.
      remote.lookApplied = null;
      remote.lookPending = null;
      remote.heldApplied = null;
      remote.heldModels = [];
      remote.rig.setState('idle');
      // The mood they are in, out of their own hello: their idle takes its branch where the pack has
      // one, and a peer in none -- or a browser built before the moods -- has none.
      remote.rig.setMood(remote.hello.mood ?? null);
      try {
        await this.applyLook(remote);
        // A newer look that arrived meanwhile is still going on (the first gave way to it): the rig
        // waits for the last one, or it would show in the pack's default dress for a moment.
        await this.lookSettled(remote, rig);
        if (remote.rig === rig) await (this.prepare ?? noPrepare)(rig.root);
      } finally {
        rig.root.visible = true;
      }
      if (remote.rig !== rig) return;
      remote.dressed = true;
      this.onDressed?.(rig.root);
      await this.applyHeld(remote);
      // They died while their rig was still on its way: it lands playing the death clip rather than
      // standing about, which is what the rest of the game already believes of them.
      if (remote.rig === rig && remote.down) this.playDeath(remote, 0);
    } catch (err) {
      console.warn(`remote player ${remote.hello.name}: no rig for ${species}`, err);
    }
  }

  /** The peer's figure taken off and let go for good: they left, or changed species. */
  private dropRig(r: Remote): void {
    const rig = r.rig;
    if (!rig) return;
    r.group.remove(rig.root);
    r.rig = null;
    rig.letGo();
  }

  /**
   * The peer's look on its rig: shape, height, colours and outfit, as their hello gives it (once per
   * look). A change of clothes goes on as the player's own does: loaded hidden, compiled, then shown,
   * and a newer look arriving meanwhile wins. The same look asked for again answers with the dress
   * already going, so whoever waits on it waits until it is on.
   */
  private applyLook(r: Remote): Promise<void> {
    const c = r.rig?.character;
    const look = r.hello.look;
    if (!c || !look) return Promise.resolve();
    const key = JSON.stringify(look);
    if (r.lookApplied === key) return r.lookPending ?? Promise.resolve();
    r.lookApplied = key;
    const alive = () => this.remotes.get(r.id) === r && r.rig?.character === c && r.lookApplied === key;
    const pending = applyLookPrepared(c, look, this.baseUrl, this.prepare ?? noPrepare, alive).catch((err) => {
      console.warn(`remote player ${r.hello.name}: their look did not go on`, err);
    });
    r.lookPending = pending;
    return pending;
  }

  /** Until the last look asked for on this rig has gone on (each one started meanwhile is waited for in turn), or the rig is gone. */
  private async lookSettled(r: Remote, rig: CharacterRig): Promise<void> {
    for (;;) {
      const pending = r.lookPending;
      if (pending) await pending;
      if (this.remotes.get(r.id) !== r || r.rig !== rig || r.lookPending === pending) return;
    }
  }

  /**
   * The weapons in the peer's hands, as their hello names them (`hangHeld`): each model prepared before it
   * is hung on the hand bone (every time, as the player's own are), and each hand its own, so two copies of
   * one hilt are two blades. The rack not in yet: tried again by refreshHeld.
   */
  private async applyHeld(r: Remote): Promise<void> {
    const rig = r.rig;
    if (!rig) return;
    const held = r.hello.held;
    const key = `${held?.r ?? ''}|${held?.l ?? ''}`;
    if (r.heldApplied === key) return;
    const cat = this.weapons?.() ?? null;
    if ((held?.r || held?.l) && !cat) {
      r.heldApplied = null;
      return;
    }
    r.heldApplied = key;
    for (const m of r.heldModels) m.node.removeFromParent();
    r.heldModels = [];
    // The kind of gun in the right hand: what a pace plays with it out of combat (`LOCO_TUNE.gunCarry`).
    const right = held?.r && cat ? cat.weapons.find((w) => w.id === held.r) : undefined;
    r.gunClass = right ? gunClassIndex(right.class) : -1;
    if (!cat) return;
    await hangHeld(held, {
      find: (id) => cat.weapons.find((w) => w.id === id),
      bone: (role) => rig.boneFor(role),
      model: (def) => cat.model(def),
      holder: (bone, def, model) => weaponHolder(rig.root, bone, def, model),
      prepare: this.prepare ?? noPrepare,
      alive: () => this.remotes.get(r.id) === r && r.rig === rig && r.heldApplied === key,
      hang: (w, bone) => {
        bone.add(w.node);
        markActor(w.node);
        r.heldModels.push(w);
      },
      warn: (id, err) => console.warn(`remote player ${r.hello.name}: their ${id} did not load`, err),
    });
  }

  /** The weapons rack came in: every peer whose weapons were waiting for it is armed. */
  refreshHeld(): void {
    for (const r of this.remotes.values()) if (r.rig && r.heldApplied === null) void this.applyHeld(r);
  }

  hello(id: number, hello: Hello): void {
    const r = this.remotes.get(id);
    if (!r) return;
    const speciesChanged = r.hello.species !== hello.species;
    r.hello = hello;
    // The colour they lit it in; a browser built before this sends none and keeps the game's own blue.
    if (typeof hello.saber === 'number') this.setSaberColor(id, hello.saber);
    // The mood they are in now, which is resent when it changes exactly as their look is. Nothing
    // is loaded, compiled or dressed for it: it is one clip the rig already has, or none.
    r.rig?.setMood(hello.mood ?? null);
    if (!speciesChanged)
      void this.applyLook(r).then(() => {
        if (!r.rig) return;
        this.onDressed?.(r.rig.root);
        void this.applyHeld(r);
      });
    // A peer in a jump that moved them to this world stays hidden until their state says the tunnel has opened.
    r.group.visible = this.shown(r);
    // Their ship's fit changed (they closed its Edit page): the picture of it is repainted or refitted in place. A
    // ship other than the one they ride now changes nothing yet; its fit applies when that ship appears.
    const rv = r.vehicle;
    if (rv && hello.ship && hello.ship.id === rv.id) void this.refitRemote(r, rv, hello.ship.fit);
    // The name over the head is written again only when it is another name, and into the label it already
    // has. Every colour or slider a peer moves sends a hello, and a label made anew each time left its
    // material in the world's material sets, which the portal renderer walks a dozen times a frame.
    if (r.label.userData.labelText !== hello.name) relabel(r.label, hello.name);
    if (speciesChanged) {
      this.dropRig(r);
      void this.dress(r);
    }
  }

  state(id: number, s: PeerState): void {
    const r = this.remotes.get(id);
    if (!r) return;
    const first = r.target.y < -900;
    // Its speed from the messages themselves, smoothed: the glide below is a sawtooth around it.
    const now = performance.now();
    if (!first) stepRelayVelocity(r.vel, s.p[0] - r.target.x, s.p[1] - r.target.y, s.p[2] - r.target.z, (now - r.heardAt) / 1000);
    r.heardAt = now;
    r.target.set(s.p[0], s.p[1], s.p[2]);
    if (first) r.group.position.copy(r.target);
    r.heading = s.h;
    r.targetQ = s.q && s.q.length === 4 ? (r.targetQ ?? new THREE.Quaternion()).set(s.q[0], s.q[1], s.q[2], s.q[3]).normalize() : null;
    r.state = STATES.has(s.s) ? s.s : 'idle';
    r.speed = s.v;
    r.saber = s.sab;
    // Where their head is looking: the byte back into an angle. A state without one leaves the head
    // where it is rather than snapping it level, since a browser built before this never sends one.
    if (s.pt !== undefined) r.headPitch = unpackPitch(s.pt);
    // Their blade out of their hand. Nothing here draws it; what hangs on a peer reads it off the view.
    const tb = s.tb;
    r.thrown = tb && tb.length === 4 && tb.every((v) => Number.isFinite(v)) ? { x: tb[0], y: tb[1], z: tb[2], spin: tb[3] } : null;
    // Their grappling hook, read into the record the view hands on: nothing here draws it (`remoteRopes.ts` does). A
    // state with none, or one this browser cannot read, clears it (`readPeerRope` does both).
    readPeerRope(s.gr, s.grf, now, r.rope);
    r.silent = 0;
    this.rideState(r, s.veh, s.in);
    // In a jump they vanish; out of it they appear where they are now, not gliding across the distance jumped.
    const jumping = s.j === 1;
    if (jumping !== r.jumping) {
      r.jumping = jumping;
      r.group.visible = this.shown(r);
      if (!jumping) {
        r.group.position.copy(r.target);
        r.vel.set(0, 0, 0);
        r.ride.first = true;
        const rv = r.vehicle;
        if (rv) {
          rv.vel.set(0, 0, 0);
          if (rv.obj) {
            rv.obj.position.copy(rv.target);
            rv.obj.quaternion.copy(rv.targetQ);
          }
        }
      }
    }
  }

  /**
   * What a peer is on: a vehicle of their own, which everyone draws, or the hull of somebody else's
   * ship, which only the player who flies it sends. One or the other, never both -- that is the
   * whole point of it. Two people crewing one ship both sending the hull had everyone else build
   * two of it in the same place, fighting for the same pixels, with two sets of lit engines and
   * both handed to the motion blur.
   */
  private rideState(r: Remote, veh: PeerVehicle | undefined, said: unknown): void {
    // Checked here as well as where the message was read: a state also arrives straight out of the
    // roster a server sends on joining, which no live message has been through, and a hull with no
    // place in it would be indexed below.
    const aboard = peerAboard(said);
    if (!aboard) {
      r.aboard = null;
      this.vehicleState(r, veh);
      return;
    }
    // In somebody else's hull: no picture of a hull of their own, whatever they may also have sent.
    this.dropVehicle(r);
    const a = (r.aboard ??= { ship: 0, target: new THREE.Vector3(), heading: 0, at: new THREE.Vector3(), turn: 0, first: true });
    if (a.ship !== aboard.ship) {
      a.ship = aboard.ship;
      a.first = true;
    }
    a.target.set(aboard.p[0], aboard.p[1], aboard.p[2]);
    a.heading = aboard.h;
    if (a.first) {
      a.at.copy(a.target);
      a.turn = a.heading;
      a.first = false;
    }
  }

  /** The vehicle a peer is on: brought in when first seen (or changed), moved along after, taken away when they are off it. */
  private vehicleState(r: Remote, veh: PeerVehicle | undefined): void {
    if (!veh) {
      this.dropVehicle(r);
      return;
    }
    if (!r.vehicle || r.vehicle.id !== veh.id) {
      this.dropVehicle(r);
      const rv: RemoteVehicle = { id: veh.id, obj: null, target: new THREE.Vector3(veh.p[0], veh.p[1], veh.p[2]), targetQ: new THREE.Quaternion(veh.q[0], veh.q[1], veh.q[2], veh.q[3]), pose: veh.pose ?? null, role: veh.role, vel: new THREE.Vector3(), heardAt: 0, reck: newReckonState(), reckoned: false, sentVel: new THREE.Vector3(), wings: null, wingsWant: veh.w === 1, wingsMoved: false, landed: veh.landed === 1, dock: null, size: null, box: null, build: null, paint: null, fit: null, busy: null, want: null, gait: null, pod: null, swing: 0, stir: 0, engineShow: null, mount: false, unseen: false, airKind: 0, airFloor: 0 };
      r.vehicle = rv;
      r.ride.first = true;
      void this.bringVehicle(r, rv);
    }
    const rv = r.vehicle;
    const now = performance.now();
    if (rv.heardAt > 0) stepRelayVelocity(rv.vel, veh.p[0] - rv.target.x, veh.p[1] - rv.target.y, veh.p[2] - rv.target.z, (now - rv.heardAt) / 1000);
    rv.heardAt = now;
    rv.target.set(veh.p[0], veh.p[1], veh.p[2]);
    rv.targetQ.set(veh.q[0], veh.q[1], veh.q[2], veh.q[3]).normalize();
    // How it is moving as its own game has it and when its place was true, judged by its age as it is heard on the
    // clock everybody shares (none shared: none believed, and the picture glides as before).
    readReckon(veh, sharedClock.where === 'shared' ? sharedClock.now() - sharedClock.lagNow() : Number.NaN, rv.reck);
    rv.sentVel.set(rv.reck.vx, rv.reck.vy, rv.reck.vz);
    rv.pose = veh.pose ?? null;
    // Seated, at a bridge's controls, or merely aboard: it can change without the hull changing (a
    // passenger takes the controls), so it is written on every message and not only on the first.
    rv.role = veh.role;
    // The pilot's wings as they send them; a peer on an older build sends none, and its wings open while it moves.
    rv.wingsWant = veh.w !== undefined ? veh.w === 1 : rv.vel.length() > 4;
    // Clamped onto another player's ship: kept in that ship's own frame, and placed from it each frame.
    if (veh.dock) {
      rv.dock ??= { to: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() };
      rv.dock.to = veh.dock.to;
      rv.dock.p.set(veh.dock.p[0], veh.dock.p[1], veh.dock.p[2]);
      rv.dock.q.set(veh.dock.q[0], veh.dock.q[1], veh.dock.q[2], veh.dock.q[3]).normalize();
    } else rv.dock = null;
    // Set down on the ground: it stands exactly where it is said to stand, and its glide is dropped.
    rv.landed = veh.landed === 1;
    if (rv.landed) {
      rv.vel.set(0, 0, 0);
      if (rv.obj) {
        rv.obj.position.copy(rv.target);
        rv.obj.quaternion.copy(rv.targetQ);
      }
    }
    if (rv.obj && rv.obj.position.y < -900) {
      rv.obj.position.copy(rv.target);
      rv.obj.quaternion.copy(rv.targetQ);
    }
  }

  private async bringVehicle(r: Remote, rv: RemoteVehicle): Promise<void> {
    try {
      this.garage ??= this.loadGarage();
      const g = await this.garage;
      const def = g.find(rv.id);
      if (!def) {
        console.warn(`remote player ${r.hello.name} rides a ${rv.id} the garage does not know`);
        return;
      }
      // Its fit, as their hello gives it (stock when the hello names another ship, or none), with the colours
      // carried whole that a server passing them on brought laid back over its paint.
      const asked = r.hello.ship?.id === def.id ? r.hello.ship.fit : null;
      const fit = def.fit ? g.resolve(def, fitFromWire(asked)) : null;
      // Prepared (and painted) before it is shown, so the first sight of it compiles nothing.
      const { holder: obj, wings, build, paint, gait, engines, pod } = await g.visualParts(def, { fit, prepare: this.prepareVehicle ?? undefined, forget: this.forget ?? undefined });
      if (r.vehicle !== rv) {
        paint?.dispose();
        disposePodHybrid(obj);
        return;
      }
      rv.gait = gait;
      rv.pod = pod ? new PeerPod(pod.rig, pod.seat) : null;
      // A creature they ride (the very test `Garage` sets `spec.animal` by): a creature to the grapple's rope, as every mount is.
      rv.mount = def.source === 'creature';
      rv.unseen = pilotUnseen(def);
      rv.airKind = rideKindOf(def);
      // The floor its kind flies from, as a hull of ours of that kind is specified (`specFor`'s own `fly.floor`): the air
      // takes a ship or a flyer of theirs to hold itself up only above it, as `aboveFloor` takes a hull of ours.
      const flies = rv.airKind === RIDE_KIND.ship ? 'ship' : rv.airKind === RIDE_KIND.flyer ? 'flyer' : null;
      rv.airFloor = flies ? (specFor(flies, def.id, def.label, def.bounds ?? { min: [-0.5, 0, -1], max: [0.5, 1, 1] }).fly?.floor ?? 0) : 0;
      rv.build = def.fit ? build : null;
      rv.paint = paint;
      rv.fit = fit;
      // How big the hull is, for anything that must judge it from outside (whether it could carry
      // another ship, and how far off it a ship it has let go of has to be). The radius is measured
      // exactly as a hull of this world measures its own (`Vehicle.radius`): half the footprint's
      // longer side. Two measures would make "50 m from the hull" mean one thing for a ship standing
      // here and another for a picture of one.
      if (def.bounds) {
        const b = def.bounds;
        const w = Math.abs(b.max[0] - b.min[0]);
        const l = Math.abs(b.max[2] - b.min[2]);
        rv.size = { label: def.label, bounds: { min: [...b.min], max: [...b.max] }, radius: Math.max(w, l) / 2 };
      }
      obj.position.copy(rv.target);
      obj.quaternion.copy(rv.targetQ);
      // A ship first seen in flight arrives with its wings where they are, not closed and opening.
      if (wings.length) wings.snap(rv.wingsWant);
      // Its box, measured after the wings are where they stand and not before: a ship first seen in
      // flight has them open, and on the fighters that fold their foils the open span is metres more
      // hull than the closed one -- metres a bolt would fly straight through. It is the picture's own
      // frame, so it holds wherever the ship goes; it is taken again when the wings settle, and again
      // after a refit. Before the picture is hidden, too: a hull whose rider is on another world is
      // not drawn, and the measure is of the drawn meshes.
      rv.box = measureBox(obj);
      obj.visible = r.group.visible;
      // A fitted ship keeps its set even while empty: a part a refit brings may carry a wing (stepping an empty set is free).
      if (wings.length || def.fit) rv.wings = wings;
      this.scene.add(obj);
      markActor(obj);
      rv.obj = obj;
      this.standEngines(rv, obj, engines);
      // A hello that came while the picture was being built: its fit now.
      const latest = r.hello.ship;
      if (latest && latest.id === rv.id && latest.fit !== asked) void this.refitRemote(r, rv, latest.fit);
    } catch (err) {
      console.warn(`remote player ${r.hello.name}: their ${rv.id} did not load`, err);
    }
  }

  /**
   * A peer's ship picture brought to a new fit in place, never rebuilt: only a repaint when no slot's look
   * changes, else the new parts staged, prepared and painted, then swapped in one step (Garage.restage).
   * Coalesced: a fit asked for while one is going waits, and only the newest is done when it ends.
   */
  private refitRemote(r: Remote, rv: RemoteVehicle, want: WireFit): Promise<void> {
    rv.want = want;
    if (rv.busy) return rv.busy;
    const run = async () => {
      while (rv.want) {
        const asked = rv.want;
        rv.want = null;
        if (r.vehicle !== rv || !rv.build || !rv.fit) return;
        this.garage ??= this.loadGarage();
        const g = await this.garage;
        const def = g.find(rv.id);
        const next = def ? g.resolve(def, fitFromWire(asked)) : null;
        if (!def?.fit || !next || fitKey(next) === fitKey(rv.fit)) continue;
        const slots = changedSlots(def.fit, rv.fit, next);
        if (!slots.length) await rv.paint?.apply(next.paint);
        else {
          // Its wings set too: a wing a new part brings opens with the pilot's, and one on a part taken down leaves it.
          const s = await g.restage(def, rv.build, rv.fit, next, rv.paint, this.prepareVehicle ?? noPrepareRoots, rv.wings ?? undefined);
          if (r.vehicle !== rv) {
            for (const p of s.parts) rv.paint?.untrack(p.node);
            return;
          }
          for (const n of rv.engineShow?.nozzles ?? []) n.object.removeFromParent();
          s.commit();
          if (rv.obj) this.standEngines(rv, rv.obj, g.nozzles.hang(rv.build.root, def, rv.wings?.list));
          // The parts changed, so the picture's own box did: measured again, and the body round it
          // is made again from the new one on the next frame.
          if (rv.obj) rv.box = measureBox(rv.obj) ?? rv.box;
        }
        if (r.vehicle !== rv) return;
        rv.fit = next;
      }
    };
    rv.busy = run()
      .catch((err) => console.warn(`remote player ${r.hello.name}: their ${rv.id} could not be refitted`, err))
      .finally(() => {
        rv.busy = null;
      });
    return rv.busy;
  }

  /** A ride's engines on its nozzles, when its picture comes in and after a refit; none, once it is dropped. */
  private standEngines(rv: RemoteVehicle, obj: THREE.Object3D, engines: MachineNozzles | null): void {
    const at = rv.engineShow ? this.engineShows.indexOf(rv.engineShow) : -1;
    if (at >= 0) this.engineShows.splice(at, 1);
    rv.engineShow = engines && showOf(obj, engines, rv.engineShow);
    if (rv.engineShow) this.engineShows.push(rv.engineShow);
  }

  private dropVehicle(r: Remote): void {
    if (!r.vehicle) return;
    if (r.vehicle.obj) this.standEngines(r.vehicle, r.vehicle.obj, null);
    if (r.vehicle.obj) {
      this.scene.remove(r.vehicle.obj);
      // A pod put together from parts made geometries of its own, which go with its picture; the pods' own cached ones stay.
      disposePodHybrid(r.vehicle.obj);
    }
    // Its paint's copies leave the world's material sets with it.
    r.vehicle.paint?.dispose();
    r.vehicle.paint = null;
    r.vehicle.want = null;
    r.vehicle.box = null;
    r.vehicle = null;
  }

  /** An emote from the relay: a dance or a sit loops, a flourish plays over the dance (which comes back after it), an empty clip ends whatever plays. */
  emote(id: number, clip: string): void {
    const r = this.remotes.get(id);
    if (!r) return;
    if (!clip) {
      r.rig?.stopOverride(0.2);
      r.dance = null;
      return;
    }
    r.rig?.play(clip, { fadeIn: 0.15, loop: loopsEmote(clip) });
    // A performance loop of either kind is what a flourish returns to. With this and loopsEmote,
    // another player playing an instrument loops and comes back from its flourishes with nothing
    // added to the wire: a performance crosses as the clip name an emote always has.
    r.dance = isDanceClip(clip) || isMusicLoop(clip) ? clip : isFlourishClip(clip) ? r.dance : null;
  }

  /**
   * A name label let go: its material out of the world's sets and its picture freed. The material itself
   * is not disposed, as it never was: that would let its program go with the last peer to leave, and the
   * next peer's name would build it again on whatever frame it was first drawn.
   */
  private dropLabel(label: THREE.Sprite): void {
    const mat = label.material as THREE.SpriteMaterial;
    this.forget?.([mat]);
    mat.map?.dispose();
  }

  remove(id: number): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.remotes.delete(id);
    this.dropVehicle(r);
    this.scene.remove(r.group);
    this.dropLabel(r.label);
    // After that, so whatever a watcher holds of them (a body in the physics, a blade) goes with them and
    // never outlives the peer or the world it was made in; and the figure once nobody reads it.
    for (const w of watchers) w.peerRemoved?.(id);
    this.dropRig(r);
  }

  update(dt: number): void {
    let anyDocked = false;
    let anyAboard = false;
    for (const r of this.remotes.values()) {
      if (r.vehicle?.obj) r.vehicle.obj.visible = r.group.visible;
      if (!r.group.visible) {
        // Away (another world, or a jump): the glide inside a hull does not run, so when they come
        // back the next message puts them where they stand rather than walking them across the cabin.
        if (r.aboard) r.aboard.first = true;
        continue;
      }
      r.silent += dt;
      // Gone quiet: the speed the messages gave fades rather than holding the blur on a still figure.
      if (r.silent > RELAY.silentSeconds) {
        const fade = Math.exp(-dt / 0.1);
        r.vel.multiplyScalar(fade);
        r.vehicle?.vel.multiplyScalar(fade);
      }
      // Glide to the last place heard, a tenth of a second's worth at a time, so the figure moves
      // smoothly between the relay's few updates a second.
      const k = 1 - Math.exp(-dt / 0.1);
      r.group.position.lerp(r.target, k);
      // The whole turn (aboard a hull, adrift, leaning on a rope: the figure is not upright in the world), else the
      // heading; a figure coming off a whole turn is eased upright as one, never stood up or mirrored in a frame.
      glidePeerTurn(r.group, r.targetQ, r.heading, k, r);
      // In somebody else's hull: the glide is taken in that hull's own frame, at the same rate as
      // every other glide, and the figure is carried onto the hull's live pose after this pass.
      const ab = r.aboard;
      if (ab) {
        anyAboard = true;
        ab.turn = easeInHull(ab.at, ab.target, ab.turn, ab.heading, dt, ABOARD_TUNE.glideSeconds);
      }
      const rv = r.vehicle;
      const seated = r.view.seated!.set(0, 0, 0);
      if (rv?.obj) {
        // Clamped onto another ship: placed from that ship's own pose after this pass, so the hull it
        // rides has been moved first whatever order the peers come in.
        if (rv.dock) {
          anyDocked = true;
          rv.reckoned = false;
        }
        // Landed, it is still: the glide would leave it creeping toward each message, and its springs' bob is not sent.
        else if (rv.landed) {
          rv.obj.position.copy(rv.target);
          rv.obj.quaternion.copy(rv.targetQ);
          rv.reckoned = false;
        } else {
          // Moving: drawn where its own game's velocity carries the last place sent by that state's age on the shared
          // clock (`src/net/peerReckon.ts`), or, with no motion to read or no clock to read it by, glided as before.
          const n = RECK_N;
          n[0] = dt;
          n[2] = this.reckonAt;
          rv.reckoned = reckonsIn(rv.reck, n);
          if (rv.reckoned) {
            // Turned in a kept quaternion and copied on once, so the picture is told it turned once.
            reckQ.copy(rv.obj.quaternion);
            reckonStepIn(rv.obj.position, reckQ, rv.reck, n);
            rv.obj.quaternion.copy(reckQ);
          } else {
            rv.obj.position.lerp(rv.target, k);
            rv.obj.quaternion.slerp(rv.targetQ, k);
          }
        }
        // The wings open and close as the pilot's do, each on its own clock (nothing moves once they have settled).
        if (rv.wings) {
          rv.wings.want = rv.wingsWant;
          const moving = rv.wings.step(dt);
          if (moving) rv.wingsMoved = true;
          else if (rv.wingsMoved) {
            // They have just stopped: the picture is a different shape from the one the body round it
            // was made from, so it is measured once more here. Not per frame -- this is the one frame
            // in a swing that the wings settle on -- and the body itself is rebuilt only when the
            // numbers really differ, which is the comparison the bodies already make.
            rv.wingsMoved = false;
            rv.box = measureBox(rv.obj) ?? rv.box;
          }
        }
        // A pod's cockpit rises into its run and sinks into its idle as the rider's own does: their figure is
        // placed where their game seated it, on that game's pod, so this picture has to stand the same way.
        // Its speed is read along the nose as that game reads its own, or a slide or a fall would play the
        // run here while the rider's game holds the idle, and the pilot would hang 4 m under the cockpit.
        const pod = rv.pod;
        const pieces = pod !== null && pod.begin(rv.obj, this.cameraAt);
        if (rv.gait) rv.gait.rises = pieces;
        if (rv.gait) stepPodPicture(rv.gait, dt, rv.reckoned ? rv.sentVel : rv.vel, rv.obj.quaternion, rv.landed);
        if (pieces) {
          pod.dt = dt;
          pod.yaw = rv.reckoned ? rv.reck.yaw : 0;
          pod.draw(rv.obj, rv.reckoned ? rv.sentVel : rv.vel, this.groundAt);
        }
        rv.swing = pieces ? PIECES_REACH : 0;
        rv.stir = pieces ? pod.rig.stirred[0] : 0;
        if (rv.engineShow) runPeerEngines(rv.engineShow, rv, dt);
        const clip = rv.role === 'ride' ? (r.rig?.currentClip ?? null) : null;
        const root = clip ? r.rig!.rootOffset(clip, rideRoot) : null;
        if (root) seated.copy(root).y -= PELVIS_STANDING * r.rig!.root.scale.y;
        // A pod's pilot sits in the cockpit drawn here, wherever its clips and its springs have it on this screen.
        if (pod && rv.role === 'ride' && !rv.dock) {
          pod.sit(r.group, root);
          r.turned = true;
          r.ride.first = true;
        }
        // The figure rides the reckoned picture in its own frame; any other picture leaves it to its glide, as before.
        else if (rv.reckoned && !rv.dock) this.rideOn(r, rv, k);
        else r.ride.first = true;
      } else r.ride.first = true;
      r.label.position.set(seated.x, NAME_OVER + seated.y, seated.z);
      const rig = r.rig;
      // In a ship nobody is to be seen in, its pilot is not.
      if (rig && r.dressed) rig.root.visible = !(rv?.unseen && rv.role === 'ride');
      // Wave 3: the drop the feet put on the figure's root last frame comes off it before anything writes the root again.
      if (rig) r.feet.undrop(rig);
      // Wave 4: and the hang's offset, the same way.
      if (rig && r.hang) r.hang.undo(rig.root);
      if (rig && r.wall) r.wall.undo(rig.root);
      if (rig && r.down) {
        // Down: the death clip holds on its last frame and nothing else is asked of the figure. The
        // head goes with it -- a body on the ground whose head goes on following its own camera is
        // exactly the doll the look is meant to avoid -- and the look itself is applied below.
        rig.update(dt);
        r.lookAllowed = false;
      } else if (rig) {
        // A flourish over, the dance goes on.
        if (r.dance && !rig.overriding) rig.play(r.dance, { fadeIn: 0.15, loop: true });
        const moving = r.silent < 0.6 && r.group.position.distanceTo(r.target) > 0.05;
        const state = (r.silent > 1.5 ? 'idle' : moving || r.state === 'idle' ? r.state : r.state) as RigState;
        // Seated the way the peer's own vehicle seats them: its riding pose's branch of the riding loop.
        if (state === 'seated') {
          const pose = rv?.pose ?? (rv ? `vehicle_${rv.id.replace(/^pv_/, '')}` : null);
          const clip = pose ? rig.variant('loop_riding', pose) : null;
          rig.prefer('seated', clip && clip !== 'loop_riding' ? clip : null);
        }
        // Floating: adrift in space or still in the water, which their state does not tell apart and the world does.
        // A name their rig has not got is stepped over, and the state's own list answers as it always did.
        else if (state === 'float') rig.prefer('float', this.adrift && !r.aboard ? MX.adrift : MX.tread);
        // In the air under the owner's rule (`ANIM_TUNE.airRule`): their state says only `air`, so the float while they
        // rise or fall slower than `fall.floatUntil` (their own game's plain jump and rope; the step off a ledge too, for
        // as long as it is slow) and the falling loop past it, read off how fast their figure is heard to fall. Under
        // 'before' the state's own list, the falling loop, as it was.
        else if (state === 'air') rig.prefer('air', ANIM_TUNE.airRule === 'owner' ? (r.vel.y > -ANIM_TUNE.fall.floatUntil ? MX.float : MX.fall) : null);
        // Treading water: their figure drawn under where it floats as this player's own is (`SwimSink`), at its depth
        // under the water this world draws there; nothing while they do anything else.
        const ss = r.swimSink;
        const treads = state === 'float' && !(this.adrift && !r.aboard);
        if (treads || ss.share > 0) {
          ss.dt = dt;
          ss.scale = rig.root.scale.y;
          ss.floatDepth = SWIM_DEPTH;
          // With no world's water handed in (a test), the body is taken to float at the surface.
          ss.depth = this.surfaceAt ? this.surfaceAt(r.group.position.x, r.group.position.z) - r.group.position.y : SWIM_DEPTH;
          ss.step(treads, ANIM_TUNE);
          rig.root.position.y = ss.now > 0 ? -ss.now : 0;
        }
        // Walking or running on foot under the speed classes: the very clip their own game plays for the way they go
        // and their class, worked out here from what they already send (`PeerLoco`): how their travel lies against the
        // heading they sent, and their speed. With a gun in hand the legs take it and the upper body keeps the gun's
        // standing pose of the same carry. Null (the classes off, a rig without the clips, any other state) is the state's own clip, as before.
        // Wave 3: the stairs under them along their travel, by this side's own rule from where their figure stands (their
        // state carries none), within the feet's reach of the camera; their legs take the stair clip there.
        const fw = this.feetWorld;
        const reach = LOCO_TUNE.ik.peerReach;
        const near = fw !== null && !rv && !r.aboard && r.group.position.distanceToSquared(this.cameraAt) <= reach * reach;
        const sa = r.stairs.at;
        sa.x = r.group.position.x;
        sa.y = r.group.position.y;
        sa.z = r.group.position.z;
        sa.vx = r.vel.x;
        sa.vz = r.vel.z;
        sa.dt = dt;
        sa.filter = PEER_FEET_FILTER;
        sa.reads = near && moving && !OFF_FEET.has(state) && state !== 'crouchWalk' && state !== 'crouchWalkBack' && state !== 'kneel';
        // The stairs wave: the stairs measured too where the hips or the step read them.
        sa.measure = LOCO_TUNE.ik.hips === 'steady' || LOCO_TUNE.stairs.stepRule === 'stairs';
        if (fw) r.stairs.step(fw, LOCO_TUNE.stairs);
        PEER_IN.stairs = near ? r.stairs.way : 0;
        // And their own distance along them since last frame, as their figure is drawn here.
        stairFrameOf(r, PEER_IN);
        // Wave 2b: their gait out of their hello, their health where their game sends it (the walk hurt under the
        // tune's share), and their figure's scale.
        PEER_IN.gait = gaitIndex(r.hello.gait);
        PEER_IN.hpShare = r.hp / r.maxHp;
        PEER_IN.scale = rig.root.scale.y;
        PEER_IN.vx = r.vel.x;
        PEER_IN.vz = r.vel.z;
        PEER_IN.heading = r.heading;
        PEER_IN.speed = r.speed;
        PEER_IN.dt = dt;
        let legs = r.loco.resolve(LOCO_TUNE, rig, state, PEER_IN);
        // A gun in hand and none up (their state the relaxed carry): what this player's own `gunCarry` has its kind play.
        // 'original' is the state's own carry walk or run on the whole body (their figure is turned the way it runs, as
        // their own game turns it), so the table's legs are let go; 'full' the table's clip with no upper body.
        const relaxedGun = legs !== null && peerCarryState(state) === 'gunIdle' ? carryOf(LOCO_TUNE, r.gunClass) : -1;
        if (relaxedGun === CARRY_ORIGINAL) legs = null;
        if (r.locoState && (!legs || r.locoState !== state)) {
          // Let go of, the state picks its own clip again there and then, even where the state itself stays as it was.
          rig.prefer(r.locoState, null, true);
          r.locoState = null;
        }
        // A pistol's own carry walk and run for a pistol's 'original' (the state's own list has the rifle's first), taken
        // off again once their gun is no pistol or the choice for a pistol is another (`PeerPistolCarry`).
        r.pistolCarry.step(rig, LOCO_TUNE, state, r.gunClass, relaxedGun);
        if (isWallState(state)) {
          // Wave 4, item B: on a wall, the climb's clip at the rate its state's speed asks (so its planted hands stay put
          // on the face), held still where it is; the clip they held still on is the one they last moved with.
          if (state === 'wallStill' && r.wall) rig.prefer('wallStill', wallClipName(r.wall.wall.rigClip || wallClipOf(state)));
          // Climbing II, item 6: sideways the clip their state plays (the braced shimmy under `climb.wallSide` 'shimmy').
          else if (state === 'wallLeft' || state === 'wallRight') rig.prefer(state, WALL_CLIP_NAMES[wallClipOf(state)]);
          PEER_WALL.rate = wallRateOf(state, figureScaleOf(rig));
          PEER_WALL.fade = CLIMB_TUNE.ease;
          rig.setState(state, 0, null, PEER_WALL);
        } else if (legs && !rv) {
          let upper: string | null = null;
          const carry = peerCarryState(state);
          if (carry) {
            // The gun's standing pose of the same carry (relaxed, ready or aimed), as they stand when they stop:
            // found once a rig and carry.
            if (r.carryRig !== rig || r.carryState !== carry) {
              r.carryRig = rig;
              r.carryState = carry;
              r.carryClip = rig.tableClip(carry);
            }
            // With the tune's 'full' for their kind of gun out of combat, the table's clip has the whole body.
            upper = relaxedGun === CARRY_FULL ? null : r.carryClip;
          }
          rig.prefer(state, legs.clip);
          r.locoState = state;
          PEER_LEGS.rate = r.loco.rate;
          PEER_LEGS.fade = LOCO_TUNE.fade.loco;
          rig.setState(state, r.speed, upper, PEER_LEGS);
          // The stairs wave: a stair cycle just taken on starts where its next footfall lands on a tread.
          if (r.loco.snap === r.loco.snap) rig.setTime(legs.clip, r.loco.snap);
        } else {
          // Without the classes' legs (a rig with no imported clips, the classes off here) a figure sent `walk` or
          // `run` while it goes backward plays its own back-pedal, when it has one, rather than a run forward.
          const back = legs ? null : peerBackState(state, r.loco.rel);
          const shown = back && rig.hasState(back) ? back : state;
          rig.setState(rig.hasState(shown) ? shown : 'idle', r.speed);
        }
        rig.update(dt);
        // Whether their head may look at all. It goes still under anything the clip is posing the
        // head through -- an emote, a dance, a swing that rides the upper body, a death clip -- and,
        // unless the switch says otherwise, while they are on something they ride: seated on a mount
        // or in a cockpit, and at a bridge's controls too, which their state does not say but the
        // role on the hull they sent does. The look itself is applied after the placement passes.
        const riding = state === 'seated' || rv?.role === 'pilot';
        r.lookAllowed = !rig.overriding && (!riding || LOOK.ride > 0);
      }
    }
    if (anyDocked) this.placeDocked();
    // After the clamped pictures, never before: the hull a passenger stands in may itself be
    // clamped onto another, and its own pose is only right once that pass has put it there.
    if (anyAboard) this.placeAboard();
    // Their heads, after both placement passes and never inside the one above: the turn is built
    // about the body's own up axis, taken from the figure's live world pose, and a peer standing in
    // a banking hull read before those passes would have their head turned about last frame's axis.
    // Nothing here moves a figure, so it may safely be the last thing done to the bones.
    for (const r of this.remotes.values()) {
      const rig = r.rig;
      if (!rig || !r.group.visible) continue;
      // The tilt alone, because the figure is already turned by their heading and the head's turn is
      // measured from the chest. A peer's rig is never given a torso twist, so there is nothing to
      // take off; down, their head is level and eases there like everything else.
      rig.lookToward(0, r.down ? 0 : r.headPitch, dt, r.lookAllowed);
    }
    // Wave 3: their feet on this world's ground, after every placement pass, within `ik.peerReach` of the camera and
    // standing on their feet (never down, riding, in somebody's hull, in the air, swimming, seated, lying or in a
    // whole-body special move of Jedi Academy's). Nothing is cast while none is placed or easing out.
    const fw = this.feetWorld;
    const reach = LOCO_TUNE.ik.peerReach;
    for (const r of this.remotes.values()) {
      const rig = r.rig;
      if (!rig || !r.group.visible) continue;
      const fi = r.feet.in;
      fi.on = fw !== null && !r.down && !r.vehicle && !r.aboard && !OFF_FEET.has(r.state) && !(rig.overridingJka && !rig.overridingUpperOnly) && r.group.position.distanceToSquared(this.cameraAt) <= reach * reach;
      if (!(fi.on && LOCO_TUNE.ik.rule === 'placed') && r.feet.weight === 0 && r.feet.drop === 0) continue;
      r.group.updateMatrixWorld(true);
      fi.dt = dt;
      fi.stairClip = isStairPick(r.loco.pick);
      fi.px = r.group.position.x;
      fi.py = r.group.position.y;
      fi.pz = r.group.position.z;
      fi.heading = yawOf(r.group.quaternion);
      fi.filter = PEER_FEET_FILTER;
      // The stairs wave: the stairs this side measured under them, and their step's stride and clearance.
      fi.stride = r.loco.stepFacts !== null ? r.loco.step.stride : 1;
      fi.clear = r.loco.stepFacts !== null ? LOCO_TUNE.stairs.clear : 0;
      fi.pin = (r.loco.stepFacts !== null || r.loco.stairEnd.pins) && LOCO_TUNE.stairs.pin === 'sole';
      stairFeetOf(r.stairs, fi);
      fi.pivotL = r.loco.stepFacts !== null ? r.loco.step.pivotL : 0;
      fi.pivotR = r.loco.stepFacts !== null ? r.loco.step.pivotR : 0;
      r.feet.step(rig, fw, null);
    }
    // Wave 4: hanging from a ledge, their clip lined up against their body as their own game lines it up, and within
    // `ik.peerReach` of the camera their hands on a lip found here in front of where they hang and their feet on the wall
    // while braced (`PeerHang`). Nothing is made for a figure never seen hanging.
    for (const r of this.remotes.values()) {
      const rig = r.rig;
      if (!rig || !r.group.visible) continue;
      const hanging = !r.down && !r.vehicle && isHangState(r.state);
      if (!hanging && !r.hang) continue;
      if (!r.hang) r.hang = new PeerHang(makeFootRay, makeHangCapsule, limbsOf(r));
      r.group.updateMatrixWorld(true);
      const near = r.group.position.distanceToSquared(this.cameraAt) <= reach * reach;
      const hq = peerHangIn;
      hq.state = hanging ? r.state : '';
      hq.x = r.group.position.x;
      hq.y = r.group.position.y;
      hq.z = r.group.position.z;
      hq.heading = yawOf(r.group.quaternion);
      hq.scale = figureScaleOf(rig);
      hq.filter = PEER_FEET_FILTER;
      hq.near = near;
      hq.dt = dt;
      r.hang.step(rig, fw as unknown as never, hq);
    }
    // Wave 4, item B: on a wall, their figure leant into a face found here in front of it and lined up on it as their own
    // game lines it up, and within `ik.peerReach` its hands and feet on the face (`PeerWall`); off the wall and within
    // reach, their hands bracing by this side's own rule over their figure (`HandBrace`). Nothing is made for a figure
    // never seen on a wall, and nothing is felt for while they stand still or the rule is 'before'.
    for (const r of this.remotes.values()) {
      const rig = r.rig;
      if (!rig || !r.group.visible) continue;
      const climbing = !r.down && !r.vehicle && isWallState(r.state);
      const near = r.group.position.distanceToSquared(this.cameraAt) <= reach * reach;
      if (climbing || r.wall) {
        if (!r.wall) r.wall = new PeerWall(makeFootRay, makeHangCapsule, limbsOf(r));
        r.group.updateMatrixWorld(true);
        const hq = peerHangIn;
        hq.state = climbing ? r.state : '';
        hq.x = r.group.position.x;
        hq.y = r.group.position.y;
        hq.z = r.group.position.z;
        hq.heading = yawOf(r.group.quaternion);
        hq.scale = figureScaleOf(rig);
        hq.filter = PEER_FEET_FILTER;
        hq.near = near;
        hq.dt = dt;
        r.wall.step(rig, fw as unknown as never, hq);
      }
      // The bracing: on its feet, within reach, its hands not on a lip or a face.
      const busyHands = r.down || !!r.vehicle || climbing || isHangState(r.state) || OFF_FEET.has(r.state) || PEER_FIGHTING.has(r.state) || rig.overriding || r.state === 'kneel';
      if (!r.brace && (busyHands || !near || CLIMB_TUNE.brace.rule !== 'on' || !fw)) continue;
      if (!r.brace) r.brace = new HandBrace(makeBraceRay);
      const B = r.brace;
      const bi = peerBraceIn;
      bi.dt = dt;
      bi.x = r.group.position.x;
      bi.y = r.group.position.y;
      bi.z = r.group.position.z;
      bi.heading = yawOf(r.group.quaternion);
      bi.scale = figureScaleOf(rig);
      bi.filter = PEER_FEET_FILTER;
      bi.vx = r.vel.x;
      bi.vy = r.vel.y;
      bi.vz = r.vel.z;
      bi.moveX = 0;
      bi.moveZ = 0;
      // What their hands hold (a gun of two hands takes both), and their rope the left.
      let freeL = r.rope.kind < 0;
      let freeR = true;
      for (let k = 0; k < r.heldModels.length; k++) {
        const m = r.heldModels[k];
        if (m.hand === 'right') freeR = false;
        else freeL = false;
        const c = m.def.class;
        if (c === 'carbine' || c === 'rifle' || c === 'heavy') freeL = false;
      }
      bi.freeL = freeL;
      bi.freeR = freeR;
      bi.busy = busyHands || !near;
      bi.onFeet = true;
      bi.space = false;
      // The crowd round them: this player and the other figures (the world's own people are this player's to brace on).
      const crowd = peerCrowd;
      crowd.count = 0;
      if (!bi.busy && CLIMB_TUNE.brace.people === 'on') {
        const cr = (CLIMB_TUNE.brace.reach + 0.6) * bi.scale + 1;
        for (const o of this.remotes.values()) {
          if (o === r || !o.group.visible || o.down) continue;
          crowd.add(bi.x, bi.z, o.group.position.x, o.group.position.z, o.group.position.y, o.group.position.y + 1.8, 0.35, cr);
        }
        const pp = this.playerAt;
        if (this.playerKnown) crowd.add(bi.x, bi.z, pp.x, pp.z, pp.y, pp.y + 1.8, 0.35, cr);
      }
      B.step(fw as unknown as never, bi, crowd);
      const lp = limbsOf(r);
      if (!B.busy) {
        if (lp.busy && !climbing && !isHangState(r.state)) lp.reset();
        continue;
      }
      r.group.updateMatrixWorld(true);
      B.apply(lp);
      lp.filter = PEER_FEET_FILTER;
      lp.place(rig, fw as unknown as never, null);
    }
    // Last of all: every figure and every picture is now where it is drawn this frame, which is
    // where a body of theirs belongs. A watcher told any sooner would follow a pose that the
    // clamped and the aboard passes were about to move.
    if (watchers.length) {
      for (const r of this.remotes.values()) {
        const v = this.viewOf(r);
        for (const w of watchers) w.peerMoved?.(v);
      }
    }
  }

  /**
   * Every peer standing in somebody else's hull, put where that hull puts them: the hull's live
   * pose times where the messages say they stand in it. It runs after every picture has been moved
   * (and after the clamped ones have been placed on the hulls they ride), so the order the peers
   * come in never matters. The hull may be the ship this player is on, which is no peer's picture:
   * `carrierPose` answers for that, exactly as it does for a clamp. Nothing is allocated.
   */
  private placeAboard(): void {
    for (const r of this.remotes.values()) {
      const a = r.aboard;
      if (!a || !r.group.visible) continue;
      // The hull is not here to put them in -- they are on another world, the player who flies it
      // has gone, its picture has not come in yet, or it is not shown itself (away, or in a jump,
      // where its pose is the last one heard before it went). The figure keeps the glide through
      // the world its own `p` gave it, which is what any other peer gets and is today's behaviour.
      if (!this.carrierShown(a.ship) || !this.carrierAt(a.ship, dockPos, dockQuat)) continue;
      placeInHull(dockPos, dockQuat, a.at, a.turn, r.group.position, aboardTurn);
      r.group.quaternion.copy(aboardTurn);
    }
  }

  /**
   * A figure on a reckoned ride put where that ride puts it: its place and turn in the ride's own frame, worked out
   * from the one state both came in (the figure's place and the ride's, so the difference is the seat; the figure's
   * whole turn, or its heading against the ride's), eased toward each state's at the glide's own rate so a walker aboard
   * their own hull does not step ten times a second, and carried onto the picture as it now stands. A heading-only
   * figure stays upright, turned as far round from the picture's heading as it was from the ride's in the state.
   * Nothing is allocated.
   */
  private rideOn(r: Remote, rv: RemoteVehicle, k: number): void {
    const ride = r.ride;
    const obj = rv.obj!;
    rideInv.copy(rv.targetQ).invert();
    rideLocal.copy(r.target).sub(rv.target).applyQuaternion(rideInv);
    if (ride.first) ride.at.copy(rideLocal);
    else ride.at.lerp(rideLocal, k);
    r.group.position.copy(ride.at).applyQuaternion(obj.quaternion).add(obj.position);
    if (r.targetQ) {
      rideRel.copy(rideInv).multiply(r.targetQ);
      if (ride.first) ride.q.copy(rideRel);
      else ride.q.slerp(rideRel, k);
      rideTurn.copy(obj.quaternion).multiply(ride.q);
      r.group.quaternion.copy(rideTurn);
      r.turned = true;
    } else {
      let rel = r.heading - yawOf(rv.targetQ);
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (ride.first) ride.yaw = rel;
      else {
        let d = rel - ride.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        ride.yaw += d * k;
      }
      r.group.rotation.set(0, yawOf(obj.quaternion) + ride.yaw, 0);
      r.turned = false;
    }
    ride.first = false;
  }

  /**
   * Whether the hull of that relay id is one to stand somebody in this frame. The game's own hull
   * always is (it is here, being flown); a peer's only while that peer is shown, since a picture
   * that is away or in a jump keeps the last pose it was heard at and would hold a passenger
   * visible inside a hull nobody can see.
   */
  private carrierShown(to: number): boolean {
    const c = this.remotes.get(to);
    return !c || c.group.visible;
  }

  /**
   * Whose hull an object of the scene stands in: the relay id of the peer whose picture of a ship
   * it is or hangs under, and 0 when it is nobody's -- this player's own ship, or a hull no peer
   * sends. It is what tells a passenger to send `in` rather than a copy of the hull.
   *
   * Nothing answers anything but 0 yet: a hull somebody else flies is not a place you can stand in
   * here (src/space/docking.ts refuses a crossing into one, in those words), and making one is work
   * still to come. When a boardable room is hung on the peer's own picture -- which it must be,
   * since the picture is the only thing carrying the hull's pose off the wire -- this answers on
   * its own with nothing more to wire up.
   *
   * Called once per state sent, ten times a second at most, never in a frame; it allocates nothing.
   */
  hullCarrier(node: THREE.Object3D | null | undefined): number {
    // Forced by the knob, for trying the whole path with two browsers before a friend's hull is a
    // place you can board. It holds only while that player is really here, so a line that dropped,
    // a travel or a reconnect (where a server hands out its ids afresh) lets go of it by itself
    // rather than leaving this browser claiming to be inside somebody who is no longer there.
    if (ABOARD_TUNE.carrier > 0) return this.remotes.has(ABOARD_TUNE.carrier) ? ABOARD_TUNE.carrier : 0;
    for (let o: THREE.Object3D | null = node ?? null; o; o = o.parent) {
      for (const r of this.remotes.values()) if (r.vehicle?.obj === o) return r.id;
    }
    return 0;
  }

  /**
   * Every picture clamped onto another ship, put where the hull it rides puts it: the carrier's pose
   * times the pose the relay gave, so it sits still on the hull rather than gliding about on it. It
   * runs after every picture has been moved, so the order the peers come in never matters. The carrier
   * may be the ship this player is on, which is no peer's picture: `carrierPose` answers for that.
   * Nothing is allocated; a picture whose carrier is not here is left where it was.
   */
  private placeDocked(): void {
    for (const r of this.remotes.values()) {
      const rv = r.vehicle;
      if (!rv?.obj || !rv.dock || !r.group.visible) continue;
      // The hull it rides is not here (they are on another world, or their picture has not come in):
      // it is put where the relay says it is in the world, which is what any other ship would get.
      if (!this.carrierAt(rv.dock.to, dockPos, dockQuat)) {
        rv.obj.position.copy(rv.target);
        rv.obj.quaternion.copy(rv.targetQ);
      } else {
        rv.obj.quaternion.copy(dockQuat).multiply(rv.dock.q);
        rv.obj.position.copy(rv.dock.p).applyQuaternion(dockQuat).add(dockPos);
      }
      // The figure rides the same snap. Its own glide is a tenth of a second behind the messages, and
      // the hull it is sitting in is now placed exactly, so left to itself the pilot swims out of their
      // own cockpit at speed: it is put where it stands in the hull's frame (its offset from where the
      // relay says the hull is), carried onto where the hull has just been put.
      dockOff.copy(r.target).sub(rv.target);
      dockInv.copy(rv.targetQ).invert();
      r.group.position.copy(dockOff).applyQuaternion(dockInv).applyQuaternion(rv.obj.quaternion).add(rv.obj.position);
      if (r.targetQ) r.group.quaternion.copy(rv.obj.quaternion).multiply(dockInv.multiply(r.targetQ));
    }
  }

  /**
   * Where the vehicle of the player with this relay id stands here, for a point of a peer's grappling rope that rides it
   * (`grf`): `carrierAt` restricted to a player who is shown. On that player's own browser it is their real vehicle
   * (`carrierPose`), everywhere else this browser's picture of it -- which is where each browser draws the hull, so the
   * rope's end stays on it. False when it is not here to put a point on; the point is then drawn as the world place sent.
   */
  framePose(id: number, pos: THREE.Vector3, quat: THREE.Quaternion): boolean {
    return id > 0 && this.carrierShown(id) && this.carrierAt(id, pos, quat);
  }

  /** Where the ship of the player with this relay id stands: the game's own answer first, then the peers' pictures. */
  private carrierAt(to: number, pos: THREE.Vector3, quat: THREE.Quaternion): boolean {
    if (this.carrierPose?.(to, pos, quat)) return true;
    const carrier = this.remotes.get(to)?.vehicle;
    if (!carrier?.obj) return false;
    pos.copy(carrier.obj.position);
    quat.copy(carrier.obj.quaternion);
    return true;
  }

  // --- what a clamp needs of the peers (src/space/docking.ts's ClampPeers) --------------------------

  /** Every peer here who is on a ship whose picture is in, filled into `out` (cleared first). */
  shipPeers(out: number[]): number[] {
    out.length = 0;
    for (const r of this.remotes.values()) if (r.group.visible && r.vehicle?.obj && r.vehicle.size) out.push(r.id);
    return out;
  }

  /** The pose and velocity of the ship that peer is on (the velocity they sent while the picture is reckoned); false when they are on none, or are elsewhere. */
  vehiclePose(id: number, pos: THREE.Vector3, quat: THREE.Quaternion, vel: THREE.Vector3): boolean {
    const r = this.remotes.get(id);
    const rv = r?.vehicle;
    if (!r?.group.visible || !rv?.obj) return false;
    pos.copy(rv.obj.position);
    quat.copy(rv.obj.quaternion);
    vel.copy(rv.reckoned ? rv.sentVel : rv.vel);
    return true;
  }

  /**
   * Every shown peer's ride picture within `reach` of a point (3D), into a kept list (`out.n` of them, their places in
   * `out.x`/`y`/`z`, at most as many as the lists hold): what a racing hull nudges its turn away from
   * (`RaceDrive.near`). A ride clamped onto another ship is left out. Nothing is allocated.
   */
  nearPictures(at: { x: number; y: number; z: number }, reach: number, out: { n: number; x: Float64Array; y: Float64Array; z: Float64Array }): number {
    out.n = 0;
    const most = out.x.length;
    const r2 = reach * reach;
    for (const r of this.remotes.values()) {
      if (out.n >= most) break;
      const rv = r.vehicle;
      if (!r.group.visible || !rv?.obj || rv.dock) continue;
      const p = rv.obj.position;
      const dx = p.x - at.x;
      const dy = p.y - at.y;
      const dz = p.z - at.z;
      if (dx * dx + dy * dy + dz * dz > r2) continue;
      out.x[out.n] = p.x;
      out.y[out.n] = p.y;
      out.z[out.n] = p.z;
      out.n++;
    }
    return out.n;
  }

  /**
   * Every shown peer's ride within `reach` of a point (flat) into the moving air's kept record (`nearRides.ts`, the
   * volumetrics' sixth wave): each ride's place, the velocity its game sent while the picture is reckoned (else the
   * glide's, as `vehiclePose` reads it), its turn, its kind, whether it is driven or set down, its box, its key. A ride
   * clamped onto another ship is left out, as `nearPictures` leaves it. Nothing is allocated.
   */
  nearRides(at: { x: number; z: number }, reach: number, out: NearRides): number {
    out.atX = at.x;
    out.atZ = at.z;
    out.reach = reach;
    return nearRidesIn(this.remotes, out);
  }

  /** `nearRides` about the place and reach the record already holds (the frame's: no number handed across a call). */
  nearRidesKept(out: NearRides): number {
    return nearRidesIn(this.remotes, out);
  }

  /**
   * Every peer's ride and how its picture is drawn, for `__debug.reckon()`: reckoned or glided and why, the state's age
   * on the shared clock, where the picture is, where the last state was sent from and where its motion carries it now.
   * It allocates freely and never runs in a frame.
   */
  reckonDebug(): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    const now = this.reckonAt;
    const r2 = (n: number) => Number(n.toFixed(2));
    for (const r of this.remotes.values()) {
      const rv = r.vehicle;
      if (!rv) continue;
      const s = rv.reck;
      const age = s.has && Number.isFinite(now) ? (now - s.at) / 1000 : Number.NaN;
      const carry = Number.isFinite(age) ? Math.min(age, RECKON_TUNE.most) : 0;
      const why = rv.dock ? 'clamped onto a ship: drawn on it' : rv.landed ? 'landed: stood where it is said to be' : rv.reckoned ? 'reckoned' : !RECKON_TUNE.on ? 'reckoning switched off: glided' : !s.has ? 'its state carries no motion (a relay before veh 2): glided' : !Number.isFinite(now) ? 'no clock shared: glided' : !s.ok ? 'its age when heard was past what a clock that agrees could give: glided' : 'glided';
      out.push({
        id: r.id,
        name: r.hello.name,
        ride: rv.id,
        shown: r.group.visible,
        drawn: why,
        age: Number.isFinite(age) ? Number(age.toFixed(3)) : null,
        picture: rv.obj ? rv.obj.position.toArray().map(r2) : null,
        sent: rv.target.toArray().map(r2),
        carried: s.has ? [r2(s.px + s.vx * carry), r2(s.py + s.vy * carry), r2(s.pz + s.vz * carry)] : null,
        pictureToCarried: rv.obj && s.has ? r2(Math.hypot(rv.obj.position.x - (s.px + s.vx * carry), rv.obj.position.y - (s.py + s.vy * carry), rv.obj.position.z - (s.pz + s.vz * carry))) : null,
        velocity: s.has ? [r2(s.vx), r2(s.vy), r2(s.vz)] : null,
        speed: s.has ? r2(Math.hypot(s.vx, s.vy, s.vz)) : r2(rv.vel.length()),
        yaw: s.has ? Number(s.yaw.toFixed(3)) : null,
      });
    }
    return out;
  }

  /**
   * Other players' pods put together from parts, for the console (`__debug.pods()`): whose, the id their ride came on, and
   * its picture's meshes (all of them, and those wearing geometries the hybrid made of its own); null meshes before the
   * picture is in.
   */
  podPictures(): { id: number; name: string; ride: string; meshes: number | null; own: number | null }[] {
    const out: { id: number; name: string; ride: string; meshes: number | null; own: number | null }[] = [];
    for (const r of this.remotes.values()) {
      const rv = r.vehicle;
      if (!rv || !parseHybridId(rv.id)) continue;
      let meshes = 0;
      let own = 0;
      rv.obj?.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        meshes++;
        if (m.geometry?.userData?.podHybrid === true) own++;
      });
      out.push({ id: r.id, name: r.hello.name, ride: rv.id, meshes: rv.obj ? meshes : null, own: rv.obj ? own : null });
    }
    return out;
  }

  /** That ship's name, box and bounding radius; null before its picture is in. */
  vehicleOf(id: number): { label: string; bounds: { min: number[]; max: number[] }; radius: number } | null {
    return this.remotes.get(id)?.vehicle?.size ?? null;
  }

  /** What to call the player, for the rows. */
  /**
   * Where a peer's figure is being drawn this frame, for a label that has to hang over their head.
   * It is not where their last message put them: the figure glides toward that point between
   * messages, and one riding in somebody else's hull is placed from the carrier's own live pose, so
   * a label hung on the message's place swims off the head and snaps back ten times a second.
   */
  peerAnchor(id: number, out: { x: number; y: number; z: number }): boolean {
    const r = this.remotes.get(id);
    if (!r || !r.group.visible) return false;
    out.x = r.group.position.x;
    out.y = r.group.position.y;
    out.z = r.group.position.z;
    return true;
  }

  peerName(id: number): string {
    return this.remotes.get(id)?.hello.name ?? 'someone';
  }

  /** The peers and what they ride, for the motion blur, with the relay's velocity: their glide between messages is not their speed. */
  collectMovers(out: FxMoverList): void {
    for (const r of this.remotes.values()) {
      if (!r.group.visible) continue;
      // A reckoned ride moves at the velocity its own game sent, and so does the figure on it.
      const rv = r.vehicle;
      const reckoned = !!rv?.obj && rv.reckoned;
      out.add(r.group, false, 'remote', reckoned ? rv!.sentVel : r.vel);
      // Added to the scene root, not under the figure.
      if (rv?.obj) out.add(rv.obj, false, 'remoteVehicle', reckoned ? rv.sentVel : rv.vel);
    }
  }

  /**
   * The peers as movers for the sun's cascade holds (`shadowCadence.ts`), shaped like `collectMovers`: each shown peer's
   * figure (so a friend swinging on a rope at 35 m/s counts) and the picture of their ride, by where they are drawn.
   * `forEach` with a kept callback, so not even an iterator is made.
   */
  shadowMovers(out: ShadowMovers): void {
    this.moverOut = out;
    this.remotes.forEach(this.moverOf);
    this.moverOut = null;
  }

  private moverOut: ShadowMovers | null = null;
  private readonly moverOf = (r: Remote): void => {
    if (this.moverOut) listPeerMover(this.moverOut, r);
  };

  dispose(): void {
    for (const id of [...this.remotes.keys()]) this.remove(id);
    // The knob's one reference to this, let go with it: it is a strong hold on every peer's group,
    // rig, label and ship picture, and through them on the scene.
    if (thePeers === this) thePeers = null;
  }
}

/** Scratch for placing a clamped picture, and its rider, on the hull it rides; nothing is allocated per frame. */
const dockPos = new THREE.Vector3();
const dockQuat = new THREE.Quaternion();
const dockOff = new THREE.Vector3();
const dockInv = new THREE.Quaternion();
/**
 * The same, for a passenger's turn inside the hull they stand in. It is written field by field and
 * copied onto the figure, so the quaternion that tells the figure it turned is told once.
 */
const aboardTurn = new THREE.Quaternion();
/** The knob's own, so reading a report between frames cannot tread on the scratch a frame is using. */
const reportPos = new THREE.Vector3();
const reportQuat = new THREE.Quaternion();
/** The hull a passenger stands in, as a matrix, for anything of theirs that lives in that frame. */
const hullMatrix = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);
/** The reckoning's numbers for one picture (the frame's seconds, the state's age, the frame's moment) and its turn, kept. */
const RECK_N = new Float64Array(3);
const reckQ = new THREE.Quaternion();
/** The record a view hands on for a peer riding nothing: no motion, never written. */
const NO_RECKON = newReckonState();
/** Scratch for a figure riding a reckoned picture. */
const rideInv = new THREE.Quaternion();
const rideRoot = new THREE.Vector3();
/** How high a name stands over the figure's feet, and how high the pelvis of one that stands is (m, at a scale of 1). */
const NAME_OVER = 2.15;
const PELVIS_STANDING = 1;
const rideLocal = new THREE.Vector3();
const rideRel = new THREE.Quaternion();
const rideTurn = new THREE.Quaternion();

/**
 * The invented numbers of standing in somebody else's hull, both live through `__aboard()`.
 *
 * `carrier` is a test override and is 0 in play. It is here because a hull somebody else flies is
 * not yet a place you can stand in, so without it there is no way at all to try this end to end
 * with two browsers: set to another player's relay id, this browser reports the hull it is really
 * standing in as that player's, stops sending a copy of it, and is drawn inside their ship. It
 * changes nothing about what is checked, sent or placed -- only the answer to "whose hull is this".
 */
export const ABOARD_TUNE = {
  /** Invented, and a test override only: 0 is off, and is what every reading of it is in play. */
  carrier: 0,
  /** Invented: the same tenth of a second every other glide here uses, so a passenger moves no differently from anyone else. */
  glideSeconds: 0.1,
};

/** The one set of peers, so the knob can report them; set when the game builds it, let go on dispose. */
let thePeers: RemotePlayers | null = null;

// The peers' bodies listen like anything else: made when a peer is first drawn, moved with the
// picture, taken down when they go. It is registered here, once for the page, so that nothing in
// the game has to be wired up for another player to become something a bolt can stop against.
watchPeers(peerBodies());

/**
 * The live knob, on the window as `__aboard()`: what this browser last said about the hull it
 * stands in, which peers say they stand in somebody's hull and whether that hull is here to put
 * them in, and the two numbers above. Reading it costs nothing and it never runs in a frame.
 */
export function aboardKnob(opts?: { carrier?: number; glideSeconds?: number }): Record<string, unknown> {
  if (opts) {
    if (opts.carrier !== undefined && Number.isFinite(opts.carrier)) ABOARD_TUNE.carrier = Math.max(0, Math.round(opts.carrier));
    if (opts.glideSeconds !== undefined && Number.isFinite(opts.glideSeconds)) ABOARD_TUNE.glideSeconds = Math.max(MIN_GLIDE_SECONDS, opts.glideSeconds);
  }
  return { ...(thePeers ? thePeers.aboardDebug() : { sending: 'veh', sent: null, peers: [] }), tune: { ...ABOARD_TUNE } };
}

// Reachable wherever there is a console: this has no panel of its own, and a browser driven by a
// script is hidden, so the only way to see what it decided is to ask it in numbers.
(globalThis as unknown as { __aboard?: typeof aboardKnob }).__aboard = aboardKnob;

/** No preparation to wait for (the game has not given one). */
const noPrepare = (): Promise<void> => Promise.resolve();
const noPrepareRoots = (_roots: THREE.Object3D[]): Promise<void> => Promise.resolve();

/**
 * A name drawn onto a label's canvas, over whatever was there: the palette's dark at the 0.55 its plate always had, and
 * the name in `ink` (the interface rewrite's second wave, item 11: they were a black and a pale blue of their own). A
 * colour theme switched draws every live label again (`RemotePlayers.relabelAll`).
 */
function drawLabel(canvas: HTMLCanvasElement, name: string): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = colourOf(COL.void);
  const w = Math.min(250, ctx.measureText(name).width + 24);
  ctx.beginPath();
  ctx.roundRect(128 - w / 2, 12, w, 40, 8);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = colourOf(COL.ink);
  ctx.fillText(name, 128, 33);
}

/** A name over the head: text on a small canvas, as a sprite that faces the camera. */
function makeLabel(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  drawLabel(canvas, name);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  sprite.scale.set(1.6, 0.4, 1);
  sprite.renderOrder = 10;
  // The words it was made for, so a hello with the same name keeps it.
  sprite.userData.labelText = name;
  return sprite;
}

/** Another name on a label already made: its canvas drawn again and uploaded, with no new material or texture. */
function relabel(sprite: THREE.Sprite, name: string): void {
  const tex = (sprite.material as THREE.SpriteMaterial).map as THREE.CanvasTexture | null;
  const canvas = tex?.image as HTMLCanvasElement | undefined;
  if (!tex || !canvas) return;
  drawLabel(canvas, name);
  tex.needsUpdate = true;
  sprite.userData.labelText = name;
}
