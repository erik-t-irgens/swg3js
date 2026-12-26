// The engines' light on the card: the fire in a nozzle, the plume behind it and the flare across it, a graph each, all reading one row a
// nozzle (`src/vehicles/engineLook.ts` writes it) and the numbers of `src/vehicles/engineTune.ts` live. Hazed at their own distance and
// lifted by the eye as every glow of the game's is; plume and flare added over the picture, the nozzle laid over it.
//
// **The nozzle** is a hole with a fire at its bottom. What is drawn is one flat shape across its mouth, and each pixel of it goes on in along
// its own line of sight, as if the shape were open: down a bell that draws in evenly to a burning plate, and it shows what that line meets.
// The plate burns in the family's colour at its edge and so bright that it shows white where it is thick. The wall is as bright as that edge
// where the two meet and darkens toward the lip as fast as the plate, seen from there, grows small; and the lip hides the fire from the side
// because it stands in front of it. On the plate a slow turning, and by the family streaks or a wheel of petals; across a long band fine ribs
// with a brighter cell here and there between them. The light of that edge and of the wall stops short of where the picture's film curve would
// show its colour as white, however bright the white fire is made. Once the engine is off the plate cools through red, down where it is. The
// light hides the metal it lies on as it comes up, so a sunlit bell does not wash its colour out by day. It is seen from behind only. Far off
// it is widened to a few pixels and dimmed for it, since a light smaller than a pixel comes and goes as the ship moves, and its fire is spread
// evenly over those pixels.
//
// **The flare** is what an eye or a lens adds to a light too strong for it, and is told by how much of that fire can be seen from here.
//
// **The plume** is a soft body of light and not a picture: each pixel looks along its own line through a box round it and adds up
// what is there, so there is no edge from any side and a long band's plume is one sheet. The picture's own depth cannot be read
// while the picture is being drawn, so where a plume meets something solid is asked once a pixel, at the place its line comes
// nearest the plume's middle, a radius nearer the eye: the metal round a nozzle never cuts it, and a wall in front hides it.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { hazeOwnNode } from '../../sky/air/airHaze.ts';
import { withGlow } from '../../sky/exposure/eyeBuffer.ts';
import { COOLING_COLOUR, ENGINE_CLOCK, ENGINE_LOOK as T } from '../../vehicles/engineTune.ts';
import { finish, program } from './gpuPrograms.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const {
  Fn,
  Loop,
  abs,
  acos,
  atan,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  positionGeometry,
  positionView,
  pow,
  renderGroup,
  screenSize,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} = TSL as Any;

/** How many times a plume's line is looked at on its way through. */
const LOOKS = 8;

/** One of the look's numbers, read once a picture. */
const dial = (read: () => number): Any => uniform(read()).setGroup(renderGroup).onRenderUpdate(read);
/** How the light climbs with how hard the engine burns, the nozzle's and the plume's alike. */
const burns = (light: Any): Any => pow(max(light, 0), dial(() => T.climbs));

/**
 * The light as it comes through the air in front of it, and how much of what is behind it stays hidden: our sky's haze (which adds its own light in
 * front of what is hidden), or the fog of SWG's own sky, which takes from both and adds nothing.
 */
function aired(rgb: Any, hides: Any): Any {
  const hazed = hazeOwnNode(rgb, float(1).sub(hides));
  if (hazed) return vec4(hazed, hides);
  const thick = uniform(0).setGroup(renderGroup).onRenderUpdate((f: Any) => (f.scene?.fog?.isFogExp2 === true ? (f.scene.fog.density as number) : 0));
  const deep = length(positionView).mul(thick);
  return vec4(rgb, hides).mul(exp(deep.mul(deep).negate()));
}

/**
 * Where the eye is from the place the rows are told from. The mesh stands at the frame's own eye, so in the frame's own view it is nothing; it is
 * taken in doubles before it is handed over, or far from the world's middle the difference of two places on the card would jump by a millimetre.
 */
function eyeFromMesh(f: Any, self: Any): void {
  const c = f.camera.matrixWorld.elements;
  const m = f.object.matrixWorld.elements;
  self.value.set(c[12] - m[12], c[13] - m[13], c[14] - m[14]);
}

/** What a nozzle's row holds, and what every graph makes of it before it begins. */
function row(): Any {
  const at = attribute('eAt', 'vec4');
  const side = attribute('eSide', 'vec4');
  const up = attribute('eUp', 'vec4');
  const a = max(length(side.xyz), 1e-4);
  const b = max(length(up.xyz), 1e-4);
  const e = uniform(new THREE.Vector3()).onObjectUpdate(eyeFromMesh).sub(at.xyz);
  const far = max(length(e), 1e-3);
  return {
    at, side, up, a, b, e, far,
    edge: attribute('eEdge', 'vec4'),
    plume: attribute('ePlume', 'vec4'),
    core: attribute('eCore', 'vec4'),
    more: attribute('eMore', 'vec4'),
    spike: attribute('eSpike', 'vec4'),
    bell: attribute('eBell', 'vec4'),
    dir: cross(side.xyz, up.xyz).div(a.mul(b)),
    /** Metres a pixel covers at the nozzle. */
    pixel: far.div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y).mul(0.5)),
  };
}

/** Smooth noise, 0 to 1, on a plane and in a body; `round` is how many cells its third way goes before it starts over. */
const hash = (p: Any): Any => {
  const q = fract(p.mul(0.1031));
  const r = q.add(dot(q, q.yzx.add(33.33)));
  return fract(r.x.add(r.y).mul(r.z));
};
function noise(p: Any, round: Any): Any {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const w = f.mul(f).mul(float(3).sub(f.mul(2))).toVar();
  const z0 = mod(i.z, round).toVar();
  const z1 = mod(i.z.add(1), round).toVar();
  const c = (x: number, y: number, z: Any): Any => hash(vec3(i.x.add(x), i.y.add(y), z));
  const flat = (z: Any): Any => mix(mix(c(0, 0, z), c(1, 0, z), w.x), mix(c(0, 1, z), c(1, 1, z), w.x), w.y);
  return mix(flat(z0), flat(z1), w.z);
}
const wholeTurns = (perSecond: number): number => Math.max(1, Math.round(perSecond * ENGINE_CLOCK.every));

/** How far inside the nozzle's outline a place is, in half heights: 1 in the middle of its short way, 0 at the rim, less than 0 outside. */
const insideOf = (p: Any, half: Any, ends: Any): Any => {
  const k = abs(p).sub(half);
  return ends.sub(length(max(k, 0))).sub(min(max(k.x, k.y), 0));
};

/** How often the wall is asked where the line meets it: each asking lands between the last and the wall, and the fourth on it, to a hundredth of a half height where a line does more than graze the lip. */
const ASKED = 4;

/**
 * Where a line of sight that comes in through the nozzle's mouth at `q` and goes `slope` to the side for each step inward ends: how far in,
 * and how far inside the edge of the burning plate it is there (less than 0: it met the wall first). The bell is the mouth's own outline drawn
 * in evenly, `taper` for each step inward, down to the plate `deep` below; everything in half heights of the mouth.
 *
 * How far outside the wall the line is grows ever faster along it, as it does out of any body with no hollows, so from the plate's own depth
 * Newton's steps come back to the wall and never past it.
 */
function bellMeets(q: Any, slope: Any, deep: Any, taper: Any, half: Any, ends: Any): { far: Any; room: Any } {
  const room = insideOf(q.add(slope.mul(deep)), half, ends).sub(taper.mul(deep)).toVar();
  let far = deep;
  for (let i = 0; i < ASKED; i++) {
    const p = q.add(slope.mul(far)).toVar();
    const k = abs(p).sub(half).toVar();
    const out = max(k, 0).toVar();
    const off = length(out).toVar();
    const go = slope.mul(select(p.lessThan(0), vec2(-1), vec2(1))).toVar();
    const faster = select(off.greaterThan(1e-5), dot(out, go).div(max(off, 1e-5)), select(k.x.greaterThan(k.y), go.x, go.y)).add(taper);
    const outside = off.add(min(max(k.x, k.y), 0)).sub(ends).add(taper.mul(far));
    far = clamp(far.sub(outside.div(max(faster, 1e-4))), 0, deep).toVar();
  }
  return { far: select(room.greaterThan(0), deep, far), room };
}

/**
 * How brightly a plate that burns evenly lights the bell's wall `up` above it, against the wall at the plate's own edge: the share of what the
 * wall looks out on that the plate fills. Added up whole, for a round plate and for one that runs on to both sides (`long` 1), with the
 * wall leaning out by `taper`. Then what comes from wall to wall: the deeper the bell, the more of what the wall sees is lit wall.
 */
function wallLight(up: Any, plate: Any, taper: Any, deep: Any, long: Any): Any {
  const wide = plate.add(taper.mul(up)).toVar();
  const lean = sqrt(taper.mul(taper).add(1)).toVar();
  const over = wide.add(plate).toVar();
  const across = lean.mul(sqrt(over.mul(over).add(up.mul(up)))).toVar();
  const strip = float(1).sub(taper.mul(over).add(up).div(across)).mul(0.5).toVar();
  const round = wide.mul(wide).add(plate.mul(plate)).add(up.mul(up)).div(across).sub(up).div(wide.mul(lean).mul(2)).sub(taper.div(lean).mul(strip));
  const seen = clamp(mix(round, strip, long).mul(2).mul(lean).mul(lean.add(taper)), 0, 1).toVar();
  return seen.mul(float(1).sub(seen).mul(min(deep.div(3), 1)).add(1));
}

/**
 * How much of the mouth the white fire at the bottom of a nozzle would cover with no lip in front of it, how much of that the lip leaves to be seen
 * from where the eye is, and how far the fire lies out of the mouth's middle as it is seen from there, in half heights across and up.
 *
 * The white goes over into the family's colour toward the plate's edge, and is as much light as an even patch that ends half way through that. From far
 * enough off all lines of sight run side by side, so through the mouth one sees the mouth's own outline laid on the plate, that far aside; what is left of the patch
 * is what the two outlines have in common: two circles, or behind a long band two oblongs.
 */
function fireOf(r: Any): { share: Any; left: Any; aside: Any } {
  const white = r.bell.y.mul(dial(() => 1 - T.whole / 2)).toVar();
  const wide = r.a.div(r.b).toVar();
  const long = wide.sub(1).add(white).toVar();
  const aside = vec2(dot(r.e, r.side.xyz).div(r.a), dot(r.e, r.up.xyz).div(r.b)).div(max(dot(r.e, r.dir), r.far.mul(1e-3))).mul(r.bell.x).toVar();
  // (A band's round ends are taken as one circle, which being moved along the band hides the less the longer that is.)
  const off = max(length(vec2(aside.x.div(wide), aside.y)), 1e-4).toVar();
  const w2 = white.mul(white).toVar();
  // Half the angle each circle's part of the common edge is seen under from its own middle, by its cosine.
  const c = clamp(off.mul(off).add(1).sub(w2).div(off.mul(2)), -1, 1).toVar();
  const k = clamp(off.mul(off).sub(1).add(w2).div(off.mul(white).mul(2)), -1, 1).toVar();
  const piece = (cosine: Any): Any => acos(cosine).sub(cosine.mul(sqrt(float(1).sub(cosine.mul(cosine)))));
  const round = piece(c).div(w2).add(piece(k)).div(Math.PI);
  const oblong = clamp(white.add(1).sub(abs(aside.y)).div(white.mul(2)), 0, 1).mul(clamp(long.add(wide).sub(abs(aside.x)).div(long.mul(2)), 0, 1));
  return { share: white.mul(long).div(wide), left: mix(round, oblong, float(1).sub(r.up.w.div(wide))), aside };
}

/** Round a cone: where between the metal (0) and the middle of the ring (1) its white begins and is whole; how dim the ring is at the metal, and where it is that no more. */
const RING = { from: 0.3, whole: 0.95, dim: 0.35, lit: 0.45 };

/**
 * The fire round a cone that stands in a nozzle's middle: a thin ring between the cone and the rim, white half way between them, dimmer and in the family's
 * own colour toward the metal on either side. It lies in the mouth itself and has no depth, so it stays on its metal wherever it is seen from. `within`
 * is how far inside the rim a place is, `cone` how wide the cone is there, `pix` a pixel, all in half heights.
 */
function ringRoundCone(within: Any, cone: Any, pix: Any): { white: Any; lights: Any } {
  const wide = max(float(1).sub(cone), 0.05).toVar();
  const way = min(within, wide.sub(within)).mul(2).div(wide).toVar();
  const soft = pix.div(wide).toVar();
  return { white: smoothstep(float(RING.from).sub(soft), float(RING.whole).add(soft), way), lights: mix(float(RING.dim), float(1), smoothstep(0, RING.lit, way)) };
}

/** The petals of a wheel, as many as the lights on the wall round it. */
const PETALS = 14;
/** How bright those lights are against the white fire; and what the petals and the hub cover of the plate between them, and the lights of the wall: what is left of either where a pixel is wider than one of them. */
const WHEEL = { lights: 0.4, plate: 0.823, wall: 0.075 };

/**
 * A wheel lying on the plate: a hub and petals round it, and a ring of lights half way up the wall, one behind the gap between two petals. How
 * much of the white middle's light each place has; between them is the family's own colour. `on` is where the line of sight ends, `plate` how
 * wide the plate is, `up` how far from the plate to the lip, and `pix` a pixel, all but `up` in half heights of the mouth.
 */
function wheel(on: Any, plate: Any, up: Any, pix: Any): { petals: Any; lights: Any } {
  const rho = length(on).div(plate).toVar();
  const fine = pix.div(plate).toVar();
  const soft = max(fine.mul(0.6), 0.015).toVar();
  const turn = fract(atan(on.y, on.x).mul(PETALS / (2 * Math.PI))).sub(0.5).toVar();
  // From the middle of the nearest gap between two petals, along the circle, in half widths of the plate.
  const gap = float(0.5).sub(abs(turn)).mul(rho).mul((2 * Math.PI) / PETALS);
  const petal = smoothstep(soft.negate(), soft.add(0.03), gap.sub(0.02)).mul(smoothstep(soft.negate(), soft.add(0.04), rho.sub(0.3)));
  const hub = float(1).sub(smoothstep(soft.negate(), soft.add(0.04), rho.sub(0.23)));
  // (What stands between them is metal in the fire's own light, not a gap in it.)
  const lit = max(petal, hub).mul(0.7).add(0.3);
  const off = vec2(float(0.5).sub(abs(turn)).mul(3.6), up.sub(0.42).mul(3.4));
  const spot = float(1).sub(smoothstep(0, 1, length(off)));
  // Told apart until a pixel is as wide as one of them: the petals on the plate, and the lights on the wall, which is wider half way up.
  const gone = (pixel: Any): Any => smoothstep(0.07, 0.2, pixel);
  return { petals: mix(lit, float(WHEEL.plate), gone(fine)), lights: mix(spot, float(WHEEL.wall), gone(pix.mul(2).div(plate.add(1)))) };
}

export function engineNozzleNode(): NodeMaterial {
  const m = program('gpu: engine nozzles', false);
  const r = row();
  const x = positionGeometry.x;
  const y = positionGeometry.y;
  // As it lies across the line of sight: its two ways flattened onto the picture, each made at least so many pixels long.
  const n = r.e.div(r.far);
  const flat = (v: Any): Any => v.sub(n.mul(dot(v, n)));
  const S = flat(r.side.xyz);
  const U = flat(r.up.xyz);
  const least = r.pixel.mul(dial(() => T.spark));
  const long = max(length(S), 1e-6);
  const across = S.div(long);
  const aside = cross(n, across);
  const high = dot(U, aside);
  const longer = max(long, least);
  const higher = max(abs(high), least);
  const widen = across.mul(longer.sub(long)).mul(x).add(aside.mul(higher.sub(abs(high))).mul(select(high.lessThan(0), -1, 1)).mul(y));
  const dimmed = pow(max(long.mul(abs(high)).div(longer.mul(higher)), 1e-6), dial(() => T.dims));
  const mouth = r.side.xyz.mul(x).add(r.up.xyz.mul(y)).sub(r.dir.mul(r.side.w).mul(x).mul(x)).toVar();
  // A hair nearer the eye than the metal it lies on, and never more than a hair: a push that grows with the distance brings a far light out
  // through the plate in front of it.
  m.positionNode = r.at.xyz.add(mouth).add(widen).add(n.mul(min(r.far.mul(0.0006), 0.03)));

  const wide = varying(r.a.div(r.b), 'vEngineWide');
  const q = varying(vec2(x.mul(r.a.div(r.b)), y), 'vEngineAt');
  const ends = varying(r.up.w, 'vEngineEnds');
  const light = varying(r.at.w, 'vEngineLight');
  const seen = varying(smoothstep(0, 0.15, dot(r.dir, n)).mul(dimmed).mul(r.more.z), 'vEngineSeen');
  const edge = varying(r.edge, 'vEngineEdge');
  const core = varying(r.core, 'vEngineCore');
  const band = varying(r.more.y, 'vEngineBand');
  const cone = varying(r.spike.z, 'vEngineCone');
  const bell = varying(r.bell, 'vEngineBell');
  // The line of sight as it comes in through the mouth: across, up and into the bell.
  const sight = mouth.sub(r.e);
  const into = varying(vec3(dot(sight, r.side.xyz).div(r.a), dot(sight, r.up.xyz).div(r.b), dot(sight, r.dir).negate()), 'vEngineInto');
  // And how much of the whole mouth is white fire from here.
  const fires = fireOf(r);
  const given = varying(fires.share.mul(fires.left), 'vEngineGiven');

  const half = vec2(wide, 1).sub(ends);
  const within = insideOf(q, half, ends);
  const inside = smoothstep(0, max(fwidth(within), 1e-4), within);
  const pix = fwidth(q.y);
  const lit = Fn(() => {
    // What the line of sight ends on, past the mouth: the burning plate at the bottom of the bell, or its wall.
    const deep = bell.x;
    const plate = bell.y;
    const taper = float(1).sub(plate).div(deep).toVar();
    const slope = into.xy.div(max(into.z, 1e-4)).toVar();
    const { far, room } = bellMeets(q, slope, deep, taper, half, ends);
    const on = q.add(slope.mul(far)).toVar();
    const spin = dial(() => ENGINE_CLOCK.at * wholeTurns(T.turn) * Math.PI * 2);
    const turning = (dir: number, size: number): Any => {
      const c = cos(spin.mul(dir).add(core.w.mul(6.2832)));
      const s = sin(spin.mul(dir).add(core.w.mul(6.2832)));
      const round = vec2(on.x.mul(c).sub(on.y.mul(s)), on.x.mul(s).add(on.y.mul(c)));
      const along = on.add(vec2(c, s).mul(0.8));
      return vec3(mix(round, along, band).mul(size), core.w.mul(97));
    };
    const fire = noise(turning(1, 2.3), float(4096)).mul(0.6).add(noise(turning(-2, 4.1), float(4096)).mul(0.4));
    // (A long band is lit evenly: half as much of it there.)
    const deepFire = dial(() => T.fire).mul(float(1).sub(band.mul(0.5))).mul(float(1).sub(smoothstep(0.12, 0.45, pix)));
    const burning = float(1).add(fire.mul(2).sub(1).mul(deepFire).mul(2));
    // The ribs across a band, gone where they are finer than a pixel.
    const each = on.x.div(dial(() => T.ribEvery));
    const rib = dial(() => T.rib).mul(band).mul(float(1).sub(smoothstep(0.2, 0.5, fwidth(each))));
    const cell = step(0.75, hash(vec3(floor(each), core.w.mul(97), 3))).mul(dial(() => T.cells)).mul(band).mul(float(1).sub(smoothstep(0.2, 0.5, fwidth(each))));
    const ribs = float(1).sub(rib.mul(smoothstep(0.3, 0.5, abs(fract(each).sub(0.5))))).mul(cell.add(1));
    // What lies on the plate, by the family: 1 a torn fire, its streaks running on up the wall, slowly; 2 a wheel of petals, with lights round it on
    // the wall. Told no finer than a pixel, and far off it comes to as much light as it was.
    const streaked = float(1).sub(abs(bell.z.sub(1)));
    const wheeled = max(bell.z.sub(1), 0);
    const streak = noise(vec3(on.mul(5).add(core.w.mul(61)), far.mul(0.8).add(dial(() => ENGINE_CLOCK.at * wholeTurns(T.turn * 2)))), dial(() => wholeTurns(T.turn * 2)));
    const torn = float(1).add(smoothstep(0.25, 0.75, streak).sub(0.5).mul(0.9).mul(streaked).mul(float(1).sub(smoothstep(0.08, 0.25, pix))));
    const heat = burns(light).mul(burning).mul(ribs).mul(torn);
    // The plate is a body of fire, thinnest at its edge: it burns there in the family's own colour, and white where it is thick.
    const soft = pix.mul(0.5).div(plate).toVar();
    const thick = smoothstep(soft.negate(), dial(() => T.whole).add(soft), room.div(plate));
    const { petals, lights: spots } = wheel(on, plate, deep.sub(far).div(deep), pix);
    const close = select(room.greaterThan(0), thick.mul(mix(float(1), petals, wheeled)), spots.mul(wheeled).mul(WHEEL.lights));
    // A bell a few pixels wide is what those pixels average to, or its fire would come and go as it moves under them: all the white that can be
    // seen from here, and what lies on the plate and the wall with it, spread over the mouth.
    const spread = mix(given, mix(float(WHEEL.lights * WHEEL.wall), float(WHEEL.plate), given), wheeled);
    const hole = mix(close, spread, smoothstep(0.15, 0.45, pix)).toVar();
    const wall = wallLight(deep.sub(far), plate, taper, deep, float(1).sub(ends.div(wide))).toVar();
    // Where a cone stands in the nozzle there is no such hole, and the fire is the ring round it.
    const ring = ringRoundCone(within, cone, pix);
    const white = select(cone.greaterThan(0), ring.white, hole);
    const lights = select(cone.greaterThan(0), ring.lights, wall);
    const asked = heat.mul(dial(() => T.bright.edge * T.glow * T.surface));
    const held = asked.div(asked.div(dial(() => T.ringMost)).add(1));
    const middle = heat.mul(mix(dial(() => T.bright.core * T.glow * T.surface), dial(() => T.bright.band * T.glow * T.surface), band));
    const flame = mix(edge.rgb.mul(held).mul(lights), core.rgb.mul(middle), white);
    // A lit engine's light hides the metal under it; as it goes out, or is turned down to nothing, the metal is seen again; and one that has
    // just gone out glows, never one that runs. (What is not red in it goes first as it cools.)
    const alight = min(light.mul(4), 1);
    const covers = min(light.mul(dial(() => 4 * Math.min(1, T.glow * T.surface))), 1);
    const hot = edge.w;
    const ember = vec3(1, hot.mul(dial(() => COOLING_COLOUR[1])), hot.mul(dial(() => COOLING_COLOUR[2]))).mul(hot.mul(hot)).mul(lights).mul(dial(() => T.bright.ember * T.glow)).mul(float(1).sub(alight));
    return vec4(flame.add(ember), covers).mul(inside).mul(seen);
  })();
  const glowing = withGlow(lit);
  finish(m, aired(glowing.rgb, glowing.a), null);
  return m as NodeMaterial;
}

/** The light of a flare in its middle against white paper with its slider at 1: as much as lies over the dark metal round the brightest engines of the corvette in the films. */
const FLARE = 1.1;
/** A flare's half height: so many of the nozzle's own, but no less and no more than these shares of the picture's height. */
const HALO = { wide: 4.5, least: 0.008, most: 0.13 };

/**
 * The flare across an engine one looks into: a soft round glow of its own colour and a thin level streak, as a lens and an eye make of any light too
 * strong for them. It is told by how much of the fire the lip leaves to be seen from here and by how hard it burns, and it goes sooner than the
 * fire does as the engine turns away, for it is the engine one looks into that dazzles; a small light far off has a small one. It lies flat to the
 * picture a little nearer the eye than the engine, all of it at one depth, so the engine's own bell does not cut it. A wall in front of the engine
 * hides it, and something narrower than the flare hides as much of it as lies behind that thing: the rest still shows round it.
 */
export function engineFlareNode(): NodeMaterial {
  const m = program('gpu: engine flares', false);
  const r = row();
  const x = positionGeometry.x;
  const y = positionGeometry.y;
  const n = r.e.div(r.far);
  const facing = dot(r.dir, n);
  const plate = r.bell.y;
  const { left, aside } = fireOf(r);
  const shows = left.mul(max(facing, 0)).toVar();
  // What is left of the fire is seen on the eye's own side of the mouth, and the flare lies over that.
  const over = n.sub(r.dir.mul(facing)).mul(r.b).mul(r.bell.x).div(max(facing, 1e-3)).mul(min(float(0.8).div(max(length(aside), 1e-3)), 1));
  const high = r.b.div(r.pixel);
  const near = high.div(high.add(6));
  // (A small plate gives less light to flare with: the corvette's gives all of it. Round a cone the light is a thin ring and the middle is bare metal, with
  // nothing in it to flare.)
  const fire = select(r.spike.x.greaterThan(0), 0, min(plate.mul(plate).mul(1.8), 1));
  const strong = burns(r.at.w).mul(fire).mul(shows).mul(shows).mul(near).mul(r.more.z).mul(dial(() => T.flare)).toVar();
  // (An engine with nothing to show is folded away to nothing, and costs no pixel.)
  const tall = clamp(r.b.mul(HALO.wide), r.pixel.mul(screenSize.y).mul(HALO.least), r.pixel.mul(screenSize.y).mul(HALO.most)).mul(select(strong.greaterThan(0.004), 1, 0)).toVar();
  // Which way is right in the picture being drawn, and which is up.
  const right = vec4(1, 0, 0, 0).mul(cameraViewMatrix).xyz;
  const above = vec4(0, 1, 0, 0).mul(cameraViewMatrix).xyz;
  // A long band glows all along itself, however the ship lies, and throws no streak.
  const band = r.more.y;
  const lies = r.side.xyz.sub(n.mul(dot(r.side.xyz, n)));
  const half = length(lies).mul(band);
  const along = normalize(mix(right, lies.div(max(length(lies), 1e-6)), band));
  const upon = normalize(mix(above, cross(n, along), band));
  // (The arms' ends, the shape's third number, go out as far as the streak runs; the glow is as wide as it is high.)
  const arm = mix(float(1), mix(max(dial(() => T.flareLong), 1), float(1), band), positionGeometry.z);
  const reaches = select(x.lessThan(0), half.negate(), half).add(x.mul(tall).mul(arm)).toVar();
  m.positionNode = r.at.xyz.add(over).add(n.mul(min(r.b.mul(2), r.far.mul(0.5)))).add(along.mul(reaches)).add(upon.mul(y).mul(tall));

  const p = varying(vec2(reaches.div(max(tall, 1e-6)), y), 'vFlareAt');
  const size = varying(vec3(half.div(max(tall, 1e-6)), dial(() => T.flareLong), float(1).sub(band)), 'vFlareSize');
  const hue = varying(vec4(r.edge.rgb, strong), 'vFlareHue');
  const lit = Fn(() => {
    const out = max(float(1).sub(length(vec2(max(abs(p.x).sub(size.x), 0), p.y))), 0).toVar();
    const halo = out.mul(out).mul(out);
    const thin = p.y.mul(28);
    const run = max(float(1).sub(abs(p.x).div(max(size.y, 1e-3))), 0).toVar();
    const streak = exp(thin.mul(thin).negate()).mul(run.mul(run)).mul(0.3).mul(size.z);
    return vec4(hue.rgb.mul(halo.add(streak)).mul(hue.w).mul(dial(() => FLARE * T.glow * T.surface)), 1);
  })();
  finish(m, vec4(aired(withGlow(lit).rgb, float(0)).rgb, 1), null);
  return m as NodeMaterial;
}

export function enginePlumeNode(): NodeMaterial {
  const m = program('gpu: engine plumes', false);
  const r = row();
  // Never thinner than a pixel and a half: far off it is widened, and dimmed for it.
  const b = max(r.b, r.pixel.mul(0.8));
  const a = r.a.add(b.sub(r.b));
  const spill = dial(() => T.spill);
  const long = max(r.plume.w, 1e-3);
  const bow = r.side.w;
  const lo = vec3(a.add(b.mul(spill)).negate(), b.mul(spill.add(1)).negate(), bow.negate());
  const hi = vec3(lo.x.negate(), lo.y.negate(), long);
  const here = mix(lo, hi, positionGeometry.mul(vec3(0.5, 0.5, 1)).add(vec3(0.5, 0.5, 0)));
  const across = r.side.xyz.div(r.a);
  const up = r.up.xyz.div(r.b);
  m.positionNode = r.at.xyz.add(across.mul(here.x)).add(up.mul(here.y)).add(r.dir.mul(here.z));

  const to = varying(here, 'vPlumeTo');
  const from = varying(vec3(dot(r.e, across), dot(r.e, up), dot(r.e, r.dir)), 'vPlumeFrom');
  const size = varying(vec4(a, b, long, bow), 'vPlumeSize');
  const hue = varying(vec4(r.plume.rgb, burns(r.at.w).mul(r.b.div(b)).mul(r.more.z)), 'vPlumeHue');
  const seed = varying(r.core.w, 'vPlumeSeed');
  const tear = varying(r.more.x, 'vPlumeTear');
  const spike = varying(r.spike, 'vPlumeSpike');

  // The line of sight through the box: from the eye (0) to the far side, which is what is drawn (1).
  const d = to.sub(from);
  const safe = select(abs(d).lessThan(1e-6), vec3(1e-6), d);
  const top = vec3(size.x.add(size.y.mul(spill)), size.y.mul(spill.add(1)), size.z);
  const bottom = vec3(top.x.negate(), top.y.negate(), size.w.negate());
  const p0 = bottom.sub(from).div(safe);
  const p1 = top.sub(from).div(safe);
  const first = min(p0, p1);
  const box = clamp(max(max(first.x, first.y), first.z), 0, 1);
  // Where the box of a band bent round a hull begins is not where its light does: the band's ends lie farther ahead than its middle, and between
  // them the box reaches into the hull. A line that comes in there meets no light until it crosses the band's own bent face; held against the
  // scene any sooner, the light behind that face showed in the rooms in front of it.
  const bent = size.w.div(size.x.mul(size.x));
  const into = from.add(d.mul(box));
  const lacks = into.z.add(bent.mul(into.x).mul(into.x));
  const climb = d.z.add(bent.mul(into.x).mul(d.x).mul(2));
  const bends = bent.mul(d.x).mul(d.x);
  const crosses = box.add(lacks.mul(-2).div(max(climb.add(sqrt(max(climb.mul(climb).sub(bends.mul(lacks).mul(4)), 0))), 1e-8)));
  const enter = select(lacks.greaterThan(0), box, min(crosses, 1));
  const length3 = max(length(d), 1e-4);

  // Where the line comes nearest the plume's middle (a band's is its whole width), and from there as much nearer the eye as the nozzle's
  // own round wall stands: seen from the side the bell hides what is in it. Looked at along the plume it is the whole radius, or the metal
  // round the nozzle would cut the light that spills over it.
  const flat = vec2(size.y.div(size.x), 1);
  const o2 = from.xy.mul(flat);
  const d2 = d.xy.mul(flat);
  const nearest = clamp(dot(o2, d2).negate().div(max(dot(d2, d2), 1e-8)), enter, 1);
  const beside = o2.add(d2.mul(nearest));
  const wall = sqrt(max(float(1).sub(dot(beside, beside).div(size.y.mul(size.y))), 0));
  const straight = d.z.div(length3);
  const nearer = mix(wall, float(1), smoothstep(0.2, 0.6, abs(straight)));
  // The cone in the nozzle's middle ends the line where it meets it: what glows behind it is not seen. How thick it is where the line is, is
  // `thick` at the eye and `thins` more at the line's end; the line meets it where it is as far from the axis as that.
  const thick = spike.x.sub(spike.y.mul(from.z));
  const thins = spike.y.mul(d.z).negate();
  const A0 = dot(d.xy, d.xy).sub(thins.mul(thins));
  const A = select(abs(A0).lessThan(1e-7), float(1e-7), A0);
  const B = dot(from.xy, d.xy).sub(thick.mul(thins));
  const root = B.mul(B).sub(A.mul(dot(from.xy, from.xy).sub(thick.mul(thick))));
  const half = sqrt(max(root, 0));
  const meets = (t: Any): Any => select(t.greaterThan(0).and(thick.add(thins.mul(t)).greaterThan(0)).and(from.z.add(d.z.mul(t)).greaterThan(0)), t, 2);
  const cone = select(spike.x.greaterThan(0).and(root.greaterThan(0)), min(meets(B.negate().sub(half).div(A)), meets(B.negate().add(half).div(A))), 2).toVar();
  const onCone = cone.lessThan(1);
  // (Its outline is let through a little, so it is no hard edge where the metal is not quite a cone.)
  const girth = max(thick.add(thins.mul(cone)), 1e-4);
  const whole = smoothstep(0, 0.5, root.div(abs(A).mul(girth).mul(girth)));
  const until = max(mix(float(1), min(cone, 1), whole), enter).toVar();
  // (An end that stands in the plume, seen from behind it, is looked over too.)
  const ahead = select(onCone.and(d.z.lessThan(-1e-5)).and(spike.w.lessThan(size.z)), spike.w.sub(from.z).div(min(d.z, -1e-5)), 1);
  const tested = max(min(nearest.sub(size.y.mul(nearer).div(length3)), until.sub(select(onCone, size.y.mul(0.35).div(length3), 0)), ahead), mix(enter, float(1), 0.02));
  const clip = cameraProjectionMatrix.mul(vec4(positionView.mul(tested), 1));
  m.depthNode = clip.z.div(clip.w);

  const lit = Fn(() => {
    const pace = until.sub(enter).div(LOOKS).toVar();
    const t = enter.add(pace.mul(0.5)).toVar();
    const sum = float(0).toVar();
    const flow = dial(() => ENGINE_CLOCK.at * wholeTurns(T.rush));
    const round = dial(() => wholeTurns(T.rush));
    const nearFrom = dial(() => T.nearFrom);
    const nearTo = dial(() => T.nearTo);
    const taper = dial(() => T.taper);
    Loop(LOOKS, () => {
      const p = from.add(d.mul(t)).toVar();
      const bent = p.x.div(size.x);
      const s = p.z.add(size.w.mul(bent).mul(bent)).div(size.z).toVar();
      const radius = size.y.mul(spill.add(1)).mul(mix(float(1), taper, clamp(s, 0, 1)));
      const off = vec2(max(abs(p.x).sub(max(size.x.sub(size.y), 0)), 0), p.y).div(radius);
      const g = max(float(1).sub(dot(off, off)), 0).toVar();
      const h = max(float(1).sub(s), 0).toVar();
      // It leaves the metal in its middle first and round its edge a little later, so its foot is round and not a cut.
      const foot = smoothstep(0, 0.4, s.mul(size.z).div(size.y).add(float(1).sub(dot(off, off).mul(spill.add(1)).mul(spill.add(1))).mul(0.5)));
      const w = g.mul(g).mul(h).mul(h).mul(select(s.lessThan(0), 0, 1)).mul(foot).toVar();
      w.mulAssign(smoothstep(nearFrom, nearTo, t.mul(length3)));
      // What leaves round a cone leaves the middle dark: nothing hangs over the metal.
      w.mulAssign(smoothstep(0, max(spike.z, 1e-4), length(off).mul(spill.add(1))));
      sum.addAssign(w);
      t.addAssign(pace);
    });
    // Licks: holes that eat into it the more the farther back and the farther out, read once a line where it comes nearest the middle, so they are not
    // averaged away through its depth; they stream away from the nozzle.
    const at = from.add(d.mul(nearest)).toVar();
    const back = clamp(at.z.add(size.w).div(size.z), 0, 1);
    const cell = (many: number, along: number): Any => noise(vec3(at.xy.div(size.y).mul(many).add(seed.mul(61)), at.z.div(size.y).mul(along).sub(flow)), round);
    const lick = cell(1.3, 0.45).mul(0.6).add(cell(2.9, 1).mul(0.4));
    const hole = back.mul(0.55).add(dot(beside, beside).div(size.y.mul(size.y)).mul(0.5)).add(0.1);
    const torn = mix(float(1), smoothstep(hole, hole.add(0.22), lick).mul(1.3), tear);
    // How much light the line met, in half heights of the nozzle; it comes toward full and never past it.
    const much = sum.mul(pace).mul(length3).div(size.y);
    const some = float(1).sub(exp(much.mul(-1.2))).mul(torn).mul(mix(float(1), dial(() => T.endOn), straight.mul(straight)));
    return vec4(hue.rgb.mul(some).mul(hue.w).mul(dial(() => T.bright.plume * T.glow)), 1);
  })();
  finish(m, vec4(aired(withGlow(lit).rgb, float(0)).rgb, 1), null);
  return m as NodeMaterial;
}
