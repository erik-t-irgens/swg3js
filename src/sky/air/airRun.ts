// The air of one world in play (the GPU port's pass 2, wave 1): its rows fitted behind the loading screen by the fit's
// worker (`airFit.ts`), the mix's rows blended into the twin each frame (`airTwin.ts`), the frame record the drawers read
// (`AIR.frame`), `SwgSky.lighting`'s fields written from the twin (after keeping SWG's own of the hour in `AIR.swg`, the
// steer's reference), and the card's tables drawn once a frame (`airTables.ts`, WebGPU only, loaded
// by a dynamic import so nothing of three's WebGPU build reaches the WebGL path).
//
// The world makes one of these on WebGPU under our sky (`World.loadSky`) and nowhere else: on WebGL, and under SWG's sky,
// nothing here runs and the lighting is the ramps' as it always was.
//
// The sky's time: the air reads only the sun's and the moon's directions (the day's `sunDir` and `moonDir`, whatever moves
// them: the day's path today, wave 5's orbits later) and the hour; nothing here keeps a clock of its own.
import * as THREE from 'three';
import { GPU } from '../../core/gpuSwitch.ts';
import { AIR, AIR_UNITS, type AirTables } from './airApi.ts';
import { AIR_DIAL_STATE, AIR_FARTHEST, AIR_FILE_FIELDS, AIR_PAINTED_BLUE, F, LUMA_B, LUMA_G, LUMA_R, airDialsOf, clearDayOf, newAirRecord, ozoneOf, rayleighFloorOf, recordWords, setHazeGlow, setHazeTint, setSight, setSmoke, smokeOn, worldRecord, type AirRecord } from './airParams.ts';
import { AirTwin, DEPTH_FLOATS, IN, MOON_SHARE, PSI_FLOATS, SMOKE_FLOATS, TWIN_STEPS, buildDepthTable, buildPsiTable, buildSmokeTable, sceneUnits, steerGain, writeTwinLighting, type TwinLighting } from './airTwin.ts';
import { SMOKE_DIAL_NAMES, type SmokeDials } from '../look/airProfile.js';
import { clearAirOf, fitGradients, fitSkyOf, type ClearAir, type FitAsk, type FitReply, type FitRow } from './airFit.ts';
import { MURK_LEVELS } from './murkApi.ts';
import { MIX_ROWS } from '../../world/weatherSchedule.ts';
import { PAIR_TUNE, STAR_WHITE, SYSTEM_SUNS, casterOf, secondOf, starLinear } from '../stars.ts';
import { registerAirDials } from './airDials.ts';
import { SKY_MOTION } from '../system/skyMotion.ts';
// (the sky round, maker L) the shade's dials (the night's floor) and the system's star laid on fitted rows
import { SHADE_AIR, SHADE_TUNE } from '../system/skyShade.ts';
import { setStar } from './airParams.ts';

/** The scene's units, worked once as the module loads (`sceneUnits`: a clear Tatooine noon's sun at today's key light there). */
AIR_UNITS.scene = sceneUnits();
// The visibility and steer dials join the sky's set before the menu first asks for it.
registerAirDials();

/** How long an arrival waits for the fit's worker before it takes the world's base record (it answers in a few hundred ms). */
export const FIT_WAIT_MS = 8000;

/** What the run reads of the day (`DayCycle`'s fields). */
export interface AirDay {
  readonly sunDir: THREE.Vector3;
  readonly moonDir: THREE.Vector3;
  readonly isDay: boolean;
}

/** What the run reads of the sky's mix (`SwgSky`'s accessors). */
export interface AirMix {
  readonly mixLength: number;
  mixBlock(i: number): object | null;
  readonly mixWeights: Float64Array;
}

/** The sky's lighting fields the run writes (`SwgSky.lighting`), each a colour and its scale. */
type Lighting = TwinLighting & { clear: { r: number; g: number; b: number } };

export class AirRun {
  readonly planet: string;
  readonly twin = new AirTwin();
  /** Each row's record and multiple scattering, by the sky's block (identity), and the world's base for anything else. */
  private readonly rows = new Map<object, number>();
  private readonly recs: AirRecord[] = [];
  private readonly psis: Float32Array[] = [];
  private readonly base: AirRecord;
  private readonly basePsi = new Float32Array(PSI_FLOATS);
  /** The mix's rows and weights last blended (so a frame whose mix did not move blends nothing). */
  private readonly lastRows = new Int32Array(MIX_ROWS);
  private readonly lastWeights = new Float64Array(MIX_ROWS);
  private lastN = -1;
  /** Kept slots the blend is handed: as many as the sky blends rows (the weather's levels are fewer). */
  private readonly mixRecs: AirRecord[] = [];
  private readonly mixPsis: Float32Array[] = [];
  private readonly mixW = new Float64Array(MIX_ROWS);
  /**
   * How much of each weather level is in force (`murkApi.ts`' `MURK.levels`, which the weather writes), and the clear air goes by it
   * alone: walking into a town never changes the sky or how far one sees. Null reads the sky's mix instead, for a sky with no weather
   * over it (the planet viewer's).
   */
  byLevel: ArrayLike<number> | null = null;
  /** The row whose record each level takes: one of that level, else of the nearest below. */
  private readonly levelRow = new Int32Array(MURK_LEVELS);
  /** What the clear air goes by (`clearAirOf`): the world's ordinary ground, once its areas are counted (`useGround`). */
  private clear: ClearAir;
  /** The second star's colour times its strength (luminance of the caster's share), or null for a world of one. */
  private readonly sun2Rgb: Float64Array | null;
  /** The dials' count last seen, and the visibility the rows were last set to. */
  private dialSeen = -1;
  private visSet = 0.5;
  /** Pass 2, wave 2: the ozone's limits the rows were last fitted under (the owner's dials), and a kept pair to read the dials into. */
  private readonly ozSet: [number, number] = [0.75, 4];
  private readonly ozNow: [number, number] = [0.75, 4];
  /** How many times a number the clean air is fitted from moved and asked for a refit (`frame`'s `cleanMoved`), for the report. */
  refits = 0;
  /** The colour wave (pass 3, W1): the floor on the noon hold's thinning and the star's white share the rows were last fitted under. */
  private floorSet = 0.6;
  private whiteSet = 1;
  /** The id this sky's chosen blue and its painting's number are kept under: the world's, or a zone's own (`airDials.ts`'s `blueIdOf`). */
  private readonly blueId: string;
  /**
   * The blue of the clear sky (the owner's slider; nought the painting's own) and the world's own clear day the rows' clean air was
   * last fitted under: either moved, the rows are fitted again. Each starts as a fraction, as every number of a frame's does.
   */
  private blueSet = 0.5;
  private clearSet = 0.5;
  /** The farthest any world sees (`AIR_FARTHEST`), as the rows were last set to it and as the last fit was asked with it. */
  private farSet = 0.5;
  private farAsked = 0.5;
  /** Pass 2, wave 4a: the haze colour the rows were last set to (the world's dials), and what the last fit was asked with. */
  private readonly hazeSet: [number, number, number] = [1, 1, 1];
  private readonly hazeAsked: [number, number, number] = [1, 1, 1];
  /** The sky and light fix round: the glow round the sun (the haze's g, the world's dial) the rows were last set to, and asked with. */
  private glowSet = 0.5;
  private glowAsked = 0.5;
  /**
   * Pass 2, wave 6: the smoke and ash dials the rows were last set to and the last fit was asked with (the world's: none to
   * start but Mustafar), the layer's shape its column table was made for, and that table (nought while none).
   */
  private readonly smokeSet: SmokeDials;
  private smokeAsked: SmokeDials;
  private readonly smokeTable = new Float64Array(SMOKE_FLOATS);
  private smokeShapeC = -1;
  private smokeShapeW = -1;
  private worker: Worker | null = null;
  private fitAsked = 0;
  private fitAnswered = 0;
  /** A fit was asked for while the worker still worked on the one before: asked again, with the dials as they then stand, at its answer. */
  private askAgain = false;
  private readonly fitWaiters: (() => void)[] = [];
  private lastFit: Omit<FitReply, 'records' | 'psis' | 'depth'> | null = null;
  private readonly sky: { planet: string; sunElevationDegrees: number; blocks: readonly FitRow[] };
  private readonly urlOf: (file: string) => string;
  /** The tables on WebGPU, once made. */
  private tables: (AirTables & { warm(camera: THREE.PerspectiveCamera): Promise<void> }) | null = null;
  disposed = false;
  /** Frames the run has written, for the report. */
  frames = 0;
  /**
   * (The sky round, maker L) under an applied system's shade: each sun's full light at the top of the air (the disc's, the
   * moons' and the card's tables'), and the air's share the twin last summed its sky with. Kept, written in place.
   */
  private readonly fullTop = new Float64Array(3);
  private readonly fullTop2 = new Float64Array(3);
  private airSeen = 0.5;
  /** The frame's numbers the caller writes before `frame`: the camera's height over the datum, metres, and the overcast (0 to 1). */
  heightM = 0.5;
  overcast = 0.5;

  constructor(planet: string, sky: { sunElevationDegrees: number; blocks: readonly FitRow[] }, urlOf: (file: string) => string, blueId: string = planet) {
    this.planet = planet;
    this.blueId = blueId;
    this.urlOf = urlOf;
    this.sky = { planet, sunElevationDegrees: sky.sunElevationDegrees, blocks: sky.blocks };
    this.base = worldRecord(planet);
    for (let i = 0; i < MIX_ROWS; i++) {
      this.mixRecs.push(this.base);
      this.mixPsis.push(this.basePsi);
    }
    // The colour wave (pass 3, W1): the second star's colour as the air takes it (`starLinear`, white-balanced on a Sun-like star).
    this.whiteSet = STAR_WHITE.share;
    this.floorSet = rayleighFloorOf(planet);
    this.sun2Rgb = secondOf(planet) ? new Float64Array(3) : null;
    this.secondColour();
    sky.blocks.forEach((b, i) => this.rows.set(b, i));
    this.clear = clearAirOf(sky.blocks);
    // Every row of a level is one record, whichever area's it is.
    for (let l = 0, last = 0; l < MURK_LEVELS; l++) {
      const i = sky.blocks.findIndex((b) => b.weatherIndex === l);
      if (i >= 0) last = i;
      this.levelRow[l] = last;
    }
    const dials = airDialsOf(planet);
    this.blueSet = airDialsOf(blueId).blue;
    this.clearSet = clearDayOf(planet);
    this.visSet = dials.visibilityKm;
    this.farSet = AIR_FARTHEST.km;
    setSight(this.base, this.visSet, 1, this.farSet);
    // Pass 2, wave 4a: the world's haze colour (its dials; grey to start).
    this.hazeSet[0] = dials.hazeR;
    this.hazeSet[1] = dials.hazeG;
    this.hazeSet[2] = dials.hazeB;
    setHazeTint(this.base, dials.hazeR, dials.hazeG, dials.hazeB);
    // The sky and light fix round: the world's glow round the sun (its dial; its own haze's g to start).
    this.glowSet = dials.glow;
    setHazeGlow(this.base, dials.glow);
    // Pass 2, wave 6: the world's smoke and ash and its glow from below (its dials; none to start but Mustafar's measured
    // plume), laid after the haze as the fit lays them, the glow in the scene's units.
    this.smokeSet = smokeDialsOf(dials);
    this.smokeAsked = smokeDialsOf(dials);
    setSmoke(this.base, this.smokeSet);
    this.twin.glowScale = AIR_UNITS.scene;
    ozoneOf(planet, this.ozSet);
    this.dialSeen = AIR_DIAL_STATE.version;
    // The world's column densities on this thread at once (a millisecond): the transmittance is exact from the first frame,
    // whatever the fit's worker has yet to answer.
    const depth = new Float64Array(DEPTH_FLOATS);
    buildDepthTable(this.base, depth);
    this.twin.useDepth(depth);
    this.smokeShape();
    this.twin.useRecord(this.base, this.basePsi);
  }

  /** The colour wave: the second star's colour times its strength into its kept slot (at the run's start and a moved white share). */
  private secondColour(): void {
    const s2 = this.sun2Rgb;
    const second = secondOf(this.planet);
    if (!s2 || !second) return;
    const c = [1, 1, 1];
    starLinear(second.kelvin, c);
    s2[0] = c[0] * second.strength;
    s2[1] = c[1] * second.strength;
    s2[2] = c[2] * second.strength;
  }

  /**
   * Pass 2, wave 6: the smoke column table made again for the base record's layer where its middle or depth moved and the
   * layer is on (a few milliseconds on this thread, at a loading screen or a moved dial, never in a frame of play otherwise).
   */
  private smokeShape(): void {
    const b = this.base;
    if (!smokeOn(b)) return;
    if (b[F.smokeC] === this.smokeShapeC && b[F.smokeW] === this.smokeShapeW) return;
    this.smokeShapeC = b[F.smokeC];
    this.smokeShapeW = b[F.smokeW];
    buildSmokeTable(b, this.smokeTable);
    this.twin.useSmoke(this.smokeTable);
  }

  /**
   * The world's ordinary ground, by its area's name (null: not known): whose rows say how clear the air is and how blue. Its count comes
   * with the map of areas, before the first ask or, on a slow machine, after it: then the fit is asked for again.
   */
  useGround(name: string | null): void {
    const clear = clearAirOf(this.sky.blocks, name);
    if (clear.row === this.clear.row) return;
    this.clear = clear;
    if (this.fitAsked > 0) this.ask();
  }

  /**
   * The fit asked of the worker (at load, and again when one of the world's dials moves). One at a time: a slider dragged moves
   * the dials many times while the worker works on one answer (a fifth of a second to two seconds a world), and every ask posted
   * would be worked in turn with only the last one's answer taken, so the sky would stand still for the whole drag and its queue.
   */
  ask(): void {
    if (this.disposed) return;
    if (this.worker && this.fitAsked > this.fitAnswered) {
      this.askAgain = true;
      return;
    }
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./airFit.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<FitReply>) => this.take(e.data);
        this.worker.onerror = () => {
          // That ask is over: nothing will answer it. The worker goes with it (one that could not load never speaks again), so the
          // next ask makes a new one; and where a dial moved while it worked, the numbers as they stand are asked for once more.
          this.fitAnswered = this.fitAsked;
          this.dropWorker();
          const again = this.askAgain;
          this.askAgain = false;
          this.fallback('the fit worker failed');
          if (again) this.ask();
        };
      } catch {
        this.fallback('no fit worker');
        return;
      }
    }
    const sky = fitSkyOf(this.planet, this.sky.sunElevationDegrees, this.sky.blocks);
    const gradients: Record<string, string> = {};
    for (const f of fitGradients(sky, this.clear)) gradients[f] = this.urlOf(f);
    this.hazeAsked[0] = this.hazeSet[0];
    this.hazeAsked[1] = this.hazeSet[1];
    this.hazeAsked[2] = this.hazeSet[2];
    this.glowAsked = this.glowSet;
    this.farAsked = this.farSet;
    // Pass 2, wave 6: the smoke and ash asked with, so a dial moved while the worker works is laid again when it answers.
    this.smokeAsked = { ...this.smokeSet };
    // The world's saved air's record fields (wave 4b) and its glow round the sun (the fix round's dial, which the saved air's
    // forward glow sets: `bodiesFile.ts`) both handed over; the worker lays the fields, then the glow over them.
    // The colour wave (pass 3, W1): the world's floor on the noon hold's thinning and the star's white share handed over too.
    const ask: FitAsk = { id: ++this.fitAsked, sky, visibilityKm: this.visSet, gradients, ozoneMin: this.ozSet[0], ozoneMax: this.ozSet[1], hazeTint: [this.hazeSet[0], this.hazeSet[1], this.hazeSet[2]], fileFields: AIR_FILE_FIELDS[this.planet] ?? null, glow: this.glowSet, smoke: { ...this.smokeSet }, rayleighFloor: this.floorSet, starWhite: this.whiteSet, clearDayKm: this.clearSet, blue: this.blueSet, clear: this.clear, farthestKm: this.farSet };
    this.worker.postMessage(ask);
  }

  /** The worker let go: stopped, and nothing it had still to say heard. */
  private dropWorker(): void {
    const w = this.worker;
    if (!w) return;
    w.onmessage = w.onerror = null;
    w.terminate();
    this.worker = null;
  }

  /** Answers once the fit asked last has answered (or `ms` has gone by): an arrival waits on it behind its screen. */
  ready(ms: number = FIT_WAIT_MS): Promise<void> {
    if (this.fitAnswered >= this.fitAsked && this.fitAsked > 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const t = setTimeout(() => {
        this.fallback(`the fit did not answer in ${ms} ms`);
        resolve();
      }, ms);
      this.fitWaiters.push(() => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  /** The fit's answer taken: every row's record and multiple scattering, the world's column densities. */
  private take(r: FitReply): void {
    if (this.disposed) return;
    this.fitAnswered = r.id;
    if (r.error || r.records.length !== this.sky.blocks.length) {
      this.fallback(r.error ?? 'the fit answered for other rows');
    } else {
      this.recs.length = 0;
      this.psis.length = 0;
      for (let i = 0; i < r.records.length; i++) {
        this.recs.push(r.records[i]);
        this.psis.push(r.psis[i]);
      }
      // (the sky round, maker L, H) an applied system's star (its colour, brightness and size) laid on every fitted row, never
      // fitted, as the haze's colour is: the worker fitted the sky's hue under the table's star (its own copy of `stars.ts`)
      const sys = SYSTEM_SUNS.caster !== null && SYSTEM_SUNS.planet === this.planet ? SYSTEM_SUNS.caster : null;
      if (sys !== null) for (const rec of this.recs) setStar(rec, sys);
      if (r.depth.length === DEPTH_FLOATS) this.twin.useDepth(r.depth);
      const { records: _a, psis: _b, depth: _c, ...words } = r;
      this.lastFit = words;
      // Where SWG's painted noon put this clear sky, for the slider to stand at and to say.
      AIR_PAINTED_BLUE[this.blueId] = r.painted;
      this.lastN = -1;
      // A dial moved while the worker worked: the rows' haze follows it now, and the fit is asked again.
      if (this.visSet !== r.visibilityKm || this.farSet !== this.farAsked) this.setRowsVisibility();
      // Pass 2, wave 4a: likewise the haze's colour (its multiple scattering follows when the asked fit lands).
      if (this.hazeSet[0] !== this.hazeAsked[0] || this.hazeSet[1] !== this.hazeAsked[1] || this.hazeSet[2] !== this.hazeAsked[2] || this.glowSet !== this.glowAsked) this.setRowsHaze();
      // Pass 2, wave 6: likewise the smoke and ash (its multiple scattering follows when the asked fit lands).
      if (smokeMoved(this.smokeSet, this.smokeAsked)) this.setRowsSmoke();
    }
    // Dials moved while it worked: asked again as they stand now, and an arrival waiting waits for that answer.
    if (this.askAgain) {
      this.askAgain = false;
      this.ask();
      return;
    }
    const w = this.fitWaiters.splice(0);
    for (const f of w) f();
  }

  /** No fit: every row is the world's base record (its haze by its own fog share is still the fit's word), on this thread. */
  private fallback(why: string): void {
    if (this.disposed || this.recs.length) {
      const w = this.fitWaiters.splice(0);
      for (const f of w) f();
      return;
    }
    console.warn(`air: ${why}; every row takes the world's base record`);
    const depth = new Float64Array(DEPTH_FLOATS);
    buildDepthTable(this.base, depth);
    // Pass 2, wave 6: with the smoke and ash where the world's layer is on (its column table made at the run's start).
    buildPsiTable(this.base, depth, this.basePsi, TWIN_STEPS.psiDirs, TWIN_STEPS.psi, smokeOn(this.base) ? this.smokeTable : null);
    this.twin.useDepth(depth);
    this.lastN = -1;
    const w = this.fitWaiters.splice(0);
    for (const f of w) f();
  }

  /** Every row's haze set to the world's visibility times its share, never past the farthest day there is (a dial moved), at once on this thread. */
  private setRowsVisibility(): void {
    setSight(this.base, this.visSet, 1, this.farSet);
    for (const rec of this.recs) setSight(rec, this.visSet, rec[F.visShare], this.farSet);
    this.lastN = -1;
  }

  /** Every row's haze colour set to the world's dials (pass 2, wave 4a), at once on this thread; the fit's worker gives their multiple scattering. */
  private setRowsHaze(): void {
    const h = this.hazeSet;
    setHazeTint(this.base, h[0], h[1], h[2]);
    for (const rec of this.recs) setHazeTint(rec, h[0], h[1], h[2]);
    // The sky and light fix round: the glow round the sun with it (the haze's g; its multiple scattering the worker's too).
    setHazeGlow(this.base, this.glowSet);
    for (const rec of this.recs) setHazeGlow(rec, this.glowSet);
    this.lastN = -1;
  }

  /**
   * Pass 2, wave 6: every row's smoke and ash and glow set to the world's dials, at once on this thread, the layer's column
   * table made again where its shape moved; the fit's worker gives their multiple scattering.
   */
  private setRowsSmoke(): void {
    setSmoke(this.base, this.smokeSet);
    for (const rec of this.recs) setSmoke(rec, this.smokeSet);
    this.smokeShape();
    this.lastN = -1;
  }

  /**
   * One frame, after the sky's own update and before the world turns the lighting into lights: the mix blended where it
   * moved, the twin's sums, the frame record, SWG's lighting of the hour kept and the air's written over it, the night
   * light's aim and the level light the eye's "off" follows. The camera's height over the world's datum (metres) and the weather's overcast are the
   * caller's to write into `heightM` and `overcast` first: a number handed across a call is a number made. Allocates nothing.
   */
  frame(day: AirDay, mix: AirMix, L: Lighting): void {
    if (this.disposed) return;
    this.frames++;
    const dials = airDialsOf(this.planet);
    if (AIR_DIAL_STATE.version !== this.dialSeen) {
      this.dialSeen = AIR_DIAL_STATE.version;
      // Pass 2, wave 2: the ozone's limits moved (the owner's dials): the rows fitted again in the worker, whose answer the
      // twin and the tables follow as they follow a moved visibility (numbers only, nothing built).
      const oz = ozoneOf(this.planet, this.ozNow);
      // The colour wave (pass 3, W1): the floor on the noon hold's thinning, and the star's white share (the base record's sun
      // and the second sun's colour set again at once, the rows' by the refit), each a refit like a moved ozone limit.
      const floorNow = rayleighFloorOf(this.planet);
      const whiteNow = STAR_WHITE.share;
      const whiteMoved = whiteNow !== this.whiteSet;
      if (whiteMoved) {
        this.whiteSet = whiteNow;
        setStar(this.base, casterOf(this.planet));
        this.secondColour();
        this.lastN = -1;
      }
      // The blue of the clear sky, or the world's own clear day (a saved air laid again: the viewer's "draw as the game does"):
      // the rows' clean air is the worker's to fit again, so the sky in force stands until its answer, as with a moved ozone limit.
      const blueNow = airDialsOf(this.blueId).blue;
      const blueMoved = blueNow !== this.blueSet || clearDayOf(this.planet) !== this.clearSet;
      if (blueMoved) {
        this.blueSet = blueNow;
        this.clearSet = clearDayOf(this.planet);
      }
      // Any number the clean air is fitted from moved: its rows are the worker's to fit again.
      const cleanMoved = oz[0] !== this.ozSet[0] || oz[1] !== this.ozSet[1] || floorNow !== this.floorSet || whiteMoved || blueMoved;
      if (cleanMoved) {
        this.ozSet[0] = oz[0];
        this.ozSet[1] = oz[1];
        this.floorSet = floorNow;
        this.refits++;
      }
      // Pass 2, wave 4a: the haze's colour moved (the owner's dials): the rows take it at once, the worker their multiple scattering.
      const hz = this.hazeSet;
      // The sky and light fix round: the glow round the sun moved is a moved haze too (the same refit, numbers only).
      const hazeMoved = dials.hazeR !== hz[0] || dials.hazeG !== hz[1] || dials.hazeB !== hz[2] || dials.glow !== this.glowSet;
      if (hazeMoved) {
        hz[0] = dials.hazeR;
        hz[1] = dials.hazeG;
        hz[2] = dials.hazeB;
        this.glowSet = dials.glow;
        this.setRowsHaze();
      }
      // Pass 2, wave 6: the smoke and ash or the glow from below moved (the owner's dials): the rows take it at once, the
      // worker their multiple scattering (numbers only, nothing built).
      const smokeNow = smokeMoved(this.smokeSet, dials);
      if (smokeNow) {
        for (const k of SMOKE_DIAL_NAMES) this.smokeSet[k] = dials[k];
        this.setRowsSmoke();
      }
      if (dials.visibilityKm !== this.visSet || AIR_FARTHEST.km !== this.farSet) {
        this.visSet = dials.visibilityKm;
        this.farSet = AIR_FARTHEST.km;
        this.setRowsVisibility();
        this.ask();
      } else if (cleanMoved || hazeMoved || smokeNow) this.ask();
    }
    this.blendMix(mix);
    const tw = this.twin;
    const rec = tw.record;
    const f = AIR.frame;
    const k = AIR_UNITS.scene * rec[F.sunStrength];
    tw.sunTop[0] = rec[F.sunR] * k;
    tw.sunTop[1] = rec[F.sunG] * k;
    tw.sunTop[2] = rec[F.sunB] * k;
    tw.moonTop[0] = tw.sunTop[0] * MOON_SHARE;
    tw.moonTop[1] = tw.sunTop[1] * MOON_SHARE;
    tw.moonTop[2] = tw.sunTop[2] * MOON_SHARE;
    const s = day.sunDir;
    // (the sky round's fixer, G) the night light keeps its aim at the brightest body (the day's `moonDir`): the night's floor is
    // light from the whole sky, laid beside the sky's own (`floorHere`), never a turn of the moon's way toward the zenith (which
    // drew the moon's glow and the flare's source in empty sky)
    const m = day.moonDir;
    const two = this.sun2Rgb !== null;
    if (two) {
      pairInto(s, f.sun2Dir);
      const s2 = this.sun2Rgb!;
      tw.sun2Top[0] = s2[0] * AIR_UNITS.scene;
      tw.sun2Top[1] = s2[1] * AIR_UNITS.scene;
      tw.sun2Top[2] = s2[2] * AIR_UNITS.scene;
    } else {
      f.sun2Dir.copy(s);
      tw.sun2Top[0] = tw.sun2Top[1] = tw.sun2Top[2] = 0;
    }
    // Pass 2, wave 5 (maker S): under an applied star system (`src/sky/system/skyMotion.ts`) a body in front of a sun takes its
    // covered share of that sun's light and so of the air's (`sunShare`, `sun2Share`), the second sun stands where the system's
    // pair rule puts it, and the night light is what the system's moons and giants give (their lit share by their size against SWG's nearly full moon,
    // `moonShare`, in their colour), aimed from the brightest (`day.moonDir`, the day's). With none, every line above as it was.
    const mo = SKY_MOTION.now;
    // (the sky round, maker L, F) the stars' full light at the top of the air, kept for the disc, the moons and the card's
    // tables, which work an eclipse's shadow per place themselves (`skyShade.ts`' `gpu`)
    const full = this.fullTop;
    const full2 = this.fullTop2;
    const shd = mo !== null ? mo.shade : null;
    if (mo !== null) {
      const ms = mo.moonShare;
      tw.moonTop[0] *= ms * mo.moonTint[0];
      tw.moonTop[1] *= ms * mo.moonTint[1];
      tw.moonTop[2] *= ms * mo.moonTint[2];
      full[0] = tw.sunTop[0];
      full[1] = tw.sunTop[1];
      full[2] = tw.sunTop[2];
      if (shd !== null) {
        // (maker L, F) the air's light (the twin's sky and ambient) by the shadow's share of the visible air; the direct light
        // by the uncovered share of the disc, laid on the twin's after its frame
        tw.sunTop[0] *= shd.air1[0];
        tw.sunTop[1] *= shd.air1[1];
        tw.sunTop[2] *= shd.air1[2];
      } else {
        const ss = mo.sunShare;
        tw.sunTop[0] *= ss;
        tw.sunTop[1] *= ss;
        tw.sunTop[2] *= ss;
      }
      if (two && mo.secondJ >= 0) {
        const q = mo.sun2;
        f.sun2Dir.x = q.x;
        f.sun2Dir.y = q.y;
        f.sun2Dir.z = q.z;
        full2[0] = tw.sun2Top[0];
        full2[1] = tw.sun2Top[1];
        full2[2] = tw.sun2Top[2];
        if (shd !== null) {
          tw.sun2Top[0] *= shd.air2[0];
          tw.sun2Top[1] *= shd.air2[1];
          tw.sun2Top[2] *= shd.air2[2];
        } else {
          const s2s = mo.sun2Share;
          tw.sun2Top[0] *= s2s;
          tw.sun2Top[1] *= s2s;
          tw.sun2Top[2] *= s2s;
        }
      } else {
        full2[0] = tw.sun2Top[0];
        full2[1] = tw.sun2Top[1];
        full2[2] = tw.sun2Top[2];
      }
      // (maker L, F) the twin sums its sky again when the air's share of the light moved by a hundredth of itself (its sums
      // otherwise wait for the sun to move)
      if (shd !== null) {
        const q = 0.2126 * shd.air1[0] + 0.7152 * shd.air1[1] + 0.0722 * shd.air1[2] + 0.5 * (0.2126 * shd.air2[0] + 0.7152 * shd.air2[1] + 0.0722 * shd.air2[2]);
        const was = this.airSeen;
        const dq = q - was;
        if ((dq < 0 ? -dq : dq) > 0.01 * (was > 1e-6 ? was : 1e-6)) {
          this.airSeen = q;
          tw.version++;
        }
        // (maker L, F and G) an eclipse that leaves the air under a hundredth of the sun's light lets the twin sum the night's
        // light (the moons' and the floor's) into the sky's, as at night
        const byDay = q < 0.01;
        if (byDay !== tw.moonByDay) {
          tw.moonByDay = byDay;
          tw.version++;
        }
      } else if (tw.moonByDay) {
        tw.moonByDay = false;
        tw.version++;
      }
    } else if (tw.moonByDay) {
      tw.moonByDay = false;
      tw.version++;
    }
    // Small fixes 1, item 2: the brightest night body's own part of the night light, its drawn size and its disc's share of it,
    // for the flare's night slot (`flareSources.ts`); with no applied system SWG's moon is the one body (all of the light, no
    // size of its own).
    // (The moon wave, M1: and the way from it to its star, its lit side, for the clouds' light spread over its lit part.)
    const nl = f.nightLit;
    if (mo !== null && mo.nightJ >= 0 && mo.moonShare > 0) {
      f.nightShare = mo.nightShare / mo.moonShare;
      f.nightSizeDeg = mo.nightSizeDeg;
      f.nightDiscFill = mo.nightDiscFill;
      const ml = mo.nightLight;
      nl.x = ml.x;
      nl.y = ml.y;
      nl.z = ml.z;
    } else {
      f.nightShare = 1;
      f.nightSizeDeg = 0;
      f.nightDiscFill = 1;
      nl.x = 0;
      nl.y = 1;
      nl.z = 0;
    }
    const hKm = this.heightM / 1000;
    const heightKm = hKm > 0.001 ? hKm : 0.001;
    const overcast = this.overcast;
    // The twin's inputs into its kept array (a number handed across a call is a number made).
    const inp = tw.inp;
    inp[IN.sx] = s.x;
    inp[IN.sy] = s.y;
    inp[IN.sz] = s.z;
    inp[IN.mx] = m.x;
    inp[IN.my] = m.y;
    inp[IN.mz] = m.z;
    inp[IN.s2x] = f.sun2Dir.x;
    inp[IN.s2y] = f.sun2Dir.y;
    inp[IN.s2z] = f.sun2Dir.z;
    inp[IN.heightKm] = heightKm;
    tw.sun2 = two;
    tw.frame();
    const o = tw.out;
    if (shd !== null) {
      // (maker L, E and F) the light straight from each sun through its eclipse (the uncovered share of its disc, reddened
      // through an air body's limb): the twin worked it through the air from the air's share; here the direct share instead
      for (let c = 0; c < 3; c++) {
        const qa = shd.air1[c];
        o.sunHere[c] = qa > 1e-30 ? (o.sunHere[c] * shd.direct1[c]) / qa : 0;
        const qb = shd.air2[c];
        o.sun2Here[c] = qb > 1e-30 ? (o.sun2Here[c] * shd.direct2[c]) / qb : 0;
      }
      const cs = s.y > 0 ? s.y : 0;
      const cm = m.y > 0 ? m.y : 0;
      const c2 = two && f.sun2Dir.y > 0 ? f.sun2Dir.y : 0;
      o.groundDown[0] = (o.skyUp[0] + o.sunHere[0] * cs + o.moonHere[0] * cm + o.sun2Here[0] * c2) * rec[F.groundR];
      o.groundDown[1] = (o.skyUp[1] + o.sunHere[1] * cs + o.moonHere[1] * cm + o.sun2Here[1] * c2) * rec[F.groundG];
      o.groundDown[2] = (o.skyUp[2] + o.sunHere[2] * cs + o.moonHere[2] * cm + o.sun2Here[2] * c2) * rec[F.groundB];
    }
    // (the sky round's fixer, G) the night's floor under an applied system: starlight, airglow and the Milky Way, light from the
    // whole sky (the hemisphere's, beside the sky's own: `writeTwinLighting`), a share of today's full moon's at the top of the
    // air (`SHADE_TUNE.floor` of `MOON_SHARE`) through the air straight up; nought with no applied system, as before
    // (the sky round's fixer, F) and the ring of light about a body with air covering the sun (`skyShade.ts`' `ringSky`), the
    // light its air bends into the full shadow: it falls from all round the body's limb, so it is laid with the floor as light
    // from the whole sky, not as the sun's (which drew a glow and a flare at the sun's place at totality)
    const fh = o.floorHere;
    const fl = SHADE_TUNE.floor;
    const rgl = shd !== null ? shd.ringSky : null;
    const ringOn = rgl !== null && rgl[5] + rgl[6] + rgl[7] > 0;
    if (mo !== null && (fl > 0 || ringOn)) {
      tw.zenithNow();
      const zt = tw.zenithT;
      const fk = fl * MOON_SHARE;
      fh[0] = (fk + (ringOn ? rgl![5] : 0)) * full[0] * zt[0];
      fh[1] = (fk + (ringOn ? rgl![6] : 0)) * full[1] * zt[1];
      fh[2] = (fk + (ringOn ? rgl![7] : 0)) * full[2] * zt[2];
      o.groundDown[0] += fh[0] * rec[F.groundR];
      o.groundDown[1] += fh[1] * rec[F.groundG];
      o.groundDown[2] += fh[2] * rec[F.groundB];
    } else {
      fh[0] = 0;
      fh[1] = 0;
      fh[2] = 0;
    }
    // Pass 3, wave 2 (maker B): the floor handed on for the clouds' night ambient (field by field: nothing made)
    const ff = f.floor;
    ff.r = fh[0];
    ff.g = fh[1];
    ff.b = fh[2];
    f.on = true;
    f.sunDir.copy(s);
    f.moonDir.copy(m);
    f.sun2 = two;
    // Each colour's fields written straight (a number handed to setRGB across a call is a number made).
    // (maker L, E and F) under the shade the card's two marches take the stars' full light (`SHADE_AIR`, each sample shadowed
    // there), and the disc the light that reaches the play area straight (a body's card may not hide the disc whole)
    // (the sky round's fixer) the disc the share of its own disc left (`disc1`: the light bent into a full shadow comes from the
    // occluder's ring, drawn about its limb, not from the sun's place); the moons and planets in the sky the star's full light (an
    // eclipse of our sun is no shadow on them: each one's own shadows are its look's)
    const bt = f.bodyTop;
    const ringT = f.ringTop;
    if (shd !== null) {
      const A = SHADE_AIR;
      A.on = 1;
      for (let c = 0; c < 3; c++) {
        A.sun[c] = full[c];
        A.sun2[c] = full2[c];
        tw.sunTop[c] = full[c] * shd.disc1[c];
        tw.sun2Top[c] = full2[c] * shd.disc2[c];
      }
      bt.r = full[0];
      bt.g = full[1];
      bt.b = full[2];
      const rg = shd.ringSky;
      f.ringDir.x = rg[0];
      f.ringDir.y = rg[1];
      f.ringDir.z = rg[2];
      f.ringIn = rg[3];
      f.ringOut = rg[4];
      ringT.r = full[0] * rg[5];
      ringT.g = full[1] * rg[6];
      ringT.b = full[2] * rg[7];
    } else {
      SHADE_AIR.on = 0;
      bt.r = tw.sunTop[0];
      bt.g = tw.sunTop[1];
      bt.b = tw.sunTop[2];
      ringT.r = 0;
      ringT.g = 0;
      ringT.b = 0;
    }
    rgbInto(f.sunTop, tw.sunTop);
    rgbInto(f.sun2Top, tw.sun2Top);
    rgbInto(f.moonTop, tw.moonTop);
    rgbInto(f.sunHere, o.sunHere);
    rgbInto(f.sun2Here, o.sun2Here);
    rgbInto(f.moonHere, o.moonHere);
    // (maker L, H) the disc grows and shrinks with the star's true distance against its mean (C's rule for the sun)
    f.sunRadius = shd !== null ? rec[F.sunRadius] * shd.sunScale : rec[F.sunRadius];
    // The colour wave (pass 3, W1): the ground's albedo in force, for the clouds' ground bounce.
    f.ground.r = rec[F.groundR];
    f.ground.g = rec[F.groundG];
    f.ground.b = rec[F.groundB];
    f.heightKm = heightKm;
    // The camera's own height, below the datum too, for the haze volume's march alone.
    f.trueHeightKm = hKm;
    f.clearVisibilityKm = this.visSet < this.farSet ? this.visSet : this.farSet;
    f.visibilityKm = o.visibilityKm;
    f.fogDensity = o.fogDensity;
    f.overcast = overcast > 0 ? (overcast < 1 ? overcast : 1) : 0;
    f.steer = dials.steer;
    // SWG's lighting of this hour, kept before the air writes over it: the steer's reference.
    const w = AIR.swg;
    w.main.copy(L.main as THREE.Color);
    w.mainScale = L.mainScale;
    w.ambient.copy(L.ambient as THREE.Color);
    w.ambientScale = L.ambientScale;
    w.fill.copy(L.fill as THREE.Color);
    w.fillScale = L.fillScale;
    w.bounce.copy(L.bounce as THREE.Color);
    w.bounceScale = L.bounceScale;
    w.fog.copy(L.fog as THREE.Color);
    w.fogDensity = L.fogDensity;
    w.clear.copy(L.clear as THREE.Color);
    o.steer = dials.steer;
    // Pass 2, wave 2: the night light aims at the brightest body up, by what each sends to the ground through the air (the
    // twin's light here: nought for a body under the land), so the sun by day and SWG's nearly full moon by night
    // (`MOON_SHARE`, until wave 5's phases), and the world's main light shines from it (`AIR.frame.lightDir`). No light is
    // added: it is the one main light, aimed.
    const sh = o.sunHere;
    const mh = o.moonHere;
    const sunLum = LUMA_R * sh[0] + LUMA_G * sh[1] + LUMA_B * sh[2];
    const moonLum = LUMA_R * mh[0] + LUMA_G * mh[1] + LUMA_B * mh[2];
    o.night = moonLum > sunLum;
    f.lightDir.copy(o.night ? m : s);
    // The light on a level surface the eye's "off" follows (`src/sky/exposure/eyeRun.ts`): each body's light times the sine of
    // its height, and the sky's.
    const s2h = o.sun2Here;
    const up = o.skyUp;
    const sy = s.y > 0 ? s.y : 0;
    const my = m.y > 0 ? m.y : 0;
    const s2y = two && f.sun2Dir.y > 0 ? f.sun2Dir.y : 0;
    // (the sky round's fixer, G) the night's floor counted with the sky's light (nought with no applied system)
    f.level = sunLum * sy + moonLum * my + (LUMA_R * s2h[0] + LUMA_G * s2h[1] + LUMA_B * s2h[2]) * s2y + (LUMA_R * (up[0] + fh[0]) + LUMA_G * (up[1] + fh[1]) + LUMA_B * (up[2] + fh[2]));
    steerGain(o, w.fog, f.gain);
    writeTwinLighting(o, w, L);
    f.fogColour.copy(L.fog as THREE.Color);
    // Wave 1's night floor is gone (wave 2): the nights are physical, made readable by the eye's dark-night rule
    // (`src/sky/exposure/eyeMath.ts`); under an applied system the sky round's floor (`floorHere`) is light from the whole sky.
  }

  /** The air in force into the twin, only where a row or a weight moved: by the weather's level (`byLevel`), else the mix's rows. */
  private blendMix(mix: AirMix): void {
    const by = this.byLevel;
    const n0 = by === null ? mix.mixLength : MURK_LEVELS;
    const n = n0 < MIX_ROWS ? n0 : MIX_ROWS;
    let moved = n !== this.lastN;
    for (let i = 0; i < n; i++) {
      let idx = -1;
      let wt = 0.5;
      if (by === null) {
        const b = mix.mixBlock(i);
        idx = b === null ? -1 : (this.rows.get(b) ?? -1);
        wt = mix.mixWeights[i];
      } else {
        idx = this.levelRow[i];
        wt = by[i];
      }
      if (idx !== this.lastRows[i] || wt !== this.lastWeights[i]) moved = true;
      this.lastRows[i] = idx;
      this.lastWeights[i] = wt;
      const have = idx >= 0 && idx < this.recs.length;
      this.mixRecs[i] = have ? this.recs[idx] : this.base;
      this.mixPsis[i] = have ? this.psis[idx] : this.basePsi;
      this.mixW[i] = wt;
    }
    if (!moved) return;
    this.lastN = n;
    if (n > 0) this.twin.blendRows(this.mixRecs, this.mixPsis, this.mixW, n);
    else this.twin.useRecord(this.base, this.basePsi);
  }

  /**
   * The card's tables made and warmed behind the loading screen (WebGPU only: through the runtime, `GPU.rt.airTables`, so
   * nothing of three's WebGPU build reaches the WebGL path), following the twin's blended record. Answers once they are
   * built and drawn once.
   */
  async attachTables(camera: THREE.PerspectiveCamera): Promise<void> {
    if (this.disposed || !GPU.webgpu || !GPU.rt) return;
    const t = GPU.rt.airTables(this.twin.record);
    t.follow(this.twin.record);
    // Handed to the frame only once warmed: drawn before, a frame behind the screen met the compute's pipeline still being
    // built (`setPipeline` refused it, "frame failed") and the render passes' unbuilt.
    await t.warm(camera);
    if (!this.disposed) this.tables = t;
  }

  /** Once a game frame, after the camera is placed and before the scene's passes: the tables drawn for this camera. */
  drawTables(camera: THREE.PerspectiveCamera): void {
    if (this.disposed || !this.tables || !AIR.frame.on) return;
    this.tables.frame(camera);
  }

  /** The run let go (another world loads): the worker stopped, the frame record off, the light shafts' pictures given back. Answers null, for the holder's field. */
  dispose(): null {
    this.disposed = true;
    AIR.frame.on = false;
    this.tables?.letGo();
    this.dropWorker();
    const w = this.fitWaiters.splice(0);
    for (const f of w) f();
    return null;
  }

  /** What `__debug.sky()` reports of the air: the record in force, the visibility, the fit and the tables' last rebuild. */
  report(): Record<string, unknown> {
    const f = AIR.frame;
    const lum = (c: THREE.Color) => Number((LUMA_R * c.r + LUMA_G * c.g + LUMA_B * c.b).toFixed(4));
    return {
      planet: this.planet,
      on: f.on,
      dials: { ...airDialsOf(this.planet) },
      ozoneLimits: { least: this.ozSet[0], most: this.ozSet[1] },
      // The clear air: the area it is read off (the world's ordinary ground), and each weather level's sight against the clear day's.
      clearAir: { of: this.sky.blocks[this.clear.row]?.name ?? null, shares: this.clear.shares.map((v) => Number(v.toFixed(3))), byLevel: this.byLevel !== null },
      // The blue of the clear sky: the id it is kept under, the power it is drawn at (the last answer's own), SWG's
      // painting's, whether one is chosen, and the clear day the painting was read under.
      blue: this.lastFit ? { of: this.blueId, inForce: Number((this.lastFit.words[0]?.power ?? this.lastFit.painted).toFixed(2)), painted: Number(this.lastFit.painted.toFixed(2)), chosen: this.blueSet > 0, clearDayKm: this.clearSet } : 'no fit yet',
      level: Number(f.level.toPrecision(4)),
      night: this.twin.out.night,
      visibilityKm: Number(f.visibilityKm.toFixed(2)),
      fogDensityPerM: Number(f.fogDensity.toPrecision(3)),
      sceneUnits: Number(AIR_UNITS.scene.toFixed(4)),
      sunHere: { luminance: lum(f.sunHere), rgb: f.sunHere.toArray().map((v) => Number(v.toFixed(4))) },
      sun2Here: f.sun2 ? { luminance: lum(f.sun2Here), rgb: f.sun2Here.toArray().map((v) => Number(v.toFixed(4))) } : null,
      moonHere: lum(f.moonHere),
      twin: {
        skyUp: Array.from(this.twin.out.skyUp, (v) => Number(v.toFixed(4))),
        groundDown: Array.from(this.twin.out.groundDown, (v) => Number(v.toFixed(4))),
        horizon: Array.from(this.twin.out.horizon, (v) => Number(v.toFixed(4))),
        zenith: Array.from(this.twin.out.zenith, (v) => Number(v.toFixed(4))),
        sums: this.twin.out.sums,
      },
      record: recordWords(this.twin.record),
      fit: this.lastFit ? { ms: Math.round(this.lastFit.ms), distinct: this.lastFit.distinct, rows: this.sky.blocks.length, visibilityKm: this.lastFit.visibilityKm, asked: this.fitAsked, answered: this.fitAnswered, refits: this.refits } : { asked: this.fitAsked, answered: this.fitAnswered, rows: 'the base record (no fit yet)' },
      tables: this.tables ? this.tables.report() : 'not made (WebGL, or not yet)',
      frames: this.frames,
    };
  }
}

/**
 * Tatooine's second sun's direction for the caster's `s`, into `out`: `src/sky/stars.ts`'s pair rule (`pairDirectionIn`,
 * its dials `PAIR_TUNE.belowDeg` and, since pass 2's wave 6, `PAIR_TUNE.angleDeg` round the caster: 0 today's lines to the
 * bit), worked here from the vectors' own fields, since that function takes the caster's three numbers across its call, and
 * in four processes of twelve V8 left it out of the frame and made each one (48 B a frame). `airRun.test.ts` holds the two
 * to the same answer at every angle.
 */
export function pairInto(s: THREE.Vector3, out: THREE.Vector3): void {
  const h = Math.sqrt(s.x * s.x + s.z * s.z);
  const y = s.y > 1 ? 1 : s.y < -1 ? -1 : s.y;
  if (PAIR_TUNE.angleDeg === 0) {
    const e = Math.asin(y) - (PAIR_TUNE.belowDeg * Math.PI) / 180;
    const ce = Math.cos(e);
    if (h > 1e-9) {
      out.x = (s.x / h) * ce;
      out.z = (s.z / h) * ce;
    } else {
      out.x = 0;
      out.z = ce;
    }
    out.y = Math.sin(e);
    return;
  }
  // The caster's tangent frame (`pairDirectionOf`'s): down its vertical (y hx, -h, y hz) and ahead (-hz, 0, hx).
  let hx = 0;
  let hz = 1;
  if (h > 1e-9) {
    hx = s.x / h;
    hz = s.z / h;
  }
  const t = (PAIR_TUNE.angleDeg * Math.PI) / 180;
  const ct = Math.cos(t);
  const st = Math.sin(t);
  const ox = ct * y * hx - st * hz;
  const oy = -ct * h;
  const oz = ct * y * hz + st * hx;
  const d = (PAIR_TUNE.belowDeg * Math.PI) / 180;
  const cd = Math.cos(d);
  const sd = Math.sin(d);
  const qx = cd * s.x + sd * ox;
  const qy = cd * y + sd * oy;
  const qz = cd * s.z + sd * oz;
  const ql = Math.sqrt(qx * qx + qy * qy + qz * qz);
  out.x = qx / ql;
  out.y = qy / ql;
  out.z = qz / ql;
}

/** Pass 2, wave 6: a world's smoke and ash dials copied out of its row (`airParams.ts`' `AirDialRow`). */
function smokeDialsOf(d: SmokeDials): SmokeDials {
  const out = {} as SmokeDials;
  for (const k of SMOKE_DIAL_NAMES) out[k] = d[k];
  return out;
}

/** Pass 2, wave 6: whether any smoke and ash dial differs between two rows (read only when the dials' count moved). */
function smokeMoved(a: SmokeDials, b: SmokeDials): boolean {
  for (const k of SMOKE_DIAL_NAMES) if (a[k] !== b[k]) return true;
  return false;
}

/** A colour's fields from a kept rgb (no number across a call). */
function rgbInto(c: THREE.Color, v: Float64Array): void {
  c.r = v[0];
  c.g = v[1];
  c.b = v[2];
}

/** A record made fresh for a caller that wants one outside a run (the console's, the tests'). */
export function freshRecord(): AirRecord {
  return newAirRecord();
}
