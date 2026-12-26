// What the player stands in (`src/sky/air/murkHere.ts`): how much of each of a world's areas lies in a square about them, which the weather
// draws its sky, rain, shadows and sounds by. The game's own code under node:
//   1. the shares: each area's part of the square, to the point; the square as wide as the edge's slider and, high up, twice the height
//      over the ground, never past a kilometre; four areas at most, each less the fifth's share;
//   2. no share jumps, walked, driven and flown straight over whole worlds (the limits are told where they stand); handed on by two, each
//      less the third's, half the view turns over in one frame at some corners;
//   3. the area what cannot be blended goes by turns over once a border and not with every step on one;
//   4. a frame makes nothing: the shares, what the weather blends by them, what falls and the levels' numbers, in twelve fresh processes.
// The worlds are read from the packs converted on this machine, nothing of theirs kept; without them a made-up land stands in.
//   node tools/swg/tests/murkHere.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFault } from './atBase.ts';
import { packs, terrainOf } from './horizonWorld.ts';
import { MURK, MURK_METRES, MURK_POINTS } from '../../../src/sky/air/murkApi.ts';
import * as HERE from '../../../src/sky/air/murkHere.ts';
import { AreaMap, type AreaGround } from '../../../src/sky/air/murkMap.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const N = MURK_POINTS;
const MID = (N - 1) / 2;
type Map_ = InstanceType<typeof AreaMap>;
type Here = InstanceType<typeof HERE.MurkHere>;

/** A made-up land: each point's area and its height by its column and row from the middle, in the game's frame. */
async function made(areaOf: (i: number, j: number) => number, heightOf: (i: number, j: number) => number = () => 0, across = 16384): Promise<Map_> {
  const land: AreaGround = {
    centerX: 0,
    centerZ: 0,
    template: { mapWidthInMeters: across },
    environmentFamilies: new Map(Array.from({ length: 12 }, (_, k) => [k, { name: `area ${k}` }])),
    waterAt: () => -Infinity,
    generatePoles: (sx, sz, n, step) => {
      const at = Array.from({ length: n * n }, (_, k) => [-(sx / step + (k % n)), sz / step + Math.floor(k / n)] as const);
      return Promise.resolve({ heights: Float32Array.from(at, ([i, j]) => heightOf(i, j)), environments: Uint8Array.from(at, ([i, j]) => areaOf(i, j)), seasonal: new Uint8Array(n * n) });
    },
  };
  return await mapped(land);
}
async function mapped(land: AreaGround): Promise<Map_> {
  const map = new AreaMap();
  map.begin(land);
  map.lay((await map.askLand())!, null);
  map.name(null, false, null);
  map.step(true);
  return map;
}
function stand(h: Here, map: Map_, x: number, z: number, y = 0): void {
  h.x = x;
  h.y = y;
  h.z = z;
  h.work(map);
}
/** The share handed on of the terrain's own area `id`. */
const share = (h: Here, map: Map_, id: number): number => {
  let s = 0;
  for (let a = 0; a < h.count; a++) if (map.areas[h.area[a]].id === id) s += h.share[a];
  return s;
};
const total = (h: Here): number => Array.from(h.share.subarray(0, h.count)).reduce((a, b) => a + b, 0);
MURK.edgeM = 200;

// ---------------------------------------------------------------- 1. the shares
{
  // Four quarters meeting half a step off the middle, on level ground at 50 m.
  const map = await made((i, j) => (i > 0 ? 1 : 2) + (j > 0 ? 2 : 0), () => 50);
  const h = new HERE.MurkHere();
  const corner = MURK_METRES / 2;
  stand(h, map, corner, corner, 51);
  ok(h.count === 4 && [1, 2, 3, 4].every((k) => Math.abs(share(h, map, k) - 0.25) < 1e-12) && h.wide === 200, 'where four areas meet, each has a quarter');
  let off = 0;
  for (const [x, z] of [[0, 0], [70, -20], [-60, 100], [131, 33], [-67, -68]]) {
    stand(h, map, x, z, 51);
    const [u, v] = [Math.min(1, Math.max(0, (x + 100 - corner) / 200)), Math.min(1, Math.max(0, (z + 100 - corner) / 200))];
    const want = [0, u * (1 - v), (1 - u) * (1 - v), u * v, (1 - u) * v];
    for (let k = 1; k <= 4; k++) off = Math.max(off, Math.abs(share(h, map, k) - want[k]));
    if (Math.abs(total(h) - 1) > 1e-12) off = 1;
    for (let a = 1; a < h.count; a++) if (h.share[a] > h.share[a - 1]) off = 1;
  }
  ok(off < 1e-12, `each at its part of the square about the player, to the point (within ${off.toExponential(1)}), the strongest first, summing to one`);
  // Higher up the square widens, and the ground it is told over is the map's own.
  const wide = [51, 149, 151, 300, 549, 551, 5000].map((y) => { stand(h, map, corner + 90, corner, y); return h.wide; });
  ok(wide.join() === '200,200,202,500,998,1000,1000' && Math.abs(share(h, map, 1) + share(h, map, 3) - 0.59) < 1e-12, `the square is the edge's 200 m near the ground, twice the height over it from 100 m up, a kilometre at most (${wide.join(', ')} m at 1, 99, 101, 250, 499, 501 and 4,950 m over it)`);
  MURK.edgeM = 600;
  const again = (stand(h, map, corner, corner, 51), h.wide);
  MURK.edgeM = 200;
  ok(again === 600, "and it follows the edge's slider");
  // Counted once for a place: nothing moved, nothing worked out again.
  const twice = [h.work(map), h.work(map)];
  h.x += 0.01;
  ok(twice[0] && !twice[1] && h.work(map), 'standing still it is counted once');
  // The edge of the map, and far past it: the last points' own area.
  stand(h, map, 1e6, -1e6, 51);
  ok(h.count === 1 && share(h, map, 1) === 1, 'past the map it is the area of its last points');
}
{
  // Nine areas in a square of 150 m: four are handed on, less the fifth's.
  MURK.edgeM = 150;
  const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const map = await made((i, j) => ids[(((i % 3) + 3) % 3) + 3 * (((j % 3) + 3) % 3)]);
  const h = new HERE.MurkHere();
  stand(h, map, 10, 6, 0);
  const cell = MURK_METRES;
  MURK.edgeM = 200;
  const part = (at: number, k: number): number => Math.max(0, Math.min(at + 75, (k + 0.5) * cell) - Math.max(at - 75, (k - 0.5) * cell)) / 150;
  const all = ids.map((id) => { let s = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (ids[(((i % 3) + 3) % 3) + 3 * (((j % 3) + 3) % 3)] === id) s += part(10, i) * part(6, j); return s; }).sort((a, b) => b - a);
  const left = all.slice(0, 4).map((s) => s - all[4]);
  const want = left.map((s) => s / left.reduce((a, b) => a + b, 0)).filter((s) => s > 0);
  ok(h.count === 4 && want.length === 4 && want.every((s, a) => Math.abs(h.share[a] - s) < 1e-9), `of nine areas in one square the strongest four are handed on, each less the fifth's share (${want.map((s) => s.toFixed(2)).join(', ')})`);
}

// ---------------------------------------------------------------- 2. how fast they may move
interface Moved {
  /** The furthest any share moved in a frame, against the way gone and the square's own change over the square's width. */
  most: number;
  /** And in parts of the whole. */
  whole: number;
}
/** Straight lines over the land at a speed (m/s) and a height over the ground, sixty frames a second: how far the shares move in one of them. */
function lines(h: Here, map: Map_, land: number, speed: number, up: number, count: number, long: number): Moved {
  let seed = 11;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const was = new Float64Array(map.areas.length);
  const now = new Float64Array(map.areas.length);
  const out: Moved = { most: 0, whole: 0 };
  const step = speed / 60;
  const S = map.surface;
  for (let k = 0; k < count; k++) {
    const x0 = (rnd() - 0.5) * land * 0.95;
    const z0 = (rnd() - 0.5) * land * 0.95;
    const a = rnd() * Math.PI * 2;
    let wide = 0;
    h.reset();
    for (let s = 0; s < long; s += step) {
      const x = x0 + Math.cos(a) * s;
      const z = z0 + Math.sin(a) * s;
      if (Math.abs(x) > land / 2 || Math.abs(z) > land / 2) break;
      const u = (x - map.midX) / map.metres + MID;
      const v = (z - map.midZ) / map.metres + MID;
      const at = Math.round(v) * N + Math.round(u);
      // Near the ground the player stands on it; higher up they hold one height, as a ship does, and the land falls and rises under them.
      stand(h, map, x, z, up < 50 ? S[at] - 1 + up : up);
      now.fill(0);
      for (let q = 0; q < h.count; q++) now[h.area[q]] += h.share[q];
      if (s > 0) {
        let moved = 0;
        for (let q = 0; q < now.length; q++) moved = Math.max(moved, Math.abs(now[q] - was[q]));
        const way = (step + Math.abs(h.wide - wide)) / Math.min(h.wide, wide);
        out.most = Math.max(out.most, moved / way);
        out.whole = Math.max(out.whole, moved);
      }
      wide = h.wide;
      was.set(now);
    }
  }
  return out;
}
/**
 * The limits. With the edge where its slider starts, on foot, driving or flying low, no share moves in a frame by more than three times the
 * way gone over the square's width. In a wider square (the slider further up, or from high up) more areas lie at once, and where five of them
 * are nearly alike what is left above the fifth is little and moves by a larger part of itself: there the limit is on what is seen, a
 * twentieth of the whole in one frame.
 */
const WAYS = 3;
const WHOLE = 0.05;
{
  const lands: { name: string; map: Map_; across: number }[] = [];
  for (const w of ['naboo', 'dathomir']) {
    if (!existsSync(join(packs, w, 'terrain.trn')) || !existsSync(join(packs, w, 'layout.json'))) continue;
    const swg = await terrainOf(join(packs, w));
    lands.push({ name: w === 'naboo' ? 'Naboo' : 'Dathomir', map: await mapped(swg as unknown as AreaGround), across: swg.template.mapWidthInMeters });
  }
  if (!lands.length) {
    console.log('note no converted Naboo or Dathomir here: a made-up land of small areas is flown over in their place');
    // Rounded patches of twelve areas some 200 m across, so that many meet at a point.
    lands.push({ name: 'the made-up land', map: await made((i, j) => Math.abs(Math.floor(Math.sin(i / 2.1 + 3 * Math.sin(j / 7)) * 3 + Math.cos(j / 1.7 + 2 * Math.sin(i / 9)) * 3 + 6)) % 12), across: 16384 });
  }
  const two = await withFault<typeof HERE>('src/sky/air/murkHere.ts', 'export const HERE_MOST = 4;', 'export const HERE_MOST = 2;');
  for (const { name, map, across } of lands) {
    const said: string[] = [];
    let near = 0;
    let whole = 0;
    for (const edgeM of [200, 400, 1000]) {
      MURK.edgeM = edgeM;
      const ways: [string, Moved][] = [
        ['walked', lines(new HERE.MurkHere(), map, across, 5, 0, 20, 400)],
        ['driven', lines(new HERE.MurkHere(), map, across, 40, 0, 40, 3000)],
        ['flown low', lines(new HERE.MurkHere(), map, across, 220, 0, 60, 6000)],
        ['flown at 400 m', lines(new HERE.MurkHere(), map, across, 220, 400, 60, 6000)],
      ];
      ways.forEach(([, m], k) => {
        if (edgeM === 200 && k < 3) near = Math.max(near, m.most);
        whole = Math.max(whole, m.whole);
      });
      said.push(`${edgeM} m: ${ways.map(([w, m]) => `${w} ${(100 * m.whole).toFixed(1)}`).join(', ')}`);
    }
    ok(near <= WAYS && whole <= WHOLE, `over ${name} no share moves in a frame by more than ${WAYS} times the way gone over the square's width at the edge's start (${near.toFixed(2)}), nor anywhere by more than a twentieth of the whole (of a hundred, by the edge: ${said.join('; ')})`);
    MURK.edgeM = 200;
    const jump = lines(new two.MurkHere() as unknown as Here, map, across, 220, 0, 60, 6000);
    ok(jump.most > WAYS && jump.whole > WHOLE, `handed on by two, each less the third's, it turns by ${(100 * jump.whole).toFixed(0)} of a hundred in one frame there (${jump.most.toFixed(0)} times the way)`);
  }
}

// ---------------------------------------------------------------- 3. what goes by the strongest area whole
{
  const map = await made((i) => (i > 0 ? 1 : 2));
  const edge = MURK_METRES / 2;
  const turns = (H: typeof HERE.MurkHere, way: (f: number) => number, frames: number): number => {
    const h = new H();
    let n = 0;
    let last = -1;
    for (let f = 0; f < frames; f++) {
      stand(h, map, edge + way(f), 0);
      if (last >= 0 && h.strongest !== last) n++;
      last = h.strongest;
    }
    return n;
  };
  const bare = await withFault<typeof HERE>('src/sky/air/murkHere.ts', 'const HERE_LEAD = 0.02;', 'const HERE_LEAD = 0;');
  const about = (f: number): number => (f % 2 ? 0.7 : -0.7);
  ok(turns(HERE.MurkHere, (f) => (f - 200) / 2, 400) === 1 && turns(HERE.MurkHere, about, 400) === 0 && turns(bare.MurkHere as unknown as typeof HERE.MurkHere, about, 400) > 300, 'the area what cannot be blended goes by turns over once a border, and not with every step of a player who stands on it');
  const h = new HERE.MurkHere();
  stand(h, map, edge + 30, 0);
  const near = map.areas[h.feet].id;
  stand(h, map, edge - 30, 0);
  ok(near === 1 && map.areas[h.feet].id === 2, "and the area's name on the screen is the one under the player's feet");
}
MURK.edgeM = 200;

// ---------------------------------------------------------------- 4. nothing made
{
  const child = fileURLToPath(new URL('./murkHereAlloc.ts', import.meta.url));
  const run = (): Promise<{ frame: number | string; areas: number; levels: number }> =>
    new Promise((resolve, reject) => {
      const p = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', child], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      p.stdout.on('data', (d) => (out += d));
      p.stderr.on('data', (d) => (err += d));
      p.on('close', () => {
        try {
          resolve(JSON.parse(out.trim().split('\n').pop() ?? ''));
        } catch {
          reject(new Error(`the measuring process gave no answer: ${err.slice(0, 600)}`));
        }
      });
    });
  const all: Awaited<ReturnType<typeof run>>[] = [];
  // Two at a time, as many as this machine is asked for by one suite.
  for (let k = 0; k < 6; k++) all.push(...(await Promise.all([run(), run()])));
  // A number made in every frame is sixteen bytes. What is left is once a border, not once a frame: the clouds' rain told of the new area.
  ok(all.every((a) => typeof a.frame === 'number' && a.frame < 1 && a.areas >= 4 && a.levels > 100), `a frame of the weather over a land of many areas makes nothing in 12 of 12 fresh processes (${all.map((a) => (typeof a.frame === 'number' ? `${a.frame.toFixed(3)} B` : a.frame)).join(', ')})`);
}

console.log(`\nmurkHere: ${checks} checks passed`);
