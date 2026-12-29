// The escape hatches of the ships one can walk about in: SOE's server stood them in the rooms, so no client file places
// them and a ship converted from the client alone has no way out but its menu.
//
// Kept beside SOE's other placements (`ngeref/ship-hatches.json`) under the same rule: names, numbers and places, each
// hull's hatches with the room they stand in, their place in the hull's own frame and the two axes of their turn. Which
// file the table was read from and what a hatch does there are not kept; what one does here is the game's own (a second
// way out, `ShipInterior.hatches`). Written by `nge-reference <the copy> --hatches`, read by the `ships` command, which
// hangs each as a piece of the hull's furniture (`furnitureOf` in cli.mjs).

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ngeRoots, parseTab } from './nge.mjs';
import { NGE_REF_DIR, SHIP_HATCHES_FILE } from './ngeref.mjs';

/** The thing itself, by the template the client's archives hold (the server names its own half of it, without the `shared_`). */
export const HATCH_TEMPLATE = 'object/tangible/ship/interior_components/shared_escape_pod_hatch.iff';

const fixed = (v, n) => Number(Number(v).toFixed(n)) || 0;

/** Every hull's hatches out of a copy's tables: `{ <hull>: [{ cell, place: [x, y, z], up: [x, y, z], ahead: [x, y, z] }] }`. */
export function hatchesOf(copy) {
  const roots = ngeRoots(copy);
  if (!roots) return null;
  const dir = join(roots.server, 'ship_interiors');
  const out = {};
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const hull = /^player_(\w+)\.tab$/.exec(name)?.[1];
    if (!hull) continue;
    const rows = parseTab(readFileSync(join(dir, name), 'latin1')).rows.filter((r) => /\/escape_pod_hatch\.iff$/.test(r.strTemplate ?? ''));
    if (rows.length) out[hull] = rows.map((r) => ({ cell: r.strCellName.trim(), place: [fixed(r.fltPX, 4), fixed(r.fltPY, 4), fixed(r.fltPZ, 4)], up: [fixed(r.fltJX, 5), fixed(r.fltJY, 5), fixed(r.fltJZ, 5)], ahead: [fixed(r.fltKX, 5), fixed(r.fltKY, 5), fixed(r.fltKZ, 5)] }));
  }
  return out;
}

/** The file as it is committed: one line a hull. */
export function hatchesText(ships) {
  return `{\n "note": "The escape hatches SOE's server stood in the rooms of the ships a player can walk about in: the room, the place and the two axes of the turn, in the hull's own frame. Numbers and names only.",\n "template": ${JSON.stringify(HATCH_TEMPLATE)},\n "ships": {\n${Object.entries(ships).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n }\n}\n`;
}

/** Writes the file, for `nge-reference <the copy> --hatches`; how many hulls have any. */
export function writeHatches(copy, dir = NGE_REF_DIR) {
  const ships = hatchesOf(copy);
  if (!ships || !Object.keys(ships).length) return 0;
  writeFileSync(join(dir, SHIP_HATCHES_FILE), hatchesText(ships));
  return Object.keys(ships).length;
}

/** The hulls' hatches as kept beside the converter; none where the file is not there. */
export function readHatches(dir = NGE_REF_DIR) {
  const file = join(dir, SHIP_HATCHES_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).ships : {};
}

/**
 * The hatches of a ship by its id in the pack: its hull's own, and a painted variant of a hull has the hull's
 * (`yt1300_decorated_01`). As the nodes an interior layout file has (`readIlf`): template, room, and the 3x4 whose
 * columns are the piece's side, up, ahead and place.
 */
export function hatchNodes(id, ships) {
  const hull = Object.keys(ships).find((k) => id === k || id.startsWith(`${k}_`));
  return (hull ? ships[hull] : []).map(({ cell, place: p, up: j, ahead: k }) => {
    const i = [j[1] * k[2] - j[2] * k[1], j[2] * k[0] - j[0] * k[2], j[0] * k[1] - j[1] * k[0]];
    return { template: HATCH_TEMPLATE, cell, m: [i[0], j[0], k[0], p[0], i[1], j[1], k[1], p[1], i[2], j[2], k[2], p[2]] };
  });
}

/** The converted ships that ought to have a hatch and have none: converted before the hatches were read. */
export function shipsWithoutHatches(list, ships) {
  return list.filter((sh) => sh.interior && !sh.interior.failed && hatchNodes(sh.id, ships).length && !(sh.furniture ?? []).some((f) => f.template === HATCH_TEMPLATE)).map((sh) => sh.id);
}
