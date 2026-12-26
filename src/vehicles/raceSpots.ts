// Which of a pod's and a bike's own engine points blow (the design's §7.2). The gallery numbers them (`engine_1`), and a pod's
// stand all along its engines: `racerThrusters` names the ones at the tail, and the table of nozzles (`nozzles.ts`) reads those.
//
// Pure, so node loads it (`tools/swg/tests/raceSpots.test.ts`).

/** Metres ahead of its side's rearmost within which a pod's engine point still blows: its upper and lower exhausts may lie half a metre apart along it, an intake lies many. */
export const REAR_WITHIN = 2;

/** An engine point as the rule reads it: its hardpoint name and its place across (x, +x the pilot's left) and along (z, +z the nose). */
export interface EnginePoint {
  readonly name: string;
  readonly x: number;
  readonly z: number;
}

/** An engine point's name: `engine_1`, `engine2`, never `engine_sound…` or `engine_damage…`. */
export const ENGINE_POINT = /^engine_?\d+$/i;

/**
 * The engine points a vehicle's exhaust leaves, by name. A pod: per side (+x the left, -x the right), the points within
 * `REAR_WITHIN` of that side's rearmost along the pod, so a pod's exhausts blow and a point forward on the engine
 * (an intake) does not. A bike: every such point. In the order the points came; empty where there are none.
 */
export function racerThrusters(points: readonly EnginePoint[], kind: 'pod' | 'bike'): string[] {
  const named = points.filter((p) => ENGINE_POINT.test(p.name) && Number.isFinite(p.x) && Number.isFinite(p.z));
  if (kind === 'bike') return named.map((p) => p.name);
  const rear = [Infinity, Infinity];
  for (const p of named) {
    const s = p.x >= 0 ? 0 : 1;
    if (p.z < rear[s]) rear[s] = p.z;
  }
  return named.filter((p) => p.z <= rear[p.x >= 0 ? 0 : 1] + REAR_WITHIN).map((p) => p.name);
}
