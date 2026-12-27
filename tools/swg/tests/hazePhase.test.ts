// Which way the haze sends its light (`src/sky/air/hazePhase.ts`), the game's own code under node:
//   1. the measured shape: over the sphere it sums to one and its mean cosine is the haze's own number, for every world as the game
//      opens with it (its saved air's or its own) and over the whole of the slider; never under nought, and each lobe has its share;
//   2. it is nearer to haze that has been measured than the first shape is (points of NASA's sun photometers, written below);
//   3. "As today" is today's to the bit, both ways of asking: the twin beside its own text before the switch, and the card's lines beside
//      theirs, built by three and run;
//   4. the switch at one: the card's lines and the twin's give the measured shape, and the frame's sums (its terms written in) the very
//      sums the long way round gives; the sky's light on the land, 28 looks' sum, stays by the true one as the sun climbs; the haze's
//      compute holds the twin's light with either shape;
//   5. moved, the switch is taken in the next frames with nothing else moving, the record is not touched and no program is another's;
//   6. a frame of the sums with the switch on makes nothing, in twelve fresh processes.
//   node tools/swg/tests/hazePhase.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { atBase, stoodAt } from './atBase.ts';
import { HAZE_AT, HAZE_LIGHT, HAZE_SHAPE, hazeLobesInto, hazePhaseOf } from '../../../src/sky/air/hazePhase.ts';
import { AIR_WORLDS, F, airWorldOf, setHazeGlow, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import * as TWIN from '../../../src/sky/air/airTwin.ts';
import { LIGHT_NUM } from '../../../src/sky/clouds/cloudLight.ts';
import { gameAirOf } from '../../../src/sky/look/bodiesFile.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { AirTwin, DEPTH_FLOATS, IN, PSI_FLOATS, SUM_SLICES, TWIN_STEPS, buildDepthTable, buildPsiTable, miePhase } = TWIN;
/** The commit the switch was built on. */
const BEFORE = '4b199697';
const RAD = Math.PI / 180;

/** A twin over a world's air, its sun at a height (degrees). */
function twinOf(M: typeof TWIN, world: string, up: number): InstanceType<typeof AirTwin> {
  const rec = worldRecord(world);
  setVisibility(rec, 25);
  const depth = new Float64Array(DEPTH_FLOATS);
  buildDepthTable(rec, depth);
  const psi = new Float64Array(PSI_FLOATS);
  buildPsiTable(rec, depth, psi);
  const t = new M.AirTwin();
  t.useDepth(depth);
  t.useRecord(rec, psi);
  t.sunTop.set([2.4, 2.3, 2.1]);
  t.moonTop.fill(5e-6);
  sunAt(t, up);
  return t;
}
function sunAt(t: InstanceType<typeof AirTwin>, up: number): void {
  t.inp[IN.sx] = Math.cos(up * RAD) * 0.8;
  t.inp[IN.sy] = Math.sin(up * RAD);
  t.inp[IN.sz] = Math.cos(up * RAD) * 0.6;
  t.inp[IN.heightKm] = 0.05;
}

if (process.argv.includes('--alloc')) {
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const gc = (globalThis as unknown as { gc: (o?: unknown) => void }).gc;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  const t = twinOf(TWIN, 'endor', 30);
  HAZE_LIGHT.measured = 1;
  const walk = { k: 0, e: 0.5 };
  const step = (): void => {
    walk.k = (walk.k + 1) % 1000;
    walk.e = -0.6 + walk.k * 0.0016;
    const cs = Math.cos(walk.e);
    const sn = Math.sin(walk.e);
    const inp = t.inp;
    inp[IN.sx] = cs;
    inp[IN.sy] = sn;
    inp[IN.mx] = -cs;
    inp[IN.my] = -sn;
    // The switch thrown now and then, as the panel throws it.
    if (walk.k % 50 === 0) HAZE_LIGHT.measured = 1 - HAZE_LIGHT.measured;
    t.frame();
  };
  for (let k = 0; k < 10; k++) {
    for (let i = 0; i < 300; i++) step();
    await turn();
  }
  let best = Number.NaN;
  let clean = 0;
  for (let tries = 0; tries < 12 && clean < 3; tries++) {
    for (let i = 0; i < 1600; i++) step();
    gc({ type: 'minor' });
    await turn();
    await turn();
    const c0 = collections;
    const b = young();
    for (let i = 0; i < 8000; i++) step();
    const a = young();
    await turn();
    await turn();
    if (collections === c0) {
      const per = (a - b) / 8000;
      best = clean === 0 ? per : Math.min(best, per);
      clean++;
    }
  }
  console.log(JSON.stringify({ frame: clean === 0 ? 'no clean window' : best }));
  process.exit(0);
}

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const lobes = new Float64Array(4);
/** The measured shape for a mean cosine. */
const shapeOf = (m: number): ((c: number) => number) => {
  hazeLobesInto([m], 0, lobes);
  const [share, narrow, wide] = lobes;
  return (c) => hazePhaseOf(LIGHT_NUM, share, narrow, wide, c);
};
/** A shape's sum over the sphere, its mean cosine and its least, by Simpson's rule over the angle. */
const sumsOf = (p: (c: number) => number, n = 40000): { sum: number; mean: number; least: number } => {
  let s = 0;
  let m = 0;
  let least = Infinity;
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * i) / n;
    const c = Math.cos(a);
    const v = p(c);
    const k = (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.sin(a) * v;
    s += k;
    m += k * c;
    least = Math.min(least, v);
  }
  const f = (2 * Math.PI * Math.PI) / n / 3;
  return { sum: s * f, mean: m * f, least };
};

// ---------------------------------------------------------------- 1. the sum and the mean
{
  const file = JSON.parse(readFileSync(new URL('../../../public/sky/bodies.json', import.meta.url), 'utf8')) as { air?: Record<string, Any> };
  const ids = [...new Set([...Object.keys(AIR_WORLDS), 'a world with no air of its own', ...Object.keys(file.air ?? {})])];
  let sum = 0;
  let mean = 0;
  let least = Infinity;
  const asked = new Set<number>();
  for (const id of ids) {
    const m = gameAirOf(file.air?.[id]).dials.glow ?? airWorldOf(id).mieG;
    const q = sumsOf(shapeOf(m));
    asked.add(m);
    sum = Math.max(sum, Math.abs(q.sum - 1));
    mean = Math.max(mean, Math.abs(q.mean - m));
    least = Math.min(least, q.least);
  }
  ok(ids.length > Object.keys(AIR_WORLDS).length && sum < 1e-10 && mean < 1e-10 && least > 0, `every world's haze (${ids.length} skies, asking ${[...asked].sort().join(', ')}): the measured shape sums to one over the sphere (within ${sum.toExponential(1)}) and its mean cosine is the world's own number (within ${mean.toExponential(1)})`);
  sum = mean = 0;
  let lo = 1;
  let hi = 0;
  for (let i = 1; i <= 95; i++) {
    const q = sumsOf(shapeOf(i / 100), 20000);
    lo = Math.min(lo, lobes[HAZE_AT.share]);
    hi = Math.max(hi, lobes[HAZE_AT.share]);
    sum = Math.max(sum, Math.abs(q.sum - 1));
    mean = Math.max(mean, Math.abs(q.mean - i / 100));
    least = Math.min(least, q.least);
  }
  ok(sum < 1e-8 && mean < 1e-8 && least > 0 && lo > 0 && hi < 1, `and over the whole of the slider, 0.01 to 0.95 (within ${sum.toExponential(1)} and ${mean.toExponential(1)}), the wide lobe's share between ${lo.toFixed(2)} and ${hi.toFixed(2)}`);
  const flat = sumsOf(shapeOf(0));
  ok(Math.abs(flat.sum - 1) < 1e-10 && Math.abs(flat.mean) < 1e-3, 'at nought it leans no way at all');
}

// ---------------------------------------------------------------- 2. nearer to measured haze
{
  // The mean of 36 days' answers whose balance lies between 0.76 and 0.80 (AERONET version 3 level 2.0, almucantar, 440 and 675 nm; their
  // own mean 0.783), per steradian.
  const seen: [number, number][] = [[4, 3.8], [6, 2.1], [11, 1.1], [15, 0.76], [20, 0.52], [30, 0.257], [45, 0.095], [60, 0.041], [90, 0.013], [120, 0.007], [180, 0.013]];
  const off = (p: (c: number) => number): number => Math.sqrt(seen.reduce((s, [d, v]) => s + Math.log(p(Math.cos(d * RAD)) / v) ** 2, 0) / seen.length);
  const now = off(shapeOf(0.783));
  const first = off((c) => miePhase(c, 0.783));
  ok(now < first * 0.7 && now < 0.27, `beside haze as it was measured the shape is off by ${now.toFixed(2)} (in the logarithm, over eleven angles), the first by ${first.toFixed(2)}`);
  const side = (m: number): number => shapeOf(m)(0) / miePhase(0, m);
  ok([0.7, 0.75, 0.8].every((m) => side(m) > 1.4 && side(m) < 1.5), `it sends ${[0.7, 0.75, 0.8].map((m) => side(m).toFixed(2)).join(', ')} times the light to the side at the worlds' three numbers`);
}

// ---------------------------------------------------------------- 3 and 4. today's to the bit, and the measured shape, both ways of asking
const old = await atBase<typeof TWIN>('src/sky/air/airTwin.ts', BEFORE);
const answers = (t: InstanceType<typeof AirTwin>): number[] => {
  t.sumNow();
  return [...t.out.skyUp, ...t.out.horizon, ...t.out.zenith];
};
{
  if (old === null) console.log('note: git cannot hand over the twin before the switch; its comparison is left out');
  else {
    let same = true;
    const far = new Float64Array(3);
    const was = new Float64Array(3);
    for (const world of ['endor', 'tatooine', 'mustafar', 'dathomir'])
      for (const up of [4, 60]) {
        const a = twinOf(TWIN, world, up);
        const b = twinOf(old, world, up);
        a.frame();
        b.frame();
        if (JSON.stringify(answers(a)) !== JSON.stringify(answers(b))) same = false;
        for (const [x, y, z] of [[1, 0.01, 0], [0.6, 0.8, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8]]) {
          a.radianceIn(x, y, z, 0.05, 24, far);
          b.radianceIn(x, y, z, 0.05, 24, was);
          if (JSON.stringify([...far]) !== JSON.stringify([...was])) same = false;
        }
      }
    ok(HAZE_LIGHT.measured === 0 && same, 'as it starts, the twin\'s light on the ground, at the horizon, overhead and any way asked is what it was before the switch, to the bit (four worlds, a low sun and a high one)');
  }
  HAZE_LIGHT.measured = 1;
  let most = 0;
  let moved = Infinity;
  for (const world of ['endor', 'tatooine', 'dathomir']) {
    const t = twinOf(TWIN, world, 30);
    t.frame();
    const said = answers(t);
    const far = new Float64Array(3);
    t.radianceIn(0, 1, 0, 0.05, TWIN_STEPS.view, far);
    for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs(said[6 + k] / far[k] - 1));
    HAZE_LIGHT.measured = 0;
    t.frame();
    const first = answers(t);
    HAZE_LIGHT.measured = 1;
    moved = Math.min(moved, Math.abs(said[6] / first[6] - 1));
  }
  ok(most < 1e-12 && moved > 0.02, `with the switch at one the frame's sums, the shape written into them, give the sky the shape itself gives (within ${most.toExponential(1)}), and it is another sky (${(moved * 100).toFixed(0)}% at least overhead)`);
  // The sky's light on the land is a sum of 28 looks: no look may stare into the ring and stand for the sky all round it, whatever the sun's height.
  {
    const S = HAZE_SHAPE as { soft: number };
    const kept = S.soft;
    const suns = [4, 10, 19, 30, 43, 55, 68, 80];
    const far = new Float64Array(3);
    /** The least and the most of the frame's sum over the same summed finely (a look every degree and a half up and three round), over the suns. */
    const swing = (world: string, soft: number, shape: number): [number, number] => {
      let least = Infinity;
      let mostUp = 0;
      for (const up of suns) {
        HAZE_LIGHT.measured = shape;
        S.soft = soft;
        const t = twinOf(TWIN, world, up);
        t.frame();
        t.sumNow();
        S.soft = kept;
        let sum = 0;
        for (let e = 0; e < 60; e++)
          for (let a = 0; a <= 60; a++) {
            const el = (e + 0.5) * 1.5 * RAD;
            const round = a * 3 * RAD;
            t.radianceIn(Math.cos(el) * Math.cos(round), Math.sin(el), Math.cos(el) * Math.sin(round), 0.05, TWIN_STEPS.hemi, far);
            sum += far[1] * Math.sin(el) * Math.cos(el) * 1.5 * RAD * 3 * RAD * 2 * (a === 0 || a === 60 ? 0.5 : 1);
          }
        least = Math.min(least, t.out.skyUp[1] / sum);
        mostUp = Math.max(mostUp, t.out.skyUp[1] / sum);
      }
      return [least, mostUp];
    };
    const say = (v: [number, number]): string => `${v[0].toFixed(2)} to ${v[1].toFixed(2)}`;
    const now = ['endor', 'tatooine'].map((w) => swing(w, kept, 1));
    const today = swing('endor', kept, 0);
    const raw = swing('endor', 1, 1);
    HAZE_LIGHT.measured = 1;
    ok(now.every((v) => v[0] > 0.92 && v[1] < 1.06) && raw[1] > 1.3, `the sky's light on the land stays by the true sum as the sun climbs (${now.map(say).join(' and ')} of it on two worlds; the first shape ${say(today)}; the ring left as narrow as it is drawn would swing ${say(raw)})`);
  }
  // Half way is half way.
  HAZE_LIGHT.measured = 0.5;
  const t = twinOf(TWIN, 'endor', 30);
  t.frame();
  const half = answers(t);
  HAZE_LIGHT.measured = 1;
  t.frame();
  const whole = answers(t);
  HAZE_LIGHT.measured = 0;
  t.frame();
  const none = answers(t);
  ok(half.every((v, i) => Math.abs(v - (whole[i] + none[i]) / 2) < 1e-12), 'and at a half it is the mean of the two');
}

const SRC = readFileSync(new URL('../../../src/sky/air/airTables.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
{
  const { fragmentOf } = await import('./wgslBuild.ts');
  const { programOf } = await import('./wgslRun.ts');
  const { chainMaterial, chainMesh } = (await import(new URL('../../../src/core/gpu/gpuChain.ts', import.meta.url).href)) as Any;
  const { Fn, float, max, select, sqrt, uniform, vec4 } = TSL as Any;
  const at = uniform(new THREE.Vector4()).setName('hazeAsk');
  const four = uniform(new THREE.Vector4()).setName('hazeFour');
  /** The card's `miePhase` out of a source's own lines, built by three and run: its answer at the cosine `c` for the haze's `g`. */
  const cardOf = (src: string): { wgsl: string; phase(c: number, g: number): number } => {
    const a = src.includes('  const hazeOps = {') ? src.indexOf('  const hazeOps = {') : src.indexOf('  const miePhase = (c: Any): Any => {');
    const body = stripTypeScriptTypes(src.slice(a, src.indexOf('\n  };\n', src.indexOf('  const miePhase = (c: Any): Any => {')) + 5));
    const make = new Function('float', 'max', 'select', 'sqrt', 'PI', 'mieG', 'live', 'U', 'hazePhaseOf', `${body}\nreturn miePhase;`);
    const m = chainMaterial('the haze phase read');
    m.fragmentNode = Fn(() => vec4(float(make(float, max, select, sqrt, Math.PI, at.y, () => four, {}, hazePhaseOf)(at.x)).toVar('phaseSaid'), 0, 0, 1))();
    const wgsl = fragmentOf(chainMesh(m));
    const run = programOf(wgsl, wgsl.includes('hazeFour') ? ['hazeAsk', 'hazeFour'] : ['hazeAsk'], {} as Any, 'phaseSaid');
    return {
      wgsl,
      phase(c, g) {
        hazeLobesInto([g], 0, lobes);
        return run({ hazeAsk: new THREE.Vector4(c, g, 0, 0), hazeFour: new THREE.Vector4(lobes[HAZE_AT.share], lobes[HAZE_AT.narrow], lobes[HAZE_AT.wide], lobes[HAZE_AT.on]) });
      },
    };
  };
  const card = cardOf(SRC);
  const before = stoodAt('src/sky/air/airTables.ts', BEFORE);
  const was = before === null ? null : cardOf(before);
  const looks: [number, number][] = [];
  for (const g of [0, 0.4, 0.7, 0.75, 0.8, 0.95]) for (let d = 0; d <= 180; d += 1.5) looks.push([Math.cos(d * RAD), g]);
  HAZE_LIGHT.measured = 0;
  ok(was === null || looks.every(([c, g]) => card.phase(c, g) === was.phase(c, g)), `the card's lines, built and run, answer what they did before the switch, to the bit (${looks.length} looks)`);
  const head = /if \( ?\(? ?[\w.]*hazeFour\.w > 0(?:\.0)? ?\)? ?\) \{/.exec(card.wgsl);
  const open = head === null ? -1 : card.wgsl.indexOf('{', head.index);
  const shut = card.wgsl.indexOf('} else {', open);
  const outside = card.wgsl.slice(0, open) + card.wgsl.slice(shut);
  const lines = outside.slice(outside.indexOf('fn main'));
  ok(open > 0 && shut > open && /hazeFour\.[xyz]/.test(card.wgsl.slice(open, shut)) && !/hazeFour\.[xyz]/.test(lines), 'and the measured shape stands under the switch alone: at nought it is not worked');
  HAZE_LIGHT.measured = 1;
  let most = 0;
  for (const [c, g] of looks) most = Math.max(most, Math.abs(card.phase(c, g) / shapeOf(g)(c) - 1));
  ok(most < 1e-6, `with the switch at one they answer the measured shape (within ${most.toExponential(1)}, the constants' own places in the card's text)`);
}

// The haze's compute whole beside the twin, near the sun and off it, with either shape.
{
  const { HazeRun } = await import('./hazeShadeCases.ts');
  const off: Record<number, number> = {};
  const light: Record<number, number[]> = { 0: [], 1: [] };
  for (const on of [0, 1]) {
    HAZE_LIGHT.measured = on;
    off[on] = 0;
    const rec = worldRecord('endor') as unknown as Float64Array;
    setVisibility(rec as never, 25);
    const depth = new Float64Array(DEPTH_FLOATS);
    buildDepthTable(rec as never, depth);
    const psi = new Float64Array(PSI_FLOATS);
    buildPsiTable(rec as never, depth, psi);
    for (const [up, round] of [[8, 278], [25, 200], [30, 110]] as const) {
      const run = new HazeRun(SRC, { world: 'endor', km: 25, up: 60, sun: [25, 200], look: [up, round] }, [16, 9, 64]);
      const d = run.way(8, 4);
      const lights = new TWIN.AirLights();
      lights.count = 1;
      lights.dir.set([Math.cos(25 * RAD) * Math.cos(200 * RAD), Math.sin(25 * RAD), Math.cos(25 * RAD) * Math.sin(200 * RAD)]);
      lights.top.set([1.4, 1.35, 1.3]);
      lights.live[0] = 1;
      const want = new Float64Array(3);
      TWIN.viewRadiance(rec as never, depth, psi, rec[F.bottom] + 0.06, d.x, d.y, d.z, lights, 2000, 24, want, 0, null, null, true);
      const got = run.column(8, 4, () => ({ cloud: 1, land: 1, land2: 1 })).slices.at(-1)!;
      for (let k = 0; k < 3; k++) off[on] = Math.max(off[on], Math.abs(got[k] / want[k] - 1));
      light[on].push(want[1]);
    }
  }
  HAZE_LIGHT.measured = 0;
  ok(off[1] < 0.03 && off[1] < off[0] * 1.5 + 0.005, `the haze's compute holds the light the twin finds along the same ways: within ${(off[0] * 100).toFixed(1)}% as today, ${(off[1] * 100).toFixed(1)}% as measured (${light[1].map((v, i) => (v / light[0][i]).toFixed(2)).join(', ')} times today's light at the three)`);
}

// ---------------------------------------------------------------- 5. moved in play
{
  const t = twinOf(TWIN, 'endor', 30);
  for (let i = 0; i < 20; i++) t.frame();
  const sums = t.out.sums;
  const rec = JSON.stringify([...t.record]);
  const { version } = t;
  const sky = t.out.skyUp[1];
  HAZE_LIGHT.measured = 1;
  for (let i = 0; i < SUM_SLICES; i++) t.frame();
  ok(sums === 1 && t.out.sums === 2 && t.out.skyUp[1] !== sky, `with the sun, the camera and the air still, the switch thrown is in the light on the ground ${SUM_SLICES} frames after`);
  for (let i = 0; i < 20; i++) t.frame();
  ok(t.out.sums === 2 && JSON.stringify([...t.record]) === rec && t.version === version, 'once: then the sums rest again, and the air\'s record was never touched, so no slow table is made again and no fit is asked');
  HAZE_LIGHT.measured = 0;
  for (let i = 0; i < SUM_SLICES; i++) t.frame();
  ok(t.out.skyUp[1] === sky, 'and thrown back, the light is the first to the bit');
  ok(SRC.includes('hazeLobesInto(this.built, F.mieG, hl);') && SRC.includes('this.uHazeLobes.w = hl[HAZE_AT.on];') && (SRC.match(/HAZE_LIGHT/g) ?? []).length === 0 && SRC.includes('const hazeLobes = live(U.hazeLobes);'), 'the tables read it as a number written each frame, never as a graph chosen');
  const glow = worldRecord('endor');
  setHazeGlow(glow, 0.65);
  hazeLobesInto(glow, F.mieG, lobes);
  ok(Math.abs(sumsOf((c) => hazePhaseOf(LIGHT_NUM, lobes[0], lobes[1], lobes[2], c)).mean - 0.65) < 1e-10, 'the slider "Glow round the sun" moves the measured shape\'s balance as it moves the first\'s');
}

// ---------------------------------------------------------------- 6. nothing made in a frame
{
  const me = fileURLToPath(import.meta.url);
  const one = (): Promise<number | string> =>
    new Promise((res) => {
      const ch = spawn(process.execPath, ['--expose-gc', me, '--alloc'], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      ch.stdout.on('data', (b) => (out += b));
      ch.stderr.on('data', (b) => (err += b));
      ch.on('close', () => {
        try {
          res(JSON.parse(out.trim().split('\n').pop() ?? '').frame as number | string);
        } catch {
          res(`no answer: ${err.slice(0, 300)}`);
        }
      });
    });
  const runs: (number | string)[] = [];
  for (let wave = 0; wave < 6; wave++) runs.push(...(await Promise.all([one(), one()])));
  ok(runs.every((x) => typeof x === 'number' && x < 0.5), `a frame of the twin's sums with the measured shape, the switch thrown now and then, makes nothing in 12 of 12 fresh processes (${runs.map((x) => (typeof x === 'number' ? `${x.toFixed(3)} B` : x)).join(', ')})`);
}
console.log(`\nhazePhase: ${checks} checks passed`);
