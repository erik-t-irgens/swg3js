// Which of the ships pack's hulls a player flies, how near one a player must stand to get into it, and which of its rooms the pilot stands in.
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
