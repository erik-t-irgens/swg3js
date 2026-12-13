// The movement pass, wave 1 (Q2, the climb-up jitter): the top-out record. Through a climb up onto a top and the two seconds
// after it, frame by frame, each ease that ends there and what the eye is shown: the climb's line-up offset going out and the
// share of it the figure keeps (`standKeep`), the crouch it ends in coming on, the feet's placement and the hips' line easing in
// from nothing, the camera's climbing follow and its lag, and where the drawn pelvis and the camera stand. Measured only: it
// reads the game's own objects and changes nothing, and wave 4 reads what it wrote to mend the hand-overs it shows.
//
// Kept rows in one array, written a frame at a time through fields and read off once a record is over (its text is made then,
// never in a frame). The game's frame loop and the node test feed it the same way (`frame`), with the same objects.
import { LEDGE_MOVE, LEDGE_NONE } from './ledge.ts';

/** The record's columns, in its rows' order. */
export const TOP_OUT_COLUMNS = Object.freeze([
  't', // seconds since the climb up began
  'dt', // the frame's step, seconds
  'phase', // the ledge's phase: 0 none, 1 hanging, 2 a move
  'keep', // the share of the climb's line-up the figure keeps (`standKeep`: 1, out to 0 over the crossfade into the crouch)
  'offX', // the climb's drawn offset, the body's frame, metres (eased out after the stand)
  'offY',
  'offZ',
  'crouched', // the ledge keeps the body crouched after the stand (`keepCrouched`)
  'crouch', // the crouch clip's weight as the rig plays it (0 to 1)
  'feetW', // the feet's placement weight (0 to 1, eased in over `ik.ease`)
  'hipsW', // the hips on their line (0 to 1, eased over `ik.hipEase`)
  'drop', // the pelvis's drop the feet ask, metres
  'camOn', // the camera's climbing follow is what the chase follows
  'camLag', // how far that follow is behind the place it follows, metres
  'bodyX', // the body (the capsule's feet), the physics frame
  'bodyY',
  'bodyZ',
  'pelvisX', // the drawn pelvis (the skeleton's root joint), the world's frame
  'pelvisY',
  'pelvisZ',
  'camX', // the camera, the world's frame
  'camY',
  'camZ',
] as const);
const COLS = TOP_OUT_COLUMNS.length;
/** The most frames one record holds: a climb up and its two seconds after, at 240 a second, twice over. */
export const TOP_OUT_ROWS = 2048;
/** How long after the stand the record goes on, seconds. */
export const TOP_OUT_TAIL = 2;

/** What the record reads of the ledge (src/player/ledge.ts's `LedgeHang`). */
export interface TopOutLedge {
  readonly phase: number;
  readonly offX: number;
  readonly offY: number;
  readonly offZ: number;
  readonly keepCrouched: boolean;
  readonly lastLetGo: string;
  readonly move: { readonly kind: string };
  keepOut(): void;
  readonly keepV: number;
}
/** Of the feet (src/player/footIk.ts's `FootIk`). */
export interface TopOutFeet {
  readonly weight: number;
  readonly hipW: number;
  readonly drop: number;
}
/** Of the camera's climbing follow (src/player/climbCam.ts's `ClimbCamFollow`). */
export interface TopOutFollow {
  readonly on: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly tx: number;
  readonly ty: number;
  readonly tz: number;
}
/** A point. */
export interface TopOutPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Idle (listening for a climb up), recording one, recording the stand's tail, and over (held until the next climb up). */
export const REC_IDLE = 0;
export const REC_CLIMB = 1;
export const REC_TAIL = 2;
export const REC_DONE = 3;

export class TopOutRecord {
  readonly rows = new Float64Array(TOP_OUT_ROWS * COLS);
  /** Rows written. */
  n = 0;
  state = REC_IDLE;
  /** Records finished since made (a reader redraws when it moves on). */
  done = 0;
  /** How the last record ended: 'stood' (onto its top), 'let go' (the climb up did not end on a top), 'full' (rows ran out). */
  how = '';
  /** Seconds since the climb up began, and since the stand. (Fractions.) */
  t = 0.5;
  tail = 0.5;
  /** The frame's own, written before `frame`: its step (seconds) and the crouch clip's weight. (Fractions.) */
  dt = 0.5;
  crouch = 0.5;

  constructor() {
    this.t = 0;
    this.tail = 0;
    this.dt = 0;
    this.crouch = 0;
  }

  /** Listening again from nothing (the record held is let go). */
  reset(): void {
    this.state = REC_IDLE;
    this.n = 0;
  }

  /**
   * A frame, after the body, the figure and the camera have all been placed (what is drawn): a climb up begun starts a record,
   * and every frame of it and of the `TOP_OUT_TAIL` seconds after its stand is a row.
   */
  frame(L: TopOutLedge, feet: TopOutFeet, follow: TopOutFollow, body: TopOutPoint, pelvis: TopOutPoint, cam: TopOutPoint): void {
    const climbing = L.phase === LEDGE_MOVE && L.move.kind === 'climb';
    if (this.state === REC_IDLE || this.state === REC_DONE) {
      if (!climbing) return;
      this.state = REC_CLIMB;
      this.n = 0;
      this.t = 0;
      this.tail = 0;
    } else {
      this.t += this.dt;
      if (this.state === REC_TAIL) {
        // (The stand's own frame is the tail's nought: its last row stands `TOP_OUT_TAIL` after it.)
        this.tail += this.dt;
        if (this.tail > TOP_OUT_TAIL + 1e-9) {
          this.end('stood');
          return;
        }
      } else if (L.phase === LEDGE_NONE) {
        if (L.lastLetGo === 'climbed up') {
          this.state = REC_TAIL;
          this.tail = 0;
        } else {
          this.end('let go');
          return;
        }
      } else if (!climbing) {
        // (Back to a hang: a climb up that went no further.)
        this.end('let go');
        return;
      }
    }
    if (this.n >= TOP_OUT_ROWS) {
      this.end('full');
      return;
    }
    L.keepOut();
    const r = this.rows;
    const o = this.n * COLS;
    r[o] = this.t;
    r[o + 1] = this.dt;
    r[o + 2] = L.phase;
    r[o + 3] = L.keepV;
    r[o + 4] = L.offX;
    r[o + 5] = L.offY;
    r[o + 6] = L.offZ;
    r[o + 7] = L.keepCrouched ? 1 : 0;
    r[o + 8] = this.crouch;
    r[o + 9] = feet.weight;
    r[o + 10] = feet.hipW;
    r[o + 11] = feet.drop;
    r[o + 12] = follow.on ? 1 : 0;
    if (follow.on) {
      const dx = follow.x - follow.tx;
      const dy = follow.y - follow.ty;
      const dz = follow.z - follow.tz;
      r[o + 13] = Math.sqrt(dx * dx + dy * dy + dz * dz);
    } else r[o + 13] = 0;
    r[o + 14] = body.x;
    r[o + 15] = body.y;
    r[o + 16] = body.z;
    r[o + 17] = pelvis.x;
    r[o + 18] = pelvis.y;
    r[o + 19] = pelvis.z;
    r[o + 20] = cam.x;
    r[o + 21] = cam.y;
    r[o + 22] = cam.z;
    this.n++;
  }

  private end(how: string): void {
    this.state = REC_DONE;
    this.how = how;
    this.done++;
  }

  /** One value: row `i`'s column `c` (a column's index in `TOP_OUT_COLUMNS`). */
  at(i: number, c: number): number {
    return this.rows[i * COLS + c];
  }

  /** The record as text: a header of the columns, then a row a frame, tab-separated, to 5 places (made on asking, never in a frame). */
  text(): string {
    const lines = [TOP_OUT_COLUMNS.join('\t')];
    for (let i = 0; i < this.n; i++) {
      const row: string[] = [];
      for (let c = 0; c < COLS; c++) row.push(Number(this.rows[i * COLS + c].toFixed(5)).toString());
      lines.push(row.join('\t'));
    }
    return lines.join('\n');
  }

  /**
   * The record's steps: each column's largest change in one frame against its frames either side, the frame it is at, and
   * how much bigger it is than the larger of its neighbours' (where a hand-over pops). The pelvis's and the camera's are
   * measured as one point's move. Made on asking.
   */
  steps(): { column: string; at: number; t: number; step: number; around: number }[] {
    const out: { column: string; at: number; t: number; step: number; around: number }[] = [];
    const move = (i: number, c: number): number => {
      if (c === 17 || c === 20) {
        const dx = this.at(i, c) - this.at(i - 1, c);
        const dy = this.at(i, c + 1) - this.at(i - 1, c + 1);
        const dz = this.at(i, c + 2) - this.at(i - 1, c + 2);
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
      return Math.abs(this.at(i, c) - this.at(i - 1, c));
    };
    const cols = [3, 4, 5, 6, 8, 9, 10, 11, 13, 17, 20];
    for (const c of cols) {
      let best = -1;
      let bestStep = 0;
      let bestAround = 0;
      for (let i = 2; i + 1 < this.n; i++) {
        const s = move(i, c);
        const around = Math.max(move(i - 1, c), move(i + 1, c));
        if (s - around > bestStep - bestAround) {
          best = i;
          bestStep = s;
          bestAround = around;
        }
      }
      const name = c === 17 ? 'pelvis' : c === 20 ? 'camera' : TOP_OUT_COLUMNS[c];
      out.push({ column: name, at: best, t: best >= 0 ? this.at(best, 0) : Number.NaN, step: bestStep, around: bestAround });
    }
    return out;
  }
}
