// Movement wave 0, part 0d: the step-up's two numbers as the owner's dials (`src/player/stepUpTune.ts`, `stepUpDials.ts`),
// on the real Rapier through the player's own movement (the grapple harness, `grappleBody.ts`):
//  1. the table: it ships at the game's own 0.5 m with a 0.2 m tread, its register mirrors it, anything outside its range,
//     not a finite number or not one of its keys is refused out loud and left as it was, a reset puts it back, and whatever
//     waits on it (the game: the figure's and the fighters' controllers) is told each time it moves;
//  2. the debug menu's dials set the very table, and the line they copy out is `__debug.stepUp`'s own argument;
//  3. every reader follows the dial: the harness's controller (as `Player.makeBody`'s), a fighter's (`applyBody`), the house
//     placer's door note and the vault's lowest top (a 0.6 m obstacle sprinted at is vaulted at 0.5 and stepped onto at 0.7,
//     never both); while the mobiles' own step-up and the navigation grid keep 0.5 (the brief's question 5), and the drawn
//     body's most lag over a step stays its own dial;
//  4. what only the game hands over, pinned as text: the player's live apply on both its bodies, the app's wiring of it and
//     of every fighter's, and the fighters' own;
//  5. at the dials' defaults the body is 77d82d8's own (the code before the part, out of git: the harness, the step-slide and
//     the vault named, every other file today's), frame for frame by Object.is at 30, 60, 144 and 240 frames a second, up and
//     down stairs at a walk, a jog and a run, against a riser over the step, and over the vault's obstacles.
//
// Run: node tools/swg/tests/stepUpDials.test.ts (SWG3JS_NO_OLD=1 skips 5's comparison, which needs git's history)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as Today from './grappleBody.ts';
import { JKA_RUN, flight } from './stairsWaveBody.ts';
import { REPO, loadOldMany } from './oldModules.ts';
import { STEP_UP, STEP_UP_RANGE, STEP_UP_REG, onStepUp, resetStepUp, tuneStepUp } from '../../../src/player/stepUpTune.ts';
import { STEP_UP_DIALS, stepUpDialsFor } from '../../../src/player/stepUpDials.ts';
import { allDials, movedLine, resetDials, type NumberDial } from '../../../src/ui/dials.ts';
import { applyBody } from '../../../src/world/fighterStance.ts';
import { doorNote } from '../../../src/world/housePlace.ts';
import { STEP_TUNE } from '../../../src/world/mobiles/stepUp.ts';
import { AUTOSTEP } from '../../../src/world/nav/gridRules.ts';
import { DrawnHeight, DrawnIn } from '../../../src/anim/drawnHeight.ts';
import { LOCO_TUNE } from '../../../src/anim/locoTune.ts';
import { MOVE_TUNE } from '../../../src/anim/moveTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const text = (rel: string) => readFileSync(join(REPO, rel), 'utf8').replace(/\r\n/g, '\n');
type Harness = typeof import('./grappleBody.ts');

/** The code before the part: 0c's commit. */
const BEFORE_0D = '77d82d8';

// ---- 1. the table ------------------------------------------------------------------------------------------------------------
{
  ok(STEP_UP.height === 0.5 && STEP_UP.tread === 0.2, `ships at the game's own 0.5 m with a 0.2 m tread (${STEP_UP.height}, ${STEP_UP.tread})`);
  ok(STEP_UP_REG[0] === 0.5 && STEP_UP_REG[1] === 0.2, 'and its register holds the same');
  ok(STEP_UP_RANGE.height.min === 0.3 && STEP_UP_RANGE.height.max === 0.8 && STEP_UP_RANGE.tread.min === 0.01 && STEP_UP_RANGE.tread.max === 0.4, "its ranges: the height 0.3 to 0.8 m (provisional, until the bazaar squares are measured), the tread 0.01 to 0.4 m (the brief's)");
  let told = 0;
  onStepUp(() => told++);
  const w1 = tuneStepUp({ height: 0.64, tread: 0.11 });
  ok(w1.length === 0 && STEP_UP.height === 0.64 && STEP_UP.tread === 0.11 && STEP_UP_REG[0] === 0.64 && STEP_UP_REG[1] === 0.11 && told === 1, `a tune moves both, the register with them, and tells whatever waits on it (${STEP_UP_REG[0]}, ${STEP_UP_REG[1]}, told ${told})`);
  const w2 = tuneStepUp({ height: 0.9, tread: -1, riser: 0.4 });
  ok(w2.length === 3 && STEP_UP.height === 0.64 && STEP_UP.tread === 0.11 && w2.some((w) => w.includes("no 'riser'")) && w2.some((w) => w.includes('height is metres from 0.3 to 0.8')), `outside its range or not its key: refused out loud and left as it was (${w2.join(' / ')})`);
  const w3 = tuneStepUp({ height: Number.NaN, tread: '0.1' });
  ok(w3.length === 2 && STEP_UP.height === 0.64 && STEP_UP.tread === 0.11, 'not a finite number: refused');
  ok(tuneStepUp(0.6).length === 1 && tuneStepUp(null).length === 1 && STEP_UP.height === 0.64, 'not a record: refused, with the form it takes');
  resetStepUp();
  // (Told once a record handed in, whatever of it was refused, and once a reset: four here. A tune that is no record is
  // refused before anything is written, and tells nothing.)
  ok(STEP_UP.height === 0.5 && STEP_UP.tread === 0.2 && STEP_UP_REG[0] === 0.5 && STEP_UP_REG[1] === 0.2 && told === 4, `a reset puts both back and tells it again (told ${told})`);
}

// ---- 2. the dials --------------------------------------------------------------------------------------------------------------
{
  ok(stepUpDialsFor('stepUp') === STEP_UP_DIALS && stepUpDialsFor('airDrag') === null, "the debug menu finds the dials under `stepUp` and nowhere else");
  const dials = allDials(STEP_UP_DIALS) as NumberDial[];
  const h = dials.find((d) => d.key === 'tune.height')!;
  const t = dials.find((d) => d.key === 'tune.tread')!;
  ok(dials.length === 2 && h.min === 0.3 && h.max === 0.8 && t.min === 0.01 && t.max === 0.4 && h.get() === 0.5 && t.get() === 0.2, 'two sliders, the height and the tread, on their ranges and at the shipped numbers');
  h.set(0.62);
  t.set(0.15);
  ok(STEP_UP.height === 0.62 && STEP_UP.tread === 0.15 && STEP_UP_REG[0] === 0.62, 'a slider moved sets the very table');
  ok(movedLine(STEP_UP_DIALS) === '__debug.stepUp({ tune: { height: 0.62, tread: 0.15 } })', `and the line it copies out is the helper's own argument (${movedLine(STEP_UP_DIALS)})`);
  resetDials(STEP_UP_DIALS);
  ok(STEP_UP.height === 0.5 && STEP_UP.tread === 0.2 && movedLine(STEP_UP_DIALS) === '', 'and a reset of the sliders puts the table back');
}

// ---- 3. every reader follows it ----------------------------------------------------------------------------------------------
{
  // The harness's controller, made as `Player.makeBody` makes the player's (pinned in 4).
  const p = await Today.makePhysics();
  const b0 = new Today.TestBody(p);
  tuneStepUp({ height: 0.7, tread: 0.1 });
  const b1 = new Today.TestBody(p);
  const f32 = Math.fround;
  ok(b0.controller.autostepMaxHeight() === f32(0.5) && b0.controller.autostepMinWidth() === f32(0.2), "a body made at the shipped dials: the controller's own step-up 0.5 m with a 0.2 m tread");
  ok(b1.controller.autostepMaxHeight() === f32(0.7) && b1.controller.autostepMinWidth() === f32(0.1) && b1.controller.autostepIncludesDynamicBodies() === true, 'one made with them moved: the dials (0.7, 0.1), dynamic bodies still stepped onto');
  // A fighter's controller is set by `applyBody`, which reads the dials.
  const seen: number[] = [];
  const rec = { enableAutostep: (hh: number, ww: number) => seen.push(hh, ww), setMaxSlopeClimbAngle: () => {}, setMinSlopeSlideAngle: () => {}, enableSnapToGround: () => {}, setApplyImpulsesToDynamicBodies: () => {}, setCharacterMass: () => {} };
  applyBody(rec);
  ok(seen[0] === 0.7 && seen[1] === 0.1, `a fighter's controller: the same (${seen.join(', ')})`);
  // The house placer's door: a step the feet climb says nothing.
  ok(doorNote(0.65) === null && !!doorNote(0.75), "the door's note: a 0.65 m door is a step under a 0.7 m dial and says nothing, 0.75 needs a jump");
  // The mobiles and the grid do not follow.
  ok(STEP_TUNE.most === 0.5 && AUTOSTEP === 0.5, "the mobiles' own step-up and the navigation grid keep 0.5 (the brief's question 5; the grid is baked)");
  // Nor does the drawn body's most lag over a step, which is a dial of its own (`stairs.lagMost`, 0.5, "the autostep's
  // height"). Held here so the choice is seen: the drawn ease's own lag over a 0.68 m riser is 0.5 under a 0.7 dial. (In a
  // walk a riser over the stairs rule's `riserMax`, 0.422 m, lifts the drawn figure by nearly its whole height in a frame at
  // the shipped step as at a raised one, whatever this dial says: the part's tall-step measure, its cause left for its own
  // part.)
  const d = new DrawnHeight();
  const f = new DrawnIn();
  f.dt = 1 / 60;
  f.dx = 0;
  f.dz = 0;
  f.askedY = 0;
  f.nx = 0;
  f.ny = 1;
  f.nz = 0;
  f.grounded = true;
  f.dy = 0.68;
  d.step(f, LOCO_TUNE.stairs);
  ok(LOCO_TUNE.stairs.lagMost === 0.5 && -d.offset === 0.5, `the drawn body's lag is its own dial's, not the step's: over a 0.68 m riser under a 0.7 m step it is held to ${LOCO_TUNE.stairs.lagMost} (${(-d.offset).toFixed(3)})`);
  resetStepUp();
  p.world.free();
}
{
  // The vault never starts under the step: a 0.6 m obstacle sprinted at is vaulted at the shipped 0.5 and stepped onto under
  // 0.7 (the course's own piece through its own harness, at every rate).
  const { vaultCourse } = await import('./climbVaultsBody.ts');
  const { RATES } = await import('./climbCourseBody.ts');
  const only = (id: string) => id === 'obstacle-0.6x0.8';
  const at5 = (await vaultCourse(RATES, only)).runs.filter((r) => r.pace === 'sprint');
  tuneStepUp({ height: 0.7 });
  const at7 = (await vaultCourse(RATES, only)).runs.filter((r) => r.pace === 'sprint');
  resetStepUp();
  ok(MOVE_TUNE.vaultLow === 0.5 && at5.length === RATES.length && at5.every((r) => r.counts.vaults + r.counts.dives === 1), `a 0.6 m obstacle sprinted at under the shipped 0.5 m step: vaulted at every rate (${at5.map((r) => r.clip).join(', ')})`);
  ok(at7.length === RATES.length && at7.every((r) => r.counts.vaults + r.counts.dives + r.counts.clambers === 0 && r.verdict === 'low' && r.highest > 0.55), `under a 0.7 m step: no vault ('${at7[0]?.verdict}'), stepped onto at every rate (the feet at most ${at7.map((r) => r.highest.toFixed(2)).join(', ')} m up), so no top is both`);
}

// ---- 4. what only the game hands over ------------------------------------------------------------------------------------------
{
  const player = text('src/player/player.ts');
  const makeBody = player.slice(player.indexOf('  private static makeBody('), player.indexOf('\n  }\n', player.indexOf('  private static makeBody(')));
  ok(makeBody.includes('controller.enableAutostep(STEP_UP_REG[0], STEP_UP_REG[1], true);'), "the player's body is made at the dials (`Player.makeBody`)");
  const apply = player.slice(player.indexOf('  applyStepUp(): void {'), player.indexOf('\n  }\n', player.indexOf('  applyStepUp(): void {')));
  ok(apply.includes('this.controller.enableAutostep(STEP_UP_REG[0], STEP_UP_REG[1], true);') && apply.includes('this.worldBody?.controller.enableAutostep(STEP_UP_REG[0], STEP_UP_REG[1], true);'), "and a live body's set again on both its bodies, the one in use and the world's kept while aboard (`Player.applyStepUp`)");
  const main = text('src/main.ts');
  ok(/onStepUp\(\(\) => \{\n\s*this\.player\.applyStepUp\(\);\n\s*this\.world\.npcs\?\.applyBodies\(\);\n\s*\}\);/.test(main), 'the app sets the figure and every fighter again whenever the dials move (`onStepUp`)');
  ok(main.includes('?? stepUpDialsFor(helper) ??') && main.includes('stepUp: (o: { tune?: unknown; reset?: boolean } = {}) => this.stepUpDebug(o),'), "the debug menu has the dials, and `__debug.stepUp` is the helper they copy out for");
  const npcs = text('src/world/npcs.ts');
  const own = npcs.slice(npcs.indexOf('  applyBodies(): void {'), npcs.indexOf('\n  }\n', npcs.indexOf('  applyBodies(): void {')));
  ok(own.includes('for (const n of this.npcs) applyBody(n.controller);'), 'every fighter out is set again by `applyBody` (`NpcManager.applyBodies`, the push\'s too)');
  ok(text('tools/swg/tests/grappleBody.ts').includes('controller.enableAutostep(STEP_UP_REG[0], STEP_UP_REG[1], true);'), "and the harness's body is made with the player's own line");
}

// ---- 5. at the defaults, 77d82d8's body frame for frame ------------------------------------------------------------------------
{
  const FPS = [30, 60, 144, 240] as const;
  const PACES = [0.65, 2, 3.5] as const;
  /** Up a flight of six risers and back down another, W held at a pace: every frame's place, velocity and footing. */
  const traceOf = async (H: Harness): Promise<string[]> => {
    const rows: string[] = [];
    for (const fps of FPS) {
      for (const [riser, way] of [[0.21, 1], [0.42, 1], [0.48, 1], [0.52, 1], [0.32, -1]] as const) {
        for (const speed of PACES) {
          const p = await H.makePhysics();
          flight(p as never, { tread: 0.315, riser, count: 6, x0: 2, way });
          p.stepOnce();
          const b = new H.TestBody(p);
          b.jka.forceLevel = 0;
          b.forward.set(1, 0, 0);
          b.right.set(0, 0, 1);
          b.place(0.8, way > 0 ? 0.02 : 6 * riser + 0.02, 0);
          b.speedScale = speed / JKA_RUN;
          b.key('KeyW', true);
          const dt = 1 / fps;
          const frames = Math.ceil((4.5 / speed + 1.5) * fps);
          for (let i = 0; i < frames; i++) {
            b.frame(dt);
            rows.push(`${fps} ${riser} ${way} ${speed} ${[b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z].map((v) => (Object.is(v, -0) ? '-0' : String(v))).join(' ')} ${b.grounded ? 1 : 0}`);
          }
          p.world.free();
        }
      }
    }
    return rows;
  };
  const now = await traceOf(Today);
  // The tune 77d82d8's step-up reads (its `step.rule`, at the 'mended' it shipped, taken out of today's in movement wave 0's
  // part 0e) out of git too: every other module today's, which reads the same numbers.
  const FILES = ['tools/swg/tests/grappleBody.ts', 'src/player/stepUp.ts', 'src/player/vault.ts', 'src/anim/locoTune.ts'];
  const old = await loadOldMany(FILES, ['tools/swg/tests/grappleBody.ts'], BEFORE_0D);
  if (old) {
    const then = await traceOf(old[0] as unknown as Harness);
    const at = now.findIndex((r, i) => r !== then[i]);
    ok(now.length === then.length && at < 0, `at the shipped dials the body is ${BEFORE_0D}'s own (its harness, step-slide and vault out of git), up and down stairs, into a riser over the step and back down, at a walk, a jog and a run at 30, 60, 144 and 240 frames a second (${now.length} frames, every number by Object.is)${at >= 0 ? `: frame ${at} is ${now[at]} against ${then[at]}` : ''}`);
    const { vaultCourse } = await import('./climbVaultsBody.ts');
    const { RATES } = await import('./climbCourseBody.ts');
    const only = (id: string) => id === 'obstacle-0.6x0.8' || id === 'obstacle-0.9x0.8';
    const a = await vaultCourse(RATES, only);
    const loaded = await loadOldMany([...FILES, 'tools/swg/tests/climbVaultsBody.ts', 'tools/swg/tests/climbCourseBody.ts'], ['tools/swg/tests/climbVaultsBody.ts'], BEFORE_0D);
    const b = await (loaded![0] as unknown as { vaultCourse: typeof vaultCourse }).vaultCourse(RATES, only);
    ok(a.digest === b.digest && a.plain === b.plain, `and the vault's own course pieces (0.6 and 0.9 m obstacles, every pace and rate) hash as ${BEFORE_0D}'s (${a.digest.slice(0, 16)})`);
  } else note(`git cannot hand over ${BEFORE_0D}'s files here: the comparison at the defaults is not run`);
}

console.log(`stepUpDials: ${checks} checks passed`);
