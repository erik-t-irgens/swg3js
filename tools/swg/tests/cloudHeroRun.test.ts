// A hero storm in the running clouds (`cloudHeroRun.ts`, the storm table, the storm slice, the skip): on a made-up shape, no private file needed.
//   1. With no hero stood, every number a frame hands the card and the rain is the build before's to the bit (the main build it was joined with, 8a5c6fd).
//   2. The file: none, or a page in its place, leaves our own storm standing and says so once; a good one is opened, and nothing is drawn by it until its
//      programs have landed: until then a storm that asks for it is our own to the bit. The shapes that ship open whole, with their credit.
//   3. The console: a storm at a distance and a bearing, straight ahead without one, in a named shape; an unknown one refused in words.
//   4. Drawn: the storm that wears it is found with its own place, age, strength, axis and seed; its numbers and its layer's band are written; past the storm
//      reach and its own circle it is not drawn. It lives by the age the stand holds, or by the minutes since its birth.
//   5. In that slot our own tower, anvil and base step aside, but for a piece taken back, and the ring of small heaps and the wetness stay; the rain at the
//      camera is our own storm's, or falls down the wind of it by "Rain falls downwind".
//   5b. The light bake's room stands still through a whole life and the next birth, so the storm's light never starts over.
//   5c. Full grown, its turn, its bands and its rain's way at nought, it is the storm that stood before it had a life, to the bit.
//   6. The skip, at ten ages of its life: over a map cleared of all cloud, no point a ray jumps holds any of the storm, whichever way the wind leans the reads
//      and however the rings stand; and without the storm's own term in the bound the same rays do jump through it.
//   7. The wiring as text where only the card holds it.
//
// Run: node tools/swg/tests/cloudHeroRun.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { extractOldSrc, REPO } from './airTrees.ts';
import { CREDIT, heroFile, packHero } from '../../clouds/heroPack.mjs';
import { madeStorm } from './heroShapeMade.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

const BASE = '8a5c6fd';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);
const tree = async (base: string): Promise<Any> => ({
  SC: await load(base, 'sky/clouds/cloudScale.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  ST: await load(base, 'sky/clouds/cloudStorm.ts'),
  TB: await load(base, 'sky/clouds/cloudStormTable.ts'),
  SL: await load(base, 'sky/clouds/cloudStormSlice.ts'),
  RN: await load(base, 'sky/clouds/cloudRain.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const HR = await load(NEW, 'sky/clouds/cloudHeroRun.ts');
const HE = await load(NEW, 'sky/clouds/cloudHero.ts');
const HG = await load(NEW, 'sky/clouds/cloudHeroGpu.ts');
const J = await load(NEW, 'sky/clouds/cloudJump.ts');
const RC = await load(NEW, 'sky/clouds/cloudRecipe.ts');
const { CLOUD_LAYER_MAX } = N.LY;
let seed = 0x2f11;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const GY = 12.5;
const CAM = [100.5, 2000, -300.25];
const attach = (T: Any, tau = 1_796_000_000.5): void => {
  T.SC.CLOUD_SCALE[0] = 1;
  const I = T.RUN.CLOUD_IN;
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = CAM[0];
  I.camY = CAM[1];
  I.camZ = CAM[2];
  I.wFollow = 1;
  T.RUN.CLOUD_RUN.attach({ planetId: 'dantooine', packId: 'dantooine', weights: N.WS.climateFor('dantooine', 5), groundY: GY, renderer: null });
  T.RUN.CLOUD_RUN.holdLevel(2);
  T.RUN.CLOUD_RUN.holdNow();
};
const REACH_KM = N.TU.CLOUD_TUNE.stormReach / 1000;
/** The storm reach put out in every build given till each living storm stands within it, or put back: how far past the reach one is still counted is not what it was, and is `cloudStorms.test.ts`'. */
const reachOf = (km: number, ...builds: Any[]): void => {
  for (const T of builds) T.TU.CLOUD_TUNE.stormReach = km * 1000;
};
/** What a frame hands the card and the rain: the stack, the bands, the table, the slice's numbers, its twin at places round the camera and the storm, and the rain there. */
const framed = (T: Any, at: number[]): number[] => {
  const r = T.RUN.CLOUD_RUN;
  const out: number[] = [...r.stackF, ...r.typesF, ...r.bandsF, ...r.frameF, ...r.tuneF, ...r.planF, ...T.TB.STORM_TABLE.subarray(0, 40_000), ...T.SL.STORM_SLICE_U, ...T.ST.STORM_LAYERS, ...T.ST.STORM_BAND, ...T.ST.STORM_NEAR, T.SL.STORM_SLICE_MOVED[0], T.ST.STORM_COUNT[0], T.ST.MARCH_COUNT[0]];
  for (let l = 0; l < r.count; l++) out.push(...twin(T, l, at));
  out.push(...rained(T));
  return out;
};
const twin = (T: Any, l: number, at: number[]): number[] => {
  const S = T.SL;
  const out: number[] = [];
  for (let i = 0; i < 240; i++) {
    const far = i < 120 ? 12_000 : 45_000;
    S.READ_IN[0] = l;
    S.READ_IN[1] = at[0] - CAM[0] + far * Math.sin(i * 2.4) * Math.sqrt((i % 120) / 120);
    S.READ_IN[2] = at[1] - CAM[2] + far * Math.cos(i * 2.4) * Math.sqrt((i % 120) / 120);
    S.stormReadKept(T.RUN.CLOUD_RUN.planF);
    out.push(...S.READ_OUT, ...S.READ_TWO, ...S.READ_LIFE);
  }
  return out;
};
const rained = (T: Any): number[] => {
  const r = T.RUN.CLOUD_RUN;
  const p = new T.RN.RainPlace();
  T.RN.rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, T.MP.CLOUD_MAP_TUNE, r.count, r.rain, p);
  return [p.rate, p.shower, p.steady, p.drizzle, p.kind];
};
const differ = (a: number[], b: number[]): number => (a.length === b.length ? a.reduce((n, v, i) => n + (Object.is(v, b[i]) ? 0 : 1), 0) : -1);
const stand = (T: Any, spec: Record<string, unknown> | null): string[] => T.RUN.cloudsDebug({ storm: spec }).said ?? [];

attach(N);
attach(O);
const PACKED = packHero('A ball between two slabs', madeStorm()) as Any;
const FILE: Uint8Array = Uint8Array.from(heroFile(PACKED));

// ------------------------------------------------------------------------------------------------ 1
{
  let off = 0;
  let numbers = 0;
  let storms = 0;
  reachOf(1000, N, O);
  for (const [at, age, tau] of [[[CAM[0], CAM[2]], 0.3, 0], [[30_100.5, -300.25], 0.35, 40], [[-20_000, 60_000], 0.6, 90], [null, 0, 400]] as [number[] | null, number, number][]) {
    for (const T of [N, O]) {
      T.RUN.CLOUD_IN.tau = 1_796_000_000.5 + tau;
      stand(T, at === null ? null : { at, age });
      T.RUN.CLOUD_RUN.frame();
      T.RUN.CLOUD_RUN.frame();
    }
    const a = framed(N, at ?? [CAM[0], CAM[2]]);
    const b = framed(O, at ?? [CAM[0], CAM[2]]);
    const d = differ(a, b);
    off += d < 0 ? 1e9 : d;
    numbers += a.length;
    if (at !== null && N.ST.STORM_COUNT[0] > 0.5) storms++;
  }
  ok(off === 0 && storms === 3, `with no hero stood, every number a frame hands the card and the rain is ${BASE}'s to the bit: the stack, the types, the bands, the plan, the storm table, the slice's numbers and its twin, the rain at the camera (${numbers} numbers, a storm stood over the camera, 30 and 63 km off, and none; ${off} differ)`);
  reachOf(REACH_KM, N, O);
  const none = HR.heroReport();
  ok(HR.HERO_NOW[0] === 0 && N.LY.BAND_HERO[0] === -1 && none.asked === null && none.loaded === null && none.drawn === false, 'and nothing of a hero stands: no band held open for one, none asked for, none loaded');
}

// ------------------------------------------------------------------------------------------------ 2
const HERE = [CAM[0] + 9000, CAM[2] - 4000];
{
  const said: string[] = [];
  const info = console.info;
  console.info = (...a: unknown[]): void => void said.push(a.join(' '));
  const asked: string[] = [];
  let answer: () => Promise<Uint8Array> = async () => {
    throw new Error('the server answers 404');
  };
  HR.HERO_IO.bytes = (f: string): Promise<Uint8Array> => {
    asked.push(f);
    return answer();
  };
  // (Straight under the tower, as our own storm's rain falls. Down the wind it falls there with a file or without one: `cloudHeroWeather.test.ts` 5.)
  const aside = HE.HERO_TUNE.rainAside;
  HE.HERO_TUNE.rainAside = 0;
  stand(N, { at: HERE, age: 0.35 });
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const ours = framed(N, HERE);
  const words1 = stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  await HR.heroShapeAsk(1);
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const none = framed(N, HERE);
  const why1 = HR.heroReport().why as string;
  answer = async () => new TextEncoder().encode('<!doctype html><html>the page a dev server answers a missing file with</html>');
  await HR.heroShapeAsk(1);
  const why2 = HR.heroReport().why as string;
  await HR.heroShapeAsk(1);
  ok(asked[0] === 'clouds/storms/large-storm.hero' && /once it is here/.test(words1[1]) && /^no file of the large storm .*404/.test(why1) && /our own storm stands/.test(why1) && /the file of the large storm is damaged .*not a hero storm file/.test(why2) && said.length === 2 && said.every((s) => s.startsWith('[clouds] ')), `no file, or a page in its place: our own storm stands and the report says which of the two it is ("${why1}"; "${why2}"), one line on the console for each however often it is asked for`);
  ok(differ(ours, none) === 0 && HR.HERO_NOW[0] === 0, 'and every number of the frame is the one with our own storm stood there, to the bit, its rain at the same way down the wind');
  // The shapes that ship: every one of the list lies where the game asks for it, opens whole, and says whose tool made it, in its header and beside it.
  const shipped = (HR.HERO_SHAPES as { id: string; file: string }[]).map((s) => {
    const bytes = new Uint8Array(readFileSync(`${root}public/${s.file}`));
    const { head, from } = HE.heroHeadOf(bytes);
    const [a, b, c] = head.block as number[];
    return { s, credit: head.credit as string, whole: gunzipSync(bytes.subarray(from)).length === a * b * c, beside: src(`public/${dirname(s.file)}/CREDITS.txt`) };
  });
  ok(shipped.length > 0 && shipped.every((f) => f.whole && f.credit === CREDIT && /"Sky" by Wolf/.test(f.beside) && f.beside.includes(f.s.file.slice(dirname(f.s.file).length + 1))), `the shapes the game asks for ship with it (${shipped.map((f) => f.s.file).join(', ')}): each opens whole, its credit in its header and beside it`);
  // A file damaged in any way: refused in its own words before anything of it is put in place, our own storm left standing, and the next good one taken.
  {
    const damaged = (change: (h: Any) => void): Uint8Array => {
      const head = JSON.parse(JSON.stringify(PACKED.head));
      change(head);
      return Uint8Array.from(heroFile({ head, block: PACKED.block }));
    };
    const cases: [string, RegExp, Uint8Array][] = [
      ['cut short in its header', /its header cannot be read/, FILE.slice(0, 60)],
      ['cut short in its block', /damaged/, FILE.slice(0, FILE.length - 4000)],
      ['of the version before', /version 1, and this game reads version 2/, damaged((h) => (h.version = 1))],
      ['with no pieces', /its tower is missing/, damaged((h) => delete h.pieces)],
      ['with no base', /its base is missing/, damaged((h) => delete h.pieces.base)],
      ['with one copy of three', /its anvil has a copy that is not in the block/, damaged((h) => (h.pieces.anvil.copies.length = 1))],
      ['with a copy past its block', /its tower has a copy that is not in the block/, damaged((h) => (h.pieces.tower.copies[0][2] += h.block[2]))],
      ['with a step of nought', /its base has no place/, damaged((h) => (h.pieces.base.step = 0))],
      ['with sides no coarser copy can hold', /its anvil has no sides its coarser copies can hold/, damaged((h) => h.pieces.anvil.points[1]--)],
      ['with its foot over its top', /its tower has no height or no width/, damaged((h) => (h.pieces.tower.foot = h.pieces.tower.top + 1))],
      ["without the tower's distances' reach", /its tower does not say how far/, damaged((h) => delete h.pieces.tower.clamp)],
      ['without its lean', /its tower does not say how it leans/, damaged((h) => (h.pieces.tower.lean = null))],
      ['with a thickness of nought', /its anvil does not say from what thickness/, damaged((h) => (h.pieces.anvil.whole = 0))],
      ['with a block of other sides', /holds \d+ points, its header says/, damaged((h) => (h.block[2] += 3))],
    ];
    const bad: string[] = [];
    const rows = JSON.stringify(HG.HERO_FIELD_U.rows);
    for (const [what, words, file] of cases) {
      answer = async () => file;
      stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
      await HR.heroShapeAsk(1);
      N.RUN.CLOUD_RUN.frame();
      N.RUN.CLOUD_RUN.frame();
      const why = HR.heroReport().why as string;
      if (!words.test(why) || !/is damaged/.test(why)) bad.push(`${what}: "${why}"`);
      if (HR.HERO_RUN.number !== 0 || HR.HERO_RUN.shape !== null || HR.HERO_RUN.loading !== 0 || JSON.stringify(HG.HERO_FIELD_U.rows) !== rows) bad.push(`${what}: something of it was put in place`);
      if (differ(ours, framed(N, HERE)) !== 0) bad.push(`${what}: the frame is not our own storm's`);
    }
    ok(bad.length === 0, `a file damaged in any of ${cases.length} ways is refused in its own words, nothing of it is put in place, and the frame is our own storm's to the bit${bad.length ? ` (${bad.slice(0, 3).join('; ')})` : ''}`);
  }
  answer = async () => FILE;
  const before = asked.length;
  await Promise.all([HR.heroShapeAsk(1), HR.heroShapeAsk(1)]);
  console.info = info;
  ok(asked.length === before + 1 && HR.HERO_RUN.number === 1 && HR.HERO_RUN.shape.picture.image.width === PACKED.head.block[0] && HR.HERO_RUN.why.includes('being made') && HE.HERO_REACH[0] > 5000, 'a good file is fetched once however many ask, opened, its picture made and its reach known before any frame draws it');
  for (let f = 0; f < 3; f++) N.RUN.CLOUD_RUN.frame();
  ok(differ(ours, framed(N, HERE)) === 0 && HR.HERO_NOW[0] === 0 && N.LY.BAND_HERO[0] === -1, 'until its programs have landed the storm is our own to the bit');
  HE.HERO_TUNE.rainAside = aside;
}

// ------------------------------------------------------------------------------------------------ 3
{
  const words = stand(N, { at: 'here', km: 40, bearing: 90, age: 0.35 });
  N.RUN.CLOUD_RUN.frame();
  const S = N.TB.STORM_STAND;
  const D = N.RUN.CLOUD_RUN.fullDrift;
  ok(Math.abs(S[2] + D[S[1] * 4] - (CAM[0] + 40_000)) < 1e-3 && Math.abs(S[3] + D[S[1] * 4 + 1] - CAM[2]) < 1e-3 && S[7] === 0 && words.length === 1, 'a storm stood 40 km off on a bearing of 90 degrees stands 40 km toward +x, in our own shape where none is named');
  const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
  // The camera's turn as the march holds it: looking along -z of the camera, which is the world's (sin b, cos b).
  const b = 0.7;
  MA.CLOUD_U.turn.set(-Math.cos(b), 0, -Math.sin(b), 0, 1, 0, Math.sin(b), 0, -Math.cos(b));
  stand(N, { km: 20, age: 0.35 });
  ok(Math.abs(S[2] + D[S[1] * 4] - (CAM[0] + 20_000 * Math.sin(b))) < 1 && Math.abs(S[3] + D[S[1] * 4 + 1] - (CAM[2] + 20_000 * Math.cos(b))) < 1, 'and with no bearing, straight ahead of the camera');
  const refused = [stand(N, { shape: 'no-such-storm' }), stand(N, { shape: 7 }), stand(N, { km: -3 }), stand(N, { km: 5, bearing: 'north' })].map((w) => w.join(' '));
  ok(/no shape called "no-such-storm" \('large-storm'/.test(refused[0]) && /no shape called 7/.test(refused[1]) && /no distance/.test(refused[2]) && /no bearing/.test(refused[3]) && S[7] === 0, 'a shape, a distance or a bearing there is none of is refused in words and moves nothing');
}

// ------------------------------------------------------------------------------------------------ 4 and 5
{
  // (At a level that bears no storm of its own, the weather field still, so every storm read is the stood one's.)
  const amp = N.MP.CLOUD_MAP_TUNE.weatherAmp;
  N.MP.CLOUD_MAP_TUNE.weatherAmp = 0;
  // (Its rain straight under it, as our own storm's falls, but where "Rain falls downwind" is tested.)
  const aside6 = HE.HERO_TUNE.rainAside;
  HE.HERO_TUNE.rainAside = 0;
  N.RUN.CLOUD_RUN.holdLevel(0);
  N.RUN.CLOUD_RUN.holdNow();
  stand(N, { at: HERE, age: 0.35 });
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const l0 = N.TB.STORM_STAND[1];
  const wholeTwin = twin(N, l0, HERE);
  const wholeRain = rained(N);
  {
    // Our own anvil at the end of its mature hour, from the table itself: how far downwind the made one is drawn out.
    const T = N.ST.STORM_TUNE;
    stand(N, { at: HERE, age: T.grow / (T.grow + T.rainOut + T.linger) });
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    const [wide, down] = N.TB.STORM_LIST.subarray(7, 9);
    ok(wide > 10_000 && Math.abs(down / wide - HE.HERO_GROWN.down) < 0.02, `the made anvil is drawn out downwind as our own full-grown one is: ${(down / 1000).toFixed(1)} km down it over ${(wide / 1000).toFixed(1)} across, ${(down / wide).toFixed(2)} (${HE.HERO_GROWN.down})`);
    stand(N, { at: HERE, age: 0.35 });
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
  }
  stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  const O7 = [...N.TB.STORM_LIST.subarray(0, N.TB.STORM_LIST_FLOATS)];
  HR.HERO_RUN.landed = 1;
  N.RUN.CLOUD_RUN.frame();
  const moved = N.SL.STORM_SLICE_MOVED[0];
  const full = N.RUN.CLOUD_RUN.fullWant;
  N.RUN.CLOUD_RUN.frame();
  const H = N.TB.STORM_HERO;
  const S = N.TB.STORM_STAND;
  const h = HE.heroLanesOf(HG.HERO_NUMBERS);
  const r = N.RUN.CLOUD_RUN;
  const base = r.stackF[l0 * N.LY.CLOUD_LAYER_VEC4 * 4];
  ok(HR.HERO_NOW[0] === 1 && H[0] === l0 && Math.abs(H[1] - 9000) < 0.01 && Math.abs(H[2] + 4000) < 0.01 && H[3] === 0.35 && H[5] === S[5] && H[6] === S[6] && H[7] >= 0 && H[7] < 1 && Math.abs(H[9] - Math.hypot(9000, 4000)) < 0.02, 'once they have, the storm that wears the shape is the hero: its place from the camera, its age, its axis and a seed of its own');
  const cut = RC.recipeCutOf({ ...(await load(NEW, 'sky/clouds/cloudShape.ts')).SHAPE_NUM }, HE.HERO_TUNE.fill, Math.floor, (i: number) => {
    const row = new Float64Array(RC.RECIPE_CUT_N);
    RC.recipeCutRowInto(RC.RECIPE_TUNE.dilate, row);
    return [row[i], row[i + 1]] as const;
  });
  const lid = GY + N.ST.STORM_WORLD[0] + N.ST.STORM_ANVIL[0] * H[4];
  ok(Math.abs(h[0].x - 9000) < 0.01 && Math.abs(h[0].y + 4000) < 0.01 && Math.abs(h[0].z - lid) < 0.01 && Math.abs(h[0].w - cut) < 1e-6 && h[HE.HERO_LAYER_AT].x === l0 && Math.abs(h[7].z - (GY + N.ST.STORM_WORLD[0])) < 0.01, `its numbers are written for the card: its core, its lid at the ceiling and its own overshoot (${h[0].z.toFixed(0)} m), the calibrated cut of "Hero fill" (${cut.toFixed(3)}), its layer`);
  // (Which layer has it, as a reader of its field is told: its own while it is drawn, one no sky has while none is.)
  const { FIELD_LAYER_AT, FIELD_NO_LAYER } = await load(NEW, 'sky/clouds/cloudHeroField.ts');
  const layerRead = (): number => HG.HERO_FIELD_U.read[FIELD_LAYER_AT].z;
  ok(FIELD_NO_LAYER > N.LY.CLOUD_LAYER_MAX && layerRead() === l0, "its field's readers are told its layer");
  ok(N.LY.BAND_HERO[0] === l0 && N.LY.BAND_HERO[1] < base && N.LY.BAND_HERO[2] >= lid && N.ST.STORM_LAYERS[l0 * 4] > 0.5 && moved === 1 && full === true, "its layer's band is held open from its foot to its top, the layer is a storm layer, and the slice is asked for whole the frame our own storm steps aside");
  // Our own storm aside in that slot, the ring and the wetness kept.
  ok(N.TB.STORM_LIST_N[0] === 1 && N.TB.STORM_WORN[0] === 1 && HR.heroWorn(), 'the one storm alive near is the one stood');
  {
    // The storm list tells the storm that is drawn: the made shape's lid and its anvil's lengths (`cloudHero.test.ts` holds those to the anvil the rule draws), everything
    // else of the row our own storm's; a piece of ours keeps ours.
    const lengths = [...HE.HERO_LENGTHS];
    const row = (): number[] => [...N.TB.STORM_LIST.subarray(0, N.TB.STORM_LIST_FLOATS)];
    const near = (a: number[], b: number[]): boolean => a.every((v, i) => Math.abs(v - b[i]) < 1e-6 * Math.max(1, Math.abs(b[i])));
    const made = row();
    const kept = [0, 1, 2, 3, 4, 5, 10, 11].every((k) => Object.is(made[k], O7[k]));
    ok(kept && lengths.length === 4 && lengths.every((v) => v > 1000) && Math.abs(lengths[0] - lid) < 0.01 && near(made.slice(6, 10), lengths) && !near(made.slice(6, 10), O7.slice(6, 10)), `the storm list tells the storm that is drawn: its top at ${(made[6] / 1000).toFixed(1)} km and its anvil ${(made[7] / 1000).toFixed(1)} km across the wind, ${(made[8] / 1000).toFixed(1)} down it and ${(made[9] / 1000).toFixed(1)} up it (our own storm's there: ${O7.slice(6, 10).map((v) => (v / 1000).toFixed(1)).join(', ')}), the rest of its row as it was`);
    const T = HE.HERO_TUNE;
    T.anvil = 0;
    N.RUN.CLOUD_RUN.frame();
    const ownAnvil = row();
    T.tower = 0;
    N.RUN.CLOUD_RUN.frame();
    const ownBoth = row();
    T.anvil = 2;
    N.RUN.CLOUD_RUN.frame();
    const noAnvil = row();
    T.tower = 1;
    T.anvil = 1;
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    ok(near([ownAnvil[6]], [lid]) && ownAnvil.slice(7, 10).every((v, i) => Object.is(v, O7[7 + i])) && ownBoth.every((v, i) => Object.is(v, O7[i])) && noAnvil.slice(7, 10).every((v) => v === 0) && Object.is(noAnvil[6], O7[6]), "with our own anvil taken back its lengths are our own storm's, with the tower too its top is, and with no anvil it has no length");
  }
  const aside = twin(N, l0, HERE);
  let cores = 0;
  let ownLeft = 0;
  let ring = 0;
  let wetOff = 0;
  let wet = 0;
  let allow = 0;
  for (let i = 0; i < 240; i++) {
    const a = aside.slice(i * 12, i * 12 + 12);
    const w = wholeTwin.slice(i * 12, i * 12 + 12);
    if (w[0] > 0 || w[1] > 0 || w[2] > 0) cores++;
    if (a[0] !== 0 || a[1] !== 0 || a[2] !== 0 || a[4] !== 0 || a[5] !== 0 || a[8] !== 0 || a[9] !== 0) ownLeft++;
    if (!Object.is(a[10], w[10])) wetOff++;
    if (w[10] > 0) wet++;
    if (a[11] > w[11] + 1e-12) allow++;
    if (a[11] > 0) ring++;
  }
  ok(cores > 60 && ownLeft === 0, `in its slot our own tower, anvil and base are gone (the slice's egg, base and core, its depths and its Growing and Dying, nought at all 240 places, where our own storm stood at ${cores})`);
  ok(ring >= 3 && wet > 60 && wetOff === 0 && allow === 0, `the ring of small heaps stays (its allowance at ${ring} places) and so does the storm's wetness, to the bit (${wet} places)`);
  // A piece taken back, or left out: the slice lays ours in the made one's place at once, and nothing else of it moves.
  {
    const T = HE.HERO_TUNE;
    const lanes: Record<string, number[]> = { tower: [2, 3, 8, 9], anvil: [0, 5, 6, 7], base: [1, 4] };
    const words: string[] = [];
    for (const [piece, mine] of Object.entries(lanes)) {
      stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
      N.RUN.CLOUD_RUN.frame();
      const before = N.SL.STORM_SLICE_MOVED[0] === 0;
      // (The console works a frame of its own once a dial has moved.)
      N.RUN.cloudsDebug({ tune: { hero: { [piece]: 'our own' } } });
      const asked = before && N.SL.STORM_SLICE_MOVED[0] === 1 && N.RUN.CLOUD_RUN.fullWant === true;
      N.RUN.CLOUD_RUN.frame();
      const still = N.SL.STORM_SLICE_MOVED[0] === 0;
      const back = twin(N, l0, HERE);
      let bad = 0;
      let there = 0;
      for (let i = 0; i < back.length; i++) {
        const lane = i % 12;
        if (lane === 11) continue;
        if (!Object.is(back[i], mine.includes(lane) ? wholeTwin[i] : aside[i])) bad++;
        if (mine.includes(lane) && back[i] !== 0) there++;
      }
      // Left out: the made one is gone too, and the slice is the made shape's, which holds none of ours.
      N.RUN.cloudsDebug({ tune: { hero: { [piece]: 'none' } } });
      N.RUN.CLOUD_RUN.frame();
      N.RUN.CLOUD_RUN.frame();
      const none = differ(twin(N, l0, HERE), aside) === 0;
      T[piece] = 1;
      ok(asked && still && bad === 0 && there > 40 && none, `our own ${piece} taken back stands in that slot as in our own storm, to the bit (${there} numbers of it), the other two still the made shape's, the slice asked for whole the once; and left out, none of ours stands there`);
      words.push(piece);
    }
    for (const k of words) T[k] = 0;
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    const all = differ(twin(N, l0, HERE), wholeTwin) === 0 && differ(rained(N), wholeRain) === 0 && HR.HERO_NOW[0] === 1;
    for (const k of words) T[k] = 1;
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    ok(all && differ(twin(N, l0, HERE), aside) === 0, 'all three taken back, the slot is our own storm\'s whole to the bit; and given again, the made shape\'s');
  }
  const rain = rained(N);
  ok(differ(rain, wholeRain) === 0 && N.SL.STORM_WHOLE[0] === 0, `the rain at the camera is our own storm's to the bit (rate ${rain[0].toFixed(3)})`);
  const rainText = src('src/sky/clouds/cloudRain.ts');
  ok((rainText.match(/\n {2}st\.plan = plan;\n {2}STORM_WHOLE\[0\] = 1;/g) ?? []).length === 2 && (rainText.match(/\n {2}STORM_WHOLE\[0\] = 0;\n {2}placeOf\(out\);/g) ?? []).length === 2, 'and on the ring round it the same way: both reads take every storm whole, from their first line to their last');
  {
    // With the camera under the storm's core, where our own rains hardest, at a level that rains.
    N.RUN.CLOUD_RUN.holdLevel(2);
    N.RUN.CLOUD_RUN.holdNow();
    const under = (shape: string | undefined): number[] => {
      stand(N, { at: [CAM[0], CAM[2]], age: 0.35, ...(shape ? { shape } : {}) });
      N.RUN.CLOUD_RUN.frame();
      N.RUN.CLOUD_RUN.frame();
      return rained(N);
    };
    const a = under(undefined);
    const b = under('large-storm');
    ok(HR.HERO_NOW[0] === 1 && a[0] > 0.05 && differ(a, b) === 0, `and under its core it rains as our own does there (rate ${a[0].toFixed(3)}), "Rain falls downwind" at nought`);
    // "Rain falls downwind": the storm's own rain, along its axis from its core, in the read the rain takes; and what the card's twin reads, which it never moves.
    HE.HERO_TUNE.rainAside = aside6;
    const S = N.SL;
    const [ax, az] = [N.TB.STORM_STAND[5], N.TB.STORM_STAND[6]];
    const along = (whole: number): number[] => {
      N.RUN.CLOUD_RUN.frame();
      return [-6, -3, 0, 3, 6, 9, 12].map((km) => {
        S.STORM_WHOLE[0] = whole;
        S.READ_IN[0] = l0;
        S.READ_IN[1] = km * 1000 * ax;
        S.READ_IN[2] = km * 1000 * az;
        S.stormReadKept(N.RUN.CLOUD_RUN.planF);
        S.STORM_WHOLE[0] = 0;
        return S.READ_LIFE[2] as number;
      });
    };
    const beside = along(1);
    const card = along(0);
    HE.HERO_TUNE.rainAside = 0;
    const straight = along(1);
    const cardWas = along(0);
    const most = Math.max(...straight);
    ok(aside6 === 6 && straight[2] === most && beside[2] < 0.02 && beside[0] < 0.02 && beside[4] > 0.95 * most && beside[3] > 0.3 * most && beside[5] > 0.3 * most && differ(card, cardWas) === 0, `"Rain falls downwind" at ${aside6} km: under the tower none of the storm's rain, and its hardest ${aside6} km down the wind (from 6 km up the wind to 12 down it: ${beside.map((v) => v.toFixed(2)).join(', ')}; at nought ${straight.map((v) => v.toFixed(2)).join(', ')}); the wetness the card lays, which darkens the cloud, is not moved`);
    HE.HERO_TUNE.rainAside = aside6;
    const dry = under('large-storm');
    stand(N, { at: [CAM[0] - aside6 * 1000 * ax, CAM[2] - aside6 * 1000 * az], age: 0.35, shape: 'large-storm' });
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    const hard = rained(N);
    const own = under(undefined);
    ok(HR.HERO_NOW[0] === 0 && differ(own, a) === 0 && dry[0] < 0.5 * hard[0] && hard[0] > 0.05, `so a walker under the tower has the sky's own rain alone (rate ${dry[0].toFixed(3)}) and one ${aside6} km down the wind the storm's (${hard[0].toFixed(3)}); one of our own storms rains where it did`);
    HE.HERO_TUNE.rainAside = 0;
    N.RUN.CLOUD_RUN.holdLevel(0);
    N.RUN.CLOUD_RUN.holdNow();
  }
  // Farther and farther off: drawn while its circle comes within the storm reach.
  const reach = N.TB.LIST_REACH[0];
  const R = HE.HERO_REACH[0];
  const drawnAt = (d: number): number => {
    stand(N, { at: [CAM[0] + d, CAM[2]], age: 0.35, shape: 'large-storm' });
    N.RUN.CLOUD_RUN.frame();
    N.RUN.CLOUD_RUN.frame();
    return HR.HERO_NOW[0];
  };
  const near = drawnAt(reach + R - 500);
  const flag = N.ST.STORM_LAYERS[l0 * 4];
  const past = drawnAt(reach + R + 500);
  ok(near === 1 && flag > 0.5 && past === 0 && N.LY.BAND_HERO[0] === -1 && layerRead() === FIELD_NO_LAYER, `it is drawn while its circle comes within the storm layer's reach (to ${((reach + R) / 1000).toFixed(1)} km off) and not past it, no band held open for it there`);
  // Its life, from the age the stand holds: its lid, its anvil's spread, its floor and its stage in words; its layer a storm layer at every one of them, whatever our own
  // storm would make of that age, and its band growing with it.
  {
    const seen = [0.001, 0.05, 0.1, 0.2, 0.35, 0.45, 0.6, 0.9].map((age) => {
      stand(N, { at: HERE, age, shape: 'large-storm' });
      for (let f = 0; f < 3; f++) N.RUN.CLOUD_RUN.frame();
      const said = HR.heroReport();
      return { age, live: HR.HERO_NOW[0] === 1 && N.ST.STORM_LAYERS[l0 * 4] > 0.5 && N.LY.BAND_HERO[0] === l0, lid: HG.HERO_NUMBERS[HE.HERO_AT.dome] + HG.HERO_NUMBERS[HE.HERO_AT.round], reach: HE.HERO_REACH[0] as number, top: HE.HERO_REACH[2] as number, band: N.LY.BAND_HERO[2] as number, open: (N.ST.STORM_BAND[l0] - N.ST.STORM_BAND_IN[l0]) as number, minutes: said.minutes as number, stage: said.stage as string };
    });
    const rising = seen.slice(0, 4);
    ok(seen.every((s) => s.live) && rising.every((s, i) => i === 0 || (s.lid > rising[i - 1].lid && s.reach >= rising[i - 1].reach && s.top > rising[i - 1].top)) && seen.every((s, i) => i === 0 || s.minutes >= seen[i - 1].minutes) && seen.map((s) => s.stage).join() === 'growing,growing,growing,its anvil spreading,full grown,raining out,raining out,its anvil lingering', `it lives by its storm's age, drawn at every one: ${seen.map((s) => `${s.age} is minute ${s.minutes}, ${s.stage}, ${(s.top / 1000).toFixed(1)} km tall`).join('; ')}`);
    // (Two bands: the march's, which holds all of it, and the one the storm table walks toward the ceiling, which the climb of our own storm in that slot raises too,
    // from a stand-in's top on: never the ceiling's for a newborn.)
    const low = seen.map((s) => N.ST.STORM_BAND_IN[l0] + s.open);
    ok(seen.every((s) => s.band >= s.top - 1e-6) && seen[0].band < 6000 && low[0] < 6000 && low[0] < low[1] && low[1] < low[2] && low[2] < low[3], `and its layer's band is held open to its top at each and grows with it: walked to ${low.slice(0, 4).map((v) => (v / 1000).toFixed(1)).join(', ')} km as it climbs to ${seen.slice(0, 4).map((s) => (s.top / 1000).toFixed(1)).join(', ')}`);
    // By its minutes on the console, and by the call a storm of the weather's is aged with: one clock.
    stand(N, { at: HERE, minutes: 50, shape: 'large-storm' });
    const held = N.TB.STORM_STAND[4];
    for (let f = 0; f < 2; f++) N.RUN.CLOUD_RUN.frame();
    const said = HR.heroReport().minutes;
    const own = [...HE.HERO_AGE.subarray(5)];
    HE.HERO_AGE[4] = 50;
    HR.heroStandAge();
    const same50 = Object.is(N.TB.STORM_STAND[4], held);
    // Its own moments by the two sliders where they stand (the owner's to move), and the hour between.
    const grown = HE.HERO_TUNE.grows;
    const gone = grown + 60 + HE.HERO_TUNE.fades;
    HE.HERO_AGE[4] = gone + 1;
    HR.heroStandAge();
    const over = N.TB.STORM_STAND[4];
    HE.HERO_AGE[4] = 0;
    HR.heroStandAge();
    ok(said === 50 && same50 && own.join() === `${grown},${grown + 60},${gone}` && over >= 1 && N.TB.STORM_STAND[4] === 0, `one stood by hand grows and fades by its two sliders and stands an hour between: held at 50 of its ${gone} minutes it stands at ${held.toFixed(3)} of a life; at its birth the stand is told nought, and once its life is done one or over`);
    N.TB.STORM_STAND[4] = 0.35;
  }
  stand(N, null);
  N.RUN.CLOUD_RUN.frame();
  ok(HR.HERO_NOW[0] === 0 && N.LY.BAND_HERO[0] === -1 && layerRead() === FIELD_NO_LAYER && H[0] === -1 && N.SL.STORM_SLICE_U.slice(N.SL.STORM_SLICE_C0 * 4).every((v: number, i: number) => i % 4 !== 1 || v === 0) && S[7] === 0, 'and let go, nothing of it is left');
  // Its programs gone (a pass let go of): our own storm at once.
  stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  HR.HERO_RUN.landed = 0;
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  ok(differ(twin(N, l0, HERE), wholeTwin) === 0 && HR.HERO_NOW[0] === 0, 'with its programs gone our own storm stands there again, to the bit');
  // Another shape in the same place, wherever the storm has drifted to.
  HR.HERO_RUN.landed = 1;
  N.RUN.CLOUD_IN.tau += 600;
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const at = [H[1], H[2]];
  stand(N, { at: 'there', age: 0.35 });
  const ours = S[7] === 0 && HR.HERO_NOW[0] === 0;
  const said = stand(N, { at: 'there', age: 0.35, shape: 'large-storm' });
  N.RUN.CLOUD_RUN.frame();
  ok(ours && HR.HERO_NOW[0] === 1 && Math.abs(H[1] - at[0]) < 0.01 && Math.abs(H[2] - at[1]) < 0.01 && Math.abs(H[1] - 9000) > 1 && H[0] === l0 && /wearing the large storm/.test(said.join(' ')), `another shape takes the place of the storm that stands, where its wind has carried it (${Math.hypot(at[0] - 9000, at[1] + 4000).toFixed(0)} m off since)`);
  N.RUN.CLOUD_IN.tau -= 600;
  stand(N, null);
  ok(/no 'there'/.test(stand(N, { at: 'there' }).join(' ')) && S[0] === 0, "with none standing there is no 'there', said in words");
  // The report's reasons, each its own: far past the storm layer's reach, and Storms off.
  stand(N, { at: [CAM[0] + 400_000, CAM[2]], age: 0.35, shape: 'large-storm' });
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const farOff = HR.heroReport();
  N.ST.STORM_TUNE.on = 0;
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const off = HR.heroReport();
  N.ST.STORM_TUNE.on = 1;
  stand(N, null);
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  ok(farOff.drawn === false && /farther off than the storm layer reaches/.test(farOff.why) && off.drawn === false && /Storms is off/.test(off.why) && HR.heroReport().why === undefined, 'a storm asked for in a made shape and not drawn in it is said why: too far off, or Storms off; with none asked for there is no reason to give');
  N.MP.CLOUD_MAP_TUNE.weatherAmp = amp;
  HE.HERO_TUNE.rainAside = aside6;
}

// ------------------------------------------------------------------------------------------------ 5b. the light bake's room
{
  const BK = await load(NEW, 'sky/clouds/cloudBake.ts');
  const r = N.RUN.CLOUD_RUN;
  const I = BK.BAKE_IN;
  const [shape, number] = [HR.HERO_RUN.shape, HR.HERO_RUN.number];
  const worldWas = N.ST.STORM_WORLD[0];
  const at = (spec: Record<string, unknown> | null): number[] => {
    stand(N, spec);
    r.frame();
    r.frame();
    BK.bakeFloorOf(r.stackF, r.count, 180, N.SC.CLOUD_SCALE[0]);
    return [I[5], I[14], I[19]];
  };
  const seen: string[] = [];
  let moves = 0;
  let same = 0;
  let holds = 0;
  for (const ceiling of [9000, 11_500, 14_000]) {
    N.ST.STORM_WORLD[0] = ceiling;
    HR.HERO_RUN.shape = null;
    HR.HERO_RUN.number = 0;
    const plain = at({ at: HERE, age: 0.35 });
    // With no shape loaded, the build before's own: the lowest band's bottom and the highest top of the stack, no room kept.
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < r.count; i++) {
      const o = i * N.LY.CLOUD_LAYER_VEC4 * 4;
      if (!(r.stackF[o + N.LY.STACK_COUNT] > 0.5) || r.stackF[o + N.LY.STACK_MARK] > 0.5) continue;
      lo = Math.min(lo, r.stackF[o + N.LY.STACK_BASE] - 180);
      hi = Math.max(hi, r.stackF[o + N.LY.STACK_TOP]);
    }
    const cell = BK.BAKE_GRIDS.far.cell * N.SC.CLOUD_SCALE[0];
    const floor = Math.floor(lo / cell) * cell;
    if (BK.BAKE_ROOM[0] === 0 && plain[0] === floor && plain[1] === Math.max(1, Math.ceil((hi - floor) / cell) / BK.BAKE_GRIDS.far.slices)) same++;
    HR.HERO_RUN.shape = shape;
    HR.HERO_RUN.number = number;
    const all = [
      at(null),
      at({ at: HERE, age: 0.35, shape: 'large-storm' }),
      at({ at: [CAM[0], CAM[2]], age: 0.9, shape: 'large-storm' }),
      at({ at: [CAM[0] + 400_000, CAM[2]], age: 0.35, shape: 'large-storm' }),
      at({ at: HERE, age: 0.35 }),
      at(null),
    ];
    for (const a of all) if (a.some((v, k) => !Object.is(v, all[0][k]))) moves++;
    // And the storm stands whole in them, the strongest of its layer too.
    stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
    r.frame();
    r.frame();
    const top = I[5] + cell * BK.BAKE_GRIDS.far.slices * I[14];
    if (HR.HERO_NOW[0] === 1 && HE.HERO_REACH[1] >= I[5] && HE.HERO_REACH[2] <= top && BK.BAKE_ROOM[2] >= HE.HERO_REACH[2] && BK.BAKE_ROOM[1] <= HE.HERO_REACH[1]) holds++;
    seen.push(`${ceiling / 1000} km: a stretch of ${plain[1].toFixed(2)} without a shape, ${all[0][1].toFixed(2)} with one`);
  }
  N.ST.STORM_WORLD[0] = worldWas;
  stand(N, null);
  r.frame();
  r.frame();
  ok(same === 3, 'with no shape loaded the light bake\'s grids stand where the stack alone puts them, at any ceiling');
  ok(moves === 0 && holds === 3, `with one loaded they stand still while a storm in it comes, stands near, stands far off, gives way to our own and is let go (${moves} moves), and it stands whole in them (${seen.join('; ')})`);
  // A whole life at speed, half a minute a frame, and born again: what the light is baked by (its grids' floor and stretch, and every number of the stack) never moves, so
  // the bake never starts over; and the storm stands whole in the grids at every one of them.
  {
    const st = N.TB.STORM_STAND;
    stand(N, { at: HERE, age: 0, shape: 'large-storm' });
    const told = (): number[] => {
      r.frame();
      BK.bakeFloorOf(r.stackF, r.count, 180, N.SC.CLOUD_SCALE[0]);
      return [I[5], I[14], I[19], ...BK.BAKE_ROOM, ...r.stackF.subarray(0, r.count * N.LY.CLOUD_LAYER_VEC4 * 4)];
    };
    const first = told();
    const cell = BK.BAKE_GRIDS.far.cell * N.SC.CLOUD_SCALE[0];
    let over = 0;
    let out = 0;
    let frames = 0;
    let least = Infinity;
    let most = 0;
    let born = 0;
    for (; frames < 240; frames++) {
      const was = st[4];
      HR.heroStoodOn(0.5);
      if (st[4] < was) born++;
      if (told().some((v, i) => !Object.is(v, first[i]))) over++;
      if (!(HE.HERO_REACH[1] >= I[5]) || !(HE.HERO_REACH[2] <= I[5] + cell * BK.BAKE_GRIDS.far.slices * I[14])) out++;
      least = Math.min(least, HE.HERO_REACH[2]);
      most = Math.max(most, HE.HERO_REACH[2]);
    }
    ok(over === 0 && out === 0 && born === 1 && most > 11_000 && least < 3000, `nor does its life start the light over: in ${frames} frames of half a minute each, a whole life and its next birth, the grids' floor and stretch and the stack they are worked from moved ${over} times, and it stood whole in them at every one (its top from ${(least / 1000).toFixed(1)} to ${(most / 1000).toFixed(1)} km)`);
    stand(N, null);
    r.frame();
    r.frame();
  }
}

// ------------------------------------------------------------------------------------------------ 5c. the storm that stood before it had a life
{
  // Full grown, the turn, the bands and the rain's way at nought, the storm is to the bit the one drawn before it lived and turned (cc13660, where it stood full grown at every age).
  const A_SRC = extractOldSrc('cc13660');
  process.on('exit', () => rmSync(dirname(A_SRC), { recursive: true, force: true }));
  register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [A_SRC], packageBase: join(REPO, 'package.json') } });
  const A = await tree(A_SRC);
  const HRA = await load(A_SRC, 'sky/clouds/cloudHeroRun.ts');
  const HEA = await load(A_SRC, 'sky/clouds/cloudHero.ts');
  const HGA = await load(A_SRC, 'sky/clouds/cloudHeroGpu.ts');
  attach(A);
  HRA.HERO_IO.bytes = async (): Promise<Uint8Array> => FILE;
  await HRA.heroShapeAsk(1);
  HRA.HERO_RUN.landed = 1;
  N.RUN.CLOUD_RUN.holdLevel(2);
  N.RUN.CLOUD_RUN.holdNow();
  const T = HE.HERO_TUNE;
  const { turns, banding, rainAside } = T;
  T.turns = 0;
  T.banding = 0;
  T.rainAside = 0;
  const amp = N.MP.CLOUD_MAP_TUNE.weatherAmp;
  A.MP.CLOUD_MAP_TUNE.weatherAmp = amp;
  let frames = 0;
  let numbers = 0;
  let points = 0;
  let cloud = 0;
  let off = 0;
  const words: string[] = [];
  const keep = (_n: string, v: number): number => v;
  const rowsOf = (M: Any): Any => M.heroLanesOf(M.heroRowsOf(PACKED.head));
  const readOf = (M: Any): Any => M.heroReadNum(PACKED.block, PACKED.head.block);
  const [rowsN, readN, rowsA, readA] = [rowsOf(HE), readOf(HE), rowsOf(HEA), readOf(HEA)];
  // (What the rule answered then at every point alike, the storm's lid, cut and skin, is now handed over by its field's reader, and so is the turn.)
  const FN = await load(NEW, 'sky/clouds/cloudHeroField.ts');
  const [pN, gN, tN, pA] = [HE.newHeroPoint(), {} as Any, {} as Any, HEA.newHeroPoint()];
  const said = Object.keys(pA);
  reachOf(1000, N, A);
  for (const [at, age, tau] of [[HERE, 0.3, 0], [[CAM[0], CAM[2]], 0.35, 40], [[30_100.5, -300.25], 0.28, 90], [[-20_000, 40_000], 0.38, 400]] as [number[], number, number][]) {
    for (const M of [N, A]) {
      M.RUN.CLOUD_IN.tau = 1_796_000_000.5 + tau;
      M.RUN.CLOUD_RUN.frame();
      const told = stand(M, { at, age, shape: 'large-storm' });
      for (let f = 0; f < 3; f++) M.RUN.CLOUD_RUN.frame();
      if ((M === N ? HR : HRA).HERO_NOW[0] !== 1) words.push(`${M === N ? 'now' : 'before'} not drawn at ${age}: ${told.join(' ')}`);
    }
    const mine = [...framed(N, at), ...HE.HERO_REACH, ...HE.HERO_SKIN, ...HE.HERO_LENGTHS, ...N.LY.BAND_HERO];
    const theirs = [...framed(A, at), ...HEA.HERO_REACH, ...HEA.HERO_SKIN, ...HEA.HERO_LENGTHS, ...A.LY.BAND_HERO];
    const d = differ(mine, theirs);
    if (d !== 0) words.push(`${d} numbers of the frame at ${age}`);
    numbers += mine.length;
    frames++;
    // And the rule itself, by the numbers each hands the card, at places all through the storm. (The one before read a coarser copy of the shape at a long step; at none
    // it read the full one, which is the one there is now.)
    const [hN, hA] = [HE.heroLanesOf(HG.HERO_NUMBERS), HGA.HERO_U.h];
    FN.fieldGivenInto(HG.HERO_FIELD_U.read, gN);
    const [R, foot, top] = HE.HERO_REACH;
    for (let i = 0; i < 30_000; i++) {
      const a = rnd() * 2 * Math.PI;
      const q = R * 1.05 * Math.sqrt(rnd());
      const [x, y, z] = [hN[0].x + q * Math.cos(a), foot - 200 + rnd() * (top - foot + 400), hN[0].y + q * Math.sin(a)];
      HE.heroPointOf(HE.HERO_NUM, keep, x, y, z, hN, rowsN, readN, pN);
      HEA.heroPointOf(HEA.HERO_NUM, keep, x, y, z, 0, hA, rowsA, readA, pA);
      for (const k of said) {
        const now = k in pN ? pN[k] : gN[k];
        if (!Object.is(now, pA[k]) && off++ < 3) words.push(`${k} ${now} for ${pA[k]} at (${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)})`);
      }
      FN.fieldTurnOf(HE.HERO_NUM, keep, x - hN[0].x, y, z - hN[0].y, HG.HERO_FIELD_U.read, tN);
      if (tN.turnX !== 0 || tN.turnZ !== 0) off++;
      if (pN.H > 0) cloud++;
      points++;
    }
  }
  ok(words.length === 0 && off === 0 && frames === 4 && cloud > 10_000, `full grown, its turn, its bands and its rain's way at nought, it is the storm of before it lived, to the bit: ${numbers} numbers of ${frames} frames (what the card and the rain are handed, its reach, its lengths and its band) and ${said.length} answers of the rule at ${points} places, ${cloud} of them in its cloud${words.length ? ` (${words.slice(0, 5).join('; ')})` : ''}`);
  T.turns = turns;
  T.rainAside = rainAside;
  T.banding = banding;
  reachOf(REACH_KM, N, A);
  N.RUN.CLOUD_IN.tau = 1_796_000_000.5;
  N.RUN.CLOUD_RUN.holdLevel(0);
  N.RUN.CLOUD_RUN.holdNow();
  stand(N, null);
  N.RUN.CLOUD_RUN.frame();
}

// ------------------------------------------------------------------------------------------------ 6
{
  const RINGS = N.LY.CLOUD_MAP_RINGS;
  const JO = J.JUMP_NUM;
  const rows = HE.heroLanesOf(HE.heroRowsOf(PACKED.head));
  const read = HE.heroReadNum(PACKED.block, PACKED.head.block);
  const numbers = new Float32Array(HE.HERO_VECS * 4);
  const keep = (_n: string, v: number): number => v;
  const point = HE.newHeroPoint();
  let rays = 0;
  let crossed = 0;
  let skipped = 0;
  let points = 0;
  let bad = 0;
  let through = 0;
  let opened = 0;
  let cells = 0;
  // Ten ages of its life, from a newborn to the last of its anvil: the bound is each one's own, so it is held to what stands then and by nothing larger.
  const AGES = [0.35, 0.015, 0.04, 0.08, 0.12, 0.17, 0.42, 0.48, 0.6, 0.85];
  const life = { ...HE.HERO_GROWN };
  const byAge = AGES.map(() => ({ through: 0, opened: 0, reach: 0 }));
  for (let w = 0; w < 40; w++) {
    const off = [(rnd() - 0.5) * RINGS.near.span, (rnd() - 0.5) * RINGS.near.span, (rnd() - 0.5) * RINGS.far.span, (rnd() - 0.5) * RINGS.far.span];
    const wind = [(rnd() - 0.5) * 60, (rnd() - 0.5) * 60];
    const lookLean = rnd() * 1.5;
    const base = 700 + rnd() * 900;
    // (Each age stood from near to 60 km off.)
    const far = (Math.floor(w / AGES.length) + rnd()) * 15_000;
    const way = rnd() * 2 * Math.PI;
    const st = { layer: 0, x: far * Math.sin(way), z: far * Math.cos(way), base, ceiling: 10_000 + rnd() * 3000, over: 800, ax: Math.cos(w), az: Math.sin(w), seed: rnd(), cut: 0.4, scale: 0.6 + rnd() * 0.5 };
    HE.HERO_AGE.set([AGES[w % AGES.length], 0.12, 0.385, 0.154]);
    HE.heroLifeInto(st, PACKED.head, life);
    HE.writeHero(st, life, PACKED.head, numbers);
    const its = byAge[w % AGES.length];
    its.reach = HE.HERO_REACH[0] / st.scale;
    const h = HE.heroLanesOf(numbers);
    const top = Math.max(st.ceiling + 800, HE.HERO_REACH[2]);
    const lo0 = Math.min(base - 300, HE.HERO_REACH[1]);
    // The frame's numbers as the map writes them.
    J.JUMP_HERO_IN.set([h[0].x, h[0].y, HE.HERO_REACH[0], HE.HERO_REACH[1], HE.HERO_REACH[2], base, wind[0], wind[1], lookLean]);
    J.jumpHeroKept();
    const K = J.JUMP_HERO;
    // Each cell of both rings with no cloud in it, opened by the storm alone: its middle from the camera as the map's compute works it.
    const bound = new Float64Array(J.JUMP_LAYER_CELLS * 2);
    const clear = new Float64Array(J.JUMP_LAYER_CELLS * 2);
    for (let c = 0; c < J.JUMP_LAYER_CELLS; c++) {
      const isFar = c < J.JUMP_FAR_CELLS;
      const g = isFar ? J.JUMP_GRID.far : J.JUMP_GRID.near;
      const span = isFar ? RINGS.far.span : RINGS.near.span;
      const cell = isFar ? c : c - J.JUMP_FAR_CELLS;
      const side = span / g.cells;
      const row = Math.floor(cell / g.cells);
      const middle = (n: number, at: number): number => (n + 0.5) * side - span * 0.5 + span / g.size / 2 - at;
      const b = { lo: J.JUMP_BIG, hi: -J.JUMP_BIG };
      clear[c * 2] = b.lo;
      clear[c * 2 + 1] = b.hi;
      J.jumpHeroOf(JO, 1, { x: K[0], z: K[1], reach: K[2], foot: K[3], top: K[4] }, middle(cell - row * g.cells, isFar ? off[2] : off[0]), middle(row, isFar ? off[3] : off[1]), side, span, b);
      bound[c * 2] = b.lo;
      bound[c * 2 + 1] = b.hi;
      cells++;
      if (b.lo < b.hi) {
        opened++;
        its.opened++;
      }
    }
    const wl = Math.hypot(wind[0], wind[1]);
    const wd = [wind[0] / Math.max(wl, 1e-3), wind[1] / Math.max(wl, 1e-3)];
    const lk = lookLean * Math.min(wl * 0.1, 2);
    /** The march's walk (`cloudJump.test.ts` holds the same calls to the card's text), one layer, over the cells handed. */
    const walk = (cellsOf: Float64Array, camY: number, dir: number[], t0: number, tLim: number): number => {
      let tA = t0;
      const zone = { near: 0, far: 0 };
      const at = { idx: 0, exit: 0 };
      const r = { e: 0, block: 0 };
      for (let k = 0; k < J.JUMP_CELLS_MOST; k++) {
        if (J.jumpFreeOf(JO, tA, camY, dir[1], lo0, top, 97_000, 1) > 0.5) return tLim;
        const lean = lk * (camY + dir[1] * tA - base);
        const mx = dir[0] * tA - wd[0] * lean;
        const mz = dir[2] * tA - wd[1] * lean;
        const vx = dir[0] - wd[0] * lk * dir[1];
        const vz = dir[2] - wd[1] * lk * dir[1];
        J.jumpZoneOf(JO, Math.max(Math.abs(mx), Math.abs(mz)), 1, zone);
        let lo = J.JUMP_BIG;
        let hi = -J.JUMP_BIG;
        let tX = J.JUMP_BIG;
        for (const nearRing of [true, false]) {
          if ((nearRing ? zone.near : zone.far) < 0.5) continue;
          const g = nearRing ? J.JUMP_GRID.near : J.JUMP_GRID.far;
          const kk = g.size / (nearRing ? RINGS.near.span : RINGS.far.span);
          J.jumpCellOf(JO, (mx + (nearRing ? off[0] : off[2])) * kk + g.size / 2 - 0.5, (mz + (nearRing ? off[1] : off[3])) * kk + g.size / 2 - 0.5, vx * kk, vz * kk, g.cell, g.cells, at);
          const c = at.idx + (nearRing ? J.JUMP_FAR_CELLS : 0);
          lo = Math.min(lo, cellsOf[c * 2]);
          hi = Math.max(hi, cellsOf[c * 2 + 1]);
          tX = Math.min(tX, tA + at.exit);
        }
        J.jumpLayerOf(JO, tA, tX, camY, dir[1], lo, hi, lo0, top, 97_000, 1, r);
        const e = Math.min(r.e, tLim);
        if (e <= tA + 0.5) break;
        tA = e;
        if (tA >= tLim) break;
      }
      return tA;
    };
    for (let q = 0; q < 90; q++) {
      // Aimed at a place inside the storm's circle, at a height of its own, from the ground, a deck or high above it.
      const camY = [20, 1500, 6000, 14_000][q % 4] + rnd() * 400;
      const a = rnd() * 2 * Math.PI;
      const rr = Math.sqrt(rnd()) * HE.HERO_REACH[0];
      const aim = [st.x + rr * Math.sin(a), HE.HERO_REACH[1] + rnd() * (HE.HERO_REACH[2] - HE.HERO_REACH[1]) - camY, st.z + rr * Math.cos(a)];
      const len = Math.hypot(aim[0], aim[1], aim[2]);
      const dir = aim.map((v) => v / len);
      if (Math.abs(dir[1]) < 1e-3) dir[1] = 1e-3;
      rays++;
      const end = Math.min(len + 25_000, 97_000);
      const cloudIn = (from: number, to: number): boolean => {
        for (let t = from + 30; t < to; t += 60) {
          points++;
          if (HE.heroPointOf(HE.HERO_NUM, keep, dir[0] * t, camY + dir[1] * t, dir[2] * t, h, rows, read, point).H > 0) return true;
        }
        return false;
      };
      let t = 0;
      let without = false;
      for (let n = 0; n < 40 && t < end; n++) {
        const e = walk(bound, camY, dir, t, end);
        if (e > t + 0.5) {
          skipped++;
          crossed += e - t;
          if (cloudIn(t, e)) bad++;
        }
        if (n === 0) without = cloudIn(0, walk(clear, camY, dir, 0, end));
        t = Math.max(e, t) + 400;
      }
      if (without) {
        through++;
        its.through++;
      }
    }
  }
  ok(byAge.every((a) => a.through > 5) && byAge[1].opened < byAge[0].opened / 2 && byAge[1].reach < byAge[0].reach / 3, `at each of ten ages of its life its own term stops rays (${byAge.map((a, i) => `${AGES[i]}: ${a.through}`).join(', ')}), and a newborn opens the cells a newborn needs (${byAge[1].opened} for the grown one's ${byAge[0].opened}, its circle ${(byAge[1].reach / 1000).toFixed(1)} km for ${(byAge[0].reach / 1000).toFixed(1)})`);
  ok(bad === 0 && skipped > 1000 && opened > 100 && opened < cells * 0.6, `over a map with no cloud at all, no point of any jump holds any of the storm (${rays} rays aimed into it, ${skipped} jumps over ${(crossed / 1000).toFixed(0)} km, ${points} points; the storm opens ${((100 * opened) / cells).toFixed(1)}% of the cells); its base, wind, lean, scale and the rings' places all moved`);
  ok(through > 300, `and with the cells left as the map has them ${through} of those rays would have jumped into it: the storm's own term is what stops them`);
  // No hero: the bound to the bit.
  let same = 0;
  for (let i = 0; i < 2000; i++) {
    const b = { lo: rnd() * 5000, hi: rnd() * 12_000 };
    const was = { ...b };
    J.jumpHeroOf(JO, 0, { x: 0, z: 0, reach: 50_000, foot: 100, top: 13_000 }, rnd() * 8000, rnd() * 8000, 8000, 256_000, b);
    if (Object.is(b.lo, was.lo) && Object.is(b.hi, was.hi)) same++;
  }
  ok(same === 2000, 'where none stands the bound is left to the bit');
}

// ------------------------------------------------------------------------------------------------ 7
{
  const march = src('src/sky/clouds/cloudMarch.ts');
  const bake = src('src/sky/clouds/cloudBakeGpu.ts');
  const run = src('src/sky/clouds/cloudRun.ts');
  const map = src('src/sky/clouds/cloudMapGpu.ts');
  const order = ['heroAsk();', 'stormTableStep(this.drift.sched, this.drift);', 'stormLayersInto(this.stackF, this.count, sf, STORM_ALIVE);', 'heroRunStep(this.stackF, this.count);', 'stormSliceFrameInto(this.stackF, this.count);', 'this.bands = packBands('].map((s) => run.indexOf(s));
  ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), "a frame asks which shape is drawn before the table's step, and writes the hero before the slice's numbers and the bands");
  const follow = march.slice(march.indexOf('  private followHero(): void {'), march.indexOf('  private dropHero('));
  ok(/setTimeout\(this\.startHeroLater, 0\);/.test(follow) && !/marchGraph\(/.test(follow.slice(0, follow.indexOf('  private startHero(): void {'))) && /jobs\.push\(this\.compiled\(WARM_TRACE, g\)\)/.test(follow) && /markCloudComputes\(\[made\.dens\], 'bake-hero'\);\n\s*jobs\.push\(Promise\.resolve\(r\.compileComputeAsync\(\[made\.dens\]\)\)/.test(follow) && /r\.initTexture\?\.\(shape\.picture\);/.test(follow) && /void Promise\.all\(jobs\)\.then\(\(\) => \{\n\s*if \(this\.heroNext !== made\) return;\n\s*made\.landed = true;\n\s*censusNow\(this\.renderer\);/.test(follow), "a hero's programs are made off the frame (a timer), compiled with the bake's densities, its picture on the card, and drawn once every one has landed and none was refused");
  ok((follow.match(/program\((?:MARCH_PLAIN|jumpOf\(MARCH_PLAIN\)|bakeVariantOf\(bake\)|jumpOf\(bakeVariantOf\(bake\)\))\)\)/g) ?? []).length === 4 && /const make = turns\.shift\(\);/.test(follow) && /make\(\);\n\s*\} catch \(err\) \{\n\s*this\.heroDown\(/.test(follow) && /\n\s*turnRest\(turn\);\n/.test(follow) && /const rest = BAKE_QUICK\.screen > 0\.5 \? 0 : HERO_TURN_MS;\n\s*setTimeout\(\(\) => setTimeout\(next, rest\), rest\);/.test(march), 'one of its programs a turn, some frames between two in play and none behind the loading screen, and one that cannot be made sets the hero alone down');
  ok(/if \(heroFits\(\)\) return true;/.test(follow), 'and only where the card has room for its picture');
  const render = march.slice(march.indexOf('  render(ctx: FxFrameContext'));
  ok(render.indexOf('this.heroLast = hero !== null;') > 0 && render.indexOf('this.heroLast = hero !== null;') < render.indexOf('this.bakeStep(ctx)') && /\n {4}c\.hero\(this\.heroLast && this\.heroSet !== null \? this\.heroSet\.dens : null\);/.test(march) && /this\.dens = dens !== null \? dens : this\.plainDens;/.test(bake), "the bake's lines are worked with the hero in them from the frame that draws it");
  ok(/if \(BAND_HERO\[0\] >= 0\) \{/.test(map) && /jumpHeroOf\(JUMP_MAP, select\(float\(l\)\.equal\(hB\.z\), float\(1\), float\(0\)\)/.test(map) && /const halfTexel = select\(farCell, float\(CLOUD_MAP_RINGS\.far\.span \/ JUMP_GRID\.far\.size \/ 2\)/.test(map), "and the map's bound is opened by this test's rule in the hero's own layer");
  // The slice's compute (the twin's rule in `cloudStormSlice.ts`, tested above, beside its text on the card): the slot the made shape draws, and in it our own core,
  // egg, body under it and base each held by its own word, while the wetness is laid by the storm's own core and base.
  ok(/const ours = select\(float\(sz\.mul\(NS\)\.add\(sx\)\.mul\(STORM_SLOTS\)\.add\(sls\)\.add\(1\)\)\.equal\(cl\.y\), vec3\(cl\.z, cl\.w, g6\.w\), vec3\(1, 1, 1\)\)/.test(map) && /const k = kT\.mul\(ours\.x\)/.test(map) && /const egg = float\(an\.egg\)\.mul\(ours\.y\)/.test(map) && /two\.y\.assign\(max\(two\.y, float\(an\.under\)\.mul\(ours\.y\)\)\);/.test(map) && /const kb = kbT\.mul\(ours\.z\)/.test(map), "on the card our own pieces step aside in the hero's slot by the twin's rule: the tower, the anvil and the base each by its own word");
  ok(/const middle = \(n: Any, at: Any\): Any => float\(n\)\.add\(0\.5\)\.mul\(side\)\.sub\(span\.mul\(0\.5\)\)\.add\(halfTexel\)\.sub\(at\);/.test(map) && /const mx = middle\(cell\.sub\(row\.mul\(cells\)\), select\(farCell, o4\.z, o4\.x\)\);\n\s*const mz = middle\(row, select\(farCell, o4\.w, o4\.y\)\);/.test(map), "and a cell's middle from the camera is worked there as the skip's test above works it");
}

// ------------------------------------------------------------------------------------------------ 8. the pass's half, over stand-ins for the card
{
  const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
  const BC = await load(NEW, 'core/gpu/bindingCensus.ts');
  const T = await load(NEW, 'sky/clouds/cloudTune.ts');
  const R = HR.HERO_RUN;
  const gone: string[] = [];
  // (The storm's field: one for every set of a shape, as `startHero` hands it on.)
  let fieldsGone = 0;
  const field = { landed: true, dispose: () => void fieldsGone++ };
  const setOf = (name: string, reads: number, bake: number, landed: boolean, shape = R.shape): Any => {
    const g = (part: string): Any => ({ material: { dispose: () => void gone.push(`${name} ${part}`) } });
    return { number: 1, shape, field, reads, bake, on: g('on'), jon: g('jon'), bon: bake > 0 ? g('bon') : null, bjon: bake > 0 ? g('bjon') : null, dens: bake > 0 ? { dispose: () => void gone.push(`${name} dens`) } : null, landed };
  };
  let started = 0;
  let settled = false;
  const pass: Any = Object.create(MA.GpuCloudPass.prototype);
  Object.assign(pass, { renderer: { backend: { device: { limits: {} } } }, heroSet: null, heroNext: null, heroQueued: false, heroLast: false, readsNext: null, landed: true, reads: 6, bakeKey: 3, drewLast: true, bakeSettled: () => settled, startHeroLater: () => { pass.heroQueued = false; started++; } });
  const later = (ms = 5): Promise<void> => new Promise((done) => setTimeout(done, ms));
  // (The clouds wanted, as they are wherever a frame draws them; and a world whose weather brings no big storm: where one may come they are made ahead of any,
  // `cloudHeroWeather.test.ts`.)
  T.CLOUD_DRAW.want = true;
  HE.HERO_TUNE.weather = 0;
  void N.RUN.CLOUD_RUN.bigStormsWanted();
  R.landed = 0;
  stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  N.RUN.CLOUD_RUN.frame();
  // The first set: asked for once, off the frame; landed, it waits for the light bake's grids to be whole.
  pass.followHero();
  pass.followHero();
  const inFrame = started;
  await later();
  const first = setOf('first', 6, 3, false);
  pass.heroNext = first;
  pass.followHero();
  const building = R.landed;
  first.landed = true;
  pass.followHero();
  const waiting = R.landed;
  settled = true;
  pass.followHero();
  ok(inFrame === 0 && started === 1 && building === 0 && waiting === 0 && R.landed === 1 && pass.heroSet === first && pass.heroNext === null && gone.length === 0, "a hero's programs are asked for once and off the frame; landed, they are drawn once the light bake's grids are whole, so the storm never shows by the plain light steps first");
  // Another light: made again while a storm wears the shape, the set before drawn meanwhile, and let go once the next has landed.
  pass.reads = 4;
  stand(N, null);
  N.RUN.CLOUD_RUN.frame();
  pass.followHero();
  await later();
  const idle = started;
  stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  N.RUN.CLOUD_RUN.frame();
  pass.followHero();
  await later();
  const second = setOf('second', 4, 3, false);
  pass.heroNext = second;
  settled = false;
  pass.followHero();
  const kept = pass.heroSet === first && R.landed === 1;
  // The curtain of a quality change waits for it, and for nothing where no storm wears a shape.
  let up = false;
  const curtain = pass.heroReady().then(() => (up = true));
  await later(40);
  const waited = !up;
  second.landed = true;
  pass.followHero();
  await curtain;
  ok(idle === 1 && started === 2 && kept && pass.heroSet === second && R.landed === 1 && gone.join() === 'first on,first jon,first bon,first bjon,first dens', 'at another light they are made again only while a storm wears the shape, the set before drawn until the next has landed, and then let go');
  ok(fieldsGone === 0, "and the storm's field goes on from the one set to the other");
  ok(waited && up, "a quality change's curtain waits for them");
  {
    pass.reads = 3;
    stand(N, null);
    N.RUN.CLOUD_RUN.frame();
    const t0 = performance.now();
    await pass.heroReady();
    ok(performance.now() - t0 < 25, 'and not where no storm wears one');
    pass.reads = 4;
  }
  // The card refuses one of them: the hero alone set down, for good, and said once; the clouds and our own storm go on.
  const said: string[] = [];
  const [info, error, warn] = [console.info, console.error, console.warn];
  for (const k of ['info', 'error', 'warn'] as const) console[k] = (...a: unknown[]): void => void said.push(`${k} ${a.join(' ')}`);
  gone.length = 0;
  const shape = R.shape;
  let picture = 0;
  shape.picture.addEventListener('dispose', () => picture++);
  const third = setOf('third', 4, 1, true, shape);
  pass.heroNext = third;
  pass.heroLast = true;
  const row = (program: string, failed: boolean): Any => ({ name: program, program, stage: 'fragment', tex: 15, smp: 12, sbuf: 0, failed, at: [] });
  stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  N.RUN.CLOUD_RUN.frame();
  const drawnBefore = HR.HERO_NOW[0];
  BC.CLOUD_GUARD.why = null;
  const rows = [row('fx.gpu.clouds.march', false), row('fx.gpu.clouds.march-hero', true)];
  pass.guardRows(rows);
  pass.guardRows(rows);
  [console.info, console.error, console.warn] = [info, error, warn];
  ok(drawnBefore === 1 && BC.CLOUD_GUARD.why === null && T.CLOUD_DRAW !== undefined && R.refused && R.number === 0 && R.shape === null && R.landed === 0 && pass.heroSet === null && pass.heroNext === null && pass.heroLast === false && gone.length === 10 && picture > 0 && fieldsGone > 0 && said.length === 1 && /^info \[clouds\] a made shape's program cannot be drawn on this card \(.*march-hero.*our own storm stands/.test(said[0]), `a hero's program the card refuses sets the hero alone down and never the clouds, its programs, its picture and its field let go, one line on the console ("${said[0]?.slice(0, 160)}")`);
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  let fetched = 0;
  HR.HERO_IO.bytes = async (): Promise<Uint8Array> => (fetched++, FILE);
  const words = stand(N, { at: HERE, age: 0.35, shape: 'large-storm' });
  await HR.heroShapeAsk(1);
  N.RUN.CLOUD_RUN.frame();
  N.RUN.CLOUD_RUN.frame();
  const O2 = [...N.TB.STORM_LIST.subarray(0, N.TB.STORM_LIST_FLOATS)];
  ok(HR.HERO_NOW[0] === 0 && N.LY.BAND_HERO[0] === -1 && N.LY.BAND_HERO[0] === -1 && fetched === 0 && R.number === 0 && /our own storm stands/.test(words.join(' ')) && HR.heroReport().programs === 'refused by this card' && O2[3] === 0.35, 'our own storm stands in its place from the next frame, nothing is fetched or made again, and the answer says so');
  stand(N, null);
}
void CLOUD_LAYER_MAX;

console.log(`\n${checks} checks passed`);
