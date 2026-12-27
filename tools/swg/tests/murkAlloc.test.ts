// Nothing made by a frame of the murk's numbers (`murkNodes.ts`' `MurkHeld.write`): the camera moving, the wind blowing, the weather and every
// slider a frame reads moving with them, in twelve fresh processes, two at a time.
//   node tools/swg/tests/murkAlloc.test.ts
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--alloc')) {
  const { MURK } = await import('../../../src/sky/air/murkApi.ts');
  const { MurkHeld } = await import('../../../src/sky/air/murkNodes.ts');
  const { worldRecord } = await import('../../../src/sky/air/airParams.ts');
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const gc = (globalThis as unknown as { gc: (o?: unknown) => void }).gc;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  const held = new MurkHeld();
  const eye = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.5, 0.5, 0.5, 1]);
  const air = worldRecord('naboo');
  const wind = new Float64Array([8.1e6 + 0.5, -6.4e6 + 0.5]);
  MURK.on = true;
  let k = 0;
  const step = (): void => {
    k = (k + 1) % 1000;
    eye[12] = k * 3.3;
    eye[14] = 100.5 - k * 1.7;
    wind[0] += 0.07;
    wind[1] -= 0.03;
    MURK.levels[0] = 1 - k / 1000;
    MURK.levels[1] = k / 1000;
    MURK.strength = 0.5 + k / 2000;
    MURK.heightM = 300.5 + k / 10;
    MURK.sightKm = 0.6 + k / 49;
    MURK.patches = k / 1001;
    // (These two move the patches' own place, by another way each; they stand still between.)
    if (k % 8 === 0) MURK.sizeKm = 0.6 + k / 300;
    if (k % 8 === 4) MURK.drift = 0.1 + k / 400;
    held.write(eye, air, wind);
  };
  const n = 200000;
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 30000; j++) step();
    await turn();
  }
  let best = Number.NaN;
  let clean = 0;
  for (let tries = 0; tries < 12 && clean < 3; tries++) {
    for (let i = 0; i < n / 5; i++) step();
    gc({ type: 'minor' });
    await turn();
    await turn();
    const c0 = collections;
    const b = young();
    for (let i = 0; i < n; i++) step();
    const a = young();
    await turn();
    await turn();
    if (collections === c0) {
      const per = (a - b) / n;
      best = clean === 0 ? per : Math.min(best, per);
      clean++;
    }
  }
  console.log(JSON.stringify({ frame: clean === 0 ? 'no clean window' : best }));
  process.exit(0);
} else {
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
  const said = runs.map((x) => (typeof x === 'number' ? `${x.toFixed(3)} B` : x)).join(', ');
  if (!runs.every((x) => typeof x === 'number' && x < 0.5)) {
    console.log(`FAIL a frame of the murk's numbers makes nothing in 12 of 12 fresh processes (${said})`);
    process.exit(1);
  }
  console.log(`ok   a frame of the murk's numbers makes nothing in 12 of 12 fresh processes (${said})\n\nmurkAlloc: 1 checks passed`);
}
