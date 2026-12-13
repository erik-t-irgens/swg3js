// The movement pass, wave 1 (the panel's draw channels, Q28): one kept buffer of line segments that the feet, the climbing and the
// camera draw into while their channel is on, uploaded whole to one LineSegments the game built and warmed at load (main.ts's
// `debugLineObj`). Nothing here makes anything in a frame: the segments are written into two kept arrays through a pen of fields
// (so no number crosses a call), in palette colours read into a kept table when the palette is (never in a frame), and a frame
// that asks past the buffer's end drops the rest and counts them. With every channel off nothing calls in here at all.
//
// The points are written in whatever frame their writer works in (the feet's, the ledge's and the hands' are the physics frame,
// which aboard a ship's rooms is the room's own), and carried into the world's by `m` while `framed`, as the writer says.
import * as THREE from 'three';
import { PALETTE_NAMES, colourHex } from './palette.ts';

/**
 * The most segments one frame draws. The feet's rays are at most fourteen a leg and the hips' one, each with its hit mark of
 * three; the climbing's hands, holds and lip are a few dozen; the camera's a handful. Two thousand leaves room for all of them
 * many times over in one buffer of 48 KB a side.
 */
export const DEBUG_SEGMENTS = 2048;

/** The palette's names, as the channels' colour picks (`DebugLines.c`). */
export const DCOL = Object.freeze(
  PALETTE_NAMES.reduce(
    (acc, name, i) => {
      acc[name] = i;
      return acc;
    },
    {} as Record<(typeof PALETTE_NAMES)[number], number>,
  ),
);

const col = new THREE.Color();

export class DebugLines {
  /** The segments' ends (x, y, z, x, y, z each) and their colours (r, g, b at each end), the buffer the line object draws. */
  readonly pos = new Float32Array(DEBUG_SEGMENTS * 6);
  readonly col = new Float32Array(DEBUG_SEGMENTS * 6);
  /** Segments written this frame. */
  n = 0;
  /** Segments asked for past the buffer's end this frame, and dropped. */
  over = 0;
  /** The pen: a segment's two ends, and its colour (a palette index, `DCOL`). Fields, so no number crosses a call. (Fractions.) */
  ax = 0.5;
  ay = 0.5;
  az = 0.5;
  bx = 0.5;
  by = 0.5;
  bz = 0.5;
  c = 0;
  /** A mark's half size, metres (`cross`). */
  r = 0.5;
  /** Whether the points are carried by `m` (three's column order) into the world's frame: the writer's frame is not the world's. */
  framed = false;
  readonly m = new Float64Array(16);
  /** The palette's eighteen as linear colours (r, g, b each), read when the palette is (`readPalette`), never in a frame. */
  private readonly rgb = new Float32Array(PALETTE_NAMES.length * 3);

  constructor() {
    this.r = 0.05;
    this.readPalette();
  }

  /** The palette's colours read into the kept table (at boot, and when a theme is switched: `onPaletteChange`). */
  readPalette(): void {
    for (let i = 0; i < PALETTE_NAMES.length; i++) {
      col.setHex(colourHex(PALETTE_NAMES[i]));
      this.rgb[i * 3] = col.r;
      this.rgb[i * 3 + 1] = col.g;
      this.rgb[i * 3 + 2] = col.b;
    }
  }

  /** A new frame's segments: none yet. */
  clear(): void {
    this.n = 0;
    this.over = 0;
  }

  /** The writer's frame is the world's. */
  worldFrame(): void {
    this.framed = false;
  }

  /** The writer's frame is carried into the world's by `m` (a matrix's `elements`, copied). */
  frameBy(m: ArrayLike<number>): void {
    for (let i = 0; i < 16; i++) this.m[i] = m[i];
    this.framed = true;
  }

  /** The pen's segment, (ax, ay, az) to (bx, by, bz), in the pen's colour. */
  seg(): void {
    const i = this.n;
    if (i >= DEBUG_SEGMENTS) {
      this.over++;
      return;
    }
    const p = this.pos;
    const o = i * 6;
    if (this.framed) {
      const m = this.m;
      const ax = this.ax, ay = this.ay, az = this.az, bx = this.bx, by = this.by, bz = this.bz;
      p[o] = m[0] * ax + m[4] * ay + m[8] * az + m[12];
      p[o + 1] = m[1] * ax + m[5] * ay + m[9] * az + m[13];
      p[o + 2] = m[2] * ax + m[6] * ay + m[10] * az + m[14];
      p[o + 3] = m[0] * bx + m[4] * by + m[8] * bz + m[12];
      p[o + 4] = m[1] * bx + m[5] * by + m[9] * bz + m[13];
      p[o + 5] = m[2] * bx + m[6] * by + m[10] * bz + m[14];
    } else {
      p[o] = this.ax;
      p[o + 1] = this.ay;
      p[o + 2] = this.az;
      p[o + 3] = this.bx;
      p[o + 4] = this.by;
      p[o + 5] = this.bz;
    }
    const c = this.c * 3;
    const rgb = this.rgb;
    const q = this.col;
    q[o] = q[o + 3] = rgb[c];
    q[o + 1] = q[o + 4] = rgb[c + 1];
    q[o + 2] = q[o + 5] = rgb[c + 2];
    this.n = i + 1;
  }

  /**
   * A mark round the pen's first point (ax, ay, az): three short segments `r` either side of it along the three axes, in the
   * pen's colour. The pen's first point is where it was after (its second is the mark's last end).
   */
  cross(): void {
    const x = this.ax, y = this.ay, z = this.az, r = this.r;
    this.ax = x - r;
    this.bx = x + r;
    this.by = y;
    this.bz = z;
    this.seg();
    this.ax = x;
    this.ay = y - r;
    this.bx = x;
    this.by = y + r;
    this.seg();
    this.ay = y;
    this.az = z - r;
    this.by = y;
    this.bz = z + r;
    this.seg();
    this.az = z;
  }
}
