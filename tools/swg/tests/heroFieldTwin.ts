// A made storm's field over numbers, for the tests: the game's own rule for a point of it (`cloudHeroField.ts`' `fieldPointOf`), written into bytes as the card rounds
// them, a point only once somebody reads by it (the whole picture is seven million of them), and read between points as the card's sampler reads. Not a test itself.
import { HERO_NUM, heroLanesOf, heroReadNum, heroRowsOf, type HeroHead } from '../../../src/sky/clouds/cloudHero.ts';
import { FIELD_N, FIELD_NOW, fieldPointOf, type FieldPoint, type FieldRead } from '../../../src/sky/clouds/cloudHeroField.ts';

const keep = (_n: string, v: number): number => v;
/** A share as a one-byte channel holds it. */
const byteOf = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);

export interface FieldTwin {
  /** Point (i, j, k) written; answers its four shares before they are bytes (one kept record). */
  point: (i: number, j: number, k: number) => FieldPoint<number>;
  /** The field at a texture coordinate, the points about it written first where they are not yet. */
  read: FieldRead<number>;
}
/** The field written from `numbers` (the frame's, taken as they stand) and a shape. */
export function fieldTwin(head: HeroHead, block: Uint8Array, numbers: Float32Array = FIELD_NOW): FieldTwin {
  const { along, across, up } = FIELD_N;
  const h = heroLanesOf(numbers.slice());
  const rows = heroLanesOf(heroRowsOf(head));
  const read = heroReadNum(block, head.block);
  const bytes = new Uint8Array(along * across * up * 4);
  const there = new Uint8Array(along * across * up);
  const p: FieldPoint<number> = { tower: 0, anvil: 0, base: 0, over: 0 };
  const point = (i: number, j: number, k: number): FieldPoint<number> => {
    fieldPointOf(HERO_NUM, keep, i, j, k, h, rows, read, p);
    const at = (k * across + j) * along + i;
    there[at] = 1;
    bytes[at * 4] = byteOf(p.tower);
    bytes[at * 4 + 1] = byteOf(p.anvil);
    bytes[at * 4 + 2] = byteOf(p.base);
    bytes[at * 4 + 3] = byteOf(p.over);
    return p;
  };
  const out = { x: 0, y: 0, z: 0, w: 0 };
  const lane = new Float64Array(4);
  return {
    point,
    read: (u, v, w) => {
      const x = Math.min(along - 1, Math.max(0, u * along - 0.5));
      const z = Math.min(across - 1, Math.max(0, v * across - 0.5));
      const y = Math.min(up - 1, Math.max(0, w * up - 0.5));
      const i = Math.min(Math.floor(x), along - 2);
      const j = Math.min(Math.floor(z), across - 2);
      const k = Math.min(Math.floor(y), up - 2);
      lane.fill(0);
      for (let n = 0; n < 8; n++) {
        const [a, b, c] = [i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)];
        const at = (c * across + b) * along + a;
        if (there[at] === 0) point(a, b, c);
        const share = (n & 1 ? x - i : 1 - x + i) * (n & 2 ? z - j : 1 - z + j) * (n & 4 ? y - k : 1 - y + k);
        for (let q = 0; q < 4; q++) lane[q] += (share * bytes[at * 4 + q]) / 255;
      }
      out.x = lane[0];
      out.y = lane[1];
      out.z = lane[2];
      out.w = lane[3];
      return out;
    },
  };
}
