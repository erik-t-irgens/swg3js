// The NPC ships' dials (src/ui/dials.ts), as sliders in the debug menu when `npcShips` is picked: by which flight they fly
// and how hard they are to fight (`npcTune.ts`, set through `tuneNpcFight` as `__debug.npcShips({ flight, fight })` sets them),
// and the ladder, which tier's numbers each of tiers 6 to 10 is read at. Each of the ladder's is set through `tuneTierLadder`, exactly as
// `__debug.npcShips({ ladder })` sets it, so the clamps and the words are the console's own, and the line the menu
// copies out is that helper's own argument (`npcShips({ ladder: { grade: { 8: 4 } } })`). Every number here is the
// owner's to move by hand once he has flown against a tier 10: tier 5's for all three until then, since tiers 6 to 10
// are SOE's families from publish 55 on and nothing in the archives says how they flew (`tierLadder.ts`).
//
// Pure: it imports the ladder and the dials' own types and nothing of the page, so a node test moves every dial
// through the real table.
import type { ChoiceDial, DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { GUN_DIALS } from './gunDials.ts';
import { NPC_FIGHT, npcByHand, tuneNpcFight, type NpcFight, type NpcFightInput } from './npcTune.ts';
import { PILOT_HAND } from './pilotHand.ts';
import { TIER_LADDER_TUNE, tuneTierLadder } from './tierLadder.ts';

/** Why the numbers of a fight move nothing while the ships fly by their own stick. */
const asleep = (): string | null => (npcByHand() ? null : 'needs the new flight');

/** One number of the computer's ships in the new flight, set through `tuneNpcFight`. */
function fightDial(key: string, label: string, note: string, min: number, max: number, step: number, unit: string, get: () => number, to: (v: number) => NpcFightInput): NumberDial {
  return {
    kind: 'number', key: `fight.${key}`, label, note, min, max, step, unit, get, idle: asleep,
    set: (v) => {
      tuneNpcFight(to(v));
      const now = get();
      return now === v ? [] : [`held at ${now}`];
    },
  };
}
const five = [1, 2, 3, 4, 5];
const FLIGHT: ChoiceDial = {
  kind: 'choice',
  key: 'flight',
  label: 'They fly by',
  note: "mine: by the flight you have switched on yourself (__debug.shipFlight). hand: by the new one, stick: by their old one, whatever you fly by. Ships in the air go over at once; long fighters (Black Sun's and the Hutts') only when they are stood again.",
  choices: ['mine', 'hand', 'stick'],
  get: () => NPC_FIGHT.flight,
  set: (v) => {
    NPC_FIGHT.flight = v as NpcFight['flight'];
    return [];
  },
};
const CHASED: ChoiceDial = {
  kind: 'choice',
  key: 'fight.chased',
  label: 'With you on its tail',
  note: 'turn: it rolls to one side, which gives it away, then turns hard that way, and you can go with it. jink: it boosts and throws the ship about, as by its old stick.',
  choices: ['turn', 'jink'],
  get: () => NPC_FIGHT.chased,
  idle: asleep,
  set: (v) => {
    tuneNpcFight({ chased: v as NpcFight['chased'] });
    return [];
  },
};
const FIGHT_GROUPS: DialGroup[] = [
  {
    title: 'How they fly and fight',
    note: 'In the new flight alone: by their old stick they are as strong, shoot as fast and crowd in as they always did.',
    dials: [
      FLIGHT,
      CHASED,
      fightDial('shooters', 'Shooting at you at once', 'How many fighters may shoot at you at the same time: the nearest. The others fly with them and wait. Big ships shoot besides.', 1, 16, 1, '', () => NPC_FIGHT.shooters, (v) => ({ shooters: v })),
      fightDial('letGo', 'Goes round with you for', 'When you turn after each other in a circle, a pilot lets go after about so long, flies straight on for three seconds and comes back. 0: it never lets go.', 0, 30, 0.5, 's', () => NPC_FIGHT.letGo, (v) => ({ letGo: v })),
    ],
  },
  {
    title: 'How much a fighter stands',
    note: "The share of a fighter's shields, armour and hull. By the old stick a TIE stood 13 hits at tier 1 and 31 at tier 5. A long fighter (Black Sun's and the Hutts' medium and heavy) was a freighter there and stood well over twice a TIE's, so it loses more than this says. Ships in the air change at once and stay as hurt as they were.",
    dials: five.map((t) => fightDial(`tough.${t}`, `Tier ${t}`, `How much a tier ${t} fighter stands. 1 is what it had by the old stick (a long one had more); less and it is shot down sooner.`, 0.1, 1.5, 0.01, '', () => NPC_FIGHT.tough[t], (v) => ({ tough: { [t]: v } }))),
  },
  {
    title: 'Pause between shots',
    note: "The least a fighter's pilot waits between two shots, however fast its guns go (a TIE's every half second). 0 is as fast as they go.",
    dials: five.map((t) => fightDial(`pause.${t}`, `Tier ${t}`, `The least a tier ${t} pilot waits between two shots. More leaves you time to get away.`, 0, 4, 0.05, 's', () => NPC_FIGHT.pause[t], (v) => ({ pause: { [t]: v } }))),
  },
  {
    title: 'How fast their hand is',
    note: 'How fast a pilot takes its mark across the sky, as your mouse takes yours.',
    dials: five.map((t) => fightDial(`hand.${t}.speedDeg`, `Tier ${t}`, `How fast a tier ${t} pilot's mark goes. Less and it loses whoever turns hard.`, 20, 400, 5, 'deg/s', () => PILOT_HAND[t].speedDeg, (v) => ({ hand: { [t]: { speedDeg: v } } }))),
  },
  {
    title: 'How hard they dare to turn',
    note: 'The share of what the hull can turn. The less, the wider the circle, most of all at speed; a slow hand (above) holds tiers 1 and 2 back before this does.',
    dials: five.map((t) => fightDial(`hand.${t}.share`, `Tier ${t}`, `How much of its ship's turn a tier ${t} pilot uses. 1 is all of it, as you have it.`, 0.3, 1, 0.01, '', () => PILOT_HAND[t].share, (v) => ({ hand: { [t]: { share: v } } }))),
  },
];

type Row = 'grade' | 'skill' | 'strength';

/** One tier's row of the ladder, set through `tuneTierLadder`: a tier from 1 to 5 whose numbers that tier is read at. */
function tierDial(row: Row, tier: number, note: string): NumberDial {
  return {
    kind: 'number',
    key: `ladder.${row}.${tier}`,
    label: `Tier ${tier}`,
    note,
    min: 1,
    max: 5,
    step: 1,
    unit: '',
    get: () => TIER_LADDER_TUNE[row][tier] ?? 5,
    set: (v) => {
      tuneTierLadder({ [row]: { [tier]: v } });
      const now = TIER_LADDER_TUNE[row][tier];
      return now === v ? [] : [`held at tier ${now}: a tier above 5 is read as a tier from 1 to 5`];
    },
  };
}

const tiers = [6, 7, 8, 9, 10];

const LADDER_GROUPS: DialGroup[] = [
  {
    title: 'Component grade',
    note: "The tier whose components each of tiers 6 to 10 is fitted with (TIER_GRADE): a ship's fit is made when it is stood, so a move reaches the next one stood.",
    dials: tiers.map((t) => tierDial('grade', t, `Which tier's component grade a tier ${t} ship is fitted with. Higher fits better guns, shields and engines.`)),
  },
  {
    title: 'Pilot skill',
    note: "The tier whose hand on the stick and aim each flies with (PILOT_SKILL): the brain reads it at every think, so a move reaches every ship already in the air.",
    dials: tiers.map((t) => tierDial('skill', t, `Which tier's pilot flies a tier ${t} ship: how fast it turns its stick, how well it aims and leads.`)),
  },
  {
    title: 'Strength',
    note: 'The tier the durability and damage formulas are read at: made when a ship is stood, so a move reaches the next one stood. Read at its own tier by formulas written for tiers 1 to 5, a tier 10 would be 2.6 times as hard to kill and hit 2.2 times as hard, where tier 5 is 1.6 and 1.45.',
    dials: tiers.map((t) => tierDial('strength', t, `Which tier's toughness and hitting power a tier ${t} ship has.`)),
  },
  {
    title: 'Ladder',
    dials: [
      {
        kind: 'number',
        key: 'ladder.top',
        label: 'Highest tier',
        note: 'The highest tier a type may carry; one above it is read as this one. 10 is where SOE\'s own families stop.',
        min: 6,
        max: 10,
        step: 1,
        unit: '',
        get: () => TIER_LADDER_TUNE.top,
        set: (v) => {
          tuneTierLadder({ top: v });
          return TIER_LADDER_TUNE.top === v ? [] : [`held at ${TIER_LADDER_TUNE.top}: the ladder runs from 6 to 10`];
        },
      },
    ],
  },
];

/** The NPC ships' dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
const GROUPS = [...FIGHT_GROUPS, ...LADDER_GROUPS];
export const TIER_DIALS: DialSet = { helper: 'npcShips', groups: GROUPS, shipped: readDials(GROUPS) };

/** The dials a ship helper of `__debug` has, or null: what the debug menu asks as a helper is picked (the racing ones are `raceDials.ts`'s). */
export function shipDialsFor(helper: string): DialSet | null {
  return helper === 'npcShips' ? TIER_DIALS : helper === 'shipGuns' ? GUN_DIALS : null;
}
