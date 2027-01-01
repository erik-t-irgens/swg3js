// What a slot holds, as a small shape of our own: one for every mark the slots can carry (`hudIcons.ts`).
//
// Each is a few plain outlines on a square about twenty across, its middle at nought and down the page as the screen has
// it. They are drawn three ways from the one table: cut from the light and given a thickness by the projector
// (`holoThings.ts`), laid flat where the projector is off, and laid flat and faint under one that is cooling down. They are
// original drawings and stand in for the game's real items (`HoloHud.slotModel` is where a real one goes).
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** Outlines as flat x, y pairs, to be filled. Where one stands inside another it is laid over it, never cut out of it. */
export type Sign = readonly (readonly number[])[];

const TAU = Math.PI * 2;
const disc = (x: number, y: number, r: number, n = 20): number[] => {
  const p: number[] = [];
  for (let i = 0; i < n; i++) p.push(x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r);
  return p;
};
/** A piece of a ring, from one angle to another (degrees, from the right and down the page). */
const band = (r0: number, r1: number, a0: number, a1: number, n = 12): number[] => {
  const p: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    p.push(Math.cos(a) * r1, Math.sin(a) * r1);
  }
  for (let i = n; i >= 0; i--) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    p.push(Math.cos(a) * r0, Math.sin(a) * r0);
  }
  return p;
};
const box = (x0: number, y0: number, x1: number, y1: number): number[] => [x0, y0, x1, y0, x1, y1, x0, y1];
/** A chevron across the whole width, pointing up (`s` 1) or down (-1). */
const up = (y: number, s: number): number[] => [-8, y + 5 * s, 0, y - 2 * s, 8, y + 5 * s, 8, y + s, 0, y - 6 * s, -8, y + s];
const along = (x: number): number[] => [x - 4, -8, x - 0.6, -8, x + 5, 0, x - 0.6, 8, x - 4, 8, x + 1.6, 0];
const wedges = (r0: number, r1: number, w: number, n: number): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push([c * r1, s * r1, c * r0 - s * w, s * r0 + c * w, c * r0 + s * w, s * r0 - c * w]);
  }
  return out;
};
const jagged = (r0: number, r1: number, n: number): number[] => {
  const p: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const r = i % 2 ? r0 : r1;
    p.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return p;
};
const KNUCKLES = [0, 1, 2, 3].map((i) => box(-8 + i * 4.1, -8 + (i === 0 || i === 3 ? 1.2 : 0), -4.5 + i * 4.1, 0.4));

const SIGNS: Readonly<Record<string, Sign>> = {
  'ic-force-jump': [[0, -10, 8, -1, 3, -1, 3, 5, -3, 5, -3, -1, -8, -1], box(-8, 7, 8, 10)],
  'ic-force-speed': [along(-6), along(0.4), along(6)],
  'ic-force-push': [up(-2, 1), up(6, 1)],
  'ic-force-pull': [up(2, -1), up(-6, -1)],
  'ic-force-lightning': [[3, -10, -6, 2, -1, 2, -4, 10, 6, -3, 1, -3]],
  'ic-force-drain': [[0, -9, 3.6, -2, 4.6, 2.4, 2.6, 6.4, 0, 7.6, -2.6, 6.4, -4.6, 2.4, -3.6, -2], [-10, -4, -6, 1.6, -10, 7, -8.2, 1.6], [10, -4, 6, 1.6, 10, 7, 8.2, 1.6]],
  'ic-force-grip': [disc(0, 0, 2.6), band(5.4, 8.6, -130, -50), band(5.4, 8.6, -10, 70), band(5.4, 8.6, 110, 190)],
  'ic-force-repulse': [disc(0, 0, 2.8), ...wedges(5.2, 10, 1.9, 8)],
  'ic-force-slow': [[-7, -10, 7, -10, 7, -8, 1.2, 0, 7, 8, 7, 10, -7, 10, -7, 8, -1.2, 0, -7, -8]],
  'ic-force-heal': [[-3, -9, 3, -9, 3, -3, 9, -3, 9, 3, 3, 3, 3, 9, -3, 9, -3, 3, -9, 3, -9, -3, -3, -3]],
  'ic-force-protect': [[-8, -8, 0, -10, 8, -8, 7, 3, 0, 10, -7, 3]],
  'ic-force-rage': [jagged(4.6, 10, 7)],
  'ic-fists': [...KNUCKLES, [-8, 1.4, 8, 1.4, 8, 5.6, 4.6, 9.4, -4.6, 9.4, -8, 5.6]],
  'ic-hand': [...KNUCKLES, [-8, 1.4, 8, 1.4, 8, 5.6, 4.6, 9.4, -4.6, 9.4, -8, 5.6]],
  'ic-music': [[1.6, -10, 4, -10, 8, -6.4, 8, -2.6, 4, -5.8, 4, 6, 1.6, 6], disc(-0.8, 6.2, 3.8)],
  'ic-grenade': [disc(0, 2, 7), box(-3, -10, 3, -6)],
  'ic-detonator': [band(0, 8, 196, 344), band(0, 8, 16, 164), box(-8.8, -1.1, 8.8, 1.1), box(-2, -10.4, 2, -8)],
  'ic-mine': [[-9, 4, -6, 8, 6, 8, 9, 4], [-6, 2.6, -3.6, -1.6, 3.6, -1.6, 6, 2.6], box(-0.9, -8, 0.9, -2.8), box(-5.8, -5, -4.4, 0.6), box(4.4, -5, 5.8, 0.6)],
  'ic-pack': [box(-9, -6, -4.6, 8), box(-3.4, -6, 3.4, 8), box(4.6, -6, 9, 8), box(-3.4, -10, 3.4, -7.4)],
  'ic-stim': [box(-4, -10, 4, -8), box(-1.1, -8, 1.1, -5), box(-3, -5, 3, 5), [-1.4, 5, 1.4, 5, 0.4, 10, -0.4, 10]],
  'ic-flame': [[0, -10, 6, -1, 5, 6, 0, 10, -5, 6, -6, 0, -2, 2]],
  'ic-net': [band(7.4, 9.4, 0, 360, 28), box(-0.8, -7.6, 0.8, 7.6), box(-7.6, -0.8, 7.6, 0.8), [-5.7, -4.6, -4.6, -5.7, 5.7, 4.6, 4.6, 5.7], [-5.7, 4.6, -4.6, 5.7, 5.7, -4.6, 4.6, -5.7]],
  'ic-scanner': [band(6.6, 9, -60, 60), band(6.6, 9, 120, 240), band(3.2, 5.2, -70, 70), band(3.2, 5.2, 110, 250), disc(0, 0, 1.8)],
  'ic-saber': [[8, -10, 10, -8, -3, 5, -5, 3], [-5, 3, -3, 5, -8, 10, -10, 8]],
  'ic-blaster': [[-10, -5, 9, -5, 9, -1.6, 0, -1.6, -1.4, 2, -3.4, 2, -5, 9, -9, 9, -7.4, 0, -10, -1.4], box(-2, -7.6, 3.4, -5.8)],
  'ic-grapple': [[-9, 6, -6, 9, 4, -1, 7, 2, 9, -9, -2, -7, 1, -4]],
  'ic-system': [band(6.4, 9, 0, 360, 6), disc(0, 0, 2.6, 6)],
};

/** Every outline run the same way round, or two that overlap would cut a hole in each other when they are filled as one. */
function wound(p: readonly number[]): readonly number[] {
  let area = 0;
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const k = ((i + 1) % n) * 2;
    area += p[i * 2] * p[k + 1] - p[k] * p[i * 2 + 1];
  }
  if (area >= 0) return p;
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

const ready = new Map<string, Sign>();

/** The shape for a slot's mark, kept once made. A mark with none of its own has the plain one, and never an empty place. */
export function signFor(id: string): Sign {
  let s = ready.get(id);
  if (!s) ready.set(id, (s = (SIGNS[id] ?? SIGNS['ic-system']).map(wound)));
  return s;
}

/** The marks that have a shape here, for the test that holds them to the slots' own table. */
export const SIGNED: readonly string[] = Object.keys(SIGNS);
