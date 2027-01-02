// The body at a ship's controls is held (`Player.atControls`, `holdAtControls`): the keys fly the ship and fire its guns, and the
// same click and the same Space would swing a saber, shoot the gun in hand, throw a grenade or jump in the cockpit.
//
// The player, the two kits and the rooms are the game's own, run a frame after another as the game runs them: the body's update, then
// the kit's. The rooms are made up here, once with the pilot's chair and once with none, where the pilot stands. Every key the game
// binds is pressed in turn, in each class, on foot first, so that a key that does nothing at all would be no proof. What only the app
// reads for the body (the saber's key, the class's, the emotes, the band) is pinned as text.
//
// Run: node tools/swg/tests/controlsHeld.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_BINDINGS, type Action } from '../../../src/core/input.ts';
import { REPO } from './airTrees.ts';
import { plainFile } from './listedPictures.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SRC = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const THREE = (await import('three')) as typeof import('three');
const { Physics } = await load('core/physics.ts');
const physics = await Physics.create();
const { Garage } = await load('vehicles/garage.ts');
const { ShipInterior } = await load('vehicles/interior.ts');
const { Player } = await load('player/player.ts');
const { JediKit } = await load('combat/jedi.ts');
const { BountyHunterKit } = await load('combat/bountyHunter.ts');
const { GUN_RULES } = await load('combat/gunRules.ts');

const said = { info: console.info, warn: console.warn };
const quiet = async <T,>(f: () => T | Promise<T>): Promise<T> => {
  console.info = console.warn = () => {};
  try {
    return await f();
  } finally {
    Object.assign(console, said);
  }
};

// ---- a ship with a bridge, with the pilot's chair and without ------------------------------------------------------------------
const mesh = (name: string, size: [number, number, number], at: [number, number, number]): Any => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial());
  m.name = m.userData.name = name;
  m.position.set(...at);
  return m;
};
const files: Record<string, () => Any> = {
  hull: () => {
    const room = new THREE.Group();
    room.name = room.userData.name = 'cell:1:bridge';
    room.add(mesh('floor', [20, 0.2, 20], [0, 0, 0]), mesh('ceiling', [20, 0.2, 20], [0, 5, 0]));
    return new THREE.Group().add(mesh('cell:0:shell', [22, 7, 22], [0, 2.5, 0]), room);
  },
  chair: () => {
    const hips = new THREE.Object3D();
    hips.name = hips.userData.name = 'hp:player';
    hips.position.set(0, 0.5, 0);
    return new THREE.Group().add(mesh('chair', [0.6, 1.2, 0.6], [0, 0.6, 0]), hips);
  },
};
const garage: Any = Reflect.construct(Garage, ['']);
garage.loader = { loadAsync: async (url: string) => plainFile(files[url.replace(/^.*\//, '')]()) };
const cells = [{ index: 1, name: 'bridge', bounds: { min: [0, 0, 0], max: [1, 1, 1] } }];
const chair = { file: 'chair', template: 'object/tangible/shipcontrol/shared_shipcontrol_chair.iff', cell: 1, place: [0, 0.1, 5], turn: [1, 0, 0, 0] };
const ship = (furniture: Any[]): Promise<Any> => quiet(async () => {
  const v = await garage.spawn({ id: 'roomed', label: 'roomed', kind: 'ship', inferred: false, source: 'ship', file: 'hull', cells, furniture, cockpit: null, interior: null }, physics, new THREE.Scene(), 0, 5, 0, 0, 'ship', undefined, {});
  return ShipInterior.fromHull(v, 9.8, { cells, portals: [] });
});

// ---- a player in it, a class and its kit, and the keys -----------------------------------------------------------------------
/** Anything asked of it answers, and counts what it was asked to do. */
const asked = new Map<string, number>();
const anything = (name: string): Any => new Proxy(function () {}, { get: (_, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === 'then' ? undefined : anything(`${name}.${String(k)}`)), apply: () => { asked.set(name, (asked.get(name) ?? 0) + 1); return anything(`${name}()`); } });
const over = (own: Record<string, unknown>): Any => new Proxy(own, { get: (t, k) => (k in t ? t[k as string] : () => 0) });

const bindings = DEFAULT_BINDINGS;
const CODES = [...new Set(Object.values(bindings).flat())];
interface Stage { p: Any; kit: Any; room: Any; ctx: Any; down: Set<string>; step(n?: number): void; press(code: string, n?: number): void; stand(): void; take(): void; letGo(): void; look: Any }
async function stage(cls: 'jedi' | 'bounty_hunter', furniture: Any[]): Promise<Stage> {
  const room = await ship(furniture);
  const scene = new THREE.Scene();
  const p = await quiet(() => new Player(scene, Physics.local(9.8)));
  const down = new Set<string>();
  const pressed = new Set<string>();
  const input: Any = over({
    held: (a: Action) => bindings[a].some((c) => down.has(c)),
    pressedAction: (a: Action) => bindings[a].some((c) => pressed.has(c)),
    mouseDX: 0, mouseDY: 0, wheel: 0, locked: true, bindings,
  });
  const look: Any = over({ yaw: 0, pitch: 0, sensitivity: 1, invertY: false, firstPerson: false, aim: false, aimed: 0, camera: new THREE.PerspectiveCamera(), forward: (o: Any) => o.set(Math.sin(look.yaw), 0, Math.cos(look.yaw)), right: (o: Any) => o.set(-Math.cos(look.yaw), 0, Math.sin(look.yaw)) });
  const world: Any = over({ planet: { space: false, gravity: 9.8, id: 'x' }, terrain: over({ heightAt: () => 0, normalAt: (_x: number, _z: number, o: Any) => o?.set?.(0, 1, 0), floor: -100 }), vehicles: [], simTime: 0, cellState: null, waterColumnAt: () => -1e9, targets: () => [], playerTarget: { key: 1, pos: new THREE.Vector3() }, turrets: { turrets: [] }, air: null });
  const kit = cls === 'jedi' ? new JediKit() : new BountyHunterKit(scene);
  p.setClass(cls);
  p.board(room, room.entry.clone());
  const ctx: Any = { dt: 1 / 60, input, player: p, world, cam: look, physics: room.physics, effects: anything('effects'), bolts: anything('bolts'), weapons: null };
  const s: Stage = {
    p, kit, room, ctx, down, look,
    step: (n = 1) => {
      for (let i = 0; i < n; i++) {
        world.simTime += 1 / 60;
        p.update(1 / 60, input, look, world);
        kit.update(ctx);
        room.physics.step(1 / 60);
        pressed.clear();
      }
    },
    press: (code, n = 12) => {
      down.add(code);
      pressed.add(code);
      s.step(n);
      down.delete(code);
      s.step(6);
    },
    stand: () => {
      p.pos.copy(room.pilotSpot);
      p.vel.set(0, 0, 0);
      p.body.setTranslation(p.pos, true);
      s.step(5);
    },
    take: () => { p.piloting = room.vehicle; },
    letGo: () => { p.piloting = null; },
  };
  s.step(20);
  s.stand();
  return s;
}
/** What of the body and of what it holds a key can change. */
const state = (s: Stage): Record<string, string> => {
  const { p, kit } = s;
  const force = kit.resource ? kit.resource.value.toFixed(0) : '';
  return {
    place: p.pos.toArray().map((n: number) => n.toFixed(2)).join(), turned: p.heading.toFixed(2), rising: p.vel.length().toFixed(1), posture: `${p.prone} ${p.kneeling} ${p.crouching}`, saber: `${p.saberOn} ${p.blocking} ${p.saber.style}`, aiming: String(p.aiming),
    swing: `${p.swing >= 0} ${p.saber.busy} ${p.thrown.inFlight}`, force, powers: cls0(kit), shots: String((asked.get('bolts.fire') ?? 0) + (asked.get('bolts.beam') ?? 0)), charges: String(kit.charges?.length ?? ''), fists: `${p.fists} ${p.fistsBusy}`, gun: p.gunClass,
  };
};
const cls0 = (kit: Any): string => (kit.resource ? [kit.speedActive, kit.protectActive, kit.rageLeft > 0, kit.fistsActive, kit.lightningActive].join() : String(kit.fistsWanted));
const changed = (a: Record<string, string>, b: Record<string, string>): string => Object.keys(a).filter((k) => a[k] !== b[k]).join('+');

for (const cls of ['jedi', 'bounty_hunter'] as const) {
  for (const seat of [true, false]) {
    const who = `a ${cls.replace('_', ' ')} ${seat ? 'in the chair' : 'standing where there is none'}`;
    const s = await stage(cls, seat ? [chair] : []);
    ok(!!s.room.pilotSeat === seat && !s.p.atControls && !s.p.driving, `${who}: the rooms are ${seat ? 'with' : 'without'} one`);
    // On foot the keys do what they do: as many as did something are the proof that the rest of this asks anything.
    const busy: string[] = [];
    if (cls === 'jedi') s.kit.setLoadout(['jump', 'speed', 'push', 'heal', 'protect', 'fists']);
    for (const code of CODES) {
      const was = state(s);
      s.press(code);
      if (changed(was, state(s))) busy.push(code);
      s.step(30);
    }
    ok(['KeyW', 'Space', 'Mouse0', 'Mouse2', 'KeyK', 'Digit1', 'Digit2', 'ControlLeft'].filter((c) => busy.includes(c)).length >= 6, `${who}: on foot the keys move the body and fight (${busy.length} of ${CODES.length} did something)`);
    s.stand();
    // In the middle of things: the saber lit and a swing under way, or a charge half built; lying on the floor.
    if (cls === 'jedi') {
      s.kit.fistsActive = false;
      s.step();
      if (!s.p.saberOn) s.p.toggleSaber();
      s.press('Mouse0', 2);
    } else s.kit.fistsWanted = false;
    s.p.prone = true;
    s.step(2);
    s.p.prone = true;
    const lit = s.p.saberOn;
    s.take();
    s.step();
    const now = state(s);
    ok(s.p.atControls && s.p.driving && (cls !== 'jedi' || lit) && !s.p.saberOn && now.swing === 'false false false' && now.posture === 'false false false' && !s.p.aiming && !s.p.fists, `${who}: taking the controls puts the saber out, ends a swing and stands the body up (${Object.entries(now).map(([k, v]) => `${k} ${v}`).slice(3, 7).join(', ')})`);
    s.step(60);
    // And nothing of it answers a key while they are held, wherever the view looks, in first person and behind.
    const moved: string[] = [];
    for (const first of [false, true]) {
      s.look.firstPerson = first;
      for (const code of CODES) {
        s.look.yaw += 0.7;
        const was = state(s);
        s.press(code);
        const what = changed({ ...was, force: '' }, { ...state(s), force: '' });
        if (what) moved.push(`${code} ${what}`);
      }
    }
    s.look.firstPerson = false;
    ok(moved.length === 0, `${who}: at the controls not one of ${CODES.length} keys moves the body, turns it or fights, by the view behind and by its own eyes${moved.length ? `; ${moved.join('; ')}` : ''}`);
    // A blade lit there by another way (a saber put in the hand from the inventory) goes out again.
    if (cls === 'jedi') {
      s.p.toggleSaber();
      s.step();
      ok(!s.p.saberOn, `${who}: a saber lit there by whatever way goes out again`);
    }
    // Let go of, the body has its keys back.
    s.letGo();
    s.step(10);
    const from = s.p.pos.clone();
    s.press('KeyW', 40);
    ok(!s.p.atControls && s.p.pos.distanceTo(from) > 0.5 && s.p.pos.distanceTo(s.room.pilotSpot) < 6, `${who}: let go of, it walks (${s.p.pos.distanceTo(from).toFixed(1)} m)`);
  }
}

// ---- what else is under way: bare fists up, a power kept going by its key --------------------------------------------------
{
  const s = await stage('bounty_hunter', [chair]);
  s.kit.setLoadout(['fists']);
  s.press('Digit1');
  const up = s.p.fists;
  s.take();
  s.step(5);
  const swings = asked.size;
  s.press('Mouse0', 30);
  ok(up && !s.p.fists && !s.p.fistsBusy && !s.kit.unarmed.busy && asked.size === swings, 'fists that were up come down at the controls, and the click that fires the ship strikes nobody');
}
{
  const s = await stage('jedi', []);
  s.kit.setLoadout(['lightning']);
  s.down.add('Digit1');
  s.step(20);
  const on = s.kit.lightningActive;
  s.take();
  s.step(3);
  const off = !s.kit.lightningActive;
  const force = s.kit.resource.value;
  s.step(60);
  ok(on && off && s.kit.resource.value >= force, `lightning held as the controls are taken ends there, the key still down (on ${on}, off ${off})`);
  s.down.clear();
}

// ---- a charge half built, and the way out of the ship ------------------------------------------------------------------------
for (const rules of [false, true]) {
  GUN_RULES.on = rules;
  GUN_RULES.gen++;
  const s = await stage('bounty_hunter', [chair]);
  // A gun with a trigger that charges: held, nothing flies; let go, the shot does.
  let built = 0;
  let gun = '';
  for (const kind of ['pistol', 'carbine', 'rifle', 'heavy']) {
    for (const key of ['KeyQ', 'Mouse0']) {
      if (built > 0) break;
      s.down.clear();
      s.step(60);
      s.p.gunClass = gun = kind;
      s.down.add(key);
      s.step(20);
      built = s.kit.charge();
    }
  }
  const before = asked.get('bolts.fire') ?? 0;
  s.take();
  s.step(30);
  s.down.clear();
  s.step(30);
  const after = asked.get('bolts.fire') ?? 0;
  ok(built > 0.05 && after === before && s.kit.charge() === 0, `${rules ? 'by the new gun rules' : "by the game's own gun rules"} a charge half built (the ${gun}'s, ${built.toFixed(2)}) is let go of as the controls are taken, and no shot flies in the cockpit`);
}
GUN_RULES.on = false;
GUN_RULES.gen++;
{
  const s = await stage('jedi', [chair]);
  // Out into open space, where nobody walks and nothing else of a body on foot is asked.
  s.take();
  s.step(5);
  s.p.leave();
  s.ctx.world.planet.space = true;
  s.step(5);
  s.p.board(s.room, s.room.entry.clone());
  s.step();
  ok(s.p.eva === false && s.p.pos.distanceTo(s.room.entry) < 0.3 && s.room.entry.distanceTo(s.room.pilotSpot) > 1, `who left the ship from the chair and comes aboard again stands where they came in, not by the chair (${s.p.pos.distanceTo(s.room.entry).toFixed(2)} m off)`);
}

// ---- what the app reads for the body ------------------------------------------------------------------------------------------
{
  const main = readFileSync(join(SRC, 'main.ts'), 'utf8').replace(/\r\n/g, '\n');
  const has = (s: string): boolean => main.includes(s);
  ok(has("if (input.pressedAction('saberToggle') && this.kit.id === 'jedi' && !player.driving) player.toggleSaber();") && has("if (input.pressedAction('switchClass')) this.swapClass();") && /private swapClass\(\): void \{\n\s*\/\/[^\n]*\n\s*if \(this\.player\.atControls\) \{\n\s*this\.messages\.system\(CONTROLS_WORDS\);\n\s*return;/.test(main), "the saber's key is not read at the controls, and the class is not swapped there, by key or from the developer's tools");
  ok(has("if (input.pressedAction('noclip') && !player.driving && ") && has("if (input.pressedAction('emoteWheel') && !player.driving && !this.gunners.manned) this.emoteWheel.show(this.emotes);") && has('if (!clip || !rig || this.player.driving || ') && has("input.held('attack') || player.driving)) this.endEmote();"), "nor noclip's or the emotes', and an emote under way ends");
  ok(has('if (!instrument || !this.bandOpen || this.player.atControls) {\n      this.stopBand();') && /private stepBandKeys\(\): void \{\n(\s*\/\/[^\n]*\n)*\s*if \(this\.player\.atControls\) return;/.test(main), 'and nobody plays music there');
  ok(has("|| (player.mounted.seatAlone.length > 0 && !this.cockpitLookedOutOf())"), 'the pilot of a ship whose cockpit is for its seat alone is drawn by that seat alone');
  const others = readFileSync(join(SRC, 'net', 'remotePlayers.ts'), 'utf8');
  ok(others.includes('rv.unseen = pilotUnseen(def);') && others.includes("if (rig && r.dressed) rig.root.visible = !(rv?.unseen && rv.role === 'ride');"), "nor do others see them in it, and a figure not yet dressed stays as unseen as it was");
  ok(has('sab: p.saberOn,'), 'what the others are told of the saber is the saber itself');
}
console.log(`\ncontrolsHeld: ${checks} checks passed`);
