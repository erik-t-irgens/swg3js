// Where the clouds that are walked every frame end and the kept pictures of the far sky begin (`src/sky/clouds/cloudBorder.ts`, and what the march, the storms and the
// kept picture's program make of it). Every check runs the game's own code:
//
//   1. the parts of a cloud: what is walked and what the pictures take of its density add to one, for one picture and for two at any point of a fade between them, wherever
//      the eye stands; the kept picture's program takes the same share by the same rule
//   2. the ends of a look: nothing taken before where it is said to be all walked, all of it taken past where the walk ends, from the pictures' places and from beside them; and
//      a look leaves the heights the walk's layers stand between where it is said to
//   3. the frame's rule: none asked is no border; how far the walk's own storms stand, with land and without, and where the pictures have a part of the far sky alone
//   4. storms in the running clouds: one wholly past the border leaves the walk on the ordinary program, its band and its layers, and one that reaches over it does not; one whose
//      top stands twelve kilometres overhead stays in the walk whole; a storm in a made shape past it leaves the walk its ordinary program too; what the map, the light and the
//      kept pictures go by is the same with a border and without
//   5. none asked: every number the march is handed says so, and the frame's numbers are what they were before any was
//   6. the program, with no card: the walk's steps stand where they stand with no border; a program made without one holds nothing of it, and one with it no picture and no buffer more
//
// Run: node tools/swg/tests/cloudBorder.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { heroFile, packHero } from '../../clouds/heroPack.mjs';
import { madeStorm } from './heroShapeMade.ts';
import { fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const load = async (p: string): Promise<Any> => await import(pathToFileURL(join(ROOT, 'src', p)).href);
const src = (p: string): string => readFileSync(join(ROOT, 'src', p), 'utf8').replace(/\r\n/g, '\n');
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const say = console.warn;
console.warn = (...a: unknown[]): void => {
  if (!String(a[0]).startsWith('THREE.TSL')) say(...a);
};
const B = await load('sky/clouds/cloudBorder.ts');
const K = await load('sky/clouds/cloudKeptGpu.ts');
const O = K.KEPT_NUM;
const { BORDER_IN, BORDER_NEVER, BORDER_NOW, BORDER_SEE } = B;
let seed = 11;
const rnd = (a: number, b: number): number => {
  seed = (seed * 48271) % 2147483647;
  return a + ((b - a) * seed) / 2147483647;
};
/** The border asked, the two places from the camera and their shares; whether it is met along the look, and how high each place stands over the camera. */
const ask = (end: number, width = 0.2, a = [0, 0, 1], b = [0, 0, 0], tall = 0, up = [0, 0]): void => void BORDER_IN.set([end, width, ...a, ...b, tall, ...up]);
const see = (reach: number, eye: number, foot: number, land: number, lands: number): void => void BORDER_SEE.set([reach, eye, foot, land, lands]);
const START_IN = [...BORDER_IN];
const START_SEE = [...BORDER_SEE];
const START_NOW = [...BORDER_NOW];
/** The places as the march is handed them. */
const placesNow = (): Any => {
  const bd = Array.from({ length: 5 }, () => new THREE.Vector4());
  M.writeBorderInto({ bd });
  return { a: { x: bd[0].x, y: bd[4].x, z: bd[0].y, share: bd[1].z }, b: { x: bd[0].z, y: bd[4].y, z: bd[0].w, share: bd[1].w }, from: bd[1].x, to: bd[1].y, tall: bd[2].w };
};
const M = await load('sky/clouds/cloudMarch.ts');
/** The border asked of the running clouds: `end` metres off, met along the ground, nothing shown past it; nought, every cloud walked. */
const KEPT = await load('sky/clouds/cloudKept.ts');
const askRun = (end: number): void => {
  KEPT.KEPT_TUNE.from = end / 1000;
  KEPT.keptDialsTake();
  KEPT.KEPT_VIEW[0] = end > 0 ? 2 : 0;
  KEPT.KEPT_VIEW[1] = end > 0 ? 1 : 0;
  // (As the pass says it once the programs that end a walk at the border have come.)
  KEPT.KEPT_SAYS[0] = end > 0 ? 1 : 0;
};
/** The run's frame with that border: a second one with a whole set held there, made from where the eye is, since the walk ends where a set stands and nowhere else. */
const frameRun = (run: Any, end: number): void => {
  run.frame();
  if (!(end > 0)) return;
  const { KEPT_IN: I, KEPT_STATE: S } = KEPT;
  S.SEATS.fill(0);
  for (const [lane, v] of [[S.S_X, I[KEPT.IN_X]], [S.S_Y, I[KEPT.IN_Y]], [S.S_Z, I[KEPT.IN_Z]], [S.S_TAU, I[KEPT.IN_TAU]], [S.S_LX, I[KEPT.IN_LOW]], [S.S_LZ, I[KEPT.IN_LOW + 1]], [S.S_SHARE, 1], [S.S_WHOLE, 1], [S.S_FROM, end], [S.S_WAY, 1000], [S.S_UP, 500]]) S.SEATS[lane] = v;
  S.NOW[S.N_SEAT] = 0;
  S.NOW[S.N_PHASE] = S.PHASE.ALONE;
  run.frame();
  assert.ok(BORDER_IN[4] === 1 && BORDER_IN[0] === end, 'the set stands');
};

// ---------------------------------------------------------------- 1. the parts of a cloud
{
  /** Places round a border, two pictures at any point of a fade between them, met along the ground (`tall` nought) or along the look. */
  const round = (tall: number): { sum: number; out: number; least: number; n: number } => {
    let sum = 0;
    let out = 0;
    let least = 1;
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      const end = rnd(2000, 60000);
      const come = i % 5 === 0 ? 0 : i % 5 === 1 ? 1 : rnd(0, 1);
      const a = [rnd(-900, 900), rnd(-900, 900), 1 - come];
      const b = [rnd(-900, 900), rnd(-900, 900), come];
      const width = rnd(0.05, 0.5);
      const ya = rnd(-500, 500);
      const yb = rnd(-500, 500);
      ask(end, width, a, b, tall, [ya, yb]);
      see(80000, 500, 1000, 0, 0);
      B.borderStep();
      const P = placesNow();
      const far = end * rnd(0.6, 1.3);
      const w = rnd(-Math.PI, Math.PI);
      const up = tall > 0 ? rnd(-0.2, 1.5) : 0;
      const x = Math.sin(w) * Math.cos(up) * far;
      const y = Math.sin(up) * far;
      const z = Math.cos(w) * Math.cos(up) * far;
      const real = B.borderRealOf(O, P, x, y, z);
      // (Each picture's own part: how far the cloud is from the place it is looked from, whatever the other does.)
      const part = (p: number[], py: number): number => p[2] * B.borderTakenOf(O, Math.sqrt((x - p[0]) ** 2 + tall * (y - py) ** 2 + (z - p[1]) ** 2), end * (1 - width), end);
      sum = Math.max(sum, Math.abs(real + part(a, ya) + part(b, yb) - 1));
      out = Math.max(out, -real, real - 1);
      least = Math.min(least, real);
      if (real > 0.01 && real < 0.99) n++;
    }
    return { sum, out, least, n };
  };
  const one = round(0);
  ok(one.sum < 1e-12 && one.out < 1e-12 && one.least < 1e-12 && one.n > 500, `4000 places round a border (${one.n} of them within its change): what is walked and what two pictures take add to one at any point of a fade between them, from places up to 1.3 km apart (within ${one.sum.toExponential(1)})`);
  const two = round(1);
  ok(two.sum < 1e-9 && two.out < 1e-12 && two.least < 1e-12 && two.n > 500, `and at 4000 places (${two.n} within the change) round one met along the look, the pictures' places up to a kilometre apart in height (within ${two.sum.toExponential(1)})`);
  // Pictures that have a part of the far sky alone: the walk keeps what they have not taken, all the way out.
  ask(15000, 0.2, [0, 0, 0.3]);
  B.borderStep();
  ok(Math.abs(B.borderRealOf(O, placesNow(), 0, 2000, 40000) - 0.7) < 1e-12 && BORDER_NOW[5] === 0 && BORDER_NOW[6] === BORDER_SEE[0], 'where the pictures have three tenths of the far sky, seven tenths of a far cloud are walked, no look ends at the border and every storm is the walk’s');
  const text = src('sky/clouds/cloudKeptGpu.ts');
  ok(/taken: \(p\) =>\s+borderTakenOf\(KEPT_NODE, borderFarOf\(KEPT_NODE, p\.x, p\.y, p\.z, EYE\.x, EYE\.y, EYE\.z, GROW\.w\), GROW\.y, GROW\.z\)\.mul\(\s+keptCutOf\(KEPT_NODE, borderFarOf\(KEPT_NODE, p\.x, p\.y, p\.z, EYE\.x, EYE\.y, EYE\.z, float\(0\)\), CUT\.x, CUT\.y, CUT\.z, CUT\.w\),/.test(text) && K.KEPT_U.grow.y === -2 && K.KEPT_U.grow.z === -1 && B.borderTakenOf(O, 0, -2, -1) === 1, "a kept picture's program takes its share by the same rule from its own place, and all it holds until it is told where it begins");
  const { cut } = K.KEPT_U;
  ok([0, 9000, 80000].every((d) => K.keptCutOf(O, d, cut.x, cut.y, cut.z, cut.w) === 1), 'and gives none of it to anything before or behind it until it is told of that');
}

// ---------------------------------------------------------------- 2. the ends of a look
{
  const ends = (tall: number): { looks: number; early: number; late: number } => {
    let early = 0;
    let late = 0;
    let looks = 0;
    for (let i = 0; i < 3000; i++) {
      const come = i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : rnd(0, 1);
      const end = rnd(3000, 40000);
      const a = [rnd(-900, 900), rnd(-900, 900), 1 - come];
      const b = [rnd(-900, 900), rnd(-900, 900), come];
      ask(end, 0.2, a, b, tall, [rnd(-300, 300), rnd(-300, 300)]);
      B.borderStep();
      const P = placesNow();
      const w = rnd(-Math.PI, Math.PI);
      const up = rnd(-0.5, 1.4);
      const d = [Math.sin(w) * Math.cos(up), Math.sin(up), Math.cos(w) * Math.cos(up)];
      const L = { whole: BORDER_NOW[4], end: B.borderEndOf(O, P, d[0], d[1], d[2]) };
      if (!(L.whole > 0)) continue;
      looks++;
      for (let k = 0; k < 40; k++) {
        const t = (L.end * 1.2 * (k + 0.5)) / 40;
        const real = B.borderRealOf(O, P, d[0] * t, d[1] * t, d[2] * t);
        if (t < L.whole - 0.01) early = Math.max(early, 1 - real);
        if (t > L.end + 0.01) late = Math.max(late, real);
      }
    }
    return { looks, early, late };
  };
  const same = ends(0);
  ok(same.looks > 2000 && same.early === 0 && same.late < 1e-12, `${same.looks} looks, level, down and up: no picture has taken anything before the frame's one distance for that, and all is taken past where the walk ends`);
  const along = ends(1);
  ok(along.looks > 2000 && along.early === 0 && along.late < 1e-9, `the same of ${along.looks} looks past a border met along the look`);
  // Along the look a cloud overhead stands past the border as one on the skyline does: a sky a kilometre up with a border of six hundred metres holds nothing of the walk's.
  ask(600, 0.2, [0, 0, 1], [0, 0, 0], 1);
  B.borderStep();
  const over = [B.borderRealOf(O, placesNow(), 0, 1000, 0), B.borderRealOf(O, placesNow(), 0, 400, 100), B.borderEndOf(O, placesNow(), 0, 1, 0), B.borderEndOf(O, placesNow(), 0.6, 0.64, 0.48)];
  ok(over[0] === 0 && over[1] === 1 && Math.abs(over[2] - 600) < 1e-6 && Math.abs(over[3] - 600) < 1e-6, 'met along the look, a border of 600 m ends every look there, the one straight up too: a cloud 1,000 m overhead is the pictures’, one 400 m up is walked');
  ask(1000, 0.2, [900, 0, 1]);
  B.borderStep();
  ok(BORDER_NOW[4] === 0, 'an eye farther from a picture’s place than its change begins has no such first stretch');
  let climb = 0;
  for (let i = 0; i < 2000; i++) {
    const foot = rnd(300, 4000);
    const top = foot + rnd(0, 12000);
    const eye = rnd(0, 16000);
    const dy = (rnd(0, 1) < 0.5 ? -1 : 1) * rnd(1e-4, 1);
    const t = B.borderClimbOf(O, eye, foot, top, dy);
    // Past it no place of the look stands between the two; before it, some does, if any ahead does.
    for (const s of [1.0001, 1.5, 10]) if (t > 0 && eye + dy * t * s > foot && eye + dy * t * s < top) climb++;
    if (t > 0 && t < 1e6) {
      const y = eye + dy * t * 0.9999;
      if (!(y > foot - 1 && y < top + 1)) climb++;
    } else if (t <= 0 && ((dy > 0 && eye < top) || (dy < 0 && eye > foot))) climb++;
  }
  ok(climb === 0 && B.borderClimbOf(O, 700, 700, 700, 0.3) === 0 && B.borderClimbOf(O, 700, -BORDER_NEVER, BORDER_NEVER, 1) > 9e8, '2000 looks leave the heights the walk’s layers stand between just where it is said, one with no layer at all where it begins, and one with no such heights never');
}

// ---------------------------------------------------------------- 3. the frame's rule
{
  ask(0);
  see(80000, 5, 500, 900, 16000);
  B.borderStep();
  ok(BORDER_NOW[0] > 8e8 && BORDER_NOW[1] === BORDER_NEVER && BORDER_NOW[2] === 0 && BORDER_NOW[3] === 0 && BORDER_NOW[4] === BORDER_NOW[0] && BORDER_NOW[5] === 0 && BORDER_NOW[6] === 80000 && B.borderReport().ends === 'all of them walked', 'none asked: no share taken anywhere, no look ended, every storm the walk’s');
  const stormsTo = (end: number, eye: number, foot: number, land: number, lands: number, a = [0, 0, 1]): number => {
    ask(end, 0.2, a);
    see(80000, eye, foot, land, lands);
    B.borderStep();
    return BORDER_NOW[6];
  };
  ok(stormsTo(15000, 5, 500, 300, 16000) === 15000 && stormsTo(15000, 5, 500, 300, 16000, [300, 400, 1]) === 15500, "the walk's storms stand to the border's end, as far as the eye has gone from the picture's place farther");
  ok(stormsTo(3000, 5, 500, 900, 16000) === 16000 && stormsTo(3000, 900, 500, 300, 16000) === 16000 && stormsTo(20000, 900, 500, 900, 16000) === 20000, 'as far as land is drawn where that is farther and land, or the eye, stands over the lowest cloud: a look that ends on land is walked past the border');
  ok(stormsTo(90000, 5, 500, 300, 16000) === 80000, 'and never farther than storms are drawn at all');
  /** The same with the border met along the look, its place `up` metres over the eye. */
  const talls = (end: number, eye: number, foot: number, land: number, up = 0): number => {
    ask(end, 0.2, [0, 0, 1], [0, 0, 0], 1, [up, up]);
    see(80000, eye, foot, land, 16000);
    B.borderStep();
    return BORDER_NOW[6];
  };
  const under = talls(600, 5, 1000, 300);
  ok(under < 0 && B.borderReport().stormsTo === 'none walked' && B.borderReport().met === 'along the look' && Math.abs(talls(5000, 5, 3005, 300) - 4000) < 1e-9 && talls(600, 5, 1000, 1200) === 16000 && talls(600, 1100, 1000, 300) === 16000 && talls(600, 5, 1000, 300, 300) < 0, 'met along the look: none is walked where the lowest cloud hangs farther over the eye than the border is, however near a storm stands along the ground; else as far as a cloud at that height stands within it; and to the end of the land as before where land or the eye stands over the lowest cloud');
  // Two pictures, each from a place of its own: the farther place is what storms and looks go by, and what the walk is whole to.
  ask(15000, 0.2, [0, 0, 0.5], [300, 400, 0.5]);
  see(80000, 5, 500, 300, 16000);
  B.borderStep();
  ok(BORDER_NOW[0] === 12000 && BORDER_NOW[1] === 15000 && BORDER_NOW[4] === 11500 && BORDER_NOW[6] === 15500, 'two pictures looked from places 500 m apart: the walk is whole to 500 m short of the change, and its storms stand to 500 m past the end');
  // One without a share is met where the other is.
  ask(15000, 0.2, [0, 0, 0], [300, 400, 1], 1, [70, 90]);
  B.borderStep();
  const lone = placesNow();
  ok(lone.a.x === 300 && lone.a.z === 400 && lone.a.y === 90 && lone.b.x === 300 && lone.b.y === 90 && lone.a.share === 0 && Math.abs(BORDER_NOW[4] - (12000 - Math.sqrt(300 ** 2 + 400 ** 2 + 90 ** 2))) < 1e-9, 'and a picture that has no share left moves nothing of it');
}

// ---------------------------------------------------------------- 4. storms in the running clouds
const RUN = await load('sky/clouds/cloudRun.ts');
const ST = await load('sky/clouds/cloudStorm.ts');
const TB = await load('sky/clouds/cloudStormTable.ts');
const TU = await load('sky/clouds/cloudTune.ts');
const WS = await load('world/weatherSchedule.ts');
const HR = await load('sky/clouds/cloudHeroRun.ts');
const CG = await load('sky/clouds/cloudGround.ts');
const { CLOUD_LAYER_MAX } = await load('sky/clouds/cloudLayers.ts');
const SD = 2;
const GY = 12.5;
{
  BORDER_IN.set(START_IN);
  const r = RUN.CLOUD_RUN;
  const I = RUN.CLOUD_IN;
  I.tau = 1_796_000_000.5;
  I.dayTime = 0.55;
  I.camX = 100.5;
  I.camY = 20;
  I.camZ = -300.25;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  // (A flat land with no height a cloud's foot comes down to: the walk's storms end with the border.)
  const flat = new Float64Array(9).fill(GY);
  CG.setGround(CG.CLOUD_GROUND, flat, 3, -20000, -20000, 20000, GY, 'a flat land', 0);
  r.holdLevel(1);
  r.holdNow();
  const amp = (await load('sky/clouds/cloudMap.ts')).CLOUD_MAP_TUNE;
  amp.weatherAmp = 0;
  const T = ST.STORM_TUNE;
  const ring = T.ring;
  T.ring = 0;
  r.frame();
  const calmly = (): boolean => ST.WALKED[3] < 0.5 && ST.WALKED[4] < 0.5;
  ok(ST.STORM_COUNT[0] === 0 && calmly(), 'a sky with no storm: the walk takes the ordinary program');
  /** A storm stood straight ahead `far` metres off, full grown but with no anvil yet, or at `age`; the border `end` metres off. */
  const stood = (far: number, end: number, age = 0.05): { walked: number; layers: number; top: number; near: number } => {
    askRun(end);
    RUN.cloudsDebug({ storm: { at: [I.camX + far, I.camZ], age, layer: SD } });
    frameRun(r, end);
    return { walked: ST.WALKED[3], layers: ST.WALKED[2], top: ST.WALKED[1], near: ST.STORM_COUNT[0] };
  };
  const half = 500 * T.width * Math.max(1, T.baseWidth);
  const wide = stood(20000, 0);
  ok(wide.walked === 1 && wide.near === 1 && wide.layers === ST.MARCH_COUNT[0] && wide.top === BORDER_NEVER, 'a storm 20 km off with no border: the walk takes the program that holds a storm’s code, all the march’s layers, and its looks are cut nowhere');
  const past = stood(15000 + half + 50, 15000);
  const over = stood(15000 + half - 50, 15000);
  // (Naboo's layers here: the heaps, the high clouds' sheet over them, which no program walks, and the storm deck.)
  const heaps = r.sf.bandTop[0];
  ok(past.walked === 0 && past.near === 1 && past.layers === 1 && Math.abs(past.top - heaps) < 1, `a storm wholly past a border of 15 km, its nearest cloud 50 m over it: the ordinary program, one layer of the ${ST.MARCH_COUNT[0]}, and looks that end over the heaps at ${Math.round(past.top)} m, not at the storm's top`);
  ok(over.walked === 1 && over.layers === SD + 1 && over.top > heaps + 1000 && over.top === ST.STORM_WALKED_BAND[SD], `one whose nearest cloud stands 50 m within it: the walk holds its code, its layer and its height (${Math.round(over.top)} m)`);
  // Overhead: a storm twelve kilometres tall is the walk's to its top, since the border is met along the ground.
  const here = stood(0, 3000, 0.3);
  const upTo = B.borderEndOf(O, placesNow(), 0.06, 0.998, 0);
  const upLeft = B.borderRealOf(O, placesNow(), (0.06 * here.top) / 0.998, here.top, 0);
  ok(here.walked === 1 && here.top > 11000 && upTo * 0.998 > here.top && upLeft === 1, `a storm overhead with a border of 3 km: its top at ${Math.round(here.top)} m is the walk's, all of it (${upLeft}), and a look up at it goes on to ${Math.round((upTo * 0.998) / 1000)} km up`);
  // Its anvil counts: a storm is the walk's by its nearest cloud, whichever way its anvil lies, and never by its middle.
  let by = 0;
  let walkedFar = 0;
  let stoodN = 0;
  for (const age of [0.05, 0.3, 0.5]) for (let far = 9000; far <= 45000; far += 1500) for (let w = 0; w < 8; w++) {
    askRun(15000);
    RUN.cloudsDebug({ storm: { at: [I.camX + far * Math.sin((w * Math.PI) / 4), I.camZ + far * Math.cos((w * Math.PI) / 4)], age, layer: SD } });
    frameRun(r, 15000);
    const nearest = nearestOf(SD, TB);
    stoodN++;
    if ((ST.WALKED[3] === 1) !== nearest <= 15000) by++;
    if (nearest <= 15000 && far > 15000 + half) walkedFar++;
  }
  ok(by === 0 && walkedFar > 10, `${stoodN} storms at three ages all round, 9 to 45 km off: each the walk's just where its nearest cloud stands within the border (${walkedFar} of them by their anvils alone)`);
  // What everything else goes by: the same with a border and without.
  const others = (): number[] => [...r.stackF, ...r.typesF, ...r.bandsF, ...r.frameF, ...r.tuneF, ...r.planF, ...ST.STORM_LAYERS, ...ST.STORM_BAND, ...ST.STORM_NEAR, ST.STORM_COUNT[0], ST.MARCH_COUNT[0], TB.STORM_LIST_N[0], ...TB.STORM_LIST.subarray(0, 16 * TB.STORM_LIST_N[0])];
  T.ring = ring;
  let apart = 0;
  let frames = 0;
  for (const far of [0, 9000, 16000, 24000, 60000, 81000]) for (const age of [0.05, 0.3, 0.6]) {
    stood(far, 0, age);
    const a = others();
    stood(far, 15000, age);
    const b = others();
    frames++;
    if (a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]))) apart++;
  }
  ok(apart === 0, `what the map, the light, the shade and the kept pictures go by is the same with a border and without, to the bit (${frames} storms)`);
  // The ring's heaps: a storm past the border whose own ring of heaps reaches within it stays the walk's, the more so the nearer.
  const ringed = stood(15000 + half + 1000, 15000, 0.3);
  T.ring = 0;
  ok(ringed.walked === 1 && nearRing(), "a storm whose ring of small heaps reaches over the border is the walk's while they do");
  function nearRing(): boolean {
    const far = 15000 + half + 40000;
    T.ring = ring;
    const gone = stood(far, 15000, 0.05);
    T.ring = 0;
    return gone.walked === 0;
  }
  // A storm in a made shape.
  const { head } = packHero('A made-up storm', madeStorm()) as Any;
  HR.HERO_IO.bytes = async (): Promise<Uint8Array> => Uint8Array.from(heroFile(packHero('A made-up storm', madeStorm()) as Any));
  await HR.heroShapeAsk(1);
  HR.HERO_RUN.landed = HR.HERO_RUN.number;
  void head;
  const hero = (far: number, end: number): number[] => {
    askRun(end);
    RUN.cloudsDebug({ storm: { at: [I.camX + far, I.camZ], age: 0.5, layer: SD, shape: 'large-storm' } });
    frameRun(r, end);
    return [HR.HERO_NOW[0], HR.HERO_NOW[1], ST.WALKED[3], ST.WALKED[4]];
  };
  const wideH = hero(40000, 0);
  const pastH = hero(60000, 15000);
  const nearH = hero(10000, 15000);
  ok(wideH.join() === '1,1,1,1' && pastH.join() === '1,0,0,0' && nearH.join() === '1,1,1,1', `a storm in a made shape: with no border the walk draws it (${wideH.join(', ')}); 60 km off and past a border of 15 km it is still drawn, and the walk takes the ordinary program (${pastH.join(', ')}); 10 km off the walk draws it again (${nearH.join(', ')})`);
  ok(/this\.marchOne\(r, into, hero !== null && WALKED\[4\] > 0\.5 \? hero : null\);/.test(src('sky/clouds/cloudMarch.ts')), "the march takes the hero's program by that, and lights the storm and writes its field all the same");
  // No cloud for the walk at all.
  RUN.cloudsDebug({ storm: null });
  ask(3000);
  B.borderStep();
  const none = new Float32Array(r.stackF.length);
  ST.walkedInto(none, 0, new Float64Array(CLOUD_LAYER_MAX), HR.HERO_NOW);
  ok(ST.WALKED[0] === BORDER_SEE[1] && ST.WALKED[1] === BORDER_SEE[1] && ST.WALKED[2] === 0, 'with no cloud of its own the walk ends where it begins');
  // (The border written here by hand, which no set stands for, taken out again.)
  BORDER_IN.set(START_IN);
  amp.weatherAmp = 1;
  T.ring = ring;
}
/** How near the nearest cloud of the storms of layer `l` stands, metres along the ground: its broad base's edge or its anvil's, whichever is nearer. */
function nearestOf(l: number, T: Any): number {
  let least = Infinity;
  for (let i = 0; i < T.STORM_LIST_N[0]; i++) {
    const o = i * T.STORM_LIST_FLOATS;
    if (T.STORM_LIST[o] !== l) continue;
    const x = T.STORM_LIST[o + 1];
    const z = T.STORM_LIST[o + 2];
    const d = Math.sqrt(x * x + z * z);
    const al = -x * T.STORM_LIST[o + 10] - z * T.STORM_LIST[o + 11];
    const ac = -z * T.STORM_LIST[o + 10] + x * T.STORM_LIST[o + 11];
    const len = al > 0 ? T.STORM_LIST[o + 8] : T.STORM_LIST[o + 9];
    const egg = T.STORM_LIST[o + 8] > 0 ? Math.sqrt((al * len) ** 2 + (ac * T.STORM_LIST[o + 7]) ** 2) / Math.max(1, d) : 0;
    const base = T.STORM_LIST[o + 4] > 0 ? 500 * ST.STORM_TUNE.width * Math.max(1, ST.STORM_TUNE.baseWidth) : 0;
    least = Math.min(least, d - Math.max(egg, base));
  }
  return least;
}

// ---------------------------------------------------------------- 5. none asked
{
  askRun(0);
  RUN.CLOUD_RUN.frame();
  M.writeBorderInto(M.CLOUD_U);
  const bd = M.CLOUD_U.bd;
  const all = B.borderRealOf(O, placesNow(), 79000, 9000, 3000);
  ok(START_IN[0] === 0 && START_NOW[1] === BORDER_NEVER && START_SEE[0] === 80000 && bd[1].x > 8e8 && bd[1].y === BORDER_NEVER && bd[1].z === 0 && bd[1].w === 0 && bd[2].x === -BORDER_NEVER && bd[2].y === BORDER_NEVER && bd[2].z === ST.MARCH_COUNT[0] && bd[2].z > 0 && /layers: BD === null \? undefined : \(\) => int\(BD\[2\]\.z\) \}/.test(src('sky/clouds/cloudMarch.ts')) && bd[3].x === bd[1].x && bd[3].y === 0 && all === 1, 'the game starts with every cloud walked, and the numbers handed to the card say so: no share, no end, no height, every layer');
  const { borderReport } = B;
  /** What the console answers to `kept`, and where the walk ends the frame after. */
  const word = (kept: Any): Any => {
    const said = (RUN.cloudsDebug({ kept }) as Any).said;
    KEPT.keptDialsTake();
    RUN.CLOUD_RUN.frame();
    return { said, now: borderReport(), asked: 1000 * KEPT.KEPT_USED.from };
  };
  const said = word({ from: 15 });
  // (Nothing shown hides what a set stands for, so nothing ends before one is there.)
  const early = word({ show: 'nothing' });
  const landed = KEPT.KEPT_SAYS[0];
  KEPT.KEPT_SAYS[0] = 1;
  const none = word({ show: 'nothing', hold: 'on' });
  frameRun(RUN.CLOUD_RUN, 15000);
  const shown = { now: borderReport() };
  const wrong = word({ from: 'far' });
  KEPT.KEPT_SAYS[0] = landed;
  const back = word({ from: 0, show: 'pictures', hold: 'off' });
  // (With every cloud walked the pictures' timeline is stepped no more, once it has let go of them.)
  const stood = KEPT.KEPT_IN[KEPT.IN_NOW];
  KEPT.KEPT_IN[KEPT.IN_NOW] = -7;
  RUN.CLOUD_RUN.frame();
  const idle = KEPT.KEPT_IN[KEPT.IN_NOW] === -7;
  KEPT.KEPT_IN[KEPT.IN_NOW] = stood;
  ok(said.said === undefined && said.asked === 15000 && said.now.ends === 'all of them walked' && early.now.ends === 'all of them walked' && none.now.ends === 'all of them walked' && shown.now.ends === 15 && shown.now.changesFrom === 12 && Array.isArray(wrong.said) && wrong.now.ends === 15 && back.asked === 0 && back.now.ends === 'all of them walked' && idle, "the console's word: 15 km asked, and with no pictures there every cloud still walked, with nothing shown past it too; the walk ends there and changes from 12 once a set stands; a word it does not know is answered in words and moves nothing; and all of them again, with nothing of the pictures stepped");
  RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------- 6. the program
{
  const stand = { isWebGPURenderer: true, reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), copyTextureToTexture() {} };
  const { BAKE_PICTURES } = await load('sky/clouds/cloudBakeGpu.ts');
  const { AIR } = await load('sky/air/airApi.ts');
  const { makeAirTables } = await load('sky/air/airTables.ts');
  const { worldRecord } = await load('sky/air/airParams.ts');
  const { CloudMapGpu } = await load('sky/clouds/cloudMapGpu.ts');
  const { cloudNoise } = await load('sky/clouds/cloudNoise.ts');
  const { recipeNoise } = await load('sky/clouds/cloudRecipeGpu.ts');
  makeAirTables(stand, worldRecord('naboo'));
  AIR.frame.on = true;
  AIR.tables.ready = true;
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
  const sources = { depth: new THREE.DepthTexture(64, 36, THREE.FloatType), see: new THREE.Texture(), reversed: true, noise: cloudNoise(stand), face: new CloudMapGpu().face, recipe: recipeNoise(stand), bake: BAKE_PICTURES, hero: new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1) };
  const text = (v: Any): string => fragmentOf(M.marchGraph(M.CLOUD_U, sources, M.LIGHT_READS_ALL, { ...M.bakeVariantOf(3), ...v }).mesh, { into: target });
  const count = (t: string, r: RegExp): number => (t.match(r) ?? []).length;
  for (const [name, extra] of [
    ['calm', { calm: true, jump: true }],
    ['with a big storm', { hero: true, jump: true }],
  ] as [string, Any][]) {
    // The border and the step that lays the pictures past it: in programs of their own, since what is never taken still costs the march in every look.
    const sky = text(extra);
    const laid = text({ ...extra, laid: true });
    const lists = (t: string): number => count(t, /var<storage, ?read(_write)?>/g);
    ok(!/swgCloudWalkEnd|swgCloudLeft|swgKeptRec/.test(sky) && ['swgCloudWalkEnd', 'swgCloudLeft', 'swgKeptRec'].every((w) => laid.includes(w)), `the program every cloud is walked by (${name}) holds nothing of the border nor of the pictures; its twin holds both`);
    ok(picturesOf(sky).length === picturesOf(laid).length && count(sky, /var<uniform>/g) === count(laid, /var<uniform>/g) && count(laid, /var<uniform>/g) <= 12 && lists(laid) === lists(sky) + 1 && lists(laid) <= 8, `the twin costs no picture (${picturesOf(laid).length}) and no uniform buffer (${count(laid, /var<uniform>/g)} of 12), and reads what was laid for its look out of one storage buffer more (${lists(laid)} of the 8 every device has)`);
  }
  // Which program a frame is drawn by: one that lays them in a frame they are laid in and in no other, the pass's own being made without the step whatever is asked for.
  {
    const m = src('sky/clouds/cloudMarch.ts');
    const P = (M.GpuCloudPass as Any).prototype;
    const { KEPT_LAID, KEPT_SAYS, KEPT_TUNE } = KEPT;
    const { HERO_NOW, HERO_RUN } = await load('sky/clouds/cloudHeroRun.ts');
    const { WALKED } = await load('sky/clouds/cloudStorm.ts');
    const graph = (name: string): Any => ({ mesh: name });
    /** The frame's one march over programs that are names alone: which one is drawn. */
    const drawnBy = (laid: boolean, bake: boolean, storms: boolean, jump: boolean, storm: boolean, lacks = false): string => {
      const kinds = (tag: string): Any[] => Array.from({ length: 8 }, (_, i) => (lacks && i & 1 ? null : graph(`${tag} ${i & 1 ? 'bake' : 'plain'}${i & 2 ? ' calm' : ''}${i & 4 ? ' jump' : ''}`)));
      const pass: Any = {
        marchG: graph('plain'), marchJump: graph('plain jump'), calmG: graph('plain calm'), calmJump: graph('plain calm jump'), bakeG: graph('bake'), bakeJump: graph('bake jump'), bakeCalmG: graph('bake calm'), bakeCalmJump: graph('bake calm jump'),
        bakeValid: bake, keptSet: { laid: kinds('laid') }, pprobe: null, probe: null, marchInBands: (_r: Any, _i: Any, mesh: string) => void (pass.drawn = mesh),
      };
      const set = { on: graph('storm plain'), jon: graph('storm plain jump'), bon: graph('storm bake'), bjon: graph('storm bake jump'), laid: kinds('storm laid') };
      const was = [KEPT_LAID[0], WALKED[3], M.CLOUD_U.l12.x];
      KEPT_LAID[0] = laid ? 1 : 0;
      WALKED[3] = storms ? 1 : 0;
      M.CLOUD_U.l12.x = jump ? 2 : 0;
      P.marchOne.call(pass, stand, null, storm ? set : null);
      [KEPT_LAID[0], WALKED[3], M.CLOUD_U.l12.x] = was;
      return pass.drawn;
    };
    const wrong: string[] = [];
    for (let k = 0; k < 32; k++) {
      const [laid, bake, storms, jump, storm] = [16, 8, 4, 2, 1].map((b) => (k & b) !== 0);
      const kind = `${bake ? 'bake' : 'plain'}${!storm && !storms ? ' calm' : ''}${jump ? ' jump' : ''}`;
      const name = `${storm ? 'storm ' : ''}${laid ? 'laid ' : ''}${kind}`;
      if (drawnBy(laid, bake, storms, jump, storm) !== name) wrong.push(name);
    }
    ok(wrong.length === 0 && drawnBy(true, true, false, true, false, true) === 'laid plain calm jump' && count(m, /laidOf\(/g) === 2 && !/laid/.test(m.slice(m.indexOf('  private followReads(): void {'), m.indexOf('  private bakeStep(')) + m.slice(m.indexOf('  private startReads(): '), m.indexOf('  private followHero(): '))), `a frame with pictures laid is drawn by the twin that lays them of the very program it would be drawn by without, and by nothing else in the one frame such a twin is not there yet but another that lays them; with none laid no program that knows of them is drawn${wrong.length ? `: ${wrong.join(', ')}` : ''}`);
    const was = HERO_NOW[0];
    const laidNow = (storm: boolean, set: Any): boolean => {
      HERO_NOW[0] = storm ? 1 : 0;
      return P.keptLaid.call({ heroSet: set });
    };
    ok(laidNow(false, null) && laidNow(false, { laid: null }) && !laidNow(true, { laid: null }) && laidNow(true, { laid: [] }) && /KEPT_SAYS\[0\] = wanted && made && this\.keptLaid\(\) &&/.test(m), "none is shown while a big storm is drawn by a set that cannot lay them; a storm's set that is not drawn holds nothing up");
    const taken = (wanted: boolean, last: boolean, set: Any): number => {
      P.takeHero.call({ heroNext: null, heroSet: set, heroLast: last, keptWanted: () => wanted });
      return HERO_RUN.landed;
    };
    ok(taken(true, false, { number: 7, laid: null }) === 0 && taken(true, true, { number: 7, laid: null }) === 7 && taken(true, false, { number: 7, laid: [] }) === 7 && taken(false, false, { number: 7, laid: [] }) === 7 && taken(false, false, { number: 7, laid: null }) === 7, 'and a storm is not taken up anew by a set that cannot lay them while they are asked for, so no frame ends the walk with nothing laid past it');
    HERO_RUN.landed = 0;
    HERO_NOW[0] = was;
    // Their programs made: the dots' and the eight that lay them, one a turn; let go of on the way, the turns stop, and what was made is let go of too.
    {
      const made: string[] = [];
      const gone: string[] = [];
      let n = 0;
      const shelf = { landed: true, compile: () => Promise.resolve() };
      const pass: Any = { noise: sources.noise, rn: sources.recipe, renderer: stand, see: sources.see, sceneTarget: { depthTexture: sources.depth }, quarter: { width: 8, height: 8 }, keptShelf: shelf, keptSet: null, keptNext: null, reads: 6, bakeKey: 3, keptKeyNow: P.keptKeyNow, compiled: (_t: Any, g: Any) => (made.push(g.material.name), g.material.addEventListener('dispose', () => void gone.push(g.material.name)), n++, Promise.resolve()) };
      const face = M.CLOUD_FACE.face;
      M.CLOUD_FACE.face = sources.face;
      K.keptSheetsOpen({ getRenderTarget: () => null, setRenderTarget() {}, clear() {}, autoClear: false }, 64);
      await P.keptMade.call(pass);
      const set = pass.keptNext;
      const whole = set.landed && set.key === 6 * 8 + 3 && set.dots !== null && set.laid.length === 8 && set.laid.every((g: Any) => g !== null) && new Set(set.laid).size === 8 && n === 9;
      const holds = set.laid.map((g: Any) => fragmentOf(g.mesh, { into: target })).every((t: string) => t.includes('swgKeptRec')) && !fragmentOf(set.dots.mesh, { into: target }).includes('swgKeptRec');
      const second: Any = { ...pass, keptNext: null, keptSet: null };
      n = 0;
      const run = P.keptMade.call(second);
      while (n < 3) await new Promise((done) => setTimeout(done, 5));
      const half = second.keptNext;
      second.keptNext = null;
      gone.length = 0;
      P.dropKeptSet(half);
      await run;
      const stopped = n;
      K.keptSheetsShut();
      M.CLOUD_FACE.face = face;
      ok(whole && holds && stopped < 9 && !half.landed && gone.length === stopped, `the pictures' own programs are made with the eight that lay them (${made.length ? 9 : 0}), one a turn, and drawn once all have landed; let go of on the way they stop at ${stopped}, and those are let go of`);
    }
    // And asked for once, not again while they are on their way, however many frames that takes, and no more once they are there; a storm's set made before pictures were asked for,
    // its storm gone, asks for nothing. (The game's own look at them each frame, over a pass that makes nothing.)
    let asks = 0;
    let there: () => void = () => {};
    const quick = globalThis.setTimeout;
    const fake: Any = {
      keptNext: null, keptSet: null, keptShelf: null, keptWhy: null, keptUnderWay: false, landed: true, readsNext: null, heroNext: null, wholeNow: false, bakeKey: 3, bakeValid: true, reads: 6,
      heroSet: { laid: null, kept: null }, keptWanted: P.keptWanted, keptKeyNow: () => 7, keptThere: P.keptThere, keptLaid: P.keptLaid, startKept: P.startKept, renderer: stand,
      keptMade: () => {
        asks++;
        return new Promise<void>((done) => void (there = done));
      },
    };
    fake.keptLater = () => void fake.startKept();
    const frames = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) {
        P.followKept.call(fake);
        await new Promise((done) => quick(done, 0));
      }
    };
    KEPT_TUNE.from = 15;
    KEPT.keptDialsTake();
    await frames(40);
    const waiting = [asks, KEPT_SAYS[0]];
    // (And what the loading screen asks of it, `CLOUD_READS.storm`, beside a big storm's: held while they are on their way, let go once they are there, once none is asked for, or where no frame draws a cloud.)
    const held = (drew: boolean): boolean => !P.keptSettled.call(Object.assign(fake, { drewLast: drew }));
    const screen = [held(true), held(false)];
    K.keptSheetsOpen({ getRenderTarget: () => null, setRenderTarget() {}, clear() {}, autoClear: false }, 64);
    fake.keptSet = { key: 7 };
    fake.keptShelf = { landed: true };
    there();
    await frames(40);
    const done = [asks, KEPT_SAYS[0]];
    screen.push(held(true));
    fake.readsNext = {};
    screen.push(held(true));
    fake.readsNext = null;
    KEPT_TUNE.from = 0;
    KEPT.keptDialsTake();
    await frames(3);
    screen.push(held(true));
    ok(screen.join() === 'true,false,false,true,false' && /return pass === null \|\| \(pass\.heroSettled\(\) && pass\.keptSettled\(\)\);/.test(m), `a loading screen waits for the pictures' programs while they are on their way or their light's, and for nothing once they are there, not asked for, or drawn by no frame (${screen.join(', ')})`);
    ok(waiting.join() === '1,0' && done.join() === '1,1' && KEPT_SAYS[0] === 0 && !K.keptSheetsStand() && /if \(laid !== null\) \{\n\s*turns\.push\(\(\) => void \(made\.kept = program\(/.test(m), `what is missing of the pictures is asked for once and not again in the 40 frames it takes, nor once it is there, with a storm's set of before beside it (${asks} times); asked for no more, their sheets are let go of; and a storm's own set brings theirs wherever it lays them`);
  }
  // The steps: where the walk ends moves none of them. The end stands in the entry's test, the jump's limit and the loop's own end, and nowhere the steps are worked.
  const g = src('sky/clouds/cloudMarch.ts');
  const walked = [...g.matchAll(/\bwalkEnd\b/g)].length;
  ok(walked === 4 && /If\(tEnter\.lessThan\(walkEnd\)/.test(g) && /min\(bandEnd, walkEnd\)\.sub\(1\)/.test(g) && /If\(stepFrom\.greaterThanEqual\(walkEnd\)/.test(g), 'where the walk ends is read by its start, by the leap over empty air and by its last step, and no step is longer, shorter or elsewhere for it');
  // What the pictures leave: asked past the frame's one distance, of a look at the sky, of a sample that is lit, and it changes what the sample lays and nothing before it.
  ok(count(g, /borderRealOf\(/g) === 1 && /const left = walk === null \? sig : sig\.mul\(select\(tm\.greaterThan\(walk\.whole\)\.and\(walk\.sky\), borderRealOf\(KEPT_NODE, walk\.places, p\.x, p\.y, p\.z\), float\(1\)\)\)/.test(g) && /const add = stepLightOf\(LIGHT_NODE, S, left, cut\);\n\s*const e = exp\(left\.mul\(cut\)\.negate\(\)\)/.test(g) && /const sky = sightIsSky\(maxT, T1\.y\)\.and\(dir\.y\.greaterThanEqual\(BD\[3\]\.z\)\);/.test(g), 'the share the walk has is asked where a sample is lit alone, of looks at the sky, past the one distance under which no picture takes anything');
  ok(/const open = sightIsSky\(min\(far, T1\.y\), T1\.y\)\.and\(dir\.y\.greaterThanEqual\(LOW\.z\)\)/.test(src('sky/clouds/cloudKeptGpu.ts')) && /e\.z = I\[11\];/.test(g) && /low: CLOUD_U\.bd\[3\]/.test(g), 'a look steeper down than the pictures have dots for is walked all the way, and no picture is laid in it: both by the one number');
  ok(/const ST = v\.kept === true \? vec4\(0, 0, stNow\.z, 0\) : stNow;/.test(g) && /const reachFar = \(R: Reads, p: Any\): Any => length\(R\.from === undefined \? p : p\.sub\(R\.from\)\);/.test(g) && /from: kept === null \? undefined : kept\.eye/.test(g) && count(g, /reachFar\(R, p\)/g) === 3 && !/length\(p\)\.toVar\(`swgCloud\$\{tag\}Far`\)|length\(p\)\.toVar\('swgCloudLCFar'\)/.test(g), "a kept picture is lit by as many light steps as the walk, and what a layer reaches is measured from the picture's own place, never from the eye");
  const kept = text({ kept: true });
  ok(!kept.includes('swgCloudWalkEnd') && kept.includes('smoothstep'), 'a kept picture’s own program ends nowhere at the border of the walk');
}

console.log(`\ncloudBorder: ${checks} checks passed`);
