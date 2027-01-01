// The new gun rules (`GUN_RULES.on`): eleven kinds of blaster that each fire their own way, where the game's own table
// (`guns.ts`) has most of a rack sharing three. What is new over a `FireMode` is how it feels to shoot: a gun strays wider
// with every shot and settles again, kicks the view, heats up and has to cool or be reloaded, hits a head harder, and does
// less past the range it is made for. Flame throwers, bowcasters, sonic, acid and the other odd guns keep the game's rules.
//
// With the switch off nothing here is asked anything and every gun is as it was. Only the rules are here: what a gun looks,
// sounds and moves like is still the rack's own, and each kind here names the `GunType` it is nearest (`profile.type`),
// which is what its marks, its sounds and the player's progress go by.
//
// Pure: no three, no rapier, no DOM, so node runs it (`tools/swg/tests/gunRules.test.ts`). `bountyHunter.ts` does the
// shooting, `hud.ts` draws what `GunSight` says.
import type { WeaponClass, WeaponDef } from '../player/weapons';
import { ENGINE_UNIT, gunTypeFor, type FireMode, type GunProfile, type GunType } from './guns.ts';

export const GUN_RULES = {
  /** The one switch. */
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

export interface NewGun {
  id: string;
  name: string;
  /** How much closer it sees when aimed. */
  zoom: number;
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

function split(t: Trigger): { mode: FireMode; feel: Feel } {
  const { rate, mps, hip, aimed, ...rest } = t;
  const mode = { kind: 'shot', push: 2.5, size: 1, color: 0xff3a2a, ownShot: true, ...rest, speed: mps * MPS, fireTime: 1 / rate, spread: hip, aimSpread: aimed } as FireMode & Partial<Feel>;
  const feel: Record<string, unknown> = { ...FEEL };
  for (const k of FEEL_KEYS) {
    if (mode[k] !== undefined) feel[k] = mode[k];
    delete mode[k];
  }
  return { mode, feel: feel as unknown as Feel };
}
function gun(type: GunType, id: string, name: string, blurb: string, altBlurb: string, own: Partial<Pick<NewGun, 'zoom' | 'cool' | 'coolWait' | 'vent' | 'rounds' | 'reload'>>, main: Trigger, other: Trigger | null): NewGun {
  const p = split(main);
  const a = other ? split(other) : null;
  return {
    id, name, zoom: 1.3, cool: 0.35, coolWait: 0.5, vent: 1.5, rounds: 0, reload: 0, ...own,
    profile: { type, label: name, blurb, altBlurb, primary: p.mode, alt: a?.mode ?? null },
    primary: p.feel, alt: a?.feel ?? null,
  };
}

/** The numbers are the owner's shooting range's, 31 December. */
export const NEW_GUNS = {
  light: gun('bryar', 'light', 'Light pistol', 'fires as fast as you click and stays true from the hip', 'hold to charge a shot', {},
    { damage: 18, rate: 6.5, mps: 150, hip: 0.6, aimed: 0.22, bloom: 0.25, bloomMost: 1.6, kick: 0.7, heat: 0.055, near: 20, far: 45, color: 0xffb040, size: 0.85, push: 2 },
    { kind: 'charge', charge: { time: 0.9, maxDamage: 75 }, damage: 18, rate: 1.6, mps: 170, hip: 0.4, aimed: 0.12, kick: 2, heat: 0.16, near: 25, far: 55, color: 0xffb040, push: 3 }),
  heavy: gun('bryar', 'heavy', 'Heavy pistol', 'two hits drop most things; it kicks, and eight shots overheat it', 'fans what is left, fast and wild', { zoom: 1.35 },
    { damage: 55, rate: 2.7, mps: 165, hip: 0.5, aimed: 0.1, bloom: 1.1, bloomMost: 3, settle: 4, kick: 3.2, heat: 0.125, near: 20, far: 50, least: 0.4, size: 1.35, push: 6, color: 0xff4a2a },
    { damage: 38, rate: 8, mps: 165, auto: true, hip: 2.6, aimed: 2, bloom: 0.4, bloomMost: 3, kick: 2.2, heat: 0.125, near: 12, far: 35, least: 0.3, size: 1.2, push: 5, color: 0xff4a2a }),
  carbine: gun('blasterRapid', 'carbine', 'Carbine', 'the all-rounder: short taps stay tight, a held trigger spreads', 'a slow stun bolt: no harm, four seconds down', { zoom: 1.4 },
    { damage: 16, rate: 8, mps: 170, auto: true, hip: 0.9, aimed: 0.3, bloom: 0.24, bloomMost: 2.4, kick: 0.5, heat: 0.034, near: 30, far: 60, size: 0.9 },
    { damage: 0, rate: 0.9, mps: 34, hip: 0.3, aimed: 0.1, head: 1, stun: 4, kick: 1, heat: 0.26, near: 16, far: 17, least: 1, size: 2.2, color: 0x5fb4ff, push: 1, ownShot: false }),
  burst: gun('blasterRapid', 'burst', 'Burst carbine', 'three bolts a pull, close together', 'one careful shot', { zoom: 2 },
    { damage: 22, rate: 2.2, mps: 190, burst: 3, gap: 0.07, hip: 1, aimed: 0.14, bloom: 0.1, bloomMost: 1, kick: 0.55, heat: 0.036, near: 35, far: 70 },
    { damage: 30, rate: 3, mps: 190, hip: 0.8, aimed: 0.05, bloom: 0.3, kick: 1, heat: 0.05, near: 40, far: 80 }),
  rifle: gun('blaster', 'rifle', 'Long rifle', 'sees three times closer and stays true to the far end; poor in a doorway', '', { zoom: 3 },
    { damage: 42, rate: 2.6, mps: 240, hip: 1.9, aimed: 0.03, bloom: 0.35, bloomMost: 1.4, settle: 2.6, kick: 1.5, heat: 0.09, near: 80, far: 170, least: 0.7, size: 1.15, push: 4 }, null),
  repeater: gun('blaster', 'repeater', 'Heavy repeater', 'starts slow and loose, then speeds up and steadies while it is held', '', { zoom: 1.3, vent: 2.6, cool: 0.22, coolWait: 0.9 },
    { damage: 20, rate: 11, mps: 185, from: 3.5, spin: 1.5, auto: true, hip: 3, aimed: 2.2, calm: 0.28, kick: 0.5, heat: 0.0165, near: 45, far: 95, least: 0.6, size: 1.15, push: 3 }, null),
  scatter: gun('flechette', 'scatter', 'Scatter gun', 'one pull clears a doorway; past 15 m it only stings', 'both barrels: it throws you back too', { zoom: 1.15, vent: 1.7 },
    { damage: 13, pellets: 9, pelletSpread: 3, rate: 1.35, mps: 190, hip: 0, aimed: 0, kick: 4.2, heat: 0.19, near: 8, far: 24, least: 0.15, head: 1.5, size: 0.55, push: 3, color: 0xffe070 },
    { damage: 13, pellets: 18, pelletSpread: 5, rate: 0.8, mps: 190, hip: 0, aimed: 0, kick: 7.5, heat: 0.42, near: 8, far: 22, least: 0.1, head: 1.5, size: 0.55, push: 4, shove: 6, color: 0xffe070 }),
  slug: gun('slug', 'slug', 'Slug rifle', 'one heavy shot at a time, which drops as it flies; no blade sends it back', '', { zoom: 4, rounds: 5, reload: 2.4 },
    { damage: 105, rate: 0.75, mps: 260, hip: 2.4, aimed: 0, kick: 5, heat: 0, near: 200, far: 400, least: 0.8, gravity: 9.8, solid: true, size: 0.5, push: 9, color: 0xffe6c0 }, null),
  disruptor: gun('disruptor', 'disruptor', 'Disruptor rifle', 'hold to charge and let go: it lands at once', 'the quick shot', { zoom: 4, cool: 0.2 },
    { kind: 'charge', charge: { time: 1.1, maxDamage: 150 }, damage: 30, rate: 1, mps: 0, hip: 1.9, aimed: 0, kick: 3, heat: 0.34, near: 200, far: 400, push: 2, color: 0xff6030 },
    { damage: 30, rate: 1.2, mps: 0, hip: 1.9, aimed: 0, kick: 1.5, heat: 0.15, near: 200, far: 400, push: 2, color: 0xff6030 }),
  ion: gun('demp2', 'ion', 'Ion gun', 'hardly hurts a person; ruins a droid, and jumps to the next', '', { zoom: 1.3 },
    { damage: 9, droid: 5, rate: 2.2, mps: 120, hip: 0.8, aimed: 0.3, head: 1, kick: 1.2, heat: 0.11, near: 30, far: 60, stun: 0.5, ion: true, jump: 7, size: 1.5, color: 0xa88bff }, null),
  launcher: gun('rocket', 'launcher', 'Guided launcher', 'the rocket goes where you are looking, all the way in', 'follows whatever was under the crosshair', { zoom: 1.8, rounds: 1, reload: 2.2 },
    { damage: 110, rate: 0.5, mps: 32, hip: 0, aimed: 0, head: 1, kick: 5, heat: 0, near: 400, far: 500, guided: true, splash: { radius: 4.5, damage: 110 }, size: 2, push: 10, color: 0xff9040 },
    { damage: 110, rate: 0.5, mps: 48, hip: 0, aimed: 0, head: 1, kick: 5, heat: 0, near: 400, far: 500, homing: true, splash: { radius: 4.5, damage: 110 }, size: 2, push: 10, color: 0xff9040 }),
} satisfies Record<string, NewGun>;
export type NewGunId = keyof typeof NEW_GUNS;

/** The guns a name settles, asked in this order before the kind the game's own sorting gives. */
const BY_NAME: readonly [RegExp, NewGunId | null][] = [
  // (A net of its own, which waits for its effect and its animation: as it is now.)
  [/tangle/, null],
  [/launcher_pistol|rocket_launcher/, 'launcher'],
  [/dl44|power5|republic_blaster/, 'heavy'],
  [/ee3/, 'burst'],
  [/t21/, 'repeater'],
  [/scatter|fwg5|spraystick|spray_stick/, 'scatter'],
  [/tusken|slugthrower/, 'slug'],
  [/jawa_ion|ion_rifle/, 'ion'],
  [/dlt20|rifle_laser|laser_rifle|rifle_e11/, 'rifle'],
  [/carbine_laser|laser_carbine/, 'carbine'],
  // (A string and a bolt, whichever client effect it has.)
  [/crossbow|bowcaster/, null],
];
/** What a gun of each of the game's own kinds becomes; one with no row keeps the game's rules. */
const BY_TYPE: Partial<Record<GunType, NewGunId>> = { bryar: 'light', blaster: 'rifle', blasterRapid: 'carbine', disruptor: 'disruptor', flechette: 'scatter', slug: 'slug', rocket: 'launcher' };

type Held = WeaponClass | 'pistol' | 'carbine' | 'rifle' | 'heavy';
/** Which of the new guns one off the rack is, or null for one that keeps the game's own rules. The switch is not asked. */
export function newGunFor(def: Pick<WeaponDef, 'id' | 'fx'> | null, cls: Held): NewGun | null {
  return newGunOf(def?.id ?? '', gunTypeFor(def as WeaponDef | null, cls));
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
}
export const newSight = (): GunSight => ({ open: 0, heat: 0, vent: -1, from: 0, to: 0, rounds: 0, most: 0, load: -1 });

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
  private presses = { primary: 0, alt: 0 };
  private was = { primary: false, alt: false };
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
  }

  /** Put away: nothing held, and it goes on cooling. */
  putAway(): void {
    this.charging = null;
    this.charge = 0;
    this.left = 0;
    this.spin = 0;
    this.load = 0;
    this.was.primary = this.was.alt = false;
    this.presses.primary = this.presses.alt = 0;
  }
  /** In the hands again: a moment before it can fire. */
  takeUp(): void {
    this.next = Math.max(this.next, 0.16);
    if (this.gun.rounds && this.rounds <= 0) this.load = this.gun.reload;
  }

  /** The heat, the stray, the cooling and the loading, `dt` seconds on. */
  step(dt: number): void {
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
      this.heat = this.ventFrom * (1 - clamp(this.ventT / this.ventOf, 0, 1));
      if (this.ventT >= this.ventOf) this.cold();
    } else if ((this.wait -= dt) <= 0) this.heat = Math.max(0, this.heat - g.cool * dt);
  }
  /** How much of a cooling is done, 0 to 1. */
  get vented(): number {
    return clamp(this.ventT / this.ventOf, 0, 1);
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
   * to. Asked again with a `dt` of nought until it answers null, so a slow frame fires every shot it has room for. `refire` is the seconds between
   * shots as the player's progress has them.
   */
  pull(dt: number, primary: boolean, alt: boolean, refire: { primary: number; alt: number }): 'primary' | 'alt' | null {
    const g = this.gun;
    const main = g.profile.primary;
    const other = g.profile.alt;
    for (const k of ['primary', 'alt'] as const) {
      const now = k === 'primary' ? primary : alt;
      if (now && !this.was[k]) this.presses[k] = 0.18;
      this.was[k] = now;
    }
    const open = this.ventT < 0 && this.load <= 0 && (!g.rounds || this.rounds > 0);
    if (g.primary.spin) this.spin = clamp(this.spin + (primary && open ? dt / g.primary.spin : -dt * 1.3), 0, 1);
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
    let s = hip + (aimed * steady - hip) * this.aim;
    if (f.calm) s *= 1 + (f.calm - 1) * this.spin;
    return (s + this.bloom * (1 - 0.45 * this.aim)) * (1 + 0.7 * (1 - this.still)) * posture;
  }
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
  /** `dt` seconds on: writes `lift` and `turn`. */
  step(dt: number): void {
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
 * The console's: `{ rules: 'new' | 'old' }`, `{ npcs, npcMost, kick, heat, head, fade }` and `{ tune: { heavy: { damage: 60, alt: { rate: 6 } } } }`.
 * Words for whatever it did not know.
 */
export function tuneGunRules(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  if (o.rules === 'new' || o.rules === 'old') GUN_RULES.on = o.rules === 'new';
  else if (o.rules !== undefined) words.push("rules is 'new' or 'old'");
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
    if (get() === 'new') GUN_RULES.on = true;
  } catch {
    // A private window may refuse the store: the game's own rules.
  }
}
