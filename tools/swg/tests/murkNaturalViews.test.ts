// Steps in the haze of a world's places as one flies over it (`src/sky/air/murkNatural.ts`, a trial on this branch): six views over three
// converted worlds, their cells at High and at Low read as a pixel reads them, against the same air summed finely. The trial's ripple is held to
// what its design promised, and the haze as it was is counted beside it, which is what the count is there to tell apart.
//
// The banks go with the wind and the count with where they lie, so each view is counted with the wind gone three ways and the mean is held.
// A world whose pack or far ground is not converted here is stepped over.
//
// A view is some half a minute's work, so by itself, as the runs of all suites have it, it counts the first one alone. All six, before a number
// or a rule of the trial is changed for good: `npm run test:haze-views`.
//   node tools/swg/tests/murkNaturalViews.test.ts [all | view]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HazeRun } from './hazeShadeCases.ts';
import { NO_PARTS, SUN, Scene, ViewAir, cellsOf, murkOf, trial, viewWorld, type ViewWorld } from './murkViews.ts';
import { HAZE_SIZES } from '../../../src/sky/air/airApi.ts';
import { F, KOSCHMIEDER, newAirRecord } from '../../../src/sky/air/airParams.ts';
import type { Murk } from '../../../src/sky/air/murkApi.ts';
import { MurkHeld } from '../../../src/sky/air/murkNodes.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const high = HAZE_SIZES.high;
const low = HAZE_SIZES.low;
const SIZES = [[high.width, high.height, high.depth], [low.width, low.height, low.depth]] as const;
/** Places along the way from Theed to Keren. */
const fly = (s: number): [number, number] => [-4950 + (6350 * s) / 6496, 4120 - (1370 * s) / 6496];

interface View {
  id: string;
  says: string;
  world: string;
  level: number;
  from: [number, number];
  to: [number, number];
  up: number;
  pitch: number;
  /** Steps of 255 the trial may ripple by, High and Low. */
  most: [number, number];
}
const VIEWS: View[] = [
  { id: 'swamp-800', says: "Naboo's great swamp from 800 m up", world: 'naboo', level: 0, from: [-7200, -4000], to: [-6656, -6272], up: 800, pitch: -16, most: [0.22, 0.36] },
  { id: 'swamp-2000', says: 'the same from 2,000 m', world: 'naboo', level: 0, from: [-7600, -2500], to: [-6656, -6272], up: 2000, pitch: -26, most: [0.5, 0.73] },
  { id: 'jungle-800', says: 'the woods from Theed to Keren from 800 m, light weather', world: 'naboo', level: 1, from: fly(1000), to: fly(2610), up: 800, pitch: -16, most: [0.37, 0.62] },
  { id: 'jungle-2000', says: 'the same from 2,000 m', world: 'naboo', level: 1, from: fly(200), to: fly(2610), up: 2000, pitch: -26, most: [0.62, 0.99] },
  { id: 'endor-up', says: "Endor's low forest from 800 m", world: 'endor', level: 0, from: [6784, -1664], to: [3584, -1280], up: 800, pitch: -16, most: [0.33, 0.54] },
  { id: 'dath-up', says: "Dathomir's canyons from 800 m", world: 'dathomir', level: 0, from: [7200, 832], to: [4000, 832], up: 800, pitch: -16, most: [1.46, 2.34] },
];
/** Where the wind has carried the banks at each count, metres. */
const WINDS = [[123456.7, -98765.4], [3000, 5000], [6000, 1500]] as const;

const asked = process.argv[2] ?? VIEWS[0].id;
const all = asked === 'all';
assert.ok(all || VIEWS.some((v) => v.id === asked), `there is no view ${asked}: ${VIEWS.map((v) => v.id).join(', ')}, or all`);
let world: ViewWorld | null = null;
let missing = '';
const airs = new Map<string, ViewAir>();
/** The numbers a frame writes beside the map, told as the haze tells them: the clear air at the level, and the wind. */
const told = (m: Murk, w: ViewWorld, level: number, wind: readonly number[], x = 0, z = 0): MurkHeld => {
  const held = new MurkHeld(m);
  const air = newAirRecord();
  air.fill(0);
  air[F.rayG] = KOSCHMIEDER / w.clearKm[level];
  held.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1], air, wind);
  return held;
};

for (const v of VIEWS) {
  if (!all && v.id !== asked) continue;
  if (v.world === missing) continue;
  if (world?.name !== v.world) {
    world = await viewWorld(v.world);
    airs.clear();
  }
  if (!world) {
    missing = v.world;
    console.log(`--   no converted ${v.world} here, or no far ground of it: its views are not looked at`);
    continue;
  }
  const w = world;
  const key = `${v.world} ${v.level}`;
  let air = airs.get(key);
  if (!air) airs.set(key, (air = new ViewAir(v.world, w.clearKm[v.level])));
  const scene = new Scene(w, air, v.from, v.to, v.up, v.pitch);

  // What the counts stand on: the cells of this file's own step are the game's own lines', the trial's rule in them.
  if (v === VIEWS[0] || !all) {
    const src = readFileSync(new URL('../../../src/sky/air/airTables.ts', import.meta.url), 'utf8');
    const e = { ...scene.eye };
    const m = murkOf(w, v.level, trial());
    const held = told(m, w, v.level, WINDS[0], e.x, e.z);
    // (`HazeRun` has a picture 16 by 9.)
    const size = [32, 18, 64] as const;
    const run = new HazeRun(src, { world: v.world, km: w.clearKm[v.level], up: e.y, look: e.look, sun: SUN, murk: held }, size);
    const mine = cellsOf(air, m, { ...e, aspect: 16 / 9 }, size);
    let light = 0;
    let through = 0;
    for (const [x, y] of [[3, 2], [16, 5], [29, 9], [8, 13], [22, 16]]) {
      const c = run.column(x, y, () => ({ cloud: 1, land: 1, land2: 1 }));
      for (let k = 0; k < size[2]; k++) {
        const at = ((k * size[1] + y) * size[0] + x) * 4;
        for (let q = 0; q < 3; q++) light = Math.max(light, Math.abs(mine.v[at + q] / c.slices[k][q] - 1));
        through = Math.max(through, Math.abs(mine.v[at + 3] - c.slices[k][3]));
      }
    }
    ok(light < 1e-4 && through < 1e-5, `the cells counted here are the game's own: their light within ${(light * 100).toExponential(0)} parts of 100 and what comes through within ${(through * 100).toExponential(0)}, over 320 cells with the trial's limit, banks and top in them`);
  }

  const natural = trial();
  const murk = murkOf(w, v.level, natural);
  const mean = [0, 0];
  let change = 0;
  for (const wind of WINDS) {
    told(murk, w, v.level, wind);
    const r = scene.ripple(murk, SIZES);
    mean[0] += r.steps[0] / WINDS.length;
    mean[1] += r.steps[1] / WINDS.length;
    change += r.change / WINDS.length;
  }
  const was = scene.ripple(murkOf(w, v.level, null), SIZES);
  const say = (s: readonly number[]): string => `${s[0].toFixed(2)} at High and ${s[1].toFixed(2)} at Low`;
  // Told to a hundredth, as what was promised is.
  const within = (a: number, most: number): boolean => Math.round(a * 100) <= Math.round(most * 100);
  ok(within(mean[0], v.most[0]) && within(mean[1], v.most[1]), `${v.says}: 95 pixels of 100 ripple by no more than ${say(mean)} of the screen's 255 steps (${say(v.most)} promised), where the haze as it was ripples by ${say(was.steps)}; the haze changes the picture there by ${change.toFixed(1)} steps, and by ${was.change.toFixed(1)} as it was`);
  ok(was.steps[0] > 1.5 * v.most[0] && was.steps[1] > 1.5 * v.most[1] && change > 1.5, 'and the count tells the two apart, with haze there to be counted');
  if (v === VIEWS[0]) {
    const none = murkOf(w, v.level, trial(NO_PARTS));
    told(none, w, v.level, WINDS[0]);
    const r = scene.ripple(none, SIZES);
    ok(r.steps.join() === was.steps.join() && r.change === was.change, 'with every part of the trial left out the count is that of the haze as it was, to the last bit');
  }
}

if (!all) console.log(`--   ${VIEWS.length - 1} of the ${VIEWS.length} views are not looked at in this run (npm run test:haze-views looks at them all)`);
console.log(`\nmurkNaturalViews: ${checks} checks passed`);
