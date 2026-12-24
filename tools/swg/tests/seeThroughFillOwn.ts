// The particles' own fill with the see-through light (`src/world/particles.ts`' `fill` and `seeTakeOf`,
// `src/world/seeThrough.ts`), run under node: effects of our own making played by the game's own `ParticleEffects`, once with
// no light to read, as in a space zone, and once with one (its two answers set to powers of two, so a lit colour is the unlit
// one times them to the bit), each batch's quad colours compared; then the bytes every batch's fill makes with a light against
// none, after a warm-up of both, in windows taken in turn, the cleanest of six each kept. Not a test itself:
// `seeThroughAlloc.test.ts` runs it in fresh processes (`node --expose-gc --allow-natives-syntax`) and holds its answer.
//
// The particles' module carries parameter properties node's own type stripping refuses, so it is loaded through the
// repository's own TypeScript (`airLoader.mjs`, as `effectSize.test.ts` loads it).
import v8 from 'node:v8';
import { register } from 'node:module';
import { dirname, join } from 'node:path';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// The random draws, seeded and put back to the start before each run (the player keeps `Math.random` as it loads).
let seed = 1;
Math.random = () => {
  seed = (seed * 1103515245 + 12345) >>> 0;
  return seed / 4294967296;
};

// Effects of our own: a cone of quads that rise, grow and spin, one emitter, a picture and a blend each.
const curve = (v: number, w = 0) => ({ interp: 0, sample: 1, points: [[0, v, w, 0], [1, v, w, 0]] });
const effect = (file: string, blend: string, shader: string) => ({
  version: 1,
  timing: { startDelay: [0, 0], loopDelay: [0, 0], loopCount: [-1, -1] },
  initialPlaybackRate: 1,
  initialPlaybackRateTime: 0,
  playbackRate: 1,
  scale: 1,
  groups: [
    {
      timing: { startDelay: [0, 0], loopDelay: [0, 0], loopCount: [-1, -1] },
      emitters: [
        {
          version: 11,
          timing: { startDelay: [0, 0], loopDelay: [0, 0], loopCount: [-1, -1] },
          translationX: curve(0),
          translationY: curve(0.5),
          translationZ: curve(0),
          rotationX: curve(0),
          rotationY: curve(0),
          rotationZ: curve(0),
          distance: curve(0),
          shapeSize: curve(1, 1),
          spread: curve(30),
          rate: curve(20),
          speed: curve(1, 2),
          inheritVelocity: curve(0),
          clusterCount: curve(0),
          clusterRadius: curve(0),
          lifeTime: curve(1.5, 2.5),
          weight: curve(0),
          name: 'TEST',
          direction: 'up',
          generation: 'rate',
          shape: 'circle',
          loopImmediately: true,
          emitterLife: [3, 3],
          maxParticles: 96,
          oneShot: false,
          oneShotCount: [8, 8],
          randomInitialRotation: true,
          orientation: 'camera',
          visible: true,
          particleType: 'quad',
          sound: '',
          localSpace: false,
          groundCollision: false,
          killOnCollision: false,
          collisionHeight: 0,
          forwardKeep: [0.5, 0.5],
          upKeep: [0.5, 0.5],
          windResistance: 0,
          lod: [-1, -1],
          flocking: 'none',
          timeOfDayColor: 0,
          snapToTerrain: false,
          alignToTerrain: false,
          snapHeight: 0,
          firstImmediately: true,
          particle: {
            type: 'quad',
            name: 'TEST',
            randomRotationDirection: true,
            color: { interp: 0, sample: 0, points: [[0, 0.9, 0.6, 0.3], [1, 0.4, 0.5, 0.8]] },
            alpha: curve(0.8),
            speedScale: curve(1),
            relativeRotation: null,
            attachments: [],
            quad: {
              rotation: curve(45),
              length: { interp: 0, sample: 1, points: [[0, 0.5, 0, 0], [1, 2, 0, 0]] },
              width: { interp: 0, sample: 1, points: [[0, 0.25, 0, 0], [1, 1, 0, 0]] },
              texture: { shader, frameCount: 1, frameStart: 0, frameEnd: 0, frameUVSize: 1, framesPerColumn: 1, framesPerSecond: -1, visible: true, file, blend },
              linked: false,
            },
          },
        },
      ],
    },
  ],
});

/**
 * The cases: the world's set (smoke outdoors, the same in a building's room and in a hull's frame, an alpha effect named as a
 * glow whose name holds "flash", one that adds, one that modulates) and the weather's (one alpha, one that adds), each its own
 * picture, so each is a batch of its own, and what the rule says each takes.
 */
const CASES = [
  { id: 'smoke', set: 'world', blend: 'alpha', shader: 'shader/pt_smoke_puff.sht', place: 'out', takes: 'alpha' },
  { id: 'room', set: 'world', blend: 'alpha', shader: 'shader/pt_smoke_puff.sht', place: 'room', takes: 'painted' },
  { id: 'hull', set: 'world', blend: 'alpha', shader: 'shader/pt_smoke_puff.sht', place: 'hull', takes: 'painted' },
  { id: 'glow', set: 'world', blend: 'alpha', shader: 'shader/pt_glow_flash.sht', place: 'out', takes: 'painted' },
  { id: 'spark', set: 'world', blend: 'add', shader: 'shader/pt_spark.sht', place: 'out', takes: 'painted' },
  { id: 'mod', set: 'world', blend: 'modulate', shader: 'shader/pt_decal.sht', place: 'out', takes: 'painted' },
  { id: 'rain', set: 'weather', blend: 'alpha', shader: 'shader/pt_rain.sht', place: 'out', takes: 'weather' },
  { id: 'rainAdd', set: 'weather', blend: 'add', shader: 'shader/pt_rain_glint.sht', place: 'out', takes: 'weather' },
] as const;
const EFFECTS: Record<string, unknown> = {};
for (const c of CASES) EFFECTS[`base/${c.id}.json`] = effect(`particles/t_${c.id}.png`, c.blend, c.shader);
(globalThis as { fetch: unknown }).fetch = async (url: string) => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(EFFECTS[String(url)])) });

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SRC = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const THREE = (await import('three')) as Any;
const P = (await import(pathToFileURL(join(SRC, 'world', 'particles.ts')).href)) as Any;
const S = (await import(pathToFileURL(join(SRC, 'world', 'seeThrough.ts')).href)) as Any;

/** The light's two answers: powers of two, so a lit colour is the unlit one times them exactly. */
const WEATHER = [0.25, 0.5, 0.125];
const ALPHA = [0.5, 0.25, 0.0625];
function light(on: boolean): void {
  const o = S.SEE_THROUGH;
  o.on = on;
  for (let k = 0; k < 3; k++) {
    o.weather[k] = on ? WEATHER[k] : 1;
    o.alpha[k] = on ? ALPHA[k] : 1;
  }
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
camera.position.set(0, 3, 12);
camera.lookAt(0, 2, 0);
camera.updateMatrixWorld();
const hullFrame = new THREE.Matrix4();

/** Both sets with every case placed, loaded and stepped `frames` times at 1/30 s. */
async function stage(frames: number): Promise<{ world: Any; weather: Any }> {
  const world = new P.ParticleEffects(scene, 'base/');
  const weather = new P.ParticleEffects(scene, 'base/', { actorLayer: false, shader: { vertex: 'void main() {}', fragment: 'void main() {}', uniforms: {} } });
  for (const c of CASES) {
    const fx = c.set === 'world' ? world : weather;
    (fx as { textures: Map<string, unknown> }).textures.set(`particles/t_${c.id}.png`, new THREE.Texture());
    const m = new THREE.Matrix4().makeTranslation(CASES.indexOf(c) * 0.5 - 2, 0, 0);
    if (c.place === 'room') fx.place(`${c.id}.json`, m, true);
    else if (c.place === 'hull') fx.place(`${c.id}.json`, m, false, false, hullFrame);
    else fx.place(`${c.id}.json`, m, false);
  }
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < frames; i++) {
    world.update(1 / 30, camera, null);
    weather.update(1 / 30, camera, null);
  }
  return { world, weather };
}

/** Each case's batch's quad colours this frame (four corners of four numbers a quad). */
function colours(sets: { world: Any; weather: Any }): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const c of CASES) {
    const fx = c.set === 'world' ? sets.world : sets.weather;
    const b = (fx.batches as Map<string, Any>).get(`particles/t_${c.id}.png|${c.blend}`);
    const quads = b ? b.mesh.geometry.drawRange.count / 6 : 0;
    out[c.id] = b ? Array.from(b.colors.subarray(0, quads * 16) as Float32Array) : [];
  }
  return out;
}

// ---- the colours: off, then on, from the same draws
seed = 1;
light(false);
const off = colours(await stage(45));
seed = 1;
light(true);
const onSets = await stage(45);
const on = colours(onSets);
const cases: Record<string, unknown> = {};
for (const c of CASES) {
  const a = off[c.id];
  const b = on[c.id];
  const k = c.takes === 'weather' ? WEATHER : c.takes === 'alpha' ? ALPHA : [1, 1, 1];
  let same = a.length === b.length && a.length > 0;
  for (let i = 0; same && i < a.length; i++) {
    const ch = i % 4;
    same = Object.is(b[i], ch < 3 ? a[i] * k[ch] : a[i]);
  }
  cases[c.id] = { takes: c.takes, quads: a.length / 16, asTheRule: same };
}
// The console's list, by the same rule.
const listed = [...onSets.world.seeThroughBatches().map((x: Any) => ({ set: 'world', ...x })), ...onSets.weather.seeThroughBatches().map((x: Any) => ({ set: 'weather', ...x }))];

// ---- the bytes: every batch's fill (the colour path, where the light is taken) with the light on against off, over the
// quads the last step queued (the step itself, the particles' simulation, is the light's to neither make nor take)
let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));
// The batches that add: their fill sorts nothing (an alpha batch's `q.sort` copies its queue into a work array every call, the
// light on or off). The weather's takes the light by the very rule and the very multiplies the alpha batches take it by; the
// world's is drawn as painted. The fill makes bytes of its own under node with the light off too (some hundreds a quad: numbers its
// per-quad helpers hand back), so the light's path is held to the same fill with the light off, in the same process.
const fills: { fx: Any; b: Any }[] = [];
for (const fx of [onSets.world, onSets.weather]) for (const b of (fx.batches as Map<string, Any>).values()) if (b.queue.length && b.blend === 'add') fills.push({ fx, b });
function frames(n: number): void {
  for (let k = 0; k < n; k++) for (let j = 0; j < fills.length; j++) fills[j].fx.fill(fills[j].b, 0);
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 1500;
/**
 * One window with the light on or off: the bytes made and the collections in it. A window whose young space shrank had a
 * collection in it whatever the observer has said yet (its entries come a tick or more late), so it counts as one.
 */
async function measure(on: boolean): Promise<{ made: number; scavenges: number }> {
  light(on);
  frames(200);
  for (let k = 0; k < 10; k++) await tick();
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  for (let k = 0; k < 5; k++) await tick();
  scavenges = 0;
  const before = young();
  frames(N);
  const made = young() - before;
  for (let k = 0; k < 5; k++) await tick();
  return { made, scavenges: made < 0 && scavenges === 0 ? 1 : scavenges };
}
// Both paths warmed first, then off and on in turn, six times each, the cleanest of each kept (no collection, then the
// fewest bytes): the compiler's own moves (which make the fill's sort cost more or less in one process than another) fall on
// both alike.
light(true);
frames(1500);
light(false);
frames(1500);
let unlit = { made: Infinity, scavenges: Infinity };
let lit = { made: Infinity, scavenges: Infinity };
const better = (a: { made: number; scavenges: number }, b: { made: number; scavenges: number }) => (b.scavenges < a.scavenges || (b.scavenges === a.scavenges && b.made < a.made) ? b : a);
for (let attempt = 0; attempt < 6; attempt++) {
  unlit = better(unlit, await measure(false));
  lit = better(lit, await measure(true));
}
console.log(JSON.stringify({ cases, listed: listed.map((x: Any) => ({ set: x.set, picture: x.picture, takes: x.takes })), frames: N, batches: fills.length, quads: fills.reduce((s, f) => s + f.b.queue.length, 0), unlit, lit }));
process.exit(0);
