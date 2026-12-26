// The haze's arithmetic (the GPU port's pass 2, wave 1; the design's 2.2), pure, so the node tests run it as the game runs it
// and the graphs of `airHaze.ts` and `airSee.ts` are built from these very rules.
//
// How a pixel is hazed on WebGPU with our sky. Every draw into the effects' scene target writes, beside its colour and its
// motion, a third output, the see-through layer (`see`, RGBA16F, cleared to (0, 0, 0, 1)):
//   - **a solid thing** (a material three does not blend) writes its colour as ever and in the layer (0, 0, 0, ±1), the sign
//     minus in a building's rooms pass (`roomSign`), on a ship's inside wherever it is drawn (`SEE_INSIDE`, the cabin wave) and on a
//     person while the camera is inside a hull (`SEE_PERSON`), so a solid pixel of a room is known by its layer's sign;
//   - **a see-through thing** three blends normally or additively writes nought into the colour with its own alpha, so the
//     colour behind it is kept times one less its alpha (normal) or as it was (additive), and its own light into the layer,
//     premultiplied, blended over what the layer holds (`SEE_BLENDS`): the layer's colour is then every see-through thing's
//     light as the colour target would have blended it, and its alpha's size what of the solid behind gets through them;
//   - **a see-through thing of another blend** (multiply, subtract, a custom rule that is neither) keeps its colour as ever
//     and adds nothing to the layer: it is hazed with the solid behind it, the one place this is not exact.
// Row 16e: a fourth output beside the layer, its world share (`worldShareIn`): its light nought unless the material is the world's
// own see-through surface (`SEE_WORLD`, the water), what each later draw lets through taken as the layer takes it, which the clouds'
// composite takes back down to what gets through a cloud in front (`cloudLayIn`). The see-through wave: its alpha is the nearest
// see-through thing's distance, 1/d in kilometres kept by a `max` (`seeInvOf`, `seeInvStackOf`), which the composite splits the cloud
// at. The haze pass never reads it.
// Each see-through thing hazes itself at its own distance first (the scene's one fog node, `hazeFogNode`). So the haze pass
// (`GpuHazePass`) takes each pixel as the solid behind (`c`, the colour target, already times what the see-through things let
// through) and the layer (`s`): `c · T + L · |s.a| + s.rgb`, with `T` and `L` the air's at the solid's own distance (the haze
// volume to 24 km, the sky view past it), `|s.a|` the solid's light the see-through things let through, so the air in front of
// the solid is added under them and never over them; a pixel of the sky (nothing drawn: the depth's clear) is `c + s.rgb`, with what the
// shade of clouds and land keeps out of the air before it taken off `c` first (`airHaze.ts`' `skyLeft`), and a room's solid pixel seen from
// inside its building is `c + s.rgb` as it stands. A smoke in front of a far ridge is therefore hazed at its own distance, never at the
// ridge's.

import * as THREE from 'three';

/** How a material's draw goes into the see-through layer, read off the fields three keys its pipeline on. */
export type SeeKind =
  /** Not blended: writes its colour, and ±1 into the layer's alpha. */
  | 'solid'
  /** Blended over (`src · a + dst · (1 − a)`), straight alpha: nought into the colour, `rgb · a` into the layer. */
  | 'over'
  /** Blended over, its colour already times its alpha (three's premultiplied alpha, or a custom rule of one and one less alpha). */
  | 'overPremultiplied'
  /** Added (`src · a + dst`), straight: the colour kept, `rgb · a` added into the layer. */
  | 'add'
  /** Added whole (`src + dst`). */
  | 'addPremultiplied'
  /** Any other blend: its colour as three blends it, nothing into the layer. */
  | 'keep';

/** Three's own rule for whether it blends a material's colour (`motion.ts`'s `seeThrough`, `createRenderPipeline`'s). */
export function blends(m: { blending: number; transparent?: boolean }): boolean {
  return m.blending !== THREE.NoBlending && (m.blending !== THREE.NormalBlending || m.transparent !== false);
}

/** The fields of a material the see-through layer reads (all of them in three's pipeline key). */
export interface SeeFields {
  blending: number;
  transparent?: boolean;
  premultipliedAlpha?: boolean;
  blendSrc?: number;
  blendDst?: number;
  blendEquation?: number;
  colorWrite?: boolean;
}

/** How a material's draw goes into the layer (`SeeKind`). A material writing no colour is solid: it writes nothing anyway. */
export function seeKindOf(m: SeeFields): SeeKind {
  if (!blends(m as { blending: number; transparent?: boolean })) return 'solid';
  const pre = m.premultipliedAlpha === true;
  if (m.blending === THREE.NormalBlending) return pre ? 'overPremultiplied' : 'over';
  if (m.blending === THREE.AdditiveBlending) return pre ? 'addPremultiplied' : 'add';
  if (m.blending === THREE.CustomBlending && (m.blendEquation ?? THREE.AddEquation) === THREE.AddEquation) {
    const src = m.blendSrc ?? THREE.SrcAlphaFactor;
    const dst = m.blendDst ?? THREE.OneMinusSrcAlphaFactor;
    if (dst === THREE.OneMinusSrcAlphaFactor && src === THREE.SrcAlphaFactor) return 'over';
    if (dst === THREE.OneMinusSrcAlphaFactor && src === THREE.OneFactor) return 'overPremultiplied';
    if (dst === THREE.OneFactor && src === THREE.SrcAlphaFactor) return 'add';
    if (dst === THREE.OneFactor && src === THREE.OneFactor) return 'addPremultiplied';
  }
  return 'keep';
}

/**
 * Pass 3, wave 2 (maker B): the own field of a material that draws at infinity (a star, the Milky Way's band, a belt, a sky
 * body's card, SWG's painted halo beside it). Its light goes into the colour as three blends it and never into the see-through
 * layer, so it is part of the sky BEHIND the clouds, which the clouds' composite dims by what gets through the cloud (wave 1
 * laid the layer back over the cloud undimmed: bodies, stars and belts showed through a full overcast). An own field, never
 * `userData`: three's render-object key walks a material's own keys (`RenderObject.getMaterialCacheKey`, `userData` left out),
 * so a flagged draw keys its graph and pipeline apart from an unflagged one of the same fields.
 */
export const SKY_BEHIND = 'swgSkyBehind';

/** Marks a material as drawn at infinity, behind the clouds (`SKY_BEHIND`). Returns it. */
export function markSkyBehind<M extends object>(m: M): M {
  (m as Record<string, unknown>)[SKY_BEHIND] = true;
  return m;
}

/**
 * How a material's draw goes into the see-through layer (what `airSee.ts`' outputs and the layer's blend read): its blend's
 * kind (`seeKindOf`), save that a blended draw marked at infinity (`SKY_BEHIND`) is `keep` (its colour as three blends it,
 * nothing into the layer). The haze's own rule for a see-through thing still reads its blend's kind (`seeKindOf`).
 */
export function layerKindOf(m: SeeFields): SeeKind {
  const k = seeKindOf(m);
  return k !== 'solid' && (m as { swgSkyBehind?: unknown }).swgSkyBehind === true ? 'keep' : k;
}

/**
 * Row 16e (5 December, his "the world beneath it and water renders through it too easily"): the own field of a material that is
 * the world's own see-through surface (the water's bodies: seas, lakes and rivers, `waterBodies.ts`; the census in play found no
 * other piece of the ground in the layer). It goes into the see-through layer as its blend says, so the haze pass hazes
 * it at its own distance as ever, and its light goes besides into the layer's world share (`airSee.ts`' fourth output), which the
 * clouds' composite takes back down to what gets through the cloud (`cloudLayIn`), as it takes the sky and the ground: a cloud
 * in front covers the water, which reads as past every cloud (it leaves the share's alpha as it is). Every other see-through draw
 * (falls, mist, smoke, glass, rain, bolts, trails, engine flames, glows) writes nought of its light there but its distance in the
 * share's alpha (`seeInvOf`), and the composite splits the cloud at it (the see-through wave). An own field, as `SKY_BEHIND` is, so
 * three's key reads it (the marked water builds its own program, and so its own pipeline and blends).
 */
export const SEE_WORLD = 'swgSeeWorld';

/** Marks a material as the world's see-through surface, covered by a cloud in front of it (`SEE_WORLD`). Returns it. */
export function markSeeWorld<M extends object>(m: M): M {
  (m as Record<string, unknown>)[SEE_WORLD] = true;
  return m;
}

/** Whether a material is marked as the world's see-through surface (`SEE_WORLD`). */
export function isSeeWorld(m: object | null | undefined): boolean {
  return !!m && (m as { swgSeeWorld?: unknown }).swgSeeWorld === true;
}

/**
 * The cabin wave (20 December, his "the clouds tend to clip inside the cockpits too ... we may need a way to 'clip' inside vs
 * outside?"): the own field of a material that is a ship's inside, its rooms' (their furniture too) and its cockpit frame's
 * (`garage.ts`' room copies, furniture and frames, `interior.ts`' rooms of their own, `shipPaint.ts`' copies of them). Its solid
 * pixels write the layer's room sign whatever pass draws them, minus one as a
 * building's rooms pass writes it (`airSee.ts`' `roomSign`), so the clouds' march knows a ray that ends on it: while the camera is
 * inside that hull it carries no cloud (`cloudMarch.ts`' `inside`). The haze reads the sign only with the camera in a building, as
 * before. An own field, as `SKY_BEHIND` is, so three's key reads it and a marked material builds its own program (the solid's layer
 * output a constant there, the rooms' uniform elsewhere), compiled with the hull behind its loading.
 */
export const SEE_INSIDE = 'swgSeeInside';

/** Marks a material as a ship's inside (`SEE_INSIDE`). Returns it. */
export function markSeeInside<M extends object>(m: M): M {
  (m as Record<string, unknown>)[SEE_INSIDE] = true;
  return m;
}

/** Whether a material is marked as a ship's inside (`SEE_INSIDE`). */
export function isSeeInside(m: object | null | undefined): boolean {
  return !!m && (m as { swgSeeInside?: unknown }).swgSeeInside === true;
}

/**
 * The people aboard (22 December, his "small veil over players that are inside a multicrew ship inside a cloud ... I'd actually like to
 * remove it"): the own field of a material a person wears or holds. The sign is the frame's: the inside's minus one while the camera is
 * inside a hull (`SEE_HULL`), else the pass's own as every other solid's (`airSee.ts`' `solidSign`). Not `SEE_INSIDE`'s constant, which
 * would take the haze and the cloud off a person outdoors seen from a building, where both read the sign. Marked as the world adopts a
 * material, by the people's one rule (`isPersonMaterial`: a skinned mesh's, or the rack's), and on the player's stand-in hilt and rifle
 * where they are made. Its value is a word of its own because three's key writes a field's value and never its name: `true` would key a
 * rifle as a ship's wall of the same maps, the two sharing one sign.
 */
export const SEE_PERSON = 'swgSeePerson';

/** Marks a material as a person's, or a thing a person holds (`SEE_PERSON`). Returns it. */
export function markSeePerson<M extends object>(m: M): M {
  (m as Record<string, unknown>)[SEE_PERSON] = 'person';
  return m;
}

/** Whether a material is marked as a person's (`SEE_PERSON`). */
export function isSeePerson(m: object | null | undefined): boolean {
  return !!m && (m as { swgSeePerson?: unknown }).swgSeePerson === 'person';
}

/**
 * Whether the camera is inside a hull this frame: among a ship's rooms or at a cockpit's eye, and never in a building, its hangar
 * included, from which the people outdoors keep their haze (the haze reads the sign there). Written before the scene is drawn
 * (`main.ts`' `writeInsideReach`).
 */
export const SEE_HULL = { inside: false };

/** Whether a kind's own light goes into the layer (and nought into the colour), or into the colour as ever. */
export function intoLayer(k: SeeKind): boolean {
  return k === 'over' || k === 'overPremultiplied' || k === 'add' || k === 'addPremultiplied';
}

/** Whether a kind's light is its colour times its alpha (straight) or its colour as it stands (premultiplied, or not blended). */
export function timesAlpha(k: SeeKind): boolean {
  return k === 'over' || k === 'add';
}

/** Whether a kind covers what is behind it (blends over), so the layer's alpha takes one less its alpha. */
export function covers(k: SeeKind): boolean {
  return k === 'over' || k === 'overPremultiplied';
}

/**
 * A see-through thing hazed at its own distance (`hazeFogNode`'s rule), into `out` [r, g, b], from its colour `rgb` (as it
 * leaves its material, before any premultiplying), the air's transmittance `t` and added light `l` [r, g, b] at its distance:
 *   - covering (over): its light is what gets through plus the air in front, `rgb · t + l` (the blend then takes its alpha);
 *   - added: light only, so only what gets through, `rgb · t`;
 *   - any other (a multiply): faded toward no effect at all, `1 − (1 − rgb) · t`;
 *   - solid: `rgb · t + l`, which only a solid hazing itself takes (Effects off, or a scene target with no layer).
 */
export function hazeOwnIn(kind: SeeKind, rgb: ArrayLike<number>, t: number, l: ArrayLike<number>, out: Float64Array | number[]): void {
  for (let i = 0; i < 3; i++) {
    if (kind === 'add' || kind === 'addPremultiplied') out[i] = rgb[i] * t;
    else if (kind === 'keep') out[i] = 1 - (1 - rgb[i]) * t;
    else out[i] = rgb[i] * t + l[i];
  }
}

/**
 * One pixel of the haze pass, into `out` [r, g, b]: `c` the colour target (the solid behind, times what see-through things let
 * through), `s` the layer [r, g, b, a], `t` and `l` the air's at the solid's distance; `hazed` false for the sky and a room's
 * solid pixel from inside its building, which take `c + s.rgb` alone. The sky's `c` is handed in as the shade in the air leaves it
 * (`airHaze.ts`' `skyLeft`), which is as it was drawn where nothing stands in the sun's way.
 */
export function hazePixelIn(c: ArrayLike<number>, s: ArrayLike<number>, t: number, l: ArrayLike<number>, hazed: boolean, out: Float64Array | number[]): void {
  const through = Math.abs(s[3]);
  for (let i = 0; i < 3; i++) out[i] = hazed ? c[i] * t + l[i] * through + s[i] : c[i] + s[i];
}

/**
 * The same pixel drawn the old way, every layer straight into one colour (a reference for the test): `solid` the solid
 * behind (its own light), then each see-through layer in draw order, each hazed at its own distance (`hazeOwnIn`) and blended
 * as three would. The haze pass of the layer must equal this wherever no `keep` kind is drawn.
 */
export function referencePixelIn(
  solid: ArrayLike<number>,
  solidT: number,
  solidL: ArrayLike<number>,
  hazed: boolean,
  layers: readonly { kind: SeeKind; rgb: ArrayLike<number>; a: number; t: number; l: ArrayLike<number> }[],
  out: Float64Array | number[],
): void {
  const own = [0, 0, 0];
  for (let i = 0; i < 3; i++) out[i] = hazed ? solid[i] * solidT + solidL[i] : solid[i];
  for (const ly of layers) {
    hazeOwnIn(ly.kind, ly.rgb, ly.t, ly.l, own);
    for (let i = 0; i < 3; i++) {
      // The light the layer leaves: straight kinds times their alpha; three's premultiplied alpha multiplies after the fog.
      const src = ly.kind === 'keep' ? own[i] : own[i] * ly.a;
      if (ly.kind === 'over' || ly.kind === 'overPremultiplied') out[i] = src + out[i] * (1 - ly.a);
      else if (ly.kind === 'add' || ly.kind === 'addPremultiplied') out[i] = src + out[i];
      else out[i] = out[i] * own[i];
    }
  }
}

/**
 * The layer and colour target a stack of see-through draws leaves over a solid, as the GPU's blends would (a reference for
 * the test, and the rule `SEE_BLENDS` writes): into `c` [r, g, b] (starting as the solid's own light) and `s` [r, g, b, a]
 * (starting at (0, 0, 0, ±1), the solid's write).
 */
export function layerStackIn(
  layers: readonly { kind: SeeKind; rgb: ArrayLike<number>; a: number; t: number; l: ArrayLike<number> }[],
  c: Float64Array | number[],
  s: Float64Array | number[],
): void {
  const own = [0, 0, 0];
  for (const ly of layers) {
    hazeOwnIn(ly.kind, ly.rgb, ly.t, ly.l, own);
    if (ly.kind === 'over' || ly.kind === 'overPremultiplied') {
      // Colour: nought times its alpha plus what is there times one less it. Layer: its light plus what is there times one
      // less its alpha, and its alpha's size likewise.
      for (let i = 0; i < 3; i++) {
        c[i] = c[i] * (1 - ly.a);
        s[i] = own[i] * ly.a + s[i] * (1 - ly.a);
      }
      s[3] = s[3] * (1 - ly.a);
    } else if (ly.kind === 'add' || ly.kind === 'addPremultiplied') {
      for (let i = 0; i < 3; i++) s[i] = own[i] * ly.a + s[i];
    } else {
      for (let i = 0; i < 3; i++) c[i] = c[i] * own[i];
    }
  }
}

/**
 * Row 16e: the layer's world share's light a stack of see-through draws leaves, as the GPU's blends would (a reference for the test,
 * and the rule `airSee.ts`' fourth output writes with its blends, `SEE_WORLD_BLENDS`), into `w` [r, g, b] (starting at nought, a
 * solid's write): each draw's output into the layer with its light taken to nought unless it is the world's (`world`), blended as the
 * layer blends it. So the share is the world's light as the layer holds it, already times what every draw in front of it lets
 * through, and the layer less the share is exactly what is not the world's. (Its alpha is the see-through wave's, `seeInvStackOf`.)
 */
export function worldShareIn(
  layers: readonly { kind: SeeKind; rgb: ArrayLike<number>; a: number; t: number; l: ArrayLike<number>; world?: boolean }[],
  w: Float64Array | number[],
): void {
  const own = [0, 0, 0];
  for (const ly of layers) {
    hazeOwnIn(ly.kind, ly.rgb, ly.t, ly.l, own);
    const mine = ly.world === true ? 1 : 0;
    if (ly.kind === 'over' || ly.kind === 'overPremultiplied') {
      for (let i = 0; i < 3; i++) w[i] = own[i] * ly.a * mine + w[i] * (1 - ly.a);
    } else if (ly.kind === 'add' || ly.kind === 'addPremultiplied') {
      for (let i = 0; i < 3; i++) w[i] = own[i] * ly.a * mine + w[i];
    }
  }
}

// ---------------------------------------------------------------- the see-through wave: a distance for the layer

/**
 * The see-through wave (20 December, his "theed's waterfalls are visible through all cloud layers"): a see-through draw stands for its
 * distance in the world share's alpha (`seeInvOf`) only where it covers, or adds, more than this share of its pixel: a hundredth, so a
 * sprite's black corners and a glow's last faint rim never take a pixel's distance from a farther thing that shows there.
 */
export const SEE_DIST_LEAST = 0.01;

/** ...and its distance held to this many metres at least (5 cm: its 1/d in kilometres then 20,000 at most, well inside a half float). */
export const SEE_DIST_NEAREST_M = 0.05;

/**
 * How much of its pixel a see-through draw stands for (`r`, `g`, `b`, `a` its output as it leaves its material, as the layer reads it):
 * an over kind's alpha, what it covers; an added kind's brightest channel times its alpha (straight) or alone (premultiplied: its light
 * already times its alpha), what it adds, as the motion's reactive mark reads a glow (`motion.ts`' `reactiveOf`). Nought for a kept kind.
 */
export function seeCoverOf(kind: SeeKind, r: number, g: number, b: number, a: number): number {
  if (covers(kind)) return a;
  if (!intoLayer(kind)) return 0;
  const bright = Math.max(r, Math.max(g, b));
  return kind === 'add' ? bright * a : bright;
}

/**
 * What a see-through draw that is not the world's writes into the world share's alpha (`airSee.ts`' `SeeWorldNode`, the same rule):
 * its 1/d in kilometres, `d` its own distance in metres (the one the haze hazes it at, `hazeFogNode`'s), held to `SEE_DIST_NEAREST_M`
 * at least, where it stands for more than `SEE_DIST_LEAST` of its pixel (`seeCoverOf`), else nought, which reads as past every cloud.
 * The share keeps the larger of what is there and this (a `max` blend), so its alpha is the nearest such draw's.
 */
export function seeInvOf(kind: SeeKind, r: number, g: number, b: number, a: number, d: number): number {
  return seeCoverOf(kind, r, g, b, a) > SEE_DIST_LEAST ? 1000 / Math.max(d, SEE_DIST_NEAREST_M) : 0;
}

/**
 * The world share's alpha a stack of see-through draws leaves, as the GPU's blends would (a reference for the tests): cleared to
 * nought and a solid's write nought; each draw that is not the world's, its output its own light hazed at its own distance
 * (`hazeOwnIn`; times its alpha where three premultiplies it) at `d` metres, kept by the larger (`seeInvOf`); the world's own draws (the
 * water) leave it as it is. Nought where nothing see-through stands for its pixel or only the water.
 */
export function seeInvStackOf(layers: readonly { kind: SeeKind; rgb: ArrayLike<number>; a: number; t: number; l: ArrayLike<number>; world?: boolean; d: number }[]): number {
  const own = [0, 0, 0];
  let inv = 0;
  for (const ly of layers) {
    if (ly.world === true || !intoLayer(ly.kind)) continue;
    hazeOwnIn(ly.kind, ly.rgb, ly.t, ly.l, own);
    const p = ly.kind === 'overPremultiplied' || ly.kind === 'addPremultiplied' ? ly.a : 1;
    const x = seeInvOf(ly.kind, own[0] * p, own[1] * p, own[2] * p, ly.a, ly.d);
    if (x > inv) inv = x;
  }
  return inv;
}

/**
 * The clouds' composite laying a cloud over one pixel (`cloudMarch.ts`' composite, its last lines, the same sums in the same order),
 * into `out` [r, g, b]: `c` the haze pass's picture (the hazed solid with the layer over it), `s` the layer [r, g, b, a], `w` its world
 * share's light, `tc` what gets through the cloud, `cloud` the cloud's own light, hazed, and `front` the share of the cloud in front of
 * the nearest see-through thing (`cloudTune.ts`' `seeFrontOf`, from the share's alpha).
 *   - Row 16e's sum (`laid`): the solid (`c − s`, never under nought) times what gets through, the cloud, the layer over it, and the
 *     world's share of the layer taken back down to what gets through (`− w · (1 − tc)`): the water's remaining share of its light is
 *     `tc`, the sky's and the ground's.
 *   - The see-through wave, less two terms. The cloud behind the thing (`1 − front` of it) covered by what the layer covers
 *     (`1 − |s.a|`), left out where the water is in the layer (`w` above nought, the check's A16 way (ii): a rain streak or a canopy
 *     over a cloud over water cuts nothing, today's sum there); and the layer's light that is not the world's (`s − w`) taken down to
 *     what gets through the cloud's front share (`front · (1 − tc)`).
 * A thing wholly in front (`front` 0) lies over the cloud and covers it by its own opacity; one wholly behind (`front` 1) is seen
 * through it as the solid is. Where nothing see-through is drawn (`s` (0, 0, 0, ±1), `w` nought) or the water alone (`s` its light,
 * `w` the same) both terms are nought and the sum is row 16e's to the bit, whatever `front` is.
 *
 * Small fixes 2, item 4: `under`, the camera below the water's surface (the composite's CT.w). The water's sheet then stands between the
 * eye and every cloud, so where the water is in the layer (`w` above nought) it is a see-through thing wholly in front: its share is read
 * as none (its light not taken down by the cloud, its cover counted) and `front` is nought. Over the sky with the water alone that is the
 * order-correct `Lw + (1 − a)(sky · tc + cloud)`: the cloud seen through the sheet as the sky is. False (above water), the sum as before.
 */
export function cloudLayIn(c: ArrayLike<number>, s: ArrayLike<number>, w: ArrayLike<number>, tc: number, cloud: ArrayLike<number>, front: number, out: Float64Array | number[], under = false): void {
  const sunk = under && w[0] + w[1] + w[2] > 0;
  const w0 = sunk ? 0 : w[0];
  const w1 = sunk ? 0 : w[1];
  const w2 = sunk ? 0 : w[2];
  const fr = sunk ? 0 : front;
  const cover = w0 + w1 + w2 > 0 ? 0 : 1 - Math.abs(s[3]);
  for (let i = 0; i < 3; i++) {
    const wi = i === 0 ? w0 : i === 1 ? w1 : w2;
    const solid = Math.max(c[i] - s[i], 0);
    const laid = solid * tc + cloud[i] + s[i] - wi * (1 - tc);
    out[i] = laid - cloud[i] * ((1 - fr) * cover) - (s[i] - wi) * (fr * (1 - tc));
  }
}

// ---------------------------------------------------------------- distances

/** The view distance (metres, along the view's axis) a depth texel stands for, three's perspective, reversed or not. */
export function viewZOfDepth(d: number, near: number, far: number, reversed: boolean): number {
  return reversed ? (near * far) / (near + d * (far - near)) : (near * far) / (far - d * (far - near));
}

/** Whether a depth texel is the clear: nothing solid was drawn there (the sky). */
export function isSkyDepth(d: number, reversed: boolean): boolean {
  return reversed ? d <= 0 : d >= 1;
}

/**
 * The distance from the eye (metres) of a point at view depth `z` seen at normalised device place (`nx`, `ny`), for a view
 * whose half-extents at unit depth are `tx` and `ty` (`tanHalfFov`): the ray's length to that depth.
 */
export function rayDistance(z: number, nx: number, ny: number, tx: number, ty: number): number {
  const x = nx * tx;
  const y = ny * ty;
  return z * Math.sqrt(1 + x * x + y * y);
}

/**
 * The haze past the volume's reach (`HAZE_REACH_M`), into `out` [r, g, b, t]: at the reach the volume's `l` and `t`; past it
 * the clear air's transmittance falls on at the reach's own rate, `clear^(d / reach)`, and the added light goes on toward the sky view's
 * radiance in that direction (`sky`) as the light behind it is lost, `l + (sky - l) (1 - clear^(d / reach - 1))`, which is the reach's at
 * the reach and the sky itself at an endless distance. Nearer than the reach it is the volume's as it stands. `murk` is what the murk of
 * the places along the way lets through (1 with none): it lies before the reach and takes nothing more past it, and `sky` is the sky seen
 * through it. The card's own is `airHaze.ts`' `airBeyond`.
 */
export function hazeBeyondIn(d: number, reach: number, l: ArrayLike<number>, t: number, sky: ArrayLike<number>, out: Float64Array | number[], murk = 1): void {
  if (!(d > reach)) {
    out[0] = l[0];
    out[1] = l[1];
    out[2] = l[2];
    out[3] = t;
    return;
  }
  // Held off nought: in thick murk nothing at all is left at the reach.
  const clear = Math.min(Math.max(t / Math.max(murk, 1e-6), 1e-6), 1);
  const lost = 1 - Math.pow(clear, d / reach - 1);
  for (let i = 0; i < 3; i++) out[i] = l[i] + (sky[i] - l[i]) * lost;
  out[3] = murk * Math.pow(clear, d / reach);
}
