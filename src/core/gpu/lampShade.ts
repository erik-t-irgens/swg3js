// How a room's lamps read their shadows off the one sheet (`src/world/lamps/lampSheet.ts`).
//
// The rooms' pool has its lights, made once and never added to. While the sheet has windows each of them has a node of this file as its `shadow.shadowNode`, three's own hook for a
// shadow of one's own: three multiplies the light by it and makes no map. Which windows a lamp's shadow stands in is a row of numbers, so a lamp that gains or loses its shadow
// moves numbers and builds nothing; with no windows the hook is empty and the rooms' programs are the ones without any of this.
//
// **One list, one picture.** The rows, the places the windows were drawn from and the spots' matrices are one list of fours in the group three writes once a render, and all lamps
// read one depth picture through one sampler: a wall in a lit room has one of each to spare. The picture is bound thing by thing, for three takes no picture into the shared group
// (it asks everything in it for a uniform's number), so a sheet made anew in play is handed to whatever holds the old one (`swapSheet`).
//
// **Every lamp in one loop.** The first lamp that asks has all of them worked out, the lamps all round and the spots alike, so a program holds the reading once however many lights it
// has: what a card's compiler takes for a program goes up with each copy. The functions are made inside each program that has them (`Reading`): three keeps the text of a function with
// a layout as the first program wrote it, and the list and the picture go by other names in the next.
//
// **The edge.** A shadow map says yes or no a texel. Each texel here weighs what a smooth hill as wide as the slider says, centred on the very spot, has over it: as the spot moves
// the weights move without a jump, so an edge has no steps, and as nothing in it is random it has no grain and nothing crawls. The card hands out four compared texels a fetch and
// the weights are worked out here, for the card's own mix of four has 256 steps, which show as bands in a wide edge. A hill of up to three texels lies within four by four of them,
// one of up to five within six by six.
//
// **Off its own face.** What casts is drawn by the faces seen from behind, so a wall that another room's lies in one plane with, or a leaf that casts with both its sides, stands in
// the picture where it stands itself, and a soft edge asks texels to every side of a spot. So a spot is read from a little off its face, on the side its lamp is on, by two measures:
// far enough off that no texel asked for lies past its own face at a slant, and in depth by less. With one measure alone either a wall shades itself or the light of the room next
// door comes under it: at its foot the floor of that room lies in one plane with this one's, and the texels past the wall pass.
//
// Nothing here is loaded on the WebGL path; the pool is handed the nodes through the runtime (`GpuRuntime.lampShades`).
import * as THREE from 'three';
import { Node } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { rebindTextures } from './swapTexture.ts';
import { ACROSS, LAMP_ROWS, SPOT_ROW, SPOT_ROWS, type LampSheetRead } from '../../world/lamps/lampSheet.ts';
import { LAMP_TUNE } from '../../world/lamps/lampTune.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, abs, buffer, cameraViewMatrix, clamp, dot, faceDirection, float, floor, int, mat4, max, mix, nodeObject, normalViewGeometry, positionView, renderGroup, select, sign, step, texture, uniform, vec2, vec3, vec4 } = TSL as Any;

/**
 * How far off its own face a spot is read: metres (two rooms' walls lie in one plane only so nearly), a share of a texel, and shares of the edge's width, one for the way it is looked
 * up and one for its depth.
 */
const OFF_M = 0.008;
const OFF_TEXEL = 0.25;
const OFF_WAY = 0.5;
const OFF_DEPTH = 0.25;

/** Where each part of the list begins: the rows, the eyes, the spots' matrices, how it is read, and how wide each spot's window opens. */
const EYE_AT = LAMP_ROWS;
const SPOT_AT = LAMP_ROWS * 2;
const HOW_AT = SPOT_AT + SPOT_ROWS * 4;
const OPEN_AT = HOW_AT + 2;
const list = new Float32Array((OPEN_AT + 1) * 4);
/** The rows a program reads: the pool's plain lights and its spots. */
const READ = SPOT_ROW + SPOT_ROWS;

let sheet: LampSheetRead | null = null;

/** The row every eye on the list is told from: the first with a window. A place measured from the world's middle is half a millimetre off on the card at the far end of a world. */
function homeRow(s: LampSheetRead): number {
  for (let r = 0; r < READ; r++) if (s.row[r * 4] > -0.5) return r;
  return 0;
}

/** The list written from the sheet as it was drawn this frame, and its picture taken where it was made anew at another size: once a render, by three. */
function write(): void {
  const s = sheet;
  if (s === null || s.texture === null) return;
  if (SHEET.value !== s.texture) SHEET.value = s.texture;
  list.set(s.row, 0);
  const home = homeRow(s) * 4;
  for (let r = 0; r < LAMP_ROWS; r++) {
    const e = r * 4;
    const to = EYE_AT * 4 + e;
    const has = s.row[e] > -0.5;
    for (let k = 0; k < 3; k++) list[to + k] = has ? s.eye[e + k] - s.eye[home + k] : 0;
    list[to + 3] = s.eye[e + 3];
  }
  // A spot's matrix taken from the place its window was drawn from, not from the world's middle: a card's numbers hold half a millimetre at the far end of a world.
  for (let k = 0; k < SPOT_ROWS; k++) {
    const m = k * 16;
    const to = SPOT_AT * 4 + m;
    const e = (SPOT_ROW + k) * 4;
    for (let c = 0; c < 4; c++) {
      list[to + c] = s.spot[m + c];
      list[to + 4 + c] = s.spot[m + 4 + c];
      list[to + 8 + c] = s.spot[m + 8 + c];
      list[to + 12 + c] = s.spot[m + c] * s.eye[e] + s.spot[m + 4 + c] * s.eye[e + 1] + s.spot[m + 8 + c] * s.eye[e + 2] + s.spot[m + 12 + c];
    }
    list[OPEN_AT * 4 + k] = s.open[k];
  }
  const h = HOW_AT * 4;
  list[h] = LAMP_TUNE.dark;
  list[h + 1] = LAMP_TUNE.soft;
  list[h + 2] = LAMP_TUNE.soft <= 3 ? 2 : 3;
  list[h + 3] = s.side;
  list[h + 4] = (s.side - 2 * s.edge) / s.side;
  list[h + 5] = 1 / (ACROSS * s.side);
  list[h + 6] = 1 / (s.lines * s.side);
  // The rows up to the last that has a window: none past it is looked at.
  let rows = 0;
  for (let r = 0; r < READ; r++) if (s.row[r * 4] > -0.5) rows = r + 1;
  list[h + 7] = rows;
}

const LIST: Any = buffer(list, 'vec4', list.length / 4)
  .setGroup(renderGroup)
  .onRenderUpdate(() => {
    write();
  });
/** The camera from that same place, the difference taken in full before the card has it. */
const CAMERA: Any = uniform(new THREE.Vector3())
  .setGroup(renderGroup)
  .setName('swgLampCamera')
  .onRenderUpdate((frame: Any, self: Any) => {
    if (sheet === null) return;
    const home = homeRow(sheet) * 4;
    const c = frame.camera.matrixWorld.elements;
    self.value.set(c[12] - sheet.eye[home], c[13] - sheet.eye[home + 1], c[14] - sheet.eye[home + 2]);
  });
const four = (i: Any): Any => vec4(LIST.element(i));
const HOW = (): Any => four(int(HOW_AT));
const MORE = (): Any => four(int(HOW_AT + 1));

const SHEET: Any = texture(new THREE.DepthTexture(1, 1));

/** The smooth step from nought at half a width before to one at half a width past. */
const hill = (t: Any): Any => {
  const k = clamp(t.add(0.5), 0, 1).toVar();
  return k.mul(k).mul(float(3).sub(k.mul(2)));
};

/** Four texels of the sheet asked in one go whether they stand nearer the lamp than `depth`, about the corner `x`, `y`, and what each counts: `wx` and `wy` hold the weights of the two across and the two down. */
const fourOf = (x: Any, y: Any, depth: Any, wx: Any, wy: Any, more: Any): Any =>
  // (The card's order: lower left, lower right, upper right, upper left, rows counted downward.)
  dot(SHEET.sample(vec2(x.mul(more.y), y.mul(more.z))).gather(0).compare(depth), vec4(wx.x.mul(wy.y), wx.y.mul(wy.y), wx.y.mul(wy.x), wx.x.mul(wy.x)));

/** How much of the light passes at a spot of the sheet (in texels), for a surface whose depth there is `depth`: nought to one. */
const edge = (): Any => Fn(([at, depth]: Any[]) => {
  const how = HOW().toVar('swgLampHow');
  const more = MORE().toVar('swgLampMore');
  const w = how.y;
  const first = floor(at.add(0.5)).sub(how.z).toVar('swgLampFirst');
  const lit = float(0).toVar('swgLampLit');
  If(how.z.lessThan(2.5), () => {
    // Up to three texels wide the hill has not begun at the first line of the four by four and is over at the last: three places to ask each way, and four fetches.
    const hx = hill(vec3(1, 2, 3).add(first.x).sub(at.x).div(w)).toVar('swgLampHx');
    const hy = hill(vec3(1, 2, 3).add(first.y).sub(at.y).div(w)).toVar('swgLampHy');
    const wx = [vec2(hx.x, hx.y.sub(hx.x)), vec2(hx.z.sub(hx.y), float(1).sub(hx.z))];
    const wy = [vec2(hy.x, hy.y.sub(hy.x)), vec2(hy.z.sub(hy.y), float(1).sub(hy.z))];
    let sum: Any = null;
    for (const j of [0, 1]) for (const i of [0, 1]) {
      const one = fourOf(first.x.add(1 + 2 * i), first.y.add(1 + 2 * j), depth, wx[i], wy[j], more);
      sum = sum === null ? one : sum.add(one);
    }
    lit.assign(sum);
  }).Else(() => {
    Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'ly' }, ({ ly }: Any) => {
      const y = first.y.add(float(ly).mul(2)).toVar('swgLampY');
      const hy = hill(vec3(0, 1, 2).add(y).sub(at.y).div(w)).toVar('swgLampYs');
      Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'lx' }, ({ lx }: Any) => {
        const x = first.x.add(float(lx).mul(2)).toVar('swgLampX');
        const hx = hill(vec3(0, 1, 2).add(x).sub(at.x).div(w)).toVar('swgLampXs');
        lit.addAssign(fourOf(x.add(1), y.add(1), depth, vec2(hx.y.sub(hx.x), hx.z.sub(hx.y)), vec2(hy.y.sub(hy.x), hy.z.sub(hy.y)), more));
      });
    });
  });
  return lit;
}).setLayout({
  name: 'swgLampEdge',
  type: 'float',
  inputs: [
    { name: 'at', type: 'vec2' },
    { name: 'depth', type: 'float' },
  ],
});

/**
 * What passes of every lamp at a spot `seen` metres from the camera (the world's own axes) on a surface that faces `face`: a column for rows 0 to 3, one for 4 to 7, one for the
 * spots. One where a lamp has no shadow or does not reach; dark where a solid thing's surface faces away from the shadow's eye, for it stands in its own shadow, and nothing need
 * be read to say so.
 */
const everyLamp = (edgeFn: Any): Any => Fn(([seen, face, both]: Any[]) => {
  const columns = [0, 4, 8].map((first) => ({ first, out: vec4(1).toVar(`swgLampOut${first}`) }));
  const how = HOW().toVar('swgLampBy');
  const more = MORE().toVar('swgLampBig');
  Loop({ start: int(0), end: int(more.w), type: 'int', condition: '<', name: 'lamp' }, ({ lamp }: Any) => {
    const row = four(lamp).toVar('swgLampRow');
    If(row.x.greaterThan(-0.5).and(row.y.greaterThan(0)), () => {
      const eye = four(lamp.add(EYE_AT)).toVar('swgLampEye');
      const d = seen.add(CAMERA.sub(eye.xyz)).toVar('swgLampD');
      const d2 = dot(d, d).toVar('swgLampD2');
      const facing = dot(face, d).toVar('swgLampFacing');
      // (Past what its windows see there is no light of it either.)
      If(d2.lessThan(eye.w.mul(eye.w)), () => {
        // Where in the sheet, in texels, and how deep; below nought where there is nothing to read. (A light comes through a leaf, so one that faces away from its lamp has a shadow to
        // read all the same.)
        const at = vec2(0).toVar('swgLampAt');
        const depth = float(-1).toVar('swgLampDepth');
        If(facing.lessThan(0).or(both.greaterThan(0.5)), () => {
          // The face's way, on the side the lamp is on.
          const up = face.mul(select(facing.lessThan(0), float(1), float(-1))).toVar('swgLampUp');
          // Metres a texel is, where the spot lies `z` along the way its window looks and the window opens so far to each side at a metre.
          const texel = (z: Any, open: Any): Any => z.mul(open).mul(2).div(how.w).toVar();
          const off = (t: Any): Any => up.mul(t.mul(how.y.mul(OFF_WAY).add(OFF_TEXEL)).add(OFF_M));
          // The depth of a spot that lies `z` along the way its window looks once it stands off by the first measure, put back to where it lies by the second; `along` is how much of
          // the face's way goes along the window's.
          const deep = (z: Any, t: Any, along: Any): Any => row.z.add(row.w.div(max(z.sub(t.mul(how.y).mul(OFF_WAY - OFF_DEPTH).mul(along)), 1e-3)));
          If(lamp.lessThan(int(SPOT_ROW)), () => {
            const t = texel(max(max(abs(d.x), abs(d.y)), abs(d.z)), float(1).div(more.x));
            d.addAssign(off(t));
            // Which of the six windows, and where in it: the one whose way is the longest of the three, `on` one for it and nought for the two others, and `s` which end of it.
            const a = abs(d).toVar('swgLampA');
            const z = max(max(a.x, a.y), a.z).toVar('swgLampZ');
            const onX = step(z, a.x).toVar('swgLampOnX');
            const onY = step(z, a.y).mul(float(1).sub(onX)).toVar('swgLampOnY');
            const onZ = float(1).sub(onX).sub(onY).toVar('swgLampOnZ');
            const s = sign(d.x.mul(onX).add(d.y.mul(onY)).add(d.z.mul(onZ))).toVar('swgLampS');
            const u = s.mul(d.z.mul(onX).sub(d.x.mul(onZ))).sub(d.x.mul(onY));
            const v = d.y.mul(float(1).sub(onY)).sub(s.mul(d.z).mul(onY));
            const window = row.x.add(onY.mul(2)).add(onZ.mul(4)).add(float(0.5).sub(s.mul(0.5))).toVar('swgLampWindow');
            const line = floor(window.div(ACROSS)).toVar('swgLampLine');
            at.assign(vec2(
              u.div(z).mul(0.5).mul(more.x).add(0.5).add(window.sub(line.mul(ACROSS))).mul(how.w),
              float(0.5).sub(v.div(z).mul(0.5).mul(more.x)).add(line).mul(how.w),
            ));
            depth.assign(deep(z, t, s.mul(up.x.mul(onX).add(up.y.mul(onY)).add(up.z.mul(onZ)))));
          }).Else(() => {
            // A spot: one window, by its own matrix, whose last row is the way it looks.
            const k = lamp.sub(int(SPOT_ROW)).toVar('swgSpotK');
            const m = k.mul(4).add(SPOT_AT).toVar('swgSpotM');
            const way = vec3(four(m).w, four(m.add(1)).w, four(m.add(2)).w).toVar('swgSpotWay');
            const t = texel(max(dot(way, d), 0), four(int(OPEN_AT)).element(k));
            const p = d.add(off(t)).toVar('swgSpotP');
            const q = four(m).mul(p.x).add(four(m.add(1)).mul(p.y)).add(four(m.add(2)).mul(p.z)).add(four(m.add(3))).toVar('swgSpotQ');
            If(q.w.greaterThan(0), () => {
              at.assign(vec2(q.x.div(q.w).div(more.y), q.y.div(q.w).div(more.z)));
              depth.assign(deep(q.w, t, dot(way, up)));
            });
          });
        });
        const passes = float(0).toVar('swgLampLets');
        If(depth.greaterThan(-0.5), () => {
          passes.assign(edgeFn(at, depth));
        });
        // The lamp's place among the twelve by a mask: written to by a running number, a vector has some of the cards' compilers unroll the whole loop.
        const lets = float(1).sub(how.x.mul(row.y).mul(float(1).sub(passes))).toVar('swgLampOne');
        for (const { first, out } of columns) out.assign(mix(out, vec4(lets), max(float(1).sub(abs(vec4(first, first + 1, first + 2, first + 3).sub(float(lamp)))), 0)));
      });
    });
  });
  return mat4(columns[0].out, columns[1].out, columns[2].out, vec4(1));
}).setLayout({
  name: 'swgLampEvery',
  type: 'mat4',
  inputs: [
    { name: 'seen', type: 'vec3' },
    { name: 'face', type: 'vec3' },
    { name: 'both', type: 'float' },
  ],
});

/** What one program has of all this: every lamp's shadow, worked out at the first lamp that asks. */
class Reading {
  private readonly every: Any;

  constructor(builder: Any) {
    // What the lights are worked out from already, so no program carries a varying more: the place as the camera sees it, turned to the world's axes, and the face's own way.
    const seen = vec4(positionView, 0).mul(cameraViewMatrix).xyz;
    const face = normalViewGeometry.mul(faceDirection).transformNormalByInverseViewMatrix(cameraViewMatrix);
    // A word of the program, which three keys on the sides a material has drawn.
    const both = float(builder.material?.side === THREE.DoubleSide ? 1 : 0);
    this.every = everyLamp(edge())(seen, face, both).toVar('swgLampPasses');
  }

  /** What passes of the light of row `row`. */
  row(row: number): Any {
    return this.every.element(int(row >> 2))['xyzw'[row & 3]];
  }
}

const readings = new WeakMap<object, Reading>();

/** What a light of the pool is multiplied by, worked out anew in every program that has it. */
class LampPasses extends (Node as Any) {
  private readonly row: number;

  static get type(): string {
    return 'SwgLampPasses';
  }

  constructor(row: number) {
    super('float');
    this.row = row;
  }

  setup(builder: Any): Any {
    let r = readings.get(builder);
    if (!r) readings.set(builder, (r = new Reading(builder)));
    return r.row(this.row);
  }
}

const NODES: Any[] = Array.from({ length: READ }, (_, i) => nodeObject(new (LampPasses as Any)(i)));

/**
 * The sheet's picture made again in play, by `make`, at another size or for another number of lamps: the programs are the same, so nothing builds them again, and three looks again
 * at none it finds unchanged. Whatever holds the old picture, in view or out of it, is handed the new one here (`rebindTextures`). `fit` gives the new one its target: three makes a
 * picture that is drawn into with its target, and would make it a second time at the first draw if the target came later.
 */
export function swapSheet(renderer: Any, old: THREE.DepthTexture, make: () => THREE.DepthTexture, fit: () => void): void {
  rebindTextures(renderer, [old], () => {
    SHEET.value = make();
    fit();
    return [SHEET.value];
  });
}

/** The runtime's half: which sheet the lamps read, and what a light of the pool is multiplied by. */
export const LAMP_SHADES = {
  /** The sheet read from here on, the world's portal renderer's. */
  read(s: LampSheetRead | null): void {
    sheet = s;
  },
  /** What light `row` of the pool is multiplied by: rows 0 to 7 the round lamps', 8 to 11 the spots'. Asked once the sheet has its picture, for a program is built for the kind of picture it finds. */
  node(row: number): unknown {
    write();
    return NODES[row];
  },
  /** The numbers as they are read (a test's view of them). */
  list: list as Readonly<Float32Array>,
};
