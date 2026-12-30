// Portal rendering, reduced to the one thing that matters: keeping a building's inside and
// outside apart. Interiors are drawn whole (rooms occlude each other by depth, so doorways
// between rooms need no special handling); the boundary between a building and the world is
// the set of its exit portals, and whatever lies on the far side of that boundary is drawn only
// through those polygons, clipped by a stencil mask with depth reset behind the doorway.
// Exterior shells never intersect interiors, rooms bigger than their shells work, and the
// scene is shaded once for every pass so lighting is the same in and out.
//
// Layers: 0 = the world (terrain, shells, props), 1 = interior meshes (each building owns its
// own, hidden except while that building is being drawn), 31 = actors (player, creatures,
// vehicles, effects, lights, objects inside buildings) which are drawn in every pass.
//
// What is drawn at all is cut by the frame's visible set (`portalVis.ts`, worked out once a frame
// before any pass): from inside with no exit reachable the world, its shadows and the weather are
// not drawn; only the rooms the flood reached are shown, inside and through doors; and the world
// seen from inside through its exits leaves out the ground and placed objects outside the exits'
// rectangle. `PORTAL_CULL.mode = 'all'` puts the old behaviour back whole, and each cut has its own
// switch in the frame report (`__debug.perf({ switches: true })`).
//
// What moves on its own is routed by the room it stands in (`portalCull.ts`): drawn in the passes of
// its own rooms and nowhere else. The furniture standing in a building's rooms is drawn with those rooms
// in that building's pass (`furnitureHost.ts`, `Building.furniture`), and no room of the building the
// camera is in is drawn into the sun's shadows, which no room receives.

import { REVERSED_DEPTH } from '../core/depthMode.ts';
import * as THREE from 'three';
import type { Building, CellState } from './layoutStream';
import { isShadowOnly } from '../core/fxRegistry.ts';
import { CNT, PASS, PERF, perf, SEC } from '../core/perf.ts';
import { cullOn, ExitNarrowing, exitFrustum, isQuarantined, markQuarantined, MAX_BUILDINGS, PORTAL_CULL, PortalVisibility, walkCameraCell, type CameraCell } from './portalVis.ts';
import { ActorRoutes, ROUTE_PASS } from './portalCull.ts';
import { KeptShadows } from './lamps/keptShadows.ts';
import { furnitureOn, maskSeen } from './furnitureHost.ts';
import { beginSkeletonFrame, endSkeletonFrame, installSkeletonOnce } from '../core/skeletonOnce.ts';
import { setPortalRef, setSharedRef as shareEveryRef, shareRef, unshareRef } from './stencilRef.ts';
import { PassScenes } from './passScenes.ts';
import { GPU } from '../core/gpuSwitch.ts';

/**
 * What the rooms' pool hands the portal renderer (Map-maker II's wave of the rooms' lights, `RoomLightPool`): its casting slots,
 * and the first `litN` of `litCasters`, the ones the last plan lit.
 */
export interface RoomShadowSource {
  readonly casterList: readonly (THREE.PointLight | THREE.SpotLight)[];
  readonly litCasters: readonly (THREE.PointLight | THREE.SpotLight)[];
  readonly litN: number;
}

export { crossing } from './portalVis.ts';

export const ACTOR_LAYER = 31;
export const INTERIOR_LAYER = 1;

/** The shadow pass's stray draws: whether they are made, and what the last pass met. */
export interface ShadowStrays {
  /** True draws them, which is the old behaviour and the baseline this was measured against. */
  keep: boolean;
  /** Stray draws the last shadow pass met, whether or not they were made. 0 when it met none. */
  seen: number;
  /** Direct draws made during that pass by something other than its own render list; see `hookDraws`. */
  foreign: number;
}

/**
 * Whether the old behaviour was asked for, which is how a baseline is taken.
 *
 * It is asked for on the address (`?shadowStrays=1`) and deliberately never remembered. An earlier
 * turn of this read a stored key instead, and a browser given that key once ran the old behaviour
 * on that address for ever after with none of the cut in it -- which is exactly how a measurement
 * becomes a lie, and it happened: the key was left set on the dev server's own address and the game
 * was quietly shipped there with its own cut switched off. The key is cleared here, so a browser
 * that still carries it is mended by loading the game once.
 */
function baselineAsked(): boolean {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem('swg.shadowStrays');
  } catch {
    // Storage throws outright in a private window, where there was never anything to clear.
  }
  try {
    if (typeof location === 'undefined' || !location.search) return false;
    return new URLSearchParams(location.search).get('shadowStrays') === '1';
  } catch {
    return false;
  }
}

/**
 * The one stray record, read and written through `__debug.shaders()` and `__debug.passLog()`.
 *
 * Fields rather than constants, so the baseline can be taken back and forth in one session without
 * a reload (`__debug.shaders({ keepStrays: true })`), and a plain module-level object because the
 * game reaches it by importing this file, which is the one thing that cannot hand back a second
 * copy. It hung on `globalThis` for a while, so that a console `import()` of this file could find
 * it: a dev server stamps its imports with a version, so such an import evaluates the file a
 * *second* time and hands back a second set of module-level values, and a knob turned on that copy
 * moved nothing at all while the counter beside it read 0. There is nothing to import now -- the
 * game's own hook is the way in -- so the field is gone and with it the second name in the console.
 *
 * Nothing about the picture changes either way: the pass's colour is cleared on the next line of
 * `render`. What changes is the number of programs -- see `hookDraws`.
 */
export const SHADOW_STRAYS: ShadowStrays = { keep: baselineAsked(), seen: 0, foreign: 0 };
// Said out loud, because a session that reads the baseline as the game's ordinary behaviour
// concludes the cut does nothing.
if (SHADOW_STRAYS.keep) console.warn('shaders: ?shadowStrays=1 is set, so the shadow pass keeps its stray draws — the old behaviour, one light set more. Take it off the address for the cut.');

/**
 * Actors are visible from inside and outside alike; what first person has put on the shadow-only
 * layer stays there, so nothing that prepares or marks the player brings the hidden head back into view.
 */
/**
 * The depth test that passes always, as the renderer will really set it. Under reversed depth (`?revz`) three maps every
 * test through its `ReversedDepthFuncs`, and in three 0.185 that table turns Always into Never (and Equal into NotEqual)
 * where only less and greater should swap: the doorway's depth reset, asked to write always, wrote never, and the rooms
 * seen through a door from outside lost to any terrain standing in them. Asked of the GPU rather than assumed, so the
 * day three mended its table (0.187) this asked for Always again by itself. Ordinarily it is Always and nothing is probed.
 */
function alwaysDepthFunc(renderer: THREE.WebGLRenderer): THREE.DepthModes {
  if (!renderer.capabilities?.reversedDepthBuffer) return THREE.AlwaysDepth;
  const gl = renderer.getContext();
  renderer.state.buffers.depth.setFunc(THREE.AlwaysDepth);
  return gl.getParameter(gl.DEPTH_FUNC) === gl.ALWAYS ? THREE.AlwaysDepth : THREE.NeverDepth;
}

export function markActor(o: THREE.Object3D): void {
  o.traverse((x) => {
    if (!isShadowOnly(x.layers.mask)) x.layers.enable(ACTOR_LAYER);
  });
}

/**
 * How far a loose doorway's polygon is drawn behind its own plane, as the camera sees it, and how much wider, metres. The
 * buildings the converter marks so (`def.looseDoorways`) have doorways cut up to three times as wide as the openings in the
 * wall, in the wall's own plane or before it: the client draws a wall over the room behind it, but here the depth behind a
 * doorway is reset and the room drawn over whatever the polygon covers, so the pillars between the doors would go out and
 * flicker. Stepped back, the walls stand before the polygon and it shows only where the wall is open. More than the deepest
 * of them needs (a wall two tenths behind the plane, a door leaf three).
 */
export const LOOSE_DOORWAY = 0.35;

/** The order of what shares one doorway pass on WebGPU, as each mesh's `renderOrder` (`PortalRenderer.passDoorways`). */
const DOORWAY_RESTORE = 0;
const DOORWAY_OPEN = 1;
const DOORWAY_RESET = 2;

/** A doorway's corners moved out from its middle by `by` metres along both of its own directions, so a polygon stepped back still fills its opening from the side. */
export function widenDoorway(verts: readonly THREE.Vector3[], normal: THREE.Vector3, by: number): number[] {
  const mid = new THREE.Vector3();
  for (const v of verts) mid.addScaledVector(v, 1 / verts.length);
  // Across the opening and up it: every one of these doorways stands upright.
  const across = new THREE.Vector3(normal.z, 0, -normal.x).normalize();
  const out: number[] = [];
  for (const v of verts) {
    const side = Math.sign((v.x - mid.x) * across.x + (v.z - mid.z) * across.z);
    out.push(v.x + across.x * side * by, v.y + Math.sign(v.y - mid.y) * by, v.z + across.z * side * by);
  }
  return out;
}

/**
 * Which of the view passes see something with this layer mask, tested as `renderLayer` sets each
 * pass's camera (the world: 0 and the actor layer; the rooms: 1 and the actor layer). For a light it
 * is which passes light with it, since three leaves out a light whose layers the camera does not see.
 */
export function passesSeeing(mask: number): 'world and rooms' | 'world only' | 'rooms only' | 'neither' {
  const world = (mask & (1 | (1 << ACTOR_LAYER))) !== 0;
  const rooms = (mask & ((1 << INTERIOR_LAYER) | (1 << ACTOR_LAYER))) !== 0;
  return world && rooms ? 'world and rooms' : world ? 'world only' : rooms ? 'rooms only' : 'neither';
}

const tmpS = new THREE.Sphere();
const tmpN = new THREE.Vector3();
const tmpV = new THREE.Vector3();
const frustum = new THREE.Frustum();
const projView = new THREE.Matrix4();

export class PortalRenderer {
  readonly materials = new Set<THREE.Material>();
  /** The frame's visible set: which rooms, and whether the world, can be seen (`portalVis.ts`). */
  readonly vis = new PortalVisibility();
  /** The camera's building and room, as `cameraCell` last found them. Kept and refilled. */
  readonly camCell: CameraCell<Building> = { building: null, cell: 0 };
  private readonly camNear: (Building | null)[] = [];
  /** Whether `computeVisibility` ran since the last `render`: a set from an older frame is never read. */
  private visFresh = false;
  /** The buildings drawn through their doors from outside, nearest first, and their distances; kept. */
  private readonly near: (Building | null)[] = new Array<Building | null>(MAX_BUILDINGS).fill(null);
  private readonly nearD = new Float64Array(MAX_BUILDINGS);
  /** The doors `exitPortals` found, as many as it answers: written by index and never shortened (emptying an array frees its store). */
  private readonly exitList: THREE.Mesh[] = [];
  private readonly bufferSize = new THREE.Vector2();
  /** The last frame skipped the world, its shadows and the weather from inside: no exit could be seen. */
  worldSkipped = false;
  /** Room meshes shown in the last frame's views (not its shadow pass). */
  roomMeshes = 0;
  /** Furniture groups shown in the last frame's views, with the rooms they can be seen in. */
  furnitureShown = 0;
  /** What moves on its own, routed by its room: filled by the game before each frame (`portalCull.ts`). */
  readonly actors = new ActorRoutes();
  /** The frustum through the exits' rectangle, for what the world pass from inside may show of the routed. */
  private readonly routeFrustum = new THREE.Frustum();
  /** The world pass from inside narrowed to the exits' rectangle (commit 1d, `portalVis.ts`). */
  private readonly narrowing = new ExitNarrowing();
  /** The containers whose children the exit narrowing may hide for the world pass: the scene and the ground's root. */
  readonly narrowParents: THREE.Object3D[] = this.narrowing.parents;
  /** What the last frame's exit narrowing tested and left out. */
  readonly narrowStats = this.narrowing.stats;
  /**
   * Shadow maps are shaded through this camera: it sees every layer (so every caster counts)
   * but its frustum holds nothing, so the render that carries the shadow pass draws nothing.
   */
  private readonly shadowProbe = new THREE.PerspectiveCamera(1, 1, 0.001, 0.002);
  private readonly portalMat: THREE.MeshBasicMaterial;
  private readonly resetMat: THREE.ShaderMaterial;
  private readonly resetQuad: THREE.Mesh;
  private readonly portalStandIn: THREE.Mesh;
  private readonly portalMeshes = new WeakMap<Building, THREE.Mesh[]>();
  /** Passes drawn last frame, for the stats overlay. */
  passes = 0;
  /** What each pass of the last frame drew, for the console hook. */
  readonly passLog: { label: string; calls: number; triangles: number }[] = [];

  /**
   * The sun's cascade lights (the world hands them over as its cascades are made; empty until then): what a whole draw
   * outside a frame asks for every map of itself (`drawShadowsOnly`), whatever the hold decided last.
   */
  shadowLights: readonly THREE.DirectionalLight[] = [];

  /**
   * What the world does round every shadow pass (the performance pass's sixth wave): `before` as the pass begins (the
   * shadow batches follow their sources and take over their casting for the pass, `shadowBatches.ts`), `after` once it
   * is over or when a frame has none (`drew` false), in a `finally` whatever the pass threw (the sources' casting put
   * back, and the cascades' holds told what was drawn, `shadowCadence.ts`). `whole` is a draw outside a frame
   * (`drawShadowsOnly`). Null until the world sets it: then nothing is batched and nothing is recorded.
   */
  shadowPassHooks: { before(whole: boolean): void; after(drew: boolean, whole: boolean): void } | null = null;

  /**
   * The rooms' one pool of lights (`World.updateInteriorLights`), when a hint rather than the player's own
   * room has lit it (a shuttle landing in Theed's hangar with the player out in the street,
   * `World.hintRoomLight`): the building it was lit for, and the world's own way to dim the pool to nought
   * for one pass and put it back. Every nearby building's rooms are drawn through their doors with that one
   * pool, which with the player in no room stands at nought; lit for the hangar, it would light every other
   * building's rooms seen through a door as well -- its ambient and its parallel light have no range -- so
   * every other building's interior pass is drawn with it dimmed, as it was drawn before there was a hint.
   * Intensity is not in a program's key, so nothing compiles. `building` null: no hint, nothing dimmed.
   * Written by the world; a record of its own, so a frame allocates nothing.
   */
  readonly hintedLights: { building: Building | null; dim: (on: boolean) => void } = { building: null, dim: () => {} };

  /**
   * The building whose rooms a casting slot of the rooms' pool lights now (Map-maker II's wave of the rooms' lights,
   * `RoomLightPool.casting`): its rooms, and the bodies standing in them, are shown through the rooms' own shadow pass
   * (`renderRoomShadows`), never the sun's, so they cast into the lamps' maps and into no cascade the street seen through a
   * doorway reads. Null -- every session that builds no room shadow slot -- draws no such pass. Written by the world as it plans
   * the lit room.
   */
  roomShadowBuilding: Building | null = null;

  /**
   * The rooms' pool's casting slots (the world's `RoomLightPool`): all of them, which every draw of the warm-up's stand-ins
   * draws into (`drawShadowsOnly`, so a point slot's own depth programs, three's distance material's, are built behind the
   * screen), and the ones the last plan lit, whose maps the rooms' own shadow pass draws. Null with no world.
   */
  roomShadows: RoomShadowSource | null = null;

  /**
   * Round the rooms' own shadow pass (the world's: the shadow batches take over their sources' casting for it and put it back),
   * never the sun's holds, which that pass leaves as it found them. Null: nothing done round it.
   */
  roomShadowHooks: { before(): void; after(): void } | null = null;

  /** The sun's cascades' `autoUpdate` and `needsUpdate`, kept while the rooms' shadow pass holds them out of its draw. */
  private readonly sunKept = new Uint8Array(16);

  /**
   * Told as each building's rooms pass begins (true) and ends (false), for what a room's things must draw apart
   * from the world's while wearing the very same materials: the world hands the leaf cards' light and the flora's
   * sway their own switches here (a potted plant in a cantina is lit by the room's lamps and stands in no wind).
   * Shared uniforms only, so nothing compiles; set by the world once, never per frame.
   */
  roomPass: (on: boolean) => void = () => {};

  /**
   * The shadow pass's own scene and the rooms' own scene (`passScenes.ts`): each pass keeps a light set of its own, so
   * the lit materials stop working their program keys out again three times a frame and a depth program is keyed on
   * the shadow pass's own set. The world pass keeps the real scene.
   */
  readonly passScenes = new PassScenes();

  /**
   * Bodies whose rooms programs are still being built off the frame (the room deferral, `World.roomPending`), as the
   * world lists them before each frame: kept, written by index, `roomPendingCount` of them live. With the routes on
   * (`ActorRoutes`) a body not room-ready is never shown in a building's pass anyway; with the routes off for the frame
   * every one of these is hidden around each rooms pass and put back after, so no rooms program is built on a live
   * frame for a body that has none yet. A body with a light under it is never on this list (the world leaves it out).
   */
  readonly roomPending: THREE.Object3D[] = [];
  roomPendingCount = 0;
  /** Each pending root's own `visible`, kept while a rooms pass hides it. */
  private readonly roomPendingWas: boolean[] = [];

  /** The scene a pass of this layer draws and compiles against: the rooms' proxy for the rooms' layer, the real one else. */
  passScene(scene: THREE.Scene, layer: number): THREE.Scene {
    return layer === INTERIOR_LAYER ? this.passScenes.forRooms(scene) : scene;
  }

  /** The proxies' lights set up once for this world (`PassScenes.prime`): every loading screen's sweep does it first. */
  primePasses(scene: THREE.Scene, camera: THREE.Camera): void {
    this.passScenes.prime(this.renderer, scene, this.shadowProbe, camera, (1 << INTERIOR_LAYER) | (1 << ACTOR_LAYER));
  }

  /** On WebGPU, which of the casting lamps' maps a frame draws again, and which stand as they were (`lamps/keptShadows.ts`). */
  readonly keptShadows = new KeptShadows();

  /**
   * One building's interior pass, with the hinted pool dimmed for any building it was not lit for (`hintedLights`). `seen` is what
   * `showInterior` was told of its rooms.
   */
  private renderRooms(scene: THREE.Scene, camera: THREE.Camera, b: Building, routed: boolean, seen: Uint8Array | null): void {
    const h = this.hintedLights;
    const dim = h.building !== null && h.building !== b;
    if (dim) h.dim(true);
    this.roomPass(true);
    // With the routes off for this frame nothing else keeps a body with no rooms program out of the pass.
    const hide = !routed ? this.roomPendingCount : 0;
    const was = this.roomPendingWas;
    for (let i = 0; i < hide; i++) {
      const o = this.roomPending[i];
      was[i] = o.visible;
      o.visible = false;
    }
    try {
      const kept = this.askLampMaps(scene, b, seen);
      this.renderLayer(this.passScenes.forRooms(scene), camera, INTERIOR_LAYER);
      if (kept !== null) kept.after();
    } finally {
      for (let i = 0; i < hide; i++) this.roomPending[i].visible = was[i];
      this.roomPass(false);
      if (dim) h.dim(false);
    }
  }

  /**
   * Which of the lit casting lamps' maps three draws again inside this building's pass. Asked with everything the pass draws shown
   * and nothing else, which is what three draws into them. Answers the keeper, to be told once the pass is drawn, or null.
   */
  private askLampMaps(scene: THREE.Scene, b: Building, seen: Uint8Array | null): KeptShadows | null {
    const src = this.roomShadows;
    if (!GPU.webgpu || src === null || src.litN === 0 || b !== this.roomShadowBuilding) return null;
    const kept = this.keptShadows;
    perf.begin(SEC.interiors);
    kept.before(scene, (1 << INTERIOR_LAYER) | (1 << ACTOR_LAYER), frustum, b, seen, src.litCasters, src.litN);
    perf.end(SEC.interiors);
    return kept;
  }

  /** Objects hidden because they failed to draw, with why, for the console and the stats. */
  readonly broken: { name: string; type: string; why: string }[] = [];

  /**
   * Run one renderer.render() and record what it cost. When the draw throws, the object that
   * throws is found by drawing the candidates one at a time, hidden, and named in the console,
   * so one bad mesh costs its own pixels rather than the rest of the frame (which left the
   * water and the doorways half drawn whenever it came into view).
   */
  private pass(label: string, target: THREE.Object3D, camera: THREE.Camera, kind: number): void {
    const info = this.renderer.info.render;
    const c0 = info.calls;
    const t0 = info.triangles;
    // The frame report counts every draw from here against this kind of pass (`__debug.perf()`).
    perf.passBegin(kind);
    try {
      this.renderer.render(target as THREE.Scene, camera);
    } catch (err) {
      this.quarantine(target, camera, err);
    }
    perf.passEnd(kind, info.triangles - t0);
    this.passLog.push({ label, calls: info.calls - c0, triangles: info.triangles - t0 });
    this.passes++;
  }

  /** The object the renderer is drawing right now, noted by the hook on renderBufferDirect. */
  private drawing: THREE.Object3D | null = null;

  /** True only while the shadow maps are being shaded (see `renderShadows`). */
  private shadingShadows = false;

  /**
   * Stray draws this frame's shadow pass met, whether or not they were made. Zeroed at the top of
   * every `render` and copied into `SHADOW_STRAYS.seen` once the pass is over, which is where the
   * console reads it (`__shadowStrays`) with no import and no hook in `main.ts`.
   */
  strays = 0;

  /**
   * Hook the renderer's draw call so the object being drawn is always known: a draw that throws
   * is then named at once. Finding it by drawing every candidate alone as its own scene, as
   * this used to, compiled a lightless shader for each and cost seconds per failure.
   *
   * The hook is also where the shadow pass's stray draws are dropped. That pass is made through a
   * camera that sees every layer (so every caster counts) and holds nothing in its frustum (so it
   * draws nothing) -- but a mesh with `frustumCulled` false is never tested against a frustum, so
   * three puts it in that pass's render list and draws it anyway, under a camera that sees the
   * world's lights and a building's rooms' lights at once. That is a third light set, and three
   * keys a program on the light counts whether or not the shader reads a light, so every actor,
   * vehicle, glow and trail was paying for a whole extra program that no frame ever shows: the
   * pass's own colour is cleared on the next line of `render`.
   *
   * What counts as the stray is asked precisely, by *whose* draw it is and not by a convention: it
   * is a draw of the probe's own render list, so the camera is the probe itself. The shadow maps'
   * own draws come through here with the light's camera and no scene at all (WebGLShadowMap passes
   * null), so casters were never in question; but a direct draw made by something else while this
   * pass is running -- a geometry product drawn out of an `onAfterRender`, say (nothing does that
   * today: the velocity pass's direct draws run inside `PostFX.end`, after `render` has returned)
   * -- would have been swallowed by a scene-is-null test with no error and no counter anyone reads,
   * and the fault would have looked like a missing effect rather than a dropped draw. Such a draw
   * is made as it asks and counted in `SHADOW_STRAYS.foreign`, which should stay at nought.
   *
   * Measured on one world, booted both ways (`?shadowStrays=1` and a reload, with
   * `__debug.passLog()` for the rest): the world pass, the interiors, the portals and the depth
   * reset draw the same number of calls and the same number of triangles to the last one, and only
   * the shadow pass differs, by exactly the strays. On a planet it was nine whole programs and four
   * of the twenty-one a ship spawned in play used to build; in a space zone, eighteen.
   */
  private hookDraws(): void {
    const r = this.renderer;
    const direct = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      if (this.shadingShadows && scene !== null) {
        if (camera === this.shadowProbe) {
          this.strays++;
          if (!SHADOW_STRAYS.keep) return;
        } else SHADOW_STRAYS.foreign++;
      }
      // Counted for the frame report: a shadow pass's draw with no scene is a real caster, and the
      // light's camera says which cascade it went into.
      if (PERF.timing) perf.draw(object, this.shadingShadows && scene === null ? camera : null);
      this.drawing = object;
      direct(camera, scene, geometry, material, object, group);
    };
  }

  private quarantine(target: THREE.Object3D, _camera: THREE.Camera, err: unknown): void {
    const culprit: THREE.Object3D | null = this.drawing;
    const why = String((err as Error)?.message ?? err);
    if (culprit) {
      culprit.visible = false;
      // For good: a room's meshes and its furniture are shown pass by pass, and would be shown again.
      markQuarantined(culprit);
      const m = culprit as THREE.Mesh;
      const geo = m.geometry as THREE.BufferGeometry | undefined;
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material | undefined;
      // The renderer's own record of the material: the uniforms its program will read, and which of them have no value.
      const props = mat ? (this.renderer.properties.get(mat) as { uniforms?: Record<string, { value: unknown }> }) : null;
      const valueless = Object.entries(props?.uniforms ?? {}).filter(([, u]) => u && u.value === undefined).map(([k]) => k);
      const detail = { name: culprit.name || '(unnamed)', type: culprit.type, parent: culprit.parent?.name || culprit.parent?.type, layers: culprit.layers.mask, attributes: geo ? Object.keys(geo.attributes) : [], index: geo ? !!geo.index : false, groups: geo?.groups?.length ?? 0, drawRange: geo ? [geo.drawRange.start, geo.drawRange.count] : null, material: mat?.type, materialName: mat?.name, defines: mat?.defines ? Object.keys(mat.defines) : [], ownHook: !!mat && mat.onBeforeCompile.toString().length > 40 ? 'yes' : 'no', uniforms: (mat as THREE.ShaderMaterial | undefined)?.uniforms ? Object.keys((mat as THREE.ShaderMaterial).uniforms) : undefined, valueless, userData: culprit.userData };
      this.broken.push({ name: detail.name, type: detail.type, why });
      console.error(`render: hid an object that fails to draw (${why}): ${JSON.stringify(detail)}`, err);
    } else {
      this.broken.push({ name: '(not found)', type: target.type, why });
      console.error(`render: a pass failed (${why}) and no single object reproduces it:`, err);
    }
  }

  /** Written out rather than taken as a parameter property, so node's type stripping can load this file (`torch.test.ts`). */
  private readonly renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    // On WebGPU there is no `renderBufferDirect` to hook (the GPU port's step 3): a pass that throws is still caught, and
    // named by the pass rather than the object.
    if (!GPU.webgpu) this.hookDraws();
    // And nobody hands the frame report its draws there, so its pass rows say so rather than nought.
    PERF.drawsCounted = !GPU.webgpu;
    // A skeleton is worked out once a frame inside `render`, not once a pass (commit 3b, `skeletonOnce.ts`).
    installSkeletonOnce();
    this.portalMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: true, side: THREE.DoubleSide });
    this.portalMat.stencilWrite = true;
    this.portalMat.stencilZPass = THREE.ReplaceStencilOp;
    this.portalMat.stencilFail = THREE.KeepStencilOp;
    this.portalMat.stencilZFail = THREE.KeepStencilOp;
    // Full-screen triangle at the far plane: resets depth inside the current stencil region. The far plane is
    // depth 1 ordinarily but 0 under reversed depth (`?revz`), where 1 is the NEAR plane: written at 1, this
    // left every later surface failing its test, and the sky's colour showed where the world should be.
    this.resetMat = new THREE.ShaderMaterial({
      // Under reversed depth the far plane is 0. Rather than stand the triangle exactly on the clip range's edge, it
      // stands inside the range and its fragments write the far depth themselves, which no clipping touches -- a
      // precaution only: what kept the rooms from covering terrain seen through a door was three's depth-test table
      // (`alwaysDepthFunc` below). Ordinarily it is as it always was.
      vertexShader: REVERSED_DEPTH ? 'void main() { gl_Position = vec4(position.xy, 0.5, 1.0); }' : 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: REVERSED_DEPTH ? 'void main() { gl_FragColor = vec4(0.0); gl_FragDepthEXT = 0.0; }' : 'void main() { gl_FragColor = vec4(0.0); }',
      colorWrite: false,
      depthTest: true,
      depthWrite: true,
      depthFunc: alwaysDepthFunc(renderer),
    });
    this.resetMat.stencilWrite = true;
    this.resetMat.stencilFunc = THREE.EqualStencilFunc;
    this.resetMat.stencilFail = THREE.KeepStencilOp;
    this.resetMat.stencilZFail = THREE.KeepStencilOp;
    this.resetMat.stencilZPass = THREE.KeepStencilOp;
    // On WebGPU its program is a stand-in of three's nodes (the far depth written where the stencil passes); the pipeline's
    // state, the stencil test and the always-pass depth test are this material's own (`src/core/gpu/fallback.ts`).
    if (GPU.webgpu) this.resetMat.userData.gpuStandIn = () => GPU.rt!.standIns.depthReset(REVERSED_DEPTH);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.resetQuad = new THREE.Mesh(g, this.resetMat);
    this.resetQuad.frustumCulled = false;
    // Drawn on its own whatever layer the camera is set to for the current pass.
    this.resetQuad.layers.enableAll();
    this.resetQuad.renderOrder = DOORWAY_RESET;
    this.doorwayRoot.matrixWorldAutoUpdate = false;
    this.noDoorway.visible = false;
    // A doorway's polygon stood in for, to warm its program by: a building's own are made as it is first
    // drawn, and each is a position-only mesh of the one material, which is all its program is keyed on.
    this.portalStandIn = new THREE.Mesh(g, this.portalMat);
    this.portalStandIn.frustumCulled = false;
    this.portalStandIn.layers.enableAll();
    this.shadowProbe.layers.enableAll();
    this.shadowProbe.position.set(0, -1e6, 0);
    this.shadowProbe.updateMatrixWorld();
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
  }

  /**
   * What this renderer draws of its own, each as a scene of its own with no lights and no fog: a doorway's
   * stencil polygon (stood in for) and the depth reset behind the doorways. Neither is in any scene a
   * loading screen compiles, so their two programs were built on the first live frame that drew a doorway
   * -- the first time a view looked at a building's doors from outside or stood inside one, which on a
   * shuttle's first lift-off of a session is the view rising over its own starport. Compiled exactly as
   * they are drawn, by the world's own sweep behind every loading screen (`World.compileEverything`).
   */
  ownDraws(): THREE.Object3D[] {
    // On WebGPU (the GPU port's step 6, its fixer) a stand-in for each way a doorway is drawn there too (`gpuDoorwayStandIns`).
    if (GPU.webgpu) return [this.portalStandIn, this.resetQuad, ...this.gpuDoorwayStandIns()];
    return [this.portalStandIn, this.resetQuad];
  }

  /** The two stand-ins `gpuDoorwayStandIns` makes once, on WebGPU alone. */
  private gpuDoorways: THREE.Mesh[] | null = null;

  /**
   * On WebGPU alone (step 6's fixer): a doorway as `drawPortalsGpu` really draws it, depth tested and not, each on a material
   * of its own fixed in the draw's stencil and depth state, never drawn. WebGPU keys a pipeline on that state, and the
   * doorways' second material (`portalOpenNoDepth`) is made at its first draw, so neither the plain stand-in (the material
   * as it was made) nor anything a sweep walked built the pipelines the doorways are drawn with; an Effects switch built
   * the second's at its first draw after the change-over. These share the doorways' programs and state, so their pipelines
   * are the very ones the draws find.
   */
  private gpuDoorwayStandIns(): THREE.Mesh[] {
    if (this.gpuDoorways) return this.gpuDoorways;
    this.gpuDoorways = [true, false].map((depthTest) => {
      const m = this.portalMat.clone();
      m.stencilFunc = THREE.EqualStencilFunc;
      m.stencilZPass = THREE.IncrementStencilOp;
      m.stencilFail = THREE.KeepStencilOp;
      m.stencilZFail = THREE.KeepStencilOp;
      m.stencilFuncMask = 0xff;
      m.depthTest = depthTest;
      const s = new THREE.Mesh(this.portalStandIn.geometry, m);
      s.frustumCulled = false;
      s.layers.enableAll();
      return s;
    });
    return this.gpuDoorways;
  }

  /**
   * The shadow maps drawn as a frame's shadow pass draws them and nothing else, its stray draws dropped as the
   * pass drops them: what the world's warm-up builds a custom depth material's programs by (`World.compileShadowDepth`),
   * since only a real shadow draw keys a depth program as the frames will (three draws the shadow maps before it
   * sets up the lights of the pass that asked for them, so the light set in the key is the last pass's).
   */
  drawShadowsOnly(scene: THREE.Scene): void {
    const r = this.renderer;
    // On WebGPU three draws a light's maps itself, in the first pass of a frame that lights with it: nothing to draw here.
    if (GPU.webgpu) return;
    if (!r.shadowMap.enabled) return;
    r.shadowMap.needsUpdate = true;
    // Every map asked for here, outside any hook: the stand-ins are drawn into every cascade and key their programs
    // whatever the cascades' holds decided last (a held light's own `autoUpdate` is false). And into every casting slot of
    // the rooms' pool (Map-maker II's wave of the rooms' lights), lit or not: a point slot casts through three's distance
    // material, whose programs no cascade's draw builds, and its first draw in play would build them on a live frame.
    const lights = this.shadowLights;
    for (let i = 0; i < lights.length; i++) lights[i].shadow.needsUpdate = true;
    const pool = this.roomShadows?.casterList;
    if (pool) for (let i = 0; i < pool.length; i++) pool[i].shadow.needsUpdate = true;
    this.shadingShadows = true;
    const strays = this.strays;
    const hooks = this.shadowPassHooks;
    try {
      hooks?.before(true);
      // Through the shadow pass's own scene, as a frame's shadow pass draws: the depth programs are keyed on its set.
      r.render(this.passScenes.forShadows(scene), this.shadowProbe);
    } finally {
      this.shadingShadows = false;
      this.strays = strays;
      hooks?.after(true, true);
    }
  }

  /**
   * Every material must take part in the stencil test (the second argument is kept for callers). Its
   * reference follows the renderer's one shared value from here on (step 6, `stencilRef.ts`), or with that
   * switched off holds a copy the renderer writes. Nothing about the material's own shape changes, so it
   * stays in V8's fast mode: the accessor is on `Material.prototype`, never on the material.
   */
  registerMaterial(m: THREE.Material, _interior = false): void {
    if (this.materials.has(m)) return;
    m.stencilWrite = true;
    m.stencilFunc = THREE.EqualStencilFunc;
    shareRef(m);
    m.stencilFuncMask = 0xff;
    m.stencilFail = THREE.KeepStencilOp;
    m.stencilZFail = THREE.KeepStencilOp;
    m.stencilZPass = THREE.KeepStencilOp;
    this.materials.add(m);
  }

  /** A material leaves the set, with a plain reference of its own again (the value in force). */
  forget(m: THREE.Material): void {
    if (this.materials.delete(m)) unshareRef(m);
  }

  /** Move every registered material's reference: one assignment while it is shared, a walk of the set the old way. */
  private setRef(ref: number): void {
    setPortalRef(ref, this.materials);
  }

  /** The shared reference switched on or off (the frame report's `sharedStencilRef`): every registered material moved over now. */
  setSharedRef(on: boolean): void {
    shareEveryRef(on, this.materials);
  }

  private meshesFor(b: Building): THREE.Mesh[] {
    let list = this.portalMeshes.get(b);
    if (!list) {
      const loose = b.model.def.looseDoorways === true;
      list = b.model.portals.map((p) => {
        const verts: number[] = loose ? widenDoorway(p.verts, p.normal, LOOSE_DOORWAY) : [];
        if (!loose) for (const v of p.verts) verts.push(v.x, v.y, v.z);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        g.setIndex(p.indices);
        const mesh = new THREE.Mesh(g, this.portalMat);
        // Rendered standalone (no scene), so the world matrix is set by hand and never recomputed.
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(b.matrix);
        mesh.matrixWorld.copy(b.matrix);
        mesh.frustumCulled = false;
        mesh.layers.enableAll();
        return mesh;
      });
      this.portalMeshes.set(b, list);
    }
    return list;
  }

  /**
   * Stencil portal polygons: where the region value equals `from` (and the polygon is visible),
   * increment it. `restore` instead moves the region these polygons opened (2) on to 3, undoing a
   * pass while marking where rooms were drawn.
   */
  private drawPortals(meshes: THREE.Mesh[], n: number, camera: THREE.Camera, from: number, depthTest: boolean, restore = false): void {
    // On WebGPU each of the two ways a doorway is drawn wears a material of its own (`drawPortalsGpu`).
    if (GPU.webgpu) return this.drawPortalsGpu(meshes, n, from, depthTest, restore);
    const m = this.portalMat;
    if (restore) {
      // Leave the doors' rooms region at 3 instead of writing 1 back: a later building's doors
      // (which need 1) and its depth reset and rooms (which need 2) still skip it, and the effects
      // can tell rooms seen through a door from the world around them (the ambient occlusion lights
      // them with the rooms' lights). The Equal 2 test increments each pixel once however many
      // polygons cover it.
      m.stencilFunc = THREE.EqualStencilFunc;
      m.stencilRef = 2;
      m.stencilZPass = THREE.IncrementStencilOp;
    } else {
      m.stencilFunc = THREE.EqualStencilFunc;
      m.stencilRef = from;
      m.stencilZPass = THREE.IncrementStencilOp;
    }
    m.stencilFuncMask = 0xff;
    m.depthTest = depthTest;
    for (let i = 0; i < n; i++) this.pass('portal', meshes[i], camera, PASS.doorways);
  }

  /**
   * The doorways drawn on WebGPU (the GPU port's step 3): as `drawPortals` draws them, but the opening draws (depth tested)
   * and the restoring ones (not) each wear a material of their own, set on the doorway's mesh for its draw. Three's WebGPU
   * renderer keeps one pipeline a render object and lets a pipeline go the moment nothing uses it, so one material whose
   * depth test flipped between the two draws made both pipelines again, synchronously, on every frame a doorway was drawn
   * (288 a second for the cantina's two doors, measured). Its stencil fields are written as `drawPortals` writes them.
   *
   * Nothing is drawn here: the polygons wait for the one pass that takes them (`passDoorways`), since every `render` on
   * WebGPU is a render pass of its own, which loads and stores the whole of its targets however little it draws. A building's
   * restore waits for the next building's openings, or for the end of the frame's rooms.
   */
  private drawPortalsGpu(meshes: THREE.Mesh[], n: number, from: number, depthTest: boolean, restore: boolean): void {
    let m = this.portalMat;
    if (restore || !depthTest) m = this.portalOpenNoDepth ??= this.portalMat.clone();
    m.stencilFunc = THREE.EqualStencilFunc;
    m.stencilRef = restore ? 2 : from;
    m.stencilZPass = THREE.IncrementStencilOp;
    m.stencilFuncMask = 0xff;
    m.depthTest = depthTest;
    for (let i = 0; i < n; i++) {
      const mesh = meshes[i];
      if (mesh.material !== m) mesh.material = m;
      mesh.renderOrder = restore ? DOORWAY_RESTORE : DOORWAY_OPEN;
      this.queueDoorway(mesh);
    }
  }

  /** The doorways' material for the draws that test no depth (the restore), on WebGPU alone (`drawPortalsGpu`). */
  private portalOpenNoDepth: THREE.MeshBasicMaterial | null = null;

  /**
   * On WebGPU alone, what the next doorway pass draws: the first `doorwaysQueued` of the root's children, written by index
   * and never through `add` (which would give the meshes a parent and tell everybody); the slots past them hold
   * `noDoorway`, which is never shown. A plain object rather than a group or a scene, so three lights the pass as it lights a
   * mesh drawn alone and as it lit the warm-up's stand-ins (`Lighting.getNode`): with nothing, and with their pipelines. Its
   * walk of matrices is off, each mesh's own being written by hand (`meshesFor`, `stepBack`).
   */
  private readonly doorwayRoot = new THREE.Object3D();
  private readonly noDoorway = new THREE.Object3D();
  private doorwaysQueued = 0;

  private queueDoorway(mesh: THREE.Mesh): void {
    const slots = this.doorwayRoot.children;
    if (this.doorwaysQueued < slots.length) slots[this.doorwaysQueued] = mesh;
    else slots.push(mesh);
    this.doorwaysQueued++;
  }

  /**
   * Every doorway polygon waiting, in one render pass. What decides the picture is the order of the three kinds, which three
   * sorts by (`DOORWAY_RESTORE`): a building's restore takes its region from 2 to 3 before the next one's openings make a 2 of
   * their own, and those are all made before the depth is reset where the stencil says 2. Among the openings, or among the
   * restores, no order matters: each asks for one number and writes the next, so a pixel is moved once whatever covers it, and
   * none of them writes a depth another tests. Three reads a material's reference as it encodes the draw, after all of them are
   * queued, so one material holds one reference a pass: the openings', the reset's and the restores' are three materials.
   */
  private passDoorways(camera: THREE.Camera): void {
    if (this.doorwaysQueued === 0) return;
    this.pass('doorways', this.doorwayRoot, camera, PASS.doorways);
    this.dropDoorways();
  }

  /** Nothing waits any more, and nothing of a building is held here. */
  private dropDoorways(): void {
    const slots = this.doorwayRoot.children;
    for (let i = 0; i < this.doorwaysQueued; i++) slots[i] = this.noDoorway;
    this.doorwaysQueued = 0;
  }

  private resetDepth(ref: number, camera: THREE.Camera): void {
    this.resetMat.stencilRef = ref;
    // On WebGPU it closes the pass its openings wait for (`passDoorways`).
    if (GPU.webgpu) {
      this.queueDoorway(this.resetQuad);
      this.passDoorways(camera);
      return;
    }
    this.pass('depth reset', this.resetQuad, camera, PASS.doorways);
  }

  private renderLayer(scene: THREE.Scene, camera: THREE.Camera, layer: number): void {
    camera.layers.set(layer);
    camera.layers.enable(ACTOR_LAYER);
    // On WebGPU the region tiers' render bundles are drawn only in a pass that sees the world's layer (three replays a bundle
    // whatever its layers say).
    if (GPU.webgpu) GPU.rt!.bundles.pass(layer === 0);
    const interior = layer === INTERIOR_LAYER;
    this.pass(interior ? 'interior' : 'world', scene, camera, interior ? PASS.interior : PASS.world);
  }

  /**
   * Show a building's rooms, or hide them. With `seen` (the frame's set, commit 1c) only the rooms it
   * marks seen are shown; a room it knows nothing of is shown. Answers how many meshes it showed.
   */
  private showInterior(b: Building, on: boolean, seen: Uint8Array | null = null): number {
    const list = b.interior;
    const cells = seen ? b.interiorCell : undefined;
    let shown = 0;
    for (let i = 0; i < list.length; i++) {
      let show = on;
      if (show && seen && cells && i < cells.length) {
        const c = cells[i];
        show = c < 0 || c >= seen.length || seen[c] === 1;
      }
      // A mesh hidden for failing to draw stays hidden: shown again, it would throw on every frame.
      if (show && isQuarantined(list[i])) show = false;
      list[i].visible = show;
      if (show) shown++;
    }
    // Its doors (`doors.ts`). One on an exit stands in the world and is drawn in the world's pass; it joins
    // this building's rooms' pass as well, and no other building's, by the rooms' layer it takes for the
    // length of that pass (a layer is in no program's key, and it was compiled for both passes). One
    // between two rooms is shown with the rooms when either of the two is seen.
    const d = b.doors;
    if (d && d.ready) {
      const outer = d.outer;
      for (let i = 0; i < outer.length; i++) {
        if (on) outer[i].layers.enable(INTERIOR_LAYER);
        else outer[i].layers.disable(INTERIOR_LAYER);
      }
      const inner = d.inner;
      const two = d.innerCells;
      for (let i = 0; i < inner.length; i++) {
        let show = on;
        if (show && seen) {
          const a = two[i * 2];
          const c = two[i * 2 + 1];
          show = (a > 0 && a < seen.length && seen[a] === 1) || (c > 0 && c < seen.length && seen[c] === 1) || a >= seen.length || c >= seen.length;
        }
        if (show && isQuarantined(inner[i])) show = false;
        inner[i].visible = show;
      }
    }
    // Its furniture, drawn per building (commit 2b): a group is shown with the rooms when one of the rooms
    // its copies can be in is seen, and only once its programs exist. A group not routed is the streamer's.
    const f = b.furniture;
    if (f) {
      for (let i = 0; i < f.length; i++) {
        const g = f[i];
        if (!g.routed) continue;
        const show = on && g.ready && (seen === null || maskSeen(g.lo, g.hi, g.any, seen)) && !isQuarantined(g.mesh);
        g.mesh.visible = show;
        if (show && on) this.furnitureShown++;
      }
    }
    return shown;
  }

  /**
   * What of the rooms can be drawn from where the camera stands, told to `each` a mesh at a time: the whole building it stands
   * in, or of each near one the rooms the last frame saw through its doors and those one room beyond. Between frames every one
   * of them is hidden (`showInterior`), so nothing on the meshes themselves says it.
   */
  eachRoomSeen(each: (o: THREE.Object3D) => void): void {
    const view = this.camCell.building;
    if (view) this.tellRooms(view, null, each);
    else for (const b of this.near) if (b !== null && this.vis.anySeen(b)) this.tellRooms(b, this.vis.seenOf(b), each);
  }

  /** One building's rooms told to `eachRoomSeen`'s caller, doors and routed furniture with them: all of them, or those `seen` marks. */
  private tellRooms(b: Building, seen: Uint8Array | null, each: (o: THREE.Object3D) => void): void {
    const near = (c: number): boolean => seen === null || c < 0 || c >= seen.length || seen[c] !== 0;
    const cells = b.interiorCell;
    for (let i = 0; i < b.interior.length; i++) if (!cells || i >= cells.length || near(cells[i])) each(b.interior[i]);
    const d = b.doors;
    if (d && d.ready) for (let i = 0; i < d.inner.length; i++) if (near(d.innerCells[i * 2]) || near(d.innerCells[i * 2 + 1])) each(d.inner[i]);
    for (const g of b.furniture ?? []) if (g.routed && g.ready && (seen === null || maskSeen(g.lo, g.hi, g.any, seen))) each(g.mesh);
  }

  /**
   * The building's exit portals (doors and windows onto the world) that could be on screen: within
   * their range of the camera (`doorRangeOf`, the old fixed 120 m while the door range is off) and with
   * their sphere in the frustum. Fills the kept `exitList` and answers how many.
   */
  private exitPortals(b: Building, camera: THREE.Camera): number {
    const out = this.exitList;
    let n = 0;
    if (this.vis.withinReach(b, camera.position, true)) {
      const meshes = this.meshesFor(b);
      const np = b.model.portals.length;
      for (let k = 0; k < np; k++) {
        if (!this.vis.isExit(b, k) || !this.vis.doorInRange(b, k, camera.position)) continue;
        if (!frustum.intersectsSphere(this.vis.portalSphere(b, k, tmpS))) continue;
        if (b.model.def.looseDoorways === true) this.stepBack(b, k, meshes[k], camera.position);
        out[n++] = meshes[k];
      }
    }
    return n;
  }

  /** A loose doorway's polygon stood `LOOSE_DOORWAY` behind its plane, on the side away from the camera. Makes nothing. */
  private stepBack(b: Building, k: number, mesh: THREE.Mesh, cam: THREE.Vector3): void {
    const p = b.model.portals[k];
    const m = b.matrix.elements;
    // The plane's normal turned into the world, and which side of the plane the camera is on, by any corner of it.
    tmpN.copy(p.normal).transformDirection(b.matrix);
    tmpV.copy(p.verts[0]).applyMatrix4(b.matrix).sub(cam);
    const back = tmpN.dot(tmpV) > 0 ? LOOSE_DOORWAY : -LOOSE_DOORWAY;
    const e = mesh.matrix.elements;
    e[12] = m[12] + tmpN.x * back;
    e[13] = m[13] + tmpN.y * back;
    e[14] = m[14] + tmpN.z * back;
    mesh.matrixWorld.copy(mesh.matrix);
  }

  /**
   * The buildings drawn through their doors from outside: those whose middle is within their radius and
   * their widest door's range of the camera, nearest first, at most `MAX_BUILDINGS`. Kept arrays, and
   * the same answer a stable sort by distance gave; answers how many.
   */
  private selectNear(camera: THREE.Camera, buildings: Iterable<Building>): number {
    const near = this.near;
    const nd = this.nearD;
    const measured = this.vis.measured;
    let n = 0;
    for (const b of buildings) {
      if (!this.vis.withinReach(b, camera.position, false)) continue;
      const d = measured[0];
      if (n === MAX_BUILDINGS && d >= nd[n - 1]) continue;
      let i = n < MAX_BUILDINGS ? n++ : n - 1;
      while (i > 0 && nd[i - 1] > d) {
        near[i] = near[i - 1];
        nd[i] = nd[i - 1];
        i--;
      }
      near[i] = b;
      nd[i] = d;
    }
    for (let i = n; i < MAX_BUILDINGS; i++) near[i] = null;
    return n;
  }

  /**
   * The camera's building and room, walked from the player's room along the line from the eye to the
   * camera (`walkCameraCell`). Answers the kept `camCell`.
   */
  cameraCell(player: CellState | null, eye: THREE.Vector3, cam: THREE.Vector3, buildings: Iterable<Building>): CameraCell<Building> {
    return walkCameraCell(player?.building ?? null, player?.cell ?? 0, eye, cam, buildings, this.camCell, this.camNear);
  }

  /**
   * Work out the frame's visible set, once, after `cameraCell` and before `render`, with the camera's
   * final pose (commit 1a). With the set switched off nothing is known and nothing is cut.
   */
  computeVisibility(camera: THREE.PerspectiveCamera, buildings: Iterable<Building>): void {
    if (!PORTAL_CULL.on) {
      this.vis.invalidate();
      this.visFresh = false;
      return;
    }
    // On WebGPU the scene's own pixels, a share of the canvas's under the upscaled edge smoothing (pass 1, wave 6).
    if (GPU.webgpu) GPU.rt!.taa.sceneSize(this.bufferSize);
    else this.renderer.getDrawingBufferSize(this.bufferSize);
    const inside = this.camCell.building;
    const n = inside ? 0 : this.selectNear(camera, buildings);
    this.vis.compute(camera, inside, this.camCell.cell, this.near as Building[], n, this.bufferSize.x, this.bufferSize.y);
    this.visFresh = true;
    perf.count(CNT.cullVisits, this.vis.result.visits);
  }

  /**
   * Shade the shadow maps once, with everything that will appear this frame (the world, the
   * building the camera is in), so every pass shares the same lighting.
   */
  private renderShadows(scene: THREE.Scene, view: Building | null): void {
    // On WebGPU (the GPU port's step 3) three draws the sun's cascades itself, in the first pass of the frame that lights with
    // the sun (the world pass's, whose layers its shadow camera takes): the near one every frame, the middle and far ones held
    // by age as WebGL's are (`heldCsm.ts`, armed once a frame by `World.updateShadows` through `sun.ts`; at a revision of three
    // it was not read against, every one every frame). So there is nothing to draw here: no probe pass, no batches.
    if (GPU.webgpu) {
      SHADOW_STRAYS.seen = 0;
      return;
    }
    const r = this.renderer;
    const hooks = this.shadowPassHooks;
    // Off: a frame with no shadow pass, which the cascades' holds are told of (every cascade drawn whole once there is one again).
    if (!r.shadowMap.enabled) {
      SHADOW_STRAYS.seen = 0;
      hooks?.after(false, false);
      return;
    }
    // The rooms of the building the camera is in cast into the sun's shadows only where the rooms' cull is off and
    // everything is drawn everywhere: no room is lit by the sun, and the shell outside casts the same shadow.
    if (furnitureOn()) view = null;
    if (view) this.showInterior(view, true);
    r.shadowMap.needsUpdate = true;
    this.shadingShadows = true;
    try {
      // The hooks timed on a line of their own (`shadowHooks`), apart from the pass's own `shadows`.
      perf.begin(SEC.shadowHooks);
      try {
        hooks?.before(false);
      } finally {
        perf.end(SEC.shadowHooks);
      }
      // Through the shadow pass's own scene (`passScenes.ts`): its light set is every light at once and stays so.
      this.pass('shadows', this.passScenes.forShadows(scene), this.shadowProbe, PASS.shadows);
    } finally {
      this.shadingShadows = false;
      // Once for the pass, not once for each stray: read as its own sentence ("what the last
      // shadow pass met"), a count written only where there was something to count says N for ever
      // after the frame that last met one.
      SHADOW_STRAYS.seen = this.strays;
      perf.count(CNT.strays, this.strays);
      // The batches' sources put back and the holds told what was drawn, whatever the pass threw.
      perf.begin(SEC.shadowHooks);
      try {
        hooks?.after(true, false);
      } finally {
        perf.end(SEC.shadowHooks);
      }
    }
    if (view) this.showInterior(view, false);
  }

  /**
   * The rooms' pool's casting lamps' maps drawn (Map-maker II's wave of the rooms' lights): a shadow pass of their own, after the
   * sun's or in place of it, whatever the sun's pass did -- it is skipped inside a building with no exit in view and in a storm
   * that has put the sun's shadows out, neither of which says anything of a room lamp's. Each slot the last plan lit is drawn
   * (its `needsUpdate`, three clearing it), and a slot whose map was never made is drawn once whether lit or not (a casting
   * light's sampler with no map behind it throws the whole draw away). The lit building's rooms, its furniture and doors are
   * shown and the bodies standing in its rooms routed in (`ROUTE_PASS.roomShadows`, which marks nothing drawn), and nothing of
   * them is shown in the sun's pass, which the street seen through the exits reads. The sun's cascades are held out of this
   * draw (their `autoUpdate` and `needsUpdate` kept and put back as they were), and the shadow batches take their sources'
   * casting for it as they do for the sun's. Through the shadow pass's own scene and probe, so every depth program it asks for
   * is keyed on the set the warm-up keyed it on. Nothing is made.
   *
   * All of that is WebGL's. On WebGPU there is no such pass: three draws a lamp's map inside the lit building's own, and which
   * lamps' it draws is told there (`renderRooms`, `keptShadows`).
   */
  private renderRoomShadows(scene: THREE.Scene, routes: ActorRoutes | null): void {
    const src = this.roomShadows;
    const r = this.renderer;
    if (!src || !r.shadowMap.enabled) return;
    // On WebGPU three draws a casting lamp's map itself in the rooms pass that lights with it, and that pass says which (`renderRooms`).
    if (GPU.webgpu) {
      this.keptShadows.begin();
      return;
    }
    const all = src.casterList;
    if (all.length === 0) return;
    let any = false;
    for (let i = 0; i < all.length; i++) {
      const s = all[i].shadow;
      if (s.map === null) {
        s.needsUpdate = true;
        any = true;
      } else if (s.needsUpdate) any = true;
    }
    const b = this.roomShadowBuilding;
    const lit = src.litCasters;
    if (b) {
      for (let i = 0; i < src.litN; i++) {
        lit[i].shadow.needsUpdate = true;
        any = true;
      }
    }
    if (!any) return;
    const sun = this.shadowLights;
    const kept = this.sunKept;
    const n = Math.min(sun.length, kept.length >> 1);
    for (let i = 0; i < n; i++) {
      const s = sun[i].shadow;
      kept[i * 2] = s.autoUpdate ? 1 : 0;
      kept[i * 2 + 1] = s.needsUpdate ? 1 : 0;
      s.autoUpdate = false;
      s.needsUpdate = false;
    }
    if (b) {
      routes?.route(ROUTE_PASS.roomShadows, b, null);
      this.showInterior(b, true);
    }
    const hooks = this.roomShadowHooks;
    r.shadowMap.needsUpdate = true;
    this.shadingShadows = true;
    try {
      hooks?.before();
      this.pass('room shadows', this.passScenes.forShadows(scene), this.shadowProbe, PASS.shadows);
    } finally {
      this.shadingShadows = false;
      // The frame's strays, this pass's with the sun's.
      SHADOW_STRAYS.seen = this.strays;
      try {
        hooks?.after();
      } finally {
        for (let i = 0; i < n; i++) {
          const s = sun[i].shadow;
          s.autoUpdate = kept[i * 2] === 1;
          s.needsUpdate = kept[i * 2 + 1] === 1;
        }
        if (b) this.showInterior(b, false);
      }
    }
  }

  /**
   * Walk the scene's matrices once a frame rather than once a pass. `renderer.render` begins by
   * recomposing every node of the scene it is given, and a frame here is up to eight calls that
   * take the whole scene (the shadows, the world, one interior per near building; three inside).
   * Nothing moves between the passes of one frame, so after the first the scene's
   * `matrixWorldAutoUpdate` is turned off, and put back when the frame is drawn. With a crowd out
   * that was the largest thing it added. False draws the old way, for measuring the difference
   * (`__debug.mobileTune({ passMatrices: 'every' })`).
   */
  matrixOnce = true;

  /**
   * The frame's one walk of the scene's matrices, made outright before the shadow pass (the performance pass's sixth
   * wave): the same walk at the same moment of the frame that the shadow pass's own `render` made (so the bodies' skips
   * and the skeleton-once rule are untouched), timed as `sceneWalk`, and the scene's own walk turned off for the rest of
   * the frame. With `matrixOnce` off nothing is done here and every pass walks as it always did.
   */
  private walkOnce(scene: THREE.Scene): void {
    // On WebGPU every body's bones go into the bone pool once a frame, after this walk and before any pass (pass 1, wave 4).
    if (GPU.webgpu && !this.matrixOnce) GPU.rt!.bones.frame(scene, true);
    if (!this.matrixOnce) return;
    perf.begin(SEC.sceneWalk);
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    perf.end(SEC.sceneWalk);
    scene.matrixWorldAutoUpdate = false;
    perf.begin(SEC.bones);
    if (GPU.webgpu) GPU.rt!.bones.frame(scene, false);
    perf.end(SEC.bones);
  }

  /** Whether the visible set was worked out for this very frame and for the building the camera is in (null = outside). */
  private setIsFor(view: Building | null): boolean {
    return this.visFresh && this.vis.result.valid && this.vis.result.inside === view;
  }

  /**
   * Whether the frame about to be drawn leaves the world out: the camera in the building `view` with none of its ways out in view, by
   * the visible set worked out for this very frame.
   */
  noWayOut(view: Building | null): boolean {
    return view !== null && this.setIsFor(view) && PORTAL_CULL.mode === 'rooms' && PORTAL_CULL.insideSkip && !this.vis.result.worldSeen;
  }

  /**
   * Whether no sky can be seen in the frame about to be drawn, asked before `render` by what is made for the sky alone: no way out in
   * view, and no window in any of the rooms that are (`roomWindows.ts`). The world is left out behind a window as behind a wall, and
   * what the window shows is the sky.
   */
  noSky(view: Building | null): boolean {
    return this.noWayOut(view) && !this.vis.windowSeen(view!);
  }

  /**
   * Draw the frame. `view` is the building the camera is in (null = outside); `buildings` are
   * the loaded portal buildings.
   */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, view: Building | null, buildings: Iterable<Building>): void {
    const r = this.renderer;
    const auto = scene.matrixWorldAutoUpdate;
    // The frame's visible set, read only when it was worked out for this very frame and this view.
    const vis = this.setIsFor(view) ? this.vis : null;
    // Inside with no exit reachable: no world pass, no shadow pass (sunlight reaches no pixel of a room,
    // and only world pixels read the cascades), and main skips the weather (commit 1b).
    const skipWorld = this.noWayOut(view);
    this.visFresh = false;
    const rooms = vis !== null && PORTAL_CULL.mode === 'rooms';
    const seenRooms = rooms && PORTAL_CULL.seenRooms;
    const narrow = rooms && PORTAL_CULL.exitNarrow;
    // What moves on its own, drawn in its own rooms' passes only (commit 2a): the game collected this
    // frame's records and hid the unseen before the frame; each pass below chooses from the rest.
    const routes = rooms && cullOn('actorRoutes') && this.actors.active ? this.actors : null;
    this.worldSkipped = skipWorld;
    this.roomMeshes = 0;
    this.furnitureShown = 0;
    this.narrowStats.tested = 0;
    this.narrowStats.hidden = 0;
    // Once a pass has taken the whole scene its matrices are fresh for the rest of the frame
    // (turned off inline at each such pass, so no closure is made per frame).
    // And so are the bones: every skeleton is worked out on its first draw of the frame and skipped on
    // every later one, in every pass and cascade, until the `finally` below closes the frame (commit 3b).
    beginSkeletonFrame();
    try {
      this.passes = 0;
      // (Nothing waits here but after a frame that threw between a building's restore and the pass that takes it.)
      this.dropDoorways();
      this.strays = 0;
      this.passLog.length = 0;
      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projView, THREE.WebGLCoordinateSystem, camera.reversedDepth);
      // On WebGPU the camera's change since the last frame is worked once, before anything draws its motion (pass 1, wave 5).
      if (GPU.webgpu) GPU.rt!.motion.frame(camera);
      // On WebGPU a look whose shape sliders moved in play is baked again in place before anything draws it (pass 1, wave 4).
      if (GPU.webgpu) GPU.rt!.morphBake.frame();
      // On WebGPU each region tier's render bundle is shown this frame while the view or the sun's shadow reach meets it.
      if (GPU.webgpu) GPU.rt!.bundles.frame(camera);
      // The frame an exit comes into view the shadows are drawn here, before the world pass, so nothing pops.
      if (skipWorld) {
        SHADOW_STRAYS.seen = 0;
        perf.count(CNT.cullSkips, 1);
        this.walkOnce(scene);
        // No shadow pass this frame: the cascades' holds are told (every cascade drawn whole once there is one again).
        this.shadowPassHooks?.after(false, false);
      } else {
        // Only what stands outdoors casts into the sun's shadows.
        routes?.route(ROUTE_PASS.shadows, null, null);
        // The scene's matrix walk, made here outright where the shadow pass's own `render` made it and timed on a line
        // of its own (`sceneWalk`), so the report's `shadows` is the shadow pass and nothing else.
        this.walkOnce(scene);
        this.renderShadows(scene, view);
      }
      // The rooms' pool's casting lamps (Map-maker II's wave of the rooms' lights): a pass of their own, whatever the sun's did.
      // Nothing at all in a session that builds no room shadow slot.
      if (this.roomShadows && this.roomShadows.casterList.length) this.renderRoomShadows(scene, routes);
      r.state.buffers.stencil.setClear(1);
      r.clear(true, true, true);
      this.setRef(1);

      if (view) {
        // Inside: the whole building fills the screen; the world only through its exits.
        routes?.route(ROUTE_PASS.building, view, null);
        this.roomMeshes += this.showInterior(view, true, seenRooms ? this.vis.seenOf(view) : null);
        this.renderRooms(scene, camera, view, routes !== null, seenRooms ? this.vis.seenOf(view) : null);
        if (this.matrixOnce) scene.matrixWorldAutoUpdate = false;
        this.showInterior(view, false);
        if (skipWorld) return;
        const exits = this.exitPortals(view, camera);
        if (!exits) return;
        this.drawPortals(this.exitList, exits, camera, 1, true);
        this.resetDepth(2, camera);
        this.setRef(2);
        // Hide, for this pass only, every ground chunk, far tile and placed object whose sphere misses the
        // frustum through the exits' rectangle; the shadows were drawn already and the projection is untouched.
        if (narrow && this.vis.result.worldSeen) this.narrowing.hide(this.vis.result.exitRect, projView);
        // What stands outdoors, and of that only what the exits' rectangle can show.
        if (routes) routes.route(ROUTE_PASS.world, null, this.vis.result.worldSeen && exitFrustum(this.vis.result.exitRect, projView, this.routeFrustum) ? this.routeFrustum : null);
        try {
          this.renderLayer(scene, camera, 0);
        } finally {
          this.narrowing.restore();
        }
        return;
      }

      // Outside: the world, then each nearby building's interior through its doors.
      routes?.route(ROUTE_PASS.world, null, null);
      this.renderLayer(scene, camera, 0);
      if (this.matrixOnce) scene.matrixWorldAutoUpdate = false;
      const n = this.selectNear(camera, buildings);
      for (let i = 0; i < n; i++) {
        const b = this.near[i] as Building;
        // No room of it can be seen through any door on screen: nothing to draw (commit 1c).
        if (seenRooms && !this.vis.anySeen(b)) continue;
        const doors = this.exitPortals(b, camera);
        if (!doors) continue;
        this.drawPortals(this.exitList, doors, camera, 1, true);
        this.resetDepth(2, camera);
        this.setRef(2);
        // What stands in this building's rooms, and nothing else.
        routes?.route(ROUTE_PASS.building, b, null);
        this.roomMeshes += this.showInterior(b, true, seenRooms ? this.vis.seenOf(b) : null);
        this.renderRooms(scene, camera, b, routes !== null, seenRooms ? this.vis.seenOf(b) : null);
        this.showInterior(b, false);
        this.setRef(1);
        this.drawPortals(this.exitList, doors, camera, 1, false, true);
      }
      // The last building's restore, which no other building's openings came to take along.
      if (GPU.webgpu) this.passDoorways(camera);
    } finally {
      scene.matrixWorldAutoUpdate = auto;
      endSkeletonFrame();
      // Every routed thing back as the frame left it; what no view pass drew stays hidden through the effects.
      routes?.endPasses();
      perf.count(CNT.cullRooms, this.roomMeshes);
      perf.count(CNT.cullNarrowed, this.narrowStats.hidden);
      perf.count(CNT.furnitureShown, this.furnitureShown);
      if (routes) {
        const st = routes.stats;
        perf.count(CNT.routeRecords, st.records);
        perf.count(CNT.routeHidden, st.hidden);
        perf.count(CNT.routeUndrawn, st.undrawn);
      }
    }
  }
}
