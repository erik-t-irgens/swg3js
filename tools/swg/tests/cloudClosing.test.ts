// How closed a rainy sky is (`rainClosed` in the clouds' map, `src/sky/clouds/cloudMap.ts`, `CLOSING`): by place, by the schedule's level there and by the deck's own steady rain.
// Every check runs the game's own map on the processor, over the worlds' own skies:
//
//   1. at 0, where it starts, the map is to the bit what it was before there was a closing, in every world at every level; and a texel asks nothing more
//   2. a sky of showers (level 2 and all under it) comes out the same to the bit with the closing whole, wherever the noise by place takes the level there; and so does every
//      level of the worlds whose rain falls from single towers (Dantooine, Yavin 4, Dathomir), and of the dry ones
//   3. steady rain is nearly closed and a downpour closed; half the number closes half of what is open; it comes in evenly with the level, from 2 on; a storm's own row of the map is
//      left as it is
//   4. what is a rain sky is told of every place, whatever the number (`RAIN_SKY`): for the clouds' border in the rain
//   5. on a server nobody has a closing of his own
//   6. the card's map is worked by the same lines
//
// Run: node tools/swg/tests/cloudClosing.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CLOSING, CLOUD_MAP_TUNE, CLOUD_MAP_TUNE_RANGE, CloudMapFrame, RAINY_LEVEL, RAIN_SKY, TexelOut, evalTexel, packMapTune, rainyLevel, MAP_TUNE_FLOATS } from '../../../src/sky/clouds/cloudMap.ts';
import { CLOUD_LAYER_VEC4, STACK_MARK } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { sharedClock } from '../../../src/world/sharedClock.ts';
import { atBase } from './atBase.ts';

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const src = (p: string): string => readFileSync(fileURLToPath(new URL('../../../', import.meta.url)) + p, 'utf8').replace(/\r\n/g, '\n');
const I = CLOUD_IN;
const R = CLOUD_RUN;
const T = CLOUD_MAP_TUNE;
const V = CLOUD_LAYER_VEC4 * 4;
I.tau = 1_795_988_000.5;
I.dayTime = 0.55;
I.camX = 1200.5;
I.camZ = -3400.5;
I.wFollow = 1;
const RAINS = ['naboo', 'corellia', 'talus', 'endor', 'rori', 'kashyyyk', 'taanab', 'hoth'];
const TOWERS = ['dantooine', 'yavin4', 'dathomir'];
const DRY = ['tatooine', 'lok', 'mustafar'];
/** What `evalTexel` writes of a texel (three more are the cut's, worked after it). */
const FIELDS = Object.keys(new TexelOut()).filter((k) => !['localCover', 'rankMix', 'towerCut'].includes(k)) as (keyof TexelOut)[];
/** The world's own sky at a level held, its frame worked. */
const stand = (world: string, level: number): void => {
  if (R.planetId !== world) R.attach({ planetId: world, packId: world, weights: climateFor(world, 5), groundY: 12.5, renderer: null });
  R.holdLevel(level);
  I.tau += 4000;
  R.frame();
};
/** Every layer's texels of the sky that stands, both rings, 300 of each: `each` for every one, by the closing `k`. */
const texels = (k: number, each: (t: TexelOut, l: number, ring: number, tx: number, tz: number) => void): void => {
  const t = new TexelOut();
  R.mf.closing = k;
  for (let l = 0; l < R.count; l++)
    for (const ring of [0, 1])
      for (let i = 0; i < 300; i++) {
        const tx = ((i * 37) % 400) - 200;
        const tz = ((i * 101) % 400) - 200;
        evalTexel(R.stackF, R.typesF, R.planF, R.mf, T, l, ring, tx, tz, t);
        each(t, l, ring, tx, tz);
      }
  R.mf.closing = 0;
};
/** Every number of every texel, in a row. */
const all = (k: number): Float64Array => {
  const out: number[] = [];
  texels(k, (t) => {
    for (const f of FIELDS) out.push(t[f] as number);
  });
  return Float64Array.from(out);
};
const same = (a: Float64Array, b: Float64Array): boolean => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
/** The mean cover of the low deck's far ring. */
const cover = (k: number): number => {
  let sum = 0;
  let n = 0;
  texels(k, (t, l, ring) => {
    if (l !== 0 || ring !== 1) return;
    sum += t.cover;
    n++;
  });
  return sum / n;
};

// ---------------------------------------------------------------- 1. at nought
{
  ok(T.rainClosed === 0 && CLOUD_MAP_TUNE_RANGE.rainClosed.join() === '0,1' && new CloudMapFrame().closing === 0, 'a rainy sky starts with the gaps its level leaves it, and the number goes from 0 to 1');
  const old = await atBase<typeof import('../../../src/sky/clouds/cloudMap.ts')>('src/sky/clouds/cloudMap.ts', 'fcf4f02d');
  if (old) {
    const t = new old.TexelOut();
    let n = 0;
    let off = '';
    for (const world of [...RAINS, ...TOWERS, ...DRY])
      for (const level of [0, 1.4, 2, 2.6, 3, 4]) {
        stand(world, level);
        texels(0, (now, l, ring, tx, tz) => {
          old.evalTexel(R.stackF, R.typesF, R.planF, R.mf as never, T as never, l, ring, tx, tz, t);
          n++;
          for (const f of FIELDS) if (!off && !Object.is(now[f], (t as never)[f])) off = `${world} level ${level} layer ${l} ring ${ring} at ${tx}, ${tz}: ${f} ${now[f]} against ${(t as never)[f]}`;
        });
      }
    ok(off === '', `${n} texels of fourteen worlds at six levels: with the closing at 0 every number of the map is what it was before there was one, to the bit${off ? ` (${off})` : ''}`);
  } else console.log('     (git cannot hand the map before it over)');
}

// ---------------------------------------------------------------- 2. showers, towers, dry worlds
{
  let bad = '';
  let raised = 0;
  for (const world of RAINS)
    for (const level of [0, 1, 1.7, 2]) {
      stand(world, level);
      const a = all(0);
      const b = all(1);
      if (!same(a, b)) bad ||= `${world} at ${level}`;
      texels(1, (t) => {
        raised = Math.max(raised, t.level);
      });
    }
  ok(bad === '' && raised > 2.8, `a showery sky (level 2) and every fairer one comes out the same to the bit with the closing whole, in ${RAINS.length} worlds, where the noise by place takes the level to ${raised.toFixed(2)} (${bad || 'none apart'})`);
  for (const [worlds, what] of [
    [TOWERS, 'whose rain falls from single towers'],
    [DRY, 'that has no rain'],
  ] as [string[], string][])
    ok(
      worlds.every((world) =>
        [2.5, 3, 4].every((level) => {
          stand(world, level);
          return same(all(0), all(1));
        }),
      ),
      `and so does every level of a world ${what} (${worlds.join(', ')})`,
    );
}

// ---------------------------------------------------------------- 3. steady rain and a downpour
{
  const amp = T.weatherAmp;
  const says: string[] = [];
  let good = true;
  for (const world of ['naboo', 'corellia', 'endor', 'kashyyyk']) {
    const row: number[] = [];
    for (const level of [2, 3, 4]) {
      stand(world, level);
      row.push(cover(0), cover(0.5), cover(1));
    }
    says.push(`${world} ${[0, 3, 6].map((i) => `${row[i].toFixed(2)} ${row[i + 1].toFixed(2)} ${row[i + 2].toFixed(2)}`).join(', ')}`);
    good &&= row[0] === row[2] && row[3] < row[4] && row[4] < row[5] && row[5] > 0.96 && row[8] > 0.999;
  }
  ok(good, `the low deck's mean cover at levels 2, 3 and 4, the closing at 0, a half and 1: ${says.join('; ')}`);
  // Half the number is half of what is open; and it comes in evenly from level 2 on. The deck's cover asked where nothing by place is in it.
  T.weatherAmp = 0;
  const region = T.regionK;
  const field = T.fieldK;
  const group = T.groupK;
  T.regionK = T.fieldK = T.groupK = 0;
  const local = (level: number, k: number): number => {
    stand('naboo', level);
    let c = 0;
    texels(k, (t, l) => {
      if (l === 0) c = 1 - t.cut;
    });
    return c;
  };
  const open = 1 - local(3, 0);
  const half = 1 - local(3, 0.5);
  const whole = 1 - local(3, 1);
  ok(Math.abs(half / open - 0.55) < 1e-6 && Math.abs(whole / open - 0.1) < 1e-6, `at level 3 ${open.toFixed(3)} of the sky is open between the clouds; the closing whole leaves a tenth of that, a half of it the middle between (${whole.toFixed(4)}, ${half.toFixed(4)})`);
  let rising = true;
  let step = 0;
  let last = -1;
  for (let level = 1.8; level <= 4.001; level += 0.02) {
    const shut = (1 - local(level, 0)) - (1 - local(level, 1));
    if (last >= 0) step = Math.max(step, Math.abs(shut - last));
    last = shut;
    rising &&= local(level, 1) >= local(level, 0);
  }
  ok(rising && step < 0.02, `and it comes in evenly as the level rises from 2, never more than ${step.toFixed(4)} of the sky in a fiftieth of a level`);
  T.regionK = region;
  T.fieldK = field;
  T.groupK = group;
  T.weatherAmp = amp;
  // A storm's own row of the map (a layer the level lays nowhere).
  stand('naboo', 4);
  const rows = Array.from({ length: R.count }, (_, l) => l).filter((l) => R.stackF[l * V + STACK_MARK] < -0.5);
  const pick = (k: number): number[] => {
    const out: number[] = [];
    texels(k, (t, l) => {
      if (rows.includes(l)) for (const f of FIELDS) out.push(t[f] as number);
    });
    return out;
  };
  const a = pick(0);
  const b = pick(1);
  ok(rows.length > 0 && a.every((x, i) => Object.is(x, b[i])), `in a downpour a storm's own row of the map (${rows.length} of ${R.count}) is the same to the bit, closed or not: a storm keeps its shape`);
}

// ---------------------------------------------------------------- 4. what is a rain sky
{
  const ask = (world: string, level: number, k = 0): [number, number] => {
    stand(world, level);
    let least = 9;
    let most = -9;
    texels(k, (t, l) => {
      if (l !== 0 || !(t.cover > 0)) return;
      least = Math.min(least, RAIN_SKY[0]);
      most = Math.max(most, RAIN_SKY[0]);
    });
    return [least, most];
  };
  const naboo = [2, 2.5, 3, 4].map((l) => ask('naboo', l));
  const towers = TOWERS.flatMap((w) => [3, 4].map((l) => ask(w, l)));
  const shut = ask('naboo', 3, 1);
  ok(naboo[0][1] === 0 && Math.abs(naboo[1][1] - 0.45) < 1e-9 && Math.abs(naboo[2][0] - 0.9) < 1e-9 && naboo[2][1] === naboo[2][0] && naboo[3][0] === 1 && towers.every((r) => r[1] === 0) && shut[0] === naboo[2][0], `how much of a rain sky a place has is told whatever the number says: Naboo at levels 2, 2.5, 3 and 4 ${naboo.map((r) => r[1].toFixed(2)).join(', ')}, the worlds of single towers none (from level ${CLOSING.from} on, ${CLOSING.mostBy} at ${CLOSING.most}, whole at ${CLOSING.full}, under a deck with ${CLOSING.steady} of it steady rain)`);
  // The texel calls nothing, so the sum by the level stands in it a second time: the one asked from outside (the border's, for the level the weather goes to) is held to it.
  const apart: string[] = [];
  let part = 0;
  for (let k = 0; k <= 16; k++) {
    const level = 1.5 + k / 6;
    RAINY_LEVEL[0] = level;
    rainyLevel();
    if (RAINY_LEVEL[1] > 0 && RAINY_LEVEL[1] < 1) part++;
    const [, most] = ask('naboo', level);
    if (most !== RAINY_LEVEL[1]) apart.push(`${level.toFixed(2)}: ${most} and ${RAINY_LEVEL[1]}`);
  }
  ok(part > 6 && apart.length === 0, `what a level makes a rain sky (rainyLevel) is what the map has there, to the bit, at 17 levels from 1.5 to 4.17 (${apart.slice(0, 3).join('; ') || 'none apart'})`);
}

// ---------------------------------------------------------------- 5. on a server
{
  T.rainClosed = 0.8;
  stand('naboo', 3);
  const own = R.mf.closing;
  sharedClock.hail(Date.now());
  R.frame();
  const theirs = R.mf.closing;
  sharedClock.none();
  R.frame();
  const again = R.mf.closing;
  const out = new Float32Array(MAP_TUNE_FLOATS);
  packMapTune(T, R.mf, out);
  T.rainClosed = 0;
  ok(own === 0.8 && theirs === 0 && again === 0.8 && out[60] === Math.fround(0.8), 'the slider is this machine\'s alone while there is no server; with one the sky is closed for everybody as it starts, since it decides who is rained on and who is seen');
}

// ---------------------------------------------------------------- 6. the card's
{
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  ok(
    /const scheduleHere = float\(t3v\.w\);/.test(g) &&
      /const rainy = float\(CLOSING\.mostBy\)\.mul\(scheduleHere\.sub\(CLOSING\.from\)\.div\(CLOSING\.most - CLOSING\.from\)\.clamp\(0, 1\)\)\.add\(float\(1 - CLOSING\.mostBy\)\.mul\(scheduleHere\.sub\(CLOSING\.most\)\.div\(CLOSING\.full - CLOSING\.most\)\.clamp\(0, 1\)\)\);/.test(g) &&
      /const closing = tune\.element\(int\(15\)\)\.x\.mul\(rainy\)\.toVar\(\);/.test(g) &&
      /If\(c0\.greaterThan\(0\)\.or\(extra\.y\.greaterThan\(0\.5\)\)\.or\(closing\.greaterThan\(0\)\), /.test(g) &&
      /c0\.assign\(c0\.add\(closing\.mul\(smN\(steady\.div\(CLOSING\.steady\)\)\)\.mul\(float\(1\)\.sub\(c0\)\)\)\);/.test(g),
    'the card closes by the same lines: the level at the place, what of a rain sky that makes it, the deck\'s steady share, the cover (the two are held to each other texel for texel in the game: `clouds({ check: true })`)',
  );
  const at = (s: string): number => g.indexOf(s);
  ok(at('c0.assign(c0.add(closing') < at('const c1 = regionSplitN(U1, c0,') && at('const scheduleHere =') < at('LAT.weather0, tx, tz), saltN(wSeed'), 'before the regions split the cover, and the level taken before the noise by place moves it');
}
console.log(`\ncloudClosing: ${checks} checks passed`);
