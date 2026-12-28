// What the player reads for every ship and animal of the garage, and the group each thing of the garage stands in: the one
// place both of the spawner's tabs take them from.
//
// The packs name a ship and an animal by its file ("blacksun heavy s01"), so the names here are written by hand, and are
// right with no conversion; what a table lacks (a pack converted later) is read out of its id. The gallery's vehicles carry
// theirs in their own table (`VEHICLE_KINDS`).
//
// Pure: no three, no rapier; node's tests import it straight from source.
import type { VehicleKind } from './vehicle.ts';
import type { NpcFaction } from '../space/combatData.ts';

/** The groups of ships, by who flew them, in the order they are listed; `side`: whose an NPC of one is unless told otherwise. */
const SHIP_SHELVES = {
  rebel: { label: 'Rebel ships', side: 'rebel' },
  imperial: { label: 'Imperial ships', side: 'imperial' },
  blacksun: { label: 'Black Sun ships', side: 'blacksun' },
  hutt: { label: 'Hutt, pirate and smuggler ships', side: 'pirate' },
  republic: { label: 'Republic and Separatist ships', side: 'neutral' },
  trader: { label: 'Freighters, transports and yachts', side: 'neutral' },
  capital: { label: 'Capital ships', side: 'neutral' },
  station: { label: 'Stations and turrets', side: 'neutral' },
} as const satisfies Record<string, { label: string; side: NpcFaction }>;
type ShipShelf = keyof typeof SHIP_SHELVES;

/** Every ship of the pack by its garage id, in the order its group lists it. */
const SHIP_NAMES: Record<ShipShelf, Record<string, string>> = {
  rebel: {
    xwing: 'X-wing',
    advanced_xwing: 'Advanced X-wing',
    awing: 'A-wing',
    bwing: 'B-wing',
    ywing: 'Y-wing',
    ywing_longprobe: 'Y-wing Longprobe',
    snow_speeder_s01: 'Snowspeeder',
    gunship_rebel: 'X4 Gunship',
    npc_rebel_shuttle: 'Rebel Shuttle',
    npc_eow_rebel_transport: 'Rebel Transport',
  },
  imperial: {
    tiefighter: 'TIE Fighter',
    basic_tiefighter: 'TIE Fighter (basic)',
    prototype_tiefighter: 'TIE Fighter (prototype)',
    tiefighter_modified: 'TIE Fighter (modified)',
    tie_in: 'TIE/In Fighter',
    tie_light_duty: 'TIE Light Duty Fighter',
    tieinterceptor: 'TIE Interceptor',
    tieinterceptor_imperial_guard: 'TIE Interceptor (Imperial Guard)',
    tieadvanced: 'TIE Advanced',
    tieadvanced_modified: 'TIE Advanced (modified)',
    tieaggressor: 'TIE Aggressor',
    tiebomber: 'TIE Bomber',
    tiedefender: 'TIE Defender',
    tieoppressor: 'TIE Oppressor',
    gunship_imperial: 'YE-4 Gunship',
    decimator: 'VT-49 Decimator',
    npc_lambdashuttle: 'Lambda Shuttle',
    // The name drawn on the gunboat's hull, listed only by a pack without the real one (`SHIPS_MISDRAWN`).
    lambda: 'Lambda Shuttle',
  },
  blacksun: {
    blacksun_light_s01: 'Kihraxz Fighter, style 1',
    blacksun_light_s02: 'Kihraxz Fighter, style 2',
    blacksun_light_s03: 'Kihraxz Fighter, style 3',
    blacksun_light_s04: 'Kihraxz Fighter, style 4',
    blacksun_medium_s01: 'Ixiyen Attack Craft, style 1',
    blacksun_medium_s02: 'Ixiyen Attack Craft, style 2',
    blacksun_medium_s03: 'Ixiyen Attack Craft, style 3',
    blacksun_medium_s04: 'Ixiyen Attack Craft, style 4',
    blacksun_heavy_s01: 'Rihkxyrk Attack Ship, style 1',
    blacksun_heavy_s02: 'Rihkxyrk Attack Ship, style 2',
    blacksun_heavy_s03: 'Rihkxyrk Attack Ship, style 3',
    blacksun_heavy_s04: 'Rihkxyrk Attack Ship, style 4',
    blacksun_vaksai: 'Vaksai Fighter',
    blacksun_vaksai_s02: 'Vaksai Heavy Fighter',
    gunship_neutral: 'AEG-77 Vigo Gunship',
  },
  hutt: {
    hutt_light_s01: 'Scyk Fighter, style 1',
    hutt_light_s02: 'Scyk Fighter, style 2',
    basic_hutt_light: 'Scyk Fighter (basic)',
    prototype_hutt_light: 'Scyk Fighter (prototype)',
    hutt_medium_s01: 'Dunelizard Fighter, style 1',
    hutt_medium_s02: 'Dunelizard Fighter, style 2',
    hutt_heavy_s01: 'Kimogila Fighter, style 1',
    hutt_heavy_s02: 'Kimogila Fighter, style 2',
    hutt_turret_ship: 'Krayt Gunship',
    firespray: 'Firespray',
    z95: 'Z-95 Headhunter',
    basic_z95: 'Z-95 Headhunter (basic)',
    prototype_z95: 'Z-95 Headhunter (prototype)',
    advanced_z95: 'Advanced Z-95 Headhunter',
    twing: 'T-wing',
    havoc: 'Havoc Fighter',
    npc_hutt_transport: 'Hutt Transport',
    npc_smuggler_warlord_ship: "Smuggler Warlord's Ship",
  },
  republic: {
    arc170: 'ARC-170',
    vwing: 'V-wing',
    jedi_starfighter: 'Jedi Starfighter (Eta-2)',
    naboo_n1: 'Naboo N-1 Starfighter',
    droid_fighter_s01: 'Droid Fighter',
    grievous_starship: "Grievous's Starfighter (Belbullab-22)",
  },
  trader: {
    yt1300: 'YT-1300',
    yt1300_decorated_01: 'YT-1300 (decorated)',
    yt2400: 'YT-2400',
    ykl37r: 'YKL-37R Nova Courier',
    y8_mining_ship: 'Y-8 Mining Ship',
    sorosuub_space_yacht: 'SoroSuub Luxury Yacht',
    npc_freighterheavy: 'Cargo Freighter',
    npc_merchant_cruiser_light: 'Light Merchant Cruiser',
    npc_merchant_cruiser_medium: 'Medium Merchant Cruiser',
    npc_transport_science: 'Science Transport',
    npc_escape_pod: 'Escape Pod',
    npc_probe_droid_pod: 'Probe Droid Pod',
  },
  capital: {
    corellian_corvette: 'Corellian Corvette',
    npc_eow_nebulon_frigate: 'Nebulon-B Frigate',
    npc_eow_imperial_lancer: 'Imperial Lancer',
    star_destroyer: 'Star Destroyer',
  },
  station: {
    npc_spacestation_imperial_gcw: 'Imperial Space Station',
    npc_spacestation_rebel_gcw: 'Rebel Space Station',
    npc_kessel_mine_turret: 'Mine Turret',
  },
};

/** The ships whose side is not their group's. */
const SIDES: Readonly<Record<string, NpcFaction>> = {
  corellian_corvette: 'rebel',
  npc_eow_nebulon_frigate: 'rebel',
  npc_spacestation_rebel_gcw: 'rebel',
  npc_eow_imperial_lancer: 'imperial',
  star_destroyer: 'imperial',
  npc_spacestation_imperial_gcw: 'imperial',
};

/** The hulls only the computer flies that are its own make of a ship of the garage, each with that ship: the same model and
 *  name, but with parts of its own at every tier where the garage's ship flies on its stock ones. */
export const SHIP_DOUBLES: Readonly<Record<string, string>> = {
  npc_blacksun_transport: 'gunship_neutral',
  npc_decimator: 'decimator',
  npc_imperial_gunboat: 'gunship_imperial',
  npc_rebel_gunboat: 'gunship_rebel',
  npc_y8_mining_ship: 'y8_mining_ship',
  npc_ykl37r: 'ykl37r',
  npc_yt1300: 'yt1300',
};

/** Every named ship's place in the lists: its name, its group and where in all of them it comes. */
const SHIPS = new Map<string, { name: string; shelf: ShipShelf; at: number }>();
for (const shelf of Object.keys(SHIP_SHELVES) as ShipShelf[]) for (const [id, name] of Object.entries(SHIP_NAMES[shelf])) SHIPS.set(id, { name, shelf, at: SHIPS.size });
const shipRow = (id: string) => SHIPS.get(id) ?? SHIPS.get(SHIP_DOUBLES[id] ?? '');

/** The animals whose id is not their name; every other is read out of its id. */
const ANIMAL_NAMES: Readonly<Record<string, string>> = {
  bantha_saddle_armored: 'Armoured Bantha',
  bm_mutated_borgax: 'Borgax',
  bm_mutated_cu_pa: 'Mutated Cu-pa',
  bm_mutated_dewback: 'Horned Dewback',
  bm_mutated_rancor: 'Spined Rancor',
  bm_peko_peko_mount: 'Peko-Peko',
  bm_reptilian_flier_mount: 'Reptilian Flier',
  bm_snorbal_mount: 'Saddled Snorbal',
  bm_whisper_bird_mount: 'Whisper Bird',
  cu_pa: 'Cu-pa',
  dewback_armored: 'Armoured Dewback',
  tcg_armored_tauntaun: 'Armoured Tauntaun',
  tcg_armored_varactyl: 'Armoured Varactyl',
  tcg_peko_peko_mount: 'Peko-Peko, second saddle',
};

/** An id as a name: its underscores as spaces, each word with a capital. */
export function titleOf(id: string): string {
  return id
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** A ship's name by its garage id, or null where the table has none. */
export const shipName = (id: string): string | null => shipRow(id)?.name ?? null;

/** Whose an NPC flying this ship is unless told otherwise. */
export function shipSide(id: string): NpcFaction {
  const row = shipRow(id);
  return SIDES[id] ?? (row ? SHIP_SHELVES[row.shelf].side : 'neutral');
}

/** An animal's name: the pack's own for one of ours, else by hand, else out of its id. */
export const animalName = (id: string, given?: string): string => given ?? ANIMAL_NAMES[id] ?? titleOf(id);

/** One group of the garage. `part`: the button at the top of the tab that shows it. */
export interface Shelf {
  id: string;
  part: string;
  label: string;
  note: string;
}

/** The parts of the garage, in order, by the words on their buttons. */
export const GARAGE_PARTS: readonly { id: string; label: string }[] = [
  { id: 'ships', label: 'ships' },
  { id: 'speeders', label: 'speeders' },
  { id: 'pods', label: 'podracers' },
  { id: 'walkers', label: 'walkers' },
  { id: 'animals', label: 'animals' },
  { id: 'flyers', label: 'flyers' },
];

export const GARAGE_SHELVES: readonly Shelf[] = [
  ...Object.entries(SHIP_SHELVES).map(([id, s]) => ({ id: `ship:${id}`, part: 'ships', label: s.label, note: '' })),
  { id: 'ship:more', part: 'ships', label: 'More ships', note: '' },
  { id: 'bikes', part: 'speeders', label: 'Speeder bikes and swoops', note: 'quick and grippy, a burst boost, a hop' },
  { id: 'cars', part: 'speeders', label: 'Landspeeders, skiffs and transports', note: 'driven as the bikes are, with room for friends' },
  { id: 'pods', part: 'pods', label: 'Podracers', note: 'fast, drifting, banking; the boost heats and burns out' },
  { id: 'walkers', part: 'walkers', label: 'Walkers and machines on legs or wheels', note: 'slow, turn in place' },
  { id: 'animals', part: 'animals', label: 'Animals to ride', note: 'they walk, run and turn in place' },
  { id: 'flyers', part: 'flyers', label: 'Airspeeders, flying cars and jetpacks', note: 'look up and down, or Space and X, to climb and sink' },
];

/** What `shelfOf` reads of a garage row; `seated`: a speeder sat in, not astride. */
export interface Shelved {
  id: string;
  kind: VehicleKind;
  source: string;
  seated?: boolean;
}

/** Which group of the garage a row stands in. */
export function shelfOf(v: Shelved): string {
  switch (v.kind) {
    case 'ship': return `ship:${shipRow(v.id)?.shelf ?? 'more'}`;
    case 'podracer': return 'pods';
    case 'speederbike': return v.seated ? 'cars' : 'bikes';
    case 'ground': return v.source === 'creature' ? 'animals' : 'walkers';
    case 'flyer': return 'flyers';
  }
}

/** The order within a group: the ships' as their table has them, everything else (and a ship it lacks) by name. */
export function byShelfOrder(a: { id: string; label: string }, b: { id: string; label: string }): number {
  return (shipRow(a.id)?.at ?? Infinity) - (shipRow(b.id)?.at ?? Infinity) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id);
}

/**
 * What a list calls NPC ships that are each drawn on a hull: the garage's name for the hull, and where two rows of the list
 * are drawn on one hull, that name with what tells them apart: a number for a family's styles, else the game's name for the type.
 */
export function npcShipNames(rows: readonly { hull: string; name: string; style?: string | null }[]): string[] {
  const seen = new Map<string, number>();
  const ours = rows.map((r) => shipName(r.hull));
  return rows.map((r, i) => {
    const mine = ours[i];
    if (!mine) return r.name;
    if (ours.indexOf(mine) === ours.lastIndexOf(mine) || r.name.toLowerCase() === mine.toLowerCase()) return mine;
    if (!r.style) return `${mine} (${r.name})`;
    seen.set(mine, (seen.get(mine) ?? 0) + 1);
    return `${mine} (variant ${seen.get(mine)})`;
  });
}
