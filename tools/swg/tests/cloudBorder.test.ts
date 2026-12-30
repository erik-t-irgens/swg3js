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
/** The border asked, its places from the camera and their shares. */
const ask = (end: number, width = 0.2, a = [0, 0, 1], b = [0, 0, 0]): void => void BORDER_IN.set([end, width, ...a, ...b]);
const see = (reach: number, eye: number, foot: number, land: number, lands: number): void => void BORDER_SEE.set([reach, eye, foot, land, lands]);
const START_IN = [...BORDER_IN];
const START_SEE = [...BORDER_SEE];
const START_NOW = [...BORDER_NOW];
/** The places as the march is handed them. */
const placesNow = (): Any => {
  const MU: Any = { bd: Array.from({ length: 4 }, () => new THREE.Vector4()) };
  M.writeBorderInto(MU);
  return { ax: MU.bd[0].x, az: MU.bd[0].y, bx: MU.bd[0].z, bz: MU.bd[0].w, from: MU.bd[1].x, to: MU.bd[1].y, a: MU.bd[1].z, b: MU.bd[1].w };
};
const M = await load('sky/clouds/cloudMarch.ts');
/** The border asked of the running clouds: `end` metres off, nothing laid past it, so the one place all of it is asked by is the eye's own; nought, every cloud walked. */
const KEPT = await load('sky/clouds/cloudKept.ts');
const askRun = (end: number): void => {
  KEPT.KEPT_TUNE.from = end / 1000;
  KEPT.KEPT_VIEW[0] = end > 0 ? 2 : 0;
};

// ---------------------------------------------------------------- 1. the parts of a cloud
{
  let sum = 0;
  let out = 0;
  let least = 1;
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    const end = rnd(2000, 60000);
    const come = i % 5 === 0 ? 0 : i % 5 === 1 ? 1 : rnd(0, 1);
    const a = [rnd(-900, 900), rnd(-900, 900), 1 - come];
    const b = [rnd(-900, 900), rnd(-900, 900), come];
    ask(end, rnd(0.05, 0.5), a, b);
    see(80000, 500, 1000, 0, 0);
    B.borderStep();
    const P = placesNow();
    const far = end * rnd(0.6, 1.3);
    const w = rnd(-Math.PI, Math.PI);
    const x = Math.sin(w) * far;
    const z = Math.cos(w) * far;
    const real = B.borderRealOf(O, P, x, z);
    // (Each picture's own part: how far the cloud is from the place it is looked from, whatever the other does.)
    const tA = a[2] * B.borderTakenOf(O, Math.sqrt((x - a[0]) ** 2 + (z - a[1]) ** 2), BORDER_NOW[0], BORDER_NOW[1]);
    const tB = b[2] * B.borderTakenOf(O, Math.sqrt((x - b[0]) ** 2 + (z - b[1]) ** 2), BORDER_NOW[0], BORDER_NOW[1]);
    sum = Math.max(sum, Math.abs(real + tA + tB - 1));
    out = Math.max(out, -real, real - 1);
    least = Math.min(least, real);
    if (real > 0.01 && real < 0.99) n++;
  }
  ok(sum < 1e-12 && out < 1e-12 && least < 1e-12 && n > 500, `4000 places round a border (${n} of them within its change): what is walked and what two pictures take add to one at any point of a fade between them, from places up to 1.3 km apart (within ${sum.toExponential(1)})`);
  // Pictures that have a part of the far sky alone: the walk keeps what they have not taken, all the way out.
  ask(15000, 0.2, [0, 0, 0.3]);
  B.borderStep();
  ok(Math.abs(B.borderRealOf(O, placesNow(), 0, 40000) - 0.7) < 1e-12 && BORDER_NOW[5] === 0 && BORDER_NOW[6] === BORDER_SEE[0], 'where the pictures have three tenths of the far sky, seven tenths of a far cloud are walked, no look ends at the border and every storm is the walk’s');
  const text = src('sky/clouds/cloudKeptGpu.ts');
  ok(/taken: \(p\) => borderTakenOf\(KEPT_NODE, borderFarOf\(KEPT_NODE, p\.x, p\.z, EYE\.x, EYE\.z\), GROW\.y, GROW\.z\)/.test(text) && K.KEPT_U.grow.y === -2 && K.KEPT_U.grow.z === -1 && B.borderTakenOf(O, 0, -2, -1) === 1, "a kept picture's program takes its share by the same rule from its own place, and all it holds until it is told where it begins");
}

// ---------------------------------------------------------------- 2. the ends of a look
{
  let early = 0;
  let late = 0;
  let looks = 0;
  for (let i = 0; i < 3000; i++) {
    const come = i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : rnd(0, 1);
    const end = rnd(3000, 40000);
    const a = [rnd(-900, 900), rnd(-900, 900), 1 - come];
    const b = [rnd(-900, 900), rnd(-900, 900), come];
    ask(end, 0.2, a, b);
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
      const real = B.borderRealOf(O, P, d[0] * t, d[2] * t);
      if (t < L.whole - 0.01) early = Math.max(early, 1 - real);
      if (t > L.end + 0.01) late = Math.max(late, real);
    }
  }
  ok(looks > 2000 && early === 0 && late < 1e-12, `${looks} looks, level, down and up: no picture has taken anything before the frame's one distance for that, and all is taken past where the walk ends`);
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
    r.frame();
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
  const upLeft = B.borderRealOf(O, placesNow(), (0.06 * here.top) / 0.998, 0);
  ok(here.walked === 1 && here.top > 11000 && upTo * 0.998 > here.top && upLeft === 1, `a storm overhead with a border of 3 km: its top at ${Math.round(here.top)} m is the walk's, all of it (${upLeft}), and a look up at it goes on to ${Math.round((upTo * 0.998) / 1000)} km up`);
  // Its anvil counts: a storm is the walk's by its nearest cloud, whichever way its anvil lies, and never by its middle.
  let by = 0;
  let walkedFar = 0;
  let stoodN = 0;
  for (const age of [0.05, 0.3, 0.5]) for (let far = 9000; far <= 45000; far += 1500) for (let w = 0; w < 8; w++) {
    askRun(15000);
    RUN.cloudsDebug({ storm: { at: [I.camX + far * Math.sin((w * Math.PI) / 4), I.camZ + far * Math.cos((w * Math.PI) / 4)], age, layer: SD } });
    r.frame();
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
    r.frame();
    return [HR.HERO_NOW[0], HR.HERO_NOW[1], ST.WALKED[3], ST.WALKED[4]];
  };
  const wideH = hero(40000, 0);
  const pastH = hero(60000, 15000);
  const nearH = hero(10000, 15000);
  ok(wideH.join() === '1,1,1,1' && pastH.join() === '1,0,0,0' && nearH.join() === '1,1,1,1', `a storm in a made shape: with no border the walk draws it (${wideH.join(', ')}); 60 km off and past a border of 15 km it is still drawn, and the walk takes the ordinary program (${pastH.join(', ')}); 10 km off the walk draws it again (${nearH.join(', ')})`);
  ok(/this\.marchOne\(r, into, hero !== null && WALKED\[4\] > 0\.5 \? hero : null\);/.test(src('sky/clouds/cloudMarch.ts')), "the march takes the hero's program by that, and lights the storm and writes its field all the same");
  // No cloud for the walk at all.
  RUN.cloudsDebug({ storm: null });
  BORDER_IN.set([3000, 0.2, 0, 0, 1, 0, 0, 0]);
  const none = new Float32Array(r.stackF.length);
  ST.walkedInto(none, 0, new Float64Array(CLOUD_LAYER_MAX), HR.HERO_NOW);
  ok(ST.WALKED[0] === BORDER_SEE[1] && ST.WALKED[1] === BORDER_SEE[1] && ST.WALKED[2] === 0, 'with no cloud of its own the walk ends where it begins');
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
  const all = B.borderRealOf(O, placesNow(), 79000, 3000);
  ok(START_IN[0] === 0 && START_NOW[1] === BORDER_NEVER && START_SEE[0] === 80000 && bd[1].x > 8e8 && bd[1].y === BORDER_NEVER && bd[1].z === 0 && bd[1].w === 0 && bd[2].x === -BORDER_NEVER && bd[2].y === BORDER_NEVER && bd[2].z === ST.MARCH_COUNT[0] && bd[2].z > 0 && /layers: BD === null \? undefined : \(\) => int\(BD\[2\]\.z\) \}/.test(src('sky/clouds/cloudMarch.ts')) && bd[3].x === bd[1].x && bd[3].y === 0 && all === 1, 'the game starts with every cloud walked, and the numbers handed to the card say so: no share, no end, no height, every layer');
  const { borderReport } = B;
  /** What the console answers to `kept`, and where the walk ends the frame after. */
  const word = (kept: Any): Any => {
    const said = (RUN.cloudsDebug({ kept }) as Any).said;
    RUN.CLOUD_RUN.frame();
    return { said, now: borderReport(), asked: BORDER_IN[0] };
  };
  const said = word({ from: 15 });
  const shown = word({ show: 'nothing' });
  const wrong = word({ from: 'far' });
  const back = word({ from: 0, show: 'pictures' });
  // (With every cloud walked the pictures' timeline is stepped no more, once it has let go of them.)
  const stood = KEPT.KEPT_IN[KEPT.IN_NOW];
  KEPT.KEPT_IN[KEPT.IN_NOW] = -7;
  RUN.CLOUD_RUN.frame();
  const idle = KEPT.KEPT_IN[KEPT.IN_NOW] === -7;
  KEPT.KEPT_IN[KEPT.IN_NOW] = stood;
  ok(said.said === undefined && said.asked === 15000 && said.now.ends === 'all of them walked' && shown.now.ends === 15 && shown.now.changesFrom === 12 && Array.isArray(wrong.said) && wrong.now.ends === 15 && back.asked === 0 && back.now.ends === 'all of them walked' && idle, "the console's word: 15 km asked, and with no pictures there every cloud still walked; nothing shown past it, the walk ends there and changes from 12; a word it does not know is answered in words and moves nothing; and all of them again, with nothing of the pictures stepped");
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
    const sky = text(extra);
    const whole = text({ ...extra, whole: true });
    const lists = (t: string): number => count(t, /var<storage, ?read(_write)?>/g);
    ok(sky.includes('swgCloudWalkEnd') && sky.includes('swgCloudLeft') && !/swgCloudWalkEnd|swgCloudLeft|swgKeptRec/.test(whole) && picturesOf(sky).length === picturesOf(whole).length && count(sky, /var<uniform>/g) === count(whole, /var<uniform>/g) && count(sky, /var<uniform>/g) <= 12, `the program drawn (${name}) holds the border, one made without it nothing of it, and it costs no picture (${picturesOf(sky).length}) and no uniform buffer (${count(sky, /var<uniform>/g)} of 12)`);
    // The step that lays the pictures: in the programs only while pictures are asked for, since one that is never taken cost the march a quarter of a millisecond.
    const laid = text({ ...extra, laid: true });
    ok(!sky.includes('swgKeptRec') && lists(sky) === lists(whole) && laid.includes('swgKeptRec') && lists(laid) === lists(whole) + 1 && lists(laid) <= 8 && !text({ ...extra, laid: true, whole: true }).includes('swgKeptRec'), `while no picture is asked for it holds nothing of their step; asked for, it reads what was laid of them for its look out of one storage buffer more (${lists(laid)} of the 8 every device has)`);
  }
  // Whether they are asked for is a part of what the march's one set of programs is made for, as the light's reads are, and nothing is shown before every program that may be drawn has the step.
  {
    const m = src('sky/clouds/cloudMarch.ts');
    ok(count(m, /laidOf\(/g) === 11 && /this\.laid = this\.keptWanted\(\);\n/.test(m) && /this\.laid = next\.laid;/.test(m) && /&& this\.keptWanted\(\) === this\.laid\)\) return;/.test(m) && count(m, /&& laid === this\.laid/g) === 3 && /&& s\.laid === this\.laid;/.test(m) && /KEPT_SAYS\[0\] = wanted && made && this\.keptLaid\(\) &&/.test(m), 'the set is made again, off the frame, where the asking changes, the one before drawn until it has landed');
    const { HERO_NOW } = await load('sky/clouds/cloudHeroRun.ts');
    const was = HERO_NOW[0];
    const laidNow = (laid: boolean, storm: boolean, set: Any): boolean => {
      HERO_NOW[0] = storm ? 1 : 0;
      return (M.GpuCloudPass as Any).prototype.keptLaid.call({ laid, heroSet: set });
    };
    ok(!laidNow(false, false, null) && laidNow(true, false, null) && laidNow(true, false, { laid: false }) && !laidNow(true, true, { laid: false }) && laidNow(true, true, { laid: true }), "none is shown while the programs lack the step, nor while a big storm is drawn by a set that lacks it; a storm's set that is not drawn holds nothing up");
    const taken = (laid: boolean, last: boolean, set: Any): number => {
      const pass = { heroNext: null, heroSet: set, laid, heroLast: last };
      (M.GpuCloudPass as Any).prototype.takeHero.call(pass);
      return R.HERO_RUN.landed;
    };
    const { HERO_RUN } = await load('sky/clouds/cloudHeroRun.ts');
    const R = { HERO_RUN };
    ok(taken(true, false, { number: 7, laid: false }) === 0 && taken(true, true, { number: 7, laid: false }) === 7 && taken(true, false, { number: 7, laid: true }) === 7 && taken(false, false, { number: 7, laid: true }) === 7 && taken(false, false, { number: 7, laid: false }) === 7, 'and a storm is not taken up anew by a set that lacks the step while the others have it, so no frame ends the walk with nothing laid past it');
    HERO_RUN.landed = 0;
    HERO_NOW[0] = was;
    // The pictures' own programs: asked for once, not again while they are on their way, however many frames that takes, and no more once they are there; a storm's set made before
    // pictures were asked for, its storm gone, asks for nothing. (The game's own look at them each frame, over a pass that makes nothing.)
    const P = (M.GpuCloudPass as Any).prototype;
    const { KEPT_SAYS, KEPT_TUNE } = KEPT;
    let asks = 0;
    let there: () => void = () => {};
    const quick = globalThis.setTimeout;
    const fake: Any = {
      keptNext: null, keptG: null, keptKey: 7, keptShelf: null, keptWhy: null, keptUnderWay: false, landed: true, readsNext: null, heroNext: null, laid: true, wholeNow: false, bakeKey: 3, bakeValid: true, reads: 6,
      heroSet: { laid: false, kept: null }, keptWanted: P.keptWanted, keptKeyNow: () => 7, keptLaid: P.keptLaid, startKept: P.startKept, renderer: stand,
      keptJobs: () => {
        asks++;
        return [new Promise<void>((done) => void (there = done))];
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
    await frames(40);
    const waiting = [asks, KEPT_SAYS[0]];
    K.keptSheetsOpen({ getRenderTarget: () => null, setRenderTarget() {}, clear() {}, autoClear: false }, 64);
    fake.keptG = {};
    fake.keptShelf = { landed: true };
    there();
    await frames(40);
    const done = [asks, KEPT_SAYS[0]];
    KEPT_TUNE.from = 0;
    await frames(3);
    ok(waiting.join() === '1,0' && done.join() === '1,1' && KEPT_SAYS[0] === 0 && !K.keptSheetsStand() && /\(laid\) turns\.push\(\(\) => void \(made\.kept = program\(/.test(m), `what is missing of the pictures is asked for once and not again in the 40 frames it takes, nor once it is there, with a storm's set of before beside it (${asks} times); asked for no more, their sheets are let go of; and a storm's own set brings theirs wherever it lays them`);
  }
  // The steps: where the walk ends moves none of them. The end stands in the entry's test, the jump's limit and the loop's own end, and nowhere the steps are worked.
  const g = src('sky/clouds/cloudMarch.ts');
  const walked = [...g.matchAll(/\bwalkEnd\b/g)].length;
  ok(walked === 4 && /If\(tEnter\.lessThan\(walkEnd\)/.test(g) && /min\(bandEnd, walkEnd\)\.sub\(1\)/.test(g) && /If\(stepFrom\.greaterThanEqual\(walkEnd\)/.test(g), 'where the walk ends is read by its start, by the leap over empty air and by its last step, and no step is longer, shorter or elsewhere for it');
  // What the pictures leave: asked past the frame's one distance, of a look at the sky, of a sample that is lit, and it changes what the sample lays and nothing before it.
  ok(count(g, /borderRealOf\(/g) === 1 && /const left = walk === null \? sig : sig\.mul\(select\(tm\.greaterThan\(walk\.whole\)\.and\(walk\.sky\), borderRealOf\(KEPT_NODE, walk\.places, p\.x, p\.z\), float\(1\)\)\)/.test(g) && /const add = stepLightOf\(LIGHT_NODE, S, left, cut\);\n\s*const e = exp\(left\.mul\(cut\)\.negate\(\)\)/.test(g) && /const sky = sightIsSky\(maxT, T1\.y\);/.test(g), 'the share the walk has is asked where a sample is lit alone, of looks at the sky, past the one distance under which no picture takes anything');
  ok(/const ST = v\.kept === true \? vec4\(0, 0, stNow\.z, 0\) : stNow;/.test(g) && /const reachFar = \(R: Reads, p: Any\): Any => length\(R\.from === undefined \? p : p\.sub\(R\.from\)\);/.test(g) && /from: kept === null \? undefined : kept\.eye/.test(g) && count(g, /reachFar\(R, p\)/g) === 3 && !/length\(p\)\.toVar\(`swgCloud\$\{tag\}Far`\)|length\(p\)\.toVar\('swgCloudLCFar'\)/.test(g), "a kept picture is lit by as many light steps as the walk, and what a layer reaches is measured from the picture's own place, never from the eye");
  const kept = text({ kept: true });
  ok(!kept.includes('swgCloudWalkEnd') && kept.includes('smoothstep'), 'a kept picture’s own program ends nowhere at the border of the walk');
}

console.log(`\ncloudBorder: ${checks} checks passed`);
