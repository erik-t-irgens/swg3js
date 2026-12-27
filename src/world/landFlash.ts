// The land lit by lightning: the scene's own sky light lifted for the frames a flash stands (`FLASH_LAND`, `src/sky/clouds/cloudFlash.ts`), and no light added to the scene.
//
// It goes in for the picture alone. `World.flashIn` lifts it when everything that reads the scene's lights has read them (the eye, the clouds, the sky's capture, the rain, the
// wet ground), and `World.flashDrawn` puts back the very numbers that stood, right after the scene is drawn and before the effects read the lights. So nothing keeps a flash.
//
//   - It comes from all round and from the storm's side as well, or a lit wall and its roof are one flat grey: part of it goes into the scene's second light, which is leaned
//     toward the flash by as much as that part outshines what the light held. Where that light is a second sun over the horizon all of it comes from all round.
//   - A building's rooms are lit by their own lights and never by this one, so a flash shows in one only through its ways out. A ship's rooms are: `closed` puts it out there.
//   - Leaves and grass take no light of the scene: they show the client's own sum of bytes (`cardLight.ts`). So that sum is raised with it, by as many times as the land's
//     light is, and a bush does not stand black in lit grass.
//   - Under water it dies with the depth, and past `deep` nothing of it is left. Where the clouds are not drawn, and in space, the world asks for none.
//   - By how much, on level ground: as much as `times` the light that lies there by night, and never more than `whole` in all, which is little of a day's. A real flash is
//     thousands of times a moonlit night's light and a few hundredths of an overcast noon's; the picture's own eye stands open for the night, so the first is held to what the
//     picture can show as bright.
//
// The lights are handed by the numbers they are read by, and nothing is made in a frame.
import { EYE_FRAME } from '../sky/exposure/eyeMath.ts';
import { UNDERWATER_SPECK_TUNE } from './underwaterSpecks.ts';

/** A light as this reads and writes it: three's hemisphere light has both colours, a directional one the first. */
export interface FlashLitLight {
  intensity: number;
  color: { r: number; g: number; b: number };
  groundColor?: { r: number; g: number; b: number };
}

/** Three numbers of a place, or of a colour as `cardLight.ts` keeps its rows. */
interface Row {
  x: number;
  y: number;
  z: number;
}
/** The scene's second light, which shines from its place toward its target's. */
export interface FlashLeantLight extends FlashLitLight {
  readonly position: Row;
  readonly target: { readonly position: Readonly<Row> };
}
/** The leaves' and the grass's light, bytes over 255 (`CARD_LIGHT_UNIFORMS`): what lies on every side of a leaf, which the flash is added to, and what lies square to the sun. */
export interface FlashLitLeaves {
  readonly ambient: Row;
  readonly tangent: Row;
}

export const LAND_FLASH = {
  /** The most a flash at its whole lays on level ground, scene units (a clear noon's is some 4). */
  whole: 0.15,
  /** And how many times the light that lies there already it may be, where that is little. */
  times: 7,
  /** How much of what falls on level ground comes from the storm's side, and how far over the flash itself that side is taken (a share of the way there): the cloud's whole underside is lit, not a point. */
  side: 0.6,
  over: 0.6,
  /** How much of it comes up from the ground again, onto what faces down. */
  ground: 0.35,
  /** How deep the sea lets it: what is left falls by the length daylight falls by there (`UNDERWATER_SPECK_TUNE.lightDepth`), and is nought past so many times that. */
  deep: 3,
  /** Its light, linear: a paler white than in the storm (`FLASH_FIXED`), where only a cloud stands in that colour; a whole land in it would be a blue one. */
  r: 0.86,
  g: 0.93,
  b: 1,
} as const;

/** What the world hands it each frame (fields: no number crosses a call). */
export const LAND_FLASH_IN = {
  /** How strong the flash is at the camera (`FLASH_LAND[0]`). */
  share: 0.5,
  /** The sine of the main light's height, and how deep under a water's surface the camera is, metres (nought or less: in the air). */
  sunUp: 0.5,
  depth: 0.5,
  /** Nought, or one where the camera is among a ship's closed rooms. */
  closed: 0,
  /** The way from the camera to the flash, a unit way (`FLASH_LAND[1]` to `[3]`), and whether the second light may lean toward it (nought where it is a sun of its own). */
  wayX: 0.5,
  wayY: 0.5,
  wayZ: 0.5,
  leans: 1,
};

/** The scene's light by which the land is lit, lifted by a flash and put back. */
export class LandFlash {
  /** Whether the lights stand lifted now. */
  lifted = false;
  /** The lights' numbers as they stood: the sky light's intensity, its sky's colour, its ground's; the leaves' ambient; the second light's intensity, colour and place. */
  private readonly was = new Float64Array(17);

  /** The flash of `LAND_FLASH_IN` into the sky light `hemi`, the second light `fill` and the `leaves`' own; `sun` the main light, read to know how bright the land is. */
  lift(hemi: FlashLitLight, sun: FlashLitLight, fill: FlashLeantLight, leaves: FlashLitLeaves): void {
    const I = LAND_FLASH_IN;
    const F = LAND_FLASH;
    const share = I.share;
    if (!(share > 0)) return;
    // The eye measures the picture this flash is in, and would close at it and leave the night dark behind it: it stands still for as long as the flash does (`EYE_FRAME`,
    // written before the scene by `eyeFrameRun`, read by the card after it).
    EYE_FRAME.dtUs = 0;
    if (I.closed > 0.5) return;
    const c = hemi.color;
    const g = hemi.groundColor!;
    const s = sun.color;
    const h = hemi.intensity;
    // What lies on level ground now, and what the flash lays on it: the lesser of the two by a smooth rule, so no hour has a corner in it.
    let lies = h * (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
    if (I.sunUp > 0) lies += I.sunUp * sun.intensity * (0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b);
    const night = Math.max(1e-9, F.times * lies);
    let add = (share * (night * F.whole)) / (night + F.whole);
    if (I.depth > 0) {
      const sea = UNDERWATER_SPECK_TUNE.lightDepth;
      if (I.depth > sea * F.deep) return;
      add *= Math.exp(-I.depth / sea);
    }
    const w = this.was;
    w[0] = h;
    w[1] = c.r;
    w[2] = c.g;
    w[3] = c.b;
    w[4] = g.r;
    w[5] = g.g;
    w[6] = g.b;
    // (A byte goes about as the root of the light it shows.)
    const l = leaves.ambient;
    const t = leaves.tangent;
    w[7] = l.x;
    w[8] = l.y;
    w[9] = l.z;
    const leaf = (0.2126 * (l.x + t.x) + 0.7152 * (l.y + t.y) + 0.0722 * (l.z + t.z)) * (Math.sqrt(1 + add / Math.max(lies, 1e-9)) - 1);
    l.x += leaf * F.r;
    l.y += leaf * F.g;
    l.z += leaf * F.b;
    this.lifted = true;
    const f = fill.color;
    const p = fill.position;
    w[10] = fill.intensity;
    w[11] = f.r;
    w[12] = f.g;
    w[13] = f.b;
    w[14] = p.x;
    w[15] = p.y;
    w[16] = p.z;
    // The storm's side of it, by the way to the flash raised a little; as much of it as level ground is to have, since a low light falls flat on that.
    const wy = I.wayY + F.over;
    if (I.leans > 0.5 && wy > 0.1) {
      const wide = 1 / Math.sqrt(I.wayX * I.wayX + wy * wy + I.wayZ * I.wayZ);
      const side = (add * F.side) / Math.max(wy * wide, 0.35);
      add *= 1 - F.side;
      const o = fill.target.position;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const dz = p.z - o.z;
      const far = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
      // (The two lights become the one that lights every way that both see as they would together.)
      const i = fill.intensity;
      const stood = (i * (0.2126 * f.r + 0.7152 * f.g + 0.0722 * f.b)) / far;
      const flash = side * wide;
      const x = dx * stood + I.wayX * flash;
      const y = dy * stood + wy * flash;
      const z = dz * stood + I.wayZ * flash;
      const long = far / Math.max(1e-12, Math.sqrt(x * x + y * y + z * z));
      p.x = o.x + x * long;
      p.y = o.y + y * long;
      p.z = o.z + z * long;
      f.r = f.r * i + side * F.r;
      f.g = f.g * i + side * F.g;
      f.b = f.b * i + side * F.b;
      fill.intensity = 1;
    }
    // The light's intensity stays its own (its colours carry the flash) but where it is nought, which lets no colour through.
    let k = h;
    if (!(h > 1e-6)) {
      k = 1;
      hemi.intensity = 1;
      c.r = 0;
      c.g = 0;
      c.b = 0;
      g.r = 0;
      g.g = 0;
      g.b = 0;
    }
    const a = add / k;
    c.r += a * F.r;
    c.g += a * F.g;
    c.b += a * F.b;
    const b = a * F.ground;
    g.r += b * F.r;
    g.g += b * F.g;
    g.b += b * F.b;
  }

  /** The lights and the leaves' as they stood, to the bit. */
  drop(hemi: FlashLitLight, fill: FlashLeantLight, leaves: FlashLitLeaves): void {
    if (!this.lifted) return;
    this.lifted = false;
    const w = this.was;
    const c = hemi.color;
    const g = hemi.groundColor!;
    hemi.intensity = w[0];
    c.r = w[1];
    c.g = w[2];
    c.b = w[3];
    g.r = w[4];
    g.g = w[5];
    g.b = w[6];
    const l = leaves.ambient;
    l.x = w[7];
    l.y = w[8];
    l.z = w[9];
    const f = fill.color;
    const p = fill.position;
    fill.intensity = w[10];
    f.r = w[11];
    f.g = w[12];
    f.b = w[13];
    p.x = w[14];
    p.y = w[15];
    p.z = w[16];
  }
}
