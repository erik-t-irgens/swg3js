// A turn part of the way from one to another, for what is turned every frame: three's own `slerp` to the last bit, but for what it
// is handed and hands back. A share given to a call the compiler did not build into its caller is a number made, so it goes in and
// out through a kept record.
import type { Quaternion } from 'three';

import { KeptTurn } from './keptRecords.ts';

/** The share of the way (`k`, 0 to 1), and the turn there: a plain record, which a `Quaternion` copies as it would another. */
export class TurnBetween extends KeptTurn {
  k = 0.5;
}
export const newTurnBetween = (): TurnBetween => new TurnBetween();

/** The turn `out.k` of the way from `a` to `b`, into `out`. */
export function turnBetween(a: Quaternion, b: Quaternion, out: TurnBetween): void {
  let x = b.x, y = b.y, z = b.z, w = b.w, dot = a.x * x + a.y * y + a.z * z + a.w * w;
  if (dot < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
    dot = -dot;
  }
  let t = out.k, s = 1 - t;
  if (dot < 0.9995) {
    const theta = Math.acos(dot), sin = Math.sin(theta);
    s = Math.sin(s * theta) / sin;
    t = Math.sin(t * theta) / sin;
  }
  x = a.x * s + x * t;
  y = a.y * s + y * t;
  z = a.z * s + z * t;
  w = a.w * s + w * t;
  // (Two turns close together are as good as the straight way between them, made a turn again.)
  const l = dot < 0.9995 ? 1 : 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  out.x = x * l;
  out.y = y * l;
  out.z = z * l;
  out.w = w * l;
}
