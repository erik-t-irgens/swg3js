// The hologram display (`src/ui/holo/`): where its plate and its gauges stand for every map a player may choose, the ground
// read into its map a little at a time, the drawing of the whole of it on a stand-in overlay in every seat with no number
// that is not one, its settings and their page, and -- in fresh processes -- how little a frame of it makes.
//
// Everything here is synthetic: a made-up land, kit, ship and gate. No page and no browser. Run:
// node tools/swg/tests/holoHud.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dozen, tell, type Made } from './allocLoop.ts';

type Any = any;
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ALLOC = process.argv.includes('--alloc');

// ---------------------------------------------------------------- the stand-in page: a canvas that draws nothing
let shaped = 0;
const ctx = () => ({
  font: '', textAlign: '', textBaseline: '', lineJoin: '', lineWidth: 1, globalAlpha: 1, strokeStyle: '', fillStyle: '',
  measureText: (s: string) => (shaped++, { width: s.length * 6.5 }),
  clearRect() {}, strokeText() {}, fillText() {}, fillRect() {},
  createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }),
});
(globalThis as Any).document = { createElement: () => { const c = ctx(); return { width: 0, height: 0, getContext: () => c }; }, documentElement: null };
/** And for what a frame makes, the overlay itself on a canvas that takes every call and draws nothing. */
class Paper {
  beginPath() {}
  moveTo() {}
  lineTo() {}
  closePath() {}
  arc() {}
  fill() {}
  stroke() {}
  clearRect() {}
  drawImage() {}
  setTransform() {}
}
const overlayItself = async (): Promise<Any> => {
  const g = globalThis as Any;
  g.window = { innerWidth: 1280, innerHeight: 760, addEventListener() {}, removeEventListener() {} };
  const made = g.document.createElement;
  const paper = new Paper();
  g.document.createElement = () => ({ width: 0, height: 0, getContext: () => paper });
  const { HudCanvas } = await import('../../../src/ui/hudCanvas.ts');
  const c = new HudCanvas({ insertBefore() {}, firstChild: null } as Any);
  g.document.createElement = made;
  return c;
};

const { HoloHud } = await import('../../../src/ui/holo/holoHud.ts');
const { Beat, HoloLand, LAND_MOST, LAND_TUNE, Strip, TALLEST, TRUE_TO, contourStep } = await import('../../../src/ui/holo/holoLand.ts');
const { BUILT, GREEN, HOUSES_TUNE, HoloHouses, NO_HOUSE, kindOf, shapeFor } = await import('../../../src/ui/holo/holoHouses.ts');
const P = await import('../../../src/ui/holo/holoPlate.ts');
const V = await import('../../../src/ui/holo/holoView.ts');
const { signFor, SIGNED } = await import('../../../src/ui/holo/holoSigns.ts');
const { COL } = await import('../../../src/core/palette.ts');
const F = await import('../../../src/ui/holo/holoFeed.ts');
const { HoloRoad, STRETCH } = await import('../../../src/ui/holo/holoRoad.ts');

// ---------------------------------------------------------------- the stand-in overlay: it counts, and refuses a number that is not one
let ops = 0;
let bad = '';
const seen = new Set<number>();
const num = (what: string, a: ArrayLike<number>, n = a.length) => {
  for (let i = 0; i < n; i++) if (!Number.isFinite(a[i])) bad ||= `${what} ${i}: ${a[i]}`;
};
const overlay: Any = ALLOC
  ? await overlayItself()
  : {
      fade: 1,
      stats: { dpr: 1 },
      setSoft: (u: number) => num('setSoft', [u]),
      // What is written before a thing is drawn (`HudCanvas.at` and the four beside it).
      px: 0, py: 0, pr: 0, alpha: 0,
      at(x: number, y: number, r: number) { num('at', [x, y, r]); this.px = x; this.py = y; this.pr = r; return this; },
      tall(h: number, t: number) { num('tall', [h, t]); return this; },
      lit(a: number, d: number, g: number) { num('lit', [a, d, g]); this.alpha = a; return this; },
      faint(a: number) { num('faint', [a]); this.alpha = a; return this; },
      slant(...a: number[]) { num('slant', a); return this; },
      shape(p: ArrayLike<number>, n: number, c: number) { ops++; seen.add(c); num('shape', p, n * 2); num('its colour', [c]); },
      shapesBegin() {},
      shapeAdd(p: ArrayLike<number>, n: number) { num('shapeAdd', p, n * 2); },
      shapesEnd(c: number) { ops++; seen.add(c); num('shapesEnd', [c]); },
      disc(c: number) { ops++; seen.add(c); num('disc', [c]); },
      pool(c: number) { ops++; seen.add(c); num('pool', [c]); },
      beam(c: number) { ops++; seen.add(c); num('beam', [c]); },
      arcAsked(c: number) { ops++; seen.add(c); num('arc', [c]); },
      rimLight(c: number) { ops++; seen.add(c); num('rimLight', [c]); },
      image(_p: unknown, ...a: number[]) { ops++; num('image', a); },
      imageOn(_p: unknown, ...a: number[]) { ops++; num('imageOn', a); },
    };

const ground = (x: number, z: number) => 9 * Math.sin(x / 47) * Math.cos(z / 61);
/** The ground as the land is handed it, out of a plain height. */
const reader = (f: (x: number, z: number) => number | null) => (q: { x: number; z: number; y: number }) => {
  q.y = f(q.x, q.z) ?? NaN;
};
/** One frame of the land's reading. */
const readLand = (l: Any, x: number, z: number, reach: number, dt: number, f: (x: number, z: number) => number | null, boxes: Any) => {
  l.dt = dt;
  l.from(x, z, reach).step(reader(f), boxes);
};
/** A camera at the origin's own eye: three's two matrices, a plain 60 degree view down -Z. */
const camera = { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -2, 0, 1] }, projectionMatrix: { elements: [1, 0, 0, 0, 0, 1.73, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0] } };
const cds = [0, 0.4, 0, 0];
const kit = { id: 'jedi', slots: [{ key: '1', name: 'Force Jump', cost: '10' }, { key: '2', name: 'Force Push', cost: '15' }, { key: '3', name: 'Force Heal', cost: '90' }, { key: '4', name: 'Lightsaber', cost: '' }], resource: { value: 60, max: 100 }, slotActive: (i: number) => i === 0, slotCooldown: (i: number) => cds[i] };

/** A display with everything it can say being said. */
function busy(seat: number, look: 'round' | 'oval' | 'compass'): Any {
  const h: Any = new HoloHud();
  h.attach(overlay);
  h.look = look;
  const v = h.view;
  v.land = new HoloLand();
  v.seat = seat;
  v.ground = true;
  v.planet = 'Testworld';
  v.region = 'Outer Rim';
  v.reach = 200;
  v.hp = 0.25;
  v.stamina = 0.5;
  v.breath = 0.2;
  v.kit = kit;
  v.slotIcons = ['ic-force-jump', 'ic-force-push', 'ic-force-heal', 'ic-saber'];
  v.slotKeys = ['1', '2', '3', 'L'];
  v.weapon = 'Lightsaber';
  v.style = 'Medium style';
  v.saber = true;
  v.blade = 1;
  v.sight = V.SIGHT_RIFLE;
  v.charge = 0.5;
  v.heat = 0.8;
  v.rounds = 3;
  v.roundsMost = 6;
  v.hook = { enabled: true, shows: true, held: false, next: false, vehicle: false, flash: 0, onScreen: true, x: 640, y: 380, anchorOn: true, ax: 700, ay: 200, ropeUsed: 0.7 };
  v.rope = 12;
  Object.assign(v, { who: true, whoKey: 3, whoName: 'Somebody', whoX: 640, whoY: 300, whoHp: 0.5, whoAimed: true });
  Object.assign(v, { craft: 'Test craft', hull: 0.2, speed: 60, top: 70, most: 90, boost: 0.5, state: 'Wings open', parts: 1, flying: true, leadOn: true, leadX: 30, leadY: 9, roll: 0.3, gunsDown: 1 });
  v.partName[0] = 'Gun 1';
  v.shield.set([0.5, 0.2]);
  v.armour.set([1, 0.4]);
  if (seat === P.SEAT_RIDE) v.engineHeat = 0.8;
  Object.assign(v, { target: true, targetKey: 7, targetName: 'Somebody else', targetX: 800, targetY: 300, targetSize: 50, targetRange: 400, targetHull: 1, targetArmour: 0.5, targetShield: 0.2 });
  v.locX = 12;
  v.locZ = -40;
  v.city = 'Testville';
  v.weather = 'Clear';
  v.clock = '12:00';
  v.held = 'held';
  v.marks = { count: 2, marks: [{ name: 'Here', colour: 'accent', tracked: true, kind: 0, x: 20, y: 30, z: -90, d: 95 }, { name: 'There', colour: 'good', tracked: false, kind: 0, x: -900, y: 0, z: -900, d: 1270 }] };
  v.places = new Float64Array([10, 20, 0, -20, 30, 1, 30, -10, 2]);
  v.placeN = 3;
  v.outlines = [{ bad: false, pts: new Float64Array([-40, -40, 40, -40, 40, 40, -40, 40]) }];
  V.addDot(v, 20, 40, 30, V.DOT_FOE, true);
  V.addDot(v, -20, 0, 30, V.DOT_FRIEND, false);
  V.addDot(v, 50, 0, 60, V.DOT_RIDER, false);
  Object.assign(v, { racing: seat === P.SEAT_RIDE, place: 3, placeOf: 8, lap: 'lap 1/3', time: '1:02.3', split: '-0.4', count: '2', note: 'wrong way', course: 'Test loop', gateX: 30, gateZ: 60, gateHalf: 15 });
  v.guideX = -420;
  v.guideZ = 260;
  const round = (i: number, k: number) => ({ x: Math.cos((i / k) * Math.PI * 2) * 300 - 300, z: Math.sin((i / k) * Math.PI * 2) * 300 });
  F.courseInto(v, Array.from({ length: 60 }, (_, i) => ({ ax: round(i, 60).x, az: round(i, 60).z, bx: round(i + 1, 60).x, bz: round(i + 1, 60).z, half: 20, path: 0 })), true, [1, 2, 3, 4].map((i) => round(i, 4)));
  return h;
}
/** What the display asks of its projector, by one that draws nothing: what there is of a model or a slot it says it has. */
class Beam {
  failed = false;
  ready = true;
  now = 0.5;
  up = 0.5;
  houses = 1.5;
  dim = 0.5;
  draws = 0;
  readonly beat = new Beat();
  readonly asked = { x: 0.5, z: 0.5, heading: 0.5, base: 0.5, reach: 0.5, most: 0.5, tear: 0.5 };
  readonly hilt = {};
  readonly lies = new THREE.Quaternion();
  begin() { this.beat.now = this.now; this.beat.step(); }
  drawLand() {}
  layLand() {}
  setThing() {}
  drawThings() {}
  putThing() {}
  shot() { return true; }
  put() {}
  repaint() {}
  along() { return this; }
  turnAlong() { return this.lies; }
}
/** The same display with its holograms: the land under everything, a craft, somebody looked at, both with something hurt. */
function litUp(h: Any): Any {
  h.projector = new Beam();
  const v = h.view;
  const turn = new THREE.Quaternion();
  Object.assign(v, { own: new THREE.Object3D(), ownTurn: turn, targetModel: new THREE.Object3D(), targetTurn: turn, right: new THREE.Object3D(), houses: new HoloHouses(), bright: 0.7 });
  return h;
}
const corners = new Float64Array([-10, 0, -60, 10, 0, -60, 10, 12, -60, -10, 12, -60, 900, 0, 60, 920, 0, 60, 920, 12, 60, 900, 12, 60]);
function frame(h: Any, dt = 1 / 60): void {
  readLand(h.view.land, 0, 0, h.view.reach, dt, ground, null);
  if (h.view.racing) h.gates(corners, 2, 0, 1, camera, 1280, 760);
  h.seconds = dt;
  h.draw(camera, 1280, 760);
}

// ---------------------------------------------------------------- the allocation child
if (ALLOC) {
  const way = process.argv[process.argv.indexOf('--alloc') + 1];
  const MANY = 4096;
  const row = (f: (i: number) => number): Float64Array => Float64Array.from({ length: MANY }, (_, i) => f(i));
  const turns = row((i) => Math.sin(i / 300) * 2.5);
  // A frame's seconds as the game hands them on: the engine's own numbers (the list holds something that is no number too).
  const DTS: unknown[] = [1 / 144, 1 / 120, 1 / 60, 'not a number'];
  let k = 0;
  const done = { drawn: 0, squares: 0 };
  let step: () => void;
  if (way === 'land') {
    // Somebody riding: the ground read on and on, three squares of it a second of the way, as it is there and where it is not.
    const land = new HoloLand();
    const at = { x: 0.5 };
    const read = (q: { x: number; z: number; y: number }) => {
      q.y = (q.x | 0) & 64 ? NOTHING : HEIGHTS[((q.z | 0) & 63) * 64 + ((q.x | 0) & 63)];
    };
    const HEIGHTS = Float64Array.from({ length: 4096 }, (_, i) => 9 * Math.sin(i / 47));
    const NOTHING = Number.NaN;
    // And a street of eighty houses of five kinds on it, gathered with every square as the game gathers them and merged a few points a frame.
    const kinds = [1, 2, 3, 4, 5].map((many) => ({ primitives: [{ geometry: new THREE.BoxGeometry(12, 9, 8, many * 4, many, many), material: new THREE.MeshStandardMaterial(), cell: -1 }], levels: null }));
    const houses = new HoloHouses();
    const stands = Array.from({ length: 80 }, (_, i) => new THREE.Matrix4().makeRotationY(i * 0.7).setPosition(at.x + (i % 10) * 15.5, 3.5, Math.floor(i / 10) * 15.5));
    const boxes = (x0: number, z0: number, x1: number, z1: number) => {
      houses.begin(x0, z0, x1, z1, 200);
      for (let i = 0; i < 80; i++) houses.add(kinds[i % 5] as never, stands[i], 6, 4, 9);
      houses.gathered();
    };
    step = () => {
      k = (k + 1) & (MANY - 1);
      at.x += 1.5;
      if (at.x > 1e5) at.x = 0.5;
      land.dt = DTS[k % 3] as number;
      land.from(at.x, 40.5, 200).step(read, boxes);
      houses.step();
      done.squares = Math.min(land.version, houses.shown.version);
    };
  } else {
    const h = busy(way === 'scope' ? P.SEAT_FOOT : Number(way.replace('lit', '')), 'round');
    if (way.startsWith('lit')) litUp(h);
    const v = h.view;
    // (The overlay times itself by the browser's own clock, which hands back a number made each time it is asked: that is the clock's.)
    performance.now = () => 1;
    if (way === 'scope') Object.assign(v, { scoped: true, scope: V.SCOPE_LONG, zoom: 4.5, drop: 0.0004, range: 212.5, breathHeld: 0.4, rounds: NaN, roundsMost: NaN });
    // A land already read and every word drawn, so what is measured is a frame that says what the last one said, while you turn.
    // (Every frame between the overlay's own begin and end, as the game's are: one drawn with the overlay shut turns back at every call's
    // first line, and teaches the compiler that the rest of it is seldom run.)
    for (let i = 0; i < 200; i++) {
      overlay.begin();
      frame(h);
      overlay.end();
    }
    const { HurtPlaces } = await import('../../../src/ui/holo/holoHurt.ts');
    const hurt = new HurtPlaces();
    const craft = { group: new THREE.Group(), spec: { bounds: { min: [-2, 0, -4], max: [2, 2, 4] } }, engines: [] };
    const parts = ['reactor', 'engine', 'weapon_0'].map((slot) => ({ slot, hp: 0.5, max: 1.5, down: false }));
    step = () => {
      k = (k + 1) & (MANY - 1);
      parts[k % 3].hp = turns[k] * turns[k] * 0.1;
      if (v.ownTurn) v.ownHurt = hurt.read(craft as never, parts);
      v.heading = turns[k];
      v.facing = turns[(k * 3) & (MANY - 1)];
      // (A window whose unit is no whole number, as nearly every one's is.)
      if (v.racing) h.gates(corners, 2, 0, 1, camera, 1600, 1000);
      h.seconds = DTS[k % 3] as number;
      h.draw(camera, 1600, 1000);
      done.drawn = overlay.stats.ops;
    };
  }
  if (way !== 'land') {
    const draw = step;
    step = () => {
      overlay.begin();
      draw();
      overlay.end();
    };
  }
  await tell(step, () => done);
}

// ---------------------------------------------------------------- 1. the plate
{
  const p = new P.Plate();
  for (const look of P.HOLO_LOOKS) {
    p.stand(look, 0, 1280, 760, 1);
    ok(p.cx < 1280 * 0.2 && p.still, `${look}: on foot it stands at the left`);
    p.stand(look, 1, 1280, 760, 1);
    ok(Math.abs(p.cx - 640) < 1e-9 && p.still && !p.flat, `${look}: at the controls it lies in the middle`);
    p.ring(0, 1).orbit();
    const far = p.y;
    p.ring(180, 1).orbit();
    ok(far < p.cy && p.y > p.cy && p.n > 1, `${look}: lying down, its far side is higher up the screen than its near one and smaller`);
    for (const seat of [P.SEAT_FOOT, P.SEAT_SHIP, P.SEAT_RIDE]) {
      const life = P.arcOf(look, seat, P.G_LIFE, true)!;
      ok(life[0] > 180 && life[1] < 180, `${look}: what kills you when it is gone is the gauge nearest you in seat ${seat}`);
    }
  }
  ok(P.arcOf('round', P.SEAT_FOOT, P.G_SPEND, false) === null && P.arcOf('round', P.SEAT_SHIP, P.G_HEAT, false) === null && P.arcOf('round', P.SEAT_RIDE, P.G_FORE, false) === null, 'a seat has no gauge for what it has none of');
  p.stand('round', 0, 1280, 760, 1);
  ok(p.flat, 'the round map is looked at from above on foot');
  const S = new P.Seats();
  const at = (craft: number, to = craft, dt = 0) => {
    S.craft = craft;
    S.dt = dt;
    S.step(to);
    return S;
  };
  let n = 0;
  at(0);
  ok(S.foot === 1 && S.aboard === 0, 'on your feet only the foot\'s things are up');
  while (S.craft < 1 && n < 1000) {
    at(S.craft, 1, 1 / 60);
    n++;
  }
  ok(Math.abs(n / 60 - P.SEAT_SECONDS) < 0.03, `it takes ${P.SEAT_SECONDS} s to lie down`);
  ok(S.foot === 0 && S.aboard === 1 && at(0.5).foot * at(0.5).aboard === 0, "the foot's things are down before the craft's come up");
  ok(P.holoLook('nonsense') === 'round', 'a word nobody offers is the round one');
  const size = new HoloHud() as Any;
  size.attach(overlay);
  const unit = (w: number, h: number) => (size.draw(camera, w, h), size.report().unit);
  ok(unit(1280, 760) === 1 && unit(200, 200) === 0.6 && unit(9000, 9000) === 1.5 && unit(1600, 1000) === 1.25, 'a unit is a pixel at 1280 by 760, and has two ends');
}

// ---------------------------------------------------------------- 2. the ground
{
  const land = new HoloLand();
  let reads = 0;
  const read = (x: number, z: number) => (reads++, ground(x, z));
  let frames = 0;
  while (!land.version && frames < 1000) {
    const was = reads;
    readLand(land, 100, 200, 200, 1 / 60, read, null);
    frames++;
    if (reads - was > LAND_TUNE.perFrame) bad ||= 'too many reads in a frame';
  }
  ok(land.version === 1 && frames > 30 && frames < 90 && !bad, `a square is whole in about a second, ${Math.ceil(reads / frames)} points a frame (${frames} frames)`);
  ok(Math.abs(land.tallAt(130, 240) - ground(130, 240)) < 0.4, 'and holds the ground that is there');
  reads = 0;
  for (let i = 0; i < 300; i++) readLand(land, 101, 201, 200, 1 / 60, read, null);
  ok(reads === 0, 'standing still reads nothing more');
  readLand(land, 100 + 200 * (LAND_TUNE.again + 0.02), 200, 200, 1 / 60, read, null);
  ok(reads > 0, 'going far enough begins another');

  const holes = new HoloLand();
  while (!holes.version) readLand(holes, 0, 0, 200, 1 / 60, (x, z) => (x > 40 ? null : ground(x, z)), null);
  ok(holes.data.every((h) => Number.isFinite(h)) && holes.whole > 0.4 && holes.whole < 0.8, 'ground that is not there to read takes the height beside it');
  const none = new HoloLand();
  while (!none.version) readLand(none, 0, 0, 200, 1 / 60, () => null, null);
  ok(none.data.every((h) => h === 0) && none.whole === 0, 'and with none of it there the map is flat');

  const built = new HoloLand();
  while (!built.version) readLand(built, 0, 0, 200, 1 / 60, () => 5, (_a: number, _b: number, _c: number, _d: number, visit: Any) => void visit({ x: 30, z: 40, hx: 20, hz: 8, cos: Math.SQRT1_2, sin: Math.SQRT1_2, top: 12 }));
  ok(Math.abs(built.tallAt(30, 40) - 17) < 1e-3 && Math.abs(built.tallAt(40, 50) - 17) < 1e-3 && Math.abs(built.tallAt(40, 30) - 5) < 1e-3, 'a building stands on it, turned as it is turned');
  // A house with a model is taken by its own shape, and is no block on the land.
  const box = (w: number, h: number, l: number, many = 1) => ({ geometry: new THREE.BoxGeometry(w, h, l, many, 1, 1).translate(0, h / 2, 0), material: new THREE.MeshStandardMaterial(), cell: -1 });
  const glass = { geometry: new THREE.BoxGeometry(9, 9, 9), material: new THREE.MeshStandardMaterial({ transparent: true }), cell: -1 };
  const room = { ...box(4, 4, 4), cell: 2 };
  const fine = [box(20, 12, 10, 900), glass, room];
  const plain = [box(20, 12, 10)];
  const house = { primitives: fine, levels: [{ primitives: fine }, { primitives: plain }] } as never;
  ok(shapeFor(house)?.[0] === plain[0] && shapeFor({ primitives: fine, levels: null } as never)?.length === 1 && shapeFor({ primitives: [glass], levels: null } as never) === null, 'a house is shown by the finest of its levels with few enough points, without its panes and its rooms');
  const H = new HoloHouses();
  const at = new THREE.Matrix4().compose(new THREE.Vector3(130, 7, 240), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1));
  H.begin(0, 0, 400, 400, 128);
  const took = H.add(house, at, 10, 5, 12);
  const speck = H.add(house, at, 0.4, 0.4, 3);
  const low = H.add(house, at, 6, 6, 0.5);
  H.gathered();
  let taken = 0;
  while (H.shown.version === 0 && taken < 50) {
    H.step(7);
    taken++;
  }
  const s = H.shown;
  const col = (k: number) => Array.from({ length: s.points }, (_, i) => s.at[i * 4 + k]);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  ok(took && speck && !low && s.houses === 1 && s.points === 24 && s.corners === 36 && taken > 4, `it is taken up a few points a frame (${taken} frames of 7), a speck is nothing at all, and what is too low is the land's`);
  ok(near(Math.min(...col(0)), 125) && near(Math.max(...col(0)), 135) && near(Math.min(...col(2)), 230) && near(Math.max(...col(2)), 250) && near(Math.min(...col(1)), 0) && near(Math.max(...col(1)), 12) && col(3).every((y) => near(y, 7)) && Array.from(s.index.subarray(0, s.corners)).every((i) => i < s.points), 'it stands where the house stands, turned as it is turned, as tall over its foot as it is');
  ok(Array.from({ length: s.points }, (_, i) => Math.hypot(s.normal[i * 4], s.normal[i * 4 + 1], s.normal[i * 4 + 2])).every((l) => l > 125 && l < 129) && HOUSES_TUNE.each < HOUSES_TUNE.tooMany, '...with its faces turned too');
  // What is all leaves is no house and no block; and what is not built at all is told by its template.
  const leaf = { geometry: new THREE.BoxGeometry(9, 9, 9), material: new THREE.MeshStandardMaterial({ alphaTest: 0.5 }), cell: -1 };
  const trees = { primitives: [leaf, leaf], levels: [{ primitives: [leaf, leaf] }, { primitives: [leaf] }] } as never;
  const huge = { primitives: [box(40, 30, 40, 9000)], levels: null } as never;
  const G = new HoloHouses();
  G.begin(0, 0, 400, 400, 128);
  ok(G.add(trees, at, 10, 5, 12) && !G.add(huge, at, 10, 5, 12), 'what is all leaves is not stamped as a block either; what has too many points is');
  G.gathered();
  G.step();
  ok(G.shown.houses === 0, '...nor is it a house');
  const is = (k: number, ...names: string[]) => names.every((n) => kindOf(`object/${n}.iff`) === k);
  ok(is(NO_HOUSE, 'static/creature/shared_tatooine_ronto', 'static/vehicle/shared_static_swoop_bike', 'static/vehicle/e3/shared_landspeeder', 'static/worldbuilding/sign/shared_thm_sign_bank', 'tangible/crafting/station/shared_public_food_station', 'tangible/furniture/tatooine/shared_frn_tato_fruit_stand_large_style_01', 'static/item/shared_item_music_drum', 'mobile/vehicle/shared_speederbike'), 'a beast that stands as scenery, a parked machine, a sign and a workbench are no houses');
  ok(is(BUILT, 'building/corellia/shared_bank_corellia', 'building/player/shared_player_house_generic_small_style_01', 'static/structure/tatooine/shared_stone_hovel_tatooine_style_01', 'static/structure/general/shared_planter_generic_style_1', 'static/installation/shared_mockup_mining_gas_harvester_style_1') && kindOf('') === BUILT && is(GREEN, 'static/structure/tatooine/shared_orchard_tatooine_style_02', 'building/kashyyyk/shared_poi_kash_all_treewall_lg_s01'), 'a bank, a hovel, a planter and a harvester are, and greenery not yet loaded is known by its name');
  ok([100, 200, 400, 900, 2400].every((r) => r / contourStep(r) > 30 && r / contourStep(r) < 160), 'the lines of equal height stay readable at every reach');
}

// ---------------------------------------------------------------- the picture the land is drawn on, and how often the models are drawn
{
  // As the projector's own programs have it: how far over its foot a thing is drawn, and where that lands on the strip.
  const tall = (foot: number, h: number) => {
    const y = Math.max(-LAND_MOST, Math.min(LAND_MOST, foot)) + h;
    return Math.min(y, TRUE_TO) + (TALLEST - TRUE_TO) * (1 - Math.exp(-Math.max(0, y - TRUE_TO) / (TALLEST - TRUE_TO)));
  };
  const strip = new Strip(1056, 400);
  const p = new P.Plate();
  let out = '';
  let room = Infinity;
  for (const look of P.HOLO_LOOKS) {
    for (let k = 0; k <= 50; k++) {
      p.stand(look, k / 50, 1600, 1000, 1.25);
      strip.set(p);
      const a = (p.tip * Math.PI) / 180;
      room = Math.min(room, strip.f);
      for (let d = 0; d < 360; d += 5) {
        for (const h of [0, 0.1, 0.5, 1, 3]) {
          for (const foot of [-0.1, 0, 0.3]) {
            const q = Math.cos((d * Math.PI) / 180);
            const y = tall(foot, h);
            const n = p.away - (y * Math.sin(a) - q * Math.cos(a));
            const over = (strip.f * (y * Math.cos(a) + q * Math.sin(a))) / n;
            const side = (strip.f * Math.sin((d * Math.PI) / 180)) / n;
            if (over > strip.up || over < strip.up - 400 || Math.abs(side) > 528) out ||= `${look} at ${k / 50}: ${h} tall on ${foot}, ${d} degrees round`;
          }
        }
      }
    }
  }
  ok(!out && tall(0, 0.3) === 0.3 && tall(0, 9) <= TALLEST + 1e-9 && tall(0, 0.9) > tall(0, 0.8), `however tall a tower is and wherever on the map it stands, its top is on the picture, on every map and on the way from your feet to the controls${out ? ` (${out})` : ''}; and one no taller than most is as tall as it is`);
  ok(room > 700, `and the map keeps its sharpness (${Math.round(room)} dots to a length at the least)`);
  const beats = (fps: number, each: number) => {
    const b = new Beat();
    b.each = each;
    let n = 0;
    let worst = 0;
    let last = 0;
    for (let i = 1; i <= fps * 10; i++) {
      b.now = 5 + i / fps;
      b.step();
      if (!b.due) continue;
      if (n++) worst = Math.max(worst, b.now - last);
      last = b.now;
    }
    return { rate: n / 10, worst };
  };
  ok([60, 90, 120, 144, 240].every((f) => Math.abs(beats(f, 30).rate - 30) <= 0.3 && beats(f, 30).worst < 1 / 30 + 1 / f + 0.002) && Math.abs(beats(24, 30).rate - 24) < 0.2 && Math.abs(beats(144, 0).rate - 144) < 0.2, 'the models are drawn thirty times a second at any frame rate, evenly, in every frame where there are fewer, and in every one where that is asked for');
}

// ---------------------------------------------------------------- where a craft is hurt
{
  const { HurtPlaces, PLACES_MOST } = await import('../../../src/ui/holo/holoHurt.ts');
  const mesh = (w: number, h: number, l: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l, 6, 9, 6), new THREE.MeshStandardMaterial());
    m.position.set(x, y, z);
    return m;
  };
  // Whoever is looked at: whole and well is the whole line, with shields and armour or without, and what keeps no health has no line at all.
  {
    const h = busy(P.SEAT_RIDE, 'round');
    for (let i = 0; i < 40; i++) frame(h);
    const own = overlay.shape;
    const long = (hull: number, armour: number, shield: number): number => {
      let sum = 0;
      Object.assign(h.view, { targetActive: true, targetHull: hull, targetArmour: armour, targetShield: shield });
      overlay.shape = (p: ArrayLike<number>, n: number) => {
        if (overlay.alpha !== 1) return;
        const x = Array.from({ length: n }, (_, i) => p[i * 2]);
        sum += Math.max(...x) - Math.min(...x);
      };
      h.theirs();
      overlay.shape = own;
      return sum / h.u;
    };
    const is = (a: number, b: number) => Math.abs(a - b) < 0.5;
    ok(is(long(1, 1, 1), 92) && is(long(1, NaN, NaN), 92) && is(long(0.5, NaN, NaN), 46) && is(long(1, 0, 0), 92 * 0.44) && long(NaN, NaN, NaN) === 0, "a whole craft, beast or person beside the map has its whole line of health, and a ship that has lost its shields and armour hull's share of it");
  }
  // A pod: a cockpit behind, two engines before it, three high and three across, each blowing from its rear; standing somewhere, turned.
  const pod = { group: new THREE.Group(), spec: { bounds: { min: [-3.5, 0, -12], max: [3.5, 3, 6] } }, engines: [new THREE.Object3D(), new THREE.Object3D()].map((object, i) => (object.position.set(i ? -2 : 2, 1.5, -4), { object })) };
  pod.group.add(mesh(2, 2, 3, 0, 1, -10.5), mesh(3, 3, 9, 2, 1.5, 1), mesh(3, 3, 9, -2, 1.5, 1), pod.engines[0].object, pod.engines[1].object);
  pod.group.position.set(4000, 50, -3000);
  pod.group.rotation.y = 1.1;
  const six = ['left', 'right'].flatMap((s) => [0, 1, 2].map((i) => ({ slot: `race_${s}_${i}`, hp: 1, max: 1, down: false })));
  six[1].hp = 0.25;
  six[5].down = true;
  const H = new HurtPlaces().read(pod as never, six);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
  ok(H.n === 6 && near(H.at[0], 2) && near(H.at[1], 2.5) && near(H.at[2], 1) && near(H.at[5], 1.5) && near(H.at[9], 0.5) && near(H.at[12], -2) && near(H.half[1], 0.5) && near(H.half[2], 4.5), "a pod's six parts are its two engines, each in three from the top down, and not its cockpit");
  ok(H.at[3] === 0 && near(H.at[7], 0.75) && H.at[23] === 1, '...each as red as it is hurt, whole ones not at all');
  const ship = { group: new THREE.Group(), spec: { bounds: { min: [-6, -2, -6], max: [6, 2, 6] } }, engines: [{ object: new THREE.Object3D() }] };
  ship.engines[0].object.position.set(0, 0, -5);
  const gun = mesh(0.4, 0.4, 2, 5, 0, 1);
  gun.userData.slot = 'weapon_0';
  ship.group.add(mesh(3, 2, 10, 0, 0, 0), gun, ship.engines[0].object);
  const parts = ['weapon_0', 'engine', 'reactor'].map((slot) => ({ slot, hp: 50, max: 100, down: false }));
  const S = new HurtPlaces().read(ship as never, parts);
  ok(S.n === 3 && near(S.at[0], 5) && near(S.at[2], 1) && near(S.at[6], -5) && near(S.at[8], 0) && near(S.at[10], 0) && near(S.at[3], 0.5), "a ship's gun is where it hangs, its engine where it blows, and its reactor the hull's middle");
  ok(new HurtPlaces().read(ship as never, Array.from({ length: 30 }, () => parts[0])).n === PLACES_MOST && S.read(null, null).n === 0, 'no more places than the picture takes, and none without parts');
}

// ---------------------------------------------------------------- 3. the whole of it, in every seat and every map
{
  for (const look of P.HOLO_LOOKS) {
    for (const seat of [P.SEAT_FOOT, P.SEAT_SHIP, P.SEAT_RIDE]) {
      const h = busy(seat, look);
      bad = '';
      ops = 0;
      for (let i = 0; i < 40; i++) frame(h);
      h.blow(5, 2);
      h.blow(0, 0);
      h.hit(true);
      for (let i = 0; i < 40; i++) frame(h);
      const lit = litUp(busy(seat, look));
      for (let i = 0; i < 90; i++) {
        if (i === 40) lit.blow(3, 4);
        frame(lit);
      }
      ok(!bad && ops > 0, `${look}, seat ${seat}: every number it draws with is one${bad ? ` (${bad})` : ''}, ${Math.round(ops / 80)} calls a frame`);
      // Getting in and out of everything, with nothing said twice.
      for (const to of [P.SEAT_SHIP, P.SEAT_FOOT, P.SEAT_RIDE, P.SEAT_FOOT]) {
        h.view.seat = to;
        h.view.racing = false;
        for (let i = 0; i < 90; i++) frame(h);
      }
      h.clear();
      for (let i = 0; i < 5; i++) frame(h);
      ok(!bad, `${look}, seat ${seat}: nor on the way from one seat to another, or after a travel${bad ? ` (${bad})` : ''}`);
    }
  }
  // What the map guides you to: dashes over the land toward it, as far as the plate goes, lying still as you walk along them.
  {
    const h = busy(P.SEAT_FOOT, 'round');
    Object.assign(h.view, { racing: false, roadN: 0, placeN: 0, outlines: [], marks: null, dotN: 0, x: 0, z: 0, heading: 0.4, guideX: 1000, guideZ: 0 });
    for (let i = 0; i < 200; i++) h.draw(camera, 1280, 760, 1 / 60);
    /** Where along the way each dash begins and ends, in metres of the ground, read back off the plate's own projection. */
    const ends = (x: number): number[] => {
      const quads: number[][] = [];
      const add = overlay.shapeAdd;
      const end = overlay.shapesEnd;
      let held: number[][] = [];
      overlay.shapeAdd = (p: ArrayLike<number>, n: number) => void held.push(Array.from({ length: n * 2 }, (_, i) => p[i]));
      overlay.shapesEnd = (c: number) => { if (c === COL.component) quads.push(...held.filter((q) => q.length === 8)); held = []; };
      h.view.x = x;
      h.draw(camera, 1280, 760, 1 / 60);
      overlay.shapeAdd = add;
      overlay.shapesEnd = end;
      const p = h.plate;
      const on = (d: number): [number, number] => {
        h.wx = x + d;
        h.wz = 0;
        h.place();
        p.to(h.rx, 0, h.rz).over();
        return [p.x, p.y];
      };
      const back = (sx: number, sy: number): number => {
        let best = 0;
        let bestD = Infinity;
        for (let d = 0; d <= h.view.reach * 1.5; d += 0.05) {
          const [a, b] = on(d);
          const e = Math.hypot(a - sx, b - sy);
          if (e < bestD) [best, bestD] = [d, e];
        }
        assert.ok(bestD < 0.1, `a dash lies on the way (${bestD.toFixed(2)} px off it)`);
        return x + best;
      };
      return quads.flatMap((q) => [back((q[0] + q[6]) / 2, (q[1] + q[7]) / 2), back((q[2] + q[4]) / 2, (q[3] + q[5]) / 2)]);
    };
    const at0 = ends(0);
    const reach = h.view.reach;
    ok(at0.length >= 8 && at0.every((d) => d > 0 && d <= reach * 1.01), `guided somewhere, dashes lie on the way to it and stop at the rim (${at0.length / 2} of them, from ${at0[0].toFixed(0)} m to ${at0.at(-1)!.toFixed(0)} m of ${reach})`);
    const at7 = ends(7);
    const same = at7.filter((a) => at0.some((b) => Math.abs(a - b) < 0.2)).length;
    ok(same >= at7.length - 3, `seven metres on they lie where they lay (${same} of ${at7.length} ends)`);
    ok(ends(1000 - reach * 0.05).length === 0, 'and all but there, there are none');
    h.view.guideX = NaN;
    ok(ends(0).length === 0, 'nor with no guide');
  }
  const quiet = new HoloHud() as Any;
  quiet.attach(overlay);
  bad = '';
  for (let i = 0; i < 30; i++) quiet.draw(camera, 1280, 760);
  ok(!bad, 'a record nothing has filled yet draws without a number that is not one');
  ok([...seen].every((c) => Number.isInteger(c) && c >= 0 && c < Object.keys(COL).length), "every colour is one of the interface's own, by index");

  // A line over the map too long for the room it has is broken in two, and no part of it is off the screen.
  const long = busy(P.SEAT_FOOT, 'round');
  const line = 'weather, hour and draw distance held by the console until they are let go again';
  long.view.held = line;
  let left = Infinity;
  const plain = overlay.image;
  overlay.image = function (pic: unknown, ...a: number[]) {
    left = Math.min(left, this.px);
    return plain.call(this, pic, ...a);
  };
  for (let i = 0; i < 30; i++) frame(long);
  ok(long.wHeld2.text.length > 10 && `${long.wHeld.text} ${long.wHeld2.text}` === line && Math.abs(long.wHeld.text.length - long.wHeld2.text.length) < 12 && left >= 0, `a long line over the map is broken in two ("${long.wHeld.text}" / "${long.wHeld2.text}") and none of it is off the screen`);
  long.view.held = 'hour held';
  for (let i = 0; i < 5; i++) frame(long);
  ok(long.wHeld.text === 'hour held' && !long.wHeld2.text, 'and a short one is whole');
  overlay.image = plain;
  const land = { cleared: 0, clear() { this.cleared++; } };
  long.view.land = long.view.houses = land;
  long.clear();
  ok(land.cleared === 2, 'an arrival clears the land and what stands on it');

  const h = busy(P.SEAT_FOOT, 'round');
  for (let i = 0; i < 200; i++) frame(h);
  const was = shaped;
  for (let i = 0; i < 200; i++) frame(h);
  ok(shaped === was, 'a frame that says what the last one said shapes no text');
  h.fresh();
  frame(h);
  ok(shaped > was, 'a theme switched or a font landed draws the words again');
}

// ---------------------------------------------------------------- what the game's own records become on the way in
{
  const v = V.makeHoloView();
  F.gunReading(v, null, 7, 760);
  ok(v.spread === 7 && [v.heat, v.vent, v.rounds, v.reload].every(Number.isNaN), 'a gun that says nothing of itself leaves its places empty');
  F.gunReading(v, { open: 0.1, heat: 0.4, vent: 0.5, from: 0.3, to: 0.4, rounds: 0, most: 0, load: -1 }, 7, 760);
  ok(v.spread === 38 && v.heat === 0.4 && v.vent === 0.5 && v.ventTo === 0.4 && Number.isNaN(v.rounds) && Number.isNaN(v.reload), 'one that heats shows its heat and its vent, and how far it strays');
  F.gunReading(v, { open: 9, heat: 0, vent: -1, from: 0, to: 0, rounds: 2, most: 5, load: 0.25 }, 7, 760);
  ok(v.spread === 114 && Number.isNaN(v.heat) && v.rounds === 2 && v.roundsMost === 5 && v.reload === 0.25, 'and one that is loaded its rounds, its stray held inside the screen');
  ok(F.sightFor('rifle', false) === V.SIGHT_RIFLE && F.sightFor('', true) === V.SIGHT_FORCE && F.sightFor('', false) === V.SIGHT_NONE, 'a gun has the sight of its kind, a blade the two curves, or none where the player wants none');
  const box = F.outlinePoints({ kind: 'rect', min: [0, 0], max: [100, 50] }, 10, 20);
  ok(box.length === (4 + 2) * 2 * 2 && box[0] === 10 && box[1] === -20 && Math.min(...box.filter((_, i) => i % 2 === 0)) === -90, "an outline is turned into the game's own frame, its long sides cut up");
  const places = F.servicePlaces([{ kind: 'bank', x: 1, z: 2 }, { kind: 'starport', x: 3, z: 4 }, { kind: 'cantina', x: 5, z: 6 }], 0, 0);
  ok([places[2], places[5], places[8]].join() === [V.PLACE_BANK, V.PLACE_PORT, V.PLACE_OTHER].join(), 'and a bank, a port and anything else have a mark each');
  const road = F.roadOf([{ ax: 0, az: 0, bx: 1, bz: 0, half: 9 }, { ax: 1, az: 0, bx: 2, bz: 0, half: 8 }, { ax: 50, az: 50, bx: 51, bz: 50, half: 5, path: 1 }]);
  ok(road.length === 3 * V.ROAD_STRIDE && road[5] === 8 && road[6] === 2, 'a course is its main road alone, its end with it');

  // The road on the map: a round of a few gates a kilometre apart, as some tracks are, and a drawn road of short pieces.
  const gates = Array.from({ length: 18 }, (_, i) => ({ x: Math.cos(i * 0.349) * (i % 3 ? 2400 : 1500), z: Math.sin(i * 0.349) * (i % 2 ? 2100 : 1300) }));
  const grid = { x: gates[17].x + 200, z: gates[17].z - 40 };
  const legsOf = (p: { x: number; z: number }[], path?: number) => p.slice(1).map((b, i) => ({ ax: p[i].x, az: p[i].z, bx: b.x, bz: b.z, half: 12, ...(path === undefined ? {} : { path }) }));
  const bare = V.makeHoloView();
  F.courseInto(bare, legsOf([grid, ...gates, gates[0]]), true, gates);
  ok(bare.roadN === 18 && !bare.roadDrawn && bare.road[0] === gates[0].x && Math.abs(bare.roadAlong[18] - legsOf([...gates, gates[0]]).reduce((s, l) => s + Math.hypot(l.bx - l.ax, l.bz - l.az), 0)) < 1e-6 && gates.every((_, i) => Math.abs(bare.roadGates[i] - bare.roadAlong[i]) < 1e-6), 'a round of gates alone is the way from gate to gate and back to the first, without the way from the grid');
  const bend = (s: number) => ({ x: Math.cos(s / 900) * (900 + 260 * Math.sin(s / 150)), z: Math.sin(s / 900) * (900 + 260 * Math.sin(s / 150)) });
  const lap = Array.from({ length: 707 }, (_, i) => bend((i % 706) * 8.0097));
  const drawn = V.makeHoloView();
  F.courseInto(drawn, legsOf(lap, 0), true, [100, 230, 400, 560, 690].map((i) => lap[i]));
  ok(drawn.roadDrawn && drawn.roadN === 706 && [100, 230, 400, 560, 690].every((i, k) => Math.abs(drawn.roadGates[k] - drawn.roadAlong[i]) < 9), 'and along a drawn road each gate is found where it stands');
  /** Round a course by its own line, `off` metres to one side of it: how often no road is on the map, how often none of it by you, and the worst of what is drawn. */
  const walk = (v: Any, reach: number, off: number) => {
    const way: Any = new HoloRoad();
    const out = { at: 0, none: 0, far: 0, outside: 0, behind: 0, loose: 0, most: 0 };
    const along = v.roadAlong as Float64Array;
    let next = 0;
    while (next < v.roadGates.length - 1 && v.roadGates[next] < 1) next++;
    for (let i = 0; i + 1 < along.length; i++) {
      const a = i * 3;
      const b = ((i + 1) % v.roadN) * 3;
      const l = along[i + 1] - along[i];
      v.heading = Math.atan2(v.road[b] - v.road[a], v.road[b + 1] - v.road[a + 1]);
      for (let d = 0; d < l; d += l > 30 ? 20 : l) {
        const s = along[i] + d;
        while (v.roadGates.some((g: number) => g > s) && v.roadGates[next] <= s) next = (next + 1) % v.roadGates.length;
        if (!v.roadGates.some((g: number) => g > s)) next = 0;
        v.roadNext = next;
        v.reach = reach;
        v.x = v.road[a] + (v.road[b] - v.road[a]) * (d / l) + Math.cos(v.heading) * off;
        v.z = v.road[a + 1] + (v.road[b + 1] - v.road[a + 1]) * (d / l) - Math.sin(v.heading) * off;
        way.back(0.34).lay(v);
        out.at++;
        out.most = Math.max(out.most, way.n);
        if (!way.n) {
          out.none++;
          continue;
        }
        let near = Infinity;
        for (let k = 0; k < way.n; k++) {
          const r = way.rows.subarray(k * STRETCH, (k + 1) * STRETCH);
          for (const e of [0, 2]) {
            if (Math.hypot(r[e], r[e + 1]) > 0.9701) out.outside++;
            near = Math.min(near, Math.hypot(r[e], r[e + 1] + 0.34) * reach);
            // What is on the plate is where the world has it.
            const dx = r[4 + e] - v.x;
            const dz = r[5 + e] - v.z;
            if (Math.abs((-dx * Math.cos(v.heading) + dz * Math.sin(v.heading)) / reach - r[e]) > 1e-9 || Math.abs((dx * Math.sin(v.heading) + dz * Math.cos(v.heading)) / reach - 0.34 - r[e + 1]) > 1e-9) out.loose++;
          }
          if (k && r[8] < way.rows[(k - 1) * STRETCH + 9] - 1e-9) out.behind++;
        }
        if (near > Math.abs(off) + 41) out.far++;
      }
    }
    return out;
  };
  for (const [v, name] of [[bare, 'a round of gates a kilometre apart'], [drawn, 'a drawn road that winds']] as const) {
    for (const reach of [240, 900, 3000]) {
      const on = walk(v, reach, 0);
      const beside = walk(v, reach, 70);
      ok(!on.none && !beside.none && !on.far && !beside.far && !on.outside && !on.behind && !on.loose && !beside.loose && on.most > 5, `${name}, the map reaching ${reach} m: the road is on it all the way round, begins by you, is cut at the rim and lies where it is (${on.at} places, ${on.most} stretches at the most)`);
    }
  }
  const sprint = V.makeHoloView();
  F.courseInto(sprint, legsOf([grid, ...gates.slice(0, 4)]), false, gates.slice(0, 4));
  sprint.roadNext = 3;
  Object.assign(sprint, { reach: 900, x: gates[3].x - 50, z: gates[3].z, heading: Math.PI / 2 });
  const last = new HoloRoad();
  last.back(0.34).lay(sprint);
  ok(sprint.roadN === 5 && last.n > 0 && Math.abs(last.rows[(last.n - 1) * STRETCH + 6] - gates[3].x) < 1e-6, 'one that does not go round ends at its last gate');
}

// ---------------------------------------------------------------- 4. the slots' shapes
{
  const { ICON_IDS, glyphFor } = await import('../../../src/ui/hudIcons.ts');
  const powers = ['Force Jump', 'Force Speed', 'Force Push', 'Force Pull', 'Force Lightning', 'Force Drain', 'Force Grip', 'Force Repulse', 'Force Slow', 'Force Heal', 'Force Protect', 'Force Rage', 'Thermal Detonator', 'Fragmentation Grenade', 'Trip Mine', 'Det Pack', 'Stimpack', 'Flame Thrower', 'Glop Grenade', 'Scanner', 'Bare Hands', 'Start Playing', 'Grapple Rig'];
  const lost = powers.filter((n) => !SIGNED.includes(glyphFor(n)));
  ok(!lost.length, `every ability and gadget has a shape of its own (${lost.join(', ') || `${powers.length} of them`})`);
  ok(SIGNED.every((id) => (ICON_IDS as readonly string[]).includes(id)), "and every shape is one of the icon sheet's marks");
  const area = (p: readonly number[]) => p.reduce((s, _, i) => (i % 2 ? s : s + p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]), 0);
  ok(SIGNED.every((id) => signFor(id).every((p) => area(p) > 0)), 'all of them wound one way, so none cuts a hole in another');
  ok(signFor('nothing') === signFor('nothing') && signFor('nothing').length > 0, 'a mark nobody drew has the plain one');
}

// ---------------------------------------------------------------- 5. the settings, their page, and the game
{
  const S = await import('../../../src/core/settings.ts');
  const { INTERFACE } = await import('../../../src/ui/hudPage.ts');
  const D = S.DEFAULT_SETTINGS as Any;
  const knobs = INTERFACE.flatMap((g: Any) => g.knobs) as Any[];
  const knob = (k: string) => knobs.find((q) => q.key === k);
  const words = (k: string, of: readonly string[]) => knob(k)?.kind === 'choice' && knob(k).choices.map((c: Any) => c.value).join() === of.join() && of.includes(D[k]);
  ok(S.HUD_LOOKS.join() === [...P.HOLO_LOOKS, 'classic'].join() && D.hudLook === 'round', 'a player chooses between the three maps and the display before them, the round one to begin with');
  ok(words('hudLook', S.HUD_LOOKS) && words('hudAurebesh', S.HUD_AUREBESH) && words('hudSlotsAt', S.HUD_SLOTS_AT), 'each choice on the page offers exactly the words the game takes');
  const range = (k: string, r: { min: number; max: number }) => knob(k)?.min === r.min && knob(k).max === r.max && D[k] >= r.min && D[k] <= r.max;
  ok(range('hudMapReach', S.HUD_MAP_REACH) && range('hudMapReachAboard', S.HUD_MAP_REACH_ABOARD) && range('hudMapStrength', S.HUD_STRENGTH_RANGE) && range('hudSightStrength', S.HUD_STRENGTH_RANGE), 'and each slider ends where the console clamps');
  const text = (p: string) => readFileSync(fileURLToPath(new URL(`../../../${p}`, import.meta.url)), 'utf8');
  const main = text('src/main.ts');
  ok(/if \(holo\) this\.holo\.draw\(/.test(main) && /if \(this\.holoOn && !hudOff\) this\.stepHolo\(/.test(main) && /this\.holo\.clear\(\);/.test(main), 'the game fills it, draws it with the overlay, and clears it on a travel');
  ok(/this\.plates\.setQuiet\(on\);/.test(main) && /this\.hud\.setQuiet\(on\);/.test(main) && (text('src/ui/hud.ts').match(/if \(this\.quiet\)/g) ?? []).length === 3, "and the classic display's own pieces rest while it is up");
  const fonts = [...text('src/ui/holo/holoFonts.ts').matchAll(/new URL\('\.\/(fonts\/[^']+)'/g)].map((m) => m[1]);
  const credits = text('CREDITS.md');
  ok(fonts.length === 8 && fonts.every((f) => existsSync(new URL(`../../../src/ui/holo/${f}`, import.meta.url))), 'every face it asks for is in the repository');
  ok(['Chakra Petch', 'News Cycle', 'Aurebesh AF'].every((n) => credits.includes(n)), 'and credited');
  const { HUD_DIALS } = await import('../../../src/ui/hudDials.ts');
  const { HOLO_TUNE } = await import('../../../src/ui/holo/holoHud.ts');
  const dial = (k: string) => HUD_DIALS.groups.flatMap((g: Any) => g.dials).find((d: Any) => d.key === k) as Any;
  const turned = ['holo.houses', 'holo.darkDay', 'holo.roadSeconds', 'holo.modelRate', 'houses.each', 'houses.share'].every((k) => {
    const d = dial(k);
    const was = d.get();
    d.set(d.max);
    const moved = d.get() === d.max && (k.startsWith('holo.') ? (HOLO_TUNE as Any)[k.slice(5)] : (HOUSES_TUNE as Any)[k.slice(7)]) === d.max;
    d.set(was);
    return moved && d.get() === was && was >= d.min && was <= d.max;
  });
  ok(turned, 'the debug menu has sliders for the houses, the dark behind, the road and how often the models are drawn');
  ok(/if \(!lit && this\.holoProjector\) \{[^}]*H\.projector = null;\s*this\.holoProjector\.dispose\(\);\s*this\.holoProjector = null;/.test(main) && /p\.repaint\(\);\s*this\.holo\.projector = p;/.test(main) && /forceContextLoss\(\)/.test(text('src/ui/holo/holoProjector.ts')), 'with Classic up the projector and its surface are let go, and a new one has the colours of the moment it is handed over');
  ok(/const wrecked = !craft && !!run && run\.phase === 'down';/.test(main) && /const seat = wrecked \? SEAT_RIDE :/.test(main) && !/o\.race && !o\.destroyed/.test(main), 'a wreck keeps the race on the screen, and a parked speeder is nobody racing you');
  const { regionOf } = await import('../../../src/data/galaxy.ts');
  const { PLANETS } = await import('../../../src/data/planets.ts');
  const lies = { tatooine: 'Outer Rim', naboo: 'Mid Rim', rori: 'Mid Rim', corellia: 'Core Worlds', talus: 'Core Worlds', kashyyyk: 'Mid Rim', endor: 'Outer Rim', space_ord_mantell: 'Mid Rim', space_naboo: 'Mid Rim', space_heavy1: 'Unknown Regions', gallery: '' };
  ok(Object.entries(lies).every(([p, r]) => regionOf(p) === r) && ['dantooine', 'lok', 'dathomir', 'yavin4', 'mustafar'].every((p) => regionOf(p) === 'Outer Rim') && PLANETS.every((p: Any) => typeof regionOf(p.id) === 'string') && /V\.region = planet \? regionOf\(planet\.id\) : ''/.test(main), 'every world has its own region cut into the map');
  const beam = text('src/ui/holo/holoProjector.ts');
  ok(!/vec3\(\s*[\d.]+\s*\)|0x[0-9a-f]{6}(?!f)|#[0-9a-f]{6}|rgba?\(/i.test(beam.replace(/0xffffff|setClearColor\(0x000000, 0\)/g, '')) && !/#[0-9a-f]{3,8}\b|rgba?\(/i.test((text('src/ui/hud.css').split('the hologram display (')[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '')), 'and the models and the page\'s own pieces take their light from the same eighteen: no colour of their own in either');
  const hud = text('src/ui/holo/holoHud.ts');
  const runes = [...hud.matchAll(/(w\w+) = new Word\([\d.]+, '(?:basic|racer|droid|mando|rim)'/g)].map((m) => m[1]);
  ok(runes.length > 3 && runes.every((n) => n.endsWith('Rune') || n === 'wCraft'), `nothing but a title's own second copy is ever set in Aurebesh alone (${runes.join(', ')})`);
}

// ---------------------------------------------------------------- 6. what a frame makes, in fresh processes
for (const [way, says, fair] of [
  [String(P.SEAT_FOOT), 'on foot, with everything up at once', (a: Made) => a.drawn > 100],
  [String(P.SEAT_SHIP), 'in a ship in a fight', (a: Made) => a.drawn > 100],
  [String(P.SEAT_RIDE), 'in a race', (a: Made) => a.drawn > 100],
  [`lit${P.SEAT_FOOT}`, 'on foot with its holograms', (a: Made) => a.drawn > 100],
  [`lit${P.SEAT_RIDE}`, 'in a race with its holograms, the road on the land', (a: Made) => a.drawn > 100],
  ['scope', 'through a scope', (a: Made) => a.drawn > 40],
  ['land', 'the ground and the houses read for the map as you ride over it', (a: Made) => a.squares > 50],
] as const) {
  const { good, words } = await dozen(fileURLToPath(import.meta.url), ['--alloc', way], fair);
  ok(good, `${says}: ${words}`);
}

console.log(`\nholoHud: ${checks} checks`);
