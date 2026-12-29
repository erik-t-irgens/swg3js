// The entries of ours (tools/swg/oursEntries.mjs, manifests/ours-entries.json): the table's shape, each command that
// reads it, the marking as ours in every menu's own builder, and `status` asking for every command whose pack predates
// them.
//
// The committed table is held to SOE's final names list (the census's sixty-six are paths the list carries, each a row
// or left out with its reason) and scanned string by string: a row holds a path, a menu, a name of ours, a client
// arrangement, the bodies it fits and the thing of the game's it is another make of, and nothing else. Every command's rules are then run over a miniature table of `test_*` rows written at run time and
// loaded through the hook (`SWG3JS_OURS`), as wave 3's tests write a tree of `test_*` names: the wardrobe's plan of what a
// folder takes (`oursWardrobePlan`, which the wardrobe command's loop runs), the customization command's builder, the
// props' builder and the mobiles planner (with a stand-in scan); the commands' hand-overs to those rules and their four
// stamp writes are pinned as text. The give screens, the hair grid, the props view and the NPC tab are asked how they
// mark a row of ours. `status` is run as a child over folders made here, through the names-list hook so the late stamp
// says applied (or final), twice: before this wave's marks and with them.
//
// Run: node tools/swg/tests/oursEntries.test.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINAL_NAMES_COLUMNS, SKU_TOCS, finalNamesKey, finalNamesList, sha256File } from '../finalnames.mjs';
import { OURS_COMMANDS, OURS_FIELDS, OURS_HAIR_ARRANGEMENT, OURS_LEFT_OUT, OURS_MENUS, OURS_URL, OURS_WHOLE_KEYS, loadOurs, oursAsk, oursClothesFor, oursCommandKey, oursFit, oursHairRow, oursId, oursKey, oursLike, oursMounts, oursPassedOver, oursRows, oursRowsOf, oursStamp, oursWardrobePlan, parseOurs, rowFault } from '../oursEntries.mjs';
import { buildOursWeapons } from '../weapons.mjs';
import { oursHouses } from '../deeds.mjs';
import { DEED_PACK_VERSION } from '../../../src/world/deeds.ts';
import { buildGallery, oursExhibits } from '../gallery.mjs';
import { COMPARE_PAIRS } from '../../../src/world/compareRow.ts';
import { gunSoundFrom } from '../../../src/audio/combatSounds.ts';
import { itemInfo, OURS_DESCRIPTION } from '../../../src/player/items.ts';
import { bladeStart } from '../../../src/player/weapons.ts';
import { chooseWeapon } from '../../../src/world/mobiles/arms.ts';
import { buildCustomization } from '../customization.mjs';
import { buildOursProps, OURS_PROP_GROUP, propCounts } from '../props.mjs';
import { planMobiles, wardrobeIndex } from '../mobiles.mjs';
import { TEST, writeToc, writeTre } from './tocWriter.ts';
import { buildWardrobeView, buildPropView, buildWeaponView, giveCellHtml, OURS_NOTE } from '../../../src/ui/giveModel.ts';
import { hairCells } from '../../../src/ui/hairGrid.ts';
import { garmentMeshesOf, hairOfSpecies, wardrobeFor } from '../../../src/core/inventory.ts';
import { placeOf, readinessOf } from '../../../src/world/mobiles/catalogueIndex.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

// ---------------------------------------------------------------------------------------------------------
// The committed table.
const text = readFileSync(OURS_URL, 'utf8');
const table = parseOurs(text) as { rows: Record<string, unknown>[]; key: string; broken?: string };
ok(!table.broken && table.rows.length > 0, `the committed table reads (${table.rows?.length ?? 0} rows, key ${table.key})${table.broken ? `: ${table.broken}` : ''}`);
// Both copies are made from the text with its line endings folded first: a checkout with `core.autocrlf` hands the
// file over in CRLF already, and turning every `\n` of that into `\r\n` makes `\r\r\n`, which no checkout writes.
const lfText = text.replace(/\r\n/g, '\n');
ok(table.key === oursKey(lfText) && table.key === oursKey(lfText.replace(/\n/g, '\r\n')), 'the table keys the same with LF and with CRLF line endings');
const list = finalNamesList() as { rows: unknown[][]; broken?: string };
const lateSet = new Set((list.rows ?? []).filter((r) => r[0] === 'set').map((r) => String(r[2]).toLowerCase()));
// The census counted bodies and meshes; one building of the late files is named by nothing either, the tall tree house.
const lateRows = table.rows.filter((r) => lateSet.has(String(r.appearance)) && !String(r.appearance).endsWith('.pob'));
ok(table.rows.filter((r) => lateSet.has(String(r.appearance)) && String(r.appearance).endsWith('.pob')).map((r) => r.appearance).join() === 'appearance/ply_all_tree_house_tall.pob', 'of the buildings with rooms the tall tree house alone is one of the late files');
const leftOut = Object.keys(OURS_LEFT_OUT);
const lateOut = leftOut.filter((p) => lateSet.has(p));
ok(!list.broken && leftOut.every((p) => !table.rows.some((r) => r.appearance === p)), 'every appearance left out is no row');
ok(leftOut.filter((p) => /armor_composite_s02_/.test(p)).length === 9 && !table.rows.some((r) => /armor_composite_s02_/.test(String(r.appearance))), "the second set of composite armour, which is the first over again, is left out piece by piece");
ok(leftOut.filter((p) => /kashyyykian_ceremonial_tcg_.*_wke_[mf]\.sat$/.test(p)).length === 12 && leftOut.filter((p) => /polearm_magnaguard\.apt$/.test(p)).length === 2 && !table.rows.some((r) => /ceremonial_tcg|magnaguard|exar_cultist/.test(String(r.appearance))), "the second files of the Wookiees' ceremonial armour and of the MagnaGuard's staff, each the game's own piece over again, are left out, and so are the cultists' robes, which templates of the game's name");
ok(lateRows.length + lateOut.length === 66 && new Set([...lateRows.map((r) => r.appearance), ...lateOut]).size === 66, `the late rows and the late ones left out are the census's 66 late appearance files no template names, once each (${lateRows.length} + ${lateOut.length}); ${table.rows.length - lateRows.length} rows more are the tall tree house and what lies in the older archives`);
ok(OURS_MENUS.every((m) => oursRows(table, m).length > 0), `every menu has rows (${OURS_MENUS.map((m) => `${m} ${oursRows(table, m).length}`).join(', ')})`);
ok(new Set(Object.values(OURS_COMMANDS).flat()).size === OURS_MENUS.length, 'every menu is stood by some command');
// The packs already converted are asked for again only where their own rows changed: the body and hair rows are those of
// the table they were stamped with whole.
ok(['customization', 'mobiles'].every((c) => OURS_WHOLE_KEYS['9e0dc339b307'][c as 'mobiles'] === oursCommandKey(table, c)), "the creator's table and the mobiles stamped with the whole table's key are as good as ones stamped now: none of their rows changed");
const isLate = (p: string): boolean => lateSet.has(p);
ok(['props', 'wardrobe'].every((c) => oursAsk({ key: '9e0dc339b307' }, { state: 'applied' }, table, c, isLate) !== null) && oursAsk({ key: '9e0dc339b307' }, { state: 'applied' }, table, 'mobiles', isLate) === null, 'the props and the clothes, whose rows grew, are asked for again, and the mobiles are not');
// The ships for a table, the trophies, the house and the buildings that are only looked at.
{
  const ships = oursRows(table, 'props').filter((r) => /_model\.apt$/.test(String(r.appearance)));
  const trophies = oursRows(table, 'props').filter((r) => /frn_all_trophy_/.test(String(r.appearance)));
  ok(ships.length === 20 && ships.every((r) => r.size === 0.8 && /^Ship model: /.test(String(r.name))), `every ship model is brought to a table's size and named as one (${ships.length})`);
  ok(trophies.length === 39 && trophies.every((r) => r.size === undefined && /'s head, on a board$|'s head, without a board$/.test(String(r.name)) && /_unmounted\.apt$/.test(String(r.appearance)) === /without a board$/.test(String(r.name))), `every trophy is as SOE sized it, named by its animal and by whether it is on a board (${trophies.length})`);
  ok(new Set(oursRows(table, 'props').map((r) => r.name)).size === oursRows(table, 'props').length, 'no two props of ours have one name');
  // The robes cut for one species, each worn by that species and sex alone, in the slots of the robe the game gives everyone.
  const cut = oursRows(table, 'clothes').filter((r) => /^appearance\/(ith_robe_|robe_jedi_.*_wke_)/.test(String(r.appearance)));
  ok(cut.length === 10 && cut.every((r) => String(r.fits) === `${/ith_/.test(String(r.appearance)) ? 'ithorian' : 'wookiee'}_${/_m\.sat$/.test(String(r.appearance)) ? 'male' : 'female'}` && /cut for (a Wookiee|an Ithorian)$/.test(String(r.name)) && !!r.like && r.slot === undefined), `every robe cut for a Wookiee or an Ithorian is that body's alone, says so in its name, and takes the slots of a robe of the game's (${cut.length})`);
  ok(oursRows(table, 'house').length === 1 && oursRows(table, 'house')[0].like === 'tree_house_01_deed', 'the one house names the house it is like, whose ground it stands on');
  ok(oursRows(table, 'building').map((r) => oursId(r)).sort().join() === COMPARE_PAIRS.map((p) => p.rooms).sort().join(), 'the buildings to look at are the twelve the game stands in a row');
}
// Every string in the file: the note, or a field of a row, each of its own shape; never a string id or a template path.
{
  const strays: string[] = [];
  const raw = JSON.parse(text) as { note: unknown; rows: Record<string, unknown>[] };
  for (const k of Object.keys(raw)) if (!['format', 'note', 'rows'].includes(k)) strays.push(`top-level ${k}`);
  for (const r of raw.rows) {
    for (const [k, v] of Object.entries(r)) {
      if (!OURS_FIELDS.includes(k)) strays.push(`${String(r.appearance)}: field ${k}`);
      const values = Array.isArray(v) ? v : [v];
      for (const s of values) {
        if (k === 'size' && typeof s === 'number') continue;
        if (typeof s !== 'string') strays.push(`${String(r.appearance)}: ${k} not a string`);
        else if (/^@|^[a-z0-9_/]+:[a-z0-9_]+$|^object\//i.test(s) && k !== 'appearance') strays.push(`${String(r.appearance)}: ${k} reads like a string id or a template (${s})`);
        else if (k === 'name' && /\.(iff|sat|apt|stf)\b/.test(s)) strays.push(`${String(r.appearance)}: its name names a file`);
      }
    }
    if (rowFault(r)) strays.push(String(rowFault(r)));
  }
  ok(!strays.length, `nothing but a path, a menu, a name of ours, a client arrangement, the bodies it fits, the thing it is like and a size in metres (${strays.join('; ') || 'none'})`);
}
// The reader refuses what is not a row.
const base = { appearance: 'appearance/test_a.sat', menu: 'props', name: 'TEST a' };
const refuse = (rows: unknown[], why: RegExp, what: string) => {
  const r = parseOurs(JSON.stringify({ format: 1, rows })) as { broken?: string };
  ok(!!r.broken && why.test(r.broken), `${what} (${r.broken})`);
};
refuse([{ ...base, stringId: '@test:key' }], /no field/, 'a row with any other field is refused');
refuse([{ ...base, menu: 'garage' }], /menu/, 'a menu the table does not know is refused');
refuse([base, base], /twice/, 'an appearance twice is refused');
refuse([{ ...base, menu: 'clothes', fits: ['human_male'] }], /arrangement/, 'a garment with no arrangement is refused');
refuse([{ ...base, fits: ['human_male'] }], /fits nobody/, 'a prop that fits a body is refused');
refuse([{ ...base, menu: 'hair' }], /names the bodies/, 'a hairstyle that fits nobody is refused');
refuse([{ ...base, menu: 'hair', fits: ['appearance/x.sat'] }], /species id/, 'a hairstyle fitting a body path is refused');
refuse([{ ...base, menu: 'npc', fits: ['human_male'] }], /body appearance/, 'an NPC garment fitting a species id is refused');
refuse([{ ...base, appearance: 'object/tangible/test.iff' }], /appearance path/, 'a template where the appearance goes is refused');
refuse([{ ...base, menu: 'weapon', appearance: 'appearance/test_a.apt' }], /names the one it is like/, 'a weapon that says nothing of what it is like is refused');
refuse([{ ...base, menu: 'mount' }], /names the one it is like/, 'a mount that says nothing of what it is like is refused');
refuse([{ ...base, menu: 'weapon', like: 'rifle_a' }], /a \.apt/, 'a weapon that is a skinned body is refused');
refuse([{ ...base, menu: 'house' }], /a \.pob/, 'a house with no rooms is refused');
refuse([{ ...base, menu: 'building', appearance: 'appearance/test_a.apt' }], /a \.pob/, 'a building with no rooms is refused');
refuse([{ ...base, appearance: 'appearance/test_a.pob' }], /no building/, 'a prop that is a building is refused');
refuse([{ ...base, like: 'crate' }], /like nothing/, 'a prop like another is refused');
refuse([{ ...base, menu: 'weapon', appearance: 'appearance/test_a.apt', like: 'object/weapon/a.iff' }], /not an id/, 'a likeness that is a template path is refused');
refuse([{ ...base, menu: 'weapon', appearance: 'appearance/test_a.apt', like: 'rifle_a', fits: ['human_male'] }], /fits nobody/, 'a weapon that fits a body is refused');
refuse([{ ...base, size: 0.8 }], /brought to a size/, 'a size on a skinned body is refused');
refuse([{ ...base, appearance: 'appearance/test_a.apt', size: '0.8' }], /brought to a size/, 'a size that is no number is refused');
refuse([{ ...base, appearance: 'appearance/test_a.apt', size: 0 }], /brought to a size/, 'a size of nought is refused');
refuse([{ ...base, menu: 'weapon', appearance: 'appearance/test_a.apt', like: 'rifle_a', size: 0.8 }], /brought to a size/, 'a weapon of another size than SOE made it is refused');
refuse([base, { ...base, appearance: 'appearance/test_a.apt' }], /one entry/, 'two rows of one menu whose stems are one (one prop twice over) are refused; only a garment\'s two cuts share an id');
ok(!!(parseOurs('{') as { broken?: string }).broken && !!(parseOurs(JSON.stringify({ format: 2, rows: [] })) as { broken?: string }).broken, 'a table that is not JSON, or of another format, is no table');

// ---------------------------------------------------------------------------------------------------------
// The rules every command shares.
ok(oursId({ appearance: 'appearance/test_shirt_m.sat', menu: 'clothes' }) === 'ours_test_shirt' && oursId({ appearance: 'appearance/test_hair.sat', menu: 'hair' }) === 'hair_ours_test_hair' && oursId({ appearance: 'appearance/test_body.sat', menu: 'npc' }) === 'ours/test_body' && oursId({ appearance: 'appearance/test_fence.apt', menu: 'props' }) === 'ours_test_fence', 'an id of ours is never one a template could give: a garment ours_<stem> without its gender, a hairstyle hair_ours_, a body ours/, a prop ours_');

// The miniature table, written at run time and loaded through the hook.
const root = mkdtempSync(join(tmpdir(), 'swg3js-ours-'));
try {
  const mini = {
    format: 1,
    note: 'TEST',
    rows: [
      { appearance: 'appearance/test_shirt_m.sat', menu: 'clothes', name: 'TEST shirt', slot: 'abstract/slot/arrangement/wearables/shirt.iff', fits: ['human_male', 'bothan_male'] },
      { appearance: 'appearance/test_shirt_f.sat', menu: 'clothes', name: 'TEST shirt', slot: 'abstract/slot/arrangement/wearables/shirt.iff', fits: ['human_female'] },
      { appearance: 'appearance/test_mask.sat', menu: 'clothes', name: 'TEST mask', slot: 'abstract/slot/arrangement/wearables/mask_face.iff', fits: ['human_male', 'human_female'] },
      { appearance: 'appearance/test_beard_m.sat', menu: 'hair', name: 'TEST beard', fits: ['testkin_male'] },
      { appearance: 'appearance/test_gone.sat', menu: 'hair', name: 'TEST gone', fits: ['testkin_male'] },
      { appearance: 'appearance/test_body_s02.sat', menu: 'npc', name: 'TEST body' },
      { appearance: 'appearance/test_robe.sat', menu: 'npc', name: 'TEST robed', fits: ['appearance/test_body.sat'] },
      { appearance: 'appearance/test_nowhere.sat', menu: 'npc', name: 'TEST nowhere' },
      { appearance: 'appearance/test_fence.apt', menu: 'props', name: 'TEST fence' },
      { appearance: 'appearance/test_lost.apt', menu: 'props', name: 'TEST lost' },
      // A man's alone: no woman's cut, and no woman in its fits.
      { appearance: 'appearance/test_vest_m.sat', menu: 'clothes', name: 'TEST vest', slot: 'abstract/slot/arrangement/wearables/vest.iff', fits: ['human_male'] },
    ],
  };
  const miniFile = join(root, 'test_ours.json');
  writeFileSync(miniFile, JSON.stringify(mini, null, 1));
  const prev = process.env.SWG3JS_OURS;
  process.env.SWG3JS_OURS = miniFile;
  const t = loadOurs() as { rows: Record<string, unknown>[]; key: string; broken?: string };
  if (prev === undefined) delete process.env.SWG3JS_OURS;
  else process.env.SWG3JS_OURS = prev;
  ok(!t.broken && t.rows.length === mini.rows.length && t.key === oursKey(JSON.stringify(mini, null, 1)), 'the hook loads a miniature table of test_* rows in place of the committed one');
  const has = (p: string) => !/test_(gone|nowhere|lost)/.test(p);

  // The wardrobe's choice of rows for a folder: a row a gender's fits name, one an id, the folder's own cut first.
  const men = oursClothesFor(t, 'm');
  const women = oursClothesFor(t, 'f');
  ok(men.map((r) => r.appearance).join() === 'appearance/test_shirt_m.sat,appearance/test_mask.sat,appearance/test_vest_m.sat' && women.map((r) => r.appearance).join() === 'appearance/test_shirt_f.sat,appearance/test_mask.sat', "the wardrobe takes a garment of ours in a folder of a gender its fits name, the two cuts of one piece as one item with the folder's own cut, and a man's alone never in a woman's folder");
  const fit = oursFit(men[0], 'm', ['human_male', 'bothan_male', 'wookiee_male', 'human_female']);
  ok(JSON.stringify(fit) === JSON.stringify({ block: ['wookiee_male'] }) && oursFit(men[1], 'f', ['human_female']) === undefined, 'a garment of ours blocks the species of its gender its fits leave out, and nothing where none is left out');

  // What the wardrobe command stands of the table in a folder (`oursWardrobePlan`, which cli.mjs's wardrobe loop runs):
  // the garments, then the hairstyles of the folder's gender, each with the arrangement it takes and the fields that
  // mark its catalogue entry; one the mount has not got counted, never converted.
  const speciesOfGender = ['human_male', 'bothan_male', 'wookiee_male', 'testkin_male', 'human_female'];
  const planM = oursWardrobePlan(t, { gender: 'm', kinds: ['wearables', 'hair'], has, speciesOfGender });
  ok(planM.take.map((x: { kind: string; id: string }) => `${x.kind}:${x.id}`).join() === 'wearables:ours_test_shirt,wearables:ours_test_mask,wearables:ours_test_vest,hair:hair_ours_test_beard_m' && planM.missing === 1, `a man's folder takes his garments of ours, then the hairstyles a man's fits name, and counts the one the mount has not got (${planM.take.map((x: { id: string }) => x.id).join(', ')}; ${planM.missing} missing)`);
  const shirtM = planM.take.find((x: { id: string }) => x.id === 'ours_test_shirt');
  const beardM = planM.take.find((x: { id: string }) => x.id === 'hair_ours_test_beard_m');
  ok(shirtM.row.appearance === 'appearance/test_shirt_m.sat' && shirtM.name === 'TEST shirt' && shirtM.arrangement === 'abstract/slot/arrangement/wearables/shirt.iff' && JSON.stringify(shirtM.mark) === JSON.stringify({ ours: true, fit: { block: ['testkin_male', 'wookiee_male'] } }), "a garment of ours takes its folder's own cut, the arrangement its row names, and is marked ours, blocking the gender's bodies its fits leave out, with no fits of its own");
  ok(beardM.arrangement === OURS_HAIR_ARRANGEMENT && JSON.stringify(beardM.mark) === JSON.stringify({ ours: true, fit: { block: ['bothan_male', 'human_male', 'wookiee_male'] }, fits: ['testkin_male'] }), "a hairstyle of ours takes the hair arrangement and carries its fits, having no template folder to name its species by");
  const planF = oursWardrobePlan(t, { gender: 'f', kinds: ['wearables', 'hair'], has, speciesOfGender });
  ok(planF.take.map((x: { id: string }) => x.id).join() === 'ours_test_shirt,ours_test_mask' && planF.take[0].row.appearance === 'appearance/test_shirt_f.sat' && planF.missing === 0, "a woman's folder takes the woman's cut, nothing of a man's alone, and no hairstyle whose fits name only men");
  ok(oursWardrobePlan(t, { gender: 'm', kinds: ['wearables'], has, speciesOfGender }).take.every((x: { kind: string }) => x.kind === 'wearables') && oursWardrobePlan(t, { gender: 'm', kinds: ['hair'], has, speciesOfGender }).take.every((x: { kind: string }) => x.kind === 'hair'), "a run of the wearables alone takes no hairstyle of ours, and of the hair alone no garment");
  const matched = oursWardrobePlan(t, { gender: 'm', kinds: ['wearables', 'hair'], has, match: /mask/i, speciesOfGender });
  ok(matched.take.map((x: { id: string }) => x.id).join() === 'ours_test_mask' && matched.missing === 0, "a --match run takes only the rows of ours it matches, and counts none it did not ask for");
  ok(oursPassedOver(new Error('built for ithorian_m.skt')) && !oursPassedOver(new Error('no mesh survived')) && !oursPassedOver(new Error('appearance/x.sat not in archives')), 'a row of ours built for another skeleton is passed over quietly; any other failure is a failure');

  // The customization command: the hair rows of ours each species and gender's fits name, missing ones counted.
  const read = {
    // Two species: the one the hairstyles of ours fit, and one none of them does.
    table: (p: string) => (p.endsWith('customization_data.iff') ? { rows: ['testkin_male', 'otherkin_male'].map((s) => ({ SPECIES_GENDER: s, CUSTOMIZATION_GROUP: 'hair', CUSTOMIZATION_NAME: 'color_hair', TYPE: 'color', VARIABLES: 'index_color_1' })) } : p.endsWith('hair_assets_skill_mods.iff') ? { rows: [{ PLAYER_TEMPLATE: 'object/creature/player/shared_testkin_male.iff', SHARED_TEMPLATE: 'object/tangible/hair/testkin/shared_hair_testkin_male_s01.iff', AVAILABLE_AT_CREATION: 1, SKILL_MOD_VALUE: 0 }] } : null),
    strings: () => null,
    palette: () => null,
    has,
  };
  const built = buildCustomization(read, { ours: t }) as { file: { species: Record<string, { hair?: { id: string; ours?: boolean; creation: boolean; name?: string }[] }> }; counts: { ours: number; oursMissing: number } };
  const hair = built.file.species.testkin_male.hair ?? [];
  ok(hair.length === 2 && hair[0].id === 'hair_testkin_male_s01' && !hair[0].ours && hair[1].id === 'hair_ours_test_beard_m' && hair[1].ours === true && hair[1].creation === false && hair[1].name === 'TEST beard', "the creator table's hair list keeps the table's own rows and adds each hairstyle of ours after them, marked ours, never a creation style, named as the table names it");
  ok(built.counts.ours === 1 && built.counts.oursMissing === 1, 'a hairstyle of ours the archives have not got is left out and counted');
  ok(!!built.file.species.otherkin_male && !(built.file.species.otherkin_male.hair ?? []).some((h) => h.ours), 'a species no hairstyle of ours fits is given none of them');
  ok(JSON.stringify(oursHairRow(t.rows[3])) === JSON.stringify({ id: 'hair_ours_test_beard_m', ours: true, name: 'TEST beard', inArchives: true, creation: false }), 'a hair row of ours is its id, ours, its name, in the archives, never a creation style');

  // The props command: a prop of ours in a group of its own, named and marked; one the mount has not got counted.
  const pb = buildOursProps(oursRows(t, 'props'), { has, convert: () => ({ model: 'test_fence', file: 'test_fence.glb', bounds: { min: [-1, 0, -0.1], max: [1, 2, 0.1] }, icon: 'icons/test_fence.png' }) });
  ok(pb.props.length === 1 && pb.missing === 1 && pb.props[0].id === 'ours_test_fence' && pb.props[0].group === OURS_PROP_GROUP && pb.props[0].ours === true && pb.props[0].name === 'TEST fence' && pb.props[0].template === null, 'the props command stands a prop of ours in the group of ours, named and marked ours with no template; one the mount has not got is counted and left out');
  const pc = propCounts({ props: [...pb.props, { id: 'test_skel', model: 'test_skel', group: 'tangible/item' }], models: [{ id: 'test_skel', skeletal: 'idle' }] });
  ok(pc.ours === 1 && pc.skeletal === 1, 'the props counts say how many are ours and how many are drawn by a skeletal appearance stood still');

  // The mobiles planner: a body stands as its own appearance, a garment on its body as an appearance of its own.
  const scan = {
    scanTemplates: () => [],
    playerBodies: () => new Map(),
    scanAppearance: (_vfs: unknown, sat: string) => ({ id: sat.replace(/^.*\//, '').replace(/\.sat$/, ''), sat, skeletons: [{ file: 'appearance/skeleton/test.skt', attachTo: '', joints: 3 }], joints: 3, table: null, hierarchy: '', meshes: [], readable: [], bounds: { min: [-0.5, 0, -0.5], max: [0.5, 1.8, 0.5] }, riderPose: null, missing: [] }),
    nameLookup: () => () => null,
    readTable: () => ({ names: new Map(), hierarchy: '' }),
    readAnimationHeader: () => null,
    meshInfo: () => null,
  };
  const vfs = { has: (p: string) => has(p) };
  const plan = planMobiles({ vfs, scan, io: null, options: {}, source: { key: 'test' }, ours: oursRows(t, 'npc') }) as { entries: { id: string; ours?: boolean; group: string; name: string; template: unknown; appearance: string }[]; appearances: Map<string, { sat: string; wear?: string[]; sig: string }>; ours: { taken: number; missing: number } };
  const body = plan.entries.find((e) => e.id === 'ours/test_body_s02');
  const robed = plan.entries.find((e) => e.id === 'ours/test_robe');
  ok(!!body && !!robed && body.ours === true && robed.ours === true && body.group === 'ours' && body.name === 'TEST body' && body.template === null, 'the mobiles planner stands each body of ours as an entry of ours, in the group of ours, named as the table names it, with no template');
  ok(body?.appearance === 'test_body_s02' && robed?.appearance === 'ours_test_robe' && plan.appearances.get('ours_test_robe')?.sat === 'appearance/test_body.sat' && plan.appearances.get('ours_test_robe')?.wear?.[0] === 'appearance/test_robe.sat' && !plan.appearances.get('test_body_s02')?.wear, "a body variant is its own appearance; a garment of ours is an appearance of its own on the body its fits name, wearing it, and no other appearance wears anything");
  ok(plan.ours.taken === 2 && plan.ours.missing === 1, 'a body of ours the mount has not got is counted and left out');
  // The wardrobe index never hands an entry of ours a mesh the game's own item wears.
  // Both orders: the real catalogue lists every entry of ours after every template's, and the entry of ours is the
  // shorter id, which the plain rule would otherwise prefer.
  const oursItem = { id: 'ours_x', ours: true, sat: 'appearance/x_m.sat', parts: [{ name: 'shared_l0' }] };
  const gameItem = { id: 'longer_game_item', sat: 'appearance/y.sat', parts: [{ name: 'shared_l0' }] };
  const oursFirst = wardrobeIndex({ items: [oursItem, gameItem] });
  const gameFirst = wardrobeIndex({ items: [gameItem, oursItem] });
  ok(oursFirst.get('shared_l0') === 'longer_game_item' && gameFirst.get('shared_l0') === 'longer_game_item', `an NPC's outfit wears the game's own item for a mesh an entry of ours also wears, whichever comes first (${oursFirst.get('shared_l0')}, ${gameFirst.get('shared_l0')})`);

  // The stamp and status's rule.
  const key = oursCommandKey(t, 'props');
  ok(JSON.stringify(oursStamp(t, 'props', 3, 1)) === JSON.stringify({ key, taken: 3, missing: 1 }) && oursStamp({ broken: 'x', rows: [] }, 'props', 0, 0) === null, "a command stamps its own key in the table and how many it stood and left out");
  const allLate = () => true;
  const noneLate = () => false;
  ok(oursAsk(null, { state: 'applied' }, t, 'props', allLate) !== null && oursAsk(null, { state: 'final' }, t, 'props', allLate) !== null && oursAsk({ key: 'older' }, { state: 'applied' }, t, 'props', allLate) !== null && oursAsk({ key }, { state: 'applied' }, t, 'props', allLate) === null && oursAsk(null, { state: 'none' }, t, 'props', allLate) === null && oursAsk(null, null, t, 'props', allLate) === null, "status asks a pack with no stamp or other rows' only where its late stamp says SOE's final files were mounted, by the names list or by the install's own final indexes, while every row of the command is one of those files");
  ok(oursAsk(null, { state: 'none' }, t, 'props', noneLate) !== null && oursAsk({ key }, null, t, 'props', noneLate) === null, 'and whatever the late stamp says where a row lies in the older archives');
  ok(oursAsk(null, { state: 'applied' }, t, 'weapons', allLate) === null && oursAsk(null, { state: 'applied' }, t, 'gallery', allLate) === null, 'a command the table holds no row for is asked for nothing');
  {
    const more = { ...t, rows: [...t.rows, { appearance: 'appearance/test_gun.apt', menu: 'weapon', name: 'TEST gun', like: 'rifle_a' }] };
    ok(oursCommandKey(more, 'props') === key && oursCommandKey(more, 'weapons') !== oursCommandKey(t, 'weapons') && oursAsk({ key }, { state: 'applied' }, more, 'props', allLate) === null && oursAsk(null, { state: 'applied' }, more, 'weapons', noneLate) !== null, 'a weapon added to the table asks for the weapons and leaves the props alone');
  }

  // ---------------------------------------------------------------------------------------------------------
  // The kinds that are another make of a thing of the game's: a weapon, a mount, a garment with cuts for other bodies.
  const kin = parseOurs(
    JSON.stringify({
      format: 1,
      rows: [
        { appearance: 'appearance/test_gun_b.apt', menu: 'weapon', name: 'TEST gun b', like: 'rifle_a' },
        { appearance: 'appearance/test_saber_b.apt', menu: 'weapon', name: 'TEST saber b', like: 'sword_lightsaber_a' },
        { appearance: 'appearance/test_bird_b.sat', menu: 'mount', name: 'TEST bird b', like: 'bird_a' },
        { appearance: 'appearance/test_set_s02_hat_m.sat', menu: 'clothes', name: 'TEST hat, second make', like: 'test_set_hat' },
        { appearance: 'appearance/test_set_s02_plate_m.sat', menu: 'clothes', name: 'TEST plate', like: 'test_set_plate', fits: ['human_male'] },
        { appearance: 'appearance/test_house.pob', menu: 'house', name: 'TEST house' },
        { appearance: 'appearance/test_tower.pob', menu: 'building', name: 'TEST tower' },
      ],
    }),
  ) as { rows: Record<string, any>[]; key: string; broken?: string };
  ok(!kin.broken && kin.rows.length === 7, `a weapon, a mount, a garment that is another make, a house and a building are rows${kin.broken ? `: ${kin.broken}` : ''}`);
  const everything = () => true;
  const nothing = () => false;

  // A weapon: the hands, the shot, the blade of the one it is like, its own model, reach and picture; its sounds by that one's template.
  const rack = [
    { id: 'rifle_a', template: 'object/weapon/shared_rifle_a.iff', class: 'rifle', slots: [['hold_r', 'hold_l']], fx: { id: 'bolt', index: 7 }, length: 1 },
    { id: 'sword_lightsaber_a', template: 'object/weapon/shared_sword_lightsaber_a.iff', class: 'lightsaber2h', slots: [['hold_r', 'hold_l']], blade: { length: 1.25, width: 0.1, open: 1, close: 1 }, length: 0.3 },
  ];
  const convertGun = (row: { appearance: string }) => ({ model: row.appearance.replace(/^.*\/|\.apt$/g, ''), file: 'x.glb', bounds: { min: [-0.1, 0, -0.2], max: [0.1, 0.2, 0.6] }, icon: 'icons/x.png' });
  const guns = buildOursWeapons(oursRows(kin, 'weapon'), rack, { has: everything, convert: convertGun }) as { weapons: Record<string, any>[]; missing: number; skipped: unknown[] };
  const [gunB, saberB] = guns.weapons;
  const sparking = buildOursWeapons(oursRows(kin, 'weapon'), rack, { has: everything, convert: (row: { appearance: string }) => ({ ...convertGun(row), effect: 'particles/fx_test.json' }) }) as { weapons: Record<string, any>[] };
  ok(sparking.weapons.every((w) => w.effect === 'particles/fx_test.json') && guns.weapons.every((w) => !('effect' in w)), 'one whose model hangs an effect on itself carries it, as a weapon of the game does');
  ok(guns.weapons.length === 2 && guns.missing === 0 && gunB.id === 'ours_test_gun_b' && gunB.class === 'rifle' && JSON.stringify(gunB.slots) === JSON.stringify([['hold_r', 'hold_l']]) && gunB.fx.index === 7 && gunB.ours === true && gunB.like === rack[0].template && gunB.length === 0.8 && !gunB.blade, 'a weapon of ours is held in the hands its like takes, fires its shot, and has a reach of its own');
  ok(saberB.class === 'lightsaber2h' && saberB.blade.length === 1.25 && !saberB.fx, "a lightsaber's hilt of ours has the blade of the one it is like");
  const starts = (lo: number, hi: number) => bladeStart({ bounds: { min: [0, lo, 0], max: [0, hi, 0] } }, 0.13);
  ok(starts(-0.3, 0.1) === 0.1 && starts(0.1, -0.3) === 0.1, "a blade begins at the end of a hilt that hangs low on its grip, whichever way round its box was written");
  ok(starts(-0.125, 0.25) === 0.1875 && starts(-0.4, 0.4) === 0.4 && bladeStart({}, 0.13) === 0.13, 'half a hilt up, inside its rim, on one that hangs high; at both ends of a staff; and at the start given where there is no box');
  ok(guns.weapons.every((w) => !rack.some((r) => r.template === w.template) && /^[A-Za-z0-9_./-]{1,120}$/.test(w.template)), "and its own template is a word of ours, never one of the game's, that the server takes");
  const tables = { ranged: [{ weapon: 'rifle_a', muzzle: 'sound/a.snd' }, { weapon: 'rifle', muzzle: 'sound/plain.snd' }], melee: [] } as never;
  ok(gunSoundFrom(gunB, tables).fire === gunSoundFrom(rack[0], tables).fire, 'it is heard as the weapon it is like');
  const drawn = (list: { id: string; class: string; like?: string }[]) => Array.from({ length: 20 }, (_, i) => chooseWeapon({ classes: ['rifle'], prefer: [] } as never, list as never, () => i / 20) as { id: string } | null).map((w) => w?.id).join();
  ok(drawn([...rack, ...guns.weapons] as never) === drawn(rack), 'and nobody is ever given one by a draw: what a person carries does not turn on it');
  const rackView = buildWeaponView([...rack, ...guns.weapons] as never, { find: '', right: null, left: null, offHand: new Set(), order: [{ id: 'rifle', label: 'Rifles' }, { id: 'lightsaber2h', label: 'Sabers' }], iconUrl: () => null }).groups.flatMap((g) => g.cells);
  ok(rackView.find((c) => c.id === 'ours_test_gun_b')!.note.startsWith(OURS_NOTE) && rackView.find((c) => c.id === 'ours_test_gun_b')!.ours && !rackView.find((c) => c.id === 'rifle_a')!.ours, 'the rack marks a weapon of ours and says so, and none of the game\'s own');

  // A mount: its own body, ridden as the one it is like.
  const wanted = [{ id: 'bird_a', template: 'object/mobile/vehicle/shared_bird_a.iff', mount: true }];
  const birds = oursMounts(kin, wanted, everything);
  ok(birds.take.length === 1 && birds.missing === 0 && birds.take[0].id === 'ours_test_bird_b' && birds.take[0].template === 'appearance/test_bird_b.sat' && birds.take[0].like === wanted[0].template && birds.take[0].mount, 'a mount of ours is its own body, ridden as the mount it is like');

  // A garment that is another make of one of the game's: one item, its bodies and their cuts read off the game's own row.
  const own = {
    sat: 'appearance/test_set_s01_hat_m.sat',
    arrangement: 'abstract/slot/arrangement/wearables/hat.iff',
    row: { human_male: '', rodian_male: 'appearance/test_set_s01_hat_rod_m.sat', bothan_male: 'appearance/test_set_s01_hat_bth_m.sat', wookiee_male: ':block', trandoshan_male: ':hide', human_female: 'appearance/test_set_s01_hat_f.sat' } as Record<string, string>,
  };
  const bodies = ['human_male', 'rodian_male', 'bothan_male', 'wookiee_male', 'trandoshan_male', 'human_female'];
  const hatRow = kin.rows[3];
  const noBothan = (p: string) => p !== 'appearance/test_set_s02_hat_bth_m.sat';
  const hat = oursLike(hatRow, own, { gender: 'm', speciesId: 'human_male', speciesOfGender: bodies, has: noBothan }) as Record<string, any>;
  const ithorian = ['ithorian_male', ...bodies];
  const withIthorian = { ...own, row: { ...own.row, ithorian_male: 'appearance/test_set_s01_hat_ith_m.sat' } };
  const speciesCut = (dresses?: (s: string) => boolean) => (oursLike(hatRow, withIthorian, { gender: 'm', speciesId: 'human_male', speciesOfGender: ithorian, has: noBothan, dresses }) as { cuts: { species: string[] }[] }).cuts.map((c) => c.species.join()).join(' ');
  ok(speciesCut() === 'ithorian_male rodian_male' && speciesCut((s) => s !== 'ithorian_male') === 'rodian_male', 'a species with a wardrobe folder of its own has its cut there, and none in this one');
  ok(hat.sat === 'appearance/test_set_s02_hat_m.sat' && JSON.stringify(hat.cuts) === JSON.stringify([{ sat: 'appearance/test_set_s02_hat_rod_m.sat', species: ['rodian_male'] }]) && hat.block.join() === 'wookiee_male' && hat.hide.join() === 'trandoshan_male', "it blocks and hides whom the game's own piece does, has the cut the game's has for each body, and the plain one where the archives lack it");
  ok((oursLike(hatRow, own, { gender: 'f', speciesId: 'human_female', speciesOfGender: bodies, has: noBothan }) as { sat: string }).sat === 'appearance/test_set_s02_hat_f.sat', "a woman's folder takes the woman's cut");
  ok((oursLike(hatRow, own, { gender: 'm', speciesId: 'rodian_male', speciesOfGender: bodies, has: everything }) as { sat: string }).sat === 'appearance/test_set_s02_hat_rod_m.sat' && (oursLike(hatRow, own, { gender: 'm', speciesId: 'wookiee_male', speciesOfGender: bodies, has: everything }) as { blocked?: boolean }).blocked === true, "a folder of a species that has a cut takes that one, and one of a species that cannot wear the piece takes none");
  const likeOf = (id: string) => (id === 'test_set_hat' ? own : id === 'test_set_plate' ? { sat: 'appearance/test_set_s01_plate_m.sat', arrangement: 'abstract/slot/arrangement/wearables/vest.iff', row: null } : null);
  const kinPlan = oursWardrobePlan(kin, { gender: 'm', kinds: ['wearables', 'hair'], has: noBothan, speciesOfGender: bodies, speciesId: 'human_male', likeOf });
  const hatItem = kinPlan.take.find((x: { id: string }) => x.id === 'ours_test_set_s02_hat');
  const plate = kinPlan.take.find((x: { id: string }) => x.id === 'ours_test_set_s02_plate');
  ok(kinPlan.take.length === 2 && kinPlan.missing === 0 && hatItem.cuts.length === 1 && hatItem.arrangement === own.arrangement && JSON.stringify(hatItem.mark) === JSON.stringify({ ours: true, like: 'test_set_hat', fit: { block: ['wookiee_male'], hide: ['trandoshan_male'] } }), 'one item a piece whatever the bodies, in the slots of the piece it is like');
  ok(plate.sat === 'appearance/test_set_s02_plate_m.sat' && !plate.cuts.length && plate.arrangement.endsWith('/vest.iff') && plate.mark.fit.block.length === 4, 'one that names its own bodies keeps to them, in the slots of the piece it is like');
  const catalogue = { species: 'human_male', gender: 'm', items: [{ id: 'ours_hat', kind: 'wearables', gender: 'm', template: null, sat: 'plain', parts: [{ name: 'plain_l0' }], slots: [['hat']], ours: true, cuts: [{ species: ['rodian_male'], sat: 'rod', parts: [{ name: 'rod_l0' }] }] }, { id: 'cap', kind: 'wearables', gender: 'm', template: 't', parts: [{ name: 'cap_l0' }] }] } as never as Parameters<typeof wardrobeFor>[0];
  const rodian = wardrobeFor(catalogue, 'rodian_male');
  ok(wardrobeFor(catalogue, 'human_male') === catalogue && rodian.items[0].parts[0].name === 'rod_l0' && rodian.items[1] === catalogue.items[1] && wardrobeFor(catalogue, 'rodian_male') === rodian && catalogue.items[0].parts[0].name === 'plain_l0', 'a Rodian is handed the cut made for a Rodian, everybody else the plain one, and nothing else of the wardrobe is touched');
  ok(['plain_l0', 'rod_l0', 'cap_l0'].every((m) => garmentMeshesOf(catalogue).has(m)), "and every cut counts as a garment's mesh, so its colour is never taken for the body's");
  ok(itemInfo('wear', 'ours_hat', { wardrobe: catalogue, wardrobeDir: 'w/', weapons: null, species: 'human_male', packParts: [] }).description === OURS_DESCRIPTION, 'the backpack says of a thing of ours that SOE made it and never gave it out');

  // An install that has not got the files: every command leaves its rows out, counts them, and stands what it stood.
  ok((buildOursWeapons(oursRows(kin, 'weapon'), rack, { has: nothing, convert: convertGun }) as { weapons: unknown[]; missing: number }).weapons.length === 0 && (buildOursWeapons(oursRows(kin, 'weapon'), rack, { has: nothing, convert: convertGun }) as { missing: number }).missing === 2, 'with the weapons\' files taken away the rack has none of them, and no error');
  ok(oursMounts(kin, wanted, nothing).take.length === 0 && oursMounts(kin, wanted, nothing).missing === 1 && oursMounts(kin, [], everything).missing === 1, "with the bird's file taken away, or the bird it is like, there is no such mount");
  const bare = oursWardrobePlan(kin, { gender: 'm', kinds: ['wearables', 'hair'], has: nothing, speciesOfGender: bodies, speciesId: 'human_male', likeOf });
  ok(bare.take.length === 0 && bare.missing === 2, "with the clothes' files taken away no wardrobe offers them");
  ok(oursRowsOf(kin, 'gallery').length === 2 && oursRowsOf(kin, 'deeds').length === 1, 'a house is the gallery\'s and the deeds\' to stand, a building that is only looked at the gallery\'s alone');

  // A house and a building: the gallery stands both, last, under ids of ours; the deed of a house puts it on the ground of
  // the house it is like; a building is offered nowhere.
  {
    const withRooms = parseOurs(
      JSON.stringify({
        format: 1,
        rows: [
          { appearance: 'appearance/test_house.pob', menu: 'house', name: 'TEST house', like: 'small_house_deed' },
          { appearance: 'appearance/test_tower.pob', menu: 'building', name: 'TEST tower' },
        ],
      }),
    ) as { rows: Record<string, any>[]; key: string; broken?: string };
    const exhibits = oursExhibits(oursRowsOf(withRooms, 'gallery')) as { id: string; appearance: string; label: string; lookOnly?: boolean }[];
    ok(exhibits.map((e) => `${e.id}:${e.appearance}:${e.lookOnly ?? false}`).join() === 'ours_test_house:appearance/test_house.pob:false,ours_test_tower:appearance/test_tower.pob:true', 'the gallery stands a house and a building of ours from their own files, under ids of ours, the building there only to be looked at');
    const loose = (oursExhibits([...oursRowsOf(table, 'gallery'), { appearance: 'appearance/thm_corl_skyskraper_s03.pob', menu: 'house', name: 'TEST kept', like: 'small_house_deed' }]) as { label: string; appearance: string; lookOnly?: boolean; looseDoorways?: boolean }[]).filter((e) => e.looseDoorways);
    ok(loose.length === 13 && loose.every((e) => e.appearance.includes('thm_corl_')) && !loose.find((e) => e.label === 'TEST kept')!.lookOnly && !exhibits.some((e) => 'looseDoorways' in e), "Coronet's twelve are marked for the doorways cut wider than their walls' openings, one of them offered as a house one day too, and no other building is");
    const convert = (template: string) => ({ model: template, radius: 5, height: 10 });
    const deps = (ours: unknown[]) => ({ convert, templates: () => [], interiors: () => [{ template: 'object/building/test/shared_test_hall.iff', appearance: 'appearance/test_hall.pob', label: 'TEST hall' }], ours: () => ours });
    const without = buildGallery({ only: ['interiors'] }, deps([])) as { sections: { id: string }[]; objects: unknown[] };
    const both = buildGallery({ only: ['interiors', 'ours'] }, deps(exhibits)) as { sections: { id: string; items: { label: string }[] }[]; objects: unknown[] };
    ok(both.sections.at(-1)!.id === 'ours' && both.sections.at(-1)!.items.length === 2 && JSON.stringify(both.sections.slice(0, -1)) === JSON.stringify(without.sections) && JSON.stringify(both.objects.slice(0, without.objects.length)) === JSON.stringify(without.objects), 'and stands them after everything of the game\'s, so nothing of it moves');
    const own = [{ id: 'small_house_deed', zones: ['corellia'], foot: { w: 6 }, patch: { hx: 24 } }, { id: 'bare_deed', zones: [], foot: null, patch: null }];
    const houseRows = oursRowsOf(withRooms, 'deeds');
    const [deed] = oursHouses(houseRows, own, everything) as Record<string, any>[];
    ok(houseRows.length === 1 && deed.model === 'ours_test_house' && deed.name === 'TEST house' && deed.desc === OURS_DESCRIPTION && deed.ours === true && deed.foot === own[0].foot && deed.zones === own[0].zones && deed.layout === 'test_house', 'the deed of a house of ours names its model, says what it is, and asks for the ground of the house it is like');
    ok(oursHouses(houseRows, own, nothing).length === 0 && oursHouses(houseRows, [], everything).length === 0 && oursHouses([{ ...houseRows[0], like: 'bare_deed' }], own, everything).length === 0, 'with its model not there, or the house it is like not there or without a ground of its own, there is no such deed, and no error');
    ok(oursExhibits(oursRowsOf(withRooms, 'gallery').filter(() => nothing())).length === 0, "with the houses' and the buildings' files taken away the gallery stands none of them");
  }
  // The props the same: a ship model and a trophy whose files are not there.
  {
    const lost = buildOursProps([{ appearance: 'appearance/test_ship_model.apt', menu: 'props', name: 'TEST ship', size: 0.8 }, { appearance: 'appearance/test_trophy.apt', menu: 'props', name: 'TEST trophy' }], { has: nothing, convert: () => { throw new Error('never converted'); } }) as { props: unknown[]; missing: number };
    ok(lost.props.length === 0 && lost.missing === 2, "with the ship models' and the trophies' files taken away the props list has none of them, and no error");
  }

  // The menus mark a row of ours.
  const view = buildWardrobeView([{ id: 'ours_test_shirt', kind: 'wearables', gender: 'm', name: 'TEST shirt', icon: 'icons/ours_test_shirt.png', slots: [['chest1']], parts: [{}], ours: true }, { id: 'shirt_s01', kind: 'wearables', gender: 'm', name: 'Shirt', slots: [['chest1']], parts: [{}] }], { own: 'm', species: 'human_male', mixed: false, blocked: false, find: '', worn: new Set(), dir: 'w/', packPart: () => false });
  const cells = view.groups.flatMap((g) => g.cells);
  const oursCell = cells.find((c) => c.id === 'ours_test_shirt');
  const gameCell = cells.find((c) => c.id === 'shirt_s01');
  ok(!!oursCell?.ours && oursCell.note.includes(OURS_NOTE) && giveCellHtml(oursCell, { on: 'worn', selected: false }).includes('give-tag">ours<') && !gameCell?.ours && !giveCellHtml(gameCell!, { on: 'worn', selected: false }).includes('>ours<'), "the Clothes tab marks a garment of ours with the corner mark and the sentence, and the game's own with neither");
  const props = buildPropView([{ id: 'ours_test_fence', group: 'ours', name: 'TEST fence', ours: true }, { id: 'crate', group: 'tangible/furniture', name: 'Crate' }], { find: '', held: null, order: [{ id: 'ours', label: 'Ours' }, { id: 'tangible/furniture', label: 'Furniture' }], iconUrl: () => null });
  const pcells = props.groups.flatMap((g) => g.cells);
  ok(!!pcells.find((c) => c.id === 'ours_test_fence')?.ours && !pcells.find((c) => c.id === 'crate')?.ours && giveCellHtml(pcells.find((c) => c.id === 'ours_test_fence')!, { on: 'held', selected: false }).includes('>ours<'), 'the Props tab marks a prop of ours and not the game\'s own');
  const hairItems = [{ id: 'hair_testkin_male_s01', kind: 'hair', template: 'object/tangible/hair/testkin/shared_hair_testkin_male_s01.iff', parts: [{ file: 'a.glb' }] }, { id: 'hair_ours_test_beard_m', kind: 'hair', template: null, fits: ['testkin_male'], ours: true, name: 'TEST beard', parts: [{ file: 'b.glb' }] }];
  ok(hairOfSpecies(hairItems, 'testkin').length === 2 && hairOfSpecies(hairItems, 'otherkin').length === 0, 'a hairstyle of ours belongs to the species its fits name, having no template folder');
  const grid = hairCells({ species: { testkin_male: built.file.species.testkin_male } } as never, hairItems, 'testkin', 'male', null);
  const oursGroup = grid.groups.find((g) => g.id === 'ours');
  ok(!!oursGroup && oursGroup.cells.length === 1 && oursGroup.cells[0].label === 'TEST beard' && oursGroup.cells[0].ours === true && !grid.groups.find((g) => g.id === 'own')?.cells.some((c) => c.ours) && !grid.groups.find((g) => g.id === 'untabled'), "the hair grid lays the hairstyles of ours out in a group of their own, named as the table names them and marked, never among the game's own or the untabled");
  const npcEntry = { id: 'ours/test_body_s02', kind: 'creature', folder: 'ours', group: 'ours', ours: true, name: 'TEST body', subtitle: null, flags: [], gender: null, appearance: 'test_body_s02', species: null, pack: 'test-pack', variant: null, custom: {}, morphs: {}, ready: true } as never;
  ok(placeOf(npcEntry).key === 'ours' && /unused/.test(placeOf(npcEntry).label), 'the NPC tab places a body of ours in the group of ours, whatever kind its table makes it');
  const file = { appearances: { test_body_s02: { id: 'test_body_s02', ready: true, pack: 'test-pack' } }, packs: { 'test-pack': { id: 'test-pack', ready: true } } } as never;
  ok(readinessOf(npcEntry, file, new Set()).ok && !readinessOf(npcEntry, { appearances: {}, packs: {} } as never, new Set()).ok, "a body of ours is ready by the NPC tab's own rule (`readinessOf`): its model and pack converted");

  // ---------------------------------------------------------------------------------------------------------
  // `status` over folders made here: the late stamp says applied through the names-list hook.
  const install = join(root, 'install');
  mkdirSync(install);
  const late = writeTre(join(install, 'test_late_00.tre'), [{ bytes: TEST('late file') }]);
  for (const s of SKU_TOCS) writeToc(join(install, s), ['test_late_00.tre'], s === 'sku0_client.toc' ? [{ name: 'appearance/a.msh', tree: 0, ...late[0] }] : []);
  const against = Object.fromEntries(SKU_TOCS.map((s) => [s, { size: statSync(join(install, s)).size, sha256: sha256File(join(install, s)) }]));
  const from = Object.fromEntries(SKU_TOCS.map((s) => [s, { size: 1, sha256: '0'.repeat(64) }]));
  const blob = TEST('later file');
  const listText = JSON.stringify({ format: 1, note: 'TEST', from, against, archives: ['test_late_00.tre'], columns: FINAL_NAMES_COLUMNS, rows: ['appearance/a.msh', ...mini.rows.map((r) => r.appearance)].map((p) => ['set', 'sku0', p, 0, late[0].offset, blob.length, blob.length, 0, createHash('sha1').update(blob).digest('hex')]), facts: { 'test_late_00.tre': { size: statSync(join(install, 'test_late_00.tre')).size, sha256: sha256File(join(install, 'test_late_00.tre')) } } });
  const listFile = join(root, 'list.json');
  writeFileSync(listFile, listText);
  const stamp = { key: finalNamesKey(listText), state: 'applied', rows: 1, v: 1 };
  const packs = join(root, 'packs');
  const json = (rel: string, v: unknown) => {
    mkdirSync(join(packs, rel, '..'), { recursive: true });
    writeFileSync(join(packs, rel), JSON.stringify(v));
  };
  const current = (command: string) => ({ key: oursCommandKey(t, command), taken: 1, missing: 0 });
  json('wardrobe/human_male/wardrobe.json', { species: 'human_male', gender: 'm', items: [], materialFormat: 6, late: stamp });
  json('wardrobe/human_female/wardrobe.json', { species: 'human_female', gender: 'f', items: [], materialFormat: 6, late: stamp, ours: current('wardrobe') });
  json('wardrobe/ithorian_male/wardrobe.json', { species: 'ithorian_male', gender: 'm', items: [], materialFormat: 6, late: { ...stamp, state: 'none' } });
  // Converted from an install whose own indexes are SOE's final ones: every row's appearance is there too.
  json('wardrobe/ithorian_female/wardrobe.json', { species: 'ithorian_female', gender: 'f', items: [], materialFormat: 6, late: { ...stamp, state: 'final' } });
  json('characters/customization.json', { format: 1, species: { wookiee_male: { groups: [], rows: [], hair: [{ id: 'hair_wookiee_male_s01' }] }, human_male: { rows: [{ name: 'color_eyes' }] } }, late: stamp, ours: { key: 'older0000000', taken: 0, missing: 0 } });
  json('mobiles/catalogue.json', { format: 1, materialFormat: 6, options: { source: { key: 'test', late: stamp } }, counts: {}, appearances: {}, packs: {}, wearables: {}, wardrobes: {}, entries: [], excluded: [], failed: [] });
  json('props/manifest.json', { version: 1, materialFormat: 6, props: [], models: [], skipped: [], late: stamp, ours: current('props') });
  json('ships/manifest.json', { ships: [], skipped: [], models: [], materialFormat: 6, late: stamp });
  const status = (rows = miniFile) => {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL('../cli.mjs', import.meta.url)), 'status', packs, '--json', `--swg=${install}`], { encoding: 'utf8', maxBuffer: 64 * 1048576, env: { ...process.env, SWG: '', SWG3JS_PLACEMENTS: '', SWG3JS_FINAL_NAMES: listFile, SWG3JS_OURS: rows } });
    if (!run.stdout.trim()) console.log(run.stderr);
    const out = JSON.parse(run.stdout) as { steps: { command: string; args: string[]; reasons: string[] }[] };
    const why = (command: string, phrase: string, arg?: (args: string[]) => boolean) => out.steps.filter((s) => s.command === command && (!arg || arg(s.args))).some((s) => s.reasons.some((r) => r.includes(phrase)));
    const reasons = (command: string) => out.steps.filter((s) => s.command === command).flatMap((s) => s.reasons).join(' | ');
    const args = (command: string) => out.steps.filter((s) => s.command === command).map((s) => s.args.join(' ')).join(' | ');
    return { why, reasons, args };
  };
  {
    const { why, reasons, args } = status();
    ok(why('wardrobe', 'before the entries of ours') && /human_male/.test(reasons('wardrobe')) && !/human_female\/wardrobe\.json was converted before the entries/.test(reasons('wardrobe')) && !/ithorian_male\/wardrobe\.json was converted before the entries/.test(reasons('wardrobe')), `status asks a wardrobe stamped applied with no stamp of ours, not one with the table's own, and not one converted without SOE's final files (${reasons('wardrobe')})`);
    ok(/ithorian_female\/wardrobe\.json was converted before the entries of ours/.test(reasons('wardrobe')), `and asks one converted from an install whose own indexes are SOE's final ones (stamped final) as well (${reasons('wardrobe')})`);
    ok(why('customization', 'older table of entries of ours'), "status asks the creator's table stamped with another table's key");
    ok(why('mobiles', 'before the entries of ours', (a) => !a.includes('--skip-existing')), `status asks for the mobiles' plain run, which makes every unit again, where the catalogue was planned before the entries of ours (${args('mobiles')})`);
    ok(!why('props', 'entries of ours') && why('props', 'skeletal props'), `status asks nothing of ours of a props pack carrying the table's key, and asks for one written before the skeletal props (${reasons('props')})`);
    ok(why('ships', 'NPC-only hulls'), `status asks for the ships where the manifest was written before the NPC-only hulls (${reasons('ships')})`);
  }
  // Once each pack carries this wave's mark, nothing is asked for it again: a props pack with the skeletal props and no
  // stamp of ours is asked for the entries of ours alone, a ships pack with the NPC-only hulls is asked nothing of them,
  // and a catalogue planned with an earlier table is planned again (`--skip-existing`), never rebuilt whole.
  json('props/manifest.json', { version: 1, materialFormat: 6, skeletalFormat: 1, props: [], models: [], skipped: [], late: stamp });
  json('ships/manifest.json', { ships: [], skipped: [], models: [], materialFormat: 6, late: stamp, npcHulls: 1 });
  json('mobiles/catalogue.json', { format: 1, materialFormat: 6, options: { source: { key: 'test', late: stamp } }, counts: {}, appearances: {}, packs: {}, wearables: {}, wardrobes: {}, entries: [], excluded: [], failed: [], ours: { key: 'older0000000', taken: 0, missing: 0 } });
  {
    const { why, reasons, args } = status();
    ok(why('props', 'before the entries of ours') && !why('props', 'skeletal props'), `a props pack with the skeletal props and no stamp of ours is asked for the entries of ours and not the skeletal props (${reasons('props')})`);
    ok(!why('ships', 'NPC-only hulls'), `a ships pack written with the NPC-only hulls is not asked for them (${reasons('ships') || 'nothing asked'})`);
    ok(why('mobiles', 'older table of entries of ours', (a) => a.includes('--skip-existing')) && !why('mobiles', 'entries of ours', (a) => !a.includes('--skip-existing')), `a catalogue planned with an earlier table is planned again with --skip-existing, never rebuilt whole (${args('mobiles')})`);
  }
  // The gallery and the deeds, by a table with a house and a building in it: asked for their own rows alone, once.
  {
    const houseFile = join(root, 'test_houses.json');
    const houses = { format: 1, note: 'TEST', rows: [{ appearance: 'appearance/test_house.pob', menu: 'house', name: 'TEST house', like: 'small_house_deed' }, { appearance: 'appearance/test_tower.pob', menu: 'building', name: 'TEST tower' }] };
    writeFileSync(houseFile, JSON.stringify(houses));
    const h = parseOurs(JSON.stringify(houses));
    const galleryWith = (ours: unknown) => json('gallery/manifest.json', { planet: 'gallery', materialFormat: 6, lodFormat: 99, late: stamp, categories: { layout: [] }, ...(ours ? { ours } : {}) });
    const deedsWith = (ours: unknown) => json('deeds.json', { version: DEED_PACK_VERSION, deeds: [], late: stamp, ...(ours ? { ours } : {}) });
    galleryWith(null);
    deedsWith(null);
    const before = status(houseFile);
    ok(before.why('gallery', 'before the entries of ours', (a) => a.includes('--only=ours') && a.includes('--retail-only')) && !before.args('gallery').split(' | ').some((a) => !a.includes('--only=ours')) && before.why('deeds', 'before the entries of ours'), `status asks a gallery with none of them for that one section, and the deeds after it (${before.args('gallery')}: ${before.reasons('gallery')}; ${before.args('deeds')})`);
    // As an install without the files stamps them: nothing stood, both missing.
    galleryWith(oursStamp(h, 'gallery', 0, 2));
    deedsWith(oursStamp(h, 'deeds', 0, 1));
    const after = status(houseFile);
    ok(!after.args('gallery') && !after.args('deeds'), 'and neither again once each has run, whatever it found');
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------------------------------------
// The hand-overs only the commands make, read as text: every check above runs the rules on inputs of its own, so a
// command that stopped calling them, or stopped writing its stamp, would leave every one of them passing while its pack
// lost its entries of ours, or `status` asked for it for ever (the checks of the packs on disk below are gated on that
// very stamp, so they would only say they were skipped).
{
  const cli = readFileSync(new URL('../cli.mjs', import.meta.url), 'utf8');
  const mob = readFileSync(new URL('../mobiles.mjs', import.meta.url), 'utf8');
  const pin = (src: string, re: RegExp, what: string) => ok(re.test(src), what);
  pin(cli, /const oursPlan = oursWardrobePlan\(ours, \{ gender, kinds, has, match, speciesOfGender, speciesId, likeOf, dresses \}\);\s*const sources = \[\.\.\.templates\.map\([^\n]*\.\.\.oursPlan\.take\.map\(/, "the wardrobe command takes the rows its plan names (oursWardrobePlan), after every template");
  pin(cli, /const mark = oursItem\?\.mark \?\? \{\};\s*catalogue\.push\(\{[^\n]*variables: customizationList\(vfs, info\), \.\.\.mark \}\);/, 'and writes each with the fields its plan marks it with');
  pin(cli, /const others = oursItem \? \{ cuts: oursItem\.cuts, lacking: \[\] \} : tableCuts\(row, gender, satPath, has, speciesId, dresses\);/, "and hands the cuts it has for other bodies to the one pass that converts them, beside those the client's table gives its own pieces");
  pin(cli, /if \(others\.cuts\.length\) cutWork\.push\(\{ entry: catalogue\[catalogue\.length - 1\], cuts: others\.cuts \}\);[\s\S]*?for \(const \{ entry, cuts \} of cutWork\) \{/, "every piece with cuts among them, whether the game's or ours");
  pin(cli, /const dresses = \(species\) => dressesFrom\(species, speciesId, folders\);/, "for the species that dress from the folder and no other");
  pin(cli, /const wear = cutToWear\(sat, has, \(path\) => coverShare\(\(piece \?\?= pointsOf\(entry\.sat\)\), pointsOf\(path\)\)\);/, 'which takes a cut only where it covers what its piece covers');
  pin(cli, /const oursPlan = flags\.has\('--no-mounts'\) \? \{ take: \[\], missing: 0 \} : oursMounts\(ours, wanted, \(p\) => vfs\.has\(p\)\);[\s\S]{0,120}wanted\.push\(\.\.\.oursPlan\.take\);/, 'the creatures command stands the mounts of ours after every template\'s');
  pin(cli, /const creaturesOurs = match \|\| flags\.has\('--no-mounts'\) \? \(oldCreatures\?\.ours \?\? null\) : oursStamp\(ours, 'creatures', oursCount\.taken, oursCount\.missing\);/, 'and stamps its key, from a whole run only');
  pin(cli, /const oursBuilt = buildOursWeapons\(Number\.isFinite\(limit\) \? \[\] : oursRows\(ours, 'weapon'\), weapons, \{ convert: \(row\) => convert\(resolveAppearanceToMesh\(vfs, row\.appearance\)\), has: \(p\) => vfs\.has\(p\) \}\);/, 'the weapons command stands the weapons of ours through the very path a template takes');
  pin(cli, /const weaponsOurs = Number\.isFinite\(limit\) \? null : oursStamp\(ours, 'weapons', oursBuilt\.weapons\.length, oursBuilt\.missing\);/, 'and stamps its key, from a whole run only');
  pin(cli, /if \(oursItem && oursPassedOver\(err\)\) oursCount\.otherSkeleton\+\+;/, "and passes over one built for another skeleton by the plan's own rule");
  pin(cli, /const wardrobeOurs = wardrobePartial \? null : oursStamp\(ours, 'wardrobe', oursCount\.taken, oursCount\.missing\);[\s\S]{0,300}\.\.\.\(wardrobeOurs \? \{ ours: wardrobeOurs \} : \{\}\)/, "the wardrobe stamps the table's key into wardrobe.json, from a whole run only");
  pin(cli, /built = buildCustomization\(read, \{ ours \}\);/, 'the customization command hands the table to its builder');
  pin(cli, /const customOurs = oursStamp\(ours, 'customization', counts\.ours, counts\.oursMissing\);\s*if \(customOurs\) file\.ours = customOurs;/, 'and stamps its key into customization.json');
  pin(cli, /const oursBuilt = P\.buildOursProps\(oursRows\(ours, 'props'\), \{ convert: \(row\) => fromResolved\(resolveAppearanceToMesh\(vfs, row\.appearance\), row\.size\), has: \(p\) => vfs\.has\(p\) \}\);/, 'the props command stands the rows of ours through the very path a template takes, each at the size its row asks for');
  pin(cli, /const oursHere = oursRowsOf\(ours, 'gallery'\)\.filter\(\(row\) => vfs\.has\(row\.appearance\)\);[\s\S]{0,400}ours: \(\) => oursExhibits\(oursHere\),/, 'the gallery stands the houses and buildings of ours the mount has');
  pin(cli, /let galleryOurs = only\.includes\('ours'\) && !Number\.isFinite\(limit\) \? oursStamp\(ours, 'gallery', [^\n]*\) : null;[\s\S]{0,900}if \(!only\.includes\('ours'\)\) galleryOurs = was\.ours \?\? null;/, 'and stamps their key from a run that stands them, keeping the old one on a run of another section');
  pin(cli, /const oursMark = houses\.length === oursHere\.length \? oursStamp\(table, 'deeds', [^\n]*\) : null;/, "the deeds stamp theirs once every house of ours the mount has is a model of the gallery's");
  pin(cli, /\.\.\.\(whole \? \{ ours: oursStamp\(ours, 'props', oursBuilt\.props\.length, oursBuilt\.missing\) \?\? undefined, interiorFormat: P\.PROPS_INTERIOR_FORMAT \} : \{\}\)/, 'and stamps its key into the props manifest, from a whole run only');
  pin(cli, /code: mobilesCodeStamp\(\),\s*core3Stats,\s*(?:\/\/[^\n]*\n\s*)+ours: \{ \.\.\.ours, key: oursCommandKey\(ours, 'mobiles'\) \},/, 'the mobiles command hands the table to its run, under its own key');
  pin(mob, /if \(full && ours && !ours\.broken && ours\.key\) catalogue\.ours = \{ key: ours\.key, taken: plan\.ours\?\.taken \?\? 0, missing: plan\.ours\?\.missing \?\? 0 \};\s*io\.writeJsonAtomic\('mobiles\/catalogue\.json', catalogue, 0\);/, 'and the mobiles run stamps its key into the catalogue before it writes it, from a run not narrowed');
  const loop = cli.slice(cli.indexOf('function lateStatus('), cli.indexOf('function packStatus('));
  const asked = loop.indexOf('const why = oursAsk(f.json.ours ?? null, f.stamp, ours, entry.command, (p) => lateNames.has(p));');
  ok(asked > 0 && asked < loop.indexOf("if (f.stamp?.state !== 'applied') continue;") && loop.includes("if (why && entry.command === 'mobiles' && !f.json.ours) need(`mobiles <swg-dir> ${dir} --retail-only`"), "status asks for the entries of ours before the loop's applied-only named products, and the mobiles' plain run only of a catalogue never planned with a table of ours");
}

// ---------------------------------------------------------------------------------------------------------
// The packs on disk (`SWG3JS_PACKS`, else assets-private): each pack converted with the committed table stands every
// row of its menu the mount had, and no entry of ours offers again what a template's own entry already shows.
{
  const packs = process.env.SWG3JS_PACKS ?? fileURLToPath(new URL('../../../assets-private/', import.meta.url));
  const read = (rel: string): Record<string, any> | null => {
    try {
      return JSON.parse(readFileSync(join(packs, rel), 'utf8'));
    } catch {
      return null;
    }
  };
  // A pack stood the rows its command stands now: by its own key, or by the whole table's where its rows are still those.
  const withTable = (p: Record<string, any> | null, command: string) => !!p?.ours && oursAsk(p.ours, { state: 'applied' }, table, command, isLate) === null;
  const index = read('characters/index.json') as { species?: { id?: string; wardrobe?: string }[] } | null;
  const folders = [...new Set((index?.species ?? []).map((s) => s.wardrobe).filter((w): w is string => !!w))];
  const wardrobes = folders.map((f) => ({ f, w: read(`wardrobe/${f}/wardrobe.json`) })).filter((x) => !!x.w);
  const stamped = wardrobes.filter((x) => withTable(x.w, 'wardrobe'));
  if (!stamped.length) console.log(`note: no wardrobe on disk was converted with this table (${oursCommandKey(table, 'wardrobe')}); the pack checks of the clothes and hair are skipped`);
  else {
    // A mesh list a template's own entry wears, in any folder (a hairstyle of one species may sit in another's folder).
    const meshes = (i: { parts?: { file?: string; name?: string }[] }) => (i.parts ?? []).map((p) => p.file ?? p.name ?? '').sort().join(',');
    const gameMeshes = new Map<string, string>();
    for (const { w } of wardrobes) for (const i of w!.items as { id: string; ours?: boolean; parts?: { file?: string }[] }[]) if (!i.ours && meshes(i)) gameMeshes.set(meshes(i), i.id);
    const twice: string[] = [];
    const missing: string[] = [];
    const unmarked: string[] = [];
    // The folder a species' hair and clothes are converted into, by the species index (a Bothan woman's is the human
    // woman's folder).
    const folderOf = new Map((index?.species ?? []).map((s) => [s.id ?? '', s.wardrobe ?? null]));
    for (const { f, w } of stamped) {
      const ids = new Set((w!.items as { id: string }[]).map((i) => i.id));
      // Every garment and hairstyle of ours whose fits name a species this folder is the wardrobe of.
      // A garment that takes its bodies from the piece it is like is held to that piece's own row at the conversion.
      const mine = (r: Record<string, unknown>) => ((r.fits ?? []) as string[]).some((s) => folderOf.get(s) === f || s === f);
      for (const r of [...oursRows(table, 'clothes'), ...oursRows(table, 'hair')].filter(mine)) if (!ids.has(oursId(r)) && !Number(w!.ours?.missing ?? 0)) missing.push(`${f}: ${oursId(r)}`);
      for (const i of w!.items as { id: string; ours?: boolean; parts?: { file?: string }[] }[]) {
        if (i.ours && gameMeshes.has(meshes(i))) twice.push(`${f}: ${i.id} wears what ${gameMeshes.get(meshes(i))} wears`);
        // An id of ours (`ours_`, `hair_ours_`) never stands unmarked: a menu tells the game's from ours by the mark alone.
        if (/^(hair_)?ours_/.test(i.id) && i.ours !== true) unmarked.push(`${f}: ${i.id}`);
      }
    }
    const stood = stamped.reduce((n, x) => n + Number(x.w!.ours?.taken ?? 0), 0);
    ok(!twice.length, `no entry of ours in a wardrobe wears exactly the meshes a template's own entry wears (${stamped.length} folders${twice.length ? `; ${twice.slice(0, 6).join('; ')}` : ''})`);
    ok(!missing.length, `every garment and hairstyle of ours that fits a folder's bodies is in it, unless the folder counts what the mount had not got (${missing.slice(0, 6).join('; ') || `${stood} stood`})`);
    ok(!unmarked.length, `every entry of ours a wardrobe holds is marked ours (${stood} stood${unmarked.length ? `; unmarked: ${unmarked.slice(0, 6).join('; ')}` : ''})`);
  }
  const custom = read('characters/customization.json');
  if (!withTable(custom, 'customization')) console.log("note: the creator's table on disk was not converted with this table; its check is skipped");
  else {
    const hair = Object.values(custom!.species as Record<string, { hair?: { id: string; ours?: boolean }[] }>).flatMap((e) => (e.hair ?? []).filter((h) => h.ours).map((h) => h.id));
    const want = oursRows(table, 'hair').map((r) => oursId(r));
    ok(want.every((id) => hair.includes(id)) || Number(custom!.ours?.missing ?? 0) > 0, `the creator's table carries every hairstyle of ours (${[...new Set(hair)].join(', ')})`);
  }
  const props = read('props/manifest.json');
  if (!withTable(props, 'props')) console.log('note: the props pack on disk was not converted with this table; its check is skipped');
  else {
    const have = new Set((props!.props as { id: string; ours?: boolean }[]).filter((p) => p.ours).map((p) => p.id));
    const want = oursRows(table, 'props').map((r) => oursId(r));
    ok(want.every((id) => have.has(id)) || Number(props!.ours?.missing ?? 0) > 0, `the props pack stands every prop of ours (${have.size} of ${want.length})`);
    const longest = (id: string) => {
      const b = (props!.props as { id: string; bounds?: { min: number[]; max: number[] } }[]).find((p) => p.id === id)?.bounds;
      return b ? Math.max(...[0, 1, 2].map((k) => Math.abs(b.max[k] - b.min[k]))) : NaN;
    };
    const sized = oursRows(table, 'props').filter((r) => r.size !== undefined && have.has(oursId(r)));
    const off = sized.filter((r) => Math.abs(longest(oursId(r)) - Number(r.size)) > 0.01).map((r) => `${oursId(r)} ${longest(oursId(r))}`);
    ok(!off.length, `each of ours that asks for a size is that long on its longest side (${sized.length}${off.length ? `; ${off.join(', ')}` : ''})`);
  }
  const gallery = read('gallery/manifest.json');
  if (!withTable(gallery, 'gallery')) console.log('note: the gallery on disk was not converted with this table; its check is skipped');
  else {
    const layout = gallery!.categories.layout as { id: string; lookOnly?: boolean; looseDoorways?: boolean; cells?: unknown[] }[];
    const here = oursRowsOf(table, 'gallery').map((r) => ({ r, d: layout.find((d) => d.id === oursId(r)) }));
    ok((here.every((x) => !!x.d) || Number(gallery!.ours?.missing ?? 0) > 0) && here.every((x) => !x.d || ((x.d.cells?.length ?? 0) > 1 && (x.d.lookOnly === true) === (x.r.menu === 'building'))), `the gallery stands every house and building of ours, each with rooms, and marks the buildings as only looked at (${here.filter((x) => x.d).length} of ${here.length})`);
    ok(layout.every((d) => (!d.lookOnly && !d.looseDoorways) || d.id.startsWith('ours_')), "and marks none of the game's own so");
    ok(layout.every((d) => (d.looseDoorways === true) === d.id.startsWith('ours_thm_corl_')), "and Coronet's twelve, and no other, for their wide doorways");
  }
  const deeds = read('deeds.json');
  if (!withTable(deeds, 'deeds')) console.log('note: the deeds on disk were not converted with this table; their check is skipped');
  else {
    const have = (deeds!.deeds as { id: string; ours?: boolean; model?: string; patch?: unknown }[]).filter((d) => oursRows(table, 'house').some((r) => oursId(r) === d.id));
    ok((have.length === oursRows(table, 'house').length || Number(deeds!.ours?.missing ?? 0) > 0) && have.every((d) => d.ours && d.model === d.id && d.patch), `every house of ours has its deed (${have.map((d) => d.id).join(', ')})`);
  }
  const catalogue = read('mobiles/catalogue.json');
  if (!withTable(catalogue, 'mobiles')) console.log('note: the mobiles catalogue on disk was not planned with this table; its check is skipped');
  else {
    const have = new Set((catalogue!.entries as { id: string; ours?: boolean }[]).filter((e) => e.ours).map((e) => e.id));
    const want = oursRows(table, 'npc').map((r) => oursId(r));
    ok(want.every((id) => have.has(id)) || Number(catalogue!.ours?.missing ?? 0) > 0, `the NPC catalogue carries every body of ours (${have.size} of ${want.length})`);
  }
  for (const [file, command, list, menu] of [['weapons/manifest.json', 'weapons', 'weapons', 'weapon'], ['creatures/manifest.json', 'creatures', 'creatures', 'mount']] as const) {
    const pack = read(file);
    if (!withTable(pack, command)) {
      console.log(`note: the ${command} pack on disk was not converted with this table; its check is skipped`);
      continue;
    }
    const have = (pack![list] as { id: string; ours?: boolean }[]).filter((e) => e.ours).map((e) => e.id);
    const want = oursRows(table, menu).map((r) => oursId(r));
    ok(want.every((id) => have.includes(id)) || Number(pack!.ours?.missing ?? 0) > 0, `the ${command} pack stands every ${menu} of ours (${have.join(', ')})`);
  }
}

console.log(`\n${passed} checks passed`);
