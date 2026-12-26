// The people's loads at once behind a loading screen (the GPU port's pass 1, wave 8, cut 4), on the asset cache itself
// (src/world/mobiles/assets.ts): `MOBILE_CACHE.concurrency` loads under way in play, `screenConcurrency` from the moment a
// screen comes up (`screenLoads(true)`, the loads already waiting let go at once) to the moment it begins to go
// (`screenLoads(false)`: nothing new starts until fewer than `concurrency` are under way, and nothing under way is stopped),
// the loads still starting in the order they were asked, and a number raised live (`wakeLoads`, the console's knob) letting
// the waiting ones go. Then the wiring only the game makes, held as text: the screen tells the loads as it comes up and as
// it begins to go, the game hands it `screenLoads`, and `__debug.mobileTune({ screenConcurrency })` moves the number.
//
// The cache is driven for real, from `acquireModel` through `loadLook` and its slot; only the parts character underneath is
// a stand-in (served in place of `character.ts` by a resolve hook, as lookBudget.test.ts does), which records each build as
// it starts and holds it until the test lets it finish.
// A file of moves (`src/core/moveTurns.ts`) follows the same word of the screen: read a move at a time in play, over one line
// of turns for the whole page, and in one go behind it, as on the select screen and in the creator, where no world is up.
// Driven through the cache's own `acquirePack` and three's own loader, over files written here, with the page's clock,
// messages and timers watched.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MOVE_TURNS, movesInWorld, movesPlugin } from '../../../src/core/moveTurns.ts';
import { skinnedPlugin } from '../../../src/core/skinnedLoad.ts';
import { buildGlb } from '../sceneglb.mjs';

const charStub = 'export class Character { static load(...a) { return globalThis.__characterLoad(...a); } }';
const hook = `export async function resolve(s, c, next) {
  if (s.endsWith('/player/character.ts') || s.endsWith('/player/character')) {
    return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(charStub)}), shortCircuit: true };
  }
  return next(s, c);
}`;
register('data:text/javascript,' + encodeURIComponent(hook));

const { MobileAssets, MOBILE_CACHE, screenLoads, wakeLoads, loadsBehindScreen } = await import('../../../src/world/mobiles/assets.ts');
type MobileEntry = import('../../../src/world/mobiles/types.ts').MobileEntry;
type MobileCatalogue = import('../../../src/world/mobiles/catalogue.ts').MobileCatalogue;

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

// ------------------------------------------------------------------ the stand-in body, held until let go
/** Every build begun, in order, each with the hand that lets it finish. */
const begun: { id: string; finish: () => void }[] = [];
let underWay = 0;
let most = 0;
(globalThis as unknown as { __characterLoad: unknown }).__characterLoad = async (_base: string, id: string) => {
  underWay++;
  most = Math.max(most, underWay);
  await new Promise<void>((finish) => begun.push({ id, finish }));
  underWay--;
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()));
  return { group: root, customizer: null, setMorph() {}, async wearItemFrom() { return true; }, lookSources: () => ({ root, skeleton: '', meshSource: () => null }), letGo() {} };
};
// Each its own parts body (an appearance of its own folder), so no look waits on another's.
const cat = { modelFile: () => null, appearanceOf: (e: { id: string }) => ({ form: 'parts', file: `characters/${e.id}/parts.json` }), packOf: () => null } as unknown as MobileCatalogue;
const entry = (id: string): MobileEntry => ({ id, name: id, kind: 'npc', appearance: id }) as unknown as MobileEntry;
const assets = MobileAssets.for('test://screenLoads/');
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};
/** Let the oldest build still held finish. */
const finishOne = async (): Promise<void> => {
  const b = begun.find((x) => !(x as { done?: boolean }).done) as { id: string; finish: () => void; done?: boolean };
  b.done = true;
  b.finish();
  await settle();
};
const loads: Promise<unknown>[] = [];
const ask = (ids: string[]): void => {
  for (const id of ids) loads.push(assets.acquireModel(MobileAssets.modelKey(entry(id), cat)!, { hologram: false, look: { entry: entry(id), cat } }).catch(() => null));
};

ok(MOBILE_CACHE.concurrency === 2 && MOBILE_CACHE.screenConcurrency === 6, `two loads at once in play and six behind a screen (${MOBILE_CACHE.concurrency}, ${MOBILE_CACHE.screenConcurrency})`);
ok(loadsBehindScreen() === false, 'no screen is up to begin with');

// ------------------------------------------------------------------ in play: two at once
const ids = Array.from({ length: 14 }, (_, i) => `look${String(i).padStart(2, '0')}`);
ask(ids);
await settle();
ok(begun.length === 2 && underWay === 2, `in play two of fourteen begin (${begun.length})`);

// ------------------------------------------------------------------ a screen comes up: the waiting ones go at once
screenLoads(true);
await settle();
ok(loadsBehindScreen() && begun.length === 6 && underWay === 6 && most === 6, `a screen up lets the waiting loads take its six slots at once (${begun.length} begun, ${underWay} under way)`);
await finishOne();
ok(begun.length === 7 && underWay === 6, 'behind the screen a load finished hands its slot to the next at once');

// ------------------------------------------------------------------ the screen begins to go: back to two, nothing stopped
screenLoads(false);
await settle();
ok(!loadsBehindScreen() && underWay === 6 && begun.length === 7, 'the screen going stops nothing under way and starts nothing new');
for (let i = 0; i < 4; i++) await finishOne();
ok(underWay === 2 && begun.length === 7, `four finished leave two under way and none begun in their place (${underWay}, ${begun.length})`);
await finishOne();
ok(underWay === 2 && begun.length === 8, 'with fewer than two under way the next begins, so play keeps two');
ok(most === 6, `never more than six at once (${most})`);

// ------------------------------------------------------------------ a number raised live
MOBILE_CACHE.concurrency = 3;
wakeLoads();
await settle();
ok(underWay === 3 && begun.length === 9, 'the number in play raised live lets one more go at once (the console\'s knob wakes the loads)');
MOBILE_CACHE.concurrency = 2;

// ------------------------------------------------------------------ the order they were asked in
while (begun.some((b) => !(b as { done?: boolean }).done)) await finishOne();
await Promise.all(loads);
ok(begun.map((b) => b.id).join(',') === ids.join(','), 'every load began, in the order they were asked, across the screen coming and going');
ok(underWay === 0 && assets.underWay === 0, 'and nothing is left under way');

// ------------------------------------------------------------------ the old way, for comparing
{
  MOBILE_CACHE.screenConcurrency = 2;
  most = 0;
  begun.length = 0;
  screenLoads(true);
  ask(['old0', 'old1', 'old2', 'old3']);
  await settle();
  ok(begun.length === 2, 'with screenConcurrency 2 a screen loads two at once, as before the cut');
  screenLoads(false);
  while (begun.length < 4 || begun.some((b) => !(b as { done?: boolean }).done)) await finishOne();
  ok(most === 2, 'and never more');
  MOBILE_CACHE.screenConcurrency = 6;
}

// ------------------------------------------------------------------ a file's moves: by turns in play, in one go behind a screen
{
  const SITE = 'http://screen-loads.test/';
  /** What one move takes on the clock the turns read, ms: three of them are over a turn's two. */
  const COST = 0.7;
  const A_TURN = 3;
  const page = globalThis as unknown as Record<string, unknown>;

  /** A file of `moves` moves over three joints, as a pack is: nothing to draw, each move its own times and values. `torn` names a joint that is not there. */
  const file = (id: string, moves: number, torn = -1): Buffer => {
    const parts: Buffer[] = [];
    const accessors: Record<string, unknown>[] = [];
    const bufferViews: Record<string, unknown>[] = [];
    let off = 0;
    const add = (values: number[], type: string, size: number): number => {
      const b = Buffer.from(new Float32Array(values).buffer);
      bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length });
      accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: values.length / size, type, ...(size === 1 ? { min: [values[0]], max: [values[values.length - 1]] } : {}) });
      parts.push(b);
      off += b.length;
      return accessors.length - 1;
    };
    const seed = id.length * 7 + moves;
    const animations = Array.from({ length: moves }, (_, m) => {
      const keys = 2 + (m % 5);
      const input = add(Array.from({ length: keys }, (_x, k) => (k * (m + 1)) / 30), 'SCALAR', 1);
      const turnOf = add(Array.from({ length: keys * 4 }, (_x, k) => Math.sin(seed + m * 3.1 + k)), 'VEC4', 4);
      const step = add(Array.from({ length: keys * 3 }, (_x, k) => Math.cos(seed + m * 1.7 + k)), 'VEC3', 3);
      return {
        name: `${id}_${m}`,
        samplers: [{ input, output: turnOf }, { input, output: step, interpolation: 'STEP' }],
        channels: [
          { sampler: 0, target: { node: m === torn ? 9 : 1 + (m % 2), path: 'rotation' } },
          { sampler: 1, target: { node: 2, path: 'translation' } },
        ],
      };
    });
    return buildGlb({ asset: { version: '2.0', generator: id }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'root', children: [1] }, { name: 'spine', children: [2] }, { name: 'spine' }], animations, accessors, bufferViews, buffers: [{ byteLength: off }] }, Buffer.concat(parts));
  };
  const files = new Map<string, Buffer>();
  const fetched: string[] = [];
  const put = (id: string, moves: number, torn?: number): void => void files.set(id, file(id, moves, torn));
  const realFetch = globalThis.fetch;
  page.fetch = async (req: Request | string) => {
    const url = typeof req === 'string' ? req : req.url;
    const name = url.slice(url.lastIndexOf('/') + 1);
    fetched.push(name);
    const id = name.replace(/\.\w+$/, '');
    const b = files.get(id)!;
    const json = name.endsWith('.json');
    return { ok: true, status: 200, url, headers: new Headers({ 'content-type': json ? 'application/json' : 'model/gltf-binary' }), json: async () => ({ clips: [], roles: {} }), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  };

  // The page's own clock, its messages and its timers, watched. `task` moves at every task the page runs, so what shares
  // one is a piece nobody could interrupt.
  let clock = 0;
  let task = 0;
  let waiting = 0;
  let mostWaiting = 0;
  let messages = 0;
  let timers = 0;
  const realNow = performance.now;
  performance.now = () => clock;
  const RealChannel = globalThis.MessageChannel;
  page.MessageChannel = class {
    readonly port1: { onmessage: unknown; close(): void };
    readonly port2: { postMessage(m: unknown): void };
    constructor() {
      const c = new RealChannel();
      this.port1 = {
        set onmessage(f: (e: unknown) => void) {
          c.port1.onmessage = (e) => {
            task++;
            waiting--;
            f(e);
          };
        },
        close: () => c.port1.close(),
      };
      this.port2 = {
        postMessage: (m) => {
          messages++;
          mostWaiting = Math.max(mostWaiting, ++waiting);
          c.port2.postMessage(m);
        },
      };
    }
  };
  const realTimer = globalThis.setTimeout;
  // A hidden tab's timers may as well never come.
  page.setTimeout = () => void timers++;

  /** Every move three made, in order. */
  let made: { file: string; index: number; task: number }[] = [];
  type Parser = { json: { asset: { generator: string } }; loadAnimation(i: number): Promise<unknown> };
  const watch = (parser: never) => {
    const p = parser as Parser;
    const own = p.loadAnimation;
    p.loadAnimation = function (i: number) {
      made.push({ file: p.json.asset.generator, index: i, task });
      clock += COST;
      return own.call(this, i);
    };
    return { name: 'watch' };
  };
  const packs = MobileAssets.for(SITE);
  (packs as unknown as { loader: GLTFLoader }).loader.register(watch);
  const pack = (id: string): Promise<{ clips: Map<string, THREE.AnimationClip> }> => packs.acquirePack(id, `mobiles/anims/${id}.glb`, `mobiles/anims/${id}.json`);
  /** Another player's file, read as the characters' reader reads it (`character.ts`, held by `skinnedLoad.test.ts`). */
  const player = async (id: string): Promise<THREE.AnimationClip[]> => (await new GLTFLoader().register(skinnedPlugin).register(movesPlugin).register(watch).loadAsync(`${SITE}${id}.glb`)).animations;
  const start = (): void => {
    made = [];
    messages = 0;
    mostWaiting = 0;
    timers = 0;
  };
  /** Until it answers, the page's tasks running on; one that has not after a great many never will. */
  const done = async <T>(p: Promise<T>): Promise<T> => {
    let out: { v?: T; e?: unknown } | null = null;
    p.then(
      (v) => (out = { v }),
      (e) => (out = { e }),
    );
    for (let i = 0; i < 4000 && !out; i++) {
      await new Promise((r) => setImmediate(r));
      task++;
    }
    const got = out as { v?: T; e?: unknown } | null;
    if (!got) throw new Error('the load never ended');
    if ('e' in got) throw got.e;
    return got.v as T;
  };
  /** The most moves made in one piece. */
  const longest = (): number => {
    const n = new Map<number, number>();
    for (const m of made) n.set(m.task, (n.get(m.task) ?? 0) + 1);
    return Math.max(0, ...n.values());
  };
  const print = (clips: Iterable<THREE.AnimationClip>): string => {
    const h = createHash('sha256');
    for (const c of clips) {
      h.update(`${c.name}|${c.duration}|${c.tracks.length}|`);
      for (const t of c.tracks) {
        h.update(`${t.name}|${t.constructor.name}|${t.getInterpolation()}|`);
        for (const a of [t.times, t.values] as Float32Array[]) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
      }
    }
    return h.digest('hex');
  };
  /** The same file as three reads it with nobody between. */
  const plain = async (id: string): Promise<string> => {
    const b = files.get(id)!;
    return print((await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')).animations);
  };

  /** A file begun in play and `now` said when ten of its sixty moves or more are read: how the rest came. */
  const caughtBy = async (id: string, now: () => void): Promise<{ left: number; turns: number; same: boolean }> => {
    start();
    put(id, 60);
    const it = pack(id);
    for (let i = 0; i < 4000 && made.length < 10; i++) {
      await new Promise((r) => setImmediate(r));
      task++;
    }
    const left = 60 - made.length;
    const turns = messages;
    now();
    const late = await done(it);
    return { left, turns: messages - turns, same: late.clips.size === 60 && print(late.clips.values()) === (await plain(id)) };
  };

  try {
    // The page as it opens, on the select screen: no screen is up and no world either, and Play waits for the figure's file.
    put('figure', 200);
    const figure = await done(player('figure'));
    ok(!loadsBehindScreen() && messages === 0 && made.length === 200 && longest() === 200 && print(figure) === (await plain('figure')), 'with no world up, on the select screen and in the creator, a species\' file is read in one go and waits for no turn');

    // Two townspeople's files and a player's, side by side in play.
    movesInWorld(true);
    start();
    put('townsman', 40);
    put('townswoman', 31);
    put('traveller', 200);
    const [stranger, man, woman] = await done(Promise.all([player('traveller'), pack('townsman'), pack('townswoman')]));
    ok(made.length === 271 && longest() === A_TURN, `three files of moves side by side in play: never more than a turn's ${A_TURN} moves in one piece (${longest()} of ${made.length})`);
    ok(mostWaiting === 1 && messages <= Math.ceil(271 / A_TURN) + 3, `one line of turns for the page, each used to its end: never two waiting between the same two frames (${mostWaiting}, ${messages} turns)`);
    ok(timers === 0, 'a turn is a message, never a timer, so a hidden tab reads its files to the end');
    ok(print(man.clips.values()) === (await plain('townsman')) && print(woman.clips.values()) === (await plain('townswoman')) && print(stranger) === (await plain('traveller')), 'the moves come out as three makes them, in the file\'s own order, number for number');
    const lastMan = made.findLastIndex((m) => m.file === 'townsman');
    ok(made.slice(0, lastMan).filter((m) => m.file === 'traveller').length <= 41, 'the files take it move about: a player\'s long file does not keep a townsperson\'s waiting for its end');

    // One file asked for by two who arrive together, and again once it is in.
    start();
    put('shared', 9);
    const asked = fetched.length;
    const [one, two] = await done(Promise.all([pack('shared'), pack('shared')]));
    ok(one === two && (await done(pack('shared'))) === one && fetched.length === asked + 2 && made.length === 9, 'two who want one file wait for one reading of it');

    // One that fails, fails as three's own reading of it does, and holds nobody else up.
    start();
    put('torn', 30, 4);
    put('torn_screen', 30, 4);
    put('whole', 12);
    const quiet = console.warn;
    console.warn = () => {};
    const [why, whole] = await done(Promise.all([pack('torn').then(() => null, (e: Error) => e), pack('whole')]));
    ok(!!why && whole.clips.size === 12 && print(whole.clips.values()) === (await plain('whole')), `a file that fails says so, and the one beside it comes in whole (${why?.message})`);
    ok(made.filter((m) => m.file === 'torn').length === 5, 'nothing more of the failed one is read');
    screenLoads(true);
    const whyScreen = await done(pack('torn_screen').then(() => null, (e: Error) => e));
    ok(!!whyScreen && whyScreen.message.replace('torn_screen', 'torn') === why!.message, 'in the very words it fails with when it is read in one go');
    console.warn = quiet;

    // Behind a loading screen: three's own reading, in one go, with no turn waited for.
    start();
    put('arrival', 50);
    const here = await done(pack('arrival'));
    ok(messages === 0 && made.length === 50 && longest() === 50 && print(here.clips.values()) === (await plain('arrival')), 'behind a loading screen a file is read in one go and waits for no turn');
    screenLoads(false);

    // A screen that comes up over a file half read, and a world left with one.
    for (const [what, id, now, back] of [
      ['a screen coming up', 'caught', () => screenLoads(true), () => screenLoads(false)],
      ['the world left for the select screen', 'left', () => movesInWorld(false), () => movesInWorld(true)],
    ] as const) {
      const r = await caughtBy(id, now);
      ok(r.left > 0 && r.left <= 50 && r.turns <= 1 && r.same, `${what} takes what is left of a file half read in one go (${r.left} moves)`);
      back();
    }

    // And the whole of it turned round with one line, for whoever would sooner have the stop than the wait.
    start();
    put('old', 40);
    MOVE_TURNS.on = false;
    await done(pack('old'));
    ok(messages === 0 && longest() === 40, 'with `MOVE_TURNS.on` false a file is read in one piece in play as well');
    MOVE_TURNS.on = true;
  } finally {
    performance.now = realNow;
    page.setTimeout = realTimer;
    page.MessageChannel = RealChannel;
    page.fetch = realFetch;
  }
}

// ------------------------------------------------------------------ the wiring only the game makes, as text
{
  const crlf = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
  const loading = crlf('../../../src/ui/loading.ts');
  const show = loading.slice(loading.indexOf('  show(planet'), loading.indexOf('  private planet:'));
  ok(/this\.visible = true;\s*this\.hiding = false;\s*this\.onCover\?\.\(true\);/.test(show), 'the screen says it covers as it comes up (and again when it is asked back mid-reveal)');
  const hide = loading.slice(loading.indexOf('  async hide('), loading.indexOf('  private tick'));
  ok(/this\.hiding = true;\s*this\.onCover\?\.\(false\);\s*if \(!opts\.quick\)/.test(hide), 'and that it no longer does the moment it begins to go, before the reveal\'s glide');
  const main = crlf('../../../src/main.ts');
  ok(/this\.loadingScreen = new LoadingScreen\([^)]*\);[^\n]*\r?\n[^\n]*\r?\n\s*this\.loadingScreen\.onCover = screenLoads;/.test(main), 'the game hands the screen `screenLoads` as it makes it');
  ok(/import \{ MobileAssets, screenLoads \} from '\.\/world\/mobiles\/assets';/.test(main), 'from the cache\'s own module');
  ok(main.split('movesInWorld(').length === 3 && /this\.inWorld = true;\s*this\.started = true;\s*movesInWorld\(true\);/.test(main) && /movesInWorld\(false\);\s*this\.inWorld = false;/.test(main), 'and says where there is a world to play in: once the character is in it, and no more from the moment it is left for the select screen');
  const manager = crlf('../../../src/world/mobiles/manager.ts');
  ok(/if \(t\.screenConcurrency !== undefined\) MOBILE_CACHE\.screenConcurrency = Math\.max\(1, Math\.floor\(t\.screenConcurrency\)\);\s*if \(t\.concurrency !== undefined \|\| t\.screenConcurrency !== undefined\) wakeLoads\(\);/.test(manager), '`__debug.mobileTune({ screenConcurrency })` moves the number live and lets the waiting loads go');
}

console.log(`\n${passed} passed`);
