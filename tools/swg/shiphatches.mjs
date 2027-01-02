// The escape hatches and the pilot's chair of the ships one can walk about in: SOE's server stood them in the rooms, so no
// client file places them, and a ship converted from the client alone has no way out but its menu and no place to fly it from.
//
// Kept beside SOE's other placements (`ngeref/ship-hatches.json`) under the same rule: names, numbers and places, each
// hull's hatches and its chair with the room they stand in, their place in the hull's own frame and the two axes of their
// turn. Which file the table was read from and what a thing does there are not kept; what one does here is the game's own (a
// second way out, `ShipInterior.hatches`; the seat at the controls, `ShipInterior.pilotSeat`). Written by `nge-reference <the
// copy> --hatches`, read by the `ships` command, which hangs each as a piece of the hull's furniture (`furnitureOf` in cli.mjs).

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ngeRoots, parseTab } from './nge.mjs';
import { NGE_REF_DIR, SHIP_HATCHES_FILE } from './ngeref.mjs';

/** The thing itself, by the template the client's archives hold (the server names its own half of it, without the `shared_`). */
export const HATCH_TEMPLATE = 'object/tangible/ship/interior_components/shared_escape_pod_hatch.iff';

/** The chairs a ship is flown from, by the server's template: one in every hull that has any, and each of them is sat in. */
const PILOT_CHAIR = /\/shipcontrol\/(shipcontrol_\w+|pilot_chair\w*)\.iff$/;
/** Hulls whose table goes by another name than the ship's in the pack. */
const TABLE_NAMES = { corvette: 'corellian_corvette' };

const fixed = (v, n) => Number(Number(v).toFixed(n)) || 0;
/** Where a row of a hull's table stands its thing. */
const standsAt = (r) => ({ cell: r.strCellName.trim(), place: [fixed(r.fltPX, 4), fixed(r.fltPY, 4), fixed(r.fltPZ, 4)], up: [fixed(r.fltJX, 5), fixed(r.fltJY, 5), fixed(r.fltJZ, 5)], ahead: [fixed(r.fltKX, 5), fixed(r.fltKY, 5), fixed(r.fltKZ, 5)] });

/** What of every hull's rooms a copy's tables have that `keep` takes, by the ship's id: its rows, and hulls without one left out; null for no copy. */
function rowsByHull(copy, keep) {
  const roots = ngeRoots(copy);
  if (!roots) return null;
  const dir = join(roots.server, 'ship_interiors');
  const out = {};
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const hull = /^player_(\w+)\.tab$/.exec(name)?.[1];
    if (!hull) continue;
    const rows = parseTab(readFileSync(join(dir, name), 'latin1')).rows.filter((r) => keep.test((r.strTemplate ?? '').trim()));
    if (rows.length) out[TABLE_NAMES[hull] ?? hull] = rows;
  }
  return out;
}

/** Every hull's hatches out of a copy's tables: `{ <hull>: [{ cell, place: [x, y, z], up: [x, y, z], ahead: [x, y, z] }] }`. */
export function hatchesOf(copy) {
  const hulls = rowsByHull(copy, /\/escape_pod_hatch\.iff$/);
  return hulls && Object.fromEntries(Object.entries(hulls).map(([hull, rows]) => [hull, rows.map(standsAt)]));
}

/** Every hull's pilot's chair the same way, with the client's template of it: `{ <hull>: { template, cell, place, up, ahead } }`. */
export function chairsOf(copy) {
  const hulls = rowsByHull(copy, PILOT_CHAIR);
  return hulls && Object.fromEntries(Object.entries(hulls).map(([hull, [r]]) => [hull, { template: r.strTemplate.trim().replace(/\/([^/]+)$/, '/shared_$1'), ...standsAt(r) }]));
}

/** The file as it is committed: one line a hull, its hatches first and then the chairs. */
export function hatchesText(ships, chairs) {
  const lines = (o) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `{\n "note": "The escape hatches and the pilot's chair SOE's server stood in the rooms of the ships a player can walk about in: the room, the place and the two axes of the turn, in the hull's own frame. Numbers and names only.",\n "template": ${JSON.stringify(HATCH_TEMPLATE)},\n "ships": {\n${lines(ships)}\n },\n "chairs": {\n${lines(chairs)}\n }\n}\n`;
}

/** Writes the file, for `nge-reference <the copy> --hatches`; how many hulls have a hatch. */
export function writeHatches(copy, dir = NGE_REF_DIR) {
  const ships = hatchesOf(copy);
  if (!ships || !Object.keys(ships).length) return 0;
  writeFileSync(join(dir, SHIP_HATCHES_FILE), hatchesText(ships, chairsOf(copy)));
  return Object.keys(ships).length;
}

const readRef = (dir) => {
  const file = join(dir, SHIP_HATCHES_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
};

/** The hulls' hatches as kept beside the converter; none where the file is not there. */
export function readHatches(dir = NGE_REF_DIR) {
  return readRef(dir).ships ?? {};
}

/** And their pilots' chairs. */
export function readChairs(dir = NGE_REF_DIR) {
  return readRef(dir).chairs ?? {};
}

/** What a ship by its id in the pack has in one of the two lists: its hull's own, and a painted variant of a hull has the hull's (`yt1300_decorated_01`). */
const ofHull = (id, list) => list[Object.keys(list).find((k) => id === k || id.startsWith(`${k}_`))];
/** A thing as the nodes an interior layout file has (`readIlf`): template, room, and the 3x4 whose columns are the piece's side, up, ahead and place. */
const nodeAt = (template, { cell, place: p, up: j, ahead: k }) => {
  const i = [j[1] * k[2] - j[2] * k[1], j[2] * k[0] - j[0] * k[2], j[0] * k[1] - j[1] * k[0]];
  return { template, cell, m: [i[0], j[0], k[0], p[0], i[1], j[1], k[1], p[1], i[2], j[2], k[2], p[2]] };
};

/** A ship's hatches as such nodes. */
export function hatchNodes(id, ships) {
  return (ofHull(id, ships) ?? []).map((h) => nodeAt(HATCH_TEMPLATE, h));
}

/** And its pilot's chair, one or none. */
export function chairNodes(id, chairs) {
  const c = ofHull(id, chairs);
  return c ? [nodeAt(c.template, c)] : [];
}

/** The converted ships with rooms that lack any of the things `nodesOf` says they ought to have: converted before those were read. */
const shipsWithout = (list, nodesOf) => list.filter((sh) => sh.interior && !sh.interior.failed && nodesOf(sh.id).some((n) => !(sh.furniture ?? []).some((f) => f.template === n.template))).map((sh) => sh.id);

/** Those without their hatches, and those without their pilot's chair. */
export const shipsWithoutHatches = (list, ships) => shipsWithout(list, (id) => hatchNodes(id, ships));
export const shipsWithoutChairs = (list, chairs) => shipsWithout(list, (id) => chairNodes(id, chairs));
