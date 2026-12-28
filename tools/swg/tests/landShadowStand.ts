// A made-up land for the land's shadow (`landShadow.test.ts`), and the card's own walk and read over it, run in node from the text
// the card is handed (`wgslRun.ts`). Not a test itself.
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { StorageBufferAttribute } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { computeOf, fragmentOf, picturesOf } from './wgslBuild.ts';
import { programOf } from './wgslRun.ts';
import type { LandSource, LandHeights as Heights } from '../../../src/world/landShadow/landHeights.ts';
import type { LandRounds, LandSheets } from '../../../src/world/landShadow/landRules.ts';
import type { LandCard } from '../../../src/world/landShadow/landShadow.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
export const RULES = (await import(at('world/landShadow/landRules.ts'))) as typeof import('../../../src/world/landShadow/landRules.ts');
export const { LandHeights } = (await import(at('world/landShadow/landHeights.ts'))) as typeof import('../../../src/world/landShadow/landHeights.ts');
export const { LandBlockers } = (await import(at('world/landShadow/landBlockers.ts'))) as typeof import('../../../src/world/landShadow/landBlockers.ts');
export const { LandFrame, LandShadow } = (await import(at('world/landShadow/landShadow.ts'))) as typeof import('../../../src/world/landShadow/landShadow.ts');
export const CARD = (await import(at('core/gpu/landShadowGpu.ts'))) as typeof import('../../../src/core/gpu/landShadowGpu.ts');
const { chainMaterial, chainMesh } = (await import(at('core/gpu/gpuChain.ts'))) as Any;
const { bakeGroundN, liveTexture } = (await import(at('core/gpu/gpuGround.ts'))) as typeof import('../../../src/core/gpu/gpuGround.ts');

/** A land of rolling hills with a range of mountains across it and a lone cone, in the game's own data's frame: 9.2 km of it finely, 49 km coarsely. */
export function madeLand(centre = { x: 120, z: -340 }): LandSource {
  const y = (x: number, z: number): number =>
    40 * Math.sin(x / 700) * Math.cos(z / 900) + 8 * Math.sin(x / 90 + z / 130) + 420 * Math.exp(-(((x * 0.8 + z * 0.6 - 2600) / 420) ** 2)) * (0.7 + 0.3 * Math.sin((z * 0.8 - x * 0.6) / 500)) + 260 * Math.max(0, 1 - Math.hypot(x + 1500, z - 900) / 500) + 700 * Math.exp(-(((x + 14000) / 1500) ** 2));
  const fine = { x0: centre.x - 4608, z0: centre.z - 4608, step: 8, nx: 1153, nz: 1153 };
  const coarse = { x0: centre.x - 24576, z0: centre.z - 24576, step: 64, nx: 768, nz: 769 };
  const lay = (g: typeof fine): Float32Array => {
    const h = new Float32Array(g.nx * g.nz);
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) h[j * g.nx + i] = y(g.x0 + i * g.step - centre.x, g.z0 + j * g.step - centre.z);
    return h;
  };
  return { fine, coarse, centre, fineH: lay(fine), coarseH: lay(coarse) };
}

/** The card's walk over a world's heights: a cell's 32 bits, for a light toward (`x`, `z`) rising `slope` a metre. */
export class CardWalk {
  private readonly run: (u: Record<string, Any>) => number;
  private readonly u: Record<string, Any>;
  private word = 0;
  /** `edit` changes the text before it is run: for a check of what the check would catch. */
  constructor(h: Heights, edit: (text: string) => string = (t) => t) {
    const s: LandSheets = h.sheets;
    const ask = { fine: new THREE.Vector4(), coarse: new THREE.Vector4(), light: new THREE.Vector4(), base: new THREE.Vector4(), rows: new THREE.Vector4() };
    const text = computeOf(CARD.walkNode(new StorageBufferAttribute(new Uint32Array(4), 1), 4, s.at, ask as never));
    this.run = programOf(edit(text), ['landWords', 'landLay', 'landFine', 'landCoarse', 'landLight', 'landBase', 'landRows', 'globalId'], {
      store: (_n, _x, _y, _page, word) => {
        this.word = word;
      },
    });
    this.u = {
      landWords: h.words,
      landLay: s.at.flat().map((r) => ({ x: r.from, y: r.row, z: 0, w: 0 })),
      landFine: { x: s.fine.x0, y: s.fine.z0, z: s.fine.cell, w: s.fine.n },
      landCoarse: { x: s.coarse.x0, y: s.coarse.z0, z: s.coarse.cell, w: s.coarse.n },
      landLight: { x: 1, y: 0, z: 1, w: h.top },
      landBase: { x: h.low, y: h.range, z: 0, w: 0 },
      landRows: { x: 0, y: 0, z: 0, w: 0 },
      globalId: { x: 0, y: 0, z: 0 },
    };
  }
  light(x: number, z: number, slope: number): void {
    const l = Math.hypot(x, z);
    this.u.landLight.x = x / l;
    this.u.landLight.y = z / l;
    this.u.landLight.z = slope;
  }
  cell(sheet: 0 | 1, i: number, j: number, row0 = 0, page = 0): number {
    this.u.landRows = { x: row0, y: sheet, z: page, w: sheet ? this.u.landFine.w : 0 };
    this.u.globalId = { x: i, y: j - row0, z: 0 };
    this.run(this.u);
    return this.word;
  }
}

/**
 * A card for `LandShadow` that draws nothing: it keeps what each page was last walked for, and works a cell of it by the card's own walk
 * when the read asks for that cell, so a world of three million cells costs the few that are looked at.
 */
export class LazyCard implements LandCard {
  ready = true;
  readonly stats = { sent: 0, rows: 0 };
  private walk: CardWalk | null = null;
  private h: Heights | null = null;
  private lights = 1;
  private readonly pages = new Map<number, { x: number; z: number; slope: number; cells: Map<number, number> }>();
  async stand(h: Heights, lights: number): Promise<void> {
    this.h = h;
    this.lights = lights;
    this.pages.clear();
  }
  leave(): void {}
  heights(h: Heights): void {
    if (!h.written.length) return;
    h.written.length = 0;
    this.walk = null;
  }
  send(r: LandRounds, h: Heights): void {
    this.stats.sent++;
    this.stats.rows += r.todo;
    const each = r.rows / this.lights;
    for (let light = Math.floor(r.from / each); light * each < r.from + r.todo; light++) {
      const k = r.into * 2 + light;
      this.pages.set(r.into * this.lights + light, { x: r.ax[k], z: r.az[k], slope: r.slope[k], cells: new Map() });
    }
    this.h = h;
  }
  /** A page's cell, for `cardRead`. */
  readonly load = (x: number, y: number, page: number): number => {
    const p = this.pages.get(page);
    if (!p || !this.h) throw new Error(`the read asks for page ${page}, which nothing was walked for`);
    const n = this.h.sheets.fine.n;
    if (x < 0 || x >= n || y < 0 || y >= n + RULES.COARSE_CELLS) throw new Error(`the read asks for cell ${x}, ${y}, off the picture`);
    const key = y * n + x;
    let word = p.cells.get(key);
    if (word === undefined) {
      this.walk ??= new CardWalk(this.h);
      this.walk.light(p.x, p.z, p.slope);
      word = this.walk.cell(y >= n ? 1 : 0, x, y >= n ? y - n : y);
      p.cells.set(key, word);
    }
    return word;
  };
}

/** A box standing on the land as the triangles of its walls and roof, in its own space, its foot at nought. */
export function boxOf(wide: number, high: number, deep: number): Float32Array {
  const g = new THREE.BoxGeometry(wide, high, deep).translate(0, high / 2, 0).toNonIndexed();
  return new Float32Array(g.attributes.position.array);
}

/** A world's heights as the far rings' program binds them, by the program's own names for them. */
function ringGround(land: LandSource): { nodes: Any; uniforms: Record<string, Any>; at(col: number, row: number): number } {
  const { uniform } = TSL as Any;
  const { fine, coarse } = land;
  const V = {
    ringFine: new THREE.Vector4(fine.x0, fine.z0, fine.step, 0),
    ringCoarse: new THREE.Vector4(coarse.x0, coarse.z0, coarse.step, 0),
    ringSizes: new THREE.Vector4(fine.nx, fine.nz, coarse.nx, coarse.nz),
  };
  const g = (name: keyof typeof V): Any => uniform(V[name]).setName(name);
  const picture = new THREE.DataTexture(new Float32Array(1), 1, 1, THREE.RedFormat, THREE.FloatType);
  return {
    nodes: { heights: liveTexture({ value: picture }, picture), fine: g('ringFine'), coarse: g('ringCoarse'), sizes: g('ringSizes') },
    uniforms: V,
    // The fine lattice's rows first and the coarse one's under them, as `heightsAtlas` lays them.
    at: (col, row) => (row < fine.nz ? land.fineH[row * fine.nx + col] : land.coarseH[(row - fine.nz) * coarse.nx + col]),
  };
}

/**
 * The card's read of the answer at a place, over a picture `load` hands the cells of. `u` holds the reader's uniforms by name. With
 * `rings`, asked as the far rings ask, by the ground of that land and never by the height handed in. `edit` changes the text before it
 * is run: for a check of what the check would catch.
 */
export function cardRead(sun: 1 | 2, load: (x: number, y: number, page: number) => number, rings: LandSource | null = null, edit: (text: string) => string = (t) => t): { text: string; at(p: { x: number; y: number; z: number }, height: number, depth: number): number; u: Record<string, Any> } {
  const { Fn, float, uniform, vec2, vec3, vec4 } = TSL as Any;
  const P = uniform(new THREE.Vector4()).setName('askAt');
  const M = uniform(new THREE.Vector4()).setName('askHow');
  const m = chainMaterial('the land read');
  const said = Fn(() => {
    const answer = float(CARD.landSunNode(vec3(P.x, P.y, P.z), M.x, M.y, sun)).toVar('landSaid');
    return vec4(vec3(answer), 1);
  })();
  const ground = rings ? ringGround(rings) : null;
  m.fragmentNode = ground ? said.context({ landGround: (beyond: Any) => bakeGroundN(ground.nodes, vec2(M.z, M.w), beyond) }) : said;
  const text = edit(fragmentOf(chainMesh(m)));
  const heights = picturesOf(text).find((p) => p.type === 'texture_2d<f32>')?.name;
  const hands = { load: (name: string, x: number, y: number, page: number) => (ground && name === heights ? ground.at(x, y) : load(x, y, page)) };
  const run = programOf(text, ['landFineNow', 'landCoarseNow', 'landEye', 'landKept', 'landTurn', 'landJoin', `landSun${sun}`, `landThen${sun}`], hands, 'landSaid');
  const U = RULES.LAND_U;
  const u: Record<string, Any> = { landFineNow: U.fine, landCoarseNow: U.coarse, landEye: U.eye, landKept: U.base, landTurn: U.turn, landJoin: U.join, landSun1: U.suns[0].a, landThen1: U.suns[0].b, landSun2: U.suns[1].a, landThen2: U.suns[1].b, askAt: P.value, askHow: M.value, ...ground?.uniforms };
  // The eye's place in the data's frame out of the land beyond's own numbers, which the rings' place is counted from.
  const c = rings?.coarse;
  return {
    text,
    u,
    at(p, height, depth) {
      P.value.set(p.x, p.y, p.z, 0);
      M.value.set(height, depth, 0, 0);
      if (c) M.value.set(height, depth, c.x0 + (c.nx - 1 - U.coarse.x) * c.step - p.x, c.z0 + U.coarse.y * c.step + p.z);
      return run(u);
    },
  };
}

/**
 * The card's other read of the answer (`landLook`), at a place `x`, `z` metres off the eye over the heights `h`: the top of what stands there,
 * from which height up the light is free, how soft that edge is, and how much of the shade is drawn there. For the light that casts or for a
 * second sun. The older answer's say is asked for nothing here: a run after `whole` has none.
 */
export function cardLook(h: Heights, load: (x: number, y: number, page: number) => number, second = false): (x: number, z: number) => { ground: number; free: number; soft: number; drawn: number } {
  const { Fn, float, uniform, vec4 } = TSL as Any;
  const P = uniform(new THREE.Vector4()).setName('lookAt');
  const m = chainMaterial('the land looked at');
  const words = { list: new StorageBufferAttribute(new Uint32Array(4), 1), count: 4, beyond: h.sheets.at[1][0].from };
  m.fragmentNode = Fn(() => {
    const k = CARD.landLook((TSL as Any).vec2(P.x, P.y), words, P.z.greaterThan(0.5));
    return vec4(k.ground, k.free, k.soft, float(k.drawn)).toVar('lookSaid');
  })();
  const run = programOf(fragmentOf(chainMesh(m)), ['landTops', 'landFineNow', 'landCoarseNow', 'landEye', 'landKept', 'landTurn', 'landSun1', 'landThen1', 'landSun2', 'landThen2'], { load: (_n, x, y, page) => load(x, y, page) }, 'lookSaid') as unknown as (u: Record<string, Any>) => { x: number; y: number; z: number; w: number };
  const U = RULES.LAND_U;
  const u: Record<string, Any> = { landTops: h.words, landFineNow: U.fine, landCoarseNow: U.coarse, landEye: U.eye, landKept: U.base, landTurn: U.turn, landSun1: U.suns[0].a, landThen1: U.suns[0].b, landSun2: U.suns[1].a, landThen2: U.suns[1].b, lookAt: P.value };
  return (x, z) => {
    P.value.set(x, z, second ? 1 : 0, 0);
    const s = run(u);
    return { ground: s.x, free: s.y, soft: s.z, drawn: s.w };
  };
}

/** The land as the walk holds it, read between its cells: a place's height on the playable land, else on the land beyond, else none. */
export function keptAt(h: Heights, x: number, z: number): number {
  const { fine, coarse } = h.sheets;
  for (const [k, s] of [[0, fine], [1, coarse]] as const) {
    const u = (x - s.x0) / s.cell - 0.5;
    const v = (z - s.z0) / s.cell - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= s.n - 1 || j >= s.n - 1) continue;
    const a = h.at(k, i, j) * (1 - (u - i)) + h.at(k, i + 1, j) * (u - i);
    const b = h.at(k, i, j + 1) * (1 - (u - i)) + h.at(k, i + 1, j + 1) * (u - i);
    return a * (1 - (v - j)) + b * (v - j);
  }
  return Number.NEGATIVE_INFINITY;
}

/**
 * How clear of everything a place stands, by the slow way: the least room any point toward the light leaves under the line to the light's
 * middle, over half the width of the soft edge that point throws. 1 or more: nothing hides any of the sun's disc.
 */
export function slowClear(h: Heights, x: number, y: number, z: number, sx: number, sz: number, slope: number, from: number): number {
  let least = Number.POSITIVE_INFINITY;
  for (let t = from; h.top - t * slope > y - t * 0.01; t += 2) {
    const half = Math.max(h.sheets.fine.cell * slope, t * RULES.SUN_WIDE * (1 + slope * slope)) / 2;
    const room = (y + t * slope - keptAt(h, x + sx * t, z + sz * t)) / half;
    if (room < least) least = room;
    if (t > 60000) break;
  }
  return least;
}

/**
 * The slow true answer: from a place toward the light a metre at a time over the same heights, the highest line anything throws back
 * over the place, from `from` metres on, and how far off what threw it stands.
 */
export function slowRay(h: Heights, x: number, z: number, sx: number, sz: number, slope: number, from: number, to = 1e9, pace = 1): { line: number; off: number } {
  let line = Number.NEGATIVE_INFINITY;
  let off = 0;
  for (let t = from; t < to && h.top - t * slope > line; t += pace) {
    const y = keptAt(h, x + sx * t, z + sz * t) - t * slope;
    if (y > line) {
      line = y;
      off = t;
    } else if (y === Number.NEGATIVE_INFINITY && t > 60000) break;
  }
  return { line, off };
}
