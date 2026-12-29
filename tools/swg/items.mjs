// What an item is, for the backpack: its name and description (string ids on its template), the
// body slots it occupies (the arrangement file its template names), and which species may wear it
// (datatables/appearance/appearance_table.iff). Pure: reads the archives through the vfs handed in
// and writes nothing, so every rule is tested on synthetic files (tools/swg/tests/items.test.ts).
//
// Layouts, as the client's files hold them:
//   string id parameter   int8 1, then presence byte + table cstring, presence byte + key cstring
//                         (a base template carries the table with an empty key)
//   arrangement           FORM ARGD > FORM 0000 > ARG * ("ARG" and a space); each ARG one alternative,
//                         a run of NUL-terminated slot names
//   slot descriptor       FORM SLTD > FORM 0000 > DATA, NUL-terminated slot names
//   appearance table      a datatable: "Object Template Name" (shared_<id>), then a column per species
//                         and gender ("Male Human" .. "Female Sullustan"), each cell ':default',
//                         ':block', ':hide' or that species' own appearance path
import { childrenOf, isForm, parseIff } from './iff.mjs';
import { localize, parseDatatable } from './datatable.mjs';
import { resolveTemplateParam, stringParam } from './objtemplate.mjs';
import { decodeStringId } from './mobiles.mjs';

export const APPEARANCE_TABLE = 'datatables/appearance/appearance_table.iff';
export const PLAYER_SLOTS = 'abstract/slot/descriptor/player.iff';

/** NUL-separated names in a chunk's bytes, empty runs dropped. */
function cstrings(data) {
  const out = [];
  let start = 0;
  for (let i = 0; i <= data.length; i++) {
    if (i === data.length || data[i] === 0) {
      if (i > start) out.push(Buffer.from(data.buffer, data.byteOffset + start, i - start).toString('latin1'));
      start = i + 1;
    }
  }
  return out;
}

/** The version form under a root (FORM 0000 and the like), or the root itself when it has none. */
function versionForm(root) {
  return root.children.find(isForm) ?? root;
}

/** FORM ARGD > FORM 0000 > ARG *: each ARG one alternative, NUL-separated slot names, deduplicated within it. */
export function parseArrangement(root) {
  if (!isForm(root) || root.type !== 'ARGD') throw new Error(`not an arrangement: ${root.type ?? root.tag}`);
  const out = [];
  for (const arg of childrenOf(versionForm(root), 'ARG ')) {
    const slots = [...new Set(cstrings(arg.data))];
    if (slots.length) out.push(slots);
  }
  return out;
}

/** FORM SLTD > FORM 0000 > DATA: NUL-separated slot names. */
export function parseSlotDescriptor(root) {
  if (!isForm(root) || root.type !== 'SLTD') throw new Error(`not a slot descriptor: ${root.type ?? root.tag}`);
  const out = [];
  for (const data of childrenOf(versionForm(root), 'DATA')) out.push(...cstrings(data.data));
  return out;
}

/** A string id parameter that is set: both table and key non-empty (decodeStringId from mobiles.mjs underneath). */
export function setStringId(buf) {
  const s = decodeStringId(buf);
  return s && s.table && s.key ? { table: s.table, key: s.key } : null;
}

/** The table of a string id parameter whether or not its key is set: the fallback's table. */
function stringIdTable(buf) {
  const s = decodeStringId(buf);
  return s && s.table ? s.table : null;
}

/** Trim, CRLF to LF, strip \#rrggbb and \#. colour codes; '' becomes null. */
export function cleanText(s) {
  if (s === null || s === undefined) return null;
  const t = String(s)
    .replace(/\r\n?/g, '\n')
    .replace(/\\#[0-9a-fA-F]{6}/g, '')
    .replace(/\\#\./g, '')
    .trim();
  return t === '' ? null : t;
}

export function newItemCaches() {
  return { params: new Map(), strings: new Map(), arrangements: new Map() };
}

/** Text for table:key through string/en/<table>.stf, cleaned; null when the table or the key is absent or unreadable. */
function lookUp(vfs, table, key, caches) {
  try {
    return cleanText(localize(vfs, `${table}:${key}`, caches.strings));
  } catch {
    // A string table that will not read counts as absent, for this and every later lookup.
    caches.strings.set(table, new Map());
    return null;
  }
}

/**
 * An item's name and description: the first set string id along the chain (resolveTemplateParam with setStringId),
 * localized; failing that for the name, the chain's table (the first objectName table met, key or not) with the
 * item's id as key. Nulls when nothing resolves.
 */
export function itemText(vfs, template, id, caches) {
  const text = (param) => {
    const sid = resolveTemplateParam(vfs, template, param, setStringId, caches.params);
    return sid ? lookUp(vfs, sid.table, sid.key, caches) : null;
  };
  let name = text('objectName');
  if (name === null && id) {
    const table = resolveTemplateParam(vfs, template, 'objectName', stringIdTable, caches.params);
    if (table) name = lookUp(vfs, table, id, caches);
  }
  return { name, description: text('detailedDescription') };
}

/** The arrangement named along the chain, parsed (cached per file); null when none is named or it will not read. */
export function itemSlots(vfs, template, caches) {
  const raw = resolveTemplateParam(vfs, template, 'arrangementDescriptorFilename', stringParam, caches.params);
  if (!raw) return null;
  return arrangementSlots(vfs, raw, caches);
}

/**
 * An arrangement file's slots, parsed (cached per file); null when it is not in the archives or will not read. What a
 * template names, or what an entry of ours takes (oursEntries.mjs: a garment of ours names the client arrangement).
 */
export function arrangementSlots(vfs, raw, caches) {
  const file = String(raw).replace(/\\/g, '/').replace(/^\//, '');
  if (caches.arrangements.has(file)) return caches.arrangements.get(file);
  let slots = null;
  try {
    const path = vfs.has(file) ? file : vfs.has(file.toLowerCase()) ? file.toLowerCase() : null;
    if (path) {
      const parsed = parseArrangement(parseIff(vfs.read(path)));
      slots = parsed.length ? parsed : null;
    }
  } catch {
    slots = null;
  }
  caches.arrangements.set(file, slots);
  return slots;
}

export function describeItem(vfs, template, id, caches) {
  const { name, description } = itemText(vfs, template, id, caches);
  return { name, description, slots: itemSlots(vfs, template, caches) };
}

/** An appearance path as the archives key it: forward slashes, no leading slash, trimmed. */
function normPath(p) {
  return String(p).trim().replace(/\\/g, '/').replace(/^\//, '');
}

/** appearance_table.iff as Map<'shared_<id>', row>; an empty Map when the table is absent. */
export function readAppearanceTable(vfs) {
  const out = new Map();
  if (!vfs.has(APPEARANCE_TABLE)) return out;
  let table;
  try {
    table = parseDatatable(parseIff(vfs.read(APPEARANCE_TABLE)));
  } catch {
    return out;
  }
  const key = table.columns[0];
  for (const row of table.rows) {
    // The rows name the template's file without .iff; a full path is taken down to that as well.
    const k = String(row[key] ?? '').trim().replace(/\\/g, '/').replace(/^.*\//, '').replace(/\.iff$/i, '').toLowerCase();
    if (k && !out.has(k)) out.set(k, row);
  }
  return out;
}

/** "Female Twi'lek" -> 'twilek_female', "Male MonCal" -> 'moncal_male': lower case, letters only, then the gender. */
export function columnSpecies(column) {
  const m = /^\s*(male|female)\s+(.+?)\s*$/i.exec(String(column ?? ''));
  if (!m) return null;
  const species = m[2].toLowerCase().replace(/[^a-z]/g, '');
  return species ? `${species}_${m[1].toLowerCase()}` : null;
}

/** The column a species id reads (the inverse of columnSpecies over the table's own columns). */
export function speciesColumn(columns, speciesId) {
  const want = String(speciesId ?? '').toLowerCase();
  return columns.find((c) => columnSpecies(c) === want) ?? null;
}

/**
 * What one cell of the table means for the folder converting it. `cell` is the row's value in the folder's own column
 * (undefined when there is no row); `ownSat` the template's appearance (normalised); `has` the vfs test.
 * - { verdict: 'block' | 'hide' | 'default', sat: ownSat }        for ':block', ':hide', ':default' and no row;
 * - { verdict: 'own', sat: <path normalised> }                     for a path the archives hold (the path wins);
 * - { verdict: 'default', sat: ownSat, missing: true }             for a path they lack, or a '.satx' typo.
 * `took` is true when the returned sat differs from ownSat (for the summary's "took the table's appearance" count).
 */
export function appearanceFor(cell, ownSat, has) {
  const value = cell === null || cell === undefined ? '' : String(cell).trim();
  const verdictOf = { ':block': 'block', ':hide': 'hide', ':default': 'default' };
  if (!value) return { verdict: 'default', sat: ownSat, took: false };
  const word = verdictOf[value.toLowerCase()];
  if (word) return { verdict: word, sat: ownSat, took: false };
  if (value.startsWith(':')) return { verdict: 'default', sat: ownSat, took: false, missing: true };
  const path = normPath(value);
  // The table's typos (19 '.satx', one '.satxx') name nothing; the client's handling of them is not in the data.
  if (/\.satx+$/i.test(path)) return { verdict: 'default', sat: ownSat, took: false, missing: true };
  const found = has(path) ? path : has(path.toLowerCase()) ? path.toLowerCase() : null;
  if (!found) return { verdict: 'default', sat: ownSat, took: false, missing: true };
  if (ownSat && found.toLowerCase() === String(ownSat).toLowerCase()) return { verdict: 'own', sat: ownSat, took: false };
  return { verdict: 'own', sat: found, took: true };
}

/** A row's cells of one gender, by species id, in the order of the ids. */
function cellsOf(row, gender) {
  const suffix = String(gender ?? '').toLowerCase().startsWith('f') ? '_female' : '_male';
  return Object.keys(row ?? {})
    .map((column) => [columnSpecies(column), row[column]])
    .filter(([species]) => species?.endsWith(suffix))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The table's verdict for one gender's columns, the `fit` of a converted wardrobe entry: the species that cannot wear the
 * piece and those that wear it unseen. Undefined when every species of that gender wears it. A species with a cut of its
 * own is not here: the cut stands on the entry itself (`tableCuts`).
 */
export function fitFrom(row, gender) {
  const block = [];
  const hide = [];
  for (const [species, cell] of cellsOf(row, gender)) {
    const { verdict } = appearanceFor(cell, null, () => false);
    if (verdict === 'block') block.push(species);
    else if (verdict === 'hide') hide.push(species);
  }
  const fit = { ...(block.length ? { block } : {}), ...(hide.length ? { hide } : {}) };
  return Object.keys(fit).length ? fit : undefined;
}

/**
 * The wardrobe folder a species of a gender dresses from: its own where there is one, else the human one of its gender, else
 * null (`there(folder)` says which there are), as `Character.catalogue` looks for one (src/player/character.ts).
 */
export function wardrobeFolder(species, gender, there) {
  return [species, `human_${gender}`].find(there) ?? null;
}

/** Whether a species dresses from a wardrobe folder, where `folders` are the names a wardrobe is converted under. */
export function dressesFrom(species, folder, folders) {
  return wardrobeFolder(species, /_female$/.test(species) ? 'female' : 'male', (f) => f === folder || folders.includes(f)) === folder;
}

/**
 * The cuts of one piece the table's row names for the other species that dress from a folder: `cuts`, a file each with the
 * species that share it, and `lacking`, the cells that name a file the archives have not got, whose species wear the piece
 * as it is. `sat` is the appearance converted for the folder's own species (`speciesId`), whose cell chose it and is passed
 * over here, and `dresses(species)` answers `dressesFrom`.
 */
export function tableCuts(row, gender, sat, has, speciesId, dresses) {
  const cuts = new Map();
  const lacking = [];
  for (const [species, cell] of cellsOf(row, gender)) {
    if (species === speciesId || !dresses(species)) continue;
    const a = appearanceFor(cell, sat, has);
    if (a.missing) lacking.push({ species, cell: String(cell).trim() });
    else if (a.took) (cuts.get(a.sat) ?? cuts.set(a.sat, []).get(a.sat)).push(species);
  }
  return { cuts: [...cuts].map(([cut, species]) => ({ sat: cut, species })), lacking };
}

/**
 * When a cut is the piece it stands for. The table's rows for the war's assault gloves name a helmet for four species, and
 * those of a Wookiee's marine bracers each name the other arm's, so a cut is held against the piece itself: `share` of up
 * to `points` of the piece's points must have a point of the cut within `near` metres, both in the pose they were made in.
 * Of all the table's cuts the wrong ones cover nothing at all and the least of the right ones four fifths (the chef's
 * jacket for a pilot's suit), so half tells them apart. Neither the joints a piece hangs on nor the box about it does: a
 * Wookiee's bracelet hangs on the other joint of its forearm. `near` is wider than a cut stands off the piece for a longer
 * muzzle or a wider shoulder and narrower than the way from one piece to another: from 10 cm to 30 it tells the same ones
 * apart, and at 5 a right one falls under half. `points` keeps the asking short: a piece has thousands, and a few hundred
 * spread over it say a share to a hundredth or so.
 */
export const CUT_COVER = { near: 0.15, share: 0.5, points: 400 };

/** How much of a piece a cut lies over, 0 to 1, by `CUT_COVER`: both as x, y, z after one another. */
export function coverShare(piece, cut, { near, points } = CUT_COVER) {
  const count = Math.floor(piece.length / 3);
  if (!count || cut.length < 3) return 0;
  const step = Math.max(1, Math.floor(count / points));
  let asked = 0;
  let met = 0;
  for (let i = 0; i < count; i += step) {
    asked++;
    for (let j = 0; j + 2 < cut.length; j += 3) {
      const dx = piece[i * 3] - cut[j];
      const dy = piece[i * 3 + 1] - cut[j + 1];
      const dz = piece[i * 3 + 2] - cut[j + 2];
      if (dx * dx + dy * dy + dz * dz > near * near) continue;
      met++;
      break;
    }
  }
  return met / asked;
}

/** The same appearance for the other side of the body (`bracer_r_m.sat` for `bracer_l_m.sat`), or null for one that names no side. */
export function otherSide(sat) {
  const other = String(sat).replace(/_([lr])(?=[_.][^/]*$)/, (_, side) => (side === 'l' ? '_r' : '_l'));
  return other === sat ? null : other;
}

/**
 * The file a species wears for a cut the table names: the file itself where it covers the piece, the same one for the other
 * side where only that does (a pair of rows that name each other's), and null where neither does, which leaves the species
 * the piece as it is. `cover(sat)` answers `coverShare` for a file.
 */
export function cutToWear(sat, has, cover) {
  if (cover(sat) >= CUT_COVER.share) return sat;
  const other = otherSide(sat);
  return other && has(other) && cover(other) >= CUT_COVER.share ? other : null;
}

/**
 * Points of a cut hung on the wrong side of the body, set right. In four of the Trandoshans' Jedi robes one point of the right
 * trouser hem hangs on the left shin, and draws a spike of cloth out of the leg as soon as the legs part. A point that hangs
 * mostly on one side's joint while every point it shares a triangle with hangs mostly on the other side's twin of it takes the
 * twin. Mostly is over 0.6 of its weight: at anything from a half up the rule sets those four and no other point of any cut,
 * and under a half a point of a Wookiee's jacket as well. `groups` are a mesh's as `skinnedPrimitives` gives them, written in
 * place, `joints` the skeleton's joint names in order. Answers how many points it set.
 */
export function setStrayPoints(groups, joints) {
  const twin = joints.map((n) => (/^[lr][A-Z]/.test(n) ? joints.indexOf((n[0] === 'l' ? 'r' : 'l') + n.slice(1)) : -1));
  let set = 0;
  for (const p of groups.flatMap((g) => g.primitives)) {
    const main = Array.from({ length: p.joints.length / 4 }, (_, v) => {
      for (let k = v * 4; k < v * 4 + 4; k++) if (p.weights[k] > 0.6) return p.joints[k];
      return -1;
    });
    const near = new Map();
    for (let t = 0; t + 2 < p.indices.length; t += 3) {
      const corners = [p.indices[t], p.indices[t + 1], p.indices[t + 2]];
      for (const v of corners) if (main[v] >= 0 && twin[main[v]] >= 0) (near.get(v) ?? near.set(v, []).get(v)).push(...corners.filter((o) => o !== v));
    }
    for (const [v, others] of near) {
      if (!others.length || !others.every((o) => main[o] === twin[main[v]])) continue;
      for (let k = v * 4; k < v * 4 + 4; k++) if (p.joints[k] === main[v]) p.joints[k] = twin[main[v]];
      set++;
    }
  }
  return set;
}

/** A wardrobe converted with the other species' cuts says so (`cutsFormat` in its `wardrobe.json`). */
export const CUTS_FORMAT = 1;

/**
 * Why `status` asks for a wardrobe folder again for the cuts, or null: one other species dress from (`dressesFrom`), stamped
 * before the cuts were converted, or stamped and holding none, so a broken run's stamp cannot pass for them.
 */
export function wardrobeCutStatus(wardrobe, folder) {
  if (!/^human_/.test(folder)) return null;
  if ((wardrobe?.cutsFormat ?? 0) < CUTS_FORMAT) return "was converted before the other species' own cuts were (their helmets, a Wookiee's robes and armour)";
  return (wardrobe.items ?? []).some((i) => i?.cuts?.length && !i.ours) ? null : "holds none of the other species' own cuts";
}

/**
 * What the wardrobe command does with one template (tools/swg/cli.mjs, case 'wardrobe'), kept here so its rules are
 * tested. `cell` is the row's value in the folder's own column (undefined with no row or no column), `templateSat` the
 * template's appearance (normalised), `ownChoice` what the template alone gives after the gender swap, `has` the vfs
 * test, and `wear(path)` converts one appearance for the folder, returning `{ satPath, ... }` or throwing.
 * - A species' own cut wins over the template (the men's bracelets, the Ithorian pieces); a path the archives lack, or
 *   misspelt, is the template's own (`missing`).
 * - A cut that will not convert (six Ithorian camouflage pieces whose meshes the archives hold stripped) is worn as the
 *   template names it: `made` is the template's, `fellBack` true.
 * - Nothing built while the folder's own column says ':hide' is worn unseen (`unseen`: the item takes its slots and
 *   nothing is drawn); nothing built otherwise is a failure (`error`, the last error thrown).
 * - `took` is true when the appearance built differs from `ownChoice`: the table changed the mesh.
 * Returns { verdict, missing, made, fellBack, took, unseen, error }; exactly one of made, unseen and error is set.
 */
export function wardrobeChoice(cell, templateSat, ownChoice, has, wear) {
  const a = appearanceFor(cell, templateSat, has);
  const out = { verdict: a.verdict, missing: !!a.missing, made: null, fellBack: false, took: false, unseen: false, error: null };
  try {
    out.made = wear(a.sat);
  } catch (err) {
    out.error = err;
    if (a.took) {
      try {
        out.made = wear(templateSat);
        out.fellBack = true;
        out.error = null;
      } catch (again) {
        out.error = again;
      }
    }
  }
  if (out.made) out.took = out.made.satPath !== ownChoice;
  else if (a.verdict === 'hide') {
    out.unseen = true;
    out.error = null;
  }
  return out;
}

/** For status: how many entries carry name, slots (the key present, null allowed), icon, fit, cuts for other species, and how many are worn-unseen (parts empty). */
export function itemPackStatus(items) {
  const list = Array.isArray(items) ? items : [];
  let named = 0, slotted = 0, iconed = 0, fitted = 0, cut = 0, unseen = 0, missingKeys = false;
  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    if (!('slots' in it)) missingKeys = true;
    if (typeof it.name === 'string' && it.name) named++;
    if (Array.isArray(it.slots) && it.slots.length) slotted++;
    if (typeof it.icon === 'string' && it.icon) iconed++;
    if (it.fit && typeof it.fit === 'object') fitted++;
    if (Array.isArray(it.cuts) && it.cuts.length) cut++;
    if (Array.isArray(it.parts) && it.parts.length === 0) unseen++;
  }
  return { items: list.length, named, slotted, iconed, fitted, cut, unseen, missingKeys };
}
