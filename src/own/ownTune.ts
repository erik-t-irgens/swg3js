// The numbers of keeping rides and ships: the key's hold, where and how long a repair takes, what a wreck can still do, what is
// left of a ship that was blown up and how its droid mends it. All ours, and how they feel is the player's to say, so each is a dial
// (`ownDials.ts`), set through `tuneKept` as `__debug.kept({ tune })` sets it.
//
// Pure. Rule for this folder (node runs it with type stripping): every value import with its `.ts`, no parameter properties.

export const KEPT_TUNE = {
  /** Seconds the datapad's key is held before the ring of six comes up: short enough to be one movement, long enough that a tap is never one. */
  hold: 0.19,
  /** Seconds a garage takes over a whole wreck; less for less. */
  garageSeconds: 6,
  /** Credits a garage asks for a whole wreck; less for less. Nought until credits can be earned. */
  garagePrice: 0,
  /** Seconds a starport takes over each broken part of a ship, and credits for it. */
  partSeconds: 3,
  partPrice: 0,
  /** How near a garage one has to stand, and how near a starport, which is a far bigger house (m, from its middle). */
  garageReach: 35,
  portReach: 110,
  /** A starport mends rides too where no garage stands within this of it (m). */
  garageNear: 1000,
  /** A wreck may be got going once where it is: whether, how long that takes (s), the share of its speed it goes at and how whole it is then (0 to 100). */
  field: true,
  fieldSeconds: 8,
  limpSpeed: 0.5,
  limpHp: 30,
  /** What a ship that was blown up comes back with: the share of its hull, and the fewest of its parts that are broken. */
  shipHull: 0.35,
  shipBroken: 3,
  /** Seconds a ship's droid takes over one broken part, and the share of the part it gets back. The rest is a starport's work. */
  droidSeconds: 60,
  droidShare: 0.5,
  /** Seconds after the last hit before a droid starts. */
  droidQuiet: 10,
  /** Adrift in space with no ship of one's own about, seconds until one comes. */
  spaceSeconds: 4,
  /** A ride left standing is stood there again once one is this near (m). */
  standReach: 120,
  /** Seconds between two writes of what a hurt ride is like while it is out. */
  noteSeconds: 30,
};

export type KeptTune = typeof KEPT_TUNE;

/** What each number may be: nothing below the first or above the second. */
const RANGE: { [K in keyof KeptTune]: KeptTune[K] extends number ? readonly [number, number] : null } = {
  hold: [0.05, 1],
  garageSeconds: [0, 120],
  garagePrice: [0, 1e6],
  partSeconds: [0, 120],
  partPrice: [0, 1e6],
  garageReach: [5, 500],
  portReach: [10, 1000],
  garageNear: [0, 20000],
  field: null,
  fieldSeconds: [0, 120],
  limpSpeed: [0.05, 1],
  limpHp: [1, 100],
  shipHull: [0.01, 1],
  shipBroken: [0, 20],
  droidSeconds: [1, 3600],
  droidShare: [0.05, 1],
  droidQuiet: [0, 600],
  spaceSeconds: [0, 120],
  standReach: [10, 500],
  noteSeconds: [1, 600],
};

/** Move any of them; answers what could not be done as asked. `field` takes the menu's 'on' and 'off' too. */
export function tuneKept(o: { [K in keyof KeptTune]?: KeptTune[K] | string }): string[] {
  const said: string[] = [];
  const t = KEPT_TUNE as unknown as Record<string, number | boolean>;
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(KEPT_TUNE, k)) {
      said.push(`no such number: ${k}`);
      continue;
    }
    const r = RANGE[k as keyof KeptTune] as readonly [number, number] | null;
    if (!r) {
      if (v === true || v === 'on') t[k] = true;
      else if (v === false || v === 'off') t[k] = false;
      else said.push(`${k} is on or off`);
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) {
      said.push(`${k} is a number`);
      continue;
    }
    t[k] = Math.min(r[1], Math.max(r[0], n));
    if (t[k] !== n) said.push(`${k} held at ${t[k]}`);
  }
  return said;
}
