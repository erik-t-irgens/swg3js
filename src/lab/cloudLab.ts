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
import { CLOUD_FLIGHT, CLOUD_TUNE } from '../sky/clouds/cloudTune.ts';
import { CLOUD_TYPE_TUNE, cloudLayerHigh, type CloudTypeId } from '../sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE } from '../sky/clouds/cloudMap.ts';
// The cut's dials (pure: their starts are read here, every change goes through the clouds helper or the dials' own setters).
import { RECIPE_START, RECIPE_TUNE } from '../sky/clouds/cloudRecipe.ts';
import { dialNumber, dialUnit, movedLine, type Dial, type DialGroup, type DialSet } from '../ui/dials.ts';
// Step 2's part B: each low type's sheet by situation (pure: the lab sets them through their own setters and previews strengths).
import {
  PLACE_KEYS,
  SHEET_ANVIL_KEYS,
  SHEET_KEYS,
  SHEET_KEY_NOTES,
  SHEET_KEY_WORDS,
  SHEET_STRENGTH,
  SHEET_TYPES,
  SITUATIONS,
  SITUATION_NOTES,
  SITUATION_WORDS,
  SIT_AFTER_RAIN,
  SIT_RAINING,
  situationTakes,
  baseOf,
  changeHeld,
  changeOf,
  clearSheet,
  clearSheetBase,
  clearSheetChange,
  clearSheets,
  setSheetBase,
  setSheetChange,
  setSituationPreview,
  sheetRangeOf,
  sheetsMoved,
  SHEETS,
  type SheetKey,
  type SheetType,
} from '../sky/clouds/cloudSheets.ts';
import { CLOUD_TYPE_WORDS } from '../sky/clouds/cloudLayers.ts';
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
  LAB_LIGHTS,
  LAB_QUALITIES,
  LAB_RECIPE_PRESETS,
  LAB_TYPES,
  approachAt,
  benchView,
  clearestTurn,
  cutGridOf,
  frameCamera,
  labLayer,
  labLightOf,
  labNumber,
  labPresetOf,
  labTyped,
  labTypeOf,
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
 * The dial set's groups the lab shows as its tabs (this type's curves are taken from two of them): what Defaults puts back and
 * what Copy line writes. The map's tune, the layers' own sliders and the ships' ceiling are the debug menu's alone.
 */
export const LAB_DIAL_GROUPS: readonly string[] = ['The scale', 'The situations', 'The density', 'The type curves', 'His recipe', 'The look', 'The march'];

/** Step 2's part B: whether every sheet stands at its start (Defaults' count). */
function sheetsAtStartNow(): boolean {
  return Object.keys(sheetsMoved()).length === 0;
}

/** Where a dial's start is read: the cut's from `RECIPE_START` (its code's own), every other from the set's shipped value. */
function dialStart(set: DialSet, d: Dial): number | string | undefined {
  const m = /^tune\.recipe\.(\w+)$/.exec(d.key);
  if (m && m[1] in RECIPE_START) return RECIPE_START[m[1] as keyof typeof RECIPE_START];
  return set.shipped.get(d.key);
}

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
  /** The options' section, hidden while no wave has a row in it. */
  private optionsSec: HTMLElement | null = null;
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
  private bestBack: Record<string, number> | null = null;
  private busy = false;
  /**
   * Counted up at every close; a step records it as it starts (`stepGen`) and stops at its next check (`live`) once a close has
   * moved it, so nothing a step was still doing is written after the lab has given the game back.
   */
  private gen = 0;
  private stepGen = 0;
  /** What stood when the lab opened, given back when it closes: god mode, the dusk sun's height, the clouds' switch, his place, the eye's hold. */
  private before: { god: boolean; lowDeg: number; cloudsOn: boolean; at: [number, number, number]; planet: string; eyeHeld: boolean } | null = null;
  /** Whether the eye's hold now is the lab's own. */
  private eyeByLab = false;
  private nextLine = 0;
  private lastFrame = 0;
  private frameMs = 16.7;
  private dialGroup = 'type';
  /** Step 2's part B: the Type sheets tab's sheet and situation (Base or one of the ten). */
  private sheetPick: SheetType = 'cumulus';
  private situationPick = 'base';
  /**
   * The sliders' number fields: what is typed and not yet applied, by the slider's key (kept across every redraw of the panel, so a
   * step finishing while he types never takes it), the key of the field he is typing in, and the field each key has now.
   */
  private readonly drafts = new Map<string, string>();
  private typing: string | null = null;
  private readonly fields = new Map<string, HTMLInputElement>();
  /** Above nought while the panel is drawn again: a field taken out then is not left by him, so nothing is applied. */
  private rendering = 0;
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
  }

  /** `?lab=clouds`: past the select screen (its Play pressed, as the bench presses it), into a world, then open. */
  async boot(): Promise<void> {
    const t0 = performance.now();
    while (!this.host.inWorld() && performance.now() - t0 < 600_000) {
      const start = document.querySelector('#start');
      const play = document.querySelector<HTMLButtonElement>('.cs-go .cs-play[data-act="play"]');
      if (start && !start.classList.contains('hidden') && !start.classList.contains('is-busy') && play) play.click();
      await wait(500);
    }
    if (this.host.inWorld()) await this.openLab();
  }

  /** `__debug.lab(o)`: open (the default), `{ close: true }`, or `{ state: true }` for what it holds. */
  async console(o?: unknown): Promise<unknown> {
    const a = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
    if (a.close === true) {
      return this.closeLab();
    }
    if (a.state === true) return { open: this.open, state: this.state, subject: this.subject, heaps: this.heaps, pose: this.pose, frameMs: Math.round(this.frameMs * 10) / 10 };
    if (!this.host.inWorld()) return 'enter a world first (or load the page with ?lab=clouds, which presses Play)';
    if (!this.open && this.busy) return 'the lab is still stopping its last step: ask again in a moment';
    if (!this.open) await this.openLab();
    return 'the cloud lab is open: H hides the panel, Esc stops the approach, Defaults puts every dial back; __debug.lab({ close: true }) closes it';
  }

  // ------------------------------------------------------------------------------------------------------------ the stage

  private async openLab(): Promise<void> {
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
    this.before = { god: d0.god()?.on === true, lowDeg: SKY_HOURS.lowDeg, cloudsOn, at: this.host.playerAt(), planet: this.host.planetId(), eyeHeld };
    this.open = true;
    // Step 2's part B: the lab opens at the sheets' Base (every situation's strength nought, Live off: the base sheets, the look as it
    // was), the Type sheets tab on the laid type's sheet where it has one.
    setSituationPreview({}, false);
    this.situationPick = 'base';
    if ((SHEET_TYPES as readonly string[]).includes(this.state.type)) this.sheetPick = this.state.type as SheetType;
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
      if (this.host.planetId() !== this.state.world) await this.travel(this.state.world);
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

  private closeLab(): string {
    if (!this.open) return 'the cloud lab was not open';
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
    if (this.bestBack) d.clouds({ tune: { march: this.bestBack } });
    this.bestBack = null;
    CLOUD_FLIGHT.asked = false;
    MATCH_HOLD.on = false;
    d.sky({ match: null });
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
    // The world's own layers, and its level following the weather again (the lab held it at none).
    d.clouds({ reset: true, level: null });
    if (b && !b.cloudsOn) d.clouds({ on: false });
    if (b) {
      d.god(b.god);
      // Put back where he stood, on the world he stood on (a lab that travelled leaves him at its stage, and says so).
      if (this.host.planetId() === b.planet) d.teleport(b.at[0], b.at[2]);
    }
    const ui = document.getElementById('ui');
    if (ui) ui.style.visibility = '';
    for (const n of [this.root, this.photoBox, this.overlay]) n?.remove();
    this.root = this.photoBox = this.overlay = null;
    if (this.dropped) URL.revokeObjectURL(this.dropped);
    this.dropped = null;
    const back = b && this.host.planetId() === b.planet ? 'and you are back where you stood' : `and you are on ${this.host.planetId()}, at the lab's stage (travel back as you like)`;
    return `the cloud lab is closed: the camera, the hour, the weather, the clouds, god mode and the eye are as they were, ${back}`;
  }

  private async travel(world: string): Promise<void> {
    this.say(`travelling to ${world}`);
    MATCH_HOLD.on = false;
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

  /** The stage's middle in the world's frame (the kept place is in the client's own, as the bench's `at.swg`). */
  private stage(): [number, number] {
    return this.host.swgToWorld(this.state.stageX, this.state.stageZ) ?? [0, 0];
  }
  // ---------------------------------------------------------------------------------------------------------- the subject

  private async layType(): Promise<void> {
    this.live();
    const t = labTypeOf(this.state.type);
    D().clouds({ layers: [labLayer(t, this.layerOver())], level: 0, now: true });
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
      this.lastFrame = t;
      this.flyStep(t);
      if (this.approachT0 >= 0) {
        const k = (t - this.approachT0) / (APPROACH.seconds * 1000);
        this.writeHold(approachAt(k, this.subject, this.sunDir(), this.turnNow));
        if (k >= 1) this.approachT0 = -1;
      }
      if (this.frameLine && t >= this.nextLine) {
        this.nextLine = t + 500;
        const dist = Math.round(Math.sqrt((this.pose.x - this.subject.x) ** 2 + (this.pose.z - this.subject.z) ** 2));
        this.frameLine.textContent = `frame ${this.frameMs.toFixed(1)} ms · ${(dist / 1000).toFixed(1)} km from the subject · camera ${Math.round(this.pose.y)} m · flying ${Math.round(this.fly.speed)} m/s (wheel) · flight mode ${CLOUD_FLIGHT.on ? 'on' : 'off'}`;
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
    // Once closed the march's dials and the flight word are the game's: nothing moved again.
    if (!this.open) return;
    const q = this.state.quality;
    const d = D();
    if (q === 'best') {
      if (!this.bestBack) {
        const back: Record<string, number> = {};
        for (const k of Object.keys(LAB_BEST)) back[k] = (CLOUD_TUNE as Record<string, number>)[k];
        this.bestBack = back;
      }
      d.clouds({ tune: { march: LAB_BEST } });
    } else if (this.bestBack) {
      d.clouds({ tune: { march: this.bestBack } });
      this.bestBack = null;
    }
    CLOUD_FLIGHT.asked = q === 'ship';
    await frames(2);
    this.live();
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
    const defaults = el('button', 'clab-x', 'Defaults');
    defaults.title =
      "every dial of every tab (this type's curves, the density, his recipe, the look, the march) back to its start; the cloud, its cover, the camera, the sun and the quality stay as they are (a type's button puts its own layer and cover back)";
    defaults.onclick = () => void this.run('putting every dial back to its start', () => this.defaults());
    const close = el('button', 'clab-x', 'Close');
    close.onclick = () => this.closeLab();
    tools.append(defaults, close);
    head.appendChild(tools);
    root.appendChild(head);
    this.statusLine = el('div', 'clab-status', this.statusLine?.textContent ?? '');
    root.appendChild(this.statusLine);
    this.frameLine = el('div', 'clab-frame', '');
    root.appendChild(this.frameLine);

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
    sub.appendChild(this.slider('Cover', "the layer's cover, 0 clear to 1 overcast (the type's own to start); lower thins the field so one cloud stands clear", 0.05, 1, 0.01, () => (this.state.cover >= 0 ? this.state.cover : labTypeOf(this.state.type).cover), (v) => {
      this.state.cover = v;
      this.save();
      void this.run('laying the cover', async () => {
        await this.layType();
        await this.findSubject();
        await this.standCamera();
      });
    }, { key: 'lab.cover' }));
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
    cam.appendChild(this.slider('Distance', 'the framing distance, a share of its start', 0.3, 4, 0.05, () => this.state.zoom, (v) => {
      this.state.zoom = v;
      this.save();
      void this.run('moving the camera', () => this.standCamera());
    }, { key: 'lab.zoom', unit: '×' }));
    cam.appendChild(this.slider('Field of view', 'degrees, top to bottom', 20, 90, 1, () => this.state.fov, (v) => {
      this.state.fov = v;
      this.save();
      MATCH_HOLD.fov = v;
    }, { key: 'lab.fov', unit: '°' }));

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
      light.appendChild(this.slider('Sun height', 'degrees over the horizon', 0, 50, 0.5, () => this.state.lowDeg, (v) => {
        this.state.lowDeg = v;
        this.save();
        SKY_HOURS.lowDeg = v;
      }, { key: 'lab.lowDeg', unit: '°' }));
    }
    light.appendChild(this.slider('Sun side', 'the view turned from the sun: 0 faces it, 90 has it to the side, 180 behind you', -180, 180, 5, () => this.state.rot, (v) => {
      this.state.rot = v;
      this.save();
      void this.run('turning the view', () => this.standCamera());
    }, { key: 'lab.rot', unit: '°' }));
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
    ph.appendChild(this.slider('Photo size', "a share of the screen's width", 15, 70, 1, () => this.state.photoSize, (v) => {
      this.state.photoSize = v;
      this.save();
      if (this.photoBox) this.photoBox.style.width = `${v}vw`;
    }, { key: 'lab.photoSize', unit: '%' }));

    // The presets (and any wave's rows to compare)
    const op = this.section(root, 'Presets', 'Each lays its cloud and sets every dial of his recipe to its start and then its own. A button stays lit while its preset stands.');
    this.optionsSec = op;
    this.optionsBox = el('div');
    op.appendChild(this.optionsBox);
    this.renderOptions();

    // The dials
    const di = this.section(root, 'Dials', "The clouds' own sliders. Type a number in a box and press Enter (or click away) to set it exactly; Defaults, at the top, puts every one back. Copy line gives the line to paste back to me.");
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

  private renderOptions(): void {
    const box = this.optionsBox;
    if (!box) return;
    box.textContent = '';
    // The section hides whole while no row and no preset stands (as it did between the density model's row and the Shape row).
    if (this.optionsSec) this.optionsSec.hidden = LAB_OPTIONS.length === 0 && LAB_RECIPE_PRESETS.length === 0;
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
  }

  /**
   * The groups the panel's dials show: the curves of the types laid (a low type's are the cut's, `tune.recipe.<type>From` and `To`,
   * since his recipe draws it; an alto or cirro type's are ours' profile's, which still draws it), the density (ours', the alto and
   * cirro layers'), his recipe (the low layers' cut), the look, the march.
   */
  private dialGroups(): { id: string; title: string; group: DialGroup }[] {
    const set = this.host.cloudDials();
    if (!set) return [];
    const by = (title: string) => set.groups.find((g) => g.title === title);
    const out: { id: string; title: string; group: DialGroup }[] = [];
    const curves = by('The type curves');
    const recipe = by('His recipe');
    const mix = this.state.mix ? labPresetOf(this.state.mix) : null;
    const types = mix ? mix.layer.types : [this.state.type];
    const dials: Dial[] = [];
    for (const t of types) {
      if (cloudLayerHigh([t])) dials.push(...(curves?.dials.filter((d) => d.key.startsWith(`tune.profileTypes.${t}.`)) ?? []));
      else dials.push(...(recipe?.dials.filter((d) => d.key === `tune.recipe.${t}From` || d.key === `tune.recipe.${t}To`) ?? []));
    }
    const name = mix ? mix.label : `${labTypeOf(this.state.type).label}'s`;
    const high = cloudLayerHigh(types);
    out.push({
      id: 'type',
      title: `${name} curves`,
      group: {
        title: high ? 'The type curves' : 'His recipe',
        note: high ? curves?.note : "Each type's height curve in the cut, shares of its column: where its top starts to thin, and where it is gone.",
        dials,
      },
    });
    // Step 2's part B: each low type's sheet by situation (drawn by `drawSheets`, its dials the sheets' own setters).
    out.push({ id: 'sheets', title: 'Type sheets', group: { title: 'Type sheets', note: "Each low type's own sliders: its Base (fair air, midday, a mature cloud, calm) and the ten situations, each holding only the dials you move as a change from the base, added by how strongly each applies now.", dials: [] } });
    for (const [id, gTitle, title] of [['scale', 'The scale', 'Scale'], ['situations', 'The situations', 'Situations'], ['profile', 'The density', 'The density (alto, cirro)'], ['recipe', 'His recipe', 'His recipe'], ['look', 'The look', 'The look'], ['march', 'The march', 'The march']] as const) {
      const g = by(gTitle);
      if (g) out.push({ id, title, group: g });
    }
    return out;
  }

  /**
   * Step 2's part B, the Type sheets tab: the sheet (one of the six low types; the laid type's to start), the situation (Base or one
   * of the ten: picking one puts it at full and every other at nought, unless Live), its note (what real clouds do and the sliders
   * to try, from his tab), every dial of the sheet as a slider showing the RESULT (base plus the situation's change) and storing the
   * change, a "moved" mark where the situation (or the base) holds it and a clear beside it, the sheet's own Defaults, and a strength
   * slider for each situation to preview blends, or with Live the game's own strengths as numbers.
   */
  private drawSheets(box: HTMLElement): void {
    const t = SHEET_TYPES.indexOf(this.sheetPick);
    const live = SHEET_STRENGTH.live[0] > 0.5;
    box.appendChild(el('div', 'clab-note', "Sheet: the low type whose own sliders these are (Towers' mix holds three). Situation: Base, or one of the ten put at full to tune its change; each slider shows the result and stores the change from the base."));
    box.appendChild(this.buttons(SHEET_TYPES.map((x) => ({ id: x, label: CLOUD_TYPE_WORDS[x], note: `${CLOUD_TYPE_WORDS[x]}'s own sheet` })), this.sheetPick, (v) => {
      this.sheetPick = v as SheetType;
      this.renderDials();
    }));
    box.appendChild(this.buttons([{ id: 'base', label: 'Base', note: 'fair air, midday, a mature cloud, calm' }, ...SITUATIONS.map((s, i) => ({ id: s, label: `${SITUATION_WORDS[s]}${this.situationMoved(t, i) ? ' •' : ''}`, note: SITUATION_NOTES[this.sheetPick][s] ?? '' }))], this.situationPick, (v) => {
      this.situationPick = v;
      if (!(SHEET_STRENGTH.live[0] > 0.5)) setSituationPreview(v === 'base' ? {} : { [v]: 1 }, false);
      this.say(v === 'base' ? `${CLOUD_TYPE_WORDS[this.sheetPick]}: its base` : `${SITUATION_WORDS[v as keyof typeof SITUATION_WORDS]}${live ? ' (Live: the game\'s own strengths stand)' : ' at full, every other at nought'}`);
      this.renderDials();
    }));
    const s = this.situationPick === 'base' ? -1 : SITUATIONS.indexOf(this.situationPick as (typeof SITUATIONS)[number]);
    box.appendChild(el('div', 'clab-note', SITUATION_NOTES[this.sheetPick][s < 0 ? 'base' : SITUATIONS[s]] ?? ''));
    for (let k = 0; k < SHEET_KEYS.length; k++) {
      const key = SHEET_KEYS[k];
      if (SHEET_ANVIL_KEYS.has(key) && this.sheetPick !== 'cumulonimbus') continue;
      if (s >= SIT_RAINING && !PLACE_KEYS.includes(key)) continue;
      // Step 2's part B fix: what this situation may not hold says why (Updraft and the stretch are a base's alone; After rain moves
      // no size, swirl or lean).
      const why = s >= 0 ? situationTakes(s, key) : null;
      if (why) {
        box.appendChild(el('div', 'clab-note', `${SHEET_KEY_WORDS[key]}: not in ${SITUATION_WORDS[SITUATIONS[s]]} (${why})`));
        continue;
      }
      box.appendChild(this.sheetRow(t, s, k, key));
    }
    const row = el('div', 'clab-row');
    const def = el('button', 'clab-b', `Defaults of ${CLOUD_TYPE_WORDS[this.sheetPick]}`);
    def.title = "this sheet's base back to the shared start (His recipe's) and every one of its situations empty";
    def.onclick = () => {
      clearSheet(t);
      this.say(`${CLOUD_TYPE_WORDS[this.sheetPick]}'s sheet back to its start`);
      this.renderDials();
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
        box.appendChild(el('div', 'clab-note', `${name}: ${(SHEET_STRENGTH.liveNow[i]).toFixed(2)}${slow}${i === SIT_RAINING ? ' (each place its own)' : i > SIT_RAINING ? ' (no age until step 3)' : ''}`));
        continue;
      }
      box.appendChild(this.slider(`${name} strength`, `how strongly ${name} applies in this preview (0 none, 1 whole)`, 0, 1, 0.01, () => SHEET_STRENGTH.preview[i], (v) => {
        setSituationPreview({ [SITUATIONS[i]]: v }, false, true);
      }, { key: `lab.strength.${SITUATIONS[i]}` }));
    }
  }

  /** Whether a situation of a sheet holds any dial (its button's mark). */
  private situationMoved(t: number, s: number): boolean {
    for (let k = 0; k < SHEET_KEYS.length; k++) if (changeHeld(t, s, k)) return true;
    return false;
  }

  /** One sheet dial's row: its slider showing the result (base plus the situation's change), a "moved" mark and its clear. */
  private sheetRow(t: number, s: number, k: number, key: SheetKey): HTMLElement {
    const [lo, hi] = sheetRangeOf(key);
    const span = hi - lo;
    const step = span > 10000 ? 100 : span > 100 ? 1 : span > 10 ? 0.5 : span > 1 ? 0.01 : 0.001;
    const metres = ['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'flatBase', 'denseFrom', 'anvilDepth', 'anvilLean'].includes(key);
    const held = s < 0 ? SHEETS.ownSet[t * SHEET_KEYS.length + k] === 1 : changeHeld(t, s, k);
    const more = SHEET_KEY_NOTES[key] ? ` (${SHEET_KEY_NOTES[key]})` : '';
    const note = s < 0 ? `${SHEET_KEY_WORDS[key]}, ${CLOUD_TYPE_WORDS[SHEET_TYPES[t]]}'s base (the shared start, His recipe's, until moved here)${more}` : `${SHEET_KEY_WORDS[key]} at ${SITUATION_WORDS[SITUATIONS[s]]} whole: the slider shows the result; what is kept is its change from the base (${changeOf(t, s, k) >= 0 ? '+' : ''}${changeOf(t, s, k)})${more}`;
    const r = this.slider(`${held ? '• ' : ''}${SHEET_KEY_WORDS[key]}`, note, lo, hi, step, () => (s < 0 ? baseOf(t, k) : Math.min(hi, Math.max(lo, baseOf(t, k) + changeOf(t, s, k)))), (v) => {
      const w = s < 0 ? setSheetBase(t, k, v) : setSheetChange(t, s, k, v - baseOf(t, k));
      if (w.length) this.say(w.join('; '));
      this.renderDials();
    }, { key: `sheet.${SHEET_TYPES[t]}.${s < 0 ? 'base' : SITUATIONS[s]}.${key}`, unit: metres ? 'm' : key === 'rise' ? 'm/s' : '' });
    if (held) {
      const c = el('button', 'clab-x', 'clear');
      c.title = s < 0 ? 'back to the shared start' : 'this situation changes it no more';
      c.onclick = () => {
        if (s < 0) clearSheetBase(t, k);
        else clearSheetChange(t, s, k);
        this.renderDials();
      };
      r.appendChild(c);
    }
    return r;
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
    const groups = this.dialGroups();
    box.appendChild(this.buttons(groups.map((g) => ({ id: g.id, label: g.title, note: g.group.note ?? '' })), this.dialGroup, (v) => {
      this.dialGroup = v;
      this.renderDials();
    }));
    const g = groups.find((x) => x.id === this.dialGroup) ?? groups[0];
    if (!g) return;
    if (g.id === 'sheets') {
      this.drawSheets(box);
      return;
    }
    if (g.id === 'march' && this.state.quality === 'best') box.appendChild(el('div', 'clab-note', 'Best possible has moved some of these; they go back when you leave it, and Copy line leaves them out.'));
    for (const d of g.group.dials) box.appendChild(this.dialRow(d));
  }

  private dialRow(d: Dial): HTMLElement {
    if (d.kind === 'choice') {
      const r = el('div', 'clab-opt');
      r.appendChild(el('div', 'clab-label', d.label));
      r.title = d.note;
      r.appendChild(this.buttons(d.choices.map((c) => ({ id: c, label: c, note: d.note })), d.get(), (v) => {
        const w = d.set(v);
        this.say(`${d.label}: ${v}${w.length ? ` (${w.join('; ')})` : ''}`);
        this.renderDials();
        this.renderOptions();
      }));
      return r;
    }
    return this.slider(d.label, d.note, d.min, d.max, d.step, () => d.get(), (v) => {
      const w = d.set(v);
      if (w.length) this.say(`${d.label}: ${w.join('; ')}`);
    }, { key: d.key, num: (v) => dialNumber(d, v), unit: (v) => dialUnit(d, v) });
  }

  /** The march's dials best possible holds while it stands (their keys), none on the game's drawing. */
  private bestKeys(): Set<string> {
    return new Set(this.state.quality === 'best' ? Object.keys(LAB_BEST).map((k) => `tune.march.${k}`) : []);
  }

  /** The line of the dials moved, less the march's dials best possible moved for itself. */
  private dialLine(): string {
    const set = this.host.cloudDials();
    if (!set) return '';
    const skip = this.bestKeys();
    const only: DialSet = { helper: set.helper, shipped: set.shipped, groups: set.groups.filter((g) => LAB_DIAL_GROUPS.includes(g.title)).map((g) => ({ ...g, dials: g.dials.filter((d) => !skip.has(d.key)) })) };
    // Step 2's part B: and every sheet's moved values, compact, standing alone (each sheet put back to its start first).
    const moved = sheetsMoved();
    const sheets = Object.keys(moved).length ? `__debug.clouds({ tune: { sheets: ${JSON.stringify(moved)}, replaceSheets: true } })` : '';
    return [movedLine(only), sheets].filter((x) => x).join('\n');
  }

  /**
   * Defaults: every dial of every tab (`LAB_DIAL_GROUPS`: the scale, every type's curves, the density, his recipe, the look, the march) back to
   * its start through its own setter, the cut's from `RECIPE_START` and every other from the set's shipped value. The view, the sun
   * and the quality stay: best possible's own march dials keep standing while it does, and what leaving it gives back becomes their
   * starts. What is typed and not applied is dropped. Where the dilation moved, the noise bakes again behind the loading screen and
   * this waits for it, as a preset does.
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
    let moved = 0;
    for (const g of set.groups) {
      if (!LAB_DIAL_GROUPS.includes(g.title)) continue;
      for (const d of g.dials) {
        const start = dialStart(set, d);
        if (start === undefined) continue;
        if (best.has(d.key)) {
          // Held by best possible: what leaving it puts back is the start.
          const k = d.key.slice('tune.march.'.length);
          if (this.bestBack && typeof start === 'number') this.bestBack[k] = start;
          continue;
        }
        if (d.get() === start) continue;
        moved++;
        if (d.kind === 'number' && typeof start === 'number') words.push(...d.set(start));
        else if (d.kind === 'choice' && typeof start === 'string') words.push(...d.set(start));
      }
    }
    // Step 2's part B: every sheet back to its start and the preview at Base (the situations' dials are a tab of their own, above).
    if (!sheetsAtStartNow()) moved++;
    clearSheets();
    setSituationPreview({}, SHEET_STRENGTH.live[0] > 0.5);
    this.situationPick = 'base';
    this.drafts.clear();
    this.typing = null;
    const baked = RECIPE_TUNE.dilate !== dilate ? `; ${await recipeDrawn()}` : '';
    this.live();
    this.renderDials();
    const said = words.filter((w) => !/^the cut: set/.test(w));
    this.say(`${moved ? `every dial back to its start (${moved} had moved)` : 'every dial stood at its start'}${baked}${said.length ? ` (${said.join('; ')})` : ''}`);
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
      if (v !== get()) set(v);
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
      set(Number(input.value));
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
    r.append(name, input, field, unit);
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
.clab-slider { display: grid; grid-template-columns: 108px minmax(60px, 1fr) 64px 30px; gap: 6px; align-items: center; margin: 3px 0; }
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
