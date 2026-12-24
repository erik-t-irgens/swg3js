// The far ground's field held to its own promises (the horizon pass's first wave, its review round): a decode worker that
// fails to load, dies, sends what does not read, says the bake did not decode, or says nothing at all answers the load
// with the far tiles and words, never a wait for good; once the rings stand, a detail window that fails is a note and
// the state stays; a load let go while it fetches or decodes stops there, makes no worker after and binds nothing; the
// heights' normals read at their own step's mips (a 16 m bake one less); the camera's frustum is three's own planes to
// the bit, written out; the horizon fade's sky is carried into the program's output space; and the debug menu's reach is
// the console's (held to 500 to 32,000 m, the measurement told).
//
// Run: node tools/swg/tests/horizonField.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HorizonField, MEANS_CARD_MOST, MEANS_STRIDE, RingSession, copyDome, meansVerdict, type FieldFetch, type FieldGround, type DomeUniforms } from '../../../src/world/horizon/horizonField.ts';
import { layerMeans } from '../../../src/world/horizon/horizonDecode.ts';
import { HORIZON_FORMAT, HORIZON_SECTIONS, planBake } from '../../../src/world/horizon/horizonFile.ts';
import { HORIZON_TUNE, HoleGrid, cameraFrustum } from '../../../src/world/horizon/horizonMath.ts';
import { testCamera, testHole, testPyramid } from './horizonFixtures.ts';
import { HORIZON_DIALS, REACH_RANGE } from '../../../src/world/horizon/horizonDials.ts';
import { RING_TEXT, ringMipOffset } from '../../../src/world/horizon/horizonRings.ts';
import { GENERATOR_REVISION } from '../../../src/swg/terrain/generator.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- a fake worker, told what to do
type Mode = 'error' | 'messageerror' | 'silent' | 'refuse' | 'decode';
let mode: Mode = 'decode';
let made = 0;
let last: FakeWorker | null = null;
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string; preventDefault(): void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  constructor() {
    made++;
    last = this;
  }
  postMessage(m: { type: string; id: number; header?: ReturnType<typeof header> }): void {
    if (m.type !== 'decode') return;
    setTimeout(() => {
      if (this.terminated) return;
      if (mode === 'error') this.onerror?.({ message: 'it would not load', preventDefault() {} });
      else if (mode === 'messageerror') this.onmessageerror?.();
      else if (mode === 'refuse') this.onmessage?.({ data: { type: 'error', id: 1, message: 'a section would not inflate' } });
      else if (mode === 'decode') this.onmessage?.({ data: { type: 'decoded', id: 1, d: decoded(m.header!) } });
    }, 5);
  }
  terminate(): void {
    this.terminated = true;
  }
}
(globalThis as unknown as { Worker: unknown }).Worker = FakeWorker;
// The field's decode on one thread, the one stand-in worker this suite models: with the bake's albedo shared out (the GPU
// port's pass 1, wave 8, cut 2) the field makes helper workers of their own, and `horizonEarly.test.ts` holds that decode,
// and the window and overlay answers after it, to the one thread's bytes.
HORIZON_TUNE.albedoThreads = 1;

const centre = { x: 0, z: 0 };
const header = (step16 = false) => {
  const p = planBake(step16 ? 512 : 256, centre, { margin: 64, farMargin: 256, ...(step16 ? { fineMost: 40 } : {}) });
  return {
    format: HORIZON_FORMAT,
    source: { generator: GENERATOR_REVISION, trn: { length: 1, sha1: 'x' }, inputs: 'y', centre, layers: { sha1: 'z', list: [] }, lifeDay: false, made: 'poles' },
    fine: { ...p.fine, lo: 0, q: 1 },
    ground: p.ground,
    colour: p.colour,
    coarse: { ...p.coarse, lo: 0, q: 1 },
    sections: HORIZON_SECTIONS.map((name) => ({ name, offset: 0, length: 1, size: 1 })),
  };
};
/** Heights the next decode hands the field, by raw place (nought where none is set): fine, then coarse. */
let fillHeights: { fine: (rx: number, rz: number) => number; coarse: (rx: number, rz: number) => number } | null = null;
const lattice = (L: { x0: number; z0: number; step: number; nx: number; nz: number }, f: ((rx: number, rz: number) => number) | undefined) => {
  const a = new Float32Array(L.nx * L.nz);
  if (f) for (let j = 0; j < L.nz; j++) for (let i = 0; i < L.nx; i++) a[j * L.nx + i] = f(L.x0 + i * L.step, L.z0 + j * L.step);
  return a;
};
const decoded = (h: ReturnType<typeof header>) => ({
  fine: lattice(h.fine, fillHeights?.fine),
  coarse: lattice(h.coarse, fillHeights?.coarse),
  fineNormal: new Uint8Array(h.fine.nx * h.fine.nz * 2),
  albedo: new Uint8Array(h.colour.nx * h.colour.nz * 4),
  coarseAlbedo: new Uint8Array(h.coarse.nx * h.coarse.nz * 4),
  pyramid: { x0: 0, z0: 0, n: 1, levels: 1, lo: [new Float32Array(1)], hi: [new Float32Array(1)] },
  window: new Uint16Array(256 * 256 * 4),
  tint: new Uint8Array(130 * 130 * 4),
  place: { ox: 0, oz: 0, S: 256, ci0: 0, cj0: 0, T: 130 },
  ms: { inflate: 0, heights: 0, normals: 0, albedo: 0, pyramid: 0, detail: 0, memo: 0 },
});
const ground: FieldGround = {
  tiler: { rank: (f) => f, layer: (f, c) => (f + c) & 7, corners: [0, 1, 2, 3] },
  colour: new Uint8Array(4 * 4 * 4 * 2),
  size: 4,
  depth: 2,
  masks: new Uint8Array(4 * 4 * 3),
  ms: 4,
  reference: null,
};
const session = new RingSession(null);
const standIn = session.uniforms.uHorizonHeights.value;
const fetchOf = (h: ReturnType<typeof header>, hold?: Promise<void>): FieldFetch => ({
  json: async () => {
    if (hold) await hold;
    return h;
  },
  bytes: async () => new Uint8Array(8),
});
const loadWith = async (m: Mode, h = header(), waitMs = 60000) => {
  mode = m;
  const f = new HorizonField('test', centre, { x: 0, z: 0 });
  f.decodeWaitMs = waitMs;
  const t0 = performance.now();
  const done = await f.load(fetchOf(h), ground, session, null, { x: 0, z: 0 });
  return { f, done, ms: performance.now() - t0 };
};

// ---------------------------------------------------------------- the worker's failures answer the load
{
  const a = await loadWith('error');
  ok(!a.done && a.f.state.state === 'refused' && /failed/.test((a.f.state as { why: string }).why) && last!.terminated, `a worker that fails to load answers the load at once with the far tiles, in words (${(a.f.state as { why: string }).why})`);
  const b = await loadWith('messageerror');
  ok(!b.done && b.f.state.state === 'refused' && /does not read/.test((b.f.state as { why: string }).why), 'one that sends what does not read, the same');
  const c = await loadWith('refuse');
  ok(!c.done && c.f.state.state === 'refused' && /did not decode/.test((c.f.state as { why: string }).why), "one that says the bake did not decode, the same");
  const d = await loadWith('silent', header(), 60);
  ok(!d.done && d.f.state.state === 'refused' && /said nothing/.test((d.f.state as { why: string }).why) && d.ms < 2000 && last!.terminated, `one that says nothing is given up after its bound and let go (${d.ms.toFixed(0)} ms at a bound of 60)`);
  ok(session.uniforms.uHorizonHeights.value === standIn, "and none of them binds anything: the session's stand-ins stand");
}

// ---------------------------------------------------------------- once ready: a composition window's failure is a note
{
  const r = await loadWith('decode');
  ok(r.done && r.f.state.state === 'ready' && session.uniforms.uHorizonHeights.value !== standIn, 'a worker that decodes readies the rings and binds its textures');
  last!.onmessage?.({ data: { type: 'error', id: 2, message: 'out of memory' } });
  ok(r.f.state.state === 'ready' && /composition window/.test(r.f.note ?? ''), `a composition window that fails afterwards leaves the rings ready, a note (${r.f.note})`);
  last!.onerror?.({ message: 'gone', preventDefault() {} });
  ok(r.f.state.state === 'ready' && /stays as it is/.test(r.f.note ?? ''), 'and the worker dying afterwards the same');
  r.f.dispose(session);
  ok(session.uniforms.uHorizonHeights.value !== r.f.heights, "let go, the session's stand-ins go back");
}

// ---------------------------------------------------------------- a load let go on its way
{
  mode = 'decode';
  const before = made;
  const shown = session.uniforms.uHorizonHeights.value;
  let open!: () => void;
  const hold = new Promise<void>((r) => (open = r));
  const f = new HorizonField('test', centre, { x: 0, z: 0 });
  const p = f.load(fetchOf(header(), hold), ground, session, null, { x: 0, z: 0 });
  f.dispose(session);
  open();
  const done = await p;
  await wait(20);
  ok(!done && made === before && session.uniforms.uHorizonHeights.value === shown, 'a load let go while it fetches stops there: no worker made, nothing bound');
  // Let go while it decodes, the worker then answering anyway: answered at once, and the late answer binds nothing.
  const g = new HorizonField('test', centre, { x: 0, z: 0 });
  const t0 = performance.now();
  const q = g.load(fetchOf(header()), ground, session, null, { x: 0, z: 0 });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  g.dispose(session);
  const qd = await q;
  await wait(20);
  ok(made === before + 1 && !qd && performance.now() - t0 < 1000 && session.uniforms.uHorizonHeights.value === shown && g.state.state !== 'ready','one let go while it decodes answers at once (whatever awaits it is not held) and binds nothing, its worker answering or not');
}

// ---------------------------------------------------------------- the normals' mips by the bake's own steps
{
  const r = await loadWith('decode', header(true));
  const h = r.f.header!;
  const u = session.uniforms;
  ok(h.fine.step === 16 && u.uHorizonFine.value.w === 1 && u.uHorizonCoarse.value.w === 3, `a 16 m bake binds its fine normals a mip down and its coarse three (${u.uHorizonFine.value.w}, ${u.uHorizonCoarse.value.w})`);
  r.f.dispose(session);
  const s = await loadWith('decode');
  ok(s.f.header!.fine.step === 8 && u.uHorizonFine.value.w === 0 && u.uHorizonCoarse.value.w === 3 && ringMipOffset(64) === 3, 'an 8 m bake none and three');
  s.f.dispose(session);
  const v = RING_TEXT.VERTEX_PARS;
  ok(v.includes('max( lod - uHorizonFine.w, 0.0 )') && v.includes('max( lod - uHorizonCoarse.w, 0.0 )') && !/lod - 3\.0/.test(v), 'and the vertex normal reads each lattice at the level less its own mips');
}

// ---------------------------------------------------------------- the eye over the bake, through the field's own frame (W5)
// h5's review round: what the frame's `eyeGround` writes (§1b Q10's height reach), read off the real `update`: the eye's
// height over the fine lattice's bilinear inside its extent, the coarse past it, nought below the ground and past both;
// the bake's farthest coarse corner from the eye; and the grown reach that follows both. The coarse stands 100 m over the
// fine here, so a lattice read for the other shows.
{
  const p = planBake(4000, centre, { margin: 64, farMargin: 4000 });
  const h = { ...header(), fine: { ...p.fine, lo: 0, q: 1 }, ground: p.ground, colour: p.colour, coarse: { ...p.coarse, lo: 0, q: 1 } };
  const fineAt = (rx: number, rz: number) => 40 + 0.01 * rx - 0.02 * rz;
  const coarseAt = (rx: number, rz: number) => 140 + 0.01 * rx - 0.02 * rz;
  fillHeights = { fine: fineAt, coarse: coarseAt };
  const r = await loadWith('decode', h);
  fillHeights = null;
  const f = r.f;
  f.pyramid = testPyramid(24000, { x: 0, z: 0 });
  const hole = new HoleGrid();
  const held = { reach: HORIZON_TUNE.reach, heightReach: HORIZON_TUNE.heightReach };
  HORIZON_TUNE.reach = 2000;
  HORIZON_TUNE.heightReach = 4;
  const C = h.coarse;
  const corners = (rx: number, rz: number) => {
    let m = 0;
    for (const x of [C.x0, C.x0 + (C.nx - 1) * C.step]) for (const z of [C.z0, C.z0 + (C.nz - 1) * C.step]) m = Math.max(m, Math.hypot(rx - x, rz - z));
    return m;
  };
  const at = (gx: number, y: number, gz: number) => {
    const cam = testCamera();
    cam.position.set(gx, y, gz);
    cam.updateMatrixWorld();
    const pcx = Math.floor(gx / 64);
    const pcz = Math.floor(gz / 64);
    testHole(hole, pcx, pcz, 6);
    f.rules.fogDensity = 0;
    f.update(session, cam, cam.position, 6, pcx, pcz, hole, true);
    return { over: f.rules.eyeOver, most: f.rules.bakeMost, grown: f.rules.grown, cornerMost: corners(centre.x - gx, gz + centre.z) };
  };
  // The fine (raw -100, 200: ground 35 m), below it, the coarse alone (raw -3,000, -3,000: ground 170 m), past both.
  const a = at(100, 335, 200);
  const b = at(100, 25, 200);
  const c = at(3000, 670, -3000);
  const d = at(3000, 3170, -3000);
  const e = at(9000, 100, 9000);
  ok(Math.abs(a.over - 300) < 1e-3 && b.over === 0 && Math.abs(c.over - 500) < 1e-3 && Math.abs(d.over - 3000) < 1e-3 && e.over === 0, `the eye's height over the bake: the fine's ground inside its extent (${a.over.toFixed(2)} m), nought under the ground, the coarse's past it (${c.over.toFixed(2)} m), nought past both`);
  ok([a, b, c, d, e].every((q) => Math.abs(q.most - q.cornerMost) < 1e-6), `the bake's farthest coarse corner from the eye (${a.most.toFixed(0)} m from the fine's place, ${e.most.toFixed(0)} m from past both)`);
  ok(Math.abs(a.grown - 3200) < 1e-2 && b.grown === 2000 && Math.abs(c.grown - 4000) < 1e-2 && Math.abs(d.grown - d.most) < 1e-6 && d.most < 14000 && e.grown === 2000, `and the reach grows with them: 4 m a metre over the ground (${a.grown.toFixed(0)}, ${c.grown.toFixed(0)} m), none under it or past the bake, never past its farthest corner (${d.grown.toFixed(0)} m)`);

  // The pieces kept over frames, through the same frame: nothing walked and nothing sent while the choice holds, the
  // uniforms following the live eye all the same (the vertex stage moves the kept pieces to the level their distance wants).
  const sent = (session as unknown as { patchAttr: THREE.InstancedBufferAttribute }).patchAttr;
  const eyeAt = session.uniforms.uHorizonEye.value;
  const cam = testCamera();
  cam.position.set(100, 335, 200);
  testHole(hole, 1, 3, 6);
  /** One frame: whether it chose, whether it sent. */
  const frame = (): string => {
    cam.updateMatrixWorld();
    const n = session.choice.made;
    const v = sent.version;
    f.update(session, cam, cam.position, 6, 1, 3, hole, true);
    return `${session.choice.made - n} ${sent.version - v}`;
  };
  const steps: string[] = [frame(), frame()];
  cam.position.x = 102;
  cam.rotation.y = 0.03;
  steps.push(frame());
  const follows = eyeAt.x === 102 && f.ask.ex === 102 && f.eyeRaw[0] === centre.x - 102;
  cam.position.x = 104.5;
  steps.push(frame(), frame());
  const count = session.selector.patchCount;
  ok(count > 100 && steps.join(', ') === '1 1, 0 0, 0 0, 1 1, 0 0' && follows, `a frame that changes nothing chooses nothing and sends nothing, one a step and a look away keeps the same ${count} pieces with the eye's uniforms its own, and one past the slack chooses and sends once (chosen and sent by frame: ${steps.join(', ')})`);
  // The console's bench runs the walk into the very arrays the pieces are drawn from.
  f.benchSelect(session, hole, 3);
  const after = [frame(), frame()];
  hole.set(1, 3, false);
  after.push(frame(), frame());
  f.pyramid.moved++;
  after.push(frame(), frame());
  ok(after.join(', ') === '1 1, 0 0, 1 1, 0 0, 1 1, 0 0', `the console's bench, a chunk gone and a height edited are each followed by one new choice (${after.join(', ')})`);
  // Another session's arrays were never filled.
  const other = new RingSession(null);
  f.update(other, cam, cam.position, 6, 1, 3, hole, true);
  ok(other.choice.made === 1 && other.selector.patchCount === session.selector.patchCount, 'and a session of its own chooses for itself');
  Object.assign(HORIZON_TUNE, held);
  // The session outlives the world: once a world's far ground is let go, nothing of the session's holds its heights, and
  // the choice made over them is none for whatever comes next.
  const heights = f.pyramid;
  const reaches = (root: object, seen = new Set<object>()): boolean => {
    if (root === heights) return true;
    if (seen.has(root) || ArrayBuffer.isView(root)) return false;
    seen.add(root);
    return Object.values(root).some((v) => typeof v === 'object' && v !== null && reaches(v, seen));
  };
  const heldBefore = reaches(session);
  const numbers = { ...f.ask };
  f.dispose(session);
  ok(heldBefore && !reaches(session) && !session.choice.holds(cam, numbers, heights, hole), "the world let go, its kept choice goes too: the session holds none of its heights");
}

// ---------------------------------------------------------------- the frustum, three's planes written out
{
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 30000);
  const m = new THREE.Matrix4();
  const ours = new THREE.Frustum();
  const theirs = new THREE.Frustum();
  let off = 0;
  let seed = 9;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let s = 0; s < 400; s++) {
    const reversed = s % 2 === 0;
    Object.defineProperty(cam, 'reversedDepth', { value: reversed, configurable: true });
    cam.fov = 30 + 60 * rnd();
    cam.far = 2000 + 30000 * rnd();
    cam.updateProjectionMatrix();
    cam.position.set((rnd() - 0.5) * 9000, rnd() * 2500, (rnd() - 0.5) * 9000);
    cam.rotation.set((rnd() - 0.5) * 2.5, rnd() * 6.3, (rnd() - 0.5) * 0.4, 'YXZ');
    cam.updateMatrixWorld();
    cameraFrustum(cam, m, ours);
    theirs.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGLCoordinateSystem, reversed);
    for (let k = 0; k < 6; k++) {
      const a = ours.planes[k];
      const b = theirs.planes[k];
      if (!Object.is(a.normal.x, b.normal.x) || !Object.is(a.normal.y, b.normal.y) || !Object.is(a.normal.z, b.normal.z) || !Object.is(a.constant, b.constant)) off++;
    }
  }
  ok(off === 0, `the camera's frustum is three's own six planes to the bit on 400 cameras, reversed depth and not (${off} off)`);
}

// ---------------------------------------------------------------- the horizon fade in the program's output space
{
  const top = RING_TEXT.FRAGMENT_TOP;
  const fade = RING_TEXT.FRAGMENT_FADE;
  const pars = RING_TEXT.FRAGMENT_PARS;
  const raw = (t: string) => (t.match(/ringSky\(/g) ?? []).length - (t.match(/ringOut\( ringSky\(/g) ?? []).length;
  ok(raw(top) === 0 && raw(fade) === 0 && /ringOut\( ringSky\(/.test(top) && /ringOut\( ringSky\(/.test(fade), "the fade's sky (and the fog's cheap path's) goes through ringOut before it is mixed in");
  ok(/vec3 gTo = ringOut\( uHorizonFog \);/.test(fade) && /gTo = fogColor;/.test(fade), "the dome's own fog colour too, three's fogColor as three's fog mixes it");
  const body = pars.slice(pars.indexOf('vec3 ringOut('), pars.indexOf('}', pars.indexOf('vec3 ringOut(')) + 1);
  ok(/#ifdef TONE_MAPPING\s+c = toneMapping\( c \);\s+#endif\s+return linearToOutputTexel\( vec4\( c, 1\.0 \) \)\.rgb;/.test(body), "ringOut is the program's own tone mapping (where three defines one) and its own output encoding, as the dome's pixels take them");
}

// ---------------------------------------------------------------- the dome copied into one vector's fields
{
  const dome = {
    uGradient: { value: null },
    uGradient2: { value: null },
    uGradientMix: { value: 0.375 },
    uTime: { value: 0.625 },
    uHasGradient: { value: 1 },
    uHasGradient2: { value: 0 },
    uClear: { value: new THREE.Color(0.25, 0.5, 0.75) },
    uHorizonFog: { value: new THREE.Color(0.5, 0.5, 0.5) },
  } as unknown as DomeUniforms;
  const vec = session.uniforms.uRingDome.value;
  copyDome(session.uniforms, dome);
  ok(vec === session.uniforms.uRingDome.value && vec.x === 0.625 && vec.y === 1 && vec.z === 0 && vec.w === 0.375 && session.uniforms.uClear.value.b === 0.75, "the dome's four numbers go into the one vector the snippet reads under their names");
  ok(['uTime', 'uHasGradient', 'uHasGradient2', 'uGradientMix'].every((n) => new RegExp(`#define ${n} uRingDome\\.[xyzw]`).test(RING_TEXT.FRAGMENT_PARS) && new RegExp(`#undef ${n}`).test(RING_TEXT.FRAGMENT_PARS)), 'each under its own name, round ringSky alone');
}

// ---------------------------------------------------------------- the reach slider is the console's
{
  // (The fifth wave: the far plane and the sky follow the reach a frame, so no slider tells anything; each is held.)
  const dial = HORIZON_DIALS.groups.flatMap((g) => g.dials).find((d) => d.key === 'tune.reach') as { set(v: number): void } | undefined;
  const was = HORIZON_TUNE.reach;
  dial!.set(99999);
  ok(HORIZON_TUNE.reach === REACH_RANGE[1], `the Reach slider is held to the console's top (${HORIZON_TUNE.reach} m)`);
  dial!.set(10);
  ok(HORIZON_TUNE.reach === REACH_RANGE[0], 'and its bottom');
  const dials = HORIZON_DIALS.groups.flatMap((g) => g.dials) as { key: string; set(v: number): void }[];
  const held = { farMargin: HORIZON_TUNE.farMargin, skyMargin: HORIZON_TUNE.skyMargin, farStep: HORIZON_TUNE.farStep, heightReach: HORIZON_TUNE.heightReach };
  dials.find((d) => d.key === 'tune.farMargin')!.set(1);
  dials.find((d) => d.key === 'tune.skyMargin')!.set(0.5);
  dials.find((d) => d.key === 'tune.farStep')!.set(0);
  dials.find((d) => d.key === 'tune.heightReach')!.set(-3);
  ok(HORIZON_TUNE.farMargin >= 1.65 && HORIZON_TUNE.skyMargin > 1 && HORIZON_TUNE.farStep >= 1 && HORIZON_TUNE.heightReach === 0, 'the far plane held past the dome, the sky past the reach, a step of a metre at least, no growth under nought (W5)');
  Object.assign(HORIZON_TUNE, held);
  HORIZON_TUNE.reach = was;
  HORIZON_TUNE.fogCheap = 0.996;
}

// ---------------------------------------------------------------- the self test's means, anchored to the card
// The self test's verdict (the third wave's review round: held only against `layerMeans` at another stride, a fault inside
// `layerMeans` moved both and still read 'within'). Here the card's top mip is each layer's exact mean, worked out from
// the bytes as the card does (each texel sRGB decoded, then averaged), and the means handed in stand where a fault puts them.
{
  const depth = 6;
  const size = 8;
  const bytes = new Uint8Array(size * size * 4 * depth);
  // Each texel's pair along x and along y alike, so every other texel's mean is the exact one: what is held is the card.
  for (let l = 0; l < depth; l++) for (let k = 0; k < size * size; k++) bytes.set([10 + 35 * l + ((k % 8) >> 1) * 18, 200 - 20 * l - (Math.floor(k / 8) >> 1) * 14, 40 + 25 * l, 255], (l * size * size + k) * 4);
  const dec = (b: number) => (b / 255 <= 0.04045 ? b / 255 / 12.92 : ((b / 255 + 0.055) / 1.055) ** 2.4);
  const card = new Float32Array(depth * 4);
  for (let l = 0; l < depth; l++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let k = 0; k < size * size; k++) s += dec(bytes[(l * size * size + k) * 4 + c]);
    card[l * 4 + c] = s / (size * size);
  }
  const exact = layerMeans(bytes, size, depth, 1);
  const every2 = layerMeans(bytes, size, depth, MEANS_STRIDE);
  const good = meansVerdict(card, every2, exact, depth);
  ok(good.within && good.exactWorst === 0 && good.worstLevels === 0, `the means as layerMeans works them out stand on the card's own (exact ${good.exactWorst}, every other texel ${good.worstLevels}, stride ${good.strideWorst})`);
  // A layerMeans that averaged the bytes before decoding them: both strides off the card alike, which the old rule passed.
  const naive = (stride: number) => {
    const out = new Float32Array(256 * 3);
    for (let l = 0; l < depth; l++) for (let c = 0; c < 3; c++) {
      let s = 0;
      let n = 0;
      for (let y = 0; y < size; y += stride) for (let x = 0; x < size; x += stride) {
        s += bytes[(l * size * size + y * size + x) * 4 + c];
        n++;
      }
      out[l * 3 + c] = dec(s / n);
    }
    return out;
  };
  const bad = meansVerdict(card, naive(MEANS_STRIDE), naive(1), depth);
  ok(!bad.within && bad.exactWorst > MEANS_CARD_MOST && bad.strideWorst <= 1, `means averaged before they are decoded fail, anchored to the card (${bad.exactWorst} levels off it, the two strides ${bad.strideWorst} apart, as the old rule read them)`);
  // A wrong channel (a layer's red read as its green): off the card, both strides alike.
  const swap = (m: Float32Array) => {
    const out = m.slice();
    for (let l = 0; l < depth; l++) [out[l * 3], out[l * 3 + 1]] = [m[l * 3 + 1], m[l * 3]];
    return out;
  };
  ok(!meansVerdict(card, swap(every2), swap(exact), depth).within, 'so do means read off the wrong channel');
  // The card's own rounding: a layer three levels off the exact mean passes, named; four does not.
  const lift = (levels: number) => {
    const k = card.slice();
    const enc = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
    k[2 * 4] = dec(Math.round(enc(card[2 * 4]) * 255) + levels);
    return k;
  };
  const three = meansVerdict(lift(3), every2, exact, depth);
  ok(three.within && three.overTwo.join() === '2', `a card three levels off one layer (its rounding) passes, the layer named (${three.overTwo.join()})`);
  ok(!meansVerdict(lift(4), every2, exact, depth).within, 'four levels off does not');
}

console.log(`\nhorizonField: ${checks} checks passed`);
