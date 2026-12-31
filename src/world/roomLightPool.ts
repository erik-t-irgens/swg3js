// The rooms' one pool of lights (Map-maker II's wave of the rooms' lights): the lights three draws the rooms with, made once a
// shape and never added to or taken from the scene in play, and what puts a plan on them (`apply`) and moves them a frame
// (`step`). Out of `world.ts`, so a node test puts the very plan on the very lights the world does.
//
// **The one hard rule**: three keys every lit program on how many point, spot and directional lights a pass has and on which of
// them cast. So the shape -- the eight points the pool always had, the spot slots, and whether lamps may have shadows at all --
// is changed only by `setShape`, behind a loading screen or a curtain with the rebuild said in words, and nothing else here
// ever adds a light, takes one away or flips a `castShadow`. Every edit the owner makes inside the shape moves uniforms and
// places alone.
//
// **Every lamp may have a shadow, and none has a map of its own**: all of them read the one sheet of the lamps' shadows
// (`lamps/lampSheet.ts`) by a node this pool hangs on each light where three looks for one (`shadow.shadowNode`,
// `core/gpu/lampShade.ts`), so three draws no map for any. As a plan is put on, each slot it lit is told to the sheet with its
// light (`ask`), and the sheet says as one walks which of them have one of its places. What holds a lamp must not shade it, so
// a lamp is told with where its shadow begins and from which place it is seen (`lamps/lampHold.ts`): worked out over the
// house's own shapes in a worker, once a kind of house, and a lamp still waiting for it lights without a shadow till then. One
// that stands in no room at all is never told: it lights as it always did.
//
// **The room's parallel light never casts**: three's cascades read every casting directional light in a pass as one of the
// sun's (its `lights_fragment_begin` lights cascade i only within that cascade's band of depth), so a room's casting
// directional would light only the near cascade's sixteen metres.
//
// With the default shape (`DEFAULT_POOL`) and a plan with no edits, `apply` writes exactly the values the world's own lines
// wrote before the wave (held by a node test against them), and `step` writes nothing: no light flickers, none moves.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace,
// no constructor parameter properties, nothing that touches the page at load.

import * as THREE from 'three';
import { DEFAULT_POOL, ROOM_LIGHT_TUNE, type PlannedLamp, type PlannedParallel, type PoolShape, type RoomLightsPlanned } from './roomLights.ts';
import { FLICKER_TUNE, flickerAsk, flickerIn } from './lightFlicker.ts';
import type { Held } from './lamps/lampHolds.ts';
import type { LampSheetAsk } from './lamps/lampSheet.ts';
import { lampShadowsFor } from './lamps/lampTune.ts';

/** The most spot slots the Graphics page builds. */
export const ROOM_POOL_SPOTS = 4;

/** The pool's shape for the Graphics page's two settings: `spots` spot slots beside the eight points, and `shadows` lamps with a shadow at once. */
export function roomPoolShape(spots: number, shadows: number): PoolShape {
  return { points: DEFAULT_POOL.points, spots: Math.max(0, Math.min(ROOM_POOL_SPOTS, Math.floor(spots))), shadows: lampShadowsFor(shadows) };
}

/** Whether two shapes are one. */
export function sameShape(a: Readonly<PoolShape>, b: Readonly<PoolShape>): boolean {
  return a.points === b.points && a.spots === b.spots && a.shadows === b.shadows;
}

/** What the pool is handed to give its lamps shadows: the sheet they are drawn in, what a light is multiplied by to read it (by its row there), and what holds a lamp of the lit house. */
export interface PoolShadows {
  sheet: LampSheetAsk;
  node(row: number): unknown;
  /** What holds a lamp of a room of the lit house, by its place there and how far it shines: a record that says when it is ready. */
  hold(cell: number, x: number, y: number, z: number, range: number): Held;
}

/** A slot lit by a plan: what it holds, so a frame can move it. */
interface Slot {
  light: THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight;
  /** Its row in the sheet of the lamps' shadows: the points' first, the spots' after them, -1 for the parallel light. */
  row: number;
  /** What holds its lamp, null for a lamp that has no shadow to get; `waits` until that is known and told to the sheet. */
  hold: Held | null;
  waits: boolean;
  /** The key of what it holds ('' unlit), the cell it came from (-1 unlit). */
  key: string;
  cell: number;
  /** Its intensity as planned, before its flicker. */
  base: number;
  flicker: number;
  rate: number;
  depth: number;
  seed: number;
  /** Where it stands and shines in the building's frame (a light the editor's hand moves is written from these). */
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  /** A matrix it follows a frame (a light hung on a row: its attachment's own), with its own place in it; null for none. */
  follow: THREE.Matrix4 | null;
}

/** The seconds a frame flickers by, a class so its number is held in place (an object literal's may be boxed at each write). */
export class LightClock {
  t = 0.5;
}

const tPos = new THREE.Vector3();
const tDir = new THREE.Vector3();

/** The pool. One a world, made with it; its eight points, parallel and ambient are the world's own. */
export class RoomLightPool {
  readonly points: THREE.PointLight[];
  readonly parallel: THREE.DirectionalLight;
  readonly ambient: THREE.AmbientLight;
  spots: THREE.SpotLight[] = [];
  shape: PoolShape = { ...DEFAULT_POOL };
  /** The spots' slots, in the order the plan fills them. */
  private spotSlots: Slot[] = [];
  /** The points' and the parallel light's slots. */
  private readonly pointSlots: Slot[];
  private parallelSlot: Slot;
  /** Where the lamps' shadows come from; null on WebGL and in a world with no portal renderer, where no lamp has one. */
  private shadows: PoolShadows | null = null;
  /** How many lit lamps still wait for what holds them to be worked out. */
  private waiting = 0;
  /** What held each lamp of the lit house when last it was known, by its key: one the editor puts elsewhere keeps its shadow by that until its new place is worked out. */
  private readonly heldBy = new Map<string, Held>();
  /** Whether any lit slot flickers or follows something (a frame has work to do). */
  private moving = false;
  /** The building's matrix the last plan was put on with (a frame's move reads it). */
  private readonly matrix = new THREE.Matrix4();
  private readonly ask = flickerAsk();
  /** The cell each spot was lit from, in their order, -1 unlit: the effects' read. */
  readonly cellsOfSpots = new Int32Array(ROOM_POOL_SPOTS).fill(-1);
  /** The light the world editor's hand is moving now, by key, and where it stands in the building's frame ('' for none). */
  liveKey = '';
  readonly livePos = new THREE.Vector3();
  readonly liveDir = new THREE.Vector3(0, -1, 0);
  /** The shared clock's seconds a frame flickers by, written in place (SharedClock.walkSecondsIn): a fraction from the start. */
  readonly clock = new LightClock();

  constructor(points: THREE.PointLight[], parallel: THREE.DirectionalLight, ambient: THREE.AmbientLight) {
    this.points = points;
    this.parallel = parallel;
    this.ambient = ambient;
    this.pointSlots = points.map((l, i) => slot(l, i));
    this.parallelSlot = slot(parallel, -1);
  }

  /** Every light of the pool (the shape's), for whatever must walk them all: the dimming, the console. */
  all(): THREE.Light[] {
    return [...this.points, ...this.spots, this.parallel];
  }

  /**
   * Where the lamps' shadows come from, handed in once as the world meets the portal renderer, before any program is built; null
   * where there is none. The sheet is told how many lamps the shape gives a shadow.
   */
  useShadows(from: PoolShadows | null): void {
    this.shadows = from;
    from?.sheet.setLamps(this.shape.shadows);
    this.hangShadows();
  }

  /** Each light told whether it casts, and given what it is multiplied by where it does: three draws no map for a light with a node of its own there. */
  private hangShadows(): void {
    const from = this.casting ? this.shadows : null;
    const hang = (l: THREE.PointLight | THREE.SpotLight, row: number): void => {
      l.castShadow = from !== null;
      (l.shadow as unknown as { shadowNode: unknown }).shadowNode = from !== null ? from.node(row) : null;
    };
    for (let i = 0; i < this.points.length; i++) hang(this.points[i], i);
    for (let i = 0; i < this.spots.length; i++) hang(this.spots[i], this.points.length + i);
  }

  /**
   * The shape changed (the Graphics page's two settings), its spots added to or taken from `scene` on `layer` and its lamps'
   * shadows begun or ended: **only behind a loading screen or a curtain**, whose sweep builds every program again. Answers
   * whether anything changed.
   */
  setShape(shape: PoolShape, scene: THREE.Object3D, layer: number): boolean {
    if (sameShape(shape, this.shape)) return false;
    this.clear();
    const list = this.spots;
    while (list.length > shape.spots) {
      const l = list.pop()!;
      scene.remove(l, l.target);
      l.dispose();
    }
    while (list.length < shape.spots) {
      const l = new THREE.SpotLight(0xffffff, 0, 1, Math.PI / 6, 0, 2);
      l.layers.set(layer);
      l.target.layers.set(layer);
      scene.add(l, l.target);
      list.push(l);
    }
    this.spotSlots = list.map((l, i) => slot(l, this.points.length + i));
    this.shape = { ...shape };
    this.shadows?.sheet.setLamps(shape.shadows);
    this.hangShadows();
    return true;
  }

  /**
   * The light the world editor's hand is moving (the lights tool's live record: its key, its place and way in the lit
   * building's frame), taken field by field so no number crosses a call a frame (`Vector3.set` takes them across one, which
   * the compiler leaves out of a full method on some compiles); an empty key lets it go. Answers whether a held light was let
   * go, so the world plans the lit room again and the light stands where the plan stood it.
   */
  takeLive(l: { readonly key: string; readonly x: number; readonly y: number; readonly z: number; readonly dx: number; readonly dy: number; readonly dz: number }): boolean {
    if (!l.key) {
      if (!this.liveKey) return false;
      this.liveKey = '';
      return true;
    }
    this.liveKey = l.key;
    const p = this.livePos;
    p.x = l.x;
    p.y = l.y;
    p.z = l.z;
    const d = this.liveDir;
    d.x = l.dx;
    d.y = l.dy;
    d.z = l.dz;
    return false;
  }

  /** Whether a frame has anything to do: a lit slot flickers or follows something, the editor's hand holds one, or a lamp waits for its shadow. */
  get needsStep(): boolean {
    return this.moving || this.liveKey !== '' || this.waiting > 0;
  }

  /** Whether lamps may have shadows now (the sheet is then drawn with the lit house's rooms): asked of the sheet, which has no windows where its round cannot be drawn. */
  get casting(): boolean {
    return this.shadows !== null && this.shadows.sheet.windows > 0;
  }

  /** Every light at nought and every slot unlit: no room is lit. */
  clear(): void {
    for (const s of this.pointSlots) unlight(s);
    unlight(this.parallelSlot);
    for (const s of this.spotSlots) unlight(s);
    this.cellsOfSpots.fill(-1);
    this.ambient.intensity = 0;
    this.moving = false;
    this.waiting = 0;
    this.shadows?.sheet.askNone();
  }

  /**
   * A plan put on the lights, in the building's frame `matrix`: the parallel light, the plain points in their order, every other
   * slot by type, the ambient. What it writes for a plan with no edits on the default shape is what the world wrote before the
   * wave, to the bit. `cells` answers each plain point's cell (the effects' lamp cells), -1 for one unlit. Allocates nothing past
   * what it holds; called when the plan is made, never a frame.
   */
  apply(plan: RoomLightsPlanned, matrix: THREE.Matrix4, cells: number[]): void {
    this.clear();
    cells.fill(-1);
    // (Another house: its lamps go by the same keys.)
    if (!this.matrix.equals(matrix)) this.heldBy.clear();
    this.matrix.copy(matrix);
    const T = ROOM_LIGHT_TUNE;
    const p = plan.parallel;
    if (p) this.putParallel(p, this.parallelSlot, matrix);
    for (let i = 0; i < plan.points.length && i < this.pointSlots.length; i++) {
      const pt = plan.points[i];
      cells[i] = pt.cell;
      this.putLamp(this.pointSlots[i], pt, matrix, 9 * pt.at3 * T.lightScale);
    }
    for (let i = 0; i < plan.spots.length && i < this.spotSlots.length; i++) {
      this.putLamp(this.spotSlots[i], plan.spots[i], matrix, 9 * plan.spots[i].at3 * T.lightScale);
      this.cellsOfSpots[i] = plan.spots[i].cell;
    }
    this.ambient.color.setRGB(plan.ambient[0], plan.ambient[1], plan.ambient[2]);
    this.ambient.intensity = T.ambientScale;
  }

  private putParallel(p: PlannedParallel, s: Slot, matrix: THREE.Matrix4): void {
    const light = s.light as THREE.DirectionalLight;
    tPos.set(p.pos[0], p.pos[1], p.pos[2]).applyMatrix4(matrix);
    tDir.set(p.dir[0], p.dir[1], p.dir[2]).transformDirection(matrix);
    light.color.setRGB(p.color[0], p.color[1], p.color[2]);
    // A share of one is the game's own intensity exactly (the tune's times one).
    light.intensity = p.scale === 1 ? ROOM_LIGHT_TUNE.parallel : ROOM_LIGHT_TUNE.parallel * p.scale;
    light.position.copy(tPos).addScaledVector(tDir, -ROOM_LIGHT_TUNE.parallelBack);
    light.target.position.copy(tPos);
    s.key = p.key;
    s.cell = p.cell;
    s.base = light.intensity;
    s.pos.set(p.pos[0], p.pos[1], p.pos[2]);
    s.dir.set(p.dir[0], p.dir[1], p.dir[2]);
    this.motion(s, p.flicker, p.rate, p.depth, p.seed);
  }

  private putLamp(s: Slot, pt: PlannedLamp, matrix: THREE.Matrix4, intensity: number): void {
    const light = s.light as THREE.PointLight | THREE.SpotLight;
    light.color.setRGB(pt.color[0], pt.color[1], pt.color[2]);
    light.intensity = intensity;
    light.distance = pt.range;
    if (light.decay !== pt.decay) light.decay = pt.decay;
    light.position.set(pt.pos[0], pt.pos[1], pt.pos[2]).applyMatrix4(matrix);
    if ((light as THREE.SpotLight).isSpotLight) {
      const spot = light as THREE.SpotLight;
      spot.angle = pt.angle;
      spot.penumbra = pt.penumbra;
      tDir.set(pt.dir[0], pt.dir[1], pt.dir[2]).transformDirection(matrix);
      spot.target.position.copy(light.position).add(tDir);
      spot.target.updateMatrixWorld();
    }
    s.key = pt.key;
    s.cell = pt.cell;
    s.base = intensity;
    s.pos.set(pt.pos[0], pt.pos[1], pt.pos[2]);
    s.dir.set(pt.dir[0], pt.dir[1], pt.dir[2]);
    this.motion(s, pt.flicker, pt.rate, pt.depth, pt.seed);
    if (!pt.shadow || !this.casting) return;
    s.hold = this.shadows!.hold(pt.cell, pt.pos[0], pt.pos[1], pt.pos[2], pt.range);
    if (s.hold.ready) this.askShadow(s, s.hold, false);
    else {
      s.waits = true;
      this.waiting++;
      const before = this.heldBy.get(s.key);
      if (before) this.askShadow(s, before, false);
    }
  }

  /** A lit slot told to the sheet with what holds its lamp, but for a lamp that stands in no room; `late` where its light already burns. */
  private askShadow(s: Slot, h: Held, late: boolean): void {
    this.heldBy.set(s.key, h);
    if (h.none) return;
    // The house's own axes turned to the world's.
    const m = this.matrix.elements;
    this.shadows!.sheet.ask(s.row, s.key, s.light as THREE.PointLight | THREE.SpotLight, h.near, m[0] * h.x + m[4] * h.y + m[8] * h.z, m[1] * h.x + m[5] * h.y + m[9] * h.z, m[2] * h.x + m[6] * h.y + m[10] * h.z, late);
  }

  /** The lamps that waited and whose hold is known by now, told to the sheet. */
  private askWaiting(list: readonly Slot[]): void {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s.waits || !s.hold!.ready) continue;
      s.waits = false;
      this.waiting--;
      this.askShadow(s, s.hold!, true);
    }
  }

  private motion(s: Slot, flicker: number, rate: number, depth: number, seed: number): void {
    s.flicker = flicker;
    s.rate = rate;
    s.depth = depth;
    s.seed = seed;
    if (flicker !== 0 && depth > 0) this.moving = true;
  }

  /** A slot told to follow a matrix (a light hung on a row: its attachment's own world matrix), by key; answers whether it found one. */
  follow(key: string, m: THREE.Matrix4 | null): boolean {
    let found = false;
    const visit = (s: Slot): void => {
      if (s.key !== key) return;
      s.follow = m;
      found = true;
    };
    for (const s of this.pointSlots) visit(s);
    for (const s of this.spotSlots) visit(s);
    if (m && found) this.moving = true;
    return found;
  }

  /**
   * A frame (after the plan is on): every flickering slot's intensity from its own clock and seed at the shared clock's
   * `seconds`, a slot following a matrix moved with it, and the light the editor's hand moves (`liveKey`) put where the hand
   * has it. Nothing is made; with nothing flickering, following or held, nothing is written.
   */
  step(seconds = Number.NaN): void {
    // The shared clock's seconds in a kept record (`clock.t`, written by the world from its one read of the clock a frame,
    // `World.readWalk`), so no number crosses a call a frame; a number handed in (a test, the console) is written there first.
    if (seconds === seconds) this.clock.t = seconds;
    if (this.waiting > 0) {
      this.askWaiting(this.pointSlots);
      this.askWaiting(this.spotSlots);
    }
    if (!this.moving && !this.liveKey) return;
    for (let i = 0; i < this.pointSlots.length; i++) this.stepSlot(this.pointSlots[i]);
    for (let i = 0; i < this.spotSlots.length; i++) this.stepSlot(this.spotSlots[i]);
    this.stepSlot(this.parallelSlot);
  }

  private stepSlot(s: Slot): void {
    if (!s.key) return;
    if (s.flicker !== 0) {
      const a = this.ask;
      a.code = s.flicker;
      a.rate = s.rate;
      a.depth = s.depth;
      a.seed = s.seed;
      a.t = this.clock.t;
      flickerIn(a);
      s.light.intensity = s.base * a.out;
    }
    const live = this.liveKey !== '' && s.key === this.liveKey;
    if (!live && !s.follow) return;
    const light = s.light;
    if (live) light.position.copy(this.livePos).applyMatrix4(this.matrix);
    else light.position.setFromMatrixPosition(s.follow!);
    const dir = live ? this.liveDir : null;
    if ((light as THREE.SpotLight).isSpotLight || (light as THREE.DirectionalLight).isDirectionalLight) {
      const target = (light as THREE.SpotLight | THREE.DirectionalLight).target;
      if (dir) tDir.copy(dir).transformDirection(this.matrix);
      else if (s.follow) tDir.set(0, -1, 0).transformDirection(s.follow);
      else tDir.copy(s.dir).transformDirection(this.matrix);
      if ((light as THREE.DirectionalLight).isDirectionalLight) {
        target.position.copy(light.position);
        // Written out (three's `addScaledVector` takes the scale across a call, boxed where it is left out).
        const back = ROOM_LIGHT_TUNE.parallelBack;
        const lp = light.position;
        lp.x -= tDir.x * back;
        lp.y -= tDir.y * back;
        lp.z -= tDir.z * back;
      } else target.position.copy(light.position).add(tDir);
      target.updateMatrixWorld();
    }
  }

  /** What the lit slot of `key` has of a shadow now: whether it has one, none of the places there are, or none at all because no lamp may, an edit took it, it stands in no room, or what holds it is not known yet. */
  shadowOf(key: string): LampShadowSaid {
    if (!this.casting) return 'none may';
    for (const list of [this.pointSlots, this.spotSlots]) {
      for (const s of list) {
        if (s.key !== key) continue;
        if (s.waits) return 'waits';
        if (!s.hold) return 'taken';
        if (s.hold.none) return 'in no room';
        return this.shadows!.sheet.row[s.row * 4] >= 0 ? 'has' : 'no place';
      }
    }
    return 'taken';
  }

  /** What each slot holds, for the console: its kind, key, cell, intensity as planned and now, its shadow, and what holds its lamp. */
  report(): PoolSlotSaid[] {
    const out: PoolSlotSaid[] = [];
    const add = (kind: string, s: Slot): void => {
      if (!s.key) return;
      const h = s.hold;
      out.push({ kind, key: s.key, cell: s.cell, base: round(s.base), now: round(s.light.intensity), ...(s.row >= 0 ? { shadow: this.shadowOf(s.key) } : {}), ...(h?.ready ? { begins: h.near, seenFrom: [round(h.x), round(h.y), round(h.z)], letsThrough: [round(h.before), round(h.after)] } : {}) });
    };
    add('parallel', this.parallelSlot);
    for (const s of this.pointSlots) add('point', s);
    for (const s of this.spotSlots) add('spot', s);
    return out;
  }
}

/** What a lamp has of a shadow (`shadowOf`). */
export type LampShadowSaid = 'has' | 'no place' | 'waits' | 'in no room' | 'taken' | 'none may';

/** A lit slot as the console reads it: where its shadow begins (metres from its eye), how far off the lamp that eye is (the house's axes), and the share of its light on its room a shadow lets through from the lamp itself and from there. */
export interface PoolSlotSaid {
  kind: string;
  key: string;
  cell: number;
  base: number;
  now: number;
  shadow?: LampShadowSaid;
  begins?: number;
  seenFrom?: number[];
  letsThrough?: number[];
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function slot(light: THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight, row: number): Slot {
  return { light, row, hold: null, waits: false, key: '', cell: -1, base: 0.5, flicker: 0, rate: 0.5, depth: 0.5, seed: 0, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0), follow: null };
}

function unlight(s: Slot): void {
  s.light.intensity = 0;
  s.key = '';
  s.cell = -1;
  s.flicker = 0;
  s.follow = null;
  s.hold = null;
  s.waits = false;
}

/** Each live number the console and the sliders may move, with the range it is held to (ours: no number past it reads sensibly). */
const ROOM_LIGHT_RANGES: Record<string, [number, number]> = {
  lightScale: [0, 100],
  ambientScale: [0, 20],
  ambientFloor: [0, 2],
  parallel: [0, 20],
  parallelBack: [0, 500],
};
const FLICKER_RANGES: Record<string, [number, number]> = {
  candleFine: [0, 1],
  candleFineRate: [0, 30],
  strobeLit: [0.01, 0.99],
  brokenShare: [0, 1],
  brokenDrop: [0, 1],
  brokenStutter: [0, 30],
};

/** One group of numbers moved: each key the target has, a number, held to its range; anything else said back. */
function tuneGroup(target: Record<string, number>, ranges: Record<string, [number, number]>, part: unknown, name: string, said: string[]): boolean {
  if (!part || typeof part !== 'object' || Array.isArray(part)) {
    said.push(`${name} takes { ${Object.keys(ranges).join(', ')} }`);
    return false;
  }
  let moved = false;
  for (const [k, v] of Object.entries(part as Record<string, unknown>)) {
    const r = ranges[k];
    if (!r) {
      said.push(`${name} has no ${k}: ${Object.keys(ranges).join(', ')}`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${name}.${k} takes a number`);
      continue;
    }
    const held = Math.max(r[0], Math.min(r[1], v));
    if (held !== v) said.push(`${name}.${k} held to ${held} (its range is ${r[0]} to ${r[1]})`);
    if (target[k] !== held) {
      target[k] = held;
      moved = true;
    }
  }
  return moved;
}

/**
 * `__debug.roomLights({ tune })` (Map-maker II's wave of the rooms' lights): the rooms' global dials moved in memory, never
 * saved -- `lightScale`, `ambientScale`, `ambientFloor`, `parallel`, `parallelBack` (`ROOM_LIGHT_TUNE`) and `flicker: { ... }`
 * (`FLICKER_TUNE`). Every move plans the lit room again (`version`), uniforms and places alone. Answers what was said.
 */
export function tuneRoomLights(partial: unknown): string[] {
  const said: string[] = [];
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) return [`tune takes { ${Object.keys(ROOM_LIGHT_RANGES).join(', ')}, flicker: {...} }`];
  const o = { ...(partial as Record<string, unknown>) };
  let moved = false;
  if ('flicker' in o) {
    if (tuneGroup(FLICKER_TUNE as unknown as Record<string, number>, FLICKER_RANGES, o.flicker, 'flicker', said)) moved = true;
    delete o.flicker;
  }
  if (Object.keys(o).length && tuneGroup(ROOM_LIGHT_TUNE as unknown as Record<string, number>, ROOM_LIGHT_RANGES, o, 'tune', said)) moved = true;
  if (moved) ROOM_LIGHT_TUNE.version++;
  return said;
}

/** The rooms' global dials as they shipped, for the sliders' "as shipped". */
export const ROOM_LIGHT_TUNE_SHIPPED: Readonly<Record<string, number>> = { ...ROOM_LIGHT_TUNE };