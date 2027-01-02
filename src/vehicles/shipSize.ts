// Which ships count as big: a big one is heavy, slow to turn and stands up to a fight as a freighter does, any other flies and
// fights as a fighter. It goes by how long the ship is, which two things make the wrong answer to, and both are settled here so
// that the handling (`specFor`), the fight (`ShipContacts.inputFor`) and the lean (`Vehicle.flyByHand`) never answer apart.
//
// Pure: no three, no DOM.

/** Longer than this (m) a ship is a big one. */
export const BIG_SHIP = 18;

/** What tells how a ship is flown: its cockpit, and the rooms in its hull. */
export interface FlownFrom {
  readonly cockpit?: unknown;
  readonly cells?: readonly { readonly index: number }[];
}

/** Whether a ship is flown from a seat in a cockpit, and not from a bridge with rooms behind it. */
export const flownFromSeat = (def: FlownFrom): boolean => !!def.cockpit && !(def.cells ?? []).some((c) => c.index > 0);

/**
 * Whether a ship is a big one. `bare` is its length without its boosters: they hang on behind, a long one two metres further than
 * a short one, and with them counted a Black Sun light fighter was a freighter or a fighter by the booster it happened to get.
 * `fighter`: it counts as a fighter however long it is, which a ship flown from a seat does in the new flight.
 */
export const isBigShip = (bare: number, fighter: boolean): boolean => bare > BIG_SHIP && !fighter;
