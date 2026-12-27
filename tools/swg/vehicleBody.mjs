// What a vehicle looks like, by the client's own mount tables.
//
// A vehicle's template names a skeletal appearance. For a few that is the vehicle itself (the walkers, the pods, the
// basilisk); for most it is a stand-in, two joints and a box of ten centimetres, and what the player sees is the
// appearance the tables name for it:
//
//   datatables/mount/logical_saddle_name_map.iff   sat_name -> logical_saddle_name
//   datatables/mount/saddle_appearance_map.iff     logical_saddle_name -> saddle_appearance_name, client_data_filename
//
// Every vehicle template the archives hold has its row, so no name is guessed from another: a Command Vehicle's body
// is called `pvp_imperial_barc`, a jetpack's stand-in has an animation table of its own, and neither could be told from
// the stand-in's name. (Read here beside `mounts.mjs`, which reads the same tables for the rider's pose and is part of
// what the mobiles' own records are kept by: a word changed there asks every player for every mobile again.)
import { parseIff } from './iff.mjs';
import { parseDatatable } from './datatable.mjs';
import { parseSat } from './skeletal.mjs';

const norm = (s) => String(s ?? '').replace(/\\/g, '/').replace(/^\//, '').toLowerCase();

const cache = new WeakMap();
function tables(vfs) {
  let t = cache.get(vfs);
  if (!t) {
    const read = (path) => (vfs.has(path) ? parseDatatable(parseIff(vfs.read(path))).rows : []);
    t = { logical: read('datatables/mount/logical_saddle_name_map.iff'), saddles: read('datatables/mount/saddle_appearance_map.iff') };
    cache.set(vfs, t);
  }
  return t;
}

/**
 * The one vehicle whose row is not followed. The snowspeeder's names its own stand-in, which for once is the whole machine
 * hung on two joints that never move; the still model beside it is the same hull, triangle for triangle, and serves the
 * game better: people and things meet its own shape, where a model on joints is met as a box.
 */
const KEPT_STILL = { 'appearance/pv_snowspeeder.sat': 'appearance/snowspeeder.apt' };

/** A skeletal appearance's skeleton and the animation table it names for it (null for none), or null when it is not there. */
function satOf(vfs, path) {
  if (!/\.sat$/.test(path) || !vfs.has(path)) return null;
  const sat = parseSat(parseIff(vfs.read(path)));
  const skeleton = norm(sat.skeletons[0]?.file);
  return { path, skeleton, meshes: sat.meshes.map(norm), table: sat.animationTables.get(skeleton) ?? [...sat.animationTables.values()][0] ?? null };
}

/**
 * The saddle's own row for a stand-in, by the two tables' rows: the stand-in's logical saddle, and what the second table says
 * of that. Every reader of the two goes through here (`shipsounds.mjs` for a vehicle's client data) but the riders' poses.
 * `alike` is asked for the stand-in where no row names it outright. Null when either step has nothing.
 *   -> { sat, row }, the stand-in the row is for and the row itself.
 */
export function saddleRow(sat, { logical, saddles }, alike = null) {
  const want = norm(sat);
  const l = (logical ?? []).find((r) => norm(r.sat_name) === want) ?? (alike ? (logical ?? []).find((r) => alike(norm(r.sat_name))) : null);
  const row = l ? (saddles ?? []).find((r) => norm(r.logical_saddle_name) === norm(l.logical_saddle_name)) : null;
  return row ? { sat: norm(l.sat_name), row } : null;
}

/**
 * The body of the vehicle whose template names `appearance`:
 *
 *   { appearance }          the file to show: the one the tables name; the same name's skeletal file where that one is
 *                           not in the archives (the plain AT-RT's row names a still model nobody ever made); and the
 *                           appearance itself where the tables have no row for it.
 *   { walksAs }             another vehicle's skeletal appearance, for a skeletal body that has no animation table: the
 *                           one whose row names the same client data file and that stands on the same skeleton. The plain
 *                           AT-RT's row names the camouflaged one's, so the two are one machine in two coats.
 *
 * Null where nothing the rules name is in the archives.
 */
export function vehicleBody(vfs, appearance) {
  const own = norm(appearance);
  const both = tables(vfs);
  const rowOf = (sat) => saddleRow(sat, both)?.row ?? null;
  const row = rowOf(own);
  const named = norm(row?.saddle_appearance_name) || own;
  const shown = [KEPT_STILL[named], named, named.replace(/\.[^./]+$/, '.sat')].find((f) => f && vfs.has(f));
  if (!shown) return null;
  const sat = satOf(vfs, shown);
  if (!sat || sat.table || !row?.client_data_filename) return { appearance: shown, walksAs: null };
  const twin = both.logical
    .map((r) => norm(r.sat_name))
    .filter((s) => s !== own && s !== shown && norm(rowOf(s)?.client_data_filename) === norm(row.client_data_filename))
    .map((s) => satOf(vfs, s))
    .find((s) => s?.table && s.skeleton === sat.skeleton);
  return { appearance: shown, walksAs: twin ? twin.path : null };
}

/**
 * The levels of the plain AT-RT that are torn in SOE's own files. Its two finest have lost every part painted with a
 * second picture sheet, whose material is not in the archives either (the ankles, the handles, half the wheels), and the
 * points left hang on each other's joints: at the first step the machine flies apart. The third is whole, on its own
 * joints, and has the blaster the camouflaged one lacks, so it is the finest one shown.
 */
const TORN = new Set(['appearance/mesh/walker_at_rt_reg_l0.mgn', 'appearance/mesh/walker_at_rt_reg_l1.mgn']);

/**
 * The archives with one vehicle's meshes under another's names, for a body that walks as another does (`walksAs`): its
 * twin's appearance read through this has the twin's skeleton, table and clips, and this body's own meshes, without the
 * levels that are torn. Null where the two are not made of the same number of meshes.
 */
export function inTheCoatOf(vfs, body, twin) {
  const mine = satOf(vfs, norm(body))?.meshes ?? [];
  const theirs = satOf(vfs, norm(twin))?.meshes ?? [];
  if (!mine.length || mine.length !== theirs.length) return null;
  const swap = new Map(theirs.map((m, i) => [m, mine[i]]));
  const file = (name) => swap.get(norm(name)) ?? name;
  return { ...vfs, has: (name) => !TORN.has(norm(name)) && vfs.has(file(name)), read: (name) => vfs.read(file(name)) };
}

/** What a run that built the vehicles stamps into the gallery's manifest (`bodyFormat`). 1: every body by the client's table. */
export const GALLERY_BODY_FORMAT = 1;

/** Whether a gallery's vehicles have the bodies the client's table names, as `status` reads it -> { stale, why }. */
export function galleryBodyStatus(manifest, index) {
  const vehicles = (index?.sections ?? []).find((s) => s?.id === 'vehicles')?.items?.length ?? 0;
  const stale = vehicles > 0 && (Number(manifest?.bodyFormat) || 0) < GALLERY_BODY_FORMAT;
  return { stale, why: stale ? 'its jetpacks and the Light Bending BARC are ten-centimetre boxes nobody can see, and the two Command Vehicles and the plain AT-RT are missing: it was converted before a vehicle got the body the client names for it' : '' };
}
