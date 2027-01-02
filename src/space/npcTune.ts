// How the computer's ships fly and how hard they are to fight: by which flight, how much they stand, how long they wait between
// shots and how many shoot at you at once.
//
// By their own stick (`pilot.ts`) they fly as they always did and every number below rests: they stand, shoot and crowd in as they
// did. By the hand the player's new flight has (`pilotHand.ts`) the numbers hold, for that flight makes a good pilot of a computer
// too: three of the best, with nothing held back, shot down a good simulated pilot six times a minute.
//
// INVENTED, every number of it, and a start for the owner's own hand (`__debug.npcShips({ fight })`, and as sliders in the debug
// menu). Pure: no three, no DOM; the questions asked every frame make nothing.
import { PILOT_HAND } from './pilotHand.ts';
import { SHIP_FLIGHT } from './shipHand.ts';
import { skillTier, strengthTier } from './tierLadder.ts';

export const NPC_FIGHT = {
  /** 'mine': by the flight the player has switched on (`swg.ship`). 'hand' or 'stick': by that one whatever the player flies by, to try one against the other. */
  flight: 'mine' as 'mine' | 'hand' | 'stick',
  /**
   * What a fighter's shields, armour and hull are worth, by tier, as a share of what they are by the stick. A TIE stood 13 to 31
   * hits there, which a good pilot needs half a minute and more for; at a half it stands 9 to 16, at a third at tier 1 about 5,
   * so that somebody's first fight can be won. A long fighter was a freighter by the stick and had well over twice a fighter's:
   * the share is of a fighter's, so it loses more (a Black Sun medium stands an eighth of what it did at tier 1, a fifth above).
   */
  tough: { 1: 0.33, 2: 0.5, 3: 0.5, 4: 0.5, 5: 0.5 } as Record<number, number>,
  /**
   * Seconds a fighter's pilot leaves between two shots at the least, by tier (0: as fast as its guns go, which for a TIE is every
   * half second). The best hit with two shots of three, and need it the most; with none at tier 3, which hits with every second, a
   * ship of many guns was deadlier there than at tiers 4 and 5.
   */
  pause: { 1: 0, 2: 0, 3: 0.75, 4: 1, 5: 1 } as Record<number, number>,
  /** How many fighters shoot at you at once; the others fly with them and wait for their turn. A big ship takes no turn and waits for none. */
  shooters: 2,
  /**
   * Seconds a pilot goes round and round with one it fights before it lets go, flies straight on for a few and comes back (0: never).
   * In this flight the two turn as tight as each other, and a beginner who turned after a TIE went round with it for 85 seconds of 90,
   * neither ever getting the other in front of its guns.
   */
  letGo: 7,
  /**
   * What a pilot with somebody on its tail does. 'turn': a roll to one side that gives it away, then one long hard turn that way,
   * which whoever follows can read and go with. 'jink': boosts and throws the ship about, as by the stick.
   */
  chased: 'turn' as 'turn' | 'jink',
};
export type NpcFight = typeof NPC_FIGHT;

/** Whether the computer's fighters fly by the player's new hand now. */
export const npcByHand = (): boolean => (NPC_FIGHT.flight === 'mine' ? SHIP_FLIGHT.handling === 'mark' : NPC_FIGHT.flight === 'hand');

/** A tier's row, 1 to 5: a tier above 5 is read at the ladder's (`tierLadder.ts`). */
const row = (tier: number): number => Math.max(1, Math.min(5, Math.round(tier)));
/** What a fighter of a tier is worth in a fight, over what it is by the stick. */
export const toughOf = (tier: number): number => (npcByHand() ? NPC_FIGHT.tough[row(strengthTier(tier))] : 1);
/** The least seconds a fighter's pilot of a tier leaves between two shots. */
export const pauseOf = (tier: number): number => (npcByHand() ? NPC_FIGHT.pause[row(skillTier(tier))] : 0);
/** Whether a pilot with somebody on its tail rolls and turns hard, rather than jink. */
export const turnsWhenChased = (): boolean => npcByHand() && NPC_FIGHT.chased === 'turn';
/** How many fighters may shoot at the player at once. */
export const shootersNow = (): number => (npcByHand() ? NPC_FIGHT.shooters : Infinity);

/** A pilot among those who are after one ship: how far from it (m; Infinity: not after it, not coming at it now, or a big ship), and whether it may shoot. */
export interface Shooter {
  far: number;
  turn: boolean;
  /** Taken in this round (`giveTurns`). */
  taken: boolean;
}
/** Whoever has a turn keeps it until another is so much nearer, or the turns would flicker between two who fly side by side. */
const KEEPS = 0.7;
/** The `most` nearest of those after the ship have the turn to shoot at it; whoever is not after it is not asked and may shoot as they like. Makes nothing. */
export function giveTurns(pilots: readonly { readonly brain: Shooter }[], most: number): void {
  for (let i = 0; i < pilots.length; i++) pilots[i].brain.taken = false;
  for (let k = 0; k < most && k < pilots.length; k++) {
    let best: Shooter | null = null;
    let low = Infinity;
    for (let i = 0; i < pilots.length; i++) {
      const p = pilots[i].brain;
      if (p.taken || p.far === Infinity) continue;
      const far = p.turn ? p.far * KEEPS : p.far;
      if (far < low) {
        low = far;
        best = p;
      }
    }
    if (best === null) break;
    best.taken = true;
  }
  for (let i = 0; i < pilots.length; i++) {
    const p = pilots[i].brain;
    p.turn = p.taken || p.far === Infinity;
  }
}

type Tiers<T> = Partial<Record<number, T>>;
/** What `__debug.npcShips({ fight })` and the sliders hand over: any of the numbers, a tier's by its number. */
export interface NpcFightInput {
  tough?: Tiers<number>;
  pause?: Tiers<number>;
  shooters?: number;
  letGo?: number;
  chased?: NpcFight['chased'];
  /** A tier's hand (`PILOT_HAND`). */
  hand?: Tiers<{ speedDeg?: number; share?: number }>;
}

const num = (v: unknown, least: number, most: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(least, Math.min(most, v)) : null);
/** Put in what is a number of a tier there is, each held to what makes sense; anything else is passed over. */
export function tuneNpcFight(to: NpcFightInput): void {
  for (const tier of [1, 2, 3, 4, 5]) {
    const tough = num(to.tough?.[tier], 0.05, 4);
    if (tough !== null) NPC_FIGHT.tough[tier] = tough;
    const pause = num(to.pause?.[tier], 0, 10);
    if (pause !== null) NPC_FIGHT.pause[tier] = pause;
    const speed = num(to.hand?.[tier]?.speedDeg, 5, 1000);
    if (speed !== null) PILOT_HAND[tier].speedDeg = speed;
    const share = num(to.hand?.[tier]?.share, 0.1, 1);
    if (share !== null) PILOT_HAND[tier].share = share;
  }
  const shooters = num(to.shooters, 1, 16);
  if (shooters !== null) NPC_FIGHT.shooters = Math.round(shooters);
  const letGo = num(to.letGo, 0, 60);
  if (letGo !== null) NPC_FIGHT.letGo = letGo;
  if (to.chased === 'turn' || to.chased === 'jink') NPC_FIGHT.chased = to.chased;
}
