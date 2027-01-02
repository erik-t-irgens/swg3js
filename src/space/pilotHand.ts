// A computer pilot's hands on the flight the player flies by (shipHand.ts over shipFlight.ts). A mind says where it wants the nose
// and how fast it wants to go; these move the mark there, no faster than a hand of its tier moves, and hold W or S. The ship then
// flies exactly as the player's does, with the same lean, the same slide and the same best speed to turn at.
//
// The mind is `npcBrain.ts`'s. Whoever flies a ship while its owner sits in a turret needs the same hands with another mind: fill
// a `PilotHand` and call `pilotKeys` each step.
//
// A hand has a pace and no lateness: one that saw everything a moment late trailed nine degrees behind whoever it followed and
// next to never fired (measured). And it dares a share of what the hull can turn (`share`, read by `Vehicle.flyByHand`). Between
// them they tell the tiers apart: the two lowest turn no faster than their mark goes, and the others' circles are the wider the
// less they dare, most of all at speed (at four fifths of its top a TIE's is 392, 328 and 228 m across at tiers 1, 3 and 5).
//
// INVENTED, every number of it. Pure: no three, no DOM. Numbers go in and out through the record, so a step makes none.
import type { V3, Q4 } from './shipFlight.ts';
import { SHIP_FLIGHT, markAtNose, newShipHand, type ShipFlightTune, type ShipHand } from './shipHand.ts';

/** How good a hand is: how fast its mark goes across the sky (degrees a second), and the share of the ship's turn it dares (0..1). */
export interface HandSkill {
  speedDeg: number;
  share: number;
}
/** Each tier's, a start for the owner's own hand (`__debug.npcShips({ fight: { hand } })`): the best keeps up with anything that flies, the first loses whoever turns hard. */
export const PILOT_HAND: Record<number, HandSkill> = {
  1: { speedDeg: 60, share: 0.7 },
  2: { speedDeg: 80, share: 0.76 },
  3: { speedDeg: 110, share: 0.82 },
  4: { speedDeg: 150, share: 0.9 },
  5: { speedDeg: 200, share: 1 },
};
/** The dials of the flight for every computer pilot (`SHIP_FLIGHT`), their own: a player who moves the lean or the keenness of his own ship moves nobody else's. */
export const PILOT_FLIGHT: ShipFlightTune = { ...SHIP_FLIGHT };

/** What a mind wants, and the hands that do it. Kept by whoever flies, one for each ship. */
export interface PilotHand {
  readonly hand: ShipHand;
  /** Where the nose is wanted (a unit vector in the world), and how fast (m/s). */
  readonly way: V3;
  speed: number;
  /** Boost, if there is any; everything at once, to miss something; and a roll by hand (-1..1, right over 0). */
  boost: boolean;
  urgent: boolean;
  roll: number;
  /** How fast the ship goes now (m/s), and this step's seconds. */
  cruise: number;
  dt: number;
  /** Whether these hands had the ship in the last step. */
  on: boolean;
  /** W or S held now: 1, -1, or 0 for neither. */
  gas: number;
}
export const newPilotHand = (): PilotHand => {
  const p = { hand: newShipHand(), way: { x: 0.5, y: 0.5, z: 0.5 }, speed: 0.5, boost: false, urgent: false, roll: 0.5, cruise: 0.5, dt: 0.5, on: false, gas: 0 };
  // (Born with fractions in them, so that writing one later makes nothing.)
  p.roll = 0;
  return p;
};

/** The part of a ship's controls a hand fills (`DriveInput`). */
export interface HandKeys {
  throttle: number;
  steer: number;
  boost: boolean;
  hand?: ShipHand;
  pull?: number;
  drift?: boolean;
  share?: number;
  tune?: ShipFlightTune;
}

const RAD = Math.PI / 180;
/** How fast any hand throws its mark over to miss something (degrees a second): the whole way in a tenth of a second, and never in one frame, which the stick would answer with a kick. */
const THROWN_DEG = 500;
/** The lever is let be within so much of where it is wanted, and a speed missed by a tenth of the top moves it a fifth: short, unhurried taps. */
const LEVER_NEAR = 0.06;
const LEVER_KEEN = 2;

/** The mark taken toward `way` by what the hand can do in this step, the short way round. */
function moveTo(p: PilotHand, skill: HandSkill): void {
  const m = p.hand.mark;
  const w = p.way;
  let c = m.x * w.x + m.y * w.y + m.z * w.z;
  if (c > 1) c = 1;
  else if (c < -1) c = -1;
  const step = (p.urgent ? THROWN_DEG : skill.speedDeg) * RAD * p.dt;
  if (Math.acos(c) <= step) {
    m.x = w.x;
    m.y = w.y;
    m.z = w.z;
    return;
  }
  // What of the wanted way lies across the mark; straight behind nothing does, and it goes round by the left.
  let x = w.x - m.x * c;
  let y = w.y - m.y * c;
  let z = w.z - m.z * c;
  let n = Math.sqrt(x * x + y * y + z * z);
  if (n < 1e-3) {
    const u = p.hand.flight.up;
    x = u.y * m.z - u.z * m.y;
    y = u.z * m.x - u.x * m.z;
    z = u.x * m.y - u.y * m.x;
    n = Math.sqrt(x * x + y * y + z * z);
    if (n < 1e-3) return;
  }
  const s = Math.sin(step) / n;
  const k = Math.cos(step);
  x = m.x * k + x * s;
  y = m.y * k + y * s;
  z = m.z * k + z * s;
  n = Math.sqrt(x * x + y * y + z * z);
  m.x = x / n;
  m.y = y / n;
  m.z = z / n;
}

/** W or S for the speed wanted: the lever goes to where the engines hold that speed, and past it while the ship is short of it (a turn bleeds it) or over it. */
function gasFor(p: PilotHand): number {
  if (p.boost) return 1;
  const top = p.hand.frame.top;
  // Not yet flown by this flight (slow, or only just taken over): the key alone, as the other flight reads it.
  if (!p.hand.on || top < 2) return p.cruise < p.speed - 1 ? 1 : 0;
  let want = p.speed / top + (LEVER_KEEN * (p.speed - p.cruise)) / top;
  if (want > 1) want = 1;
  else if (want < 0) want = 0;
  const off = want - p.hand.flight.lever;
  // Flat out, W stays down. A key once down is held until the lever is there.
  if (want === 1 && off < LEVER_NEAR) return p.gas > 0 ? 1 : 0;
  if (p.gas > 0 && off > 0) return 1;
  if (p.gas < 0 && off < 0) return -1;
  return off > LEVER_NEAR ? 1 : off < -LEVER_NEAR ? -1 : 0;
}

/** One step of a computer pilot's hands at a ship's attitude `q`: `p`'s wish turned into the mark and the keys of `d`, a ship's controls. */
export function pilotKeys(p: PilotHand, q: Q4, skill: HandSkill, d: HandKeys): void {
  const h = p.hand;
  if (!p.on) {
    p.on = true;
    p.gas = 0;
    markAtNose(h, q);
  }
  moveTo(p, skill);
  // It steers all the time it flies, so whatever roll it was left with goes at the next turn.
  h.push = 1;
  p.gas = gasFor(p);
  d.hand = h;
  d.tune = PILOT_FLIGHT;
  d.share = p.urgent ? 1 : skill.share;
  d.pull = 0;
  d.drift = false;
  d.steer = p.roll;
  d.boost = p.boost;
  d.throttle = p.gas;
}

/** The hands off the ship: whatever flies it next has its controls to itself. */
export function handsOff(p: PilotHand, d: HandKeys): void {
  p.on = false;
  d.hand = undefined;
}
