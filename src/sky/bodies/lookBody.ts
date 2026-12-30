// Every look's layers in the game (the GPU port's pass 2, wave 5, maker L; the design's 2.5, 2.6 and 2.10, the brief's part L).
// A body that wears one of his looks, in a ground sky or as a planet in space, is drawn by the space body viewer's own drawing
// of that look (`src/sky/look/build.js`'s `buildLook`, the one file the viewer and the game import), so it shows what the
// viewer shows: its surface and its clouds moving as the viewer's do, rings lit and casting and taking the planet's shadow,
// glows, halos and painted rims, city lights on its night side, storms and their lightning, gas round it, a giant's banded
// depth, belts of rocks near, cards farther and dust far, each in the planet's shadow. WebGPU only: the runtime makes it
// (`GpuRuntime.lookBodies`), nothing here is loaded on the WebGL path.
//
// **Drawn into a picture of its own, laid on a card where the body stands.** Each body's look stands in a scene of its own at
// its true angle across, seen by a camera at that scene's origin turned as the body's card is turned in the world (toward it,
// upright to the horizon: `turnSkyBody`), with a frustum exactly the card's, and drawn into its own half-float picture (its
// light per unit of its star's, premultiplied by how much of what is behind it covers). The card (`skyCardMaterial`,
// `spaceCardMaterial`) lays that picture where the body is:
//   - **in a ground sky** through the world's air as the moons' cards are (`skyBody.ts`): its light times the star's at the top
//     of the air over pi and what gets through the air along each pixel's ray (`transmittanceToSpace`), held as a whole to
//     `BODY_TUNE.seenMost` of the screen's white, over the sky's own light put back where it covers (`skyRadiance`), so by day
//     it is pale against the blue, at dusk reddened, at night bright and readable, and the stars behind its night side hidden;
//   - **in space** lit by the zone's star at the main light's strength over pi, as the planet's own Lambert sphere was.
// The world's haze pass never sees it (it writes no depth: the depth stays the sky's), and nothing measured from the world's
// middle reaches the card (directions alone, as every sky card's).
//
// **Which air**: a body that shows a ground world takes that world's own record (`bodyRecord`, the one its ground sky and its
// rims from a moon and from orbit are drawn with, the file's saved air in it: `setAirRecordFor`), every other its look's own;
// its form by the tier at the screen (`lookAirChoiceFor`: Low Painted, else the look's own form, the march's steps the
// tier's), a tier moved in play taking effect at the next loading screen.
//
// **Where**: a card of SWG's sky stays SWG's (or maker S's, under an applied system: `SKY_MOTION`); its place, size and
// whether it is up are read off the bodies' frame (`BodyCardState`), its card standing down for this one. An extra body of an
// applied system with no card of SWG's (Yavin Prime's other moons, a lore body) is hung here at the motion's direction and
// size. A space planet stands where the zone hangs it, its Lambert sphere and its air's shells standing down.
// **Lit**: from where its star really is (the motion's `light` under an applied system), else the world's casting sun.
//
// **Built behind the loading screen**: the look baked on the game's card (its kit asked first: `GeneratedSet.warm`), its
// programs compiled against its own picture (`compileAsync` with that target set), drawn once, and its card hung in the
// group the world warms. **A frame allocates nothing**: kept records and fields; a still body is drawn again only when its
// light or size moves (`LOOK_BODY_TUNE`).
import * as THREE from 'three';
import { MeshBasicNodeMaterial, RenderTarget } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { WEATHER_TIME, buildLook, disposeLook, domeOutline, lookFrameRecord, rebakeBuilt, releaseTextures, setAirChoice, setAirRecordFor, setBakeRenderer, setPictureSource, setStoredBake, updateLookWith, type BuiltLook, type LookFrameRecord } from '../look/build.js';
import { PRIVATE_SKY, gamePictureSource, privateSkyReport } from '../look/privateSky.ts';
import { makeLook } from '../look/looks.js';
import { SKY_BODIES } from '../look/bodiesFile.ts';
import { GeneratedSet, PRESETS, hashBytes, presetLook } from '../look/generate.js';
import { STORM_TAPE } from '../look/weather.js';
import { bakeDrew, gasWithin, kitWithin, warmKit } from '../look/lookBake.ts';
import { landingOf } from '../../core/gpu/patchWarm.ts';
import { askPlanetStore, bakeWidthOf, labelPlanet, planetKept, planetStoreHook, planetStoreOn, readPlanet, setPlanetStoreCard, writePlanet, type PlanetLayers } from '../look/planetStore.ts';
import { setVolumeQuality } from '../look/volume.js';
import { TIER_NAMES, tierStart } from '../../ui/qualityTiers.ts';
import { AIR } from '../air/airApi.ts';
import { eyeExposureNode } from '../exposure/eyeBuffer.ts';
import { markMotion } from '../../core/gpu/motion.ts';
import { markSkyBehind } from '../air/airHazeMath.ts';
import { BODY_TUNE } from './bodyTier.ts';
import { nearOrder } from '../system/skyMotion.ts';
import { poseQuatInto } from '../system/bodyPose.ts';
import type { SkyBodyCard } from './bodyCard.ts';
import type { BodyCardState } from './skyBody.ts';
import type { BodyLook } from '../look/bodiesFile.ts';
// a look that is a model of ours: the light from below it, its lamps and its dials
import { MODEL_BODY_STATE, groundShineInto, heldInto, lampTintInto, shineInto, shineMoved } from './modelBodyMath.ts';
import { acquireModel, releaseModel } from './modelRig.ts';
import { airLit, roundBody } from './roundBody.ts';
import { LOOK_BODY_TUNE, byDeadline, everyFor, lookAirChoiceFor, lookBodyPictureSize, lookScreenLeft, lookSizeFor, lookTierOf, notePutOff, screenShareOf, skyBakeNeedPx, tuneLookBodies } from './lookBodyMath.ts';

/** A plan's bake size: in a ground sky by its need at its largest (`skyBakeNeedPx`), in space the use's as before. */
function planBakeSize(plan: LookBodyPlan): number {
  return lookSizeFor(plan.where, plan.look, plan.where === 'sky' ? skyBakeNeedPx(plan.halfRad, plan.fovDeg) : 0);
}

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, clamp, dot, float, max, min, normalize, texture, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

/**
 * Where a card's own coordinate reads its body's picture (the fixer of pass 2, wave 5). A picture drawn on WebGPU stands its
 * first row at the top of what its camera saw, and WebGPU reads a texture's v from its first row, while the card's coordinate
 * runs up from its bottom edge (three turns v over for a target's picture on WebGL alone, `TextureNode.setupUV`); so the
 * picture is read at v turned over, or every body hung upside down (lit from below with the star above it). The card's own
 * ray through the air keeps the coordinate as it is.
 */
const pictureAt = (at: Any): Any => vec2(at.x, float(1).sub(at.y));

const LUMA = [0.2126, 0.7152, 0.0722] as const;

/** One body to draw in its look: what the world hands `LookBodies.make`. */
export interface LookBodyPlan {
  /** Its place (the viewer's id), for the console. */
  readonly place: string;
  /** The look's id in the file (or the preset's for an extra body with none) and the look. */
  readonly id: string;
  readonly look: BodyLook;
  /** The ground world's own record where the body shows one (its look's air is then that world's), else null. */
  readonly record: Float64Array | null;
  readonly where: 'sky' | 'space';
  /** A ground sky's card of SWG's it stands for (its frame read off the bodies' record), or none. */
  readonly card?: SkyBodyCard | null;
  /** An applied system's item it stands for (`SKY_MOTION.now.items[item]`), or -1. */
  readonly item?: number;
  /**
   * (The sky round's maker P, A) drawn by the motion's route: placed, sized, lit and turned by the applied system whatever SWG's
   * slot holds there (its `card`, if any, standing down for it).
   */
  readonly byMotion?: boolean;
  /** A space planet's own sphere (where it stands, its radius), standing down while this draws. */
  readonly mesh?: THREE.Mesh | null;
  readonly radius?: number;
  /** The group its card is hung in (the sky's group, or the zone's bodies' group) and the card's render order. */
  readonly group: THREE.Object3D;
  readonly order: number;
  /** Its disc's half angle across (radians) and the camera's vertical field (degrees) at the screen, for its picture's size. */
  readonly halfRad: number;
  readonly fovDeg: number;
  /**
   * A space zone's body as the viewer's place sets it, each absent for a body that hangs as it always has: how it lies (its x, its
   * axis and its meridian as columns, `bodyPose.ts`' nine numbers: a body of a star system), or its lean (`tilt`) and the face it
   * shows (`turn`), degrees; its own turn (`spin`, degrees a second); what its light is multiplied by; the way toward what lights
   * it where that is not the zone's sun.
   */
  readonly pose?: Float64Array | null;
  readonly tilt?: number;
  readonly turn?: number;
  readonly spin?: number;
  readonly brightness?: number;
  readonly lightDir?: { readonly x: number; readonly y: number; readonly z: number } | null;
  /** A station in space: the way to the world it hangs over, whose daylight falls on it (`modelBodyMath.ts`' `shineInto`); none, no such light. */
  readonly shine?: { readonly x: number; readonly y: number; readonly z: number } | null;
}

/** The prover's switch (`__debug.lookBodies({ show })`): the bodies drawn in their looks, or neither their cards nor their pictures (a cost's A/B). */
export const LOOK_BODY_SHOW = { on: true };

/** What the world writes into the frame's fields before `frame` (a number handed across a call is a number made). */
export const LOOK_BODY_IN = {
  /** Seconds of play this frame, and the screen's height in pixels. */
  dt: 0.016,
  screenH: 1080.5,
  /** Space: the star's direction (world axes, unit) and the main light's colour times its intensity, scene units. */
  sunX: 0.5,
  sunY: 0.5,
  sunZ: 0.5,
  lightR: 1.5,
  lightG: 1.5,
  lightB: 1.5,
};

/** The applied motion's fields this drawing reads (maker S's `SkyMotion`), handed in by the world (null: SWG's sky). */
export interface LookMotion {
  readonly dir: Float64Array;
  readonly light: Float64Array;
  readonly spinTurn: Float64Array;
  readonly items: readonly { readonly drawn: boolean; readonly sizeDeg: number; readonly spinDeg: number }[];
  readonly T: number;
  /** Each item's distance from the world seen from (AU), for the cards' order (`nearOrder`); absent, the plan's own order. */
  readonly dist?: Float64Array;
  /**
   * (The sky round's maker P, B and C) each item's drawn size now (degrees, by its distance), its pose (nine numbers an item: the
   * look's x, axis and meridian in the sky's frame, `bodyPose.ts`) and whether it keeps one face to its parent; absent, the
   * item's setting and the sky's own axes.
   */
  readonly sizeNow?: Float64Array;
  readonly pose?: Float64Array;
  readonly locked?: Uint8Array;
  /** (The sky round's maker L, D) the light between the bodies (`skyShade.ts`): each item's casters this frame; absent, none. */
  readonly shade?: { readonly items: readonly (ShadeOfLike | null)[] } | null;
  /** How much of each item's face those casters leave in the sun, for its line of air (`airLit`): a zone's in true orbit; absent, all of it. */
  readonly faces?: Float64Array;
  /** The share of the world's own daylight its eclipses leave (what the land throws up at a station over it); absent, all of it. */
  readonly daylight?: number;
  /**
   * What the world's shadow leaves of the sun's light where a zone in true orbit hangs (r, g, b): a station beside the ships goes
   * dark with them, its lamps staying lit. Absent, all of it.
   */
  readonly held?: Float64Array;
  /** What the sun's light on every body but a station is multiplied by, where a zone hangs in true orbit (one number); absent, one. */
  readonly bright?: Float64Array;
}

/** (Maker L, D) one body's casters as `skyShade.ts`' `ShadeOf` holds them (the look's frame record's `shade`). */
interface ShadeOfLike {
  readonly n: number;
  readonly sunRad: number;
  readonly ring: number;
  readonly strength: number;
  readonly c: Float64Array;
}

/** One body drawn in its look. */
class LookBody {
  readonly plan: LookBodyPlan;
  readonly built: BuiltLook;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(10, 1, 0.1, 100);
  readonly target: Any;
  readonly size: number;
  /** Its card and the card's graph (`attach`, once its vectors exist for the graph to read). */
  card!: THREE.Mesh;
  mat!: THREE.Material;
  /** The card's numbers: its half width's tangent, its presence (the storms' fade), its light (1), the hold's most. */
  readonly cardV = new THREE.Vector4(0.1, 1, 1, 1);
  readonly dirV = new THREE.Vector3(0, 0, -1);
  readonly rightV = new THREE.Vector3(1, 0, 0);
  readonly upV = new THREE.Vector3(0, 1, 0);
  /** Space: the star's light at the planet, scene units over pi. */
  readonly lightV = new THREE.Vector3(1, 1, 1);
  readonly fr: LookFrameRecord;
  readonly lightW = new THREE.Vector3(0, 1, 0);
  readonly turn = new THREE.Quaternion();
  /**
   * (The sky round's maker P, B) its pose under an applied system: the look's axis group's turn in the sky's frame, handed to the
   * look's frame in its record (`fr.pose`, null for a body that has none), and its axis and meridian in the card's frame and its own
   * turn when last drawn (a still body is drawn again when they move).
   */
  // (its fields begun as fractions, so they hold doubles from the first write: a field begun as a small integer makes a number at
  // each write of a fraction, `testing.md`)
  private readonly poseQ = { _x: 0.5, _y: 0.5, _z: 0.5, _w: 0.5 };
  /**
   * A zone's body as its plan has it: its sphere's radius, what its light is multiplied by and its own turn, degrees a second. Kept
   * here because plans come in several shapes: a number read each frame from a field only some of them have is a number made each
   * frame. (Each a fraction from the start, for the same reason.)
   */
  radius = 0.5;
  ownLight = 0.5;
  ownSpin = 0.5;
  private readonly lastA = new THREE.Vector3(9, 9, 9);
  private readonly lastM = new THREE.Vector3(9, 9, 9);
  lastSpin = -0.5;
  /**
   * (The sky round's maker L, D) its casters when last drawn: how many, and each one's way and angular size from the body's
   * middle (four numbers a caster), so a still body is drawn again when a shadow on it moves as far as a light would.
   */
  private lastShadeN = 0;
  private readonly lastShade = new Float64Array(16);
  /** A model (`build.js`' look of kind 'model'): its picture holds lamps and a light from below, which move with more than the star. */
  readonly model: BuiltLook['model'] | null;
  /** The light laid on a model's whole picture afterwards (its card's); and the light from below, its lamps' red and blue and the dials when last drawn (`shineMoved`). */
  readonly over = new THREE.Vector3(1.5, 1.5, 1.5);
  private readonly lastModel = new Float64Array([9.5, 9.5, 9.5]);
  private lastDials = -1;
  /** The light in the card's frame and the card's size when last drawn (a still body is drawn again only when they move). */
  private readonly lastL = new THREE.Vector3(9, 9, 9);
  lastTan = -1;
  lastDrawn = -1e9;
  /** Whether the look moves of itself (clouds' motion or spin, storms, gas, a turn of its own): drawn on the cadence then. */
  readonly moving: boolean;
  /** Its reach in its own radii (rings, halo, air, gas), from the build. */
  readonly reach: number;
  up = false;
  drawn = 0;
  /** The pictures' sizer for its rocks (the picture's own pixels, not the screen's). */
  readonly sizer: { getDrawingBufferSize(v: { x: number; y: number }): unknown };
  /** The camera's frustum as last set (its tangent, near and far), so it is set again only when it moves. */
  private camTan = -1;
  private camNear = -1;
  private camFar = -1;
  constructor(plan: LookBodyPlan, built: BuiltLook, size: number, target: Any) {
    this.plan = plan;
    this.built = built;
    this.size = size;
    this.target = target;
    this.fr = lookFrameRecord();
    this.fr.camera = this.cam;
    this.fr.face = this.turn;
    this.fr.lightWorld = this.lightW;
    this.fr.sunWorld = this.lightW;
    // (its lean and the face it shows as its place sets them; a body with a pose is turned by that alone)
    this.fr.tilt = plan.tilt ?? 0;
    this.fr.turn = plan.turn ?? Number.NaN;
    this.fr.spin = 0;
    this.radius = plan.radius ?? 1;
    this.ownLight = plan.brightness ?? 1;
    this.ownSpin = plan.where === 'space' ? (plan.spin ?? 0) : 0;
    this.fr.sphereRadius = 0;
    this.model = built.model ?? null;
    // (the look's own size is the viewer's preview's: a body's is its place's, which `pose` writes on the look's root each frame. Told
    // once: a fraction written each frame into looks built in several shapes is a number made each frame)
    built.placeScale = 1;
    if (plan.pose) this.stand(plan.pose, 0);
    const self = this;
    this.sizer = {
      getDrawingBufferSize(v: { x: number; y: number }) {
        v.x = self.size;
        v.y = self.size;
        return v;
      },
    };
    this.fr.sizer = this.sizer;
    this.scene.add(built.root);
    this.scene.matrixWorldAutoUpdate = true;
    this.cam.matrixAutoUpdate = false;
    this.cam.matrixWorldAutoUpdate = false;
    const L = (built.look?.layers ?? {}) as Record<string, Record<string, unknown>>;
    const clouds = L.clouds ?? {};
    const motionOn = !!(clouds.motion as Record<string, unknown> | undefined)?.on;
    const stormOn = !!(clouds.storm as Record<string, unknown> | undefined)?.on;
    // (a pictured rings layer turns by its own spin; a generated look's rings and belt stand in its axis and do not)
    // (the sky round's maker P: a body of an applied system is no longer drawn every frame for being one: its light, its pose,
    // its own turn and its size are each held by `changed`, so a still look is drawn again only when one of them moves)
    this.moving = !!built.vol || (!!built.hasClouds && (motionOn || stormOn)) || !!built.storms || (L.rings?.on === true && (Number(L.rings?.spin) || 0) !== 0);
    this.reach = Math.max(1, Number(built.radius) || 1);
  }

  /** Its card made with its graph (made over this body's own vectors, so the frame writes them in place). */
  attach(mat: THREE.Material): void {
    this.mat = mat;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.card.name = `sky body (look ${this.plan.id})`;
    this.card.frustumCulled = false;
    this.card.renderOrder = this.plan.order;
    this.card.visible = false;
    this.card.userData.unlit = true;
    // its matrix is written by `pose` (a quaternion set on it would turn its Euler again each frame)
    this.card.matrixAutoUpdate = false;
  }

  /** The light in the card's frame moved, or its size, since it was last drawn. */
  changed(): boolean {
    const L = this.lightW;
    const cx = L.x * this.rightV.x + L.y * this.rightV.y + L.z * this.rightV.z;
    const cy = L.x * this.upV.x + L.y * this.upV.y + L.z * this.upV.z;
    const cz = -(L.x * this.dirV.x + L.y * this.dirV.y + L.z * this.dirV.z);
    const d = this.lastL;
    const moved = (cx - d.x) * (cx - d.x) + (cy - d.y) * (cy - d.y) + (cz - d.z) * (cz - d.z) > LOOK_BODY_TUNE.stillMoves * LOOK_BODY_TUNE.stillMoves;
    const tan = this.cardV.x;
    const grew = this.lastTan < 0 || Math.abs(tan - this.lastTan) > this.lastTan * 0.01 || (this.fixedHalf > 0 && Math.abs(this.half - this.lastHalf) > this.lastHalf * 0.01);
    if (moved || grew) return true;
    // (the sky round's maker P, B) its axis or its meridian moved in the card's frame, or its own turn, by as much as its light
    if (this.fr.pose !== null) {
      const q = this.poseQ;
      const sm = LOOK_BODY_TUNE.stillMoves;
      const qx = q._x;
      const qy = q._y;
      const qz = q._z;
      const qw = q._w;
      // the turn's second column (the axis) and third (the meridian)
      const ax = 2 * (qx * qy - qz * qw);
      const ay = 1 - 2 * (qx * qx + qz * qz);
      const az = 2 * (qy * qz + qx * qw);
      const mx = 2 * (qx * qz + qy * qw);
      const my = 2 * (qy * qz - qx * qw);
      const mz = 1 - 2 * (qx * qx + qy * qy);
      const r = this.rightV;
      const u = this.upV;
      const d = this.dirV;
      const a1 = ax * r.x + ay * r.y + az * r.z - this.lastA.x;
      const a2 = ax * u.x + ay * u.y + az * u.z - this.lastA.y;
      const a3 = -(ax * d.x + ay * d.y + az * d.z) - this.lastA.z;
      const m1 = mx * r.x + my * r.y + mz * r.z - this.lastM.x;
      const m2 = mx * u.x + my * u.y + mz * u.z - this.lastM.y;
      const m3 = -(mx * d.x + my * d.y + mz * d.z) - this.lastM.z;
      if (a1 * a1 + a2 * a2 + a3 * a3 > sm * sm || m1 * m1 + m2 * m2 + m3 * m3 > sm * sm) return true;
    }
    // its own turn (a share of its day under a system, its place's spin in a zone, `spinFor`): its surface moved by the same angle
    // as a light would
    if (this.fr.spin !== 0) {
      let ds = (this.fr.spin * this.fr.clock) / 360 - this.lastSpin;
      ds -= Math.round(ds);
      if (ds * 6.283185307179586 > LOOK_BODY_TUNE.stillMoves || -ds * 6.283185307179586 > LOOK_BODY_TUNE.stillMoves) return true;
    }
    // (the sky round's maker L, D) a shadow on it came, went or moved as far as a light would
    if (this.shadeMoved(false)) return true;
    // a model's light from below, what is laid over its lamps or a dial of its moved, by the held station's own steps
    if (this.model && (shineMoved(this.lastModel, 0, this.built.LU.below.value, this.model.tint) || MODEL_BODY_STATE.version !== this.lastDials)) return true;
    return false;
  }

  /** A model's light from below and what its lamps are divided by, from the light on it and what its card lays over its picture (`over`). */
  lightModel(motion: LookMotion | null): void {
    const mo = this.model;
    if (!mo) return;
    const below = this.built.LU.below.value;
    if (this.plan.where === 'sky') groundShineInto(below, this.lightW, motion);
    else if (this.plan.shine) shineInto(below, this.plan.shine, this.lightW);
    lampTintInto(mo.tint, this.over);
    const held = motion ? motion.held : undefined;
    if (held === undefined) return;
    // (its star is one here: its colour and strength are laid on the whole picture by its card)
    const star = this.built.LU.sunColour.value;
    star.x = 1;
    star.y = 1;
    star.z = 1;
    heldInto(star, mo.tint, held);
  }

  /**
   * (Maker L, D) Whether its casters differ from those last drawn (their number, or a caster's way or angular size by
   * `LOOK_BODY_TUNE.stillMoves`); with `take`, they are taken as drawn instead. Allocates nothing.
   */
  shadeMoved(take: boolean): boolean {
    const sh = this.fr.shade;
    const n = sh ? sh.n : 0;
    const last = this.lastShade;
    if (take) this.lastShadeN = n;
    else if (n !== this.lastShadeN) return true;
    if (!sh) return false;
    const sm = LOOK_BODY_TUNE.stillMoves;
    const c = sh.c;
    for (let i = 0; i < n; i++) {
      const o = i * 12;
      const x = c[o];
      const y = c[o + 1];
      const z = c[o + 2];
      const l = Math.sqrt(x * x + y * y + z * z);
      const k = l > 1e-12 ? 1 / l : 0;
      const ux = x * k;
      const uy = y * k;
      const uz = z * k;
      const r = c[o + 5] * k;
      const q = 4 * i;
      if (take) {
        last[q] = ux;
        last[q + 1] = uy;
        last[q + 2] = uz;
        last[q + 3] = r;
      } else {
        const dx = ux - last[q];
        const dy = uy - last[q + 1];
        const dz = uz - last[q + 2];
        const dr = r - last[q + 3];
        if (dx * dx + dy * dy + dz * dz > sm * sm || (dr < 0 ? -dr : dr) > sm) return true;
      }
    }
    return false;
  }

  /** What `changed` compares against next, taken as it is drawn. */
  took(frame: number): void {
    // (the sky round's maker L, D) its casters, as drawn
    this.shadeMoved(true);
    const L = this.lightW;
    this.lastL.x = L.x * this.rightV.x + L.y * this.rightV.y + L.z * this.rightV.z;
    this.lastL.y = L.x * this.upV.x + L.y * this.upV.y + L.z * this.upV.z;
    this.lastL.z = -(L.x * this.dirV.x + L.y * this.dirV.y + L.z * this.dirV.z);
    this.lastTan = this.cardV.x;
    this.lastHalf = this.half;
    this.lastDrawn = frame;
    // (the sky round's maker P, B) its axis and meridian in the card's frame and its own turn, as drawn
    if (this.fr.pose !== null) {
      const q = this.poseQ;
      const qx = q._x;
      const qy = q._y;
      const qz = q._z;
      const qw = q._w;
      const ax = 2 * (qx * qy - qz * qw);
      const ay = 1 - 2 * (qx * qx + qz * qz);
      const az = 2 * (qy * qz + qx * qw);
      const mx = 2 * (qx * qz + qy * qw);
      const my = 2 * (qy * qz - qx * qw);
      const mz = 1 - 2 * (qx * qx + qy * qy);
      const r = this.rightV;
      const u = this.upV;
      const d = this.dirV;
      this.lastA.x = ax * r.x + ay * r.y + az * r.z;
      this.lastA.y = ax * u.x + ay * u.y + az * u.z;
      this.lastA.z = -(ax * d.x + ay * d.y + az * d.z);
      this.lastM.x = mx * r.x + my * r.y + mz * r.z;
      this.lastM.y = mx * u.x + my * u.y + mz * u.z;
      this.lastM.z = -(mx * d.x + my * d.y + mz * d.z);
    }
    if (this.fr.spin !== 0) this.lastSpin = (this.fr.spin * this.fr.clock) / 360;
    else this.lastSpin = -0.5;
    if (this.model) {
      const m = this.lastModel;
      m[0] = this.built.LU.below.value.w;
      m[1] = this.model.tint.x;
      m[2] = this.model.tint.z;
      this.lastDials = MODEL_BODY_STATE.version;
    }
  }

  /** (The sky round's maker P, B) stood by a pose of its system: the `j`th of `poses` (`bodyPose.ts`), into the kept turn's fields. */
  stand(poses: Float64Array, j: number): void {
    poseQuatInto(poses, j, this.poseQ);
    this.fr.pose = this.poseQ;
  }

  /** Its disc's half angle across (radians) and its card's distance from the eye in its group: written by the frame. */
  half = 0.05;
  /** (The sky round's maker P, C) the largest half angle a body sized by its distance is drawn at (radians), else 0. */
  fixedHalf = 0;
  /** (Maker P, C) its half angle when last drawn (a body sized by its distance is drawn again when it grows or shrinks 1%). */
  lastHalf = -0.5;
  cardR = 1.5;
  /** A dome's scale as last worked (`domeOutline`, worked again only when its half angle moves). */
  private domeHalf = -1;
  private domeScale = 1;

  /**
   * Everything that follows from its direction (`dirV`), half angle (`half`) and card distance (`cardR`), every number into a
   * field (a number handed across a call is a number made; the frame calls this for every body shown): its card's frame (right
   * levelled, up = back × right, as `turnSkyBody` turns a card; kept as the bodies' frame wrote it where `ownFrame`), its turn
   * (three's `setFromRotationMatrix` written out), its reach's tangent (`lookExtentTan` written out), the look stood in its
   * scene (a sphere one over the half angle's sine away, its radius 1, the look's own unit; a dome scaled to fill the angle
   * with its outline), its camera turned as the card is with the card's frustum (its matrices written as columns), and the
   * card itself placed (its matrix written likewise, `matrixAutoUpdate` off).
   */
  pose(ownFrame: boolean): void {
    const d = this.dirV;
    const r = this.rightV;
    const u = this.upV;
    if (!ownFrame) {
      const hz = Math.sqrt(d.x * d.x + d.z * d.z);
      if (hz > 1e-6) {
        r.x = -d.z / hz;
        r.y = 0;
        r.z = d.x / hz;
      } else {
        r.x = 1;
        r.y = 0;
        r.z = 0;
      }
      u.x = -d.y * r.z + d.z * r.y;
      u.y = -d.z * r.x + d.x * r.z;
      u.z = -d.x * r.y + d.y * r.x;
    }
    // the turn: columns right, up and back (-dir), as three's `setFromRotationMatrix` reads them
    const m11 = r.x;
    const m12 = u.x;
    const m13 = -d.x;
    const m21 = r.y;
    const m22 = u.y;
    const m23 = -d.y;
    const m31 = r.z;
    const m32 = u.z;
    const m33 = -d.z;
    const q = this.turn as Any;
    const trace = m11 + m22 + m33;
    if (trace > 0) {
      const s = 0.5 / Math.sqrt(trace + 1);
      q._w = 0.25 / s;
      q._x = (m32 - m23) * s;
      q._y = (m13 - m31) * s;
      q._z = (m21 - m12) * s;
    } else if (m11 > m22 && m11 > m33) {
      const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      q._w = (m32 - m23) / s;
      q._x = 0.25 * s;
      q._y = (m12 + m21) / s;
      q._z = (m13 + m31) / s;
    } else if (m22 > m33) {
      const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      q._w = (m13 - m31) / s;
      q._x = (m12 + m21) / s;
      q._y = 0.25 * s;
      q._z = (m23 + m32) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
      q._w = (m21 - m12) / s;
      q._x = (m13 + m31) / s;
      q._y = (m23 + m32) / s;
      q._z = 0.25 * s;
    }
    // its reach's tangent (`lookExtentTan`): its bounding sphere's angle from where its body fills `half`, under 80 degrees
    const h = this.half > 0 ? this.half : 0;
    const b = this.built;
    // (the sky round's maker P, C) a body sized by its distance stands its scene as at the largest it is ever drawn (`fixedHalf`)
    // and is scaled down to its size now about the camera (the very picture, by similar triangles), so its frustum and its card
    // are set once and never again as it grows and shrinks in play (three's projection hands numbers across its calls)
    const fixed = this.fixedHalf > 0 && b.look?.kind !== 'dome';
    const hh = fixed ? (this.fixedHalf > h ? this.fixedHalf : h) : h;
    const sh = Math.sin(hh);
    const sE = sh * (this.reach > 1 ? this.reach * 1.05 : 1.05);
    const a = Math.asin(sE < SIN_80 ? sE : SIN_80);
    const tanE = Math.tan(a);
    this.cardV.x = tanE;
    // the look stood in its scene
    const D = sh > 1e-6 ? 1 / sh : 1e6;
    const root = b.root;
    root.position.x = d.x * D;
    root.position.y = d.y * D;
    root.position.z = d.z * D;
    let sc = 1;
    if (fixed) {
      const s0 = Math.sin(h);
      sc = sh > 1e-9 ? s0 / sh : 1;
    } else if (b.look?.kind === 'dome' && b.profile) {
      if (Math.abs(h - this.domeHalf) > 1e-5) {
        this.domeHalf = h;
        this.domeScale = domeOutline(b.profile, h < HALF_PI_LESS ? h : HALF_PI_LESS, D).scale;
      }
      sc = this.domeScale;
      this.fr.sphereRadius = 1;
    } else this.fr.sphereRadius = 0;
    if (root.scale.x !== sc) {
      root.scale.x = sc;
      root.scale.y = sc;
      root.scale.z = sc;
    }
    // its camera at its scene's origin turned as the card is
    const c = this.cam;
    const e = c.matrixWorld.elements;
    e[0] = m11;
    e[1] = m21;
    e[2] = m31;
    e[3] = 0;
    e[4] = m12;
    e[5] = m22;
    e[6] = m32;
    e[7] = 0;
    e[8] = m13;
    e[9] = m23;
    e[10] = m33;
    e[11] = 0;
    e[12] = 0;
    e[13] = 0;
    e[14] = 0;
    e[15] = 1;
    const v = c.matrixWorldInverse.elements;
    v[0] = m11;
    v[1] = m12;
    v[2] = m13;
    v[3] = 0;
    v[4] = m21;
    v[5] = m22;
    v[6] = m23;
    v[7] = 0;
    v[8] = m31;
    v[9] = m32;
    v[10] = m33;
    v[11] = 0;
    v[12] = 0;
    v[13] = 0;
    v[14] = 0;
    v[15] = 1;
    // its frustum, set again only when the reach outgrows it or shrinks well inside it, or its depth leaves the near and far
    // planes (three's projection hands numbers across its calls: a number made a frame were it set every frame); the card spans
    // the frustum's own tangent, so the picture lands on it at the body's true size whatever the frustum's margin
    const reach = this.reach * (fixed ? 1 : sc) * 1.05;
    if (tanE > this.camTan || tanE < this.camTan * 0.97 || D - reach < this.camNear || D + reach > this.camFar) {
      const nearAt = (D - reach) * 0.9;
      this.camTan = tanE * 1.01;
      this.camNear = nearAt > D * 0.02 ? nearAt : D * 0.02;
      this.camFar = (D + reach) * 1.1;
      c.fov = (2 * Math.atan(this.camTan) * 180) / Math.PI;
      c.near = this.camNear;
      c.far = this.camFar;
      c.updateProjectionMatrix();
    }
    const tanC = this.camTan;
    this.cardV.x = tanC;
    // its card: right and up times its width, back, at its distance along its way
    const R = this.cardR;
    const w = 2 * tanC * R;
    const k = this.card.matrix.elements;
    k[0] = m11 * w;
    k[1] = m21 * w;
    k[2] = m31 * w;
    k[3] = 0;
    k[4] = m12 * w;
    k[5] = m22 * w;
    k[6] = m32 * w;
    k[7] = 0;
    k[8] = m13;
    k[9] = m23;
    k[10] = m33;
    k[11] = 0;
    k[12] = d.x * R;
    k[13] = d.y * R;
    k[14] = d.z * R;
    k[15] = 1;
    this.card.matrixWorldNeedsUpdate = true;
  }
}

const SIN_80 = Math.sin((80 * Math.PI) / 180);
const HALF_PI_LESS = Math.PI / 2 - 0.05;

/** The card's graph in a ground sky: the picture through the world's air, held to `seenMost`, the sky put back where it covers. */
function skyCardMaterial(b: { cardV: THREE.Vector4; dirV: THREE.Vector3; rightV: THREE.Vector3; upV: THREE.Vector3 }, picture: THREE.Texture): THREE.Material {
  const m = premultipliedCard('gpu: sky body (look)');
  const tables = AIR.tables;
  const c = uniform(b.cardV);
  const dirW = uniform(b.dirV);
  const rightW = uniform(b.rightV);
  const upW = uniform(b.upV);
  const eye = eyeExposureNode();
  const PI = Math.PI;
  m.colorNode = Fn(() => {
    const at = uv();
    // the card's ray in the world (directions alone): its tangent plane's coordinates over the card's half width's tangent
    const tx = at.x.sub(0.5).mul(c.x.mul(2));
    const ty = at.y.sub(0.5).mul(c.x.mul(2));
    const dW = normalize(rightW.mul(tx).add(upW.mul(ty)).add(dirW)).toVar('lookDW');
    const Tw = (tables ? vec3(tables.transmittanceToSpace(dW)) : vec3(1)).toVar('lookTw');
    const skyBack = (tables ? vec3(tables.skyRadiance(dW)) : vec3(0)).toVar('lookSkyBack');
    // (the sky round's fixer) the star's full light on a body (`bodyTop`: an eclipse of our own sun is no shadow on it; its own
    // shadows are its look's), the disc's where no applied system shades it
    const sunTop = tables ? (tables.nodes.bodyTop ?? tables.nodes.sunTop) : vec3(1);
    const imp = texture(picture, pictureAt(at)).toVar('lookImp');
    // the light a white surface facing the star would send through the air, times the eye: one factor for the whole body
    const whiteLum = dot(Tw.mul(sunTop), vec3(LUMA[0], LUMA[1], LUMA[2])).mul(1 / PI).mul(eye);
    const hold = min(float(1), c.w.div(max(whiteLum, 1e-30)));
    const own = imp.rgb.mul(Tw).mul(sunTop).mul(1 / PI).mul(hold).mul(c.z);
    const alpha = clamp(imp.a, 0, 1).mul(c.y).toVar('lookAlpha');
    return vec4(own.mul(c.y).add(skyBack.mul(alpha)), alpha);
  })();
  return markMotion(m, 'sky');
}

/** The card's graph in space: the picture lit by the zone's star at the main light's strength over pi (the Lambert sphere's light). */
function spaceCardMaterial(b: { lightV: THREE.Vector3; cardV: THREE.Vector4 }, picture: THREE.Texture): THREE.Material {
  const m = premultipliedCard('gpu: space planet (look)');
  // (the planet viewer's fix of 5 Dec) in the solid list, blended all the same by its own factors (three turns blending off
  // only for Normal on a material that is not transparent), so it is ordered by distance with the zone's spheres and air shells
  // (`SPACE_BODY_ORDER`): in the see-through list three sorted every card by its depth in the view, which turned over as the
  // camera turned, and a card always came after every sphere whatever stood nearer.
  m.transparent = false;
  const light = uniform(b.lightV);
  const c = uniform(b.cardV);
  m.colorNode = Fn(() => {
    const imp = texture(picture, pictureAt(uv())).toVar('lookImp');
    const alpha = clamp(imp.a, 0, 1).mul(c.y);
    return vec4(imp.rgb.mul(light).mul(c.y), alpha);
  })();
  return markMotion(m, 'sky');
}

/**
 * (The planet viewer's fix, its second part, 5 Dec) A look's added layers (three's `AdditiveBlending`: a Scattered air's shell, a
 * painted rim or halo, a belt's dust) add their light to the body's picture and leave its alpha as it stands, as they leave
 * whatever is behind them in the viewer, which draws a look straight onto its own sky. Three's additive blend on WebGPU adds the
 * source's alpha into the target too (one and one), and each of those graphs writes an alpha of one, so the Scattered air's shell
 * marked its whole reach as covered: past the limb its light is almost nought, and the card laid a black ring of nearly full
 * alpha round the planet out to its air's top (Naboo's to 1.4 radii, Tatooine's to 1.15), over the stars, a farther moon beside
 * it, and on the ground the sky put back in its place. The same colour factors as three's own (the source times its alpha, plus
 * what stands), the alpha's nought and one; `seeKindOf` reads them as the same added draw. Every material under `root` once, at
 * a set's making behind its screen, before its programs are compiled. Answers how many it changed. The viewer's own looks keep
 * three's blend: it draws no picture.
 */
export function addedCoverNothing(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    const list = Array.isArray(mat) ? mat : [mat];
    for (const m of list) {
      if (m.blending !== THREE.AdditiveBlending) continue;
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.AddEquation;
      m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor;
      m.blendDst = THREE.OneFactor;
      m.blendEquationAlpha = THREE.AddEquation;
      m.blendSrcAlpha = THREE.ZeroFactor;
      m.blendDstAlpha = THREE.OneFactor;
      m.needsUpdate = true;
      n++;
    }
  });
  return n;
}

/** A card blended premultiplied over what is behind it (one and one less its alpha), no depth written, no fog. */
function premultipliedCard(name: string): Any {
  const m = new MeshBasicNodeMaterial();
  m.name = name;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  // the alpha is the graph's own (three multiplies a node material's alpha by its opacity)
  m.opacityNode = float(1);
  // Pass 3, wave 2 (maker B): drawn at infinity, so into the colour behind the clouds, never the see-through layer.
  return markSkyBehind(m);
}

export type LookBodiesReport = Record<string, unknown>;

/** A look for an extra body that names none: the viewer's preset of its kind's recipe (a giant's bands, a moon's craters). */
export function presetFor(kind: string): BodyLook | null {
  const recipe = kind === 'giant' ? 'gasgiant' : kind === 'planet' ? 'terran' : 'moon';
  for (const [id, p] of Object.entries(PRESETS as Record<string, { recipe?: string; group?: string; shape?: unknown; volume?: unknown }>)) {
    if (p.recipe === recipe && !p.shape && !p.volume) return presetLook(id) as unknown as BodyLook;
  }
  return null;
}

/** A world's bodies in their looks: one set a sky or a zone, made behind its loading screen. */
export class LookBodies {
  private readonly bodies: LookBody[] = [];
  private readonly renderer: Any;
  private frames = 0;
  private motionClock = 0;
  private wallClock = 0;
  /** What the screen took (bakes, compiles), for the console. */
  private readonly made: Record<string, unknown>[] = [];
  private readonly clear = new THREE.Color();
  /** The quality tier the set was made at (0 Low to 3 Ultra): its pictures' sizes and a moving look's cadence (`everyFor`). */
  tier = 3;

  private constructor(renderer: Any) {
    this.renderer = renderer;
  }

  /**
   * A sky's or a zone's bodies in their looks, behind its loading screen: each look built on the game's card (its kit asked
   * first so its bake builds nothing in its draws), its programs compiled against its own picture, drawn once, and its card
   * made (hung by the caller in the group it names, before that group is warmed). `tier` the quality tier (0 Low to 3 Ultra).
   */
  static async make(renderer: Any, plans: readonly LookBodyPlan[], tierAsked: number, putOff: string[] = []): Promise<LookBodies> {
    const s = new LookBodies(renderer);
    // a custom set of settings (`tierIndexOf`'s −1) takes High's, as the bodies' air does (`lookTierOf`)
    const tier = lookTierOf(tierAsked);
    s.tier = tier;
    CURRENT.add(s);
    installLookBodiesDebug(renderer);
    if (!plans.length) return s;
    setBakeRenderer(renderer);
    // the game's storms recorded ahead behind the screen and played back in its frames (`weather.js`' `STORM_TAPE`)
    STORM_TAPE.on = true;
    // every picture and mesh a look names: a shipped photo of his, and in development alone his imported folder's (`privateSky.ts`)
    setPictureSource(gamePictureSource((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'));
    const choice = lookAirChoiceFor(tier);
    setAirChoice(choice);
    // a look's gas marched at the viewer's baked tiers alone, as the zone's volumes are (its live High is never the game's)
    setVolumeQuality(tierStart('looks.gas', TIER_NAMES[tier]));
    // (the planet wave) each body's programs asked as it is made and waited on after the last is made, so the planets' programs
    // compile side by side while the next one's kit lands and bakes; every wait bounded by the screen's one deadline
    const asked: { b: LookBody; drew: Promise<boolean>; rec: Record<string, unknown> }[] = [];
    // (the planet wave) the looks as built: each bake at the use's size (a sky body's smaller), its air the ground world's where it
    // shows one, made whole first (every slot and setting present, as the viewer makes every look it draws: `looks.js`'
    // `makeLook`); and each one kept on this computer read from its file at once, side by side (`planetStore.ts`)
    setPlanetStoreCard(renderer);
    await askPlanetStore();
    const looks = plans.map((plan) => sizedLook(makeLook(plan.look as unknown as Record<string, unknown>) as unknown as BodyLook, planBakeSize(plan)));
    const reads = looks.map((look, i) => {
      const gen = look.generated as Any;
      if (!gen || look.kind !== 'sphere') return null;
      const w = bakeWidthOf(Number(gen.size));
      const clouds = !!(look as Any).layers?.clouds?.on;
      labelPlanet(gen, clouds, w, `${plans[i].id} at ${plans[i].place}`);
      return planetKept(gen, clouds, w) ? readPlanet(gen, clouds, w, w / 2) : null;
    });
    // (the planet wave) each plan's own wait, all at once, for what is left of the screen's deadline: its kept bake's read (a look
    // kept on this computer is laid from its file, `GeneratedSet.fill`: no kit, no bake; a read that does not come by then is baked
    // as any other), else its kit's own landing (its passes' pipelines in: `lookBake.ts`), the very kit the screen's start asked.
    // The plans are made as their waits answer: one slow kit (a cold molten world's took 72 s on this card) never holds a plan
    // whose kit has landed, where waiting on them one after another let it spend the deadline and put off every plan behind it
    // (their own programs left no time). A kit not landed by the deadline puts its body off. (A set of make's own was asked here
    // before, a second ask that answered at once with nothing landed.)
    const t00 = performance.now();
    type Answer = { i: number; kept: PlanetLayers | null; ok: boolean; ms: number };
    const answered: Answer[] = [];
    let wake: (() => void) | null = null;
    const answer = (a: Answer): void => {
      answered.push(a);
      const w = wake;
      wake = null;
      w?.();
    };
    for (let i = 0; i < plans.length; i++) {
      const look = looks[i];
      const gen = look.generated as Any;
      const baked = !!gen && look.kind === 'sphere';
      void (async (): Promise<Answer> => {
        const left = lookScreenLeft(performance.now());
        // (a model's files are waited on as a kit is: one still on its way at the deadline puts its body off)
        if (look.kind === 'model' && look.model) return { i, kept: null, ok: await modelWithin(look.model, left), ms: performance.now() - t00 };
        const kept = reads[i] && left > 0 ? await byDeadline(reads[i]!.catch(() => null), left, null) : null;
        const ok = !baked || !!kept || (await kitWithin(renderer, look, Number(gen.size) || 1024, lookScreenLeft(performance.now())));
        // (its gas has a program of its own, whether its ground was kept or is baked)
        const gas = ok && (await gasWithin(renderer, look, lookScreenLeft(performance.now())));
        return { i, kept, ok: gas, ms: performance.now() - t00 };
      })()
        .catch((): Answer => ({ i, kept: null, ok: false, ms: performance.now() - t00 }))
        .then(answer);
    }
    for (let n = 0; n < plans.length; n++) {
      while (!answered.length) await new Promise<void>((r) => (wake = r));
      const { i, kept, ok, ms: kitMs } = answered.shift()!;
      const plan = plans[i];
      const t0 = performance.now();
      const look = looks[i];
      const baked = !!look.generated && look.kind === 'sphere';
      if (!ok) {
        putOff.push(plan.place);
        notePutOff(plan.place, look.kind === 'model' ? "its model not read by the screen's deadline" : "its kit not landed by the screen's deadline");
        continue;
      }
      if (kept) setStoredBake(look, kept);
      setAirRecordFor(look, plan.record);
      // a body of a zone in true orbit takes the other bodies' shadows in its own light, as one of a ground's sky does (built for a
      // place, `build.js`' `shadeLight`): without them a moon stays in full sun behind its giant while the ships over it go dark
      const turning = plan.where === 'space' && (plan.item ?? -1) >= 0;
      let built: BuiltLook;
      try {
        built = await buildLook(look, { place: plan.where === 'sky' || turning });
      } catch (err) {
        setAirRecordFor(look, null);
        console.warn(`sky: the look ${plan.id} at ${plan.place} could not be built (${(err as Error).message}); SWG's picture there`);
        continue;
      } finally {
        // (a built look holds its model itself)
        if (look.kind === 'model' && look.model) releaseModel(look.model);
      }
      // (the planet wave) its bake drew every layer, else baked again while the deadline lasts, else the body put off: a body is
      // never kept with a blank layer (a pass whose pipeline the card had not yet taken leaves its picture as cleared)
      const tb = performance.now();
      const whole = baked ? await s.bakeWhole(built) : true;
      if (!whole) {
        LOOK_SCREEN_STATS.blankBakes++;
        setAirRecordFor(built.look, null);
        disposeLook(built);
        putOff.push(plan.place);
        notePutOff(plan.place, "its bake still blank at the screen's deadline");
        continue;
      }
      // its added layers add light to its picture and cover nothing (`addedCoverNothing`), before its programs are compiled
      addedCoverNothing(built.root);
      // and it is seen from close by, so it is drawn round
      if (turning) roundBody(built, true);
      const size = lookBodyPictureSize(screenShareOf(plan.halfRad, Math.max(1, Number(built.radius) || 1), plan.fovDeg), LOOK_BODY_IN.screenH, plan.where, tier);
      const target = new RenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: LOOK_BODY_TUNE.samples, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      target.texture.name = `look body ${plan.id}`;
      const b = new LookBody(plan, built, size, target);
      b.cardV.w = BODY_TUNE.seenMost;
      b.attach(plan.where === 'sky' ? skyCardMaterial(b, target.texture) : spaceCardMaterial(b, target.texture));
      // (its card is hung in its group only once its first picture has drawn, below: a body put off never met the world's group,
      // so letting its card's material go needs no word to the world's renderers, `drop`)
      s.bodies.push(b);
      // stood once where it will first be seen, then its programs asked against its own picture (drawn once they are in, below)
      s.placeFirst(b);
      const tc = performance.now();
      const set = built.gen as GeneratedSet | null;
      const rec: Record<string, unknown> = { place: plan.place, look: plan.id, where: plan.where, picture: size, kitMs: Math.round(kitMs), bakeCheckMs: Math.round(tc - tb), buildMs: Math.round(tc - t0), air: built.airMode, reach: Number(b.reach.toFixed(3)), kept: !!(set && set.filled && !set.bakes) };
      // (the planet wave) its programs in by the deadline and its first picture drawn, waited on beside the plans still waiting
      // on their kits (a body made early has the rest of the deadline for its own programs), else the body put off below
      const drew = s.drawnWithin(b, s.compile(b)).then((d) => {
        rec.compileMs = Math.round(performance.now() - tc);
        return d;
      });
      asked.push({ b, drew, rec });
    }
    for (const a of asked) {
      const drew = await a.drew;
      if (!drew) {
        LOOK_SCREEN_STATS.blankPictures++;
        putOff.push(a.b.plan.place);
        notePutOff(a.b.plan.place, "its programs or first picture not in by the screen's deadline");
        s.drop(a.b);
        continue;
      }
      a.b.plan.group.add(a.b.card);
      s.made.push(a.rec);
    }
    // made as their waits answered, kept in the plans' own order (the console's and the pictures' numbering)
    const at = (place: unknown): number => plans.findIndex((p) => p.place === place);
    s.bodies.sort((a, b) => plans.indexOf(a.plan) - plans.indexOf(b.plan));
    s.made.sort((a, b) => at(a.place) - at(b.place));
    return s;
  }

  /**
   * (The planet wave) Whether a built look's bake drew every layer it reads (its surface, relief and clouds: each varies across
   * its picture when drawn, `bakeDrew`), its bake made again into its own targets while the screen's deadline lasts where one
   * did not (its kit waited on again first, `LOOK_BODY_TUNE.retryMs` between tries). The extra channels' picture is not read:
   * it may be one colour where a look has nothing in a channel, and its pass is one of the kit's, landed with the rest.
   */
  private async bakeWhole(built: BuiltLook): Promise<boolean> {
    const set = built.gen as GeneratedSet | null;
    if (!set || set.disposed) return true;
    const r = this.renderer;
    for (;;) {
      const surface = (await set.pixels(r, 'surface')) as Uint8Array | null;
      const relief = (await set.pixels(r, 'relief')) as Uint8Array | null;
      const clouds = set.clouds ? ((await set.pixels(r, 'clouds')) as Uint8Array | null) : null;
      if (bakeDrew(surface) && bakeDrew(relief) && (!set.clouds || bakeDrew(clouds))) {
        // (the planet wave) a fresh bake drawn whole kept on this computer, every layer as read back here (the extra channels
        // read now): handed to the store and never awaited, its upload the browser's (`planetStore.ts`); a laid one is kept already
        const gen = (built.look as BodyLook | null)?.generated as Any;
        if (set.bakes > 0 && gen && planetStoreOn()) {
          const more = set.more ? ((await set.pixels(r, 'more')) as Uint8Array | null) : null;
          if (!set.more || more) void writePlanet(gen, !!set.clouds, set.width, set.height, { surface, relief, clouds, more });
        }
        return true;
      }
      LOOK_SCREEN_STATS.rebakes++;
      const left = lookScreenLeft(performance.now());
      if (!(left > 0)) return false;
      await kitWithin(r, built.look as BodyLook, set.width, left);
      await new Promise((res) => setTimeout(res, Math.min(LOOK_BODY_TUNE.retryMs, lookScreenLeft(performance.now()))));
      if (!(lookScreenLeft(performance.now()) > 0)) return false;
      await rebakeBuilt(built);
    }
  }

  /**
   * (The planet wave) A body's programs in and its first picture drawn, within the screen's deadline: its compile's answer and
   * each of its materials' own landings waited on (`landingOf`: the warm-up's answer comes at its timer whatever stands), then
   * drawn, and a drawn picture's middle read back (the body stands there, its card's frustum about it): drawn again every
   * `retryMs` while it comes back clear. False where it never drew by the deadline. Behind a screen alone.
   */
  private async drawnWithin(b: LookBody, compiled: Promise<unknown>): Promise<boolean> {
    const left = lookScreenLeft(performance.now());
    if (left > 0) await byDeadline(compiled.catch(() => undefined), left, undefined);
    const lands: Promise<void>[] = [];
    b.scene.traverse((o: Any) => {
      const m = o.material;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) {
        const p = landingOf(x);
        if (p) lands.push(p);
      }
    });
    // a landing already in is taken as in, though the deadline is spent (`byDeadline` answers it before its timer of nought)
    if (lands.length && !(await byDeadline(Promise.all(lands).then(yes, yes), lookScreenLeft(performance.now()), false))) return false;
    for (;;) {
      this.draw1(b);
      if (await this.pictureDrew(b)) return true;
      const left = lookScreenLeft(performance.now());
      if (!(left > 0)) return false;
      await new Promise((res) => setTimeout(res, Math.min(LOOK_BODY_TUNE.retryMs, left)));
    }
  }

  /** Whether a body's picture holds it: a block about its middle read back, some texel there not clear. A body unplaced passes. */
  private async pictureDrew(b: LookBody): Promise<boolean> {
    // a generated sphere's alone (a pictured look's or a gas's middle may be clear by its own making)
    const L = b.built.look as { kind?: string; generated?: unknown } | null;
    if (!L || L.kind !== 'sphere' || !L.generated) return true;
    if (!b.up && b.plan.where === 'space') return true;
    const n = Math.min(16, b.size);
    const at = (b.size - n) >> 1;
    const raw = (await this.renderer.readRenderTargetPixelsAsync(b.target, at, at, n, n)) as Uint16Array | null;
    if (!raw) return false;
    for (let i = 3; i < raw.length; i += 4) if ((raw[i] & 0x7fff) !== 0) return true;
    return false;
  }

  /**
   * (The planet wave) A body made and then put off: its look, picture and card let go. Its card was never hung in its group
   * (`make` hangs a card once its first picture has drawn), so no frame of the world's ever drew it and its material is in none
   * of the world's renderers' sets: it goes with no `forget`, unlike `dispose`'s.
   */
  private drop(b: LookBody): void {
    const i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
    b.card.geometry.dispose();
    b.mat.dispose();
    setAirRecordFor(b.built.look, null);
    disposeLook(b.built);
    b.target.dispose();
    if (b.plan.mesh) b.plan.mesh.visible = true;
  }

  /** (The planet wave) The plans of the bodies this set draws whole (those put off by `make` are not among them). */
  madePlans(): LookBodyPlan[] {
    return this.bodies.map((b) => b.plan);
  }

  /** (The planet wave) Its bodies, for the console's read of their bakes. */
  bakedBodies(): readonly LookBody[] {
    return this.bodies;
  }

  /**
   * (The sky round's fixer) The bake kits of the plans' generated looks asked for now, never awaited, at the sizes `make` will
   * bake them at (one memo, `lookBake.ts`' `askKit`; a look kept on this computer at that size asks none, `warmKit`): called as
   * soon as an applied system's bodies are known behind a screen (`World.loadSky`, right after the motion is made), so the kits
   * of looks the screen's start did not warm (a system body's own look, an extra's preset: Mustafar's giants) compile beside the
   * world's loading rather than after it. Answers how many. (The planet wave: `make` asks every other kit itself as it begins,
   * each plan's before any wait, where a `ready` asked them before it.)
   */
  static warm(renderer: Any, plans: readonly LookBodyPlan[]): number {
    let n = 0;
    for (const plan of plans) {
      const look = sizedLook(makeLook(plan.look as unknown as Record<string, unknown>) as unknown as BodyLook, planBakeSize(plan));
      const gen = look.generated as Any;
      if (!gen || look.kind !== 'sphere') continue;
      if (warmKit(renderer, look, Number(gen.size) || 1024)) n++;
    }
    return n;
  }

  /** A body stood where its plan first puts it (a sky card straight up until the bodies' frame places it). */
  private placeFirst(b: LookBody): void {
    const p = b.plan;
    if (p.where === 'space' && p.mesh) this.placeSpace(b, null);
    else {
      b.dirV.x = 0;
      b.dirV.y = 1;
      b.dirV.z = 0;
      b.half = p.halfRad > 0 ? p.halfRad : 0.05;
      b.cardR = LOOK_BODY_TUNE.extraReach;
      b.pose(false);
    }
    this.lightFor(b, null);
    updateLookWith(b.built, b.fr);
  }

  /** The look's programs compiled against its own picture (its format, its samples, its depth), behind the screen. */
  private async compile(b: LookBody): Promise<void> {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(b.target);
    let p: Promise<unknown>;
    try {
      p = r.compileAsync(b.scene, b.cam) as Promise<unknown>;
    } finally {
      r.setRenderTarget(prev);
    }
    await p;
  }

  /**
   * Once a game frame, after the sky has placed its cards and the bodies' frame has read them (`SkyBodies.frame`), or after the
   * zone's planets are placed: each body's place, size, light and look's turn, and whether it is shown. `motion` the applied
   * system's (maker S's `SKY_MOTION.now`), null for SWG's sky. Allocates nothing.
   */
  frame(motion: LookMotion | null): void {
    this.frames++;
    const I = LOOK_BODY_IN;
    this.motionClock += I.dt;
    this.wallClock += I.dt;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const p = b.plan;
      if (p.where === 'space') {
        this.placeSpace(b, motion);
      } else if (p.byMotion && motion && p.item !== undefined && p.item >= 0) {
        // (the sky round's maker P, A) one route under an applied system: the motion's place, size, light and pose
        this.placeExtra(b, motion, p.item);
      } else if (p.card) {
        const st = p.card.disc.userData.swgBodyCard as BodyCardState | undefined;
        b.up = !!st && st.shown;
        if (b.up && st) {
          // its place, frame and size as the bodies' frame left them (`SkyBodies.frame`), its card at the SWG card's distance
          const sd = st.dir;
          const dv = b.dirV;
          dv.x = sd.x;
          dv.y = sd.y;
          dv.z = sd.z;
          b.rightV.copy(st.right);
          b.upV.copy(st.up);
          b.half = Math.atan(st.card.y);
          b.cardV.y = st.card.w;
          const dp = p.card.disc.position;
          const R = Math.sqrt(dp.x * dp.x + dp.y * dp.y + dp.z * dp.z);
          b.cardR = R > 1e-6 ? R : LOOK_BODY_TUNE.extraReach;
          b.pose(true);
        }
      } else if (motion && p.item !== undefined && p.item >= 0) {
        this.placeExtra(b, motion, p.item);
      } else b.up = false;
      b.card.visible = b.up && LOOK_BODY_SHOW.on;
      if (!b.up) continue;
      // its draw order: its SWG card's as the sky's frame left it, an extra's by its distance (the nearer drawn later, `nearOrder`),
      // in a zone in true orbit its own sphere's, which moves as the zone's bodies pass before and behind each other
      if (p.where === 'space' && motion) b.card.renderOrder = p.mesh!.renderOrder;
      else b.card.renderOrder = p.card && !p.byMotion ? p.card.disc.renderOrder : motion && motion.dist && p.item !== undefined && p.item >= 0 ? p.order + nearOrder(motion.dist[p.item]) : p.order;
      b.cardV.w = BODY_TUNE.seenMost;
      this.lightFor(b, motion);
      this.spinFor(b, motion);
      // (the sky round's maker L, D) its casters this frame, the light between the bodies' (`skyShade.ts`), by reference
      const sj = p.item ?? -1;
      b.fr.shade = motion && motion.shade && sj >= 0 ? (motion.shade.items[sj] ?? null) : null;
      if (motion !== null && motion.faces !== undefined) airLit(b.built, motion.faces, sj);
    }
  }

  /**
   * Before the scene's passes (the world's `airFrame`): each shown body's look stepped and drawn into its picture, a moving
   * look on the cadence (`LOOK_BODY_TUNE.everyFrames`), a still one when its light or size moved. Allocates nothing of ours.
   */
  draw(): void {
    WEATHER_TIME.motion = this.motionClock;
    WEATHER_TIME.wall = this.wallClock;
    const every = everyFor(this.tier);
    if (!LOOK_BODY_SHOW.on) return;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.up) continue;
      const due = b.moving ? this.frames - b.lastDrawn >= every : false;
      if (!due && !b.changed()) continue;
      updateLookWith(b.built, b.fr);
      this.draw1(b);
      b.took(this.frames);
    }
  }

  /** One body's look drawn into its picture. */
  private draw1(b: LookBody): void {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    r.setRenderTarget(b.target);
    r.setClearColor(0x000000, 0);
    try {
      r.clear(true, true, false);
      r.render(b.scene, b.cam);
    } finally {
      r.setClearColor(this.clear, alpha);
      r.setRenderTarget(prev);
    }
    b.drawn++;
  }

  /** An extra body of the applied system (no card of SWG's): at the motion's direction, its size the item's. */
  private placeExtra(b: LookBody, motion: LookMotion, j: number): void {
    const it = motion.items[j];
    const k = 3 * j;
    const dy = motion.dir[k + 1];
    const overcast = AIR.frame.overcast;
    const presence = 1 - (overcast > 0 ? (overcast < 1 ? overcast : 1) : 0);
    b.up = BODY_TUNE.off < 0.5 && !!it && it.drawn && dy > -0.3 && presence > 0.002;
    if (!b.up) return;
    const dv = b.dirV;
    dv.x = motion.dir[k];
    dv.y = dy;
    dv.z = motion.dir[k + 2];
    // (the sky round's maker P, C) its size now by its true distance, else its setting: each branch written into the field
    // itself (one value merged from a typed array's double and an object's number is a number made each frame)
    const sizes = motion.sizeNow;
    if (sizes) {
      b.half = sizes[j] * (Math.PI / 360);
      // its frame as at the largest it is drawn (its plan's size: `largestDeg`), set once
      b.fixedHalf = b.plan.halfRad;
    } else b.half = it.sizeDeg * (Math.PI / 360);
    b.cardV.y = presence;
    b.cardR = LOOK_BODY_TUNE.extraReach;
    b.pose(false);
    // (maker P, B) its pose in the sky's frame: the system's, turned by its turn (`bodyPose.ts`)
    const P = motion.pose;
    if (P) b.stand(P, j);
  }

  /**
   * A space planet: where its own sphere stands in the zone's group (which rides the camera), its size its sphere's. `motion` is a
   * zone's in true orbit (`src/space/zoneFrame.ts`), whose bodies grow, shrink and turn: a body of its system (`plan.item`) is framed
   * as at the widest it is drawn (`plan.halfRad`) and turned by its pose there.
   */
  private placeSpace(b: LookBody, motion: LookMotion | null): void {
    const mesh = b.plan.mesh!;
    const mp = mesh.position;
    const d = Math.sqrt(mp.x * mp.x + mp.y * mp.y + mp.z * mp.z);
    b.up = d > 1e-6;
    if (!b.up) return;
    const dv = b.dirV;
    dv.x = mp.x / d;
    dv.y = mp.y / d;
    dv.z = mp.z / d;
    const rad = b.radius * mesh.scale.x;
    const sin = rad / d;
    b.half = Math.asin(sin < 0.999 ? sin : 0.999);
    const j = b.plan.item ?? -1;
    const P = motion ? motion.pose : undefined;
    if (P !== undefined && j >= 0) {
      if (b.fixedHalf === 0) b.fixedHalf = b.plan.halfRad;
      b.stand(P, j);
    }
    b.cardV.y = 1;
    b.cardR = d;
    b.pose(false);
    // its own sphere stands down while its look draws it
    mesh.visible = false;
    const I = LOOK_BODY_IN;
    // (times its own brightness, one where its place sets none)
    b.lightV.x = (I.lightR / Math.PI) * b.ownLight;
    b.lightV.y = (I.lightG / Math.PI) * b.ownLight;
    b.lightV.z = (I.lightB / Math.PI) * b.ownLight;
    // (a zone's in true orbit lights its bodies by its own word, and a station as it lights the ships)
    const bright = motion ? motion.bright : undefined;
    if (bright === undefined || b.model) return;
    b.lightV.x *= bright[0];
    b.lightV.y *= bright[0];
    b.lightV.z *= bright[0];
  }

  /** The light on a body: from where its star really is under an applied system, else the world's casting sun (space: the zone's). */
  private lightFor(b: LookBody, motion: LookMotion | null): void {
    const L = b.lightW;
    const j = b.plan.item ?? -1;
    if (b.plan.where === 'space') {
      const own = b.plan.lightDir;
      if (own) {
        L.x = own.x;
        L.y = own.y;
        L.z = own.z;
      } else {
        const I = LOOK_BODY_IN;
        L.x = I.sunX;
        L.y = I.sunY;
        L.z = I.sunZ;
      }
      if (b.model) {
        const o = b.over;
        const l = b.lightV;
        o.x = l.x;
        o.y = l.y;
        o.z = l.z;
      }
    } else if (motion && j >= 0) {
      const k = 3 * j;
      L.x = motion.light[k];
      L.y = motion.light[k + 1];
      L.z = motion.light[k + 2];
    } else {
      const s = AIR.frame.sunDir;
      L.x = s.x;
      L.y = s.y;
      L.z = s.z;
    }
    if (!b.model) return;
    if (b.plan.where === 'sky') {
      const top = AIR.frame.bodyTop;
      const o = b.over;
      o.x = top.r;
      o.y = top.g;
      o.z = top.b;
    }
    b.lightModel(motion);
  }

  /** Its own turn: the motion's (a share of its own day, its spin in degrees a real day) under a system, its place's in a zone, else none. */
  private spinFor(b: LookBody, motion: LookMotion | null): void {
    const j = b.plan.item ?? -1;
    const fr = b.fr;
    // (the sky round's maker P, B) a body locked to its parent keeps the face its pose turns to it: no turn of its own
    if (motion && j >= 0 && motion.items[j] && motion.items[j].spinDeg !== 0 && !(fr.pose !== null && motion.locked && motion.locked[j])) {
      // `updateLookWith` turns by spin × clock / 360: a spin of 360 with the clock the share of its day
      fr.spin = 360;
      fr.clock = motion.spinTurn[j];
    } else {
      fr.spin = b.ownSpin;
      fr.clock = this.motionClock;
    }
  }

  get count(): number {
    return this.bodies.length;
  }

  /** The places this set draws. */
  places(): string[] {
    return this.bodies.map((b) => b.plan.place);
  }

  report(): LookBodiesReport {
    return {
      bodies: this.bodies.map((b) => ({
        place: b.plan.place,
        look: b.plan.id,
        where: b.plan.where,
        shown: b.up,
        picture: b.size,
        drawn: b.drawn,
        moving: b.moving,
        air: b.built.airMode,
        reach: Number(b.reach.toFixed(3)),
        halfWidthDeg: Number(((Math.atan(b.cardV.x) * 180) / Math.PI).toFixed(3)),
        discDeg: Number(((2 * b.half * 180) / Math.PI).toFixed(3)),
        dir: [b.dirV.x, b.dirV.y, b.dirV.z].map((v) => Number(v.toFixed(4))),
        lightInCard: [b.lightW.dot(b.rightV), b.lightW.dot(b.upV), -b.lightW.dot(b.dirV)].map((v) => Number(v.toFixed(3))),
      })),
      made: this.made,
      checks: { ...LOOK_SCREEN_STATS },
      tune: { ...LOOK_BODY_TUNE },
    };
  }

  /** The cards drawn this frame by look (the world's stand-downs: a sky card's own, a planet's sphere and shells). */
  drawsCard(card: SkyBodyCard): boolean {
    for (let i = 0; i < this.bodies.length; i++) if (this.bodies[i].plan.card === card) return true;
    return false;
  }

  /** A body's picture read back (the console's and the proofs': RGBA half floats as numbers), or null. */
  async picture(i: number): Promise<{ width: number; height: number; data: Float32Array } | null> {
    const b = this.bodies[i];
    if (!b) return null;
    const raw = (await this.renderer.readRenderTargetPixelsAsync(b.target, 0, 0, b.size, b.size)) as Uint16Array;
    const out = new Float32Array(raw.length);
    for (let k = 0; k < raw.length; k++) out[k] = THREE.DataUtils.fromHalfFloat(raw[k]);
    return { width: b.size, height: b.size, data: out };
  }

  /** Everything let go: the cards out of their groups, the looks, the pictures, the cards' materials. */
  dispose(forget: (materials: Iterable<THREE.Material>) => void): void {
    const mats: THREE.Material[] = [];
    for (const b of this.bodies) {
      b.card.removeFromParent();
      b.card.geometry.dispose();
      mats.push(b.mat);
      const inner: THREE.Material[] = [];
      b.built.root.traverse((o: Any) => {
        if (o.material) inner.push(o.material);
      });
      setAirRecordFor(b.built.look, null);
      disposeLook(b.built);
      b.target.dispose();
      if (b.plan.mesh) b.plan.mesh.visible = true;
    }
    forget(mats);
    for (const m of mats) m.dispose();
    const had = this.bodies.length;
    this.bodies.length = 0;
    CURRENT.delete(this);
    // the pictures the looks loaded (his, in development) let go with them, but those another standing set wears
    if (had) {
      const keep = new Set<string>();
      for (const s of CURRENT) for (const b of s.bodies) for (const n of (b.built.keep as Set<string> | undefined) ?? []) keep.add(n);
      releaseTextures(keep, 0);
    }
  }
}

/**
 * (The planet wave) What the screens' checks of the look bodies found, this session: bakes read back blank and baked again,
 * bodies put off for a bake still blank at the deadline, and for a first picture that never drew by it.
 */
export const LOOK_SCREEN_STATS = { rebakes: 0, blankBakes: 0, blankPictures: 0 };

/**
 * A look's model read within `left` ms: true once it is, and held for the caller, who lets it go when its look is built (however
 * long the other bodies' builds before it take); false where the deadline comes first or it cannot be read, and nothing is held.
 */
async function modelWithin(model: string, left: number): Promise<boolean> {
  let late = left <= 0;
  const read = acquireModel(model).then(
    () => {
      if (late) releaseModel(model);
      return !late;
    },
    (err) => {
      console.warn(`sky: the model ${model} did not load (${(err as Error).message}); its body is a plain sphere on this screen`);
      return false;
    },
  );
  const ok = !late && (await byDeadline(read, left, false));
  late = true;
  return ok;
}

/** A settled promise's answer of true, its value or its failure alike (`drawnWithin`'s landings). */
const yes = (): boolean => true;

/** The most the console's stage picture waits on its look's kit (`stagePicture`): a minute, as a screen's start waits. */
const STAGE_KIT_WAIT_MS = 60000;

/** A copy of a look baked at a size (its own at most): the same layers, its generated numbers at that size. */
function sizedLook(look: BodyLook, size: number): BodyLook {
  const g = look.generated as Record<string, unknown> | null;
  if (!g) return { ...look };
  return { ...look, generated: { ...g, size } };
}

/** The sets standing (a sky's and a zone's), for the console. */
const CURRENT = new Set<LookBodies>();

// ---------------------------------------------------------------- the console

/**
 * Linear half-float pixels as an sRGB PNG's address, `gain` times, over black where it is clear. WebGPU reads a target back
 * from its first row, the top of what its camera saw (the fixer of pass 2, wave 5: these were written turned over before),
 * so the rows go out as they come.
 */
function pngOf(data: Float32Array, w: number, h: number, gain: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  const enc = (v: number): number => {
    const x = v <= 0 ? 0 : v >= 1 ? 1 : v;
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = i;
      img.data[o] = enc(data[i] * gain);
      img.data[o + 1] = enc(data[i + 1] * gain);
      img.data[o + 2] = enc(data[i + 2] * gain);
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * A look drawn as the viewer's Look tab draws it (the comparison's other half): its own stage camera (35 degrees, the body
 * framed with the stage's margin), the stage's sun (azimuth -60, elevation 15 by default), its sun power 1, built for the stage
 * (not a place), into a picture of `size`, read back. The look by its id in the file (or his imported one, or a preset's id).
 */
async function stagePicture(renderer: Any, look: BodyLook, o: { size?: number; az?: number; el?: number; clock?: number; camEl?: number; without?: string[] }): Promise<{ png: string; ms: number }> {
  const t0 = performance.now();
  setBakeRenderer(renderer);
  setPictureSource(gamePictureSource((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'));
  const size = o.size ?? 512;
  // made whole and baked at a sky body's size, its kit warmed first (a pass whose pipeline is not built is stepped over in play)
  const whole = sizedLook(makeLook(look as unknown as Record<string, unknown>) as unknown as BodyLook, lookSizeFor('sky', look));
  // (a part left out for the picture: `without: ['belt', 'rings', 'volume', 'shape']`, the prover's)
  for (const part of o.without ?? []) if (whole.generated) delete (whole.generated as Record<string, unknown>)[part];
  const gen = whole.generated as Any;
  // (the planet wave) its kit's own landing waited on (a minute at most, the console's own: not the screens' `kitWaitMs`, which may
  // be at nought and would leave the picture blank), as the game's screens wait
  if (gen && whole.kind === 'sphere') await kitWithin(renderer, whole, Number(gen.size) || 1024, STAGE_KIT_WAIT_MS);
  const built = await buildLook(whole, { place: false });
  const scene = new THREE.Scene();
  scene.add(built.root);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 3000);
  const r = Math.max(1, Number(built.radius) || 1);
  const dist = (r * 1.18) / Math.sin((35 * Math.PI) / 360);
  // the stage's camera on +z, raised by `camEl` degrees to see a ring's face (0 as the Look tab first frames it)
  const ce = ((o.camEl ?? 0) * Math.PI) / 180;
  cam.position.set(0, dist * Math.sin(ce), dist * Math.cos(ce));
  cam.lookAt(0, 0, 0);
  cam.near = Math.max(0.005, dist / 400);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const a = ((o.az ?? -60) * Math.PI) / 180;
  const e = ((o.el ?? 15) * Math.PI) / 180;
  const sun = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const fr = lookFrameRecord();
  fr.camera = cam;
  fr.clock = o.clock ?? 0;
  fr.sunWorld = sun;
  fr.tilt = Number.NaN;
  fr.spin = Number.NaN;
  fr.sphereRadius = 0;
  updateLookWith(built, fr);
  const target = new RenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: 4 });
  const prev = renderer.getRenderTarget();
  const clear = new THREE.Color();
  renderer.getClearColor(clear);
  const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(scene, cam) as Promise<unknown>;
  renderer.setRenderTarget(prev);
  await compiled;
  try {
    // (set again after the wait: the game's frames set their own targets meanwhile)
    renderer.setRenderTarget(target);
    // the stage's own dark backdrop (0x020306, linear)
    renderer.setClearColor(new THREE.Color(0x020306), 1);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
  } finally {
    renderer.setClearColor(clear, alpha);
    renderer.setRenderTarget(prev);
  }
  const raw = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size)) as Uint16Array;
  const data = new Float32Array(raw.length);
  for (let k = 0; k < raw.length; k++) data[k] = THREE.DataUtils.fromHalfFloat(raw[k]);
  target.dispose();
  disposeLook(built);
  return { png: pngOf(data, size, size, 1), ms: Math.round(performance.now() - t0) };
}

/**
 * `__debug.lookBodies()` says every standing set's bodies (place, look, shown, picture, draws, air, reach) and his imported looks'
 * seam; `({ tune: { everyFrames, stillMoves, ... } })` moves the dials; `({ picture: [set, body], gain })` answers a body's own
 * picture as a PNG's address (its light per unit of its star's, times `gain`); `({ stage: { look, size, az, el } })` draws a look
 * of the file as the viewer's Look tab does and answers its PNG's address (the comparison's other half). (The planet wave)
 * `({ bakes: true })` answers each standing body's bake, every layer read back and named by its hash (`hashBytes`), with how
 * many of its texels are unlike its first: the proofs' "whole, no blank layer" and "the same to the byte".
 */
let RENDERER: Any = null;
const lookBodiesHook = async (o?: { show?: boolean; tune?: Record<string, number>; picture?: [number, number]; gain?: number; bakes?: boolean; stage?: { look: string; size?: number; az?: number; el?: number; clock?: number; camEl?: number; without?: string[] } }): Promise<Record<string, unknown>> => {
  const out: Record<string, unknown> = {};
  if (o?.tune) out.tune = { ...tuneLookBodies(o.tune as Partial<typeof LOOK_BODY_TUNE>) };
  if (o && typeof o.show === 'boolean') out.show = LOOK_BODY_SHOW.on = o.show;
  if (o?.bakes && RENDERER) {
    const rows: Record<string, unknown>[] = [];
    for (const s of CURRENT) {
      for (const b of s.bakedBodies()) {
        const set = b.built.gen as GeneratedSet | null;
        if (!set || set.disposed) continue;
        const row: Record<string, unknown> = { place: b.plan.place, look: b.plan.id, size: set.width };
        for (const k of ['surface', 'relief', 'clouds', 'more'] as const) {
          const px = (await set.pixels(RENDERER, k)) as Uint8Array | null;
          if (!px) continue;
          let unlike = 0;
          for (let i = 4; i < px.length; i += 4) if (px[i] !== px[0] || px[i + 1] !== px[1] || px[i + 2] !== px[2] || px[i + 3] !== px[3]) unlike++;
          row[k] = { hash: hashBytes(px), unlikeFirst: unlike, texels: px.length / 4 };
        }
        rows.push(row);
      }
    }
    out.bakes = rows;
  }
  if (o?.picture) {
    const set = [...CURRENT][o.picture[0]];
    const p = set ? await set.picture(o.picture[1]) : null;
    out.picture = p ? { width: p.width, png: pngOf(p.data, p.width, p.height, o.gain ?? 1) } : 'no such body';
  }
  if (o?.stage && RENDERER) {
    const id = o.stage.look;
    const priv = PRIVATE_SKY.looks[id.replace(/^own:/, '')];
    const look = (SKY_BODIES.file?.looks[id] as BodyLook | undefined) ?? priv ?? (id.startsWith('preset:') ? (presetLook(id.slice(7)) as unknown as BodyLook) : null);
    out.stage = look ? await stagePicture(RENDERER, look, o.stage) : `no look ${id} in the file, his imported looks or the presets`;
  }
  return { ...out, ...lookBodiesReport(), private: privateSkyReport() };
};

/** Put the hook on `__debug` (at every set's making: the game builds its `__debug` in one go at startup). */
function installLookBodiesDebug(renderer: Any): void {
  RENDERER = renderer;
  if (typeof window === 'undefined') return;
  const holder = window as unknown as { __debug?: Record<string, unknown> };
  const debug = (holder.__debug ??= {});
  if (debug.lookBodies !== lookBodiesHook) debug.lookBodies = lookBodiesHook;
  // (the planet wave) the finished planets kept on this computer: listed, cleared, or left alone for the session
  if (debug.bakes !== planetStoreHook) debug.bakes = planetStoreHook;
}

/** The places drawn whole by a standing set (a zone's volumes leave a planet's own gas to its look: `spaceVolumes.ts`). */
export function lookDrawnPlaces(): Set<string> {
  const out = new Set<string>();
  for (const s of CURRENT) for (const p of s.places()) out.add(p);
  return out;
}
/** What `__debug.lookBodies()` says: every set's bodies. */
export function lookBodiesReport(): Record<string, unknown> {
  return { sets: [...CURRENT].map((s) => s.report()), tune: { ...LOOK_BODY_TUNE } };
}
/** The standing sets (the console's picture reads). */
export function lookBodySets(): LookBodies[] {
  return [...CURRENT];
}
