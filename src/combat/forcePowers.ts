// The Force powers a Jedi can put in the number slots: what each is called, costs, does and sounds
// like, in words; the Jedi kit does them. The four the game started with, and more after Jedi Academy
// (Pull, Grip, Heal, Protect, Drain, Rage), The Force Unleashed (Repulse) and Jedi: Survivor
// (Slow), and bare hands. A tap power fires on the key; a hold power lasts while the key is
// down; a toggle stays on until the key again, or the Force runs out. The Bounty Hunter's
// gadgets (gadgets.ts) fill the same slots the same way.
//
// No power has a look: nothing is drawn for any of them until their effects are designed. The weapons
// pack still carries a row per power (its `powers` block), and the one thing read from a row is the
// sound the client's own effect names (`powerVoice`).
//
// Nothing here imports three or rapier, so a plain node test can drive it, and nothing a frame can
// reach allocates.

export type PowerKind = 'tap' | 'hold' | 'toggle';

/**
 * What a power sounds like. The sounds are the game's own `pl_force_*` templates, which come in two
 * shapes: a single `pl_force_<name>` for something that happens at once, and a start, a loop and an
 * end for something that lasts. WHICH set goes with which power is ours: the game's own table of
 * powers is the server's and is not in the archives, so the pairings below are read off the names
 * (choking for the grip, lightning for the lightning, strength for rage, healing for heal) and the
 * three that have no obvious partner -- pull, slow and protect -- are guesses. Nothing here invents a
 * sound: every id is a template the converter writes.
 *
 * Where the pack's own row names the sound the client effect carried, that one wins for a power
 * that fires once (`powerVoice` below), since it is the game's own answer to the same question.
 */
export interface PowerSounds {
  /** One sound, for a power that fires and is done. */
  once?: string;
  /** A power that lasts: one as it comes on, a loop while it does, one as it goes. */
  start?: string;
  loop?: string;
  end?: string;
}

export interface PowerDef {
  id: string;
  name: string;
  /** Shown on the slot: a one-off cost, or a drain a second. */
  cost: string;
  kind: PowerKind;
  blurb: string;
  /** The game's own sounds for it (above); a power with none is silent. */
  sound?: PowerSounds;
}

/** A power that lasts, as the game's names have it: `pl_force_<x>_start`, `_lp` and `_end`. */
const lasting = (name: string): PowerSounds => ({ start: `sound/pl_force_${name}_start.snd`, loop: `sound/pl_force_${name}_lp.snd`, end: `sound/pl_force_${name}_end.snd` });
/** One that fires and is done. */
const once = (name: string): PowerSounds => ({ once: `sound/pl_force_${name}.snd` });

export const POWERS: PowerDef[] = [
  { id: 'jump', name: 'Force Jump', cost: '20', kind: 'tap', blurb: 'A leap eleven metres up, steered where you look.', sound: once('jump') },
  { id: 'speed', name: 'Force Speed', cost: '6/s', kind: 'toggle', blurb: 'Twice as fast on foot while it lasts.', sound: lasting('speed') },
  { id: 'push', name: 'Force Push', cost: '25', kind: 'tap', blurb: 'Throws everything ahead of you away, and vehicles too.', sound: once('push') },
  // INVENTED: the game's own "force throw" set is the one that drags a body about, which is what
  // Pull does here.
  { id: 'pull', name: 'Force Pull', cost: '20', kind: 'tap', blurb: 'Drags everything ahead of you to your feet.', sound: once('throw') },
  { id: 'lightning', name: 'Force Lightning', cost: '18/s', kind: 'hold', blurb: 'Hurts whatever is nearest ahead while it lasts.', sound: { start: 'sound/pl_force_lightning_begin.snd', loop: 'sound/pl_force_lightning_lp.snd', end: 'sound/pl_force_lightning_end.snd' } },
  { id: 'drain', name: 'Force Drain', cost: '10/s', kind: 'hold', blurb: 'Draws life out of what is nearest ahead and into you.', sound: lasting('weaken') },
  { id: 'grip', name: 'Force Grip', cost: '12/s', kind: 'hold', blurb: 'Lifts the creature under the crosshair and holds it in the air, choking it; let go to throw it.', sound: lasting('choke') },
  { id: 'repulse', name: 'Force Repulse', cost: '40', kind: 'tap', blurb: 'A blast in every direction that throws everything near you away.', sound: once('blast') },
  // INVENTED: the game has nothing for slowing a creature down, so the tangle -- a thing held where
  // it stands -- stands in for it.
  { id: 'slow', name: 'Force Slow', cost: '25', kind: 'tap', blurb: 'The creature under the crosshair lives at a crawl for five seconds.', sound: once('tangle') },
  { id: 'heal', name: 'Force Heal', cost: '30', kind: 'tap', blurb: 'Mends thirty-five health at once.', sound: once('healing') },
  // INVENTED: absorb is the nearest thing the game has to a guard held up, and it is a single
  // sound with no loop of its own, so the generic loop and end carry it while it lasts.
  { id: 'protect', name: 'Force Protect', cost: '5/s', kind: 'toggle', blurb: 'What hurts you counts for a third while it lasts.', sound: { start: 'sound/pl_force_absorb.snd', loop: 'sound/pl_force_generic_lp.snd', end: 'sound/pl_force_generic_end.snd' } },
  // INVENTED: the game never had a rage; its strength set is the nearest thing to one.
  { id: 'rage', name: 'Force Rage', cost: 'health', kind: 'toggle', blurb: 'Ten seconds faster and half again as hard with the blade, at a cost in health; then a rest.', sound: lasting('strength') },
  { id: 'fists', name: 'Bare Hands', cost: 'none', kind: 'toggle', blurb: 'The saber put away: punches on the left mouse, kicks on the right, brawling the way the game did.' },
  // Not a power, and not the Force at all. It is here because the number slots are the one place in
  // the game that hands a key to a thing you choose, and they are keyed by class: a Jedi's slots
  // read this list and nobody else's, so an ability meant for everybody has to be in both, exactly
  // as Bare Hands is. The kit has no case for it and wants none -- it opens a row on the screen,
  // which is not a thing a kit can reach.
  { id: 'band', name: 'Start Playing', cost: 'none', kind: 'toggle', blurb: 'With an instrument in hand: the songs it has a part in, and the eight flourishes on the number keys while you play.' },
];

/** The number keys' actions, one per slot. */
export const SLOT_ACTIONS = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'] as const;

export const DEFAULT_LOADOUT = ['jump', 'speed', 'push', 'lightning'];
/** How many number slots there are (1 to 6). */
export const SLOT_COUNT = 6;

export function powerById(id: string): PowerDef | undefined {
  return POWERS.find((p) => p.id === id);
}

// ---- the pack's own sounds ----

/** The manifest object the sounds were read from, so the same one is never read twice. */
let readFrom: object | null = null;
/** The powers whose sound the pack names otherwise than we do: one kept object each, made when a pack is adopted. */
const voices = new Map<string, PowerDef>();

/**
 * Read each power's sound off a weapons manifest's `powers` block. Safe to call on every frame (the
 * same manifest is read once) and with a pack that has no such block, which leaves every power the
 * sound `POWERS` gives it.
 */
export function adoptPowerPack(manifest: object): void {
  if (manifest === readFrom) return;
  readFrom = manifest;
  voices.clear();
  const rows = (manifest as { powers?: { powers?: { power?: string; sound?: string | null }[] } }).powers?.powers;
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    const def = powerById(row.power ?? '');
    // Only a power that fires once: one that lasts keeps our start, loop and end, which the client
    // effect has no answer for.
    if (def?.sound?.once && row.sound && row.sound !== def.sound.once) voices.set(def.id, { ...def, sound: { ...def.sound, once: row.sound } });
  }
}

/**
 * The power as the sounds should hear it: the pack's own sound in front where it has one, else the
 * power itself. One kept object per power, never one made here.
 */
export function powerVoice(def: PowerDef | null | undefined): PowerDef | null | undefined {
  if (!def) return def;
  return voices.get(def.id) ?? def;
}
