// The thin rays' fan on the card (`thinRays.ts`): 512 lines round the sun, up to 128 ways along each, and for each way the light it has gathered
// too little or too much of in the haze's near cells, at the last three quarters of those cells' own distances. A workgroup of 128 threads does a
// line. The first 64 each take one of 64 stretches of ground aside of the sun, look at the maps once a dot of theirs over it, and count for every
// way of the line how much of the stretch the sun gets through to. Then each of the 128 takes a way and walks out along it over the stretches,
// adding up what they say less what the cells said, times the light the air there sends (the sum down the cells writes both down, `airTables.ts`'
// `shaftSum` on the ground and `spaceRays.ts`' own in space). A thread to
// a way: few lines are on the screen at once, so what a line takes is how long its longest thread is at it, not how much there is to do.
//
// Every place in reach is looked at and none is picked by chance, so there is no grain in the answer; the lines stand round the sun and not on
// the screen, so turning the head moves none of them.
//
// The count takes 16,384 bytes of a workgroup's memory, all that WebGPU gives every device without asking: 64 stretches by 128 ways, two to a
// word of 32 bits. Each thread writes in its own stretch alone, so nothing has to be taken in turns.
import * as THREE from 'three';
import { Storage3DTexture, StorageArrayTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { HeldNodes } from '../../core/gpu/swapTexture.ts';
import { halfPicture } from './airPictures.ts';
import { SHAFT_EDGE, SHAFT_FROM_M, lawNodes } from './airShafts.ts';
import { foldedCubic, notFinite } from './hazeRead.ts';
import { FAN, FAN_FADE, FAN_PAST, FAN_WIDE, VIEW_WIDE, fanAngle, fanKept, fanPlace } from './thinRays.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Break, Fn, If, Loop, atan, ceil, clamp, cos, dot, exp, float, floatBitsToUint, floor, int, ivec2, ivec3, length, localId, log, max, min, mix, renderGroup, round, select, sin, smoothstep, storageTexture, storageTexture3D, texture, texture3D, textureSize, uint, uniform, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } = TSL as Any;

const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
/** The fan's laws on the card. */
const LAW = lawNodes(TSL);

/** What the fan is worked over, all of it the own of the near cells it puts right: the ground's (`airTables.ts`) or space's (`spaceRays.ts`). */
export interface FanOver {
  /** The sun's three maps, finest first, each a node to `load` a texel of, and each one's sampling matrix from a place off the camera. */
  maps: Any[];
  matrices: Any[];
  /** Which way their depth runs (1 nearer is more, -1 nearer is less), and where the two finer maps begin toward the sun, as depths in the widest. */
  deeper: Any;
  begins: Any;
  /** The camera's turn, and the tangents of half its view across and up. */
  turn: Any;
  tan: Any;
  /** Slices before the maps' end, metres to it, and how much the maps' word counts `way` metres off (`mapsKeep`). */
  slices: Any;
  end: Any;
  keep: (way: Any) => Any;
  /** A reader of a picture as wide and high as the near cells are, at `at` on the screen, as the screen reads the haze: `one` reads the picture. */
  smoothly: (at: Any) => (one: (at: Any) => Any) => Any;
}

/** Two slices of the near cells to a page, and a last page for the colour of a whole column. */
const pagesOf = (slices: number): number => Math.ceil(slices / 2) + 1;

/** The fan: its two pictures, and where it stands this frame, written in place. */
export class ThinFan {
  /** What each way has gathered: a texel while the fan is not to stand. */
  picture: Storage3DTexture;
  readonly nodes = new HeldNodes();
  /**
   * What each near slice would send with all of the sun, for each km of way, dimmed on its way to the eye, the mean of its three colours, and how
   * much of the sun the cells let to it: two slices a texel. The colour itself, which hardly turns as far as the maps reach, is told once a column
   * on the last page, against its own mean. A page a pair, since only whole slices are read: a page is read for half of what a place in a volume costs.
   */
  sent: StorageArrayTexture;
  readonly sentNodes = new HeldNodes();
  /** Ways on each line; none, no fan. */
  ways = 0;
  /** The near slices the second picture is laid for. */
  slices = 0;
  /** The way to the sun as the nearest map was drawn for it; 1 while the fan is worked this frame. */
  readonly sun = new THREE.Vector4(0.1, 0.9, 0.1, 0.5);
  /** Square to it, where the first line lies, and one dot of the nearest map in metres. */
  readonly up = new THREE.Vector4(0.9, 0.1, 0.1, 0.5);
  /** Square to both, and one dot of the next map. */
  readonly aside = new THREE.Vector4(0.1, 0.1, 0.9, 0.5);
  /** Ways on a line, distances kept, the logarithm of the last distance kept over the first, and the first. */
  readonly law = new THREE.Vector4(96.5, 24.5, 4.5, 2.5);
  /** One dot of the widest map in metres (x). */
  readonly wide = new THREE.Vector2(0.5, 0.5);
  /** What its holder's light is stored times (in x), kept by reference; and its holder's word before its pictures' names. */
  readonly store: THREE.Vector2;
  private readonly whose: string;

  constructor(store: THREE.Vector2, whose = 'air') {
    this.store = store;
    this.whose = whose;
    this.picture = halfPicture(new Storage3DTexture(1, 1, 1), `${whose}-thin-fan`);
    this.sent = halfPicture(new StorageArrayTexture(1, 1, 1), `${whose}-near-sent`);
    this.picture.wrapS = THREE.RepeatWrapping;
    this.sun.w = 0;
  }

  /** The pictures laid for `ways` ways over so many near cells, or for none: answers both, every node reading them already. A setting's work, never a frame's. */
  lay(ways: number, cols: number, rows: number, slices: number): [Storage3DTexture, StorageArrayTexture] {
    this.ways = ways;
    this.slices = slices;
    const on = ways > 0;
    this.picture = halfPicture(on ? new Storage3DTexture(FAN.lines, ways, fanKept(slices)) : new Storage3DTexture(1, 1, 1), `${this.whose}-thin-fan`);
    // The last line lies beside the first.
    this.picture.wrapS = THREE.RepeatWrapping;
    this.sent = halfPicture(on ? new StorageArrayTexture(cols, rows, pagesOf(slices)) : new StorageArrayTexture(1, 1, 1), `${this.whose}-near-sent`);
    this.nodes.setAll(this.picture);
    this.sentNodes.setAll(this.sent);
    this.law.x = ways > 0 ? ways : 1.5;
    this.law.y = on ? fanKept(slices) : 1.5;
    return [this.picture, this.sent];
  }

  /** What its two pictures take of the card's memory, MB. */
  get mb(): number {
    let sum = 0;
    for (const t of [this.picture, this.sent]) {
      const { width, height, depth } = t.image as { width: number; height: number; depth: number };
      sum += (width * height * depth * 8) / 1048576;
    }
    return sum;
  }

  /** Not worked this frame, and so nothing laid by whoever reads it. */
  rest(): void {
    this.sun.w = 0;
  }

  /** The fan laid for this frame. `lights` are the sun's maps' own, as each was last drawn; they end at `near`'s z (`SunMaps.tell`). Makes nothing. */
  tell(lights: readonly { position: THREE.Vector3; target: { position: THREE.Vector3 }; shadow: Any }[], near: THREE.Vector4): void {
    const s = this.sun;
    const a = lights[0].position;
    const b = lights[0].target.position;
    let x = a.x - b.x;
    let y = a.y - b.y;
    let z = a.z - b.z;
    let n = Math.sqrt(x * x + y * y + z * z);
    s.x = x / n;
    s.y = y / n;
    s.z = z / n;
    s.w = 1;
    // The first line is carried on from the last frame's and only stood square to the sun again. Laid by the world's up it would spin where
    // the sun stands high, and every line with it.
    const u = this.up;
    let k = u.x * s.x + u.y * s.y + u.z * s.z;
    x = u.x - k * s.x;
    y = u.y - k * s.y;
    z = u.z - k * s.z;
    n = Math.sqrt(x * x + y * y + z * z);
    if (!(n > 0.1)) {
      const high = s.y > 0.7 || s.y < -0.7;
      k = high ? s.x : s.y;
      x = (high ? 1 : 0) - k * s.x;
      y = (high ? 0 : 1) - k * s.y;
      z = -k * s.z;
      n = Math.sqrt(x * x + y * y + z * z);
    }
    u.x = x / n;
    u.y = y / n;
    u.z = z / n;
    const v = this.aside;
    v.x = s.y * u.z - s.z * u.y;
    v.y = s.z * u.x - s.x * u.z;
    v.z = s.x * u.y - s.y * u.x;
    for (let i = 0; i < 3; i++) {
      const shadow = lights[i].shadow;
      const m = shadow.matrix.elements as number[];
      const dot = 1 / (Math.sqrt(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]) * shadow.mapSize.width);
      if (i === 0) u.w = dot;
      else if (i === 1) v.w = dot;
      else this.wide.x = dot;
    }
    // By the slices the near cells are laid with (`nearSliceEnd`), the logarithm of their own last end over their first `near`'s w.
    const w = this.law;
    w.z = (near.w * (w.y - 1)) / (this.slices - 1);
    w.w = near.z * Math.exp(-w.z);
  }
}

const { lines: LINES, ways: WAYS, spans: SPANS } = FAN;
const TURN = (2 * Math.PI) / LINES;
/** A word of the count holds two ways, and a stretch's words stand together. */
const WORDS = WAYS / 2;
/** Looks along a stretch and side by side that are asked for together. */
const PACES = 4;
const ACROSS = 2;
/** Past every map nothing stands in the way, and where a map holds nothing. */
const NOTHING = -1e6;
/** What a half float is held under. */
const HALF_MOST = 65000;

/**
 * What the near cells' sum writes down for the fan, slice by slice as it passes them (`shaftSum`): `keep` at each near slice `i`, `long` km deep,
 * with what the slice would send for each of them with all of the sun (`all`, dimmed on its way to the eye) and the share of the sun it was
 * `given`. Only while the fan stands (`on`).
 */
export function sentWriter(fan: ThinFan, at: { x: Any; y: Any }, slices: Any): { on: Any; keep: (i: Any, all: Any, given: Any, long: Any) => void } {
  const on = live(fan.sun).w.greaterThan(0.5);
  const pair = vec4(0).toVar('fanPair');
  const whole = vec3(0).toVar('fanWhole');
  const write = (page: Any, v: Any): void => {
    const kept = fan.sentNodes.keep(storageTexture(fan.sent, ivec2(int(at.x), int(at.y)), v)).depth(page);
    kept.toWriteOnly();
    kept.toStack();
  };
  return {
    on,
    keep(i, all, given, long) {
      const mean = min(all.x.add(all.y).add(all.z).div(3), HALF_MOST).toVar('fanMean');
      whole.addAssign(all.mul(long));
      const odd = i.bitAnd(1).equal(1);
      const ends = i.equal(int(slices).sub(1));
      If(odd, () => {
        pair.assign(vec4(pair.xy, mean, given));
      }).Else(() => {
        pair.assign(vec4(mean, given, mean, given));
      });
      If(odd.or(ends), () => {
        write(i.shiftRight(1), pair);
      });
      If(ends, () => {
        write(int(slices).add(1).shiftRight(1), vec4(whole.mul(3).div(max(whole.x.add(whole.y).add(whole.z), 1e-9)), 1));
      });
    },
  };
}

/** The fan's one compute, a line to a workgroup. */
export function fanCompute(fan: ThinFan, over: FanOver): Any {
  const sun = live(fan.sun);
  const up = live(fan.up);
  const aside = live(fan.aside);
  const law = live(fan.law);
  const wideDot = live(fan.wide).x;
  const { maps, matrices, deeper, begins, turn, tan, slices, end, keep, smoothly } = over;
  const angleOf = (j: Any): Any => fanAngle(LAW, j, law.x);
  const placeOf = (a: Any): Any => fanPlace(LAW, max(a, 0), law.x);
  const table = workgroupArray('uint', SPANS * WORDS);
  return Fn(() => {
    const line = int(workgroupId.x).toVar('fanLine');
    const me = int(localId.x).toVar('fanMe');
    const along = (l: Any): Any => {
      const a = l.mul(TURN).toVar();
      return up.xyz.mul(cos(a)).add(aside.xyz.mul(sin(a)));
    };
    const way = along(float(line).add(0.5)).toVar('fanWay');
    // How much a metre toward the sun is in each map's own depth.
    const climb = matrices.map((m, i) => m.mul(vec4(sun.xyz, 0)).z.toVar(`fanClimb${i}`));
    // Dots along a side of each map, asked of the map itself: Quality and "Shadow resolution" size the same pictures anew, and this program stays.
    const sides = maps.map((m, i) => float(vec2(textureSize(m, 0)).x).toVar(`fanSide${i}`));
    // Where the camera stands in each map; a place `s` metres off along a line stands `s` times that line's own step past it.
    const eyes = matrices.map((m, i) => m.mul(vec4(0, 0, 0, 1)).xyz.toVar(`fanEye${i}`));
    /** A map's texel over the place `q` stands at in it. */
    const texelOf = (i: number, q: Any): Any => float(maps[i].load(ivec2(floor(vec2(q.x, float(1).sub(q.y)).mul(sides[i])))));
    const holds = (q: Any): Any => q.x.greaterThan(SHAFT_EDGE).and(q.x.lessThan(1 - SHAFT_EDGE)).and(q.y.greaterThan(SHAFT_EDGE)).and(q.y.lessThan(1 - SHAFT_EDGE));
    /** How many metres toward the sun from the place `q` in map `i` its texel says the highest thing over it stands. */
    const tells = (i: number, q: Any, texel: Any): Any => select(select(deeper.greaterThan(0), texel.lessThanEqual(0), texel.greaterThanEqual(1)), float(NOTHING), texel.sub(q.z).div(climb[i]));
    /**
     * The highest thing over the eye itself: the finest map that holds it is asked, by one dot, and the widest for what stands before that one
     * begins, as the cells themselves ask them (`nothingBefore`).
     */
    const overEye = (): Any => {
      const said = float(NOTHING).toVar();
      const open = int(1).toVar();
      for (let i = 0; i < 3; i++) {
        If(open.equal(1).and(holds(eyes[i])), () => {
          said.assign(tells(i, eyes[i], texelOf(i, eyes[i]).toVar()));
          open.assign(0);
          if (i === 2) return;
          const wide = texelOf(2, eyes[2]).toVar();
          If(holds(eyes[2]).and(wide.sub(i === 0 ? begins.x : begins.y).mul(deeper).greaterThan(0)), () => {
            said.assign(max(said, tells(2, eyes[2], wide)));
          });
        });
      }
      return said;
    };

    // Which of the line's ways are on the screen: each side of the view, taken a little wide (`VIEW_WIDE`), cuts a half turn out of the
    // line's own.
    const right = turn.mul(vec4(1, 0, 0, 0)).xyz.toVar('fanRight');
    const top = turn.mul(vec4(0, 1, 0, 0)).xyz.toVar('fanTop');
    const ahead = turn.mul(vec4(0, 0, -1, 0)).xyz.toVar('fanAhead');
    const lo = float(0).toVar('fanLo');
    const hi = float(FAN_WIDE).toVar('fanHi');
    const side = (across: Any, wide: Any, sign: number): void => {
      const face = ahead.mul(wide.mul(VIEW_WIDE)).add(across.mul(sign)).toVar();
      const t = atan(dot(face, way), dot(face, sun.xyz)).toVar();
      t.assign(select(t.lessThan(-Math.PI / 2), t.add(2 * Math.PI), t));
      lo.assign(max(lo, t.sub(Math.PI / 2)));
      hi.assign(min(hi, t.add(Math.PI / 2)));
    };
    side(right, tan.x, 1);
    side(right, tan.x, -1);
    side(top, tan.y, 1);
    side(top, tan.y, -1);
    const first = int(max(floor(placeOf(lo)).sub(2), 0)).toVar('fanFirst');
    const last = int(min(ceil(placeOf(hi)).add(3), law.x.sub(1))).toVar('fanLast');
    If(lo.greaterThan(hi), () => {
      last.assign(-1);
    });
    const spans = float(SPANS);
    const spanLaw = exp(max(end.mul(FAN_PAST).div(up.w), 2).log().div(spans)).toVar('fanSpanLaw');

    // ---- the count: this thread's stretch
    const from = select(me.equal(0), float(0), up.w.mul(spanLaw.pow(float(me)))).toVar('fanFrom');
    const to = up.w.mul(spanLaw.pow(float(me).add(1))).toVar('fanTo');
    If(me.lessThan(SPANS).and(last.greaterThanEqual(first)).and(from.lessThan(end.mul(sin(min(angleOf(float(last)), Math.PI / 2))))), () => {
      const mid = from.add(to).mul(0.5).toVar('fanMid');
      const one = select(mid.lessThan(up.w.mul(sides[0]).mul(0.5)), up.w, select(mid.lessThan(aside.w.mul(sides[1]).mul(0.5)), aside.w, wideDot)).toVar('fanDot');
      const rounds = int(clamp(ceil(to.sub(from).div(one.mul(PACES))), FAN.along[0] / PACES, FAN.along[1] / PACES)).toVar('fanRounds');
      const paces = float(rounds.mul(PACES)).toVar('fanPaces');
      const unit = floor(float(65535).div(paces.mul(ACROSS))).toVar('fanUnit');
      const base = me.mul(WORDS).toVar('fanBase');
      const lay = (j: Any, much: Any): void => {
        const at = base.add(j.shiftRight(1));
        table.element(at).assign(table.element(at).add(much.shiftLeft(uint(j.bitAnd(1)).mul(16))));
      };
      // Side by side the looks are one line wide in all, so there is no gap between two of them.
      const steps = Array.from({ length: ACROSS }, (_, c) => along(float(line).add((c + 0.5) / ACROSS)).toVar()).map((slant) => matrices.map((m) => m.mul(vec4(slant, 0)).xyz.toVar()));
      // The finest map that holds the whole stretch, told by its four corners.
      const edges = [0, 1].map((c) => along(float(line).add(c)).toVar());
      const within = (i: number): Any => edges.flatMap((edge) => [from, to].map((s) => holds(matrices[i].mul(vec4(edge, 0)).xyz.mul(s).add(eyes[i])))).reduce((a, b) => a.and(b));
      const which = select(within(0), int(0), select(within(1), int(1), int(2))).toVar('fanMap');
      // Eight looks a round, all of them asked for before the first is needed: the card waits for the round's texels once and not for each in turn.
      Loop({ start: int(0), end: rounds, type: 'int', condition: '<', name: 'fanK' }, ({ fanK }: Any) => {
        const s = Array.from({ length: PACES }, (_, a) => mix(from, to, float(fanK.mul(PACES).add(a)).add(0.5).div(paces)).toVar());
        const looks = s.flatMap((pace, a) => steps.map((step, c) => ({ pace, a, step, c, tall: float(NOTHING).toVar() })));
        for (let i = 0; i < 3; i++)
          If(which.equal(i), () => {
            const at = looks.map((l) => l.step[i].mul(l.pace).add(eyes[i]).toVar());
            const texels = at.map((q) => texelOf(i, q).toVar());
            if (i === 2) {
              looks.forEach((l, n) => l.tall.assign(select(holds(at[n]), tells(2, at[n], texels[n]), float(NOTHING))));
              return;
            }
            // The widest for what stands before the finer one begins: over the finest its dots are wider than four looks lie apart.
            const pairs = i === 0 ? [0, 2] : looks.map((_, n) => n);
            const wideAt = pairs.map((n) => (i === 0 ? looks[n * ACROSS].step[2].add(looks[n * ACROSS + 1].step[2]).mul(s[n].add(s[n + 1]).mul(0.25)) : looks[n].step[2].mul(looks[n].pace)).add(eyes[2]).toVar());
            const wides = wideAt.map((w) => texelOf(2, w).toVar());
            const begun = i === 0 ? begins.x : begins.y;
            const crowns = wides.map((wide, n) => select(holds(wideAt[n]).and(wide.sub(begun).mul(deeper).greaterThan(0)), tells(2, wideAt[n], wide), float(NOTHING)).toVar());
            looks.forEach((l, n) => l.tall.assign(max(tells(i, at[n], texels[n]), crowns[i === 0 ? l.a >> 1 : n])));
          });
        for (const l of looks) {
          // The ways nearer the sun than this one pass over whatever stands there and are lit.
          const f = clamp(placeOf(atan(l.pace, l.tall)).sub(0.5), float(first).sub(1), float(last)).toVar();
          const q = int(floor(f)).toVar();
          const more = uint(round(f.sub(floor(f)).mul(unit))).toVar();
          If(q.greaterThanEqual(first), () => {
            lay(q, uint(unit).sub(more));
          });
          If(q.lessThan(last), () => {
            lay(q.add(1), more);
          });
        }
      });
      // What lights a way lights every one nearer the sun, so each takes the count of all wider ones to its own. Looks that do not go evenly
      // into the most a half word holds are brought to it, so that open ground comes out wholly lit.
      const sum = uint(0).toVar('fanSum');
      const even = float(65535).div(unit.mul(paces.mul(ACROSS))).toVar('fanEven');
      const brought = (n: Any): Any => uint(round(float(n).mul(even)));
      Loop({ start: last.shiftRight(1), end: first.shiftRight(1), type: 'int', condition: '>=', update: '--', name: 'fanW' }, ({ fanW }: Any) => {
        const at = base.add(fanW).toVar();
        const word = uint(table.element(at)).toVar();
        sum.addAssign(word.shiftRight(16));
        const wide = uint(sum).toVar();
        sum.addAssign(word.bitAnd(0xffff));
        table.element(at).assign(brought(wide).shiftLeft(16).bitOr(brought(sum)));
      });
    });
    workgroupBarrier();

    // ---- the sum: this thread's way
    const over0 = overEye().toVar('fanOver0');
    const deep = int(slices).toVar('fanSlices');
    const skip = deep.sub(int(law.y)).toVar('fanSkip');
    const fanJ = first.add(me).toVar('fanJ');
    If(fanJ.lessThanEqual(last), () => {
      const a = angleOf(float(fanJ)).toVar('fanA');
      const sa = sin(a).toVar('fanSa');
      const ca = cos(a).toVar('fanCa');
      const d = sun.xyz.mul(ca).add(way.mul(sa)).toVar('fanD');
      const share = (g: Any): Any => float(table.element(g.mul(WORDS).add(fanJ.shiftRight(1))).shiftRight(uint(fanJ.bitAnd(1)).mul(16)).bitAnd(0xffff)).div(65535);
      // Where the way is on the screen, and the cells round it read as the screen reads them.
      const z = max(dot(d, ahead), 1e-3);
      const at = vec2(dot(d, right).div(z.mul(tan.x)), dot(d, top).div(z.mul(tan.y))).mul(0.5).add(0.5).toVar('fanAt');
      const read = smoothly(at);
      // (Kept before its page is told: what `depth` answers is another node, which nothing holds once `level` has answered its own.)
      const page = (k: Any): Any => vec4(read((q) => fan.sentNodes.keep(texture(fan.sent, q)).depth(k).level(0)));
      // The first stretch is one dot wide and all under one thing, so a way inside it is lit from where it passes that by, not by a share.
      const clear = select(over0.greaterThan(0), over0.div(max(ca, 0.01)), 0).toVar('fanClear');
      const out = page(deep.add(1).shiftRight(1)).rgb.mul(float(1).sub(smoothstep(FAN_FADE, FAN_WIDE, a)).div(1000)).toVar('fanOut');
      const got = float(0).toVar('fanGot');
      const was = float(0).toVar('fanWas');
      const g = int(0).toVar('fanG');
      const n = int(0).toVar('fanN');
      const lit = share(int(0)).toVar('fanLit');
      const pair = page(int(0)).toVar('fanCells');
      const cell = vec2(pair.xy).toVar('fanCell');
      const spanEnd = up.w.mul(spanLaw).div(sa).toVar('fanSpanEnd');
      const cellEnd = float(SHAFT_FROM_M).toVar('fanCellEnd');
      const cellLaw = exp(end.div(SHAFT_FROM_M).log().div(slices.sub(1))).toVar('fanCellLaw');
      // From end to end of whichever stops next, a stretch or a slice of the cells, whose ends are the distances kept.
      Loop({ start: int(0), end: int(SPANS).add(deep), type: 'int', condition: '<', name: 'fanS' }, () => {
        const now = min(spanEnd, cellEnd).toVar();
        const long = now.sub(was).toVar();
        const bright = select(g.equal(0), max(now.sub(clear), 0).sub(max(was.sub(clear), 0)), lit.mul(long));
        got.addAssign(cell.x.mul(mix(long, bright, keep(now.add(was).mul(0.5))).sub(cell.y.mul(long))));
        If(now.greaterThanEqual(cellEnd), () => {
          If(n.greaterThanEqual(skip), () => {
            const kept = fan.nodes.keep(storageTexture3D(fan.picture, ivec3(line, fanJ, n.sub(skip)), vec4(out.mul(got), 1)));
            kept.toWriteOnly();
            kept.toStack();
          });
          n.addAssign(1);
          If(n.greaterThanEqual(deep), () => {
            Break();
          });
          If(n.bitAnd(1).equal(0), () => {
            pair.assign(page(n.shiftRight(1)));
            cell.assign(pair.xy);
          }).Else(() => {
            cell.assign(pair.zw);
          });
          cellEnd.mulAssign(cellLaw);
        });
        If(now.greaterThanEqual(spanEnd), () => {
          g.assign(min(g.add(1), int(SPANS - 1)));
          lit.assign(share(g));
          spanEnd.mulAssign(spanLaw);
        });
        was.assign(now);
      });
    });
  })().compute(LINES * WAYS, [WAYS]);
}

const bad = (x: Any): Any => notFinite(x, { floatBitsToUint, uint });

/**
 * The fan as whoever lays the haze on reads it: the light to add, in the scene's units, for the unit way `w` in the world as far as `dist`
 * metres. Under nought where the cells put more there than comes. Nothing past the last way or where the answer is no number. `tag` names what
 * each reading in one program keeps.
 */
export function thinReader(fan: ThinFan): (w: Any, dist: Any, tag: string) => Any {
  const sun = live(fan.sun);
  const up = live(fan.up);
  const aside = live(fan.aside);
  const law = live(fan.law);
  const store = live(fan.store);
  return (w, dist, tag) => {
    const got = vec3(0).toVar(`thinGot${tag}`);
    If(sun.w.greaterThan(0.5), () => {
      // Which line, how far off the sun, how far away.
      const y = w.dot(aside.xyz).toVar(`thinY${tag}`);
      const x = w.dot(up.xyz).toVar(`thinX${tag}`);
      const off = atan(length(vec2(x, y)), w.dot(sun.xyz)).toVar(`thinOff${tag}`);
      const round = atan(y, x).div(2 * Math.PI).toVar(`thinRound${tag}`);
      const deep = clamp(log(max(dist.div(law.w), 1)).div(law.z), 0, 1).mul(law.y.sub(1)).add(0.5).div(law.y).toVar(`thinDeep${tag}`);
      // Smoothly from way to way, by the haze's own folded weights: straight between them a ray's edge would be a row of small steps.
      const p = fanPlace(LAW, off, law.x).toVar(`thinP${tag}`);
      const i = floor(p).toVar(`thinI${tag}`);
      const f = foldedCubic(p.sub(i), { float });
      const one = (k: Any): Any => vec4(fan.nodes.keep(texture3D(fan.picture, vec3(round, i.add(k).add(0.5).div(law.x), deep))).level(0)).rgb;
      got.assign(mix(one(f.a), one(f.b), f.share).mul(min(dist.div(law.w), 1)).div(store.x));
      If(off.greaterThan(FAN_WIDE).or(bad(got.x)).or(bad(got.y)).or(bad(got.z)), () => {
        got.assign(vec3(0));
      });
    });
    return got;
  };
}
