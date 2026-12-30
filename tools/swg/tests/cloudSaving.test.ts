// What the sky leaves undone (`src/sky/clouds/cloudSaving.ts`, `cloudMarch.ts`' `render`, `cloudResolve.ts`' twin, `airTables.ts`), the
// game's own code over a stand-in for the card (`cloudSizeRig.ts`):
//   1. the record and its console's word: the two the owner kept on as shipped, what each word may be, and what is refused said;
//   2. when a room counts as shut: off, on at once, on after a while, a door back in view, a journey;
//   3. the pass on a shut frame: nothing marched, filled in, laid on or moved, no cloud told of, the map, the baked light and the shadow
//      still made, the give-way sampling nothing; the first frame back begins the history again; a glance away changes nothing;
//   4. the haze's grid: not filled on such a frame, but filled where it stands at another factor than the frame's or was made again;
//   5. a sky of high cloud alone: one frame drawn whole, then neither march nor fill-in, and what is laid on and moved the same to the
//      bit as drawing them every frame; laid again at another size, and a layer that comes back begins the history again;
//   6. the filling-in's twin for an eye under every cloud: the plain one to the bit wherever a ray climbs to a cloud, "no cloud, ending
//      there" everywhere else; drawn only with its switch on and the eye under the lowest cloud;
//   7. the plain movement of high clouds: only with its switch on, and only up to its pace;
//   8. the page's size: asked when the chain is sized and never in a frame.
// Each way it could fail is planted, and the same check shown failing.
//
// Run: node tools/swg/tests/cloudSaving.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { worldRecord } from '../../../src/sky/air/airParams.ts';
import { CLOUD_BAND_FLOATS, CLOUD_STACK_FLOATS, STACK_DENSITY, newCloudLayer, newStackFrame, packBands, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { DYN_END, DYN_IN, DYN_STATE, DYN_TUNE, dynReset, tuneDyn } from '../../../src/sky/clouds/cloudDyn.ts';
import { CLOUD_REUSE_STATS, CLOUD_RU, DIST_UNIT } from '../../../src/sky/clouds/cloudResolve.ts';
import { SAVING, SHUT, savingReport, setSaving, shutStep } from '../../../src/sky/clouds/cloudSaving.ts';
import { CLOUD_DRAW, CLOUD_FEED } from '../../../src/sky/clouds/cloudTune.ts';
import * as MARCH from '../../../src/sky/clouds/cloudMarch.ts';
import { withFault } from './atBase.ts';
import { Rig } from './cloudSizeRig.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const MARCH_FILE = 'src/sky/clouds/cloudMarch.ts';
const SHIPPED = { ...SAVING };
const shipped = (): void => {
  Object.assign(SAVING, SHIPPED);
  SHUT.none = SHUT.held = SHUT.now = false;
  SHUT.gone = 0;
  SHUT.dt = 1 / 60;
};
const names = (rig: Rig): string => rig.drew.map((x) => x.split(' ')[0].replace('fx.gpu.clouds.', '')).join(',');

// ------------------------------------------------------------------------------------------------ 1. the record
{
  ok(SAVING.rooms === 1 && SAVING.ground === 1 && SAVING.high === 0 && !SHUT.now, 'the two the owner saw no change from start on, the third off');
  setSaving({ rooms: 0, ground: 0 });
  const said = setSaving({ rooms: 1, ground: true, high: 'x', linger: 99, slow: 20, lamps: 1 });
  ok(SAVING.rooms === 1 && SAVING.ground === 1 && SAVING.high === 0 && SAVING.linger === 30 && SAVING.slow === 20, 'the console sets what it knows');
  ok(said.length === 3 && /high: x is not a number/.test(said.join()) && /linger: held to 30/.test(said.join()) && /no word 'lamps'/.test(said.join()), `and says what it did not take (${said.join('; ')})`);
  const rep = savingReport() as Any;
  ok(/^on/.test(rep.rooms) && /^on/.test(rep.ground) && rep.high === 'off' && rep.now.leftOut === false, 'and how all of it stands');
  shipped();
  ok(setSaving({}).length === 0 && SAVING.slow === SHIPPED.slow, 'nothing asked, nothing moved');
}

// ------------------------------------------------------------------------------------------------ 2. when a room counts as shut
{
  /** A walk of frames, a letter each (d: a way out in view, r: none, j: none while a journey is on): which were left out. */
  const walk = (letters: string): string => {
    let out = '';
    for (const c of letters) {
      SHUT.none = c !== 'd';
      SHUT.held = c === 'j';
      SHUT.dt = 1 / 60;
      shutStep();
      out += SHUT.now ? 'x' : '.';
    }
    return out;
  };
  shipped();
  setSaving({ rooms: 0 });
  ok(!walk('r'.repeat(200)).includes('x'), 'off: a room with no way out in view is drawn as ever');
  setSaving({ rooms: 1 });
  walk('d');
  ok(walk('r'.repeat(200)).indexOf('x') === Math.round(SHIPPED.linger * 60), `as shipped it is left out after ${SHIPPED.linger} s with no way out in view`);
  walk('d');
  setSaving({ rooms: 1, linger: 0 });
  ok(walk('ddrrrdrr') === '..xxx.xx', 'on with no lingering: left out from the first frame no way out is in view to the last, and not the frame one is back');
  ok(walk('rrjjrr') === 'xx..xx', 'a journey or a loading screen leaves nothing out');
  setSaving({ linger: 0.5 });
  walk('d');
  const long = walk('r'.repeat(40));
  ok(long.indexOf('x') === 30 && !long.slice(30).includes('.'), `lingering half a second at sixty frames: left out from frame ${long.indexOf('x') + 1} on`);
  ok(!walk(`d${'r'.repeat(29)}d${'r'.repeat(29)}`).includes('x'), 'a door back in view starts the count again: glances shorter than that change nothing');
  setSaving({ rooms: 0 });
  ok(walk('rrrr') === '....', 'and switched off, the very next frame is whole');
  shipped();
}

// ------------------------------------------------------------------------------------------------ 3. the pass on a shut frame
{
  const rig = await new Rig(MARCH, 61, 37).ready();
  const pass = rig.pass;
  const made = { map: 0, bake: 0, sun: 0 };
  (MARCH.CLOUD_FACE as Any).frame = () => void made.map++;
  const bake = pass.bakeStep;
  const sun = pass.sunStep;
  pass.bakeStep = function (...a: unknown[]) {
    made.bake++;
    return bake.apply(this, a);
  };
  pass.sunStep = function (...a: unknown[]) {
    made.sun++;
    return sun.apply(this, a);
  };
  rig.frame();
  ok(names(rig) === 'march,resolve,composite' && CLOUD_DRAW.drew && CLOUD_RU.ru.z === 0, `a frame with a way out in view: ${names(rig)}`);
  Object.assign(made, { map: 0, bake: 0, sun: 0 });
  const shut0 = MARCH.CLOUD_MARCH_STATS.shut;
  SHUT.now = true;
  const wrote = rig.frame();
  ok(!wrote && rig.drew.length === 0 && pass.enabled(rig.ctx) === true, 'a shut one: the pass is on, draws nothing and answers that the picture goes on as it came');
  ok(!CLOUD_DRAW.drew && !pass.drewLast && /saving\(\{ rooms \}\)/.test(String(pass.report().whyNot)) && MARCH.CLOUD_MARCH_STATS.shut === shut0 + 1, `the flare is told no cloud was drawn, and the console why (${pass.report().whyNot})`);
  const step = (): void => {
    rig.camera.rotateY(0.01);
    rig.camera.position.x += 0.1;
    rig.frame();
  };
  for (let i = 0; i < 5; i++) step();
  ok(made.map === 6 && made.bake === 6 && made.sun === 6, "the map, the clouds' baked light and their shadow are made on every one of them");
  SHUT.now = false;
  const before = rig.camera.matrixWorld.elements.slice();
  step();
  ok(names(rig) === 'march,resolve,composite' && CLOUD_RU.ru.z === 1 && CLOUD_DRAW.drew, 'the frame the door is back takes nothing from the history, and the clouds are drawn on that very frame');
  const p = CLOUD_RU.prevTurn.elements;
  ok(Math.abs(CLOUD_RU.dc.x - 0.1) < 1e-9 && [0, 1, 2, 4, 5, 6, 8, 9, 10].every((k, i) => Math.abs(p[i] - before[k]) < 1e-12), "and the clouds move on the screen by the camera's own last frame from that frame on, turning as it is");
  rig.frame();
  ok(CLOUD_RU.ru.z === 0, 'and the next gathers');
  // The give-way: no frame that draws no clouds says what they cost.
  const start = { ...DYN_TUNE };
  tuneDyn({ fps: 60 });
  DYN_TUNE.on = 1;
  dynReset(DYN_STATE);
  DYN_IN.held = false;
  DYN_IN.interval = 25.5;
  DYN_IN.main = 3.5;
  rig.dry = true;
  for (let i = 0; i < 400; i++) rig.frame();
  const fell = DYN_STATE.level;
  dynReset(DYN_STATE);
  SHUT.now = true;
  for (let i = 0; i < 400; i++) rig.frame();
  ok(fell > 0 && DYN_STATE.level === 0 && DYN_STATE.ivN === 0 && !DYN_STATE.timeCard, `under load the clouds give way (to rung ${fell}); the same frames in a shut room move no rung and sample nothing`);
  SHUT.now = false;
  DYN_IN.held = true;
  Object.assign(DYN_TUNE, start);
  dynReset(DYN_STATE);
  // The kinder rule end to end: a glance away and back, frame for frame what it is with the switch off; the plain one is not.
  const glance = (word: Record<string, number>): { drew: string; resets: number } => {
    shipped();
    setSaving(word);
    rig.frame();
    const r0 = CLOUD_REUSE_STATS.resets;
    let drew = '';
    for (let i = 0; i < 120; i++) {
      SHUT.none = i >= 20 && i < 90;
      SHUT.dt = 1 / 60;
      shutStep();
      rig.frame();
      drew += rig.drew.length === 0 ? 'x' : '.';
    }
    return { drew, resets: CLOUD_REUSE_STATS.resets - r0 };
  };
  const today = glance({ rooms: 0 });
  const kinder = glance({ rooms: 1 });
  const plain = glance({ rooms: 1, linger: 0 });
  ok(kinder.drew === today.drew && kinder.resets === today.resets && !today.drew.includes('x'), `a glance of 70 frames away from a door (${SHIPPED.linger} s linger): every frame drawn as with the switch off, no history begun again`);
  ok(plain.drew.indexOf('x') === 20 && plain.drew.lastIndexOf('x') === 89 && plain.resets === today.resets + 1, `(without the linger ${plain.drew.split('x').length - 1} frames are left out and the history begins once more)`);
  shipped();
  pass.bakeStep = bake;
  pass.sunStep = sun;
  (MARCH.CLOUD_FACE as Any).frame = undefined;
  rig.dispose();
}

// ------------------------------------------------------------------------------------------------ 4. the haze's grid
{
  const keep = AIR.tables;
  /** The haze's fillings over a walk of frames: shut or not, and the store's factor. */
  const fills = async (make: Any): Promise<string> => {
    const did: number[] = [];
    let n = 0;
    const r = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute: () => void n++, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve() };
    AIR.tables = null;
    const t = make(r as never, worldRecord('naboo') as never) as Any;
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    camera.updateMatrixWorld(true);
    // (The factor is the frame's own word, written by the tables from the light of the hour: held here by hand after they write it.)
    let store = 1.5;
    const write = t.writeFrame;
    t.writeFrame = function () {
      write.call(this);
      this.uStore.x = store;
    };
    const go = (shut: boolean): void => {
      SHUT.now = shut;
      const was = n;
      t.frame(camera);
      did.push(n - was);
    };
    go(false);
    go(false);
    go(true);
    go(true);
    store = 3.5;
    go(true);
    go(true);
    t.sizeHaze(t.hazeTier);
    go(true);
    go(true);
    go(false);
    SHUT.now = false;
    return did.join('');
  };
  ok((await fills(makeAirTables)) === '110010101', "the haze's grid is filled on every open frame, left on a shut one, and filled there once where the frame's factor is another than the one it was filled at, or it was made again");
  const Blind = (await withFault('src/sky/air/airTables.ts', 'const worked = !SHUT.now || this.hazeStore !== this.uStore.x;', 'const worked = !SHUT.now;')) as Any;
  ok((await fills(Blind.makeAirTables)) === '110000001', '(planted: the factor not asked after, the grid read back at a factor it was not filled at)');
  AIR.tables = keep;
}

// ------------------------------------------------------------------------------------------------ 5. a sky of high cloud alone
{
  const places: [number, number][] = [[0.02, 0.03], [0.5, 0.2], [0.43, 0.6], [0.3, 0.44], [0.97, 0.95], [0.7, 0.71]];
  /** A sky whose low deck goes and comes: what each frame drew, and what the composite and the motion read at places of the screen. */
  const walk = async (M: Any): Promise<{ drew: string[]; read: number[][]; begun: number[]; far: number }> => {
    const rig = await new Rig(M, 61, 37).ready();
    const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
    const f = newStackFrame();
    f.level = 2;
    f.groundY = 0;
    const stack = CLOUD_FEED.stack!;
    CLOUD_FEED.count = packStack(layers, f, stack);
    CLOUD_FEED.layers = layers;
    const density = stack[STACK_DENSITY];
    const cloud = rig.truth;
    const drew: string[] = [];
    const read: number[][] = [];
    const begun: number[] = [];
    let deck = true;
    let far = 0;
    const go = (n: number, turn: number): void => {
      for (let i = 0; i < n; i++) {
        stack[STACK_DENSITY] = deck ? density : 0;
        // (With no deck a ray meets nothing: "no cloud" at its own end, as the march answers.)
        rig.truth = deck ? cloud : (u, v) => [0, 0, 0, 1, rig.rayEnd(u, v) * DIST_UNIT, rig.rayEnd(u, v) * DIST_UNIT];
        rig.camera.rotateY(turn);
        rig.camera.position.x += turn * 40;
        rig.frame();
        drew.push(names(rig));
        begun.push(CLOUD_RU.ru.z);
        if (!deck) {
          for (const [u, v] of places) {
            const at = rig.laidAt(u, v);
            read.push([...at.tr, ...rig.motionAt(u, v)]);
          }
        }
      }
    };
    go(4, 0.002);
    deck = false;
    go(24, 0.004);
    rig.rung(DYN_END);
    go(3, 0.004);
    rig.rung(0);
    go(3, 0.004);
    deck = true;
    go(2, 0.004);
    // (What the first frame of a deck that came back shows: its own rays alone, and none of what the held history says.)
    far = rig.laidAt(0.5, 0.2).tr[3];
    rig.dispose();
    return { drew, read, begun, far };
  };
  const bare0 = MARCH.CLOUD_MARCH_STATS.bare;
  const now = await walk(MARCH);
  const bare = MARCH.CLOUD_MARCH_STATS.bare - bare0;
  const Every = (await withFault(MARCH_FILE, 'const again = bare && ', 'const again = false && bare && ')) as Any;
  const every = await walk(Every);
  const both = 'march,resolve,composite';
  ok(now.drew.slice(0, 5).every((x) => x === both) && now.drew.slice(5, 28).every((x) => x === 'composite') && bare === 23 + 2 + 2, `with nothing but the high clouds' sheet in the sky one frame is marched and filled in, the ${now.drew.slice(5, 28).length} after it only laid on`);
  ok(now.drew[28] === both && now.drew[29] === 'composite' && now.drew[31] === both && now.drew[32] === 'composite', 'at another size it is laid once more, and once more back again');
  ok(every.drew.every((x) => x === both) && now.read.length === every.read.length && now.read.length > 150 && now.read.every((x, i) => x.every((n, k) => Object.is(n, every.read[i][k]))), `what is laid on and moved is the same to the bit as marching and filling in every frame (${now.read.length} reads over ${now.read.length / places.length} frames, the camera turning)`);
  ok(now.read.every((x) => x[0] === 0 && x[1] === 0 && x[2] === 0 && x[3] === 1), 'and it is no cloud at all');
  ok(now.drew[34] === both && now.begun[34] === 1 && now.begun[35] === 0, 'a deck that comes back is marched on that very frame and begins the history again');
  const Stale = (await withFault(MARCH_FILE, 'if (!again && (bare || this.bareLaid || this.leftOut)) R.ru.z = 1;', 'if (!again && (bare || this.leftOut)) R.ru.z = 1;')) as Any;
  const stale = await walk(Stale);
  ok(stale.begun[34] === 0, '(planted: the history not begun again there, and the deck gathers onto a picture laid for another camera)');
  const Still = (await withFault(MARCH_FILE, 'this.fresh = false;\n      CLOUD_MARCH_STATS.bare++;', 'this.fresh = true;\n      CLOUD_MARCH_STATS.bare++;')) as Any;
  const still = await walk(Still);
  ok(still.read.some((x, i) => x.some((n, k) => Math.abs(n - every.read[i][k]) > 1e-3)), "(planted: every such frame beginning the history again, and what moves is moved as if the camera stood still)");
  const Blind = (await withFault(MARCH_FILE, " && held.viewport.z === this.size[0] && held.viewport.w === this.size[1];", ';')) as Any;
  const blind = await walk(Blind);
  ok(blind.drew[28] === 'composite', '(planted: the size not asked after, and the picture is read at a size it was not drawn at)');
}

// ------------------------------------------------------------------------------------------------ 6. the filling-in's twin
{
  shipped();
  const rig = await new Rig(MARCH, 97, 55).ready();
  const P = rig.pass;
  // The camera level, so the ground's half of the screen and the sky at the horizon are both in it.
  rig.camera.position.set(0, 40, 0);
  rig.camera.lookAt(300, 90, -1000);
  rig.stand(0);
  // A layer at that height, its bands packed as the run packs them.
  const low = 460.5;
  const bands = new Float32Array(CLOUD_BAND_FLOATS);
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const f = newStackFrame();
  f.level = 2;
  f.groundY = 0;
  const count = packStack([newCloudLayer('cumulus')], f, stack);
  stack[0] = low;
  assert.equal(packBands(stack, count, bands), 1);
  assert.equal(bands[0], low);
  CLOUD_FEED.bands = bands;
  setSaving({ ground: 0 });
  CLOUD_RU.dc.w = 0.5;
  rig.frame();
  ok(CLOUD_RU.dc.w === 0.5 && names(rig) === 'march,resolve,composite', "off, the plain filling-in is drawn and the frame's word for it is not touched");
  setSaving({ ground: 1 });
  rig.frame();
  ok(Math.abs(CLOUD_RU.dc.w - (low - 40) * DIST_UNIT) < 1e-12 && names(rig) === 'march,resolveLow,composite', `on, with the eye under the lowest cloud, its twin is, told how far up that is (${CLOUD_RU.dc.w.toFixed(4)} km)`);
  // One frame's inputs through both graphs, every texel of the picture.
  const src = { quarter: P.marchIn, history: P.histIn, depth: (rig as Any).depth, motion: (rig as Any).target.textures[1], reversed: true };
  const G = (rig as Any).G;
  const nodes = (rig as Any).nodes();
  /** How the twin stands against the plain one for the frame just drawn: texels of each kind, and those that are wrong. */
  const against = (): { early: number; late: number; wrong: number } => {
    const whole = G.resolve(nodes, CLOUD_RU, src, false);
    const twin = G.resolve(nodes, CLOUD_RU, src, true);
    const [w, h] = rig.size;
    const out = { early: 0, late: 0, wrong: 0 };
    const e = rig.camera.matrixWorld.elements;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const v = (y + 0.5) / h;
        const lx = (2 * u - 1) * rig.ctx.tanHalfFov.x;
        const ly = (1 - 2 * v) * rig.ctx.tanHalfFov.y;
        const len = Math.sqrt(lx * lx + ly * ly + 1);
        const end = rig.rayEnd(u, v);
        const rise = ((e[1] * lx + e[5] * ly - e[9]) / len) * end;
        const a = whole(u, v);
        const b = twin(u, v);
        // (Beside the line itself the card's floats and these may answer either way.)
        if (Math.abs(rise - (low - 40)) < 0.5) continue;
        if (rise > low - 40) {
          out.late++;
          if (![0, 1, 2, 3].every((k) => Object.is(a.light[k], b.light[k]) && Object.is(a.dist[k], b.dist[k]))) out.wrong++;
        } else {
          out.early++;
          if (!(b.light[0] === 0 && b.light[1] === 0 && b.light[2] === 0 && b.light[3] === 1 && Math.abs(b.dist[0] - end * DIST_UNIT) < 1e-3 * end * DIST_UNIT + 1e-6 && b.dist[0] === b.dist[1] && b.dist[2] === 0 && b.dist[3] === 0)) out.wrong++;
        }
      }
    return out;
  };
  rig.frame();
  const t = against();
  ok(t.wrong === 0 && t.early > 1000 && t.late > 1000, `${t.late} texels whose ray climbs to the lowest cloud are the plain filling-in's to the bit, and the ${t.early} below (ground, a post at arm's length, sky under the level) are no cloud, ending where they end`);
  // The eye at the cloud's height or over it: the plain one, whatever the switch.
  rig.camera.position.y = low + 1;
  rig.frame();
  ok(CLOUD_RU.dc.w === 0 && names(rig) === 'march,resolve,composite', 'with the eye level with the lowest cloud or over it the plain one is drawn');
  rig.camera.position.y = 40;
  assert.equal(packBands(stack, 0, bands), 0);
  rig.frame();
  ok(CLOUD_RU.dc.w === 0 && names(rig) === 'march,resolve,composite', 'and with no layer in the sky to be under');
  const run = readFileSync(new URL('../../../src/sky/clouds/cloudRun.ts', import.meta.url), 'utf8');
  ok(run.includes('CLOUD_FEED.bands = this.bandsF;') && run.includes('this.bands = packBands(this.stackF, this.count, this.bandsF, sf.bandTop);'), "(the run hands over the very bands it packs for the march each frame)");
  shipped();
  rig.dispose();
}

// ------------------------------------------------------------------------------------------------ 7. the plain movement of high clouds
{
  shipped();
  const rig = await new Rig(MARCH, 61, 37).ready();
  const slowAt = (metres: number): boolean => {
    CLOUD_RU.dc.set(metres, 0, 0, CLOUD_RU.dc.w);
    return rig.pass.slowEye(rig.ctx);
  };
  ok(!slowAt(0) && !slowAt(0.1), 'off, the high clouds move by their own drift at any pace');
  setSaving({ high: 1 });
  const dt = rig.ctx.dt;
  ok(slowAt(0) && slowAt(7 * dt) && slowAt(14 * dt) && !slowAt(15 * dt) && !slowAt(40 * dt), `on, the sky's own up to ${SAVING.slow} m/s (a stand, a sprint and the camera swung round with it) and their own past it`);
  setSaving({ slow: 30 });
  ok(slowAt(29 * dt) && !slowAt(31 * dt), 'and the pace is a number');
  const src = readFileSync(new URL('../../../' + MARCH_FILE, import.meta.url), 'utf8');
  ok(src.includes('r.render(sheet && this.motionSheetG !== null && !this.slowEye(ctx) ? this.motionSheetG.mesh : this.motionG.mesh, FX_CAMERA);') && src.includes('const laid = glow !== null ? glow : sheet && this.compSheetG !== null ? this.compSheetG : this.compG;'), 'the motion alone goes by it, the high clouds are laid on as ever');
  shipped();
  rig.dispose();
}

// ------------------------------------------------------------------------------------------------ 8. the page's size
{
  /** The page asked for its size, over frames, a window made another size, and frames after. */
  const asked = async (M: Any): Promise<{ frames: number; sized: number; after: number; size: number[]; want: number[] }> => {
    const rig = await new Rig(M, 130, 71).ready();
    let w = 130;
    let reads = 0;
    Object.defineProperty(rig.canvas, 'clientWidth', { configurable: true, get: () => (reads++, w), set: (v: number) => void (w = v) });
    rig.dry = true;
    for (let i = 0; i < 50; i++) rig.frame();
    const frames = reads;
    rig.resize(90, 71);
    const sized = reads - frames;
    for (let i = 0; i < 50; i++) rig.frame();
    const out = { frames, sized, after: reads - frames - sized, size: rig.size as number[], want: [0, 0] };
    const small = await new Rig(M, 90, 71).ready();
    out.want = small.size as number[];
    small.dispose();
    rig.dispose();
    return out;
  };
  const now = await asked(MARCH);
  ok(now.frames === 0 && now.after === 0 && now.sized > 0, `a hundred frames ask the page nothing; a window made another size asks it (${now.sized} times)`);
  ok(now.size.join() === now.want.join(), `and the clouds' picture is the new window's from the next frame on (${now.size.join(' by ')})`);
  // A canvas with no size on the page yet (made before it is laid out): asked until it has one, the scene's size standing in.
  const rig = await new Rig(MARCH, 130, 71).ready();
  rig.canvas.clientWidth = 0;
  rig.canvas.clientHeight = 0;
  rig.pass.setSize(130, 71, {});
  rig.dry = true;
  rig.frame();
  const none = rig.size.join();
  rig.canvas.clientWidth = 90;
  rig.canvas.clientHeight = 71;
  rig.frame();
  const own = rig.size.join();
  rig.dispose();
  const whole = await new Rig(MARCH, 130, 71).ready();
  ok(none === whole.size.join() && none !== now.want.join(), `with no size on the page the scene's stands in (${none})`);
  whole.dispose();
  ok(own === now.want.join(), "and the page's own is taken as soon as it has one");
}

console.log(`\ncloudSaving: ${checks} checks passed`);
process.exit(0);
