// The cloud bench's measures (tools/swg/bench/clouds/measure.mjs) on synthetic pictures with known answers: a noise patch of
// known spread (grain), a straight and a ragged base line (base-line RMS), a banded column and a plain one (the sawtooth, read
// the shape study's way and the bench's first way), a known count of specks and holes (edge), a regular field (texture and
// element angle), a known shift (ghost share), the growth and fine-to-billow ratio's formula, a box's colour, one job through
// the worker's file path and one of three captures (their median and spread), a target judged on a median and marked unsure
// where the spread crosses it, the settle's rule (the ratio to three captures back, at least five captures), and the dials'
// command line refusing JSON a shell has stripped, in words that name the @file form.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { encodePng } from '../png.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMeasures } from '../bench/clouds/measureJob.mjs';
import { evaluateTargets, unsureOf } from '../bench/clouds/page.mjs';
// BENCH_MEASURE names another copy of the library (a broken one, to prove each check fails when its measure is wrong).
const M = await import(process.env.BENCH_MEASURE ? pathToFileURL(process.env.BENCH_MEASURE).href : '../bench/clouds/measure.mjs');
const { LIN, Lstar, grain, baseLine, sawtooth, edge, texture, elementAngle, ghost, roughGrowth, colourBoxes, frameChange, cloudShare, speck, degPerPx, medianSpread, settleStep } = M;

let failed = 0, passed = 0;
function check(name, ok, said) {
  if (ok) passed++;
  else { failed++; console.log(`FAIL ${name}: ${said}`); }
}

// An sRGB byte giving a grey of L* `L` (the inverse of the measures' own reading).
const Yof = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3);
function byteOfLinear(y) {
  let lo = 0, hi = 255;
  while (lo < hi) { const m = (lo + hi) >> 1; if (LIN[m] < y) lo = m + 1; else hi = m; }
  return lo > 0 && Math.abs(LIN[lo - 1] - y) < Math.abs(LIN[lo] - y) ? lo - 1 : lo;
}
const greyOf = (L) => byteOfLinear(Yof(L));
function picture(w, h, fill) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fill(x, y);
    const o = (y * w + x) * 4;
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  return { w, h, d };
}
// A seeded generator and Gaussian draws, so every run is the same picture.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { const u = Math.max(1e-12, r()); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }

// ---- 1. grain: white noise of 3 L* about L* 70 (a pixel less its 5 by 5 mean keeps sqrt(24/25) of the spread; the 8-bit
// steps add about 0.1 L*)
{
  const r = rng(7);
  const img = picture(240, 240, () => { const g = greyOf(70 + 3 * gauss(r)); return [g, g, g]; });
  const res = grain(img);
  const want = 3 * Math.sqrt(24 / 25);
  check('grain of a 3 L* noise patch', Math.abs(res.grain - want) < 0.15 && Math.abs(res.grainAll - want) < 0.15, `grain ${res.grain} grainAll ${res.grainAll}, wanted ${want.toFixed(2)}`);
  check('grain: the lit L* of the patch', Math.abs(res.litL - 70) < 1.5, `litL ${res.litL}`);
  const flat = grain(picture(240, 240, () => [greyOf(70), greyOf(70), greyOf(70)]));
  check('grain of a flat patch is nought', flat.grain === 0 && flat.grainAll === 0, J(flat));
  // A smooth ramp of 0.1 L* a pixel: the 5 by 5 mean takes a straight ramp out whole, so no grain, though its spread is not
  // nought (only the 8-bit steps are left, about 0.1 L*).
  const ramp = grain(picture(240, 240, (x) => { const g = greyOf(50 + 0.1 * x); return [g, g, g]; }));
  check('grain of a smooth ramp is the 8-bit steps alone', ramp.grainAll < 0.2 && ramp.spread > 0.6, J(ramp));
  const sp = speck(img);
  check('speck share of a noise patch is high, of a flat one nought', sp.all.speck > 20 && speck(picture(240, 240, () => [180, 180, 180])).all.speck === 0, J(sp));
}

// ---- 2. the base line: dark above, light below, straight at row 60 or ragged by 6 px on a 40 px period
{
  const straight = picture(320, 120, (x, y) => { const g = greyOf(y < 60 ? 50 : 80); return [g, g, g]; });
  const s = baseLine(straight, [0, 0, 1, 1]);
  check('a straight base line', s.fit && s.fit.rmsPx < 0.3 && s.rmsShare < 0.002 && Math.abs(s.fit.slope) < 0.01 && Math.abs(s.riseMedianL - 30) < 1, J(s));
  const ragged = picture(320, 120, (x, y) => { const g = greyOf(y < 60 + 6 * Math.sin((2 * Math.PI * x) / 40) ? 50 : 80); return [g, g, g]; });
  const q = baseLine(ragged, [0, 0, 1, 1]);
  // A sine of 6 px has an RMS of 4.24 px; the 9 columns' smoothing takes it to about 3.9.
  check('a ragged base line', q.fit && q.fit.rmsPx > 3.2 && q.fit.rmsPx < 4.6 && Math.abs(q.rmsShare - q.fit.rmsPx / 320) < 1e-3, J(q));
}

// ---- 3. the sawtooth: blue sky over a grey heap whose L* climbs 3 over 14 px and drops over 6 (a 20 px period), on a slow
// gradient of 0.02 L* a px; and the same heap with no bands. Read the study's way, a tooth rises 3 plus the gradient's 0.26
// from its seam to its brightest row, less what the 3 px smoothing takes off the seam and the peak (about 0.5): some 2.8.
{
  const saw = (y) => { const p = y % 20; return p < 14 ? (3 * p) / 14 : 3 - (3 * (p - 14)) / 6; };
  const banded = picture(40, 400, (x, y) => (y < 60 ? [70, 120, 210] : (() => { const g = greyOf(65 + 0.02 * y + saw(y)); return [g, g, g]; })()));
  const b = sawtooth(banded, [0, 0, 1, 1]);
  check('a banded column: its period (the seams 20 px apart)', b.periodPx !== null && Math.abs(b.periodPx - 20) <= 1 && b.teeth >= 12, J(b));
  check('a banded column: its depth, the study\'s rise from each seam', b.depthL > 2.4 && b.depthL < 3.3, J(b));
  check('a banded column: its rise over some 13 px and its drop over some 7', Math.abs(b.risePx - 13.5) <= 1.5 && Math.abs(b.dropPx - 6.5) <= 1.5 && b.dropL > 2 && b.dropL < b.depthL, J(b));
  check('a banded column: its seams on the bands\' minima', b.seams.every((r) => r % 20 === 0 || r % 20 === 19 || r % 20 === 1), J(b.seams));
  check('a banded column: the bench\'s first reading, named apart', Math.abs(b.residualPeriodPx - 20) <= 1 && b.residualL > 2.3 && b.residualL < 3.4, J(b));
  // The same bands in a box that is all cloud, cream at the top and grey lower down (no sky to split off: every row is kept).
  const allCloud = picture(40, 160, (x, y) => { const g = greyOf(62 + saw(y)); return [Math.min(255, g + 6 - Math.round(y / 30)), g, Math.max(0, g - 6 + Math.round(y / 30))]; });
  const ac = sawtooth(allCloud, [0, 0, 1, 1]);
  check('an all-cloud banded column', ac.rows >= 100 && ac.periodPx !== null && Math.abs(ac.periodPx - 20) <= 1 && ac.depthL > 2.3 && ac.depthL < 3.6 && ac.residualL > 2.3 && ac.residualL < 3.6, J(ac));
  const plain = picture(40, 400, (x, y) => (y < 60 ? [70, 120, 210] : (() => { const g = greyOf(65 + 0.02 * y); return [g, g, g]; })()));
  const p = sawtooth(plain, [0, 0, 1, 1]);
  check('a plain column has no bands, either reading', p.teeth === 0 && p.depthL === 0 && p.residualL !== null && p.residualL < 0.6, J(p));
  // A heap's top edge over another cloud (L* falling 10 over 12 rows, then the bands): the study's reading starts at the first
  // seam below the edge and reads the bands alone.
  const topped = picture(40, 200, (x, y) => { const L = y < 40 ? 75 : y < 52 ? 75 - (10 * (y - 40)) / 12 : 65 + saw(y - 52); const g = greyOf(L); return [Math.min(255, g + 8), g, Math.max(0, g - 8)]; });
  const t = sawtooth(topped, [0, 0, 1, 1]);
  check('a top edge: the study\'s reading keeps to the bands below it', t.depthL > 2.3 && t.depthL < 3.3 && t.seams[0] >= 51 && Math.abs(t.periodPx - 20) <= 1, J(t));
}

// ---- 4. specks and holes: white cloud on the left, blue sky on the right, five 2 by 2 islands of cloud in the sky and three
// 2 by 2 holes of sky in the cloud (none touching the box's edge)
{
  // Five islands, one more touching the box's right edge (not a speck: it may run on outside the box), and two pixels that meet
  // only at a corner (two specks by the study's four neighbours, not one).
  const isl = [[130, 20], [150, 40], [170, 70], [140, 95], [180, 100], [198, 50]];
  const hol = [[30, 30], [60, 60], [40, 90]];
  const inSq = (x, y, list) => list.some(([a, b]) => x >= a && x < a + 2 && y >= b && y < b + 2);
  const corner = (x, y) => (x === 160 && y === 10) || (x === 161 && y === 11);
  const img = picture(200, 120, (x, y) => {
    const cloud = (x < 100 && !inSq(x, y, hol)) || inSq(x, y, isl) || corner(x, y);
    return cloud ? [240, 240, 240] : [80, 130, 220];
  });
  const e = edge(img, [0, 0, 1, 1], { speckPx: 16, degPerPx: 0.1 });
  check('seven specks and three holes counted', e.specks === 7 && e.holes === 3, J({ specks: e.specks, holes: e.holes }));
  check('specks and holes per 1,000 boundary px', Math.abs(e.specksPer1000 - (7000 / e.boundaryPx)) < 0.01 && Math.abs(e.holesPer1000 - (3000 / e.boundaryPx)) < 0.01, J(e));
  check('a hard edge is about a pixel wide', e.edgePx && e.edgePx.median <= 2.1, J(e.edgePx));
  check('the cloud share of the box', Math.abs(e.cloudShare - (100 * 120 - 12 + 24 + 2) / (200 * 120)) < 0.002, String(e.cloudShare));
  // A soft edge: a linear ramp from cloud to sky over 20 px reads about 20 px wide (the measure's 10 to 90 width for a ramp
  // is 0.8 of it, through the gradient's own reading of the full contrast over the steepest slope: 20).
  const soft = picture(200, 60, (x) => { const t = Math.min(1, Math.max(0, (x - 90) / 20)); return [Math.round(240 + (80 - 240) * t), Math.round(240 + (130 - 240) * t), Math.round(240 + (220 - 240) * t)]; });
  const s = edge(soft, [0, 0, 1, 1], { degPerPx: 0.1 });
  check('a 20 px ramp reads 15 to 25 px wide, its angle at 0.1 degrees a px', s.edgePx && s.edgePx.median > 15 && s.edgePx.median < 25 && Math.abs(s.edgeDeg - s.edgePx.median * 0.1) < 0.01, J(s.edgePx));
}

// ---- 5. a regular field: L* waves with a 40 px period across and 20 px down (Ly / Lx a half; a cell's width half a period)
{
  const img = picture(300, 300, (x, y) => { const g = greyOf(60 + 6 * Math.cos((2 * Math.PI * x) / 40) * Math.cos((2 * Math.PI * y) / 20)); return [g, g, g]; });
  const t = texture(img, [0.1, 0.1, 0.9, 0.9]);
  check('texture: Ly / Lx of a 40 by 20 px field', t.ratio !== null && Math.abs(t.ratio - 0.5) < 0.12, J(t));
  check('texture: first minima at half a period', Math.abs(t.minX - 20) <= 1 && Math.abs(t.minY - 10) <= 1, J(t));
  // The correlation of cos(2 pi k / P) falls under a half at k = P / 6: 6.7 px across (7), 3.3 down (4).
  check('texture: the half-correlation lags', Math.abs(t.Lx - 7) <= 1 && Math.abs(t.Ly - 4) <= 1, J(t));
  const e = elementAngle(img, [0.1, 0.1, 0.9, 0.9], 0.1);
  check('element angle: a cell of 20 and 10 px at 0.1 degrees a px', Math.abs(e.elementDeg - 1.5) < 0.15, J(e));
  check('degrees a pixel, the study way', Math.abs(degPerPx(60, 805) - 0.0745) < 1e-4, String(degPerPx(60, 805)));
}

// ---- 6. ghost share: a bright bar 10 px wide moved 4 px leaves 8 px of pixels apart in every row of its height
{
  const bar = (x0) => picture(200, 100, (x, y) => (y >= 20 && y < 80 && x >= x0 && x < x0 + 10 ? [250, 250, 250] : [60, 100, 200]));
  const g = ghost(bar(50), bar(54));
  check('ghost: 8 px by 60 rows of 200 by 100 over 6 L*', Math.abs(g.over6 - (100 * 8 * 60) / (200 * 100)) < 0.01, J(g));
  check('ghost of a frame against itself is nought', ghost(bar(50), bar(50)).over6 === 0, '');
  // A frame lighter by 4 L* all over is no trail: nothing is more than 6 apart.
  const lit = ghost(picture(100, 100, () => { const g = greyOf(64); return [g, g, g]; }), picture(100, 100, () => { const g = greyOf(60); return [g, g, g]; }));
  check('ghost: 4 L* lighter all over is under the 6 L* line', lit.over6 === 0 && Math.abs(lit.signed - 4) < 0.3, J(lit));
  const fc = frameChange(bar(50), bar(54));
  check('frame change: the same 8 px by 60 rows over 2 L*', Math.abs(fc.over2 - 2.4) < 0.01, J(fc));
}

// ---- 7. the growth's formula and a box's colour
{
  const r = roughGrowth({ 1: 0.5, 2: 1, 4: 1.4, 8: 2, 16: 2.8, 32: 4 });
  check('roughness growth H and fine-to-billow', r.H === 0.5 && r.fineToBillow === 0.25, J(r));
  const g = greyOf(80);
  const img = picture(100, 100, (x, y) => (y < 50 ? [g, g, g] : [70, 110, 200]));
  const c = colourBoxes(img, { boxes: { cloud: [0, 0, 1, 0.5], sky: [0, 0.5, 1, 1] } });
  const skyY = 0.2126 * LIN[70] + 0.7152 * LIN[110] + 0.0722 * LIN[200];
  check('a grey box: its lit L* and no warmth', Math.abs(c.box.litL - 80) < 0.5 && Math.abs(c.box.litWarm) < 1e-3 && Math.abs(c.box.darkVsLit - 1) < 1e-6, J(c.box));
  check('a grey box against its sky', Math.abs(c.box.litVsSky - Yof(80) / skyY) < 0.02 && Math.abs(c.box.skyL - Lstar(skyY)) < 0.01, J(c.box));
}

// ---- 8. one job through the worker's path: a frame and its clouds-off twin written as PNGs, cropped, measured
{
  const dir = mkdtempSync(path.join(tmpdir(), 'bench-measure-'));
  try {
    const off = picture(200, 100, () => [70, 110, 200]);
    const on = picture(200, 100, (x, y) => (x >= 80 && x < 120 && y < 50 ? [235, 235, 235] : [70, 110, 200]));
    writeFileSync(path.join(dir, 'on.png'), encodePng(on.w, on.h, on.d));
    writeFileSync(path.join(dir, 'off.png'), encodePng(off.w, off.h, off.d));
    check('cloud share of a frame', cloudShare(on, off) === 10, String(cloudShare(on, off)));
    const r = runMeasures({ id: 1, kind: 'still', files: { on: path.join(dir, 'on.png'), off: path.join(dir, 'off.png') }, crop: 0.5, fov: 60, measures: [{ m: 'share', as: 'share' }, { m: 'grain', as: 'grain' }] });
    // The middle half of the width (x 50 to 150) holds the 40 by 50 block: a fifth of it.
    check('a job: the share inside the photo\'s field', r.measures.share === 20, J(r.measures));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---- 9. the median of several captures and its spread: numbers by the median over those that gave one (the mean of the
// middle two for an even count), their least and most beside; arrays and words the first capture's
{
  const r = medianSpread([{ a: 1, b: { c: 5, d: [1, 2] }, e: 'x' }, { a: 3, b: { c: 2, d: [9, 9] }, e: 'y' }, { a: 2, b: { c: null, d: [1, 2] } }]);
  check('median and spread: a number', r.median.a === 2 && J(r.spread.a) === '[1,3]', J(r));
  check('median and spread: a nested number with a null among them', r.median.b.c === 3.5 && J(r.spread.b.c) === '[2,5]', J(r));
  // Lopsided values, so a mean (4.33, 3) cannot pass for the median (2, 1.5).
  const lop = medianSpread([{ a: 1 }, { a: 10 }, { a: 2 }]);
  const lop4 = medianSpread([{ a: 1 }, { a: 2 }, { a: 1 }, { a: 8 }]);
  check('median and spread: the middle value, not the mean, of lopsided captures', lop.median.a === 2 && J(lop.spread.a) === '[1,10]' && lop4.median.a === 1.5, J({ lop, lop4 }));
  check('median and spread: an array and a word are the first capture\'s', J(r.median.b.d) === '[1,2]' && !('d' in r.spread.b) && r.median.e === 'x', J(r));
  // Three captures through the worker's path: cloud shares of 10, 20 and 15 per cent of the frame against one twin.
  const dir = mkdtempSync(path.join(tmpdir(), 'bench-captures-'));
  try {
    const off = picture(100, 100, () => [70, 110, 200]);
    writeFileSync(path.join(dir, 'off.png'), encodePng(off.w, off.h, off.d));
    const ons = [10, 20, 15].map((rows, k) => {
      const on = picture(100, 100, (x, y) => (y < rows ? [235, 235, 235] : [70, 110, 200]));
      const f = path.join(dir, `on${k}.png`);
      writeFileSync(f, encodePng(on.w, on.h, on.d));
      return f;
    });
    const j = runMeasures({ id: 2, kind: 'still', files: { on: ons, off: path.join(dir, 'off.png') }, crop: null, fov: 60, measures: [{ m: 'share', as: 'share' }] });
    check('three captures: the median share and its spread', j.captures === 3 && j.measures.share === 15 && J(j.spread.share) === '[10,20]', J(j));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // A target judged on the median, and unsure where the spread crosses it (the checker's V2 specks: 11.87 then 2.96 against 4).
  const results = { views: { T: { shots: { main: {
    base: { measures: { m: { v: 3 } }, spread: { m: { v: [2.5, 3.5] } }, exposure: { used: 'own' } },
    tree: { measures: { m: { v: 3.8 } }, spread: { m: { v: [2.9, 11.9] } }, exposure: { used: 'shared', base: { exposure: 0.31 } } },
  } } } } };
  const [row] = evaluateTargets(results, [{ id: 'T', targets: [{ name: 'specks', at: 'm.v', op: '<=', value: 4 }] }]);
  check('a target on the median: met and sure', row.base === 3 && row.baseMet === true && row.baseUnsure === false && J(row.baseSpread) === '[2.5,3.5]', J(row));
  check('a target on the median: met but unsure, the spread across it', row.tree === 3.8 && row.treeMet === true && row.treeUnsure === true, J(row));
  check('a target row says which exposure each build stood at', /own eye/.test(row.exposure.base) && /held at the base's 0.31/.test(row.exposure.tree), J(row.exposure));
  const band = { op: 'between', value: [0.45, 0.65] };
  check('a band target: a spread reaching both sides is unsure, one inside is not', unsureOf(band, 0.55, [0.4, 0.7]) && !unsureOf(band, 0.55, [0.5, 0.6]) && unsureOf(band, 0.7, [0.6, 0.8]) && !unsureOf(band, 0.3, [0.2, 0.4]), '');
}

// ---- 10. the settle's rule: a capture counts only while the change against three back is no more than 1.3 times the change
// against the last, and never before the fifth capture
{
  const feed = (pairs) => { const st = {}; for (const [last, far, over2 = 0.1] of pairs) { settleStep(st, { meanAbs: last, over2 }, far === null ? null : { meanAbs: far }); if (st.done) break; } return st; };
  const flicker = feed([[0.5, null], [0.5, null], ...Array.from({ length: 10 }, () => [0.5, 0.5])]);
  check('a stationary flicker over the thresholds ends at its floor', flicker.done && flicker.why === 'at its floor' && flicker.n === 7, J(flicker));
  const quiet = feed([[0.1, null], [0.1, null], ...Array.from({ length: 10 }, () => [0.1, 0.1])]);
  check('a quiet picture under the thresholds ends at the fifth capture, not before', quiet.done && quiet.why === 'under the thresholds' && quiet.n === 5, J(quiet));
  // The checker's dial A/B: under the thresholds, still converging (1.78 times larger three back): it never ends.
  const converging = feed([[0.19, null], [0.19, null], ...Array.from({ length: 20 }, () => [0.19, 0.34])]);
  check('a converging picture under the thresholds does not end', !converging.done && converging.n === 22 && Math.abs(converging.ratio - 0.34 / 0.19) < 1e-9, J(converging));
  // A drift that stops falling but still converges (V1's ratio 3.1) does not end at its floor either.
  const drifting = feed([[0.6, null], [0.6, null], ...Array.from({ length: 20 }, () => [0.6, 1.86])]);
  check('a drift at its floor but converging does not end', !drifting.done, J(drifting));
  // 1.3 exactly counts; 1.45 (V6's) does not.
  const at13 = feed([[2, null], [2, null], ...Array.from({ length: 10 }, () => [2, 2.6, 5])]);
  const at145 = feed([[2, null], [2, null], ...Array.from({ length: 10 }, () => [2, 2.9, 5])]);
  check('the ratio\'s line: 1.3 counts, 1.45 does not', at13.done && !at145.done, J({ at13, at145 }));
  // No slack for a small change (the 1154 stand's first settle once left at 0.133 L* and a ratio of 1.354); only a change
  // against three back under 0.02 L* counts as none.
  const small = feed([[0.133, null], [0.133, null], ...Array.from({ length: 10 }, () => [0.133, 0.18])]);
  const still = feed([[0.001, null], [0.001, null], ...Array.from({ length: 10 }, () => [0.001, 0.01])]);
  check('a small change is held to the ratio, a change under 0.02 L* is none', !small.done && still.done && still.n === 5, J({ small, still }));
  // Converging, then standing: it ends two captures after the ratio comes down.
  const settles = feed([[0.25, null], [0.25, null], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.26], [0.25, 0.26], [0.25, 0.26]]);
  check('converging, then standing: it ends once the ratio falls', settles.done && settles.n === 7, J(settles));
}

// ---- 11. the dials' command line: JSON with its quotes stripped (what Windows PowerShell 5.1 hands a program for
// '{"march":{"nearStep":20}}') is refused before anything starts, in words that name the @file form
{
  const bench = fileURLToPath(new URL('../bench/clouds/bench.mjs', import.meta.url));
  const dir = mkdtempSync(path.join(tmpdir(), 'bench-dials-'));
  try {
    const r = spawnSync(process.execPath, [bench, '--out', path.join(dir, 'out'), '--ports', '5189,9964', '--dials', '{march:{nearStep:20}}'], { encoding: 'utf8', timeout: 20000 });
    check('stripped inline dials: refused, naming the @file form', r.status === 2 && /--dials "@dials\.json"/.test(r.stderr) && /PowerShell 5\.1/.test(r.stderr), `${r.status} ${r.stderr}`);
    const m = spawnSync(process.execPath, [bench, '--out', path.join(dir, 'out'), '--ports', '5189,9964', '--dials', `@${path.join(dir, 'none.json')}`], { encoding: 'utf8', timeout: 20000 });
    check('a dials file that is not there: refused in words', m.status === 2 && /no file/.test(m.stderr), `${m.status} ${m.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The static wave: the flicker (the owner's `flicker.py`, ported). A grey sky (the twin) with a square of cloud 40 levels
// brighter; five captures, each a frame. Still captures read nought; a square whose pixels swing +-3 levels on alternate
// captures (3, -3, 3, -3, 3: numpy's sd over n is 2.94) reads that swing at its median and its 99th. Checked besides against
// his own script's numbers on the recheck's base captures (V2 5.51, V3 4.29, V7 5.00 against his 5.5, 4.3 and 5.0).
{
  const W = 64, H = 48;
  const pic = (f) => { const d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; const v = f(x, y); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } return { w: W, h: H, d }; };
  const inSq = (x, y) => x >= 16 && x < 48 && y >= 12 && y < 36;
  const off = pic(() => 100);
  const still = [0, 1, 2, 3, 4].map(() => pic((x, y) => (inSq(x, y) ? 140 : 100)));
  const s = M.flicker(still, off);
  check('flicker: still captures read nought', s && s.median === 0 && s.p99 === 0 && s.cloudPx === 32 * 24, J(s));
  const swing = [3, -3, 3, -3, 3].map((dv) => pic((x, y) => (inSq(x, y) ? 140 + dv : 100)));
  const f = M.flicker(swing, off, { map: true });
  // 143, 137, 143, 137, 143: the mean 140.6, the deviations 2.4 three times and -3.6 twice.
  const want = Math.round(Math.sqrt((3 * 2.4 ** 2 + 2 * 3.6 ** 2) / 5) * 100) / 100;
  check('flicker: a known swing reads its numpy sd at the median and the 99th', f && f.median === want && f.p99 === want, `${J({ median: f?.median, p99: f?.p99 })} against ${want}`);
  check('flicker: the map is the sd x 10, clipped, as his -flicker.png', f.map && f.map.w === W && f.map.rgba[(20 * W + 20) * 4] === Math.floor(want * 10) && f.map.rgba[(2 * W + 2) * 4] === 0, J({ inside: f.map?.rgba[(20 * W + 20) * 4], outside: f.map?.rgba[(2 * W + 2) * 4] }));
  check('flicker: fewer than two captures, or no twin, answer null', M.flicker(still.slice(0, 1), off) === null && M.flicker(still, null) === null, 'not null');
}

function J(x) { return JSON.stringify(x); }
console.log(`benchMeasure: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
