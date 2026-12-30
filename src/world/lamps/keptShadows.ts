// The shadows of the lamps that light a building's rooms, each window of their sheet kept until something in it moves.
//
// Once a frame at most, before the first pass that lights the lit building's rooms: the places in the sheet are given out (`lampSheet.ts`),
// everything that lets no light through is told off to the windows it stands in (`casters.ts`), the windows that would show something new are
// picked (`shadowTurns.ts`) and drawn in one round (`core/gpu/lampRound.ts`), and the rows a program reads are written. Nobody looks at what stands
// where for a lamp none of whose light falls on anything in the picture, and nothing is drawn where nothing in any window moved.
//
// A window is in the picture where its share of the lamp's light can meet the view: the lamp burns, its reach meets the view and a room that
// is shown, and the pyramid the window sees and the one the eye sees are not apart. It is asked with a margin, so a shadow that is about to
// come round the edge of the screen is there already.
//
// A frame makes nothing. Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no
// namespace, no constructor parameter properties.
import * as THREE from 'three';
import { Casters, type House } from './casters.ts';
import { FACES, LampSheet, PLACE } from './lampSheet.ts';
import { LAMP_TUNE } from './lampTune.ts';
import { ShadowTurns } from './shadowTurns.ts';

/** Metres a room's things may stand past its own box, and a lamp's light past the edge of the view. */
const ROOM_MARGIN_M = 1;
const VIEW_MARGIN_M = 0.5;

/** The building whose rooms are drawn, as this reads it. */
export interface LitRooms extends House {
  readonly inverse: THREE.Matrix4;
  readonly model: { readonly def: { readonly cells?: readonly { readonly bounds?: { readonly min: readonly number[]; readonly max: readonly number[] } }[] } };
}

/** What draws the windows (`core/gpu/lampRound.ts`, on WebGPU). */
export interface SheetRound {
  /** Every thing of `casters` drawn into those of its windows that `marked` holds, each of them wiped first. The windows something could not be drawn into yet are marked in `owed`. */
  draw(sheet: LampSheet, casters: Casters, marked: Int32Array, owed: Int32Array): void;
}

const at = new THREE.Vector3();
const reach = new THREE.Sphere();

export class KeptShadows {
  readonly sheet = new LampSheet();
  readonly casters = new Casters();
  turns = new ShadowTurns(0);
  /** The windows drawn this frame, and those of them that lack something: a bit a window, the first thirty-two and the rest. */
  readonly marked = new Int32Array(2);
  readonly owed = new Int32Array(2);
  /** A place whose light is in the picture, and a window of it that is. */
  private seen = new Uint8Array(0);
  private want = new Uint8Array(0);
  private version = -1;
  /** Whether a lit building's rooms have been drawn since the frame began. */
  private looked = false;
  /** Looks at what stands where, all told, for the console. */
  private looks = 0;

  /** The eye, the four ways the corners of the view go from it, and a window's ways as the sheet has them. */
  private readonly eye = new Float64Array(3);
  private readonly corner = new Float64Array(12);
  private readonly way = new Float64Array(10);
  private readonly tip = new Float64Array(15);

  /** A frame begins. Nobody is held on to once the rooms they stand in are not drawn; and as they are drawn again their lamps come into the picture, where nothing may be late. */
  begin(): void {
    if (!this.looked) {
      this.casters.release();
      for (let w = 0; w < this.turns.draw.length; w++) this.turns.unseen(w);
    }
    this.looked = false;
  }

  /**
   * The rooms of `house` are about to be drawn, over `scene` with the layers `mask`, from `camera` with the view `frustum`, `rooms` the ones it
   * shows (those at 1; null: all of them): what the lamps' windows show is looked over. True where a round has windows to draw.
   */
  look(scene: THREE.Object3D, mask: number, camera: THREE.Camera, frustum: THREE.Frustum, house: LitRooms, rooms: Uint8Array | null): boolean {
    const { sheet, casters, marked } = this;
    if (this.version !== sheet.version) this.renew();
    this.looked = true;
    this.eyes(camera);
    const step = sheet.step;
    for (let i = 0; i < 3; i++) step[i + 1] = this.eye[i];
    sheet.place();
    step[0] = 0;
    const { places, placeKey, placeFirst } = sheet;
    const { seen, want, turns } = this;
    let any = false;
    for (let p = 0; p < places; p++) {
      seen[p] = 0;
      const first = placeFirst[p];
      const windows = p < sheet.lamps ? FACES : 1;
      for (let w = first; w < first + windows; w++) want[w] = 0;
      if (placeKey[p] === '' || !this.shows(p, frustum, house, rooms)) continue;
      for (let w = first; w < first + windows; w++) if (this.meets(p, w, frustum)) want[w] = seen[p] = 1;
      if (seen[p] === 1) any = true;
    }
    if (any) {
      casters.begin(sheet, seen, mask);
      casters.house(house);
      casters.walk(scene);
      this.looks++;
    }
    for (let p = 0; p < places; p++) {
      const held = placeKey[p] !== '';
      const same = held && sheet.same(p);
      const first = placeFirst[p];
      const windows = p < sheet.lamps ? FACES : 1;
      for (let w = first; w < first + windows; w++) {
        if (!same) turns.forget(w);
        if (want[w] === 1) turns.ask(w, casters.sums);
        else turns.unseen(w);
      }
      // (Every window of it that is in the picture is drawn in this very frame. Told every frame, though it says nothing new where the lamp
      // stands as it did: what is done once in a while is never built, and makes a number of each it moves.)
      if (held) sheet.drawn(p);
    }
    turns.settle(Math.round(LAMP_TUNE.windows));
    sheet.write();
    marked[0] = 0;
    marked[1] = 0;
    for (let w = 0; w < turns.draw.length; w++) if (turns.draw[w] === 1) marked[w >> 5] |= 1 << (w & 31);
    return turns.drawnNow > 0;
  }

  /** The round over: what `look` marked is drawn. */
  draw(round: SheetRound): void {
    const { owed, turns } = this;
    owed[0] = 0;
    owed[1] = 0;
    round.draw(this.sheet, this.casters, this.marked, owed);
    for (let w = 0; w < turns.draw.length; w++) {
      if (turns.draw[w] !== 1) continue;
      if ((owed[w >> 5] & (1 << (w & 31))) !== 0) turns.forget(w);
      else turns.drawn(w);
    }
  }

  /** A sheet made anew: nothing drawn stands in it. */
  private renew(): void {
    const { sheet } = this;
    this.version = sheet.version;
    this.turns = new ShadowTurns(sheet.windows);
    this.seen = new Uint8Array(sheet.places);
    this.want = new Uint8Array(sheet.windows);
  }

  /** The eye and the ways the corners of what it sees go. */
  private eyes(camera: THREE.Camera): void {
    const m = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    const { eye, corner } = this;
    for (let i = 0; i < 3; i++) eye[i] = m[12 + i];
    for (let c = 0; c < 4; c++) {
      const x = ((c & 1 ? 1 : -1) + p[8]) / p[0];
      const y = ((c & 2 ? 1 : -1) + p[9]) / p[5];
      for (let i = 0; i < 3; i++) corner[c * 3 + i] = m[i] * x + m[4 + i] * y - m[8 + i];
    }
  }

  /** Whether what window `w` of place `p` sees and what the eye sees can meet. */
  private meets(p: number, w: number, frustum: THREE.Frustum): boolean {
    const { sheet, way, tip, eye, corner } = this;
    sheet.ways(p, w, way);
    const o = p * PLACE.size;
    const x = sheet.at[o];
    const y = sheet.at[o + 1];
    const z = sheet.at[o + 2];
    const far = sheet.at[o + PLACE.far];
    const wide = way[9];
    tip[0] = x;
    tip[1] = y;
    tip[2] = z;
    for (let c = 0; c < 4; c++) {
      const r = c & 1 ? wide : -wide;
      const u = c & 2 ? wide : -wide;
      tip[3 + c * 3] = x + far * (way[0] + r * way[3] + u * way[6]);
      tip[4 + c * 3] = y + far * (way[1] + r * way[4] + u * way[7]);
      tip[5 + c * 3] = z + far * (way[2] + r * way[5] + u * way[8]);
    }
    const planes = frustum.planes;
    for (let i = 0; i < planes.length; i++) {
      const n = planes[i].normal;
      let c = 0;
      while (c < 5 && n.x * tip[c * 3] + n.y * tip[c * 3 + 1] + n.z * tip[c * 3 + 2] + planes[i].constant < -VIEW_MARGIN_M) c++;
      if (c === 5) return false;
    }
    // The four sides of the window's pyramid: the eye and all it sees on the far side of one.
    for (let s = 0; s < 4; s++) {
      const k = s < 2 ? 3 : 6;
      const sign = s & 1 ? 1 : -1;
      const nx = way[0] * wide + sign * way[k];
      const ny = way[1] * wide + sign * way[k + 1];
      const nz = way[2] * wide + sign * way[k + 2];
      if (nx * (eye[0] - x) + ny * (eye[1] - y) + nz * (eye[2] - z) >= -VIEW_MARGIN_M * Math.sqrt(1 + wide * wide)) continue;
      let c = 0;
      while (c < 4 && nx * corner[c * 3] + ny * corner[c * 3 + 1] + nz * corner[c * 3 + 2] <= 0) c++;
      if (c === 4) return false;
    }
    return true;
  }

  /** Whether any of a place's light can fall on something in the picture: it burns, its reach meets the view, and a room that is shown. */
  private shows(p: number, frustum: THREE.Frustum, house: LitRooms, rooms: Uint8Array | null): boolean {
    const { sheet } = this;
    if (!sheet.burns(p)) return false;
    const o = p * PLACE.size;
    const far = sheet.at[o + PLACE.far];
    at.set(sheet.at[o], sheet.at[o + 1], sheet.at[o + 2]);
    reach.center.copy(at);
    reach.radius = far + VIEW_MARGIN_M;
    if (!frustum.intersectsSphere(reach)) return false;
    const cells = house.model.def.cells;
    if (rooms === null || !cells) return true;
    at.applyMatrix4(house.inverse);
    const most = far + ROOM_MARGIN_M;
    for (let c = 1; c < cells.length; c++) {
      if (c < rooms.length && rooms[c] !== 1) continue;
      const b = cells[c].bounds;
      if (!b) return true;
      const x = Math.max(b.min[0] - at.x, 0, at.x - b.max[0]);
      const y = Math.max(b.min[1] - at.y, 0, at.y - b.max[1]);
      const z = Math.max(b.min[2] - at.z, 0, at.z - b.max[2]);
      if (x * x + y * y + z * z <= most * most) return true;
    }
    return false;
  }

  /** For the console: the sheet and who holds it, windows drawn and kept all told and in the last frame, and what the last look met. */
  report(): Record<string, unknown> {
    const { turns, casters } = this;
    return { ...this.sheet.report(), drawn: turns.drawnAll, kept: turns.keptAll, now: turns.drawnNow, waiting: turns.waiting, looks: this.looks, met: casters.met, reached: casters.n };
  }
}
