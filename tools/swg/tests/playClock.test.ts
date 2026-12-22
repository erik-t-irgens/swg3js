// The play clock (src/core/playClock.ts), the game's own code driven by the game's own input (src/core/input.ts) and physics
// (src/core/physics.ts), and the lines of the loop that use it cut out of src/main.ts, which no test can load:
//  1. at full speed the loop's step is the step it was before, to the bit, whatever the display hands over (the old line out of
//     git, today's out of the file); the interval is held to its most and then multiplied, once and nowhere else;
//  2. ten real seconds at a tenth are one second of play and sixty steps of the engine at 30, 60, 144 and 240 frames a second,
//     and a display far too slow is held to its most first;
//  3. the hold and the step: three presses three frames; a key of play tapped while held down for the next frame that runs, once,
//     and a jump tapped so a jump of the body's; the menu's key opening it once; the mouse's travel and the wheel not piling up; no frame handed a step of nought; a step of
//     1/60 s; letting go;
//  4. everything that ends it: a server, another player, a death, a journey; and the loop asking before anything of the frame;
//  5. the loop's own lines, as text: the hold beside the broken physics' way out and before the frame report's frame, no
//     `endFrame` in it, the program queue still told, and `__debug.advance` untouched.
//
// Run: node tools/swg/tests/playClock.test.ts (SWG3JS_NO_OLD=1 holds 1 to the old line as recorded here)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { oldTexts, REPO } from './oldModules.ts';
import { PLAY, PLAY_SIXTIETH, PLAY_SLOW_START, PLAY_SLOWEST, PlayClock, playBar } from '../../../src/core/playClock.ts';
import { Physics } from '../../../src/core/physics.ts';
import { TestBody, ground, makePhysics } from './grappleBody.ts';

const { DEFAULT_BINDINGS, DEV_ONLY_ACTIONS } = await import('../../../src/core/input.ts');

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const read = (f: string) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
const main = read('src/main.ts');
/** What stood before the clock: the loop's line, as it was. */
const BASE = 'a0811a4';
const WAS = '      const dt = Math.min(0.05, rawDt);\n      this.lastDt = dt;\n';

// ---- 1. full speed is the old step, to the bit -----------------------------------------------------------------------------------
{
  const old = oldTexts(['src/main.ts'], BASE);
  ok(!old || old.get('src/main.ts')!.split(WAS).length === 2, `the loop's step at ${BASE} was the one line held here${old ? '' : ' (no git history to read it from: held as recorded)'}`);
  const lines = main.match(/^ {6}let dt = Math\.min\(0\.05, rawDt\)[^\n]*$/gm) ?? [];
  ok(lines.length === 1 && lines[0].trim() === 'let dt = Math.min(0.05, rawDt) * PLAY.rate;' && !main.includes(WAS), "the loop's step is that line and one multiplication, and the old line is gone");
  const step = new Function('PLAY', 'rawDt', `${lines[0]}\nreturn dt;`) as (p: { rate: number }, raw: number) => number;
  const before = new Function('rawDt', `${WAS.split('\n')[0]}\nreturn dt;`) as (raw: number) => number;
  const awkward = [0, -0, 1 / 144, 1 / 240, 1 / 60, 1 / 30, 0.05, 0.05 + Number.EPSILON, 0.049999999999999996, 0.0333, 1 / 3, 7, 1e9, Infinity, 5e-324, 1e-310, 1.7e-5, NaN, -0.001];
  let s = 1;
  for (let i = 0; i < 200000; i++) {
    // (Any double whatever: its bits from a kept sequence.)
    s = (Math.imul(s, 1103515245) + 12345) | 0;
    awkward.push(Math.abs(s) / 2 ** 31 / (1 + (i % 97)));
  }
  const clock = new PlayClock();
  ok(clock.rate === 1 && !clock.held && !clock.on && awkward.every((raw) => Object.is(step(clock, raw), before(raw))), `at full speed today's line gives the old line's own number, to the bit, for ${awkward.length} steps, awkward ones among them`);
  ok(PLAY.rate === 1 && !PLAY.held && PLAY.slow === PLAY_SLOW_START, `the game's own clock starts at full speed with every page, its slow-motion slider at ${PLAY_SLOW_START}`);
  // The clamp comes first: a display that stalls a second is still a twentieth of play's most, slowed.
  clock.slowMotion(true);
  ok(step(clock, 1) === 0.05 * PLAY_SLOW_START, 'slowed, a display that stalls for a second is held to its most first and slowed after');
  const uses = main.match(/PLAY\.rate/g) ?? [];
  ok(uses.length === 2 && main.includes('TOP_TAP.speed = PLAY.rate;') && !/PLAY\.rate/.test(read('src/player/player.ts')), "nothing else multiplies by it: the loop's one line, and the record's column that says it");
}

// ---- 2. slow motion against the engine's own steps -------------------------------------------------------------------------------
for (const fps of [30, 60, 144, 240]) {
  const clock = new PlayClock();
  clock.setSlow(PLAY_SLOWEST);
  clock.slowMotion(true);
  const p = await Physics.create();
  const from = p.steps;
  let play = 0;
  let zero = 0;
  for (let i = 0; i < fps * 10; i++) {
    const dt = Math.min(0.05, 1 / fps) * clock.rate;
    if (!(dt > 0)) zero++;
    play += dt;
    p.step(dt);
  }
  // (The sixtieth step falls on the last frame or the one after it, by the last bit of the sum.)
  ok(Math.abs(play - 1) < 1e-9 && zero === 0 && p.steps - from >= 59 && p.steps - from <= 60 && p.steps - from + p.behind * 60 > 59.999, `ten real seconds at ${fps} frames a second and a tenth of the speed: ${play.toFixed(6)} s of play, ${p.steps - from} steps of the engine and ${(p.behind * 60).toFixed(3)} of one left over`);
}

// ---- 3. the hold and the step ----------------------------------------------------------------------------------------------------
const P = await makePhysics();
/** The loop's own order round the clock: held, its keys; else a frame that reads play's keys and ends. Written as the loop is, whose lines are pinned below. */
function loopOf() {
  // (The game's own Input, over the harness's stand-in page.)
  const input = new TestBody(P).input;
  const clock = new PlayClock();
  const did = { frames: 0, dts: [] as number[], jumps: 0, down: 0, menus: 0, look: 0, wheel: 0, stepped: 0 };
  let menuOpen = false;
  const frame = (raw: number) => {
    let dt = Math.min(0.05, raw) * clock.rate;
    if (clock.held) {
      if (!clock.through(input, menuOpen, raw > 0)) {
        if (clock.menuKey) did.menus++;
        return;
      }
      if (clock.stepped && clock.sixtieth) dt = PLAY_SIXTIETH;
    }
    did.frames++;
    did.dts.push(dt);
    if (clock.stepped) did.stepped++;
    if (input.pressedAction('jump')) did.jumps++;
    if (input.held('jump') && input.isDown('Space')) did.down++;
    did.look += input.mouseDX + input.mouseDY;
    did.wheel += input.wheel;
    if (input.pressedAction('debugMenu')) did.menus++;
    if (input.pressedAction('playHold')) clock.hold();
    else if (input.pressedAction('playStep')) clock.step();
    input.endFrame();
  };
  return { input, clock, did, frame, menu: (v: boolean) => (menuOpen = v) };
}
{
  const L = loopOf();
  const { input, clock, did, frame } = L;
  for (let i = 0; i < 5; i++) frame(1 / 144);
  input.force('Numpad8', true);
  frame(1 / 144);
  input.force('Numpad8', false);
  ok(did.frames === 6 && clock.held, 'the hold key takes hold from the next frame: the frame it is pressed in is made whole');
  for (let i = 0; i < 50; i++) frame(1 / 144);
  ok(did.frames === 6, 'and held, fifty of the display\'s frames make none of play');
  for (let k = 0; k < 3; k++) {
    input.force('Numpad9', true);
    frame(1 / 144);
    input.force('Numpad9', false);
    for (let i = 0; i < 9; i++) frame(1 / 144);
  }
  ok(did.frames === 9 && did.stepped === 3 && clock.held, 'three presses of the step are three frames, and play is held again after each');
  // Three presses met in one held frame (a slow display) are three frames too: the panel's button asks the same.
  clock.step();
  clock.step();
  for (let i = 0; i < 9; i++) frame(1 / 144);
  ok(did.frames === 11, 'two steps asked at once are two frames, one after the other');
  // A key of play tapped while held (down and up again) waits for the next step, which finds it pressed and down, once.
  input.force('Space', true);
  frame(1 / 144);
  input.force('Space', false);
  for (let i = 0; i < 20; i++) frame(1 / 144);
  ok(did.jumps === 0 && did.down === 0, "a key of play tapped while held is not lost to the held frames, and starts nothing of itself");
  clock.step();
  for (let i = 0; i < 5; i++) frame(1 / 144);
  ok(did.jumps === 1 && did.down === 1, 'the next step finds it pressed and down, though it is up again');
  clock.step();
  for (let i = 0; i < 5; i++) frame(1 / 144);
  ok(did.jumps === 1 && did.down === 1 && did.frames === 13, 'and the one after finds neither');
  // The mouse and the wheel pile up nothing.
  const look = did.look;
  for (let i = 0; i < 100; i++) {
    input.mouseDX += 40;
    input.mouseDY -= 3;
    input.wheel += 1;
    frame(1 / 144);
  }
  clock.step();
  frame(1 / 144);
  ok(did.look === look && did.wheel === 0, "the mouse's travel and the wheel of a hundred held frames are dropped: the next step does not turn the view");
  // The debug menu's key, once.
  input.force('Backquote', true);
  frame(1 / 144);
  input.force('Backquote', false);
  for (let i = 0; i < 5; i++) frame(1 / 144);
  ok(did.menus === 1 && DEFAULT_BINDINGS.debugMenu.includes('Backquote'), "the debug menu's key opens it once while held");
  clock.step();
  for (let i = 0; i < 3; i++) frame(1 / 144);
  ok(did.menus === 1, 'and the next step does not hear it again');
  // A press in the Escape menu is not play's, and no key of the hold's is read behind it.
  const at = did.frames;
  L.menu(true);
  input.force('Space', true);
  input.force('Numpad8', true);
  frame(1 / 144);
  input.force('Space', false);
  input.force('Numpad8', false);
  L.menu(false);
  clock.step();
  frame(1 / 144);
  ok(clock.held && did.frames === at + 1 && did.jumps === 1 && did.down === 1, 'behind the Escape menu the held frame takes no key and keeps none for the next step');
  // A frame of no length makes no step.
  clock.step();
  frame(0);
  ok(did.frames === at + 1, 'a display frame of no length makes no step: it waits for the next');
  frame(1 / 144);
  ok(did.frames === at + 2 && did.dts.every((d) => d > 0), 'and no frame is ever handed a step of nought');
  // The two lengths of a step, slowed or not.
  clock.setSlow(0.1);
  clock.slowMotion(true);
  clock.step();
  frame(1 / 144);
  ok(did.dts.at(-1) === (1 / 144) * 0.1, "a step is as long as the frame it is let through on, at play's speed");
  clock.sixtieth = true;
  clock.step();
  frame(1 / 144);
  ok(did.dts.at(-1) === 1 / 60, "or one of the engine's own steps, a sixtieth, whatever the display and the speed");
  // Letting go: this very frame runs, of the display's interval.
  input.force('Numpad8', true);
  frame(1 / 144);
  input.force('Numpad8', false);
  ok(!clock.held && !clock.stepped && did.dts.at(-1) === (1 / 144) * 0.1, 'the hold key again lets go: that frame runs, of the display\'s own interval (its clock never stopped, so there is no long frame)');
  // The step's key with play running holds it.
  const n = did.frames;
  input.force('Numpad9', true);
  frame(1 / 144);
  input.force('Numpad9', false);
  frame(1 / 144);
  frame(1 / 144);
  ok(clock.held && did.frames === n + 1, "the step's key with play running holds it: the frame it was pressed in is the last");
  // Slow motion's key while held.
  input.force('Numpad7', true);
  frame(1 / 144);
  input.force('Numpad7', false);
  ok(clock.held && clock.rate === 1, "slow motion's key is read while held, and play stays held");
}
// The body itself, which reads the jump's key as down and not as pressed: tapped while held it jumps on the next frame made, by
// every way out of the hold, as it does off a key down for that one frame with play running.
{
  const p = await makePhysics();
  ground(p, 0);
  p.stepOnce();
  const dt = 1 / 144;
  const jump = (how: 'running' | 'stepped by its key' | 'stepped by the panel' | 'let go by its key' | 'let go by the panel' | 'tapped twice' | 'no key') => {
    const b = new TestBody(p);
    const clock = new PlayClock();
    b.place(0, 0, 0);
    const frame = (): void => {
      if (!clock.held || clock.through(b.input, false, true)) b.frame(dt);
    };
    const tapped = (code: string) => {
      b.key(code, true);
      frame();
      b.key(code, false);
    };
    for (let i = 0; i < 30; i++) frame();
    assert.ok(b.grounded, 'the body stands');
    if (how !== 'running') {
      clock.hold();
      if (how !== 'no key') tapped('Space');
      if (how === 'tapped twice') tapped('Space');
      for (let i = 0; i < 9; i++) frame();
      assert.equal(b.jumped, 0, 'nothing begins while held');
    }
    if (how === 'running') tapped('Space');
    else if (how === 'stepped by its key') tapped('Numpad9');
    else if (how === 'let go by its key') tapped('Numpad8');
    else {
      if (how === 'let go by the panel') clock.letGo();
      else clock.step();
      frame();
    }
    const [vy, y] = [b.vel.y, b.pos.y];
    clock.letGo();
    let top = 0;
    for (let i = 0; i < 200; i++) {
      frame();
      top = Math.max(top, b.pos.y);
    }
    p.world.removeRigidBody(b.body);
    return { vy, y, top, jumped: b.jumped };
  };
  const run = jump('running');
  ok(run.jumped === 1 && run.top > 0.4, `a jump's key down for one frame with play running lifts the body ${run.top.toFixed(2)} m`);
  for (const how of ['stepped by its key', 'stepped by the panel', 'let go by its key', 'let go by the panel', 'tapped twice'] as const) {
    const held = jump(how);
    assert.ok(Object.is(held.vy, run.vy) && Object.is(held.y, run.y) && Object.is(held.top, run.top) && held.jumped === 1, `${how}: ${JSON.stringify(held)} against ${JSON.stringify(run)}`);
  }
  ok(jump('no key').jumped === 0, 'and tapped while play is held it is the same jump to the bit on the next frame made, stepped or let go, by the keys or by the panel; no key, no jump');
}
{
  const c = new PlayClock();
  let told = 0;
  c.onChange = () => void told++;
  ok(c.setSlow(0.4).length === 0 && c.rate === 1 && c.slow === 0.4, 'the slider moved at full speed keeps its number and slows nothing');
  c.slowMotion(true);
  ok(c.rate === 0.4 && c.setSlow(0.01).length === 1 && c.rate === PLAY_SLOWEST && c.slow === PLAY_SLOWEST, `slow motion on takes it, and a move takes hold at once, held to ${PLAY_SLOWEST}`);
  c.setSlow(1);
  ok(!c.slowed && c.slowMotion(true).length === 1 && c.rate === 1, 'at one it is full speed, and says so when slow motion is asked for');
  ok(c.setSlow(Number.NaN).length === 1 && c.slow === 1, 'and a number that is none is refused');
  const n = told;
  c.hold();
  c.hold();
  c.letGo();
  c.letGo();
  ok(told === n + 2, 'the screen\'s line is told of a change, and of nothing that is none');
}

// ---- 4. everything that ends it --------------------------------------------------------------------------------------------------
{
  ok(playBar(false, false, false, false) === '', 'alone in a world play may be slowed and held');
  const each = [playBar(true, false, false, false), playBar(false, true, false, false), playBar(false, false, true, false), playBar(false, false, false, true)];
  ok(each.every((w) => w.length > 5) && new Set(each).size === 4, `a server, another player, a death and a journey each forbid it, in words of their own (${each.join('; ')})`);
  for (const why of each) {
    const c = new PlayClock();
    c.setSlow(0.2);
    c.slowMotion(true);
    c.hold();
    c.step();
    if (why) c.reset();
    if (c.on || c.rate !== 1 || c.steps !== 0 || c.held) throw new Error('not let go');
  }
  ok(true, 'and each puts play back to full speed with nothing held and no step waiting');
  const bar = /private playBarNow\(\): string \{\n\s*return playBar\(([^\n]*)\);\n/.exec(main)?.[1] ?? '';
  ok(bar === "sharedClock.where !== 'off' || this.net.online, this.remotes.count > 0, this.dying, this.traveling || !this.started || !this.inWorld || !!this.scene3d", `the game asks it of the server's clock and its line, the other players, the death and every way out of the world (${bar})`);
  const guard = /private guardPlay\(\): void \{\n([\s\S]*?)\n {2}\}/.exec(main)?.[1] ?? '';
  ok(/const why = this\.playBarNow\(\);\n\s*if \(!why\) return;\n\s*PLAY\.reset\(\);\n\s*this\.messages\.system\(/.test(guard), 'and what forbids it while it is on puts it back and says so');
}

// ---- 5. the loop's own lines -----------------------------------------------------------------------------------------------------
{
  const loop = main.slice(main.indexOf('    const step = () => {\n      const tFrame = performance.now();'));
  const at = (s: string) => {
    const i = loop.indexOf(s);
    if (i < 0) throw new Error(`the loop has no line ${s}`);
    return i;
  };
  const guard = at('if (PLAY.on) this.guardPlay();');
  const dt = at('let dt = Math.min(0.05, rawDt) * PLAY.rate;');
  const broken = at('if (this.physicsFailed) {');
  const held = at('if (PLAY.held) {');
  const report = at('perf.frameStart(tFrame);');
  ok(guard < dt && dt < broken && broken < held && held < report, "the loop asks whether play may still be slowed before it reckons its step, and holds beside the broken physics' way out, before the frame report's frame");
  const block = loop.slice(held, report).replace(/\s*\/\/[^\n]*/g, '');
  ok(/if \(!PLAY\.through\(input, this\.menu\.open, rawDt > 0\)\) \{\n\s*if \(PLAY\.menuKey\) this\.debugMenu\.toggle\(\);\n\s*perf\.heldFrame\(tFrame\);\n\s*this\.world\.programs\.tick\(performance\.now\(\)\);\n\s*return;\n\s*\}/.test(block), "a held frame opens the debug menu if its key was pressed, tells the frame report and the program queue, and is over");
  ok(!block.includes('endFrame') && block.includes('if (PLAY.stepped && PLAY.sixtieth) dt = this.lastDt = PLAY_SIXTIETH;'), "it never ends the input's frame, so play's presses wait; and a step of a sixtieth is the loop's own step");
  const between = loop.slice(at('this.lastRawDt = rawDt;'), held);
  ok(!/this\.world\.update|player\.update|physics\.step|renderer\.render|stepNet/.test(between), 'nothing of play runs between the step reckoned and the hold');
  ok(/if \(import\.meta\.env\.DEV \|\| PLAY\.on\) this\.playKeys\(input\);/.test(loop), "the play clock's keys are the dev server's, and anybody's once play is slowed from the debug menu's buttons");
  ok((['playHold', 'playStep', 'playSlow'] as const).every((a) => DEV_ONLY_ACTIONS.has(a)) && DEFAULT_BINDINGS.playHold[0] === 'Numpad8' && DEFAULT_BINDINGS.playStep[0] === 'Numpad9' && DEFAULT_BINDINGS.playSlow[0] === 'Numpad7', 'the hold on 8, the step on 9 and slow motion on 7 of the numeric pad');
  const perfSrc = read('src/core/perf.ts');
  ok(/function heldFrame\(now: number\): void \{\n\s*if \(PERF\.lastStartAt >= 0\) PERF\.lastStartAt = now;\n\}/.test(perfSrc), 'the frame report counts nothing of a held frame and measures the next interval from it');
  // `__debug.advance`, which steps play for the console and the bench, knows nothing of it.
  const old = oldTexts(['src/main.ts'], BASE)?.get('src/main.ts');
  const advance = (t: string) => /\n {6}advance: [\s\S]*?\n {6}\},\n/.exec(t)?.[0] ?? '';
  ok(advance(main).length > 100 && !advance(main).includes('PLAY') && (!old || advance(old) === advance(main)), "`__debug.advance` is as it was, to the letter");
}

console.log(`playClock: ${checks} checks passed`);
