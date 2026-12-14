// Clouds step A, P2's map gate (14 December): the map's probe (`__debug.clouds({ mapProbe })`, `cloudMapGpu.ts`' `probeBefore` and
// `probeAfter` over `cloudMapProbe.ts`' rules), every check the game's own code. The card is what node cannot run, so a stand-in card
// holds each picture's bytes and runs each compute list as its program writes: the rows of the dispatch's schedule, in the layers the
// stack's tests pass, a value from the texel's place (the plain computes and the twins alike, or the twins with a difference planted);
// the queue's writes, the copies and the computes land in the order they are called, as the queue's do. (The card itself runs the probe
// at the six flight views: `pc\steps-map.mjs` and `pc\map-gate.mjs` of the PC half.)
//   1. the rules over numbers: the rows of a whole dispatch and of each part turn, the layers by the card's float32 tests, the poisons,
//      a page held (a byte apart in a written row, a texel left unwritten either way, a byte apart where neither writes);
//   2. the probe over the stand-in: a whole dispatch and the eight part turns, the rings and the storm slice (each by its own flags), every
//      page's every row compared whole and in parts, no byte apart, the map as the twins left it (no poison left, the pages no compute
//      writes untouched), the probe let go; a twin writing one texel differently, a twin leaving a row unwritten and a twin writing where
//      the schedule does not are each found apart, by ring, slice, layer and texel; a dispatch that does not gather is not probed; a
//      picture in a format the probe does not count by is refused before anything is laid;
//   3. nothing of it in a normal frame: with no probe asked the dispatch hands the card the twins' list alone, once, and nothing else; the
//      dispatch's one test of the field before each half and the field's two writers, as text; the console's refusals.
//
// Run: node tools/swg/tests/cloudMapProbe.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CloudMapGpu } from '../../../src/sky/clouds/cloudMapGpu.ts';
import { PROBE_POISON16, probeCompare, probeLayersOf, probePoisonTexel, probeRowsInto } from '../../../src/sky/clouds/cloudMapProbe.ts';
import { CLOUD_FLIGHT, CLOUD_TUNE, WAY_SKIP } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_PARTS } from '../../../src/sky/clouds/cloudMap.ts';
import { STORM_LIFE_PAGE0, STORM_SLICE_PAGES } from '../../../src/sky/clouds/cloudStormSlice.ts';
import { cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const J = JSON.stringify;
const NN = CLOUD_MAP_RINGS.near.size;
const NF = CLOUD_MAP_RINGS.far.size;
const V4 = CLOUD_LAYER_VEC4;

// ------------------------------------------------------------------------------------------------ 1. the rules over numbers
{
  const rows = new Uint8Array(NN);
  ok(probeRowsInto(rows, true, 5, CLOUD_MAP_PARTS.near) === NN && rows.every((x) => x === 1), 'a whole dispatch writes every row');
  const n5 = probeRowsInto(rows, false, 5, CLOUD_MAP_PARTS.near);
  const got5: number[] = [];
  for (let j = 0; j < NN; j++) if (rows[j]) got5.push(j);
  ok(n5 === NN / 4 && got5[0] === 1 && got5[1] === 5 && got5.every((j) => j % 4 === 1), `a part at turn 5 writes the near ring's every fourth row from the turn's remainder by four (${n5} rows from ${got5.slice(0, 3).join(', ')})`);
  const nearSeen = new Uint8Array(NN);
  const farSeen = new Uint8Array(NF);
  const farRows = new Uint8Array(NF);
  for (let t = 0; t < CLOUD_MAP_PARTS.far; t++) {
    probeRowsInto(rows, false, t, CLOUD_MAP_PARTS.near);
    probeRowsInto(farRows, false, t, CLOUD_MAP_PARTS.far);
    for (let j = 0; j < NN; j++) nearSeen[j] += rows[j];
    for (let j = 0; j < NF; j++) farSeen[j] += farRows[j];
  }
  ok(nearSeen.every((x) => x === 2) && farSeen.every((x) => x === 1), "over a whole turn of the parts every far row is written once and every near row twice (the near ring's turn the far's by four)");
  // The layers by the card's tests: under the count, the flag over a half, both as float32s (0.50000001 is a half on the card).
  ok(J(probeLayersOf(3, [1, 0.25, 2, 1, 1, 1])) === '[0,2]' && J(probeLayersOf(2.9999999, [1, 1, 1, 1, 1, 1])) === '[0,1,2]' && J(probeLayersOf(6, [0.50000001, 0.5000001, 0, 0, 0, 0])) === '[1]', 'the layers written are those under the count with a flag over a half, as the card reads both (float32s)');
  const pa = probePoisonTexel(8, 'a');
  const h = pa[0] | (pa[1] << 8);
  ok(J(Array.from(probePoisonTexel(4, 'a'))) === '[90,165,60,195]' && J(Array.from(probePoisonTexel(4, 'b'))) === '[165,90,195,60]' && h === PROBE_POISON16.a && (h & 0x7c00) === 0x7c00 && (h & 0x3ff) !== 0 && J(Array.from(pa.subarray(0, 2))) === J(Array.from(pa.subarray(6, 8))), "the poisons: RGBA8's four bytes each way, and a half-float NaN in every lane with its own payload");
  // A page of four by four held: a byte apart in a written row, a texel left with 2b's poison, a byte apart in a row not written.
  const n = 4;
  const bpt = 4;
  const A = new Uint8Array(n * n * bpt).map((_, k) => k & 0x3f);
  const B = A.slice();
  const w = new Uint8Array([1, 0, 1, 0]);
  B[(2 * n + 3) * bpt + 1] ^= 1;
  A.set(probePoisonTexel(4, 'a'), (0 * n + 1) * bpt);
  B[(1 * n + 2) * bpt] ^= 2;
  const c = probeCompare(A, B, n, bpt, w, probePoisonTexel(4, 'a'), probePoisonTexel(4, 'b'));
  ok(c.rows === 2 && c.bytes === 2 * n * bpt && c.apart === 1 + 4 && c.texelsApart === 2 && c.first !== null && c.first.i === 1 && c.first.j === 0 && c.unwrittenA === 1 && c.unwrittenB === 0 && c.outBytes === 2 * n * bpt && c.outApart === 1 && c.outFirst !== null && c.outFirst.i === 2 && c.outFirst.j === 1, `a page held: the rows written compared and the rest apart from them, a texel left unwritten counted and apart (${J({ apart: c.apart, texels: c.texelsApart, first: c.first, unwrittenA: c.unwrittenA, outApart: c.outApart, outFirst: c.outFirst })})`);
}

// ------------------------------------------------------------------------------------------------ 2. the probe over a stand-in card
const map = new CloudMapGpu();
const M = map as Any;
interface Pic {
  name: string;
  n: number;
  bpt: number;
  pages: number;
  mem: Uint8Array;
  gpu: { pic: string };
  format: string;
}
const pics = new Map<Any, Pic>();
const addPic = (tex: Any, n: number, bpt: number, pages: number): Pic => {
  const p: Pic = { name: tex.name, n, bpt, pages, mem: new Uint8Array(n * n * bpt * pages), gpu: { pic: tex.name }, format: bpt === 4 ? 'rgba8unorm' : 'rgba16float' };
  pics.set(tex, p);
  return p;
};
const near = addPic(M.near, NN, 4, CLOUD_LAYER_MAX);
const near3 = addPic(M.near3, NN, 4, CLOUD_LAYER_MAX);
const far = addPic(M.far, NF, 4, CLOUD_LAYER_MAX);
const far3 = addPic(M.far3, NF, 4, CLOUD_LAYER_MAX);
const storm = addPic(M.storm, NF, 8, STORM_SLICE_PAGES);
const byGpu = new Map<object, Pic>();
for (const p of pics.values()) byGpu.set(p.gpu, p);
// A value from the texel's place and the dispatch (under 32 a byte, so never one of a poison's bytes), written alike by the plain computes
// and the twins.
let epoch = 0;
const valueOf = (p: Pic, page: number, i: number, j: number, k: number): number => ((Math.imul(i + 1, 73856093) ^ Math.imul(j + 1, 19349663) ^ Math.imul(page + 1, 83492791) ^ Math.imul(epoch + 1, 1640531527) ^ Math.imul(p.name.length + k, 2246822519)) >>> 7) & 0x1f;
let plant: { kind: 'texel' | 'row' | 'outside'; pic: Pic; i: number; j: number } | null = null;
let fmtOff: Pic | null = null;
const log: string[] = [];
const note = (s: string): void => {
  if (log[log.length - 1] !== s) log.push(s);
};
const put = (p: Pic, page: number, i: number, j: number, twin: boolean): void => {
  const at = ((page * p.n + j) * p.n + i) * p.bpt;
  for (let k = 0; k < p.bpt; k++) p.mem[at + k] = valueOf(p, page, i, j, k);
  if (twin && plant?.kind === 'texel' && plant.pic === p && plant.i === i && plant.j === j) p.mem[at] ^= 0x40;
};
const writePage = (p: Pic, page: number, rows: number[], twin: boolean): void => {
  for (const j of rows) {
    if (twin && plant?.kind === 'row' && plant.pic === p && plant.j === j) continue;
    for (let i = 0; i < p.n; i++) put(p, page, i, j, twin);
  }
  if (twin && plant?.kind === 'outside' && plant.pic === p && !rows.includes(plant.j)) p.mem[((page * p.n + plant.j) * p.n + plant.i) * p.bpt] ^= 1;
};
// The stand-in's own reading of the programs' schedule and tests (the rows `j % parts` equal to the turn's, the layers under the count
// with their flags over a half), written apart from the probe's rules so the two are held to each other.
const rowsOf = (n: number, full: boolean, parts: number): number[] => {
  const turn = Math.trunc(Math.fround(M.extraV.w));
  const out: number[] = [];
  for (let j = 0; j < n; j++) if (full || j % parts === turn % parts) out.push(j);
  return out;
};
const layersOn = (flag: (l: number) => number): number[] => {
  const out: number[] = [];
  const count = Math.trunc(Math.fround(M.extraV.z));
  for (let l = 0; l < CLOUD_LAYER_MAX && l < count; l++) if (Math.fround(flag(l)) > 0.5) out.push(l);
  return out;
};
const LISTS: [string, boolean, boolean, boolean][] = [
  ['both', true, true, false],
  ['bothParts', true, false, false],
  ['withStorm', true, true, true],
  ['withStormParts', true, false, true],
  ['bothJ', false, true, false],
  ['bothPartsJ', false, false, false],
  ['withStormJ', false, true, true],
  ['withStormPartsJ', false, false, true],
];
const card = {
  compute(list: Any): void {
    const k = LISTS.find(([name]) => M[name] === list);
    if (!k) throw new Error('the stand-in card was handed a list it does not know');
    const [, plain, full, storms] = k;
    note(`compute ${plain ? 'plain' : 'twins'} ${full ? 'whole' : 'part'}${storms ? ' storms' : ''}`);
    const twin = !plain;
    if (storms) for (const l of layersOn((l) => M.stormV[l * 2 + 1].z)) for (const page of [l * 2, l * 2 + 1, STORM_LIFE_PAGE0 + l]) writePage(storm, page, rowsOf(NF, full, CLOUD_MAP_PARTS.far), twin);
    for (const l of layersOn((l) => M.stackV[l * V4 + 1].w)) {
      writePage(near, l, rowsOf(NN, full, CLOUD_MAP_PARTS.near), twin);
      writePage(near3, l, rowsOf(NN, full, CLOUD_MAP_PARTS.near), twin);
      writePage(far, l, rowsOf(NF, full, CLOUD_MAP_PARTS.far), twin);
      writePage(far3, l, rowsOf(NF, full, CLOUD_MAP_PARTS.far), twin);
    }
  },
  backend: {
    get(o: Any): Any {
      const p = pics.get(o);
      return p ? { texture: p.gpu, textureDescriptorGPU: { format: p === fmtOff ? 'rgba8unorm' : p.format } } : {};
    },
    device: {
      queue: {
        writeTexture(dst: Any, data: Uint8Array, layout: Any, size: Any): void {
          const p = byGpu.get(dst.texture) as Pic;
          note('poison');
          for (let r = 0; r < size.height; r++) {
            const from = layout.offset + r * layout.bytesPerRow;
            p.mem.set(data.subarray(from, from + size.width * p.bpt), ((dst.origin.z * p.n + dst.origin.y + r) * p.n + dst.origin.x) * p.bpt);
          }
        },
        writeBuffer(): void {
          /* the storm table's window: nothing of the stand-in reads it */
        },
      },
    },
    copyTextureToBuffer(tex: Any, x: number, y: number, w: number, h: number, page: number): Promise<ArrayBufferView> {
      const p = pics.get(tex) as Pic;
      note('copy');
      // (Taken now: the copy stands in the queue's order, between the computes.)
      const at = page * p.n * p.n * p.bpt + (y * p.n + x) * p.bpt;
      const out = p.mem.slice(at, at + w * h * p.bpt);
      return Promise.resolve(p.bpt === 8 ? new Uint16Array(out.buffer) : out);
    },
  },
};
// Three layers counted, the second's count under a half (the rings skip it), a fourth past the count with its flag up (never written);
// the storm slice's own flags on the second and third (its compute reads them, not the rings').
M.extraV.z = 3;
M.stackV[0 * V4 + 1].w = 1;
M.stackV[1 * V4 + 1].w = 0.25;
M.stackV[2 * V4 + 1].w = 2;
M.stackV[3 * V4 + 1].w = 1;
M.stormV[1 * 2 + 1].z = 1;
M.stormV[2 * 2 + 1].z = 1;
M.stormV[3 * 2 + 1].z = 1;
// Flight's way the skip, a ship flown: the map gathers.
CLOUD_TUNE.flightWay = WAY_SKIP;
CLOUD_FLIGHT.ship = true;
const dispatch = (full: boolean, storms: boolean): void => {
  epoch++;
  map.compute(card, full, storms);
};
const tallyOf = (a: Any, ring: string, slice: string, layer: number): Any => (a.targets as Any[]).find((t) => t.ring === ring && t.slice === slice && t.layer === layer);
const probeRun = async (): Promise<Any> => {
  const answer = map.startRingProbe(24);
  dispatch(true, true);
  for (let k = 0; k < CLOUD_MAP_PARTS.far; k++) dispatch(false, true);
  const let_go = M.ringProbe === null;
  const a = (await answer) as Any;
  a.letGo = let_go;
  return a;
};
const hasPoison = (p: Pic, page: number): number => {
  const pa = probePoisonTexel(p.bpt, 'a');
  const pb = probePoisonTexel(p.bpt, 'b');
  let k = 0;
  const base = page * p.n * p.n * p.bpt;
  for (let t = 0; t < p.n * p.n; t++) {
    let isA = true;
    let isB = true;
    for (let b = 0; b < p.bpt; b++) {
      const x = p.mem[base + t * p.bpt + b];
      if (x !== pa[b]) isA = false;
      if (x !== pb[b]) isB = false;
    }
    if (isA || isB) k++;
  }
  return k;
};
const allZero = (p: Pic, page: number): boolean => {
  const base = page * p.n * p.n * p.bpt;
  for (let k = 0; k < p.n * p.n * p.bpt; k++) if (p.mem[base + k] !== 0) return false;
  return true;
};
{
  // The game's normal frame first (the map's own first dispatch that gathers, and the parts): nothing of the probe.
  log.length = 0;
  dispatch(true, true);
  dispatch(false, true);
  ok(J(log) === J(['compute twins whole storms', 'compute twins part storms']) && M.ringProbe === null, `with no probe asked each dispatch hands the card the twins' list alone, once, and lays and reads nothing (${J(log)})`);
  // The probe: a whole dispatch and the eight part turns.
  log.length = 0;
  const a = await probeRun();
  const want = 2 * 2 * NN * NN * 4 * 3 + 2 * 2 * NF * NF * 4 * 2 + 2 * 3 * NF * NF * 8 * 2;
  const pages = (a.targets as Any[]).map((t) => `${t.ring} ${t.slice} ${t.layer}`).sort();
  const wantPages = ['far first 0', 'far first 2', 'far third 0', 'far third 2', 'near first 0', 'near first 2', 'near third 0', 'near third 2', 'far storm one 1', 'far storm one 2', 'far storm two 1', 'far storm two 2', 'far storm life 1', 'far storm life 2'].sort();
  ok(a.letGo && a.mapProbe === 'done' && a.probed === 9 && a.wholes === 1 && J(a.turnsSeen) === '[0,1,2,3,4,5,6,7]' && a.notGathering === 0, `the probe holds a whole dispatch and the eight part turns, then lets go (${J({ probed: a.probed, wholes: a.wholes, turns: a.turnsSeen })})`);
  ok(J(pages) === J(wantPages), `every page a compute writes is held, by its own tests: the rings' layers 0 and 2 (the second under a half, the fourth past the count), the storm slice's three pages of its layers 1 and 2 (${pages.length} pages)`);
  ok(a.same === true && a.bytesApart === 0 && a.outsideApart === 0 && a.complete === true && a.bytesCompared === want && (a.targets as Any[]).every((t) => t.unwritten2b === 0 && t.unwrittenTwin === 0 && t.rowsWhole === t.rows && t.rowsParts === t.rows), `the twins written as the plain computes are: no byte apart in ${a.bytesCompared} bytes compared (${want} wanted: every near row three times, every far row and storm page twice), every page's every row compared whole and in parts`);
  const seq = ['poison', 'compute plain whole storms', 'copy', 'poison', 'compute twins whole storms', 'copy', 'poison', 'compute plain part storms', 'copy', 'poison', 'compute twins part storms', 'copy'];
  ok(J(log.slice(0, seq.length)) === J(seq), `at each dispatch the rows laid with 2b's poison, 2b's plain computes, the reads, the rows laid with the twins' poison, the twins, the reads again (${J(log.slice(0, 6))})`);
  ok(J(a.scheduleApart) === '[]' && (a.dispatches as Any[]).every((d: Any) => d.full === d.fullAsked), "every dispatch probed was whole or a part as the frame asked (the jump's schedule 2b's)");
  let poisoned = 0;
  for (const l of [0, 2]) for (const p of [near, near3, far, far3]) poisoned += hasPoison(p, l);
  for (const l of [1, 2]) for (const page of [l * 2, l * 2 + 1, STORM_LIFE_PAGE0 + l]) poisoned += hasPoison(storm, page);
  let untouched = true;
  for (const l of [1, 3, 4, 5]) for (const p of [near, near3, far, far3]) untouched &&= allZero(p, l);
  for (const l of [0, 3, 4, 5]) for (const page of [l * 2, l * 2 + 1, STORM_LIFE_PAGE0 + l]) untouched &&= allZero(storm, page);
  ok(poisoned === 0 && untouched, `the map is left as the twins wrote it: no poison in any page written (${poisoned} texels), every page no compute writes untouched`);
}
{
  // A twin writing one texel of the near ring's first slice differently: apart, at that texel, in the whole dispatch and the parts that write its row.
  plant = { kind: 'texel', pic: near, i: 5, j: 5 };
  const a = await probeRun();
  plant = null;
  const t0 = tallyOf(a, 'near', 'first', 0);
  const t2 = tallyOf(a, 'near', 'first', 2);
  const others = (a.targets as Any[]).filter((t) => !(t.ring === 'near' && t.slice === 'first'));
  ok(a.same === false && t0.bytesApart === 3 && t0.texelsApart === 3 && t2.bytesApart === 3 && t0.first.i === 5 && t0.first.j === 5 && t0.first.dispatch === 0 && t0.first.full === true && others.every((t) => t.bytesApart === 0 && t.outsideApart === 0), `a twin writing one texel differently is found apart, by ring, slice, layer and texel (near first, layers 0 and 2, ${t0.bytesApart} bytes each: the whole dispatch and the two parts that write row 5; ${J(t0.first)})`);
}
{
  // A twin leaving a row of the far ring's third slice unwritten: its poison stays, apart.
  plant = { kind: 'row', pic: far3, i: 0, j: 9 };
  const a = await probeRun();
  plant = null;
  const t = tallyOf(a, 'far', 'third', 2);
  ok(a.same === false && t.unwrittenTwin === 2 * NF && t.unwritten2b === 0 && t.bytesApart === 2 * NF * 4 && t.first.j === 9 && t.first.i === 0, `a twin leaving a row unwritten is found apart where its poison stays (far third, layer 2: ${t.unwrittenTwin} texels unwritten, ${t.bytesApart} bytes apart, from ${J({ i: t.first.i, j: t.first.j })})`);
}
{
  // A twin writing a texel in a row the schedule does not write at that dispatch: apart outside the rows written.
  plant = { kind: 'outside', pic: near, i: 7, j: 2 };
  const a = await probeRun();
  plant = null;
  const t = tallyOf(a, 'near', 'first', 0);
  ok(a.same === false && a.bytesApart === 0 && t.outsideApart > 0 && t.outsideFirst.i === 7 && t.outsideFirst.j === 2 && t.outsideFirst.full === false, `a twin writing where the schedule does not is found apart outside the rows written (near first, layer 0: ${t.outsideApart} bytes, ${J({ i: t.outsideFirst.i, j: t.outsideFirst.j, turn: t.outsideFirst.turn })})`);
}
{
  // With the map not gathering (no ship): no twin runs, so nothing is probed; the dispatch is 2b's own. (P2 on foot, 14 December: the
  // foot's way at the raised budget too, as the map gathers on foot while the skip is asked there.)
  const footWas = CLOUD_TUNE.footWay;
  CLOUD_TUNE.footWay = 2;
  CLOUD_FLIGHT.ship = false;
  log.length = 0;
  const answer = map.startRingProbe(24);
  dispatch(false, true);
  dispatch(false, true);
  const skipped = M.ringProbe?.S?.skipped;
  const a = (await map.endRingProbe('let go by the test')) as Any;
  CLOUD_FLIGHT.ship = true;
  CLOUD_TUNE.footWay = footWas;
  ok(skipped === 2 && a === (await answer) && a.probed === 0 && a.notGathering === 2 && a.same === false && a.complete === false && J(log) === J(['compute plain part storms']), `a dispatch that does not gather is not probed (counted, ${a.notGathering}) and is 2b's own (${J(log)}); a probe with nothing held is neither the same nor complete`);
}
{
  // A picture in a format the probe does not count by: refused before anything is laid, the dispatch the frame's own.
  fmtOff = storm;
  log.length = 0;
  const answer = map.startRingProbe(24);
  dispatch(true, true);
  fmtOff = null;
  const a = (await answer) as Any;
  ok(a.mapProbe === 'refused' && M.ringProbe === null && /clouds\.storm/.test(String(a.errors[0])) && J(log) === J(['compute twins whole storms']), `a picture in a format the probe does not count by is refused before anything is laid (${J(a.errors)}), the dispatch the frame's own`);
  M.timing = true;
  const t = (await map.startRingProbe(9)) as Any;
  M.timing = false;
  ok(t.mapProbe === 'refused' && M.ringProbe === null, `refused while the console times the map (${t.why})`);
}

// ------------------------------------------------------------------------------------------------ 3. nothing of it in a normal frame
{
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const probed = this\.ringProbe !== null && this\.probeBefore\(renderer, jump, full, fullAsked, storms\);\n    if \(part === 0 \|\| jump\) \{/.test(g) && /renderer\.compute\(both\);\n      if \(timing\) this\.spans\.push\(this\.timer\.end\(\)\);\n      if \(probed\) this\.probeAfter\(renderer\);/.test(g) && (g.match(/probeBefore\(/g) ?? []).length === 2 && (g.match(/probeAfter\(/g) ?? []).length === 2, "the dispatch tests the probe's field once before the twins (where it is null, nothing more) and runs the second half only where the first ran");
  ok((g.match(/this\.ringProbe = /g) ?? []).length === 2 && /ringProbe: RingProbeRun \| null = null;/.test(g) && /this\.ringProbe = \{ S: newProbeState\(most\)/.test(g) && /this\.ringProbe = null;/.test(g), 'the field is null but between a probe asked and let go: its only writers are the start and the end');
  const r = src('src/sky/clouds/cloudRun.ts');
  ok(/if \(a\.mapProbe !== undefined\) return mapProbe\(r, a\.mapProbe\);/.test(r) && (r.match(/startRingProbe\(/g) ?? []).length === 1, "the console's `{ mapProbe }` is the probe's one caller");
  const said = (await cloudsDebug({ mapProbe: {} })) as Any;
  ok(said.mapProbe === 'refused' && /has not landed/.test(said.why), `the console refuses a probe before the map has landed (${said.why})`);
}

console.log(`\ncloudMapProbe: ${checks} checks passed`);
