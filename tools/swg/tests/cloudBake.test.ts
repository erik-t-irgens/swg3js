// Row 24a's items 3 to 6 (the light bake's brief, `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`): the bake's pure part and
// its wiring. Every check runs the game's own code, or reads its source where node builds no WGSL.
//   1. the layout: each grid's every slice written by exactly one channel's texel (the seams' one shared slice twice, the same cell), and
//      a filtered tap (`bakePartOf`) never weighs a texel no slice of its grid is written to; a stored cell's place in its window;
//   2. the cadence (`bakeFrame`): the grids whole every period by the clock at 24, 60 and 165 frames a second, no row older than a period
//      and a frame; valid after two whole sweeps; the edges a moved centre brings in handed over that frame; every reset the brief names;
//   3. the floor, the live steps, the programs the dials ask for and the device's room; the dials on the shelf;
//   4. the march's and the computes' wiring: today's program binds nothing new, a bake program reads the bake once after its live steps,
//      the cell's density is the light steps' own code, the depth compute's kinds are the layout's, the light's dispatch follows them;
//   5. a cell's reads toward the light, the depth compute's own lines run over the march walk's stand-in of TSL (`marchWalk.ts`): how many
//      and where at every sun, where G's line ends, and G through a stand-in sky at a low sun against a fine march; a fixed 32 put back
//      for G's count (square blocks of light and dark across the clouds under a low sun, seen on 22 December) fails both;
//   6. the grids ride the wind of the lowest drawn layer: over the game's own drifting sky (`cloudRun.ts`) every kept cell of both grids
//      stands on the cloud it was baked from, whichever layer frames them; another layer the lowest starts them again; a jump of the drift
//      takes the cells along; a still wind is the base to the bit; the grids left standing on the ground fail it.
// Run: node tools/swg/tests/cloudBake.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { atBase } from './atBase.ts';
import { KITS, MARCH_TEXT, Nd, standInMakers } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
/** The tip the clouds' consolidation's wave C1 started from: the bake's cadence as it stood there, loaded out of git. */
const C1_BASE = '85b8ff2a62fc0712899e2ca3c2dcca8beec7623a';
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

const B = await import('../../../src/sky/clouds/cloudBake.ts');
const { JUMP_NUM } = await import('../../../src/sky/clouds/cloudJump.ts');
const TU = await import('../../../src/sky/clouds/cloudTune.ts');
const LIM = await import('../../../src/core/gpu/gpuLimits.ts');
const MA = await import('../../../src/sky/clouds/cloudMarch.ts');
const DI = await import('../../../src/sky/clouds/cloudDials.ts');

// ------------------------------------------------------------------------------------------------ 1. the layout
{
  const N = B.BAKE_GRIDS.near.slices;
  const F = B.BAKE_GRIDS.far.slices;
  ok(B.BAKE_HEIGHT === 13_000 && B.BAKE_GRIDS.near.cell * N === B.BAKE_HEIGHT && B.BAKE_GRIDS.far.cell * F === B.BAKE_HEIGHT, 'both grids stand 13 km (104 near slices of 125 m, 26 far of 500 m)');
  const out = new Float64Array(2);
  const nearD = new Array(N).fill(0);
  const farD = new Array(F).fill(0);
  for (let c = 0; c < 4; c++)
    for (let k = 0; k < B.BAKE_D.depth; k++) {
      B.bakeDTexelOf(c, k, out);
      if (out[0] === 0) nearD[out[1]]++;
      else if (out[0] === 1) farD[out[1]]++;
    }
  const seamsD = nearD.map((v, s) => (v === 2 ? s : -1)).filter((s) => s >= 0);
  ok(nearD.every((v) => v >= 1 && v <= 2) && farD.every((v) => v === 1) && seamsD.join() === '35,70', `the densities' picture holds every near slice (the seams ${seamsD.join(' and ')} twice: a channel's last and the next one's first, so a tap never spans two) and every far slice once`);
  const nR = new Array(N).fill(0);
  const fR = new Array(F).fill(0);
  const fO = new Array(F).fill(0);
  const fG = new Array(F).fill(0);
  for (let c = 0; c < 4; c++)
    for (let k = 0; k < B.BAKE_R.depth; k++) {
      B.bakeRTexelOf(c, k, out);
      const a = [nR, fR, fO, fG][out[0]];
      if (a) a[out[1]]++;
    }
  ok(nR.every((v) => v >= 1 && v <= 2) && nR.filter((v) => v === 2).length === 1 && fR.every((v) => v === 1) && fO.every((v) => v === 1) && fG.every((v) => v === 1), "the depths' picture holds every near R (one seam twice) and every far R, O and G once");
  // (The light's picture holds the depths' cells where they stand: a channel's slice made light is the same channel's slice.)
  ok(B.BAKE_L.depth === B.BAKE_R.depth && B.BAKE_L.nearStride === B.BAKE_R.nearStride && B.BAKE_L.nearParts === B.BAKE_R.nearParts && B.BAKE_L.cloudsAt === B.BAKE_R.farOAt && B.BAKE_L.cloudsAt >= F + 1 && B.BAKE_L.cloudsAt + F <= B.BAKE_L.depth, "the light's picture is laid out as the depths' is, the near grid's own part in the same two channels, slice for slice; the clouds' own stretch of the far channels stands past the ground's with a slice between, inside the picture (which channel holds what: `cloudSun.test.ts`, over the bake's and the readers' own lines)");
  ok(Math.round((256 * 256 * (B.BAKE_D.depth + B.BAKE_R.depth + B.BAKE_L.depth) * 8) / 1e6) <= 75, "the three pictures are some 75 MB of half floats (two of them 47, the brief's 'about 45 MB', his 'fine'; the light's 28 since the shadows' edges were made soft)");
  // A filtered tap: the two slices it weighs are both written slices of its grid in the channel it chose, and the place is the slice asked.
  const part = { c: 0, z: 0 };
  let bad = '';
  const tapOk = (w: number, slices: number, stride: number, parts: number, depth: number, off: number, texel: (c: number, k: number, o: Float64Array) => void, kind: number) => {
    B.bakePartOf(JUMP_NUM, w, slices, stride, parts, depth, off, part);
    const local = part.z * depth - 0.5;
    const k0 = Math.floor(local);
    const fk = local - k0;
    const wc = Math.min(Math.max(w, 0), slices - 1);
    for (const [k, wt] of [[k0, 1 - fk], [k0 + 1, fk]] as const) {
      if (wt <= 0) continue;
      texel(part.c, k, out);
      if (out[0] !== kind) bad ||= `w ${w}: channel ${part.c} depth ${k} holds kind ${out[0]}`;
    }
    texel(part.c, k0, out);
    if (Math.abs(out[1] + fk - wc) > 1e-9) bad ||= `w ${w}: read slice ${out[1] + fk}, asked ${wc}`;
  };
  for (let w = -3; w <= N + 2; w += 0.0625) tapOk(w, N, B.BAKE_D.nearStride, B.BAKE_D.nearParts, B.BAKE_D.depth, 0, B.bakeDTexelOf, 0);
  for (let w = -3; w <= F + 2; w += 0.03125) tapOk(w, F, F, 1, B.BAKE_D.depth, 0, (c, k, o) => (B.bakeDTexelOf(c + 3, k, o), (o[0] = o[0] === 1 ? 1 : -1)), 1);
  for (let w = -3; w <= N + 2; w += 0.0625) tapOk(w, N, B.BAKE_R.nearStride, B.BAKE_R.nearParts, B.BAKE_R.depth, 0, B.bakeRTexelOf, B.BAKE_KIND.nearR);
  for (let w = -3; w <= F + 2; w += 0.03125) tapOk(w, F, F, 1, B.BAKE_R.depth, 0, (c, k, o) => B.bakeRTexelOf(c + B.BAKE_R.farR, k, o), B.BAKE_KIND.farR);
  for (let w = -3; w <= F + 2; w += 0.03125) tapOk(w, F, F, 1, B.BAKE_R.depth, B.BAKE_R.farOAt, (c, k, o) => B.bakeRTexelOf(c + B.BAKE_R.farO, k, o), B.BAKE_KIND.farO);
  ok(bad === '', `every filtered tap of every grid's stretch weighs only its own grid's written slices, at the slice asked, clamped at the floor and the top${bad ? `: ${bad}` : ''}`);
  let rb = '';
  for (let cm = 0; cm < 256; cm += 17)
    for (let n = -128; n <= 127; n++) {
      const abs = cm + 256 * 7 + n;
      const i = abs % 256;
      if (B.bakeRelOf(i, cm) !== n) rb ||= `centre ${cm}, offset ${n}`;
    }
  ok(rb === '', `a stored cell's lattice offset from its window's centre is read back whole within -128 to 127 (the window the edges keep)${rb ? `: ${rb}` : ''}`);
}

// ------------------------------------------------------------------------------------------------ 2. the cadence
const I = B.BAKE_IN;
const O = B.BAKE_OUT;
const L = B.BAKE_LINES;
const frameAt = (dt: number, x: number, z: number, o: { reset?: boolean; floor?: number; reach?: number; sc?: number; light?: [number, number, number]; period?: number } = {}) => {
  I[0] = dt;
  I[1] = x;
  I[2] = z;
  I[3] = o.reset ? 1 : 0;
  I[4] = o.sc ?? 1;
  I[5] = o.floor ?? 500;
  I[6] = o.reach ?? 1800;
  const l = o.light ?? [0.6, 0.64, 0.48];
  I[7] = l[0];
  I[8] = l[1];
  I[9] = l[2];
  I[10] = o.period ?? 2;
  B.bakeFrame();
};
{
  for (const fps of [24, 60, 165]) {
    B.bakeReset();
    const dt = 1 / fps + 0.0003;
    const last = new Float64Array(256).fill(-1);
    let worst = 0;
    let validAt = -1;
    let t = 0;
    for (let f = 0; f < fps * 12; f++) {
      frameAt(dt, 100.25, -50.5);
      t += dt;
      for (let q = 0; q < O[0]; q++) {
        if (L[q * 2] !== 0) continue;
        const r = L[q * 2 + 1];
        if (last[r] >= 0 && t > 3) worst = Math.max(worst, t - last[r]);
        last[r] = t;
      }
      if (validAt < 0 && O[1] > 0.5) validAt = t;
    }
    ok(worst <= 2 + 2 * dt && worst >= 2 - 2 * dt && validAt >= 4 - 2 * dt && validAt <= 4 + 2 * dt, `at ${fps} frames a second every row is baked again every ${worst.toFixed(3)} s (the period, 2 s, within a frame) and the grids are valid after two whole sweeps (${validAt.toFixed(3)} s)`);
  }
  // The edges: a centre moved a cell on hands over the rows and columns that came in, that frame, on top of the sweep's share.
  B.bakeReset();
  for (let f = 0; f < 300; f++) frameAt(1 / 60, 1000, 2000);
  ok(O[1] > 0.5, 'standing still, valid');
  const cell = 125;
  frameAt(1 / 60, 1000 + cell * 3, 2000 - cell);
  const got = new Set<string>();
  for (let q = 0; q < O[0]; q++) got.add(`${L[q * 2]}:${L[q * 2 + 1]}`);
  const ni = Math.floor((1000 + cell * 3) / cell);
  const nj = Math.floor((2000 - cell) / cell);
  const want: string[] = [];
  for (let c = ni + 128 - 3; c <= ni + 127; c++) want.push(`1:${((c % 256) + 256) % 256}`);
  want.push(`0:${(((nj - 128) % 256) + 256) % 256}`);
  ok(O[1] > 0.5 && want.every((w) => got.has(w)), `a move of three near cells east and one south hands over the three columns and the row that came into the near window that frame (${want.join(', ')}), the grids still valid`);
  const resets = (name: string, o: Parameters<typeof frameAt>[3], x = 1000 + cell * 3, z = 2000 - cell) => {
    B.bakeReset();
    for (let f = 0; f < 300; f++) frameAt(1 / 60, 1000 + cell * 3, 2000 - cell);
    const was = O[1];
    frameAt(1 / 60, x, z, o);
    const now = O[1];
    let back = -1;
    // (A reset is the frame's alone; a moved reach, floor, scale or light stays where it moved.)
    const after = { ...o, reset: false };
    for (let f = 0; f < 600 && back < 0; f++) {
      frameAt(1 / 60, x, z, after);
      if (O[1] > 0.5) back = f;
    }
    return was > 0.5 && now < 0.5 && back > 200;
  };
  ok(resets('reset', { reset: true }), 'an arrival or a cut (the caller\'s reset) makes the grids invalid until two sweeps');
  ok(resets('reach', { reach: 2400 }), 'the light\'s reach moved, the same');
  ok(resets('floor', { floor: 1000 }), 'the floor moved (a layer laid lower or higher), the same');
  ok(resets('scale', { sc: 1.25 }), 'the clouds\' scale moved, the same');
  ok(resets('light', { light: [-0.6, 0.64, -0.48] }), 'the light handed over (the sun to the moon at dusk), the same');
  ok(resets('jump', {}, 1000 + cell * 80, 2000), 'a jump of a quarter of the near grid in a frame, the same');
  ok(!resets('slow light', { light: [0.6005, 0.6397, 0.4795] }), 'the sun\'s own slow move is no reset');
  // Row 24a's close: the quick first sweep. Behind the loading screen (`BAKE_IN[15]`) a frame that finds the grids not valid has both
  // baked whole (`BAKE_OUT[7]`, the GPU's `wholeNow`) in place of its lines and answers them valid that frame; valid already, or in
  // play, it does nothing, the cadence's sweep as it was.
  B.bakeReset();
  I[15] = 1;
  frameAt(1 / 60, 1000, 2000);
  const quickWhole = O[7] > 0.5 && O[1] > 0.5 && O[0] === 0;
  frameAt(1 / 60, 1000, 2000);
  const quickOnce = O[7] < 0.5 && O[1] > 0.5 && O[0] > 0;
  frameAt(1 / 60, 1000, 2000, { reset: true });
  const quickAgain = O[7] > 0.5 && O[1] > 0.5;
  I[15] = 0;
  B.bakeReset();
  frameAt(1 / 60, 1000, 2000);
  const inPlay = O[7] < 0.5 && O[1] < 0.5;
  ok(quickWhole && quickOnce && quickAgain && inPlay, 'behind the loading screen the grids not valid are baked whole in one frame and valid at once, once (a reset there bakes them whole again); in play the sweep is the cadence\'s');
  // The clouds' consolidation, C1.4: the bake on the wall clock, a switch (`bakeRealClock`, off). The app hands the game's step capped at
  // 50 ms (`BAKE_IN[0]`) and the real interval beside it (`[16]`); the switch (`[17]`) says which the share reads. Run against the
  // cadence as it stood at 85b8ff2, loaded out of git, fed the same capped step, with the clock pinned (each frame the same interval).
  {
    const OLD = await atBase('src/sky/clouds/cloudBake.ts', C1_BASE);
    const seqOf = (M: typeof B, fps: number, seconds: number, wall: number, real: number): string => {
      M.bakeReset();
      const II = M.BAKE_IN;
      const parts: number[] = [];
      const frames = Math.round(fps * seconds);
      for (let f = 0; f < frames; f++) {
        II[0] = Math.min(0.05, 1 / fps);
        II[1] = 1000.5 + f * 0.3;
        II[2] = 2000.25;
        II[3] = f === 0 ? 1 : 0;
        II[4] = 1;
        II[5] = 500;
        if (f === 0) II[6] = 1800;
        II[7] = 0.6;
        II[8] = 0.64;
        II[9] = 0.48;
        II[10] = 2;
        II[15] = 0;
        if (II.length > 16) {
          II[16] = real > 0 ? real : 1 / fps;
          II[17] = wall;
        }
        // (C1.6(b)'s pace after a cut at its start, 1, and every reset of 85b8ff2's on the way: a reach moved every 3 s.)
        if (II.length > 18) II[18] = TU.CLOUD_TUNE.bakeFirstSweeps;
        if (f > 0 && f % Math.round(fps * 3) === 0) II[6] = II[6] === 1800 ? 2400 : 1800;
        M.bakeFrame();
        parts.push(M.BAKE_OUT[0], M.BAKE_OUT[1]);
        for (let q = 0; q < M.BAKE_OUT[0]; q++) parts.push(M.BAKE_LINES[q * 2], M.BAKE_LINES[q * 2 + 1]);
      }
      return parts.join(',');
    };
    let same = 0;
    const fpsList = [60, 30, 20, 10, 5];
    for (const fps of fpsList) if (seqOf(B, fps, 12, 0, 0) === seqOf(OLD as typeof B, fps, 12, 0, 0)) same++;
    ok(TU.CLOUD_TUNE.bakeRealClock === 0 && TU.CLOUD_TUNE.bakeFirstSweeps === 1 && same === fpsList.length, `switched off and the pace after a cut at 1 (their starts), every frame's lines and valid flag are 85b8ff2's byte for byte over 12 s at ${fpsList.join(', ')} frames a second, a reach moved every 3 s (${same} of ${fpsList.length})`);
    // Switched on, at 10 a second: whole two sweeps after a reset in 4 s of real time; off, 8 s.
    const validAfter = (wall: number, fps: number): number => {
      B.bakeReset();
      for (let f = 0; f < fps * 20; f++) {
        I[0] = Math.min(0.05, 1 / fps);
        I[16] = 1 / fps;
        I[17] = wall;
        I[3] = f === 0 ? 1 : 0;
        I[15] = 0;
        I[10] = 2;
        B.bakeFrame();
        if (O[1] > 0.5) return (f + 1) / fps;
      }
      return -1;
    };
    const on10 = validAfter(1, 10);
    const off10 = validAfter(0, 10);
    const on5 = validAfter(1, 5);
    ok(Math.abs(on10 - 4) <= 0.1 && Math.abs(off10 - 8) <= 0.1 && Math.abs(on5 - 4) <= 0.2, `switched on, the grids are whole 4 s of real time after a reset at 10 frames a second (${on10} s; ${on5} s at 5), where off they take ${off10} s`);
    // The rows a frame at 10 a second, both ways (the sweep's share alone: no edge comes in standing still).
    const rowsAt = (wall: number): number => {
      B.bakeReset();
      let rows = 0;
      for (let f = 0; f < 100; f++) {
        I[0] = 0.05;
        I[16] = 0.1;
        I[17] = wall;
        I[3] = 0;
        B.bakeFrame();
        if (f >= 50) rows += O[0];
      }
      return rows / 50;
    };
    const rowsOff = rowsAt(0);
    const rowsOn = rowsAt(1);
    ok(Math.abs(rowsOff - 6.4) < 0.05 && Math.abs(rowsOn - 12.8) < 0.05, `at 10 frames a second a frame bakes ${rowsOff} rows off and ${rowsOn} on (twice: the cost the switch asks there)`);
    // The cap: one 30 s frame (a stall, the first frame back from a hidden page) bakes an eighth of a sweep, on; the share's fraction kept.
    B.bakeReset();
    for (let f = 0; f < 10; f++) {
      I[0] = 1 / 60;
      I[16] = 1 / 60;
      I[17] = 1;
      I[3] = 0;
      B.bakeFrame();
    }
    I[0] = 0.05;
    I[16] = 30;
    I[17] = 1;
    B.bakeFrame();
    const capRows = O[0];
    I[16] = 1 / 60;
    I[17] = 0;
    ok(B.BAKE_REAL_CAP === 1 / 8 && capRows >= 32 && capRows <= 33, `on, a 30 s frame bakes ${capRows} rows, an eighth of a sweep (the cap: ${B.BAKE_REAL_CAP} of the period a frame)`);
    B.bakeReset();
  }
  // C1.6, his choice B: (b) the pace through the two sweeps after a reset, and (a) the grids kept through a resize or a short gap, run
  // through the march's own frame of the bake (`bakeStep`, on a stand-in pass whose computes are landed), both off at their starts.
  {
    const validIn = (pace: number): number => {
      B.bakeReset();
      for (let f = 0; f < 600; f++) {
        I[0] = 1 / 60;
        I[3] = f === 0 ? 1 : 0;
        I[17] = 0;
        I[18] = pace;
        B.bakeFrame();
        if (O[1] > 0.5) return (f + 1) / 60;
      }
      return -1;
    };
    const p1 = validIn(1);
    const p2 = validIn(2);
    const p4 = validIn(4);
    I[18] = 1;
    ok(Math.abs(p1 - 4) < 0.05 && Math.abs(p2 - 2) < 0.05 && Math.abs(p4 - 1) < 0.05, `the pace after a cut: the grids whole ${p1} s after a reset at 1 (its start), ${p2} s at 2, ${p4} s at 4 (the two sweeps kept, faster)`);
    const { CLOUD_FEED: FEED } = TU;
    const { CLOUD_LAYER_VEC4 } = await import('../../../src/sky/clouds/cloudLayers.ts');
    const stack = new Float32Array(CLOUD_LAYER_VEC4 * 4 * 2);
    stack[0] = 1500;
    stack[1] = 2600;
    stack[7] = 1;
    const was = { stack: FEED.stack, count: FEED.count, version: FEED.version };
    FEED.stack = stack;
    FEED.count = 1;
    FEED.version = 7;
    // (A light from the sun's side: a light of nought reads as handed over every frame.)
    const light = MA.CLOUD_U.light;
    const lightWas = [light.x, light.y, light.z];
    light.set(0.6, 0.64, 0.48, light.w);
    const step = (MA.GpuCloudPass.prototype as Any).bakeStep as (ctx: Any) => boolean;
    // (The stand-in's computes run the cadence as the bake's own frame does, CloudBake.frame, and answer the grids' valid flag.)
    const fake: Any = { bakeC: { landed: true, sheet() {}, hero() {}, frame: () => (B.bakeFrame(), O[1] > 0.5) }, bakeFrameNo: -10, bakeVersion: 0, bakeClockAt: 0.5, stoodAt: -10, renderer: {} };
    const ctx: Any = { camera: { position: { x: 1000.5, y: 40, z: 2000.5 } }, frame: 0, cameraCut: true, cutJump: true, dt: 1 / 60, realDt: 1 / 60, time: 0.5, realTime: 0.5 };
    const tick = (o: { cut?: boolean; jump?: boolean; skip?: number; stood?: boolean } = {}): boolean => {
      const skip = o.skip ?? 0;
      if (o.stood) fake.stoodAt = ctx.frame + 1;
      ctx.frame += 1 + skip;
      ctx.time += (1 + skip) / 60;
      ctx.realTime += (1 + skip) / 60;
      ctx.cameraCut = o.cut === true;
      ctx.cutJump = o.jump === true;
      return step.call(fake, ctx);
    };
    const run = (keep: number, o: Parameters<typeof tick>[0]): { valid: boolean; resets: number; rows: number } => {
      TU.CLOUD_TUNE.bakeKeep = keep;
      B.bakeReset();
      fake.bakeFrameNo = -10;
      ctx.frame = 0;
      for (let f = 0; f < 300; f++) tick(f === 0 ? { cut: true, jump: true } : {});
      const r0 = O[3];
      const valid = tick(o);
      return { valid, resets: O[3] - r0, rows: O[0] };
    };
    const offResize = run(0, { cut: true });
    const onResize = run(1, { cut: true });
    const onJump = run(1, { cut: true, jump: true });
    const offGap = run(0, { skip: 30 });
    const onGap = run(1, { skip: 30 });
    const onLong = run(1, { skip: 180 });
    const onStood = run(1, { skip: 30, stood: true });
    TU.CLOUD_TUNE.bakeKeep = 1;
    B.bakeReset();
    fake.bakeFrameNo = -10;
    ctx.frame = 0;
    for (let f = 0; f < 300; f++) tick(f === 0 ? { cut: true, jump: true } : {});
    FEED.version = 8;
    const r0 = O[3];
    const onLayers = { valid: tick(), resets: O[3] - r0 };
    TU.CLOUD_TUNE.bakeKeep = 0;
    ok(offResize.resets === 1 && !offResize.valid && offGap.resets === 1 && !offGap.valid, 'off (its start): a resize and a gap of half a second each start the grids again, as before');
    ok(onResize.resets === 0 && onResize.valid && onJump.resets === 1 && !onJump.valid, 'on: a resize alone keeps the grids whole; a true cut (a teleport, a new world) still starts them again');
    ok(onGap.resets === 0 && onGap.valid && onGap.rows >= 15 && onGap.rows <= 32, `on: a gap of half a second the bake did not run on is one frame of its cadence (${onGap.rows} rows, at most an eighth of a sweep), the grids still whole`);
    ok(onLong.resets === 1 && onStood.resets === 1 && onLayers.resets === 1 && !onLayers.valid, 'on: a gap of three seconds (past the period), a gap the clouds stood down in, and a change of the layers each still start the grids again');
    FEED.stack = was.stack;
    FEED.count = was.count;
    FEED.version = was.version;
    light.set(lightWas[0], lightWas[1], lightWas[2], light.w);
    B.bakeReset();
  }
  // The cadence carries every number in its kept arrays: nothing is handed to it, nothing handed back.
  ok(/export function bakeFrame\(\): void \{/.test(src('src/sky/clouds/cloudBake.ts')) && /export function writeBakeFrame\(\): void \{/.test(src('src/sky/clouds/cloudBakeGpu.ts')) && /export function bakeFloorFrame\(stack: Float32Array \| Float64Array \| null, count: number\): void \{/.test(src('src/sky/clouds/cloudBake.ts')), 'the frame\'s three calls take no number and answer none (the frame\'s record, `BAKE_IN`)');
}

// ------------------------------------------------------------------------------------------------ 3. the floor, the programs, the dials
{
  const { newCloudLayer, newStackFrame, packStack, CLOUD_STACK_FLOATS } = await import('../../../src/sky/clouds/cloudLayers.ts');
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const n = packStack(layers, newStackFrame(), stack);
  const V = 40;
  const lo = Math.min(stack[0], stack[V]) - 250;
  const fl = B.bakeFloorOf(stack, n, 250, 1);
  ok(fl === Math.floor(lo / 500) * 500 && fl <= lo && lo - fl < 500, `the floor is the lowest band's bottom (base less the base spread) down to the far cell's lattice (${fl} m under ${lo.toFixed(0)})`);
  ok(Number.isNaN(B.bakeFloorOf(null, 0, 250, 1)) && B.bakeFloorOf(stack, n, 250, 2) % 1000 === 0, 'no stack, no floor; at scale 2 on the scaled far lattice');
  // The high clouds' sheet stands in no cell, so the grids neither start at it nor reach for it; alone it gives them its wind, on the ground.
  {
    const { CLOUD_SCALE } = await import('../../../src/sky/clouds/cloudScale.ts');
    const both = [B.bakeFloorOf(stack, n, 250, 1), B.BAKE_IN[14], B.BAKE_IN[19]].join();
    const far = new Float32Array(stack);
    far[V + 1] = 40_000;
    const reach = [B.bakeFloorOf(far, n, 250, 1), B.BAKE_IN[14], B.BAKE_IN[19]].join();
    const high = [newCloudLayer('cirrus')];
    const one = new Float32Array(CLOUD_STACK_FLOATS);
    const m = packStack(high, newStackFrame(), one);
    const ground = CLOUD_SCALE[1];
    CLOUD_SCALE[1] = 730;
    const alone = [B.bakeFloorOf(one, m, 250, 1), B.BAKE_IN[14], B.BAKE_IN[19]].join();
    CLOUD_SCALE[1] = ground;
    one[27] = 0;
    const walked = B.bakeFloorOf(one, m, 250, 1);
    ok(stack[V + 27] > 0.5 && both === reach && both.endsWith(',1,0') && alone === '500,1,0' && walked > 5000, `the high clouds' sheet asks the grids for no floor and no height (${both} with it at its height and 40 km up), and alone in the sky leaves them on the ground (${alone}; walked as a volume, on its own base ${walked} m up)`);
  }
  // The row's check: a top over the grids' 13 km (Yavin 4's 14 km storm ceiling with its dome) was clamped to the last slice. The grids
  // now stand taller by the share the top needs on the far lattice, and stay as they were (1, every slice where it was) under it.
  {
    const s2 = new Float32Array(stack);
    B.bakeFloorOf(s2, n, 250, 1);
    const under = B.BAKE_IN[14];
    const fl0 = B.BAKE_IN[5];
    s2[1] = fl0 + 13_000;
    B.bakeFloorOf(s2, n, 250, 1);
    const at13 = B.BAKE_IN[14];
    s2[1] = fl0 + 15_230;
    B.bakeFloorOf(s2, n, 250, 1);
    const over = B.BAKE_IN[14];
    const top = fl0 + B.BAKE_GRIDS.far.slices * B.BAKE_GRIDS.far.cell * over;
    s2[1] = fl0 + 15_260;
    B.bakeFloorOf(s2, n, 250, 1);
    const same = B.BAKE_IN[14];
    s2[1] = fl0 + 15_230;
    B.bakeFloorOf(s2, n, 250, 2);
    const at2 = B.BAKE_IN[14];
    ok(under === 1 && at13 === 1 && over === 31 / 26 && top >= fl0 + 15_230 && top - (fl0 + 15_230) < 500 && same === over && at2 === 1, `the grids' upward stretch: 1 under 13 km over the floor and at it, ${over.toFixed(4)} for a top 15.23 km up (31 far slices on the lattice, the top ${((top - fl0) / 1000).toFixed(1)} km), the same for a top moved within its slice, 1 at scale 2 (the grids scale with it)`);
    // A moved stretch is a reset of its own; nought or 1 is none.
    B.bakeReset();
    B.BAKE_IN[14] = 0;
    for (let f = 0; f < 300; f++) frameAt(1 / 60, 1000, 2000);
    const was = O[1];
    B.BAKE_IN[14] = 1;
    frameAt(1 / 60, 1000, 2000);
    const still = O[1];
    B.BAKE_IN[14] = 31 / 26;
    frameAt(1 / 60, 1000, 2000);
    const moved = O[1];
    B.BAKE_IN[14] = 0;
    ok(was > 0.5 && still > 0.5 && moved < 0.5, 'a moved upward stretch makes the grids invalid until two sweeps (nought read as 1, no reset)');
  }
  ok(B.liveStepsOf(3) === 3 && B.liveStepsOf(0) === 1 && B.liveStepsOf(9) === 3 && B.liveStepsOf(1.6) === 2 && B.liveStepsOf(NaN) === 3, 'the live steps are whole, 1 to 3 (3 for anything not a number)');
  ok(B.BAKE_PICKS[1].join() === '2' && B.BAKE_PICKS[2].join() === '1,2' && B.BAKE_PICKS[3].join() === '0,1,2' && TU.lightPicksOf(3).filter((k: number) => k < 3).join() === '2' && TU.lightPicksOf(4).filter((k: number) => k < 3).join() === '1,2', "the live steps end at the third's end (180 m): Low's one and Medium's two are the cone steps those tiers read today below it");
  // The clouds' consolidation, C1.7(b): the two numbers that must agree, tied. A cell's R starts (`BAKE_FROM`, inlined in the depth
  // compute's and the probes' text as the number it is) where a bake program's live steps stop, the end of the cone's step the rims' and
  // the glow's depth is kept to (`LIGHT_STEPS.ends[DEPTH_STEPS - 1]`, which the program's light span takes); every live step a program
  // picks stands under `DEPTH_STEPS`, and High's three are every one of them.
  {
    const LI = await import('../../../src/sky/clouds/cloudLight.ts');
    const ends = LI.LIGHT_STEPS.ends;
    const picks = B.BAKE_PICKS.every((p: readonly number[]) => p.every((k) => k >= 0 && k < MA.DEPTH_STEPS));
    ok(B.BAKE_FROM === ends[MA.DEPTH_STEPS - 1] && picks && B.BAKE_PICKS[B.BAKE_PICKS.length - 1].length === MA.DEPTH_STEPS && B.liveStepsOf(99) === MA.DEPTH_STEPS, `the bake's start is the live steps' end: BAKE_FROM (${B.BAKE_FROM}) is LIGHT_STEPS.ends[DEPTH_STEPS - 1] (${ends[MA.DEPTH_STEPS - 1]}), every pick under DEPTH_STEPS (${MA.DEPTH_STEPS}) and the most live steps all of them`);
  }
  const T = TU.CLOUD_TUNE as Any;
  const keep = { ...T };
  LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = 16;
  ok(MA.bakeWantOf() === 3 && MA.bakeFits(), "a device held to WebGPU's default 16 sampled textures a stage draws the bake (the owner's word of 8 December: the bake's program, 14 textures by its code, the march's 12 and the bake's depths and light, fits)");
  // (The march's start is its count, so a stage of the start's textures is the one with no room.)
  LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = 12;
  ok(MA.bakeWantOf() === 0 && !MA.bakeFits(), "a stage with no room for the bake's pictures beside the march's draws today's light march whatever the switch says");
  LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = 32;
  ok(T.lightBake === 1 && T.liveSteps === 3 && T.longShadows === 1 && MA.bakeWantOf() === 3, "with room, the bake on with three live steps (his choice of 7 December, having compared it with today's), \"On lower clouds\" at its full 1 to start (wave 7, his answer: every new dial lands on; the light's height is taken in the frame's lane, never in the dial)");
  // (Wave 7: the far part's strength is a lane of every bake program, so moving it builds nothing, and the bake's number is its live
  // steps.)
  TU.tuneMarch({ longShadows: 0.25, liveSteps: 2 });
  ok(T.longShadows === 0.25 && MA.bakeWantOf() === 2 && MA.bakeVariantOf(2).bake === 2 && !('long' in MA.bakeVariantOf(2)), "two live steps are their own program, the far part's strength none (a number, held to 0 to 1, never a switch)");
  ok(TU.tuneMarch({ longShadows: 'on' }).length === 1 && T.longShadows === 0.25 && TU.tuneMarch({ longShadows: 7 }).length === 1 && T.longShadows === 1, "the far part's strength wants a number, held to its range");
  // (Item 2's ceiling, debugging's, is out, so nothing of the march's asks moves the bake's number.)
  ok(!('ceiling' in MA.MARCH_ASK) && MA.bakeWantOf() === 2, "no ceiling is asked of the march, and the bake's program stands as the dials ask");
  TU.tuneMarch({ lightBake: 'off' });
  ok(MA.bakeWantOf() === 0 && MA.bakeVariantOf(0) === MA.MARCH_PLAIN, "off, today's program");
  // (Row 24a's item 0, the light probes, debugging's, are out: no ask of one, no program of one.)
  ok(!('probe' in MA.MARCH_ASK) && (MA as Any).LIGHT_PROBES === undefined && MA.bakeVariantOf(4) === MA.MARCH_PLAIN && MA.bakeVariantOf(0) === MA.MARCH_PLAIN && [1, 2, 3].every((k) => MA.bakeVariantOf(k).bake === k && Object.keys(MA.bakeVariantOf(k)).join() === 'bake'), "the bake's programs are 1 to 3 by their number (their live steps), every other today's, and no light probe is asked or built");
  const said = TU.tuneMarch({ lightBake: 'sometimes' });
  ok(said.length === 1 && T.lightBake === 0, 'a switch takes 0, 1, off or on, and says so otherwise');
  Object.assign(T, keep);
  for (const t of ['low', 'medium', 'high', 'ultra']) TU.setCloudTier(t);
  const R = TU.CLOUD_TIER_STEPS as Any;
  ok(R.low.liveSteps === 1 && R.medium.liveSteps === 2 && R.high.liveSteps === 3 && R.ultra.liveSteps === 3, 'the tiers set the live steps: Low 1, Medium 2, High and Ultra 3');
  TU.setCloudTier('high');
  Object.assign(T, keep);
  // (Row 24a's close: the long shadows, their reach and the openness stand in the clouds' shadows' group beside the switch, the march
  // keeping the switch, the live steps and the period; wave 7's light under decks and a deck's underside stand there too.)
  const groups = DI.marchDialGroups() as Any[];
  const march = groups.find((g: Any) => g.title === 'The march')!.dials as Any[];
  const shadows = groups.find((g: Any) => g.title === DI.CLOUD_SHADOWS_GROUP)!.dials as Any[];
  const byKey = (k: string) => [...march, ...shadows].find((d) => d.key === `tune.march.${k}`);
  const sw = byKey('lightBake');
  const ls = byKey('liveSteps');
  ok(sw.kind === 'choice' && sw.choices.join() === 'off,on' && sw.get() === 'on' && byKey('longShadows').kind === 'number' && byKey('longShadows').get() === 1 && byKey('longShadows').min === 0 && byKey('longShadows').max === 1 && ls.step === 1 && ls.min === 1 && ls.max === 3 && byKey('bakePeriod').unit === 's' && byKey('openness').min === 0 && byKey('longReach').unit === 'm', 'on the shelf (the menu and the lab read one list): the switch as off and on, the far part\'s strength a slider 0 to 1 at 1 (wave 7), the live steps whole 1 to 3, the period in seconds, the openness from nought, the reach in metres');
  ok(['lightBake', 'liveSteps', 'bakePeriod', 'longShadows', 'longReach', 'openness', 'longDiffuse', 'deckSky'].every((k) => typeof byKey(k).note === 'string' && byKey(k).note.length > 40), 'each says what it does');
  ok(byKey('openness').label === 'Sky light under higher clouds' && /more is more shade/.test(byKey('openness').note), 'the openness reads more = more on the shelf: "Sky light under higher clouds" (the check read "Sky openness" backwards: more of it, less open)');
}

// ------------------------------------------------------------------------------------------------ 4. the wiring
{
  const now = src('src/sky/clouds/cloudMarch.ts');
  ok(/const BKT = v\.bake > 0 \? texture3D\(s\.bake!\.depths\) : null;/.test(now) && /const BKL = v\.bake > 0 \? texture3D\(s\.bake!\.light\) : null;/.test(now) && /const BK = v\.bake > 0 \? bakeUniformNodes\(g\)/.test(now), "today's program binds nothing new: the bake's two pictures (its depths and its light) and its frame only in a bake program");
  ok(/const bk = v\.bake > 0 \? bakeReadNodes\(BKT, BKL, BK, p, y\) : null;\n {10}if \(bk !== null\) tau\.addAssign\(bk\.r\);/.test(now), "a bake program adds one read of the bake for every layer at once, after its live steps (the far grid's G and the light it lets through read with it and kept apart, wave 7)");
  ok(/if \(v\.bake > 0\) \{\n {14}kernelRun\(BAKE_PICKS\[liveStepsOf\(v\.bake\)\]\);/.test(now) && /const spanL = v\.bake > 0 \? T1\.z\.mul\(LIGHT_STEPS\.ends\[DEPTH_STEPS - 1\]\) : T1\.z;/.test(now), "its live steps are the cone's own, and its low layers' `meets` takes the live span");
  // (The clouds' consolidation, C3.4's check: the light steps' loop takes the depth's steps as the run's first ones (`inDepth`'s
  // `ls < under`, `under` their count), which holds only of picks in order. A pick list out of order would give the rims' depth wrong
  // with nothing else to say so, so every run `kernelRun` is handed, at each of its calls, is read from the game's own lists here:
  // three calls.)
  {
    const LI = await import('../../../src/sky/clouds/cloudLight.ts');
    const cone = LI.LIGHT_STEPS.ends.length - 1;
    const [lo, hi] = TU.CLOUD_TUNE_RANGE.lightCone as readonly number[];
    const runs: (readonly number[])[] = [...B.BAKE_PICKS, Array.from({ length: cone }, (_, k) => k)];
    for (let n = lo; n <= hi; n++) runs.push(TU.lightPicksOf(n));
    const bad = runs.filter((r) => r.some((k, i) => i > 0 && k <= r[i - 1])).map((r) => r.join(','));
    const calls = now.match(/\bkernelRun\(/g)?.length ?? 0;
    const sites = /kernelRun\(BAKE_PICKS\[liveStepsOf\(v\.bake\)\]\)/.test(now) && /kernelRun\(lightPicksOf\(reads\)\)/.test(now) && /kernelRun\(Array\.from\(\{ length: cone \}, \(_, k\) => k\)\)/.test(now);
    ok(calls === 3 && sites && runs.length === B.BAKE_PICKS.length + 1 + (hi - lo + 1) && bad.length === 0, `every run of the light steps' loop stands in order, so the depth's steps lead it: the bake's picks, \`lightPicksOf\`'s for ${lo} to ${hi} reads and the cone's ${cone}, at kernelRun's three calls (${calls})${bad.length ? `; out of order: ${bad.join(' | ')}` : ''}`);
  }
  ok(!/probing|probeLive|probeGrid|probeToday|PROBE_STEP|bakeReadOnlyNodes|detK/.test(now.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), "item 0's light probes, debugging's, are out of the march with their code");
  ok(/const openO = v\.bake > 0 \? bakeOpenNodes\(BKT, BK, p, face, d\.w\) : null;\n {10}const sky0 = skyLightOf\(LIGHT_NODE, openO !== null \? d\.z\.add\(BK\.bk3\.z\.mul\(openO\)\) : d\.z, L8\.x, L8\.z\);/.test(now), "the sky's openness adds to the column above in a bake program alone");
  const dens = now.slice(now.indexOf('function bakeDensityFn('), now.indexOf('export interface BakeSources'));
  // (Every layer is the cut's: no light form of the profile's.)
  ok(!/densL|hiP\.(less|greater)Than/.test(dens) && /cutPlaceNodes\(R, Q, 'BK', bl, p, y, s0, s1, hiP\)/.test(dens) && /recipeCoverWiredOf\(SHAPE_NODE, keepL, s0, g3k, pc\.cells, Q, rimsL/.test(dens) && /cutL\(p, y, float\(1\), bl,/.test(dens), "a cell's density is the light steps' own code at the cell's own point: the cut's place, its own cover and his detail read for every layer (stage 0's correction)");
  const comp = now.slice(now.indexOf('export function bakeComputes('), now.indexOf("// ---------------------------------------------------------------- the march's graph"));
  ok(/computeKernel\(\[64\]\)/.test(comp) && !/\.compute\(/.test(comp) && /storageTexture3D\(DP, ivec3\(t\.i, t\.j, t\.k\), out\)\.toWriteOnly\(\)\.toStack\(\);/.test(comp) && /storageTexture3D\(RP, ivec3\(t\.i, t\.j, k\), out\)\.toWriteOnly\(\)\.toStack\(\);/.test(comp) && /storageTexture3D\(BAKE_PICTURES\.light, ivec3\(t\.i, t\.j, t\.k\), out\)\.toWriteOnly\(\)\.toStack\(\);/.test(comp) && (comp.match(/computeKernel\(\[64\]\)/g) ?? []).length === 3, 'the three computes are kernels dispatched by a kept size (no count, so nothing is made a dispatch), each texel written once with its four channels');
  ok(/int\(BAKE_KIND\.nearR\)/.test(comp) && /int\(BAKE_R\.farOAt\)/.test(comp) && /reach\.mul\(BAKE_FROM\)/.test(comp) && /int\(BAKE_READS\)/.test(comp), "the depth compute's kinds and spans are the layout's own numbers");
  const gpu = src('src/sky/clouds/cloudBakeGpu.ts');
  ok(/if \(!this\.landed\) return false;/.test(gpu) && /renderer\.compute\(this\.dens, this\.dispatchD\);/.test(gpu) && /renderer\.compute\(this\.depth, this\.dispatchR\);/.test(gpu) && /renderer\.compute\(this\.light, this\.dispatchL\);/.test(gpu), 'dispatched only once landed (a compute drawn before it lands throws), each by its kept size');
  {
    // The bake's own frame over a stand-in renderer: every chunk's densities, then its depths, then its light, the light's dispatch the
    // lines' own times the line on each side; and the whole of both grids the same way, every row.
    const { CloudBake, BAKE_U, BAKE_LIGHT_WIDE } = await import('../../../src/sky/clouds/cloudBakeGpu.ts');
    const asked: [string, number, number, string][] = [];
    const linesNow = (): string => BAKE_U.lines.slice(0, BAKE_U.bk3.x).map((l) => `${l.x}:${l.y}`).join();
    const rd: Any = { compute: (node: string, size: number[]) => asked.push([node, size[0], BAKE_U.bk3.x, linesNow()]), compileComputeAsync: () => Promise.resolve() };
    const bakeC = new CloudBake('dens', 'depth', 'light');
    bakeC.landed = true;
    B.bakeReset();
    let bad = '';
    let frames = 0;
    let most = 0;
    for (let f = 0; f < 300; f++) {
      I[0] = 1 / 60;
      // (Halfway through, 2 km in one frame: some twenty lines at once, more than one dispatch takes.)
      I[1] = 1000 + f * 40 + (f < 150 ? 0 : 2000);
      I[2] = 2000 - f * 15;
      I[3] = f === 0 ? 1 : 0;
      I[10] = 2;
      asked.length = 0;
      bakeC.frame(rd);
      const chunks = Math.ceil(O[0] / BAKE_U.lines.length);
      most = Math.max(most, chunks);
      if (asked.map((a) => a[0]).join() !== [...Array(chunks).fill('dens'), ...Array(chunks).fill('depth'), ...Array(chunks).fill('light')].join()) bad ||= `frame ${f}: ${asked.map((a) => a[0]).join()}`;
      for (let c = 0; c < chunks; c++) {
        const [d, r, l] = [asked[c], asked[chunks + c], asked[2 * chunks + c]];
        const texels = d[2] * B.BAKE_N;
        if (d[1] !== (texels * B.BAKE_D.depth) / 64 || r[1] !== (texels * B.BAKE_R.depth) / 64 || l[1] !== (texels * BAKE_LIGHT_WIDE * B.BAKE_L.depth) / 64 || d[3] !== r[3] || d[3] !== l[3]) bad ||= `frame ${f}, chunk ${c}: ${JSON.stringify([d, r, l])}`;
      }
      frames++;
    }
    asked.length = 0;
    bakeC.wholeNow(rd);
    const rows = (node: string): string => asked.filter((a) => a[0] === node).map((a) => a[3]).join();
    const every = Array.from({ length: B.BAKE_N }, (_, j) => `0:${j}`).join();
    ok(bad === '' && most > 1 && BAKE_LIGHT_WIDE === 3 && ['dens', 'depth', 'light'].every((node) => rows(node) === every) && asked.map((a) => a[0]).join() === [...asked.map((a) => a[0])].sort((a, b) => ['dens', 'depth', 'light'].indexOf(a) - ['dens', 'depth', 'light'].indexOf(b)).join(), `a frame bakes its lines' densities, then their depths, then their light with the line on each side of each (${frames} frames, up to ${most} dispatches of each), and the whole bake every row the same way${bad ? `: ${bad}` : ''}`);
    B.bakeReset();
  }
  const follow = now.slice(now.indexOf('  private followReads()'), now.indexOf('  readsReady(): Promise<void>'));
  ok(/bakeWantOf\(\) === this\.bakeKey\)\) return;/.test(follow) && /setTimeout\(this\.startReadsLater, 0\);/.test(follow) && /const bakeSame = /.test(follow) && /jobs\.push\(this\.bakeComputesReady\(\)\);/.test(follow), "a moved bake switch or live steps builds its pair (and the computes) from a timer off the frame, today's pair kept as it is");
  ok(/const baking = this\.bakeValid && \(hero !== null \? hero\.bon : this\.bakeG\) !== null;/.test(now),"the bake's program is drawn only while its grids are whole, today's meanwhile");
  // Row 24a's close: the quick first sweep's wiring, the app's frame saying whether the screen stands, the bake's frame baking whole on
  // the cadence's word, and the settle waiting for it within its bound, drawing a frame each time it looks.
  const app = src('src/main.ts').replace(/\r\n/g, '\n');
  ok(/BAKE_QUICK\.screen = this\.loadingScreen\.opaque \|\| this\.newChainFrames > 0 \? 1 : 0;\n {4}if \(this\.newChainFrames > 0\) this\.newChainFrames--;/.test(app) &&/I\[15\] = BAKE_QUICK\.screen;/.test(now) && /if \(BAKE_OUT\[7\] > 0\.5\) \{\n {6}this\.wholeNow\(renderer\);/.test(gpu.replace(/\r\n/g, '\n')) && /BAKE_QUICK\.settled = \(\) => cloudPassNow\(\)\?\.bakeSettled\(\) \?\? true;/.test(now), "behind an opaque screen and in a new chain's first frames the app's frame asks the bake whole, the bake's frame bakes both grids whole on the cadence's word");
  ok(/while \(!BAKE_QUICK\.settled\(\) && performance\.now\(\) - tBake < LOADING_TUNE\.bakeWaitMs\) \{\n {8}await new Promise\(\(r\) => setTimeout\(r, 20\)\);\n {8}this\.drawFrame\(\);/.test(app), 'the settle waits for the grids whole within `bakeWaitMs`, a frame drawn each time it looks (no frame waits on a program: the bake\'s computes are landed before it is asked)');
  // The row's check: a slice's height is its cell's times the upward stretch (`bk3.w`) wherever a height is made a slice or a slice a
  // height, in the computes and the march's reads alike, so one stretch moves every one of them together (at 1, each the build before's
  // number to the bit, a product by one).
  const reads = now.slice(now.indexOf('function bakeReadNodes('), now.indexOf('function bakeDensityFn('));
  const heightsAll = reads + comp;
  const toSlice = heightsAll.match(/\.sub\(B\.bk2\.x\)\.div\(/g) ?? [];
  const toSliceUp = heightsAll.match(/\.sub\(B\.bk2\.x\)\.div\(B\.bk2\.[yz]\.mul\(B\.bk3\.w\)\)/g) ?? [];
  const toHeight = heightsAll.match(/B\.bk2\.x\.add\(float\((m|slice)\)\.mul\([^)]*\)\)/g) ?? [];
  // (Five and five: the march's read takes three, the densities' and the depths' computes two; the light's works slice by slice.)
  ok(toSlice.length === 5 && toSliceUp.length === 5 && toHeight.length === 2 && toHeight.every((t) => /cell\.mul\(B\.bk3\.w\)/.test(t)) && /int\(ceil\(max\(B\.bk2\.w\.sub\(yW\), 0\)\.div\(B\.bk2\.y\.mul\(B\.bk3\.w\)\)\)\)/.test(comp), `every height made a slice (${toSlice.length}) and every slice made a height (${toHeight.length}), and the openness's upward reads, take the slice's stretched height`);
  ok(/u\.bk3\.w = up;/.test(gpu) && /u\.bk2\.w = I\[5\] \+ BAKE_GRIDS\.far\.slices \* cellF \* up;/.test(gpu), "the frame's uniforms carry the stretch and the grids' top stands at the stretched height");
  // The row's check: the bench's whole never counted the bake's own dispatches (compute passes; the chain's timers see render passes).
  ok(/if \(this\.timing && n > 0\) this\.spans\.push\(this\.timer\.end\(\)\);/.test(gpu) && /async time\(frames: number\)/.test(gpu), "the bake's own dispatches are timed by three's timer a frame, on the console's asking alone");
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(/const bakeT = cloudPassNow\(\)\?\.bakeTime\(n\) \?\? null;/.test(run) && /return \{ map: x, bake: bk \?\?/.test(run), "`clouds({ time })` answers the bake's time beside the map's, over the same frames");
  const stand = src('tools/swg/bench/clouds/stand.js');
  ok(/whole: r4\(num\(parts\.march\) \+ num\(parts\.resolve\) \+ num\(parts\.motion\) \+ num\(parts\.composite\) \+ num\(map\) \+ num\(bake\)\)/.test(stand) && /bake = typeof m\?\.bake\?\.meanMs === 'number'/.test(stand) && /wholeP95: sum \? r4\(sum\.p95 \+ num\(map\) \+ num\(bake\)\)/.test(stand), "the bench's clouds' whole adds the bake's own time (its mean a frame) as it adds the map's; a build without it adds nought");
  // (Row 24a's close: the clouds' shadow's own map is gone with its compute, and the benches count none of it.)
  const here = src('tools/swg/bench/clouds/hereReport.mjs');
  ok(/const map = \(num\(r\.map\) \?\? 0\) \+ \(num\(r\.bake\) \?\? 0\);/.test(here) && !/shadowMap/.test(here + src('tools/swg/bench/clouds/here.mjs') + stand), "the Mac's bench counts the bake too, in the card's frame and the clouds' own, and no bench reads the shadow's map that is gone");
}

// ------------------------------------------------------------------------------------------------ 5. a cell's reads toward the light
{
  /** The compute's text from the one place `a` stands to the first `b` after it, both kept, its comments and type words out. */
  const slice = (a: string, b: string): string => {
    const i = MARCH_TEXT.indexOf(a);
    assert.ok(i >= 0 && MARCH_TEXT.indexOf(a, i + 1) < 0, `one ${JSON.stringify(a)} in the march`);
    return MARCH_TEXT.slice(i, MARCH_TEXT.indexOf(b, i) + b.length).replace(/\/\/[^\n]*/g, '').replace(/ as Any\b|: Any\b/g, '');
  };
  const WINDOW = B.BAKE_N / 2 - 1.5;
  ok(/const BAKE_WINDOW = BAKE_N \/ 2 - 1\.5;/.test(MARCH_TEXT), "the reads' window as the march holds it");
  const NAMES = ['select', 'float', 'int', 'ceil', 'min', 'max', 'abs', 'vec3', 'vec4', 'Loop', 'If', 'BAKE_WINDOW', 'BAKE_FROM', 'BAKE_READS', 'BAKE_GRIDS', 'BAKE_D', 'bakePartOf', 'bakeAcross', 'JUMP_NODE', 'DT', 'B', 'P0', 'relOf', 't', 'yW', 'pc', 'Ld', 'reach', 'isO', 'isG', 'dRead'];
  const LINES = `${slice('const windowEnd = ', ';\n')}\n${slice('const tTop = select(', 'sum.addAssign(dRead(q).mul(ds));\n          });')}\nreturn { count, ds, from, sum };`;
  const G_COUNT = 'int(ceil(max(gEnd.sub(reach).div(B.bk2.z), BAKE_READS)))';
  const FAULT = LINES.replace(G_COUNT, 'int(BAKE_READS)');
  assert.ok(FAULT !== LINES, "the planted fault finds G's count");
  const run = new Function(...NAMES, LINES) as (...a: unknown[]) => Any;
  const runFault = new Function(...NAMES, FAULT) as (...a: unknown[]) => Any;
  const ownRead = new Function(...NAMES.slice(0, -1), 'q', `${slice('const dRead = (q: Any): Any => {', '\n  };')}\nreturn dRead(q);`) as (...a: unknown[]) => Nd;

  const REACH = 1800;
  const FLOOR = 500;
  const CAM = 900;
  const FAR = [-40, -60];
  type Way = [number, number, number];
  const wayOf = (deg: number, az: number): Way => {
    const e = (deg * Math.PI) / 180;
    return [Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)];
  };
  interface Cell {
    at: [number, number, number];
    L: Way;
    cap: number;
    up: number;
    kind: 'R' | 'O' | 'G';
  }
  /** What the lines are handed for a far cell `at` (its lattice offsets and its slice), but the density read, in a kit's arithmetic. */
  const handed = (k: (typeof KITS)[number], c: Cell): unknown[] => {
    const m = standInMakers(k.single) as Record<string, Any>;
    const n = (...v: number[]): Nd => new Nd(v, k.single);
    const If = (on: Nd, body: () => void): Any => {
      if (on.n[0]) body();
      return { Else: (b: () => void) => (on.n[0] ? undefined : b()) };
    };
    const y = FLOOR + c.at[2] * 500 * c.up;
    const U = { bk0: n(20, 85, 0, 0), bk1: n(FAR[0], FAR[1], 3, 250), bk2: n(FLOOR, 125, 500, FLOOR + 13000 * c.up), bk3: n(2, c.cap, 1, c.up) };
    const stored = (at: number, cm: number): Nd => n((((at + cm) % B.BAKE_N) + B.BAKE_N) % B.BAKE_N);
    return [
      m.select, m.float, m.int, m.ceil, m.min, m.max, m.abs, m.vec3, m.vec4, m.Loop, If, WINDOW, B.BAKE_FROM, B.BAKE_READS, B.BAKE_GRIDS, B.BAKE_D, B.bakePartOf, () => n(0, 0), k.jn,
      // (The densities' picture stands at one everywhere: the read's own nought past the grids shows.)
      { sample: () => ({ level: () => n(1, 1, 1, 1) }) }, U, n(0, 0, CAM, 0), (i: Nd, cm: Nd) => n(B.bakeRelOf(i.n[0], cm.n[0])), { i: stored(c.at[0], 3), j: stored(c.at[1], 250) },
      n(y), n(FAR[0] + c.at[0] * 500, y - CAM, FAR[1] + c.at[1] * 500), n(...c.L), n(REACH), new Nd([c.kind === 'O' ? 1 : 0], k.single, true), new Nd([c.kind === 'G' ? 1 : 0], k.single, true),
    ];
  };
  /** A cell's reads by the lines: their count, their step, and each one's place; `density` at a place answers the sum. */
  const readsOf = (fn: typeof run, k: (typeof KITS)[number], c: Cell, density: (q: number[]) => number = () => 0): { count: number; ds: number; from: number; sum: number; at: number[][] } => {
    const at: number[][] = [];
    const r = fn(...handed(k, c), (q: Nd) => {
      at.push(q.n);
      return new Nd([density(q.n)], k.single);
    });
    return { count: r.count.n[0], ds: r.ds.n[0], from: r.from.n[0], sum: r.sum.n[0], at };
  };

  const SUNS = [3, 5, 7, 10, 20, 30, 35, 60, 88, -4];
  const cells: Cell[] = [];
  for (const deg of SUNS)
    for (const az of [0, 0.7, 2.6, -1.9])
      for (const at of [[0, 0, 0], [-120, 40, 3], [90, -127, 7], [127, 126, 1], [5, -9, 24]] as Cell['at'][])
        for (const [cap, up] of [[150_000, 1], [20_000, 1], [REACH, 1], [150_000, 1.24]]) cells.push({ at, L: wayOf(deg, az), cap, up, kind: 'G' });
  /** What is wrong with G's reads at a cell, or nought. */
  const wrong = (fn: typeof run, k: (typeof KITS)[number], c: Cell): string | null => {
    const r = readsOf(fn, k, c);
    const P = [FAR[0] + c.at[0] * 500, FLOOR + c.at[2] * 500 * c.up, FAR[1] + c.at[1] * 500];
    const end = r.from + r.count * r.ds;
    const slack = k.single ? 0.5 : 1e-6;
    /** Past the line's end at a distance `d` along it: over the grids' top, out of the far grid's window on the side it goes to (a line
     *  along an edge: out of it all the way), or past the dial's reach. */
    const past = (d: number): boolean =>
      d > c.cap ||
      P[1] + c.L[1] * d > FLOOR + 13000 * c.up ||
      [0, 2].some((x, i) => {
        const o = (P[x] + c.L[x] * d - FAR[i]) / 500 + 0.5;
        return (c.L[x] === 0 ? Math.abs(o) : o * Math.sign(c.L[x])) >= WINDOW;
      });
    if (r.from !== REACH || r.at.length !== r.count) return 'where it starts';
    if (r.ds > 500 + slack / 32) return `reads ${r.ds.toFixed(0)} m apart`;
    if (r.count < B.BAKE_READS) return `${r.count} reads`;
    if (r.count > B.BAKE_READS && (r.count - 1) * 500 > end - REACH + slack) return 'more reads than its line asks';
    if (r.ds > 0 && past(end - 2 * slack - 1e-3)) return 'a line past its end';
    if (!past(end + 2 * slack + 1e-3) && !past(REACH + 1e-3)) return 'a line short of its end';
    return null;
  };
  for (const k of KITS) {
    const bad = cells.map((c) => wrong(run, k, c)).filter((w) => w !== null);
    const most = Math.max(...cells.map((c) => readsOf(run, k, c).count));
    ok(bad.length === 0, `G's reads at suns of ${SUNS.join(', ')} degrees, four ways round, from the window's middle to its corner, low and high slices, the reach dial long and short, the grids stretched (${cells.length} cells, ${k.single ? 'single floats' : 'doubles'}): never a far cell apart or more, never under ${B.BAKE_READS}, no more than the line asks (the most ${most}), from the reach to the first of the grids' top, the far grid's window and the dial's reach${bad.length ? `; wrong: ${[...new Set(bad)].join(', ')}` : ''}`);
  }
  {
    const inside = ownRead(...handed(KITS[1], { ...cells[0] }), new Nd([FAR[0] + 500 * (WINDOW - 0.6), 0, FAR[1]], false)).n[0];
    const outside = ownRead(...handed(KITS[1], { ...cells[0] }), new Nd([FAR[0] + 500 * (WINDOW - 0.4), 0, FAR[1]], false)).n[0];
    ok(inside === 1 && outside === 0, "past the far grid's window the compute's own read is nought, so a line that ends there loses nothing");
  }
  {
    // R's and O's own counts, as they were: R 32 reads over nine tenths of the reach, O a near cell a read to the top.
    let off = 0;
    for (const k of KITS)
      for (const c of cells) {
        const P = [FAR[0] + c.at[0] * 500, FLOOR + c.at[2] * 500 * c.up - CAM, FAR[1] + c.at[1] * 500];
        const R = readsOf(run, k, { ...c, kind: 'R' });
        const O = readsOf(run, k, { ...c, kind: 'O' });
        const near = 125 * c.up;
        if (R.count !== 32 || R.at.some((q, i) => q.some((v, x) => Math.abs(v - (P[x] + c.L[x] * REACH * (B.BAKE_FROM + ((1 - B.BAKE_FROM) * (i + 0.5)) / 32))) > 0.02))) off++;
        if (O.count !== (26 - c.at[2]) * 4 || O.at.some((q, i) => q.some((v, x) => Math.abs(v - (P[x] + (x === 1 ? (i + 0.5) * near : 0))) > 0.02))) off++;
      }
    ok(off === 0, `R is 32 reads from a tenth of the reach to the reach at every sun, and O a near cell a read straight up to the top (${off} not)`);
  }
  {
    // G through separate heaps wider than a far cell, a 24 by 24 patch of cells 1.5 km up, against a march of 50 m: the light e^(-G) left
    // at each cell (some lit and some in shadow, or the check would hold of anything).
    let seed = 7;
    const rnd = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const heaps = Array.from({ length: 40 }, () => [rnd() * 60_000, rnd() * 60_000 - 20_000, 1000 + rnd() * 2000, 1000 + rnd() * 2500, 1000 + rnd() * 600]);
    const density = (x: number, y: number, z: number): number => {
      let e = 0;
      for (const [hx, hz, r, h, b] of heaps) {
        const v = (y - b) / h;
        if (v > 0 && v < 1) e = Math.max(e, Math.min(1, (r * Math.sqrt(1 - v * v) - Math.hypot(x - hx, z - hz)) / 600));
      }
      return 0.01 * e;
    };
    const at = (q: number[]): number => density(q[0], q[1] + CAM, q[2]);
    const light = (fn: typeof run, deg: number): { off: number; half: number; lit: number } => {
      const L = wayOf(deg, 0.35);
      let off = 0;
      let half = 0;
      let lit = 0;
      for (let i = 0; i < 24; i++)
        for (let j = 0; j < 24; j++) {
          const c: Cell = { at: [i, j, 2], L, cap: 150_000, up: 1, kind: 'G' };
          const P = [FAR[0] + i * 500, FLOOR + 1000, FAR[1] + j * 500];
          let truth = 0;
          for (let d = REACH + 25; P[1] + L[1] * d < 5000; d += 50) truth += 50 * density(P[0] + L[0] * d, P[1] + L[1] * d, P[2] + L[2] * d);
          const e = Math.abs(Math.exp(-readsOf(fn, KITS[0], c, at).sum) - Math.exp(-truth));
          off += e / 576;
          lit += Math.exp(-truth) / 576;
          if (e > 0.5) half += 1 / 576;
        }
      return { off, half, lit };
    };
    for (const deg of [5, 7, 10]) {
      const now = light(run, deg);
      const was = light(runFault, deg);
      ok(now.lit > 0.1 && now.lit < 0.9 && now.off < 0.01 && now.half === 0 && was.half > 0.01 && was.off > 5 * now.off, `under a sun at ${deg} degrees the light left by the far cloud (${now.lit.toFixed(2)} of it) is a fine march's (off by ${now.off.toFixed(3)} a cell in the mean, ${(100 * now.half).toFixed(0)}% of the cells by over a half); with G's reads a fixed 32 it is not (${was.off.toFixed(3)}, ${(100 * was.half).toFixed(0)}%: the square shadows)`);
    }
    const caught = cells.filter((c) => wrong(runFault, KITS[1], c) !== null).length;
    ok(caught > cells.length / 4, `and the fixed 32 fails the rule itself (${caught} of ${cells.length} cells, the low suns')`);
  }
}

// ------------------------------------------------------------------------------------------------ 6. the grids ride the wind
{
  /** The tip the wave started from, whose grids stood on the ground: its march and its cadence, loaded out of git. */
  const WIND_BASE = '4d6ed5c575586fd7a09632ce080e9815a21b2eb7';
  const { CLOUD_IN, CLOUD_RUN: R } = await import('../../../src/sky/clouds/cloudRun.ts');
  const { cleanLayer } = await import('../../../src/sky/clouds/cloudLayers.ts');
  const { BAKE_U } = await import('../../../src/sky/clouds/cloudBakeGpu.ts');
  const { climateFor } = await import('../../../src/world/weatherSchedule.ts');
  const { WIND_TUNE } = await import('../../../src/world/wind.ts');
  const FEED = TU.CLOUD_FEED;
  const S = B.BAKE_STATE;
  const N = B.BAKE_N;
  const GRIDS = [{ u: BAKE_U.bk0, cell: B.BAKE_GRIDS.near.cell }, { u: BAKE_U.bk1, cell: B.BAKE_GRIDS.far.cell }];
  const T0 = 1_796_000_000.5;
  const land = (id: string): void => {
    CLOUD_IN.tau = T0;
    R.attach({ planetId: id, packId: id, weights: climateFor(id, 5), groundY: 12.5, renderer: null });
  };
  /**
   * A flight under the run's own sky, the bake's frame `M`'s own `bakeStep` (a stand-in pass, its computes landed). Each line handed over
   * is baked as the compute bakes it: a stored cell's place is the camera plus its uniforms (single floats, the card's) and its offset in
   * the window, and what stands there then is each layer's cloud at that place less the layer's drift. `ground`: the planted fault, the
   * drift kept from the step, so the grids stand on the ground. `off(slot)`: the farthest any kept cell of the two grids, read where the
   * readers find it now, stands from where that layer's cloud it was baked from has gone.
   */
  const fly = (M: Any, o: { vx?: number; vz?: number; ground?: boolean } = {}) => {
    M.CLOUD_U.light.set(0.6, 0.64, 0.48, M.CLOUD_U.light.w);
    const step = M.GpuCloudPass.prototype.bakeStep as (ctx: Any) => boolean;
    const fake: Any = { bakeC: { landed: true, sheet() {}, hero() {}, frame: () => (B.bakeFrame(), O[1] > 0.5) }, bakeFrameNo: -10, bakeVersion: 0, bakeClockAt: 0.5, stoodAt: -10, renderer: {} };
    const pos = { x: 1234.567, y: 40, z: -2345.678 };
    const ctx: Any = { camera: { position: pos }, frame: 0, cameraCut: true, cutJump: true, dt: 1 / 60, realDt: 1 / 60, time: 0.5, realTime: 0.5 };
    const px = GRIDS.map(() => new Float64Array(N * N));
    const pz = GRIDS.map(() => new Float64Array(N * N));
    const at = GRIDS.map(() => new Int32Array(N * N).fill(-1));
    const drifts: number[][] = [];
    const place = (g: number, i: number, j: number): [number, number] => {
      const { u, cell } = GRIDS[g];
      return [pos.x + Math.fround(u.x) + B.bakeRelOf(i, u.z) * cell, pos.z + Math.fround(u.y) + B.bakeRelOf(j, u.w) * cell];
    };
    B.bakeReset();
    const tick = (dt = 1 / 60): boolean => {
      CLOUD_IN.tau += dt;
      pos.x += (o.vx ?? 0) * dt;
      pos.z += (o.vz ?? 0) * dt;
      R.frame();
      ctx.frame++;
      ctx.time += dt;
      ctx.realTime += dt;
      const drift = FEED.drift!;
      drifts.push(Array.from(drift));
      if (o.ground) FEED.drift = null;
      const valid = step.call(fake, ctx);
      FEED.drift = drift;
      ctx.cameraCut = ctx.cutJump = false;
      for (let q = 0; q < O[0]; q++)
        for (let k = 0; k < N; k++) {
          const [i, j] = L[q * 2] === 0 ? [k, L[q * 2 + 1]] : [L[q * 2 + 1], k];
          for (let g = 0; g < 2; g++) {
            const c = j * N + i;
            [px[g][c], pz[g][c]] = place(g, i, j);
            at[g][c] = drifts.length - 1;
          }
        }
      return valid;
    };
    const off = (slot: number): number => {
      const now = drifts[drifts.length - 1];
      let worst = 0;
      for (let g = 0; g < 2; g++)
        for (let c = 0; c < N * N; c++) {
          if (at[g][c] < 0) return Number.POSITIVE_INFINITY;
          const then = drifts[at[g][c]];
          const [x, z] = place(g, c % N, Math.floor(c / N));
          const dx = x - (px[g][c] - then[slot * 4] + now[slot * 4]);
          const dz = z - (pz[g][c] - then[slot * 4 + 1] + now[slot * 4 + 1]);
          worst = Math.max(worst, dx * dx + dz * dz);
        }
      return Math.sqrt(worst);
    };
    const run = (frames: number): boolean => {
      let v = false;
      for (let f = 0; f < frames; f++) v = tick();
      return v;
    };
    return { tick, run, off, pos, ctx };
  };
  type Flight = ReturnType<typeof fly>;
  /** The farthest off each layer's clouds over four seconds (two sweeps) of a flight whose grids are whole, looked at every eighth frame. */
  const worstOf = (f: Flight): number[] => {
    assert.ok(f.run(300), 'the grids whole after two sweeps');
    const w = R.layers.map(() => 0);
    for (let k = 0; k < 30; k++) {
      assert.ok(f.run(8), 'and kept whole');
      w.forEach((v, l) => (w[l] = Math.max(v, f.off(l))));
    }
    return w;
  };
  const m = (w: number[]): string => R.layers.map((l, i) => `${l.name} ${w[i] < 0.001 ? 'under a millimetre' : `${w[i].toFixed(1)} m`}`).join(', ');
  // (With the shadow's readers of its day: the march's shadow check asks them for the bake's depth, which today's have none of. And its own
  // give-way: today's holds none of the names it gave its steps away by.)
  const OLD = await atBase<Any>('src/sky/clouds/cloudMarch.ts', WIND_BASE, ['src/sky/clouds/cloudSunGpu.ts', 'src/sky/clouds/cloudDyn.ts']);
  const OLD_BAKE = await atBase<typeof B>('src/sky/clouds/cloudBake.ts', WIND_BASE);
  assert.ok(OLD && OLD_BAKE, "git hands over the base's march and cadence");
  // (The wind aloft at 10 m/s: with no wind's world attached the drift's speeds are the wind's floor, so the drift summed from its epoch
  // stands some thousands of kilometres out, as in the game.)
  const aloft = { low: WIND_TUNE.aloft.low, floor: WIND_TUNE.aloft.floor };
  WIND_TUNE.aloft.floor = 10;

  land('naboo');
  for (const [vx, vz] of [[0, 0], [60, -35], [-400, 250]]) {
    const w = worstOf(fly(MA, { vx, vz }));
    ok(I[19] === 0 && w[0] < 0.001 && w[1] > 27 && w[1] < 29.5 && w[2] < 0.001, `over Naboo's own decks in 10 m/s of wind aloft, the camera at ${Math.round(Math.hypot(vx, vz))} m/s, a kept cell of either grid stands off the cloud it was baked from by at most: ${m(w)} (the grids ride the low deck; its drift ${(Math.hypot(FEED.drift![0], FEED.drift![1]) / 1000).toFixed(0)} km by now)`);
  }
  {
    const w = worstOf(fly(MA, { vx: 60, vz: -35, ground: true }));
    ok(w[0] > 19 && w[0] < 20.4 && w[1] > 44 && w[1] < 47 && w[2] === w[0], `the planted fault: with the grids left standing on the ground the same rule fails: ${m(w)}`);
    const b = worstOf(fly(OLD, { vx: 60, vz: -35 }));
    ok(b.every((v, l) => Math.abs(v - w[l]) < 0.2), `as the march before the wave left them, run out of git: ${m(b)}`);
  }
  {
    // The low deck switched off: the lowest of the others takes its place.
    land('dantooine');
    R.setLayers(R.layers.map((l, k) => (k === 0 ? { ...l, on: false } : l)));
    const w = worstOf(fly(MA));
    ok(I[19] === 1 && w[1] < 0.001 && w[0] > 27, `with the low deck off (Dantooine's) the grids ride the lowest drawn, the ${R.layers[1].name}: ${m(w)}`);
  }
  {
    // The drift jumped under the same layer (the console's asked moment, a server's clock, the wind aloft's dials): the cells go along.
    land('naboo');
    const f = fly(MA);
    f.run(300);
    const was = Array.from(FEED.drift!.slice(0, 2));
    const r0 = O[3];
    CLOUD_IN.tau += 600;
    const valid = f.tick();
    const moved = Math.hypot(FEED.drift![0] - was[0], FEED.drift![1] - was[1]);
    const lines = O[0];
    const w = f.off(0);
    CLOUD_IN.tau += 86_400;
    const far = f.tick();
    ok(valid && moved > 1000 && moved < 8000 && w < 0.001 && !far && O[3] === r0 + 1, `the moment moved on by ten minutes: the low deck's drift jumps ${moved.toFixed(0)} m and every kept cell with its cloud (what came in handed over that frame, ${lines} lines, the grids still whole); a day on, past a quarter of the near grid, the grids start again`);
  }
  {
    // The weather clears the lowest deck: no version, the floor alone moves here.
    land('lok');
    R.holdLevel(0);
    R.holdNow();
    const f = fly(MA);
    f.run(300);
    const was = { slot: I[19], floor: I[5], version: FEED.version, resets: O[3], valid: O[1] };
    R.holdLevel(4);
    R.holdNow();
    const valid = f.tick();
    const slot = I[19];
    f.run(300);
    ok(was.slot === 0 && was.valid > 0.5 && slot === 1 && FEED.version === was.version && I[5] !== was.floor && !valid && O[3] === was.resets + 1 && f.off(1) < 0.001, `Lok's low deck cleared by the weather: the grids start again in the ${R.layers[1].name}'s frame (the stack's version does not move; the floor does, ${was.floor} to ${I[5]} m) and then ride it`);
  }
  {
    // Two decks of his whose bottoms share a 500 m slice, one laid on another drift a while ago, the lower one cleared by the weather:
    // neither the version nor the floor moves and the drifts stand nearer than a jump, so the lowest layer's own word is what says it.
    land('naboo');
    const lay = (drift: number): void => {
      R.setLayers([cleanLayer({ name: 'Sheet', types: ['stratus'], cover: [0, 0, 0, 0.8, 0.9], base: 900, drift: 1 }, null), cleanLayer({ name: 'Heaps', types: ['cumulus'], cover: [0.3, 0.3, 0.3, 0.3, 0.3], base: 1100, drift }, null)]);
    };
    const flip = (blind: boolean) => {
      lay(1);
      R.holdLevel(4);
      R.holdNow();
      R.frame();
      lay(1.6);
      const f = fly(MA);
      f.run(1200);
      const was = { slot: I[19], floor: I[5], version: FEED.version, resets: O[3], valid: O[1] > 0.5 };
      R.holdLevel(0);
      R.holdNow();
      if (blind) S[19] = 1;
      const valid = f.tick();
      const off = f.off(1);
      const unseen = was.slot === 0 && was.valid && I[19] === 1 && FEED.version === was.version && I[5] === was.floor;
      const resets = O[3] - was.resets;
      f.run(300);
      return { unseen, valid, off, resets, after: f.off(1) };
    };
    const w = flip(false);
    const b = flip(true);
    ok(w.unseen && !w.valid && w.resets === 1 && w.after < 0.001, 'two decks in one 500 m slice, the lower cleared by the weather: neither the version nor the floor moves, and the grids start again on the lowest layer\'s own word, then ride the other');
    ok(b.unseen && b.valid && b.resets === 0 && b.off > 50, `with that word blinded they are kept as whole while their cells stand ${b.off.toFixed(0)} m off the clouds they are read for`);
  }
  {
    // A still wind (both of the wind aloft's numbers at nought: every layer's drift is nought): the base to the bit, its lines, its valid
    // flag and every uniform, through a flight, a cut and a jump of 20 km; the base's own cadence run beside it on the same record.
    WIND_TUNE.aloft.low = 0;
    WIND_TUNE.aloft.floor = 0;
    let cadence = 0;
    const traceOf = (M: Any): number[] => {
      land('naboo');
      const f = fly(M, { vx: 60.3, vz: -35.7 });
      OLD_BAKE.bakeReset();
      const [resets, edges] = [O[3], O[4]];
      const out: number[] = [];
      for (let k = 0; k < 900; k++) {
        if (k === 420) f.ctx.cameraCut = f.ctx.cutJump = true;
        if (k === 700) f.pos.x += 20_000;
        out.push(f.tick() ? 1 : 0, O[0], O[1], O[3] - resets, O[4] - edges, ...L.slice(0, O[0] * 2));
        for (const v of [BAKE_U.bk0, BAKE_U.bk1, BAKE_U.bk2, BAKE_U.bk3]) out.push(v.x, v.y, v.z, v.w);
        OLD_BAKE.BAKE_IN.set(I.subarray(0, OLD_BAKE.BAKE_IN.length));
        OLD_BAKE.bakeFrame();
        if (OLD_BAKE.BAKE_OUT[0] !== O[0] || OLD_BAKE.BAKE_OUT[1] !== O[1] || OLD_BAKE.BAKE_LINES.slice(0, O[0] * 2).some((v, q) => v !== L[q])) cadence++;
      }
      return out;
    };
    const now = traceOf(MA);
    const still = FEED.drift!.every((v) => v === 0);
    const was = traceOf(OLD);
    ok(still && was.length === now.length && was.every((v, k) => Object.is(v, now[k])) && cadence === 0, `in a still wind every frame's lines, valid flag and uniforms are the base's to the bit over 15 s with a cut and a jump (${now.length} numbers, its march and its cadence out of git)`);
  }
  WIND_TUNE.aloft.low = aloft.low;
  WIND_TUNE.aloft.floor = aloft.floor;
}
console.log(`\ncloudBake: ${checks} checks passed`);
