// The cloud lab (pass 3, the shape rebuild's wave 1): one cloud, or one type's field, on a quiet stage, drawn by the game's own
// cloud code at a camera and a light matched to the owner's photos, his photo beside it, the options he asked to see as rows
// of buttons, the clouds' dials as sliders with a line to paste back, and a switch between the best the code can draw and
// what the game draws. The dev server's alone: `main.ts` loads it at its first ask (`__debug.lab()`, or `?lab=clouds` on the
// address) behind `import.meta.env.DEV`, so no build carries it.
//
// It draws nothing of its own. It stands the game the way the cloud bench's stand does (`tools/swg/bench/clouds/stand.js`):
// the player put down on the stage, god mode, the weather's clock held, one layer laid through `__debug.clouds`, the hour
// held through `__debug.sky`, and the camera held through the sky match's own hold (`MATCH_HOLD`, which `main.ts` puts the
// camera at every frame). What it writes of a view is the bench's own form (`benchView`), so any view seen here is benched
// as it was seen. Its numbers are `labMath.ts`'s.
import type * as THREE from 'three';
import { MATCH_HOLD } from '../sky/skyMatch.ts';
import { SKY_HOURS } from '../sky/skyHours.ts';
import { AIR } from '../sky/air/airApi.ts';
import { CLOUD_TYPE_TUNE, type CloudTypeId } from '../sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE } from '../sky/clouds/cloudMap.ts';
// The cut's dials (pure: their starts are read here, every change goes through the clouds helper or the dials' own setters).
import { RECIPE_START, RECIPE_TUNE } from '../sky/clouds/cloudRecipe.ts';
import { allDials, dialMoved, dialNumber, dialStart, dialState, dialUnit, movedLine, movedTree, onPage, putDialState, resetDial, type Dial, type DialGroup, type DialSet } from '../ui/dials.ts';
// The shelves the menu shows them on, the same here.
import { choiceShown, findDials, idleWords, noteWords, pageHeld, shelvesOf, whereWords, type FoundDial, type Shelf, type ShelfPart, type ShelfSection } from '../ui/dialShelves.ts';
// Every slider's undo and reset (the planet viewer's way), one list of dials with the menu, the place picked, and the sky kept for play.
import { DIAL_HISTORY_TUNE, DialHistory, type HistoryChange, type HistoryState } from '../ui/dialHistory.ts';
import { CLOUD_ADVANCED, HERO_GROUP } from '../sky/clouds/cloudDials.ts';
import { keptSkyArgs, type KeptSky } from '../sky/clouds/cloudKeep.ts';
import { PLANETS } from '../data/planets.ts';
// Each type's sheet by situation (pure: its sliders are the one list's, `cloudDials.ts`' `sheetDialGroup`; the lab previews the
// strengths and puts a sheet back to its start).
import {
  PAGE_OF_TYPE,
  SHEET_STRENGTH,
  SHEET_TYPES,
  SITUATIONS,
  SITUATION_NOTES,
  SITUATION_WORDS,
  SIT_AFTER_RAIN,
  SIT_RAINING,
  clearSheet,
  clearSheets,
  setSituationPreview,
  type SheetType,
} from '../sky/clouds/cloudSheets.ts';
// The storm stood by hand (`clouds({ storm })`): its record, the made shapes it may wear, and what stands of one.
import { STOOD_BY_HAND, STORM_STAND } from '../sky/clouds/cloudStormTable.ts';
import { HERO_SHAPES, heroReport, heroStoodOn } from '../sky/clouds/cloudHeroRun.ts';
import { CLOUD_TYPE_WORDS, cloudTypeIndex } from '../sky/clouds/cloudLayers.ts';
// The map editor's own free camera (pure: no three, no DOM), so the lab flies as the editor does.
import { FlyCam, stepSpeed } from '../editor/flyCam.ts';
import { EDITOR_TUNE } from '../editor/editorTune.ts';
import {
  APPROACH,
  LAB_BEST,
  LAB_CAMERAS,
  LAB_CUT_REACH,
  LAB_CUT_STEP,
  LAB_CUT_WIDTH,
  LAB_DEFAULTS,
  LAB_ICE_KEYS,
  LAB_ICE_PRESETS,
  LAB_LIGHTS,
  LAB_QUALITIES,
  LAB_QUIET,
  LAB_RECIPE_PRESETS,
  LAB_TYPES,
  labPlacesOf,
  labPlaceWords,
  labStageWorld,
  labWorlds,
  type LabPoi,
  approachAt,
  benchView,
  clearestTurn,
  cutGridOf,
  frameCamera,
  iceLookNow,
  labLayer,
  labLightOf,
  labNumber,
  labPresetOf,
  labSky,
  labTyped,
  labTypeOf,
  layIceLook,
  lookOf,
  nearestCutClouds,
  pitchTo,
  quatLooking,
  readLabState,
  sightSamples,
  type LabCamera,
  type LabLayerOver,
  type LabPose,
  type LabQuality,
  type LabState,
  type LabSubject,
} from './labMath.ts';

/** What the app hands the lab (`main.ts`'s `loadCloudLab`): the game's camera, ground and state, read when asked. */
export interface LabHost {
  camera(): THREE.PerspectiveCamera;
  /** Where the player stands (world metres), so a close puts him back. */
  playerAt(): [number, number, number];
  /**
   * The clouds' dial set, as the debug menu has it (the runtime's `clouds.dials('clouds')`), or null with no WebGPU runtime: handed
   * over rather than imported, since the clouds' run is the WebGPU side's and nothing outside it imports it (`gpuOff.test.ts`).
   */
  cloudDials(): DialSet | null;
  heightAt(x: number, z: number): number;
  /** A place in the client's own frame (SWG metres) in the world's, or null before a world is laid out. */
  swgToWorld(x: number, z: number): [number, number] | null;
  planetId(): string;
  /** In a world, not travelling and no loading screen up. */
  inWorld(): boolean;
  /**
   * The day stopped where its hour was written (true) or let run again (false), as the creator's places stop it (`DayCycle.paused`):
   * the lab's framing turns the view from the sun, so a sun that walked on between the hour's writes turned the same view by up to
   * 4e-4 rad from one run to the next. Absent (a stand-in), the day runs as before.
   */
  holdDay?(on: boolean): void;
  /**
   * The day given back as it stood when the lab opened (the fixer's of 3 December): null, handed to the shared clock and taken there
   * at the next update outright (`DayCycle.release(true)`), so the lab's sun is never seen running home; a time (the day was held by
   * hand before the lab opened), written back and held there. Absent (a stand-in), the console's `sky()` hands it back.
   */
  dayBack?(time: number | null): void;
  /**
   * A world's own named places, as the map window reads them (`GalaxyMap.loadPoisFile`: the client's frame, SWG metres; places of his
   * own merged in), the list the lab's place picker offers. Absent (a stand-in), no world offers a place.
   */
  placesOf?(world: string): Promise<LabPoi[]>;
  /** The sky kept from the lab pinned in the debug menu's own store now (its call's arguments), or null (`DebugMenu.keptSkyPin`). */
  keptPin?(): string | null;
  /** The lab's Pin through that same store: a kept sky pinned in place of any before it, or none (null). Answers in words. */
  pinKept?(args: string | null): string;
}

/** A slider of the lab's own that is no dial (the cover, the camera's, the sun's, the photo's, a situation's preview strength). */
interface LabKnob {
  get(): number;
  /** Set it as its slider would (the step it takes, the camera stood again, ...). */
  set(v: number): void;
  /** Its start, where its ↺ puts it. */
  start(): number;
}

/** The kept state's key in this browser's storage (a convenience; the lab works without it). */
const STORE_KEY = 'swg.cloudLab.v1';
/** Where the dev server answers the owner's pictures (`tools/dev/labPhotos.mjs`). */
const PHOTOS = '/__dev/lab-photos/';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

interface PhotoIndex {
  questions: { code: string; title: string; pictures: { file: string; name: string; kind?: string }[] }[];
}

/** An option row: one of the "show me"s, its choices as buttons. A wave adds its rows here (`LAB_OPTIONS.push`). */
export interface LabOption {
  id: string;
  label: string;
  note: string;
  choices: readonly string[];
  get(): string;
  set(v: string): string[] | Promise<string[]>;
}

/**
 * Until his noise is whole at the dilation now (baked behind the loading screen at an arrival, or again behind it for a moved
 * dilation), or two minutes: the cloud bench's own wait (`stand.js`' `dials`). Answers a word for the status line.
 */
async function recipeDrawn(): Promise<string> {
  const t0 = performance.now();
  while (performance.now() - t0 < 120_000) {
    const rp = (D().clouds()?.march?.pass?.recipe ?? null) as Any;
    if (rp && rp.ready && !rp.curtain && !document.querySelector('#loading.on')) {
      await frames(10);
      return 'the cut draws';
    }
    await wait(250);
  }
  return 'his noise is not whole after two minutes (see clouds().march.pass.recipe)';
}

/**
 * The rows the lab shows: each wave adds the rows its answers asked to see. The first, the density model (today's, the profile's,
 * or the profile on Guerrilla's body), went when the owner chose the last as the one model (the shape rebuild's step 2); the
 * second, Shape (Guerrilla's body or his recipe), went with its F flip when his recipe became the low clouds' one model (3
 * December). None stands now: the section shows the presets alone.
 */
export const LAB_OPTIONS: LabOption[] = [];

/**
 * The lab's groups from the set, in the set's order: every group of the one list the debug menu shows too (`cloudDials.ts`'
 * `cloudDialGroups`) but the menu's Advanced (the stack and its layers, the map's tune, the ships' ceiling). What Defaults puts back and
 * what Copy line writes.
 */
export function labGroupsOf(set: DialSet): DialGroup[] {
  return set.groups.filter((g) => g.title !== CLOUD_ADVANCED);
}

/** The lab's groups on the clouds' own shelves (`cloudShelves.ts`), as the menu shows them: each part of a shelf is a tab. Arranged once a set. */
const LAB_SHELVES = new WeakMap<DialSet, Shelf[]>();
export function labShelvesOf(set: DialSet): Shelf[] {
  let s = LAB_SHELVES.get(set);
  if (!s) {
    s = shelvesOf({ ...set, groups: labGroupsOf(set) });
    LAB_SHELVES.set(set, s);
  }
  return s;
}

/** A tab's id: its shelf and its part. The lab opens on the types' own pages, on the high clouds' where one of them is laid. */
const tabId = (s: Shelf, p: ShelfPart): string => `${s.id}/${p.id}`;
const SHAPE_TAB = 'artistic/shape';
const HIGH_TAB = 'artistic/high';
/** The dials best possible moves (`LAB_BEST`), by their keys. */
const BEST_KEYS: readonly string[] = Object.entries(LAB_BEST).flatMap(([table, moved]) => Object.keys(moved).map((k) => `tune.${table}.${k}`));
/** The most sliders a search draws. */
const FOUND_MOST = 40;
/** The find box's key among the panel's fields (it keeps its focus through a redraw as they do). */
const FIND_KEY = 'lab.find';

/**
 * The lab's flight: the map editor's camera numbers (its Shift, Alt, ease and wheel step), but a start of 150 m/s and a reach to
 * 2,000 m/s, since clouds stand kilometres apart where the editor's world is metres.
 */
const LAB_FLY = { ...EDITOR_TUNE.cam, speed: 150, min: 2, max: 2000 };

/** The keys the flight reads (`KeyboardEvent.code`), as the editor binds them: W A S D, E or Space up, Q or X down, Shift, Alt. */
const FLY_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'Space', 'KeyQ', 'KeyX', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight']);

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frames = (n: number) =>
  new Promise<void>((res) => {
    let k = 0;
    const f = () => (++k >= n ? res() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  });

function D(): Any {
  return (window as unknown as { __debug: Any }).__debug;
}

/** Thrown inside a step the lab was closed under: the step stops where it is and writes nothing more. */
class LabClosed extends Error {}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A select's option, its words and its value (made as any element is, so a page of stand-ins draws it too). */
function option(text: string, value: string): HTMLOptionElement {
  const o = el('option', '', text);
  o.value = value;
  return o;
}

export class CloudLab {
  private readonly host: LabHost;
  private state: LabState;
  private open = false;
  private root: HTMLDivElement | null = null;
  private photoBox: HTMLDivElement | null = null;
  private overlay: HTMLDivElement | null = null;
  private statusLine: HTMLDivElement | null = null;
  private frameLine: HTMLDivElement | null = null;
  private out: HTMLTextAreaElement | null = null;
  private dialsBox: HTMLDivElement | null = null;
  private optionsBox: HTMLDivElement | null = null;
  private photoIndex: PhotoIndex | null = null;
  private photoWhy = '';
  private dropped: string | null = null;
  private subject: LabSubject = { x: 0, z: 0, base: 1000, top: 2500, width: 2000 };
  private heaps: { x: number; z: number; cover: number }[] = [];
  /** The role swap: whether the subject's clouds were found by the cut (`clouds({ cut })`), not by ours' heaps. */
  private cutFramed = false;
  private pose: LabPose = { x: 0, y: 0, z: 0, yaw: 0, up: 0 };
  private readonly quat = [0, 0, 0, 1];
  private skyTimer: ReturnType<typeof setInterval> | null = null;
  private raf = 0;
  private approachT0 = -1;
  /** The turn the camera stands at (the asked one, or the clearest near it in "one cloud"), and the cover left on its line. */
  private turnNow = 90;
  private blockedNow = 0;
  /**
   * The dials best possible moved (`LAB_BEST`), each as it stood before (one that followed the quality follows it again): put back when it is
   * left or the lab closes; null while the game's drawing stands.
   */
  private bestBack: Map<string, HistoryState> | null = null;
  private busy = false;
  /**
   * Counted up at every close; a step records it as it starts (`stepGen`) and stops at its next check (`live`) once a close has
   * moved it, so nothing a step was still doing is written after the lab has given the game back.
   */
  private gen = 0;
  private stepGen = 0;
  /** What stood when the lab opened, given back when it closes: god mode, the dusk sun's height, the clouds' switch, his place, the eye's hold. */
  private before: { god: boolean; lowDeg: number; cloudsOn: boolean; at: [number, number, number]; planet: string; eyeHeld: boolean; dayHeld?: boolean; dayTime?: number | null } | null = null;
  /** Whether the eye's hold now is the lab's own. */
  private eyeByLab = false;
  private nextLine = 0;
  private lastFrame = 0;
  private frameMs = 16.7;
  private dialGroup = SHAPE_TAB;
  /** The page the types' own sliders stand on: which type, and Base or one of the ten hours and weathers. */
  private sheetPick: SheetType = 'cumulus';
  private situationPick = 'base';
  /** The heading whose hours and weathers were all asked for ("+ add for an hour or a weather"); '' for none. */
  private asked = '';
  /** What is typed in the find box, whether only the moved sliders are shown, and whether a shelf that starts shut was opened. */
  private findText = '';
  private onlyMoved = false;
  private shutOpen = false;
  private onlyButton: HTMLButtonElement | null = null;
  /**
   * The sliders' number fields: what is typed and not yet applied, by the slider's key (kept across every redraw of the panel, so a
   * step finishing while he types never takes it), the key of the field he is typing in, and the field each key has now.
   */
  private readonly drafts = new Map<string, string>();
  private typing: string | null = null;
  private readonly fields = new Map<string, HTMLInputElement>();
  /** Above nought while the panel is drawn again: a field taken out then is not left by him, so nothing is applied. */
  private rendering = 0;
  /**
   * The lab-and-menu build: the undo history of every slider of the panel (the planet viewer's way: a change a step a moment after it
   * stops moving, Ctrl+Z and Ctrl+Y over all of them, ↶ beside each through its own earlier values). The panel's, in memory: a reload
   * starts clean, and so does each opening.
   */
  private readonly history = new DialHistory();
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  /** Each slider's ↶ drawn now, by its key (enabled as the history stands). */
  private readonly backs = new Map<string, HTMLButtonElement>();
  /**
   * Each slider's words after its number drawn now, by key, written again from what stands (the check of step 3: a storm part's minutes
   * follow Storm lifetime and the other parts, so every row's are written again whenever any slider is set, not only its own).
   */
  private readonly units = new Map<string, () => void>();
  /** The lab's own sliders that are no dials, by key (their undo and their reset reach them whether drawn or not). */
  private readonly knobs = new Map<string, LabKnob>();
  /** The leave row's Pin: a sky kept is pinned to come back after a reload (the debug menu's own store). */
  private pinKeep = false;
  /** The place picker's world (its places listed), and each world's places once read. */
  private placeWorld = '';
  private readonly placeLists = new Map<string, LabPoi[] | null>();
  /** A step that travelled home when the lab closed (the next opening waits for it). */
  private homeward: Promise<void> | null = null;
  private drag: { x: number; y: number } | null = null;
  /** The free camera and the keys held for it; where the player was last put under it. */
  private readonly fly = new FlyCam();
  private readonly held = new Set<string>();
  private readonly flyAt = { x: 0, y: 0, z: 0 };
  private readonly noMouse = { mouseDX: 0, mouseDY: 0, locked: false };
  private playerSpot: [number, number] = [0, 0];
  private lastStep = 0;
  private readonly keys = (e: KeyboardEvent) => this.onKey(e);
  private readonly keysUp = (e: KeyboardEvent) => this.onKeyUp(e);
  private readonly blur = () => this.held.clear();
  private readonly dropOver = (e: DragEvent) => {
    e.preventDefault();
  };
  private readonly drop = (e: DragEvent) => this.onDrop(e);

  constructor(host: LabHost) {
    this.host = host;
    this.state = readLabState(this.readStore());
    this.fly.speed = LAB_FLY.speed;
    this.placeWorld = this.state.world;
    this.registerKnobs();
  }

  /**
   * `?lab=clouds`: past the select screen (its Play pressed, as the bench presses it), into a world, then open. `&stage=quiet` stands it
   * on the quiet stage by name (the pictures' and the bench's), `&stage=here` where the character comes in.
   */
  async boot(): Promise<void> {
    try {
      const want = new URLSearchParams(location.search).get('stage');
      if (want === 'quiet' || want === 'here') {
        this.state.place = want;
        this.save();
      }
    } catch {
      // no address to read (a stand-in): the kept place stands
    }
    const t0 = performance.now();
    while (!this.host.inWorld() && performance.now() - t0 < 600_000) {
      const start = document.querySelector('#start');
      const play = document.querySelector<HTMLButtonElement>('.cs-go .cs-play[data-act="play"]');
      if (start && !start.classList.contains('hidden') && !start.classList.contains('is-busy') && play) play.click();
      await wait(500);
    }
    if (this.host.inWorld()) await this.openLab();
  }

  /**
   * `__debug.lab(o)`: open (the default; `{ place: 'here' | 'quiet' }` first stands the stage there by name), `{ close: true }` (the
   * world's sky back; with `keep: true` this sky kept for play, and `pin: true` pinned to come back after a reload), or `{ state: true }`
   * for what it holds. `{ undo: true }` and `{ redo: true }` are Ctrl+Z and Ctrl+Y.
   */
  async console(o?: unknown): Promise<unknown> {
    const a = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
    if (a.close === true) {
      return this.closeLab(a.keep === true, a.pin === true);
    }
    if (a.state === true) return { open: this.open, state: this.state, place: labPlaceWords(this.state, this.before ? { planet: this.before.planet } : null), subject: this.subject, heaps: this.heaps, pose: this.pose, frameMs: Math.round(this.frameMs * 10) / 10, history: { undo: this.history.undone.length, redo: this.history.redone.length }, keptPin: this.host.keptPin?.() ?? null };
    if (a.undo === true || a.redo === true) {
      this.undoRedo(a.redo === true);
      return this.statusLine?.textContent ?? '';
    }
    if (a.place === 'here' || a.place === 'quiet') {
      this.state.place = a.place;
      this.save();
      if (this.open) await this.run(`standing the stage ${a.place === 'quiet' ? 'on the quiet stage' : 'where you stood'}`, () => this.restage());
    }
    if (!this.host.inWorld()) return 'enter a world first (or load the page with ?lab=clouds, which presses Play)';
    if (!this.open && this.busy) return 'the lab is still stopping its last step: ask again in a moment';
    if (!this.open) await this.openLab();
    return 'the cloud lab is open: H hides the panel, Esc stops the approach, Ctrl+Z and Ctrl+Y undo and redo the sliders, Defaults puts every dial back; Keep this sky or Back to the world\'s sky leaves it (__debug.lab({ close: true, keep: true, pin: true }))';
  }

  // ------------------------------------------------------------------------------------------------------------ the stage

  private async openLab(): Promise<void> {
    if (this.open || this.busy) return;
    // A close that travelled home is let finish first (it gives the world back before this takes it again).
    if (this.homeward) await this.homeward;
    if (this.open || this.busy) return;
    const d0 = D();
    let eyeHeld = false;
    try {
      const ex = (await d0.exposure()) as Any;
      eyeHeld = ex?.held !== null && ex?.held !== undefined && ex?.held !== false;
    } catch {
      // no eye to read: none held
    }
    let cloudsOn = true;
    try {
      cloudsOn = d0.clouds()?.on !== false;
    } catch {
      // the report refused: taken as on
    }
    // Whether the day's hour was held by hand before (the lab holds it at its own hour; leaving hands it back to the shared clock
    // unless it was held already).
    let dayHeld = false;
    let dayTime: number | null = null;
    try {
      const s = d0.sky({ motion: true });
      dayHeld = s?.held === true;
      // The hour he held, given back as it stood (the report's to a hundred-thousandth of the day, under a second).
      dayTime = dayHeld && typeof s?.time === 'number' && Number.isFinite(s.time) ? s.time : null;
    } catch {
      // no sky to read: taken as following the shared clock
    }
    this.before = { god: d0.god()?.on === true, lowDeg: SKY_HOURS.lowDeg, cloudsOn, at: this.host.playerAt(), planet: this.host.planetId(), eyeHeld, dayHeld, dayTime };
    this.open = true;
    // Each opening's history starts clean (the panel's, in memory).
    this.history.clear();
    this.placeWorld = this.state.place === 'place' ? this.state.world : this.host.planetId();
    // The lab opens at the sheets' Base (every situation's strength nought, Live off), on the page of the laid type's sliders.
    setSituationPreview({}, false);
    this.situationPick = 'base';
    this.sheetPick = SHEET_TYPES[PAGE_OF_TYPE[cloudTypeIndex(this.state.type)]] ?? this.sheetPick;
    this.dialGroup = this.sheetPick === 'cirrus' ? HIGH_TAB : SHAPE_TAB;
    this.lastFrame = 0;
    this.build();
    window.addEventListener('keydown', this.keys, true);
    window.addEventListener('keyup', this.keysUp, true);
    window.addEventListener('blur', this.blur);
    window.addEventListener('dragover', this.dropOver);
    window.addEventListener('drop', this.drop);
    try {
      document.exitPointerLock?.();
    } catch {
      // nothing held
    }
    const ui = document.getElementById('ui');
    if (ui) ui.style.visibility = 'hidden';
    this.loop();
    await this.withBusy('standing the stage', async () => {
      const d = D();
      d.god(true);
      d.weather(0);
      d.weather({ timeScale: 0 });
      d.clouds({ on: true });
      // The stage's world: where he stands (Here, the default: no travel), the quiet stage's, or the chosen place's.
      if (this.host.planetId() !== this.stageWorld()) await this.travel(this.stageWorld());
      await this.layType();
      await this.applyLight(false);
      await this.applyQuality();
      if (this.state.eyeHeld) {
        await d.exposure({ hold: true });
        this.eyeByLab = true;
        this.live();
      }
      await this.findSubject();
      await this.standCamera();
    });
    void this.loadPhotos();
  }

  /** A step's check after each wait: stops it (`LabClosed`) once the lab has closed under it. */
  private live(): void {
    if (!this.open || this.stepGen !== this.gen) throw new LabClosed('the lab closed');
  }

  /**
   * The sky the lab stands now, kept for play (`cloudKeep.ts`): its stack (the type it laid, or a preset's mix, at its cover, base and
   * thickness) and every dial of its tabs standing off its start, the sheets among them, best possible's own dials left out (they
   * go back as it closes) and the hero storm's (a storm stood by hand is the lab's own, and so are they). Null with no dials (no
   * WebGPU clouds).
   */
  private keptSkyNow(): KeptSky | null {
    const set = this.host.cloudDials();
    if (!set) return null;
    const skip = this.bestKeys();
    const only: DialSet = { helper: set.helper, shipped: set.shipped, groups: labGroupsOf(set).filter((g) => g.title !== HERO_GROUP).map((g) => ({ ...g, dials: g.dials.filter((d) => !skip.has(d.key)) })) };
    const tree = movedTree(only) as { tune?: Record<string, unknown> };
    const layer = labLayer(labTypeOf(this.state.type), this.layerOver());
    return { layers: [layer as unknown as Record<string, unknown>], tune: { ...(tree.tune ?? {}) } };
  }

  /**
   * Leave the lab. `keep` false, "Back to the world's sky" (the lab's close as it always was): the world's own layers, its level
   * following the weather, its clock and weather, and every dial and sheet as he moved them (the menu's Reset all, or Defaults here,
   * puts those back). `keep` true, "Keep this sky": the same, but the lab's stack, dials and sheets laid for play at his own place
   * (`clouds({ keep })`), and with `pin` pinned in the debug menu's store to be laid again after a reload. Either way what stood when
   * the lab opened comes back: his world (travelling home where the lab travelled), his place, god mode, the eye, the camera, the
   * hour and the sun. Never carried: the held clock, the sun, the camera, god mode, best possible, the preview strengths.
   */
  private closeLab(keep = false, pin = false): string {
    if (!this.open) return 'the cloud lab was not open';
    // What is kept is read while the lab still stands (best possible's own dials are left out by key).
    const kept = keep ? this.keptSkyNow() : null;
    this.open = false;
    this.gen++;
    this.approachT0 = -1;
    cancelAnimationFrame(this.raf);
    if (this.skyTimer) clearInterval(this.skyTimer);
    this.skyTimer = null;
    // The day runs again (a played world's day always runs).
    this.host.holdDay?.(false);
    window.removeEventListener('keydown', this.keys, true);
    window.removeEventListener('keyup', this.keysUp, true);
    window.removeEventListener('blur', this.blur);
    this.held.clear();
    window.removeEventListener('dragover', this.dropOver);
    window.removeEventListener('drop', this.drop);
    const d = D();
    this.leaveBest();
    // A storm stood by hand is the lab's own, whether by its buttons or from the console while it was open: let go as the lab closes, never carried
    // by Keep this sky.
    if (STORM_STAND[0] === STOOD_BY_HAND) d.clouds({ storm: null });
    this.stormLine = null;
    MATCH_HOLD.on = false;
    d.sky({ match: null });
    // The hour the lab held handed back (writing an hour holds the day; the lab's close long left it held, so the world stood at the
    // lab's sun after it). The match's let-go above releases the day, which then walked home from the lab's hour at the clock's catch-up
    // rate, a minute or more of the lab's sun running across the sky in play (the fixer's of 3 December): the world's own time is now
    // taken at the next update outright, or, where the day was held by hand before the lab opened, his held hour written back.
    const heldAt = this.before?.dayHeld && typeof this.before.dayTime === 'number' ? this.before.dayTime : null;
    if (this.host.dayBack) this.host.dayBack(heldAt);
    else if (!this.before?.dayHeld) d.sky();
    // Step 2's part B: the game's own strengths again (the sheets he moved stay, as every dial does).
    setSituationPreview({}, true);
    const b = this.before;
    this.before = null;
    if (b) SKY_HOURS.lowDeg = b.lowDeg;
    d.weather(null);
    d.weather({ timeScale: 1 });
    // The eye freed only where the lab held it and nothing held it before.
    if (this.eyeByLab && !b?.eyeHeld) void d.exposure({ hold: false });
    this.eyeByLab = false;
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = null;
    this.history.settle(performance.now(), true);
    // The sky: the world's own layers and its level following the weather again (the lab held it at none), or the lab's kept for play.
    const keptArgs = kept ? keptSkyArgs(kept) : null;
    const pinWords = keep && pin && keptArgs ? (this.host.pinKept?.(keptArgs) ?? 'no debug menu to pin it in') : '';
    const lay = () => {
      if (kept) D().clouds({ keep: kept });
      else D().clouds({ reset: true, level: null });
      if (b && !b.cloudsOn) D().clouds({ on: false });
    };
    const home = !!b && this.host.planetId() !== b.planet;
    if (!home) lay();
    if (b) {
      d.god(b.god);
      // Put back where he stood, on the world he stood on.
      if (!home) d.teleport(b.at[0], b.at[2]);
    }
    const ui = document.getElementById('ui');
    if (ui) ui.style.visibility = '';
    for (const n of [this.root, this.photoBox, this.overlay]) n?.remove();
    this.root = this.photoBox = this.overlay = null;
    if (this.dropped) URL.revokeObjectURL(this.dropped);
    this.dropped = null;
    // A lab that travelled takes him home: his world, then his place, then the sky laid there (an arrival lays the world's own first).
    if (home && b) this.homeward = this.goHome(b, lay).finally(() => (this.homeward = null));
    const sky = kept ? `this sky is kept for play (its layer, its dials and its sheets; the world's own clock and weather)${pinWords ? `, ${pinWords}` : ''}` : "the world's own sky is back (the dials and sheets you moved stay as they are: Defaults here, or Reset all in the ` menu, puts them back)";
    const back = home && b ? `travelling back to ${b.planet}, where you stood` : 'and you are back where you stood';
    return `the cloud lab is closed: ${sky}; the camera, the hour, the weather, god mode and the eye are as they were, ${back}`;
  }

  /** Home after a lab that travelled: his world, the weather's clock and god mode again (an arrival keeps neither), his place, his sky. */
  private async goHome(b: { god: boolean; at: [number, number, number]; planet: string }, lay: () => void): Promise<void> {
    const d = D();
    d.travel(b.planet);
    const t0 = performance.now();
    let seen = false;
    while (performance.now() - t0 < 900_000) {
      const loading = !!document.querySelector('#loading.on') || !this.host.inWorld();
      if (loading) seen = true;
      if (seen && !loading) break;
      if (!seen && performance.now() - t0 > 15_000) break;
      await wait(150);
      // Opened again meanwhile: that opening stands the stage, nothing more is done here.
      if (this.open) return;
    }
    if (this.open || this.host.planetId() !== b.planet) return;
    d.weather(null);
    d.weather({ timeScale: 1 });
    d.god(b.god);
    d.teleport(b.at[0], b.at[2]);
    lay();
  }

  private async travel(world: string): Promise<void> {
    this.say(`travelling to ${world}`);
    MATCH_HOLD.on = false;
    // (A storm stood by hand stays behind: its place is this world's.)
    if (STORM_STAND[0] === STOOD_BY_HAND) D().clouds({ storm: null });
    D().travel(world);
    const t0 = performance.now();
    let seen = false;
    while (performance.now() - t0 < 900_000) {
      const loading = !!document.querySelector('#loading.on') || !this.host.inWorld();
      if (loading) seen = true;
      if (seen && !loading) break;
      if (!seen && performance.now() - t0 > 15_000) break;
      await wait(150);
      this.live();
    }
    const d = D();
    d.god(true);
    d.weather(0);
    d.weather({ timeScale: 0 });
  }

  /** The player put down at a world place and the ground round it streamed (the world's queue quiet, capped at 20 s). */
  private async putPlayer(x: number, z: number): Promise<void> {
    this.live();
    D().teleport(x, z);
    this.playerSpot = [x, z];
    await frames(8);
    this.live();
    const t0 = performance.now();
    while (performance.now() - t0 < 20_000) {
      const p = D().gpu?.()?.warmUp?.pending;
      if (!p || ((p.items ?? 0) === 0 && (p.inFlight ?? 0) === 0)) break;
      await wait(100);
      this.live();
    }
  }

  /**
   * The stage's middle in the world's frame: Here, where he stood when the lab opened; the quiet stage's, or a chosen place's, in the
   * client's own frame as the map's places and the bench's `at.swg` are, turned into the world's.
   */
  private stage(): [number, number] {
    const s = this.state;
    if (s.place === 'here' && this.before) return [this.before.at[0], this.before.at[2]];
    const x = s.place === 'quiet' ? LAB_QUIET.stageX : s.stageX;
    const z = s.place === 'quiet' ? LAB_QUIET.stageZ : s.stageZ;
    return this.host.swgToWorld(x, z) ?? [0, 0];
  }

  /** The world the stage stands on (`labStageWorld`): Here's is where he opened the lab. */
  private stageWorld(): string {
    return labStageWorld(this.state, this.before?.planet ?? this.host.planetId());
  }

  /** The stage stood again where the place now says: the world travelled to where it differs, the type laid, the subject framed. */
  private async restage(): Promise<void> {
    if (this.host.planetId() !== this.stageWorld()) await this.travel(this.stageWorld());
    await this.layType();
    await this.findSubject();
    await this.standCamera();
    this.say(`the stage: ${labPlaceWords(this.state, this.before ? { planet: this.before.planet } : null)}`);
  }

  /** A world's named places, read once (the map window's own list); null where none could be read. */
  private async placesOfWorld(world: string): Promise<LabPoi[] | null> {
    if (this.placeLists.has(world)) return this.placeLists.get(world) ?? null;
    let list: LabPoi[] | null = null;
    try {
      list = this.host.placesOf ? await this.host.placesOf(world) : null;
    } catch {
      list = null;
    }
    this.placeLists.set(world, list);
    return list;
  }
  // ---------------------------------------------------------------------------------------------------------- the subject

  private async layType(): Promise<void> {
    this.live();
    const t = labTypeOf(this.state.type);
    // A storm stood by hand stays while the new sky holds its layer where the last one did (the lab's own storm layer after any type without one); the
    // Storm type and the mixes with storms in them are their own storm layer, so it is let go between those and the rest.
    const sky = labSky(labLayer(t, this.layerOver()), STORM_STAND[0] === STOOD_BY_HAND);
    if (STORM_STAND[0] === STOOD_BY_HAND && sky.findIndex((l) => l.types.includes('cumulonimbus')) !== STORM_STAND[1]) D().clouds({ storm: null });
    D().clouds({ layers: sky, level: 0, now: true });
    this.say(`laying ${t.label.toLowerCase()} and waiting for the clouds`);
    const t0 = performance.now();
    while (performance.now() - t0 < 60_000) {
      const r = D().clouds();
      if (r?.ready && r?.march?.pass?.drewLast) break;
      await wait(60);
      this.live();
    }
    await frames(3);
    this.renderDials();
  }

  /** The layer's own numbers where the state holds them (the cover's slider, the presets' base and thickness, a preset's mix). */
  private layerOver(): LabLayerOver | undefined {
    const s = this.state;
    const mix = s.mix ? labPresetOf(s.mix) : null;
    if (s.cover < 0 && s.base < 0 && s.thickness < 0 && !mix) return undefined;
    return {
      ...(s.cover >= 0 ? { cover: s.cover } : {}),
      ...(s.base >= 0 ? { base: s.base } : {}),
      ...(s.thickness >= 0 ? { thickness: s.thickness } : {}),
      ...(mix ? { types: mix.layer.types, ...(mix.layer.shares ? { shares: mix.layer.shares } : {}), ...(mix.layer.mixScale !== undefined ? { mixScale: mix.layer.mixScale } : {}) } : {}),
    };
  }

  /** The cut's dials that stand off their starts, for a view's bench line; null where every one stands at its start. */
  private recipeMoved(): Record<string, number> | null {
    const out: Record<string, number> = {};
    for (const k of Object.keys(RECIPE_START) as (keyof typeof RECIPE_START)[]) if (RECIPE_TUNE[k] !== RECIPE_START[k]) out[k] = RECIPE_TUNE[k];
    return Object.keys(out).length ? out : null;
  }

  /** The preset the cut and the stage stand at now, or '' where none does (every dial at its start but the preset's own). */
  private presetNow(): string {
    const s = this.state;
    for (const p of LAB_RECIPE_PRESETS) {
      const mix = p.layer.types.length > 1 ? p.id : '';
      if (s.type !== p.layer.types[0] || s.mix !== mix || s.base !== p.layer.base || s.thickness !== p.layer.thickness || s.cover !== p.cover) continue;
      const m = this.recipeMoved() ?? {};
      const keys = new Set([...Object.keys(m), ...Object.keys(p.recipe)]);
      if ([...keys].every((k) => (k in p.recipe ? RECIPE_TUNE[k as keyof typeof RECIPE_TUNE] === p.recipe[k] : false))) return p.id;
    }
    return '';
  }

  /** The cut's preset: every dial at its start and then the preset's own; its layer (a mix of types where it has one) at its cover; the field framed. */
  private async applyRecipePreset(id: string): Promise<void> {
    const p = labPresetOf(id);
    if (!p) return;
    this.state.type = p.layer.types[0];
    this.state.mix = p.layer.types.length > 1 ? p.id : '';
    this.state.base = p.layer.base;
    this.state.thickness = p.layer.thickness;
    this.state.cover = p.cover;
    this.state.heap = 0;
    this.state.subject = p.subject ?? 'field';
    this.save();
    D().clouds({ tune: { recipe: { ...RECIPE_START, ...p.recipe } } });
    this.say(`${p.label}: laying the cut`);
    const said = await recipeDrawn();
    this.live();
    await this.layType();
    await this.findSubject();
    await this.standCamera();
    this.say(`${p.label}: ${said}`);
  }

  /** A look of the high clouds: its sliders on the Cirrus page (one step of the history), and cirrus alone laid at its cover where it does not stand so. */
  private async applyIcePreset(id: string): Promise<void> {
    const p = LAB_ICE_PRESETS.find((x) => x.id === id);
    if (!p) return;
    const keys = LAB_ICE_KEYS.map((k) => `tune.sheets.cirrus.base.${k}`);
    const before = keys.map((k) => this.stateOfKey(k));
    layIceLook(p);
    const changes = keys.flatMap((key, i): HistoryChange[] => {
      const from = before[i];
      const to = this.stateOfKey(key);
      return from && to ? [{ key, from, to }] : [];
    });
    this.history.changedTogether(changes, performance.now());
    this.dialGroup = HIGH_TAB;
    const s = this.state;
    if (s.type !== 'cirrus' || s.mix || s.cover !== p.cover || s.base >= 0 || s.thickness >= 0) {
      s.type = 'cirrus';
      s.mix = '';
      s.cover = p.cover;
      s.base = -1;
      s.thickness = -1;
      s.heap = 0;
      this.save();
      await this.layType();
      await this.findSubject();
      await this.standCamera();
    }
    this.say(`the high clouds: ${p.label.toLowerCase()} (their sliders: Dials, Artistic, High clouds)`);
  }

  /** Whether a type is laid as separate heaps (its cells), so "one cloud" can frame a heap's own middle. */
  private isHeapType(type: string): boolean {
    return (CLOUD_TYPE_TUNE[type as CloudTypeId]?.cells ?? 0) >= 1;
  }

  /**
   * The layer as the run lays it now: its base and top (world heights), its cells' size and the clouds' one scale (step 2's part A:
   * the report's base and top are the stack's, already at the scale; its cell size is the layer's own, so the world's is the scale
   * times it, and the lab's framing lengths go through the same door).
   */
  private layerNow(): { base: number; top: number; cellSize: number; scale: number } {
    let scale = 1;
    try {
      const rep = D().clouds();
      scale = typeof rep?.scale?.now === 'number' ? rep.scale.now : 1;
      const L = rep?.layers?.[0];
      if (L && typeof L.base === 'number' && typeof L.top === 'number') return { base: L.base, top: L.top, cellSize: scale * (typeof L.cellSize === 'number' ? L.cellSize : 1600), scale };
    } catch {
      // the report refused: the type's own numbers
    }
    const t = labTypeOf(this.state.type);
    const g = this.host.heightAt(this.stage()[0], this.stage()[1]);
    const base = this.state.base >= 0 ? this.state.base : t.base;
    const thick = this.state.thickness >= 0 ? this.state.thickness : t.thickness;
    return { base: g + scale * base, top: g + scale * (base + thick), cellSize: scale * 1600, scale };
  }

  /**
   * The subject: for a heap type in "one cloud", the heap round the stage with the most cover, or the next ones (`heap`), as the
   * clouds helper's own read of the map finds them (`clouds({ cells })`: the candidate heaps on the heaps' lattice round the
   * camera, then the cover at each); else the stage's middle and the field round it.
   */
  private async findSubject(): Promise<void> {
    const L = this.layerNow();
    const spacing = L.cellSize * (CLOUD_MAP_TUNE.heapCells ?? 2);
    this.heaps = [];
    this.cutFramed = false;
    if (this.state.subject === 'one' && this.isHeapType(this.state.type) && RECIPE_TUNE.heapsDraw <= 0) {
      // The role swap: with the heaps drawing nothing the noise draws every cloud, so the clouds are found where the cut lets his
      // red through (`clouds({ cut })` over a grid round the stage), nearest first (`nearestCutClouds`).
      const [sx, sz] = this.stage();
      const g = this.host.heightAt(sx, sz);
      this.writeHold({ x: sx, y: g + 60, z: sz, yaw: 0, up: 10 });
      await frames(6);
      this.live();
      try {
        // (The grid's reach and step at the clouds' scale: a cloud of his is the scale times his size.)
        const reach = LAB_CUT_REACH * L.scale;
        const step = LAB_CUT_STEP * L.scale;
        const a = (await D().clouds({ cut: { at: cutGridOf(sx, sz, reach, step), layer: 0 } })) as Any;
        this.live();
        this.heaps = nearestCutClouds(a?.places ?? [], sx, sz, step);
        // A clear region (some 72 km across at a cumulus) can hold the stage: then a coarser grid four times as far.
        if (!this.heaps.length) {
          const b = (await D().clouds({ cut: { at: cutGridOf(sx, sz, 4 * reach, 4 * step), layer: 0 } })) as Any;
          this.live();
          this.heaps = nearestCutClouds(b?.places ?? [], sx, sz, 4 * step);
        }
        this.cutFramed = true;
      } catch (e) {
        if (e instanceof LabClosed) throw e;
        this.say(`the cut could not be read (${String(e).slice(0, 80)}): framing the stage's middle`);
      }
    } else if (this.state.subject === 'one' && this.isHeapType(this.state.type)) {
      // The camera over the stage's middle first: the candidates are read round the camera.
      const g = this.host.heightAt(this.stage()[0], this.stage()[1]);
      this.writeHold({ x: this.stage()[0], y: g + 60, z: this.stage()[1], yaw: 0, up: 10 });
      await frames(6);
      this.live();
      try {
        const a = (await D().clouds({ cells: { at: [[this.stage()[0], this.stage()[1]]], layer: 0 } })) as Any;
        this.live();
        const cands: [number, number][] = (a?.heaps ?? []).map((h: Any) => h.world as [number, number]).filter((w: Any) => Array.isArray(w));
        if (cands.length) {
          const b = (await D().clouds({ cells: { at: cands, layer: 0 } })) as Any;
          this.live();
          const rows: Any[] = b?.places ?? [];
          this.heaps = rows
            .map((r) => ({ x: r.at[0] as number, z: r.at[1] as number, cover: Number((r.card ?? r.twin)?.[0] ?? 0) }))
            .filter((h) => h.cover > 0.02)
            .sort((p, q) => q.cover - p.cover);
        }
      } catch (e) {
        if (e instanceof LabClosed) throw e;
        this.say(`the heaps could not be read (${String(e).slice(0, 80)}): framing the stage's middle`);
      }
    }
    const h = this.heaps.length ? this.heaps[Math.min(this.state.heap, this.heaps.length - 1)] : null;
    this.subject = h
      ? { x: h.x, z: h.z, base: L.base, top: L.top, width: this.cutFramed ? LAB_CUT_WIDTH * L.scale : 0.6 * spacing }
      : { x: this.stage()[0], z: this.stage()[1], base: L.base, top: L.top, width: Math.max(4000, 2 * spacing) };
    this.renderPanel();
  }

  // ------------------------------------------------------------------------------------------------------------- the camera

  private sunDir(): number[] {
    const s = AIR.frame.sunDir;
    return [s.x, s.y, s.z];
  }

  private writeHold(p: LabPose, fromFly = false): void {
    // Nothing held once the lab has closed (a step stopping, the last frame of the approach).
    if (!this.open) return;
    this.pose = p;
    // A camera put anywhere but by the flight itself hands the flight its look and stops it there, so flying on starts from it.
    if (!fromFly) {
      this.fly.yaw = p.yaw;
      this.fly.pitch = (-p.up * Math.PI) / 180;
      this.fly.stop();
    }
    const d = lookOf(p);
    quatLooking(d, this.quat);
    const h = MATCH_HOLD;
    h.name = 'cloud lab';
    h.x = p.x;
    h.y = p.y;
    h.z = p.z;
    h.qx = this.quat[0];
    h.qy = this.quat[1];
    h.qz = this.quat[2];
    h.qw = this.quat[3];
    h.fov = this.state.fov;
    h.on = true;
  }

  /**
   * In "one cloud", the turn round the subject with the clearest line to it: the asked turn and every 15 degrees round, the
   * map's cover read along each line through the layer's band (`sightSamples`, `clouds({ cells })`), the clearest taken, a turn
   * farther from the asked one costing a little (`clearestTurn`). Elsewhere the asked turn.
   */
  private async clearTurn(cam: LabCamera): Promise<number> {
    const asked = this.state.rot;
    if (this.state.subject !== 'one' || !this.heaps.length || cam === 'under' || cam === 'inside') return asked;
    const turns: number[] = [asked];
    for (let k = 1; k <= 12; k++) turns.push(asked + 15 * k, asked - 15 * k);
    const sun = this.sunDir();
    const ground = (x: number, z: number) => this.host.heightAt(x, z);
    const lines = turns.map((r) => sightSamples(frameCamera(cam, this.subject, sun, r, this.state.zoom, ground), this.subject, 8));
    const all = lines.flat();
    if (!all.length) return asked;
    // The camera over the subject while the map is read round it.
    this.writeHold({ x: this.subject.x, y: ground(this.subject.x, this.subject.z) + 60, z: this.subject.z, yaw: this.pose.yaw, up: 10 });
    await frames(4);
    this.live();
    try {
      // The role swap: where the cut finds the clouds, what blocks a line is the cut's own cloud along it (its score over nought, a
      // tenth of the red's range counted whole), not ours' heaps.
      const r = (this.cutFramed ? await D().clouds({ cut: { at: all, layer: 0 } }) : await D().clouds({ cells: { at: all, layer: 0 } })) as Any;
      this.live();
      const rows: Any[] = r?.places ?? [];
      let i = 0;
      const blocked = lines.map((pts) => {
        let sum = 0;
        for (let k = 0; k < pts.length; k++, i++) sum += this.cutFramed ? Math.min(1, Math.max(0, Number(rows[i]?.score ?? 0) * 10)) : Number((rows[i]?.card ?? rows[i]?.twin)?.[0] ?? 0);
        return sum;
      });
      const best = clearestTurn(turns, blocked);
      this.blockedNow = Math.round(blocked[turns.indexOf(best)] * 100) / 100;
      return best;
    } catch (e) {
      if (e instanceof LabClosed) throw e;
      return asked;
    }
  }

  private async standCamera(): Promise<void> {
    this.approachT0 = -1;
    const cam = this.state.camera;
    this.blockedNow = 0;
    this.turnNow = await this.clearTurn(cam);
    const pose = frameCamera(cam, this.subject, this.sunDir(), this.turnNow, this.state.zoom, (x, z) => this.host.heightAt(x, z));
    // The player is put under the camera, so the ground it sees nearest is streamed whole; inside and on the approach, at the
    // stage's middle.
    const under = cam !== 'inside' && cam !== 'approach';
    await this.putPlayer(under ? pose.x : this.stage()[0], under ? pose.z : this.stage()[1]);
    if (cam === 'ground' || cam === 'under') {
      // The ground's height read again once it has streamed, and the look aimed again from there.
      pose.y = this.host.heightAt(pose.x, pose.z) + 30;
      if (cam === 'ground') pose.up = pitchTo(pose.y, this.subject.base + 0.4 * (this.subject.top - this.subject.base), Math.sqrt((pose.x - this.subject.x) ** 2 + (pose.z - this.subject.z) ** 2));
    }
    this.writeHold(pose);
    if (cam === 'approach') this.approachT0 = performance.now();
    const turned = Math.round(this.turnNow - this.state.rot);
    this.say(
      `${LAB_CAMERAS.find((c) => c.id === cam)?.label ?? cam}${this.heaps.length && this.state.subject === 'one' ? `, heap ${Math.min(this.state.heap, this.heaps.length - 1) + 1} of ${this.heaps.length}` : ''}` +
        (turned ? `; turned ${turned > 0 ? '+' : ''}${turned}° round from the asked side for a clear view` : '') +
        (this.blockedNow > 0.5 ? '; other clouds still stand in the way (Next cloud, or a lower cover)' : ''),
    );
  }

  private loop(): void {
    const f = (t: number) => {
      if (!this.open) return;
      if (this.lastFrame) this.frameMs += (t - this.lastFrame - this.frameMs) * 0.1;
      // (A tab left and come back to is one long frame: the storm goes on from where it was left.)
      if (this.lastFrame) this.stormStep(Math.min(0.25, (t - this.lastFrame) / 1000));
      this.lastFrame = t;
      this.flyStep(t);
      if (this.approachT0 >= 0) {
        const k = (t - this.approachT0) / (APPROACH.seconds * 1000);
        this.writeHold(approachAt(k, this.subject, this.sunDir(), this.turnNow));
        if (k >= 1) this.approachT0 = -1;
      }
      if (this.frameLine && t >= this.nextLine) {
        this.nextLine = t + 500;
        this.stormShow();
        const dist = Math.round(Math.sqrt((this.pose.x - this.subject.x) ** 2 + (this.pose.z - this.subject.z) ** 2));
        this.frameLine.textContent = `frame ${this.frameMs.toFixed(1)} ms · ${(dist / 1000).toFixed(1)} km from the subject · camera ${Math.round(this.pose.y)} m · flying ${Math.round(this.fly.speed)} m/s (wheel)`;
      }
      this.raf = requestAnimationFrame(f);
    };
    this.raf = requestAnimationFrame(f);
  }

  // -------------------------------------------------------------------------------------------------------------- the light

  private async applyLight(restand = true): Promise<void> {
    const l = labLightOf(this.state.light);
    const hour = l.hour === 'noon' ? 'noon' : 'dusk';
    const set = () => {
      SKY_HOURS.lowDeg = this.state.lowDeg;
      D().sky(hour);
      // Step 2's part B fix: the day stopped on the hour, so the sun stands exactly there whenever the framing reads it (it walked on
      // up to half a second of the day between writes, and the same view stood up to a metre apart from run to run).
      this.host.holdDay?.(true);
    };
    if (!this.open) return;
    set();
    if (this.skyTimer) clearInterval(this.skyTimer);
    // Set again every half second while the lab stands, as the bench's stand does (a travel's arrival lets the day run again).
    this.skyTimer = setInterval(set, 500);
    await frames(4);
    this.live();
    if (restand) await this.standCamera();
  }

  private hourNow(): 'noon' | 'dusk' {
    return labLightOf(this.state.light).hour;
  }

  // ------------------------------------------------------------------------------------------------------------ the quality

  private async applyQuality(): Promise<void> {
    // Once closed the dials are the game's: nothing moved again.
    if (!this.open) return;
    if (this.state.quality === 'best') {
      if (!this.bestBack) {
        this.bestBack = new Map();
        for (const key of BEST_KEYS) {
          const s = this.stateOfKey(key);
          if (s) this.bestBack.set(key, s);
        }
      }
      D().clouds({ tune: LAB_BEST });
    } else this.leaveBest();
    await frames(2);
    this.live();
  }

  /** Best possible's dials back as each stood before it. */
  private leaveBest(): void {
    for (const [key, s] of this.bestBack ?? []) this.putKeyState(key, s);
    this.bestBack = null;
  }

  // ------------------------------------------------------------------------------------------------------------- the photos

  private async loadPhotos(): Promise<void> {
    try {
      const r = await fetch(`${PHOTOS}lab.json`, { cache: 'no-store' });
      const j = (await r.json()) as Partial<PhotoIndex> & { why?: string };
      if (Array.isArray(j.questions)) this.photoIndex = { questions: j.questions };
      else this.photoWhy = j.why ?? 'the pictures folder answered nothing';
    } catch (e) {
      this.photoWhy = `the pictures could not be read: ${String(e).slice(0, 120)}`;
    }
    this.renderPhoto();
    this.renderPanel();
  }

  private onDrop(e: DragEvent): void {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (!f || !f.type.startsWith('image/')) return;
    if (this.dropped) URL.revokeObjectURL(this.dropped);
    this.dropped = URL.createObjectURL(f);
    this.state.photoCode = '';
    this.save();
    this.renderPhoto(f.name);
  }

  // --------------------------------------------------------------------------------------------------------------- the keys

  private onKey(e: KeyboardEvent): void {
    if (!this.open) return;
    const t = e.target as HTMLElement | null;
    // Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo, over every slider in the order he moved them (the planet viewer's keys); a number
    // field being typed in keeps its own undo of what is typed in it.
    const typing = !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range' && (t as HTMLInputElement).type !== 'checkbox'));
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY') && !typing) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.undoRedo(e.code === 'KeyY' || e.shiftKey);
      return;
    }
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    // The flight's keys are the lab's while it is open: the player never walks under them.
    if (FLY_KEYS.has(e.code)) {
      this.held.add(e.code);
      this.approachT0 = -1;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'h') {
      this.state.panel = !this.state.panel;
      this.save();
      if (this.root) this.root.classList.toggle('clab-hidden', !this.state.panel);
    } else if (k === 'escape' && this.approachT0 >= 0) {
      this.approachT0 = -1;
      this.say('the approach stopped where it was');
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (!this.open || !FLY_KEYS.has(e.code)) return;
    this.held.delete(e.code);
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  /** The look turned by a drag on the picture, at the editor's own feel (its 0.0025 a pixel times the look dial). */
  private lookBy(dx: number, dy: number): void {
    const k = 0.0025 * EDITOR_TUNE.cam.look;
    const lim = Math.PI / 2 - EDITOR_TUNE.cam.pitchMargin;
    this.fly.yaw -= dx * k;
    this.fly.pitch = Math.min(lim, Math.max(-lim, this.fly.pitch + dy * k));
    this.writeHold({ x: this.pose.x, y: this.pose.y, z: this.pose.z, yaw: this.fly.yaw, up: (-this.fly.pitch * 180) / Math.PI }, true);
  }

  /**
   * One frame of flight: the editor's own step over the keys held, the camera kept 2 m over the ground, and once the flight has
   * come to rest more than 1.5 km from where the player was last put, the player put under it so the ground there streams.
   */
  private flyStep(t: number): void {
    const dt = this.lastStep ? Math.min(0.1, (t - this.lastStep) / 1000) : 0;
    this.lastStep = t;
    const h = this.held;
    const flying = h.size > 0 || this.fly.moving > 0.05;
    if (!flying || this.approachT0 >= 0 || this.busy) {
      if (!flying && !this.busy && Math.sqrt((this.pose.x - this.playerSpot[0]) ** 2 + (this.pose.z - this.playerSpot[1]) ** 2) > 1500) {
        this.playerSpot = [this.pose.x, this.pose.z];
        D().teleport(this.pose.x, this.pose.z);
      }
      return;
    }
    const a = this.fly.ask;
    a.fwd = (h.has('KeyW') ? 1 : 0) - (h.has('KeyS') ? 1 : 0);
    a.side = (h.has('KeyD') ? 1 : 0) - (h.has('KeyA') ? 1 : 0);
    a.up = (h.has('KeyE') || h.has('Space') ? 1 : 0) - (h.has('KeyQ') || h.has('KeyX') ? 1 : 0);
    a.fast = h.has('ShiftLeft') || h.has('ShiftRight');
    a.slow = h.has('AltLeft') || h.has('AltRight');
    a.look = false;
    const at = this.flyAt;
    at.x = this.pose.x;
    at.y = this.pose.y;
    at.z = this.pose.z;
    this.fly.step(dt, this.noMouse, at);
    const floor = this.host.heightAt(at.x, at.z) + 2;
    if (at.y < floor) at.y = floor;
    this.writeHold({ x: at.x, y: at.y, z: at.z, yaw: this.fly.yaw, up: (-this.fly.pitch * 180) / Math.PI }, true);
  }

  private async pick(row: LabOption, v: string): Promise<void> {
    const words = await row.set(v);
    this.say(`${row.label}: ${v}${words.length ? ` (${words.join('; ')})` : ''}`);
    this.renderOptions();
    this.renderDials();
  }

  // ------------------------------------------------------------------------------------------------------------ the drawing

  private build(): void {
    ensureStyle();
    const overlay = el('div', 'clab-overlay');
    overlay.title = 'Fly as in the map editor: W A S D, E or Space up, Q or X down, Shift faster, Alt slower, the wheel sets the speed; hold the mouse button and drag to look';
    overlay.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY };
      overlay.setPointerCapture(e.pointerId);
      this.approachT0 = -1;
    });
    overlay.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag = { x: e.clientX, y: e.clientY };
      this.lookBy(dx, dy);
    });
    overlay.addEventListener('pointerup', () => {
      this.drag = null;
    });
    overlay.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        // The flight's speed, a notch at a time, as the map editor's wheel steps it.
        this.fly.speed = stepSpeed(this.fly.speed, e.deltaY < 0 ? 1 : -1, LAB_FLY);
      },
      { passive: false },
    );
    document.body.appendChild(overlay);
    this.overlay = overlay;
    const photo = el('div', 'clab-photo');
    document.body.appendChild(photo);
    this.photoBox = photo;
    const root = el('div', 'clab-panel');
    if (!this.state.panel) root.classList.add('clab-hidden');
    document.body.appendChild(root);
    this.root = root;
    this.renderPanel();
    this.renderPhoto();
  }

  private renderPanel(): void {
    const root = this.root;
    if (!root) return;
    this.rendering++;
    try {
      this.drawPanel(root);
    } finally {
      this.rendering--;
    }
    this.refocus();
  }

  private drawPanel(root: HTMLElement): void {
    root.textContent = '';
    const head = el('div', 'clab-head');
    head.appendChild(el('b', '', 'Cloud lab'));
    const tools = el('span', 'clab-tools');
    const undo = el('button', 'clab-x clab-undo', '↶');
    undo.title = 'undo the last change of any slider (Ctrl+Z)';
    undo.onclick = () => this.undoRedo(false);
    const redo = el('button', 'clab-x clab-redo', '↷');
    redo.title = 'redo what was undone (Ctrl+Y or Ctrl+Shift+Z)';
    redo.onclick = () => this.undoRedo(true);
    const defaults = el('button', 'clab-x', 'Defaults');
    defaults.title =
      "every dial of every tab back to its start, one step Ctrl+Z takes back; the cloud, its cover, the place, the camera, the sun and the quality stay as they are (a type's button puts its own layer and cover back)";
    defaults.onclick = () => void this.run('putting every dial back to its start', () => this.defaults());
    tools.append(undo, redo, defaults);
    head.appendChild(tools);
    root.appendChild(head);
    // Leaving: this sky kept for play (and pinned to come back after a reload), or the world's own sky back.
    const leave = el('div', 'clab-row clab-leave');
    const keepB = el('button', 'clab-b', 'Keep this sky');
    keepB.title =
      "leave the lab and play in this sky at your own place: its layer (the type or the preset laid, at its cover), every dial of the tabs and every type's sheets, with the world's own clock and weather; never the lab's held clock, its sun, the camera or god mode. It holds until a travel, or Reset all in the ` menu's clouds";
    keepB.onclick = () => this.closeLab(true, this.pinKeep);
    const backB = el('button', 'clab-b', "Back to the world's sky");
    backB.title = "leave the lab with the world's own layers, level, clock and weather (the lab's close as it always was; the dials and sheets you moved stay moved until Defaults or Reset all)";
    backB.onclick = () => this.closeLab(false, false);
    const pinL = el('label', 'clab-check clab-pin');
    const pinBox = el('input');
    pinBox.type = 'checkbox';
    pinBox.checked = this.pinKeep;
    pinBox.onchange = () => {
      this.pinKeep = pinBox.checked;
    };
    const pinned = this.host.keptPin?.() ?? null;
    pinL.append(pinBox, document.createTextNode(` Pin (kept across reloads, the \` menu's Pinned list)${pinned ? ': a kept sky is pinned now' : ''}`));
    leave.append(keepB, backB, pinL);
    if (pinned && this.host.pinKept) {
      const unpin = el('button', 'clab-x', 'Unpin');
      unpin.title = "the kept sky pinned in the ` menu's store comes back no more after a reload (it stays in play until a travel or Reset all)";
      unpin.onclick = () => {
        this.say(this.host.pinKept?.(null) ?? '');
        this.renderPanel();
      };
      leave.appendChild(unpin);
    }
    root.appendChild(leave);
    this.statusLine = el('div', 'clab-status', this.statusLine?.textContent ?? '');
    root.appendChild(this.statusLine);
    this.frameLine = el('div', 'clab-frame', '');
    root.appendChild(this.frameLine);

    // The place
    this.drawPlace(root);

    // The subject
    const sub = this.section(root, 'Cloud', 'One type alone, as the review laid it. One cloud frames a heap; the field frames the stage.');
    sub.appendChild(this.buttons(LAB_TYPES.map((t) => ({ id: t.type, label: t.label, note: t.type })), this.state.mix ? '' : this.state.type, (v) => this.run(`laying ${v}`, async () => {
      this.state.type = v;
      this.state.heap = 0;
      this.state.cover = -1;
      this.state.base = -1;
      this.state.thickness = -1;
      this.state.mix = '';
      this.save();
      await this.layType();
      await this.findSubject();
      await this.standCamera();
    })));
    const knob = (key: string) => this.knobs.get(key)!;
    sub.appendChild(this.slider('Cover', "the layer's cover, 0 clear to 1 overcast (the type's own to start, where ↺ puts it); lower thins the field so one cloud stands clear", 0.05, 1, 0.01, () => knob('lab.cover').get(), (v) => knob('lab.cover').set(v), { key: 'lab.cover' }));
    const heapType = this.isHeapType(this.state.type);
    sub.appendChild(this.buttons([{ id: 'one', label: 'One cloud', note: heapType ? 'a heap of its own, framed' : 'this type lies in a deck: the field is framed' }, { id: 'field', label: 'The field', note: 'the stage and the clouds round it' }], this.state.subject, (v) => this.run('framing', async () => {
      this.state.subject = v as LabState['subject'];
      this.save();
      await this.findSubject();
      await this.standCamera();
    })));
    if (heapType && this.state.subject === 'one') {
      const n = el('button', 'clab-b', this.heaps.length ? `Next cloud (${Math.min(this.state.heap, this.heaps.length - 1) + 1} of ${this.heaps.length})` : 'Find a cloud');
      n.title = 'another heap round the stage, by how much cover it has';
      n.onclick = () => void this.run('the next cloud', async () => {
        if (this.heaps.length) this.state.heap = (this.state.heap + 1) % this.heaps.length;
        this.save();
        await this.findSubject();
        await this.standCamera();
      });
      sub.appendChild(n);
    }

    // The camera
    const cam = this.section(root, 'Camera', 'Fly as in the map editor: W A S D, E or Space up, Q or X down, Shift faster, Alt slower, the wheel sets the speed, and hold the mouse button on the picture and drag to look. These jump to views matched to how your photos were taken.');
    cam.appendChild(this.buttons(LAB_CAMERAS.map((c) => ({ id: c.id, label: c.label, note: c.note })), this.state.camera, (v) => this.run('moving the camera', async () => {
      this.state.camera = v as LabCamera;
      this.save();
      await this.standCamera();
    })));
    cam.appendChild(this.slider('Distance', 'the framing distance, a share of its start', 0.3, 4, 0.05, () => knob('lab.zoom').get(), (v) => knob('lab.zoom').set(v), { key: 'lab.zoom', unit: '×' }));
    cam.appendChild(this.slider('Field of view', 'degrees, top to bottom', 20, 90, 1, () => knob('lab.fov').get(), (v) => knob('lab.fov').set(v), { key: 'lab.fov', unit: '°' }));

    // The light
    const light = this.section(root, 'Light', 'The sun is held at its hour; the view is turned round the cloud to put the sun where the light wants it.');
    light.appendChild(this.buttons(LAB_LIGHTS.map((l) => ({ id: l.id, label: l.label, note: l.note })), this.state.light, (v) => this.run('setting the light', async () => {
      const l = labLightOf(v);
      this.state.light = l.id;
      this.state.lowDeg = l.lowDeg;
      this.state.rot = l.rot;
      this.save();
      await this.applyLight();
    })));
    if (this.hourNow() === 'dusk') {
      light.appendChild(this.slider('Sun height', "degrees over the horizon (↺: the light's own)", 0, 50, 0.5, () => knob('lab.lowDeg').get(), (v) => knob('lab.lowDeg').set(v), { key: 'lab.lowDeg', unit: '°' }));
    }
    light.appendChild(this.slider('Sun side', "the view turned from the sun: 0 faces it, 90 has it to the side, 180 behind you (↺: the light's own)", -180, 180, 5, () => knob('lab.rot').get(), (v) => knob('lab.rot').set(v), { key: 'lab.rot', unit: '°' }));
    const eye = el('label', 'clab-check');
    const eyeBox = el('input');
    eyeBox.type = 'checkbox';
    eyeBox.checked = this.state.eyeHeld;
    eyeBox.onchange = () => {
      this.state.eyeHeld = eyeBox.checked;
      this.save();
      void D().exposure({ hold: eyeBox.checked });
    };
    eye.append(eyeBox, document.createTextNode(' Hold the exposure where it is (so two options compare at one brightness)'));
    light.appendChild(eye);

    // The quality
    const q = this.section(root, 'Quality', 'Best possible shows what the cloud is; game shows what the game makes of it. Alike means the drawing is fine.');
    q.appendChild(this.buttons(LAB_QUALITIES.map((x) => ({ id: x.id, label: x.label, note: x.note })), this.state.quality, (v) => this.run('changing the quality', async () => {
      this.state.quality = v as LabQuality;
      this.save();
      await this.applyQuality();
      this.renderDials();
    })));

    // The photo
    const ph = this.section(root, 'Your photo', 'Pick a question to see its pictures beside the cloud, or drag any picture onto the game.');
    if (this.photoIndex) {
      const sel = el('select', 'clab-select');
      sel.appendChild(new Option('(none)', ''));
      for (const qn of this.photoIndex.questions) sel.appendChild(new Option(`${qn.code}  ${qn.title}`, qn.code));
      sel.value = this.state.photoCode;
      sel.onchange = () => {
        this.state.photoCode = sel.value;
        this.state.photoIndex = 0;
        this.save();
        this.renderPhoto();
        this.renderPanel();
      };
      ph.appendChild(sel);
      const qn = this.photoIndex.questions.find((x) => x.code === this.state.photoCode);
      if (qn) {
        ph.appendChild(this.buttons(qn.pictures.map((p, i) => ({ id: String(i), label: String(i + 1), note: p.name })), String(this.state.photoIndex), (v) => {
          this.state.photoIndex = Number(v);
          this.save();
          this.renderPhoto();
          this.renderPanel();
        }));
      }
    } else {
      ph.appendChild(el('div', 'clab-note', this.photoWhy || 'reading the pictures…'));
    }
    ph.appendChild(this.slider('Photo size', "a share of the screen's width", 15, 70, 1, () => knob('lab.photoSize').get(), (v) => knob('lab.photoSize').set(v), { key: 'lab.photoSize', unit: '%' }));

    // The presets (and any wave's rows to compare)
    const op = this.section(root, 'Presets', 'The first row lays its cloud and sets every dial of his recipe to its start and then its own; High clouds shows each picture of the ice by itself, or the mixture. A button stays lit while its preset stands.');
    this.optionsBox = el('div');
    op.appendChild(this.optionsBox);
    this.renderOptions();

    // The dials
    const di = this.section(root, 'Dials', "The clouds' own sliders. Type a number in a box and press Enter (or click away) to set it exactly; Defaults, at the top, puts every one back. Copy line gives the line to paste back to me.");
    di.appendChild(this.findRow());
    this.dialsBox = el('div');
    di.appendChild(this.dialsBox);
    this.renderDials();

    // Out
    const ex = this.section(root, 'Keep', 'Copy view writes this view in the bench\'s own form, so I can take the same picture.');
    const row = el('div', 'clab-row');
    const line = el('button', 'clab-b', 'Copy line');
    line.onclick = () => this.copy(this.dialLine() || '(no dial has moved)');
    const view = el('button', 'clab-b', 'Copy view');
    view.onclick = () => this.copy(JSON.stringify(this.viewNow(), null, 1));
    row.append(line, view);
    ex.appendChild(row);
    this.out = el('textarea', 'clab-out');
    this.out.readOnly = true;
    this.out.rows = 3;
    ex.appendChild(this.out);
  }

  /**
   * The Place section: Here (where he stood when he opened the lab, the default: no travel), the quiet stage (Tatooine's empty east, the
   * pictures' and the bench's by name), or any world and one of the game's own named places on it (the map window's list, read through
   * the host). The choice is kept as the lab's other state is.
   */
  private drawPlace(root: HTMLElement): void {
    const s = this.state;
    const here = this.before ? { planet: this.before.planet } : null;
    const sec = this.section(root, 'Place', `The stage stands at ${labPlaceWords(s, here)}. Here is where you stood when you opened the lab (it moves you nowhere); the quiet stage is Tatooine's empty east; or pick a world and one of its own named places (the map's). Leaving gives back your world and place.`);
    sec.appendChild(this.buttons([
      { id: 'here', label: 'Here', note: here ? `where you stood on ${here.planet} when you opened the lab` : 'where you stand when you open the lab' },
      { id: 'quiet', label: 'Quiet stage', note: LAB_QUIET.name },
    ], s.place === 'place' ? '' : s.place, (v) => this.run(v === 'quiet' ? 'standing the stage on the quiet stage' : 'standing the stage where you stood', async () => {
      this.state.place = v as 'here' | 'quiet';
      this.state.heap = 0;
      this.save();
      await this.restage();
    })));
    const row = el('div', 'clab-row');
    const worlds = el('select', 'clab-select clab-world');
    worlds.title = "a world (the map's list, every world but the dungeons' copies and space)";
    for (const w of labWorlds(PLANETS)) worlds.appendChild(option(w.name, w.id));
    worlds.value = this.placeWorld || s.world;
    const places = el('select', 'clab-select clab-place');
    places.title = "one of the world's own named places (the map window's sections: cities, travel, places, landmarks, regions)";
    places.appendChild(option('reading its places…', ''));
    row.append(worlds, places);
    sec.appendChild(row);
    const fill = async (world: string) => {
      const list = await this.placesOfWorld(world);
      if (!places.isConnected || worlds.value !== world) return;
      places.textContent = '';
      const sections = labPlacesOf(list ?? []);
      if (!sections.length) {
        places.appendChild(option(list === null ? 'its places could not be read' : 'no named places converted for this world', ''));
        return;
      }
      places.appendChild(option('(pick a place)', ''));
      sections.forEach((sct, i) => {
        const g = document.createElement('optgroup');
        g.label = sct.section;
        sct.places.forEach((p, j) => g.appendChild(option(p.name, `${i}:${j}`)));
        places.appendChild(g);
      });
      if (s.place === 'place' && s.world === world) {
        sections.forEach((sct, i) => sct.places.forEach((p, j) => {
          if (p.name === s.placeName && p.x === s.stageX && p.z === s.stageZ) places.value = `${i}:${j}`;
        }));
      }
      places.onchange = () => {
        const m = /^(\d+):(\d+)$/.exec(places.value);
        const p = m ? sections[Number(m[1])]?.places[Number(m[2])] : null;
        if (!p) return;
        void this.run(`standing the stage at ${p.name}`, async () => {
          this.state.place = 'place';
          this.state.world = world;
          this.state.stageX = p.x;
          this.state.stageZ = p.z;
          this.state.placeName = p.name;
          this.state.heap = 0;
          this.save();
          await this.restage();
        });
      };
    };
    worlds.onchange = () => {
      this.placeWorld = worlds.value;
      places.textContent = '';
      places.appendChild(option('reading its places…', ''));
      void fill(worlds.value);
    };
    void fill(worlds.value);
  }

  private renderOptions(): void {
    const box = this.optionsBox;
    if (!box) return;
    box.textContent = '';
    for (const o of LAB_OPTIONS) {
      const r = el('div', 'clab-opt');
      r.appendChild(el('div', 'clab-label', o.label));
      r.title = o.note;
      r.appendChild(this.buttons(o.choices.map((c) => ({ id: c, label: c, note: o.note })), o.get(), (v) => void this.pick(o, v)));
      box.appendChild(r);
    }
    // The cut's presets, as the light's presets are buttons that set several things at once.
    const pr = el('div', 'clab-opt');
    pr.title = "every dial of the cut at its start and then the preset's own, its layer at its cover, the field framed: His sky is his own (the heaps ignored, every column the whole layer); Single clouds and Towers are ours";
    pr.appendChild(this.buttons(LAB_RECIPE_PRESETS.map((p) => ({ id: p.id, label: p.label, note: p.note })), this.presetNow(), (v) => void this.run(`laying ${labPresetOf(v)?.label ?? v}`, () => this.applyRecipePreset(v))));
    box.appendChild(pr);
    // The high clouds' looks: lit while the Cirrus page's sliders stand at one and cirrus is what is laid.
    const ice = el('div', 'clab-opt');
    ice.appendChild(el('div', 'clab-label', 'High clouds'));
    ice.title = "each picture of the high clouds by itself, or the mixture the game draws: cirrus laid at a cover that shows it, and their sliders (Dials, High clouds) set to it, one step Ctrl+Z takes back";
    const on = this.state.type === 'cirrus' && !this.state.mix ? iceLookNow() : '';
    ice.appendChild(this.buttons(LAB_ICE_PRESETS.map((p) => ({ id: p.id, label: p.label, note: p.note })), on, (v) => void this.run('laying the high clouds', () => this.applyIcePreset(v))));
    box.appendChild(ice);
  }

  /** The box that finds a slider by any word of its name or its note, and the button that shows the moved ones alone. */
  private findRow(): HTMLElement {
    const row = el('div', 'clab-find');
    const q = el('input', 'clab-q');
    q.type = 'search';
    q.placeholder = 'find a slider by any word';
    q.spellcheck = false;
    q.value = this.findText;
    q.oninput = () => {
      this.findText = q.value;
      this.renderDials();
    };
    q.onkeydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      q.value = '';
      this.findText = '';
      this.renderDials();
    };
    q.onfocus = () => {
      this.typing = FIND_KEY;
    };
    q.onblur = () => {
      if (this.rendering > 0 || !q.isConnected || this.fields.get(FIND_KEY) !== q) return;
      if (this.typing === FIND_KEY) this.typing = null;
    };
    this.fields.set(FIND_KEY, q);
    this.onlyButton = el('button', 'clab-b', 'Changed only');
    this.onlyButton.title = 'only the sliders that stand away from their start, from every tab';
    this.onlyButton.onclick = () => {
      this.onlyMoved = !this.onlyMoved;
      this.renderDials();
    };
    row.append(q, this.onlyButton);
    return row;
  }

  /** A slider found, shown where it lives: its tab, and its page where it stands on one. */
  private showDial(f: FoundDial): void {
    this.findText = '';
    this.onlyMoved = false;
    this.dialGroup = tabId(f.shelf, f.part);
    if (f.dial.page) {
      this.sheetPick = f.dial.page[0] as SheetType;
      if (f.dial.page[1]) this.situationPick = f.dial.page[1];
    }
    // (Drawn whole: the find box is emptied with it.)
    this.renderPanel();
  }

  /** The sliders found, or the moved ones, each under where it lives (pressed, its tab is shown). */
  private drawFound(box: HTMLElement, set: DialSet): void {
    const found = findDials(set, labShelvesOf(set), this.findText, this.onlyMoved);
    if (!found.length) box.appendChild(el('div', 'clab-note', this.onlyMoved ? 'No slider with those words stands away from its start.' : 'No slider here has all of those words.'));
    let where = '';
    for (const f of found.slice(0, FOUND_MOST)) {
      const w = whereWords(f);
      if (w !== where) {
        where = w;
        const b = el('button', 'clab-x clab-where', w);
        b.title = 'show it on its tab';
        b.onclick = () => this.showDial(f);
        box.appendChild(b);
      }
      box.appendChild(this.dialRow(f.dial));
    }
    if (found.length > FOUND_MOST) box.appendChild(el('div', 'clab-note', `And ${found.length - FOUND_MOST} more: type another word.`));
  }

  /**
   * A heading whose sliders stand a page at a time: the type and the hour or weather as rows of buttons (picking one puts it at full and
   * every other at nought, unless Live; those that hold nothing wait behind the add button), the page's notes (what real clouds do and the
   * sliders to try; what the situation may not hold and why), the page's sliders (a situation's showing the RESULT and keeping the
   * change, marked • where held, its ↺ the clear), and under a type's own pages the type's Defaults and a strength slider for each
   * situation to preview blends, or with Live the game's own strengths as numbers.
   */
  private drawSheets(box: HTMLElement, set: DialSet, x: ShelfSection): void {
    const live = SHEET_STRENGTH.live[0] > 0.5;
    const [fSheet, fSit] = x.pages;
    if (!fSheet || !fSit) return;
    // (The pick is one for every tab: a heading that has no page for it stands on its own first.)
    const sheet = (fSheet.choices.some((c) => c.id === this.sheetPick) ? this.sheetPick : x.first[0]) as SheetType;
    const t = SHEET_TYPES.indexOf(sheet);
    const page = [sheet, fSit.choices.some((c) => c.id === this.situationPick) ? this.situationPick : 'base'];
    if (fSheet.choices.length > 1) {
      box.appendChild(this.buttons(fSheet.choices.map((c) => ({ id: c.id, label: `${c.label}${pageHeld(set, x, fSheet, page, c.id) ? ' •' : ''}`, note: c.note ?? '' })), sheet, (v) => {
        this.sheetPick = v as SheetType;
        this.asked = '';
        this.renderDials();
      }));
    }
    const shown = fSit.choices.filter((c) => this.asked === x.id || choiceShown(set, x, fSit, page, c.id));
    const sits = this.buttons(shown.map((c) => ({ id: c.id, label: `${c.label}${c.id !== 'base' && pageHeld(set, x, fSit, page, c.id) ? ' •' : ''}`, note: (SITUATION_NOTES[sheet] as Record<string, string | undefined>)[c.id] ?? c.note ?? '' })), page[1], (v) => {
      this.situationPick = v;
      this.asked = '';
      if (!(SHEET_STRENGTH.live[0] > 0.5)) setSituationPreview(v === 'base' ? {} : { [v]: 1 }, false);
      this.say(v === 'base' ? `${CLOUD_TYPE_WORDS[sheet]}: its base` : `${SITUATION_WORDS[v as keyof typeof SITUATION_WORDS]}${live ? " (Live: the game's own strengths stand)" : ' at full, every other at nought'}`);
      this.renderDials();
    });
    if (shown.length < fSit.choices.length) {
      const add = el('button', 'clab-b clab-add', `+ ${fSit.add}`);
      add.title = 'an hour or a weather this type is to change in';
      add.onclick = () => {
        this.asked = x.id;
        this.renderDials();
      };
      sits.appendChild(add);
    }
    box.appendChild(sits);
    for (const line of x.pageNotes?.(page) ?? []) box.appendChild(el('div', 'clab-note', line));
    for (const d of x.dials) if (onPage(d, page)) box.appendChild(this.dialRow(d));
    if (x.id !== 'types' && x.id !== 'high') return;
    const row = el('div', 'clab-row');
    const def = el('button', 'clab-b', `Defaults of ${CLOUD_TYPE_WORDS[sheet]}`);
    def.title = 'every slider of this type back to its start, its hours and weathers empty (one step Ctrl+Z takes back)';
    def.onclick = () => {
      const mine = allDials(set).filter((d) => d.key.startsWith(`tune.sheets.${sheet}.`));
      const before = mine.map((d) => ({ d, from: dialState(set, d) }));
      clearSheet(t);
      this.history.changedTogether(before.map(({ d, from }) => ({ key: d.key, from, to: dialState(set, d) })), performance.now());
      this.say(`${CLOUD_TYPE_WORDS[sheet]}'s sheet back to its start`);
      this.renderDials();
      this.renderOptions();
    };
    row.appendChild(def);
    box.appendChild(row);
    // The strengths: a slider each to preview blends, or with Live the game's own (read-only numbers).
    box.appendChild(el('h3', '', 'Strengths now'));
    const lv = el('label', 'clab-check');
    const lvBox = el('input');
    lvBox.type = 'checkbox';
    lvBox.checked = live;
    lvBox.onchange = () => {
      setSituationPreview(this.situationPick === 'base' || lvBox.checked ? {} : { [this.situationPick]: 1 }, lvBox.checked);
      this.say(lvBox.checked ? "Live: the strengths are the game's own (the hour, the air, the wind, the rain), Raining each place's own" : 'the strengths are the sliders below');
      this.renderDials();
    };
    lv.append(lvBox, document.createTextNode(" Live: the game's own strengths (the hour, the air, the wind aloft, the rain; Raining each place's own wetness), shown as numbers"));
    box.appendChild(lv);
    for (let i = 0; i < SITUATIONS.length; i++) {
      const name = SITUATION_WORDS[SITUATIONS[i]];
      if (live) {
        // Step 2's part B fix: the air's three also as the sizes, the swirl and the lean read them (the weather averaged over sizeEase).
        const slow = i >= 3 && i < SIT_AFTER_RAIN ? `; sizes and lean ${SHEET_STRENGTH.liveSlow[i].toFixed(2)}` : i === SIT_AFTER_RAIN ? '; never a size or the lean' : '';
        box.appendChild(el('div', 'clab-note', `${name}: ${(SHEET_STRENGTH.liveNow[i]).toFixed(2)}${slow}${i === SIT_RAINING ? ' (each place its own)' : i > SIT_RAINING ? " (each place its storm's own, by the storm's age and its core: cumulonimbus's sheet)" : ''}`));
        continue;
      }
      const knob = this.knobs.get(`lab.strength.${SITUATIONS[i]}`)!;
      box.appendChild(this.slider(`${name} strength`, `how strongly ${name} applies in this preview (0 none, 1 whole)`, 0, 1, 0.01, () => knob.get(), (v) => knob.set(v), { key: `lab.strength.${SITUATIONS[i]}` }));
    }
  }

  private renderDials(): void {
    const box = this.dialsBox;
    if (!box) return;
    this.rendering++;
    try {
      this.drawDials(box);
    } finally {
      this.rendering--;
    }
    this.refocus();
  }

  private drawDials(box: HTMLElement): void {
    box.textContent = '';
    const set = this.host.cloudDials();
    if (!set) return;
    const moved = labGroupsOf(set).reduce((n, g) => n + g.dials.filter((d) => dialMoved(set, d)).length, 0);
    if (this.onlyButton) {
      this.onlyButton.textContent = moved ? `Changed only (${moved})` : 'Changed only';
      this.onlyButton.classList.toggle('clab-on', this.onlyMoved);
    }
    if (this.findText.trim() || this.onlyMoved) {
      this.drawFound(box, set);
      return;
    }
    // A row of tabs a shelf, one a part; a shelf that starts shut (Debugging) shows its tabs once it is opened.
    const tabs = this.dialTabs();
    const now = tabs.find((t) => t.id === this.dialGroup) ?? tabs.find((t) => t.id === SHAPE_TAB) ?? tabs[0];
    if (!now) return;
    for (const s of labShelvesOf(set)) {
      const open = !s.shut || this.shutOpen || now.shelf === s;
      const row = el('div', 'clab-row');
      const name = el(s.shut ? 'button' : 'span', s.shut ? 'clab-x clab-shelf' : 'clab-shelf', s.shut ? `${open ? '▾' : '▸'} ${s.title}` : s.title);
      name.title = s.note;
      if (s.shut) {
        name.onclick = () => {
          this.shutOpen = !open;
          if (open && now.shelf === s) this.dialGroup = SHAPE_TAB;
          this.renderDials();
        };
      }
      row.appendChild(name);
      for (const p of open ? s.parts : []) {
        const id = tabId(s, p);
        const b = el('button', id === now.id ? 'clab-b clab-on' : 'clab-b', p.title);
        b.title = p.note;
        b.onclick = () => {
          this.dialGroup = id;
          this.renderDials();
        };
        row.appendChild(b);
      }
      box.appendChild(row);
    }
    const p = now.part;
    box.appendChild(el('h3', 'clab-part', p.title));
    if (p.note) box.appendChild(el('div', 'clab-note', p.note));
    const best = this.bestKeys();
    if (p.sections.some((x) => x.dials.some((d) => best.has(d.key)))) box.appendChild(el('div', 'clab-note', 'Best possible has moved some of these; they go back when you leave it, and Copy line leaves them out.'));
    for (const x of p.sections) {
      if (x.title) box.appendChild(el('h3', '', x.title));
      if (x.note) box.appendChild(el('div', 'clab-note', x.note));
      // (The big storm's sliders show nothing until one stands, so the buttons that stand one by hand come before them.)
      if (x.id === 'bigStorm') {
        this.drawStormHere(box);
        box.appendChild(el('h3', '', 'Its sliders'));
      }
      if (x.pages.length) this.drawSheets(box, set, x);
      else for (const d of x.dials) box.appendChild(this.dialRow(d));
    }
  }

  /** The lab's tabs, shelf by shelf: each part of a shelf, with what it holds. */
  private dialTabs(): { id: string; shelf: Shelf; part: ShelfPart }[] {
    const set = this.host.cloudDials();
    return set ? labShelvesOf(set).flatMap((shelf) => shelf.parts.map((part) => ({ id: tabId(shelf, part), shelf, part }))) : [];
  }

  /** A storm stood by hand in the lab (`clouds({ storm })`): the shape picked (0 our own, else its number in `HERO_SHAPES`), where it was stood, its age. The lab's own, let go as the lab closes. */
  private stormShape = 0;
  private stormAt = '';
  private stormAge = 0.35;
  /** Minutes of its life the stood storm lives in a second ("Let its life run"); nought holds it. */
  private stormRun = 0;
  private stormAgeRow: HTMLElement | null = null;
  private stormLine: HTMLElement | null = null;
  private drawStormHere(box: HTMLElement): void {
    const stood = STORM_STAND[0] === STOOD_BY_HAND;
    if (stood) this.stormShape = STORM_STAND[7];
    box.appendChild(el('h3', '', 'In the lab alone'));
    box.appendChild(el('div', 'clab-note', "One storm stood by hand, beside whatever cloud is on the stage. Shape is whose shape it wears; Stand it is where; Storm age holds it at a moment of its life, and Let its life run carries it on from there. Another shape picked while one stands takes its place, so the two can be compared. It drifts with its clouds, and it is the lab's own: let go as you leave, never kept with the sky."));
    box.appendChild(el('div', 'clab-label', 'Shape'));
    const shapes = HERO_SHAPES.map((s, i) => {
      const name = s.words.replace(/^the /, '');
      return { id: String(i + 1), label: name[0].toUpperCase() + name.slice(1), note: `${s.words}, made outside the game; where its file is not on this computer our own storm stands in its place, and the line below says so` };
    });
    box.appendChild(this.buttons([{ id: '0', label: 'Our own', note: "the game's own storm" }, ...shapes], String(this.stormShape), (v) => {
      this.stormShape = Number(v);
      if (stood) this.standStorm({ at: 'there' });
      else this.renderDials();
    }));
    box.appendChild(el('div', 'clab-label', 'Stand it'));
    const row = this.buttons(
      [{ id: '0', label: 'Overhead', note: 'over the camera' }, ...[20, 40, 80].map((km) => ({ id: String(km), label: `${km} km ahead`, note: `${km} km off, the way the camera looks now` }))],
      stood ? this.stormAt : '',
      (v) => {
        this.stormAt = v;
        this.standStorm({ km: Number(v) });
      },
    );
    const go = el('button', 'clab-b', 'Let it go');
    go.title = 'the storm stood by hand let go';
    go.onclick = () => {
      D().clouds({ storm: null });
      this.say('the storm stood by hand let go');
      this.renderDials();
    };
    row.appendChild(go);
    box.appendChild(row);
    this.stormLine = el('div', 'clab-note', this.stormWords());
    box.appendChild(this.stormLine);
    const knob = this.knobs.get('lab.storm.age')!;
    this.stormAgeRow = this.slider('Storm age', 'how far through its life the storm stood by hand is held: 0 just born (its top low), 0.15 still growing at the starts, 0.35 mature (its top at the ceiling), 0.6 raining out, 0.85 lingering (its anvil alone); a share of the life, so it means the same at any Storm lifetime. A made shape lives by its own clock (Big storm grows for and Big storm fades for, an hour of rain between), and the line above says its minutes. Starts at 0.35, a storm full grown', 0, 0.999, 0.001, () => knob.get(), (v) => knob.set(v), { key: 'lab.storm.age' });
    box.appendChild(this.stormAgeRow);
    const run = this.knobs.get('lab.storm.run')!;
    box.appendChild(this.slider('Let its life run (min a second)', 'how many minutes of its own life the storm stood by hand lives in each second, for looking at it grow and die; more, quicker; 0 holds it at Storm age. Past its end it is born again in the same place. Its light is worked a little at a time, so much past 2 it may lag behind the shape. Starts at 0, held, so a storm stood to be looked at keeps still', 0, 10, 0.1, () => run.get(), (v) => run.set(v), { key: 'lab.storm.run' }));
  }

  /** Twice a second: what stands, in words; and while its life runs, its slider and its number go with it, unless a number is being typed there. */
  private stormShow(): void {
    if (this.stormLine) this.stormLine.textContent = this.stormWords();
    const [row, field] = [this.stormAgeRow, this.fields.get('lab.storm.age')];
    if (!(this.stormRun > 0) || !row || !field || this.drafts.has('lab.storm.age')) return;
    field.value = labNumber(this.stormAge, 0.001);
    for (const c of row.children) if ((c as HTMLInputElement).type === 'range') (c as HTMLInputElement).value = String(this.stormAge);
  }

  /** The stood storm's life carried on while it runs (`seconds` since the last frame); the age on the slider goes with it. */
  private stormStep(seconds: number): void {
    if (!(this.stormRun > 0) || !(STORM_STAND[0] === STOOD_BY_HAND)) return;
    heroStoodOn(this.stormRun * seconds);
    this.stormAge = STORM_STAND[4];
  }

  /** Stands the storm by hand in the shape picked, at the age held, and says what came of it; over a sky with no storm layer, the lab's own laid first (`labSky`). */
  private standStorm(where: Record<string, unknown>): void {
    const ask = (): void => {
      const shape = HERO_SHAPES[this.stormShape - 1];
      const r = D().clouds({ storm: { ...where, age: this.stormAge, ...(shape ? { shape: shape.id } : {}) } }) as { said?: string[] };
      this.say((r.said ?? []).join('; '));
      this.renderDials();
    };
    const layer = labLayer(labTypeOf(this.state.type), this.layerOver());
    const sky = labSky(layer, true);
    if (STORM_STAND[0] === STOOD_BY_HAND || sky.length === 1) ask();
    else
      void this.run('standing the storm', async () => {
        D().clouds({ layers: sky, now: true });
        // (The run reads a new sky at its next frame; a storm is stood in a layer it has read.)
        await frames(3);
        this.live();
        ask();
      });
  }

  /** What stands by hand now, in words: a made shape is fetched and its programs made after it is asked for, our own storm standing meanwhile. */
  private stormWords(): string {
    if (!(STORM_STAND[0] === STOOD_BY_HAND)) return 'No storm stands by hand.';
    const shape = HERO_SHAPES[STORM_STAND[7] - 1];
    if (!shape) return 'Our own storm stands.';
    const r = heroReport();
    return r.drawn ? `${shape.words[0].toUpperCase()}${shape.words.slice(1)} stands, ${String(r.km)} km off, ${String(r.minutes)} minutes old: ${String(r.stage)}.` : `Our own storm stands: ${String(r.why)}.`;
  }

  /** A dial's row, and under it why it does nothing now, where it does nothing (written again whenever another slider moves). */
  private dialRow(d: Dial): HTMLElement {
    const r = this.dialRowOf(d);
    if (!d.idle) return r;
    const why = el('div', 'clab-idle');
    const write = () => {
      const w = idleWords(d);
      why.textContent = w;
      why.classList.toggle('clab-none', !w);
      r.classList.toggle('clab-off', !!w);
    };
    write();
    r.appendChild(why);
    const unit = this.units.get(d.key);
    this.units.set(d.key, () => {
      if (d.kind === 'number') unit?.();
      if (why.isConnected) write();
    });
    return r;
  }

  private dialRowOf(d: Dial): HTMLElement {
    const set = this.host.cloudDials();
    const note = set ? noteWords(set, d) : d.note;
    if (d.kind === 'choice') {
      const r = el('div', 'clab-opt');
      r.appendChild(el('div', 'clab-label', d.label));
      r.title = note;
      r.appendChild(this.buttons(d.choices.map((c) => ({ id: c, label: c, note: d.note })), d.get(), (v) => {
        const set = this.host.cloudDials();
        const from = dialState(set, d);
        const w = d.set(v);
        this.history.changedNow(d.key, from, dialState(set, d), performance.now());
        this.say(`${d.label}: ${v}${w.length ? ` (${w.join('; ')})` : ''}`);
        this.renderDials();
        this.renderOptions();
      }));
      return r;
    }
    // A held dial (a sheet's) is marked where it holds a number of its own (a situation's change, a type's own base).
    const held = !!d.hold && d.hold.moved();
    return this.slider(`${held ? '• ' : ''}${d.label}`, note, d.min, d.max, d.step, () => d.get(), (v) => {
      const w = d.set(v);
      if (w.length) this.say(`${d.label}: ${w.join('; ')}`);
      // A sheet's moved mark and its page's are drawn again with the slider's own result, and which preset is lit with them.
      if (d.hold) {
        this.renderDials();
        this.renderOptions();
      }
    }, { key: d.key, num: (v) => dialNumber(d, v), unit: (v) => dialUnit(d, v) });
  }

  // ------------------------------------------------------------------------------------------------- undo and reset

  /** Every dial of the set by its key (a step's dial may stand on a page or a tab not drawn). */
  private dialOf(key: string): Dial | null {
    const set = this.host.cloudDials();
    if (!set) return null;
    for (const g of set.groups) for (const d of g.dials) if (d.key === key) return d;
    return null;
  }

  /** A slider's state as the history keeps it: a dial's (`dialState`: a held dial's own number), or a knob of the lab's own. */
  private stateOfKey(key: string): HistoryState | null {
    const d = this.dialOf(key);
    if (d) return dialState(this.host.cloudDials(), d);
    const k = this.knobs.get(key);
    return k ? { v: k.get(), on: true } : null;
  }

  /** A slider put back as a state had it (an undo, a redo, a ↶): a dial through `putDialState`, a knob through its own setter. */
  private putKeyState(key: string, s: HistoryState): string[] {
    const d = this.dialOf(key);
    if (d) return putDialState(d, s);
    const k = this.knobs.get(key);
    if (k && typeof s.v === 'number') k.set(s.v);
    return [];
  }

  /** A slider's ↺: a held dial cleared (a situation's change, a type's own base), any other dial to its start, a knob to its own. */
  private resetKey(key: string): string[] {
    const set = this.host.cloudDials();
    const d = this.dialOf(key);
    if (d && set) {
      return resetDial(set, d);
    }
    const k = this.knobs.get(key);
    if (k) k.set(k.start());
    return [];
  }

  /** Whether a slider stands at its start (its ↺ dimmed): a held dial holding nothing, any other dial at its start, a knob at its own. */
  private atStartKey(key: string): boolean {
    const set = this.host.cloudDials();
    const d = this.dialOf(key);
    if (d && set) {
      if (d.hold) return !d.hold.moved();
      return d.get() === dialStart(set, d);
    }
    const k = this.knobs.get(key);
    return k ? Math.abs(k.get() - k.start()) < 1e-9 : true;
  }

  /** A change of a slider recorded: one step a moment after it stops moving (the planet viewer's 350 ms). */
  private recorded(key: string, from: HistoryState | null): void {
    const to = this.stateOfKey(key);
    if (!from || !to) return;
    this.history.changed(key, from, to, performance.now());
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.history.settle(performance.now());
      this.drawUndoState();
    }, DIAL_HISTORY_TUNE.settleMs + 20);
    this.drawUndoState();
  }

  /** The head's ↶ and ↷ and every slider's ↶, as the history stands. */
  private drawUndoState(): void {
    const root = this.root;
    if (root) {
      const u = root.querySelector?.('.clab-undo') as HTMLButtonElement | null;
      const r = root.querySelector?.('.clab-redo') as HTMLButtonElement | null;
      if (u) u.disabled = !this.history.canBack();
      if (r) r.disabled = !this.history.canForward();
    }
    for (const [key, b] of this.backs) b.disabled = !this.history.canBack(key);
  }

  /** A step's sliders put back (`to` doing it again, `from` taking it back, the last change first), the panel drawn again, said. */
  private putChanges(changes: readonly HistoryChange[], forward: boolean, what: string): void {
    const words: string[] = [];
    for (const c of forward ? changes : [...changes].reverse()) words.push(...this.putKeyState(c.key, forward ? c.to : c.from));
    this.renderDials();
    this.renderOptions();
    this.renderPanelLight();
    const one = changes.length === 1 ? (this.dialOf(changes[0].key)?.label ?? changes[0].key.replace(/^lab\./, '')) : `${changes.length} sliders`;
    this.say(`${what} ${one}${words.length ? ` (${words.join('; ')})` : ''}`);
    this.drawUndoState();
  }

  /** Ctrl+Z (`forward` false) or Ctrl+Y: the last step of any slider taken back or done again. */
  private undoRedo(forward: boolean): void {
    const step = forward ? this.history.forward(performance.now()) : this.history.back(performance.now());
    if (!step) {
      this.say(forward ? 'nothing to redo' : 'nothing to undo');
      this.drawUndoState();
      return;
    }
    this.putChanges(step, forward, forward ? 'redone:' : 'undone:');
  }

  /** A slider's ↶: that slider alone back to where it stood before its last change. */
  private backKey(key: string): void {
    const c = this.history.backKey(key, performance.now());
    if (c) this.putChanges([c], false, 'back:');
  }

  /** The sliders of the panel's own sections drawn again with the values a step put back (the dials' tab is drawn by `renderDials`). */
  private renderPanelLight(): void {
    for (const [key, f] of this.fields) {
      if (!f.isConnected || !key.startsWith('lab.')) continue;
      const k = this.knobs.get(key);
      const r = f.parentElement?.querySelector?.('input[type=range]') as HTMLInputElement | null;
      if (!k) continue;
      f.value = labNumber(k.get(), Number(r?.step ?? 0.01));
      if (r) r.value = String(k.get());
    }
  }

  /**
   * The lab's own sliders that are no dials, by key: the cover, the camera's distance and field of view, the dusk sun's height, the
   * view's turn from the sun, the photo's size and each situation's preview strength, each with its setter (the slider's own) and its
   * start (where its ↺ puts it: the type's own cover, the light's own sun, the lab's defaults, nought).
   */
  private registerKnobs(): void {
    const k = (key: string, get: () => number, set: (v: number) => void, start: () => number) => this.knobs.set(key, { get, set, start });
    k('lab.cover', () => (this.state.cover >= 0 ? this.state.cover : labTypeOf(this.state.type).cover), (v) => {
      this.state.cover = v;
      this.save();
      void this.run('laying the cover', async () => {
        await this.layType();
        await this.findSubject();
        await this.standCamera();
      });
    }, () => labTypeOf(this.state.type).cover);
    k('lab.zoom', () => this.state.zoom, (v) => {
      this.state.zoom = v;
      this.save();
      void this.run('moving the camera', () => this.standCamera());
    }, () => LAB_DEFAULTS.zoom);
    k('lab.fov', () => this.state.fov, (v) => {
      this.state.fov = v;
      this.save();
      MATCH_HOLD.fov = v;
    }, () => LAB_DEFAULTS.fov);
    k('lab.lowDeg', () => this.state.lowDeg, (v) => {
      this.state.lowDeg = v;
      this.save();
      SKY_HOURS.lowDeg = v;
    }, () => labLightOf(this.state.light).lowDeg);
    k('lab.rot', () => this.state.rot, (v) => {
      this.state.rot = v;
      this.save();
      void this.run('turning the view', () => this.standCamera());
    }, () => labLightOf(this.state.light).rot);
    k('lab.photoSize', () => this.state.photoSize, (v) => {
      this.state.photoSize = v;
      this.save();
      if (this.photoBox) this.photoBox.style.width = `${v}vw`;
    }, () => LAB_DEFAULTS.photoSize);
    for (let i = 0; i < SITUATIONS.length; i++) {
      k(`lab.strength.${SITUATIONS[i]}`, () => SHEET_STRENGTH.preview[i], (v) => setSituationPreview({ [SITUATIONS[i]]: v }, false, true), () => 0);
    }
    // The age the storm stood by hand is held at (moving it moves a storm stood already).
    k('lab.storm.age', () => this.stormAge, (v) => {
      this.stormAge = v;
      // The stood storm keeps its place and takes the age at its next frame (the table reads the age it is held at each frame).
      if (STORM_STAND[0] === STOOD_BY_HAND) STORM_STAND[4] = Math.min(0.999, Math.max(0, v));
    }, () => 0.35);
    // How fast its life runs; nought, and it is held where it is.
    k('lab.storm.run', () => this.stormRun, (v) => {
      this.stormRun = Math.min(10, Math.max(0, v));
    }, () => 0);
  }

  /** The dials best possible holds while it stands (their keys: the march's and the give-way's switch), none on the game's drawing. */
  private bestKeys(): Set<string> {
    return new Set(this.state.quality === 'best' ? BEST_KEYS : []);
  }

  /**
   * The line of the dials moved, less the dials best possible moved for itself: every tab's, each type's sheets among them (a
   * sheet dial writes what it keeps, a situation's change: `tune: { sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } }`).
   */
  private dialLine(): string {
    const set = this.host.cloudDials();
    if (!set) return '';
    const skip = this.bestKeys();
    const only: DialSet = { helper: set.helper, shipped: set.shipped, groups: labGroupsOf(set).map((g) => ({ ...g, dials: g.dials.filter((d) => !skip.has(d.key)) })) };
    return movedLine(only);
  }

  /**
   * Defaults: every dial of every tab (the one list, `labGroupsOf`, each type's sheets among them) back to its start (`dialStart`)
   * through its own setter, a sheet's cleared: one step of the history, which Ctrl+Z takes back whole. The view, the sun and the quality stay:
   * best possible's own dials keep standing while it does, and what leaving it gives back becomes their starts. What is typed
   * and not applied is dropped. Where the dilation moved, the noise bakes again behind the loading screen and this waits for it, as a
   * preset does.
   */
  private async defaults(): Promise<void> {
    const set = this.host.cloudDials();
    if (!set) {
      this.say('no dials to put back (the clouds are not running on WebGPU)');
      return;
    }
    const best = this.bestKeys();
    const dilate = RECIPE_TUNE.dilate;
    const words: string[] = [];
    const changes: HistoryChange[] = [];
    let moved = 0;
    for (const g of labGroupsOf(set)) {
      for (const d of g.dials) {
        const start = dialStart(set, d);
        if (best.has(d.key)) {
          // Held by best possible: what leaving it puts back is the start.
          if (start !== undefined) this.bestBack?.set(d.key, { v: start, on: false });
          continue;
        }
        // One that holds a number of its own (a sheet's, one that follows the quality) says itself whether it has moved, and is let go.
        if (d.hold ? !d.hold.moved() : start === undefined || d.get() === start) continue;
        const from = dialState(set, d);
        moved++;
        words.push(...resetDial(set, d));
        changes.push({ key: d.key, from, to: dialState(set, d) });
      }
    }
    // Every sheet back to its start (the dials above cleared each held one) and the preview at Base.
    clearSheets();
    setSituationPreview({}, SHEET_STRENGTH.live[0] > 0.5);
    this.situationPick = 'base';
    this.drafts.clear();
    this.typing = null;
    this.history.changedTogether(changes, performance.now());
    const baked = RECIPE_TUNE.dilate !== dilate ? `; ${await recipeDrawn()}` : '';
    this.live();
    this.renderDials();
    this.drawUndoState();
    const said = words.filter((w) => !/^the cut: set/.test(w));
    this.say(`${moved ? `every dial back to its start (${moved} had moved; Ctrl+Z puts them back)` : 'every dial stood at its start'}${baked}${said.length ? ` (${said.join('; ')})` : ''}`);
  }

  private viewNow(): Record<string, unknown> {
    const t = labTypeOf(this.state.type);
    const mix = this.state.mix ? labPresetOf(this.state.mix) : null;
    const name = mix ? mix.id : t.type;
    const recipe = this.recipeMoved();
    return benchView({ id: `lab-${name}-${this.state.camera}-${this.state.light}${recipe ? '-recipe' : ''}`, world: this.host.planetId(), pose: this.pose, fov: this.state.fov, layer: labLayer(t, this.layerOver()), hour: this.hourNow(), lowDeg: this.state.lowDeg, quality: this.state.quality, title: `lab: ${name}, ${this.state.camera}, ${this.state.light}${recipe ? ', his recipe' : ''}`, ...(recipe ? { recipe } : {}) });
  }

  private copy(text: string): void {
    if (this.out) {
      this.out.value = text;
      this.out.select();
    }
    navigator.clipboard?.writeText(text).then(
      () => this.say('copied'),
      () => this.say('select the box and copy it (the browser refused the clipboard)'),
    );
  }

  private renderPhoto(dropName?: string): void {
    const box = this.photoBox;
    if (!box) return;
    box.textContent = '';
    box.style.width = `${this.state.photoSize}vw`;
    let src = '';
    let cap = '';
    if (this.dropped && !this.state.photoCode) {
      src = this.dropped;
      cap = dropName ?? 'your picture';
    } else if (this.photoIndex) {
      const q = this.photoIndex.questions.find((x) => x.code === this.state.photoCode);
      const p = q?.pictures[Math.min(this.state.photoIndex, (q?.pictures.length ?? 1) - 1)];
      if (q && p) {
        src = `${PHOTOS}${encodeURIComponent(p.file)}`;
        cap = `${q.code} · ${p.name}`;
      }
    }
    box.style.display = src ? '' : 'none';
    if (!src) return;
    const img = el('img');
    img.src = src;
    img.alt = cap;
    box.append(img, el('div', 'clab-cap', cap));
  }

  // ------------------------------------------------------------------------------------------------------------ the pieces

  private section(root: HTMLElement, title: string, note: string): HTMLElement {
    const s = el('section', 'clab-sec');
    s.appendChild(el('h3', '', title));
    s.appendChild(el('div', 'clab-note', note));
    root.appendChild(s);
    return s;
  }

  private buttons(items: { id: string; label: string; note: string }[], on: string, pick: (v: string) => void): HTMLElement {
    const row = el('div', 'clab-row');
    for (const it of items) {
      const b = el('button', it.id === on ? 'clab-b clab-on' : 'clab-b', it.label);
      b.title = it.note;
      b.onclick = () => pick(it.id);
      row.appendChild(b);
    }
    return row;
  }

  /**
   * A slider with a number field beside it and its unit after. Moving the slider writes the field; a number typed into the field is
   * set on Enter or on leaving the field (held to the slider's range, not to its step), the slider following; Escape puts the field
   * back. What is typed and not yet set is kept by the slider's key (`o.key`, the dial's own for a dial) through every redraw of the
   * panel, and the field he is typing in is given its focus back after one, so a step finishing while he types takes nothing.
   */
  private slider(
    label: string,
    note: string,
    min: number,
    max: number,
    step: number,
    get: () => number,
    set: (v: number) => void,
    o: { key: string; num?: (v: number) => string; unit?: string | ((v: number) => string) },
  ): HTMLElement {
    const key = o.key;
    const num = o.num ?? ((v: number) => labNumber(v, step));
    const unitOf = (v: number) => (typeof o.unit === 'function' ? o.unit(v) : (o.unit ?? ''));
    const r = el('div', 'clab-slider');
    r.title = note;
    const name = el('span', 'clab-label', label);
    const input = el('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(get());
    const field = el('input', 'clab-num');
    field.type = 'text';
    field.inputMode = 'decimal';
    field.spellcheck = false;
    field.title = `type a number from ${num(min)} to ${num(max)} and press Enter (or click away); Escape puts it back`;
    const draft = this.drafts.get(key);
    field.value = draft ?? num(get());
    if (draft !== undefined) field.classList.add('clab-typed');
    const unit = el('span', 'clab-val', unitOf(get()));
    this.fields.set(key, field);
    this.units.set(key, () => {
      if (unit.isConnected) unit.textContent = unitOf(get());
    });
    // The lab-and-menu build: its ↶ (this slider back through its own earlier values) and its ↺ (back to its start; a situation's
    // change cleared), as the planet viewer has them; every change it makes a step of the panel's history.
    const back = el('button', 'clab-x clab-back', '↶');
    back.title = 'this slider back through its own earlier values (Ctrl+Z steps back through every slider in the order moved)';
    back.disabled = !this.history.canBack(key);
    back.onclick = () => this.backKey(key);
    this.backs.set(key, back);
    const reset = el('button', 'clab-x clab-reset', '↺');
    reset.title = key.startsWith('tune.sheets.') && !key.includes('.base.') ? 'clear: this situation changes it no more (back to the base)' : 'back to its start';
    reset.onclick = () => {
      const from = this.stateOfKey(key);
      const words = this.resetKey(key);
      const to = this.stateOfKey(key);
      if (from && to) this.history.changedNow(key, from, to, performance.now());
      this.say(`${label.replace(/^• /, '')}: back to its start${words.length ? ` (${words.join('; ')})` : ''}`);
      if (key.startsWith('lab.')) {
        show();
        reset.disabled = this.atStartKey(key);
      } else {
        this.renderDials();
        this.renderOptions();
      }
      this.drawUndoState();
    };
    // Dimmed while it stands at its start, as the planet viewer's ↺ is.
    reset.disabled = this.atStartKey(key);
    // Set through its own setter, the change recorded for the history.
    const setRecorded = (v: number) => {
      const from = this.stateOfKey(key);
      set(v);
      this.recorded(key, from);
      reset.disabled = this.atStartKey(key);
      // Every other row's words written again from what stands now (a storm part's minutes at the lifetime now).
      for (const [k, write] of this.units) if (k !== key) write();
    };
    // The slider and the field show what stands now, and nothing is waiting to be set.
    const show = () => {
      const v = get();
      input.value = String(v);
      field.value = num(v);
      field.classList.remove('clab-typed');
      unit.textContent = unitOf(v);
    };
    const apply = () => {
      const text = this.drafts.get(key);
      this.drafts.delete(key);
      if (text === undefined) return show();
      const v = labTyped(text, min, max);
      if (v === null) {
        this.say(`${label}: "${text.trim()}" is not a number`);
        return show();
      }
      if (v !== get()) setRecorded(v);
      const typed = Number(text.trim().replace(',', '.'));
      if (typed !== v) this.say(`${label}: held to ${num(v)} (its range ${num(min)} to ${num(max)})`);
      show();
    };
    input.oninput = () => {
      // The slider moved: it wins over anything typed.
      this.drafts.delete(key);
      field.value = num(Number(input.value));
      field.classList.remove('clab-typed');
      unit.textContent = unitOf(Number(input.value));
    };
    input.onchange = () => {
      setRecorded(Number(input.value));
      show();
    };
    field.onfocus = () => {
      this.typing = key;
    };
    field.oninput = () => {
      this.drafts.set(key, field.value);
      field.classList.add('clab-typed');
    };
    field.onkeydown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        apply();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.drafts.delete(key);
        show();
      }
    };
    field.onblur = () => {
      // Taken out by a redraw (a step finishing while he types), or already replaced by one, not left by him: kept, and the new
      // field focused once drawn.
      if (this.rendering > 0 || !field.isConnected || this.fields.get(key) !== field) return;
      if (this.typing === key) this.typing = null;
      apply();
    };
    r.append(name, input, field, unit, back, reset);
    return r;
  }

  /** After a redraw: the field he was typing in has its focus back, its caret at the end of what he typed. */
  private refocus(): void {
    if (this.rendering > 0 || this.typing === null) return;
    const f = this.fields.get(this.typing);
    if (!f || !f.isConnected) return;
    if (document.activeElement !== f) {
      // Held as a redraw while the focus moves: whatever loses it is not being left by him.
      this.rendering++;
      try {
        f.focus();
      } finally {
        this.rendering--;
      }
      const n = f.value.length;
      f.setSelectionRange?.(n, n);
    }
  }

  private say(words: string): void {
    if (this.statusLine) this.statusLine.textContent = words;
  }

  private async withBusy(words: string, fn: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.stepGen = this.gen;
    this.say(`${words}…`);
    this.root?.classList.add('clab-busy');
    try {
      await fn();
    } catch (e) {
      // A step the lab was closed under stops quietly; anything else is said.
      if (!(e instanceof LabClosed)) this.say(`${words} failed: ${String(e).slice(0, 160)}`);
    } finally {
      this.busy = false;
      this.root?.classList.remove('clab-busy');
      // A change that said nothing of its own leaves its busy words: say it stands.
      if (this.statusLine?.textContent === `${words}…`) this.say(`${words}: done`);
    }
  }

  private run(words: string, fn: () => Promise<void>): Promise<void> {
    if (this.busy) {
      this.say('one moment: the last change is still standing');
      return Promise.resolve();
    }
    return this.withBusy(words, async () => {
      await fn();
      this.renderPanel();
    });
  }

  private readStore(): unknown {
    try {
      const s = localStorage.getItem(STORE_KEY);
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.state));
    } catch {
      // storage refused: the lab works on without keeping
    }
  }
}

let STYLE_DONE = false;

/** The lab's look, from the palette's own colours (`src/style.css`'s block), put in once. */
function ensureStyle(): void {
  if (STYLE_DONE) return;
  STYLE_DONE = true;
  const s = document.createElement('style');
  s.id = 'cloud-lab-style';
  s.textContent = `
.clab-overlay { position: fixed; inset: 0; z-index: 9000; cursor: grab; background: transparent; touch-action: none; }
.clab-overlay:active { cursor: grabbing; }
.clab-panel { position: fixed; top: 12px; right: 12px; width: 384px; max-height: calc(100vh - 24px); overflow-y: auto; z-index: 9002;
  background: var(--panel); color: var(--ink); border: 1px solid var(--edge); border-radius: 8px; padding: 10px 12px 14px;
  font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; backdrop-filter: blur(6px); }
.clab-panel.clab-hidden { display: none; }
.clab-panel.clab-busy { opacity: 0.85; }
.clab-head { display: flex; justify-content: space-between; align-items: center; font-size: 15px; }
.clab-tools { display: flex; gap: 6px; }
.clab-status { color: var(--accent); min-height: 1.4em; margin-top: 4px; }
.clab-frame { color: var(--muted); font-size: 12px; }
.clab-sec { border-top: 1px solid var(--rule); margin-top: 10px; padding-top: 8px; }
.clab-sec h3 { margin: 0 0 2px; font-size: 13px; font-weight: 600; }
.clab-note { color: var(--muted); font-size: 12px; margin: 2px 0 6px; }
.clab-row { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
.clab-b, .clab-x { background: var(--plate); color: var(--ink); border: 1px solid var(--edge); border-radius: 5px; padding: 3px 8px;
  font: inherit; cursor: pointer; }
.clab-b:hover, .clab-x:hover { border-color: var(--accent); }
.clab-b.clab-on { background: color-mix(in srgb, var(--accent) 30%, var(--void)); border-color: var(--accent); }
.clab-find { display: flex; gap: 4px; margin: 4px 0; }
.clab-q { flex: 1 1 auto; min-width: 0; background: var(--void); color: var(--ink); border: 1px solid var(--edge); border-radius: 5px; padding: 3px 6px; font: inherit; }
.clab-q:focus { outline: none; border-color: var(--accent); }
.clab-shelf { min-width: 76px; align-self: center; color: var(--accent); font-size: 12px; font-weight: 600; text-align: left; }
.clab-sec h3.clab-part { margin-top: 10px; font-size: 14px; }
.clab-add { color: var(--muted); border-style: dashed; }
.clab-where { display: block; margin: 8px 0 2px; padding: 0 6px; color: var(--shield); font-size: 12px; text-align: left; }
.clab-idle { grid-column: 1 / -1; color: var(--warn); font-size: 11px; }
.clab-none { display: none; }
.clab-off > .clab-label { color: var(--muted); }
.clab-slider { display: grid; grid-template-columns: 100px minmax(50px, 1fr) 58px 28px 20px 20px; gap: 4px; align-items: center; margin: 3px 0; }
.clab-back, .clab-reset { padding: 0 2px !important; font-size: 12px; line-height: 18px; }
.clab-x:disabled, .clab-b:disabled { opacity: 0.35; cursor: default; border-color: var(--rule); }
.clab-leave { margin-top: 6px; align-items: center; }
.clab-pin { display: inline; margin: 0 0 0 4px; }
.clab-world, .clab-place { width: auto; flex: 1 1 140px; min-width: 0; }
.clab-slider input[type=range] { width: 100%; min-width: 0; }
.clab-num { width: 100%; box-sizing: border-box; background: var(--void); color: var(--ink); border: 1px solid var(--rule); border-radius: 4px;
  padding: 1px 4px; font: 12px ui-monospace, Consolas, monospace; text-align: right; }
.clab-num:focus { outline: none; border-color: var(--accent); }
.clab-num.clab-typed { border-color: var(--accent); color: var(--accent); }
.clab-label { color: var(--ink); font-size: 12px; overflow-wrap: anywhere; }
.clab-val { color: var(--muted); font-size: 12px; text-align: left; white-space: nowrap; overflow: hidden; }
.clab-select { width: 100%; background: var(--plate); color: var(--ink); border: 1px solid var(--edge); border-radius: 5px; padding: 3px; font: inherit; }
.clab-opt { margin: 4px 0; }
.clab-check { display: block; color: var(--muted); font-size: 12px; margin-top: 4px; }
.clab-out { width: 100%; box-sizing: border-box; margin-top: 4px; background: var(--void); color: var(--ink); border: 1px solid var(--rule); font: 11px/1.3 ui-monospace, Consolas, monospace; }
.clab-photo { position: fixed; top: 12px; left: 12px; z-index: 9001; background: var(--void); border: 1px solid var(--edge); border-radius: 6px; overflow: hidden; }
.clab-photo img { display: block; width: 100%; height: auto; max-height: calc(100vh - 60px); object-fit: contain; }
.clab-cap { color: var(--muted); font: 12px system-ui, sans-serif; padding: 4px 8px; }
`;
  document.head.appendChild(s);
}

/** The lab, made once a page (`main.ts`'s `loadCloudLab`). */
export function makeCloudLab(host: LabHost): CloudLab {
  return new CloudLab(host);
}
