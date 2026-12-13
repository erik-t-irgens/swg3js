// The movement pass, wave 1 (the inspector's climbing channel, Q28): what a climb holds, drawn into the debug lines
// (src/core/debugLines.ts) in the physics frame: the lip held or aimed at (its edge point and outward normal in `hot`, the hands'
// line along it in `accent`), each hand's grip target marked by how much of it is in (`good` whole, `warn` part way), the
// feet's wall (its point and normal in `muted`) and the wall climb's holds (`component` held, `warn` reaching). Reads only: it
// writes nothing of the climb's, and it is called only while the channel is on.
import { DCOL, type DebugLines } from '../core/debugLines.ts';
import type { ClimbHolds } from './climbHolds.ts';
import { LEDGE_NONE } from './ledge.ts';

/** What is read of the ledge (src/player/ledge.ts's `LedgeHang`). */
export interface ClimbDrawLedge {
  readonly phase: number;
  readonly lip: { readonly ex: number; readonly ey: number; readonly ez: number; readonly nx: number; readonly nz: number };
  readonly lineX: number;
  readonly lineY: number;
  readonly lineZ: number;
  readonly lineTx: number;
  readonly lineTz: number;
  readonly lineSlope: number;
}
/** And of the limbs' solve (src/player/limbPlace.ts's `LimbPlace`). */
export interface ClimbDrawLimbs {
  readonly hand: Float64Array;
  readonly handW: Float64Array;
  readonly wall: Float64Array;
  readonly wallW: number;
}

/** How far the hands' line is drawn either side of its point, metres; how long a normal is drawn. */
const LINE_HALF = 0.6;
const NORMAL = 0.3;

export function drawClimb(d: DebugLines, L: ClimbDrawLedge, lp: ClimbDrawLimbs, holds: ClimbHolds | null): void {
  if (L.phase !== LEDGE_NONE) {
    const lip = L.lip;
    d.ax = lip.ex;
    d.ay = lip.ey;
    d.az = lip.ez;
    d.c = DCOL.hot;
    d.r = 0.05;
    d.cross();
    d.ax = lip.ex;
    d.ay = lip.ey;
    d.az = lip.ez;
    d.bx = lip.ex + lip.nx * NORMAL;
    d.by = lip.ey;
    d.bz = lip.ez + lip.nz * NORMAL;
    d.seg();
    d.ax = L.lineX - L.lineTx * LINE_HALF;
    d.ay = L.lineY - L.lineSlope * LINE_HALF;
    d.az = L.lineZ - L.lineTz * LINE_HALF;
    d.bx = L.lineX + L.lineTx * LINE_HALF;
    d.by = L.lineY + L.lineSlope * LINE_HALF;
    d.bz = L.lineZ + L.lineTz * LINE_HALF;
    d.c = DCOL.accent;
    d.seg();
  }
  const h = lp.hand;
  const hw = lp.handW;
  for (let k = 0; k < 2; k++) {
    if (!(hw[k] > 0)) continue;
    d.ax = h[k * 3];
    d.ay = h[k * 3 + 1];
    d.az = h[k * 3 + 2];
    d.c = hw[k] >= 0.99 ? DCOL.good : DCOL.warn;
    d.r = 0.04;
    d.cross();
  }
  if (lp.wallW > 0) {
    const w = lp.wall;
    d.ax = w[0];
    d.ay = w[1];
    d.az = w[2];
    d.c = DCOL.muted;
    d.r = 0.05;
    d.cross();
    d.ax = w[0];
    d.ay = w[1];
    d.az = w[2];
    d.bx = w[0] + w[3] * NORMAL;
    d.by = w[1] + w[4] * NORMAL;
    d.bz = w[2] + w[5] * NORMAL;
    d.seg();
  }
  if (holds) {
    for (let i = 0; i < holds.on.length; i++) {
      if (!holds.on[i] && !holds.moving[i]) continue;
      d.ax = holds.at[i * 3];
      d.ay = holds.at[i * 3 + 1];
      d.az = holds.at[i * 3 + 2];
      d.c = holds.on[i] ? DCOL.component : DCOL.warn;
      d.r = 0.035;
      d.cross();
    }
  }
}
