// The light of a flash and of engines and bolts **in** the clouds, summed along the ways the eye looks: a small grid laid over the view (`GLOW_GRID`),
// worked by one compute a frame that asks for it and read by the clouds' composite at each pixel's own place (`glowOver`, `cloudGlowGpu.ts`).
//
// Along each column it goes from the eye outward through the cloud the light bake holds, and keeps at the end of each slice (`cloudGlowCut.ts`) how much of the view the
// cloud has covered so far and the light it has sent back so far. So a pixel whose ray ends at a hull reads what lies before that hull, and one that
// ends in the sky all of it. All of a ray's clouds are in it, each lit where it stands: the trace has one mean distance for them together, and a light
// worked at that one place jumps where the mean slides from one cloud to the next.
//
//   - **a flash** (`glowBallCompute`): its ball as it lights the cloud at each place, held back by all the cloud between, in a small picture of its
//     own that stands as long as the flash. A few looks from each pixel toward the flash find other cells of the bake in the next pixel, and
//     draw them as patches on the storm; many looks from places a good way apart, read softly between, do not.
//   - **an engine or a bolt**: what it gives a stretch of the ray, worked whole over that stretch by the angle it is seen under, so that a small light
//     has the strength it has however long the stretch and wherever it falls in it.
//
// Every place is this frame's own. Nothing is carried from the frame before, so nothing trails, and nothing is drawn by chance, so nothing flickers.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { Storage3DTexture } from 'three/webgpu';
import type { SheetOps } from './cirrusSheet.ts';
import { CLOUD_GLOW, GLOW_LIGHTS } from './cloudGlow.ts';
import { CUT, CUT_NOW } from './cloudGlowCut.ts';
import { GLOW_BALL, GLOW_FIXED, GLOW_GRID, GLOW_U, ballAtOf, ballPlaceOf, coneMeets, flashOnOf, glowRowNodes, nearOf, roundTapsOf, type GlowFlash, type GlowGridNode, type GlowRowNodes, type GlowSource } from './cloudGlowGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, array, atan, dot, exp, float, instanceIndex, int, ivec3, max, min, mix, normalize, renderGroup, select, sqrt, storageTexture3D, texture3D, uniform, vec3, vec4 } = TSL as Any;

/** What of the march's own frame the computes read: the eye's height (`p0.z`), the lens (`p1.x`, `p1.y`) and the camera's turn. */
export interface GlowGridFrame {
  p0: THREE.Vector4;
  p1: THREE.Vector4;
  turn: THREE.Matrix3;
}

function picture(across: number, up: number, deep: number, name: string): Storage3DTexture {
  const t = new Storage3DTexture(across, up, deep);
  t.name = name;
  t.type = THREE.HalfFloatType;
  t.format = THREE.RGBAFormat;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  (t as Any).wrapR = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  return t;
}

/** The places a column keeps at the most: the eye's, and the end of each slice. */
const ENDS = CUT.most + 1;
/** The two pictures, made once a session (the card's memory is taken with the programs that read them): the grid's, rgb the light so far and w the share of the view covered so far; and the ball's. */
export const GLOW_PICTURES = (() => {
  let grid: Storage3DTexture | null = null;
  let ball: Storage3DTexture | null = null;
  return {
    get grid(): Storage3DTexture {
      return (grid ??= picture(GLOW_GRID.across, GLOW_GRID.up, ENDS, 'fx.gpu.clouds.glow.grid'));
    },
    get ball(): Storage3DTexture {
      return (ball ??= picture(GLOW_BALL.across, GLOW_BALL.up, GLOW_BALL.deep, 'fx.gpu.clouds.glow.ball'));
    },
  };
})();

/** The computes' workgroups, kept (nothing made a frame): a thread a column, and a thread a cell of the ball's picture. */
export const GLOW_DISPATCH: { grid: [number, number, number]; ball: [number, number, number] } = {
  grid: [(GLOW_GRID.across * GLOW_GRID.up) / 64, 1, 1],
  ball: [(GLOW_BALL.across * GLOW_BALL.up * GLOW_BALL.deep) / 64, 1, 1],
};

/**
 * The grid as the composite reads it, for one program: across the picture by a cubic B-spline, four filtered taps for one. A dark heap before a lit cloud goes from light to dark in less
 * than a column, and read by one tap its slanting edge stood in small stairs, a column wide each.
 */
export function glowGridNodes(o: SheetOps<Any>): GlowGridNode {
  const T = texture3D(GLOW_PICTURES.grid);
  const deep = (s: Any): Any => float(s).add(0.5).div(ENDS);
  return {
    one: (at, s) => vec4(T.sample(vec3(at.x, at.y, deep(s))).level(0)),
    round: (at) => {
      const x = roundTapsOf<Any>(o, at.x.mul(GLOW_GRID.across).sub(0.5));
      const y = roundTapsOf<Any>(o, at.y.mul(GLOW_GRID.up).sub(0.5));
      const place = (a: Any, n: number): Any => a.add(0.5).div(n).toVar();
      const [x0, x1, y0, y1] = [place(x.first, GLOW_GRID.across), place(x.second, GLOW_GRID.across), place(y.first, GLOW_GRID.up), place(y.second, GLOW_GRID.up)];
      return (s) => {
        const z = deep(s).toVar();
        const tap = (a: Any, b: Any): Any => vec4(T.sample(vec3(a, b, z)).level(0));
        return mix(mix(tap(x0, y0), tap(x1, y0), x.share), mix(tap(x0, y1), tap(x1, y1), x.share), y.share);
      };
    },
  };
}

const own = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);

/** The flash as the rules read it, out of its rows. */
function flashOf(rows: GlowRowNodes): GlowFlash<Any> {
  const m = rows.flash(0).toVar('swgFlashM');
  const w = rows.flash(2).toVar('swgFlashW');
  const h = rows.flash(3).toVar('swgFlashH');
  return { cx: m.x, cy: m.y, cz: m.z, in: m.w, ax: w.x, ay: w.y, az: w.z, along: w.w, foot: h.x, head: h.y };
}

/** The compute of a flash's ball: how brightly each place round it is lit, the ball's own fall and the cloud on the way there both in it. */
export function glowBallCompute(s: GlowSource, u: GlowGridFrame): Any {
  const o = s.o;
  const { across, up, deep, looks } = GLOW_BALL;
  return Fn(() => {
    const P0 = own(u.p0);
    const rows = glowRowNodes(own);
    const bake = s.bake(own);
    const idx = int(instanceIndex).toVar('swgBallIdx');
    const k = int(idx.div(int(across * up))).toVar('swgBallK');
    const row = idx.sub(k.mul(int(across * up))).toVar('swgBallRow');
    const j = int(row.div(int(across))).toVar('swgBallJ');
    const i = row.sub(j.mul(int(across))).toVar('swgBallI');
    const F = flashOf(rows);
    const at = ballPlaceOf(o, float(i).add(0.5).div(across), float(j).add(0.5).div(up), float(k).add(0.5).div(deep), F);
    const p = vec3(at.x, at.y, at.z).toVar('swgBallP');
    const lit = float(flashOnOf(o, p.x, p.y, p.z, F)).toVar('swgBallLit');
    If(lit.greaterThan(0), () => {
      const step = vec3(F.cx, F.cy, F.cz).sub(p).div(looks).toVar('swgBallStep');
      const q = p.add(step.mul(0.5)).toVar('swgBallQ');
      const deepness = float(0).toVar('swgBallDeep');
      Loop({ start: int(0), end: int(looks), type: 'int', condition: '<', name: 'bl' }, () => {
        deepness.addAssign(bake.at(q, q.y.add(P0.z)));
        q.addAssign(step);
      });
      lit.assign(lit.div(deepness.mul(step.length()).mul(GLOW_FIXED.cloudHeld).add(1)));
    });
    storageTexture3D(GLOW_PICTURES.ball, ivec3(i, j, k), vec4(lit, 0, 0, 0)).toWriteOnly().toStack();
  })().computeKernel([64]);
}

/** The compute of the grid: one column a thread, from the eye outward. */
export function glowGridCompute(s: GlowSource, u: GlowGridFrame): Any {
  const o = s.o;
  const K = GLOW_GRID;
  return Fn(() => {
    const P0 = own(u.p0);
    const P1 = own(u.p1);
    const TURN = own(u.turn);
    const HOW = own(GLOW_U.how);
    const rows = glowRowNodes(own);
    const count = rows.count;
    const bake = s.bake(own);
    const ball = texture3D(GLOW_PICTURES.ball);
    const idx = int(instanceIndex).toVar('swgGridIdx');
    const j = int(idx.div(int(K.across))).toVar('swgGridJ');
    const i = idx.sub(j.mul(int(K.across))).toVar('swgGridI');
    const nx = float(i).add(0.5).div(K.across).mul(2).sub(1);
    const ny = float(j).add(0.5).div(K.up).mul(2).sub(1);
    const dir = normalize(TURN.mul(vec3(nx.mul(P1.x), ny.mul(P1.y), -1))).toVar('swgGridDir');
    // The lights this column meets, one after another, each with all that the walk below asks of it: how far out it is nearest the ray, how far off the ray (squared), how wide it is there and
    // how far along the ray either way it reaches; how much of the way it shines goes along the ray, and how much from the light straight toward the ray (against `wide`, for the stretch
    // right by it), how much of it goes only that way, and how thick the cloud it stands in is; its colour and one over its reach (squared).
    const place = array('vec4', GLOW_LIGHTS).toVar('swgGridPlace');
    const shines = array('vec4', GLOW_LIGHTS).toVar('swgGridShines');
    const colour = array('vec4', GLOW_LIGHTS).toVar('swgGridColour');
    const met = int(0).toVar('swgGridMet');
    // How far out this column is lit at all.
    const lit = float(0).toVar('swgGridLit');
    Loop({ start: int(0), end: int(count.x), type: 'int', condition: '<', name: 'gm' }, ({ gm }: Any) => {
      If(coneMeets(rows, gm, dir), () => {
        const a = rows.light(gm, 0).toVar('swgGridLa');
        const b = rows.light(gm, 1).toVar('swgGridLb');
        const n = nearOf(o, dir.x, dir.y, dir.z, { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z });
        const reach2 = b.w.mul(b.w).toVar('swgGridReach');
        If(n.near2.lessThan(reach2), () => {
          const way = rows.light(gm, 3).toVar('swgGridWay');
          const mid = a.xyz.add(b.xyz).mul(0.5).toVar('swgGridMid');
          // (No narrower than a good share of a column is there, so that a small light does not come and go between two of them as the view turns.)
          const least = n.at.mul(P1.x).mul((2 * K.soft) / K.across);
          const half2 = a.w.mul(a.w);
          // (And a line of light is as bright from afar as its length says and from close by as one over the distance, so a bolt's streak is one streak at any frame rate.)
          const wide = sqrt(n.off2.add(half2).add(n.long.mul(sqrt(n.near2.add(half2))).mul(1 / Math.PI)).add(least.mul(least))).toVar('swgGridWide');
          const chord = sqrt(reach2.sub(n.off2)).toVar('swgGridChord');
          place.element(met).assign(vec4(n.at, n.off2, wide, chord));
          const along = dot(dir, way.xyz).toVar('swgGridAlong');
          shines.element(met).assign(vec4(along, n.at.mul(along).sub(n.qx.mul(way.x)).sub(n.qy.mul(way.y)).sub(n.qz.mul(way.z)).div(wide), way.w, float(bake.at(mid, mid.y.add(P0.z)))));
          colour.element(met).assign(vec4(rows.light(gm, 2).rgb, float(1).div(reach2)));
          lit.assign(max(lit, n.at.add(chord)));
          met.addAssign(int(1));
        });
      });
    });
    const F = flashOf(rows);
    // Whether the ray meets the flash's ball: squeezed along the way the ball is long, it is a round one.
    const squeezed = (x: Any): Any => { const w = vec3(F.ax, F.ay, F.az); return x.add(w.mul(dot(x, w).mul(sqrt(float(F.along).add(1)).sub(1)))); };
    const toBall = squeezed(vec3(F.cx, F.cy, F.cz)).toVar('swgGridToBall');
    const ballWay = squeezed(dir).toVar('swgGridBallWay');
    const nearest = toBall.sub(ballWay.mul(max(dot(toBall, ballWay).div(dot(ballWay, ballWay)), 0))).toVar('swgGridNearest');
    const flashes = count.y.greaterThan(0.5).and(dot(nearest, nearest).mul(F.in).mul(F.in).lessThan(1));
    const inBall = select(flashes, float(1), float(0)).toVar('swgGridInBall');
    lit.assign(max(lit, inBall.mul(dot(vec3(F.cx, F.cy, F.cz), dir).add(float(GLOW_FIXED.flashLong).div(F.in)))));
    // (A column that meets neither it nor a light holds nought and is not walked, however much cloud is in it: with nothing lit there, what the cloud covers is never asked.)
    const walked = float(met).add(inBall).toVar('swgGridWalked');
    const flash = rows.flash(1).rgb.toVar('swgGridFlash');
    const through = float(1).toVar('swgGridThrough');
    const light = vec3(0).toVar('swgGridLight');
    const rhos = array('float', CUT.looks).toVar('swgGridRhos');
    const parts = array('float', CUT.looks).toVar('swgGridParts');
    // (One place past the last slice's end is written too, the same: what is read there reads a little of the place behind it.)
    Loop({ start: int(0), end: int(min(HOW.x.add(2), ENDS)), type: 'int', condition: '<', name: 'gz' }, ({ gz }: Any) => {
      storageTexture3D(GLOW_PICTURES.grid, ivec3(i, j, gz), vec4(min(light, vec3(K.most)), float(1).sub(through))).toWriteOnly().toStack();
      If(walked.greaterThan(0.5).and(through.greaterThan(K.least)).and(gz.lessThan(int(HOW.x))), () => {
        const S = rows.slice(gz);
        const from = float(S.from).toVar('swgGridFrom');
        const to = float(S.to).toVar('swgGridTo');
        const long = to.sub(from).div(CUT.looks).toVar('swgGridLong');
        // The cloud first, at each look: what this stretch sends back of what falls on it is no more than comes to it, however deep it is.
        Loop({ start: int(0), end: int(CUT.looks), type: 'int', condition: '<', name: 'gq' }, ({ gq }: Any) => {
          const p = dir.mul(from.add(float(gq).add(0.5).mul(long))).toVar('swgGridP');
          const rho = float(K.air).toVar('swgGridRho');
          // (Past all that is lit in this column only what the cloud covers is wanted, and no outline of it is seen: read plainly there, for an eighth of the reads.)
          If(from.lessThan(lit), () => {
            rho.addAssign(bake.round(p, p.y.add(P0.z)));
          }).Else(() => {
            rho.addAssign(bake.at(p, p.y.add(P0.z)));
          });
          const part = through.mul(float(1).sub(exp(rho.mul(long).negate()))).toVar('swgGridPart');
          If(inBall.greaterThan(0.5), () => {
            const c = ballAtOf(o, p.x, p.y, p.z, F);
            light.addAssign(flash.mul(part).mul(vec4(ball.sample(vec3(c.x, c.y, c.z)).level(0)).x));
          });
          rhos.element(gq).assign(rho);
          parts.element(gq).assign(part);
          through.subAssign(part);
        });
        // Then each light, over the three of them at once.
        const [l0, l1, l2] = [0, 1, 2].map((n) => int(n));
        const rho = vec3(rhos.element(l0), rhos.element(l1), rhos.element(l2)).toVar('swgGridRho3');
        const part = vec3(parts.element(l0), parts.element(l1), parts.element(l2)).toVar('swgGridPart3');
        Loop({ start: int(0), end: met, type: 'int', condition: '<', name: 'gl' }, ({ gl }: Any) => {
          const q = place.element(gl).toVar('swgGridQ');
          If(from.lessThan(q.x.add(q.w)).and(to.greaterThan(q.x.sub(q.w))), () => {
            const w = shines.element(gl).toVar('swgGridW');
            const c = colour.element(gl).toVar('swgGridC');
            const t = vec3(0.5, 1.5, 2.5).mul(long).add(from).toVar('swgGridT');
            const by = t.sub(q.x).toVar('swgGridBy');
            const d2 = by.mul(by).add(q.y).toVar('swgGridD2');
            // Nought at its reach, with no step on the way there. (A gentler fall than three's own lamps have, which hold nearly whole to three quarters of their reach: here the whole ball of
            // a light in a cloud is seen, and its edge would be.)
            const left = max(vec3(1).sub(d2.mul(c.w)), vec3(0)).toVar('swgGridLeft');
            // One over the distance squared, times how much of the light goes that way (whole the way it shines, a quarter to each side, none the other way, and nowhere an edge): the mean of the
            // two together over the whole of each stretch, by the angles its ends are seen under from the light. (Asked at a stretch's middle, one that lies over the light would be all before
            // it or all behind it, and the glow's heart would flicker as the slices slide.)
            const e = vec4(0, 1, 2, 3).mul(long).add(from.sub(q.x)).div(q.z).toVar('swgGridE');
            const cos = vec4(1).div(sqrt(e.mul(e).add(1))).toVar('swgGridCos');
            const sin = e.mul(cos).toVar('swgGridSin');
            const angle = atan(e).toVar('swgGridAngle');
            const [along2, aside2] = [w.x.mul(w.x), w.y.mul(w.y)];
            const turned = angle.mul(along2.add(aside2).mul(0.5).add(1)).add(sin.mul(w.y).sub(cos.mul(w.x)).mul(2)).add(sin.mul(cos).mul(aside2.sub(along2)).mul(0.5)).add(sin.mul(sin).mul(w.x.mul(w.y)));
            const sums = angle.mul(float(1).sub(w.z)).add(turned.mul(w.z.mul(0.25))).toVar('swgGridSums');
            const seen = vec3(sums.y.sub(sums.x), sums.z.sub(sums.y), sums.w.sub(sums.z)).div(q.z.mul(long));
            // Less by the cloud between the two, taken for as thick all the way as it is at their middle.
            const held = rho.add(w.w).mul(sqrt(d2)).mul(0.5 * GLOW_FIXED.cloudHeld).add(1);
            light.addAssign(c.rgb.mul(dot(part.mul(seen), left.mul(left).div(held))));
          });
        });
      });
    });
  })().computeKernel([64]);
}

/** The grid as it stands, for the console: how far the light in the clouds has come in (nought while the light bake cannot say where cloud is), how it is cut, and the card's memory these pictures and the ships' take. */
export function glowGridReport(): Record<string, unknown> {
  const { count, how } = GLOW_U;
  const lit = CLOUD_GLOW.wanted && count.x + count.y > 0;
  const bytes = (GLOW_GRID.across * GLOW_GRID.up * ENDS + GLOW_BALL.across * GLOW_BALL.up * GLOW_BALL.deep) * 8 + CLOUD_GLOW.outlines.byteLength;
  return { lightIn: Number(how.z.toFixed(2)), slices: lit ? how.x : 0, slicesAtMost: CUT.most, litToMetres: lit ? Math.round(CUT_NOW.lit) : 0, megabytes: Math.round(bytes / 1e5) / 10 };
}
