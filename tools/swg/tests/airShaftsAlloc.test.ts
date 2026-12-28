// Nothing made by a frame of the air's tables with the light shafts standing in the haze (`airTables.ts`' `frame`: the sun's maps told, the grids
// of the shade round about put down, the strength worked, the thin rays' fan laid and the long ones'): the eye walking and turning, the sun and the
// strength moving, the light gone and back, a second sun up and down, in twelve fresh processes, two at a time.
//   node tools/swg/tests/airShaftsAlloc.test.ts
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--alloc')) {
  const THREE = await import('three');
  const { AIR, HAZE_PASS } = await import('../../../src/sky/air/airApi.ts');
  const { makeAirTables } = await import('../../../src/sky/air/airTables.ts');
  const { worldRecord } = await import('../../../src/sky/air/airParams.ts');
  const { SHAFTS, SHAFTS_NOW, SHAFT_SUN } = await import('../../../src/sky/air/airShafts.ts');
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const gc = (globalThis as unknown as { gc: (o?: unknown) => void }).gc;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  let sent = 0;
  const quiet = { shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileComputeAsync: () => Promise.resolve(), compute: (n: unknown[]) => void (sent = n.length) };
  HAZE_PASS.stands = true;
  SHAFTS.on = true;
  const t = makeAirTables(quiet as never, worldRecord('naboo'));
  AIR.tables = t;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  const map = () => ({ depthTexture: new THREE.DepthTexture(8, 8, THREE.FloatType) });
  const lights = [0, 1, 2].map(() => ({ position: new THREE.Vector3(300.6, 400.8, 200.2), target: { position: new THREE.Vector3(0.1, 0.2, 0.3) }, shadow: { map: map(), mapSize: new THREE.Vector2(2048, 2048), matrix: new THREE.Matrix4().makeScale(0.01, 0.01, 0.01), intensity: 1 } }));
  const light = { visible: true, position: new THREE.Vector3(0.6, 0.64, 0.48), target: { position: new THREE.Vector3(0.001, 0.001, 0.001) } };
  SHAFT_SUN.node = { lights, maxFar: 320.5, camera: { reversedDepth: true } };
  SHAFT_SUN.light = light;
  AIR.frame.sunDir.set(0.6, 0.64, 0.48);
  // A land that throws a shade, for the long rays: the words of its heights are all the tables ask of it, and both suns are walked for.
  const { GPU } = await import('../../../src/core/gpuSwitch.ts');
  const { LAND_U } = await import('../../../src/world/landShadow/landRules.ts');
  const { StorageBufferAttribute } = await import('three/webgpu');
  const words = { list: new StorageBufferAttribute(new Uint32Array(4), 1), count: 4, beyond: 4 };
  const card = { words };
  (GPU as { rt: unknown }).rt = { land: () => card, bundles: { relight() {} } };
  AIR.frame.sun2 = true;
  AIR.frame.sun2Dir.set(0.8, 0.6, 0.001);
  LAND_U.suns[0].a.set(1, 0, 1, 1);
  LAND_U.suns[1].a.set(1, 0, 0.75, 1);
  await t.standLand();
  let k = 0;
  let shafts = 0;
  let long = 0;
  const step = (): void => {
    k = (k + 1) % 1000;
    camera.position.set(k * 3.3, 20.5 + k * 0.01, 100.5 - k * 1.7);
    camera.rotation.set(0.001 * k, 0.0063 * k, 0);
    camera.updateMatrixWorld(true);
    const y = 0.4 + k / 4000;
    const x = Math.sqrt(1 - y * y);
    AIR.frame.sunDir.set(x, y, 0);
    light.position.set(x, y, 0);
    lights[0].position.set(x * 400.5, y * 400.5, 0.1);
    LAND_U.suns[0].a.z = y / x;
    // (The second sun under the horizon now and then: its lines are left out of the work.)
    AIR.frame.sun2Dir.y = k % 100 < 50 ? 0.6 : -0.2;
    lights[k % 3].shadow.matrix.elements[12] = k / 1001;
    SHAFTS.strength = 0.5 + k / 700;
    // (The sun's light gone and back, the maps with it. The page's switches lay the volume again, which makes pictures: no frame of play does it.)
    light.visible = k % 100 < 90;
    t.frame(camera);
    // (Seven with the thin rays' work and the long ones' among them.)
    if (sent === 7) shafts += SHAFTS_NOW.sun > 0.5 ? 1 : 0;
    if (long < n && (t as unknown as { long: { on: { x: number } } }).long.on.x > 0.5) long++;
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
  console.log(JSON.stringify({ frame: clean === 0 ? 'no clean window' : shafts > n && long === n ? best : `the shafts or their rays did not stand (${shafts}, ${long})` }));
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
    console.log(`FAIL a frame of the air with the shafts in it makes nothing in 12 of 12 fresh processes (${said})`);
    process.exit(1);
  }
  console.log(`ok   a frame of the air with the shafts in it makes nothing in 12 of 12 fresh processes (${said})\n\nairShaftsAlloc: 1 checks passed`);
}
