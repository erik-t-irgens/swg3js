// What holds each lamp of the houses walked through (`lampHold.ts`'s rule), worked out over the very shapes a house is drawn with and kept: a house of a kind stands many times over
// and its lamps hang the same in each.
//
// The first lamp asked for of a house sends all of them to a worker, those asked for first, with the pieces of its rooms copied out: a millisecond or a few of the page's time, once
// a kind of house. A record is handed out at once and says when it is ready.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace, no constructor parameter properties.
import * as THREE from 'three';
import { pointLightRange } from '../roomLights.ts';
import { answersOf, HOLD_NEARS, type Hold, type HoldAnswer, type HoldAsk, type HoldLamp, type HoldShape } from './lampHold.ts';

/** A house as it is drawn: each piece's shape, its material and the room it is of (0 and less: none), and its rooms' own lamps. */
export interface HeldIn {
  primitives: readonly { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; cell: number }[];
  def: { cells?: readonly { index: number; lights?: readonly { type: number; position: readonly number[]; attenuation: readonly number[] }[] }[] };
}

/** Whether a piece of this material throws a lamp's shadow (`casters.ts`' `lampSolid`, handed in). */
export type Casts = (m: THREE.Material | THREE.Material[]) => boolean;

/** What holds a lamp, handed out before it is known: whoever has it looks whether it is ready. */
export interface Held extends Hold {
  ready: boolean;
}

/** A house's lamps on their way. */
interface Asked {
  lamps: HoldLamp[];
  held: Held[];
}

export class LampHolds {
  /** Kept by the house's kind, then by the lamp's place in it. */
  private readonly kept = new WeakMap<HeldIn, Map<string, Held>>();
  private readonly casts: Casts;
  /** Asked for since the page's last turn, by house, and what the worker still owes. */
  private readonly fresh = new Map<HeldIn, Asked>();
  private readonly owed = new Map<number, Asked>();
  private worker: Worker | null = null;
  private asked = 0;
  /** Lamps worked out, how many of them had their shadow's eye moved or its start put off, how many stand in no room, and what a house's copying cost the page at most and the worker altogether, milliseconds. */
  readonly stats = { worked: 0, moved: 0, noRoom: 0, copyMs: 0.5, workMs: 0.5 };

  constructor(casts: Casts) {
    this.casts = casts;
  }

  /** What holds a lamp at a place of the house's own frame: the same record every time, ready at once where it is known. */
  of(house: HeldIn, lamp: HoldLamp): Held {
    let mine = this.kept.get(house);
    const isNew = !mine;
    if (!mine) this.kept.set(house, (mine = new Map()));
    const h = this.want(house, mine, lamp);
    if (isNew) {
      for (const c of house.def.cells ?? []) {
        for (const l of c.lights ?? []) {
          // (The fill and the room's parallel light have no place of their own.)
          if (l.type === 0 || l.type === 1) continue;
          this.want(house, mine, { x: l.position[0], y: l.position[1], z: l.position[2], range: pointLightRange(l.attenuation), cell: c.index });
        }
      }
    }
    return h;
  }

  private want(house: HeldIn, mine: Map<string, Held>, lamp: HoldLamp): Held {
    const key = `${lamp.cell}:${lamp.x},${lamp.y},${lamp.z},${lamp.range}`;
    const had = mine.get(key);
    if (had) return had;
    const h: Held = { ready: false, none: false, near: HOLD_NEARS[0], x: 0, y: 0, z: 0, before: 0, after: 0 };
    mine.set(key, h);
    let a = this.fresh.get(house);
    if (!a) {
      if (!this.fresh.size) queueMicrotask(() => this.send());
      this.fresh.set(house, (a = { lamps: [], held: [] }));
    }
    a.lamps.push(lamp);
    a.held.push(h);
    return h;
  }

  /** Every house asked for since the last turn sent off; with no worker to be had (node) answered here. */
  private send(): void {
    for (const [house, a] of this.fresh) {
      const t0 = performance.now();
      const ask: HoldAsk = { id: ++this.asked, shapes: this.pieces(house), lamps: a.lamps };
      this.owed.set(ask.id, a);
      const w = this.start();
      if (w) {
        const all: Transferable[] = [];
        for (const s of ask.shapes) {
          all.push((s.corners as Float32Array).buffer as ArrayBuffer);
          if (s.order) all.push((s.order as Uint32Array).buffer as ArrayBuffer);
        }
        w.postMessage(ask, all);
        this.stats.copyMs = Math.max(this.stats.copyMs, performance.now() - t0);
      } else for (const r of answersOf(ask)) this.take(r);
    }
    this.fresh.clear();
  }

  private start(): Worker | null {
    if (this.worker || typeof Worker === 'undefined') return this.worker;
    const w = new Worker(new URL('./lampHold.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<HoldAnswer>) => this.take(e.data);
    w.onerror = (e: ErrorEvent) => {
      e.preventDefault?.();
      console.warn(`lamps: what holds them could not be worked out, so those of this house have no shadow (${e.message})`);
      // Lit as without shadows, which is right for a lamp nothing is known of.
      for (const a of this.owed.values()) for (const h of a.held) if (!h.ready) h.ready = h.none = true;
      this.owed.clear();
      this.letGo();
    };
    this.worker = w;
    return w;
  }

  private letGo(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private take(r: HoldAnswer): void {
    const a = this.owed.get(r.id);
    if (!a) return;
    const s = this.stats;
    for (let i = 0; i < r.holds.length; i++) {
      const h = Object.assign(a.held[r.from + i], r.holds[i]);
      h.ready = true;
      s.worked++;
      if (h.none) s.noRoom++;
      else if (h.near !== HOLD_NEARS[0] || h.x !== 0 || h.y !== 0 || h.z !== 0) s.moved++;
    }
    s.workMs += r.ms;
    if (!r.last) return;
    this.owed.delete(r.id);
    if (!this.owed.size) this.letGo();
  }

  /** The pieces of the house's rooms that cast, copied out for the worker. */
  private pieces(house: HeldIn): HoldShape[] {
    const out: HoldShape[] = [];
    for (const p of house.primitives) {
      if (p.cell <= 0 || !this.casts(p.material)) continue;
      const pos = p.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!pos || pos.itemSize !== 3) continue;
      const m = Array.isArray(p.material) ? p.material[0] : p.material;
      let corners: Float32Array;
      if (pos.array instanceof Float32Array && !(pos as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) corners = pos.array.slice();
      else {
        corners = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          corners[i * 3] = pos.getX(i);
          corners[i * 3 + 1] = pos.getY(i);
          corners[i * 3 + 2] = pos.getZ(i);
        }
      }
      out.push({ corners, order: p.geometry.index ? Uint32Array.from(p.geometry.index.array) : null, cell: p.cell, both: (m.shadowSide ?? m.side) === THREE.DoubleSide });
    }
    return out;
  }
}
