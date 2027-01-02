// The projector: the land, and any model the game has loaded, shown again as small things made of light.
//
// Like the ship's edit page and the wardrobe's doll it has a small WebGL context of its own (`shipPreview.ts` says why), so
// nothing in the world is lit, compiled or touched because of it. It draws onto one small canvas in three strips -- the land,
// the row of slots, and four squares for whole models -- and the overlay lays the pieces where it wants them.
//
// A model is shown by its own geometry, never a copy of it and never its materials: its visible solid meshes are drawn once
// as their normals and then once more as light, with a line wherever the normal jumps or the model ends. So a model of any
// size costs its own draw calls and one small square, and nothing is worked out from its triangles on the main thread. A
// model new to the projector is taken up a few thousand points a frame, so a freighter targeted for the first time appears in
// pieces over a moment rather than holding a frame while it uploads.
//
// The houses on the land (`holoHouses.ts`) go the same way: one long list of their points drawn as normals behind the land's own
// depth, and then once more as light with their edges found, over the land.
//
// Its few small programs are the only ones there are and are compiled behind the loading screen (`warm`).
import { KeptSpot } from '../../core/keptRecords.ts';
import * as THREE from 'three';
import { COL, COLOURS, parseColour } from '../../core/palette.ts';
import type { HoloHouses, HouseSet } from './holoHouses.ts';
import type { HoloLand } from './holoLand.ts';
import { contourStep, landLift } from './holoLand.ts';
import type { Plate } from './holoPlate.ts';
import { hiltShape, thingFor } from './holoThings.ts';

/** A model's square, how many there are, a slot's square, how many slots, and the land's strip, in the canvas's own dots. */
const SIDE = 264;
const PLACES = 4;
const ROW = 120;
export const MOST_THINGS = 8;
const LAND_H = 400;
const WIDE = SIDE * PLACES;
const HIGH = SIDE + ROW + LAND_H;
/** The squares: your own craft, whoever you are after, and what each hand holds. */
export const SHOT_OWN = 0;
export const SHOT_FOE = 1;
export const SHOT_RIGHT = 2;
export const SHOT_LEFT = 3;

/** Points of a new model taken up in a frame, meshes at most in one, and how often a model is looked over for changes (s). */
const UPTAKE = 24000;
const MESHES_MOST = 260;
const LOOK_AGAIN = 1.5;

const NORMAL_VERT = /* glsl */ `
varying vec3 n;
uniform float jolt, t;
float h1(float x) { return fract(sin(x * 91.7) * 437.5); }
void main() {
  n = normalize(normalMatrix * normal);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // A knock tears it into bands that slip sideways for a moment.
  float b = floor(p.y / p.w * 13.0 + t * 19.0);
  p.x += (h1(b + floor(t * 24.0)) - 0.5) * jolt * p.w;
  gl_Position = p;
}`;
const NORMAL_FRAG = /* glsl */ `
varying vec3 n;
uniform float mark;
void main() {
  vec3 q = gl_FrontFacing ? normalize(n) : -normalize(n);
  gl_FragColor = vec4(q * 0.5 + 0.5, 0.3 + 0.7 * mark);
}`;
const QUAD_VERT = /* glsl */ `
varying vec2 uv2;
uniform vec4 area;
void main() {
  uv2 = area.xy + (position.xy * 0.5 + 0.5) * area.zw;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const LIGHT_FRAG = /* glsl */ `
varying vec2 uv2;
uniform sampler2D seen;
uniform vec2 dot1;
uniform vec3 lit, hot, ink;
uniform float rake, body, line, t, high;
void main() {
  vec4 c = texture2D(seen, uv2);
  vec4 a = texture2D(seen, uv2 + vec2(dot1.x, 0.0)), b = texture2D(seen, uv2 - vec2(dot1.x, 0.0));
  vec4 d = texture2D(seen, uv2 + vec2(0.0, dot1.y)), e = texture2D(seen, uv2 - vec2(0.0, dot1.y));
  float on = step(0.1, c.a), all4 = step(0.1, a.a) * step(0.1, b.a) * step(0.1, d.a) * step(0.1, e.a);
  // Where the surface turns sharply, and where the model ends.
  float turn = length(a.xyz - b.xyz) + length(d.xyz - e.xyz);
  float edge = max(smoothstep(0.34, 0.9, turn) * all4, (1.0 - all4) * 0.9) * line;
  float f = 1.0 - abs(c.z * 2.0 - 1.0);
  f = f * f * 0.9;
  float s = clamp((c.a - 0.3) / 0.7, 0.0, 1.0);
  float l = 1.0 - rake + rake * smoothstep(0.3, 0.6, abs(fract(uv2.y * high - t * 1.1) - 0.5) * 2.0);
  vec3 q = mix(lit, hot, s);
  q = mix(q, ink, f * 0.25);
  float w = min(1.0, body + 0.62 * f + 0.28 * s) * l;
  q = mix(q, mix(lit, ink, 0.45 * (1.0 - s)), edge * (1.0 - 0.6 * s));
  w = max(w, edge * 0.92) * on;
  gl_FragColor = vec4(q * w, w);
}`;
const LAND_VERT = /* glsl */ `
uniform sampler2D tall;
uniform vec4 area, at;
uniform float reach, lift, base, t, tear;
varying vec2 w, d;
varying float hh;
float h1(float x) { return fract(sin(x * 91.7) * 437.5); }
void main() {
  d = position.xz;
  float r = d.x, f = -d.y;
  // The game's own frame: facing its heading, right is the heading's own turned a quarter back.
  w = at.xy + vec2(-r * at.z + f * at.w, r * at.w + f * at.z) * reach;
  hh = texture2D(tall, (w - area.xy) / area.z).r;
  vec3 p = vec3(d.x, clamp((hh - base) * lift / reach, -0.3, 0.3), d.y);
  p.x += (h1(floor(d.y * 7.0) + floor(t * 26.0)) - 0.5) * tear * 0.16;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const LAND_FRAG = /* glsl */ `
uniform sampler2D tall;
uniform vec4 area;
uniform float step1, reach;
uniform vec3 lit, ink, dark, fade;
varying vec2 w, d;
varying float hh;
float H(vec2 p) { return texture2D(tall, (p - area.xy) / area.z).r; }
void main() {
  float r = length(d);
  if (r > 1.0) discard;
  // Past what has been read there is nothing to show, and not the last of it smeared outward.
  vec2 k = abs((w - area.xy) / area.z - 0.5);
  float known = 1.0 - smoothstep(0.47, 0.498, max(k.x, k.y));
  float e = reach * 0.018;
  float sx = H(w + vec2(e, 0.0)) - H(w - vec2(e, 0.0)), sz = H(w + vec2(0.0, e)) - H(w - vec2(0.0, e));
  float s = clamp(0.5 - (sx + sz) / (2.0 * e) * 1.1, 0.0, 1.0), steep = clamp(length(vec2(sx, sz)) / (2.0 * e) * 1.4, 0.0, 1.0);
  // The lines of equal height, every fifth one bolder, each let go where they would run together.
  float q = hh / step1, aa = max(fwidth(q), 1e-4);
  float thin = (1.0 - smoothstep(0.5, 1.5, abs(fract(q - 0.5) - 0.5) / aa)) * (1.0 - smoothstep(0.25, 0.6, aa));
  float q5 = q / 5.0, a5 = max(fwidth(q5), 1e-4);
  float bold = (1.0 - smoothstep(0.6, 1.8, abs(fract(q5 - 0.5) - 0.5) / a5)) * (1.0 - smoothstep(0.2, 0.5, a5));
  // Clear at your feet and gathering toward the far side.
  float rim = 1.0 - smoothstep(0.8, 1.0, r), o = mix(fade.x, fade.y, smoothstep(-0.1, 1.0, 0.5 - 0.5 * d.y));
  vec3 c = mix(dark, lit, 0.34 + 0.6 * s);
  c = mix(c, lit, thin * 0.75);
  c = mix(c, ink, bold * 0.4);
  float a = min((0.4 + 0.24 * s + 0.18 * steep + 0.22 * thin + 0.24 * bold) * o * rim * fade.z * known, 0.84);
  gl_FragColor = vec4(c * a, a * 0.86);
}`;

/** A house's point: turned into the plate as the land's are, standing on the land as it is drawn, as tall over its foot as it is. */
const HOUSE_VERT = /* glsl */ `
attribute vec4 stand;
attribute vec3 face;
uniform vec4 at;
uniform vec2 from;
uniform float reach, lift, base, rise, t, tear;
varying vec3 n;
varying vec2 d;
float h1(float x) { return fract(sin(x * 91.7) * 437.5); }
void main() {
  vec2 w = from + stand.xz - at.xy;
  d = vec2(w.y * at.w - w.x * at.z, -(w.x * at.w + w.y * at.z)) / reach;
  vec3 p = vec3(d.x, clamp((stand.w - base) * lift / reach, -0.3, 0.3) + stand.y * rise / reach, d.y);
  p.x += (h1(floor(d.y * 7.0) + floor(t * 26.0)) - 0.5) * tear * 0.16;
  n = mat3(viewMatrix) * vec3(face.z * at.w - face.x * at.z, face.y, -(face.x * at.w + face.z * at.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const HOUSE_FRAG = /* glsl */ `
varying vec3 n;
varying vec2 d;
uniform vec3 fade;
void main() {
  float r = length(d);
  if (r > 0.985) discard;
  vec3 q = gl_FrontFacing ? normalize(n) : -normalize(n);
  // Strong where the land is faint: fainter only at your feet and let go at the rim.
  float o = (1.0 - smoothstep(0.86, 0.985, r)) * mix(0.62, 1.0, smoothstep(-0.1, 0.9, 0.5 - 0.5 * d.y)) * min(1.0, fade.z);
  gl_FragColor = vec4(q * 0.5 + 0.5, 0.1 + 0.9 * o);
}`;
const HOUSE_LIGHT = /* glsl */ `
varying vec2 uv2;
uniform sampler2D seen;
uniform vec2 dot1;
uniform vec3 lit, ink, dark;
void main() {
  vec4 c = texture2D(seen, uv2);
  if (c.a < 0.05) discard;
  vec4 a = texture2D(seen, uv2 + vec2(dot1.x, 0.0)), b = texture2D(seen, uv2 - vec2(dot1.x, 0.0));
  vec4 e = texture2D(seen, uv2 + vec2(0.0, dot1.y)), f = texture2D(seen, uv2 - vec2(0.0, dot1.y));
  float all4 = step(0.05, a.a) * step(0.05, b.a) * step(0.05, e.a) * step(0.05, f.a);
  float turn = length(a.xyz - b.xyz) + length(e.xyz - f.xyz);
  float edge = max(smoothstep(0.3, 0.85, turn) * all4, (1.0 - all4) * 0.8);
  vec3 n = normalize(c.xyz * 2.0 - 1.0);
  float l = 0.5 + 0.5 * dot(n, normalize(vec3(-0.45, 0.8, 0.4)));
  float o = clamp((c.a - 0.1) / 0.9, 0.0, 1.0);
  vec3 q = mix(mix(dark, lit, 0.3 + 0.7 * l), mix(lit, ink, 0.55), edge);
  float w = mix(0.5 + 0.24 * l, 0.95, edge) * o;
  gl_FragColor = vec4(q * w, w);
}`;

/** One mesh of a model being shown: the game's own, and the one that draws its normals here. */
interface Piece {
  of: THREE.Mesh;
  by: THREE.Mesh;
}

/** A model as the projector knows it. */
interface Known {
  root: THREE.Object3D;
  group: THREE.Group;
  pieces: Piece[];
  /** How many of them have been taken up. */
  up: number;
  mid: THREE.Vector3;
  r: number;
  long: THREE.Vector3;
  looked: number;
  sign: number;
}

/** What a shot is drawn with: a kept record each caller fills. */
export interface ShotLook {
  /** Palette indices: what it is lit in, and what its hurt parts turn to. */
  colour: number;
  hot: number;
  /** How far it is leant toward you, in radians. */
  lean: number;
  /** 0 to 1: how badly the whole of it is hurt, and how hard it was just struck. */
  mark: number;
  jolt: number;
  /** How solid its faces are, and how strong its lines. */
  body: number;
  line: number;
  rake: number;
}

const tmpA = new THREE.Matrix4();
const tmpBox = new THREE.Box3();
const allBox = new THREE.Box3();
const tmpV = new THREE.Vector3();
const tmpTo = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const UPRIGHT = new THREE.Vector3(0, 1, 0);

/** The first `n` numbers of a list are to be handed to the card again. */
function rewrite(a: THREE.BufferAttribute, n: number): void {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n);
  a.needsUpdate = true;
}

/** Raw numbers as the page has them: the canvas is laid on the page, so nothing here is in the renderer's linear light. */
function paint(c: THREE.Color, colour: number): void {
  const n = parseColour(COLOURS[colour]) ?? 0xffffff;
  c.r = ((n >> 16) & 255) / 255;
  c.g = ((n >> 8) & 255) / 255;
  c.b = (n & 255) / 255;
}

/** What the land is asked to be drawn by (`drawLand`): where, which way, its height there, how far, how strong and how torn. */
class LandAsked extends KeptSpot {
  heading = 0.5;
  base = 0.5;
  reach = 0.5;
  most = 0.5;
  tear = 0.5;
}

export class HoloProjector {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: THREE.WebGLRenderer;
  private readonly seen: THREE.WebGLRenderTarget;
  private readonly normals: THREE.ShaderMaterial;
  private readonly light: THREE.ShaderMaterial;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private readonly quadArea = new THREE.Vector4();

  private readonly shotScene = new THREE.Scene();
  private readonly shotCam = new THREE.PerspectiveCamera(22, 1, 0.5, 20);
  private readonly lean = new THREE.Group();
  private readonly holder = new THREE.Group();
  private readonly known = new WeakMap<THREE.Object3D, Known>();
  private shown: Known | null = null;
  /** Geometry this context already holds, so a model looked over again is not taken up a second time. */
  private readonly taken = new WeakSet<THREE.BufferGeometry>();

  private readonly rowScene = new THREE.Scene();
  private readonly rowCam = new THREE.OrthographicCamera(-0.5, MOST_THINGS - 0.5, 0.5, -0.5, -10, 10);
  private readonly things: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; id: string; solid: boolean; model: THREE.Object3D | null; real: THREE.Group }[] = [];

  private readonly landScene = new THREE.Scene();
  private readonly landCam = new THREE.PerspectiveCamera(26, WIDE / LAND_H, 0.05, 30);
  private readonly landU;
  private readonly landMat: THREE.ShaderMaterial;
  private readonly landFirst: THREE.ShaderMaterial;
  private tall: THREE.DataTexture | null = null;
  private tallVersion = -1;
  private tallOf: HoloLand | null = null;
  /** How many of the strip's dots one length of the plate makes at one length off, as it was last drawn. */
  private landF = 900;
  /** What the land was last drawn from, so a still frame draws it not at all. */
  private readonly landKey = new Float64Array(12).fill(Number.NaN);
  private readonly landNext = new Float64Array(12);
  private landDirty = true;
  /** The houses on it: a mesh for each of their two lists, the normals they are first drawn as, and the light those are made. */
  private readonly houseScene = new THREE.Scene();
  private readonly houseSeen: THREE.WebGLRenderTarget;
  private readonly houseMat: THREE.ShaderMaterial;
  private readonly houseLight: THREE.ShaderMaterial;
  private readonly houseQuad = new THREE.Scene();
  private readonly houseFrom = new THREE.Vector2();
  private readonly houseMeshes = new Map<HouseSet, { mesh: THREE.Mesh; made: number; version: number }>();
  private houseShown: THREE.Mesh | null = null;
  /** A hilt of ours, for a saber with no model of its own. */
  readonly hilt = new THREE.Group();
  /** Draws made this frame, for the console. */
  draws = 0;
  failed = false;
  /** Its programs are built: nothing is drawn with it before. */
  ready = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WIDE;
    this.canvas.height = HIGH;
    // Kept between frames: the land is drawn only when it has changed, and laid on the overlay on every one.
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.gl.setPixelRatio(1);
    this.gl.setSize(WIDE, HIGH, false);
    this.gl.setClearColor(0x000000, 0);
    this.gl.autoClear = false;
    this.gl.setScissorTest(true);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      // The display goes on with its flat shapes; the browser gives the context back or it does not.
      e.preventDefault();
      this.failed = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.failed = false;
      this.landDirty = true;
      this.tallVersion = -1;
    });
    this.seen = new THREE.WebGLRenderTarget(WIDE, SIDE + ROW, { depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.seen.scissorTest = true;
    this.normals = new THREE.ShaderMaterial({ uniforms: { mark: { value: 0 }, jolt: { value: 0 }, t: { value: 0 } }, vertexShader: NORMAL_VERT, fragmentShader: NORMAL_FRAG, side: THREE.DoubleSide, blending: THREE.NoBlending });
    this.light = new THREE.ShaderMaterial({
      uniforms: { seen: { value: this.seen.texture }, dot1: { value: new THREE.Vector2(1.15 / WIDE, 1.15 / (SIDE + ROW)) }, area: { value: this.quadArea }, lit: { value: new THREE.Color() }, hot: { value: new THREE.Color() }, ink: { value: new THREE.Color() }, rake: { value: 0.26 }, body: { value: 0.36 }, line: { value: 0.8 }, t: { value: 0 }, high: { value: 46 } },
      vertexShader: QUAD_VERT,
      fragmentShader: LIGHT_FRAG,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.light);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    this.shotCam.position.z = 5.6;
    this.shotScene.add(this.lean);
    this.lean.add(this.holder);

    this.landU = {
      tall: { value: null as THREE.DataTexture | null },
      area: { value: new THREE.Vector4(0, 0, 1, 1) },
      at: { value: new THREE.Vector4(0, 0, 1, 0) },
      reach: { value: 1 },
      lift: { value: 1 },
      base: { value: 0 },
      step1: { value: 1 },
      lit: { value: new THREE.Color() },
      ink: { value: new THREE.Color() },
      dark: { value: new THREE.Color() },
      fade: { value: new THREE.Vector3(0.3, 0.9, 1) },
      t: { value: 0 },
      tear: { value: 0 },
    };
    this.landMat = new THREE.ShaderMaterial({ uniforms: this.landU, vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    // Its near side hides its far one: the same shape first with no colour at all.
    this.landFirst = new THREE.ShaderMaterial({ uniforms: this.landU, vertexShader: LAND_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const geo = plateMesh();
    const a = new THREE.Mesh(geo, this.landFirst);
    const b = new THREE.Mesh(geo, this.landMat);
    a.frustumCulled = false;
    b.frustumCulled = false;
    b.renderOrder = 1;
    this.landScene.add(a, b);
    // The houses: behind the land's own depth, so a hill hides what stands behind it.
    const hide = new THREE.Mesh(geo, this.landFirst);
    hide.frustumCulled = false;
    hide.renderOrder = -1;
    this.houseScene.add(hide);
    this.houseSeen = new THREE.WebGLRenderTarget(WIDE, LAND_H, { depthBuffer: true, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    const H = this.landU;
    this.houseMat = new THREE.ShaderMaterial({ uniforms: { at: H.at, from: { value: this.houseFrom }, reach: H.reach, lift: H.lift, base: H.base, rise: { value: HOUSE_RISE }, t: H.t, tear: H.tear, fade: H.fade }, vertexShader: HOUSE_VERT, fragmentShader: HOUSE_FRAG, side: THREE.DoubleSide, blending: THREE.NoBlending });
    this.houseLight = new THREE.ShaderMaterial({
      uniforms: { seen: { value: this.houseSeen.texture }, dot1: { value: new THREE.Vector2(1.1 / WIDE, 1.1 / LAND_H) }, area: { value: new THREE.Vector4(0, 0, 1, 1) }, lit: H.lit, ink: H.ink, dark: H.dark },
      vertexShader: QUAD_VERT,
      fragmentShader: HOUSE_LIGHT,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const over = new THREE.Mesh(quad.geometry, this.houseLight);
    over.frustumCulled = false;
    this.houseQuad.add(over);
    this.hilt.add(new THREE.Mesh(hiltShape(), new THREE.MeshStandardMaterial()));
    this.hilt.updateMatrixWorld(true);
    this.repaint();
  }

  /** A theme switched: the land's three colours are read again, and it is drawn again; and the light in a model's edges, which is the interface's own ink and never white. */
  repaint(): void {
    paint(this.light.uniforms.ink.value as THREE.Color, COL.ink);
    paint(this.landU.lit.value, COL.accent);
    paint(this.landU.ink.value, COL.ink);
    paint(this.landU.dark.value, COL.void);
    this.landDirty = true;
  }

  /** Every program it has, built before a frame asks for one. Called once, behind the loading screen. */
  async warm(): Promise<void> {
    const probe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.normals);
    this.holder.add(probe);
    const house = new THREE.Mesh(houseGeometry(new Float32Array(12), new Int8Array(12), new Uint32Array([0, 1, 2])), this.houseMat);
    house.frustumCulled = false;
    this.houseScene.add(house);
    try {
      await this.gl.compileAsync(this.shotScene, this.shotCam);
      await this.gl.compileAsync(this.quadScene, this.quadCam);
      await this.gl.compileAsync(this.landScene, this.landCam);
      await this.gl.compileAsync(this.houseScene, this.landCam);
      await this.gl.compileAsync(this.houseQuad, this.quadCam);
      this.ready = true;
    } catch (e) {
      console.warn('the hologram projector could not build its programs; the display goes on without it', e);
      this.failed = true;
    } finally {
      this.holder.remove(probe);
      probe.geometry.dispose();
      this.houseScene.remove(house);
      house.geometry.dispose();
    }
  }

  /** A frame: the display's own clock is in `now`, and everything here goes by it. */
  begin(): void {
    this.draws = 0;
  }
  now = 0.5;
  /** How far the slot's thing now being set has risen, 0 to 1. */
  up = 0.5;
  /** Where you are on the land, which way the map is turned, the height it is drawn about, how far its rim is, how strong the player has it and how hard you were just struck: written before `drawLand`. */
  readonly asked = new LandAsked();

  // --- the land ------------------------------------------------------------------------------------------------------

  /**
   * The land seen as the plate is held, from `asked`. Nothing is drawn while nothing it is drawn from has moved far enough
   * to show.
   */
  drawLand(land: HoloLand, plate: Plate, houses: HoloHouses | null = null): void {
    if (this.failed || !land.version) return;
    const { x, z, heading, base, reach, most, tear } = this.asked;
    const t = this.now;
    if (land !== this.tallOf || land.version !== this.tallVersion) this.takeLand(land);
    this.takeHouses(houses);
    const s = Math.sin(heading);
    const c = Math.cos(heading);
    // The plate's middle is some way ahead of you when you stand back from it.
    const mx = x + s * plate.off * reach;
    const mz = z + c * plate.off * reach;
    const torn = tear > 0.01 ? Math.floor(t * 26) + 1 : 0;
    const q = reach / 1400;
    const k = this.landNext;
    k[0] = Math.round(mx / q);
    k[1] = Math.round(mz / q);
    k[2] = Math.round(heading * 900);
    k[3] = Math.round(base / q);
    k[4] = reach;
    k[5] = Math.round(most * 200);
    k[6] = torn;
    k[7] = Math.round(tear * 30);
    k[8] = plate.tip;
    k[9] = plate.away;
    k[10] = plate.near;
    k[11] = plate.far;
    const was = this.landKey;
    let same = !this.landDirty;
    for (let i = 0; i < k.length; i++) {
      if (was[i] === k[i]) continue;
      was[i] = k[i];
      same = false;
    }
    if (same) return;
    this.landDirty = false;
    const u = this.landU;
    u.area.value.set(land.x0, land.z0, land.span, 1 / land.n);
    u.at.value.set(mx, mz, c, s);
    u.reach.value = reach;
    u.lift.value = landLift(reach);
    u.base.value = base;
    u.step1.value = contourStep(reach);
    u.fade.value.set(plate.near, plate.far, most);
    u.t.value = t % 64;
    u.tear.value = tear;
    const a = (plate.tip * Math.PI) / 180;
    const away = plate.away;
    const top = plate.tip > 80;
    const f = 0.92 * Math.min(WIDE * 0.5 * Math.sqrt(away * away - 1), (LAND_H * 0.5) / (top ? 1 / (away - 0.02) : Math.sin(a) / (away - Math.cos(a)) + 0.1 / away));
    this.landF = f;
    const cam = this.landCam;
    cam.fov = (2 * Math.atan(LAND_H / 2 / f) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    cam.position.set(0, Math.sin(a) * away, Math.cos(a) * away);
    cam.up.set(0, top ? 0 : 1, top ? -1 : 0);
    cam.lookAt(0, 0, 0);
    const built = this.houseShown !== null;
    if (built) {
      this.gl.setRenderTarget(this.houseSeen);
      this.gl.clear();
      this.gl.render(this.houseScene, cam);
      this.draws++;
    }
    this.gl.setRenderTarget(null);
    this.gl.setViewport(0, SIDE + ROW, WIDE, LAND_H);
    this.gl.setScissor(0, SIDE + ROW, WIDE, LAND_H);
    this.gl.clear();
    this.gl.render(this.landScene, cam);
    this.draws++;
    if (built) {
      this.gl.render(this.houseQuad, this.quadCam);
      this.draws++;
    }
  }

  /** The houses as they now stand: the list being shown is the one drawn, its arrays handed to the card when it was filled. */
  private takeHouses(houses: HoloHouses | null): void {
    const s = houses?.shown ?? null;
    const on = s !== null && s.version > 0 && s.corners > 0;
    let mesh: THREE.Mesh | null = null;
    if (on) {
      let h = this.houseMeshes.get(s);
      if (!h || h.made !== s.made) {
        if (h) {
          this.houseScene.remove(h.mesh);
          h.mesh.geometry.dispose();
        }
        h = { mesh: new THREE.Mesh(houseGeometry(s.at, s.normal, s.index), this.houseMat), made: s.made, version: -1 };
        h.mesh.frustumCulled = false;
        h.mesh.visible = false;
        this.houseScene.add(h.mesh);
        this.houseMeshes.set(s, h);
      }
      if (h.version !== s.version) {
        h.version = s.version;
        const g = h.mesh.geometry;
        rewrite(g.attributes.stand as THREE.BufferAttribute, s.points * 4);
        rewrite(g.attributes.face as THREE.BufferAttribute, s.points * 4);
        rewrite(g.index!, s.corners);
        g.setDrawRange(0, s.corners);
        this.houseFrom.set(s.x0, s.z0);
        this.landDirty = true;
      }
      mesh = h.mesh;
    }
    if (mesh === this.houseShown) return;
    if (this.houseShown) this.houseShown.visible = false;
    if (mesh && s) {
      mesh.visible = true;
      this.houseFrom.set(s.x0, s.z0);
    }
    this.houseShown = mesh;
    this.landDirty = true;
  }

  private takeLand(land: HoloLand): void {
    if (!this.tall || this.tall.image.width !== land.n) {
      this.tall?.dispose();
      this.tall = new THREE.DataTexture(new Uint16Array(land.n * land.n), land.n, land.n, THREE.RedFormat, THREE.HalfFloatType);
      this.tall.minFilter = THREE.LinearFilter;
      this.tall.magFilter = THREE.LinearFilter;
      this.tall.unpackAlignment = 1;
      this.landU.tall.value = this.tall;
    }
    const to = this.tall.image.data as unknown as Uint16Array;
    const from = land.data;
    for (let i = 0; i < to.length; i++) to[i] = THREE.DataUtils.toHalfFloat(from[i]);
    this.tall.needsUpdate = true;
    this.tallOf = land;
    this.tallVersion = land.version;
    this.landDirty = true;
  }

  /** Lay the land on the overlay about the plate's middle. */
  layLand(c: ProjectorCanvas, plate: Plate): void {
    const k = plate.k / this.landF;
    const w = WIDE * k;
    const h = LAND_H * k;
    c.at(plate.cx - w / 2, plate.cy - h / 2, w).tall(h, 0).faint(1).image(this.canvas, 0, 0, WIDE, LAND_H);
  }

  // --- the slots -----------------------------------------------------------------------------------------------------

  /**
   * One slot's thing for this frame, risen as far as `up`: `hot` is whether it is switched on, and `model` any loaded
   * model to show in place of the drawn shape (the real item, where there is one).
   */
  setThing(i: number, id: string, hot: boolean, model: THREE.Object3D | null = null): void {
    if (i >= MOST_THINGS) return;
    const { up, now: t } = this;
    let q = this.things[i];
    if (!q) {
      const mat = this.normals.clone();
      q = { mesh: new THREE.Mesh(undefined, mat), mat, id: '', solid: false, model: null, real: new THREE.Group() };
      q.mesh.add(q.real);
      q.mesh.position.x = i;
      q.mesh.frustumCulled = false;
      this.rowScene.add(q.mesh);
      this.things[i] = q;
    }
    if (q.id !== id || q.model !== model) {
      q.id = id;
      q.model = model;
      q.real.clear();
      if (model) {
        // Its solid meshes as they stand, in this slot's own material, sized to the slot; taken once, so it does not move.
        const m = blank(model);
        tmpA.copy(model.matrixWorld).invert();
        allBox.makeEmpty();
        gather(model, m, q.mat);
        for (const p of m.pieces) p.by.matrix.multiplyMatrices(tmpA, p.of.matrixWorld);
        measure(m);
        m.group.position.copy(m.mid).multiplyScalar(-11 / m.r);
        m.group.scale.setScalar(11 / m.r);
        q.real.add(m.group);
        q.mesh.geometry = NOTHING;
        q.solid = true;
      } else {
        const shape = thingFor(id);
        q.mesh.geometry = shape.geo;
        q.solid = shape.solid;
      }
    }
    const m = q.mesh;
    m.visible = up > 0.02;
    m.scale.set(1 / 27, up / 27, 1 / 27);
    m.position.y = -(1 - up) * 0.37;
    // A thing turns; a sign sways, and spins once as it comes back.
    m.rotation.set(q.solid ? 0.26 : 0.16, q.solid ? t * 0.5 + i : Math.sin(t * 0.9 + i * 0.6) * 0.17 + (1 - up) * 2.6, 0);
    q.mat.uniforms.mark.value = hot ? 1 : 0;
    q.mat.uniforms.jolt.value = up < 0.98 ? 0.02 : 0;
    q.mat.uniforms.t.value = t % 64;
  }

  drawThings(n: number): void {
    if (this.failed) return;
    for (let i = n; i < this.things.length; i++) this.things[i].mesh.visible = false;
    const rt = this.seen;
    const wide = ROW * MOST_THINGS;
    rt.viewport.set(0, SIDE, wide, ROW);
    rt.scissor.set(0, SIDE, wide, ROW);
    this.gl.setRenderTarget(rt);
    this.gl.clear();
    this.gl.render(this.rowScene, this.rowCam);
    const u = this.light.uniforms;
    paint(u.lit.value as THREE.Color, COL.accent);
    paint(u.hot.value as THREE.Color, COL.hot);
    u.rake.value = 0.1;
    u.body.value = 0.58;
    u.line.value = 0.9;
    u.high.value = 60;
    this.finish(0, SIDE, wide, ROW);
  }

  /** A slot's thing onto the overlay, where that was told (`HudCanvas.at`). */
  putThing(c: ProjectorCanvas, i: number): void {
    c.image(this.canvas, i * ROW, LAND_H, ROW, ROW);
  }

  // --- whole models --------------------------------------------------------------------------------------------------

  /**
   * Draw a model on square `i`, turned by `turn` (the eye's own frame) and leant toward you. Its own geometry is used where
   * it stands; flames, glass, effects and anything drawn many times over are left out. Answers whether there was anything to
   * draw yet.
   */
  shot(i: number, root: THREE.Object3D, turn: THREE.Quaternion, look: ShotLook): boolean {
    if (this.failed) return false;
    const m = this.of(root);
    if (!m.pieces.length) return false;
    if (this.shown !== m) {
      if (this.shown) this.holder.remove(this.shown.group);
      this.holder.add(m.group);
      this.shown = m;
    }
    // Where each piece is now under the root: wings move.
    tmpA.copy(root.matrixWorld).invert();
    let took = 0;
    for (let k = 0; k < m.pieces.length; k++) {
      const p = m.pieces[k];
      if (k >= m.up) {
        const geo = p.of.geometry;
        if (!this.taken.has(geo)) {
          if (took >= UPTAKE) {
            p.by.visible = false;
            continue;
          }
          took += geo.attributes.position?.count ?? 0;
          this.taken.add(geo);
        }
        m.up = k + 1;
      }
      p.by.matrix.multiplyMatrices(tmpA, p.of.matrixWorld);
      p.by.visible = true;
    }
    m.group.position.copy(m.mid).multiplyScalar(-1);
    this.holder.quaternion.copy(turn);
    this.lean.rotation.x = look.lean;
    this.lean.scale.setScalar(1 / m.r);
    const n = this.normals.uniforms;
    n.mark.value = look.mark;
    n.jolt.value = look.jolt;
    n.t.value = this.now % 64;
    const rt = this.seen;
    rt.viewport.set(i * SIDE, 0, SIDE, SIDE);
    rt.scissor.set(i * SIDE, 0, SIDE, SIDE);
    this.gl.setRenderTarget(rt);
    this.gl.clear();
    this.gl.render(this.shotScene, this.shotCam);
    const u = this.light.uniforms;
    paint(u.lit.value as THREE.Color, look.colour);
    paint(u.hot.value as THREE.Color, look.hot);
    u.rake.value = look.rake;
    u.body.value = look.body;
    u.line.value = look.line;
    u.high.value = 68;
    this.finish(i * SIDE, 0, SIDE, SIDE);
    return true;
  }

  /** A square onto the overlay, where that was told. */
  put(c: ProjectorCanvas, i: number): void {
    c.image(this.canvas, i * SIDE, LAND_H + ROW, SIDE, SIDE);
  }

  /**
   * How a held thing is turned to lie along the screen, its far end toward (dx, dy) as the page has them, with `sway` turning
   * it about the screen's upright: those first (`along`), then the turn for a thing. A hilt stands along its own Y with the
   * blade's end up, as the rack's all do; anything else lies along its own longest side, and the end farther from the grip it
   * is held at is the far one. One kept turn.
   */
  along(dx: number, dy: number, sway: number): this {
    this.dx = dx;
    this.dy = dy;
    this.sway = sway;
    return this;
  }
  private dx = 0.5;
  private dy = 0.5;
  private sway = 0.5;
  turnAlong(root: THREE.Object3D, hilt: boolean): THREE.Quaternion {
    const m = this.of(root);
    if (hilt) tmpV.set(0, 1, 0);
    else tmpV.copy(m.long).multiplyScalar(m.mid.dot(m.long) < 0 ? -1 : 1);
    tmpTo.set(this.dx, -this.dy, 0).normalize();
    this.lies.setFromUnitVectors(tmpV, tmpTo);
    return this.lies.premultiply(tmpQ.setFromAxisAngle(hilt ? tmpTo : UPRIGHT, this.sway));
  }
  private readonly lies = new THREE.Quaternion();

  /** The normals of one region made light, onto the same region of the canvas. */
  private finish(x: number, y: number, w: number, h: number): void {
    this.quadArea.set(x / WIDE, y / (SIDE + ROW), w / WIDE, h / (SIDE + ROW));
    this.light.uniforms.t.value = this.now % 64;
    this.gl.setRenderTarget(null);
    this.gl.setViewport(x, y, w, h);
    this.gl.setScissor(x, y, w, h);
    this.gl.render(this.quadScene, this.quadCam);
    this.draws += 2;
  }

  /** The model as it is known here, looked over again now and then for what has been hung on it or taken off. */
  private of(root: THREE.Object3D): Known {
    const t = this.now;
    let m = this.known.get(root);
    if (m && t - m.looked < LOOK_AGAIN && t >= m.looked) return m;
    const sign = signOf(root);
    if (m && m.sign === sign) {
      m.looked = t;
      return m;
    }
    const fresh = m ?? blank(root);
    fresh.looked = t;
    fresh.sign = sign;
    fresh.group.clear();
    fresh.pieces.length = 0;
    fresh.up = 0;
    tmpA.copy(root.matrixWorld).invert();
    allBox.makeEmpty();
    gather(root, fresh, this.normals);
    measure(fresh);
    this.known.set(root, fresh);
    m = fresh;
    return m;
  }

  dispose(): void {
    this.seen.dispose();
    this.houseSeen.dispose();
    for (const h of this.houseMeshes.values()) h.mesh.geometry.dispose();
    this.tall?.dispose();
    this.gl.dispose();
  }
}

const NOTHING = new THREE.BufferGeometry();
/** How much taller than it is a house is drawn: as it stands. */
const HOUSE_RISE = 1;

/** The houses' one long list as a geometry. (Its `position` is the same numbers, which three asks every geometry for.) */
function houseGeometry(stand: Float32Array, face: Int8Array, index: Uint32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(stand, 4);
  g.setAttribute('position', at);
  g.setAttribute('stand', at);
  g.setAttribute('face', new THREE.BufferAttribute(face, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

function blank(root: THREE.Object3D): Known {
  return { root, group: new THREE.Group(), pieces: [], up: 0, mid: new THREE.Vector3(), r: 1, long: new THREE.Vector3(0, 0, 1), looked: -1, sign: 0 };
}

/** The middle, the size and the long way of what `gather` has just walked, out of the box it left. */
function measure(m: Known): void {
  if (allBox.isEmpty()) return;
  allBox.getCenter(m.mid);
  allBox.getSize(tmpV);
  m.r = tmpV.length() / 2 || 1;
  if (tmpV.x >= tmpV.y && tmpV.x >= tmpV.z) m.long.set(1, 0, 0);
  else if (tmpV.y >= tmpV.z) m.long.set(0, 1, 0);
  else m.long.set(0, 0, 1);
}

/** What it lays its pictures on: the part of `HudCanvas` this needs. */
export interface ProjectorCanvas {
  at(x: number, y: number, reach: number): this;
  tall(height: number, turn: number): this;
  faint(alpha: number): this;
  image(pic: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): void;
}

/** Whether a mesh is part of the solid thing: not a flame, a pane, a glow, a shadow's stand-in or one of many. */
function solidMesh(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; isSkinnedMesh?: boolean };
  if (!m.isMesh || m.isInstancedMesh || m.isBatchedMesh || m.isSkinnedMesh) return false;
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  if (!mat || mat.transparent || mat.visible === false || mat.colorWrite === false || (mat as THREE.Material & { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial) return false;
  const a = m.geometry?.attributes;
  return !!a?.position && !!a.normal;
}

/** The visible solid meshes under a root, and the box round them in its frame. Nothing under something hidden is taken. */
function gather(o: THREE.Object3D, m: Known, by: THREE.Material): void {
  if (!o.visible && o !== m.root) return;
  if (solidMesh(o) && m.pieces.length < MESHES_MOST) {
    const mesh = new THREE.Mesh(o.geometry, by);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    m.group.add(mesh);
    m.pieces.push({ of: o, by: mesh });
    // Its own box, or the sphere the renderer already worked out to cull it by: never a walk of its points if one is there.
    if (!o.geometry.boundingBox && !o.geometry.boundingSphere) o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox) tmpBox.copy(o.geometry.boundingBox);
    else if (o.geometry.boundingSphere) o.geometry.boundingSphere.getBoundingBox(tmpBox);
    allBox.union(tmpBox.applyMatrix4(tmpB.multiplyMatrices(tmpA, o.matrixWorld)));
  }
  for (const c of o.children) gather(c, m, by);
}
const tmpB = new THREE.Matrix4();

/** A number that changes when what is hung under a root, or whether it shows, does. */
function signOf(o: THREE.Object3D): number {
  let s = 0;
  // (Kept to thirty bits: a whole number no larger is handed back as it is, and a larger one is a number made at every piece of a ship.)
  if (solidMesh(o)) s = (Math.imul(o.geometry.id, 31) + 1) & 0x3fffffff;
  for (const c of o.children) if (c.visible) s = (Math.imul(s, 33) + signOf(c)) & 0x3fffffff;
  return s;
}

/** The plate as a round mesh, finer toward its middle where you are. */
function plateMesh(): THREE.BufferGeometry {
  const rings = 46;
  const spokes = 120;
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < spokes; j++) {
      const r = Math.pow(i / rings, 0.9);
      const a = (j / spokes) * Math.PI * 2;
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    }
  }
  const at = (i: number, j: number) => (i ? 1 + (i - 1) * spokes + (j % spokes) : 0);
  for (let j = 0; j < spokes; j++) idx.push(0, at(1, j), at(1, j + 1));
  for (let i = 1; i < rings; i++) for (let j = 0; j < spokes; j++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}
