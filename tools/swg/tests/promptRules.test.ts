// The action bar's rules (src/ui/promptRules.ts): which few things the bottom of the screen offers in
// each place the player can stand. The long line these replace covered ten states and a jump's override
// on top of them, so every one of those is asked for here and checked to still offer the thing it used
// to say - the point of the test is that the short bar loses nothing you could press.
//
// It also pins the three rules that are ours: never more than the slots allow, never the same key twice
// with two different words, and never an allocation (the same array comes back filled).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/**
 * The bindings the game has, read out of the source as text (`input.test.ts` imports the file and drives
 * what it does). The names are what matter here - a binding renamed there and not here leaves the bar
 * with a cap it cannot resolve, and this is what fails instead of the screen.
 */
const BINDINGS = (() => {
  const src = readFileSync(new URL('../../../src/core/input.ts', import.meta.url), 'utf8');
  const body = /export const DEFAULT_BINDINGS[^{]*\{([\s\S]*?)\n\};/.exec(src);
  assert.ok(body, 'the bindings table was found in src/core/input.ts');
  const names = new Set<string>();
  for (const m of body[1].matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)) names.add(m[1]);
  assert.ok(names.size > 20, `the bindings table parsed (${names.size} actions)`);
  return names;
})();

const { PROMPT, PROMPT_MAX_SLOTS, PROMPT_WORDS, fillActions, newPromptActions, newPromptState, promptQuiet, resetPromptState, tunePrompt } = await import('../../../src/ui/promptRules.ts');

/** The numbers back as they were, so one block cannot colour the next. */
const DEFAULTS = { ...PROMPT };
const reset = () => Object.assign(PROMPT, DEFAULTS);

/** The slots the bar owns, made once here as the bar makes them once. */
const slots = newPromptActions();
const state = newPromptState();

/** A state built from nothing but the fields a case names; `live` is on unless it is asked to be off. */
const at = (fields: Partial<ReturnType<typeof newPromptState>>) => {
  resetPromptState(state);
  state.live = true;
  const v = state.vehicle;
  if (fields.vehicle) {
    Object.assign(v, fields.vehicle);
    delete fields.vehicle;
  }
  Object.assign(state, fields);
  state.vehicle = v;
  return state;
};

/** What the bar would show, as "key label" pairs, for reading in a failure. */
const show = (n: number) => slots.slice(0, n).map((a) => `${a.action || `[${a.code}]`} ${a.label}`);
/** The labels alone. */
const words = (n: number) => slots.slice(0, n).map((a) => a.label);
/** The bindings (and bare keys) the bar would put caps on. */
const keys = (n: number) => slots.slice(0, n).map((a) => a.action || `[${a.code}]`);

const fill = (s: ReturnType<typeof newPromptState>) => fillActions(s, slots);

// --- the ten states the long line covered ------------------------------------------------------------

{
  // Not simulating at all: a panel, the death card, the loading screen. The bar says nothing, which is
  // the same rule the overlay follows, and it is checked here because it is the one that would
  // otherwise leave a stale word under a death card.
  const n = fill(at({ live: false, near: 'mount' }));
  ok(n === 0, 'not simulating: the bar is empty');
  // Even mid-jump, which is the state most likely to be standing when a panel goes up.
  const jumping = fill(at({ live: false, jump: 'piloting', piloting: true }));
  ok(jumping === 0, 'not simulating in a jump: still empty');
}

{
  const n = fill(at({ noclip: true }));
  ok(n === 3, `noclip: three actions (${show(n).join(', ')})`);
  ok(keys(n).join() === 'noclip,noclipFaster,noclipSlower', 'noclip: off, faster and slower, in that order');
}

{
  // The grappling hook (the design's §5.5): the dart in flight is called back and nothing else is offered;
  // swinging it is the rope's four words and nothing else; on the ground its three words come first and the
  // fourth slot falls through to what the feet offer, a speeder beside you included.
  const flying = fill(at({ grapple: 'flying', near: 'mount' }));
  ok(flying === 1 && keys(flying)[0] === 'grappleFire' && words(flying)[0] === PROMPT_WORDS.callBack, `the dart in flight: call it back, and nothing else (${show(flying).join(', ')})`);
  const air = fill(at({ grapple: 'air', near: 'mount' }));
  ok(keys(air).join() === 'grappleFire,reelIn,grappleBoost,grappleHaul' && words(air).join() === [PROMPT_WORDS.grappleLetGo, PROMPT_WORDS.reelIn, PROMPT_WORDS.boostOff, PROMPT_WORDS.haulIn].join(), `swinging: let go, reel in, boost off, haul in, and it returns there (${show(air).join(', ')})`);
  const ground = fill(at({ grapple: 'ground', near: 'mount' }));
  ok(ground === 4 && keys(ground).slice(0, 3).join() === 'grappleFire,reelIn,grappleHaul' && keys(ground)[3] === 'mount' && words(ground)[3] === PROMPT_WORDS.mount, `hooked on the ground beside a speeder: the rope's three words, then the mount in the fourth slot (${show(ground).join(', ')})`);
  const alone = fill(at({ grapple: 'ground' }));
  ok(alone === 3, 'hooked on the ground with nothing else near: the three words alone');
  ok(['grappleLetGo', 'reelIn', 'boostOff', 'haulIn', 'callBack', 'yank'].every((w) => (PROMPT_WORDS as Record<string, string>)[w].length <= PROMPT.maxLabel), "every one of the rope's words fits the bar's label");
  // A loose prop on the rope (Grapple wave 3): let go and yank it, then the on-foot block fills the rest.
  const light = fill(at({ grapple: 'light', near: 'mount' }));
  ok(keys(light).slice(0, 2).join() === 'grappleFire,grappleHaul' && words(light)[1] === PROMPT_WORDS.yank && PROMPT_WORDS.yank === 'yank it' && keys(light)[2] === 'mount', `a prop on the rope: let go, yank it, and the speeder beside you after them (${show(light).join(', ')})`);
  ok(['grappleFire', 'reelIn', 'grappleBoost', 'grappleHaul'].every((a) => BINDINGS.has(a)), 'and every action it puts a cap on is a binding');
  const off = fill(at({ grapple: '', near: 'mount' }));
  ok(!keys(off).some((k) => k.startsWith('grapple') || k === 'reelIn'), 'with the hook not out the bar shows nothing of it');
}

{
  // Seated in a ship in flight: the four the long line carried at once.
  const n = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, guns: true, cutKey: 'KeyJ' } }));
  ok(n === PROMPT.slots, `flying: the bar is full (${show(n).join(', ')})`);
  ok(words(n)[0] === PROMPT_WORDS.leave, 'flying: the way out comes first');
  ok(words(n).includes(PROMPT_WORDS.bringDown), 'flying: the way down is offered');
  ok(words(n).includes(PROMPT_WORDS.cutEngines), 'flying: the engine cut is offered');
  ok(keys(n).includes('[KeyJ]'), 'flying: the engine cut shows the bare key it is read from');
}

{
  // A ship with guns to sit at: the key to them comes before the way down, and at a gun the bar is the gunner's own.
  const guns = { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, guns: true, seats: true, cutKey: 'KeyJ' };
  const flown = fill(at({ piloting: true, vehicle: guns }));
  ok(keys(flown).slice(0, 2).join() === 'mount,gunSeat' && words(flown)[1] === PROMPT_WORDS.toGuns, `at the controls of a ship with guns to sit at the key to them is offered (${show(flown).join(', ')})`);
  const gun = fill(at({ piloting: true, shipMenu: 'here', vehicle: { ...guns, atGun: true } }));
  ok(words(gun).join() === [PROMPT_WORDS.toControls, PROMPT_WORDS.nextSeat, PROMPT_WORDS.nextTarget, PROMPT_WORDS.shipMenu].join() && keys(gun).join() === 'mount,gunSeat,target,ship', `at a gun: back, the next seat, the next target, the menu, and none of the pilot's own keys (${show(gun).join(', ')})`);
  const plain = fill(at({ piloting: true, vehicle: { ...guns, seats: false } }));
  ok(!keys(plain).includes('gunSeat'), 'and no such key on a ship whose guns stand still');
  const landed = fill(at({ piloting: true, vehicle: { ...guns, seats: false, landed: true } }));
  ok(words(landed).join() === `${PROMPT_WORDS.letGo},${PROMPT_WORDS.liftOff}`, 'nor on the ground');
}

{
  // The same hull with wings and the ship menu on offer: five things want four slots, and the order
  // decides. The menu waits, because the wings have no other key and the menu is a keypress away in
  // every other state too.
  const n = fill(at({ mounted: true, shipMenu: 'here', vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' } }));
  ok(words(n).includes(PROMPT_WORDS.openWings), 'flying with wings: the wings are offered');
  ok(!words(n).includes(PROMPT_WORDS.shipMenu), 'flying with wings: the ship menu gives way to them');
  const open = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, airborne: true, wings: true, wingsOpen: true, cutKey: 'KeyJ' } }));
  ok(words(open).includes(PROMPT_WORDS.closeWings), 'wings already open: the words turn round');
}

{
  // Reaching the height where space is open is news, and is the one time the menu comes before the
  // things you fly with.
  const n = fill(at({ mounted: true, shipMenu: 'altitude', vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, cutKey: 'KeyJ' } }));
  ok(words(n)[1] === PROMPT_WORDS.shipMenu, `at altitude: the ship menu stands second (${show(n).join(', ')})`);
}

{
  // Out in space there is no ground: the set-down is offered only while something is under the hull.
  const empty = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, space: true, airborne: true, canLand: true, powered: true, cutKey: 'KeyJ' } }));
  ok(!words(empty).includes(PROMPT_WORDS.setDown), 'in space with nothing under it: no set-down');
  ok(!words(empty).includes(PROMPT_WORDS.bringDown), 'in space: nothing brings it down, there being no down');
  // The key that cuts the engines on a planet asks for a set-down out here. A bar of bound keys must
  // never name an action its key will not perform, so the engine cut is a planet's word alone.
  ok(!words(empty).includes(PROMPT_WORDS.cutEngines), 'in space the engine cut is not offered: that key sets down');
  const over = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, space: true, airborne: true, canLand: true, setDownNear: true, powered: true, cutKey: 'KeyJ' } }));
  ok(words(over).includes(PROMPT_WORDS.setDown), 'in space over a surface: the set-down is offered');
  ok(keys(over).filter((k) => k === '[KeyJ]').length === 1, 'the set-down and the engine cut share a key, so only one of them is shown');
}

{
  const n = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, landed: true, canLand: true } }));
  ok(words(n).join() === `${PROMPT_WORDS.leave},${PROMPT_WORDS.liftOff}`, `landed: leave and lift off (${show(n).join(', ')})`);
  const holding = fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, holding: true, canLand: true } }));
  ok(holding === 1 && words(holding)[0] === PROMPT_WORDS.leave, 'setting down: only the way out');
}

{
  // A speeder or a creature: neither is set down, cut or given wings.
  const n = fill(at({ mounted: true, vehicle: { kind: 'ground', hop: true, boost: true } }));
  ok(words(n).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.hop},${PROMPT_WORDS.boost}`, `a speeder: dismount, hop and boost (${show(n).join(', ')})`);
  const plain = fill(at({ mounted: true, vehicle: { kind: 'ground' } }));
  ok(plain === 1, 'a speeder with neither: the way off and nothing else');
}

{
  // The racer pass's three bars, by the kind a vehicle was spawned as: a bike in traversal (today's bike, with racing
  // mode on U), a bike racing (boost, slide on Space, and back to traversal), and a pod (boost and slide).
  const traversal = fill(at({ mounted: true, vehicle: { kind: 'speederbike', hop: true, boost: true, mode: 'traversal', slide: false } }));
  ok(words(traversal).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.hop},${PROMPT_WORDS.boost},${PROMPT_WORDS.racingMode}` && keys(traversal)[3] === 'raceMode', `a bike in traversal: dismount, hop, boost, racing mode on its own key (${show(traversal).join(', ')})`);
  const racing = fill(at({ mounted: true, vehicle: { kind: 'speederbike', hop: true, boost: true, mode: 'racing', slide: true } }));
  ok(words(racing).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.boost},${PROMPT_WORDS.slide},${PROMPT_WORDS.traversalMode}` && keys(racing)[2] === 'jump' && keys(racing)[3] === 'raceMode', `a bike racing: dismount, boost, slide on Space, traversal mode (${show(racing).join(', ')})`);
  const pod = fill(at({ mounted: true, vehicle: { kind: 'podracer', hop: true, boost: true, mode: '', slide: true } }));
  ok(words(pod).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.boost},${PROMPT_WORDS.slide}`, `a pod: dismount, boost, slide, and no mode (${show(pod).join(', ')})`);
  // An engine part damaged (wave 2): the repair is offered, after the slide; on a racing bike before the way back, which
  // the four slots then leave to the help block.
  const podHurt = fill(at({ mounted: true, vehicle: { kind: 'podracer', hop: true, boost: true, mode: '', slide: true, repair: true } }));
  ok(words(podHurt).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.boost},${PROMPT_WORDS.slide},${PROMPT_WORDS.repair}` && keys(podHurt)[3] === 'repair', `a pod with a damaged part: dismount, boost, slide, repair on its own key (${show(podHurt).join(', ')})`);
  const bikeHurt = fill(at({ mounted: true, vehicle: { kind: 'speederbike', hop: true, boost: true, mode: 'racing', slide: true, repair: true } }));
  ok(words(bikeHurt).join() === `${PROMPT_WORDS.dismount},${PROMPT_WORDS.boost},${PROMPT_WORDS.slide},${PROMPT_WORDS.repair}`, `a racing bike with a damaged part: the repair before the way back (${show(bikeHurt).join(', ')})`);
  const traversalHurt = fill(at({ mounted: true, vehicle: { kind: 'speederbike', hop: true, boost: true, mode: 'traversal', slide: false, repair: true } }));
  ok(!words(traversalHurt).includes(PROMPT_WORDS.repair), 'a bike in traversal is not raced, so no repair is offered whatever its parts');
  const koro = fill(at({ mounted: true, vehicle: { kind: 'flyer', hop: true, boost: true, mode: '', slide: false } }));
  ok(!words(koro).includes(PROMPT_WORDS.racingMode) && !words(koro).includes(PROMPT_WORDS.slide), `a hover car at its own kind offers what it did before (${show(koro).join(', ')})`);
}

{
  // A ship flown from its bridge on foot: the same hull, and the words for letting go of the controls.
  const n = fill(at({ piloting: true, vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, cutKey: 'KeyJ' } }));
  ok(words(n)[0] === PROMPT_WORDS.letGo, `at the controls: the first action lets go of them (${show(n).join(', ')})`);
}

{
  const n = fill(at({ lift: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.lift, 'in a lift shaft: the lift');
  const up = fill(at({ elevator: 'up' }));
  ok(words(up)[0] === PROMPT_WORDS.up, 'at an elevator going up');
  const down = fill(at({ elevator: 'down' }));
  ok(words(down)[0] === PROMPT_WORDS.down, 'at an elevator going down');
}

{
  const n = fill(at({ doorless: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.inside, 'beside a building with no way in on foot: go inside');
}

{
  // A port's three things are named for themselves. They were one word, "the shuttle", which is the
  // wrong noun for all three: two of them are terminals and the third is the droid that takes the
  // ticket, and the thing that really is a shuttle is what the droid puts you on.
  const cases = [
    ['terminal', PROMPT_WORDS.ticketTerminal],
    ['collector', PROMPT_WORDS.collector],
    ['ship', PROMPT_WORDS.shipTerminal],
  ] as const;
  for (const [travel, word] of cases) {
    const n = fill(at({ travel }));
    ok(n === 1 && words(n)[0] === word, `standing at the ${travel}: ${word}`);
  }
  ok(new Set(cases.map(([, w]) => w)).size === 3, 'and no two of them wear the same word');
}

{
  // A port is a point forty metres wide; a lift shaft, an elevator and a doorway are underfoot. All
  // four want the same key, and the port's own things are deliberately the last of them to get it.
  for (const over of [{ lift: true }, { elevator: 'up' as const }, { doorless: true }]) {
    const n = fill(at({ travel: 'terminal', ...over }));
    ok(n === 1 && words(n)[0] !== PROMPT_WORDS.ticketTerminal, `a ${Object.keys(over)[0]} at a starport keeps the key (${show(n).join(', ')})`);
  }
  // A speeder parked at the port does **not** take the key, the same way a doorway does not lose it
  // to one: the port is where you are standing. Pinned here because the game's own dispatch has to
  // agree with it, and a speeder is the likeliest thing to be parked at a starport.
  const withSpeeder = fill(at({ travel: 'terminal', near: 'mount' }));
  ok(withSpeeder === 1 && words(withSpeeder)[0] === PROMPT_WORDS.ticketTerminal, `a speeder parked at the port: the terminal keeps the key (${show(withSpeeder).join(', ')})`);
}

{
  // Somebody you are looking at who may be spoken to (`src/world/talk.ts`). The cap says what you
  // would do and never whom: a name is the thing you are looking at, and it goes on the long line.
  const n = fill(at({ talk: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.talk && keys(n)[0] === 'mount', `somebody to talk to: talk, on the use key (${show(n).join(', ')})`);
  // What is underfoot and a port's own things all outrank a person: a lift, an elevator and a doorway
  // are where you stand, and a terminal is a thing you walked up to use, beside which a traveller
  // standing at it is not what the key is for.
  for (const [what, fields, want] of [
    ['a lift shaft', { lift: true }, PROMPT_WORDS.lift],
    ['an elevator', { elevator: 'up' as const }, PROMPT_WORDS.up],
    ['a building with no way in', { doorless: true }, PROMPT_WORDS.inside],
    ['a ticket terminal', { travel: 'terminal' as const }, PROMPT_WORDS.ticketTerminal],
    ['the ticket collector', { travel: 'collector' as const }, PROMPT_WORDS.collector],
  ] as [string, Record<string, unknown>, string][]) {
    const both = fill(at({ talk: true, ...fields }));
    ok(both === 1 && words(both)[0] === want, `somebody to talk to beside ${what}: ${what} keeps the key (${show(both).join(', ')})`);
  }
  // A person outranks a vehicle in reach and a gate: a person is offered only while the view is on
  // them, a vehicle whichever way you look, so the one you are looking at is the one you meant.
  for (const [what, fields] of [
    ['a speeder', { near: 'mount' as const }],
    ['a ship with a room', { near: 'board' as const }],
    ['a gate', { gate: 'travel' as const }],
  ] as [string, Record<string, unknown>][]) {
    const both = fill(at({ talk: true, ...fields }));
    ok(both === 1 && words(both)[0] === PROMPT_WORDS.talk, `somebody to talk to beside ${what}: talk has the key, and ${what} is not shown under it too (${show(both).join(', ')})`);
  }
  const menu = fill(at({ talk: true, shipMenu: 'here' }));
  ok(words(menu).join() === `${PROMPT_WORDS.talk},${PROMPT_WORDS.shipMenu}`, `somebody to talk to with the ship menu on offer: both, on their own keys (${show(menu).join(', ')})`);
  ok(PROMPT_WORDS.talk.length <= PROMPT.maxLabel, `"${PROMPT_WORDS.talk}" fits the bar`);
}

{
  // A thing a story stands (`src/world/storyStands.ts`): the world's own terminal or sign a job waits on.
  // It comes after a port's own things and before a person, as the game's dispatch takes it.
  const n = fill(at({ use: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.use && keys(n)[0] === 'mount', `a story's thing in reach: use, on the use key (${show(n).join(', ')})`);
  for (const [what, fields, want] of [
    ['a lift shaft', { lift: true }, PROMPT_WORDS.lift],
    ['an elevator', { elevator: 'up' as const }, PROMPT_WORDS.up],
    ['a building with no way in', { doorless: true }, PROMPT_WORDS.inside],
    ['a ticket terminal', { travel: 'terminal' as const }, PROMPT_WORDS.ticketTerminal],
  ] as [string, Record<string, unknown>, string][]) {
    const both = fill(at({ use: true, ...fields }));
    ok(both === 1 && words(both)[0] === want, `a story's thing beside ${what}: ${what} keeps the key (${show(both).join(', ')})`);
  }
  for (const [what, fields] of [
    ['somebody to talk to', { talk: true }],
    ['a speeder', { near: 'mount' as const }],
    ['a gate', { gate: 'travel' as const }],
  ] as [string, Record<string, unknown>][]) {
    const both = fill(at({ use: true, ...fields }));
    ok(both === 1 && words(both)[0] === PROMPT_WORDS.use, `a story's thing beside ${what}: use has the key, and ${what} is not shown under it too (${show(both).join(', ')})`);
  }
  ok(PROMPT_WORDS.use.length <= PROMPT.maxLabel, `"${PROMPT_WORDS.use}" fits the bar`);
}

{
  // The story's companion lying down within reach (`src/world/companion.ts`): holding the key gets them up.
  // After a story's thing and before a person, as the game's dispatch takes it (`handleRevive`).
  const n = fill(at({ revive: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.revive && keys(n)[0] === 'mount', `the companion down beside you: get them up, on the use key (${show(n).join(', ')})`);
  const thing = fill(at({ revive: true, use: true }));
  ok(thing === 1 && words(thing)[0] === PROMPT_WORDS.use, `a story's thing in reach keeps the key (${show(thing).join(', ')})`);
  for (const [what, fields] of [
    ['somebody to talk to', { talk: true }],
    ['a speeder', { near: 'mount' as const }],
  ] as [string, Record<string, unknown>][]) {
    const both = fill(at({ revive: true, ...fields }));
    ok(both === 1 && words(both)[0] === PROMPT_WORDS.revive, `the companion down beside ${what}: getting them up has the key (${show(both).join(', ')})`);
  }
  ok(PROMPT_WORDS.revive.length <= PROMPT.maxLabel, `"${PROMPT_WORDS.revive}" fits the bar`);
}

{
  // The game's own dispatch has to agree with the bar, or the key would do one thing and the cap say
  // another. It is one line in the frame loop, read out of the source: what is underfoot (the lift, an
  // elevator, a doorway), then a dungeon copy's things (`instances.ts`), then a port's own things, then
  // a thing a story stands, then the companion lying down, then somebody to talk to, then a gate, then a
  // vehicle or a hull, which is `handleMount`'s. A reordering there fails here. Climbing II: falling with
  // something to climb in reach, the climb takes the key before all of them (`player.climbFalls`, the owner's
  // "unless actively falling", and `climbReach`, the very test the bar's 'air' is gathered by, so a falling
  // press beside a speeder with nothing to climb mounts as the bar says), and otherwise only a press none of
  // them took (`handleMount` answers whether it did anything).
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  const line = /if \(player\.climbFalls && player\.climbReach\(\)\) player\.climbAsk\.press\(\);\r?\n\s+else if \(!this\.handleElevator\(\) && !this\.handleInstance\(\) && !this\.handleTravel\(\) && !this\.handleStoryUse\(\) && !this\.handleRevive\(\) && !this\.handleTalk\(\) && !this\.handleZoneGate\(\) && !this\.handleMount\(\)\) player\.climbAsk\.press\(\);/.exec(main);
  ok(!!line, 'the use key is dispatched in the bar\'s own order: falling with something to climb in reach, the climb first; else underfoot, a dungeon copy, a port, a story\'s thing, the companion down, a person, a gate, a vehicle, and the climb only where none took it');
  ok(/\} else this\.pressJumpE\(\);\r?\n\s+\}\r?\n(\s+\/\/[^\n]*\r?\n)*\s+player\.climbAsk\.hold\(input\.held\('mount'\)\);/.test(main), 'and the press the climb was handed holds while the key does, read straight after the dispatch');
  {
    const mount = main.slice(main.indexOf('  private handleMount(): boolean {'), main.indexOf('  /** A note the boots left'));
    const returns = [...mount.matchAll(/return( true| false)?;/g)].map((m) => m[0]);
    ok(mount.length > 0 && returns.filter((r) => r === 'return;').length === 0 && returns.filter((r) => r === 'return false;').length === 1 && /bootsTake\(null\);\r?\n\s+return true;\r?\n\s+\}\r?\n\s+return false;\r?\n\s+\}/.test(mount), `handleMount answers true wherever it did something and false only at its end, where nothing was in reach (${returns.length} returns)`);
  }
  ok(/s\.climb = p\.climbReach\(\) \? \(p\.climbFalls \? 'air' : 'ground'\) : '';/.test(main), "the bar is told where the use key would climb: first while falling, else last");
  ok([...main.matchAll(/this\.handleTalk\(\)/g)].length === 1, 'and talking is reached from that one place');
  ok([...main.matchAll(/this\.handleStoryUse\(\)/g)].length === 1, "and a story's thing from that one place too");
  ok([...main.matchAll(/this\.handleRevive\(\)/g)].length === 1, 'and getting the companion up from that one place too');
  // The gate stands aside for a person as it does for a vehicle, in the gather and in the key alike.
  ok(/free: !s\.lift && !s\.elevator && !s\.doorless && !s\.use && !s\.talk && !s\.near/.test(main), "the gather's gate stands aside for somebody to talk to, and for a story's thing");
  ok(/!peerRooms\(\)\?\.nearest\(p\.pos, BOARD_TUNE\.reach\) && !this\.talkTarget\(\)/.test(main), "and so does the key's own gate");

  // The rest of the conversation's wiring in the frame loop, each line pinned inside the function it has to
  // be in (a function's text from its signature to its own closing brace).
  const body = (signature: RegExp): string => {
    const m = signature.exec(main);
    assert.ok(m, `no ${signature} in main.ts`);
    let i = main.indexOf('{', m.index + m[0].length - 1);
    const start = i;
    let depth = 0;
    for (; i < main.length; i++) {
      if (main[i] === '{') depth++;
      else if (main[i] === '}' && --depth === 0) break;
    }
    return main.slice(start, i + 1);
  };
  const target = body(/private talkTarget\(\): Mobile \| null \{/);
  ok(/whyNotTalk\(m, me, this\.isTrainer\(m\)\)\) continue;/.test(target), 'the use key offers to talk only to somebody who may be spoken to (never a bandit, a droid or somebody fighting; a trainer who would not fight is the one exception)');
  // The game's own trainers stand on the hostile side: every call that decides whether somebody may be spoken to
  // hands the rule whether they are one, or nobody can ever talk to a trainer (what the first cut's smoke run found).
  const calls = [...main.matchAll(/whyNotTalk\((\w+), ([\w.]+)(, this\.isTrainer\((\w+)\))?\)/g)];
  const plain = calls.filter((c) => !c[3] || c[4] !== c[1]).map((c) => c[0]);
  ok(calls.length >= 6 && calls.length === (main.match(/whyNotTalk\(/g) ?? []).length && plain.length === 0, `every call that decides whether somebody may be spoken to says whether they are a trainer, the console's lists included (${calls.length}${plain.length ? `; not: ${plain.join(' | ')}` : ''})`);
  ok(/const why = whyNotTalk\(m, this\.world\.playerTarget, this\.isTrainer\(m\)\);/.test(body(/private startTalk\(m: Mobile, review: string \| null = null\): string \| null \{/)), 'and opening a conversation asks the same');
  ok(/private isTrainer\(m: Mobile\): boolean \{\s*return Object\.hasOwn\(TRAINERS, standingPeople\.speakerOf\(m\)\?\.who \?\? ''\);/.test(main), "a trainer being one of the world's people whose row's own creature the trainers' table names");
  ok(/if \(other && !this\.talkSeen\(other\)\) other = null;/.test(target) && /if \(follower && !this\.talkSeen\(follower\)\) follower = null;/.test(target) && /=== Infinity;/.test(body(/private talkSeen\(m: Mobile\): boolean \{/)) && /this\.physics\.blockDistance\(/.test(body(/private talkSeen\(m: Mobile\): boolean \{/)), 'and never through a wall: eye to face, against what stands still, for whoever it picks');
  ok(/reachOf\([^;]*TALK_TUNE, follows\)/.test(target) && /return talkPick\(other, follower, this\.talkElseWants\);/.test(target), 'somebody following you is asked squarely, after anybody else, and yields to whatever else wants the key');
  ok(/this\.nearestVehicle\(\)/.test(body(/private readonly talkElseWants = \(\): boolean => \{/)) && /GATE_TUNE\.reach/.test(body(/private readonly talkElseWants = \(\): boolean => \{/)), '... which is a vehicle, a hull to board or a gate in reach');
  const gather = body(/private gatherPrompt\(simulate: boolean\): PromptState \{/);
  ok(/const talk = this\.talkTarget\(\);\s*s\.talk = !!talk;/.test(gather), 'the bar is told who may be spoken to, with the rest of what it gathers');
  ok(/else if \(S8\.talk\) prompt = `<b>E<\/b> talk to \$\{this\.promptTalk\}`;/.test(main), 'and the long line says whom');
  for (const [what, sig] of [
    ['a blow on you', /private hurtFrom\(from: THREE\.Vector3 \| null \| undefined\): void \{/],
    ['a travel', /private async travel\(planet: PlanetDef, zoneId\?: string, ship\?: ShipCrossing, opts\?: TravelOpts\): Promise<Vehicle \| null> \{/],
    ['a death', /private die\(\): void \{/],
    ['the select screen', /private switchToSelect\(\): void \{/],
  ] as [string, RegExp][]) {
    ok(/this\.endTalk\(/.test(body(sig)), `${what} ends a conversation`);
  }
  const step = body(/private stepTalk\(dt: number\): void \{/);
  ok(/input\.dropPresses\(\);/.test(step) && step.indexOf('input.dropPresses();') > step.indexOf('this.answerTalk(n)'), 'a conversation reads its answers and then takes every other press, so nothing else in the frame sees a key');
  ok(/this\.cam\.yaw \+=/.test(step), "and turns the view to the one spoken to with the body, so the player's own turning rules agree with it");
  ok(/DIGIT_CODES\[n - 1\]/.test(step) && !/consumeKey\(`Digit/.test(step), 'reading the number keys out of one table, with no string made a frame');
  // A window that opens from its own key listener must not open hidden behind a conversation. (The chat line asks who has the mouse,
  // and a conversation is one of them: mouseRule.test.ts.)
  ok(/canOpen: \(\) => lineMayStand\(this\.whoHasMouse\(\)\),/.test(main) && /s\.talk = this\.talkNow !== null \|\| this\.commNow !== null;/.test(main), 'the chat line does not open over a conversation or a call');
  for (const what of ['const tradeUi = new TradeUi(', 'this.debugMenu = new DebugMenu(']) {
    const at = main.indexOf(what);
    const can = /canOpen: \(\) => [^\n]*/.exec(main.slice(at))?.[0] ?? '';
    ok(at > 0 && /!this\.talkNow/.test(can), `${what.replace(/^(const |this\.)/, '').replace(/ = new .*/, '')} does not open over a conversation`);
  }
  // The group's roster opens from no key of its own any more (it is a tab of the map, and the map is
  // opened by the game's keys, which a conversation holds): its `canOpen` now says only whether the
  // chevrons over far members may be carried, and a conversation, which hides the display, stops them.
  {
    const at = main.indexOf('const groupUi = new GroupUi(');
    const can = /canOpen: \(\) => [^\n]*/.exec(main.slice(at))?.[0] ?? '';
    ok(at > 0 && /!this\.talkNow/.test(can) && /!this\.map\.open/.test(can), "the group's chevrons stand down under a conversation and under the map, whose tab the roster is");
  }
}

{
  // At one of the gates a world's zones are walked between. The cap says what happens and never
  // where it goes: a place name on a cap would be a label built outside the table below, which the
  // whole-bar check further down would catch, and where it leads is said on the message line.
  const n = fill(at({ gate: 'travel' }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.gate, 'standing at a gate between two of a world zones: through it');
  const nowhere = fill(at({ gate: 'nowhere' }));
  ok(nowhere === 1 && words(nowhere)[0] === PROMPT_WORDS.gateNowhere, 'a gate the pack names nowhere for: the bar says so rather than saying nothing');
}

{
  // Climbing II: the use key grabs a lip or starts a wall climb (`climb.grab` 'use'). Standing, it has the key only where nothing
  // else in reach took it, so its cap comes last and stands aside for a lift, a terminal, a person, a vehicle and a gate; falling,
  // it has the key before all of them (the owner's: what you can use comes first "unless actively falling").
  const alone = fill(at({ climb: 'ground' }));
  ok(alone === 1 && words(alone)[0] === PROMPT_WORDS.climb && keys(alone)[0] === 'mount', `a lip or a wall in reach, nothing else: climb, on the use key (${show(alone).join(', ')})`);
  for (const [what, fields] of [['a lift', { lift: true }], ['a terminal', { travel: 'terminal' }], ['somebody to talk to', { talk: true }], ['a vehicle', { near: 'mount' }], ['a gate', { gate: 'travel' }]] as [string, Partial<ReturnType<typeof newPromptState>>][]) {
    const n = fill(at({ ...fields, climb: 'ground' }));
    ok(!words(n).includes(PROMPT_WORDS.climb) && keys(n).filter((k) => k === 'mount').length === 1, `standing at ${what} with a wall in reach too: the key is ${what}'s, and the bar says so alone (${show(n).join(', ')})`);
    const f = fill(at({ ...fields, climb: 'air' }));
    ok(words(f)[0] === PROMPT_WORDS.climb && keys(f).filter((k) => k === 'mount').length === 1, `falling past ${what} with a lip in reach: the key grabs the lip first (${show(f).join(', ')})`);
  }
  ok(PROMPT_WORDS.climb.length <= PROMPT.maxLabel, `"${PROMPT_WORDS.climb}" fits the bar`);
}

{
  // The gravity boots hold a surface out in space.
  const off = fill(at({ boots: true }));
  ok(words(off).join() === `${PROMPT_WORDS.bootsOff},${PROMPT_WORDS.letGoSurface}`, `on a surface: the boots come off, or you let go (${show(off).join(', ')})`);
  const reach = fill(at({ boots: true, bootsReach: true }));
  ok(words(reach)[0] === PROMPT_WORDS.climbIn, 'on a surface with a ship beside you: climb in');
}

{
  const out = fill(at({ aboard: true }));
  ok(out === 0, 'aboard a ship, away from its controls: the use key is nothing, and never the way out');
  const menu = fill(at({ aboard: true, shipMenu: 'here' }));
  ok(menu === 1 && words(menu)[0] === PROMPT_WORDS.shipMenu, 'the ship menu, which has the way out, is what is offered');
  const controls = fill(at({ aboard: true, atControls: true }));
  ok(words(controls)[0] === PROMPT_WORDS.takeControls, 'aboard, at the controls: take them');
  const hatch = fill(at({ aboard: true, atHatch: true }));
  ok(hatch === 1 && words(hatch)[0] === PROMPT_WORDS.escapeHatch, 'aboard, beside an escape hatch: the way out by it');
  const both = fill(at({ aboard: true, atControls: true, atHatch: true }));
  ok(both === 1 && words(both)[0] === PROMPT_WORDS.takeControls, 'and where the controls are in reach as well, the controls');
}

{
  const drift = fill(at({ eva: true }));
  ok(words(drift).join() === `${PROMPT_WORDS.bootsOn},${PROMPT_WORDS.brake}`, `adrift: the boots and the brake (${show(drift).join(', ')})`);
  const beside = fill(at({ eva: true, near: 'board' }));
  ok(words(beside)[0] === PROMPT_WORDS.board, 'adrift beside a ship with room: board it');
  const speeder = fill(at({ eva: true, near: 'mount' }));
  ok(words(speeder)[0] === PROMPT_WORDS.mount, 'adrift beside a speeder: mount it');
  // On its back means nothing where there is no down, and the key mounts it just the same: the bar
  // must not offer the boots under a key that is about to put you in the seat.
  const upended = fill(at({ eva: true, near: 'flip' }));
  ok(words(upended)[0] === PROMPT_WORDS.mount, 'adrift beside a vehicle on its back: still mount, not the boots');
}

{
  const board = fill(at({ near: 'board' }));
  ok(board === 1 && words(board)[0] === PROMPT_WORDS.board, 'beside a ship with room: board');
  const mount = fill(at({ near: 'mount' }));
  ok(words(mount)[0] === PROMPT_WORDS.mount, 'beside a speeder: mount');
  const flip = fill(at({ near: 'flip' }));
  ok(words(flip)[0] === PROMPT_WORDS.flip, 'beside a speeder on its back: flip it upright');
}

// --- the jump's override ------------------------------------------------------------------------------

{
  // The tunnel takes the controls: only what the crew can do gets through, and nothing under it shows.
  const lift = fill(at({ jump: 'lift', lift: true, near: 'mount', shipMenu: 'here' }));
  ok(lift === 1 && words(lift)[0] === PROMPT_WORDS.lift, 'in a jump, in a lift: the lift, and nothing else');
  const flying = fill(at({ jump: 'piloting', piloting: true, shipMenu: 'here', vehicle: { kind: 'ship', ship: true, airborne: true } }));
  ok(flying === 1 && words(flying)[0] === PROMPT_WORDS.letGo, 'in a jump, at the controls: let go, and nothing else');
  const spot = fill(at({ jump: 'controls', aboard: true, atControls: true }));
  ok(spot === 1 && words(spot)[0] === PROMPT_WORDS.takeControls, 'in a jump, beside the controls: take them');
  const wait = fill(at({ jump: 'waiting', aboard: true, shipMenu: 'here' }));
  ok(wait === 0, 'in a jump with nothing to do: the bar is empty');
}

// --- a shuttle's passenger --------------------------------------------------------------------------------

{
  // Seated in a shuttle the game flies for you: the one thing on offer is stepping off, while it still
  // waits on its pad and once it has landed, and nothing at all in the air. Whatever else the gather
  // might have left standing (the vehicle it is seated in is a ship, the ship menu) never shows.
  const ship = { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' };
  const board = fill(at({ ride: 'board', mounted: true, shipMenu: 'here', vehicle: { ...ship, airborne: false } }));
  ok(board === 1 && words(board)[0] === PROMPT_WORDS.stepOff && keys(board)[0] === 'mount', `a passenger on the pad: step off, on the use key, and nothing else (${show(board).join(', ')})`);
  const flying = fill(at({ ride: 'flying', mounted: true, shipMenu: 'altitude', vehicle: ship }));
  ok(flying === 0, `a passenger in the air: nothing to press (${show(flying).join(', ')})`);
  const arrived = fill(at({ ride: 'arrived', mounted: true, near: 'board', vehicle: { ...ship, airborne: false } }));
  ok(arrived === 1 && words(arrived)[0] === PROMPT_WORDS.stepOff, `a passenger landed: step off (${show(arrived).join(', ')})`);
  ok(PROMPT_WORDS.stepOff.length <= PROMPT.maxLabel, `"${PROMPT_WORDS.stepOff}" fits the bar (${PROMPT_WORDS.stepOff.length} of ${PROMPT.maxLabel})`);
  // A jump still wins over it, as it does over everything, should one ever fly a shuttle: asked with a
  // passenger state that offers something of its own, so the order of the two is what is read.
  const jumping = fill(at({ jump: 'piloting', ride: 'board', mounted: true }));
  ok(jumping === 1 && words(jumping)[0] === PROMPT_WORDS.letGo, `a jump over a passenger who could step off: the jump's own key has the bar (${show(jumping).join(', ')})`);
  const waiting = fill(at({ jump: 'waiting', ride: 'arrived', mounted: true }));
  ok(waiting === 0, `and a jump with nothing to offer leaves the bar empty rather than offering to step off (${show(waiting).join(', ')})`);
  resetPromptState(state);
  ok(state.ride === '', 'and the reset puts a passenger back to nobody');
}

// --- two things at once -------------------------------------------------------------------------------

{
  // A lift shaft inside a ship: the one underfoot has the key.
  const n = fill(at({ lift: true, aboard: true }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.lift, `a lift aboard a ship: the lift wins (${show(n).join(', ')})`);
}

{
  // A doorless building beside a speeder: the same key again, and the building is underfoot.
  const n = fill(at({ doorless: true, near: 'mount' }));
  ok(n === 1 && words(n)[0] === PROMPT_WORDS.inside, `a doorless building beside a speeder: the building wins (${show(n).join(', ')})`);
}

{
  // The gate is the last thing that key can mean, so anything else at all takes it. The gather
  // stands the gate down in these states too, but the rules must not depend on that: a state that
  // says both is filled here and the gate must not appear under a cap that is about to do something
  // else. That is `push`'s one-binding rule, said for the one action added after it.
  for (const [what, fields, want] of [
    ['a lift shaft', { lift: true }, PROMPT_WORDS.lift],
    ['an elevator', { elevator: 'up' as const }, PROMPT_WORDS.up],
    ['a building with no way in', { doorless: true }, PROMPT_WORDS.inside],
    ['a starport', { travel: 'terminal' as const }, PROMPT_WORDS.ticketTerminal],
    ['a speeder', { near: 'mount' as const }, PROMPT_WORDS.mount],
    ['a ship with a room', { near: 'board' as const }, PROMPT_WORDS.board],
    ["a ship's controls", { aboard: true, atControls: true }, PROMPT_WORDS.takeControls],
    ["a ship's escape hatch", { aboard: true, atHatch: true }, PROMPT_WORDS.escapeHatch],
  ] as [string, Record<string, unknown>, string][]) {
    const n = fill(at({ gate: 'travel', ...fields }));
    ok(n === 1 && words(n)[0] === want, `a gate and ${what} at once: ${what} keeps the key (${show(n).join(', ')})`);
  }
  // The one thing beside a gate that has a key of its own.
  const menu = fill(at({ gate: 'travel', shipMenu: 'here' }));
  ok(words(menu).join() === `${PROMPT_WORDS.gate},${PROMPT_WORDS.shipMenu}`, `a gate with the ship menu on offer: both, on their own keys (${show(menu).join(', ')})`);
}

{
  // The boots and a lift shaft: two different keys, so both are shown.
  const n = fill(at({ lift: true, boots: true, bootsReach: false }));
  ok(n === 2 && words(n).join() === `${PROMPT_WORDS.lift},${PROMPT_WORDS.letGoSurface}`, `a lift with the boots on: both, on their own keys (${show(n).join(', ')})`);
}

{
  // On foot with the ship menu on offer: it takes the slot after whatever is underfoot.
  const n = fill(at({ near: 'board', shipMenu: 'here' }));
  ok(words(n).join() === `${PROMPT_WORDS.board},${PROMPT_WORDS.shipMenu}`, `beside a ship in space: board it or open the menu (${show(n).join(', ')})`);
}

// --- the three rules that are ours ---------------------------------------------------------------------

{
  // Everything at once. The bar never overruns its slots and never repeats a key.
  const n = fill(
    at({
      mounted: true,
      shipMenu: 'altitude',
      lift: true,
      doorless: true,
      near: 'board',
      vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' },
    }),
  );
  ok(n <= PROMPT.slots, `everything at once: at most ${PROMPT.slots} actions`);
  const seen = keys(n);
  ok(new Set(seen).size === seen.length, `everything at once: no key twice (${seen.join(', ')})`);
}

{
  // Nothing is built: the slots the bar owns are the slots that come back, every time.
  const before = slots.map((s) => s);
  fill(at({ mounted: true, vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, cutKey: 'KeyJ' } }));
  fill(at({ near: 'board' }));
  ok(
    slots.every((s, i) => s === before[i]),
    'the same slot objects are filled every time, never new ones',
  );
}

{
  // Every action names a real binding, so a cap can always be resolved; the bare keys are key codes.
  const states = [
    at({ noclip: true }),
    at({ mounted: true, shipMenu: 'here', vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' } }),
    at({ mounted: true, vehicle: { kind: 'ground', hop: true, boost: true } }),
    at({ piloting: true, vehicle: { kind: 'ship', ship: true, landed: true } }),
    at({ lift: true }),
    at({ elevator: 'up' }),
    at({ doorless: true }),
    at({ talk: true }),
    at({ gate: 'travel' }),
    at({ gate: 'nowhere' }),
    at({ boots: true, bootsReach: true }),
    at({ aboard: true, atControls: true }),
    at({ eva: true }),
    at({ near: 'flip' }),
    at({ jump: 'controls' }),
  ];
  let bad = '';
  let longest = 0;
  const words2 = new Set<string>(Object.values(PROMPT_WORDS));
  for (const s of states) {
    const n = fill(s);
    for (let i = 0; i < n; i++) {
      const a = slots[i];
      if (a.action && !BINDINGS.has(a.action)) bad = `${a.action} is not a binding`;
      if (!a.action && !/^[A-Za-z]/.test(a.code)) bad = `an action with neither a binding nor a key: ${a.label}`;
      if (!words2.has(a.label)) bad = `a label built somewhere other than the table: ${a.label}`;
      longest = Math.max(longest, a.label.length);
    }
  }
  ok(!bad, `every action names a binding the game has, and every label comes from the one table${bad ? `: ${bad}` : ''}`);
  ok(longest <= PROMPT.maxLabel, `the longest label is ${longest} characters, inside the ${PROMPT.maxLabel} the bar allows`);
}

{
  // The list above is written out by hand, which is the way that check can be passed by omission: a
  // field added to `PromptState` and not added there is a state its label rule never sees, and a
  // label built outside the table would go unnoticed for as long as nobody thought to add a row. So
  // the fields are read out of the source instead and every one of them is driven — alone, and in
  // every pair, which is what reaches an action offered only when two things are true at once.
  const src = readFileSync(new URL('../../../src/ui/promptRules.ts', import.meta.url), 'utf8');
  /** A named union's members, or the literals written inline on the field itself. */
  const literalsOf = (type: string): string[] => {
    const t = type.trim();
    const here = [...t.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    if (here.length) return here;
    const alias = new RegExp(`export type ${t} =([^;]+);`).exec(src);
    return alias ? [...alias[1].matchAll(/'([^']*)'/g)].map((m) => m[1]) : [];
  };
  /** Every field of an interface in the source, with the values worth trying for it. */
  const fieldsOf = (name: string, skip: string[]): [string, unknown[]][] => {
    const body = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(src);
    assert.ok(body, `the ${name} fields were found in the source`);
    const out: [string, unknown[]][] = [];
    for (const m of body[1].matchAll(/^ {2}([A-Za-z0-9_]+): ([^;]+);/gm)) {
      const [, key, type] = m;
      if (skip.includes(key)) continue;
      if (type.trim() === 'boolean') out.push([key, [true, false]]);
      else {
        const lits = literalsOf(type);
        if (lits.length) out.push([key, lits]);
      }
    }
    return out;
  };
  // `vehicle` is the nested struct and is swept on its own below; `live` false is the empty bar and
  // is checked at the top of this file; `kind` and `cutKey` are free strings the game always fills.
  const stateFields = fieldsOf('PromptState', ['vehicle', 'live']);
  const vehicleFields = fieldsOf('PromptVehicle', ['kind', 'cutKey']);
  ok(stateFields.length >= 15 && vehicleFields.length >= 10, `the state fields were read out of the source (${stateFields.length} on the state, ${vehicleFields.length} on the vehicle)`);
  ok(stateFields.some(([k]) => k === 'gate'), 'the gate between a world\'s zones is one of the fields the sweep found');

  const table = new Set<string>(Object.values(PROMPT_WORDS));
  let swept = 0;
  let fault = '';
  const drive = (fill: (s: ReturnType<typeof newPromptState>) => void) => {
    const s = at({});
    // A vehicle the game would really have: the bar is never handed a ship with no key to cut it by.
    Object.assign(s.vehicle, { kind: 'ship', ship: true, cutKey: 'KeyJ' });
    fill(s);
    const n = fillActions(s, slots);
    swept++;
    if (n > PROMPT.slots) fault ||= `more actions than slots: ${n}`;
    const seen: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = slots[i];
      const cap = a.action || `[${a.code}]`;
      if (seen.includes(cap)) fault ||= `one binding twice on the bar: ${cap}`;
      seen.push(cap);
      if (a.action && !BINDINGS.has(a.action)) fault ||= `${a.action} is not a binding`;
      if (!a.action && !/^[A-Za-z]/.test(a.code)) fault ||= `an action with neither a binding nor a key: ${a.label}`;
      if (!table.has(a.label)) fault ||= `a label built somewhere other than the table: ${JSON.stringify(a.label)}`;
      if (a.label.length > PROMPT.maxLabel) fault ||= `a label wider than the bar: ${a.label}`;
    }
  };
  for (const [key, values] of stateFields) for (const v of values) drive((s) => void ((s as unknown as Record<string, unknown>)[key] = v));
  for (const [k1, v1s] of stateFields) {
    for (const v1 of v1s) {
      for (const [k2, v2s] of stateFields) {
        if (k2 === k1) continue;
        for (const v2 of v2s) {
          drive((s) => {
            const r = s as unknown as Record<string, unknown>;
            r[k1] = v1;
            r[k2] = v2;
          });
        }
      }
    }
  }
  for (const [key, values] of vehicleFields) {
    for (const v of values) {
      drive((s) => void ((s.mounted = true), ((s.vehicle as unknown as Record<string, unknown>)[key] = v)));
      drive((s) => void ((s.piloting = true), ((s.vehicle as unknown as Record<string, unknown>)[key] = v)));
    }
  }
  ok(!fault, `every state the struct can be in fills the bar with the table's own words and one cap a key (${swept} states swept)${fault ? `: ${fault}` : ''}`);
}

{
  // The slot count is one number and the bar obeys it.
  tunePrompt({ slots: 2 });
  const n = fill(at({ mounted: true, shipMenu: 'here', vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' } }));
  ok(n === 2, 'the slot count is live: two asked for, two filled');
  reset();
  const back = fill(at({ mounted: true, shipMenu: 'here', vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, wings: true, guns: true, cutKey: 'KeyJ' } }));
  ok(back === DEFAULTS.slots, 'and back to four when it is put back');
  // The cells are built once, so a number that would need more of them is clamped rather than taken
  // and quietly ignored: a knob that looks live and changes nothing is worse than no knob.
  tunePrompt({ slots: 9 });
  ok(PROMPT.slots === PROMPT_MAX_SLOTS, `asking for more slots than the bar has is clamped to ${PROMPT_MAX_SLOTS}`);
  reset();
}

// --- the bar itself (src/ui/prompt.ts) ------------------------------------------------------------
//
// The writer is driven against a stand-in for the page that counts every property written, so "handed
// the same state twice it writes nothing" is a measurement rather than a claim - the same way the
// rest of the display is held. The two things only this file can know are pinned here: that a rebind
// reaches the cap, and that two bindings on one key never arrive as one cap with two meanings.

{
  const dom = { writes: 0 };
  const makeEl = (): any => {
    const el: any = { children: [] as any[], names: new Set<string>() };
    let text = '';
    let hidden = false;
    let cls = '';
    el.appendChild = (child: any) => el.children.push(child);
    Object.defineProperty(el, 'textContent', { get: () => text, set: (v) => { dom.writes++; text = String(v); } });
    Object.defineProperty(el, 'hidden', { get: () => hidden, set: (v) => { dom.writes++; hidden = !!v; } });
    // The class a cell is built with is the markup's, before the bar can count anything; every class written after it
    // (the bar up, a cell out of the row, two faces cross-fading, the quieter bar) is a write the page takes.
    Object.defineProperty(el, 'className', { get: () => cls, set: (v) => { cls = String(v); for (const x of String(v).split(/\s+/)) if (x) el.names.add(x); } });
    el.classList = {
      toggle: (name: string, on?: boolean) => {
        dom.writes++;
        const want = on === undefined ? !el.names.has(name) : on;
        if (want) el.names.add(name);
        else el.names.delete(name);
        return want;
      },
      contains: (name: string) => el.names.has(name),
    };
    el.style = { setProperty: () => void dom.writes++ };
    return el;
  };
  // Building the cells is the markup's own, before the bar can count anything; the count that matters starts after
  // construction.
  (globalThis as any).document = { createElement: () => makeEl() };

  const { ActionBar } = await import('../../../src/ui/prompt.ts');
  /** The keys the game ships with, as the bar reads them: the object is edited in place by a rebind. */
  const bound: Record<string, string[]> = { mount: ['KeyE'], ship: ['KeyP'], crouch: ['ControlLeft'], wings: ['KeyU'], forward: ['KeyW'], jump: ['Space'], brake: ['KeyQ'], target: ['Tab'], walk: ['ShiftLeft'] };
  const bar = new ActionBar(makeEl());
  bar.setBindings(bound);
  const stats = bar.debug();
  // Building the cells hides each one, which is a write the page takes before the bar has a counter
  // worth reading. Everything after this point is counted on both sides and must agree.
  const domAtStart = dom.writes;

  const beside = () => at({ near: 'board', shipMenu: 'here' });
  bar.set(beside());
  ok(bar.keyAt(0) === 'E' && bar.labelAt(0) === 'board', `the bar shows the key that is bound (${bar.keyAt(0)} ${bar.labelAt(0)})`);
  ok(bar.keyAt(1) === 'P' && bar.labelAt(1) === 'ship menu', `and the second cap too (${bar.keyAt(1)} ${bar.labelAt(1)})`);
  ok(stats.shown === 2, 'two actions beside a ship with the menu on offer');

  {
    const before = stats.writes;
    bar.set(beside());
    bar.set(beside());
    ok(stats.writes === before, 'handed the same state twice the bar writes nothing at all');
    ok(dom.writes - domAtStart === stats.writes, `every write the bar counted is one the page took (${dom.writes - domAtStart} against ${stats.writes})`);
  }

  {
    // The Controls page edits the bindings object in place. Nothing tells the bar.
    const before = stats.rebinds;
    bound.mount = ['KeyG'];
    bar.set(beside());
    ok(bar.keyAt(0) === 'G', `a rebind reaches the cap with nothing having to tell it (${bar.keyAt(0)})`);
    ok(stats.rebinds === before + 1, 'and is counted as a rebind');
    ok(bar.labelAt(0) === 'board', 'the words under a rebound cap do not change');
  }

  {
    // The rebinding is done in the Escape menu, where the game is not simulating and the bar is down.
    // A key that moved while it was down must still reach the cap, and still count.
    const before = stats.rebinds;
    bar.clear();
    ok(stats.shown === 0 && bar.keyAt(0) === '' && bar.labelAt(0) === '', 'a bar that is cleared says nothing at all');
    bound.mount = ['KeyH'];
    bar.set(beside());
    ok(bar.keyAt(0) === 'H', `a key rebound while the bar was down reaches the cap (${bar.keyAt(0)})`);
    ok(stats.rebinds === before + 1, 'and is counted, which is the one figure a rebind can be checked by');
  }

  {
    // A bar that goes down and comes back unchanged writes only its own class, off and on (the interface rewrite's second
    // wave, item 8: it fades out with the words it had, and in again with the same words, nothing else touched).
    const before = stats.writes;
    bar.clear();
    ok(stats.on === false && !bar.root.names.has('on') && stats.writes === before + 1, `down, the bar fades: one class off, its words left where they were (${stats.writes - before})`);
    bar.set(beside());
    ok(stats.writes === before + 2 && bar.root.names.has('on'), `down and up again is two writes and no more (${stats.writes - before})`);
  }

  {
    // The look (item 8): its words change by a cross-fade, a cell with nothing to say leaves the row, a bar fading in is
    // written straight, and aboard or in a vehicle it is the quieter bar. Each is a class and only what changed.
    const row = bar.root.children[0];
    const cell0 = row.children[0];
    const cell1 = row.children[1];
    const faceText = (cell: any, which: number) => `${cell.children[which].children[0].textContent} ${cell.children[which].children[1].textContent}`;
    ok(!cell0.names.has('none') && !cell1.names.has('none') && row.children[2].names.has('none'), 'two actions on offer: two cells in the row, the rest out of it');
    const flipWas = cell0.names.has('flip');
    const showingWas = flipWas ? 1 : 0;
    const key = bar.keyAt(0);
    ok(faceText(cell0, showingWas) === `${key} board`, `the face showing says what the cell says (${faceText(cell0, showingWas)})`);
    // A person in front of you in place of the ship: the same key, new words, cross-faded.
    let w = stats.writes;
    bar.set(at({ talk: true, shipMenu: 'here' }));
    ok(bar.labelAt(0) === 'talk' && cell0.names.has('flip') !== flipWas && faceText(cell0, 1 - showingWas) === `${key} talk` && faceText(cell0, showingWas) === `${key} board`, `new words go into the face not showing and the two cross-fade, the old words left to fade (${faceText(cell0, 1 - showingWas)} over ${faceText(cell0, showingWas)})`);
    ok(stats.writes - w === 3, `that is the key and the words into a face that never held them, and the one class (${stats.writes - w})`);
    w = stats.writes;
    bar.set(at({ talk: true, shipMenu: 'here' }));
    ok(stats.writes === w, 'the same again writes nothing');
    bar.set(beside());
    ok(bar.labelAt(0) === 'board' && cell0.names.has('flip') === flipWas && stats.writes - w === 1, `and back to the words the other face still holds is the one class alone (${stats.writes - w})`);
    w = stats.writes;
    bar.set(at({ talk: true, shipMenu: 'here' }));
    ok(stats.writes - w === 1, `as is the way back to the person: both faces hold their words now (${stats.writes - w})`);
    // Nothing but the menu: the second cell leaves the row and the first is the menu's.
    w = stats.writes;
    bar.set(at({ shipMenu: 'here' }));
    ok(stats.shown === 1 && bar.labelAt(0) === 'ship menu' && cell1.names.has('none'), 'one action on offer: the second cell out of the row');
    // The bar down, and up with other words: written straight into the faces showing, since nobody sees them change.
    bar.clear();
    w = stats.writes;
    const flips = cell0.names.has('flip');
    bar.set(beside());
    ok(cell0.names.has('flip') === flips && !cell1.names.has('none') && bar.root.names.has('on'), 'a bar fading in takes its words straight, with no cross-fade, and the cell back in the row');
    // Aboard and in a vehicle: the quieter bar, one class each way.
    w = stats.writes;
    bar.set(at({ mounted: true, vehicle: { kind: 'ground', ship: false, hop: true } }));
    ok(bar.root.names.has('quiet') && stats.quiet, 'in a vehicle the bar is the quieter one');
    bar.set(beside());
    ok(!bar.root.names.has('quiet') && !stats.quiet, 'and on foot again the plain one');
    // The two switches, one class each, written only when they move.
    w = stats.writes;
    bar.setLook(true, true);
    bar.setLook(true, true);
    ok(bar.root.names.has('lines-full') && bar.root.names.has('blur') && stats.writes - w === 2, 'the lines at full height and the blur: one class each, once');
    bar.setLook(false, false);
    ok(!bar.root.names.has('lines-full') && !bar.root.names.has('blur'), 'and off again');
    ok(dom.writes - domAtStart === stats.writes, `and still every write the bar counted is one the page took, every class included (${dom.writes - domAtStart} against ${stats.writes})`);
  }

  {
    // Which states are the quieter bar: aboard and in vehicles, as the owner put it, and nothing on foot.
    const quietIn: [string, boolean][] = [
      ['seated in a speeder', promptQuiet(at({ mounted: true, vehicle: { kind: 'ground' } }))],
      ['at a bridge\'s controls', promptQuiet(at({ piloting: true, vehicle: { kind: 'ship', ship: true } }))],
      ['in a ship\'s rooms', promptQuiet(at({ aboard: true }))],
      ['a shuttle\'s passenger', promptQuiet(at({ ride: 'board' }))],
      ['in a jump\'s tunnel', promptQuiet(at({ jump: 'lift' }))],
    ];
    const plainIn: [string, boolean][] = [
      ['on foot beside a ship', promptQuiet(at({ near: 'board' }))],
      ['adrift in space', promptQuiet(at({ eva: true }))],
      ['on a hull in the boots', promptQuiet(at({ boots: true }))],
      ['talking to someone', promptQuiet(at({ talk: true }))],
    ];
    ok(quietIn.every(([, q]) => q), `the quieter bar aboard and in vehicles (${quietIn.filter(([, q]) => !q).map(([w]) => w).join(', ') || 'all five'})`);
    ok(plainIn.every(([, q]) => !q), `and the plain bar on foot, adrift and in the boots included (${plainIn.filter(([, q]) => q).map(([w]) => w).join(', ') || 'all four'})`);
  }

  {
    // Two different bindings on one key. The rules cannot see it - they have no bindings in them - so
    // the bar drops the second rather than showing one cap with two meanings.
    bound.ship = ['KeyH'];
    bar.set(beside());
    ok(stats.shown === 1, `two bindings on one key show one cap (${bar.keyAt(0)} ${bar.labelAt(0)}, ${stats.shown} shown)`);
    ok(bar.labelAt(0) === 'board' && bar.labelAt(1) === '', 'and it is the first of them that is kept');
    bound.ship = ['KeyP'];
    bound.mount = ['KeyE'];
  }

  {
    // The caps are spelled for a cap: the Controls page's own "Left Ctrl" does not belong on one.
    bar.set(at({ mounted: true, vehicle: { kind: 'ship', ship: true, airborne: true, canLand: true, powered: true, cutKey: 'KeyJ' } }));
    ok(bar.keyAt(1) === 'Ctrl', `a modifier is spelled as a cap, not as a keyboard diagram (${bar.keyAt(1)})`);
    ok(bar.keyAt(2) === 'J' && bar.labelAt(2) === PROMPT_WORDS.cutEngines, `the bare key the engine cut is read from shows as itself (${bar.keyAt(2)})`);
  }

  {
    // The death card, a panel, the loading screen. The bar must be empty on the frame it stops
    // simulating, which is the whole reason it is filled every frame rather than at its own rate.
    const state = at({ near: 'board' });
    state.live = false;
    bar.set(state);
    ok(stats.shown === 0 && bar.labelAt(0) === '', 'not simulating: the bar empties itself');
  }
}

console.log(`\n${checks} checks passed`);
