// Movement wave 0, part 0b2: the air's drag on a body in flight, shipped at nought (off) until the owner turns it on.
//
// Air slows a body moving through it as the square of its speed, so a fall gains speed ever more slowly and never passes a
// terminal speed, at which the drag equals the body's weight. That speed is the one dial here (`AIR_DRAG.terminal`, metres a
// second), so the drag's strength per metre is k = g / Vt² under the gravity in force (Jedi Academy's 20.32 m/s² on foot;
// the world's own under the 'swg' profile), and the drag's slowing is k·|v|·v, against the velocity, its direction kept.
//
// One step of it (`AirSplit.run`), ordered half the frame's gravity, the drag, the other half of gravity: the drag's own step
// is exact (a speed s under ds/dt = -k·s² alone is s / (1 + k·s·dt) a frame later), and the split between two halves of
// gravity holds the terminal speed at every frame rate (it settles at √(Vt² + (g·dt/2)²): 55.002 m/s at 20 frames a second
// for a dial of 55). The body then moves at the average of the frame's first and last velocity (part 0b1's move): the step's
// lift, `JkaMovement.moveLift`, is the vertical part of half the speed the frame lost, over the frame, and with drag on the
// level parts are `moveAddX` and `moveAddZ` beside it. With the dial at nought nothing here runs and every step takes the
// lines it took before this part, to the bit.
//
// It is off on the ground (the step takes no gravity there), in water (from the feet's first wetting; the swim takes no
// step at all), and in space, where a walker on a hull's surface room wears the boots and the body adrift in a suit takes no
// step; aboard a ship's rooms the body moves in the room's own frame, so it is the room's still air that drags it. It is
// against still air everywhere: the wind is not felt.
//
// Pure: no page and nothing of the game's, so a node test runs every piece of it.

/**
 * The air's drag, as the owner sets it. One number, so it is no part of `GRAPPLE_TUNE` (whose 127 keys `remoteRopes`
 * counts: a 128th boxes the hook's frame). Its setter writes the register below from it, and every flight that takes the
 * drag reads that register (`AIR_DRAG_INV`), never this table.
 */
export const AIR_DRAG = {
  /**
   * The fastest a body falls, metres a second; nought is off (k = 0, no drag at all), and it ships off (his answer to Q29:
   * the jump's mend lands first, the drag at nought, the top fall speed his dial). Proposed for when he turns it on: 55, the
   * research's figure for a person falling belly down (PHYSICS-NAV 2.8; a skydiver's 53 to 56). Real air at the game's doubled
   * gravity (Jedi Academy's 20.32 m/s², twice Earth's) would let the same body fall at 79 (a terminal speed goes as the root
   * of gravity: 55 × √(20.32 / 9.81)); 55 keeps the fall's top speed a person's. At 55 a plain jump peaks at 0.799 m where it
   * peaks at 0.804 without, a 16 m fall lands at 24.2 m/s where it lands at 25.5, and a fall reaches nine tenths of the top
   * speed after 4.0 s and 124 m.
   */
  terminal: 0,
};

/** The dial's range on the debug menu's slider, m/s (nought, off, at its foot). */
export const AIR_DRAG_RANGE = { min: 0, max: 150 };

/**
 * The drag's register, written only by the setter: [0] is 1 / Vt² (s²/m²), nought while the dial is off, so a step's
 * strength per metre is its gravity times this. A kept array of doubles: a fraction read out of a record at every step can
 * be boxed where the step reads it, and an element of a `Float64Array` is a plain double wherever it is read.
 */
export const AIR_DRAG_INV = new Float64Array(1);

function writeRegister(): void {
  const vt = AIR_DRAG.terminal;
  AIR_DRAG_INV[0] = vt > 0 ? 1 / (vt * vt) : 0;
}

/**
 * Set the drag: `{ terminal: 55 }` turns it on at a top fall speed of 55 m/s, `{ terminal: 0 }` turns it off. Words for
 * anything refused (a speed below nought, anything not a finite number, a key it does not have).
 */
export function tuneAirDrag(patch: unknown): string[] {
  const words: string[] = [];
  if (patch === null || typeof patch !== 'object') return ['airDrag: the tune is a record, as { terminal: 55 } (m/s; 0 is off)'];
  for (const [key, v] of Object.entries(patch as Record<string, unknown>)) {
    if (key !== 'terminal') {
      words.push(`airDrag: there is no '${key}' (its one number is terminal, the fastest fall in m/s)`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      words.push(`airDrag: terminal is a speed in m/s, 0 (off) or more; ${String(v)} refused`);
      continue;
    }
    AIR_DRAG.terminal = v;
  }
  writeRegister();
  return words;
}

/** The drag as shipped: off. */
export function resetAirDrag(): void {
  AIR_DRAG.terminal = 0;
  writeRegister();
}

/**
 * The drag's strength per metre under gravity `g` (m/s²): g / Vt², nought while off. For a solve or a report (the debug
 * helper's), never a frame's step: a number handed back by a call the compiler does not build in is a number made, so the
 * step and the ledges read the register in place.
 */
export function airDragK(g: number): number {
  return g * AIR_DRAG_INV[0];
}

/**
 * The launch speed straight up that rises `h` metres before it stops, under gravity `g` and drag `k` per metre: under drag
 * the rise from v0 is ln(1 + k·v0²/g) / 2k, so v0 = √((g/k)·(e^(2kh) − 1)). For the drag only (k above nought): a caller
 * with the drag off keeps its own √(2gh), as the ledges do, so that line is written once and the off path makes no call.
 */
export function riseSpeed(h: number, g: number, k: number): number {
  if (!(h > 0)) return 0;
  return Math.sqrt((g / k) * Math.expm1(2 * k * h));
}

/**
 * The seconds a fall from rest takes through `h` metres under gravity `g` and drag `k` per metre: under drag the distance
 * after t is ln cosh(t·√(g·k)) / k, so t = acosh(e^(kh)) / √(g·k) (written as log1p, so a short fall loses nothing to the
 * rounding near 1). For the drag only (k above nought), as `riseSpeed`: with it off the caller keeps its own √(2h/g).
 */
export function fallTime(h: number, g: number, k: number): number {
  if (!(h > 0)) return 0;
  const e = Math.expm1(k * h);
  return Math.log1p(e + Math.sqrt(e * (2 + e))) / Math.sqrt(g * k);
}

/**
 * One frame of gravity and the air's drag, in a kept record (every number in and out a field, so nothing crosses a call):
 * written `vx`, `vy`, `vz` (the velocity as the frame found it), `g` (gravity, straight down), `k` (the drag per unit of
 * length, in the velocity's own units) and `dt`, `run` leaves the velocity at the frame's end in `vx`, `vy`, `vz`, and in
 * `offX`, `offY`, `offZ` what the move adds to that end velocity over the frame so it moves at the frame's average (half
 * the speed the frame lost, times its seconds). Any units, so long as they agree: Jedi Academy's step runs it in its own.
 * Every field begins as a fraction, so each holds a double in place.
 */
export class AirSplit {
  vx = 0.5;
  vy = 0.5;
  vz = 0.5;
  g = 0.5;
  k = 0.5;
  dt = 0.5;
  offX = 0.5;
  offY = 0.5;
  offZ = 0.5;

  run(): void {
    const dt = this.dt;
    const h = 0.5 * this.g * dt;
    const x0 = this.vx;
    const y0 = this.vy;
    const z0 = this.vz;
    // Half the frame's gravity; then the drag over the whole frame, exact, its direction kept; then the other half.
    let y = y0 - h;
    const s = Math.sqrt(x0 * x0 + y * y + z0 * z0);
    const f = 1 / (1 + this.k * s * dt);
    const x = x0 * f;
    const z = z0 * f;
    y = y * f - h;
    this.vx = x;
    this.vy = y;
    this.vz = z;
    // The move at the average of the first and last velocity: the end velocity's move plus half what the frame lost.
    const half = 0.5 * dt;
    this.offX = (x0 - x) * half;
    this.offY = (y0 - y) * half;
    this.offZ = (z0 - z) * half;
  }
}
