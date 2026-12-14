// Movement wave 0, part 0d: the step-up's two numbers as dials, shipped at what the game always had.
//
// A body on its feet climbs a riser up to the step's height by itself: the character controller's own step-up
// (`enableAutostep`, which also asks for a tread at least as deep as the tread number on top of the riser) and, over it,
// the step-slide of Stairs II (`StepUp` in `stepUp.ts`, Jedi Academy's own `PM_StepSlideMove`), which climbs every riser
// up to the height at every frame rate and calls anything taller a wall. Both were 0.5 m and 0.2 m written in place
// (`Player.makeBody`, the grapple's harness, the fighters' `FIGHTER_BODY`); now every one of them reads this table, so the
// owner moves the step for the player and the fighters at once (his Q13: "a slider for the highest step and one for the
// tread"; some bazaar squares have a floor step over 0.5 m, found later).
//
// Who reads the height: the controller's step-up (the player's, in the world and in a ship's room; the harness's; every
// fighter's, `applyBody`), the step-slide's casts and its wall (`StepUp`), the house placer's door note (`doorNote`: a door
// higher than a step takes a jump), and the vault, whose lowest top is never under the step (`MOVE_TUNE.vaultLow`: what the
// feet climb is no vault, so no band is both stepped and vaulted). Who does not, on purpose: the mobiles' own step-up
// (`STEP_TUNE.most` in `src/world/mobiles/stepUp.ts`) and the outdoor navigation grid (`AUTOSTEP` in
// `src/world/nav/gridRules.ts`), which stay at 0.5 (the brief's question 5: creatures do not take bazaar-height steps), and
// the grid's number is baked into every converted grid, so moving it needs a re-bake; and the drawn body's most lag over a
// step (`stairs.lagMost`, 0.5), a dial of its own. (A riser taller than the stairs rule's `riserMax`, 0.422 m, lifts the
// drawn figure by nearly its whole height in one frame, at the shipped 0.5 as with the step raised, whatever `lagMost`
// says: measured in this part, its cause left for its own part.)
//
// Pure: nothing of the page and nothing of the engine, so a node test moves the very table.

/**
 * The step-up as the owner sets it. Its setter writes the register below, and every frame's reader reads the register
 * (`STEP_UP_REG`), never this table.
 */
export const STEP_UP = {
  /**
   * The tallest riser a body on its feet climbs without a jump, metres. Ships at 0.5, the height the game always had (the
   * controller's step-up since the first character controller, and Stairs II's wall). Some bazaar squares have a floor step
   * over it (his Q13); his to raise. Its range is provisional, 0.3 to 0.8, until the squares are named and measured, and
   * then it ranges over them: 0.8 is about the plain jump's own height (`JUMP_APEX`, 0.80 m), past which stepping would beat
   * jumping.
   */
  height: 0.5,
  /**
   * The least tread on top of a riser the controller's own step-up needs before it lifts the body, metres. Ships at 0.2,
   * the game's own. Narrower treads were once found to stall a walk against the riser (the movement lesson on stairs:
   * 0.25/0.18 and 0.30/0.22 flights, cured at 0.05) before Stairs II's step-slide took over the climb; his to move, down to
   * 0.01 (the brief's range: never nought, so the engine is always handed some tread) and up to 0.4.
   */
  tread: 0.2,
};

/** The dials' ranges on the debug menu's sliders, metres (the height's provisional until the bazaar squares are measured). */
export const STEP_UP_RANGE = {
  height: { min: 0.3, max: 0.8 },
  tread: { min: 0.01, max: 0.4 },
} as const;

/**
 * The register, written only by the setter: [0] the height, [1] the tread, metres. A kept array of doubles: a fraction read
 * out of a record where a frame reads it can be boxed there, and an element of a `Float64Array` is a plain double wherever
 * it is read (as the air's drag's register, `AIR_DRAG_INV`).
 */
export const STEP_UP_REG = new Float64Array(2);

function writeRegister(): void {
  STEP_UP_REG[0] = STEP_UP.height;
  STEP_UP_REG[1] = STEP_UP.tread;
}
writeRegister();

/**
 * What runs when the step moves (the game's: the player's controllers and every fighter's set to it, `main.ts`). A
 * controller's step-up is the engine's own state, set when a body is made, so a dial that moved only the table would reach
 * only bodies made afterwards.
 */
const MOVED: (() => void)[] = [];

/** Run `f` whenever the step-up is tuned or reset. */
export function onStepUp(f: () => void): void {
  MOVED.push(f);
}

function moved(): void {
  for (const f of MOVED) f();
}

/**
 * Set the step: `{ height: 0.6 }`, `{ tread: 0.1 }` or both. Words for anything refused (a number outside its range or
 * not finite, a key it does not have); what is refused is left as it was.
 */
export function tuneStepUp(patch: unknown): string[] {
  const words: string[] = [];
  if (patch === null || typeof patch !== 'object') return ['stepUp: the tune is a record, as { height: 0.6, tread: 0.2 } (metres)'];
  for (const [key, v] of Object.entries(patch as Record<string, unknown>)) {
    if (key !== 'height' && key !== 'tread') {
      words.push(`stepUp: there is no '${key}' (its numbers are height, the tallest riser climbed, and tread, the least tread on top of one, in metres)`);
      continue;
    }
    const r = STEP_UP_RANGE[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < r.min || v > r.max) {
      words.push(`stepUp: ${key} is metres from ${r.min} to ${r.max}; ${String(v)} refused`);
      continue;
    }
    STEP_UP[key] = v;
  }
  writeRegister();
  moved();
  return words;
}

/** The step as shipped: 0.5 m with a 0.2 m tread. */
export function resetStepUp(): void {
  STEP_UP.height = 0.5;
  STEP_UP.tread = 0.2;
  writeRegister();
  moved();
}
