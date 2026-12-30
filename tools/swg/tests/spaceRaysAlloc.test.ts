// Nothing made by a frame of the rays in a space zone (`spaceRays.ts`' `frame`: the dust round about found among a full zone's things and eased, the
// light worked, the sun's maps told, the grids of the shade round about put down, the thin rays' fan laid): flown past a station, through a nebula and a
// field strewn along a line and out into open space, the sun moving and going out behind a planet, in twelve fresh processes, two at a time.
//   node tools/swg/tests/spaceRaysAlloc.test.ts
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--alloc')) {
  const THREE = await import('three');
  const { HAZE_PASS } = await import('../../../src/sky/air/airApi.ts');
  const { SHAFT_SUN } = await import('../../../src/sky/air/airShafts.ts');
  const { spaceRaysOf } = await import('../../../src/sky/air/spaceRays.ts');
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const gc = (globalThis as unknown as { gc: (o?: unknown) => void }).gc;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  let sent = 0;
  const quiet = { shadowMap: { enabled: true }, compileComputeAsync: () => Promise.resolve(), compute: (n: unknown[]) => void (sent = n.length) };
  HAZE_PASS.stands = true;
  const rays = spaceRaysOf(quiet);
  const nebulae = Array.from({ length: 12 }, (_, i) => ({ at: [4000.5 + i * 900, 300.5, 0.5], radius: 700.5, facing: { colour: [0.9, 0.8, 0.4, 0.2] } }));
  const fields = Array.from({ length: 8 }, (_, i) => ({ at: [-3000.5 - i * 700, 0.5, 0.5], radius: 300.5, spline: i % 2 ? [[-3000.5 - i * 700, 0.5, 0.5], [-3600.5 - i * 700, 40.5, 700.5], [-3900.5, 0.5, 1400.5]] : [] }));
  rays.dust.lay({ nebulae, fields, stations: [{ x: 0.5, y: 0.5, z: 0.5, radius: 400.5 }], scenery: [{ x: 900.5, y: 0.5, z: 0.5, radius: 60.5 }] } as never);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  const map = () => ({ depthTexture: new THREE.DepthTexture(8, 8, THREE.FloatType) });
  const lights = [0, 1, 2].map(() => ({ position: new THREE.Vector3(300.6, 400.8, 200.2), target: { position: new THREE.Vector3(0.1, 0.2, 0.3) }, shadow: { map: map(), mapSize: new THREE.Vector2(2048, 2048), matrix: new THREE.Matrix4().makeScale(0.01, 0.01, 0.01), intensity: 1 } }));
  const light = { visible: true, intensity: 2.5, color: new THREE.Color(1, 0.9, 0.8), position: new THREE.Vector3(300.6, 400.8, 200.2), target: { position: new THREE.Vector3(0.1, 0.2, 0.3) } };
  SHAFT_SUN.node = { lights, maxFar: 700.5, camera: { reversedDepth: true } };
  SHAFT_SUN.light = light as never;
  let k = 0;
  let worked = 0;
  let still = 0;
  const step = (): void => {
    k = (k + 1) % 3000;
    camera.position.set(k * 9.3 - 14000.5, 20.5 + k * 0.01, 100.5 - k * 0.07);
    camera.rotation.set(0.001 * k, 0.0063 * k, 0);
    camera.updateMatrixWorld(true);
    const y = 0.4 + k / 12000;
    light.position.set(Math.sqrt(1 - y * y) * 400.5, y * 400.5, 0.1);
    lights[0].position.copy(light.position);
    lights[k % 3].shadow.matrix.elements[12] = k / 3001;
    // (Behind the planet for a while in every flight: its light goes down and comes back.)
    light.intensity = k % 700 < 600 ? 2.5 : 0.001 * (k % 7);
    rays.dust.time[0] += 1 / 61;
    sent = 0;
    rays.frame(camera);
    if (sent === 5 && rays.worked) worked++;
    else still++;
  };
  const n = 60000;
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10000; j++) step();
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
  console.log(JSON.stringify({ frame: clean === 0 ? 'no clean window' : worked > n && still > n / 10 ? best : `the rays did not stand (${worked}, ${still})` }));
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
    console.log(`FAIL a frame of the rays in space makes nothing in 12 of 12 fresh processes (${said})`);
    process.exit(1);
  }
  console.log(`ok   a frame of the rays in space makes nothing in 12 of 12 fresh processes (${said})\n\nspaceRaysAlloc: 1 checks passed`);
}
