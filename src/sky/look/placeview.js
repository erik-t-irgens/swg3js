// The place views. A space zone IN ORBIT: a ship's view from the zone's centre, the zone's stars where
// its file hangs them (its sun where the zone's sun is set), every planet and moon of the zone at its
// true angle and direction. A ground sky FROM THE GROUND: a horizon, the sun and moon riding the
// world's light at the hour, every extra body at its angle. Each body is its place's look (build.js),
// placed, sized, turned and lit by its place's own settings; a place with no look gets a grey stand-in
// (or, for a sun picture, a drawn sun). The camera stands at the centre and looks round.

import * as THREE from 'three/webgpu';
import { uniform, vec3, vec4, mix, smoothstep, pow, max, dot, normalize, positionLocal, float, exp, mx_noise_float } from 'three/tsl';
import { buildLook, updateLook, syncLook, disposeLook, domeOutline } from './build.js';
import { makeLook, modelLook } from './looks.js';
// a station that is a model of ours: where the game stands it for SWG's picture, and what shines on it from below
import { MODEL_BODY_TUNE, MODEL_FILL, groundShineInto, heldInto, modelForPicture, modelRiseTan, shineInto, shineWay } from '../bodies/modelBodyMath.ts';
import { airLit, roundBody } from '../bodies/roundBody.ts';
import { placeDirection, placeLight, skyDirection, dayAt, yawPitchOf, bodyFrame } from '../system/places.js';
import { zoneSunKey } from './skyList.ts';
// a system's belts in a zone: the game's own band, and the eye in space it is lifted by
import { BeltBand } from '../night/beltBand.ts';
import { bandClip } from '../night/nightGpu.ts';
import { spaceStarsRun } from '../night/spaceStars.ts';
import { SPACE_EYE } from '../exposure/eyeRun.ts';
// a zone in true orbit: the game's own frame of it (its stars' turn, what the world's shadow leaves, the bodies' shadows on each
// other), and which of SWG's stars stands beside the sun
import { ZoneFrame } from '../../space/zoneFrame.ts';
import { companionOf, sunOfStar } from '../../space/suns.ts';
import { Storms, STORM_SLOTS, stormDial } from './weather.js';
// (the GPU port's pass 2, wave 4) "draw as the game does" with the game's own air, in place of the old gamelook.js
import { GAME, spaceSource, stageSource } from './gameAir.ts';
import { planetOfWorld as gamePlanetOf } from '../system/zoneWays.js';
// which of a zone's bodies is that of the world it hangs over (what lights a station there from below), by the game's rule
import { homeBodyOf } from '../../space/landingChoice.ts';
import { gameFov, groundAim } from './gameFrame.ts';
import { DAY_NIGHT_SPLIT as DAY_SPLIT } from '../system/places.js';
import { volumeOccluders } from './volume.js';
// (looks run 2) the air in front of every body seen from the ground: one function, to be replaced by the game's real air
import { skyWash, WASH } from './skywash.js';
// (wave B) the drawn sun's own glow laid in front of a body beside it, from the very stops the sun is drawn with
import { sunGlowAt, SUN_DISC_STOPS, SUN_GLOW_STOPS } from './skywash.js';
// (the atmosphere brief's wave A) the ground world's own air for a Scattered body's wash
import { airWash } from './skywash.js';
import { airTablesOf, airOf } from './build.js';
// (the GPU port's pass 2, wave 4b) drawn as the game does, a body is held as the game holds it (`seenMost`)
import { BODY_TUNE } from '../bodies/bodyTier.ts';
// (the sky round's maker P, the brief's I) under a system the ground view takes each body's size by its distance and its pose
// held in the system's frame from the very functions the game's frame calls (`bodyPose.ts`), on the viewer's own model or on
// the game's motion (drawn as the game does), so what the System view shows is what the ground shows
import { modelPoseOf, poseQuatInto } from '../system/bodyPose.ts';
import { MOTION_TUNE } from '../system/skyMotion.ts';
// (the sky round's fixer, the brief's I) the light between the bodies on the viewer's own model, as the game's frame works it
import { modelShadeOf } from '../system/modelShade.ts';

/**
 * (Maker P, I) The drawn size now, the pose and the own spin of item `j` of a followed sky: the game's motion where the view is
 * drawn as the game does (`gameAir.ts`' `skyViewOf`), else the viewer's own model at its moment. `out` is a kept record.
 * (The sky round's fixer, D and I) and its casters (`skyShade.ts`' `ShadeOf`, the look's frame record's `shade`): the game's
 * motion's shade, else the viewer's own model's (`modelShadeOf`, the same shade over the model at the System view's date), so
 * a moon's shadow on a giant and a moon in a giant's shadow show from the ground in the viewer as in the game. `planet` the
 * game's planet of the world drawn.
 */
function systemBodyOf(sky, j, out, planet) {
  if (sky.game && sky.motion) {
    const mo = sky.motion;
    out.size = mo.sizeNow ? mo.sizeNow[j] : sky.model.itemSize[j];
    out.poses = mo.pose ?? null;
    out.spin = mo.ownSpinDeg ? mo.ownSpinDeg[j] : 0;
    out.shade = mo.shade ? mo.shade.items[j] ?? null : null;
    out.daylight = mo.daylight;
    return out;
  }
  const mp = modelPoseOf(sky.model, sky.out, MOTION_TUNE.distanceSize);
  out.size = mp.sizes[j];
  out.poses = mp.poses;
  out.spin = mp.kit.spinDeg[j];
  const sh = planet ? modelShadeOf(sky.model, sky.out, planet, mp.sizes, mp.dist.mean) : null;
  out.shade = sh ? sh.items[j] ?? null : null;
  out.daylight = sh ? sh.airLight : sky.out.daylight;
  return out;
}
const SYSTEM_BODY = { size: 1, poses: null, spin: 0, shade: null, daylight: 1 };

/**
 * (The sky round's fixer, E, F and I) the share of the stars' light the ground view's air takes under a system: the shade's (the
 * air's share of an eclipse by the shadow's size, through air soft and reddened, as the game's daylight is), else the model's
 * own cover. Read by the plain view's colours (`updateSky`).
 */
function daylightOf(sky, planet) {
  if (sky.game && sky.motion) return sky.motion.daylight;
  if (sky.model && sky.model.m > 0 && planet) {
    const mp = modelPoseOf(sky.model, sky.out, MOTION_TUNE.distanceSize);
    const sh = modelShadeOf(sky.model, sky.out, planet, mp.sizes, mp.dist.mean);
    if (sh) return sh.airLight;
  }
  return sky.out.daylight;
}

/**
 * Wave 4, the ground's own storm: when the world we stand on has storm cells in its clouds (its planet
 * look's), flashes light the sky. A flash's place on the storm clock's sphere gives its bearing and its
 * distance (0.4 to 14 km; the cloud base 2.5 km up, so a near one is high and a far one low on the
 * sky); a near flash is bright and lights much of the sky, a far one is a faint glow low down.
 */
const CLOUD_BASE_KM = 2.5;
export function groundFlash(x, y, z, out) {
  const d = 0.4 + 13.6 * Math.pow((y + 1) / 2, 1.6);
  const el = Math.atan(CLOUD_BASE_KM / d);
  const az = Math.atan2(x, z);
  out.x = Math.sin(az) * Math.cos(el); out.y = Math.sin(el); out.z = Math.cos(az) * Math.cos(el);
  out.km = d;
  // brightness by distance, and how much of the sky one lights (radians across: about 40 degrees near,
  // 14 far; half that high). (The look tuner's pass:) a far storm's glow stays plain on a night sky, as
  // heat lightning does many miles off, so the fall with distance is gentle; a near one washes the whole
  // sky and the ground (`near`)
  out.k = 1 / (1 + d / 4);
  out.near = 1 / (1 + (d / 1.5) * (d / 1.5));
  out.size = 0.22 + 0.5 / (1 + d);
  return out;
}

/**
 * The ground's day: under a system of version 2, the day its sky state holds (where its sun really is); else SWG's at the hour.
 * (The GPU port's pass 2, wave 5) Drawn as the game does under the system the game follows (`gameAir.ts`' `SkyView`), the
 * game's own day, whatever the system's version.
 */
const dayOfSky = (sky, hours) => (sky && (sky.game || sky.model.version === 2) ? sky.out.day : dayAt(hours));
/** Under a world's system (system.js), a body's drawing distance follows its real distance, so nearer stays in front (a giant hides the sun). */
const systemDrawDistance = (d) => 1000 + 1800 * Math.min(1, Math.max(0, (Math.log10(Math.max(1e-9, d)) + 4) / 4.5));
const UP = { x: 0, y: 1, z: 0 };
const HIDDEN = { dir: { x: 0, y: -1, z: 0 }, shown: false, why: 'the world\'s system hides it (the system stands for it)', alpha: 0, j: -1 };

const DEG = Math.PI / 180;
/** Ground view: the sky's dome, the ground (writing depth, so what is below the horizon is hidden) and the bodies between them. */
const GROUND_SKY_R = 3000;
const GROUND_R = 900;
const GROUND_BODY_D = 1500;
/** The bodies held still hang a little past the others. */
const HELD_D = GROUND_BODY_D * 1.25;
/** A held body's light, as a place's settings name it: this ground's own sun. */
const HELD_SUN = { light: { source: 'world-sun' } };
/** Space view: the stars and the zone's star pictures far behind every body. */
const SPACE_STAR_R = 20000;
/** Space view: where the nearest body begins to be drawn, and what no body is drawn past. */
const SPACE_NEAR = 400;
const SPACE_FAR = SPACE_STAR_R * 0.9;
/**
 * How far off each of a zone's bodies is drawn, every one keeping its angle on the sky. The game draws them whole, the farthest
 * first by true distance, so a nearer one covers a farther one wherever they meet. Here they are balls in one depth, and a wide
 * one's near face stands far in front of its middle: the giant over Endor, 86 degrees across, hid the station in front of it. So
 * each begins behind where the nearer one ends, and all are drawn in together where that would run past the stars. (A ball of
 * half-angle h whose middle is D off is seen from D (1 - sin h), its near face, to D cos h, its edge.)
 * `bodies`: `{ far, sin }`, the true distance and the sine of half the angle; `at` is written on each. The list is left sorted.
 */
export function standApart(bodies) {
  bodies.sort((a, b) => a.far - b.far);
  let end = 0;
  for (const b of bodies) {
    b.at = Math.max(SPACE_NEAR, (end * 1.02) / (1 - b.sin));
    end = b.at * Math.sqrt(1 - b.sin * b.sin);
  }
  if (end > SPACE_FAR) for (const b of bodies) b.at *= SPACE_FAR / end;
}
/** A zone's body's light, as a place's settings name it: the zone's sun. */
const ZONE_SUN = { light: { source: 'zone-sun' } };

/** What a place with no look shows: a lit grey sphere (the words read it too). */
export const PLACEHOLDER = makeLook({
  name: '(no look)', kind: 'sphere', mesh: 'planet_01_mesh',
  layers: { surface: { on: true, tex: '', lit: true, tint: '#a4adb5' } },
  adjust: { ambient: 0.08, spin: 0 },
});
const isSunPicture = (name) => !!name && /^sun/.test(name);

// Our own soft discs and glows, drawn on a canvas (no picture of the game's).
const texCache = new Map();
function radialTexture(key, stops) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of stops) grad.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}
// The disc of a sun picture fills a fifth of its square (flareMath.ts); a star's bright core fills 0.08
// of its square. The glows round them are ours: faint, falling off fast, so a star reads as a point of
// light with a haze and not as a lamp across a third of the sky (SWG's own glow pictures are not read).
// (wave B: the same stops skywash.js reads for the glow in front of a body)
const SUN_DISC = SUN_DISC_STOPS;
const SUN_GLOW = SUN_GLOW_STOPS;
const STAR_DISC = [[0, 1], [0.03, 0.95], [0.06, 0.4], [0.1, 0.08], [0.25, 0.01], [1, 0]];
const STAR_GLOW = [[0, 0.5], [0.04, 0.32], [0.12, 0.12], [0.3, 0.035], [0.6, 0.008], [1, 0]];

const quadGeom = new THREE.PlaneGeometry(1, 1);
function glowQuad(tex, colour, order) {
  const m = new THREE.MeshBasicNodeMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.color.set(colour);
  const q = new THREE.Mesh(quadGeom, m);
  q.renderOrder = order;
  q.frustumCulled = false;
  return q;
}

const _m = new THREE.Matrix4();
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();
const _turn = new THREE.Matrix4(), _sun = new THREE.Vector3(), _through = new THREE.Color();
/** skyBodies.ts turnSkyBody: face the camera at the centre, upright to the horizon. */
function faceTurn(d, out) {
  _bz.set(-d.x, -d.y, -d.z);
  const h = Math.sqrt(d.x * d.x + d.z * d.z);
  if (h > 1e-6) _bx.set(-d.z / h, 0, d.x / h);
  else _bx.set(1, 0, 0);
  _by.crossVectors(_bz, _bx);
  _m.makeBasis(_bx, _by, _bz);
  return out.setFromRotationMatrix(_m);
}

// (the GPU port's pass 2, wave 4b) A held body's picture from its zone's sky pack (read only), kept by name; one not there (a
// pack converted before the Death Star's pictures were) a grey disc of our own in its place.
const heldTextures = new Map();
function heldTexture(zone, picture) {
  const key = `${zone}/${picture}`;
  if (heldTextures.has(key)) return heldTextures.get(key);
  const grey = radialTexture('heldstandin', [[0, 0.85], [0.44, 0.8], [0.46, 0.0], [1, 0]]);
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.image = grey.image;
  tex.needsUpdate = true;
  tex.userData.standIn = true;
  const img = new Image();
  img.onload = () => { tex.image = img; tex.userData.standIn = false; tex.needsUpdate = true; };
  img.src = `/assets-private/${encodeURIComponent(zone)}/sky/${encodeURIComponent(picture)}.png`;
  heldTextures.set(key, tex);
  return tex;
}

const lerpColour = (a, b, t, out) => out.copy(a).lerp(b, Math.min(1, Math.max(0, t)));
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class PlaceView {
  constructor(S, marksEl, onPick) {
    this.S = S;
    this.marksEl = marksEl;
    this.onPick = onPick;
    this.active = false;
    this.zone = null;
    this.space = false;
    this.selected = null;
    this.bodies = [];
    this.home = null;
    this.starQuads = [];
    this.view = { yaw: 0, pitch: 10, fov: 60 };
    this.saved = null;
    this.token = 0;
    this.lastDay = null;
    this.marks = new Map();
    this.markData = [];
    this.group = new THREE.Group();
    this.group.visible = false;
    this.bodiesGroup = new THREE.Group();
    this.starsGroup = new THREE.Group();
    this.group.add(this.bodiesGroup, this.starsGroup);
    S.scene.add(this.group);
    this.makeGround();
    this.wirePointer();
    // wave 4: the ground's own storm (its clock writes into these holders; the sky's uniforms are set from them)
    this.groundStorms = new Storms(0x51f15e, false);
    this.groundCells = Array.from({ length: STORM_SLOTS }, () => ({ value: new THREE.Vector4(0, 1, 0, 0) }));
    this._gf = { x: 0, y: 1, z: 0, km: 1, k: 1, near: 0, size: 0.3 };
    this._tf = { x: 0, y: 1, z: 0, km: 1, k: 1, near: 0, size: 0.3 };
    this.groundStorms.onFlash = (x, y, z, peak) => {
      const f = groundFlash(x, y, z, this._tf);
      // (the thunder falls off with distance by its own law: the flash's strength alone goes to it)
      if (this.onThunder) this.onThunder(f.km, peak, x, y, z);
    };
    this.onThunder = null;
    // wave 4: the game's grade, fed from here from the ground and in orbit (gameAir.ts since the GPU port's pass 2, wave 4), or null
    this.gameLook = null;
    this._sky = [0, 0, 0];
    // (looks run 2) the sky's light washed over every body by day, from the ground (skywash.js); off with
    // ?wash=0 or __viewer.wash(false), and its numbers (WASH) live there to move by eye
    // (wave B) on or off and its numbers are the viewer's own settings now (the Day wash box over the stage, each a step
    // of the history): the page hands them over (applyViewer); ?wash=0 still starts the page with it off, until the box
    // is ticked. Its numbers are this view's own copy, never the module's.
    this.washUrlOff = /[?&]wash=0\b/.test(globalThis.location?.search || '');
    this.wash = !this.washUrlOff;
    this.washNumbers = { ...WASH, depth: [...WASH.depth] };
    this._wash = { light: { r: 0, g: 0, b: 0 }, trans: { r: 1, g: 1, b: 1 } };
    this._washSky = null;
    // (wave B) the suns drawn this frame, for their glow in front of the bodies beside them (kept records)
    this._suns = [];
    this._sunN = 0;
    this._glowAdd = { r: 0, g: 0, b: 0 };
    // The ground taken away in the plain view, so what stands under the horizon is seen and can be clicked (`setSeeThrough`).
    this.seeThrough = false;
    this.heldQuads = [];
    /** The bodies held still that a model of ours stands for, by their id (`hangHeldModel`). */
    this.heldModels = new Map();
    /** How much of the stage's foot the page's bar covers, in pixels: the word about a body under the horizon stands over it. */
    this.foot = 0;
  }

  /** Look through the ground, or not: the horizon is then a thin line. Never drawn as the game does (the page's button is grey there). */
  setSeeThrough(on) {
    this.seeThrough = !!on;
    this.groundCap.visible = !this.space && !this.seeThrough;
  }

  /**
   * (wave A) The air of the world we stand on, as tables: its planet look's own air (a look without one: its recipe's
   * start, or the Earth's at the game's clear day), made again only when that air changes.
   */
  groundAir() {
    const look = this.ctx.worldLook?.() || null;
    const air = airOf(look);
    const key = JSON.stringify(air);
    if (!this._gAir || this._gAir.key !== key) this._gAir = { key, tabs: airTablesOf(air) };
    return this._gAir.tabs;
  }

  /** The sky's state for skyWash: the dome's own uniforms' values (no copies made), with the daylight. */
  washSky() {
    const U = this.skyU;
    const s = this._washSky || (this._washSky = { zenith: null, horizon: null, sunDir: null, sunGlow: null, gZenith: null, gHorizon: null, glowAmt: 0, game: 0, zenithAt: GAME.skyZenithAt, daylight: 0 });
    s.zenith = U.zenith.value; s.horizon = U.horizon.value; s.sunDir = U.sunDir.value; s.sunGlow = U.sunGlow.value;
    s.gZenith = U.gZenith.value; s.gHorizon = U.gHorizon.value;
    s.glowAmt = U.glowAmt.value; s.game = U.game.value; s.daylight = this.dl ?? 0;
    return s;
  }

  // ---- the ground sky's dome and the ground ----
  makeGround() {
    const U = (this.skyU = {
      zenith: uniform(new THREE.Color(0x2f63a6)), horizon: uniform(new THREE.Color(0xa7c3dd)), ground: uniform(new THREE.Color(0x1c1913)),
      sunDir: uniform(new THREE.Vector3(0, 1, 0)), sunGlow: uniform(new THREE.Color(0xfff0d0)), glowAmt: uniform(0.5),
      // wave 4: the game's own sky (the ramp's fog at the horizon up to its clear colour), 0 or 1
      game: uniform(0), gZenith: uniform(new THREE.Color(0.5, 0.5, 0.6)), gHorizon: uniform(new THREE.Color(0.5, 0.5, 0.5)),
      // wave 4: the ground storm's flashes (direction and strength, and each one's size as 1/size^2)
      flash: Array.from({ length: STORM_SLOTS }, () => uniform(new THREE.Vector4(0, 1, 0, 0))),
      flashInv: Array.from({ length: STORM_SLOTS }, () => uniform(1)),
      flashColour: uniform(new THREE.Color(0.7, 0.75, 1)),
      flashAmb: uniform(0),
    });
    const d = normalize(positionLocal);
    let col = mix(U.horizon, U.zenith, pow(max(d.y, 0.0), 0.55));
    col = col.add(U.sunGlow.mul(pow(max(dot(d, normalize(U.sunDir)), 0.0), 18.0)).mul(U.glowAmt));
    col = mix(col, mix(U.gHorizon, U.gZenith, smoothstep(0.0, GAME.skyZenithAt, d.y)), U.game);
    // (the look tuner's pass) a flash lights a bank of cloud, never a round spot on a clear sky: its glow is
    // wider than tall (each flash's x and z are its bearing, its y the height of its centre), broken into
    // banks by a noise stretched along the horizon, with a faint wide halo; a near one also washes the
    // whole sky (flashAmb) and the ground
    let fl = float(0);
    const cl = max(float(1).sub(d.y.mul(d.y)), 0.0);
    const hx = d.x.div(max(cl.sqrt(), 1e-4)), hz = d.z.div(max(cl.sqrt(), 1e-4));
    for (let i = 0; i < STORM_SLOTS; i++) {
      const F = U.flash[i];
      const dy = d.y.sub(F.y);
      const e = float(2).mul(float(1).sub(hx.mul(F.x).add(hz.mul(F.z)))).mul(cl).add(dy.mul(dy).mul(7.0)).mul(U.flashInv[i]);
      fl = fl.add(F.w.mul(exp(e.negate()).add(exp(e.mul(-0.15)).mul(0.06))));
    }
    const bank = mx_noise_float(vec3(d.x.mul(5.0), d.y.mul(15.0), d.z.mul(5.0))).mul(0.7).add(mx_noise_float(vec3(d.x.mul(13.0), d.y.mul(34.0), d.z.mul(13.0)).add(3.7)).mul(0.3));
    const lump = mix(float(0.25), float(1.0), smoothstep(-0.35, 0.4, bank));
    col = col.add(U.flashColour.mul(fl.mul(lump).add(U.flashAmb.mul(mix(float(0.35), float(1.0), max(d.y, 0.0))))));
    const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false });
    skyMat.colorNode = vec4(col, 1.0);
    // (pass 2, wave 4) kept: drawn as the game does, the dome wears the game's own sky while the world's air draws
    this.skyMat = skyMat;
    this.airDrawn = false;
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(GROUND_SKY_R, 48, 24), skyMat);
    this.skyDome.renderOrder = -30;
    this.skyDome.frustumCulled = false;
    const gd = normalize(positionLocal);
    const groundMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    groundMat.colorNode = vec4(mix(U.ground, U.horizon.mul(0.42), smoothstep(-0.07, 0.0, gd.y)).add(U.flashColour.mul(U.flashAmb.mul(0.3))), 1.0);
    // the lower half of a sphere about the camera: the horizon at exactly 0 degrees
    this.groundCap = new THREE.Mesh(new THREE.SphereGeometry(GROUND_R, 64, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), groundMat);
    // (the GPU port's pass 2, wave 5) kept: drawn as the game does, the ground wears the game's haze while the world's air draws
    this.groundCapMat = groundMat;
    this.nightGroup = null;
    this.groundCap.renderOrder = -20;
    this.groundCap.frustumCulled = false;
    this.group.add(this.skyDome, this.groundCap);
    this.cols = {
      dayZ: new THREE.Color(0x2f63a6), dayH: new THREE.Color(0xa7c3dd), nightZ: new THREE.Color(0x03060d), nightH: new THREE.Color(0x0d1626),
      dusk: new THREE.Color(0xd88a55), dayG: new THREE.Color(0x24201a), nightG: new THREE.Color(0x060606), tmp: new THREE.Color(),
      moonZ: new THREE.Color(0x1d3150), moonH: new THREE.Color(0x3a5272),
    };
  }

  // ---- the camera: stand at the centre and look round; the wheel narrows or widens the view ----
  wirePointer() {
    const canvas = this.S.renderer.domElement;
    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      down = { x: e.clientX, y: e.clientY, yaw: this.view.yaw, pitch: this.view.pitch, moved: false, id: e.pointerId };
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.active || !down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) down.moved = true;
      const k = this.view.fov / Math.max(200, canvas.clientHeight);
      // grab the sky: it follows the pointer
      this.view.yaw = down.yaw - dx * k;
      this.view.pitch = Math.max(-89, Math.min(89, down.pitch + dy * k));
    });
    const up = (e) => {
      if (!this.active || !down) return;
      const wasClick = !down.moved;
      canvas.releasePointerCapture?.(down.id);
      down = null;
      if (wasClick) this.pickAt(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', () => { down = null; });
    canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.view.fov = Math.max(5, Math.min(110, this.view.fov * Math.exp(e.deltaY * 0.0012)));
      this.onView?.();
    }, { passive: false });
  }

  applyCamera() {
    const cam = this.S.camera;
    cam.position.set(0, 0, 0);
    // (pass 2, wave 4) a frame handed over from the game, drawn as the game does from the ground of its world: the game's
    // camera's own turn and field of view (the game's world frame and this view's are one: y up, the noon light toward -z)
    const M = this.gameLook?.on && !this.space ? this.gameLook.match : null;
    if (M && gamePlanetOf(this.zone) === M.planet) {
      cam.quaternion.set(M.camera.qx, M.camera.qy, M.camera.qz, M.camera.qw);
      if (cam.fov !== M.camera.fov) { cam.fov = M.camera.fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld(true);
      return;
    }
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.view.pitch * DEG, -this.view.yaw * DEG, 0);
    if (cam.fov !== this.view.fov) { cam.fov = this.view.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
  }

  // ---- open, build, close ----
  /**
   * Show a zone or a sky. `places` are every place of it; `ctx` hands over the settings:
   * lookOf(id), effective(place), zoneSun(zone), hours(), onStatus(text).
   */
  async open({ zone, space, places, stars, selected, ctx, rebuild = false }) {
    const S = this.S;
    if (!this.active) {
      this.saved = {
        pos: S.camera.position.clone(), quat: S.camera.quaternion.clone(), fov: S.camera.fov, near: S.camera.near, far: S.camera.far,
        target: S.controls.target.clone(), starsScale: S.stars.scale.x,
      };
      S.controls.enabled = false;
      S.camera.near = 0.5;
      S.camera.far = 60000;
      S.camera.updateProjectionMatrix();
      this.active = true;
    }
    this.ctx = ctx;
    this.selected = selected;
    const changed = rebuild || this.zone !== zone;
    this.zone = zone;
    this.space = space;
    this.skyDome.visible = !space;
    this.groundCap.visible = !space && !this.seeThrough;
    S.stars.scale.setScalar(space ? SPACE_STAR_R / 900 : 2.8);
    this.group.visible = true;
    return changed ? this.build(places, stars, ctx) : true;
  }

  close() {
    if (!this.active) return;
    const S = this.S;
    this.active = false;
    this.group.visible = false;
    if (this.nightGroup) { this.nightGroup.removeFromParent(); this.nightGroup = null; }
    this.disposeBodies();
    this.home = null;
    this.clearStars();
    this.orbitFrame(null);
    this.zone = null;
    for (const m of this.marks.values()) m.el.remove();
    this.marks.clear();
    this.pickNow = null;
    this.setHeld([]);
    this.band?.dispose();
    this.band = this._bandKit = null;
    if (this.lines) { this.lines.belt.setAttribute('d', ''); this.lines.horizon.setAttribute('d', ''); this.lines.word.hidden = true; }
    const s = this.saved;
    if (s) {
      S.camera.position.copy(s.pos);
      S.camera.quaternion.copy(s.quat);
      S.camera.fov = s.fov;
      S.camera.near = s.near;
      S.camera.far = s.far;
      S.camera.updateProjectionMatrix();
      S.controls.target.copy(s.target);
      S.stars.scale.setScalar(s.starsScale || 1);
    }
    S.controls.enabled = true;
    S.controls.update();
  }

  async build(places, stars, ctx) {
    const token = ++this.token;
    const made = await Promise.all(places.map(async (p) => {
      const look = ctx.lookOf(p.id);
      // (`name` the one the game knows a zone's body by: the world it is, else its place's)
      const world = ctx.zoneRow(p.id)?.world;
      const body = { place: p, name: world ? `planet_${world}` : p.id.slice(p.id.indexOf(':') + 1).replace(/#\d+$/, ''), row: null, lookId: look ? look.id : null, look: look ? look.look : null, built: null, glow: null, error: null };
      try {
        // (wave B, its critic: built for a place, so its rings and rocks are seen through the ground's air as its body is)
        if (look) body.built = await buildLook(look.look, { onStatus: ctx.onStatus, place: true, amid: true });
        // (under a world's system, a star of it whose place has no picture of SWG's, as Dathomir's sun slot, is the drawn sun too)
        else if (!p.space && (isSunPicture(p.picture) || !!ctx.systemStar?.(p.id))) body.glow = this.sunGlow();
        else body.built = await buildLook(PLACEHOLDER, { onStatus: ctx.onStatus, place: true });
      } catch (e) {
        body.error = e.message;
        console.warn('[viewer] place', p.id, e);
        body.built = await buildLook(PLACEHOLDER, { place: true }).catch(() => null);
      }
      return body;
    }));
    if (token !== this.token) {
      for (const b of made) this.disposeBody(b);
      return false;
    }
    this.disposeBodies();
    this.bodies = made;
    // (the body of the world a zone hangs over, by the game's rule: a station there is lit from below by it)
    this.home = this.space ? homeBodyOf(made, ctx.zoneWorlds(this.zone)) : null;
    for (const b of made) {
      if (b.built) {
        b.built.placeScale = 1;
        b.built.root.frustumCulled = false;
        this.bodiesGroup.add(b.built.root);
      }
      if (b.glow) this.bodiesGroup.add(b.glow.group);
    }
    this.clearStars();
    if (this.space && stars) {
      const sun = stars.sunGroup && stars.groups.find((g) => g.yaw === stars.sunGroup.yaw && g.pitch === stars.sunGroup.pitch);
      const mate = sun ? companionOf(stars.groups, sun) : null;
      this.sunPair = { sun: sun || null, mate };
      for (const g of stars.groups) this.hangStar(g, false);
      // (a system's second sun over a zone whose star is alone: the first's pictures again, as the game has it; seen in true orbit)
      if (sun && !mate) this.hangStar(sun, true);
    }
    return true;
  }

  /** One of SWG's stars of a zone, or (`copy`) a second picture of the one that lights it. */
  hangStar(g, copy) {
    const holder = new THREE.Group();
    const glow = g.glowSize > 0 ? glowQuad(radialTexture('starglow', STAR_GLOW), 0xffffff, -8) : null;
    const disc = g.discSize > 0 ? glowQuad(radialTexture('stardisc', STAR_DISC), 0xffffff, -7) : null;
    if (glow) holder.add(glow);
    if (disc) holder.add(disc);
    this.starsGroup.add(holder);
    this.starQuads.push({ g, isSun: !copy && g === this.sunPair.sun, copy, holder, glow, disc });
  }

  /** Which of the system's suns a star of SWG's draws in true orbit, by the game's rule (`suns.ts`' `sunOfStar`): the copy the second, where there is one. */
  sunOf(s, suns) {
    if (s.copy) return suns > 1 ? 1 : -1;
    return sunOfStar(s.g, this.sunPair.sun, this.sunPair.mate, suns);
  }

  /** The game's own frame of a zone in true orbit, laid from the record as the page has it at its hour; null for any other view. */
  orbitFrame(orbit) {
    if (!orbit) this._orbit = null;
    else {
      // (none of its spheres is hung: the balls here are placed by the rows themselves)
      if (this._orbit?.orbit !== orbit) this._orbit = new ZoneFrame(orbit, 1, 1, 1);
      this._orbit.place();
    }
    this.turnStars(this._orbit);
    return this._orbit;
  }

  /** The stage's stars turned with the galaxy in true orbit, and stood back as they were for every other view. */
  turnStars(frame) {
    const q = this.S.stars.quaternion;
    if (!frame) {
      if (this._turned) q.identity();
      this._turned = false;
      return;
    }
    const f = frame.sky.stars;
    q.setFromRotationMatrix(_turn.set(f[0], f[3], f[6], 0, f[1], f[4], f[7], 0, f[2], f[5], f[8], 0, 0, 0, 0, 1));
    this._turned = true;
  }

  sunGlow() {
    const group = new THREE.Group();
    const glow = glowQuad(radialTexture('sunglow', SUN_GLOW), 0xfff1d6, -6);
    const disc = glowQuad(radialTexture('sundisc', SUN_DISC), 0xfffaf0, -5);
    group.add(glow, disc);
    return { group, glow, disc };
  }

  /**
   * (the GPU port's pass 2, wave 4b) The bodies held still in this ground sky (the Death Star over Endor, any of SWG's sky
   * sprites he places: the page's `held`, else SWG's own placement): each a card of SWG's picture from the zone's sky pack
   * (`/assets-private/<zone>/sky/<picture>.png`, read only), facing the eye upright to the horizon at its yaw and pitch (the
   * sky's own convention, `skyDirection`), SWG's square of its size across, turned by its roll, its brightness by its light; a
   * picture not converted yet stands as a grey disc with the same size. `list` is `[{ id, picture, yawDeg, pitchDeg, size,
   * rollDeg, light, key, name }]`, `key` the id the page picks it by and `name` its words on the sky; called again whenever it
   * changes. Drawn in front of the dome and behind the looks.
   */
  setHeld(list) {
    if (!this.heldGroup) {
      this.heldGroup = new THREE.Group();
      this.group.add(this.heldGroup);
    }
    for (const q of this.heldQuads) { q.removeFromParent(); q.material.dispose(); }
    this.heldQuads = [];
    this.heldGroup.visible = !this.space;
    const kept = new Set();
    for (const h of this.space ? [] : list || []) if (modelForPicture(h.picture)) kept.add(h.id);
    for (const [id, m] of this.heldModels) if (!kept.has(id)) { m.gone = true; if (m.built) disposeLook(m.built); this.heldModels.delete(id); }
    if (this.space) return;
    const D = HELD_D;
    for (const h of list || []) {
      const dir = skyDirection(+h.yawDeg || 0, +h.pitchDeg || 0);
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending });
      m.color.setScalar(Math.max(0, +h.light || 0));
      m.map = heldTexture(this.zone, h.picture);
      const q = new THREE.Mesh(quadGeom, m);
      q.name = `held ${h.id}`;
      q.renderOrder = -6;
      q.frustumCulled = false;
      q.position.set(dir.x * D, dir.y * D, dir.z * D);
      faceTurn(dir, q.quaternion);
      q.rotateZ((+h.rollDeg || 0) * DEG);
      const w = (2 * D * Math.max(0.01, +h.size || 0)) / 3;
      q.scale.set(w, w, 1);
      q.userData.held = h;
      this.heldGroup.add(q);
      this.heldQuads.push(q);
      const model = modelForPicture(h.picture);
      if (model) this.hangHeldModel(h, q, dir, model);
    }
  }

  /**
   * A body held still whose picture stands for a model of ours (SWG's half-built station: `modelForPicture`, the game's rule) is
   * the model, as the game draws it: at the picture's own place and turn, its middle raised to where the picture paints its
   * station's, its size the painted station's. SWG's picture stands there until the model is read, and where it cannot be.
   */
  hangHeldModel(h, q, dir, model) {
    let m = this.heldModels.get(h.id);
    if (!m) {
      m = { built: null, gone: false, dir: new THREE.Vector3(), at: new THREE.Vector3(), face: new THREE.Quaternion(), light: 1, half: 0.1, q: null };
      this.heldModels.set(h.id, m);
      const mine = m;
      buildLook(modelLook(`model:${model}`), { onStatus: this.ctx?.onStatus, place: true, amid: true }).then((built) => {
        if (mine.gone) { disposeLook(built); return; }
        mine.built = built;
        this.heldGroup.add(built.root);
      }).catch((e) => console.warn('[viewer] the model held at', h.id, 'could not be read; SWG\'s picture stands there', e));
    }
    m.q = q;
    m.light = Math.max(0, +h.light || 0);
    // the picture's square is `size` half-wide 3 m out; the station fills its share of it and stands a little over its middle
    const tanHalf = Math.max(0.01, +h.size || 0) / 3;
    const rise = modelRiseTan(tanHalf);
    m.half = Math.atan(MODEL_FILL * tanHalf);
    _by.set(0, 1, 0).applyQuaternion(q.quaternion);
    m.dir.set(dir.x, dir.y, dir.z).addScaledVector(_by, rise).normalize();
    m.at.copy(m.dir).multiplyScalar(HELD_D);
    m.face.setFromAxisAngle(_bx.set(1, 0, 0).applyQuaternion(q.quaternion), Math.atan(rise)).multiply(q.quaternion);
  }

  /** The held models for this frame: placed, lit by this ground's own sun and seen through its air as every body here is. */
  heldFrame(day, sky, clock) {
    for (const m of this.heldModels.values()) {
      const b = m.built;
      if (!b) continue;
      m.q.visible = false;
      const r = HELD_D * Math.sin(m.half);
      b.placeScale = r;
      b.root.position.copy(m.at);
      b.root.scale.setScalar(r);
      const L = placeLight(HELD_SUN, HELD_SUN, day, null, b.look, m.dir);
      this.lightBody(m, m.dir, L, 'world-sun', 1);
      // (the game holds the body to the screen's white first and then lays its own light on, `modelBody.ts`' card)
      b.LU.gain.value *= m.light;
      groundShineInto(b.LU.below.value, L.dir, sky ? { daylight: daylightOf(sky, gamePlanetOf(this.zone)) } : null);
      const lw = b._light || (b._light = new THREE.Vector3());
      lw.set(L.dir.x, L.dir.y, L.dir.z);
      updateLook(b, { camera: this.S.camera, clock, sunWorld: lw, face: m.face, lightWorld: lw, tilt: 0, spin: 0, turn: MODEL_BODY_TUNE.turnDeg });
    }
  }

  /**
   * The light on a built body and the air in front of it, for this frame: its sun's power and colour (`L`, from `source`), its
   * own brightness (`gain`), and from the ground what the air lets through and adds, by the day wash or, drawn as the game does,
   * by the game's own air and its hold on a bright body.
   */
  lightBody(b, d, L, source, gain) {
    const G = this.gameLook;
    const LU = b.built.LU;
    LU.sunPower.value = L.power;
    // (read again only when it changes: a colour made or parsed each frame is garbage each frame)
    // (pass 3, W2a) a body lit by the world's sun takes that world's star as the game's air takes it (`starLinear` through
    // the `starWhite` dial, `GameLook.starColour`), so the viewer's own drawing and the game agree on a star's colour; a
    // painted, zone or held light keeps its own colour
    if (source === 'world-sun' && G && G.starColour(LU.sunColour.value)) b._lc = null;
    else if (b._lc !== L.colour) { b._lc = L.colour; const c = new THREE.Color(L.colour); LU.sunColour.value.set(c.r, c.g, c.b); }
    LU.gain.value = gain;
    // Drawn as the game does from the ground: the body held as the game holds it, its
    // white held to `seenMost` of the screen's white (below, once the air in front of it is known)
    const heldAsGame = !this.space && G && G.on && this.airDrawn;
    // the air in front of it, from the ground (none in orbit, or with the wash off)
    if (!this.space && this.wash) {
      // (seen through the ground, a body under the horizon stands in the air of the same height over it: the air down there
      // is the ground's own, and would let nothing of it through)
      let way = d;
      if (this.seeThrough && d.y < 0) { way = this._washWay || (this._washWay = { x: 0, y: 0, z: 0 }); way.x = d.x; way.y = -d.y; way.z = d.z; }
      // A body whose air is Scattered takes the ground world's own air for what comes through
      const w = b.built.airMode === 'scattered' ? airWash(way, this.washSky(), this.groundAir(), this._wash, this.washNumbers) : skyWash(way, this.washSky(), this._wash, this.washNumbers);
      LU.airLight.value.set(w.light.r, w.light.g, w.light.b);
      LU.airTrans.value.set(w.trans.r, w.trans.g, w.trans.b);
      // The drawn sun's glow in front of it is added once every sun of the frame is known (`frame`)
      b._washed = true;
      const wd = b._wd || (b._wd = { x: 0, y: 0, z: 0 });
      wd.x = d.x; wd.y = d.y; wd.z = d.z;
    } else {
      LU.airLight.value.set(0, 0, 0);
      LU.airTrans.value.set(1, 1, 1);
    }
    // Drawn as the game does, the body is seen through the game's own air as the game's card
    // sees it (`gameAir.ts`' `bodySeen`): lit by the star's light at the top of the air over pi, what comes through and the
    // air's light in front of it the twin's, in the scene's units the eye reads (the wash's own light, in its own units,
    // under the game's eye made Yavin Prime a flat white disc at dusk)
    const seen = heldAsGame ? (this._seen || (this._seen = { trans: new THREE.Vector3(), light: new THREE.Vector3(), star: new THREE.Vector3() })) : null;
    const seenAsGame = !!seen && G.bodySeen(d.x, d.y, d.z, seen);
    if (seenAsGame) {
      b._lc = null;
      LU.sunColour.value.copy(seen.star);
      LU.airTrans.value.copy(seen.trans);
      LU.airLight.value.copy(seen.light);
      b._washed = false;
    }
    if (heldAsGame) {
      // The game's rule (`skyBody.ts`, `BODY_TUNE.seenMost`): the light a white pixel of the body would send through the air,
      // times the eye's exposure, held to `seenMost` of the screen's white by one factor for the whole disc, so a moon at
      // dusk under an opening eye does not wash the frame white with its bloom and its features still read.
      const tr = LU.airTrans.value;
      const st = seenAsGame ? seen.star : null;
      const lum = st ? 0.2126 * tr.x * st.x + 0.7152 * tr.y * st.y + 0.0722 * tr.z * st.z : 0.2126 * tr.x + 0.7152 * tr.y + 0.0722 * tr.z;
      const white = L.power * lum * (LU.gain.value || 0) * G.U.exposure.value;
      const most = BODY_TUNE.seenMost;
      if (white > most) LU.gain.value *= most / white;
    }
  }

  /**
   * The system's belts in a zone, where the game hangs them and drawn by the same band (`beltBand.ts`), while the page draws as
   * the game does. The game shows space at a steady exposure and lifts its band by the eye in the dark over it; this stage stands
   * at an exposure of one, so the lift here is the two together and the band is as bright on the screen in both.
   */
  zoneBand() {
    const zb = this.space && this.gameLook?.on ? this.ctx.zoneBelts?.() || null : null;
    if (!zb || !zb.beltCount) {
      this.band?.dispose();
      this.band = this._bandKit = null;
      return;
    }
    const looks = this.gameLook.fileNow?.looks ?? null;
    if (!this.band) {
      this.band = new BeltBand(zb.beltKit, bandClip(this.S.renderer?.reversedDepthBuffer === true), looks, true);
      this.group.add(this.band.mesh);
    } else if (this._bandKit !== zb.beltKit) this.band.take(zb.beltKit, looks);
    this._bandKit = zb.beltKit;
    spaceStarsRun();
    this.band.lift = Math.pow(2, SPACE_EYE.stops);
    this.band.frame(zb);
  }

  /**
   * The way from a station of this zone to the world the zone hangs over (Endor in Endor's; `home`), for the light that world throws
   * on it (`shineWay`, the game's rule), or null where that world is not on show.
   */
  shineOf(b, d, distance) {
    const w = this.home;
    if (!w || w === b) return null;
    const e = w.row || this.ctx.effective(w.place);
    const out = b._shine || (b._shine = { x: 0, y: -1, z: 0 });
    return shineWay(d, distance, w.row ? w.row.dir : skyDirection(e.yaw ?? 0, e.pitch ?? 0), e.distance ?? 600, out) ? out : null;
  }

  disposeBody(b) {
    if (b.built) disposeLook(b.built);
    if (b.glow) { b.glow.group.removeFromParent(); b.glow.glow.material.dispose(); b.glow.disc.material.dispose(); }
  }
  disposeBodies() {
    for (const b of this.bodies) this.disposeBody(b);
    this.bodies = [];
  }
  clearStars() {
    for (const s of this.starQuads) { s.holder.removeFromParent(); s.glow?.material.dispose(); s.disc?.material.dispose(); }
    this.starQuads = [];
  }

  /** Every body built from a look: its uniforms follow the look's sliders at once. */
  syncLook(lookId) {
    for (const b of this.bodies) if (b.built && b.lookId === lookId) syncLook(b.built);
  }
  usesLook(lookId) {
    return this.bodies.some((b) => b.lookId === lookId);
  }

  // ---- aiming ----
  /**
   * Turn the camera to a direction: a body's, `size` degrees across, or that of one this view holds no body of (a body held
   * still, a belt, one that is not drawn); from the ground with the horizon kept in view. One under the horizon (`shown`
   * false) is looked for over its place on the compass. The page knows where every pick stands, so it is the one that asks.
   */
  aimAt(dir, size, shown) {
    const { yaw, pitch } = yawPitchOf(dir);
    if (this.space) {
      this.view.fov = Math.max(40, Math.min(100, size * 2.6));
      this.view.yaw = yaw;
      this.view.pitch = pitch;
    } else if (this.seeThrough && pitch < 0) {
      this.view.yaw = yaw;
      this.view.pitch = pitch;
    } else {
      // Keep both the body and the horizon on the screen: the view spans from 14 degrees under the
      // horizon (the bar covers the stage's foot) to 4 over the body's top, widened as far as 110.
      // (the viewer's fix of 5 December) Drawn as the game does, the field stays the game's (`gameFrame.ts`): a field
      // widened to fit a large body made it look up to two and a half times smaller than the game draws it.
      const held = this.gameLook?.on ? gameFov(this.gameLook.match) : null;
      const a = groundAim(pitch, size, shown, held);
      this.view.fov = a.fov;
      this.view.yaw = yaw;
      this.view.pitch = a.pitch;
    }
    this.onView?.();
  }

  /**
   * Where a body is now: under its world's system (ctx.sky), where the system's model puts it (a place
   * the system hides is hidden; one it does not name keeps SWG's rule); else SWG's rule (places.js).
   */
  where(b, e, day, sky) {
    const p = b.place;
    // a body hung in a zone besides SWG's own: where the game hangs it, the very same row (`zoneWays.js`)
    const row = this.space ? b.row : null;
    if (row) {
      const r = b._zr || (b._zr = { dir: null, shown: true, why: '', alpha: 1, j: -1, row: null });
      r.dir = row.dir;
      r.row = row;
      return r;
    }
    // (the GPU port's pass 2, wave 5) a body only a system names stands nowhere until that system is read
    if (!sky && p.systemBody) return HIDDEN;
    if (sky) {
      if (sky.model.hidden.has(p.id)) return HIDDEN;
      const j = p.systemBody ? p.itemIndex : sky.model.itemOf.get(p.id);
      if (j !== undefined) {
        const o = sky.out, d = b._sd || (b._sd = { x: 0, y: 0, z: 0 });
        d.x = o.dir[3 * j]; d.y = o.dir[3 * j + 1]; d.z = o.dir[3 * j + 2];
        if (!sky.model.itemDrawn[j]) return HIDDEN;
        // a star fades in its last degrees above the horizon, as SWG's sun slot does (not where the ground is taken away)
        const alpha = sky.model.itemStar[j] && !this.seeThrough ? Math.min(1, Math.max(0, d.y / 0.08)) : 1;
        const shown = this.seeThrough || (alpha > 0.002 && d.y > -0.3);
        return { dir: d, shown, why: shown ? '' : 'it is below the horizon', alpha, j };
      }
    }
    const at = placeDirection(p, e, day);
    // (SWG's sun and moon slots that wait their hour have no direction of their own then: only what circles or stands is seen)
    if (this.seeThrough && !at.shown && at.dir.y <= -0.3) { at.shown = true; at.why = ''; }
    at.j = -1;
    return at;
  }

  // ---- every frame ----
  frame(clock, wall = performance.now() / 1000) {
    if (!this.active) return;
    const S = this.S;
    this.applyCamera();
    const ctx = this.ctx;
    const sky = this.space ? null : ctx.sky?.() || null;
    // under a system of version 2 the day is where its sun really is; else SWG's light at the hour
    const day = this.space ? null : dayOfSky(sky, ctx.hours());
    this.lastDay = day;
    const zs = this.space ? ctx.zoneSun(this.zone) : null;
    const camera = S.camera;
    this.lastSky = sky;
    if (!this.space) { this.updateSky(day, sky); this.updateGroundStorm(day, wall); }
    else {
      S.stars.visible = ctx.starsOn();
      // (the GPU port's pass 2, wave 5) the game's night is a ground sky's
      if (this.nightGroup) { this.nightGroup.removeFromParent(); this.nightGroup = null; }
    }
    // wave 4: the game's grade for this frame, from the light the game would have here
    const G = this.gameLook;
    if (G && G.on) {
      // (the GPU port's pass 2, wave 5) in orbit, and while a world's air is not made, the eye stands at an exposure of 1 (it kept
      // the last ground sky's, as much as 15 stops after a night)
      if (this.space) { spaceSource(ctx.zoneSky?.(this.zone), G.source); G.setGrade(this.zone, 'space zone'); G.stageEye(); }
      // (pass 2, wave 4) from the ground the grade reads the world's own air at the hour (updateSky ran it this frame)
      else if (this.airDrawn) { G.airSource(G.source); G.setGrade(gamePlanetOf(this.zone), "the game's air"); }
      else {
        // a world whose air is not made (no converted sky, or not yet): a plain day's light, the night as the hour has it
        stageSource(G.source);
        G.source.space = false;
        G.source.night = 1 - (this.dl ?? 1);
        G.setGrade(this.zone, "neutral (the world's air not made)");
        G.stageEye();
      }
    }

    this.zoneBand();
    const orbit = (this.space && ctx.zoneOrbit?.()) || null;
    const turning = this.orbitFrame(orbit);
    // the zone's stars; its sun where the zone's sun is set, in true orbit where its system's suns are at this hour
    const marks = [];
    for (const s of this.starQuads) {
      const k = orbit ? this.sunOf(s, orbit.suns) : -1;
      s.holder.visible = orbit ? k >= 0 : !s.copy;
      if (!s.holder.visible) continue;
      const lit = zs && (s.isSun || k >= 0);
      const yaw = s.isSun && zs ? zs.yaw : s.g.yaw;
      const pitch = s.isSun && zs ? zs.pitch : s.g.pitch;
      const d = k >= 0 ? _sun.fromArray(orbit.sun, 3 * k) : skyDirection(yaw, pitch);
      s.holder.position.set(d.x, d.y, d.z).multiplyScalar(SPACE_STAR_R * 0.95);
      faceTurn(d, s.holder.quaternion);
      const scale = (size) => 2 * SPACE_STAR_R * 0.95 * (size / 3); // a star's square is `size` half-wide 3 m out
      const tint = lit ? zs.colour : '#ffffff';
      const bright = lit ? zs.brightness : 1;
      if (s.glow) { s.glow.scale.setScalar(scale(s.g.glowSize)); s.glow.material.color.set(tint).multiplyScalar(bright); }
      if (s.disc) { s.disc.scale.setScalar(scale(s.g.discSize)); s.disc.material.color.set(tint).multiplyScalar(bright); }
      if (k >= 0) {
        // (it dims and reddens as it goes down through the air at the world's edge, as in the game)
        _through.fromArray(turning.sky.through, 3 * k);
        s.glow?.material.color.multiply(_through);
        s.disc?.material.color.multiply(_through);
      }
      if (s.isSun) marks.push({ id: zoneSunKey(this.zone), label: 'the zone\'s sun', pos: s.holder.position, rad: SPACE_STAR_R * 0.95 * (Math.max(s.g.glowSize, s.g.discSize) * 0.2 / 3), sun: true });
    }

    if (this.space) {
      const list = this._apart || (this._apart = []);
      list.length = 0;
      for (const b of this.bodies) {
        // (its row, where it hangs besides SWG's own)
        b.row = ctx.zoneRow(b.place.id);
        const own = b.row || ctx.effective(b.place);
        const o = b._apart || (b._apart = { far: 0, sin: 0, at: SPACE_NEAR });
        o.far = own.distance ?? 600;
        o.sin = Math.sin(Math.min(89, Math.max(0.01, (own.size || 1) / 2)) * DEG);
        list.push(o);
      }
      standApart(list);
    }
    let order = 0;
    this._sunN = 0;
    for (const b of this.bodies) {
      const p = b.place;
      const e = ctx.effective(p);
      b._washed = false;
      const at = this.where(b, e, day, sky);
      const holder = b.built ? b.built.root : b.glow?.group;
      if (!holder) continue;
      holder.visible = at.shown;
      // (its own name where the sky's system holds it, whatever slot of SWG's it stands in)
      const label = (at.j >= 0 && sky.model.items[at.j]?.name) || p.shortLabel || p.label;
      if (!at.shown) { marks.push({ id: p.id, label, hidden: true }); continue; }
      const d = at.dir;
      // a zone's body hung besides SWG's own has its numbers in its row, every other its place's
      const row = at.row || null, own = row || e;
      const dist = this.space ? b._apart.at : at.j >= 0 ? systemDrawDistance(sky.out.dist[at.j]) - order++ * 0.01 : GROUND_BODY_D - order++ * 0.5;
      // under a system, the size its model has (its own dial, else its place's), so what is drawn is what hides the sun
      // (the sky round's maker P, C and I: grown and shrunk by its true distance, as the game draws it)
      const sb = at.j >= 0 ? systemBodyOf(sky, at.j, SYSTEM_BODY, this.zone ? gamePlanetOf(this.zone) : null) : null;
      const half = Math.max(0.01, ((sb ? sb.size : own.size) || 1) / 2) * DEG;
      holder.position.set(d.x, d.y, d.z).multiplyScalar(dist);
      // The ring round it sits on its outline: the circle the camera's rays graze, `ringAt` along the
      // way to it and `ringRad` across (a flat picture's outline is its own edge).
      const ring = b._ring || (b._ring = new THREE.Vector3());
      let ringAt = dist, ringRad = dist * Math.tan(half);
      if (b.built) {
        const kind = b.built.look.kind;
        // Every body fills the place's angle with its outline. A sphere of radius r, dist away, fills
        // 2 asin(r / dist). A dome bulges toward the camera, so its outline is wider than its rim and
        // is read from its profile (domeOutline). A flat sheet fills 2 atan(r / dist).
        let r, sphereR = null;
        if (kind === 'sphere' || kind === 'model') {
          const h = Math.min(half, Math.PI / 2 - 0.01);
          r = dist * Math.sin(h);
          ringAt = dist * Math.cos(h) * Math.cos(h);
          ringRad = r * Math.cos(h);
        } else if (kind === 'dome' && b.built.profile) {
          const o = domeOutline(b.built.profile, Math.min(half, Math.PI / 2 - 0.05), dist);
          r = o.scale;
          ringAt = dist - o.z * r;
          ringRad = o.rho * r;
          sphereR = dist * Math.sin(Math.min(half, Math.PI / 2 - 0.01)); // the sphere it stands for
          // (wave 5: for a volume's gas, the sphere the dome stands for: the place's own angle, so a
          // picture's dark edge beyond its disc is covered by the gas behind it, as space would be)
          b._sphereR = sphereR;
        } else {
          r = dist * Math.tan(Math.min(half, Math.PI / 2 - 0.05));
        }
        b.built.placeScale = r;
        holder.scale.setScalar(r);
        let L = placeLight(p, e, day, zs, b.look || PLACEHOLDER, d);
        if (at.j >= 0 && e.light.source === 'world-sun') {
          // lit by the real sun, from where the body really is (its phase is the system's)
          const o = sky.out, k = 3 * at.j, ld = b._sl || (b._sl = { x: 0, y: 0, z: 0 });
          ld.x = o.light[k]; ld.y = o.light[k + 1]; ld.z = o.light[k + 2];
          L = { dir: ld, power: 1, colour: '#ffffff', painted: false };
        } else if (row) {
          // lit by the zone's sun, from its own star's side where it is a body of a system (or as he holds its light)
          L = placeLight(p, ZONE_SUN, day, zs, b.look || PLACEHOLDER, d);
          if (row.light) L = { dir: row.light, power: L.power, colour: L.colour, painted: false };
        }
        // (a station beside the ships goes as dark as they do in the world's shadow, its lamps lit: the game's rule, `heldInto`; its
        // star's colour is read again each frame then, being taken from in place)
        const shaded = turning && b.built.model ? turning.light.left : null;
        if (shaded || b._held) b._lc = null;
        b._held = !!shaded;
        // (in true orbit the zone lights its bodies by its own word, and a station as it lights the ships)
        const bright = turning && !b.built.model ? orbit.bright : 1;
        this.lightBody(b, d, L, row ? 'zone-sun' : e.light.source, (own.brightness ?? 1) * (at.alpha ?? 1) * bright);
        if (b.built.model) {
          b.built.model.tint.set(1, 1, 1);
          if (shaded) heldInto(b.built.LU.sunColour.value, b.built.model.tint, shaded);
          // a station's light from below, the game's own rules: a world's shine on one in space, the land's on one in a ground's sky
          const below = b.built.LU.below.value;
          const way = this.space ? this.shineOf(b, d, own.distance ?? 600) : null;
          if (way) shineInto(below, way, L.dir);
          else if (!this.space) groundShineInto(below, L.dir, sky ? { daylight: daylightOf(sky, gamePlanetOf(this.zone)) } : null);
          else below.set(0, -1, 0, 0);
        }
        const face = faceTurn(d, b.built._face || (b.built._face = new THREE.Quaternion()));
        const lw = L.dir ? (b.built._light || (b.built._light = new THREE.Vector3())).set(L.dir.x, L.dir.y, L.dir.z) : null;
        // a body the system turns (a giant's bands): its turns a day on the sky's clock, else the place's own
        // spin (version 2: its own day in real time, degrees a real day, its clock held small)
        const v2 = at.j >= 0 && sky.model.version === 2;
        // (maker P, B and I) under a system its own spin from the system alone (none for a body locked to its parent), and its
        // pose (axis and meridian held in the system's frame) in place of the frame's turn, the place's own tilt and spin left to
        // SWG's rule, exactly as the game's frame does
        const spinDeg = sb ? sb.spin : 0;
        let ck = clock;
        if (spinDeg) { ck = sky.out.T; if (v2) { const span = (360 / spinDeg) * 64; ck -= Math.floor(ck / span) * span; } }
        // in true orbit a body of the system turns by its own day on the clock every player shares, as a share of a turn
        const z = turning && row ? orbit.rows.indexOf(row) : -1;
        const shares = z >= 0 && orbit.item[z] >= 0;
        if (shares) ck = orbit.spinTurn[z];
        roundBody(b.built, shares);
        airLit(b.built, turning ? turning.look.faces : null, z);
        // (the sky round's fixer, D) its casters' shadows in its own light, the game's rule (`build.js`' `shadeLight`)
        const shade = sb ? sb.shade : z >= 0 ? turning.look.shade?.items[z] ?? null : null;
        const poses = sb ? sb.poses : row ? row.pose : null;
        const pose = poses ? b._pose || (b._pose = new THREE.Quaternion()) : null;
        if (pose) poseQuatInto(poses, sb ? at.j : 0, pose);
        updateLook(b.built, { camera, clock: ck, sunWorld: lw || camera.position, face, lightWorld: lw, tilt: sb ? 0 : own.tilt, spin: sb ? spinDeg : shares ? 360 : own.spin, turn: own.turn ?? null, sphereRadius: sphereR, shade, pose });
      } else if (b.glow) {
        // (the GPU port's pass 2, wave 5) drawn as the game does from the ground, a sun is the air's own disc on the game's dome
        // (SWG's sun pictures are retired on WebGPU): its picture and glow are not drawn, nor laid in front of the bodies; its
        // mark stays where it stands
        if (!this.space && G && G.on && this.airDrawn) {
          b.glow.group.visible = false;
          ring.set(d.x, d.y, d.z).multiplyScalar(ringAt);
          marks.push({ id: p.id, label, pos: ring, rad: ringRad * 0.22 });
          continue;
        }
        faceTurn(d, b.glow.group.quaternion);
        const square = 2 * dist * Math.tan(half);
        const glowShare = p.swgSize > 0 ? (p.glowSize || 0) / p.swgSize : 1.4;
        b.glow.disc.scale.setScalar(square);
        b.glow.glow.scale.setScalar(square * Math.max(1, glowShare));
        // (version 2: a star's own strength too, so Tatoo II is the dimmer of the pair)
        const own = at.j >= 0 && sky.model.version === 2 ? Math.min(1.5, sky.model.itemBright[at.j]) : 1;
        const k = (e.brightness ?? 1) * (at.alpha ?? 1) * own;
        const tint = at.j >= 0 ? sky.model.items[at.j].colour : null;
        if ((tint || null) !== (b._tint || null)) {
          // a star's colour from its system, and back to the picture's own when it is taken away
          if (!b._tint0) b._tint0 = [b.glow.disc.material.color.clone(), b.glow.glow.material.color.clone()];
          if (tint) { b.glow.disc.material.color.set(tint); b.glow.glow.material.color.set(tint); }
          else { b.glow.disc.material.color.copy(b._tint0[0]); b.glow.glow.material.color.copy(b._tint0[1]); }
          b._tint = tint || null;
        }
        b.glow.disc.material.opacity = Math.min(1, k);
        b.glow.glow.material.opacity = Math.min(1, k) * 0.85;
        // (wave B) this sun as drawn, for its glow in front of the bodies beside it: its way, the tangent of its
        // glow's and its disc's half-size, and each one's colour times its opacity (the additive quads' own light)
        if (!this.space) {
          const s = this._suns[this._sunN] || (this._suns[this._sunN] = { x: 0, y: 1, z: 0, glowTan: 0, discTan: 0, glow: { r: 0, g: 0, b: 0 }, disc: { r: 0, g: 0, b: 0 } });
          this._sunN++;
          s.x = d.x; s.y = d.y; s.z = d.z;
          const th = Math.tan(half);
          s.discTan = th;
          s.glowTan = th * Math.max(1, glowShare);
          const gm = b.glow.glow.material, dm = b.glow.disc.material;
          s.glow.r = gm.color.r * gm.opacity; s.glow.g = gm.color.g * gm.opacity; s.glow.b = gm.color.b * gm.opacity;
          s.disc.r = dm.color.r * dm.opacity; s.disc.g = dm.color.g * dm.opacity; s.disc.b = dm.color.b * dm.opacity;
        }
        ringRad *= 0.22; // a sun picture's bright disc is a fifth of its square
      }
      ring.set(d.x, d.y, d.z).multiplyScalar(ringAt);
      // (a sun with no look chosen is the sun this view draws of itself: nothing is missing from it)
      marks.push({ id: p.id, label, pos: ring, rad: ringRad, nolook: !b.lookId && !b.glow });
    }
    // the bodies held still, so they are picked from the sky as any other (the ring about the disc in SWG's square)
    // (the model in its place where the picture names one: the ring about the station itself)
    if (!this.space) {
      this.heldFrame(day, sky, clock);
      for (const q of this.heldQuads) {
        const h = q.userData.held, m = q.visible ? null : this.heldModels.get(h.id);
        marks.push({ id: h.key, label: h.name, pos: m ? m.at : q.position, rad: m ? HELD_D * Math.tan(m.half) : q.scale.x * 0.42 });
      }
    }
    // the pick this view holds no body of: a belt (its name at its nearest stretch and a line along its plane), a sun the
    // game's own dome draws; and the word about a pick that is under the horizon (the page's, `ctx.pick`)
    const pick = ctx.pick?.() || null;
    if (pick && pick.dir && !marks.some((m) => m.id === pick.id && !m.hidden)) {
      const at = this._pickAt || (this._pickAt = new THREE.Vector3());
      at.set(pick.dir.x, pick.dir.y, pick.dir.z).multiplyScalar(GROUND_BODY_D);
      if (pick.belt) marks.push({ id: pick.id, label: pick.name, pos: at, rad: 0, tagOnly: true });
      else if (pick.drawnHere && pick.dir.y > 0) marks.push({ id: pick.id, label: pick.name, pos: at, rad: Math.tan(Math.max(0.25, pick.size * 0.11) * DEG) * GROUND_BODY_D });
    }
    this.pickNow = pick;
    // (wave B) the drawn sun's own glow lies in front of a body beside it as much as round it (it is the air's light about
    // the sun), so a moon near the sun is not a dark disc cut out of the halo: each washed body takes the glow of every
    // sun of the frame at its own way, times the Day wash's sun share
    if (this._sunN && this.washNumbers.sun > 0) {
      const add = this._glowAdd;
      for (const b of this.bodies) {
        if (!b._washed || !b.built) continue;
        add.r = add.g = add.b = 0;
        sunGlowAt(b._wd, this._suns, this._sunN, add, this.washNumbers.sun);
        if (add.r + add.g + add.b > 0) {
          const v = b.built.LU.airLight.value;
          v.set(v.x + add.r, v.y + add.g, v.z + add.b);
        }
      }
    }
    // wave 5: a space volume's gas stops at the zone's bodies in its way (each the sphere it fills)
    let vols = 0;
    for (let i = 0; i < this.bodies.length; i++) if (this.bodies[i].built?.vol) vols++;
    if (vols) {
      const occ = this._occ || (this._occ = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]);
      let n = 0;
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (n >= 4 || !b.built || b.built.vol || !b.built.root.visible) continue;
        const k = b.built.look.kind;
        // a sphere fills its scale; a dome stands for the sphere of the place's angle
        // (out to its air, so its glow is never drawn over by gas behind it)
        const A = b.built.look.layers.atmosphere;
        const r = k === 'sphere' || k === 'model' ? b.built.root.scale.x * (A?.on && A.form === 'rim' ? Math.max(1, +A.height || 1) : 1) : k === 'dome' ? b._sphereR || 0 : 0;
        if (!(r > 0)) continue;
        occ[n++].set(b.built.root.position.x, b.built.root.position.y, b.built.root.position.z, r);
      }
      for (let i = 0; i < this.bodies.length; i++) { const b = this.bodies[i]; if (b.built?.vol && b.built.root.visible) volumeOccluders(b.built.vol, occ, n); }
    }
    this.markData = marks;
    this.updateMarks(marks);
  }

  /**
   * The sky's colours at the hour. Under a world's system an eclipse dims the daylight (by the share of
   * the sun's light that reaches the ground), and the night light (moons and a giant) brightens the night.
   */
  updateSky(day, sky = null) {
    const U = this.skyU, C = this.cols;
    const s = day.sun.y;
    let dl = smooth(s, -0.12, 0.25);
    let dusk = s > -0.2 ? Math.exp(-Math.abs(s) * 7) : 0;
    if (sky) {
      // (the sky round's fixer, E, F and I) the shade's share of the air's light, as the game's daylight is
      const lightShare = 0.06 + 0.94 * daylightOf(sky, this.zone ? gamePlanetOf(this.zone) : null);
      dl *= lightShare;
      dusk *= lightShare;
    }
    lerpColour(C.nightZ, C.dayZ, dl, U.zenith.value);
    lerpColour(C.nightH, C.dayH, dl, U.horizon.value);
    if (sky && sky.out.night > 0) {
      // the night light: a moonlit blue, as far as a bright full giant
      const lift = Math.min(1, sky.out.night / 2.5) * (1 - dl);
      U.zenith.value.lerp(C.moonZ, lift * 0.75);
      U.horizon.value.lerp(C.moonH, lift * 0.75);
    }
    U.horizon.value.lerp(C.dusk, dusk * 0.55);
    lerpColour(C.nightG, C.dayG, dl, U.ground.value);
    U.sunDir.value.set(day.sun.x, day.sun.y, day.sun.z);
    U.glowAmt.value = dl * 0.55 + dusk * 0.35;
    // the stars come out as the day goes
    this.S.stars.visible = this.ctx.starsOn() && dl < 0.35;
    this.dl = dl;
    // (the GPU port's pass 2, wave 4) drawn as the game does: the world's own air at the hour (gameAir.ts: the game's
    // record, fit, twin, tables and dome, on this sphere), the ground's far edge the air's horizon, and the stars shown
    // only below the level light the game hides them above; a world whose air is not made yet keeps this plain view
    U.game.value = 0;
    const G = this.gameLook;
    this.airDrawn = false;
    let night = null;
    let ground = null;
    if (G?.on) {
      const a = G.useWorld(this.zone);
      // (the GPU port's pass 2, wave 5) under the system the game follows, the day's unbroken count the page hands over
      if (G.frameAir(a, this.ctx.hours(), this.ctx.count ? this.ctx.count() : NaN)) {
        this.airDrawn = true;
        if (this.skyDome.material !== a.dome) this.skyDome.material = a.dome;
        U.horizon.value.copy(G.fog);
        U.glowAmt.value = 0;
        // this stage's star field is no part of the game's sky: none while the game's air draws; (wave 5) the game's own night
        // is (its stars, the Milky Way, the towns' glow: `src/sky/night/`), and the ground is hazed as the game's haze pass
        // hazes a solid (`gameAir.ts`' `groundMaterial`)
        this.S.stars.visible = false;
        night = G.nightFor(this.zone);
        ground = G.groundMaterial();
      }
    }
    if (!this.airDrawn && this.skyDome.material !== this.skyMat) this.skyDome.material = this.skyMat;
    const gm = ground || this.groundCapMat;
    if (this.groundCap.material !== gm) this.groundCap.material = gm;
    if (this.nightGroup !== night) {
      this.nightGroup?.removeFromParent();
      this.nightGroup = night;
      if (night) this.group.add(night);
    }
  }

  /** Wave 4: the ground's own storm, when the world we stand on has storm cells (its planet look's clouds). */
  updateGroundStorm(day, wall) {
    const U = this.skyU;
    const L = this.ctx.worldLook?.()?.layers?.clouds || null;
    const on = !!(L && L.on && L.storm?.on);
    const cells = this.groundCells;
    this.groundStorms.step(wall, on, stormDial(L, 'rate', 1), stormDial(L, 'bright', 1.6), 0.3, cells);
    // (the colour is read again only when it changes: parsing it makes strings)
    if (on && L.storm.colour !== this._flashCol) { this._flashCol = L.storm.colour; U.flashColour.value.setStyle(/^#[0-9a-f]{6}$/i.test(L.storm.colour || '') ? L.storm.colour : '#d8e0ff'); }
    // a flash is a glow on the sky: strong by night, all but lost in the day's light
    const nightK = 0.1 + 0.9 * (1 - (this.dl ?? 0));
    let amb = 0;
    for (let i = 0; i < STORM_SLOTS; i++) {
      const c = cells[i].value, u = U.flash[i].value;
      if (!(c.w > 0)) { if (u.w !== 0) u.w = 0; continue; }
      const f = groundFlash(c.x, c.y, c.z, this._gf);
      // the shader reads the bearing (x, z, a unit along the ground) and the height of the centre (y)
      const ch = Math.sqrt(f.x * f.x + f.z * f.z) || 1;
      const w = c.w * nightK * 0.35;
      u.set(f.x / ch, f.y, f.z / ch, w * f.k);
      amb += w * f.near * 0.18;
      const sz = f.size * (0.7 + 0.3 * this.groundStorms.sizeOf(i));
      U.flashInv[i].value = 1 / (sz * sz);
    }
    if (U.flashAmb.value !== amb) U.flashAmb.value = amb;
  }

  // ---- the marks: a ring round the selected body, a name by every other ----
  updateMarks(items) {
    const host = this.marksEl;
    const cam = this.S.camera;
    const W = host.clientWidth, H = host.clientHeight;
    const seen = new Set();
    const v = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    // A body faces the camera, so off the view's middle perspective draws it as a stretched, shifted
    // ellipse: the ring is fitted to its rim's four points as they land on the screen.
    const rim = (pos, rad) => {
      const len = pos.length() || 1;
      const f = bodyFrame({ x: pos.x / len, y: pos.y / len, z: pos.z / len });
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        v.set(pos.x + (f.right.x * a + f.up.x * b) * rad, pos.y + (f.right.y * a + f.up.y * b) * rad, pos.z + (f.right.z * a + f.up.z * b) * rad);
        if (v.dot(fwd) <= 0) return null;
        v.project(cam);
        const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
    };
    this.updateLines(W, H, v, fwd);
    for (const it of items) {
      let m = this.marks.get(it.id);
      if (!m) {
        const elm = document.createElement('button');
        elm.type = 'button';
        elm.className = 'mark';
        const ring = document.createElement('span');
        ring.className = 'ring';
        const tag = document.createElement('span');
        tag.className = 'tag';
        elm.append(ring, tag);
        elm.addEventListener('click', () => this.onPick?.(it.id));
        host.append(elm);
        m = { el: elm, ring, tag, text: '' };
        this.marks.set(it.id, m);
      }
      seen.add(it.id);
      const sel = it.id === this.selected;
      const text = it.label + (it.nolook ? ' (no look)' : '');
      if (m.text !== text) { m.tag.textContent = text; m.text = text; }
      m.el.classList.toggle('sel', sel);
      m.el.classList.toggle('sun', !!it.sun);
      if (it.hidden || !it.pos) { m.el.hidden = true; continue; }
      const below = !this.space && !this.seeThrough && it.pos.y < -GROUND_R * 0.01;
      const e = below ? null : rim(it.pos, it.rad || 1);
      if (!e || e.x < -0.2 * W || e.x > 1.2 * W || e.y < -0.2 * H || e.y > 1.2 * H) { m.el.hidden = true; continue; }
      m.el.hidden = false;
      // (a belt fills the sky: its name alone, no ring, or it would take the clicks meant for the bodies in front of it)
      m.ring.hidden = !!it.tagOnly;
      if (it.tagOnly) {
        m.r = undefined;
        m.el.style.transform = `translate(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px)`;
        m.tag.style.top = '4px';
        continue;
      }
      const pad = sel ? 6 : 2;
      const rx = Math.max(5, e.rx) + pad, ry = Math.max(5, e.ry) + pad;
      m.r = Math.max(rx, ry);
      m.x = e.x;
      m.y = e.y;
      m.el.style.transform = `translate(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px)`;
      m.ring.style.width = `${(2 * rx).toFixed(1)}px`;
      m.ring.style.height = `${(2 * ry).toFixed(1)}px`;
      m.ring.style.left = `${(-rx).toFixed(1)}px`;
      m.ring.style.top = `${(-ry).toFixed(1)}px`;
      m.tag.style.top = `${(ry + 3).toFixed(1)}px`;
    }
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.el.remove(); this.marks.delete(id); }
  }

  /**
   * The lines over the sky: the dashed one along a picked belt's plane, the thin horizon where the ground is taken away, and
   * the word about a pick that is under the horizon, over its place on the compass and clear of the page's bar.
   */
  updateLines(W, H, v, fwd) {
    const pick = this.pickNow;
    if (!this.lines) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'skylines');
      const path = (cls) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('class', cls); svg.append(p); return p; };
      const word = document.createElement('div');
      word.className = 'underword';
      this.lines = { belt: path('belt'), horizon: path('horizon'), word, beltOn: false, horizonOn: false, under: '', side: 0 };
      this.marksEl.append(svg, word);
    }
    const L = this.lines;
    const belt = pick?.belt && this.active ? pick.normal : null;
    if (belt || L.beltOn) L.belt.setAttribute('d', belt ? this.ringPath(belt, W, H, v, fwd, !this.space && !this.seeThrough) : '');
    L.beltOn = !!belt;
    const horizon = this.seeThrough && this.active && !this.space;
    if (horizon || L.horizonOn) L.horizon.setAttribute('d', horizon ? this.ringPath(UP, W, H, v, fwd, false) : '');
    L.horizonOn = horizon;
    const under = this.active && !this.space && !this.seeThrough && pick?.under ? pick.under : '';
    L.word.hidden = !under;
    if (!under) return;
    // at its bearing on the horizon; where that is out of the view, at the side it is on, the arrow the way to turn
    const d = pick.dir, h = Math.sqrt(d.x * d.x + d.z * d.z) || 1;
    v.set(d.x / h, 0, d.z / h);
    const cam = this.S.camera;
    const ahead = v.x * fwd.x + v.z * fwd.z > 0;
    const right = v.x * -fwd.z + v.z * fwd.x > 0;
    v.project(cam);
    const at = ((v.x + 1) / 2) * W, side = ahead && at >= 0 && at <= W ? 0 : (ahead ? at > W : right) ? 1 : -1;
    if (under !== L.under || side !== L.side) {
      L.under = under;
      L.side = side;
      L.word.textContent = side === 0 ? `↓ ${under} here` : side < 0 ? `← ${under}` : `${under} →`;
    }
    const half = L.word.offsetWidth / 2 + 10;
    const x = side === 0 ? Math.min(W - half, Math.max(half, at)) : side > 0 ? W - half : half;
    const y = Math.min(H - this.foot - 26, Math.max(120, ahead ? ((1 - v.y) / 2) * H - 24 : H));
    L.word.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
  }

  /** The great circle square to `n` as it lands on the picture, as a path; the part under the horizon left out where `cut`. */
  ringPath(n, W, H, v, fwd, cut) {
    // two units square to n and to each other
    const ax = Math.abs(n.y) < 0.9 ? 0 : 1, ay = ax ? 0 : 1;
    let ux = ay * n.z, uy = -ax * n.z, uz = ax * n.y - ay * n.x;
    const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= l; uy /= l; uz /= l;
    const wx = n.y * uz - n.z * uy, wy = n.z * ux - n.x * uz, wz = n.x * uy - n.y * ux;
    const cam = this.S.camera;
    let d = '', on = false;
    for (let k = 0; k <= 240; k++) {
      const a = (k / 240) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
      v.set(ux * c + wx * s, uy * c + wy * s, uz * c + wz * s);
      if ((cut && v.y < 0) || v.dot(fwd) < 0.05) { on = false; continue; }
      v.project(cam);
      d += `${on ? 'L' : 'M'}${(((v.x + 1) / 2) * W).toFixed(1)} ${(((1 - v.y) / 2) * H).toFixed(1)}`;
      on = true;
    }
    return d;
  }

  /** A click on the sky (not a drag) picks the smallest body whose ring holds it. */
  pickAt(cx, cy) {
    const host = this.marksEl.getBoundingClientRect();
    const x = cx - host.left, y = cy - host.top;
    let best = null;
    for (const [id, m] of this.marks) {
      if (m.el.hidden || m.r === undefined) continue;
      const d = Math.hypot(x - m.x, y - m.y);
      if (d <= m.r + 6 && (!best || m.r < best.r)) best = { id, r: m.r };
    }
    if (best) this.onPick?.(best.id);
  }
}
