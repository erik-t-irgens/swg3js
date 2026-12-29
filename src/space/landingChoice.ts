// Row 23d: which world a landing goes to from a zone that is the space of several (SWG's Corellia with Talus, Naboo with Rori,
// or a zone of the owner's own paired with several of his worlds). The game had no choice before: a landing always went to the
// zone's own planet. Now it goes to the world whose body hangs nearest the ship's nose, among the worlds the zone hangs a body
// of; a world with no body in the zone (Talus, Rori, a world of his with no body named for it) is landed on only where none of
// the zone's worlds has one, as the first of them. How to choose is the owner's to change later.
//
// The nose chooses among the worlds the zone hangs a body of; the menu's landing list (`landingRows`) adds the places of every
// world the nose can never pick, so no world a zone is the space of is a way up with no way back (the fix pass: Talus and Rori).
//
// Pure: plain numbers, node runs it as it stands. `landingWorld` allocates nothing; `landingRows` makes the menu's rows (it is
// asked twice a second while the menu is open, beside the rest of the menu's status); `homeBodyOf` runs as a zone is hung.

/** A direction: the body's, from the zone's middle, and the ship's nose, both unit and in the game's frame. */
export interface LandingDir {
  x: number;
  y: number;
  z: number;
}

/** One row of the ship menu's landing list: the world it lands on, and its place's index in that world's list (-1: its own arrival). */
export interface LandingRow {
  world: string;
  at: number;
}

/**
 * The ship menu's landing list (the fix pass of row 23d): the places of the world a landing goes to now (`target`, as the list
 * always was), then every other world the zone is the space of that the nose can never pick because the zone hangs no body of
 * it (`hangs` false: SWG's Talus in Corellia's zone and Rori in Naboo's, a world of his with no body named for it), its places,
 * or with none its own arrival. So each world a zone is the space of can be landed on from it, as SWG's stations landed ships
 * on Talus and Rori, where the nose alone made the way up from them one way. With such a world and no places of the target's
 * own, the target's own arrival comes first, so the list's first row is where Land went before. `out` is filled and returned.
 */
export function landingRows(target: string | null, worlds: readonly { id: string }[], hangs: (world: string) => boolean, placesOf: (world: string) => number, out: LandingRow[] = []): LandingRow[] {
  out.length = 0;
  if (!target) return out;
  const own = placesOf(target);
  for (let i = 0; i < own; i++) out.push({ world: target, at: i });
  for (let k = 0; k < worlds.length; k++) {
    const w = worlds[k].id;
    if (w === target || hangs(w)) continue;
    if (!out.length) out.push({ world: target, at: -1 });
    const n = placesOf(w);
    if (!n) out.push({ world: w, at: -1 });
    for (let i = 0; i < n; i++) out.push({ world: w, at: i });
  }
  return out;
}

/** Whether a body's name is a world's own: its id (`mustafar`, a body of his zone), or SWG's planet of it (`planet_corellia`). */
export function bodyNamesWorld(name: string, world: string): boolean {
  if (name === world) return true;
  return name.length === world.length + 7 && name.startsWith('planet_') && name.endsWith(world);
}

/**
 * The body of the world a zone hangs over, among those it hangs, or null: of `worlds` (SWG's own of the zone first, then every other
 * it is the space of) the first with a body here. What a station of the zone is lit from below by, in the game and in the viewer.
 */
export function homeBodyOf<B extends { name: string }>(bodies: readonly B[], worlds: readonly string[]): B | null {
  for (const w of worlds) {
    const b = bodies.find((x) => bodyNamesWorld(x.name, w));
    if (b) return b;
  }
  return null;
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
