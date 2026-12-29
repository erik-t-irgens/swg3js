// Every prop and every piece of furniture in the game, as one pack a player can put down.
//
// The worlds' own packs already carry whatever their snapshots place, which is a few thousand models
// scattered over eighteen folders and keyed on where they happen to stand. This is the other thing:
// the whole catalogue, keyed on what a thing **is**, so the game can offer all of it and a player can
// stand any of it anywhere.
//
// What counts as a prop is everything under `object/tangible/`, `object/static/` and
// `object/installation/` that is not a weapon, a piece of armour, clothing, a ship part, a deed or a
// schematic -- the owner's rule, and those exclusions are things the game already has somewhere else
// of its own. Measured over the retail archives: 9,929 templates match, 8,967 of them resolve to a
// mesh, and those come to **3,002 distinct appearances**, because a template is a thing in the game
// and an appearance is a model and dozens of templates share one (every colour of a chair, every
// world's copy of a crate).
//
// Two of the four rules here are about not converting the same model twice. A prop is written once
// per appearance and every template that names it points at that one model, so the pack is three
// thousand models and nine thousand things rather than nine thousand of each.
//
// Dependency-free but for node's own modules; the conversion itself is handed in, so this stays
// testable. Shared with tools/swg/tests/props.test.ts.
import { oursId } from './oursEntries.mjs';

/** The pack this writes. A pack written by an older run is asked for again rather than read. */
export const PROPS_PACK_VERSION = 1;

/**
 * The skeletal props: a template whose appearance is a skeleton's (a `.sat`: the creature statues, the armour lying
 * about, the beast trophies) is stood still and written as an ordinary prop's model (cli.mjs `convertSat`'s `bake`).
 * A pack carries this number once it was written so; `status` asks for one that does not, since every skeletal
 * template was left out before (437 of them over SOE's final files), and the pack's version stays 1 so a build
 * that reads none of this reads the pack as it always did.
 */
export const PROPS_SKELETAL_FORMAT = 1;

/**
 * The hangar's ship models whose templates name another ship's model, put right (the owner's word, on a picture of each).
 * SOE made the right model for five of them and never named it: the TIE advanced stood as the aggressor, the Imperial
 * Guard's interceptor and the modified TIE fighter as the plain ones, the first light Black Sun fighter as the second
 * and the Hutt gunship as the Kimogila. The TIE/In has no model of its own and stood as the bomber: it stands as the TIE
 * fighter, whose hull is the same size in every way. The models they stood as keep their own templates, so nothing is
 * lost. `name` where the client calls two of them the same. An appearance the mount has not got is passed over.
 */
const HANGAR = 'object/tangible/tcg/series5/hangar_ships/shared_';
export const PROP_LOOKS = {
  [`${HANGAR}tie_advanced.iff`]: { appearance: 'appearance/tie_advanced_model.apt' },
  [`${HANGAR}tie_interceptor_imperial_guard.iff`]: { appearance: 'appearance/tie_interceptor_imperial_guard_model.apt' },
  [`${HANGAR}tie_fighter_modified.iff`]: { appearance: 'appearance/tie_fighter_modified_model.apt', name: 'TIE Fighter (modified)' },
  [`${HANGAR}tie_fighter_in.iff`]: { appearance: 'appearance/tie_fighter_model.apt' },
  [`${HANGAR}black_sun_fighter_light_01.iff`]: { appearance: 'appearance/blacksun_fighter_light_model.apt' },
  [`${HANGAR}hutt_fighter_heavy_03.iff`]: { appearance: 'appearance/hutt_fighter_heavy_s03_model.apt' },
};

/**
 * Whether a template is one of the hangar's ship models, which are painted as the ships command paints a ship nobody has
 * painted: their shaders are the hulls' own, whose plain picture is the bare pattern and whose colours are two further
 * passes at the shader's defaults, so that converted as furniture is, every one of them stood grey.
 */
export const isHangarShip = (template) => String(template ?? '').toLowerCase().replace(/\\/g, '/').startsWith(HANGAR);

/**
 * A pack carries this number once the hangar's ships are what their names say (1, `PROP_LOOKS`) and wear their paint (2,
 * `isHangarShip`); `status` asks for one that is behind.
 */
export const PROPS_LOOKS_FORMAT = 2;

/** The group the props of ours are shown under (oursEntries.mjs): one of their own, whatever folder their art is from. */
export const OURS_PROP_GROUP = 'ours';

/**
 * What counts as a prop: scenery and furniture, and nothing the game already has a home for.
 *
 * Kept as two patterns rather than a list of folders, because the archives' own tree is what says
 * what a thing is and a list would go stale the moment one more folder was read.
 */
export const PROP_ROOTS = /^object\/(tangible|static|installation)\//;
/**
 * And what is left out. Each of these the game already has a home for.
 *
 * `space/` is the one that is a judgement rather than an obvious exclusion, so it is said plainly:
 * those are the stations and the capital hulls, the `space` command already converts every one of
 * them into the zone it belongs to, and they are three hundred to seven hundred metres across --
 * nothing anybody places by hand. Measured, they are 115 models and **226 MB of the pack's 1,138**,
 * which is a fifth of it for nothing that is not already converted twice over.
 */
export const PROP_NOT = /^object\/(tangible|static)\/space\/|^object\/(tangible\/(wearables|armor|weapon|component|ship|deed|schematic|loot\/creature|hair)|draft_schematic)\//;

/**
 * The trading-card decorations are SOE's own retail props (the owner's default, the design's D16): `tcg/` left the
 * refused folders, which carried no reason for it. What of it is not a prop stays out [ours]: a template whose name
 * says it is a deed of some kind or an instant travel terminal (`PROP_TCG_NOT`), and one drawn as a datapad
 * (`PROP_TCG_DATAPAD`, the look every card's deed and voucher wears).
 */
export const PROP_TCG = /^object\/tangible\/tcg\//;
export const PROP_TCG_NOT = /structure_deed_|vehicle_deed_|deed_|instant_travel_terminal_/;
export const PROP_TCG_DATAPAD = /datapad/;

/**
 * Whether a template path is a prop this pack should carry. `appearanceOf(template)`, when given, names a
 * trading-card template's appearance, so one drawn as a datapad is left out.
 */
export function isProp(template, appearanceOf = null) {
  const t = String(template ?? '').toLowerCase().replace(/\\/g, '/');
  if (!/shared_[^/]+\.iff$/.test(t)) return false;
  if (!PROP_ROOTS.test(t) || PROP_NOT.test(t)) return false;
  if (PROP_TCG.test(t)) {
    if (PROP_TCG_NOT.test(t.split('/').pop())) return false;
    const app = appearanceOf?.(template);
    if (app && PROP_TCG_DATAPAD.test(String(app).toLowerCase())) return false;
  }
  return true;
}

/**
 * Which group a prop is shown under: the two folders below `object/`, which is the game's own
 * arrangement and is what a player is looking for when they scroll a list of three thousand things.
 */
export function propGroup(template) {
  const parts = String(template ?? '').replace(/\\/g, '/').split('/');
  return parts.slice(1, 3).join('/') || 'other';
}

/** A prop's own id: its template's file name, which is unique across the archives. */
export function propId(template) {
  return String(template ?? '')
    .replace(/^.*\//, '')
    .replace(/^shared_/, '')
    .replace(/\.iff$/, '');
}

/**
 * How big a thing is, in metres, from its bounds: what the list shows and what the placement's own
 * footprint is worked out from.
 */
export function propSize(bounds) {
  if (!bounds) return { w: 0, h: 0, d: 0 };
  const e = [0, 1, 2].map((k) => Math.abs(bounds.max[k] - bounds.min[k]));
  return { w: Number(e[0].toFixed(2)), h: Number(e[1].toFixed(2)), d: Number(e[2].toFixed(2)) };
}

/**
 * Build the pack.
 *
 * `deps.convert(template)` answers `{ model, file, bounds, icon }` or `{ skip }`; it is the caller's,
 * so this file opens no archive. `deps.describe(template, id)` is the backpack's own name,
 * description and slots reader; `deps.appearanceOf(template)` a template's appearance, for `isProp`.
 */
export function buildProps(templates, deps, { log = () => {}, limit = Infinity } = {}) {
  const props = [];
  const skipped = [];
  const reasons = new Map();
  const groups = new Map();
  let n = 0;
  for (const template of templates) {
    if (!isProp(template, deps.appearanceOf ?? null)) continue;
    if (n >= limit) break;
    n++;
    const r = deps.convert(template);
    if (!r || r.skip) {
      const why = String(r?.skip ?? 'failed').replace(/:.*$/, '');
      skipped.push({ template, why: r?.skip ?? 'failed' });
      reasons.set(why, (reasons.get(why) ?? 0) + 1);
      continue;
    }
    const id = propId(template);
    const group = propGroup(template);
    const entry = { id, template, group, model: r.model, file: r.file, bounds: r.bounds ?? null, size: propSize(r.bounds) };
    const d = deps.describe?.(template, id);
    if (d) Object.assign(entry, { name: d.name, description: d.description });
    if (PROP_LOOKS[template]?.name) entry.name = PROP_LOOKS[template].name;
    if (r.icon !== undefined) entry.icon = r.icon;
    props.push(entry);
    groups.set(group, (groups.get(group) ?? 0) + 1);
  }
  for (const [g, c] of [...groups].sort((a, b) => b[1] - a[1])) log(`  ${String(c).padStart(5)}  ${g}`);
  if (skipped.length) log(`left out: ${[...reasons].sort((a, b) => b[1] - a[1]).map(([w, c]) => `${c} ${w}`).join('; ')}`);
  return { props, skipped };
}

/**
 * The props of ours (oursEntries.mjs): each table row stood as a template's prop is, by `deps.convert(row)` (`{ model,
 * file, bounds, icon }` or `{ skip }`), in the group of their own, named as the table names it and marked ours. A row
 * whose appearance `deps.has` says the mount has not got is left out and counted (`missing`), never an error.
 */
export function buildOursProps(rows, deps) {
  const props = [];
  const skipped = [];
  let missing = 0;
  for (const row of rows ?? []) {
    if (!deps.has(row.appearance)) {
      missing++;
      continue;
    }
    const r = deps.convert(row);
    if (!r || r.skip) {
      skipped.push({ template: null, appearance: row.appearance, why: r?.skip ?? 'failed' });
      continue;
    }
    const id = oursId(row);
    props.push({ id, template: null, group: OURS_PROP_GROUP, model: r.model, file: r.file, bounds: r.bounds ?? null, size: propSize(r.bounds), name: row.name, description: null, ...(r.icon !== undefined ? { icon: r.icon } : {}), ours: true });
  }
  return { props, skipped, missing };
}

/**
 * The props of the client's interior layout files (`ilf.mjs`): a pack carries this number once the things those files stand
 * that the three roots leave out are in it (`buildInteriorProps`), and each skeletal model carries the metres it was raised
 * by (`lift`), which a piece stood at the file's own place takes back off. `status` asks for a pack without it, since a
 * building's furniture then has no model for the pieces its world's own pack does not carry.
 */
export const PROPS_INTERIOR_FORMAT = 1;

/**
 * The things the interior layout files stand that `isProp` refuses (`templates`, every template any file names): a
 * building folder's statics (Kashyyyk's cave columns, Endor's lake rails), the worn pieces stood on display (a skeletal
 * appearance, stood still at its bind pose as the skeletal props are: a garment the client drew where its file put it, with
 * nobody in it), a crafting component on a shelf. A sound object or a cell is never one; anything that does not resolve to a
 * model is left out with why. Marked `interior`, in its own group by the two folders below `object/`, so the Props tab shows
 * them beside the rest and nothing reads them as one of the catalogue's own.
 */
export function buildInteriorProps(templates, deps) {
  const props = [];
  const skipped = [];
  let worn = 0;
  for (const template of [...templates].sort()) {
    if (isProp(template, deps.appearanceOf ?? null)) continue;
    if (/^object\/(soundobject|cell)\//.test(template)) continue;
    const r = deps.convert(template);
    if (!r || r.skip) {
      skipped.push({ template, why: r?.skip ?? 'failed' });
      continue;
    }
    const id = propId(template);
    const entry = { id, template, group: propGroup(template), model: r.model, file: r.file, bounds: r.bounds ?? null, size: propSize(r.bounds), interior: true };
    const d = deps.describe?.(template, id);
    if (d) Object.assign(entry, { name: d.name, description: d.description });
    if (r.icon !== undefined) entry.icon = r.icon;
    if (/\/wearables\/|\/armor\//.test(template)) worn++;
    props.push(entry);
  }
  return { props, skipped, worn };
}

/** What `status` reads back. */
export function propCounts(manifest) {
  const props = manifest?.props ?? [];
  const skeletalModels = new Set((manifest?.models ?? []).filter((m) => m.skeletal).map((m) => m.id));
  return {
    props: props.length,
    models: new Set(props.map((p) => p.model)).size,
    groups: new Set(props.map((p) => p.group)).size,
    named: props.filter((p) => p.name).length,
    iconed: props.filter((p) => p.icon).length,
    skeletal: props.filter((p) => skeletalModels.has(p.model)).length,
    ours: props.filter((p) => p.ours).length,
  };
}
