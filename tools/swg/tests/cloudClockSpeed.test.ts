// The clouds' clock speed (4 December, his go: "the cloud clock speed slider"; `cloudRun.ts`' `cloudClockStep` and `CLOUD_CLOCK`, the
// world's hand-over in `world.ts`, the weather's `wallClock`). Every check runs the game's own code; what only the world and the weather
// hold is pinned as text.
//   1. the fast-forward key: holding T runs the day's hour alone (the day's `update` takes it); the clouds read the weather's clock, which
//      never takes it, so the key does not speed the clouds and the slider is needed;
//   2. the rule: at a speed of 1 the clouds' clock is the clock they read, to the bit; past 1 it runs that many times real time from where
//      it stood, with no jump at a change of speed, in the lab's held clock too; back at 1 it is the shared moment at once;
//   3. the dial: on the march's shelf after the flight flip's, 1 to 60 from 1, set and copied through the console's own setter;
//   4. the wiring: the world hands the clouds both readings where it handed them the clock (each frame and at an arrival); the weather
//      keeps the very reading its own clock is worked from; nothing of it reaches the network.
//
// Run: node tools/swg/tests/cloudClockSpeed.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_CLOCK, CLOUD_IN, cloudClockStep } from '../../../src/sky/clouds/cloudRun.ts';
import { CLOUD_TUNE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { movedArgs, readDials, resetDials } from '../../../src/ui/dials.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const T = CLOUD_TUNE;

// ------------------------------------------------------------------------------------------------ 1. the fast-forward key
{
  const main = src('src/main.ts');
  const world = src('src/world/world.ts');
  const day = src('src/world/daycycle.ts');
  const weather = src('src/world/weather.ts');
  ok(/this\.day\.update\(dt, fastTime\);/.test(world) && /update\(dt: number, fast: boolean\): void \{/.test(day) && /fast \? dt \/ dayTune\.fastDaySeconds/.test(day), "the fast-forward key reaches the day's own step alone (its hour runs a whole day in `fastDaySeconds`)");
  const up = weather.slice(weather.indexOf('  update(dtIn: number, playerPos: THREE.Vector3, ctx: WeatherWorldContext): void {'));
  ok(up.length > 0 && !/fast/.test(up.slice(0, up.indexOf('\n  }\n'))) && /fastTime/.test(main + world), "the weather's step never hears of it, and the clouds read the weather's clock: the key does not speed the clouds");
}

// ------------------------------------------------------------------------------------------------ 2. the rule
{
  const K = CLOUD_CLOCK;
  const I = CLOUD_IN;
  T.clockSpeed = 1;
  let exact = true;
  for (const c of [1_796_000_000.375, 0.5, 31_536_000.0625, 1_795_988_000]) {
    K[0] = c;
    K[1] = c + 777.25;
    cloudClockStep();
    exact &&= Object.is(I.tau, c);
  }
  ok(exact, "at a speed of 1 the clouds' clock is the clock they read, to the bit (today's)");
  K[0] = 1_796_000_000.5;
  K[1] = 1_796_000_100.25;
  cloudClockStep();
  const at1 = I.tau;
  T.clockSpeed = 30;
  cloudClockStep();
  const at30 = I.tau;
  K[0] += 2;
  K[1] += 2;
  cloudClockStep();
  const after = I.tau;
  ok(at30 === at1 && Math.abs(after - at30 - 60) < 1e-6, `taken at 30, the clouds' clock goes on from where it stood (${(at30 - at1).toFixed(6)} s) and runs 60 s in two real seconds (${(after - at30).toFixed(6)})`);
  T.clockSpeed = 5;
  cloudClockStep();
  const at5 = I.tau;
  K[1] += 3;
  K[0] += 3;
  cloudClockStep();
  ok(Math.abs(at5 - after) < 1e-6 && Math.abs(I.tau - at5 - 15) < 1e-6, 'moved to 5 it takes up from where the clock stood, and runs 15 s in three real seconds');
  // The lab holds the weather's clock (its timeScale 0): real time still runs, so the clouds do.
  const held = K[0];
  const t0 = I.tau;
  for (let i = 0; i < 10; i++) {
    K[1] += 0.5;
    cloudClockStep();
  }
  ok(K[0] === held && Math.abs(I.tau - t0 - 25) < 1e-6, "under the lab's held clock the clouds still run at the speed times real time (25 s in five)");
  T.clockSpeed = 1;
  cloudClockStep();
  ok(Object.is(I.tau, K[0]) && K[2] === 1, 'back at 1 the clouds stand at the shared moment again at once');
  T.clockSpeed = 2;
  cloudClockStep();
  ok(Object.is(I.tau, K[0]), 'taken again later it starts from the shared moment, never from where the last run left the clock');
  T.clockSpeed = 1;
  cloudClockStep();
}

// ------------------------------------------------------------------------------------------------ 3. the dial
{
  const groups = marchDialGroups();
  const march = groups.find((g) => g.title === 'The march')!;
  const keys = march.dials.map((d) => d.key);
  const at = keys.indexOf('tune.march.clockSpeed');
  // (Step 6's light reads stand after it, then step 6b's march bands, then row 24a's light bake's three dials, the shelf's last: its
  // other three stand in the clouds' shadows' group since row 24a's close; the clouds' consolidation, C1.4 and C1.6, put the bake's wall
  // clock, its keeping through a resize or a gap and its pace after a cut after its period.)
  ok(at === keys.length - 9 && keys.slice(at + 5).join() === 'tune.march.bakePeriod,tune.march.bakeRealClock,tune.march.bakeKeep,tune.march.bakeFirstSweeps' && keys[at - 1] === 'tune.march.raisedStepsHorizon' && keys[at + 1] === 'tune.march.lightCone' && keys[at + 2] === 'tune.march.marchBands' && keys[at + 3] === 'tune.march.lightBake', "the clock's speed stands after the flight flip's dials, before step 6's light reads, step 6b's march bands and row 24a's light bake");
  const speed = march.dials[at] as Any;
  ok(speed.kind === 'number' && speed.label === 'Cloud clock speed' && speed.min === 1 && speed.max === 60 && speed.get() === 1 && speed.unit === '×', 'Cloud clock speed runs 1 to 60 from 1 (real time)');
  const set = { helper: 'clouds', groups, shipped: readDials(groups) };
  speed.set(12.5);
  ok(T.clockSpeed === 12.5 && movedArgs(set) === '{ tune: { march: { clockSpeed: 12.5 } } }', 'its slider sets it through the console\'s own setter, and the copied line says so');
  T.clockSpeed = 1;
  ok(tuneMarch({ clockSpeed: 12.5 }).length === 0 && T.clockSpeed === 12.5, 'the console reads that line back');
  ok(tuneMarch({ clockSpeed: 0.5 }).length === 1 && T.clockSpeed === 1 && tuneMarch({ clockSpeed: 90 }).length === 1 && T.clockSpeed === 60, 'and holds the speed to 1 to 60');
  resetDials(set);
  ok(T.clockSpeed === 1, 'Reset all puts it back at real time');
}

// ------------------------------------------------------------------------------------------------ 4. the wiring
{
  const w = src('src/world/world.ts');
  ok(/const K = cl\.clock;\s*K\[0\] = this\.weather\.windClock;\s*K\[1\] = this\.weather\.wallClock;\s*cl\.clockStep\(\);/.test(w) && /cl\.clock\[0\] = this\.weather\.windClock > 1e6 \? this\.weather\.windClock : wall;\s*cl\.clock\[1\] = this\.weather\.wallClock > 1e6 \? this\.weather\.wallClock : wall;\s*cl\.clockStep\(\);/.test(w) && !/I\.tau = this\.weather\.windClock|input\.tau = this\.weather/.test(w), 'the world hands the clouds both readings where it handed them the clock, each frame and at an arrival, and writes their clock nowhere else');
  const we = src('src/world/weather.ts');
  ok(/const wall = sharedClock\.walkSeconds\(\);\s*this\.wallClock = wall;\s*const clock = consoleClock\(wall, this\.clockBase, this\.realBase, this\.timeScale, this\.offsetSeconds\);\s*this\.windClock = clock;/.test(we) && /return consoleClock\(sharedClock\.walkSeconds\(\), this\.clockBase, this\.realBase, this\.timeScale, this\.offsetSeconds\);/.test(we), "the weather's clock is worked from the very reading it keeps as real time, by its own rule (`clockSeconds`')");
  ok(/clock: CLOUD_CLOCK, clockStep: cloudClockStep,/.test(src('src/core/gpu/start.ts')), "the runtime hands the world the clouds' clock and its step");
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|mjs|js)$/.test(n)) files.push(p);
    }
  };
  walk(join(root, 'src', 'net'));
  walk(join(root, 'server'));
  const named = files.filter((f) => /clockSpeed|CLOUD_CLOCK|cloudClockStep|wallClock/.test(readFileSync(f, 'utf8')));
  ok(files.length > 10 && named.length === 0, `no file of the network's (${files.length}) names the clouds' clock or its speed: it is this machine's alone`);
}

console.log(`\ncloudClockSpeed: ${checks} checks passed`);
