// The thin rays (`src/sky/air/thinRays.ts`, `thinFan.ts`), the game's own code under node:
//   1. the laws, which the program is written by too (`LawOps`): an angle goes to its place among the ways and back, and the ways lie closest by
//      the sun and reach as far as they are told;
//   2. the fan laid each frame: its three ways stand square to each other through a whole day, over the sun straight overhead as well, and turn
//      no more than the sun does from frame to frame, for a fan that spun of itself would carry every line with it;
//   3. its pictures, laid only while it is to stand;
//   4. the program: what it holds fits the least memory every device gives a workgroup, and the pictures and stores every device gives a stage;
//   5. what it adds up, its own lines run on the desk over the sun's maps of a made-up wood (`cardRun.ts`): each way beside a slow walk along that
//      very way, a hand's width at a time, and open ground and close cover to the last digit;
//   6. what a drawer reads of it: what the fan laid there, and nothing past the last way, before it stands, or where a number is none;
//   7. what the near cells' sum writes down for it is what it reads.
//   node tools/swg/tests/thinRays.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { cardModule, N } from './cardRun.ts';
import { computeOf } from './wgslBuild.ts';
import * as rays from '../../../src/sky/air/thinRays.ts';
import { ThinFan, fanCompute } from '../../../src/sky/air/thinFan.ts';
import { LAW_NUM, SHAFT_FROM_M, nearSliceEnd } from '../../../src/sky/air/airShafts.ts';
import { TIER_NAMES, tierStart } from '../../../src/ui/qualityTiers.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const { FAN, FAN_FADE, FAN_WIDE, fanKept } = rays;
const END = 320;
/** The game's own laws in plain numbers: a way's angle, an angle's place, and the end of the near slice `i` of `slices`. */
const fanAngle = (j: number, ways: number): number => rays.fanAngle(LAW_NUM, j, ways);
const fanPlace = (a: number, ways: number): number => rays.fanPlace(LAW_NUM, a, ways);
const cellEndOf = (i: number, slices: number): number => nearSliceEnd(LAW_NUM, i, slices, Math.log(END / SHAFT_FROM_M));
/** Metres to distance `k` of those kept. */
const fanDepth = (k: number, slices: number): number => cellEndOf(slices - fanKept(slices) + k, slices);
/** Each quality that has any: its ways and its near slices. */
const KINDS = TIER_NAMES.map((q) => [q, tierStart('shafts.thin', q), tierStart('shafts.slices', q)] as const).filter(([, ways]) => ways > 0);

// ---------------------------------------------------------------- 1. the laws
for (const [q, ways, slices] of KINDS) {
  let back = 0;
  let rises = true;
  for (let j = 0; j < ways; j++) {
    back = Math.max(back, Math.abs(fanPlace(fanAngle(j, ways), ways) - j));
    if (j > 1 && fanAngle(j, ways) - fanAngle(j - 1, ways) <= fanAngle(j - 1, ways) - fanAngle(j - 2, ways)) rises = false;
  }
  ok(back < 1e-9 && rises, `${q}: an angle goes to its place among the ${ways} ways and back, and they lie farther apart the farther off the sun`);
  ok(fanAngle(ways - 1, ways) > FAN_FADE && fanAngle(ways - 1, ways) < FAN_WIDE, 'the last way lies past where the rays begin to go out');
  ok(fanDepth(0, slices) < 3.5 && Math.abs(fanDepth(fanKept(slices) - 1, slices) / END - 1) < 1e-12, `the ${fanKept(slices)} distances kept run from ${fanDepth(0, slices).toFixed(1)} m, under which next to no light has gathered, to the maps' end`);
}

// ---------------------------------------------------------------- 2. the fan laid each frame
const near = new THREE.Vector4(32, 48, END, Math.log(END / SHAFT_FROM_M));
const eye = new THREE.Vector3(120, 40, -60);
const lights = [48, 215, 964].map((box) => ({ cam: new THREE.OrthographicCamera(-box / 2, box / 2, box / 2, -box / 2, 0.5, 900), position: new THREE.Vector3(), target: { position: eye.clone() }, shadow: { matrix: new THREE.Matrix4(), mapSize: new THREE.Vector2(2048, 2048) } }));
const lay = (d: THREE.Vector3): void => {
  for (const l of lights) {
    l.position.copy(eye).addScaledVector(d, 400);
    l.cam.position.copy(l.position);
    l.cam.lookAt(eye);
    l.cam.updateMatrixWorld(true);
    l.shadow.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1).multiply(l.cam.projectionMatrix).multiply(l.cam.matrixWorldInverse);
  }
};
{
  const fan = new ThinFan(new THREE.Vector2(1024, 1));
  fan.lay(96, 240, 135, 32);
  ok(fan.sun.w === 0, 'stood down, the fan says so');
  for (const lean of [0, 0.2]) {
    let square = 0;
    let spin = 0;
    const was = new THREE.Vector3();
    const sunWas = new THREE.Vector3();
    const d = new THREE.Vector3();
    const steps = 4000;
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * (0.01 + (0.98 * i) / steps);
      d.set(Math.cos(a), Math.sin(a), lean).normalize();
      lay(d);
      fan.tell(lights, near);
      const [L, U, V] = [fan.sun, fan.up, fan.aside].map((v) => new THREE.Vector3(v.x, v.y, v.z));
      square = Math.max(square, Math.abs(L.dot(U)), Math.abs(L.dot(V)), Math.abs(U.dot(V)), Math.abs(U.length() - 1), Math.abs(V.length() - 1), L.distanceTo(d));
      if (i > 1) spin = Math.max(spin, U.distanceTo(was) / L.distanceTo(sunWas));
      was.copy(U);
      sunWas.copy(L);
    }
    ok(square < 1e-5, `the fan's three ways stand square all day${lean ? '' : ', the sun going straight overhead'}`);
    ok(spin < 1.001, `and none of them turns faster than the sun${lean ? '' : ', straight overhead as well'} (${spin.toFixed(3)})`);
  }
  ok(fan.sun.w === 1 && Math.abs(fan.law.w / fanDepth(0, 32) - 1) < 1e-9 && Math.abs(fan.law.w * Math.exp(fan.law.z) - END) < 1e-6, 'the picture is read from the first distance kept to the last');
  ok([fan.up.w, fan.aside.w, fan.wide.x].every((v, i) => Math.abs(v / ([48, 215, 964][i] / 2048) - 1) < 1e-4), 'one dot of each map is told in metres');
  fan.rest();
  ok(fan.sun.w === 0, 'and at rest it says so again');
}

// ---------------------------------------------------------------- 3. its pictures
{
  const fan = new ThinFan(new THREE.Vector2(1024, 1));
  const [a, b] = fan.lay(96, 240, 135, 32) as Any[];
  ok(a.image.width === FAN.lines && a.image.height === 96 && a.image.depth === 24 && b.image.width === 240 && b.image.height === 135 && b.image.depth === 17, `the fan's own picture and the page a pair of near slices with one more for the colour (${fan.mb.toFixed(1)} MB)`);
  ok(a.wrapS === THREE.RepeatWrapping && a.wrapT === THREE.ClampToEdgeWrapping, 'the last line is read beside the first');
  const odd = fan.lay(96, 240, 135, 23) as Any[];
  ok(odd[1].image.depth === 13, 'an odd count of slices has a page for its last');
  fan.lay(0, 240, 135, 32);
  ok(fan.mb < 0.001, 'and none of it but a texel while it is not to stand');
}

// ---------------------------------------------------------------- 4. the program
const live = (v: unknown): Any => (TSL as Any).uniform(v);
{
  const fan = new ThinFan(new THREE.Vector2(1024, 1));
  const v = live(new THREE.Vector4(0.5, 0.5, 32.5, 320.5));
  const maps = [0, 1, 2].map(() => {
    const t = new THREE.RenderTarget(1, 1, { samples: 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) }).depthTexture!;
    return (TSL as Any).textureLoad(t);
  });
  const text = computeOf(fanCompute(fan, { maps, matrices: [0, 1, 2].map(() => live(new THREE.Matrix4())), deeper: v.x, begins: v.xy, turn: live(new THREE.Matrix4()), tan: v.xy, slices: v.z, end: v.w, keep: (w: Any) => w.mul(0).add(1), smoothly: (at: Any) => (one: (q: Any) => Any) => one(at) }));
  const held = [...text.matchAll(/var<workgroup> \w+\s*:\s*array<\s*u32\s*,\s*(\d+)u?\s*>/g)].map((m) => +m[1] * 4);
  ok(held.length === 1 && held[0] === (FAN.spans * FAN.ways * 4) / 2 && held[0] <= 16384, `its table takes ${held.join()} bytes of the 16,384 every device gives a workgroup`);
  const stores = [...text.matchAll(/texture_storage_\w+</g)].length;
  ok(stores === 1 && (text.match(/textureDimensions\(/g) ?? []).length >= 3 && /@workgroup_size\( ?128, 1, 1 ?\)/.test(text), "it writes one picture, a thread to each way of a line, and asks each of the sun's maps how large it is");
}

// ---------------------------------------------------------------- 5. what it adds up
{
  const SLICES = 32;
  const WAYS = 128;
  const sun = new THREE.Vector3(0.62, 0.34, -0.4).normalize();
  /** The highest thing over each place aside of the sun, metres toward it from the eye's own plane; none is a long way under. */
  type Wood = (a: number, b: number) => number;
  const NONE = -1e5;
  const DEEP = 800;
  const X = new THREE.Vector3(1, 0, 0).cross(sun).normalize();
  const Y = sun.clone().cross(X);
  /** The three maps a wood is drawn into: a finer one holds nothing that stands past where it begins, `from` metres toward the sun. */
  const drawn = (wood: Wood, from: readonly number[], reversed: boolean) => {
    const box = [48, 215, 964];
    const way = reversed ? 1 : -1;
    const z = (h: number): number => 0.5 + (way * h) / (2 * DEEP);
    return {
      maps: box.map((b, i) => ({
        size: 2048,
        load: (p: N) => {
          const h = wood(((p.n[0] + 0.5) / 2048 - 0.5) * b, (0.5 - (p.n[1] + 0.5) / 2048) * b);
          return new N([h < -DEEP || h > from[i] ? (reversed ? 0 : 1) : z(h)]);
        },
      })),
      matrices: box.map((b) => new THREE.Matrix4().set(X.x / b, X.y / b, X.z / b, 0.5, Y.x / b, Y.y / b, Y.z / b, 0.5, (way * sun.x) / (2 * DEEP), (way * sun.y) / (2 * DEEP), (way * sun.z) / (2 * DEEP), 0.5, 0, 0, 0, 1)),
      begins: [z(from[0]), z(from[1])],
      deeper: way,
    };
  };
  const keepOf = (d: number): number => {
    const t = Math.min(Math.max((d - END * 0.75) / (END * 0.25), 0), 1);
    return 1 - t * t * (3 - 2 * t);
  };
  // What the near cells told: how much a slice sends, a share of the sun that is not the wood's own, and a colour.
  const cellEnd = (i: number): number => cellEndOf(i, SLICES);
  const sends = Array.from({ length: SLICES }, (_, i) => 900 * Math.exp(-i / 14));
  const given = Array.from({ length: SLICES }, (_, i) => 0.3 + 0.4 * ((i * 0.37) % 1));
  const colour = [1.2, 1, 0.8];
  const camera = new THREE.PerspectiveCamera(150, 1, 0.1, 1000);
  const run = async (wood: Wood, o: { from?: readonly number[]; reversed?: boolean; edit?: (t: string) => string; lines?: number[] } = {}) => {
    const laid = new Map<string, number[]>();
    let fan: Any = null;
    const card = await cardModule('sky/air/thinFan.ts', {
      read: (picture, _at, page) => (picture === fan.sent ? (page === SLICES / 2 ? [...colour, 1] : [sends[page * 2], given[page * 2], sends[page * 2 + 1], given[page * 2 + 1]]) : []),
      store: (_p, at, v) => void laid.set(at.join(), v),
    }, { HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} } }, o.edit);
    fan = new card.out.ThinFan(new THREE.Vector2(1, 1));
    fan.lay(WAYS, 240, 135, SLICES);
    // The eye looks at the sun through a wide view, so every way near it is on the screen.
    camera.up.set(0, 1, 0);
    camera.lookAt(sun);
    camera.updateMatrixWorld(true);
    const turn = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const d = drawn(wood, o.from ?? [700, 700, 700], o.reversed ?? true);
    fan.tell([48, 215, 964].map((b, i) => ({ position: sun.clone().multiplyScalar(400), target: { position: new THREE.Vector3() }, shadow: { matrix: d.matrices[i], mapSize: { width: 2048 } } })), near);
    const M = d.matrices.map((m) => ({ mul: (v: N) => { const e = m.elements; return new N([0, 1, 2, 3].map((r) => e[r] * v.n[0] + e[4 + r] * v.n[1] + e[8 + r] * v.n[2] + e[12 + r] * v.n[3])); } }));
    const tan = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    const work = card.out.fanCompute(fan, {
      maps: d.maps, matrices: M, deeper: new N([d.deeper]), begins: new N(d.begins), turn: { mul: (v: N) => { const e = turn.elements; return new N([0, 1, 2, 3].map((r) => e[r] * v.n[0] + e[4 + r] * v.n[1] + e[8 + r] * v.n[2])); } },
      tan: new N([tan, tan]), slices: new N([SLICES]), end: new N([END]), keep: (w: N) => new N([keepOf(w.n[0])]), smoothly: (at: Any) => (one: (q: Any) => Any) => one(at),
    });
    const lines = o.lines ?? [3, 77, 140, 201, 256, 333, 410, 490];
    for (const l of lines) card.group(work, l);
    return { fan, card, laid, lines };
  };
  /** The slow way: along the unit way at angle `a` off the sun and `turn` round it, `pace` metres at a time, what lights it less what was told. */
  const walked = (wood: Wood, fan: Any, line: number, a: number, pace: (d: number) => number): number[] => {
    const round = (line * 2 * Math.PI) / FAN.lines;
    const side = new THREE.Vector3().addScaledVector(fan.up, Math.cos(round)).addScaledVector(fan.aside, Math.sin(round));
    const [sx, sy] = [side.dot(X), side.dot(Y)];
    const out: number[] = [];
    let got = 0;
    let d = 0;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    for (let i = 0; i < SLICES; i++) {
      const end = cellEnd(i);
      while (d < end) {
        const step = Math.min(pace(d), end - d);
        const m = d + step / 2;
        const lit = m * ca > wood(m * sa * sx, m * sa * sy) ? 1 : 0;
        got += (sends[i] * (1 + (lit - 1) * keepOf(m) - given[i]) * step) / 1000;
        d += step;
      }
      if (i >= SLICES - fanKept(SLICES)) out.push(got);
    }
    return out;
  };
  /** How far the fan is off that, over the ways that show whole: the mean and the worst, as shares of the most any way holds. */
  const beside = (wood: Wood, r: Awaited<ReturnType<typeof run>>, across: number): { mean: number; worst: number; most: number } => {
    let sum = 0;
    let count = 0;
    let worst = 0;
    let most = 0;
    for (const l of r.lines)
      for (let j = 6; j < WAYS && fanAngle(j, WAYS) < 1.2; j += 5) {
        // A line stands for all that lies between it and the next, and a way for all between its neighbours.
        const truth = new Array<number>(fanKept(SLICES)).fill(0);
        let weight = 0;
        for (let p = 0; p < across; p++)
          for (const [s, w] of [[-0.67, 1], [-0.33, 2], [0, 3], [0.33, 2], [0.67, 1]]) {
            const t = walked(wood, r.fan, l + (p + 0.5) / across, fanAngle(j + s, WAYS), (d) => Math.max(0.05, d * 0.003));
            t.forEach((v, k) => (truth[k] += v * w));
            weight += w;
          }
        for (let k = 0; k < truth.length; k++) {
          const mine = r.laid.get(`${l},${j},${k}`)![1];
          const off = Math.abs(mine - truth[k] / weight);
          most = Math.max(most, Math.abs(truth[k] / weight));
          sum += off;
          count++;
          worst = Math.max(worst, off);
        }
      }
    return { mean: sum / count / most, worst: worst / most, most };
  };
  const hash = (a: number, b: number): number => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  // Leaves a hand's width and more across at all heights with gaps between them, the farther off the coarser, as crowns are; and trunks.
  const leaves: Wood = (a, b) => {
    const far = Math.sqrt(a * a + b * b);
    const cell = far < 12 ? 0.4 : far < 60 ? 1.5 : 6;
    const [i, j] = [Math.floor(a / cell), Math.floor(b / cell)];
    return hash(i, j) < 0.45 ? 4 + 40 * hash(j, i) : NONE;
  };
  const open: Wood = () => NONE;
  const roof: Wood = (a, b) => (Math.abs(a) < 6 && Math.abs(b) < 6 ? 8 : NONE);

  {
    const r = await run(open);
    let worst = 0;
    for (const [key, v] of r.laid) {
      const [, j, k] = key.split(',').map(Number);
      if (fanAngle(j, WAYS) > FAN_FADE) continue;
      let want = 0;
      for (let i = 0; i <= SLICES - fanKept(SLICES) + k; i++) want += (sends[i] * (1 - given[i]) * (cellEnd(i) - (i ? cellEnd(i - 1) : 0))) / 1000;
      for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(v[c] / (want * colour[c]) - 1));
    }
    ok(r.laid.size > 5000 && worst < 2e-3, `in the open every way holds just what the cells had not of the sun (within ${(worst * 100).toFixed(2)} parts of 100, over ${r.laid.size} places)`);
  }
  const wood = await run(leaves);
  const w = beside(leaves, wood, 6);
  ok(w.mean < 0.02 && w.worst < 0.17, `in a wood each way holds what a slow walk along it finds: ${(w.mean * 100).toFixed(1)} parts of 100 off in the mean and ${(w.worst * 100).toFixed(1)} at worst, of the most a way holds`);
  const other = await run(leaves, { reversed: false });
  let apart = 0;
  for (const [key, v] of wood.laid) apart = Math.max(apart, Math.abs(v[1] - other.laid.get(key)![1]));
  ok(apart / w.most < 0.01, `whichever way the maps' depth runs (${((apart / w.most) * 100).toFixed(2)} parts of 100 apart)`);
  const u = beside(roof, await run(roof, { lines: [3, 201, 410] }), 6);
  ok(u.mean < 0.01 && u.worst < 0.06, `under a roof the ways are lit from where they come out from under it (${(u.mean * 100).toFixed(1)} parts of 100 off in the mean, ${(u.worst * 100).toFixed(1)} at worst)`);
  // A crown higher than the finer maps begin: only the widest has it.
  const crown: Wood = (a, b) => (a > 3 && a < 14 && Math.abs(b) < 9 ? 180 : leaves(a, b));
  const FROM = [60, 120, 700];
  const c = beside(crown, await run(crown, { from: FROM }), 6);
  const blind = beside(crown, await run(crown, { from: FROM, edit: (t) => {
    const at = '.and(wide.sub(begun).mul(deeper).greaterThan(0))';
    if (t.split(at).length !== 2) throw new Error('the fault has no place');
    return t.replace(at, '.and(wide.greaterThan(9))');
  } }), 6);
  ok(c.mean < 0.025 && blind.mean > 2 * c.mean, `what stands higher than the finer maps begin throws its shade too (${(c.mean * 100).toFixed(1)} parts of 100 off in the mean), and the check catches a finer map asked by itself (${(blind.mean * 100).toFixed(1)})`);

  // -------------------------------------------------------------- 6. what a drawer reads
  const STORE = 8;
  const card = await cardModule('sky/air/thinFan.ts', {
    // Three straight reads, the lines round and round, the ways and the distances held at their ends.
    read: (_p, at) => {
      const [x, y, z] = [at[0] * FAN.lines - 0.5, at[1] * WAYS - 0.5, at[2] * fanKept(SLICES) - 0.5];
      const sum = [0, 0, 0, 0];
      for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) {
        const share = [[x, i], [y, j], [z, k]].reduce((s, [v, e]) => s * (e ? v - Math.floor(v) : 1 - (v - Math.floor(v))), 1);
        if (share < 1e-6) continue;
        const l = (((Math.floor(x) + i) % FAN.lines) + FAN.lines) % FAN.lines;
        const v = wood.laid.get(`${l},${Math.min(Math.max(Math.floor(y) + j, 0), WAYS - 1)},${Math.min(Math.max(Math.floor(z) + k, 0), fanKept(SLICES) - 1)}`) ?? [0, 0, 0, 1];
        v.forEach((q, m) => (sum[m] += q * share));
      }
      return sum;
    },
  }, { HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} } });
  const fan = wood.fan;
  fan.store.set(STORE, 1);
  const read = card.out.thinReader(fan) as (w: N, d: N, tag: string) => N;
  const wayOf = (l: number, a: number): N => {
    const round = ((l + 0.5) * 2 * Math.PI) / FAN.lines;
    const v = new THREE.Vector3().addScaledVector(fan.sun, Math.cos(a)).addScaledVector(fan.up, Math.sin(a) * Math.cos(round)).addScaledVector(fan.aside, Math.sin(a) * Math.sin(round));
    return new N([v.x, v.y, v.z]);
  };
  // The smooth reading lays a cubic over four ways, so it is held against that cubic over what was laid.
  const smooth = (l: number, j: number, k: number): number => [1 / 6, 4 / 6, 1 / 6].reduce((s, q, i) => s + q * wood.laid.get(`${l},${j - 1 + i},${k}`)![1], 0) / STORE;
  let far = 0;
  for (const l of [77, 333]) for (const j of [20, 44, 80]) for (const k of [0, 9, 23]) far = Math.max(far, Math.abs(read(wayOf(l, fanAngle(j, WAYS)), new N([fanDepth(k, SLICES)]), 'A').n[1] - smooth(l, j, k)));
  ok(far * STORE < 0.01 * w.most, `it is read back where it was laid, by the way and the distance (within ${(((far * STORE) / w.most) * 100).toFixed(2)} parts of 100)`);
  const short = fanDepth(0, SLICES) / 4;
  ok(Math.abs(read(wayOf(77, fanAngle(44, WAYS)), new N([short]), 'A').n[1] * 4 - smooth(77, 44, 0)) * STORE < 0.01 * w.most, 'and nearer than the first distance kept as much of it as lies before the place');
  ok(read(wayOf(77, FAN_WIDE + 0.01), new N([200]), 'A').n.every((v) => v === 0), 'nothing past the last way');
  fan.sun.w = 0;
  ok(read(wayOf(77, fanAngle(44, WAYS)), new N([200]), 'A').n.every((v) => v === 0), 'nothing while it rests');
}

// ---------------------------------------------------------------- 7. what the near cells write down for it
{
  for (const slices of [32, 23]) {
    const pages = new Map<string, number[]>();
    const card = await cardModule('sky/air/thinFan.ts', { store: (_p, at, v) => void pages.set(at.join(), v) }, { HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} } });
    const fan = new card.out.ThinFan(new THREE.Vector2(1, 1));
    fan.sun.w = 1;
    const sent = card.out.sentWriter(fan, { x: new N([5], 'u'), y: new N([7], 'u') }, new N([slices]));
    const mean = (i: number): number => 10 + i;
    for (let i = 0; i < slices; i++) sent.keep(new N([i], 'i'), new N([1.5 * mean(i), mean(i), 0.5 * mean(i)]), new N([i / 64]), new N([0.01 * (i + 1)]));
    let right = sent.on.n[0] === 1;
    for (let i = 0; i < slices; i++) {
      const p = pages.get(`5,7,${i >> 1}`)!;
      right &&= Math.abs(p[(i & 1) * 2] - mean(i)) < 1e-4 && Math.abs(p[(i & 1) * 2 + 1] - i / 64) < 1e-6;
    }
    const last = pages.get(`5,7,${Math.ceil(slices / 2)}`)!;
    right &&= Math.abs(last[0] - 1.5) < 1e-5 && Math.abs(last[1] - 1) < 1e-5 && Math.abs(last[2] - 0.5) < 1e-5 && pages.size === Math.ceil(slices / 2) + 1;
    ok(right, `${slices} near slices are written two to a page, their mean and the share of the sun they had, and the column's colour on the last page`);
  }
}
console.log(`\nthinRays: ${checks} checks passed`);
