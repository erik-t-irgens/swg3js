// Sky exporter: the client's per-planet environment (terrain/environment/<planet>.iff, FORM ENVM:
// sun, moons, extra celestials, stars, skybox, time lock) and its environment table
// (datatables/environment/<planet>.iff: one row per environment family and weather with the
// gradient sky texture, cloud layers, the colour ramp image, fog and the reflection cube maps)
// become <pack>/sky.json plus PNGs under <pack>/sky/.
//
// The colour ramp is a 256 x 8 (or 10) 32-bit image indexed by time of day: rows are ambient
// (alpha: celestial alpha), main light (alpha: scale), specular, fill, bounce, clear colour
// (alpha: sun and moon alpha), fog (alpha: star alpha), shadow, then back and tangent light.
// basename by the Windows rules, which split on both slashes on every machine: an archive's paths name their folders
// with a backslash, which node's own basename keeps on a Mac (see particle.mjs).
import { join, win32 } from 'node:path';
const { basename } = win32;
import { mkdirSync, writeFileSync } from 'node:fs';
import { decodeDds, decodeDdsCube, isDdsCube } from './dds.mjs';
import { decodeTga } from './tga.mjs';
import { encodePng } from './png.mjs';
import { isForm, parseIff } from './iff.mjs';
import { parseDatatable } from './datatable.mjs';

/** Sequential reader over a chunk's bytes. */
class Cursor {
  constructor(buf) {
    this.buf = buf;
    this.o = 0;
  }
  string() {
    let end = this.o;
    while (end < this.buf.length && this.buf[end] !== 0) end++;
    const s = this.buf.toString('latin1', this.o, end);
    this.o = end + 1;
    return s;
  }
  f32() {
    const v = this.buf.readFloatLE(this.o);
    this.o += 4;
    return v;
  }
  i32() {
    const v = this.buf.readInt32LE(this.o);
    this.o += 4;
    return v;
  }
  u8() {
    return this.buf[this.o++];
  }
  vec3() {
    return [this.f32(), this.f32(), this.f32()];
  }
  get left() {
    return this.buf.length - this.o;
  }
}

/** Mirror an RGBA image horizontally in place. */
export function mirrorX(rgba, width, height) {
  const row = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    const o = y * width * 4;
    row.set(rgba.subarray(o, o + width * 4));
    for (let x = 0; x < width; x++) rgba.set(row.subarray((width - 1 - x) * 4, (width - x) * 4), o + x * 4);
  }
}

/** An RGBA image at half the size, each output texel the mean of a 2x2 block. */
export function halve(img) {
  const w = Math.max(1, img.width >> 1);
  const h = Math.max(1, img.height >> 1);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        const i0 = ((y * 2) * img.width + x * 2) * 4 + c;
        const i1 = i0 + 4;
        const i2 = i0 + img.width * 4;
        const i3 = i2 + 4;
        out[(y * w + x) * 4 + c] = (img.rgba[i0] + img.rgba[i1] + img.rgba[i2] + img.rgba[i3] + 2) >> 2;
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

/**
 * A DDS cube map as six RGBA faces in the game's order (+X -X +Y -Y +Z -Z), converted to the
 * game's mirrored X axis (the two X faces swapped, every face flipped horizontally), alpha made
 * opaque, and halved until no wider than `max`. Throws when the file is not a cube map.
 *
 * The sky and the water both write their cubes through this, so a reflection map means the same
 * thing whichever command wrote it.
 * Returns { faces: [{ suffix, img }], size, source }.
 */
export function cubeFaces(bytes, max) {
  if (!isDdsCube(bytes)) throw new Error('not a cube map');
  const { faces } = decodeDdsCube(bytes);
  const order = [1, 0, 2, 3, 4, 5];
  const names = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  const out = [];
  for (let i = 0; i < 6; i++) {
    let img = faces[order[i]];
    while (img.width > max) img = halve(img);
    mirrorX(img.rgba, img.width, img.height);
    for (let k = 3; k < img.rgba.length; k += 4) img.rgba[k] = 255;
    out.push({ suffix: names[i], img });
  }
  return { faces: out, size: Math.min(max, faces[0].width), source: faces[0].width };
}

/**
 * The stage a `GSCL` chunk's flag names (pass 2, wave 4b): Endor's late environment file carries three, flags 2, 4 and 8, one
 * a construction stage of the same body (`moon_deathstar1` to `3`), which the server's state chose; the game picks stage 1 by
 * default. A flag that is not one bit of those three is stage 0 (unknown), kept with its number.
 */
export function heldStageOf(flag) {
  return flag === 2 ? 1 : flag === 4 ? 2 : flag === 8 ? 3 : 0;
}

/**
 * The client environment file (FORM ENVM 0000) as plain data, or null when the planet has none.
 *
 * `GSCL` (pass 2, wave 4b; only Endor's late file has any) is a celestial body exactly as `CELS` is (its shader, size, glow
 * and glow size, yaw, pitch, the pitch's direction and the cycle's seconds) with one int32 more, a flag of one bit that a
 * state of the server chose among them: read raw over Endor's file, each of its three chunks is 56 bytes, the name and 29
 * more (`heldStageOf`). Kept apart as `held`, since it is not shown by the clock as the celestials are.
 */
export function parseEnvironmentFile(root) {
  if (!isForm(root) || root.type !== 'ENVM') return null;
  const v = root.children.find(isForm);
  const out = { sun: null, supplementalSun: null, moon: null, supplementalMoon: null, celestials: [], held: [], stars: null, nightSky: null, timeLock: null, skybox: null, distant: [] };
  const celestial = (c) => ({ shader: c.string(), size: c.f32(), glowShader: c.string(), glowSize: c.f32() });
  const distant = (form, planet) => {
    const chunk = form.children.find((x) => !isForm(x));
    if (!chunk) return null;
    const c = new Cursor(chunk.data);
    const d = { appearance: c.string(), direction: c.vec3(), orientation: [c.f32(), c.f32(), c.f32()], haloRoll: 0, haloScale: 1, infinite: false, flag: 0, planet };
    if (planet) {
      d.haloRoll = c.f32();
      d.haloScale = c.f32();
    }
    d.infinite = c.u8() !== 0;
    if (!planet && c.left >= 4) d.flag = c.i32();
    return d;
  };
  for (const ch of v?.children ?? []) {
    if (isForm(ch)) {
      if (ch.type === 'DIST') out.distant.push(distant(ch, false));
      else if (ch.type === 'PLAN') out.distant.push(distant(ch, true));
      continue;
    }
    const c = new Cursor(ch.data);
    switch (ch.tag) {
      case 'NSKY':
        out.nightSky = c.string();
        break;
      case 'STAR':
        out.stars = { colorRamp: c.string(), count: c.i32() };
        break;
      case 'SUN ':
        out.sun = celestial(c);
        break;
      case 'SSUN':
        out.supplementalSun = { ...celestial(c), yaw: c.f32(), pitch: c.f32() };
        break;
      case 'MOON':
        out.moon = celestial(c);
        break;
      case 'SMOO':
        out.supplementalMoon = { ...celestial(c), yaw: c.f32(), pitch: c.f32() };
        break;
      case 'CELS':
        out.celestials.push({ ...celestial(c), yaw: c.f32(), pitch: c.f32(), pitchDirection: c.f32(), cycleTime: c.f32() });
        break;
      case 'GSCL': {
        const h = { ...celestial(c), yaw: c.f32(), pitch: c.f32(), pitchDirection: c.f32(), cycleTime: c.f32() };
        const flag = c.left >= 4 ? c.i32() : 0;
        out.held.push({ ...h, flag, stage: heldStageOf(flag) });
        break;
      }
      case 'TLOK':
        out.timeLock = { locked: c.u8() !== 0, time: c.f32() };
        break;
      case 'SKYB':
        out.skybox = { cubeMap: c.u8() !== 0, mask: c.string() };
        break;
      default:
        break;
    }
  }
  out.distant = out.distant.filter(Boolean);
  return out;
}

/** A picture's SWG name, no folder and no extension (`shader/moon_deathstar1.sht` is `moon_deathstar1`). */
export function pictureName(path) {
  const p = String(path ?? '').replace(/\\/g, '/');
  return p.slice(p.lastIndexOf('/') + 1).replace(/\.[a-z0-9]+$/i, '').toLowerCase();
}

/**
 * SWG's own sky pictures every player's archives hold that no environment of theirs names (pass 2, wave 4b; the sky sweep of
 * 21 November, `A:\swg3js\imported\swg-sky-sweep\sweep.md`), converted once into the shared sky pack (`<out>/sky/`, beside
 * the worlds' packs, with `pictures.json` listing them) by the `sky` command, so a body any world holds (`held`) and the space
 * body viewer's placeholders can name them. `use` says what each is for; every one is SOE's (retail or late), none Legends'.
 */
export const SKY_PICTURES = [
  { name: 'moon_deathstar1', use: 'held', what: "Endor's Death Star, stage 1: half built, its skeleton showing (GSCL flag 2)" },
  { name: 'moon_deathstar2', use: 'held', what: "Endor's Death Star, stage 2: a whole grey sphere (GSCL flag 4)" },
  { name: 'moon_deathstar3', use: 'held', what: "Endor's Death Star, stage 3: breaking up in fire and cloud (GSCL flag 8)" },
  { name: 'moon_deathstar', use: 'held', what: 'the Death Star near complete (named by its own shader alone)' },
  { name: 'cels_moncal_cruiser', use: 'held', what: 'a Mon Cal cruiser seen from above (named by no environment)' },
  { name: 'cels_star_destroyer', use: 'held', what: 'a Star Destroyer from below (three heroic skies hang it)' },
  { name: 'moon_taan', use: 'fallback', what: "Taanab's moon, by its name" },
  { name: 'cels_earth_01', use: 'fallback', what: 'a pale blue cloudy world, crescent-lit (Selonia, Drall)' },
  { name: 'pln_ice_planetoid_main', use: 'fallback', what: "an icy white surface (Hoth's moons, Yavin 8)" },
  { name: 'pln_lok_mask', use: 'fallback', what: "Lok's mask layer, unused by its space picture" },
  { name: 'pln_lok_detail_02', use: 'fallback', what: "Lok's second detail layer, unused by its space picture" },
];

/** The shared sky pack's list's version (`pictures.json`). */
export const SKY_PICTURES_VERSION = 1;

/**
 * The shared sky pack: every picture of `SKY_PICTURES` the archives hold, as a PNG under `<root>/sky/` (alpha kept, held to
 * 1024 wide), and `<root>/sky/pictures.json` naming each with its size and use. Answers what was written and what was not.
 */
export function exportSkyPictures(vfs, root, { log = console.error, late = null } = {}) {
  const dir = join(root, 'sky');
  mkdirSync(dir, { recursive: true });
  const pictures = {};
  const missing = [];
  for (const p of SKY_PICTURES) {
    const path = `texture/${p.name}.dds`;
    if (!vfs.has(path)) {
      missing.push(p.name);
      continue;
    }
    try {
      let img = decodeDds(vfs.read(path));
      while (img.width > 1024 || img.height > 1024) img = halve(img);
      const file = `${p.name}.png`;
      writeFileSync(join(dir, file), encodePng(img.width, img.height, img.rgba));
      pictures[p.name] = { file, width: img.width, height: img.height, use: p.use, what: p.what };
    } catch (err) {
      missing.push(`${p.name} (${err.message})`);
    }
  }
  writeFileSync(join(dir, 'pictures.json'), JSON.stringify({ version: SKY_PICTURES_VERSION, pictures, ...(late ? { late } : {}) }));
  log(`sky pictures: ${Object.keys(pictures).length} of ${SKY_PICTURES.length} -> ${join(dir, 'pictures.json')}${missing.length ? `; not in the archives: ${missing.join(', ')}` : ''}`);
  return { written: Object.keys(pictures), missing };
}

/**
 * The effects every planet pack carries so any kind of weather can be asked for, lightest first.
 * A planet's own rows only name what its climate has; these let the game show rain on a desert.
 */
export const FORCE_EFFECTS = {
  rain: ['appearance/pt_rain_sheet_verylight.prt', 'appearance/pt_rain_sheet_light.prt', 'appearance/pt_rain_sheet_heavy.prt'],
  dust: ['appearance/pt_dust_storm_light.prt', 'appearance/pt_dust_storm.prt', 'appearance/pt_dust_storm_heavy.prt'],
  snow: ['appearance/pt_snow_lifeday.prt', 'appearance/pt_snow_storm_heavy.prt'],
};

/** What a camera effect is, from its file name: rain, snow, dust, fog, leaves, lightning, smoke or other. */
export function cameraEffectKind(path) {
  const n = String(path).replace(/^.*[\\/]/, '').toLowerCase();
  if (/snow/.test(n)) return 'snow';
  if (/rain/.test(n)) return 'rain';
  if (/dust|sand/.test(n)) return 'dust';
  if (/fog|mist/.test(n)) return 'fog';
  if (/leaf|leaves/.test(n)) return 'leaves';
  // The archives spell it both ways, and both must land here rather than reading as "light".
  if (/lightning|lighting/.test(n)) return 'lightning';
  if (/smoke|ash/.test(n)) return 'smoke';
  return 'other';
}

/** How hard it falls, 0..1, from the name's "very light", "light" and "heavy". */
export function cameraEffectStrength(path) {
  const n = String(path).replace(/^.*[\\/]/, '').toLowerCase();
  if (/verylight/.test(n)) return 0.35;
  if (/_light(_|\.|$)/.test(n)) return 0.6;
  if (/heavy/.test(n)) return 1;
  return 0.7;
}

/**
 * Write the planet's sky data into the pack. `textureFor(shaderPath)` resolves a shader to
 * its main texture ({ png, alphaMode, hasAlpha }) the way meshes get theirs. `particleFor(prtPath)`
 * converts a row's camera effect into the pack and returns { file } or { failed }; without it the
 * rows still name their effect but no file is written. `late` is the late stamp the caller's mount gives
 * (finalnames.mjs `lateStampOf`), written as it is.
 */
export function exportSky(vfs, planet, outDir, { textureFor, particleFor = null, log = console.error, space = null, late = null, lent = null }) {
  // `lent`: the world whose environment a terrain with none of its own wears (cli.mjs `SKY_LENT`), said in the file.
  const envPath = `terrain/environment/${lent ?? planet}.iff`;
  const tablePath = `datatables/environment/${lent ?? planet}.iff`;
  // A space zone's sky can stand on its terrain file alone (Kashyyyk's system has no environment file of its own).
  if (!vfs.has(envPath) && !vfs.has(tablePath) && !space) {
    log(`  sky: no ${envPath} or ${tablePath} in archives`);
    return null;
  }
  const skyDir = join(outDir, 'sky');
  mkdirSync(skyDir, { recursive: true });
  const written = new Map();
  const notes = [];
  const clean = (p) => p.replace(/\\/g, '/').replace(/^\//, '');
  const fileName = (path, suffix = '') => `sky/${basename(clean(path)).replace(/\.[^.]+$/, '')}${suffix}.png`;
  const write = (rel, img) => {
    writeFileSync(join(outDir, rel), encodePng(img.width, img.height, img.rgba));
    return rel;
  };
  const decodeImage = (path) => {
    const p = clean(path);
    if (!vfs.has(p)) throw new Error(`${p} not in archives`);
    const bytes = vfs.read(p);
    return /\.tga$/i.test(p) ? decodeTga(bytes) : decodeDds(bytes);
  };
  /** A plain texture as a PNG under sky/, alpha kept unless `opaque`. */
  const image = (path, { opaque = false, max = 1024 } = {}) => {
    if (!path) return null;
    const key = `${clean(path)}|${opaque}`;
    if (written.has(key)) return written.get(key);
    let rel = null;
    try {
      let img = decodeImage(path);
      while (img.width > max || img.height > max) img = halve(img);
      if (opaque) for (let i = 3; i < img.rgba.length; i += 4) img.rgba[i] = 255;
      rel = write(fileName(path), img);
    } catch (err) {
      notes.push(`${clean(path)}: ${err.message}`);
    }
    written.set(key, rel);
    return rel;
  };
  /**
   * A cube map as six PNGs in the game's face order (+X -X +Y -Y +Z -Z), already converted to
   * the game's mirrored X axis (faces swapped and flipped), and its size.
   */
  const cube = (path, max = 256) => {
    if (!path) return null;
    const p = clean(path);
    const key = `cube|${p}`;
    if (written.has(key)) return written.get(key);
    let out = null;
    try {
      if (!vfs.has(p)) throw new Error(`${p} not in archives`);
      const { faces, size } = cubeFaces(vfs.read(p), max);
      out = { faces: faces.map((f) => write(fileName(p, `_${f.suffix}`), f.img)), size };
    } catch (err) {
      notes.push(`${p}: ${err.message}`);
    }
    written.set(key, out);
    return out;
  };
  /** A shader's main texture as a PNG under sky/ (celestial bodies, cloud layers, the night sky). */
  const shaderImage = (shaderPath) => {
    if (!shaderPath) return null;
    const p = clean(shaderPath);
    const key = `shader|${p}`;
    if (written.has(key)) return written.get(key);
    let out = null;
    const path = [p, `shader/${p}`, `${p}.sht`].find((c) => vfs.has(c));
    if (!path) notes.push(`${p}: shader not in archives`);
    else {
      const tex = textureFor(path);
      if (!tex) notes.push(`${path}: no texture`);
      else {
        const rel = fileName(tex.path.replace(/#.*$/, ''));
        writeFileSync(join(outDir, rel), tex.png);
        out = { file: rel, alphaMode: tex.alphaMode, hasAlpha: !!tex.hasAlpha };
      }
    }
    written.set(key, out);
    return out;
  };
  /** The colour ramp image as base64 RGBA rows (256 wide), plus its row count. */
  const ramp = (path) => {
    if (!path) return null;
    try {
      const img = decodeImage(path);
      if (img.width !== 256) throw new Error(`colour ramp is ${img.width} wide, expected 256`);
      return { rows: img.height, rgba: Buffer.from(img.rgba).toString('base64') };
    } catch (err) {
      notes.push(`${clean(path)}: ${err.message}`);
      return null;
    }
  };

  /** A ground distant appearance's effect converted into the pack (its file there), or null. */
  const distantEffect = (path) => {
    if (!path || !particleFor || !/\.prt$/i.test(path)) return null;
    const r = particleFor(clean(path));
    if (r?.failed) {
      notes.push(`${clean(path)}: ${r.failed}`);
      return null;
    }
    return r?.file ?? null;
  };

  /** A row's camera particle effect, converted into the pack when the caller can convert one. */
  const effect = (path) => {
    if (!path) return null;
    const source = clean(path);
    let file = null;
    if (particleFor) {
      const r = particleFor(source);
      if (r?.failed) notes.push(`${source}: ${r.failed}`);
      else file = r?.file ?? null;
    }
    return { source, file, kind: cameraEffectKind(source), strength: cameraEffectStrength(source) };
  };

  // `held` (pass 2, wave 4b) is always written, empty where the file has no `GSCL`: a sky.json without it was converted before
  // the converter read them, which `status` asks again for (`skyHeldMissing`).
  const sky = { planet, ...(lent ? { lent } : {}), cycleSeconds: 86400, dayNightSplit: 0.7, sunElevationDegrees: 67.5, sun: null, supplementalSun: null, moon: null, supplementalMoon: null, celestials: [], held: [], stars: null, nightSky: null, timeLock: null, skybox: null, distant: [], space: null, weather: null, blocks: [] };
  const celestial = (c) => (c ? { ...c, image: shaderImage(c.shader), glowImage: shaderImage(c.glowShader) } : null);
  if (vfs.has(envPath)) {
    const env = parseEnvironmentFile(parseIff(vfs.read(envPath)));
    if (env) {
      sky.sun = celestial(env.sun);
      sky.supplementalSun = celestial(env.supplementalSun);
      sky.moon = celestial(env.moon);
      sky.supplementalMoon = celestial(env.supplementalMoon);
      sky.celestials = env.celestials.map(celestial);
      // Bodies a state of the server chose among (Endor's Death Star in three stages): each its picture, as a celestial's,
      // named by the picture's SWG name with no extension (what the game's `held` key names it by), with its stage.
      sky.held = env.held.map((h) => ({ ...celestial(h), picture: pictureName(h.shader) }));
      sky.timeLock = env.timeLock;
      // A ground world's distant appearances (Mustafar's four volcano plumes): each effect converted into the pack where the
      // caller converts effects (`file`, the pack's own path; null where it could not be), so the game can stand them.
      sky.distant = env.distant.map((d) => (d.planet ? d : { ...d, file: distantEffect(d.appearance) }));
      sky.nightSky = env.nightSky ? { shader: env.nightSky, image: shaderImage(env.nightSky) } : null;
      if (env.stars) {
        let colors = null;
        try {
          const img = decodeImage(env.stars.colorRamp);
          colors = { width: img.width, height: img.height, rgba: Buffer.from(img.rgba).toString('base64') };
        } catch (err) {
          notes.push(`${clean(env.stars.colorRamp)}: ${err.message}`);
        }
        sky.stars = { count: env.stars.count, colors };
      }
      if (!space && env.skybox?.mask) {
        if (env.skybox.cubeMap) sky.skybox = { cube: cube(env.skybox.mask.includes('/') ? env.skybox.mask : `texture/${env.skybox.mask}.dds`, 1024) };
        else {
          const sides = {};
          for (const side of ['front', 'right', 'back', 'left', 'top', 'bottom']) sides[side] = image(`texture/${env.skybox.mask}_${side}.dds`, { opaque: true });
          sky.skybox = { sides };
        }
      }
    }
  }
  if (space) {
    // A space zone: its terrain file's six-sided skybox, lights, dust and star sprites, and the
    // cube map it names for reflections; its star field over the environment file's.
    if (space.skybox) {
      const sides = {};
      for (const side of ['front', 'right', 'back', 'left', 'top', 'bottom']) sides[side] = image(`texture/${space.skybox}_${side}.dds`, { opaque: true });
      sky.skybox = { sides };
    }
    if (space.stars?.count) {
      let colors = sky.stars?.colors ?? null;
      if (!colors && space.stars.colorRamp) {
        try {
          const img = decodeImage(space.stars.colorRamp);
          colors = { width: img.width, height: img.height, rgba: Buffer.from(img.rgba).toString('base64') };
        } catch (err) {
          notes.push(`${clean(space.stars.colorRamp)}: ${err.message}`);
        }
      }
      sky.stars = { count: space.stars.count, colors };
    }
    sky.space = {
      clear: space.clear,
      ambient: space.ambient,
      lights: space.lights,
      dust: space.dust,
      celestials: space.celestials.map((c) => ({ ...c, image: shaderImage(c.shader) })),
      environmentMap: space.environmentMap ? cube(space.environmentMap) : null,
    };
  }
  if (vfs.has(tablePath)) {
    const table = parseDatatable(parseIff(vfs.read(tablePath)));
    const c = table.columns;
    for (const row of table.rows) {
      const v = (i) => row[c[i]];
      const str = (i) => (typeof v(i) === 'string' ? v(i) : '');
      const sound = (i) => (str(i) ? clean(str(i)) : null);
      const block = {
        name: str(0),
        weatherIndex: Number(v(1)) || 0,
        gradientSky: image(str(2), { opaque: true }),
        cloudBottom: str(3) ? { ...shaderImage(str(3)), size: Number(v(4)) || 0, speed: Number(v(5)) || 0 } : null,
        cloudTop: str(6) ? { ...shaderImage(str(6)), size: Number(v(7)) || 0, speed: Number(v(8)) || 0 } : null,
        ramp: ramp(str(9)),
        shadows: Number(v(10)) !== 0,
        fog: { enabled: Number(v(11)) !== 0, min: Number(v(12)) || 0, max: Number(v(13)) || 0 },
        // In space, what reflections see is the cube map the zone's terrain file names.
        dayEnvironment: sky.space?.environmentMap ?? cube(str(15)),
        nightEnvironment: sky.space?.environmentMap ?? cube(str(16)),
        windSpeedScale: Number(v(24)) || 1,
        // What the row makes fall around the camera, and the sounds the area plays (no audio system yet).
        cameraEffect: effect(str(14)),
        sounds: { day: [sound(17), sound(18)], night: [sound(19), sound(20)], music: { first: sound(21), sunrise: sound(22), sunset: sound(23) } },
      };
      sky.blocks.push(block);
    }
  }
  if (sky.blocks.length && !space) {
    sky.weather = {
      levels: Math.max(1, ...sky.blocks.map((b) => b.weatherIndex + 1)),
      effects: Object.fromEntries(Object.entries(FORCE_EFFECTS).map(([kind, list]) => [kind, list.map((p) => (vfs.has(p) ? effect(p)?.file ?? null : null))])),
    };
  }
  if (late) sky.late = late;
  writeFileSync(join(outDir, 'sky.json'), JSON.stringify(sky));
  const cameraEffects = new Set(sky.blocks.map((b) => b.cameraEffect?.source).filter(Boolean));
  const effectKinds = [...new Set(sky.blocks.map((b) => b.cameraEffect?.kind).filter(Boolean))];
  const parts = [`${sky.blocks.length} environment blocks`, sky.sun ? 'sun' : 'no sun', sky.moon ? 'moon' : 'no moon', ...(sky.held.length ? [`${sky.held.length} held bodies (${sky.held.map((h) => `${h.picture} stage ${h.stage}`).join(', ')})`] : []), ...(sky.distant.some((d) => d.file) ? [`${sky.distant.filter((d) => d.file).length} distant effects`] : []), sky.skybox ? 'skybox' : 'gradient sky', sky.stars ? `${sky.stars.count} stars` : 'no stars', ...(sky.space ? [`${sky.space.lights.length} space lights`, `${sky.space.celestials.length} star sprites`] : []), ...(sky.blocks.length ? [`${cameraEffects.size} camera effect${cameraEffects.size === 1 ? '' : 's'}${effectKinds.length ? ` (${effectKinds.join(', ')})` : ''}`] : [])];
  log(`  sky: ${parts.join(', ')} -> sky.json${notes.length ? `; ${notes.length} problems: ${[...new Set(notes)].slice(0, 6).join('; ')}` : ''}`);
  return 'sky.json';
}
