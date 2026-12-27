// How a hull meets the world: the one switch between the old way and the new, how hard walls hold a hull, what a hit is and what
// it costs, and the numbers of a ship left standing.
//
// The old way: a hull is its model's triangles, and they meet everything but the ground. Where a big ship stands against a
// building, triangle meets triangle at every step for as long as it stands there.
//
// The new way: two shapes on one body. The **skin** is the same triangles, weighs nothing, and is what people, creatures, shots,
// blades, the camera and the grapple meet. The **outline** is a few simple parts (`solidParts` in hullShapes.ts), carries the
// weight, and is what walls and other hulls' outlines meet. A hull so big that smaller ships fly in its hollows has a **shell**
// besides, one closed surface close round all of it (`shellOf` in hullShapes.ts): those ships meet that and not its outline. And
// a hull nobody flies, standing where it was left, lets go of the walls (`Vehicle.still`): its outline then meets the outlines
// and the shells of hulls on the move and nothing else, until something strong moves it (`Vehicle.takeHold`).
//
// A hull that meets a wall at a slant slides along it, as a pod in a race does, and only one that goes nearly straight into it
// crashes (`strikeOf`). One rule for a ship, a speeder and a pod outside a race; a race keeps its own (`hitVerdictOf`).
//
// The numbers are live through `__debug.hullParts({ ... })`. The ones of feel are the owner's, and have sliders (`HULL_DIALS` in
// raceDials.ts); the rest are what the rule needs to be safe.
import { HIT_CRASH, HIT_SCRAPE } from './raceMath.ts';

export const HULL_RULE = {
  /**
   * True, the new way; false, the old. Read when a hull is made, so a change reaches a ship the next time it is stood and
   * both kinds may stand in one world.
   */
  parts: true,
  /**
   * How hard walls, stations and other hulls hold a hull that slides along them: the share of the speed it presses into them with
   * that comes off its speed along them. Nothing, as a race's walls (`RACE_TUNE.wallFriction`): any at all is what keeps a hull
   * between two walls when its pilot backs off. A wall gives a hull on its springs no more than its own, 0.6 to 0.9. Of feel.
   */
  wallHold: 0,
  /**
   * How straight a hit must be to be a crash (degrees off the wall: 90 is head on, and at 90 nothing is one). Under it the hull
   * scrapes and slides on. A racing pod's hits at full speed change from one to the other at about 35. Of feel.
   */
  crashAngle: 35,
  /** Hull a scrape takes for each metre a second that went into the wall past the least that counts, once each time it touches. The race's (`scrapeHull`). Of feel. */
  scrapeHull: 0.3,
  /** Hull a crash takes for each metre a second lost past the same; a fall onto the ground and a hard landing cost the same. Of feel. */
  crashHull: 4,
  /**
   * How fast (m/s) a hull that walls hold is let out, back along the way it came, while its pilot asks it away from them; at nought
   * it is not. Three is a person at a jog and slower than anything here drives, so it is seen to be eased out and not thrown. Of feel.
   */
  outSpeed: 3,
  /** How long (s) it must have got nowhere first: longer than any hull takes to go half a metre by itself. */
  outAfter: 1,
  /** A hull nobody flies lets go of the walls once it has kept its place this long (s): time for its springs to settle. */
  stillAfter: 1,
  /**
   * How far (m) a hull may stir, at its middle or its ends, and still count as keeping its place. It is also the most it can ever
   * move with no wall to stop it, so it is less than anybody would see.
   */
  stillRoom: 0.05,
  /**
   * A hull nobody flies that walls have touched and kept from settling for this long (s) is stood still where it is. One called
   * up among walls is pushed about by them, and may be out in ten seconds or never, and pays for them at every step till then.
   * Shorter, more ships stay standing part in a wall; longer, that cost goes on longer.
   */
  wedgedAfter: 5,
  /** How far ahead (s) a moving hull wakes a still one on its way, so the still one has its walls back before it is struck. */
  wakeAhead: 0.15,
  /**
   * How hard a ship on its landing gear drags as it is shoved along the ground (m/s taken off a second). Six takes a ship shoved
   * at 10 m/s to a stop in about its own length (8 m). Of feel.
   */
  skidDrag: 6,
  /** Under this speed (m/s) a shoved ship is down again. Of feel. */
  skidEnd: 0.5,
  /**
   * How high (m) the feet of whoever wears a jetpack hang over the ground at rest. A step and a kerb go by under a quarter of a
   * metre, and it still reads as somebody just off the ground. Of feel.
   */
  packFeet: 0.25,
};

/**
 * What a hit was: a crash where the hull went straighter into what it met than `HULL_RULE.crashAngle`, else a scrape. `came` is
 * how fast the two came together (m/s) and `into` how much of that went straight into the other.
 */
export function strikeOf(into: number, came: number): number {
  return into > came * Math.sin((Math.min(90, HULL_RULE.crashAngle) * Math.PI) / 180) ? HIT_CRASH : HIT_SCRAPE;
}

/** Set some of the rule, from the console or a slider; words for anything refused. */
export function tuneHull(patch: Partial<Record<keyof typeof HULL_RULE, unknown>>): string[] {
  const words: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'parts') {
      if (typeof value === 'boolean') HULL_RULE.parts = value;
      else words.push('parts takes true or false');
    } else if (!Object.hasOwn(HULL_RULE, key)) words.push(`no number called ${key}`);
    else if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) words.push(`${key} takes a number from nought up`);
    else HULL_RULE[key as Exclude<keyof typeof HULL_RULE, 'parts'>] = value;
  }
  return words;
}
