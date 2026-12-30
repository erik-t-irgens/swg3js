// How long the warm-up (`src/core/gpu/patchWarm.ts`) holds the main thread, and in what order it works, in node over the
// stand-in page and renderer of `warmStand.ts`: a clock only the warm-up's own work moves, and the page's line of tasks run
// one by one, so every turn is timed and every build is known by the turn it was made in.
//
//  1. a street handed over is never one turn: one clock for the warm-up whoever asks and however many ask, the listing on it
//     as the building is; the code before, out of git, went through it whole in one turn;
//  2. in play every object handed over is built, look-alikes too, whatever the queue holds;
//  3. a door behind a street is built in the next slice, and what is wanted now and the rooms go by turns, so neither waits
//     out the other; a ship does not wait behind the Effects switch's sweep; and no more pipelines are in flight than the cap;
//  4. callers interleaved all end, one let go half way (a world left) included;
//  5. behind a loading screen nothing is slower than it was and the look-alikes are skipped as they were;
//  6. an object let go between its listing and its build, or taken down as it waits, throws nothing and its caller is answered;
//  7. the scene is walked for its lights once a slice, the lights and their order three's own walk's;
//  8. what the game hands it, and where the sweep in play stands in the game's own switch;
//  9. a sweep in play that replaces what stands: what is in sight made whole, of the rest each new program once, what three
//     finds standing stepped over, the sun's cascades only where they have moved (and then until every caster has been made
//     ready for them) and one render deep, its answer once every program has landed, and what it left made behind everything
//     else, let go by a world left or a newer sweep.
// Each is shown to catch a fault planted in today's file.
//
// Run: node tools/swg/tests/gpuWarmTurns.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { atBase, withFault } from './atBase.ts';
import { rootOf, standIn, street, type Any, type Stand } from './warmStand.ts';

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

const BUILD = 0.25;
const WALK = 0.05;
const stand: Stand = standIn({ sceneWalk: WALK, build: BUILD });
const FILE = 'src/core/gpu/patchWarm.ts';
/** Where the pass that made this clock was cut from: a call an object, each with a slice of its own. */
const BEFORE = '2435701';
// After the stand-in: the module makes its message channel as it loads.
const today: Any = await import('../../../src/core/gpu/patchWarm.ts');
const before: Any = await atBase(FILE, BEFORE);
const faulty = (from: string, to: string): Promise<Any> => withFault<Any>(FILE, from, to);
/** The slice in play and one piece of work past it, with the message that opens it. */
const SLICE = today.WARM_TUNE.sliceInPlayMs + BUILD + WALK + 0.02;

const camera = new THREE.PerspectiveCamera();
let screen = false;
/** The sun's cascades as they stand (section 9's; none elsewhere). */
let cascades: Any[] = [];
/** A fresh warm-up of a module's over the stand-in, everything it was told to time forgotten. */
const warmOf = (mod: Any): Any => {
  mod.WARM_PATCH.applied = true;
  return mod.installWarm(stand.renderer, stand.native, { shadowNodes: () => cascades, lampRound: () => null, loading: () => screen });
};
type Line = 'now' | 'rooms' | 'street';
/** A set handed over as `World.gpuReady` does: whole today, a call an object in the code before. */
const hand = (warm: Any, objects: THREE.Object3D[], scene: THREE.Object3D, line: Line, dropped: ((o: THREE.Object3D) => void) | null = null, spend = 0): Promise<void> => {
  const list = (o: THREE.Object3D): void => {
    stand.spend(spend);
    void warm.compile(rootOf([o]), camera, scene);
  };
  if (warm.handOver) return warm.handOver(objects, line, list, dropped);
  const mark = warm.mark();
  for (const o of objects) list(o);
  return warm.since(mark);
};
/** How a sweep lists its objects, some at a time (`World.compileFor`), under whatever target `at` answers. */
const listIn =
  (warm: Any, scene: THREE.Object3D, at: () => unknown = () => null) =>
  (objects: readonly THREE.Object3D[]): void => {
    stand.renderer.setRenderTarget(at());
    void warm.compile(rootOf(objects.slice()), camera, scene);
    stand.renderer.setRenderTarget(null);
  };
/** The programs of a street's materials built beforehand, as where a street like it was met before. */
const met = async (warm: Any, objects: THREE.Object3D[], scene: THREE.Object3D): Promise<void> => {
  await stand.task(() => void hand(warm, objects, scene, 'now'));
  await stand.run();
  stand.reset();
};
const countOf = (o: THREE.Object3D): number => stand.built.filter((b) => b.object === o).length;

// ---------------------------------------------------------------- 1 and 2. a street in play
/** Two hundred houses of twelve materials, brought by one caller or by one each, all in one task. */
async function streetInPlay(mod: Any, how: 'whole' | 'a caller each', known: boolean, spend = 0): Promise<{ longest: number; built: number; answered: boolean }> {
  screen = false;
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const all = street(scene, 212, 12);
  stand.reset();
  if (known) await met(warm, all.slice(0, 12), scene);
  const houses = all.slice(12);
  let answered = 0;
  const callers = how === 'whole' ? [houses] : houses.map((o) => [o]);
  await stand.task(() => {
    for (const c of callers) void hand(warm, c, scene, 'street', null, spend).then(() => answered++);
  });
  await stand.run(() => answered === callers.length);
  return { longest: stand.longest(), built: houses.filter((o) => countOf(o) === 1).length, answered: answered === callers.length };
}

if (before) {
  const was = await streetInPlay(before, 'whole', true);
  ok(was.longest > 59 && was.built === 200, `the code before, handed 200 houses in play: one turn of ${was.longest.toFixed(1)} ms`);
} else console.log('skip the code before: git cannot answer here');
{
  const whole = await streetInPlay(today, 'whole', true);
  ok(whole.longest <= SLICE && whole.answered, `today: the longest turn is ${whole.longest.toFixed(2)} ms, the slice and one piece of work, and the caller is answered`);
  ok(whole.built === 200, 'and every one of the 200 has its own buffers built ahead, look-alikes too');
  const each = await streetInPlay(today, 'a caller each', true);
  ok(each.longest <= SLICE && each.built === 200 && each.answered, `two hundred callers in one task share the one clock (${each.longest.toFixed(2)} ms at most) and are all answered`);
  const fresh = await streetInPlay(today, 'whole', false);
  ok(fresh.built === 200 && fresh.longest <= SLICE, 'and where their programs are new, and so in flight as the look-alikes come up, every one is built all the same');
  const slowList = await streetInPlay(today, 'whole', true, 0.5);
  ok(slowList.longest <= SLICE + 0.5 && slowList.built === 200, `a listing that costs more than the building spends the same clock (${slowList.longest.toFixed(2)} ms at most)`);

  const ownClock = await faulty('else if (waited || !deps.loading()) return;', '');
  const bad = await streetInPlay(ownClock, 'a caller each', true);
  ok(bad.longest > 2 * SLICE, `the check catches a clock each caller sets back (${bad.longest.toFixed(1)} ms)`);
  const skips = await faulty('const met = it.a[0]?.userData?.swgKeeper === true ? null : deps.loading() ? seen : (of?.programs ?? null);', 'const met = seen;');
  const skipped = await streetInPlay(skips, 'whole', true);
  ok(skipped.built < 200, `and a skip that comes on in play while the queue is full (${skipped.built} of 200 built)`);
}

// ---------------------------------------------------------------- 3. who goes first
/** A street handed over and one slice into it, then a door: how many turns after it the door is built in, and whether a house was built before it. */
async function doorAfterStreet(mod: Any): Promise<number> {
  screen = false;
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const houses = street(scene, 400, 12);
  const door = street(scene, 1, 1, 'door');
  let over = false;
  stand.reset();
  await stand.task(() => void hand(warm, houses, scene, 'street'));
  await stand.task(() => void hand(warm, door, scene, 'rooms').then(() => (over = true)));
  const handed = stand.turns.length;
  await stand.run(() => over);
  await stand.run();
  assert.equal(stand.built.length, 401, 'the street is built after it, whole');
  return slicesTo(handed, stand.built.find((b) => b.object === door[0])!.turn);
}
/** How many slices of the warm-up's work it took from the turn numbered `from` to the one numbered `to`, that one with them. */
const slicesTo = (from: number, to: number): number => stand.turns.slice(from, to + 1).filter((t) => t.built.length > 0).length;
/** Work that costs more than a slice a piece, wanted now and in the rooms' line at once: how far each got in the first eight builds. */
async function byTurns(mod: Any): Promise<{ now: number; rooms: number }> {
  screen = false;
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const ship = street(scene, 12, 12, 'ship');
  const rooms = street(scene, 12, 12, 'room');
  stand.reset();
  stand.costs.build = 4;
  try {
    await stand.task(() => {
      void hand(warm, ship, scene, 'now');
      void hand(warm, rooms, scene, 'rooms');
    });
    await stand.run();
  } finally {
    stand.costs.build = BUILD;
  }
  const first = stand.built.slice(0, 8).map((b) => b.object as THREE.Mesh);
  return { now: first.filter((o) => ship.includes(o)).length, rooms: first.filter((o) => rooms.includes(o)).length };
}
{
  const turns = await doorAfterStreet(today);
  ok(turns === 1, 'a door handed over behind a street of 400 is built in the next slice');
  const both = await byTurns(today);
  ok(both.now === 4 && both.rooms === 4, `a ship and a building's rooms go by turns, each piece longer than a slice: ${both.now} and ${both.rooms} of the first eight`);

  const last = await faulty('return (roomsHad ? rooms[0] : wanted) ?? street[0] ?? sweep[0] ?? behind[0];', 'return wanted ?? street[0] ?? rooms[0] ?? sweep[0] ?? behind[0];');
  ok((await doorAfterStreet(last)) > 10, 'the check catches the rooms left behind the street');
  const starved = await faulty('roomsHad = rooms.length > 0 && !(roomsHad && wanted !== undefined);', 'roomsHad = rooms.length > 0 && wanted === undefined;');
  ok((await byTurns(starved)).rooms === 0, "and the rooms left to wait out all that is wanted now");
}
{
  // The Effects switch's sweep in play hands over everything in sight; a ship handed over after goes before what of it waits.
  const shipInSweep = async (mod: Any): Promise<{ first: number; built: number }> => {
    screen = false;
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const all = street(scene, 800, 12);
    const ship = street(scene, 6, 6, 'ship');
    stand.reset();
    await stand.task(() => void warm.sweep(all, [], listIn(warm, scene)));
    await stand.task(() => void hand(warm, ship, scene, 'now'));
    const handed = stand.built.length;
    await stand.run();
    // What of the sweep was built between the ship's hand-over and the last of the ship: nothing but what its programs left room for.
    const lastOf = stand.built.findLastIndex((b) => ship.includes(b.object as THREE.Mesh));
    return { first: lastOf + 1 - handed - ship.length, built: stand.built.length };
  };
  const swept = await shipInSweep(today);
  ok(swept.first === 0 && swept.built === 806, "a ship handed over during the Effects switch's sweep is built before any more of it, and the sweep is finished");
  const behind = await shipInSweep(await faulty('const wanted = now[0] ?? outright[0];', 'const wanted = sweep[0] ?? now[0] ?? outright[0];'));
  ok(behind.first > 100, `the check catches a ship left behind the sweep (${behind.first} of it first)`);

  // New ground met while a sweep waits minutes on a driver that has never seen its programs: it does not wait for the sweep's end.
  const groundInSweep = async (mod: Any): Promise<{ ground: number; sweep: number }> => {
    screen = false;
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const known = street(scene, 40, 4, 'ground');
    await met(warm, known.slice(0, 4), scene);
    const all = street(scene, 60, 60);
    stand.costs.land = mod.WARM_TUNE.newMs + 500;
    const at = { ground: 0, sweep: 0 };
    try {
      const from = stand.now();
      await stand.task(() => {
        void warm.sweep(all, [], listIn(warm, scene)).then(() => (at.sweep = stand.now() - from));
        void hand(warm, known.slice(4), scene, 'street').then(() => (at.ground = stand.now() - from));
      });
      await stand.run();
    } finally {
      stand.costs.land = 5;
    }
    return at;
  };
  const meanwhile = await groundInSweep(today);
  ok(meanwhile.ground > 0 && meanwhile.ground < 2000 && meanwhile.sweep > 20000, `new ground whose programs stand is ready ${(meanwhile.ground / 1000).toFixed(1)} s after it was handed over, once one of the sweep's has landed, with a sweep of ${(meanwhile.sweep / 1000).toFixed(0)} s going on`);
  const held = await groundInSweep(await faulty('?? street[0] ?? sweep[0] ??', '?? sweep[0] ?? street[0] ??'));
  ok(held.ground > 10000, `the check catches it held till the sweep is over (${(held.ground / 1000).toFixed(0)} s)`);
}
{
  // Pipelines slow to land, each of its own program: the browser's own process is never handed more than so many at once. Told
  // as they come, the most out at once before the first has landed and after it.
  const mostOut = async (mod: Any, land: number, behind = false): Promise<{ first: number; after: number }> => {
    screen = behind;
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const all = street(scene, 120, 120);
    const most = { first: 0, after: 0 };
    stand.reset();
    stand.costs.land = land;
    const from = stand.now();
    // What the first burst had out is all landed by then, and one asked for since.
    stand.onBuild = () => {
      const out = warm.inFlightNow() + 1;
      const at = stand.now() - from;
      if (at < land) most.first = Math.max(most.first, out);
      else if (at > land * 2.5) most.after = Math.max(most.after, out);
    };
    try {
      await stand.task(() => void hand(warm, all, scene, 'street'));
      await stand.run();
    } finally {
      stand.costs.land = 5;
      stand.onBuild = null;
      screen = false;
    }
    assert.equal(stand.built.length, 120, 'every one is built all the same');
    return most;
  };
  const { inFlight, inFlightInPlay, inFlightNew, newMs } = today.WARM_TUNE;
  const kept = await mostOut(today, 60);
  ok(kept.first === inFlightInPlay && kept.after === inFlightInPlay, `in play ${kept.first} pipelines are in flight at most where they land soon, and every object is built as they land`);
  const fresh = await mostOut(today, newMs + 500);
  ok(fresh.first === inFlightInPlay && fresh.after === inFlightNew, `and ${fresh.after} once one has taken the driver longer than a second: no frame then stands behind a queue of them`);
  const screened = await mostOut(today, 60, true);
  ok(screened.first === inFlight && screened.after <= inFlight, `behind a loading screen, where nothing drawn waits, ${screened.first}`);
  const flood = await mostOut(await faulty('if (full() || spent()) {', 'if (spent()) {'), 60);
  ok(flood.first > inFlightInPlay, `the check catches a cap not held (${flood.first})`);
  const same = await mostOut(await faulty('newToDriver = performance.now() - askedAt > WARM_TUNE.newMs;', 'newToDriver = false;'), newMs + 500);
  ok(same.after === inFlightInPlay, `and one that stays as it was where the driver is slow (${same.after})`);
}

// ---------------------------------------------------------------- 4. three callers, one let go half way
async function worldLeft(mod: Any): Promise<{ ship: boolean; streetA: boolean; door: boolean; next: boolean; builtAfter: number; told: number; idle: boolean; shipBuilt: number; most: number }> {
  screen = false;
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const a = street(scene, 120, 12, 'a');
  const door = street(scene, 40, 4, 'door');
  const ship = street(scene, 40, 4, 'ship');
  const got = { ship: false, streetA: false, door: false, next: false };
  let told = 0;
  let idle = false;
  stand.reset();
  await stand.task(() => void hand(warm, a, scene, 'street').then(() => (got.streetA = true)));
  await stand.task(() => void hand(warm, ship, scene, 'now').then(() => (got.ship = true)));
  await stand.task(() => void hand(warm, door, scene, 'rooms', () => told++).then(() => (got.door = true)));
  await stand.run(() => stand.built.length >= 60, 400);
  // The world is left: what is of it is let go, and the next one brings its own.
  const next = street(scene, 30, 3, 'next');
  await stand.task(() => warm.letGo());
  const at = stand.built.length;
  await stand.task(() => void hand(warm, next, scene, 'street').then(() => (got.next = true)));
  void warm.compiled().then(() => (idle = true));
  await stand.run(undefined, 2000).catch(() => undefined);
  const gone = new Set<THREE.Object3D>([...a, ...door]);
  return { ...got, builtAfter: stand.built.slice(at).filter((b) => gone.has(b.object)).length, told, idle, shipBuilt: ship.filter((o) => countOf(o) === 1).length, most: stand.longest() };
}
{
  const left = await worldLeft(today);
  ok(left.ship && left.streetA && left.door && left.next && left.idle, 'three callers by turns, a world left half way and another begun: every caller is answered and the warm-up comes to rest');
  ok(left.builtAfter === 0 && left.told > 0, `nothing of the world that was left is built after it (${left.told} of its rooms' owners told so)`);
  ok(left.shipBuilt === 40 && left.most <= SLICE, 'the ship is built whole, and no turn is longer than the slice');
  const silent = await faulty('      h.job.left -= items;\n      done(h.job);', '      h.job.left -= items;');
  ok(!(await worldLeft(silent)).streetA, 'the check catches a caller let go and never answered');
}

// ---------------------------------------------------------------- 5. behind a loading screen
interface Screen {
  ms: number;
  built: number;
  /** How many of the four tiers went through in the task they were handed over in, with no pause. */
  atOnce?: number;
}
/** Four tiers of fifty handed over a task each behind a screen that draws a frame of 5 ms wherever it is let. */
async function behindScreen(mod: Any, materials: number, known: boolean): Promise<Screen> {
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const all = street(scene, materials + 200, materials);
  screen = true;
  stand.reset();
  if (known) await met(warm, all.slice(0, materials), scene);
  stand.costs.frame = 5;
  stand.costs.every = 16.7;
  const from = stand.now();
  let over = 0;
  let atOnce = 0;
  for (let k = 0; k < 4; k++) {
    await stand.task(() => void hand(warm, all.slice(materials + k * 50, materials + k * 50 + 50), scene, 'street').then(() => over++));
    if (over === k + 1) atOnce++;
  }
  await stand.run(() => over === 4);
  stand.costs.frame = stand.costs.every = 0;
  screen = false;
  return { ms: stand.now() - from, built: stand.built.length, atOnce };
}
{
  /** What the code before took, for where git cannot hand it over. */
  const WAS: Screen[] = [
    { ms: 60, built: 200 },
    { ms: 18, built: 12 },
    { ms: 80.2, built: 200 },
  ];
  const CASES: [number, boolean, string][] = [
    [12, true, 'programs standing'],
    [12, false, 'twelve programs new'],
    [200, false, 'two hundred programs new'],
  ];
  for (let i = 0; i < CASES.length; i++) {
    const [materials, known, what] = CASES[i];
    const was = before ? await behindScreen(before, materials, known) : WAS[i];
    const is = await behindScreen(today, materials, known);
    ok(is.ms <= was.ms + 0.01 && is.built === was.built, `behind a screen, ${what}: ${is.ms.toFixed(1)} ms against ${was.ms.toFixed(1)} before, ${is.built} of 200 built against ${was.built}`);
  }
  const standing = await behindScreen(today, 12, true);
  ok(standing.atOnce === 4, 'and a tier whose programs stand goes through in the turn it was handed over in: no pause lets a loading frame in');
  const pauses = await behindScreen(await faulty('else if (waited || !deps.loading()) return;', 'else return;'), 12, true);
  ok(pauses.atOnce! < 4, `the check catches a pause behind the screen (${pauses.atOnce} of the four at once)`);
}

// ---------------------------------------------------------------- 6. let go while it waits
async function letGoInQueue(mod: Any): Promise<{ answered: boolean; built: number; errors: number; gone: number; told: THREE.Object3D[]; ends: boolean }> {
  screen = false;
  const warm = warmOf(mod);
  const scene = new THREE.Scene();
  const all = street(scene, 40, 40);
  let answered = false;
  const told: THREE.Object3D[] = [];
  const errors = mod.WARM_STATS.errors;
  stand.reset();
  // Three throws on what is disposed under it: the thirtieth's geometry goes as it is listed, before its build.
  const disposed = all[30];
  stand.onBuild = (o) => {
    if (o === disposed) throw new Error('its geometry has gone');
  };
  await stand.task(() => void hand(warm, all, scene, 'street', (o) => told.push(o)).then(() => (answered = true)));
  // And two of them taken out of the world while they wait their turn.
  await stand.task(() => scene.remove(all[33], all[35]));
  let ends = true;
  await stand.run(() => answered, 2000).catch(() => (ends = false));
  stand.onBuild = null;
  await stand.run(undefined, 2000).catch(() => (ends = false));
  return { answered, built: stand.built.length, errors: mod.WARM_STATS.errors - errors, gone: countOf(all[33]) + countOf(all[35]), told, ends };
}
{
  const g = await letGoInQueue(today);
  ok(g.answered && g.ends && g.errors === 1 && g.built === 37, 'an object that three throws on at its build: nothing thrown on, the rest built and the caller answered');
  ok(g.gone === 0 && g.told.length === 2, 'and two taken down as they waited are not built (three would keep their buffers for good), their owner told');
  const leaks = await letGoInQueue(await faulty('if (h.loose === null || inScene(o) || h.loose.has(o)) return false;','if (o !== null) return false;'));
  ok(leaks.gone === 2, 'the check catches what was taken down being built');
  // What never stood in anything (a stand-in made for the warm-up alone) is built like any other.
  const warm = warmOf(today);
  const loose = street(new THREE.Group(), 1, 1)[0];
  loose.removeFromParent();
  stand.reset();
  await stand.task(() => void hand(warm, [loose], new THREE.Scene(), 'street'));
  await stand.run();
  ok(countOf(loose) === 1, 'and one handed over with no parent is built');
}

// ---------------------------------------------------------------- 7. the lights
{
  screen = false;
  const warm = warmOf(today);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  const lamp = new THREE.PointLight();
  const dark = new THREE.Group();
  dark.visible = false;
  const hidden = new THREE.PointLight();
  dark.add(hidden);
  const room = new THREE.PointLight();
  room.layers.set(1);
  const holder = new THREE.Group();
  holder.add(lamp);
  scene.add(sun, holder, dark, room);
  const houses = street(scene, 200, 12);
  const kept: THREE.Object3D[][] = [];
  stand.reset();
  await stand.task(
    () =>
      void warm.handOver(houses, 'street', (o: THREE.Object3D) => {
        void warm.compile(rootOf([o]), camera, scene);
        kept.push(stand.lights);
      }),
  );
  await stand.run();
  const slices = stand.turns.filter((t) => t.built.length > 0).length;
  ok(kept.length === 200 && kept.every((l) => l.length === 2 && l[0] === sun && l[1] === lamp), "every listing gathers the lights three's own walk does, in its order: what the pass sees, and nothing under what is hidden");
  ok(stand.walks <= slices + 1 && stand.walks < 25, `for ${stand.walks} walks of the scene over ${slices} slices, where 200 listings took 200`);
  ok(!Object.hasOwn(scene, 'traverseVisible'), 'and the scene is left as it was');
  // A light put out between two slices is out for the next.
  const seenLit: number[] = [];
  const more = street(scene, 60, 12);
  await stand.task(
    () =>
      void warm.handOver(more, 'street', (o: THREE.Object3D) => {
        void warm.compile(rootOf([o]), camera, scene);
        seenLit.push(stand.lights.length);
      }),
  );
  await stand.task(() => (lamp.visible = false));
  await stand.run();
  ok(seenLit[0] === 2 && seenLit.at(-1) === 1, 'a light put out between two slices is out of the next one');
  // A hidden mesh with a light under it, shown for its own listing alone: that walk is three's own.
  const carrier = street(scene, 1, 1, 'carrier')[0];
  carrier.visible = false;
  carrier.add(new THREE.PointLight());
  await stand.task(() => void hand(warm, [carrier], scene, 'street'));
  await stand.run();
  ok(stand.lights.length === 2 && carrier.visible === false, 'and a mesh shown for its listing alone shows the light under it to that listing, as it did');

  // What the stand-in stands for: three's compile asks the scene's `traverseVisible` for its lights and for nothing else.
  const src = readFileSync(new URL('../../../node_modules/three/src/renderers/common/Renderer.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const from = src.indexOf('\tasync compileAsync(');
  const body = src.slice(from, src.indexOf('\n\t}\n', from));
  ok(from > 0 && (body.match(/traverseVisible/g) ?? []).length === 1 && /targetScene\.traverseVisible\( function \( object \) \{\s*if \( object\.isLight && object\.layers\.test\( camera\.layers \) \) \{\s*renderList\.pushLight\( object \);\s*\}\s*\} \);/.test(body), "three's own compile walks the scene for its lights alone, by the one call the kept lights answer");
}

// ---------------------------------------------------------------- 8. what the game hands it
{
  const text = (rel: string): string => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const world = text('src/world/world.ts');
  const stream = text('src/world/layoutStream.ts');
  ok(world.includes('return GPU.rt!.handOver(objects, line, (o) => this.listPasses(o, own), own?.dropped ? (o) => own.dropped!(o) : null);'), "the world hands a set over whole, each object listed when its turn comes, and an owner's `dropped` with it");
  ok(world.includes("if (GPU.webgpu) return this.gpuReady(objects, own, urgent ? 'now' : rooms ? 'rooms' : 'street');"), 'what is urgent, the rooms and the scenery each in their own line');
  ok(stream.includes('void this.prepare(made, true).catch(') && /private prepareDoors\(objects: THREE\.Object3D\[\]\): Promise<void> \{\s*if \(SHADER_PACING\) return this\.prepareStreamed\(objects, true\);/.test(world), "a building's rooms and its doors say what they are");
  ok(/this\.programs\.clear\(\);\s*if \(GPU\.webgpu\) GPU\.rt!\.letGoWaiting\(\);/.test(world), "and a world unloading lets go of what waits, as it does of the queue's");

  /** A method's own text, from its first line to its closing brace. */
  const method = (src: string, head: string): string => {
    const at = src.indexOf(head);
    assert.ok(at > 0, `the method stands: ${head.trim()}`);
    return src.slice(at, src.indexOf('\n  }\n', at));
  };
  const sweeps = method(world, '  private async sweepInPlay(');
  ok(/last\.settled = !near\.length && !others\.length;\s*if \(last\.settled\) break;/.test(sweeps) && (sweeps.match(/await /g) ?? []).length === 1 && sweeps.indexOf('await GPU.rt!.sweep(near, others, list);') > sweeps.indexOf('if (last.settled) break;'), "the world's sweep in play walks the scene until a walk finds nothing, and waits on nothing after that walk");
  ok(/if \(sw === null\) this\.sweepBehind\(whole\);/.test(sweeps) && /const n = this\.sweepNo;\s*void this\.nextFrame\(\)\.then\(\(\) => \{[\s\S]*if \(n !== this\.sweepNo/.test(method(world, '  private sweepBehind(')), 'what it leaves goes behind the new picture a frame later, and not where a newer sweep has begun');
  const everything = method(world, '  private async compileEverything(');
  const leaves = everything.indexOf('await this.sweepInPlay(r, camera, target, objects, onProgress);\n      if (airCovered) this.airBuilt(target);\n      return 0;');
  ok(leaves > 0, 'and is the last thing a sweep in play does before the caller changes over');
  const main = text('src/main.ts');
  const reconcile = method(main, '  private async reconcileEffects(): Promise<void> {');
  const compiled = reconcile.indexOf('await this.world.compileAllAsync(');
  const changed = reconcile.indexOf('this.postfx = next;', compiled);
  ok(compiled > 0 && changed > compiled && !/await /.test(reconcile.slice(compiled + 6, changed)) && reconcile.indexOf('if (GPU.webgpu) this.gpuChangedOver();') > changed && /this\.world\.gpuSwitchOver\(\);\s*$/.test(method(main, '  private gpuChangedOver(): void {')),'the Effects switch changes over in the task that walk ended in, and hands over the rest after it');
}

// ---------------------------------------------------------------- 9. a sweep in play that replaces what stands
{
  screen = false;
  /** The target the pictures of this section are drawn into, and the three cascades of its sun. */
  const chain = { name: 'chain' };
  const sun = (): Any[] => Array.from({ length: 3 }, (_, i) => ({ shadowMap: { name: `map ${i}` }, shadow: { camera: new THREE.OrthographicCamera() }, getShadowMaterial: () => sunMaterials[i] }));
  const sunMaterials = Array.from({ length: 3 }, () => new THREE.MeshBasicMaterial());
  /** Forty houses in sight of eight materials, and two hundred elsewhere of the same eight and four of their own. */
  const town = (): { scene: THREE.Scene; near: THREE.Mesh[]; far: THREE.Mesh[] } => {
    const scene = new THREE.Scene();
    const near = street(scene, 40, 8, 'near');
    const far = street(scene, 200, 12, 'far');
    far.forEach((o, i) => {
      if (i % 12 < 8) o.material = near[i % 12].material;
      o.castShadow = true;
    });
    for (const o of near) o.castShadow = true;
    return { scene, near, far };
  };
  const swept = async (mod: Any, warm: Any, t: ReturnType<typeof town>, near: THREE.Object3D[], far: THREE.Object3D[], at: () => unknown = () => null): Promise<void> => {
    stand.reset();
    let over = false;
    await stand.task(() => void warm.sweep(near, far, listIn(warm, t.scene, at)).then(() => (over = true)));
    await stand.run(() => over);
  };
  /** What a sweep left, handed over as the world does once the picture has changed over; nothing where it left nothing. */
  const leave = async (warm: Any, t: ReturnType<typeof town>, far: THREE.Object3D[], at: () => unknown = () => null, until?: () => boolean): Promise<void> => {
    await stand.task(() => void warm.sweepRest(far, listIn(warm, t.scene, at)));
    await stand.run(until);
  };
  const builtOf = (objects: readonly THREE.Object3D[]): number => stand.built.filter((b) => objects.includes(b.object)).length;

  // In sight whole, the rest a program each; then the same again, all of it standing.
  const twice = async (mod: Any): Promise<{ near: number; far: number; again: number; longest: number }> => {
    const warm = warmOf(mod);
    const t = town();
    await swept(mod, warm, t, t.near, t.far);
    const first = { near: builtOf(t.near), far: builtOf(t.far), longest: stand.longest() };
    await swept(mod, warm, t, t.near, []);
    return { ...first, again: stand.built.length };
  };
  const once = await twice(today);
  ok(once.near === 40 && once.far === 4, `a sweep makes each of the 40 in sight whole and, of 200 elsewhere, one of each of the 4 programs nothing in sight has (${once.near} and ${once.far})`);
  ok(once.longest <= today.WARM_TUNE.sliceSweepMs + BUILD + WALK + 0.02, `in turns no longer than its slice (${once.longest.toFixed(2)} ms at most)`);
  ok(once.again === 0, 'and a sweep over what stands builds nothing');
  const all = await twice(await faulty('if (met.has(key) && (met === seen || of!.oncePerProgram)) {', 'if (met.has(key) && met === seen) {'));
  ok(all.far === 200, `the check catches the rest made whole before the picture changes over (${all.far})`);
  const anew = await twice(await faulty('if (r._pipelines.get(ro).pipeline !== undefined) WARM_STATS.stood++;', 'if (ro === null) WARM_STATS.stood++;'));
  ok(anew.again === 40, `and what stands built again (${anew.again})`);

  // The sun: its cascades listed with the picture where they are not the ones last swept for, one render deep, and not else.
  const suns = async (mod: Any): Promise<{ first: number; other: number; moved: number; screened: number; depth: boolean }> => {
    cascades = sun();
    stand.renderer.shadowMap.enabled = true;
    stand.renderer._callDepth = -1;
    try {
      const warm = warmOf(mod);
      const t = town();
      const maps = (): Set<unknown> => new Set(cascades.map((c) => c.shadowMap));
      const cast = (): number => stand.built.filter((b) => maps().has(b.target)).length;
      await swept(mod, warm, t, t.near, []);
      const first = cast();
      const pictures = stand.built.filter((b) => !maps().has(b.target));
      const depth = pictures.length === 40 && pictures.every((b) => b.depth === 0) && stand.built.filter((b) => maps().has(b.target)).every((b) => b.depth === 1);
      await leave(warm, t, []);
      await swept(mod, warm, t, t.near, [], () => chain);
      const other = cast();
      cascades[1].shadowMap = { name: 'another' };
      await swept(mod, warm, t, t.near, [], () => chain);
      const moved = cast();
      // A loading screen's own sweep has just listed every caster for the sun as it is now.
      cascades[2].shadowMap = { name: 'and another' };
      warm.sunSwept();
      await swept(mod, warm, t, t.near, []);
      return { first, other, moved, screened: cast(), depth };
    } finally {
      cascades = [];
      stand.renderer.shadowMap.enabled = false;
      stand.renderer._callDepth = -1;
    }
  };
  const lit = await suns(today);
  ok(lit.first === 120 && lit.other === 0, `a first sweep lists the casters for the three cascades (${lit.first}); one into another target lists none (${lit.other})`);
  ok(lit.moved === 40, `where one cascade's map is another, its casters are listed again and the other two stand (${lit.moved})`);
  ok(lit.screened === 0, 'and none after a loading screen has swept the whole scene for the sun as it is');
  ok(lit.depth, "each caster's buffers are made one render deep, where three draws the map, and the picture's at its own");
  const always = await suns(await faulty('(of === null || of.sun)', '(of === null || of.job !== null)'));
  ok(always.other === 0 && always.screened > 0, `the check catches cascades listed whatever moved (${always.screened})`);
  const shallow = await suns(await faulty('if (shadow) r._callDepth++;', 'if (shadow) r._callDepth += 0;'));
  ok(!shallow.depth, "and a caster listed at the picture's own depth");

  // A sweep comes in rounds, each of what the ones before it have not met, and what it left after them: a sun found moved is moved
  // for all of it, until every caster has been made ready for it. Answers the casters with no shadow draw of their own made.
  const moves = async (mod: Any): Promise<{ late: number; rest: number; next: number; begun: number; undone: number }> => {
    cascades = sun();
    stand.renderer.shadowMap.enabled = true;
    try {
      const warm = warmOf(mod);
      const t = town();
      const late = street(t.scene, 10, 5, 'late');
      for (const o of late) o.castShadow = true;
      const made = new Map<unknown, Set<THREE.Object3D>>();
      const noted = (): void => {
        for (const c of cascades) if (!made.has(c.shadowMap)) made.set(c.shadowMap, new Set());
        for (const b of stand.built) made.get(b.target)?.add(b.object);
        stand.reset();
      };
      const without = (objects: readonly THREE.Object3D[]): number => objects.filter((o) => cascades.some((c) => !made.get(c.shadowMap)?.has(o))).length;
      await swept(mod, warm, t, t.near, t.far);
      noted();
      await swept(mod, warm, t, late, []);
      noted();
      const lateLeft = without(late);
      await leave(warm, t, t.far);
      noted();
      const rest = without(t.far);
      await swept(mod, warm, t, t.near, [], () => chain);
      const next = stand.built.filter((b) => cascades.some((c) => c.shadowMap === b.target)).length;
      noted();
      // One cascade's map another again, and what the sweep left let go part way by a newer one.
      cascades[0].shadowMap = { name: 'another' };
      await swept(mod, warm, t, t.near, [], () => chain);
      noted();
      await leave(warm, t, t.far, () => chain, () => builtOf(t.far) >= 20);
      noted();
      const begun = without(t.far);
      await swept(mod, warm, t, t.near, []);
      // Until what the rest had out has landed too, and it has been answered.
      await stand.run();
      noted();
      await leave(warm, t, t.far);
      noted();
      return { late: lateLeft, rest, next, begun, undone: without(t.far) };
    } finally {
      cascades = [];
      stand.renderer.shadowMap.enabled = false;
    }
  };
  const moved = await moves(today);
  ok(moved.late === 0 && moved.rest === 0, 'what a second round finds and what the sweep left are made ready for a moved sun as its first round is');
  ok(moved.next === 0, 'and the next sweep lists no caster for it again');
  ok(moved.begun > 0 && moved.undone === 0, `a rest let go part way (${moved.begun} casters to go) is no rest done: the next sweep still finds the sun moved, and all of them are made`);
  const forgot = await moves(await faulty('      sweeps--;\n    });', '      sweeps--;\n      sunOf = sunNow();\n    });'));
  ok(forgot.late === 10 && forgot.rest > 100, `the check catches a sun forgotten once the first round is over (${forgot.rest} casters of the rest left without)`);
  ok((await moves(await faulty('      if (at === restsLetGo) sunOf = sun;', '      sunOf = sun;'))).undone > 0, 'and a rest let go taken for one done');

  // A pipeline another caller asked for, not landed yet: the second is answered when it lands, not before.
  const shared = async (mod: Any): Promise<number> => {
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const [a, b] = street(scene, 2, 1);
    stand.reset();
    stand.costs.land = 60;
    const from = stand.now();
    let at = 0;
    try {
      await stand.task(() => {
        void hand(warm, [a], scene, 'now');
        void hand(warm, [b], scene, 'now').then(() => (at = stand.now()));
      });
      await stand.run();
    } finally {
      stand.costs.land = 5;
    }
    return at - from;
  };
  ok((await shared(today)) >= 60, 'an object whose pipeline another caller has asked for waits for it to land');
  ok((await shared(await faulty('if (out !== undefined) {', 'if (out === null) {'))) < 60, 'the check catches its caller answered before anything of it could be drawn');

  // A driver that has never seen the program and takes many times `landMs` over it: in play it is waited for, its place in flight
  // its own till it lands; behind a loading screen, which has to open, it is counted lost.
  const slow = async (mod: Any, behind: boolean): Promise<{ early: boolean; out: number; end: boolean }> => {
    const was = mod.WARM_TUNE.landMs;
    mod.WARM_TUNE.landMs = 15;
    stand.costs.land = 5000;
    screen = behind;
    try {
      const warm = warmOf(mod);
      const scene = new THREE.Scene();
      const [a] = street(scene, 1, 1);
      let answered = false;
      stand.reset();
      await stand.task(() => void hand(warm, [a], scene, 'now').then(() => (answered = true)));
      await stand.run(() => stand.built.length > 0);
      await new Promise((r) => setTimeout(r, 80));
      const early = answered;
      const out = warm.pending().inFlight;
      await stand.run();
      return { early, out, end: answered };
    } finally {
      mod.WARM_TUNE.landMs = was;
      stand.costs.land = 5;
      screen = false;
    }
  };
  const waits = await slow(today, false);
  ok(!waits.early && waits.out === 1 && waits.end, 'in play a pipeline is waited for until it has landed, however long the driver takes, and holds its place in flight till then');
  const screened = await slow(today, true);
  ok(screened.early && screened.out === 0, 'behind a loading screen no longer than its bound: the screen has to open');
  const givesUp = await slow(await faulty('if (deps.loading()) finish(true);', 'if (over === false) finish(true);'), false);
  ok(givesUp.early && givesUp.out === 0, 'the check catches one given up in play: its owner told that it can be drawn, and its place handed on');

  // What a sweep leaves: after everything else that waits, on the shorter slice, and let go with what it belongs to.
  const left = async (mod: Any): Promise<{ houseNext: boolean; built: number; gone: number; after: number; longest: number; idle: boolean }> => {
    const warm = warmOf(mod);
    const t = town();
    const block = new THREE.Group();
    const inBlock = t.far.slice(150);
    for (const o of inBlock) block.add(o);
    t.scene.add(block);
    await swept(mod, warm, t, t.near, t.far);
    stand.reset();
    await stand.task(() => void warm.sweepRest([...inBlock, ...t.far.slice(0, 150)], listIn(warm, t.scene)));
    const begun = stand.built.length;
    const house = street(t.scene, 1, 1, 'house')[0];
    await stand.task(() => void hand(warm, [house], t.scene, 'street'));
    await stand.run(() => stand.built.length > begun);
    const houseNext = begun > 0 && stand.built[begun].object === house;
    // A whole block taken down part way: its houses still have the group over them and stand in no scene.
    const blockAt = builtOf(inBlock);
    await stand.task(() => t.scene.remove(block));
    await stand.run(() => builtOf(t.far) >= 60);
    const longest = stand.longest();
    const built = builtOf(t.far);
    // A newer sweep says anew what is left: the rest of the old one is let go.
    let over = false;
    await stand.task(() => void warm.sweep(t.near, [], listIn(warm, t.scene, () => chain)).then(() => (over = true)));
    const from = builtOf(t.far);
    await stand.run(() => over);
    await stand.run();
    let idle = false;
    await stand.task(() => void warm.compiled().then(() => (idle = true)));
    return { houseNext, built, gone: builtOf(inBlock) - blockAt, after: builtOf(t.far) - from, longest, idle };
  };
  const rest = await left(today);
  ok(rest.built >= 60 && rest.houseNext, 'what a sweep left is made behind everything else: a house handed over after it is the next thing built');
  ok(rest.longest <= SLICE, `on the slice of any other work in play (${rest.longest.toFixed(2)} ms at most)`);
  ok(rest.gone === 0, 'nothing of a block taken down whole is made after it');
  ok(rest.after === 0 && rest.idle, 'and a newer sweep lets go what the last one left, and the warm-up comes to rest');
  ok((await left(await faulty('    letRestGo();\n    const how = {', '    const how = {'))).after > 0, 'the check catches the old sweep going on behind the new one');
  ok((await left(await faulty('return (top as Any).isScene === true;', 'return o.parent !== null;'))).gone > 0, 'and a house of the block made after it has gone');
}

console.log(`gpuWarmTurns: ${checks} checks passed`);
