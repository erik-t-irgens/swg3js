// A space zone's own stars make nothing a frame (pass 3, row 23c): a real space `NightSky` (its band and cards, no air's tables
// at all) and the eye in space (`spaceStarsRun`, over a zone's nine bodies), each frame as the world writes them
// (`World.spaceNightFrame`: the camera's axes turning through the sun, the bodies and the dark, the frame's seconds), the
// switch thrown now and then, over a window with no collection, the least of three clean windows kept. Not a test itself:
// `spaceStarsAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { AIR_UNITS } from '../../../src/sky/air/airApi.ts';
import { sceneUnits } from '../../../src/sky/air/airTwin.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

AIR_UNITS.scene = sceneUnits();
const { NightSky } = await import('../../../src/sky/night/nightGpu.ts');
const { SPACE_STARS, SPACE_STARS_IN, SPACE_STARS_OUT, setSpaceDiscs, spaceStarsRun, zoneSkyOf } = await import('../../../src/sky/night/spaceStars.ts');

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const renderer: Any = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), reversedDepthBuffer: true };
const at = zoneSkyOf('space_endor');
const night = new NightSky(renderer, { planet: 'space_endor', key: at.key, placeOf: at.placeOf, space: true });
await night.warm();
night.drawBake();
// a system's belt hung in the zone where it stands (`standBelts`), with a light and a width of its own, both fractions
const { draftSystem } = await import('../../../src/sky/system/drafts.js');
const { skyMotionFor } = await import('../../../src/sky/system/skyMotion.ts');
const karthakk: Any = JSON.parse(JSON.stringify(draftSystem('karthakk')));
Object.assign(karthakk.bodies.find((b: Any) => b.id === 'spine'), { drawn: true, brightness: 7.3, width: 0.07 });
const motion = skyMotionFor({ karthakk }, 'lok', 'lok', { sun: { size: 0.6 }, moon: { size: 0.5 }, celestials: [] } as Any)!;
motion.at({ count: 1000.25 });
if (!night.standBelts({ beltKit: motion.beltKit, belts: motion.belts, beltCount: motion.beltCount })) throw new Error('the zone made no band for its belt');
// nine bodies about the sky, as the busiest zone hangs (set once, as the zone's hang sets them)
const discs = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2;
  const y = Math.sin(i * 1.7) * 0.4;
  const c = Math.sqrt(1 - y * y);
  return { dir: { x: Math.cos(a) * c, y, z: Math.sin(a) * c }, cos: Math.cos((2 + i * 3) * (Math.PI / 180)) };
});
setSpaceDiscs(discs);
const I = SPACE_STARS_IN;
I.tanY = 0.5773502691896257;
I.tanX = I.tanY * 1.7777777777777777;
I.sun = AIR_UNITS.scene;
I.sx = 0;
I.sy = 0.2;
I.sz = -0.98;
const st = new Float64Array(2);
const TURN = new Float64Array(9);
let drawnFrames = 0;
let dazzledFrames = 0;

/** One frame: the camera turning about two axes through the sun, the bodies and the dark, as the world writes it, then the night. */
function frame(): void {
  st[0] += 1;
  const a = st[0] * 0.003;
  const b = st[0] * 0.0011;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  // forward round the sky (yaw a, pitch b), right level, up their cross product
  I.fx = sa * cb;
  I.fy = sb;
  I.fz = -ca * cb;
  I.rx = ca;
  I.ry = 0;
  I.rz = sa;
  I.ux = -sa * sb;
  I.uy = cb;
  I.uz = ca * sb;
  I.dt = 0.016 + 0.002 * sb;
  // the switch thrown now and then (SWG's field shown, ours not)
  SPACE_STARS.ours = (st[0] & 2048) === 0 ? 1 : 0;
  // the dazzle at its start (never) and at a real eye's in turn
  if ((st[0] & 4096) === 0) SPACE_STARS.dazzle = 0;
  else {
    SPACE_STARS.dazzle = 1;
    dazzledFrames++;
  }
  // a zone in true orbit for a stretch: the world's shadow over the sun, and the stars' frame turning
  if ((st[0] & 8192) === 0) {
    if (st[0] > 8192) night.turnBy(TURN);
    I.left = 0.5 + 0.45 * cb;
    TURN[0] = ca;
    TURN[2] = sa;
    TURN[4] = 1;
    TURN[6] = -sa;
    TURN[8] = ca;
  } else {
    night.turnBy(null);
    I.left = 1;
  }
  spaceStarsRun();
  night.frame();
  if (night.group.visible) drawnFrames++;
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
for (let attempt = 0; attempt < 3; attempt++) {
  frames(2000);
  for (let i = 0; i < 10; i++) await tick();
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  await tick();
  await tick();
  await tick();
  scavenges = 0;
  const before = young();
  frames(N);
  const made = young() - before;
  await tick();
  if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
  if (best.scavenges === 0 && best.made <= 0) break;
}
const r = night.report() as Any;
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, stars: r.stars.drawn, drawnFrames, dazzledFrames, frames_: st[0], limit: SPACE_STARS_OUT.limit }));
process.exit(0);
