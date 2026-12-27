// Buildings stood in a row to be compared by eye (`__debug.compareBuildings`): the twelve of Coronet's buildings SOE made
// a second time with a hall one can walk into and never placed on any world, and behind each the solid one that stands on
// the worlds. What is here is the list, how the row is laid out and how a flat place for it is found; the game does the
// standing (`App.compareBuildings`), saves nothing and takes them away again.
//
// These buildings have no foundation: their walls end at the ground line, so ground that falls away under a corner shows
// as a gap under the wall, and ground that rises buries the hall's floor. Each stands at the highest ground under it, and
// a place is good where the ground under every one of them is within `COMPARE_TUNE.uneven` of level. The ground between two
// buildings may slope as it likes, so nothing but open country of the flattest kind is asked for.
//
// Pure: no three, no fetch. Rule for this file (node runs it with type stripping for the tests): relative imports only
// with their extension, no enum, no namespace, no constructor parameter properties.
import { turnLocal } from './housePlace.ts';

/** Every invented number of the row, live through `__debug.compareBuildings({ tune: { … } })`. */
export const COMPARE_TUNE = {
  /** Between one building's side and the next one's, metres: room to walk round each. */
  gap: 16,
  /** Between the back of the row with rooms and the front of the solid row, metres: room to stand back and look at the solid one's front. */
  alley: 40,
  /**
   * The most the ground may rise and fall under one building, metres. The highest sill among them stands `SILL` over its
   * own ground line and a body steps up half a metre by itself (`HOUSE_TUNE.doorStep`), so with this every door is
   * walked into without a jump wherever the row stands.
   */
  uneven: 0.2,
  /** How far from the player a flat place is looked for, metres: the ground is made as it is asked for, some three milliseconds a 64 m square, so this is what the wait comes from. */
  reach: 1000,
  /** How far apart the places tried are, metres. */
  step: 90,
  /** How many ways the row is turned at each place, over the whole round. */
  turns: 12,
  /** How far apart the ground is asked under a building once its corners and middle pass, metres. */
  probe: 8,
  /** How far before the first door the player is stood, metres. */
  before: 26,
  /** How high over the ground a name stands, metres, and how far out from the wall. */
  labelUp: 8,
  labelOut: 3,
  /** How tall a name's letters are, metres. */
  labelSize: 1.5,
  /** From how far off the nearest hall is lit for somebody in the street, metres: about as far as a doorway is looked into. */
  lit: 90,
};

/** How high the highest of the twelve's door sills stands over the building's own ground line, metres (read off their doorways). */
export const SILL = 0.3;

/** One pair: the building with rooms (the gallery's), the solid one (Corellia's own pack), what to call them, and the turn that brings a door to the front. */
export interface ComparePair {
  rooms: string;
  solid: string;
  name: string;
  /** Radians, the way three turns a thing about up. Every one but one has a door on its own +z side; that one's doors are on its long sides. */
  turn: number;
}

/** The world whose pack holds every solid one. */
export const COMPARE_WORLD = 'corellia';

export const COMPARE_PAIRS: readonly ComparePair[] = [
  ...[1, 2, 3, 4, 5].map((n) => pair('skyskraper', n, `Skyscraper ${n}`)),
  ...[1, 2, 3, 4, 5].map((n) => pair('imprv_building', n, `Town block ${n}`)),
  { ...pair('imprv_building', 6, 'Town block 6'), turn: -Math.PI / 2 },
  pair('imprv_building', 7, 'Town block 7'),
];

function pair(kind: string, n: number, name: string): ComparePair {
  const solid = `thm_corl_${kind}_s0${n}`;
  return { rooms: `ours_${solid}`, solid, name, turn: 0 };
}

/**
 * Where there is a plain wide enough for the whole row, for a player with none near: the world, and the row's middle in the
 * game's own coordinates, as `/way` takes them. Found with this file's own search over the converted terrain of ten worlds;
 * Talus has the one that is level to the centimetre and has nothing standing on it.
 */
export const COMPARE_PLACES: readonly { world: string; name: string; x: number; z: number }[] = [{ world: 'talus', name: 'Talus', x: 623, z: -2442 }];

/** A model's own box; either corner may come first. */
export interface RowBox {
  min: readonly number[];
  max: readonly number[];
}

/** One building of the row, in the row's own frame: x along the row, +z out of its front toward whoever looks at it. */
export interface RowPad {
  /** What it is filed under while it stands. */
  key: string;
  model: string;
  solid: boolean;
  name: string;
  /** Where its own origin stands, and its own turn within the row. */
  lx: number;
  lz: number;
  turn: number;
  /** Its walls. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Row {
  pads: RowPad[];
  /** The whole row's own box; its middle is where it is stood by. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const TURNED = { x: 0, z: 0 };

/** A model's box once it has been turned about up. */
export function turnedBox(b: RowBox, turn: number): { x0: number; x1: number; z0: number; z1: number } {
  const out = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const x of [b.min[0], b.max[0]])
    for (const z of [b.min[2], b.max[2]]) {
      const p = turnLocal(x, z, turn, TURNED);
      out.x0 = Math.min(out.x0, p.x);
      out.x1 = Math.max(out.x1, p.x);
      out.z0 = Math.min(out.z0, p.z);
      out.z1 = Math.max(out.z1, p.z);
    }
  return out;
}

/** What is asked of a building with rooms: its cells, the outside first, and the doorways they share. */
export interface RowRooms {
  cells?: { index?: number; bounds?: RowBox; portals?: { geometry: number; target?: number }[] }[];
  portals?: { v: number[][] }[];
}

/** What is asked of a door hung in a building (`DoorRow` of its pack's doors): the rooms on its two sides, the outside being 0, and where it hangs, three rows of four. */
export interface RowDoor {
  cells: readonly number[];
  m: readonly number[];
}

/**
 * How far along the row, from a building's own origin, the way in at its front is: of the doors hung between the outside and
 * a room that face the front once it is turned, the one nearest the front's middle. The doors are asked and not the doorways,
 * since these are cut up to three times as wide as the opening in the wall, so a doorway's own middle can be a pillar. Of two
 * alike the left one, seen from the building: one skyscraper's other leaf slides across its own opening. With no doors read
 * for it, the middles of its doorways serve; null where it has none at the front.
 */
export function frontDoor(def: RowRooms | null | undefined, doors: readonly RowDoor[] | null | undefined, turn: number): number | null {
  const hung = (doors ?? []).filter((d) => d.cells.includes(0)).map((d) => [d.m[3], d.m[11]]);
  const ways = (def?.cells?.[0]?.portals ?? []).map((p) => def?.portals?.[p.geometry]?.v ?? []).filter((v) => v.length > 0);
  const middles = ways.map((v) => [v.reduce((s, c) => s + c[0], 0) / v.length, v.reduce((s, c) => s + c[2], 0) / v.length]);
  const at = (hung.length ? hung : middles).map(([x, z]) => turnLocal(x, z, turn, { x: 0, z: 0 }));
  const front = Math.max(-Infinity, ...at.map((p) => p.z));
  const xs = at.filter((p) => front > 0 && front - p.z < 1).map((p) => p.x);
  // Two are alike to the centimetre: a turned corner is never exactly its twin.
  xs.sort((a, b) => Math.round(Math.abs(a) * 100) - Math.round(Math.abs(b) * 100) || a - b);
  return xs.length ? xs[0] : null;
}

/** A hall behind a doorway: where the doorway is, and a point of the room and which room it is. */
export interface Hall {
  doorX: number;
  doorZ: number;
  x: number;
  y: number;
  z: number;
  cell: number;
}

/**
 * The hall behind each doorway of a building standing at `at` within the row, on ground at height `y`, in the world: what the
 * game lights for whoever looks in from the street, since a room nobody is in is drawn dark and most of these halls are
 * looked into through the glass beside their doors.
 */
export function hallsOf(def: RowRooms | null | undefined, pad: { lx: number; lz: number; turn: number }, at: RowStand, y: number): Hall[] {
  const out: Hall[] = [];
  const q = { x: 0, z: 0 };
  const place = (x: number, z: number): { x: number; z: number } => {
    turnLocal(x, z, pad.turn, q);
    return rowPoint(at, pad.lx + q.x, pad.lz + q.z, { x: 0, z: 0 });
  };
  for (const p of def?.cells?.[0]?.portals ?? []) {
    const v = def?.portals?.[p.geometry]?.v;
    const room = def?.cells?.find((c, i) => (c.index ?? i) === p.target);
    if (!v?.length || !room?.bounds || !(p.target! > 0)) continue;
    const b = room.bounds;
    const door = place(v.reduce((s, c) => s + c[0], 0) / v.length, v.reduce((s, c) => s + c[2], 0) / v.length);
    const mid = place((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2);
    out.push({ doorX: door.x, doorZ: door.z, x: mid.x, y: y + Math.min(b.min[1], b.max[1]), z: mid.z, cell: p.target! });
  }
  return out;
}

/** The hall whose doorway is nearest a point, within `reach` metres, or null. Asked every frame: makes nothing. */
export function nearestHall(halls: readonly Hall[], x: number, z: number, reach: number): Hall | null {
  let best: Hall | null = null;
  let most = reach * reach;
  for (let i = 0; i < halls.length; i++) {
    const h = halls[i];
    const dx = h.doorX - x;
    const dz = h.doorZ - z;
    const d = dx * dx + dz * dz;
    if (d > most) continue;
    most = d;
    best = h;
  }
  return best;
}

/**
 * The row laid out: each pair a column as wide as the wider of the two, the ones with rooms with their fronts on one line
 * and the solid ones with theirs on another behind. `boxOf` answers a model's box, or null where this install has no such
 * model: a pair whose building with rooms is missing is left out whole, one whose solid twin is missing stands alone.
 */
export function layRow(pairs: readonly ComparePair[], boxOf: (model: string, solid: boolean) => RowBox | null, tune = COMPARE_TUNE): Row {
  const columns = pairs
    .map((p) => {
      const rooms = boxOf(p.rooms, false);
      const solid = boxOf(p.solid, true);
      return rooms ? { p, rooms: turnedBox(rooms, p.turn), solid: solid ? turnedBox(solid, p.turn) : null } : null;
    })
    .filter((c) => c !== null);
  let deepest = 0;
  for (const c of columns) deepest = Math.max(deepest, c.rooms.z1 - c.rooms.z0);
  const pads: RowPad[] = [];
  let x = 0;
  for (const c of columns) {
    const wide = Math.max(c.rooms.x1 - c.rooms.x0, c.solid ? c.solid.x1 - c.solid.x0 : 0);
    const mid = x + wide / 2;
    const stand = (b: { x0: number; x1: number; z0: number; z1: number }, front: number, model: string, solid: boolean): void => {
      const lx = mid - (b.x0 + b.x1) / 2;
      const lz = front - b.z1;
      pads.push({ key: `compare/${model}`, model, solid, name: solid ? `${c.p.name}: the solid one on the worlds` : `${c.p.name}, with rooms`, lx, lz, turn: c.p.turn, x0: lx + b.x0, x1: lx + b.x1, z0: lz + b.z0, z1: lz + b.z1 });
    };
    stand(c.rooms, 0, c.p.rooms, false);
    if (c.solid) stand(c.solid, -(deepest + tune.alley), c.p.solid, true);
    x += wide + tune.gap;
  }
  const row: Row = { pads, x0: 0, x1: 0, z0: 0, z1: 0 };
  for (const p of pads) {
    row.x0 = Math.min(row.x0, p.x0);
    row.x1 = Math.max(row.x1, p.x1);
    row.z0 = Math.min(row.z0, p.z0);
    row.z1 = Math.max(row.z1, p.z1);
  }
  return row;
}

/** Where a row stands: the world's place of the row's own origin, and its turn. */
export interface RowStand {
  x: number;
  z: number;
  yaw: number;
}

/** A point of the row's own frame carried into the world, written into `out`. */
export function rowPoint(at: RowStand, lx: number, lz: number, out: { x: number; z: number }): { x: number; z: number } {
  turnLocal(lx, lz, at.yaw, out);
  out.x += at.x;
  out.z += at.z;
  return out;
}

/** What the search asks the world. */
export interface RowGround {
  heightAt: (x: number, z: number) => number;
  /** The water's height there, or anything lower than the ground for none. */
  waterAt: (x: number, z: number) => number;
  /** Whether something already stands within `r` metres of a point. */
  taken: (x: number, z: number, r: number) => boolean;
  /** Whether a point is on the map at all. */
  onMap: (x: number, z: number) => boolean;
}

/**
 * The ground under one building of a row standing at `at`: the height it stands at (the highest under it, so no floor is
 * buried) and how far the ground falls from there, or null where it is wet, off the map or falls more than `most`. The
 * corners and the middle are asked first, since nearly every place fails on them.
 */
export function padGround(g: RowGround, at: RowStand, p: RowPad, most: number, tune = COMPARE_TUNE): { y: number; falls: number } | null {
  let hi = -Infinity;
  let lo = Infinity;
  const q = { x: 0, z: 0 };
  const ask = (lx: number, lz: number): boolean => {
    rowPoint(at, lx, lz, q);
    if (!g.onMap(q.x, q.z)) return false;
    const h = g.heightAt(q.x, q.z);
    if (!Number.isFinite(h) || g.waterAt(q.x, q.z) > h) return false;
    if (h > hi) hi = h;
    if (h < lo) lo = h;
    return hi - lo <= most;
  };
  if (!ask((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) || !ask(p.x0, p.z0) || !ask(p.x1, p.z1) || !ask(p.x0, p.z1) || !ask(p.x1, p.z0)) return null;
  const nx = Math.max(1, Math.ceil((p.x1 - p.x0) / tune.probe));
  const nz = Math.max(1, Math.ceil((p.z1 - p.z0) / tune.probe));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (!ask(p.x0 + ((p.x1 - p.x0) * i) / nx, p.z0 + ((p.z1 - p.z0) * j) / nz)) return null;
  return { y: hi, falls: hi - lo };
}

/** Whether a building of the row stands clear of everything the world already has there. */
function padClear(g: RowGround, at: RowStand, p: RowPad): boolean {
  const q = rowPoint(at, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, { x: 0, z: 0 });
  return !g.taken(q.x, q.z, Math.hypot(p.x1 - p.x0, p.z1 - p.z0) / 2);
}

export interface RowPlace extends RowStand {
  /** The height each building stands at, in the pads' order. */
  heights: number[];
  /** The most the ground falls under any of them. */
  falls: number;
  /** How far the row's middle is from where the search began. */
  away: number;
}

/** A row tried at one place: where every building stands, or null where one of them cannot. */
export function tryRow(g: RowGround, row: Row, at: RowStand, tune = COMPARE_TUNE): Omit<RowPlace, 'away'> | null {
  const heights: number[] = [];
  let falls = 0;
  for (const p of row.pads) {
    const s = padGround(g, at, p, tune.uneven, tune);
    if (!s) return null;
    heights.push(s.y);
    falls = Math.max(falls, s.falls);
  }
  for (const p of row.pads) if (!padClear(g, at, p)) return null;
  return { ...at, heights, falls };
}

/**
 * The nearest place the whole row stands on level ground, clear of the water and of everything that is there already, or
 * null within `reach`. Asked in rings outward from `from`, the row by its own middle, every way round at each place;
 * `rest` is awaited between rings, so a loading screen goes on drawing.
 */
export async function findRow(g: RowGround, row: Row, from: { x: number; z: number }, tune = COMPARE_TUNE, rest: () => Promise<void> = async () => {}): Promise<RowPlace | null> {
  if (!row.pads.length) return null;
  const mx = (row.x0 + row.x1) / 2;
  const mz = (row.z0 + row.z1) / 2;
  const off = { x: 0, z: 0 };
  const rings = Math.floor(tune.reach / tune.step);
  for (let ring = 0; ring <= rings; ring++) {
    const r = ring * tune.step;
    const spots = ring === 0 ? 1 : Math.max(6, Math.round((2 * Math.PI * r) / tune.step));
    for (let s = 0; s < spots; s++) {
      const a = (2 * Math.PI * s) / spots;
      const cx = from.x + Math.sin(a) * r;
      const cz = from.z + Math.cos(a) * r;
      if (!g.onMap(cx, cz)) continue;
      for (let t = 0; t < tune.turns; t++) {
        const yaw = (2 * Math.PI * t) / tune.turns;
        turnLocal(mx, mz, yaw, off);
        const got = tryRow(g, row, { x: cx - off.x, z: cz - off.z, yaw }, tune);
        if (got) return { ...got, away: r };
      }
    }
    await rest();
  }
  return null;
}
