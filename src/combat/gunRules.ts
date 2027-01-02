// The new gun rules (`GUN_RULES.on`): eleven kinds of blaster that each fire their own way, where the game's own table
// (`guns.ts`) has most of a rack sharing three. What is new over a `FireMode` is how it feels to shoot: a gun strays wider
// with every shot and settles again, kicks the view, heats up and has to cool or be reloaded, hits a head harder, and does
// less past the range it is made for. Flame throwers, bowcasters, sonic, acid and the other odd guns keep the game's rules.
//
// With the switch off nothing here is asked anything and every gun is as it was, its shot and its sounds with it
// (`setGunRules`). Only the rules are here: what a gun looks and moves like is still the rack's own, and each kind here names
// the `GunType` it is nearest (`profile.type`), which is what its marks and the player's progress go by.
//
// Pure: no three, no rapier, no DOM, so node runs it (`tools/swg/tests/gunRules.test.ts`). `bountyHunter.ts` does the
// shooting, `hud.ts` draws what `GunSight` says.
import type { WeaponClass, WeaponDef } from '../player/weapons';
import { ENGINE_UNIT, GUN_NAMES, gunTypeFor, type FireMode, type GunProfile, type GunType } from './guns.ts';
import { putShots } from './gunShots.ts';

export const GUN_RULES = {
  /** The one switch, thrown by `setGunRules` alone. */
  on: false,
  /** Fighters and people stood while it is on carry the new guns as well. What a hit of theirs costs is held to `npcMost`. */
  npcs: true,
  npcMost: 40,
  /** Over every gun at once: the kick, the heat a shot makes, what a head adds, and how much a shot loses with distance (0 none). */
  kick: 1,
  heat: 1,
  head: 1,
  fade: 1,
  /** Raised by any change, so a kept copy of a gun is made again. */
  gen: 0,
};

/** The switch thrown: with it go how a gun's name is read and whether a copy of another gun fires and sounds as that one does. */
export function setGunRules(on: boolean): void {
  GUN_RULES.on = on;
  GUN_NAMES.words = on;
  putShots(on);
  GUN_RULES.gen++;
}

/** What a trigger has over its `FireMode`. Angles in degrees, distances in metres, times in seconds; heat runs 0 to 1. */
export interface Feel {
  /** Held down, it goes on firing at its full rate (else at two thirds of it, and as fast as it is clicked). */
  auto: boolean;
  /** A head is hit this many times as hard. */
  head: number;
  /** What each shot adds to the stray, the most it adds up to, and how much of it goes a second. */
  bloom: number;
  bloomMost: number;
  settle: number;
  kick: number;
  /** What a shot heats it. */
  heat: number;
  /** Whole damage as far as `near`, down to `least` of it at `far`. */
  near: number;
  far: number;
  least: number;
  /** A burst: so many shots a pull, `gap` apart. */
  burst?: number;
  gap?: number;
  /** One that works up: from `from` shots a second to its own rate over `spin` seconds, its stray down to `calm` of itself. */
  from?: number;
  spin?: number;
  calm?: number;
  /** It throws whoever fires it back (m/s). */
  shove?: number;
  /** A solid slug: a blade cannot send it back, only melt some of it. */
  solid?: boolean;
  /** The rocket goes where the view points, all the way. */
  guided?: boolean;
  /** Droids are hurt this many times as much, and it jumps to another within `jump` metres. */
  droid?: number;
  jump?: number;
}

/** What a gun is looked through when it is aimed: nothing, a dot in a ring, or a scope put to the eye (a rifle's, a long one's, a disruptor's). */
export type ScopeKind = 'none' | 'dot' | 'rifle' | 'long' | 'disruptor';
/** Which of the display's sights a gun wears: how it is held says nothing of how it fires. */
export type SightLook = 'pistol' | 'carbine' | 'rifle' | 'scatter' | 'heavy';

export interface NewGun {
  id: string;
  name: string;
  /** How much closer it sees when aimed: the first of `zooms`, which the wheel steps through at a scope. */
  zoom: number;
  zooms: readonly number[];
  scope: ScopeKind;
  look: SightLook;
  /** Heat lost a second, how long after a shot it starts to, and how long a whole cooling takes when it overheats. */
  cool: number;
  coolWait: number;
  vent: number;
  /** One that is loaded instead: how many shots, and how long loading takes. */
  rounds: number;
  reload: number;
  profile: GunProfile;
  primary: Feel;
  alt: Feel | null;
}

/** Metres a second into the units a `FireMode` has, past the multiplier every ground gun's bolt gets (`GUN_SPEED`, 2.5 as it stands). */
const MPS = 1 / (ENGINE_UNIT * 2.5);

type Trigger = Partial<FireMode> & Partial<Feel> & { damage: number; rate: number; mps: number; hip: number; aimed: number };
const FEEL: Feel = { auto: false, head: 2, bloom: 0, bloomMost: 3, settle: 5, kick: 1, heat: 0.05, near: 30, far: 60, least: 0.5 };
const FEEL_KEYS: readonly (keyof Feel)[] = ['auto', 'head', 'bloom', 'bloomMost', 'settle', 'kick', 'heat', 'near', 'far', 'least', 'burst', 'gap', 'from', 'spin', 'calm', 'shove', 'solid', 'guided', 'droid', 'jump'];

/**
 * Every `Feel` has the same names in the same order, whatever a trigger leaves out, and its numbers begin as fractions: read off one
 * shape, a number of any gun's is read as it lies, where a few shapes that hold it differently have it made anew at every read.
 */
const SHAPE = { auto: false, head: 0.5, bloom: 0.5, bloomMost: 0.5, settle: 0.5, kick: 0.5, heat: 0.5, near: 0.5, far: 0.5, least: 0.5, burst: undefined, gap: undefined, from: undefined, spin: undefined, calm: undefined, shove: undefined, solid: undefined, guided: undefined, droid: undefined, jump: undefined };

function split(t: Trigger): { mode: FireMode; feel: Feel } {
  const { rate, mps, hip, aimed, ...rest } = t;
  const mode = { kind: 'shot', push: 2.5, size: 1, color: 0xff3a2a, ownShot: true, ...rest, speed: mps * MPS, fireTime: 1 / rate, spread: hip, aimSpread: aimed } as FireMode & Partial<Feel>;
  const feel = Object.assign({ ...SHAPE }, FEEL) as unknown as Record<string, unknown>;
  for (const k of FEEL_KEYS) {
    if (mode[k] !== undefined) feel[k] = mode[k];
    delete mode[k];
  }
  return { mode, feel: feel as unknown as Feel };
}
function gun(type: GunType, id: string, name: string, blurb: string, altBlurb: string, own: Partial<Pick<NewGun, 'zoom' | 'zooms' | 'scope' | 'look' | 'cool' | 'coolWait' | 'vent' | 'rounds' | 'reload'>>, main: Trigger, other: Trigger | null): NewGun {
  const p = split(main);
  const a = other ? split(other) : null;
  return {
    id, name, zoom: 1.3, scope: 'none', look: 'pistol', cool: 0.35, coolWait: 0.5, vent: 1.5, rounds: 0, reload: 0, zooms: [own.zoom ?? 1.3], ...own,
    profile: { type, label: name, blurb, altBlurb, primary: p.mode, alt: a?.mode ?? null },
    primary: p.feel, alt: a?.feel ?? null,
  };
}

/**
 * The numbers are the owner's shooting range's. Three are ours, for guns of the packs the range had no kind for: a slug pistol, a slug
 * carbine and a short disruptor, each between its long sister and the blaster it is carried like.
 */
export const NEW_GUNS = {
  light: gun('bryar', 'light', 'Light pistol', 'fires as fast as you click and stays true from the hip', 'hold to charge a shot', {},
    { damage: 18, rate: 6.5, mps: 150, hip: 0.6, aimed: 0.22, bloom: 0.25, bloomMost: 1.6, kick: 0.7, heat: 0.055, near: 20, far: 45, color: 0xffb040, size: 0.85, push: 2 },
    { kind: 'charge', charge: { time: 0.9, maxDamage: 75 }, damage: 18, rate: 1.6, mps: 170, hip: 0.4, aimed: 0.12, kick: 2, heat: 0.16, near: 25, far: 55, color: 0xffb040, push: 3 }),
  heavy: gun('bryar', 'heavy', 'Heavy pistol', 'two hits drop most things; it kicks, and eight shots overheat it', 'fans what is left, fast and wild', { zoom: 1.35 },
    { damage: 55, rate: 2.7, mps: 165, hip: 0.5, aimed: 0.1, bloom: 1.1, bloomMost: 3, settle: 4, kick: 3.2, heat: 0.125, near: 20, far: 50, least: 0.4, size: 1.35, push: 6, color: 0xff4a2a },
    { damage: 38, rate: 8, mps: 165, auto: true, hip: 2.6, aimed: 2, bloom: 0.4, bloomMost: 3, kick: 2.2, heat: 0.125, near: 12, far: 35, least: 0.3, size: 1.2, push: 5, color: 0xff4a2a }),
  carbine: gun('blasterRapid', 'carbine', 'Carbine', 'the all-rounder: short taps stay tight, a held trigger spreads', 'a slow stun bolt: no harm, four seconds down', { zoom: 1.4, look: 'carbine' },
    { damage: 16, rate: 8, mps: 170, auto: true, hip: 0.9, aimed: 0.3, bloom: 0.24, bloomMost: 2.4, kick: 0.5, heat: 0.034, near: 30, far: 60, size: 0.9 },
    { damage: 0, rate: 0.9, mps: 34, hip: 0.3, aimed: 0.1, head: 1, stun: 4, kick: 1, heat: 0.26, near: 16, far: 17, least: 1, size: 2.2, color: 0x5fb4ff, push: 1, ownShot: false }),
  burst: gun('blasterRapid', 'burst', 'Burst carbine', 'three bolts a pull, close together', 'one careful shot', { zoom: 2, scope: 'dot', look: 'carbine' },
    { damage: 22, rate: 2.2, mps: 190, burst: 3, gap: 0.07, hip: 1, aimed: 0.14, bloom: 0.1, bloomMost: 1, kick: 0.55, heat: 0.036, near: 35, far: 70 },
    { damage: 30, rate: 3, mps: 190, hip: 0.8, aimed: 0.05, bloom: 0.3, kick: 1, heat: 0.05, near: 40, far: 80 }),
  rifle: gun('blaster', 'rifle', 'Long rifle', 'sees three times closer and stays true to the far end; poor in a doorway', '', { zoom: 3, scope: 'rifle', look: 'rifle' },
    { damage: 42, rate: 2.6, mps: 240, hip: 1.9, aimed: 0.03, bloom: 0.35, bloomMost: 1.4, settle: 2.6, kick: 1.5, heat: 0.09, near: 80, far: 170, least: 0.7, size: 1.15, push: 4 }, null),
  repeater: gun('blaster', 'repeater', 'Heavy repeater', 'starts slow and loose, then speeds up and steadies while it is held', '', { zoom: 1.3, look: 'heavy', vent: 2.6, cool: 0.22, coolWait: 0.9 },
    { damage: 20, rate: 11, mps: 185, from: 3.5, spin: 1.5, auto: true, hip: 3, aimed: 2.2, calm: 0.28, kick: 0.5, heat: 0.0165, near: 45, far: 95, least: 0.6, size: 1.15, push: 3 }, null),
  scatter: gun('flechette', 'scatter', 'Scatter gun', 'one pull clears a doorway; past 15 m it only stings', 'both barrels: it throws you back too', { zoom: 1.15, look: 'scatter', vent: 1.7 },
    { damage: 13, pellets: 9, pelletSpread: 3, rate: 1.35, mps: 190, hip: 0, aimed: 0, kick: 4.2, heat: 0.19, near: 8, far: 24, least: 0.15, head: 1.5, size: 0.55, push: 3, color: 0xffe070 },
    { damage: 13, pellets: 18, pelletSpread: 5, rate: 0.8, mps: 190, hip: 0, aimed: 0, kick: 7.5, heat: 0.42, near: 8, far: 22, least: 0.1, head: 1.5, size: 0.55, push: 4, shove: 6, color: 0xffe070 }),
  slug: gun('slug', 'slug', 'Slug rifle', 'one heavy shot at a time, which drops as it flies; no blade sends it back', '', { zoom: 4, zooms: [4, 8], scope: 'long', look: 'rifle', rounds: 5, reload: 2.4 },
    { damage: 105, rate: 0.75, mps: 260, hip: 2.4, aimed: 0, kick: 5, heat: 0, near: 200, far: 400, least: 0.8, gravity: 9.8, solid: true, size: 0.5, push: 9, color: 0xffe6c0 }, null),
  slugPistol: gun('slug', 'slugPistol', 'Slug pistol', 'solid slugs, as fast as you click: they drop, and no blade sends them back', '', { zoom: 1.35, rounds: 8, reload: 1.5 },
    { damage: 34, rate: 3.4, mps: 200, hip: 0.7, aimed: 0.15, bloom: 0.6, bloomMost: 2.2, kick: 2.2, heat: 0, near: 25, far: 60, gravity: 9.8, solid: true, size: 0.45, push: 5, color: 0xffe6c0 }, null),
  slugCarbine: gun('slug', 'slugCarbine', 'Slug carbine', 'a dozen solid slugs, which drop as they fly and which no blade sends back', '', { zoom: 1.8, scope: 'dot', look: 'carbine', rounds: 12, reload: 2 },
    { damage: 30, rate: 4.2, mps: 220, auto: true, hip: 1.2, aimed: 0.12, bloom: 0.35, bloomMost: 2.2, kick: 1.6, heat: 0, near: 40, far: 90, least: 0.55, gravity: 9.8, solid: true, size: 0.45, push: 4, color: 0xffe6c0 }, null),
  disruptor: gun('disruptor', 'disruptor', 'Disruptor rifle', 'hold to charge and let go: it lands at once', 'the quick shot', { zoom: 4, zooms: [4, 7], scope: 'disruptor', look: 'rifle', cool: 0.2 },
    { kind: 'charge', charge: { time: 1.1, maxDamage: 150 }, damage: 30, rate: 1, mps: 0, hip: 1.9, aimed: 0, kick: 3, heat: 0.34, near: 200, far: 400, push: 2, color: 0xff6030 },
    { damage: 30, rate: 1.2, mps: 0, hip: 1.9, aimed: 0, kick: 1.5, heat: 0.15, near: 200, far: 400, push: 2, color: 0xff6030 }),
  shortDisruptor: gun('disruptor', 'shortDisruptor', 'Short disruptor', 'hold to charge and let go: it lands at once, but not far', 'the quick shot', { zoom: 1.6, cool: 0.22 },
    { kind: 'charge', charge: { time: 0.8, maxDamage: 95 }, damage: 25, rate: 1.3, mps: 0, hip: 1.1, aimed: 0.05, kick: 2.2, heat: 0.26, near: 40, far: 80, push: 2, color: 0xff6030 },
    { damage: 22, rate: 1.8, mps: 0, hip: 1.1, aimed: 0.1, kick: 1.2, heat: 0.13, near: 40, far: 80, push: 2, color: 0xff6030 }),
  ion: gun('demp2', 'ion', 'Ion gun', 'hardly hurts a person; ruins a droid, and jumps to the next', '', { zoom: 1.3 },
    { damage: 9, droid: 5, rate: 2.2, mps: 120, hip: 0.8, aimed: 0.3, head: 1, kick: 1.2, heat: 0.11, near: 30, far: 60, stun: 0.5, ion: true, jump: 7, size: 1.5, color: 0xa88bff }, null),
  launcher: gun('rocket', 'launcher', 'Guided launcher', 'the rocket goes where you are looking, all the way in', 'follows whatever was under the crosshair', { zoom: 1.8, scope: 'dot', look: 'heavy', rounds: 1, reload: 2.2 },
    { damage: 110, rate: 0.5, mps: 32, hip: 0, aimed: 0, head: 1, kick: 5, heat: 0, near: 400, far: 500, guided: true, splash: { radius: 4.5, damage: 110 }, size: 2, push: 10, color: 0xff9040 },
    { damage: 110, rate: 0.5, mps: 48, hip: 0, aimed: 0, head: 1, kick: 5, heat: 0, near: 400, far: 500, homing: true, splash: { radius: 4.5, damage: 110 }, size: 2, push: 10, color: 0xff9040 }),
} satisfies Record<string, NewGun>;
export type NewGunId = keyof typeof NEW_GUNS;

/** The guns a name settles, asked in this order before the kind the game's own sorting gives. */
const BY_NAME: readonly [RegExp, NewGunId | null][] = [
  // (A net of its own, which waits for its effect and its animation: as it is now.)
  [/tangle/, null],
  // (A gun's copies, `_generic`, `_static`, `_noob`, `_npe`, have the client's plain bolt and not the gun's own effect, by which a
  // slugthrower or a disruptor is known: so a name that says what a gun is goes before its effect. Read off the packs' 241 guns.)
  [/launcher_pistol|pistol_launcher|rocket_launcher/, 'launcher'],
  [/dl44|trando_special|heroic_exar|power5|republic_blaster/, 'heavy'],
  [/ee3/, 'burst'],
  [/t21|eweb/, 'repeater'],
  [/scatter|fwg5|spraystick|spray_stick|flechette|heavy_rebel/, 'scatter'],
  [/striker/, 'slugPistol'],
  [/nym_slugthrower|carbine_slug/, 'slugCarbine'],
  [/tusken|slugthrower|dp23/, 'slug'],
  [/mustafar_disruptor/, 'disruptor'],
  [/disruptor_pistol|alliance_disruptor|pistol_dx2|navy_formal|kun_massassi|carbine_avatar_trando(?!_e5)/, 'shortDisruptor'],
  [/jawa_ion|ion_rifle|pistol_jawa|ion_stunner|ion_relic/, 'ion'],
  [/dlt20|rifle_laser|laser_rifle|laser_trando|rifle_e11/, 'rifle'],
  [/carbine_laser|laser_carbine|e11_victor/, 'carbine'],
  // (A string and a bolt, whichever client effect it has.)
  [/crossbow|bowcaster/, null],
];
/** What a gun of each of the game's own kinds becomes; one with no row keeps the game's rules. */
const BY_TYPE: Partial<Record<GunType, NewGunId>> = { bryar: 'light', blaster: 'rifle', blasterRapid: 'carbine', repeater: 'repeater', disruptor: 'disruptor', flechette: 'scatter', slug: 'slug', rocket: 'launcher' };

type Held = WeaponClass | 'pistol' | 'carbine' | 'rifle' | 'heavy';
/** Which of the new guns one off the rack is, or null for one that keeps the game's own rules. The switch is not asked. */
export function newGunFor(def: Pick<WeaponDef, 'id' | 'fx'> | null, cls: Held): NewGun | null {
  return newGunOf(def?.id ?? '', gunTypeFor(def as WeaponDef | null, cls, true));
}
function newGunOf(id: string, type: GunType): NewGun | null {
  const s = id.toLowerCase();
  for (const [name, to] of BY_NAME) if (name.test(s)) return to ? NEW_GUNS[to] : null;
  const to = BY_TYPE[type];
  return to ? NEW_GUNS[to] : null;
}

/** The gun a fighter or a person is stood with, given the game's own for it: the new one's rate, speed and size, its damage held; or the very one given. */
export function npcGun(own: GunProfile, id: string): GunProfile {
  const g = GUN_RULES.on && GUN_RULES.npcs ? newGunOf(id, own.type) : null;
  if (!g) return own;
  const p = g.profile;
  return { ...p, primary: { ...p.primary, damage: Math.min(p.primary.damage, GUN_RULES.npcMost) } };
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** What a shot still does after `gone` metres. */
export function worth(f: Feel, gone: number): number {
  if (gone <= f.near) return 1;
  return 1 - (1 - f.least) * clamp((gone - f.near) / Math.max(0.01, f.far - f.near), 0, 1) * clamp(GUN_RULES.fade, 0, 1);
}
/** Whether a shot at height `y` met the head of somebody whose feet are at `feet` and whose middle is `half` over them. */
export function isHead(y: number, feet: number, half: number): boolean {
  return y > feet + half * 2 * 0.84;
}
export function headWorth(f: Feel): number {
  return 1 + (f.head - 1) * Math.max(0, GUN_RULES.head);
}

/** What the display is told of the gun in hand, written in place. */
export interface GunSight {
  /** How far a shot may stray, as a share of half the screen's height. */
  open: number;
  heat: number;
  /** Cooling after it overheated: the share done, and the stretch of it in which another press ends it at once. -1 when it isn't. */
  vent: number;
  from: number;
  to: number;
  /** Shots left and the most, for one that is loaded (most 0: one that heats). */
  rounds: number;
  most: number;
  /** Loading: the share done, or -1. */
  load: number;
  look: SightLook;
  scope: ScopeKind;
  /** The gun is aimed, whatever it is looked through: a dot sight is lit only then. */
  aimed: boolean;
  /** The scope is at the eye: how much closer it sees just now, how many steps the wheel has, the breath left to hold it still with, and how far a slug falls (the tangent for each metre off). */
  up: boolean;
  zoom: number;
  steps: number;
  breath: number;
  drop: number;
}
export const newSight = (): GunSight => ({ open: 0, heat: 0, vent: -1, from: 0, to: 0, rounds: 0, most: 0, load: -1, look: 'pistol', scope: 'none', aimed: false, up: false, zoom: 1.5, steps: 1, breath: 1.5, drop: 0.5 });

export const SCOPE_TUNE = {
  /** The aim's own share at which a scope is at the eye, and how much closer the gun sees on the way there. */
  at: 0.86,
  before: 1.25,
  /** How far it sways (degrees) at a rifle's scope and at a long one's, how much more on the move and less when low, and how much a held breath takes of it. */
  sway: 0.13,
  swayLong: 0.3,
  moving: 1.8,
  low: 0.5,
  held: 0.94,
  /** How many times as far it sways when the breath has run out. */
  spent: 1.6,
  /**
   * Seconds each of those takes to come and to go, and the whole sway to come up as the glass goes to the eye. Ours, by reckoning: taken at
   * once, a step begun moves the mark up to seven tenths of a degree in one frame, 86 dots of a screen a thousand high at eight times.
   */
  ease: 0.3,
  /** Seconds a breath lasts and takes to come back. */
  breath: 3.2,
  rest: 4,
};
export type ScopeTune = typeof SCOPE_TUNE;
/** The least each may be: an ease or a breath of no length at all is no number to divide by, and the most of the two that are shares. */
const SCOPE_LEAST: Partial<Record<keyof ScopeTune, number>> = { before: 1, ease: 0.02, breath: 0.1, rest: 0.1 };
const SCOPE_MOST: Partial<Record<keyof ScopeTune, number>> = { at: 0.99, held: 1 };
/** Any of a scope's numbers moved live; words for what it did not take. */
export function tuneScope(patch: Record<string, unknown>): string[] {
  const words: string[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (!Object.hasOwn(SCOPE_TUNE, k)) words.push(`a scope has no number called ${k}: ${Object.keys(SCOPE_TUNE).join(', ')}`);
    else if (typeof v !== 'number' || !Number.isFinite(v)) words.push(`scope.${k} takes a number`);
    else {
      const key = k as keyof ScopeTune;
      const held = Math.min(SCOPE_MOST[key] ?? Infinity, Math.max(SCOPE_LEAST[key] ?? 0, v));
      if (held !== v) words.push(`scope.${k} held at ${held}`);
      SCOPE_TUNE[key] = held;
    }
  }
  return words;
}

/** The frame's own seconds, which the hands, the kick and the scope all go by: written once a frame, since a fraction handed to each of them is a number made each time. */
export const GUN_FRAME = { dt: 0.5 };

/** A scope: put to the eye while a gun that has one is aimed, stepped closer and back by the wheel, swaying a little, and held still for a breath. */
export class GunScope {
  /** What a frame of it goes by, written first: how far up the aim is (0 to 1), and the wheel's clicks (toward you positive). */
  aim = 0.5;
  wheel = 0;
  up = false;
  /** Which of the gun's `zooms`, and how much closer it sees just now. */
  step = 0;
  zoom = 1.5;
  breath = 1;
  /** How far the view has moved for its sway this frame (rad): up and to the left positive, as the camera's own are. */
  lift = 0.5;
  turn = 0.5;
  private of: NewGun | null = null;
  private spent = false;
  private clock = 0.5;
  private still = 0.5;
  /** How much of its sway has come, and how far it is into a walk, a crouch and a spent breath, each 0 to 1 and eased. */
  private swell = 0.5;
  private going = 0.5;
  private crouch = 0.5;
  private tired = 0.5;
  private wasX = 0.5;
  private wasY = 0.5;

  constructor() {
    this.zoom = this.breath = 1;
    this.lift = this.turn = this.clock = this.still = this.swell = this.going = this.crouch = this.tired = this.wasX = this.wasY = 0;
  }

  /** One frame: `hold` is the breath's key. Answers whether it took the wheel. */
  frame(g: NewGun | null, aiming: boolean, hold: boolean, moving: boolean, low: boolean): boolean {
    const T = SCOPE_TUNE;
    const { dt } = GUN_FRAME;
    const { aim, wheel } = this;
    if (g !== this.of) {
      this.of = g;
      this.step = 0;
      this.up = false;
    }
    const real = g !== null && g.scope !== 'none' && g.scope !== 'dot';
    const was = this.up;
    this.up = real && aiming && aim > T.at;
    let took = false;
    if (this.up && wheel !== 0) {
      took = true;
      this.step = Math.max(0, Math.min(g!.zooms.length - 1, this.step + (wheel < 0 ? 1 : -1)));
    }
    const want = !g ? 1 : !real ? g.zoom : this.up ? (g.zooms[this.step] ?? g.zoom) : T.before;
    // Put to the eye at once, and eased from one of its steps to the next.
    this.zoom = this.up && was ? this.zoom + (want - this.zoom) * (1 - Math.exp(-dt / 0.07)) : want;
    const holds = this.up && hold && !this.spent;
    this.breath = clamp(this.breath + (holds ? -dt / T.breath : dt / T.rest), 0, 1);
    if (this.breath <= 0) this.spent = true;
    else if (this.breath > 0.35) this.spent = false;
    // (Held at once, and let go of over `ease`: a breath run out is not a shove.)
    this.still += ((holds ? 1 : 0) - this.still) * (1 - Math.exp(-dt / (holds ? 0.12 : T.ease)));
    this.lift = this.turn = 0;
    if (!this.up) {
      this.wasX = this.wasY = this.swell = 0;
      return took;
    }
    // Put to the eye on the move it begins on the move; what changes from then on, and the sway itself, comes and goes over `ease`.
    const e = was ? 1 - Math.exp(-dt / T.ease) : 1;
    this.going += ((moving ? 1 : 0) - this.going) * e;
    this.crouch += ((low ? 1 : 0) - this.crouch) * e;
    this.tired += ((this.spent ? 1 : 0) - this.tired) * e;
    this.swell += (1 - this.swell) * (1 - Math.exp(-dt / T.ease));
    this.clock += dt;
    const t = this.clock;
    const k = ((g!.scope === 'rifle' ? T.sway : T.swayLong) * (1 + T.moving * this.going) * (1 + (T.low - 1) * this.crouch) * (1 - T.held * this.still) * (1 + (T.spent - 1) * this.tired) * this.swell * Math.PI) / 180;
    const x = k * (0.7 * Math.sin(t * 0.83) + 0.3 * Math.sin(t * 2.11 + 1));
    const y = k * (0.6 * Math.sin(t * 1.27 + 2) + 0.4 * Math.sin(t * 0.61));
    this.turn = x - this.wasX;
    this.lift = y - this.wasY;
    this.wasX = x;
    this.wasY = y;
    return took;
  }
}

/** What a gun keeps of itself, in the hands and on the back. */
export class GunHand {
  heat = 0;
  bloom = 0;
  spin = 0;
  charge = 0;
  charging: 'primary' | 'alt' | null = null;
  rounds: number;
  /** Seconds of loading left. */
  load = 0;
  private wait = 0;
  private next = 0;
  /** Shots of a burst still to come, and to the next of them. */
  private left = 0;
  private gap = 0;
  private again = 0;
  /** How long each trigger's press still counts, and whether each was down. (Names of their own: two records with the same names are one shape to the engine, and numbers kept in a shape that holds flags elsewhere are made anew at every write.) */
  private readonly presses = { primary: 0.5, alt: 0.5 };
  private readonly was = { mainDown: false, otherDown: false };
  /** The cooling: seconds in, of how many, the heat it began with, and the stretch a press catches it in (shares), once. */
  ventT = -1;
  private ventOf = 1;
  private ventFrom = 0;
  from = 0;
  to = 0;
  private tried = false;
  /** How far up it is to the eye, and how still the body is, 0 to 1. */
  aim = 0;
  still = 1;
  readonly gun: NewGun;
  private readonly rng: () => number;

  constructor(g: NewGun, rng: () => number = Math.random) {
    this.gun = g;
    this.rounds = g.rounds;
    this.rng = rng;
    this.presses.primary = this.presses.alt = 0;
  }

  /** Put away: nothing held, and it goes on cooling. */
  putAway(): void {
    this.charging = null;
    this.charge = 0;
    this.left = 0;
    this.spin = 0;
    this.load = 0;
    this.was.mainDown = this.was.otherDown = false;
    this.presses.primary = this.presses.alt = 0;
  }
  /** In the hands again: a moment before it can fire. */
  takeUp(): void {
    this.next = Math.max(this.next, 0.16);
    if (this.gun.rounds && this.rounds <= 0) this.load = this.gun.reload;
  }

  /** The heat, the stray, the cooling and the loading, a frame on. */
  step(): void {
    const { dt } = GUN_FRAME;
    const g = this.gun;
    // (What a shot was late by is carried to the next, so a rate holds whatever the frames are; a gun at rest owes nothing.)
    this.next = this.next > 0 ? this.next - dt : 0;
    this.again -= dt;
    this.presses.primary -= dt;
    this.presses.alt -= dt;
    this.bloom = Math.max(0, this.bloom - g.primary.settle * dt * (this.next > 0 ? 0.35 : 1));
    if (this.load > 0 && (this.load -= dt) <= 0) {
      this.load = 0;
      this.rounds = g.rounds;
    }
    if (this.ventT >= 0) {
      this.ventT += dt;
      // (`clamp` written out, here and in `pull`: a branch that seldom runs, `rideModel.ts`.)
      this.heat = this.ventFrom * (1 - Math.max(0, Math.min(1, this.ventT / this.ventOf)));
      if (this.ventT >= this.ventOf) this.cold();
    } else if ((this.wait -= dt) <= 0) this.heat = Math.max(0, this.heat - g.cool * dt);
  }
  /** How much of a cooling is done, 0 to 1. */
  get vented(): number {
    return Math.max(0, Math.min(1, this.ventT / this.ventOf));
  }
  private cold(): void {
    this.ventT = -1;
    this.heat = 0;
  }
  private startVent(tooHot: boolean): void {
    this.ventFrom = this.heat;
    this.ventOf = this.gun.vent * (tooHot ? 1.25 : 0.55 + 0.45 * this.heat);
    this.ventT = 0;
    this.from = 0.45 + this.rng() * 0.22;
    this.to = this.from + 0.17;
    this.tried = false;
    this.left = 0;
    this.charging = null;
    this.charge = 0;
  }
  /** The cooling key: cools it, loads it, or while it cools catches it at the right moment (true) and has it cold at once. */
  coolNow(): boolean {
    const g = this.gun;
    if (g.rounds) {
      if (this.load <= 0 && this.rounds < g.rounds) this.load = g.reload;
      return false;
    }
    if (this.ventT >= 0) {
      if (this.tried) return false;
      this.tried = true;
      const s = this.ventT / this.ventOf;
      if (s >= this.from && s <= this.to) {
        this.cold();
        return true;
      }
      this.ventOf += 0.45;
      return false;
    }
    if (this.heat > 0.05) this.startVent(false);
    return false;
  }

  /**
   * The two triggers this frame: which fires a shot now (`'primary'`, `'alt'` or null), with `charge` what it was charged
   * to. Asked `again` in the same frame, with no time gone, until it answers null, so a slow frame fires every shot it has room for. `refire` is
   * the seconds between shots as the player's progress has them.
   */
  pull(again: boolean, primary: boolean, alt: boolean, refire: { primary: number; alt: number }): 'primary' | 'alt' | null {
    const dt = again ? 0 : GUN_FRAME.dt;
    const g = this.gun;
    const main = g.profile.primary;
    const other = g.profile.alt;
    const was = this.was;
    if (primary && !was.mainDown) this.presses.primary = 0.18;
    if (alt && !was.otherDown) this.presses.alt = 0.18;
    was.mainDown = primary;
    was.otherDown = alt;
    const open = this.ventT < 0 && this.load <= 0 && (!g.rounds || this.rounds > 0);
    if (g.primary.spin) this.spin = Math.max(0, Math.min(1, this.spin + (primary && open ? dt / g.primary.spin : -dt * 1.3)));
    if (!open) return null;
    // A burst finishes itself.
    if (this.left > 0) {
      if ((this.gap -= dt) > 0) return null;
      this.left--;
      this.gap += g.primary.gap ?? 0.07;
      this.next = this.left > 0 ? 0 : refire.primary;
      return 'primary';
    }
    // A charge builds while it is held and goes when it is let go.
    const which = main.kind === 'charge' ? 'primary' : other?.kind === 'charge' ? 'alt' : null;
    if (which) {
      const held = which === 'primary' ? primary : alt && !primary;
      const mode = which === 'primary' ? main : other!;
      if (held && (this.charging || this.next <= 0)) {
        this.charge = this.charging ? Math.min(1, this.charge + dt / mode.charge!.time) : 0;
        this.charging = which;
        return null;
      }
      if (this.charging) {
        this.charging = null;
        this.presses[which] = 0;
        this.next = refire[which];
        return which;
      }
    }
    if (this.next > 0) return null;
    const late = this.next;
    if (main.kind === 'shot' && (this.presses.primary > 0 || (primary && (g.primary.auto || this.again <= 0)))) {
      this.presses.primary = 0;
      const wait = refire.primary;
      this.again = wait * 1.5 + late;
      if (g.primary.burst) {
        this.left = g.primary.burst - 1;
        this.gap = g.primary.gap ?? 0.07;
        this.next = 0;
        return 'primary';
      }
      const rate = g.primary.spin && g.primary.from ? g.primary.from + (1 / wait - g.primary.from) * this.spin : 1 / wait;
      this.next = late + 1 / rate;
      return 'primary';
    }
    if (other?.kind === 'shot' && !primary && (this.presses.alt > 0 || (alt && (g.alt!.auto || this.again <= 0)))) {
      this.presses.alt = 0;
      this.again = refire.alt * 1.5 + late;
      this.next = late + refire.alt;
      return 'alt';
    }
    return null;
  }

  /** A shot has left it: the heat, the stray, the rounds. */
  fired(f: Feel): void {
    this.bloom = Math.min(f.bloomMost, this.bloom + f.bloom);
    this.wait = this.gun.coolWait;
    if (this.gun.rounds) {
      if (--this.rounds <= 0) this.load = this.gun.reload;
      return;
    }
    this.heat += f.heat * Math.max(0, GUN_RULES.heat);
    if (this.heat >= 1) {
      this.heat = 1;
      this.startVent(true);
    }
  }

  /** How far a shot of a trigger may stray now (degrees). `posture` is the player's own share (1 standing), `steady` that of a held breath. */
  stray(f: Feel, hip: number, aimed: number, posture: number, steady = 1): number {
    this.hip = hip;
    this.aimed = aimed * steady;
    this.posture = posture;
    this.strayOf(f);
    return this.open;
  }
  /** The same every frame for the sight, into `open`: a trigger, its own numbers, and whoever holds the gun. */
  strayNow(f: Feel, m: Pick<FireMode, 'spread' | 'aimSpread'>, who: { readonly postureSpread: number }): void {
    this.hip = m.spread;
    this.aimed = m.aimSpread;
    this.posture = who.postureSpread;
    this.strayOf(f);
  }
  private strayOf(f: Feel): void {
    let s = this.hip + (this.aimed - this.hip) * this.aim;
    if (f.calm) s *= 1 + (f.calm - 1) * this.spin;
    this.open = (s + this.bloom * (1 - 0.45 * this.aim)) * (1 + 0.7 * (1 - this.still)) * this.posture;
  }
  open = 0.5;
  private hip = 0.5;
  private aimed = 0.5;
  private posture = 0.5;
}

/** The view kicked and brought back: a spring each way, and a little of every kick kept. */
export class GunKick {
  private up = 0;
  private upV = 0;
  private side = 0;
  private sideV = 0;
  /** What to turn the view by this frame (rad): up, and to the left. */
  lift = 0;
  turn = 0;
  add(kick: number, rng: number): void {
    const k = kick * Math.max(0, GUN_RULES.kick);
    this.upV += k * 22;
    this.sideV += (rng * 2 - 1) * k * 7;
  }
  /** A frame on: writes `lift` and `turn`. */
  step(): void {
    const { dt } = GUN_FRAME;
    const was = this.up, wasSide = this.side;
    let kept = 0;
    const n = Math.max(1, Math.ceil(dt * 120));
    const d = dt / n;
    for (let i = 0; i < n; i++) {
      this.upV += (-this.up * 190 - this.upV * 20) * d;
      this.up += this.upV * d;
      this.sideV += (-this.side * 190 - this.sideV * 20) * d;
      this.side += this.sideV * d;
      if (this.upV > 0) kept += this.upV * d * 0.16;
    }
    this.lift = ((this.up - was + kept) * Math.PI) / 180;
    this.turn = ((this.side - wasSide) * Math.PI) / 180;
  }
}

/** The names a gun's own numbers are moved by: a trigger's in its own units (`rate` shots a second, `mps`, `hip`, `aimed`, `charged`), and the gun's. */
const GUN_KEYS = ['zoom', 'cool', 'coolWait', 'vent', 'rounds', 'reload'] as const;
function tuneTrigger(mode: FireMode, feel: Feel, patch: Record<string, unknown>, at: string, words: string[]): void {
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'alt') continue;
    if (k === 'auto' && typeof v === 'boolean') feel.auto = v;
    else if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) words.push(`${at}.${k} takes a number not below nought`);
    else if (k === 'rate') mode.fireTime = 1 / Math.max(0.05, v);
    else if (k === 'mps') mode.speed = v * MPS;
    else if (k === 'hip') mode.spread = v;
    else if (k === 'aimed') mode.aimSpread = v;
    else if (k === 'charged' && mode.charge) mode.charge.maxDamage = v;
    else if (k === 'damage') {
      mode.damage = v;
      if (mode.splash) mode.splash.damage = v;
    } else if (k === 'pellets' || k === 'pelletSpread' || k === 'size' || k === 'push' || k === 'stun' || k === 'gravity') mode[k] = v;
    else if ((FEEL_KEYS as readonly string[]).includes(k) && typeof feel[k as keyof Feel] === 'number') (feel as unknown as Record<string, number>)[k] = v;
    else words.push(`${at} has no number called ${k}`);
  }
}
/**
 * The console's: `{ rules: 'new' | 'old' }`, `{ npcs, npcMost, kick, heat, head, fade }`, `{ scope: { sway: 0.1 } }` and `{ tune: { heavy: { damage: 60, alt: { rate: 6 } } } }`.
 * Words for whatever it did not know.
 */
export function tuneGunRules(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  if (o.rules === 'new' || o.rules === 'old') setGunRules(o.rules === 'new');
  else if (o.rules !== undefined) words.push("rules is 'new' or 'old'");
  if (o.scope && typeof o.scope === 'object') words.push(...tuneScope(o.scope as Record<string, unknown>));
  if (typeof o.npcs === 'boolean') GUN_RULES.npcs = o.npcs;
  for (const k of ['npcMost', 'kick', 'heat', 'head', 'fade'] as const) if (typeof o[k] === 'number' && Number.isFinite(o[k]) && (o[k] as number) >= 0) GUN_RULES[k] = o[k] as number;
  for (const [id, patch] of Object.entries((o.tune ?? {}) as Record<string, Record<string, unknown>>)) {
    const g: NewGun | undefined = Object.hasOwn(NEW_GUNS, id) ? NEW_GUNS[id as NewGunId] : undefined;
    if (!g || !patch || typeof patch !== 'object') {
      words.push(`no new gun is called ${id}: ${Object.keys(NEW_GUNS).join(', ')}`);
      continue;
    }
    const rest: Record<string, unknown> = { ...patch };
    for (const k of GUN_KEYS) {
      const v = rest[k];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) g[k] = k === 'zoom' ? Math.max(1, v) : v;
      delete rest[k];
    }
    tuneTrigger(g.profile.primary, g.primary, rest, id, words);
    if (rest.alt && typeof rest.alt === 'object') {
      if (g.profile.alt && g.alt) tuneTrigger(g.profile.alt, g.alt, rest.alt as Record<string, unknown>, `${id}.alt`, words);
      else words.push(`${id} has no second trigger`);
    }
  }
  GUN_RULES.gen++;
  return words;
}
/** The switch at load: `localStorage['swg.guns'] = 'new'`. */
export function readGunRules(get: () => string | null): void {
  try {
    if (get() === 'new') setGunRules(true);
  } catch {
    // A private window may refuse the store: the game's own rules.
  }
}
