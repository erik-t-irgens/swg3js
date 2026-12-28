// The long rays' fan on the card (`longRays.ts`): lines round the compass, closest together at the sun's own bearing, 128 ways along each from
// far under the level to far over it, and for each way the light it has gathered too little or too much of in the haze's far cells, at the end
// of each of the haze's far slices. A workgroup of 128 threads does a line. The first of them each take a stretch of the land along the line,
// look at it 8 times and count for every way of the line how many of the looks pass over the land there, and how many pass over its shade as
// well. Then each of the 128 takes a way and walks out along it over the slices, adding up what the counts say less what the cells said, times
// the light the air and the murk there send.
//
// What a look finds under the land's own top is no air and counts for nothing: the stretch in which a way runs into a hill is told by the air
// before the hill alone, so no light from behind it is laid on its face. Past that the way goes on along the hill's top, by the nearest way over
// it that is clear (`LONG.climb`); where there is none so near the hill hides all that follows, and the walk ends there. Each distance is kept
// with its weight, whole as far as the way itself comes and next to nothing past that. The picture is read over several ways and two lines at
// once, and what is seen past a hill's edge is so told by those of them that pass the hill, without a rim as wide as a line is.
//
// The count takes 16,384 bytes of a workgroup's memory, all that WebGPU gives every device without asking: 64 stretches by 128 ways, two counts
// of a byte each, two ways to a word. Each thread writes in its own stretch alone.
//
// A world's second sun has lines of its own after the first's, and its half of the picture over the first's: one program and one picture for both.
import * as THREE from 'three';
import { Storage3DTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { landLook, type LandWords } from '../../core/gpu/landShadowGpu.ts';
import { HeldNodes } from '../../core/gpu/swapTexture.ts';
import { HAZE_REACH_M } from './airApi.ts';
import { halfPicture } from './airPictures.ts';
import { farSliceEnd, lawNodes } from './airShafts.ts';
import { foldedCubic, notFinite } from './hazeRead.ts';
import { LONG, LONG_FADE, LONG_FAINT, LONG_FIRST, LONG_LEAST, LONG_WIDE, longAngle, longLine, longOff, longPlace } from './longRays.ts';
import { VIEW_WIDE } from './thinRays.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Break, Fn, If, Loop, abs, asin, atan, ceil, clamp, cos, dot, float, floatBitsToUint, floor, fract, int, ivec3, localId, max, min, mix, renderGroup, round, select, sin, smoothstep, sqrt, storageTexture3D, texture3D, uint, uniform, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } = TSL as Any;

const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
/** The fan's laws on the card. */
const LAW = lawNodes(TSL);

/** What the fan is worked over, all of it the haze's own (`airTables.ts`). `second` everywhere holds for a world's second sun. */
export interface LongOver {
  /** The heights of the land standing now. */
  words: LandWords;
  /** The camera's turn, and the tangents of half its view across and up. */
  turn: Any;
  tan: Any;
  /** The haze's camera off the one the shade is laid for (xyz), and its height in the world. */
  eye: Any;
  /** How strongly the shade in the air shows, and how much of the land's shade the first sun's light takes and the second's. */
  much: { strength: Any; first: Any; second: Any };
  /**
   * What the air of a piece of a way does, its middle `tm` km out and itself `dt` km long, `d` the way: what it would send the eye of this sun's
   * own light with nothing in the way (`beam`) and of all other light (`rest`), of which the other sun's comes to `beside` of its own; `sent`
   * times either of them is what comes out of the piece, stored as the haze is.
   */
  air: (d: Any, tm: Any, dt: Any, second: Any, beside: Any) => { beam: Any; rest: Any; sent: Any };
  /** The colour the clear air of the way `d` gives what comes through `km` of it, against its own mean. */
  hue: (d: Any, km: Any) => Any;
  /** How much of the first sun the clouds let to a place `off` metres along the way `d`. */
  cloud: (d: Any, off: Any) => Any;
  /** How much of the sun the haze's slice with its middle `mid` metres out was given at `at` on the screen, by the clouds and the land together. */
  given: (at: Any, mid: Any, second: Any) => Any;
  /** The haze at `at` on the screen from the eye to the end of its far slice `slice`: its light as it is stored and what it lets through; -1 the sun maps' end. */
  laid: (at: Any, slice: Any) => Any;
}

const WAYS = LONG.ways;
const LOOKS = LONG.looks;
/** The stretches of land a line can be counted in, a thread to each, and the threads of a line, one to a way. */
const STRETCHES = 64;
const THREADS = WAYS;
const WORDS = WAYS / 2;
/** A look's share of a byte: all of a stretch's looks together stay under what a byte holds. */
const UNIT = Math.floor(255 / LOOKS);
/** A place of the picture is read no nearer the end of a sun's half than its last way's middle. */
const EDGE = 0.5;

/** The picture of `lines` lines, `far` distances and as many `suns`, one texel while the fan is not to stand (no lines). */
function longPicture(lines: number, far: number, suns: number): Storage3DTexture {
  const t = halfPicture(lines > 0 ? new Storage3DTexture(lines, WAYS * suns, far) : new Storage3DTexture(1, 1, 1), 'air-long-fan');
  // The last line lies beside the first.
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** The fan: its picture, and where it stands this frame, written in place. */
export class LongFan {
  picture = longPicture(0, 0, 1);
  readonly nodes = new HeldNodes();
  /** Lines round the compass, distances kept and suns the picture is laid for; no lines, no fan. */
  lines = 0;
  far = 0;
  suns = 1;
  /** Metres to the sun maps' end, metres from there to the haze's reach, the haze's far slices, and the lines. */
  readonly law = new THREE.Vector4(320.5, 23679.5, 48.5, 512.5);
  /** 1 while the first sun's half is worked this frame, the same for the second's, and how many suns the picture holds. */
  readonly on = new THREE.Vector3(0.5, 0.5, 1.5);
  /** The bearings the lines lie closest at: the first sun's, along the world's x and z, and the second's. */
  readonly bear = new THREE.Vector4(1, 0, 1, 0);
  /** What the haze's light is stored times (`airTables.ts`' `uStore`), kept by reference. */
  readonly store: THREE.Vector2;

  constructor(store: THREE.Vector2) {
    this.store = store;
    this.rest();
  }

  /** The picture laid for other counts: answers the new one, every node reading it already. A setting's or a world's work, never a frame's. */
  lay(lines: number, far: number, suns: number): Storage3DTexture {
    this.lines = lines;
    this.far = far;
    this.suns = suns;
    this.law.z = far;
    this.law.w = lines;
    this.on.z = suns;
    this.picture = longPicture(lines, far, suns);
    this.nodes.setAll(this.picture);
    return this.picture;
  }

  /**
   * The fan laid for this frame, each sun's half worked or stood down; the sun maps' end is `near`'s z (`airTables.ts`' `uNear`), and `suns` where
   * the land's own shade has them (`LAND_U.suns`). Makes nothing.
   */
  tell(first: boolean, second: boolean, near: THREE.Vector4, suns: readonly [{ a: THREE.Vector4 }, { a: THREE.Vector4 }]): void {
    this.on.x = first ? 1 : 0;
    this.on.y = second ? 1 : 0;
    const b = this.bear;
    b.x = suns[0].a.x;
    b.y = suns[0].a.y;
    b.z = suns[1].a.x;
    b.w = suns[1].a.y;
    this.law.x = near.z;
    this.law.y = HAZE_REACH_M - near.z;
  }

  /** Neither half worked, and so nothing laid by whoever reads them. */
  rest(): void {
    this.on.x = 0;
    this.on.y = 0;
  }

  /** The threads that work it, the second sun's lines among them or not. */
  threads(second: boolean): number {
    return this.lines * (second ? 2 : 1) * THREADS;
  }

  /** What its picture takes of the card's memory, MB. */
  get mb(): number {
    const { width, height, depth } = this.picture.image as { width: number; height: number; depth: number };
    return (width * height * depth * 8) / 1048576;
  }
}

/** Where an angle over the level stands among the ways, a fraction, and the angle of a way. */
const placeOf = (e: Any): Any => longPlace(LAW, e);
const angleOf = (j: Any): Any => longAngle(LAW, j);
/** The bearing at the place `u` round the lines (0 to 1), `bear` the sun's own. */
const bearingOf = (u: Any, bear: Any): Any => {
  const a = longOff(LAW, u).toVar();
  const c = cos(a).toVar();
  const s = sin(a).toVar();
  return vec2(bear.x.mul(c).sub(bear.y.mul(s)), bear.y.mul(c).add(bear.x.mul(s)));
};
/** Where the way `w` stands round the lines (`longLine`). */
const roundOf = (w: Any, bear: Any): Any => longLine(LAW, atan(w.z.mul(bear.x).sub(w.x.mul(bear.y)), w.x.mul(bear.x).add(w.z.mul(bear.y))).toVar());

/** The fan's one compute, a line to a workgroup. */
export function longCompute(fan: LongFan, over: LongOver): Any {
  const law = live(fan.law);
  const on = live(fan.on);
  const bear = live(fan.bear);
  const { words, turn, tan, eye, much, air, hue, cloud, given, laid } = over;
  const table = workgroupArray('uint', STRETCHES * WORDS);
  return Fn(() => {
    const lines = int(law.w).toVar('longLines');
    const second = int(workgroupId.x).greaterThanEqual(lines).toVar('longSecond');
    const line = int(workgroupId.x).sub(select(second, lines, int(0))).toVar('longLine');
    const me = int(localId.x).toVar('longMe');
    const stretches = int(law.z).toVar('longStretches');
    const toSun = vec2(select(second, bear.zw, bear.xy)).toVar('longToSun');
    const along = (l: Any): Any => bearingOf(l.div(law.w), toSun);
    const way = along(float(line).add(0.5)).toVar('longWay');

    // Which of the line's ways are on the screen, as the thin rays' fan has it: each side of the view, taken a little wide (`VIEW_WIDE`), cuts
    // a half turn out of the line's own.
    const right = turn.mul(vec4(1, 0, 0, 0)).xyz.toVar('longRight');
    const top = turn.mul(vec4(0, 1, 0, 0)).xyz.toVar('longTop');
    const ahead = turn.mul(vec4(0, 0, -1, 0)).xyz.toVar('longAhead');
    const lo = float(-LONG_WIDE).toVar('longLo');
    const hi = float(LONG_WIDE).toVar('longHi');
    const side = (across: Any, wide: Any, sign: number): void => {
      const face = ahead.mul(wide.mul(VIEW_WIDE)).add(across.mul(sign)).toVar();
      const t = atan(face.y, dot(face.xz, way)).toVar();
      lo.assign(max(lo, t.sub(Math.PI / 2)));
      hi.assign(min(hi, t.add(Math.PI / 2)));
    };
    side(right, tan.x, 1);
    side(right, tan.x, -1);
    side(top, tan.y, 1);
    side(top, tan.y, -1);
    const first = int(max(floor(placeOf(lo)).sub(2), 0)).toVar('longFirst');
    const last = int(min(ceil(placeOf(hi)).add(3), WAYS - 1)).toVar('longLast');
    If(lo.greaterThan(hi).or(select(second, on.y, on.x).lessThan(0.5)), () => {
      last.assign(-1);
    });
    // The stretches of the land end as the haze's slices do, the first of them begun nearer.
    const endOf = (g: Any): Any => farSliceEnd(LAW, float(g).add(1).div(law.z).toVar(), law.x, law.y);
    const startOf = (g: Any): Any => select(int(g).equal(0), law.x.mul(LONG_FIRST), endOf(int(g).sub(1)));
    const stretchOf = (r: Any): Any => int(min(floor(sqrt(max(r.sub(law.x), 0).div(law.y)).mul(law.z)), law.z.sub(1)));

    // ---- the count: this thread's stretch
    If(me.lessThan(stretches).and(last.greaterThanEqual(first)), () => {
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
        // Side to side over the line's width by a rule that is the same in every frame: each look one golden share of the width on from the last,
        // which leaves no wide gap however many are laid.
        const w = along(float(line).add(fract(float(me.mul(LOOKS).add(longK)).mul(0.6180340).add(0.5)))).toVar('longW');
        const k = landLook(eye.xz.add(w.mul(r)), words, second);
        const placeAt = (y: Any): Any => placeOf(atan(y.sub(eye.w), r));
        const ground = placeAt(k.ground).toVar('longGround');
        put(ground, uint(UNIT), 8);
        // The part of the look that no shade is drawn for passes over the land and is lit.
        const lit = uint(round(k.drawn.mul(UNIT))).toVar('longLit');
        put(ground, uint(UNIT).sub(lit), 0);
        const old = uint(round(k.then.mul(float(lit)))).toVar('longOld');
        const edge = (free: Any, soft: Any, n: Any): void => {
          // The shade's edge is as deep as the sun is wide: half of the look a quarter of that under its middle, half as much over it. Over land
          // the sun gets to whole the look goes in as one, as the land's own did, so that the two counts are the same to the last bit there.
          const high = max(placeAt(free.add(soft.mul(0.25))), ground).toVar();
          If(high.greaterThan(ground), () => {
            const half = n.shiftRight(1).toVar();
            put(max(placeAt(free.sub(soft.mul(0.25))), ground), half, 0);
            put(high, n.sub(half), 0);
          }).Else(() => {
            put(ground, n, 0);
          });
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

    // ---- the sum: this thread's way, walked out over the haze's own slices
    const longJ = first.add(me).toVar('longJ');
    If(longJ.lessThanEqual(last), () => {
      const out = float(1).sub(smoothstep(LONG_FADE, LONG_WIDE, abs(angleOf(float(longJ))))).toVar('longOut');
      const row = longJ.add(select(second, int(WAYS), int(0))).toVar('longRow');
      // The way walked: this thread's own until it runs into the land, and from there the nearest over it that is clear.
      const up = int(longJ).toVar('longUp');
      const highest = min(longJ.add(LONG.climb), last).toVar('longHighest');
      const level = float(1).toVar('longLevel');
      const d = vec3(0).toVar('longD');
      const at = vec2(0).toVar('longAt');
      const aim = (): void => {
        const e = angleOf(float(up)).toVar();
        level.assign(cos(e));
        d.assign(vec3(way.x.mul(level), sin(e), way.y.mul(level)));
        const z = max(dot(d, ahead), 1e-3).toVar();
        at.assign(vec2(dot(d, right).div(z.mul(tan.x)), dot(d, top).div(z.mul(tan.y))).mul(0.5).add(0.5));
      };
      aim();
      const got = vec3(0).toVar('longGot');
      const from = float(law.x).toVar('longFar');
      const hidden = int(0).toVar('longHidden');
      Loop({ start: int(0), end: stretches, type: 'int', condition: '<', name: 'longG' }, ({ longG }: Any) => {
        If(hidden.equal(0), () => {
          const to = endOf(longG).toVar('longNext');
          const passed = float(0).toVar('longPassed');
          const lit = float(0).toVar('longLitUp');
          const whole = float(0).toVar('longWhole');
          Loop({ start: int(0), end: int(LONG.climb + 1), type: 'int', condition: '<', name: 'longC' }, () => {
            // The slice lies over the stretches of the land from one place to another, nearer than itself the steeper the way: their counts, each
            // by the share of it that lies under the slice.
            const near = from.mul(level).toVar('longNear');
            const away = to.mul(level).toVar('longAway');
            const shift = uint(up.bitAnd(1)).mul(16).toVar('longShift');
            const column = up.shiftRight(1).toVar('longColumn');
            passed.assign(0);
            lit.assign(0);
            whole.assign(0);
            Loop({ start: stretchOf(near), end: stretchOf(away), type: 'int', condition: '<=', name: 'longH' }, ({ longH }: Any) => {
              const a = startOf(longH).toVar('longStart');
              const b = endOf(longH).toVar('longStop');
              const share = max(min(b, away).sub(max(a, near)), 0).div(b.sub(a)).toVar('longShare');
              const word = table.element(longH.mul(WORDS).add(column)).shiftRight(shift).toVar('longWord');
              whole.addAssign(share);
              passed.addAssign(share.mul(float(word.shiftRight(8).bitAnd(0xff))));
              lit.addAssign(share.mul(float(word.bitAnd(0xff))));
            });
            // So steep that no stretch of the land lies under it: nothing is known to stand there.
            If(whole.lessThanEqual(0), () => {
              whole.assign(1);
              passed.assign(LOOKS * UNIT);
              lit.assign(LOOKS * UNIT);
            });
            If(passed.greaterThan(whole).or(up.greaterThanEqual(highest)), () => {
              Break();
            });
            up.addAssign(1);
            aim();
          });
          // Under the land from end to end, and so is every way it might have taken: nothing past here is seen.
          If(passed.lessThanEqual(whole), () => {
            hidden.assign(1);
          }).Else(() => {
            // A slice in which the way runs into the land is told by the air before it alone: a pixel of a hill's face stands between two slices'
            // ends and is given its share of what lies between them. The shade is as strong as it is asked to be.
            const free = min(lit.div(passed), 1);
            const middle = passed.div(whole.mul(2 * LOOKS * UNIT));
            const past = float(1).sub(select(second, much.second, much.first).mul(float(1).sub(free))).toVar('longPast');
            If(second.not(), () => {
              past.mulAssign(cloud(d, mix(from, to, middle).toVar('longTold')));
            });
            const sun = max(float(1).sub(much.strength.mul(float(1).sub(past))), 0).toVar('longSun');
            const mid = from.add(to).mul(0.5).toVar('longMid');
            const was = float(given(at, mid, second)).toVar('longWas');
            const more = sun.sub(was).toVar('longMore');
            If(abs(more).greaterThan(LONG_LEAST), () => {
              const beside = float(1).toVar('longBeside');
              If(on.z.greaterThan(1.5), () => {
                beside.assign(given(at, mid, second.not()));
              });
              const { beam, rest, sent } = air(d, mid.div(1000).toVar('longKm'), to.sub(from).div(1000).toVar('longDt'), second, beside);
              const held = vec4(laid(at, longG.sub(1))).toVar('longHeld');
              // Light the cells left out is put on as this way's own air sends it. Light they had too much of is taken off as a share of what the
              // haze itself holds of the slice, so never more than was laid: a cell's murk and sun stand for a wide piece of air and are not this
              // way's own.
              If(more.greaterThan(0), () => {
                got.addAssign(hue(d, from.div(1000)).mul(held.a).mul(beam).mul(sent).mul(more));
              }).Else(() => {
                const now = vec4(laid(at, longG)).toVar('longNow');
                got.addAssign(max(now.rgb.sub(held.rgb), 0).mul(beam).mul(more).div(max(rest.add(beam.mul(was)), 1e-20)));
              });
            });
          });
          from.assign(to);
        });
        // Whole while the way itself has come so far; past where the land took it, hardly anything beside a way that goes on (`LONG_FAINT`).
        const weight = select(hidden.equal(0).and(up.equal(longJ)), float(1), float(LONG_FAINT)).toVar('longWeight');
        const kept = fan.nodes.keep(storageTexture3D(fan.picture, ivec3(line, row, longG), vec4(got.mul(out), 1).mul(weight)));
        kept.toWriteOnly();
        kept.toStack();
      });
    });
  })().compute(THREADS, [THREADS]);
}

const bad = (x: Any): Any => notFinite(x, { floatBitsToUint, uint });

/**
 * The fan as whoever lays the haze on reads it: the light to add, in the scene's units, for the unit way `w` in the world as far as `dist`
 * metres. Under nought where the cells put more there than comes. Nothing nearer than the sun maps' end, past the last way, or where the answer
 * is no number. `tag` names what each reading in one program keeps.
 */
export function longReader(fan: LongFan): (w: Any, dist: Any, tag: string) => Any {
  const law = live(fan.law);
  const on = live(fan.on);
  const bear = live(fan.bear);
  const store = live(fan.store);
  return (w, dist, tag) => {
    const got = vec3(0).toVar(`longGot${tag}`);
    If(on.x.add(on.y).greaterThan(0.5).and(dist.greaterThan(law.x)), () => {
      const over = asin(clamp(w.y, -1, 1)).toVar(`longOver${tag}`);
      // Nought at the sun maps' end, and from there between the slices' ends as the haze itself is read.
      const deep = sqrt(clamp(dist.sub(law.x).div(law.y), 0, 1)).mul(law.z).sub(1).toVar(`longDeep${tag}`);
      const p = placeOf(over).toVar(`longP${tag}`);
      const i = floor(p).toVar(`longI${tag}`);
      const f = foldedCubic(p.sub(i), { float });
      const page = clamp(deep, 0, law.z.sub(1)).add(0.5).div(law.z).toVar(`longPage${tag}`);
      const half = (sun: number): Any => {
        const round = roundOf(w, sun === 0 ? bear.xy : bear.zw).toVar(`longRound${sun}${tag}`);
        const one = (k: Any): Any => vec4(fan.nodes.keep(texture3D(fan.picture, vec3(round, clamp(i.add(k).add(0.5), EDGE, WAYS - EDGE).add(sun * WAYS).div(on.z.mul(WAYS)), page))).level(0));
        // The mean of the ways round the pixel's own that come as far as it, each by its weight: beside a hill's edge half of them end in the hill.
        const all = vec4(mix(one(f.a), one(f.b), f.share)).toVar(`longAll${sun}${tag}`);
        return all.rgb.div(max(all.a, LONG_FAINT / 2));
      };
      If(on.x.greaterThan(0.5), () => {
        got.addAssign(half(0));
      });
      If(on.y.greaterThan(0.5), () => {
        got.addAssign(half(1));
      });
      got.mulAssign(clamp(deep.add(1), 0, 1).div(store.x));
      If(abs(over).greaterThan(LONG_WIDE).or(bad(got.x)).or(bad(got.y)).or(bad(got.z)), () => {
        got.assign(vec3(0));
      });
    });
    return got;
  };
}
