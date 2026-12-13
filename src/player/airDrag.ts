// The air's drag on a body in flight (the movement pass, wave 0b; his Q29 and Q30, the research's 2.21): quadratic, as real air
// drags, its strength `MOVE_TUNE.airDrag` (nought today, exactly as before) and the speed a fall tops out at `MOVE_TUNE.airTerminal`.
// It is stepped by halves: half of the step's gravity, the drag's own exact step (a speed s becomes s / (1 + k s dt), the
// direction kept), the other half; the body moves at the step's average speed (the jump's mend), so a fall tops out at the same
// speed at every frame rate, sqrt(g/k + (g dt / 2)^2), 2.3 mm/s over the dial at 20 fps. At nought every caller takes gravity
// whole, bit for bit as before the drag was written. Jedi Academy's own rules (`jkaMove.ts`), the plain profile and the
// grapple's swing and let-go (both ride the profile's gravity, `player.ts`) take it in the frame; the bars', the poles' and the
// ropes' let-go flights on their own fixed steps (`flightStep`). The aimed hops of the ledges keep their arcs (each is fitted to
// land on its hold). Pure, and numbers cross no call: the asks and answers are kept records (`AIR`, `FLIGHT`).
import { MOVE_TUNE } from '../anim/moveTune.ts';

/** The air step's ask: gravity along minus y, the drag's strength per unit of length (nought: none) and the step's time. */
export const AIR = { g: 0, k: 0, dt: 0 };

/**
 * `AIR.k` for a body under gravity `AIR.g` (metres a second squared), per metre: `airDrag` times g over `airTerminal` squared,
 * so at strength 1 a fall tops out at the terminal speed, at strength s at the terminal speed over the root of s. Nought while
 * the dial is (or the terminal speed is not a speed).
 */
export function airDragSet(): void {
  const s = MOVE_TUNE.airDrag;
  const vt = MOVE_TUNE.airTerminal;
  AIR.k = s > 0 && vt > 0 && AIR.g > 0 ? (s * AIR.g) / (vt * vt) : 0;
}

/** The speed a fall tops out at under gravity `g` with drag `k` on steps of `dt`: sqrt(g/k + (g dt / 2)^2). Infinity with none. */
export function terminalSpeed(g: number, k: number, dt: number): number {
  if (!(k > 0)) return Infinity;
  const half = 0.5 * g * dt;
  return Math.sqrt(g / k + half * half);
}

/**
 * One step of the air on the velocity held in `v` (in the units `AIR` is in: k per unit of length), as `AIR` asks: half the
 * gravity, the drag's exact step, the other half. Only for a drag over nought; with none the caller takes gravity whole.
 */
export function dragStep(v: { x: number; y: number; z: number }): void {
  const half = 0.5 * AIR.g * AIR.dt;
  v.y -= half;
  const s = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  const f = 1 / (1 + AIR.k * s * AIR.dt);
  v.x *= f;
  v.y *= f;
  v.z *= f;
  v.y -= half;
}

/** `flightStep`'s ask and answer: the velocity at the step's start in (`vx`, `vy`, `vz`), at its end out, and the step's way. */
export const FLIGHT = { vx: 0, vy: 0, vz: 0, dx: 0, dy: 0, dz: 0 };
const fv = { x: 0, y: 0, z: 0 };

/**
 * One fixed step of a climbing let-go's flight (the bars', the poles', the ropes') under `AIR` (k over nought): the velocity in
 * `FLIGHT` stepped as `dragStep` steps it, and the way the step's average speed over the step. With no drag the flights keep
 * their own parabola's step.
 */
export function flightStep(): void {
  const vx = FLIGHT.vx;
  const vy = FLIGHT.vy;
  const vz = FLIGHT.vz;
  fv.x = vx;
  fv.y = vy;
  fv.z = vz;
  dragStep(fv);
  const h = AIR.dt;
  FLIGHT.vx = fv.x;
  FLIGHT.vy = fv.y;
  FLIGHT.vz = fv.z;
  FLIGHT.dx = 0.5 * (vx + fv.x) * h;
  FLIGHT.dy = 0.5 * (vy + fv.y) * h;
  FLIGHT.dz = 0.5 * (vz + fv.z) * h;
}
