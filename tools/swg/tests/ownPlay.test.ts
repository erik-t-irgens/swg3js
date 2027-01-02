// The rules of a kept ride or ship (`src/own/rules.ts`) and those rules at play (`src/own/ownPlay.ts`): a call and why not, the same
// vehicle and never a second, a wreck and its one chance, repairs where they are made, a ship that is never lost, a race that wrecks
// nothing, what was left standing found there again, and nobody left in space without a ship.
//
// The world is made of stand-ins and nothing is read from the game's files; the play, the rules, the record and its store are the
// game's own. Run: node tools/swg/tests/ownPlay.test.ts
import assert from 'node:assert/strict';
import { Belongings } from '../../../src/own/belongings.ts';
import { OwnPlay, type LostShip, type OwnDeps, type OwnVehicle } from '../../../src/own/ownPlay.ts';
import { KEPT_TUNE } from '../../../src/own/ownTune.ts';
import type { OwnPlace, OwnState, OwnThing } from '../../../src/own/record.ts';
import { NO_ROOM, blownUp, canPatch, droidMends, keptOf, limps, mendPlaces, mendWork, nearestMend, partWord, sharesOf, whyNoRing, whyNotCall, type CallSpot, type MendPlace, type ShipShares } from '../../../src/own/rules.ts';
import type { OwnKeep } from '../../../src/own/ownStore.ts';
import { SAID_MOST } from '../../../src/ui/devTools.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const SPOT: CallSpot = { away: false, space: false, indoors: false, aboard: false, riding: false, rope: false, hanging: false, water: false };
const whole = (slots = ['engine', 'reactor', 'shield_0', 'capacitor', 'booster', 'weapon_0', 'weapon_1']): ShipShares => ({ shield: [1, 1], armour: [1, 1], chassis: 1, parts: slots.map((slot) => ({ slot, share: 1, down: false })), sinceHit: 100, boost: 1 });

// ---------------------------------------------------------------- 1. the rules by themselves
{
  const all: [Partial<CallSpot>, string][] = [[{ space: true }, 'out here'], [{ indoors: true }, 'outside'], [{ rope: true }, 'rope'], [{ hanging: true }, 'hang'], [{ water: true }, 'water'], [{ aboard: true }, 'ship'], [{ riding: true }, 'off'], [{ away: true }, 'just now']];
  ok(whyNotCall('ride', undefined, SPOT) === '' && all.every(([at, word]) => whyNotCall('ride', undefined, { ...SPOT, ...at }).includes(word)), 'a ride is called from open ground, and each place it cannot be says so in words of its own');
  ok(whyNotCall('ship', undefined, { ...SPOT, space: true }) === '' && whyNotCall('ship', undefined, { ...SPOT, indoors: true }) === '', 'a ship is called in space and in a hangar too');
  ok(/garage/.test(whyNotCall('ride', { hp: 0 }, SPOT)) && whyNotCall('ship', { hp: 0 }, SPOT) === '', 'a wreck is not called, and a ship is never a wreck');
  ok(all.every(([at]) => whyNotCall('ride', undefined, { ...SPOT, ...at }).length <= SAID_MOST && whyNoRing({ ...SPOT, ...at }) !== '') && whyNotCall('animal', { hp: 0 }, SPOT).length <= SAID_MOST && NO_ROOM.length <= SAID_MOST, 'and each of them fits a row of the message line');
  ok(canPatch('ride', { hp: 0 }, KEPT_TUNE) && !canPatch('ride', { hp: 0, field: 1 }, KEPT_TUNE) && !canPatch('ride', { hp: 0 }, { ...KEPT_TUNE, field: false }) && !canPatch('ride', { hp: 5 }, KEPT_TUNE), 'a wreck can be got going once, and not at all where that is switched off');
  ok(limps('ride', { hp: 30, field: 1 }) && !limps('ride', { hp: 0, field: 1 }) && !limps('ride', { hp: 30 }), 'got going it limps until a garage has had it; merely hurt it does not');
}
{
  const places = mendPlaces(
    [{ kind: 'garage', x: 0, z: 0 }, { kind: 'garage', x: 2, z: 1 }, { kind: 'cantina', x: 5, z: 5 }],
    [{ kind: 'starport', name: 'Mos One', x: 300, z: 0 }, { kind: 'shuttleport', x: 1, z: 1 }, { kind: 'starport', name: 'Far Port', x: 9000, z: 0 }],
  );
  ok(places.length === 3, 'a garage listed twice is one, and a shuttleport repairs nothing');
  const near = nearestMend(places, 'ride', 290, 0, KEPT_TUNE)!;
  ok(near.place.kind === 'garage' && !near.here && Math.round(near.metres) === 290, 'a ride goes to the garage, though the starport beside it is nearer');
  ok(nearestMend(places, 'ride', 9020, 0, KEPT_TUNE)!.here, 'where no garage stands near it, the starport has the rides too');
  ok(nearestMend(places, 'ship', 10, 0, KEPT_TUNE)!.place.name === 'Mos One', 'and a ship goes to a starport and never to a garage');
  ok(nearestMend([], 'ride', 0, 0, KEPT_TUNE) === null, 'a world with neither has none');
  const t = { ...KEPT_TUNE, garageSeconds: 10, garagePrice: 1000, partSeconds: 2, partPrice: 50 };
  ok(mendWork('ride', { hp: 0 }, t).seconds === 10 && mendWork('ride', { hp: 75 }, t).credits === 250 && mendWork('ride', { hp: 30, field: 1 }, t).seconds === 10, 'a scratch is little work, and one that limps is as much as a wreck');
  ok(mendWork('ship', { hp: 35, hurt: { armour: [0, 0], parts: { engine: 0, shield_0: 0, booster: 0.5 } } }, t).seconds === 7, "a ship's work is counted by its parts, and its hull is one more");
  ok(mendWork('ride', { hp: 0 }, KEPT_TUNE).credits === 0, 'and it is free as the game starts');
}
{
  const c = whole();
  c.chassis = 0;
  c.armour = [0, 0];
  c.parts[6] = { slot: 'weapon_1', share: 0, down: true };
  const b = blownUp(c, KEPT_TUNE);
  ok(b.hp === KEPT_TUNE.shipHull * 100 && Object.keys(b.hurt.parts).length === 3 && b.hurt.parts.weapon_1 === 0 && b.hurt.parts.shield_0 === 0 && b.hurt.parts.weapon_0 === 0 && !('engine' in b.hurt.parts), 'a ship that was blown up comes back with what was broken broken and a few parts more, the engine last of all');
  ok(Object.keys(blownUp(whole(['engine']), KEPT_TUNE).hurt.parts).join() === 'engine' && blownUp(whole([]), KEPT_TUNE).hp > 0, 'one with an engine and nothing else has that broken and still a hull to fly');
  const s = sharesOf({ hp: b.hp, hurt: b.hurt });
  ok(s.chassis === KEPT_TUNE.shipHull && s.shield.join() === '0,0' && s.parts.every((p) => p.down), 'put on a hull its broken generator holds no shield');
  const back = keptOf({ ...whole(), chassis: 0.5, parts: [{ slot: 'engine', share: 0.5, down: false }, { slot: 'booster', share: 1, down: false }] });
  ok(back.hp === 50 && JSON.stringify(back.hurt) === '{"armour":[1,1],"parts":{"engine":0.5}}' && keptOf(whole()).hurt === null, 'only what is not whole is kept');
  const hurt = { armour: [0, 0] as [number, number], parts: { booster: 0, engine: 0, weapon_0: 0, reactor: 0.7 } };
  const sec = KEPT_TUNE.droidSeconds * 1000;
  ok(droidMends(hurt, 0, sec - 1, KEPT_TUNE) === null, 'a droid takes its time');
  const one = droidMends(hurt, 0, sec * 1.5, KEPT_TUNE)!;
  ok(one.mended.join() === 'engine' && one.hurt.parts.engine === KEPT_TUNE.droidShare && one.hurt.parts.booster === 0 && one.since === sec && one.hurt.armour[0] === 0, 'and has the engine going first, a part at a time and never whole');
  const allOf = droidMends(hurt, 0, sec * 100, KEPT_TUNE)!;
  ok(allOf.mended.length === 3 && allOf.hurt.parts.reactor === 0.7 && droidMends(allOf.hurt, allOf.since, sec * 200, KEPT_TUNE) === null, 'left long enough it has seen to every broken one, and then there is nothing more it can do');
  ok(partWord('weapon_2') === 'gun 3' && partWord('shield_0') === 'shield' && partWord('droid_interface') === 'droid socket', 'parts are named in a word');
}

// ---------------------------------------------------------------- 2. at play
class Hull implements OwnVehicle {
  hp = 100;
  maxHp = 100;
  disposed = false;
  airborne = false;
  inRoom = false;
  autopilot = false;
  heading = 0;
  pos = { x: 0, y: 0, z: 0 };
  limp = 1;
  spec: OwnVehicle['spec'];
  def: OwnVehicle['def'];
  combat: (OwnVehicle['combat'] & { c: ShipShares }) | null = null;
  constructor(id: string, ship = false, as = '') {
    this.def = { id, kind: ship ? 'ship' : 'speederbike' };
    this.spec = { ship, animal: false, label: id, kind: as || this.def.kind, maxSpeed: 20, boostSpeed: 30 };
    if (!ship) return;
    const fight = { c: whole(), shares: () => structuredClone(fight.c), restore: (s: ShipShares) => {
      for (const p of fight.c.parts) Object.assign(p, s.parts.find((o) => o.slot === p.slot) ?? {});
      fight.c = { ...structuredClone(s), parts: fight.c.parts };
      this.hp = s.chassis * 100;
    }, repair: () => {
      fight.c = whole();
      this.hp = 100;
    } };
    this.combat = fight;
  }
  get destroyed(): boolean {
    return this.hp <= 0;
  }
  setLimp(share: number): void {
    this.limp = share;
  }
}
const names: Record<string, string> = { x34: 'X-34', swoop: 'Swoop', xwing: 'X-wing', dewback: 'Dewback' };
function game(keep: OwnKeep & { map: Map<string, string> }, char = 'c1') {
  const world = {
    id: 'tatooine',
    space: false,
    leaving: false,
    me: { x: 0, y: 0, z: 0, heading: 0 },
    spot: { ...SPOT },
    vehicles: [] as Hull[],
    ridden: null as Hull | null,
    room: true,
    places: [] as MendPlace[],
    said: [] as string[],
    now: 1e6,
    credits: 1000,
    race: null as Hull | null,
    droid: true,
    stood: 0,
    rescued: [] as { thing: OwnThing | null; lost: LostShip<Hull> | null }[],
  };
  const book = new Belongings(keep, (kind, id) => `${kind[0]}${id}|${(world.now++).toString(36)}|${Math.random().toString(36).slice(2, 6)}`);
  const deps: OwnDeps<Hull> = {
    book,
    now: () => world.now,
    say: (t) => void world.said.push(t),
    world: () => world.id,
    space: () => world.space,
    leaving: () => world.leaving,
    live: () => true,
    ridden: () => world.ridden,
    ours: (v) => !v.autopilot,
    hasShip: () => world.vehicles.some((v) => v.spec.ship && !v.destroyed && !v.autopilot),
    at: () => world.me,
    spot: () => world.spot,
    about: (t) => (names[t.id] ? { name: names[t.id], kind: t.kind === 'ship' ? 'ship' : t.id === 'dewback' ? 'animal' : 'ride' } : null),
    stand: async (t: OwnThing, _s: OwnState | undefined, at: OwnPlace | null) => {
      await Promise.resolve();
      if (!world.room) throw new Error(NO_ROOM);
      const v = new Hull(t.id, t.kind === 'ship');
      v.pos = at ? { x: at.p[0], y: at.p[1], z: at.p[2] } : { x: world.me.x, y: 0, z: world.me.z + 5 };
      v.heading = at ? at.h : world.me.heading;
      world.vehicles.push(v);
      world.stood++;
      return v;
    },
    bring: (v) => {
      if (!world.room) return NO_ROOM;
      v.pos = { x: world.me.x, y: 0, z: world.me.z + 5 };
      return '';
    },
    remove: (v) => dispose(v),
    places: () => world.places,
    spend: (n, _what, then) => {
      if (world.credits < n) return;
      world.credits -= n;
      then();
    },
    racing: (v) => world.race === v,
    droid: () => world.droid,
    rescue: async (thing, lost) => void world.rescued.push({ thing, lost }),
  };
  const play = new OwnPlay<Hull>(deps);
  /** As `World.disposeVehicle`: the one way every vehicle goes. */
  const dispose = (v: Hull): void => {
    play.gone(v);
    v.disposed = true;
    world.vehicles.splice(world.vehicles.indexOf(v), 1);
  };
  /** The world left: everything that stands goes with it. */
  const leave = (): void => {
    play.noteAll();
    world.leaving = true;
    for (const v of [...world.vehicles]) dispose(v);
    world.ridden = null;
    world.leaving = false;
  };
  const wait = async (seconds: number): Promise<void> => {
    for (let t = 0; t < seconds; t += 0.25) {
      play.step(0.25);
      world.now += 250;
      await new Promise((r) => setImmediate(r));
    }
  };
  book.use(char);
  return { world, book, play, dispose, leave, wait };
}
const keepOf = (): OwnKeep & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, get: (k) => map.get(k) ?? null, set: (k, v) => (map.set(k, v), true), remove: (k) => void map.delete(k), keys: () => [...map.keys()] };
};
const kept = (r: { thing: string } | { why: string }): string => {
  assert.ok('thing' in r, 'why' in r ? r.why : '');
  return (r as { thing: string }).thing;
};

{
  const keep = keepOf();
  const g = game(keep);
  const v = new Hull('x34');
  v.hp = 60;
  g.world.vehicles.push(v);
  const a = kept(g.play.keepVehicle(v));
  ok(kept(g.play.keepVehicle(v)) === a && g.book.rec!.things.length === 1, 'what one stands beside is kept as it is, and keeping it again is the same one');
  ok(g.book.state(a)!.hp === 60 && g.book.state(a)!.at!.world === 'tatooine' && g.book.state(a)!.wheel === 0 && g.book.state(a)!.top === 108, 'with its wear, its place, the speed it is set up for and the first place on the ring');
  g.world.me = { x: 900, y: 0, z: 40, heading: 1 };
  ok((await g.play.call(a)) === '' && g.world.vehicles.length === 1 && g.world.vehicles[0] === v && v.pos.x === 900, 'called, the very one that stood far off is here, and there is no second');
  g.world.room = false;
  g.world.me = { x: 2000, y: 0, z: 40, heading: 1 };
  ok((await g.play.call(a)) === NO_ROOM && v.pos.x === 900, 'with no room it stays where it was, and that is said');
  g.world.room = true;
  g.world.ridden = v;
  ok(/on it/.test(await g.play.call(a)) && /off/.test(g.play.away(a)), 'the one that is ridden is neither called nor put away');
  g.world.ridden = null;
  v.hp = 40;
  ok(g.play.away(a) === '' && g.world.vehicles.length === 0 && g.book.state(a)!.hp === 40 && !g.book.state(a)!.at, 'put away it is gone from the world and as worn as it was');
  const calls = await Promise.all([g.play.call(a), g.play.call(a)]);
  ok(calls[0] === '' && calls[1] !== '' && g.world.vehicles.length === 1 && g.world.vehicles[0].hp === 40, 'called twice at once one comes, and it is as worn as it was put away');
  g.play.drop(a);
  ok(g.world.vehicles.length === 1 && g.play.thingOf(g.world.vehicles[0]) === '' && g.book.rec!.things.length === 0, 'no longer kept, it stays standing and is nobody\'s');
  ok((await g.play.call(a)).includes('kept'), 'and is not there to be called');
  const bike = new Hull('swoop', false, 'podracer');
  ok(g.book.state(kept(g.play.keepVehicle(bike)))!.as === 'podracer', 'one tried as another kind is kept as that kind');
}
{
  // A wreck.
  const g = game(keepOf());
  const v = new Hull('x34');
  g.world.vehicles.push(v);
  const a = kept(g.play.keepVehicle(v));
  v.hp = 0;
  g.dispose(v);
  ok(g.book.state(a)!.hp === 0 && !g.book.state(a)!.at && g.world.said.some((s) => s.includes('wreck') && s.includes('yours')) && g.world.said.every((s) => s.length <= SAID_MOST), 'destroyed it is a wreck that is still yours, and that is said');
  ok(/garage/.test(await g.play.call(a)) && g.world.vehicles.length === 0, 'and it cannot be called');
  ok(/garage/.test(g.play.mend(a, 'garage')), 'nor repaired in the middle of nowhere');
  ok(g.play.mend(a, 'field') === '' && g.play.job!.seconds === KEPT_TUNE.fieldSeconds, 'but it can be got going once');
  await g.wait(KEPT_TUNE.fieldSeconds + 0.5);
  ok(g.book.state(a)!.hp === KEPT_TUNE.limpHp && (await g.play.call(a)) === '' && g.world.vehicles[0].limp === KEPT_TUNE.limpSpeed && g.world.vehicles[0].hp === KEPT_TUNE.limpHp, 'then it comes, limping and battered');
  g.world.vehicles[0].hp = 0;
  g.dispose(g.world.vehicles[0]);
  ok(/garage/.test(g.play.mend(a, 'field')), 'wrecked again before a garage had it, there is no second chance');
  g.world.places = [{ kind: 'garage', name: 'the garage', x: 10, z: 0 }];
  ok(g.play.mend(a, 'garage') === '' && /One/.test(g.play.mend(a, 'garage')), 'at a garage it is repaired, one thing at a time');
  await g.wait(KEPT_TUNE.garageSeconds + 0.5);
  ok(g.book.state(a)!.hp === undefined && g.book.state(a)!.field === undefined && g.world.said.at(-1)!.includes('as good as new'), 'and is as good as new, its chance given back');
  await g.play.call(a);
  ok(g.world.vehicles[0].limp === 1 && g.world.vehicles[0].hp === 100, 'and goes at its own speed');
  // Paid for, when it costs something, and only when it is done.
  const was = { ...KEPT_TUNE };
  Object.assign(KEPT_TUNE, { garagePrice: 400 });
  g.world.vehicles[0].hp = 50;
  g.play.mend(a, 'garage');
  await g.wait(0.5);
  g.world.me = { x: 500, y: 0, z: 0, heading: 0 };
  await g.wait(1.5);
  ok(g.play.job === null && g.world.credits === 1000 && g.book.state(a)!.hp === 50 && g.world.said.at(-1)!.includes('before'), 'walked away from, nothing is done and nothing is paid');
  g.world.me = { x: 0, y: 0, z: 0, heading: 0 };
  g.play.mend(a, 'garage');
  await g.wait(KEPT_TUNE.garageSeconds);
  ok(g.world.credits === 800 && g.world.vehicles[0].hp === 100, 'seen through, half a wreck costs half, and the one that stands there is whole');
  Object.assign(KEPT_TUNE, was);
}
{
  // Logged out and in again, by another game over the same store.
  const keep = keepOf();
  const g = game(keep);
  const v = new Hull('x34');
  v.hp = 70;
  v.pos = { x: 30, y: 4, z: 30 };
  v.heading = 2;
  g.world.vehicles.push(v);
  const a = kept(g.play.keepVehicle(v));
  g.leave();
  g.play.leave();
  const h = game(keep);
  ok(h.book.state(a)!.at!.p.join() === '30,4,30' && h.world.vehicles.length === 0, 'left standing as the game is left, its place is known');
  h.world.me = { x: 1000, y: 0, z: 1000, heading: 0 };
  await h.wait(2.5);
  ok(h.world.vehicles.length === 0, 'far from it nothing is stood');
  h.world.me = { x: 0, y: 0, z: 0, heading: 0 };
  await h.wait(2.5);
  const back = h.world.vehicles[0];
  ok(h.world.vehicles.length === 1 && back.pos.x === 30 && back.heading === 2 && back.hp === 70 && h.play.thingOf(back) === a, 'near it, it stands where it was left, as worn as it was');
  await h.wait(2.5);
  ok(h.world.vehicles.length === 1, 'and only once');
  h.leave();
  h.world.id = 'naboo';
  await h.wait(2.5);
  ok(h.world.vehicles.length === 0, 'on another world it does not stand');
  ok((await h.play.call(a)) === '' && h.book.state(a)!.at!.world === 'naboo', 'but comes when it is called, and is there from then on');
  h.leave();
  h.world.id = 'tatooine';
  await h.wait(2.5);
  ok(h.world.vehicles.length === 0, 'so nothing is left where it stood before');
  h.world.id = 'naboo';
  h.world.room = false;
  await h.wait(2.5);
  ok(h.world.vehicles.length === 0 && !h.book.state(a)!.at, 'with something standing in its place now it is put away, and not asked for again and again');
}
{
  // A ship.
  const g = game(keepOf());
  const v = new Hull('xwing', true);
  g.world.vehicles.push(v);
  const a = kept(g.play.keepVehicle(v));
  ok(g.book.thing(a)!.kind === 'ship' && g.book.state(a)!.wheel === undefined, 'a ship is kept as a ship, and has no place on the ring');
  g.world.ridden = v;
  await g.wait(1.25);
  ok(g.book.rec!.flown === a, 'flown, it is the one an arrival in space comes in');
  v.combat!.c.parts.find((p) => p.slot === 'weapon_1')!.share = 0.2;
  v.combat!.c.chassis = 0;
  v.hp = 0;
  g.world.ridden = null;
  g.dispose(v);
  const s = g.book.state(a)!;
  ok(s.hp === 35 && s.hurt!.parts.weapon_1 === 0 && Object.values(s.hurt!.parts).filter((x) => x === 0).length === 3 && g.world.said.at(-1) === 'X-wing is badly broken, but still yours.', 'blown up it is still kept, with parts broken');
  g.world.droid = false;
  ok((await g.play.call(a)) === '' && g.world.vehicles[0].hp === 35 && g.world.vehicles[0].combat!.c.parts.filter((p) => p.down).length === 3, 'called, it comes and flies with what is left');
  await g.wait(KEPT_TUNE.droidSeconds + 2);
  ok(g.world.vehicles[0].combat!.c.parts.filter((p) => p.down).length === 3, 'with no droid nothing mends itself');
  g.world.droid = true;
  await g.wait(2);
  ok(g.world.vehicles[0].combat!.c.parts.filter((p) => p.down).length === 2 && g.world.said.at(-1)!.startsWith('Your droid has the '), 'with one a part is back after its time, and that is said');
  g.world.vehicles[0].combat!.c.sinceHit = 1;
  await g.wait(KEPT_TUNE.droidSeconds * 1.2);
  ok(g.world.vehicles[0].combat!.c.parts.filter((p) => p.down).length === 2, 'under fire it mends nothing');
  g.play.away(a);
  await g.wait(KEPT_TUNE.droidSeconds * 3);
  ok(Object.values(g.book.state(a)!.hurt!.parts).every((x) => x > 0) && g.book.state(a)!.since === undefined, 'put away, it goes on by itself');
  g.world.places = [{ kind: 'garage', name: 'the garage', x: 0, z: 0 }];
  ok(/starport/.test(g.play.mend(a, 'garage')), 'a garage has no use for a ship');
  g.world.places = [{ kind: 'starport', name: 'Port', x: 50, z: 0 }];
  ok(g.play.mend(a, 'garage') === '', 'a starport has');
  await g.wait(30);
  ok(g.book.state(a) === undefined || (g.book.state(a)!.hurt === undefined && g.book.state(a)!.hp === undefined), 'and makes it whole');
}
{
  // In space with no ship.
  const g = game(keepOf());
  g.world.space = true;
  const npc = new Hull('xwing', true);
  npc.autopilot = true;
  g.world.vehicles.push(npc);
  const mine = new Hull('xwing', true);
  g.world.vehicles.push(mine);
  await g.wait(8);
  ok(g.world.rescued.length === 0, 'with a ship of one\'s own about nobody is stranded');
  mine.hp = 0;
  mine.combat!.c.chassis = 0;
  g.dispose(mine);
  await g.wait(KEPT_TUNE.spaceSeconds - 1);
  ok(g.world.rescued.length === 0, 'for a moment one floats');
  await g.wait(2.5);
  ok(g.world.rescued.length === 1 && g.world.rescued[0].lost!.def.id === 'xwing' && g.world.rescued[0].thing === null, 'then the ship that was lost comes back, kept or not');
  const k = new Hull('xwing', true);
  g.world.vehicles.push(k);
  const a = kept(g.play.keepVehicle(k));
  g.leave();
  await g.wait(KEPT_TUNE.spaceSeconds + 2);
  ok(g.world.rescued.at(-1)!.thing!.thing === a, 'one that is kept is the one that comes');
  const n = g.world.rescued.length;
  g.world.ridden = npc;
  await g.wait(8);
  ok(g.world.rescued.length === n, 'and nobody is fetched out of a ship they stand in');
  ok(!g.book.state(a)?.at, 'a ship in space is left nowhere: there is no ground to find it on');
}
{
  // A race.
  const g = game(keepOf());
  const v = new Hull('swoop');
  g.world.vehicles.push(v);
  const a = kept(g.play.keepVehicle(v));
  g.world.race = v;
  v.hp = 0;
  g.dispose(v);
  ok(g.book.state(a)?.hp === undefined && !g.world.said.length, 'what a race wrecks is no wreck');
  const again = new Hull('swoop');
  g.world.vehicles.push(again);
  g.play.back(again);
  ok(g.play.vehicleOf(a) === again && g.play.thingOf(again) === a, 'and the one it puts its rider back on is the same thing');
  const other = new Hull('x34');
  g.world.vehicles.push(other);
  g.play.back(other);
  ok(g.play.thingOf(other) === '', 'once');
}
{
  // An animal, and one this install has not got.
  const g = game(keepOf());
  const d = new Hull('dewback');
  g.world.vehicles.push(d);
  const a = kept(g.play.keepVehicle(d));
  d.hp = 0;
  g.dispose(d);
  ok(g.world.said.at(-1)!.includes('hurt') && /hurt/.test(await g.play.call(a)), 'an animal is hurt and not a wreck');
  const n = g.book.add('ride', 'from_a_mod', 1) as { thing: string };
  ok((await g.play.call(n.thing)).includes('install') && g.book.rec!.things.length === 2, 'one this install has not got says so, and stays kept');
  g.world.vehicles.length = 0;
}
console.log(`ownPlay: ${checks} checks`);
