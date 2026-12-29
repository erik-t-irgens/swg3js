// The list of a sky's bodies in the space body viewer (`src/sky/look/skyList.ts`, and what of `viewer/app.js` picks from it):
//   1. the rows: every body of a made-up system once, in its section, in the system's own order, belts last, a group not drawn
//      one row, a hidden place and a place two bodies name told as such; with no system SWG's places are the sky; a space zone's
//      places are rows with no model at all;
//   2. one id for one body: a place where SWG has one, else the body, never moved by a body added before it, and the page's two
//      makers (the plain view's and the game drawing's) give the same one;
//   3. over the horizon and under it: each crossing against a fine walk of the day, on the made-up system and on every system
//      of the game's own file, and a body that stands still never crosses;
//   4. the best time to see a body: dark where it can be, highest of those hours, for a belt with no moon up; how a world stands to
//      a belt and the stretch of it to look for;
//   5. a pick moves no clock: the page's own `pickInSky` run on a made-up page;
//   6. a look given to a body is written wherever it is read and put back as saved, a body is put in the sky with its place, and a
//      new group's moons outlive the file: the page's own code again.
// Nothing here is pinned to a number of the owner's file, which he changes when he likes.
//
// Run: node tools/swg/tests/skyList.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanSystem, compileSystem, localHour, makeSkyState, skyAt } from '../../../src/sky/system/system.js';
import { BELT_STRIDE, beltNumbersInto } from '../../../src/sky/system/beltSky.ts';
import { draftSystem } from '../../../src/sky/system/drafts.js';
import { dayAt, placeDirection } from '../../../src/sky/system/places.js';
import * as L from '../../../src/sky/look/skyList.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const model = (sys: Any, world?: string): Any => compileSystem(sys, () => null, () => false, world ? { world, placeExists: () => true } : {});
const state = (M: Any): Any => makeSkyState(M);

// ---------------------------------------------------------------- a made-up system
const made = (more: Any[] = [], hide: string[] = []): Any =>
  cleanSystem({
    version: 2, id: 'made', name: 'A made system', hide,
    bodies: [
      { id: 'star', kind: 'star', name: 'The star', places: ['aland:sun'] },
      ...more,
      { id: 'home', kind: 'planet', name: 'Home', parent: 'star', period: 400, radius: 1, spinHours: 24, axialTilt: 12 },
      { id: 'near', kind: 'moon', name: 'Near', parent: 'home', places: ['aland:moon'], period: 9, radius: 0.003, start: 40, tilt: 4 },
      { id: 'belt', kind: 'belt', name: 'The belt', parent: 'star', period: 800, radius: 1.6, drawn: true },
      { id: 'far', kind: 'planet', name: 'Far', parent: 'star', period: 900, radius: 1.8, start: 100, size: 0.5 },
      { id: 'flock', kind: 'group', name: 'Flock', parent: 'home', period: 5, radius: 0.004, members: [{ name: 'One', along: 0 }, { name: 'Two', along: 5 }] },
      { id: 'dust', kind: 'group', name: 'Dust', parent: 'home', period: 6, radius: 0.005, drawn: false, members: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] },
      { id: 'dim', kind: 'moon', name: 'Dim', parent: 'home', period: 20, radius: 0.006, drawn: false },
      { id: 'twin', kind: 'moon', name: 'Twin', parent: 'home', places: ['aland:moon'], period: 21, radius: 0.007 },
    ],
    grounds: [{ world: 'aland', body: 'home', lat: 25, lon: 10, dayHours: 4, season: 0 }],
  });
const PLACES = [
  { id: 'aland:ground', kind: 'ground', stand: true },
  { id: 'aland:sun', kind: 'sun', shortLabel: 'sun' },
  { id: 'aland:moon', kind: 'moon', shortLabel: 'moon' },
  { id: 'aland:moon2', kind: 'moon2', shortLabel: 'second moon' },
  { id: 'aland:celestial:cels_x', kind: 'celestial', shortLabel: 'cels_x' },
  { id: 'aland:mine', kind: 'celestial', shortLabel: 'mine', invented: true },
  { id: 'aland:lost', kind: 'celestial', unplaced: true },
];
const HELD = [{ id: 'a', world: 'aland', name: 'The station' }];

console.log('\n== the rows');
{
  const M = model(made([], ['aland:moon2']), 'aland');
  const rows = L.rowsFor({ model: M, system: 'made', places: PLACES as Any, held: HELD });
  const of = (s: string): string => rows.filter((r) => r.section === s).map((r) => r.name).join();
  ok(of('sky') === 'The star,Near,Far,One,Two,The belt', `the drawn bodies in the system's own order, a group's members each, the belt after them, not the world you stand on (${of('sky')})`);
  ok(of('held') === 'The station' && of('swg') === 'cels_x' && of('added') === 'mine', 'what is held still, the place of SWG\'s no body takes, and the owner\'s own, each under its own head');
  ok(of('off') === 'Dust,Dim,Twin,Second moon', `what is hidden or not drawn: a group whole, a body, one whose place another body takes, a hidden place (${of('off')})`);
  const why = Object.fromEntries(rows.filter((r) => r.section === 'off').map((r) => [r.name, r.why]));
  ok(why.Dust === 'notDrawn' && why.Dim === 'notDrawn' && why.Twin === 'taken' && why['Second moon'] === 'hidden', 'each with the reason it is not in the sky');
  ok(new Set(rows.map((r) => r.id)).size === rows.length, 'no two rows of one id');
  ok(!rows.some((r) => r.place === 'aland:lost' || r.id === 'aland:ground'), 'a place no pack holds and the world\'s own page are no bodies of the sky');
  const bare = L.rowsFor({ model: null, places: PLACES as Any, held: HELD });
  ok(bare.filter((r) => r.section === 'sky').map((r) => r.name).join() === 'Sun,Moon,Second moon,cels_x', 'under SWG\'s rule its own places are the sky, their short words as names and a name of its files as it is');
  const zone = L.rowsFor({ model: null, places: [{ id: 'space_x:planet_a', kind: 'body', shortLabel: 'a' }] });
  ok(zone.length === 1 && zone[0].section === 'sky' && zone[0].id === 'space_x:planet_a', 'a space zone\'s bodies are rows the same way');
}

console.log('\n== one id for one body');
{
  const M = model(made(), 'aland');
  const ids = (m: Any): Record<string, string> => Object.fromEntries(L.rowsFor({ model: m, system: 'made' }).map((r) => [r.name, r.id]));
  const a = ids(M);
  ok(a.Near === 'aland:moon' && a.Far === 'system:made:far' && a.One === 'system:made:flock#1' && a.Two === 'system:made:flock#2' && a['The belt'] === 'system:made:belt', 'SWG\'s place where it has one, else the body, a group\'s members counted within it');
  const b = ids(model(made([{ id: 'new1', kind: 'planet', name: 'New', parent: 'star', period: 100, radius: 0.5 }]), 'aland'));
  ok(Object.entries(a).every(([k, v]) => b[k] === v), 'a body added before the others moves none of them');
  const M2 = model(made([{ id: 'new1', kind: 'planet', name: 'New', parent: 'star', period: 100, radius: 0.5 }]), 'aland');
  const name = (id: string): string | null => { const f = L.findBody(M2, 'made', id); return f ? M2.items[f.j]?.name ?? M2.sys.bodies[f.i].name : null; };
  ok(Object.entries(b).filter(([k]) => k !== 'Dust').every(([k, v]) => name(v) === k), 'and every id finds its body again in the new model');
  ok(L.findBody(M2, 'made', 'system:made:near')?.j === M2.itemOf.get('aland:moon'), 'a body is found by its own id too, whatever place it stands in');
  ok(L.findBody(M2, 'made', 'system:made:gone') === null && L.findBody(M2, 'other', 'system:made:far') === null && L.findBody(M2, 'made', 'system:made:home') === null && L.findBody(M2, 'made', 'system:made:flock#3') === null, 'a body that is gone, another system\'s, the world itself and a member too many are none');
  const pair = model(cleanSystem({ version: 2, id: 'p', name: 'p', bodies: [{ id: 'twins', kind: 'pair', name: 'Twins', members: [{ name: 'I' }, { name: 'II' }] }, { id: 'w', kind: 'planet', name: 'W', parent: 'twins' }], grounds: [{ world: 'bland', body: 'w', lat: 0, lon: 0, dayHours: 4, season: 0 }] }), 'bland');
  ok(L.rowsFor({ model: pair, system: 'p' }).map((r) => `${r.name}=${r.id}`).join() === 'I=system:p:twins#1,II=system:p:twins#2', 'two suns of one body are 1 and 2');
}

{
  // a pick is put back by its body: the id the body goes by now, whatever place it was given or lost
  const M = model(made(), 'aland');
  const of = (id: string): string => { const f = L.findBody(M, 'made', id)!; return L.rowKey(M, 'made', f.i, f.j); };
  ok(of('system:made:near') === 'aland:moon' && of('system:made:far') === 'system:made:far' && of('system:made:twin') === 'system:made:twin' && of('system:made:dust#2') === 'system:made:dust' && of('system:made:belt') === 'system:made:belt', 'a body found by its own id goes by its place where it holds one, by itself where another body took it, a group not drawn by the whole');
  const bare = model(made([{ id: 'none', kind: 'group', name: 'None yet', parent: 'home', members: [] }]), 'aland');
  const row = L.rowsFor({ model: bare, system: 'made' }).find((r) => r.name === 'None yet')!;
  ok(row?.section === 'off' && row.why === 'empty' && row.j === -1 && L.findBody(bare, 'made', row.id)?.i === row.i, 'a new group with no moon in it yet is a row, to be picked and filled');
}

// ---- the page's own code, cut out of `viewer/app.js` as it stands and run on stand-ins
const APP = readFileSync(new URL('../../../viewer/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (head: string): string => {
  const a = APP.indexOf('\n' + head) + 1;
  assert.ok(a > 0 && APP.indexOf('\n' + head, a) < 0, `the page has one ${head}`);
  return head.startsWith('const') || head.startsWith('let') ? APP.slice(a, APP.indexOf('\n', a) + 1) : APP.slice(a, APP.indexOf('\n}\n', a) + 3);
};
{
  // the plain view's bodies and the game drawing's: the same id for each body no place of SWG's stands for
  const { skyMotionFor } = (await import('../../../src/sky/system/skyMotion.ts')) as Any;
  const sys = made([{ id: 'new1', kind: 'planet', name: 'New', parent: 'star', period: 100, radius: 0.5 }]);
  sys.bodies.find((b: Any) => b.id === 'far').look = 'made';
  const M = model(sys, 'aland');
  const mo = skyMotionFor({ made: sys }, 'aland', 'aland', { sun: { size: 0.55 }, moon: { size: 0.8 }, supplementalMoon: { size: 0.4 }, celestials: [{ size: 0.8, image: { file: 'sky/cels_x.png' } }] });
  const page = { places: PLACES.map((p) => ({ ...p, zone: 'aland', invented: !!(p as Any).invented })), uses: {}, looks: { made: { generated: {} } } };
  const makers = new Function('bodyKey', 'rowKey', 'memberOf', 'state', 'skyModel', 'gameLook', 'wornLookId', 'bodyPlaceholder', 'gamePresetLookId',
    `${cut('const systemKey = ')}${cut('function chosenLook(')}${cut('function gameLookOf(')}${cut('function momentPlace(')}${cut('function bodyPlace(')}${cut('function systemPlaces(')}${cut('function gamePlacesOf(')}return { systemPlaces, gamePlacesOf };`,
  )(L.bodyKey, L.rowKey, L.memberOf, page, () => ({ model: M, id: 'made', sys }), { motionFor: () => mo }, (id: string) => id, () => 'ph:moon', () => null) as Any;
  const plainOf = makers.systemPlaces('aland') as Any[];
  const gameOf = makers.gamePlacesOf({ zone: 'aland' }, new Set()) as Any[];
  const plain = plainOf.map((p) => p.id);
  const game = gameOf.map((p) => p.id);
  const own = (ids: string[]): string => ids.filter((x) => L.isBodyKey(x)).sort().join();
  ok(own(plain) === own(game) && own(plain) === 'system:made:far,system:made:flock#1,system:made:flock#2,system:made:new1', `the plain view and the game's drawing name each body alike (${own(game)})`);
  const lookIn = (list: Any[]): string | null => list.find((p) => p.id === 'system:made:far').lookId;
  ok(lookIn(plainOf) === 'made' && lookIn(gameOf) === 'made', 'and give it the look the system names');
  const rows = new Set(L.rowsFor({ model: M, system: 'made', places: page.places as Any }).map((r) => r.id));
  ok([...plain, ...game].every((id: string) => rows.has(id)) && !game.includes('aland:mine'), 'and each is a row of the list; a place of the owner\'s own, which the game does not know, is not drawn as the game does');
  const less = (makers.gamePlacesOf({ zone: 'aland' }, new Set(['aland:celestial:cels_x'])) as Any[]).map((p) => p.id);
  const off = L.rowsFor({ model: M, system: 'made', places: page.places as Any, away: new Set(['aland:celestial:cels_x']) }).find((r) => r.id === 'aland:celestial:cels_x');
  ok(game.filter((id) => !less.includes(id)).join() === 'aland:celestial:cels_x' && less.length === game.length - 1 && off?.section === 'off' && off.why === 'swgAway', 'one of SWG\'s own put away by the switch is drawn no more, and stands in the list with its reason');
}
{
  // 5. a pick is a pick: the page's own code on a page that notes every write
  const sys = made();
  const M = model(sys, 'aland');
  const at = { model: M, id: 'made', sys: M.sys, v2: true, world: 'aland' };
  const wrote = new Set<string>();
  const kept: Any = { mode: 'place', tab: 'look', placeId: 'aland:moon', skyWorld: 'aland', skySpace: false, hours: 3.5, day: 7, realT: 12345, live: true, preview: null, looks: {}, uses: {}, placesById: new Map(PLACES.map((p) => [p.id, { ...p, zone: 'aland' }])), frames: 10, readyAt: 0 };
  const page = new Proxy(kept, { set: (o, k, v) => { wrote.add(String(k)); o[k] = v; return true; } });
  const did: string[] = [];
  const did1 = (n: string) => (): void => { did.push(n); };
  const run = new Function('state', 'placeView', 'skyModel', 'L', 'heldOfZone', 'wornLook', 'updatePlaceBar', 'showTab', 'renderBodyPages', 'renderInspector', 'markLibrary', 'markPlaces', 'openBodies', `
    const { bodyKey, isHeldKey, findBody, rowKey, memberOf } = L, wornLookId = () => null, bodyPlaceholder = () => null, heldPlace = () => null;
    ${cut('const isZone = ')}${cut('const systemKey = ')}${cut('function momentPlace(')}${cut('function bodyPlace(')}${cut('function placeNow(')}${cut('function bodyAt(')}${cut("let openedByPick = ")}${cut('function setPick(')}${cut('function pickInSky(')}
    return pickInSky;`)(page, { selected: null }, () => at, L, () => [], () => null, did1('bar'), did1('tab'), did1('page'), did1('look'), did1('library'), did1('places'), new Set()) as (id: string) => void;
  for (const id of L.rowsFor({ model: M, system: 'made', places: PLACES as Any }).map((r) => r.id)) {
    run(id);
    assert.equal(kept.placeId, id, `${id} is picked`);
  }
  ok(kept.hours === 3.5 && kept.day === 7 && kept.realT === 12345 && kept.live === true && kept.preview === null, 'every row of the list picked in turn, and the hour, the day, the date and the preview stand where they stood');
  ok([...wrote].every((k) => ['dropper', 'placeId', 'pickBody', 'currentId', 'sysId', 'sysSel', 'readyAt'].includes(k)), `a pick writes the pick and nothing else of the page (${[...wrote].join(', ')})`);
  kept.placeId = 'aland:moon';
  run('system:made:gone');
  ok(kept.placeId === 'aland:moon', 'a body that is gone is no pick');
  // a sky entered, a body turned to: no hour either. "When it is up", the slider, Play, the date and Now are what move the clock
  const clock = /state\.(hours|day|realT|live)\s*(=[^=]|\+=|-=|\+\+|--)/;
  for (const f of ['async function selectPlace(', 'function pickInSky(', 'function setPick(', 'function keepPick(', 'function turnToPick(', 'function stepPick(']) assert.ok(!clock.test(cut(f)), `${f} moves no clock`);
  ok(clock.test(cut('function goWhenUp(')) && cut('async function selectPlace(').includes("if (!rebuild && state.mode === 'place' && placeView.active && placeView.zone === p.zone) {\n    pickInSky(p.id);"), 'a body of the sky on show is only picked, a sky is entered at the hour it is; "When it is up" alone moves the clock for a body');
}

{
  // 6. a look given to a body, and a body put in the sky: the page's own code on made-up choices
  const sys = made([], ['aland:moon']);
  const body = (id: string): Any => sys.bodies.find((b: Any) => b.id === id);
  body('near').places.push('bland:moon');
  body('near').look = 'one';
  const kept: Any = { mode: 'look', looks: { one: { generated: {} }, two: { generated: {} }, three: { generated: {} }, photo: {} }, uses: { 'aland:moon': 'two' }, placesById: new Map(PLACES.map((p) => [p.id, { ...p, zone: 'aland' }])), starSystems: {} };
  kept.placesById.set('bland:moon', { id: 'bland:moon', zone: 'bland' });
  kept.saved = { uses: { ...kept.uses }, starSystems: { made: { system: JSON.parse(JSON.stringify(sys)) } } };
  const c = (): Any => ({ model: model(sys, 'aland'), id: 'made', sys });
  const page = new Function('state', 'L', 'skyModel', 'starOf', 'editableStar', 'draftSystem', 'setDirty', 'systemEdited', 'refreshSkyIfNeeded', 'wornLookId', `
    const { bodyKey, findBody, memberOf } = L;
    ${['const systemKey = ', 'function bodyAt(', 'function chosenLook(', 'function gameLookOf(', 'const placeHeld = ', 'function twoLooks(', 'const ownIn = ', 'const savedBody = ', 'function givenLook(', 'function placesWearing(', 'function wearLook(', 'function setDrawn('].map(cut).join('')}
    return { bodyAt, twoLooks, givenLook, wearLook, setDrawn, gameLookOf, placeHeld };`)(kept, L, c, () => sys, () => sys, () => null, () => {}, () => {}, () => {}, (id: string) => id) as Any;
  const near = { id: 'aland:moon', zone: 'aland' };
  const looks = (): string => `${page.givenLook(near)},${page.gameLookOf(page.placeHeld(page.bodyAt(near)), body('near').look)}`;
  sys.hide.length = 0;
  ok(looks() === 'two,one' && page.twoLooks(page.bodyAt(near))?.here === 'two', 'a place and its body given different looks, as an older page could: this page and the game draw another, and it is told');
  page.wearLook(near, 'three');
  ok(looks() === 'three,three' && page.twoLooks(page.bodyAt(near)) === null && kept.uses['bland:moon'] === 'three', "a look chosen is the body's and its places' in every sky, so both draw it");
  page.wearLook({ id: 'system:made:twin', zone: 'aland', systemBody: true }, 'photo');
  ok(body('twin').look === 'photo' && looks() === 'three,three', "a body whose place another took is given its own look and leaves the other's");
  page.wearLook(near, 'two', page.bodyAt(near), true);
  ok(looks() === 'two,one' && !('bland:moon' in kept.uses), 'and back as it was saved, each of them as it was');
  sys.hide.push('aland:moon');
  page.setDrawn('made', body('near'), 'aland:moon', true);
  ok(sys.hide.length === 0 && body('near').drawn === true, 'a body put in the sky brings the place it stands in back with it');
  page.setDrawn('made', body('near'), 'aland:moon', false);
  ok(sys.hide.length === 0 && body('near').drawn === false, 'and out of it hides no place of SWG\'s');
  // the moons a new group is given
  const moonName = new Function(`${cut('function moonName(')}return moonName;`)() as (g: Any) => string;
  const group: Any = { id: 'g', kind: 'group', name: 'New group', parent: 'home', period: 5, radius: 0.004, members: [] };
  for (const along of [-3, 3]) group.members.push({ name: moonName(group), places: [], look: null, along, across: 0, size: 4 });
  const back = (cleanSystem(JSON.parse(JSON.stringify(made([group])))) as Any).bodies.find((b: Any) => b.id === 'g').members;
  ok(back.map((m: Any) => m.name).join() === 'New group, moon 1,New group, moon 2' && (cut('function addBody(').match(/moonName\(b\)/g) ?? []).length === 1 && cut('function bodyRows(').includes('name: moonName(t)'), 'a new group\'s moons have names, which the reader of the file keeps them by');
  group.members.shift();
  ok(moonName(group) === 'New group, moon 1', 'and one more takes the first number free');
}

/** A fine walk: the first moment from `T` at which the height of item `j` has the other sign, by `n` steps of `span` days. */
const walked = (M: Any, j: number, T: number, span: number, n: number): number | null => {
  const st = state(M);
  skyAt(M, T, st);
  const up = st.dir[3 * j + 1] > 0;
  for (let k = 1; k <= n; k++) {
    skyAt(M, T + (span * k) / n, st);
    if (st.dir[3 * j + 1] > 0 !== up) return T + (span * k) / n;
  }
  return null;
};

console.log('\n== over the horizon and under it');
{
  const M = model(made(), 'aland');
  const n = 4000;
  for (const T of [0.013, 361.37]) {
    const c = L.crossings(M, L.listState(M), T);
    let worst = 0;
    let missed = 0;
    M.items.forEach((it: Any, j: number) => {
      if (M.sys.bodies[it.body].kind === 'belt') return;
      const w = walked(M, j, T, M.dayDays, n);
      if ((w === null) !== (c[j].at === null || c[j].at! > T + M.dayDays)) missed++;
      else if (w !== null) worst = Math.max(worst, Math.abs(c[j].at! - w));
    });
    ok(missed === 0 && worst <= M.dayDays / n + 2e-6, `each crossing within a step of a walk of ${n} steps over the world's day (at ${T}: ${(worst * 86400).toFixed(2)} s at most)`);
    const st = state(M);
    M.items.forEach((it: Any, j: number) => {
      if (c[j].at === null || M.sys.bodies[it.body].kind === 'belt') return;
      skyAt(M, c[j].at! + 0.0002, st);
      assert.ok(st.dir[3 * j + 1] > 0 !== c[j].up, `${it.name}: a rise is a rise`);
    });
  }
  ok(true, 'and just after it the body is on the other side: a rise is a rise, a set a set');
  // a locked ground world: what it goes round stands still in its sky
  const lock = model(cleanSystem({ version: 2, id: 'l', name: 'l', bodies: [{ id: 's', kind: 'star', name: 'S' }, { id: 'g', kind: 'giant', name: 'G', parent: 's', period: 3000, radius: 4 }, { id: 'm', kind: 'moon', name: 'M', parent: 'g', locked: true, radius: 0.01, period: 3 }], grounds: [{ world: 'cland', body: 'm', lat: 10, lon: 20, dayHours: 4, season: 0 }] }), 'cland');
  const c = L.crossings(lock, L.listState(lock), 3.2);
  const g = lock.items.findIndex((it: Any) => it.name === 'G');
  ok(c[g].at === null && c[g].up && c[lock.items.findIndex((it: Any) => it.name === 'S')].at !== null, 'a giant its moon is locked to never crosses, its sun does');
}
{
  const file = JSON.parse(readFileSync(new URL('../../../public/sky/bodies.json', import.meta.url), 'utf8'));
  let skies = 0;
  let bodies = 0;
  let worst = 0;
  for (const [id, raw] of Object.entries(file.systems as Record<string, Any>)) {
    const sys = cleanSystem(raw) as Any;
    if (!sys || sys.version !== 2) continue;
    for (const gr of sys.grounds) {
      const M = model(sys, gr.world);
      const rows = L.rowsFor({ model: M, system: id });
      const drawn = M.items.filter((_: Any, j: number) => M.itemDrawn[j]).length + sys.bodies.filter((b: Any) => b.kind === 'belt' && b.drawn !== false).length;
      assert.equal(rows.filter((r) => r.section === 'sky').length, drawn, `${gr.world}: every drawn body is a row`);
      assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, `${gr.world}: one id a row`);
      for (const r of rows) assert.deepEqual(L.findBody(M, id, r.id), { i: r.i, j: r.j }, `${gr.world}: ${r.id} finds its body`);
      const T = 361.4;
      const c = L.crossings(M, L.listState(M), T);
      for (const r of rows) {
        if (r.belt || r.j < 0) continue;
        const w = walked(M, r.j, T, M.dayDays, 960);
        if (w === null) continue;
        assert.ok(c[r.j].at !== null, `${gr.world}: ${r.name} crosses`);
        worst = Math.max(worst, Math.abs(c[r.j].at! - w) / (M.dayDays / 960));
        bodies++;
      }
      skies++;
    }
  }
  ok(skies > 0 && worst <= 1.01, `on every ground sky of the game's file each row finds its body and its crossing is the walk's (${skies} skies, ${bodies} crossings)`);
}
{
  // SWG's own rule, by the hour: its sun slot from 06:00 to 22:48
  const sun = { id: 'aland:sun', kind: 'sun', swg: {}, space: false } as Any;
  const up = (h: number): boolean => (placeDirection as Any)(sun, {}, dayAt(h)).shown;
  const down = L.ruleCrossing(up, 1);
  const set = L.ruleCrossing(up, 12);
  ok(!down.up && Math.abs(down.at! - 6) < 0.15 && set.up && Math.abs(set.at! - 22.8) < 0.15, `under SWG's rule its sun comes at 06:00 and goes at 22:48 (${down.at!.toFixed(2)}, ${set.at!.toFixed(2)})`);
  ok(L.ruleCrossing(() => true, 3).at === null, 'and what it never moves never crosses');
  ok(L.ruleBest(up, (h) => (placeDirection as Any)(sun, {}, dayAt(h)).dir.y * 90, () => false, true) === 14.5 || Math.abs(L.ruleBest(up, (h) => (placeDirection as Any)(sun, {}, dayAt(h)).dir.y * 90, () => false, true)! - 14.4) <= 0.25, 'its best hour is where it stands highest');
}

console.log('\n== the best time to see one');
{
  const M = model(made(), 'aland');
  const T = 361.37;
  const st = L.listState(M);
  const look = state(M);
  const j = (n: string): number => M.items.findIndex((it: Any) => it.name === n);
  const sun = L.bestTime(M, st, j('The star'), T)!;
  ok(Math.abs(sun.hour - 12) <= 0.5 && !sun.dark, `the sun's is its noon (${sun.hour})`);
  let dark = 0;
  for (const n of ['Near', 'Far', 'One']) {
    const b = L.bestTime(M, st, j(n), T)!;
    skyAt(M, b.T, look);
    assert.ok(b.T >= T - 1e-9 && b.T < T + 40 * M.dayDays && Math.abs(localHour(M, b.T) - b.hour) < 1e-6, `${n}: a quarter hour of the world's own, ahead of now`);
    assert.ok(look.dir[3 * j(n) + 1] > 0 && Math.abs((Math.asin(look.dir[3 * j(n) + 1]) * 180) / Math.PI - b.height) < 1e-6, `${n}: up then, at the height it says`);
    if (b.dark) {
      dark++;
      assert.ok(look.day.sun.y < -0.2, `${n}: the sun well down`);
      // no other dark quarter of that day has it higher
      for (let q = 0; q < 96; q++) {
        skyAt(M, T + (q / 96) * M.dayDays, look);
        const s = look.dir[3 * j(n) + 1];
        if (look.day.sun.y < -0.22 && s > 0 && b.T < T + M.dayDays) assert.ok((Math.asin(s) * 180) / Math.PI <= b.height + 4, `${n}: the highest of the dark hours`);
      }
    }
  }
  ok(dark > 0, 'a moon and a planet at their highest in the dark, on a quarter hour of the world\'s own ahead of now');
}
{
  const M = model(draftSystem('karthakk') as Any, 'lok');
  const i = M.sys.bodies.findIndex((b: Any) => b.kind === 'belt');
  const j = M.items.findIndex((it: Any) => it.body === i);
  const st = L.listState(M);
  const b = L.bestTime(M, st, j, 361.4)!;
  skyAt(M, b.T, st as Any);
  const sun = (st as Any).day.sun;
  const lit = M.items.filter((it: Any, k: number) => M.itemDrawn[k] && !it.star && M.itemSize[k] >= 1 && k !== j && st.dir[3 * k + 1] > -Math.sin((M.itemSize[k] * Math.PI) / 360)).map((it: Any) => it.name);
  ok(b.dark && !b.moon && sun.y < -0.2 && lit.length === 0 && b.T >= 361.4 - 1e-9 && b.T < 361.4 + L.MOONLESS_DAYS * M.dayDays && b.height > 10, `the Spine of Lok is best in the dark with no part of a moon up (${b.hour}, ${(b.T - 361.4).toFixed(1)} days on, ${b.height.toFixed(0)}° up)`);
  const s = L.beltStretch(M, st, i);
  const n = L.beltNormal(M, st, i);
  ok(s.stand === 'inside' && Math.abs(s.x * n.x + s.y * n.y + s.z * n.z) < 1e-9 && s.x * sun.x + s.y * sun.y + s.z * sun.z < -0.8, 'its nearest stretch lies in its own plane and away from the sun it goes round');
  const far = cleanSystem({ version: 2, id: 'o', name: 'o', bodies: [{ id: 's', kind: 'star', name: 'S' }, { id: 'w', kind: 'planet', name: 'W', parent: 's', radius: 3 }, { id: 'b', kind: 'belt', name: 'B', parent: 's', radius: 1 }], grounds: [{ world: 'dland', body: 'w', lat: 0, lon: 0, dayHours: 4, season: 0 }] }) as Any;
  const O = model(far, 'dland');
  const os = L.listState(O);
  skyAt(O, 10.3, os as Any);
  const o = L.beltStretch(O, os, 2);
  const num = new Float64Array(BELT_STRIDE);
  beltNumbersInto(O, os as Any, 2, num, 0);
  // the ring's own points, by two units square to its normal: none of them stands higher, and the stretch is one of them
  const [nx, ny, nz, cx, cy, cz, away, r] = num;
  const l = Math.hypot(nz, nx) || 1;
  const [ux, uz] = [nz / l, -nx / l];
  const [vx, vy, vz] = [ny * uz, nz * ux - nx * uz, -ny * ux];
  let top = -1;
  let by = 0;
  for (let a = 0; a < 720; a++) {
    const [ca, sa] = [Math.cos((a * Math.PI) / 360), Math.sin((a * Math.PI) / 360)];
    const p = [cx * away + r * (ca * ux + sa * vx), cy * away + r * sa * vy, cz * away + r * (ca * uz + sa * vz)];
    const m = Math.hypot(...p);
    top = Math.max(top, p[1] / m);
    by = Math.max(by, (p[0] * o.x + p[1] * o.y + p[2] * o.z) / m);
  }
  ok(o.stand === 'outside' && o.y >= top - 1e-6 && by > 1 - 1e-4, `from outside a ring it is the point of it that stands highest (${((Math.asin(o.y) * 180) / Math.PI).toFixed(1)}°)`);
  const evening = L.bestTime(O, os, O.items.findIndex((it: Any) => it.body === 2), 10.3)!;
  ok(evening.dark && evening.height > 0, `which is up in the dark after dusk or before dawn (${evening.hour})`);
  // one judgement of how a world stands to a belt, by the two orbits and the belt's own width
  const lok = M.sys.bodies[M.worldI].radius;
  const stands = (radius: number, width?: number): string => {
    const sys = JSON.parse(JSON.stringify(draftSystem('karthakk')));
    Object.assign(sys.bodies.find((x: Any) => x.kind === 'belt'), { radius, ...(width ? { width } : {}) });
    const N = model(cleanSystem(sys), 'lok');
    const at = L.listState(N);
    skyAt(N, 361.4, at as Any);
    const told = L.beltStretch(N, at, N.sys.bodies.findIndex((x: Any) => x.kind === 'belt')).stand;
    assert.equal(told, L.beltStand(lok, radius, width), `a belt at ${radius} is judged by one rule`);
    return told;
  };
  ok([stands(lok * 1.04), stands(lok * 0.99), stands(lok * 0.8), stands(lok * 2), stands(lok * 1.04, 0.02)].join() === 'inside,inside,outside,within,within', 'inside its dust, outside the ring, within it, and out of a narrow belt\'s dust that a wide one\'s would hold');
}

console.log('\n== where a new body starts');
{
  let least = 180;
  let low = 90;
  for (let h = 0; h < 12; h++) {
    const sys = made([{ id: 'new1', kind: 'moon', name: 'New moon', parent: 'home', period: 20, radius: 0.004, size: 4 }]);
    const b = sys.bodies.find((x: Any) => x.id === 'new1');
    const at = (start: number): Any => { b.start = start; return model(sys, 'aland'); };
    const T = 361 + h / 24;
    const M = at(L.clearStart(at, 'new1', T));
    const st = L.listState(M);
    skyAt(M, T, st as Any);
    const j = M.items.findIndex((it: Any) => it.name === 'New moon');
    low = Math.min(low, L.heightOf(M, st, j));
    for (let k = 0; k < M.items.length; k++) {
      if (k === j || !M.itemDrawn[k] || M.sys.bodies[M.items[k].body].kind === 'belt') continue;
      const dot = st.dir[3 * j] * st.dir[3 * k] + st.dir[3 * j + 1] * st.dir[3 * k + 1] + st.dir[3 * j + 2] * st.dir[3 * k + 2];
      least = Math.min(least, (Math.acos(dot) * 180) / Math.PI - M.itemSize[k] / 2);
    }
  }
  ok(low >= 10 && least > 5, `a moon added at any hour of the day is over the horizon at once and behind no other body (lowest ${low.toFixed(0)}° up, nearest ${least.toFixed(0)}° from another's edge)`);
}

console.log('\n== the words');
{
  ok(L.waitWords(19 / 1440) === 'in 19 min' && L.waitWords(104 / 1440) === 'in 1 h 44 min' && L.waitWords(2 / 24) === 'in 2 h' && L.waitWords(19 / 1440, true) === 'in 19 minutes' && L.waitWords(61 / 1440, true) === 'in 1 hour 1 minute' && L.waitWords(5) === 'in 5 days', 'a wait is real time in plain words');
  ok(L.heightChip(true, 64.2, true, false) === 'Up 64°' && L.heightChip(false, -23.8, true, false) === 'Below 24°' && L.heightChip(true, 30, false, true) === 'Still 30°' && L.heightChip(false, -4, false, false) === 'Never up', 'and a height is a chip');
}

console.log(`\nskyList: ${checks} checks passed`);
