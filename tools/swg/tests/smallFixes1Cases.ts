// Small fixes 1's cases, shared by `smallFixes1.test.ts` and by the record taken from the code before the change: the same
// inputs handed to whichever module's own functions are given (today's or the change's), their numbers answered in one list, so
// the test can hold the change's off values to a hash of the code before it (CLAUDE.md: "a comparison with the code before a
// change loads that code out of git or holds to a hash recorded from it"). Not a test itself.
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The numbers' hash: SHA-256 of their doubles' bytes, in hex. */
export async function numbersHash(nums: readonly number[]): Promise<string> {
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(Buffer.from(Float64Array.from(nums).buffer)).digest('hex');
}

/**
 * A source file's code alone: line and block comments outside strings taken out, trailing space trimmed, blank lines dropped,
 * line ends made LF. Two versions whose code is the same give the same text, whatever their comments say.
 */
export function codeOf(text: string): string {
  const t = text.replace(/\r\n/g, '\n');
  let o = '';
  let i = 0;
  let q: string | null = null;
  while (i < t.length) {
    const c = t[i];
    const n = t[i + 1];
    if (q) {
      o += c;
      if (c === '\\') {
        o += n ?? '';
        i += 2;
        continue;
      }
      if (c === q) q = null;
      i++;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      q = c;
      o += c;
      i++;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < t.length && t[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < t.length && !(t[i] === '*' && t[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    o += c;
    i++;
  }
  return o
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim())
    .join('\n');
}

/** A text's hash: SHA-256 of its UTF-8, in hex. */
export async function textHash(text: string): Promise<string> {
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * The flare's sources from the air over a day and a night on three worlds' discs: every number of both slots (`dir`, `color`,
 * `alpha`, `discRadius`, `glowRadius`, `weight`, `skyDistance`) and the seen gate's, frame by frame. The worlds have no applied
 * star system (`nightSizeDeg` 0), so the night's slot is SWG's moon; the night's share is written all the same, which must not
 * be read there.
 */
export function flareNumbers(m: { airFlareLights: Any; airFlareDiscs: Any; AIR_FLARE_IN: Any; FLARE_SEEN: Any; makeAirFrame: Any }, THREE: Any): number[] {
  const out = [0, 1].map(() => ({ dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(1, 1, 1), alpha: 0, discRadius: 0, glowRadius: 0, weight: 0, star: false, skyDistance: Infinity }));
  const discs = [
    m.airFlareDiscs('tatooine', { size: 0.6, glowSize: 1.2 }, { size: 0.4, glowSize: 0 }),
    m.airFlareDiscs('naboo', null, { size: 0.7, glowSize: 1.5 }),
    m.airFlareDiscs('yavin4', { size: 0.5, glowSize: 1 }, { size: 0.45, glowSize: 0.9 }),
  ];
  const f = m.makeAirFrame();
  const nums: number[] = [];
  for (const d of discs) {
    for (let k = 0; k < 24; k++) {
      const a = k * 0.27;
      const c = Math.cos(a);
      const s = Math.sin(a);
      f.sunDir.set(s, c * 0.9238795325112867, -c * 0.3826834323650898);
      f.moonDir.set(-s, -c * 0.9238795325112867, c * 0.3826834323650898);
      f.sun2Dir.set(s, c * 0.9238795325112867 - 0.02, -c * 0.3826834323650898);
      f.sun2 = k % 3 !== 0;
      const night = f.sunDir.y < 0;
      f.lightDir.copy(night ? f.moonDir : f.sunDir);
      f.sunHere.setRGB(1.5 + 0.2 * s, 1.4, 1.2 - 0.1 * c);
      f.sun2Here.setRGB(0.5, 0.45, 0.3 + 0.01 * k);
      f.moonHere.setRGB(2e-6 * (1 + 0.1 * k), 2.1e-6, 2.3e-6);
      f.nightShare = 0.25 + 0.03 * k;
      f.nightSizeDeg = 0;
      m.AIR_FLARE_IN.skyDistance = 3500 + k;
      m.AIR_FLARE_IN.nightSuns = k % 5 !== 0;
      nums.push(m.airFlareLights(out, f, d));
      for (let i = 0; i < 2; i++) {
        const o = out[i];
        nums.push(o.dir.x, o.dir.y, o.dir.z, o.color.r, o.color.g, o.color.b, o.alpha, o.discRadius, o.glowRadius, o.weight, o.skyDistance, m.FLARE_SEEN.radiance[i]);
      }
    }
  }
  m.AIR_FLARE_IN.nightSuns = true;
  return nums;
}

/** Tatooine's three towns of the night's own allocation proof, in `pois.json`'s raw frame, and the layout's centre. */
export const DOME_TOWNS = [
  { name: 'Mos Eisley', x: 3460, z: -4768, r: 456, kind: 'city' },
  { name: 'Bestine', x: -1218, z: -3688, r: 336, kind: 'city' },
  { name: 'Anchorhead', x: 102, z: -5360, r: 125, kind: 'city' },
];
export const DOME_CENTRE = { x: -1376, z: -3576 };
/** Mos Eisley's middle in the game's frame (`waypoints.ts`' `rawToGameX`: −(x − centre); `rawToGameZ`: z − centre). */
export const MOS_EISLEY = { x: -(3460 - -1376), z: -4768 - -3576 };

/** The directions the glow is read toward: round the horizon at eight heights, the zenith among them. */
function domeDirections(): number[][] {
  const dirs: number[][] = [];
  for (const el of [-0.05, 0.01, 0.05, 0.12, 0.3, 0.6, 1.0, Math.PI / 2]) {
    for (let az = 0; az < 16; az++) {
      const t = (az / 16) * Math.PI * 2;
      dirs.push([Math.cos(el) * Math.cos(t), Math.sin(el), Math.cos(el) * Math.sin(t)]);
    }
  }
  return dirs;
}

/**
 * The towns' glow from places in and round Mos Eisley and far off: every number of the card's town records (`out`) and the glow
 * toward every direction of `domeDirections` from each kept town. `shaped`, the change's: the glow read with the town's dome
 * (`glowToward`'s sixth argument) as well, which at the dials' starts must be the same numbers.
 */
export function domeNumbers(m: { CityGlow: Any; glowToward: Any }, shaped: boolean): number[] {
  const g = new m.CityGlow();
  g.setRows(DOME_TOWNS, DOME_CENTRE);
  const dirs = domeDirections();
  const nums: number[] = [];
  // Mos Eisley's middle in the game's frame (`rawToGameX/Z`: x turned, both about the centre); the places walk out from there.
  const at = { camX: 0, camZ: 0 };
  for (const [dx, dz] of [
    [0, 0],
    [300, 0],
    [500, 0],
    [2000, 0],
    [0, 2000],
    [10000, 0],
    [-25000, 9000],
  ]) {
    at.camX = MOS_EISLEY.x + dx;
    at.camZ = MOS_EISLEY.z + dz;
    g.frame(at);
    for (let i = 0; i < g.out.length; i++) nums.push(g.out[i]);
    for (let t = 0; t < g.count; t++) for (const d of dirs) nums.push(shaped ? m.glowToward(g.out, t * 4, d[0], d[1], d[2], g.shape) : m.glowToward(g.out, t * 4, d[0], d[1], d[2]));
  }
  return nums;
}
