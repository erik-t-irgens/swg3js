// The datapad: what every line and button of it says (`src/own/pad.ts`), the window that lays them out (`src/ui/datapadUi.ts`), the ring
// a held key brings up (`src/ui/rideWheel.ts`), the numbers' sliders, and, read as text because `main.ts` cannot be run in node, that
// the game hands each of them what it should.
//
// Everything here is made up. Run: node tools/swg/tests/ownPad.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyOwn, newRecord, type OwnKind, type OwnRecord, type OwnState } from '../../../src/own/record.ts';
import { KEPT_DIALS } from '../../../src/own/ownDials.ts';
import { KEPT_TUNE } from '../../../src/own/ownTune.ts';
import { padModel, wayWords, type PadModel, type PadWorld } from '../../../src/own/pad.ts';
import type { CallSpot } from '../../../src/own/rules.ts';
import { RideWheel, pointedAt } from '../../../src/ui/rideWheel.ts';
import { StandInEvent, StandInPage, storage, type Element0 } from './standInPage.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const text = (rel: string): string => readFileSync(join(REPO, rel), 'utf8').replace(/\r\n/g, '\n');
const SPOT: CallSpot = { away: false, space: false, indoors: false, aboard: false, riding: false, rope: false, hanging: false, water: false };

let got = 0;
const keep = (rec: OwnRecord, kind: OwnKind, id: string, state?: OwnState): string => {
  const thing = `${id}-${++got}`;
  assert.equal(applyOwn(rec, { do: 'add', thing: { thing, kind, id, got }, state }), null);
  return thing;
};
const NAMES: Record<string, string> = { x34: 'X-34 Landspeeder', swoop: 'Swoop Bike', dewback: 'Dewback', xwing: 'X-wing' };
function worldOf(rec: OwnRecord, more: Partial<PadWorld> = {}): PadWorld {
  return {
    rec,
    world: 'tatooine',
    worldName: (k) => k.charAt(0).toUpperCase() + k.slice(1),
    me: { x: 0, z: 0 },
    spot: SPOT,
    about: (t) => (NAMES[t.id] ? { name: NAMES[t.id], kind: t.kind === 'ship' ? 'ship' : t.id === 'dewback' ? 'animal' : 'ride', line: t.kind === 'ship' ? 'A ship' : 'A speeder', facts: t.kind === 'ship' ? [['Guns', '2 × Laser']] : [], fits: t.kind === 'ship' } : null),
    out: () => null,
    houses: [],
    deed: (id) => (id === 'small' ? { name: 'Small House', line: '16 by 16 m', why: '' } : null),
    mend: () => null,
    job: null,
    calling: '',
    beside: null,
    tools: true,
    key: 'B',
    toolsKey: 'F8',
    ...more,
  };
}
const all = (m: PadModel): string => JSON.stringify(m);
const buttons = (m: PadModel): string => m.picked!.acts.map((a) => `${a.do}${a.main ? '!' : ''}${a.why ? '-' : ''}`).join(' ');

// ---------------------------------------------------------------- 1. the words
{
  ok(wayWords(-60, 0) === '60 m east' && wayWords(60, 0) === '60 m west' && wayWords(0, 2500) === '2.5 km north' && wayWords(-10, -10) === '14 m south-east', "a way is said as the map has it, where the game's x runs to the west");
  const rec = newRecord('c');
  const none = padModel(worldOf(rec), '');
  ok(none.groups.length === 0 && none.picked === null && /Nothing kept yet/.test(none.foot) && /F8/.test(none.foot), 'with nothing kept the window says how to keep something, and where the garage is');
  const lent = padModel(worldOf(rec, { tools: false }), '');
  ok(lent.groups.flatMap((g) => g.rows.map((r) => r.key)).join() === 'lend:ride,lend:ship' && buttons(lent) === 'lend!', 'without the tools, whose garage gives anything, a speeder and a ship are lent, so nobody is without');
  ok(padModel(worldOf(rec, { spot: { ...SPOT, space: true } }), '').groups.flatMap((g) => g.rows.map((r) => r.key)).join() === 'lend:ship', 'and in space a ship is, tools or not');
  const beside = padModel(worldOf(rec, { beside: { name: 'Swoop Bike', line: 'A speeder bike' } }), '');
  ok(beside.groups[0].title === 'Beside you' && buttons(beside) === 'keep!' && beside.picked!.acts[0].label === 'Keep in my datapad', 'what one stands beside is offered first, with one button');
}
{
  const rec = newRecord('c');
  const x = keep(rec, 'ride', 'x34', { wheel: 0, top: 208 });
  const s = keep(rec, 'ride', 'swoop', { wheel: 2, hp: 62, at: { world: 'naboo', p: [1, 2, 3], h: 0 } });
  const d = keep(rec, 'ride', 'dewback', { hp: 0 });
  const w = keep(rec, 'ship', 'xwing', { hp: 35, hurt: { armour: [0, 0], parts: { shield_0: 0, weapon_0: 0, engine: 0.5 } } });
  const gone = keep(rec, 'ride', 'from_elsewhere');
  const deed = keep(rec, 'deed', 'small');
  const far = keep(rec, 'deed', 'small', { house: 'local:7', at: { world: 'naboo', p: [1, 2, 3], h: 0 } });
  const here = keep(rec, 'deed', 'small', { house: 'local:8', at: { world: 'tatooine', p: [1, 2, 3], h: 0 } });
  const W = (more: Partial<PadWorld> = {}) => worldOf(rec, { houses: [{ id: 'local:8', name: 'Small House', x: 0, z: -210, shared: false }], ...more });
  const row = (m: PadModel, key: string) => m.groups.flatMap((g) => g.rows).find((r) => r.key === key)!;
  const m = padModel(W(), x);
  ok(m.groups.map((g) => g.title).join() === 'Rides and animals,Ships,Buildings and deeds', 'rides, ships, buildings and deeds stand in groups of their own');
  ok(row(m, x).where === 'Put away' && row(m, s).where === 'Left on Naboo' && row(m, d).where === 'Badly hurt' && row(m, w).where === 'Put away, 2 parts broken' && row(m, gone).where.includes('install'), 'each says where it is and how');
  ok(row(m, deed).where === 'A deed, not put down yet' && row(m, far).where === 'Standing on Naboo' && row(m, 'house:local:8').where === 'Standing, 210 m south' && !row(m, here), 'a house that stands here is one row, and not a second for the deed it was made with');
  ok(buttons(m) === 'call! fav drop' && m.picked!.facts.join('|') === 'Flat out,208 km/h' && m.picked!.whole === 1, 'a whole ride is called, and has nothing to repair');
  ok(m.ring!.map((r) => r?.name ?? '-').join() === 'X-34 Landspeeder,-,Swoop Bike,-,-,-' && m.ring![0]!.here && /Hold B/.test(m.foot), 'under a ride stand the six of the ring, and how they are called');
  const out = padModel(W({ out: (t) => (t === x ? { x: 60, z: 0, ridden: false } : null) }), x);
  ok(row(out, x).where === 'Parked, 60 m west' && buttons(out) === 'call! away map fav drop', 'one that is out can be put away and shown on the map');
  const rid = padModel(W({ out: (t) => (t === x ? { x: 0, z: 0, ridden: true } : null) }), x);
  ok(row(rid, x).where === "You're on it" && buttons(rid) === 'call!- fav drop', 'the one that is ridden cannot be called');
  const inside = padModel(W({ spot: { ...SPOT, indoors: true } }), x);
  ok(inside.picked!.acts[0].why === 'Not indoors: call it outside.', 'and where nothing can come, the button says why');
  // A wreck.
  applyOwn(rec, { do: 'state', thing: s, set: { hp: 0 }, clear: ['at'] });
  const near = (here: boolean) => () => ({ place: { kind: 'garage' as const, name: 'the garage', x: 300, z: 0 }, metres: here ? 10 : 300, here });
  ok(buttons(padModel(W({ mend: near(false) }), s)) === 'field! garage fav drop' && /300 m/.test(padModel(W({ mend: near(false) }), s).picked!.note), 'a wreck out in the desert can be got going once, and says where the garage is');
  ok(buttons(padModel(W({ mend: near(true) }), s)) === 'mend! field fav drop' && padModel(W({ mend: near(true) }), s).picked!.acts[0].label === 'Repair it', 'at a garage it is repaired, and nothing is asked for it');
  applyOwn(rec, { do: 'state', thing: s, set: { field: 1 } });
  ok(buttons(padModel(W({ mend: near(false) }), s)) === 'garage! fav drop', 'its one chance spent, the garage is what is left');
  ok(/another one/.test(padModel(W(), s).picked!.note), 'and a world with none says so');
  applyOwn(rec, { do: 'state', thing: s, set: { hp: 30, top: 100 } });
  const limping = padModel(W({ mend: near(false) }), s);
  ok(row(limping, s).where === 'Put away, limping' && limping.picked!.facts[0].join(' ') === `Flat out ${100 * KEPT_TUNE.limpSpeed} km/h` && /until a garage/.test(limping.picked!.note), 'one that limps is called, and says how fast it still goes');
  const afar = (x: number) => padModel(W({ mend: near(true), out: (t) => (t === s ? { x, z: 0, ridden: false } : null) }), s).picked!.acts.find((a) => a.do === 'mend')!.why;
  ok(afar(321) === 'It has to be here: call it first.' && !afar(20), 'at the garage with the ride left elsewhere, the button says to call it first');
  const was = KEPT_TUNE.garagePrice;
  KEPT_TUNE.garagePrice = 1200;
  ok(padModel(W({ mend: near(true) }), s).picked!.acts.some((a) => a.label === 'Repair it, 1,200 credits'), 'with a price on the dial the button names it');
  KEPT_TUNE.garagePrice = was;
  const work = padModel(W({ mend: near(true), job: { thing: s, how: 'garage', left: 3, seconds: 6, credits: 0 } }), s);
  ok(work.picked!.work!.share === 0.5 && work.picked!.acts.find((a) => a.do === 'call')!.why === "It's being repaired.", 'a repair under way shows how far it is, and it cannot be called meanwhile');
  // A ship.
  const ship = padModel(W({ mend: () => ({ place: { kind: 'starport', name: 'Port', x: 0, z: 0 }, metres: 20, here: true }) }), w);
  ok(buttons(ship) === 'call! mend fit fav drop' && ship.picked!.facts[0].join(': ') === 'Broken: shield, gun 1' && ship.ring === null && /never lost/.test(ship.foot), 'a ship with parts broken is called all the same, names them, and is repaired at a starport');
  // Deeds and houses.
  ok(buttons(padModel(W(), deed)) === 'build! fav drop' && buttons(padModel(W(), 'house:local:8')) === 'map! house' && /every character/.test(padModel(W(), 'house:local:8').picked!.note), 'a deed is put down, a house shown on the map, and one this PC keeps says it is everybody\'s here');
  ok(buttons(padModel(W(), gone)) === 'drop', 'one this install has not got can only be taken off');
  applyOwn(rec, { do: 'mark', thing: d, mark: 'fav', on: true });
  ok(padModel(W(), 'nobody').groups[0].rows[0].key === d && padModel(W(), 'nobody').picked!.key === d, 'the starred stand first, and a pick that is gone gives way to the first');
  const everything = [x, s, d, w, gone, deed, far, 'house:local:8'].map((k) => all(padModel(W({ mend: near(false) }), k))).join(' ');
  ok(!/\b(bought|buy|owned?)\b/i.test(everything) && !/undefined|NaN|\[object/.test(everything), 'nowhere does it say that anything was bought');
}

// ---------------------------------------------------------------- 2. the window
{
  const page = new StandInPage();
  page.install(storage());
  const frames: ((t: number) => void)[] = [];
  Object.assign(globalThis, { requestAnimationFrame: (fn: (t: number) => void) => frames.push(fn), cancelAnimationFrame: () => (frames.length = 0) });
  const { DatapadUi } = await import('../../../src/ui/datapadUi.ts');
  const rec = newRecord('c');
  const a = keep(rec, 'ride', 'x34', { wheel: 0 });
  const b = keep(rec, 'ride', 'swoop');
  const done: string[] = [];
  let drawn = 0;
  const ui = new DatapadUi(page.body as unknown as HTMLElement, {
    model: (pick) => padModel(worldOf(rec), pick),
    act: (what, key) => void done.push(`${what}:${key}`),
    ring: (at, key) => void applyOwn(rec, { do: 'wheel', thing: key, at }),
    light: () => (drawn++, false),
    still: () => false,
  });
  const root = ui.root as unknown as Element0;
  const press = (sel: string): void => {
    const el = root.querySelector(sel) as Element0;
    assert.ok(el, `there is a ${sel}`);
    el.dispatchEvent(new StandInEvent('click'));
  };
  ui.show();
  ok(ui.open && !root.classList.contains('hidden') && root.querySelectorAll('.pad-row').length === 2 && ui.pick === a, 'the window opens on the first thing kept');
  press(`[data-pick="${b}"]`);
  ok(ui.pick === b && (root.querySelector('.pad-title') as Element0).textContent.includes('Swoop Bike'), 'a row pressed is the one shown');
  press('[data-do="call"]');
  ok(done.join() === `call:${b}`, 'the big button hands its deed to the game');
  press('[data-do="drop"]');
  ok(done.length === 1 && /again/.test((root.querySelector('[data-do="drop"]') as Element0).textContent), 'taking one off the list is asked twice');
  press('[data-do="drop"]');
  ok(done[1] === `drop:${b}`, 'and done at the second press');
  press('[data-ring="0"]');
  ok(rec.state[b].wheel === 0 && !rec.state[a]?.wheel && /1\s*Swoop/.test((root.querySelector('[data-ring="0"]') as Element0).textContent), 'a number pressed puts it there');
  const list = root.querySelector('.pad-list') as Element0;
  const first = list.children[1];
  ui.refresh();
  ok(list.children[1] === first, 'asked again with nothing changed, nothing is written');
  for (const fn of frames.splice(0)) fn(16);
  ok(drawn > 0 && frames.length === 1, 'a frame draws the picked thing while the window is open');
  let shut = 0;
  ui.onClose = () => void shut++;
  press('.close');
  ok(!ui.open && shut === 1 && frames.length === 0, 'and no frame runs once it is shut');
}

// ---------------------------------------------------------------- 3. the ring and the dials
{
  ok(pointedAt(0, 0, 6) === -1 && pointedAt(20, 0, 6) === -1, 'in the middle the ring points at nothing');
  ok(pointedAt(0, -60, 6) === 0 && pointedAt(60, -30, 6) === 1 && pointedAt(0, 60, 6) === 3 && pointedAt(-60, -30, 6) === 5, 'the first is at the top and the rest go round with the clock');
  const page = new StandInPage();
  const w = new RideWheel(page.body as unknown as HTMLElement);
  const seat = (name: string, picture = '') => ({ name, says: '', picture, off: false });
  w.show([seat('One', 'data:1'), seat('Two <b>'), null, seat('Four'), null, null], 'B');
  const root = w.root as unknown as Element0;
  const asked = [w.lacking, w.lacking, w.lacking].sort().join();
  ok(w.open && w.at === -1 && root.querySelectorAll('.ride-seat').length === 6 && (root.querySelectorAll('.ride-seat')[1] as Element0).querySelector('b')!.textContent === 'Two <b>' && (asked === '1,1,3' || asked === '1,3,3'), 'it comes up with its six places, pointing at none, and asks in turn for the pictures it lacks');
  w.picture(1, 'data:2');
  w.picture(3, 'data:4');
  ok(w.lacking === -1 && (root.querySelectorAll('.ride-seat')[3] as Element0).querySelector('img')!.getAttribute('src') === 'data:4', 'and each is put in its place as it is made');
  w.move(0, -60);
  ok(w.at === 0 && root.querySelectorAll('.ride-seat.on').length === 1 && root.querySelectorAll('.ring-length.on').length === 1, 'the mouse moved up is the first, lit with its length of the ring');
  w.move(0, 60);
  ok(w.at === -1 && root.querySelectorAll('.ride-seat.on').length === 0, 'and moved back is none again');
  w.hide();
  ok(!w.open && root.classList.contains('hidden'), 'and it goes');
  const was = { ...KEPT_TUNE };
  let stuck = 0;
  for (const d of KEPT_DIALS.groups.flatMap((x) => x.dials)) {
    if (d.kind !== 'number') continue;
    for (const v of [d.min, d.max]) if (d.set(v).length || Math.abs(d.get() - v) > 1e-9) stuck++;
  }
  Object.assign(KEPT_TUNE, was);
  ok(stuck === 0 && KEPT_DIALS.groups.flatMap((x) => x.dials).length >= 18, 'every slider reaches both its ends');
}

// ---------------------------------------------------------------- 4. the game's half, as text
{
  const main = text('src/main.ts');
  const world = text('src/world/world.ts');
  ok(/if \(!v\.disposed\) \{\n\s*this\.onVehicleGone\(v\);/.test(world) && /this\.world\.onVehicleGone = \(v\) => this\.own\.gone\(v\);/.test(main), 'every vehicle that leaves the world, whichever way, is told of before anything of it is let go');
  ok(/const pad = input\.tapHold\('datapad', KEPT_TUNE\.hold, this\.mayHoldRide\(jumpBusy\)\);\n\s*if \(pad !== '' && !jumpBusy && !this\.editor\?\.on\)/.test(main) && !/pressedAction\('datapad'\)/.test(main), "the datapad's key is read in one place, for a tap and a hold, and is the editor's while that is on");
  const travel = main.slice(main.indexOf('  private async travel(planet: PlanetDef'), main.indexOf('   * Arrive in space without a ship carried up'));
  ok(travel.indexOf('this.own.noteAll();') > 0 && travel.indexOf('this.own.noteAll();') < travel.indexOf('this.arrive(planet, zoneId') && /crossing\.condition \?\? null, passenger, ownShip\)/.test(travel), 'before a world is left its places are written, and a kept ship is the same one on the other side');
  ok(/if \(now\) \{\n\s*this\.own\.noteAll\(\);\n\s*this\.own\.book\.flush\(\);\n\s*\}/.test(main), 'as the character is saved so is what it keeps');
  const leave = main.slice(main.indexOf('    this.world.leave();'));
  ok(leave.indexOf('this.own.leave();') > 0 && leave.indexOf('this.own.leave();') < 400, 'and the record is let go of only once the world has gone from under it');
  ok(/this\.own\.back\(v\);\n\s*this\.player\.mount\(v\);/.test(main) && /racing: \(v\) => !!this\.raceRun\?\.live && v === this\.runVehicle/.test(main), "a race's put-back is the same thing and no wreck");
  const shown = main.slice(main.indexOf('  private anyPanelOpen(): boolean {'), main.indexOf('  private jediKit()'));
  ok(/this\.datapad\.open/.test(shown) && /if \(this\.datapad\.open\) this\.datapad\.hide\(\);/.test(main) && /\['datapad', this\.datapad\]\] as const\) draggable\(/.test(main), 'the datapad is a window like the others: play stands still under it, it shuts with them, and it moves and sizes');
  ok(/this\.fitFor\(def, this\.own\.thingOf\(v\)\)/.test(main) && /saved: \(id\) => this\.savedFit\(id, this\.fitting\)/.test(main), "each kept ship has a fit of its own, and the garage's is not written over it");
  ok(/await Promise\.all\(\[this\.loadGarage\(\), this\.ownReady\]\);\n\s*const mine = this\.own\.shipToFly\(\);/.test(main), 'an arrival in space waits until it is known what ships there are');
  ok(/this\.takenAboard\(v\) \? /.test(main) && /if \(!p\.eva \|\| p\.mounted \|\| p\.aboard/.test(main), 'the ship that comes for somebody adrift takes them aboard, and nobody else');
  const unkept = main.slice(main.indexOf('  async spawnVehicle(def: VehicleDef'), main.indexOf('  private async standVehicle('));
  ok(!/own\./.test(unkept), 'the garage stands whatever is asked of it, and never asks the record');
}
console.log(`ownPad: ${checks} checks`);
