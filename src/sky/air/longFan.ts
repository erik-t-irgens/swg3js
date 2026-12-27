// The long rays' fan on the card (a trial, `longRays.ts`): 768 lines round the compass, 160 ways along each from far under the level to far over
// it, and for each way the light it has gathered too little or too much of in the haze's far cells, at the end of each of the haze's 48 far
// slices. A workgroup of 64 threads does a line. Each of 48 threads first takes a stretch of the land along the line, looks at it 8 times and
// counts for every way of the line how many of the looks pass over the land there, and how many pass over its shade as well. Then the threads
// take the ways and walk out along them over the slices, adding up what the counts say less what the cells said, times the light the clear air
// and the murk there send.
//
// What a look finds under the land's own top is no air and counts for nothing: the stretch in which a way runs into a hill is told by the air
// before the hill alone, so no light from behind it is laid on its face.
//
// The count takes 15,360 bytes of a workgroup's memory: 48 stretches by 160 ways, two counts of a byte each, two ways to a word. Each thread
// writes in its own stretch alone.
import * as THREE from 'three';
import { Storage3DTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { landLook, type LandWords } from '../../core/gpu/landShadowGpu.ts';
import { HAZE_REACH_M } from './airApi.ts';
import { LONG, LONG_EVEN, LONG_FADE, LONG_FIRST, LONG_LAW, LONG_WIDE } from './longRays.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, abs, atan, ceil, clamp, cos, dot, exp, float, floor, fract, int, ivec3, localId, log, max, min, mix, renderGroup, round, select, sin, smoothstep, sqrt, storageTexture3D, uint, uniform, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } = TSL as Any;

const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);

/** What the fan is worked over, all of it the haze's own (`airTables.ts`). */
export interface LongOver {
  /** The heights of the land standing now. */
  words: LandWords;
  /** The camera's turn, and the tangents of half its view across and up. */
  turn: Any;
  tan: Any;
  /** The haze's camera off the one the shade is laid for (xyz), and its height in the world. */
  eye: Any;
  /**
   * What the air of a piece of a way does, its middle `tm` km out and itself `dt` km long, `d` the way: what it would send the eye of the first
   * sun's own light with nothing in the way (`beam`) and of all other light (`rest`), `sent` times either of them being what comes out of the
   * piece, stored as the haze is; and what it lets through (`gone`).
   */
  air: (d: Any, tm: Any, dt: Any) => { beam: Any; rest: Any; sent: Any; gone: Any };
  /** How much of the sun the clouds let to a place `off` metres along the way `d`. */
  cloud: (d: Any, off: Any) => Any;
  /** How much of the sun the haze's slice with its middle `mid` metres out was given at `at` on the screen, by the clouds and the land together. */
  given: (at: Any, mid: Any) => Any;
  /** The light the haze holds at `at` on the screen from the eye to the end of its far slice `slice`, as it is stored; -1 the sun maps' end. */
  laid: (at: Any, slice: Any) => Any;
  /** What the air as far as the sun maps' end lets through, at a place on the screen. */
  before: (at: Any) => Any;
  /** How strongly the shade in the air shows and how much of the land's shade the first sun's light takes. */
  much: Any;
}

/** The fan: its picture, made once and kept, and where it stands this frame, written in place. */
export class LongFan {
  readonly picture: Storage3DTexture;
  /** Metres to the sun maps' end, metres from there to the haze's reach, and 1 while the fan is worked this frame. */
  readonly law = new THREE.Vector4(320.5, 23679.5, 0.5, 0.5);
  /** What the haze's light is stored times (`airTables.ts`' `uStore`), kept by reference. */
  readonly store: THREE.Vector2;

  constructor(store: THREE.Vector2) {
    this.store = store;
    const t = new Storage3DTexture(LONG.lines, LONG.ways, LONG.stretches);
    t.type = THREE.HalfFloatType;
    t.format = THREE.RGBAFormat;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    // The last line lies beside the first.
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = (t as Any).wrapR = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.name = 'air-long-fan';
    this.picture = t;
  }

  /** The fan laid for this frame with the sun maps' end at `end` metres, or stood down. Makes nothing. */
  tell(on: boolean, end: number): void {
    const w = this.law;
    w.z = on ? 1 : 0;
    if (!on) return;
    w.x = end;
    w.y = HAZE_REACH_M - end;
  }
}

const { lines: LINES, ways: WAYS, stretches: STRETCHES, looks: LOOKS } = LONG;
const THREADS = 64;
const WORDS = WAYS / 2;
/** A look's share of a byte: all of a stretch's looks together stay under what a byte holds. */
const UNIT = Math.floor(255 / LOOKS);

/** Where an angle over the level stands among the ways, a fraction, on the card (`longPlace`). */
export const longPlaceOf = (e: Any): Any => {
  const x = abs(e).div(LONG_EVEN);
  return e.sign().mul(log(x.add(sqrt(x.mul(x).add(1))))).div(LONG_LAW).add(1).mul(0.5 * WAYS).sub(0.5);
};
const angleOf = (j: Any): Any => {
  const x = j.add(0.5).mul(2 / WAYS).sub(1).mul(LONG_LAW).toVar();
  return exp(x).sub(exp(x.negate())).mul(0.5 * LONG_EVEN);
};

/** The fan's one compute, a line to a workgroup. */
export function longCompute(fan: LongFan, over: LongOver): Any {
  const law = live(fan.law);
  const { words, turn, tan, eye, air, cloud, given, laid, before } = over;
  const table = workgroupArray('uint', STRETCHES * WORDS);
  return Fn(() => {
    const line = int(workgroupId.x).toVar('longLine');
    const me = int(localId.x).toVar('longMe');
    const along = (l: Any): Any => {
      const a = l.mul((2 * Math.PI) / LINES).toVar();
      return vec2(cos(a), sin(a));
    };
    const way = along(float(line).add(0.5)).toVar('longWay');

    // Which of the line's ways are on the screen, as the thin rays' fan has it: each side of the view, taken a little wide, cuts a half turn
    // out of the line's own.
    const right = turn.mul(vec4(1, 0, 0, 0)).xyz.toVar('longRight');
    const top = turn.mul(vec4(0, 1, 0, 0)).xyz.toVar('longTop');
    const ahead = turn.mul(vec4(0, 0, -1, 0)).xyz.toVar('longAhead');
    const lo = float(-LONG_WIDE).toVar('longLo');
    const hi = float(LONG_WIDE).toVar('longHi');
    const side = (across: Any, wide: Any, sign: number): void => {
      const face = ahead.mul(wide.mul(1.06)).add(across.mul(sign)).toVar();
      const t = atan(face.y, dot(face.xz, way)).toVar();
      lo.assign(max(lo, t.sub(Math.PI / 2)));
      hi.assign(min(hi, t.add(Math.PI / 2)));
    };
    side(right, tan.x, 1);
    side(right, tan.x, -1);
    side(top, tan.y, 1);
    side(top, tan.y, -1);
    const first = int(max(floor(longPlaceOf(lo)).sub(2), 0)).toVar('longFirst');
    const last = int(min(ceil(longPlaceOf(hi)).add(3), WAYS - 1)).toVar('longLast');
    If(lo.greaterThan(hi), () => {
      last.assign(-1);
    });
    // The stretches of the land end as the haze's slices do, the first of them begun nearer.
    const endOf = (g: Any): Any => {
      const f = float(g).add(1).div(STRETCHES).toVar();
      return law.x.add(law.y.mul(f).mul(f));
    };
    const startOf = (g: Any): Any => select(int(g).equal(0), law.x.mul(LONG_FIRST), endOf(int(g).sub(1)));
    const stretchOf = (r: Any): Any => int(min(floor(sqrt(max(r.sub(law.x), 0).div(law.y)).mul(STRETCHES)), STRETCHES - 1));

    // ---- the count: this thread's stretch
    If(me.lessThan(STRETCHES).and(last.greaterThanEqual(first)), () => {
      const from = startOf(me).toVar('longFrom');
      const to = endOf(me).toVar('longTo');
      const base = me.mul(WORDS).toVar('longBase');
      const lay = (j: Any, what: Any): void => {
        const at = base.add(j.shiftRight(1));
        table.element(at).assign(table.element(at).add(what.shiftLeft(uint(j.bitAnd(1)).mul(16))));
      };
      /** `n` of a look put to every way that passes over the height `f` stands for, a fraction among the ways; `by` which of the two counts. */
      const put = (f: Any, n: Any, by: number): void => {
        const at = max(f.add(0.5), float(first)).toVar();
        const q = int(floor(min(at, float(last).add(2)))).toVar();
        const some = uint(round(clamp(float(1).sub(at.sub(floor(at))), 0, 1).mul(float(n)))).toVar();
        If(q.lessThanEqual(last), () => {
          lay(q, some.shiftLeft(by));
        });
        If(q.lessThan(last), () => {
          lay(q.add(1), n.sub(some).shiftLeft(by));
        });
      };
      Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<', name: 'longK' }, ({ longK }: Any) => {
        const r = mix(from, to, float(longK).add(0.5).div(LOOKS)).toVar('longR');
        // Side to side over the line's width by a rule that is the same in every frame, one place on for each look.
        const w = along(float(line).add(fract(float(me.mul(LOOKS).add(longK)).mul(0.6180340).add(0.5)))).toVar('longW');
        const k = landLook(eye.xz.add(w.mul(r)), words);
        const placeAt = (y: Any): Any => longPlaceOf(atan(y.sub(eye.w), r));
        const ground = placeAt(k.ground).toVar('longGround');
        put(ground, uint(UNIT), 8);
        // The part of the look that no shade is drawn for passes over the land and is lit.
        const lit = uint(round(k.drawn.mul(UNIT))).toVar('longLit');
        put(ground, uint(UNIT).sub(lit), 0);
        const old = uint(round(k.then.mul(float(lit)))).toVar('longOld');
        const edge = (free: Any, soft: Any, n: Any): void => {
          // The shade's edge is as deep as the sun is wide: half of the look a quarter of that under its middle, half as much over it.
          const half = n.shiftRight(1).toVar();
          put(max(placeAt(free.sub(soft.mul(0.25))), ground), half, 0);
          put(max(placeAt(free.add(soft.mul(0.25))), ground), n.sub(half), 0);
        };
        edge(k.free, k.soft, lit.sub(old));
        If(old.greaterThan(uint(0)), () => {
          edge(k.freeThen, k.softThen, old);
        });
      });
      // What is passed over by a way is passed over by every one higher, so each takes the count of all lower ones to its own.
      const sum = uint(0).toVar('longSum');
      Loop({ start: first.shiftRight(1), end: last.shiftRight(1), type: 'int', condition: '<=', name: 'longN' }, ({ longN }: Any) => {
        const at = base.add(longN).toVar();
        const word = uint(table.element(at)).toVar();
        sum.addAssign(word.bitAnd(0xffff));
        const low = uint(sum).toVar();
        sum.addAssign(word.shiftRight(16));
        table.element(at).assign(low.bitOr(sum.shiftLeft(16)));
      });
    });
    workgroupBarrier();

    // ---- the sum: this thread's ways, each walked out over the haze's own slices
    Loop({ start: first.add(me), end: last, type: 'int', condition: '<=', update: THREADS, name: 'longJ' }, ({ longJ }: Any) => {
      const shift = uint(longJ.bitAnd(1)).mul(16).toVar('longShift');
      const column = longJ.shiftRight(1).toVar('longColumn');
      const e = angleOf(float(longJ)).toVar('longE');
      const level = cos(e).toVar('longLevel');
      const d = vec3(way.x.mul(level), sin(e), way.y.mul(level)).toVar('longD');
      const z = max(dot(d, ahead), 1e-3);
      const at = vec2(dot(d, right).div(z.mul(tan.x)), dot(d, top).div(z.mul(tan.y))).mul(0.5).add(0.5).toVar('longAt');
      const out = float(1).sub(smoothstep(LONG_FADE, LONG_WIDE, abs(e))).toVar('longOut');
      const got = vec3(0).toVar('longGot');
      const Tr = vec3(before(at)).toVar('longTr');
      // The light the haze holds as far as the slice before.
      const held = vec3(laid(at, int(-1))).toVar('longHeld');
      // How much of the sun the land and the clouds let through to the last slice that had air in it, the shade as strong as it is asked to be.
      const sun = float(1).toVar('longSun');
      const from = float(law.x).toVar('longFar');
      Loop({ start: int(0), end: int(STRETCHES), type: 'int', condition: '<', name: 'longG' }, ({ longG }: Any) => {
        const to = endOf(longG).toVar('longNext');
        // The slice lies over the stretches of the land from one place to another, nearer than itself the steeper the way: their counts, each by
        // the share of it that lies under the slice.
        const near = from.mul(level).toVar('longNear');
        const away = to.mul(level).toVar('longAway');
        const passed = float(0).toVar('longPassed');
        const lit = float(0).toVar('longLitUp');
        const whole = float(0).toVar('longWhole');
        Loop({ start: stretchOf(near), end: stretchOf(away), type: 'int', condition: '<=', name: 'longH' }, ({ longH }: Any) => {
          const a = startOf(longH).toVar('longStart');
          const b = endOf(longH).toVar('longStop');
          const share = max(min(b, away).sub(max(a, near)), 0).div(b.sub(a)).toVar('longShare');
          const word = table.element(longH.mul(WORDS).add(column)).shiftRight(shift).toVar('longWord');
          whole.addAssign(share);
          passed.addAssign(share.mul(float(word.shiftRight(8).bitAnd(0xff))));
          lit.addAssign(share.mul(float(word.bitAnd(0xff))));
        });
        // A slice that lies under the land from end to end goes on as the one before it, and one in which the way runs into the land is told by
        // the air before it alone. A pixel of a hill's face stands between two slices' ends and is given its share of what lies between them.
        If(passed.greaterThan(whole), () => {
          const free = min(lit.div(passed), 1);
          const middle = passed.div(whole.mul(2 * LOOKS * UNIT));
          const through = cloud(d, mix(from, to, middle).toVar('longTold')).mul(float(1).sub(over.much.y.mul(float(1).sub(free))));
          sun.assign(max(float(1).sub(over.much.x.mul(float(1).sub(through))), 0));
        });
        const { beam, rest, sent, gone } = air(d, from.add(to).mul(0.0005), to.sub(from).div(1000).toVar('longDt'));
        const was = given(at, from.add(to).mul(0.5)).toVar('longWas');
        const now = laid(at, longG).toVar('longLaid');
        // Light the cells left out is put on as this way's own air sends it. Light they had too much of is taken off as a share of what the haze
        // itself holds of the slice, so never more than was laid: a cell's murk and sun stand for a wide piece of air and are not this way's own.
        got.addAssign(
          select(
            sun.greaterThan(was),
            Tr.mul(beam).mul(sent).mul(sun.sub(was)),
            max(now.sub(held), 0).mul(beam).mul(sun.sub(was)).div(max(rest.add(beam.mul(was)), 1e-20)),
          ),
        );
        held.assign(now);
        Tr.mulAssign(gone);
        from.assign(to);
        const kept = storageTexture3D(fan.picture, ivec3(line, longJ, longG), vec4(got.mul(out), 1));
        kept.toWriteOnly();
        kept.toStack();
      });
    });
  })().compute(LINES * THREADS, [THREADS]);
}
