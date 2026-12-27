// The cloud lab (pass 3, the shape rebuild's wave 1; `src/lab/cloudLab.ts`, `src/lab/labMath.ts`, `tools/dev/labPhotos.mjs`):
//   1. the eleven types laid as the review's type views lay them (the bench's `views.json`), every type and only those;
//   2. the framing: each camera looks at its subject from where it says, the approach falls from 20 km to 300 m evenly in its
//      logarithm, and a held camera's quaternion looks where three's own
//      `lookAt` would;
//   3. the view's turn from the sun and its yaw are the bench stand's own (`stand.js` pinned as text), and the view the lab
//      writes is one the stand reads;
//   4. "best possible" moves only the march's own dials and the give-way's switch, inside their ranges, and the line the lab copies leaves
//      them out; under any load it gives nothing way, and what it moved goes back as he had it, by the other button and by the close;
//   5. the kept state read back field by field, anything wrong the default's;
//   4d. the number field beside every slider: a typed value set on Enter or on leaving the field, held to the range, the slider
//      following, the slider writing the field, Escape putting it back, and what is typed kept through the panel's redraws with
//      the field's focus given back; the cut's labels as the brief's section 6 writes them;
//   4e. Defaults, the button at the panel's top: every dial of every tab back to its start (the cut's from its code's starts),
//      the map's own tune, the view, the sun and the quality left as they stand, best possible's dials kept while it stands;
//   6. the options' rows (none since the one model, the Shape row and its F flip gone) and the presets His sky (the anchor),
//      Single clouds and Towers (a mixed layer, laid and written whole);
//   7. the pictures' middleware answers only pictures and the index inside its folder, and says how to set the folder;
//   8. the lab is the dev server's alone, draws nothing of its own (no shader, no copy of the clouds' code), and the app's
//      flight word reads its ask.
//
// Run: node tools/swg/tests/cloudLab.test.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_TYPES, CLOUD_TYPE_TUNE, MIX_SCALE_START, cleanLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { SHEET_LOOK, SHEET_NUM, SHEET_SHAPES, newSheetPlan, sheetPlanOf } from '../../../src/sky/clouds/cirrusSheet.ts';
import { SHEET_TYPES, SK, baseOf, clearSheets, setSheetBase, sheetsMoved } from '../../../src/sky/clouds/cloudSheets.ts';
import { CLOUDS_TUNE_HOOK } from '../../../src/sky/clouds/cloudDials.ts';
import { DYN_CLOCK, DYN_END, DYN_IN, DYN_STATE, DYN_TUNE, GIVE_STARTS, dynReset, dynStep, tuneDyn } from '../../../src/sky/clouds/cloudDyn.ts';
import { CLOUD_STARTS, CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { CLOUD_MAP_TUNE } from '../../../src/sky/clouds/cloudMap.ts';
import { RECIPE_START, RECIPE_TUNE } from '../../../src/sky/clouds/cloudRecipe.ts';
import { dialNumber, dialStart, type Dial, type NumberDial } from '../../../src/ui/dials.ts';
import {
  APPROACH,
  LAB_BEST,
  LAB_CAMERAS,
  LAB_DEFAULTS,
  LAB_LIGHTS,
  LAB_QUALITIES,
  LAB_RECIPE_PRESETS,
  LAB_ICE_KEYS,
  LAB_ICE_PRESETS,
  iceLookNow,
  cutGridOf,
  nearestCutClouds,
  LAB_TYPES,
  approachAt,
  benchView,
  clearestTurn,
  dirFromSun,
  frameCamera,
  framingDistance,
  labLayer,
  labNumber,
  labPresetOf,
  labTyped,
  labTypeOf,
  lookOf,
  quatLooking,
  readLabState,
  sightSamples,
  yawOf,
  type LabSubject,
} from '../../../src/lab/labMath.ts';
import { CloudLab, LAB_OPTIONS, labGroupsOf } from '../../../src/lab/cloudLab.ts';
import type { ShelfPart } from '../../../src/ui/dialShelves.ts';
// The test hands the lab the dial set as the app does (the runtime's `clouds.dials`); the lab itself never imports the run.
import { cloudDialSet } from '../../../src/sky/clouds/cloudRun.ts';
import { EDITOR_TUNE } from '../../../src/editor/editorTune.ts';
import { LAB_PHOTOS_MOUNT, labPhotoFile, labPhotosMiddleware } from '../../dev/labPhotos.mjs';

/**
 * A page of stand-in elements, just enough for the lab's panel to be drawn and driven as a browser would: children, text, a class
 * list, focus, and the worse of the browsers' two ways with a focused element taken out of the page (Chrome's: its blur fires as
 * it goes), so a redraw under a field he is typing in is tried as it can happen.
 */
class FakeEl {
  tagName: string;
  className = '';
  id = '';
  title = '';
  type = '';
  min = '';
  max = '';
  step = '';
  value = '';
  inputMode = '';
  spellcheck = true;
  hidden = false;
  readOnly = false;
  checked = false;
  rows = 0;
  style: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  own = '';
  onclick: (() => unknown) | null = null;
  oninput: (() => unknown) | null = null;
  onchange: (() => unknown) | null = null;
  onkeydown: ((e: unknown) => unknown) | null = null;
  onfocus: (() => unknown) | null = null;
  onblur: (() => unknown) | null = null;
  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (c: string) => {
        if (!names().includes(c)) this.className = [...names(), c].join(' ');
      },
      remove: (c: string) => {
        this.className = names().filter((n) => n !== c).join(' ');
      },
      toggle: (c: string, on?: boolean) => {
        const want = on ?? !names().includes(c);
        this.className = (want ? [...names().filter((n) => n !== c), c] : names().filter((n) => n !== c)).join(' ');
        return want;
      },
      contains: (c: string) => names().includes(c),
    };
  }
  get textContent(): string {
    return this.own + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    const was = this.children;
    this.children = [];
    for (const c of was) takeOut(c);
    this.own = String(v ?? '');
  }
  appendChild(c: FakeEl): FakeEl {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  append(...cs: (FakeEl | string)[]): void {
    for (const c of cs) this.appendChild(typeof c === 'string' ? textNode(c) : c);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    takeOut(this);
  }
  get isConnected(): boolean {
    for (let e: FakeEl | null = this; e; e = e.parent) if (e === PAGE.body) return true;
    return false;
  }
  focus(): void {
    const was = PAGE.activeElement;
    if (was === this) return;
    PAGE.activeElement = this;
    was?.onblur?.();
    this.onfocus?.();
  }
  setSelectionRange(): void {}
  setPointerCapture(): void {}
  addEventListener(): void {}
  /** Every element under this one (itself first). */
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}
function textNode(s: string): FakeEl {
  const t = new FakeEl('#text');
  t.own = s;
  return t;
}
/** An element taken out of the page: where the focus was in it, it goes, and its blur fires as it goes (Chrome's way). */
function takeOut(c: FakeEl): void {
  c.parent = null;
  const a = PAGE.activeElement;
  if (!a) return;
  for (let e: FakeEl | null = a; e; e = e.parent) {
    if (e === c) {
      PAGE.activeElement = null;
      a.onblur?.();
      return;
    }
  }
}
const PAGE = {
  activeElement: null as FakeEl | null,
  body: new FakeEl('body'),
  head: new FakeEl('head'),
  createElement: (t: string) => new FakeEl(t),
  createTextNode: (s: string) => textNode(s),
  getElementById: () => null,
  querySelector: () => null,
};
/** The panel's fields' and labels' stand-ins found by class. */
const byClass = (root: FakeEl, c: string) => root.all().filter((e) => e.classList.contains(c));
const enter = { key: 'Enter', preventDefault() {} };
const escape = { key: 'Escape', preventDefault() {} };
/** A field typed into as a person types: focused, its text written, its input event. */
const typeInto = (f: FakeEl, text: string) => {
  f.focus();
  f.value = text;
  f.oninput?.();
};
/** Until the lab's step (a button's run) has finished. */
const settled = async (L: Record<string, unknown>) => {
  for (let i = 0; i < 2000 && L.busy; i++) await new Promise((r) => setImmediate(r));
  assert.equal(L.busy, false, 'the step finished');
};

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const near = (a: number, b: number, eps: number, what: string) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b} (within ${eps})`);
let checks = 0;
const ok = (what: string) => {
  checks++;
  if (process.env.VERBOSE) console.log(`ok ${what}`);
};

// ---- 1. the types, as the review's type views lay them
{
  assert.deepEqual([...LAB_TYPES.map((t) => t.type)].sort(), [...CLOUD_TYPES].sort(), 'the lab offers every cloud type and only those');
  const views = JSON.parse(read('tools/swg/bench/clouds/views.json')) as { views: { id: string; stack?: unknown }[] };
  for (const t of LAB_TYPES) {
    const v = views.views.find((x) => x.id === `type-${t.type}`);
    assert.ok(v && Array.isArray(v.stack), `the bench has the type view type-${t.type}`);
    const s = (v.stack as { types: string[]; base: number; thickness: number; cover: number }[])[0];
    assert.deepEqual(s.types, [t.type], `${t.type}: the view lays the type alone`);
    assert.equal(t.base, s.base, `${t.type}: base as the review's view`);
    assert.equal(t.thickness, s.thickness, `${t.type}: thickness as the review's view`);
    assert.equal(t.cover, s.cover, `${t.type}: cover as the review's view`);
    const L = labLayer(t);
    assert.equal(L.cover.length, 5, 'a cover a weather level');
    assert.ok(L.cover.every((c) => c === t.cover));
  }
  assert.equal(labTypeOf('nothing').type, 'cumulus', 'an unknown type falls back to cumulus');
  ok('types');
}

// ---- 2. the framing
{
  const s: LabSubject = { x: 1000, z: -2000, base: 1500, top: 3000, width: 2000 };
  const sun = [0.6, 0.5, -0.62];
  const flat = (x: number) => 100 + 0 * x;
  for (const light of LAB_LIGHTS) {
    for (const cam of LAB_CAMERAS) {
      const p = frameCamera(cam.id, s, sun, light.rot, 1, flat);
      assert.ok([p.x, p.y, p.z, p.yaw, p.up].every(Number.isFinite), `${cam.id} at ${light.id}: a finite pose`);
      const look = lookOf(p);
      const [hx, hz] = dirFromSun(sun, light.rot);
      // Every framing looks along the view's own turn from the sun.
      near(Math.atan2(look[0], look[2]), Math.atan2(hx, hz), 1e-9, `${cam.id} at ${light.id}: looks along its turn from the sun`);
      if (cam.id === 'ground' || cam.id === 'level' || cam.id === 'above') {
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        near(d, framingDistance(cam.id, s, 1), 1e-6, `${cam.id}: stands its framing distance off`);
        // It faces the subject: the subject's middle lies ahead along the look.
        const ahead = (s.x - p.x) * look[0] + (s.z - p.z) * look[2];
        assert.ok(ahead > 0.99 * d * Math.hypot(look[0], look[2]), `${cam.id}: the subject is straight ahead`);
      }
    }
  }
  const g = frameCamera('ground', s, sun, 90, 1, flat);
  near(g.y, 130, 1e-9, 'from the ground: 30 m over the ground');
  assert.ok(g.up > 0 && g.up < 60, 'from the ground: looking up at the cloud');
  const u = frameCamera('under', s, sun, 90, 1, flat);
  assert.deepEqual([u.x, u.z, u.y, u.up], [s.x, s.z, 130, 80], 'underneath: on the ground under its middle, looking up');
  const a = frameCamera('above', s, sun, 90, 1, flat);
  assert.ok(a.y > s.top && a.up < 0, 'from above: over its top, looking down');
  const l = frameCamera('level', s, sun, 90, 1, flat);
  assert.ok(l.y < s.base && l.y > s.base - 300 && l.up > 0 && l.up < 20, 'level with the base: just under it, looking a little up');
  // The line to the subject, through the layer's band and short of the subject itself.
  const pts = sightSamples(g, s, 8);
  assert.equal(pts.length, 8);
  const dTot = Math.hypot(s.x - g.x, s.z - g.z);
  const yAt = (px: number, pz: number) => g.y + ((s.base + s.top) / 2 - g.y) * (Math.hypot(px - g.x, pz - g.z) / dTot);
  for (const [px, pz] of pts) {
    const y = yAt(px, pz);
    assert.ok(y >= s.base - 1e-6 && y <= s.top + 1e-6, `a sample in the band (${y.toFixed(0)} m)`);
    assert.ok(Math.hypot(px - s.x, pz - s.z) >= 0.5 * s.width - 1e-6, 'short of the subject itself');
  }
  assert.deepEqual(sightSamples({ ...g, x: s.x, z: s.z }, s, 8), [], 'no line from the subject itself');
  // From above the band the line enters it at its top.
  for (const [px, pz] of sightSamples(a, s, 8)) {
    const da = Math.hypot(s.x - a.x, s.z - a.z);
    const y = a.y + ((s.base + s.top) / 2 - a.y) * (Math.hypot(px - a.x, pz - a.z) / da);
    assert.ok(y >= s.base - 1e-6 && y <= s.top + 1e-6, `from above, a sample in the band (${y.toFixed(0)} m)`);
  }
  // The clearest turn: the asked one where it is clear, else the clearest, a farther turn costing a little.
  assert.equal(clearestTurn([90, 105, 75], [0, 0, 0]), 90, 'clear as asked: as asked');
  assert.equal(clearestTurn([90, 105, 75], [3, 0.1, 0]), 75, 'blocked as asked: the clearest');
  assert.equal(clearestTurn([90, 105, 75, 270], [3, 0.5, 0.5, 0.3]), 105, 'a turn halfway round costs more than a little cover');
  assert.equal(clearestTurn([90, 105], [1, 1]), 90, 'equally blocked: as asked');
  near(framingDistance('ground', s, 2), 2 * framingDistance('ground', s, 1), 1e-9, 'the distance dial scales the framing');
  // The approach
  const a0 = approachAt(0, s, sun, 90);
  const a1 = approachAt(1, s, sun, 90);
  const ah = approachAt(0.5, s, sun, 90);
  near(Math.hypot(a0.x - s.x, a0.z - s.z), APPROACH.from, 1e-6, 'the approach starts 20 km off');
  near(Math.hypot(a1.x - s.x, a1.z - s.z), APPROACH.to, 1e-6, 'and ends 300 m off');
  near(Math.hypot(ah.x - s.x, ah.z - s.z), Math.sqrt(APPROACH.from * APPROACH.to), 1e-6, 'halfway in time is halfway in the logarithm');
  near(a0.y, s.base + 0.15 * (s.top - s.base), 1e-9, 'at the height of its body, low in its band');
  near(frameCamera('inside', s, sun, 90, 1, flat).y, a0.y, 1e-9, 'inside at the same height');
  near(Math.hypot(approachAt(2, s, sun, 90).x - s.x, approachAt(2, s, sun, 90).z - s.z), APPROACH.to, 1e-6, 'held at its end');
  // The held camera's quaternion looks where three's own lookAt looks.
  const q = [0, 0, 0, 1];
  for (const d of [[0.3, 0.2, -0.9], [-0.5, 0.7, 0.2], [0, -0.4, 1], [0.9, 0.05, 0.1], lookOf(u)]) {
    quatLooking(d, q);
    const cam = new THREE.PerspectiveCamera();
    cam.lookAt(new THREE.Vector3(d[0], d[1], d[2]));
    const dot = Math.abs(q[0] * cam.quaternion.x + q[1] * cam.quaternion.y + q[2] * cam.quaternion.z + q[3] * cam.quaternion.w);
    near(dot, 1, 1e-9, `the held camera looks along [${d.map((v) => v.toFixed(2))}] as three's lookAt does`);
  }
  ok('framing');
}

// ---- 3. the bench stand's own conventions, and the view it reads
{
  const stand = read('tools/swg/bench/clouds/stand.js');
  assert.ok(stand.includes('const vx = c * sx + sn * sz, vz = c * sz - sn * sx;'), "the stand turns the view from the sun as `dirFromSun` does (pinned: if the stand's turn moves, move the lab's)");
  assert.ok(stand.includes('return [-Math.sin(cam.yaw) * Math.cos(p), Math.sin(p), -Math.cos(cam.yaw) * Math.cos(p)];'), "the stand reads a yaw as `lookOf` does");
  for (const k of ['cam.yaw', 'typeof cam.y ===', 'at.world', 'v.levelNow', 'v.lowDeg', 'cam.fov']) assert.ok(stand.includes(k), `the stand reads ${k}`);
  const sun = [0.2, 0.3, 0.9];
  const [x0, z0] = dirFromSun(sun, 0);
  near(Math.atan2(x0, z0), Math.atan2(0.2, 0.9), 1e-12, 'a turn of 0 faces the sun');
  const [x9, z9] = dirFromSun(sun, 90);
  near(x9 * x0 + z9 * z0, 0, 1e-12, 'a turn of 90 has it to the side');
  const yaw = yawOf(0.6, -0.8);
  const lk = lookOf({ yaw, up: 0 });
  near(lk[0], 0.6, 1e-12, 'yawOf and lookOf agree (x)');
  near(lk[2], -0.8, 1e-12, 'yawOf and lookOf agree (z)');
  const t = labTypeOf('towering');
  const v = benchView({ id: 'lab-x', world: 'tatooine', pose: { x: 10.123, y: 1200.5, z: -40, yaw: 1.23456, up: 12.3 }, fov: 60, layer: labLayer(t), hour: 'dusk', lowDeg: 15, title: 'x' }) as Record<string, Any>;
  assert.deepEqual(v.at, { world: [10.12, -40] }, 'the player put at the camera\'s own spot');
  assert.deepEqual(v.camera, { yaw: 1.2346, up: 12.3, fov: 60, y: 1200.5 }, 'the held camera as the stand reads it');
  assert.equal(v.levelNow, true, 'the level reached at once');
  assert.deepEqual(v.stack, [{ name: 'lab', types: ['towering'], base: t.base, thickness: t.thickness, cover: t.cover }], 'the layer as the stand lays it');
  assert.equal(v.hour, 'dusk');
  assert.equal(v.lowDeg, 15);
  assert.equal(v.ship, undefined, 'on foot: no ship');
  assert.ok(!LAB_QUALITIES.some((q) => (q.id as string) === 'ship') && !('labModel' in v) && !('labDials' in v), 'no "in a ship" quality, and on foot no model and no dials (one model since the shape rebuild\'s step 2)');
  const vb = benchView({ id: 'x', world: 'tatooine', pose: { x: 0, y: 0, z: 0, yaw: 0, up: 0 }, fov: 60, layer: labLayer(t), hour: 'noon', lowDeg: 3, title: 'x', quality: 'best' }) as Record<string, Any>;
  assert.deepEqual(vb.labDials, { march: { ...LAB_BEST.march } }, "best possible's march dials carried for the bench");
  // The cut's moved dials go to the bench's dials file beside best possible's.
  const vr = benchView({ id: 'x', world: 'tatooine', pose: { x: 0, y: 0, z: 0, yaw: 0, up: 0 }, fov: 60, layer: labLayer(t, { base: 1500, thickness: 3500 }), hour: 'noon', lowDeg: 3, title: 'x', quality: 'best', recipe: { heapsDraw: 0.5, dilate: 0.4 } }) as Record<string, Any>;
  assert.deepEqual(vr.labDials, { march: { ...LAB_BEST.march }, recipe: { heapsDraw: 0.5, dilate: 0.4 } }, "his recipe's dials carried for the bench beside best possible's");
  assert.deepEqual([vr.stack[0].base, vr.stack[0].thickness], [1500, 3500], "the layer's own base and thickness carried");
  for (const k of ['v.ship', "v.mode === 'flight'"]) assert.ok(stand.includes(k), `the stand reads ${k}`);
  ok('stand');
}

// ---- 4. best possible
{
  for (const [k, val] of Object.entries(LAB_BEST.march)) {
    assert.ok(k in CLOUD_TUNE, `best possible moves the march's own ${k}`);
    const [lo, hi] = CLOUD_TUNE_RANGE[k as keyof typeof CLOUD_TUNE];
    assert.ok(val >= lo && val <= hi, `${k} ${val} within its range [${lo}, ${hi}]`);
  }
  assert.equal(LAB_BEST.march.trace, 1, 'the whole trace');
  assert.equal(LAB_BEST.march.reuse, 0, 'every pixel every frame');
  assert.deepEqual(LAB_BEST.give, { on: 0 }, 'and nothing given way under load');
  // The line the lab copies leaves best possible's own dials out and keeps his.
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => false });
  const L = lab as unknown as { state: { quality: string }; dialLine(): string };
  // (`historySharp` is out with the fetch it blended, his fade's k stands in as his own dial; the game's trace starts whole, so a trace
  // of a half is the moved one.)
  const was = { trace: CLOUD_TUNE.trace, fadeElev: CLOUD_TUNE.fadeElev };
  // The dials' set reads what ships the first time it is asked for (the menu's, or the lab's first panel): asked here first.
  assert.equal(L.dialLine(), '', 'nothing moved at start');
  try {
    tuneMarch({ trace: 0.5, fadeElev: 6 });
    L.state.quality = 'best';
    const line = L.dialLine();
    assert.ok(line.includes('fadeElev: 6'), `his own march dial kept in the line: ${line}`);
    assert.ok(!line.includes('trace:'), `best possible's trace left out: ${line}`);
    L.state.quality = 'foot';
    assert.ok(L.dialLine().includes('trace: 0.5'), 'on the game\'s drawing every moved dial is in the line');
  } finally {
    tuneMarch({ fadeElev: was.fadeElev });
    CLOUD_STARTS.free('trace');
    assert.equal(CLOUD_TUNE.trace, was.trace, "let go, the trace is the quality's again");
  }
  // Under load, the lab's own two buttons and the clouds' own console setter: frames of 40 ms with the main thread free take the game's
  // drawing to the ladder's end at once, and best possible to nothing (its first frame is back at the top); leaving it, by the other button
  // or by the close, gives the switch back as he had it, off as well as on. (The build before the ladder kept it whole by the steps' floor.)
  const g = globalThis as unknown as Record<string, unknown>;
  const marchWas = { ...CLOUD_TUNE };
  g.window = { __debug: { clouds: (o: { tune: Record<string, unknown> }) => CLOUDS_TUNE_HOOK.tune(o.tune) }, addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
  try {
    const A = lab as unknown as Record<string, Any>;
    A.open = true;
    A.stepGen = A.gen;
    const slow = (n: number) => {
      Object.assign(DYN_IN, { interval: 40, main: 4, held: false, built: false, away: false });
      for (let i = 0; i < n; i++) dynStep(DYN_STATE, true);
      return [DYN_STATE.level, DYN_STATE.trace];
    };
    const press = async (q: string) => {
      A.state.quality = q;
      await A.applyQuality();
    };
    const top = (trace: number) => [0, trace];
    DYN_CLOCK.trusted = false;
    for (const tier of ['high', 'low']) {
      standAtQuality(tier);
      const own = CLOUD_TUNE.trace;
      dynReset(DYN_STATE);
      assert.deepEqual(slow(400), [DYN_END, DYN_TUNE.traceLeast], `${tier}: the game's drawing at the ladder's end`);
      await press('best');
      assert.deepEqual(slow(1), top(1), `${tier}: best possible from the ladder's end: every pixel on its first frame`);
      assert.deepEqual(slow(2000), top(1), `${tier}: and after 80 s of 40 ms frames`);
      await press('foot');
      assert.ok(DYN_TUNE.on === 1 && CLOUD_TUNE.trace === own && CLOUD_TUNE.reuse === marchWas.reuse, `${tier}: the game's drawing: the switch on again and the tier's own size back`);
      assert.ok(!CLOUD_STARTS.holds('trace') && !GIVE_STARTS.holds('on'), `${tier}: and neither is held: they move with the quality again`);
      assert.equal(slow(400)[0], DYN_END, `${tier}: and it gives way as before`);
    }
    // His own switch off before best possible: off after it, and pressed twice it keeps what stood first.
    tuneDyn({ on: 0 });
    await press('best');
    await press('best');
    await press('foot');
    assert.ok(DYN_TUNE.on === 0 && GIVE_STARTS.holds('on'), 'a switch they had off comes back off, held as they had it');
    GIVE_STARTS.free('on');
    // The copied line leaves the switch out.
    standAtQuality('high');
    await press('best');
    assert.equal(L.dialLine(), '', "the switch best possible turned off is not his, so it is not in the line he copies");
    assert.deepEqual([...A.bestKeys()].filter((k: string) => !k.startsWith('tune.march.')), ['tune.give.on'], 'the one key of the give-way it holds');
    await press('foot');
  } finally {
    Object.assign(CLOUD_TUNE, marchWas);
    standAtQuality('high');
    GIVE_STARTS.free('on');
    dynReset(DYN_STATE);
    delete g.window;
    delete g.requestAnimationFrame;
  }
  ok('best');
}

// ---- 4b. what a close gives back, and a step the lab was closed under writing nothing more
{
  const calls: string[] = [];
  const say = (name: string) => (...a: unknown[]) => {
    calls.push(`${name}(${a.map((x) => JSON.stringify(x)).join(', ')})`);
    return name === 'god' ? { on: false } : name === 'clouds' ? { on: true } : name === 'exposure' ? Promise.resolve({ held: null }) : 'ok';
  };
  // The lab-and-menu build: a lab that travelled takes him home as it closes (his world, then his place, then the sky laid there).
  let planetNow = 'naboo';
  let awayChecks = 0;
  const debug = { clouds: say('clouds'), sky: say('sky'), weather: say('weather'), exposure: say('exposure'), god: say('god'), teleport: say('teleport'), gpu: () => ({}), travel: (id: string) => (calls.push(`travel(${JSON.stringify(id)})`), (awayChecks = 2), (planetNow = id), 'ok') };
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = { __debug: debug, addEventListener() {}, removeEventListener() {} };
  g.document = { getElementById: () => null, querySelector: () => null };
  g.cancelAnimationFrame = () => {};
  const { MATCH_HOLD } = await import('../../../src/sky/skyMatch.ts');
  const { SKY_HOURS } = await import('../../../src/sky/skyHours.ts');
  const run = async (eyeHeldBefore: boolean, samePlanet: boolean, heldBefore: number | null = null) => {
    calls.length = 0;
    planetNow = samePlanet ? 'naboo' : 'tatooine';
    // Step 2's part B fix: the host's day, stopped on the lab's hour while it stands and let run again at the close.
    const dayHeld: boolean[] = [];
    // The fixer's of 3 December: the day given back as it stood (null: the world's own time, taken outright; a time: his held hour).
    const dayBacks: (number | null)[] = [];
    // A travel's loading screen: the world is away for a check or two once a travel is asked, then in.
    const inWorld = () => (awayChecks > 0 ? (awayChecks--, false) : true);
    const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [10, 20, 30], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => planetNow, inWorld, holdDay: (on) => dayHeld.push(on), dayBack: (t) => dayBacks.push(t) });
    const L = lab as unknown as Record<string, Any>;
    L.open = true;
    // The light set: the hour written and the day stopped on it, at once and at each of the timer's writes.
    const g2 = globalThis as unknown as Record<string, unknown>;
    g2.requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
    await L.applyLight(false);
    assert.ok(dayHeld.length === 1 && dayHeld[0] === true && calls.some((c) => c.startsWith('sky("')), `setting the light writes the hour and stops the day on it: ${JSON.stringify(dayHeld)} ${calls.join(' ')}`);
    clearInterval(L.skyTimer);
    delete g2.requestAnimationFrame;
    dayHeld.length = 0;
    calls.length = 0;
    L.before = { god: false, lowDeg: 3, cloudsOn: false, at: [10, 20, 30], planet: 'naboo', eyeHeld: eyeHeldBefore, dayHeld: heldBefore !== null, dayTime: heldBefore };
    // Best possible stood: a trace they had set by hand and a switch they had not touched before it.
    tuneMarch({ trace: 1 });
    tuneDyn({ on: 0 });
    L.bestBack = new Map([['tune.march.trace', { v: 0.5, on: true }], ['tune.give.on', { v: 'on', on: false }]]);
    L.eyeByLab = true;
    L.skyTimer = setInterval(() => {}, 100000);
    MATCH_HOLD.on = true;
    SKY_HOURS.lowDeg = 15;
    const said = L.closeLab() as string;
    assert.equal(MATCH_HOLD.on, false, 'the camera the game\'s again');
    assert.equal(SKY_HOURS.lowDeg, 3, "the dusk sun's height as it was");
    assert.equal(L.skyTimer, null, "the hour's timer stopped");
    assert.deepEqual(dayHeld, [false], 'the day runs again');
    assert.ok(CLOUD_TUNE.trace === 0.5 && CLOUD_STARTS.holds('trace') && DYN_TUNE.on === 1 && !GIVE_STARTS.holds('on') && L.bestBack === null, "best possible's march dials and the give-way's switch put back as each stood: the trace held where they had set it, the switch the quality's");
    CLOUD_STARTS.free('trace');
    assert.ok(calls.includes('sky({"match":null})'), 'the hour let go');
    // The fixer's of 3 December: the match's let-go releases the day, which then walked home from the lab's hour for minutes in view;
    // the host now takes the world's own time outright (null), or writes back the hour he held by hand before the lab opened.
    assert.deepEqual(dayBacks, [heldBefore], `the day given back as it stood: ${heldBefore === null ? "the world's own time, outright" : `his held hour ${heldBefore}`} (${JSON.stringify(dayBacks)})`);
    assert.ok(!calls.includes('sky()'), "the host's own give-back, not the console's walk home");
    assert.ok(calls.includes('weather(null)') && calls.includes('weather({"timeScale":1})'), "the weather and its clock the game's again");
    // A lab that travelled takes him home first: his world, then (once it is in) his place, and the world's sky laid there.
    if (!samePlanet) {
      assert.ok(calls.includes('travel("naboo")') && said.includes('travelling back to naboo'), `a lab that travelled takes him home: ${said} ${calls.join(' ')}`);
      assert.ok(!calls.includes('teleport(10, 30)'), 'his place is stood only once his world is in');
      await L.homeward;
    }
    assert.ok(calls.includes('clouds({"reset":true,"level":null})'), "the world's layers back and its level following the weather");
    assert.ok(calls.includes('clouds({"on":false})'), 'the clouds off again, as they were');
    assert.ok(calls.includes('god(false)'), 'god mode as it was');
    assert.equal(calls.includes('exposure({"hold":false})'), !eyeHeldBefore, 'the eye freed only where the lab held it and nothing did before');
    assert.ok(calls.includes('teleport(10, 30)'), 'put back where he stood, on the world he stood on (home first where the lab travelled)');
    assert.ok(planetNow === 'naboo', 'on the world he stood on');
    assert.ok(samePlanet ? said.includes('back where you stood') : said.includes('where you stood'), `the close says where he is: ${said}`);
    assert.ok(said.includes("the world's own sky is back"), `Back to the world's sky says so: ${said}`);
    // A step begun before the close: it stops at its next check and holds nothing.
    calls.length = 0;
    L.writeHold({ x: 1, y: 2, z: 3, yaw: 0, up: 0 });
    assert.equal(MATCH_HOLD.on, false, 'no camera held after the close');
    await L.applyQuality();
    assert.equal(calls.length, 0, 'no dial moved after the close');
    assert.throws(() => L.live(), /the lab closed/, 'a step finds the lab closed');
  };
  await run(false, true);
  await run(true, false);
  await run(false, true, 0.61234);
  delete g.window;
  delete g.document;
  delete g.cancelAnimationFrame;
  ok('close');
}

// ---- 4c. the free camera: the map editor's own flight, its keys the lab's
{
  const g = globalThis as unknown as Record<string, unknown>;
  const teleports: number[][] = [];
  g.window = { __debug: { teleport: (x: number, z: number) => teleports.push([x, z]) }, addEventListener() {}, removeEventListener() {} };
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 450, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  L.writeHold({ x: 0, y: 500, z: 0, yaw: 0, up: 0 });
  assert.ok(L.fly.yaw === 0 && L.fly.pitch === 0 && L.fly.moving === 0, 'a placed camera hands the flight its look, at rest');
  let stopped = 0;
  const key = (code: string) => ({ code, key: code.slice(-1).toLowerCase(), target: null, preventDefault() {}, stopImmediatePropagation() { stopped++; } });
  L.onKey(key('KeyW'));
  assert.equal(stopped, 1, 'a flight key never reaches the game');
  let t = 1000;
  // 12 s at the lab's 150 m/s: some 1.8 km.
  for (let i = 0; i < 120; i++) L.flyStep((t += 100));
  assert.ok(L.pose.z < -1500 && Math.abs(L.pose.x) < 1e-6, `W flies along the look (yaw 0 looks down -z): ${L.pose.x}, ${L.pose.z}`);
  L.onKeyUp(key('KeyW'));
  L.onKey(key('KeyQ'));
  for (let i = 0; i < 40; i++) L.flyStep((t += 100));
  assert.ok(L.pose.y >= 452 - 1e-6, `Q flies down but never under the ground (2 m over it): ${L.pose.y}`);
  L.onKeyUp(key('KeyQ'));
  for (let i = 0; i < 60; i++) L.flyStep((t += 100));
  assert.ok(L.fly.moving < 0.05, 'let go, the flight comes to rest');
  assert.equal(teleports.length, 1, 'at rest 1.5 km or more from the player, the player is put under the camera once');
  L.lookBy(100, 0);
  assert.ok(Math.abs(L.pose.yaw - -0.25 * EDITOR_TUNE.cam.look) < 1e-9, "a drag turns the look at the editor's own feel");
  delete g.window;
  ok('flight');
}

// ---- 4d. the number field beside every slider
{
  // The pure parts: a typed number read and held to the range (never snapped to the step), and the field's own writing of a value.
  assert.equal(labTyped(' 0,5 ', 0, 1), 0.5, 'blanks trimmed, a comma read as a point');
  assert.equal(labTyped('7', 0, 2), 2, 'held to the top of the range');
  assert.equal(labTyped('-3', 0.05, 1), 0.05, 'and to its foot');
  assert.equal(labTyped('0.333', 0, 1), 0.333, 'finer than the step: kept as typed');
  for (const bad of ['', '  ', 'abc', '1..2', 'NaN', 'Infinity']) assert.equal(labTyped(bad, 0, 1), null, `"${bad}" is no number`);
  assert.deepEqual([labNumber(0.35, 0.01), labNumber(0.333, 0.01), labNumber(90, 5), labNumber(0.5, 0.01)], ['0.35', '0.333', '90', '0.50'], "the field writes the step's decimals, or a typed value's own");

  const g = globalThis as unknown as Record<string, unknown>;
  g.document = PAGE;
  g.window = { __debug: { clouds: () => ({ ready: true, march: { pass: { drewLast: true, recipe: { ready: true, curtain: false } } } }), teleport() {} }, addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  const box = PAGE.body.appendChild(new FakeEl('div'));
  L.dialsBox = box;
  // The cut's labels ("more = more of its label"), the erosions' keys beside their names, over every tab of the lab; cumulonimbus's page
  // among them, whose own the anvils are (the older one, which reads only with Storms off, says so).
  const seen = new Set<string>();
  for (const type of ['cumulus', 'cumulonimbus']) {
    L.sheetPick = type;
    for (const t of L.dialTabs() as { id: string }[]) {
      L.dialGroup = t.id;
      L.renderDials();
      for (const e of byClass(box, 'clab-label')) seen.add(e.textContent);
    }
  }
  L.sheetPick = 'cumulus';
  L.dialGroup = 'artistic/shape';
  L.renderDials();
  const labels = byClass(box, 'clab-label').map((e) => e.textContent);
  const SECTION6 = ['Fluffy to billowy', 'Cloud size (m)', 'Billow size (m)', 'Swirl size (m)', 'Swirl strength (m)', 'Carving (low erode)', 'Wispy edges (high erode)', 'Solidity', 'Heaps draw the edge', 'Groups gather the cover', 'Towers raise', 'Bases from the map', 'Soft base (m)', 'Thin below (m)', 'Wet thickens', 'Wet firms', 'Storms off: anvil spread', 'Storms off: anvil depth (m)', 'Anvil lean downwind (m)', 'Drift with the wind', 'Updraft (m/s)', 'Swirl drift', 'Shape drift', 'Shape rise', 'Billow drift', 'Billow rise', 'Outline flow', 'Outline flow size', 'Outline flow drift', 'Detail in shading'];
  for (const w of SECTION6) assert.ok(seen.has(w), `the lab shows "${w}" (it shows: ${[...seen].join(' | ')})`);
  assert.ok(labels.indexOf('Carving (low erode)') < labels.indexOf('Wispy edges (high erode)'), 'Carving before Wispy edges, as the brief orders them');
  // Every slider of the tab has its field, and every field its slider.
  const rows = byClass(box, 'clab-slider');
  assert.ok(rows.length >= 17 && rows.every((r) => r.children.some((c) => c.type === 'range') && r.children.some((c) => c.classList.contains('clab-num'))), 'a number field beside every slider');
  const key = 'tune.recipe.erodeLow';
  const d = cloudDialSet().groups.find((x) => x.title === 'His recipe')!.dials.find((x: Dial) => x.key === key) as NumberDial;
  const fieldOf = () => L.fields.get(key) as FakeEl;
  const rangeOf = (f: FakeEl) => f.parent!.children.find((c) => c.type === 'range')!;
  let f = fieldOf();
  assert.equal(f.value, dialNumber(d, RECIPE_TUNE.erodeLow), "the field shows the dial's value as the menu's box does");
  try {
    // Enter sets the typed value, the slider following.
    typeInto(f, '0.55');
    assert.equal(RECIPE_TUNE.erodeLow, RECIPE_START.erodeLow, 'typing alone sets nothing');
    assert.ok(f.classList.contains('clab-typed'), 'a field typed into and not yet set is marked');
    f.onkeydown!(enter);
    assert.equal(RECIPE_TUNE.erodeLow, 0.55, 'Enter sets it, through the dial\'s own setter');
    assert.deepEqual([rangeOf(f).value, f.value, f.classList.contains('clab-typed')], ['0.55', '0.55', false], 'the slider follows, the field shows what stands');
    // Leaving the field sets it too, held to the dial's range.
    typeInto(f, '9');
    PAGE.activeElement = null;
    f.onblur!();
    assert.equal(RECIPE_TUNE.erodeLow, d.max, `leaving the field sets it, held to the range's top (${d.max})`);
    assert.equal(f.value, dialNumber(d, d.max));
    // No number: nothing set, the field shows what stands.
    typeInto(f, 'abc');
    f.onkeydown!(enter);
    assert.deepEqual([RECIPE_TUNE.erodeLow, f.value], [d.max, dialNumber(d, d.max)], 'a word sets nothing and is put back');
    // Finer than the slider's step: set as typed, and shown so.
    typeInto(f, '0.333');
    f.onkeydown!(enter);
    assert.deepEqual([RECIPE_TUNE.erodeLow, f.value], [0.333, '0.333'], 'a value finer than the step is set and shown as typed');
    // The slider moving writes the field, and drops anything typed.
    typeInto(f, '1.5');
    const r = rangeOf(f);
    r.value = '0.7';
    r.oninput!();
    assert.deepEqual([f.value, L.drafts.has(key)], ['0.70', false], 'the slider moving writes the field and wins over what was typed');
    r.onchange!();
    assert.equal(RECIPE_TUNE.erodeLow, 0.7, 'and sets the dial where it stops');
    // Escape puts the field back.
    typeInto(f, '1.9');
    f.onkeydown!(escape);
    assert.deepEqual([RECIPE_TUNE.erodeLow, f.value, L.drafts.has(key)], [0.7, '0.70', false], 'Escape puts the field back and sets nothing');
    // What is typed survives the tab's redraw (its blur fired as the field went), and the new field has the focus back.
    typeInto(f, '1.25');
    L.renderDials();
    const f2 = fieldOf();
    assert.notEqual(f2, f, 'the redraw made the field again');
    assert.deepEqual([f2.value, f2.classList.contains('clab-typed'), RECIPE_TUNE.erodeLow], ['1.25', true, 0.7], 'what he typed is in the new field and nothing was set by the redraw');
    assert.equal(PAGE.activeElement, f2, 'the field he was typing in has the focus back');
    // ...and the whole panel's (a step finishing while he types draws it all again).
    L.root = PAGE.body.appendChild(new FakeEl('div'));
    L.renderPanel();
    const f3 = fieldOf();
    assert.ok(f3 !== f2 && f3.isConnected, 'the panel drew the field again');
    assert.deepEqual([f3.value, RECIPE_TUNE.erodeLow, PAGE.activeElement === f3], ['1.25', 0.7, true], 'still his, still focused, still not set');
    f3.onkeydown!(enter);
    assert.equal(RECIPE_TUNE.erodeLow, 1.25, 'and Enter sets it');
    // Leaving the field for anything else (a click elsewhere) sets what it holds.
    typeInto(f3, '0.4');
    const other = byClass(L.root, 'clab-b')[0];
    other.focus();
    assert.equal(RECIPE_TUNE.erodeLow, 0.4, 'leaving the field for another control sets it');
    // A slider that is not a dial: the Cover, held to its own range (0.05 to 1). Its step is refused here (busy), the value is kept.
    const cover = L.fields.get('lab.cover') as FakeEl;
    assert.ok(cover && cover.isConnected, "the Cover's slider has its field");
    L.busy = true;
    typeInto(cover, '0.01');
    cover.onkeydown!(enter);
    assert.equal(L.state.cover, 0.05, "a typed cover is held to the Cover's range");
    L.busy = false;
    // Every slider of the panel has its field: the Cover, Distance, Field of view, the sun's, the photo's and the dials'.
    for (const k of ['lab.cover', 'lab.zoom', 'lab.fov', 'lab.rot', 'lab.photoSize']) assert.ok((L.fields.get(k) as FakeEl)?.isConnected, `${k} has its field`);
  } finally {
    RECIPE_TUNE.erodeLow = RECIPE_START.erodeLow;
    PAGE.activeElement = null;
    PAGE.body.children = [];
    delete g.window;
    delete g.document;
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
  ok('typed values');
}

// ---- 4e. Defaults: every dial of every tab back to its start, the view, the sun and the quality as they stand
{
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = PAGE;
  const asked: unknown[] = [];
  g.window = { __debug: { clouds: (o?: unknown) => (o === undefined ? { ready: true, march: { pass: { drewLast: true, recipe: { ready: true, curtain: false } } } } : (asked.push(o), { said: ['ok'] })), teleport() {} }, addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  const set = cloudDialSet();
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => set, heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  const start = (d: Dial) => dialStart(set, d);
  const labDials = labGroupsOf(set).flatMap((x) => x.dials);
  assert.deepEqual(labGroupsOf(set).map((x) => x.title), ['Type sheets', 'The scale', 'The situations', 'Storms', 'The hero storm', 'The light by depth', 'Ships and bolts on the clouds', 'His recipe', 'The look', 'The clouds give way', 'A stuck frame', 'The march', 'Cloud shadows'], "the groups of the one list the lab shows, in the list's order (which tab each slider stands on is its own mark)");
  const mapWas = CLOUD_MAP_TUNE.towerStorm;
  const traceShipped = set.shipped.get('tune.march.trace') as number;
  try {
    // Two dials of each group moved through their own setters (the first and the last: the dilation, ...),
    // and one the lab does not show (the map's tune, the menu's).
    for (const grp of labGroupsOf(set)) {
      for (const d of [grp.dials[0], grp.dials[grp.dials.length - 1]]) {
        if (d.kind !== 'number' || d.key === 'tune.march.trace') continue;
        const v = d.min + 0.37 * (d.max - d.min);
        d.set(v === start(d) ? d.max : v);
        assert.notEqual(d.get(), start(d), `${d.key} moved for the test`);
      }
    }
    assert.notEqual(RECIPE_TUNE.dilate, RECIPE_START.dilate, 'the dilation among them (it bakes again)');
    CLOUD_MAP_TUNE.towerStorm = mapWas === 0.8 ? 0.6 : 0.8;
    // Best possible stands: its trace is held at 1 and the give-way off, and leaving it gives back 0.5 and his own switch, off.
    L.state.quality = 'best';
    tuneMarch({ trace: 1 });
    tuneDyn({ on: 0 });
    L.bestBack = new Map([['tune.march.trace', { v: 0.5, on: true }], ['tune.give.on', { v: 'off', on: true }]]);
    L.state = { ...L.state, light: 'back', lowDeg: 12, rot: 33, zoom: 1.7, fov: 47, camera: 'above', cover: 0.22, type: 'towering' };
    const stateWas = JSON.stringify(L.state);
    // A value typed and not set.
    L.drafts.set('tune.recipe.erodeHigh', '1.9');
    // The button at the panel's top.
    L.root = PAGE.body.appendChild(new FakeEl('div'));
    L.dialsBox = null;
    L.renderPanel();
    const head = (L.root as FakeEl).children[0];
    const btn = head.all().find((e) => e.tagName === 'BUTTON' && e.textContent === 'Defaults');
    assert.ok(btn && (L.root as FakeEl).children.indexOf(head) === 0, 'Defaults stands at the top of the panel, in its head');
    btn!.onclick!();
    await settled(L);
    for (const d of labDials) {
      if (d.key === 'tune.march.trace' || d.key === 'tune.give.on') continue;
      assert.equal(d.get(), start(d), `${d.key} back to its start`);
    }
    assert.ok(CLOUD_TUNE.trace === 1 && DYN_TUNE.on === 0, "best possible's own dials still stand while it does (the quality untouched)");
    assert.deepEqual([L.bestBack.get('tune.march.trace'), L.bestBack.get('tune.give.on')], [{ v: traceShipped, on: false }, { v: 'on', on: false }], 'and leaving it gives back their starts, the switch on');
    assert.notEqual(CLOUD_MAP_TUNE.towerStorm, mapWas, "the map's tune is the debug menu's, untouched");
    assert.equal(JSON.stringify(L.state), stateWas, 'the cloud, its cover, the camera, the sun and the quality as they stood');
    assert.equal(L.drafts.size, 0, 'what was typed and not set is dropped');
    assert.equal(L.dialLine(), '', 'nothing moved: the copied line is empty (best possible\'s own left out)');
    assert.ok(/every dial back to its start/.test(L.statusLine.textContent), `the status line says so: ${L.statusLine.textContent}`);
    assert.equal(asked.length, 0, 'nothing laid, nothing framed: the stage stands');
    // Pressed again, nothing had moved.
    btn!.onclick!();
    await settled(L);
    assert.ok(/every dial stood at its start/.test(L.statusLine.textContent), `pressed again: ${L.statusLine.textContent}`);
  } finally {
    CLOUD_STARTS.free('trace');
    GIVE_STARTS.free('on');
    CLOUD_MAP_TUNE.towerStorm = mapWas;
    for (const d of labDials) {
      const s = start(d);
      if (d.kind === 'number' && typeof s === 'number' && d.get() !== s) d.set(s);
    }
    PAGE.activeElement = null;
    PAGE.body.children = [];
    delete g.window;
    delete g.document;
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
  ok('defaults');
}

// ---- 4f. the lab-and-menu build: ↶ and ↺ on every slider, Ctrl+Z and Ctrl+Y, the place picker, and Keep this sky with its Pin
{
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = PAGE;
  const asked: unknown[] = [];
  const debugCalls: string[] = [];
  g.window = { __debug: { clouds: (o?: unknown) => (o === undefined ? { ready: true, march: { pass: { drewLast: true, recipe: { ready: true, curtain: false } } } } : (asked.push(o), { said: ['ok'] })), teleport: (...a: unknown[]) => debugCalls.push(`teleport(${a.join(', ')})`), sky: () => 'ok', weather: () => 'ok', exposure: () => Promise.resolve({ held: null }), god: () => ({ on: false }) }, addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  const set = cloudDialSet();
  const pinned: (string | null)[] = [];
  let pinNow: string | null = null;
  const lab = new CloudLab({
    camera: () => new THREE.PerspectiveCamera(),
    playerAt: () => [0, 0, 0],
    cloudDials: () => set,
    heightAt: () => 0,
    swgToWorld: (x, z) => [x, z],
    planetId: () => 'naboo',
    inWorld: () => true,
    placesOf: async (w) => (w === 'naboo' ? [{ name: 'Theed', x: -4856, z: 4162, kind: 'city' }, { name: 'Theed Starport', x: -4860, z: 4170, kind: 'starport' }] : []),
    keptPin: () => pinNow,
    pinKept: (a) => (pinned.push(a), (pinNow = a), a ? 'the kept sky pinned' : 'unpinned'),
  });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  L.before = { god: false, lowDeg: 3, cloudsOn: true, at: [10, 20, 30], planet: 'naboo', eyeHeld: false };
  const box = PAGE.body.appendChild(new FakeEl('div'));
  L.dialsBox = box;
  L.dialGroup = 'artistic/shape';
  L.renderDials();
  const key = 'tune.recipe.erodeHigh';
  const d = set.groups.find((x) => x.title === 'His recipe')!.dials.find((x: Dial) => x.key === key) as NumberDial;
  const rowOf = () => (L.fields.get(key) as FakeEl).parent!;
  const btn = (cls: string) => rowOf().children.find((c) => c.classList.contains(cls))!;
  const slide = (v: number) => {
    const r = rowOf().children.find((c) => c.type === 'range')!;
    r.value = String(v);
    r.oninput?.();
    r.onchange!();
  };
  try {
    ok('the lab history test set up');
    const settle = () => L.history.settle(performance.now() + 10_000);
    assert.ok(btn('clab-back') && btn('clab-reset'), 'every slider has its ↶ and its ↺');
    // The proof: a slider moved three times, undone twice, reset.
    slide(0.4);
    settle();
    slide(0.5);
    settle();
    slide(0.6);
    settle();
    assert.equal(RECIPE_TUNE.erodeHigh, 0.6, 'moved three times');
    assert.equal(L.history.undone.length, 3, 'three steps');
    btn('clab-back').onclick!();
    assert.equal(RECIPE_TUNE.erodeHigh, 0.5, '↶ once: its value before its last change');
    btn('clab-back').onclick!();
    assert.equal(RECIPE_TUNE.erodeHigh, 0.4, '↶ twice: the one before');
    btn('clab-reset').onclick!();
    assert.equal(RECIPE_TUNE.erodeHigh, RECIPE_START.erodeHigh, '↺: back to its start (the cut\'s own)');
    // Ctrl+Z (the key the lab's, not the game's) takes the reset back; Ctrl+Y does it again.
    let stopped = 0;
    const ctrl = (code: string, shift = false) => ({ code, key: code.slice(-1).toLowerCase(), ctrlKey: true, shiftKey: shift, altKey: false, metaKey: false, target: null, preventDefault() {}, stopImmediatePropagation() { stopped++; } });
    L.onKey(ctrl('KeyZ'));
    assert.ok(RECIPE_TUNE.erodeHigh === 0.4 && stopped === 1, `Ctrl+Z takes the reset back (${RECIPE_TUNE.erodeHigh})`);
    L.onKey(ctrl('KeyY'));
    assert.equal(RECIPE_TUNE.erodeHigh, RECIPE_START.erodeHigh, 'Ctrl+Y does it again');
    L.onKey(ctrl('KeyZ'));
    L.onKey(ctrl('KeyZ', true));
    assert.equal(RECIPE_TUNE.erodeHigh, RECIPE_START.erodeHigh, 'Ctrl+Shift+Z is redo too');
    // A number typed in a field: Ctrl+Z there is the field's own (the lab leaves it).
    const field = L.fields.get(key) as FakeEl;
    const typedZ = { ...ctrl('KeyZ'), target: field };
    stopped = 0;
    L.onKey(typedZ);
    assert.equal(stopped, 0, "Ctrl+Z in a number field being typed in is the field's own");
    // A sheet's situation: its ↺ is the clear, and the history steps through the change it keeps.
    L.sheetPick = 'cumulus';
    L.situationPick = 'evening';
    L.renderDials();
    const sk = 'tune.sheets.cumulus.evening.erodeHigh';
    const sf = L.fields.get(sk) as FakeEl;
    assert.ok(sf?.isConnected, "the evening page's Wispy edges slider is drawn from the one list");
    const sr = sf.parent!.children.find((c) => c.type === 'range')!;
    sr.value = String(RECIPE_TUNE.erodeHigh + 0.2);
    sr.onchange!();
    settle();
    const sd = set.groups.find((x) => x.title === 'Type sheets')!.dials.find((x: Dial) => x.key === sk) as NumberDial;
    assert.ok(sd.hold!.moved() && Math.abs(sd.hold!.value() - 0.2) < 1e-9, 'the situation keeps the change (+0.2)');
    const labels = byClass(box, 'clab-label').map((e) => e.textContent);
    assert.ok(labels.includes('• Wispy edges (high erode)'), `the held dial marked • (${labels.slice(0, 6).join(' | ')})`);
    assert.ok(byClass(box, 'clab-note').some((n) => /Not in Evening: Updraft \(m\/s\)/.test(n.textContent) && /Not in Evening: Stretch along the layer's axis/.test(byClass(box, 'clab-note').map((x) => x.textContent).join('\n'))), "the refusals and their reasons stand beside the page's dials");
    (L.fields.get(sk) as FakeEl).parent!.children.find((c) => c.classList.contains('clab-reset'))!.onclick!();
    assert.ok(!sd.hold!.moved(), "↺ on a situation's slider clears its change (back to the base)");
    L.undoRedo(false);
    assert.ok(sd.hold!.moved() && Math.abs(sd.hold!.value() - 0.2) < 1e-9, 'Ctrl+Z puts the change back');
    // Defaults is one step Ctrl+Z takes back whole.
    RECIPE_TUNE.erodeLow = 0.5;
    await L.defaults();
    assert.ok(!sd.hold!.moved() && RECIPE_TUNE.erodeLow === RECIPE_START.erodeLow, 'Defaults clears every dial and sheet');
    L.undoRedo(false);
    assert.ok(sd.hold!.moved() && RECIPE_TUNE.erodeLow === 0.5, 'and one Ctrl+Z puts them all back');
    await L.defaults();
    // The place picker: Here and the quiet stage as buttons, a world and its own named places (the host's, the map's list).
    // (Opening the lab lists the world he stands on; here, as the opening would set it.)
    L.placeWorld = 'naboo';
    L.root = PAGE.body.appendChild(new FakeEl('div'));
    L.renderPanel();
    const root = L.root as FakeEl;
    const buttons = root.all().filter((e) => e.tagName === 'BUTTON').map((e) => e.textContent);
    assert.ok(['Here', 'Quiet stage', 'Keep this sky', "Back to the world's sky", 'Defaults', '↶', '↷'].every((b) => buttons.includes(b)), `the panel has the place's buttons and the leave row (${buttons.slice(0, 12).join(' | ')})`);
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    const sel = root.all().find((e) => e.classList.contains('clab-place'))!;
    const opts = sel.all().filter((e) => e.tagName === 'OPTION').map((e) => e.textContent);
    assert.ok(opts.includes('Theed') && opts.includes('Theed Starport') && sel.all().some((e) => e.tagName === 'OPTGROUP' && (e as Any).label === 'Cities'), `the world's places listed in the map's sections (${opts.join(', ')})`);
    // Keep this sky, pinned: the lab's layer, its dials and sheets kept for play; best possible's march dials left out.
    L.state.type = 'cumulus';
    L.state.cover = 0.15;
    L.state.base = 1000;
    L.state.thickness = 1500;
    L.state.mix = '';
    L.state.quality = 'best';
    L.bestBack = new Map([['tune.march.trace', { v: 0.5, on: true }], ['tune.give.on', { v: 'on', on: false }]]);
    tuneMarch({ trace: 1 });
    tuneDyn({ on: 0 });
    RECIPE_TUNE.erodeLow = 0.44;
    asked.length = 0;
    const said = L.closeLab(true, true) as string;
    const kept = asked.find((o) => (o as Any)?.keep) as Any;
    assert.ok(kept && kept.keep.layers[0].name === 'lab' && kept.keep.layers[0].cover[0] === 0.15 && kept.keep.layers[0].types[0] === 'cumulus', `Keep lays the lab's layer for play: ${JSON.stringify(kept?.keep?.layers?.[0])}`);
    assert.ok(kept.keep.tune.recipe?.erodeLow === 0.44 && !kept.keep.tune.march?.trace && !kept.keep.tune.give, "its dials kept, best possible's own left out (never a sky kept with the give-way off)");
    assert.ok(!('level' in kept.keep) && !('weather' in kept.keep) && !('hour' in kept.keep) && !('camera' in kept.keep), 'never the held clock, the hour, the camera');
    assert.ok(CLOUD_TUNE.trace === 0.5 && DYN_TUNE.on === 1 && !GIVE_STARTS.holds('on'), "best possible's march dials and the give-way's switch given back to the game's");
    assert.ok(pinned.length === 1 && /^\{ keep: /.test(String(pinned[0])) && said.includes('kept for play') && said.includes('the kept sky pinned'), `pinned through the menu's store: ${said}`);
    assert.ok(debugCalls.includes('teleport(10, 30)'), 'and back where he stood');
    ok('lab undo, reset, place picker, keep');
  } finally {
    CLOUD_STARTS.free('trace');
    GIVE_STARTS.free('on');
    Object.assign(RECIPE_TUNE, RECIPE_START);
    const { clearSheets: clear } = await import('../../../src/sky/clouds/cloudSheets.ts');
    clear();
    PAGE.activeElement = null;
    PAGE.body.children = [];
    delete g.window;
    delete g.document;
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
}

// ---- 4g. the check of step 3: the Storms tab's minutes follow Storm lifetime at once, and a storm stood from the console goes as the lab
// closes (Keep this sky too)
{
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = PAGE;
  const asked: unknown[] = [];
  g.window = { __debug: { clouds: (o?: unknown) => (o === undefined ? { ready: true, march: { pass: { drewLast: true, recipe: { ready: true, curtain: false } } } } : (asked.push(o), { said: ['ok'] })), teleport: () => 'ok', sky: () => 'ok', weather: () => 'ok', exposure: () => Promise.resolve({ held: null }), god: () => ({ on: false }) }, addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  const { STORM_TUNE, STORM_START } = await import('../../../src/sky/clouds/cloudStorm.ts');
  const { STORM_STAND } = await import('../../../src/sky/clouds/cloudStormTable.ts');
  const set = cloudDialSet();
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => set, heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'naboo', inWorld: () => true });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  L.before = { god: false, lowDeg: 3, cloudsOn: true, at: [10, 20, 30], planet: 'naboo', eyeHeld: false };
  const box = PAGE.body.appendChild(new FakeEl('div'));
  L.dialsBox = box;
  L.dialGroup = 'artistic/storms';
  L.renderDials();
  try {
    // The words after each part's number (the minutes at the lifetime now), read off the drawn rows.
    const unitOf = (k: string): string => ((L.fields.get(k) as FakeEl).parent!.children.find((c) => c.classList.contains('clab-val'))?.textContent ?? '');
    const parts = ['tune.storms.grow', 'tune.storms.rainOut', 'tune.storms.linger', 'tune.storms.hold', 'tune.storms.rainIn'];
    const before = parts.map(unitOf);
    assert.ok(before.every((u) => / at 130$/.test(u)), `each part shows its minutes at the lifetime's 130 (${before.join(' | ')})`);
    // Storm lifetime moved to 20 by its slider (let go): every part's minutes are at 20 at once, with no redraw of the tab.
    const life = (L.fields.get('tune.storms.life') as FakeEl).parent!.children.find((c) => c.type === 'range')!;
    life.value = '20';
    life.oninput?.();
    life.onchange!();
    const after = parts.map(unitOf);
    assert.ok(STORM_TUNE.life === 20 && after.every((u) => / at 20$/.test(u)) && after[0] === `${Math.round((20 * STORM_TUNE.grow) / (STORM_TUNE.grow + STORM_TUNE.rainOut + STORM_TUNE.linger))} min at 20`, `every part's minutes follow Storm lifetime when it is set (${after.join(' | ')})`);
    // One part moved: the others' minutes (their weights normalised over the three) follow it too.
    const grow = (L.fields.get('tune.storms.grow') as FakeEl).parent!.children.find((c) => c.type === 'range')!;
    grow.value = '0.8';
    grow.onchange!();
    const lingerNow = unitOf('tune.storms.linger');
    assert.equal(lingerNow, `${Math.round((20 * STORM_TUNE.linger) / (STORM_TUNE.grow + STORM_TUNE.rainOut + STORM_TUNE.linger))} min at 20`, `moving one part moves the others' minutes (${lingerNow})`);
    // A storm stood by hand, its buttons on the Storms tab over the hero storm's sliders. Shape picks whose it is, Stand it where; nothing is stood by a pick alone.
    const press = (label: string): void => {
      const b = box.all().find((e) => e.tagName === 'BUTTON' && e.textContent === label);
      assert.ok(b, `a button "${label}" on ${L.dialGroup}`);
      b!.onclick!();
    };
    const lit = (): string[] => box.all().filter((e) => e.tagName === 'BUTTON' && e.classList.contains('clab-on')).map((e) => e.textContent);
    const rowOf = (t: string): string[] => box.all().filter((e) => e.tagName === 'BUTTON').map((e) => e.textContent).filter((w) => w.includes(t));
    // (The stage of the Storm type here, which holds a storm layer of its own; a sky with none, after.)
    const typeWas = L.state.type as string;
    L.state.type = 'cumulonimbus';
    {
      STORM_STAND.fill(0);
      L.stormShape = 0;
      L.dialGroup = 'artistic/storms';
      L.renderDials();
      assert.deepEqual([rowOf('Our own'), rowOf('Large'), rowOf('ahead'), rowOf('Overhead'), rowOf('Let it go')], [['Our own'], ['Large storm'], ['20 km ahead', '40 km ahead', '80 km ahead'], ['Overhead'], ['Let it go']], 'the Storms tab: Shape, Stand it and Let it go');
      assert.equal(L.stormLine.textContent, 'No storm stands by hand.');
      const words = box.all().map((e) => e.textContent);
      assert.ok(words.indexOf('Shape') < words.indexOf('Whose tower') && words.indexOf('Whose tower') > 0, "the hero storm's sliders show nothing until one stands, so its buttons come first");
      asked.length = 0;
      press('Large storm');
      assert.ok(asked.length === 0 && lit().includes('Large storm'), 'a shape picked with none standing stands none');
      press('40 km ahead');
      assert.deepEqual(asked.pop(), { storm: { km: 40, age: 0.35, shape: 'large-storm' } }, 'it is stood 40 km the way the camera looks, in the shape picked, at Storm age');
      // (The console answers here by a stand-in: the storm's own record written as `standStorm` writes it.)
      STORM_STAND.set([1, 2, 0, 0, 0.35, 1, 0, 1]);
      L.renderDials();
      assert.ok(/^Our own storm stands: /.test(L.stormLine.textContent) && lit().includes('40 km ahead') && lit().includes('Large storm'), `until its programs land the line says what stands meanwhile (${L.stormLine.textContent})`);
      press('Our own');
      assert.deepEqual(asked.pop(), { storm: { at: 'there', age: 0.35 } }, 'another shape picked while one stands takes its place');
      STORM_STAND[7] = 0;
      L.renderDials();
      assert.equal(L.stormLine.textContent, 'Our own storm stands.');
      press('Overhead');
      assert.deepEqual(asked.pop(), { storm: { km: 0, age: 0.35 } });
      L.knobs.get('lab.storm.age').set(0.6);
      assert.equal(STORM_STAND[4], 0.6, 'Storm age moves the storm that stands');
      // Let its life run: held to start; on, the storm lives on from where it was held, its slider and its number with it, and past its end it is born again; our own by
      // Storm lifetime (20 here), a made one by its own clock.
      const row = (L.fields.get('lab.storm.age') as FakeEl).parent!;
      L.stormStep(1);
      assert.ok(STORM_STAND[4] === 0.6 && L.knobs.get('lab.storm.run').get() === 0, 'held to start');
      L.knobs.get('lab.storm.run').set(2);
      L.stormStep(0.5);
      assert.ok(Math.abs(STORM_STAND[4] - 0.65) < 1e-9 && L.stormAge === STORM_STAND[4], `two minutes a second for half a second is a twentieth of a life of 20 (${STORM_STAND[4]})`);
      for (let i = 0; i < 8; i++) L.stormStep(0.5);
      assert.ok(STORM_STAND[4] < 0.11 && STORM_STAND[0] === 1, `and past its end it is born again (${STORM_STAND[4].toFixed(3)})`);
      STORM_STAND[7] = 1;
      STORM_STAND[4] = 0.35;
      const { HERO_AGE } = await import('../../../src/sky/clouds/cloudHero.ts');
      L.stormStep(0.5);
      const m = HERO_AGE[4];
      L.stormStep(0.5);
      assert.ok(Math.abs(HERO_AGE[4] - m - 1) < 1e-9 && STORM_STAND[4] > 0.35 && STORM_STAND[4] < 0.38, `a made storm's minute is its own clock's (${m.toFixed(2)} to ${HERO_AGE[4].toFixed(2)}, ${STORM_STAND[4].toFixed(4)} of its life)`);
      L.stormShow();
      const [shown, slid] = [(L.fields.get('lab.storm.age') as FakeEl).value, row.children.find((c) => c.type === 'range')!.value];
      assert.ok(Math.abs(Number(shown) - STORM_STAND[4]) < 1e-3 && Number(slid) === STORM_STAND[4], `its number and its slider go with it (${shown}, ${slid})`);
      {
        // By the lab's own loop: a frame's own length, a tab come back to no more than a quarter of a second.
        const [raf, opened] = [(globalThis as Any).requestAnimationFrame, L.open];
        let next: (t: number) => void = () => {};
        (globalThis as Any).requestAnimationFrame = (f: (t: number) => void): number => ((next = f), 0);
        L.open = true;
        L.lastFrame = 0;
        L.loop();
        const at = HERO_AGE[4];
        next(5000);
        const still = HERO_AGE[4];
        next(5100);
        const one = HERO_AGE[4];
        next(65_100);
        assert.ok(still === at && Math.abs(one - at - 0.2) < 1e-9 && Math.abs(HERO_AGE[4] - one - 0.5) < 1e-9, `each frame of the lab carries it on by its own length (${(one - at).toFixed(3)} minutes in a tenth of a second at two a second), and a minute away by no more than a quarter of a second`);
        [L.open, L.lastFrame, L.lastStep] = [opened, 0, 0];
        (globalThis as Any).requestAnimationFrame = raf;
      }
      STORM_STAND[7] = 0;
      L.knobs.get('lab.storm.run').set(0);
      L.knobs.get('lab.storm.age').set(0.35);
      press('Let it go');
      assert.deepEqual(asked.pop(), { storm: null });
    }
    // Over a sky with no storm layer (the lab opens on cumulus) the buttons work by themselves: a storm layer of the lab's own is laid after the type's, with no
    // cloud of its own and no storm born at any level, and the storm stood in it once the run has read it.
    {
      const { STORM_IN, STORM_IN_FLOATS, stormLayerRowsInto } = await import('../../../src/sky/clouds/cloudStormTable.ts');
      const { STORM_ONLY } = await import('../../../src/sky/clouds/cloudStorm.ts');
      const { cleanLayer } = await import('../../../src/sky/clouds/cloudLayers.ts');
      const { labSky } = await import('../../../src/lab/labMath.ts');
      L.state.type = 'cumulus';
      STORM_STAND.fill(0);
      L.renderDials();
      asked.length = 0;
      press('20 km ahead');
      while (L.busy) await new Promise((r) => setImmediate(r));
      const laid = asked.find((o) => (o as Any).layers) as { layers: Any[] };
      assert.deepEqual([asked.indexOf(laid), laid.layers.map((l) => l.types), asked.filter((o) => 'storm' in (o as Any))], [0, [['cumulus'], ['cumulonimbus']], [{ storm: { km: 20, age: 0.35 } }]], 'the storm layer first, then the storm');
      assert.deepEqual(laid.layers[0], labLayer(labTypeOf('cumulus')), "the stage's own cloud is as it was");
      const deck = cleanLayer(laid.layers[1], null);
      const was = [...STORM_IN];
      stormLayerRowsInto(deck, 1);
      const row = STORM_IN.subarray(STORM_IN_FLOATS, 2 * STORM_IN_FLOATS);
      assert.ok(STORM_ONLY[1] === 1 && row[0] === 1 && row.subarray(8, 13).every((v) => v === 0), 'it is drawn by its storms alone, may hold one, and none is born there at any level');
      STORM_IN.set(was);
      STORM_ONLY[1] = 0;
      // It is laid once, stays with the storm as the type changes, and goes with it; never kept with a sky, and never laid with no storm.
      STORM_STAND.set([1, 1, 0, 0, 0.35, 1, 0, 0]);
      L.renderDials();
      asked.length = 0;
      press('40 km ahead');
      assert.deepEqual(asked, [{ storm: { km: 40, age: 0.35 } }], 'one standing already: only its place moves');
      const skies = async (type: string): Promise<unknown[]> => {
        L.state.type = type;
        L.stepGen = L.gen;
        asked.length = 0;
        await L.layType();
        return asked.map((o) => ('storm' in (o as Any) ? 'storm let go' : (o as { layers: Any[] }).layers.map((l) => l.types[0]).join(' and ')));
      };
      assert.deepEqual(await skies('stratus'), ['stratus and cumulonimbus'], 'another type: the storm stays in its layer');
      assert.deepEqual(await skies('cumulonimbus'), ['storm let go', 'cumulonimbus'], 'the Storm type is its own storm layer: the storm goes');
      STORM_STAND.fill(0);
      assert.deepEqual(await skies('cumulus'), ['cumulus'], 'none standing: the type alone');
      assert.equal(L.keptSkyNow().layers.length, 1, 'a kept sky has no storm layer of the lab\'s');
      assert.equal(labSky(labLayer(labTypeOf('cumulonimbus')), true).length, 1);
      L.state.type = typeWas;
      L.renderDials();
    }
    // The hero's dials are never kept with a sky, though every other tab's are; Copy line has them.
    const { HERO_TUNE } = await import('../../../src/sky/clouds/cloudHero.ts');
    set.groups.flatMap((x) => x.dials).filter((d): d is Dial & { kind: 'number' } => d.key === 'tune.hero.carving').forEach((d) => d.set(0.4));
    assert.ok(HERO_TUNE.carving === 0.4 && L.keptSkyNow().tune.hero === undefined && L.keptSkyNow().tune.storms?.life === 20 && L.dialLine().includes('hero: { carving: 0.4 }'), `the kept sky leaves the hero storm's dials out (${L.dialLine()})`);
    HERO_TUNE.carving = 0.15;
    // A storm stood from the console while the lab is open (not by its buttons): Keep this sky lets it go as the lab closes.
    STORM_STAND[0] = 1;
    asked.length = 0;
    L.closeLab(true);
    assert.ok(asked.some((o) => JSON.stringify(o) === '{"storm":null}'), `a storm stood from the console goes as the lab closes, Keep this sky too (${asked.map((o) => JSON.stringify(o)).slice(0, 6).join(' ')})`);
    ok("storms tab minutes, the storm's shape and place, a console storm at the close");
  } finally {
    Object.assign(STORM_TUNE, STORM_START);
    STORM_STAND.set([0, 0, 0, 0, 0.3, 1, 0, 0]);
    PAGE.activeElement = null;
    PAGE.body.children = [];
    delete g.window;
    delete g.document;
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
}

// ---- 5. the kept state
{
  assert.deepEqual(readLabState(null), LAB_DEFAULTS, 'nothing kept: the defaults');
  assert.deepEqual(readLabState('nonsense'), LAB_DEFAULTS, 'a word: the defaults');
  const s = readLabState({ type: 'cirrus', camera: 'above', light: 'back', quality: 'best', zoom: 2, fov: 45, heap: 3, panel: false, photoCode: 'CI1-CI6', stageX: 100 });
  assert.deepEqual([s.type, s.camera, s.light, s.quality, s.zoom, s.fov, s.heap, s.panel, s.photoCode, s.stageX], ['cirrus', 'above', 'back', 'best', 2, 45, 3, false, 'CI1-CI6', 100]);
  const bad = readLabState({ type: 'fog', camera: 'sideways', zoom: 99, fov: -1, quality: 'ultra', lowDeg: Number.NaN, stageX: 1e9, panel: 'yes' });
  assert.deepEqual([bad.type, bad.camera, bad.zoom, bad.fov, bad.quality, bad.lowDeg, bad.stageX, bad.panel], [LAB_DEFAULTS.type, LAB_DEFAULTS.camera, LAB_DEFAULTS.zoom, LAB_DEFAULTS.fov, LAB_DEFAULTS.quality, LAB_DEFAULTS.lowDeg, LAB_DEFAULTS.stageX, LAB_DEFAULTS.panel], 'anything out of range or of a wrong kind: the default');
  // The layer's own base and thickness (his recipe's presets): -1 the type's own, a height kept, anything else the default.
  assert.deepEqual([LAB_DEFAULTS.base, LAB_DEFAULTS.thickness], [-1, -1], "the type's own base and thickness to start");
  const kept = readLabState({ base: 1500, thickness: 3500 });
  assert.deepEqual([kept.base, kept.thickness], [1500, 3500], 'his layer kept');
  const off = readLabState({ base: -5, thickness: 'tall' });
  assert.deepEqual([off.base, off.thickness], [-1, -1], 'a wrong base or thickness: the type\'s own');
  ok('state');
}

// ---- 6. the options' rows (none since the one model) and the cut's presets
{
  // The density model's row went with the second model (the owner chose one, 2 December); the Shape row (Guerrilla's body or his
  // recipe) went with its F flip when his recipe became the low clouds' one model (3 December). No row stands; the section holds
  // the presets, his recipe's and the high clouds', so nothing hides it any more.
  assert.deepEqual(LAB_OPTIONS.map((o) => o.id), [], 'no option row stands (the Shape row went with its switch)');
  const lab = read('src/lab/cloudLab.ts');
  assert.ok(!/optionsSec/.test(lab) && LAB_RECIPE_PRESETS.length > 0 && LAB_ICE_PRESETS.length > 0, "the presets' section always shows: it has two rows of buttons");
  assert.ok(!/flipPair|k === 'f'/.test(lab), 'the F flip went with the Shape row');
  const { recipeCutRowInto, recipeCutOf, RECIPE_CUT_N } = await import('../../../src/sky/clouds/cloudRecipe.ts');
  const { HIS_SKY_COVER } = await import('../../../src/lab/labMath.ts');
  const g = globalThis as unknown as Record<string, unknown>;
  const calls: unknown[] = [];
  g.window = { __debug: { clouds: (o?: unknown) => (o === undefined ? { ready: true, march: { pass: { drewLast: true, recipe: { ready: true, curtain: false } } } } : (calls.push(o), { said: ['ok'] })) }, addEventListener() {}, removeEventListener() {} };
  g.document = { getElementById: () => null, querySelector: () => null };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  assert.deepEqual(LAB_RECIPE_PRESETS.map((p) => p.id), ['his-sky', 'single', 'towers'], 'His sky, Single clouds and Towers');
  // His sky: the anchor (the heaps ignored, every column the whole layer, cumulus at his layer at the cover whose cut is his own).
  const his = labPresetOf('his-sky')!;
  assert.deepEqual(his.layer, { types: ['cumulus'], base: 1500, thickness: 3500 }, 'His sky: cumulus at his 1,500 to 5,000 m');
  assert.deepEqual(his.recipe, { heapsDraw: 0, groupsGather: 1, towersRaise: 0, baseFromMap: 0 }, 'His sky: the heaps drawing nothing, no tower raising a column, every column on the layer base (his), its cover gathered by the groups as the build before laid it');
  const row = new Float64Array(RECIPE_CUT_N);
  recipeCutRowInto(0.3, row);
  const cut = recipeCutOf({ k: (v: number) => v, add: (a: number, b: number) => a + b, sub: (a: number, b: number) => a - b, mul: (a: number, b: number) => a * b, div: (a: number, b: number) => a / b, min: Math.min, max: Math.max, pow: Math.pow, clamp01: (a: number) => Math.min(1, Math.max(0, a)), smoothstep: (_a: number, _b: number, x: number) => x, mix: (a: number, b: number, t: number) => a + (b - a) * t }, HIS_SKY_COVER, Math.floor, (i) => [row[i], row[i + 1]]);
  assert.ok(his.cover === HIS_SKY_COVER && Math.abs(cut - 0.12) < 1e-9 && HIS_SKY_COVER > 0.99, `His sky's cover (${HIS_SKY_COVER.toFixed(4)}) is the one whose calibrated cut is his own at his coverage 0.35 (${cut.toFixed(4)})`);
  // Single clouds (the role swap): a fair cumulus alone at its own layer at a low cover, as in his (only the noise's highest crests
  // clear the cut), every dial at its start (the heaps drawing nothing), framed toward the nearest cloud the cut draws.
  const one = labPresetOf('single')!;
  const cu = labTypeOf('cumulus');
  assert.deepEqual([one.layer.types, one.layer.base, one.layer.thickness], [['cumulus'], cu.base, cu.thickness], 'Single clouds: cumulus alone at its own layer');
  assert.ok(one.cover >= 0.12 && one.cover <= 0.2, `Single clouds: a low cover, between the brief's 0.12 and 0.2 (${one.cover})`);
  assert.deepEqual(one.recipe, {}, 'Single clouds: every dial at its start, the heaps drawing nothing');
  assert.equal(one.subject, 'one', 'Single clouds: framed as one cloud, toward the nearest the cut draws');
  // The nearest cloud: the places the cut lets through gathered, nearest first, each a few steps from the next.
  const grid = cutGridOf(100, -200, 3000, 1000);
  assert.ok(grid.length === 49 && grid[0][0] === -2900 && grid[0][1] === -3200, 'the cut is read on a grid round the stage');
  const near1 = nearestCutClouds([{ at: [5100, 0], score: 0.1 }, { at: [600, 0], score: -0.1 }, { at: [1600, 0], score: 0.2 }, { at: [2100, 0], score: 0.05 }, { at: [-3000, 0], score: 0.02 }], 0, 0, 750);
  assert.ok(near1.length === 3 && Math.abs(near1[0].x - (1600 * 0.2 + 2100 * 0.05) / 0.25) < 1e-9 && near1[1].x === -3000 && near1[2].x === 5100, `the clouds nearest first, a passing place joined to its passing neighbours (${JSON.stringify(near1)})`);
  // Towers: a cumulus layer mixed with towering cumulus and cumulonimbus, cumulus the most, deep enough for a storm's column.
  const tw = labPresetOf('towers')!;
  assert.deepEqual(tw.layer.types, ['cumulus', 'towering', 'cumulonimbus'], 'Towers: cumulus mixed with towering and cumulonimbus');
  assert.ok(tw.layer.shares && tw.layer.shares.length === 3 && tw.layer.shares[0] === Math.max(...tw.layer.shares), 'Towers: a share each, cumulus the most');
  assert.ok(tw.layer.thickness >= CLOUD_TYPE_TUNE.cumulonimbus.thickness, `Towers: the layer holds a storm's whole column (${tw.layer.thickness} m)`);
  assert.ok(tw.layer.mixScale !== undefined && tw.layer.mixScale < MIX_SCALE_START, 'Towers: patches smaller than an air mass, so the field holds all three');
  assert.deepEqual(tw.recipe, {}, 'Towers: every dial at its start');
  // The kept state keeps a mix by its preset's name, and only a preset that mixes.
  assert.deepEqual([readLabState({ mix: 'towers' }).mix, readLabState({ mix: 'his-sky' }).mix, readLabState({ mix: 'fog' }).mix, LAB_DEFAULTS.mix], ['towers', '', '', ''], 'a mix kept by its preset, nothing else');
  for (const p of LAB_RECIPE_PRESETS) {
    calls.length = 0;
    Object.assign(RECIPE_TUNE, RECIPE_START, { warp: 200, heapsDraw: 0.4 });
    const lab2 = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
    const L2 = lab2 as unknown as Record<string, Any>;
    L2.open = true;
    L2.state.type = 'altocumulus';
    L2.state.mix = p.id === 'towers' ? '' : 'towers';
    L2.state.subject = 'one';
    L2.state.cover = 0.5;
    L2.standCamera = async () => {};
    await L2.applyRecipePreset(p.id);
    const tune = calls.find((c) => (c as Any)?.tune?.recipe) as Any;
    assert.deepEqual(tune, { tune: { recipe: { ...RECIPE_START, ...p.recipe } } }, `${p.id}: every dial of the cut at its start, then the preset's own`);
    const laid = calls.find((c) => (c as Any)?.layers) as Any;
    const L0 = laid?.layers?.[0];
    assert.ok(L0 && laid.level === 0, `${p.id}: one layer laid at level 0`);
    assert.deepEqual([L0.types, L0.base, L0.thickness, L0.cover], [[...p.layer.types], p.layer.base, p.layer.thickness, [p.cover, p.cover, p.cover, p.cover, p.cover]], `${p.id}: its layer laid at its cover`);
    assert.deepEqual([L0.shares, L0.mixScale], [p.layer.shares ? [...p.layer.shares] : undefined, p.layer.mixScale], `${p.id}: a mix's shares and patches laid with it`);
    // What the clouds make of the laid layer (their own reader): its types, shares and patches kept as written.
    const clean = cleanLayer(L0, null);
    assert.deepEqual([clean.types, clean.shares, clean.mixScale === (p.layer.mixScale ?? MIX_SCALE_START)], [[...p.layer.types], p.layer.shares ? [...p.layer.shares] : [1], true], `${p.id}: the clouds read the layer as laid`);
    const mixed = p.layer.types.length > 1;
    assert.ok(L2.state.subject === (p.subject ?? 'field') && L2.state.cover === p.cover && L2.state.base === p.layer.base && L2.state.thickness === p.layer.thickness && L2.state.type === p.layer.types[0] && L2.state.mix === (mixed ? p.id : ''), `${p.id}: the field framed, the preset's layer kept`);
    Object.assign(RECIPE_TUNE, RECIPE_START, p.recipe);
    assert.equal(L2.presetNow(), p.id, `${p.id}: the panel lights its button while it stands`);
    RECIPE_TUNE.erodeLow = 0.5;
    assert.equal(L2.presetNow(), '', `${p.id}: and not once a dial has moved`);
    RECIPE_TUNE.erodeLow = RECIPE_START.erodeLow;
    // The view it writes is the layer it laid, so the bench stands the same sky.
    const v = L2.viewNow() as Record<string, Any>;
    assert.deepEqual([v.stack[0].types, v.stack[0].shares, v.stack[0].mixScale, v.stack[0].base], [[...p.layer.types], p.layer.shares ? [...p.layer.shares] : undefined, p.layer.mixScale, p.layer.base], `${p.id}: the view written carries the layer laid`);
    assert.ok(String(v.id).startsWith(`lab-${mixed ? p.id : p.layer.types[0]}-`), `${p.id}: the view named for it (${v.id})`);
    // Each type of a mix has a page of its own under Shape, its curve on it, and the first tab shows a page at a time.
    const shape = (L2.dialTabs() as { id: string; part: ShelfPart }[]).find((t) => t.id === 'artistic/shape')!.part.sections.flatMap((x) => x.dials);
    for (const t of p.layer.types) for (const k of ['from', 'to']) assert.ok(shape.some((d) => d.key === `tune.sheets.${t}.base.${k}` && d.page?.[0] === t && d.page[1] === 'base'), `${p.id}: ${t}'s curve is on its own page under Shape (${k})`);
    assert.equal(L2.layerOver().base, p.layer.base);
    L2.state.base = -1;
    L2.state.thickness = -1;
    L2.state.cover = -1;
    L2.state.mix = '';
    assert.equal(L2.layerOver(), undefined, 'a type laid alone again at its own layer');
    // A high type alone is a flat sheet of ice with no height curve; an alto type reads stratocumulus's page and has none of its own.
    const every = cloudDialSet().groups.flatMap((g) => g.dials.map((d) => d.key));
    for (const t of ['cirrus', 'cirrocumulus', 'cirrostratus', 'altocumulus', 'altostratus']) assert.ok(!every.some((k) => k === `tune.sheets.${t}.base.from` || k.startsWith(`tune.recipe.${t}`)), `${t} has no curve of its own`);
  }
  Object.assign(RECIPE_TUNE, RECIPE_START);
  assert.ok(lab.includes('this.sheetPick = SHEET_TYPES[PAGE_OF_TYPE[cloudTypeIndex(this.state.type)]] ?? this.sheetPick;'), "the lab opens the types' own pages on the page of the laid type's sliders (a cirrostratus layer on Cirrus)");

  // The high clouds' looks: each of the seven pictures by itself, and the mixture the game draws. Pressed as his mouse presses it, each lays
  // cirrus at its cover, moves the sliders of which picture stands where (and no other), lights its own button, and is one step back.
  assert.deepEqual(LAB_ICE_PRESETS.map((p) => p.id), ['mixture', ...SHEET_SHAPES], 'the mixture, and each of the seven pictures');
  {
    clearSheets();
    calls.length = 0;
    const lab3 = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
    const L3 = lab3 as unknown as Record<string, Any>;
    L3.open = true;
    L3.standCamera = async () => {};
    const page = SHEET_TYPES.indexOf('cirrus');
    // Sliders he had moved of his own before: the thickness stays through every look, and one of the looks' own comes back with undo.
    setSheetBase(page, SK.thickness, 1.6);
    setSheetBase(page, SK.oftenKnots, 0.11);
    const his = JSON.stringify(sheetsMoved());
    const lookNow = (): Record<string, number> => Object.fromEntries(Object.keys(SHEET_LOOK).map((k) => [k, baseOf(page, SK[k as keyof typeof SK])]));
    assert.equal(iceLookNow(), '', 'with a look of his own no button is lit');
    for (const p of LAB_ICE_PRESETS) {
      L3.state.type = 'cumulus';
      calls.length = 0;
      await L3.applyIcePreset(p.id);
      assert.equal(iceLookNow(), p.id, `${p.id}: its button is lit while it stands`);
      const laid = calls.find((c) => (c as Any)?.layers) as Any;
      const cover = p.cover >= 0 ? p.cover : labTypeOf('cirrus').cover;
      assert.ok(laid?.layers?.length === 1 && laid.layers[0].types.join() === 'cirrus' && laid.layers[0].cover.every((c: number) => c === cover), `${p.id}: cirrus laid alone at its cover (${cover})`);
      assert.equal(L3.dialGroup, 'artistic/high', `${p.id}: the High clouds tab stands open`);
      const now = lookNow();
      assert.ok(now.thickness === 1.6 && Object.entries(SHEET_LOOK).every(([k, v]) => k === 'thickness' || (LAB_ICE_KEYS as readonly string[]).includes(k) || now[k] === v), `${p.id}: no slider moves but the looks' own (his thickness stays)`);
      // What the game's own rule draws at that look and cover: the one picture and nothing else; the mixture, more than one.
      const plan = sheetPlanOf(SHEET_NUM, now as never, cover, 0.5, 0, 0, newSheetPlan());
      const drawn = plan.veil >= 1 ? ['veil'] : SHEET_SHAPES.filter((s, k) => s !== 'veil' && plan.weight[k] > 1e-6);
      if (p.id === 'mixture') assert.ok(drawn.length > 1 && !drawn.includes('veil'), `the mixture draws more than one picture (${drawn.join(', ')})`);
      else assert.deepEqual(drawn, [p.id], `${p.id}: the sheet draws that picture alone at its cover`);
      // One step back puts every slider the button moved as he had it, together; one forward, the look again.
      const looked = JSON.stringify(sheetsMoved());
      L3.undoRedo(false);
      assert.equal(JSON.stringify(sheetsMoved()), his, `${p.id}: undone in one step, his own look back`);
      L3.undoRedo(true);
      assert.equal(JSON.stringify(sheetsMoved()), looked, `${p.id}: and done again`);
      L3.undoRedo(false);
    }
    clearSheets();
  }
  assert.ok(lab.includes("this.state.base = -1;\n      this.state.thickness = -1;\n      this.state.mix = '';"), "a type button puts the type's own base, thickness and layer back");
  delete g.window;
  delete g.document;
  delete g.requestAnimationFrame;
  delete g.cancelAnimationFrame;
  ok('option rows');
}

// ---- 7. the pictures' middleware
{
  const dir = mkdtempSync(join(tmpdir(), 'lab-photos-'));
  try {
    writeFileSync(join(dir, 'lab.json'), JSON.stringify({ questions: [{ code: 'Q1', title: 'Undersides', pictures: [{ file: 'a.jpg', name: 'a' }] }] }));
    writeFileSync(join(dir, 'a.jpg'), 'jpeg');
    writeFileSync(join(dir, 'notes.txt'), 'words');
    assert.equal(labPhotoFile(dir, '/a.jpg'), join(dir, 'a.jpg'), 'a picture in the folder');
    assert.equal(labPhotoFile(dir, '/lab.json'), join(dir, 'lab.json'), 'the index');
    assert.equal(labPhotoFile(dir, '/notes.txt'), null, 'nothing but pictures and the index');
    assert.equal(labPhotoFile(dir, '/../outside.jpg'), null, 'nothing outside the folder');
    assert.equal(labPhotoFile(dir, '/%2e%2e/outside.jpg'), null, 'nor encoded');
    assert.equal(labPhotoFile(dir, '/missing.jpg'), null, 'nothing that is not there');
    assert.equal(labPhotoFile(null, '/a.jpg'), null, 'no folder: nothing');
    const ask = (env: Record<string, string>, url: string) =>
      new Promise<{ status: number; type: string; body: string; next: boolean }>((resolve) => {
        const res = { statusCode: 200, headers: {} as Record<string, string>, chunks: [] as string[], setHeader(k: string, v: string) { this.headers[k] = v; }, end(b?: string) { resolve({ status: this.statusCode, type: this.headers['Content-Type'] ?? '', body: (b ?? '') + this.chunks.join(''), next: false }); }, write(c: Buffer) { this.chunks.push(String(c)); return true; }, on() { return this; }, once() { return this; }, emit() { return true; } };
        labPhotosMiddleware(env)({ url, method: 'GET' }, res, () => resolve({ status: 0, type: '', body: '', next: true }));
      });
    const none = await ask({}, `${LAB_PHOTOS_MOUNT}/lab.json`);
    assert.ok(JSON.parse(none.body).why.includes('CLOUD_LAB_PHOTOS'), 'with no folder the index says how to set one');
    assert.equal((await ask({ CLOUD_LAB_PHOTOS: dir }, `${LAB_PHOTOS_MOUNT}/../x.jpg`)).status, 404, 'a path out of the folder: 404');
    assert.equal((await ask({ CLOUD_LAB_PHOTOS: dir }, '/elsewhere/a.jpg')).next, true, 'another path is not its own');
    // A picture served whole, by a real server, with its type; HEAD with no body; anything else not its own.
    const http = await import('node:http');
    const mw = labPhotosMiddleware({ CLOUD_LAB_PHOTOS: dir });
    const server = http.createServer((req, res) => mw(req, res, () => {
      res.statusCode = 599;
      res.end();
    }));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (server.address() as { port: number }).port;
      const base = `http://127.0.0.1:${port}${LAB_PHOTOS_MOUNT}`;
      const pic = await fetch(`${base}/a.jpg`);
      assert.equal(pic.status, 200);
      assert.equal(pic.headers.get('content-type'), 'image/jpeg');
      assert.equal(await pic.text(), 'jpeg', 'the picture whole');
      const head = await fetch(`${base}/a.jpg`, { method: 'HEAD' });
      assert.equal(head.status, 200);
      const idx = await fetch(`${base}/lab.json`);
      assert.equal(JSON.parse(await idx.text()).questions[0].code, 'Q1', 'the index');
      assert.equal((await fetch(`${base}/notes.txt`)).status, 404, 'no words file');
      assert.equal((await fetch(`http://127.0.0.1:${port}/other/a.jpg`)).status, 599, 'another mount passed on');
    } finally {
      server.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  ok('photos');
}

// ---- 8. the dev server's alone, drawing nothing of its own
{
  const lab = read('src/lab/cloudLab.ts');
  const math = read('src/lab/labMath.ts');
  for (const [name, text] of [['cloudLab.ts', lab], ['labMath.ts', math]] as const) {
    assert.ok(!/from 'three\/(tsl|webgpu)'/.test(text), `${name} builds no node graph`);
    assert.ok(!/wgsl|WGSL|\bFn\(|textureSample|ShaderMaterial|NodeMaterial/.test(text.replace(/\/\/.*$/gm, '')), `${name} carries no shader`);
  }
  assert.ok(!/^import \* as THREE from 'three'/m.test(lab), 'the lab makes nothing of three (types only)');
  const main = read('src/main.ts');
  assert.ok(main.includes("if (import.meta.env.DEV && new URLSearchParams(location.search).get('lab') === 'clouds') void this.loadCloudLab()"), '?lab=clouds only on the dev server');
  assert.ok(/private loadCloudLab\(\)[^{]*\{\s*if \(!import\.meta\.env\.DEV\) return Promise\.resolve\(null\);/.test(main), 'the lab is loaded only on the dev server');
  assert.ok(main.includes("import('./lab/cloudLab.ts')"), 'loaded at its first ask, never imported at the top');
  assert.ok(!/^import [^;]*'\.\/lab\//m.test(main), 'no static import of the lab');
  assert.ok(!main.includes('CLOUD_FLIGHT'), "the app tells the clouds no flight word, and the lab asks none (there is no flight mode)");
  assert.ok(read('vite.config.ts').includes("apply: 'serve',\n    configureServer(server) {\n      const env = { ...loadEnv('development', ROOT, ''), ...process.env } as Record<string, string | undefined>;\n      server.middlewares.use(labPhotosMiddleware(env));"), "the pictures are served by the dev server alone");
  const readme = read('README.md');
  assert.ok(readme.includes('__debug.lab('), 'the README says how to open the lab');
  assert.ok(readme.includes('CLOUD_LAB_PHOTOS'), 'and how to set the pictures folder');
  ok('dev only');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
console.log(`cloud lab: ${checks} groups passed`);
