// The shadow maps of the lamps that light a building's rooms, each kept until something in its light moves.
//
// On WebGPU three draws a casting lamp's map itself, inside the first pass that lights with it and only where the lamp's shadow asks for it
// (`needsUpdate`). So the rooms' pass is stood between two calls: `before` it, with the rooms and the people it is about to draw shown and
// nothing else, what stands in each lamp's light is told as a number (`lampThings.ts`) and the lamps whose maps are to be drawn are asked for
// (`shadowTurns.ts`); `after` it, which three did draw is written down. A lamp whose light falls on nothing in the picture is not asked for,
// and is drawn in the frame it comes into it.
//
// What it saves is a room standing still. Where somebody breathes, dances or plays in a lamp's light the map moves with them every frame and
// is drawn every frame, as it has to be; that much is learned from one of them, without looking over the room.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace, no constructor
// parameter properties.
import * as THREE from 'three';
import { LampThings, type CastingLamp } from './lampThings.ts';
import { LAMP_TUNE } from './lampTune.ts';
import { ShadowTurns } from './shadowTurns.ts';

/** Lamps of one building that may cast at once: more than the rooms' pool ever builds. */
const PLACES = 16;
/** Metres a room's things may stand past its own box, and a lamp's light past the edge of the view. */
const ROOM_MARGIN_M = 1;
const VIEW_MARGIN_M = 0.5;

/** The building whose rooms are drawn, as this reads it. */
export interface LitRooms {
  readonly inverse: THREE.Matrix4;
  readonly model: { readonly def: { readonly cells?: readonly { readonly bounds?: { readonly min: readonly number[]; readonly max: readonly number[] } }[] } };
}

const at = new THREE.Vector3();
const reach = new THREE.Sphere();

export class KeptShadows {
  readonly things = new LampThings(PLACES);
  readonly turns = new ShadowTurns(PLACES);
  private readonly lamps: (CastingLamp | null)[] = new Array<CastingLamp | null>(PLACES).fill(null);
  private readonly own = new Int32Array(PLACES * 2);
  private readonly shown = new Uint8Array(PLACES);
  private last = 0;
  /** Looks that had to walk the scene, all told, for the console. */
  private walks = 0;
  /** Whether a lit building's rooms have been drawn since the frame began. */
  private looked = false;

  /** A frame begins: a map something else has asked for (a slot just made) shows what that draws into it, not what was written down here. */
  begin(): void {
    // Nobody is held on to once the rooms they stand in are not drawn, and as they are drawn again their lamps come into the picture, where nothing may be late.
    if (!this.looked) {
      this.things.release();
      for (let i = 0; i < this.last; i++) this.turns.unseen(i);
    }
    this.looked = false;
    for (let i = 0; i < this.last; i++) if (this.lamps[i]!.shadow.needsUpdate) this.turns.forget(i);
  }

  /**
   * The rooms' pass of the building the first `count` of `lamps` light is about to be drawn, over `scene`, with the layers `mask`, `frustum`
   * its view and `seen` the rooms it shows (those at 1; null: all of them): the maps to be drawn again are asked for.
   */
  before(scene: THREE.Object3D, mask: number, frustum: THREE.Frustum, rooms: LitRooms, seen: Uint8Array | null, lamps: readonly CastingLamp[], count: number): void {
    const n = Math.min(count, PLACES);
    const { turns, things, own } = this;
    for (let i = n; i < this.last; i++) {
      turns.unseen(i);
      turns.forget(i);
      this.lamps[i] = null;
    }
    this.last = n;
    this.looked = true;
    things.take(mask, lamps, n);
    // The scene is walked only for a lamp in the picture in whose light nobody that was there is seen to move.
    let still = false;
    for (let i = 0; i < n; i++) {
      this.shown[i] = this.shows(lamps[i], frustum, rooms, seen) ? 1 : 0;
      if (this.shown[i] === 1 && !still) still = this.lamps[i] !== lamps[i] || !things.stirs(i);
    }
    if (still) {
      things.look(scene);
      this.walks++;
    }
    for (let i = 0; i < n; i++) {
      const light = lamps[i];
      if (this.lamps[i] !== light) {
        this.lamps[i] = light;
        turns.forget(i);
      }
      const itself = own[i * 2] !== things.own[i * 2] || own[i * 2 + 1] !== things.own[i * 2 + 1];
      own[i * 2] = things.own[i * 2];
      own[i * 2 + 1] = things.own[i * 2 + 1];
      if (this.shown[i] === 1) {
        if (still) turns.ask(i, things.sums, itself);
        else turns.askMoved(i, itself);
      } else {
        turns.unseen(i);
        if (itself) turns.forget(i);
      }
    }
    turns.settle(n, Math.max(0, Math.round(LAMP_TUNE.late)));
    for (let i = 0; i < n; i++) if (turns.draw[i] === 1) lamps[i].shadow.needsUpdate = true;
  }

  /** That pass is drawn: a map asked for and drawn (three has cleared its `needsUpdate`) holds what was asked for. */
  after(): void {
    for (let i = 0; i < this.last; i++) if (this.turns.draw[i] === 1 && !this.lamps[i]!.shadow.needsUpdate) this.turns.drawn(i);
  }

  /** Whether any of a lamp's light can fall on something in the picture: it burns, its reach meets the view, and a room that is shown. */
  private shows(light: CastingLamp, frustum: THREE.Frustum, rooms: LitRooms, seen: Uint8Array | null): boolean {
    if (!(light.intensity > 0)) return false;
    at.setFromMatrixPosition(light.matrixWorld);
    if (!(light.distance > 0)) return true;
    reach.center.copy(at);
    reach.radius = light.distance + VIEW_MARGIN_M;
    if (!frustum.intersectsSphere(reach)) return false;
    const cells = rooms.model.def.cells;
    if (seen === null || !cells) return true;
    at.applyMatrix4(rooms.inverse);
    const far = light.distance + ROOM_MARGIN_M;
    for (let c = 1; c < cells.length; c++) {
      if (c < seen.length && seen[c] !== 1) continue;
      const b = cells[c].bounds;
      if (!b) return true;
      const x = Math.max(b.min[0] - at.x, 0, at.x - b.max[0]);
      const y = Math.max(b.min[1] - at.y, 0, at.y - b.max[1]);
      const z = Math.max(b.min[2] - at.z, 0, at.z - b.max[2]);
      if (x * x + y * y + z * z <= far * far) return true;
    }
    return false;
  }

  /** For the console: maps drawn and maps kept all told, and what the last look met. */
  report(): { lamps: number; drawn: number; kept: number; walks: number; met: number; reached: number } {
    return { lamps: this.last, drawn: this.turns.drawnAll, kept: this.turns.keptAll, walks: this.walks, met: this.things.met, reached: this.things.reached };
  }
}
