// Entries of ours: the art SOE made that nothing in the client names.
//
// Some appearance files are reached by no object template, table, client data, layout, snapshot or string the
// client carries: sixty-six that SOE's last publishes added (the census, `soe-complete/devtree/new-content.md`),
// and some that lie in the older archives the same way (a second Imperial and a second Rebel cape, four rifles, a
// saddled lantern bird, ships' models and hunting trophies, a tall tree house, twelve of Coronet's buildings with
// rooms in them). They are SOE's own retail art, but with no template there is nothing for any of the
// converter's commands to find, so the only way into a menu is an entry of ours. The table that makes them is
// `manifests/ours-entries.json`, committed: a row an appearance, holding only the appearance's path, the menu it
// reaches, a name of ours, and what the client's files cannot say of it: for a garment the client arrangement it
// takes and the bodies it fits; `like`: the thing of the game's it is another make of, by that thing's own id in the
// pack, from which it takes everything a template would have said (`oursLike` below), as a house takes its ground from
// the house it is like; and `size`: the metres a prop is brought to along its longest side, since the ships' models SOE
// made for a table are 4 to 17 m long as they lie. Nothing in it is the client's words or a string id.
//
// Every menu reads it through the command that converts that menu (`OURS_COMMANDS`): the give tab's clothes
// (`wardrobe`), the hair grid (`wardrobe` for the meshes, `customization` for the grid's rows), the NPC tab
// (`mobiles`), the props tab (`props`), the rack (`weapons`), the mounts (`creatures`), the houses (`gallery` for
// the building, `deeds` for its deed) and the buildings that are only looked at (`gallery`). Each stands a row as it
// would a template's entry and marks it ours (`ours: true`), as a deed of ours is marked, so every menu can say
// which are the game's and which are ours. A row whose appearance the mount has not got (an older install, or one
// without SOE's final names list) is left out and counted, never an error.
//
// Twenty of the sixty-six late ones are not rows, each for the reason below; they are named here and not in the
// table, which holds rows and nothing else.
//
// Dependency-free but for node's own modules. Shared with tools/swg/tests/oursEntries.test.ts.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/** The committed table. */
export const OURS_URL = new URL('./manifests/ours-entries.json', import.meta.url);

/** The menus a row may reach, by the word the table uses. */
export const OURS_MENUS = ['clothes', 'hair', 'npc', 'props', 'weapon', 'mount', 'house', 'building'];

/** Every field a row may carry, and nothing else. */
export const OURS_FIELDS = ['appearance', 'menu', 'name', 'slot', 'fits', 'like', 'size'];

/**
 * The menus each command stands, which is what it stamps and what `status` asks it for: a command is asked again
 * where a row of its own menus changed, and never for a row of another's.
 */
export const OURS_COMMANDS = {
  wardrobe: ['clothes', 'hair'],
  customization: ['hair'],
  mobiles: ['npc'],
  props: ['props'],
  weapons: ['weapon'],
  creatures: ['mount'],
  gallery: ['house', 'building'],
  deeds: ['house'],
};

/** What an appearance path of a menu may end in: a building has rooms (`.pob`), nothing else has. */
const OURS_KINDS = { house: 'pob', building: 'pob', weapon: 'apt', mount: 'sat' };

/** The id `like` names a thing of the game's by: an item's, a weapon's, a mount's or a deed's own id in its pack. */
const OURS_LIKE = /^[a-z0-9_]{1,64}$/;

/** A species id as the appearance table's columns spell one (`columnSpecies` in items.mjs): `twilek_female`. */
export const OURS_SPECIES = /^[a-z]+_(male|female)$/;

/**
 * The appearance files no template names that are not rows, each with why [ours]: twenty of SOE's late ones and twenty-six
 * of the older. Every one is either reached already (a body the game's own templates stand wears it, another command's
 * file names it, or the very same model stands under another name), or has nothing a menu could draw.
 */
export const OURS_LEFT_OUT = {
  'appearance/a_havoc_nym_cockpit.apt': "the Havoc's cockpit frame, which cockpit/havoc.iff names and the ships command draws round its pilot",
  'appearance/abyssin_m_arms.apt': 'a pair of arms with no skeleton and no body to hang on: nothing of ours can stand it as anything but arms on the floor',
  'appearance/dug_m_wearable_s01.sat': 'worn by the Dug body dug_m_s01.sat, which is a row of its own',
  'appearance/dug_m_wearable_s02.sat': 'worn by the Dug body dug_m_s02.sat, which is a row of its own',
  'appearance/dug_m_wearable_s03.sat': "worn by dug_m_s03.sat, the game's own static Dug",
  'appearance/frn_exar_claw_alter_s02.sat': 'an empty skeletal appearance: no skeleton and no mesh',
  'appearance/kubaz_m_hair.sat': 'its mesh (appearance/mesh/kubaz_m_hair.lmg) is not in the archives',
  'appearance/pv_single_pod_airspeeder.sat': 'a placeholder whose mesh is not in the archives (the airspeeder is drawn from single_pod_airspeeder.sat)',
  'appearance/tcg_8_air_speeder.sat': 'a placeholder whose mesh is not in the archives (the airspeeder is drawn from single_pod_airspeeder.sat)',
  'appearance/reek_nose_ring.sat': "worn by reek_s02.sat, the game's own mutated reek",
  'appearance/togorian_m_wearable_s03.sat': 'worn by the Togorian body togorian_m_s02.sat, which is a row of its own',
  'appearance/ugnaught_suit_s01.sat': "worn by ugnaught_m_s02.sat, the game's own static Ugnaught",
  // Measured on the pilot conversion: each of these wears exactly the meshes a template's own appearance already wears,
  // so an entry of ours would offer the very same thing twice under another name.
  'appearance/bth_m_hair_s22.sat': "wears the Sullustan woman's style 15 (sul_hair_s15_f), which the wardrobe already offers",
  'appearance/bth_mohawk_s01.sat': 'wears the mesh of the Bothan woman\'s style 22 and the man\'s 23',
  'appearance/bth_mohawk_s02.sat': 'wears the mesh of the Bothan woman\'s and man\'s style 21',
  'appearance/hum_hair_bangs_s01.sat': 'wears the mesh of the human woman\'s style 48 and the man\'s 42',
  'appearance/hum_m_hair_s43b.sat': 'wears the mesh of the human man\'s style 43',
  'appearance/loveday_wings_backpack_hue_s01_m.sat': "wears the meshes of the Love Day wings (back_love_day_11_hue_wings)",
  'appearance/wke_beard_s01_m.sat': "wears the mesh of the Wookiees' beard 1",
  'appearance/wke_beard_s10_m.sat': "wears the mesh of the Wookiees' beard 10",
  'appearance/wp_heavy_weapon_gcw.apt': 'the Pulse Cannon (heavy_pulse_cannon), triangle for triangle and in the same pictures',
  // Read in the archives: the thirty files of the composite armour's second set (the women's and each head's beside these)
  // hold the first set's own meshes, byte for byte, the gloves point for point.
  ...Object.fromEntries(['bicep_l', 'bicep_r', 'boots', 'bracer_l', 'bracer_r', 'chest_plate', 'gloves', 'helmet', 'leggings'].map((p) => [`appearance/armor_composite_s02_${p}_m.sat`, `the composite armour the game gives out (armor_composite_${p}) over again`])),
  // Read in the archives: each holds the very mesh, byte for byte, of the piece the game's own templates dress a Wookiee in.
  ...Object.fromEntries(['bicep_l', 'bicep_r', 'bracer_l', 'bracer_r', 'chestplate', 'leggings'].flatMap((p) => ['m', 'f'].map((g) => [`appearance/armor_kashyyykian_ceremonial_tcg_${p}_wke_${g}.sat`, `the Wookiees' ceremonial armour the game gives out (armor_kashyyykian_ceremonial_${p}) over again`]))),
  ...Object.fromEntries(['wp_mle_polearm_magnaguard', 'wp_polearm_magnaguard'].map((n) => [`appearance/${n}.apt`, "the MagnaGuard's electrostaff the game gives out (lance_staff_magna_guard) over again, byte for byte, without the sparks round its shaft"])),
  ...Object.fromEntries(['hooddown_f', 'hoodn_f'].map((n) => [`appearance/exar_cultist_robe_${n}.sat`, 'its mesh is not in the archives (the cultists\' robes are the four exar_cultist_hood_ items the game gives out)'])),
};

/** The table's identity: the first 12 hex of the SHA-1 of its text with `\r\n` folded to `\n` (one table, one key, CRLF or not). */
export function oursKey(text) {
  return createHash('sha1').update(String(text).replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
}

/** Why a row is not one this reader takes, or null. Every string in it must be one of the fields' own. */
export function rowFault(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return 'a row is not an object';
  for (const k of Object.keys(row)) if (!OURS_FIELDS.includes(k)) return `a row carries ${JSON.stringify(k)}, which is no field of a row`;
  const a = row.appearance;
  if (typeof a !== 'string' || !/^appearance\/[a-z0-9_]+\.(sat|apt|pob)$/.test(a)) return `${JSON.stringify(a)} is not an appearance path`;
  if (!OURS_MENUS.includes(row.menu)) return `${a}: its menu ${JSON.stringify(row.menu)} is not ${OURS_MENUS.join(', ')}`;
  const kind = OURS_KINDS[row.menu];
  if (kind ? !a.endsWith(`.${kind}`) : a.endsWith('.pob')) return `${a}: a row of ${row.menu} is ${kind ? `a .${kind}` : 'no building'}`;
  if (typeof row.name !== 'string' || !row.name.trim() || row.name.length > 60) return `${a}: its name is not a short line of words`;
  if (row.like !== undefined) {
    if (!['clothes', 'weapon', 'mount', 'house'].includes(row.menu)) return `${a}: a row of ${row.menu} is like nothing`;
    if (typeof row.like !== 'string' || !OURS_LIKE.test(row.like)) return `${a}: what it is like is not an id`;
  } else if (row.menu === 'weapon' || row.menu === 'mount') return `${a}: a weapon or a mount names the one it is like`;
  if (row.menu === 'clothes') {
    if (row.slot === undefined ? row.like === undefined : typeof row.slot !== 'string' || !/^abstract\/slot\/arrangement\/wearables\/[a-z0-9_]+\.iff$/.test(row.slot)) return `${a}: a garment takes a client arrangement`;
  } else if (row.slot !== undefined) return `${a}: only a garment takes a slot`;
  if (row.fits !== undefined) {
    if (!Array.isArray(row.fits) || !row.fits.length) return `${a}: its fits is not a list`;
    for (const f of row.fits) {
      const ok = row.menu === 'npc' ? /^appearance\/[a-z0-9_]+\.sat$/.test(f) : OURS_SPECIES.test(f);
      if (!ok) return `${a}: ${JSON.stringify(f)} is not a ${row.menu === 'npc' ? 'body appearance' : 'species id'}`;
    }
  }
  if (!row.fits && (row.menu === 'hair' || (row.menu === 'clothes' && row.like === undefined))) return `${a}: a garment or a hairstyle names the bodies it fits`;
  if (row.fits !== undefined && !['clothes', 'hair', 'npc'].includes(row.menu)) return `${a}: a row of ${row.menu} fits nobody`;
  if (row.size !== undefined && (row.menu !== 'props' || !a.endsWith('.apt') || typeof row.size !== 'number' || !(row.size >= 0.05 && row.size <= 50))) return `${a}: only a prop that is a mesh is brought to a size, and that is metres from 0.05 to 50`;
  return null;
}

/**
 * A table read from its text and checked: `format` 1, a `rows` list and nothing but rows of the fields above, each
 * appearance once. A table that fails is no table: `{ broken: why, key }`, and every command converts as before.
 */
export function parseOurs(text) {
  const key = oursKey(text);
  let t;
  try {
    t = JSON.parse(String(text));
  } catch (err) {
    return { broken: `it is not JSON (${err.message})`, key };
  }
  if (!t || typeof t !== 'object') return { broken: 'it is not an object', key };
  if (t.format !== 1) return { broken: `format ${t.format} is not 1`, key };
  for (const k of Object.keys(t)) if (!['format', 'note', 'rows'].includes(k)) return { broken: `it carries ${JSON.stringify(k)}`, key };
  if (!Array.isArray(t.rows)) return { broken: 'it has no rows', key };
  const seen = new Set();
  // One id a menu: two rows whose stems are one (`x.sat` and `x.apt`) would be one prop or one body twice over. Only a
  // garment's two cuts (`_m`, `_f`) share an id, and are one item.
  const ids = new Map();
  for (const row of t.rows) {
    const fault = rowFault(row);
    if (fault) return { broken: fault, key };
    if (seen.has(row.appearance)) return { broken: `${row.appearance} is a row twice`, key };
    seen.add(row.appearance);
    const id = `${row.menu}:${oursId(row)}`;
    if (ids.has(id) && row.menu !== 'clothes') return { broken: `${row.appearance} and ${ids.get(id)} are one entry (${oursId(row)})`, key };
    ids.set(id, row.appearance);
  }
  return { format: 1, rows: t.rows, key };
}

/**
 * The table a conversion uses: `SWG3JS_OURS=<file>` in the environment names one to load in place of the committed
 * one (the test hook: a miniature table of `test_*` rows written at run time), else the committed file. Never throws.
 */
export function loadOurs() {
  const file = process.env.SWG3JS_OURS || OURS_URL;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return { broken: `it cannot be read (${err.code ?? err.message})`, key: null, rows: [] };
  }
  const t = parseOurs(text);
  return t.broken ? { ...t, rows: [] } : t;
}

let committed;
/** The table for this process, read once. */
export function oursTable() {
  if (committed === undefined) committed = loadOurs();
  return committed;
}

/** An appearance's file stem: `appearance/kel_dor_mask_s01.sat` is `kel_dor_mask_s01`. */
export function stemOf(appearance) {
  return String(appearance ?? '').replace(/^.*\//, '').replace(/\.[^.]+$/, '');
}

/**
 * A row's catalogue id, never one a template's could be: a garment `ours_<stem>` with the gender suffix off, so the two
 * cuts of one piece (`_m`, `_f`) are one item whichever folder converts it; a hairstyle `hair_ours_<stem>`, which the
 * game's one hair test (`isHairKey`) reads as hair; a body `ours/<stem>`, under a folder of its own as the mobiles'
 * ids are; a prop, a weapon, a mount, a house and a building `ours_<stem>`.
 */
export function oursId(row) {
  const stem = stemOf(row?.appearance);
  if (row?.menu === 'hair') return `hair_ours_${stem}`;
  if (row?.menu === 'npc') return `ours/${stem}`;
  if (row?.menu === 'clothes') return `ours_${stem.replace(/_[mf]$/, '')}`;
  return `ours_${stem}`;
}

/** The rows that reach one menu, in the table's order. */
export function oursRows(table, menu) {
  return (table?.rows ?? []).filter((r) => r.menu === menu);
}

/**
 * The mounts of ours the creatures command stands after `wanted`, its list of every template's (`{ id, template }`):
 * each a saddled body no template names, converted from its own appearance (`ours.appearance`) and ridden as the mount
 * it is another make of is ridden (`like`, that mount's template). One the mount has not got, or whose like is not in
 * the list, is left out and counted. Pure.
 */
export function oursMounts(table, wanted, has) {
  const take = [];
  let missing = 0;
  for (const row of oursRows(table, 'mount')) {
    const like = wanted.find((w) => w.id === row.like);
    if (like && has(row.appearance)) take.push({ id: oursId(row), template: row.appearance, mount: true, ours: row, like: like.template });
    else missing++;
  }
  return { take, missing };
}

/** The rows a command stands: those of its own menus (`OURS_COMMANDS`), in the table's order. */
export function oursRowsOf(table, command) {
  const menus = OURS_COMMANDS[command] ?? [];
  return (table?.rows ?? []).filter((r) => menus.includes(r.menu));
}

/**
 * A command's own identity in the table: the first 12 hex of the SHA-1 of the rows it stands, and of nothing else, so a
 * rifle added to the table asks for the weapons and not for the mobiles. Null with no table.
 */
export function oursCommandKey(table, command) {
  if (!table || table.broken || !table.key) return null;
  return createHash('sha1').update(JSON.stringify(oursRowsOf(table, command))).digest('hex').slice(0, 12);
}

/**
 * Packs stamped with the key of the whole table rather than with their command's own: by that key, the own key of each
 * command whose rows are still the ones that table held. A pack so stamped is as good as one stamped now.
 */
export const OURS_WHOLE_KEYS = {
  '9e0dc339b307': { customization: 'edc61a719a22', mobiles: 'f8198b618dcb' },
};

/**
 * The garments of ours a wardrobe folder takes that name their own bodies (`fits`): rows whose fits name a species of the
 * folder's gender, one row an id, the cut of the folder's own gender first (`_m` for a man's folder), else the other's,
 * which the wardrobe then marks as the other gender's as it does any piece authored for one gender alone. Whether the
 * folder's skeleton can wear a row is the wardrobe's own test, met as it converts.
 */
export function oursClothesFor(table, gender) {
  const g = String(gender ?? '').toLowerCase().startsWith('f') ? 'female' : 'male';
  const byId = new Map();
  for (const row of oursRows(table, 'clothes')) {
    if (!row.fits?.some((f) => f.endsWith(`_${g}`))) continue;
    const id = oursId(row);
    const have = byId.get(id);
    const own = new RegExp(`_${g[0]}\\.sat$`).test(row.appearance);
    if (!have || (own && !new RegExp(`_${g[0]}\\.sat$`).test(have.appearance))) byId.set(id, row);
  }
  return [...byId.values()];
}

/**
 * The wardrobe's `fit` for a row of ours in a folder of `gender`: every species of that gender the appearance table's
 * columns name (`speciesOfGender`) that the row's fits leave out is blocked. Undefined when nothing is blocked.
 */
export function oursFit(row, gender, speciesOfGender) {
  const g = String(gender ?? '').toLowerCase().startsWith('f') ? 'female' : 'male';
  const fits = new Set(row.fits ?? []);
  const block = [...new Set(speciesOfGender)].filter((s) => s.endsWith(`_${g}`) && !fits.has(s)).sort();
  return block.length ? { block } : undefined;
}

/** One appearance path with its gender suffix set to `g` ('m' or 'f'), where the mount has it so; else as it stands. */
function inGender(path, g, has) {
  const swapped = path.replace(/_[mf](\.sat)$/, `_${g}$1`);
  return swapped !== path && has(swapped) ? swapped : path;
}

/**
 * What a garment that is another make of one of the game's (`like`) takes from it, for a folder of `gender` dressing
 * `speciesId` [ours]. SOE named the makes of a piece alike: the second Imperial cape is `cape_imp_s02_m` beside the
 * first's `cape_imp_s01_m`, and its cut for a Wookiee `cape_imp_s02_wke_m` beside `cape_imp_s01_wke_m`. So the game's own
 * row for the first says everything of the second: who cannot wear it (`:block`), who wears it unseen (`:hide`), and
 * which bodies have a cut of their own, which is the first's path with the one part of the name that differs put right.
 * A cut the archives lack is the plain one.
 *
 * `own` is the game's piece, `{ sat, arrangement, row }`: its template's appearance and arrangement and its appearance-table
 * row by species id (`{ rodian_male: 'appearance/...' }`, null with none). Answers null where the mount has not got the
 * plain cut, or the table blocks the folder's own species (`blocked`); else `{ sat, arrangement, cuts, block, hide }`,
 * `cuts` the cuts of the other bodies that dress from the folder (`dresses(species)`: a species with a folder of its own
 * finds its cut there), each `{ sat, species }`. Pure.
 */
export function oursLike(row, own, { gender, speciesId, speciesOfGender, has, dresses = () => true }) {
  const g = String(gender ?? '').toLowerCase().startsWith('f') ? 'f' : 'm';
  const word = g === 'f' ? '_female' : '_male';
  const plain = inGender(row.appearance, g, has);
  if (!has(plain)) return null;
  const first = inGender(own.sat, g, has);
  // The part of the name that differs: what both share before it, and what both share after it.
  let head = 0;
  while (head < first.length && head < plain.length && first[head] === plain[head]) head++;
  let tail = 0;
  while (tail < first.length - head && tail < plain.length - head && first[first.length - 1 - tail] === plain[plain.length - 1 - tail]) tail++;
  const lead = first.slice(0, first.length - tail);
  const cutOf = (path) => {
    const p = String(path).toLowerCase().replace(/\\/g, '/').replace(/^\//, '');
    if (!p.startsWith(lead)) return plain;
    const mine = plain.slice(0, plain.length - tail) + p.slice(lead.length);
    return has(mine) ? mine : plain;
  };
  const block = [];
  const hide = [];
  const cuts = new Map();
  let sat = plain;
  for (const s of [...new Set(speciesOfGender)].filter((x) => x.endsWith(word)).sort()) {
    const cell = String(own.row?.[s] ?? '').trim().toLowerCase();
    if (cell === ':block') block.push(s);
    else if (cell === ':hide') hide.push(s);
    else {
      const cut = cell && !cell.startsWith(':') ? cutOf(cell) : plain;
      if (s === speciesId) sat = cut;
      else if (dresses(s)) cuts.set(cut, [...(cuts.get(cut) ?? []), s]);
    }
  }
  if (block.includes(speciesId)) return { blocked: true };
  cuts.delete(sat);
  return { sat, arrangement: own.arrangement, cuts: [...cuts].map(([cut, species]) => ({ sat: cut, species })), block, hide };
}

/** The client arrangement every hairstyle of ours takes, as every hair template does. */
export const OURS_HAIR_ARRANGEMENT = 'abstract/slot/arrangement/wearables/hair.iff';

/**
 * What a wardrobe folder of `gender` takes of the table, in the order it converts them (after every template): the
 * garments of ours (`oursClothesFor`) while the run takes wearables, then the hairstyles whose fits name a species of the
 * gender while it takes hair, less a row its `--match` passes over and less one whose appearance the mount has not got,
 * which is counted (`missing`). Each as the wardrobe stands it: its id, its name, the client arrangement whose slots it
 * takes, its kind, the appearance it wears (`sat`), the cuts of it other bodies wear (`cuts`), and `mark`, what its
 * catalogue entry carries beside a template's fields: `ours`, the `fit` that blocks the rest of the gender (`oursFit`),
 * a hairstyle's own `fits` (it has no template folder to name its species by), and `like`, which a draw at random
 * passes over (`pickOutfit`): the piece it is another make of is in the draw already.
 *
 * A garment that is another make of one of the game's and names no bodies of its own takes them from it (`oursLike`);
 * `likeOf(id)` answers that piece out of the archives, or null, which leaves the row out as an appearance the mount
 * has not got does.
 * Whether the folder's skeleton can wear one is the wardrobe's own test, met as it converts (`oursPassedOver`). Pure.
 */
export function oursWardrobePlan(table, { gender, kinds = ['wearables', 'hair'], has, match = null, speciesOfGender = [], speciesId = '', likeOf = () => null, dresses }) {
  const g = String(gender ?? '').toLowerCase().startsWith('f') ? 'f' : 'm';
  const word = g === 'f' ? '_female' : '_male';
  const rows = [];
  if (kinds.includes('wearables')) for (const row of [...oursClothesFor(table, g), ...oursRows(table, 'clothes').filter((r) => !r.fits)]) rows.push({ row, kind: 'wearables' });
  if (kinds.includes('hair')) for (const row of oursRows(table, 'hair')) if (row.fits.some((f) => f.endsWith(word))) rows.push({ row, kind: 'hair' });
  const take = [];
  let missing = 0;
  for (const { row, kind } of rows) {
    if (match && !match.test(row.appearance)) continue;
    const own = row.like && (!row.fits || !row.slot) ? likeOf(row.like) : null;
    const like = own && !row.fits ? oursLike(row, own, { gender: g, speciesId, speciesOfGender, has, dresses }) : null;
    if (like?.blocked) continue;
    if (row.fits ? !has(row.appearance) || (!row.slot && kind !== 'hair' && !own) : !like) {
      missing++;
      continue;
    }
    const fit = row.fits ? oursFit(row, g, speciesOfGender) : like.block.length || like.hide.length ? { ...(like.block.length ? { block: like.block } : {}), ...(like.hide.length ? { hide: like.hide } : {}) } : undefined;
    take.push({
      row,
      kind,
      id: oursId(row),
      name: row.name,
      arrangement: kind === 'hair' ? OURS_HAIR_ARRANGEMENT : (row.slot ?? own.arrangement),
      sat: like ? like.sat : row.appearance,
      cuts: like ? like.cuts : [],
      mark: { ours: true, ...(row.like ? { like: row.like } : {}), ...(fit ? { fit } : {}), ...(kind === 'hair' ? { fits: [...row.fits] } : {}) },
    });
  }
  return { take, missing };
}

/**
 * Whether a row of ours the wardrobe could not convert is passed over quietly and counted apart, rather than listed as
 * failed: one built for another skeleton (an Ithorian's halo met in a human folder), which is no fault of the run.
 */
export function oursPassedOver(err) {
  return /^built for /.test(String(err instanceof Error ? err.message : err));
}

/**
 * A hairstyle of ours as a row of the creator table's hair list (`customization.json`'s `hair`): its id, marked ours, its
 * name of ours, never a creation style. Which species and genders take it are the row's fits.
 */
export function oursHairRow(row) {
  return { id: oursId(row), ours: true, name: row.name, inArchives: true, creation: false };
}

/**
 * What a command writes as `ours` into the file `status` reads for it: its own key in the table (`oursCommandKey`), how
 * many of its rows it stood and how many it left out because the mount has not got their appearance. Null with no table.
 */
export function oursStamp(table, command, taken, missing) {
  const key = oursCommandKey(table, command);
  return key ? { key, taken, missing } : null;
}

/** What a command says of its rows as it ends: how many stood, what was left out and why (`more`, other counts with their words), and a table that cannot be used. */
export function oursLine(table, taken, missing, more = []) {
  const out = [[missing, 'left out: not in this mount'], ...more].filter(([n]) => n).map(([n, words]) => `, ${n} ${words}`).join('');
  return `entries of ours: ${taken} stood${out}${table?.broken ? ` (the table cannot be used: ${table.broken})` : ''}`;
}

/**
 * Why `status` asks a command again for the rows of ours, or null: the file carries no `ours` stamp, or one of other
 * rows than the command stands now. A command whose every row is one of SOE's late files (`isLate(appearance)`) is
 * asked only where the file's late stamp says those were mounted, since a run from another world would stand none of
 * them; and one the table holds no row for is never asked for the first time.
 */
export function oursAsk(ours, late, table, command, isLate) {
  const key = oursCommandKey(table, command);
  if (!key) return null;
  const rows = oursRowsOf(table, command);
  if (!ours && !rows.length) return null;
  if (late?.state !== 'applied' && late?.state !== 'final' && rows.every((r) => isLate(r.appearance))) return null;
  if (!ours) return "converted before the entries of ours (SOE's own art that nothing in the client names)";
  if (ours.key !== key && OURS_WHOLE_KEYS[ours.key]?.[command] !== key) return 'converted with an older table of entries of ours';
  return null;
}
