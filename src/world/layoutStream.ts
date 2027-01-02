// Streams a planet's world-snapshot objects around the player: the layout is bucketed into
// 256 m regions, each region loads its models and instances in size tiers (big buildings from
// far away, small props up close), and exact trimesh collision follows the player.

import * as THREE from 'three';
import { packIdOfRoot, relativeRoot } from './packPath.ts';
import { cleanTrimesh, RAPIER as R, STILL, TRIMESH_FLAGS, type Physics } from '../core/physics.ts';
import { splitTrimesh } from './trimeshPieces.ts';
import { shellOfFile } from '../vehicles/hullShapes.ts';
import { HUGE_RADIUS, type Shell } from '../vehicles/hullWrap.ts';
import { forgetShell, leftToShell, standShell } from '../vehicles/shells.ts';
import type { AssetPack, Layout, LoadedModel, PackEffect, PackModelDef, Primitive } from './assetPack';
import { CHUNK_SIZE } from './terrain.ts';
import type { Exclusion } from './props';
import { ACTOR_LAYER, INTERIOR_LAYER, crossing } from './portalRender.ts';
import { INTERIOR_LEAD, PORTAL_RANGE, interiorBuildRange, interiorBuildRangeMax, isQuarantined, markNarrowRoot } from './portalVis.ts';
import { FURNITURE_TUNE, FurnitureIndex, HOST_FLAG, furnitureDraw, furnitureHosts, furnitureOn, markFurniture, splitCopies, type FurnitureDraw, type FurnitureGroup, type HostAnswer } from './furnitureHost.ts';
import { mirroredTransform, type EffectHandle, type ParticleEffects } from './particles.ts';
import { LANDMARK_MIN_SIZE_FLOOR, isLandmark } from './landmarkMath.ts';
import type { StandingModel } from './landShadow/stampBlockers.ts';
import { drawnByLamps, glassAt, glassOf, glassShines, hasLampGlass, lampOf } from './lamps/lampEffects.ts';
import { markLampGlass } from './lamps/lampGlass.ts';
import type { Lamps } from './lamps/lamps.ts';
import { castsShadow, drawsAfterWater, isBasinWater, isDecal } from './surfaces.ts';
import { placedCasts } from './shadowCasters.ts';
import { standStill } from './stillPlace.ts';
import { marks } from './marks.ts';
import { floraClearRadius, modelReach } from './floraClear.ts';
import { boxDistance, floorAt, footprintOf, gameX, gameZ, hostRadiusOf, hostReach, modelSize, modelTier, PLACED_TIERS, PLACED_TUNE, REGION, regionCentre, regionIndex, regionRange, snapshotTier, tiltSin, type FloorAnswer, type FloorAsk } from './placedTiers.ts';
// Which room a name picks is a rule of its own, with a node test over it; this file calls it rather
// than keeping a second copy.
import { namedCellIndex } from './cloning.ts';
import { arrivalBuilding } from './arrival.ts';
import { buildingWithRoomIn, roomReachOf } from './roomOf.ts';
import { HEAD_ROOM, insideRoom } from './roomFaces.ts';
import { LevelGroup } from './levelGroup.ts';
import type { ShadowBatches, TierBatch } from './shadowBatches.ts';
import { LOD_LEVEL_TUNE, sweepDue } from './lodLevels.ts';
import type { BuildingDoors, DoorsFile } from './doorMath.ts';
import type { DressingStand, StandAnswer } from './permanent.ts';
import { PLACEMENT_KEY_PREFIX, lookSignature, parseDonor, radiusOfBounds, readLooks, withModelLooks, type RowLook } from '../story/placements.ts';
import type { DonorOf, DonorPiece } from './rowMaterials.ts';
import { FLORA_COLLISION, rowFloraParts, trunkRadius } from './floraCollision.ts';
import { fileByState, standsIn } from './worldState.ts';
import { isFallingWaterShader, solidRuleOf } from './walkThrough.ts';
import { POST_CLEAR_TUNE, clearSpotNear, insidePiece, type PieceBox } from './interiors.ts';
import { isTableTemplate } from './rowSolid.ts';
import { buildFloor, heightIn, locate, type FloorSource, type NavFloor } from './nav/navMesh.ts';
import { GPU } from '../core/gpuSwitch.ts';
import { markEnd, markStart, ST_SCENE } from '../core/loadTimes.ts';

/**
 * What stands the doors in a building's doorways when its rooms are built and takes them down with
 * the rooms (`Doors` in `doors.ts`, which the world hands over). The streamer knows nothing of how a
 * door looks, moves or sounds: it says when, and which pack's table a building's doors are in.
 */
export interface DoorHost {
  build(b: Building, table: DoorsFile): void;
  drop(b: Building): void;
}

/** The side of a streaming region, metres: one number with the tier arithmetic's (`placedTiers.ts`). */
export { REGION };

/**
 * Objects at least this big load out to this range (metres). The size is the model's own box, never the
 * snapshot's radius, unless `PLACED_TUNE.tierRule` said 'snapshot' when the world was read (step 6,
 * `placedTiers.ts`).
 */
const TIERS = PLACED_TIERS;
/** Metres out to which the biggest placed objects (a starport's buildings among them) load, at the game's own reach. */
export function nearTierRange(): number {
  return TIERS[0].range;
}
const UNLOAD_SLACK = 1.15;
/**
 * Interiors exist only this far from the building's edge (160 m). The portal renderer draws a room
 * only through a doorway within its range (120 m, farther for a big door: `interiorRange`) that
 * is actually on screen, so anything past this is scene-graph weight that can never be seen; the
 * 40 m between the two (`INTERIOR_LEAD`) is the walk the rooms' programs have to compile in before
 * a door can show them. Dropped a little farther out than it is built so walking a threshold does
 * not build and drop it every frame.
 */
const INTERIOR_RANGE = PORTAL_RANGE + INTERIOR_LEAD;
const INTERIOR_DROP = 220;
export const COLLIDER_RANGE = 170;
/** The size under which a snapshot object is never given collision, by its radius: the size rule of `collidesByRule`. */
export const COLLIDER_MIN_RADIUS = 1.5;
/**
 * How near the furniture inside a building is made solid, metres. Invented.
 *
 * It is a rule of its own, and the reason is the trap this project has now paid for three times: a
 * snapshot's `radius` is a **load distance and not a size**. Out in the open that costs nothing,
 * because the test subtracts it and a thing loaded from far off is usually big; measured over every
 * converted world the smallest radius any contained object carries is 32 and the largest is over a
 * kilometre, so read the same way a crate in a cantina would be solid from half a mile away. Taken
 * as a plain distance to the thing itself and measured over every converted world, the worst spot
 * in the game is 360 colliders and 57,440 triangles (a town on the desert world; Corellia's worst is
 * 295 and 68,683). That is about 25 ms of building. The sweep runs when the player has moved twelve
 * metres, and one step of twelve metres can want all of it, or a cave of 120 pieces that stands 680 m
 * off and carries a load distance of 512: so a sweep only says what is wanted, and it is made a piece
 * at a time (`makeSolids`).
 */
const COLLIDER_INDOOR_RANGE = 60;

/**
 * Whether an object is out of range of the collider sweep, by whichever rule it answers to.
 *
 * One function because the build and the drop must agree exactly: two copies of this arithmetic
 * that disagree by a metre build a collider and drop it again on every pass.
 */
function colliderFar(o: PlacedObject, px: number, pz: number, slack: number): boolean {
  const d = Math.hypot(o.x - px, o.z - pz);
  return o.contained ? d > COLLIDER_INDOOR_RANGE * slack : d - o.radius > COLLIDER_RANGE * slack;
}
/**
 * Whether the collider sweep ever gives an object collision, whatever its distance: `solid` true always, false
 * never, and absent by the owner's shared walk-through file's row for its template (`solidRuleOf`, `walkThrough.ts`:
 * the plants, roots, mushrooms and Echo Base's floor cables, walked through as the client walked through them), else
 * by its size (`COLLIDER_MIN_RADIUS`), which is every other snapshot object's rule. One function, because the sweep and
 * the perch's question of what could ever be under a body (`floorAsk.collides`) must agree.
 */
export function collidesByRule(o: PlacedObject): boolean {
  // The owner's switch on this one thing (Map-maker II's twelfth wave, its world's removal file): over every rule below.
  if (o.solidOverride !== undefined) return o.solidOverride;
  if (o.solid === undefined) {
    const rule = solidRuleOf(o.effectsOf ?? o.template);
    if (rule !== undefined) return rule;
  }
  return o.solid === true || (o.solid !== false && o.radius >= COLLIDER_MIN_RADIUS);
}

/**
 * The world builder's own markers, which the client drew only in its tools: the three no-flora rings
 * (`object/static/structure/nobuild/shared_noflora_5`, `_10` and `_15`, whose templates set `onlyVisibleInTools`
 * and stand on `godclient_cylinder_10m` to `_30m`, a 2 m tall ring). Measured over every converted layout, of the
 * 4,586 templates placed these three are the only ones that set the flag, 109 copies over nine worlds (Corellia 43).
 * Drawn and solid by the size rule (their snapshot radius is 128), they stood in the country as rings and walls;
 * kept, they keep the plants off their circle and are nothing else. Named exactly, as the basin waters are, because
 * the layout carries no template parameter: a converter that read the flag would have to be run again.
 */
export const TOOL_ONLY_TEMPLATES: ReadonlySet<string> = new Set([
  'object/static/structure/nobuild/shared_noflora_5.iff',
  'object/static/structure/nobuild/shared_noflora_10.iff',
  'object/static/structure/nobuild/shared_noflora_15.iff',
]);

/**
 * How an arrival with no place of its own is moved to open ground once the world is in (`clearSpawn`): rings `step`
 * apart out to `reach` metres round the flattest dry spot, each spot kept `pad` metres clear of every object's own
 * footprint and on ground no steeper than `steepest` degrees (`openGroundAt`). The first three are the search's
 * as it always was; the slope is ours, gentle ground a body stands on rather than slides down. All ours.
 */
export const CLEAR_SPAWN = { reach: 120, step: 4, pad: 1.5, steepest: 30 };

/** The ground an arrival is judged on: the world's terrain, or a test's stand-in. */
export interface ArrivalGround {
  heightAt(x: number, z: number): number;
  waterHeightAt(x: number, z: number): number;
  normalAt(x: number, z: number, out: THREE.Vector3): { y: number };
}

/**
 * How steep the ground an arrival might stand on is, as one less the upright share of its normal (nought flat, one a
 * wall), and Infinity under the drawn water or within a metre and a half over it, as `spawnPoint` keeps its flattest
 * spot dry. What `clearSpawn` ranks spots clear of every box by when none of them is gentle enough (`openGroundAt`).
 */
export function arrivalSlope(ground: ArrivalGround, x: number, z: number, out: THREE.Vector3): number {
  if (ground.heightAt(x, z) < ground.waterHeightAt(x, z) + 1.5) return Infinity;
  return 1 - ground.normalAt(x, z, out).y;
}

/** Ground an arrival may be stood on: dry (`arrivalSlope`) and no steeper than `CLEAR_SPAWN.steepest` degrees. */
export function openGroundAt(ground: ArrivalGround, x: number, z: number, out: THREE.Vector3): boolean {
  return arrivalSlope(ground, x, z, out) <= 1 - Math.cos((CLEAR_SPAWN.steepest * Math.PI) / 180);
}

/**
 * A doorless building's way in by the name of the room in the client's own portal layout, for a building whose first
 * opening to the outside (what `entryOf` takes otherwise) is not where anybody was brought in, by model id. Tansarii
 * Point Station (`thm_spc_nebula_orion_station`, the NGE's new-player station) has six openings to the outside and the
 * client marks every one impassable from inside, so it is entered by "E enter" alone; its first opening is hangar bay 1
 * (cell 6), and the new player's way in was the other hangar, `hangarbay2` (cell 8), its own room's name.
 */
export const DOORLESS_ENTRY: ReadonlyMap<string, string> = new Map([['thm_spc_nebula_orion_station', 'hangarbay2']]);

/** A template as a name to compare: lower case, forward slashes, and the client's `shared_` taken off its file's name. */
export function sameTemplateName(t: string): string {
  return t.replace(/\\/g, '/').toLowerCase().replace(/\/shared_([^/]+)$/, '/$1');
}

/** Whether a primitive's material is a waterfall's falling water (`FALLING_WATER_SHADERS`, by the shader's name): no collider. */
export function fallingWater(material: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(material)) return material.length > 0 && material.every((m) => isFallingWaterShader(m.name));
  return isFallingWaterShader(material.name);
}

/** Whether a placed template is one of the world builder's markers (`TOOL_ONLY_TEMPLATES`). */
export function isToolOnly(template: string): boolean {
  return TOOL_ONLY_TEMPLATES.has(template);
}

/**
 * What a body could reach in this many seconds is made solid at once, whatever it takes. Between a wall being made and a body
 * being stopped by it lie the rest of that frame and the world's next step, since no question sees a solid before the world has
 * stepped; and the speed is an average of the last tenth of a second. The slowest frame counted is 50 ms, so a quarter of a
 * second is twice what that comes to.
 */
const SOLID_REACH_S = 0.25;
/** And never less than this many metres: one who stands still may run, jump or be thrown the next moment. */
export const SOLID_REACH_LEAST = 4;
/**
 * The share of a frame's time the rest is made in, and at least one piece: about 1.1 ms of a frame at 144 a second. A share of the
 * time and not a count of pieces, so a town is solid after as many seconds on a slow PC as on a fast one: a sixth of every second
 * makes the 56 ms the worst step of a walk through Theed wants in a third of a second.
 */
export const SOLID_SHARE = 1 / 6;
/** The longest a frame counts as, seconds: a stop of half a second is not followed by a tenth of one spent here. */
const SOLID_FRAME = 0.05;
/** The player's speed is what they covered in this many seconds: a body moves on whole steps, so on a fast screen some frames hold none. */
const SPEED_OVER = 0.1;

/**
 * The widest radius the collider sweep reaches for. An object wider than this (the Star Destroyer,
 * whose radius counts from a model origin that is not its middle) is "huge": its collision is wanted
 * with its tier, whatever the player's distance, and its primitives are made in pieces. The converter makes shells by the same number.
 */
const COLLIDER_RADIUS_CAP = HUGE_RADIUS;
/**
 * What one mesh of a permanent row drawn on its own costs a frame, milliseconds: research3's measured rate on the owner's
 * card (Direct3D 11, a real nine-piece tree as rows about 11 draw calls and 20 to 24 µs a frame with shadows, so about
 * 2.4 µs a mesh). An estimate for the editor's bar and `editor().unfolded`, never a measurement of this frame.
 */
const FOLD_MS_PER_MESH = 0.0024;
/** A huge object's collision is built in pieces of at most this many triangles (about 2 ms each with TRIMESH_FLAGS). */
const HUGE_PIECE_TRIANGLES = 4000;

/** Triangles as the physics takes them. */
interface Triangles {
  vertices: Float32Array;
  indices: Uint32Array;
}

/**
 * One thing that is wanted solid and is not yet whole. It leaves the queue with its last piece, and until then whoever asks is told
 * "not yet" (`cellsSolid`, `builtAt`, `solidsWait`), though a ray may find the pieces that stand.
 */
interface SolidJob {
  o: PlacedObject;
  /** How far any part of it can be from its origin: over the ground, and in any direction. */
  flat: number;
  round: number;
  /** Metres from the player to its nearest edge at the last update: nought and less where they stand within it. */
  near: number;
  /** A huge object's shell: undefined until it is looked up, null for none. */
  shell: Shell | null | undefined;
  /** Which of its primitives is next, -1 before the first is looked for. */
  prim: number;
  /** A huge object's primitive cut up, and the next of its pieces. */
  pieces: Triangles[] | null;
  next: number;
}

/** Whether any part of what a job makes may be within `r` metres of a point over the ground. */
function jobNear(job: SolidJob, x: number, z: number, r: number): boolean {
  const dx = job.o.x - x;
  const dz = job.o.z - z;
  const reach = r + job.flat;
  return dx * dx + dz * dz <= reach * reach;
}

/** A model's primitive by number, an imported model's collider-only stand-ins (`LoadedModel.colliderOnly`) after its drawn ones; null past the last. */
function primitiveAt(model: LoadedModel, i: number): Primitive | null {
  return model.primitives[i] ?? model.colliderOnly?.[i - model.primitives.length] ?? null;
}
// Which placed copies cast the sun's shadow is the casters' rule (`shadowCasters.ts`): a model at least the Graphics
// page's "Smallest shadow caster" casts, since casters are culled against the light's frustum rather than the
// camera's and every small prop in the cascades' reach costs a draw call per cascade for a shadow the size of its
// own footprint; a piece that is flora follows the flora's switches. Every mesh made for a copy is stamped with what
// the rule reads (`stampCaster`), so `applyCasters` can apply a moved slider to every tier standing.
const MAX_CONCURRENT_LOADS = 3;

/** What the casters' rule reads of a placed mesh, stamped as it is made: its model's radius, whether it is flora, its level position. */
function stampCaster(mesh: THREE.Object3D, radius: number, flora: boolean, level: number): void {
  mesh.userData.casterRadius = radius;
  mesh.userData.casterFlora = flora;
  mesh.userData.casterLevel = level;
}

/** Whether a piece's material is a leaf card (`cardRule.ts`'s mark). */
function wearsCard(material: THREE.Material | THREE.Material[]): boolean {
  if (!Array.isArray(material)) return material.userData.swgCardBlend !== undefined;
  for (const m of material) if (m.userData.swgCardBlend !== undefined) return true;
  return false;
}

/** Whether a stamped placed mesh casts by the rule in force (and its material at all). */
function stampedCasts(mesh: THREE.Mesh): boolean {
  const u = mesh.userData;
  return placedCasts(u.casterRadius as number, u.casterFlora === true, (u.casterLevel as number) ?? 0) && castsShadow(mesh.material);
}

export interface PlacedObject {
  model: string;
  template: string;
  x: number;
  y: number;
  z: number;
  q: THREE.Quaternion;
  radius: number;
  contained: boolean;
  /** The tier it is filed in, by the rule in force when the world was read (`LayoutStreamer.filing`). */
  tier: number;
  /** The tier each rule would file it in, for the console's counts (step 6): by its model's own size, and by the snapshot's radius. */
  sizeTier: number;
  snapTier: number;
  /**
   * Whether it is given collision, three ways (`collidesByRule`). `true`: solid whatever its size -- a house,
   * a travel terminal, a fitting, a prop a player put down. `false`: never solid -- our seats and tables under
   * the people of ours sitting at them (`seatProps.ts`), which a collider would push off their chairs.
   * Absent: the size rule, `COLLIDER_MIN_RADIUS`, which is every snapshot object's.
   */
  solid?: boolean;
  /**
   * How far from its origin any part of its model can reach, however it is turned (`footprintOf`): what
   * `builtAt` asks of it, never the snapshot's `radius`, which is a load distance. 0 with no box of its own,
   * and 0 for a particle effect whatever its box says, since there is no model to stand on.
   */
  footprint: number;
  /** The object template whose client-data effects it carries, where `template` is a name of its own (a thing put down in play). */
  effectsOf?: string;
  /**
   * For a thing standing in a building's rooms: the placed building that holds it (`furnitureHost.ts`),
   * absent where no room box holds it or where it stands in a doorway, and the rooms it can be seen in.
   * It is drawn with that building's rooms, in that building's pass, and nowhere else.
   */
  host?: PlacedObject;
  roomsLo?: number;
  roomsHi?: number;
  /** `HOST_FLAG` bits. */
  hostFlags?: number;
  /** Its row in the world's layout (`layout.json`'s `objects`), for the console to name it by; absent on anything put down in play. */
  row?: number;
  /** The snapshot's own word on where it stands (step 7): its building's index in the layout's objects, and its room. */
  hostIndex?: number;
  cell?: number;
  /**
   * The pack its model is looked up in **first**: another world's, light-loaded, for a permanent row naming `from` (a
   * Naboo tree on Tatooine). Absent on everything else, which keeps the world-first lookup it always had, so a thing whose
   * model id the world also carries draws exactly what it drew.
   */
  pack?: AssetPack;
  /**
   * How big it stands along its own axes: a permanent row's scale (the world editor's), absent for none, which is every
   * snapshot object and everything else put down in play. It is drawn, cast, collided and measured at it wherever it
   * stands: on its own meshes (`addToTier`) or folded into its tier's bulk (`instance`, its level group's copy).
   */
  scale?: THREE.Vector3;
  /**
   * A permanent row (only `standPermanent` files one): it **folds** into its region tier's bulk -- instanced with the
   * snapshot's own copies of its model, at the client's levels, batched for the shadow pass -- whenever its tier is built
   * with its model loaded before the split (`buildTier`), and takes the runtime path (meshes of its own) otherwise: filed
   * while its tier stands, or while it was loading with a model nothing else in it uses. Taken down folded, it is hidden in
   * place (`hideInPlace`), since a copy cannot be taken out of an instanced mesh. Absent on everything else, whose path is
   * as it always was.
   */
  folded?: true;
  /**
   * A permanent row's looks (the world editor's seventh wave, `PlacementRow.mats`) and their signature: it is drawn in the
   * looks' copies of its model's materials (`StreamLooks`), folded with the copies of its model wearing the same look (the
   * bulk groups by model and signature), on meshes of its own otherwise. Absent on everything else.
   */
  look?: RowLookSet;
  /**
   * A piece of a building's interior layout file (`interiors.ts`): its key, its building's and its index in the file, which
   * names this one copy's piece and no other's (Map-maker II's removals by key). Absent on everything else.
   */
  ilf?: string;
  /**
   * The owner's switch on this one thing (Map-maker II's twelfth wave: its world's removal file's object row carrying
   * `solid`): over its own word, its world's template row and the shared file alike (`collidesByRule`). Absent on everything
   * no such row names, which is every object of every world with no file.
   */
  solidOverride?: boolean;
  /** A permanent row's own word on what it counts as for the people (`PlacementRow.furniture`); absent, its template's name. */
  furniture?: 'seat' | 'table' | 'none';
  /**
   * A permanent row's own word that it is seen from far off (the horizon pass's wave 5b, `PlacementRow.landmark`): kept by the
   * landmark index whatever its size (`landmarks.ts`). Absent on everything else, which the index asks of its size alone.
   */
  landmark?: true;
  /** A permanent row's own reach for its far copy, metres (`PlacementRow.drawDistance`), over the size rule both ways. Absent on everything else. */
  drawDistance?: number;
}

/** A row's looks as the streamer carries them: the list, and its signature (`lookSignature`), which a tier's bulk groups by. */
export interface RowLookSet {
  mats: readonly RowLook[];
  sig: string;
}

/**
 * What wears a row's looks (the world's `RowMaterials`, `rowMaterials.ts`): the material a piece is drawn in for a look, held
 * for an owner (the placed object, the editor's hand), and every copy an owner held let go of. Null wears nothing: every
 * piece is drawn in its own material, as before the looks.
 */
export interface StreamLooks {
  wear(owner: object, source: THREE.Material, mats: readonly RowLook[], geometry: THREE.BufferGeometry, donorOf: DonorOf): THREE.Material;
  release(owner: object): void;
  /** Every copy one owner holds held for another too (the world editor's ghost and what it leaves behind). */
  share?(from: object, to: object): void;
  /** A copy's source (the material itself where it is none): what a borrowed piece is named by. */
  sourceOf(m: THREE.Material): THREE.Material;
}

// A pack's id, as the converter names its folder (`<base>assets-private/<id>/`): what a look's donor names a pack by. Kept
// in `packPath.ts` beside the re-rooting, so the attachments' holder reaches it from node; said again here for its importers.
export { packIdOfRoot };

/**
 * One object put into a world that is already streaming, in the **world's** own frame.
 *
 * The snapshot's objects arrive mirrored and centred on their layout, and the constructor undoes
 * both before it makes a `PlacedObject`; anything placed in play is already where it is going, so
 * this is what the constructor's loop produces rather than what it reads.
 */
export interface RuntimePlacement {
  model: string;
  template: string;
  x: number;
  y: number;
  z: number;
  q: THREE.Quaternion;
  /** Its load radius: which size tier it belongs to and how far off it is drawn. */
  radius: number;
  /** How much ground round it the procedural flora keeps off, metres. Zero leaves the flora alone. */
  clear?: number;
  /**
   * `true`: solid whatever its size. `false`: never solid. Absent: solid by its size, as a snapshot object is.
   *
   * The collider sweep has a floor under which nothing is given collision, because a snapshot places
   * tens of thousands of small props and a collider apiece is not worth it. A thing the game itself
   * puts down in play is not one of those: a travel terminal is 1.6 m across, well under the floor,
   * and it is the very thing a player walks up to and presses. A house passes `true` too, so that its
   * collision never hangs on the sign of a radius. Our seats pass `false`: a table of ours big enough
   * for the floor would push the person sitting at it off their chair.
   */
  solid?: boolean;
  /**
   * Standing inside a building rather than out in the open.
   *
   * It changes two things and both matter: the mesh joins the actor layer, without which it is
   * stencilled out of the room's own pass and shows only through a doorway; and its collision takes
   * the indoor rule, so a walker indoors is stopped by it rather than filtering it out with the
   * building's shell. The place is still the world's, as it is for anything else placed in play.
   */
  inside?: boolean;
  /**
   * The object template whose client data says what hangs on it (a brazier's fire, a fountain's spray,
   * a torch's flame), looked up in the packs' object-effects tables. Apart from `template`, because a
   * thing put down in play is filed under a name of its own so a removal finds exactly it.
   */
  effectsOf?: string;
  /** The pack its model is looked up in first (`PlacedObject.pack`): another world's, for a permanent row naming `from`. */
  pack?: AssetPack;
  /** How big it stands along its own axes (`PlacedObject.scale`); absent for none. */
  scale?: THREE.Vector3;
  /** A permanent row: it may fold into its tier's bulk (`PlacedObject.folded`). Only `standPermanent` passes it. */
  fold?: true;
  /** A permanent row's looks (`PlacedObject.look`); absent for its model's own materials. */
  look?: RowLookSet;
  /** A permanent row's landmark fields (`PlacedObject.landmark`, `drawDistance`, the horizon pass's wave 5b); absent for none. */
  landmark?: true;
  drawDistance?: number;
}

/** A box `min`..`max` (either corner may come first) at a scale along its own axes: the corners scaled, which way round kept. */
export function scaledBounds(b: { min: readonly number[]; max: readonly number[] }, s: { x: number; y: number; z: number }): { min: number[]; max: number[] } {
  return { min: [b.min[0] * s.x, b.min[1] * s.y, b.min[2] * s.z], max: [b.max[0] * s.x, b.max[1] * s.y, b.max[2] * s.z] };
}

/** The largest of a scale's three axes: what a size that cannot take three (a caster's radius, a flora planting's shapes) takes. */
export function largestAxis(s: { x: number; y: number; z: number } | undefined): number {
  return s ? Math.max(s.x, s.y, s.z) : 1;
}

/** What the stand sets aside, in words: a scale on a building with rooms, and a flora row's three scales as one. */
export const ROOMS_TAKE_NO_SCALE = 'a building with rooms takes no scale yet (it stands at its own size)';
export const FLORA_TAKES_ONE_SCALE = 'a tree or a plant takes one scale (its largest axis): its trunk and its sway scale uniformly';

/**
 * Which of a building's rooms a point is in, by the world editor's rule (`cameraRoomAt`): the building, the room, and
 * whether the room was taken by its box alone (a pack converted before the floors carries none). A kept record.
 */
export interface RoomAnswer {
  building: Building | null;
  cell: number;
  byBox: boolean;
}

/** A room's own walkable floor tested under a point of the building's own frame, above `low`: the rule `cameraRoomAt` is handed. */
export type FloorUnder = (floor: { v: number[]; t: number[] }, x: number, y: number, z: number, low: number) => boolean;

/** A placed portal building; the player's cell inside it is tracked by crossing its portals. */
export interface Building {
  model: LoadedModel;
  /** The object template the snapshot placed it under, which is what says what kind of place it is. */
  template: string;
  x: number;
  z: number;
  radius: number;
  /** How far its rooms reach from where it stands (`roomReachOf`): what a place is measured against to ask whether one of them holds it. */
  roomReach: number;
  matrix: THREE.Matrix4;
  inverse: THREE.Matrix4;
  /**
   * This building's own interior meshes, hidden until the portal renderer draws the building.
   * Empty until the player is close enough for a doorway to show anything: a building's inside
   * is the bulk of its geometry and is never visible from across the valley.
   */
  interior: THREE.Mesh[];
  /**
   * The room each of `interior`'s meshes belongs to, index for index, so the portal renderer can show
   * only the rooms the frame's visible set reached. Absent until the interior is built.
   */
  interiorCell?: Int16Array;
  /** Whether `interior` is currently built, so the sweep can tell "not yet" from "has none". */
  interiorBuilt: boolean;
  /**
   * Rooms built for a building put down in play beside the eye and held from the portal renderer while they compile with
   * its shell (`addToTier`), with each one's room: moved into `interior` once their programs exist. Absent otherwise.
   */
  interiorHeld?: { meshes: THREE.Mesh[]; cells: number[] };
  /**
   * The furniture standing in its rooms, one group per tier, model and piece (commit 2b): the portal
   * renderer shows each with the rooms it can be seen in, in this building's pass. The one list for this
   * placed building whatever tier its furniture loads in, so the building and its furniture may arrive in
   * either order. Optional only for a hand-built stand-in in a test.
   */
  furniture?: FurnitureGroup[];
  /**
   * The doors standing in its doorways (`doors.ts`), made with its rooms and gone with them: what the
   * portal renderer shows of them with its rooms. Absent with no rooms built, and for a building whose
   * pack has no doors (converted before the `doors` pass, or a model with none).
   */
  doors?: BuildingDoors;
  /**
   * The placed object this building was made from, which is the key its **collision** is held
   * under: a building's colliders come and go with the player's distance while the building
   * itself stays, so anything standing on its floors has to be able to ask whether there is one
   * (`cellsSolid`). Optional only so that a hand-built stand-in in a test need not carry one.
   */
  object?: PlacedObject;
}

interface LoadedTier {
  meshes: THREE.Object3D[];
  buildings: Building[];
  objects: PlacedObject[];
  /** Particle effects placed with this tier: effects of their own, and those attached to its models. */
  effects: EffectHandle[];
  /** The water standing in its fountains' and pools' basins, drawn by the world's water system. */
  waters: WaterSurfaceHandle[];
  /** Its furniture groups and the building each is filed under, so an unload takes each out of its list. */
  furniture: { g: FurnitureGroup; host: PlacedObject }[];
  /** Its models' outdoor copies drawn at the client's own detail levels (step 7), whose meshes are among `meshes`. */
  levels: LevelGroup[];
  /**
   * The instances it has made and still holds: the bulk's, and one for each placement `addToTier` built in it,
   * less those taken back out. What an unload gives back to `loadedInstances`, never `objects.length`: the list
   * is the region's own and holds placements whose build was skipped or never reached.
   */
  instances: number;
  /**
   * How many of `meshes` the bulk build made (`instance`): a placement made in play pushes its own after them and only
   * ever splices its own out, so these lead the list for the tier's life. What the shadow batches may take of it.
   */
  bulk: number;
  /** Its still casters batched for the shadow pass (`shadowBatches.ts`), once its meshes are shown; null for none. */
  batch: TierBatch | null;
  /**
   * What the bulk build made for each permanent row folded into it (`FoldRec`), so taking one down or hiding it while the
   * editor moves it is exact; null where none is folded (every tier of snapshot objects alone).
   */
  folds: Map<PlacedObject, FoldRec> | null;
  /**
   * What its bulk made for each copy that is no permanent row (its effects and basin water, with what places them again), so
   * a live hide of the world's own object can make its record on demand (`foldRecOf`, Map-maker II's twelfth wave). Kept on
   * the tier, never in a map keyed by the object: an object outlives every tier it is built into, so a map from it to its
   * tier kept every tier the player had walked away from. Null where nothing was placed for such a copy.
   */
  made: Map<PlacedObject, { fx: FoldRec['fx']; waters: FoldRec['waters'] }> | null;
  /** Placements being built into it now (`addToTier` under way): `settled` waits for them within its range. */
  building: number;
  /** Its bulk's programs exist and its meshes are shown (or there was no `prepare`): what the editor's copies may be drawn on. */
  ready: boolean;
}

/**
 * What the bulk build made of one permanent row folded into its tier (`instance`): each instance slot it holds, in the
 * order made (one a piece of its model), its copy in a level group, what of its effects and basin water was placed for it
 * (with what places them again), its building, and the slots' matrices as they were before it was hidden. `hidden` is 0
 * shown, 1 its meshes alone hidden (the world editor's live picture of it while it is moved), 2 taken down whole (its
 * effects, water and building gone too). Nothing here is counted off the tier: a slot hidden is still a slot held.
 */
interface FoldRec {
  tier: LoadedTier;
  slots: { mesh: THREE.InstancedMesh; i: number }[];
  level: { group: LevelGroup; i: number } | null;
  fx: { file: string; m: THREE.Matrix4; contained: boolean; h: EffectHandle | null }[];
  waters: { geometry: THREE.BufferGeometry; name: string; h: WaterSurfaceHandle | null }[];
  building: Building | null;
  saved: Float32Array | null;
  hidden: 0 | 1 | 2;
}

/**
 * A basin's water the world made for one placed copy: the mesh (so the tier can prepare it with its own
 * before it is shown), and how to take it away again.
 */
export interface WaterSurfaceHandle {
  mesh: THREE.Mesh;
  remove(): void;
}

interface Region {
  rx: number;
  rz: number;
  cx: number;
  cz: number;
  objects: PlacedObject[][];
  tiers: (LoadedTier | 'loading' | null)[];
  /**
   * Per tier, a count moved by every build begun (`buildTier`) and by every build let go under it (`refile`, `holdRegions`):
   * a build is the tier's only while the count is the one it began with. A tier's own `'loading'` cannot say which build it
   * is, and a build let go whose next began before it woke read the new build's `'loading'` as its own and stood a tier over
   * the region's old list (Fold now racing a tier still loading its models), whose placements after it were never solid.
   */
  builds: number[];
  /**
   * Per tier, how far past its buildings' rooms' own range the furniture it holds may stand from the region's
   * box (`hostReach`), or -1 for a tier holding no building's furniture: the floor under the tier's range
   * that keeps a room drawn through a door from being drawn empty (`regionRange`, step 6).
   */
  indoor: number[];
  /**
   * The largest footprint (`footprintOf`) of anything filed in it out of doors: past that from its box nothing
   * in it can be under a point, so `builtAt` passes it by. Only ever raised; an upper bound is all it needs to be.
   */
  reach: number;
}

/** A region with nothing in it yet. */
function newRegion(rx: number, rz: number): Region {
  return { rx, rz, cx: regionCentre(rx), cz: regionCentre(rz), objects: TIERS.map(() => []), tiers: TIERS.map(() => null), builds: TIERS.map(() => 0), indoor: TIERS.map(() => -1), reach: 0 };
}

/**
 * A region's two indices as one small integer, which a map takes as a key with nothing made: good for
 * 4096 regions either way on each axis, a thousand kilometres, past anything the game has.
 */
function regionNumber(rx: number, rz: number): number {
  return (rx + 4096) * 8192 + (rz + 4096);
}

const tmpM = new THREE.Matrix4();
const tmpLamp = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const sfP = new THREE.Vector3();
const sfQ = new THREE.Quaternion();
const sfS = new THREE.Vector3();

/**
 * A list filtered **in place**, the kept items in their order: the same array, never a copy, since a tier's list is the
 * region's own array (the collider sweep walks it) and the scene's children are three's. One pass.
 */
export function keepInPlace<T>(list: T[], keep: (item: T) => boolean): void {
  let w = 0;
  for (let r = 0; r < list.length; r++) {
    const item = list[r];
    if (keep(item)) list[w++] = item;
  }
  list.length = w;
}

/** Whether a scale is one number along all three axes (none at all counts). */
function isUniform(s: { x: number; y: number; z: number } | undefined): boolean {
  return !s || (s.x === s.y && s.y === s.z);
}

/**
 * A model's radius at the largest scale any of these copies stands at (the casters' size rule for one mesh drawing them
 * all): the radius itself, untouched, where none has a scale, which is every snapshot object.
 */
function scaledRadius(radius: number, copies: readonly { scale?: { x: number; y: number; z: number } }[]): number {
  let any = false;
  let big = 0;
  for (const p of copies) {
    const s = p.scale;
    const k = s ? Math.max(s.x, s.y, s.z) : 1;
    if (s) any = true;
    if (k > big) big = k;
  }
  return any ? radius * big : radius;
}

/**
 * One model's copies split by the size they stand at, a mesh or a level group a list: every copy with no scale (every
 * snapshot object, and every row stood at its own size) in the first, which is the very list handed in where none has one,
 * and the scaled rows (the world editor's, folded into the bulk) after it, a list for each quarter of an octave their
 * largest axis falls in. A mesh casts by the rule at its biggest copy's size (`scaledRadius`), so drawn in one mesh with the
 * snapshot's own, one rock row stood four times its size had every copy of that rock in the tier cast as a rock four times
 * its size under the page's smallest caster; split so, no copy of the game's is ever judged by a row's scale, and a scaled
 * row by one at most a fifth over its own.
 */
function sizeBuckets<T extends { scale?: { x: number; y: number; z: number } }>(list: T[]): T[][] {
  let any = false;
  for (const p of list) {
    if (p.scale) {
      any = true;
      break;
    }
  }
  if (!any) return [list];
  const plain: T[] = [];
  const by = new Map<number, T[]>();
  for (const p of list) {
    const s = p.scale;
    if (!s) {
      plain.push(p);
      continue;
    }
    const k = Math.round(Math.log2(Math.max(s.x, s.y, s.z, 1e-6)) * 4);
    const l = by.get(k);
    if (l) l.push(p);
    else by.set(k, [p]);
  }
  const out: T[][] = plain.length ? [plain] : [];
  for (const k of [...by.keys()].sort((a, b) => a - b)) out.push(by.get(k)!);
  return out;
}

/**
 * One model's copies split by the look they wear (the world editor's seventh wave), a group a signature: the very list handed
 * in, as its one group with no look, where no copy wears one (every snapshot object, and every row with its model's own
 * materials), so a tier with no looked row is grouped exactly as before; else the copies with no look first (in their order)
 * and a group for each signature after, in the order first met. Size and host splitting run inside each group as they ran
 * over the model's copies.
 */
function lookGroups(list: PlacedObject[]): { look: RowLookSet | undefined; list: PlacedObject[] }[] {
  let any = false;
  for (const p of list) {
    if (p.look) {
      any = true;
      break;
    }
  }
  if (!any) return [{ look: undefined, list }];
  const plain: PlacedObject[] = [];
  const by = new Map<string, { look: RowLookSet; list: PlacedObject[] }>();
  for (const p of list) {
    if (!p.look) {
      plain.push(p);
      continue;
    }
    const g = by.get(p.look.sig);
    if (g) g.list.push(p);
    else by.set(p.look.sig, { look: p.look, list: [p] });
  }
  const out: { look: RowLookSet | undefined; list: PlacedObject[] }[] = plain.length ? [{ look: undefined, list: plain }] : [];
  for (const g of by.values()) out.push(g);
  return out;
}

/**
 * An effect's matrix on a scaled thing, its scale taken back out: the effect stands where the scaled model puts it, turned
 * as the model turns it, at its own size, since a scale in the handle's matrix is half applied (an emitter's axes are
 * normalised while its offsets and speeds go through the matrix). How big it burns is the attachments' `size`, a later
 * wave's. With no scale the matrix is handed back untouched, so everything else places its effects exactly as before.
 */
function scaleFree(m: THREE.Matrix4, s: THREE.Vector3 | undefined): THREE.Matrix4 {
  if (!s) return m;
  m.decompose(sfP, sfQ, sfS);
  return m.compose(sfP, sfQ, ONE);
}
const localA = new THREE.Vector3();
const localB = new THREE.Vector3();
/** The padded box a cell-follow tests a point against: one scratch, since a ship is followed as often as the player. */
const tmpBox = new THREE.Box3();
/** Where a placed object's own model box sits once it is turned: `blockersNear`'s alone, so nothing it does can disturb a sweep. */
const blockCentre = new THREE.Vector3();

/**
 * Something to hide behind, as `blockersNear` hands it over: a disc over a placed object's
 * footprint and the world height of its top. Whoever asks may keep more fields on the objects it
 * passes in (the cover search keeps a gap on each); this writes these four and no others.
 */
export interface NearBlocker {
  x: number;
  z: number;
  /** Half the widest span of the model's own box: a disc that covers it, whatever way it is turned. */
  radius: number;
  /** The world height of its top. */
  topY: number;
}

/**
 * One placed object's standing shape, worked out **once** when its collision was built: the streamer
 * keeps a flat list of these and `blockersNear` walks that rather than the collider map.
 *
 * Why it is a list and not the map. The map is every object with collision within `COLLIDER_RANGE`
 * of the player, which on the owner's own worlds is a median of about 540 and as many as 1,424; the
 * map walk cost a model lookup, a quaternion turn and a `Math.hypot` each, the entry destructuring
 * allocated a pair an entry, and the early exit fires only once two dozen have been *accepted* --
 * so the fill ran the whole map exactly where cover matters most, which is a body standing in the
 * open with little near it. Measured in node at the real densities that walk was 28, 57 and 74
 * microseconds at 540, 1,081 and 1,424 objects, four times a step; this list with a squared distance
 * is 0.6, 1.0 and 1.4. The cost is at last flat in how crowded the world is, which is what the cover
 * wave claimed it was.
 */
interface BlockRec {
  /** Whose record this is, so a removal can put the list's last entry back in its place. */
  o: PlacedObject;
  x: number;
  z: number;
  radius: number;
  topY: number;
}

/** Where the player is: outside (cell 0 of no building) or in a cell of a building. */
export interface CellState {
  building: Building;
  cell: number;
}

/**
 * One solid placed object as the moving air's obstacles take it (`LayoutStreamer.forEachSolidBox`): its box's middle on
 * the ground, its half sizes along its own X and Z, which way its own X points (cos, sin in world XZ), and how tall it
 * stands over its base. A kept record, written afresh for each object. `room` is set for one of a building's rooms
 * (a cell past its outside) rather than the object's own box: its top is then the room's over the building's origin.
 */
export interface SolidBox {
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  top: number;
  room: boolean;
}

/** `forEachSolidBox`'s own scratch, so a walk makes nothing. */
const solidQ = new THREE.Quaternion();
const solidV = new THREE.Vector3();
const SOLID_ONE = new THREE.Vector3(1, 1, 1);

/**
 * One placed object's foot on the ground as the sculpt brush keeps off it or carries it (Map-maker II §2.4,
 * `LayoutStreamer.forEachStandingFoot`): `kind` `'box'` a turned footprint (its middle, its half sizes along its own X and Z,
 * which way its own X points), `'trunk'` a circle (`x`, `z`, `r`: a placed tree by its own collision parts, or a walk-through
 * one by its trunk), `'carry'` a permanent row that is not a building, which the brush never keeps off and may carry
 * (`template` names it, `y` where it stands). `owner` says whose it is: the game's (the snapshot's), ours (a permanent row)
 * or a player's (a house or prop put down in play). A kept record, written afresh for each object.
 */
export interface StandingFoot {
  kind: 'box' | 'trunk' | 'carry';
  owner: 'game' | 'ours' | 'player';
  template: string;
  x: number;
  z: number;
  y: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  r: number;
}

/** A foot's record, made once. */
export function standingFoot(): StandingFoot {
  return { kind: 'box', owner: 'game', template: '', x: 0.5, z: 0.5, y: 0.5, hx: 0.5, hz: 0.5, cos: 1, sin: 0.5, r: 0.5 };
}

/** `forEachStandingFoot`'s own scratch: the parts a placed tree's foot is worked out from, and its matrix. */
const footParts: ColliderPartLike[] = [];
const footM = new THREE.Matrix4();
const footV = new THREE.Vector3();
type ColliderPartLike = ReturnType<typeof rowFloraParts>[number];

/** The one empty effect list every object without any shares, so a lookup allocates nothing. */
const NO_EFFECTS: readonly PackEffect[] = [];
/** No rooms made (`buildInterior`): one empty list, never written. */
const NO_MESHES: THREE.Mesh[] = [];

/** Whether a def is one of this pack's own, by identity: its placed entry, or the flora entry a planted model loads by. */
function ownsDef(g: AssetPack, def: PackModelDef): boolean {
  return g.find(def.id) === def || g.floraDefOf?.(def.id) === def;
}

/** What one object placed in play brought with it, so taking it out again is exact. */
interface RuntimeRec {
  tier: LoadedTier;
  meshes: THREE.Object3D[];
  building: Building | null;
  effects: EffectHandle[];
  waters: WaterSurfaceHandle[];
  furniture: { g: FurnitureGroup; host: PlacedObject }[];
  /** How many meshes it added to the unfolded count (a permanent row's own, `unfoldedMeshes`): what its going takes off. */
  counted: number;
}

export class LayoutStreamer {
  readonly buildings = new Set<Building>();
  readonly objects: PlacedObject[] = [];
  private readonly regions = new Map<string, Region>();
  /**
   * The same regions keyed by one small integer of their two indices (`regionNumber`), so a question
   * asked per body four times a second (`builtAt`) finds its regions without making a string. Filled
   * beside `regions` in the one place a region is made; a field initialiser, as `regions` is.
   */
  private readonly regionsByNumber = new Map<number, Region>();
  private readonly exclusionCells = new Map<string, Exclusion[]>();
  /**
   * The circle each thing put down in play keeps flora off, by its key, and the circles of things since taken up.
   * The static flora keeps every circle for good (`unplace` says why); the grass, which is built again whenever a
   * circle moves, reads only the ones still standing (`liveExclusionsFor`), so a house taken down gives its
   * grass back.
   */
  private readonly placedCircles = new Map<string, Exclusion>();
  private readonly releasedCircles = new WeakSet<Exclusion>();
  /** Told of every circle kept off the ground or let go of after the world was read (the grass is built again under it). */
  onFloraCircle: ((e: Exclusion) => void) | null = null;
  private readonly colliders = new Map<PlacedObject, R.Collider[]>();
  /**
   * The physics' step count (`Physics.steps`) when each thing's last piece was made: what is not here is not solid, though it may
   * be begun. No question sees a solid until the world has stepped once after it was made, and the streamer runs in the world's
   * update, before the frame's step: so `builtAt` counts a thing solid only once a step has followed.
   */
  private readonly wholeAt = new Map<PlacedObject, number>();
  /** What is wanted solid and not yet whole, in no order: whoever makes the next piece looks for the nearest. */
  private readonly solidQueue: SolidJob[] = [];
  /** What became whole at step `freshAt`: solid, and seen by nobody until the next. */
  private readonly fresh: SolidJob[] = [];
  private freshAt = -1;
  /** How far the player could get by the time a solid begun now stops them, metres: whatever is nearer is made at once (`measureReach`). */
  private reach = Number.NaN;
  /** Their speed at the last measure, m/s, the way they have gone since, and the time that took. */
  private speed = Number.NaN;
  private gone = Number.NaN;
  private over = Number.NaN;
  /**
   * Which object template each collider belongs to, so a ray that hits something can say what it is
   * made of (every template carries a surface type, and the planet's sound pack keeps the ones that
   * are not the default). Filled and emptied in the same two places the colliders themselves are.
   */
  private readonly colliderTemplate = new Map<number, string>();
  /**
   * What stands where, for whatever asks what a body could hide behind: one record per object with
   * collision, filled and emptied in the same two places the colliders themselves are, and kept as a
   * flat list with an index beside it so that a removal is a swap rather than a walk.
   */
  private readonly blockList: BlockRec[] = [];
  private readonly blockAt = new Map<PlacedObject, number>();
  /** Objects wider than COLLIDER_RADIUS_CAP. Must stay a field initialiser: the constructor's loop fills it. */
  private readonly huge = new Set<PlacedObject>();
  /**
   * The layout's objects of a world state this world does not stand in (Restuss's living city in the ruins, its ruins
   * in the living city: `worldState.ts`), filed nowhere else -- never drawn, collided with or stood in -- and asked
   * only by the placing rules (`objectsNear`), so a house is refused on the city's ground in either state. Their
   * flora circles are kept with everybody's, so switching never shows a tree through a building. A field
   * initialiser, as `huge`: the constructor's loop fills it.
   */
  private readonly dormant: PlacedObject[] = [];
  /** How many of the objects standing stand in one world state only: a field initialiser, as `dormant`. */
  private statedStanding = 0;
  /**
   * The layout's objects its world's removal file takes away at this arrival (Map-maker II's twelfth wave, `fileByState`'s
   * third outcome): neither filed nor dormant, keeping no flora circle and answering nothing (`objectsNear`), kept only so
   * the world editor can stand one again. A field initialiser, as `dormant`: the constructor's loop fills it.
   */
  private readonly hiddenAtArrival: PlacedObject[] = [];
  /** Each one of those standing in a room: its building's layout index, so it stands in its building again with it. */
  private readonly hiddenIn = new Map<PlacedObject, number>();
  /** Objects filed at this arrival and taken away since by a landing of the removal file (`hideObject`), until shown again. */
  private readonly hiddenLive = new Set<PlacedObject>();
  /**
   * What the bulk build made for each copy that is no permanent row, so a live hide of the world's own object can make its
   * record on demand (`foldRecOf`, Map-maker II's twelfth wave): each bulk instanced mesh's copies and each level group's,
   * keyed by what the tier owns, so a tier unloaded takes its own with it. An object's effects and basin water are the
   * tier's own (`LoadedTier.made`).
   */
  private readonly copiesOfMesh = new WeakMap<THREE.Object3D, readonly PlacedObject[]>();
  private readonly copiesOfLevel = new WeakMap<LevelGroup, readonly PlacedObject[]>();
  /** How many of the layout's objects are the world builder's markers, kept for their flora circle alone (`isToolOnly`). */
  toolOnly = 0;
  /**
   * What each object placed in play brought with it, so taking it out again is exact.
   *
   * A tier built the ordinary way shares one instanced mesh between every copy of a model in it, so
   * there is no such thing as taking one copy out; an object placed in play gets meshes of its own
   * (an instanced mesh of one, which is what the pack's materials and the portal renderer expect to
   * see) and this is where they are kept.
   */
  private readonly runtime = new Map<PlacedObject, RuntimeRec>();
  /**
   * What the bulk build made of each permanent row folded into a tier now (`FoldRec`), by its object: the tier's own
   * `folds` beside it, so a removal finds it in one lookup. Emptied of a tier's as it unloads.
   */
  private readonly foldOf = new Map<PlacedObject, FoldRec>();
  /**
   * The permanent rows drawn on meshes of their own now (`addToTier` made a record for an object filed with `fold`), and
   * those meshes: what the world editor's bar and `editor().unfolded` say a Fold now would take off the frame. Counted
   * where the records are made and dropped, never walked.
   */
  private unfoldedRows = 0;
  private unfoldedMeshes = 0;
  /**
   * Regions whose tiers wait to load (`holdRegions`): those a world's permanent rows fall in, held from before the first
   * update until the rows are filed (`releaseRegions`), so rows filed before their tier loads fold into it. By region number.
   */
  private readonly held = new Set<number>();
  /** Each guest world's pack a `from` row's model is looked up in, by a short name of its own: the tier's model map's key (`modelKey`). */
  private readonly packTags = new WeakMap<AssetPack, string>();
  /**
   * What each object placed in play was filed under, which is its `template`: the runtime ones are
   * given a name of their own (a home carries the id the server gave it) and it is a name nothing
   * in a snapshot has, so a removal is one lookup and can never reach a snapshot object by accident.
   */
  private readonly placedByKey = new Map<string, PlacedObject>();
  /**
   * The buildings that can host furniture, over the ground (`furnitureHost.ts`), by an index of their own:
   * the layout's objects at the places they were read in (`hostObjects`, a copy, since `objects` is spliced
   * when something put down in play is taken up), and a house put down in play after them. Field
   * initialisers, as `huge`: the constructor's own pass fills them.
   */
  private furnitureIndex = new FurnitureIndex(FURNITURE_TUNE);
  private readonly hostObjects: PlacedObject[] = [];
  private readonly hostIds = new Map<PlacedObject, number>();
  /** Each placed building's furniture groups, one list whatever tier they load in; the `Building` shares it. */
  private readonly furnitureByHost = new Map<PlacedObject, FurnitureGroup[]>();
  /** What `applyFurniture` works a group's drawing out into, kept. */
  private readonly furnitureNow: FurnitureDraw = { wait: true, routed: false, visible: false, castShadow: false };
  /** The group a tier's mesh is, so its reveal and the casters' rule know it. */
  private readonly furnitureOfMesh = new WeakMap<THREE.Object3D, FurnitureGroup>();
  /** Whether the groups are drawn with their buildings' rooms now (`syncFurniture`), as the portal cull stands when the world is read. */
  private furnitureRouted = furnitureOn();
  /** What hosting found when the layout was read, for the console. */
  furnitureStats = { contained: 0, hosted: 0, noBox: 0, twoHosts: 0, doorway: 0, hosts: 0, exact: 0 };
  private readonly hostAnswer: HostAnswer = { host: -1, lo: 0, hi: 0, flags: 0 };
  private loads = 0;
  private readonly failed = new Set<string>();
  /** The widest object's radius, which widens the region sweep for colliders. */
  private largestRadius = 0;
  private lastColliderX = Number.NaN;
  private lastColliderZ = Number.NaN;
  /** Where the player stood at the last `update`, which is what the tiers load and drop by: what `builtAt` calls wanted. */
  private updateX = Number.NaN;
  private updateY = Number.NaN;
  private updateZ = Number.NaN;
  /** The widest footprint of anything filed out of doors (capped), so `builtAt` knows how many regions to look in. */
  private largestFootprint = 0;
  /** The rooms' range for the `builtAt` under way, worked out once a call rather than once an object. */
  private floorRoom = 0;
  /**
   * What `floorAt` asks of this streamer for `builtAt`: one object made with the streamer, whose methods
   * make nothing, so a question asked per perched body four times a second allocates nothing.
   */
  private readonly floorAsk: FloorAsk<PlacedObject, Region> = {
    region: (rx, rz) => this.regionsByNumber.get(regionNumber(rx, rz)),
    // The sweep's own rule (`sweepSolids`). A huge object comes with its tier and only in space, where nobody
    // is stood, so it is left out.
    collides: (o) => !this.huge.has(o) && collidesByRule(o),
    solid: (o) => this.wholeAt.has(o),
    stepped: (o) => this.physics.steps > (this.wholeAt.get(o) ?? Infinity),
    wanted: (region, o) => boxDistance(this.updateX, this.updateZ, region.cx, region.cz) <= this.rangeOf(region, o.tier, this.floorRoom) && !colliderFar(o, this.updateX, this.updateZ, 1),
  };
  /**
   * Told when a placed object out of doors loses its collision while the world goes on (the sweep dropping
   * it, its tier unloading, a pick-up), with where it stands and its footprint: whatever was standing on it
   * would fall through the ground it leaves behind, so the mobiles hold anybody raised there (`perch.ts`)
   * until it is solid again. Never told while the streamer is being disposed of.
   */
  onFloorGone: ((x: number, z: number, footprint: number) => void) | null = null;
  /** Where the last interior sweep ran, so a region loading in knows what is near. */
  private lastInteriorX = Number.NaN;
  private lastInteriorZ = Number.NaN;
  private lastInside: Building | null = null;
  private disposed = false;
  loadedModels = 0;
  loadedInstances = 0;
  /**
   * The rule this world's objects were filed by (`PLACED_TUNE.tierRule` when it was read, step 6): changed
   * only by `refile`, which drops every tier, so only ever under a loading screen.
   */
  private filingRule: 'model' | 'snapshot' = PLACED_TUNE.tierRule;

  /** The rule this world's objects are filed by. */
  get filing(): 'model' | 'snapshot' {
    return this.filingRule;
  }
  /** How far each size tier loads, in metres; a world can reach farther than a planet does. */
  private ranges: number[];
  /**
   * Build a tier's programs before it is drawn (the world sets it to its own paced queue). A tier
   * used to be added to the scene the moment its models had loaded, and whatever materials it
   * brought that nothing had built yet were built on the frame that first drew them: standing still
   * on a planet while this ran made thirteen programs and two frames of over a second. So with this
   * set the meshes go in hidden and are shown once their programs exist, which costs a moment's
   * more pop-in on a fast machine and takes a freeze off a slow one. Null puts the old behaviour
   * back exactly.
   *
   * `rooms` says a building's rooms are among them: they are drawn whether or not their programs
   * exist (`buildInterior`), so the world takes them before the scenery that is held back.
   */
  prepare: ((objects: THREE.Object3D[], rooms?: boolean) => Promise<void>) | null = null;

  /**
   * Makes a water body of a basin's water for one placed copy (`isBasinWater`): the world's, since the
   * water system is. The model's own piece is then not drawn for that copy. Null draws every basin as
   * the blended surface the model carries, which is what happened before.
   */
  waterSurface: ((geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, name: string) => WaterSurfaceHandle | null) | null = null;

  /**
   * Stands the doors in a building's doorways with its rooms and takes them down with them (`doors.ts`).
   * Null stands none, which is what a pack with no doors table gets anyway.
   */
  doorHost: DoorHost | null = null;

  /** The doors table a building's model is in: the pack its entry came from, this world's own or one standing behind it. */
  private doorTableOf(def: PackModelDef): DoorsFile | null {
    if (this.pack.find(def.id) === def) return this.pack.doors;
    for (const g of this.guests) if (g.find(def.id) === def) return g.doors;
    for (const g of this.fromPacks) if (ownsDef(g, def)) return g.doors;
    return this.pack.doors;
  }

  /** Hand a basin's water to the world for each of these copies, and say which the world would not take. */
  private basinWater(prim: { geometry: THREE.BufferGeometry }, copies: readonly PlacedObject[], name: string, into: WaterSurfaceHandle[]): PlacedObject[] {
    const refused: PlacedObject[] = [];
    for (const p of copies) {
      const h = this.waterSurface ? this.waterSurface(prim.geometry, new THREE.Matrix4().compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE), name) : null;
      if (!h) {
        refused.push(p);
        continue;
      }
      // Hidden until its programs exist, like every mesh the tier makes; the tier shows it after `prepare`.
      if (this.prepare) h.mesh.visible = false;
      into.push(h);
    }
    return refused;
  }

  /**
   * Other packs to look in for anything the planet's own does not carry.
   *
   * A house is not in the world it is built on: the snapshot packs hold what the game's own worlds
   * placed, and a player's house is in the gallery pack, which is loaded once and then stands behind
   * the planet's for the rest of the session. A prop a player puts down is the same thing out of the
   * props pack, which is why this is a list rather than the one slot it began as -- somebody with a
   * house up and a chair in it needs both behind the world at once. Nothing about a model changes
   * for being found in one: it is instanced, collided, walked and lit exactly as a snapshot object
   * is, so the whole of the difference is these three lookups.
   */
  private readonly guests: AssetPack[] = [];

  /** Stand another pack behind this world's own. Calling it again with the same pack does nothing. */
  useGuestPack(pack: AssetPack | null): void {
    if (pack && !this.guests.includes(pack)) this.guests.push(pack);
  }

  /**
   * Other worlds' packs, light-loaded (`AssetPack.load(id, base, { layout: false })`), that a permanent row naming `from`
   * stands its model out of. **Never** looked in for a bare id, as `guests` is: only an object carrying one of them as
   * its `pack` is looked up there, and first, so a row that names no other world -- a player's own prop among them --
   * finds exactly what it found before any of this. Kept here only so a def out of one is known by identity, for its
   * effects' re-rooting, its doors and whether it is flora. The world releases them with itself.
   */
  private readonly fromPacks: AssetPack[] = [];

  /** Know a guest world's pack, so what is stood out of it is re-rooted and ruled by it. Again with the same pack, nothing. */
  useFromPack(pack: AssetPack | null): void {
    if (pack && pack !== this.pack && !this.fromPacks.includes(pack)) this.fromPacks.push(pack);
  }

  /**
   * A pack standing behind the world forgotten (the world editor's Reload imports, Map-maker II's tenth wave, about to let
   * an imports pack go): out of the guests, the other worlds' and the donors' lists, so nothing looks in it again. What
   * stands out of it must have been taken down first; the world's own pack is never forgotten.
   */
  forgetPack(pack: AssetPack): void {
    if (pack === this.pack) return;
    const g = this.guests.indexOf(pack);
    if (g >= 0) this.guests.splice(g, 1);
    const f = this.fromPacks.indexOf(pack);
    if (f >= 0) this.fromPacks.splice(f, 1);
    for (const [id, p] of this.donorPacks) if (p === pack) this.donorPacks.delete(id);
  }

  /**
   * What a tier's model map files an object's model under (`buildTier`): its id, or for a row out of another world
   * (`pack`) that pack's own short name and the id, so the same id out of two packs is two models. Worked out at a tier's
   * build, never in a frame (a guest pack is named the first time it is met).
   */
  private modelKey(o: PlacedObject): string {
    if (!o.pack) return o.model;
    let tag = this.packTags.get(o.pack);
    if (!tag) {
      tag = `#${this.packTagCount++}:`;
      this.packTags.set(o.pack, tag);
    }
    return tag + o.model;
  }
  private packTagCount = 0;

  /**
   * What wears a permanent row's looks (the world's `RowMaterials`, the seventh wave), or null: every piece is drawn in its
   * own material, exactly as before the looks.
   */
  looks: StreamLooks | null = null;

  /**
   * The packs a look's donor may name (`<pack>:<model>/<material>`) by id, that stand behind the world for no row of their
   * own (a props texture borrowed by a world model where no props row stands): looked in only for a donor, never for a bare
   * id. The world's own, its guests and its other worlds' packs answer by their own ids (`packById`).
   */
  private readonly donorPacks = new Map<string, AssetPack>();

  /** Know a pack a look's donor may name. Again with the same pack, nothing. */
  useDonorPack(pack: AssetPack | null): void {
    if (pack) this.donorPacks.set(packIdOfRoot(pack.root), pack);
  }

  /** A pack by the id its folder has (`packIdOfRoot`): the world's own, a donor's, a guest's or another world's; null for none known. */
  packById(id: string): AssetPack | null {
    if (packIdOfRoot(this.pack.root) === id) return this.pack;
    const d = this.donorPacks.get(id);
    if (d) return d;
    for (const g of this.guests) if (packIdOfRoot(g.root) === id) return g;
    for (const g of this.fromPacks) if (packIdOfRoot(g.root) === id) return g;
    return null;
  }

  /**
   * A look's donor material by its name, out of a model already loaded: its exterior piece of that material's name first, any
   * piece after; skinned where its geometry is. Null where the pack is not known, the model not loaded or it has no such
   * material. Made once with the streamer, so a look never makes a closure.
   */
  readonly donorOf: DonorOf = (ref: string): DonorPiece | null => {
    const d = parseDonor(ref);
    const pack = d ? this.packById(d.pack) : null;
    const model = d && pack ? pack.loaded(d.model) : null;
    if (!d || !model) return null;
    let hit: (typeof model.primitives)[number] | null = null;
    for (const prim of model.primitives) {
      if ((prim.material as THREE.Material).name !== d.material) continue;
      if (!hit || (hit.cell > 0 && prim.cell <= 0)) hit = prim;
    }
    if (!hit) return null;
    return { material: hit.material as THREE.Material, geometry: hit.geometry, skinned: !!hit.geometry.getAttribute('skinIndex') };
  };

  /** The donors a look names, each by its pack and model: what must be loaded before a row wearing it is drawn. */
  private donorsOf(look: RowLookSet | undefined): { key: string; pack: AssetPack | null; id: string }[] {
    const out: { key: string; pack: AssetPack | null; id: string }[] = [];
    if (!look) return out;
    for (const m of look.mats) {
      const d = parseDonor(m.map ?? m.like);
      if (!d) continue;
      const key = `donor|${d.pack}|${d.model}`;
      const pack = this.packById(d.pack);
      // A pack that has no such model is no donor's: the look is refused for it, never another pack's model of that id loaded.
      if (!out.some((o) => o.key === key)) out.push({ key, pack: pack && pack.find(d.model) ? pack : null, id: d.model });
    }
    return out;
  }

  /** A look's donors loaded (each failure noted and left out: the look is then refused for it and the row wears its own). */
  private async loadDonors(look: RowLookSet | undefined): Promise<void> {
    for (const d of this.donorsOf(look)) {
      if (!d.pack) continue;
      try {
        await d.pack.model(d.id);
      } catch (err) {
        this.noteFailed(d.id, err);
      }
    }
  }

  /**
   * The material one piece of a look group is drawn in, held for every copy of the group (each its owner): the copy where the
   * look applies and is not refused, the piece's own otherwise. With no looks, or no look, the piece's own.
   */
  private wearAll(copies: readonly PlacedObject[], material: THREE.Material, geometry: THREE.BufferGeometry, look: RowLookSet | undefined): THREE.Material {
    const looks = this.looks;
    if (!look || !looks) return material;
    let worn = material;
    for (const p of copies) worn = looks.wear(p, material, look.mats, geometry, this.donorOf);
    return worn;
  }

  /** Each loaded model's materials, by the material: what the world editor's look picker names a piece it points at by. */
  private readonly modelOfMaterial = new WeakMap<THREE.Material, LoadedModel>();

  /** A model's materials noted (`modelOfMaterial`), once a model. */
  private noteMaterials(model: LoadedModel): void {
    const first = model.primitives[0]?.material as THREE.Material | undefined;
    if (!first || this.modelOfMaterial.has(first)) return;
    for (const prim of model.primitives) this.modelOfMaterial.set(prim.material as THREE.Material, model);
    // A street lamp's glass goes dark and bright by the hour, at every level it is drawn at (`lamps/lampGlass.ts`).
    if (hasLampGlass(model.def.id)) for (const level of model.levels ?? [{ primitives: model.primitives }]) markLampGlass(level.primitives.map((q) => q.material as THREE.Material));
  }

  /**
   * What a look names a drawn piece's material by (`<pack>:<model>/<material>`), or null for a material of no model this
   * streamer drew: a copy is named by its source, and a model by the pack that loaded it.
   */
  donorRefOf(material: THREE.Material): string | null {
    const d = this.donorOfMaterial(material);
    // One of the owner's own imported models lends no look (Map-maker II's tenth wave): a look names its donor by a pack
    // the world can find again at an arrival, and an imports folder is no such pack (`donorIsImported` says so in words).
    return d && !d.pack.imported ? `${packIdOfRoot(d.pack.root)}:${d.def.id}/${d.source.name}` : null;
  }

  /** Whether a drawn piece is of one of the owner's own imported models, which lends no look (`donorRefOf`). */
  donorIsImported(material: THREE.Material): boolean {
    return !!this.donorOfMaterial(material)?.pack.imported;
  }

  /** The pack that loaded a drawn piece's model, the model's entry and the piece's source material, or null. */
  private donorOfMaterial(material: THREE.Material): { pack: AssetPack; def: PackModelDef; source: THREE.Material } | null {
    const source = this.looks?.sourceOf(material) ?? material;
    const model = this.modelOfMaterial.get(source);
    if (!model) return null;
    const def = model.def;
    let pack: AssetPack | null = null;
    if (this.pack.loaded(def.id) === model) pack = this.pack;
    for (const g of [...this.guests, ...this.fromPacks, ...this.donorPacks.values()]) if (!pack && g.loaded(def.id) === model) pack = g;
    return pack ? { pack, def, source } : null;
  }

  private defOf(id: string, pack?: AssetPack): PackModelDef | undefined {
    if (pack) {
      const there = pack.find(id);
      if (there) return there;
    }
    const mine = this.pack.find(id);
    if (mine) return mine;
    for (const g of this.guests) {
      const hit = g.find(id);
      if (hit) return hit;
    }
    return undefined;
  }

  /**
   * A model's entry as a thing at `scale` stands: the entry itself where there is no scale (so everything that is not a
   * scaled permanent row reads exactly the entry it read), else a copy whose box is the scaled box. Made where a thing is
   * placed or measured, never in a frame.
   */
  private scaledDef(def: PackModelDef | undefined, scale: THREE.Vector3 | undefined): PackModelDef | undefined {
    if (!def || !scale || !def.bounds || def.bounds.min.length < 3 || def.bounds.max.length < 3) return def;
    return { ...def, bounds: scaledBounds(def.bounds, scale) };
  }

  /** A placed object's model box at the size it stands (its scale taken in), or its model's own; null for none. */
  private scaledBoxOf(o: PlacedObject): { min: number[]; max: number[] } | null {
    const def = this.defOf(o.model, o.pack);
    const b = def?.bounds;
    if (!b || b.min.length < 3 || b.max.length < 3) return null;
    return o.scale ? scaledBounds(b, o.scale) : b;
  }

  /** What `forEachSolidBox` last handed its visit, for a visit that wants the thing itself (`solidModel`). */
  private solidAt: PlacedObject | null = null;
  /** The model of the thing a `forEachSolidBox` visit is at, where it is loaded, and where it stands written into `at`; null where it isn't. */
  solidModel(at: THREE.Matrix4): LoadedModel | null {
    const o = this.solidAt;
    const model = o ? this.loadedOf(o.model, o.pack) : null;
    if (!o || !model) return null;
    at.compose(solidV.set(o.x, o.y, o.z), o.q, o.scale ?? SOLID_ONE);
    return model;
  }

  /** What that same thing is, by its object template (the client's own, for a thing put down in play under a name of its own): '' where there is none. */
  solidName(): string {
    const o = this.solidAt;
    return o ? (o.effectsOf ?? o.template ?? '') : '';
  }

  private loadedOf(id: string, pack?: AssetPack): LoadedModel | null {
    if (pack) {
      const there = pack.loaded(id);
      if (there) return there;
      // A row naming its own pack is that pack's model or nothing: never another world's of the same id.
      if (pack.find(id)) return null;
    }
    const mine = this.pack.loaded(id);
    if (mine) return mine;
    for (const g of this.guests) {
      const hit = g.loaded(id);
      if (hit) return hit;
    }
    return null;
  }

  private modelOf(id: string, pack?: AssetPack): Promise<LoadedModel> {
    if (pack && pack.find(id)) return pack.model(id);
    if (this.pack.find(id)) return this.pack.model(id);
    for (const g of this.guests) if (g.find(id)) return g.model(id);
    return this.pack.model(id);
  }

  /**
   * Whether a def is flora: the world's own pack says so by id, as it always has, or -- for a model out of another world
   * (`from`) -- the pack it came from does. The union only adds: every world's own model answers what it answered.
   */
  private floraDefIs(def: PackModelDef, pack?: AssetPack): boolean {
    if (this.pack.isFlora?.(def) === true) return true;
    return !!pack && pack.isFlora?.(def) === true;
  }

  /**
   * An effect file a model's entry names, as the effects loader must be handed it: that loader resolves
   * every file against this world's own pack. An entry out of a guest pack names its effects relative
   * to that pack, so the file is re-rooted there -- the gallery's garden fountains name
   * `particles/fx_pt_fountain_garden.json`, and when the gallery stood behind the world ahead of the
   * props pack (any world with a house on it) a fountain put down from the Props tab found the
   * gallery's entry and fetched its spray from the world's folder, where it is not. A file that already
   * climbs out of the world's pack (`../props/...`, which is how the props command writes them) is
   * left as it is.
   */
  /**
   * The effects one kind of placed object carries by its client data, out of this world's own table
   * first and then each pack standing behind it, whose files are re-rooted as `effectFile` does. Empty
   * for a template that hangs nothing, and for every template of a pack converted before the table.
   */
  private templateEffects(template: string | undefined, pack?: AssetPack): readonly PackEffect[] {
    if (!template) return NO_EFFECTS;
    // A row out of another world (`from`) is that world's thing first: its table's effects, re-rooted to its folder.
    if (pack && pack !== this.pack) {
      const there = pack.objectEffects?.[template];
      if (there) return this.rerooted(there, pack);
    }
    const own = this.pack.objectEffects?.[template];
    if (own) return own;
    for (const g of this.guests) {
      const hit = g.objectEffects?.[template];
      if (!hit) continue;
      return this.rerooted(hit, g);
    }
    return NO_EFFECTS;
  }

  /** A guest's effects named from this world's own folder, as the effects loader must be handed them. */
  private rerooted(list: readonly PackEffect[], g: AssetPack): readonly PackEffect[] {
    const root = relativeRoot(this.pack.root, g.root);
    return list.map((e) => (e.file.startsWith('../') ? e : { ...e, file: root + e.file }));
  }

  private effectFile(def: PackModelDef, file: string): string {
    if (file.startsWith('../') || this.pack.find(def.id) === def) return file;
    for (const g of this.guests) if (g.find(def.id) === def) return relativeRoot(this.pack.root, g.root) + file;
    for (const g of this.fromPacks) if (ownsDef(g, def)) return relativeRoot(this.pack.root, g.root) + file;
    return file;
  }

  // Written out rather than parameter properties, so node's type stripping can load the streamer for
  // its tests (`placedColliders.test.ts` runs the real one against the real physics).
  private readonly scene: THREE.Scene;
  private readonly physics: Physics;
  private readonly pack: AssetPack;
  private readonly effects: ParticleEffects | null;

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    pack: AssetPack,
    layout: Layout,
    effects: ParticleEffects | null = null,
    options: {
      reach?: number;
      hugeColliders?: boolean;
      stands?: (tag?: string) => boolean;
      guests?: readonly AssetPack[];
      /** Which of the layout's objects (by index) the world's removal file takes away (Map-maker II's twelfth wave); none, none. */
      hidden?: ((li: number) => boolean) | null;
      /** The owner's switch on one thing (by layout index): solid or walked through over every rule; undefined for none. */
      solidOf?: ((li: number) => boolean | undefined) | null;
    } = {},
  ) {
    this.scene = scene;
    this.physics = physics;
    physics.solidsWait = this.solidsWait;
    this.pack = pack;
    this.effects = effects;
    this.ranges = TIERS.map((t) => t.range * (options.reach ?? 1));
    // Only a space pack's radii are the models' own (the space command measures them): a planet's
    // snapshot gives thousands of ordinary objects a radius of 1024 m or more, which must not all be
    // built tier-wide as huge.
    const hugeColliders = options.hugeColliders ?? false;
    // Each model's entry, by id: read for every object below (its own size, what it keeps flora off, and the
    // building each thing standing in a room belongs to). A lookup by id rather than `pack.find`, which walks
    // every entry and would be asked once for each of tens of thousands of objects.
    const defs = new Map<string, PackModelDef>();
    for (const list of Object.values(pack.manifest.categories)) for (const d of list) defs.set(d.id, d);
    // Packs standing behind this world's own from the start (the props folder's models a building's interior layout file
    // stands, `interiors.ts`): their entries after the world's, an id the world carries keeping the world's, as `defOf`
    // looks. None handed over is the world as it always was.
    if (options.guests) {
      for (const g of options.guests) {
        this.useGuestPack(g);
        for (const list of Object.values(g.manifest.categories)) for (const d of list) if (!defs.has(d.id)) defs.set(d.id, d);
      }
    }
    // Which objects stand in the world's states as they were taken at this arrival (`worldState.ts`), and the index
    // each takes in `objects`: the layout's own `in` names a building by its place in the layout, which is not its
    // place here once what lies dormant before it is left out (`fileByState`).
    const filed = fileByState(layout.objects, options.stands ?? standsIn, options.hidden ?? null);
    const solidOf = options.solidOf ?? null;
    for (let li = 0; li < layout.objects.length; li++) {
      const o = layout.objects[li];
      // Snapshot space is mirrored in X and centred on the layout centre.
      const gx = gameX(o.x, layout.center.x);
      const gz = gameZ(o.z, layout.center.z);
      const def = defs.get(o.model);
      // Filed by the rule in force as the world is read: the model's own size, or the snapshot's radius as
      // before (step 6). Both answers are kept for the console's counts.
      const sizeTier = modelTier(o.radius, def?.bounds, !!def?.particle);
      const snapTier = snapshotTier(o.radius);
      const p: PlacedObject = { model: o.model, template: o.template, x: gx, y: o.y, z: gz, q: new THREE.Quaternion(o.q[1], -o.q[2], -o.q[3], o.q[0]), radius: o.radius, contained: !!o.contained, tier: this.filing === 'snapshot' ? snapTier : sizeTier, sizeTier, snapTier, footprint: 0, row: li };
      // A piece of a building's interior layout file, appended after the layout's own (`interiors.ts`): its key.
      if (o.ilf) p.ilf = o.ilf;
      // Its own word on being solid, which only such a piece carries (a seat or a table is never: `furnishLayout`).
      if (o.solid !== undefined) p.solid = o.solid;
      // The owner's switch on this one thing (Map-maker II's twelfth wave): absent for every object no row names.
      if (solidOf) {
        const s = solidOf(li);
        if (s !== undefined) p.solidOverride = s;
      }
      // The world builder's own markers: their flora circle is all they are (`isToolOnly`).
      const tool = isToolOnly(o.template);
      // Taken away by the world's removal file: filed nowhere, no flora circle (taking a building or a tree away is about
      // the ground), never dormant, answering nothing; kept only so the world editor can stand it again.
      if (filed.hidden?.[li]) {
        if (!p.contained) p.footprint = def?.particle ? 0 : footprintOf(def?.bounds, tiltSin(p.q.x, p.q.z));
        if (o.contained && typeof o.in === 'number' && typeof o.cell === 'number') {
          this.hiddenIn.set(p, o.in);
          p.cell = o.cell;
        }
        this.hiddenAtArrival.push(p);
        continue;
      }
      if (filed.placedAt[li] < 0) {
        // Of a state this world does not stand in: kept for the placing rules and out of the flora, filed nowhere else.
        if (!p.contained && !tool) p.footprint = def?.particle ? 0 : footprintOf(def?.bounds, tiltSin(p.q.x, p.q.z));
        if (!tool) this.dormant.push(p);
        if (!p.contained) {
          const clear = floraClearRadius(o.radius, def?.bounds ?? null);
          if (clear > 0) this.addExclusion({ x: gx, z: gz, r: clear });
        }
        continue;
      }
      // The building and the room the snapshot itself names (step 7): an index into this same list, mapped from the
      // layout's own by the filing above.
      if (o.contained && typeof o.in === 'number' && typeof o.cell === 'number') {
        p.hostIndex = filed.host[li];
        p.cell = o.cell;
      }
      if (o.state) this.statedStanding++;
      // In the list, so every index the layout's own `in` names past it still lands on its building; and nowhere else:
      // filed in no region, so no tier draws it, the collider sweep never reaches it and nothing asks it what is in the
      // way. Only the plants are kept off its circle, which is what it was put down for.
      this.objects.push(p);
      if (tool) {
        this.toolOnly++;
        if (!p.contained) {
          const clear = floraClearRadius(o.radius, def?.bounds ?? null);
          if (clear > 0) this.addExclusion({ x: gx, z: gz, r: clear });
        }
        continue;
      }
      const region = this.regionFor(gx, gz);
      region.objects[p.tier].push(p);
      this.noteFootprint(region, p, def ?? null);
      // What this object keeps flora off: its own model's reach, never the snapshot's radius, which
      // is a load distance and on some worlds is kilometres. See `floraClear.ts` -- read as the
      // snapshot's, it left eight of the eighteen worlds with no procedural flora at all.
      if (!p.contained) {
        const clear = floraClearRadius(o.radius, def?.bounds ?? null);
        if (clear > 0) this.addExclusion({ x: gx, z: gz, r: clear });
      }
      if (!p.contained) this.largestRadius = Math.max(this.largestRadius, Math.min(p.radius, COLLIDER_RADIUS_CAP));
      if (hugeColliders && !p.contained && p.radius > COLLIDER_RADIUS_CAP) this.huge.add(p);
    }
    // Which building each thing standing in a room belongs to (commit 2b): read once, from the manifest's
    // own room boxes, so no model need be loaded.
    const hosted = furnitureHosts(this.objects, (id) => defs.get(id), FURNITURE_TUNE);
    this.furnitureIndex = hosted.index;
    this.furnitureStats = hosted.stats;
    for (let i = 0; i < this.objects.length; i++) {
      const p = this.objects[i];
      this.hostObjects.push(p);
      if (!p.contained || hosted.host[i] < 0) continue;
      const f = hosted.flags[i];
      p.hostFlags = f;
      // A thing in a doorway stands partly outside: no building's rooms have it, and every pass draws it.
      if (f & HOST_FLAG.doorway) continue;
      p.host = this.objects[hosted.host[i]];
      p.roomsLo = hosted.rooms[i * 2];
      p.roomsHi = hosted.rooms[i * 2 + 1];
      this.noteIndoor(p, defs.get(p.host.model));
    }
  }

  /** The region a point of the game's frame falls in, made the first time anything is filed there. */
  private regionFor(x: number, z: number): Region {
    const rx = regionIndex(x);
    const rz = regionIndex(z);
    const key = `${rx},${rz}`;
    let region = this.regions.get(key);
    if (!region) {
      region = newRegion(rx, rz);
      this.regions.set(key, region);
      this.regionsByNumber.set(regionNumber(rx, rz), region);
    }
    return region;
  }

  /**
   * An object just filed in a region: out of doors, its footprint raises the region's reach and the widest
   * there is. Handed its model's entry (null for none), its footprint is measured first, from the model's own
   * box as it is turned where it stands (`footprintOf`, `tiltSin`); a filing again hands none, since nothing
   * about the object has changed.
   */
  private noteFootprint(region: Region, p: PlacedObject, def?: PackModelDef | null): void {
    if (def !== undefined) p.footprint = def?.particle ? 0 : footprintOf(def?.bounds, tiltSin(p.q.x, p.q.z));
    if (p.contained || !(p.footprint > 0)) return;
    const f = Math.min(p.footprint, COLLIDER_RADIUS_CAP);
    if (f > region.reach) region.reach = f;
    if (f > this.largestFootprint) this.largestFootprint = f;
  }

  /**
   * A thing filed under a building's rooms raises its region tier's furniture reach (`Region.indoor`) to how
   * far that building reaches past the region's box, so the tier loads whenever the building's rooms can be
   * built (`regionRange`). Read once, when it is filed; a house taken up later leaves the reach where it was,
   * which only loads that tier a little farther out than it needs.
   */
  private noteIndoor(p: PlacedObject, hostDef: PackModelDef | undefined): void {
    const host = p.host;
    if (!host) return;
    const region = this.regions.get(`${regionIndex(p.x)},${regionIndex(p.z)}`);
    if (!region) return;
    const reach = hostReach(host.x, host.z, hostRadiusOf(hostDef?.bounds), region.cx, region.cz);
    if (reach > region.indoor[p.tier]) region.indoor[p.tier] = reach;
  }

  /** A placed building's furniture list, made the first time anything asks for it. */
  private furnitureList(host: PlacedObject): FurnitureGroup[] {
    let list = this.furnitureByHost.get(host);
    if (!list) this.furnitureByHost.set(host, (list = []));
    return list;
  }

  /**
   * Draw one group as the portal cull now has it, once its programs exist (`furnitureDraw`): with the rooms' own
   * passes a building's group is on the rooms' layer alone, casts nothing and is shown only by the portal renderer,
   * with its building's rooms; without them (everything drawn everywhere, or its building taken up) it is drawn on
   * the actor layer in every pass. Nothing about it is in a program's key, and a room's furniture is compiled for
   * both passes whatever layer it is on (`markFurniture`). A group whose programs are still being built is left
   * hidden and on the layers it was built with. One the portal renderer hid for failing to draw is never shown again.
   */
  private applyFurniture(g: FurnitureGroup): void {
    const d = furnitureDraw(g, this.furnitureRouted, isQuarantined(g.mesh), this.furnitureNow);
    g.routed = d.routed;
    if (d.wait) return;
    const m = g.mesh;
    if (d.routed) m.layers.set(INTERIOR_LAYER);
    else {
      m.layers.set(0);
      m.layers.enable(ACTOR_LAYER);
    }
    (m as THREE.Mesh).castShadow = d.castShadow;
    m.visible = d.visible;
  }

  /**
   * Draw the furniture per building or everywhere, as `on` says (`furnitureOn()`, asked every frame): only
   * a change walks the groups.
   */
  syncFurniture(on: boolean): void {
    if (on === this.furnitureRouted) return;
    this.furnitureRouted = on;
    for (const list of this.furnitureByHost.values()) for (const g of list) this.applyFurniture(g);
  }

  /** A tier's mesh shown once its programs exist: a furniture group by its own rule, anything else plainly. */
  private reveal(mesh: THREE.Object3D): void {
    // A level's mesh is shown only while its level holds a copy (step 7).
    const lg = this.levelOfMesh.get(mesh);
    if (lg) {
      lg.setReady();
      return;
    }
    const g = this.furnitureOfMesh.get(mesh);
    if (!g) {
      mesh.visible = true;
      return;
    }
    g.ready = true;
    this.applyFurniture(g);
  }

  /**
   * What the furniture came to, for the console: hosting as read, and the meshes standing now, one a
   * building, a tier and a piece (`groups`, of which `ready` have their programs and `perBuilding` are drawn with
   * their rooms).
   */
  furnitureReport(): { routed: boolean; hosting: LayoutStreamer['furnitureStats']; buildings: number; groups: number; ready: number; perBuilding: number; standing: number } {
    let groups = 0;
    let ready = 0;
    let routedGroups = 0;
    let buildings = 0;
    for (const list of this.furnitureByHost.values()) {
      if (list.length) buildings++;
      for (const g of list) {
        groups++;
        if (g.ready) ready++;
        if (g.routed) routedGroups++;
      }
    }
    let standing = 0;
    for (const b of this.buildings) if (b.furniture?.length) standing++;
    return { routed: this.furnitureRouted, hosting: this.furnitureStats, buildings, groups, ready, perBuilding: routedGroups, standing };
  }

  /**
   * Put one object into a world that is already streaming: a house somebody has just placed.
   *
   * It is the constructor's own loop done once, and it works because nothing downstream is ever
   * *told* that a building exists. The portal renderer keeps its meshes in a lazy map keyed on the
   * building itself, the interiors pass walks `this.buildings`, and a tier's object list is the very
   * array the region holds -- so an object pushed into a tier that is already loaded is seen by the
   * collider pass with nothing merged and nothing rebuilt.
   *
   * The coordinates here are the **world's**, not the snapshot's: a house is put where somebody is
   * standing, and they are standing in the world. Everything the constructor reads is already
   * mirrored by the time it makes a `PlacedObject`, so this skips that step rather than undoing it.
   *
   * Returns the building it made, or null for an object with no rooms (which is still placed, and
   * still drawn -- a garage has no cells and is scenery).
   */
  async place(p: RuntimePlacement): Promise<Building | null> {
    // Its model's entry as it stands: its box at its scale, where it has one, for every size it is filed and judged by.
    const def = this.scaledDef(this.defOf(p.model, p.pack), p.scale);
    // Filed by the rule the layout's own objects were (step 6).
    const sizeTier = modelTier(p.radius, def?.bounds, !!def?.particle);
    const snapTier = snapshotTier(p.radius);
    const placed: PlacedObject = {
      model: p.model,
      template: p.template,
      x: p.x,
      y: p.y,
      z: p.z,
      q: p.q,
      radius: p.radius,
      contained: !!p.inside,
      // Three ways, as it was handed: `false` is our seats' "never", which `!!` would fold into "by size".
      solid: p.solid,
      tier: this.filing === 'snapshot' ? snapTier : sizeTier,
      sizeTier,
      snapTier,
      footprint: 0,
      ...(p.effectsOf ? { effectsOf: p.effectsOf } : {}),
      ...(p.pack ? { pack: p.pack } : {}),
      ...(p.scale ? { scale: p.scale } : {}),
      ...(p.fold ? { folded: true as const } : {}),
      ...(p.look ? { look: p.look } : {}),
      ...(p.landmark ? { landmark: true as const } : {}),
      ...(p.drawDistance !== undefined ? { drawDistance: p.drawDistance } : {}),
    };
    this.objects.push(placed);
    this.placedByKey.set(p.template, placed);
    this.noteLandmark(placed);
    this.standLamps(placed);
    // A house can host what is put down in it, and a thing put down in a room is drawn with that room.
    let hosts = false;
    if (!placed.contained) {
      const id = this.hostObjects.length;
      if (this.furnitureIndex.add(id, placed, def)) {
        this.hostObjects.push(placed);
        this.hostIds.set(placed, id);
        hosts = true;
      }
    } else {
      const a = this.furnitureIndex.assign(placed, def, this.hostAnswer);
      if (a.host >= 0) {
        placed.hostFlags = a.flags;
        if (!(a.flags & HOST_FLAG.doorway)) {
          placed.host = this.hostObjects[a.host];
          placed.roomsLo = a.lo;
          placed.roomsHi = a.hi;
        }
      }
    }
    const region = this.regionFor(p.x, p.z);
    region.objects[placed.tier].push(placed);
    this.noteFootprint(region, placed, def ?? null);
    // A thing put down in a house's rooms loads whenever those rooms can be built, as the layout's own furniture does.
    if (placed.host) this.noteIndoor(placed, this.defOf(placed.host.model));
    if (p.clear && p.clear > 0) {
      const circle = { x: p.x, z: p.z, r: p.clear };
      this.addExclusion(circle);
      this.placedCircles.set(p.template, circle);
      this.onFloraCircle?.(circle);
    }
    this.largestRadius = Math.max(this.largestRadius, Math.min(placed.radius, COLLIDER_RADIUS_CAP));
    // The collider pass only re-sweeps once the player has moved twelve metres; a house put down at
    // their feet has to be solid before that, so the memory of where it last swept is thrown away.
    this.lastColliderX = NaN;
    // What was put down in its rooms before it stood is drawn with them from now on, as it would have been
    // had the building come first. Filed first; the build below waits on nothing it does.
    if (hosts) this.rehostAround(placed);
    const loaded = region.tiers[placed.tier];
    // Not loaded yet, or still loading: the ordinary pass will build it with everything else, which
    // is exactly right and needs nothing here.
    if (!loaded || loaded === 'loading') return null;
    return this.addToTier(loaded, placed);
  }

  /**
   * A building just put down in play takes what was already standing in its rooms with no host: a thing is
   * given its host only as it is placed, so a prop filed before its building -- a story layer's prop in a
   * world edit's house, a building the editor moves back over its own furniture, a house and a prop whose
   * stands race -- would otherwise be drawn on the actor layer in every pass for as long as it stood, which
   * is through the walls from outside. Each one the index now puts in this building is filed again from its
   * own fields (taken up, then put down), so it is hosted the one way a placement ever is. Things put down
   * in play are the only ones looked at: the layout's own furniture was hosted when the world was read. No
   * recursion, since nothing contained ever hosts.
   */
  private rehostAround(building: PlacedObject): void {
    const homeless: PlacedObject[] = [];
    for (const p of this.placedByKey.values()) if (p.contained && !p.host) homeless.push(p);
    for (const p of homeless) {
      const a = this.furnitureIndex.assign(p, this.scaledDef(this.defOf(p.model, p.pack), p.scale), this.hostAnswer);
      // A thing in the doorway stands partly outside and keeps no host, so filing it again would change nothing.
      if (a.host < 0 || this.hostObjects[a.host] !== building || a.flags & HOST_FLAG.doorway) continue;
      this.unplace(p.template);
      void this.place({ model: p.model, template: p.template, x: p.x, y: p.y, z: p.z, q: p.q, radius: p.radius, inside: true, solid: p.solid, ...(p.effectsOf ? { effectsOf: p.effectsOf } : {}), ...(p.pack ? { pack: p.pack } : {}), ...(p.scale ? { scale: p.scale } : {}), ...(p.folded ? { fold: true as const } : {}), ...(p.look ? { look: p.look } : {}) });
    }
  }

  /**
   * Take one back out again: what an undo, a pick-up, or a world going away wants. It is named by
   * the `template` it was placed under, which for anything put down in play is a name of its own
   * (a home carries the id the server gave it) and is a name nothing in a snapshot has -- so this
   * is one lookup and can never reach a snapshot object by accident.
   *
   * Two things it does not undo, both deliberately. The patch of ground it kept the procedural
   * flora off stays kept: the flora is drawn into a chunk when the chunk is built, so putting the
   * exclusion back would leave a bald patch on every chunk already standing and grow trees only on
   * the ones built after. (The grass is built again whenever a circle moves, so it alone gets the
   * ground back: `liveExclusionsFor`.) And the widest radius the collider sweep reaches for is left where it is,
   * which only ever makes that sweep look a little further than it needs to.
   */
  unplace(template: string): boolean {
    const placed = this.placedByKey.get(template);
    if (!placed) return false;
    this.placedByKey.delete(template);
    // Its circle stays kept for the trees and the plants (above); the grass gives the ground back.
    const circle = this.placedCircles.get(template);
    if (circle) {
      this.placedCircles.delete(template);
      this.releasedCircles.add(circle);
      this.onFloraCircle?.(circle);
    }
    const i = this.objects.indexOf(placed);
    if (i >= 0) this.objects.splice(i, 1);
    this.noteLandmark(placed);
    this.lamps?.drop(placed);
    // A house taken up hosts nothing more, and what stood in it is drawn as it was before anything was
    // drawn with its rooms: its building is going, and only that building's pass ever showed it.
    const hostId = this.hostIds.get(placed);
    if (hostId !== undefined) {
      this.furnitureIndex.remove(hostId);
      this.hostIds.delete(placed);
      this.unhost(placed);
    }
    const region = this.regions.get(`${regionIndex(placed.x)},${regionIndex(placed.z)}`);
    if (region) {
      const list = region.objects[placed.tier];
      const k = list.indexOf(placed);
      if (k >= 0) list.splice(k, 1);
    }
    this.dropFromTier(placed);
    this.lastColliderX = NaN;
    return true;
  }

  /**
   * Many things taken back out at once, by the names they were placed under, in the order given (props before the
   * buildings they stand in): what `unplace` does for each, with every list they are in walked **once** rather than once
   * a thing -- the world's objects, each region's tier lists, each loaded tier's meshes and effects, and the scene's
   * children -- so a thousand rows taken out by one action are one pass and not a thousand (`unplace` alone splices each
   * list per thing, which is quadratic: measured in node, ten thousand crates one at a time 107 ms, at once 14 ms,
   * `unplaceMany.test.ts`). Every list keeps the rest in their order, and a
   * tier's list stays the region's own array (the collider sweep walks it). Answers how many were taken out.
   */
  unplaceMany(templates: readonly string[]): number {
    const going = new Set<PlacedObject>();
    for (const template of templates) {
      const placed = this.placedByKey.get(template);
      if (!placed || going.has(placed)) continue;
      going.add(placed);
      this.noteLandmark(placed);
      this.lamps?.drop(placed);
      this.placedByKey.delete(template);
      const circle = this.placedCircles.get(template);
      if (circle) {
        this.placedCircles.delete(template);
        this.releasedCircles.add(circle);
        this.onFloraCircle?.(circle);
      }
      const hostId = this.hostIds.get(placed);
      if (hostId !== undefined) {
        this.furnitureIndex.remove(hostId);
        this.hostIds.delete(placed);
        this.unhost(placed);
      }
    }
    if (!going.size) return 0;
    keepInPlace(this.objects, (o) => !going.has(o));
    const regions = new Set<Region>();
    for (const p of going) {
      const region = this.regions.get(`${regionIndex(p.x)},${regionIndex(p.z)}`);
      if (region) regions.add(region);
    }
    for (const region of regions) for (const list of region.objects) keepInPlace(list, (o) => !going.has(o));
    this.dropManyFromTier(going);
    this.lastColliderX = NaN;
    return going.size;
  }

  /**
   * How many things put down in play stand in the rooms of the building filed under a key: what a house picked up
   * and moved leaves where it stood. Asked before it is taken up, which lets go of every one of them (`unhost`).
   */
  hostedBy(template: string): number {
    const house = this.placedByKey.get(template);
    if (!house) return 0;
    let n = 0;
    for (const p of this.placedByKey.values()) if (p.host === house) n++;
    return n;
  }

  /** What `hostKeyAt` asks the index with, kept. */
  private readonly hostAsk = { model: '', x: 0, y: 0, z: 0, q: { x: 0, y: 0, z: 0, w: 1 }, contained: true };

  /**
   * The key of the building whose rooms hold a point of the game's frame, by the very rule a thing put down there is
   * hosted (`FurnitureIndex.assign` on its origin), or null. A point in one of its doorways is still that building's (a
   * thing standing there is drawn in every pass, but stands in its rooms all the same), and a mark, which the streamer
   * never files, is asked by its place alike: what a building whose furniture is its own carries when the world editor
   * moves it or takes it out (the interior layout files' wave). Asked of an edit, never in a frame.
   */
  hostKeyAt(x: number, y: number, z: number): string | null {
    const a = this.hostAsk;
    a.x = x;
    a.y = y;
    a.z = z;
    const got = this.furnitureIndex.assign(a, undefined, this.hostAnswer);
    return got.host >= 0 ? (this.hostObjects[got.host]?.template ?? null) : null;
  }

  /**
   * The building standing under a key something was put down in play under, or null (not placed,
   * or placed into a tier that has not loaded, or a thing with no rooms). A building made from a
   * placement carries that placement as its `object`, whichever path built it.
   */
  buildingOf(template: string): Building | null {
    const placed = this.placedByKey.get(template);
    if (!placed) return null;
    for (const b of this.buildings) if (b.object === placed) return b;
    return null;
  }

  /**
   * A building put down in play is being taken up: everything filed under it is let go of. Only things
   * put down in play can stand in such a building (the layout's own furniture was hosted when the world
   * was read, before any house was), so those are the ones walked. Each loses its host, so a mesh made for
   * it later is an ordinary one, and each mesh already standing is drawn on the actor layer in every pass
   * rather than waiting on a building's pass that will never come.
   * A house put down again is a new building, and what was left standing is not filed under it.
   */
  private unhost(house: PlacedObject): void {
    for (const p of this.placedByKey.values()) {
      if (p.host !== house) continue;
      p.host = undefined;
      p.roomsLo = undefined;
      p.roomsHi = undefined;
    }
    const list = this.furnitureByHost.get(house);
    if (!list) return;
    this.furnitureByHost.delete(house);
    for (const g of list) {
      g.hosted = false;
      this.applyFurniture(g);
    }
  }

  /**
   * The placed object standing at a point, within `within` metres on all three axes, nearest first, or null: what a drawn
   * copy is, read off the place its instance matrix puts it (`__debug.aimAt`). A copy is drawn at exactly its object's
   * place, so a few centimetres find it; the console's, never a frame's.
   */
  placedAtPoint(x: number, y: number, z: number, within = 0.05): PlacedObject | null {
    const rx0 = Math.floor((x - within) / REGION);
    const rx1 = Math.floor((x + within) / REGION);
    const rz0 = Math.floor((z - within) / REGION);
    const rz1 = Math.floor((z + within) / REGION);
    let best: PlacedObject | null = null;
    let bestD = within * within;
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const list of region.objects) {
          for (const o of list) {
            const d = (o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2;
            if (d > bestD) continue;
            bestD = d;
            best = o;
          }
        }
      }
    }
    return best;
  }

  /** Where the console finds what a placed object is to the streamer (`__debug.aimAt`): its colliders now, and its host. */
  describePlaced(o: PlacedObject): { colliders: number; solidByRule: boolean; host: string | null; doorway: boolean; rooms: string; layoutIndex: number } {
    const flags = o.hostFlags ?? 0;
    return {
      colliders: this.solidsOf(o),
      solidByRule: collidesByRule(o),
      host: o.host ? o.host.model : null,
      doorway: (flags & HOST_FLAG.doorway) !== 0,
      rooms: o.host ? `${(o.roomsLo ?? 0).toString(2)}|${(o.roomsHi ?? 0).toString(2)}` : '',
      layoutIndex: o.row ?? -1,
    };
  }

  /**
   * Whether the layout already stands a thing of this template within `within` metres of a point (the three axes), in
   * this world's state: what a fitting asks before it is stood (`World.placeProp`'s `unlessStanding`). A template is
   * compared as a name, a server's spelling (no `shared_`) the same as the client's: the screenplay props the snapshot
   * merges into the layout are written again by `fittings` under the server's spelling. Walks only the regions the
   * point's little box touches; asked once a fitting, never on a frame.
   */
  /**
   * The building whose rooms a mesh is one of, and the room (`interior` and its `interiorCell`), or null: what the console's
   * `aimAt` names for a mesh no instance places, since a building's rooms are meshes of their own. Walks every standing
   * building; asked by hand, never on a frame.
   */
  roomMeshOf(mesh: THREE.Object3D): { template: string; model: string; cell: number; cellName: string | null; x: number; z: number } | null {
    for (const b of this.buildings) {
      const i = b.interior.indexOf(mesh as THREE.Mesh);
      if (i < 0) continue;
      const cell = b.interiorCell?.[i] ?? -1;
      const name = b.model.def.cells?.find((c) => c.index === cell)?.name ?? null;
      return { template: b.template, model: b.model.def.id, cell, cellName: name, x: b.x, z: b.z };
    }
    return null;
  }

  /**
   * Whether the world's own layout stands a thing of this template within `within` metres of a point (height counting),
   * a template's two spellings taken as one (`sameTemplateName`): what a fitting the snapshot already merged asks before
   * it is stood a second time (`World.placeProp`'s `unlessStanding`). Only the layout's own objects answer (those with a
   * `row`): a thing put down in play is no reason to skip one, and among such things is the very fitting another run of
   * the fittings has filed and not yet finished standing, which, skipped here and then taken down by its own run once it
   * found itself replaced, left that fitting standing nowhere.
   */
  standsTemplateNear(template: string, x: number, y: number, z: number, within: number): boolean {
    const want = sameTemplateName(template);
    const rx0 = Math.floor((x - within) / REGION);
    const rx1 = Math.floor((x + within) / REGION);
    const rz0 = Math.floor((z - within) / REGION);
    const rz1 = Math.floor((z + within) / REGION);
    const w2 = within * within;
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const list of region.objects) {
          for (const o of list) {
            if (o.row === undefined) continue;
            if ((o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2 > w2) continue;
            if (sameTemplateName(o.template) === want) return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * What the world already has standing within `reach` of a point: each one's place and its own
   * size on the ground.
   *
   * The size is the model's own box and **nothing else**. The snapshot's `radius` is not a size:
   * it is a load distance, kilometres on some worlds, and is the same trap `floraClear.ts` was
   * written for. Measured over the real packs, taking it as a fallback for a thing with no box
   * refused 100% of one world, and the commonest thing "in the way" on another was a cloud of
   * insects -- so an object with no box of its own is in the way of nothing: it is drawn as
   * nothing, and a particle effect is not a thing anybody can walk into whatever its box says.
   *
   * It walks the regions the circle touches rather than the whole world: a planet has tens of
   * thousands of these and this is asked on a keypress, not on a frame. Objects inside a building
   * are left out, since the building around them is standing in the same place and says so itself.
   */
  objectsNear(x: number, z: number, reach: number): { x: number; z: number; radius: number; template: string; model: string; effectsOf?: string; furniture?: 'seat' | 'table' | 'none' }[] {
    const out: { x: number; z: number; radius: number; template: string; model: string; effectsOf?: string; furniture?: 'seat' | 'table' | 'none' }[] = [];
    const span = reach + Math.min(this.largestRadius, COLLIDER_RADIUS_CAP);
    const rx0 = Math.floor((x - span) / REGION);
    const rx1 = Math.floor((x + span) / REGION);
    const rz0 = Math.floor((z - span) / REGION);
    const rz1 = Math.floor((z + span) / REGION);
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const list of region.objects) {
          for (const o of list) {
            if (o.contained) continue;
            const def = this.defOf(o.model, o.pack);
            if (def?.particle) continue;
            // At the size it stands: a permanent row scaled by the editor is in the way of what its scaled box covers.
            const radius = modelReach(o.scale ? this.scaledBoxOf(o) : def?.bounds);
            if (!(radius > 0)) continue;
            const want = radius + reach;
            if ((o.x - x) ** 2 + (o.z - z) ** 2 > want * want) continue;
            // What a thing put down in play really is rides beside the name it is filed under, so whoever
            // asks what kind of thing stands here (the seats of ours) can tell a permanent chair from a crate.
            out.push({ x: o.x, z: o.z, radius, template: o.template, model: o.model, ...(o.effectsOf ? { effectsOf: o.effectsOf } : {}), ...(o.furniture ? { furniture: o.furniture } : {}) });
          }
        }
      }
    }
    // And what lies dormant, of the world's other state: a house is refused on Restuss's ground whichever state the
    // city stands in, or putting one down in the ruins would bury it in a building the next arrival stands. A walk
    // of the list itself, which is a few hundred objects on the one world that has any.
    for (const o of this.dormant) {
      if (o.contained) continue;
      const def = this.defOf(o.model);
      if (def?.particle) continue;
      const radius = modelReach(def?.bounds);
      if (!(radius > 0)) continue;
      const want = radius + reach;
      if ((o.x - x) ** 2 + (o.z - z) ** 2 > want * want) continue;
      out.push({ x: o.x, z: o.z, radius, template: o.template, model: o.model });
    }
    return out;
  }

  /**
   * Every solid placed object whose middle stands inside the rectangle, as a turned box, for the moving air's obstacles
   * (`src/world/volumetrics/airObstacles.ts`): standing in this world's state (never one lying dormant), out of doors
   * (not contained), given collision by the sweep's own rule (`collidesByRule`), with a model box of its own (its two
   * corners taken componentwise, never the snapshot's radius), and neither flora (a canopy's box is not a wall) nor a
   * particle effect; its `top` how far the box stands over the object's origin, nothing buried under it counted. Runtime
   * placements are in the same regions and come with them. `visit` is a kept function and
   * `box` a kept record written afresh for each: nothing is made, and a visit answering false stops the walk.
   *
   * An object whose own box is wider than `roomsOver` either way (its larger half, metres) is visited with each of its
   * rooms after it, `room` set: a compound's one box round its own courtyard is no wall, but the halls round that
   * courtyard are rooms, which the volume must keep its dust out of when it sees them through a door from outside.
   */
  forEachSolidBox(x0: number, z0: number, x1: number, z1: number, box: SolidBox, visit: (box: SolidBox) => boolean, roomsOver = Infinity): void {
    const rx0 = Math.floor(x0 / REGION) - 1;
    const rx1 = Math.floor(x1 / REGION) + 1;
    const rz0 = Math.floor(z0 / REGION) - 1;
    const rz1 = Math.floor(z1 / REGION) + 1;
    const q = solidQ;
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regionsByNumber.get(regionNumber(rx, rz));
        if (!region) continue;
        const lists = region.objects;
        for (let t = 0; t < lists.length; t++) {
          const list = lists[t];
          for (let i = 0; i < list.length; i++) {
            const o = list[i];
            if (o.contained || !collidesByRule(o)) continue;
            const def = this.defOf(o.model, o.pack);
            if (!def || def.particle) continue;
            const b = def.bounds;
            if (!b || !b.min || !b.max || b.min.length < 3 || b.max.length < 3) continue;
            // Flora by the world's own pack, or by the world a row's model came from (a Naboo tree on Tatooine is no wall).
            if (this.floraDefIs(def, o.pack)) continue;
            // At the size it stands (a scaled permanent row's box scaled along its own axes); 1 for everything else.
            const sc = o.scale;
            const ax = sc ? b.min[0] * sc.x : b.min[0];
            const bx = sc ? b.max[0] * sc.x : b.max[0];
            const ay = sc ? b.min[1] * sc.y : b.min[1];
            const by = sc ? b.max[1] * sc.y : b.max[1];
            const az = sc ? b.min[2] * sc.z : b.min[2];
            const bz = sc ? b.max[2] * sc.z : b.max[2];
            const hx = Math.abs(bx - ax) / 2;
            const hz = Math.abs(bz - az) / 2;
            // Its top over its own origin, which stands on its ground line, the higher corner taken (as a room's is): a
            // house's foundation buried 16 m under its doorstep is no part of how tall it stands, and read as the box's
            // whole height a cottage stood 25 m tall and blocked every slab of the air (the third wave's smoke check).
            const top = ay > by ? ay : by;
            if (!(hx > 0.05 && hz > 0.05 && top > 0) || !Number.isFinite(hx + hz + top)) continue;
            // The box's own middle, turned with the object, and its local X axis on the ground.
            q.copy(o.q);
            solidV.set((ax + bx) / 2, 0, (az + bz) / 2).applyQuaternion(q);
            const cx = o.x + solidV.x;
            const cz = o.z + solidV.z;
            if (cx < x0 || cz < z0 || cx > x1 || cz > z1) continue;
            solidV.set(1, 0, 0).applyQuaternion(q);
            const l = Math.sqrt(solidV.x * solidV.x + solidV.z * solidV.z);
            const cos = l > 1e-6 ? solidV.x / l : 1;
            const sin = l > 1e-6 ? solidV.z / l : 0;
            box.x = cx;
            box.z = cz;
            box.hx = hx;
            box.hz = hz;
            box.cos = cos;
            box.sin = sin;
            box.top = top;
            box.room = false;
            this.solidAt = o;
            if (!visit(box)) return;
            // A compound wider than `roomsOver`: its rooms (every cell past its outside, cell 0), each its own box in
            // the building's own frame turned with it, its top the room's over the building's origin, which stands on
            // its ground line. A room under the ground has no top over it and is left out.
            const cells = def.cells;
            if (!cells || !((hx > hz ? hx : hz) > roomsOver)) continue;
            for (let c = 0; c < cells.length; c++) {
              const cell = cells[c];
              if (!(cell.index > 0)) continue;
              const cb = cell.bounds;
              if (!cb || !cb.min || !cb.max || cb.min.length < 3 || cb.max.length < 3) continue;
              const rhx = Math.abs(cb.max[0] - cb.min[0]) / 2;
              const rhz = Math.abs(cb.max[2] - cb.min[2]) / 2;
              const rtop = Math.max(cb.min[1], cb.max[1]);
              if (!(rhx > 0.05 && rhz > 0.05 && rtop > 0) || !Number.isFinite(rhx + rhz + rtop)) continue;
              solidV.set((cb.min[0] + cb.max[0]) / 2, 0, (cb.min[2] + cb.max[2]) / 2).applyQuaternion(q);
              box.x = o.x + solidV.x;
              box.z = o.z + solidV.z;
              box.hx = rhx;
              box.hz = rhz;
              box.cos = cos;
              box.sin = sin;
              box.top = rtop;
              box.room = true;
              if (!visit(box)) return;
            }
          }
        }
      }
    }
  }

  /**
   * Every placed object that stands on the ground near a rectangle of the game's frame, as the sculpt brush needs it
   * (Map-maker II §2.4): its foot (`StandingFoot`) written afresh into `foot` for each and handed to `visit`. **Not
   * `forEachSolidBox`**: that walk is the air's obstacles and leaves out every flora object and every object the size rule
   * gives no collision, so a placed tree or a small prop of the game's would be neither kept off nor carried. Visited here:
   * every object standing in this world's state, out of doors (not contained), not a particle effect -- the game's own by
   * its turned, scaled box, or a placed tree by its trunk (the footprint of its own collision parts, `rowFloraParts`, or for a
   * walk-through extent `trunkRadius`); a building of ours (a permanent row whose model has rooms or a building's mark) and
   * every house and prop a player put down by box; every other permanent row as one to carry. **And what lies dormant**, of
   * the world's other state (Restuss's living city while the ruins stand, or the ruins while it lives), by the same rules,
   * the game's own: a stroke there would otherwise move the ground under a building the next arrival in that state stands,
   * buried or in the air, as `objectsNear` refuses a house on either state's ground for the same reason. A walk's work at a
   * stamp, never a frame's; `visit` answering false stops it.
   */
  forEachStandingFoot(x0: number, z0: number, x1: number, z1: number, foot: StandingFoot, visit: (f: StandingFoot) => boolean): void {
    const rect = { x0, z0, x1, z1 };
    let go = true;
    this.forEachPlacedIn(rect, (o) => (go = this.standingFootOf(o, foot, visit)));
    if (!go) return;
    // What lies dormant: the list itself, a few hundred objects on the one world that has any, by its middle in the rectangle.
    const lx = Math.min(x0, x1);
    const hx = Math.max(x0, x1);
    const lz = Math.min(z0, z1);
    const hz = Math.max(z0, z1);
    for (const o of this.dormant) {
      if (o.x < lx || o.x > hx || o.z < lz || o.z > hz) continue;
      if (!this.standingFootOf(o, foot, visit)) return;
    }
  }

  /** One placed object's foot written into `foot` and handed to `visit` (`forEachStandingFoot`); true to go on walking. */
  private standingFootOf(o: PlacedObject, foot: StandingFoot, visit: (f: StandingFoot) => boolean): boolean {
    if (o.contained) return true;
    const def = this.defOf(o.model, o.pack);
    if (!def || def.particle) return true;
    const ours = o.template.startsWith(PLACEMENT_KEY_PREFIX);
    const runtime = this.runtime.get(o);
    const fold = this.foldOf.get(o);
    const owner: StandingFoot['owner'] = ours ? 'ours' : runtime ? 'player' : 'game';
    const building = !!(runtime?.building || fold?.building) || !!def.cells?.length;
    foot.owner = owner;
    foot.template = o.template;
    foot.x = o.x;
    foot.z = o.z;
    foot.y = o.y;
    foot.r = 0;
    foot.hx = 0;
    foot.hz = 0;
    foot.cos = 1;
    foot.sin = 0;
    if (ours && !building) {
      foot.kind = 'carry';
      return visit(foot);
    }
    const b = def.bounds;
    const sc = o.scale;
    // The game's own tree, by its trunk: its own collision parts' footprint, or the guess's slim trunk for one walked through.
    if (owner === 'game' && this.floraDefIs(def, o.pack)) {
      const model = this.loadedOf(o.model, o.pack);
      const radius = model?.radius ?? (b ? radiusOfBounds(b) : 1);
      const height = model?.height ?? (b ? Math.abs(b.max[1] - b.min[1]) : 1);
      const s = sc ? Math.max(sc.x, sc.y, sc.z) : 1;
      footParts.length = 0;
      const m = footM.compose(footV.set(o.x, o.y, o.z), o.q, sc ?? ONE);
      const parts = rowFloraParts(def, m.elements, s, radius, height, o.y, FLORA_COLLISION, footParts);
      let r = 0;
      for (const p of parts) {
        const reach = Math.hypot(p.x - o.x, p.z - o.z) + (p.kind === 'box' || p.kind === 'mesh' ? Math.hypot(p.hx, p.hz) : p.r);
        if (reach > r) r = reach;
      }
      foot.kind = 'trunk';
      foot.r = parts.length ? r : trunkRadius(radius * s, FLORA_COLLISION);
      return visit(foot);
    }
    if (!b || !b.min || !b.max || b.min.length < 3 || b.max.length < 3) return true;
    const ax = sc ? b.min[0] * sc.x : b.min[0];
    const bx = sc ? b.max[0] * sc.x : b.max[0];
    const az = sc ? b.min[2] * sc.z : b.min[2];
    const bz = sc ? b.max[2] * sc.z : b.max[2];
    const hx = Math.abs(bx - ax) / 2;
    const hz = Math.abs(bz - az) / 2;
    if (!Number.isFinite(hx + hz)) return true;
    solidQ.copy(o.q);
    solidV.set((ax + bx) / 2, 0, (az + bz) / 2).applyQuaternion(solidQ);
    foot.x = o.x + solidV.x;
    foot.z = o.z + solidV.z;
    solidV.set(1, 0, 0).applyQuaternion(solidQ);
    const l = Math.sqrt(solidV.x * solidV.x + solidV.z * solidV.z);
    foot.cos = l > 1e-6 ? solidV.x / l : 1;
    foot.sin = l > 1e-6 ? solidV.z / l : 0;
    foot.hx = hx;
    foot.hz = hz;
    foot.kind = 'box';
    return visit(foot);
  }

  /**
   * Every object filed in the regions a rectangle of the game's frame touches (a region round it either way, for a thing
   * whose middle is just over the edge), handed to `visit` one at a time: what the world editor's aim walks its turned
   * boxes over along its ray. Through `regionsByNumber`, never the string-keyed map, so a frame of it makes nothing;
   * the rectangle is a kept record (a number handed across a call the compiler leaves out is boxed), `visit` is the
   * caller's kept function, and answering false stops the walk.
   */
  forEachPlacedIn(rect: { x0: number; z0: number; x1: number; z1: number }, visit: (o: PlacedObject) => boolean): void {
    const rx0 = Math.floor(Math.min(rect.x0, rect.x1) / REGION) - 1;
    const rx1 = Math.floor(Math.max(rect.x0, rect.x1) / REGION) + 1;
    const rz0 = Math.floor(Math.min(rect.z0, rect.z1) / REGION) - 1;
    const rz1 = Math.floor(Math.max(rect.z0, rect.z1) / REGION) + 1;
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regionsByNumber.get(regionNumber(rx, rz));
        if (!region) continue;
        const lists = region.objects;
        for (let t = 0; t < lists.length; t++) {
          const list = lists[t];
          for (let i = 0; i < list.length; i++) if (!visit(list[i])) return;
        }
      }
    }
  }

  /** Each placed object's model box, looked up once and kept: what the world editor's aim tests its ray against. */
  private readonly boxes = new WeakMap<PlacedObject, { min: number[]; max: number[] } | null>();

  /** A placed object's own model box in its own frame (either corner may come first), or null for one with none. */
  boxOf(o: PlacedObject): { min: number[]; max: number[] } | null {
    let b = this.boxes.get(o);
    if (b === undefined) {
      const def = this.defOf(o.model, o.pack);
      b = def && !def.particle && def.bounds && def.bounds.min.length >= 3 && def.bounds.max.length >= 3 ? def.bounds : null;
      this.boxes.set(o, b);
    }
    return b;
  }

  /** The placed object filed under a key in play (a permanent row's `place/<id>`), or null. */
  placedOf(key: string): PlacedObject | null {
    return this.placedByKey.get(key) ?? null;
  }

  /**
   * Whether the placement filed under a key is a building whose rooms the portal renderer draws (it takes no scale): its
   * building where one stands, on its own meshes or folded into its tier, else its model's entry by the stand's own rule
   * (`standScale`), so a row whose tier has not loaded answers what its stand decided.
   */
  placedHasRooms(key: string): boolean {
    const p = this.placedByKey.get(key);
    if (!p) return false;
    if (this.runtime.get(p)?.building || this.foldOf.get(p)?.building) return true;
    const def = this.defOf(p.model, p.pack);
    return !!def && !def.particle && !!def.cells?.some((c) => c.index > 0) && !!def.portals?.length;
  }

  /** The meshes `editorCopies` hid, per placement, to show again. */
  private readonly editorHidden = new WeakMap<PlacedObject, THREE.Object3D[]>();

  /**
   * The world editor's live picture of a placement made in play while it is moved, turned or scaled (DESIGN.md §2.6):
   * copies of the meshes it draws **now**, on the same geometry, materials and instancing (an instanced mesh of one each,
   * as `addToTier` makes them), so a copy builds no program -- a mesh still waiting on its programs is not copied. A
   * piece drawn with a building's rooms (the furniture's own layer) is copied onto the world's and the actors' layers,
   * which every pass draws and which it is compiled for as well. Hung in the scene, not culled
   * (its sphere is the model's, at its origin); the caller writes their one matrix, and takes them away with
   * `dropEditorCopies`. A basin's water body is not copied.
   */
  editorCopies(key: string): THREE.InstancedMesh[] {
    const p = this.placedByKey.get(key);
    const out: THREE.InstancedMesh[] = [];
    if (!p) return out;
    // A row folded into its tier has no meshes of its own: its copies are made of the bulk's meshes it is drawn by (each it
    // holds a slot in, and its level group's finest level), once the tier's programs exist.
    const fold = this.foldOf.get(p);
    if (fold) {
      if (!fold.tier.ready || fold.hidden === 2) return out;
      for (const s of fold.slots) out.push(this.copyOf(s.mesh));
      if (fold.level) for (const m of fold.level.group.draws[0].meshes) out.push(this.copyOf(m));
      for (const c of out) {
        c.setMatrixAt(0, tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE));
        c.instanceMatrix.needsUpdate = true;
      }
      return out;
    }
    const rec = this.runtime.get(p);
    if (!rec) return out;
    for (const mesh of rec.meshes) {
      const m = mesh as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.visible) continue;
      const c = this.copyOf(m);
      c.instanceMatrix.copy(m.instanceMatrix);
      c.instanceMatrix.needsUpdate = true;
      out.push(c);
    }
    return out;
  }

  /**
   * One copy of a drawn instanced mesh for the editor's live picture, on its geometry, material and layers (a room's
   * furniture's on the world's and the actors', which every pass draws), hung in the scene,
   * never culled, and remembered so a world going takes it out (`editorOut`). Its one matrix is the caller's.
   */
  private copyOf(m: THREE.InstancedMesh): THREE.InstancedMesh {
    const c = new THREE.InstancedMesh(m.geometry, m.material, 1);
    c.layers.mask = m.layers.mask;
    if (m.layers.isEnabled(INTERIOR_LAYER) && !m.layers.isEnabled(0)) {
      c.layers.set(0);
      c.layers.enable(ACTOR_LAYER);
    }
    c.castShadow = m.castShadow;
    c.receiveShadow = m.receiveShadow;
    c.renderOrder = m.renderOrder;
    c.frustumCulled = false;
    c.userData = { ...m.userData };
    this.scene.add(c);
    this.editorOut.add(c);
    return c;
  }

  /**
   * Every copy `editorCopies` handed out and nobody has taken away yet: `dispose` takes them out with the world, since the
   * scene outlives it and a copy left there would draw the next world on this one's freed geometry and materials.
   */
  private readonly editorOut = new Set<THREE.InstancedMesh>();

  /** Copies `editorCopies` made, taken away: out of the scene and their instance buffers let go, never the shared geometry or materials. */
  dropEditorCopies(copies: readonly THREE.InstancedMesh[]): void {
    for (const c of copies) {
      const mine = this.editorOut.delete(c);
      if (!mine && !c.parent) continue;
      c.removeFromParent();
      c.dispose();
    }
  }

  /**
   * A placement's own meshes hidden while the editor's copies stand for it, or shown again: only those that were drawn
   * when they were hidden come back, so one still waiting on its programs is never shown early. Its colliders stay where
   * they are until the row is written and stood again.
   */
  setEditorHidden(key: string, hidden: boolean): void {
    const p = this.placedByKey.get(key);
    if (!p) return;
    // A row folded into its tier: its slots hidden in place (its meshes alone, as a runtime row's are), or shown again.
    const fold = this.foldOf.get(p);
    if (fold) {
      if (hidden) this.hideInPlace(p, false);
      else if (fold.hidden === 1) this.showInPlace(p);
      return;
    }
    if (hidden) {
      const rec = this.runtime.get(p);
      if (!rec || this.editorHidden.has(p)) return;
      const was: THREE.Object3D[] = [];
      for (const m of rec.meshes) {
        if (!m.visible) continue;
        m.visible = false;
        was.push(m);
      }
      this.editorHidden.set(p, was);
      return;
    }
    const was = this.editorHidden.get(p);
    if (!was) return;
    this.editorHidden.delete(p);
    for (const m of was) m.visible = true;
  }

  /**
   * A folded row hidden where it stands (DESIGN.md §2.8), since a copy cannot be taken out of an instanced mesh: at each of
   * its slots a matrix of **scale nought at the copy's own place** is written (never a zero matrix, which would grow the
   * shadow batch's sphere and the mesh's own to the world's origin, where three could no longer cull them per cascade),
   * the matrices it had kept to put back to the bit; its copy in a level group held at nothing; its basin water's meshes
   * hidden. With `whole` (it is taken down: `unplace`) its effects and water are taken away and its building's rooms
   * dropped and the building let go of as well. The tier's instance count is never counted off and no shared mesh is
   * disposed: the slot is still held. Answers whether it was a folded row. Not a frame's work: an edit.
   */
  hideInPlace(o: PlacedObject, whole: boolean): boolean {
    const r = this.foldOf.get(o);
    if (!r) return false;
    // On WebGPU its tier's render bundle is recorded again: a recorded bundle follows no matrix written in place.
    if (GPU.webgpu) GPU.rt!.bundles.dirty(r.tier);
    if (r.hidden === 0) {
      // The slots' own matrices kept, then each written as the copy's place at no size.
      const saved = r.saved ?? (r.saved = new Float32Array(r.slots.length * 16));
      for (let k = 0; k < r.slots.length; k++) {
        const { mesh, i } = r.slots[k];
        const a = mesh.instanceMatrix.array as Float32Array;
        const e = i * 16;
        for (let j = 0; j < 16; j++) saved[k * 16 + j] = a[e + j];
        a[e] = a[e + 1] = a[e + 2] = 0;
        a[e + 4] = a[e + 5] = a[e + 6] = 0;
        a[e + 8] = a[e + 9] = a[e + 10] = 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (r.level) r.level.group.setHidden(r.level.i, true);
      for (const w of r.waters) if (w.h) w.h.mesh.visible = false;
      r.hidden = 1;
    }
    if (whole && r.hidden === 1) {
      if (this.effects) {
        for (const f of r.fx) {
          if (!f.h) continue;
          this.effects.remove(f.h);
          const at = r.tier.effects.indexOf(f.h);
          if (at >= 0) r.tier.effects.splice(at, 1);
          f.h = null;
        }
      }
      for (const w of r.waters) {
        if (!w.h) continue;
        w.h.remove();
        const at = r.tier.waters.indexOf(w.h);
        if (at >= 0) r.tier.waters.splice(at, 1);
        w.h = null;
      }
      const b = r.building;
      if (b) {
        this.dropInterior(b);
        this.buildings.delete(b);
        const at = r.tier.buildings.indexOf(b);
        if (at >= 0) r.tier.buildings.splice(at, 1);
        if (this.lastInside === b) this.lastInside = null;
      }
      r.hidden = 2;
    }
    return true;
  }

  /**
   * A row hidden in place shown again, as `hideInPlace` left it: its slots' matrices put back to the bit, its level copy
   * picked by the next sweep (asked for now), its water's meshes shown, and where it was taken down whole its effects
   * placed again, its water made again (prepared before it shows) and its building stood again, its rooms built by the
   * next interiors sweep. Answers whether there was anything to show. The world editor's live hide given up, and a
   * removal undone (the fifth wave's hidden world objects).
   */
  showInPlace(o: PlacedObject): boolean {
    const r = this.foldOf.get(o);
    if (!r || r.hidden === 0) return false;
    // On WebGPU its tier's render bundle is recorded again: a recorded bundle follows no matrix written in place.
    if (GPU.webgpu) GPU.rt!.bundles.dirty(r.tier);
    const saved = r.saved;
    for (let k = 0; k < r.slots.length; k++) {
      const { mesh, i } = r.slots[k];
      if (!saved) break;
      const a = mesh.instanceMatrix.array as Float32Array;
      const e = i * 16;
      for (let j = 0; j < 16; j++) a[e + j] = saved[k * 16 + j];
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (r.level) {
      r.level.group.setHidden(r.level.i, false);
      this.levelForce = true;
    }
    if (r.hidden === 2) {
      if (this.effects) {
        for (const f of r.fx) {
          if (f.h) continue;
          f.h = this.startFx(o, f.file, f.m, f.contained);
          r.tier.effects.push(f.h);
        }
      }
      const made: THREE.Object3D[] = [];
      for (const w of r.waters) {
        if (w.h || !this.waterSurface) continue;
        const h = this.waterSurface(w.geometry, tmpM.compose(tmpV.set(o.x, o.y, o.z), o.q, o.scale ?? ONE), w.name);
        if (!h) continue;
        w.h = h;
        r.tier.waters.push(h);
        if (this.prepare) {
          h.mesh.visible = false;
          made.push(h.mesh);
        }
      }
      if (made.length && this.prepare) {
        const tier = r.tier;
        void this.prepare(made).then(
          () => {
            if (r.hidden === 0 && r.tier === tier) for (const m of made) m.visible = true;
          },
          () => undefined,
        );
      }
      const b = r.building;
      if (b && !this.buildings.has(b)) {
        this.buildings.add(b);
        r.tier.buildings.push(b);
        this.lastInteriorX = Number.NaN;
      }
    } else if (r.tier.ready) for (const w of r.waters) if (w.h) w.h.mesh.visible = true;
    r.hidden = 0;
    return true;
  }

  // ---- the world's own objects taken away and stood again live (Map-maker II's twelfth wave) -------------------------------

  /**
   * The record a live hide of the world's own object works through (`hideInPlace`), made on demand by a scan of its tier:
   * each bulk mesh and level group holding a copy of it (`copiesOfMesh`, `copiesOfLevel`), its effects and basin water with
   * what places them again (the tier's `made`), its building. Null where its tier is not built (nothing of it stands to hide). An
   * edit's cost, never a frame's.
   */
  private foldRecOf(o: PlacedObject): FoldRec | null {
    const have = this.foldOf.get(o);
    if (have) return have;
    const region = this.regions.get(`${regionIndex(o.x)},${regionIndex(o.z)}`);
    const t = region?.tiers[o.tier];
    if (!t || t === 'loading') return null;
    const rec: FoldRec = { tier: t, slots: [], level: null, fx: [], waters: [], building: null, saved: null, hidden: 0 };
    for (let k = 0; k < t.bulk && k < t.meshes.length; k++) {
      const m = t.meshes[k] as THREE.InstancedMesh;
      const copies = this.copiesOfMesh.get(m);
      if (!copies) continue;
      const i = copies.indexOf(o);
      if (i >= 0) rec.slots.push({ mesh: m, i });
    }
    for (const g of t.levels) {
      const i = this.copiesOfLevel.get(g)?.indexOf(o) ?? -1;
      if (i >= 0) rec.level = { group: g, i };
    }
    const made = t.made?.get(o);
    if (made) {
      rec.fx = made.fx;
      rec.waters = made.waters;
    }
    rec.building = t.buildings.find((b) => b.object === o) ?? null;
    this.foldOf.set(o, rec);
    if (!t.folds) t.folds = new Map();
    t.folds.set(o, rec);
    return rec;
  }

  /** The things standing in a building's rooms (filed under it by the snapshot's own word, or hosted in its room boxes). */
  private containedIn(b: PlacedObject): PlacedObject[] {
    const out: PlacedObject[] = [];
    const at = this.objects.indexOf(b);
    for (const p of this.objects) if (p !== b && p.contained && (p.host === b || (at >= 0 && p.hostIndex === at))) out.push(p);
    return out;
  }

  /**
   * One of the world's own objects taken away live (a landing of the removal file in the world editor): off its region's
   * list, so nothing files, collides, answers or draws it again; hidden in place in its tier as it stands (`hideInPlace`
   * through a record made on demand: its slots at no size, its level copy at nothing, its effects, water, building, rooms
   * and doors taken away); its colliders gone; and with it everything standing in its rooms. Its flora circle stays until
   * the next arrival, as `unplace` warns. Answers how many it took away.
   */
  hideObject(o: PlacedObject): number {
    if (this.disposed || this.hiddenLive.has(o) || !this.objects.includes(o)) return 0;
    let n = 0;
    for (const p of [o, ...(o.contained ? [] : this.containedIn(o))]) {
      if (this.hiddenLive.has(p)) continue;
      this.hiddenLive.add(p);
      this.noteLandmark(p);
      this.lamps?.drop(p);
      n++;
      const region = this.regions.get(`${regionIndex(p.x)},${regionIndex(p.z)}`);
      if (region) {
        const list = region.objects[p.tier];
        const k = list.indexOf(p);
        if (k >= 0) list.splice(k, 1);
      }
      this.removeColliders(p);
      const rec = this.foldRecOf(p);
      if (rec) this.hideInPlace(p, true);
    }
    this.lastColliderX = Number.NaN;
    this.lastInteriorX = Number.NaN;
    return n;
  }

  /**
   * One taken away live stood again (an undo, a removal row taken out): back on its region's list; shown in place where its
   * tier still holds its record, and otherwise filed so it stands with its tier's next build. And what stood in its rooms.
   * Answers how many it stood again.
   */
  showObject(o: PlacedObject): number {
    if (this.disposed || !this.hiddenLive.has(o)) return 0;
    let n = 0;
    const with_ = [o, ...[...this.hiddenLive].filter((p) => p !== o && p.contained && (p.host === o || (p.hostIndex !== undefined && this.objects[p.hostIndex] === o)))];
    for (const p of with_) {
      if (!this.hiddenLive.delete(p)) continue;
      this.noteLandmark(p);
      this.standLamps(p);
      n++;
      const region = this.regionFor(p.x, p.z);
      region.objects[p.tier].push(p);
      if (!this.showInPlace(p)) {
        // Its tier was built again meanwhile (it was filed nowhere then) or is not built: the tier is let go so the next pass
        // builds it with this object back on its list (an edit's cost: its models are loaded and its programs built).
        const t = region.tiers[p.tier];
        if (t && t !== 'loading' && !this.foldOf.get(p)) this.unloadTier(region, p.tier);
      }
    }
    this.lastColliderX = Number.NaN;
    this.lastInteriorX = Number.NaN;
    return n;
  }

  /**
   * One the removal file took away at the arrival stood now (the world editor's unhide of a row it reads): filed as the
   * constructor would have filed it, its region's tier let go so the next pass builds it in, and what stood in its rooms
   * with it. Its flora circle is not given back until the next arrival. Answers how many it stood.
   */
  showArrivalHidden(li: number): number {
    if (this.disposed) return 0;
    const o = this.hiddenAtArrival.find((p) => p.row === li);
    if (!o) return 0;
    const inner = this.hiddenAtArrival.filter((p) => p !== o && this.hiddenIn.get(p) === li);
    // A thing in a room taken away alone names its building by the layout's own index: found again here, where it stands.
    const ownHost = o.contained && this.hiddenIn.has(o) ? this.objectByRow(this.hiddenIn.get(o)!) : null;
    let n = 0;
    for (const p of [o, ...inner]) {
      const k = this.hiddenAtArrival.indexOf(p);
      if (k < 0) continue;
      this.hiddenAtArrival.splice(k, 1);
      this.hiddenIn.delete(p);
      this.objects.push(p);
      this.noteLandmark(p);
      this.standLamps(p);
      // The snapshot's own word on its building, as an index into this list (the furniture hosting of the arrival is not
      // made again: every pass draws it until the next arrival).
      const host = p === o ? ownHost : o;
      const hi = host ? this.objects.indexOf(host) : -1;
      if (hi >= 0) p.hostIndex = hi;
      const region = this.regionFor(p.x, p.z);
      region.objects[p.tier].push(p);
      this.noteFootprint(region, p);
      const t = region.tiers[p.tier];
      if (t && t !== 'loading') this.unloadTier(region, p.tier);
      n++;
    }
    this.lastColliderX = Number.NaN;
    this.lastInteriorX = Number.NaN;
    return n;
  }

  /** Whether an object is taken away now (at the arrival or live). */
  isHidden(o: PlacedObject): boolean {
    return this.hiddenLive.has(o) || this.hiddenAtArrival.includes(o);
  }

  /** The layout's object by its index in the layout's own list (`PlacedObject.row`): filed, dormant or taken away; null for none. */
  objectByRow(li: number): PlacedObject | null {
    if (!this.byRow) {
      const m = new Map<number, PlacedObject>();
      for (const list of [this.objects, this.dormant, this.hiddenAtArrival]) for (const p of list) if (p.row !== undefined && !m.has(p.row)) m.set(p.row, p);
      this.byRow = m;
    }
    // A row stood again since the map was made (`showArrivalHidden`) is the same object, in `objects` now.
    return this.byRow.get(li) ?? null;
  }
  private byRow: Map<number, PlacedObject> | null = null;

  /**
   * The owner's switch on one thing set or taken off live (a landing of the removal file): its colliders let go so the sweep
   * makes them again by the rule in force (`collidesByRule`), at once. Answers whether it moved.
   */
  setSolidOverride(o: PlacedObject, solid: boolean | undefined): boolean {
    if (o.solidOverride === solid) return false;
    if (solid === undefined) delete o.solidOverride;
    else o.solidOverride = solid;
    this.removeColliders(o);
    this.lastColliderX = Number.NaN;
    return true;
  }

  /**
   * Every standing object of these templates let go of its colliders, so the sweep makes them again by the rules now in
   * force (a world's template row or the shared file's moved). Answers how many were let go. An edit's cost.
   */
  refreshSolid(templates: ReadonlySet<string>): number {
    if (!templates.size) return 0;
    const going: PlacedObject[] = [];
    for (const o of this.colliders.keys()) if (templates.has(o.effectsOf ?? o.template)) going.push(o);
    for (const o of going) this.removeColliders(o);
    this.lastColliderX = Number.NaN;
    return going.length;
  }

  /** For the console and the editor: what the removal file took away, at the arrival and since. */
  hiddenReport(): { atArrival: number; live: number } {
    return { atArrival: this.hiddenAtArrival.length, live: this.hiddenLive.size };
  }

  /**
   * A placed object's own client extent in words, as the packs carry it (the world editor's Selected tab, the owner's
   * amendment of 2026-10-31): a flora model's, merged from its world's `flora-collision.json` (`NULL` for one the client
   * walked through); every other model's is not converted, which it says.
   */
  extentWords(o: PlacedObject): string {
    const def = this.defOf(o.model, o.pack) as (PackModelDef & { collision?: { kind: string; shapes: unknown[] } }) | undefined;
    if (!def) return 'its model is not in the packs';
    if (def.particle) return 'an effect: never solid';
    const c = def.collision;
    if (!c) return this.floraDefIs(def, o.pack) ? 'a flora model with no extent converted (the guess)' : "not converted (only the flora's extents are read)";
    return c.shapes.length ? `${c.kind}: ${c.shapes.length} shape${c.shapes.length === 1 ? '' : 's'}` : 'NULL: the client walked through it';
  }

  /** What collides a placed object now and why, in words: the one rule every collider asks (`collidesByRule`). */
  ruleWords(o: PlacedObject): string {
    const solid = collidesByRule(o);
    const why = o.solidOverride !== undefined ? "the owner's switch on it" : o.solid !== undefined ? 'its own word' : solidRuleOf(o.effectsOf ?? o.template) !== undefined ? "its template's row (this world's, else every world's)" : 'its size';
    return `${solid ? 'solid' : 'walked through'}, by ${why}`;
  }

  /**
   * The placed objects within `reach` of a point whose model's own client extent is NULL (the client walked through them), the
   * nearest first, at most `most` (the world editor's Here tab). Asked on a page's render, never a frame.
   */
  nullExtentNear(x: number, z: number, reach: number, most = 30): { o: PlacedObject; d: number }[] {
    const out: { o: PlacedObject; d: number }[] = [];
    this.forEachPlacedIn({ x0: x - reach, z0: z - reach, x1: x + reach, z1: z + reach }, (o) => {
      const def = this.defOf(o.model, o.pack) as (PackModelDef & { collision?: { shapes: unknown[] } }) | undefined;
      if (!def?.collision || def.collision.shapes.length) return true;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d <= reach) out.push({ o, d });
      return true;
    });
    out.sort((a, b) => a.d - b.d);
    return out.slice(0, most);
  }

  /**
   * Every template of this world whose model's own client extent is NULL, with how many copies the layout stands of each, the
   * most first (the world editor's Here tab, the owner's amendment of 2026-10-31: a world's whole list, not only what stands
   * near). Worked out once and kept while the layout's filed list keeps its length (a placement in play adds to it): a page's
   * cost the first time it is asked, never a frame's.
   */
  nullExtentTemplates(): readonly { template: string; count: number }[] {
    if (this.nullTemplates && this.nullTemplatesFor === this.objects.length) return this.nullTemplates;
    const counts = new Map<string, number>();
    for (const o of this.objects) {
      const def = this.defOf(o.model, o.pack) as (PackModelDef & { collision?: { shapes: unknown[] } }) | undefined;
      if (!def?.collision || def.collision.shapes.length) continue;
      const t = o.effectsOf ?? o.template;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    this.nullTemplates = [...counts].map(([template, count]) => ({ template, count })).sort((a, b) => b.count - a.count || (a.template < b.template ? -1 : 1));
    this.nullTemplatesFor = this.objects.length;
    return this.nullTemplates;
  }
  private nullTemplates: { template: string; count: number }[] | null = null;
  private nullTemplatesFor = -1;

  /** A model for the world editor's hand, loaded through whichever pack carries it, `pack` looked in first where given. */
  modelFor(id: string, pack?: AssetPack): Promise<LoadedModel> {
    return this.modelOf(id, pack);
  }

  /** A placed object's model as loaded (out of its own pack first), or null while it is not. */
  loadedModelOf(o: PlacedObject): LoadedModel | null {
    return this.loadedOf(o.model, o.pack);
  }

  /** A look as the streamer carries one (its list and signature), for the world editor's hand; undefined for none. */
  lookOf(mats: readonly RowLook[] | undefined): RowLookSet | undefined {
    return mats && mats.length ? { mats, sig: lookSignature(mats) } : undefined;
  }

  /** A look's donors loaded (the world editor's hand wears it as the row will). */
  loadLook(look: RowLookSet | undefined): Promise<void> {
    return this.loadDonors(look);
  }

  /** The looks' copies an owner held let go of (the world editor's hand, its ghost and what it left behind). */
  releaseLook(owner: object): void {
    this.looks?.release(owner);
  }

  /** Every copy one owner holds held for another too (the editor's ghost leaving its copies behind). */
  shareLook(from: object, to: object): void {
    this.looks?.share?.(from, to);
  }

  /**
   * The world editor's ghost of a loaded model: an instanced mesh of one per primitive, on the model's own geometry and
   * materials, built as a placement made in play is (`addToTier`), so it builds no program the world would not: a
   * portal building's cells left out (its rooms are the portal renderer's), the caster stamped by the same rule, drawn
   * after the water where its material is. Not added to the scene, not shown and not filed: the editor hangs them,
   * prepares them through `prepare`, writes their one matrix every frame (so they are never culled by a stale sphere)
   * and shows them. A basin's water piece is drawn as the model draws it, never as a water body.
   */
  ghostMeshesOf(model: LoadedModel, look?: RowLookSet, owner?: object): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    const flora = this.packFlora(model);
    const rooms = model.interiorBoxes.length > 0 && model.portals.length > 0;
    this.noteMaterials(model);
    for (const prim of model.primitives) {
      if (rooms && prim.cell > 0) continue;
      // A row picked up wears its looks in hand (the seventh wave), held for the hand's `owner` until it lets them go.
      const worn = look && owner && this.looks ? this.looks.wear(owner, prim.material, look.mats, prim.geometry, this.donorOf) : prim.material;
      const mesh = new THREE.InstancedMesh(prim.geometry, worn, 1);
      stampCaster(mesh, model.radius, flora || wearsCard(worn), 0);
      mesh.castShadow = stampedCasts(mesh);
      if (drawsAfterWater(worn)) mesh.renderOrder = 3;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.visible = false;
      out.push(mesh);
    }
    return out;
  }

  /** How many of the layout's objects lie dormant, of a world state this world does not stand in (`worldState.ts`). */
  get dormantCount(): number {
    return this.dormant.length;
  }

  /** How many of the objects standing stand in one world state only (the state this world arrived in). */
  get statedCount(): number {
    return this.statedStanding;
  }

  /** The circles `keepFloraOff` has registered, so the same one asked for twice is kept once. */
  private readonly keptOff = new Set<string>();

  /**
   * Keep the procedural flora off a circle of the game's frame, as a placed object's own footprint does: what
   * a permanent placement's `clear` asks for, registered before the ground is built so a house in a wood
   * stands in its clearing on the first visit. The same circle asked for again (a row stood again unmoved) is
   * kept once. Like every exclusion it reaches only chunks built after it.
   */
  keepFloraOff(x: number, z: number, r: number): void {
    if (!(r > 0) || !Number.isFinite(x) || !Number.isFinite(z)) return;
    const key = `${x},${z},${r}`;
    if (this.keptOff.has(key)) return;
    this.keptOff.add(key);
    const circle = { x, z, r };
    this.addExclusion(circle);
    this.onFloraCircle?.(circle);
  }

  /**
   * Stand one of the world's permanent placements (`src/world/permanent.ts`) out of `from`, filed under its
   * own key at once: whatever stood under the key is taken down first, the pack is stood behind the world when
   * it is not the world's own, its flora circle kept, and it is placed with its model's own box as its radius
   * (`radiusOfBounds`) and its solidity exactly as the row's stand says, three ways (`dressingStandOf` decides
   * it). Synchronous on purpose: `place` files before its first await, so a world's rows are filed in one loop
   * with nothing awaited between the caller's check that this is still its world and the filing, and a key is
   * never filed twice (the seats' lesson). The model loads after, hidden until its programs exist like
   * everything else, and `built` settles once it has (at once where its tier is still to load, whose own build
   * does it). Null when the pack has no such model.
   */
  standPermanent(row: DressingStand, from: AssetPack): StandAnswer | null {
    const def = from.find(row.model);
    if (!def) return null;
    this.unplace(row.key);
    // A world row naming another world (`from`) stands out of that world's pack, looked up there first for this row
    // alone (`useFromPack`), never stood behind the world for every bare id as the gallery and the props are; and so does a
    // row of an imported model (Map-maker II's tenth wave), out of the imports pack that holds it.
    const crossWorld = (!!row.from || !!row.imported) && from !== this.pack;
    // An imported model's own looks (its borrowed pictures) laid under the row's (`withModelLooks`); every other row's are its own.
    const mats = row.imported ? withModelLooks(row.mats, readLooks(def.looks) ?? undefined) : row.mats;
    if (crossWorld) this.useFromPack(from);
    else if (from !== this.pack) this.useGuestPack(from);
    if (row.clear && row.clear > 0) this.keepFloraOff(row.x, row.z, row.clear);
    const sized = this.standScale(row.scale, def, crossWorld ? from : undefined);
    const bounds = def.bounds ? (sized.scale ? scaledBounds(def.bounds, sized.scale) : def.bounds) : null;
    const built = this.place({
      model: row.model,
      template: row.key,
      x: row.x,
      y: row.y,
      z: row.z,
      q: new THREE.Quaternion(row.q[0], row.q[1], row.q[2], row.q[3]),
      // A building's template furniture is filed at a radius of its own (`DressingStand.radius`); every row at its box's.
      radius: row.radius ?? radiusOfBounds(bounds),
      inside: row.inside,
      ...(row.solid !== undefined ? { solid: row.solid } : {}),
      ...(row.effectsOf ? { effectsOf: row.effectsOf } : {}),
      ...(crossWorld ? { pack: from } : {}),
      ...(sized.scale ? { scale: sized.scale } : {}),
      // A permanent row folds into its tier's bulk where its tier is built with its model in (DESIGN.md §2.8): the one
      // caller that asks, so every other placement's path is as it was.
      fold: true,
      // Its looks (the seventh wave), where it has any: drawn in their copies, folded with the copies wearing the same.
      ...(mats && mats.length ? { look: { mats, sig: lookSignature(mats) } } : {}),
      // Its landmark fields (the horizon pass's wave 5b), where it has any: the landmark index reads them.
      ...(row.landmark ? { landmark: true as const } : {}),
      ...(row.drawDistance !== undefined ? { drawDistance: row.drawDistance } : {}),
    });
    // What it counts as for the people (Map-maker II's twelfth wave), where its row says: `World.dataPlacedNear` reads it.
    if (row.furniture) {
      const p = this.placedByKey.get(row.key);
      if (p) p.furniture = row.furniture;
    }
    return { bounds, built, ...(sized.note ? { note: sized.note } : {}) };
  }

  /**
   * The scale a permanent row stands at, and what was set aside of it in words (DESIGN.md §2.7): none at all on a
   * building with rooms (35 sites read a building's matrix with metric constants in its own frame: Map-maker II's
   * audit), one scale (the largest axis) on flora (its collision extent and its sway take one), the three as written on
   * anything else. Absent, or 1 along every axis, is no scale at all, so a row with none stands exactly as it did.
   */
  private standScale(s: readonly [number, number, number] | undefined, def: PackModelDef, pack?: AssetPack): { scale: THREE.Vector3 | null; note: string | null } {
    if (!s || (s[0] === 1 && s[1] === 1 && s[2] === 1)) return { scale: null, note: null };
    const rooms = !def.particle && !!def.cells?.some((c) => c.index > 0) && !!def.portals?.length;
    if (rooms) return { scale: null, note: ROOMS_TAKE_NO_SCALE };
    if ((s[0] !== s[1] || s[1] !== s[2]) && this.floraDefIs(def, pack)) {
      const m = Math.max(s[0], s[1], s[2]);
      return { scale: new THREE.Vector3(m, m, m), note: FLORA_TAKES_ONE_SCALE };
    }
    return { scale: new THREE.Vector3(s[0], s[1], s[2]), note: null };
  }

  private addExclusion(e: Exclusion): void {
    const x0 = Math.floor((e.x - e.r) / CHUNK_SIZE);
    const x1 = Math.floor((e.x + e.r) / CHUNK_SIZE);
    const z0 = Math.floor((e.z - e.r) / CHUNK_SIZE);
    const z1 = Math.floor((e.z + e.r) / CHUNK_SIZE);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = `${cx},${cz}`;
        const list = this.exclusionCells.get(key);
        if (list) list.push(e);
        else this.exclusionCells.set(key, [e]);
      }
    }
  }

  /** Scatter exclusions touching a terrain chunk. */
  exclusionsFor(cx: number, cz: number): Exclusion[] {
    return this.exclusionCells.get(`${cx},${cz}`) ?? [];
  }

  /** The circles touching a terrain chunk that still stand (a thing taken up has let its own go), into `out`, each once. What the grass is kept off. */
  liveExclusionsFor(cx: number, cz: number, out: Exclusion[]): void {
    const list = this.exclusionCells.get(`${cx},${cz}`);
    if (!list) return;
    for (const e of list) if (!this.releasedCircles.has(e) && !out.includes(e)) out.push(e);
  }

  /**
   * Open ground near a point that no object's footprint covers and that `standable` takes (dry and not too steep, the
   * world's own test), or null.
   *
   * What covers a spot is each object's own model box as it stands, turned with it and grown by `pad` (`boxesOver`), never
   * the snapshot's `radius`: that is a load distance of 50 to 7,033 m, and read as a size it covered the whole search on every
   * populated world, so no clear spot was ever found and every arrival with no place of its own stood at its arrival
   * building's own origin. Nor the circle round that box (`PlacedObject.footprint`, the farthest corner from the origin): a
   * starport's is 115 m round its middle, past the search's whole reach, so the four busiest worlds still found nothing
   * (measured: Tatooine, Naboo, Corellia and Talus; the box puts Bestine's arrival just outside its starport). A particle
   * effect and a thing with no box are in nobody's way.
   *
   * With `rank` and no spot both clear and `standable`, the clear spot `rank` puts lowest (a finite rank only): the gentlest
   * dry ground clear of every box (`arrivalSlope`), however steep, before none. Left at the flattest dry spot instead, an
   * arrival stood inside its arrival building's box (Kashyyyk's Kachirho, under its starport's deck), which is what this
   * search is for; a box-clear spot steeper than `steepest` is still outside every building.
   */
  clearSpawn(spawn: THREE.Vector3, heightAt: (x: number, z: number) => number, standable?: (x: number, z: number) => boolean, rank?: (x: number, z: number) => number): THREE.Vector3 | null {
    const reach = CLEAR_SPAWN.reach;
    const pad = CLEAR_SPAWN.pad;
    const blockers = this.boxesOver(spawn.x, spawn.z, reach, pad);
    const clear = (x: number, z: number) => {
      for (const b of blockers) {
        const dx = x - b.x;
        const dz = z - b.z;
        // Into the object's own frame (its turn about the upright, which is every placed thing's but a handful).
        const lx = dx * b.cos - dz * b.sin;
        const lz = dx * b.sin + dz * b.cos;
        if (lx >= b.x0 && lx <= b.x1 && lz >= b.z0 && lz <= b.z1) return false;
      }
      return true;
    };
    let bestRank = Infinity;
    let bestX = 0;
    let bestZ = 0;
    for (let r = 0; r < reach; r += CLEAR_SPAWN.step) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = spawn.x + Math.sin(a) * r;
        const z = spawn.z + Math.cos(a) * r;
        if (clear(x, z)) {
          if (!standable || standable(x, z)) return new THREE.Vector3(x, heightAt(x, z), z);
          if (rank) {
            const k = rank(x, z);
            if (k < bestRank) {
              bestRank = k;
              bestX = x;
              bestZ = z;
            }
          }
        }
        if (r === 0) break;
      }
    }
    return bestRank < Infinity ? new THREE.Vector3(bestX, heightAt(bestX, bestZ), bestZ) : null;
  }

  /**
   * The ground boxes of every outdoor object whose box can reach within `reach` of a point: each one's place, the cosine
   * and sine of its turn about the upright (from its turned x axis, so a tilted thing is read by its heading), and its own
   * model box in its frame, corners taken as extents and grown by `pad` (its scale where a row carries one). What
   * `clearSpawn` tests a spot against; asked once an arrival, never on a frame.
   */
  private boxesOver(x: number, z: number, reach: number, pad: number): { x: number; z: number; cos: number; sin: number; x0: number; x1: number; z0: number; z1: number }[] {
    const out: { x: number; z: number; cos: number; sin: number; x0: number; x1: number; z0: number; z1: number }[] = [];
    const ax = new THREE.Vector3();
    for (const p of this.objects) {
      if (p.contained || !(p.footprint > 0)) continue;
      // Taken away live by the removal file (Map-maker II's twelfth wave): no box to stand clear of.
      if (this.hiddenLive.size && this.hiddenLive.has(p)) continue;
      if (Math.hypot(p.x - x, p.z - z) >= reach + p.footprint + pad) continue;
      const b = this.scaledBoxOf(p);
      if (!b) continue;
      ax.set(1, 0, 0).applyQuaternion(p.q);
      const yaw = Math.atan2(-ax.z, ax.x);
      out.push({
        x: p.x,
        z: p.z,
        cos: Math.cos(yaw),
        sin: Math.sin(yaw),
        x0: Math.min(b.min[0], b.max[0]) - pad,
        x1: Math.max(b.min[0], b.max[0]) + pad,
        z0: Math.min(b.min[2], b.max[2]) - pad,
        z1: Math.max(b.min[2], b.max[2]) + pad,
      });
    }
    return out;
  }

  /** Load what is in range, drop what is not, keep collision around the player. */
  /**
   * What the layout places within `r` metres of a point, whether each is drawable right now, and how many
   * colliders it has this instant (0 for anything that is not solid yet, to its last piece, or never will be).
   */
  describeNear(x: number, z: number, r: number): { template: string; model: string; d: number; radius: number; size: string; tier: number; contained: boolean; inManifest: boolean; loaded: boolean; region: string; regionState: string; colliders: number }[] {
    const out = [];
    for (const o of this.objects) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (d > r) continue;
      const rx = regionIndex(o.x);
      const rz = regionIndex(o.z);
      const region = this.regions.get(`${rx},${rz}`);
      const state = region?.tiers[o.tier];
      // The loaded model's real extent, from its geometry, beside the manifest's radius.
      const loaded = this.loadedOf(o.model, o.pack);
      let size = '';
      if (loaded) {
        const box = new THREE.Box3();
        for (const p of loaded.primitives) {
          if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
          box.union(p.geometry.boundingBox!);
        }
        const v = box.getSize(new THREE.Vector3());
        size = `${v.x.toFixed(2)}x${v.y.toFixed(2)}x${v.z.toFixed(2)} (${loaded.primitives.length} prims)`;
      }
      out.push({ template: o.template, model: o.model, d: Math.round(d), radius: o.radius, size, tier: o.tier, contained: o.contained, inManifest: !!this.defOf(o.model, o.pack), loaded: !!this.loadedOf(o.model, o.pack), region: `${rx},${rz}`, regionState: state === null ? 'not loaded' : state === 'loading' ? 'loading' : state ? 'loaded' : 'no region', colliders: this.solidsOf(o) });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  /**
   * Where one thing put down in play stands in the streamer, for the console: the size tier it is filed in,
   * whether that tier of its region is loaded, how many colliders it has this instant, and whether it stands
   * in a room. Null for a key nothing was put down under. A placement is wanted solid at the update after its
   * tier loads and made in its turn (`makeSolids`), and a query sees it only once the world has stepped after that.
   */
  placedState(key: string): { tier: number; tierLoaded: boolean; colliders: number; contained: boolean } | null {
    const o = this.placedByKey.get(key);
    if (!o) return null;
    const state = this.regions.get(`${regionIndex(o.x)},${regionIndex(o.z)}`)?.tiers[o.tier];
    return { tier: o.tier, tierLoaded: !!state && state !== 'loading', colliders: this.solidsOf(o), contained: o.contained };
  }

  /** How many colliders a thing has, for the console: none until its last piece is in, since begun is not solid. */
  private solidsOf(o: PlacedObject): number {
    return this.wholeAt.has(o) ? this.colliders.get(o)!.length : 0;
  }

  /**
   * What stands round the player brought up to where they are now. `dt` is the frame's time, whose share the solids still to make are
   * given (`SOLID_SHARE`); without one there is no limit, and everything wanted is solid when this returns: behind a loading screen, in
   * a jump's tunnel, and wherever the player has just been put (`World.jumpTo`).
   */
  update(playerPos: THREE.Vector3, inside: Building | null = null, dt = Infinity): void {
    if (this.disposed) return;
    const px = playerPos.x;
    const pz = playerPos.z;
    this.measureReach(playerPos, dt);
    this.updateX = px;
    this.updateY = playerPos.y;
    this.updateZ = pz;
    // 60 m of hysteresis between building and dropping, so this only needs to run as the
    // player moves, not every frame.
    if (Number.isNaN(this.lastInteriorX) || Math.hypot(px - this.lastInteriorX, pz - this.lastInteriorZ) > 8 || inside !== this.lastInside) {
      this.lastInside = inside;
      this.updateInteriors(px, pz, inside);
    }
    // Nearest regions first so the player's surroundings fill in before the horizon.
    const candidates: { region: Region; tier: number; d: number }[] = [];
    const room = this.roomRange();
    for (const region of this.regions.values()) {
      const d = boxDistance(px, pz, region.cx, region.cz);
      // A region a world's permanent rows fall in waits for them to be filed (`holdRegions`).
      const held = this.held.size > 0 && this.held.has(regionNumber(region.rx, region.rz));
      for (let t = 0; t < TIERS.length; t++) {
        const state = region.tiers[t];
        if (!region.objects[t].length) continue;
        const range = this.rangeOf(region, t, room);
        if (d <= range) {
          if (state === null && !held) candidates.push({ region, tier: t, d });
        } else if (state && state !== 'loading' && d > range * UNLOAD_SLACK) {
          this.unloadTier(region, t);
        }
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    for (const c of candidates) {
      if (this.loads >= MAX_CONCURRENT_LOADS) break;
      void this.loadTier(c.region, c.tier);
    }
    if (Number.isNaN(this.lastColliderX) || Math.hypot(px - this.lastColliderX, pz - this.lastColliderZ) > 12) this.sweepSolids(px, pz);
    if (this.solidQueue.length) this.makeSolids(Math.min(dt, SOLID_FRAME) * 1000 * SOLID_SHARE);
  }

  /**
   * How far the player could get in `SOLID_REACH_S`, by the speed they had over the last `SPEED_OVER` seconds, or have had since if
   * that is more, so a start is seen in its first frames. One who is put somewhere else in one frame reads as very fast, and what
   * stands there is made at once, as it should be. Without end where no frame's time is given, and measured afresh from there.
   */
  private measureReach(at: THREE.Vector3, dt: number): void {
    if (!(dt < Infinity) || Number.isNaN(this.updateX)) {
      this.speed = this.gone = this.over = 0;
      this.reach = dt < Infinity ? SOLID_REACH_LEAST : Infinity;
      return;
    }
    const x = at.x - this.updateX;
    const y = at.y - this.updateY;
    const z = at.z - this.updateZ;
    this.gone += Math.sqrt(x * x + y * y + z * z);
    this.over += dt;
    this.reach = Math.max(SOLID_REACH_LEAST, SOLID_REACH_S * Math.max(this.speed, this.gone / Math.max(this.over, SPEED_OVER / 2)));
    if (this.over < SPEED_OVER) return;
    this.speed = this.gone / this.over;
    this.gone = this.over = 0;
  }

  /** Scale the ranges the tiers load out to; what is now out of range drops on the next update, what is in loads. */
  setReach(scale: number): void {
    this.ranges = TIERS.map((t) => t.range * scale);
  }

  /**
   * Hold the tiers of the regions these points of the game's frame fall in from loading (DESIGN.md §2.8): a world's
   * permanent rows, known from its files before the streamer's first update, so they are filed into tiers not yet built
   * and fold into them as the snapshot's own objects do. Every other region loads as it always has, so an arrival is
   * held only where a row stands; a world with no rows holds nothing. A tier of a region newly held that has begun to load
   * already (the frame loop updates a world's streamer from the moment it is made, and an arrival awaits its files and, in
   * space, its effects before it holds) is let go -- one still loading its models stands nothing once they are in, one
   * built is taken down -- and built again with the rows once the region is let go, or the rows filed into it meanwhile
   * would each be drawn on meshes of their own. Answers how many regions are held.
   */
  holdRegions(points: readonly { x: number; z: number }[]): number {
    for (const p of points) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const rx = regionIndex(p.x);
      const rz = regionIndex(p.z);
      const n = regionNumber(rx, rz);
      if (this.held.has(n)) continue;
      this.held.add(n);
      const region = this.regions.get(`${rx},${rz}`);
      if (!region) continue;
      for (let t = 0; t < TIERS.length; t++) {
        const s = region.tiers[t];
        if (s === 'loading') {
          region.tiers[t] = null;
          region.builds[t]++;
        } else if (s) this.unloadTier(region, t);
      }
    }
    return this.held.size;
  }

  /** The held regions let go: their tiers load at the next update, with whatever was filed into them meanwhile. */
  releaseRegions(): void {
    this.held.clear();
  }

  /** How many regions are held now. */
  get heldRegions(): number {
    return this.held.size;
  }

  /**
   * The permanent rows drawn one by one now -- each on meshes of its own (`addToTier`), filed while its tier stood or
   * with a model its tier had not loaded -- how many meshes they make, and what they cost a frame by the measured rate
   * (`FOLD_MS_PER_MESH`): what a Fold now would take off the frame. Counted as the records are made, never walked.
   */
  unfoldedReport(): { rows: number; meshes: number; estMs: number; folded: number; held: number } {
    let hidden = 0;
    for (const r of this.foldOf.values()) if (r.hidden === 2) hidden++;
    return { rows: this.unfoldedRows, meshes: this.unfoldedMeshes, estMs: Math.round(this.unfoldedMeshes * FOLD_MS_PER_MESH * 100) / 100, folded: this.foldOf.size - hidden, held: this.held.size };
  }

  /** How many permanent rows are drawn one by one now (`unfoldedReport`'s rows), read with nothing walked. */
  get unfoldedCount(): number {
    return this.unfoldedRows;
  }

  /** What they cost a frame by the measured rate, milliseconds (`unfoldedReport`'s estimate), read with nothing walked. */
  get unfoldedMs(): number {
    return this.unfoldedMeshes * FOLD_MS_PER_MESH;
  }

  /**
   * The farthest any building's rooms are built from its edge (`interiorBuildRangeMax`): the widest door range
   * the doors' rule allows, plus the lead. Read live, since the door range is a console knob.
   */
  private roomRange(): number {
    return interiorBuildRangeMax();
  }

  /**
   * How far a region's tier loads now (`regionRange`): its own tier's range at the settings' reach, and under
   * the model rule, for a tier holding a building's furniture, at least as far as that building's rooms can
   * be built from (step 6). `room` is `roomRange()`, worked out once by a caller that asks for many.
   */
  private rangeOf(region: Region, t: number, room: number): number {
    return regionRange(this.ranges[t], region.indoor[t], room, this.filing);
  }

  /**
   * For the console (`__debug.placed()`): the rule the world was filed by and the rule asked for now, how many
   * objects each tier holds by the model's own size and by the snapshot's radius, the ranges, how many region
   * tiers are loaded or loading now and how many of them hold furniture whose rooms' range raised them.
   */
  tierReport(): { filing: string; wanted: string; byModel: number[]; bySnapshot: number[]; ranges: number[]; roomRange: number; regionTiers: { loaded: number; loading: number; wanted: number; raised: number }; loadedInstances: number; loadedModels: number } {
    const byModel = TIERS.map(() => 0);
    const bySnapshot = TIERS.map(() => 0);
    for (const o of this.objects) {
      byModel[o.sizeTier]++;
      bySnapshot[o.snapTier]++;
    }
    let loaded = 0;
    let loading = 0;
    let wanted = 0;
    let raised = 0;
    const room = this.roomRange();
    for (const region of this.regions.values()) {
      for (let t = 0; t < TIERS.length; t++) {
        if (!region.objects[t].length) continue;
        wanted++;
        const s = region.tiers[t];
        if (s === 'loading') loading++;
        else if (s) loaded++;
        if (this.rangeOf(region, t, room) > this.ranges[t]) raised++;
      }
    }
    return { filing: this.filing, wanted: PLACED_TUNE.tierRule, byModel, bySnapshot, ranges: this.ranges.slice(), roomRange: room, regionTiers: { loaded, loading, wanted, raised }, loadedInstances: this.loadedInstances, loadedModels: this.loadedModels };
  }

  /**
   * The models the old rule would have loaded within `range` of a point (every region whose box is that near,
   * every tier): each model's id, and whether any of its copies there stands in a building's rooms (drawn in
   * the rooms' pass as well, so warmed for both). Nearest region first, particles and portal rooms left out
   * (the rooms are built, and compiled, with their own building). What `World.warmPlaced` builds programs
   * for behind a loading screen; made on an arrival, never on a frame.
   */
  modelsWithin(px: number, pz: number, range: number): Map<string, boolean> {
    const near: { region: Region; d: number }[] = [];
    for (const region of this.regions.values()) {
      const d = boxDistance(px, pz, region.cx, region.cz);
      if (d <= range) near.push({ region, d });
    }
    near.sort((a, b) => a.d - b.d);
    const out = new Map<string, boolean>();
    // A model's entry is looked up once, not once a copy: `defOf` walks the pack's entries.
    const particles = new Set<string>();
    for (const { region } of near) {
      for (const list of region.objects) {
        for (const o of list) {
          if (particles.has(o.model)) continue;
          const was = out.get(o.model);
          if (was === undefined) {
            if (this.defOf(o.model)?.particle) particles.add(o.model);
            else out.set(o.model, o.contained);
          } else if (o.contained && !was) out.set(o.model, true);
        }
      }
    }
    return out;
  }

  /**
   * The models a path will bring in: every region tier within **its own** range (`rangeOf`, the tier's range at the
   * settings' reach, raised for a building's furniture by its rooms' range) of any of the points, as `update` loads
   * them and `loadedAround` asks of them, each model's id and whether any of its copies there stands in a building's
   * rooms. A race course's legs sampled every `LOADING_TUNE.courseStep` (`App`'s course curtain and need test): its
   * small props from a band 320 m either side and not the 1.7 km disc `modelsWithin` takes about every point, which
   * asked for 583 models and compiled 414 stand-ins on every start of the Dune Loop. Particles and portal rooms left
   * out as there. Made on a start, never on a frame.
   */
  modelsAlong(points: readonly { x: number; z: number }[]): Map<string, boolean> {
    const out = new Map<string, boolean>();
    if (!points.length) return out;
    const room = this.roomRange();
    const particles = new Set<string>();
    for (const region of this.regions.values()) {
      let near = Number.POSITIVE_INFINITY;
      for (const p of points) {
        const d = boxDistance(p.x, p.z, region.cx, region.cz);
        if (d < near) near = d;
      }
      for (let t = 0; t < TIERS.length; t++) {
        const list = region.objects[t];
        if (!list.length || near > this.rangeOf(region, t, room)) continue;
        for (const o of list) {
          if (particles.has(o.model)) continue;
          const was = out.get(o.model);
          if (was === undefined) {
            if (this.defOf(o.model)?.particle) particles.add(o.model);
            else out.set(o.model, o.contained);
          } else if (o.contained && !was) out.set(o.model, true);
        }
      }
    }
    return out;
  }

  /**
   * File every object again by another rule (step 6): every tier is dropped -- the buildings with their rooms
   * and their collision, the furniture, the effects, the water -- and the regions rebuilt, so the next update
   * loads what is in range by the new rule. A thing put down in play is filed again with the rest and goes back
   * into its tier when that loads, as it does on arrival. It takes the floor from under anyone standing on a
   * placed object and the room from under anyone inside one, so the world calls it only behind a loading
   * screen and puts the player back in their room after (`World.refilePlaced`). Answers whether it changed
   * anything. `force` files again under the rule already in force: the world editor's Fold now (DESIGN.md §2.8), after
   * which every tier is built again with the permanent rows filed in it, so they fold into the bulk.
   */
  refile(rule: 'model' | 'snapshot', force = false): boolean {
    if (this.disposed || (rule === this.filingRule && !force)) return false;
    for (const region of this.regions.values()) {
      for (let t = 0; t < TIERS.length; t++) {
        const s = region.tiers[t];
        // A build still loading its models is let go (its count moved), so it stands nothing once they are in, whatever
        // build of the new list has begun by then.
        if (s === 'loading') {
          region.tiers[t] = null;
          region.builds[t]++;
        } else if (s) this.unloadTier(region, t);
      }
    }
    this.filingRule = rule;
    for (const region of this.regions.values()) {
      for (let t = 0; t < TIERS.length; t++) {
        region.objects[t] = [];
        region.indoor[t] = -1;
      }
    }
    for (const p of this.objects) {
      // The world builder's markers are in the list only so the layout's own indices past them still land on their buildings
      // (the constructor files them in no region): filed here, Fold now and the filing switch drew them and made them solid.
      if (isToolOnly(p.template)) continue;
      p.tier = rule === 'snapshot' ? p.snapTier : p.sizeTier;
      // Taken away live by the removal file: filed nowhere again, as the constructor would not have filed it (its record of
      // a hide in place goes with the tier it was made in, and nothing of it is built again).
      if (this.hiddenLive.size && this.hiddenLive.has(p)) continue;
      const region = this.regionFor(p.x, p.z);
      region.objects[p.tier].push(p);
      this.noteFootprint(region, p);
    }
    // Each host's entry looked up once: `defOf` walks the pack's entries.
    const hostDefs = new Map<string, PackModelDef | undefined>();
    for (const p of this.objects) {
      const host = p.host;
      if (!host) continue;
      if (!hostDefs.has(host.model)) hostDefs.set(host.model, this.defOf(host.model));
      this.noteIndoor(p, hostDefs.get(host.model));
    }
    // Everything is to be swept again from scratch: the rooms, the collision.
    this.lastInteriorX = Number.NaN;
    this.lastColliderX = Number.NaN;
    this.lastInside = null;
    return true;
  }

  /**
   * A placed model, loaded (or the load already under way) through whichever pack carries it. A load that fails is
   * noted as a tier's is (`hasFailed`), so what asked for it ahead of its tier (the placed warm, a course curtain) does
   * not ask again for a file nothing in play can mend.
   */
  loadModel(id: string): Promise<LoadedModel> {
    return this.modelOf(id).catch((err: unknown) => {
      this.noteFailed(id, err);
      throw err;
    });
  }

  /** A placed model already loaded, or null. */
  loadedModel(id: string): LoadedModel | null {
    return this.loadedOf(id);
  }

  /** Whether a placed model is known not to load: a missing or broken file, noted once whoever asked for it. */
  hasFailed(id: string): boolean {
    return this.failed.has(id);
  }

  /** A model that would not load, noted once and said once. */
  private noteFailed(id: string, err: unknown): void {
    if (this.failed.has(id)) return;
    this.failed.add(id);
    console.warn(`snapshot model ${id} failed to load: ${err instanceof Error ? err.message : String(err)}`);
  }

  /**
   * Whether every tier that loads at a point (its region within the tier's own range) is loaded:
   * `update`'s own range test, with nothing loading or still to load. A loaded tier stays hidden until
   * its programs are built (`loadTier`), so with `shown` it is asked for that as well: both are what a
   * hyperspace arrival waits for (`World.readyAround`). Nothing allocated.
   */
  loadedAround(px: number, pz: number, shown = false): boolean {
    if (this.disposed) return true;
    const room = this.roomRange();
    for (const region of this.regions.values()) {
      const d = boxDistance(px, pz, region.cx, region.cz);
      for (let t = 0; t < TIERS.length; t++) {
        if (!region.objects[t].length || d > this.rangeOf(region, t, room)) continue;
        const state = region.tiers[t];
        if (state === null || state === 'loading' || (shown && !state.ready)) return false;
      }
    }
    return true;
  }

  /**
   * Whether everything that could be under a point is solid by now (`floorAt` in placedTiers.ts): what a
   * perched body asks (`mobiles/perch.ts`) once its own probe has found nothing under its feet. `built`
   * means nothing is coming and the body may be let down onto the terrain; `coming` that an object whose
   * footprint holds the point is wanted now and its collision is not in yet, or not yet stepped (a collider
   * is invisible to a query until the world has stepped once after it was made); `far` that one is there
   * and the player stands too far off for the streamer to make it solid at all (a small object's tier at
   * the menu's least object reach), which a body waits out with no clock running.
   *
   * Asked of the objects whose own footprints could reach the point, never of whole regions: a tier
   * loading in a region the body is not standing in is nothing to wait for, and a tier the player is too
   * far off to load may well hold the very platform the body stands on. It walks only the regions whose
   * own reach comes to the point, makes nothing, and is asked per perched body four times a second.
   */
  builtAt(x: number, z: number): FloorAnswer {
    if (this.disposed) return 'built';
    this.floorRoom = this.roomRange();
    return floorAt(x, z, this.largestFootprint, this.floorAsk);
  }

  /**
   * How many things are still to be made solid (what a loading screen and a jump wait for), one more where a tier has come in and
   * nobody has yet asked what of it is wanted: a wait that ended between the two would let the player go with a town's walls still to make.
   */
  get collidersPending(): number {
    if (this.disposed) return 0;
    return this.solidQueue.length + (Number.isNaN(this.lastColliderX) ? 1 : 0);
  }

  /** How much of what `settled` waits for is in, 0 to 1 (1 with nothing to wait for). */
  progress(px: number, pz: number, within = 220): number {
    if (this.disposed) return 1;
    let need = 0;
    let have = 0;
    const room = this.roomRange();
    for (const region of this.regions.values()) {
      const d = boxDistance(px, pz, region.cx, region.cz);
      for (let t = 0; t < TIERS.length; t++) {
        if (!region.objects[t].length) continue;
        if (d > Math.min(this.rangeOf(region, t, room), within)) continue;
        need++;
        const state = region.tiers[t];
        if (state !== null && state !== 'loading') have++;
      }
    }
    return need ? have / need : 1;
  }

  /**
   * Whether every region a point can see out to `within` metres has its objects in: what a
   * loading screen waits for before the player is let go, so the ground and the buildings are
   * there to stand on and walk into rather than arriving under the feet.
   */
  settled(px: number, pz: number, within = 220): boolean {
    if (this.disposed) return true;
    const room = this.roomRange();
    for (const region of this.regions.values()) {
      const d = boxDistance(px, pz, region.cx, region.cz);
      for (let t = 0; t < TIERS.length; t++) {
        if (!region.objects[t].length) continue;
        if (d > Math.min(this.rangeOf(region, t, room), within)) continue;
        const state = region.tiers[t];
        if (state === null || state === 'loading') return false;
        // And the placements still being built into it (`addToTier`): a tier counted in before them lifted a loading
        // screen on rows that filled in for minutes after (DESIGN.md §2.8).
        if (state.building > 0) return false;
      }
    }
    return true;
  }

  /**
   * One region's tier: its models loaded, its instances made, and then -- with the loading slot
   * already given back -- its programs built before the meshes are shown.
   *
   * The slot is given back the moment the models are in and instanced, which is where it was given
   * back before there was anything to compile. Held across the compile as well, three tiers whose
   * materials were new would hold all three of `MAX_CONCURRENT_LOADS` for as many frames as they
   * had programs, and no fourth tier would start: a town would fill in behind the player's walk
   * because of a shader queue, which is the opposite of the point.
   */
  private async loadTier(region: Region, tier: number): Promise<void> {
    const loaded = await this.buildTier(region, tier);
    if (!loaded) return;
    // On WebGPU (the GPU port's step 3) its bulk's still meshes are marked for a render bundle before their programs are built.
    if (GPU.webgpu) GPU.rt!.bundles.mark(loaded, loaded.meshes, loaded.bulk, (m) => this.furnitureOfMesh.has(m));
    if (this.prepare && loaded.meshes.length) {
      // The meshes went in hidden: they are shown once their programs exist, so no frame is ever the
      // first to draw a material nothing had built. The tier is already recorded, so an unload while
      // this waits takes them out in the ordinary way and the guard below drops the reveal. What is
      // shown is what was handed over: a thing put down while this waits joins the tier's list with a
      // wait of its own (`addToTierNow`).
      const handed = loaded.meshes.slice();
      try {
        await this.prepare(handed);
      } catch (err) {
        console.warn('snapshot: a tier could not be compiled ahead of its first draw; shown anyway', err);
      }
      if (this.disposed || region.tiers[tier] !== loaded) return;
      for (const mesh of handed) this.reveal(mesh);
      // A folded row hidden in place while its tier was being prepared stays hidden: its water was hidden by its record.
      if (loaded.folds) for (const r of loaded.folds.values()) if (r.hidden !== 0) for (const w of r.waters) if (w.h) w.h.mesh.visible = false;
    }
    // Shown, its still casters go to the shadow batches (with no `prepare` they were shown as they were made).
    if (!this.disposed && region.tiers[tier] === loaded) {
      loaded.ready = true;
      this.batchTier(loaded);
      // On WebGPU what was marked goes under the tier's render bundle now it is shown.
      if (GPU.webgpu) GPU.rt!.bundles.take(loaded, this.scene);
      // The landmark index hands its copies of this tier's objects back at its next sweep, which this asks for (`landmarks.ts`).
      this.tierEpoch++;
    }
  }

  /** What the shadow batches are, for the streamer (`shadowBatches.ts`); null leaves every caster as it was. */
  shadowBatches: ShadowBatches | null = null;

  // ---- The landmark index's half (the horizon pass's wave 5b, `landmarks.ts`) -------------------------------------------------
  // Counters and questions, nothing that files, loads, builds or draws a tier: with no index built the streamer is as it was.

  /** Moves whenever a tier is shown or let go: the index's sweep then runs at once, so a copy is handed over the same frame. */
  tierEpoch = 0;
  /** Moves whenever something that could be a landmark is put down, taken up, taken away or stood again (`noteLandmark`). */
  memberEpoch = 0;

  // ---- The record of lamps' half (`lamps/lamps.ts`) ---------------------------------------------------------------------------

  /** The world's record of lamps, told of every lamp a thing carries as the thing comes and goes, whether its tier is built or not: a lamp is seen from much farther than the post it hangs on. */
  private lamps: Lamps | null = null;

  /** The record handed over, once, as the world stands: every lamp of what is filed now goes into it, and from here on what comes and goes. */
  tellLamps(lamps: Lamps): void {
    this.lamps = lamps;
    // The models that carry a lamp in themselves, by id: few or none. Everything else is asked by its template alone.
    const carry = new Map<string, PackModelDef>();
    for (const pack of [...this.guests, this.pack])
      for (const list of Object.values(pack.manifest.categories))
        for (const d of list) if (d.particle ? lampOf(d.file) : d.effects?.some((e) => lampOf(e.file))) carry.set(d.id, d);
        else carry.delete(d.id);
    for (const p of this.objects) if (!this.hiddenLive.has(p)) this.standLamps(p, p.pack ? undefined : (carry.get(p.model) ?? null));
  }

  /** The lamps a thing carries put into the record: the thing itself where it is an effect alone, its model's effects, and what its client data hangs on it. */
  private standLamps(p: PlacedObject, def: PackModelDef | null = this.defOf(p.model, p.pack) ?? null): void {
    if (!this.lamps || isToolOnly(p.template)) return;
    if (def?.particle) this.standLamp(p, def.file, undefined, p.contained);
    else for (const fx of def?.effects ?? NO_EFFECTS) this.standLamp(p, fx.file, fx.transform, p.contained || (fx.cell ?? 0) > 0, fx.cell);
    for (const fx of this.templateEffects(p.effectsOf ?? p.template, p.pack)) this.standLamp(p, fx.file, fx.transform, p.contained);
  }

  /** One of them, in its glass by the foot of its effect (`placeFx`, `glassAt`), its glass as large as the thing's scale makes it. */
  private standLamp(p: PlacedObject, file: string, transform: number[] | undefined, indoors: boolean, cell = p.cell): void {
    const look = lampOf(file, p.model);
    if (!look) return;
    tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE);
    const g = glassAt(p.model, look);
    tmpV.setFromMatrixPosition(mirroredTransform(transform, tmpLamp));
    tmpV.x += g[0];
    tmpV.y += g[1];
    tmpV.z += g[2];
    tmpV.applyMatrix4(tmpM);
    this.lamps!.put(p, look, tmpV.x, tmpV.y, tmpV.z, glassOf(p.model, look) * (p.scale ? Math.cbrt(p.scale.x * p.scale.y * p.scale.z) : 1), glassShines(p.model, look), indoors, 1, cell);
  }

  /**
   * An effect begun for the thing that carries it. A fire is told what burns, since the thing says it better than the effect: the same small fire is a
   * torch on a pole (`lampOf`). One in a building's rooms is told whose and which, where the file says: a building's own by the effect, a thing's by the thing.
   */
  private startFx(p: PlacedObject, file: string, m: THREE.Matrix4, contained: boolean, cell = p.cell ?? 0): EffectHandle {
    const h = this.effects!.place(file, m, contained);
    const burns = lampOf(file, p.model)?.burns;
    if (burns) h.burns = burns;
    if (contained && cell > 0) {
      h.carrier = p;
      h.cell = cell;
    }
    return h;
  }

  /** Something filed or let go: the index collects again only where it could be a landmark (its size tier the first, or a row's field). */
  private noteLandmark(p: PlacedObject): void {
    if (p.sizeTier === 0 || p.landmark || p.drawDistance !== undefined) this.memberEpoch++;
  }

  /**
   * Every placed thing out in the open that could be a landmark, with its half-span at its scale (`modelSize` of its own box,
   * never the snapshot's radius): what stands in the world's list, less what stands in a room, the world builder's markers, a
   * particle effect, a model no pack carries and anything taken away live. The landmark index asks the rules of each.
   */
  landmarkCandidates(visit: (o: PlacedObject, size: number) => void): void {
    for (const o of this.objects) {
      if (o.contained || isToolOnly(o.template) || this.hiddenLive.has(o)) continue;
      // The size rule's least half-span is never under the first tier's (`LANDMARK_MIN_SIZE_FLOOR`), and a row's size tier is
      // its box at its scale (`place`'s `scaledDef`), so only that tier can meet it: the rest are skipped before a box is scaled.
      if (!o.landmark && o.drawDistance === undefined && o.sizeTier !== 0) continue;
      const def = this.defOf(o.model, o.pack);
      if (!def || def.particle) continue;
      const size = modelSize(this.scaledBoxOf(o));
      visit(o, Number.isFinite(size) ? size : 0);
    }
  }

  /**
   * The same landmarks as the land's own shadow reads them (`landShadow/stampBlockers.ts`): one entry a model, with its file's whole
   * address, and where each copy stands. What casts from afar has nothing to do with what is drawn from afar, so the landmark index's
   * own switch and its reach are not asked. An event's work.
   */
  standingModels(): StandingModel[] {
    const at = new Map<string, { file: string; def: PackModelDef; of: PlacedObject[] }>();
    this.landmarkCandidates((o, size) => {
      if (!isLandmark(size, !!o.landmark, o.drawDistance ?? 0, true, LANDMARK_MIN_SIZE_FLOOR)) return;
      const pack = [o.pack, this.pack, ...this.guests].find((p) => p?.find(o.model));
      const def = pack?.find(o.model);
      if (!pack || !def) return;
      const file = new URL(pack.url(def.file), document.baseURI).href;
      const held = at.get(file);
      if (held) held.of.push(o);
      else at.set(file, { file, def, of: [o] });
    });
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    return [...at.values()].map(({ file, def, of }) => {
      const mats = new Float32Array(of.length * 16);
      const feet = new Float32Array(of.length);
      of.forEach((o, i) => {
        m.compose(v.set(o.x, o.y, o.z), o.q, o.scale ?? one).toArray(mats, i * 16);
        feet[i] = o.y;
      });
      return { file, lods: def.lods?.map(({ level, near, prims }) => ({ level, near, prims })), rooms: !!def.cells?.length, mats, feet };
    });
  }

  /**
   * One piece of a landmark group's lowest level as an instanced mesh with room for `n` copies, made as a tier's are (in its
   * look's copy where its group wears one, after the water for a translucent surface, receiving the sun's shadow) but casting
   * none (Light and shadow's step 3), hidden until its programs exist, in the scene, offered to the exit narrowing. Null for a
   * basin's water, which the water system draws.
   */
  landmarkMesh(owner: object, prim: Primitive, n: number, look: RowLookSet | undefined): THREE.InstancedMesh | null {
    if (isBasinWater(prim.material)) return null;
    const worn = look && this.looks ? this.looks.wear(owner, prim.material, look.mats, prim.geometry, this.donorOf) : prim.material;
    const mesh = new THREE.InstancedMesh(prim.geometry, worn, n);
    standStill(mesh);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (drawsAfterWater(worn)) mesh.renderOrder = 3;
    mesh.name = 'landmark';
    mesh.visible = false;
    mesh.boundingSphere = new THREE.Sphere();
    markNarrowRoot(mesh, mesh.boundingSphere);
    this.scene.add(mesh);
    return mesh;
  }

  /** A landmark group's meshes out of the scene and let go (their geometry and materials are the pack's), its looks' copies released. */
  landmarkDrop(owner: object, meshes: readonly THREE.InstancedMesh[]): void {
    for (const m of meshes) {
      this.scene.remove(m);
      m.dispose();
    }
    this.looks?.release(owner);
  }

  /** Whether this object's own tier is built and shown (the streamer holds it finer than a landmark copy): one lookup. */
  holdsFiner(o: PlacedObject): boolean {
    const region = this.regionsByNumber.get(regionNumber(regionIndex(o.x), regionIndex(o.z)));
    if (!region) return false;
    const t = region.tiers[o.tier];
    return t !== null && t !== 'loading' && t.ready;
  }

  /** Whether a mesh failed to draw and is hidden for good (the portal renderer's quarantine). */
  isBroken(mesh: THREE.Object3D): boolean {
    return isQuarantined(mesh);
  }

  /**
   * A shown tier's still casters handed to the shadow batches: its own instanced meshes of the bulk build that are not
   * a level group's (handed over as their groups), nor furniture, nor of a material that never casts; the batches judge
   * the rest (their side, their cut, their layer) and leave whatever they do not take casting as it always did.
   */
  private batchTier(loaded: LoadedTier): void {
    const sb = this.shadowBatches;
    if (!sb || loaded.batch) return;
    const plain: THREE.InstancedMesh[] = [];
    const n = Math.min(loaded.bulk, loaded.meshes.length);
    for (let i = 0; i < n; i++) {
      const m = loaded.meshes[i] as THREE.InstancedMesh;
      if (!m.isInstancedMesh || this.levelOfMesh.has(m) || this.furnitureOfMesh.has(m) || m.userData.casterRadius === undefined) continue;
      if (!castsShadow(m.material)) continue;
      plain.push(m);
    }
    loaded.batch = sb.take(plain, loaded.levels);
  }

  /** The loading half of a tier, holding one of the streamer's slots for exactly as long as it loads. */
  private async buildTier(region: Region, tier: number): Promise<LoadedTier | null> {
    region.tiers[tier] = 'loading';
    // This build's own count (`Region.builds`): after every await it is the tier's only while the count is still this.
    const build = ++region.builds[tier];
    this.loads++;
    try {
      const objects = region.objects[tier];
      // The models its objects stand on, each loaded once, collected **before** the awaits: by id, and for a row out of
      // another world (`pack`, a permanent row naming `from`) by that pack and id (`modelKey`), looked up in its own pack,
      // so a folded Naboo tree on Tatooine is Naboo's even where Tatooine carries the same id. A row out of another world
      // that is not folded is a placement made in play, built by `addToTier` out of its own pack.
      const wanted = new Map<string, { id: string; pack: AssetPack | undefined }>();
      for (const o of objects) {
        if (o.pack && !o.folded) continue;
        const key = this.modelKey(o);
        if (!wanted.has(key)) wanted.set(key, { id: o.model, pack: o.pack });
        // A folded row's look's donors too (the seventh wave), under keys of their own (`donor|<pack>|<model>`), so the split
        // below sends it to the bulk only with every donor in: none for a row with no look, so `wanted` is as it was.
        if (o.look && o.folded) for (const d of this.donorsOf(o.look)) if (d.pack && !wanted.has(d.key)) wanted.set(d.key, { id: d.id, pack: d.pack });
      }
      const models = new Map<string, LoadedModel>();
      for (const [key, w] of wanted) {
        // Particle effects have no mesh to load; the effect player fetches their descriptions.
        if (this.defOf(w.id, w.pack)?.particle) continue;
        try {
          models.set(key, await this.modelOf(w.id, w.pack));
        } catch (err) {
          // Missing or broken model: its instances are skipped, once noted.
          this.noteFailed(w.id, err);
        }
        if (this.disposed) return null;
      }
      // Let go meanwhile (`refile`, `holdRegions`): the `'loading'` there now may be a newer build's, over a list of its own.
      if (region.tiers[tier] !== 'loading' || region.builds[tier] !== build) return null;
      // Anything a player put down is left out of the bulk build and added one at a time below.
      //
      // The bulk build makes **one instanced mesh per model for every copy of it**, and a copy cannot
      // be taken out of an instanced mesh -- which is the whole reason `addToTier` gives a runtime
      // placement meshes of its own and keeps a `runtime` record so a removal is exact. An object
      // placed before its tier had loaded went in with the bulk instead and had no such record, so
      // `unplace` took nothing out: picking a prop back up left it standing and putting it down again
      // made a second one. Every prop stood on arrival was in exactly that state, since a world is
      // arrived in long before its tiers are built.
      //
      // Except a permanent row (`folded`, DESIGN.md §2.8), which goes into the bulk -- instanced, levelled and batched for
      // the shadow pass with the snapshot's own -- **only when its model was loaded before this split**: the models were
      // collected before the awaits above and the split is of the region's live array after them, so a row filed while the
      // tier was loading whose model nothing else here uses is not in `models`, and the bulk would draw and collide nothing
      // of it. That one takes the runtime path as any placement does. A folded row taken down is hidden in place
      // (`hideInPlace`), which is what keeps the bug above from coming back.
      // A looked row folds only with every donor its look names in as well (the seventh wave): a donor still loading sends it
      // the runtime path, whose own build waits for its donors. A donor no pack here holds, or one that would not load, can
      // never come: the look is refused for it (in words) and the row folds in its own materials.
      const runtimePlaced = objects.filter((o) => this.placedByKey.get(o.template) === o && !(o.folded && models.has(this.modelKey(o)) && (!o.look || this.donorsOf(o.look).every((d) => !d.pack || models.has(d.key) || this.failed.has(d.id)))));
      const runtimeSet = runtimePlaced.length ? new Set(runtimePlaced) : null;
      const bulk = runtimeSet ? objects.filter((o) => !runtimeSet.has(o)) : objects;
      // The tier put together, timed as `__debug.load()`'s scene while a journey is open (`loadTimes.ts`), its rooms below too.
      const tScene = markStart();
      const loaded = this.instance(bulk, models);
      markEnd(ST_SCENE, tScene);
      // The tier's list is the region's own array, runtime placements and all; only the instanced meshes are
      // the bulk's. `place` pushes into it and `unplace` splices out of it, and the collider sweep and
      // `unloadTier` walk it. Left as the bulk's copy, every placement in this tier -- a house, a travel
      // terminal, a fitting, a saved prop -- was drawn and never made solid, since the sweep walks only this.
      loaded.objects = objects;
      region.tiers[tier] = loaded;
      for (const o of runtimePlaced) {
        // The tier unloaded while an earlier placement was being compiled: nothing more goes into it.
        if (region.tiers[tier] !== loaded) return null;
        // Taken away (`unplace`) while an earlier one was being compiled: it is no longer anybody's to build,
        // and meshes made for it now would stand with no key that can reach them.
        if (this.placedByKey.get(o.template) !== o) continue;
        await this.addToTier(loaded, o);
      }
      if (region.tiers[tier] !== loaded) return null;
      // A huge object's collision comes with its tier, never keyed on the player's distance.
      for (const o of objects) if (this.huge.has(o) && !this.colliders.has(o)) this.wantSolid(o);
      // A region that arrives already under the player's nose needs its interiors now.
      const tRooms = markStart();
      for (const b of loaded.buildings) {
        if (Math.hypot(b.x - this.lastInteriorX, b.z - this.lastInteriorZ) - b.radius <= this.interiorRange(b)) this.buildInterior(b);
      }
      markEnd(ST_SCENE, tRooms);
      // What came in after the last sweep is wanted solid at the next update, and made in its turn (`makeSolids`).
      this.lastColliderX = Number.NaN;
      return loaded;
    } finally {
      this.loads--;
      // Only this build's `'loading'`: a newer build's is its own to end.
      if (region.tiers[tier] === 'loading' && region.builds[tier] === build) region.tiers[tier] = null;
    }
  }

  private instance(objects: PlacedObject[], models: Map<string, LoadedModel>): LoadedTier {
    const byModel = new Map<LoadedModel, PlacedObject[]>();
    for (const o of objects) {
      const m = models.get(this.modelKey(o));
      if (m) (byModel.get(m) ?? byModel.set(m, []).get(m)!).push(o);
    }
    const meshes: THREE.Object3D[] = [];
    const buildings: Building[] = [];
    const effects: EffectHandle[] = [];
    const waters: WaterSurfaceHandle[] = [];
    const furniture: LoadedTier['furniture'] = [];
    const levels: LevelGroup[] = [];
    const localFx = new THREE.Matrix4();
    // The tier made first, so a folded row's record names it; its counts are written at the end.
    const loaded: LoadedTier = { meshes, buildings, objects, effects, waters, furniture, levels, instances: 0, bulk: 0, batch: null, folds: null, made: null, building: 0, ready: !this.prepare };
    // What the bulk makes of each permanent row folded into it (`FoldRec`), made the first time it is met: none at all for a
    // tier of snapshot objects alone.
    const folds = new Map<PlacedObject, FoldRec>();
    const foldRec = (p: PlacedObject): FoldRec => {
      let r = folds.get(p);
      if (!r) {
        r = { tier: loaded, slots: [], level: null, fx: [], waters: [], building: null, saved: null, hidden: 0 };
        folds.set(p, r);
        this.foldOf.set(p, r);
      }
      return r;
    };
    // What was made for a copy that is no permanent row, kept on the tier for a live hide's record made on demand
    // (`foldRecOf`), so it goes with the tier.
    const madeOf = (p: PlacedObject): { fx: FoldRec['fx']; waters: FoldRec['waters'] } => {
      if (!loaded.made) loaded.made = new Map();
      let m = loaded.made.get(p);
      if (!m) {
        m = { fx: [], waters: [] };
        loaded.made.set(p, m);
      }
      return m;
    };
    // An effect placed for a copy; a folded row's kept with what places it again (`showInPlace`), and any other copy's for
    // the same (Map-maker II's twelfth wave: the world's own object hidden live). A lamp's flat picture never is: its light is
    // drawn out of the world's record of lamps (`standLamps`).
    const placeFx = (p: PlacedObject, file: string, m: THREE.Matrix4, contained: boolean, cell?: number): void => {
      if (drawnByLamps(file)) return;
      const h = this.startFx(p, file, m, contained, cell);
      effects.push(h);
      if (p.folded) foldRec(p).fx.push({ file, m: m.clone(), contained, h });
      else madeOf(p).fx.push({ file, m: m.clone(), contained, h });
    };
    if (this.effects) {
      for (const o of objects) {
        const def = this.defOf(o.model, o.pack);
        if (!def?.particle || drawnByLamps(def.file)) continue;
        const file = this.effectFile(def, def.file);
        tmpM.compose(tmpV.set(o.x, o.y, o.z), o.q, ONE);
        const h = this.startFx(o, file, tmpM, o.contained);
        effects.push(h);
        if (!o.folded) madeOf(o).fx.push({ file, m: tmpM.clone(), contained: o.contained, h });
      }
    }
    for (const [model, list] of byModel) {
      // A model's attached effects (lamps, fountains, chimneys) play at every placed copy: where its scale puts them, at
      // their own size (`scaleFree`, which hands a matrix with no scale back untouched).
      if (this.effects && model.def.effects?.length) {
        for (const p of list) {
          tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE);
          for (const fx of model.def.effects) placeFx(p, this.effectFile(model.def, fx.file), scaleFree(localFx.multiplyMatrices(tmpM, mirroredTransform(fx.transform, localFx)), p.scale), p.contained || (fx.cell ?? 0) > 0, fx.cell);
        }
      }
      // And what each placed copy's client data hangs on it, which differs between templates that
      // share this model (one streetlamp mesh carries four colours of lamp); a row out of another world, its world's.
      if (this.effects) {
        for (const p of list) {
          const own = this.templateEffects(p.effectsOf ?? p.template, p.pack);
          if (!own.length) continue;
          tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE);
          for (const fx of own) placeFx(p, fx.file, scaleFree(localFx.multiplyMatrices(tmpM, mirroredTransform(fx.transform, localFx)), p.scale), p.contained);
        }
      }
      const isBuilding = model.interiorBoxes.length > 0;
      const flora = this.packFlora(model);
      const built: (Building | null)[] = list.map((p) => {
        if (!isBuilding || p.contained) return null;
        const matrix = new THREE.Matrix4().compose(tmpV.set(p.x, p.y, p.z), p.q, ONE);
        const b: Building = { model, template: p.template, x: p.x, z: p.z, radius: model.radius, roomReach: roomReachOf(model.radius, model.def.cells), matrix, inverse: matrix.clone().invert(), interior: [], interiorBuilt: false, object: p, furniture: this.furnitureList(p) };
        buildings.push(b);
        this.buildings.add(b);
        if (p.folded) foldRec(p).building = b;
        return b;
      });
      // What its pieces are drawn in, and what names a piece by its model (the world editor's look picker).
      this.noteMaterials(model);
      // The copies a look apart (the seventh wave, `lookGroups`): the very list as one group where none wears a look, so a
      // tier with no looked row is built exactly as before; a group's pieces drawn in its look's copies (`wearAll`).
      const builtOf = isBuilding ? new Set<PlacedObject>(list.filter((_, i) => !!built[i])) : null;
      for (const grp of lookGroups(list)) {
      const glist = grp.list;
      const look = grp.look;
      // Step 7: a model whose pack carries the client's lower detail levels has its copies out in the open
      // drawn by a level group, every exterior piece at every level; its copies in a building's rooms keep
      // the finest, drawn with their rooms. A model holding a basin's water is left as it was: the water
      // system takes that piece copy by copy, which a level's shared store cannot follow.
      const levelled = this.levelled(model) ? glist.filter((p) => !p.contained) : null;
      if (levelled && levelled.length) {
        // A group a size (`sizeBuckets`): one, of exactly these copies, wherever none is a scaled row.
        for (const copies of sizeBuckets(levelled)) {
          const g = this.levelGroup(model, copies, meshes, look);
          levels.push(g);
          this.copiesOfLevel.set(g, copies);
          for (let i = 0; i < copies.length; i++) if (copies[i].folded) foldRec(copies[i]).level = { group: g, i };
        }
      }
      for (const prim of model.primitives) {
        // Interiors of portal buildings are drawn per building and per cell by the portal renderer,
        // so each placed building gets its own meshes; a building without portal data draws normally.
        // Those meshes are made only once the player is near (see buildInterior).
        const perBuilding = prim.cell > 0 && model.portals.length > 0;
        let all = perBuilding ? (builtOf ? glist.filter((p) => !builtOf.has(p)) : glist) : glist;
        // The exterior's outdoor copies are the level group's.
        if (levelled && levelled.length && prim.cell <= 0) all = all.filter((p) => p.contained);
        if (!all.length) continue;
        // A fountain's or a pool's water standing out in the open is the water system's: a body per
        // copy, prepared with the tier's own meshes. One in a room stays the model's, since the room
        // pass draws what stands indoors and a world water body is not drawn there. A copy stretched along
        // one axis keeps the model's own water, as a runtime placement's does: a water body is level and round.
        if (this.waterSurface && prim.cell <= 0 && isBasinWater(prim.material)) {
          const before = waters.length;
          const open = all.filter((p) => !p.contained && isUniform(p.scale));
          const refused = this.basinWater(prim, open, model.def.id, waters);
          // The water each folded copy was given, in the order `basinWater` gave it (the copies it did not refuse).
          {
            const no = new Set(refused);
            let k = before;
            for (const p of open) {
              if (no.has(p)) continue;
              const h = waters[k++];
              if (p.folded) foldRec(p).waters.push({ geometry: prim.geometry, name: model.def.id, h });
              else madeOf(p).waters.push({ geometry: prim.geometry, name: model.def.id, h });
            }
          }
          for (let i = before; i < waters.length; i++) meshes.push(waters[i].mesh);
          all = [...all.filter((p) => p.contained || !isUniform(p.scale)), ...refused];
          if (!all.length) continue;
        }
        // Indoor and outdoor copies of one model go in **separate** meshes, because only the indoor
        // ones want the actor layer and a mesh wears its layers whole. One chair in a cantina used
        // to put every chair of that model on the street onto the actor layer as well, which outside
        // a building is drawn over the whole screen with no stencil -- so a chair behind a wall two
        // streets away was drawn through it. And the indoor copies go in one mesh per building that
        // holds them, so each building's furniture can be drawn with its own rooms, and those in no
        // room box, or in a doorway, in one more (`splitCopies`).
        // And a mesh a size (`sizeBuckets`): exactly `all` wherever none is a scaled row.
        for (const sized of sizeBuckets(all))
        for (const { list: instanced, host } of splitCopies<PlacedObject, PlacedObject>(sized)) {
        // Its look's copy where its group wears one (held for each of its copies), the piece's own material otherwise.
        const worn = this.wearAll(instanced, prim.material, prim.geometry, look);
        const mesh = new THREE.InstancedMesh(prim.geometry, worn, instanced.length);
        // It lies at the scene's origin with its copies' places in its instances, for good: nobody asks where it stands.
        standStill(mesh);
        // Its copies, for a live hide's record made on demand (`foldRecOf`).
        this.copiesOfMesh.set(mesh, instanced);
        instanced.forEach((p, i) => {
          // At its scale where it has one (a folded permanent row's), and its slot kept so it can be hidden in place.
          tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, p.scale ?? ONE);
          mesh.setMatrixAt(i, tmpM);
          if (p.folded) foldRec(p).slots.push({ mesh, i });
        });
        // Objects placed inside buildings draw in every pass, like actors, so they show with the room.
        if (instanced[0].contained) mesh.layers.enable(ACTOR_LAYER);
        // Cast by the rule at the size its biggest copy stands (a folded row stood larger; the model's own otherwise).
        stampCaster(mesh, scaledRadius(model.radius, instanced), flora || wearsCard(worn), 0);
        mesh.castShadow = stampedCasts(mesh);
        // A translucent fall or screen draws after the terrain water, which follows the player and
        // so always sorts nearer than this mesh's centre of all its placements.
        if (drawsAfterWater(worn)) mesh.renderOrder = 3;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        // The mesh stands at the scene's origin with its copies' places in its instances, so its own
        // sphere is its sphere in the world: the world pass from inside may leave it out when it misses the exits.
        if (mesh.boundingSphere) markNarrowRoot(mesh, mesh.boundingSphere);
        // Hidden until its programs exist (loadTier shows it); with no `prepare` set it is shown at once, as it always was.
        if (this.prepare) mesh.visible = false;
        this.scene.add(mesh);
        meshes.push(mesh);
        if (host) furniture.push({ g: this.furnitureGroup(mesh, instanced, host), host });
        }
      }
      }
    }
    this.loadedModels += byModel.size;
    this.loadedInstances += objects.length;
    loaded.instances = objects.length;
    loaded.bulk = meshes.length;
    loaded.folds = folds.size ? folds : null;
    return loaded;
  }

  /** Whether each loaded model's pack files it as flora, asked once a model (`packFlora`). */
  private readonly floraOf = new WeakMap<LoadedModel, boolean>();

  /**
   * Whether a placed piece answers to the flora's shadow switches rather than the page's smallest caster. Every piece
   * of a model its pack files as flora does (which takes in the models a world both plants and places: trunk and
   * leaves alike), and otherwise a piece that is itself a leaf card (`wearsCard`), so a town's placed tree's crown
   * follows "Trees cast shadows" and a placed shrub's "Small plants" whatever their pack calls them. It is decided by
   * the piece and not the model: 188 of the packs' 6,796 placed models no pack files as flora wear a card somewhere,
   * Corellia's 55 m geyser rock and 47 m crystal arch, a debris conduit and the Ewok village's tree with its platforms
   * among them, and ruled as one they lost the whole of their shadow, rock and platforms too, to "Trees cast shadows"
   * off. So their solid pieces stay on the smallest caster, and a placed tree its pack does not file keeps its trunk's
   * shadow with the trees switched off, as any solid that size does.
   */
  private packFlora(model: LoadedModel): boolean {
    let f = this.floraOf.get(model);
    if (f === undefined) {
      f = this.pack.isFlora?.(model.def) === true;
      // Whose model it is: an answer is kept only once a pack this streamer knows is the one that loaded it.
      let known = f || this.pack.loaded(model.def.id) === model;
      // A model out of another world (`from`, a Naboo tree on Tatooine) is flora by that world's own word: its pack is
      // the one that loaded it. The union only adds, so every world's own model answers what it answered.
      if (!f) {
        for (const g of this.fromPacks) {
          if (g.loaded(model.def.id) !== model) continue;
          f = g.isFlora?.(model.def) === true;
          known = true;
          break;
        }
      }
      if (!known) for (const g of this.guests) if (g.loaded(model.def.id) === model) known = true;
      // A model of a pack not known yet -- another world's, asked about (the world editor's ghost) before a row of it
      // stood and handed its pack over (`useFromPack`) -- is answered and not kept: kept, its "not flora" outlived the
      // pack's arrival, and the row stood a moment later collided by every triangle of its canopy for the rest of the world.
      if (known) this.floraOf.set(model, f);
    }
    return f;
  }

  /**
   * Every placed copy's shadow worked out again by the casters' rule in force (`shadowCasters.ts`): the page's
   * smallest caster or a flora switch moved. Walks every loaded tier's meshes, which hold what was put down in play
   * as well: a plain mesh by its stamps, a furniture group's own shadow (its draw rule writes the mesh), a level
   * group's finest rule (its own level rule over it). A building's rooms cast by their material alone and are not
   * sized. Answers how many meshes cast after it. Not a frame's work: a slider moved.
   */
  applyCasters(): number {
    let casting = 0;
    for (const region of this.regions.values()) {
      for (const tier of region.tiers) {
        if (!tier || tier === 'loading') continue;
        for (const o of tier.meshes) {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || mesh.userData.casterRadius === undefined || this.levelOfMesh.has(mesh)) continue;
          const want = stampedCasts(mesh);
          const g = this.furnitureOfMesh.get(mesh);
          if (g) {
            g.cast = want;
            this.applyFurniture(g);
          } else if (mesh.castShadow !== want) mesh.castShadow = want;
        }
      }
    }
    for (const g of this.levelGroups) g.setBase((mesh) => stampedCasts(mesh));
    // On WebGPU every render bundle is looked at again: what casts moved.
    if (GPU.webgpu) GPU.rt!.bundles.poke();
    for (const region of this.regions.values()) {
      for (const tier of region.tiers) {
        if (!tier || tier === 'loading') continue;
        for (const o of tier.meshes) if ((o as THREE.Mesh).castShadow && o.visible) casting++;
      }
    }
    return casting;
  }

  /** Whether a model's outdoor copies are drawn at its levels: it carries more than one, and no piece of it is a basin's water the water system takes. */
  private levelled(model: LoadedModel): boolean {
    if (!model.levels || model.levels.length < 2) return false;
    if (this.waterSurface) for (const prim of model.primitives) if (prim.cell <= 0 && isBasinWater(prim.material)) return false;
    return true;
  }

  /**
   * A level group for a model's outdoor copies (`levelGroup.ts`): a mesh per piece of every level, each made as
   * the streamer makes any tier mesh (its shadow by the model's size and the material, its order after the
   * water for a translucent surface, hidden until its programs exist), put in the tier's `meshes` so it is
   * prepared, revealed and unloaded with the rest, and offered to the exit narrowing with its own sphere,
   * which the group keeps to what it draws. Swept at once from the last eye, so a tier loading far off does
   * not draw its finest level for a frame.
   */
  private levelGroup(model: LoadedModel, copies: PlacedObject[], meshes: THREE.Object3D[], look?: RowLookSet): LevelGroup {
    // Measured from what the levels draw: a portal building's levels are its shell cell's, and the whole
    // model's box takes in every room, which under a cave or a bunker runs a hundred metres and more below
    // the door -- measured from that middle, a cave mouth was at its lowest level with the player at it.
    const shell = model.def.cells?.find((c) => c.index === 0)?.bounds;
    const b = shell && shell.min.length >= 3 && shell.max.length >= 3 ? shell : model.def.bounds;
    const centre = new THREE.Vector3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    const radius = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2;
    const made: THREE.InstancedMesh[] = [];
    const flora = this.packFlora(model);
    // Cast by the rule at the size its biggest copy stands (a folded row stood larger; the model's own otherwise).
    const casterRadius = scaledRadius(model.radius, copies);
    const g = new LevelGroup(
      copies,
      model.levels!,
      centre,
      radius,
      (prim, n, level) => {
        // Its look's copy where its group wears one (the seventh wave), held for each of its copies; its own otherwise.
        const worn = this.wearAll(copies, prim.material, prim.geometry, look);
        const mesh = new THREE.InstancedMesh(prim.geometry, worn, n);
        standStill(mesh);
        stampCaster(mesh, casterRadius, flora || wearsCard(worn), level);
        mesh.castShadow = stampedCasts(mesh);
        if (drawsAfterWater(worn)) mesh.renderOrder = 3;
        mesh.receiveShadow = true;
        mesh.name = `level:${model.def.id}`;
        if (this.prepare) mesh.visible = false;
        this.scene.add(mesh);
        meshes.push(mesh);
        made.push(mesh);
        return mesh;
      },
      !this.prepare,
    );
    g.broken = isQuarantined;
    for (const mesh of made) {
      this.levelOfMesh.set(mesh, g);
      if (mesh.boundingSphere) markNarrowRoot(mesh, mesh.boundingSphere);
    }
    this.levelGroups.push(g);
    if (this.levelMeasured) g.sweep(this.levelEyeX, this.levelEyeY, this.levelEyeZ, this.levelScale, this.levelCascadeFar);
    return g;
  }

  /** Every level group standing now (step 7), in a kept list the sweep walks by index (a set's iterator is an object a walk). */
  private readonly levelGroups: LevelGroup[] = [];
  /** The level group a tier mesh belongs to, so its reveal knows it. */
  private readonly levelOfMesh = new WeakMap<THREE.Object3D, LevelGroup>();
  /** Where the level sweep last measured from, with what scale, and its clock. */
  private levelEyeX = 0;
  private levelEyeY = 0;
  private levelEyeZ = 0;
  private levelScale = 1;
  private levelCascadeFar = Number.POSITIVE_INFINITY;
  private levelMeasured = false;
  private levelAge = 0;
  private levelForce = false;
  /** What the level sweeps did, for the console and the frame report. */
  readonly levelStats = { sweeps: 0, repacks: 0, ms: 0 };

  /**
   * Put every outdoor copy of every levelled model at the level the eye picks (step 7): when the eye has moved
   * `sweepMetres` or `sweepSeconds` has gone by, or at once after the switch or a tune moved. `scale` multiplies
   * the client's switch distances (the tune's bias over the ride's, step 8); `cascadeFar` is where the second
   * shadow cascade ends. Nothing allocated.
   */
  sweepLevels(eye: THREE.Vector3, dt: number, scale: number, cascadeFar: number): void {
    if (this.disposed) return;
    this.levelAge += dt;
    const dx = eye.x - this.levelEyeX;
    const dy = eye.y - this.levelEyeY;
    const dz = eye.z - this.levelEyeZ;
    const moved = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (this.levelMeasured && !this.levelForce && scale === this.levelScale && cascadeFar === this.levelCascadeFar && !sweepDue(this.levelAge, moved, LOD_LEVEL_TUNE)) return;
    const t0 = performance.now();
    this.levelEyeX = eye.x;
    this.levelEyeY = eye.y;
    this.levelEyeZ = eye.z;
    this.levelScale = scale;
    this.levelCascadeFar = cascadeFar;
    this.levelMeasured = true;
    this.levelForce = false;
    this.levelAge = 0;
    let repacks = 0;
    const groups = this.levelGroups;
    for (let i = 0; i < groups.length; i++) if (groups[i].sweep(eye.x, eye.y, eye.z, scale, cascadeFar)) repacks++;
    const st = this.levelStats;
    st.sweeps++;
    st.repacks += repacks;
    st.ms = performance.now() - t0;
    // On WebGPU every render bundle is looked at again: a level moved or a level's shadow rule did (`bundles.ts`).
    if (GPU.webgpu) GPU.rt!.bundles.poke();
  }

  /** The levels switch or a tune moved: the next sweep runs whatever the clock says. */
  refreshLevels(): void {
    this.levelForce = true;
  }

  /**
   * For the console (`__debug.lod()`): the level groups standing, their meshes, and the copies at each level
   * position (0 the finest; the last entry drawn at nothing), with what the sweeps have done.
   */
  levelReport(): { groups: number; meshes: number; drawing: number; copies: number; byLevel: number[]; nothing: number; sweeps: number; repacks: number; lastSweepMs: number } {
    const counts = [0, 0, 0, 0];
    let meshCount = 0;
    let drawing = 0;
    let copies = 0;
    for (const g of this.levelGroups) {
      g.countInto(counts);
      copies += g.n;
      for (const m of g.meshes) {
        meshCount++;
        if (m.visible) drawing++;
      }
    }
    return { groups: this.levelGroups.length, meshes: meshCount, drawing, copies, byLevel: counts.slice(0, 3), nothing: counts[3], sweeps: this.levelStats.sweeps, repacks: this.levelStats.repacks, lastSweepMs: Number(this.levelStats.ms.toFixed(3)) };
  }

  /**
   * A furniture mesh: filed under the building whose rooms its copies stand in, with the rooms they can be
   * seen in, the shadow the casters' rule gives it and whether its programs exist yet (with no `prepare` they
   * need not wait). Drawn by its own rule from the moment it is ready.
   */
  private furnitureGroup(mesh: THREE.InstancedMesh, copies: readonly PlacedObject[], host: PlacedObject): FurnitureGroup {
    let lo = 0;
    let hi = 0;
    let any = false;
    for (const p of copies) {
      lo = (lo | (p.roomsLo ?? 0)) >>> 0;
      hi = (hi | (p.roomsHi ?? 0)) >>> 0;
      if ((p.hostFlags ?? 0) & HOST_FLAG.anyRoom) any = true;
    }
    const g: FurnitureGroup = { mesh, lo, hi, any, ready: !this.prepare, routed: false, cast: mesh.castShadow, hosted: true };
    this.furnitureOfMesh.set(mesh, g);
    this.furnitureList(host).push(g);
    // Its layers move with the portal cull and its building: every sweep that compiles it builds both passes' programs.
    markFurniture(mesh);
    this.applyFurniture(g);
    return g;
  }

  /** A group taken out of its building's list, its tier or its placement gone. */
  private dropFurniture(entries: readonly { g: FurnitureGroup; host: PlacedObject }[]): void {
    for (const e of entries) {
      const list = this.furnitureByHost.get(e.host);
      if (!list) continue;
      const i = list.indexOf(e.g);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /**
   * One object into a tier that is already built: `instance` done for a single placement.
   *
   * The difference from `instance` is the one thing that matters here. A tier instances a model
   * once for every copy of it the region holds, and a copy cannot be taken out of an instanced mesh
   * without rewriting it; so a placement made in play gets its own meshes -- an instanced mesh of
   * one, because that is what the pack's materials, the shadow rules and the portal renderer all
   * already expect to be handed -- and `runtime` remembers them so that taking it away is exact.
   */
  private async addToTier(loaded: LoadedTier, p: PlacedObject): Promise<Building | null> {
    // Under way until it is shown or given up: what `settled` waits for within its tier's range.
    loaded.building++;
    try {
      return await this.addToTierNow(loaded, p);
    } finally {
      loaded.building--;
    }
  }

  /** A permanent row drawn on meshes of its own no longer: taken off the unfolded count (`unfoldedRows`). */
  private forgetUnfolded(p: PlacedObject, rec: RuntimeRec): void {
    if (!p.folded) return;
    this.unfoldedRows--;
    this.unfoldedMeshes -= rec.counted;
    rec.counted = 0;
  }

  private async addToTierNow(loaded: LoadedTier, p: PlacedObject): Promise<Building | null> {
    const rec: RuntimeRec = { tier: loaded, meshes: [], building: null, effects: [], waters: [], furniture: [], counted: 0 };
    this.runtime.set(p, rec);
    if (p.folded) this.unfoldedRows++;
    this.loadedInstances++;
    loaded.instances++;
    const def = this.defOf(p.model, p.pack);
    if (def?.particle) {
      // (A lamp's picture is never started, here or below: `placeFx` in `instance`.)
      if (this.effects && !drawnByLamps(def.file)) {
        rec.effects.push(this.startFx(p, this.effectFile(def, def.file), tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, ONE), false));
        loaded.effects.push(...rec.effects);
      }
      return null;
    }
    let model: LoadedModel;
    try {
      model = await this.modelOf(p.model, p.pack);
      // Its look's donors too (the seventh wave), before anything of it is made: none for a row with no look.
      if (p.look) await this.loadDonors(p.look);
    } catch (err) {
      this.noteFailed(p.model, err);
      return null;
    }
    // Taken away again, or its whole tier unloaded, while the model loaded.
    if (this.disposed || this.runtime.get(p) !== rec) return null;
    this.noteMaterials(model);
    // At its scale, where it has one (a permanent row the world editor sized); `ONE` otherwise, exactly as before.
    const scale = p.scale ?? ONE;
    tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, scale);
    if (this.effects && model.def.effects?.length) {
      const localFx = new THREE.Matrix4();
      for (const fx of model.def.effects) if (!drawnByLamps(fx.file)) rec.effects.push(this.startFx(p, this.effectFile(model.def, fx.file), scaleFree(localFx.multiplyMatrices(tmpM, mirroredTransform(fx.transform, localFx)), p.scale), (fx.cell ?? 0) > 0, fx.cell));
    }
    // A thing put down in play carries what its own template's client data hangs on it: a brazier from
    // the Props tab burns, a server-placed torch among the fittings flames.
    const ownFx = this.effects ? this.templateEffects(p.effectsOf ?? p.template, p.pack) : NO_EFFECTS;
    if (this.effects && ownFx.length) {
      const localFx = new THREE.Matrix4();
      for (const fx of ownFx) if (!drawnByLamps(fx.file)) rec.effects.push(this.startFx(p, fx.file, scaleFree(localFx.multiplyMatrices(tmpM, mirroredTransform(fx.transform, localFx)), p.scale), p.contained));
    }
    loaded.effects.push(...rec.effects);
    let building: Building | null = null;
    if (model.interiorBoxes.length > 0) {
      const matrix = new THREE.Matrix4().compose(tmpV.set(p.x, p.y, p.z), p.q, ONE);
      building = { model, template: p.template, x: p.x, z: p.z, radius: model.radius, roomReach: roomReachOf(model.radius, model.def.cells), matrix, inverse: matrix.clone().invert(), interior: [], interiorBuilt: false, object: p, furniture: this.furnitureList(p) };
      loaded.buildings.push(building);
      this.buildings.add(building);
      rec.building = building;
    }
    for (const prim of model.primitives) {
      // A portal building's rooms are drawn per cell by the portal renderer, out of `buildInterior`.
      if (building && prim.cell > 0 && model.portals.length > 0) continue;
      // A basin put down out in the open holds the water system's water, as the world's own do -- at one scale only: a
      // basin stretched along one axis is drawn as the model draws its water, since a water body is level and round.
      if (!p.contained && prim.cell <= 0 && isBasinWater(prim.material) && isUniform(p.scale) && !this.basinWater(prim, [p], model.def.id, rec.waters).length) {
        const h = rec.waters[rec.waters.length - 1];
        loaded.waters.push(h);
        rec.meshes.push(h.mesh);
        continue;
      }
      // Its look's copy where it wears one (the seventh wave, held for it), the piece's own material otherwise.
      const worn = p.look && this.looks ? this.looks.wear(p, prim.material, p.look.mats, prim.geometry, this.donorOf) : prim.material;
      const mesh = new THREE.InstancedMesh(prim.geometry, worn, 1);
      // Moved by hand, it is taken down and stood again on meshes made afresh: this one never moves.
      standStill(mesh);
      mesh.setMatrixAt(0, tmpM.compose(tmpV.set(p.x, p.y, p.z), p.q, scale));
      // A house or a prop put down in play by the same rule as a tier's copies, the page's slider included: at the size
      // it stands, its largest axis (1 with no scale).
      stampCaster(mesh, p.scale ? model.radius * largestAxis(p.scale) : model.radius, this.packFlora(model) || wearsCard(worn), 0);
      mesh.castShadow = stampedCasts(mesh);
      if (drawsAfterWater(worn)) mesh.renderOrder = 3;
      // A thing standing in a room is drawn with the room, which is the actor layer -- the same line
      // the bulk path has. Without it an indoor placement is stencilled out of the room's own pass
      // and can only be seen through a doorway from outside, which is worse than not drawing it.
      if (p.contained) mesh.layers.enable(ACTOR_LAYER);
      mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (mesh.boundingSphere) markNarrowRoot(mesh, mesh.boundingSphere);
      if (this.prepare) mesh.visible = false;
      this.scene.add(mesh);
      rec.meshes.push(mesh);
      loaded.meshes.push(mesh);
      // Standing in a building's room: drawn with that building's rooms, as the layout's own furniture is.
      if (p.contained && p.host) {
        const entry = { g: this.furnitureGroup(mesh, [p], p.host), host: p.host };
        rec.furniture.push(entry);
        loaded.furniture.push(entry);
      }
    }
    // A permanent row drawn on meshes of its own until a fold takes it into its tier: its meshes counted for the bar.
    if (p.folded) {
      rec.counted = rec.meshes.length;
      this.unfoldedMeshes += rec.counted;
    }
    // A house is put down where somebody is standing, so its rooms are wanted now rather than at the
    // next sweep. NaN before the first sweep, which fails the test and leaves it to the sweep. With a
    // prepare, they are made held and compiled with its shell (`buildInterior`'s `hold`), and given to the
    // portal renderer only once their programs exist, as the shell is shown only then.
    const roomsNow = !!building && Math.hypot(building.x - this.lastInteriorX, building.z - this.lastInteriorZ) - building.radius <= this.interiorRange(building);
    const held = building && roomsNow && this.prepare ? this.buildInterior(building, true) : NO_MESHES;
    if (this.prepare && (rec.meshes.length || held.length)) {
      try {
        await this.prepare(held.length ? [...rec.meshes, ...held] : rec.meshes, held.length > 0);
      } catch (err) {
        console.warn('snapshot: an object placed in play could not be compiled ahead of its first draw; shown anyway', err);
      }
      if (this.disposed || this.runtime.get(p) !== rec) return building;
      for (const mesh of rec.meshes) this.reveal(mesh);
      if (building) this.releaseInterior(building);
    }
    if (building && roomsNow && !this.prepare) this.buildInterior(building);
    this.lastColliderX = Number.NaN;
    return building;
  }

  /**
   * `dropFromTier` for many at once: each one's colliders, building, furniture, waters and effects let go as one would be,
   * and its meshes taken out of the scene and out of their tier's list with each list walked once (`keepInPlace`), the
   * scene's children included -- `Object3D.remove` looks each child up in the list, which is a pass a mesh.
   */
  private dropManyFromTier(going: ReadonlySet<PlacedObject>): void {
    const meshes = new Set<THREE.Object3D>();
    const effects = new Set<EffectHandle>();
    const tiers = new Set<LoadedTier>();
    for (const p of going) {
      const rec = this.runtime.get(p);
      this.runtime.delete(p);
      this.removeColliders(p);
      // A row folded into its tier's bulk is hidden where it stands, its slot still held (`hideInPlace`): its look's copies
      // with it, since its slot is still drawn in them, let go of with its tier.
      if (!rec) {
        this.hideInPlace(p, true);
        continue;
      }
      // Its own meshes go, and with them what of its look's copies it held (the seventh wave).
      if (p.look) this.looks?.release(p);
      this.forgetUnfolded(p, rec);
      tiers.add(rec.tier);
      if (rec.building) {
        this.dropInterior(rec.building);
        this.buildings.delete(rec.building);
        const i = rec.tier.buildings.indexOf(rec.building);
        if (i >= 0) rec.tier.buildings.splice(i, 1);
        if (this.lastInside === rec.building) this.lastInside = null;
      }
      for (const mesh of rec.meshes) meshes.add(mesh);
      this.dropFurniture(rec.furniture);
      for (const e of rec.furniture) {
        const i = rec.tier.furniture.indexOf(e);
        if (i >= 0) rec.tier.furniture.splice(i, 1);
      }
      for (const w of rec.waters) {
        w.remove();
        const i = rec.tier.waters.indexOf(w);
        if (i >= 0) rec.tier.waters.splice(i, 1);
      }
      if (this.effects) for (const h of rec.effects) {
        this.effects.remove(h);
        effects.add(h);
      }
      this.loadedInstances--;
      rec.tier.instances--;
    }
    if (!meshes.size && !effects.size) return;
    // Out of the scene in one pass: what `remove` does for each (its parent cleared and told), the list walked once.
    for (const parent of new Set([...meshes].map((m) => m.parent).filter((p): p is THREE.Object3D => !!p))) keepInPlace(parent.children, (c) => !meshes.has(c));
    for (const mesh of meshes) {
      if (mesh.parent) {
        mesh.parent = null;
        mesh.dispatchEvent({ type: 'removed' } as never);
      }
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
    }
    for (const t of tiers) {
      keepInPlace(t.meshes, (m) => !meshes.has(m));
      if (effects.size) keepInPlace(t.effects, (h) => !effects.has(h));
    }
  }

  /** Everything `addToTier` made for one placement, undone. */
  private dropFromTier(p: PlacedObject): void {
    const rec = this.runtime.get(p);
    this.runtime.delete(p);
    this.removeColliders(p);
    // A row folded into its tier's bulk is hidden where it stands, its slot still held (`hideInPlace`).
    if (!rec) {
      this.hideInPlace(p, true);
      return;
    }
    // Its own meshes go, and with them what of its look's copies it held (the seventh wave).
    if (p.look) this.looks?.release(p);
    this.forgetUnfolded(p, rec);
    if (rec.building) {
      this.dropInterior(rec.building);
      this.buildings.delete(rec.building);
      const i = rec.tier.buildings.indexOf(rec.building);
      if (i >= 0) rec.tier.buildings.splice(i, 1);
      if (this.lastInside === rec.building) this.lastInside = null;
    }
    for (const mesh of rec.meshes) {
      this.scene.remove(mesh);
      const i = rec.tier.meshes.indexOf(mesh);
      if (i >= 0) rec.tier.meshes.splice(i, 1);
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
    }
    this.dropFurniture(rec.furniture);
    for (const e of rec.furniture) {
      const i = rec.tier.furniture.indexOf(e);
      if (i >= 0) rec.tier.furniture.splice(i, 1);
    }
    for (const w of rec.waters) {
      w.remove();
      const i = rec.tier.waters.indexOf(w);
      if (i >= 0) rec.tier.waters.splice(i, 1);
    }
    if (this.effects) {
      for (const h of rec.effects) {
        this.effects.remove(h);
        const i = rec.tier.effects.indexOf(h);
        if (i >= 0) rec.tier.effects.splice(i, 1);
      }
    }
    this.loadedInstances--;
    rec.tier.instances--;
  }

  /**
   * Make a building's interior meshes. Geometry and materials are shared with the model, so
   * this is a handful of Object3Ds, not a copy of the mesh; the portal renderer shows them.
   *
   * With `hold` (a building put down in play beside the eye, `addToTier`) the rooms are made into the scene hidden and kept
   * in `interiorHeld`, out of the portal renderer's reach, and handed back for the caller to compile with the building's
   * shell; `releaseInterior` gives them to the portal renderer once their programs exist. Without it, as ever.
   */
  private buildInterior(b: Building, hold = false): THREE.Mesh[] {
    if (b.interiorBuilt) return NO_MESHES;
    b.interiorBuilt = true;
    if (!b.model.portals.length) return NO_MESHES;
    const made: THREE.Mesh[] = [];
    const cells: number[] = [];
    for (const prim of b.model.primitives) {
      if (prim.cell <= 0) continue;
      cells.push(prim.cell);
      const mesh = new THREE.Mesh(prim.geometry, prim.material);
      // Stood at its building's matrix, which is its place in the world: the scene itself lies at the origin.
      standStill(mesh);
      mesh.matrix.copy(b.matrix);
      mesh.matrixWorld.copy(b.matrix);
      mesh.castShadow = castsShadow(prim.material);
      if (drawsAfterWater(prim.material)) mesh.renderOrder = 3;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.layers.set(INTERIOR_LAYER);
      if (!hold) b.interior.push(mesh);
      made.push(mesh);
    }
    if (hold) b.interiorHeld = { meshes: made, cells };
    else b.interiorCell = Int16Array.from(cells);
    // The doors in its doorways, with its rooms: made and prepared out of sight and shown when their
    // programs exist, and taken down with the rooms (`dropInterior`).
    if (this.doorHost) {
      const table = this.doorTableOf(b.model.def);
      if (table) this.doorHost.build(b, table);
    }
    if (!made.length) return made;
    // Into the scene now, hidden, as they always have been: the portal renderer writes `visible`
    // itself for the cells it draws.
    //
    // They were held out of the scene until their programs existed, and that was a hole rather than
    // a late reveal. A tier held back is a thing not yet drawn; a cell held back is a room that is
    // not there -- the colliders are built elsewhere and are already in, so a player who walked in
    // before the queue reached the cells walked into an invisible interior and looked out through
    // the doorway at the world. A tier's reveal is the streamer's to hold and a cell's is not.
    //
    // A room's own materials are its own (the pack clones them so the portal renderer can stencil
    // them apart), so the first building of a kind does bring new programs with it. The compile is
    // asked for anyway, and it has the walk to the door to finish in; if the player beats it, the
    // frame that draws the cell builds the program exactly as it did before any of this, and the
    // frame loop's shader line says so.
    //
    // A building put down in play beside the eye has no walk to the door: the frame it stands is the frame its rooms are
    // seen through its doors and windows, and each room's first draw built its program there and waited on its link (on a
    // fresh profile every gallery house the world editor put down held one frame 300 to 400 ms so). Its rooms are held
    // (`hold`) and compiled with its shell, which is hidden until then too, so the whole house shows at once.
    for (const mesh of made) this.scene.add(mesh);
    if (hold || !this.prepare) return made;
    void this.prepare(made, true).catch((err) => {
      console.warn('snapshot: a building’s rooms could not be compiled ahead of being drawn', err);
    });
    return made;
  }

  /** A building's held rooms (`buildInterior`'s `hold`) given to the portal renderer: their programs exist now. */
  private releaseInterior(b: Building): void {
    const held = b.interiorHeld;
    if (!held) return;
    b.interiorHeld = undefined;
    for (const mesh of held.meshes) b.interior.push(mesh);
    b.interiorCell = Int16Array.from(held.cells);
  }

  /** Drop a building's interior meshes. Shared geometry and materials are left alone. */
  private dropInterior(b: Building): void {
    if (!b.interiorBuilt) return;
    this.doorHost?.drop(b);
    for (const mesh of b.interior) this.scene.remove(mesh);
    // Rooms still held while they compiled (a building taken up before it stood) go with the rest.
    if (b.interiorHeld) for (const mesh of b.interiorHeld.meshes) this.scene.remove(mesh);
    b.interiorHeld = undefined;
    b.interior.length = 0;
    b.interiorCell = undefined;
    b.interiorBuilt = false;
  }

  /**
   * How far from its edge a building's rooms are built: `INTERIOR_RANGE`, or farther for a building
   * whose widest door is drawn from farther away (the door range grows with a door's size, and a big
   * door drawn from 300 m with no rooms built behind it would show nothing through it). Either way
   * `INTERIOR_LEAD` past the door's own range, so the rooms and their programs are there first.
   */
  private interiorRange(b: Building): number {
    return interiorBuildRange(b);
  }

  /**
   * Keep interiors around the player. The building the player is inside always keeps its own,
   * however far its far wings reach, so walking a long hall never empties the room ahead.
   */
  private updateInteriors(px: number, pz: number, inside: Building | null): void {
    this.lastInteriorX = px;
    this.lastInteriorZ = pz;
    for (const b of this.buildings) {
      if (b === inside) {
        this.buildInterior(b);
        continue;
      }
      const edge = Math.hypot(b.x - px, b.z - pz) - b.radius;
      const range = this.interiorRange(b);
      if (edge <= range) this.buildInterior(b);
      else if (edge > range + INTERIOR_DROP - INTERIOR_RANGE) this.dropInterior(b);
    }
  }

  /** Buildings whose interiors are built right now, for the stats line. */
  get interiorCount(): number {
    let n = 0;
    for (const b of this.buildings) if (b.interiorBuilt) n++;
    return n;
  }

  /**
   * What lazy interiors save: meshes built now against the meshes every loaded building would
   * hold if each kept its interior the moment it streamed in. `force` builds them all, to see
   * the cost directly; the next sweep drops them again.
   */
  interiorStats(force = false): { buildings: number; built: number; meshes: number; eagerMeshes: number } {
    let buildings = 0;
    let built = 0;
    let meshes = 0;
    let eagerMeshes = 0;
    for (const b of this.buildings) {
      buildings++;
      if (force) this.buildInterior(b);
      if (b.interiorBuilt) {
        built++;
        meshes += b.interior.length;
      }
      eagerMeshes += b.model.portals.length ? b.model.primitives.filter((pr) => pr.cell > 0).length : 0;
    }
    return { buildings, built, meshes, eagerMeshes };
  }

  private unloadTier(region: Region, tier: number): void {
    const t = region.tiers[tier];
    if (!t || t === 'loading') return;
    // The landmark index takes its copies of this tier's objects up again at its next sweep, this same frame.
    this.tierEpoch++;
    // Its shadow batch goes with it (its geometry and textures; the material is the session's).
    if (t.batch) this.shadowBatches?.drop(t.batch);
    t.batch = null;
    // On WebGPU its render bundle goes first: its meshes back in the scene, where the loop below takes them out.
    if (GPU.webgpu) GPU.rt!.bundles.drop(t);
    for (const b of t.buildings) this.dropInterior(b);
    for (const mesh of t.meshes) {
      this.scene.remove(mesh);
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
    }
    // Its level groups out of the kept list (an unload, not a frame's work).
    if (t.levels.length) {
      const gone = new Set(t.levels);
      let k = 0;
      for (const g of this.levelGroups) if (!gone.has(g)) this.levelGroups[k++] = g;
      this.levelGroups.length = k;
    }
    this.dropFurniture(t.furniture);
    for (const b of t.buildings) this.buildings.delete(b);
    for (const o of t.objects) {
      this.removeColliders(o);
      // Anything placed in play that rode this tier goes with it, and its record with it, or a
      // later removal would take its meshes out twice and count its instance off twice.
      const rec = this.runtime.get(o);
      if (rec) {
        this.forgetUnfolded(o, rec);
        if (o.look) this.looks?.release(o);
      }
      this.runtime.delete(o);
    }
    // What the bulk made of the rows folded into it goes with it (the slots of rows taken down meanwhile among them), and
    // what of their looks' copies they held (the seventh wave): a row taken down whole held its slot's to here.
    if (t.folds) {
      for (const o of t.folds.keys()) {
        this.foldOf.delete(o);
        if (o.look) this.looks?.release(o);
      }
    }
    if (this.effects) for (const h of t.effects) this.effects.remove(h);
    for (const w of t.waters) w.remove();
    // What the tier itself made, not the length of its list: the list is the region's own and can hold a
    // placement the runtime loop skipped or had not reached, which would take the count below nought.
    this.loadedInstances -= t.instances;
    region.tiers[tier] = null;
  }

  /**
   * What is wanted solid round a point: exact collision for the larger objects near the player, let go of as they leave. It only
   * says so (`wantSolid`); `makeSolids` makes it, so that a step which wants a whole palace costs a frame no more than another.
   */
  private sweepSolids(px: number, pz: number): void {
    this.lastColliderX = px;
    this.lastColliderZ = pz;
    // Distances count from an object's edge, not its centre: a palace is wider than the range,
    // and its collision must stay while the player walks its far wings.
    // `keys()` and not the entries: the values are not read here, and destructuring an entry makes
    // a two-element array per object every pass over a map this long.
    for (const o of this.colliders.keys()) {
      // A huge object's collision comes and goes with its tier, not with the player's distance.
      if (this.huge.has(o)) continue;
      if (colliderFar(o, px, pz, UNLOAD_SLACK)) this.removeColliders(o);
    }
    const reach = COLLIDER_RANGE + this.largestRadius;
    const rx0 = Math.floor((px - reach) / REGION);
    const rx1 = Math.floor((px + reach) / REGION);
    const rz0 = Math.floor((pz - reach) / REGION);
    const rz1 = Math.floor((pz + reach) / REGION);
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const t of region.tiers) {
          if (!t || t === 'loading') continue;
          for (const o of t.objects) {
            // The size floor is about the snapshot's tens of thousands of small props. A thing put
            // down in play is a handful of deliberate things, and the one the player walks up to and
            // presses -- a travel terminal, 0.78 m of radius -- is well under it; a seat of ours is
            // never solid, whatever its size.
            if (!collidesByRule(o) || this.colliders.has(o) || this.huge.has(o)) continue;
            if (colliderFar(o, px, pz, 1)) continue;
            this.wantSolid(o);
          }
        }
      }
    }
  }

  /** A thing put in the queue of what is to be made solid: from now on it is begun, and not whole. Nothing where its model is not loaded. */
  private wantSolid(o: PlacedObject): void {
    const model = this.loadedOf(o.model, o.pack);
    if (!model) return;
    this.colliders.set(o, []);
    // Its own size and never its snapshot's radius, which is a load distance: by that a cave 680 m off was at the player's feet.
    const size = largestAxis(o.scale);
    const round = footprintOf(model.def.bounds) * size;
    this.solidQueue.push({ o, flat: footprintOf(model.def.bounds, tiltSin(o.q.x, o.q.z)) * size, round, near: Number.NaN, shell: this.huge.has(o) ? undefined : null, prim: -1, pieces: null, next: 0 });
  }

  /** And taken out of it again: whole, or no longer wanted. */
  private unqueue(o: PlacedObject): void {
    const queue = this.solidQueue;
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].o !== o) continue;
      const last = queue.pop()!;
      if (last.o !== o) queue[i] = last;
      return;
    }
  }

  /**
   * What is wanted made solid, a piece at a time, the soonest reached first: everything the player could reach in the next quarter
   * of a second (`measureReach`) whatever it takes, and of the rest as much as `ms` still holds, but never less than one piece in
   * all, so the queue always ends. One queue, and one maker of pieces for all of it (`makePiece`).
   *
   * The nearest is found by looking through them all, once a thing: a few hundred at the most, where a town comes in.
   */
  private makeSolids(ms: number): void {
    const queue = this.solidQueue;
    const reach = this.reach;
    for (const job of queue) {
      // Two bounds, both short of the true distance, and so the longer one: over the ground, by how far it reaches as it is turned,
      // and through the air, by its farthest corner. A ship high over a town reaches none of it soon.
      const x = job.o.x - this.updateX;
      const y = job.o.y - this.updateY;
      const z = job.o.z - this.updateZ;
      job.near = Math.max(Math.sqrt(x * x + z * z) - job.flat, Math.sqrt(x * x + y * y + z * z) - job.round);
    }
    const until = performance.now() + ms;
    let made = false;
    while (queue.length) {
      let job = queue[0];
      for (const other of queue) if (other.near < job.near) job = other;
      const waits = job.near > reach;
      if (waits && made && performance.now() >= until) return;
      const model = this.loadedOf(job.o.model, job.o.pack);
      // Its model let go of while it waited: wanted again by the next sweep that finds it loaded.
      if (!model) {
        this.removeColliders(job.o);
        continue;
      }
      made = true;
      try {
        while (!this.makePiece(job, model)) if (waits && performance.now() >= until) return;
      } catch (err) {
        // A piece the engine will not have: the thing is let go of, or it would be asked for again every frame, with nothing after it
        // ever made and whoever waits behind a screen waiting for good. The next sweep wants it again.
        this.removeColliders(job.o);
        throw err;
      }
      this.unqueue(job.o);
      this.solidNow(job);
    }
  }

  /** A thing's last piece is made: it is solid, though no question sees that until the world has stepped (`fresh`). */
  private solidNow(job: SolidJob): void {
    const steps = this.physics.steps;
    if (this.freshAt !== steps) this.fresh.length = 0;
    this.freshAt = steps;
    this.fresh.push(job);
    this.wholeAt.set(job.o, steps);
    // One that came to no collider at all (a decal, every triangle degenerate) is cover for nobody.
    if (this.colliders.get(job.o)?.length) this.noteBlocker(job.o);
  }

  /** Everything wanted where the player was last, made solid now: for whoever waits in a hidden tab, where no frame runs `update`. */
  finishSolids(): void {
    if (this.disposed || Number.isNaN(this.updateX)) return;
    if (Number.isNaN(this.lastColliderX)) this.sweepSolids(this.updateX, this.updateZ);
    this.reach = Infinity;
    if (this.solidQueue.length) this.makeSolids(Infinity);
  }

  /**
   * Whether anything whose edge is within `r` metres of a point over the ground is wanted solid and is not yet, or is so new that no
   * question sees it (`Physics.solidsWait`): "there is nothing here" is then no answer yet. For whoever is about to put something
   * down, or to make a ship solid where it is. A tier that has just come in is swept first, so what of it is wanted is known.
   */
  readonly solidsWait = (x: number, z: number, r: number): boolean => {
    if (this.disposed || Number.isNaN(this.updateX)) return false;
    if (Number.isNaN(this.lastColliderX)) this.sweepSolids(this.updateX, this.updateZ);
    for (const job of this.solidQueue) if (jobNear(job, x, z, r)) return true;
    if (this.freshAt === this.physics.steps) for (const job of this.fresh) if (jobNear(job, x, z, r) && this.wholeAt.has(job.o)) return true;
    return false;
  };

  /**
   * The next piece of a thing: planted flora whole, a huge object's shell read, that shell stood, one of its primitives cut up, one
   * of the cuts, and for everything else one primitive, left whole. Answers whether that was the last.
   *
   * A huge object whose model has a shell in the converter's shapes gets that first (it is one closed surface, some tens of
   * milliseconds to read and as many to make, so the one and the other are a piece each): smaller ships meet it in place of the
   * pieces, as they do a flown hull's, and everything else meets the pieces.
   */
  private makePiece(job: SolidJob, model: LoadedModel): boolean {
    const o = job.o;
    const cols = this.colliders.get(o)!;
    if (job.prim < 0) {
      // A permanent row of a flora model (a tree the world editor put down, out of this world or another) is solid as a
      // planting of it is, at the shapes the client authored for it (`rowFloraParts`): its trunk, a rock's cylinders,
      // nothing at all for one the client walked through. Every triangle of a placed tree was a collider, its canopy a
      // ceiling to walk on. Only for permanent rows: the snapshot's own placed trees keep their trimesh unless the knob says
      // `'extent'` (`FLORA_COLLISION.placed`, to compare; changing the world's own trees is not the editor's pass).
      if ((o.template.startsWith(PLACEMENT_KEY_PREFIX) || FLORA_COLLISION.placed === 'extent') && this.packFlora(model)) {
        // At the row's one scale (a flora row's three were taken as its largest when it was stood).
        const m = tmpM.compose(tmpV.set(o.x, o.y, o.z), o.q, o.scale ?? ONE);
        for (const part of rowFloraParts(model.def, m.elements, largestAxis(o.scale), model.radius, model.height, o.y, FLORA_COLLISION)) {
          const col = this.physics.createStaticPart(part);
          if (!col) continue;
          if (o.contained) col.setCollisionGroups(STILL.room);
          cols.push(col);
          this.colliderTemplate.set(col.handle, o.effectsOf ?? o.template);
        }
        return true;
      }
      job.prim = this.nextSolid(o, model, 0);
    }
    if (job.shell === undefined) {
      job.shell = shellOfFile(`${packIdOfRoot((o.pack ?? this.pack).root)}/${model.def.file}`);
      return false;
    }
    if (job.shell && !cols.length) {
      cols.push(standShell(this.physics, job.shell, o, o.q));
      return false;
    }
    const prim = primitiveAt(model, job.prim);
    if (!prim) return true;
    if (!job.pieces) {
      const all = this.trianglesOf(o, prim);
      if (this.huge.has(o)) {
        job.pieces = splitTrimesh(all.vertices, all.indices, HUGE_PIECE_TRIANGLES);
        job.next = 0;
        return false;
      }
      this.standPiece(job, prim, all, cols);
    } else {
      if (job.next < job.pieces.length) this.standPiece(job, prim, job.pieces[job.next++], cols);
      if (job.next < job.pieces.length) return false;
      job.pieces = null;
    }
    job.prim = this.nextSolid(o, model, job.prim + 1);
    return primitiveAt(model, job.prim) === null;
  }

  /** The first of a model's primitives from `i` on that is solid, or the number past the last. */
  private nextSolid(o: PlacedObject, model: LoadedModel, i: number): number {
    for (let prim = primitiveAt(model, i); prim && !this.solidPrimitive(o, prim); prim = primitiveAt(model, i)) i++;
    return i;
  }

  /** Whether a primitive of a thing is ever solid: every rule there is, and the one place they stand. */
  private solidPrimitive(o: PlacedObject, prim: Primitive): boolean {
    const posAttr = prim.geometry.getAttribute('position');
    // Three numbers a vertex, one after another, or they cannot be read as triangles: a converted file's always are.
    if (!posAttr || posAttr.count < 3 || posAttr.itemSize !== 3 || (posAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return false;
    // An imported model's piece drawn and never collided (`-nocol`, `extras.swgNoCollide`): no converted material carries it.
    if (prim.material.userData.swgNoCollide === true) return false;
    // A basin's water drawn by the water system is water and not a floor: every triangle of a model
    // is a collider here, so the fountains' surfaces were paving you stood on, and nothing you do on
    // paving ripples. Left out, you step into the basin and wade as you would anywhere.
    if (this.waterSurface && !o.contained && prim.cell <= 0 && isBasinWater(prim.material)) return false;
    // A decal is a picture laid on what is under it and never a thing to walk on or into: the client's collision
    // extent for every decal appearance is NULL. Made solid, the bombed house's 118 m scorch in Mos Eisley was a table
    // top 0.57 m over the street round it and its 33 m wall decal an invisible wall out through the house's back.
    if (isDecal(prim.material)) return false;
    // Nor is a waterfall's falling water (the owner, 2026-10-31: "the waterfalls shouldn't be collidable"): its piece builds
    // no collider and the rock or the basin it falls over stays solid; a model of nothing but falling water is solid nowhere.
    return !fallingWater(prim.material);
  }

  /** A primitive's triangles, copied out at the size the thing stands. */
  private trianglesOf(o: PlacedObject, prim: Primitive): Triangles {
    const posAttr = prim.geometry.getAttribute('position');
    const idx = prim.geometry.getIndex();
    const indices = idx ? new Uint32Array(idx.array as ArrayLike<number>) : Uint32Array.from({ length: posAttr.count - (posAttr.count % 3) }, (_, i) => i);
    // A scaled row's colliders take the scale baked into their vertices (the engine's trimesh has none of its own), on
    // the copy made here before it is cleaned, so a degenerate triangle is judged at the size it stands.
    const vertices = new Float32Array(posAttr.array as ArrayLike<number>);
    const sc = o.scale;
    if (sc) {
      for (let k = 0; k + 2 < vertices.length; k += 3) {
        vertices[k] *= sc.x;
        vertices[k + 1] *= sc.y;
        vertices[k + 2] *= sc.z;
      }
    }
    return { vertices, indices };
  }

  /** One of a thing's solids stood where the thing stands. */
  private standPiece(job: SolidJob, prim: Primitive, piece: Triangles, cols: R.Collider[]): void {
    const o = job.o;
    // Cleaned and flagged, as every other trimesh in the game is: a degenerate triangle under a character controller is an
    // engine panic after which every call fails. Measured on a town's rooms it costs about sixty per cent more to build and
    // makes the first step after insertion twenty-six times cheaper.
    const clean = cleanTrimesh(piece.vertices, piece.indices);
    // Nothing survived the clean: every triangle was degenerate. That is a mesh with no collision to give rather than an error.
    if (!clean) return;
    const desc = R.ColliderDesc.trimesh(clean.vertices, clean.indices, TRIMESH_FLAGS)
      .setTranslation(o.x, o.y, o.z)
      .setRotation({ x: o.q.x, y: o.q.y, z: o.q.z, w: o.q.w })
      .setFriction(0.8);
    // Building shells and interiors get their own collision groups so someone inside ignores the
    // shell. A thing standing **in** a room is the room's, whatever cell its own primitives claim:
    // a plain prop's are -1, which would leave it met from both sides (`STILL.any`) -- accepted
    // by the player, and also by the weather's roof grid and the outdoor ground test, neither of
    // which has any business finding a chair.
    const groups = o.contained || prim.cell > 0 ? STILL.room : prim.cell === 0 ? STILL.outside : STILL.any;
    desc.setCollisionGroups(job.shell ? leftToShell(groups) : groups);
    const col = this.physics.world.createCollider(desc);
    cols.push(col);
    // A window's pane is a collider nobody sees: the grapple's dart refuses it, and the rope still bends on it.
    if (prim.material.userData.invisible) this.physics.markPane(col.handle, true);
    // The template it really is, which is what its surface is looked up by: a thing put down in play is
    // filed under a name of its own and carries its template beside it, so a permanent crate, a saved prop
    // and a fitting are heard as what they are.
    this.colliderTemplate.set(col.handle, o.effectsOf ?? o.template);
  }

  /**
   * The placed flora's colliders made again by the rule in force (`FLORA_COLLISION.placed` moved, `__debug.flora({
   * collision: { placed } })`): every placed object of a flora model with collision now let go, and wanted again at the
   * next update, to be made in its turn (`makeSolids`). A console's work, never a frame's. Answers how many were let go.
   */
  refreshPlacedFlora(): number {
    const going: PlacedObject[] = [];
    for (const o of this.colliders.keys()) {
      const m = this.loadedOf(o.model, o.pack);
      if (m && this.packFlora(m)) going.push(o);
    }
    for (const o of going) this.removeColliders(o);
    this.lastColliderX = Number.NaN;
    return going.length;
  }

  private removeColliders(o: PlacedObject): void {
    const cols = this.colliders.get(o);
    if (!cols) return;
    // Not whole: it waits, begun or not, and is waited for no more.
    if (!this.wholeAt.delete(o)) this.unqueue(o);
    // (A huge object's shell is the first of them.)
    if (cols.length && this.huge.has(o)) forgetShell(this.physics, cols[0]);
    for (const c of cols) {
      this.colliderTemplate.delete(c.handle);
      this.physics.markPane(c.handle, false);
      // Anything burnt, scarred or trodden on this thing goes with it: the marks are in the world's
      // frame and a mark left behind would hang in the air where the prop was. It is free when
      // nothing is owned, which is every pass in which nobody has shot a crate.
      marks.forget(c.handle);
      this.physics.removeCollider(c);
    }
    this.colliders.delete(o);
    this.forgetBlocker(o);
    // Whoever was standing on it is held where they stand rather than dropped through to the terrain.
    if (!this.disposed && cols.length && !o.contained && o.footprint > 0) this.onFloorGone?.(o.x, o.z, o.footprint);
  }

  /**
   * Something standing near a point that a body might hide behind: a disc over its footprint and
   * the height of its top, both in the world. It is deliberately the crudest shape that can aim a
   * candidate cover spot, and it is written as a plain shape rather than as the cover code's own
   * type so that nothing in the streamer has to know that cover exists.
   */
  blockersNear(x: number, z: number, reach: number, out: NearBlocker[], cap: number): number {
    const lim = Math.min(cap | 0, out.length);
    if (lim <= 0 || !(reach > 0)) return 0;
    let n = 0;
    const list = this.blockList;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      // Squared, with the blocker's own disc folded into the bound rather than subtracted from a
      // root: `Math.hypot` is a call and a square root apiece, and this list is walked up to four
      // times a step over as many as fourteen hundred records. `dist - radius > reach` and
      // `dist² > (reach + radius)²` are the same test for non-negative numbers.
      const dx = b.x - x;
      const dz = b.z - z;
      const far = reach + b.radius;
      if (dx * dx + dz * dz > far * far) continue;
      const e = out[n];
      e.x = b.x;
      e.z = b.z;
      e.radius = b.radius;
      e.topY = b.topY;
      if (++n >= lim) break;
    }
    return n;
  }

  /**
   * Note what a placed object stands like, the moment its collision is built. Only what really has
   * collision is ever offered: an object whose collision has not been built (too small, too far, or
   * placed inside a building) is not a wall to anything, and offering it would spend rays on a crate
   * that stops no bolts.
   */
  private noteBlocker(o: PlacedObject): void {
    if (o.contained || this.blockAt.has(o)) return;
    const box = this.loadedOf(o.model, o.pack)?.bounds;
    if (!box) return;
    // **Extents and never corners.** A pack converted before the mesh reader took a BOX chunk's two
    // corners componentwise carries them the other way round -- seven models on one of the owner's
    // own worlds do -- so `box.max` is not reliably the larger end, and `max.y` read as the top
    // would put a rock's top at or below the feet of anything standing beside it and refuse it
    // silently, with no ray cast and nothing to show for it. The spans survive either way once the
    // sign is taken out, and the middle is a midpoint whichever corner is which.
    // At the size it stands (a scaled permanent row's box along its own axes); 1 for everything else.
    const sx = o.scale ? o.scale.x : 1;
    const sy = o.scale ? o.scale.y : 1;
    const sz = o.scale ? o.scale.z : 1;
    const hx = Math.abs(box.max.x - box.min.x) * 0.5 * sx;
    const hz = Math.abs(box.max.z - box.min.z) * 0.5 * sz;
    // The disc that covers the model's own box whatever way it is turned. It over-blocks -- a
    // square kilometre of town by four to twelve times -- and that does not matter, because a
    // blocker never claims cover: it only says where to put a candidate, and the rays decide.
    const radius = Math.hypot(hx, hz);
    if (!(radius > 0)) return;
    blockCentre.set((box.min.x + box.max.x) * 0.5 * sx, 0, (box.min.z + box.max.z) * 0.5 * sz).applyQuaternion(o.q);
    this.blockAt.set(o, this.blockList.length);
    // A placed object is turned about the world's up on every world in the game, so the model's own
    // highest point is still its highest point. Anything tipped on its side would read low here, and
    // the rays would refuse the spot it offered rather than believe it.
    this.blockList.push({ o, x: o.x + blockCentre.x, z: o.z + blockCentre.z, radius, topY: o.y + Math.max(box.min.y, box.max.y) * sy });
  }

  /** And forget it when its collision goes: the last record is swapped into the hole it leaves. */
  private forgetBlocker(o: PlacedObject): void {
    const i = this.blockAt.get(o);
    if (i === undefined) return;
    this.blockAt.delete(o);
    const last = this.blockList.length - 1;
    if (i !== last) {
      const moved = this.blockList[last];
      this.blockList[i] = moved;
      this.blockAt.set(moved.o, i);
    }
    this.blockList.length = last;
  }

  /**
   * The object template a collider belongs to, or null for anything else the ray can find (the
   * ground, a building's interior shell, a body). The handle is the physics engine's own.
   */
  templateOfCollider(handle: number): string | null {
    return this.colliderTemplate.get(handle) ?? null;
  }

  get colliderCount(): number {
    return this.wholeAt.size;
  }

  /**
   * The nearest placed object of one of these templates, within `reach` metres, or null.
   *
   * Unlike `objectsNear` this **keeps the objects inside buildings**, because the things it is
   * asked about are almost always in one: the ship terminals the game places in its starports are
   * every last one of them `contained`, and a size-on-the-ground test is nothing to do with them
   * either -- it is asked whether somebody is standing at one, which is a distance in three.
   *
   * It walks the regions the circle touches, as `objectsNear` does, since a planet has tens of
   * thousands of placed objects and this is asked on a keypress rather than on a frame.
   */
  nearestPlaced(templates: ReadonlySet<string>, at: { x: number; y: number; z: number }, reach: number): PlacedObject | null {
    let best: PlacedObject | null = null;
    let bestD = reach;
    const rx0 = Math.floor((at.x - reach) / REGION);
    const rx1 = Math.floor((at.x + reach) / REGION);
    const rz0 = Math.floor((at.z - reach) / REGION);
    const rz1 = Math.floor((at.z + reach) / REGION);
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const list of region.objects) {
          for (const o of list) {
            if (!templates.has(o.template)) continue;
            // The height counts as much as the ground distance: a starport stacks its floors and a
            // terminal on the one above is not one you are standing at.
            const d = Math.hypot(o.x - at.x, (o.y - at.y) * 1.5, o.z - at.z);
            if (d >= bestD) continue;
            bestD = d;
            best = o;
          }
        }
      }
    }
    return best;
  }

  /**
   * The placed objects standing inside buildings within `reach` metres of a point, flat, written into
   * `out` (emptied first); answers how many. A building's own furniture -- its chairs, its tables, its
   * counters -- is what the people of ours sit on and keep clear of (`src/world/ambient/`). It walks the
   * regions the circle touches, as `nearestPlaced` does, and is asked once a building, never a frame.
   */
  containedNear(x: number, z: number, reach: number, out: PlacedObject[]): number {
    out.length = 0;
    const rx0 = Math.floor((x - reach) / REGION);
    const rx1 = Math.floor((x + reach) / REGION);
    const rz0 = Math.floor((z - reach) / REGION);
    const rz1 = Math.floor((z + reach) / REGION);
    for (let rz = rz0; rz <= rz1; rz++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(`${rx},${rz}`);
        if (!region) continue;
        for (const list of region.objects) {
          for (const o of list) {
            if (!o.contained) continue;
            if (Math.hypot(o.x - x, o.z - z) > reach) continue;
            out.push(o);
          }
        }
      }
    }
    return out.length;
  }

  /** What `clearPost` reads pieces into, kept. */
  private readonly postNear: PlacedObject[] = [];
  private readonly postRay = new THREE.Raycaster();
  /** Each room floor `clearPost` has read, by its object, once (null for one that does not read). */
  private readonly postFloors = new WeakMap<object, NavFloor | null>();

  /**
   * A post in a room the data put inside a solid piece of its building's interior layout file (`interiors.ts`), moved in
   * place to the nearest clear spot of the same room's floor (`clearSpotNear`): true when it was moved, false when it stands
   * clear (or in no room this can read, or with nowhere clear within reach), null when the answer must wait (a piece it
   * may stand in has not loaded its model). A piece holds the post when the post is inside its box (`insidePiece`) **and**
   * a straight line down from a head's height above the post meets the piece's own mesh before the feet: a box alone takes
   * a bartender inside a ring of counter for a body inside the counter. A piece is one that is solid, or a table (passable so
   * the people seated at it are never pushed off, but nobody stands inside one); a seat never holds anybody, and a seated row
   * is never asked (`StandingPeople`). Asked once a row, never in a frame.
   */
  clearPost(st: { x: number; y: number; z: number; room?: number }, tune: typeof POST_CLEAR_TUNE = POST_CLEAR_TUNE): boolean | null {
    const near = this.postNear;
    this.containedNear(st.x, st.z, tune.reach + tune.widest, near);
    const boxes: (PieceBox & { o: PlacedObject })[] = [];
    for (const o of near) {
      // A solid piece, or a table: passable so the people seated at it are never pushed off, but nobody stands inside one.
      if (!o.ilf || (!collidesByRule(o) && !isTableTemplate(o.effectsOf ?? o.template))) continue;
      const def = this.defOf(o.model, o.pack);
      const b = def?.bounds;
      if (!def || def.particle || !b || b.min.length < 3 || b.max.length < 3) continue;
      boxes.push({ o, x: o.x, y: o.y, z: o.z, qx: o.q.x, qy: o.q.y, qz: o.q.z, qw: o.q.w, min: b.min, max: b.max });
    }
    near.length = 0;
    let host: PlacedObject | null = null;
    let inside = false;
    for (const b of boxes) {
      if (!insidePiece(b, st.x, st.y, st.z, 0, tune)) continue;
      const model = this.loadedOf(b.o.model, b.o.pack);
      // A model known not to load holds nobody; one still to come is waited for.
      if (!model) {
        if (this.failed.has(b.o.model)) continue;
        return null;
      }
      if (!this.meshOver(model, b.o, st)) continue;
      inside = true;
      host = b.o.host ?? null;
      break;
    }
    if (!inside || !host || st.room === undefined) return false;
    let building: Building | null = null;
    for (const bd of this.buildings) if (bd.object === host) building = bd;
    const cell = building?.model.def.cells?.find((c) => c.index === st.room);
    if (!building || !cell?.floor) return false;
    let floor = this.postFloors.get(cell.floor);
    if (floor === undefined) {
      floor = buildFloor(cell.floor as FloorSource);
      this.postFloors.set(cell.floor, floor);
    }
    if (!floor) return false;
    const f = floor;
    const bd = building;
    const v = new THREE.Vector3();
    const floorAt = (x: number, y: number, z: number): number | null => {
      v.set(x, y, z).applyMatrix4(bd.inverse);
      const t = locate(f, v.x, v.y, v.z, 1, 0);
      if (t < 0) return null;
      v.y = heightIn(f, t, v.x, v.z);
      return v.applyMatrix4(bd.matrix).y;
    };
    const spot = clearSpotNear(st, boxes, floorAt, tune);
    if (!spot) return false;
    st.x = spot.x;
    st.y = spot.y;
    st.z = spot.z;
    return true;
  }

  /** Whether a piece's own mesh stands over a post: the line from a head's height (1.7 m) down to its feet meets it. */
  private meshOver(model: LoadedModel, o: PlacedObject, st: { x: number; y: number; z: number }): boolean {
    const inv = new THREE.Matrix4().compose(new THREE.Vector3(o.x, o.y, o.z), o.q, o.scale ?? new THREE.Vector3(1, 1, 1)).invert();
    const from = new THREE.Vector3(st.x, st.y + 1.7, st.z).applyMatrix4(inv);
    const to = new THREE.Vector3(st.x, st.y + POST_CLEAR_TUNE.top, st.z).applyMatrix4(inv);
    const dir = to.clone().sub(from);
    const far = dir.length();
    if (!(far > 0)) return false;
    const ray = this.postRay;
    ray.set(from, dir.normalize());
    ray.near = 0;
    ray.far = far;
    model.scene.updateMatrixWorld(true);
    return ray.intersectObject(model.scene, true).some((h) => (h.object as THREE.Mesh).isMesh);
  }

  /**
   * How many of those have a standing shape a body could get behind (`blockersNear`'s own list).
   *
   * It is the number to read before anything else about cover: nought here in a town is a wire that
   * was never connected, not a world without crates in it, and no counter downstream can tell the
   * two apart. It is smaller than `colliderCount` by whatever had no model loaded or no footprint.
   */
  get blockerCount(): number {
    return this.blockList.length;
  }

  /**
   * Whether the rooms of the building a body is standing in really have collision this instant.
   *
   * Which room a body is in is model data (`trackCell` reads boxes, portal polygons and a matrix)
   * and goes on answering for ever; the colliders those rooms are made of are built only within
   * `COLLIDER_RANGE` of the player and dropped again beyond it, and the whole tier can unload
   * under them as well. So for anything that stands on a floor rather than being drawn on one --
   * a fighter with a character controller under it -- "I am in cell 4" is not the same question as
   * "there is a floor under me", and asking the first for the second drops the body through it.
   *
   * Null (outdoors) is solid: the terrain answers there, and a fighter out of range of the
   * heightfield has its own floor in `settleFooting`.
   */
  cellsSolid(state: CellState | null): boolean {
    if (!state) return true;
    const b = state.building;
    if (!this.buildings.has(b)) return false;
    // Whole, and not only begun: with half its pieces made a room may have its walls and no floor.
    return !b.object || this.wholeAt.has(b.object);
  }

  /**
   * Follow the player through building portals, as the original client does: you are in the
   * world until your path crosses a portal into a cell, and in that cell until you cross one out.
   * `prev` and `pos` are the player's feet positions this frame and last.
   */
  trackCell(state: CellState | null, prev: THREE.Vector3, pos: THREE.Vector3): CellState | null {
    return this.followThrough(state, prev, pos, 0.9, 25);
  }

  /**
   * The same for a vehicle, from a point taken as it is given (a hull's middle, not a walker's chest):
   * a ship flies in and out of a hangar through the same doorways. It is followed on its own clock, so
   * the step between two samples can be longer than a walker's; `maxJump` is how far it may have gone
   * before the path is taken for a teleport.
   */
  trackVehicleCell(state: CellState | null, prev: THREE.Vector3, pos: THREE.Vector3, maxJump: number): CellState | null {
    return this.followThrough(state, prev, pos, 0, maxJump * maxJump);
  }

  private followThrough(state: CellState | null, prev: THREE.Vector3, pos: THREE.Vector3, lift: number, maxJumpSq: number): CellState | null {
    const jump = prev.distanceToSquared(pos);
    if (jump > maxJumpSq) return null; // teleport (noclip, travel): start over outside
    if (state) {
      const b = state.building;
      localA.copy(prev).setY(prev.y + lift).applyMatrix4(b.inverse);
      localB.copy(pos).setY(pos.y + lift).applyMatrix4(b.inverse);
      // Left the building entirely (fell out of a window, no-clipped): back outside.
      if (!tmpBox.copy(b.model.bounds).expandByScalar(3).containsPoint(localB)) return null;
      for (const portal of b.model.portals) {
        const link = portal.links.find((l) => l.from === state.cell) ?? portal.links.find((l) => l.to === state.cell);
        if (!link || !portal.passable) continue;
        if (crossing(portal, localA, localB) !== null) {
          const target = link.from === state.cell ? link.to : link.from;
          return target === 0 ? null : { building: b, cell: target };
        }
      }
      // Out of every room's box (a balcony past an outside door whose crossing was missed, a
      // window): outside, or the outside stays hidden while the player walks on it.
      if (!b.model.interiorBoxes.some((box) => tmpBox.copy(box).expandByScalar(1).containsPoint(localB))) return null;
      return state;
    }
    for (const b of this.buildings) {
      if (Math.abs(b.x - pos.x) > b.roomReach + 4 || Math.abs(b.z - pos.z) > b.roomReach + 4) continue;
      localA.copy(prev).setY(prev.y + lift).applyMatrix4(b.inverse);
      localB.copy(pos).setY(pos.y + lift).applyMatrix4(b.inverse);
      for (const portal of b.model.portals) {
        const link = portal.links.find((l) => l.from === 0) ?? portal.links.find((l) => l.to === 0);
        if (!link || !portal.passable) continue;
        if (crossing(portal, localA, localB) !== null) {
          const target = link.from === 0 ? link.to : link.from;
          if (target > 0) return { building: b, cell: target };
        }
      }
    }
    return null;
  }

  /** Elevator terminals within `range` of a point: 'up', 'down' or 'both' (plain elevator terminals). The lift shafts themselves are lifts.ts. */
  elevatorsNear(pos: THREE.Vector3, range: number): { kind: 'up' | 'down' | 'both'; d: number }[] {
    const out: { kind: 'up' | 'down' | 'both'; d: number }[] = [];
    for (const o of this.objects) {
      if (!o.template.includes('terminal_elevator')) continue;
      if (this.hiddenLive.size && this.hiddenLive.has(o)) continue;
      const d = Math.hypot(o.x - pos.x, o.z - pos.z);
      if (d > range || Math.abs(o.y - pos.y) > 3) continue;
      out.push({ kind: o.template.includes('_up') ? 'up' : o.template.includes('_down') ? 'down' : 'both', d });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  /**
   * A building with rooms beside a point (within its radius and a few metres) that has no way in
   * on foot at all: not one passable doorway between outside and any of its rooms. The dungeons
   * whose way in was a server object, the stations whose doors are up in the air. The nearest
   * such, or null.
   *
   * It used to ask a narrower question -- whether a passable outside doorway stood within a dozen
   * metres of the player and near their height -- which made the offer of a way in a thing that
   * came and went as you walked round a building that has perfectly good doors, at the back, on
   * the far side, or up its steps. A building with a door is now never offered one, wherever the
   * player is standing, and the owner keeps a list of the doors the game cannot find rather than
   * the game papering over them.
   */
  /**
   * The nearest building whose rooms are loaded, whatever its doors. For the console's own way in.
   *
   * It is not `doorlessNear` with the test taken off: that one also refuses while the player is
   * already inside something, which is the last thing a "put me in the next building" call wants.
   */
  nearestBuilding(pos: THREE.Vector3): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d >= bestD || !b.model.def.cells?.length) continue;
      bestD = d;
      best = b;
    }
    return best;
  }

  /** Whether a building has rooms and no passable doorway between any of them and outside (`doorlessNear`'s own rule). */
  isDoorless(b: Building): boolean {
    return !!b.model.def.cells?.length && !b.model.portals.some((p) => p.passable && p.links.some((l) => l.from === 0 || l.to === 0));
  }

  doorlessNear(pos: THREE.Vector3): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d > b.radius + 6 || d >= bestD || !this.isDoorless(b)) continue;
      bestD = d;
      best = b;
    }
    return best;
  }

  /**
   * The buildings around a point and why each does or does not count as doorless, for the console.
   * `outsideDoors` is the whole of the rule now: nought is a building the game offers a way into,
   * and any other number is one it expects you to walk into, so a building listed here with doors
   * that you cannot find on the ground is one for the owner's list.
   */
  describeDoorless(pos: THREE.Vector3): { model: string; d: number; radius: number; built: boolean; cells: number; portals: number; outsideDoors: number; doorless: boolean }[] {
    const out: { model: string; d: number; radius: number; built: boolean; cells: number; portals: number; outsideDoors: number; doorless: boolean }[] = [];
    for (const b of this.buildings) {
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d > b.radius + 30) continue;
      const outsideDoors = b.model.portals.filter((p) => p.passable && p.links.some((l) => l.from === 0 || l.to === 0)).length;
      out.push({ model: b.model.def.id, d: Math.round(d), radius: Math.round(b.radius), built: b.interiorBuilt, cells: b.model.def.cells?.length ?? 0, portals: b.model.portals.length, outsideDoors, doorless: outsideDoors === 0 && !!b.model.def.cells?.length });
    }
    return out;
  }

  /**
   * A way into a building for a player who cannot walk in: the room its outside doors open into
   * (even shut ones), else the lowest-numbered room, and a standing spot on that room's floor.
   */
  entryOf(b: Building): { cell: number; at: THREE.Vector3 } | null {
    this.buildInterior(b);
    const cells = (b.model.def.cells ?? []).filter((c) => c.index > 0);
    if (!cells.length) return null;
    // A building whose first opening to the outside is not where anybody was brought in names its way in by room.
    const named = DOORLESS_ENTRY.get(b.model.def.id);
    const index0 = named ? namedCellIndex(cells, named) : 0;
    if (index0 > 0) return this.standIn(b, cells.find((c) => c.index === index0)!);
    const doorway = b.model.portals.find((p) => p.links.some((l) => l.from === 0 || l.to === 0));
    const link = doorway?.links.find((l) => l.from === 0 || l.to === 0);
    const index = link ? (link.from === 0 ? link.to : link.from) : cells[0].index;
    return this.standIn(b, cells.find((c) => c.index === index) ?? cells[0]);
  }

  /**
   * A standing spot inside a building's own named room, where it has one, and its way in otherwise.
   * The name is the caller's and is matched on the cell's own name; which name means what is the
   * caller's business too (`cloning.ts` says whose reading its own one is).
   */
  namedEntryOf(b: Building, name: string): { cell: number; at: THREE.Vector3 } | null {
    this.buildInterior(b);
    const cells = b.model.def.cells ?? [];
    // The pick itself is the rule in `cloning.ts`, which a node test runs: there is one of it, not a
    // copy here and a copy there that can drift apart.
    const index = namedCellIndex(cells, name);
    const cell = index > 0 ? cells.find((c) => c.index === index) : undefined;
    return cell ? this.standIn(b, cell) : this.entryOf(b);
  }

  /**
   * A place given in a building's own frame as the client and the emulator write it (`local`: x across, y up, z along,
   * unmirrored; `yaw` a heading about the upright in that frame), carried into the world through the building's own
   * matrix: the model's frame is the client's with x mirrored, as every converted model's is, so the point goes in as
   * `(-x, y, z)`, the arithmetic `childInWorld` does for a building's children. Its height is the floor's under it within
   * a metre either way where one is built (a cloning tube's spot, the tutorial hall's first room), else the place's own.
   * Answers the standing spot and the heading in the world's frame (a body facing `(sin, cos)`).
   */
  spotIn(b: Building, local: { x: number; y: number; z: number }, yaw = 0): { at: THREE.Vector3; heading: number } {
    this.buildInterior(b);
    localA.set(-local.x, local.y, local.z).applyMatrix4(b.matrix);
    const floors = this.physics.floorsAt(localA.x, localA.z, localA.y + 1, localA.y - 1);
    const y = floors.length ? floors[0] + 0.15 : localA.y + 0.15;
    // The facing the same way: mirrored across, then turned by the building alone (no translation).
    localB.set(-Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(b.matrix);
    return { at: new THREE.Vector3(localA.x, y, localA.z), heading: Math.atan2(localB.x, localB.z) };
  }

  /**
   * One of a cloning facility's tubes as the dead stand up in it (`CloningPoint`, the emulator's `spawningPoints`, in the
   * building's own frame): its spot and heading in the world (`spotIn`) and its room, or null where the building has no
   * room of that index, which leaves the facility's own room or way in to stand them in (`World.cloneRoomAt`).
   */
  tubeSpotIn(b: Building, tube: { cell: number; x: number; y: number; z: number; yaw: number }): { at: THREE.Vector3; heading: number; cell: number } | null {
    if (!(b.model.def.cells ?? []).some((c) => c.index === tube.cell)) return null;
    const spot = this.spotIn(b, tube, tube.yaw);
    return { at: spot.at, heading: spot.heading, cell: tube.cell };
  }

  /**
   * Where a world's room arrival stands (`WorldArrival.room`): in the building of its template nearest its place
   * (`arrivalBuilding`), its room of that name in the client's portal layout, at the arrival's place in the building's
   * frame where it gives one and on the room's own floor under its middle otherwise. Null while that building has not
   * streamed in, or when it has no room of that name.
   */
  roomArrivalSpot(place: { x: number; z: number }, room: { template: string; cell: string; at?: readonly [number, number, number] }): { at: THREE.Vector3; cell: number; building: Building } | null {
    const b = arrivalBuilding(this.buildings, place, room.template);
    if (!b) return null;
    const cells = b.model.def.cells ?? [];
    const cell = namedCellIndex(cells, room.cell);
    if (!cell) return null;
    if (room.at) return { at: this.spotIn(b, { x: room.at[0], y: room.at[1], z: room.at[2] }).at, cell, building: b };
    this.buildInterior(b);
    return { at: this.standIn(b, cells.find((c) => c.index === cell)!).at, cell, building: b };
  }

  /** A spot on the floor of one of a building's rooms, in the world. */
  private standIn(b: Building, cell: NonNullable<PackModelDef['cells']>[number]): { cell: number; at: THREE.Vector3 } {
    const [x0, y0, z0] = cell.bounds.min;
    const [x1, y1, z1] = cell.bounds.max;
    localA.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).applyMatrix4(b.matrix);
    // The room's lowest floor under its middle, in the world. The span searched is the room's own
    // height: a building is turned about the upright, which leaves a box's height alone, and the
    // corners are taken as an extent rather than as min and max, since the packs converted before
    // the box chunk was read properly carry the two the other way round.
    const half = Math.abs(y1 - y0) / 2 + 0.5;
    const floors = this.physics.floorsAt(localA.x, localA.z, localA.y + half, localA.y - half);
    const y = floors.length ? floors[floors.length - 1] + 0.15 : localA.y - half + 0.5;
    return { cell: cell.index, at: new THREE.Vector3(localA.x, y, localA.z) };
  }

  /**
   * The streamed building standing at a point, or null when its region has not loaded. Placed
   * buildings carry the very numbers the layout gave them, so this is an exact match within a metre
   * rather than a search for the nearest; with a template as well it is the one the caller meant
   * even where two buildings share an origin.
   */
  buildingPlacedAt(x: number, z: number, template?: string): Building | null {
    for (const b of this.buildings) {
      if (template !== undefined && b.template !== template) continue;
      if (Math.abs(b.x - x) < 1 && Math.abs(b.z - z) < 1) return b;
    }
    return null;
  }

  /** The building and cell holding a world point, for a player put there without walking in (a teleport), or null; `within` and `head` as `cellAt` has them. */
  buildingAt(pos: THREE.Vector3, within = false, head = 0): CellState | null {
    for (const b of this.buildings) {
      if (Math.abs(b.x - pos.x) > b.roomReach + 4 || Math.abs(b.z - pos.z) > b.roomReach + 4) continue;
      const cell = this.cellAt(b, pos, within, head);
      if (cell > 0) return { building: b, cell };
    }
    return null;
  }

  /** The same for a body or a hull put down in the open air of wherever it is, which needs some of it over its feet (`HEAD_ROOM`). */
  bodyIn(pos: THREE.Vector3): CellState | null {
    return this.buildingAt(pos, false, HEAD_ROOM);
  }

  /**
   * The room a body stood where the data put it is in: room `room` of the streamed building near the
   * point that has such a room with the point in its box, or within `ROOM_SLACK` of it
   * (`buildingWithRoomIn`, which node tests). It is the data's answer, which `buildingAt` cannot give:
   * rooms overhang one another, and the smallest box that reaches over a person at a cantina's bar is
   * as often the corridor behind it. Null where no building near has that room, and the caller asks
   * `buildingAt` instead. Allocates its answer, like `buildingAt`: it is asked once, when a body is stood.
   */
  buildingWithRoom(pos: THREE.Vector3, room: number): CellState | null {
    const best = buildingWithRoomIn(this.buildings, pos, room);
    return best ? { building: best, cell: room } : null;
  }

  /**
   * Whether a world point stands in any streamed building's room: the same walk `buildingAt` makes,
   * asked as a yes or no. It is a method of its own and not a `!== null` on that one because
   * **`buildingAt` allocates** -- `{ building, cell }` is a fresh object on every hit -- and the
   * water rule in `World.footSurfaces.waterTop` is asked wherever a foot lands, a blade is lit or a
   * bolt stops. `cellAt` hands back a number and allocates nothing, so this walk is the prefilter's
   * two compares per streamed portal building, the cell boxes of whichever one holds the point, and
   * no garbage at all.
   */
  indoorsAt(pos: THREE.Vector3): boolean {
    for (const b of this.buildings) {
      if (Math.abs(b.x - pos.x) > b.roomReach + 4 || Math.abs(b.z - pos.z) > b.roomReach + 4) continue;
      if (this.cellAt(b, pos) > 0) return true;
    }
    return false;
  }

  /**
   * The world editor's camera room (its rule is `src/editor/cameraRoom.ts`'s, handed in as `floorUnder`): of the streamed
   * buildings whose prefilter holds the point (`indoorsAt`'s two compares), the smallest room whose box holds it
   * (`cellAt`'s padded box) **and** whose own walkable floor has a triangle under it within the box's height, so a point
   * beside a room that overhangs its hull, or above its roof, is outside. A room of a pack with no floors is taken by
   * its box alone, and the answer says so (`byBox`). Re-decided from nothing every call: a free camera flown through a
   * wall is in the next room the frame it crosses, where `trackCell` would keep the first. Written into `out`;
   * nothing is made. `trackCell`, which the people and the fighters follow, is untouched.
   */
  cameraRoomAt(pos: THREE.Vector3, out: RoomAnswer, floorUnder: FloorUnder): RoomAnswer {
    out.building = null;
    out.cell = 0;
    out.byBox = false;
    let bestVolume = Infinity;
    for (const b of this.buildings) {
      if (Math.abs(b.x - pos.x) > b.roomReach + 4 || Math.abs(b.z - pos.z) > b.roomReach + 4) continue;
      const cells = b.model.def.cells;
      if (!cells) continue;
      localA.copy(pos).applyMatrix4(b.inverse);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c.index === 0) continue;
        const bmin = c.bounds.min;
        const bmax = c.bounds.max;
        const x0 = Math.min(bmin[0], bmax[0]);
        const x1 = Math.max(bmin[0], bmax[0]);
        const y0 = Math.min(bmin[1], bmax[1]);
        const y1 = Math.max(bmin[1], bmax[1]);
        const z0 = Math.min(bmin[2], bmax[2]);
        const z1 = Math.max(bmin[2], bmax[2]);
        if (localA.x < x0 - 0.5 || localA.x > x1 + 0.5 || localA.y < y0 - 0.5 || localA.y > y1 + 0.5 || localA.z < z0 - 0.5 || localA.z > z1 + 0.5) continue;
        const v = (x1 - x0) * (y1 - y0) * (z1 - z0);
        if (!(v < bestVolume)) continue;
        const floor = c.floor;
        const byBox = !floor;
        if (floor && !floorUnder(floor, localA.x, localA.y, localA.z, y0 - 0.5)) continue;
        bestVolume = v;
        out.building = b;
        out.cell = c.index;
        out.byBox = byBox;
      }
    }
    return out;
  }

  /**
   * The room of a building a world point is in (the smallest, where several are), or 0 for none. A room's box reaches over the ground beside it and over its
   * roof, where nothing of it would hold anybody up, so a room is asked itself whether it is (`insideRoom`). `within` is for whoever knows
   * that the point is in the building, a piece of its furniture or somebody the data stands in it: where no room owns to it, the smallest box still
   * answers. `head` is how much air the asker needs over the point. Makes nothing past the first ask of a room.
   */
  cellAt(b: Building, pos: THREE.Vector3, within = false, head = 0): number {
    localA.copy(pos).applyMatrix4(b.inverse);
    let best = 0;
    let bestVolume = Infinity;
    let box = 0;
    let boxVolume = Infinity;
    for (const c of b.model.def.cells ?? []) {
      if (c.index === 0) continue;
      const [x0, y0, z0] = c.bounds.min;
      const [x1, y1, z1] = c.bounds.max;
      if (localA.x < x0 - 0.5 || localA.x > x1 + 0.5 || localA.y < y0 - 0.5 || localA.y > y1 + 0.5 || localA.z < z0 - 0.5 || localA.z > z1 + 0.5) continue;
      const v = (x1 - x0) * (y1 - y0) * (z1 - z0);
      if (v < boxVolume) {
        boxVolume = v;
        box = c.index;
      }
      if (v < bestVolume && insideRoom(b.model, c.index, localA, head)) {
        bestVolume = v;
        best = c.index;
      }
    }
    return best === 0 && within ? box : best;
  }

  get status(): string {
    return `${this.loadedInstances}/${this.objects.length} snapshot objects in view, ${this.loadedModels} models, ${this.wholeAt.size} exact colliders, ${this.interiorCount} interiors built`;
  }

  dispose(): void {
    this.disposed = true;
    // Every lamp it told of goes with it, and nothing of it reaches the record again.
    if (this.lamps) for (const p of this.objects) this.lamps.drop(p);
    this.lamps = null;
    if (this.editorOut.size) this.dropEditorCopies([...this.editorOut]);
    for (const b of this.buildings) this.dropInterior(b);
    for (const region of this.regions.values()) for (let t = 0; t < TIERS.length; t++) this.unloadTier(region, t);
    for (const o of [...this.colliders.keys()]) this.removeColliders(o);
    this.fresh.length = 0;
    if (this.physics.solidsWait === this.solidsWait) this.physics.solidsWait = null;
    this.buildings.clear();
    this.furnitureByHost.clear();
    this.levelGroups.length = 0;
    this.foldOf.clear();
    this.held.clear();
  }
}
