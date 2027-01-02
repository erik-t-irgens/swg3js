// Particle effects from the game's .prt descriptions (converted to particles/<id>.json by the
// converter), played where the world snapshot places them: campfires, smoke, sparks, steam,
// candle flames, waterfall mist, Mustafar's lava plumes. The rules follow the client's
// ParticleEmitter: every curve is a waveform over the emitter's age (spawn rate, speed, shape
// size, spread, life, weight) or the particle's age (size, rotation, colour, alpha, speed scale),
// each with a random band picked once per particle or every frame. Quads are camera-facing or
// aligned with their velocity, sized by half extents, coloured by a ramp, and blended as the
// texture's shader effect says (additive for fire and glows, alpha for smoke and dust).
//
// Every quad of one texture and blend mode shares a single mesh whose vertex buffers are
// rewritten each frame, so an area with dozens of effects costs a handful of draw calls. Effects
// beyond their level-of-detail range go dormant and drop their particles.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ACTOR_LAYER } from './portalRender';
import { surfaces } from './surfaces.ts';
import { projectedBehind } from '../core/depthMode.ts';
// Whether an emitter draws anything, which decides whether it is made at all. Pure and node-tested,
// because an emitter wrongly refused there is indistinguishable from an effect that never played.
import { CANDLE_FLAME_TUNE, FOUNTAIN_SPRAY_TUNE, emitterKept, isCandleFlame, isFountainSpray, isStarGlow, type DrawableEmitter } from './particleDraw.ts';
import { burnAsk, burnIn, placeSeed, type BurnAsk } from './lightFlicker.ts';
import { lampOf } from './lamps/lampEffects.ts';
import { LAMP_TUNE } from './lamps/lampTune.ts';
import { SWOOSH_TUNE, SwooshTrail, stripQuads, writeStrip, type SwooshDef } from './swooshTrail.ts';
import { keepUploadRange, type UploadRange } from './uploadRange.ts';
import { GPU } from '../core/gpuSwitch.ts';
import { shareRef } from './stencilRef.ts';
import { SEE_THROUGH, SEE_THROUGH_GLOW, seeThroughGlows } from './seeThrough.ts';

export interface WaveForm {
  /** 0 linear, 1 spline (drawn as linear). */
  interp: number;
  /** 0: the random band is picked once per particle; 1: every frame. */
  sample: number;
  /** The editor's display range; the client does not clamp values to it. */
  min?: number;
  max?: number;
  /** [percent, value, randomMin, randomMax] rows in ascending percent. */
  points: number[][];
}

export interface ColorRamp {
  interp: number;
  /** 0: colour follows the particle's age; 1: one colour picked per particle. */
  sample: number;
  /** [percent, r, g, b] rows. */
  points: number[][];
}

export interface ParticleTextureDef {
  shader: string;
  frameCount: number;
  frameStart: number;
  frameEnd: number;
  frameUVSize: number;
  framesPerColumn: number;
  /** -1 plays the frames over the particle's life. */
  framesPerSecond: number;
  visible: boolean;
  /** Pack-relative PNG, when the converter found the texture. */
  file?: string;
  blend?: 'add' | 'alpha' | 'modulate' | 'opaque';
}

export interface ParticleTiming {
  startDelay: number[];
  loopDelay: number[];
  /** -1 loops forever. */
  loopCount: number[];
}

/**
 * An effect a particle carries (the converter's PATT): started as `spawn` says, where the particle
 * is, following it while it lives, and stopped when it dies if `killWithParticle`.
 */
export interface ParticleAttachmentDef {
  /** The game's path (appearance/<name>.prt). */
  path: string;
  /** Pack-relative JSON, once the converter has converted it (the game plays nothing without it). */
  file?: string;
  /** Why the converter could not convert it. */
  failed?: string;
  /** Where in the particle's life a 'percent' attachment starts, 0..1: a range, one draw per particle. */
  startPercent: number[];
  killWithParticle: boolean;
  spawn: 'created' | 'dies' | 'percent' | 'collision';
}

export interface EmitterDef {
  name: string;
  timing: ParticleTiming | null;
  translationX: WaveForm;
  translationY: WaveForm;
  translationZ: WaveForm;
  rotationX: WaveForm;
  rotationY: WaveForm;
  rotationZ: WaveForm;
  distance: WaveForm;
  shapeSize: WaveForm;
  spread: WaveForm;
  rate: WaveForm;
  speed: WaveForm;
  lifeTime: WaveForm;
  weight: WaveForm;
  direction: 'omni' | 'directional';
  generation: 'rate' | 'distance';
  shape: 'circle' | 'sphere' | 'rectangle' | 'cube' | 'line' | 'x';
  loopImmediately: boolean;
  emitterLife: number[];
  maxParticles: number;
  oneShot: boolean;
  oneShotCount: number[];
  randomInitialRotation: boolean;
  orientation: 'camera' | 'velocity' | 'velocityBank' | 'cameraMesh';
  visible: boolean;
  localSpace: boolean;
  groundCollision: boolean;
  killOnCollision: boolean;
  collisionHeight: number;
  forwardKeep: number[];
  upKeep: number[];
  windResistance: number;
  lod: number[];
  timeOfDayColor: number;
  snapToTerrain: boolean;
  alignToTerrain: boolean;
  snapHeight: number;
  firstImmediately: boolean;
  /**
   * A sound template the emitter names (`sound/item_sparks.snd`), from emitter version 5 on: the
   * waterfalls, fires, steam vents and sparks the game places, and the thunder its rain sheets
   * carry. Absent in packs converted before the converter read it.
   */
  sound?: string;
  particle: {
    type: 'quad' | 'mesh';
    name: string;
    randomRotationDirection: boolean;
    color: ColorRamp;
    alpha: WaveForm;
    speedScale: WaveForm;
    relativeRotation: WaveForm[] | null;
    quad?: { rotation: WaveForm; length: WaveForm; width: WaveForm; texture: ParticleTextureDef; linked: boolean };
    /**
     * A particle that draws a model rather than a billboard. `file` is the GLB the converter wrote
     * into the same pack, absent in a pack converted before it read them -- and while it was absent
     * a mesh emitter drew nothing, which on the entertainer's ribbon stick is the whole stick: its one
     * quad is written with alpha 0 for its entire life and is there only to carry the ribbon.
     */
    mesh?: { path: string; scale: WaveForm; rotation: WaveForm[]; file?: string };
    /** Effects each particle carries; only those with a `file` are played. */
    attachments?: ParticleAttachmentDef[];
  };
}

export interface EffectDef {
  version: number;
  timing: ParticleTiming | null;
  playbackRate: number;
  scale: number;
  groups: { timing: ParticleTiming | null; emitters: EmitterDef[] }[];
}

/** A placed effect: its file, its world transform (moved in place by `move`), and whether it is inside a building. */
export interface EffectHandle {
  readonly file: string;
  readonly matrix: THREE.Matrix4;
  readonly contained: boolean;
  /**
   * A passing effect (a bolt in flight, a hit): played from its start the moment it is placed
   * rather than run ahead, never put to sleep for distance, and dropped once it has played out.
   */
  readonly transient: boolean;
  /**
   * A frame the effect lives in (a hull's live matrixWorld, by reference), or null for the world. A
   * framed effect's matrix is in that frame; its particles move in it (gravity is the hull's down)
   * and are carried into the world when their quads are built, so an effect aboard stays in the room
   * while the ship flies.
   */
  readonly frame: THREE.Matrix4 | null;
  /** Multiplies every emitter's rate; 0 stops new particles (a one-shot does not fire). Mutable. */
  rateScale: number;
  /** Multiplies every particle's alpha as its quad is built (the weather thins its rain with it); absent is 1. Mutable. */
  alphaScale?: number;
  /** 0 for a placed effect; one more for each level of effects carried by particles (capped at MAX_ATTACH_DEPTH). */
  readonly depth?: number;
  /** Draw untextured quad emitters as flat colour (the hyperspace tunnel); no other effect asks. */
  readonly solid?: boolean;
  /**
   * Multiplies how far off the effect is still drawn and kept running: its emitters' distances for
   * thinning out and its distance for going to sleep. Absent is 1, the files' own. A landing shuttle
   * lights its engines hundreds of metres up, well past the 200 m every emitter of the game's thins
   * to nothing at.
   */
  readonly reach?: number;
  /**
   * False keeps the effect silent whatever its emitters name. The weather passes it: its channels'
   * own sound is played at the channel's share of the mix, which no handle here can know, so a
   * voice must never start behind its back.
   */
  readonly sound?: boolean;
  /**
   * Multiplies the effect's own scale wherever its description's scale is read (where its particles start, how fast they
   * leave, how much they weigh, how big their quads and models are): an effect hung on a row by the world editor (the seventh
   * wave's attachments), sized by hand and by the row's own size. The handle's matrix stays scale-free, since a scale there
   * is half applied. Absent is 1, and `s * 1` is `s`: every other effect is as it was. Written again only through
   * `ParticleEffects.resize`, which sizes the effect's emitters in place.
   */
  size?: number;
  /**
   * What burns in a fire's effect (`BURNS` of `lightFlicker.ts`), written by whoever placed it where the thing that carries it says better
   * than the effect does: the small fire of a camp is a torch on a pole. Absent is the effect's own (`lampOf`).
   */
  burns?: number;
  /**
   * What carries an effect that stands in a building's rooms, and the room, written by whoever placed it: what `ParticleEffects.unseen` is asked
   * by. Absent, or room nought, is drawn wherever it stands.
   */
  carrier?: { readonly host?: object };
  cell?: number;
}

/**
 * What the world's sound does with a placed effect. Nothing here plays anything: the effects only
 * say which sounds their emitters name and where they are, and the mixer decides the rest. Left
 * null (the gallery, the ship preview, a test) and the effects are silent as they always were.
 */
export interface EffectSounds {
  /** The looping sounds this effect's emitters name, and where it stands. Only called when there are any. */
  start(handle: EffectHandle, sounds: readonly string[], x: number, y: number, z: number): void;
  /** Where it stands now, its frame already applied. Only for effects that named a sound. */
  move(handle: EffectHandle, x: number, y: number, z: number): void;
  /** A passing effect (a hit, a flash, a burst) whose emitters name a sound: played once, there. */
  once(handle: EffectHandle, sound: string, x: number, y: number, z: number): void;
  /** It has gone: removed, played out, or asleep because nobody is near it. */
  stop(handle: EffectHandle): void;
}

/**
 * What kills particles before their time (the weather's roofs and hulls); null for placed effects.
 * A framed effect is never given one: its particles live in a hull's frame, not the world's.
 */
export interface ParticleKill {
  /** Top surface at x, z (a roof, the ground, a lake's surface): a particle whose quad lies wholly below it, less `slack`, dies. */
  topAt(x: number, z: number): number;
  slack: number;
  /** Particles inside this box (in the hull's own frame, grown by each quad's size) die; null when off. */
  hull: { toLocal: THREE.Matrix4; min: THREE.Vector3; max: THREE.Vector3 } | null;
}

/** How far below its column's top a weather particle may reach before it dies (and its fragments are dropped). */
export const KILL_SLACK = 0.15;

/** A replacement for the stock particle shader (the weather's): same attributes, varyings and uniforms, plus its own. */
export interface ParticleShader {
  vertex: string;
  fragment: string;
  /** Joined by reference into every batch material's uniforms (shared objects, so one write reaches all). */
  uniforms: Record<string, THREE.IUniform>;
}

export interface ParticleEffectsOptions {
  /** Draw in every portal pass (true, as placed effects always have) or only where the owner draws the scene (false: the weather's own pass). */
  actorLayer?: boolean;
  /** Replace the stock vertex and fragment shaders for every batch. */
  shader?: ParticleShader;
}

type HeightAt = ((x: number, z: number) => number) | null;

const GLOBAL_LOD = [20, 200];
/** How far past its LOD range an effect keeps simulating before it goes dormant. */
const DORMANT_SLACK = 40;
const MAX_QUADS = 6000;
const MAX_STEP = 0.1;
const TWO_PI = Math.PI * 2;
const GRAVITY = 9.8;
/**
 * Effects carried by particles, live at once per ParticleEffects; a spawn beyond it is skipped and
 * counted. Measured on the converted effects, Mustafar's lightning peaks at 75 to 140 and a light
 * dust storm at about 75, and the weather plays both from one set.
 */
const MAX_CHILDREN = 256;
/** How many levels of carried effects deep (Mustafar's lightning chain is eleven). */
const MAX_ATTACH_DEPTH = 12;

const rand = Math.random;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A waveform's value at `t` in 0..1, with its random band applied (`r` is the particle's own draw). */
function wave(wf: WaveForm, t: number, r: number): number {
  const pts = wf.points;
  if (!pts.length) return 0;
  if (pts.length === 1) return pts[0][1];
  let i = 0;
  while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const a = pts[i];
  const b = pts[i + 1];
  const span = b[0] - a[0];
  const f = span > 0 ? clamp01((t - a[0]) / span) : 0;
  let v = lerp(a[1], b[1], f);
  const rmin = lerp(a[2], b[2], f);
  const rmax = lerp(a[3], b[3], f);
  if (rmin !== 0 || rmax !== 0) v += -rmin + (wf.sample === 1 ? rand() : r) * (rmin + rmax);
  return v;
}

function isFlatZero(wf: WaveForm | undefined): boolean {
  return !wf || wf.points.every((p) => p[1] === 0 && p[2] === 0 && p[3] === 0);
}

function rampColor(ramp: ColorRamp, t: number, out: THREE.Color): THREE.Color {
  const pts = ramp.points;
  if (!pts.length) return out.setRGB(1, 1, 1);
  if (pts.length === 1) return out.setRGB(pts[0][1], pts[0][2], pts[0][3]);
  let i = 0;
  while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const a = pts[i];
  const b = pts[i + 1];
  const span = b[0] - a[0];
  const f = span > 0 ? clamp01((t - a[0]) / span) : 0;
  return out.setRGB(lerp(a[1], b[1], f), lerp(a[2], b[2], f), lerp(a[3], b[3], f));
}

function waveMax(wf: WaveForm): number {
  let m = 0;
  for (const p of wf.points) m = Math.max(m, p[1] + p[3]);
  return m;
}

function randomIn(range: number[]): number {
  return lerp(range[0], range[1], rand());
}

function randomInt(range: number[]): number {
  const lo = Math.min(range[0], range[1]);
  const hi = Math.max(range[0], range[1]);
  return lo + Math.floor(rand() * (hi - lo + 1));
}

/** A point on the emitter shape, in emitter space (unit size), as ParticleEmitterShape samples it. */
function shapePoint(shape: EmitterDef['shape'], out: THREE.Vector3): THREE.Vector3 {
  switch (shape) {
    case 'sphere': {
      const a = rand() * TWO_PI - Math.PI;
      const b = rand() * TWO_PI - Math.PI;
      const x2 = Math.cos(a);
      const y2 = Math.sin(a);
      return out.set(x2, y2 * Math.cos(b), y2 * Math.sin(b));
    }
    case 'rectangle': {
      if (rand() < 0.5) return out.set(rand() < 0.5 ? 1 : -1, 0, rand() * 2 - 1);
      return out.set(rand() * 2 - 1, 0, rand() < 0.5 ? 1 : -1);
    }
    case 'cube': {
      const axis = Math.floor(rand() * 3);
      const s = rand() < 0.5 ? 1 : -1;
      const u = rand() * 2 - 1;
      const v = rand() * 2 - 1;
      if (axis === 0) return out.set(s, u, v);
      if (axis === 1) return out.set(u, s, v);
      return out.set(u, v, s);
    }
    case 'line':
      return out.set(0, 0, rand() < 0.5 ? 1 : -1);
    case 'x':
      return rand() < 0.5 ? out.set(1, 0, 0) : out.set(0, 0, 1);
    case 'circle':
    default: {
      const a = rand() * TWO_PI - Math.PI;
      return out.set(Math.cos(a), 0, Math.sin(a));
    }
  }
}

interface Particle {
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  up: THREE.Vector3;
  side: THREE.Vector3;
  age: number;
  life: number;
  weight: number;
  /** Per-particle random draws for the curves' bands and the colour ramp. */
  r0: number;
  r1: number;
  r2: number;
  r3: number;
  initialRotation: number;
  alive: boolean;
  /** The quad's vertical half-extent as last drawn (|length·up.y| + |width·side.y|), for the kill test; 0 before it is first drawn. */
  reach: number;
  /** The quad's larger half-size as last drawn, for the kill test's hull box. */
  extent: number;
  /** The effects this particle carries, playing now; null when none. */
  children: CarriedEffect[] | null;
  /** One draw per particle for where in its life each 'percent' attachment starts. */
  attachRand: number;
  /** Which of its emitter's attachments this particle has started, a bit each. */
  attachDone: number;
  /** It met the ground this life (for 'collision' attachments). */
  hit: boolean;
}

/** An effect a particle carries, and whether it stops when the particle dies. */
interface CarriedEffect {
  handle: EffectHandle;
  kill: boolean;
}

/** What an emitter needs to play the effects its particles carry: the ParticleEffects that owns it. */
interface AttachmentHost {
  /** Place a carried effect (transient, in the parent's frame), or null past the caps. */
  spawnChild(file: string, matrix: THREE.Matrix4, parent: EffectHandle): EffectHandle | null;
  move(handle: EffectHandle, matrix: THREE.Matrix4): void;
}

interface Batch {
  key: string;
  blend: NonNullable<ParticleTextureDef['blend']>;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  capacity: number;
  positions: Float32Array;
  colors: Float32Array;
  uvs: Float32Array;
  /** Quads queued for this frame: particle, emitter. */
  queue: QueueEntry[];
  /** The queue's entry records, kept and refilled so a frame makes none (only ever grows). */
  entries: QueueEntry[];
  /** Ribbons drawn in this batch this frame, after its particles (a kept array, emptied each frame). */
  strips: SwooshInstance[];
  /**
   * The upload range each attribute is handed (position, colour, uv), one kept object apiece
   * (`keepUploadRange`): a batch refilled on frames nothing draws it must not pile ranges up.
   */
  ranges: [UploadRange, UploadRange, UploadRange];
}

/**
 * A ribbon a particle trails (`swooshTrail.ts`): the handle it answers to (moved by its carrier like
 * any carried effect, stopped the same way), its points, and the effect it names, played where its
 * carrier is.
 */
interface SwooshInstance {
  handle: EffectHandle;
  trail: SwooshTrail;
  child: EffectHandle | null;
  /** Points `trail.points` wrote this frame, for the fill. */
  n: number;
  /** Whether its picture is named as a glow, and the lists' version that was read at (`glowKept`). */
  seeGlow: boolean;
  seeGlowAt: number;
}

/** A file this loads: a particle effect, or a ribbon, which says so in its `kind`. */
type LoadedDef = EffectDef | SwooshDef;
const isSwoosh = (d: LoadedDef): d is SwooshDef => (d as SwooshDef).kind === 'swoosh';

interface QueueEntry {
  p: Particle;
  e: EmitterState;
  d: number;
}

/**
 * One model a mesh particle draws, as instances.
 *
 * A mesh emitter is the plainest thing in this file: the simulation already gives every particle a
 * place, an age and a life, so drawing one is a matrix per live particle -- its position, the three
 * rotation curves and the scale curve -- written into an `InstancedMesh` per primitive of the model.
 * Nothing about the simulation changes and no new program is needed beyond the model's own.
 *
 * What it does **not** do is take the emitter's colour ramp or alpha curve. Every mesh emitter in the
 * game carries the particle editor's untouched defaults -- a ramp from red to green and an alpha of
 * 0, 1, 1, 0 -- measured on all 59 in the converted packs and all 386 in the archives, including the
 * glow sticks whose seven colour variants recolour their quads and leave this ramp alone. Folded into
 * the instance colour, as it once was, it turned every held stick near black and drifting from red to
 * green, and blinked a glow stick's base out every ten seconds. So the instance colour is white, times
 * whatever the effect's own handle fades it by.
 */
interface MeshBatch {
  key: string;
  /** One per primitive of the model, added to the scene and hidden while nothing draws. */
  parts: THREE.InstancedMesh[];
  capacity: number;
  /** Particles queued this frame. */
  queue: QueueEntry[];
  entries: QueueEntry[];
}

/** How many instances one mesh batch may draw, so a runaway emitter cannot cost the frame. */
const MAX_MESH_INSTANCES = 512;

/**
 * Where an effect's own pack is, relative to the pack these effects are loaded from.
 *
 * Every file an effect names -- its quads' textures, the models its mesh particles draw -- is written
 * relative to the pack the effect was converted into, and the game loads effects relative to the pack
 * of the world it is standing in. Those are the same folder for a world's own effects and are not for
 * an effect out of a pack standing behind it: a prop a player put down brings its own fire, and its
 * effect is named `../props/particles/fx_pt_fountain_garden.json`.
 *
 * The prefix is the path up to the last `particles/`, because that is where every pack-relative name
 * begins. **Not** the path up to the last `../`, which was the first cut of this and is one folder
 * short: `../props/particles/x.json` gives `../` there, so the effect itself loaded and then every
 * texture it named 404'd one folder above the pack -- a brazier that burns nothing and a fountain that
 * sprays nothing, with the effect apparently playing.
 */
export function packPrefix(file: string): string {
  const cut = file.lastIndexOf('particles/');
  return cut > 0 ? file.slice(0, cut) : '';
}

/** Farthest first, so alpha quads blend back to front; one function, not a closure a frame. */
const byDistanceDesc = (x: QueueEntry, y: QueueEntry): number => y.d - x.d;

/** Particles dropped by their emitters, taken again by the next spawn instead of making new ones. */
const particlePool: Particle[] = [];
const PARTICLE_POOL_MAX = 8192;

function newParticle(): Particle {
  return { pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), side: new THREE.Vector3(1, 0, 0), age: 0, life: 1, weight: 0, r0: 0, r1: 0, r2: 0, r3: 0, initialRotation: 1, alive: true, reach: 0, extent: 0, children: null, attachRand: 0, attachDone: 0, hit: false };
}

function releaseParticle(p: Particle): void {
  p.children = null;
  if (particlePool.length < PARTICLE_POOL_MAX) particlePool.push(p);
}

/**
 * What the see-through light (`seeThrough.ts`) does to a quad or a ribbon, one rule for `fill`, its ribbons and the console:
 * `SEE_WEATHER` the weather's answer, `SEE_ALPHA` the alpha one, and from `SEE_PAINTED` on the painted colour as it stands, by
 * why (`SEE_TAKES` names each). A batch that modulates, the flat-colour batch, the client's batches that add (the glow rule), a
 * quad or a ribbon in a building's room or a hull's frame, and a picture named as a glow are drawn as painted; the weather's
 * take the light whatever their blend but modulate (their program has no glow rule of its own).
 */
const SEE_WEATHER = 0;
const SEE_ALPHA = 1;
const SEE_PAINTED = 2;
const SEE_MODULATES = 2;
const SEE_FLAT = 3;
const SEE_ADDS = 4;
const SEE_INDOORS = 5;
const SEE_GLOW = 6;
const SEE_TAKES = ['weather', 'alpha', 'as painted (modulates)', 'as painted (flat colour)', 'as painted (adds: the glow rule)', 'as painted (in a room or a hull)', 'as painted (named a glow)'] as const;

/** What keeps a picture's glow-name choice: an emitter, or a ribbon (`seeThroughGlows`, read again when the lists move). */
interface SeeGlowKept {
  seeGlow: boolean;
  seeGlowAt: number;
}

/** Whether a quad's or a ribbon's picture (its client shader's name, or its file's) is named as a glow, kept on its own record. */
function glowKept(k: SeeGlowKept, tex: ParticleTextureDef): boolean {
  if (k.seeGlowAt !== SEE_THROUGH_GLOW.version) {
    k.seeGlow = seeThroughGlows(tex.shader) || seeThroughGlows(tex.file);
    k.seeGlowAt = SEE_THROUGH_GLOW.version;
  }
  return k.seeGlow;
}

/** The see-through light's rule (above) for one quad or ribbon: its set (the weather's or not), its batch's blend, whether that is the flat-colour batch, whether it stands in a room or a hull's frame, and its picture. */
function seeTakeOf(weather: boolean, blend: string, flat: boolean, indoors: boolean, k: SeeGlowKept, tex: ParticleTextureDef): number {
  if (blend === 'modulate') return SEE_MODULATES;
  if (flat) return SEE_FLAT;
  if (!weather && blend === 'add') return SEE_ADDS;
  if (indoors) return SEE_INDOORS;
  if (glowKept(k, tex)) return SEE_GLOW;
  return weather ? SEE_WEATHER : SEE_ALPHA;
}

const VERT = /* glsl */ `
  attribute vec4 aColor;
  varying vec2 vUv;
  varying vec4 vColor;
  varying float vFog;
  uniform float uFogDensity;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vUv = uv;
    vColor = aColor;
    float d = length(mv.xyz);
    vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uFogColor;
  uniform float uAdditive;
  varying vec2 vUv;
  varying vec4 vColor;
  varying float vFog;
  void main() {
    vec4 t = texture2D(map, vUv);
    vec4 c = t * vColor;
    // Fog dims glows and veils smoke: additive light fades out, alpha quads take the fog colour.
    c.rgb = mix(mix(c.rgb, uFogColor, vFog), c.rgb * (1.0 - vFog), uAdditive);
    if (c.a <= 0.002) discard;
    gl_FragColor = c;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpSide = new THREE.Vector3();
const tmpColor = new THREE.Color();
const tmpM = new THREE.Matrix4();
/** The mesh particles' own scratch: one matrix, turn, scale, Euler and colour, never a frame's worth. */
const meshM = new THREE.Matrix4();
const meshQ = new THREE.Quaternion();
const meshS = new THREE.Vector3();
const meshE = new THREE.Euler();
const meshC = new THREE.Color();
const tmpM3 = new THREE.Matrix3();
const tmpM3Local = new THREE.Matrix3();
const tmpPos = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const tmpE = new THREE.Euler();
const camX = new THREE.Vector3();
const camY = new THREE.Vector3();
const camZ = new THREE.Vector3();
const camPos = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const tmpKill = new THREE.Vector3();
const tmpWhere = new THREE.Vector3();
/** Where an effect's own sound is placed, worked out only when its description has just loaded. */
const tmpSound = new THREE.Vector3();
/** What `soundsOf` hands back for the great majority, which name no sound: one shared empty list. */
const EMPTY_SOUNDS: readonly string[] = [];
const tmpRel = new THREE.Matrix4();
const tmpCarry = new THREE.Matrix4();
const tmpCarryPos = new THREE.Vector3();

/** Mirror a 3x4 row-major transform for the game's X-flipped coordinates (S M S with S = diag(-1,1,1)). */
export function mirroredTransform(t: number[] | undefined, out: THREE.Matrix4): THREE.Matrix4 {
  if (!t) return out.identity();
  out.set(t[0], -t[1], -t[2], -t[3], -t[4], t[5], t[6], t[7], -t[8], t[9], t[10], t[11], 0, 0, 0, 1);
  return out;
}

class EmitterState {
  readonly particles: Particle[] = [];
  readonly world = new THREE.Matrix4();
  readonly worldPrev = new THREE.Matrix4();
  readonly position = new THREE.Vector3();
  readonly axisY = new THREE.Vector3(0, 1, 0);
  readonly axisZ = new THREE.Vector3(0, 0, 1);
  age = 0;
  lifeTime = 0;
  timeElapsed = 0;
  startDelay = 0;
  currentLoop = 0;
  loopCount = -1;
  newParticles = 0;
  accumulatedDistance = 0;
  frameFirst = true;
  finished = false;
  lodPercent = 1;
  forwardKeep = 1;
  upKeep = 1;
  readonly usesRelativeRotation: boolean;
  readonly maxLife: number;
  /** The converted effects this emitter's particles carry (none without a host); at most 31, a bit each. */
  readonly attachments: ParticleAttachmentDef[];
  /** An untextured quad emitter drawn as flat colour, because its handle asked for it (`solid`). */
  readonly solid: boolean;
  /** Part of a fountain's own water, whose quads are drawn at `FOUNTAIN_SPRAY_TUNE.alpha` of their alpha. */
  readonly spray: boolean;
  /** How its fire burns now, its effect's own record, for what shines of it (its additive quads; smoke does not), or null for everything that is no fire. */
  burn: BurnAsk | null = null;
  /** Times as bright as its file says what shines of a fire is drawn: 1 but for a candle's flame. */
  bright = 1;
  /**
   * Whether its quads keep their glow under the see-through light (its shader or picture named as a glow, `seeThrough.ts`'
   * `SEE_THROUGH_GLOW`), and the lists' version that choice was read at (-1: not yet read; `glowKept`).
   */
  seeGlow = false;
  seeGlowAt = -1;
  /**
   * The effect's own scale times its handle's size (`EffectHandle.size`): what every read of the description's scale reads.
   * Written again by `ParticleEffects.resize` (the world editor sizing an attachment by hand), never in a frame of play.
   */
  scale: number;

  constructor(
    readonly def: EmitterDef,
    readonly effect: EffectDef,
    readonly handle: EffectHandle,
    private readonly host: AttachmentHost | null = null,
  ) {
    // A fraction first: a field that starts whole boxes every fraction written into it after (a resize's).
    this.scale = 0.5;
    this.scale = effect.scale * (handle.size ?? 1);
    this.solid = !!handle.solid && def.particle.type === 'quad' && !def.particle.quad?.texture.shader && def.visible;
    this.spray = isFountainSpray(handle.file);
    this.attachments = host ? (def.particle.attachments ?? []).filter((a) => !!a.file).slice(0, 31) : [];
    const rr = def.particle.relativeRotation;
    this.usesRelativeRotation = !!rr && !(isFlatZero(rr[0]) && isFlatZero(rr[1]) && isFlatZero(rr[2]));
    this.maxLife = waveMax(def.lifeTime);
    this.restart();
  }

  /** Where the effect is placed: the handle's matrix, in the world or in its frame. */
  get placement(): THREE.Matrix4 {
    return this.handle.matrix;
  }

  /** The hull frame the effect lives in, or null for the world. */
  get frame(): THREE.Matrix4 | null {
    return this.handle.frame;
  }

  /** Drop every particle now (asleep, removed, restarted): what they carry stops as each attachment asks. */
  clear(): void {
    for (const p of this.particles) {
      this.dropChildren(p);
      releaseParticle(p);
    }
    this.particles.length = 0;
  }

  restart(): void {
    this.clear();
    this.currentLoop = 0;
    this.loopCount = this.def.timing ? randomInt(this.def.timing.loopCount) : -1;
    this.frameFirst = true;
    this.finished = false;
    this.loop();
  }

  loop(): void {
    const d = this.def;
    this.lifeTime = Math.max(0, randomIn(d.emitterLife));
    this.forwardKeep = randomIn(d.forwardKeep);
    this.upKeep = randomIn(d.upKeep);
    this.age = 0;
    this.timeElapsed = 0;
    this.newParticles = 0;
    this.accumulatedDistance = 0;
    const t = d.timing;
    this.startDelay = t ? (this.currentLoop <= 0 ? randomIn(t.startDelay) : randomIn(t.loopDelay)) : 0;
    if (this.currentLoop <= 0 || d.oneShot || this.startDelay > 0.5) this.frameFirst = true;
  }

  get agePercent(): number {
    return this.age >= this.lifeTime ? 1 : this.age / this.lifeTime;
  }

  /** Whether this emitter is done for the current run of its group (no particles, no more loops). */
  get deletable(): boolean {
    return this.finished && this.particles.length === 0;
  }

  /** The emitter's world transform for this moment: placement, then the description's translation and rotation curves. */
  updateTransform(agePercent: number): void {
    const d = this.def;
    const s = this.scale;
    // The client yaws, then pitches, then rolls (turns), then moves in parent space.
    tmpE.set(wave(d.rotationX, agePercent, 0) * TWO_PI, wave(d.rotationY, agePercent, 0) * TWO_PI, wave(d.rotationZ, agePercent, 0) * TWO_PI, 'YXZ');
    tmpQ.setFromEuler(tmpE);
    tmpV.set(wave(d.translationX, agePercent, 0) * s, wave(d.translationY, agePercent, 0) * s, wave(d.translationZ, agePercent, 0) * s);
    tmpM.compose(tmpV, tmpQ, ONE);
    // Mirror for the game's X-flipped coordinates: yaw and roll change sign, X offsets flip.
    const e = tmpM.elements;
    e[1] = -e[1];
    e[2] = -e[2];
    e[4] = -e[4];
    e[8] = -e[8];
    e[12] = -e[12];
    this.worldPrev.copy(this.world);
    this.world.multiplyMatrices(this.placement, tmpM);
    this.position.setFromMatrixPosition(this.world);
    tmpM3.setFromMatrix4(this.world);
    this.axisY.set(0, 1, 0).applyMatrix3(tmpM3).normalize();
    this.axisZ.set(0, 0, 1).applyMatrix3(tmpM3).normalize();
    if (this.frameFirst) this.worldPrev.copy(this.world);
  }

  spawn(count: number, dtSpread: number, heightAt: HeightAt, kill: ParticleKill | null): void {
    const d = this.def;
    const s = this.scale;
    const agePercent = d.oneShot ? 0 : this.agePercent;
    const shapeSize = wave(d.shapeSize, agePercent, rand()) * s;
    const distance = wave(d.distance, agePercent, rand()) * s;
    tmpM3.setFromMatrix4(this.world);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= d.maxParticles) break;
      // From the pool when it has one, every field set again as a new particle has it.
      const p = particlePool.pop() ?? newParticle();
      p.pos.set(0, 0, 0);
      p.prev.set(0, 0, 0);
      p.vel.set(0, 0, 0);
      p.up.set(0, 1, 0);
      p.side.set(1, 0, 0);
      p.age = 0;
      p.life = 1;
      p.weight = 0;
      p.r0 = rand();
      p.r1 = rand();
      p.r2 = rand();
      p.r3 = rand();
      p.initialRotation = 1;
      p.alive = true;
      p.reach = 0;
      p.extent = 0;
      p.children = null;
      p.attachRand = rand();
      p.attachDone = 0;
      p.hit = false;
      if (d.direction === 'directional') {
        const spread = (wave(d.spread, agePercent, rand()) * Math.PI) / 180;
        const r1 = rand() < 0.5 ? spread : -spread;
        const r2 = rand() * TWO_PI - Math.PI;
        const x2 = -Math.sin(r1);
        const y2 = Math.cos(r1);
        tmpDir.set(x2 * Math.cos(r2), y2, -x2 * Math.sin(r2));
        shapePoint(d.shape, tmpV).multiplyScalar(shapeSize).addScaledVector(tmpDir, distance);
      } else {
        shapePoint(d.shape, tmpDir);
        tmpV.copy(tmpDir).multiplyScalar(shapeSize + distance);
      }
      if (d.localSpace) {
        // Carried by the emitter: the particle lives in the emitter's own frame and is put into
        // the world only when drawn, so it rides along with whatever the effect is on (a bolt).
        p.pos.copy(tmpV);
        p.vel.copy(tmpDir);
      } else {
        // Emitter space to world: rotate by the emitter's frame, place along its movement this frame.
        tmpV.applyMatrix3(tmpM3);
        tmpV2.setFromMatrixPosition(this.worldPrev).lerp(this.position, rand());
        p.pos.copy(tmpV2).add(tmpV);
        p.vel.copy(tmpDir).applyMatrix3(tmpM3);
      }
      const speed = wave(d.speed, agePercent, rand()) * s;
      p.vel.multiplyScalar(speed);
      p.life = Math.max(0.01, wave(d.lifeTime, agePercent, rand()));
      p.weight = wave(d.weight, agePercent, rand()) * s;
      if (d.snapToTerrain && heightAt) {
        p.pos.y = heightAt(p.pos.x, p.pos.z) + d.snapHeight;
        if (d.alignToTerrain) p.vel.set(0, speed, 0);
      }
      p.prev.copy(p.pos);
      p.initialRotation = d.randomInitialRotation ? rand() : 1;
      if (d.particle.randomRotationDirection && rand() < 0.5) p.initialRotation = -p.initialRotation;
      if (p.vel.lengthSq() > 0) p.up.copy(p.vel).normalize();
      else p.up.copy(this.axisY);
      if (d.orientation === 'velocity') {
        // In the emitter's own frame its axes are the plain ones.
        const axisY = d.localSpace ? Y_AXIS : this.axisY;
        const axisZ = d.localSpace ? Z_AXIS : this.axisZ;
        if (Math.abs(p.up.dot(axisY)) > 0.99) p.side.crossVectors(p.up, axisZ);
        else p.side.crossVectors(p.up, axisY);
        if (p.side.lengthSq() < 1e-8) p.side.set(1, 0, 0);
        p.side.normalize();
      }
      this.particles.push(p);
      // New particles start part-way through the frame, so a stream stays even at low frame rates.
      if (dtSpread > 0) this.integrate(p, dtSpread * rand(), heightAt, kill);
    }
  }

  integrate(p: Particle, dt: number, heightAt: HeightAt, kill: ParticleKill | null): void {
    const d = this.def;
    p.age += dt;
    if (p.age > p.life) p.age = p.life;
    const t = p.age / p.life;
    const speedScale = wave(d.particle.speedScale, t, p.r0);
    p.prev.copy(p.pos);
    p.pos.addScaledVector(p.vel, dt * speedScale);
    const fall = -GRAVITY * p.weight * dt;
    if (d.groundCollision && heightAt) {
      const ground = heightAt(p.pos.x, p.pos.z) + d.collisionHeight;
      if (p.pos.y >= ground) p.vel.y += fall;
      if (p.pos.y <= ground) {
        if (p.prev.y >= ground) {
          p.hit = true;
          p.pos.y = ground;
          p.vel.y = Math.abs(p.vel.y) * this.upKeep;
          p.vel.x *= this.forwardKeep;
          p.vel.z *= this.forwardKeep;
          if (d.killOnCollision) p.alive = false;
        }
      }
    } else p.vel.y += fall;
    if ((d.orientation === 'velocity' || d.orientation === 'velocityBank') && p.vel.lengthSq() > 1e-10) p.up.copy(p.vel).normalize();
    if (p.age >= p.life) p.alive = false;
    // Killed early: wholly under the surface above the ground there (a roof, the ground), or inside a hull's box.
    if (kill && !d.localSpace && !d.snapToTerrain) {
      if (p.pos.y + p.reach < kill.topAt(p.pos.x, p.pos.z) - kill.slack) p.alive = false;
      else if (kill.hull) {
        tmpKill.copy(p.pos).applyMatrix4(kill.hull.toLocal);
        const g = p.extent;
        const lo = kill.hull.min;
        const hi = kill.hull.max;
        if (tmpKill.x > lo.x - g && tmpKill.x < hi.x + g && tmpKill.y > lo.y - g && tmpKill.y < hi.y + g && tmpKill.z > lo.z - g && tmpKill.z < hi.z + g) p.alive = false;
      }
    }
  }

  /** Advance the emitter by `dt` seconds; returns false once it is finished and empty. */
  update(dt: number, heightAt: HeightAt, distanceToCamera: number, kill: ParticleKill | null): void {
    const d = this.def;
    this.timeElapsed += dt;
    let createParticles = false;
    let doLoop = false;
    if (this.timeElapsed >= this.startDelay && !this.finished) {
      this.age += dt;
      const agePercent = this.frameFirst && d.oneShot ? 0 : this.agePercent;
      this.updateTransform(agePercent);
      if (agePercent < 1 && (!d.oneShot || this.frameFirst)) {
        if (d.generation === 'distance') this.accumulatedDistance += this.position.distanceToSquared(tmpV.setFromMatrixPosition(this.worldPrev));
        createParticles = true;
      } else if (agePercent >= 1) {
        if (d.loopImmediately || this.particles.length === 0) doLoop = true;
      }
    } else if (this.frameFirst) this.updateTransform(0);
    this.updateLod(distanceToCamera);
    if (createParticles) this.createNewParticles(dt, heightAt, kill);
    this.frameFirst = createParticles ? false : this.frameFirst;
    for (const p of this.particles) if (p.alive) this.integrate(p, dt, heightAt, kill);
    // What the particles carry: started as each attachment asks, and moved along with its particle.
    const carries = this.attachments.length > 0;
    if (carries) for (const p of this.particles) if (p.alive) this.carry(p);
    let w = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.alive) this.particles[w++] = p;
      else {
        if (carries) this.letGo(p);
        releaseParticle(p);
      }
    }
    this.particles.length = w;
    if (doLoop) {
      this.currentLoop++;
      if (this.loopCount === -1 || this.currentLoop <= this.loopCount) this.loop();
      else this.finished = true;
    }
  }

  /**
   * Start what a live particle carries once each attachment is due ('created' at once, 'percent'
   * when its age passes the drawn start, 'collision' when it has met the ground), then move every
   * effect it carries to where it is now.
   */
  private carry(p: Particle): void {
    const list = this.attachments;
    for (let i = 0; i < list.length; i++) {
      const bit = 1 << i;
      if (p.attachDone & bit) continue;
      const a = list[i];
      const due = a.spawn === 'created' || (a.spawn === 'percent' && p.age >= p.life * lerp(a.startPercent[0], a.startPercent[1], p.attachRand)) || (a.spawn === 'collision' && p.hit);
      if (!due) continue;
      p.attachDone |= bit;
      const child = this.host!.spawnChild(a.file!, this.matrixAt(p), this.handle);
      if (child) (p.children ??= []).push({ handle: child, kill: a.killWithParticle });
    }
    if (p.children) {
      const m = this.matrixAt(p);
      for (const c of p.children) this.host!.move(c.handle, m);
    }
  }

  /**
   * A particle has died: what it carried stops if it asked to, and what it spawns on death (or on
   * the ground contact that killed it) starts where it ended, to play out on its own.
   */
  private letGo(p: Particle): void {
    this.dropChildren(p);
    const list = this.attachments;
    for (let i = 0; i < list.length; i++) {
      if (p.attachDone & (1 << i)) continue;
      const a = list[i];
      if (a.spawn !== 'dies' && !(a.spawn === 'collision' && p.hit)) continue;
      p.attachDone |= 1 << i;
      this.host!.spawnChild(a.file!, this.matrixAt(p), this.handle);
    }
  }

  /** Stop the effects a particle carries that end with it (they stop spawning and play out), and forget them all. */
  private dropChildren(p: Particle): void {
    const children = p.children;
    if (!children) return;
    for (const c of children) if (c.kill) c.handle.rateScale = 0;
    p.children = null;
  }

  /** Where a carried effect hangs: the particle's place (through the emitter for a local-space one) with the emitter's turn. */
  private matrixAt(p: Particle): THREE.Matrix4 {
    tmpCarryPos.copy(p.pos);
    if (this.def.localSpace) tmpCarryPos.applyMatrix4(this.world);
    return tmpCarry.copy(this.world).setPosition(tmpCarryPos);
  }

  private updateLod(distance: number): void {
    const [lo, hi] = this.def.lod;
    let min: number;
    let max: number;
    if ((lo >= -1 && lo < 0) || (hi >= -1 && hi < 0)) [min, max] = GLOBAL_LOD;
    else if (lo < 1 || hi < 1) {
      this.lodPercent = 1;
      return;
    } else [min, max] = [lo, hi];
    const k = this.handle.reach ?? 1;
    min *= k;
    max *= k;
    const span = max - min;
    this.lodPercent = span <= 0 ? (distance < max ? 1 : 0) : clamp01(1 - (distance - min) / span);
  }

  private createNewParticles(dt: number, heightAt: HeightAt, kill: ParticleKill | null): void {
    const d = this.def;
    const agePercent = this.agePercent;
    const scale = this.handle.rateScale;
    // Stopped: nothing new, a one-shot included; what is already flying lives out its life.
    if (!(scale > 0)) {
      this.newParticles = 0;
      this.accumulatedDistance = 0;
      return;
    }
    if (d.oneShot) {
      if (this.particles.length === 0 || d.loopImmediately) {
        const n = randomInt(d.oneShotCount);
        if (this.particles.length + n <= d.maxParticles) this.newParticles = n;
      }
    } else {
      const rate = wave(d.rate, agePercent, rand());
      if (d.generation === 'rate') this.newParticles += dt * this.lodPercent * rate * scale;
      else if (rate > 0) {
        this.newParticles += Math.sqrt(this.accumulatedDistance / (rate * rate * this.scale)) * this.lodPercent * scale;
        this.accumulatedDistance = 0;
      }
    }
    if (d.firstImmediately && this.frameFirst && this.newParticles < 1) this.newParticles += 1;
    const count = Math.floor(this.newParticles);
    if (count > 0) {
      this.spawn(count, d.oneShot || (d.firstImmediately && this.frameFirst) ? 0 : dt, heightAt, kill);
      this.newParticles -= count;
    }
  }
}

class EffectInstance {
  readonly emitters: EmitterState[] = [];
  readonly position = new THREE.Vector3();
  /** Beyond this distance the effect sleeps and drops its particles. */
  readonly sleepDistance: number;
  readonly maxLife: number;
  active = false;
  loops = 0;
  /** Played out with no loops left (a one-shot hit): nothing more to draw. */
  finished = false;
  /**
   * How it burns, where it is one of the game's fires: asked each frame of the same law, with the same number of its own, as the light it
   * sends into the air (`lamps/lamps.ts`), so that the flames and the light about them move as one.
   */
  readonly burn: BurnAsk | null = null;

  constructor(
    readonly handle: EffectHandle,
    readonly def: EffectDef,
    host: AttachmentHost | null = null,
  ) {
    this.position.setFromMatrixPosition(handle.matrix);
    const look = lampOf(handle.file);
    if (look?.flame) {
      this.burn = burnAsk();
      this.burn.kind = handle.burns ?? look.burns ?? 0;
      this.burn.seed = placeSeed(this.position.x, this.position.y, this.position.z);
    }
    let reach = 0;
    let life = 0;
    for (const g of def.groups) {
      for (const e of g.emitters) {
        // Kept when it draws (a quad with a texture, or a mesh with a model), or when it draws
        // nothing itself but its particles carry converted effects (a light dust storm's wisps, a
        // lightning chain). The rule is `particleDraw.ts`, where a node test holds it: an emitter
        // refused here is never made and never spawns, so getting it wrong looks exactly like an
        // effect that was never placed.
        const carries = !!host && !!e.particle.attachments?.some((a) => a.file);
        if (!emitterKept(e as DrawableEmitter, { solid: !!handle.solid, carries })) continue;
        const made = new EmitterState(e, def, handle, host);
        made.burn = this.burn;
        if (isCandleFlame(handle.file)) made.bright = CANDLE_FLAME_TUNE.light;
        this.emitters.push(made);
        const [lo, hi] = e.lod;
        reach = Math.max(reach, (lo >= -1 && lo < 0) || (hi >= -1 && hi < 0) ? GLOBAL_LOD[1] : lo < 1 || hi < 1 ? GLOBAL_LOD[1] : hi);
        life = Math.max(life, waveMax(e.lifeTime));
      }
    }
    this.sleepDistance = reach * (handle.reach ?? 1) + DORMANT_SLACK;
    this.maxLife = life;
  }

  restart(): void {
    for (const e of this.emitters) e.restart();
  }

  /** Drop every particle now; what they carry stops as each attachment asks. */
  clear(): void {
    for (const e of this.emitters) e.clear();
  }

  /** Seconds since placed, for a transient effect's own end. */
  age = 0;

  update(dt: number, heightAt: HeightAt, distance: number, kill: ParticleKill | null): void {
    this.age += dt;
    let allDone = this.emitters.length > 0;
    for (const e of this.emitters) {
      e.update(dt, heightAt, distance, kill);
      if (!e.deletable) allDone = false;
    }
    const transient = this.handle.transient;
    if (allDone) {
      // The whole effect ran out: play again unless its own timing limits the loops. A transient
      // effect (a hit, a flash) plays once: many of the client's hit effects loop for ever on their own.
      this.loops++;
      const limit = this.def.timing ? randomInt(this.def.timing.loopCount) : -1;
      if (!transient && (limit === -1 || this.loops < limit)) this.restart();
      else this.finished = true;
    } else if (transient && !(this.handle.rateScale > 0) && this.particleCount === 0) {
      // A transient told to stop (a carried effect whose particle has died) ends once what it spawned is gone.
      this.finished = true;
    } else if (transient && this.age > Math.max(this.maxLife, 0.5) * 2 + 1.5) {
      // An emitter that never runs out (a steady spray) still ends a transient effect after one life.
      this.finished = true;
    }
  }

  get particleCount(): number {
    let n = 0;
    for (const e of this.emitters) n += e.particles.length;
    return n;
  }

  /** Where the effect stands in the world: its position, carried out of its hull's frame when it has one. */
  worldPosition(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.position);
    const frame = this.handle.frame;
    if (frame) out.applyMatrix4(frame);
    return out;
  }
}

/** Plays converted particle effects at placed positions, batching their quads per texture. */
export class ParticleEffects {
  private readonly defs = new Map<string, Promise<LoadedDef | null>>();
  /** The ribbons playing, by the handle their carrier moves. */
  private readonly swooshes = new Map<EffectHandle, SwooshInstance>();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly batches = new Map<string, Batch>();
  /** The models mesh particles draw, by pack-relative GLB: one batch each, however many effects name it. */
  private readonly meshBatches = new Map<string, MeshBatch>();
  /** Each model's primitives once its GLB has loaded, or null while it is in flight or has failed. */
  private readonly meshModels = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }[] | null>();
  private readonly instances = new Map<EffectHandle, EffectInstance>();
  private readonly pending = new Set<EffectHandle>();
  private readonly loader = new THREE.TextureLoader();
  private meshCount = 0;
  private readonly fogColor = new THREE.Color(0.6, 0.6, 0.6);
  private readonly textureErrors = new Set<string>();
  /**
   * The models a mesh particle asked for and did not get, so `status` says so rather than only the
   * console. A mesh emitter whose model never arrives draws nothing at all and looks exactly like an
   * effect that was never placed, which is a whole evening's difference when the thing in hand is a
   * ribbon stick: its one quad is written with alpha nought and the mesh is the whole of the stick.
   */
  private readonly meshErrors = new Set<string>();
  private lastCamera: THREE.Camera | null = null;
  private fogDensity = 0;
  private quadCount = 0;
  private activeCount = 0;
  private disposed = false;
  /** Terrain height lookup for particles that bounce or snap to the ground. */
  heightAt: ((x: number, z: number) => number) | null = null;
  /** What the world's sound does with these effects; null when the game has no mixer (a test, a preview). */
  sounds: EffectSounds | null = null;
  /** Whether the eye is known to see nothing of the room an effect's carrier stands in (`PortalRenderer.roomUnseen`); null draws every effect wherever it stands. */
  unseen: ((carrier: { readonly host?: object }, cell: number) => boolean) | null = null;
  /** The sounds each playing effect's emitters name; only effects that name one are in it. */
  private readonly effectSounds = new Map<EffectHandle, string[]>();
  /** Effects whose loops are running, so `move` is called for those and nothing else. */
  private readonly sounding = new Set<EffectHandle>();
  /** What kills particles early (the weather's); null for placed effects, and never applied to a framed effect. */
  kill: ParticleKill | null = null;
  /** The shared clock's seconds, by which the game's fires waver alike for every player; written before `update` by whoever steps a world's effects. */
  seconds = 0.5;

  /** Whether batches draw in every portal pass (the actor layer) or only in the owner's own pass. */
  private readonly actorLayer: boolean;
  private readonly shader: ParticleShader | null;
  /** Every batch material made so far (the weather pass sets its stencil on them). A kept array. */
  readonly batchMaterials: THREE.ShaderMaterial[] = [];
  /** Textures still loading, resolved when each has loaded or failed (what `prepare` waits on). */
  private readonly textureReady = new Map<string, Promise<void>>();
  /** Effects particles carry, placed and not yet played out (at most MAX_CHILDREN). */
  private readonly children = new Set<EffectHandle>();
  /** Carried effects not placed because of the caps, since this set was made. */
  private childrenSkipped = 0;
  /** Handed to every emitter, to play the effects its particles carry. */
  private readonly host: AttachmentHost = {
    spawnChild: (file, matrix, parent) => this.placeChild(file, matrix, parent),
    move: (handle, matrix) => this.move(handle, matrix),
  };

  constructor(
    private readonly scene: THREE.Scene,
    private readonly baseUrl: string,
    options: ParticleEffectsOptions = {},
  ) {
    this.actorLayer = options.actorLayer ?? true;
    this.shader = options.shader ?? null;
    // On WebGPU (the GPU port's step 5) one batch of each blending, empty and hidden, for the warm-up to build what each
    // blending draws with behind the loading screen: WebGPU keys a pipeline on its blending, WebGL's program never on it.
    if (GPU.webgpu) for (const blend of ['alpha', 'add', 'modulate'] as const) this.batch('@gpu-warm', blend, this.white);
  }

  /** Quads queued in the last update. */
  get quads(): number {
    return this.quadCount;
  }

  /** Mesh particles drawn in the last update, for the console. */
  get meshes(): number {
    return this.meshCount;
  }

  /**
   * The primitives of a model a mesh particle draws, or null while it loads (and for good if it
   * cannot be read).
   *
   * Loaded once per pack-relative file however many effects name it -- the glow torch is named by 61
   * of the game's own -- and its materials are the GLB's own, so nothing new is compiled beyond the
   * first draw of each. Fetched through `surfaces.withPlugin`, as every converted static model is, so
   * a flip-book or a scrolling surface on one behaves as it does anywhere else.
   */
  private meshModel(file: string): { geometry: THREE.BufferGeometry; material: THREE.Material }[] | null {
    const had = this.meshModels.get(file);
    if (had !== undefined) return had;
    this.meshModels.set(file, null);
    void surfaces
      .withPlugin(new GLTFLoader())
      .loadAsync(this.baseUrl + file)
      .then((gltf) => {
        if (this.disposed) return;
        const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
        gltf.scene.updateWorldMatrix(true, true);
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          // Baked into the geometry once: a particle's matrix is the instance's, so a mesh that sat
          // somewhere under its own model root would otherwise lose that offset.
          const g = m.geometry.clone();
          g.applyMatrix4(m.matrixWorld);
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) parts.push({ geometry: g, material: mat });
        });
        if (!parts.length) this.meshErrors.add(`${file} (no mesh in it)`);
        this.meshModels.set(file, parts.length ? parts : null);
      })
      .catch((err) => {
        const why = err instanceof Error ? err.message : String(err);
        console.warn(`particle mesh ${file} failed to load: ${why}`);
        this.meshErrors.add(`${file} (${why})`);
        this.meshModels.set(file, null);
      });
    return null;
  }

  /** The batch a model's instances draw in, made on first use and kept. */
  private meshBatch(file: string): MeshBatch | null {
    let b = this.meshBatches.get(file);
    if (b) return b;
    const parts = this.meshModel(file);
    if (!parts) return null;
    b = { key: file, parts: [], capacity: 0, queue: [], entries: [] };
    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geometry, part.material, 1);
      inst.frustumCulled = false;
      inst.matrixAutoUpdate = false;
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.count = 0;
      inst.visible = false;
      if (this.actorLayer) inst.layers.enable(ACTOR_LAYER);
      this.scene.add(inst);
      b.parts.push(inst);
    }
    this.growMesh(b, 8);
    this.meshBatches.set(file, b);
    return b;
  }

  private growMesh(b: MeshBatch, n: number): void {
    b.capacity = n;
    for (const inst of b.parts) {
      inst.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage);
      inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      // Three reads `count` against the attribute it was made with, so the record is rebuilt whole.
      (inst as unknown as { _maxInstanceCount?: number })._maxInstanceCount = n;
    }
  }

  /**
   * Load an effect's description, make its batches now (hidden), and wait for their textures,
   * uploading them when a renderer is given; so neither a program nor a texture upload waits for
   * the first quad. Resolves false when the effect failed to load.
   */
  async prepare(file: string, renderer?: THREE.WebGLRenderer | null, seen: Set<string> = new Set(), solid = false): Promise<boolean> {
    // The effects particles carry are prepared too, all the way down the chain, once each.
    if (seen.has(file)) return true;
    seen.add(file);
    const def = await this.load(file);
    if (!def || this.disposed) return false;
    if (isSwoosh(def)) {
      // A ribbon draws in its texture's batch, made now and hidden like a quad's, and prepares the
      // effect it names.
      const tex = def.texture;
      const waits: Promise<unknown>[] = [];
      if (def.appearance?.file) waits.push(this.prepare(def.appearance.file, renderer, seen));
      if (tex.file && tex.visible) {
        this.batch(tex.file, tex.blend ?? 'alpha');
        const ready = this.textureReady.get(tex.file);
        if (ready) waits.push(ready);
      }
      await Promise.all(waits);
      const t = tex.file ? this.textures.get(tex.file) : undefined;
      if (renderer && t && tex.file && !this.textureErrors.has(tex.file) && !this.disposed) renderer.initTexture(t);
      return true;
    }
    const waits: Promise<unknown>[] = [];
    for (const g of def.groups) {
      for (const e of g.emitters) {
        if (e.visible) for (const a of e.particle.attachments ?? []) if (a.file) waits.push(this.prepare(a.file, renderer, seen));
        // An effect to be placed `solid` draws its untextured quads in the flat-colour batch: made now, hidden, like the rest.
        if (solid && e.visible && e.particle.type === 'quad' && !e.particle.quad?.texture.shader) {
          this.solidBatch();
          if (renderer) renderer.initTexture(this.white);
        }
        const tex = e.particle.quad?.texture;
        if (!e.visible || e.particle.type !== 'quad' || !tex?.file || !tex.visible) continue;
        this.batch(tex.file, tex.blend ?? 'alpha');
        const ready = this.textureReady.get(tex.file);
        if (ready) waits.push(ready);
      }
    }
    await Promise.all(waits);
    if (renderer && !this.disposed) {
      for (const g of def.groups) {
        for (const e of g.emitters) {
          const f = e.particle.quad?.texture.file;
          const t = f ? this.textures.get(f) : undefined;
          if (t && f && !this.textureErrors.has(f)) renderer.initTexture(t);
        }
      }
    }
    return true;
  }

  get status(): string {
    return `${this.instances.size} particle effects placed, ${this.activeCount} playing, ${this.children.size} carried by particles${this.swooshes.size ? ` (${this.swooshes.size} of them ribbons)` : ''}${this.childrenSkipped ? ` (${this.childrenSkipped} skipped at the caps)` : ''}, ${this.quadCount} quads in ${this.batches.size} batches${this.meshBatches.size ? `, ${this.meshCount} mesh particles from ${this.meshBatches.size} model(s)` : ''}${this.textureErrors.size ? `, ${this.textureErrors.size} textures failed to load: ${[...this.textureErrors].join(', ')}` : ''}${this.meshErrors.size ? `, ${this.meshErrors.size} particle models failed to load: ${[...this.meshErrors].join(', ')}` : ''}`;
  }

  /**
   * Place an effect; `matrix` is its world transform. Returns a handle for `remove` and `move`.
   * A `transient` effect (a bolt, a hit) plays from its start when placed, is never put to sleep
   * for distance, and is dropped by itself once it has played out. With a `frame` (a hull's live
   * matrixWorld, kept by reference) `matrix` is in that frame, and the effect simulates there and is
   * carried into the world as it is drawn: something played aboard stays in the room while the ship flies.
   */
  place(file: string, matrix: THREE.Matrix4, contained: boolean, transient = false, frame: THREE.Matrix4 | null = null, solid = false, options: { sound?: boolean; reach?: number; size?: number } = {}): EffectHandle {
    return this.start({ file, matrix: matrix.clone(), contained, transient, frame, rateScale: 1, depth: 0, solid, sound: options.sound, ...(options.reach && options.reach > 0 ? { reach: options.reach } : {}), ...(options.size && options.size > 0 && options.size !== 1 ? { size: options.size } : {}) });
  }

  /** Load a handle's effect and play it once loaded, unless it was removed meanwhile. */
  private start(handle: EffectHandle): EffectHandle {
    this.pending.add(handle);
    void this.load(handle.file).then((def) => {
      const wanted = this.pending.delete(handle);
      if (this.disposed || !wanted || !def) {
        this.children.delete(handle);
        return;
      }
      if (isSwoosh(def)) {
        // A ribbon: points from where its carrier moves the handle, and the effect it names played there.
        const file = def.appearance?.file;
        const child = file ? this.placeChild(file, handle.matrix, handle) : null;
        this.swooshes.set(handle, { handle, trail: new SwooshTrail(def), child, n: 0, seeGlow: false, seeGlowAt: -1 });
        return;
      }
      this.instances.set(handle, new EffectInstance(handle, def, this.host));
      this.noteSounds(handle, def);
    });
    return handle;
  }

  /**
   * The sounds a placed effect's emitters name, once its description has loaded; empty before that
   * and for the great majority, which name none. The weather reads it to play its channels' own
   * sound at the channel's share of the mix.
   */
  soundsOf(handle: EffectHandle): readonly string[] {
    return this.effectSounds.get(handle) ?? EMPTY_SOUNDS;
  }

  /**
   * Which sounds this effect names, and what to do about them: a passing effect (a hit, a burst)
   * plays each once where it was placed, and a standing one (a waterfall, a fire, a steam vent)
   * keeps a loop that follows it while it is awake.
   */
  private noteSounds(handle: EffectHandle, def: EffectDef): void {
    let list: string[] | null = null;
    for (const g of def.groups) {
      for (const e of g.emitters) {
        if (!e.sound) continue;
        // Named once however many emitters name it: several emitters of one effect usually carry
        // the same sound (a sheet of rain's thunder is on both its halves), and a passing effect
        // would otherwise fire it twice at the same point.
        if (list?.includes(e.sound)) continue;
        (list ??= []).push(e.sound);
      }
    }
    if (!list) return;
    // Recorded even for a handle placed `sound: false`, because that is how its owner reads what it
    // named: the weather plays its channels' own sound at the channel's share of the mix.
    this.effectSounds.set(handle, list);
    const sounds = this.sounds;
    if (!sounds || handle.sound === false) return;
    // A standing effect's loop is not started here: an effect is placed asleep, and its own wake
    // in `update` is what starts it, so a waterfall placed a kilometre off holds no voice until
    // somebody is near enough for it to be drawn.
    if (!handle.transient) return;
    const where = this.instances.get(handle)?.worldPosition(tmpSound) ?? tmpSound.setFromMatrixPosition(handle.matrix);
    for (const id of list) sounds.once(handle, id, where.x, where.y, where.z);
  }

  /** The loop of an effect that has gone, played out or fallen asleep. */
  private endSound(handle: EffectHandle): void {
    if (!this.sounding.delete(handle)) return;
    this.sounds?.stop(handle);
  }

  /**
   * An effect a particle carries: transient (it plays once and ends by itself), in its parent's
   * frame and building, one level deeper. Past MAX_ATTACH_DEPTH levels or MAX_CHILDREN live at
   * once it is skipped, and counted in `status`.
   */
  private placeChild(file: string, matrix: THREE.Matrix4, parent: EffectHandle): EffectHandle | null {
    const depth = (parent.depth ?? 0) + 1;
    if (this.disposed || depth > MAX_ATTACH_DEPTH || this.children.size >= MAX_CHILDREN) {
      this.childrenSkipped++;
      return null;
    }
    // `sound` is carried down with the frame and the building: an effect whose owner asked for
    // silence (the weather's channels) must not be given a voice by something its particles spawn.
    const handle = this.start({ file, matrix: matrix.clone(), contained: parent.contained, transient: true, frame: parent.frame, rateScale: 1, depth, sound: parent.sound, ...(parent.reach ? { reach: parent.reach } : {}) });
    if (parent.carrier !== undefined) {
      handle.carrier = parent.carrier;
      handle.cell = parent.cell;
    }
    this.children.add(handle);
    return handle;
  }

  /** Move a placed effect: its emitters follow (the handle's matrix is what they hang on). */
  move(handle: EffectHandle, matrix: THREE.Matrix4): void {
    handle.matrix.copy(matrix);
    this.instances.get(handle)?.position.setFromMatrixPosition(matrix);
    const s = this.swooshes.get(handle);
    if (s) s.trail.idle = 0;
  }

  /**
   * A placed effect sized again in place (the world editor's C held on an attachment): its handle's size and each of its
   * emitters' scale written, so its live particles are drawn at the new size from the next build and it goes on playing
   * where it was. Nothing is placed again and nothing is made: placed again at every step of the hold, the effect started
   * over from no particles each frame and the size being dialled never showed. One still loading takes the size as it loads.
   */
  resize(handle: EffectHandle, size: number): void {
    handle.size = size;
    const inst = this.instances.get(handle);
    if (!inst) return;
    const em = inst.emitters;
    for (let i = 0; i < em.length; i++) em[i].scale = em[i].effect.scale * size;
  }

  remove(handle: EffectHandle): void {
    this.pending.delete(handle);
    this.instances.get(handle)?.clear();
    this.instances.delete(handle);
    this.children.delete(handle);
    this.endSound(handle);
    this.effectSounds.delete(handle);
    const s = this.swooshes.get(handle);
    if (s) {
      if (s.child) s.child.rateScale = 0;
      this.swooshes.delete(handle);
    }
  }

  /** Live particles of one placed effect (0 while it is loading or asleep), for the console. */
  particlesOf(handle: EffectHandle): number {
    return this.instances.get(handle)?.particleCount ?? 0;
  }

  /** Whether a placed effect is still to come or still playing. */
  playing(handle: EffectHandle): boolean {
    return this.pending.has(handle) || this.swooshes.has(handle) || this.instances.get(handle)?.finished === false;
  }

  /** The additive batches drawing this frame (fill sets visible by quad count), for the depth of field's glow depth. Fills `out` from `n`; returns the new count. */
  glowBatches(out: THREE.Object3D[], n: number): number {
    for (const b of this.batches.values()) if (b.blend === 'add' && b.mesh.visible) out[n++] = b.mesh;
    return n;
  }

  private load(file: string): Promise<LoadedDef | null> {
    let p = this.defs.get(file);
    if (!p) {
      const out = packPrefix(file);
      p = fetch(this.baseUrl + file)
        .then(async (r) => {
          if (!r.ok) throw new Error(`${r.status}`);
          const loaded = (await r.json()) as LoadedDef;
          if (isSwoosh(loaded)) {
            // A ribbon names its texture and the effect it carries relative to its own pack, as an effect does.
            if (out) {
              if (loaded.texture.file) loaded.texture.file = out + loaded.texture.file;
              if (loaded.appearance?.file) loaded.appearance.file = out + loaded.appearance.file;
            }
            if (loaded.texture.file) this.texture(loaded.texture.file);
            return loaded;
          }
          const def = loaded;
          if (isCandleFlame(file)) {
            for (const g of def.groups) {
              g.emitters = g.emitters.filter((e) => !isStarGlow(e));
              // Its file has it come up over the first fifth of a life of 10,000 seconds: nobody would see a candle burn for half an hour.
              for (const e of g.emitters) e.particle.alpha = { interp: 0, sample: 1, points: [[0, 1, 0, 0], [1, 1, 0, 0]] };
            }
          }
          // Everything the effect names is relative to **its own** pack, so where that is not this
          // world's pack the prefix travels with each of them: its quads' textures, the models its
          // mesh particles draw, and the effects its particles carry, which were left behind -- a
          // carried effect out of a prop's pack was fetched from the world's own, where it is on some
          // worlds and not on others.
          if (out) {
            for (const g of def.groups) {
              for (const e of g.emitters) {
                const tex = e.particle.quad?.texture;
                if (tex?.file) tex.file = out + tex.file;
                const mesh = e.particle.mesh;
                if (mesh?.file) mesh.file = out + mesh.file;
                for (const a of e.particle.attachments ?? []) if (a.file) a.file = out + a.file;
              }
            }
          }
          for (const g of def.groups) for (const e of g.emitters) if (e.particle.quad?.texture.file) this.texture(e.particle.quad.texture.file);
          return def;
        })
        .catch((err) => {
          console.warn(`particle effect ${file} failed to load: ${err instanceof Error ? err.message : String(err)}`);
          return null;
        });
      this.defs.set(file, p);
    }
    return p;
  }

  /**
   * A picture these effects already hold, loaded and not failed, or null (the volumetrics' fourth wave borrows the game's
   * own leaf, sand cloud and splash this way rather than fetching a copy). Starts no load and makes nothing.
   */
  loadedTexture(file: string): THREE.Texture | null {
    const t = this.textures.get(file);
    if (!t || this.textureErrors.has(file) || this.disposed) return null;
    const img = t.image as { width?: number } | null | undefined;
    return img && (img.width ?? 0) > 0 ? t : null;
  }

  private texture(file: string): THREE.Texture {
    let t = this.textures.get(file);
    if (!t) {
      let settle: () => void = () => {};
      this.textureReady.set(file, new Promise<void>((resolve) => (settle = resolve)));
      t = this.loader.load(this.baseUrl + file, () => settle(), undefined, () => {
        this.textureErrors.add(file);
        console.warn(`particle texture ${file} failed to load`);
        settle();
      });
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      this.textures.set(file, t);
    }
    return t;
  }

  /** A 1-texel white texture: the flat-colour batch's map, so its quads draw in their own colour on the shared program. */
  private readonly white = (() => {
    const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    // On WebGPU (the GPU port's step 5) filtered linearly, as every picture the batches share one graph with: three writes
    // a texture filtered nearest both ways as a fetch with no sampler, so a graph built while it was bound fetched them all.
    if (GPU.webgpu) t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();

  /** The batch the `solid` handles' untextured quads draw in: under smoke (11) and glows (12), so streaks show over the tunnel. */
  private solidBatch(): Batch {
    return this.batch('@solid', 'alpha', this.white, 10);
  }

  private batch(file: string, blend: NonNullable<ParticleTextureDef['blend']>, map?: THREE.Texture, order?: number): Batch {
    const key = `${file}|${blend}`;
    let b = this.batches.get(key);
    if (b) return b;
    const shader = this.shader;
    const uniforms: Record<string, THREE.IUniform> = { map: { value: map ?? this.texture(file) }, uFogColor: { value: this.fogColor }, uFogDensity: { value: this.fogDensity }, uAdditive: { value: blend === 'add' ? 1 : 0 } };
    // The replacement's own uniforms are shared objects: one write reaches every batch.
    if (shader) Object.assign(uniforms, shader.uniforms);
    const material = new THREE.ShaderMaterial({
      vertexShader: shader?.vertex ?? VERT,
      fragmentShader: shader?.fragment ?? FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: blend === 'add' ? THREE.AdditiveBlending : blend === 'modulate' ? THREE.MultiplyBlending : THREE.NormalBlending,
    });
    // On WebGPU (the GPU port's step 5) a node graph of its own, one for every batch of a kind; a replacement shader is the
    // weather's (`WEATHER_PARTICLE_SHADER`, the one there is), drawn by its own variant.
    if (GPU.webgpu) material.userData.gpuStandIn = () => GPU.rt!.standIns.particles(shader !== null);
    // Three 0.187 blends `MultiplyBlending` only premultiplied: WebGL says so and leaves the last blend standing, WebGPU says
    // so and makes a pipeline with no blend at all (an opaque square). On WebGPU a modulate batch blends by the client's own
    // rule instead (`particle.mjs`'s 'modulate': the colour under it times the texel's colour, its alpha kept).
    if (GPU.webgpu && blend === 'modulate') Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    // WebGPU keys a pipeline on the stencil the portal renderer writes on every material it registers, which the world's
    // scan does a quarter-second after a batch made in play is first drawn: on WebGPU a batch of the world's (every set but
    // the weather's, whose pass writes its own at each draw) carries that stencil from the start, `registerMaterial`'s own.
    if (GPU.webgpu && !shader) { Object.assign(material, { stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilFuncMask: 0xff, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }); shareRef(material); }
    const geometry = new THREE.BufferGeometry();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // Smoke before glows, so fire shows through its own smoke the way the client sorts them.
    mesh.renderOrder = order ?? (blend === 'add' ? 12 : 11);
    if (this.actorLayer) mesh.layers.enable(ACTOR_LAYER);
    // Hidden until it has quads (a batch made ahead by `prepare` draws nothing, but is compiled).
    mesh.visible = false;
    this.scene.add(mesh);
    this.batchMaterials.push(material);
    b = { key, blend, mesh, material, capacity: 0, positions: new Float32Array(0), colors: new Float32Array(0), uvs: new Float32Array(0), queue: [], entries: [], strips: [], ranges: [{ start: 0, count: 0 }, { start: 0, count: 0 }, { start: 0, count: 0 }] };
    this.grow(b, 256);
    this.batches.set(key, b);
    return b;
  }

  /**
   * On WebGPU (the GPU port's step 5): a hidden twin of each of the warm-up's own batches, its material passed through
   * `stencil` and kept out of `batchMaterials`, so a pass that writes its own stencil on the batches at every draw (the
   * weather's: none outdoors, the exits' indoors) has each of its states built behind the loading screen, as WebGPU keys a
   * pipeline on the stencil. The twins share their batch's geometry and are never drawn.
   */
  gpuWarmTwins(stencil: (m: THREE.Material) => void): void {
    for (const b of [...this.batches.values()]) {
      if (!b.key.startsWith('@gpu-warm|')) continue;
      const m = b.material.clone();
      m.userData.gpuStandIn = b.material.userData.gpuStandIn;
      stencil(m);
      const twin = new THREE.Mesh(b.mesh.geometry, m);
      twin.frustumCulled = false;
      twin.matrixAutoUpdate = false;
      twin.renderOrder = b.mesh.renderOrder;
      twin.layers.mask = b.mesh.layers.mask;
      twin.visible = false;
      twin.userData.gpuWarmTwin = true;
      this.scene.add(twin);
    }
  }

  private grow(b: Batch, quads: number): void {
    b.capacity = quads;
    b.positions = new Float32Array(quads * 12);
    b.colors = new Float32Array(quads * 16);
    b.uvs = new Float32Array(quads * 8);
    const index = new Uint32Array(quads * 6);
    for (let i = 0; i < quads; i++) {
      const v = i * 4;
      index.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    const g = b.mesh.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(b.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(b.colors, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(b.uvs, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  }

  /** Advance every effect and rebuild the quad batches for this camera. */
  update(dt: number, camera: THREE.Camera, fog: THREE.FogExp2 | null): void {
    if (this.disposed) return;
    dt = Math.min(dt, MAX_STEP);
    if (fog) {
      this.fogColor.copy(fog.color);
      this.fogDensity = fog.density;
    } else this.fogDensity = 0;
    this.lastCamera = camera;
    camera.updateMatrixWorld();
    camPos.setFromMatrixPosition(camera.matrixWorld);
    camera.matrixWorld.extractBasis(camX, camY, camZ);
    for (const b of this.batches.values()) {
      b.queue.length = 0;
      b.strips.length = 0;
      b.material.uniforms.uFogDensity.value = this.fogDensity;
    }
    let active = 0;
    for (const [handle, inst] of this.instances) {
      const framed = handle.frame !== null;
      const distance = inst.worldPosition(tmpWhere).distanceTo(camPos);
      // A framed effect's particles are in a hull's frame: the planet's ground and the weather's kill mean nothing there.
      const heightAt = framed ? null : this.heightAt;
      const kill = framed ? null : this.kill;
      const transient = handle.transient;
      if (!transient && distance > inst.sleepDistance) {
        if (inst.active) {
          inst.active = false;
          inst.clear();
          // Asleep because nobody is near it: its loop goes with its particles, and comes back with
          // them. The mixer would have kept it as a virtual voice anyway, but a sleeping effect is
          // one nothing is drawing, so it is simply let go.
          this.endSound(handle);
        }
        continue;
      }
      if (!inst.active) {
        inst.active = true;
        inst.restart();
        if (!transient) {
          // Woken: run the effect ahead so a smoke column is already standing when it comes into view.
          const warm = Math.min(10, inst.maxLife);
          const steps = Math.ceil(warm / MAX_STEP);
          for (let i = 0; i < steps; i++) inst.update(warm / steps, heightAt, distance, kill);
          const list = handle.sound === false ? null : this.effectSounds.get(handle);
          if (list && this.sounds && !this.sounding.has(handle)) {
            this.sounds.start(handle, list, tmpWhere.x, tmpWhere.y, tmpWhere.z);
            this.sounding.add(handle);
          }
        }
      }
      active++;
      // `tmpWhere` is this effect's world place, worked out for the distance above.
      if (this.sounding.has(handle)) this.sounds?.move(handle, tmpWhere.x, tmpWhere.y, tmpWhere.z);
      inst.update(dt * (inst.def.playbackRate || 1), heightAt, distance, kill);
      const burn = inst.burn;
      if (burn !== null) {
        burn.t = this.seconds;
        burn.much = LAMP_TUNE.flames;
        burnIn(burn);
      }
      if (transient && inst.finished) {
        // A hit that has played out: gone, so a fight does not pile up spent effects.
        inst.clear();
        this.instances.delete(handle);
        this.children.delete(handle);
        this.endSound(handle);
        this.effectSounds.delete(handle);
        continue;
      }
      // In a room that shows through none of its building's ways out: it plays on, and is not drawn.
      if (handle.carrier !== undefined && this.unseen !== null && this.unseen(handle.carrier, handle.cell ?? 0)) continue;
      for (const e of inst.emitters) {
        // A mesh particle draws its model rather than a billboard: queued into that model's own batch
        // and filled below. A pack converted before the models were read has no `file` and draws
        // nothing, exactly as it did.
        if (e.def.particle.type === 'mesh') {
          const file = e.def.particle.mesh?.file;
          if (!file || !e.particles.length) continue;
          const mb = this.meshBatch(file);
          if (!mb) continue;
          for (let k = 0; k < e.particles.length; k++) {
            const p = e.particles[k];
            const n = mb.queue.length;
            let q = mb.entries[n];
            if (q) {
              q.p = p;
              q.e = e;
              q.d = 0;
            } else {
              q = { p, e, d: 0 };
              mb.entries[n] = q;
            }
            mb.queue.push(q);
          }
          continue;
        }
        // An emitter that only carries other effects draws nothing of its own; an untextured one only for a `solid` handle.
        const tex = e.def.particle.quad?.texture;
        const solid = e.solid;
        if (!solid && (!tex?.file || !tex.visible)) continue;
        const b = solid ? this.solidBatch() : this.batch(tex!.file!, tex!.blend ?? 'alpha');
        const local = e.def.localSpace;
        // A framed effect's points are hull-local: it sorts as one, by its own distance.
        for (let k = 0; k < e.particles.length; k++) {
          const p = e.particles[k];
          const d = framed ? distance * distance : (local ? e.position : p.pos).distanceToSquared(camPos);
          const n = b.queue.length;
          let q = b.entries[n];
          if (q) {
            q.p = p;
            q.e = e;
            q.d = d;
          } else {
            q = { p, e, d };
            b.entries[n] = q;
          }
          b.queue.push(q);
        }
      }
    }
    this.activeCount = active;
    // The ribbons, after the effects whose particles carry them have moved them this frame.
    if (this.swooshes.size) this.stepSwooshes(dt);
    let total = 0;
    for (const b of this.batches.values()) total += this.fill(b, total);
    this.quadCount = total;
    let drawn = 0;
    for (const b of this.meshBatches.values()) drawn += this.fillMesh(b);
    this.meshCount = drawn;
  }

  /**
   * Every ribbon one step on: a point taken where its carrier stands while it still carries it, the
   * tail let go as it ages, and what is left queued in its texture's batch. A ribbon is live while its
   * handle runs and its carrier keeps moving it; stopped (its particle died, its effect went to sleep or
   * was removed) it draws on until its tail has run out behind the last point and then goes, taking
   * the effect it named with it. The idle rule is for a carrier that never says it has let go.
   */
  private stepSwooshes(dt: number): void {
    for (const [handle, s] of this.swooshes) {
      const trail = s.trail;
      const live = handle.rateScale > 0 && trail.idle < SWOOSH_TUNE.idleStop;
      trail.idle += dt;
      tmpV.setFromMatrixPosition(handle.matrix);
      if (!trail.step(dt, tmpV.x, tmpV.y, tmpV.z, live)) {
        if (s.child) s.child.rateScale = 0;
        this.swooshes.delete(handle);
        this.children.delete(handle);
        continue;
      }
      if (s.child) {
        if (live) this.move(s.child, handle.matrix);
        else s.child.rateScale = 0;
      }
      const tex = trail.def.texture;
      if (!tex.file || !tex.visible) continue;
      s.n = trail.points(tmpV.x, tmpV.y, tmpV.z, live, handle.frame ? handle.frame.elements : null);
      if (s.n < 2) continue;
      this.batch(tex.file, tex.blend ?? 'alpha').strips.push(s);
    }
  }

  /**
   * One frame of a model's instances: a matrix and a colour per live particle.
   *
   * The matrix is the particle's own place, the three rotation curves and the scale curve; the colour
   * is white times the handle's own fade, never the emitter's ramp or alpha curve, which on every mesh
   * emitter in the game are the editor's untouched defaults (see `MeshBatch`).
   * A `localSpace` emitter's particles are in the emitter's frame, which is where the client keeps a
   * held prop's, so the emitter's own transform is applied -- the same rule the quads follow.
   */
  private fillMesh(b: MeshBatch): number {
    const q = b.queue;
    let n = Math.min(q.length, MAX_MESH_INSTANCES);
    if (n > b.capacity) this.growMesh(b, Math.min(MAX_MESH_INSTANCES, Math.max(n, b.capacity * 2)));
    for (let i = 0; i < n; i++) {
      const { p, e } = q[i];
      const d = e.def;
      const m = d.particle.mesh!;
      const t = p.age / p.life;
      const s = wave(m.scale, t, p.r1) * e.scale;
      // The game's rotation curves are turns, as the quads' are, and its X is mirrored: the same
      // convention `updateTransform` applies to an emitter's own placement.
      meshQ.setFromEuler(meshE.set(wave(m.rotation[0], t, p.r2) * TWO_PI, -wave(m.rotation[1], t, p.r2) * TWO_PI, -wave(m.rotation[2], t, p.r2) * TWO_PI));
      meshS.setScalar(s);
      meshM.compose(p.pos, meshQ, meshS);
      // Put into the world exactly where a quad is: a particle carried by its emitter through the
      // emitter's own transform, and an effect in a hull's frame through that hull's matrix.
      if (d.localSpace) meshM.premultiply(e.world);
      if (e.frame) meshM.premultiply(e.frame);
      const fade = e.handle.alphaScale ?? 1;
      meshC.setRGB(fade, fade, fade);
      for (const inst of b.parts) {
        inst.setMatrixAt(i, meshM);
        inst.instanceColor!.setXYZ(i, meshC.r, meshC.g, meshC.b);
      }
    }
    for (const inst of b.parts) {
      inst.count = n;
      inst.visible = n > 0;
      if (n > 0) {
        inst.instanceMatrix.needsUpdate = true;
        inst.instanceColor!.needsUpdate = true;
      }
    }
    q.length = 0;
    return n;
  }

  private fill(b: Batch, drawnSoFar: number): number {
    const q = b.queue;
    if (b.blend !== 'add') q.sort(byDistanceDesc);
    let n = Math.min(q.length, MAX_QUADS - drawnSoFar);
    if (n < 0) n = 0;
    // The ribbons in this batch go after its particles, within what the frame has left.
    let want = 0;
    for (const s of b.strips) want += stripQuads(s.n);
    const room = Math.max(0, Math.min(want, MAX_QUADS - drawnSoFar - n));
    if (n + room > b.capacity) this.grow(b, Math.min(MAX_QUADS, Math.max(n + room, b.capacity * 2)));
    const pos = b.positions;
    const col = b.colors;
    const uv = b.uvs;
    // The see-through light (`seeThrough.ts`), on the main thread, so no program has a hand in it: each quad and ribbon by
    // `seeTakeOf`, the weather's taking its `weather` answer and the client's alpha quads its `alpha` one (their program keeps the
    // glow rule). With no light to read (`on` false, a space zone) nothing here multiplies anything.
    const on = SEE_THROUGH.on;
    const weather = this.shader !== null;
    const kl = weather ? SEE_THROUGH.weather : SEE_THROUGH.alpha;
    for (let i = 0; i < n; i++) {
      const { p, e } = q[i];
      const d = e.def;
      const quad = d.particle.quad!;
      const t = p.age / p.life;
      const s = e.scale;
      const length = wave(quad.length, t, p.r1) * s;
      const width = quad.linked ? length : wave(quad.width, t, p.r2) * s;
      let alpha = wave(d.particle.alpha, t, p.r0);
      rampColor(d.particle.color, d.particle.color.sample === 1 ? p.r3 : t, tmpColor);
      // The painted colour lit, before its time-of-day share of the fog's colour (which is the scene's already).
      if (on && seeTakeOf(weather, b.blend, e.solid, e.handle.contained || e.frame !== null, e, quad.texture) < SEE_PAINTED) {
        tmpColor.r *= kl[0];
        tmpColor.g *= kl[1];
        tmpColor.b *= kl[2];
      }
      if (d.timeOfDayColor > 0) tmpColor.lerp(this.fogColor, d.timeOfDayColor);
      if (e.burn !== null && b.blend === 'add') {
        const k = e.burn.light * e.bright;
        tmpColor.r *= k;
        tmpColor.g *= k;
        tmpColor.b *= k;
      }
      alpha = clamp01(alpha) * (e.handle.alphaScale ?? 1);
      if (e.spray) alpha *= FOUNTAIN_SPRAY_TUNE.alpha;
      let rotation = (p.initialRotation + wave(quad.rotation, t, p.r2)) * TWO_PI;
      if (p.initialRotation < 0) rotation = -rotation;
      // A particle carried by its emitter is put into the world here: its place through the
      // emitter's transform, and its heading through the emitter's turn.
      const local = d.localSpace;
      if (local) {
        tmpM3Local.setFromMatrix4(e.world);
        tmpPos.copy(p.pos).applyMatrix4(e.world);
      } else tmpPos.copy(p.pos);
      // An effect in a hull's frame is carried into the world here, as the quad is built.
      const hull = e.frame;
      if (hull) tmpPos.applyMatrix4(hull);
      switch (d.orientation) {
        case 'velocity': {
          tmpUp.subVectors(p.pos, p.prev);
          if (tmpUp.lengthSq() < 1e-12) tmpUp.copy(p.up);
          if (local) tmpUp.applyMatrix3(tmpM3Local);
          tmpUp.normalize();
          tmpSide.copy(p.side);
          if (local) tmpSide.applyMatrix3(tmpM3Local).normalize();
          if (hull) {
            tmpUp.transformDirection(hull);
            tmpSide.transformDirection(hull);
          }
          break;
        }
        case 'velocityBank': {
          tmpUp.copy(p.up);
          if (local) tmpUp.applyMatrix3(tmpM3Local).normalize();
          if (hull) tmpUp.transformDirection(hull);
          tmpSide.crossVectors(tmpUp, tmpV.subVectors(camPos, tmpPos));
          if (tmpSide.lengthSq() < 1e-12) tmpSide.copy(camX);
          tmpSide.normalize();
          break;
        }
        default: {
          const c = Math.cos(rotation);
          const sn = Math.sin(rotation);
          tmpUp.copy(camY).multiplyScalar(c).addScaledVector(camX, -sn);
          tmpSide.copy(camX).multiplyScalar(c).addScaledVector(camY, sn);
        }
      }
      if (e.usesRelativeRotation) {
        const rr = d.particle.relativeRotation!;
        tmpV2.crossVectors(tmpSide, tmpUp);
        tmpM.makeBasis(tmpSide, tmpV2, tmpUp);
        tmpE.set(wave(rr[0], t, p.r3) * TWO_PI, wave(rr[1], t, p.r3) * TWO_PI, wave(rr[2], t, p.r3) * TWO_PI, 'YXZ');
        tmpM.multiply(tmpRel.makeRotationFromEuler(tmpE));
        tmpM3.setFromMatrix4(tmpM);
        tmpUp.set(0, 0, 1).applyMatrix3(tmpM3);
        tmpSide.set(1, 0, 0).applyMatrix3(tmpM3);
      }
      // What the kill test reads next step: how far the quad reaches up and down, and its larger half-size.
      p.reach = Math.abs(length * tmpUp.y) + Math.abs(width * tmpSide.y);
      p.extent = Math.max(Math.abs(length), Math.abs(width));
      tmpUp.multiplyScalar(length);
      tmpSide.multiplyScalar(width);
      const o = i * 12;
      const px = tmpPos.x, py = tmpPos.y, pz = tmpPos.z;
      // a: -up +side, b: +up +side, c: +up -side, d: -up -side
      pos[o] = px - tmpUp.x + tmpSide.x; pos[o + 1] = py - tmpUp.y + tmpSide.y; pos[o + 2] = pz - tmpUp.z + tmpSide.z;
      pos[o + 3] = px + tmpUp.x + tmpSide.x; pos[o + 4] = py + tmpUp.y + tmpSide.y; pos[o + 5] = pz + tmpUp.z + tmpSide.z;
      pos[o + 6] = px + tmpUp.x - tmpSide.x; pos[o + 7] = py + tmpUp.y - tmpSide.y; pos[o + 8] = pz + tmpUp.z - tmpSide.z;
      pos[o + 9] = px - tmpUp.x - tmpSide.x; pos[o + 10] = py - tmpUp.y - tmpSide.y; pos[o + 11] = pz - tmpUp.z - tmpSide.z;
      const co = i * 16;
      for (let k = 0; k < 4; k++) {
        col[co + k * 4] = tmpColor.r;
        col[co + k * 4 + 1] = tmpColor.g;
        col[co + k * 4 + 2] = tmpColor.b;
        col[co + k * 4 + 3] = alpha;
      }
      const uo = i * 8;
      if (e.solid) {
        // Flat colour: the white texel's middle, whatever frame fields an untextured emitter carries.
        for (let k = 0; k < 8; k++) uv[uo + k] = 0.5;
        continue;
      }
      // Texture frame: over the particle's life, or at a fixed rate.
      const tex = quad.texture;
      const used = Math.max(1, tex.frameEnd + 1 - tex.frameStart);
      let frame = tex.frameStart;
      if (tex.framesPerSecond === -1) {
        if (tex.frameStart !== tex.frameEnd) frame = tex.frameStart + Math.min(used - 1, Math.floor(used * t));
      } else if (p.age > 0 && tex.framesPerSecond > 0) frame += Math.floor(p.age * tex.framesPerSecond) % used;
      const perColumn = Math.max(1, tex.framesPerColumn);
      const size = tex.frameUVSize || 1;
      const cu = (frame % perColumn) * size;
      const cv = Math.floor(frame / perColumn) * size;
      uv[uo] = cu + size; uv[uo + 1] = cv + size;
      uv[uo + 2] = cu + size; uv[uo + 3] = cv;
      uv[uo + 4] = cu; uv[uo + 5] = cv;
      uv[uo + 6] = cu; uv[uo + 7] = cv + size;
    }
    let total = n;
    for (const s of b.strips) {
      const left = n + room - total;
      if (left <= 0) break;
      const def = s.trail.def;
      const tex = def.texture;
      // A ribbon's texture frames run on its own clock, as a quad's run on its age.
      const used = Math.max(1, tex.frameEnd + 1 - tex.frameStart);
      let frame = tex.frameStart;
      if (tex.framesPerSecond > 0) frame += Math.floor(s.trail.clock * tex.framesPerSecond) % used;
      const perColumn = Math.max(1, tex.framesPerColumn);
      const size = tex.frameUVSize || 1;
      const c = def.color;
      const alpha = clamp01(c[3] ?? 1) * (s.handle.alphaScale ?? 1);
      // A ribbon takes the see-through light by the quads' own rule (`seeTakeOf`).
      const sl = on && seeTakeOf(weather, b.blend, false, s.handle.contained || s.handle.frame !== null, s, tex) < SEE_PAINTED;
      total += writeStrip(s.trail.drawn, s.n, camPos, def.width * SWOOSH_TUNE.width, sl ? (c[0] ?? 1) * kl[0] : (c[0] ?? 1), sl ? (c[1] ?? 1) * kl[1] : (c[1] ?? 1), sl ? (c[2] ?? 1) * kl[2] : (c[2] ?? 1), alpha, (frame % perColumn) * size, Math.floor(frame / perColumn) * size, size, pos, col, uv, total, left);
    }
    const g = b.mesh.geometry;
    g.setDrawRange(0, total * 6);
    b.mesh.visible = total > 0;
    if (total > 0) {
      // One kept range per attribute, never three's `addUpdateRange`, which makes one a call and lets
      // them pile up on every frame nothing draws the batch (the weather's, while a room hides the world).
      const position = g.getAttribute('position') as THREE.BufferAttribute;
      keepUploadRange(position.updateRanges, b.ranges[0], 0, total * 12);
      position.needsUpdate = true;
      const colour = g.getAttribute('aColor') as THREE.BufferAttribute;
      keepUploadRange(colour.updateRanges, b.ranges[1], 0, total * 16);
      colour.needsUpdate = true;
      const uvs = g.getAttribute('uv') as THREE.BufferAttribute;
      keepUploadRange(uvs.updateRanges, b.ranges[2], 0, total * 8);
      uvs.needsUpdate = true;
    }
    return total;
  }

  /**
   * `__debug.seeThrough`'s: every playing emitter's quads and every drawn ribbon, and what the see-through light does to each, by
   * `fill`'s own rule (`seeTakeOf`): `weather`, `alpha`, or as painted and why. The console's: it makes its answer.
   */
  seeThroughBatches(): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    const weather = this.shader !== null;
    for (const inst of this.instances.values()) {
      if (!inst.active) continue;
      for (const e of inst.emitters) {
        const tex = e.def.particle.quad?.texture;
        if (!tex || !e.particles.length) continue;
        // The batch its quads draw in (`update`'s): the flat-colour batch's blend, or its picture's.
        const blend = e.solid ? 'alpha' : (tex.blend ?? 'alpha');
        const takes = SEE_TAKES[seeTakeOf(weather, blend, e.solid, e.handle.contained || e.frame !== null, e, tex)];
        out.push({ effect: inst.handle.file.replace(/^particles\/|\.json$/g, ''), emitter: e.def.name, shader: tex.shader, picture: tex.file ?? null, blend, quads: e.particles.length, takes });
      }
    }
    for (const s of this.swooshes.values()) {
      const tex = s.trail.def.texture;
      if (!tex.file || !tex.visible || s.n < 2) continue;
      const blend = tex.blend ?? 'alpha';
      const takes = SEE_TAKES[seeTakeOf(weather, blend, false, s.handle.contained || s.handle.frame !== null, s, tex)];
      out.push({ effect: s.handle.file.replace(/^particles\/|\.json$/g, ''), ribbon: true, shader: tex.shader, picture: tex.file, blend, points: s.n, takes });
    }
    return out;
  }

  /**
   * Every emitter of the effects within `r` metres, with what it draws: texture, blend, whether
   * the texture loaded, live particles, and the first particle's size, alpha, colour and screen
   * position, for telling an invisible effect from a missing one.
   */
  describeEmitters(x: number, z: number, r: number): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    const cam = this.lastCamera;
    for (const inst of this.instances.values()) {
      const at = inst.worldPosition(tmpWhere);
      const d = Math.hypot(at.x - x, at.z - z);
      if (d > r) continue;
      for (const e of inst.emitters) {
        // An emitter that only carries other effects has no texture: it says so, and how many it carries.
        const quadTex = e.def.particle.quad?.texture;
        const tex = quadTex?.file && quadTex.visible ? quadTex : null;
        const img = tex ? (this.textures.get(tex.file!)?.image as { width?: number; height?: number } | undefined) : undefined;
        const p = e.particles[0];
        let carried = 0;
        for (const q of e.particles) carried += q.children?.length ?? 0;
        const row: Record<string, unknown> = { effect: inst.handle.file.replace(/^particles\/|\.json$/g, ''), emitter: e.def.name, d: Math.round(d), texture: tex?.file ?? null, blend: tex?.blend ?? null, textureLoaded: !tex ? 'none' : img?.width ? `${img.width}x${img.height}` : this.textureErrors.has(tex.file!) ? 'FAILED' : 'pending', playing: inst.active, lod: Math.round(e.lodPercent * 100) / 100, particles: e.particles.length, max: e.def.maxParticles, rate: Math.round(waveMax(e.def.rate) * 10) / 10, life: Math.round(e.maxLife * 10) / 10, scale: e.scale, emitterLife: e.def.emitterLife.join('..'), orientation: e.def.orientation, attachments: e.attachments.length, carried };
        if (p && tex) {
          const t = p.age / p.life;
          const quad = e.def.particle.quad!;
          const length = wave(quad.length, t, p.r1) * e.scale;
          rampColor(e.def.particle.color, e.def.particle.color.sample === 1 ? p.r3 : t, tmpColor);
          row.first = { x: Math.round(p.pos.x * 10) / 10, y: Math.round(p.pos.y * 10) / 10, z: Math.round(p.pos.z * 10) / 10, age: Math.round(t * 100) / 100, halfLength: Math.round(length * 100) / 100, halfWidth: Math.round((quad.linked ? length : wave(quad.width, t, p.r2) * e.scale) * 100) / 100, alpha: Math.round(wave(e.def.particle.alpha, t, p.r0) * 100) / 100, color: tmpColor.getHexString() };
          if (cam) {
            tmpV.copy(p.pos);
            if (e.def.localSpace) tmpV.applyMatrix4(e.world);
            if (e.frame) tmpV.applyMatrix4(e.frame);
            tmpV.project(cam);
            (row.first as Record<string, unknown>).screen = !projectedBehind(tmpV.z, cam) ?`${Math.round((tmpV.x + 1) * 50)}%,${Math.round((1 - tmpV.y) * 50)}%` : 'behind camera';
          }
        }
        out.push(row);
      }
    }
    return out.sort((a, b) => (a.d as number) - (b.d as number));
  }

  /** Effects within `r` metres of a point, for the console. */
  describeNear(x: number, z: number, r: number): { file: string; d: number; x: number; y: number; z: number; playing: boolean; particles: number }[] {
    const out: { file: string; d: number; x: number; y: number; z: number; playing: boolean; particles: number }[] = [];
    for (const inst of this.instances.values()) {
      const p = inst.worldPosition(tmpWhere);
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= r) out.push({ file: inst.handle.file, d: Math.round(d), x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, z: Math.round(p.z * 10) / 10, playing: inst.active, particles: inst.particleCount });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  dispose(): void {
    this.disposed = true;
    // On WebGPU the warm-up's twins (`gpuWarmTwins`): this set's own, found by the geometry they share with its batches.
    if (GPU.webgpu) { const own = new Set([...this.batches.values()].map((b) => b.mesh.geometry)); for (const o of [...this.scene.children]) if (o.userData.gpuWarmTwin === true && own.has((o as THREE.Mesh).geometry)) { this.scene.remove(o); ((o as THREE.Mesh).material as THREE.Material).dispose(); } }
    for (const b of this.batches.values()) {
      this.scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.material.dispose();
    }
    this.batches.clear();
    this.batchMaterials.length = 0;
    // The models mesh particles drew. Each geometry is this file's own clone (the model's own matrix
    // baked in) so it is disposed here; a material is the GLB's, and the loader's own cache owns it,
    // exactly as a quad batch's texture is owned here and a placed model's material is not.
    for (const b of this.meshBatches.values()) {
      for (const inst of b.parts) {
        this.scene.remove(inst);
        inst.geometry.dispose();
        inst.dispose();
      }
    }
    this.meshBatches.clear();
    this.meshModels.clear();
    this.meshErrors.clear();
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.white.dispose();
    this.instances.clear();
    this.swooshes.clear();
    this.pending.clear();
    this.children.clear();
    // Every loop let go before the records that named it: a voice left behind would follow a point
    // in a world that has gone.
    for (const handle of this.sounding) this.sounds?.stop(handle);
    this.sounding.clear();
    this.effectSounds.clear();
  }
}

