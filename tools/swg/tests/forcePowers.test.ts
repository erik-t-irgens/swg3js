// The Force powers draw nothing, and do everything else they did. Every power is used through the game's own `JediKit`, today's
// and the one of the commit before their effects went (read out of git), over the same stand-ins: on foot, aboard a ship's
// rooms and mounted; with bodies ahead and with nobody; the knock travelling and at once; the Force full and nearly spent; let
// run its course and cut off in the middle by the kit going.
//   1. every drawing call is watched: today's kit makes none, and the old one is seen to make exactly the ones it had, so the
//      watch sees them; nor does the kit read anything of the world a look could go through;
//   2. frame by frame, the same Force left, hurt (how much, as what, in whose name), knocks, shoves, slowing, holding, throwing,
//      healing, speed, damage, air fronts, cooldowns and sounds as before;
//   3. each power is heard: its own sounds, and the weapons pack's in front of ours where the pack names another;
//   4. each lasting power's cell is lit while it is on, which is the one thing left on the screen that says so;
//   5. nothing goes on sounding once the kit is let go;
//   6. nothing prepares or names the old effects, and `__debug.powers` still sets and lists the slots.
//
// Run: node tools/swg/tests/forcePowers.test.ts [--tree <folder holding src/>] (another tree, to see it fail there)
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import ts from 'typescript';
import { REPO, extractOldSrc } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The last commit whose powers drew their effects. */
const BASE = '98e5f0e';
const arg = process.argv.indexOf('--tree');
const NOW = join(arg > 0 ? resolve(process.argv[arg + 1]) : REPO, 'src');
const WAS = extractOldSrc(BASE);
process.on('exit', () => rmSync(dirname(WAS), { recursive: true, force: true }));
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [NOW, WAS], packageBase: join(REPO, 'package.json') } });

let passed = 0;
const failed: string[] = [];
const ok = (cond: unknown, what: string): void => {
  if (cond) passed++;
  else failed.push(what);
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
};

/** One tree's own modules: the kit, its powers, its sounds, the wave's switch and what a blow is tagged as. */
async function treeOf(src: string): Promise<Any> {
  const at = (p: string): Promise<Any> => import(pathToFileURL(join(src, p)).href);
  return { ...(await at('combat/jedi.ts')), ...(await at('combat/forcePowers.ts')), ...(await at('audio/saberSounds.ts')), ...(await at('combat/forceWaveTune.ts')), ...(await at('combat/strikeTag.ts')) };
}
const now = await treeOf(NOW);
const was = await treeOf(WAS);

/** The sound the pack names for the heal here, which is not ours: the road from the pack's row to the ear. */
const PACK_HEAL = 'sound/from_the_pack.snd';
/** The block the converter writes, a row a power: the parts each one's effect had, and the sound its client effect names. */
const manifest = (): Any => {
  const part = (role: string, at: string, name: string): Any => ({ role, at, file: `particles/${name}.json` });
  const row = (power: string, sound: string, parts: Any[] = [], beam: string | null = null): Any => ({ power, source: 'game', sound, parts, beam });
  return {
    powers: {
      version: 1,
      beams: { bolt: { start: 'particles/bolt_a.json', end: 'particles/bolt_b.json' } },
      powers: [
        row('jump', 'sound/pl_force_jump.snd'),
        row('speed', 'sound/pack_speed.snd', [part('cast', 'body', 'speed_on'), part('hold', 'body', 'speed')]),
        row('push', 'sound/pl_force_push.snd'),
        row('pull', 'sound/pl_force_throw.snd', [part('cast', 'target', 'throw')]),
        row('lightning', 'sound/pack_lightning.snd', [part('cast', 'hand', 'bolt_a'), part('land', 'target', 'bolt_b')], 'bolt'),
        row('drain', 'sound/pack_drain.snd', [part('hold', 'target', 'weaken'), part('land', 'target', 'weaken_hit')]),
        row('grip', 'sound/pack_grip.snd', [part('hold', 'target', 'choke')]),
        row('repulse', 'sound/pl_force_blast.snd'),
        row('slow', 'sound/pl_force_tangle.snd'),
        row('heal', PACK_HEAL, [part('cast', 'body', 'heal')]),
        row('protect', 'sound/pack_protect.snd', [part('cast', 'body', 'absorb_on'), part('land', 'body', 'absorb')]),
        row('rage', 'sound/pack_rage.snd', [part('cast', 'body', 'armor')]),
      ],
    },
  };
};

interface How {
  slots: string[];
  travels: boolean;
  where: 'foot' | 'aboard' | 'mounted';
  ahead: boolean;
  force: number;
  /** The frame the kit is let go on: the end, or the middle of a power. */
  until: number;
  /** What happens there, where it is not the kit's own `dispose`: handed the kit, the body, the loops sounding and one more frame of the kit. */
  leave?: (kit: Any, player: Any, loops: Set<number>, step: () => void) => void;
}
interface Seen {
  /** Everything the powers did, frame by frame. */
  log: unknown[];
  /** Every call that draws, or makes ready to. */
  drawn: Set<string>;
  /** What was read of the world. */
  read: Set<string>;
  /** Every sound asked for. */
  heard: Set<string>;
  /** Whether the first cell was ever lit, and whether it was on the last frame before the kit went. */
  lit: boolean;
  litAtEnd: boolean;
  /** Loops still sounding once the kit is gone. */
  left: number;
}

const FRAMES = 160;
/** The rage's own course: its ten seconds, and a little of its rest. */
const RAGE_FRAMES = 660;
/** The key goes down on these frames, and is held over these spans: on, off and on again for a toggle, a refusal for a cooldown. */
const PRESSED = [6, 100, 104];
const HELD = (f: number): boolean => (f >= 6 && f < 60) || (f >= 104 && f < 140);

/** One power (or several at once) used through one tree's kit. */
function use(T: Any, how: How): Seen {
  const log: unknown[] = [];
  const drawn = new Set<string>();
  const read = new Set<string>();
  const heard = new Set<string>();
  let frame = 0;
  const did = (what: string, ...more: unknown[]): void => {
    log.push([frame, what, ...more]);
  };
  const v = (p: Any): number[] => [p.x, p.y, p.z];
  /** Every name asked of it is a call, and every call is written down. */
  const watched = (name: string, back: Any): Any => new Proxy({}, { get: (_t, k) => (...a: Any[]) => (drawn.add(`${name}.${String(k)}`), typeof back === 'function' ? back(k, a) : back) });

  // The same chances for both trees (a lightning's knock is one).
  let seed = 7;
  const chance = Math.random;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  let nextKey = 1;
  const loops = new Set<number>();
  const host: Any = {
    now: 0,
    bank: { available: true, template: () => ({}) },
    play: (id: string, o: Any = {}) => {
      heard.add(id);
      did('sound', id, o.x, o.y, o.z, !!o.loop);
      if (o.loop) loops.add(nextKey);
      return nextKey++;
    },
    stop: (key: number, fade: number) => (did('stop', key, fade), loops.delete(key)),
    move: (key: number, x: number, y: number, z: number) => did('move', key, x, y, z),
    setGain() {},
    isPlaying: (key: number) => loops.has(key),
    prepare() {},
  };
  T.sabers.attach(host, { clips: null, world: null });
  T.setForceWave(how.travels, 1);

  const me: Any = { name: 'me', pos: new THREE.Vector3(), halfHeight: 0.9, dead: false };
  const body = (name: string, x: number, z: number, more: Any = {}): Any => ({
    name,
    pos: new THREE.Vector3(x, 0, z),
    halfHeight: 0.9,
    dead: false,
    grounded: true,
    radiusToward: () => 0.4,
    damage: (n: number, from: Any, push: Any, who: Any) => did('hurt', name, n, from && v(from), push, who?.name, T.STRIKE.kind),
    knock: (dir: Any, power: number) => did('knock', name, v(dir), power),
    slow: (s: number) => did('slow', name, s),
    holdAt(p: Any, dt: number) {
      did('hold', name, v(p), dt);
      this.pos.copy(p);
    },
    release: (dir: Any, power: number) => did('throw', name, v(dir), power),
    ...more,
  });
  const bodies = how.ahead ? [body('ahead', 0.3, -6), body('behind', 0, 5), body('beside', 2, -1), body('dead', 0, -4, { dead: true }), body('turret', -0.5, -5, { slow: undefined, holdAt: undefined, knock: undefined })] : [];
  // `takeHold`: a hull left standing takes hold of its walls again before a shove (`Vehicle.takeHold`), which the code before had not.
  const vehicle = (name: string, x: number, z: number): Any => ({ name, pos: new THREE.Vector3(x, 0, z), takeHold: () => {}, body: { mass: () => 900, applyImpulse: (i: Any) => did('shove', name, v(i)) } });
  const mine = vehicle('mine', 1, 1);
  const hull = new THREE.Matrix4().makeRotationY(0.7).setPosition(400, 90, -250);
  const player: Any = {
    pos: me.pos,
    worldPos: how.where === 'aboard' ? new THREE.Vector3().applyMatrix4(hull) : me.pos,
    mounted: how.where === 'mounted' ? mine : null,
    // The player's own answers, which the code before asked `mounted` for: nobody is at a ship's controls in these.
    driving: how.where === 'mounted',
    atControls: false,
    aboard: how.where === 'aboard' ? { vehicle: mine, physics: {}, frame: () => hull } : null,
    saberBlades: [],
    blocks: 0,
    swing: 0,
    saberOn: false,
    bladeActive: false,
    bladeCount: 0,
    orbiting: false,
    hp: 60,
    maxHp: 100,
    grounded: true,
    swimming: false,
    heading: 0,
    thrown: { inFlight: false },
    saber: { attackId: 0, kicking: null },
    stats: { meleePush: 1 },
    heal(n: number) {
      did('heal', n);
      this.hp = Math.min(this.maxHp, this.hp + n);
    },
    launch(vy: number, forward: number) {
      did('leap', vy, forward);
      this.grounded = false;
    },
  };
  const world: Any = new Proxy(
    {
      planet: { gravity: 9.8 },
      simTime: 0,
      playerTarget: me,
      targets: () => [me, ...bodies],
      vehicles: [mine, ...(how.ahead ? [vehicle('parked', -3, -7)] : [])],
      air: { force: (...a: number[]) => did('air', ...a) },
      renderer: null,
      weaponFx: watched('weaponFx', (k: string) => (k === 'prepare' ? Promise.resolve(true) : {})),
    } as Any,
    { get: (t, k) => (read.add(String(k)), t[k]) },
  );
  const scene: Any = new THREE.Scene();
  const rack = { manifest: manifest() };
  const ctx: Any = {
    dt: 1 / 60,
    input: { pressedAction: (a: string) => T.SLOT_ACTIONS.includes(a) && PRESSED.includes(frame), held: (a: string) => T.SLOT_ACTIONS.includes(a) && HELD(frame) },
    player,
    world,
    cam: { forward: (o: Any) => o.set(0.05, 0.1, -1).normalize() },
    physics: {},
    effects: watched('effects', null),
    bolts: null,
    weapons: null,
  };

  const kit = new T.JediKit(scene);
  if (scene.children.length) drawn.add('the scene');
  // Three draws an object's id from the same chances, so they start again once the kit is made: the old one made a sphere.
  seed = 7;
  kit.setLoadout(how.slots);
  kit.resource.value = how.force;
  let lit = false;
  for (frame = 0; frame < how.until; frame++) {
    // The rack comes in after the world does.
    if (frame === 3) ctx.weapons = rack;
    if (frame === 70) player.grounded = true;
    if (frame % 25 === 20 && frame < FRAMES) player.hp -= 12 * (player.damageTaken ?? 1);
    host.now += ctx.dt;
    world.simTime += ctx.dt;
    kit.update(ctx);
    if (scene.children.some((c: Any) => c.visible)) drawn.add('the aura');
    lit ||= kit.slotActive(0);
    did('state', kit.resource.value, player.hp, player.speedMultiplier, player.damageTaken, player.damageBoost, player.fists, how.slots.map((_s, i) => [kit.slotActive(i), kit.slotCooldown(i)]));
  }
  const litAtEnd = kit.slotActive(0);
  if (how.leave) how.leave(kit, player, loops, () => kit.update(ctx));
  else kit.dispose();
  Math.random = chance;
  return { log, drawn, read, heard, lit, litAtEnd, left: loops.size };
}

/** Every way a power is used here. */
const ways: Omit<How, 'slots'>[] = [];
for (const travels of [true, false]) for (const where of ['foot', 'aboard', 'mounted'] as const) for (const ahead of [true, false]) for (const force of [100, 22]) for (const until of [FRAMES, 30]) ways.push({ travels, where, ahead, force, until });

/** What each power drew before: the calls the watch must see from the old kit. */
const DREW: Record<string, string[]> = {
  jump: ['effects.ring'],
  speed: ['the aura', 'weaponFx.move', 'weaponFx.place', 'weaponFx.remove'],
  push: ['effects.ring'],
  pull: ['effects.ring', 'weaponFx.place'],
  lightning: [],
  drain: ['weaponFx.move', 'weaponFx.place', 'weaponFx.remove'],
  grip: ['effects.flash', 'weaponFx.move', 'weaponFx.place', 'weaponFx.remove'],
  repulse: ['effects.burst', 'effects.flash', 'effects.ring'],
  slow: ['effects.flash', 'effects.ring'],
  heal: ['effects.ring', 'weaponFx.place'],
  protect: ['the aura', 'weaponFx.place'],
  rage: ['effects.ring', 'the aura', 'weaponFx.place'],
  fists: [],
  band: [],
};
/** The powers that last, whose cell must say they are on. */
const LASTS = ['speed', 'lightning', 'drain', 'grip', 'protect', 'rage', 'fists'];
/** What a use of the world may read: where things stand and the air, and nothing a look goes through. */
const MAY_READ = ['air', 'planet', 'playerTarget', 'simTime', 'targets', 'vehicles'];

ok(now.POWERS.map((p: Any) => p.id).join() === Object.keys(DREW).join() && was.POWERS.length === now.POWERS.length, `every power the slots can hold is used here (${now.POWERS.length})`);
const words = (T: Any): string => JSON.stringify(T.POWERS.map((p: Any) => [p.id, p.name, p.cost, p.kind, p.blurb, p.sound ?? null]));
ok(words(now) === words(was), 'and each keeps its name, cost, kind, words and sounds');
ok(JSON.stringify([now.SLOT_ACTIONS, now.DEFAULT_LOADOUT, now.SLOT_COUNT]) === JSON.stringify([was.SLOT_ACTIONS, was.DEFAULT_LOADOUT, was.SLOT_COUNT]), 'the keys and the slots a new Jedi starts with are the ones they were');

const runs: { name: string; slots: string[] }[] = Object.keys(DREW).map((id) => ({ name: id, slots: [id] }));
runs.push({ name: 'six at once', slots: ['protect', 'lightning', 'speed', 'grip', 'rage', 'heal'] });
for (const { name, slots } of runs) {
  let same = 0;
  let events = 0;
  let first = '';
  const drewNow = new Set<string>();
  const drewWas = new Set<string>();
  const readNow = new Set<string>();
  const heard = new Set<string>();
  let lit = false;
  let litAtEnd = false;
  let left = 0;
  for (const way of ways) {
    const w = way.until === FRAMES && slots.includes('rage') ? { ...way, until: RAGE_FRAMES } : way;
    const a = use(was, { ...w, slots });
    const b = use(now, { ...w, slots });
    const at = a.log.findIndex((e, i) => JSON.stringify(e) !== JSON.stringify(b.log[i]));
    if (at < 0 && a.log.length === b.log.length) same++;
    else first ||= `${JSON.stringify(w)}: was ${JSON.stringify(a.log[at])}, is ${JSON.stringify(b.log[at])}`;
    events += a.log.length;
    for (const d of a.drawn) if (d !== 'weaponFx.prepare' && d !== 'the scene') drewWas.add(d);
    for (const d of b.drawn) drewNow.add(d);
    for (const r of b.read) readNow.add(r);
    for (const h of b.heard) heard.add(h);
    lit ||= b.lit;
    // Let run its course, a power that is held or that ends by itself is out again by the last frame.
    if (way.until === FRAMES) litAtEnd ||= b.litAtEnd;
    left += b.left;
  }
  const last = [...drewWas].sort().join(', ');
  ok(drewNow.size === 0, `${name}: draws nothing (${[...drewNow].sort().join(', ') || 'no call'}; it made ${last || 'none'} before)`);
  if (DREW[name]) ok(last === [...DREW[name]].sort().join(', '), `  the watch sees what the old one drew (${last || 'nothing'})`);
  ok(same === ways.length && events > ways.length * 30, `  and does what it did, frame by frame, ${ways.length} ways (${events} things compared)${first ? `; first difference ${first}` : ''}`);
  ok([...readNow].every((r) => MAY_READ.includes(r)), `  reading nothing of the world a look could go through (${[...readNow].sort().join(', ')})`);
  ok(left === 0, '  with nothing left sounding when the kit goes, in the middle of it or after');
  const sound = now.POWERS.find((p: Any) => p.id === name)?.sound;
  if (sound) {
    const mine = name === 'heal' ? [PACK_HEAL] : (Object.values(sound) as string[]);
    ok(mine.every((s) => heard.has(s)) && [...heard].every((s) => mine.includes(s)), `  heard as ${mine.map((s) => s.replace('sound/', '').replace('.snd', '')).join(', ')} and nothing else`);
  }
  if (LASTS.includes(name)) ok(lit, '  and its cell is lit while it lasts');
  if (['lightning', 'drain', 'grip', 'rage'].includes(name)) ok(!litAtEnd, `  and dark once ${name === 'rage' ? 'its ten seconds are over' : 'the key is up'}`);
}

// ---------------------------------------------------------------- the pack's sound, and a pack without one
{
  const def = now.powerById('jump');
  now.adoptPowerPack({ powers: { powers: [{ power: 'jump', sound: 'sound/other.snd' }, { power: 'speed', sound: 'sound/other.snd' }, { power: 'nobody', sound: 'x' }] } });
  const voice = now.powerVoice(def);
  ok(voice.sound.once === 'sound/other.snd' && voice === now.powerVoice(def) && def.sound.once === 'sound/pl_force_jump.snd', "the pack's sound goes in front of ours for a power that fires once, one object kept, ours untouched");
  ok(now.powerVoice(now.powerById('speed')) === now.powerById('speed'), 'and a power that lasts keeps our start, loop and end');
  for (const bare of [{}, { powers: null }, { powers: { version: 1 } }]) {
    now.adoptPowerPack(bare);
    ok(now.powerVoice(def) === def, `a pack with no such rows leaves ours (${JSON.stringify(bare)})`);
  }
}

// ---------------------------------------------------------------- nothing prepares or names what is gone
{
  const files = (readdirSync(NOW, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.(ts|js|mjs|css)$/.test(f));
  const gone = /FORCE_FX\b|prepareForceEffects|forceFxReport|forceFxFiles|powerEffect\b|adoptPowerEffects|pt_force_/;
  const naming = files.filter((f) => gone.test(readFileSync(join(NOW, f), 'utf8')));
  ok(files.length > 100 && naming.length === 0, `nothing under src/ prepares, tunes or names the old effects (${naming.join(', ') || `${files.length} files read`})`);

  // `__debug.powers`, the game's own, cut out of main.ts and run.
  const main = ts.createSourceFile('main.ts', readFileSync(join(NOW, 'main.ts'), 'utf8'), ts.ScriptTarget.ES2022, true);
  let helper: ts.Expression | null = null;
  let setClass: ts.MethodDeclaration | null = null;
  const walk = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n) && n.name.getText(main) === 'powers' && ts.isArrowFunction(n.initializer) && /jediKit\(\)/.test(n.initializer.getText(main))) helper = n.initializer;
    if (ts.isMethodDeclaration(n) && n.name.getText(main) === 'setClass') setClass = n;
    ts.forEachChild(n, walk);
  };
  walk(main);
  const jsOf = (text: string): string => ts.transpileModule(`(${text})`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.trim().replace(/;$/, '');
  const js = jsOf(helper!.getText(main));
  const set: Any[] = [];
  const self = { setSkills: (cls: string, ids: Any) => set.push([cls, ids]), jediKit: () => ({ loadout: ['jump'] }) };
  const powers = new Function('POWERS', 'forceFxReport', `return ${js}`).call(self, now.POWERS, now.forceFxReport) as (o?: Any) => Any;
  const said = powers();
  ok(set.length === 0 && Object.keys(said).join() === 'slots,all' && said.all.length === now.POWERS.length, "`__debug.powers()` lists the slots and every power, and says nothing of a look");
  powers(['grip', null]);
  ok(JSON.stringify(set) === '[["jedi",["grip",null]]]', 'with a list it puts them in the slots');
  powers({ on: 0 });
  ok(set.length === 1, 'and an old line that tuned the effects changes nothing and raises nothing');

  // The class changed with powers on, by the game's own `setClass`, cut out the same way: the Jedi's kit is not stepped any
  // more, so what it sounds and what it wrote on the body stop there, and the power still on is heard again as the kit comes back.
  const Swapped = new Function('sabers', 'upsertCharacter', `return ${jsOf(`class { ${setClass!.getText(main)} }`)}`)(now.sabers, () => {}) as new () => Any;
  const seen: string[] = [];
  use(now, {
    slots: ['speed', 'protect', 'rage'],
    travels: true,
    where: 'foot',
    ahead: false,
    force: 100,
    until: 30,
    leave: (kit, player, loops, step) => {
      const app = new Swapped();
      const kits: Any = { jedi: kit, bounty_hunter: { id: 'bounty_hunter' } };
      Object.assign(app, { kit, player: Object.assign(player, { setClass() {} }), hunterKit: () => ({ coolDown() {} }), kitFor: (id: string) => kits[id], hud: { setKit() {} }, updateUrl() {}, current: null });
      const say = (): void => void seen.push(`${loops.size} loops, takes ${player.damageTaken}, deals ${player.damageBoost}, runs ${player.speedMultiplier}`);
      say();
      app.setClass('bounty_hunter');
      say();
      app.setClass('jedi');
      step();
      say();
    },
  });
  ok(seen[0] === seen[2] && /^3 loops, takes 0\.34, deals 1\.5, runs 2\.7/.test(seen[0]), `speed, protect and rage are on before the class is changed, and again once it is changed back (${seen[0]}; ${seen[2]})`);
  ok(seen[1] === '0 loops, takes 1, deals 1, runs 1', `and the other class has none of them: no loop sounding, a blow taken and dealt whole, its own pace (${seen[1]})`);
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) {
  for (const f of failed) console.log(`  FAIL ${f}`);
  process.exit(1);
}
