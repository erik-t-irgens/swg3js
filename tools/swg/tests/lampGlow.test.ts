// The lamps on the picture (`src/core/gpu/gpuLamps.ts`): the pass's four programs as the card is handed them, built by three's own builder
// (`wgslBuild.ts`) and run in node a corner and a pixel at a time (`wgslEval.ts`) over a street of lamps. Held here: that each builds and binds what
// `CHAIN_BINDS` says; that the light laid in the air is the slow truth's (`lampAir.ts`, held to that by `lampAir.test.ts`), less no more than an eye
// can tell; that no lamp's square cuts its light off anywhere; that a glow stops at what stands before or behind it and goes through no wall; that a
// post keeps its edge and what one looks through dims what lies behind it; that a far lamp gives the same light however its pixels fall, and no
// more than its share; that by day, with no lamp or without the air, the pass draws nothing; that a lamp's own glass goes dark and bright by one number
// and no other thing's does; and that every slider moves its number.
//   node tools/swg/tests/lampGlow.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { picturesOf, stagesOf, textRenderer } from './wgslBuild.ts';
import { pixelOf, type Value } from './wgslEval.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const G = await import(at('core/gpu/gpuLamps.ts'));
const { CHAIN_BINDS } = await import(at('core/gpu/gpuChainPasses.ts'));
const { AIR, HAZE_REACH_M } = await import(at('sky/air/airApi.ts'));
const { makeAirTables } = await import(at('sky/air/airTables.ts'));
const { F, worldRecord } = await import(at('sky/air/airParams.ts'));
const { LAMP_AIR_TABLE, LAMP_FEED, lampAirLight, lampAirReach, lampAirTable } = await import(at('sky/air/lampAir.ts'));
const { CLOUD_DRAW, CLOUD_FEED } = await import(at('sky/clouds/cloudTune.ts'));
const { SHAFT_FROM_M, SHAFT_SIGHT_KM } = await import(at('sky/air/airShafts.ts'));
const { FX_PASSES } = await import(at('core/fxRegistry.ts'));
const { LAMP_RANGE, LAMP_TUNE } = await import(at('world/lamps/lampTune.ts'));
const { LAMP_ROW } = await import(at('world/lamps/lamps.ts'));
const { LAMP_DIALS, tuneLamps } = await import(at('world/lamps/lampDials.ts'));
const N = G.LAMP_NUMBERS;
// The sums below are the light the air gives at a glow of 1; the owner's start stands over that.
assert.equal(LAMP_TUNE.glow, 2, 'the glow starts at the owner\'s number');
LAMP_TUNE.glow = 1;

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

// ---------------------------------------------------------------- a card in node

const quiet = { shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {}, compileComputeAsync: () => Promise.resolve() };
AIR.tables = makeAirTables(quiet as never, worldRecord('naboo')) as Any;
AIR.tables.ready = true;
AIR.frame.on = true;
const picture = (name: string): THREE.Texture => Object.assign(new THREE.Texture(), { name, type: THREE.HalfFloatType });
const depth = Object.assign(new THREE.DepthTexture(4, 4, THREE.FloatType), { name: 'depth' });
const target = { texture: picture('scene'), depthTexture: depth };
const see = picture('see');
const seeWorld = picture('seeWorld');
const u = G.lampInputs(depth, see, seeWorld, true);
const pictures = new G.LampPictures();
const data = new Float32Array(LAMP_ROW * 8);
const rows = new THREE.InstancedInterleavedBuffer(data, LAMP_ROW);
const squares = G.lampSquares(rows);
const table = new THREE.DataTexture(new Uint16Array(4), LAMP_AIR_TABLE.width, LAMP_AIR_TABLE.height, THREE.RedFormat, THREE.HalfFloatType);
table.name = 'table';
table.minFilter = table.magFilter = THREE.LinearFilter;
const graphs = { depths: G.lampDepthGraph(u), glow: G.lampAirGraph(u, squares, table, pictures.depths.texture), lay: G.lampLayGraph(u, pictures), light: G.lampLightGraph(u, squares) };
const made = {
  depths: stagesOf(graphs.depths.mesh, { into: pictures.depths }),
  glow: stagesOf(graphs.glow.mesh, { into: pictures.light }),
  lay: stagesOf(graphs.lay.mesh),
  light: stagesOf(graphs.light.mesh),
};

{
  const binds = (s: { vertex: string; fragment: string }): [number, number] => [picturesOf(s.fragment).length, picturesOf(s.vertex).length];
  for (const [name, s] of Object.entries(made)) ok(/@fragment/.test(s.fragment) && !/undefined|NaN/.test(s.vertex + s.fragment) && (s.fragment.match(/discard/g) ?? []).length === (name === 'lay' ? 1 : 0), `${name}: builds, and ${name === 'lay' ? 'lets a pixel go in one place' : 'throws no pixel away'}`);
  ok(JSON.stringify(Object.values(made).map(binds)) === '[[1,0],[2,3],[6,0],[3,2]]' && CHAIN_BINDS.lampGlow.includes('how near and how far 1') && CHAIN_BINDS.lampGlow.includes('laid on 6'), "they bind what the chain's list says: 1, 2 and 3 more by its corners, 6, 3 and 2 more by its corners");
  for (const g of [graphs.glow, graphs.lay, graphs.light]) ok(g.material.blending === THREE.CustomBlending && g.material.blendSrc === THREE.OneFactor && g.material.blendDst === THREE.OneFactor && !g.material.depthTest && !g.material.depthWrite, `${g.material.name} is added to what is there and hides nothing`);
  ok(picturesOf(made.glow.fragment).some((p) => p.loads === 3 || p.samples === 3), "the glow reads the haze's table three times a pixel");
  const place = FX_PASSES.findIndex((p: Any) => p.id === 'lampGlow');
  const of = (id: string): number => FX_PASSES.findIndex((p: Any) => p.id === id);
  ok(place > of('haze') && place > of('clouds') && place < of('taa') && place < of('bloom'), 'it stands after the haze and the clouds and before the smoothing and the bloom');
}

const T = new Map([0.7, 0.8].map((g) => [g, lampAirTable(g) as Float32Array]));
/** The table as the card samples it: straight between its points. */
function fromTable(f: Float32Array, uv: number[]): number[] {
  const { width: W, height: H } = LAMP_AIR_TABLE;
  const x = Math.min(Math.max(uv[0] * W - 0.5, 0), W - 1);
  const y = Math.min(Math.max(uv[1] * H - 0.5, 0), H - 1);
  const [i, j] = [Math.min(Math.floor(x), W - 2), Math.min(Math.floor(y), H - 2)];
  const [s, t] = [x - i, y - j];
  const v = (a: number, b: number): number => f[b * W + a];
  return [(v(i, j) * (1 - s) + v(i + 1, j) * s) * (1 - t) + (v(i, j + 1) * (1 - s) + v(i + 1, j + 1) * s) * t, 0, 0, 1];
}

/** What a stage's pictures answer, by their names. */
type Reads = Record<string, (at: number[]) => number[]>;
/** A stage as a function of what it is handed: its text run over the uniforms as they stand. */
function run(s: ReturnType<typeof stagesOf>, stage: 'vertex' | 'fragment', reads: Reads): (given: Record<string, Value>) => Record<string, number[]> {
  // What a stage hands on is what it is asked for: a vertex's place and what goes with it, or a pixel's two lights.
  const hands = stage === 'vertex' ? ['varyings.builtinClipSpace', ...[...s.vertex.matchAll(/varyings\.(swg\w+) =/g)].map((m) => `varyings.${m[1]}`)] : /output\.m0/.test(s.fragment) ? ['swgLampNear', 'swgLampFar'] : [];
  const names: string[] = [...s.pictures.keys()];
  const by = names.map((n) => s.pictures.get(n)!);
  const read = (id: Value, place: Value): number[] => {
    const t = by[id as number];
    const key = t.name === 'fx.gpu.lamps.near' || t.name === 'fx.gpu.lamps.far' || t.name === 'fx.gpu.lamps.depths' ? t.name.slice(13) : t.name;
    const f = reads[key] ?? ((t as Any).is3DTexture ? reads.air : undefined) ?? reads.else;
    if (!f) throw new Error(`no picture for ${t.name || t.uuid}`);
    return f(place as number[]);
  };
  const more = {
    bitcast: (x: Value) => (Number.isFinite(x as number) ? 0 : 0x7f800000),
    u32: (x: Value) => x,
    smoothstep: (a: Value, b: Value, x: Value) => { const t = Math.min(Math.max(((x as number) - (a as number)) / ((b as number) - (a as number)), 0), 1); return t * t * (3 - 2 * t); },
    textureLoad: (id: Value, place: Value) => { const v = read(id, place); return s.fragment.includes('texture_depth_2d') && by[id as number] === depth ? v[0] : v; },
    textureSampleLevel: (id: Value, _s: Value, place: Value) => read(id, place),
  } as Any;
  // (The eye's buffer reads as 1, and a number's own bits as whether it is one. What is left out is the two lights being put in one bag and handed on.)
  const text = (stage === 'vertex' ? s.vertex.replace('@vertex', '@fragment') : s.fragment)
    .replace(/\w+\.value\[ \w+ \]/g, '1.0')
    .replace(/ & 2139095040u/g, '')
    .replace(/\n\s*nodeVar\d+ = StructType0\([^;]*;[\s\S]*?(?=\n\s*\/\/ result)/, '');
  const fn = pixelOf(text, more);
  const given0: Record<string, Value> = {};
  names.forEach((n, i) => {
    given0[n] = i;
    given0[`${n}_sampler`] = 0;
  });
  return (given) => {
    const r = fn({ ...given0, ...(s.values() as Record<string, Value>), ...given });
    const out: Record<string, number[]> = { colour: r.colour, gone: r.gone ? [1] : [] };
    for (const h of hands) out[h.replace('varyings.', '')] = r.kept(h) as number[];
    return out;
  };
}

// ---------------------------------------------------------------- the street

const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
const [W, H] = [160, 90];
/** The frame's numbers as the pass writes them, for an eye at `place` that looks along `yaw` and `pitch`, with a nudge of the smoothing's in its projection. */
const lamps = { show: { count: 0, glows: 3, data, eye: new Float64Array(3) }, burn: 1, air: worldRecord('naboo') as Float64Array | null };
const ctx = { near: 0.05, far: 9000, inside: false, cameraSubmerged: false, camera, cameraPos: camera.position, space: false, renderer: null as Any };
const pass = new G.GpuLampPass({ reversedDepthBuffer: true }, target) as Any;
pass.u = u;
function look(place: [number, number, number], yaw = 0, pitch = 0): void {
  camera.position.set(...place);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] += 0.7 / (W * 4);
  camera.projectionMatrix.elements[9] -= 0.4 / (H * 4);
  camera.updateMatrixWorld(true);
  LAMP_FEED.lamps = lamps;
  lamps.show.eye.set(place);
  pass.prepare(ctx);
  u.size.set(W, H, W * 4, H * 4);
}
/** A lamp's row as its attributes hand it over. */
const rowOf = (x: number, y: number, z: number, o: { glass?: number; strong?: number; power?: number; km?: number; airy?: number; shines?: number } = {}): Record<string, Value> => ({
  lampAt: [x, y, z, o.glass ?? 0.15],
  lampLight: [1, 1, 1, (o.strong ?? 1) * (o.power ?? 1)],
  lampAir: [3.912 / (o.km ?? 25), o.airy ?? 1, o.power ?? 1, o.shines ?? 0],
});
const CORNERS = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]];
const inside = (p: number[], q: number[][]): boolean => {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i], q[(i + 1) % 4]];
    const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (c === 0) continue;
    if (sign === 0) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
};
/** Where a pixel of the quarter picture looks, a metre deep and as a way of length 1, in the view's own ways. */
const wayOf = (x: number, y: number): THREE.Vector3 => new THREE.Vector3((((x + 0.5) / W) * 2 - 1 + u.p1.z) * u.p1.x, (1 - ((y + 0.5) / H) * 2 + u.p1.w) * u.p1.y, -1).normalize();

const G08 = Math.round((lamps.air![F.mieG] as number) * 20) / 20;
const F0 = T.get(G08)!;
u.haze.w = F0[LAMP_AIR_TABLE.width - 1];
/** A lamp drawn: its square's corners on the screen, what it hands on, and its light in a pixel, as far as `ends`. */
function drawn(row: Record<string, Value>, ends: (x: number, y: number) => number[], clear = 1): { corners: number[][]; all: Record<string, number[]>; light(x: number, y: number): { near: number[]; far: number[] } } {
  const reads: Reads = { depths: (p) => [...ends(p[0], p[1]), 0, 1], table: (p) => fromTable(F0, p), air: () => [0, 0, 0, clear], else: () => [1, 1, 1, 1] };
  const v = run(made.glow, 'vertex', reads);
  const f = run(made.glow, 'fragment', reads);
  const all = CORNERS.map((c) => v({ ...row, position: c }));
  return {
    corners: all.map((o) => o['builtinClipSpace'].map((n, _i, c) => n / c[3])),
    all: all[0],
    light: (x, y) => {
      const o = f({ swgLampVAt: all[0].swgLampVAt, swgLampVLight: all[0].swgLampVLight, swgLampVMore: all[0].swgLampVMore, fragCoord: [x + 0.5, y + 0.5, 0.5, 1] });
      return { near: o.swgLampNear, far: o.swgLampFar };
    },
  };
}
const SKY = 60000;
const open = (): number[] => [SKY, SKY];
const albedo = lamps.air![F.mieAlbedo] as number;
/** The same light by the plain sum, the haze no thinner than the least it is told as in. */
const plain = (to: number, past: number, end: number, glass: number, km: number): number => {
  const own = 3.912 / (km * 1000);
  return lampAirLight(F0, to, past, glass, end, N.light * Math.max(own, 3.912 / (SHAFT_SIGHT_KM * 1000)) * albedo, own) * Math.exp(own * to);
};

{
  // A street of lamps from by your head to the end of the town, straight ahead, aside, over you, behind you, in clear air and in a fog.
  let off = 0;
  let cut = 0;
  let pixels = 0;
  let without = 0;
  let where = '';
  for (const [x, y, z, km] of [[0.4, 0.3, -1.2, 25], [2, 1.5, -6, 25], [-14, 2, -40, 25], [30, 6, -300, 25], [1, 1, -20, 0.5], [0.5, 4, 2, 0.5], [-3, 5, -4, 25], [400, -60, -1900, 5], [0, 0, -9, 0.08]]) {
    const at0: [number, number, number] = [3120.4, 12, -2210.7];
    look(at0, 0.3, -0.05);
    // The lamp put where the view has it.
    const w = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorld).sub(camera.position);
    const D = Math.hypot(x, y, z);
    const lamp = drawn(rowOf(w.x, w.y, w.z, { km }), open);
    // The glow's own middle: the lamp's glass, no narrower than a pixel or so of this picture.
    const glass = Math.sqrt(lamp.all.swgLampVAt[3]);
    const edge = 1 / lamp.all.swgLampVLight[3];
    for (let py = 0; py < H; py += 3) {
      for (let px = 0; px < W; px += 3) {
        const way = wayOf(px, py);
        const p = new THREE.Vector3(x, y, z);
        const to = p.dot(way);
        const past = Math.sqrt(Math.max(p.lengthSq() - to * to, 0));
        const got = lamp.light(px, py).far[1];
        const within = inside([((px + 0.5) / W) * 2 - 1, 1 - ((py + 0.5) / H) * 2], lamp.corners);
        if (got > 0 && !within) cut = Math.max(cut, got);
        if (Math.hypot(past, glass) >= edge) {
          if (got > 0) without = Math.max(without, got);
          continue;
        }
        pixels++;
        const want = plain(to, past, SKY, glass, km);
        // (What is taken off is the light at the edge of the reach, by the same line's own turn through the haze.)
        const e = Math.max(got - want, want - got - (want * Math.hypot(past, glass)) / edge) / Math.max(want, 0.002);
        if (e > off) {
          off = e;
          where = `${D.toFixed(0)} m off, air of ${km} km, ${past.toFixed(1)} m beside it`;
        }
      }
    }
  }
  ok(pixels > 1500 && off < 0.02, `the card's own words give the plain sum's light over ${pixels} pixels of nine lamps, near, far, overhead and behind: ${(off * 100).toFixed(2)}% off at the worst (${where})`);
  ok(cut === 0 && without === 0, 'and no lamp has light where its square is not: nothing is cut off anywhere');
}

{
  look([0, 2, 0]);
  const lamp = (end: number): number => drawn(rowOf(0, 0, -20), () => [end, end]).light(W / 2, H / 2 - 4).far[1];
  const [post, wall, behind, sky] = [lamp(10), lamp(19), lamp(21), lamp(SKY)];
  ok(post === 0 && wall === 0 && behind > 0.9 * sky && sky > 0.01, `a wall ten metres or one metre before a lamp shows none of its glow, one a metre behind it all but ${(100 * (1 - behind / sky)).toFixed(1)}%`);
  // A post before half the sky: the lamp stands in the open beside it, so the air before the post is lit as far as the post.
  const beside = drawn(rowOf(0, 0, -20), (x) => (x < W / 2 - 3 ? [10, 10] : [SKY, SKY]));
  const [on, off] = [beside.light(W / 2 - 5, H / 2).far[1], beside.light(W / 2 + 5, H / 2).far[1]];
  ok(on > 0 && on < off * 0.75, 'beside a lamp in the open a post is seen through as much of the lit air as lies before it');
  // Half of the lamp behind a wall's edge gives half the light before the wall.
  const half = drawn(rowOf(0, 0, -20), (x) => (x < W / 2 ? [10, 10] : [SKY, SKY]));
  const share = half.light(W / 2 - 5, H / 2).far[1] / on;
  ok(share > 0.3 && share < 0.7, `and with half of the lamp behind its edge about half of that (${share.toFixed(2)}): it goes softly as the lamp goes behind something`);
  // Its own housing, a hand before its middle, hides nothing.
  ok(drawn(rowOf(0, 0, -20), () => [19.9, 19.9]).light(W / 2, H / 2).far[1] > 0.4 * drawn(rowOf(0, 0, -20), open).light(W / 2, H / 2).far[1], "a lamp's own housing hides nothing of it");
}

{
  // The haze before a lamp, out of a volume whose every slice says what the air lets through as far as its own end, laid by either of the haze's two
  // rules: the light shafts' slices, close together near by, and the plain ones that stand without them. Both programs are built once and serve both.
  look([0, 2, 0]);
  const tables = AIR.tables as Any;
  const was = [tables.uNear.clone(), tables.uVolume.clone(), tables.uHaze.clone()];
  const [slices, reachM] = [96, 320.5];
  const laws: Record<string, () => void> = {
    "the shafts'": () => {
      tables.uNear.set(slices, 32, reachM, Math.log(reachM / SHAFT_FROM_M));
      tables.uVolume.set(320, 180, slices + 32, SHAFT_FROM_M);
    },
    'the plain': () => {
      tables.uNear.set(0, 32, reachM, Math.log(reachM / SHAFT_FROM_M));
      tables.uHaze.z = 64;
      tables.uVolume.set(160, 90, 64, (HAZE_REACH_M * 0.25) / 64 ** 2);
    },
  };
  for (const [name, lay] of Object.entries(laws)) {
    lay();
    const ends: number[] = tables.endsM();
    let off = 0;
    let least = 1;
    // (Thicker air falls off too fast between the plain rule's few slices for a straight line, the haze's own reading of it and not the lamps'.)
    for (const km of [25, 2, 1]) {
      const k = 3.912 / (km * 1000);
      const slice = (i: number): number => Math.exp(-k * ends[Math.min(Math.max(i, 0), ends.length - 1)]);
      const volume = (p: number[]): number[] => {
        const s = p[2] * tables.uVolume.z - 0.5;
        const i = Math.floor(s);
        return [0, 0, 0, slice(i) + (slice(i + 1) - slice(i)) * (s - i)];
      };
      for (const D of [4, 27, 85, 117, 372, 489, 758]) {
        const row = { ...rowOf(0, 0, -D, { km }), position: CORNERS[0] };
        const want = Math.exp(-k * D);
        for (const [stage, light] of [[made.glow, 'swgLampVLight'], [made.light, 'swgLampSLight']] as const) {
          const of = (air: (p: number[]) => number[]): number => run(stage, 'vertex', { depths: () => [SKY, SKY, 0, 1], air, else: () => [1, 1, 1, 1] })(row)[light][0];
          off = Math.max(off, Math.abs(of(volume) / of(() => [0, 0, 0, 1]) / want - 1));
        }
        least = Math.min(least, want);
      }
    }
    ok(off < 0.08 && least < 0.06, `a glow and a lamp are dimmed by the haze before them where ${name} rule laid it, down to ${(least * 100).toFixed(0)} hundredths let through (${(off * 100).toFixed(1)}% off at the worst)`);
  }
  tables.uNear.copy(was[0]);
  tables.uVolume.copy(was[1]);
  tables.uHaze.copy(was[2]);
}

{
  // How far a glow reaches is the rule `lampAirReach` holds, with the glow's own middle under it.
  look([0, 2, 0]);
  let off = 0;
  for (const [km, strong] of [[25, 1], [25, 0.1], [0.5, 1], [0.05, 1]]) {
    const all = drawn(rowOf(3, 1, -30, { km, strong }), open).all;
    // (What a lamp hands on holds the sum's own twice.)
    off = Math.max(off, Math.abs(1 / all.swgLampVLight[3] / Math.hypot(lampAirReach(all.swgLampVLight[0] / 2, F0[LAMP_AIR_TABLE.width - 1], N.least, N.reach), Math.sqrt(all.swgLampVAt[3])) - 1));
  }
  ok(off < 1e-6, 'a square is as wide as the light it is for reaches');
}

{
  // A picture whose width and height are no whole number of fours: the quarter pictures are a little wider than a quarter of it, and what is written at a place of them is read there.
  look([0, 2, 0]);
  const [w, h] = [637, 357];
  u.size.set(Math.ceil(w / 4), Math.ceil(h / 4), w, h);
  const [sx, sy, D] = [0.93, 0.88, 300];
  const at2 = [(sx * 2 - 1 + u.p1.z) * u.p1.x * D, (1 - sy * 2 + u.p1.w) * u.p1.y * D, -D];
  const lamp = drawn(rowOf(at2[0], at2[1], at2[2]), open);
  // The middle of its square on the quarter picture, however it is turned to the eye: where its two ways across meet.
  const [a, b, c, d] = lamp.corners;
  const [e, f] = [[c[0] - a[0], c[1] - a[1]], [d[0] - b[0], d[1] - b[1]]];
  const t = ((b[0] - a[0]) * f[1] - (b[1] - a[1]) * f[0]) / (e[0] * f[1] - e[1] * f[0]);
  const mid = [a[0] + t * e[0], a[1] + t * e[1]];
  const px = [(mid[0] / 2 + 0.5) * u.size.x, (0.5 - mid[1] / 2) * u.size.y];
  const want = [(sx * w) / 4, (sy * h) / 4];
  const top = lamp.light(want[0] - 0.5, want[1] - 0.5).far[1];
  const round = [[-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]].map(([x, y]) => lamp.light(want[0] - 0.5 + x, want[1] - 0.5 + y).far[1]);
  ok(Math.hypot(px[0] - want[0], px[1] - want[1]) < 1e-3 && round.every((v) => v < top), `at ${w} by ${h} a glow's middle stands where its lamp's pixel is told to look (${px.map((v) => v.toFixed(2)).join(', ')})`);
  const asked: number[][] = [];
  const seen: number[][] = [];
  run(made.lay, 'fragment', { far: (p) => ((p[0] < 1.01 ? seen : asked).push(p), [1, 1, 1, 1]), near: () => [1, 1, 1, 1], depths: () => [5, 500, 0, 1], depth: () => [0], see: () => [0, 0, 0, 1], seeWorld: () => [0, 0, 0, 0] })({ nodeVarying0: [sx, sy] });
  const mean = [0, 1].map((i) => asked.reduce((sum, p) => sum + p[i], 0) / asked.length + 0.5);
  ok(asked.length === 4 && Math.abs(mean[0] - want[0]) <= 0.5 && Math.abs(mean[1] - want[1]) <= 0.5 && Math.abs(seen[0][0] * u.size.x - want[0]) < 1e-3 && Math.abs(seen[0][1] * u.size.y - want[1]) < 1e-3, 'and the pixel there reads it there');
}

{
  // Laid on: a place of the quarter picture that holds a post five metres off and the land half a kilometre off, whose two lights are 0.1 and 0.4.
  look([0, 2, 0]);
  const depthOf = (z: number): number => (z >= SKY ? 0 : ((u.p0.x * u.p0.y) / z - u.p0.x) / (u.p0.y - u.p0.x));
  let gone = false;
  const lay = (s: number, o: { gone?: number; pane?: number; near?: number; much?: number } = {}): number => {
    const k = o.much ?? 1;
    const reads: Reads = {
      far: () => [0.4 * k, 0.4 * k, 0.4 * k, 0.4 * k * (1000 / (o.near ?? 50))],
      near: () => [0.1 * k, 0.1 * k, 0.1 * k, 0.1 * k * (1000 / (o.near ?? 50))],
      depths: () => [5, 500, 0, 1],
      depth: () => [depthOf(s)],
      see: () => [0, 0, 0, o.gone ?? 1],
      seeWorld: () => [0, 0, 0, o.pane ?? 0],
    };
    const r = run(made.lay, 'fragment', reads)({ nodeVarying0: [0.5, 0.5] });
    gone = r.gone.length > 0;
    return r.colour[1];
  };
  lay(500, { much: 0 });
  const [dark, tail] = [gone, (lay(500, { much: (0.99 * N.leave) / 0.4 }), gone)];
  lay(500, { much: (1.01 * N.leave) / 0.4 });
  ok(dark && tail && !gone && N.leave < N.least / 5, 'where there is no light to lay, or less than a sixth of what an eye can tell, the pixel is let go');
  ok(Math.abs(lay(5) - 0.1) < 1e-3 && Math.abs(lay(500) - 0.4) < 1e-3 && lay(8) > 0.1 && lay(8) < 0.4, "a pixel on the post takes the light before the post, one on the land the land's, one between them something between");
  ok(Math.abs(lay(500, { gone: 0.3, pane: 1000 / 10 }) - 0.12) < 2e-3 && Math.abs(lay(500, { gone: 0.3, pane: 1000 / 200 }) - 0.4) < 2e-3 && Math.abs(lay(500, { gone: 0.3 }) - 0.4) < 2e-3, "a window or smoke ten metres off lets through its share of a glow fifty metres off, and one behind the lamps, or the water's face, none the less");
  u.p0.z = 1;
  const room = lay(5, { gone: -1 });
  u.p0.z = 0;
  ok(room === 0 && Math.abs(lay(5, { gone: -1 }) - 0.1) < 1e-3, "in a building its own walls take none of the street's glow, and seen from the street they are as any wall");
  u.p0.w = 1;
  ok(Math.abs(lay(500, { gone: 0.3 }) - 0.12) < 2e-3, 'under water the glow comes through the water');
  u.p0.w = 0;
}

{
  // The lamps themselves: what one gives the picture, added up over its pixels, wherever it falls between them.
  const total = (D: number, dx: number, dy: number, o: { shines?: number; airy?: number; behind?: number; power?: number; strong?: number; glass?: number } = {}): { sum: number; top: number; core: number } => {
    look([0, 2, 0]);
    const px = (2 * u.p1.x) / u.size.z;
    const row = rowOf((dx * px - u.p1.z * u.p1.x) * D, (dy * px - u.p1.w * u.p1.y) * D, -D, o);
    const reads: Reads = { air: () => [0, 0, 0, 1], else: () => [1, 1, 1, 1], depth: () => [o.behind ? ((u.p0.x * u.p0.y) / o.behind - u.p0.x) / (u.p0.y - u.p0.x) : 0], see: () => [0, 0, 0, 1], seeWorld: () => [0, 0, 0, 0] };
    const v = run(made.light, 'vertex', reads);
    const f = run(made.light, 'fragment', reads);
    const all = CORNERS.map((c) => v({ ...row, position: c }));
    const [lo, hi] = [all[0], all[2]].map((c) => c.builtinClipSpace);
    const to = (n: number, i: number): number => (i ? (0.5 - n / 2) * u.size.w : (n / 2 + 0.5) * u.size.z);
    const [x0, x1, y0, y1] = [to(lo[0], 0), to(hi[0], 0), to(hi[1], 1), to(lo[1], 1)];
    let sum = 0;
    let top = 0;
    let core = 0;
    for (let y = Math.ceil(y0 - 0.5); y + 0.5 < y1; y++) {
      for (let x = Math.ceil(x0 - 0.5); x + 0.5 < x1; x++) {
        const at1 = [((x + 0.5 - x0) / (x1 - x0)) * 2 - 1, 1 - ((y + 0.5 - y0) / (y1 - y0)) * 2];
        const c = f({ swgLampSAt: at1, swgLampSLight: all[0].swgLampSLight, fragCoord: [x + 0.5, y + 0.5, 0.5, 1] }).colour[1];
        sum += c;
        if (Math.hypot(at1[0], at1[1]) * (x1 - x0) < 3) core += c;
        top = Math.max(top, c);
      }
    }
    return { sum, top, core: core / sum };
  };
  const spots = [[0, 0], [0.5, 0.5], [0.25, 0.4], [0.9, 0.1]].map(([a, b]) => total(900, a, b));
  const sums = spots.map((s) => s.sum);
  const spread = Math.max(...sums) / Math.min(...sums) - 1;
  ok(spread < 0.03 && spots.every((s) => s.core > 0.75), `a lamp 900 m off has ${spots.map((s) => Math.round(100 * s.core)).join(', ')} hundredths of its light within a pixel and a half of its place, and gives the same light wherever it falls between them (${(100 * spread).toFixed(1)}% apart)`);
  const fall = total(3000, 0.2, 0.3).sum / total(6000, 0.2, 0.3).sum;
  ok(Math.abs(fall / 4 - 1) < 0.05, `twice as far off it gives a quarter of the light (${fall.toFixed(2)} times less): none stands out for being drawn wider than it is`);
  const near = total(5, 0, 0);
  ok(near.top > 6 && near.top <= N.most && spots[0].top < near.top, `near by it is ${near.top.toFixed(1)} times white and never past ${N.most}`);
  const [great, small, half] = [{ power: 6 }, { power: 0.03, glass: 0.015 }, { strong: 0.5 }];
  ok(Math.abs(total(9000, 0.2, 0.3, great).sum / total(9000, 0.2, 0.3).sum / 6 - 1) < 0.05 && total(5, 0, 0, great).top <= N.most, 'a fire six times as bright gives six times the light from afar, and near by it is no whiter than a lamp');
  ok(total(3, 0, 0, small).top > 6, `a candle's small flame is as bright to look into as a lamp (${total(3, 0, 0, small).top.toFixed(1)} times white at three metres)`);
  ok(Math.abs(total(5, 0, 0, half).top / near.top - 0.5) < 1e-3, 'and what burns at half gives half, near by as well: a blink rises and falls');
  const [shines, bare] = [total(1.5, 0, 0, { shines: 1 }).top, total(1.5, 0, 0).top];
  ok(Math.abs(shines / bare - N.glassLeft) < 1e-3 && total(300, 0, 0, { shines: 1 }).sum > 0.9 * total(300, 0, 0).sum, "where the lamp's model has glass of its own that is the lamp near by, and the drawn light goes out but for a shine about it; from afar it stays");
  ok(total(50, 0, 0, { behind: 40 }).sum === 0 && total(50, 0, 0, { behind: 49.9 }).sum > 0, 'a wall before it hides it, its own housing does not');
}

{
  // The eye far out in a world, the rows told from a place a step behind it: the lamp stands where it is to a hair, which floats at that distance would not hold.
  const at1: [number, number, number] = [7411.123456, 31.7, -5003.987654];
  look(at1, 2.1, -0.4);
  const eye = [at1[0] - 0.031, at1[1] + 0.012, at1[2] + 0.044];
  lamps.show.eye.set(eye);
  pass.prepare(ctx);
  const p = [at1[0] + 3.3, at1[1] + 2.2, at1[2] - 4.4];
  const lamp = drawn(rowOf(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]), open);
  const want = new THREE.Vector3(...p).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
  const apart = Math.max(...[want.x, want.y, want.z].map((c, i) => Math.abs(c - lamp.all.swgLampVAt[i])));
  ok(apart < 1e-6, `seven kilometres out a lamp is told from the eye to ${(apart * 1000).toExponential(1)} mm`);
}

{
  // The pass itself.
  pass.graphs = null;
  ok(pass.enabled(ctx) === false && pass.reason(ctx) === 'waiting for the air', 'before the air is there the pass draws nothing and says so');
  pass.u = null;
  ok(pass.reason(ctx).includes('see-through') && pass.enabled(ctx) === false, 'nor without a layer of what one sees through');
  pass.u = u;
  LAMP_FEED.lamps = lamps;
  const items = pass.materials();
  ok(items.length === 4 && items.every((i: Any) => i.object.material === i.material) && items[0].into === pass.pictures.depths && items[1].into === pass.pictures.light && items[0].into.width === 1, 'all four programs are handed to the warm-up, whatever the hour, each against the kind of picture it draws into; those are a pixel until a lamp burns');
  lamps.show.count = 0;
  const calls: string[] = [];
  const r = { autoClear: false, setRenderTarget: (t: Any) => calls.push(t?.texture?.name ?? 'none'), render: (o: Any) => calls.push(o.children.length > 0 ? o.children.filter((c: Any) => c.visible).map((c: Any) => c.name).join('+') : o.name), getClearColor: (c: Any) => c, getClearAlpha: () => 0.25, setClearColor: (_c: Any, a: number) => calls.push(`clear ${a}`) };
  ok(pass.enabled(ctx) === false && pass.reason(ctx) === 'no lamp burns in reach', 'by day, with no lamp burning, it does not run');
  lamps.show.count = 3;
  ok(pass.enabled(ctx) === true, 'and runs as soon as one burns');
  const input = { width: 3839, height: 1601, texture: { name: 'picture' } };
  const drawOnce = (): string => { calls.length = 0; pass.render({ ...ctx, renderer: r }, input, null); return calls.join(' > '); };
  ok(drawOnce() === 'clear 0 > fx.gpu.lamps.depths > fx.gpu.lamps.depths > fx.gpu.lamps.near > fx.gpu.lamps.glow > clear 0.25 > picture > fx.gpu.lamps.lay+fx.gpu.lamps.light' && r.autoClear === false, 'three calls of the card: how near and far, the glow, and the two that go onto the picture together; what it set it sets back');
  ok(pass.pictures.light.width === 960 && pass.pictures.light.height === 401 && pass.squares.instanceCount === 3 && pass.rows.updateRanges[0].count === 3 * LAMP_ROW, 'a quarter of the picture each way, a square a lamp and no row more handed over than there are lamps');
  LAMP_TUNE.glow = 0;
  ok(drawOnce() === 'picture > fx.gpu.lamps.light' && pass.enabled(ctx), 'with the glow at nought only the lamps are drawn');
  LAMP_TUNE.lamp = 0;
  ok(pass.enabled(ctx) === false, 'and with both at nought nothing');
  LAMP_TUNE.glow = LAMP_TUNE.lamp = 1;
  lamps.show.glows = 0;
  ok(drawOnce() === 'picture > fx.gpu.lamps.light' && pass.enabled(ctx), 'by day, with nothing but blinking lights and rooms\' lamps in reach, no air is worked');
  lamps.show.glows = 3;
  CLOUD_DRAW.drew = true;
  CLOUD_FEED.bands = [800, 1400];
  camera.position.y = 700;
  pass.prepare(ctx);
  const under = u.how.y;
  camera.position.y = 1500;
  pass.prepare(ctx);
  ok(under === 0 && u.how.y === 1, "the clouds stand before the lamps only for an eye over the lowest one's foot");
  CLOUD_FEED.bands = null;
  // A world whose haze throws light another way than the last one's, evenly to all sides among them.
  const told = [0.7, 0, 0.8, 1, 0.8].map((g) => {
    const air = lamps.air!.slice();
    air[F.mieG] = g;
    pass.follow(air);
    return `${pass.air.g} ${(u.haze.w / lampAirTable(pass.air.g)[LAMP_AIR_TABLE.width - 1]).toFixed(3)}`;
  });
  ok(told.join(', ') === '0.7 1.000, 0 1.000, 0.8 1.000, 0.8 1.000, 0.8 1.000', "the table is each world's own, however its haze throws light, and one that says nothing of use leaves the last");
}

{
  // The lamps' own glass.
  const { lampGlassPart, LAMP_GLASS_NUMBERS } = await import(at('core/gpu/gpuLampGlass.ts'));
  const { isLampGlass, markLampGlass } = await import(at('world/lamps/lampGlass.ts'));
  const post = new THREE.MeshStandardMaterial({ map: picture('wood') });
  const pane = new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveMap: picture('glow') });
  const rod = new THREE.MeshBasicMaterial({ map: picture('rod') });
  const other = new THREE.MeshBasicMaterial({ map: picture('sign') });
  markLampGlass([post, pane, rod]);
  ok(!isLampGlass(post) && isLampGlass(pane) && isLampGlass(rod) && !isLampGlass(other), "of a lamp's model the parts with light of their own are its glass, and nothing of any other model");
  const lib = textRenderer().library;
  const keyOf = (m: THREE.Material): string => Object.entries(m).filter(([k]) => k.startsWith('swg')).map(([k, v]) => `${k}:${String(v)}`).join();
  ok(keyOf(rod).includes('lamp') && keyOf(other) === '', "the mark stands among the material's own fields, where three's key reads it");
  for (const [m, name] of [[pane, 'lit glass'], [rod, 'glass no light falls on']] as const) {
    const node = lib.fromMaterial(m);
    lampGlassPart.apply(node, m);
    const s = stagesOf(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m), { material: node });
    ok(lampGlassPart.applies(m) && !lampGlassPart.applies(other) && !/undefined|NaN/.test(s.fragment), `${name} builds with its light by the hour`);
  }
  ok(LAMP_GLASS_NUMBERS.day < 0.5 && LAMP_GLASS_NUMBERS.lit > 1, 'dark by day and past white by night');
}

{
  // The flames drawn: the game's own player (`particles.ts`) over effects of our making, a flame that adds and a smoke that covers, and a candle's
  // flame with the flat star laid over it. What shines is asked each frame of the same law, with the same number, as the record's row.
  const { ParticleEffects } = await import(at('world/particles.ts'));
  const { BURNS, burnAsk, burnIn, placeSeed } = await import(at('world/lightFlicker.ts'));
  const { CANDLE_FLAME_TUNE } = await import(at('world/particleDraw.ts'));
  const { Lamps } = await import(at('world/lamps/lamps.ts'));
  const { lampOf } = await import(at('world/lamps/lampEffects.ts'));
  const curve = (v: number): Any => ({ interp: 0, sample: 1, points: [[0, v, 0, 0], [1, v, 0, 0]] });
  const still = curve(0);
  const timing = { startDelay: [0, 0], loopDelay: [0, 0], loopCount: [-1, -1] };
  const quad = (name: string, blend: string): Any => ({
    version: 12, timing, translationX: still, translationY: still, translationZ: still, rotationX: still, rotationY: still, rotationZ: still, distance: still, shapeSize: still, spread: still, rate: curve(8), speed: still, inheritVelocity: still, clusterCount: still, clusterRadius: still, lifeTime: curve(10000), weight: still,
    name, direction: 'directional', generation: 'rate', shape: 'circle', loopImmediately: true, emitterLife: [4, 4], maxParticles: 1, oneShot: false, oneShotCount: [1, 1], randomInitialRotation: false, orientation: 'camera', visible: true, particleType: 'quad', sound: '', localSpace: true, groundCollision: false, killOnCollision: false, collisionHeight: 0,
    forwardKeep: [1, 1], upKeep: [1, 1], windResistance: 1, lod: [-1, -1], flocking: 'none', timeOfDayColor: 0, snapToTerrain: false, alignToTerrain: false, snapHeight: 0, firstImmediately: true,
    particle: { type: 'quad', name, randomRotationDirection: false, color: { interp: 0, sample: 0, points: [[0, 0.5, 0.25, 0.125], [1, 0.5, 0.25, 0.125]] }, alpha: curve(1), speedScale: curve(1), relativeRotation: null, attachments: [], quad: { rotation: still, length: curve(0.1), width: curve(0.1), texture: { shader: '', frameCount: 1, frameStart: 0, frameEnd: 0, frameUVSize: 1, framesPerColumn: 1, framesPerSecond: -1, visible: true, file: `particles/${name}.png`, blend }, linked: false } },
  });
  const effect = (...emitters: Any[]): Any => ({ version: 1, timing, initialPlaybackRate: 1, initialPlaybackRateTime: 0, playbackRate: 1, scale: 1, groups: [{ timing, emitters }] });
  const files: Record<string, Any> = {
    'fx_pt_campfire_s01.json': effect(quad('fire', 'add'), quad('smoke', 'alpha')),
    'fx_pt_candle_flame.json': effect(quad('fire', 'add'), quad('pt_star_glow_dds', 'add')),
    'fx_pt_sparks.json': effect(quad('fire', 'add')),
  };
  // As its file has it: up over the first fifth of ten thousand seconds.
  files['fx_pt_candle_flame.json'].groups[0].emitters[0].particle.alpha = { interp: 0, sample: 1, points: [[0, 0, 0, 0], [0.2, 1, 0, 0], [0.8, 1, 0, 0], [1, 0, 0, 0]] };
  let whole = 0;
  const wasFetch = globalThis.fetch;
  (globalThis as Any).fetch = async (url: string) => ({ ok: true, status: 200, json: async () => structuredClone(files[String(url).split('/').pop()!]) });
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(3, 2, 9);
  camera.updateMatrixWorld();
  /** What each picture's quad is coloured, red alone, at a number of moments of the clock; and which pictures are drawn at all. */
  const play = async (file: string, foot: [number, number, number], times: number[], burns?: number): Promise<Record<string, number[]>> => {
    const fx = new ParticleEffects(new THREE.Scene(), 'base/');
    for (const n of ['fire', 'smoke', 'pt_star_glow_dds']) fx.textures.set(`particles/${n}.png`, new THREE.Texture());
    const h = fx.place(file, new THREE.Matrix4().makeTranslation(...foot), false);
    if (burns) h.burns = burns;
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    const out: Record<string, number[]> = {};
    for (const t of times) {
      fx.seconds = t;
      fx.update(1 / 60, camera, null);
      for (const [key, b] of fx.batches as Map<string, Any>) if (b.mesh.visible) (out[/particles\/(\w+)/.exec(key)![1]] ??= []).push(b.colors[0]);
      whole = (fx.batches as Map<string, Any>).values().next().value.colors[3];
    }
    fx.dispose?.();
    return out;
  };
  const times = [10.3, 11.7, 12.9, 14.2, 17.6, 21.4];
  const foot: [number, number, number] = [2.5, 1.5, 0.5];
  const law = (kind: number, much = 1): number[] => times.map((t) => {
    const a = Object.assign(burnAsk(), { kind, seed: placeSeed(...foot), t, much });
    burnIn(a);
    return a.light;
  });
  const near = (a: number[] | undefined, b: number[]): boolean => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-5);
  const fire = await play('fx_pt_campfire_s01.json', foot, times);
  ok(near(fire.fire, law(BURNS.fire).map((l) => 0.5 * l)) && near(fire.smoke, times.map(() => 0.5)), `a campfire's flames waver by its law (${fire.fire.map((v) => (v / 0.5).toFixed(2)).join(', ')} of themselves) and its smoke does not`);
  // The record's row of the same fire at the same moments: the same light, over what the hour takes of it.
  const l = new Lamps();
  l.put({}, lampOf('fx_pt_campfire_s01')!, ...foot, 0.2, false, false);
  Object.assign(l, { sine: -0.5, dt: 1 / 60, air: worldRecord('naboo') });
  l.show.eye.set([3, 2, 9]);
  const rowOf = times.map((t) => { l.seconds = t; l.step(); return l.show.data[7]; });
  ok(near(rowOf, law(BURNS.fire).map((v) => v * rowOf[0] / law(BURNS.fire)[0])), 'and the light it sends into the air wavers with them, by the same numbers');
  const torch = await play('fx_pt_campfire_s01.json', foot, times, BURNS.torch);
  ok(near(torch.fire, law(BURNS.torch).map((v) => 0.5 * v)), 'on a pole it burns as a torch, since the thing that carries it says so');
  const candle = await play('fx_pt_candle_flame.json', foot, times);
  ok(!candle.pt_star_glow_dds && near(candle.fire, law(BURNS.small).map((v) => 0.5 * CANDLE_FLAME_TUNE.light * v)), `a candle's flat star is not made, and its flame is ${CANDLE_FLAME_TUNE.light} times as bright as its file says`);
  ok(whole === 1, 'and burns whole from the start, where its file has it come up over half an hour');
  LAMP_TUNE.flames = 0;
  ok(near((await play('fx_pt_campfire_s01.json', foot, times)).fire, times.map(() => 0.5)), 'at nought on the slider a flame is drawn as its file says');
  LAMP_TUNE.flames = 1;
  ok(near((await play('fx_pt_sparks.json', foot, times)).fire, times.map(() => 0.5)), 'and whatever is no fire is drawn as it always was');
  globalThis.fetch = wasFetch;
}

{
  const dials = LAMP_DIALS.groups.flatMap((g: Any) => g.dials);
  const keys = Object.keys(LAMP_RANGE);
  ok(dials.length === keys.length && keys.every((k) => dials.some((d: Any) => d.key === `tune.${k}`)) && dials.every((d: Any) => d.min < d.max && d.label && d.note), `${dials.length} sliders, one for each of the lamps' numbers`);
  for (const d of dials as Any[]) {
    const was = d.get();
    d.set(d.max);
    const up = d.get();
    d.set(was);
    assert.ok(up === d.max && d.get() === was, d.key);
  }
  ok(tuneLamps({ glow: 99, nothing: 1 }).length === 2 && LAMP_TUNE.glow === LAMP_RANGE.glow[1], 'each moves its number and goes back, a number past its range is held to it, and one that is none of theirs is refused in words');
  LAMP_TUNE.glow = 1;
}

console.log(`\nlampGlow: ${checks} checks passed`);
