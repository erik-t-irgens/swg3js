// Where the murk of a world's places comes from (`src/sky/air/murkRule.ts`, `murkMap.ts`), the game's own code under node:
//   1. the rule, over every sky table converted here, each area against each other one as the world's ordinary ground: no place's murk
//      thins as the weather worsens, none is under nought, and a slip of SWG's in the table is mended, so that one bad number never
//      stands over a whole country for good; the clear air never sees further in worse weather;
//   2. the map, over real worlds: every point wears the area the ground's own rules give the game there (the frame's x runs against
//      the terrain's), its surface the ground's, the owner's hills on it, or the water's where that lies higher; where the playable
//      land meets the coarse ground beyond there is no wall;
//   3. what is laid over the terrain's areas: the owner's places, the season's, one held from the console; and a naming in play that goes
//      a few rows a frame and leaves what stands alone until it is done;
//   4. what is worked into it: an edge as wide as the slider says, its middle on the border and no corner of a square left in it; torn, so a
//      straight side wanders and stands where it stood; the coarse land past the playable one evened out; the ground averaged, so a hill's side
//      is not climbed while level land keeps its murk; every level's order kept in the half floats the card reads;
//   5. who makes it: one ask at a time however a slider is dragged, ending in the map of where it was let go; an arrival waits for the map
//      wanted; an answer for a world that went is dropped, a page without a worker makes it itself, and a world with no areas, or none that
//      differ, has no murk and no error.
// Every check of a rule is shown to catch the fault it is for, the fault put in the source's own text. The worlds are read from the packs
// converted on this machine (nothing of theirs is kept), and without them the parts that need them step aside.
//   node tools/swg/tests/murkMap.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { withFault } from './atBase.ts';
import { packs, terrainOf } from './horizonWorld.ts';
import { askOf, country, fogByArea, layLand, tableOf } from './murkCases.ts';
import { clearAirOf, type FitRow } from '../../../src/sky/air/airFit.ts';
import { MURK, MURK_LEVELS, MURK_METRES, MURK_POINTS, MURK_START } from '../../../src/sky/air/murkApi.ts';
import * as MAP from '../../../src/sky/air/murkMap.ts';
import { murkUnder } from '../../../src/sky/air/murkNodes.ts';
import * as RULE from '../../../src/sky/air/murkRule.ts';
import { HeightEdits, HEIGHT_TILE_DELTAS, tileAt } from '../../../src/swg/terrain/heightEdits.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const { AreaMap, HELD_AREA, MurkMaker, PLACE_AREA, halfBits, murkTable, softMurk } = MAP;
type Ground = MAP.AreaGround;
const N = MURK_POINTS;
const MID = (N - 1) / 2;
const from = THREE.DataUtils.fromHalfFloat;
const RULE_FILE = 'src/sky/air/murkRule.ts';
const MAP_FILE = 'src/sky/air/murkMap.ts';

// ---------------------------------------------------------------- 1. the rule
/** The converted worlds of the ground, each area's five densities by its name, as the weather draws its rows (`rowFor`). */
const WORLDS = (existsSync(packs) ? readdirSync(packs) : [])
  .filter((w) => existsSync(join(packs, w, 'terrain.trn')) && existsSync(join(packs, w, 'sky.json')) && existsSync(join(packs, w, 'layout.json')))
  .map((name) => {
    const blocks = JSON.parse(readFileSync(join(packs, name, 'sky.json'), 'utf8')).blocks as FitRow[];
    return { name, blocks, areas: fogByArea(blocks) };
  });
/** Whether the five never fall. */
const rises = (v: ArrayLike<number>): boolean => Array.from(v).every((x, l) => Number.isFinite(x) && x >= 0 && (l === 0 || x >= v[l - 1]));
/** Every area against every other as the ordinary ground: whether its murk never thins. */
function inOrder(R: Pick<typeof RULE, 'murkOf'>): { pairs: number; bad: number } {
  let pairs = 0;
  let bad = 0;
  for (const w of WORLDS)
    for (const own of w.areas.values())
      for (const common of w.areas.values()) {
        pairs++;
        if (!rises(R.murkOf(own, common, new Float64Array(MURK_LEVELS)))) bad++;
      }
  return { pairs, bad };
}
/** The areas a slip of the table reaches past itself: its air at a middle level over twice that of both the levels beside it, as the table has them. */
function stray(R: Pick<typeof RULE, 'heldLevels'>): string[] {
  const out: string[] = [];
  for (const w of WORLDS)
    for (const [name, d] of w.areas) {
      const held = R.heldLevels(d, new Float64Array(MURK_LEVELS));
      for (let l = 1; l < MURK_LEVELS - 1; l++) if (held[l] > 2.000001 * Math.max(d[l - 1], d[l + 1], ...d.slice(0, l - 1))) out.push(`${w.name} ${name} at ${l}`);
    }
  return out;
}
if (WORLDS.length) {
  const order = inOrder(RULE);
  ok(order.bad === 0 && order.pairs > 500, `no place's murk thins as the weather worsens, whichever ground is the ordinary one (${order.pairs} pairs of areas over ${WORLDS.length} converted worlds)`);
  const loose = inOrder(await withFault<typeof RULE>(RULE_FILE, '    if (l > 0 && out[l] < out[l - 1]) out[l] = out[l - 1];\n  }', '  }'));
  ok(loose.bad > 0, `with the last of the rule's steps left out ${loose.bad} of them do`);
  // (One more stands under its own clear day's air, where the order of the levels covers it with or without the mend.)
  const slips = WORLDS.flatMap((w) => [...w.areas].flatMap(([name, d]) => [1, 2, 3].filter((l) => RULE.isSlip(d, l) && d[l] > 2 * Math.max(...d.slice(0, l))).map((l) => ({ w: w.name, name, l, d }))));
  ok(slips.length > 0 && stray(RULE).length === 0 && slips.every((s) => { const h = RULE.heldLevels(s.d, new Float64Array(MURK_LEVELS)); return h[s.l] < s.d[s.l] / 2 && h[4] <= Math.max(s.d[4], s.d[3]) * 1.000001; }), `each of the ${slips.length} slips in SWG's tables is mended: a level far thicker than both its neighbours takes the middle of the two, and the severe storm is its own again`);
  const unmended = await withFault<typeof RULE>(RULE_FILE, 'out[l] = isSlip(d, l) ? Math.sqrt(d[l - 1] * d[l + 1]) : d[l];', 'out[l] = d[l];');
  const put = stray(unmended);
  ok(slips.every((s) => put.includes(`${s.w} ${s.name} at ${s.l}`)) && slips.every((s) => unmended.heldLevels(s.d, new Float64Array(MURK_LEVELS))[4] >= s.d[s.l]), `put back, every one of them is caught, and would have stood in every worse weather besides (${put.join('; ')})`);
  ok(WORLDS.every((w) => [...w.areas.keys()].every((name) => { const c = clearAirOf(w.blocks, name); return c.shares[0] === 1 && c.shares.every((v, l) => v > 0 && v <= 1 && (l === 0 || v <= c.shares[l - 1])); })), 'and the clear air, whichever ground it is read off, starts at the clear day and never sees further in worse weather');
} else console.log('note no converted worlds here: the rule over their tables is not run');
{
  // In plain numbers: the ordinary ground against itself is nought, a thicker one what it has over it at the same level.
  const plain = [0.002, 0.003, 0.004, 0.02, 0.05];
  const swamp = [0.01, 0.011, 0.012, 0.028, 0.052];
  const own = RULE.murkOf(plain, plain, new Float64Array(MURK_LEVELS));
  const of = RULE.murkOf(swamp, plain, new Float64Array(MURK_LEVELS));
  ok(own.every((v) => v === 0) && of.every((v) => Math.abs(v - RULE.airOf(0.008)) < 1e-9), `the ordinary ground has no murk of its own, and a swamp what it has over it, held where a storm thickens the plains faster (${of[0].toFixed(2)} per km at every level)`);
  const sight = 1000 / 0.008 / 1000;
  ok(Math.abs(Math.exp(-RULE.airOf(0.008) * (Math.sqrt(-Math.log(0.02)) * sight) * 0.001) - 0.02) < 1e-4, "at SWG's own far sight through that air a fiftieth of a thing is left by both laws");
}

// ---------------------------------------------------------------- 2. the map over real worlds
/** The area at a point of the game's frame: the map point's nearest to it. */
const areaAt = <K extends string>(m: MAP.AreaMap<K>, x: number, z: number): MAP.Area<K> => {
  const held = (k: number): number => Math.min(N - 1, Math.max(0, Math.round(k) + MID));
  return m.areas[m.ids[held((z - m.midZ) / m.metres) * N + held((x - m.midX) / m.metres)]];
};
const has = (w: string): boolean => WORLDS.some((o) => o.name === w);
/** The land's own map of a world, whole. */
async function mapOf(world: string): Promise<{ swg: Awaited<ReturnType<typeof terrainOf>> } & Awaited<ReturnType<typeof layLand>>> {
  const swg = await terrainOf(join(packs, world));
  return { swg, ...(await layLand(swg, true)) };
}
let naboo: Awaited<ReturnType<typeof mapOf>> | null = null;
if (has('naboo')) {
  naboo = await mapOf('naboo');
  const { map, swg, near } = naboo;
  // Points of the map's own, strewn over the playable land, asked of the ground the game stands on.
  let seed = 5;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const half = swg.template.mapWidthInMeters / 2 / MURK_METRES;
  let areas = 0;
  let ground = 0;
  let water = 0;
  const places = Array.from({ length: 160 }, () => [Math.round((rnd() - 0.5) * 2 * (half - 1)), Math.round((rnd() - 0.5) * 2 * (half - 1))]);
  for (const [i, j] of places) {
    const [x, z] = [map.midX + i * MURK_METRES, map.midZ + j * MURK_METRES];
    const at = areaAt(map, x, z);
    if (at.id === swg.environmentAt(x, z) && at.name === (swg.environmentFamilies.get(at.id)?.name ?? '')) areas++;
    const h = swg.heightAt(x, z);
    const w = swg.waterAt(x, z);
    if (w > h) water++;
    if (Math.abs(map.surface[(j + MID) * N + i + MID] - Math.max(h, w)) < 1) ground++;
  }
  ok(areas === places.length, `every point of Naboo's map wears the area the ground's own rules give the game there (${areas} of ${places.length} asked, ${map.areas.length} areas, the most of the land ${map.areas[map.common].name})`);
  ok(ground === places.length && water > 10, `and its surface is the ground's, or the water's where that lies higher (within a metre; ${water} of them on water)`);
  let deep = 0;
  for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) if (map.surface[(j + MID) * N + i + MID] - near.heights[(j + half) * near.n + (half - i)] > 50) deep++;
  ok(deep > 1000, `the murk of a shore stands on the sea and not on its floor (${deep} points of the land lie more than 50 m under it)`);
  const flipped = new (await withFault<typeof MAP>(MAP_FILE, '        const c = MID - i;', '        const c = i - MID;')).AreaMap();
  flipped.begin(swg as unknown as Ground);
  flipped.lay(near, null);
  flipped.name(null, false, null);
  flipped.step(true);
  const wrong = places.filter(([i, j]) => areaAt(flipped as unknown as typeof map, flipped.midX + i * MURK_METRES, flipped.midZ + j * MURK_METRES).id !== swg.environmentAt(map.midX + i * MURK_METRES, map.midZ + j * MURK_METRES)).length;
  ok(wrong > 30, `laid with x the terrain's own way round, ${wrong} of them wear another`);

  // A hill of the owner's raised on dry land, which the terrain's rules know nothing of.
  const [hi, hj] = places.find(([i, j]) => swg.heightAt(map.midX + i * MURK_METRES, map.midZ + j * MURK_METRES) > swg.waterAt(map.midX + i * MURK_METRES, map.midZ + j * MURK_METRES) + 20)!;
  const [hx, hz] = [map.midX + hi * MURK_METRES, map.midZ + hj * MURK_METRES];
  const store = new HeightEdits();
  const raw = [swg.centerX - hx, hz + swg.centerZ];
  for (const dx of [-1, 0]) for (const dz of [-1, 0]) store.set(tileAt(raw[0]) + dx, tileAt(raw[1]) + dz, new Float32Array(HEIGHT_TILE_DELTAS).fill(40));
  const was = map.surface[(hj + MID) * N + hi + MID];
  swg.useHeights(store);
  const raised = new AreaMap();
  raised.begin(swg as unknown as Ground);
  raised.lay(near, null);
  const now = raised.surface[(hj + MID) * N + hi + MID];
  const stood = swg.heightAt(hx, hz);
  swg.useHeights(null);
  ok(Math.abs(now - was - 40) < 0.01 && Math.abs(now - stood) < 1, `a hill of the owner's own is in it, where the player stands on it (${was.toFixed(0)} m, then ${now.toFixed(0)})`);
} else console.log('note no converted Naboo here: the map against the ground is not run');
let rori: Awaited<ReturnType<typeof mapOf>> | null = null;
if (has('rori')) {
  // Where the playable land meets the coarse ground beyond, the surface goes on: no wall of murk stands along the map's edge.
  rori = await mapOf('rori');
  const { map, swg, near, far } = rori;
  const half = swg.template.mapWidthInMeters / 2 / MURK_METRES;
  const wall = (m: InstanceType<typeof AreaMap>): { edge: number; inland: number } => {
    let edge = 0;
    let inland = 0;
    for (let q = -half; q <= half; q++)
      for (const side of [-1, 1])
        for (const along of [true, false]) {
          const at = (out: number): number => m.surface[along ? (q + MID) * N + side * out + MID : (side * out + MID) * N + q + MID];
          edge = Math.max(edge, Math.abs(at(half + 1) - at(half)));
          inland = Math.max(inland, Math.abs(at(half) - at(half - 1)));
        }
    return { edge, inland };
  };
  const seam = wall(map);
  const cut = new (await withFault<typeof MAP>(MAP_FILE, 'const join = over < far.step ? 1 - over / far.step : 0;', 'const join = 0;')).AreaMap();
  cut.begin(swg as unknown as Ground);
  cut.lay(near, far);
  const bare = wall(cut as unknown as InstanceType<typeof AreaMap>);
  ok(seam.edge < 1.6 * seam.inland && bare.edge > 1.3 * seam.edge, `over the edge of Rori's playable land the surface steps no more than the land beside it does (at most ${seam.edge.toFixed(0)} m a point, ${seam.inland.toFixed(0)} just inside; cut bare ${bare.edge.toFixed(0)})`);
  const far64 = Math.round(half + 8000 / MURK_METRES);
  const there = swg.sampler.generate(swg.toSwgX(map.midX + far64 * MURK_METRES), swg.toSwgZ(map.midZ), 1, 1);
  ok(areaAt(map, map.midX + far64 * MURK_METRES, map.midZ).id === there.environments[0], 'and eight kilometres past it the land wears the area its rules give it there');
} else console.log("note no converted Rori here: the edge of the playable land is not run");

// ---------------------------------------------------------------- 3. what is laid over the terrain's areas
/** A made-up land of two halves, plains and a wood (raw x under nought, so east of the middle), with a season's snow in a square of the plains. */
const land: Ground = {
  centerX: 320,
  centerZ: -640,
  template: { mapWidthInMeters: 8192 },
  environmentFamilies: new Map([
    [1, { name: 'plains' }],
    [2, { name: 'wood' }],
    [3, { name: 'snow' }],
  ]),
  waterAt: () => -Infinity,
  generatePoles: (sx, sz, n, step) => {
    const cells = Array.from({ length: n * n }, (_, k) => [sx + (k % n) * step, sz + Math.floor(k / n) * step]);
    return Promise.resolve({ heights: Float32Array.from(cells, ([x, z]) => 100 + x / 100 + z / 200), environments: Uint8Array.from(cells, ([x]) => (x < -32 ? 2 : 1)), seasonal: Uint8Array.from(cells, ([x, z]) => (x > 1000 && x < 2000 && z > 0 && z < 1000 ? 3 : 0)) });
  },
};
const placesOf = (f: (x: number, z: number) => { env?: string; weather?: string; id?: string } | null): MAP.AreaPlaces<string> => ({
  skyAt: (x, z, out) => {
    const p = f(x, z);
    out.env = p?.env ?? null;
    out.envFrom = p?.env ? (p.id ?? 'place') : null;
    out.weather = p?.weather ?? null;
    out.weatherFrom = p?.weather ? (p.id ?? 'place') : null;
  },
});
const laid = async (): Promise<InstanceType<typeof AreaMap>> => {
  const m = new AreaMap();
  m.begin(land);
  m.lay((await m.askLand())!, null);
  return m;
};
{
  const m = await laid();
  const at = (x: number, z: number): MAP.Area<string> => areaAt(m, x, z);
  m.name(null, false, null);
  const first = m.step(true);
  ok(first && m.on && m.areas[m.common].name === 'plains' && at(320 + 2000, 640).name === 'wood' && at(320 - 2000, 640).name === 'plains', 'a land of two halves, its middle where the layout puts it: the wood lies to the east, where the raw x is under nought');
  const v = m.version;
  m.name(null, false, null);
  ok(!m.step(true) && m.version === v, 'named again with nothing moved it is the same map, and nothing is made again');
  m.name(null, true, null);
  const inSeason = m.step(true);
  const [square, commonThen] = [at(320 - 1500, 640 + 500).name, m.areas[m.common].name];
  m.name(null, false, null);
  m.step(true);
  ok(inSeason && square === 'snow' && commonThen === 'plains' && at(320 - 1500, 640 + 500).name === 'plains', "the season's area over the land's own while it is on, and gone after it");
  // A place of the owner's naming an area, one naming the very area it stands in, and one with a weather of its own.
  m.name(placesOf((x, z) => (z < 640 || z > 2640 ? null : x > 320 + 1000 && x < 320 + 2000 ? { env: 'Plains', id: 'yard' } : x < 320 - 1000 && x > 320 - 2000 ? { env: 'Plains', id: 'farm' } : x < 320 - 3000 ? { weather: 'rain', id: 'mill' } : null)), false, null);
  m.step(true);
  const [yard, farm, mill, wood] = [at(320 + 1500, 1640), at(320 - 1500, 1640), at(320 - 3500, 1640), at(320 + 1500, 0)];
  ok(yard.place === 'yard' && yard.id === PLACE_AREA && yard.as === m.common && farm.place === 'farm' && farm.as === m.common && wood.name === 'wood', 'a place naming an area is that area, whatever its case, and one with it for the sky: a yard of plains in the plains has no edge');
  ok(mill.name === 'plains' && mill.kind === 'rain' && mill.placeWeather === 'mill' && mill.place === null && mill.as !== m.common, "a place with a weather of its own keeps the ground's name and is an area apart");
  m.name(placesOf(() => ({ env: 'wood', id: 'world' })), false, null);
  m.step(true);
  ok(m.areas[m.common].name === 'wood', 'an area laid under the whole world is its ordinary ground');
  m.name(null, false, 'swamp');
  m.step(true);
  const held = at(320, 640);
  ok(held.name === 'swamp' && held.id === HELD_AREA && at(320 + 2000, 640) === held && m.areas[m.common].name === 'plains', 'an area held from the console covers the land, and the ordinary ground stays what it is');
  // In play: a few rows a call, and what stands is what is drawn until the last of them.
  const [before, ids] = [m.version, m.ids.slice()];
  m.name(null, false, null);
  let calls = 0;
  let touched = false;
  while (m.naming && calls < 100) {
    const done = m.step();
    calls++;
    if (!done && (m.version !== before || m.ids.some((k, i) => k !== ids[i]))) touched = true;
  }
  ok(calls > 20 && calls < 60 && !touched && m.version === before + 1 && at(320 + 2000, 640).name === 'wood', `named again in play it goes a few rows a frame (${calls} of them), and what stands is left alone until it is done`);
}

// ---------------------------------------------------------------- 4. the soft edge
{
  // The bits against three's own reading of a half float: none nearer.
  let worst = 0;
  for (let k = 0; k < 40_000; k++) {
    const v = k < 20_000 ? k * 0.0123 : Math.exp((k - 30_000) / 700);
    const b = halfBits(v);
    if (v > 65504) worst = Math.max(worst, b === 0x7bff ? 0 : 1);
    else for (const o of [b - 1, b + 1]) if (o >= 0 && o <= 0x7bff && Math.abs(from(o) - v) < Math.abs(from(b) - v) - 1e-12) worst = 1;
  }
  ok(worst === 0 && halfBits(-405.5) === halfBits(405.5) + 0x8000 && from(halfBits(-405.5)) === -405.5, 'every number is written as the half float nearest it, a height under the sea too, and none past the largest');
}
type SoftMurk = typeof softMurk;
/** A fault in the map's lines, its `softMurk`. */
const faulty = async (old: string, wrong: string): Promise<SoftMurk> => (await withFault<typeof MAP>(MAP_FILE, old, wrong)).softMurk;
/** Level land with murk in the points `in_` names and none elsewhere, `most` at the clear day and as much again at each worse level; nothing is worked into it but what `over` says. */
function landOf(in_: (i: number, j: number) => boolean, most: number, over: Partial<MAP.MurkAsk> = {}): MAP.MurkAsk {
  const ids = Uint16Array.from({ length: N * N }, (_, k) => +in_(k % N, Math.floor(k / N)));
  const murk = new Float64Array(2 * MURK_LEVELS);
  for (let l = 0; l < MURK_LEVELS; l++) murk[MURK_LEVELS + l] = most * (l + 1);
  return { id: 1, ids, surface: new Float32Array(N * N).fill(12.5), murk, metres: MURK_METRES, land: MID, edgeM: 100, tornM: 0, settleM: 0, ...over };
}
const cellOf = (r: MAP.MurkReply, i: number, j: number, l = 0): number => from(r.low[(j * N + i) * 4 + l]);
{
  // The edge's width: a country of two halves, its border half a step before the middle point.
  const across = (edgeM: number, of: SoftMurk = softMurk): ((m: number) => number) => {
    const r = of(landOf((i) => i >= MID, 10, { edgeM }));
    // The clear day's air at so many metres past the border, read between two points as the card reads it.
    return (m) => { const u = MID - 0.5 + m / MURK_METRES; const i = Math.floor(u); return cellOf(r, i, MID) * (1 - (u - i)) + cellOf(r, i + 1, MID) * (u - i); };
  };
  /** From a tenth of the murk to nine tenths. */
  const width = (e: (m: number) => number): number => { const at = (v: number): number => { let m = -1600; while (e(m) < v) m++; return m; }; return at(9) - at(1); };
  const said: string[] = [];
  let whole = true;
  for (const edge of [100, 400, 800, 1500]) {
    const e = across(edge);
    said.push(`${edge} m: ${width(e)}`);
    // Never narrower than a step of the map allows, which is all the edge there is at 100 m.
    if (edge === 100 ? width(e) > 64 : Math.abs(width(e) / edge - 1) > 0.12) whole = false;
    if (Math.abs(e(0) - 5) > 0.02 || e(-edge) > 0.01 || e(edge) < 9.99) whole = false;
    for (let m = -1500; m < 1500; m += 7) if (e(m + 7) < e(m) - 0.01) whole = false;
  }
  ok(whole, `from a tenth of a place's murk to nine tenths is as far as the slider says, to 12 parts of 100, the middle on the border, and it only rises across it (${said.join(', ')})`);
  ok(width(across(400, await faulty('pages.spread(ask.edgeM - metres, metres);', 'pages.spread(ask.edgeM * 2, metres);'))) > 700, 'the check tells one laid twice as wide');
}
/** A place 4 km each way in the middle of level land, SWG's own shape. */
const BOX = 31;
const box = (over: Partial<MAP.MurkAsk> = {}): MAP.MurkAsk => landOf((i, j) => Math.abs(i - MID) <= BOX && Math.abs(j - MID) <= BOX, 8, { edgeM: MURK_START.edgeM, ...over });
{
  // No corner of the square it is averaged over, both ways alike, and the land's edge goes on.
  const r = softMurk(box());
  /** The sharpest bend from one point to the next along the box's own diagonal. */
  const bend = (q: MAP.MurkReply): number => {
    const at = (k: number): number => cellOf(q, MID + k, MID + k);
    let most = 0;
    for (let k = BOX - 12; k < BOX + 14; k++) most = Math.max(most, Math.abs(at(k) * 2 - at(k - 1) - at(k + 1)));
    return most;
  };
  const once = (await faulty('for (let t = 0; t < 2; t++) {', 'for (let t = 0; t < 1; t++) {'))(box());
  ok(bend(r) < 0.6 * bend(once), `averaged twice, no corner of the square it is averaged over is left: the sharpest bend at a place's corner is ${(bend(r) / bend(once)).toFixed(2)} of what once leaves`);
  let odd = 0;
  for (let j = MID + 10; j < MID + 50; j++) for (let i = MID + 10; i < MID + 50; i++) if (Math.abs(cellOf(r, i, j) - cellOf(r, j, i)) > 0.011) odd++;
  const all = softMurk(landOf(() => true, 8, { edgeM: 1500, settleM: 3000, surface: new Float32Array(N * N).fill(-3) }));
  ok(odd === 0 && [0, N - 1, (N - 1) * N, N * N - 1].every((k) => from(all.low[k * 4]) === 8 && from(all.high[k * 4 + 1]) === -3), "soft both ways alike, and the land's last points keep their murk and their ground");
}
{
  // Torn: where the box's four sides are crossed at half its thickness, metres off where they stood, every point of them but the last ten by each corner.
  const sides = (r: MAP.MurkReply): number[][] =>
    ([(q, k) => cellOf(r, MID + k, MID + q), (q, k) => cellOf(r, MID - k, MID + q), (q, k) => cellOf(r, MID + q, MID + k), (q, k) => cellOf(r, MID + q, MID - k)] as ((q: number, k: number) => number)[]).map((f) => {
      const out: number[] = [];
      for (let q = -BOX + 10; q <= BOX - 10; q++)
        for (let k = BOX - 14; k < BOX + 18; k++) {
          const [a, b] = [f(q, k), f(q, k + 1)];
          if (a < 4 || b >= 4) continue;
          out.push((k + (a - 4) / (a - b) - BOX - 0.5) * MURK_METRES);
          break;
        }
      return out;
    });
  const span = (v: number[]): number => Math.max(...v) - Math.min(...v);
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  const [now, whole] = [sides(softMurk(box({ tornM: MURK_START.tornM }))), sides(softMurk(box()))];
  ok(whole.every((v) => v.length === 43 && span(v) < 5) && now.every((v) => v.length === 43 && span(v) > 150), `torn, each side of a place 4 km across, a straight line without it, wanders by ${now.map((v) => span(v).toFixed(0)).join(', ')} m`);
  ok(now.every((v) => Math.abs(mean(v)) < 200), `and stands where it stood: ${now.map((v) => mean(v).toFixed(0)).join(', ')} m off in the mean`);
}
{
  // The land past the playable one: a lone square of the coarse map, 256 m, far out over the sea; and a place 2 km across in the playable land.
  const ask = landOf((i, j) => (i >= 700 && i < 704 && j >= 700 && j < 704) || (i >= MID && i < MID + 32 && j >= MID && j < MID + 32), 8, { edgeM: MURK_START.edgeM, land: 256 });
  const seen = (r: MAP.MurkReply): { lone: number; inland: number } => {
    let lone = 0;
    for (let j = 690; j < 715; j++) for (let i = 690; i < 715; i++) lone = Math.max(lone, cellOf(r, i, j));
    return { lone, inland: cellOf(r, MID + 16, MID + 16) };
  };
  const [even, plain] = [seen(softMurk(ask)), seen((await faulty('if (ask.land < MID) pages.evenOutside(ask.land, metres);', ''))(ask))];
  ok(even.lone < 0.4 * plain.lone && even.inland === plain.inland && even.inland > 7, `a lone square of the coarse map out at sea is left at ${even.lone.toFixed(2)} a km of the 8 it was told (${plain.lone.toFixed(2)} with that left out), and a place of the playable land is as it was`);
}
/** How much of the murk lies over the ground at a point, of what lies there with nothing averaged. */
const overGround = (r: MAP.MurkReply, land: ArrayLike<number>, k: number): number => {
  const H = MURK_START.heightM;
  return (H / 3 - murkUnder(land[k] - from(r.high[k * 4 + 1]), H)) / (H / 3);
};
{
  // Settled: a swamp's floor, level for 900 m about its middle, a ridge beside it.
  const surface = Float32Array.from({ length: N * N }, (_, k) => country(((k % N) - MID) * MURK_METRES, (Math.floor(k / N) - MID) * MURK_METRES).surface);
  const [now, bare] = [MURK_START.settleKm * 1000, 0].map((settleM) => softMurk(box({ surface, settleM })));
  const here = (x: number, z: number): number => (MID + Math.round(z / MURK_METRES)) * N + MID + Math.round(x / MURK_METRES);
  const floor = [[0, 0], [300, 0], [-250, 200], [0, -400]].map(([x, z]) => overGround(now, surface, here(x, z)));
  const crest = overGround(now, surface, here(-1800, 0));
  ok(floor.every((q) => q > 0.9 && q < 1.1) && crest < 0.55 && Math.abs(overGround(bare, surface, here(-1800, 0)) - 1) < 0.01, `a level floor keeps ${floor.map((q) => (q * 100).toFixed(0)).join(', ')} parts of 100 of its murk, and the ridge beside it, 330 m tall, ${(crest * 100).toFixed(0)} on its crest, where all of it would climb without the averaging`);
  // A level that stands as the one before it is that one's picture and is not worked out again.
  const ask = box({ surface, tornM: 400, settleM: 1000, land: 256 });
  for (const l of [2, 4]) ask.murk[MURK_LEVELS + l] = ask.murk[MURK_LEVELS + l - 1];
  const [short, long] = [softMurk(ask), (await faulty('if (l > 0 && sameLevel(murk, l)) {', 'if (l < 0) {'))(ask)];
  ok(short.low.every((v, k) => v === long.low[k]) && short.high.every((v, k) => v === long.high[k]), "a level whose areas all stand as at the one before takes that one's picture, the very numbers it would be worked out to");
}
/** How many points of the two pictures have less murk at a worse level, how many have any at the worst, and the most of it. */
function disorder(r: MAP.MurkReply): { bad: number; some: number; most: number } {
  const o = { bad: 0, some: 0, most: 0 };
  for (let k = 0; k < N * N; k++) {
    const five = [r.low[k * 4], r.low[k * 4 + 1], r.low[k * 4 + 2], r.low[k * 4 + 3], r.high[k * 4]];
    if (five[0] > 0x7bff || !five.every((v, l) => l === 0 || v >= five[l - 1])) o.bad++;
    if (five[4] > 0) o.some++;
    o.most = Math.max(o.most, from(five[4]));
  }
  return o;
}
for (const [name, w] of [['naboo', naboo], ['rori', rori]] as const) {
  if (!w) continue;
  // A real land: the order of the levels at every point of the two pictures.
  const table = tableOf(w.map, WORLDS.find((o) => o.name === name)!.areas);
  const ask = askOf(w.map, table);
  const made = softMurk(ask);
  const [a, b] = [made, softMurk({ ...ask, edgeM: 1500, tornM: 800, settleM: 3000 })].map(disorder);
  ok(a.bad === 0 && b.bad === 0 && a.some > 1000 && b.some > 1000, `at no point of ${name === 'naboo' ? "Naboo's" : "Rori's"} map does the murk thin as the weather worsens (${((100 * a.some) / (N * N)).toFixed(0)}% of the points have some in a severe storm, at most ${a.most.toFixed(0)} per km)`);
  if (name !== 'naboo') continue;
  // The great swamp's northern border runs straight for 4.5 km along one row of the map.
  const side = (r: MAP.MurkReply): number[] => {
    const got: number[] = [];
    for (let i = 425; i <= 495; i++) {
      const most = table[ask.ids[280 * N + i] * MURK_LEVELS];
      assert.ok(most > 1 && table[ask.ids[274 * N + i] * MURK_LEVELS] < most / 2, 'the border stands where it is looked for');
      for (let j = 268; j < 290; j++) {
        const [p, q] = [cellOf(r, i, j), cellOf(r, i, j + 1)];
        if (p >= most / 2 || q < most / 2) continue;
        got.push((j + (most / 2 - p) / (q - p)) * MURK_METRES);
        break;
      }
    }
    return got;
  };
  const [torn, straight] = [side(made), side(softMurk({ ...ask, edgeM: 200, tornM: 0 }))].map((v) => ({ many: v.length, span: Math.max(...v) - Math.min(...v), mean: v.reduce((x, y) => x + y, 0) / v.length }));
  ok(straight.span < 5 && straight.many === 71 && torn.many === 71 && torn.span > 150 && Math.abs(torn.mean - straight.mean) < 200, `4.5 km of the straight northern side of Naboo's great swamp wander by ${torn.span.toFixed(0)} m, ${Math.abs(torn.mean - straight.mean).toFixed(0)} m off where it stood in the mean`);
  // Its level land: the ground within half a km all round lies within 10 m of the point's.
  const S = w.map.surface;
  const kept: number[] = [];
  for (let j = MID - ask.land + 10; j < MID + ask.land - 10; j += 3)
    for (let i = MID - ask.land + 10; i < MID + ask.land - 10; i += 3) {
      const k = j * N + i;
      let level = table[ask.ids[k] * MURK_LEVELS] >= 1;
      for (let q = -8; q <= 8 && level; q += 2) for (let p = -8; p <= 8; p += 2) if (Math.abs(S[k + q * N + p] - S[k]) > 10) level = false;
      if (level) kept.push(overGround(made, S, k));
    }
  kept.sort((x, y) => x - y);
  const [least, middle, top] = [0.025, 0.5, 0.975].map((s) => kept[Math.floor(s * (kept.length - 1))]);
  ok(kept.length > 200 && least > 0.9 && top < 1.1 && Math.abs(middle - 1) < 0.03, `and its level land with murk on it, ${kept.length} places, keeps ${(middle * 100).toFixed(0)} parts of 100 of it in the middle, 95 of 100 places between ${(least * 100).toFixed(0)} and ${(top * 100).toFixed(0)}`);
}

// ---------------------------------------------------------------- 5. who makes it
{
  type Posted = MAP.MurkAsk;
  const posted: Posted[] = [];
  let worker: { onmessage: ((e: { data: MAP.MurkReply }) => void) | null; onerror: (() => void) | null } | null = null;
  let ended = 0;
  const G = globalThis as Record<string, unknown>;
  const had = G.Worker;
  G.Worker = class {
    onmessage = null;
    onerror = null;
    constructor() {
      worker = this;
    }
    postMessage(m: Posted, transfer: ArrayBuffer[]): void {
      posted.push(structuredClone(m, { transfer }));
    }
    terminate(): void {
      ended++;
    }
  };
  const answer = (k = posted.length - 1): void => worker!.onmessage!({ data: softMurk(posted[k]) });
  const m = await laid();
  m.name(null, false, null);
  m.step(true);
  const table = murkTable(m.areas.length, m.common, (a) => (m.areas[a].name === 'wood' ? [0.01, 0.01, 0.01, 0.01, 0.01] : [0.002, 0.002, 0.002, 0.002, 0.002]));
  /** Whether a promise has been kept, a turn of the page later. */
  const kept = async (p: Promise<void>): Promise<boolean> => {
    let is = false;
    void p.then(() => (is = true));
    await new Promise((r) => setImmediate(r));
    return is;
  };
  const maker = new MurkMaker();
  const v = MURK.version;
  maker.make(m, table);
  const arrival = maker.settled();
  const first = posted[0];
  ok(posted.length === 1 && !(await kept(arrival)) && !MURK.on && first.edgeM === MURK_START.edgeM && first.tornM === MURK_START.tornM && first.settleM === MURK_START.settleKm * 1000 && first.land === m.land, 'asked of a worker, with the sliders as they stand; nothing is in force yet and the arrival waits');
  // The three sliders worked into the map dragged while it works.
  for (const [edgeM, tornM, settleKm] of [[300, 400, 1], [350, 100, 1], [500, 700, 2], [420, 650, 1.5]]) {
    Object.assign(MURK, { edgeM, tornM, settleKm });
    maker.step();
  }
  answer();
  ok(posted.length === 2 && posted[1].edgeM === 420 && posted[1].tornM === 650 && posted[1].settleM === 1500 && MURK.version === v + 1 && MURK.on && !(await kept(arrival)), 'sliders dragged while it works ask once more at the answer, with the numbers as they then stand, and the arrival waits for that');
  answer();
  const east = (MID * N + MID + 30) * 4;
  ok(posted[0].into === undefined && posted[1].into?.low.length === N * N * 4 && posted[1].into.high.length === N * N * 4, 'the ask that goes out with an answer lends it the pictures of that answer, whole, so a slider drawn along makes none');
  const last = softMurk({ ...posted[1], into: undefined });
  ok((await kept(arrival)) && MURK.version === v + 2 && MURK.low.every((q, k) => q === last.low[k]) && MURK.high.every((q, k) => q === last.high[k]) && MURK.midX === 320 && MURK.midZ === 640 && MURK.metres === MURK_METRES && from(MURK.low[east]) > 1 && from(MURK.low[east - 240]) === 0, "and the last of them lies in the record the haze reads, the wood's murk to the east of the middle");
  maker.step();
  ok(posted.length === 2 && (await kept(maker.settled())), 'sliders that stand ask nothing');
  // A slider moved and an arrival right after it, no frame between.
  MURK.tornM = 0;
  const after = maker.settled();
  const waits = posted.length === 3 && !(await kept(after));
  answer();
  ok(waits && (await kept(after)) && posted[2].tornM === 0, 'moved a moment before an arrival, a slider is waited for as well');
  Object.assign(MURK, { ...MURK_START, tornM: 0, edgeM: 420, settleKm: 1.5, strength: 1, heightM: 700, sightKm: 5, patches: 1, sizeKm: 3, drift: 3 });
  maker.step();
  ok(posted.length === 3, 'the strength, the height, the sight, the patches, their size and their drift ask for no map');
  Object.assign(MURK, MURK_START);
  maker.step();
  answer();
  // Another world: the answer still on its way is for one that went.
  maker.make(m, table);
  MURK.drawn.went = 1;
  const left = maker.settled();
  maker.stop();
  const w = MURK.version;
  answer();
  ok(!MURK.on && MURK.version === w && Number.isNaN(MURK.drawn.went) && (await kept(left)), 'an answer for a world that went is dropped, nobody waits for it, and nothing is kept of where a slider held the patches');
  // No worker: the page makes it itself.
  maker.make(m, table);
  worker!.onerror!();
  ok(MURK.on && MURK.version === w + 1 && ended === 1, 'a worker that fails leaves the page to make it itself, and the ask is not lost');
  const [laidBefore, asked] = [maker.laid, posted.length];
  MURK.edgeM = 100;
  maker.step();
  ok(maker.laid === laidBefore + 1 && posted.length === asked, 'and every one after it');
  // A world of the owner's with no converted ground, and one whose areas are all alike.
  const own = new AreaMap();
  own.begin(null);
  const none = await own.askLand();
  own.name(null, false, null);
  own.step(true);
  const count = posted.length;
  maker.make(own, murkTable(own.areas.length, own.common, () => [0.002, 0.002, 0.002, 0.002, 0.002]));
  ok(none === null && !own.hasLand && own.on && own.areas.length === 1 && own.areas[0].name === '' && !MURK.on && posted.length === count, 'a world with no converted ground is one unnamed area with no murk and no error, and asks for nothing');
  maker.make(m, new Float64Array(m.areas.length * MURK_LEVELS));
  await maker.settled();
  ok(!MURK.on && posted.length === count, 'nor does one whose areas all have the same air');
  maker.dispose();
  Object.assign(MURK, MURK_START);
  G.Worker = had;
}

console.log(`\nmurkMap: ${checks} checks passed`);
