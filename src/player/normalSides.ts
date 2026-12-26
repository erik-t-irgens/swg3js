// A normal map a recipe picks, as the two sides of its slope alone: the form a packed model's own normal map has on the card
// (`src/world/packedPictures.ts`), so putting one in the other's place changes no program. Two bytes a point where the points take four.
//
// The height is worked out of the two sides again as the map is read, so they are taken from the whole step: a mean of unlike
// normals is short, and its sides kept short would lie flatter far away. That is also why the smaller sizes are made here and not
// by the card, which would take the mean of the sides alone. Both are what the converter does (`tools/swg/packedPicture.mjs`), and
// `dyeRender.test.ts` holds the two to each other. Pure, and it imports nothing: the characters' worker runs it.

/** A normal map's sides, red and green, every size of it, the largest first. */
export interface NormalSides {
  width: number;
  height: number;
  sides: Uint8Array<ArrayBuffer>[];
}

/** One size's sides, a normal that points into the surface laid along it. */
function sidesOf(rgba: Uint8Array | Uint8ClampedArray, points: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(points * 2);
  for (let i = 0; i < points; i++) {
    const x = rgba[i * 4] / 127.5 - 1;
    const y = rgba[i * 4 + 1] / 127.5 - 1;
    const z = Math.max(0, rgba[i * 4 + 2] / 127.5 - 1);
    const long = Math.sqrt(x * x + y * y + z * z);
    const whole = long > 1e-6 ? 127.5 / long : 0;
    out[i * 2] = Math.round(127.5 + x * whole);
    out[i * 2 + 1] = Math.round(127.5 + y * whole);
  }
  return out;
}

/** The next smaller size of a normal map as points: each the mean of four. */
function half(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  const right = width > 1 ? 4 : 0;
  const down = height > 1 ? width * 4 : 0;
  let q = 0;
  for (let y = 0; y < h; y++) {
    let p = y * 2 * width * 4;
    for (let x = 0; x < w; x++, p += 8, q += 4) for (let k = 0; k < 3; k++) out[q + k] = (rgba[p + k] + rgba[p + right + k] + rgba[p + down + k] + rgba[p + down + right + k] + 2) >> 2;
  }
  return out;
}

/** A normal map of three channels (`decodeNormalMap`'s, four bytes a point) as its sides, with every smaller size. */
export function normalSides(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): NormalSides {
  const sides: NormalSides['sides'] = [];
  let [from, w, h] = [rgba, width, height];
  for (;;) {
    sides.push(sidesOf(from, w * h));
    if (w === 1 && h === 1) return { width, height, sides };
    const [nw, nh] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
    from = half(from, w, h, nw, nh);
    [w, h] = [nw, nh];
  }
}
