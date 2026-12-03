// Storm life and the anvil, the step's anchor over parts 1 to 4 (pass 3's shape rebuild, step 3; the brief
// `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`, "Proofs"): with every new dial at its start and every sheet empty, held
// against the build step 3 was cut from (f1e0c5a), its own modules out of git:
//   1. Storms off: every layer is the build before's to the bit;
//   2. Storms on, with no cumulonimbus at any level the weather field spans now and no storm alive in the window (His sky, Single clouds,
//      a world whose decks hold none, a world's storm deck at a level long after its last stormy one): every layer is the build before's
//      to the bit.
// "Every layer" is the run's frame (the stack, the bands and their tops, the plan, the map's tune, the drifts), every uniform of the
// march and of the cut, every channel of the twin's texels in both rings (the third slice's cover and wetness as the map writes them), and
// the rain at the camera. What step 3 added and reads nowhere in such a sky is named and left out: the two lanes part 1 took (each
// layer's storm rise, nought; each type's storm mark), part 3's storm block and part 4's two life vectors after the cut's array, and, with
// Storms on, cumulonimbus's own rows of the types and of the cut, which hold its stand-in's (towering's) numbers by design: no layer of
// these skies weighs it.
//
// Run: node tools/swg/tests/cloudStormAnchor.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The build step 3 was cut from (the lab-and-menu build's check fixes, on the trunk). */
const BASE = 'f1e0c5a';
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
  MA: await load(base, 'sky/clouds/cloudMarch.ts'),
  RC: await load(base, 'sky/clouds/cloudRecipe.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  RH: await load(base, 'world/rainHere.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
  LM: await load(base, 'lab/labMath.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const ST = await load(NEW, 'sky/clouds/cloudStorm.ts');
const TB = await load(NEW, 'sky/clouds/cloudStormTable.ts');
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, CLOUD_TYPE_VEC4 } = N.LY;
const TV = CLOUD_TYPE_VEC4 * 4;
const CB = CLOUD_TYPES.indexOf('cumulonimbus');
const GY = 12.5;

/** Every number of a record of vectors, arrays of vectors, a matrix or a typed array, in order (the comparisons' list). */
function numbersOf(v: unknown, path: string, out: [string, number][]): void {
  if (v instanceof THREE.Vector4) out.push([`${path}.x`, v.x], [`${path}.y`, v.y], [`${path}.z`, v.z], [`${path}.w`, v.w]);
  else if (v instanceof THREE.Matrix3) v.elements.forEach((e, i) => out.push([`${path}[${i}]`, e]));
  else if (Array.isArray(v)) v.forEach((e, i) => numbersOf(e, `${path}[${i}]`, out));
  else if (ArrayBuffer.isView(v)) Array.from(v as unknown as ArrayLike<number>).forEach((e, i) => out.push([`${path}[${i}]`, e]));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) numbersOf((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  else if (typeof v === 'number') out.push([path, v]);
}
/** The names where two lists of numbers differ (Object.is: a nought's sign counts). */
function differing(a: [string, number][], b: [string, number][]): string[] {
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) bad.push(`${a[i][0]} ${a[i][1]} / ${b[i][1]}`);
  return bad;
}
/** A tree's run's frame as numbers (everything the card, the march's writers and the weather read of it); with Storms on, cumulonimbus's types row named out. */
function runNumbers(T: Any, standIn: boolean): [string, number][] {
  const r = T.RUN.CLOUD_RUN;
  const out: [string, number][] = [];
  numbersOf({ stack: r.stackF, types: r.typesF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, drift: r.fullDrift, bandTop: r.sf.bandTop, covers: r.coversF, count: r.count, nBands: r.bands, level: r.level }, 'run', out);
  const mf = r.mf;
  numbersOf({ lifeI: mf.lifeI, lifeF: mf.lifeF, groupI: mf.groupI, groupF: mf.groupF, level: mf.level, aloftX: mf.aloftX, aloftZ: mf.aloftZ, groundY: mf.groundY, baseScale: mf.baseScale, rowsWet: mf.rowsWet, regionCount: mf.regionCount }, 'mf', out);
  const feed = T.TU.CLOUD_FEED;
  numbersOf({ baseScale: feed.baseScale, seconds: feed.seconds, count: feed.count, under: T.LY.BAND_UNDER[0] }, 'feed', out);
  const rain = T.RH.RAIN_HERE;
  numbersOf({ rate: rain.rate, shower: rain.shower, steady: rain.steady, drizzle: rain.drizzle, coming: rain.coming, target: rain.target }, 'rain', out);
  if (!standIn) return out;
  return out.filter(([nm]) => {
    const m = /^run\.types\[(\d+)\]$/.exec(nm);
    return !m || Math.floor(Number(m[1]) / TV) !== CB;
  });
}
/** The march's and the cut's uniforms a tree's writers write from its run's feed, at a camera. */
function writersOf(T: Any, cam: number[], streaks: Float64Array): { u: [string, number][]; r: [string, number][] } {
  const M = T.MA;
  const F = T.TU.CLOUD_FEED;
  M.writeDials(M.CLOUD_U);
  M.writeProfileDials(M.CLOUD_U);
  M.EVOLVE_IN[0] = F.seconds;
  M.EVOLVE_IN[1] = 0.37;
  M.writeEvolveKept(M.CLOUD_U);
  M.writeReachInto(M.CLOUD_U, F.stack, F.count);
  M.CLOUD_U.t11.x = F.baseScale;
  for (let i = 0; i < F.layers.length && i < CLOUD_LAYER_MAX; i++) M.streakInto(F.layers[i].types, F.layers[i].shares, F.layers[i].seed, F.layers[i].turn, streaks, i * 2);
  const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
  M.writeOffsets(M.CLOUD_U, F.stack, F.count, F.drift, streaks, camV);
  T.RG.writeRecipeFrame(camV);
  const u: [string, number][] = [];
  numbersOf(M.CLOUD_U, 'u', u);
  const r: [string, number][] = [];
  numbersOf(T.RG.RECIPE_U, 'r', r);
  return { u, r };
}
/**
 * What step 3 added that such a sky reads nowhere, named and taken out of the tree's lists (each checked for what it stands for first):
 * each layer's storm rise (`u.off2[i].y`, nought: no storm layer), each type's storm mark (the curve vector's last lane: 1 for
 * cumulonimbus with Storms off, nought every other and with Storms on, its stand-in's), the storm block and the life vectors after the
 * cut's array, and with Storms on cumulonimbus's own rows of the cut (its curve, value and sheet lanes the stand-in's, towering's).
 */
function takeStep3(n: { u: [string, number][]; r: [string, number][] }, o: { u: [string, number][]; r: [string, number][] }, on: boolean): { u: [string, number][]; r: [string, number][]; ou: [string, number][]; or: [string, number][]; good: boolean } {
  let good = true;
  const A = N.RG.RQ_AT;
  const u = n.u.map(([nm, v]): [string, number] => {
    if (/^u\.off2\[\d+\]\.y$/.test(nm)) {
      if (!Object.is(v, 0)) {
        good = false;
        WHY.push(`${nm} ${v}`);
      }
      return [nm, 0.5];
    }
    return [nm, v];
  });
  const cbRow = (nm: string): boolean => new RegExp(`^r\\.(rc|tp|tr)\\[${CB}\\]\\.`).test(nm) || [A.types + CB, A.tp + CB, A.tr + CB].includes(Number(/^r\.rq\[(\d+)\]\./.exec(nm)?.[1] ?? -1));
  const mark = (nm: string): number => {
    const m = /^r\.(?:rc\[(\d+)\]|rq\[(\d+)\])\.w$/.exec(nm);
    if (!m) return -1;
    const ti = m[1] !== undefined ? Number(m[1]) : Number(m[2]) - A.types;
    return ti >= 0 && ti < CLOUD_TYPES.length ? ti : -1;
  };
  const r: [string, number][] = [];
  for (const [nm, v] of n.r) {
    if (/^r\.cb\[/.test(nm) || Number(/^r\.rq\[(\d+)\]/.exec(nm)?.[1] ?? -1) >= A.cb) continue;
    const ti = mark(nm);
    if (ti >= 0) {
      if (v !== (ti === CB && !on ? 1 : 0)) {
        good = false;
        WHY.push(`${nm} ${v}`);
      }
      r.push([nm, 0.5]);
      continue;
    }
    if (on && cbRow(nm)) continue;
    r.push([nm, v]);
  }
  // The build before's own lists with the same names taken out (its curve vectors' last lane unwritten, 0.5 as it stood).
  const or = o.r.filter(([nm]) => !(on && cbRow(nm) && mark(nm) < 0)).map(([nm, v]): [string, number] => (mark(nm) >= 0 ? [nm, 0.5] : [nm, v]));
  return { u, r, ou: o.u, or, good };
}
/** What `takeStep3` found standing for something else, in words (the check's message). */
const WHY: string[] = [];
// (Part 3's `stormLeast` and part 4's `stormWet`, a storm layer's least allowance and wetness: nought outside a storm layer, held below.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
const setIn = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
const cams: number[][] = [
  [1200.5, 650.25, -3400.5],
  [-9000.25, 3100.5, 7000.75],
  [7777.125, 9400.5, 12.5],
];
let seed = 0x41c4;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** A sky: a world, its stack (null its own start), the cut's dials a preset sets, the levels. */
interface Sky {
  name: string;
  world: string;
  stack: Record<string, unknown>[] | null;
  recipe: Record<string, number>;
  levels: number[];
}
const presetSky = (id: string, world: string): Sky => {
  const p = N.LM.LAB_RECIPE_PRESETS.find((x: Any) => x.id === id);
  const c = p.cover;
  return { name: p.label, world, stack: [{ name: p.label, types: [...p.layer.types], ...(p.layer.shares ? { shares: [...p.layer.shares] } : {}), cover: [c, c, c, c, c], base: p.layer.base, thickness: p.layer.thickness }], recipe: { ...p.recipe }, levels: [0.5, 2.5, 3.8] };
};
const SKIES: Sky[] = [
  presetSky('his-sky', 'tatooine'),
  presetSky('single', 'tatooine'),
  { name: "Tatooine's own decks", world: 'tatooine', stack: null, recipe: {}, levels: [0.5, 2.5, 3.8] },
  // A storm deck at a level long after its last stormy one: cumulonimbus alone, its cover and share only at levels 3 and 4, beside a fair
  // cumulus deck, held at level 0 (the weather field spans to about 1.2 there, where it lays nothing and bears none). (Naboo's own storm
  // deck lays cover from level 2, eased a fifth of the way at 1.2, so the field keeps it a storm layer even at level 0: part 1's record.)
  { name: 'a storm deck at level 0, its last stormy level 3', world: 'naboo', stack: [{ name: 'fair', types: ['cumulus'], cover: [0.3, 0.35, 0.45, 0.55, 0.6], base: 900, thickness: 1600 }, { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0, 0.1, 0.2]], cover: [0, 0, 0, 0.08, 0.19], base: 900, thickness: 9200 }], recipe: {}, levels: [0] },
];
/** Storms off only: Towers (a storm deck's cumulonimbus share at every level), and Naboo's and Dantooine's own decks at a stormy level. */
const OFF_SKIES: Sky[] = [presetSky('towers', 'tatooine'), { name: "Naboo's own decks", world: 'naboo', stack: null, recipe: {}, levels: [2.5, 3.8] }, { name: "Dantooine's own decks", world: 'dantooine', stack: null, recipe: {}, levels: [3] }];

function anchor(label: string, on: boolean, skies: Sky[]): void {
  const both = [N, O];
  ST.STORM_TUNE.on = on ? 1 : 0;
  const bad: string[] = [];
  let frames = 0;
  let texels = 0;
  let layers = 0;
  let good = true;
  let stormy = 0;
  const streaks = [new Float64Array(CLOUD_LAYER_MAX * 2), new Float64Array(CLOUD_LAYER_MAX * 2)];
  for (const sky of skies) {
    const keep = both.map((T) => ({ ...T.RC.RECIPE_TUNE }));
    for (const T of both) {
      T.SC.CLOUD_SCALE[0] = 1;
      setIn(T.RUN.CLOUD_IN, 1_796_500_000.5, cams[0]);
      T.RUN.CLOUD_RUN.attach({ planetId: sky.world, packId: sky.world, weights: N.WS.climateFor(sky.world, 5), groundY: GY, renderer: null });
      Object.assign(T.RC.RECIPE_TUNE, sky.recipe);
    }
    // A world's own start is the tree's (part 1 gave the worlds that thunder a storm deck, a climate change the switch does not undo): both
    // builds are handed the very same stack, so what is held is the code.
    const stack = sky.stack ?? N.RUN.CLOUD_RUN.layers.map((l: Any) => JSON.parse(JSON.stringify(l)));
    for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l: Any) => T.LY.cleanLayer(l as never, null)));
    for (const level of sky.levels) {
      for (const T of both) {
        T.RUN.CLOUD_RUN.holdLevel(level);
        T.RUN.CLOUD_RUN.holdNow();
      }
      for (const [ci, cam] of cams.entries()) {
        for (const T of both) {
          setIn(T.RUN.CLOUD_IN, 1_796_500_000.5 + 1000 * (frames + 1) + ci * 0.37, cam);
          T.RUN.CLOUD_RUN.rain.readAt = -1e12;
          T.RUN.CLOUD_RUN.frame();
        }
        frames++;
        const where = `${sky.name} level ${level} camera ${ci}`;
        // No storm layer and no storm alive in any window (with Storms on: the sky this section holds).
        if (ST.STORM_COUNT[0] > 0 || Array.from(TB.STORM_ALIVE as Float64Array).some((a) => a > 0)) stormy++;
        bad.push(...differing(runNumbers(N, on), runNumbers(O, on)).map((d) => `${where}: ${d}`));
        const t = takeStep3(writersOf(N, cam, streaks[0]), writersOf(O, cam, streaks[1]), on);
        if (!t.good) good = false;
        bad.push(...differing(t.u, t.ou).map((d) => `${where}: ${d}`));
        bad.push(...differing(t.r, t.or).map((d) => `${where}: ${d}`));
        const rn = N.RUN.CLOUD_RUN;
        const ro = O.RUN.CLOUD_RUN;
        for (let l = 0; l < rn.count; l++) {
          layers++;
          for (const ring of [0, 1]) {
            for (let k = 0; k < 12; k++) {
              const tx = (rnd() - 0.5) * 60;
              const tz = (rnd() - 0.5) * 60;
              const tN = new N.MP.TexelOut();
              const tO = new O.MP.TexelOut();
              N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
              N.MP.texelLeastInto(rn.stackF, rn.planF, l, ring, tx, tz, tN);
              N.MP.profileTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
              O.MP.evalTexel(ro.stackF, ro.typesF, ro.planF, ro.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
              O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
              bad.push(...differing(texelNumbers(tN), texelNumbers(tO)).map((d) => `${where} layer ${l} ring ${ring}: ${d}`));
              // The third slice as the map writes it (the cover the larger of its own and a storm's least, the wetness of its own and a storm's).
              if (!(Object.is(tN.stormLeast, 0) && Object.is(tN.stormWet, 0) && Object.is(Math.max(tN.wetPlace, tN.stormWet), tO.wetPlace))) bad.push(`${where} layer ${l} ring ${ring}: the third slice`);
              texels++;
            }
          }
        }
      }
    }
    for (const [i, T] of both.entries()) {
      Object.assign(T.RC.RECIPE_TUNE, keep[i]);
      T.RUN.CLOUD_RUN.detach();
    }
  }
  console.log(`info ${label}: ${frames} frames, ${layers} layer frames, ${texels} texels over ${skies.map((s) => s.name).join('; ')}`);
  ok(good, `${label}: what step 3 added and such a sky reads nowhere stands for what it stands for (each layer's storm rise nought, each type's storm mark)${WHY.length ? `: ${WHY.slice(0, 4).join('; ')}` : ''}`);
  if (on) ok(stormy === 0, `${label}: no storm layer and no storm alive in any window in these skies (${frames} frames)`);
  ok(frames > 10 && texels > 500 && bad.length === 0, `${label}: every layer is ${BASE}'s to the bit: the run's frame, every uniform of the march and of the cut, every channel of the twin's texels in both rings and the third slice's cover and wetness, and the rain at the camera (${frames} frames, ${texels} texels; differing: ${bad.slice(0, 4).join('; ') || 'none'})`);
}

anchor('Storms off', false, [...SKIES, ...OFF_SKIES]);
anchor('Storms on, no cumulonimbus at any level the field spans and no storm alive', true, SKIES);
ST.STORM_TUNE.on = 1;

console.log(`\n${checks} checks passed`);
