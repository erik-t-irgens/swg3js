// Row 23d: which world a landing goes to from a zone that is the space of several (SWG's Corellia with Talus, Naboo with Rori,
// or a zone of the owner's own paired with several of his worlds). The game had no choice before: a landing always went to the
// zone's own planet. Now it goes to the world whose body hangs nearest the ship's nose, among the worlds the zone hangs a body
// of; a world with no body in the zone (Talus, Rori, a world of his with no body named for it) is landed on only where none of
// the zone's worlds has one, as the first of them. How to choose is the owner's to change later.
//
// Pure: plain numbers, nothing allocated (the ship menu asks it each frame it is open), node runs it as it stands.

/** A direction: the body's, from the zone's middle, and the ship's nose, both unit and in the game's frame. */
export interface LandingDir {
  x: number;
  y: number;
  z: number;
}

/** Whether a body's name is a world's own: its id (`mustafar`, a body of his zone), or SWG's planet of it (`planet_corellia`). */
export function bodyNamesWorld(name: string, world: string): boolean {
  if (name === world) return true;
  return name.length === world.length + 7 && name.startsWith('planet_') && name.endsWith(world);
}

/**
 * The world a landing goes to: with one world (or none), that one (or null); with several, the one whose body hangs nearest
 * `nose` (the largest cosine), else, where none of them has a body in the zone, the first (the zone's own planet first).
 */
export function landingWorld<W extends { id: string }>(worlds: readonly W[], bodies: readonly { name: string; dir: LandingDir }[], nose: LandingDir): W | null {
  if (worlds.length <= 1) return worlds[0] ?? null;
  let best: W | null = null;
  let bestCos = -2;
  for (let i = 0; i < worlds.length; i++) {
    const w = worlds[i];
    for (let j = 0; j < bodies.length; j++) {
      const b = bodies[j];
      if (!bodyNamesWorld(b.name, w.id)) continue;
      const c = b.dir.x * nose.x + b.dir.y * nose.y + b.dir.z * nose.z;
      if (c > bestCos) {
        bestCos = c;
        best = w;
      }
    }
  }
  return best ?? worlds[0];
}
