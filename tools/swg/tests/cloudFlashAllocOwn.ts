// The frame of the storms' lightning makes nothing: which of forty storms flashes, its row for the clouds (`flashStep`), the land's sky light lifted and put back
// with the second light and the leaves' own (`LandFlash`), at an hour that runs from noon into the night, the storms growing, grown and raining out in turn, the big one among them. The least of three clean windows of
// 60,000 frames. Not a test itself: `cloudFlashAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { CLOUD_GLOW } from '../../../src/sky/clouds/cloudGlow.ts';
import { FLASH_IN, FLASH_LAND, FLASH_TUNE, flashStep } from '../../../src/sky/clouds/cloudFlash.ts';
import { CLOUD_LAYER_VEC4 } from '../../../src/sky/clouds/cloudLayers.ts';
import { STORM_LIST, STORM_LIST_FLOATS, STORM_LIST_N } from '../../../src/sky/clouds/cloudStormTable.ts';
import { LAND_FLASH_IN, LandFlash } from '../../../src/world/landFlash.ts';

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const STACK = new Float32Array(CLOUD_LAYER_VEC4 * 4 * 8);
STACK[0] = 900.5;
STACK[CLOUD_LAYER_VEC4 * 4] = 1400.25;
const STORMS = 40;
STORM_LIST_N[0] = STORMS;
for (let i = 0; i < STORMS; i++) STORM_LIST.set([i % 2, 70000 * Math.sin(i * 2.4) * Math.sqrt(i / 40) + 0.5, 70000 * Math.cos(i * 2.4) * Math.sqrt(i / 40) + 0.5, 0.31, 2, 0.4 + 0.015 * i, 11000.5, 0, 0, 0, 1, 0, (i * 7919 + 13) >>> 0, i === 7 ? 1 : 0], i * STORM_LIST_FLOATS);
const land = new LandFlash();
const hemi = new THREE.HemisphereLight(0xbcd3e8, 0x35302a, 1.1);
const sun = new THREE.DirectionalLight(0xffeedd, 2.2);
const fill = new THREE.DirectionalLight(0x8899cc, 0.4);
fill.position.set(-100.5, 140.5, 32.25);
fill.target.position.set(39.5, 0.25, 32.25);
const leaves = { ambient: new THREE.Vector3(0.21, 0.24, 0.31), tangent: new THREE.Vector3(0.33, 0.31, 0.29) };
FLASH_TUNE.often = 1.5;

const st = new Float64Array(5);
st[0] = Date.UTC(2026, 11, 26, 12) / 1000 + 0.5;
function frame(): void {
  st[0] += 0.0166;
  const t = st[0];
  FLASH_IN.t = t;
  FLASH_IN.camX = 1000.5 + 300 * Math.sin(t * 0.21);
  FLASH_IN.camY = 2000.5 + 900 * Math.sin(t * 0.05);
  FLASH_IN.camZ = -2000.5 + 300 * Math.cos(t * 0.19);
  for (let i = 0; i < STORMS; i++) {
    const o = i * STORM_LIST_FLOATS;
    STORM_LIST[o + 1] += 0.13;
    STORM_LIST[o + 2] -= 0.09;
    if (STORM_LIST[o + 1] > 71000) STORM_LIST[o + 1] -= 142000.5;
    if (STORM_LIST[o + 2] < -71000) STORM_LIST[o + 2] += 142000.5;
    // (One in seven grows, one in seven rains out, each in its turn.)
    const turn = (i + Math.floor(t / 90)) % 7;
    STORM_LIST[o + 4] = turn === 0 ? 1 : turn === 1 ? 3 : 2;
  }
  flashStep(STACK);
  if (CLOUD_GLOW.flashes > 0) {
    st[1] += 1;
    st[2] += CLOUD_GLOW.flash[7];
  }
  const day = 0.5 + 0.49 * Math.sin(t * 0.01);
  hemi.intensity = 1e-4 + day;
  hemi.color.r = 0.4 * day + 0.01;
  leaves.ambient.x = 0.2 * day + 0.03;
  sun.intensity = 1e-5 + 3 * day;
  if (FLASH_LAND[0] > 0) {
    LAND_FLASH_IN.share = FLASH_LAND[0];
    LAND_FLASH_IN.sunUp = day - 0.3;
    LAND_FLASH_IN.depth = 0;
    if (day < 0.1) LAND_FLASH_IN.depth = 7.5;
    LAND_FLASH_IN.closed = 0;
    LAND_FLASH_IN.wayX = FLASH_LAND[1];
    LAND_FLASH_IN.wayY = FLASH_LAND[2];
    LAND_FLASH_IN.wayZ = FLASH_LAND[3];
    LAND_FLASH_IN.leans = 1;
    land.lift(hemi, sun, fill, leaves);
    st[3] += hemi.color.g + leaves.ambient.y + fill.color.g;
  }
  land.drop(hemi, fill, leaves);
}
function frames(k: number): void {
  for (let i = 0; i < k; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
async function measure(warm: number): Promise<{ made: number; scavenges: number }> {
  frames(warm);
  let best = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    frames(2000);
    for (let i = 0; i < 10; i++) await tick();
    (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
    await tick();
    await tick();
    await tick();
    scavenges = 0;
    const before = young();
    frames(N);
    const made = young() - before;
    await tick();
    if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
    if (best.scavenges === 0 && best.made <= 0) break;
  }
  return best;
}
frames(4000);
st[1] = st[2] = st[3] = 0;
const t0 = performance.now();
frames(20_000);
const us = ((performance.now() - t0) * 1000) / 20_000;
const seen = Array.from(st);
const on = await measure(20_000);
console.log(JSON.stringify({ frames: N, made: on.made, scavenges: on.scavenges, lit: seen[1] / 20_000, land: seen[3] / 20_000, us }));
process.exit(0);
