// Which of the ships pack's hulls a player flies, how near one a player must stand to get into it, which of its rooms the pilot stands in,
// and where somebody who leaves one is put.
//
// Pure: no three, no rapier; node's tests import it straight from source.

/**
 * The hulls no player flew in SWG and everybody flies here, by garage id, each by the name the garage gives it (the
 * owner's word: every ship may be spawned and used). They are the pack's NPC-only hulls (`npcOnlyHullPicks`,
 * tools/swg/npcships.mjs) no player hull looks like; the rest of those are the computer's own make of a ship the garage has
 * (the YT-1300, the gunboats), two stations and a mine's turret, and stay the NPC tab's.
 */
export const SHIPS_FLOWN_TOO: Readonly<Record<string, string>> = {
  npc_lambdashuttle: 'Lambda shuttle',
  npc_rebel_shuttle: 'Rebel shuttle',
  npc_eow_rebel_transport: 'Rebel transport',
  npc_freighterheavy: 'Cargo freighter',
  npc_hutt_transport: 'Hutt transport',
  npc_transport_science: 'Science transport',
  npc_merchant_cruiser_light: 'Light merchant cruiser',
  npc_merchant_cruiser_medium: 'Medium merchant cruiser',
  npc_smuggler_warlord_ship: "Smuggler warlord's ship",
  npc_escape_pod: 'Escape pod',
  npc_probe_droid_pod: 'Probe droid pod',
  npc_eow_imperial_lancer: 'Imperial lancer',
  npc_eow_nebulon_frigate: 'Nebulon-B frigate',
};

/** Garage ids whose template draws another ship's hull, each with the hull that is the real one: SOE's player Lambda is the gunboat, bare of its guns. Left out where the pack has the real one. */
export const SHIPS_MISDRAWN: Readonly<Record<string, string>> = { lambda: 'npc_lambdashuttle' };

/** How the garage lists a ship of the pack: its name there and whether it is the NPC tab's alone, or null where it is left out for the real one. `packed`: every id of the pack. */
export function garageShip(sh: { readonly id: string; readonly label: string; readonly class: string; readonly npc?: boolean }, packed: ReadonlySet<string>): { label: string; npc: boolean } | null {
  if (packed.has(SHIPS_MISDRAWN[sh.id])) return null;
  const ours = SHIPS_FLOWN_TOO[sh.id];
  return { label: ours ?? `${sh.label} (${sh.class})`, npc: !!sh.npc && !ours };
}

/** The room of a ship its pilot stands in, by the room's name (the Star Destroyer's is spelled `commandeck`). */
export const BRIDGE_ROOM = /bridge|cockpit|pilot|flight|control|helm|command?deck/i;

/** What of a ship `shipReach` reads. */
export interface ReachedShip {
  readonly pos: { readonly x: number; readonly y: number; readonly z: number };
  readonly heading: number;
  readonly radius: number;
  readonly airborne: boolean;
  readonly spec: { readonly bounds: { readonly min: readonly number[]; readonly max: readonly number[] } };
}

/** Metres above or below a hull it is still reached from. */
const REACH_UP = 4;
/** A landed hull stands on the highest ground under it, so on a slope its belly is this share of its reach over the lowest. */
const REACH_SLOPE = 0.3;

/**
 * How far a ship's own box is from whoever stands at `p`, across the ground: metres outside it, a little under nought
 * within it (the smaller the ship the further under, so a fighter parked below a frigate is the one got into), and
 * Infinity when it is well above or below. A circle about its middle, which every other vehicle is asked by, reached over
 * most of a town for a ship 470 m long.
 */
export function shipReach(v: ReachedShip, p: { readonly x: number; readonly y: number; readonly z: number }): number {
  const b = v.spec.bounds;
  const y = p.y - v.pos.y;
  if (y > b.max[1] + REACH_UP || y < b.min[1] - (v.airborne ? REACH_UP : Math.max(REACH_UP, v.radius * REACH_SLOPE))) return Infinity;
  const dx = p.x - v.pos.x;
  const dz = p.z - v.pos.z;
  const sin = Math.sin(v.heading);
  const cos = Math.cos(v.heading);
  const x = dx * cos - dz * sin;
  const z = dx * sin + dz * cos;
  const ox = Math.max(b.min[0] - x, x - b.max[0], 0);
  const oz = Math.max(b.min[2] - z, z - b.max[2], 0);
  return ox || oz ? Math.sqrt(ox * ox + oz * oz) : -1 / (1 + v.radius);
}

/** The same in the open, where a ship lies any way up and is reached from every side: metres from its box as `turn`, its own attitude, holds it, and nought within. */
export function shipReachAfloat(v: ReachedShip, turn: { readonly x: number; readonly y: number; readonly z: number; readonly w: number }, p: { readonly x: number; readonly y: number; readonly z: number }): number {
  const b = v.spec.bounds;
  const dx = p.x - v.pos.x;
  const dy = p.y - v.pos.y;
  const dz = p.z - v.pos.z;
  // The way there with the turn undone.
  const tx = 2 * (turn.z * dy - turn.y * dz);
  const ty = 2 * (turn.x * dz - turn.z * dx);
  const tz = 2 * (turn.y * dx - turn.x * dy);
  const x = dx + turn.w * tx - (turn.y * tz - turn.z * ty);
  const y = dy + turn.w * ty - (turn.z * tx - turn.x * tz);
  const z = dz + turn.w * tz - (turn.x * ty - turn.y * tx);
  const ox = Math.max(b.min[0] - x, x - b.max[0], 0);
  const oy = Math.max(b.min[1] - y, y - b.max[1], 0);
  const oz = Math.max(b.min[2] - z, z - b.max[2], 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz);
}

/** Where somebody who leaves a ship is put: metres clear of its side, over what they stand on, and the most a patch of its top may rise or fall under half a stride and be stood on. */
const LEAVE = { side: 1.2, over: 0.15, stride: 0.4, slope: 0.35 };
/** The places of a hull's top tried after the one over the leaver's head, as shares of its box each way from the middle. */
const TOPS: readonly (readonly [number, number])[] = [[0, 0], [0, 0.25], [0, -0.25], [0.25, 0], [-0.25, 0], [0, 0.4], [0, -0.4]];

/** The height of the first thing straight down from (x, from, z) within `reach` metres, or null. */
export type HeightBelow = (x: number, z: number, from: number, reach: number) => number | null;

/**
 * Where somebody who leaves a ship over a world is put, written to `out`: on the floor beside it where there is one by its
 * keel, else on top of its hull, over where they stood in it (`from`) or on the nearest flat of it to its middle, else in
 * the air beside it. Never on a floor far below it. `floor` asks for anything but the ship, `hull` for the ship alone.
 */
export function shipLeave(
  v: ReachedShip,
  turn: { readonly x: number; readonly y: number; readonly z: number; readonly w: number },
  from: { readonly x: number; readonly z: number },
  floor: HeightBelow,
  hull: HeightBelow,
  out: { x: number; y: number; z: number },
): 'floor' | 'hull' | 'air' {
  const b = v.spec.bounds;
  /** How far the turned box reaches along a way of the world, the less and the more. */
  const span = (dx: number, dy: number, dz: number): [number, number] => {
    const { x, y, z, w } = turn;
    const along = [
      dx * (1 - 2 * (y * y + z * z)) + dy * 2 * (x * y + w * z) + dz * 2 * (x * z - w * y),
      dx * 2 * (x * y - w * z) + dy * (1 - 2 * (x * x + z * z)) + dz * 2 * (y * z + w * x),
      dx * 2 * (x * z + w * y) + dy * 2 * (y * z - w * x) + dz * (1 - 2 * (x * x + y * y)),
    ];
    let less = 0;
    let more = 0;
    for (let i = 0; i < 3; i++) {
      less += Math.min(along[i] * b.min[i], along[i] * b.max[i]);
      more += Math.max(along[i] * b.min[i], along[i] * b.max[i]);
    }
    return [less, more];
  };
  const cos = Math.cos(v.heading);
  const sin = Math.sin(v.heading);
  const [port] = span(cos, 0, -sin);
  const [keel, top] = span(0, 1, 0);
  out.x = v.pos.x + cos * (port - LEAVE.side);
  out.z = v.pos.z - sin * (port - LEAVE.side);
  const eye = v.pos.y + 0.5;
  const ground = floor(out.x, out.z, eye, 0.5 - keel + (v.airborne ? REACH_UP : Math.max(REACH_UP, v.radius * REACH_SLOPE)));
  if (ground !== null) {
    out.y = ground + LEAVE.over;
    return 'floor';
  }
  const over = v.pos.y + top + 1;
  const deep = top - keel + 1;
  const wide = b.max[0] - b.min[0];
  const long = b.max[2] - b.min[2];
  const s = LEAVE.stride;
  let found = false;
  for (let i = -1; i < TOPS.length; i++) {
    const a = i < 0 ? 0 : TOPS[i][0] * wide;
    const c = i < 0 ? 0 : TOPS[i][1] * long;
    const x = i < 0 ? from.x : v.pos.x + a * cos + c * sin;
    const z = i < 0 ? from.z : v.pos.z - a * sin + c * cos;
    const y = hull(x, z, over, deep);
    if (y === null) continue;
    const flat = [hull(x + s, z, over, deep), hull(x - s, z, over, deep), hull(x, z + s, over, deep), hull(x, z - s, over, deep)].every((h) => h !== null && Math.abs(h - y) <= LEAVE.slope);
    // The first place with any hull is kept for a ship with no flat on it.
    if (found && !flat) continue;
    out.x = x;
    out.y = y + LEAVE.over;
    out.z = z;
    found = true;
    if (flat) break;
  }
  if (found) return 'hull';
  out.y = v.pos.y;
  return 'air';
}
