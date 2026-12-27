// The sky per place (Map-maker II's ninth wave, DESIGN.md §2.11 and §12) and the areas round the player: a place of ours names one
// of the environment families of the sky in force, a weather kind and a grade look, laid over the terrain's own areas, and the
// weather draws each area at the share of it that lies round the player. Held here, through the real `Weather` (loaded under the
// off-proof's hook, since the weather names some neighbours without an extension) on a stand-in sky and terrain:
//
//   1. within one area, with no places source, the weather's rows, family, mix, what falls and every channel's weight are
//      dd994e9's own weather's (loaded out of git), frame for frame, by `Object.is`, and so with a falling effect's file failed to
//      load (never wanted, over plain rows and area by area); an index whose places name no sky changes nothing anywhere;
//   2. between two areas the sky is by the way walked and never by the clock: each area at the part of the square round the player it
//      covers, turned back by turning back, standing still on the border standing still;
//   3. a place naming a family is an area like the terrain's own, its blocks' textures asked for as it comes, one smaller than the
//      square drawn at its part of it; the console's held family first; a family the sky lacks warned of once and the table's
//      fallback drawn; the level the schedule's in both, the same as a weather with no places at the same moment;
//   4. a place's weather kind forced over the rows at the world's level, at its area's share (each area through `effectFor` with its own
//      kind), and the console's kind first;
//   5. what is another map or another place altogether (places landed, a jump) is drawn as it stands once its pictures are in, or were
//      waited for long enough, what was drawn before it whole until then;
//   6. a world's own climate written into the schedule's weights in place (the wind's pattern made again), only for its pack;
//   7. the index (`PlaceIndex.skyAt`): the smallest place naming a field answers it, a smaller place naming none leaves the
//      larger's, the world row's under all; and a world loaded with no arrival (the creator's captured place) reads none of
//      the last world's rows (`placesFileFor`, as `App.placesNow` asks the keeper).
//
// Run: node tools/swg/tests/placeSky.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO, extractOldSrc } from './airTrees.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The commit the sky per place was built on: "today" for the proof within one area. */
const BASE = 'dd994e9';
/** That trace's hash as dd994e9's weather made it, for a checkout git cannot answer (held to the live old code where it can). */
const BASE_TRACE = '0c0a4c10ea0a';
/** The same walk's hash with a falling effect's file failed to load (`failedFiles`), as dd994e9's weather made it. */
const BASE_TRACE_FAILED = '0a2549a4cde6';

const NEW = join(REPO, 'src');
let OLD: string | null = null;
try {
  OLD = extractOldSrc(BASE);
} catch {
  OLD = null;
}
process.on('exit', () => {
  if (OLD) rmSync(dirname(OLD), { recursive: true, force: true });
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: OLD ? [OLD, NEW] : [NEW], packageBase: join(REPO, 'package.json') } });
type Mod = Record<string, unknown>;
const load = async (root: string, p: string): Promise<Mod> => (await import(pathToFileURL(join(root, p)).href)) as Mod;
const THREE = (await import('three')) as typeof import('three');
const Wm = await load(NEW, 'world/weather.ts');
const Wind = (await load(NEW, 'world/wind.ts')) as typeof import('../../../src/world/wind.ts');
const Places = (await load(NEW, 'world/places.ts')) as typeof import('../../../src/world/places.ts');
const LF = (await load(NEW, 'world/editFiles/locationsFile.ts')) as typeof import('../../../src/world/editFiles/locationsFile.ts');
const OldWm = OLD ? await load(OLD, 'world/weather.ts') : null;

// --- the stand-in sky: three families of five levels (the desert rains, Mos Eisley blows dust, the unnamed rows are clear) ---
type Block = { name: string; weatherIndex: number; windSpeedScale: number; fog: { enabled: boolean; min: number; max: number }; cameraEffect: { file: string; kind: string; strength: number } | null };
const BLOCKS: Block[] = [];
const FAMILIES: [string, string | null, number][] = [
  ['desert', 'rain', 0],
  ['moseisley', 'dust', 5],
  ['', null, 10],
];
for (const [name, kind] of FAMILIES)
  for (let l = 0; l < 5; l++) BLOCKS.push({ name, weatherIndex: l, windSpeedScale: 2 + l, fog: { enabled: false, min: 0, max: 0 }, cameraEffect: kind && l > 0 ? { file: `fx_${kind}_${l}.prt`, kind, strength: 0.25 * l } : null });
const EFFECTS = { rain: ['fx_frain_a.prt', 'fx_frain_b.prt', 'fx_frain_c.prt'], dust: ['fx_fdust_a.prt', 'fx_fdust_b.prt', 'fx_fdust_c.prt'], snow: ['fx_fsnow_a.prt', 'fx_fsnow_b.prt'] };

/** The stand-in terrain: Mos Eisley's family west of x = -140, the desert's elsewhere. Its raw x runs against the game's, as a real one's. */
const terrainOf = (idAt: (gx: number) => number, names: [number, string][]) => ({
  centerX: 0,
  centerZ: 0,
  template: { mapWidthInMeters: 4096 },
  environmentFamilies: new Map(names.map(([id, name]) => [id, { name }])),
  environmentAt: idAt,
  environmentIfCached: idAt,
  waterAt: () => -Infinity,
  generatePoles: (startX: number, _startZ: number, n: number, step: number) =>
    Promise.resolve({ heights: new Float32Array(n * n), environments: Uint8Array.from({ length: n * n }, (_, k) => idAt(-(startX + (k % n) * step))), seasonal: new Uint8Array(n * n) }),
});
const swg = terrainOf((x) => (x < -140 ? 2 : 1), [
  [1, 'desert'],
  [2, 'moseisley'],
]);
/** Where the map puts that border: half way between its own points at -192 and -128. */
const BORDER = -160;
/** The square round the player at the edge's start, metres. */
const WIDE = 200;

type W = Record<string, unknown> & { update(dt: number, p: unknown, ctx: unknown): void; force(f: unknown): void; configure(s: unknown): void; setClimate(pack: string, w: number[] | null): void; placesMoved(snap: boolean): void; state: Record<string, unknown>; describe(o?: unknown): Record<string, unknown>; places: unknown };
type Rows = { name: string; byLevel: Int16Array; kind?: string | null };
type X = Record<string, unknown> & { nameAreas(whole: boolean): boolean; look(at: unknown): void; stand(): void; drawnRows: (Rows | null)[]; drawnShare: Float64Array; drawnCount: number; current: Rows; wantFile: string[]; wantWeight: Float32Array; wantCount: number };
interface Stood {
  w: W;
  x: X;
  asked: string[];
}

const SETTINGS = { weather: true, weatherDensity: 1, rainOpacity: 0.55, wetSurfaces: true, weatherShadows: true, weatherForce: -1, weatherKind: 0, lifeDay: 0 };
const P = new THREE.Vector3();

/**
 * A weather of a module (today's or dd994e9's) on the stand-in sky and terrain, standing at `P`, its textures loaded but Mos Eisley's
 * (asked for, then ready; never ready with `late`), with an index of places over the terrain's areas where one is given.
 */
async function weather(mod: Mod, held = 3, idx: InstanceType<typeof Places.PlaceIndex> | null = null, ground: unknown = swg, late = false): Promise<Stood> {
  const w = new (mod.Weather as new (p: unknown) => W)({ world: null });
  const x = w as unknown as X;
  const asked: string[] = [];
  const ready = new Set<Block>();
  x.sky = {
    lighting: { windSpeedScale: 4, shadowScale: 1 },
    data: { blocks: BLOCKS, weather: { effects: EFFECTS } },
    texturesReady: (b: Block) => b.name !== 'moseisley' || ready.has(b),
    ensureTextures: (b: Block) => {
      asked.push(`${b.name}:${b.weatherIndex}`);
      if (!late) ready.add(b);
      return Promise.resolve();
    },
    setMix: () => undefined,
    setWind: () => undefined,
    setOvercast: () => undefined,
    sheetAloft: new Float64Array(3),
    sheetAloftOn: false,
    mixLength: 1,
    mixBlock: () => BLOCKS[0],
    mixWeights: new Float64Array([1, 0, 0, 0]),
  };
  x.reason = null;
  x.packId = 'tatooine';
  x.hasWeatherData = true;
  x.seed = 4242;
  x.weights = [50, 20, 15, 10, 5];
  x.levels = 5;
  const byName = x.rowsByName as Map<string, Rows>;
  for (const [name, , at] of FAMILIES) byName.set(name, { name, byLevel: Int16Array.from([at, at + 1, at + 2, at + 3, at + 4]) });
  x.firstRows = byName.get('desert');
  if (idx) w.places = adapter(idx);
  w.configure({ ...SETTINGS, weatherForce: held });
  if (mod === Wm) {
    (x.areas as { begin(g: unknown): void }).begin(ground);
    await (x as unknown as { askLand(token: unknown): Promise<void> }).askLand(x.token);
    x.look(P);
    x.stand();
    asked.length = 0;
  } else {
    x.terrain = { swg: ground };
    x.current = byName.get('desert')!;
  }
  return { w, x, asked };
}

const adapter = (idx: InstanceType<typeof Places.PlaceIndex>) => ({ skyAt: (px: number, pz: number, out: unknown) => idx.skyAt(px, pz, out as InstanceType<typeof Places.PlaceSky>) });

/** The share of a family's rows drawn now, of those with a kind (or none) where one is asked. */
function shareOf(x: X, name: string, kind?: string | null): number {
  let s = 0;
  for (let a = 0; a < x.drawnCount; a++) if (x.drawnRows[a]?.name === name && (kind === undefined || (x.drawnRows[a]!.kind ?? null) === kind)) s += x.drawnShare[a];
  return s;
}
/** What is wanted to fall, by file. */
const wanted = (x: X): Record<string, number> => Object.fromEntries(x.wantFile.slice(0, x.wantCount).map((f, i) => [f, x.wantWeight[i]]));

/** One frame's numbers: the family, its id, the mix, what falls and every channel wanted, with its weight. */
function frameOf(w: W, x: X): unknown[] {
  const s = w.state;
  const d = w.describe();
  const n = x.wantCount;
  return [s.family, s.familyId, s.kind, s.rain, s.snow, s.dust, s.level, (d.mix as string[]).join('|'), x.current?.name ?? null, n, ...x.wantFile.slice(0, n), ...Array.from(x.wantWeight.subarray(0, n))];
}

/** Two traces equal value for value by `Object.is`. */
function same(a: unknown[][], b: unknown[][]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false;
    for (let k = 0; k < a[i].length; k++) if (!Object.is(a[i][k], b[i][k])) return false;
  }
  return true;
}

const realNow = Date.now;
let now = 1.79e12;
Date.now = () => now;
const realWarn = console.warn;
const CTX = { daylight: 0.8, groundAt: () => 0 };

/** A frame of every weather with the player at game x, z = 20. */
function frame(ws: Stood[], at: number): void {
  now += 1000 / 60;
  P.set(at, 0, 20);
  for (const { w } of ws) w.update(1 / 60, P, CTX);
}
/** The way from one x to another in even frames, `each` called after every one. */
function cross(ws: Stood[], from: number, to: number, frames: number, each: (at: number) => void = () => undefined): void {
  for (let f = 1; f <= frames; f++) {
    const at = from + ((to - from) * f) / frames;
    frame(ws, at);
    each(at);
  }
}

/** Within one area at a time: the desert as the held level comes, then (a jump and five seconds on, uncounted) Mos Eisley at 3 and down to 2. */
function apart(ws: Stood[]): unknown[][][] {
  const out: unknown[][][] = ws.map(() => []);
  const keep = (): void => ws.forEach(({ w, x }, i) => out[i].push(frameOf(w, x)));
  cross(ws, 300, 110, 700, keep);
  cross(ws, -400, -400, 300);
  cross(ws, -400, -300, 200, keep);
  for (const { w } of ws) w.configure({ ...SETTINGS, weatherForce: 2 });
  cross(ws, -300, -400, 300, keep);
  return out;
}

const traceHash = (t: unknown[][]): string => createHash('sha1').update(JSON.stringify(t)).digest('hex').slice(0, 12);
const placeFile = (rows: unknown[]) => {
  const read = LF.readLocationsFile(LF.locationsFileText('tatooine', 'raw', rows as never), 'tatooine', 'ground');
  assert.ok(read.problem === null && read.skipped.length === 0, `the test's file reads (${read.problem ?? read.skipped.map((s) => s.why).join('; ')})`);
  return new Places.PlaceIndex().build({ rows: read.rows, centre: { x: 0, z: 0 } });
};
/** A place of ours round game (400, 20) (raw (-400, 20) about the origin), wide enough to hold the square whole. */
const wide = (o: Record<string, unknown>) => ({ kind: 'place', shape: { kind: 'circle', c: [-400, 20], r: 250 }, ...o });

try {
  // ---- 1. within one area ----
  {
    P.set(300, 0, 20);
    // An index of a place that names no sky, and the world row with none: the places say nothing of the sky.
    const plain = LF.readLocationsFile(LF.locationsFileText('tatooine', 'raw', [{ id: 'yard', kind: 'zone', shape: { kind: 'circle', c: [200, 20], r: 80 } }, { id: 'world', kind: 'world', loading: ['x'] }] as never), 'tatooine', 'ground');
    const idx = new Places.PlaceIndex().build({ rows: plain.rows, centre: { x: 0, z: 0 } });
    ok(!idx.hasSky, 'an index whose places name no sky says it has none');
    const sets = [await weather(Wm), await weather(Wm, 3, idx)];
    if (OldWm) sets.push(await weather(OldWm));
    const traces = apart(sets);
    ok(traces[0].some((fr) => fr[0] === 'moseisley') && traces[0].some((fr) => fr[0] === 'desert') && traces[0].some((fr) => (fr[3] as number) > 0) && traces[0].some((fr) => (fr[5] as number) > 0), 'the walk stands in both areas, rain falling in the desert and dust in Mos Eisley');
    const h = traceHash(traces[0]);
    if (OldWm) {
      ok(same(traces[0], traces[2]), `within one area every frame (family, id, mix, what falls, each channel's weight) is ${BASE}'s own weather's, by Object.is`);
      ok(traceHash(traces[2]) === BASE_TRACE, `the recorded hash is ${BASE}'s own trace's (so it cannot go stale unseen): ${traceHash(traces[2])}`);
    } else ok(h === BASE_TRACE, `git cannot answer: the trace held to ${BASE}'s recorded hash (${h})`);
    // Over the border and back besides.
    const two = [await weather(Wm), await weather(Wm, 3, idx)];
    const over: unknown[][][] = [[], []];
    cross(two, 300, -300, 720, () => two.forEach(({ w, x }, i) => over[i].push(frameOf(w, x))));
    cross(two, -300, 300, 720, () => two.forEach(({ w, x }, i) => over[i].push(frameOf(w, x))));
    ok(same(traces[0], traces[1]) && same(over[0], over[1]), 'an index whose places name no sky leaves every frame the weather with none would draw, over the border too');
  }
  {
    // The same with a falling effect whose file failed to load (`failedFiles`, which `want` asks): that file carries no weight and
    // adds nothing to what falls, frame for frame as dd994e9's.
    P.set(300, 0, 20);
    const FAILED = ['fx_rain_3.prt', 'fx_dust_2.prt'];
    const sets = [await weather(Wm)];
    if (OldWm) sets.push(await weather(OldWm));
    for (const s of sets) for (const f of FAILED) (s.x.failedFiles as Set<string>).add(f);
    const traces = apart(sets);
    const t0 = traces[0];
    const files = (fr: unknown[]) => fr.slice(10, 10 + (fr[9] as number)) as string[];
    ok(t0.every((fr) => !files(fr).some((f) => FAILED.includes(f))) && t0.some((fr) => files(fr).includes('fx_rain_2.prt')) && t0.some((fr) => files(fr).includes('fx_dust_3.prt')), 'a file that failed to load is never wanted, while the files beside it are');
    if (sets.length > 1) ok(same(t0, traces[1]), `with a failed file, every frame (what falls, each channel's weight) is ${BASE}'s own weather's, by Object.is`);
    const h = traceHash(t0);
    ok(h === BASE_TRACE_FAILED, `the failed-file trace's recorded hash (${BASE}'s, held whether or not git answers): ${h}`);
  }

  // ---- 2. between two areas ----
  {
    P.set(100, 0, 20);
    const a = await weather(Wm);
    a.x.level = 3;
    // Mos Eisley's part of the square round the player, by the way walked alone.
    const part = (at: number): number => Math.min(1, Math.max(0, (BORDER - (at - WIDE / 2)) / WIDE));
    const there: number[] = [];
    const back: number[] = [];
    let off = 0;
    let falls = 0;
    const see = (into: number[]) => (at: number): void => {
      const s = shareOf(a.x, 'moseisley');
      into.push(s);
      off = Math.max(off, Math.abs(s - part(at)), Math.abs(shareOf(a.x, 'desert') - (1 - part(at))));
      const w = wanted(a.x);
      falls = Math.max(falls, Math.abs((w['fx_dust_3.prt'] ?? 0) - part(at)), Math.abs((w['fx_rain_3.prt'] ?? 0) - (1 - part(at))));
    };
    cross([a], 100, -300, 400, see(there));
    cross([a], -300, 100, 400, see(back));
    ok(off < 1e-9 && there.some((s) => s > 0.45 && s < 0.55) && there[there.length - 1] === 1, `walked over the border, each area is drawn at the part of a square of ${WIDE} m round the player it covers (within ${off.toExponential(1)})`);
    ok(falls < 1e-6, 'and its rain or its dust falls at that share');
    ok(there.slice(0, -1).every((s, k) => Math.abs(s - back[back.length - 2 - k]) < 1e-9), 'turning back on the way turns the sky back, the same share at the same place');
    cross([a], 100, BORDER, 200);
    const stood = [shareOf(a.x, 'moseisley'), a.w.state.family, JSON.stringify(wanted(a.x))].join();
    cross([a], BORDER, BORDER, 600);
    ok(stood.startsWith('0.5') && [shareOf(a.x, 'moseisley'), a.w.state.family, JSON.stringify(wanted(a.x))].join() === stood, 'ten seconds stood on the border and nothing of it moved: no clock runs it');
    // A step from the desert's edge to a hair over and back again keeps what cannot be blended.
    const before = a.x.current;
    let turns = 0;
    for (let f = 0; f < 200; f++) {
      const was = a.x.current;
      frame([a], BORDER + (f % 2 ? 1 : -1));
      if (a.x.current !== was) turns++;
    }
    ok(turns === 0 && a.x.current === before, 'stepping over the very border and back does not turn over what goes by the strongest area whole (the clouds\' rain)');
    // The clouds walk their wet schedule back whenever the rows' rain by level is written again: once a border, never in every frame of one.
    const R = ((await load(NEW, 'world/rainHere.ts')) as { RAIN_ROWS: { version: number } }).RAIN_ROWS;
    cross([a], BORDER, 100, 200);
    const [was, strongest] = [R.version, new Set<Rows>()];
    cross([a], 100, -400, 600, () => strongest.add(a.x.current));
    ok(R.version === was + 1 && strongest.size === 2, `over a whole crossing the clouds' rain is told of the other area's rows once (${R.version - was})`);
  }
  {
    // What the haze and the clear air read of the weather: how much of each level is in force, and whether the eye is under water.
    const M = ((await load(NEW, 'sky/air/murkApi.ts')) as typeof import('../../../src/sky/air/murkApi.ts')).MURK;
    P.set(300, 0, 20);
    const a = await weather(Wm, 4);
    let off = 0;
    let between = 0;
    cross([a], 300, 300, 900, () => {
      const level = a.w.state.level as number;
      if (level % 1 !== 0) between++;
      off = Math.max(off, Math.abs(M.levels.reduce((s, v) => s + v, 0) - 1), Math.abs(M.levels.reduce((s, v, l) => s + l * v, 0) - level), M.levels.filter((v) => v > 0).length > 2 ? 1 : 0);
    });
    ok(off < 1e-12 && between > 100 && M.levels[4] === 1, 'how much of each weather level is in force is told each frame, two levels at most, from the clear day up to the severe storm');
    const camera = new THREE.PerspectiveCamera();
    const eye = (y: number): boolean => {
      camera.position.set(300, y, 20);
      (a.w as unknown as { updateView(dt: number, c: unknown, ctx: unknown): void }).updateView(1 / 60, camera, { waterAt: () => 10, groundAt: () => 0 });
      return M.underWater;
    };
    const [over, under] = [eye(10.1), eye(9.9)];
    (a.w as unknown as { detach(): void }).detach();
    ok(!over && under && !M.underWater && M.levels[0] === 1 && !M.on, 'and whether the eye is under water, with no falling effects made too (the Effects switch off); a world left behind leaves none of it');
  }

  // ---- 3. a place's family ----
  {
    const idx = placeFile([wide({ id: 'cantina', env: 'moseisley' })]);
    P.set(0, 0, 20);
    const a = await weather(Wm, 3, idx);
    const b = await weather(Wm);
    // Unheld: the schedule's level, so both weathers walk the same clock.
    a.w.configure({ ...SETTINGS });
    b.w.configure({ ...SETTINGS });
    const seen: { share: number; place: unknown; asked: number; level: unknown; sched: unknown; levelB: unknown; schedB: unknown }[] = [];
    const note = (): void => void seen.push({ share: shareOf(a.x, 'moseisley'), place: a.w.state.place, asked: a.asked.length, level: a.w.state.level, sched: a.w.state.scheduled, levelB: b.w.state.level, schedB: b.w.state.scheduled });
    cross([a, b], 0, 0, 60, note);
    ok(a.w.state.family === 'desert' && a.w.state.place === null && seen.every((s) => s.share === 0 && s.asked === 0), "outside the place, the terrain's own family (the desert), and nothing of the place's asked for");
    seen.length = 0;
    cross([a, b], 0, 400, 240, note);
    let jumped = 0;
    for (let k = 1; k < seen.length; k++) jumped = Math.max(jumped, Math.abs(seen[k].share - seen[k - 1].share));
    const [rise, all] = [seen.findIndex((s) => s.share > 0), seen.findIndex((s) => s.share === 1)];
    ok(a.w.state.family === 'moseisley' && a.w.state.place === 'cantina' && rise > 0 && all > rise + 60 && jumped <= (3 * (400 / 240)) / WIDE + 1e-9, `walked into, its family comes in with the way (over ${(((all - rise) * 400) / 240).toFixed(0)} m, no frame past ${jumped.toFixed(3)}), and the state names the place`);
    ok(seen[rise].asked > 0 && a.asked.every((s) => s.startsWith('moseisley:')) && !b.asked.length, "its family's textures asked for as it came in (a block still loading drawn at nothing until it is ready), as a border walked over asks them");
    ok(seen.every((s) => Object.is(s.level, s.levelB) && Object.is(s.sched, s.schedB)), "the level the schedule's inside and out, the same as a weather with no places at every moment");
    // The console's held family stands first.
    a.w.force({ family: 'desert' });
    cross([a, b], 400, 400, 4);
    ok(a.w.state.family === 'desert' && a.w.state.place === null && shareOf(a.x, 'desert') === 1, "the console's held family before a place's, the whole of it");
    a.w.force(null);
    cross([a, b], 400, 400, 4);
    ok(a.w.state.family === 'moseisley' && shareOf(a.x, 'moseisley') === 1, "and the place's again once it is let go");
    cross([a, b], 400, 0, 240);
    ok(a.w.state.family === 'desert' && a.w.state.place === null && shareOf(a.x, 'desert') === 1, "walked out, the terrain's own again");
  }
  {
    // A place smaller than the square: its part of it and no more, whatever the player's feet stand on.
    const idx = placeFile([{ id: 'cantina', kind: 'place', shape: { kind: 'circle', c: [-384, 0], r: 60 }, env: 'moseisley' }]);
    P.set(384, 0, 0);
    const a = await weather(Wm, 3, idx);
    now += 1000 / 60;
    a.w.update(1 / 60, P, CTX);
    const s = shareOf(a.x, 'moseisley');
    ok(a.w.state.place === 'cantina' && Math.abs(s - (64 * 64) / (WIDE * WIDE)) < 1e-9, `in the middle of a place 120 m across the state names it, and its sky is drawn at its part of the square (${(100 * s).toFixed(0)}%), never whole`);
  }
  {
    // A family the sky lacks: warned of once, the table's fallback (its unnamed rows) drawn.
    P.set(400, 0, 20);
    const warned: string[] = [];
    console.warn = (...args: unknown[]) => void warned.push(args.join(' '));
    const a = await weather(Wm, 3, placeFile([wide({ id: 'odd', env: 'nosuchfamily' })]));
    cross([a], 400, 400, 200);
    a.w.placesMoved(false);
    cross([a], 400, 400, 200);
    console.warn = realWarn;
    ok(warned.filter((s) => s.includes('nosuchfamily')).length === 1, "a family the sky lacks is warned of once, in the table's own words");
    ok(a.x.current.name === '' && a.w.state.family === 'nosuchfamily' && shareOf(a.x, '') === 1, "and the table's own fallback (its unnamed rows) drawn under the place's name");
  }
  {
    // Terrain that names its family under the id nought, which the ground without a word wears too: a place over it and out again.
    P.set(0, 0, 20);
    const a = await weather(Wm, 3, placeFile([wide({ id: 'cantina', env: 'moseisley' })]), terrainOf(() => 0, [[0, 'desert']]));
    cross([a], 0, 400, 200);
    const inside = a.w.state.family;
    cross([a], 400, 0, 200);
    ok(inside === 'moseisley' && a.w.state.family === 'desert' && a.w.state.familyId === 0, "walked out onto terrain of family id nought, the terrain's own family again");
  }

  // ---- 4. a place's weather kind ----
  {
    // A shelter of ours forcing snow over the desert's rows, at the held level 3 (forced snow's second effect, strength 1).
    P.set(0, 0, 20);
    const a = await weather(Wm, 3, placeFile([wide({ id: 'shelter', weather: 'snow' })]));
    // Standing at the held level from the start (a hold eases in over a few seconds).
    a.x.level = 3;
    cross([a], 0, 0, 30);
    ok(a.x.wantCount === 1 && wanted(a.x)['fx_rain_3.prt'] === 1, "outside it, the desert's own rain at the level");
    let off = 0;
    let half = '';
    cross([a], 0, 400, 240, () => {
      const snow = shareOf(a.x, 'desert', 'snow');
      const w = wanted(a.x);
      off = Math.max(off, Math.abs((w['fx_fsnow_b.prt'] ?? 0) - snow), Math.abs((w['fx_rain_3.prt'] ?? 0) - (1 - snow)));
      if (!half && snow > 0.4 && snow < 0.6) half = `at ${snow.toFixed(3)}: rain ${w['fx_rain_3.prt']?.toFixed(3)}, snow ${w['fx_fsnow_b.prt']?.toFixed(3)}`;
    });
    ok(off < 1e-6 && half !== '', `crossing in, the place's snow at its share of the sky and the desert's rain at the rest (${half})`);
    ok(a.x.wantCount === 1 && wanted(a.x)['fx_fsnow_b.prt'] === 1 && a.w.state.kind === 'snow' && a.w.state.placeKind === 'snow' && a.w.state.placeWeather === 'shelter' && a.w.state.place === null && a.w.state.family === 'desert', "inside, the place's snow alone at the world's level, and the state names the place and its kind");
    ok(a.x.current.name === 'desert' && a.x.current.byLevel === (a.x.rowsByName as Map<string, Rows>).get('desert')!.byLevel, "the rows drawn are the desert's own blocks (the sky draws the same), a copy carrying the kind");
    a.w.force({ kind: 'dust' });
    frame([a], 400);
    ok(a.w.state.kind === 'dust' && a.x.wantFile[0] === 'fx_fdust_c.prt', "the console's forced kind before a place's");
    a.w.force(null);
    // The wet replay's view of the past reads the kind the rows carry: snow fell here, not the desert's rain.
    const fall = (a.x as unknown as { fallingAt(level: number, kind: 'rain' | 'snow'): number }).fallingAt.bind(a.x);
    ok(fall(3, 'snow') === 1 && fall(3, 'rain') === 0, "the replay of what fell reads the place's kind over the rows (snow 1, rain 0 at level 3)");
  }
  {
    // Area by area with a failed file (`want`'s own check): crossing into the shelter's snow whose file failed to load, the desert's
    // rain at its share and no snow at all; inside, nothing falls.
    P.set(0, 0, 20);
    const a = await weather(Wm, 3, placeFile([wide({ id: 'shelter', weather: 'snow' })]));
    (a.x.failedFiles as Set<string>).add('fx_fsnow_b.prt');
    a.x.level = 3;
    let bad = 0;
    let met = false;
    cross([a], 0, 400, 240, () => {
      const snow = shareOf(a.x, 'desert', 'snow');
      if (snow > 0.4 && snow < 0.6) met = true;
      const w = wanted(a.x);
      if (snow < 1 ? a.x.wantCount !== 1 || Math.abs(w['fx_rain_3.prt'] - (1 - snow)) > 1e-6 || !((a.w.state.rain as number) > 0) : a.x.wantCount !== 0 || a.w.state.rain !== 0) bad++;
      if (a.w.state.snow !== 0) bad++;
    });
    ok(met && bad === 0, "crossing in under a kind whose file failed, only the desert's rain is wanted, at its share, and no snow falls; inside nothing falls");
  }
  {
    // A place naming a family and a kind: that family's rows, carrying the kind.
    P.set(0, 0, 20);
    const a = await weather(Wm, 3, placeFile([wide({ id: 'yard', env: 'moseisley', weather: 'snow' })]));
    a.x.level = 3;
    cross([a], 0, 400, 240);
    ok(a.x.current.name === 'moseisley' && a.x.current.kind === 'snow' && a.w.state.kind === 'snow' && a.x.wantFile[0] === 'fx_fsnow_b.prt', "a place naming a family and a kind: Mos Eisley's rows carrying snow, and snow falls");
  }
  {
    // What falls worked out area by area is what the blended rows say, where no kind tells them apart.
    P.set(BORDER + 30, 0, 20);
    const a = await weather(Wm);
    const x = a.x as X & { collect(active: boolean): void; collectAreas(level: number, effects: unknown): void; applyMix(): void };
    let worst = 0;
    for (const level of [0, 0.25, 1, 1.5, 2.7, 3.999, 4]) {
      x.level = level;
      x.applyMix();
      x.collect(true);
      const plain = [x.rain, x.snow, x.dust, ...Object.entries(wanted(x)).sort().flat()];
      x.rain = x.snow = x.dust = 0;
      x.wantCount = 0;
      x.collectAreas(Math.round(level), EFFECTS);
      const byArea = [x.rain, x.snow, x.dust, ...Object.entries(wanted(x)).sort().flat()];
      if (plain.length !== byArea.length) worst = 1;
      plain.forEach((v, i) => (worst = Math.max(worst, typeof v === 'number' ? Math.abs(v - (byArea[i] as number)) : v === byArea[i] ? 0 : 1)));
    }
    ok(x.drawnCount === 2 && worst < 1e-6, `what falls worked out area by area is what the blended rows say where no place forces a kind (within ${worst.toExponential(1)}, at seven levels)`);
  }

  // ---- 5. another map, another place ----
  {
    const idx = placeFile([wide({ id: 'cantina', env: 'moseisley' })]);
    // Places landed behind a loading screen (`placesMoved(true)`) and in play (`false`): how many frames until they are drawn, and that
    // nothing between the two was.
    const run = async (snap: boolean): Promise<{ frames: number; between: boolean }> => {
      P.set(400, 0, 20);
      const a = await weather(Wm);
      cross([a], 400, 400, 60);
      a.w.places = adapter(idx);
      a.w.placesMoved(snap);
      let frames = 0;
      let between = false;
      while (frames < 600 && shareOf(a.x, 'moseisley') < 1) {
        frame([a], 400);
        frames++;
        if (shareOf(a.x, 'moseisley') !== 0 && shareOf(a.x, 'moseisley') !== 1) between = true;
      }
      return { frames, between };
    };
    const snapped = await run(true);
    const inPlay = await run(false);
    ok(snapped.frames === 2 && !snapped.between && inPlay.frames > 10 && inPlay.frames <= 40 && !inPlay.between, `places landed behind a loading screen are drawn the frame their pictures are in (${snapped.frames} frames); in play the map is named again a few rows a frame, and what stood is drawn whole until then (${inPlay.frames} frames)`);
  }
  {
    // A jump: the new place as it stands, no way between; what was drawn before it while its pictures are awaited, and no longer than three seconds.
    P.set(300, 0, 20);
    const a = await weather(Wm, 3, null, swg, true);
    cross([a], 300, 300, 30);
    let frames = 0;
    let other = 0;
    while (frames < 600 && shareOf(a.x, 'moseisley') === 0) {
      frame([a], -400);
      frames++;
      if (shareOf(a.x, 'moseisley') === 0 && shareOf(a.x, 'desert') !== 1) other++;
    }
    ok(other === 0 && shareOf(a.x, 'moseisley') === 1 && Math.abs(frames / 60 - 3) < 0.05, `a jump of more than 64 m to a place whose pictures never come waits three seconds with what stood drawn whole, then draws it (${frames} frames)`);
    const b = await weather(Wm);
    P.set(300, 0, 20);
    cross([b], 300, 300, 30);
    frame([b], -400);
    frame([b], -400);
    ok(shareOf(b.x, 'moseisley') === 1, 'and with its pictures in, the next frame');
  }

  // ---- 6. a world's own climate ----
  {
    P.set(300, 0, 20);
    const a = await weather(Wm);
    const weights = a.x.weights as number[];
    Wind.attachWind('tatooine', 'tatooine', 4242, weights, 5, BLOCKS as never);
    Wind.stepWindAloft();
    ok(Wind.windPattern() !== null, "the wind's pattern made for the world attached");
    a.w.setClimate('naboo', [1, 1, 1, 1, 1]);
    ok(weights.join() === '50,20,15,10,5' && Wind.windPattern() !== null, "another pack's climate moves nothing of the world attached");
    a.w.setClimate('tatooine', [9, 1]);
    ok(a.x.weights === weights && weights.join() === '9,1,1,1,1', "the world's own climate written into the schedule's weights in place, padded with its last weight (the wind's are the same array)");
    ok(Wind.windPattern() === null, "and the wind's pattern made again at its next step (its memo of levels was the old climate's)");
    a.w.setClimate('tatooine', null);
    const Sched = (await load(NEW, 'world/weatherSchedule.ts')) as typeof import('../../../src/world/weatherSchedule.ts');
    ok(weights.join() === Sched.climateFor('tatooine', 5).join() && Sched.CLIMATES.tatooine.join() === weights.join(), "let go, the table's own again (Tatooine's)");
    Wind.detachWind();
  }

  // ---- 7. the index ----
  {
    const idx = placeFile([
      { id: 'world', kind: 'world', env: 'desert', grade: { warmth: 0.1 } },
      { id: 'town', kind: 'city', shape: { kind: 'circle', c: [0, 0], r: 300 }, env: 'moseisley', weather: 'rain', grade: { gloom: 0.2 } },
      { id: 'square', kind: 'landmark', shape: { kind: 'circle', c: [0, 0], r: 30 } },
      { id: 'shrine', kind: 'place', shape: { kind: 'rect', min: [100, -10], max: [120, 10] }, grade: { heat: 0.5 } },
    ]);
    const sky = new Places.PlaceSky();
    idx.skyAt(0, 0, sky);
    ok(sky.env === 'moseisley' && sky.envFrom === 'town' && sky.weather === 'rain' && sky.grade?.gloom === 0.2, "in a landmark naming no sky inside a town naming one, the town's (a smaller place naming none leaves the larger's)");
    idx.skyAt(-110, 0, sky);
    ok(sky.env === 'moseisley' && sky.grade?.heat === 0.5 && sky.gradeFrom === 'shrine', 'in a smaller place naming a grade, its grade and the town\'s family (each field the smallest place naming it)');
    idx.skyAt(1000, 1000, sky);
    ok(sky.env === 'desert' && sky.envFrom === 'world' && sky.weather === null && sky.grade?.warmth === 0.1, "in no place, the world row's (under every place's), and no weather where it names none");
    // Each field the smallest place naming it, whichever of the two the file lists first.
    const shrine = { id: 'shrine', kind: 'place', shape: { kind: 'rect', min: [100, -10], max: [120, 10] }, env: 'desert', weather: 'snow', grade: { heat: 0.5 } };
    const town = { id: 'town', kind: 'city', shape: { kind: 'circle', c: [0, 0], r: 300 }, env: 'moseisley', weather: 'rain', grade: { gloom: 0.2 } };
    const orders = [[town, shrine], [shrine, town]].map((rows) => new Places.PlaceIndex().build({ rows: rows as never, centre: { x: 0, z: 0 } }).skyAt(-110, 0, new Places.PlaceSky()));
    ok(orders.every((s) => s.envFrom === 'shrine' && s.weatherFrom === 'shrine' && s.gradeFrom === 'shrine' && s.weather === 'snow' && s.grade?.heat === 0.5), "the smallest place naming a field answers it whichever is listed first (the larger town listed before the shrine in it, and after)");
    idx.ask.r = 500;
    idx.skyAt(1000, 1000, sky);
    ok(sky.envFrom === 'world' && sky.gradeFrom === 'world', "asked at the point itself whatever reach a no-build ask left in the kept ask (500 m would reach the town)");
    const worldOnly = placeFile([{ id: 'world', kind: 'world', grade: { warmth: 0.1 } }]);
    ok(worldOnly.hasSky && worldOnly.skyAt(5, 5, sky).grade?.warmth === 0.1, "an index whose world row alone names a sky field says it has one");
    const none = new Places.PlaceIndex().build({ rows: [], centre: { x: 0, z: 0 } });
    none.skyAt(0, 0, sky);
    ok(sky.env === null && sky.weather === null && sky.grade === null && !none.hasSky, 'an index of no rows says nothing of the sky');
  }
  {
    // A world loaded with no arrival (the creator's captured place, `showScene`): the game's index is built from the places
    // file only while it is the world loaded now's (`placesFileFor`, as `App.placesNow` asks the keeper), so the last world's
    // world row and places say nothing of the backdrop's sky, the weather's family and kind or its grade.
    const read = LF.readLocationsFile(LF.locationsFileText('monument', 'raw', [{ id: 'world', kind: 'world', env: 'moseisley', grade: { gloom: 0.4 } }, { id: 'yard', kind: 'place', shape: { kind: 'circle', c: [-200, 20], r: 60 }, weather: 'snow' }] as never), 'monument', 'ground');
    const file = { locations: read.rows, pois: [], noBuild: [] };
    ok(Places.placesFileFor(file, 'monument', 'monument') === file && Places.placesFileFor(file, 'monument', 'tatooine') === null && Places.placesFileFor(null, 'tatooine', 'tatooine') === null, "the file is the world loaded now's only while it was read for that world");
    const keeper = new Places.PlaceIndexKeeper();
    const yes = () => true;
    const sky = new Places.PlaceSky();
    const played = keeper.now(Places.placesFileFor(file, 'monument', 'monument'), { x: 0, z: 0 }, 1, false, yes);
    played.skyAt(200, 20, sky);
    ok(played.hasSky && sky.env === 'moseisley' && sky.weather === 'snow' && sky.grade?.gloom === 0.4, 'on the world it was read for, its world row and places name the sky');
    const backdrop = keeper.now(Places.placesFileFor(file, 'monument', 'tatooine'), { x: 0, z: 0 }, 1, false, yes);
    backdrop.skyAt(200, 20, sky);
    ok(!backdrop.hasSky && sky.env === null && sky.weather === null && sky.grade === null, "on another world loaded with no arrival, the last world's rows say nothing (no family, kind or grade)");
    // The weather handed the index as the game hands it: the backdrop's own terrain family, nothing forced over it.
    P.set(200, 0, 20);
    const a = await weather(Wm);
    a.w.places = { skyAt: (px: number, pz: number, out: unknown) => keeper.now(Places.placesFileFor(file, 'monument', 'tatooine'), { x: 0, z: 0 }, 1, false, yes).skyAt(px, pz, out as InstanceType<typeof Places.PlaceSky>) };
    a.w.placesMoved(true);
    cross([a], 200, 200, 120);
    ok(a.w.state.family === 'desert' && a.w.state.place === null && a.w.state.placeWeather === null && shareOf(a.x, 'desert', null) === 1, "and the weather draws the terrain's own family there, with no place's kind over it");
  }
} finally {
  Date.now = realNow;
  console.warn = realWarn;
}

console.log(`placeSky: ${checks} checks passed`);
