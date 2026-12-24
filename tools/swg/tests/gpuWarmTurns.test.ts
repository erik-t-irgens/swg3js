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
//  7. the scene is walked for its lights once a slice, the lights and their order three's own walk's.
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
/** A fresh warm-up of a module's over the stand-in, everything it was told to time forgotten. */
const warmOf = (mod: Any): Any => {
  mod.WARM_PATCH.applied = true;
  return mod.installWarm(stand.renderer, stand.native, { shadowNodes: () => [], loading: () => screen });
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
  const skips = await faulty('    if (deps.loading() && it.a[0]?.userData?.swgKeeper !== true) {\n      const key = keyOf(it);', '    if (it) {\n      const key = keyOf(it);');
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

  const last = await faulty('return (roomsHad ? rooms[0] : wanted) ?? street[0];', 'return wanted ?? street[0] ?? rooms[0];');
  ok((await doorAfterStreet(last)) > 10, 'the check catches the rooms left behind the street');
  const starved = await faulty('roomsHad = rooms.length > 0 && !(roomsHad && wanted !== undefined);', 'roomsHad = rooms.length > 0 && wanted === undefined;');
  ok((await byTurns(starved)).rooms === 0, "and the rooms left to wait out all that is wanted now");
}
{
  // The Effects switch's sweep in play lists the whole scene by outright compiles; a ship handed over after goes before what waits.
  const shipInSweep = async (mod: Any): Promise<{ slices: number; built: number }> => {
    screen = false;
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const all = street(scene, 800, 12);
    const ship = street(scene, 6, 6, 'ship');
    stand.reset();
    await stand.task(() => {
      for (let i = 0; i < all.length; i += 8) void warm.compile(rootOf(all.slice(i, i + 8)), camera, scene);
    });
    await stand.task(() => void hand(warm, ship, scene, 'now'));
    const handed = stand.turns.length;
    await stand.run();
    const lastOf = Math.max(...stand.built.filter((b) => ship.includes(b.object as THREE.Mesh)).map((b) => b.turn));
    return { slices: slicesTo(handed, lastOf), built: stand.built.length };
  };
  const swept = await shipInSweep(today);
  ok(swept.slices === 1 && swept.built === 806, "a ship handed over during the Effects switch's sweep is built in the next slice, before the rest of it, and the sweep is finished");
  const behind = await shipInSweep(await faulty('const wanted = now[0] ?? outright[0];', 'const wanted = outright[0] ?? now[0];'));
  ok(behind.slices > 10, `the check catches a ship left behind the sweep (${behind.slices} slices)`);
}
{
  // Pipelines slow to land, each of its own program: the browser's own process is never handed more than so many at once.
  const mostOut = async (mod: Any): Promise<number> => {
    screen = false;
    const warm = warmOf(mod);
    const scene = new THREE.Scene();
    const all = street(scene, 120, 120);
    let most = 0;
    stand.reset();
    stand.costs.land = 60;
    stand.onBuild = () => (most = Math.max(most, warm.inFlightNow()));
    try {
      await stand.task(() => void hand(warm, all, scene, 'street'));
      await stand.run();
    } finally {
      stand.costs.land = 5;
      stand.onBuild = null;
    }
    assert.equal(stand.built.length, 120, 'every one is built all the same');
    return most + 1;
  };
  const most = await mostOut(today);
  ok(most === today.WARM_TUNE.inFlight, `${most} pipelines are in flight at most, and every object is built as they land`);
  const flood = await mostOut(await faulty('if (inFlight >= WARM_TUNE.inFlight || spent()) {', 'if (spent()) {'));
  ok(flood > today.WARM_TUNE.inFlight, `the check catches a cap not held (${flood})`);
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
  const silent = await faulty('        h.job.left -= items;\n        done(h.job);', '        h.job.left -= items;');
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
  const leaks = await letGoInQueue(await faulty("if (h.line === 'now' || h.line === 'outright' || o.parent !== null || h.loose?.has(o)) return false;", 'if (o !== null) return false;'));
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
}

console.log(`gpuWarmTurns: ${checks} checks passed`);
