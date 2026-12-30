// A kept picture of the clouds (`src/sky/clouds/cloudKeptGpu.ts`, and the march's program for it, `marchGraph`'s `kept`). Every check runs the
// game's own code:
//
//   1. a dot's way and the dot a way lies in are each other's turned round, for a ring and for a dome, at every bearing a picture is turned to
//   2. a distance along a look is met where it lies: along the ground for a ring's borders, straight for where a cloud stands, from the picture's
//      own place and from one beside it; a cloud whose distance is known is found in its own dot from wherever it is looked at
//   3. the depth kept of an even slab of cloud is half that slab's own, and nothing of a cloud with no depth
//   4. the longest walk a ring asks for has the steps it needs, and the steps, even or growing, fill their stretch of cloud and are as long as said
//   5. the program, with no card: how dense the air is and how it is lit are, to the letter, the functions the sky's own march has; the scene is
//      not in it; it fits the card with and without a big storm's field; neither it nor the march past a distance is in any program the game
//      draws; built twice it is the same
//
// Run: node tools/swg/tests/cloudKept.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const load = async (p: string): Promise<Any> => await import(pathToFileURL(join(ROOT, 'src', p)).href);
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

const K = await load('sky/clouds/cloudKeptGpu.ts');
const O = K.KEPT_NUM;
let seed = 7;
const rnd = (a: number, b: number): number => {
  seed = (seed * 48271) % 2147483647;
  return a + ((b - a) * seed) / 2147483647;
};
const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- 1. dots and ways
{
  let ring = 0;
  let dome = 0;
  let unit = 0;
  for (let i = 0; i < 4000; i++) {
    const mid = rnd(-7, 7);
    const u = rnd(-3, 3);
    const v = rnd(-0.1, 1.2);
    const w = K.keptRingWayOf(O, mid + u, v, { x: 0, y: 0, z: 0 });
    unit = Math.max(unit, Math.abs(w.x * w.x + w.y * w.y + w.z * w.z - 1));
    const far = rnd(1, 90000);
    const d = K.keptRingDotOf(O, w.x * far, w.y * far, w.z * far, mid, { u: 0, v: 0 });
    ring = Math.max(ring, Math.abs(turn(d.u - u)), Math.abs(d.v - v));
    const a = rnd(-1, 1);
    const b = rnd(-1, 1);
    const q = K.keptDomeWayOf(O, a, b, mid, { x: 0, y: 0, z: 0 });
    unit = Math.max(unit, Math.abs(q.x * q.x + q.y * q.y + q.z * q.z - 1));
    const e = K.keptDomeDotOf(O, q.x * far, q.y * far, q.z * far, mid, { u: 0, v: 0 });
    dome = Math.max(dome, Math.abs(e.u - a), Math.abs(e.v - b));
  }
  ok(unit < 1e-12 && ring < 1e-9 && dome < 1e-9, `4000 looks: a dot's way leads back to that dot, in a ring (within ${ring.toExponential(1)}) and in a dome (${dome.toExponential(1)}), and every way is one long`);
  const up = K.keptDomeWayOf(O, 0, 0, 1, { x: 0, y: 0, z: 0 });
  const east = K.keptRingWayOf(O, Math.PI / 2, 0, { x: 0, y: 0, z: 0 });
  ok(up.y === 1 && Math.abs(east.x - 1) < 1e-12, "the dome's middle is straight up, and a quarter turn from +z is +x");
}

// ---------------------------------------------------------------- 2. where a distance is met
{
  let flat = 0;
  let straight = 0;
  let found = 0;
  for (let i = 0; i < 4000; i++) {
    const e = [rnd(-900, 900), rnd(-400, 400), rnd(-900, 900)];
    const w = K.keptRingWayOf(O, rnd(-3, 3), rnd(0.02, 1.2), { x: 0, y: 0, z: 0 });
    const r = rnd(12000, 80000);
    const t = K.keptMeetOf(O, e[0], e[1], e[2], w.x, w.y, w.z, r, 0);
    flat = Math.max(flat, Math.abs(Math.sqrt((e[0] + w.x * t) ** 2 + (e[2] + w.z * t) ** 2) - r));
    const s = K.keptMeetOf(O, e[0], e[1], e[2], w.x, w.y, w.z, r, 1);
    straight = Math.max(straight, Math.abs(Math.sqrt((e[0] + w.x * s) ** 2 + (e[1] + w.y * s) ** 2 + (e[2] + w.z * s) ** 2) - r));
    // A cloud seen in the picture along `w`, `r` off, looked at from `e` beside the picture's place: the look at it, met at the distance kept, leads to its dot.
    const d = [w.x * r - e[0], w.y * r - e[1], w.z * r - e[2]];
    const n = Math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
    const m = K.keptMeetOf(O, e[0], e[1], e[2], d[0] / n, d[1] / n, d[2] / n, r, 1);
    const at = K.keptRingDotOf(O, e[0] + (d[0] / n) * m, e[1] + (d[1] / n) * m, e[2] + (d[2] / n) * m, 0, { u: 0, v: 0 });
    const own = K.keptRingDotOf(O, w.x, w.y, w.z, 0, { u: 0, v: 0 });
    found = Math.max(found, Math.abs(turn(at.u - own.u)), Math.abs(at.v - own.v));
  }
  ok(flat < 1e-6 && straight < 1e-6, `a distance is met where it lies, along the ground (within ${flat.toExponential(1)} m) and straight (${straight.toExponential(1)} m), from the picture's place and up to 1,300 m beside it`);
  ok(found < 1e-9, `a cloud whose distance is kept is read in its own dot from beside the picture's place (within ${found.toExponential(1)} of a turn's radian)`);
  ok(K.keptMeetOf(O, 0, 0, 0, 0, 0, 1, 5000, 0) === 5000 && K.keptMeetOf(O, 0, 0, 0, 0, 0, 1, 0, 0) === 0, 'from its own place a distance is that distance, and nought is nought');
  ok(K.keptMeetOf(O, 20000, 0, 0, 0, 0, 1, 5000, 0) === 0, 'a look that never comes that near takes the nearest it gets, never a number that is not one');
}

// ---------------------------------------------------------------- 3. the depth
{
  let worst = 0;
  for (const [mid, deep] of [
    [20, 3],
    [60, 1],
    [13, 0.4],
  ]) {
    let s = 0;
    let q = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const x = mid - deep / 2 + (deep * (i + 0.5)) / n;
      s += x / n;
      q += (x * x) / n;
    }
    worst = Math.max(worst, Math.abs(K.keptHalfDepthOf(O, q, s) / (deep / 2) - 1));
  }
  ok(worst < 1e-5 && K.keptHalfDepthOf(O, 400, 20) === 0 && K.keptHalfDepthOf(O, 399.9, 20) === 0, 'half the depth kept is half the slab of cloud it is of, nothing for a cloud with none, and a sum rounded under nought is nought');
}

// ---------------------------------------------------------------- 4. the steps
{
  // The longest looks: a ring's stretch along the ground, over the least part of a look that runs along it at the top of its rows.
  const rows: [number, number, number, number][] = [
    [12000, 18500, 40, 22.6],
    [18500, 24500, 40, 15.1],
    [24500, 80000, 90, 10.7],
  ];
  const most = Math.max(...rows.map(([from, to, step, up]) => (to - from) / Math.cos((up * Math.PI) / 180) / step));
  // The four lines a dot is walked along, a step in turn: a step's own line holds its place all the way out, and a shred over a share of the dot hides that share of it.
  const lines = Array.from({ length: K.KEPT_STEPS_MOST }, (_, k) => K.keptLineOf(O, k, { u: 0, v: 0 }));
  const own = lines.slice(0, K.KEPT_LINES);
  const same = Math.max(...lines.map((l, k) => Math.abs(l.u - own[k % K.KEPT_LINES].u) + Math.abs(l.v - own[k % K.KEPT_LINES].v)));
  const quarters = (v: number[]): string => v.map((x) => ((x + 0.5) * 8 - 1) / 2).sort().join();
  ok(same < 1e-12 && quarters(own.map((l) => l.u)) === '0,1,2,3' && quarters(own.map((l) => l.v)) === '0,1,2,3', 'a dot is walked along four lines, each at one place in it all the way out, no two in one column or one row');
  let wide = 0;
  for (const lay of [80, 300, 2000]) for (const part of own.map((_, k) => own.filter((l) => l.u <= own[k].u))) {
    // (A dense shred over those lines and no other, `lay` metres deep, met by steps of 90 m: summed as the march sums them, each line for itself.)
    let through = [1, 1, 1, 1];
    for (let k = 0; k < 64; k++) through = [...through.slice(1), through[0] * Math.exp(-(k * 90 < lay && part.includes(own[k % K.KEPT_LINES]) ? 0.05 : 0) * 90 * K.KEPT_LINES)];
    wide = Math.max(wide, 1 - (through[0] + through[1] + through[2] + through[3]) / 4 - part.length / 4);
  }
  ok(wide < 1e-9, 'and a thick shred over a quarter, a half or three quarters of a dot hides no more than that of it, however deep it is');
  ok(most <= K.KEPT_STEPS_MOST, `the longest walk of the three rings takes ${Math.ceil(most)} steps, within the ${K.KEPT_STEPS_MOST} the loop holds`);
  // Walked out step by step, even and growing: the stretch filled to its end, no step longer than its number at its own distance, and every growing one the same share of the way.
  const walk = (inBand: number, enter: number, from: number, step: number, grow: number): { n: number; end: number; over: number; share: number } => {
    const s = K.keptStepsOf(O, inBand, enter, from, step, grow, { n: 0, by: 0, enter: 0 });
    let walked = 0;
    let over = 0;
    let least = Infinity;
    let mostShare = 0;
    for (let i = 0; i < s.n; i++) {
      const len = K.keptStepOf(O, inBand / s.n, s.by, s.enter, walked, grow);
      over = Math.max(over, len / (grow > 0 ? (step * (enter + walked)) / from : step));
      least = Math.min(least, len / (s.enter + walked));
      mostShare = Math.max(mostShare, len / (s.enter + walked));
      walked += len;
    }
    return { n: s.n, end: walked / inBand, over, share: mostShare / least };
  };
  let end = 0;
  let over = 0;
  let share = 0;
  for (let i = 0; i < 2000; i++) {
    const from = rnd(12000, 26000);
    const enter = from + rnd(0, 20000);
    const inBand = rnd(200, 45000);
    const step = rnd(60, 120);
    for (const grow of [0, 1]) {
      const w = walk(inBand, enter, from, step, grow);
      end = Math.max(end, Math.abs(w.end - 1));
      over = Math.max(over, w.over);
      if (grow === 1) share = Math.max(share, w.share - 1);
    }
  }
  const even = walk(55500, 24500, 24500, 90, 0).n;
  const grown = walk(55500, 24500, 24500, 90, 1).n;
  ok(end < 1e-9 && over < 1.01 && share < 1e-9 && walk(0, 24500, 24500, 90, 1).n === 1, 'even or growing, the steps fill their stretch of cloud to its end, none longer than its number by over a hundredth, and a growing one is the same share of the way all the way out');
  ok(even === 617 && grown === 323, `from 24.5 to 80 km a step of 90 m that grows with the distance is taken ${grown} times, one that does not ${even} times`);
}

// ---------------------------------------------------------------- 5. the program
{
  const stand = {
    isWebGPURenderer: true,
    reversedDepthBuffer: true,
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
    compute() {},
    compileAsync: () => Promise.resolve(),
    compileComputeAsync: () => Promise.resolve(),
    copyTextureToTexture() {},
  };
  const M = await load('sky/clouds/cloudMarch.ts');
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
  const field = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  const sources = { depth: new THREE.DepthTexture(64, 36, THREE.FloatType), see: new THREE.Texture(), reversed: true, noise: cloudNoise(stand), face: new CloudMapGpu().face, recipe: recipeNoise(stand), bake: BAKE_PICTURES, hero: field };
  const text = (v: Any): string => fragmentOf(M.marchGraph(M.CLOUD_U, sources, M.LIGHT_READS_ALL, v).mesh, { into: target });
  // A program's functions of the game's own by name, each number three gave a uniform or a variable put aside (they are numbered along the whole program).
  const functions = (t: string): Map<string, string> => new Map([...t.matchAll(/^fn (swg\w+)\s*\([\s\S]*?^\}/gm)].map((m) => [m[1], m[0].replace(/\b(nodeUniform|nodeVar|nodeVarying|nodeConst)\d+/g, '$1')]));
  for (const [name, extra] of [
    ['', {}],
    [", with a big storm's field", { hero: true }],
  ] as [string, Any][]) {
    // (The sky's own with every cloud walked: with a border it goes through no layer the walk has none of, `cloudBorder.test.ts`.)
    const sky = text({ ...M.bakeVariantOf(3), ...extra, whole: true });
    const kept = text({ ...M.bakeVariantOf(3), ...extra, kept: true });
    const a = functions(sky);
    const b = functions(kept);
    const cloud = [...a.keys()].filter((k) => /^swgCloud/.test(k));
    // What a layer reaches is measured from the picture's own place and not from the eye's (`reachFar`): that one place apart, and it in each of them.
    const fromEye = /length\( p \)/g;
    const fromPlace = /length\( \( p - render\.nodeUniform\.xyz \) \)/g;
    const apart = cloud.filter((k) => (a.get(k)!.match(fromEye) ?? []).length !== 1 || (b.get(k)!.match(fromPlace) ?? []).length !== 1 || a.get(k) !== b.get(k)!.replace(fromPlace, 'length( p )'));
    ok(cloud.length >= 2 && cloud.includes('swgCloudDensity') && apart.length === 0, `the picture's program${name}: ${cloud.length} functions of the clouds (${cloud.join(', ')}), each the sky's own march's to the letter, but that a layer's reach is measured from the picture's own place`);
    const had = picturesOf(sky).length;
    const has = picturesOf(kept).length;
    ok(has <= had && has <= 16 && /texture_depth/.test(sky) && !/texture_depth/.test(kept), `it reads ${has} pictures of the 16 a card gives, no more than the march's ${had}, and the scene's depth is not among them`);
    const buffers = (kept.match(/var<uniform>/g) ?? []).length;
    ok(buffers <= 12, `and ${buffers} buffers of numbers of the card's 12`);
    ok(!sky.includes('swgKept') && !sky.includes('PastFrom') && kept.includes('swgKeptFrom'), "nothing of it, nor of the march past a distance, is in the sky's own program");
  }
  const g = M.marchGraph(M.CLOUD_U, sources, M.LIGHT_READS_ALL, { ...M.bakeVariantOf(3), kept: true });
  ok(fragmentOf(g.mesh, { into: target }) === fragmentOf(g.mesh, { into: target }), 'built a second time it is the same program');
  ok(text({ ...M.bakeVariantOf(3), past: true }).includes('swgCloudPastFrom'), 'the march past a distance is a program of its own');
  for (const v of [{ kept: true }, { past: true }]) assert.throws(() => M.marchGraph(M.CLOUD_U, sources, M.LIGHT_READS_ALL, { ...M.bakeVariantOf(3), ...v, jump: true }), /no jump/);
  ok(true, 'neither is made with the jump over empty air, whose bound is for looks from the lens');
}

console.log(`${checks} checks passed`);
