// The weather: rain, dust storms and snow as the planet's own environment rows name them, in the
// area the player stands in, at the level the shared schedule (weatherSchedule.ts) says is falling.
//
// The areas are places on a map of the whole land (`src/sky/air/murkMap.ts`), made behind the loading
// screen from the terrain's own rules with the owner's places and the season's areas laid over them.
// What is drawn of them here goes by how much of each lies in a square about the player
// (`murkHere.ts`), so the sky passes from one area's to the next's with the way walked, on no clock.
//
// It runs in two halves a frame. `update`, before the sky's, decides what the sky needs: the areas
// round the player, the level, the blend of rows the sky draws,
// the wind, what falls and how wet it is. `updateView`, after the camera has moved and physics has
// stepped, decides what follows the camera: where the falling effect plays, the ship whose box keeps
// rain out of the canopy, the roof grid, and the particles themselves.
//
// The falling effects live in a scene of their own, with no light and no fog, drawn in one render
// after the portal renderer (through the exits only, from inside a building), and compiled against
// that same scene so nothing compiles when rain starts. Nothing here adds a light, toggles a shadow
// or changes a program: shadows fade through their intensity, and the shaders read shared uniforms.
import * as THREE from 'three';
import type { Physics, RAPIER } from '../core/physics';
import type { PlanetDef } from '../data/planets';
import type { Vehicle } from '../vehicles/vehicle';
import type { AssetPack } from './assetPack';
import { KILL_SLACK, ParticleEffects, type EffectHandle, type ParticleKill, type ParticleShader } from './particles';
import { RoofGrid, type RoofSources } from './roofGrid';
import type { SkyBlock, SkyLighting, SwgSky } from './sky';
import type { Terrain } from './terrain';
import {
  JUMP_METRES,
  MIX_AREAS,
  MIX_ROWS,
  SNAP_WAIT_SECONDS,
  climateFor,
  consoleClock,
  createMixOut,
  effectFor,
  lifeDayOn,
  mixBlocks,
  rainByLevel,
  rowFor,
  scheduledLevel,
  seedOf,
  seedWet,
  stepLevel,
  stepWet,
  windAt,
  addFall,
  clearFalls,
  createFallTally,
  readFalls,
  type EffectChoice,
  type FamilyRows,
  type ForcedKind,
  type ScheduledLevel,
  type WeatherKind,
  type WetState,
  type WindNow,
} from './weatherSchedule';
import { OPEN_ROOF_GRID, OPEN_ROOF_MAP, WEATHER_UNIFORMS } from './wetness';
// Pass 3, W2b part C: the rain the cloud over the camera rains (written by the clouds' run on WebGPU).
import { RAIN_HERE, RAIN_HERE_STALE, RAIN_ROWS } from './rainHere.ts';
import { WATER_WIND, WATER_WIND_FULL } from './water';
import { FLORA_WIND } from './floraSway.ts';
import { sharedClock, sharedNote } from './sharedClock.ts';
import { WIND_FRAME, WIND_HOLD, WIND_STATE, WIND_TUNE, attachWind, detachWind, resetWindPattern, stepWind7, stepWindAloft } from './wind.ts';
import { PlaceSky } from './places.ts';
import { GPU } from '../core/gpuSwitch.ts';
import { MURK, MURK_LEVELS } from '../sky/air/murkApi.ts';
import { AreaMap, MurkMaker, murkTable, type RawGrid } from '../sky/air/murkMap.ts';
import { MurkHere } from '../sky/air/murkHere.ts';
import { rowFogDensity } from '../sky/air/airFit.ts';

/**
 * What the places of ours say of the sky at a point (Map-maker II's ninth wave): the game hands its places' index
 * (`PlaceIndex.skyAt`), which writes a place's family and weather kind (and its grade, which the colour grade reads on its
 * own) into the weather's kept record.
 */
export interface PlaceSkySource {
  skyAt(x: number, z: number, out: PlaceSky): unknown;
}

export interface WeatherSettings {
  weather: boolean;
  weatherDensity: number;
  rainOpacity: number;
  wetSurfaces: boolean;
  weatherShadows: boolean;
  weatherForce: number;
  weatherKind: number;
  lifeDay: number;
  /** "Lightning flashes": whether the clouds' storms flash (absent, they do). */
  lightningFlashes?: boolean;
}

export interface WeatherForce {
  /** 0..4, clamped to the planet's levels; null keeps the schedule's. */
  level?: number | null;
  /** Swap the falling effect for another kind at the level. */
  kind?: ForcedKind | null;
  /** Hold a family instead of the one under the player. */
  family?: string | null;
  /** Life Day's areas on or off regardless of the date and the setting. */
  lifeDay?: boolean | null;
  /** Jump to the level at once instead of easing. Not kept. */
  snap?: boolean;
}

/** What the effects chain and the console read (a kept object). */
export interface WeatherState {
  enabled: boolean;
  /** Why it is off: 'space', 'gallery', 'no sky', 'no weather data', 'setting off'. */
  reason: string | null;
  family: string;
  familyId: number;
  /** Seasonal areas on now. */
  lifeDay: boolean;
  /** Continuous. */
  level: number;
  /** The whole level the continuous one heads for. */
  target: number;
  levels: number;
  /** What the schedule says now. */
  scheduled: number;
  nextChangeSeconds: number | null;
  forced: WeatherForce | null;
  /** The heaviest effect's kind. */
  kind: WeatherKind | 'clear';
  /**
   * What the display's word is read from (`src/ui/weatherWords.ts`): the share of the mix (0..1) whose rows fall the
   * heaviest kind, the strength carrying the most of that share (one of the converter's: 0.35 very light, 0.6 light,
   * 0.7 plain, 1 heavy; the heavier on a tie), and rain's and lightning's own shares, for "rain with lightning".
   */
  fallShare: number;
  fallStrength: number;
  rainShare: number;
  lightningShare: number;
  /** 0..1 falling now, mix-weighted strengths. */
  rain: number;
  snow: number;
  dust: number;
  /** 0..1: max(1 - shadowScale, rain, snow, dust). */
  overcast: number;
  wetness: number;
  puddles: number;
  snowCover: number;
  windHeading: number;
  windSpeed: number;
  /**
   * The unified wind's mean (the volumetrics' wave 7a): with its arm off the same number as `windSpeed`; under it the
   * profile's mean `S`, the pulse in it and no gust, which drying, the air's inflow, the sand's threshold, the flora's
   * strength and the September clouds read.
   */
  windMean: number;
  /** A gust's veer at the player under the W7 arm (radians), nought with it off. */
  windVeer: number;
  /** 0..1 how much the camera effect plays. */
  outside: number;
  underwater: boolean;
  /** The ship whose box kills rain, with ' (first person)' when the CPU kill is on. */
  hull: string | null;
  /**
   * The place of ours whose sky is drawn (Map-maker II's ninth wave): the id of the row whose family is in force (`world`
   * for the world row's), and of the row whose weather kind is forced, and that kind; null with none.
   */
  place: string | null;
  placeWeather: string | null;
  placeKind: ForcedKind | null;
}

export interface WeatherWorldContext {
  daylight: number;
  groundAt: (x: number, z: number) => number | null;
}

export interface WeatherViewContext {
  inside: boolean;
  aboard: boolean;
  underground: boolean;
  fog: THREE.FogExp2 | null;
  groundAt: (x: number, z: number) => number | null;
  waterAt: (x: number, z: number) => number;
  vehicles: readonly Vehicle[];
  /** The ship the player rides (mounted, spec.ship), or null. */
  hull: Vehicle | null;
  /** Whatever the player rides (a speeder, a mount, a ship), or null: never a roof, since it moves under the rain. */
  ridden: Vehicle | null;
}

/** A vehicle slower than this (m/s) and not ridden or flying is a roof for the grid (a parked ship, a landed hull). */
const PARKED_SPEED = 1;

/**
 * The shared uniforms of the weather particles' own shader: the roof map and the hull box. Exported for the volumetrics'
 * rain of ours (the fourth wave, `airRain.ts`), whose draw discards under a roof and inside the ridden hull by these very
 * objects, held by reference so the two can never part.
 */
export const PARTICLE_UNIFORMS = {
  uRoofMap: WEATHER_UNIFORMS.uRoofMap,
  uRoofGrid: WEATHER_UNIFORMS.uRoofGrid,
  uKillSlack: { value: KILL_SLACK },
  uHullOn: { value: 0 },
  uHullToLocal: { value: new THREE.Matrix4() },
  uHullMin: { value: new THREE.Vector3() },
  uHullMax: { value: new THREE.Vector3() },
};

/** The weather's particle shader: the stock one (particles.ts) plus a world position, the roof-grid discard and the hull discard. */
export const WEATHER_PARTICLE_SHADER: ParticleShader = {
  vertex: /* glsl */ `
    attribute vec4 aColor;
    varying vec2 vUv;
    varying vec4 vColor;
    varying float vFog;
    varying vec3 vWeatherPos;
    uniform float uFogDensity;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWeatherPos = wp.xyz;
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      vUv = uv;
      vColor = aColor;
      float d = length(mv.xyz);
      vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
    }
  `,
  fragment: /* glsl */ `
    uniform sampler2D map;
    uniform vec3 uFogColor;
    uniform float uAdditive;
    uniform highp sampler2D uRoofMap;
    uniform vec4 uRoofGrid;
    uniform float uKillSlack;
    uniform float uHullOn;
    uniform mat4 uHullToLocal;
    uniform vec3 uHullMin;
    uniform vec3 uHullMax;
    varying vec2 vUv;
    varying vec4 vColor;
    varying float vFog;
    varying vec3 vWeatherPos;
    void main() {
      // Below its column's top (a roof, an eave, the ground, a lake's surface): gone. Nearest cell, as RoofGrid.topAt.
      vec2 g = floor((vWeatherPos.xz - uRoofGrid.xy) / uRoofGrid.z);
      if (g.x >= 0.0 && g.y >= 0.0 && g.x < uRoofGrid.w && g.y < uRoofGrid.w
          && vWeatherPos.y < texelFetch(uRoofMap, ivec2(g), 0).r - uKillSlack) discard;
      // Inside the ship being flown: gone.
      if (uHullOn > 0.5) {
        vec3 h = (uHullToLocal * vec4(vWeatherPos, 1.0)).xyz;
        if (all(greaterThan(h, uHullMin)) && all(lessThan(h, uHullMax))) discard;
      }
      vec4 t = texture2D(map, vUv);
      vec4 c = t * vColor;
      c.rgb = mix(mix(c.rgb, uFogColor, vFog), c.rgb * (1.0 - vFog), uAdditive);
      if (c.a <= 0.002) discard;
      gl_FragColor = c;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  uniforms: PARTICLE_UNIFORMS,
};

/** The weather pass's stencil on one material: outside no stencil test at all (rain may fall in front of a doorway), inside only through the exits (2). */
function passStencil(m: THREE.Material, portalView: boolean): void {
  m.stencilWrite = portalView;
  if (portalView) {
    m.stencilFunc = THREE.EqualStencilFunc;
    m.stencilRef = 2;
    m.stencilFuncMask = 0xff;
    m.stencilWriteMask = 0x00;
    m.stencilFail = THREE.KeepStencilOp;
    m.stencilZFail = THREE.KeepStencilOp;
    m.stencilZPass = THREE.KeepStencilOp;
  }
}

/**
 * The storms' emitters (dust, and the snow storm built the same way) blow sideways: each is turned
 * -0.25 turns about Z and shoots along its own +Y at 1.5 m/s with no spread, which after the game's
 * X mirror is the effect's -X, from 15 m out on +X. Yawed by the wind's heading plus a quarter turn,
 * that -X is the heading (RotY(h + π/2) takes (-1, 0, 0) to (sin h, 0, cos h)), so the sand comes from
 * upwind and blows past downwind. Worked from the converted description; `__debug.weather({ windHeading:
 * 0, emitters: true })` twice shows a particle moving along +Z if it is right.
 */
export const DUST_YAW_OFFSET = Math.PI / 2;
/** Degrees to radians (the wind's aloft veer is kept in degrees). */
const DEG = Math.PI / 180;
/** Kinds that fall and lean with the wind, and how far at most (radians). */
const RAIN_TILT_MAX = THREE.MathUtils.degToRad(25);
const SNOW_TILT_MAX = THREE.MathUtils.degToRad(35);
/** Seconds a channel may sit unwanted before its effect is removed. */
const CHANNEL_IDLE = 8;
/** Rays the roof grid casts a frame. */
const ROOF_BUDGET = 48;
/** Above this height over the ground the effect fades out, and the grid rests. */
const HIGH_FROM = 300;
const HIGH_TO = 600;
const FORCED_KINDS: (ForcedKind | null)[] = [null, 'rain', 'dust', 'snow'];
const LEVEL_NAMES = ['Clear', 'Light', 'Moderate', 'Heavy', 'Storm'];

const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQYaw = new THREE.Quaternion();
const tmpQTilt = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const ONE = new THREE.Vector3(1, 1, 1);

/** How long an arrival waits for the terrain's map of its areas (it answers in half a second): past it the world is one area until it comes. */
const AREAS_WAIT_MS = 8000;

/** A promise waited on for so long and no longer. */
const bounded = (p: Promise<void>, ms: number): Promise<void> =>
  new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    void p.finally(() => {
      clearTimeout(t);
      resolve();
    });
  });

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** One falling effect around the camera: its file, what it is, and the share of the mix that wants it. */
interface Channel {
  file: string;
  kind: WeatherKind;
  /** A storm that blows past sideways rather than falling (its emitters are turned about Z). */
  sideways: boolean;
  handle: EffectHandle;
  weight: number;
  idle: number;
  readonly matrix: THREE.Matrix4;
}

export class Weather {
  readonly state: WeatherState = {
    enabled: false,
    reason: 'no sky',
    family: '',
    familyId: 0,
    lifeDay: false,
    level: 0,
    target: 0,
    levels: 1,
    scheduled: 0,
    nextChangeSeconds: null,
    forced: null,
    kind: 'clear',
    // Begun as fractions, so each field is a double from its first write (copyState writes them every frame).
    fallShare: 0.5,
    fallStrength: 0.5,
    rainShare: 0.5,
    lightningShare: 0.5,
    rain: 0,
    snow: 0,
    dust: 0,
    overcast: 0,
    wetness: 0,
    puddles: 0,
    snowCover: 0,
    windHeading: 0,
    windSpeed: 0,
    windMean: 0,
    windVeer: 0,
    outside: 1,
    underwater: false,
    hull: null,
    place: null,
    placeWeather: null,
    placeKind: null,
  };
  /**
   * What the places of ours say of the sky, laid over the terrain's areas as the map of areas is
   * named: a place's family in place of the terrain's own (after the console's held family, which stays first), and a weather
   * kind it forces over the rows. Null (the game hands none, or a world with no places) is the terrain's areas alone.
   */
  places: PlaceSkySource | null = null;
  /** Which area each point of the land belongs to, how much of each lies round the player, and the murk made of the areas. */
  private readonly areas = new AreaMap<ForcedKind>(new PlaceSky());
  private readonly here = new MurkHere();
  private readonly murk = new MurkMaker();
  /** Each area's rows, by its number in the map. */
  private readonly areaRows: (FamilyRows | null)[] = [];
  /** The terrain's answers the map is laid from: the playable land's, and the land's beyond it (the clouds' coarse one). */
  private landNear: RawGrid | null = null;
  private landFar: RawGrid | null = null;
  /** The land beyond is in, or known not to come: the map is whole, and its murk is made. */
  private landWhole = false;
  /** What lies over the terrain's areas moved (a place, the season, the console's held family): named again from the next update on. */
  private areasDue = false;
  /** Told the world's ordinary ground (`commonGround`) each time the map changed: the air's fit goes by it. The world sets it with its air. */
  groundNamed: ((name: string | null) => void) | null = null;
  /** A family's rows with a place's kind forced over them, kept by family and kind, so a place's rows are always one object. */
  private readonly kindRows = new Map<FamilyRows, FamilyRows[]>();
  /** A world's own climate (its locations file's world row) and the pack it is for; null: the table's. */
  private climateOwn: { pack: string; weights: readonly number[] } | null = null;
  /** One area's own blocks, while what falls is worked out area by area (`collectAreas`). Kept, with the list of one it is asked with. */
  private readonly oneMix = createMixOut();
  private readonly oneRows: (FamilyRows | null)[] = [null];
  private readonly oneShare = new Float64Array([1]);
  /**
   * Where a channel's own sound goes. The weather never plays anything itself: it says which sound
   * the channel's effect names and what share of the mix that channel has, and the mixer decides
   * the rest (by default nothing at all, since the storm rows already carry the thunder as their
   * own one-shot bed). Null with no mixer, which is how it ran before there was one.
   */
  audio: { weatherChannel(file: string, sound: string | null, weight: number): void } | null = null;
  /** The falling effects' own scene: never a light, never fog, never in the world's scene. */
  readonly scene = new THREE.Scene();
  readonly roofs: RoofGrid;
  /** The effects chain's view of the state (a kept object). */
  readonly fx = { overcast: 0, rain: 0, snow: 0, dust: 0, wetness: 0 };
  /**
   * What a dust channel's rate is multiplied by: 1 - `volStormThin` while the volumetrics' dust draws the storm, and
   * exactly 1 otherwise, which leaves the sheets today's (written by the world each frame, `stormSheetFactor`).
   */
  stormSheetScale = 1;
  /**
   * What a rain channel's and a snow channel's rates are multiplied by (the volumetrics' fourth wave): 1 - `volRainThin`
   * (or `volSnowThin`) while the rain of ours draws that fall, and exactly 1 otherwise, which leaves the sheets today's
   * (written by the world each frame, `sheetFactor`). Each starts a fraction and is made 1 in the constructor, so the
   * field is a double from its first write (a fraction written into a field that began a small integer boxes it).
   */
  rainSheetScale = 0.5;
  snowSheetScale = 0.5;
  /**
   * Pass 3, W2b part C (the cloud wave's item 4b): the share of the level's falling strength that falls here, from the cloud
   * over the camera (`RAIN_HERE.factor`, the clouds' read of their map's twin: under a raining cloud its rate, none between
   * cells, eased in and out over `rainFade`), exactly 1 where the clouds have not written it this second (off, WebGL, space,
   * between worlds) or `rainFollowsCloud` is 0: today's rain by the level alone. It scales the falling strength alone (the
   * rain of ours's share, the game's rain and snow sheets) and the wet ground's step; `this.rain` and `fx.rain` stay the
   * level's for every other reader (the effects pass's list). Started a fraction (see `rainSheetScale`).
   */
  fallHere = 0.5;
  /**
   * Pass 3, W2b fixer (part C's checker, item 6): the clouds' write count last seen and how long (seconds of frames, not of the
   * shared clock) it has stood still, so a held clock with the clouds switched off no longer keeps their last factor for ever.
   */
  private rainSeen = 0;
  private rainQuiet = 100.5;
  /** Pass 3, W2b fixer (part C's checker, item 1): the rows and forced kind `RAIN_ROWS` was last written for. */
  private rowsWrittenFor: FamilyRows | null = null;
  private rowsForcedAt: ForcedKind | null = null;
  private rowsActive = false;
  /**
   * Whether the rain of ours draws in this scene this frame (written by the world): the pass then draws though no sheet
   * has a quad, and the roof grid is kept, since our drops are discarded under its roofs as the sheets are. False with
   * the volumetrics off, which leaves both today's.
   */
  airRainDraws = false;
  /** Materials of ours drawn in this scene (the rain's), which take the pass's stencil as the sheets' batches do. Kept. */
  readonly airMaterials: THREE.Material[] = [];
  /** Console: false skips the weather pass (to time it). */
  drawPass = true;

  private settings: WeatherSettings = { weather: true, weatherDensity: 1, rainOpacity: 0.55, wetSurfaces: true, weatherShadows: true, weatherForce: -1, weatherKind: 0, lifeDay: -1 };
  /** Whether the clouds' storms flash (`World.airFrame` hands it to them): the player's own setting, whatever the Weather setting says. */
  flashes = true;
  private forced: WeatherForce | null = null;
  /** A force asked to jump there at once; used on the next update. */
  private forceSnap = false;
  /** The level is heading back to the schedule after a hold or a force: fast until it gets there. */
  private releasing = false;
  private heldText = '';
  /** The day's half of the note as it was last joined, and the joined line: neither is built per frame. */
  private dayText = '';
  private noteText = '';
  private noteDirty = true;

  // What the world handed over at attach.
  private sky: SwgSky | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private packId = '';
  private token = 0;
  private reason: string | null = 'no sky';
  private hasWeatherData = false;
  private fxEffects: ParticleEffects | null = null;

  /** `__debug.seeThrough`'s: the weather's playing emitters and what the see-through light does to them. */
  seeThroughBatches(): Record<string, unknown>[] {
    return this.fxEffects ? this.fxEffects.seeThroughBatches() : [];
  }
  /** Effect files that did not load: never placed. */
  private readonly failedFiles = new Set<string>();

  // The table: each family's rows, and the schedule.
  private readonly rowsByName = new Map<string, FamilyRows>();
  private firstRows: FamilyRows | null = null;
  private readonly warnedNames = new Set<string>();
  private seed = 0;
  private weights: number[] = [1];
  private levels = 1;
  private readonly sched: ScheduledLevel = { level: 0, step: 0, nextChangeSeconds: null };
  private scheduleTimer = 0;
  private level = 0;
  private target = 0;

  // The areas drawn and the blend.
  /** The strongest area's rows: what cannot be blended (the clouds' rain, the last hours' wetness) goes by them whole. */
  private current: FamilyRows | null = null;
  /** The rows of the areas drawn and the share of each, `drawnCount` of them, the shares summing to 1. */
  private readonly drawnRows: (FamilyRows | null)[] = new Array(MIX_AREAS).fill(null);
  private readonly drawnShare = new Float64Array(MIX_AREAS);
  private drawnCount = 0;
  /** A jump to another place waiting for its areas' textures, what was drawn before it still drawn, and how long it has waited. */
  private jumpWaits = false;
  private jumpWait = 0.5;
  private lifeDayNow = false;
  private month = 0;
  private dayOfMonth = 1;
  private dateTimer = 0;
  private readonly mixOut = createMixOut();
  private readonly mixList: SkyBlock[] = [];
  private mixCount = 0;
  /** Blocks whose textures have been asked for (so a frame never asks twice). */
  private requested = new WeakSet<SkyBlock>();

  // Wind, what falls, how wet.
  private readonly wind: WindNow = { heading: 0, gust: 1 };
  private windHeading = 0;
  private windSpeed = 0;
  /** The unified wind's mean and veer (wave 7a): the speed itself and nought with its arm off. */
  private windMean = 0;
  private windVeer = 0;
  /** The shared seconds this frame's wind was worked out at (the clouds' decks' gusts read them: the seventh wave's second half). */
  windClock = 0.5;
  /**
   * The shared clock's own reading this frame, real time, whatever the console did to the weather's clock (the clouds' clock speed of
   * 4 December runs the clouds from it, `cloudClockStep`): the one reading `windClock` is worked from, kept so no frame asks it twice.
   */
  wallClock = 0.5;
  private rain = 0;
  private snow = 0;
  private dust = 0;
  private overcast = 0;
  private kind: WeatherKind | 'clear' = 'clear';
  /**
   * What the mix falls, kind by kind and strength by strength (`FallTally` in weatherSchedule.ts): what the display's
   * word reads (`WeatherState.fallShare` and the rest, through `readFalls`). Kept, emptied at each collect.
   */
  private readonly falls = createFallTally();
  private readonly choice: EffectChoice = { file: '', kind: 'other', strength: 0 };
  private readonly wantFile: string[] = [];
  private readonly wantKind: WeatherKind[] = [];
  private readonly wantWeight = new Float32Array(MIX_ROWS);
  private wantCount = 0;
  private readonly wet: WetState = { wetness: 0, puddles: 0, snowCover: 0 };

  // Snaps.
  private snapPending = false;
  private seedWetPending = false;
  private replaceChannels = false;
  private readonly lastPos = new THREE.Vector3(Number.NaN, 0, 0);

  // The schedule's clock: the wall clock, run faster or skipped ahead from the console.
  private timeScale = 1;
  private clockBase = 0;
  private realBase = 0;
  private offsetSeconds = 0;

  // What follows the camera.
  private readonly channels: Channel[] = [];
  private outside = 1;
  private underwater = false;
  private hullLabel: string | null = null;
  private hullFor: Vehicle | null = null;
  private hullFirst = false;
  private readonly killHull = { toLocal: PARTICLE_UNIFORMS.uHullToLocal.value, min: PARTICLE_UNIFORMS.uHullMin.value, max: PARTICLE_UNIFORMS.uHullMax.value };
  private readonly kill: ParticleKill;
  private readonly parkedHulls = new Set<number>();
  private parkedTimer = 0;
  private camY = 0;
  private readonly lastCam = new THREE.Vector3();
  private groundFn: ((x: number, z: number) => number | null) | null = null;
  private waterFn: ((x: number, z: number) => number) | null = null;
  /** Particles that bounce or snap: the ground where it is known, else just under the camera. */
  private readonly heightAtFn = (x: number, z: number): number => this.groundFn?.(x, z) ?? this.camY - 2;
  private readonly sources: RoofSources;
  private readonly cpu = { update: 0, view: 0 };

  constructor(physics: Physics) {
    this.rainSheetScale = 1;
    this.snowSheetScale = 1;
    this.fallHere = 1;
    this.roofs = new RoofGrid(physics);
    this.kill = { topAt: (x, z) => this.roofs.topAt(x, z), slack: KILL_SLACK, hull: null };
    this.sources = {
      groundAt: (x, z) => (this.groundFn ? this.groundFn(x, z) : null),
      waterAt: (x, z) => (this.waterFn ? this.waterFn(x, z) : -Infinity),
      // Fixed things (the ground, shells, placed objects) and ships standing on the ground; never
      // anything that moves on its own. Rooms are left out by the grid's collision groups.
      include: (c: RAPIER.Collider) => {
        const b = c.parent();
        return !b || b.isFixed() || this.parkedHulls.has(c.handle);
      },
    };
  }

  /**
   * A world with a sky arrived. Index the blocks by family; prepare every effect file the blocks and
   * the forceable list name (fetch the descriptions and textures, make the batches, upload the
   * textures); find the areas round `at` and wait for their rows' gradient and cloud textures; point the
   * roof uniforms at the grid; and snap on the next update (no easing, wetness seeded from the
   * schedule). Resolves when all of that is done. Off in space and in the gallery.
   *
   * The terrain is asked for its playable land's areas first of all, so its worker has the map ready by the time the
   * effects are made; the rest of the land comes with the clouds' ask (`layFar`), which the world hands over.
   */
  async attach(opts: { pack: AssetPack; sky: SwgSky; terrain: Terrain; planet: PlanetDef; packId: string; renderer: THREE.WebGLRenderer | null; at: THREE.Vector3 }): Promise<void> {
    this.detach();
    const token = ++this.token;
    const { sky, planet, pack, renderer } = opts;
    this.sky = sky;
    this.renderer = renderer;
    this.packId = opts.packId;
    this.reason = planet.space ? 'space' : planet.id === 'gallery' ? 'gallery' : null;
    if (this.reason) return;
    this.refreshDate(true);
    this.lifeDayNow = this.forced?.lifeDay ?? lifeDayOn(this.settings.lifeDay, this.month, this.dayOfMonth);
    this.areas.begin(opts.terrain?.swg ?? null);
    const land = this.askLand(token);
    const data = sky.data;
    this.hasWeatherData = !!data.weather;
    let top = 1;
    for (const b of data.blocks) top = Math.max(top, b.weatherIndex + 1);
    this.levels = Math.max(1, data.weather?.levels ?? top);
    sky.families.forEach((blocks, name) => {
      const byLevel = new Int16Array(this.levels).fill(-1);
      for (const b of blocks) if (b.weatherIndex >= 0 && b.weatherIndex < this.levels && byLevel[b.weatherIndex] < 0) byLevel[b.weatherIndex] = data.blocks.indexOf(b);
      const rows: FamilyRows = { name, byLevel };
      this.rowsByName.set(name, rows);
      this.firstRows ??= rows;
    });
    this.seed = seedOf(opts.packId);
    // A world's own climate where its world row names one (Map-maker II's ninth wave), else the table's.
    const own = this.climateOwn;
    this.weights = own && own.pack === opts.packId ? climateFor(opts.packId, this.levels, own.weights) : climateFor(opts.packId, this.levels);
    // The unified wind's world (wave 7a): references kept; nothing of it is made until its arm first steps.
    attachWind(opts.packId, planet.id, this.seed, this.weights, this.levels, data.blocks);
    if (!data.weather) console.info('weather: sky.json has no camera effects; run: npm run swg -- sky @SWG all assets-private --retail-only');
    else {
      // Every effect any row or any forced kind may play, made and uploaded now, so a storm that
      // arrives in play finds its batches, textures and (after the warm-up) programs ready.
      const fx = new ParticleEffects(this.scene, pack.url(''), { actorLayer: false, shader: WEATHER_PARTICLE_SHADER });
      fx.heightAt = this.heightAtFn;
      // On WebGPU (the GPU port's step 5) the warm-up builds both of the pass's stencils (none outdoors, the exits' indoors),
      // which WebGPU keys a pipeline on, through hidden twins of the set's own warm batches (`gpuWarmTwins`).
      if (GPU.webgpu) for (const portalView of [false, true]) fx.gpuWarmTwins((m) => passStencil(m, portalView));
      this.fxEffects = fx;
      const files = new Set<string>();
      for (const b of data.blocks) if (b.cameraEffect?.file) files.add(b.cameraEffect.file);
      for (const list of Object.values(data.weather.effects)) for (const f of list) if (f) files.add(f);
      const results = await Promise.all([...files].map(async (f) => ({ f, ok: await fx.prepare(f, renderer) })));
      if (token !== this.token) return;
      for (const r of results) if (!r.ok) this.failedFiles.add(r.f);
    }
    // The map of areas, then the rows of those the arrival stands in at every level, with their textures, before the first frame.
    await bounded(land, AREAS_WAIT_MS);
    if (token !== this.token) return;
    if (!this.areas.on || this.areasDue) this.nameAreas(true);
    scheduledLevel(this.seed, this.weights, this.clockSeconds(), this.sched);
    this.target = this.targetLevel();
    this.level = this.target;
    this.here.reset();
    this.look(opts.at);
    this.stand();
    const loads: Promise<void>[] = [];
    for (let a = 0; a < this.drawnCount; a++) {
      const rows = this.drawnRows[a];
      for (let l = 0; rows && l < this.levels; l++) {
        const i = rowFor(rows, l);
        const b = i >= 0 ? data.blocks[i] : null;
        if (b && !this.requested.has(b)) {
          this.requested.add(b);
          loads.push(sky.ensureTextures(b, renderer));
        }
      }
    }
    await Promise.all(loads);
    if (token !== this.token) return;
    this.applyMix();
    this.snapPending = true;
    this.seedWetPending = true;
    WEATHER_UNIFORMS.uRoofMap.value = this.roofs.texture;
    WEATHER_UNIFORMS.uRoofGrid.value = this.roofs.grid;
    this.copyState(this.hasWeatherData && this.settings.weather);
    console.info(`weather: ${this.rowsByName.size} areas, ${this.levels} levels, ${this.fxEffects ? `effects ready${this.failedFiles.size ? ` (${this.failedFiles.size} failed to load)` : ''}` : 'no effects'}; arriving in ${this.state.family || 'no area'} at level ${this.target}`);
  }

  /** The playable land's areas asked of the terrain, laid and named when they come: long before the arrival waits on them, or late, into a world already drawn as one area. */
  private async askLand(token: number): Promise<void> {
    let near: RawGrid | null = null;
    try {
      near = await this.areas.askLand();
    } catch (err) {
      console.warn('weather: the terrain gave no map of its areas', err);
    }
    if (token !== this.token) return;
    if (!near) {
      if (this.areas.hasLand) console.warn('weather: no map of this world\'s areas came, so it is drawn as one area and without its murk');
      return;
    }
    this.landNear = near;
    this.areas.lay(near, this.landFar);
    this.nameAreas(true);
  }

  /**
   * The land beyond the playable one, as the clouds' own coarse ask of the terrain answered it (`world.ts`'s `loadClouds`), or null where no such
   * ask was made or none came: the map is whole with it, and its murk is worked out from here on (`murkLaid`).
   */
  layFar(far: RawGrid | null): void {
    if (!this.sky || this.reason) return;
    this.landFar = far;
    this.landWhole = true;
    if (!this.landNear) return;
    if (far) this.areas.lay(this.landNear, far);
    if (!this.nameAreas(true)) this.makeMurk();
  }

  /** Answers once the murk asked for last lies in the record the haze reads (or was waited for long enough): the arrival waits on it behind its screen. */
  murkLaid(): Promise<void> {
    return bounded(this.murk.settled(), AREAS_WAIT_MS);
  }

  /** The ground was made again in play: the terrain is asked for its land again, and the map made of it when it comes, off the frame. */
  groundMoved(): void {
    if (this.sky && !this.reason && this.areas.on && this.areas.hasLand) void this.askLand(this.token);
  }

  /** The name of the area most of the playable land wears, which is this world's ordinary ground (the air's fit goes by it), or null where the terrain names none. */
  get commonGround(): string | null {
    return this.landNear && this.areas.on ? this.areas.areas[this.areas.common].name : null;
  }

  /** The map's areas named from what lies over the terrain's now, all of it at once or begun (`stepAreas` goes on with it). True when it is another map than before. */
  private nameAreas(whole: boolean): boolean {
    this.areasDue = false;
    this.areas.name(this.places, this.lifeDayNow, this.forced?.family ?? null);
    return whole ? this.areasNamed(this.areas.step(true)) : false;
  }

  /** The map was named again and is another one: each new area's rows found, and the murk made again. */
  private areasNamed(moved: boolean): boolean {
    if (!moved) return false;
    const all = this.areas.areas;
    for (let a = this.areaRows.length; a < all.length; a++) this.areaRows.push(this.withKind(this.rowsFor(all[a].name), all[a].kind));
    if (this.landWhole) this.makeMurk();
    if (this.landNear) this.groundNamed?.(this.commonGround);
    this.jump();
    return true;
  }

  /** The murk of the map as it stands asked for: each area's fog over the commonest ground's, by the rows the weather draws of each. */
  private makeMurk(): void {
    const sky = this.sky;
    if (!sky) return;
    this.murk.make(
      this.areas,
      murkTable(this.areas.areas.length, this.areas.common, (a) => {
        const rows = this.areaRows[a];
        return Array.from({ length: MURK_LEVELS }, (_, l) => {
          const i = rows ? rowFor(rows, l) : -1;
          return i >= 0 ? rowFogDensity(sky.data.blocks[i]) : 0;
        });
      }),
    );
  }

  /** The world is going: drop the channels and the effects, reset the grid, and point the roof uniforms back at the open map. */
  detach(): void {
    this.token++;
    for (const ch of this.channels) {
      this.fxEffects?.remove(ch.handle);
      this.audio?.weatherChannel(ch.file, null, 0);
    }
    this.channels.length = 0;
    this.fxEffects?.dispose();
    this.fxEffects = null;
    detachWind();
    this.sky = null;
    this.reason = 'no sky';
    this.hasWeatherData = false;
    this.failedFiles.clear();
    this.rowsByName.clear();
    this.firstRows = null;
    this.kindRows.clear();
    this.murk.stop();
    this.areas.begin(null);
    this.areaRows.length = 0;
    this.landNear = this.landFar = null;
    this.landWhole = this.areasDue = this.jumpWaits = false;
    this.groundNamed = null;
    this.here.reset();
    this.current = null;
    this.drawnRows.fill(null);
    this.drawnCount = 0;
    MURK.underWater = false;
    this.level = 0;
    this.writeLevels();
    this.mixCount = 0;
    this.requested = new WeakSet<SkyBlock>();
    this.roofs.reset();
    this.wet.wetness = this.wet.puddles = this.wet.snowCover = 0;
    this.rain = this.snow = this.dust = this.overcast = 0;
    this.kind = 'clear';
    this.wantCount = 0;
    this.lastPos.set(Number.NaN, 0, 0);
    this.kill.hull = null;
    PARTICLE_UNIFORMS.uHullOn.value = 0;
    WEATHER_UNIFORMS.uRoofMap.value = OPEN_ROOF_MAP;
    WEATHER_UNIFORMS.uRoofGrid.value = OPEN_ROOF_GRID;
    WEATHER_UNIFORMS.uWetness.value = WEATHER_UNIFORMS.uPuddles.value = WEATHER_UNIFORMS.uSnowCover.value = WEATHER_UNIFORMS.uRain.value = 0;
    this.copyState(false);
  }

  /** The camera jumped (a teleport): snap on the next update, and start the grid again. */
  reset(): void {
    this.snapPending = true;
    this.roofs.reset();
  }

  configure(settings: WeatherSettings): void {
    // Back to the schedule from a hold: the way back is as quick as the way there.
    if (this.settings.weatherForce >= 0 && settings.weatherForce < 0) this.releasing = true;
    // Weather switched back on: the schedule's level arrives as quickly as a release, not over minutes.
    if (!this.settings.weather && settings.weather) this.releasing = true;
    this.flashes = settings.lightningFlashes !== false;
    this.settings = { weather: settings.weather, weatherDensity: settings.weatherDensity, rainOpacity: settings.rainOpacity, wetSurfaces: settings.wetSurfaces, weatherShadows: settings.weatherShadows, weatherForce: settings.weatherForce, weatherKind: settings.weatherKind, lifeDay: settings.lifeDay };
    this.updateHeldNote();
  }

  /** The console's force over the settings, or null for none (what it is now, for merging). */
  get forcedNow(): WeatherForce | null {
    return this.forced;
  }

  /** Console forcing over the settings; null returns to them. Not saved. */
  force(f: WeatherForce | null): void {
    const before = this.forced;
    if (before?.level != null && (f?.level == null)) this.releasing = true;
    const familyChanged = (before?.family ?? null) !== (f?.family ?? null);
    // A force with nothing left in it is no force (the HUD would otherwise say "forced").
    const g = f ? { level: f.level ?? null, kind: f.kind ?? null, family: f.family ?? null, lifeDay: f.lifeDay ?? null } : null;
    this.forced = g && (g.level !== null || g.kind !== null || g.family !== null || g.lifeDay !== null) ? g : null;
    if (f?.snap || familyChanged) this.forceSnap = true;
    if (familyChanged) this.areasDue = true;
    this.updateHeldNote();
  }

  /**
   * A world's own climate (Map-maker II's ninth wave: its locations file's world row), or null for the table's. Taken at the
   * next arrival on that pack; on the pack attached now its weights are written in place (the schedule's and the unified
   * wind's are one array) and the wind's pattern made again, since its memo of levels was the old climate's. The level
   * walks to the new schedule's as any change of the schedule does.
   */
  setClimate(pack: string, weights: readonly number[] | null): void {
    const was = this.climateOwn;
    const same = was && weights ? was.pack === pack && was.weights.length === weights.length && was.weights.every((w, i) => w === weights[i]) : !was && !weights;
    this.climateOwn = weights && weights.length ? { pack, weights: [...weights] } : null;
    if (same || !this.sky || this.reason || this.packId !== pack) return;
    const w = climateFor(pack, this.levels, this.climateOwn?.weights ?? null);
    for (let i = 0; i < this.weights.length; i++) this.weights[i] = w[i];
    this.scheduleTimer = 0;
    resetWindPattern();
  }

  /**
   * The places of ours moved (their file landed, a world state taken): the map of areas is named again, whole at the next
   * update behind a loading screen (`snap`), else a few rows of it a frame. Where the places moved over the player, what is
   * drawn changes with the map, once the new areas' textures are in.
   */
  placesMoved(snap: boolean): void {
    this.areasDue = true;
    if (snap) this.snapPending = true;
  }

  /** The environment families of the sky in force, by name (the world editor's choice of a place's family). */
  familyNames(): string[] {
    return [...this.rowsByName.keys()].filter((n) => n);
  }

  /** The climate in force and whether the world's own row gave it (the console's). */
  climateNow(): { weights: number[]; own: boolean } {
    return { weights: [...this.weights], own: !!this.climateOwn && this.climateOwn.pack === this.packId };
  }

  /** How hard rain falls on this world at each whole level by its own table, the same for everybody on it (`rainByLevel`): what brings its big storms. */
  worldRain(): number[] {
    return rainByLevel(this.rowsByName.values(), this.sky?.data.blocks ?? [], this.levels);
  }

  /** Console: set wet values at once. */
  setWet(values: Partial<WetState>): void {
    if (values.wetness !== undefined) this.wet.wetness = clamp01(values.wetness);
    if (values.puddles !== undefined) this.wet.puddles = clamp01(values.puddles);
    if (values.snowCover !== undefined) this.wet.snowCover = clamp01(values.snowCover);
  }

  /** Console: run the schedule's clock faster, or skip minutes ahead. */
  setClock(opts: { timeScale?: number; skipMinutes?: number }): void {
    if (opts.timeScale === 1) {
      // Back on the wall clock, the one every player shares (only a skip, which the note reports, stays).
      this.clockBase = 0;
      this.realBase = 0;
      this.timeScale = 1;
      this.releasing = true;
    } else if (opts.timeScale !== undefined && Number.isFinite(opts.timeScale) && opts.timeScale >= 0) {
      this.clockBase = this.clockSeconds() - this.offsetSeconds;
      // Measured from the same clock the schedule reads, or the console's own scale would jump by
      // the server's offset the moment it was switched on.
      this.realBase = sharedClock.walkSeconds();
      this.timeScale = opts.timeScale;
    }
    if (opts.skipMinutes !== undefined && Number.isFinite(opts.skipMinutes)) this.offsetSeconds += opts.skipMinutes * 60;
    this.scheduleTimer = 0;
    this.updateHeldNote();
  }

  /**
   * Console: hold the wind's heading (radians), or null to follow the schedule. It writes the unified wind's hold
   * (`WIND_HOLD.heading`, wave 7a), the record `__debug.wind` writes too, so every reader takes it whatever the master.
   */
  holdWind(heading: number | null): void {
    WIND_HOLD.heading = heading === null || !Number.isFinite(heading) ? null : heading;
  }

  /** The shadow factor the world applies to the cascades: the mix's, or 1 with storms not dimming shadows. */
  shadowFactor(L: SkyLighting): number {
    return this.settings.weatherShadows ? clamp01(L.shadowScale) : 1;
  }

  /**
   * One line for the heads-up display when the weather or the day is not the shared schedule's; ''
   * otherwise. The day's half comes from the shared clock, and the two are joined only when either
   * changes: asking every frame allocates nothing.
   */
  heldNote(): string {
    const day = sharedNote();
    if (this.noteDirty || day !== this.dayText) {
      this.dayText = day;
      this.noteText = day ? (this.heldText ? `${this.heldText} · ${day}` : day) : this.heldText;
      this.noteDirty = false;
    }
    return this.noteText;
  }

  /**
   * Whether the weather is held or forced just now, for the display's muted "· held" after the weather's word: the
   * Graphics page's held level or kind, a force from the console, or the console's move of the weather's clock. Not a
   * place's own weather, which is that place's and not held (the interface rewrite's lead's call), nor the Life Day
   * setting, which chooses a season rather than holding the weather. Nothing while the Weather setting is off.
   */
  get held(): boolean {
    const s = this.settings;
    if (!s.weather) return false;
    return s.weatherForce >= 0 || (FORCED_KINDS[s.weatherKind] ?? null) !== null || this.forced !== null || this.timeScale !== 1 || this.offsetSeconds !== 0;
  }

  private updateHeldNote(): void {
    const parts: string[] = [];
    const s = this.settings;
    if (s.weather) {
      if (s.weatherForce >= 0) parts.push(`Weather held: ${LEVEL_NAMES[Math.min(LEVEL_NAMES.length - 1, Math.max(0, Math.round(s.weatherForce)))]}`);
      const kind = FORCED_KINDS[s.weatherKind] ?? null;
      if (kind) parts.push(`${kind === 'rain' ? 'Rain' : kind === 'dust' ? 'Dust storms' : 'Snow'} in place of the area's own`);
      if (s.lifeDay === 1) parts.push('Life Day always on');
      else if (s.lifeDay === 0) parts.push('Life Day off');
      if (this.forced) parts.push('Weather forced from the console');
      if (this.timeScale !== 1 || this.offsetSeconds !== 0) parts.push('Weather clock moved from the console');
    }
    this.heldText = parts.join(' · ');
    // The next ask joins the two halves afresh.
    this.noteDirty = true;
  }

  /**
   * The schedule's clock, seconds: the clock every player shares unless the console has moved it.
   * That is the server's clock when one is answering, the last offset it gave while a connection is
   * down, and this machine's own wall clock when no server address is set -- which is what the
   * schedule has always run on, so nothing changes for a player on their own.
   *
   * It is the walked reading rather than the stepped one: the schedule has no easing of its own, so
   * a clock put right in one step would turn the wind, the rain's lean and the clouds' drift in a
   * single frame and move the step of the schedule with them.
   */
  private clockSeconds(): number {
    return consoleClock(sharedClock.walkSeconds(), this.clockBase, this.realBase, this.timeScale, this.offsetSeconds);
  }

  /** The whole level wanted now: the console's, the held setting's, or the schedule's. */
  private targetLevel(): number {
    const raw = this.forced?.level ?? (this.settings.weatherForce >= 0 ? this.settings.weatherForce : this.sched.level);
    return Math.min(this.levels - 1, Math.max(0, Math.round(raw)));
  }

  /**
   * Whether Life Day's areas are on today, by the console's word, the setting and the date: what a world's
   * terrain is made with (`TERRAIN_GROUND_TUNE.lifeDay`), so its ground's snow follows the setting at the next
   * arrival while the sky follows it at once.
   */
  lifeDayToday(): boolean {
    this.refreshDate(true);
    return this.forced?.lifeDay ?? lifeDayOn(this.settings.lifeDay, this.month, this.dayOfMonth);
  }

  /** Today's month and day, read once a minute (the season changes by the day, and a Date is an object). */
  private refreshDate(now = false): void {
    if (!now && this.dateTimer > 0) return;
    const d = new Date();
    this.month = d.getMonth();
    this.dayOfMonth = d.getDate();
    this.dateTimer = 60;
  }

  /** A family's rows by name: the table's own (case aside), else its unnamed rows, else its first family. */
  private rowsFor(name: string): FamilyRows | null {
    const key = name.toLowerCase();
    const rows = this.rowsByName.get(key);
    if (rows) return rows;
    if (key && !this.warnedNames.has(key)) {
      this.warnedNames.add(key);
      console.warn(`weather: the environment table has no rows for the area "${name}"; drawing ${this.rowsByName.has('') ? 'its unnamed rows' : `"${this.firstRows?.name ?? 'nothing'}"`} there`);
    }
    return this.rowsByName.get('') ?? this.firstRows;
  }

  /**
   * A family's rows with a place's weather kind forced over them: the rows themselves with no kind, else a copy
   * under the same blocks kept by family and kind, so a place's weather is an area of its own and comes in by its share.
   */
  private withKind(rows: FamilyRows | null, kind: ForcedKind | null): FamilyRows | null {
    if (!rows || !kind) return rows;
    let kinds = this.kindRows.get(rows);
    if (!kinds) {
      kinds = [];
      this.kindRows.set(rows, kinds);
    }
    for (let i = 0; i < kinds.length; i++) if (kinds[i].kind === kind) return kinds[i];
    const k: FamilyRows = { name: rows.name, byLevel: rows.byLevel, kind };
    kinds.push(k);
    return k;
  }

  /** How much of each area lies round a place, counted afresh where it or the map moved (`murkHere.ts`). */
  private look(at: THREE.Vector3): void {
    const h = this.here;
    h.x = at.x;
    h.y = at.y;
    h.z = at.z;
    h.work(this.areas);
  }

  /** What is drawn next is another place, or the same one named otherwise: it waits for its textures. */
  private jump(): void {
    this.jumpWaits = true;
    this.jumpWait = 0;
  }

  /** What was counted last is what is drawn from here on. */
  private stand(): void {
    const h = this.here;
    const n = h.count;
    for (let a = 0; a < n; a++) {
      this.drawnRows[a] = this.areaRows[h.area[a]];
      this.drawnShare[a] = h.share[a];
    }
    this.drawnCount = n;
    this.current = this.areaRows[h.strongest];
    this.jumpWaits = false;
  }

  /** Whether every area counted last has the textures of the level heading to, each asked for where it has not. */
  private hereReady(level: number): boolean {
    const h = this.here;
    let ready = true;
    for (let a = 0; a < h.count; a++) {
      const rows = this.areaRows[h.area[a]];
      if (rows && !this.rowsReady(rows, level)) ready = false;
    }
    return ready;
  }

  /** How much of each weather level is in force, for the haze and the clear air (`murkApi.ts`' `MURK.levels`). */
  private writeLevels(): void {
    const M = MURK.levels;
    M.fill(0);
    const top = MURK_LEVELS - 1;
    const lo = Math.floor(this.level);
    const t = this.level - lo;
    M[lo < top ? lo : top] += 1 - t;
    M[lo + 1 < top ? lo + 1 : top] += t;
  }

  /** Ask for a block's textures once. */
  private request(b: SkyBlock): void {
    if (this.requested.has(b) || !this.sky) return;
    this.requested.add(b);
    void this.sky.ensureTextures(b, this.renderer);
  }

  /** Whether a family's rows for the level heading to are ready to draw (asking for them if not). */
  private rowsReady(rows: FamilyRows, level: number): boolean {
    const a = this.rowReady(rows, Math.floor(level));
    const b = this.rowReady(rows, Math.ceil(level));
    return a && b;
  }

  private rowReady(rows: FamilyRows, level: number): boolean {
    const sky = this.sky;
    const i = sky ? rowFor(rows, level) : -1;
    if (!sky || i < 0) return true;
    const b = sky.data.blocks[i];
    if (sky.texturesReady(b)) return true;
    this.request(b);
    return false;
  }

  /** Blend the rows for this frame and hand them to the sky. */
  private applyMix(): void {
    const sky = this.sky;
    if (!sky || !this.current) return;
    this.mixOut.level = this.level;
    const n = mixBlocks(this.mixOut, this.drawnRows, this.drawnShare, this.drawnCount);
    const blocks = sky.data.blocks;
    for (let i = 0; i < n; i++) {
      const b = blocks[this.mixOut.index[i]];
      this.mixList[i] = b;
      // A block still loading shows its layers at nothing until they arrive.
      if (!this.requested.has(b) && !sky.texturesReady(b)) this.request(b);
    }
    this.mixCount = n;
    sky.setMix(this.mixList, this.mixOut.weight, n);
  }

  /** The map of areas kept to what lies over the terrain's now: whole on a snap, else a few rows of it a frame. */
  private stepAreas(snap: boolean): void {
    const season = this.forced?.lifeDay ?? lifeDayOn(this.settings.lifeDay, this.month, this.dayOfMonth);
    if (season !== this.lifeDayNow) {
      this.lifeDayNow = season;
      this.areasDue = true;
    }
    if (this.areasDue) this.nameAreas(snap);
    else if (this.areas.naming) this.areasNamed(this.areas.step(snap));
    this.murk.step();
  }

  /** Phase 1, once per frame before the sky's update: the areas, the level, the sky's blend, the wind, what falls, how wet. */
  update(dtIn: number, playerPos: THREE.Vector3, ctx: WeatherWorldContext): void {
    const t0 = performance.now();
    const dt = Math.min(0.05, Math.max(0, dtIn));
    this.groundFn = ctx.groundAt;
    const sky = this.sky;
    if (!sky || this.reason || !this.current) {
      this.rain = this.snow = this.dust = this.overcast = 0;
      sky?.setOvercast(0);
      this.wantCount = 0;
      this.kind = 'clear';
      clearFalls(this.falls);
      // Pass 3, W2b fixer: no rows in force, so none for the clouds' rain either.
      if (RAIN_ROWS.on) {
        RAIN_ROWS.on = 0;
        RAIN_ROWS.version++;
        this.rowsWrittenFor = null;
      }
      this.copyState(false);
      this.cpu.update += (performance.now() - t0 - this.cpu.update) / 60;
      return;
    }
    const active = this.hasWeatherData && this.settings.weather;
    // A teleport the world was not told of (the console's, a spawn moved clear): snap.
    if (!Number.isNaN(this.lastPos.x) && this.lastPos.distanceToSquared(playerPos) > JUMP_METRES * JUMP_METRES) this.reset();
    this.lastPos.copy(playerPos);
    const snap = this.snapPending || this.forceSnap;
    this.dateTimer -= dt;
    this.refreshDate();

    // The level. (`clockSeconds`' own rule, its one reading of the shared clock kept for the clouds' clock speed.)
    const wall = sharedClock.walkSeconds();
    this.wallClock = wall;
    const clock = consoleClock(wall, this.clockBase, this.realBase, this.timeScale, this.offsetSeconds);
    this.windClock = clock;
    this.scheduleTimer -= dt;
    if (this.scheduleTimer <= 0 || snap) {
      scheduledLevel(this.seed, this.weights, clock, this.sched);
      this.scheduleTimer = 1;
    }
    const target = active ? this.targetLevel() : 0;
    const held = active && (this.forced?.level != null || this.settings.weatherForce >= 0);
    this.level = snap ? target : stepLevel(this.level, target, dt, held || this.releasing || !active);
    if (this.releasing && this.level === target) this.releasing = false;
    this.target = target;
    this.writeLevels();

    // The areas: the map kept, and how much of each lies round the player. Walked, they are drawn as they stand; after a jump,
    // or where the map itself changed, once the new ones' textures are in (or they were waited for long enough).
    this.stepAreas(snap);
    this.look(playerPos);
    if (snap) this.jump();
    if (this.jumpWaits) {
      this.jumpWait += dt;
      if (this.hereReady(target) || this.jumpWait >= SNAP_WAIT_SECONDS) this.stand();
    } else this.stand();
    this.applyMix();

    if (!WIND_STATE.on) {
      // The wind: its heading drifts over twenty minutes, it gusts over half a minute, and its
      // strength is the rows' own scale (last frame's, which changes slowly). The hold's terms
      // (`WIND_HOLD`, the volumetrics' wave 7a: the owner's slider, with the master on or off) are
      // today's own numbers by `Object.is` while nothing is held.
      windAt(this.seed, clock, this.wind);
      this.windHeading = WIND_HOLD.heading ?? this.wind.heading;
      // A held gust share scales today's pulse about one; with none, `this.wind.gust` itself, today's own line.
      const hg = WIND_HOLD.gust;
      this.windSpeed = WIND_HOLD.speed ?? sky.lighting.windSpeedScale * (hg === null ? this.wind.gust : 1 + (this.wind.gust - 1) * hg);
      this.windMean = this.windSpeed;
      this.windVeer = 0;
      sky.setWind(this.windHeading);
      // The heading as a direction in XZ, the way the sky and the falling effects read it (0 is +Z,
      // turning toward +X), so the surface runs with the clouds and the rain's lean, not across them.
      WATER_WIND.value
        .set(Math.sin(this.windHeading), Math.cos(this.windHeading))
        .multiplyScalar(Math.min(this.windSpeed / WATER_WIND_FULL, 1));
      // The flora's own (`floraSway.ts`): the heading apart from the strength, which the water's loses at nought.
      FLORA_WIND.x = Math.sin(this.windHeading);
      FLORA_WIND.z = Math.cos(this.windHeading);
      FLORA_WIND.strength = Math.min(this.windSpeed / WATER_WIND_FULL, 1);
      // The sky's sheets: today's line, or while a speed is held its metres a second at the wind aloft with no floor (a
      // held nought stands them still), since the sheets read the rows' scale and nearly all of them sit at their drift's
      // floor whatever the wind.
      const hsp = WIND_HOLD.speed;
      if (hsp !== null) {
        const sa = sky.sheetAloft;
        sa[0] = hsp * WIND_TUNE.aloft.bottom;
        sa[1] = hsp * WIND_TUNE.aloft.top;
        sa[2] = WIND_TUNE.aloft.veerTop * DEG;
        sky.sheetAloftOn = true;
      } else if (WIND_STATE.decks) {
        // A cloud deck of the next wave draws (its feed sets `decks`): its decks drift at the world's wind aloft whatever
        // `volWind` is, and the sheets kept over them with them, at the world's travel speed aloft and never under the floor.
        // Nothing else of the unified wind is read here; with no deck this branch is never taken (today's line below).
        WIND_FRAME.t = clock;
        this.stepSheetsAloft(sky, active);
      } else sky.sheetAloftOn = false;
    } else {
      // The clock and the player's place handed in the step's own record (a number handed to a call is boxed).
      WIND_FRAME.t = clock;
      WIND_FRAME.px = playerPos.x;
      WIND_FRAME.pz = playerPos.z;
      this.stepUnifiedWind(sky, active);
    }

    // What falls.
    this.collect(active);
    this.overcast = clamp01(Math.max(1 - sky.lighting.shadowScale, this.rain, this.snow, this.dust));
    sky.setOvercast(this.overcast);
    // Pass 3, W2b part C: how much of it falls here, from the cloud over the camera, where the clouds wrote it this second.
    // The W2b fixer (part C's checker, item 6): and only while they go on writing it (their write count moved within
    // `RAIN_HERE_STALE` seconds of frames), so a clock held with the clouds then switched off gives today's rain back.
    const RH = RAIN_HERE;
    if (RH.writes !== this.rainSeen) {
      this.rainSeen = RH.writes;
      this.rainQuiet = 0;
    } else this.rainQuiet += dt;
    const fresh = clock - RH.stamp;
    this.fallHere = this.rainQuiet <= RAIN_HERE_STALE && fresh >= -RAIN_HERE_STALE && fresh <= RAIN_HERE_STALE ? clamp01(RH.factor) : 1;
    // The W2b fixer (part C's checker, item 1): the rows' rain and snow by level for the clouds, when the rows in force change.
    this.writeRows(active);

    // How wet: arriving, as the last twenty minutes of the schedule would have left it.
    if (snap && this.seedWetPending) {
      this.seedWetPending = false;
      if (active) seedWet(this.wet, this.seed, this.weights, clock, (l) => this.fallingAt(l, 'rain'), (l) => this.fallingAt(l, 'snow'));
    }
    // Drying takes the wind's mean (the speed itself with the unified wind's arm off), so how wet the ground is never
    // flickers with the gusts.
    // Pass 3, W2b part C: the ground wets under the rain falling here and dries after it (`fallHere`, 1 with the clouds off).
    stepWet(this.wet, dt, this.rain * this.fallHere, this.snow * this.fallHere, ctx.daylight, this.windMean);
    const wetOn = this.settings.wetSurfaces && active ? 1 : 0;
    const U = WEATHER_UNIFORMS;
    U.uWetness.value = this.wet.wetness * wetOn;
    U.uPuddles.value = this.wet.puddles * wetOn;
    U.uSnowCover.value = this.wet.snowCover * wetOn;
    U.uRain.value = this.rain * wetOn;
    U.uWeatherTime.value += dt;

    if (snap) {
      this.replaceChannels = true;
      this.roofs.reset();
      this.snapPending = false;
      this.forceSnap = false;
    }
    this.copyState(active);
    this.cpu.update += (performance.now() - t0 - this.cpu.update) / 60;
  }

  /**
   * The unified wind's step, under its arm (the volumetrics' wave 7a, the design's §2.17): the heading the shared one
   * (the walk and its wobble) or the held, the speed at the player the profile's mean times the gust there, the mean apart
   * for drying, the flora and the air, and a gust's veer; the flora's strength from the mean along the heading alone (no
   * plant takes the player's own gust or veer), the water's from the speed along the heading and the veer; the sky's
   * sheets at the world's wind aloft, floored, or a held speed's with no floor. The travel's level is the schedule's, a
   * forced one, or nought with the Weather setting off, as the weather's own is.
   */
  private stepUnifiedWind(sky: SwgSky, active: boolean): void {
    const F = WIND_FRAME;
    this.windLevels(active);
    stepWind7(sky);
    this.windHeading = F.heading;
    this.windMean = F.mean;
    this.windSpeed = F.speed;
    this.windVeer = F.veer;
    sky.setWind(this.windHeading);
    let wh = this.windHeading;
    if (this.windVeer !== 0) wh += this.windVeer;
    WATER_WIND.value.set(Math.sin(wh), Math.cos(wh)).multiplyScalar(Math.min(this.windSpeed / WATER_WIND_FULL, 1));
    FLORA_WIND.x = Math.sin(this.windHeading);
    FLORA_WIND.z = Math.cos(this.windHeading);
    FLORA_WIND.strength = Math.min(this.windMean / WATER_WIND_FULL, 1);
    // The sheets' wind aloft, written straight into the sky's kept array (a number handed to a call is boxed): a held
    // speed's with no floor, else the world's travel speed aloft, floored.
    const A = WIND_TUNE.aloft;
    const sa = sky.sheetAloft;
    const hsp = WIND_HOLD.speed;
    if (hsp !== null) {
      sa[0] = hsp * A.bottom;
      sa[1] = hsp * A.top;
    } else {
      sa[0] = Math.max(F.travel * A.bottom, A.floor);
      sa[1] = Math.max(F.travel * A.top, A.floor);
    }
    sa[2] = A.veerTop * DEG;
    sky.sheetAloftOn = true;
  }

  /**
   * The levels the unified wind's travel reads (`WIND_FRAME.level` and `.forced`): the weather's continuous level, and a
   * level held for the travel -- the console's force or the settings', or level 0 with the Weather setting off, as the
   * weather's own wind is.
   */
  private windLevels(active: boolean): void {
    const F = WIND_FRAME;
    F.level = this.level;
    const forced = this.forced?.level ?? (this.settings.weatherForce >= 0 ? this.settings.weatherForce : null);
    F.forced = !active ? 0 : forced;
  }

  /**
   * The sky's sheets at the world's travel speed aloft while a deck of the next wave draws with the unified wind's arm off
   * (`WIND_STATE.decks`): the pure travel's speed alone, never under the floor, the heading today's (`sky.setWind` above).
   */
  private stepSheetsAloft(sky: SwgSky, active: boolean): void {
    const F = WIND_FRAME;
    this.windLevels(active);
    stepWindAloft();
    const A = WIND_TUNE.aloft;
    const sa = sky.sheetAloft;
    sa[0] = Math.max(F.travel * A.bottom, A.floor);
    sa[1] = Math.max(F.travel * A.top, A.floor);
    sa[2] = A.veerTop * DEG;
    sky.sheetAloftOn = true;
  }

  /** The kind forced now (the console's, else the setting's), or null for the area's own. */
  private forcedKind(): ForcedKind | null {
    return this.forced?.kind ?? FORCED_KINDS[this.settings.weatherKind] ?? null;
  }

  /**
   * Pass 3, W2b fixer (part C's checker, item 1): how hard rain or snow falls at each whole level in the area now, by the rows in
   * force and the kind forced, into `RAIN_ROWS` for the clouds' rain (whose level wetness is whole wherever these fall), written
   * only when the rows, the forced kind or the switch change (a frame compares three references and writes nothing else).
   *
   * The strongest area's rows, whole, never a blend of those round the player: the clouds walk their wet schedule back whenever these
   * numbers move, which on a border would be in every frame.
   */
  private writeRows(active: boolean): void {
    const rows = this.current;
    const forced = this.forcedKind();
    if (rows === this.rowsWrittenFor && forced === this.rowsForcedAt && active === this.rowsActive) return;
    this.rowsWrittenFor = rows;
    this.rowsForcedAt = forced;
    this.rowsActive = active;
    const R = RAIN_ROWS;
    for (let l = 0; l < R.fall.length; l++) R.fall[l] = active && rows ? this.fallingAt(l, 'rain') + this.fallingAt(l, 'snow') : 0;
    R.on = active && rows ? 1 : 0;
    R.version++;
  }

  /** How hard rain (or snow) falls at a level in the current area: the replay's view of the past. */
  private fallingAt(level: number, kind: 'rain' | 'snow'): number {
    const rows = this.current;
    const sky = this.sky;
    if (!rows || !sky) return 0;
    const i = rowFor(rows, level);
    if (i < 0) return 0;
    // The console's or the setting's kind, else the kind a place of ours forces over these rows (Map-maker II's ninth wave).
    const c = effectFor(sky.data.blocks[i], this.forcedKind() ?? rows.kind ?? null, level, sky.data.weather?.effects, this.choice);
    return c && c.kind === kind && !this.failedFiles.has(c.file) ? c.strength : 0;
  }

  /** What the mix wants to fall: the strengths by kind and the effects to play, weighted. */
  private collect(active: boolean): void {
    this.rain = this.snow = this.dust = 0;
    this.wantCount = 0;
    this.kind = 'clear';
    clearFalls(this.falls);
    const sky = this.sky;
    if (!active || !sky) return;
    const forced = this.forcedKind();
    const level = Math.round(this.level);
    const effects = sky.data.weather?.effects;
    this.heaviest = 0;
    let kinds = false;
    for (let a = 0; a < this.drawnCount; a++) if (this.drawnRows[a]?.kind) kinds = true;
    if (!forced && kinds) this.collectAreas(level, effects);
    else {
      for (let i = 0; i < this.mixCount; i++) {
        const c = effectFor(this.mixList[i], forced, level, effects, this.choice);
        if (!c) continue;
        this.wantW = this.mixOut.weight[i];
        this.want(c);
      }
    }
    this.rain = clamp01(this.rain);
    this.snow = clamp01(this.snow);
    this.dust = clamp01(this.dust);
  }
  /** The heaviest weight `want` has met this frame (its kind is the frame's), and the weight `want` is handed in. Fractions from the start. */
  private heaviest = 0.5;
  private wantW = 0.5;

  /**
   * One block's effect at `wantW`: its strength into its kind's, the heaviest's kind kept, its file's share of the channels.
   * The weight is a field and never an argument (a number handed to a call the compiler leaves out is one made a frame).
   */
  private want(c: EffectChoice): void {
    const w = this.wantW;
    if (this.failedFiles.has(c.file)) return;
    const s = w * c.strength;
    if (c.kind === 'rain') this.rain += s;
    else if (c.kind === 'snow') this.snow += s;
    else if (c.kind === 'dust') this.dust += s;
    this.falls.weight = w;
    addFall(this.falls, c);
    if (w > this.heaviest) {
      this.heaviest = w;
      this.kind = c.kind;
    }
    let k = 0;
    while (k < this.wantCount && this.wantFile[k] !== c.file) k++;
    if (k === this.wantCount) {
      if (k >= this.wantWeight.length) return;
      this.wantFile[k] = c.file;
      this.wantKind[k] = c.kind;
      this.wantWeight[k] = 0;
      this.wantCount++;
    }
    this.wantWeight[k] += w;
  }

  /**
   * What falls while a place's weather kind rides one of the areas drawn and nothing forces a kind
   * over it: each area worked out apart, at its own share and through `effectFor` with its own kind, so a place's weather
   * comes in and goes out with its share of the sky. The blended rows cannot tell it: a place may name the very rows of the
   * ground round it and force another weather over them. An area with no row leaves the others the whole.
   */
  private collectAreas(level: number, effects: Readonly<Record<ForcedKind, readonly (string | null)[]>> | null | undefined): void {
    const blocks = this.sky!.data.blocks;
    const m = this.oneMix;
    m.level = this.level;
    let all = 0;
    for (let a = 0; a < this.drawnCount; a++) {
      const rows = this.drawnRows[a];
      if (rows && rowFor(rows, 0) >= 0) all += this.drawnShare[a];
    }
    for (let a = 0; a < this.drawnCount; a++) {
      const rows = this.drawnRows[a];
      if (!rows) continue;
      this.oneRows[0] = rows;
      const n = mixBlocks(m, this.oneRows, this.oneShare, 1);
      for (let i = 0; i < n; i++) {
        const c = effectFor(blocks[m.index[i]], rows.kind ?? null, level, effects, this.choice);
        if (!c) continue;
        this.wantW = (this.drawnShare[a] / all) * m.weight[i];
        this.want(c);
      }
    }
  }

  /** Phase 2, once per frame after the camera has moved and physics has stepped: where the effect plays, the hull, the roof grid, the particles. */
  updateView(dtIn: number, camera: THREE.PerspectiveCamera, ctx: WeatherViewContext): void {
    const t0 = performance.now();
    const dt = Math.min(0.1, Math.max(0, dtIn));
    const fx = this.fxEffects;
    this.groundFn = ctx.groundAt;
    this.waterFn = ctx.waterAt;
    const cam = camera.position;
    this.camY = cam.y;
    this.lastCam.copy(cam);
    // Whether the eye is under water, by its own height test, and deliberately not the shared one the reflections and the chain
    // read: that one carries the swell's reach, which over the open sea is more than a metre of air, and neither the rain nor
    // a swamp's murk may stop while the eye is plainly out of the water. It runs with Effects off.
    this.underwater = cam.y < ctx.waterAt(cam.x, cam.z);
    MURK.underWater = this.underwater;
    if (!fx || !this.sky || this.reason) {
      this.cpu.view += (performance.now() - t0 - this.cpu.view) / 60;
      return;
    }
    const active = this.hasWeatherData && this.settings.weather;

    // Where the effect plays: not aboard, not underground in a building, not under water, and
    // fading out high above the ground.
    const ground = ctx.groundAt(cam.x, cam.z);
    const want = ctx.aboard || (ctx.inside && ctx.underground) || this.underwater ? 0 : ground === null ? 1 : 1 - smoothstep(HIGH_FROM, HIGH_TO, cam.y - ground);
    const step = dt * 2;
    this.outside = this.outside < want ? Math.min(want, this.outside + step) : Math.max(want, this.outside - step);

    // The ship being ridden: its box drops rain per fragment always, and on the CPU only with the
    // camera inside it (first person in the canopy), where a chase view would see the hole.
    const hull = ctx.hull;
    if (hull) {
      hull.group.updateWorldMatrix(true, false);
      const toLocal = PARTICLE_UNIFORMS.uHullToLocal.value.copy(hull.group.matrixWorld).invert();
      const b = hull.spec.bounds;
      const lo = PARTICLE_UNIFORMS.uHullMin.value.set(Math.min(b.min[0], b.max[0]), Math.min(b.min[1], b.max[1]), Math.min(b.min[2], b.max[2]));
      const hi = PARTICLE_UNIFORMS.uHullMax.value.set(Math.max(b.min[0], b.max[0]), Math.max(b.min[1], b.max[1]), Math.max(b.min[2], b.max[2]));
      PARTICLE_UNIFORMS.uHullOn.value = 1;
      tmpV.copy(cam).applyMatrix4(toLocal);
      const g = 0.5;
      const first = tmpV.x > lo.x - g && tmpV.x < hi.x + g && tmpV.y > lo.y - g && tmpV.y < hi.y + g && tmpV.z > lo.z - g && tmpV.z < hi.z + g;
      this.kill.hull = first ? this.killHull : null;
      if (hull !== this.hullFor || first !== this.hullFirst || this.hullLabel === null) {
        this.hullFor = hull;
        this.hullFirst = first;
        this.hullLabel = `${hull.spec.label}${first ? ' (first person)' : ''}`;
      }
    } else {
      PARTICLE_UNIFORMS.uHullOn.value = 0;
      this.kill.hull = null;
      this.hullFor = null;
      this.hullLabel = null;
    }

    // The channels: one placed effect per file the mix wants, at its share of the mix.
    if (this.replaceChannels) {
      for (const ch of this.channels) {
        fx.remove(ch.handle);
        this.audio?.weatherChannel(ch.file, null, 0);
      }
      this.channels.length = 0;
      this.replaceChannels = false;
    }
    for (const ch of this.channels) ch.weight = 0;
    for (let i = 0; i < this.wantCount; i++) {
      const file = this.wantFile[i];
      let ch: Channel | null = null;
      for (const c of this.channels) if (c.file === file) ch = c;
      if (!ch) {
        const matrix = new THREE.Matrix4();
        const kind = this.wantKind[i];
        const sideways = kind === 'dust' || /storm/i.test(file);
        this.placement(kind, sideways, cam, matrix);
        // `sound: false`: a channel's effect sits on the camera and its rate is the channel's share
        // of the mix, which the effect itself cannot know, so its own sound is never started behind
        // the weather's back. The loop below plays it at the channel's weight instead.
        ch = { file, kind, sideways, handle: fx.place(file, matrix, false, false, null, false, { sound: false }), weight: 0, idle: 0, matrix };
        this.channels.push(ch);
      }
      ch.weight = this.wantWeight[i];
    }
    const density = Math.max(0, this.settings.weatherDensity);
    let falling = false;
    for (let i = this.channels.length - 1; i >= 0; i--) {
      const ch = this.channels[i];
      ch.handle.rateScale = active ? ch.weight * density * this.outside : 0;
      // A dust storm's sheets thin while the volumetrics' dust draws the storm (`stormSheetFactor`): exactly 1, and so
      // not applied at all, with the volumetrics off or not drawing it.
      if (ch.kind === 'dust' && this.stormSheetScale !== 1) ch.handle.rateScale *= this.stormSheetScale;
      // Likewise the rain's and the snow's sheets while the rain of ours draws that fall (the fourth wave).
      if (ch.kind === 'rain' && this.rainSheetScale !== 1) ch.handle.rateScale *= this.rainSheetScale;
      if (ch.kind === 'snow' && this.snowSheetScale !== 1) ch.handle.rateScale *= this.snowSheetScale;
      // Pass 3, W2b part C: the rain and the snow fall where the cloud over the camera rains (`fallHere`, exactly 1 with the
      // clouds off, which leaves the sheets today's). The channel's own sound below plays at its sheets' rate, as it always has.
      if ((ch.kind === 'rain' || ch.kind === 'snow') && this.fallHere !== 1) ch.handle.rateScale *= this.fallHere;
      // The game's rain sheets are near solid; the setting thins rain alone, never dust or snow.
      ch.handle.alphaScale = ch.kind === 'rain' ? THREE.MathUtils.clamp(this.settings.rainOpacity, 0, 1) : 1;
      // Only an effect with particles of its own: the attachment-only ones (the light dust storm,
      // falling leaves, Mustafar's lightning) draw nothing yet and need no roofs.
      if (ch.handle.rateScale > 0 && fx.particlesOf(ch.handle) > 0) falling = true;
      // The channel's own sound at the very weight its particles fall at, so a storm's thunder
      // comes in and goes out with the storm. What its effect names arrives with the effect's
      // description, a moment after it is placed, and is a lookup rather than a search.
      this.audio?.weatherChannel(ch.file, fx.soundsOf(ch.handle)[0] ?? null, ch.handle.rateScale);
      if (ch.weight > 0) ch.idle = 0;
      else if ((ch.idle += dt) > CHANNEL_IDLE) {
        fx.remove(ch.handle);
        this.audio?.weatherChannel(ch.file, null, 0);
        this.channels[i] = this.channels[this.channels.length - 1];
        this.channels.pop();
        continue;
      }
      this.placement(ch.kind, ch.sideways, cam, ch.matrix);
      fx.move(ch.handle, ch.matrix);
    }

    // The roofs: while anything falls, or while the ground is wet and the wet shading can read
    // them (the weather on and "Wet ground" on), and not high above the ground.
    const wetOn = active && this.settings.wetSurfaces;
    const wet = wetOn && (this.wet.wetness > 0.005 || this.wet.puddles > 0.005 || this.wet.snowCover > 0.005);
    const high = ground !== null && cam.y - ground > HIGH_FROM;
    if ((falling || fx.quads > 0 || wet || this.airRainDraws) && !high) {
      this.parkedTimer -= dt;
      if (this.parkedTimer <= 0) {
        this.parkedTimer = 0.5;
        this.parkedHulls.clear();
        // Never what the player rides, nor anything moving: a speeder cast as a roof leaves a dry trail.
        for (const v of ctx.vehicles) if (!v.airborne && v !== ctx.ridden && Math.abs(v.speed) < PARKED_SPEED) for (const h of v.colliderHandles) this.parkedHulls.add(h);
      }
      this.roofs.update(cam, ROOF_BUDGET, this.sources);
    } else this.roofs.rays = 0;

    fx.kill = this.kill;
    fx.update(dt, camera, ctx.fog);
    this.state.outside = this.outside;
    this.state.underwater = this.underwater;
    this.state.hull = this.hullLabel;
    this.cpu.view += (performance.now() - t0 - this.cpu.view) / 60;
  }

  /**
   * Where a channel's effect hangs: at the camera, yawed to the wind, and for falling rain and snow
   * leaned so it falls downwind (the tilt grows with the wind's speed). The storms that blow sideways
   * (dust, the snow storm) turn a quarter more and do not lean; fog, smoke and lightning yaw only.
   */
  private placement(kind: WeatherKind, sideways: boolean, at: THREE.Vector3, out: THREE.Matrix4): void {
    let yaw = this.windHeading;
    // A gust's veer at the camera under the unified wind's arm (wave 7a); added only where it is not nought, since a
    // negative zero plus nought is not itself.
    if (this.windVeer !== 0) yaw += this.windVeer;
    let tilt = 0;
    if (sideways) yaw += DUST_YAW_OFFSET;
    else if (kind === 'rain' || kind === 'snow') tilt = Math.min(Math.atan((Math.min(this.windSpeed, 15) * 0.5) / 8), kind === 'rain' ? RAIN_TILT_MAX : SNOW_TILT_MAX);
    tmpQYaw.setFromAxisAngle(Y_AXIS, yaw);
    // Turning -tilt about X leans the effect's down toward +Z, which the yaw turns to the heading.
    tmpQTilt.setFromAxisAngle(X_AXIS, -tilt);
    tmpQ.multiplyQuaternions(tmpQYaw, tmpQTilt);
    out.compose(at, tmpQ, ONE);
  }

  /** Compile the falling effects' programs against their own scene (never the world's: its lights and fog are in the key). */
  compile(renderer: THREE.WebGLRenderer, camera: THREE.Camera, waitReady: boolean): Promise<void> | void {
    if (!this.scene.children.length) return;
    // Small fixes 2, item 2: listed under layer 0 alone, as the pass draws (`draw`). The camera comes with whatever layers the
    // last pass left on it (the rooms' and the actors' where a rooms pass came last, at or near a building), and three's walk
    // takes only what the camera's layers see: every drawable of this scene is on layer 0 alone, so a sweep made then listed
    // none of them, and the first storm drawn in play built its batch's pipeline at its draw. The walk is synchronous on both
    // paths (the warm-up lists now and builds later), so the layers are put back as soon as it returns.
    const mask = camera.layers.mask;
    camera.layers.set(0);
    try {
      // On WebGPU (the GPU port's step 5) a scene handed whole is walked as it stands, which steps over the batches still
      // hidden for want of quads: handed as a root of its drawables, the warm-up lists every one (`patchWarm.ts`).
      if (GPU.webgpu) return renderer.compileAsync(this.gpuRoot, camera, this.scene).then(() => undefined, () => undefined);
      if (waitReady) return renderer.compileAsync(this.scene, camera, this.scene).then(() => undefined, () => undefined);
      renderer.compile(this.scene, camera, this.scene);
    } finally {
      camera.layers.mask = mask;
    }
  }

  /** The weather scene's drawables as a root of their own, hidden ones too: for the warm-up on WebGPU alone (`compile`). */
  private get gpuRoot(): THREE.Object3D {
    const root = new THREE.Object3D();
    root.traverse = (cb: (o: THREE.Object3D) => void) => this.scene.traverse(cb);
    return root;
  }

  /** The weather pass: after the portal renderer, into whatever it drew into. From inside a building, only through its exits (stencil 2). */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, portalView: boolean): void {
    const fx = this.fxEffects;
    if (!this.drawPass || !fx || (fx.quads === 0 && !this.airRainDraws)) return;
    const mats = fx.batchMaterials;
    for (let i = 0; i < mats.length; i++) passStencil(mats[i], portalView);
    // The rain of ours takes the very same stencil (a stencil is not in a program's key).
    for (let i = 0; i < this.airMaterials.length; i++) passStencil(this.airMaterials[i], portalView);
    const mask = camera.layers.mask;
    camera.layers.set(0);
    renderer.render(this.scene, camera);
    camera.layers.mask = mask;
  }

  /** The Graphics page's weather density, as the sheets take it (the rain of ours takes the same share). */
  get fallDensity(): number {
    return Math.max(0, this.settings.weatherDensity);
  }

  /** The Graphics page's rain opacity, as the sheets take it. */
  get rainOpacity(): number {
    return THREE.MathUtils.clamp(this.settings.rainOpacity, 0, 1);
  }

  /** A picture the weather's effects already hold, loaded and not failed (`ParticleEffects.loadedTexture`), or null. Starts nothing. */
  effectTexture(file: string): THREE.Texture | null {
    return this.fxEffects?.loadedTexture(file) ?? null;
  }

  private copyState(active: boolean): void {
    const s = this.state;
    s.enabled = !this.reason && active;
    s.reason = this.reason ?? (!this.hasWeatherData ? 'no weather data' : !this.settings.weather ? 'setting off' : null);
    // The area under the player's feet, as the map holds it, and the place of ours that named it.
    const feet = this.areas.areas.length > 0 ? this.areas.areas[this.here.feet] : null;
    s.family = this.forced?.family ?? (feet?.name || this.current?.name || '');
    s.familyId = feet ? feet.id : 0;
    s.lifeDay = this.lifeDayNow;
    s.level = this.level;
    s.target = this.target;
    s.levels = this.levels;
    s.scheduled = this.sched.level;
    s.nextChangeSeconds = this.sched.nextChangeSeconds;
    s.forced = this.forced;
    s.kind = this.kind;
    // What the display's word reads: the heaviest kind's share, its strength (the heavier on a tie, halfway over a
    // border), rain's and lightning's (`readFalls`, written straight into the state).
    readFalls(this.falls, this.kind, s);
    s.rain = this.rain;
    s.snow = this.snow;
    s.dust = this.dust;
    s.overcast = this.overcast;
    s.wetness = this.wet.wetness;
    s.puddles = this.wet.puddles;
    s.snowCover = this.wet.snowCover;
    s.windHeading = this.windHeading;
    s.windSpeed = this.windSpeed;
    s.windMean = this.windMean;
    s.windVeer = this.windVeer;
    s.place = feet ? feet.place : null;
    s.placeWeather = feet ? feet.placeWeather : null;
    s.placeKind = this.current?.kind ?? null;
    const f = this.fx;
    f.overcast = this.overcast;
    f.rain = this.rain;
    f.snow = this.snow;
    f.dust = this.dust;
    f.wetness = this.settings.wetSurfaces ? this.wet.wetness : 0;
  }

  /** The state for the console; with `emitters`, the weather effects' emitter rows within 30 m of the camera too. */
  describe(opts: { emitters?: boolean } = {}): Record<string, unknown> {
    const s = this.state;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const fx = this.fxEffects;
    const next = s.nextChangeSeconds;
    const deg = ((THREE.MathUtils.radToDeg(s.windHeading) % 360) + 360) % 360;
    const out: Record<string, unknown> = {
      enabled: s.enabled,
      reason: s.reason,
      planet: this.packId,
      family: s.family,
      rows: this.current?.name ?? null,
      familyId: s.familyId,
      lifeDay: s.lifeDay,
      level: r2(s.level),
      target: s.target,
      levels: s.levels,
      scheduled: s.scheduled,
      nextChange: next === null ? 'not within four hours' : next < 60 ? `in ${Math.round(next)} s` : `in ${Math.round(next / 60)} min`,
      forced: s.forced,
      // The place of ours whose sky is drawn (Map-maker II's ninth wave): the row naming the family, the row forcing a weather
      // kind and that kind; null with none.
      place: s.place || s.placeWeather ? { family: s.place, weather: s.placeWeather, kind: s.placeKind } : null,
      kind: s.kind,
      rain: r2(s.rain),
      snow: r2(s.snow),
      dust: r2(s.dust),
      overcast: r2(s.overcast),
      wetness: r2(s.wetness),
      puddles: r2(s.puddles),
      snowCover: r2(s.snowCover),
      wind: { heading: Math.round(deg), speed: r2(s.windSpeed), mean: r2(s.windMean), held: WIND_HOLD.heading !== null || WIND_HOLD.speed !== null || WIND_HOLD.gust !== null, unified: WIND_STATE.on },
      outside: r2(s.outside),
      underwater: s.underwater,
      hull: s.hull,
      mix: Array.from({ length: this.mixCount }, (_, i) => `${this.mixList[i].name} w${this.mixList[i].weatherIndex} ${this.mixOut.weight[i].toFixed(2)}`),
      // The areas drawn, each at its share of what lies round the player, the square they are counted in, and the areas a jump waits for.
      areas: Array.from({ length: this.drawnCount }, (_, a) => `${this.drawnRows[a]?.name ?? 'no rows'}${this.drawnRows[a]?.kind ? ` (${this.drawnRows[a]!.kind})` : ''} ${this.drawnShare[a].toFixed(2)}`),
      square: Math.round(this.here.wide),
      waitingFor: this.jumpWaits ? Array.from({ length: this.here.count }, (_, a) => this.areaRows[this.here.area[a]]?.name ?? 'no rows') : null,
      // The map the areas stand in, and the murk made of it (`murkMap.ts`): none on a world whose terrain names no areas.
      map: { areas: this.areas.areas.length, ordinary: this.commonGround, metres: this.areas.metres, whole: this.landWhole, murk: MURK.on ? { made: this.murk.laid, ms: this.murk.took.map(Math.round), way: MURK.natural ? ['off', 'as before', 'natural'][MURK.natural.way] : null, strength: MURK.strength, edgeM: MURK.edgeM, heightM: MURK.heightM, levels: Array.from(MURK.levels, r2), underWater: MURK.underWater } : null },
      shadows: r2(this.sky?.lighting.shadowScale ?? 1),
      channels: this.channels.map((c) => ({ file: c.file, kind: c.kind, rate: r2(c.handle.rateScale), particles: fx?.particlesOf(c.handle) ?? 0 })),
      stormSheets: r2(this.stormSheetScale),
      // The rain's and the snow's sheets beside it (the volumetrics' fourth wave): exactly 1 unless the rain of ours draws that fall.
      rainSheets: r2(this.rainSheetScale),
      snowSheets: r2(this.snowSheetScale),
      // Pass 3, W2b part C: the share of the level's fall that falls here, from the cloud over the camera (1 with the clouds off).
      fallHere: r2(this.fallHere),
      // The W2b fixer: the rows' rain and snow by whole level the clouds' rain reads (`RAIN_ROWS`), null with none in force.
      rowsFall: RAIN_ROWS.on ? Array.from(RAIN_ROWS.fall, r2) : null,
      airRainDraws: this.airRainDraws,
      failed: [...this.failedFiles],
      quads: fx?.quads ?? 0,
      roofs: this.roofs.describe(),
      programs: this.renderer?.info.programs?.length ?? null,
      cpuMs: { update: Math.round(this.cpu.update * 1000) / 1000, view: Math.round(this.cpu.view * 1000) / 1000 },
      clock: { timeScale: this.timeScale, offsetMinutes: Math.round(this.offsetSeconds / 6) / 10 },
      draw: this.drawPass,
      held: this.heldText,
    };
    if (opts.emitters && fx) {
      out.camera = [r2(this.lastCam.x), r2(this.lastCam.y), r2(this.lastCam.z)];
      out.emitters = fx.describeEmitters(this.lastCam.x, this.lastCam.z, 30);
    }
    return out;
  }

  dispose(): void {
    this.detach();
    this.murk.dispose();
    this.roofs.dispose();
  }
}
