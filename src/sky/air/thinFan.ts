// The thin rays' fan on the card (a trial, `thinRays.ts`): 512 lines round the sun, 128 ways along each, and for each way the light it has
// gathered too little or too much of in the haze's near cells, at 24 distances. A workgroup of 64 threads does a line. Each thread first takes
// one of 64 stretches of ground aside of the sun, looks at the maps once a dot of theirs over it, and counts for every way of the line how much
// of the stretch the sun gets through to. Then each takes a way or two and walks out along it over the stretches, adding up what they say less
// what the cells said, times the light the air there sends (`airTables.ts`' `nearSum` writes both down). `thinPass.ts` lays the answer on.
//
// Every place in reach is looked at and none is picked by chance, so there is no grain in the answer; the lines stand round the sun and not on
// the screen, so turning the head moves none of them.
//
// The count takes 16,384 bytes of a workgroup's memory, all that WebGPU gives every device without asking: 64 stretches by 128 ways, two to a
// word of 32 bits. Each thread writes in its own stretch alone, so nothing has to be taken in turns.
import * as THREE from 'three';
import { Storage3DTexture, type StorageArrayTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { NEAR_FROM_M, NEAR_RAYS } from './nearRays.ts';
import { foldedCubic } from './hazeRead.ts';
import { FAN, FAN_FADE, FAN_PAST, FAN_WIDE, THIN_RAYS } from './thinRays.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Break, Fn, If, Loop, atan, ceil, clamp, cos, dot, exp, float, floor, int, ivec2, ivec3, localId, max, min, mix, renderGroup, round, select, sin, smoothstep, sqrt, storageTexture3D, texture, textureLoad, textureSize, uint, uniform, vec2, vec3, vec4, workgroupArray, workgroupBarrier, workgroupId } = TSL as Any;

const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);

/** What the fan is worked over, all of it the near cells' own. */
export interface FanOver {
  /** The sun's three maps, finest first, and each one's sampling matrix from a place off the camera. */
  maps: Any[];
  matrices: Any[];
  reversed: boolean;
  /** The camera's turn, and the tangents of half its view across and up. */
  turn: Any;
  tan: Any;
  /**
   * What each near slice would send with all of the sun, for each km of way, dimmed on its way to the eye (rgb), and how much of the sun the
   * cells let to it (a). A page a slice, since only whole slices are read: a page is read for half of what a place in a volume costs.
   */
  sent: StorageArrayTexture;
  cols: Any;
  rows: Any;
  slices: number;
  /** Over nought where the screen reads the cells smoothly. */
  smooth: Any;
  /** Metres to the maps' end, and how much their word counts `way` metres off (`airTables.ts`' `mapsKeep`). */
  end: Any;
  keep: (way: Any) => Any;
}

/** The fan: its picture, made once and kept, and where it stands this frame, written in place. */
export class ThinFan {
  readonly picture: Storage3DTexture;
  /** The way to the sun as the nearest map was drawn for it; 1 while the fan is worked this frame. */
  readonly sun = new THREE.Vector4(0.1, 0.9, 0.1, 0.5);
  /** Square to it, where the first line lies, and one dot of the nearest map in metres. */
  readonly up = new THREE.Vector4(0.9, 0.1, 0.1, 0.5);
  /** Square to both. */
  readonly aside = new THREE.Vector4(0.1, 0.1, 0.9, 0.5);
  /** How many lines wide a look is spread, how much of the difference is laid on, the logarithm of the last distance kept over the first, and the first. */
  readonly law = new THREE.Vector4(1.5, 1.5, 4.5, 2.5);
  /** One dot of each map in metres. */
  readonly dots = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** What the haze's light is stored times (`airTables.ts`' `uStore`), kept by reference. */
  readonly store: THREE.Vector2;

  constructor(store: THREE.Vector2) {
    this.store = store;
    const t = new Storage3DTexture(FAN.lines, FAN.angles, FAN.depths);
    t.type = THREE.HalfFloatType;
    t.format = THREE.RGBAFormat;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    // The last line lies beside the first.
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = (t as Any).wrapR = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.name = 'air-thin-fan';
    this.picture = t;
  }

  /** The fan laid for this frame, or stood down. `lights` are the sun's maps' own, as each was last drawn. Makes nothing. */
  tell(on: boolean, lights: readonly { position: THREE.Vector3; target: { position: THREE.Vector3 }; shadow: Any }[], end: number): void {
    const s = this.sun;
    s.w = on ? 1 : 0;
    if (!on) return;
    const a = lights[0].position;
    const b = lights[0].target.position;
    let x = a.x - b.x;
    let y = a.y - b.y;
    let z = a.z - b.z;
    let n = Math.sqrt(x * x + y * y + z * z);
    s.x = x / n;
    s.y = y / n;
    s.z = z / n;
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
    const d = this.dots;
    for (let i = 0; i < 3; i++) {
      const shadow = lights[i].shadow;
      const m = shadow.matrix.elements as number[];
      const dotM = 1 / (Math.sqrt(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]) * shadow.mapSize.width);
      if (i === 0) d.x = dotM;
      else if (i === 1) d.y = dotM;
      else d.z = dotM;
    }
    u.w = d.x;
    const w = this.law;
    w.x = THIN_RAYS.soft > 1 ? THIN_RAYS.soft : 1;
    w.y = THIN_RAYS.strength;
    // (By the slices the near cells are laid with: `fanDepth`.)
    w.z = (Math.log(end / NEAR_FROM_M) * (FAN.depths - 1)) / (NEAR_RAYS.slices - 1);
    w.w = end * Math.exp(-w.z);
  }
}

const { lines: LINES, angles: ANGLES, spans: SPANS, depths: DEPTHS } = FAN;
const TURN = (2 * Math.PI) / LINES;
/** A word of the count holds two ways, and a stretch's words stand together. */
const WORDS = ANGLES / 2;
/** Past every map nothing stands in the way, and where a map holds nothing. */
const NOTHING = -1e6;

/** The fan's one compute, a line to a workgroup. */
export function fanCompute(fan: ThinFan, over: FanOver): Any {
  const sun = live(fan.sun);
  const up = live(fan.up);
  const aside = live(fan.aside);
  const law = live(fan.law);
  const dots = live(fan.dots);
  const { maps, matrices, reversed, turn, tan, sent, cols, rows, slices, smooth, end, keep } = over;
  const angleOf = (j: Any): Any => {
    const f = j.add(0.5).div(ANGLES);
    return f.mul(f).mul(FAN_WIDE);
  };
  const placeOf = (a: Any): Any => sqrt(max(a, 0).div(FAN_WIDE)).mul(ANGLES).sub(0.5);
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
    const sides = maps.map((m, i) => float(vec2(textureSize(textureLoad(m), 0)).x).toVar(`fanSide${i}`));
    /** How many metres toward the sun the highest thing over `o` stands, metres off the camera: the finest map that holds the place is asked, by one dot. */
    const highest = (o: Any): Any => {
      const said = float(NOTHING).toVar();
      const open = int(1).toVar();
      for (let i = 0; i < 3; i++) {
        If(open.equal(1), () => {
          const q = matrices[i].mul(vec4(o, 1)).xyz.toVar();
          const c = vec2(q.x, float(1).sub(q.y)).toVar();
          If(c.x.greaterThan(0.004).and(c.x.lessThan(0.996)).and(c.y.greaterThan(0.004)).and(c.y.lessThan(0.996)), () => {
            const texel = float(textureLoad(maps[i], ivec2(floor(c.mul(sides[i]))))).toVar();
            said.assign(select(reversed ? texel.lessThanEqual(0) : texel.greaterThanEqual(1), float(NOTHING), texel.sub(q.z).div(climb[i])));
            open.assign(0);
          });
        });
      }
      return said;
    };

    // Which of the line's ways are on the screen: each side of the view cuts a half turn out of the line's own. The view is taken a little
    // wide, so that the lines and the ways next to those seen are worked with them.
    const right = turn.mul(vec4(1, 0, 0, 0)).xyz.toVar('fanRight');
    const top = turn.mul(vec4(0, 1, 0, 0)).xyz.toVar('fanTop');
    const ahead = turn.mul(vec4(0, 0, -1, 0)).xyz.toVar('fanAhead');
    const lo = float(0).toVar('fanLo');
    const hi = float(FAN_WIDE).toVar('fanHi');
    const side = (across: Any, wide: Any, sign: number): void => {
      const face = ahead.mul(wide.mul(1.06)).add(across.mul(sign)).toVar();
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
    const last = int(min(ceil(placeOf(hi)).add(3), ANGLES - 1)).toVar('fanLast');
    If(lo.greaterThan(hi), () => {
      last.assign(-1);
    });
    const spans = float(SPANS);
    const spanLaw = exp(max(end.mul(FAN_PAST).div(up.w), 2).log().div(spans)).toVar('fanSpanLaw');

    // ---- the count: this thread's stretch
    const from = select(me.equal(0), float(0), up.w.mul(spanLaw.pow(float(me)))).toVar('fanFrom');
    const to = up.w.mul(spanLaw.pow(float(me).add(1))).toVar('fanTo');
    If(last.greaterThanEqual(first).and(from.lessThan(end.mul(sin(min(angleOf(float(last)), Math.PI / 2))))), () => {
      const mid = from.add(to).mul(0.5).toVar('fanMid');
      const one = select(mid.lessThan(dots.x.mul(sides[0]).mul(0.5)), dots.x, select(mid.lessThan(dots.y.mul(sides[1]).mul(0.5)), dots.y, dots.z)).toVar('fanDot');
      const nAlong = int(clamp(ceil(to.sub(from).div(one)), FAN.along[0], FAN.along[1])).toVar('fanAlong');
      const nAcross = int(clamp(ceil(mid.mul(TURN).mul(law.x).div(one)), 1, ceil(law.x).mul(2))).toVar('fanAcross');
      const unit = floor(float(65535).div(float(nAlong.mul(nAcross)))).toVar('fanUnit');
      const base = me.mul(WORDS).toVar('fanBase');
      const lay = (j: Any, much: Any): void => {
        const at = base.add(j.shiftRight(1));
        table.element(at).assign(table.element(at).add(much.shiftLeft(uint(j.bitAnd(1)).mul(16))));
      };
      Loop({ start: int(0), end: nAcross, type: 'int', condition: '<', name: 'fanC' }, ({ fanC }: Any) => {
        const slant = along(float(line).add(0.5).add(float(fanC).add(0.5).div(float(nAcross)).sub(0.5).mul(law.x))).toVar();
        Loop({ start: int(0), end: nAlong, type: 'int', condition: '<', name: 'fanK' }, ({ fanK }: Any) => {
          const s = mix(from, to, float(fanK).add(0.5).div(float(nAlong))).toVar();
          // The ways nearer the sun than this one pass over whatever stands there and are lit.
          const star = placeOf(atan(s, highest(slant.mul(s))));
          const f = clamp(star.sub(0.5), float(first).sub(1), float(last)).toVar();
          const q = int(floor(f)).toVar();
          const more = uint(round(f.sub(floor(f)).mul(unit))).toVar();
          If(q.greaterThanEqual(first), () => {
            lay(q, uint(unit).sub(more));
          });
          If(q.lessThan(last), () => {
            lay(q.add(1), more);
          });
        });
      });
      // What lights a way lights every one nearer the sun, so each takes the count of all wider ones to its own. Looks that do not go evenly
      // into the most a half word holds are brought to it, so that open ground comes out wholly lit.
      const sum = uint(0).toVar('fanSum');
      const even = float(65535).div(unit.mul(float(nAlong.mul(nAcross)))).toVar('fanEven');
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

    // ---- the sum: this thread's ways
    const over0 = highest(vec3(0)).toVar('fanOver0');
    Loop({ start: first.add(me), end: last, type: 'int', condition: '<=', update: SPANS, name: 'fanJ' }, ({ fanJ }: Any) => {
      const a = angleOf(float(fanJ)).toVar('fanA');
      const sa = sin(a).toVar('fanSa');
      const ca = cos(a).toVar('fanCa');
      const d = sun.xyz.mul(ca).add(way.mul(sa)).toVar('fanD');
      const share = (g: Any): Any => float(table.element(g.mul(WORDS).add(fanJ.shiftRight(1))).shiftRight(uint(fanJ.bitAnd(1)).mul(16)).bitAnd(0xffff)).div(65535);
      // Where the way is on the screen, and the cells round it read as the screen reads them.
      const z = max(dot(d, ahead), 1e-3);
      const at = vec2(dot(d, right).div(z.mul(tan.x)), dot(d, top).div(z.mul(tan.y))).mul(0.5).add(0.5).toVar('fanAt');
      const p = at.mul(vec2(cols, rows)).sub(0.5).toVar('fanP');
      const i = floor(p).toVar('fanI');
      const fx = foldedCubic(p.x.sub(i.x), { float });
      const fy = foldedCubic(p.y.sub(i.y), { float });
      const is = smooth.greaterThan(0.5);
      const x0 = select(is, i.x.add(fx.a).add(0.5).div(cols), at.x).toVar('fanX0');
      const x1 = select(is, i.x.add(fx.b).add(0.5).div(cols), at.x).toVar('fanX1');
      const y0 = select(is, i.y.add(fy.a).add(0.5).div(rows), at.y).toVar('fanY0');
      const y1 = select(is, i.y.add(fy.b).add(0.5).div(rows), at.y).toVar('fanY1');
      const cellAt = (n: Any): Any => {
        const one = (x: Any, y: Any): Any => vec4(texture(sent, vec2(x, y)).depth(int(n)).level(0));
        return mix(mix(one(x0, y0), one(x1, y0), fx.share), mix(one(x0, y1), one(x1, y1), fx.share), fy.share);
      };
      // The first stretch is one dot wide and all under one thing, so a way inside it is lit from where it passes that by, not by a share.
      const clear = select(over0.greaterThan(0), over0.div(max(ca, 0.01)), 0).toVar('fanClear');
      const out = float(1).sub(smoothstep(FAN_FADE, FAN_WIDE, a)).div(1000).toVar('fanOut');
      const got = vec3(0).toVar('fanGot');
      const was = float(0).toVar('fanWas');
      const g = int(0).toVar('fanG');
      const n = int(0).toVar('fanN');
      const lit = share(int(0)).toVar('fanLit');
      const cell = cellAt(int(0)).toVar('fanCell');
      const spanEnd = up.w.mul(spanLaw).div(sa).toVar('fanSpanEnd');
      const cellEnd = float(NEAR_FROM_M).toVar('fanCellEnd');
      const cellLaw = exp(end.div(NEAR_FROM_M).log().div(slices - 1)).toVar('fanCellLaw');
      // From end to end of whichever stops next, a stretch or a slice of the cells, whose ends are the distances kept.
      Loop({ start: int(0), end: int(SPANS + slices), type: 'int', condition: '<', name: 'fanS' }, () => {
        const now = min(spanEnd, cellEnd).toVar();
        const long = now.sub(was).toVar();
        const bright = select(g.equal(0), max(now.sub(clear), 0).sub(max(was.sub(clear), 0)), lit.mul(long));
        got.addAssign(cell.rgb.mul(mix(long, bright, keep(now.add(was).mul(0.5))).sub(cell.a.mul(long))));
        If(now.greaterThanEqual(cellEnd), () => {
          If(n.greaterThanEqual(slices - DEPTHS), () => {
            const kept = storageTexture3D(fan.picture, ivec3(line, fanJ, n.sub(slices - DEPTHS)), vec4(got.mul(out), 1));
            kept.toWriteOnly();
            kept.toStack();
          });
          n.addAssign(1);
          If(n.greaterThanEqual(slices), () => {
            Break();
          });
          cell.assign(cellAt(n));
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
  })().compute(LINES * SPANS, [SPANS]);
}
