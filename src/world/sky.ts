import * as THREE from 'three';
import type { AssetPack } from './assetPack';
import type { DayCycle } from './daycycle';
import { angularRadius, isFlareBody, tintScale, DISC_FILL, GLOW_FILL, MAX_FLARE_SOURCES, STAR_DISC_FILL, STAR_GLOW_FILL } from '../core/fx/flareMath';
import { environmentBodies, pickSuns, starQuadRoll, starQuadTurn, starQuadTurnInto, sunDirection, sunOfStar, type SunPick, type SunRule, type SunStarGroup, type SunStarSprite } from '../space/suns';
import type { FxCloudLayer, FxSkyLight } from '../core/fx/lensFlare';
import { blockShadow, driftScroll, heaviestTwo, MIX_ROWS, type ForcedKind, type WeatherKind } from './weatherSchedule';
import { CARD_ROWS, readCardRows, type CardSkyRows, type RampRead } from './cardLight.ts';
import { DOME_COLOUR_GLSL } from './domeColour.ts';
import { GPU } from '../core/gpuSwitch.ts';
import { makeSkyBody, turnSkyBody, type SkyBody } from './skyBodies.ts';
import { skyOurs } from '../sky/skyMode.ts';
// Pass 2, wave 4a (maker B): under our sky on WebGPU the moons and planets are cards of our own (`src/sky/bodies/`).
import { bodyCardMaterial, type SkyBodyCard } from '../sky/bodies/bodyCard.ts';
import { markSkyBehind } from '../sky/air/airHazeMath.ts';
import { bodyOfPicture } from '../sky/bodies/bodyAir.ts';
import type { HeldPlan, SkyHeldEntry } from '../sky/bodies/heldBodies.ts';
import { nearOrder, type SkyMotion } from '../sky/system/skyMotion.ts';

// The planet's sky as the original client draws it (see tools/swg/sky.mjs for the export):
// a gradient sky texture whose columns are the time of day and rows run from the horizon up
// to the zenith (or a skybox), sun and moon quads that ride the main light's direction, extra
// celestial bodies, a star field, cloud layers, and a 256-entry colour ramp per environment
// block giving every light, the fog and the clear colour for each moment of the day.

interface CelestialImage {
  file: string;
  alphaMode: string;
  hasAlpha: boolean;
}
interface Celestial {
  shader: string;
  size: number;
  glowShader: string;
  glowSize: number;
  image: CelestialImage | null;
  glowImage: CelestialImage | null;
  yaw?: number;
  pitch?: number;
  pitchDirection?: number;
  cycleTime?: number;
}
export interface CloudLayer {
  file: string;
  size: number;
  speed: number;
}
export interface CubeFaces {
  faces: string[];
  size: number;
}
/** One row of the planet's environment table: an area (family) at one weather level. */
export interface SkyBlock {
  name: string;
  weatherIndex: number;
  gradientSky: string | null;
  cloudBottom: CloudLayer | null;
  cloudTop: CloudLayer | null;
  ramp: { rows: number; rgba: string } | null;
  shadows: boolean;
  fog: { enabled: boolean; min: number; max: number };
  dayEnvironment: CubeFaces | null;
  nightEnvironment: CubeFaces | null;
  windSpeedScale: number;
  /** The particle effect the row hangs on the camera (rain, a dust storm, snow), as the converter wrote it; absent in packs converted before. */
  cameraEffect?: { source: string; file: string | null; kind: WeatherKind; strength: number } | null;
  /** The row's ambient sounds, which the world plays as its beds, and its music, which nothing plays yet. */
  sounds?: { day: (string | null)[]; night: (string | null)[]; music: Record<'first' | 'sunrise' | 'sunset', string | null> };
}

/** A block and its share of this frame's sky. */
export interface SkyMixEntry {
  block: SkyBlock;
  weight: number;
}
export interface SkyData {
  planet: string;
  dayNightSplit: number;
  sunElevationDegrees: number;
  sun: Celestial | null;
  supplementalSun: (Celestial & { yaw: number; pitch: number }) | null;
  moon: Celestial | null;
  supplementalMoon: (Celestial & { yaw: number; pitch: number }) | null;
  celestials: Celestial[];
  /**
   * Pass 2, wave 4b (maker B): bodies a state of the server chose among (`GSCL`: Endor's Death Star in three stages), each its
   * picture as a celestial's with its stage; absent in packs converted before, empty where the environment has none. Drawn
   * on WebGPU under our sky at stage 1, or as the owner's saved file says (`heldBodies.ts`, `hangHeld`).
   */
  held?: SkyHeldEntry[];
  /**
   * The environment's distant appearances (Mustafar's four volcano plumes), as the converter reads them: each effect's path,
   * its place and turn in the file's own small frame, and since pass 2, wave 4b its converted effect (`file`).
   */
  distant?: { appearance: string; direction: number[]; orientation: number[]; infinite: boolean; flag: number; planet: boolean; file?: string | null }[];
  stars: { count: number; colors: { width: number; height: number; rgba: string } | null } | null;
  nightSky: { shader: string; image: CelestialImage | null } | null;
  skybox: { cube?: CubeFaces | null; sides?: Record<string, string | null> } | null;
  /** A space zone's own environment, from its terrain file (see tools/swg/space.mjs). */
  space?: SpaceEnvironment | null;
  blocks: SkyBlock[];
  /** How many weather levels the table has, and the effects any kind can be forced to (lightest first); absent in space and in packs converted before. */
  weather?: { levels: number; effects: Record<ForcedKind, (string | null)[]> } | null;
}

/** A parallel light of a space zone: colours as the client stores them, and the frame it shines down. */
interface SpaceLight {
  shadows: boolean;
  diffuse: number[];
  specular: number[];
  yaw: number;
  pitch: number;
  roll: number;
}
interface SpaceEnvironment {
  clear: number[] | null;
  ambient: number[] | null;
  lights: SpaceLight[];
  dust: { count: number; radius: number } | null;
  celestials: { shader: string; size: number; yaw: number; pitch: number; roll: number; image: CelestialImage | null }[];
  environmentMap: CubeFaces | null;
}

/** What the sky decides for the rest of the scene at one moment. */
export interface SkyLighting {
  ambient: THREE.Color;
  /** Scale from the ambient row's alpha, as the client stores every light scale. */
  ambientScale: number;
  /** The client's shadow colour for this hour (ramp row 7): what a shadowed surface tends to. */
  shadow: THREE.Color;
  main: THREE.Color;
  mainScale: number;
  fill: THREE.Color;
  fillScale: number;
  bounce: THREE.Color;
  bounceScale: number;
  fog: THREE.Color;
  fogDensity: number;
  clear: THREE.Color;
  sunMoonAlpha: number;
  starAlpha: number;
  isDay: boolean;
  /**
   * 0..1: how much the blocks in the mix want shadows (a clear row always does; a storm row as the table says), weighted. It says how
   * overcast a storm is, to the clouds, the discs and the stars; no shadow is faded by it.
   */
  shadowScale: number;
  /** The mix's wind speed scale (clouds drift by it; the weather tilts rain by it). */
  windSpeedScale: number;
  /**
   * The rows the leaf cards are lit by (`cardLight.ts`): the front, tangent and back of the client's ramp about the
   * sun's axis, the ambient, the two plain parallel lights and the shadow colour, at the rows `CARD_ROWS` names,
   * blended over the mix as every other colour here is, with their alpha scales. Fields of their own, so
   * `__debug.ambient(row)` goes on moving the hemisphere's rows without touching these.
   */
  card: CardSkyRows;
}

/** Colour ramp rows, in the order the client reads them. */
/**
 * Rows of the client's 256 x 10 colour ramp, indexed by time of day.
 *
 * Rows 0..7 are the names the engine's own light terms suggest. Row 0 (Ambient) is black at noon on
 * all but 4 of the 50 distinct ground ramps, but rows 3 (Fill) and 4 (Bounce) are not black
 * everywhere: row 3 is lit at noon on 14 of the 50, row 4 on 8 (all of Endor among them, measured),
 * and the client's leaf cards add both inside their light (`cardLight.ts`). Rows 8 and 9 carry
 * per-planet light colours (alpha ~164, the client's 4 * (a - 128) / 128 scale encoding), and row 8
 * is consistently the darker of the pair. Our converter's note names them the client's back and
 * tangent colours about the sun's axis (no source; row 9's hue follows the sun's rather than the
 * sky's on 39 of 50 ramps), which is how the leaf cards read them; everything else is lit by them as
 * a hemisphere term, 9 the sky above and 8 the ground bounce below. `__debug.ambient(row)` switches
 * the hemisphere's rows to compare.
 */
const enum Row {
  Ambient = 0,
  MainDiffuse = 1,
  MainSpecular = 2,
  Fill = 3,
  Bounce = 4,
  Clear = 5,
  Fog = 6,
  /** The client's own shadow colour for this hour: dark and tinted, never black. */
  Shadow = 7,
  /** Light bounced off the ground; the darker half of the hemisphere. */
  GroundBounce = 8,
  /** Light from the sky; the ambient that keeps shadowed surfaces readable. */
  SkyAmbient = 9,
}
/** The client's light scale constant: main, fill and bounce scales are 4 * (alpha - 128) / 128. */
const LIGHT_SCALE = 4;
/** Radius the sky bodies are drawn at (inside the camera's far plane, beyond any terrain). */
const SKY_RADIUS = 3500;
/** The client draws celestial quads 3 m in front of the camera, so a quad's size is a half-width at that distance. */
const CELESTIAL_DISTANCE = 3;
/** The client's far plane, which sets where between the block's minimum and maximum fog density it sits. */
const CLIENT_FAR_PLANE = 1024;
/**
 * The client draws each cloud layer as a sheet 10 m above the camera in its sky pass, so a
 * layer's shader size is metres per repeat at that height. Here the sheets sit at real
 * altitudes so they can be flown through, with the repeat and drift scaled to look the same.
 */
const CLIENT_CLOUD_HEIGHT = 10;
const CLOUD_ALTITUDES = [1500, 2300];
const CLOUD_EXTENT = 24000;
const CLOUD_FADE = [5500, 8600];
/** Clouds a touch smaller than the straight scaling gives, and a floor on how slowly they drift (repeats per second). */
const CLOUD_SIZE_TRIM = 0.7;
const CLOUD_MIN_DRIFT = 1 / 240;

/**
 * One frame of a sheet's drift under the wind aloft (`SwgSky.sheetWind`, the volumetrics' wave 7a) into its scroll `s`: the
 * altitude's speed (`aloft[0]` the lower sheet's, slot 0, `aloft[1]` the upper's) over the sheet's repeat in metres
 * (`size · altitude / 10 · 0.7`, what the shader is handed), repeats a second toward the heading, the upper sheet's turned
 * by `aloft[2]` radians the way a heading turns, and with no floor, so a held nought stands the sheet still. Pure, so the
 * hold's test runs this very arithmetic.
 */
export function driftAloft(s: { x: number; y: number }, aloft: ArrayLike<number>, slot: number, heading: number, size: number, altitude: number, dt: number): void {
  const repeat = size * (altitude / CLIENT_CLOUD_HEIGHT) * CLOUD_SIZE_TRIM;
  const v = slot === 0 ? aloft[0] : aloft[1];
  driftScroll(s, slot === 0 ? heading : heading + aloft[2], v / repeat, dt);
}
/** Seconds in the client's day, which its celestial cycle times count in. */
const CLIENT_DAY_SECONDS = 86400;

/**
 * One image of a deck as the sky groups it (`SwgSky.cloudImages`, the volumetrics' seventh wave): a class with its
 * numbers given at the start, since the feed writes it every frame and a class keeps its doubles in place.
 */
export class SkyCloudImage {
  /** The picture's file as the row names it, or null with no image at this place of the pair. */
  file: string | null = null;
  /** The summed mix weight of the rows naming it. */
  weight = 0.5;
  /** The row's own size and speed, and the repeat the sheets draw it at, metres. */
  size = 0.5;
  speed = 0.5;
  repeat = 0.5;
  /** The loaded picture, or null while it loads (never the white stand-in a sheet binds meanwhile). */
  texture: THREE.Texture | null = null;
  /** The sky's own scroll for it, in repeats, and whether the sky has one yet. */
  scrollX = 0.5;
  scrollY = 0.5;
  scrolled = false;
  constructor() {
    this.weight = 0;
  }
}
/** A deck's two heaviest images, kept by the caller. */
export interface SkyCloudImages {
  readonly images: readonly [SkyCloudImage, SkyCloudImage];
}
export function newSkyCloudImages(): SkyCloudImages {
  return { images: [new SkyCloudImage(), new SkyCloudImage()] };
}

const CLOUD_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const CLOUD_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uRepeat;
  uniform vec2 uScroll;
  uniform vec3 uCamera;
  uniform vec2 uFade;
  varying vec3 vWorld;
  void main() {
    vec2 uv = vWorld.xz / uRepeat + uScroll;
    vec4 c = texture2D(uMap, uv);
    float dist = distance(vWorld.xz, uCamera.xz);
    float a = c.a * uOpacity * (1.0 - smoothstep(uFade.x, uFade.y, dist));
    gl_FragColor = vec4(c.rgb * uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const DOME_FRAG = /* glsl */ `
  uniform sampler2D uGradient;
  uniform sampler2D uGradient2;
  uniform float uTime;
  uniform float uHasGradient;
  uniform float uHasGradient2;
  uniform float uGradientMix;
  uniform vec3 uClear;
  uniform vec3 uHorizonFog;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float up = clamp(d.y, 0.0, 0.999);
    // Two gradients at most, crossfaded as the weather or the area changes; none is the ramp's clear colour.
    ${DOME_COLOUR_GLSL}
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const tmpVec = new THREE.Vector3();
const tmpVec2 = new THREE.Vector3();
/** Scratch for reading a ramp byte triple as a linear colour. */
const tmpRampColor = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
/**
 * What a sampler holds while its texture is not there (a gradient or a cloud image still loading):
 * never null, so a program's sampler bindings never change. Shared by every sky and never disposed.
 */
const WHITE_TEX = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
})();
/** A block for a sky whose table has none. */
const EMPTY_BLOCK: SkyBlock = { name: '_default', weatherIndex: 0, gradientSky: null, cloudBottom: null, cloudTop: null, ramp: null, shadows: true, fog: { enabled: false, min: 0, max: 0 }, dayEnvironment: null, nightEnvironment: null, windSpeedScale: 1 };
/** What a texture is for, which decides how it wraps. */
type TextureUse = 'gradient' | 'cloud' | 'plain';
/**
 * The procedural dome's sun, as the lens flare sees it (world.ts's dome shader): its disc edge runs
 * from about 2.3 to 4 degrees and its glow, pow(c, 32), halves at about 12. Angular radii, radians.
 */
const PROCEDURAL_DISC = 0.06;
const PROCEDURAL_GLOW = 0.2;

/**
 * A drawn piece of a sky body: over a planet a quad riding the light's direction, turned each frame
 * to face the camera upright to the horizon (skyBodies.ts; it was a THREE.Sprite, which spun against
 * the sky as the view turned); in space a quad turned once, where a sprite rolled the star's spikes
 * with the camera while the sky stayed put. Both carry a material with an opacity, which is all the
 * lens flare reads.
 */
type SkyPiece = THREE.Object3D & { readonly material: { opacity: number } };
/** A space zone's star, drawn as a quad turned once to face the camera. */
type StarQuad = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

/** A glowing body the lens flare follows: its sprites, as place() (or, in space, the constructor) left them. */
interface FlareBody {
  /** The glow and disc sprites of a sun, or every piece of a star group. */
  readonly sprites: readonly SkyPiece[];
  readonly discRadius: number;
  readonly glowRadius: number;
  readonly weight: number;
  readonly star: boolean;
  /** Fixed tint (space stars); null: this frame's main light colour. */
  readonly color: THREE.Color | null;
  /** The moon slot carrying a sun (Mustafar): a night sun. */
  readonly night: boolean;
  /** A space star group whose direction lies inside a planet's disc (setSpaceOccluders): never flares. */
  occluded: boolean;
  /** Which of the suns it is in a zone in true orbit (`orbitSuns`), whose bodies pass before it: absent everywhere else. */
  readonly sun?: number;
}

/** A star of a zone as the lens flare has it, by its pictures. */
const starFlare = (g: SunStarGroup, sprites: FlareBody['sprites'], color: FlareBody['color']): FlareBody => ({
  sprites, discRadius: angularRadius(Math.max(g.discSize, g.glowSize), STAR_DISC_FILL), glowRadius: angularRadius(g.glowSize, STAR_GLOW_FILL), weight: g.weight, star: true, color, night: false, occluded: false,
});

/** What a zone in true orbit turns its sky by (`src/space/zoneFrame.ts`), every array its own and written by it each frame. */
export interface OrbitSky {
  /** How many suns light it, and the way to each. */
  readonly suns: number;
  readonly sun: Float64Array;
  /** How much of each sun's picture no body covers, 0 to 1. */
  readonly seen: Float64Array;
  /** How much of each sun's light comes through, r, g, b: it dims and reddens as the sun goes down through the air at a world's edge, as on the ships. */
  readonly through: Float64Array;
  /** The galaxy's frame in the zone's sky, nine numbers column after column. */
  readonly stars: Float64Array;
  /** Written here as the zone is hung: each sun's bright disc, from its middle to its edge, radians. */
  readonly sunRadius: Float64Array;
}

export class SwgSky {
  readonly group = new THREE.Group();
  /**
   * The flare's sky over a planet (`flareLights`' `skyDistance`): `SKY_RADIUS` as ever, and with the far ground's rings
   * drawn the horizon pass's own (`HorizonFollow.flareSky`: past the far ridges with `landHidesFlare`, else the sky's radius),
   * written by the world a frame. Begun as a fraction, so a fraction written later is written in place.
   */
  flareSkyDistance = 0.5;
  /** A scene holding only the dome, for filtering it into an environment map. */
  readonly domeScene = new THREE.Scene();
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly skybox: THREE.Object3D | null = null;
  private readonly sun: SkyBody[] = [];
  private readonly supplementalSun: SkyBody[] = [];
  private readonly moon: SkyBody[] = [];
  private readonly supplementalMoon: SkyBody[] = [];
  private readonly celestials: { sprites: SkyBody[]; data: Celestial }[] = [];
  /**
   * Pass 2, wave 4a (maker B): the moons and planets whose discs are cards of our own (WebGPU under our sky over a planet,
   * `src/sky/bodies/skyBody.ts` draws them once the air's tables exist); empty elsewhere, where every body is its flat picture.
   */
  private readonly cards: SkyBodyCard[] = [];
  /**
   * Pass 2, wave 5 (maker S): the star system this sky follows (`src/sky/system/skyMotion.ts`, set by the world through
   * `useMotion`), and SWG's own cards it places: each slot's or celestial's item in the motion, its sprites and their widths
   * at the system's size. A place the system does not name keeps SWG's rule; one it hides is hidden. Empty with no motion.
   */
  private motion: SkyMotion | null = null;
  // (the sky round's maker P) each card's place and its width per degree of the system's size (`own`: SWG's width over its
  // own square's), so `placeByMotion` sizes it by the body's distance each frame
  private readonly motionCards: { sprites: SkyBody[]; item: number; star: boolean; place: string; perTan: number }[] = [];
  /** What the lens flare follows: at most MAX_FLARE_SOURCES, index = flare slot, fixed for the life of the sky. */
  private readonly flareBodies: FlareBody[] = [];
  private readonly stars: THREE.Points | null = null;
  /** Cloud sheets live outside the camera-following group: their altitude is fixed in the world. */
  readonly cloudGroup = new THREE.Group();
  /**
   * Whether the flat sheets are drawn. False while the volumetric march is drawing the sky instead:
   * the march stands in the same slab the sheets hang in, so both at once is the cloud twice over.
   *
   * It hides the meshes and not the group, which is what keeps the lens flare dimming by cloud: the
   * sheets go on being weighed, drifted and faded every frame, `cloudLayers` still reports them, and
   * putting the setting back is one frame with nothing to rebuild.
   *
   * It writes through to the meshes rather than waiting for the next update, because the sky is
   * stepped before the frame is drawn: left to the update, a toggle would show one frame carrying
   * both skies at once.
   */
  get sheets(): boolean {
    return this.sheetsOn;
  }
  set sheets(on: boolean) {
    if (on === this.sheetsOn) return;
    this.sheetsOn = on;
    for (const c of this.clouds) c.mesh.visible = on && (c.mesh.material.uniforms.uOpacity.value as number) > 0.002;
  }
  private sheetsOn = true;
  /**
   * A fixed pool of four sheets, bottom 0, bottom 1, top 0, top 1: each altitude blends the two
   * heaviest cloud images of the blocks in the mix. `file` is the image a sheet shows this frame.
   * Every sheet is built at load with the same program, so a new image never makes a material.
   */
  private readonly clouds: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; slot: number; altitude: number; repeatAt: number; file: string | null }[] = [];
  /** A world's own multipliers on the sheets (`setSheets`): their heights, and their pictures' size (the decks' with them). */
  private sheetHeight = 1;
  private sheetScale = 1;

  /**
   * A world's sheets moved and sized (its locations file's world row, `sheetMultipliers`): each sheet stands at its own
   * altitude times `height`, and its picture repeats over the metres it did at its own altitude times `scale`, so moving a
   * sheet never resizes its picture. Both one is the sky as it always was, to the bit.
   */
  setSheets(height: number, scale: number): void {
    const h = height > 0 ? height : 1;
    const s = scale > 0 ? scale : 1;
    if (h === this.sheetHeight && s === this.sheetScale) return;
    this.sheetHeight = h;
    this.sheetScale = s;
    for (const c of this.clouds) {
      c.altitude = CLOUD_ALTITUDES[c.slot] * h;
      c.repeatAt = CLOUD_ALTITUDES[c.slot] * s;
      c.mesh.position.y = c.altitude;
    }
  }

  /** The sheets' multipliers in force (`setSheets`). */
  get sheetSizes(): { height: number; scale: number; altitudes: number[] } {
    return { height: this.sheetHeight, scale: this.sheetScale, altitudes: [CLOUD_ALTITUDES[0] * this.sheetHeight, CLOUD_ALTITUDES[1] * this.sheetHeight] };
  }
  /** Scroll of each cloud image, in texture repeats, integrated frame by frame and wrapped to [0, 1); `at` is the frame it last moved. */
  private readonly cloudScroll = new Map<string, { s: THREE.Vector2; at: number }>();
  /** Where the clouds drift toward (radians, 0 = +Z, turning toward +X). */
  private windHeading = 0;
  /** The weather's overcast, 0 to 1 (setOvercast). */
  private overcast = 0;
  private readonly ramps = new Map<SkyBlock, Uint8Array>();
  /** The table's weather-0 row (or first row): the sky before anyone sets a mix. */
  private readonly defaultBlock: SkyBlock;
  /** The blocks to blend this frame: `mixCount` of `MIX_ROWS` kept entries, weights summing to 1. */
  private readonly mix: SkyMixEntry[] = [];
  private mixCount = 1;
  /** Blocks of the table grouped by family name, lower-cased, in table order. */
  readonly families = new Map<string, SkyBlock[]>();
  /** Loads in flight by file, and files that failed (never asked for again). */
  private readonly textureLoads = new Map<string, Promise<void>>();
  private readonly failedTextures: Set<string>;
  /** Uploads a texture as it arrives, when the weather has handed one over. */
  private renderer: THREE.WebGLRenderer | null = null;
  private disposed = false;
  /** Frames drawn, so a cloud image shown at both altitudes drifts once a frame. */
  private frameNo = 0;
  /** Kept scratch for grouping the mix by gradient and by cloud image: no more groups than rows. */
  private readonly groupFiles: (string | null)[] = new Array(MIX_ROWS).fill(null);
  private readonly groupWeights = new Float32Array(MIX_ROWS);
  private readonly groupLayers: (CloudLayer | null)[] = new Array(MIX_ROWS).fill(null);
  private readonly groupLayerWeights = new Float32Array(MIX_ROWS);
  /** The heaviest two groups (heaviestTwo's kept output). */
  private readonly topTwo = new Int32Array(2);
  private readonly cloudOrder = [0, 1, 2, 3];
  private time = 0;
  /**
   * In space, the direction the main light comes from, fixed: the day cycle follows it instead of
   * the sun's arc. It is the star our own rule picks (src/space/suns.ts), not the zone file's first
   * light, which in most zones points at empty sky. The world holds this very vector as
   * `DayCycle.fixed`, so `setSunRule` writes into it rather than making a new one.
   */
  readonly spaceLightDir: THREE.Vector3 | null = null;
  /** A space zone's stars, each turned once at build time; the group never turns, so they never roll with the camera. */
  private readonly starQuads: { data: SpaceEnvironment['celestials'][number]; quad: StarQuad }[] = [];
  /** What this zone's sky turns by where it hangs in true orbit, and the star pictures its suns are drawn by (`orbitSuns`); null elsewhere. */
  private orbit: OrbitSky | null = null;
  private readonly orbitStars: { readonly quad: StarQuad; readonly at: number; readonly roll: { readonly s: number; readonly c: number } }[] = [];
  /** Which star is the sun here, by which rule, with its companion: null over a planet. Assigned by applySunPick(). */
  private sunPick: SunPick | null = null;
  private sunRule: SunRule = 'glow';
  /** The planets' discs the world last handed over (setSpaceOccluders), kept so a new sun pick can be judged against them again. */
  private spaceDiscs: readonly { readonly dir: THREE.Vector3; readonly cos: number }[] = [];
  /** How many bodies of the environment file this sky left unbuilt (a space zone's ground-sky placeholder). */
  private envBodiesLeftOut = 0;
  /** How many of those were ever on the screen: the sun and the moons among them were already placed at no opacity. */
  private envPicturesGone = 0;
  /** Space dust: points fixed in the world within a radius of the camera, wrapped round as it moves, so speed can be seen against nothing. */
  private readonly dust: { points: THREE.Points; radius: number; last: THREE.Vector3 | null } | null = null;
  readonly lighting: SkyLighting = {
    ambient: new THREE.Color(0.3, 0.3, 0.3),
    ambientScale: 1,
    shadow: new THREE.Color(0, 0, 0),
    main: new THREE.Color(1, 1, 1),
    mainScale: 1,
    fill: new THREE.Color(0, 0, 0),
    fillScale: 1,
    bounce: new THREE.Color(0, 0, 0),
    bounceScale: 1,
    fog: new THREE.Color(0.5, 0.5, 0.5),
    fogDensity: 0,
    clear: new THREE.Color(0.5, 0.5, 0.6),
    sunMoonAlpha: 1,
    starAlpha: 1,
    isDay: true,
    shadowScale: 1,
    windSpeedScale: 1,
    card: {
      front: new THREE.Color(1, 1, 1),
      tangent: new THREE.Color(0.5, 0.5, 0.5),
      back: new THREE.Color(0.1, 0.1, 0.1),
      ambient: new THREE.Color(0, 0, 0),
      fill: new THREE.Color(0, 0, 0),
      bounce: new THREE.Color(0, 0, 0),
      shadow: new THREE.Color(0, 0, 0),
      frontScale: 1,
      tangentScale: 1,
      backScale: 1,
      ambientScale: 1,
      fillScale: 1,
      bounceScale: 1,
      shadowAlpha: 0,
    },
  };
  /** The cube map faces (already in this engine's handedness) the heaviest block names for reflections, by day and night; rewritten every frame. */
  readonly environment: { day: CubeFaces | null; night: CubeFaces | null };

  /** Whether the heaviest block's gradient is up (a skybox planet, or one still loading, draws the clear colour). */
  get hasGradient(): boolean {
    const f = this.heaviest.gradientSky;
    return !!f && this.textures.has(f);
  }

  /**
   * Whether the sun's pictures are shown (pass 2, wave 1): always but under our sky on WebGPU over a planet, where the air
   * draws each star as a disc (`airSky.ts`) and the pictures are retired. Fixed for the sky's life (the Sky row is read at load).
   */
  private readonly sunPictures: boolean;

  private constructor(
    readonly data: SkyData,
    private readonly textures: Map<string, THREE.Texture>,
    private readonly pack: AssetPack,
    failed: Set<string>,
  ) {
    this.sunPictures = !(GPU.webgpu && skyOurs() && !data.space);
    this.failedTextures = failed;
    this.flareSkyDistance = SKY_RADIUS;
    this.defaultBlock = data.blocks.find((b) => b.weatherIndex === 0) ?? data.blocks[0] ?? EMPTY_BLOCK;
    for (let i = 0; i < MIX_ROWS; i++) this.mix.push({ block: this.defaultBlock, weight: i === 0 ? 1 : 0 });
    this.mixWeights[0] = 1;
    for (const b of data.blocks) {
      const key = b.name.toLowerCase();
      const list = this.families.get(key);
      if (list) list.push(b);
      else this.families.set(key, [b]);
    }
    this.environment = { day: this.defaultBlock.dayEnvironment, night: this.defaultBlock.nightEnvironment };
    // What load() fetched for the default block wraps as its use asks.
    const gradient = this.defaultBlock.gradientSky ? textures.get(this.defaultBlock.gradientSky) ?? null : null;
    if (gradient) SwgSky.applyUse(gradient, 'gradient');
    for (const layer of [this.defaultBlock.cloudBottom, this.defaultBlock.cloudTop]) {
      const t = layer?.file ? textures.get(layer.file) : undefined;
      if (t) SwgSky.applyUse(t, 'cloud');
    }

    // The dome: the gradient sky, or the ramp's clear colour when the planet has a skybox instead.
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_RADIUS * 1.6, 48, 24),
      new THREE.ShaderMaterial({
        vertexShader: DOME_VERT,
        fragmentShader: DOME_FRAG,
        uniforms: {
          uGradient: { value: gradient ?? WHITE_TEX },
          uGradient2: { value: WHITE_TEX },
          uTime: { value: 0 },
          uHasGradient: { value: gradient ? 1 : 0 },
          uHasGradient2: { value: 0 },
          uGradientMix: { value: 0 },
          uClear: { value: new THREE.Color(0.5, 0.5, 0.6) },
          uHorizonFog: { value: new THREE.Color(0.5, 0.5, 0.5) },
        },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    // On WebGPU (the GPU port's step 3) the dome's program is a stand-in: its horizon colour up to its clear colour by the
    // view's elevation, both read live from the very colours the hour writes (`src/core/gpu/standIns.ts`).
    if (GPU.webgpu) {
      const du = this.dome.material.uniforms;
      // Pass 2, wave 1: under our sky (the Sky row, read at load) over a planet the dome's stand-in is the air's sky view and the
      // world's sun discs (`src/sky/air/airSky.ts`), named only once the air's tables are made (`airReady`): until then the dome
      // is a program three cannot draw and has no stand-in for, which the fallback steps over unbuilt, so a frame drawn behind
      // the loading screen before the air is made cannot build the dome without it. A space zone keeps its stand-in.
      if (!(skyOurs() && !data.space)) this.dome.material.userData.gpuStandIn = () => GPU.rt!.standIns.sky(du.uHorizonFog.value as THREE.Color, du.uClear.value as THREE.Color);
    }
    this.group.add(this.dome);
    this.domeScene.add(new THREE.Mesh(this.dome.geometry, this.dome.material));
    // The reflections' capture draws this scene: our sky's discs are spread and capped in it (`airSky.ts`), and on WebGPU it
    // holds the capture's own copies of the bodies and the skybox too (pass 2, wave 2, `captureSources`); nothing reads it on WebGL.
    this.domeScene.userData.swgSkyCapture = true;

    // A six-sided skybox: the client's quads, mirrored in X like every converted mesh.
    if (data.skybox?.sides) {
      const sides = data.skybox.sides;
      const order: [string, number[][]][] = [
        ['front', [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]]],
        ['right', [[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1]]],
        ['back', [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1]]],
        ['left', [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1]]],
        ['top', [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]],
        ['bottom', [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]]],
      ];
      const box = new THREE.Group();
      for (const [side, quad] of order) {
        const file = sides[side];
        const tex = file ? textures.get(file) : null;
        if (!tex) continue;
        const g = new THREE.BufferGeometry();
        const pos: number[] = [];
        const uv: number[] = [];
        const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
        for (let i = 0; i < 4; i++) {
          pos.push(-quad[i][0] * SKY_RADIUS * 1.5, quad[i][1] * SKY_RADIUS * 1.5, quad[i][2] * SKY_RADIUS * 1.5);
          uv.push(uvs[i][0], uvs[i][1]);
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false }));
        m.renderOrder = -9;
        m.frustumCulled = false;
        box.add(m);
      }
      this.skybox = box;
      this.group.add(box);
    }

    // A cube-map skybox (a space zone's nebula): the converter wrote its six faces in the game's
    // order (+X -X +Y -Y +Z -Z), already mirrored for the game's X axis, drawn on the same box.
    if (data.skybox?.cube?.faces?.length === 6) {
      const faces = data.skybox.cube.faces;
      const quads: number[][][] = [
        [[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1]], // +X
        [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1]], // -X
        [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], // +Y
        [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]], // -Y
        [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]], // +Z
        [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1]], // -Z
      ];
      const box = new THREE.Group();
      faces.forEach((file, i) => {
        const tex = textures.get(file);
        if (!tex) return;
        const g = new THREE.BufferGeometry();
        const pos: number[] = [];
        const uv: number[] = [];
        const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
        for (let k = 0; k < 4; k++) {
          pos.push(quads[i][k][0] * SKY_RADIUS * 1.5, quads[i][k][1] * SKY_RADIUS * 1.5, quads[i][k][2] * SKY_RADIUS * 1.5);
          uv.push(uvs[k][0], uvs[k][1]);
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false }));
        m.renderOrder = -9;
        m.frustumCulled = false;
        box.add(m);
      });
      this.skybox = box;
      this.group.add(box);
    }

    // A planet's own sky bodies, riding the light's direction: quads facing the camera and upright to
    // the horizon (skyBodies.ts), where they were sprites, which spun against the sky as the view turned.
    // (A space zone's stars are quads too, turned once: they never move.)
    const sprite = (image: CelestialImage | null, size: number, additive: boolean): SkyBody | null => {
      const tex = image ? textures.get(image.file) : null;
      if (!tex || size <= 0) return null;
      const s = makeSkyBody(tex, (2 * size * SKY_RADIUS) / CELESTIAL_DISTANCE, additive);
      s.renderOrder = -5;
      this.group.add(s);
      return s;
    };
    const body = (c: Celestial | null): SkyBody[] => {
      if (!c) return [];
      const out: SkyBody[] = [];
      // The glow sits behind the body, blended additively; the body itself keeps its own alpha.
      const glow = sprite(c.glowImage, c.glowSize, true);
      if (glow) out.push(glow);
      const disc = sprite(c.image, c.size, c.image?.alphaMode === 'BLEND' ? false : true);
      if (disc) out.push(disc);
      return out;
    };
    // Over a planet, the environment file's own bodies. In space they are left unbuilt: every space
    // zone's environment file is the same 348-byte ground sky, a sun, two moons and two planet
    // pictures copied into 23 files byte for byte (the later Kashyyyk orbit has none at all), and
    // a sprite among them hung a moon and a red planet in every orbit that rolled with the camera.
    // Nothing is placed and nothing is compiled; `describe().envBodiesLeftOut` counts what was left.
    const env = environmentBodies(!!data.space, [data.sun, data.supplementalSun, data.moon, data.supplementalMoon, ...data.celestials]);
    this.envBodiesLeftOut = env.leftOut;
    // Of those, only the extra celestials were ever seen: the sun and the two moons were placed at
    // no opacity at all in space, so what leaves the screen here is the pictures among them.
    this.envPicturesGone = data.space ? data.celestials.length : 0;
    if (env.build) {
      this.sun.push(...body(data.sun));
      this.supplementalSun.push(...body(data.supplementalSun));
      this.moon.push(...body(data.moon));
      this.supplementalMoon.push(...body(data.supplementalMoon));
      for (const c of data.celestials) this.celestials.push({ sprites: body(c), data: c });
      // Pass 2, wave 4a (maker B): under our sky on WebGPU over a planet each moon's and planet's disc becomes a card of our
      // own (`src/sky/bodies/`): lit by the star at its physical light and seen through the world's air, so by day it is pale
      // against the blue. Its material is one three cannot draw until the air's tables exist and `skyBody.ts` names its
      // stand-in, so nothing of it is built behind the screen before then. A sun picture or a ship keeps its flat picture.
      if (GPU.webgpu && skyOurs() && !data.space) {
        const card = (c: Celestial | null, sprites: SkyBody[], slot: SkyBodyCard['slot']): void => {
          const file = c?.image?.file;
          const map = file ? textures.get(file) : undefined;
          if (!c || !file || !map) return;
          const air = bodyOfPicture(file);
          const disc = sprites.find((s) => s.material.map === map);
          if (air.kind === 'none' || !disc) return;
          const glow = sprites.find((s) => s !== disc) ?? null;
          const flat = disc.material;
          (disc as THREE.Mesh).material = bodyCardMaterial(map, 'painted');
          flat.dispose();
          this.cards.push({ disc, glow, file, map, air, slot });
        };
        card(data.moon, this.moon, 'moon');
        card(data.supplementalMoon, this.supplementalMoon, 'moon2');
        for (const c of this.celestials) card(c.data, c.sprites, 'celestial');
      }
    }

    // The lens flare's sources over a planet: every sun-shaded body with a glow whose two sprites
    // both loaded (not Yavin 4's gas giant, not a moon; Mustafar's moon slot is a second sun), the
    // heaviest glow first, each in a slot it keeps for the life of the sky.
    if (!data.space) {
      const slots: [Celestial | null, SkyBody[], boolean][] = [
        [data.sun, this.sun, false],
        [data.supplementalSun, this.supplementalSun, false],
        [data.moon, this.moon, true],
        [data.supplementalMoon, this.supplementalMoon, true],
      ];
      let glowMax = 0;
      for (const [c] of slots) if (c && isFlareBody(c)) glowMax = Math.max(glowMax, c.glowSize);
      for (const [c, sprites, night] of slots) {
        if (!c || !isFlareBody(c) || sprites.length < 2) continue;
        this.flareBodies.push({ sprites, discRadius: angularRadius(c.size, DISC_FILL), glowRadius: angularRadius(c.glowSize, GLOW_FILL), weight: c.glowSize / glowMax, star: false, color: null, night, occluded: false });
      }
      // Stable: sun, second sun, moon slot, second moon slot among equals.
      this.flareBodies.sort((a, b) => b.weight - a.weight);
      if (this.flareBodies.length > MAX_FLARE_SOURCES) this.flareBodies.length = MAX_FLARE_SOURCES;
    }

    // A space zone: its stars, the star among them that lights it, and the dust that drifts past.
    const space = data.space;
    if (space) {
      // A star hangs where the zone's terrain file turns it, for good, so it is drawn as a quad
      // turned once here rather than as a THREE.Sprite: a sprite is always upright on the screen,
      // which rolled every star's spikes with the camera while the sky itself stayed put. The group
      // follows the camera's place and never turns, so a quad facing the group's origin faces the
      // camera exactly, for nothing per frame, and keeps the file's roll in the sky.
      for (const c of space.celestials) {
        const tex = c.image ? textures.get(c.image.file) : null;
        if (!tex || c.size <= 0) continue;
        const additive = c.image?.alphaMode !== 'BLEND';
        // As the sprites blended: additive for a glow, source alpha for a blended disc. Three turns
        // blending off only for Normal on a material that is not transparent, so an alpha image
        // blends through the same factors as Custom, and the quad stays in the opaque list -- drawn
        // before the planets (renderOrder -4), which therefore cover the stars behind them.
        const mat = additive
          ? new THREE.MeshBasicMaterial({ map: tex, transparent: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
          : new THREE.MeshBasicMaterial({ map: tex, transparent: false, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
        // A star is unlit: kept out of the shadow cascades, whose defines are part of a program's key.
        mat.userData.unlit = true;
        // (the planet viewer's fix of 5 Dec) drawn at infinity (`markSkyBehind`): on WebGPU under our sky a blended draw not so
        // marked sends its light into the see-through layer, which is added over every body after the scene, so a star shone
        // through a planet's card; marked, its light goes into the colour, which the planets drawn after it cover.
        markSkyBehind(mat);
        const width = (2 * c.size * SKY_RADIUS) / CELESTIAL_DISTANCE;
        const quad: StarQuad = new THREE.Mesh(new THREE.PlaneGeometry(width, width), mat);
        // Where it hangs and how it stands, both from src/space/suns.ts, so the star, the light it
        // may become and the test all read one piece of arithmetic. (`sunDirection` is the same
        // yaw-then-pitch convention as `SwgSky.direction` above.)
        const dir = sunDirection(c.yaw, c.pitch);
        quad.position.set(dir.x, dir.y, dir.z).multiplyScalar(SKY_RADIUS);
        const turn = starQuadTurn(dir, c.roll);
        quad.quaternion.set(turn[0], turn[1], turn[2], turn[3]);
        quad.renderOrder = -5;
        this.group.add(quad);
        this.starQuads.push({ data: c, quad });
      }
      // Which star is this zone's sun is ours to decide (src/space/suns.ts): it sets the main
      // light's direction and the flare's sources together, so they can never disagree.
      this.spaceLightDir = new THREE.Vector3(0, 0, -1);
      this.applySunPick();
      if (space.dust && space.dust.count > 0) {
        const n = Math.min(space.dust.count, 4000);
        const r = Math.max(8, space.dust.radius);
        const pos = new Float32Array(n * 3);
        for (let i = 0; i < n * 3; i++) pos[i] = (Math.random() * 2 - 1) * r;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        // A soft round mote, drawn from a small canvas: a bare point is a hard square.
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
          grad.addColorStop(0, 'rgba(255,255,255,1)');
          grad.addColorStop(0.4, 'rgba(255,255,255,0.5)');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 32, 32);
        }
        const mote = new THREE.CanvasTexture(canvas);
        const mat = new THREE.PointsMaterial({ color: 0xc8d4e6, map: mote, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
        const points = new THREE.Points(g, mat);
        points.frustumCulled = false;
        points.renderOrder = 5;
        this.group.add(points);
        this.dust = { points, radius: r, last: null };
      }
    }

    // Stars: the client scatters `count` points and colours them from a small ramp image (more of them in space, where they are the view).
    // Pass 2, wave 3 (maker A): under our sky on WebGPU over a planet the night sky draws each system's own stars as cards
    // (`src/sky/night/`), so these are not made; WebGL, SWG's sky and space keep them.
    if (data.stars && data.stars.count > 0 && !(GPU.webgpu && skyOurs() && !space)) {
      const n = Math.min(data.stars.count, space ? 30000 : 6000);
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const palette = data.stars.colors ? Uint8Array.from(atob(data.stars.colors.rgba), (ch) => ch.charCodeAt(0)) : null;
      let seed = 1234567;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < n; i++) {
        // Over a planet the stars stay above the horizon; in space they are all around.
        const y = space ? rnd() * 2 - 1 : rnd() * 0.98 + 0.02;
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(1 - y * y);
        pos[i * 3] = Math.cos(a) * r * SKY_RADIUS * 1.2;
        pos[i * 3 + 1] = y * SKY_RADIUS * 1.2;
        pos[i * 3 + 2] = Math.sin(a) * r * SKY_RADIUS * 1.2;
        let cr = 1;
        let cg = 1;
        let cb = 1;
        if (palette && palette.length >= 4) {
          const k = Math.floor(rnd() * (palette.length / 4)) * 4;
          cr = palette[k] / 255;
          cg = palette[k + 1] / 255;
          cb = palette[k + 2] / 255;
        }
        const bright = 0.5 + rnd() * 0.5;
        col[i * 3] = cr * bright;
        col[i * 3 + 1] = cg * bright;
        col[i * 3 + 2] = cb * bright;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      // In space the field is drawn in the opaque list (additive all the same), before the planets, which cover it.
      const mat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: !space, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
      // (the planet viewer's fix of 5 Dec) in space, drawn at infinity (`markSkyBehind`): on WebGPU under our sky an added draw
      // not so marked sends its light into the see-through layer, which is added over every body after the scene, so the field
      // shone through every planet's dark side; marked, its light goes into the colour, which the planets drawn after it cover.
      if (space) markSkyBehind(mat);
      this.stars = new THREE.Points(g, mat);
      this.stars.renderOrder = -6;
      this.stars.frustumCulled = false;
      this.group.add(this.stars);
    }

    // Cloud layers: wide sheets at fixed altitudes, fading out long before their edges. Four of
    // them, two at each altitude, whatever the table holds: which image each shows, and how
    // strongly, is the mix's business frame by frame (update), so none is ever made later.
    const cloud = (slot: number) => {
      const altitude = CLOUD_ALTITUDES[slot];
      const mat = new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        uniforms: {
          uMap: { value: WHITE_TEX },
          uColor: { value: new THREE.Color(1, 1, 1) },
          uOpacity: { value: 0 },
          uRepeat: { value: 1000 },
          uScroll: { value: new THREE.Vector2() },
          uCamera: { value: new THREE.Vector3() },
          uFade: { value: new THREE.Vector2(CLOUD_FADE[0], CLOUD_FADE[1]) },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const geo = new THREE.PlaneGeometry(CLOUD_EXTENT, CLOUD_EXTENT, 1, 1).rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = altitude;
      mesh.renderOrder = -4;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.cloudGroup.add(mesh);
      this.clouds.push({ mesh, slot, altitude, repeatAt: altitude, file: null });
    };
    cloud(0);
    cloud(0);
    cloud(1);
    cloud(1);
  }

  /**
   * Our sky's dome named its stand-in (pass 2, wave 1, WebGPU under our sky over a planet): the air's sky view and the world's
   * sun discs once the air's tables are made (`airSky.ts` reads them as it builds), else today's stand-in. The world calls it
   * once, after the air is made behind the loading screen and before it builds the sky (`World.loadSky`). Nothing on WebGL.
   */
  airReady(): void {
    if (!GPU.webgpu || this.data.space || typeof this.dome.material.userData.gpuStandIn === 'function') return;
    const du = this.dome.material.uniforms;
    const planet = this.data.planet;
    this.dome.material.userData.gpuStandIn = () => GPU.rt!.standIns.airSky(planet, du.uHorizonFog.value as THREE.Color, du.uClear.value as THREE.Color);
  }

  /**
   * What the reflections' capture draws of this sky beside its dome (pass 2, wave 2, maker B: `src/sky/capture/skyCapture.ts`,
   * read on WebGPU alone): the sun's pictures, the moons and the other bodies as they are drawn today (each placed, faded or
   * hidden by `update` as ever, so under our sky the sun's pictures stay unseen there too), and the skybox where the sky has
   * one. Never the stars, the dust or a space zone's star quads.
   */
  captureSources(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [...this.sun, ...this.supplementalSun, ...this.moon, ...this.supplementalMoon];
    for (const c of this.celestials) out.push(...c.sprites);
    if (this.skybox) out.push(this.skybox);
    return out;
  }

  /** Pass 2, wave 4a (maker B): the moons and planets whose discs are cards of our own (empty on WebGL and under SWG's sky). */
  bodyCards(): readonly SkyBodyCard[] {
    return this.cards;
  }

  /**
   * Pass 2, wave 5 (maker S): follow a star system's motion (`src/sky/system/skyMotion.ts`), or none. Each of SWG's own cards
   * the system names (its sun and second sun, its moons, each celestial) is placed where the system puts it from here on,
   * widened or narrowed to the system's size (its glow with it), so the bodies' cards (`skyBody.ts`, which read a card's place
   * and width) follow; a place it hides is put away, whether a body of the system stands there or none does. Called once behind
   * the loading screen; nothing a frame calls.
   */
  useMotion(motion: SkyMotion | null): void {
    // Each card back to SWG's own width before another motion widens it.
    for (const c of this.motionCards) for (const s of c.sprites) s.scale.set(s.userData.swgWidth ?? s.scale.x, s.userData.swgWidth ?? s.scale.y, 1);
    this.motionCards.length = 0;
    this.motion = motion;
    if (!motion || this.data.space) return;
    const world = motion.world;
    const byPlace = new Map<string, number>();
    for (const it of motion.items) if (it.place && !byPlace.has(it.place)) byPlace.set(it.place, it.index);
    // (Skies of his own worlds) over a lent sky (a world of his under its own system, `SkyMotion.lent`) no place of the
    // lender's is the system's: its sun card stands for the caster, its second sun for the pair's other where the system has a
    // pair, and every other card of the lender (its moons, its celestials) stands down (`-1`: put away each frame).
    const lent = motion.lent !== null;
    const caster = motion.casterJ;
    const partner = caster >= 0 ? (motion.secondJ >= 0 && motion.secondJ !== caster ? motion.secondJ : motion.items.findIndex((it) => it.star && it.index !== caster && it.pairOf === caster)) : -1;
    const lentItem = (place: string): number => (place === `${world}:sun` ? caster : place === `${world}:sun2` ? partner : -1);
    const take = (sprites: SkyBody[], place: string, c: Celestial | null): void => {
      if (!sprites.length || !c) return;
      // (a place no body names keeps SWG's rule, unless the system hides it: `-1`, put away each frame)
      const j = lent ? lentItem(place) : byPlace.get(place) ?? (motion.hides.has(place) ? -1 : undefined);
      if (j === undefined) return;
      if (j < 0) {
        for (const s of sprites) {
          s.userData.swgWidth ??= s.scale.x;
          s.scale.set(1e-6, 1e-6, 1);
        }
        this.motionCards.push({ sprites, item: -1, star: false, place, perTan: 0 });
        return;
      }
      const it = motion.items[j];
      // A hidden or undrawn place stands at no width and no opacity; a drawn one at the system's size, its glow kept in step.
      const want = it.drawn ? (2 * SKY_RADIUS * Math.tan(((it.sizeDeg > 0 ? it.sizeDeg : 1) * Math.PI) / 360)) : 0;
      const own = (2 * c.size * SKY_RADIUS) / CELESTIAL_DISTANCE;
      const k = own > 0 ? want / own : 0;
      for (const s of sprites) {
        s.userData.swgWidth ??= s.scale.x;
        const w = (s.userData.swgWidth as number) * k;
        s.scale.set(w > 0 ? w : 1e-6, w > 0 ? w : 1e-6, 1);
      }
      this.motionCards.push({ sprites, item: it.drawn ? j : -1, star: it.star, place, perTan: own > 0 ? (2 * SKY_RADIUS) / own : 0 });
    };
    take(this.sun, `${world}:sun`, this.data.sun);
    take(this.supplementalSun, `${world}:sun2`, this.data.supplementalSun);
    take(this.moon, `${world}:moon`, this.data.moon);
    take(this.supplementalMoon, `${world}:moon2`, this.data.supplementalMoon);
    if (lent) {
      for (const c of this.celestials) take(c.sprites, `${world}:celestial`, c.data);
      return;
    }
    for (const it of motion.items) {
      if (it.slot !== 'celestial' || it.celestial < 0) continue;
      const c = this.celestials.find((x) => x.data === this.data.celestials[it.celestial]);
      if (c && it.place) take(c.sprites, it.place, c.data);
    }
    for (const p of motion.hides.values()) {
      if (p.slot !== 'celestial' || byPlace.has(p.id)) continue;
      const c = this.celestials.find((x) => x.data === this.data.celestials[p.index]);
      if (c) take(c.sprites, p.id, c.data);
    }
  }

  /**
   * (The sky round's maker P, A) SWG's own pictures at the places the applied system's bodies are drawn by their looks
   * (`lookWorld.ts`' `motionLookPlaces`) put away, whatever they are: a moon's card, a celestial, or a sun picture in a moon slot
   * (Mustafar's). Called behind the loading screen once the looks are planned; nothing a frame calls.
   */
  lookStands(places: ReadonlySet<string>): void {
    for (const c of this.motionCards) if (places.has(c.place)) c.item = -1;
  }

  /**
   * Pass 2, wave 5 (maker S): SWG's own cards the motion names or hides, placed where it puts them this frame (after SWG's rule has
   * placed them, so a place it does not name keeps that rule): a sun by its height and the storms (and only where SWG's sun
   * pictures are drawn at all), a moon or a celestial faded by the storms alone (the bodies' own light does the rest), an
   * undrawn or hidden one put away. Allocates nothing.
   */
  private placeByMotion(m: SkyMotion): void {
    const dir = m.dir;
    const clear = 1 - this.overcast;
    const v = tmpVec;
    for (let i = 0; i < this.motionCards.length; i++) {
      const c = this.motionCards[i];
      const j = c.item;
      let a = 0;
      // the nearer of two overlapping bodies drawn over the farther (`nearOrder`, the fixer of wave 5)
      const order = j >= 0 ? -5 + nearOrder(m.dist[j]) : -5;
      if (j >= 0) {
        v.x = dir[3 * j];
        v.y = dir[3 * j + 1];
        v.z = dir[3 * j + 2];
        a = clear;
        if (c.star) {
          const rise = v.y / 0.08;
          a = this.sunPictures ? clear * (rise < 0 ? 0 : rise > 1 ? 1 : rise) : 0;
        }
      } else {
        v.x = 0;
        v.y = -1;
        v.z = 0;
      }
      // (the sky round's maker P, C) a body's width by its true distance now (a star's as the system set it)
      const tw = j >= 0 && !c.star && c.perTan > 0 ? c.perTan * Math.tan((m.sizeNow[j] * Math.PI) / 360) : 0;
      // `place`, in place (a number handed to a call the compiler does not build in is a number made).
      const sprites = c.sprites;
      for (let k = 0; k < sprites.length; k++) {
        const s = sprites[k];
        if (tw > 0) {
          const w = (s.userData.swgWidth as number) * tw;
          s.scale.x = w;
          s.scale.y = w;
        }
        s.position.x = v.x * SKY_RADIUS;
        s.position.y = v.y * SKY_RADIUS;
        s.position.z = v.z * SKY_RADIUS;
        s.material.opacity = a;
        s.renderOrder = order;
        s.visible = a > 0.002 && v.y > -0.3;
        if (s.visible) turnSkyBody(v, s.quaternion);
      }
    }
  }

  /**
   * Pass 2, wave 4b (maker B): the bodies that hang still in this sky (`heldBodies.ts`'s plan: Endor's Death Star at stage 1 or
   * as the owner saved it), each a card of ours placed once where SWG's celestial numbers put it (its yaw and pitch, as the
   * extra celestials are, never turned by the clock), its size as theirs, its roll about the line to it, drawn Painted from
   * SWG's picture through the air (`skyBody.ts`, `held`). Called by the world behind the loading screen, before the bodies are
   * made and the sky is built, with each plan's picture loaded (`textures`, kept and let go with the sky). On WebGPU under our
   * sky over a planet alone; elsewhere nothing is hung. Answers what it hung.
   */
  hangHeld(plans: readonly HeldPlan[], textures: ReadonlyMap<string, THREE.Texture>): number {
    if (!GPU.webgpu || !skyOurs() || this.data.space || this.disposed) return 0;
    let hung = 0;
    for (const p of plans) {
      const map = textures.get(p.picture);
      if (!map || !(p.size > 0)) continue;
      this.textures.set(`held:${p.name}:${p.picture}`, map);
      const body = makeSkyBody(map, (2 * p.size * SKY_RADIUS) / CELESTIAL_DISTANCE, false);
      body.renderOrder = -5;
      body.name = `held body: ${p.name}`;
      const flat = body.material;
      (body as THREE.Mesh).material = bodyCardMaterial(map, 'painted');
      flat.dispose();
      const dir = SwgSky.direction(p.yawDeg, THREE.MathUtils.degToRad(p.pitchDeg), new THREE.Vector3());
      const quaternion = turnSkyBody(dir, new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(p.rollDeg)));
      body.position.copy(dir).multiplyScalar(SKY_RADIUS);
      body.quaternion.copy(quaternion);
      body.visible = false;
      this.group.add(body);
      this.cards.push({ disc: body, glow: null, file: p.picture, map, air: { kind: 'airless' }, slot: 'celestial', held: { name: p.name, picture: p.picture, light: p.light, rollRad: THREE.MathUtils.degToRad(p.rollDeg), distanceKm: p.distanceKm, dir, quaternion } });
      hung++;
    }
    return hung;
  }

  /** The dome's material and its draw order (pass 2, wave 2, maker B): the capture draws its own mesh of the dome first, as the sky does. */
  get domeDraw(): { material: THREE.Material; order: number } {
    return { material: this.dome.material, order: this.dome.renderOrder };
  }

  /** How a texture wraps for its use: a gradient's columns wrap with the day and its rows must not; clouds tile. */
  private static applyUse(t: THREE.Texture, use: TextureUse): void {
    if (use === 'gradient') {
      // Rows must not wrap, or the zenith would wrap round to the horizon colour.
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    } else if (use === 'cloud') t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }

  /** One of the sky's images, or null when it failed. */
  private static async fetchTexture(loader: THREE.TextureLoader, pack: AssetPack, file: string): Promise<THREE.Texture | null> {
    try {
      const t = await loader.loadAsync(pack.url(file));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    } catch {
      return null;
    }
  }

  private readonly loader = new THREE.TextureLoader();

  /** Fetch one image into the sky's set (once, however often asked); a failure is remembered and not asked for again. */
  private loadTexture(file: string, use: TextureUse): Promise<void> {
    if (this.textures.has(file) || this.failedTextures.has(file)) return Promise.resolve();
    let p = this.textureLoads.get(file);
    if (!p) {
      p = SwgSky.fetchTexture(this.loader, this.pack, file).then((t) => {
        this.textureLoads.delete(file);
        if (!t) {
          this.failedTextures.add(file);
          console.warn(`sky: ${file} failed to load`);
          return;
        }
        if (this.disposed) {
          t.dispose();
          return;
        }
        SwgSky.applyUse(t, use);
        // Uploaded now, so no frame that draws it pays for it.
        this.renderer?.initTexture(t);
        this.textures.set(file, t);
      });
      this.textureLoads.set(file, p);
    }
    return p;
  }

  /** Whether a block's gradient and cloud images are loaded or have failed (a block without them is always ready). */
  texturesReady(block: SkyBlock): boolean {
    const done = (f: string | null | undefined) => !f || this.textures.has(f) || this.failedTextures.has(f);
    return done(block.gradientSky) && done(block.cloudBottom?.file) && done(block.cloudTop?.file);
  }

  /** Load a block's gradient and clouds; resolves when each has loaded or failed. Each is uploaded as it arrives when a renderer is given. */
  ensureTextures(block: SkyBlock, renderer: THREE.WebGLRenderer | null): Promise<void> {
    if (renderer) this.renderer = renderer;
    const jobs: Promise<void>[] = [];
    if (block.gradientSky) jobs.push(this.loadTexture(block.gradientSky, 'gradient'));
    if (block.cloudBottom?.file) jobs.push(this.loadTexture(block.cloudBottom.file, 'cloud'));
    if (block.cloudTop?.file) jobs.push(this.loadTexture(block.cloudTop.file, 'cloud'));
    return Promise.all(jobs).then(() => undefined);
  }

  /** The blocks to blend this frame (count <= `MIX_ROWS`, weights summing to 1). Copies; allocates nothing. None at all keeps the default block. */
  setMix(blocks: readonly SkyBlock[], weights: ArrayLike<number>, count: number): void {
    const n = Math.min(MIX_ROWS, count);
    if (n <= 0) {
      this.mix[0].block = this.defaultBlock;
      this.mix[0].weight = 1;
      this.mixWeights[0] = 1;
      this.mixCount = 1;
      return;
    }
    for (let i = 0; i < n; i++) {
      this.mix[i].block = blocks[i];
      this.mix[i].weight = weights[i];
      this.mixWeights[i] = weights[i];
    }
    this.mixCount = n;
  }

  /**
   * The mix's weights as a kept typed array beside the entries (the volumetrics' wave 7a): the unified wind blends its
   * profile from them every frame, and an element read hands nothing across a call, where `mixWeight(i)` hands back a
   * number made at each call the compiler leaves out. Only the first `mixLength` mean anything.
   */
  readonly mixWeights = new Float64Array(MIX_ROWS);

  /**
   * This frame's mix, read-only, for anything that must follow the sky exactly rather than guess at
   * it: the ambience plays each blended row's own ambient sounds at the very weight the row's
   * clouds and gradient are drawn at, so a storm's bed rises with the storm and a walk over an area
   * boundary crossfades in sound as it does in sight. Three accessors rather than a list, so a
   * reader allocates nothing and nothing outside can hold or change a mix entry.
   */
  get mixLength(): number {
    return this.mixCount;
  }

  mixBlock(i: number): SkyBlock | null {
    return i >= 0 && i < this.mixCount ? this.mix[i].block : null;
  }

  mixWeight(i: number): number {
    return i >= 0 && i < this.mixCount ? this.mix[i].weight : 0;
  }

  /** Where the clouds drift toward (radians, 0 = +Z, turning toward +X). */
  setWind(heading: number): void {
    this.windHeading = heading;
  }

  /**
   * The sheets' wind in metres a second (the volumetrics' wave 7a, the design's §2.17), each altitude's speed or null:
   * while it holds numbers each sheet drifts at its altitude's speed (`bottom` for the lower, `top` for the upper, turned
   * from the heading by `veer` radians) over its repeat in metres, with no floor, so a held nought stands the sky still;
   * while it holds null the drift is today's line. The weather writes it every frame: a held speed's (with the master on
   * or off), the unified wind's aloft under its arm, null otherwise.
   */
  sheetWind(bottom: number | null, top: number | null, veer: number): void {
    if (bottom === null || top === null) {
      this.sheetAloftOn = false;
      return;
    }
    this.sheetAloft[0] = bottom;
    this.sheetAloft[1] = top;
    this.sheetAloft[2] = veer;
    this.sheetAloftOn = true;
  }

  /** What `sheetWind` holds (the console's, and the hold's test). */
  sheetWindNow(): { bottom: number | null; top: number | null; veer: number } {
    return this.sheetAloftOn ? { bottom: this.sheetAloft[0], top: this.sheetAloft[1], veer: this.sheetAloft[2] } : { bottom: null, top: null, veer: 0 };
  }
  /**
   * The wind aloft as `sheetWind` holds it: [bottom, top, veer] in a kept array, used while `sheetAloftOn`. The weather
   * writes it straight in every frame under the unified wind's arm (`sheetWind`'s numbers would each be made as they
   * crossed the call).
   */
  readonly sheetAloft = new Float64Array(3);
  sheetAloftOn = false;

  /**
   * How overcast the weather is (0 clear, 1 a full storm): the sun and moon fade out behind it. The
   * body's own alpha stays up until it meets the horizon, so without this a storm at noon still
   * showed a full sun, and the lens flare, which follows the sprite's opacity, with it.
   */
  setOvercast(overcast: number): void {
    this.overcast = THREE.MathUtils.clamp(overcast, 0, 1);
  }

  /** Forget every cloud image's drift. */
  resetClouds(): void {
    this.cloudScroll.clear();
  }

  /** The heaviest block now, for the console, the environment map and the water's peak. */
  get heaviest(): SkyBlock {
    let best = this.mix[0];
    for (let i = 1; i < this.mixCount; i++) if (this.mix[i].weight > best.weight) best = this.mix[i];
    return best.block;
  }

  /** Load the pack's sky, or null when it has none. */
  static async load(pack: AssetPack, mix?: (d: SkyData) => SkyData): Promise<SwgSky | null> {
    const bytes = await pack.bytes('sky.json');
    if (!bytes) return null;
    let data: SkyData;
    try {
      data = JSON.parse(new TextDecoder().decode(bytes)) as SkyData;
    } catch {
      return null;
    }
    // A world of yours' sky in parts (`skyParts.ts`), laid over the data before anything of it is made or loaded.
    if (mix) data = mix(data);
    const files = new Set<string>();
    const block = data.blocks.find((b) => b.weatherIndex === 0) ?? data.blocks[0];
    if (block?.gradientSky) files.add(block.gradientSky);
    if (block?.cloudBottom?.file) files.add(block.cloudBottom.file);
    if (block?.cloudTop?.file) files.add(block.cloudTop.file);
    for (const c of [data.sun, data.supplementalSun, data.moon, data.supplementalMoon, ...data.celestials]) {
      if (c?.image?.file) files.add(c.image.file);
      if (c?.glowImage?.file) files.add(c.glowImage.file);
    }
    for (const f of Object.values(data.skybox?.sides ?? {})) if (f) files.add(f);
    for (const c of data.space?.celestials ?? []) if (c.image?.file) files.add(c.image.file);
    for (const f of data.skybox?.cube?.faces ?? []) if (f) files.add(f);
    const loader = new THREE.TextureLoader();
    const textures = new Map<string, THREE.Texture>();
    const failed = new Set<string>();
    await Promise.all(
      [...files].map(async (f) => {
        const t = await SwgSky.fetchTexture(loader, pack, f);
        if (t) textures.set(f, t);
        else {
          failed.add(f);
          console.warn(`sky: ${f} failed to load`);
        }
      }),
    );
    return new SwgSky(data, textures, pack, failed);
  }

  private rampBytes(block: SkyBlock): Uint8Array | null {
    if (!block.ramp) return null;
    let r = this.ramps.get(block);
    if (!r) {
      r = Uint8Array.from(atob(block.ramp.rgba), (ch) => ch.charCodeAt(0));
      this.ramps.set(block, r);
    }
    return r;
  }

  /** The ramp's three readers as the leaf cards' rows take them (`readCardRows`), made once. */
  private readonly cardRamp: RampRead = {
    color: (row, index, out, fallback) => this.rampColor(row, index, out, fallback),
    scale: (row, index) => this.rampScale(row, index),
    alpha: (row, index, fallback) => this.rampAlpha(row, index, fallback),
  };

  /**
   * SWG's lighting at a column of its ramps (pass 2, wave 1, the night floor's night: `nightFloor.ts`), for the mix in force,
   * into `out`: the very reads `update` makes for the four lights and the fog's colour, at `index` rather than the day's own.
   * Called by our sky's air on WebGPU alone (`AirRun`), as its mix moves; nothing of the sky's own state is moved.
   */
  lightingAt(index: number, out: { main: THREE.Color; mainScale: number; ambient: THREE.Color; ambientScale: number; fill: THREE.Color; fillScale: number; bounce: THREE.Color; bounceScale: number; fog: THREE.Color }): void {
    this.rampColor(this.ambientRow, index, out.ambient, 0.3);
    out.ambientScale = this.rampScale(this.ambientRow, index);
    this.rampColor(Row.MainDiffuse, index, out.main, 1);
    out.mainScale = this.rampScale(Row.MainDiffuse, index);
    this.rampColor(Row.Fill, index, out.fill, 0);
    out.fillScale = this.rampScale(Row.Fill, index);
    this.rampColor(this.bounceRow, index, out.bounce, 0);
    out.bounceScale = this.rampScale(this.bounceRow, index);
    this.rampColor(Row.Fog, index, out.fog, 0.5);
  }

  /** A ramp colour, weighted over the mix in linear light: each block reads its own bytes (the fallback where it has no such row). */
  private rampColor(row: number, index: number, out: THREE.Color, fallback: number): THREE.Color {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const bytes = this.rampBytes(e.block);
      if (!bytes || row >= e.block.ramp!.rows) tmpRampColor.setScalar(fallback);
      else {
        const o = (row * 256 + index) * 4;
        tmpRampColor.setRGB(bytes[o] / 255, bytes[o + 1] / 255, bytes[o + 2] / 255, THREE.SRGBColorSpace);
      }
      r += tmpRampColor.r * e.weight;
      g += tmpRampColor.g * e.weight;
      b += tmpRampColor.b * e.weight;
    }
    return out.setRGB(r, g, b);
  }

  /**
   * The brightest the clear colour gets over the whole day (the heaviest block's clear row), as
   * linear luminance; 0 without a ramp. A static reflection cube is dimmed against it at night, so
   * it cannot go on glowing with a daytime sheen. Computed once per block.
   */
  clearPeakLuminance(): number {
    const block = this.heaviest;
    const cached = this.clearPeaks.get(block);
    if (cached !== undefined) return cached;
    const r = this.rampBytes(block);
    let peak = 0;
    if (r && block.ramp!.rows > Row.Clear) {
      for (let i = 0; i < 256; i++) {
        const o = (Row.Clear * 256 + i) * 4;
        tmpRampColor.setRGB(r[o] / 255, r[o + 1] / 255, r[o + 2] / 255, THREE.SRGBColorSpace);
        peak = Math.max(peak, 0.2126 * tmpRampColor.r + 0.7152 * tmpRampColor.g + 0.0722 * tmpRampColor.b);
      }
    }
    this.clearPeaks.set(block, peak);
    return peak;
  }
  private readonly clearPeaks = new Map<SkyBlock, number>();

  private rampAlpha(row: number, index: number, fallback = 1): number {
    let a = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const r = this.rampBytes(e.block);
      a += (!r || row >= e.block.ramp!.rows ? fallback : r[(row * 256 + index) * 4 + 3] / 255) * e.weight;
    }
    return a;
  }

  /** Light scale stored in a ramp row's alpha: 4 * (alpha - 128) / 128, weighted over the mix. */
  private rampScale(row: number, index: number): number {
    let s = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const r = this.rampBytes(e.block);
      s += (!r || row >= e.block.ramp!.rows ? 1 : Math.max(0, (LIGHT_SCALE * (r[(row * 256 + index) * 4 + 3] - 128)) / 128)) * e.weight;
    }
    return s;
  }

  /** Place a sky body's quads along a direction from the camera, facing it and upright to the horizon. */
  private place(sprites: SkyBody[], dir: THREE.Vector3, alpha: number): void {
    for (const s of sprites) {
      s.position.copy(dir).multiplyScalar(SKY_RADIUS);
      s.material.opacity = alpha;
      // Below the horizon a body is behind the ground; in space there is no ground to be behind.
      s.visible = alpha > 0.002 && (dir.y > -0.3 || !!this.data.space);
      if (s.visible) turnSkyBody(dir, s.quaternion);
    }
  }

  /**
   * Direction of a body the client places by yawing then pitching a frame and looking down its
   * -Z axis (pitch in radians, already including any cycle), in this engine's mirrored axes.
   */
  private static direction(yawDeg: number, pitch: number, out: THREE.Vector3): THREE.Vector3 {
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    return out.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw));
  }

  /** A direction turned by the client's yaw and pitch offsets (degrees), used for the supplemental bodies. */
  private static offset(dir: THREE.Vector3, yawDeg: number, pitchDeg: number, out: THREE.Vector3): THREE.Vector3 {
    const az = Math.atan2(dir.x, -dir.z) + THREE.MathUtils.degToRad(yawDeg);
    const el = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)) + THREE.MathUtils.degToRad(pitchDeg), -Math.PI / 2, Math.PI / 2);
    return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  }

  /**
   * Which ramp row feeds the ambient term. Row 0 is black at every hour on every planet, which
   * leaves everything in shadow unlit; rows 8 and 9 carry plausible per-planet light colours.
   * `__debug.ambient(row)` switches it so the rows can be compared against the original game.
   */
  ambientRow: number = Row.SkyAmbient;
  /** Which ramp row feeds the ground bounce (the hemisphere's lower half). */
  bounceRow: number = Row.GroundBounce;

  /** Advance the sky to the day cycle's moment and read this moment's lighting. */
  update(day: DayCycle, camPos: THREE.Vector3, dt: number): SkyLighting {
    this.time += dt;
    this.group.position.copy(camPos);
    const index = day.colorIndex;
    const t = day.normalized;
    const L = this.lighting;
    L.isDay = day.isDay;
    this.rampColor(this.ambientRow, index, L.ambient, 0.3);
    L.ambientScale = this.rampScale(this.ambientRow, index);
    this.rampColor(Row.MainDiffuse, index, L.main, 1);
    L.mainScale = this.rampScale(Row.MainDiffuse, index);
    this.rampColor(Row.Fill, index, L.fill, 0);
    L.fillScale = this.rampScale(Row.Fill, index);
    this.rampColor(this.bounceRow, index, L.bounce, 0);
    L.bounceScale = this.rampScale(this.bounceRow, index);
    this.rampColor(Row.Shadow, index, L.shadow, 0);
    this.rampColor(Row.Clear, index, L.clear, 0.5);
    this.rampColor(Row.Fog, index, L.fog, 0.5);
    // The leaf cards' rows (`cardLight.ts`), at the rows the card light's tune names, blended in linear light.
    readCardRows(L.card, this.cardRamp, index, CARD_ROWS);
    L.sunMoonAlpha = this.rampAlpha(Row.Clear, index, 1);
    L.starAlpha = this.rampAlpha(Row.Fog, index, day.isDay ? 0 : 1);
    // Fog, shadows and wind blend over the mix like the colours.
    const farT = THREE.MathUtils.clamp((CLIENT_FAR_PLANE - 512) / (2048 - 512), 0, 1);
    let fogDensity = 0;
    let shadowScale = 0;
    let wind = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const b = e.block;
      if (b.fog.enabled) fogDensity += THREE.MathUtils.lerp(b.fog.min, b.fog.max, farT) * e.weight;
      shadowScale += blockShadow(b.weatherIndex, b.shadows) * e.weight;
      wind += b.windSpeedScale * e.weight;
    }
    L.fogDensity = fogDensity;
    L.shadowScale = shadowScale;
    L.windSpeedScale = wind;
    // Reflections follow the heaviest block (World loads a cube by its first face).
    const heavy = this.heaviest;
    this.environment.day = heavy.dayEnvironment;
    this.environment.night = heavy.nightEnvironment;
    const space = this.data.space;
    if (space) {
      // The zone's own lights, as its terrain file gives them, at every hour: no day here.
      const main = space.lights[0];
      const second = space.lights[1];
      if (main) L.main.setRGB(main.diffuse[0], main.diffuse[1], main.diffuse[2], THREE.SRGBColorSpace);
      L.mainScale = 1;
      if (space.ambient) L.ambient.setRGB(space.ambient[0], space.ambient[1], space.ambient[2], THREE.SRGBColorSpace);
      L.ambientScale = 1;
      if (second) L.fill.setRGB(second.diffuse[0], second.diffuse[1], second.diffuse[2], THREE.SRGBColorSpace);
      L.fillScale = second ? 1 : 0;
      L.bounce.copy(L.ambient).multiplyScalar(0.6);
      L.bounceScale = 1;
      if (space.clear) L.clear.setRGB(space.clear[0], space.clear[1], space.clear[2], THREE.SRGBColorSpace);
      L.fog.copy(L.clear);
      L.fogDensity = 0;
      L.sunMoonAlpha = 0;
      L.starAlpha = 1;
      L.isDay = true;
      L.shadowScale = 1;
      L.windSpeedScale = 0;
    }

    const u = this.dome.material.uniforms;
    u.uTime.value = t;
    (u.uClear.value as THREE.Color).copy(L.clear);
    (u.uHorizonFog.value as THREE.Color).copy(L.fog);
    this.updateGradients();
    this.frameNo++;

    // The sun rides the main light by day, the moon by night; the other one waits below the horizon.
    const lightDir = day.lightDir;
    // The ramp's alpha fades the body around its rise and set; the disc itself stays until it
    // actually meets the horizon, then goes over the last few degrees.
    // Weather covers them: a full storm hides the disc entirely, a light shower dims it.
    const alpha = Math.max(L.sunMoonAlpha, THREE.MathUtils.clamp(lightDir.y / 0.08, 0, 1)) * (1 - this.overcast);
    if (space) {
      // Nothing to place: the environment file's bodies were never built here (the constructor), and
      // the zone's own stars are quads that have stood where the file turns them since it loaded. In true orbit alone they cross
      // the sky.
      if (this.orbit !== null) this.placeOrbit(this.orbit);
    } else if (day.isDay) {
      // Pass 2, wave 1: under our sky on WebGPU the sun's pictures are retired (the owner's decision): the air draws each
      // star of the system as a disc (`airSky.ts`), so the sun's two slots are placed unseen; the moons stay.
      const sunAlpha = this.sunPictures ? alpha : 0;
      this.place(this.sun, lightDir, sunAlpha);
      if (this.data.supplementalSun) this.place(this.supplementalSun, SwgSky.offset(lightDir, this.data.supplementalSun.yaw, this.data.supplementalSun.pitch, tmpVec), sunAlpha);
      this.place(this.moon, tmpVec2.set(0, -1, 0), 0);
      this.place(this.supplementalMoon, tmpVec2, 0);
    } else {
      this.place(this.moon, lightDir, alpha);
      if (this.data.supplementalMoon) this.place(this.supplementalMoon, SwgSky.offset(lightDir, this.data.supplementalMoon.yaw, this.data.supplementalMoon.pitch, tmpVec), alpha);
      this.place(this.sun, tmpVec2.set(0, -1, 0), 0);
      this.place(this.supplementalSun, tmpVec2, 0);
    }
    // Extra bodies: fixed in the sky, or circling once per cycle time (in the client's day seconds).
    const clientTime = day.ratio * CLIENT_DAY_SECONDS;
    for (const c of this.celestials) {
      const d = c.data;
      let pitch = THREE.MathUtils.degToRad(d.pitch ?? 45);
      if (d.cycleTime && d.cycleTime > 0) pitch += (d.pitchDirection ?? 1) * Math.PI * 2 * ((clientTime % d.cycleTime) / d.cycleTime);
      this.place(c.sprites, SwgSky.direction(d.yaw ?? 0, pitch, tmpVec), this.rampAlpha(Row.Ambient, index, 1));
    }
    // Pass 2, wave 5 (maker S): SWG's own cards a followed star system names, where it puts them (`placeByMotion`).
    if (this.motion !== null && !space) this.placeByMotion(this.motion);
    if (this.stars) {
      (this.stars.material as THREE.PointsMaterial).opacity = L.starAlpha;
      this.stars.visible = L.starAlpha > 0.01;
    }
    // The dust stays where it is in the world as the camera (and the group) moves: each mote is
    // shifted back by the move, and one that falls out of the radius comes in on the far side.
    const dust = this.dust;
    if (dust) {
      if (dust.last) {
        const dx = camPos.x - dust.last.x;
        const dy = camPos.y - dust.last.y;
        const dz = camPos.z - dust.last.z;
        if (dx || dy || dz) {
          const a = dust.points.geometry.getAttribute('position') as THREE.BufferAttribute;
          const arr = a.array as Float32Array;
          const r = dust.radius;
          for (let i = 0; i < arr.length; i += 3) {
            arr[i] -= dx;
            arr[i + 1] -= dy;
            arr[i + 2] -= dz;
            if (Math.abs(arr[i]) > r) arr[i] -= Math.sign(arr[i]) * 2 * r;
            if (Math.abs(arr[i + 1]) > r) arr[i + 1] -= Math.sign(arr[i + 1]) * 2 * r;
            if (Math.abs(arr[i + 2]) > r) arr[i + 2] -= Math.sign(arr[i + 2]) * 2 * r;
          }
          a.needsUpdate = true;
        }
        dust.last.copy(camPos);
      } else dust.last = camPos.clone();
    }
    this.cloudGroup.position.set(camPos.x, 0, camPos.z);
    this.updateClouds(0, L, day.isDay, camPos, dt);
    this.updateClouds(1, L, day.isDay, camPos, dt);
    return L;
  }

  /**
   * The dome's two gradients: the mix grouped by gradient file (no gradient is a group of its own,
   * drawn as the clear colour), the two heaviest groups crossfaded. A gradient still loading counts
   * as the clear colour until it arrives, and its load is asked for.
   */
  private updateGradients(): void {
    const files = this.groupFiles;
    const w = this.groupWeights;
    let n = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const f = e.block.gradientSky;
      let k = 0;
      while (k < n && files[k] !== f) k++;
      if (k === n) {
        files[n] = f;
        w[n] = 0;
        n++;
      }
      w[k] += e.weight;
    }
    const top = heaviestTwo(w, n, this.topTwo);
    const a = top[0];
    const b = top[1];
    const u = this.dome.material.uniforms;
    const ta = this.gradientTexture(a >= 0 ? files[a] : null);
    const tb = this.gradientTexture(b >= 0 ? files[b] : null);
    u.uGradient.value = ta ?? WHITE_TEX;
    u.uHasGradient.value = ta ? 1 : 0;
    u.uGradient2.value = tb ?? WHITE_TEX;
    u.uHasGradient2.value = tb ? 1 : 0;
    u.uGradientMix.value = b >= 0 && w[a] + w[b] > 0 ? w[b] / (w[a] + w[b]) : 0;
  }

  /** A gradient's texture when it is up; one still to come is asked for. */
  private gradientTexture(f: string | null): THREE.Texture | null {
    if (!f) return null;
    const t = this.textures.get(f);
    if (!t && !this.failedTextures.has(f) && !this.textureLoads.has(f)) void this.loadTexture(f, 'gradient');
    return t ?? null;
  }

  /**
   * One altitude's two sheets (slot 0 the lower, 1 the upper): the mix's cloud images there summed
   * by weight, the heaviest on the first sheet and the next on the second, each at its summed
   * weight. A block with no layer at this altitude adds nothing, so the clouds thin as a storm
   * without clouds comes in. Each image drifts by its own integrated scroll, so a wind that
   * strengthens speeds the clouds up without a jump, and two sheets swapping images keep theirs.
   */
  private updateClouds(slot: 0 | 1, L: SkyLighting, isDay: boolean, camPos: THREE.Vector3, dt: number): void {
    const files = this.groupFiles;
    const w = this.groupWeights;
    const layers = this.groupLayers;
    const top = this.groupClouds(slot);
    const a = top[0];
    const b = top[1];
    for (let m = 0; m < 2; m++) {
      const c = this.clouds[slot * 2 + m];
      const u = c.mesh.material.uniforms;
      const k = m === 0 ? a : b;
      if (k < 0) {
        c.file = null;
        c.mesh.visible = false;
        u.uOpacity.value = 0;
        this.sheetWeights[slot * 2 + m] = 0;
        u.uMap.value = WHITE_TEX;
        continue;
      }
      const file = files[k]!;
      const layer = layers[k]!;
      c.file = file;
      const tex = this.textures.get(file);
      if (!tex) {
        // Still coming: nothing shows until it has arrived.
        if (!this.failedTextures.has(file) && !this.textureLoads.has(file)) void this.loadTexture(file, 'cloud');
        c.mesh.visible = false;
        u.uOpacity.value = 0;
        this.sheetWeights[slot * 2 + m] = 0;
        u.uMap.value = WHITE_TEX;
        continue;
      }
      const size = Math.max(1, layer.size || 8);
      let scroll = this.cloudScroll.get(file);
      if (!scroll) {
        scroll = { s: new THREE.Vector2(), at: -1 };
        this.cloudScroll.set(file, scroll);
      }
      if (scroll.at !== this.frameNo) {
        scroll.at = this.frameNo;
        if (!this.sheetAloftOn) {
          // Drift in texture repeats per second: the client's wind, but never quite still.
          const perSecond = Math.max((layer.speed * L.windSpeedScale) / size, CLOUD_MIN_DRIFT);
          // Toward the wind's heading, as the rain leans and the dust blows.
          driftScroll(scroll.s, this.windHeading, perSecond, dt);
        } else {
          // The wind aloft (`sheetWind`): its metres a second over the sheet's repeat in metres, with no floor, the upper
          // sheet turned from the heading by the veer.
          driftAloft(scroll.s, this.sheetAloft, slot, this.windHeading, size, c.repeatAt, dt);
        }
      }
      u.uMap.value = tex;
      u.uOpacity.value = w[k];
      this.sheetWeights[slot * 2 + m] = w[k];
      u.uRepeat.value = size * (c.repeatAt / CLIENT_CLOUD_HEIGHT) * CLOUD_SIZE_TRIM;
      (u.uScroll.value as THREE.Vector2).copy(scroll.s);
      (u.uCamera.value as THREE.Vector3).copy(camPos);
      // White by day and grey by night in the client, lit by the main light's colour.
      (u.uColor.value as THREE.Color).copy(L.main).multiplyScalar(isDay ? 1 : 0.5);
      // The volumetrics' clouds draw the deck: the top sheet's kept share of its opacity over it (`keepTopSheets`, the
      // design's decision 90), every other sheet hidden; with nothing kept (always, with the master off) today's line.
      if (slot === 1 && !this.sheetsOn && this.topKeep > 0) {
        u.uOpacity.value = w[k] * this.topKeep;
        c.mesh.visible = w[k] * this.topKeep > 0.002;
      } else c.mesh.visible = this.sheetsOn && w[k] > 0.002;
    }
  }

  /**
   * One altitude's grouping of the mix (slot 0 the lower, 1 the upper): its cloud images summed by weight into
   * `groupFiles`, `groupWeights` and `groupLayers` (each image's repeat and speed the heaviest naming block's), and the two
   * heaviest picked (`topTwo`). The one function the sheets and the volumetrics' decks both group by (`updateClouds`,
   * `cloudImages`), so the two can never group the mix differently. Allocates nothing.
   */
  private groupClouds(slot: 0 | 1): Int32Array {
    const files = this.groupFiles;
    const w = this.groupWeights;
    const layers = this.groupLayers;
    const lw = this.groupLayerWeights;
    let n = 0;
    for (let i = 0; i < this.mixCount; i++) {
      const e = this.mix[i];
      const layer = slot === 0 ? e.block.cloudBottom : e.block.cloudTop;
      if (!layer?.file || !(e.weight > 0)) continue;
      let k = 0;
      while (k < n && files[k] !== layer.file) k++;
      if (k === n) {
        files[n] = layer.file;
        w[n] = 0;
        layers[n] = layer;
        lw[n] = -1;
        n++;
      }
      w[k] += e.weight;
      // The image's repeat and speed come from the heaviest block that names it.
      if (e.weight > lw[k]) {
        lw[k] = e.weight;
        layers[k] = layer;
      }
    }
    return heaviestTwo(w, n, this.topTwo);
  }

  /**
   * The volumetrics' decks' read of the sky (the seventh wave's, the design's §2.18): one altitude's two heaviest images
   * of the mix as the sheets group it (`groupClouds`), into the caller's kept record -- each image's file, summed weight,
   * size, speed, its loaded texture or null (never the white stand-in a sheet binds while it loads), its repeat in metres
   * and the sky's own scroll for it in repeats (the sheets' integral, as this frame's `update` left it). Read-only: it
   * starts no load and moves no scroll. With the master off nothing calls it.
   */
  cloudImages(slot: 0 | 1, out: SkyCloudImages): void {
    const files = this.groupFiles;
    const w = this.groupWeights;
    const layers = this.groupLayers;
    const top = this.groupClouds(slot);
    for (let m = 0; m < 2; m++) {
      const k = top[m];
      const im = out.images[m];
      if (k < 0) {
        im.file = null;
        im.weight = 0;
        im.texture = null;
        continue;
      }
      const file = files[k]!;
      const layer = layers[k]!;
      const size = Math.max(1, layer.size || 8);
      im.file = file;
      im.weight = w[k];
      im.size = size;
      im.speed = layer.speed;
      im.repeat = size * ((CLOUD_ALTITUDES[slot] * this.sheetScale) / CLIENT_CLOUD_HEIGHT) * CLOUD_SIZE_TRIM;
      im.texture = this.textures.get(file) ?? null;
      const scroll = this.cloudScroll.get(file);
      im.scrollX = scroll ? scroll.s.x : 0;
      im.scrollY = scroll ? scroll.s.y : 0;
      im.scrolled = !!scroll;
    }
  }

  /**
   * The share of the top sheet's opacity kept over the volumetrics' deck while the deck draws and the sheets are down
   * (`volCloudSheets`, the design's decision 90): a painted high veil. Nought whenever no deck is drawing, which is how
   * the sheets are with the master off, since nothing calls this then. Written through to the top sheets at once, as the
   * `sheets` setter writes through.
   */
  keepTopSheets(share: number): void {
    const s = share > 0 ? (share < 1 ? share : 1) : 0;
    if (s === this.topKeep) return;
    this.topKeep = s;
    if (this.sheetsOn) return;
    for (let m = 0; m < 2; m++) {
      const c = this.clouds[2 + m];
      c.mesh.visible = s > 0 && c.file !== null && (c.mesh.material.uniforms.uOpacity.value as number) > 0.002;
    }
  }
  /** The top sheet's kept share (`keepTopSheets`): nought unless a deck draws and keeps some. */
  private topKeep = 0;

  /**
   * The dome's own uniform objects, by reference (the volumetrics' decks take the colour of the sky above them from the
   * very gradients, flags, mix, hour and clear colour the dome draws with, the design's decision 102): never copied, so
   * whatever the sky writes into them this frame the decks read.
   */
  get domeUniforms(): Readonly<Record<'uGradient' | 'uGradient2' | 'uGradientMix' | 'uTime' | 'uHasGradient' | 'uHasGradient2' | 'uClear' | 'uHorizonFog', THREE.IUniform>> {
    return this.dome.material.uniforms as Record<'uGradient' | 'uGradient2' | 'uGradientMix' | 'uTime' | 'uHasGradient' | 'uHasGradient2' | 'uClear' | 'uHorizonFog', THREE.IUniform>;
  }

  /**
   * The glowing suns (in space, the brightest stars) as this frame's sky shows them, one fixed slot
   * each; fills `out` and returns the number of slots. A body not drawn this frame (below, hidden, a
   * night sun with nightSuns false) has alpha 0 and keeps its last direction. Reads the sprites as
   * place() (or, in space, the constructor) left them; allocates nothing.
   */
  flareLights(out: readonly FxSkyLight[], nightSuns = true): number {
    const n = Math.min(out.length, this.flareBodies.length);
    // Linear: the ramp's bytes are read as sRGB (rampColor).
    const main = this.lighting.main;
    const k = tintScale(main.r, main.g, main.b);
    for (let i = 0; i < n; i++) {
      const b = this.flareBodies[i];
      const o = out[i];
      let lit: SkyPiece | null = null;
      for (let j = 0; j < b.sprites.length; j++) {
        if (b.sprites[j].visible) {
          lit = b.sprites[j];
          break;
        }
      }
      // place() put it at dir x SKY_RADIUS in the camera-following group.
      if (lit) o.dir.copy(lit.position).multiplyScalar(1 / SKY_RADIUS);
      o.alpha = lit && this.group.visible && !b.occluded && !(b.night && !nightSuns) ? lit.material.opacity : 0;
      // In true orbit a sun goes behind a body as its picture does, a part at a time.
      if (this.orbit !== null && b.sun !== undefined) o.alpha *= this.orbit.seen[b.sun];
      o.discRadius = b.discRadius;
      o.glowRadius = b.glowRadius;
      o.weight = b.weight;
      o.star = b.star;
      o.skyDistance = this.flareSkyDistance;
      if (b.color) o.color.copy(b.color);
      else o.color.copy(main).multiplyScalar(k);
      if (this.orbit !== null && lit) o.color.multiply((lit as StarQuad).material.color);
    }
    return n;
  }

  /**
   * A space zone's planets and moons as discs on the sky (a unit direction in the scene's frame and
   * the cosine of the disc's angular radius), fixed for the zone since they ride the camera as the
   * star sprites do: a star group whose direction lies inside one is behind that body and never
   * flares (the flare's occlusion reads depth, and the bodies write none). Called once, after the
   * bodies are built; allocates nothing afterwards.
   */
  setSpaceOccluders(discs: readonly { readonly dir: THREE.Vector3; readonly cos: number }[]): void {
    // Kept, so that changing which star is the sun can judge the new sources against them again.
    this.spaceDiscs = discs;
    // (in true orbit the bodies move, and what they cover of a sun is worked each frame)
    if (this.orbit !== null) return;
    for (const b of this.flareBodies) {
      if (!b.star || b.sprites.length === 0) continue;
      const d = tmpVec.copy(b.sprites[0].position).normalize();
      b.occluded = discs.some((disc) => d.dot(disc.dir) > disc.cos);
    }
  }

  /**
   * Pick this zone's sun and build everything that follows from it: the direction the main light
   * comes from (written into the very vector the world holds as the day cycle's fixed light, so the
   * shadows turn with it), and the lens flare's sources -- the sun first, then its companion where
   * it has one, else the next star bright enough to have flared before.
   *
   * Space only. Called from the constructor once the star quads are up, and again by `setSunRule`.
   */
  private applySunPick(): void {
    const space = this.data.space;
    if (!space) return;
    const sprites: SunStarSprite[] = this.starQuads.map((s) => ({ shader: s.data.shader, size: s.data.size, yaw: s.data.yaw, pitch: s.data.pitch, hasImage: true }));
    const pick = pickSuns(sprites, space.lights, this.sunRule);
    this.sunPick = pick;
    this.spaceLightDir?.set(pick.dir.x, pick.dir.y, pick.dir.z).normalize();
    // A star's tint for the flare: the zone's main light halfway to white, as it has always been.
    const main = space.lights[0];
    const color = new THREE.Color(1, 1, 1);
    if (main) {
      color.setRGB(main.diffuse[0], main.diffuse[1], main.diffuse[2], THREE.SRGBColorSpace).lerp(WHITE, 0.5);
      color.multiplyScalar(tintScale(color.r, color.g, color.b));
    }
    this.flareBodies.length = 0;
    for (const g of [pick.sun, pick.companion ?? pick.second]) {
      // A star with no glow lights the zone but has nothing for the flare to draw.
      if (!g || g.glowSize <= 0 || this.flareBodies.length >= MAX_FLARE_SOURCES) continue;
      const pieces = this.quadsOf(g).map((s) => s.quad);
      if (!pieces.length) continue;
      this.flareBodies.push(starFlare(g, pieces, color.clone()));
    }
    this.setSpaceOccluders(this.spaceDiscs);
  }

  /**
   * Switch which star this zone is lit by (`__debug.suns`): the shadows and the flare follow on the
   * next frame, since they all read this one pick. Null over a planet, which has a
   * day cycle instead. Nothing is built or compiled: the stars are all up already.
   */
  setSunRule(rule: SunRule): SunPick | null {
    if (!this.data.space) return null;
    // (a zone in true orbit is lit by its system's own sun, wherever that stands now: no rule chooses it)
    if (this.orbit !== null) return this.sunPick;
    this.sunRule = rule;
    this.applySunPick();
    return this.sunPick;
  }

  /** The pictures a star of the zone is drawn by: those hung where it is. */
  private quadsOf(g: SunStarGroup): SwgSky['starQuads'] {
    return this.starQuads.filter((s) => s.data.yaw === g.yaw && s.data.pitch === g.pitch);
  }

  /**
   * This zone hangs in true orbit (`src/space/zoneFrame.ts`): from now on its suns cross the sky, and its stars and its painted box
   * turn with the galaxy. The star that lights the zone is drawn by the pictures it has, moved to where the system's sun is; a
   * second sun by those of the zone's own companion, else by copies of the first's; no other star of SWG's is drawn, since it
   * would be a sun that is not there. A sun of SWG's with no disc of its own (Endor's) takes the disc its companion has. Answers
   * the copies made, for the world to build before a frame meets them. Space only, once a zone, behind its screen.
   */
  orbitSuns(sky: OrbitSky): THREE.Object3D[] {
    const made: THREE.Object3D[] = [];
    const pick = this.sunPick;
    if (!this.data.space || !pick) return made;
    this.orbit = sky;
    const suns: SwgSky['starQuads'][] = [[], []];
    for (const g of [pick.sun, pick.companion]) {
      const k = g ? sunOfStar(g, pick.sun, pick.companion, sky.suns) : -1;
      if (g && k >= 0) suns[k].push(...this.quadsOf(g));
    }
    if (sky.suns > 1 && !suns[1].length) {
      suns[1] = suns[0].map((s) => {
        // (a material of its own, since each sun reddens as it goes down)
        const own = s.quad.material.clone();
        own.userData.unlit = true;
        markSkyBehind(own);
        const quad: StarQuad = new THREE.Mesh(s.quad.geometry, own);
        quad.renderOrder = s.quad.renderOrder;
        this.group.add(quad);
        made.push(quad);
        return { data: s.data, quad };
      });
    }
    for (const s of this.starQuads) s.quad.visible = false;
    this.orbitStars.length = 0;
    const flared = this.flareBodies[0];
    this.flareBodies.length = 0;
    suns.forEach((pieces, k) => {
      for (const s of pieces) {
        s.quad.visible = true;
        this.orbitStars.push({ quad: s.quad, at: 3 * k, roll: starQuadRoll(s.data.roll) });
      }
      const g = k > 0 ? pick.companion ?? pick.sun : pick.sun;
      if (!g || !pieces.length || !flared) return;
      const flare = { ...starFlare(g, pieces.map((s) => s.quad), flared.color), sun: k };
      sky.sunRadius[k] = flare.discRadius;
      if (g.glowSize > 0) this.flareBodies.push(flare);
    });
    for (const o of [this.skybox, this.stars]) if (o) o.matrixAutoUpdate = false;
    this.placeOrbit(sky);
    return made;
  }

  /** The suns' pictures where they are now, and SWG's painted box and star field turned with the galaxy. A frame makes nothing. */
  private placeOrbit(sky: OrbitSky): void {
    for (let i = 0; i < this.orbitStars.length; i++) {
      const s = this.orbitStars[i];
      const at = s.at;
      const p = s.quad.position;
      p.x = sky.sun[at] * SKY_RADIUS;
      p.y = sky.sun[at + 1] * SKY_RADIUS;
      p.z = sky.sun[at + 2] * SKY_RADIUS;
      // its light as it comes here: how much of it the picture's strength (the flare goes by that too), which colour of it its own
      const r = sky.through[at];
      const g = sky.through[at + 1];
      const b = sky.through[at + 2];
      const most = r > g ? (r > b ? r : b) : g > b ? g : b;
      const m = s.quad.material;
      m.opacity = most;
      if (most > 0) {
        const c = m.color;
        c.r = r / most;
        c.g = g / most;
        c.b = b / most;
      }
      starQuadTurnInto(sky.sun, at, s.roll, s.quad.quaternion as unknown as { _x: number; _y: number; _z: number; _w: number });
    }
    if (this.skybox !== null) this.turnByStars(this.skybox, sky.stars);
    if (this.stars !== null) this.turnByStars(this.stars, sky.stars);
  }

  /** One thing about the sky's middle turned by nine numbers, a column after a column. */
  private turnByStars(o: THREE.Object3D, f: Float64Array): void {
    const e = o.matrix.elements;
    e[0] = f[0];
    e[1] = f[1];
    e[2] = f[2];
    e[4] = f[3];
    e[5] = f[4];
    e[6] = f[5];
    e[8] = f[6];
    e[9] = f[7];
    e[10] = f[8];
    o.matrixWorldNeedsUpdate = true;
  }

  /** Which star lights this zone and how it was chosen; null over a planet. */
  get sunStar(): SunPick | null {
    return this.sunPick;
  }

  /** Pass 3, row 23c: the strength SWG's nebula picture is drawn at now (its material's colour), 1 as it always was. */
  private nebulaNow = 1;

  /**
   * Pass 3, row 23c (a space zone on WebGPU under our sky, once a frame after `update`): while the zone's own system's stars are
   * drawn (`ours`: the night's group shown this frame, `src/sky/night/spaceStars.ts`), SWG's star field is not, and SWG's nebula
   * picture is drawn at `nebula` (its material's colour, a uniform: nothing built); otherwise both stand exactly as `update` and
   * the constructor left them, the nebula at 1. Writes only what moved.
   */
  spaceSkyOurs(ours: boolean, nebula: number): void {
    if (!this.data.space) return;
    if (ours && this.stars !== null) this.stars.visible = false;
    const s = ours ? (nebula > 0 ? nebula : 0) : 1;
    if (s === this.nebulaNow || !this.skybox) return;
    this.nebulaNow = s;
    for (const m of this.skybox.children) ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setScalar(s);
  }

  /**
   * The procedural dome's suns for the lens flare, when a world has no converted sky: the dome
   * shader draws the sun at `sunDir` and, with two suns, a second one turned 0.12 rad about Y with
   * its height scaled by 0.8. The dome is drawn first and writes no depth, so anything drawn covers
   * it (skyDistance Infinity). Returns the number of slots; they stay, dark, at night.
   */
  static proceduralFlareLights(out: readonly FxSkyLight[], sunDir: THREE.Vector3, sunColor: THREE.Color, suns: number): number {
    const k = tintScale(sunColor.r, sunColor.g, sunColor.b);
    const n = Math.min(out.length, suns >= 2 ? 2 : 1);
    const alpha = THREE.MathUtils.smoothstep(sunDir.y, 0, 0.06);
    const c = Math.cos(0.12);
    const s = Math.sin(0.12);
    for (let i = 0; i < n; i++) {
      const o = out[i];
      // A turn about Y keeps the length, and the height scaled by 0.8 leaves a non-zero vector to normalise.
      if (i === 0) o.dir.copy(sunDir);
      else o.dir.set(sunDir.x * c + sunDir.z * s, sunDir.y * 0.8, -sunDir.x * s + sunDir.z * c).normalize();
      o.color.copy(sunColor).multiplyScalar(k);
      o.alpha = alpha;
      o.discRadius = PROCEDURAL_DISC;
      o.glowRadius = PROCEDURAL_GLOW;
      o.weight = i === 0 ? 1 : 0.9;
      o.star = false;
      o.skyDistance = Infinity;
    }
    return n;
  }

  /**
   * A sheet's own weight, which is its opacity but while the volumetrics' deck keeps a share of the top sheet over itself
   * (`keepTopSheets`): the lens flare goes on being dimmed by the sheets' weights (the design's decision 91), never by
   * what is kept of them.
   */
  private cloudOpacity(i: number): number {
    return this.sheetWeights[i];
  }
  /** Each sheet's weight this frame, written beside its opacity in `updateClouds` (the same number unless kept). */
  private readonly sheetWeights = new Float64Array(4);

  /** The cloud sheets drawn this frame, heaviest first (hidden or empty ones skipped), up to out.length; returns how many. Allocates nothing. */
  cloudLayers(out: readonly FxCloudLayer[]): number {
    if (!this.cloudGroup.visible) return 0;
    // The pool's sheets by opacity, heaviest first (an insertion sort of four kept indices).
    const order = this.cloudOrder;
    for (let i = 0; i < order.length; i++) order[i] = i;
    for (let i = 1; i < order.length; i++) {
      const k = order[i];
      const ok = this.cloudOpacity(k);
      let j = i - 1;
      while (j >= 0 && this.cloudOpacity(order[j]) < ok) {
        order[j + 1] = order[j];
        j--;
      }
      order[j + 1] = k;
    }
    let n = 0;
    for (let i = 0; i < order.length && n < out.length; i++) {
      const mesh = this.clouds[order[i]].mesh;
      const u = mesh.material.uniforms;
      const tex = u.uMap.value as THREE.Texture | null;
      const opacity = this.sheetWeights[order[i]];
      // The opacity is the sheet's own weight, which is the very test that sets `visible`, so this
      // reads the same sheets as before and goes on reading them while the march has them hidden.
      if (!tex || !(opacity > 0.002)) continue;
      const o = out[n++];
      o.texture = tex;
      // The cloud group sits at y 0, so a sheet's own height is its altitude.
      o.altitude = mesh.position.y;
      o.repeat = u.uRepeat.value as number;
      o.scroll.copy(u.uScroll.value as THREE.Vector2);
      o.opacity = Math.min(1, opacity);
      o.fade.copy(u.uFade.value as THREE.Vector2);
      o.texels = (tex.image as { width?: number } | null)?.width ?? 256;
    }
    return n;
  }

  /** What the sky is made of, for the console; naming a part toggles it, to see what each contributes. */
  describe(toggle?: 'dome' | 'skybox' | 'stars' | 'dust' | 'sprites' | 'clouds'): Record<string, unknown> {
    const sprites = [...this.sun, ...this.supplementalSun, ...this.moon, ...this.supplementalMoon, ...this.celestials.flatMap((c) => c.sprites)];
    if (toggle === 'dome') this.dome.visible = !this.dome.visible;
    // Pass 2, wave 4 (maker A): SWG's cloud sheets, so the air's sky can be seen alone (the viewer's "same sky" proof).
    if (toggle === 'clouds') this.cloudGroup.visible = !this.cloudGroup.visible;
    if (toggle === 'skybox' && this.skybox) this.skybox.visible = !this.skybox.visible;
    if (toggle === 'stars' && this.stars) this.stars.visible = !this.stars.visible;
    if (toggle === 'dust' && this.dust) this.dust.points.visible = !this.dust.points.visible;
    if (toggle === 'sprites') {
      for (const s of sprites) s.visible = !s.visible;
      for (const s of this.starQuads) s.quad.visible = !s.quad.visible;
    }
    const faces = this.skybox ? this.skybox.children.map((m) => {
      const map = ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).map;
      const img = map?.image as { width?: number; height?: number } | undefined;
      return `${img?.width ?? '?'}x${img?.height ?? '?'}${m.visible ? '' : ' hidden'}`;
    }) : [];
    const du = this.dome.material.uniforms;
    const gradientName = (tex: unknown, on: number) => {
      if (!on) return null;
      for (const [f, t] of this.textures) if (t === tex) return f;
      return null;
    };
    const mix: string[] = [];
    for (let i = 0; i < this.mixCount; i++) mix.push(`${this.mix[i].block.name} w${this.mix[i].block.weatherIndex} ${this.mix[i].weight.toFixed(2)}`);
    const clouds = this.clouds.filter((c) => c.mesh.visible && c.file).map((c) => `${c.slot === 0 ? 'bottom' : 'top'} ${c.file!.replace(/^.*\//, '').replace(/\.\w+$/, '')} ${(c.mesh.material.uniforms.uOpacity.value as number).toFixed(2)}`);
    return {
      mix,
      gradients: [gradientName(du.uGradient.value, du.uHasGradient.value as number), gradientName(du.uGradient2.value, du.uHasGradient2.value as number), Number((du.uGradientMix.value as number).toFixed(2))],
      clouds,
      shadows: Number(this.lighting.shadowScale.toFixed(2)),
      wind: Number(this.lighting.windSpeedScale.toFixed(2)),
      dome: this.dome.visible,
      skybox: this.skybox ? `${faces.length} faces: ${faces.join(', ')}${this.skybox.visible ? '' : ' (hidden)'}` : 'none',
      stars: this.stars ? `${(this.stars.geometry.getAttribute('position') as THREE.BufferAttribute).count}${this.stars.visible ? '' : ' hidden'}` : 'none',
      dust: this.dust ? `${(this.dust.points.geometry.getAttribute('position') as THREE.BufferAttribute).count} within ${this.dust.radius} m${this.dust.points.visible ? '' : ' hidden'}` : 'none',
      sprites: `${sprites.length}, ${sprites.filter((s) => s.visible).length} visible (quads upright to the horizon, never turning with the camera)`,
      starQuads: this.starQuads.length ? `${this.starQuads.length}, ${this.starQuads.filter((s) => s.quad.visible).length} visible (fixed in the sky, never rolling with the camera)` : 'none',
      // The ground sky every space zone's environment file carries, which nothing here builds.
      envBodiesLeftOut: this.envBodiesLeftOut,
      /** Of those, the ones that were really on the screen before: the rest were placed at no opacity. */
      envPicturesGone: this.envPicturesGone,
      sun: this.sunPick
        ? {
            rule: this.sunPick.chosenBy,
            ours: true,
            at: this.sunPick.sun ? [this.sunPick.sun.yaw, this.sunPick.sun.pitch] : null,
            companion: this.sunPick.companion ? [this.sunPick.companion.yaw, this.sunPick.companion.pitch] : null,
            secondFlare: this.sunPick.second ? [this.sunPick.second.yaw, this.sunPick.second.pitch] : null,
            starsHere: this.sunPick.groups.length,
            degreesFromFileLight: this.sunPick.lightOffDegrees === null ? null : Number(this.sunPick.lightOffDegrees.toFixed(1)),
          }
        : null,
      spaceLight: this.spaceLightDir ? this.spaceLightDir.toArray().map((v) => Number(v.toFixed(2))) : null,
      flare: this.flareBodies.map((b, slot) => ({ slot, star: b.star, night: b.night, weight: Number(b.weight.toFixed(2)), sprites: b.sprites.length, visible: b.sprites.some((s) => s.visible), discDeg: Number(THREE.MathUtils.radToDeg(b.discRadius).toFixed(2)), glowDeg: Number(THREE.MathUtils.radToDeg(b.glowRadius).toFixed(2)) })),
      lighting: { main: `#${this.lighting.main.getHexString()} x${this.lighting.mainScale.toFixed(2)}`, ambient: `#${this.lighting.ambient.getHexString()} x${this.lighting.ambientScale.toFixed(2)}`, clear: `#${this.lighting.clear.getHexString()}`, fog: this.lighting.fogDensity },
    };
  }

  /**
   * Everything this sky owns, freed. `forget` is `World.forgetMaterials`: a disposed material must
   * leave the portal renderer's set, which is walked once per stencil change, and the shadow
   * cascades' map, which is a leak that shows as a stutter when the shadow distance changes. Every
   * material here has been through `adoptMaterials`, and a space zone's stars are a dozen and more
   * of them per zone. It is optional only so that a caller with no world can still free a sky.
   */
  dispose(scene: THREE.Scene, forget?: (materials: Iterable<THREE.Material>) => void): void {
    // A texture still loading is thrown away when it lands.
    this.disposed = true;
    scene.remove(this.group, this.cloudGroup);
    const materials: THREE.Material[] = [];
    for (const c of this.clouds) {
      c.mesh.geometry.dispose();
      materials.push(c.mesh.material);
    }
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        materials.push(o.material as THREE.Material);
      } else if (o instanceof THREE.Sprite) materials.push(o.material);
    });
    forget?.(materials);
    for (const m of materials) m.dispose();
    for (const t of this.textures.values()) t.dispose();
  }
}
