// Row 24a's items 3 to 6 (the light bake's brief, `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`): the bake's pure part and
// its wiring. Every check runs the game's own code, or reads its source where node builds no WGSL.
//   1. the layout: each grid's every slice written by exactly one channel's texel (the seams' one shared slice twice, the same cell), and
//      a filtered tap (`bakePartOf`) never weighs a texel no slice of its grid is written to; a stored cell's place in its window;
//   2. the cadence (`bakeFrame`): the grids whole every period by the clock at 24, 60 and 165 frames a second, no row older than a period
//      and a frame; valid after two whole sweeps; the edges a moved centre brings in handed over that frame; every reset the brief names;
//   3. the floor, the live steps, the programs the dials ask for and the device's room; the dials on the shelf;
//   4. the march's and the computes' wiring: today's program binds nothing new, a bake program reads the bake once after its live steps,
//      the cell's density is the light steps' own code, the depth compute's kinds are the layout's.
// Run: node tools/swg/tests/cloudBake.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { atBase } from './atBase.ts';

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
  ok(Math.round((256 * 256 * (B.BAKE_D.depth + B.BAKE_R.depth) * 8) / 1e6) <= 47, "the two pictures are some 47 MB of half floats (the brief's 'about 45 MB', his 'fine')");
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
    const fake: Any = { bakeC: { landed: true, frame: () => (B.bakeFrame(), O[1] > 0.5) }, bakeFrameNo: -10, bakeVersion: 0, bakeClockAt: 0.5, stoodAt: -10, renderer: {} };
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
  ok(MA.bakeWantOf() === 6 && MA.bakeFits(), "a device held to WebGPU's default 16 sampled textures a stage draws the bake (the owner's word of 8 December: the bake's program binds 16, so it fits)");
  LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = 15;
  ok(MA.bakeWantOf() === 0 && !MA.bakeFits(), "a stage with no room for the bake's picture beside the march's draws today's light march whatever the switch says");
  LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = 32;
  ok(T.lightBake === 1 && T.liveSteps === 3 && T.longShadows === 0 && MA.bakeWantOf() === 6, "with room, the bake on with three live steps and the long shadows off to start (his choice of 7 December, having compared it with today's)");
  TU.tuneMarch({ longShadows: 'on', liveSteps: 2 });
  ok(MA.bakeWantOf() === 5 && MA.bakeVariantOf(5).bake === 2 && MA.bakeVariantOf(5).long === true && MA.bakeVariantOf(5).ceiling === false, 'two live steps and the long shadows are their own program');
  // The row's check: with the bake on, item 2's ceiling asked was built but the bake's program drawn whenever its grids were whole.
  MA.MARCH_ASK.ceiling = true;
  const withCeil = MA.bakeWantOf();
  MA.MARCH_ASK.ceiling = false;
  ok(withCeil === 0 && MA.bakeWantOf() === 5, "the ceiling asked asks for no bake (its program the one drawn, no bake dispatch in its time); let go, the bake's again");
  TU.tuneMarch({ lightBake: 'off' });
  ok(MA.bakeWantOf() === 0 && MA.bakeVariantOf(0) === MA.MARCH_PLAIN, "off, today's program");
  // Row 24a's item 0: the light probes (debugging's), drawn in the bake's place whatever the switch says, never with the ceiling asked.
  const probeKeys = MA.LIGHT_PROBES.map((_: string, k: number) => {
    MA.MARCH_ASK.probe = k + 1;
    return MA.bakeWantOf();
  });
  MA.MARCH_ASK.ceiling = true;
  const probeCeil = MA.bakeWantOf();
  MA.MARCH_ASK.ceiling = false;
  MA.MARCH_ASK.probe = 0;
  ok(MA.LIGHT_PROBES.join() === 'live,today,todayDetail,truth,nearGrid,farGrid' && probeKeys.join() === '9,10,11,12,13,14' && probeKeys.every((k: number, i: number) => MA.bakeVariantOf(k).probe === i + 1 && MA.bakeVariantOf(k).bake === 3 && MA.bakeVariantOf(k).long === false) && probeCeil === 0 && MA.bakeWantOf() === 0, "a light probe asked is a bake program of High's three live steps with the switch off, none with the ceiling asked, and let go today's again");
  ok([0, 2, 3, 4, 5, 6, 7].every((k) => !(MA.bakeVariantOf(k).probe ?? 0)) && MA.bakeVariantOf(8) === MA.MARCH_PLAIN, "no bake program and not today's carries a probe");
  const said = TU.tuneMarch({ lightBake: 'sometimes' });
  ok(said.length === 1 && T.lightBake === 0, 'a switch takes 0, 1, off or on, and says so otherwise');
  Object.assign(T, keep);
  for (const t of ['low', 'medium', 'high', 'ultra']) TU.setCloudTier(t);
  const R = TU.CLOUD_TIER_STEPS as Any;
  ok(R.low.liveSteps === 1 && R.medium.liveSteps === 2 && R.high.liveSteps === 3 && R.ultra.liveSteps === 3, 'the tiers set the live steps: Low 1, Medium 2, High and Ultra 3');
  TU.setCloudTier('high');
  Object.assign(T, keep);
  // (Row 24a's close: the long shadows, their reach and the openness stand in the clouds' shadows' group beside the switch, the march
  // keeping the switch, the live steps and the period.)
  const groups = DI.marchDialGroups() as Any[];
  const march = groups.find((g: Any) => g.title === 'The march')!.dials as Any[];
  const shadows = groups.find((g: Any) => g.title === DI.CLOUD_SHADOWS_GROUP)!.dials as Any[];
  const byKey = (k: string) => [...march, ...shadows].find((d) => d.key === `tune.march.${k}`);
  const sw = byKey('lightBake');
  const ls = byKey('liveSteps');
  ok(sw.kind === 'choice' && sw.choices.join() === 'off,on' && sw.get() === 'on' && byKey('longShadows').get() === 'off' && ls.step === 1 && ls.min === 1 && ls.max === 3 && byKey('bakePeriod').unit === 's' && byKey('openness').min === 0 && byKey('longReach').unit === 'm', 'on the shelf (the menu and the lab read one list): the switch and the long shadows as off and on, the live steps whole 1 to 3, the period in seconds, the openness from nought, the reach in metres');
  ok(['lightBake', 'liveSteps', 'bakePeriod', 'longShadows', 'longReach', 'openness'].every((k) => typeof byKey(k).note === 'string' && byKey(k).note.length > 40), 'each says what it does');
  ok(byKey('openness').label === 'Sky light under higher clouds' && /more is more shade/.test(byKey('openness').note), 'the openness reads more = more on the shelf: "Sky light under higher clouds" (the check read "Sky openness" backwards: more of it, less open)');
}

// ------------------------------------------------------------------------------------------------ 4. the wiring
{
  const now = src('src/sky/clouds/cloudMarch.ts');
  ok(/const BKT = v\.bake > 0 \? texture3D\(s\.bake\) : null;/.test(now) && /const BK = v\.bake > 0 \? bakeUniformNodes\(g\)/.test(now), "today's program binds nothing new: the bake's picture and its frame only in a bake program");
  ok(/if \(v\.bake > 0 && !probing\) tau\.addAssign\(bakeReadNodes\(BKT, BK, p, y, v\.long\)\);/.test(now), 'a bake program adds one read of the bake for every layer at once, after its live steps (and the long shadows in that read)');
  ok(/if \(v\.bake > 0\) \{\n {14}kernelRun\(BAKE_PICKS\[liveStepsOf\(v\.bake\)\]\);/.test(now) && /const spanL = v\.ceiling \|\| \(v\.bake > 0 && !probeToday\) \? T1\.z\.mul\(LIGHT_STEPS\.ends\[DEPTH_STEPS - 1\]\) : T1\.z;/.test(now), "its live steps are the cone's own, and its low layers' `meets` takes the live span");
  // (The clouds' consolidation, C3.4's check: the light steps' loop takes the depth's steps as the run's first ones (`inDepth`'s
  // `ls < under`, `under` their count), which holds only of picks in order. A pick list out of order would give the rims' depth wrong
  // with nothing else to say so, so every run `kernelRun` is handed, at each of its four calls, is read from the game's own lists here.)
  {
    const LI = await import('../../../src/sky/clouds/cloudLight.ts');
    const cone = LI.LIGHT_STEPS.ends.length - 1;
    const [lo, hi] = TU.CLOUD_TUNE_RANGE.lightCone as readonly number[];
    const runs: (readonly number[])[] = [...B.BAKE_PICKS, [0, 1, 2], Array.from({ length: cone }, (_, k) => k)];
    for (let n = lo; n <= hi; n++) runs.push(TU.lightPicksOf(n), TU.lightPicksOf(n).filter((k: number) => k < MA.DEPTH_STEPS));
    const bad = runs.filter((r) => r.some((k, i) => i > 0 && k <= r[i - 1])).map((r) => r.join(','));
    const calls = now.match(/\bkernelRun\(/g)?.length ?? 0;
    const sites = /kernelRun\(BAKE_PICKS\[liveStepsOf\(v\.bake\)\]\)/.test(now) && /kernelRun\(\(whole \? \[0, 1, 2\] : lightPicksOf\(reads\)\)\.filter\(\(k\) => k < DEPTH_STEPS\)\)/.test(now) && /kernelRun\(lightPicksOf\(reads\)\)/.test(now) && /kernelRun\(Array\.from\(\{ length: cone \}, \(_, k\) => k\)\)/.test(now);
    ok(calls === 4 && sites && runs.length === B.BAKE_PICKS.length + 2 + 2 * (hi - lo + 1) && bad.length === 0, `every run of the light steps' loop stands in order, so the depth's steps lead it: the bake's picks, the ceiling's, \`lightPicksOf\`'s for ${lo} to ${hi} reads and the cone's ${cone}, at kernelRun's four calls (${calls})${bad.length ? `; out of order: ${bad.join(' | ')}` : ''}`);
  }
  ok(/const probing = v\.bake > 0 && \(v\.probe \?\? 0\) > 0;/.test(now) && /const cellP = probeLive \|\| probeGrid \? bakeDensityFn\(R, Q, densL, cutL\) : null;/.test(now) && /const detK = k === PROBE_STEP && v\.probe === 3 \? float\(1\) : detL;/.test(now), "item 0's light probes are built in a probe program alone: today's and the bake's programs build none of them (their WGSL the build before's)");
  ok(/v\.bake > 0 && !probing \? d\.z\.add\(BK\.bk3\.z\.mul\(bakeOpenNodes\(BKT, BK, p, face, d\.w\)\)\) : d\.z/.test(now), "the sky's openness adds to the column above in a bake program alone");
  const dens = now.slice(now.indexOf('function bakeDensityFn('), now.indexOf('export interface BakeSources'));
  ok(/densL\(p, y, fp\)/.test(dens) && /cutPlaceNodes\(R, Q, 'BK', bl, p, y, s0, s1, hiP\)/.test(dens) && /recipeCoverWiredOf\(SHAPE_NODE, keepL, s0, g3k, pc\.cells, Q, rimsL/.test(dens) && /cutL\(p, y, float\(1\), bl,/.test(dens), "a cell's density is the light steps' own code at the cell's own point: ours' light form, the cut's place, its own cover and his detail read (stage 0's correction)");
  const comp = now.slice(now.indexOf('export function bakeComputes('), now.indexOf("// ---------------------------------------------------------------- the march's graph"));
  ok(/computeKernel\(\[64\]\)/.test(comp) && !/\.compute\(/.test(comp) && /storageTexture3D\(DP, ivec3\(t\.i, t\.j, t\.k\), out\)\.toWriteOnly\(\)\.toStack\(\);/.test(comp) && /storageTexture3D\(RP, ivec3\(t\.i, t\.j, k\), out\)\.toWriteOnly\(\)\.toStack\(\);/.test(comp), 'both computes are kernels dispatched by a kept size (no count, so nothing is made a dispatch), each texel written once with its four channels');
  ok(/int\(BAKE_KIND\.nearR\)/.test(comp) && /int\(BAKE_R\.farOAt\)/.test(comp) && /reach\.mul\(BAKE_FROM\)/.test(comp) && /int\(BAKE_READS\)/.test(comp), "the depth compute's kinds and spans are the layout's own numbers");
  const gpu = src('src/sky/clouds/cloudBakeGpu.ts');
  ok(/if \(!this\.landed\) return false;/.test(gpu) && /renderer\.compute\(this\.dens, this\.dispatchD\);/.test(gpu) && /renderer\.compute\(this\.depth, this\.dispatchR\);/.test(gpu), 'dispatched only once landed (a compute drawn before it lands throws), each by its kept size');
  const follow = now.slice(now.indexOf('  private followReads()'), now.indexOf('  readsReady(): Promise<void>'));
  ok(/bakeWantOf\(\) === this\.bakeKey\)\) return;/.test(follow) && /setTimeout\(this\.startReadsLater, 0\);/.test(follow) && /const bakeSame = /.test(follow) && /jobs\.push\(this\.bakeComputesReady\(\)\);/.test(follow), "a moved bake switch, live steps or long shadows builds its pair (and the computes) from a timer off the frame, today's pair kept as it is");
  ok(/const baking = this\.bakeValid && this\.bakeG !== null && this\.bakeOff !== null;/.test(now), "the bake's program is drawn only while its grids are whole, today's meanwhile");
  // Row 24a's close: the quick first sweep's wiring, the app's frame saying whether the screen stands, the bake's frame baking whole on
  // the cadence's word, and the settle waiting for it within its bound, drawing a frame each time it looks.
  const app = src('src/main.ts').replace(/\r\n/g, '\n');
  ok(/BAKE_QUICK\.screen = this\.loadingScreen\.opaque \? 1 : 0;/.test(app) && /I\[15\] = BAKE_QUICK\.screen;/.test(now) && /if \(BAKE_OUT\[7\] > 0\.5\) \{\n {6}this\.wholeNow\(renderer\);/.test(gpu.replace(/\r\n/g, '\n')) && /BAKE_QUICK\.settled = \(\) => cloudPassNow\(\)\?\.bakeSettled\(\) \?\? true;/.test(now), "behind an opaque screen the app's frame asks the bake whole, the bake's frame bakes both grids whole on the cadence's word");
  ok(/while \(!BAKE_QUICK\.settled\(\) && performance\.now\(\) - tBake < LOADING_TUNE\.bakeWaitMs\) \{\n {8}await new Promise\(\(r\) => setTimeout\(r, 20\)\);\n {8}this\.drawFrame\(\);/.test(app), 'the settle waits for the grids whole within `bakeWaitMs`, a frame drawn each time it looks (no frame waits on a program: the bake\'s computes are landed before it is asked)');
  // The row's check: a slice's height is its cell's times the upward stretch (`bk3.w`) wherever a height is made a slice or a slice a
  // height, in the computes and the march's reads alike, so one stretch moves every one of them together (at 1, each the build before's
  // number to the bit, a product by one).
  const reads = now.slice(now.indexOf('function bakeReadNodes('), now.indexOf('function bakeDensityFn('));
  const heightsAll = reads + comp;
  const toSlice = heightsAll.match(/\.sub\(B\.bk2\.x\)\.div\(/g) ?? [];
  const toSliceUp = heightsAll.match(/\.sub\(B\.bk2\.x\)\.div\(B\.bk2\.[yz]\.mul\(B\.bk3\.w\)\)/g) ?? [];
  const toHeight = heightsAll.match(/B\.bk2\.x\.add\(float\((m|slice)\)\.mul\([^)]*\)\)/g) ?? [];
  // (Seven and seven: the march's read takes three, the one-grid read of item 0's light probes, debugging's, two more, the computes two.)
  ok(toSlice.length === 7 && toSliceUp.length === 7 && toHeight.length === 2 && toHeight.every((t) => /cell\.mul\(B\.bk3\.w\)/.test(t)) && /int\(ceil\(max\(B\.bk2\.w\.sub\(yW\), 0\)\.div\(B\.bk2\.y\.mul\(B\.bk3\.w\)\)\)\)/.test(comp), `every height made a slice (${toSlice.length}) and every slice made a height (${toHeight.length}), and the openness's upward reads, take the slice's stretched height`);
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
console.log(`\ncloudBake: ${checks} checks passed`);
