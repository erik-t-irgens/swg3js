// The third of the port's four private patches of three (the GPU port's step 3, items 8 and 9; `patchTable.ts`): the
// spike's warm-up (`A:\swg3js\webgpu\tree\src\spike\webgpu\q2Materials.ts`, commit 52106df), made the game's own
// compile on WebGPU, and only where `patchApplies` says three is the revision it was written for.
//
// The game compiles through `renderer.compile` (a pass's layers on the camera, its target bound, its own scene as the
// target scene; `World.compileFor`, `compileOne`), and on WebGPU both `compile` and `compileAsync` hand over to `compile`
// here (`RT_HOOKS.compile`). Three's own `compileAsync` would serve for the scene's pass but misses the shadow passes
// altogether (three 0.187 draws no shadow map while precompiling), and with the shadow material as the scene's override
// it forgets the adjustments three makes to it for each caster (its side, its cut, its colour and position nodes), so it
// would build the wrong program. So, as the spike did:
//  1. **list** what a pass would draw by three's own walk: `compileAsync`'s synchronous half, with `_createObjectPipeline`
//     swapped for a list for that one turn, each item with its render context, its source material and the shadow
//     override's adjustments as they stood for it. Synchronous: the camera's layers, the target and the scene are read as
//     the caller set them. The scene's pass for the objects handed over (each forced visible and unculled for the walk, as
//     WebGL's compile takes every material whatever its object's visibility, the game's tiers being hidden until their
//     programs exist), and where the pass sees the sun's layer, each of the sun's cascades with its shadow material as
//     the override and its map as the target, casters alone, one render deep, as the maps are drawn (from inside the pass
//     that reads them): three keeps the render objects of each depth apart;
//  2. **build** each item on the warm-up's own clock (a slice of the main thread a turn, a message's breath between, never a
//     frame's): its render object, node graph, geometry, nodes and bindings made synchronously, its pipeline
//     asynchronously (`createRenderPipelineAsync`), only so many at once (`WARM_TUNE`). A frame that draws an item
//     before its pipeline lands finds the pipeline in three's cache, not ready, and skips the draw: no frame waits on a
//     pipeline. What three finds standing already, its render object there and not out of date, is stepped over.
//
// **One clock, whoever asks.** A set of objects to be made ready is handed over whole (`handOver`, `World.gpuReady`) and
// listed here one object at a time, so the listing spends the clock as the building does and the warm-up is never on the
// main thread longer than its slice and one piece of work, however many ask and however much each brings: a slice holds only
// while one clock counts everybody's work. What waits stands in lines (`WarmLine`, one more for the compiles called for
// outright, one for a sweep and one for what it left): what is wanted now and a building's rooms and doors are taken in turn, an
// object or an item each, the scenery filling in goes on only when neither has anything left, and a sweep, whose old picture is
// drawn all the while, after that, its rest last. Behind a loading screen each call and each object keeps a slice of its own:
// nothing drawn waits for the thread there, and a pause would only let one more loading frame in.
//
// **A sweep in play that replaces what stands** (`sweep`: the Effects switch, a chain made again, a quality tier). The old
// picture is drawn until the new one can be, so the sweep makes ready what the first frame of the new one needs and no more:
// each object that can be drawn from where the camera stands, whole, and of all the rest every program that differs, once.
// The rest have their own buffers made behind the new picture (`sweepRest`), and one a frame meets before its turn costs
// that frame its buffers and never a program. The sun's cascades are listed only where their maps or their materials are not
// the ones the casters last stood for: a picture drawn into another target leaves every caster's shadow as it was.
//
// **What is skipped as a look-alike, and where.** Behind a loading screen an item whose program the same burst has built is
// skipped (one material on many objects) and its own buffers and bindings are made at its first draw, behind the screen; so
// is one of a sweep's rest while the sweep is on. Never a keeper, which is there to hold that program (`keeperLike`,
// `src/world/letGo.ts`). Otherwise nothing is in play: a skipped object's buffers would be made inside the frame that first
// draws it.
//
// Each call answers once its own items are built and their pipelines have landed, whoever asked for them; `compiled()`
// answers once everything handed over so far has. Behind a loading screen, which has to open, a pipeline is waited for no
// longer than `WARM_TUNE.landMs` and then counted lost; in play it is waited for until the card's driver has made it. Every
// loading screen's sweep waits on `compiled()` (`World.sweepBatches`), and anything made ready in play waits on its own
// handover.
//
// With the switch off (`WARM_PATCH.on`, `gpu({ patches: { warm: false } })`, `localStorage['swg.gpu.patch.warm'] = '0'`
// at load) the same calls go to three's own `compileAsync` over the same objects, waited for the same way: no shadow
// pass is warmed.
//
// The pipelines three makes are counted here too, by whether a draw made one synchronously (the main thread waited for
// it) or one was asked for ahead, and whether a loading screen was up: `__debug.gpu()`'s pipelines made in play.

import * as THREE from 'three';
import { withTargetDepth } from './warmDepth.ts';
import { pooledFor, pooledWith } from './bonePool.ts';
import { ROOMS_LAYER } from './drawKinds.ts';
import type { SweepList, WarmLine } from '../gpuSwitch.ts';
import type { RoundPass } from './lampRound.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const WARM_PATCH = { on: true, applied: false, why: '' as string };

/**
 * While on, a compile's items are built there and then, in the caller's task, each pipeline still asked for asynchronously
 * (pass 1, wave 4's fixer, `World.gpuMadeNow`): what a jump's world swap makes inside the closed tunnel is built before the
 * next frame meets it, so that frame finds each pipeline asked for and skips what has not landed (the tunnel hides it),
 * where on the warm-up's own clock the frame came first and built it.
 */
export const WARM_NOW = { on: false, calls: 0, items: 0, ms: 0, longestMs: 0 };

/**
 * The warm-up's own numbers (ours): the main thread's slice a turn behind a screen, in play, and in play while a sweep has
 * its notice up (a node graph built synchronously costs a few milliseconds); the pipelines in flight at once behind a screen, in
 * play, and in play while the last to land took longer than `newMs`; how long a pipeline is waited for behind a loading screen
 * before it is counted lost; and how many objects of a sweep are listed in one walk of three's.
 *
 * The numbers in flight in play are for the picture that is being drawn. A program the card's driver has kept from another day
 * lands in a fifth of a second and eight at once keep it busy. One it has never seen takes it a second and more, it makes those
 * one after another however many are asked for, and a frame that wants the driver meanwhile stands behind all of them: the time
 * they take in all is the same at 2 as at 32, the longest the picture stood still 0.4 s at 2, 1.4 s at 4, 3.9 s at 8 and up to 37 s at 32.
 */
export const WARM_TUNE = { sliceMs: 8, sliceInPlayMs: 3, sliceSweepMs: 8, inFlight: 32, inFlightInPlay: 8, inFlightNew: 2, newMs: 1000, landMs: 30000, sweepWalk: 16 };

/** The walks made with the target's own depth and stencil (step 6), in a module of their own (`warmDepth.ts`). */
export { WARM_DEPTH, withTargetDepth } from './warmDepth.ts';

/** What it has done: items listed and built, stood over, duplicates skipped, pipelines asked for, its time, and what three made by itself. */
export const WARM_STATS = {
  calls: 0,
  listed: 0,
  shadowListed: 0,
  built: 0,
  /** Items whose render object three found standing, nothing of it out of date: only their pipeline asked after. */
  stood: 0,
  same: 0,
  pipelinesAsked: 0,
  pipelinesLanded: 0,
  pipelinesLost: 0,
  listMs: 0,
  buildMs: 0,
  longestItemMs: 0,
  /** Pipelines made synchronously by a draw (the main thread waited), behind a screen and in play. */
  drawMadeBehind: 0,
  drawMadeInPlay: 0,
  /** Of those made in play, the ones for an object the warm-up had listed (its pipeline came out other than the draw's). */
  drawInPlayOfWarmed: 0,
  /** Pipelines asked for asynchronously (by this warm-up or three's own compileAsync), behind a screen and in play. */
  asyncBehind: 0,
  asyncInPlay: 0,
  /** Labels of the last few pipelines a draw made in play. */
  lastInPlay: [] as string[],
  /** Flora stand-ins built as the batches draw, receiving the sun's shadow (`holdOut`). */
  floraReceive: 0,
  /** Flora stand-ins listed for the sun's cascades too, casting as the batches cast (`holdOut`). */
  floraCast: 0,
  /**
   * Pipelines made for a console self-test's own objects (`userData.swgSelfTest`), counted here and never as made in play:
   * the self-tests draw materials of their own on a stage of their own, and a walk's count must not read their draws.
   */
  selfTestMade: 0,
  errors: 0,
  lastError: '',
};

/**
 * Each material's own landing: the promise of the pipelines this warm-up last asked for it, held past `WARM_TUNE.landMs`, so a
 * caller can tell a pipeline that has landed from one only counted lost behind a loading screen. A call's answer is no such
 * signal there: it comes at the timer whatever stands, and one asked again after that finds the pipeline in three's cache, still
 * compiling, with no promise to wait for (three's `Pipelines.getForRender`), and answers at once. A look's bake kit waits on its
 * passes' landings (`lookBake.ts`), as the look bodies wait on their own programs'. Never read in a frame.
 */
const LANDING = new WeakMap<object, Promise<void>>();

/** A material's pipelines' own promise noted as asked (the warm-up's `handle`, its one caller). */
function noteLanding(material: object, p: Promise<unknown>): void {
  const was = LANDING.get(material);
  const mine = p.then(
    () => undefined,
    () => undefined,
  );
  LANDING.set(material, was ? Promise.all([was, mine]).then(() => undefined) : mine);
}

/** When the pipelines this warm-up asked for a material have landed, or null where it asked none (three's own compile's path). */
export function landingOf(material: object): Promise<void> | null {
  return LANDING.get(material) ?? null;
}

/** The adjustments three makes to the shadow material for each caster (`Renderer.renderObject`). */
const TWEAKS = ['side', 'alphaTest', 'alphaMap', 'displacementMap', 'displacementScale', 'displacementBias', 'transparent', 'colorNode', 'depthNode', 'positionNode'] as const;

/**
 * The lines the warm-up's work stands in: the three a set is handed over in; `outright`, every compile called for with no line of
 * its own, which goes when nothing waits in `now`; `sweep`, a sweep in play, after all of those, since the old picture is drawn
 * the whole of it and it may wait minutes for the driver; and `behind`, what the last sweep left, after everything.
 */
type Line = WarmLine | 'outright' | 'sweep' | 'behind';

/** One call's work: how much of it is still out, and its answer. */
interface Job {
  /** Items to build, pipeline batches not landed, and one for as long as the call may still list more. */
  left: number;
  resolve: () => void;
}

/** One call's place in its line: the objects still to list, and the items of the ones listed last still to build. */
interface Handover {
  job: Job;
  line: Line;
  objects: readonly THREE.Object3D[];
  objectAt: number;
  items: Item[];
  itemAt: number;
  /** Lists some objects: their passes compiled through `compile`, whose items come here. */
  list: SweepList;
  /** How many of its objects are listed at a time, and where in `objects` the ones listed last begin. */
  batch: number;
  listedFrom: number;
  /** Told of each object let go unbuilt (`letGo`). */
  dropped: ((o: THREE.Object3D) => void) | null;
  /**
   * The objects handed over that stood in no scene: any other that stands in none when its turn comes was taken down as it
   * waited, and is let go. Null where nothing is let go: what is wanted now moves from hand to hand, and what is compiled
   * outright is its caller's own.
   */
  loose: Set<THREE.Object3D> | null;
  /** Whether its listings take the sun's cascades with the picture. */
  sun: boolean;
  /** The programs its sweep has met so far, and whether an item whose program is among them is left for later. */
  programs: Set<string> | null;
  oncePerProgram: boolean;
}

/** A call as most are: its objects listed one at a time, the sun's cascades with the picture, everything of it built whole. */
const USUAL_CALL: Omit<Handover, 'job' | 'line' | 'objects' | 'items'> = { objectAt: 0, itemAt: 0, list: () => undefined, batch: 1, listedFrom: 0, dropped: null, loose: null, sun: true, programs: null, oncePerProgram: false };

interface Item {
  a: Any[];
  ctx: Any;
  tweak: Any[] | null;
  /** The material's side as the walk drew it: three draws a blended two-sided thing twice, back then front (`renderObject`). */
  side: number;
  src: Any;
  scene: Any;
  /**
   * The target bound while the walk listed it (step 6's fixer): put back for its build, which runs later on the warm-up's
   * own clock, as three's own precompile puts back the target each of its items was queued under. A pipeline for the canvas
   * keys its sample count on the renderer's current target (`currentSamples`), so built under another target it was a
   * pipeline no draw used.
   */
  rt: Any;
  /**
   * The render context's own targets as the walk listed it (pass 1, wave 6's prover): three gives every target of one
   * attachment state one render context (`RenderContexts.get` keys a target by its count and its first texture's format,
   * type, depth and stencil alone) and sets its `textures` at each render's start, while a pipeline is made for every output's
   * format read off them. So the two smoothing histories (a red and a red-green second output) share one context, and the
   * upscaled resolve built later on the warm-up's clock read the full history's textures, the last drawn: a pipeline no draw
   * used, and the first Upscaled draw built its own. Put back for the build, as the target is.
   */
  tex: Any;
  depthTex: Any;
  job: Job;
}

export interface WarmDeps {
  /** The shadow nodes of the sun's cascades as they stand (three's `CSMShadowNode._shadowNodes`), or none. */
  shadowNodes(): Any[];
  /** What the rooms' lamps draw their shadows with, null while none may have one (`lampRound.ts`). */
  lampRound(): RoundPass | null;
  /** Whether a loading screen is up now (pipelines a draw makes then are not "in play"). */
  loading(): boolean;
}

export interface Warm {
  /** The game's compile on WebGPU: lists now, builds on its own clock; answers when this call's items are built and landed. */
  compile(root: THREE.Object3D, camera: THREE.Camera, targetScene: THREE.Scene | null): Promise<void>;
  /**
   * A set of objects to be made ready, listed and built on the warm-up's own clock in the line it is given: `list` is called
   * once an object, when its turn comes, and compiles its passes (`compile`). Answers when every one of them is built and
   * landed. An object of the rooms' or the street's that stood in a scene when it was handed over and stands in none when its
   * turn comes was taken down as it waited, and is not built: three would keep its buffers for good.
   */
  handOver(objects: readonly THREE.Object3D[], line: WarmLine, list: (o: THREE.Object3D) => void, dropped?: ((o: THREE.Object3D) => void) | null): Promise<void>;
  /**
   * A sweep in play that replaces what stands: `whole` made ready each with its own buffers, and of `others` every program that
   * differs, once. Answers when all of it is built and landed. What the sweep before left behind is let go: this one says anew.
   */
  sweep(whole: readonly THREE.Object3D[], others: readonly THREE.Object3D[], list: SweepList): Promise<void>;
  /** What the last sweep left without buffers of its own, made ready behind everything else that waits. */
  sweepRest(objects: readonly THREE.Object3D[], list: SweepList): void;
  /** A loading screen's sweep of the whole scene is over: the casters stand for the sun's maps as they are now. */
  sunSwept(): void;
  /** A world going: what waits in the rooms' and the street's lines and behind them is let go unbuilt, its owners told and its callers answered. */
  letGo(): void;
  /** Answers once everything handed over so far is built and every pipeline asked for has landed. */
  compiled(): Promise<void>;
  /** The count of calls made so far, to wait for the calls made after it (`since`). */
  mark(): number;
  /** Answers once every call made after `mark` is answered. */
  since(mark: number): Promise<void>;
  /** What waits, items listed and not yet built and objects not yet listed together, and pipeline batches in flight. */
  pending(): { items: number; inFlight: number };
  /** The same two as numbers (the landing log reads them in a frame). */
  pendingItems(): number;
  inFlightNow(): number;
  /** The material names of what waits, line by line, into `out` (existing strings); answers how many. */
  queuedNames(out: string[]): number;
}

/** A macrotask's breath: a message to itself, which a hidden tab never throttles (a timer would wait a second there). */
const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel();
const waiting: (() => void)[] = [];
if (channel) channel.port1.onmessage = () => waiting.shift()?.();
const breath = (): Promise<void> =>
  new Promise((r) => {
    if (!channel) {
      setTimeout(r, 0);
      return;
    }
    waiting.push(r);
    channel.port2.postMessage(0);
  });

export function installWarm(renderer: Any, nativeCompileAsync: (scene: Any, camera: Any, target?: Any) => Promise<unknown>, deps: WarmDeps): Warm {
  const r = renderer;
  /** Objects the warm-up has listed, for the console's word on a pipeline a draw made in play, and how it last built one. */
  const builtFor = new WeakSet<object>();
  const builtHow = new WeakMap<object, string>();
  /**
   * A render object's context, pass, side, scene, layers and lights, as words (the console's, on a pipeline made in play), and
   * the key three made it under, as three keeps it: worked out again it is a walk of the material's every field, for each item.
   */
  const howOf = (ro: Any): string => `ctx ${ro?.context?.id} pass ${ro?.passId ?? '-'} side ${ro?.material?.side} scene ${ro?.scene?.id} layers ${ro?.camera?.layers?.mask} lights ${ro?.lightsNode?.getCacheKey?.() ?? '?'} key ${ro?.initialCacheKey ?? '?'}`;
  // ---- counting every pipeline three makes, by who asked ------------------------------------------------------------------
  // A wrap of three's private `WebGPUBackend.createRenderPipeline` (whose second argument says a draw made it, null, or a
  // precompile, a list): the patch's own, so only where the patch applied (`patchApplies`: three is the revision it was
  // written for, the method is there). Elsewhere the counts stay at nought and the report says the patch did not apply.
  const be = r.backend;
  if (WARM_PATCH.applied) {
    const createRenderPipeline = be.createRenderPipeline.bind(be);
    be.createRenderPipeline = (ro: Any, promises: Any) => {
      // A self-test's own (`selfTestMade`): counted apart, in no other count.
      if (ro?.object?.userData?.swgSelfTest === true) {
        WARM_STATS.selfTestMade++;
        return createRenderPipeline(ro, promises);
      }
      const behind = deps.loading();
      if (promises === null || promises === undefined) {
        if (behind) WARM_STATS.drawMadeBehind++;
        else {
          WARM_STATS.drawMadeInPlay++;
          const m = ro?.material;
          // Whether the warm-up had been handed this object at all: the console's clue to what is not warmed.
          const was = !!ro?.object && builtFor.has(ro.object);
          if (was) WARM_STATS.drawInPlayOfWarmed++;
          // What it was drawn as either way (its pass, scene, lights and key), so a body never handed over says which pass
          // met it unwarmed: a clone of a look the warm-up built drawn where its prototype was not, or keyed otherwise.
          const warmed = was ? `warmed as ${builtHow.get(ro.object) ?? '?'}, drawn as ${howOf(ro)}` : `never warmed, drawn as ${howOf(ro)}`;
          // Pass 3, wave 2 (its fixer): an unnamed mesh made in play says what it is by its geometry and what it hangs under
          // (three parents up), ahead of the words above so the bound below never cuts them. Only where a draw built a pipeline.
          const o = ro?.object;
          let up = '';
          for (let p = o?.parent, n = 0; p && n < 3; p = p.parent, n++) up += ` < ${p.name || p.type}#${p.id}`;
          const name = `${m?.isShadowPassMaterial ? 'shadow of ' : ''}${m?.name || m?.type || '?'}#${m?.id ?? '?'} on ${o?.name || o?.type || '?'}#${o?.id ?? '?'} ${o?.geometry?.type ?? '-'}${up || ' (not in the scene)'} (${warmed})`;
          WARM_STATS.lastInPlay.push(name.slice(0, 320));
          if (WARM_STATS.lastInPlay.length > 12) WARM_STATS.lastInPlay.shift();
        }
      } else if (behind) WARM_STATS.asyncBehind++;
      else WARM_STATS.asyncInPlay++;
      return createRenderPipeline(ro, promises);
    };
  }

  // ---- the work: what waits in its lines, listed and built on one clock ---------------------------------------------------
  const lines: Record<Line, Handover[]> = { now: [], outright: [], rooms: [], street: [], sweep: [], behind: [] };
  /** Whether the rooms' line had the last turn, where it and what is wanted now both had work. */
  let roomsHad = false;
  /** What waits in them: the items listed and not yet built, and the objects handed over and not yet listed. */
  let left = 0;
  /** The call an object of which is being listed now: what `compile` lists meanwhile is that call's. */
  let into: Handover | null = null;
  let running = false;
  /** Pipeline batches asked for and not landed, whether the last to land was one the card's driver had never seen, and whether as many are out as may be. */
  let inFlight = 0;
  let newToDriver = false;
  const full = (): boolean => inFlight >= (deps.loading() ? WARM_TUNE.inFlight : newToDriver ? WARM_TUNE.inFlightNew : WARM_TUNE.inFlightInPlay);
  /** The loop's wait while as many are out as may be: for the next to land, however long that is, and not a message at a time. */
  let wake: (() => void) | null = null;
  const nextLanding = (): Promise<void> => new Promise((res) => (wake = res));
  const noLongerOut = (): void => {
    inFlight--;
    wake?.();
    wake = null;
  };
  /** Calls made, and the ones not yet answered by their count. */
  let calls = 0;
  const open = new Map<number, Promise<void>>();
  const idleWaiters: (() => void)[] = [];
  /** What this burst has built already behind a screen, by what decides its program: built once however many objects share it. */
  const seen = new Set<string>();
  /** Sweeps under way (`sweep`), their notice up: the slice in play is the longer one. */
  let sweeps = 0;
  /** Each pipeline asked for and not landed, with its landing: an item that finds its pipeline so waits for it as its asker does. */
  const flying = new Map<object, Promise<void>>();

  /**
   * The warm-up's one clock. The first piece of its work in a turn of the main thread opens a slice, whoever handed it over,
   * and posts the message that ends it: until that comes round the turn is the same turn, and what a second caller brings
   * is charged to the slice the first one opened. Behind a loading screen a call and each object it hands over opens a slice
   * of its own until something makes the loop wait (`waited`), as nothing drawn waits for the thread there.
   */
  let sliceFrom = 0;
  let turnOver: Promise<void> | null = null;
  let waited = false;
  const endTurn = (): void => {
    turnOver = null;
  };
  const openSlice = (): void => {
    if (turnOver === null) turnOver = breath().then(endTurn);
    else if (waited || !deps.loading()) return;
    sliceFrom = performance.now();
  };
  const spent = (): boolean => performance.now() - sliceFrom > (deps.loading() ? WARM_TUNE.sliceMs : sweeps > 0 ? WARM_TUNE.sliceSweepMs : WARM_TUNE.sliceInPlayMs);
  /** The render id the builds take between two pauses (below nought: three's own are its render calls' counts, never negative). */
  let buildRenderId = 0;
  /**
   * What the builds and the listings read once for as long as nothing but the warm-up runs, read afresh: the lights in each
   * scene (`gathered`), and by a render id of its own what three works out once a render. Called where a turn has gone by or a
   * caller has come in.
   */
  const readAfresh = (): void => {
    gathered.clear();
    buildRenderId--;
  };

  const keyOf = (it: Item): string => {
    // The scene and its lights are in it: one object warmed for the world's pass and a room's in one burst is two
    // pipelines (each pass draws through a scene of its own with its own lights, `passScenes.ts`), and keyed without
    // them the room's was taken for the world's and never built.
    const [object, material, scene, , lightsNode, , , passId] = it.a;
    const g = object.geometry;
    // Three keys a program on its morph targets' own attributes (`getGeometryCacheKey`), so a morphed geometry is its own.
    const morph = (g?.morphAttributes?.position?.length ?? 0) > 0 ? `m${g.id}` : '0';
    // Each attribute's size and normalisation (three's `getGeometryCacheKey`) and the array it is read from (the pipeline's
    // vertex layout, `getVertexBufferLayoutCacheKey`), as three keys them (step 6's fixer: by its names alone, two objects
    // whose pipelines differ were taken for one and the second never built).
    const attrs = g ? Object.keys(g.attributes).sort().map((n) => { const a = g.attributes[n]; return `${n}${a.itemSize}${a.normalized ? 'n' : ''}${a.isInterleavedBufferAttribute ? 'i' : ''}${a.array?.constructor?.name ?? ''}`; }).join(',') : '';
    const kind = `${object.isInstancedMesh ? 'I' : ''}${object.isSkinnedMesh ? 'S' : ''}${object.isBatchedMesh ? 'B' : ''}${object.isPoints ? 'P' : ''}${object.isLine ? 'L' : ''}${object.isSprite ? 'Sp' : ''}`;
    // And the rest of what three keys a render object or a pipeline on beside its material: whether it receives shadows
    // (`getMaterialCacheKey`, `getDynamicCacheKey`), its bones' count, a batch's or a counted mesh's own, and a mirrored
    // mesh's winding (`getRenderCacheKey`'s `frontFaceCW`, read off its world matrix as the walk listed it).
    const own = object.isBatchedMesh ? `b${object._matricesTexture?.uuid ?? ''}` : !object.isInstancedMesh && object.count > 1 ? `c${object.uuid}` : '';
    const cw = object.isMesh && object.matrixWorld.determinantAffine() < 0 ? 'cw' : '';
    // A body skinned from the bone pool (pass 1, wave 4) is keyed "pooled" by three, whatever its bones (`patchBones.ts`), its
    // material as this item builds it (a shadow item's position node and displacement map are its tweaks).
    const pooled = object.skeleton && (it.tweak ? pooledWith(object, it.tweak[3], it.tweak[9]) : pooledFor(object, material));
    const more = `${object.receiveShadow ? 'r' : ''}${cw}${object.skeleton ? (pooled ? 'kpool' : `k${object.skeleton.bones.length}`) : ''}${own}`;
    const tw = it.tweak ? `${it.tweak[0]}|${it.tweak[1]}|${it.tweak[2] ? 1 : 0}|${it.tweak[6] ? 1 : 0}|${it.tweak[7]?.id ?? '-'}|${it.tweak[9]?.id ?? '-'}` : '';
    return `${it.ctx?.id}:${scene?.id ?? '-'}:${lightsNode?.id ?? '-'}:${material.id}:${it.src?.id ?? '-'}:${it.side}:${passId ?? ''}:${kind}:${morph}:${attrs}:${more}:${tw}`;
  };

  /** Nothing waiting, nothing out and nothing under way. */
  const idle = (): boolean => left === 0 && inFlight === 0 && !running;

  const settleIdle = (): void => {
    if (!idle()) return;
    // A burst's duplicates are its own: three lets a pipeline go once nothing uses it (a world's objects disposed), so
    // what was built in an earlier burst may be gone, and is built again when it is next listed.
    seen.clear();
    // Nor is a scene that may go held by what was last read off it.
    gathered.clear();
    while (idleWaiters.length) idleWaiters.shift()!();
  };

  /** One piece of a call's work done (an item handled, a batch of its pipelines landed, its last object listed). */
  const done = (job: Job): void => {
    if (--job.left <= 0) job.resolve();
  };

  /** What went wrong with one piece of work, kept for the console: the rest goes on. */
  const failed = (err: unknown): void => {
    WARM_STATS.errors++;
    WARM_STATS.lastError = String((err as Error)?.message ?? err).slice(0, 300);
  };

  /**
   * Waits for an item's pipeline. In play until it has landed, however long the card's driver takes (a program it has never
   * seen can take it many seconds): its place in flight is its own till then, so what the driver has waiting never grows past
   * what may be out (`full`), and nobody is told that something can be drawn which cannot. Behind a loading screen bounded: the
   * screen has to open, so one not answered in `landMs` is counted lost and waited for no longer.
   */
  const land = (promises: Promise<unknown>[], pipeline: Any, job: Job): void => {
    WARM_STATS.pipelinesAsked += promises.length;
    inFlight++;
    const askedAt = performance.now();
    job.left++;
    let landed = (): void => undefined;
    if (pipeline) flying.set(pipeline, new Promise<void>((res) => (landed = res)));
    let over = false;
    const finish = (lost: boolean): void => {
      if (over) return;
      over = true;
      noLongerOut();
      if (lost) WARM_STATS.pipelinesLost += promises.length;
      else {
        WARM_STATS.pipelinesLanded += promises.length;
        newToDriver = performance.now() - askedAt > WARM_TUNE.newMs;
      }
      flying.delete(pipeline);
      landed();
      done(job);
      settleIdle();
    };
    let timer: ReturnType<typeof setTimeout>;
    const late = (): void => {
      if (deps.loading()) finish(true);
      else timer = setTimeout(late, WARM_TUNE.landMs);
    };
    timer = setTimeout(late, WARM_TUNE.landMs);
    void Promise.all(promises).then(
      () => {
        clearTimeout(timer);
        finish(false);
      },
      () => {
        clearTimeout(timer);
        finish(false);
      },
    );
  };

  /** One item built, the promises of what pipeline it asked for into `promises`: answers its pipeline, landed or not. */
  const buildOne = (it: Item, promises: Promise<unknown>[]): Any => {
    const [object, material, scene, camera, lightsNode, grp, clip, passId] = it.a;
    const before = it.tweak ? TWEAKS.map((k) => material[k]) : null;
    // The alpha test goes in under its setter's own field (three does the same, so the material's version does not move).
    const put = (k: string, v: Any) => (k === 'alphaTest' && '_alphaTest' in material ? (material._alphaTest = v) : (material[k] = v));
    if (it.tweak) TWEAKS.forEach((k, i) => put(k, it.tweak![i]));
    // The side the walk drew it with (a blended two-sided thing's back and front passes), as three's own precompile does.
    const side = material.side;
    material.side = it.side;
    const source = r._currentSourceMaterial;
    const ctx = r._currentRenderContext;
    const sceneOverride = it.scene ? it.scene.overrideMaterial : null;
    // The target the walk listed it under (step 6's fixer), as three's own precompile puts it back for each item.
    const target = r._renderTarget;
    r._renderTarget = it.rt;
    // And the renderer's multi-output node the walk listed it under (pass 1, wave 5: the motion output's on a scene target that
    // carries it, none elsewhere), which a build reads off the renderer itself: built under whatever node the warm-up's clock
    // found standing, a scene item between frames was built with no motion output and filed under the context that has one.
    const mrtKept = r.getMRT?.() ?? null;
    r.setMRT?.(it.ctx?.mrt ?? null);
    r._currentSourceMaterial = it.src ?? null;
    // Node builds take their shared bind groups from the current render context (three 0.187's precompile does the same).
    r._currentRenderContext = it.ctx;
    // And that context's targets as they stood at the listing (shared by every target of one attachment state: `Item.tex`).
    const ctxTex = it.ctx ? it.ctx.textures : null;
    const ctxDepth = it.ctx ? it.ctx.depthTexture : null;
    if (it.ctx) {
      it.ctx.textures = it.tex;
      it.ctx.depthTexture = it.depthTex;
    }
    // And the scene says which material is the override for as long as the object is built: three keeps a material's
    // program key by its version unless it is the scene's override, whose key it works out each time.
    if (it.tweak && it.scene) it.scene.overrideMaterial = material;
    // A render id of the warm-up's own. Three keeps a render object's environment key (the lights, the shadows, the
    // environment, the fog: `NodeManager.getCacheKey`) one a scene and lights per render id, and a render puts the id back to
    // what it was before it as it ends, so between frames the id stands at nought for good: built under that, everything reads
    // the key worked out the first time that scene and lights were ever keyed between frames, and gets the graph of the scene
    // as it stood then, while the draw keys the scene as it stands and builds its own. Three's own precompile takes a fresh id
    // the same way (`renderId ++`, put back after). One id serves every build until the scene may have moved (`readAfresh`):
    // the key, the nodes run once a render and the buffers objects share are then worked out once, not once an item; every
    // draw writes them again under its own render's id.
    const nodeFrame = r._nodes.nodeFrame ?? null;
    const renderId = nodeFrame !== null ? nodeFrame.renderId : 0;
    if (nodeFrame !== null) nodeFrame.renderId = buildRenderId;
    try {
      const ro = r._objects.get(object, material, scene, camera, lightsNode, it.ctx, clip, passId);
      ro.drawRange = object.geometry.drawRange;
      ro.group = grp;
      // Three hands back the render object it has where nothing of it is out of date (its lookup just asked), and one that has
      // its pipeline has all the rest, a build and a draw alike making it last. Its groups bind what stands now: a texture made
      // again in play is put in every group that held the old one as it is made (`swapTexture.ts`), and its draw sees to the rest.
      if (r._pipelines.get(ro).pipeline !== undefined) WARM_STATS.stood++;
      else {
        ro.getNodeBuilderState();
        builtHow.set(object, howOf(ro));
        r._geometries.updateForRender(ro);
        r._nodes.updateForRender(ro);
        r._bindings.updateForRender(ro);
        WARM_STATS.built++;
      }
      return r._pipelines.getForRender(ro, promises);
    } finally {
      if (nodeFrame !== null) nodeFrame.renderId = renderId;
      r.setMRT?.(mrtKept);
      r._renderTarget = target;
      material.side = side;
      if (before) TWEAKS.forEach((k, i) => put(k, before[i]));
      r._currentSourceMaterial = source;
      if (it.ctx) {
        it.ctx.textures = ctxTex;
        it.ctx.depthTexture = ctxDepth;
      }
      r._currentRenderContext = ctx;
      if (it.tweak && it.scene) it.scene.overrideMaterial = sceneOverride;
    }
  };

  /**
   * One item handled: built, its pipeline asked for. Not where its program has been met already and its own buffers can wait:
   * behind a screen in this burst (`seen`), and in play among what a sweep makes ready once a program (`Handover.programs`).
   * Everywhere else in play every object has its own made here: skipped, they were made inside the frame that first drew it.
   * A keeper (`keeperLike`, `letGo.ts`) is built always: it is the look-alike of what it stands for, and only its own render
   * object holds the pipeline once that has gone.
   */
  const handle = (it: Item, of: Handover | null): void => {
    const met = it.a[0]?.userData?.swgKeeper === true ? null : deps.loading() ? seen : (of?.programs ?? null);
    if (met !== null) {
      const key = keyOf(it);
      if (met.has(key) && (met === seen || of!.oncePerProgram)) {
        WARM_STATS.same++;
        done(it.job);
        return;
      }
      met.add(key);
    }
    const t = performance.now();
    const promises: Promise<unknown>[] = [];
    let pipeline: Any = null;
    try {
      pipeline = buildOne(it, promises) ?? null;
    } catch (err) {
      failed(err);
    }
    const ms = performance.now() - t;
    WARM_STATS.buildMs += ms;
    if (ms > WARM_STATS.longestItemMs) WARM_STATS.longestItemMs = ms;
    // its material's own landing, held past the timer below (`landingOf`)
    if (promises.length) {
      noteLanding(it.a[1], Promise.all(promises));
      land(promises, pipeline, it.job);
    } else {
      // Asked for already, by another call it may be, and not landed: nothing could be drawn of it yet, so this one waits too.
      const out = pipeline === null ? undefined : flying.get(pipeline);
      if (out !== undefined) {
        it.job.left++;
        void out.then(() => done(it.job));
      }
    }
    done(it.job);
  };

  /** Whose turn it is: what is wanted now and the rooms by turns, the street when neither waits, a sweep after it, and what a sweep left last. */
  const next = (): Handover => {
    const { now, outright, rooms, street, sweep, behind } = lines;
    const wanted = now[0] ?? outright[0];
    roomsHad = rooms.length > 0 && !(roomsHad && wanted !== undefined);
    return (roomsHad ? rooms[0] : wanted) ?? street[0] ?? sweep[0] ?? behind[0];
  };
  const workLeft = (): boolean => lines.now.length + lines.outright.length + lines.rooms.length + lines.street.length + lines.sweep.length + lines.behind.length > 0;

  /** An object of a call's let go unbuilt: its owner is told. */
  const drop = (h: Handover, o: THREE.Object3D): void => {
    try {
      h.dropped?.(o);
    } catch (err) {
      failed(err);
    }
  };

  /** Whether an object stands in a scene, under whatever it hangs: a building taken down whole keeps its parts under it. */
  const inScene = (o: THREE.Object3D): boolean => {
    let top = o;
    while (top.parent !== null) top = top.parent;
    return (top as Any).isScene === true;
  };

  /** Whether an object of a call's was taken down while it waited, and so let go (`Handover.loose`). */
  const takenDown = (h: Handover, o: THREE.Object3D): boolean => {
    if (h.loose === null || inScene(o) || h.loose.has(o)) return false;
    drop(h, o);
    return true;
  };

  /** The next objects of a call's listed, their items the call's next. */
  const listNext = (h: Handover): void => {
    const batch: THREE.Object3D[] = [];
    h.listedFrom = h.objectAt;
    while (h.objectAt < h.objects.length && batch.length < h.batch) {
      const o = h.objects[h.objectAt++];
      left--;
      if (!takenDown(h, o)) batch.push(o);
    }
    if (!batch.length) return;
    openSlice();
    // Behind a screen each object is a burst of its own until the loop has had to wait or a pipeline is out (`seen`).
    if (!waited && inFlight === 0) seen.clear();
    h.items.length = 0;
    h.itemAt = 0;
    into = h;
    try {
      h.list(batch);
    } catch (err) {
      failed(err);
    } finally {
      into = null;
      left += h.items.length;
    }
  };

  /** One piece of a call's work: its next item built, else its next object listed; and the call closed once it has neither. */
  const step = (h: Handover): void => {
    if (h.itemAt < h.items.length) {
      const it = h.items[h.itemAt];
      h.items[h.itemAt++] = null as unknown as Item;
      left--;
      if (takenDown(h, it.a[0])) done(it.job);
      else handle(it, h);
    } else listNext(h);
    if (h.itemAt < h.items.length || h.objectAt < h.objects.length) return;
    // It is the first of its line: `next` hands out no other, and nothing leaves a line but here and `letGo`.
    lines[h.line].shift();
    done(h.job);
  };

  /** The one loop that does the work, for every caller: a second one waiting for the slice's end could find it spent for ever. */
  const run = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      openSlice();
      readAfresh();
      while (workLeft()) {
        if (turnOver === null) openSlice();
        // Asked before a turn is given out, so a wait costs nobody theirs.
        if (full() || spent()) {
          waited = true;
          await (full() ? nextLanding() : turnOver);
          readAfresh();
        } else step(next());
      }
    } finally {
      running = false;
      waited = false;
      settleIdle();
    }
  };

  // ---- the listing ------------------------------------------------------------------------------------------------------
  /**
   * The lights standing in each scene a listing is made against, as three gathers them: by a walk of the whole scene at every
   * listing, of which one object takes four in the world's pass (its own and the sun's three cascades). Nothing but the
   * warm-up runs between two of its pauses, so one walk serves every listing between them: emptied, and so read afresh, where
   * a turn has gone by or a caller has come in.
   */
  const gathered = new Map<Any, Any[]>();
  const lightsIn = (scene: Any): Any[] => {
    const known = gathered.get(scene);
    if (known) return known;
    const lights: Any[] = [];
    THREE.Object3D.prototype.traverseVisible.call(scene, (o: Any) => {
      if (o.isLight) lights.push(o);
    });
    gathered.set(scene, lights);
    return lights;
  };
  /** Three's compile over a scene that answers its walk for lights (`traverseVisible`, all it asks of the scene so) with those kept. */
  const withLights = <T>(scene: Any, fn: () => T): T => {
    // Not a scene that walks some other way of its own, and not where a mesh shown for this listing alone may stand over a
    // light: the walk then meets what the kept one did not.
    if (!scene || shownOver || scene.traverseVisible !== THREE.Object3D.prototype.traverseVisible) return fn();
    const lights = lightsIn(scene);
    scene.traverseVisible = (cb: (o: Any) => void): void => {
      for (let i = 0; i < lights.length; i++) cb(lights[i]);
    };
    try {
      return fn();
    } finally {
      delete scene.traverseVisible;
    }
  };

  /** What the sun's shadow pass draws: casters alone (three's own render object function for it). */
  const casts = (o: Any): boolean => o?.castShadow === true;

  /**
   * One walk of three's own: what this pass would draw of `root` (a scene, or a stand-in holding the objects as children), each item a job's
   * to build; of them only what `drawn` says, where it is given.
   */
  const list = (root: Any, camera: Any, targetScene: Any, override: Any, shadow: boolean, out: Item[], job: Job, drawn: ((o: Any) => boolean) | null = null): void => {
    const sceneRef = root.isScene === true ? root : targetScene?.isScene === true ? targetScene : null;
    const prev = { override: sceneRef?.overrideMaterial ?? null, background: sceneRef?.background ?? null, create: r._createObjectPipeline };
    r._createObjectPipeline = function (this: Any, ...a: Any[]) {
      if (drawn !== null && !drawn(a[0])) return;
      builtFor.add(a[0]);
      const c = this._currentRenderContext;
      out.push({ a, ctx: c, tweak: override ? TWEAKS.map((k) => a[1][k]) : null, side: a[1].side, src: this._currentSourceMaterial, scene: sceneRef, rt: this._renderTarget ?? null, tex: c ? c.textures : null, depthTex: c ? c.depthTexture : null, job });
      job.left++;
    };
    if (override && sceneRef) {
      sceneRef.overrideMaterial = override;
      sceneRef.background = null;
    }
    // A shadow map is drawn from inside the render of the pass that reads it, one deeper than that pass, and three keeps a
    // render context, and so every render object in it, for each depth (`RenderContexts.get`): listed at the pass's own
    // depth, a caster's buffers were made for a context no draw is ever in and its first shadow draw made its own.
    if (shadow) r._callDepth++;
    let p: Promise<unknown> | null = null;
    try {
      // The synchronous half of three's own compile walks and lists; its own queue stays empty, so what it answers
      // settles with nothing more done.
      p = withLights(targetScene, () => withTargetDepth(r, () => nativeCompileAsync(root, camera, targetScene ?? null)));
    } finally {
      if (shadow) r._callDepth--;
      r._createObjectPipeline = prev.create;
      if (override && sceneRef) {
        sceneRef.overrideMaterial = prev.override;
        sceneRef.background = prev.background;
      }
    }
    void p?.catch(() => undefined);
  };

  /** The objects a compile is handed, as the drawables three would walk: a scene as it stands, else every drawable under the root. */
  const holder = new THREE.Object3D();
  holder.matrixWorldAutoUpdate = false;
  holder.matrixAutoUpdate = false;
  const drawables: Any[] = [];
  const kept: { o: Any; v: boolean; f: boolean }[] = [];
  /** Whether one of them was hidden and has something under it, which its showing shows too (`withLights`). */
  let shownOver = false;
  /** Every drawable under a root shown and unculled for a walk, each a child of a holder that is no parent of any. */
  const holdOut = (root: Any): Any => {
    drawables.length = 0;
    root.traverse((o: Any) => {
      if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.material) {
        // A flora stand-in is built for the region batches' and the chunks' plants, which receive the sun's shadow, and
        // three keys a WebGPU program on `receiveShadow` (`RenderObject.getCacheKey`; on WebGL it is a uniform): left at
        // three's false, every batch of a species first seen in play built its pipeline at its first draw. The stand-in is
        // the warm-up's alone (never shown, let go after), so it is told once, before its items are built.
        if (o.name === 'flora stand-in' && o.receiveShadow !== true) {
          o.receiveShadow = true;
          WARM_STATS.floraReceive++;
        }
        // And told to cast, so the sun's cascades list it too: the shadow pass lists casters alone (`list`), and a stand-in
        // left at three's `castShadow` false warmed no shadow pipeline for the batches that cast, each of which a species
        // first met in play then built at its first shadow draw (`shadow of ShadowMaterial ... on flora batch (never warmed)`).
        if (o.name === 'flora stand-in' && o.castShadow !== true) {
          o.castShadow = true;
          WARM_STATS.floraCast++;
        }
        drawables.push(o);
      }
    });
    kept.length = 0;
    for (const o of drawables) {
      kept.push({ o, v: o.visible, f: o.frustumCulled });
      if (!o.visible && o.children.length) shownOver = true;
      o.visible = true;
      o.frustumCulled = false;
    }
    (holder as Any).children = drawables;
    return holder;
  };
  const putBack = (): void => {
    for (const k of kept) {
      k.o.visible = k.v;
      k.o.frustumCulled = k.f;
    }
    kept.length = 0;
    shownOver = false;
    (holder as Any).children = [];
    drawables.length = 0;
  };

  /** A call's answer, filed by its count until it is answered. */
  const answer = (p: Promise<void>): Promise<void> => {
    const seq = ++calls;
    open.set(seq, p);
    void p.then(() => open.delete(seq));
    return p;
  };

  const compile = (root: THREE.Object3D, camera: THREE.Camera, targetScene: THREE.Scene | null): Promise<void> => {
    WARM_STATS.calls++;
    // An object handed over being listed: its items are that call's, and so is the answer. A compile called for outright
    // lists here, in its caller's turn (the camera, the target and the scene stand as it set them), and what it lists
    // stands in a line of its own.
    const of = into;
    if (of === null) {
      openSlice();
      readAfresh();
    }
    const t0 = performance.now();
    const isScene = (root as Any).isScene === true;
    // The game's own stand-in roots (`World.rootOf`) list their objects by `traverse` and hold no children of their own.
    const walkRoot = isScene ? root : holdOut(root);
    if (!WARM_PATCH.on || !WARM_PATCH.applied) {
      // Three's own compile over the same objects, waited for the same way: no shadow pass is warmed. Its walk is
      // synchronous (its items keep their objects), so what was shown for it is put back at once.
      let p: Promise<unknown>;
      try {
        p = withTargetDepth(r, () => nativeCompileAsync(walkRoot, camera, targetScene ?? null)).catch(() => undefined) as Promise<unknown>;
      } finally {
        if (!isScene) putBack();
        WARM_STATS.listMs += performance.now() - t0;
      }
      inFlight++;
      if (of) of.job.left++;
      const fin = (): void => {
        noLongerOut();
        if (of) done(of.job);
        settleIdle();
      };
      void p.then(fin, fin);
      const over = p.then(() => undefined);
      return of ? over : answer(over);
    }
    let resolve = (): void => undefined;
    const p = of ? null : new Promise<void>((res) => (resolve = res));
    const job: Job = of ? of.job : { left: 1, resolve: () => resolve() };
    const items: Item[] = of ? of.items : [];
    const from = items.length;
    /** How many of its first items are built as they are listed, below: nothing of them waits. */
    let early = 0;
    try {
      list(walkRoot, camera, targetScene, null, false, items, job);
      const sceneItems = items.length;
      WARM_STATS.listed += sceneItems - from;
      // The sun's cascades, where this pass sees the sun's layer and the shadows are on (and a sweep's, where they have moved).
      const shadowScene = targetScene ?? (isScene ? root : null);
      if (shadowScene && r.shadowMap?.enabled && camera.layers.test(SUN_LAYERS) && (of === null || of.sun)) {
        // Three makes a cascade's map only when it first builds a program lit by the sun: the first of this pass's items
        // built here until the maps stand, so the very first compile of a world lists its shadows too.
        const nodes = deps.shadowNodes();
        for (; early < items.length - from && early < 64 && nodes.some((sn) => sn && !sn.shadowMap); early++) handle(items[from + early], of);
        for (const sn of nodes) {
          if (!sn?.shadowMap || typeof sn.getShadowMaterial !== 'function') continue;
          const sc = sn.shadow?.camera;
          if (!sc) continue;
          const mask = sc.layers.mask;
          // As three draws the map: the shadow camera sees what the pass's camera sees where it has no layers of its own.
          if ((mask & 0xfffffffe) === 0) sc.layers.mask = camera.layers.mask;
          const target = r.getRenderTarget();
          const face = r.getActiveCubeFace();
          const mip = r.getActiveMipmapLevel();
          r.setRenderTarget(sn.shadowMap);
          try {
            list(walkRoot, sc, shadowScene, sn.getShadowMaterial(), true, items, job, casts);
          } finally {
            r.setRenderTarget(target, face, mip);
            sc.layers.mask = mask;
          }
        }
        WARM_STATS.shadowListed += items.length - sceneItems;
      }
      // The lamps' own shadows, where this pass is the rooms' and a lamp may have one: drawn before it, as deep as it, in a scene of their own.
      const round = !isScene && r.shadowMap?.enabled && camera.layers.test(ROOM_LAYERS) ? deps.lampRound() : null;
      if (round !== null) {
        const target = r.getRenderTarget();
        const face = r.getActiveCubeFace();
        const mip = r.getActiveMipmapLevel();
        if (round.first !== null) drawables.push(round.first);
        r.setRenderTarget(round.target);
        try {
          list(walkRoot, round.camera, round.scene, round.material, false, items, job, round.casts);
        } finally {
          r.setRenderTarget(target, face, mip);
          if (round.first !== null) drawables.pop();
        }
      }
    } finally {
      if (!isScene) putBack();
      WARM_STATS.listMs += performance.now() - t0;
    }
    if (early) items.splice(from, early);
    // An object handed over: what was listed waits in its own call, which answers its caller.
    if (p === null || (!items.length && !early)) return Promise.resolve();
    if (WARM_NOW.on) {
      WARM_NOW.calls++;
      WARM_NOW.items += early + items.length;
      for (const it of items) handle(it, null);
      done(job);
    } else if (items.length) {
      // It has listed all it will: no objects, and nothing to list them with.
      lines.outright.push({ ...USUAL_CALL, job, line: 'outright', objects: [], items });
      left += items.length;
      void run();
    } else done(job);
    return answer(p);
  };

  /** Some objects put in a line as one call, worked as `how` says: answers when the last of them is done with. */
  const enter = (objects: readonly THREE.Object3D[], line: Line, how: Partial<Handover>): Promise<void> => {
    if (!objects.length) return Promise.resolve();
    const loose = line === 'now' ? null : new Set<THREE.Object3D>();
    if (loose !== null) for (const o of objects) if (!inScene(o)) loose.add(o);
    const p = new Promise<void>((resolve) => {
      // The list is the call's own: a caller's may be taken apart while it waits.
      lines[line].push({ ...USUAL_CALL, ...how, job: { left: 1, resolve }, line, objects: objects.slice(), items: [], loose });
    });
    left += objects.length;
    void run();
    return p;
  };

  const handOver = (objects: readonly THREE.Object3D[], line: WarmLine, listOne: (o: THREE.Object3D) => void, dropped: ((o: THREE.Object3D) => void) | null = null): Promise<void> => {
    if (!objects.length) return Promise.resolve();
    return answer(enter(objects, line, { list: (one) => listOne(one[0]), dropped }));
  };

  // ---- a sweep in play that replaces what stands -------------------------------------------------------------------------
  /**
   * The sun as the casters' shadow draws hang on it, three a cascade: its map, its shadow material and its camera (three keys the
   * draws of each by its own lights). A map made at another size is the same map; nothing else of the picture moves any of them.
   */
  const sunNow = (): Any[] => {
    const out: Any[] = [];
    if (r.shadowMap?.enabled) for (const sn of deps.shadowNodes()) out.push(sn?.shadowMap ?? null, sn?.shadowMap ? (sn.getShadowMaterial?.() ?? null) : null, sn?.shadow?.camera ?? null);
    return out;
  };
  /**
   * The sun every caster of the scene was last made ready for. A sweep comes in rounds, each of what the ones before it have not
   * met, and only what it leaves behind makes the rest of the casters whole: so it is written when that is done, and until then
   * each round, and what is left, finds the sun moved.
   */
  let sunOf: Any[] = [];
  const sunMoved = (sun: Any[]): boolean => sun.length !== sunOf.length || sun.some((x, i) => x !== sunOf[i]);
  const inOneWalk = (): number => Math.max(1, WARM_TUNE.sweepWalk);
  /** How often what a sweep left behind was let go: a rest answered so is not done. */
  let restsLetGo = 0;
  const letRestGo = (): void => {
    restsLetGo++;
    letLineGo(lines.behind);
  };

  const sweep = (whole: readonly THREE.Object3D[], others: readonly THREE.Object3D[], listAll: SweepList): Promise<void> => {
    letRestGo();
    const how = { list: listAll, batch: inOneWalk(), sun: sunMoved(sunNow()), programs: new Set<string>() };
    sweeps++;
    const p = Promise.all([enter(whole, 'sweep', how), enter(others, 'sweep', { ...how, oncePerProgram: true })]).then(() => {
      sweeps--;
    });
    return answer(p);
  };

  const sweepRest = (objects: readonly THREE.Object3D[], listAll: SweepList): void => {
    const sun = sunNow();
    const at = restsLetGo;
    void enter(objects, 'behind', { list: listAll, batch: inOneWalk(), sun: sunMoved(sun) }).then(() => {
      if (at === restsLetGo) sunOf = sun;
    });
  };

  const sunSwept = (): void => {
    sunOf = sunNow();
  };

  /** Everything that waits in a line let go unbuilt, its owners told and its callers answered. */
  const letLineGo = (line: Handover[]): void => {
    for (const h of line) {
      const items = h.items.length - h.itemAt;
      const objects = h.objects.length - h.objectAt;
      // What is listed and not wholly built is as good as not begun.
      for (let i = items > 0 ? h.listedFrom : h.objectAt; i < h.objects.length; i++) drop(h, h.objects[i]);
      left -= items + objects;
      // Its items out of the count with the one it holds while it may list more: only what is in flight is waited for.
      h.job.left -= items;
      done(h.job);
    }
    line.length = 0;
  };

  const letGo = (): void => {
    letLineGo(lines.rooms);
    letLineGo(lines.street);
    letRestGo();
    settleIdle();
  };

  const compiled = (): Promise<void> =>
    new Promise<void>((res) => {
      if (idle()) res();
      else idleWaiters.push(res);
    });

  const mark = (): number => calls;
  const since = (m: number): Promise<void> => {
    const wait: Promise<void>[] = [];
    for (const [seq, p] of open) if (seq > m) wait.push(p);
    return wait.length ? Promise.all(wait).then(() => undefined) : Promise.resolve();
  };

  // Pass 1, wave 1 (the landing log, `pipeLedger.ts`): what waits read in numbers and, by reference into the caller's kept
  // slots, the names of its materials; once an arrival, at its thirtieth second.
  const queuedNames = (out: string[]): number => {
    let k = 0;
    const put = (m: Any): void => {
      const one = Array.isArray(m) ? m[0] : m;
      if (k < out.length) out[k++] = one?.name || one?.type || '?';
    };
    for (const line of [lines.now, lines.outright, lines.rooms, lines.street, lines.sweep, lines.behind]) {
      for (const h of line) {
        for (let i = h.itemAt; i < h.items.length && k < out.length; i++) put(h.items[i].a[1]);
        for (let i = h.objectAt; i < h.objects.length && k < out.length; i++) put((h.objects[i] as Any).material);
      }
    }
    return k;
  };
  return { compile, handOver, sweep, sweepRest, sunSwept, letGo, compiled, mark, since, pending: () => ({ items: left, inFlight }), pendingItems: () => left, inFlightNow: () => inFlight, queuedNames };
}

/** The sun's layer: a pass whose camera sees it draws with the sun, and three draws the sun's maps in it. */
const SUN_LAYERS = new THREE.Layers();
SUN_LAYERS.set(0);
/** The rooms' layer: a pass whose camera sees it is lit by lamps that may have shadows. */
const ROOM_LAYERS = new THREE.Layers();
ROOM_LAYERS.set(ROOMS_LAYER);
