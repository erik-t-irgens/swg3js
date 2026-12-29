// The frame of a zone in true orbit makes nothing: a real `ZoneFrame` (`src/space/zoneFrame.ts`) over Corellia, its bodies hung as
// the world hangs them, on a real day (`DayCycle`) that follows the zone's own motion with the light's way fixed, SWG's stars turned
// by the sky's own code (`SwgSky.orbitSuns`, `placeOrbit`), the lights dimmed as the world dims them and its two dials moved now
// and then, over a window with no collection, the least of a few windows kept. The frame's price is read in the same run. Not
// a test itself: `zoneFrameAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`), a world each.
import { register } from 'node:module';
import { join } from 'node:path';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import { REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SRC = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const THREE = (await import('three')) as typeof import('three');
const { DRAFT_SYSTEMS, draftSystem } = await load('sky/system/drafts.js');
const { skyMotionFor } = await load('sky/system/skyMotion.ts');
const { planetOfWorld } = await load('sky/system/zoneWays.js');
const { makeOrbit } = await load('sky/system/zoneOrbit.ts');
const { SPACE_DISCS } = await load('sky/night/spaceStars.ts');
const { ZoneFrame, standCap } = await load('space/zoneFrame.ts');
const { DayCycle } = await load('world/daycycle.ts');
const { sharedClock } = await load('world/sharedClock.ts');
const { SwgSky } = await load('world/sky.ts');

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const world = process.argv[2] ?? 'corellia';
const systems: Any = Object.fromEntries((DRAFT_SYSTEMS as string[]).map((id) => [id, draftSystem(id)]));
const system = Object.keys(systems).find((id) => systems[id].grounds.some((g: Any) => g.world === world && !g.copy))!;
const motion = skyMotionFor(systems, world, planetOfWorld(world), null);
// (with `own`, numbers of the owner's own laid on every body in turn: a distance of its own brings moons past each other in the order)
const own = process.argv[3] === 'own';
const HIS: Any[] = [{ size: 7.5, spin: 1.5 }, { light: { source: 'fixed', azimuth: 30, elevation: 20 }, across: 3.5 }, { distance: 1.5, up: 2.5, tilt: 12.5, turn: 40.5, brightness: 0.5 }];
const bodies = Object.fromEntries(systems[system].bodies.filter((b: Any) => b.kind !== 'star' && b.kind !== 'belt').map((b: Any, i: number) => [b.id, HIS[i % 3]]));
const made = makeOrbit({ system, motion, record: { way: 'orbit', orbit: { dark: 0.83, lean: 12.5, east: 40.5, ...(own ? { north: -20.5, facing: 33.5, height: 1.25, bodies } : {}) } } });
const zone = new ZoneFrame(made.orbit, 2600, 7500, 2.4);
const cap = standCap();
made.rows.forEach((r: Any, i: number) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(Math.sin((made.orbit.largest[i] * Math.PI) / 360) * 2600, 8, 6));
  zone.hang(i, { mesh, dir: new THREE.Vector3(0.5, 0.5, 0.5), disc: i, stand: new THREE.Mesh(cap), plain: { sun: new THREE.Vector3(0.5, 0.5, 0.5), light: new THREE.Vector3(0.5, 0.5, 0.5) }, brightness: 0.75, hung: { distance: 1.5 } });
  mesh.position.set(0.5, 0.5, 0.5);
});
zone.hangStill({ sun: new THREE.Vector3(0.5, 0.5, 0.5), light: new THREE.Vector3(0.5, 0.5, 0.5) });
SPACE_DISCS.count = made.rows.length;

// SWG's stars of the zone, a disc and a glow, and its painted box, turned by the sky's own code
const sky: Any = Object.create(SwgSky.prototype);
const stars = [
  { shader: 'shader/cels_star_sun.sht', size: 0.2, yaw: 20, pitch: 10, roll: 30 },
  { shader: 'shader/starglow_sun.sht', size: 0.8, yaw: 20, pitch: 10, roll: 0 },
];
Object.assign(sky, {
  data: { planet: 'space_test', space: { lights: [{ diffuse: [1, 1, 1], yaw: 0, pitch: 0 }], celestials: [] } },
  group: new THREE.Group(), flareBodies: [], orbitStars: [], orbit: null, sunRule: 'glow', spaceLightDir: new THREE.Vector3(0.5, 0.5, 0.5), spaceDiscs: [],
  skybox: new THREE.Group(), stars: new THREE.Points(),
  starQuads: stars.map((c) => ({ data: { ...c, image: {} }, quad: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()) })),
});
sky.applySunPick();
sky.orbitSuns(zone.sky);

// (the day's one read of the wall clock a frame is `Date.now`'s own number, made on every ground and in every zone: kept in a field
// here, as the other suites of the day keep it)
const wallRec = { ms: 1798400000000.5 };
sharedClock.wall = () => wallRec.ms;
sharedClock.none();
const day = new DayCycle(40.5, 60.5);
day.fixed = sky.spaceLightDir;
day.follow(zone.orbit.motion);
day.update(0, false);
const L: Any = { main: new THREE.Color(0.95, 0.9, 0.8), mainScale: 0.97, ambient: new THREE.Color(0.2, 0.2, 0.3), bounce: new THREE.Color(0.1, 0.1, 0.1), fill: new THREE.Color(0.4, 0.4, 0.5), fillScale: 0.93 };
const st = new Float64Array(2);
let dark = 0;
/** One frame, as the world runs it: the zone stepped, the way to the sun written, the day, the sky's suns, the lights. */
function frame(): void {
  st[0] += 1;
  if (st[0] % 997 === 0) {
    const o = made.orbit;
    o.dark = o.dark > 0.8 ? 0.75 : 0.85;
    o.bright = o.bright > 0.6 ? 0.45 : 0.65;
  }
  zone.step(day);
  const to = sky.spaceLightDir;
  const from = zone.orbit.sun;
  to.x = from[0];
  to.y = from[1];
  to.z = from[2];
  // (a day runs in a minute or so of these, held as the fast-forward key holds it, so the sun sets and moons pass)
  day.update(1 / 60, true);
  sky.placeOrbit(zone.sky);
  L.main.r = 0.95;
  L.main.g = 0.9;
  L.main.b = 0.8;
  L.ambient.r = 0.21;
  L.ambient.g = 0.22;
  L.ambient.b = 0.3;
  L.bounce.r = L.bounce.g = L.bounce.b = 0.11;
  L.fillScale = 0.93;
  zone.lit(L);
  if (zone.light.left[1] < 0.5) dark++;
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
frames(20_000);
let best = { made: Infinity, scavenges: Infinity };
let ms = Infinity;
// (a rare branch met for the first time -- one body passing another in the order, a body straight overhead -- sends its function back
// to be built again, which makes numbers for a while: windows go on until one is clean, eight at most)
for (let attempt = 0; attempt < 8; attempt++) {
  frames(2000);
  for (let i = 0; i < 10; i++) await tick();
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  await tick();
  await tick();
  await tick();
  scavenges = 0;
  const t0 = performance.now();
  const before = young();
  frames(N);
  const bytes = young() - before;
  ms = Math.min(ms, (performance.now() - t0) / N);
  await tick();
  if (scavenges < best.scavenges || (scavenges === best.scavenges && bytes < best.made)) best = { made: bytes, scavenges };
  if (best.scavenges === 0 && best.made < N / 20) break;
}
console.log(JSON.stringify({ world, frames: N, made: best.made, scavenges: best.scavenges, us: ms * 1000, bodies: made.orbit.n, suns: made.orbit.suns, dark, light: zone.light.left[1] }));
process.exit(0);
