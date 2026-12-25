// The engines' light on the card: the glow in a nozzle and the plume behind it, a graph each, both reading one row a nozzle
// (`src/vehicles/engineLook.ts` writes it) and the numbers of `src/vehicles/engineTune.ts` live. Hazed at their own distance and
// lifted by the eye as every glow of the game's is; the plume added over the picture, the nozzle laid over it.
//
// **The nozzle** lies in the bell: a middle so bright that it shows white, a ring of the family's colour round it, a fire that turns
// slowly, fine ribs across a long band with a brighter cell here and there between them, the lip a little darker, and a dull red a
// while after the engine is off. The ring's light stops short of where the picture's film curve would show its colour as white,
// however bright the middle burns. It hides the metal it lies on as it lights up, so a sunlit bell does not wash its colour out by
// day. It is seen from behind only. Far off it is widened to a few pixels and dimmed for it, since a
// light smaller than a pixel comes and goes as the ship moves.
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
  attribute,
  cameraProjectionMatrix,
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

/** What a nozzle's row holds, and what both graphs make of it before they begin. */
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
  // A hair nearer the eye than the metal it lies on, and never more than a hair: a push that grows with the distance brings a far light out
  // through the plate in front of it.
  m.positionNode = r.at.xyz.add(r.side.xyz.mul(x)).add(r.up.xyz.mul(y)).sub(r.dir.mul(r.side.w).mul(x).mul(x)).add(widen).add(n.mul(min(r.far.mul(0.0006), 0.03)));

  const wide = varying(r.a.div(r.b), 'vEngineWide');
  const q = varying(vec2(x.mul(r.a.div(r.b)), y), 'vEngineAt');
  const ends = varying(r.up.w, 'vEngineEnds');
  const light = varying(r.at.w, 'vEngineLight');
  const seen = varying(smoothstep(0, 0.15, dot(r.dir, n)).mul(dimmed).mul(r.more.z), 'vEngineSeen');
  const edge = varying(r.edge, 'vEngineEdge');
  const core = varying(r.core, 'vEngineCore');
  const band = varying(r.more.y, 'vEngineBand');
  const cone = varying(r.spike.z, 'vEngineCone');

  // How deep inside the outline, 0 at the rim and 1 in the middle of its short way; where a cone stands in the middle, 1 half way between it and the rim.
  const k = abs(q).sub(vec2(wide, 1).sub(ends));
  const within = ends.sub(length(max(k, 0))).sub(min(max(k.x, k.y), 0));
  const inside = smoothstep(0, max(fwidth(within), 1e-4), within);
  const ring = min(within, float(1).sub(within).sub(cone)).mul(2).div(max(float(1).sub(cone), 0.05));
  const deep = select(cone.greaterThan(0), ring, within);
  const pix = fwidth(q.y);
  const lit = Fn(() => {
    const spin = dial(() => ENGINE_CLOCK.at * wholeTurns(T.turn) * Math.PI * 2);
    const turning = (dir: number, size: number): Any => {
      const c = cos(spin.mul(dir).add(core.w.mul(6.2832)));
      const s = sin(spin.mul(dir).add(core.w.mul(6.2832)));
      const round = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)));
      const along = q.add(vec2(c, s).mul(0.8));
      return vec3(mix(round, along, band).mul(size), core.w.mul(97));
    };
    const fire = noise(turning(1, 2.3), float(4096)).mul(0.6).add(noise(turning(-2, 4.1), float(4096)).mul(0.4));
    // (A long band is lit evenly: half as much of it there.)
    const deepFire = dial(() => T.fire).mul(float(1).sub(band.mul(0.5))).mul(float(1).sub(smoothstep(0.12, 0.45, pix)));
    const burning = float(1).add(fire.mul(2).sub(1).mul(deepFire).mul(2));
    // The ribs across a band, gone where they are finer than a pixel.
    const each = q.x.div(dial(() => T.ribEvery));
    const rib = dial(() => T.rib).mul(band).mul(float(1).sub(smoothstep(0.2, 0.5, fwidth(each))));
    const cell = step(0.75, hash(vec3(floor(each), core.w.mul(97), 3))).mul(dial(() => T.cells)).mul(band).mul(float(1).sub(smoothstep(0.2, 0.5, fwidth(each))));
    const ribs = float(1).sub(rib.mul(smoothstep(0.3, 0.5, abs(fract(each).sub(0.5))))).mul(cell.add(1));
    // The harder it burns, the wider the white; its edge is round, but for a little of the fire.
    const white = smoothstep(dial(() => T.coreFrom), dial(() => T.coreTo), deep.add(light.sub(1).mul(0.25)).mul(mix(float(1), burning, dial(() => T.ragged))));
    const lip = mix(dial(() => T.lip), float(1), smoothstep(0, 0.45, deep));
    const heat = burns(light).mul(burning).mul(ribs);
    const asked = heat.mul(dial(() => T.bright.edge * T.glow * T.surface));
    const held = asked.div(asked.div(dial(() => T.ringMost)).add(1));
    const middle = heat.mul(mix(dial(() => T.bright.core * T.glow * T.surface), dial(() => T.bright.band * T.glow * T.surface), band));
    const flame = mix(edge.rgb.mul(held), core.rgb.mul(middle), white).mul(lip);
    // A lit engine's light hides the metal under it; as it goes out, or is turned down to nothing, the metal is seen again; and one that has
    // just gone out glows, never one that runs. (What is not red in it goes first as it cools.)
    const alight = min(light.mul(4), 1);
    const covers = min(light.mul(dial(() => 4 * Math.min(1, T.glow * T.surface))), 1);
    const hot = edge.w;
    const ember = vec3(1, hot.mul(dial(() => COOLING_COLOUR[1])), hot.mul(dial(() => COOLING_COLOUR[2]))).mul(hot.mul(hot)).mul(dial(() => T.bright.ember * T.glow)).mul(float(1).sub(alight));
    return vec4(flame.add(ember), covers).mul(inside).mul(seen);
  })();
  const glowing = withGlow(lit);
  finish(m, aired(glowing.rgb, glowing.a), null);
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
