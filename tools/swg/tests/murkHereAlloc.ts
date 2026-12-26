// What a frame of the weather makes while a player flies over a land of many areas and the weather turns: the shares of the areas about them
// (`murkHere.ts`), the rows and what falls blended by them (`weatherSchedule.ts`' `mixBlocks`, `weather.ts`' `collect`), and how much of each
// weather level is in force. The real weather's own steps in the order `update` takes them, loaded under the off-proof's hook on a stand-in
// sky; its clock, wind and wetness are not measured here. Run by `murkHere.test.ts`, each time in a node process of its own.
//
// node --expose-gc --allow-natives-syntax tools/swg/tests/murkHereAlloc.ts [profile]
// Prints one JSON line: { frame, areas, levels }: the bytes a frame, the most areas drawn at once, the frames between two whole levels.
import v8 from 'node:v8';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PerformanceObserver } from 'node:perf_hooks';
import { REPO } from './airTrees.ts';

const NEW = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [NEW], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(NEW, p)).href)) as Record<string, unknown>;
const THREE = (await import('three')) as typeof import('three');
const Wm = await load('world/weather.ts');

let collections = 0;
new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
const turn = (): Promise<void> => new Promise((r) => setImmediate(r));

// Six areas in patches some 150 m across, two of them raining, two blowing dust, one under a place of ours that forces snow over it.
const NAMES = ['plains', 'wood', 'swamp', 'hills', 'shore', 'town'];
const BLOCKS: { name: string; weatherIndex: number; fog: { enabled: boolean; min: number; max: number }; cameraEffect: { file: string; kind: string; strength: number } | null }[] = [];
NAMES.forEach((name, a) => {
  for (let l = 0; l < 5; l++) BLOCKS.push({ name, weatherIndex: l, fog: { enabled: false, min: 0, max: 0 }, cameraEffect: l > 0 && a < 4 ? { file: `fx_${name}_${l}.prt`, kind: a < 2 ? 'rain' : 'dust', strength: 0.25 * l } : null });
});
const ground = {
  centerX: 0,
  centerZ: 0,
  template: { mapWidthInMeters: 16384 },
  environmentFamilies: new Map(NAMES.map((name, k) => [k, { name }])),
  waterAt: () => -Infinity,
  generatePoles: (_x: number, _z: number, n: number) =>
    Promise.resolve({ heights: Float32Array.from({ length: n * n }, (_, k) => 40 * Math.sin((k % n) / 5)), environments: Uint8Array.from({ length: n * n }, (_, k) => ((k % n >> 1) + 2 * (Math.floor(k / n) >> 1)) % 6), seasonal: new Uint8Array(n * n) }),
};
type X = Record<string, unknown> & {
  configure(s: unknown): void;
  askLand(token: unknown): Promise<void>;
  look(at: unknown): void;
  stand(): void;
  stepAreas(snap: boolean): void;
  writeLevels(): void;
  applyMix(): void;
  collect(active: boolean): void;
  writeRows(active: boolean): void;
  drawnCount: number;
  level: number;
};
const x = new (Wm.Weather as new (p: unknown) => unknown)({ world: null }) as X;
const EFFECTS = { rain: ['fx_ra.prt', 'fx_rb.prt', 'fx_rc.prt'], dust: ['fx_da.prt', 'fx_db.prt', 'fx_dc.prt'], snow: ['fx_sa.prt', 'fx_sb.prt'] };
x.sky = { lighting: { windSpeedScale: 4, shadowScale: 1 }, data: { blocks: BLOCKS, weather: { effects: EFFECTS } }, texturesReady: () => true, ensureTextures: () => Promise.resolve(), setMix: () => undefined };
x.reason = null;
x.hasWeatherData = true;
x.levels = 5;
const byName = x.rowsByName as Map<string, unknown>;
NAMES.forEach((name, a) => byName.set(name, { name, byLevel: Int16Array.from({ length: 5 }, (_, l) => a * 5 + l) }));
x.firstRows = byName.get('plains');
x.configure({ weather: true, weatherDensity: 1, rainOpacity: 0.55, wetSurfaces: true, weatherShadows: true, weatherForce: -1, weatherKind: 0, lifeDay: 0 });
x.places = { skyAt: (px: number, pz: number, out: Record<string, unknown>) => { const at = px > -2000 && px < 2000 && pz > 0; out.env = out.envFrom = null; out.weather = at ? 'snow' : null; out.weatherFrom = at ? 'yard' : null; } };
(x.areas as { begin(g: unknown): void }).begin(ground);
await x.askLand(x.token);

const P = new THREE.Vector3(-6000, 30, -4000);
const seen = { areas: 0, levels: 0 };
/** One frame: 220 m/s on a slanting way, the weather's level going up and down between two rows; back to the start at the far side. */
function step(): void {
  P.x += 3.1;
  P.z += 1.9;
  P.y = 30 + 150 * (P.x > 0 ? 1 : 0);
  if (P.x > 7000) P.set(-6000, 30, -4000);
  x.level = x.level > 3.9 ? 0.0625 : x.level + 0.00390625;
  x.writeLevels();
  x.stepAreas(false);
  x.look(P);
  x.stand();
  x.applyMix();
  x.collect(true);
  x.writeRows(true);
  if (x.drawnCount > seen.areas) seen.areas = x.drawnCount;
  if (x.level % 1 !== 0) seen.levels++;
}
const frames = (n: number): void => {
  for (let i = 0; i < n; i++) step();
};
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}

if (process.argv.includes('profile')) {
  // Where a frame makes anything, by the sampling heap profiler.
  frames(60_000);
  const { Session } = await import('node:inspector/promises');
  const session = new Session();
  session.connect();
  await session.post('HeapProfiler.startSampling', { samplingInterval: 32, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  frames(20_000);
  interface SampleNode {
    callFrame: { functionName: string; url: string; lineNumber: number };
    selfSize: number;
    children: SampleNode[];
  }
  const { profile } = (await session.post('HeapProfiler.stopSampling')) as unknown as { profile: { head: SampleNode } };
  const sites = new Map<string, number>();
  const walk = (n: SampleNode, path: string): void => {
    const here = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    if (n.selfSize > 0) sites.set(`${here}  <-  ${path}`, (sites.get(`${here}  <-  ${path}`) ?? 0) + n.selfSize);
    for (const c of n.children) walk(c, here);
  };
  walk(profile.head, '');
  for (const [key, n] of [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`${(n / 20_000).toFixed(2)} B/frame  ${key}`);
  process.exit(0);
}

const FRAMES = 40_000;
for (let k = 0; k < 8; k++) {
  frames(8000);
  await turn();
}
let best = Number.NaN;
let clean = 0;
for (let tries = 0; tries < 12 && clean < 3; tries++) {
  frames(4000);
  gc!({ type: 'minor' } as never);
  await turn();
  await turn();
  const c0 = collections;
  const before = young();
  frames(FRAMES);
  const after = young();
  await turn();
  await turn();
  if (collections === c0) {
    const per = Math.max(0, after - before) / FRAMES;
    best = clean === 0 ? per : Math.min(best, per);
    clean++;
  }
}
console.log(JSON.stringify({ frame: clean === 0 ? 'no clean window' : best, areas: seen.areas, levels: seen.levels }));
process.exit(0);
