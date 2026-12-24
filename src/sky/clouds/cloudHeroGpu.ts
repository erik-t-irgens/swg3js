// A hero storm on the card (`cloudHero.ts`): its shape's one 3D picture, its numbers of the frame and its shape's table, as the vectors a hero's program reads
// after all the march's others (`cloudMarch.ts`' `marchArrayListHero`). Nothing here is read by a program that draws no hero.
import * as THREE from 'three';
import { HERO_REACH, HERO_ROWS, HERO_VECS, heroHeadOf, heroRowsOf, writeHero, type HeroHead, type HeroLife, type HeroStand } from './cloudHero.ts';
import { BAND_HERO } from './cloudLayers.ts';

const vectors = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());
/** The storm's numbers of the frame (`writeHero`), then its shape's table (`heroRowsOf`). */
export const HERO_U = { h: vectors(HERO_VECS), rows: vectors(HERO_ROWS) };

export interface HeroShape {
  head: HeroHead;
  picture: THREE.Data3DTexture;
}
/** A packed file opened: the header read, the block unsqueezed, the picture made. (Off the frame: the caller hands the bytes behind the loading screen or in the lab.) */
export async function openHero(bytes: Uint8Array<ArrayBuffer>): Promise<HeroShape> {
  const { head, from } = heroHeadOf(bytes);
  const block = new Uint8Array(await new Response(new Blob([bytes.subarray(from)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const [w, h, d] = head.block;
  if (block.length !== w * h * d) throw new Error(`the hero storm's block holds ${block.length} points, its header says ${w * h * d}`);
  // One byte a point, read smoothly, its sides held. (Its two coarser copies lie in the same block: it has no smaller levels of its own.)
  const picture = new THREE.Data3DTexture(block, w, h, d);
  picture.name = 'fx.gpu.clouds.hero';
  picture.format = THREE.RedFormat;
  picture.type = THREE.UnsignedByteType;
  picture.minFilter = THREE.LinearFilter;
  picture.magFilter = THREE.LinearFilter;
  picture.generateMipmaps = false;
  picture.unpackAlignment = 1;
  picture.needsUpdate = true;
  return { head, picture };
}

/** The shape's table into its vectors: once, when the shape is stood. */
export function heroTableInto(head: HeroHead): void {
  heroRowsOf(head).forEach((v, i) => HERO_U.rows[i >> 2].setComponent(i & 3, v));
}

const NUMBERS = new Float32Array(HERO_VECS * 4);
/**
 * The storm's numbers of the frame, and its layer's band's (`BAND_HERO`): before the frame's bands are packed, its core from the camera. Allocates nothing.
 * `near` whether its circle (`HERO_REACH[0]` about its core) comes within the storm layer's reach: past it no band is held open for it.
 */
export function heroFrame(s: HeroStand, life: HeroLife, head: HeroHead, near: boolean): void {
  writeHero(s, life, head, NUMBERS);
  for (let i = 0; i < HERO_VECS; i++) {
    const v = HERO_U.h[i];
    v.x = NUMBERS[i * 4];
    v.y = NUMBERS[i * 4 + 1];
    v.z = NUMBERS[i * 4 + 2];
    v.w = NUMBERS[i * 4 + 3];
  }
  BAND_HERO[0] = near ? s.layer : -1;
  BAND_HERO[1] = HERO_REACH[1];
  BAND_HERO[2] = HERO_REACH[2];
}
/** No hero stands. */
export function heroNone(): void {
  BAND_HERO[0] = -1;
}
