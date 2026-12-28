// The long rays (`src/sky/air/longRays.ts`, `longFan.ts`), the game's own code under node:
//   1. the laws, which the program is written by too (`LawOps`): an angle goes to its place among the ways and back, the ways lie closest at the
//      level, alike over and under it, a bearing goes to its line and back, and the lines lie closest at the sun's;
//   2. the fan told each frame, and its picture, laid only while it is to stand and twice as high for two suns;
//   3. the program: what it holds fits the least memory every device gives a workgroup, and the pictures and stores every device gives a stage;
//   4. what it adds up, its own lines run on the desk over a made-up land (`cardRun.ts`) with a range of hills across it, whose shade is worked
//      by hand: each way beside a slow walk along that very way, for either sun, and nothing worked where the haze's cells had it right;
//   5. a hill's crest: the ways that run into the top of a hill hold behind it what the way over the top holds, so the smooth reading, which
//      takes several ways at once, lays no rim along it; and a way that runs into the hill lower down is laid nothing from behind it;
//   6. what a drawer reads of it: what the fan laid there, either sun's half by itself, nothing nearer than the maps' end, and beside a steep
//      hill the light of the line that passes it.
//   node tools/swg/tests/longRays.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { StorageBufferAttribute } from 'three/webgpu';
import { cardModule, N } from './cardRun.ts';
import { computeOf } from './wgslBuild.ts';
import * as rays from '../../../src/sky/air/longRays.ts';
import { LongFan, longCompute } from '../../../src/sky/air/longFan.ts';
import { LAW_NUM, farSliceEnd } from '../../../src/sky/air/airShafts.ts';
import { HAZE_REACH_M } from '../../../src/sky/air/airApi.ts';
import { TIER_NAMES, tierStart } from '../../../src/ui/qualityTiers.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const { LONG, LONG_FADE, LONG_FAINT, LONG_FIRST, LONG_LEAST, LONG_WIDE } = rays;
/** The game's own laws in plain numbers: a way's angle, an angle's place, how far off the sun's bearing a line lies, a bearing's line, and the end of far slice `k`. */
const longAngle = (j: number): number => rays.longAngle(LAW_NUM, j);
const longPlace = (e: number): number => rays.longPlace(LAW_NUM, e);
const longOff = (l: number, lines: number): number => rays.longOff(LAW_NUM, l / lines);
const longLine = (a: number, lines: number): number => (((rays.longLine(LAW_NUM, a) * lines) % lines) + lines) % lines;
const longDepth = (k: number, far: number, end: number): number => farSliceEnd(LAW_NUM, (k + 1) / far, end, HAZE_REACH_M - end);
const END = 320;
const FAR = 48;
const near = new THREE.Vector4(32, FAR, END, 6.5);
/** The two suns' bearings, along the world's x and z, and as the land's own shade tells them (`LAND_U.suns`). */
const SUNS = [[1, 0], [0.6, 0.8]] as const;
const TOLD = [{ a: new THREE.Vector4(1, 0, 0.2, 1) }, { a: new THREE.Vector4(0.6, 0.8, 0.2, 1) }] as const;

// ---------------------------------------------------------------- 1. the laws
{
  let back = 0;
  let alike = 0;
  let rises = true;
  for (let j = 0; j < LONG.ways; j++) {
    back = Math.max(back, Math.abs(longPlace(longAngle(j)) - j));
    alike = Math.max(alike, Math.abs(longAngle(j) + longAngle(LONG.ways - 1 - j)));
    if (j > LONG.ways / 2 + 1 && longAngle(j) - longAngle(j - 1) <= longAngle(j - 1) - longAngle(j - 2)) rises = false;
  }
  const level = ((longAngle(LONG.ways / 2) - longAngle(LONG.ways / 2 - 1)) * 180) / Math.PI;
  ok(back < 1e-9, 'an angle goes to its place among the ways and back');
  ok(alike < 1e-12 && rises, `the ways lie closest at the level, ${level.toFixed(2)} degrees apart, and alike over and under it`);
  ok(longAngle(LONG.ways - 1) > LONG_FADE && longAngle(LONG.ways - 1) < LONG_WIDE, 'the last way lies past where the rays begin to go out');
  ok(longDepth(-1, FAR, END) === END && Math.abs(longDepth(FAR - 1, FAR, END) / HAZE_REACH_M - 1) < 1e-9, "the distances kept run from the maps' end to the haze's reach");
  let line = 0;
  let wider = true;
  const wide = (l: number): number => longOff(l + 0.9999, 512) - longOff(l, 512);
  for (let l = 0; l < 512; l++) {
    line = Math.max(line, Math.abs(longLine(longOff(l + 0.5, 512), 512) - l - 0.5));
    if (l > 0 && l < 255 && wide(l) <= wide(l - 1)) wider = false;
  }
  const even = (2 * Math.PI) / 512;
  ok(line < 1e-9 && wider && Math.abs(longOff(0, 512)) < 1e-12 && Math.abs(longOff(255.999999, 512) - Math.PI) < 1e-4 && Math.abs(longOff(256.000001, 512) + Math.PI) < 1e-4, "a bearing goes to its line and back, and the lines close the round behind one's back");
  ok(even / wide(0) > 2.1 && wide(255) / even < 2.5, `they lie closest at the sun's own bearing, ${(even / wide(0)).toFixed(1)} times as close as evenly laid, and ${(wide(255) / even).toFixed(1)} times as wide with the sun behind`);
  ok(LONG_FIRST <= Math.cos(LONG_FADE - 0.05), "a way as steep as the last that shows whole is followed from the maps' end on");
}

// ---------------------------------------------------------------- 2. the fan told each frame
{
  const fan = new LongFan(new THREE.Vector2(1024, 1));
  ok(fan.on.x === 0 && fan.on.y === 0 && fan.mb < 0.001, 'before a land stands the fan rests, a texel of a picture');
  const one = fan.lay(512, FAR, 1) as Any;
  const mb = fan.mb;
  ok(one.image.width === 512 && one.image.height === LONG.ways && one.image.depth === FAR && one.wrapS === THREE.RepeatWrapping, `laid it is as wide as its lines, the last beside the first (${mb.toFixed(1)} MB)`);
  fan.tell(true, false, near, TOLD);
  ok(fan.on.x === 1 && fan.on.y === 0 && fan.law.x === END && fan.law.x + fan.law.y === HAZE_REACH_M && fan.threads(false) === 512 * LONG.ways, "told, it begins at the maps' end and reaches as far as the haze");
  const two = fan.lay(512, FAR, 2) as Any;
  ok(two.image.height === 2 * LONG.ways && fan.threads(true) === 2 * 512 * LONG.ways, 'under two suns it has a half for either');
  fan.lay(0, FAR, 1);
  ok(fan.mb < 0.001, 'and with no lines a texel again');
  const lines = TIER_NAMES.map((q) => tierStart('shafts.long', q));
  ok(lines.every((n) => n * 2 <= 65535) && TIER_NAMES.every((q) => tierStart('shafts.far', q) <= 64), `no quality asks for more groups than a card runs at once (${lines.join(', ')} lines) nor for more distances than its table holds`);
}

// ---------------------------------------------------------------- 3. the program
{
  const fan = new LongFan(new THREE.Vector2(1024, 1));
  const v = (TSL as Any).uniform(new THREE.Vector4(0.5, 0.5, 32.5, 320.5));
  const m = (TSL as Any).uniform(new THREE.Matrix4());
  const words = { list: new StorageBufferAttribute(new Uint32Array(4), 1), count: 4, beyond: 2 };
  const text = computeOf(longCompute(fan, {
    words, turn: m, tan: v.xy, eye: v, much: { strength: v.x, first: v.y, second: v.x },
    air: (_d: Any, _tm: Any, dt: Any) => ({ beam: (TSL as Any).vec3(dt).toVar('testBeam'), rest: (TSL as Any).vec3(dt).toVar('testRest'), sent: (TSL as Any).vec3(1) }),
    hue: () => (TSL as Any).vec3(1), cloud: () => (TSL as Any).float(1), given: () => v.x, laid: () => v,
  }));
  const held = [...text.matchAll(/var<workgroup> \w+\s*:\s*array<\s*u32\s*,\s*(\d+)u?\s*>/g)].map((q) => +q[1] * 4);
  ok(held.length === 1 && held[0] === (64 * LONG.ways * 4) / 2 && held[0] <= 16384, `its table takes ${held.join()} bytes of the 16,384 every device gives a workgroup`);
  ok([...text.matchAll(/texture_storage_\w+</g)].length === 1 && /@workgroup_size\( ?128, 1, 1 ?\)/.test(text) && LONG.ways <= 256, 'it writes one picture, a thread to each way of a line, within the 256 every device lets work together');
}

// ---------------------------------------------------------------- 4. what it adds up
{
  const LINES = 512;
  /** The land's height at a place off the eye: a range across the way at 2 to 4 km, higher here and lower there, and a low hill before it. */
  type Land = (x: number, z: number) => number;
  const hills: Land = (x, z) => 260 * Math.exp(-(((x - 3000) / 420) ** 2)) * (0.75 + 0.25 * Math.sin(z / 500)) + 60 * Math.exp(-(((x - 1100) ** 2 + (z - 300) ** 2) / 200 ** 2));
  const slope = Math.tan((9 * Math.PI) / 180);
  /** From which height up a sun over the way (`cx`, `cz`) is free over a place, by a walk toward it. */
  const freeOf = (land: Land, x: number, z: number, cx: number, cz: number): number => {
    let line = -1e4;
    for (let t = 30; 330 - t * slope > line && t < 6000; t += 12) line = Math.max(line, land(x + cx * t, z + cz * t) - t * slope);
    return line;
  };
  /** The bearing at the place `l` among a sun's lines, round from the world's x, and the lines that look out over the hills. */
  const bearing = (l: number, sun: number): number => Math.atan2(SUNS[sun][1], SUNS[sun][0]) + longOff(l, LINES);
  const looking = (sun: number): number[] => [0.0137, -0.04, 0.25, -0.26].map((a) => Math.floor(longLine(a - bearing(0, sun), LINES)));
  const EYE = 70;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  camera.lookAt(new THREE.Vector3(1, 0.02, 0));
  camera.updateMatrixWorld(true);
  const tan = Math.tan(Math.PI / 6);
  /** What the haze's cells were given of either sun, one share the whole way, and the light the air sends: a thousandth of a km's way of it straight, a third as much from all round. */
  const run = async (land: Land, o: { given?: number; suns?: number; second?: boolean; line?: number[]; edit?: (t: string) => string } = {}) => {
    const given = o.given ?? 0.5;
    const laid = new Map<string, number[]>();
    let dear = 0;
    // Kept as each way holds it, its weight beside it: the picture holds the one times the other.
    const card = await cardModule('sky/air/longFan.ts', { store: (_p, at, v) => void laid.set(at.join(), [v[0] / v[3], v[1] / v[3], v[2] / v[3], v[3]]) }, {
      HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} },
      landLook: (p: N, _w: Any, second: N) => {
        const [cx, cz] = SUNS[second.n[0]];
        return { ground: new N([land(p.n[0], p.n[1])]), free: new N([freeOf(land, p.n[0], p.n[1], cx, cz)]), soft: new N([1]), freeThen: new N([0]), softThen: new N([1]), then: new N([0]), drawn: new N([1]) };
      },
    }, o.edit);
    const fan = new card.out.LongFan(new THREE.Vector2(1, 1));
    fan.lay(LINES, FAR, o.suns ?? 1);
    fan.tell(!o.second, !!o.second, near, TOLD);
    const e = new THREE.Matrix4().extractRotation(camera.matrixWorld).elements;
    const ends = (k: number): number => longDepth(k, FAR, END);
    const work = card.out.longCompute(fan, {
      words: null, turn: { mul: (v: N) => new N([0, 1, 2, 3].map((r) => e[r] * v.n[0] + e[4 + r] * v.n[1] + e[8 + r] * v.n[2])) }, tan: new N([(tan * 16) / 9, tan]), eye: new N([0, 0, 0, EYE]),
      much: { strength: new N([1]), first: new N([1]), second: new N([1]) },
      air: (_d: N, _tm: N, dt: N) => {
        dear++;
        return { beam: new N([dt.n[0], dt.n[0], dt.n[0]]), rest: new N([dt.n[0] / 3, dt.n[0] / 3, dt.n[0] / 3]), sent: new N([1, 1, 1]) };
      },
      hue: () => new N([1, 1, 1]), cloud: () => new N([1]), given: () => new N([given]),
      laid: (_at: N, k: N) => new N([...[0, 1, 2].map(() => ((ends(k.n[0]) - END) / 1000) * (given + 1 / 3)), 1]),
    });
    const lines = o.line ?? looking(o.second ? 1 : 0);
    for (const l of lines) card.group(work, l + (o.second ? LINES : 0));
    return { fan, card, laid, lines, dear, given };
  };
  /** The slow way along one way of a line: its lit share less what was given, km, at each distance kept, and the last of them before it runs into the land. */
  const walked = (land: Land, line: number, e: number, sun: number, given: number): { got: number[]; free: number } => {
    const a = bearing(line, sun);
    const [cx, cz] = SUNS[sun];
    const got: number[] = [];
    let sum = 0;
    let d = END;
    let free = FAR;
    for (let k = 0; k < FAR; k++) {
      const end = longDepth(k, FAR, END);
      const pace = (end - d) / Math.ceil((end - d) / 25);
      for (; d < end - 1e-6; d += pace) {
        const m = d + pace / 2;
        const [x, y, z] = [m * Math.cos(e) * Math.cos(a), EYE + m * Math.sin(e), m * Math.cos(e) * Math.sin(a)];
        if (y < land(x, z)) free = Math.min(free, k);
        sum += ((y > freeOf(land, x, z, cx, cz) ? 1 : 0) - given) * (pace / 1000);
      }
      got.push(sum);
    }
    return { got, free };
  };
  const beside = (land: Land, r: Awaited<ReturnType<typeof run>>, sun = 0): { mean: number; worst: number; count: number; most: number } => {
    let sum = 0;
    let worst = 0;
    let count = 0;
    let most = 0;
    for (const l of r.lines)
      for (let j = 40; j < 100; j += 3) {
        // A line stands for all that lies between it and the next, and a way for all between its neighbours.
        const truth = new Array<number>(FAR).fill(0);
        let free = FAR;
        let weight = 0;
        for (const p of [1 / 6, 0.5, 5 / 6])
          for (const [s, w] of [[-0.67, 1], [-0.33, 2], [0, 3], [0.33, 2], [0.67, 1]]) {
            const t = walked(land, l + p, longAngle(j + s), sun, r.given);
            free = Math.min(free, t.free);
            t.got.forEach((v, k) => (truth[k] += v * w));
            weight += w;
          }
        for (let k = 0; k < free; k++) {
          const off = Math.abs(r.laid.get(`${l},${j + sun * LONG.ways},${k}`)![1] - truth[k] / weight);
          sum += off;
          worst = Math.max(worst, off);
          count++;
          most = Math.max(most, Math.abs(truth[k] / weight));
        }
      }
    return { mean: sum / count, worst, count, most };
  };
  const one = await run(hills);
  const b = beside(hills, one);
  // (A shade told 20 m too high is 4 m off in the mean and 220 at worst.)
  const metres = (km: number): string => (km * 1000).toFixed(1);
  ok(b.count > 1500 && b.mean < 0.002 && b.worst < 0.02, `over a range of hills each way holds what a slow walk along it finds (${metres(b.mean)} m of sunlit way off in the mean, ${metres(b.worst)} at worst, of up to ${metres(b.most)}, over ${b.count} places)`);
  const high = beside(hills, await run(hills, { given: 1 }));
  ok(high.mean < 0.002 && high.worst < 0.02, `and takes off what the cells had too much of just as well (${metres(high.mean)} m off in the mean, ${metres(high.worst)} at worst)`);
  const two = await run(hills, { suns: 2, second: true });
  const s = beside(hills, two, 1);
  ok(s.mean < 0.002 && s.worst < 0.02 && [...two.laid.keys()].every((k) => +k.split(',')[1] >= LONG.ways), `a second sun has its own shade in its own half (${metres(s.mean)} m off in the mean, ${metres(s.worst)} at worst)`);
  // Where the cells had it right nothing is worked.
  const flat = await run(() => 0, { given: 1, line: [2] });
  ok(flat.dear === 0 && [...flat.laid.values()].every((v) => v[0] === 0 && (v[3] === 1 || v[3] === LONG_FAINT)), 'over level land in the sun, as the cells had it, the air is not asked for once');
  const least = await run(() => 0, { given: 1 - LONG_LEAST * 0.9, line: [2] });
  ok(least.dear === 0, 'nor for a difference nobody would see');

  // -------------------------------------------------------------- 5. a hill's crest
  // The line that looks along the way of the sun, at the top of a tableland a little higher to one side: the first way that clears it, and those
  // under it, which end in its face but for the first two: those lie within a way's own width of the top.
  const [l, l2] = looking(0);
  const table: Land = (x, z) => (x > 2600 && x < 3400 ? 190 + z / 40 : 0);
  const crest = await run(table, { line: [l] });
  const clears = (j: number): boolean => walked(table, l + 0.5, longAngle(j), 0, 0.5).free === FAR;
  let over = 40;
  while (!clears(over)) over++;
  const at = (r: typeof one, j: number, k: number): number => r.laid.get(`${l},${j},${k}`)![1];
  const past = FAR - 1;
  // The way over the top runs through the shade before it and out into the light behind.
  const top = at(crest, over + 1, past);
  const under = Array.from({ length: LONG.climb }, (_, i) => i + 1);
  const rim = under.map((n) => Math.abs(at(crest, over - n, past) - top) / Math.abs(top));
  const cut = (t: string): string => {
    const line = 'const highest = min(longJ.add(LONG.climb), last).toVar(\'longHighest\');';
    if (t.split(line).length !== 2) throw new Error('the fault has no place');
    return t.replace(line, "const highest = int(longJ).toVar('longHighest');");
  };
  const without = await run(table, { edit: cut, line: [l] });
  const rimmed = under.map((n) => Math.abs(at(without, over - n, past) - top) / Math.abs(top));
  ok(Math.max(...rim) < 0.12, `the ${LONG.climb} ways under a crest hold behind it what the way over it holds (${rim.map((v) => (v * 100).toFixed(0)).join(', ')} parts of 100 off): the smooth reading lays no rim there`);
  ok(Math.min(...rimmed.slice(2)) > 3 * Math.max(...rim), `the check catches ways that end in the hill (${rimmed.map((v) => (v * 100).toFixed(0)).join(', ')} parts of 100 off)`);
  const low = over - LONG.climb - 6;
  const hit = walked(table, l + 0.5, longAngle(low), 0, 0.5).free;
  ok(hit < FAR - 8 && Math.abs(at(crest, low, past) - at(crest, low, Math.min(hit + 2, past))) < 1e-9, 'and a way that runs into the hill well under its crest is laid nothing from behind it');

  // -------------------------------------------------------------- 6. what a drawer reads
  const reads = async (pages: Map<string, number[]>, suns: number, on: [boolean, boolean]) => {
    const card = await cardModule('sky/air/longFan.ts', {
      read: (_p, q) => {
        const rows = LONG.ways * suns;
        const [x, y, z] = [q[0] * LINES - 0.5, q[1] * rows - 0.5, q[2] * FAR - 0.5];
        const sum = [0, 0, 0, 0];
        for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) {
          const share = [[x, i], [y, j], [z, k]].reduce((m, [v, w]) => m * (w ? v - Math.floor(v) : 1 - (v - Math.floor(v))), 1);
          if (share < 1e-6) continue;
          const v = pages.get(`${(((Math.floor(x) + i) % LINES) + LINES) % LINES},${Math.min(Math.max(Math.floor(y) + j, 0), rows - 1)},${Math.min(Math.max(Math.floor(z) + k, 0), FAR - 1)}`) ?? [0, 0, 0, 0];
          v.forEach((c, m) => (sum[m] += (m < 3 ? c * v[3] : c) * share));
        }
        return sum;
      },
    }, { HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} } });
    const fan = new card.out.LongFan(new THREE.Vector2(4, 1));
    fan.lay(LINES, FAR, suns);
    fan.tell(on[0], on[1], near, TOLD);
    return card.out.longReader(fan) as (w: N, d: N, tag: string) => N;
  };
  const way = (line: number, j: number): N => {
    const a = bearing(line + 0.5, 0);
    const e = longAngle(j);
    return new N([Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]);
  };
  const smooth = (r: typeof one, line: number, j: number, k: number): number => [1 / 6, 4 / 6, 1 / 6].reduce((m, q, i) => m + q * r.laid.get(`${line},${j - 1 + i},${k}`)![1], 0) / 4;
  const read = await reads(one.laid, 1, [true, false]);
  let far = 0;
  for (const line of [l, l2]) for (const j of [55, 66, 80]) for (const k of [3, 20, 47]) far = Math.max(far, Math.abs(read(way(line, j), new N([longDepth(k, FAR, END)]), 'A').n[1] - smooth(one, line, j, k)));
  ok(far * 4 < 0.02 * b.most, `it is read back where it was laid, by the way and the distance (within ${((far * 400) / b.most).toFixed(2)} parts of 100)`);
  ok(read(way(2, 66), new N([END - 1]), 'A').n.every((v) => v === 0), "nothing nearer than the maps' end");
  const half = (END + longDepth(0, FAR, END)) / 2;
  const first = read(way(2, 66), new N([half]), 'A').n[1];
  ok(Math.abs(first) < Math.abs(smooth(one, 2, 66, 0)) && first !== 0, 'and from there it comes in with the first slice');
  // A hill's steep side, an upright wall 2 to 3.5 km off that begins between lines 4 and 5: half way between the two the sky beside it is told by
  // the line that passes it alone, however little of the other's light came through, and the wall's own face by what lies before it.
  const wall: Land = (x, z) => (x > 2000 && x < 3500 && Math.atan2(z, x) > bearing(5, 0) ? 300 : 0);
  const steep = async (edit?: (t: string) => string): Promise<{ sky: number; beside: number; face: number; before: number }> => {
    const r = await run(wall, { line: [3, 4, 5, 6], edit });
    const look = await reads(r.laid, 1, [true, false]);
    const [clear, ends] = [r.laid.get('4,66,47')![1], r.laid.get('5,66,47')![1]];
    if (!(Math.abs(ends) < 0.3 * Math.abs(clear))) throw new Error('the wall takes nothing');
    const front = 14;
    return { sky: look(way(4.5, 66), new N([longDepth(FAR - 1, FAR, END)]), 'A').n[1] * 4, beside: clear, face: look(way(5, 66), new N([longDepth(front - 1, FAR, END)]), 'A').n[1] * 4, before: r.laid.get(`5,66,${front - 1}`)![1] };
  };
  const side = await steep();
  const plain = await steep((t) => {
    const line = 'float(1), float(LONG_FAINT)).toVar(';
    if (t.split(line).length !== 2) throw new Error('the fault has no place');
    return t.replace(line, 'float(1), float(1)).toVar(');
  });
  const offs = (s: typeof side): number => (Math.abs(s.sky - s.beside) / Math.abs(s.beside)) * 100;
  ok(offs(side) < 2 && Math.abs(side.face - side.before) < 0.02 * Math.abs(side.before), `beside a steep hill the sky is told by the line that passes it (${offs(side).toFixed(1)} parts of 100 off), and its face by the air before it`);
  ok(offs(plain) > 20, `and the check catches a plain mean of the two (${offs(plain).toFixed(0)} parts of 100 off, a rim as wide as a line)`);
  const both = new Map([...one.laid, ...two.laid]);
  const [a1, a2, a12, none] = await Promise.all(([[true, false], [false, true], [true, true], [false, false]] as [boolean, boolean][]).map((on) => reads(both, 2, on)));
  const p: [N, N] = [way(2, 70), new N([9000])];
  const [q1, q2, q12] = [a1, a2, a12].map((f) => f(...p, 'A').n[1]);
  ok(Math.abs(q12 - q1 - q2) < 1e-6 * Math.abs(q12) + 1e-9 && q1 !== 0 && q2 !== 0 && none(...p, 'A').n[1] === 0, "either sun's half is read by itself, both together, and neither at rest");
}
console.log(`\nlongRays: ${checks} checks passed`);
