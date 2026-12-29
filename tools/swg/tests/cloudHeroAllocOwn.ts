// What a hero storm's numbers make a frame (`cloudHero.ts`' `writeHero`, the only part of it that runs on the main thread each frame; the rule itself runs on
// the card): the storm written each frame with everything about it moving, its place, its wind, its ceiling, its life and the dials, as fractions. Over a
// window with no collection, the least of three clean windows kept. Not a test itself: `cloudHeroAlloc.test.ts` runs it in twelve processes.
// And the run's own two calls a frame (`cloudHeroRun.ts`' `heroAsk` and `heroRunStep`: the storm the table answers with, its stand, its life from its age, its band, its
// vectors, its row in the storm list, the light bake's room for one), that storm living life after life; the age a storm of the weather's is told (`heroStandAge`); and
// the skip's numbers of it (`jumpHeroKept`). And its field's part of a frame (`cloudHeroFieldGpu.ts`' `HeroField.frame` against a card that does nothing): one written
// whole every frame, since everything about its storm moves, and one of a storm whose life alone moves, written in parts.
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { packHero } from '../../clouds/heroPack.mjs';
import { HERO_AGE, HERO_GROWN, HERO_REACH, HERO_TUNE, HERO_VECS, writeHero, type HeroHead, type HeroLife, type HeroStand } from '../../../src/sky/clouds/cloudHero.ts';
import { BAKE_ROOM } from '../../../src/sky/clouds/cloudBake.ts';
import { HERO_NOW, HERO_RUN, HERO_WANT, heroAsk, heroRunStep, heroStandAge } from '../../../src/sky/clouds/cloudHeroRun.ts';
import { heroFrame, heroTableInto } from '../../../src/sky/clouds/cloudHeroGpu.ts';
import { HeroField } from '../../../src/sky/clouds/cloudHeroFieldGpu.ts';
import { JUMP_HERO, JUMP_HERO_IN, jumpHeroKept } from '../../../src/sky/clouds/cloudJump.ts';
import { CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS } from '../../../src/sky/clouds/cloudLayers.ts';
import { STORM_LAYERS, STORM_LAYER_FLOATS } from '../../../src/sky/clouds/cloudStorm.ts';
import { STORM_HERO, STORM_IN, STORM_IN_FLOATS, STORM_LIST, STORM_LIST_FLOATS, STORM_STAND } from '../../../src/sky/clouds/cloudStormTable.ts';
import { madeStorm } from './heroShapeMade.ts';

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const { head } = packHero('A ball between two slabs', madeStorm()) as { head: HeroHead };
// Kept records, every field that will hold a fraction started as one.
const stand: HeroStand = { x: 1200.5, z: -800.25, base: 900.5, ceiling: 11000.5, over: 799.5, ax: 0.8, az: 0.6, seed: 0.31, cut: 0.42, scale: 0.95, layer: 2 };
const life: HeroLife = { ...HERO_GROWN, lid: 11000.5, round: 4500.5, under:-900.5, wear: 0.01, reveal: 1.5, anvil: 0.99, base: 0.98, down: 1.81, up: 0.99, hours: 0.01 };
const T = HERO_TUNE;
T.turns = 1.5;
T.banding = 4.5;
const out = new Float32Array(HERO_VECS * 4);
/** [0] seconds, [1] a sum of what is worked, [2] the storm's minutes since its birth: a whole life in 6000 frames. */
const st = new Float64Array(3);
const STACK = new Float32Array(CLOUD_STACK_FLOATS);
const AT = CLOUD_LAYER_VEC4 * 4;
HERO_RUN.shape = { head, picture: null as never };
HERO_RUN.number = 1;
HERO_RUN.landed = 1;
// (On a world whose weather brings one soon, so the light bake's room for it is worked every frame.)
HERO_WANT.fill(1);
heroTableInto(head);
STORM_LAYERS[STORM_LAYER_FLOATS] = 1;
STORM_IN[STORM_IN_FLOATS] = 1;
// The field of the run's storm and that of a storm that stands still and grows, each with its own clock.
const CARD = { sent: 0, compute(_node: unknown, size: number[]) { this.sent += size[2]; }, compileComputeAsync: () => Promise.resolve() };
const whole = new HeroField(() => ({}));
const parts = new HeroField(() => ({}));
await whole.compile(CARD);
await parts.compile(CARD);
const calm: HeroStand = { ...stand, seed: 0.77 };
const grows: HeroLife = { ...life };
function frame(): void {
  st[0] += 0.016;
  const t = st[0];
  stand.x = 1200.5 - 1.7 * t;
  stand.z = -800.25 + 0.9 * t;
  stand.over = 700.5 + 99.5 * Math.sin(t * 0.01);
  stand.scale = 0.75 + 0.2 * Math.sin(t * 0.007);
  stand.ax = Math.cos(t * 0.001);
  stand.az = Math.sin(t * 0.001);
  life.lid = 11500.5 + 900.5 * Math.sin(t * 0.02);
  life.wear = 0.5 + 0.5 * Math.sin(t * 0.03);
  life.reveal = 1 + 0.75 * Math.sin(t * 0.04);
  life.down = 1.5 + 0.31 * Math.sin(t * 0.05);
  life.round = 3000.5 + 1500.5 * Math.sin(t * 0.06);
  life.hours = t / 3600;
  T.leanDownwind = (st[0] & 64) === 0 ? 1 : 0;
  writeHero(stand, life, head, out);
  st[1] += out[4] + out[26] + HERO_REACH[0];
  // The run's half: the table's answer moving, now and then none, and the storm past the reach and back.
  const H = STORM_HERO;
  H[0] = (st[0] & 32) === 0 ? 1 : -1;
  H[1] = stand.x;
  H[2] = stand.z;
  // (Its age by the call a storm of the weather's is aged with, from its minutes; its moments the table's, moving.)
  st[2] += 0.0301;
  HERO_AGE[4] = st[2];
  heroStandAge();
  if (!(STORM_STAND[4] < 1)) st[2] = 0;
  H[3] = STORM_STAND[4];
  H[11] = 0.12 + 0.02 * Math.sin(t * 0.01);
  H[12] = 0.385;
  H[13] = 0.154;
  H[4] = 1.05 + 0.1 * Math.sin(t * 0.02);
  H[5] = stand.ax;
  H[6] = stand.az;
  H[7] = 0.31;
  H[9] = 80_000.5 + 30_000.25 * Math.sin(t * 0.05);
  H[10] = 3;
  STACK[AT] = 900.5 + 40.25 * Math.sin(t * 0.03);
  heroAsk();
  heroRunStep(STACK, 2);
  const I = JUMP_HERO_IN;
  I[0] = H[1];
  I[1] = H[2];
  I[2] = HERO_REACH[0];
  I[3] = HERO_REACH[1];
  I[4] = HERO_REACH[2];
  I[5] = STACK[AT];
  I[6] = 12.5 * stand.ax;
  I[7] = 12.5 * stand.az;
  I[8] = 0.35;
  jumpHeroKept();
  whole.clock.dt[0] = 0.016;
  whole.frame(CARD);
  T.leanDownwind = 1;
  calm.x = stand.x;
  grows.lid = 8000.5 + 3000.25 * Math.sin(t * 0.001);
  grows.reveal = 1 + 0.5 * Math.sin(t * 0.0011);
  heroFrame(calm, grows, head, true);
  parts.clock.dt[0] = 0.0161;
  parts.frame(CARD);
  st[1] += JUMP_HERO[0] + JUMP_HERO[2] + HERO_NOW[0] + BAKE_ROOM[2] + STORM_LIST[3 * STORM_LIST_FLOATS + 7];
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
// (One that ends with less in the young space than it began with held a full collection, which would hide a number made: it is no window, and another is taken.)
for (let attempt = 0; attempt < 7; attempt++) {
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
  if (made >= 0 && (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made))) best = { made, scavenges };
  if (best.scavenges === 0 && (best.made === 0 || attempt > 1)) break;
}
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, said: Number.isFinite(st[1]) && BAKE_ROOM[0] === 1 && STORM_LIST[3 * STORM_LIST_FLOATS + 7] > 1000 && whole.clock.wholes > 1000 && parts.clock.rounds > 1000 && parts.clock.wholes < 10 }));
process.exit(0);
