// What a pod is made of, in sizes: its two engines and its cockpit, where each stands in the pod's own frame and how far it
// reaches. The race drive feels for steep ground with them (`podFeelers` in gripDrive.ts), asks them which piece a wall was
// met with (`partAt`), the close view asks where the pod ends behind, and the pieces' own springs hang at their middles and
// keep their undersides off the ground (podPieces.ts). The sizes of a converted pod are measured from its model
// (`measurePod` in podRig.ts); `STOCK_SHAPE` is the pod the owner set the handling on, for a hull with no model to measure.
//
// The pod's frame: x to its left, y up from its underside, z forward.
//
// Pure: no three, no rapier, no DOM.
export const LEFT = 0;
export const RIGHT = 1;
export const CAB = 2;

/** How many ways round a piece's underside is known in: every five degrees of roll, from left side down (-90) to left side up. */
export const UNDER_WAYS = 37;
/** Along a piece, from its rear to its front: each fifth of it is asked for the ground under it on its own (an engine is up to eleven metres long, and a bump is not). */
export const UNDER_ROWS = 5;
/** And after those its lowest point as it stands on its tail and on its nose (`UNDER_LEAN`, rad): level, a fifth's lowest may lie metres short of the tip that meets the ground first when a pod comes down on rising ground. */
const UNDER_TIPS = 2;
export const UNDER_SPOTS = UNDER_ROWS + UNDER_TIPS;
export const UNDER_LEAN = 0.35;

/** One piece: its middle, half its width, its height and its length, and how far along it from its middle it feels and is held. */
export interface PodPart {
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
  long: number;
  reach: number;
  /**
   * Its lowest point for each way it may be rolled (`UNDER_WAYS`) in each fifth of its length (`UNDER_ROWS`), off its middle: left,
   * up, forward, three numbers a place. Null: a round body as thick as `high`.
   */
  under: Float64Array | null;
}
export interface PodShape {
  /** The left engine, the right engine and the cockpit; null for one with no cockpit of its own between or behind them. */
  parts: readonly [PodPart, PodPart, PodPart | null];
  /** How far its nose and its tail stand off its middle (the tail below nought). */
  nose: number;
  tail: number;
  /** Behind this the pod is its cockpit (-Infinity with none). */
  cabFrom: number;
}

const ENGINE = { y: 0.55, z: 3.1, wide: 0.95, reach: 2.4 };
const CABIN = { y: 0.35, z: -5.4, wide: 0.85, reach: 0.9 };
const engine = (side: number): PodPart => ({ x: 2.05 * side, y: ENGINE.y, z: ENGINE.z, wide: ENGINE.wide, high: ENGINE.wide, long: ENGINE.reach + ENGINE.wide, reach: ENGINE.reach, under: null });
/** The pod of the owner's demo, which the handling's numbers were set on. */
export const STOCK_SHAPE: PodShape = {
  parts: [engine(1), engine(-1), { x: 0, y: CABIN.y, z: CABIN.z, wide: CABIN.wide, high: CABIN.wide, long: CABIN.reach + CABIN.wide, reach: CABIN.reach, under: null }],
  nose: ENGINE.z + ENGINE.reach + ENGINE.wide,
  tail: CABIN.z - CABIN.reach - CABIN.wide,
  cabFrom: -2,
};
/** Of half a piece's length, how far along it from its middle it feels: an engine and the cockpit, as the stock pod has them. */
export const ENGINE_REACH = ENGINE.reach / (ENGINE.reach + ENGINE.wide);
export const CABIN_REACH = CABIN.reach / (CABIN.reach + CABIN.wide);

/** A pod of one rigid model (the FG 8T8): its box split down the middle, an engine a side and no cockpit of its own. */
export function boxShape(min: readonly number[], max: readonly number[]): PodShape {
  const half = Math.max(0.5, (max[0] - min[0]) / 2), long = Math.max(0.5, (max[2] - min[2]) / 2), high = Math.max(0.2, (max[1] - min[1]) / 2);
  const side = (s: number): PodPart => ({ x: (half / 2) * s, y: min[1] + high, z: (min[2] + max[2]) / 2, wide: half / 2, high, long, reach: long * ENGINE_REACH, under: null });
  return { parts: [side(1), side(-1), null], nose: max[2], tail: min[2], cabFrom: -Infinity };
}

/** Which piece a place on the hull belongs to (metres left and forward of its middle): `LEFT`, `RIGHT` or `CAB`. */
export function partAt(shape: PodShape, left: number, forward: number): number {
  return forward < shape.cabFrom ? CAB : left > 0 ? LEFT : RIGHT;
}
