// A hero storm on the card (`cloudHero.ts`): its shape's one 3D picture, its numbers of the frame and its shape's table, which its field is written from, and what a
// reader of the field is handed (`cloudHeroField.ts`), the vectors a hero's program reads after all the march's others (`cloudMarch.ts`' `marchArrayListHero`).
// Nothing here is read by a program that draws no hero.
import * as THREE from 'three';
import { HERO_REACH, HERO_ROWS, HERO_VECS, heroHeadOf, heroRowsOf, writeHero, type HeroHead, type HeroLife, type HeroStand } from './cloudHero.ts';
import { FIELD_BOX_VECS, FIELD_LAYER_AT, FIELD_NO_LAYER, FIELD_READ, FIELD_READ_VECS, fieldNumbersInto } from './cloudHeroField.ts';
import { BAND_HERO } from './cloudLayers.ts';

const vectors = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());
/** The storm's numbers of the frame as `writeHero` lays them (`HERO_AT`). No program reads them as they stand: its field's are made from them. */
export const HERO_NUMBERS = new Float32Array(HERO_VECS * 4);
/**
 * What programs read of the storm: `h` what the round of its field being written is written from (the storm in the field's frame, then where its points lie:
 * `FIELD_NUMBERS`), `rows` its shape's table (`heroRowsOf`), `read` what a reader of the field is handed every frame (`FIELD_READ`).
 */
export const HERO_FIELD_U = { h: vectors(HERO_VECS + FIELD_BOX_VECS), rows: vectors(HERO_ROWS), read: vectors(FIELD_READ_VECS) };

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
  // One byte a point, read smoothly, its sides held. (It has no smaller levels: only the field is written from it, and its points stand still.)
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
  heroRowsOf(head).forEach((v, i) => HERO_FIELD_U.rows[i >> 2].setComponent(i & 3, v));
}

/** Numbers four at a time into the vectors a program reads. */
export function vectorsInto(list: THREE.Vector4[], n: Float32Array): void {
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    v.x = n[i * 4];
    v.y = n[i * 4 + 1];
    v.z = n[i * 4 + 2];
    v.w = n[i * 4 + 3];
  }
}
/**
 * The storm's numbers of the frame, its field's, and its layer's band's (`BAND_HERO`): before the frame's bands are packed, its core from the camera. Allocates
 * nothing. `near` whether its circle (`HERO_REACH[0]` about its core) comes within the storm layer's reach: past it no band is held open for it and nobody reads it.
 */
export function heroFrame(s: HeroStand, life: HeroLife, head: HeroHead, near: boolean): void {
  writeHero(s, life, head, HERO_NUMBERS);
  fieldNumbersInto(s, head, HERO_NUMBERS);
  vectorsInto(HERO_FIELD_U.read, FIELD_READ);
  BAND_HERO[0] = s.layer;
  BAND_HERO[1] = HERO_REACH[1];
  BAND_HERO[2] = HERO_REACH[2];
  if (!near) heroNone();
}
/** No hero is drawn: no band is held open for one, and no layer has it for whoever reads its field. */
export function heroNone(): void {
  BAND_HERO[0] = -1;
  HERO_FIELD_U.read[FIELD_LAYER_AT].z = FIELD_NO_LAYER;
}
heroNone();
