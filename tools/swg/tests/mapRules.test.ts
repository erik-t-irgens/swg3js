// The map's rules (`src/ui/mapRules.ts`, `src/ui/mapGuide.ts`): what its search finds, what the card of a thing says and
// offers, and when a guide to somewhere has done its work.
//
// A made-up world first, whose answers can be read off by hand; then the worlds converted on this machine, where there are
// any. Run: node tools/swg/tests/mapRules.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_TUNE, MAP_RULES, TRAVEL_WORDS, atThing, cardOf, farOf, findThings, guideEnds, guideWords, makeThing, placeKey, reachOf, townAt, tuneGuide, whereWords, windOf, wordsOf, worldThings, type CardAsk, type GuideNow, type MapThing, type MapYou, type PlaceRow, type ServicePlace } from '../../../src/ui/mapRules.ts';
import { MapGuide } from '../../../src/ui/mapGuide.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const you = (x: number, z: number, y = 0, space = false): MapYou => ({ x, y, z, space });

// ---- a world of two towns, five kilometres apart -------------------------------------------------------
const places: PlaceRow[] = [
  { name: 'Mos Alta', kind: 'city', x: 0, z: 0, r: 400 },
  { name: "Dee'ja Café", kind: 'city', x: 5000, z: 0, r: 300 },
  { name: 'Mos Alta Starport', kind: 'starport', x: 300, z: 0, r: 0 },
  { name: 'Mos Alta Shuttleport', kind: 'shuttleport', x: -350, z: 0, r: 0 },
  { name: "Dee'ja Café Starport", kind: 'starport', x: 5100, z: 0, r: 0 },
  { name: "Old Ben's House", kind: 'place', x: 0, z: 3000, r: 0, desc: 'It was found empty.' },
  { name: 'Great Arch', kind: 'landmark', x: 0, z: -3000, r: 900 },
  { name: 'The Long Dunes', kind: 'area', x: -4000, z: 0, r: 2000 },
];
const services: ServicePlace[] = [
  { kind: 'bank', x: 100, z: 50 },
  { kind: 'terminal_bank', x: 20, z: 0 },
  { kind: 'terminal_bank', x: -60, z: 0 },
  { kind: 'bank', x: 5010, z: 0 },
  { kind: 'cantina', x: -100, z: 0 },
  { kind: 'terminal_mission', x: 10, z: 10 },
  { kind: 'terminal_mission', x: 30, z: 10 },
  { kind: 'medicalcenter', x: 0, z: 200 },
  // Past the town's edge by a quarter of its reach at the most, it is still that town's; by a place, that place's; else its own.
  { kind: 'shrine', x: 0, z: -450 },
  { kind: 'shrine', x: 0, z: 3200 },
  { kind: 'shrine', x: 9000, z: 9000 },
];
const world = worldThings(places, services);
const names = (text: string, at = you(0, 0), all: readonly MapThing[] = world) => findThings(text, all, at).map((f) => f.thing.name);

{
  ok(wordsOf("Dee'ja Café, 2nd").join('|') === 'deeja|cafe|2nd', 'a name is compared in small letters, without accents and apostrophes');
  ok(windOf(0, 10) === 'north' && windOf(10, 0) === 'east' && windOf(0, -10) === 'south' && windOf(-10, 0) === 'west' && windOf(10, 10) === 'north-east' && windOf(-10, 9) === 'north-west', 'north is up the map and east to its right');
  ok(world.length === places.length + services.length && new Set(world.map((t) => t.key)).size === world.length, 'every place and service of a world is one thing with a key of its own');
  const s = (x: number, z: number) => world.find((t) => t.kind === 'service' && t.x === x && t.z === z)!;
  ok(s(0, -450).name === 'Force shrine, Mos Alta' && s(0, 3200).name === "Force shrine near Old Ben's House" && s(9000, 9000).name === 'Force shrine', 'a service is called by the town it is in, else by a place close by, else by itself');
  ok(townAt(places.filter((p) => p.kind === 'city'), 4750, 0)?.name === "Dee'ja Café" && townAt(places.filter((p) => p.kind === 'city'), 2000, 0) === null, 'a point between two towns is in neither');
  const again = worldThings(places.slice().reverse(), services);
  ok(world.every((t) => again.some((o) => o.key === t.key)), 'and the same world read again in another order has the same keys');
}

// ---- what a search finds -------------------------------------------------------------------------------
{
  ok(names('').length === 0 && names('  ,. ').length === 0, 'nothing typed finds nothing');
  ok(names('bank').join('|') === "Bank terminal, Mos Alta|Bank, Mos Alta|Bank, Dee'ja Café", `"bank": the nearest first, one of a kind a town (${names('bank').join('; ')})`);
  const first = findThings('bank', world, you(0, 0))[0].thing;
  ok(first.x === 20, 'and of two in one town it is the nearest to you');
  ok(findThings('bank', world, you(5000, 0))[0].thing.name === "Bank, Dee'ja Café", 'somewhere else the order is another');
  ok(names('starport').join('|') === "Mos Alta Starport|Dee'ja Café Starport", '"starport" finds both, the nearest first, and no shuttleport');
  ok(names('cant')[0] === 'Cantina, Mos Alta' && names('CANTINA')[0] === 'Cantina, Mos Alta', 'the beginning of a word is enough, in any letters');
  ok(names('bank deeja').join() === "Bank, Dee'ja Café" && names('deeja bank').join() === "Bank, Dee'ja Café", 'a service and a town together find that one, either way round');
  ok(names('cafe')[0] === "Dee'ja Café", 'an accent need not be typed');
  // From the far side of the shuttleport, which is then nearer than the town's own middle.
  ok(names('mos alta', you(-3000, 0))[0] === 'Mos Alta' && names('alta', you(-3000, 0))[0] === 'Mos Alta', 'a town asked for by name comes before what stands in it');
  ok(names('doctor')[0] === 'Medical centre, Mos Alta' && names('medical center')[0] === 'Medical centre, Mos Alta', 'the words people use for a thing find it too');
  ok(names('town').join('|') === "Mos Alta|Dee'ja Café", 'and so does what it is');
  ok(names('xyzzy').length === 0 && names('bank xyzzy').length === 0, 'a word that fits nothing finds nothing');
  const many = Array.from({ length: 40 }, (_, i) => makeThing({ key: `waypoint:${i}`, kind: 'waypoint', name: `Camp ${i}`, x: 40 - i, z: 0 }));
  const dozen = findThings('camp', many, you(0, 0));
  ok(dozen.length === 12 && MAP_RULES.found === 12 && dozen.every((f, i) => i === 0 || farOf(f.thing, you(0, 0)) >= farOf(dozen[i - 1].thing, you(0, 0))), 'a dozen at the most, each no nearer than the one before');
  const mine = [
    makeThing({ key: 'w1', kind: 'waypoint', name: 'Home', what: 'Your waypoint', x: 900, z: 0 }),
    makeThing({ key: 'w2', kind: 'waypoint', name: 'Homestead ridge', what: 'Your waypoint', x: 90, z: 0 }),
    makeThing({ key: 'mate:a', kind: 'mate', name: 'Ruska Tal', what: 'In your group', x: 70, z: 0 }),
    makeThing({ key: 'mate:b', kind: 'mate', name: 'Ruben', what: 'In your group', x: 1, z: 1, elsewhere: 'On another world' }),
    makeThing({ key: 'ride:7', kind: 'ride', name: 'Swoop bike', what: 'Your ride', x: 40, z: 0 }),
    makeThing({ key: 'cloud', kind: 'cloud', name: 'Home cloud', x: 1, z: 0 }),
  ];
  const all = [...world, ...mine];
  ok(names('home', you(0, 0), all).join('|') === 'Home|Homestead ridge', 'a whole name typed comes first, and a cloud of rocks is never listed');
  ok(names('ru', you(0, 0), all).join('|') === 'Ruska Tal|Ruben', 'somebody on another world stands last');
  const ruben = findThings('ruben', all, you(0, 0))[0];
  ok(ruben.far === 'on another world' && findThings('swoop', all, you(0, 0))[0].far === '40 m' && findThings('mos alta', all, you(0, 0))[0].far === 'here', 'and every row says how far, or that you are there, or that it is not on this world');
  ok(names('your ride', you(0, 0), all)[0] === 'Swoop bike' && names('group', you(0, 0), all)[0] === 'Ruska Tal', 'your own things are found by what they are');
  ok(names('house', you(0, 0), [...world, makeThing({ key: 'house:2', kind: 'house', name: 'Your building', what: 'Your building', x: 10, z: 0 })])[0] === 'Your building' && names('friend', you(0, 0), all)[0] === 'Ruska Tal', 'and by what anybody would call them');
  ok(names('mosalta', you(5000, 0)).join('|') === names('mos alta', you(5000, 0)).join('|') && names('mosalta', you(5000, 0))[0] === 'Mos Alta' && names('benshouse', you(0, 0))[0] === "Old Ben's House", 'a name typed in one go is found as the same in two words');
  ok(!names('mosaltab', you(0, 0)).length && !names('osalta', you(0, 0)).length, 'and letters that run on into nothing, or begin in the middle of a word, find nothing');
}

// ---- what a card says ----------------------------------------------------------------------------------
const ask = (at: MapYou, all: readonly MapThing[] = world, more: Partial<CardAsk> = {}): CardAsk => ({ you: at, all, guiding: '', markWhy: '', travel: !at.space, jumpWhy: '', also: [], gone: false, ...more });
{
  const mine = [
    makeThing({ key: 'mate:a', kind: 'mate', name: 'Ruska Tal', x: 70, z: 0, colour: 'armour' }),
    makeThing({ key: 'house:1', kind: 'house', name: 'Small house', x: 0, z: 100 }),
    makeThing({ key: 'ride:7', kind: 'ride', name: 'Swoop bike', x: 2000, z: 0 }),
    makeThing({ key: 'mate:b', kind: 'mate', name: 'Ruben', x: 1, z: 1, elsewhere: 'On another world' }),
  ];
  const town = world.find((t) => t.name === 'Mos Alta')!;
  const c = cardOf(town, ask(you(3000, 3000), [...world, ...mine]));
  ok(c.name === 'Mos Alta' && c.where === '4.2 km south-west' && c.what === 'Town', `a town: its name, how far and which way, what it is (${c.where})`);
  ok(c.services === 'Starport · Shuttleport · Bank · Bank terminal · Cantina · Medical centre · Mission terminal · Force shrine', `its services, each once (${c.services})`);
  ok(c.yours.map((y) => y.name).join('|') === 'Ruska Tal|Small house' && c.more === 0, 'and who and what of yours is there, and nothing that is somewhere else');
  ok(c.buttons.map((b) => b.act).join() === 'guide,mark,travel' && c.buttons.every((b) => !b.why), 'then guide me there, set a waypoint and travel');
  ok(c.buttons[2].words === TRAVEL_WORDS && /free/.test(TRAVEL_WORDS) && /at once/.test(TRAVEL_WORDS) && /Later/.test(c.note), 'and the button for going says plainly that it is free and at once, and the card that it will not stay so');
  const other = cardOf(world.find((t) => t.name === "Dee'ja Café")!, ask(you(0, 0)));
  ok(other.services === 'Starport · Bank' && !other.yours.length, "the other town's card has the other town's services");
  const here = cardOf(town, ask(you(10, 10)));
  ok(here.where === 'You are here' && here.buttons[0].act === 'guide' && here.buttons[0].why !== '', 'in the town there is nowhere to be guided, and the button says so');
  ok(cardOf(town, ask(you(3000, 0), world, { guiding: town.key })).buttons[0].act === 'stop', 'and while you are being guided there it stops');
  ok(cardOf(town, ask(you(3000, 0), world, { markWhy: '100 is as many as a character keeps' })).buttons[1].why.startsWith('100'), 'a waypoint that cannot be set says why');

  const ben = cardOf(world.find((t) => t.name === "Old Ben's House")!, ask(you(0, 0)));
  ok(ben.about === 'It was found empty.' && ben.where === '3.0 km north', "a place has the client's own words for it");
  const port = cardOf(world.find((t) => t.name === 'Mos Alta Starport')!, ask(you(0, 2000)));
  ok(port.what === '' && /others/.test(port.about), 'a starport does not say twice that it is one, and says what it is for');
  const shuttle = cardOf(world.find((t) => t.name === 'Mos Alta Shuttleport')!, ask(you(0, 2000)));
  ok(!/others/.test(shuttle.about), 'and a shuttleport promises no other world');
  const bank = world.find((t) => t.name === 'Bank, Mos Alta')!;
  ok(cardOf(bank, ask(you(0, 2000), world, { travel: false })).buttons.map((b) => b.act).join() === 'guide,mark', 'a service is walked to');

  const w = makeThing({ key: 'w1', kind: 'waypoint', name: 'Camp', what: 'Your waypoint', x: 500, z: 0 });
  ok(cardOf(w, ask(you(0, 0), world, { travel: false })).buttons.map((b) => b.act).join() === 'guide,list', 'a waypoint is not set twice: its card leads to the list of them');
  const gone = cardOf(mine[3], ask(you(0, 0), mine, { travel: false }));
  ok(gone.where === 'On another world' && gone.buttons.length === 1 && gone.buttons[0].why !== '', 'somebody on another world can be found and not be walked to');

  const crowd = Array.from({ length: 11 }, (_, i) => makeThing({ key: `w${i}`, kind: 'waypoint', name: `Spot ${i}`, x: i, z: 0 }));
  const full = cardOf(town, ask(you(3000, 0), crowd));
  ok(full.yours.length === MAP_RULES.listed && full.more === 11 - MAP_RULES.listed, 'a long list is cut, and counted');

  // What lay under the same click, and what is gone.
  const w1 = makeThing({ key: 'w1', kind: 'waypoint', name: "Old Ben's House", what: 'Your waypoint', x: 0, z: 3000, colour: 'good' });
  const under = world.find((t) => t.name === "Old Ben's House")!;
  const over = cardOf(w1, ask(you(3000, 0), [...world, w1], { also: [w1, under], travel: false }));
  ok(over.also.length === 1 && over.also[0].key === under.key && over.also[0].what === 'Place', 'the card of a waypoint set on a place names the place under it, and what it is');
  ok(!cardOf(under, ask(you(3000, 0), [...world, w1], { also: [w1, under] })).also.length && cardOf(under, ask(you(3000, 0), [...world, w1])).yours[0].key === 'w1', "and the place's own card names the waypoint once, as yours");
  ok(cardOf(w1, ask(you(0, 0), crowd, { also: crowd })).also.length === MAP_RULES.also, 'a heap is cut too');
  const lost = cardOf(w1, ask(you(3000, 0), world, { gone: true }));
  ok(lost.where === 'Not there any more' && !lost.buttons.length && lost.name === w1.name, 'of what has been taken away it says so, and offers nothing');

  // In space: no winds, a height worth a word, and the jump.
  const sta = makeThing({ key: 'stations:a', kind: 'station', name: 'Far Station', what: 'Station', x: 3000, y: 3000, z: 0, r: 300, jump: 'space_x:a' });
  const sc = cardOf(sta, ask(you(0, 0, 0, true), [sta], { jumpWhy: 'Only from a ship’s controls.' }));
  ok(sc.where === '4.2 km, above you' && sc.buttons.map((b) => b.act).join() === 'guide,mark,jump,centre' && sc.buttons[2].why !== '' && !sc.note, `in space a card says how far and whether above you, and offers the jump (${sc.where})`);
  const close = cardOf(sta, ask(you(3000, 0, 3000 - 600, true), [sta]));
  ok(close.where.startsWith('600 m') && close.buttons[0].act === 'guide' && close.buttons[0].why !== '' && whereWords(sta, you(3000, 0, 3000 - 305, true)) === 'You are here', `half a kilometre off a station is no "here", though there is nowhere left to be guided (${close.where})`);
  ok(whereWords(makeThing({ key: 'p', kind: 'point', name: 'P', x: 5000, y: 100, z: 0 }), you(0, 0, 0, true)) === '5.0 km', 'a height that hardly counts is not said');
}

// ---- when a guide ends ---------------------------------------------------------------------------------
const now = (at: MapYou, more: Partial<GuideNow> = {}): GuideNow => ({ you: at, up: 0, step: 0, here: true, gone: false, reached: false, ...more });
{
  const town = world.find((t) => t.name === 'Mos Alta')!;
  ok(guideEnds(town, now(you(401, 0))) === '' && guideEnds(town, now(you(399, 0))) === 'there', 'a guide to a town ends as you walk into it');
  ok(guideEnds(town, now(you(0, 0), { up: GUIDE_TUNE.over + 1 })) === '' && guideEnds(town, now(you(0, 0), { up: GUIDE_TUNE.over - 1 })) === 'there', 'and not as you fly over it');
  ok(guideEnds(town, now(you(0, 0), { here: false })) === '', 'on another world it waits, whatever stands at the same numbers there');
  const ben = world.find((t) => t.name === "Old Ben's House")!;
  ok(guideEnds(ben, now(you(0, 3000 - GUIDE_TUNE.place - 1))) === '' && guideEnds(ben, now(you(0, 3000 - GUIDE_TUNE.place + 1))) === 'there', 'a place that is a point in the files is reached at its walls');
  const arch = world.find((t) => t.name === 'Great Arch')!;
  ok(reachOf(arch) === GUIDE_TUNE.placeMost, 'and a landmark, whose row may say a kilometre, is not reached from a kilometre off');
  const mission = world.find((t) => t.key.startsWith('service:terminal_mission'))!;
  ok(reachOf(mission) === GUIDE_TUNE.near, 'a terminal is walked up to');
  // 200 m/s, looked at eight times a second: 25 m between two looks, past a spot of 12 m.
  const post = makeThing({ key: 'ride:1', kind: 'ride', name: 'Bike', x: 0, z: 0 });
  ok(guideEnds(post, now(you(0, 20))) === '' && guideEnds(post, now(you(0, 20), { step: 25 })) === 'there', 'somebody fast does not pass over the spot between two looks');
  ok(guideEnds(post, now(you(0, 60), { step: 4000 })) === '', 'and a jump across the world is no way gone');
  ok(guideEnds(post, now(you(5000, 0), { gone: true })) === 'gone', 'what is no more ends it');
  const w = makeThing({ key: 'w1', kind: 'waypoint', name: 'Camp', x: 0, z: 0 });
  ok(guideEnds(w, now(you(0, 0))) === '' && guideEnds(w, now(you(0, 0), { reached: true })) === 'there', 'a waypoint of your own ends with the word that it is reached, which knows its room and its floor');
  const job = makeThing({ key: 'q:t:a#in', kind: 'job', name: 'The cantina', x: 0, z: 0 });
  ok(guideEnds(job, now(you(0, 2))) === '' && guideEnds(job, now(you(0, 2), { reached: true })) === 'there' && guideWords(job, 'there') === 'You are there: The cantina.', "and so does a job's, whose place may be a room you are still outside of, and which nothing else says");
  ok(/step of the job is over/.test(guideWords(job, 'gone')), 'the step done, its mark is gone, and that is no loss to be told of');
  const sta = makeThing({ key: 's', kind: 'station', name: 'Station', x: 0, y: 2000, z: 0, r: 300 });
  ok(guideEnds(sta, now(you(0, 0, 0, true), { up: Number.NaN })) === '' && guideEnds(sta, now(you(0, 0, 2000 - 300 - GUIDE_TUNE.space + 1, true), { up: Number.NaN })) === 'there', 'in space the height counts, and a station is reached at its skin');
  const out = makeThing({ key: 'w2', kind: 'waypoint', name: 'Wreck', x: 0, y: 0, z: 0 });
  ok(guideEnds(out, now(you(0, 1000, 0, true))) === '' && guideEnds(out, now(you(0, GUIDE_TUNE.space - 1, 0, true))) === 'there' && guideWords(out, 'there', false) === 'You are there: Wreck.', 'a waypoint out in space, which no ship comes to within a few metres of, is reached as anything else is there');
  const shaped = worldThings([{ name: 'New Town', kind: 'city', x: 50, z: 50, r: 70, shape: { kind: 'rect', min: [0, 0], max: [100, 100] } }], [])[0];
  ok(atThing(shaped, you(99, 99)) && !atThing(shaped, you(101, 50)), 'a town with an outline of its own is entered over that outline');
  ok(guideWords(town, 'there') === 'You have reached Mos Alta.' && guideWords(w, 'there') === '' && /Bike/.test(guideWords(post, 'gone')), 'and each says so once, but for a waypoint, whose own word is enough');
  const was = { ...GUIDE_TUNE };
  tuneGuide({ near: 30, over: Number.NaN, place: -4 });
  ok(GUIDE_TUNE.near === 30 && GUIDE_TUNE.over === was.over && GUIDE_TUNE.place === was.place, 'its numbers can be moved, and nothing that is not one is taken');
  Object.assign(GUIDE_TUNE, was);
}

// ---- the guide itself ----------------------------------------------------------------------------------
{
  const at = you(1000, 0);
  let here = 'alta';
  let seen: 'here' | 'gone' = 'here';
  const spot = { x: 500, y: 0, z: 0 };
  const said: string[] = [];
  const arrivals: string[] = [];
  let changes = 0;
  const g = new MapGuide({ world: () => here, you: () => at, up: () => 1, find: (_k, _kind, out) => (Object.assign(out, spot), seen), arrival: (k, from) => void arrivals.push(`${k} ${Math.round(from)}`), say: (t) => void said.push(t), changed: () => void changes++ });
  g.step();
  ok(g.to === null && g.key === '' && changes === 0, 'led nowhere, it does nothing');
  const mate = makeThing({ key: 'mate:a', kind: 'mate', name: 'Ruska', x: 400, z: 0 });
  g.start(mate, 'alta', 'Alta');
  ok(g.key === 'mate:a' && g.here && changes === 1, 'begun, it says so');
  g.step();
  ok(g.to!.thing.x === 500 && mate.x === 400, 'somebody who walks about is followed, and the card it began from is left as it was');
  for (let i = 0; i < 20; i++) {
    spot.x -= 25;
    g.step();
  }
  ok(g.to!.thing.x === 0 && changes === 1, 'and however fast they go, nobody is asked to look at everything again for it');
  spot.x = 500;
  seen = 'gone';
  for (let i = 0; i < 39; i++) g.step();
  ok(!!g.to, 'somebody whose line drops for a moment is not gone');
  seen = 'here';
  g.step();
  seen = 'gone';
  for (let i = 0; i < 42; i++) g.step();
  ok(g.to === null && said.length === 1 && /Ruska/.test(said[0]), `and somebody who stays away is, once (${said[0]})`);
  seen = 'here';
  g.start(makeThing({ key: 'ride:2', kind: 'ride', name: 'Bike', x: 500, z: 0 }), 'alta', 'Alta');
  seen = 'gone';
  g.step();
  ok(g.to === null && /Bike/.test(said[1]), 'a ride that is wrecked ends it at once');
  const town = world.find((t) => t.name === 'Mos Alta')!;
  g.start(town, 'alta', 'Alta');
  here = 'rori';
  at.x = 0;
  g.step();
  ok(!!g.to && !g.here && said.length === 2, 'carried to another world, a guide to a place waits there');
  here = 'alta';
  at.x = 2000;
  g.step();
  ok(g.here && said.length === 2, 'and goes on when you are back');
  at.x = 390;
  g.step();
  ok(g.to === null && said[2] === 'You have reached Mos Alta.', 'until you are there');
  g.start(makeThing({ key: 'ride:3', kind: 'ride', name: 'Bike', x: 0, z: 0 }), 'alta', 'Alta');
  here = '';
  g.step();
  ok(!!g.to, 'between two worlds nothing is decided');
  here = 'rori';
  g.step();
  ok(g.to === null, 'and a ride left on another world is not waited for');
  seen = 'here';
  here = 'alta';
  spot.x = 0;
  at.x = 5;
  g.start(makeThing({ key: 'w4', kind: 'waypoint', name: 'Camp', x: 0, z: 0 }), 'alta', 'Alta');
  g.step();
  g.reached('w5');
  g.step();
  ok(!!g.to, 'another waypoint reached is not this one');
  g.reached('w4');
  g.step();
  ok(g.to === null && said.length === 4, 'this one is, and the guide adds no word to the one already said');
  ok(arrivals.join() === 'w4 0', 'and as it began the waypoint was told to say so, however near it began');
  at.space = true;
  at.x = 1000;
  g.start(makeThing({ key: 'w6', kind: 'waypoint', name: 'Wreck', x: 0, y: 0, z: 0 }), 'alta', 'Alta');
  at.x = 300;
  g.step();
  ok(g.to === null && said.pop() === 'You are there: Wreck.' && arrivals.join() === 'w4 0,w6 0,w6 300', 'out in space the guide says it, and the waypoint is told that it is said');
  at.space = false;
  g.start(town, 'alta', 'Alta');
  g.stop();
  const n = changes;
  g.stop();
  ok(g.to === null && changes === n && said.length === 4, 'stopped by hand it says nothing, and only once');
}

// ---- the worlds converted here -------------------------------------------------------------------------
{
  const root = join(import.meta.dirname, '../../../assets-private');
  const read = (pack: string): { pois: PlaceRow[]; services: ServicePlace[] } | null => {
    const f = join(root, pack, 'pois.json');
    if (!existsSync(f)) return null;
    const j = JSON.parse(readFileSync(f, 'utf8'));
    return { pois: j.pois ?? [], services: j.services ?? [] };
  };
  const t = read('tatooine');
  if (!t || !t.services.length) console.log('note no converted Tatooine here: the real worlds are not asked');
  else {
    const things = worldThings(t.pois, t.services);
    const eisley = t.pois.find((p) => p.name === 'Mos Eisley')!;
    const at = you(eisley.x, eisley.z);
    for (const [typed, want] of [['bank', /^Bank/], ['starport', /^Mos Eisley Starport$/], ['cantina', /^Cantina, Mos Eisley$/], ['mos espa', /^Mos Espa$/], ['kenobi', /Kenobi/]] as const) {
      const f = findThings(typed, things, at);
      ok(f.length > 0 && f.length <= 12 && want.test(f[0].thing.name), `in Mos Eisley "${typed}" finds ${f.length}, first ${f[0]?.thing.name} (${f[0]?.far})`);
    }
    const card = cardOf(things.find((x) => x.key === placeKey(eisley))!, ask(you(0, 0), things));
    ok(/Starport/.test(card.services) && /Cantina/.test(card.services) && card.services.split(' · ').length === new Set(card.services.split(' · ')).size, `and its card names its services once each (${card.services})`);
  }
  let asked = 0;
  const nameless: string[] = [];
  const t0 = performance.now();
  for (const pack of ['tatooine', 'naboo', 'corellia', 'talus', 'rori', 'lok', 'endor', 'yavin4', 'dantooine', 'dathomir', 'mustafar', 'kashyyyk_main']) {
    const w = read(pack);
    if (!w) continue;
    const things = worldThings(w.pois, w.services);
    for (const p of w.pois.filter((x) => x.kind === 'city' || x.kind === 'starport' || x.kind === 'shuttleport' || x.kind === 'place')) {
      asked++;
      // Each can be found by its own name from wherever it is, among the first dozen.
      if (!findThings(p.name, things, you(0, 0)).some((f) => f.thing.name === p.name)) nameless.push(`${pack}: ${p.name}`);
    }
  }
  if (asked) ok(!nameless.length, `every town, port and place of the converted worlds is found by its name (${asked} asked, ${((performance.now() - t0) / asked).toFixed(2)} ms each)${nameless.length ? `: ${nameless.slice(0, 5).join(', ')}` : ''}`);
}

console.log(`\n${checks} checks passed`);
