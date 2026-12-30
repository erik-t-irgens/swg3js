// The sun's rays in the thin dust of a space zone (`src/sky/air/spaceRays.ts`), the game's own code under node:
//   1. what is added up, its own lines run on the desk (`cardRun.ts`) over the sun's maps of a made-up station: nothing at all where no shade stands about, so
//      black stays black round a ship by itself; light beside a station and none in its shade; in a nebula what the dust sends on by its phase, to the digit;
//   2. no step as the eye goes over from one cell of the grids of the shade round about to the next;
//   3. a wall in shade with the sun right behind it wears none of the light that stands behind it;
//   4. the frame: which computes it sends, by the dust, the page's switch and strength, the quality, a sun, Shadows; one text of every program through all
//      of it; the light it takes is the ships' own, as bright whatever its paleness;
//   5. the memory: laid as a zone is come to, none of it on Low or with the switch off, and given back on landing;
//   6. the haze pass: the plain graph wherever there is no dust, the dust's where there is, built from the first zone on and never at a draw;
//   7. the wiring: the rays stand before the arrival warms the effects, are fitted into the shadows' reach, and rest between worlds.
// Checks are shown to catch the faults they are for.
//   node tools/swg/tests/spaceRays.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { cardModule, N } from './cardRun.ts';
import { ROOT } from './landShadowStand.ts';
import { computeOf, fragmentOf } from './wgslBuild.ts';
import { AIR, HAZE_PASS } from '../../../src/sky/air/airApi.ts';
import { GpuHazePass } from '../../../src/sky/air/airHaze.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { LAW_NUM, SHAFTS, SHAFT_FROM_M, SHAFT_ROUND, SHAFT_SUN, nearSliceEnd } from '../../../src/sky/air/airShafts.ts';
import { SPACE_ROUND, spaceRaysNow, spaceRaysOf } from '../../../src/sky/air/spaceRays.ts';
import { mapShade } from '../../../src/sky/air/mapShade.ts';
import { miePhase } from '../../../src/sky/air/airTwin.ts';
import { DUST_HAZE, SPACE_RAYS } from '../../../src/space/spaceDust.ts';
import { FX_KNOBS } from '../../../src/core/fxRegistry.ts';
import { DEFAULT_SETTINGS } from '../../../src/core/settings.ts';
import { TIER_NAMES, tierStart } from '../../../src/ui/qualityTiers.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const near = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) < by;

/** The quality's own numbers put on the shafts, which the rays in space are laid by too. */
const quality = (q: (typeof TIER_NAMES)[number]): void => {
  for (const k of ['cols', 'rows', 'slices', 'looks', 'thin'] as const) (SHAFTS as Any)[k] = tierStart(`shafts.${k}` as never, q);
};
const END = 700;
const SUN = new THREE.Vector3(0.62, 0.34, -0.4).normalize();
const X = new THREE.Vector3(0, 1, 0).cross(SUN).normalize();
const Y = SUN.clone().cross(X);
const DEEP = 3000;
/** How far toward the sun the last thing stands over each place aside of it, metres; none is a long way under. */
type Built = (a: number, b: number) => number;
const NONE = -1e6;
const BOXES = [80, 300, 2200] as const;
const DOTS = 2048;

/** A sun as the world hands it over: the light, and three's node of its three maps, which `see` draws for an eye. */
const depth = [0, 1, 2].map((i) => Object.assign(new THREE.DepthTexture(4, 4, THREE.FloatType), { name: `sun${i}` }));
const lights = depth.map((d) => ({ position: SUN.clone().multiplyScalar(400), target: { position: new THREE.Vector3() }, shadow: { map: { depthTexture: d } as Any, mapSize: new THREE.Vector2(DOTS, DOTS), matrix: new THREE.Matrix4(), intensity: 1 } }));
const light = { visible: true, intensity: 3, color: new THREE.Color(1, 0.6, 0.4), position: SUN.clone().multiplyScalar(400), target: { position: new THREE.Vector3() } };
const node = { lights: lights as Any[], maxFar: END, camera: { reversedDepth: true } };
const see = (eye: THREE.Vector3): void =>
  BOXES.forEach((b, i) => lights[i].shadow.matrix.set(X.x / b, X.y / b, X.z / b, 0.5 - X.dot(eye) / b, Y.x / b, Y.y / b, Y.z / b, 0.5 - Y.dot(eye) / b, SUN.x / (2 * DEEP), SUN.y / (2 * DEEP), SUN.z / (2 * DEEP), 0.5 - SUN.dot(eye) / (2 * DEEP), 0, 0, 0, 1));
const shadowMap = { enabled: true };
const sent: Any[][] = [];
const renderer: Any = { shadowMap, reversedDepthBuffer: true, compute: (n: Any[]) => void sent.push([...n]), compileComputeAsync: () => Promise.resolve(), setRenderTarget() {}, render() {} };
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
const stand = (eye: THREE.Vector3, toward = SUN): void => {
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(eye.clone().add(toward));
  camera.updateMatrixWorld(true);
  see(eye);
};
const zone = (o: Any): Any => ({ nebulae: [], stations: [], scenery: [], fields: [], ...o });
const AT_STATION = zone({ stations: [{ x: 0, y: 0, z: 0, radius: 400 }] });
const IN_NEBULA = zone({ nebulae: [{ at: [0, 0, 0], radius: 3000, facing: { colour: [1, 1, 0.5, 0.2] } }] });
HAZE_PASS.stands = true;
SHAFT_SUN.node = node;
SHAFT_SUN.light = light;
quality('high');

// ---------------------------------------------------------------- 1. what is added up
const COLS = 16;
const ROWS = 9;
/** The rays' own programs over what stands `built` in the sun's way, each cell of them worked as it is asked for. */
const over = async (built: Built, pack: Any, edit?: (t: string) => string) => {
  const kept: Record<string, Map<string, number[]>> = {};
  const of = (picture: Any): Map<string, number[]> => (kept[picture.name] ??= new Map());
  let rays: Any = null;
  let asked: Any = null;
  /** How far off the thin rays were asked for their word, each time. */
  const thinAt: number[] = [];
  let eye = new THREE.Vector3();
  const { across, high } = SHAFT_ROUND;
  const cell = (picture: Any, x: number, y: number, z: number): number[] => {
    const at = `${x},${y},${z}`;
    const had = of(picture).get(at);
    if (had) return had;
    const [work, id] = picture.name === 'space-rays-shade' ? [rays.shadeNode, x + y * COLS + z * COLS * ROWS] : [picture.name === 'space-rays-looks' ? rays.looksNode : rays.roundNode, x + y * across + z * across * high];
    card.thread(work, id);
    return of(picture).get(at)!;
  };
  /** The light as far as a slice's end in one column, which is summed the first time it is asked for. */
  const summed = (ix: number, iy: number, i: number): number[] => {
    const at = `${ix},${iy},${i}`;
    if (!of({ name: 'space-rays' }).has(at)) card.thread(rays.sumNode, ix + iy * COLS);
    return of({ name: 'space-rays' }).get(at)!;
  };
  const card = await cardModule('sky/air/spaceRays.ts', {
    store: (picture, at, v) => void of(picture).set(at.join(), v),
    size: () => DOTS,
    load: (picture, at) => {
      if (!picture.name.startsWith('sun')) return cell(picture, at[0], at[1], at[2]);
      const b = BOXES[+picture.name.at(-1)];
      const h = built(((at[0] + 0.5) / DOTS - 0.5) * b + X.dot(eye), (0.5 - (at[1] + 0.5) / DOTS) * b + Y.dot(eye)) - SUN.dot(eye);
      return [h < -DEEP ? 0 : 0.5 + h / (2 * DEEP)];
    },
    read: (picture, at) => {
      const lit = picture.name === 'space-rays';
      const size = lit ? [COLS, ROWS, SHAFTS.slices] : [across, high, across * 2];
      const p = at.map((v, i) => Math.min(Math.max(v * size[i] - 0.5, 0), size[i] - 1));
      const sum = [0, 0, 0, 0];
      for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) {
        const w = [i, j, k].reduce((s, e, n) => s * (e ? p[n] - Math.floor(p[n]) : 1 - (p[n] - Math.floor(p[n]))), 1);
        if (w < 1e-9) continue;
        const [x, y, z] = [i, j, k].map((e, n) => Math.floor(p[n]) + e);
        (lit ? summed(x, y, z) : cell(picture, x, y, z)).forEach((v, n) => (sum[n] += v * w));
      }
      return sum;
    },
  }, { HeldNodes: class { keep(x: Any): Any { return x; } setAll(): void {} }, sentWriter: () => ({ on: new N([0], 'b'), keep() {} }), thinReader: () => (_: N, dist: N) => (thinAt.push(dist.n[0]), new N([0, 0, 0])), fanCompute: () => ({}), rebindTextures: () => null, mapShade: (o: Any, K: Any) => (asked = mapShade(o, K)) }, edit);
  Object.assign(SHAFTS, { cols: COLS, rows: ROWS });
  rays = new card.out.SpaceRays(renderer);
  /** Column `ix`, `iy` summed from where the eye stands now: the light as far as each slice's end, one row of three numbers a slice. */
  const column = (ix: number, iy: number): number[][] => Array.from({ length: SHAFTS.slices }, (_, i) => summed(ix, iy, i).slice(0, 3).map((v) => v / 1024));
  const from = (at: THREE.Vector3): void => {
    eye = at.clone();
    stand(at);
    for (const k of Object.keys(kept)) kept[k].clear();
    rays.maps.holds = false;
    rays.dust.lay(pack);
    rays.frame(camera);
  };
  return {
    rays, column, from, thinAt,
    /** How much the maps' word counts so many metres off, by the game's own rule. */
    keep: (d: number): number => asked.mapsKeep(new N([d])).n[0],
    /** The light the haze pass lays on a thing `dist` metres off in the middle of the screen. */
    lit: (dist: number): number => rays.lit(new N([0.5, 0.5]), new N(SUN.toArray()), new N([dist])).n[1],
    about: (x: number, y: number, z: number, g: number) => cell({ name: 'space-rays-round' }, x, y, z + g * across)[0], shade: (ix: number, iy: number, i: number) => cell({ name: 'space-rays-shade' }, ix, iy, i)[0],
  };
};
const cellEnd = (i: number): number => nearSliceEnd(LAW_NUM, i, SHAFTS.slices, Math.log(END / SHAFT_FROM_M));
/** The cosine to the sun of the middle of a column, and how much of the light goes that way. */
const cosOf = (ix: number, iy: number): number => {
  const v = new THREE.Vector3((2 * (ix + 0.5)) / COLS - 1, (2 * (iy + 0.5)) / ROWS - 1, 0.5).applyMatrix4(camera.projectionMatrixInverse).normalize().transformDirection(camera.matrixWorld);
  return v.dot(SUN);
};
const HERE = new THREE.Vector3(0, 0, 0);
/** A deck 160 m broad over one side of the eye, 200 m toward the sun, and a tower far to the other. */
const station: Built = (a, b) => (a > 10 && a < 170 && Math.abs(b) < 150 ? 200 : a > -420 && a < -380 && b > -60 ? 300 : NONE);
{
  SPACE_RAYS.open = 0.35;
  const open = await over(() => NONE, AT_STATION);
  open.from(HERE);
  const all = [[8, 4], [3, 4], [12, 7]].flatMap(([x, y]) => open.column(x, y).flat());
  ok(open.rays.worked && all.every((v) => v === 0), 'with nothing about that throws a shade no light is put on anywhere: the black round a ship by itself is as it was');

  const neb = await over(() => NONE, IN_NEBULA);
  neb.from(HERE);
  const now = neb.rays.dust.now as Float64Array;
  let worst = 0;
  let share = 0;
  for (const [x, y] of [[8, 4], [5, 4], [0, 0], [15, 8]]) {
    const got = neb.column(x, y);
    let way = 0;
    for (let i = 0; i < got.length; i++) {
      const [e0, e1] = [i ? cellEnd(i - 1) : 0, cellEnd(i)];
      way += ((e1 - e0) / 1000) * neb.keep((e0 + e1) / 2);
      for (let c = 0; c < 3; c++) {
        const want = way * now[6 + c] * DUST_HAZE * light.intensity * light.color.toArray()[c] * SPACE_RAYS.open * miePhase(cosOf(x, y), SPACE_RAYS.forward);
        worst = Math.max(worst, Math.abs(got[i][c] / want - 1));
        share = Math.max(share, got[i][c]);
      }
    }
  }
  ok(now[9] === 1 && share > 0 && worst < 3e-4, `in a nebula each way holds what its dust sends on by the angle to the sun, slice by slice (within ${(worst * 100).toFixed(3)} parts of 100)`);

  const by = await over(station, AT_STATION);
  by.from(HERE);
  const told = Array.from({ length: COLS }, (_, x) => by.column(x, 4));
  const ends = told.map((c) => c.at(-1)![1]);
  // The deck lies to one side of the sun, and the ways that run under it stay dark for as long as they do.
  const dark = told.map((c, x) => c.map((_, i) => by.shade(x, 4, i)));
  let lit = 0;
  let shut = 0;
  told.forEach((c, x) => c.forEach((v, i) => {
    const got = v[1] - (i ? c[i - 1][1] : 0);
    if (dark[x][i] < 1e-6) shut = Math.max(shut, Math.abs(got));
    else lit = Math.max(lit, got);
  }));
  ok(ends.some((v) => v > 0) && lit > 0 && shut < 1e-9, 'by a station light stands beside its shade, and a cell all in shade sends none');
  ok(dark.flat().some((v) => v < 0.01) && dark.flat().some((v) => v === 1), 'where the way runs under the deck the maps say so, and past it the sun is back');
  const { across: A, high: H } = SHAFT_ROUND;
  ok(by.about(12, H / 2, 6, 0) < 0.05 && by.about(20, H / 2, 20, 0) === 1 && by.about(11, H - 1, 4, 1) === 1, 'the shade round about knows the deck, and none of it where nothing stands in the way');

  // ---------------------------------------------------------------- 2. no step from cell to cell
  const old = await over(station, AT_STATION, (t) => {
    const at = 'joins: SPACE_JOINS';
    if (t.split(at).length !== 2) throw new Error('the fault has no place');
    return t.replace(at, "joins: { by: 'grid', over: [0.65, 0.85] }");
  });
  const WAYS = [[8, 4], [6, 3], [10, 5]];
  /** How much more the light of a way moves as the eye goes from one cell into the next than it does either side of that, in parts of 100 of the brightest. */
  const step = (run: Awaited<ReturnType<typeof over>>, axis: number, edge: number): number => {
    const v = [-0.3, -0.1, 0.1, 0.3].map((d) => {
      run.from(new THREE.Vector3().setComponent(axis, edge + d));
      return WAYS.map(([a, b]) => run.column(a, b).at(-1)![1]);
    });
    const move = WAYS.map((_, w) => Math.abs(v[2][w] - v[1][w] - (v[1][w] - v[0][w] + v[3][w] - v[2][w]) / 2));
    return (100 * Math.max(...move)) / Math.max(...v.flat());
  };
  // The eye goes over from one cell into the next half of a cell on from a cell's middle.
  const [fine, broad] = SPACE_ROUND.map((edge) => edge / 2);
  const aside = Math.max(step(by, 0, fine), step(by, 0, 3 * fine), step(by, 2, broad));
  const up = Math.max(step(by, 1, fine), step(by, 1, 3 * fine));
  const caught = Math.max(step(old, 1, fine), step(old, 1, 3 * fine));
  ok(aside < 2 && up < 0.05 && caught > 1, `the eye goes over from cell to cell with no step one would see (${aside.toFixed(2)} parts of 100 of the brightest along, ${up.toFixed(2)} up), and the check catches a join that moves by whole cells (${caught.toFixed(2)})`);
}

// ---------------------------------------------------------------- 3. a thing the sun stands behind
{
  const walls = Array.from({ length: 24 }, (_, i) => 90 * 1.07 ** i);
  /**
   * The sun behind each of the walls, broad enough that the eye and the middle of the screen lie in its shade as far as it: the most light laid on one, as
   * a share of the sky's beside it, and whether the light only grows with the distance past it.
   */
  const behind = async (edit?: (t: string) => string) => {
    let far = 0;
    const run = await over((a, b) => (Math.abs(a) < far * 0.5 && Math.abs(b) < far * 0.5 ? far : NONE), AT_STATION, edit);
    let most = 0;
    let least = Infinity;
    let back = true;
    for (far of walls) {
      run.from(HERE);
      const sky = run.lit(40000);
      const way = Array.from({ length: 40 }, (_, i) => run.lit(far * 1.02 ** i));
      most = Math.max(most, run.lit(far) / sky);
      least = Math.min(least, sky);
      back &&= way.every((v, i) => i === 0 || v >= way[i - 1] - 1e-12) && run.lit(END * 1.31) === sky;
    }
    return { run, most, least, back };
  };
  const now = await behind();
  ok(now.least > 0 && now.most < 1e-9, `a wall all in shade, ${walls.length} of them from ${walls[0]} m to ${Math.round(walls.at(-1)!)} m off, has none of the light that stands right behind it`);
  ok(now.back, 'past the wall the light comes up with the distance and never goes back, and the sky has all of it');
  now.run.thinAt.length = 0;
  now.run.lit(cellEnd(20));
  ok(near(now.run.thinAt[0], cellEnd(19), 1e-3), 'the thin rays are asked as far as the cells are');
  const old = await behind((t) => {
    const at = 'dist.mul(near.y)';
    if (t.split(at).length !== 2) throw new Error('the fault has no place');
    return t.replace(at, 'dist');
  });
  ok(old.most > 0.05, `and the check catches a light read at the wall itself (${(old.most * 100).toFixed(0)} parts of 100 of what stands behind it)`);
}

// ---------------------------------------------------------------- 4. the frame
quality('high');
{
  const rays = spaceRaysOf(renderer);
  ok(spaceRaysNow() === rays && spaceRaysOf(renderer) === rays, "there is one of them a session");
  const names = new Map<Any, string>([[rays.shadeNode, 'shade'], [rays.looksNode, 'looks'], [rays.roundNode, 'round'], [rays.sumNode, 'sum'], [rays.thinNode, 'thin']]);
  const texts = (): string => [...names.keys()].map(computeOf).join('\n');
  const before = texts();
  let same = true;
  const frame = (): string => {
    sent.length = 0;
    rays.dust.time[0] += 1 / 60;
    rays.frame(camera);
    same &&= texts() === before;
    return sent.map((l) => l.map((n) => names.get(n)).join(' ')).join(', ');
  };
  stand(HERE);
  rays.dust.lay(AT_STATION);
  ok(frame() === 'shade looks round sum thin' && rays.worked, 'with dust about the four computes of the cells and the thin rays are sent');
  const threads = [rays.shadeNode, rays.looksNode, rays.roundNode, rays.sumNode].map((n) => n.count);
  ok(threads[0] === SHAFTS.cols * SHAFTS.rows * SHAFTS.slices && threads[1] === SHAFT_ROUND.across ** 2 * SHAFT_ROUND.high * 2 && threads[2] === threads[1] && threads[3] === SHAFTS.cols * SHAFTS.rows, `a thread a cell and one a column (${threads.join(', ')})`);
  frame();
  ok(rays.looksNode.count === threads[1] / 4 && rays.roundNode.count === threads[1] / 4, 'and standing still a quarter of the grids of the shade round about a frame');

  // The light the ships are lit by, dimmed as theirs is, and as bright whatever its paleness.
  const S = (rays as Any).send as THREE.Vector4;
  const grey = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const of = (): number[] => [S.x, S.y, S.z];
  const full = of();
  const tint = [6, 7, 8].map((i) => rays.dust.now[i]);
  const plain = light.color.toArray().map((c, i) => c * tint[i] * light.intensity * DUST_HAZE);
  ok(near(grey(...(full as [number, number, number])), grey(...(plain as [number, number, number]))) && full[2] / full[0] > plain[2] / plain[0], 'by a station the light is paler than the sun gives it and just as bright');
  SPACE_RAYS.pale = 0;
  frame();
  ok(of().every((v, i) => near(v, plain[i])), "at 0 it is the sun's own colour");
  SPACE_RAYS.pale = 0.7;
  light.color.multiplyScalar(0.05);
  frame();
  ok(of().every((v, i) => near(v, full[i] * 0.05, 1e-9)), "in a planet's shadow the rays go out by the very share the ships' light does");
  light.color.setRGB(0, 0, 0);
  ok(frame() === '' && !rays.worked, 'and where nothing is left of it nothing is worked');
  light.color.setRGB(1, 0.6, 0.4);
  SPACE_RAYS.strength = 2;
  frame();
  ok(of().every((v, i) => near(v, full[i] * 2, 1e-9)), "the page's strength is the light's");
  SPACE_RAYS.strength = 1;

  // What takes them off, each by itself.
  const off = (what: () => void, back: () => void): boolean => {
    what();
    const gone = frame() === '' && !rays.worked;
    back();
    return gone && frame() !== '' && rays.worked;
  };
  ok(off(() => (SPACE_RAYS.on = false), () => (SPACE_RAYS.on = true)), "the page's switch");
  ok(off(() => (SPACE_RAYS.strength = 0), () => (SPACE_RAYS.strength = 1)), 'a strength of nothing');
  ok(off(() => (shadowMap.enabled = false), () => (shadowMap.enabled = true)), 'Shadows off');
  ok(off(() => (HAZE_PASS.stands = false), () => (HAZE_PASS.stands = true)), 'no haze pass to lay them on');
  ok(off(() => (light.visible = false), () => (light.visible = true)), 'the sun gone');
  ok(off(() => (SHAFT_SUN.light = null), () => (SHAFT_SUN.light = light)), 'no sun');
  ok(off(() => (camera.far = 300), () => (camera.far = 40000)), "a jump's closed tunnel, past which nothing of the zone is drawn");
  const kept = lights[1].shadow.map;
  ok(off(() => (lights[1].shadow.map = null), () => (lights[1].shadow.map = kept)), 'a map of the sun not drawn yet');
  ok(off(() => quality('low'), () => quality('high')), 'and Low');
  quality('medium');
  ok(frame() === 'shade looks round sum' && rays.thin.ways === 0, 'Medium has the cells and no thin rays');
  quality('ultra');
  ok(frame() === 'shade looks round sum thin' && rays.thin.ways === SHAFTS.thin, 'Ultra all of it, laid finer');
  quality('high');
  frame();

  // Open space, by the way flown and from one frame to the next.
  const away = new THREE.Vector3(20000, 0, 0);
  stand(away);
  let n = 0;
  while (frame() !== '' && n < 200) n++;
  ok(n > 20 && n < 60 && !rays.worked, `gone from the dust in one frame its rays go out over ${n} more, and then nothing is sent`);
  ok(same, 'through all of it every program is the one built behind the loading screen');

  // -------------------------------------------------------------- 5. the memory
  const full4 = rays.mb;
  quality('low');
  frame();
  const low = rays.mb;
  quality('high');
  frame();
  SPACE_RAYS.on = false;
  frame();
  const switched = rays.mb;
  SPACE_RAYS.on = true;
  frame();
  const again = rays.mb;
  rays.letGo();
  ok(full4 > 5 && low < 1 && switched < 1 && again === full4 && rays.mb < 1 && rays.dust.size === 0 && !rays.worked, `they take ${full4.toFixed(1)} MB in a zone, whether dust is about or not, ${low.toFixed(1)} on Low or switched off, and no more than that over a world`);

  // -------------------------------------------------------------- 6. the haze pass
  const target = new THREE.RenderTarget(64, 36, { count: 4, depthTexture: new THREE.DepthTexture(64, 36, THREE.FloatType), type: THREE.HalfFloatType });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  const drawn: string[] = [];
  const r: Any = { ...renderer, render: (m: Any) => void drawn.push(m.material.name) };
  const settings = { godRays: true, rayStrength: 1, spaceRays: true, spaceRayStrength: 1.5 };
  const pass = new GpuHazePass(r, target, settings as Any);
  ok(SPACE_RAYS.strength === 1.5, "a pass takes the page's strength as it is made");
  settings.spaceRayStrength = 1;
  const ctx: Any = { renderer: r, near: 0.05, far: 40000, inside: false, space: true, tanHalfFov: new THREE.Vector2(0.9, 0.5), camera, settings };
  const draw = (): string => {
    drawn.length = 0;
    pass.prepare(ctx);
    pass.render(ctx, { width: 64, height: 36, texture: new THREE.Texture() } as Any, { texture: {} } as Any);
    return drawn.join();
  };
  AIR.tables = null;
  stand(HERE);
  rays.dust.lay(AT_STATION);
  frame();
  ok(rays.worked && draw() === 'fx.gpu.haze.plain', 'before the warm-up has built it the dust\'s graph is not drawn with, and nothing builds it at a draw');
  const items = pass.materials().map((m) => m.material.name);
  ok(items.join() === 'fx.gpu.haze.plain,fx.gpu.haze.dust' && draw() === 'fx.gpu.haze.dust' && SPACE_RAYS.strength === 1, 'the warm-up is handed both, and where dust is about its graph draws');
  const one = fragmentOf((pass as Any).dust.mesh);
  ctx.space = false;
  ok(draw() === 'fx.gpu.haze.plain', 'never over a world');
  ctx.space = true;
  settings.spaceRays = false;
  draw();
  frame();
  ok(draw() === 'fx.gpu.haze.plain', 'nor with the switch off: the picture is the plain graph\'s');
  settings.spaceRays = true;
  draw();
  stand(away);
  rays.dust.lay(AT_STATION);
  frame();
  ok(draw() === 'fx.gpu.haze.plain', 'nor in open space, switched on or not');
  stand(HERE);
  rays.dust.lay(AT_STATION);
  frame();
  ok(draw() === 'fx.gpu.haze.dust' && fragmentOf((pass as Any).dust.mesh) === one && pass.materials().length === 2, 'back at the station the same graph draws again, and none is built anew');
  // What the graph holds: the picture is kept whole, light alone is put over it.
  const body = one.slice(one.indexOf('fn main'));
  ok(/max\( ?\(?[^;]*, vec3<f32>\( 0\.0 \) ?\)/.test(body) || /max\([^;]*vec3<f32>\( 0\.0, 0\.0, 0\.0 \)/.test(body), 'and what it puts on is never less than nothing');
  pass.dispose();
}

// ---------------------------------------------------------------- 7. the page and the wiring
{
  const knobs = (FX_KNOBS as Any[]).filter((k) => k.key === 'spaceRays' || k.key === 'spaceRayStrength');
  ok(knobs.length === 2 && knobs.every((k) => k.pass === 'haze') && knobs[0].kind === 'toggle' && knobs[1].min === 0 && knobs[1].max === 2 && knobs[1].requires.includes('spaceRays'), 'the page has one switch and one strength for them, from nothing to twice');
  ok(DEFAULT_SETTINGS.spaceRays === true && DEFAULT_SETTINGS.spaceRayStrength === 1, 'on for everyone, at 100%');
  const main = text('src/main.ts');
  const world = text('src/world/world.ts');
  const ready = main.indexOf('await this.world.spaceRaysReady();');
  const warm = main.indexOf('const warmed = await this.postfx.warmUp();');
  ok(ready > 0 && warm > ready && !main.slice(ready + 34, warm).includes('await'), "an arrival has the rays standing before it warms the effects, whether the zone's pack is in or not");
  ok(/async spaceRaysReady\(\): Promise<void> \{\n    if \(!GPU\.webgpu \|\| !this\.planet\?\.space\) return;\n    this\.spaceRays \?\?= GPU\.rt!\.spaceRays\(\);\n    await this\.spaceRays\.stand\(\);\n  \}/.test(world), 'only in a zone, and once a session');
  const air = world.slice(world.indexOf('  airFrame('), world.indexOf('\n  }\n', world.indexOf('  airFrame(')));
  ok(air.includes('this.spaceRays?.frame(camera)') && world.includes('this.spaceRays?.letGo();') && world.includes('this.spaceRays?.rest();'), "they are worked with the zone's frame, rest as it is unloaded and are let go over a world");
  const fit = world.slice(world.indexOf('  private fitShadowReach('), world.indexOf('\n  }\n', world.indexOf('  private fitShadowReach(')));
  ok(fit.includes('const long = rays !== null && rays.wanted;') && fit.includes('long && SPACE_RAYS.reach > this.shadowDistance ? SPACE_RAYS.reach : this.shadowDistance;') && fit.includes('long && SPACE_RAYS.toward > LIGHT_MARGIN ? SPACE_RAYS.toward : LIGHT_MARGIN;'), "the shadows reach farther only while the rays may stand, and never less far than the page's own distance");
}

console.log(`\nspaceRays: ${checks} checks passed`);
