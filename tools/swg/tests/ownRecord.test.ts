// What a character keeps besides its backpack (`src/own/`): the record and its cleaner, the words that change it, the store that sets a
// text aside before it writes over it, and what an older character is given the day the record comes.
//
// Every record here is made up: nothing is read from the game's files. Run: node tools/swg/tests/ownRecord.test.ts
import assert from 'node:assert/strict';
import { OWN_MOST, applyOwn, cleanRecord, findThing, freeSeat, newRecord, onWheel, recordText, type OwnRecord, type OwnWord } from '../../../src/own/record.ts';
import { ASIDE_KEPT, asides, asideText, forgetOwn, loadOwn, ownersOf, saveOwn, type OwnKeep } from '../../../src/own/ownStore.ts';
import { heldBy, houseWords, housesKept, layOn, olderWords, type OlderAsks } from '../../../src/own/older.ts';
import { KEPT_TUNE, tuneKept } from '../../../src/own/ownTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const keepOf = (): OwnKeep & { map: Map<string, string>; full: boolean } => {
  const map = new Map<string, string>();
  const k = { map, full: false, get: (key: string) => map.get(key) ?? null, set: (key: string, v: string) => !k.full && (map.set(key, v), true), remove: (key: string) => void map.delete(key), keys: () => [...map.keys()] };
  return k;
};
const again = (r: OwnRecord): OwnRecord => cleanRecord(JSON.parse(recordText(r)))!.rec;
const same = (a: OwnRecord, b: OwnRecord): boolean => recordText(a) === recordText(b);
const done = (r: OwnRecord, w: OwnWord): void => assert.equal(applyOwn(r, w), null);
let minted = 0;
const mint = (kind: string, id: string): string => `${kind[0]}${id}|t|${++minted}`;

// ---------------------------------------------------------------- 1. the words
{
  const rec = newRecord('c1');
  done(rec, { do: 'add', thing: { thing: 'rx34|1|a', kind: 'ride', id: 'landspeeder_x34', got: 5 }, state: { hp: 82.34, wheel: 0, top: 208 } });
  done(rec, { do: 'add', thing: { thing: 'rx34|1|b', kind: 'ride', id: 'landspeeder_x34', got: 6 } });
  done(rec, { do: 'add', thing: { thing: 'sxwing|1|a', kind: 'ship', id: 'xwing', got: 7 }, state: { fit: { components: { weapon_0: 'wpn_a' }, paint: { index_color_1: 7 }, droid: 'r2' } } });
  ok(rec.things.length === 3 && rec.state['rx34|1|a'].hp === 82.3 && !rec.state['rx34|1|b'], 'two of one speeder are two things, each with its own wear, and one as new says nothing of itself');
  ok(applyOwn(rec, { do: 'add', thing: { thing: 'rx34|1|a', kind: 'ride', id: 'x', got: 1 } }) !== null && rec.things.length === 3, 'a name that is there already is refused, and nothing of it is done');
  done(rec, { do: 'state', thing: 'rx34|1|a', set: { hp: 100, at: { world: 'tatooine', p: [1.234, 5, -9.999], h: 1.23456 } } });
  ok(rec.state['rx34|1|a'].hp === undefined && rec.state['rx34|1|a'].at!.p.join() === '1.23,5,-10' && rec.state['rx34|1|a'].wheel === 0, 'whole again is as new, and a place is kept to the centimetre beside what else is known');
  done(rec, { do: 'state', thing: 'rx34|1|a', clear: ['at'] });
  ok(!rec.state['rx34|1|a'].at, 'put away, its place goes');
  done(rec, { do: 'wheel', thing: 'rx34|1|b', at: 1 });
  done(rec, { do: 'wheel', thing: 'rx34|1|b', at: 0 });
  ok(onWheel(rec, 0)!.thing === 'rx34|1|b' && onWheel(rec, 1)!.thing === 'rx34|1|a', 'one put where another sits on the ring changes places with it');
  done(rec, { do: 'wheel', thing: 'sxwing|1|a', at: 0 });
  ok(onWheel(rec, 0)!.thing === 'sxwing|1|a' && rec.state['rx34|1|b'] === undefined && freeSeat(rec) === 2, 'and one with no place of its own sends whoever was there off it');
  done(rec, { do: 'wheel', thing: 'sxwing|1|a', at: null });
  ok(applyOwn(rec, { do: 'wheel', thing: 'sxwing|1|a', at: 6 }) !== null && freeSeat(rec) === 0, 'there are six places');
  done(rec, { do: 'mark', thing: 'sxwing|1|a', mark: 'fav', on: true });
  done(rec, { do: 'mark', thing: 'sxwing|1|a', mark: 'fresh', on: true });
  done(rec, { do: 'mark', thing: 'sxwing|1|a', mark: 'fresh', on: false });
  ok(Object.keys(rec.marks['sxwing|1|a']).join() === 'fav', 'a mark is put on and taken off');
  done(rec, { do: 'flown', thing: 'sxwing|1|a' });
  ok(same(again(rec), rec) && cleanRecord(JSON.parse(recordText(rec)))!.lost === 0, 'written and read back it is the same record, and nothing was lost');
  done(rec, { do: 'drop', thing: 'sxwing|1|a' });
  ok(!findThing(rec, 'sxwing|1|a') && !rec.state['sxwing|1|a'] && !rec.marks['sxwing|1|a'] && rec.flown === undefined, 'let go of, nothing of it stays behind');
  ok(applyOwn(rec, { do: 'state', thing: 'sxwing|1|a', set: { hp: 1 } }) !== null, 'and a word about a thing that is not kept is refused');
}
{
  const rec = newRecord('c1');
  for (let i = 0; i < OWN_MOST; i++) done(rec, { do: 'add', thing: { thing: `r${i}`, kind: 'ride', id: 'x', got: 1 } });
  ok(typeof applyOwn(rec, { do: 'add', thing: { thing: 'one more', kind: 'ride', id: 'x', got: 1 } }) === 'string' && applyOwn(rec, { do: 'add', thing: { thing: 'onemore', kind: 'ride', id: 'x', got: 1 } })!.includes(String(OWN_MOST)), 'a full datapad says how much it holds');
  ok(recordText(rec).length < 40000, `and the most there can be is small (${recordText(rec).length} letters)`);
}

// ---------------------------------------------------------------- 2. the cleaner
{
  const rec = newRecord('c1');
  done(rec, { do: 'add', thing: { thing: 'a', kind: 'ride', id: 'x34', got: 1 } });
  const raw = JSON.parse(recordText(rec));
  raw.v = 7;
  raw.garden = { roses: 3 };
  raw.things.push({ thing: 'h', kind: 'hireling', id: 'guard', got: 2, wage: 40 });
  raw.state.h = { mood: 'bored', hp: 50 };
  raw.state.a = { engines2: ['l', 'r'] };
  const read = cleanRecord(raw)!;
  const back = JSON.parse(recordText(read.rec));
  ok(read.lost === 0 && back.v === 7 && back.garden.roses === 3 && back.things[1].kind === 'hireling' && back.things[1].wage === 40 && back.state.h.mood === 'bored' && back.state.a.engines2.join() === 'l,r', 'a kind, a field and a mark of a later build go through this one untouched: an evening in an older build loses nothing');
  const wild = JSON.parse(`{"v":1,"char":"c1","things":[{"thing":"a","kind":"ride","id":"x"},{"thing":"a","kind":"ride","id":"y"},{"thing":"__proto__","kind":"ride","id":"x"},null,4,{"kind":"ride"}],"state":{"a":{"hp":-5,"wheel":9,"at":{"world":"w","p":[1,null,3]},"fit":{"components":{"weapon_0":5},"paint":{}},"__proto__":{"hp":3}}},"marks":{"a":{"fav":true}},"flown":"nobody"}`);
  const clean = cleanRecord(wild)!;
  ok(clean.rec.things.length === 1 && clean.lost === 5 && clean.rec.state.a.hp === 0 && Object.keys(clean.rec.state.a).join() === 'hp' && !clean.rec.marks.a && !clean.rec.flown, 'what is no thing, a second of one name and every number that is none are dropped, and counted');
  ok(cleanRecord(null) === null && cleanRecord({ v: 1 }) === null && cleanRecord([]) === null, 'and what is no record at all reads as none');
  const two = cleanRecord({ v: 1, char: 'c', things: [{ thing: 'a', kind: 'ride', id: 'x', got: 1 }, { thing: 'b', kind: 'ride', id: 'x', got: 1 }], state: { a: { wheel: 2 }, b: { wheel: 2 } }, marks: {} })!;
  ok(two.rec.state.a.wheel === 2 && !two.rec.state.b, 'two on one place of the ring: the first has it');
}

// ---------------------------------------------------------------- 3. the store
{
  const keep = keepOf();
  const rec = newRecord('c1');
  done(rec, { do: 'add', thing: { thing: 'a', kind: 'ride', id: 'x34', got: 1 } });
  ok(saveOwn(keep, rec) && same(loadOwn(keep, 'c1').rec!, rec) && asides(keep, 'c1').length === 0, 'what was kept is read back, and a whole text is not set aside');
  ok([...keep.map.keys()].join() === 'swg.belongings.c1', "it lies in a place of its own, which a build from before it never opens, and the character's own list is not written");
  for (let i = 0; i < 5; i++) {
    keep.map.set('swg.belongings.c1', `{"broken":${i}`);
    const got = loadOwn(keep, 'c1');
    assert.ok(got.rec === null && got.set > 0);
    loadOwn(keep, 'c1');
  }
  ok(asides(keep, 'c1').length === ASIDE_KEPT && asideText(keep, 'c1', asides(keep, 'c1')[2]) === '{"broken":4', `a text that cannot be read is set aside before anything is written over it, the last ${ASIDE_KEPT} kept, and one that is opened twice is set aside once`);
  const later = JSON.parse(recordText(rec));
  later.v = 2;
  keep.map.set('swg.belongings.c1', JSON.stringify(later));
  const read = loadOwn(keep, 'c1');
  ok(read.rec!.things.length === 1 && read.set > 0 && asideText(keep, 'c1', read.set) === JSON.stringify(later), "and so is a later build's, though it reads");
  keep.map.set('swg.belongings.c2', recordText(rec));
  ok(loadOwn(keep, 'c2').rec === null, "another character's text is nobody else's record");
  ok(ownersOf(keep).sort().join() === 'c1,c2', 'whoever has a record here is found, and a text set aside is nobody');
  forgetOwn(keep, 'c1');
  ok([...keep.map.keys()].every((k) => !k.includes('.c1')), 'a character that is deleted leaves nothing');
  keep.full = true;
  ok(saveOwn(keep, rec) === false, 'a store that is full says so');
}

// ---------------------------------------------------------------- 4. an older character
{
  const keep = keepOf();
  keep.map.set('swg.homes.tatooine', JSON.stringify([{ key: 'local:1', model: 'ply_small', name: 'Small house', x: 10, y: 2, z: -4, yaw: 1 }, { key: 'local:2', model: 'no_deed', name: 'Tower', x: 1, y: 2, z: 3, yaw: 0 }]));
  keep.map.set('swg.homes.naboo', JSON.stringify([{ key: 'local:3', model: 'ply_small', name: 'Small house', x: 7, y: 2, z: 7, yaw: 0 }]));
  keep.map.set('swg.homes.lok', 'nonsense');
  const ships = { xwing: { components: { weapon_0: 'wpn_b' }, paint: { index_color_1: 3 }, droid: 'r5' }, speederbike: { components: {}, paint: { index_color_1: 9 } }, pod_a: { components: { race_top: '4' }, paint: {} }, gone_ship: { components: { engine: 'e' }, paint: {} }, empty: { components: {}, paint: {} } };
  const before = JSON.stringify(ships);
  const ask: OlderAsks = { now: 99, mint, kindOf: (id) => (id === 'xwing' ? 'ship' : id === 'speederbike' || id === 'pod_a' ? 'ride' : null), enginesOf: (id) => (id === 'pod_a' ? 'pod_b' : ''), deedOf: (m) => (m === 'ply_small' ? 'small_deed' : ''), held: new Set<string>() };
  const houses = housesKept(keep);
  ok(houses.length === 3 && houses.find((h) => h.id === 'local:3')!.world === 'naboo', 'the houses of every world are found, and a text that is none is passed over');
  const rec = newRecord('c1');
  ok(layOn(rec, olderWords(rec, ships, houses, ask)) === 0, 'an older character is brought over');
  const of = (id: string) => rec.things.find((t) => t.id === id)!;
  ok(of('xwing').kind === 'ship' && rec.state[of('xwing').thing].fit!.droid === 'r5' && rec.state[of('speederbike').thing].fit!.paint.index_color_1 === 9, 'everything ever fitted or painted is a thing of its own, with that fit and that paint');
  ok(rec.state[of('pod_a').thing].engines === 'pod_b' && of('gone_ship').kind === 'ship' && !of('empty'), 'a pod keeps the engines it was put on, one the garage has not got is told by its parts, and an empty fit is nothing');
  ok(onWheel(rec, 0)!.id === 'speederbike' && onWheel(rec, 1)!.id === 'pod_a' && freeSeat(rec) === 2, 'the rides have their places on the ring, in order, and no ship has one');
  const deeds = rec.things.filter((t) => t.kind === 'deed');
  ok(deeds.length === 2 && deeds.every((d) => rec.state[d.thing].house) && heldBy(rec).sort().join() === 'local:1,local:3', 'each house that stands has its deed, and a house no deed makes has none');
  ok(JSON.stringify(ships) === before && Object.keys(rec.marks).length === 0, 'the fits it was made from are as they were, and nothing is marked as new');
  const once = recordText(rec);
  layOn(rec, olderWords(rec, ships, houses, ask));
  ok(recordText(rec) === once && again(rec).older === 1, 'done twice it changes nothing, and the mark that it was done is written with it');
  const second = newRecord('c2');
  layOn(second, olderWords(second, {}, houses, { ...ask, held: new Set(heldBy(rec)) }));
  ok(second.things.length === 0 && second.older === 1, 'a house whose deed another character holds is left with them');
  // The house on Tatooine is moved, then taken down.
  layOn(rec, houseWords(rec, [{ ...houses.find((h) => h.id === 'local:1')!, x: 50 }], (_, world) => world === 'tatooine', ask));
  const small = rec.things.find((t) => rec.state[t.thing]?.house === 'local:1')!;
  ok(rec.state[small.thing].at!.p[0] === 50 && rec.things.length === 6, 'a house that was moved is found where it is now');
  layOn(rec, houseWords(rec, [], (_, world) => world === 'tatooine', ask));
  ok(!rec.state[small.thing] && heldBy(rec).join() === 'local:3', "one that is down leaves its deed in hand, and another world's is not taken for gone");
  layOn(rec, houseWords(rec, [{ ...houses[0], id: 'local:9', model: 'ply_small' }], (_, world) => world === 'tatooine', ask));
  ok(rec.things.length === 6 && rec.state[small.thing].house === 'local:9', 'and put down again it is that same deed, never a second one');
}

// ---------------------------------------------------------------- 5. the numbers
{
  const was = { ...KEPT_TUNE };
  ok(tuneKept({ hold: 0.3, field: 'off', limpSpeed: 0.4 }).length === 0 && KEPT_TUNE.hold === 0.3 && KEPT_TUNE.field === false && KEPT_TUNE.limpSpeed === 0.4, "a number is moved, and a switch by the menu's own words");
  ok(tuneKept({ hold: 9, nonsense: 1 } as never).length === 2 && KEPT_TUNE.hold === 1, 'past its end it is held there, and a name that is none is said');
  Object.assign(KEPT_TUNE, was);
  ok(KEPT_TUNE.garagePrice === 0 && KEPT_TUNE.partPrice === 0, 'a repair costs nothing until credits can be earned');
}
console.log(`ownRecord: ${checks} checks`);
