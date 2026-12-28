// The land's own long shadows on the card (the rules, the sheets and what a cell keeps are `src/world/landShadow/landRules.ts`): the
// walk that works a cell's answer from the heights, and the one read of the answer that `sunReach.ts` makes for everything lit.
//
// **The walk** goes from a cell toward the light and keeps the highest line a ridge throws back over the cell. It crosses the land a
// row of cells at a time, reading between the two cells it passes, which is exact for land whose heights run straight from cell to
// cell; and it asks of each block of cells first whether even its highest point could raise the line, and steps over it where not. It
// ends where nothing in the world is high enough to matter any more. Past the playable land it goes on over the land beyond.
//
// **The answer** is one picture of whole numbers, read by hand with no sampler (every lit program binds it, and the samplers are what
// runs short), a page for each answer and light: the playable land's cells above, the land beyond's below. It is made once a world and
// again only where the world's count of lights or the cells a side change, behind the loading screen, through `rebindTextures`, for a
// thing drawn with the old one's binding would fail the frame.
//
// Nothing here is loaded on the WebGL path.
import * as THREE from 'three';
import { StorageArrayTexture, StorageBufferAttribute } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { rebindTextures } from './swapTexture.ts';
import { AIR_UNDER, CODE_MOST, COARSE_CELLS, DIST_BITS, DIST_DOUBLINGS, DIST_LEAST, DIST_MOST, EXTRA_MOST, EXTRA_TOP, FAR_BITS, FAR_MOST, HEIGHT_BITS, LAND_U, NEAR_BLOCKER, NODE, NODE_LEVELS, STAND_OFF, SUN_WIDE, type LandRounds, type LandSheets } from '../../world/landShadow/landRules.ts';
import type { LandHeights } from '../../world/landShadow/landHeights.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Break, Continue, Fn, If, Loop, abs, bitAnd, bitOr, cameraViewMatrix, ceil, clamp, exp2, float, floor, globalId, int, ivec2, log2, max, min, mix, renderGroup, select, shiftLeft, shiftRight, smoothstep, sqrt, storage, storageTexture, texture, uint, uniform, uniformArray, uvec4, vec4 } = TSL as Any;

/**
 * The most steps a walk may take, over blocks and cells together. A walk that runs out has seen no ridge past where it stood, and its
 * cell shows as a lit speck in a hill's shade: Naboo's longest under the lowest light (0.7 degrees) is 911 steps of six thousand looked
 * at, where the mean is 185. So this is never met on a world, and is here for a wrong number to end a walk and not hang the card.
 */
export const WALK_MOST = 1600;
/** The cells a group of the walk works, each way. */
const GROUP = 8;

// ---------------------------------------------------------------------------------------------------------------------
// The answer's picture.

let answer: Any = null;
/** The one picture of the answer, a single empty cell until a world's is asked for. */
function answerPicture(): Any {
  if (answer) return answer;
  answer = new StorageArrayTexture(1, 1, 1);
  answer.name = 'the land in the sun';
  answer.format = THREE.RedIntegerFormat;
  // (No `internalFormat`: three takes that for the card's own name of the format, and one the card does not know leaves the picture
  // unmade.)
  answer.type = THREE.UnsignedIntType;
  answer.minFilter = answer.magFilter = THREE.NearestFilter;
  answer.generateMipmaps = false;
  return answer;
}

// ---------------------------------------------------------------------------------------------------------------------
// The walk.

/** What one dispatch of the walk is told, written in place. */
class WalkAsk {
  /** Each sheet's first corner, its cell and its cells a side. */
  readonly fine = new THREE.Vector4(0, 0, 1, 1);
  readonly coarse = new THREE.Vector4(0, 0, 1, 1);
  /** The way toward the light across the land, its slope, and the highest thing standing anywhere. */
  readonly light = new THREE.Vector4(1, 0, 1, 0);
  /** The lowest height, and the range over it. */
  readonly base = new THREE.Vector4(0, 1, 0, 0);
  /** The first row, which sheet, the page it is written to, the rows its sheet begins at on the page. */
  readonly rows = new THREE.Vector4(0, 0, 0, 0);
}

/** The walk as a compute over groups of cells: `heights` two to a word, `at` where each sheet's cells and blocks begin. */
export function walkNode(heights: Any, count: number, at: readonly (readonly { from: number; row: number }[])[], ask: WalkAsk): Any {
  const words = storage(heights, 'uint', count).toReadOnly().setName('landWords');
  const table: THREE.Vector4[] = [];
  for (const s of at) for (const r of s) table.push(new THREE.Vector4(r.from, r.row, 0, 0));
  const lay = uniformArray(table, 'vec4').setName('landLay');
  const FINE = uniform(ask.fine).setName('landFine');
  const COARSE = uniform(ask.coarse).setName('landCoarse');
  const LIGHT = uniform(ask.light).setName('landLight');
  const BASE = uniform(ask.base).setName('landBase');
  const ROWS = uniform(ask.rows).setName('landRows');
  /** What is kept at place `k` of the list, its 16 bits; the height they tell; and the metres of air there are under it. */
  const codeAt = (k: Any): Any => {
    const i = uint(k);
    return bitAnd(shiftRight(words.element(shiftRight(i, uint(1))), shiftLeft(bitAnd(i, uint(1)), uint(4))), uint(65535));
  };
  const heightOf = (code: Any): Any => float(bitAnd(code, uint(HEIGHT_BITS))).mul(BASE.y.div(65535)).add(BASE.x);
  const airOf = (code: Any): Any => {
    const air = bitAnd(code, uint(CODE_MOST - HEIGHT_BITS));
    return float(air.mul(air)).mul(AIR_UNDER);
  };
  return Fn(() => {
    const sx = float(LIGHT.x);
    const sz = float(LIGHT.y);
    const slope = float(LIGHT.z);
    const sheet = int(ROWS.y).toVar('swgLandSheet');
    const col = int(globalId.x);
    const row = int(globalId.y).add(int(ROWS.x));
    // The light runs more along one of the land's two axes than the other: the walk counts by rows of cells across that one.
    const alongX = abs(sx).greaterThanEqual(abs(sz));
    const fast = float(select(alongX, sx, sz)).toVar('swgLandFast');
    const slow = float(select(alongX, sz, sx));
    const dir = float(select(fast.greaterThanEqual(0), float(1), float(-1))).toVar('swgLandDir');
    const lean = slow.div(abs(fast)).toVar('swgLandLean');
    // The cell's own middle on the land, and what stands there: its close line starts at its own top, but for a top that hangs, under
    // which places stand that may be in the sun.
    const cell = float(select(sheet.equal(0), FINE.z, COARSE.z)).toVar('swgLandCell');
    const side = int(select(sheet.equal(0), FINE.w, COARSE.w)).toVar('swgLandSide');
    const px = float(col).add(0.5).mul(cell).add(select(sheet.equal(0), FINE.x, COARSE.x)).toVar('swgLandPx');
    const pz = float(row).add(0.5).mul(cell).add(select(sheet.equal(0), FINE.y, COARSE.y)).toVar('swgLandPz');
    const own = codeAt(int(lay.element(sheet.mul(NODE_LEVELS + 1)).x).add(row.mul(side)).add(col)).toVar('swgLandOwn');
    const near = select(airOf(own).greaterThan(0), BASE.x, heightOf(own)).toVar('swgLandNear');
    // The far line starts under everything there is and is only ever what something put there: the first land past the near blockers'
    // reach raises it to where that land would have it, so flat land is searched for no more. (Started from the cell's own top it would
    // be a line nothing throws wherever a tower fills the cell, and everything standing lower in that cell would be told it is dark.)
    const far = float(BASE.x).toVar('swgLandFar');
    const off = float(NEAR_BLOCKER).toVar('swgLandOff');
    // The crossing of the present sheet: the first row of cells crossed, the place in it, the metres walked to it, the metres a row.
    const a0 = float(select(alongX, float(col), float(row))).toVar('swgLandA');
    const b0 = float(select(alongX, float(row), float(col))).toVar('swgLandB');
    const t0 = float(0).toVar('swgLandT');
    const step = cell.div(abs(fast)).toVar('swgLandStep');
    const k = float(0).toVar('swgLandK');
    // Within the near blockers' reach every row is read; past it the blocks are asked first. `level` under nought: reading rows.
    const level = int(-1).toVar('swgLandLevel');
    const until = ceil(float(NEAR_BLOCKER).div(step)).toVar('swgLandUntil');
    Loop({ start: int(0), end: int(WALK_MOST), type: 'int', condition: '<', name: 'walked' }, () => {
      const t = t0.add(k.mul(step)).toVar('swgLandAt');
      const drop = t.mul(slope).toVar('swgLandDrop');
      If(float(LIGHT.w).sub(drop).lessThanEqual(far), () => {
        Break();
      });
      const a = int(a0.add(dir.mul(k))).toVar('swgLandAi');
      const b = b0.add(lean.mul(k)).toVar('swgLandBf');
      const bi = int(floor(b)).toVar('swgLandBi');
      If(a.lessThan(0).or(a.greaterThanEqual(side)).or(bi.lessThan(0)).or(bi.add(1).greaterThanEqual(side)), () => {
        If(sheet.equal(1), () => {
          Break();
        });
        // Off the playable land: on over the land beyond, from the first of its rows past this place.
        sheet.assign(1);
        side.assign(int(COARSE.w));
        const u = px.add(sx.mul(t)).sub(COARSE.x).div(COARSE.z).sub(0.5);
        const v = pz.add(sz.mul(t)).sub(COARSE.y).div(COARSE.z).sub(0.5);
        const m = float(select(alongX, u, v)).toVar('swgLandM');
        a0.assign(select(dir.greaterThan(0), ceil(m.sub(0.001)), floor(m.add(0.001))));
        const first = max(a0.sub(m).mul(dir), 0).toVar('swgLandFirst');
        b0.assign(float(select(alongX, v, u)).add(lean.mul(first)));
        step.assign(float(COARSE.z).div(abs(fast)));
        t0.assign(t.add(first.mul(step)));
        k.assign(0);
        level.assign(NODE_LEVELS - 1);
        Continue();
      });
      const here = sheet.mul(NODE_LEVELS + 1).toVar('swgLandHere');
      If(level.greaterThanEqual(0), () => {
        // A block: its highest, and how many rows on the walk leaves it, by its far side or by one of its flanks.
        const size = shiftLeft(uint(NODE), uint(level)).toInt().toVar('swgLandSize');
        const na = int(a.div(size)).toVar('swgLandNa');
        const nb = int(bi.div(size)).toVar('swgLandNb');
        const L = lay.element(here.add(level).add(1));
        const high = heightOf(codeAt(int(L.x).add(select(alongX, nb, na).mul(int(L.y))).add(select(alongX, na, nb)))).toVar('swgLandHigh');
        const ahead = float(select(dir.greaterThan(0), na.add(1).mul(size).sub(a), a.sub(na.mul(size)).add(1)));
        const flank = float(select(lean.greaterThan(1e-6), ceil(float(nb.add(1).mul(size)).sub(b).div(max(lean, 1e-6))), select(lean.lessThan(-1e-6), floor(b.sub(float(nb.mul(size))).div(max(lean.negate(), 1e-6))).add(1), float(1e6))));
        const on = max(min(ahead, flank), 1).toVar('swgLandOn');
        If(high.sub(drop).lessThanEqual(far), () => {
          k.addAssign(on);
          level.assign(min(level.add(1), NODE_LEVELS - 1));
        }).Else(() => {
          If(level.greaterThan(0), () => {
            level.subAssign(1);
          }).Else(() => {
            until.assign(k.add(on));
            level.assign(-1);
          });
        });
      }).Else(() => {
        const from = int(lay.element(here).x).toVar('swgLandFrom');
        const p = select(alongX, from.add(bi.mul(side)).add(a), from.add(a.mul(side)).add(bi)).toVar('swgLandP');
        const q = p.add(select(alongX, side, int(1)));
        // Until the light has climbed as high as the air under a thing that hangs, it passes beneath it.
        const cp = codeAt(p).toVar('swgLandCp');
        const cq = codeAt(q).toVar('swgLandCq');
        const hp = select(drop.lessThan(airOf(cp)), BASE.x, heightOf(cp)).toVar('swgLandHp');
        const hq = select(drop.lessThan(airOf(cq)), BASE.x, heightOf(cq)).toVar('swgLandHq');
        const line = mix(hp, hq, b.sub(float(bi))).sub(drop).toVar('swgLandLine');
        If(t.lessThan(NEAR_BLOCKER), () => {
          near.assign(max(near, line));
        }).ElseIf(line.greaterThan(far), () => {
          far.assign(line);
          off.assign(t);
        });
        k.addAssign(1);
        If(k.greaterThanEqual(until), () => {
          level.assign(0);
        });
      });
    });
    // The close line is kept as so much over the far one, `EXTRA_TOP` at most: a far line lower than that stands so much under it.
    far.assign(max(far, near.sub(EXTRA_TOP - 1)));
    // Kept in 32 bits (`unpackCell`), every height cut down.
    const f = floor(clamp(far.sub(BASE.x).div(BASE.y), 0, 1).mul(FAR_MOST)).toVar('swgLandF');
    const kept = f.mul(BASE.y.div(FAR_MOST)).add(BASE.x);
    const extra = floor(sqrt(clamp(max(near, far).sub(kept).div(EXTRA_TOP), 0, 1)).mul(EXTRA_MOST));
    const dist = floor(clamp(log2(max(off, DIST_LEAST).div(DIST_LEAST)).div(DIST_DOUBLINGS), 0, 1).mul(DIST_MOST).add(0.5));
    const word = bitOr(bitOr(uint(f), shiftLeft(uint(dist), uint(FAR_BITS))), shiftLeft(uint(extra), uint(FAR_BITS + DIST_BITS)));
    const out = storageTexture(answerPicture(), ivec2(col, row.add(int(ROWS.w))), uvec4(word, uint(0), uint(0), uint(0))).depth(int(ROWS.z));
    out.toWriteOnly();
    out.toStack();
  })().computeKernel([GROUP, GROUP, 1]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The read.

/**
 * A sample of the air, which stands for a whole cell of the haze and not for a point (`airTables.ts`). `tall` answers how many metres of
 * height the cell covers across a slope that climbs `x` a metre along the world's x and `z` a metre along its z.
 */
export interface AirCell {
  readonly tall: (x: Any, z: Any) => Any;
}

/** The heights the walk crosses, two to a word, `count` words of them, and where the land beyond's begin in them (`LandShadowCard.words`). */
export interface LandWords {
  readonly list: Any;
  readonly count: number;
  readonly beyond: number;
}

/** What one look at a place of the land answers for every height over it (`landLook`): heights in the world, metres. */
export interface LandLook {
  /** The top of what stands there. */
  ground: Any;
  /** From where up the light is free of everything, near and far, by the newest answer, and how deep the shade's edge is there. */
  free: Any;
  soft: Any;
  /** The same by the answer before it, and how much of the look is still that one's. */
  freeThen: Any;
  softThen: Any;
  then: Any;
  /** How much of the land's shade is drawn there at all: none past the land beyond's edge. */
  drawn: Any;
}

let read: { fn: (sun: 1 | 2, air?: AirCell | null) => Any; eye: Any; look: (p: Any, words: LandWords, second: Any) => LandLook } | null = null;
/** The reader's shared nodes, made at the first program that asks. */
function reader(): NonNullable<typeof read> {
  if (read) return read;
  const g = (v: unknown, name: string): Any => uniform(v as never).setGroup(renderGroup).setName(name);
  const tex = texture(answerPicture()).setName('landAnswer');
  const fine = g(LAND_U.fine, 'landFineNow');
  const coarse = g(LAND_U.coarse, 'landCoarseNow');
  const eye = g(LAND_U.eye, 'landEye');
  const base = g(LAND_U.base, 'landKept');
  const turn = g(LAND_U.turn, 'landTurn');
  const join = g(LAND_U.join, 'landJoin');
  const suns = LAND_U.suns.map((s, i) => ({ a: g(s.a, `landSun${i + 1}`), b: g(s.b, `landThen${i + 1}`) }));
  // Inline at each call and never a function with a layout of its own: three builds such a function once for every program there is,
  // so its uniforms would be the first program's (`cloudSunGpu.ts` tells it at length).
  const fn = (sun: 1 | 2, air: AirCell | null = null): Any =>
    Fn((args: Any[], builder: Any) => {
      const [p, y, depth] = [...args];
      // The far rings stand under their own ground beside the near ground and wherever that has not come in yet, so that it hides them.
      // Farther out their triangles cut across the hollows and the tops the cells know. So they are never asked for where they are drawn:
      // their light carries the ground itself (`gpuGround.ts`' `ringNode`), out of the heights the cells that answer here were laid from.
      // Everything else, a thing, a ship, the near ground, a place in the air, is asked for at the height it has. Not to be asked of the
      // builder's material, which is the plain one the draw is known by and never the one the rings are built as.
      const heightAt = (builder.context.landGround ?? (() => y)) as (onFar: Any) => Any;
      const n = (name: string): string => `swgLand${sun}${name}`;
      const { a, b } = suns[sun - 1];
      const lit = float(1).toVar(n('Lit'));
      If(a.w.greaterThan(0), () => {
        // On the playable land's cells where the place stands well inside them, else on the land beyond's.
        const u0 = fine.x.add(p.x.mul(fine.z)).toVar(n('U0'));
        const v0 = fine.y.add(p.z.mul(fine.z)).toVar(n('V0'));
        const edge = min(min(u0, v0), min(fine.w.sub(u0), fine.w.sub(v0)));
        const onFar = edge.lessThanEqual(4).toVar(n('OnFar'));
        const s = select(onFar, coarse, fine).toVar(n('S'));
        const below = select(onFar, fine.w, float(0)).toVar(n('Below'));
        // The place asked for: `STAND_OFF` cells nearer the light and as much higher as the light climbs over that way.
        const u = s.x.add(p.x.mul(s.z)).add(a.x.mul(STAND_OFF)).toVar(n('U'));
        const v = s.y.add(p.z.mul(s.z)).add(a.y.mul(STAND_OFF)).toVar(n('V'));
        const rise = a.z.div(s.z).toVar(n('Rise'));
        const at = heightAt(onFar).add(rise.mul(STAND_OFF)).toVar(n('At'));
        // Past the land beyond: lit, eased in over its last cells.
        const whole = clamp(min(min(u, v), min(s.w.sub(1).sub(u), s.w.sub(1).sub(v))).mul(0.25), 0, 1).toVar(n('Whole'));
        If(whole.greaterThan(0), () => {
          const i = clamp(floor(u), 0, s.w.sub(2)).toVar(n('I'));
          const j = clamp(floor(v), 0, s.w.sub(2)).toVar(n('J'));
          const fu = u.sub(i);
          const fv = v.sub(j);
          const near = select(depth.lessThan(0), float(1), smoothstep(join.x, join.y, depth)).toVar(n('Near'));
          // The shade's edge climbs toward the light as the light does: how much of its height a cell of the air covers.
          const tall = air ? float(air.tall(a.x.mul(a.z).negate(), a.y.mul(a.z).negate())).toVar(n('Tall')) : null;
          // One answer's say: its four cells put together, the line carried to where the light stands now, the edge as soft as the
          // sun's disc makes it at that distance and never sharper than a cell.
          const say = (page: Any, slopeThen: Any, low: Any, range: Any, t: string): Any => {
            const far = float(0).toVar(n(`${t}F`));
            const off = float(0).toVar(n(`${t}D`));
            const extra = float(0).toVar(n(`${t}E`));
            for (let c = 0; c < 4; c++) {
              const w = (c & 1 ? fu : float(1).sub(fu)).mul(c & 2 ? fv : float(1).sub(fv));
              const word = tex.load(ivec2(int(i.add(c & 1)), int(j.add(c >> 1).add(below)))).depth(int(page)).x.toVar(n(`${t}W${c}`));
              const e = float(shiftRight(word, uint(FAR_BITS + DIST_BITS))).div(EXTRA_MOST);
              far.addAssign(float(bitAnd(word, uint(FAR_MOST))).mul(w));
              off.addAssign(exp2(float(bitAnd(shiftRight(word, uint(FAR_BITS)), uint(DIST_MOST))).mul(DIST_DOUBLINGS / DIST_MOST)).mul(w));
              extra.addAssign(e.mul(e).mul(w));
            }
            const line = far.mul(range.div(FAR_MOST)).add(low).toVar(n(`${t}L`));
            const dist = off.mul(DIST_LEAST);
            const least = rise.mul(eye.w.div(SUN_WIDE));
            const over = at.sub(line).add(dist.mul(a.z.sub(slopeThen)));
            const soft = max(least, dist.mul(eye.w).mul(a.z.mul(a.z).add(1)));
            const up = extra.mul(EXTRA_TOP).toVar(n(`${t}X`));
            // The air's say: the far line alone, its edge as wide as the cell where the cell is the wider, or the edge would step from
            // cell to cell. The haze's rays run on under the ground, where there is no air to be dark: a sample there is told what the
            // ground over it is, in the sun wherever that ground stands clear of the far line (the close line is over it by more than the
            // one step a height is kept in). The shade within `NEAR_BLOCKER` of what throws it is left out of the air: it is too thin to see.
            if (tall) return max(clamp(over.div(sqrt(soft.mul(soft).add(tall.mul(tall)))).add(0.5), 0, 1), clamp(up.sub(range.div(FAR_MOST)).div(soft), 0, 1));
            const beyond = clamp(over.div(soft).add(0.5), 0, 1);
            const close = mix(float(1), clamp(at.sub(line).sub(up).div(least).add(0.5), 0, 1), clamp(up.div(least), 0, 1).mul(near));
            return min(beyond, close);
          };
          const now = say(turn.y.add(sun - 1), b.y, base.z, base.w, 'N').toVar(n('Now'));
          If(turn.z.lessThan(1), () => {
            now.assign(mix(say(turn.x.add(sun - 1), b.x, base.x, base.y, 'O'), now, turn.z));
          });
          lit.assign(float(1).sub(float(1).sub(now).mul(whole).mul(a.w)));
        });
      });
      return lit;
    });
  // The same answer the other way about: not whether one height is lit but from which height up all are. The close blockers are counted here,
  // and the land's own top is told beside the line, since the close line begins at it: under that top there is no air.
  const look = (p: Any, words: LandWords, second: Any): LandLook => {
    const list = storage(words.list, 'uint', words.count).toReadOnly().setName('landTops');
    const a = select(second, suns[1].a, suns[0].a).toVar();
    const b = select(second, suns[1].b, suns[0].b).toVar();
    const page = int(select(second, int(1), int(0))).toVar();
    const u0 = fine.x.add(p.x.mul(fine.z)).toVar();
    const v0 = fine.y.add(p.y.mul(fine.z)).toVar();
    const onFar = min(min(u0, v0), min(fine.w.sub(u0), fine.w.sub(v0))).lessThanEqual(4).toVar();
    const s = select(onFar, coarse, fine).toVar();
    const below = int(select(onFar, fine.w, float(0))).toVar();
    const most = s.w.sub(2).toVar();
    // The top of what stands there. A thing that hangs, with air under it, is not the ground.
    const gu = clamp(s.x.add(p.x.mul(s.z)), 0, most.add(0.999)).toVar();
    const gv = clamp(s.y.add(p.y.mul(s.z)), 0, most.add(0.999)).toVar();
    const gi = floor(gu).toVar();
    const gj = floor(gv).toVar();
    const from = int(select(onFar, float(words.beyond), float(0))).toVar();
    const code = float(0).toVar();
    const corner = (fu: Any, fv: Any, c: number): Any => (c & 1 ? fu : float(1).sub(fu)).mul(c & 2 ? fv : float(1).sub(fv));
    for (let c = 0; c < 4; c++) {
      const k = uint(from.add(int(gj.add(c >> 1)).mul(int(s.w))).add(int(gi.add(c & 1)))).toVar();
      const one = bitAnd(shiftRight(list.element(shiftRight(k, uint(1))), shiftLeft(bitAnd(k, uint(1)), uint(4))), uint(65535)).toVar();
      code.addAssign(select(bitAnd(one, uint(CODE_MOST - HEIGHT_BITS)).greaterThan(uint(0)), float(0), float(bitAnd(one, uint(HEIGHT_BITS)))).mul(corner(gu.sub(gi), gv.sub(gj), c)));
    }
    const ground = code.mul(base.w.div(65535)).add(base.z).toVar();
    const u = s.x.add(p.x.mul(s.z)).add(a.x.mul(STAND_OFF)).toVar();
    const v = s.y.add(p.y.mul(s.z)).add(a.y.mul(STAND_OFF)).toVar();
    const i = clamp(floor(u), 0, most).toVar();
    const j = clamp(floor(v), 0, most).toVar();
    const rise = a.z.div(s.z).toVar();
    const least = rise.mul(eye.w.div(SUN_WIDE)).toVar();
    const say = (at: Any, slopeThen: Any, low: Any, range: Any, free: Any, soft: Any): void => {
      const far = float(0).toVar();
      const off = float(0).toVar();
      const extra = float(0).toVar();
      for (let c = 0; c < 4; c++) {
        const w = corner(u.sub(i), v.sub(j), c).toVar();
        const word = tex.load(ivec2(int(i.add(c & 1)), int(j.add(c >> 1)).add(below))).depth(int(at).add(page)).x.toVar();
        const e = float(shiftRight(word, uint(FAR_BITS + DIST_BITS))).div(EXTRA_MOST).toVar();
        far.addAssign(float(bitAnd(word, uint(FAR_MOST))).mul(w));
        off.addAssign(exp2(float(bitAnd(shiftRight(word, uint(FAR_BITS)), uint(DIST_MOST))).mul(DIST_DOUBLINGS / DIST_MOST)).mul(w));
        extra.addAssign(e.mul(e).mul(w));
      }
      const line = far.mul(range.div(FAR_MOST)).add(low).sub(rise.mul(STAND_OFF)).toVar();
      const dist = off.mul(DIST_LEAST).toVar();
      // The far line is carried to where the light stands now, the close one is not, as at every other reader.
      const beyond = line.sub(dist.mul(a.z.sub(slopeThen))).toVar();
      const close = line.add(extra.mul(EXTRA_TOP)).toVar();
      const isClose = close.greaterThan(beyond);
      free.assign(max(beyond, close));
      soft.assign(select(isClose, least, max(least, dist.mul(eye.w).mul(a.z.mul(a.z).add(1)))));
    };
    const free = float(0).toVar();
    const soft = float(1).toVar();
    const freeThen = float(0).toVar();
    const softThen = float(1).toVar();
    say(turn.y, b.y, base.z, base.w, free, soft);
    const then = float(1).sub(turn.z).toVar();
    If(then.greaterThan(0), () => {
      say(turn.x, b.x, base.x, base.y, freeThen, softThen);
    });
    const drawn = clamp(min(min(u, v), min(s.w.sub(1).sub(u), s.w.sub(1).sub(v))).mul(0.25), 0, 1).mul(a.w).toVar();
    return { ground, free, soft, freeThen, softThen, then, drawn };
  };
  read = { fn, eye, look };
  return read;
}

/**
 * One look at the land under or over the place `p`, its offset from the eye along the world's x and z (a vec2, metres), for a compute that
 * wants to know from which height up a light is free there: the light that casts, or where `second` holds a world's second sun. `words` are
 * the heights standing now (`LandShadowCard.words`).
 */
export function landLook(p: Any, words: LandWords, second: Any): LandLook {
  return reader().look(p, words, second);
}

/**
 * How much of a light gets past the land to a place: `p` its offset from the eye in the world's axes, `y` its height in the world, and
 * `depth` how far into the view it stands: within the near maps' reach the close blockers are theirs to tell of and left out here.
 * Under nought where no near map is asked of this light at this place, which is then told of every blocker, close or far: nobody else
 * would tell of the close ones. 1 where no land shades: a world with no far ground, space, past the land beyond's edge. `air` for a
 * sample of the haze, read over the whole of its cell.
 */
export function landSunNode(p: Any, y: Any, depth: Any, sun: 1 | 2, air: AirCell | null = null): Any {
  return reader().fn(sun, air)(p, y, depth);
}

/**
 * The same at a fragment, from its place before the camera (three's `positionView`, worked out of matrices made in doubles): turned
 * into the world's axes by the view's turn, its height the eye's plus its own. The drawing camera is taken to be the scene's own, as
 * the cloud's lookup takes it (`cloudSunAtViewNode`). `mapped` where the near maps are asked of this light at this fragment.
 */
export function landSunAtViewNode(pv: Any, sun: 1 | 2, mapped: boolean): Any {
  const { fn, eye } = reader();
  const p = vec4(pv, 0).mul(cameraViewMatrix).xyz;
  return fn(sun)(p, p.y.add(eye.x), mapped ? pv.z.negate() : float(-1));
}

// ---------------------------------------------------------------------------------------------------------------------
// The card's side of a world's land shadow.

/** What the world asks of the card (`GpuRuntime.land`). */
export class LandShadowCard {
  private readonly renderer: Any;
  private readonly ask = new WalkAsk();
  private walk: Any = null;
  private list: Any = null;
  private sheets: LandSheets | null = null;
  private readonly groups: [number, number, number] = [1, 1, 1];
  private landed = false;
  /** The walk's program while it is being built, for whoever stands a land meanwhile. */
  private building: Promise<void> | null = null;
  /** Lights the answer keeps. */
  private lights = 0;
  /**
   * The heights of the land standing now, for a program that asks how high the land itself is (`landLook`), none while none stands: the same
   * record as long as the list is the same, though another world's heights are written into it, for the program over it stays too.
   */
  words: LandWords | null = null;
  /** That record while its land is gone and the list is kept for the next. */
  private kept: LandWords | null = null;
  /** Walks sent and their rows, and the bytes held, for the console. */
  readonly stats = { sent: 0, rows: 0, heightsMB: 0, answerMB: 0, compileMs: 0 };

  /** `remade` is told once the answer's picture was made again at another size: what was recorded over the old one must be recorded again. */
  private readonly remade: () => void;
  constructor(renderer: Any, remade: () => void) {
    this.renderer = renderer;
    this.remade = remade;
  }

  /** Whether the walk can be sent. */
  get ready(): boolean {
    return this.landed;
  }

  /**
   * A world's heights and room for its answers, `lights` of them: the picture made again only where its size moved, the walk built
   * again only where the list's layout did, and the old ones let go. Answers once the walk can be sent.
   */
  async stand(h: LandHeights, lights: number): Promise<void> {
    const n = h.sheets.fine.n;
    const pages = lights * 2;
    const pic = answerPicture();
    this.lights = lights;
    const high = n + COARSE_CELLS;
    if (pic.image.width !== n || pic.image.height !== high || pic.image.depth !== pages) {
      rebindTextures(this.renderer, [pic], () => {
        pic.setSize(n, high, pages);
        // Three keeps the groups it made by a picture's number and version: with the version as it was, it would hand back one made
        // over the picture just let go.
        pic.needsUpdate = true;
        return [pic];
      });
      this.remade();
    }
    this.stats.answerMB = (n * high * pages * 4) / 1048576;
    this.stats.heightsMB = h.words.byteLength / 1048576;
    const a = this.ask;
    a.fine.set(h.sheets.fine.x0, h.sheets.fine.z0, h.sheets.fine.cell, n);
    a.coarse.set(h.sheets.coarse.x0, h.sheets.coarse.z0, h.sheets.coarse.cell, h.sheets.coarse.n);
    if (this.list && this.list.array.length === h.words.length) {
      this.list.array = h.words;
      this.list.clearUpdateRanges();
      this.list.needsUpdate = true;
      this.sheets = h.sheets;
      this.words = this.kept;
      await this.building;
      return;
    }
    const t = performance.now();
    this.letGo();
    this.list = new StorageBufferAttribute(h.words, 1);
    this.list.name = 'the land the light crosses';
    this.words = this.kept = { list: this.list, count: h.words.length, beyond: h.sheets.at[1][0].from };
    this.sheets = h.sheets;
    const walk = (this.walk = walkNode(this.list, h.words.length, h.sheets.at, a));
    this.building = this.renderer.compileComputeAsync(walk).then(
      () => {
        if (this.walk !== walk) return;
        this.landed = true;
        this.building = null;
        this.stats.compileMs = performance.now() - t;
      },
      (err: unknown) => {
        // Let go, so the next land that stands builds it anew.
        if (this.walk === walk) this.letGo();
        throw err;
      },
    );
    await this.building;
  }

  /** The list and the walk over it, on the card and here. */
  private letGo(): void {
    this.landed = false;
    this.building = null;
    this.walk?.dispose();
    this.list?.dispose();
    this.walk = this.list = this.words = this.kept = null;
  }

  /** The world's land is gone: its list and its program are kept for the next, and nobody is told its heights. */
  leave(): void {
    this.words = null;
  }

  /** The heights written since the last time, taken to the card before the next walk. */
  heights(h: LandHeights): void {
    if (!this.list || !h.written.length) return;
    this.list.clearUpdateRanges();
    for (let i = 0; i < h.written.length; i += 2) this.list.addUpdateRange(h.written[i], h.written[i + 1]);
    this.list.needsUpdate = true;
    h.written.length = 0;
  }

  /**
   * The rows a round asks for this frame, `from` on and `todo` of them, counted light after light and in each the playable land's then
   * the land beyond's: a walk is sent for each stretch of them on one sheet. Nothing is made.
   */
  send(r: LandRounds, h: LandHeights): void {
    const s = this.sheets;
    if (!this.landed || s === null) return;
    const a = this.ask;
    a.base.x = h.low;
    a.base.y = h.range;
    a.light.w = h.top;
    const n = s.fine.n;
    const each = n + COARSE_CELLS;
    let row = r.from;
    const end = r.from + r.todo;
    while (row < end) {
      const light = Math.floor(row / each);
      const inLight = row - light * each;
      const beyond = inLight >= n;
      const stop = light * each + (beyond ? each : n);
      const rows = (stop < end ? stop : end) - row;
      const k = r.into * 2 + light;
      a.light.x = r.ax[k];
      a.light.y = r.az[k];
      a.light.z = r.slope[k];
      a.rows.x = beyond ? inLight - n : inLight;
      a.rows.y = beyond ? 1 : 0;
      a.rows.z = r.into * this.lights + light;
      a.rows.w = beyond ? n : 0;
      this.groups[0] = (beyond ? COARSE_CELLS : n) / GROUP;
      this.groups[1] = rows / GROUP;
      this.renderer.compute(this.walk, this.groups);
      this.stats.sent++;
      this.stats.rows += rows;
      row += rows;
    }
  }
}
