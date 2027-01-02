// The guns of a ship that turn, and whose hands are on them: who sits where, what each gun may do, who fires when, and how good
// the computers at them are. The rules and their dials alone; the guns themselves are `turretAim.ts`'s, and `shipGunners.ts` runs
// both on a real ship.
//
// The rules. A ship has its controls and its guns, and one key goes round them: a seat somebody has, and a gun that is knocked down,
// is passed over. Nobody's body moves: the one at the controls stays in their chair and looks along the gun. At the guns nobody
// sits at, computers work, on every ship and from the start, as in the owner's demo; an astromech or a better flight computer shoots
// better. All of them look about, and only so many fight at once, so a ship of six guns gives somebody alone no more than a ship of two, and is worth
// more with friends in it. Whoever is at the controls holds fire to call every gun nobody sits at onto their mark, whichever way
// that is. A gun somebody or something works has a clock of its own; the guns nobody works go by the ship's own clock, one shot
// after the other, and so are together worth what the ship fired before its guns turned.
//
// With the switch off none of it runs: the ship fires along its nose, shot for shot as it always did.
//
// What is meant to come next has its place here and is not built. A way in by the ladder SOE's server stood in the rooms, which
// sets `yours` as the key does. A friend in one of your guns ('friend', which the rules pass over already; who sits there is the
// server's to say, and their aim is four numbers in what they send). And a pilot who flies while you shoot: the hands of
// `pilotHand.ts` with a mind of its own, where the ship now flies straight on, with `tipFor` (`turretAim.ts`) for the lean.
//
// INVENTED, every number of it, and a start for the owner's own hand (`__debug.shipGuns`, and as sliders in the debug menu). Pure:
// no three, no DOM. What is asked every frame makes nothing.
import { Kept3 } from '../core/keptRecords.ts';
import { SHIP_FLIGHT } from './shipHand.ts';
import { GUNNERS, reachesOf, type GunnerSkill, type Seen, type Sights, type Turret, type TurretMount } from './turretAim.ts';
import type { V3 } from './shipFlight.ts';

export const SHIP_GUNS = {
  /** 'mine': the guns turn while the flight by pointing is switched on (`swg.ship`). 'on' or 'off': whatever you fly by. */
  guns: 'mine' as 'mine' | 'on' | 'off',
  /** Seconds between two shots of a gun somebody works, and what each does as a share of what the gun fitted there does (a stock one: 31). */
  every: 0.24,
  damage: 1,
  /** How many computers fight at once. Any more guns look about and wait. */
  most: 2,
  /**
   * How well the plainest flight computer shoots: 0 a rookie, who changes nothing in a fight; 1 a good gunner; 2 an ace; 3 a machine,
   * late for nothing (`GUNNERS`). And how much better than that the best there is shoots: as far as the machine, since between a good
   * gunner and an ace there is next to nothing to see against the fighters as they fly.
   */
  skill: 1,
  better: 2,
  /** How fast a gun goes round (degrees a second). It changes how it looks: who hits what is the gunner's hand. */
  slewDeg: 200,
  /** Your aim: 'world' holds it where you point while the ship turns under you; 'ship' turns it with the ship. */
  hold: 'world' as 'world' | 'ship',
  /** Your mouse at a gun, over the camera's own. */
  mouse: 1,
  /** Within so many degrees of the lead ring your bolts go to it exactly. */
  snapDeg: 2,
  /** The view from behind a gun: how far back along the aim and how far out over it (m). */
  back: 12,
  over: 4.4,
};
export type ShipGunsTune = typeof SHIP_GUNS;

/** Whether the guns turn now. */
export const gunsTurn = (): boolean => (SHIP_GUNS.guns === 'mine' ? SHIP_FLIGHT.handling === 'mark' : SHIP_GUNS.guns === 'on');

// ------------------------------------------------------------------------------------------------ who sits where

/** Whose hands are on a gun. */
export type Hands = 'none' | 'you' | 'computer' | 'friend';
export interface GunSeat {
  readonly name: string;
  hands: Hands;
  /** Its part is knocked down: it is silent and nobody may sit there. */
  down: boolean;
}
/** The seat that is no gun. */
export const CONTROLS = -1;

/** Where the key takes you from `now` (a gun, or `CONTROLS`): the next gun that stands and that no friend has, and after the last the controls. */
export function nextSeat(seats: readonly GunSeat[], now: number): number {
  for (let i = now + 1; i < seats.length; i++) if (!seats[i].down && seats[i].hands !== 'friend') return i;
  return CONTROLS;
}
/** Whether you may stay at, or take, a gun. */
export const mayHave = (seats: readonly GunSeat[], i: number): boolean => i >= 0 && i < seats.length && !seats[i].down && seats[i].hands !== 'friend';

/** Everybody's seats for this step: yours, a friend's left to them, and a computer at every other where there is something to work them (`grade` over nought). */
export function seatHands(seats: readonly GunSeat[], yours: number, grade: number): void {
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (i === yours) s.hands = 'you';
    else if (s.hands !== 'friend') s.hands = grade > 0 ? 'computer' : 'none';
  }
}
/** Whether whoever holds the trigger at the controls calls this gun onto their mark: it stands, and no person sits at it. */
export const isCalled = (s: GunSeat): boolean => !s.down && (s.hands === 'none' || s.hands === 'computer');
/** Whether a computer may have somebody to fight, with `busy` others fighting already. */
export const mayFight = (busy: number): boolean => busy < SHIP_GUNS.most;

/** A name for each gun by the way out of the hull it stands on (`up`, in the hull's frame), numbered where two would have the same. */
export function gunNames(ups: readonly V3[]): string[] {
  const plain = ups.map((u) => (u.y > 0.7 ? 'Top gun' : u.y < -0.7 ? 'Belly gun' : u.z > 0.7 ? 'Nose gun' : u.z < -0.7 ? 'Tail gun' : u.x > 0 ? 'Left gun' : 'Right gun'));
  return plain.map((n, i) => (plain.indexOf(n) === plain.lastIndexOf(n) ? n : `${n} ${plain.slice(0, i + 1).filter((o) => o === n).length}`));
}

// ------------------------------------------------------------------------------------------------ how good the computers are

/** The droids' grades, of six: what each is worth at a gun. The flight computers carry theirs in their names. */
const DROID_GRADE: Record<string, number> = { r5: 2, r4: 3, r2: 4, r3: 5 };
/** The grade (1 to 6) of what a ship has to work its guns with, by the name its fit keeps it under (`ResolvedFit.droid`). A ship with nothing fitted has the plainest: its guns are never left alone. */
export function helperGrade(id: string | null | undefined): number {
  if (!id) return 1;
  const computer = /^navicomputer_(\d+)$/.exec(id);
  if (computer) return Math.max(1, Math.min(6, Number(computer[1])));
  const droid = /^(r\d+)/.exec(id);
  return droid ? (DROID_GRADE[droid[1]] ?? 1) : 1;
}
const SKILLS: readonly (keyof GunnerSkill)[] = ['late', 'hand', 'shakyDeg', 'guess', 'notice', 'closeDeg', 'topDeg', 'match'];
const LADDER: readonly GunnerSkill[] = [GUNNERS.rookie, GUNNERS.good, GUNNERS.ace, GUNNERS.machine];
/** How well a grade shoots, 0 a rookie to 3 a machine: the plainest at `skill`, the best `better` more. */
export const skillLevel = (grade: number): number => Math.max(0, Math.min(3, SHIP_GUNS.skill + (SHIP_GUNS.better * (Math.max(1, Math.min(6, grade)) - 1)) / 5));
/** That as a gunner's own numbers, into `out`, part of the way from one rung to the next. */
export function skillInto(level: number, out: GunnerSkill): GunnerSkill {
  const at = Math.min(LADDER.length - 2, Math.floor(level));
  const from = LADDER[at];
  const to = LADDER[at + 1];
  const k = level - at;
  for (const s of SKILLS) out[s] = k >= 1 ? to[s] : from[s] + (to[s] - from[s]) * k;
  return out;
}

// ------------------------------------------------------------------------------------------------ whom you are after

/** How far from where you look another has to be nearer to it than the one you have, before you are taken over to it (degrees), and how near. */
const OVER = { near: 14, by: 12 };
/** At a gun, whom you are after: the one you look at, or the next with the key. */
export class GunMark {
  on: Seen | null = null;
  /** The key was pressed; this step's seconds; how long the one picked stays picked whatever you look at. */
  next = false;
  dt = 0.5;
  kept = 0.5;
  private readonly cost = new Float64Array(64);
  private readonly rel: V3 = new Kept3();
  constructor() {
    this.kept = 0;
  }

  /** One step at gun `t`, of the ships in sight. Who can't be pointed at, who is far and who is no enemy count as farther off. */
  step(t: Turret, m: TurretMount, who: Sights): void {
    const n = Math.min(who.n, this.cost.length);
    const cost = this.cost;
    const rel = this.rel;
    const aim = t.aim;
    let least = -1;
    let mine = -1;
    for (let i = 0; i < n; i++) {
      const s = who.list[i];
      rel.x = s.pos.x - t.pivot.x;
      rel.y = s.pos.y - t.pivot.y;
      rel.z = s.pos.z - t.pivot.z;
      const far = Math.max(1e-3, Math.sqrt(rel.x * rel.x + rel.y * rel.y + rel.z * rel.z));
      const off = (Math.acos(Math.max(-1, Math.min(1, (rel.x * aim.x + rel.y * aim.y + rel.z * aim.z) / far))) * 180) / Math.PI;
      t.now.slack = 0.05;
      cost[i] = off + (reachesOf(t, m, rel) ? 0 : 45) + Math.max(0, far - 600) / 25 + (s.foe ? 0 : 180);
      if (least < 0 || cost[i] < cost[least]) least = i;
      if (s === this.on) mine = i;
    }
    if (mine < 0) this.on = null;
    if (least < 0) return;
    this.kept -= this.dt;
    if (this.next) {
      // Who comes after the one you have, by how far off they are; after the last the nearest again.
      let after = -1;
      for (let i = 0; i < n; i++) if (mine >= 0 && i !== mine && (cost[i] > cost[mine] || (cost[i] === cost[mine] && i > mine)) && (after < 0 || cost[i] < cost[after])) after = i;
      this.on = who.list[after < 0 ? least : after];
      this.kept = 2.5;
    } else if (this.on === null) this.on = who.list[least];
    else if (least !== mine && this.kept <= 0 && who.list[least].foe && cost[least] < OVER.near && cost[mine] > cost[least] + OVER.by) {
      this.on = who.list[least];
      this.kept = 0.5;
    }
    this.next = false;
  }
}

/** What `__debug.shipGuns` and the sliders set: any of the dials by name, each held to what makes sense; anything else is passed over. */
const HELD: Record<string, [number, number]> = { every: [0.05, 5], damage: [0, 10], most: [0, 32], skill: [0, 3], better: [0, 3], slewDeg: [5, 1000], mouse: [0.05, 10], snapDeg: [0, 15], back: [2, 80], over: [0, 40] };
export function tuneShipGuns(to: Partial<Record<keyof ShipGunsTune, unknown>>): ShipGunsTune {
  const at = SHIP_GUNS as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(to)) {
    if (k === 'guns') {
      if (v === 'mine' || v === 'on' || v === 'off') SHIP_GUNS.guns = v;
    } else if (k === 'hold') {
      if (v === 'world' || v === 'ship') SHIP_GUNS.hold = v;
    } else if (Object.hasOwn(HELD, k) && typeof v === 'number' && Number.isFinite(v)) at[k] = Math.max(HELD[k][0], Math.min(HELD[k][1], k === 'most' ? Math.round(v) : v));
  }
  return { ...SHIP_GUNS };
}
