// The weapons rack: the converted weapon models (assets-private/weapons/manifest.json) and what each
// kind fights like, so a weapon put in a hand picks the carries, the style and the blade's reach.
import * as THREE from 'three';
import { GUN_RULES } from '../combat/gunRules.ts';
import { shareShots } from '../combat/gunShots.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sharedImages } from '../world/sharedImages.ts';
import { surfaces } from '../world/surfaces.ts';
import { OFF_HAND_CLASSES } from '../core/inventory.ts';
import { fireLookLine, pickFireLook, type FireLook } from './fireLook.ts';

/**
 * What a hand can hold. `instrument` is the odd one and is deliberately here: an instrument is not
 * a weapon and fights with nothing, but it is held in a hand, drawn on a rack, given and taken up by
 * every path a weapon is, and the one thing this game has that does all of that is this list.
 */
export type WeaponClass = 'pistol' | 'carbine' | 'rifle' | 'heavy' | 'sword1h' | 'knife' | 'sword2h' | 'polearm' | 'fist' | 'lightsaber' | 'lightsaber2h' | 'lightsaberStaff' | 'thrown' | 'instrument' | 'entertainer';

/**
 * A gun's client effect: the family and index its template names into the client's weapon table
 * (bolt 21 is a fireball, rocket 3 the lightning beam, projectile_rifle a slug), and the effects
 * that row named, converted into the pack: the shot (with how far ahead of its point it reaches),
 * the muzzle flash, the hit on a creature and the miss.
 */
export interface GunFx {
  id: string;
  index: number;
  shot?: string | null;
  reach?: number;
  fire?: string | null;
  hit?: string | null;
  miss?: string | null;
}

/** A lightsaber's blade, from the client's blade file: metres, and seconds to ignite and retract. */
export interface BladeDef {
  length: number;
  width: number;
  open: number;
  close: number;
  light?: { color?: number[]; range?: number[]; time?: number[] };
}

/**
 * How far up from the grip a blade begins: at the hilt's end, or half the hilt's own height up where that is lower. Most
 * hilts hang a little low on their grip, and half their height up is as much as 4 cm of air past their end. A few hang
 * high, and there half their height is inside a raised rim, which is where such a hilt's blade comes from. A box's corners
 * are read componentwise, since a mesh's box chunk holds the larger corner first and packs converted before that was
 * learnt carry the two the other way about. `none` where it has no box.
 */
export function bladeStart(def: { bounds?: { min: number[]; max: number[] } }, none: number): number {
  const b = def.bounds;
  return b ? Math.min(Math.max(b.min[1], b.max[1]), Math.abs(b.max[1] - b.min[1]) / 2) : none;
}

/** Whether a class is a lightsaber of any grip (one hand, two, or the double-bladed staff). */
export function isSaber(cls: WeaponClass | undefined | null): boolean {
  return cls === 'lightsaber' || cls === 'lightsaber2h' || cls === 'lightsaberStaff';
}
/**
 * How a class fights: a blaster, a single-blade style (fast, medium, strong), the staff, the
 * lightsaber itself, thrown (the grenades the gadget slots throw; not held), or `none` -- which is
 * an instrument, held in a hand and not a weapon at all.
 */
export type Fights = 'gun' | 'single' | 'staff' | 'lightsaber' | 'thrown' | 'none';

export interface WeaponDef {
  id: string;
  template: string;
  class: WeaponClass;
  /**
   * The model in the pack, or null for a thing that has none.
   *
   * Every rack item is a model but one kind: 89 of the dancer's 107 props name a particle effect and
   * nothing else, because a sparkler with the sparks taken out is nothing rather than a smaller
   * sparkler. Such a one carries `effect` instead and is played at the hand.
   */
  model: string | null;
  file: string | null;
  /** A particle effect played at the hand: all there is of a dancer's sparkler, and the sparks round the shaft of the MagnaGuard's staff. The file, relative to the weapons folder. */
  effect?: string | null;
  bounds?: { min: number[]; max: number[] };
  length: number;
  blade?: BladeDef;
  fx?: GunFx;
  /** The game's name and description (null when its string tables lack them); absent on a pack converted before they were read. */
  name?: string | null;
  description?: string | null;
  /** The hands it takes (the game's arrangement: `[['hold_r']]`, `[['hold_r', 'hold_l']]`). */
  slots?: string[][] | null;
  /** Its picture, relative to the weapons folder. */
  icon?: string | null;
  /**
   * An entry of ours (tools/swg/oursEntries.mjs): a model of SOE's that no template names, whose `template` is a word
   * of ours. It is another make of one of the game's weapons, and `like` is that one's template, by which the client's
   * tables name its sounds. Given and held as any weapon is, and never drawn at random into a fighter's hand.
   */
  ours?: boolean;
  like?: string;
}

export interface WeaponsManifest {
  classes: Record<WeaponClass, { fights: Fights; hands: 'right' | 'either'; label: string }>;
  weapons: WeaponDef[];
  skipped: { template: string; why: string }[];
  /** The blade colours the game offers, as hex. */
  saberColors?: string[];
  /**
   * Effects beyond the guns' own rows: the flame thrower's and the lightning rifle's beams, the acid
   * and ice beams, and the burn a body wears once it has been set alight (`onfire`, which a pack
   * converted before it has not got, and for which nothing else in the pack can stand in — see
   * `fireLook.ts` for why).
   */
  effects?: Partial<Record<ExtraEffect, string>>;
  /** The converter's late stamp: whether SOE's final files were in the mount it was written from. */
  late?: unknown;
}

/** The effects a pack carries beyond the guns' own rows, by the name the game asks for them by. */
export type ExtraEffect = 'flame' | 'lightning' | 'lightningMuzzle' | 'acid' | 'ice' | 'onfire';

/** What each class fights like, when the manifest does not say. */
export const FIGHTS: Record<WeaponClass, Fights> = { pistol: 'gun', carbine: 'gun', rifle: 'gun', heavy: 'gun', sword1h: 'single', knife: 'single', sword2h: 'single', polearm: 'staff', fist: 'single', lightsaber: 'lightsaber', lightsaber2h: 'lightsaber', lightsaberStaff: 'lightsaber', thrown: 'thrown', instrument: 'none', entertainer: 'none' };
export const CLASS_LABELS: Record<WeaponClass, string> = { pistol: 'Pistols', carbine: 'Carbines', rifle: 'Rifles', heavy: 'Heavy weapons', sword1h: 'One-hand swords and clubs', knife: 'Knives', sword2h: 'Two-hand swords and axes', polearm: 'Polearms and lances', fist: 'Fist weapons', lightsaber: 'Lightsabers', lightsaber2h: 'Two-hand lightsabers', lightsaberStaff: 'Double-bladed lightsabers', thrown: 'Grenades and thrown weapons', instrument: 'Instruments', entertainer: "Dancer's props" };
/** Classes a left hand may hold too: every blade but the double-bladed staff; one in each hand fights as the dual style (the backpack's rules own the list). */
export const OFF_HAND = OFF_HAND_CLASSES as ReadonlySet<WeaponClass>;
/** The blaster carries a class plays: the pistol's, or the rifle's (carbines and heavy weapons use the rifle set). */
export function gunKindOf(cls: WeaponClass): 'pistol' | 'rifle' {
  return cls === 'pistol' ? 'pistol' : 'rifle';
}

export class WeaponCatalogue {
  readonly weapons: WeaponDef[];
  readonly skipped: { template: string; why: string }[];
  private readonly loader = surfaces.withPlugin(new GLTFLoader()).register((parser) => sharedImages.plugin(parser));
  private readonly models = new Map<string, Promise<THREE.Group>>();
  /** The fire chosen for a burning body: undefined until it is first asked for, then kept. */
  private fireChosen: FireLook | null | undefined;
  readonly manifest: WeaponsManifest;
  private readonly baseUrl: string;

  // Fields written out rather than as parameter properties, which node's type stripping refuses: a node test
  // drives the rack's own loader (`wetness.test.ts`).
  private constructor(manifest: WeaponsManifest, baseUrl: string) {
    this.manifest = manifest;
    this.baseUrl = baseUrl;
    this.weapons = manifest.weapons;
    // Under the new gun rules a gun that is a copy of another fires and sounds as that one does (src/combat/gunShots.ts).
    shareShots(this.weapons, GUN_RULES.on);
    this.skipped = manifest.skipped ?? [];
  }

  static async load(baseUrl: string): Promise<WeaponCatalogue | null> {
    const url = `${baseUrl}assets-private/weapons/`;
    try {
      const res = await fetch(`${url}manifest.json`);
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
      return new WeaponCatalogue((await res.json()) as WeaponsManifest, url);
    } catch {
      return null;
    }
  }

  /** The blade colours the game offers, as hex, when the pack has them. */
  get saberColors(): string[] {
    return this.manifest.saberColors ?? [];
  }

  /** The pack's extra effects (beams for the flame thrower and the like), by name. */
  effect(name: ExtraEffect): string | null {
    return this.manifest.effects?.[name] ?? null;
  }

  /**
   * The fire a burning body is drawn with: the client's own burn where the pack has it, and null
   * where the pack was converted before it, since nothing else the pack carries can be worn by a
   * body (`fireLook.ts`). Worked out once and said once, so the console makes plain what this
   * session is drawing and what to run if it is nothing.
   */
  fireLook(): FireLook | null {
    if (this.fireChosen === undefined) {
      this.fireChosen = pickFireLook(this.manifest);
      console.log(fireLookLine(this.fireChosen));
    }
    return this.fireChosen;
  }

  /** A weapon's picture as a full URL, or null when the pack drew none. */
  iconUrl(def: WeaponDef): string | null {
    return def.icon ? `${this.baseUrl}${def.icon}` : null;
  }

  find(id: string): WeaponDef | undefined {
    const lower = id.toLowerCase();
    return this.weapons.find((w) => w.id.toLowerCase() === lower) ?? this.weapons.find((w) => w.id.toLowerCase().includes(lower));
  }

  byClass(): Map<WeaponClass, WeaponDef[]> {
    const out = new Map<WeaponClass, WeaponDef[]>();
    for (const w of this.weapons) (out.get(w.class) ?? out.set(w.class, []).get(w.class)!).push(w);
    for (const list of out.values()) list.sort((a, b) => a.id.localeCompare(b.id));
    return out;
  }

  /**
   * The model for a weapon, a fresh copy each time (materials shared).
   *
   * An empty group for a thing that has none: a dancer's sparkler or ribbon is a particle effect and
   * nothing else, so what goes in the hand is a node the effect is played at. Answering an empty
   * group rather than throwing keeps every path that holds something -- the player's, a peer's, a
   * mobile's -- one path.
   */
  async model(def: WeaponDef): Promise<THREE.Group> {
    if (!def.file) return new THREE.Group();
    let p = this.models.get(def.file);
    if (!p) {
      p = this.loader.loadAsync(`${this.baseUrl}${def.file}`).then(async (gltf) => {
        // The rack keeps a model for the page's life and its pictures with it, held here for every hand that holds a copy; a
        // figure in a window may hold one, so they stay decoded.
        await sharedImages.land(gltf, true);
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            // In the hand's own shade, as the hand is (`character.ts`): without this a hilt shone in the dark. Said here, before
            // anybody prepares it: it is in a WebGPU pipeline's key.
            m.receiveShadow = true;
            m.frustumCulled = false;
            // What is held is never wet (CLAUDE.md), whoever prepares it first: a mobile's weapon is prepared
            // before it is hung on a bone, where the wet wrap's own test (under a bone) could not yet see it,
            // and its wet programs were a family of their own built in play, about 400 ms apiece. And a rack
            // weapon's materials are normalised with the people's onto shapes warmed once a session (`personKeys.ts`),
            // which the world tells by this mark, since nothing else about a rigid mesh says it is held.
            for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
              if (!mat) continue;
              mat.userData.dry = true;
              mat.userData.swgRack = true;
            }
          }
        });
        return gltf.scene;
      });
      this.models.set(def.file, p);
    }
    return (await p).clone();
  }
}

const holdScale = new THREE.Vector3();
const holdDir = new THREE.Vector3();
const holdQ = new THREE.Quaternion();
const HOLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * A weapon hung on another figure's hand bone, as the fighters hang theirs: the holder undoes the
 * bone's world scale, and a lightsaber's hilt is turned along the character's forward, as the game's
 * clips hold it. The caller adds it to the bone once its programs are ready.
 */
export function weaponHolder(rigRoot: THREE.Object3D, hand: THREE.Bone, def: WeaponDef, model: THREE.Object3D): THREE.Group {
  const holder = new THREE.Group();
  holder.name = `weapon:${def.id}`;
  holder.add(model);
  holder.scale.setScalar(1 / Math.max(hand.getWorldScale(holdScale).x, 1e-6));
  if (isSaber(def.class)) {
    rigRoot.updateWorldMatrix(true, true);
    holdDir.set(0, 0, 1).applyQuaternion(rigRoot.getWorldQuaternion(holdQ));
    holdDir.applyQuaternion(hand.getWorldQuaternion(holdQ).invert()).normalize();
    holder.quaternion.setFromUnitVectors(HOLD_UP, holdDir);
  }
  return holder;
}
