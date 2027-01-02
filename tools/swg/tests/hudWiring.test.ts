// The wiring: that every piece of the display is actually reached by the game, and that the two
// walks it used to do every frame are off the frame path.
//
// The other tests in this group drive their own module against a stand-in and prove what it does.
// Nothing can drive `src/main.ts` that way — it reaches for a WebGL context, a physics world and a
// renderer in its constructor — so what is checked here is the one thing that can be: that the calls
// exist, in the file, in the shape the pieces need. That sounds thin until you count the ways this
// pass could quietly do nothing: a new setting with no case in `applySetting` never reaches the
// screen, a module built and never drawn shows nothing at all, a line of the test script left out
// means a whole file of checks is run by no one (which is exactly what happened once before), and a
// gather moved back onto the frame path costs the frame rate without changing a pixel.
//
// So this reads `src/main.ts`, `src/core/settings.ts`, `src/ui/hudPage.ts` and `package.json` as
// text and asks those questions of them. Nothing here is read from the game's own archives and no
// browser is needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

const main = read('src/main.ts');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

// --- every display setting reaches something -----------------------------------------------------
// `loadSettings` keeps a key whose type matches, the menu writes it, and `applySetting` is what turns
// a written key into a change on the screen. A key with no case there is a switch that does nothing
// until the page is reloaded, which is the sort of fault nobody notices from a hidden tab.
{
  const settings = read('src/core/settings.ts');
  const page = read('src/ui/hudPage.ts');
  const keys = [...settings.matchAll(/^\s+(hud[A-Za-z]+):/gm)].map((m) => m[1]);
  const unique = [...new Set(keys)];
  ok(unique.length >= 12, `the settings file declares the display's keys (${unique.length} found)`);
  for (const key of unique) {
    ok(main.includes(`case '${key}':`), `${key} has a case in applySetting`);
    ok(page.includes(`key: '${key}'`), `${key} has a knob on the Interface page`);
  }
}

// --- everything built is also drawn, cleared and emptied ------------------------------------------
// Each of these is a module this file owns the wiring of. A module that is made and never drawn is
// invisible; one that is never idled leaves what it drew standing over the death card, which the
// design names as the exact fault to avoid; one that is never cleared survives a travel.
{
  for (const [made, drawn] of [
    ['new ActionBar(', 'this.actions.set('],
    ['new HudFeedback(', 'this.feedback.draw('],
    ['new Nameplates(', 'this.plates.track('],
  ]) {
    ok(main.includes(made), `${made.slice(4, -1)} is built`);
    ok(main.includes(drawn), `${made.slice(4, -1)} is driven (${drawn})`);
  }
  for (const stop of ['this.feedback.idle()', 'this.hud.idle()', 'this.actions.clear()', 'this.plates.clear()', 'this.feedback.clear()']) {
    ok(main.includes(stop), `${stop} is called`);
  }
  // The overlay's own pieces: the on-foot crosshair and the damage shapes go through the same canvas,
  // so both must be attached to it or they draw nothing at all and say nothing about it.
  ok(main.includes('this.hud.attach(this.overlay, COL)'), 'the on-foot display is attached to the overlay');
  ok(main.includes('this.feedback.attach(this.overlay, COL)'), 'the damage feedback is attached to the overlay');
  // The keys on the slot caps: read once from the bindings and again when the Controls page moves one.
  ok(main.includes('this.hud.setInput(this.input)'), 'the display is given the bindings');
  ok(main.includes('onBindingsChanged(hudBindingsChanged)'), 'a rebind reaches the slot caps');
  ok(main.includes('this.actions.setBindings(this.input.bindings)'), 'the action bar is given the bindings');
}

// --- what the display's settings come to, and when it is drawn: two of the game's methods run from their text ---------
/** A method out of `main.ts`, by how it begins, as a function that can be called on a stand-in. */
function methodOf(signature: string, names: Record<string, unknown> = {}): (this: unknown, ...a: unknown[]) => unknown {
  const text = main.replace(/\r\n/g, '\n');
  const at = text.indexOf(`  ${signature}`);
  assert.ok(at > 0, `main.ts has ${signature}`);
  const whole = text.slice(at, text.indexOf('\n  }\n', at) + 4);
  const name = /(\w+)\(/.exec(signature)![1];
  return new Function(...Object.keys(names), `${stripTypeScriptTypes(`class Host { ${whole} }`)}; return Host.prototype.${name};`)(...Object.values(names)) as never;
}
/** Anything at all, called or read or written: what a method touches besides what is being looked at. */
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : any), apply: () => any, set: () => true });
const standIn = (own: object): any => new Proxy(own, { get: (t, k) => (k in t ? (t as any)[k] : any) });
{
  const settings = await import('../../../src/core/settings.ts');
  const { MESSAGES } = await import('../../../src/ui/messages.ts');
  const written = new Map<string, string>();
  const classes = new Map<string, boolean>();
  let fades: boolean | null = null;
  const S = { ...settings.DEFAULT_SETTINGS };
  const host = standIn({
    settings: S, holoOn: true, hudLayout: { message: { w: 300 } }, themeOn: '', messagesRight: false,
    tracker: { setFades: (on: boolean) => void (fades = on) },
    ui: { classList: { toggle: (c: string, on: boolean) => void classes.set(c, on) } },
  });
  const apply = methodOf('private applyHudSettings(): void {', {
    ...settings, MESSAGES, document: { documentElement: { style: { setProperty: (n: string, v: string) => void written.set(n, v) } } }, window: any,
    oneOf: (v: string, all: readonly string[], or: string) => (all.includes(v) ? v : or), loadHoloFonts: any, themeById: () => ({ id: 'default' }), applyTheme: (t: string) => t,
  });
  apply.call(host);
  ok(MESSAGES.quiet && MESSAGES.kept === S.hudNewsLines && fades === true, `in the new display the news is quiet, its own ${S.hudNewsLines} lines at once, and the jobs step aside`);
  S.hudTrackerFade = false;
  S.hudWordsDark = 0.5;
  S.hudAurebesh = 'none';
  apply.call(host);
  ok(fades === false && written.get('--under-words') === '0.5' && classes.get('plain-letters') === true, 'the switch keeps the jobs up, the slider is how dark it is under the chat and the wheel, and plain letters are the windows\' as well');
  S.hudTrackerFade = true;
  S.hudWordsDark = 9;
  S.hudAurebesh = 'under';
  host.holoOn = false;
  apply.call(host);
  ok(!MESSAGES.quiet && MESSAGES.kept === S.hudMessageLines && fades === false, `in the classic one it is what it was: ${S.hudMessageLines} lines, your own blows among them, and the jobs always there`);
  ok(written.get('--under-words') === String(settings.HUD_WORDS_DARK.max) && classes.get('plain-letters') === false, 'and a number past the slider is held to it');
}
{
  // The display is drawn while you play, and behind the page it is set on, and is otherwise taken off once.
  const draw = methodOf('private drawOverlay(simulate: boolean): void {', { window: { innerWidth: 1600, innerHeight: 1000 } });
  const set = methodOf('private displaySet(): boolean {');
  const asked = /perf\.begin\(SEC\.overlay\);\s*this\.drawOverlay\(([^;]+)\);/.exec(main)?.[1];
  ok(!!asked, 'the overlay is drawn once a frame');
  const did: string[] = [];
  const host = standIn({
    started: true, inWorld: true, traveling: false, dying: false, hudHidden: false, holoOn: true, editor: null, cullShow: false, settings: {}, runBlockKey: {},
    menu: { showsDisplay: false }, overlay: { begin: () => true, end() {}, idle: () => void did.push('off') }, holo: { draw: () => void did.push('display') }, hud: { draw: () => void did.push('hud'), idle() {} },
    player: { mounted: null, piloting: null, worldPos: { x: 0, y: 0, z: 0 } }, cam: { camera: null },
    displaySet: () => set.call(host),
  });
  const frame = new Function('draw', 'simulate', `draw.call(this, ${asked});`);
  const at = (simulate: boolean, o: object = {}): string => {
    did.length = 0;
    Object.assign(host, { traveling: false, dying: false, hudHidden: false, inWorld: true, menu: { showsDisplay: false } }, o);
    frame.call(host, draw, simulate);
    return did.join();
  };
  ok(at(true) === 'hud,display', 'in play the display is drawn');
  ok(at(false) === 'off', 'under a panel, the map or the menu it is not, and is taken off');
  ok(at(false, { menu: { showsDisplay: true } }) === 'hud,display', 'but behind the page it is set on it is, or half of that page\'s sliders would be moved blind');
  ok(['traveling', 'dying', 'hudHidden'].every((k) => at(false, { menu: { showsDisplay: true }, [k]: true }) === 'off') && at(false, { menu: { showsDisplay: true }, inWorld: false }) === 'off', 'and not on a journey, on the death card, with the interface hidden or with no world behind the page');
}

// --- the corner says where you are in the map's own frame -----------------------------------------
// On a planet the `/loc` line and the coordinates over the minimap are the pair the map window reads
// out: its point (the hull's place while you ride, fly or stand aboard, `mapPlace`, which the map's own
// source reads too) in its raw frame about the layout centre. In space `/loc` is the game's frame and the
// figure's own place, as it always was, which is what a story's place and a waypoint take there. What is
// pinned is the call and the shape of each branch, not words somewhere before it: handed the game's
// frame again, or with the two branches swapped, the line says the wrong numbers with no error anywhere.
// The world's name over the circle is written wherever the corner's own is, or a travel would leave the
// last world's name over the new map; and the minimap is handed the clock its coordinates keep their rate
// on, or they freeze at the first pair they wrote.
{
  const calls = [...main.matchAll(/this\.hud\.update\(/g)].length;
  ok(calls === 1, `the corner is updated from one place (${calls})`);
  ok(/this\.hud\.update\(dt,\s*locX,\s*locAt\.y,\s*locZ,/.test(main), "the corner's /loc is handed the worked-out pair and that point's height, not the game's frame");
  ok(/const locSpace = !!this\.world\.planet\?\.space;/.test(main), 'the branch is whether the world is a space zone');
  ok(/const locAt = locSpace \? at : this\.mapPlace\(\);/.test(main), "on a planet the line reads the map's own point, in space the figure's");
  ok(/const locX = locSpace \? locAt\.x : gameToRawX\(locC \? locC\.x : 0, locAt\.x\);/.test(main), "x: the game's frame in space, the planet's raw frame through the map's own function");
  ok(/const locZ = locSpace \? locAt\.z : gameToRawZ\(locC \? locC\.z : 0, locAt\.z\);/.test(main), 'z: the same two branches');
  const place = /private mapPlace\(\): THREE\.Vector3 \{([\s\S]*?)\n  \}/.exec(main)?.[1] ?? '';
  ok(/const v = p\.mounted \?\? p\.piloting \?\? p\.aboard\?\.vehicle \?\? null;/.test(place) && /return v \? v\.pos : p\.worldPos;/.test(place), "the map's point is the hull's place while you ride, fly or stand aboard, the figure's otherwise");
  const source = /\n\s+player: \(\) => \{([\s\S]*?)\n\s+\},/.exec(main.slice(main.indexOf('this.map = new MapUi(')))?.[1] ?? '';
  ok(/const at = this\.mapPlace\(\);/.test(source), "and the map window's own arrow and line read that very point");
  const step = /private stepMinimap\(\): void \{([\s\S]*?)this\.minimap\.update\(v\);/.exec(main)?.[1] ?? '';
  ok(/const at = this\.mapPlace\(\);/.test(step) && /v\.x = gameToRawX\(c \? c\.x : 0, at\.x\);/.test(step) && /v\.z = gameToRawZ\(c \? c\.z : 0, at\.z\);/.test(step), "the minimap's middle, and its coordinates, are the same point in the same frame");
  ok(/\n\s+v\.now = performance\.now\(\) \/ 1000;/.test(step), 'and the minimap is handed the clock its coordinates keep their rate on');
  const planets = [...main.matchAll(/this\.hud\.setPlanet\(/g)].length;
  const named = [...main.matchAll(/this\.hud\.setPlanet\(planet\);\s*this\.minimap\.setName\(planet\.name\);/g)].length;
  ok(planets >= 2 && named === planets, `the minimap is told the world's name beside every setPlanet (${named} of ${planets})`);
}

// --- the two walks are off the frame path ---------------------------------------------------------
// Both of these used to run on every frame for a readout written a few times a second. Each is now
// behind a clock of its own; the shape checked is the clock, because that is what a later edit would
// take out by accident.
{
  for (const clock of ['this.promptClock -= rawDt', 'this.nearbyClock -= rawDt']) {
    ok(main.includes(clock), `${clock.split(' ')[0].trim()} counts down on the real clock`);
  }
  // Exactly one place asks for the nearest living thing's name, and it is inside the clock's branch.
  const nearby = [...main.matchAll(/this\.nearbyLabel\(/g)].length;
  ok(nearby === 1, `nearbyLabel is called from one place, not the frame (${nearby})`);
  const after = main.slice(main.indexOf('this.nearbyClock -= rawDt'));
  ok(after.indexOf('this.nearbyLabel(') < after.indexOf('this.hud.update('), 'the name is found inside the clock, before the display is written');
  // The conditions the long prompt used to ask for every frame are asked for in the gather and
  // nowhere else on the frame path. `elevatorsNear` was the worst of them: twice on one line, to
  // test and then to read. There are two uses left in the file — the gather, and the key that rides
  // the lift — and neither of them is written into the prompt line.
  const gatherAt = main.indexOf('private gatherPrompt(');
  ok(gatherAt > 0, 'the state is gathered in one place');
  // The method's real end, not a guessed length. It was 4,500 characters, which is a bound on how
  // much may be *written* rather than on what is being asked, and three separate changes have now
  // failed this check by adding a comment rather than by moving a call out of the gather. A method
  // ends at the first line that closes a brace at the class's own indent.
  // The line endings are the working copy's, so the closing brace is matched rather than spelled.
  const closes = /\r?\n {2}\}\r?\n/.exec(main.slice(gatherAt));
  ok(!!closes, "and the gather's own end is found rather than assumed");
  const gather = main.slice(gatherAt, gatherAt + (closes?.index ?? 0));
  ok(gather.includes('this.world.elevatorsNear('), 'the gather asks for the elevators near');
  ok(gather.includes('this.liftHere()'), 'the gather asks for the lift underfoot');
  ok(gather.includes('this.world.doorlessNear('), 'the gather asks for the doorless building near');
  ok(gather.includes('this.nearestVehicle()'), 'the gather asks for the nearest vehicle, once');
  ok(gather.includes('this.reachFromBoots()'), 'the gather asks what the boots can reach');
  // And the long line, which is the thing that used to do all five on every frame, now reads the
  // struct. If any of these five came back into it the saving would be gone with no other sign.
  const line = main.indexOf('const S8 = this.promptState;');
  ok(line > 0, 'the long prompt line reads the gathered state');
  const chain = main.slice(line, main.indexOf('this.hud.setPrompt(prompt)'));
  for (const asked of ['this.liftHere(', 'elevatorsNear(', 'doorlessNear(', 'nearestVehicle(', 'reachFromBoots(']) {
    ok(!chain.includes(asked), `the long line does not ask for ${asked.replace('this.', '').replace('(', '')} itself`);
  }
}

// --- the blows ------------------------------------------------------------------------------------
// Nine places in the game hurt the player. Every one of them now goes through the one helper that
// flashes the screen and places the arc, so a tenth cannot be added that flashes without a side and
// the direction cannot be lost at one site while the other eight keep it.
{
  const raw = [...main.matchAll(/this\.hud\.hurt\(/g)].length;
  ok(raw === 1, `the red flash is raised from one place (${raw})`);
  const helper = main.indexOf('private hurtFrom(');
  ok(helper > 0, 'that place is hurtFrom');
  ok(main.slice(helper, helper + 1200).includes('this.feedback.hurt('), 'hurtFrom places the arc as well as the flash');
  const sites = [...main.matchAll(/this\.hurtFrom\(/g)].length;
  ok(sites >= 9, `every blow on the player goes through it (${sites} sites, the helper included)`);
  // The two that carry a real direction, which is what makes the arc worth having at all.
  ok(main.includes('this.hurtFrom(from ?? this.hurtSource)'), 'a blow from something alive carries where it stood');
  ok(main.includes('onPlayerHit: (dmg, from, source)'), "a bolt carries where it was when it reached you, and whose it was");
  // And the hook the other way: what you hurt.
  ok(main.includes('this.world.watchPlayerHits('), 'the blows you land are heard through the world');
}

// --- the test script ------------------------------------------------------------------------------
// Once before, a whole file of checks was run by nothing: it was written and never added here.
// This is the check that cannot be forgotten, since forgetting it is what it tests.
{
  const hud = pkg.scripts['test:hud'] ?? '';
  ok(hud.length > 0, 'there is a test:hud script');
  for (const name of ['palette', 'hudMath', 'messages', 'shipStatus', 'hudWrites', 'hudSettings', 'promptRules', 'hudIcons', 'hudFeedback', 'hudPage', 'hudWiring', 'input', 'mapTabs']) {
    ok(hud.includes(`tests/${name}.test.ts`), `test:hud runs ${name}.test.ts`);
  }
  ok((pkg.scripts['test:all'] ?? '').includes('test:hud'), 'test:all runs test:hud');
}

// --- the invented numbers are reachable ------------------------------------------------------------
// Every number this file invents is said to be invented, kept beside the others of its kind, and
// reachable from the console. The last of those is the one an edit can break silently.
{
  const table = main.slice(main.indexOf('const HUD_WIRING = '), main.indexOf('const HUD_WIRING = ') + 200);
  for (const name of ['gunBits', 'heatIsHeadroom', 'promptHz', 'nearbyHz', 'hurtRange']) {
    ok(table.includes(name), `${name} is in the one table of this file's invented numbers`);
    ok(main.includes(`opts.wiring.${name}`), `${name} can be set from __debug.hud({ wiring: … })`);
  }
  // The other packages' tables are reachable through the same call, which is the whole point of it
  // being one call: a value that cannot be tried cannot be judged from a screen nobody here can see.
  for (const knob of ['opts.feedback', 'opts.prompt', 'opts.plates', 'opts.flight', 'opts.messages', 'opts.sizes']) {
    ok(main.includes(knob), `__debug.hud takes ${knob.slice(5)}`);
  }
}

// --- nothing of a world you have left, and nothing over a panel ------------------------------------
// Each of these is a value that outlives the thing it describes unless it is put back by hand. They
// are checked in the file because none of them can be driven: the frame loop needs a renderer.
{
  // The feedback ages on the real clock and runs through a travel, so a blow landed a moment before
  // one would name the planet left behind. It is cleared where the ship's own display is cleared.
  const arriveAt = main.indexOf('private arrive(');
  ok(arriveAt > 0, 'a planet is arrived at in one place');
  const arrive = main.slice(arriveAt, arriveAt + 1200);
  ok(arrive.includes('this.feedback.clear()'), 'a travel clears the damage feedback');
  // The three readings kept beside the struct: the struct's own reset does not reach them.
  const leaveAt = main.indexOf('private switchToSelect(');
  ok(leaveAt > 0, 'a world is left in one place');
  const leave = main.slice(leaveAt, main.indexOf('this.select.show(', leaveAt));
  for (const field of ["this.nearbyName = ''", 'this.promptLiftStops = 0', "this.promptDoorless = ''", "this.promptGate = ''", 'this.zoneGates.clear()']) {
    ok(leave.includes(field), `${field.split(' ')[0].slice(5)} is put back when a world is left`);
  }
  // Which world's gates these are belongs to the world's own load and not to the prompt gather: the
  // gather runs six early returns deep on the on-foot path, so pointed at from there the key would
  // consult the world left behind for the first frames after every arrival.
  {
    const arriveAt2 = main.indexOf('private arrive(');
    // 2600 since the race drawer's fourth wave: a copy of yours' arrival forgets its source's travel and fittings first.
    const body = main.slice(arriveAt2, arriveAt2 + 2600);
    ok(body.includes('this.zoneGates.use('), "a world's own gates are pointed at when the world loads");
    const gatherAt = main.indexOf('private gatherGate(');
    ok(gatherAt > 0 && !main.slice(gatherAt, gatherAt + 1600).includes('zoneGates.use('), 'and never from the prompt gather');
  }
  // The plate's switch is asked before the call, not inside it: an "off" switch that still builds the
  // argument list turns nothing off.
  // (Nor while the world editor flies: the hidden body has nothing under the crosshair to name. Nor while the hide key has
  // the interface off the screen, since the port's pass 1: `!hudOff`.)
  ok(/if \(simulate(?: && !hudOff)? && this\.settings\.hudNameplate(?: && !this\.editor\?\.on)?\) \{/.test(main), 'the plates are not tracked at all with the plate switched off');
  // The long line is written only while the game is simulating. Half of its branches read the
  // eighth-of-a-second struct, which is emptied on the frame the game stops, and half read the
  // player directly: written over a panel the line would disagree with itself.
  ok(main.includes('const full = this.settings.hudFullPrompts && simulate;'), 'the long prompt line is written only while the game simulates');
  ok(main.includes('prompt = this.jumpPrompt('), "a jump's own line still reaches the prompt element");
}

// --- what the bar actually shows, row by row -------------------------------------------------------
// The rules are pure and every input is a plain value, so the whole of the bar can be driven here
// rather than read by hand: each row fills the state exactly as `App.gatherPrompt` fills it for that
// situation, resolves each slot's binding through the game's own defaults and spells the cap with the
// game's own `keyLabel`, including the bar's one-key-one-cap rule. The expected strings are the table
// in the hand-off, which is the point: a cap that changes, a key that moves, an action that stops
// being offered or a fifth that pushes a fourth off the end all fail here instead of being noticed on
// a screen. (They were noticed on no screen: two rows of the hand-derived table were wrong.)
{
  const { fillActions, newPromptActions, newPromptState, resetPromptState } = await import('../../../src/ui/promptRules.ts');
  const { keyLabel } = await import('../../../src/ui/hud.ts');
  // The bindings, read out of the source, as the rest of this file reads the game (`input.test.ts`
  // imports the file itself and drives what it does with them). A binding renamed there and not here
  // leaves the bar with a cap it cannot resolve, and this is what fails instead of the screen.
  const BINDINGS: Record<string, string[]> = (() => {
    const src = read('src/core/input.ts');
    const body = /export const DEFAULT_BINDINGS[^{]*\{([\s\S]*?)\n\};/.exec(src);
    assert.ok(body, 'the bindings table was found in src/core/input.ts');
    const out: Record<string, string[]> = {};
    for (const m of body[1].matchAll(/^\s{2}([A-Za-z0-9_]+):\s*\[([^\]]*)\]/gm)) {
      out[m[1]] = m[2]
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
    return out;
  })();
  ok(Object.keys(BINDINGS).length > 20, `the bindings table parsed (${Object.keys(BINDINGS).length} actions)`);
  // The one key with no binding of its own. It is read from the file it lives in, so moving it there
  // moves this table with it rather than leaving the bar naming a key nothing presses.
  const cut = /export const CUT_ENGINES_KEY = '([A-Za-z0-9]+)'/.exec(read('src/vehicles/landing.ts'));
  assert.ok(cut, 'the engine-cut key was found');
  const CUT = cut[1];
  ok(keyLabel(CUT) === 'J', `the engine cut's cap is ${keyLabel(CUT)}`);

  const slots = newPromptActions(4);
  const state = newPromptState();
  /** The bar, in words, for a state filled as the gather fills it: the cells the game would show. */
  const bar = (fill: (s: ReturnType<typeof newPromptState>, v: ReturnType<typeof newPromptState>['vehicle']) => void, live = true): string => {
    const s = resetPromptState(state);
    s.live = live;
    fill(s, s.vehicle);
    const n = fillActions(s, slots);
    const seen: string[] = [];
    const parts: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = slots[i];
      const code = a.action ? (BINDINGS[a.action]?.[0] ?? '') : a.code;
      // The bar drops a second action that came to the same key; the rules cannot see that.
      if (code && seen.includes(code)) continue;
      seen.push(code);
      parts.push(`${keyLabel(code)} ${a.label}`);
    }
    return parts.join(' | ');
  };
  type Fill = Parameters<typeof bar>[0];
  const ship = (v: ReturnType<typeof newPromptState>['vehicle'], o: Partial<ReturnType<typeof newPromptState>['vehicle']> = {}) =>
    Object.assign(v, { kind: 'air', ship: true, powered: true, canLand: true, cutKey: CUT }, o);

  const rows: [string, Fill, string][] = [
    // On foot.
    ['nothing about', () => {}, ''],
    ['a speeder in reach', (s) => void (s.near = 'mount'), 'E mount'],
    ['a speeder on its back', (s) => void (s.near = 'flip'), 'E flip it upright'],
    ['a ship with a room in reach', (s) => void (s.near = 'board'), 'E board'],
    ['standing in a lift shaft', (s) => void (s.lift = true), 'E the lift'],
    ['at an elevator, going up', (s) => void (s.elevator = 'up'), 'E up a level'],
    ['at an elevator, going down', (s) => void (s.elevator = 'down'), 'E down a level'],
    ['beside a building with no way in', (s) => void (s.doorless = true), 'E go inside'],
    // A port's three things. This table had no row for any of them, which is exactly why all three
    // wore one word, "the shuttle", for as long as they did.
    ['at a ticket terminal', (s) => void (s.travel = 'terminal'), 'E the ticket terminal'],
    ['at the ticket collector', (s) => void (s.travel = 'collector'), 'E the ticket collector'],
    ['at a ship terminal', (s) => void (s.travel = 'ship'), 'E the ship terminal'],
    ['a terminal and a lift shaft at once', (s) => void ((s.travel = 'terminal'), (s.lift = true)), 'E the lift'],
    // The gate between two of a world's zones. The cap says what happens; where it goes is a place
    // name, which is said on the message line as you come to it and never worn by a cap.
    ['at a gate between two zones', (s) => void (s.gate = 'travel'), 'E through the gate'],
    ['at a gate the pack names nowhere for', (s) => void (s.gate = 'nowhere'), 'E the gate (nowhere)'],
    ['a gate and a speeder at once', (s) => void ((s.gate = 'travel'), (s.near = 'mount')), 'E mount'],
    ['a gate and a lift shaft at once', (s) => void ((s.gate = 'travel'), (s.lift = true)), 'E the lift'],
    ['a gate with the ship menu on offer', (s) => void ((s.gate = 'travel'), (s.shipMenu = 'here')), 'E through the gate | P ship menu'],
    ['a lift shaft and a speeder at once', (s) => void ((s.lift = true), (s.near = 'mount')), 'E the lift'],
    ['noclip', (s) => void (s.noclip = true), 'N noclip off | = faster | - slower'],
    // Aboard a ship's rooms, and out in space on foot.
    ['aboard the rooms', (s) => void ((s.aboard = true), (s.shipMenu = 'here')), 'P ship menu'],
    ['aboard, at the controls', (s) => void ((s.aboard = true), (s.atControls = true)), 'E take the controls'],
    ['boots on a surface', (s) => void ((s.boots = true), (s.shipMenu = 'here')), 'E boots off | Space let go | P ship menu'],
    ['boots, a ship beside you', (s) => void ((s.boots = true), (s.bootsReach = true), (s.shipMenu = 'here')), 'E climb in | Space let go | P ship menu'],
    ['adrift', (s) => void ((s.eva = true), (s.shipMenu = 'here')), 'E gravity boots | Q brake | P ship menu'],
    ['adrift beside a ship with a room', (s) => void ((s.eva = true), (s.near = 'board'), (s.shipMenu = 'here')), 'E board | Q brake | P ship menu'],
    // Riding and flying.
    ['a speeder', (s, v) => void ((s.mounted = true), Object.assign(v, { kind: 'ground', airborne: true, hop: true, boost: true })), 'E dismount | Space hop | Shift boost'],
    ['a fighter hovering on a planet', (s, v) => void ((s.mounted = true), ship(v, { airborne: true })), 'E leave | Ctrl bring it down | J cut the engines'],
    ['in flight, wings shut', (s, v) => void ((s.mounted = true), ship(v, { airborne: true, wings: true })), 'E leave | Ctrl bring it down | J cut the engines | U open the wings'],
    ['in flight, wings open', (s, v) => void ((s.mounted = true), ship(v, { airborne: true, wings: true, wingsOpen: true })), 'E leave | Ctrl bring it down | J cut the engines | U close the wings'],
    ['landed', (s, v) => void ((s.mounted = true), ship(v, { landed: true })), 'E leave | W lift off'],
    ['landed, in space', (s, v) => void ((s.mounted = true), (s.shipMenu = 'here'), ship(v, { landed: true, space: true })), 'E leave | W lift off | P ship menu'],
    ['setting down', (s, v) => void ((s.mounted = true), ship(v, { holding: true })), 'E leave'],
    ['high enough for space', (s, v) => void ((s.mounted = true), (s.shipMenu = 'altitude'), ship(v, { airborne: true })), 'E leave | P ship menu | Ctrl bring it down | J cut the engines'],
    ['in space, nothing under it', (s, v) => void ((s.mounted = true), (s.shipMenu = 'here'), ship(v, { airborne: true, space: true, guns: true })), 'E leave | P ship menu | Tab next target'],
    ['in space, something under it', (s, v) => void ((s.mounted = true), (s.shipMenu = 'here'), ship(v, { airborne: true, space: true, setDownNear: true, guns: true })), 'E leave | J set it down | P ship menu | Tab next target'],
    ["at a bridge's controls", (s, v) => void ((s.piloting = true), ship(v, { airborne: true, guns: true })), 'E let go | Ctrl bring it down | J cut the engines | Tab next target'],
    // A jump holds the controls; its own countdown is on the prompt line, not the bar.
    ['the countdown', (s) => void (s.jump = 'waiting'), ''],
    ['the tunnel, at the controls', (s) => void (s.jump = 'piloting'), 'E let go'],
    ['the tunnel, beside the controls', (s) => void (s.jump = 'controls'), 'E take the controls'],
    ['the tunnel, in a lift shaft', (s) => void ((s.jump = 'lift'), (s.lift = true)), 'E the lift'],
  ];
  for (const [name, fill, want] of rows) {
    const got = bar(fill);
    ok(got === want, `${name}: ${got === '' ? '(nothing)' : got}`);
  }
  // A panel, the map, the death card: the state is not live and nothing at all is offered, whatever
  // was underfoot when the game stopped simulating.
  ok(bar((s) => void ((s.near = 'mount'), (s.lift = true)), false) === '', 'a panel, the map, the death card: (nothing)');
}

// --- no default binding shares a panel's own raw key ----------------------------------------------
// One panel listens for a raw key code of its own, outside the bindings table and so outside the
// Controls page: the trade window. A default binding on the same code opens two things on one press,
// which is exactly what Y did the day the Waypoints window took it while the group's panel still
// listened for it. The group's panel was the other such panel until its roster became a tab of the map:
// its full stop is now the game's own `group` binding, and nothing else may hold it, nor may the roster
// listen for any key of its own again. Both sides are read as text, as the rest of this file reads the
// game, and the tunes so nothing of the net layer is loaded.
{
  const src = read('src/core/input.ts');
  const body = /export const DEFAULT_BINDINGS[^{]*\{([\s\S]*?)\n\};/.exec(src);
  assert.ok(body, 'the bindings table was found in src/core/input.ts');
  const byCode = new Map<string, string[]>();
  for (const m of body[1].matchAll(/^\s{2}([A-Za-z0-9_]+):\s*\[([^\]]*)\]/gm)) {
    for (const code of m[2].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)) {
      byCode.set(code, [...(byCode.get(code) ?? []), m[1]]);
    }
  }
  const group = read('src/ui/groupUi.ts');
  const groupCode = group.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/panelKey/.test(groupCode) && !/'Period'/.test(groupCode) && !/addEventListener\??\.?\(\s*'keydown'/.test(groupCode), "the group's roster listens for no raw key of its own: no panel key, no full stop, no keydown");
  ok((byCode.get('Period') ?? []).join() === 'group', `the full stop is the group binding's and nobody else's (${(byCode.get('Period') ?? []).join(', ') || 'nobody'})`);
  const tradeKey = new RegExp(`export const TRADE_UI_TUNE = \\{[\\s\\S]*?\\n\\s*panelKey: '([A-Za-z0-9]+)'`).exec(read('src/ui/tradeUi.ts'));
  assert.ok(tradeKey, 'TRADE_UI_TUNE.panelKey was found in src/ui/tradeUi.ts');
  const trade = tradeKey[1];
  // The one pair that stands on purpose, from before this check: T fast-forwards the day and also brings
  // back a trade window left open. Fast-forward is the developer's (it runs only while play simulates)
  // and the trade's T acts only while a trade stands, so the two have shared it since the trade was
  // built. Anything else on the trade's key fails.
  const tradeTakers = (byCode.get(trade) ?? []).filter((a) => !(trade === 'KeyT' && a === 'fastForward'));
  ok(tradeTakers.length === 0, `the trade window's raw key (${trade}) is no default binding but the day's fast-forward, which has always shared it${tradeTakers.length ? `: ${tradeTakers.join(', ')} take it` : ''}`);
}

// --- J and O, and the raw keys at a ship's controls ------------------------------------------------
// At a ship's controls J is the engine cut's raw key (and the set-down's in space) and O the ultra
// cruise's, read with `justPressed` outside the bindings table. The journal (J) and the pick-up (O) are
// bindings on the same two keys, so both must stand aside there, or every cruise press would also try to
// pick a prop up and say there is nothing of yours near enough. Both gates are read here, last in their
// conditions, and the two raw keys are read from the files they live in.
{
  ok(/export const CRUISE_KEY = 'KeyO'/.test(read('src/space/cruise.ts')) && /export const CUT_ENGINES_KEY = 'KeyJ'/.test(read('src/vehicles/landing.ts')), 'O is the ultra cruise\'s raw key and J the engine cut\'s, at a ship\'s controls');
  const atControlsAt = main.indexOf('const atControls = !!(player.mounted ?? player.piloting)?.spec.ship;');
  ok(atControlsAt > 0, 'whether the player is at a ship\'s controls is worked out once in the key block');
  const journal = /if \(input\.pressedAction\('journal'\)[^\n]*&& !atControls\) this\.toggleJournal\(\);/.exec(main);
  ok(!!journal && journal.index > atControlsAt, 'the journal stands aside at a ship\'s controls');
  // The pick-up comes after the one placing block, which answers whether something was in hand: never
  // a swap of one thing in hand for another.
  const take = /const hadInHand = this\.stepPlacingKeys\(dt, takeKey\);[\s\S]{0,900}?if \(takeKey && !hadInHand[^\n]*&& !atControls\) void this\.takeNearestProp\(\);/.exec(main);
  ok(!!take && take.index > atControlsAt, 'and so does the pick-up, after the controls are known, and never with something already in hand');
  // Nor with the map up: the Waypoints window that used to stand in the way was a panel, and is a tab of
  // the map now, so the pick-up asks for the map itself or it takes a prop into hand behind it.
  ok(!!take && /!this\.anyPanelOpen\(\) && !this\.map\.open/.test(take[0]), 'and the pick-up stands aside with the map open, on any of its tabs');
}

// --- a thing in hand keeps the fight out, and Escape gives it up -----------------------------------
// While a building or a prop is in hand, the click that puts it down, R held to turn it and 1 with a crate
// in hand must not also swing, fire, throw or use a power: the one placing block mutes everything that
// fights for the rest of the frame, and the frame the hand empties mutes it until its keys are up. The
// block is run by `__debug.advance` too, so a hold can be driven from a tab. The wheel steps to the grid
// while a key is held; and Escape gives up what is in hand by either of its two routes without opening
// the menu.
{
  const bodyOf = (text: string, signature: string): string => {
    const at = text.indexOf(signature);
    if (at < 0) return '';
    let depth = 0;
    for (let i = text.indexOf('{', at + signature.length - 1); i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) return text.slice(at, i + 1);
    }
    return '';
  };
  const keys = bodyOf(main, 'private stepPlacingKeys(dt: number');
  ok(/if \(!inHand && this\.handWas\) input\.muteUntilUp\(FIGHT_ACTIONS\);\s*this\.handWas = inHand;/.test(keys), 'the frame the hand empties, everything that fights is muted until its keys are up');
  const muteAt = keys.lastIndexOf('input.mute(FIGHT_ACTIONS);');
  const dropAt = keys.indexOf("input.pressedAction('attack')");
  ok(muteAt > 0 && dropAt > 0 && muteAt > dropAt && /input\.mute\(FIGHT_ACTIONS\);\s*return true;/.test(keys), 'while it is in hand the click is read to put it down and then everything that fights is muted for the rest of the frame');
  ok(/stepHold\(dt\)/.test(keys) && /input\.pressedAction\('putAway'\) && this\.awayAsked\(\)\) this\.stopPlacing\('away'\)/.test(keys) && /\(takeKey \|\| input\.pressedAction\('putAway'\)\) && this\.awayAsked\(\)\) this\.stopPlacingProp\('away'\)/.test(keys), 'the held keys are read there, and Delete gives up a deed as it puts a prop away (and takes a permanent row the editor picked up out of its file, once a second press has answered `awayAsked`)');
  // A permanent row is taken out of a file every player is handed, so its first press only asks; a question about
  // taking it out is no answer to a click that would save it.
  const asked = bodyOf(main, 'private awayAsked(): boolean');
  ok(/if \(!hand \|\| hand\.from\.kind !== 'permanent'\) return true;/.test(asked) && /arm\.what === 'away' && arm\.id === row\.id && now < arm\.until/.test(asked) && /what: 'away'/.test(asked), "anything but a permanent row goes at once, and that one goes on a second press for the same row within confirmMs");
  ok(/this\.placingBar\.onPutAway = \(\) => \{\s*if \(this\.awayAsked\(\)\) this\.stopPlacingProp\('away'\);/.test(main), "the bar's Put away asks the same");
  ok(/const live = !!arm && arm\.what !== 'away' && now < arm\.until && arm\.dest === dest;/.test(main), 'and a click to save is never taken for the answer to it');
  // The click frame: a key still held keeps the mouse from the camera there too, so a refused drop never
  // swings the view (nor lets go of a thing picked back up), and nothing moves the thing as it goes down.
  ok(/if \(input\.pressedAction\('attack'\)\) \{\s*(?:\/\/[^\n]*\n\s*)*if \(input\.held\('placeTurn'\) \|\| input\.held\('placeLift'\)\) \{\s*input\.mouseDX = 0;\s*input\.mouseDY = 0;\s*\}\s*void \(this\.propPlacing \? this\.dropPlacingProp\(\) : this\.dropPlacing\(\)\);\s*\} else this\.stepHold\(dt\);/.test(keys), 'on the frame of the click a held key still takes the mouse from the camera, and the hold is not stepped');
  // What a hold does is `applyHold`'s (placeHold.test.ts runs it): the game hands it which hold the keys
  // make, through the one gate (shift read raw, a prop only), the mouse it took from the camera, the
  // camera's own axes for a tumble, and the two things in hand.
  const hold = bodyOf(main, 'private stepHold(dt: number): void');
  ok(/const shift = input\.isDown\('ShiftLeft'\) \|\| input\.isDown\('ShiftRight'\);/.test(hold) && /let which: HoldKind \| null = holdKindOf\(input\.held\('placeTurn'\), input\.held\('placeLift'\), shift, !!prop\);/.test(hold), 'which hold the keys make is `holdKindOf` of the two keys, shift read raw, and whether a prop is in hand');
  ok(/if \(which\) \{\s*dx = input\.mouseDX;\s*dy = input\.mouseDY;\s*input\.mouseDX = 0;\s*input\.mouseDY = 0;/.test(hold), 'a held key takes the mouse from the camera');
  ok(/\} else if \(d\.which\) \{[\s\S]*?which = holdKindOf\(d\.which === 'turn', d\.which === 'lift', d\.shift, !!prop\);\s*dx = d\.dx;\s*dy = d\.dy;/.test(hold), "a bar button pressed holds by the same gate, whether or not the pointer moved this frame");
  ok(/const axes = which === 'tumble' \? this\.tumbleAxesNow\(\) : this\.viewAxesNow;\s*applyHold\(this\.placeHold, which, dx, dy, dt, this\.cam\.sensitivity, axes, prop, this\.placing, this\.houseMost\(\), performance\.now\(\), PLACE_HOLD_TUNE\);/.test(hold) && /\? GHOST_TUNE\.mostPermanent : GHOST_TUNE\.most/.test(bodyOf(main, 'private houseMost(): number')), 'and the frame of the hold is `applyHold`, with the camera\'s own axes for a tumble, the mouse sensitivity, and a building\'s reach the permanent layer\'s when it is kept for good');
  const axesNow = bodyOf(main, 'private tumbleAxesNow(): ViewAxes');
  ok(/const d = this\.cam\.camera\.getWorldDirection\(this\.viewDir\);\s*return tumbleAxes\(d\.x, d\.z, this\.player\.heading, this\.viewAxesNow\);/.test(axesNow), "a prop tumbles about the camera's own direction in the world, never `cam.forward()`, which aboard a hull is the hull's frame");
  ok(/tumbleBy\(p\.turn, this\.tumbleAxesNow\(\), tip, roll\);/.test(bodyOf(main, 'private tumbleProp(p: { turn: PropTurn }')), 'and so does a notch of the tumble (the wheel, the console)');
  // The bar's two buttons: a press holds until it is let go, a drag moves the held one only, a click is a
  // notch the way the glyph says.
  ok(/this\.placingBar\.onHold = \(which, shift\) => \{\s*const d = this\.barDrag;\s*d\.which = which;/.test(main) && /this\.placingBar\.onDrag = \(which, dx, dy, shift\) => \{\s*const d = this\.barDrag;\s*if \(d\.which !== which\) return;/.test(main), "the bar's press and let-go hold the hold, and its drag moves only the button held");
  ok(/this\.placingBar\.onStep = \(which, dir\) => this\.stepPlacingGrid\(which === 'lift' \? 'lift' : 'turn', dir\);/.test(main), "a click on the bar's ⟲ is a notch anticlockwise (+1, a larger yaw) and on its ↕ a notch up, a right click one back");
  // The ghost goes where the camera looks, in the world's frame, and a building starts facing that way.
  const heading = bodyOf(main, 'private viewHeading(): number');
  ok(/const d = this\.cam\.camera\.getWorldDirection\(this\.viewDir\);/.test(heading) && /Math\.atan2\(d\.x, d\.z\)/.test(heading), "the ghost's heading is the camera's own direction in the world, as a body's heading");
  ok(/ghostSpot\(this\.player\.worldPos, this\.viewHeading\(\), p\.reach, this\.ghostAt\)/.test(bodyOf(main, 'private stepPlacing(): void')), 'a building is pushed out where the camera looks');
  const propStep = bodyOf(main, 'private stepPlacingProp(): void');
  ok(/const heading = this\.viewHeading\(\);/.test(propStep) && /else propSpot\(me, heading, p\.reach, spot\);/.test(propStep), 'and so is a prop');
  // Its parameters carry braces of their own, so the method is read to its own closing line.
  const startBuilding = /private async startPlacingBuilding\([\s\S]*?\n  \}\r?\n/.exec(main)?.[0] ?? '';
  ok(/yaw: turnTo\(this\.viewHeading\(\)\)/.test(startBuilding), 'a building taken in hand starts facing the way the view looks');
  // The on-foot camera, handed the grapple's own scale in place of its 1 (Grapple wave 2): the literal 1 whenever the rope is not out.
  // Animation wave 3: the camera follows the drawn body (`player.followAt`).
  const camAt = main.indexOf('this.cam.update(input, player.followAt, blocked, dt, eyes, player.grapple.camScaleNow, player.eyeHeight);');
  const ghostAt = main.search(/if \(this\.placing\) this\.stepPlacing\(\);\s*else if \(this\.propPlacing\) this\.stepPlacingProp\(\);/);
  const wheelAt = main.indexOf('this.wheelPlacing(-input.wheel);');
  ok(camAt > 0 && ghostAt > camAt && wheelAt > 0 && wheelAt < camAt, 'the ghost is placed after the camera, reading this frame\'s view, and the wheel is taken before the camera zooms with it');
  // A prop picked back up is anchored where it stood, and let go once the player walks or looks away.
  // The anchoring is one method (`anchorPicked`), which the pick-up key's own take and the editor's both call.
  const take = /private anchorPicked\([\s\S]*?\n  \}\r?\n/.exec(main)?.[0] ?? '';
  ok(/this\.anchorPicked\(p, row, \{ x: row\.q\[0\], y: row\.q\[1\], z: row\.q\[2\], w: row\.q\[3\] \}\);/.test(bodyOf(main, 'private async takeNearestProp(): Promise<string | null>')), 'the pick-up key anchors what it takes up where it stood');
  ok(/a\.on = true;\s*a\.x = row\.x;\s*a\.y = row\.y;\s*a\.z = row\.z;\s*a\.px = at\.x;\s*a\.pz = at\.z;\s*a\.yaw = this\.viewHeading\(\);/.test(take), 'a prop picked back up is anchored at its own place, from where the player stands and looks');
  ok(/p\.lift = Math\.min\(PROP_TUNE\.most, Math\.max\(-PROP_TUNE\.most, row\.y - \(floor \?\? at\.y\)\)\);/.test(take) && /p\.reach = [^\n]*Math\.hypot\(row\.x - at\.x, row\.z - at\.z\)/.test(take), 'with its lift the height it stood at over the floor, and its reach how far off it is');
  ok(/if \(a\.on && anchorReleased\(a, me, heading, PLACE_HOLD_TUNE\)\) a\.on = false;/.test(propStep) && /if \(a\.on\) \{\s*spot\.x = a\.x;\s*spot\.y = me\.y;\s*spot\.z = a\.z;\s*\} else propSpot/.test(propStep), 'it stands exactly there until `anchorReleased` lets it go');
  const frame = main.indexOf('const hadInHand = this.stepPlacingKeys(dt, takeKey);');
  const update = main.indexOf('player.update(dt, input, this.cam, this.world);', frame);
  ok(frame > 0 && update > frame, 'the frame loop reads the placing keys before the player and the kits read anything');
  const advance = bodyOf(main, 'advance: (seconds: number');
  ok(advance.indexOf('this.stepPlacingKeys(dt);') > 0 && advance.indexOf('this.stepPlacingKeys(dt);') < advance.indexOf('this.player.update(dt, this.input, this.cam, this.world);'), 'and so does `__debug.advance`, so a hold and a click can be driven from a driven tab');
  const wheel = bodyOf(main, 'private wheelPlacing(notches: number): void');
  ok(/const h = this\.placeHold\.which;\s*if \(h\) \{[\s\S]*?this\.stepPlacingGrid\(h, dir\)[\s\S]*?return;/.test(wheel) && /this\.propAnchor\.on = false;\s*this\.propPlacing\.reach = pushBy/.test(wheel), 'the wheel steps to the grid while a key is held, and otherwise pushes and pulls, letting go of an anchor');
  ok(/const dir = wheelDir\(h, Math\.sign\(notches\), PLACE_HOLD_TUNE\);/.test(wheel) && /this\.wheelPlacing\(-input\.wheel\);/.test(main), 'a notch rolled up goes the way mouse up does (`wheelDir`, whose senses placeHold.test.ts pins)');
  // Escape: the key's own listener and the lock's both give up what is in hand, and neither opens the menu then.
  const escape = /if \(\(this\.isPlacing \|\| this\.isPlacingProp\) && !this\.menu\.open\) \{\s*this\.giveUpHand\(\);\s*return;\s*\}/.exec(main);
  ok(!!escape, 'Escape with something in hand gives it up and returns before anything else it would do');
  const lock = /document\.addEventListener\('pointerlockchange', \(\) => \{([\s\S]*?)\n    \}\);/.exec(main)?.[1] ?? '';
  const giveAt = lock.indexOf('this.giveUpHand()');
  const menuAt = lock.indexOf('this.openMenu()');
  ok(giveAt > 0 && menuAt > giveAt && /else if \(means === 'menu'\) this\.openMenu\(\);/.test(lock), "the lock's own listener gives up a thing in hand before it would open the menu, and opens it only with nothing in hand");
  // (What a lost lock means in each state is `lockLoss`, walked through in `mouseRule.test.ts`; the editor's clause is `editorWiring.test.ts`'s.)
  ok(/if \(!this\.input\.lockLost \|\| this\.input\.captured \|\| !keysAreLive\(owner\)/.test(lock) && /lockLoss\(owner, this\.isPlacing \|\| this\.isPlacingProp, document\.hasFocus\(\), performance\.now\(\) - this\.handGivenUpAt < 300\)/.test(lock) && /if \(means === 'giveUpHand'\) this\.giveUpHand\(\);/.test(lock), 'it gives up what is in hand on a lock really lost to Escape alone: not to a panel or the map, and not to another window');
  ok(/else if \(means === 'askAgain'\) this\.handBackMouse\(\);/.test(lock), "and the lock going just after Escape gave a thing up asks for it back rather than opening the menu");
  const give = bodyOf(main, 'private giveUpHand(): void');
  ok(/this\.stopPlacing\(\);\s*this\.stopPlacingProp\(\);/.test(give) && /this\.menuClosedAt = now;/.test(give) && /this\.handGivenUpAt = now;/.test(give), 'giving it up shuts the menu out for a moment');
  // A deed or a prop stays in hand with the backpack or the map up, and Escape there gives it up: the lock is
  // asked back only through `handBackMouse`, never while a panel, the map or a window holding the mouse is up.
  ok(/this\.handBackMouse\(\);/.test(give) && !/requestLock|freeMouse/.test(give), 'and asks for the lock back only through `handBackMouse`');
  ok(/const back = givenBack\(this\.whoHasMouse\(\), document\.hasFocus\(\)\);\s*if \(back === 'nothing'\) return;/.test(bodyOf(main, 'private handBackMouse(): void')), 'which never takes the lock while a panel, the map or a window holding the mouse is on the screen');
  // Every key the placing words show is read from the bindings, and spelled again when one moves.
  ok(/onBindingsChanged\(\(\) => this\.refreshPlaceKeys\(\)\);/.test(main), 'the placing keys are spelled again whenever a binding moves');
  const refresh = bodyOf(main, 'private refreshPlaceKeys(): void');
  ok(/const code = this\.input\.bindings\[a\]\[0\];\s*return code \? keyLabel\(code\) : NO_KEY;/.test(refresh) && /k\.turn = cap\('placeTurn'\);\s*k\.lift = cap\('placeLift'\);\s*k\.del = cap\('putAway'\);/.test(refresh), 'from the bindings as they stand, through `keyLabel`, a key with none bound named as the way to bind one');
  ok(/export const NO_KEY = 'no key: Esc → Controls';/.test(read('src/ui/placingBar.ts')), 'which is "no key: Esc → Controls"');
}

console.log(`\n${checks} checks passed`);
