// Lightning's light (`cloudFlash.ts`), what it lays on the land (`landFlash.ts`) and what may never read it: the game's own code throughout.
//   1. One flash's light: begins and ends at nothing, one to three strokes, whole and never past whole.
//   2. Safe to look at: over the worst storm deck that can stand, at every slider's end, never more than three rises in any one second of the whole sky; and the same over a day
//      of every world's own storms. The flash's colour and the published limit it is held to.
//   3. Every player alike: two processes that come at other hours, at other frame rates and from other places, and find the same flashes to the bit; asked in any order, the
//      same again (nothing is kept from frame to frame).
//   4. Which storms: none growing or lingering, a grown one most, one raining out less, the big one before a common one, as often as the sliders say.
//   5. Where: inside its tower, between its base and its top. How much reaches the land, by how far off.
//   6. The setting off, and either slider at nought: nothing at all, by hand or by itself.
//   7. By hand: one thrown, one held at its height or at a moment, let go.
//   8. The land: lifted by as much as the rule says at noon and by night, put back to the bit, nothing under deep water nor among a ship's rooms.
//   9. The eye a second after a flash is the eye that never saw one.
//  10. The order in the frame, as text, where only the page holds it; the setting and its words.
// Where a rule is what keeps a check true, the check is run once more on the code without it (`withFault`), and fails there.
//
// Run: node tools/swg/tests/cloudFlash.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import * as F from '../../../src/sky/clouds/cloudFlash.ts';
import { CLOUD_GLOW, FLASH_FLOATS } from '../../../src/sky/clouds/cloudGlow.ts';
import { CLOUD_LAYER_VEC4 } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_CLIMATES } from '../../../src/sky/clouds/cloudClimate.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { STORM_LIST, STORM_LIST_FLOATS, STORM_LIST_N } from '../../../src/sky/clouds/cloudStormTable.ts';
import { CLOUD_CLOCK, CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import * as LF from '../../../src/world/landFlash.ts';
import { EYE_FIXED, EYE_FRAME, EYE_SLOT, eyeFrame } from '../../../src/sky/exposure/eyeMath.ts';
import { EYE_IN, eyeFrameRun } from '../../../src/sky/exposure/eyeRun.ts';
import { DEFAULT_SETTINGS } from '../../../src/core/settings.ts';
import { withFault } from './atBase.ts';
import { rainOn } from './worldRains.ts';

type Flash = typeof F;
const H = 3600;
const NOW = Date.UTC(2026, 11, 26, 12) / 1000 + 0.5;
const WORLDS = Object.keys(CLOUD_CLIMATES);
const text = (p: string): string => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const G = CLOUD_GLOW;
const I = F.FLASH_IN;
const START = { ...F.FLASH_TUNE };

/** The flash a frame has: nothing, or its row and what reaches the camera. */
const flashNow = (): number[] => (G.flashes > 0 ? [...G.flash.subarray(0, FLASH_FLOATS), ...F.FLASH_LAND] : []);
const bits = (v: readonly number[]): string => Buffer.from(new Float64Array(v).buffer).toString('hex');

/** The clouds of a world on its schedule at a moment. */
const attach = (id: string, tau: number, cam = [100.5, 2000, -300.25]): void => {
  CLOUD_RUN.detach();
  CLOUD_IN.tau = tau;
  CLOUD_IN.dayTime = 0.55;
  [CLOUD_IN.camX, CLOUD_IN.camY, CLOUD_IN.camZ] = cam;
  CLOUD_IN.wFollow = 1;
  CLOUD_RUN.attach({ planetId: id, packId: id, weights: climateFor(id, 5), rain: rainOn(id), groundY: 12.5, renderer: null });
};
const frameAt = (t: number): void => {
  CLOUD_IN.tau = t;
  CLOUD_CLOCK[1] = t;
  CLOUD_RUN.frame();
};

if (process.argv[2] === 'walk') {
  // A browser that comes to Dantooine at an hour and plays at its own frame rate; at the shared moments asked for it says what flashes.
  const [from, fps] = [NOW + Number(process.argv[3]) * H, Number(process.argv[4])];
  const [asks, until] = [NOW + 6 * H, NOW + 6 * H + 1200];
  attach('dantooine', from);
  for (let t = from; t < asks; t += 60) frameAt(t);
  const told: string[] = [];
  let next = 0;
  for (let i = 0; ; i++) {
    const t = asks + i / fps;
    while (asks + next * 0.05 < t) {
      frameAt(asks + next * 0.05);
      told.push(bits(flashNow()));
      next++;
    }
    if (t >= until) break;
    frameAt(t);
  }
  process.stdout.write(JSON.stringify(told));
  process.exit(0);
}

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const STACK = new Float32Array(CLOUD_LAYER_VEC4 * 4 * 8);
const BASE = 900;
STACK[0] = BASE;
/** A made sky: each storm its place from the camera, its stage, its strength, its number, whether it is the big one. */
const storms = (list: readonly { x: number; z: number; stage: number; strength?: number; own: number; big?: boolean; top?: number }[]): void => {
  STORM_LIST_N[0] = list.length;
  list.forEach((s, i) => STORM_LIST.set([0, s.x, s.z, 0.3, s.stage, s.strength ?? 1, s.top ?? 12000, 0, 0, 0, 1, 0, s.own, s.big ? 1 : 0], i * STORM_LIST_FLOATS));
};
const stand = (): void => {
  Object.assign(I, { t: NOW, on: 1, camX: 10.5, camY: 40.5, camZ: -3.5 });
  Object.assign(F.FLASH_TUNE, START);
  F.FLASH_HAND.how = 0;
};
/** The strength of the flash now, nought with none. */
const strongAt = (M: Flash, t: number): number => {
  I.t = t;
  M.flashStep(STACK);
  return G.flashes > 0 ? G.flash[7] : 0;
};

// ------------------------------------------------------------------------------------------------ 1
{
  stand();
  storms([{ x: 0, z: 20000, stage: 2, own: 77, big: true }]);
  F.FLASH_TUNE.often = 4;
  const strokes = [0, 0, 0, 0];
  let worst = 0;
  let open = 0;
  let long = 0;
  let step = 0;
  const S = F.FLASH_FIXED;
  let seen = 0;
  for (let k = 0; k < 4000; k++) {
    const from = (Math.floor(NOW / S.slot) + k) * S.slot;
    let last = 0;
    let up = 0;
    let rising = false;
    let began = 0;
    for (let i = 0; i < 1000; i++) {
      const v = strongAt(F, from + i * 0.002);
      if (v > last) {
        if (!rising) up++;
        rising = true;
        if (!began) began = i * 0.002;
      } else if (v < last) rising = false;
      if (v > 0) long = Math.max(long, i * 0.002 - began);
      worst = Math.max(worst, v);
      step = Math.max(step, Math.abs(v - last));
      last = v;
    }
    if (last > 0) open++;
    if (up) seen++;
    strokes[up]++;
  }
  ok(seen > 1500 && strokes[1] > 300 && strokes[2] > 300 && strokes[3] > 300, `a flash has one, two or three strokes (${strokes.slice(1).join(', ')} of ${seen}; nothing in the other ${strokes[0]} stretches of ${S.slot} s)`);
  ok(open === 0 && long <= S.lives + 0.003, `each is over within its own stretch, ${long.toFixed(2)} s at the longest from its first light`);
  ok(worst <= S.strength + 1e-9 && worst > 0.95 * S.strength, `never brighter than its whole (${worst.toFixed(2)} of ${S.strength})`);
  ok(step < 0.2 * S.strength, `and its light comes and goes over several hundredths of a second (at most ${((100 * step) / S.strength).toFixed(0)}% in two thousandths)`);
}

// ------------------------------------------------------------------------------------------------ 2
/** The most rises of light that begin within any one second, and how many in all, asked `hz` times a second from `from` for `secs`; `storm` moves the storms on, now and then. */
const rises = (M: Flash, from: number, secs: number, hz: number, stack: Float32Array, storm?: (t: number) => void): { most: number; all: number } => {
  const begun: number[] = [];
  let last = 0;
  let rising = false;
  for (let i = 0; i < secs * hz; i++) {
    const t = from + i / hz;
    if (storm && i % (60 * hz) === 0) storm(t);
    I.t = t;
    M.flashStep(stack);
    const v = G.flashes > 0 ? G.flash[7] : 0;
    if (v > last * 1.0001) {
      if (!rising) begun.push(t);
      rising = true;
    } else if (v < last) rising = false;
    last = v;
  }
  let most = 0;
  for (let i = 0; i < begun.length; i++) {
    let n = 1;
    while (i + n < begun.length && begun[i + n] - begun[i] < 1) n++;
    most = Math.max(most, n);
  }
  return { most, all: begun.length };
};
/** Forty grown storms, the big one among them. */
const crowd = (): void => storms(Array.from({ length: 40 }, (_, i) => ({ x: 70000 * Math.sin(i * 2.4) * Math.sqrt(i / 40), z: 70000 * Math.cos(i * 2.4) * Math.sqrt(i / 40), stage: 2, own: (i * 7919 + 13) >>> 0, big: i === 7 })));
{
  stand();
  crowd();
  F.FLASH_TUNE.often = F.FLASH_RANGE.often[1];
  F.FLASH_TUNE.bright = F.FLASH_RANGE.bright[1];
  const r = rises(F, NOW, 3600, 200, STACK);
  ok(r.most === 3 && r.all > 1500, `forty grown storms and every slider at its most: ${r.all} rises of light in an hour, never more than ${r.most} begun within one second`);
  // The same with the slots a second long: flashes of two slots meet.
  const S = await withFault<Flash>('src/sky/clouds/cloudFlash.ts', '  slot: 2,\n', '  slot: 1,\n');
  S.FLASH_TUNE.often = 4;
  Object.assign(S.FLASH_IN, I);
  const bad = ((): number => {
    let most = 0;
    const begun: number[] = [];
    let last = 0;
    let rising = false;
    for (let i = 0; i < 900 * 200; i++) {
      S.FLASH_IN.t = NOW + i / 200;
      S.flashStep(STACK);
      const v = G.flashes > 0 ? G.flash[7] : 0;
      if (v > last * 1.0001) {
        if (!rising) begun.push(S.FLASH_IN.t);
        rising = true;
      } else if (v < last) rising = false;
      last = v;
    }
    for (let i = 0; i < begun.length; i++) {
      let n = 1;
      while (i + n < begun.length && begun[i + n] - begun[i] < 1) n++;
      most = Math.max(most, n);
    }
    return most;
  })();
  ok(bad > 3, `(with a flash to every second there would be ${bad})`);
  const { r: red, g, b } = F.FLASH_FIXED;
  ok(red < g && g < b && b === 1 && red > 0.5, 'its light is a cool white, never a red');

  // Every world's own day.
  let most = 0;
  const told: string[] = [];
  for (const id of WORLDS) {
    stand();
    F.FLASH_TUNE.often = F.FLASH_RANGE.often[1];
    attach(id, NOW);
    let all = 0;
    let n = 0;
    // (The storms walked on by a minute at a time over a day, twenty seconds of each asked forty times a second.)
    for (let m = 0; m < 24 * 60; m += 2) {
      frameAt(NOW + m * 60);
      if (!(STORM_LIST_N[0] > 0)) continue;
      const x = rises(F, NOW + m * 60, 20, 40, CLOUD_RUN.stackF);
      most = Math.max(most, x.most);
      all += x.all;
      n++;
    }
    told.push(`${id} ${n ? (all / (n / 3)).toFixed(1) : 'none'}`);
  }
  // (The clouds' own clock, which a slider runs up to many times faster, is not the flashes'.)
  attach('dantooine', NOW);
  CLOUD_IN.tau = NOW + 500;
  CLOUD_CLOCK[1] = NOW + 20;
  CLOUD_RUN.frame();
  ok(I.t === NOW + 20, "and the shared clock is what they go by, whatever the clouds' own is run at");
  CLOUD_RUN.detach();
  ok(most <= 3 && most > 0, `a day of each of the ${WORLDS.length} worlds, "how often" at its most: never more than ${most} in any one second (rises a minute while storms stand: ${told.join(', ')})`);
}

// ------------------------------------------------------------------------------------------------ 3
{
  const self = fileURLToPath(import.meta.url);
  const walk = (...a: number[]): string[] => JSON.parse(execFileSync(process.execPath, ['--no-warnings', self, 'walk', ...a.map(String)], { maxBuffer: 1 << 28 }).toString()) as string[];
  const one = walk(0, 13);
  const two = walk(5.37, 31);
  const lit = one.filter((s) => s.length > 0).length;
  ok(one.length === two.length && one.length > 20000 && lit > 50 && one.every((s, i) => s === two[i]), `two who came to a world five hours apart and play at other frame rates see the same light to the bit at ${one.length} moments of twenty minutes (${lit} of them lit)`);

  // From two places: the same flash, at the same place in the world.
  const places = (cam: number[]): number[][] => {
    stand();
    F.FLASH_TUNE.often = 4;
    attach('dantooine', NOW + 6 * H, cam);
    const out: number[][] = [];
    for (let i = 0; i < 6000; i++) {
      frameAt(NOW + 6 * H + i * 0.05);
      if (G.flashes > 0) out.push([i, G.flash[0] + cam[0], G.flash[1] + cam[1], G.flash[2] + cam[2], G.flash[3], G.flash[7], G.flash[8]]);
    }
    return out;
  };
  const [here, there] = [places([100.5, 2000, -300.25]), places([-8250.25, 40.5, 6100.5])];
  const off = here.length === there.length ? here.reduce((w, a, i) => Math.max(w, ...a.map((v, k) => Math.abs(v - there[i][k]))), 0) : Infinity;
  ok(here.length > 50 && off < 0.01, `and two who stand 10 km apart see it in the same place in the world, to ${off.toExponential(1)} m (${here.length} lit moments)`);
  CLOUD_RUN.detach();

  // Asked in any order: nothing kept.
  stand();
  crowd();
  const ts = Array.from({ length: 4000 }, (_, i) => NOW + i * 0.0531);
  const ask = (t: number): string => {
    I.t = t;
    F.flashStep(STACK);
    return bits(flashNow());
  };
  const forward = ts.map(ask);
  const back = [...ts].reverse().map(ask).reverse();
  ok(forward.some((s) => s.length > 0) && forward.every((s, i) => s === back[i]), 'a moment says the same whatever was asked before it: a long frame misses a flash, and never shows one twice');
}

// ------------------------------------------------------------------------------------------------ 4
{
  /** Flashes an hour of a sky, over so many hours, and whose. */
  const count = (M: Flash, hours: number): { n: number; whose: Map<number, number> } => {
    const S = M.FLASH_FIXED;
    const whose = new Map<number, number>();
    let n = 0;
    const first = Math.floor(NOW / S.slot);
    for (let k = 0; k < (hours * H) / S.slot; k++) {
      for (let i = 0; i < 8; i++) {
        M.FLASH_IN.t = (first + k) * S.slot + i * 0.19;
        M.flashStep(STACK);
        if (!(G.flashes > 0)) continue;
        n++;
        const row = [...Array(STORM_LIST_N[0]).keys()].reduce((a, b) => (Math.hypot(STORM_LIST[a * STORM_LIST_FLOATS + 1] - G.flash[0], STORM_LIST[a * STORM_LIST_FLOATS + 2] - G.flash[2]) <= Math.hypot(STORM_LIST[b * STORM_LIST_FLOATS + 1] - G.flash[0], STORM_LIST[b * STORM_LIST_FLOATS + 2] - G.flash[2]) ? a : b));
        whose.set(row, (whose.get(row) ?? 0) + 1);
        break;
      }
    }
    return { n: n / hours, whose };
  };
  const S = F.FLASH_FIXED;
  stand();
  const far = { x: 0, z: 30000 };
  const rate = (stage: number, big: boolean, strength = 1): number => {
    // (Several storms' own numbers, one at a time.)
    let n = 0;
    for (let own = 1; own <= 4; own++) {
      storms([{ ...far, stage, big, strength, own: own * 104729 }]);
      n += count(F, 6).n;
    }
    return n / 4 / 60;
  };
  const [bigGrown, bigOut, grown, half, out] = [rate(2, true), rate(3, true), rate(2, false), rate(2, false, 0.5), rate(3, false)];
  ok(rate(1, true) === 0 && rate(1, false) === 0 && rate(4, true) === 0 && rate(4, false) === 0, 'a storm that grows does not flash, nor one of which only the anvil is left');
  const near = (v: number, want: number, by: number): boolean => Math.abs(v - want) < by * want;
  ok(near(bigGrown, S.big, 0.12) && near(bigOut, S.big * S.rainingOut, 0.15), `a big storm flashes ${bigGrown.toFixed(1)} times a minute grown and ${bigOut.toFixed(1)} raining out`);
  ok(near(grown, S.common, 0.25) && near(half, S.common / 2, 0.35) && out < grown && out > 0, `a common one ${grown.toFixed(2)}, half as strong ${half.toFixed(2)}, raining out ${out.toFixed(2)}`);
  crowd();
  const all = count(F, 3);
  ok(all.whose.get(7)! > 0.25 * all.n * 3 && all.whose.size > 30, `forty together flash ${(all.n / 60).toFixed(0)} times a minute, the big one the most of any (${((100 * all.whose.get(7)!) / (all.n * 3)).toFixed(0)}%), and ${all.whose.size} of them do`);
  F.FLASH_TUNE.often = 0.25;
  const less = count(F, 3).n;
  F.FLASH_TUNE.often = 0;
  ok(less < 0.45 * all.n && less > 0.1 * all.n && count(F, 1).n === 0, `"how often" at a quarter: ${(less / 60).toFixed(1)} a minute; at nought, none`);
}

// ------------------------------------------------------------------------------------------------ 5
{
  stand();
  F.FLASH_TUNE.often = 4;
  F.FLASH_TUNE.large = 1;
  const at = { x: 6000, z: 18000 };
  storms([{ ...at, stage: 2, own: 4242, big: true, top: 13000 }]);
  let [low, high, wide, least, most, n] = [Infinity, -Infinity, 0, Infinity, 0, 0];
  const own = new Set<number>();
  for (let i = 0; i < 40000; i++) {
    if (!(strongAt(F, NOW + i * 0.1) > 0)) continue;
    n++;
    const g = G.flash;
    low = Math.min(low, g[1] + I.camY);
    high = Math.max(high, g[1] + I.camY);
    wide = Math.max(wide, Math.hypot(g[0] - at.x, g[2] - at.z));
    least = Math.min(least, g[3]);
    most = Math.max(most, g[3]);
    own.add(g[8]);
    assert.ok(Math.abs(g[9] - (BASE - I.camY)) < 1e-9 && Math.abs(g[10] - (13000 - I.camY)) < 1e-9);
  }
  const half = 500 * STORM_TUNE.width * CLOUD_SCALE[0];
  ok(n > 500 && low > BASE && high < 13000 && wide < half, `inside its tower: from ${(low / 1000).toFixed(1)} to ${(high / 1000).toFixed(1)} km of ${BASE / 1000} to 13, at most ${(wide / 1000).toFixed(1)} km from its middle of the tower's ${(half / 1000).toFixed(1)}`);
  ok(wide < 0.55 * half && low < BASE + 0.2 * (13000 - BASE) && high < BASE + 0.6 * (13000 - BASE), 'deep in it and in its lower half, so it is seen from every side and from under it');
  ok(least > half && most < 1.65 * (13000 - BASE) && own.size > 100, `its light reaches the tower's whole width, ${(least / 1000).toFixed(1)} to ${(most / 1000).toFixed(1)} km, and each has its own number (${own.size} of them)`);
  const lowly = most;
  storms([{ ...at, stage: 2, own: 4242, big: true, top: 5000 }]);
  most = 0;
  for (let i = 0; i < 40000; i++) if (strongAt(F, NOW + i * 0.1) > 0) most = Math.max(most, G.flash[3]);
  ok(Math.abs(most / lowly - (5000 - BASE) / (13000 - BASE)) < 0.02, `a storm a third as high is lit a third as far (${(most / 1000).toFixed(1)} km)`);
  // How large: the slider's share of that, as much nearer the middle, and nothing else of the flash; as it starts, a part of the storm, and still out through its skin on every side.
  {
    storms([{ ...at, stage: 2, own: 4242, big: true, top: 13000 }]);
    let [apart, off, out] = [0, 0, 0];
    for (let i = 0; i < 6000; i++) {
      F.FLASH_TUNE.large = 1;
      if (!(strongAt(F, NOW + i * 0.1) > 0)) continue;
      const was = [...G.flash];
      F.FLASH_TUNE.large = START.large;
      strongAt(F, NOW + i * 0.1);
      const now = [...G.flash];
      apart = Math.max(apart, Math.abs(now[3] / was[3] - START.large));
      now.forEach((v, k) => { if (k !== 0 && k !== 2 && k !== 3) off = Math.max(off, Math.abs(v - was[k])); });
      for (const [k, mid] of [[0, at.x], [2, at.z]]) off = Math.max(off, Math.abs(now[k] - mid - (was[k] - mid) * START.large) / 1e4);
      out = Math.max(out, now[3]);
    }
    ok(apart < 1e-12 && off < 1e-9 && START.large < 1, `how large a flash is is the slider's alone, it stands as much nearer its storm's middle, and its own middle is as high and as strong at any (${START.large} of the whole as it starts)`);
    // The sides of the tower none of its light comes to at its own height, of all sides of all flashes.
    const sides = (large: number): number => {
      F.FLASH_TUNE.large = large;
      let [all, dark, last] = [0, 0, -1];
      for (let i = 0; i < 40000; i++) {
        if (!(strongAt(F, NOW + i * 0.1) > 0) || G.flash[8] === last) continue;
        last = G.flash[8];
        const [dx, dz] = [G.flash[0] - at.x, G.flash[2] - at.z];
        for (let k = 0; k < 36; k++) {
          const a = (k / 18) * Math.PI, b = dx * Math.cos(a) + dz * Math.sin(a);
          all++;
          if (-b + Math.sqrt(b * b - dx * dx - dz * dz + half * half) > G.flash[3]) dark++;
        }
      }
      return dark / all;
    };
    const [whole, start, least] = [sides(1), sides(START.large), sides(F.FLASH_RANGE.large[0])];
    ok(whole === 0 && start < 0.01 && out < 13000 - BASE, `as it starts it lights a part of its storm (${(out / 1000).toFixed(1)} km at the most of the ${((13000 - BASE) / 1000).toFixed(1)} it is high) and is still seen from every side (from all but ${(start * 1000).toFixed(0)} in 1000 at its own height; at a size of one from all)`);
    ok(least > start && least < 1 / 3, `and at the slider's least it is not lost in its tower: two sides in three see it yet (${((1 - least) * 100).toFixed(0)} in 100)`);
    F.FLASH_TUNE.large = 1;
  }

  // What reaches the land: held at its height, the storm walked away.
  F.FLASH_HAND.n = 5;
  F.FLASH_HAND.how = 2;
  F.FLASH_HAND.since = F.FLASH_FIXED.rise;
  const share = (km: number): number => {
    storms([{ x: 0, z: km * 1000, stage: 2, own: 1, top: 12000 }]);
    F.flashStep(STACK);
    return F.FLASH_LAND[0] / (G.flash[7] / F.FLASH_FIXED.strength);
  };
  const s = [0, 10, 20, 40, 80].map(share);
  ok(s[0] > 0.95 && s[1] < 0.8 && s[1] > 0.3 && s[3] < 0.012 && s[4] < 0.002 && s.every((v, i) => i === 0 || v < s[i - 1]), `under the storm the land takes nearly the whole of it, and at 10, 20, 40 and 80 km ${s.slice(1).map((v) => v.toFixed(3)).join(', ')}: a far storm lights its cloud and not the ground here`);
  F.FLASH_TUNE.large = START.large;
  const small = [0, 10, 20, 40, 80].map(share);
  // (A little off the cube of its size: it stands nearer the middle of its storm too.)
  ok(small[0] > 0.75 && small.every((v, i) => i === 0 || v < s[i]) && Math.abs(small[3] / s[3] / START.large ** 3 - 1) < 0.15,`a smaller one lights the land no less from close by (${small[0].toFixed(2)}) and less far (${small.slice(1).map((v) => v.toFixed(3)).join(', ')})`);
  F.FLASH_TUNE.large = 1;
  const L = F.FLASH_LAND;
  ok(Math.abs(Math.hypot(L[1], L[2], L[3]) - 1) < 1e-9 && L[3] > 0.99, 'and says which way it is');
}

// ------------------------------------------------------------------------------------------------ 6 and 7
{
  const lit = (M: Flash = F, secs = 1200): number => {
    let n = 0;
    for (let i = 0; i < secs * 10; i++) {
      M.FLASH_IN.t = NOW + i * 0.1;
      M.flashStep(STACK);
      if (G.flashes > 0 || F.FLASH_LAND[0] > 0) n++;
    }
    return n;
  };
  stand();
  crowd();
  ok(lit() > 100, 'the storms flash');
  I.on = 0;
  F.FLASH_TUNE.often = 4;
  ok(lit() === 0, 'with "Lightning flashes" off none ever stands, in a cloud or on the land');
  const word = F.flashByHand('hold').join(' ');
  ok(lit() === 0 && /is off on the Graphics page/.test(word), `not by hand either, and the console says why (${word})`);
  I.on = 1;
  F.FLASH_HAND.how = 0;
  F.FLASH_TUNE.bright = 0;
  ok(lit() === 0, '"how bright" at nought: none');
  stand();

  I.t = NOW + 0.25;
  assert.match(F.flashByHand('hold').join(' '), /held at its height/);
  const held = new Set<string>();
  for (let i = 0; i < 300; i++) {
    I.t = NOW + i * 1.7;
    F.flashStep(STACK);
    held.add(bits(flashNow()));
  }
  ok(held.size === 1 && G.flashes === 1 && G.flash[7] >= 0.5 * F.FLASH_FIXED.strength && Math.hypot(G.flash[0] - STORM_LIST[7 * STORM_LIST_FLOATS + 1], G.flash[2] - STORM_LIST[7 * STORM_LIST_FLOATS + 2]) < 5000, 'held by hand it stands still at its height, in the big storm where there is one');
  const place = [...G.flash.subarray(0, 3)].join();
  assert.match(F.flashByHand(0.2).join(' '), /held 0.2 s after its beginning/);
  F.flashStep(STACK);
  ok([...G.flash.subarray(0, 3)].join() === place || G.flashes === 0, 'and moved to another moment of itself it stays in its place');
  assert.match(F.flashByHand(null).join(' '), /let go/);
  F.FLASH_TUNE.often = 0;
  F.flashStep(STACK);
  ok(G.flashes === 0, 'let go, it is gone');
  I.t = NOW + 7.3;
  F.flashByHand('now');
  let on = 0;
  let after = 0;
  for (let i = 0; i < 400; i++) {
    I.t = NOW + 7.3 + i * 0.01;
    F.flashStep(STACK);
    if (G.flashes > 0) i * 0.01 < F.FLASH_FIXED.lives ? on++ : after++;
  }
  ok(on > 10 && after === 0 && F.FLASH_HAND.how === 0, `thrown by hand it runs once, from that moment (${on} hundredths of a second lit)`);
  assert.match(F.flashByHand('nonsense').join(' '), /takes 'now'/);
  storms([]);
  assert.match(F.flashByHand('now').join(' '), /no storm stands in reach/);
  assert.match(F.tuneFlash({ bright: 99, often: 'x', other: 1 }).join('; '), /often wants a number; other is not a dial/);
  ok(F.FLASH_TUNE.bright === F.FLASH_RANGE.bright[1], 'a slider is held to its range, and what is no slider is told');
  ok(START.bright === 1 && START.often === 1 && START.large > F.FLASH_RANGE.large[0] && START.large < F.FLASH_RANGE.large[1], 'how bright and how often start at one, and how large within its range');
  crowd();
  G.flashes = 1;
  F.flashNone();
  ok(G.flashes === 0 && F.FLASH_LAND.every((v) => v === 0), 'a world left keeps none');
}

// ------------------------------------------------------------------------------------------------ 8
{
  const land = new LF.LandFlash();
  const LI = LF.LAND_FLASH_IN;
  const lum = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const [hemi, sun, fill] = [new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.DirectionalLight()];
  const leaves = { ambient: new THREE.Vector3(0.05, 0.07, 0.11), tangent: new THREE.Vector3(0.09, 0.12, 0.16) };
  /** What the sky light and the second light lay on a surface that faces `n`, luminance (three's own sum: the sky's half round `n`, the lamp by the cosine). */
  const on = (n: THREE.Vector3): number => {
    const to = new THREE.Vector3().subVectors(fill.position, fill.target.position).normalize();
    return hemi.intensity * (lum(hemi.groundColor) + (lum(hemi.color) - lum(hemi.groundColor)) * (0.5 + 0.5 * n.y)) + fill.intensity * lum(fill.color) * Math.max(0, n.dot(to));
  };
  const UP = new THREE.Vector3(0, 1, 0);
  // (A flash 9 km off to the north, 5 km up.)
  const way = new THREE.Vector3(0, 5, 9).normalize();
  Object.assign(LI, { wayX: way.x, wayY: way.y, wayZ: way.z, leans: 1 });
  const sky = (h: number, s: number): void => {
    fill.position.set(-100.5, 140, 32.25);
    fill.target.position.set(39.5, 0.25, 32.25);
    fill.color.setRGB(0.51, 0.62, 0.83);
    fill.intensity = 0.11 * h;
    hemi.color.setRGB(0.41 * 1.7, 0.63 * 1.7, 0.97 * 1.7);
    hemi.groundColor.setRGB(0.31, 0.27, 0.19);
    hemi.intensity = h;
    sun.color.setRGB(1.1, 0.93, 0.71);
    sun.intensity = s;
  };
  const lay = (h: number, s: number, up: number, share = 1, depth = 0, closed = 0): { before: number; add: number } => {
    sky(h, s);
    Object.assign(LI, { share, sunUp: up, depth, closed });
    const level = on(UP);
    const before = level + Math.max(0, up) * lum(sun.color) * sun.intensity;
    land.lift(hemi, sun, fill, leaves);
    return { before, add: on(UP) - level };
  };
  const drop = (): void => land.drop(hemi, fill, leaves);
  // To the bit, whatever stood.
  let same = 0;
  for (let i = 0; i < 2000; i++) {
    const r = (k: number): number => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
    hemi.color.setRGB(r(0), r(1), r(2));
    hemi.groundColor.setRGB(r(3), r(4), r(5));
    hemi.intensity = i % 7 === 0 ? 0 : r(6) * 10 ** (-7 * r(7));
    leaves.ambient.set(r(10), r(11), r(12));
    fill.position.set(300 * r(13), 200 * r(14), -200 * r(15));
    fill.color.setRGB(r(16), r(17), r(18));
    fill.intensity = i % 5 === 0 ? 0 : hemi.intensity * r(19);
    const all = (): string => bits([hemi.intensity, ...hemi.color.toArray(), ...hemi.groundColor.toArray(), ...leaves.ambient.toArray(), ...leaves.tangent.toArray(), fill.intensity, ...fill.color.toArray(), ...fill.position.toArray(), ...fill.target.position.toArray()]);
    const was = all();
    const level = on(UP);
    Object.assign(LI, { share: 0.2 + r(8), sunUp: r(9) - 0.5, depth: 0, closed: 0, leans: i % 3 ? 1 : 0 });
    land.lift(hemi, sun, fill, leaves);
    const up = on(UP);
    const leaf = leaves.ambient.y;
    drop();
    if (up > level && leaf > leaves.ambient.y && !land.lifted && all() === was) same++;
  }
  LI.leans = 1;
  ok(same === 2000, `lifted and put back to the bit, the second light and the leaves' with it, ${same} skies of 2000`);

  // The storm's side of it.
  const walls = (h: number, s: number, up: number, leans: number): number[] => {
    LI.leans = leans;
    sky(h, s);
    const faces = [UP, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)];
    const was = faces.map(on);
    lay(h, s, up);
    const now = faces.map((n, i) => on(n) - was[i]);
    drop();
    LI.leans = 1;
    return now;
  };
  const [side, round] = [walls(2e-5, 1e-5, 0.4, 1), walls(2e-5, 1e-5, 0.4, 0)];
  ok(Math.abs(side[0] / round[0] - 1) < 0.08 && side[1] > 1.6 * side[2] && Math.abs(round[1] / round[2] - 1) < 1e-9, `a wall that faces the storm takes ${(side[1] / side[2]).toFixed(1)} times what the one behind it does, level ground what it took from all round (${(side[0] / round[0]).toFixed(2)}); with a second sun up, both walls alike`);
  const day = walls(0.9, 3.4, 0.9, 1);
  sky(0.9, 3.4);
  const own = fill.color.clone().multiplyScalar(fill.intensity);
  lay(0.9, 3.4, 0.9);
  const more = fill.color.clone().multiplyScalar(fill.intensity).sub(own);
  drop();
  const cool = LF.LAND_FLASH;
  ok(day.every((v) => v > -0.004) && day[0] > 0 && more.b > 0.05 && Math.abs(more.r / more.b - cool.r / cool.b) < 1e-9 && Math.abs(more.g / more.b - cool.g / cool.b) < 1e-9, `by day it takes nothing from any side of a house (${day.map((v) => v.toFixed(3)).join(', ')} on top of ${(0.9 * 1.06).toFixed(1)})`);
  leaves.ambient.set(0.05, 0.07, 0.11);
  const night = lay(2e-5, 1e-5, 0.4);
  // (What a leaf shows on the screen, back as light: a byte goes as its root.)
  const shown = (): number => (0.2126 * (leaves.ambient.x + leaves.tangent.x) + 0.7152 * (leaves.ambient.y + leaves.tangent.y) + 0.0722 * (leaves.ambient.z + leaves.tangent.z)) ** 2;
  const leafLit = shown();
  drop();
  const times = leafLit / shown();
  ok(Math.abs(times / (1 + night.add / night.before) - 1) < 0.1, `a bush in the grass is lit as many times over as the grass is (${times.toFixed(1)} and ${(1 + night.add / night.before).toFixed(1)})`);
  const noon = lay(0.9, 3.4, 0.9);
  drop();
  // (A few hundredths besides, by day: the second light's own falls a little steeper for the moment it leans.)
  ok(night.add / night.before > 0.85 * LF.LAND_FLASH.times && noon.add < 1.05 * LF.LAND_FLASH.whole && noon.add / noon.before < 0.06, `right under it the night's land is lit ${(night.add / night.before).toFixed(1)} times as bright again, noon's by ${((100 * noon.add) / noon.before).toFixed(1)}%`);
  const far = lay(2e-5, 1e-5, 0.4, 0.01);
  drop();
  ok(far.add / far.before < 0.1, `and one 40 km off adds ${((100 * far.add) / far.before).toFixed(0)}% to the night's, under what counts as a flash`);
  const [shallow, deep, shut, none] = [lay(2e-5, 1e-5, 0.4, 1, 10), lay(2e-5, 1e-5, 0.4, 1, 80), lay(2e-5, 1e-5, 0.4, 1, 0, 1), lay(2e-5, 1e-5, 0.4, 0)];
  drop();
  ok(shallow.add < 0.7 * night.add && shallow.add > 0.5 * night.add && deep.add === 0 && shut.add === 0 && none.add === 0, 'under ten metres of sea two thirds of it, under eighty none, among a ship\'s rooms none');
}

// ------------------------------------------------------------------------------------------------ 9
{
  /** The eye's stops after a steady night of ten seconds, a flash and a second more, `hold` as the land's flash holds it. */
  const stopsAfter = (flash: boolean, hold: boolean): number => {
    const bins = EYE_FIXED.bins;
    const [dark, lit] = [new Float64Array(bins), new Float64Array(bins)];
    dark[Math.floor(bins * 0.2)] = 1000;
    lit[Math.floor(bins * 0.7)] = 1000;
    const out = new Float64Array(16);
    const land = new LF.LandFlash();
    const [hemi, sun, fill, leaves] = [new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.DirectionalLight(), { ambient: new THREE.Vector3(), tangent: new THREE.Vector3() }];
    Object.assign(EYE_IN, { dt: 1 / 60, air: true, chain: true, eye: true, adapt: 1, loading: false });
    let stops = 0;
    for (let i = 0; i < 660 + 60; i++) {
      eyeFrameRun();
      const on = flash && i >= 600 && i < 640;
      if (on && hold) {
        Object.assign(LF.LAND_FLASH_IN, { share: 1, sunUp: 0, depth: 0, closed: 1 });
        land.lift(hemi, sun, fill, leaves);
        land.drop(hemi, fill, leaves);
      }
      eyeFrame(on ? lit : dark, stops, EYE_FRAME.dtUs * 1e-6, false, out);
      stops = out[EYE_SLOT.stops];
    }
    return stops;
  };
  const [never, held, loose] = [stopsAfter(false, true), stopsAfter(true, true), stopsAfter(true, false)];
  ok(Math.abs(held - never) < 1e-4, `a second after a flash the eye stands at ${held.toFixed(3)} stops, where it stands with none (${never.toFixed(3)})`);
  ok(Math.abs(loose - never) > 0.2, `(left to see it, at ${loose.toFixed(3)})`);
}

// ------------------------------------------------------------------------------------------------ 10
{
  const main = text('src/main.ts');
  const world = text('src/world/world.ts');
  const frame = main.slice(main.indexOf('  private drawFrameRouted('), main.indexOf('this.world.fillFxLights(L);') + 40);
  const order = ['this.world.airFrame(cam);', 'postfx?.begin();', 'if (postfx) this.world.flashIn(f.cameraInHull);', 'this.portals.render(this.scene, cam, view, this.world.buildings);', 'this.world.flashDrawn();', 'this.world.weather.draw(this.renderer, cam, view !== null);', 'this.world.fillFxLights(L);'];
  const places = order.map((s) => frame.indexOf(s));
  ok(places.every((p, i) => p > 0 && (i === 0 || p > places[i - 1])), 'the land\'s light is lifted for the scene alone: after the sky\'s tables, before the scene, and off before the rain, the snow and the effects read it');
  ok((main.match(/\.flashIn\(/g) ?? []).length === 1 && (main.match(/\.flashDrawn\(/g) ?? []).length === 1 && (world.match(/landFlash\.(lift|drop)\(/g) ?? []).length === 2, 'once a frame each, and nowhere else');
  ok(main.indexOf('GPU.rt!.eye.frame();') > 0 && main.indexOf('GPU.rt!.eye.frame();') < main.lastIndexOf('this.drawFrame();') && /updateSkyCapture|captureStep|skyCapture/i.test(world), 'the eye\'s frame is worked before the drawing in which a flash holds it');
  // The sky's capture copies the light as the world's update runs, a frame's drawing away from any flash.
  const flashIn = world.slice(world.indexOf('  flashIn(inHull: boolean): void {'), world.indexOf('  flashDrawn(): void {'));
  ok(flashIn.includes('!cloudsMarching()') && flashIn.includes('run.flashLand[0] > 0') && flashIn.includes('this.cameraWater.submerged'), 'none with the clouds not drawn, and the sea takes it off with depth');
  ok(world.includes('I.flashes = this.weather.flashes && EYE_FRAME.snap === 0 ? 1 : 0;'), 'none while the eye is taken at once, behind a loading screen');
  const menu = text('src/ui/menu.ts');
  ok((DEFAULT_SETTINGS as unknown as Record<string, unknown>).lightningFlashes === true && /key: 'lightningFlashes', label: 'Lightning flashes', kind: 'toggle', requires: \[\]/.test(menu) && main.includes("      case 'lightningFlashes':"), '"Lightning flashes" is on as it starts, needs no other setting, and is taken live');
  assert.ok(text('src/world/weather.ts').includes('this.flashes = settings.lightningFlashes !== false;'));
}

console.log(`cloudFlash: ${checks} checks passed`);
