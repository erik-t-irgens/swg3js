// What the tests of the murk share (`murk.test.ts`, `murkMap.test.ts`): a made-up country with a swamp, a ridge and a lake; a converted
// world's own murk, laid by the game's map and maker; the murk summed finely along a way, by a rule written apart from the game's; and a
// stand-in of the shading language's makers over numbers, which the card's own lines (`murkOnCard`) are run by. Not a test itself.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { packs, terrainOf } from './horizonWorld.ts';
import { TslV, readSized, tslMakers } from './tslRun.ts';
import { rowFogDensity, type FitRow } from '../../../src/sky/air/airFit.ts';
import { F, KOSCHMIEDER, newAirRecord } from '../../../src/sky/air/airParams.ts';
import { AreaMap, murkTable, softMurk, type AreaGround, type MurkAsk, type RawGrid } from '../../../src/sky/air/murkMap.ts';
import { MURK_LEVELS, MURK_METRES, MURK_NO_LIMIT_KM, MURK_POINTS, MURK_START, newDrawn, type Murk } from '../../../src/sky/air/murkApi.ts';
import { patchesPicture } from '../../../src/sky/air/murkNoise.ts';
import { CloudGround, makeGround } from '../../../src/sky/clouds/cloudGround.ts';
import { rowFor, type FamilyRows } from '../../../src/world/weatherSchedule.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const HALF = (MURK_POINTS - 1) / 2;
const half = THREE.DataUtils.toHalfFloat;

/** What stands at a place: the surface's height (m) and the extra air at each of the weather's five levels (per km). */
export interface Spot {
  surface: number;
  extra: readonly number[];
}

/** A record of a test's own: on, at a strength of 1, on the clear day, its map empty; with the layer alone, no limit on it and no patches, but for what `over` says. */
export const newMurk = (over: Partial<Murk> = {}): Murk => {
  const n = over.low ? 0 : MURK_POINTS * MURK_POINTS * 4;
  return { on: true, underWater: false, ...MURK_START, strength: 1, heightM: 300, sightKm: MURK_NO_LIMIT_KM, patches: 0, levels: new Float64Array([1, 0, 0, 0, 0]), midX: 0, midZ: 0, metres: MURK_METRES, low: new Uint16Array(n), high: new Uint16Array(n), version: 1, drawn: newDrawn(), ...over };
};
/** The clear air a frame hands the murk: one that lets a dark thing be seen 50 km off. */
export const CLEAR_AIR = newAirRecord().fill(0);
CLEAR_AIR[F.rayG] = KOSCHMIEDER / 50;

/** A murk of a test's own (`newMurk`), its map written point by point out of `spot`. */
export function makeMurk(spot: (x: number, z: number) => Spot, midX = 0, midZ = 0): Murk {
  const m = newMurk({ midX, midZ });
  for (let j = 0; j < MURK_POINTS; j++)
    for (let i = 0; i < MURK_POINTS; i++) {
      const s = spot(midX + (i - HALF) * MURK_METRES, midZ + (j - HALF) * MURK_METRES);
      const at = (j * MURK_POINTS + i) * 4;
      for (let l = 0; l < 4; l++) m.low[at + l] = half(s.extra[l]);
      m.high[at] = half(s.extra[4]);
      m.high[at + 1] = half(s.surface);
    }
  return m;
}

/** The swamp's middle air at the five levels, per km: about what Naboo's great swamp has over the plains round it. */
export const SWAMP = [8.6, 12.7, 20, 33, 39] as const;
/** How high the swamp's floor and the lake lie (m): the layer is told over the ground, so a swamp of a high country is one like any other. */
export const FLOOR = 120;
const ramp = (x: number): number => Math.min(1, Math.max(0, x));
/** A round swamp of 1 km in rolling land, its edge 200 m wide; a ridge 1.8 km to its west; a lake 3.5 km to its north-east, clear. */
export function country(x: number, z: number): Spot {
  const far = Math.sqrt(x * x + z * z);
  const lake = ramp((Math.sqrt((x - 3000) ** 2 + (z + 1800) ** 2) - 700) / 300);
  const rolling = 45 + 35 * Math.sin(x / 900) * Math.cos(z / 1100) + 330 * Math.exp(-(((x + 1800) / 420) ** 2));
  const low = ramp((far - 900) / 700);
  const in_ = ramp((1100 - far) / 200);
  return { surface: FLOOR + rolling * low * lake, extra: SWAMP.map((e) => e * in_) };
}

/** The patches' picture at its full size, in full numbers. */
const PATCHES = patchesPicture()[0];
/** What a frame drew at a place: the map between its four points, the limit, and the patches at their full size, their picture repeated: a reading of its own beside the game's. */
export function readMap(m: Murk, x: number, z: number): { extra: number; surface: number } {
  const u = Math.min(MURK_POINTS - 1.0001, Math.max(0, (x - m.midX) / m.metres + HALF));
  const v = Math.min(MURK_POINTS - 1.0001, Math.max(0, (z - m.midZ) / m.metres + HALF));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const four = (f: (at: number) => number): number => {
    const g = (a: number, b: number): number => f((b * MURK_POINTS + a) * 4);
    return (g(i, j) * (1 - (u - i)) + g(i + 1, j) * (u - i)) * (1 - (v - j)) + (g(i, j + 1) * (1 - (u - i)) + g(i + 1, j + 1) * (u - i)) * (v - j);
  };
  const from = THREE.DataUtils.fromHalfFloat;
  let extra = m.levels[4] * four((at) => from(m.high[at]));
  for (let l = 0; l < 4; l++) if (m.levels[l] > 0) extra += m.levels[l] * four((at) => from(m.low[at + l]));
  extra *= m.strength;
  extra /= Math.sqrt(1 + (extra / m.drawn.most) ** 2);
  const surface = four((at) => from(m.high[at + 1]));
  if (m.patches === 0) return { extra, surface };
  const { n, data } = PATCHES;
  const near = (a: number): [number, number, number] => {
    const b = (((a * n - 0.5) % n) + n) % n;
    return [Math.floor(b), (Math.floor(b) + 1) % n, b - Math.floor(b)];
  };
  const [a, b, s] = near((x - m.drawn.goneX) * m.drawn.each);
  const [c, d, t] = near((z - m.drawn.goneZ) * m.drawn.each);
  const [gap, top] = [0, 1].map((q) => (data[(c * n + a) * 2 + q] * (1 - s) + data[(c * n + b) * 2 + q] * s) * (1 - t) + (data[(d * n + a) * 2 + q] * (1 - s) + data[(d * n + b) * 2 + q] * s) * t);
  // (The top goes up and down by 30 m where the patches take a half.)
  return { extra: extra * (1 - m.patches * gap), surface: surface + 30 * (m.patches / 0.5) * top };
}

/**
 * The murk along a way from `eye`, summed in small steps to where it meets the ground or `most` metres: how far it went, whether it met it, and
 * the depth. The ground is what the murk lies on, or `land` says how high it stands.
 */
export function fine(m: Murk, eye: readonly number[], way: readonly number[], most: number, land: true | ((x: number, z: number) => number) = true): { far: number; met: boolean; depth: number } {
  let far = 0;
  let depth = 0;
  while (far < most) {
    const step = Math.min(most - far, far < 60 ? 0.5 : far < 2000 ? 4 : 12);
    const c = far + step / 2;
    const at = readMap(m, eye[0] + way[0] * c, eye[2] + way[2] * c);
    const z = eye[1] + way[1] * c - at.surface;
    if ((land === true ? z : eye[1] + way[1] * c - land(eye[0] + way[0] * c, eye[2] + way[2] * c)) < 0) return { far: c, met: true, depth };
    const q = 1 - Math.max(0, z) / m.heightM;
    if (q > 0) depth += (at.extra * q * q * step) / 1000;
    far += step;
  }
  return { far, met: false, depth };
}

/** The makers the card's lines are written in, over numbers, in doubles or rounded to single floats as the card holds them. */
export function murkKit(single = false): Any {
  const T = tslMakers(single);
  const lift = (a: TslV | number): TslV => (typeof a === 'number' ? new TslV([a], single) : a);
  const from = THREE.DataUtils.fromHalfFloat;
  return {
    ...T,
    exp: (a: TslV) => new TslV(a.n.map(Math.exp), single),
    log: (a: TslV) => new TslV(a.n.map(Math.log), single),
    sqrt: (a: TslV) => new TslV(a.n.map(Math.sqrt), single),
    clamp: (a: TslV | number, lo: number, hi: number) => lift(a).max(lo).min(hi),
    renderGroup: 0,
    uniform: (v: Any) => ({ setGroup: () => new TslV(v.toArray(), single) }),
    texture: (t: THREE.DataTexture, at: TslV) => ({
      level: (size: TslV | number) => {
        if (t.mipmaps!.length) return new TslV(readSized(t.mipmaps as Any, at.n[0], at.n[1], lift(size).n[0], from), single);
        const { data, width: w, height: h } = t.image as unknown as { data: Uint16Array; width: number; height: number };
        const x = Math.min(Math.max(at.n[0] * w - 0.5, 0), w - 1);
        const y = Math.min(Math.max(at.n[1] * h - 0.5, 0), h - 1);
        const i = Math.floor(x);
        const j = Math.floor(y);
        const g = (a: number, b: number, c: number): number => from(data[(Math.min(b, h - 1) * w + Math.min(a, w - 1)) * 4 + c]);
        return new TslV([0, 1, 2, 3].map((c) => (g(i, j, c) * (1 - (x - i)) + g(i + 1, j, c) * (x - i)) * (1 - (y - j)) + (g(i, j + 1, c) * (1 - (x - i)) + g(i + 1, j + 1, c) * (x - i)) * (y - j)), single);
      },
    }),
  };
}

/** SWG's five fog densities of each area of a world's sky table, by the area's name in small letters, each level by the row the weather draws of it (`rowFor`). */
export function fogByArea(blocks: readonly FitRow[]): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const b of blocks) {
    const key = b.name.toLowerCase();
    if (out.has(key)) continue;
    const rows: FamilyRows = { name: key, byLevel: Int16Array.from({ length: MURK_LEVELS }, (_, l) => blocks.findIndex((o) => o.name.toLowerCase() === key && o.weatherIndex === l)) };
    out.set(key, Array.from({ length: MURK_LEVELS }, (_, l) => rowFogDensity(blocks[rowFor(rows, l)])));
  }
  return out;
}

/** Each area's extra air of a world's map, by its own table. */
export function tableOf(map: AreaMap, areas: ReadonlyMap<string, readonly number[]>): Float64Array {
  return murkTable(map.areas.length, map.common, (a) => areas.get(map.areas[a].name.toLowerCase()) ?? [0, 0, 0, 0, 0]);
}

type Terrain = Awaited<ReturnType<typeof terrainOf>>;
/** The coarse land of a world and 16 km round it, asked by the clouds' own maker and kept as `world.ts` keeps it. */
async function beyond(swg: Terrain): Promise<RawGrid> {
  let land: RawGrid | null = null;
  await makeGround(new CloudGround(), {
    swg: {
      mapWidth: swg.template.mapWidthInMeters,
      centerX: swg.centerX,
      centerZ: swg.centerZ,
      grid: async (startX, startZ, n, step) => {
        const r = await swg.generatePoles(startX, startZ, n, step);
        if (r) land = { startX, startZ, n, step, heights: r.heights, environments: r.environments, seasonal: r.seasonal };
        return r;
      },
    },
    heightAt: () => 0,
    hRef: 0,
  });
  return land!;
}
/** A converted world's areas laid and named by the game's own map, with nothing of a place's, a season's or the console's over them: its playable land, and with `whole` the land beyond as well. And the terrain's answers it is laid from. */
export async function layLand(swg: Terrain, whole: boolean): Promise<{ map: AreaMap; near: RawGrid; far: RawGrid | null }> {
  const map = new AreaMap();
  map.begin(swg as unknown as AreaGround);
  const near = (await map.askLand())!;
  const far = whole ? await beyond(swg) : null;
  map.lay(near, far);
  map.name(null, false, null);
  map.step(true);
  return { map, near, far };
}

/** What `softMurk` is asked with every slider at its start. */
export const askOf = (map: AreaMap, murk: Float64Array): MurkAsk => ({ id: 1, ids: map.ids, surface: map.surface, murk, metres: map.metres, land: map.land, edgeM: MURK_START.edgeM, tornM: MURK_START.tornM, settleM: MURK_START.settleKm * 1000 });

/** A converted world's own murk over its playable land as the game has it, every slider at its start, and how high its ground or its water stands. Null where the pack is not converted here. */
export async function landMurk(world: string): Promise<{ murk: Murk; ground: (x: number, z: number) => number } | null> {
  const dir = join(packs, world);
  if (!['terrain.trn', 'sky.json', 'layout.json'].every((f) => existsSync(join(dir, f)))) return null;
  const { map } = await layLand(await terrainOf(dir), false);
  const { low, high } = softMurk(askOf(map, tableOf(map, fogByArea(JSON.parse(readFileSync(join(dir, 'sky.json'), 'utf8')).blocks as FitRow[]))));
  const S = map.surface;
  const ground = (x: number, z: number): number => {
    const u = Math.min(MURK_POINTS - 1.0001, Math.max(0, (x - map.midX) / map.metres + HALF));
    const v = Math.min(MURK_POINTS - 1.0001, Math.max(0, (z - map.midZ) / map.metres + HALF));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const k = j * MURK_POINTS + i;
    return (S[k] * (1 - (u - i)) + S[k + 1] * (u - i)) * (1 - (v - j)) + (S[k + MURK_POINTS] * (1 - (u - i)) + S[k + MURK_POINTS + 1] * (u - i)) * (v - j);
  };
  return { murk: newMurk({ ...MURK_START, midX: map.midX, midZ: map.midZ, metres: map.metres, low, high }), ground };
}
