// What a person flying sees of the haze of a world's places, worked out in node for `murkNaturalViews.test.ts`: a converted world's own map and
// land, the haze's cells for a camera over it, the same air summed finely along each pixel's way, and how far the picture read from the
// cells ripples about the fine one. Not a test itself.
//
// The map and what a stretch of it holds are the game's own (`MurkMaker`'s work, `murkAt`, `murkMean`). The light in a step is written over here
// in plain numbers for speed (`Walk.step`), since a view is a hundred million of them; the suite holds it to the game's own lines, which
// `HazeRun` runs. One step serves the cells and the fine sum, so what is apart between the two is the cells' alone.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { HazeRun, pictures } from './hazeShadeCases.ts';
import { fogByArea, tableOf } from './murkCases.ts';
import { loadBaked, packs } from './horizonWorld.ts';
import { AIR_SIZES, HAZE_REACH_M, HAZE_SUB } from '../../../src/sky/air/airApi.ts';
import { clearAirOf, type FitRow } from '../../../src/sky/air/airFit.ts';
import { clearDayOf, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import type { Murk } from '../../../src/sky/air/murkApi.ts';
import { AreaMap, type AreaGround, type MurkAsk, type RawGrid } from '../../../src/sky/air/murkMap.ts';
import { HAZE_NATURAL, NATURAL, NATURAL_PARTS, type Natural } from '../../../src/sky/air/murkNatural.ts';
import { workMurk } from '../../../src/sky/air/murkNaturalMap.ts';
import { murkAt, murkHeight, murkMean, murkUnder } from '../../../src/sky/air/murkNodes.ts';
import { GROUND_MARGIN, GROUND_N, GROUND_STEP_MIN } from '../../../src/sky/clouds/cloudGround.ts';
import { applyFileAir, cleanBodiesFile } from '../../../src/sky/look/bodiesFile.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// Each world's own air as the kept skies have it, which the game lays over its table the same way.
applyFileAir(cleanBodiesFile(JSON.parse(readFileSync(new URL('../../../public/sky/bodies.json', import.meta.url), 'utf8'))).file);

// ---------------------------------------------------------------- a world

/** Metres between the points of the land's picture, and its points along a side. */
const LAND_STEP = 16;
const LAND_N = 1089;

/** A converted world as the suite needs it: its areas laid by the game's own map, each one's extra air, how far one sees by its clear air at the five levels (km), and the land under a pixel. */
export interface ViewWorld {
  name: string;
  map: AreaMap;
  table: Float64Array;
  clearKm: number[];
  height: Float32Array;
  /** 1 where the land lies under water. */
  water: Uint8Array;
  colour: Uint8Array;
  /** The way of a place of SWG's own map in the game's frame. */
  at(swgX: number, swgZ: number): [number, number];
}

/** A world out of its pack, its coarse land asked as the clouds ask it; null where the pack or its far ground's bake is not here. */
export async function viewWorld(name: string): Promise<ViewWorld | null> {
  const dir = join(packs, name);
  if (!['terrain.trn', 'sky.json', 'layout.json'].every((f) => existsSync(join(dir, f)))) return null;
  const baked = await loadBaked(name);
  if (!baked) return null;
  const swg = baked.swg;
  const map = new AreaMap();
  map.begin(swg as unknown as AreaGround);
  const near = (await map.askLand())!;
  const half = swg.template.mapWidthInMeters / 2 + GROUND_MARGIN;
  let step = GROUND_STEP_MIN;
  while ((2 * half) / step + 1 > GROUND_N) step *= 2;
  const n = Math.min(GROUND_N, Math.floor((2 * half) / step) + 1);
  const from = -((n - 1) / 2) * step;
  const [startX, startZ] = [swg.centerX - (from + (n - 1) * step), swg.centerZ + from];
  const r = (await swg.generatePoles(startX, startZ, n, step))!;
  map.lay(near, { startX, startZ, n, step, heights: r.heights, environments: r.environments, seasonal: r.seasonal } as RawGrid);
  map.name(null, false, null);
  map.step(true);
  const blocks = JSON.parse(readFileSync(join(dir, 'sky.json'), 'utf8')).blocks as FitRow[];
  const clear = clearAirOf(blocks as Any, map.areas[map.common].name)!;
  const day = clearDayOf(name);
  const { fine, colour, header, centre } = baked;
  const F = header.fine;
  const C = header.colour;
  const each = colour.length / (C.nx * C.nz);
  const height = new Float32Array(LAND_N * LAND_N);
  const water = new Uint8Array(LAND_N * LAND_N);
  const seen = new Uint8Array(LAND_N * LAND_N * 3);
  const near_ = (v: number, most: number): number => Math.min(most - 1, Math.max(0, Math.round(v)));
  for (let j = 0; j < LAND_N; j++)
    for (let i = 0; i < LAND_N; i++) {
      const x = map.midX + (i - (LAND_N - 1) / 2) * LAND_STEP;
      const z = map.midZ + (j - (LAND_N - 1) / 2) * LAND_STEP;
      const [rx, rz] = [centre.x - x, centre.z + z];
      const k = j * LAND_N + i;
      const y = fine[near_((rz - F.z0) / F.step, F.nz) * F.nx + near_((rx - F.x0) / F.step, F.nx)];
      const lake = swg.waterAt(x, z);
      height[k] = Math.max(y, lake);
      water[k] = lake > y ? 1 : 0;
      const c = (near_((rz - C.z0) / C.step, C.nz) * C.nx + near_((rx - C.x0) / C.step, C.nx)) * each;
      for (let q = 0; q < 3; q++) seen[k * 3 + q] = colour[c + q];
    }
  return { name, map, table: tableOf(map, fogByArea(blocks)), clearKm: [...clear.shares].map((s) => s * day), height, water, colour: seen, at: (x, z) => [map.midX - x, map.midZ + z] };
}

function heightAt(w: ViewWorld, x: number, z: number): number {
  const most = LAND_N - 1.0001;
  const u = Math.min(most, Math.max(0, (x - w.map.midX) / LAND_STEP + (LAND_N - 1) / 2));
  const v = Math.min(most, Math.max(0, (z - w.map.midZ) / LAND_STEP + (LAND_N - 1) / 2));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const k = j * LAND_N + i;
  const h = w.height;
  return (h[k] * (1 - (u - i)) + h[k + 1] * (u - i)) * (1 - (v - j)) + (h[k + LAND_N] * (1 - (u - i)) + h[k + LAND_N + 1] * (u - i)) * (v - j);
}

/** The trial with parts and numbers of a test's own, its map told as there. */
export const trial = (over: Partial<Natural> = {}): Natural => ({ ...NATURAL, way: HAZE_NATURAL, laid: true, ...over });
/** Every part of it left out. */
export const NO_PARTS = Object.fromEntries(NATURAL_PARTS.map((p) => [p, false])) as Partial<Natural>;

/** A world's murk at one weather level, laid as the game lays it: with the trial's record, or as it was with none. */
export function murkOf(w: ViewWorld, level: number, natural: Natural | null): Murk {
  const n = natural;
  const ask: MurkAsk = { id: 1, ids: w.map.ids, surface: w.map.surface, murk: w.table, metres: w.map.metres, edgeM: n?.edge ? n.edgeM : 200 };
  if (n) ask.grown = { land: w.map.land, twice: n.edge, tornM: n.torn ? n.tornM : 0, settleM: n.settled ? n.settleM : 0, outside: n.outside };
  const { low, high } = workMurk(ask);
  const levels = new Float64Array(5);
  levels[level] = 1;
  return { on: true, underWater: false, strength: 0.5, edgeM: 200, heightM: 300, levels, midX: w.map.midX, midZ: w.map.midZ, metres: w.map.metres, low, high, version: 1, natural: n };
}

// ---------------------------------------------------------------- the air

/** A world's clear air under one sun, 50 degrees up. */
export class ViewAir {
  readonly sun: THREE.Vector3;
  readonly u: Any;
  private readonly t: Float64Array;
  private readonly ms: Float64Array;
  constructor(world: string, km: number) {
    const rec = worldRecord(world) as unknown as Float64Array;
    setVisibility(rec as never, km);
    const p = pictures(`view ${world} ${km}`, rec);
    this.t = p.t.d;
    this.ms = p.ms.d;
    // The record's numbers as the tables hand them to the card.
    this.u = (new HazeRun(readFileSync(new URL('../../../src/sky/air/airTables.ts', import.meta.url), 'utf8'), { world, km, up: 10, look: [0, 0], sun: SUN }, [2, 2, 2]) as Any).U;
    this.sun = (this.u.sun as THREE.Vector3).clone();
  }
  /** What of the sun comes through to a height (km) at a zenith cosine, and what comes from all round, six numbers into `o`. */
  light(h: number, mu: number, o: Float64Array): void {
    const B = this.u.u0.x;
    const P = this.u.u0.y;
    const deep = P - B;
    const a = (B + h) * mu;
    const rho2 = h * (2 * B + h);
    const H2 = deep * (P + B);
    const way = Math.max(0, Math.sqrt(Math.max(0, a * a + H2 - rho2)) - a);
    const xMu = Math.min(1, Math.max(0, (way - (deep - h)) / Math.max(Math.sqrt(rho2) + Math.sqrt(H2) - (deep - h), 1e-6)));
    const xH = Math.min(1, Math.max(0, Math.sqrt(rho2 / H2)));
    const { width: TW, height: TH } = AIR_SIZES.transmittance;
    const { width: MW, height: MH } = AIR_SIZES.multiScatter;
    if (mu < 0 && a * a >= rho2) o[0] = o[1] = o[2] = 0;
    else three(this.t, TW, TH, 0.5 / TW + xMu * (1 - 1 / TW), 0.5 / TH + xH * (1 - 1 / TH), o, 0);
    three(this.ms, MW, MH, 0.5 / MW + Math.min(1, Math.max(0, mu * 0.5 + 0.5)) * (1 - 1 / MW), 0.5 / MH + (h / deep) * (1 - 1 / MH), o, 3);
  }
}
export const SUN: readonly [number, number] = [50, 40];
/** The sun's own light over the air, as `HazeRun` has it. */
const SUN_AIR = [1.4, 1.35, 1.3];

/** Three numbers of a picture read between its texels' middles, into `o` from `k` on. */
function three(d: Float64Array, w: number, h: number, u: number, v: number, o: Float64Array, k: number): void {
  const x = Math.min(Math.max(u * w - 0.5, 0), w - 1);
  const y = Math.min(Math.max(v * h - 0.5, 0), h - 1);
  const i = Math.floor(x);
  const j = Math.floor(y);
  const right = i < w - 1 ? 3 : 0;
  const down = j < h - 1 ? w * 3 : 0;
  const at = (j * w + i) * 3;
  const a = x - i;
  const b = y - j;
  for (let c = 0; c < 3; c++) o[k + c] = (d[at + c] * (1 - a) + d[at + right + c] * a) * (1 - b) + (d[at + down + c] * (1 - a) + d[at + down + right + c] * a) * b;
}

/** A camera of the views: 60 degrees tall, `pitch` degrees up, looking at a place. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  aspect: number;
  turn: THREE.Matrix4;
  /** Degrees up and round, as `HazeRun` takes them. */
  look: readonly [number, number];
}
export function eyeOf(x: number, y: number, z: number, pitch: number, round: number, aspect: number): Eye {
  const cam = new THREE.PerspectiveCamera(60, aspect, 0.1, 40000);
  cam.rotation.set((pitch * Math.PI) / 180, (-round * Math.PI) / 180, 0, 'YXZ');
  cam.updateMatrixWorld(true);
  return { x, y, z, aspect, turn: cam.matrixWorld.clone(), look: [pitch, round] };
}
/** The unit way through a place of the screen (-1 to 1 each way, up is up). */
function wayOf(e: Eye, nx: number, ny: number, o: Float64Array): void {
  const m = e.turn.elements;
  const tall = Math.tan(Math.PI / 6);
  const x = nx * tall * e.aspect;
  const y = ny * tall;
  const l = 1 / Math.sqrt(x * x + y * y + 1);
  for (let c = 0; c < 3; c++) o[c] = (m[c] * x + m[4 + c] * y - m[8 + c]) * l;
}

const li = new Float64Array(6);
const here = { extra: 0.5, surface: 0.5 };
/** A way walked: its light, and what comes through of the clear air (three numbers) and of the murk. */
class Walk {
  readonly L = new Float64Array(3);
  readonly T = new Float64Array(3);
  by = 1.5;
  private pr = 0.5;
  private pm = 0.5;
  private readonly d = new Float64Array(3);
  begin(air: ViewAir, way: Float64Array): void {
    this.L.fill(0);
    this.T.fill(1);
    this.by = 1;
    this.d.set(way);
    const g = air.u.u3.z;
    const c = way[0] * air.sun.x + way[1] * air.sun.y + way[2] * air.sun.z;
    const den = g * g + 1 - 2 * g * c;
    this.pr = (3 / (16 * Math.PI)) * (c * c + 1);
    this.pm = ((3 / (8 * Math.PI)) * (1 - g * g) * (c * c + 1)) / ((g * g + 2) * den * Math.sqrt(den));
  }
  /** One step, its middle `m` metres off and `long` metres long: the light of `hazeLight`'s one step and `murkOnCard`'s `lit`, summed as `hazeSum` sums it. */
  step(air: ViewAir, murk: Murk | null, e: Eye, m: number, long: number): void {
    const { u0, u1, u2, u3, u5 } = air.u;
    const d = this.d;
    const km = m / 1000;
    const dt = long / 1000;
    const r = u0.x + e.y / 1000;
    const px = d[0] * km;
    const py = r + d[1] * km;
    const pz = d[2] * km;
    const rr = Math.sqrt(px * px + py * py + pz * pz);
    const h = Math.max(0, e.y / 1000 + (km * (2 * r * d[1] + km)) / (rr + r));
    const dR = Math.exp(-h / u0.z);
    const dM = Math.exp(-h / u0.w);
    const dO = Math.max(0, 1 - Math.abs(h - u3.x) / u3.y);
    const mu = (px * air.sun.x + py * air.sun.y + pz * air.sun.z) / rr;
    air.light(h, mu, li);
    let thick = 0;
    let beam = 0;
    let back = 0;
    let round = 0;
    if (murk) {
      murkAt(murk, e.x + d[0] * m, e.z + d[2] * m, here, long);
      const H = murkHeight(murk);
      const z = e.y + d[1] * m - here.surface;
      const climb = (d[1] * long) / 2;
      if (here.extra > 0 && z - Math.abs(climb) < H) {
        thick = here.extra * murkMean(z - climb, z + climb, H);
        const g = u3.z;
        const less = 1 - g * g;
        const above = (here.extra * (H / 3 - (Math.max(murkUnder(z - climb, H), 0) + Math.max(murkUnder(z + climb, H), 0)) / 2)) / 1000;
        const m1 = Math.max(mu, 0.05);
        const t = above * less;
        const whole = ((here.extra * H) / 3000) * less;
        const g1 = g / (g + 1);
        const y = (1 - g1) * 0.75;
        const q = (2 - 3 * g1 * m1) / 4;
        const deep = y * whole + 1;
        const down = Math.exp(-t / m1);
        beam = Math.exp(-above / m1);
        const kept = 1 - (y * whole + (q - y * m1) * (1 - Math.exp(-whole / m1))) / deep;
        const lost = (y * m1 + 1 - q) * m1 * (1 - down) - y * m1 * kept * t;
        back = Math.max(0, (lost * 2 + m1 * down - m1 * kept) / (2 * Math.PI) + (down - beam) / (4 * Math.PI));
        round = (y * (whole - t) * 2 + 1) / deep;
      }
    }
    const ray = [u1.x, u1.y, u1.z];
    const tint = [u5.x, u5.y, u5.z];
    const oz = [u2.x, u2.y, u2.z];
    for (let c = 0; c < 3; c++) {
      const sR = ray[c] * dR;
      const sM = tint[c] * u1.w * dM;
      const sigma = sR + (u1.w + u2.w) * dM + oz[c] * dO;
      let s = SUN_AIR[c] * (li[c] * (sR * this.pr + sM * this.pm) + li[3 + c] * (sR + sM));
      if (thick > 0) s += tint[c] * thick * SUN_AIR[c] * (li[c] * (this.pm * beam + back) + li[3 + c] * round);
      const all = sigma + thick;
      this.L[c] += this.T[c] * this.by * s * (all > 1e-9 ? (1 - Math.exp(-all * dt)) / all : dt);
      this.T[c] *= Math.exp(-sigma * dt);
    }
    this.by *= Math.exp(-thick * dt);
  }
  /** The light and what comes through, four numbers into `o`. */
  told(o: Float64Array | Float32Array, at = 0): void {
    o[at] = this.L[0];
    o[at + 1] = this.L[1];
    o[at + 2] = this.L[2];
    o[at + 3] = ((this.T[0] + this.T[1] + this.T[2]) / 3) * this.by;
  }
}

/** The haze's volume for a camera, `size` its columns, rows and slices. */
export interface Cells {
  size: readonly [number, number, number];
  v: Float32Array;
}
export function cellsOf(air: ViewAir, murk: Murk | null, e: Eye, size: readonly [number, number, number]): Cells {
  const [w, h, d] = size;
  const v = new Float32Array(w * h * d * 4);
  const way = new Float64Array(3);
  const walk = new Walk();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      wayOf(e, ((x + 0.5) * 2) / w - 1, ((y + 0.5) * 2) / h - 1, way);
      walk.begin(air, way);
      for (let z = 0; z < d; z++) {
        const from = (Math.max(z - 0.5, 0) / d) ** 2 * HAZE_REACH_M;
        const long = (((z + 0.5) / d) ** 2 * HAZE_REACH_M - from) / HAZE_SUB;
        for (let q = 0; q < HAZE_SUB; q++) walk.step(air, murk, e, from + (q + 0.5) * long, long);
        walk.told(v, ((z * h + y) * w + x) * 4);
      }
    }
  return { size, v };
}

const wx = new Float64Array(4);
const wy = new Float64Array(4);
/** The smooth reading's weights of four points in a row (`hazeRead.ts`' curve). */
function weigh(f: number, o: Float64Array): void {
  const q = 1 - f;
  o[0] = (q * q * q) / 6;
  o[1] = (3 * f * f * (f - 2) + 4) / 6;
  o[3] = (f * f * f) / 6;
  o[2] = 1 - o[0] - o[1] - o[3];
}
/** The cells read as the picture reads them, smoothly across the screen and straight along the way, `far` metres off. */
function readCells({ size: [w, h, d], v }: Cells, nx: number, ny: number, far: number, o: Float64Array): void {
  const px = (nx * 0.5 + 0.5) * w - 0.5;
  const py = (ny * 0.5 + 0.5) * h - 0.5;
  const pz = Math.max(0, Math.min(d - 1, Math.sqrt(Math.min(1, far / HAZE_REACH_M)) * d - 0.5));
  const i = Math.floor(px);
  const j = Math.floor(py);
  const k = Math.min(d - 2, Math.floor(pz));
  weigh(px - i, wx);
  weigh(py - j, wy);
  o.fill(0);
  for (let c = 0; c < 2; c++) {
    const wz = c === 0 ? 1 - (pz - k) : pz - k;
    for (let b = 0; b < 4; b++) {
      const y = Math.min(h - 1, Math.max(0, j - 1 + b));
      for (let a = 0; a < 4; a++) {
        const at = (((k + c) * h + y) * w + Math.min(w - 1, Math.max(0, i - 1 + a))) * 4;
        const t = wx[a] * wy[b] * wz;
        for (let q = 0; q < 4; q++) o[q] += t * v[at + q];
      }
    }
  }
}

// ---------------------------------------------------------------- the pictures

/** A view of a world, its land found under every pixel. */
export class Scene {
  readonly w = 600;
  readonly h = 250;
  readonly eye: Eye;
  private readonly air: ViewAir;
  /** How far off the land lies in each pixel, metres, or the haze's reach where it does not; and its light. */
  private readonly far: Float32Array;
  private readonly land: Float32Array;
  /** The picture with no murk in it, its brightness and then its blue a pixel. */
  private readonly bare: Float32Array;
  constructor(world: ViewWorld, air: ViewAir, from: readonly [number, number], to: readonly [number, number], up: number, pitch: number) {
    this.air = air;
    const [x, z] = world.at(...from);
    const [tx, tz] = world.at(...to);
    this.eye = eyeOf(x, heightAt(world, x, z) + up, z, pitch, (Math.atan2(tx - x, z - tz) * 180) / Math.PI, this.w / this.h);
    const n = this.w * this.h;
    this.far = new Float32Array(n);
    this.land = new Float32Array(n * 3);
    const o = new Float64Array(3);
    const S = air.sun;
    for (let k = 0; k < n; k++) {
      this.way(k, o);
      const t = (this.far[k] = hit(world, this.eye, o));
      if (t >= HAZE_REACH_M) {
        const high = Math.max(0, o[1]);
        this.land.set([0.03 + 0.03 * (1 - high), 0.055 + 0.035 * (1 - high), 0.105 + 0.03 * (1 - high)], k * 3);
        continue;
      }
      const px = this.eye.x + o[0] * t;
      const pz = this.eye.z + o[2] * t;
      const gx = (heightAt(world, px - 24, pz) - heightAt(world, px + 24, pz)) / 48;
      const gz = (heightAt(world, px, pz - 24) - heightAt(world, px, pz + 24)) / 48;
      const lit = Math.max(0, (gx * S.x + S.y + gz * S.z) / Math.sqrt(gx * gx + gz * gz + 1)) * 0.8 + 0.25;
      const u = Math.min(LAND_N - 1.001, Math.max(0, (px - world.map.midX) / LAND_STEP + (LAND_N - 1) / 2));
      const v = Math.min(LAND_N - 1.001, Math.max(0, (pz - world.map.midZ) / LAND_STEP + (LAND_N - 1) / 2));
      const i = Math.floor(u);
      const j = Math.floor(v);
      const at = j * LAND_N + i;
      const wet = world.water[Math.round(v) * LAND_N + Math.round(u)] === 1;
      const C = world.colour;
      for (let c = 0; c < 3; c++) {
        const q = at * 3 + c;
        const below = q + LAND_N * 3;
        const mean = ((C[q] * (1 - (u - i)) + C[q + 3] * (u - i)) * (1 - (v - j)) + (C[below] * (1 - (u - i)) + C[below + 3] * (u - i)) * (v - j)) / 255;
        // The bake's colours are a picture's: made light by the usual curve.
        this.land[k * 3 + c] = wet ? [0.02, 0.04, 0.05][c] : mean ** 2.6 * lit * [0.18, 0.235, 0.099][c];
      }
    }
    this.bare = this.fromCells(cellsOf(air, null, this.eye, [96, 54, 64]));
  }
  private way(k: number, o: Float64Array): void {
    wayOf(this.eye, (((k % this.w) + 0.5) * 2) / this.w - 1, 1 - ((Math.floor(k / this.w) + 0.5) * 2) / this.h, o);
  }
  /** A pixel's brightness and its blue, in the screen's 255 steps, with the haze's four numbers over its land. */
  private draw(p: Float32Array, k: number, o: Float64Array): void {
    const tone = (c: number): number => {
      const v = Math.min(1, (this.land[k * 3 + c] * o[3] + o[c]) * 5.1);
      return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    };
    const blue = tone(2);
    p[k * 2] = 0.2126 * tone(0) + 0.7152 * tone(1) + 0.0722 * blue;
    p[k * 2 + 1] = blue;
  }
  private fromCells(cells: Cells): Float32Array {
    const p = new Float32Array(this.w * this.h * 2);
    const o = new Float64Array(4);
    for (let k = 0; k < this.far.length; k++) {
      readCells(cells, (((k % this.w) + 0.5) * 2) / this.w - 1, 1 - ((Math.floor(k / this.w) + 0.5) * 2) / this.h, this.far[k], o);
      this.draw(p, k, o);
    }
    return p;
  }
  /** The same air summed finely along each pixel's own way: steps of a twentieth of the way walked, 4 m at the least, 40 at the most, more high over it all. */
  private fromFine(murk: Murk): Float32Array {
    const p = new Float32Array(this.w * this.h * 2);
    const o = new Float64Array(4);
    const way = new Float64Array(3);
    const walk = new Walk();
    for (let k = 0; k < this.far.length; k++) {
      this.way(k, way);
      walk.begin(this.air, way);
      for (let m = 0; m < this.far[k]; ) {
        const long = Math.min(this.far[k] - m, this.eye.y + way[1] * m > 1400 ? 150 : Math.min(40, m * 0.05 + 4));
        walk.step(this.air, murk, this.eye, m + long / 2, long);
        m += long;
      }
      walk.told(o);
      this.draw(p, k, o);
    }
    return p;
  }
  /**
   * How far the cells' picture ripples about the fine one, in the screen's 255 steps, over the pixels the murk changes by more than three, their blue told with them: what is
   * left of the difference when its mean over three cells is taken out, for 95 pixels of 100; one answer a size. And how much the murk changes
   * the picture there in the mean.
   */
  ripple(murk: Murk, sizes: readonly (readonly [number, number, number])[]): { steps: number[]; change: number } {
    const fine = this.fromFine(murk);
    let change = 0;
    let hazy = 0;
    const on = new Uint8Array(this.far.length);
    for (let k = 0; k < on.length; k++) {
      const by = Math.abs(fine[k * 2] - this.bare[k * 2]);
      if (this.far[k] < 23000 && by + Math.abs(fine[k * 2 + 1] - this.bare[k * 2 + 1]) > 3) {
        on[k] = 1;
        hazy++;
        change += by;
      }
    }
    const steps = sizes.map((size) => {
      const p = this.fromCells(cellsOf(this.air, murk, this.eye, size));
      const off = new Float32Array(on.length).map((_, k) => p[k * 2] - fine[k * 2]);
      const even = blur(off, this.w, this.h, Math.round((this.w / 96) * 1.5), Math.round((this.h / 54) * 1.5));
      const all: number[] = [];
      for (let k = 0; k < off.length; k++) if (on[k]) all.push(Math.abs(off[k] - even[k]));
      all.sort((a, b) => a - b);
      return all[Math.floor(all.length * 0.95)] ?? 0;
    });
    return { steps, change: change / Math.max(1, hazy) };
  }
}

/** How far along a way from a camera the land lies, metres, or the haze's reach where it does not. */
function hit(w: ViewWorld, e: Eye, d: Float64Array): number {
  const over = (t: number): number => e.y + d[1] * t - heightAt(w, e.x + d[0] * t, e.z + d[2] * t);
  let was = 0;
  for (let t = 0; t < HAZE_REACH_M; ) {
    const gap = over(t);
    if (gap <= 0) {
      let a = was;
      let b = t;
      for (let k = 0; k < 12; k++) {
        const m = (a + b) / 2;
        if (over(m) <= 0) b = m;
        else a = m;
      }
      return (a + b) / 2;
    }
    if (d[1] > 0 && e.y + d[1] * t > 1500) break;
    was = t;
    t += Math.max(4 + t * 0.002, Math.min(200, gap * 0.35));
  }
  return HAZE_REACH_M;
}

/** The mean over `rx` pixels each side along and `ry` up and down. */
function blur(s: Float32Array, w: number, h: number, rx: number, ry: number): Float32Array {
  let from = s;
  for (const [n, many, along, across, r] of [[w, h, 1, w, rx], [h, w, w, 1, ry]] as const) {
    const to = new Float32Array(from.length);
    for (let j = 0; j < many; j++) {
      const at = (k: number): number => from[j * across + Math.min(n - 1, Math.max(0, k)) * along];
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < n; k++) {
        to[j * across + k * along] = sum / (2 * r + 1);
        sum += at(k + r + 1) - at(k - r);
      }
    }
    from = to;
  }
  return from;
}
