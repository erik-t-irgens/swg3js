// The plate of light the land round you is drawn on, and where it stands.
//
// On foot it stands at the lower left; at any controls it lies down in the middle, in front of you, and it goes from the one
// to the other as you change seats. What you are made of runs round its rim, the same things in the same places on foot and
// aboard. A player chooses between three ways of holding it on foot (`HOLO_LOOKS`): round, which lies down into an oval as
// you board; the oval everywhere; and the compass, a low wide view with the horizon at its far edge.
//
// Everything on the plate is placed through one pinhole view of a disc of radius 1: right, up and away from you, in its own
// lengths. Distances on the screen are CSS pixels; `u` is one unit of the display (a pixel at 1280 by 760, `HoloHud.begin`).
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** The three maps a player may choose, in the order the page lists them. `classic` beside them is the display before this one. */
export const HOLO_LOOKS = ['round', 'oval', 'compass'] as const;
export type HoloLook = (typeof HOLO_LOOKS)[number];

/** What you sit in: on foot, a ship in the air or in space, or something that rides the ground. */
export const SEAT_FOOT = 0;
export const SEAT_SHIP = 1;
export const SEAT_RIDE = 2;

/** The six gauges. `life` is what kills you when it is gone, on foot and aboard, so it is always the one nearest you. */
export const G_LIFE = 0;
export const G_SPEND = 1;
export const G_WIND = 2;
export const G_FORE = 3;
export const G_AFT = 4;
export const G_HEAT = 5;
export const GAUGES = 6;

/** Seconds for the plate to go from one seat's place to another's. By eye. */
export const SEAT_SECONDS = 1.15;

const D2R = Math.PI / 180;

/**
 * One way of holding the plate. `tip` is how far above flat you look at it from (degrees), `away` how many of its own
 * half-widths off you stand, `r` its half-width in units, `off` how far back from its middle you are on it; `near` and `far`
 * how strong the land is at your feet and at the far side. `left` stands `x` units from the left edge, otherwise `x` units
 * right of the middle; `y` is units up from the foot of the screen.
 */
interface Pose {
  tip: number;
  away: number;
  r: number;
  off: number;
  near: number;
  far: number;
  left: boolean;
  x: number;
  y: number;
}

/** Where a gauge lies: clockwise from straight ahead, from and to (degrees), how far out, and how thick in units. */
export type Arc = readonly [number, number, number, number];
type Arcs = Readonly<Partial<Record<number, Arc>>>;

interface Plan {
  foot: Pose;
  craft: Pose;
  /** Where the things you carry begin, in units right of the plate's middle. */
  side: number;
  footArcs: Arcs;
  /** On foot with no Force: the life gauge takes the room the Force's would. */
  footAll?: Arc;
  shipArcs: Arcs;
  rideArcs: Arcs;
}

const LAID: Arcs = { [G_LIFE]: [247, 113, 1.085, 4.2], [G_SPEND]: [262, 326, 1.085, 3.4], [G_WIND]: [98, 34, 1.085, 3.4] };
const LAID_SHIP: Arcs = { ...LAID, [G_FORE]: [-27, 27, 1.1, 3.2], [G_AFT]: [229, 131, 1.19, 2.6] };
const LAID_RIDE: Arcs = { ...LAID, [G_HEAT]: [229, 131, 1.19, 2.4] };
const LOW: Arcs = { [G_LIFE]: [247, 113, 1.09, 4.2], [G_SPEND]: [262, 322, 1.075, 3.2], [G_WIND]: [98, 38, 1.075, 3.2] };
const CRAFT: Pose = { tip: 18.5, away: 4.2, r: 106, off: 0.34, near: 0.28, far: 0.9, left: false, x: 0, y: 73 };

/** The three plans, by look. Every number here was settled by eye with the owner on the study page. */
export const PLANS: Readonly<Record<HoloLook, Plan>> = {
  round: {
    foot: { tip: 89.5, away: 4.8, r: 62, off: 0, near: 0.3, far: 0.95, left: true, x: 100, y: 100 },
    craft: CRAFT,
    side: 104,
    footArcs: { [G_LIFE]: [250, 110, 1.1, 4.6], [G_SPEND]: [260, 342, 1.1, 4.2], [G_WIND]: [100, 18, 1.1, 3.2] },
    footAll: [342, 110, 1.1, 4.6],
    shipArcs: LAID_SHIP,
    rideArcs: LAID_RIDE,
  },
  oval: {
    foot: { tip: 24, away: 4.2, r: 92, off: 0, near: 0.28, far: 0.9, left: true, x: 130, y: 72 },
    craft: CRAFT,
    side: 142,
    footArcs: LAID,
    shipArcs: LAID_SHIP,
    rideArcs: LAID_RIDE,
  },
  compass: {
    foot: { tip: 11.5, away: 4.6, r: 128, off: 0, near: 0.2, far: 0.8, left: true, x: 172, y: 58 },
    craft: { tip: 11.5, away: 4.6, r: 168, off: 0.2, near: 0.2, far: 0.8, left: false, x: 0, y: 64 },
    side: 184,
    footArcs: LOW,
    shipArcs: { ...LOW, [G_FORE]: [-27, 27, 1.08, 3], [G_AFT]: [229, 131, 1.22, 2.5] },
    rideArcs: { ...LOW, [G_HEAT]: [229, 131, 1.22, 2.4] },
  },
};

/** A word nobody offers (an old or hand-edited store) is the round one. */
export function holoLook(word: string): HoloLook {
  for (let i = 0; i < HOLO_LOOKS.length; i++) if (HOLO_LOOKS[i] === word) return HOLO_LOOKS[i];
  return 'round';
}

/** Where a gauge lies for a seat, or null when that seat has none of it. `forced` is whether there is a Force to show. */
export function arcOf(look: HoloLook, seat: number, gauge: number, forced: boolean): Arc | null {
  const p = PLANS[look];
  if (seat === SEAT_FOOT) {
    if (gauge === G_SPEND && !forced) return null;
    if (gauge === G_LIFE && !forced && p.footAll) return p.footAll;
    return p.footArcs[gauge] ?? null;
  }
  return (seat === SEAT_SHIP ? p.shipArcs : p.rideArcs)[gauge] ?? null;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class Plate {
  /** Its middle on the screen, in CSS pixels, and its half-width in units. */
  cx = 0;
  cy = 0;
  r = 60;
  /** How far it has gone toward the craft's place: 0 on foot, 1 at the controls. */
  go = 0;
  tip = 90;
  sin = 1;
  cos = 0;
  away = 5;
  off = 0;
  near = 0.3;
  far = 0.9;
  /** Pixels a length of the plate makes at one length off. */
  k = 1;
  /** What `over` and `orbit` answer: the point on the screen, and how near it is (1 at the plate's middle). */
  x = 0;
  y = 0;
  n = 1;

  /** Where the plate is now: `craft` runs 0 to 1 as you take the controls, and it waits a little before it sets off. */
  stand(look: HoloLook, craft: number, w: number, h: number, u: number): void {
    this.right = craft;
    this.up = u;
    this.standing(look, w, h);
  }
  /** The same with `craft` and `u` written by `ring`, for a window of whole pixels. */
  standing(look: HoloLook, w: number, h: number): void {
    const craft = this.right;
    const u = this.up;
    const a = PLANS[look].foot;
    const b = PLANS[look].craft;
    let q = (craft - 0.22) / 0.78;
    q = q < 0 ? 0 : q > 1 ? 1 : q;
    const k = q * q * (3 - 2 * q);
    this.go = k;
    this.tip = mix(a.tip, b.tip, k);
    this.sin = Math.sin(this.tip * D2R);
    this.cos = Math.cos(this.tip * D2R);
    this.away = mix(a.away, b.away, k);
    this.r = mix(a.r, b.r, k);
    this.off = mix(a.off, b.off, k);
    this.near = mix(a.near, b.near, k);
    this.far = mix(a.far, b.far, k);
    this.cx = mix(a.left ? a.x * u : w / 2 + a.x * u, b.left ? b.x * u : w / 2 + b.x * u, k);
    this.cy = mix(h - a.y * u, h - b.y * u, k);
    this.k = this.r * u * this.away;
  }

  /** Whether it has arrived: nothing small is written on it while it is on its way. */
  get still(): boolean {
    return this.go < 0.03 || this.go > 0.97;
  }

  /** Whether it is being looked at from above, as the round one is on foot. */
  get flat(): boolean {
    return this.tip > 62;
  }

  /** Which point is asked for next: right, up and away from you, the plate being 1 across its half. Written and not handed over, as the shapes are (`Pen`). */
  to(right: number, up: number, ahead: number): this {
    this.right = right;
    this.up = up;
    this.ahead = ahead;
    return this;
  }
  /** Or a point on a circle round it: so many degrees clockwise from straight ahead, and how far out. */
  ring(deg: number, r: number): this {
    this.right = deg;
    this.up = r;
    return this;
  }
  private right = 0.5;
  private up = 0.5;
  private ahead = 0.5;

  /** Where the point `to` asked for is on the screen: answers in `x`, `y` and `n`. */
  over(): void {
    const { right, up, ahead } = this;
    const n = this.away - (up * this.sin - ahead * this.cos);
    this.x = this.cx + (this.k * right) / n;
    this.y = this.cy - (this.k * (up * this.cos + ahead * this.sin)) / n;
    this.n = this.away / n;
  }

  /** And the one `ring` asked for. */
  orbit(): void {
    const a = this.right * D2R;
    const r = this.up;
    this.right = Math.sin(a) * r;
    this.up = 0;
    this.ahead = Math.cos(a) * r;
    this.over();
  }
}

/** How far you have gone over from your feet (0) to the controls (1), and what of each is up on the way. Numbers in its own fields: nothing is handed over or back. */
export class Seats {
  craft = 0.5;
  /** The frame's own seconds, written before a step. */
  dt = 0.5;
  /** How much of the foot's own things is up, and of the craft's: the one goes down before the other comes. Quick at first and slow to its end. */
  foot = 0.5;
  aboard = 0.5;

  /** A frame of it, toward your feet (0) or the controls (1). */
  step(to: number): void {
    const d = this.dt / SEAT_SECONDS;
    const q = this.craft;
    this.craft = to > q ? Math.min(to, q + d) : Math.max(to, q - d);
    const f = 1 - Math.max(0, Math.min(1, 1 - this.craft * 2.6));
    this.foot = 1 - f * f * f;
    const a = 1 - Math.max(0, Math.min(1, this.craft * 2.4 - 1.4));
    this.aboard = 1 - a * a * a;
  }
}
