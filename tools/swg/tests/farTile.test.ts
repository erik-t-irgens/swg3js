// The far tiles' cut under the detailed chunks, one tile at a time and in place (src/world/farTile.ts, commit 4a
// of the frame-time wave), with three in node: over 500 random sequences of chunks coming and going, each
// tile's cut is the old rebuild from scratch quad for quad, in the same order; the index attribute is the one
// made with the tile throughout, and the draw range is the quads kept; a chunk outside a tile touches nothing
// of it; the old rebuild's replacement of the index is mended by the next cut; both kinds of tile the terrain
// builds (the textured ground's one corner a triangle, and a grid's shared corners) keep a 16-bit index; each
// cut asks for one upload range from the front over every quad kept and never grows the list, and a copy of
// the card's buffer kept the way three uploads it holds the right quads at every draw; what it costs: every
// tile of the default reach cut from scratch, against one tile cut in place; and step 4's wiring in the world
// (the chunks noted, the plants adopted, compiled, and forgotten with the world), read as text; and the near
// ground itself, made a chunk a frame (`groundWait.ts`): the world's own `stream` flown over a stand-in world.
//
// Everything here is synthetic: the tile and chunk sizes are the world's own (64 m chunks, 512 m tiles of
// 32 by 32 quads, six tiles each way), nothing read from the game's files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { stripTypeScriptTypes } from 'node:module';
import { chunkInTile, coverChunk, coverFrom, FAR_TILE_TUNE, keptFromScratch, makeFarTileCut, writeKept, type FarTileCut } from '../../../src/world/farTile.ts';
import { crossingMost } from '../../../src/world/groundWait.ts';
import { HORIZON_TUNE, RingHole, ringHoleMoved } from '../../../src/world/horizon/horizonMath.ts';
import { CHUNK_SIZE, familyKeepFor } from '../../../src/world/terrain.ts';
import { stoodAt, withFault } from './atBase.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const CHUNK = 64;
const TILE = 512;
const RES = 32;
const STEP = TILE / RES;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The textured ground's far tile: one corner a triangle, so the index is the identity over 6 144 corners. */
function identityIndex(): Uint32Array {
  const a = new Uint32Array(RES * RES * 6);
  for (let i = 0; i < a.length; i++) a[i] = i;
  return a;
}

/** A plain grid's far tile: 33 by 33 shared corners, two triangles a quad. */
function gridIndex(): number[] {
  const out: number[] = [];
  const w = RES + 1;
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const a = j * w + i;
      out.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  return out;
}

function geometryFor(full: ArrayLike<number>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  let max = 0;
  for (let i = 0; i < full.length; i++) max = Math.max(max, full[i]);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((max + 1) * 3), 3));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(full), 1));
  return g;
}

const key = (cx: number, cz: number) => `${cx},${cz}`;

/**
 * The card's copy of an index attribute, kept the way three's `WebGLAttributes` keeps it: made whole the first
 * time the attribute is drawn, and afterwards, whenever its version has moved, rewritten over the ranges it
 * asked for (or whole when it asked for none), the ranges then cleared. What a draw reads is this copy, never
 * the array, so a cut that forgot to ask for an upload, or asked for too little, draws stale quads here as it
 * would on the card: holes, or the ground under a chunk drawn twice.
 */
class CardCopy {
  data: Uint32Array | null = null;
  version = -1;
  uploads = 0;
  draw(attr: THREE.BufferAttribute): void {
    const array = attr.array as ArrayLike<number>;
    if (this.data === null) {
      this.data = Uint32Array.from(array);
      this.version = attr.version;
      this.uploads++;
      return;
    }
    if (this.version >= attr.version) return;
    const ranges = attr.updateRanges;
    if (ranges.length === 0) for (let i = 0; i < array.length; i++) this.data[i] = array[i];
    else for (const r of ranges) for (let i = r.start; i < r.start + r.count; i++) this.data[i] = array[i];
    attr.clearUpdateRanges();
    this.version = attr.version;
    this.uploads++;
  }
}

function sameAsScratch(cut: FarTileCut, g: THREE.BufferGeometry, full: ArrayLike<number>, tx: number, tz: number, loaded: Set<string>): boolean {
  const want = keptFromScratch(full, RES, tx * TILE, tz * TILE, STEP, CHUNK, (cx, cz) => loaded.has(key(cx, cz)));
  const idx = g.index as THREE.BufferAttribute;
  if (g.drawRange.start !== 0 || g.drawRange.count !== want.length) return false;
  if (cut.kept * 6 !== want.length) return false;
  for (let i = 0; i < want.length; i++) if (idx.array[i] !== want[i]) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The cut against the old rebuild, over 500 random sequences.
{
  const next = rng(11);
  let sequences = 0;
  let steps = 0;
  let sameAttr = true;
  let allSame = true;
  let maxRanges = 0;
  let asked = true;
  let writes = 0;
  let drawnSame = true;
  let draws = 0;
  let uploads = 0;
  for (let s = 0; s < 500; s++) {
    const full = s % 2 === 0 ? identityIndex() : gridIndex();
    const tx = Math.floor((next() - 0.5) * 20);
    const tz = Math.floor((next() - 0.5) * 20);
    const g = geometryFor(full);
    const cut = makeFarTileCut(full, RES, tx * TILE, tz * TILE, STEP, CHUNK);
    const attr = cut.index;
    const card = new CardCopy();
    const loaded = new Set<string>();
    // A cut that keeps anything must ask for an upload: the version moved, and one range from the front
    // reaching at least over every quad kept (wider only while three has not taken the last one yet).
    const cutAndCheck = (): void => {
      const v = attr.version;
      writeKept(cut, g);
      writes++;
      if (cut.kept > 0) {
        const r = attr.updateRanges;
        if (attr.version === v || r.length !== 1 || r[0].start !== 0 || r[0].count < cut.kept * 6) asked = false;
      }
    };
    // A frame drawn now and then: the card's copy brought up to date as three would, and the draw range read
    // from it, never from the array, against the old rebuild from scratch.
    const drawAndCheck = (): void => {
      if (next() < 0.4) return;
      const before = card.uploads;
      card.draw(attr);
      uploads += card.uploads - before;
      draws++;
      const want = keptFromScratch(full, RES, tx * TILE, tz * TILE, STEP, CHUNK, (cx, cz) => loaded.has(key(cx, cz)));
      const data = card.data as Uint32Array;
      if (g.drawRange.count !== want.length) drawnSame = false;
      for (let i = 0; i < want.length && drawnSame; i++) if (data[i] !== want[i]) drawnSame = false;
    };
    // Some chunks already standing when the tile is made, in the tile and round it.
    const c0x = (tx * TILE) / CHUNK;
    const c0z = (tz * TILE) / CHUNK;
    for (let k = 0; k < 20; k++) loaded.add(key(c0x - 2 + Math.floor(next() * 12), c0z - 2 + Math.floor(next() * 12)));
    coverFrom(cut, (cx, cz) => loaded.has(key(cx, cz)));
    cutAndCheck();
    if (!sameAsScratch(cut, g, full, tx, tz, loaded)) allSame = false;
    drawAndCheck();
    const n = 20 + Math.floor(next() * 60);
    for (let k = 0; k < n; k++) {
      const cx = c0x - 2 + Math.floor(next() * 12);
      const cz = c0z - 2 + Math.floor(next() * 12);
      const has = loaded.has(key(cx, cz));
      // Mostly a chunk flipping, sometimes one said to come that is already there.
      const come = next() < 0.1 ? true : !has;
      if (come) loaded.add(key(cx, cz));
      else loaded.delete(key(cx, cz));
      if (coverChunk(cut, cx, cz, come)) cutAndCheck();
      if (!sameAsScratch(cut, g, full, tx, tz, loaded)) allSame = false;
      if (g.index !== attr || cut.index !== attr) sameAttr = false;
      maxRanges = Math.max(maxRanges, attr.updateRanges.length);
      drawAndCheck();
      steps++;
    }
    sequences++;
  }
  ok(sequences === 500 && allSame, `over ${sequences} random sequences (${steps} chunks coming and going) every cut is the old rebuild from scratch, quad for quad and in order, and the draw range is the quads kept`);
  ok(sameAttr, 'the index attribute is the one made with the tile, throughout');
  ok(maxRanges === 1, 'each cut asks for one upload range and the list never grows between draws');
  ok(asked && writes > 1000, `every one of ${writes} cuts that keeps anything moves the version and asks for one range from the front over every quad kept`);
  ok(drawnSame && draws > 1000 && uploads > 500, `and at each of ${draws} draws the card's copy, uploaded as three uploads it (${uploads} times), holds the old rebuild's quads over the draw range`);
}

// ---------------------------------------------------------------------------------------------
// The pieces one by one.
{
  const full = identityIndex();
  const g = geometryFor(full);
  const cut = makeFarTileCut(full, RES, 2 * TILE, -3 * TILE, STEP, CHUNK);
  ok(cut.index.array instanceof Uint16Array && cut.index.array.length === RES * RES * 6, "the textured ground's tile (6 144 corners) keeps a 16-bit index at its full size");
  ok(makeFarTileCut(gridIndex(), RES, 0, 0, STEP, CHUNK).index.array instanceof Uint16Array, "and so does a plain grid's (33 by 33)");
  const big = new Uint32Array(RES * RES * 6);
  big[5] = 70000;
  ok(makeFarTileCut(big, RES, 0, 0, STEP, CHUNK).index.array instanceof Uint32Array, 'a tile past 65 535 corners keeps a 32-bit one');
  ok(chunkInTile(cut, 16, -24) && chunkInTile(cut, 23, -17) && !chunkInTile(cut, 24, -20) && !chunkInTile(cut, 16, -25), 'a tile of 512 m holds the eight by eight chunks at its own place and no other');
  coverFrom(cut, () => false);
  writeKept(cut, g);
  ok(cut.kept === RES * RES && g.drawRange.count === RES * RES * 6 && g.index === cut.index, 'no chunk: every quad kept, and the tile draws through its own index');
  ok(!coverChunk(cut, 0, 0, true), 'a chunk outside the tile changes nothing of it');
  ok(coverChunk(cut, 17, -20, true) && !coverChunk(cut, 17, -20, true), 'a chunk inside it covers its quads once');
  writeKept(cut, g);
  ok(cut.kept === RES * RES - 16, 'a 64 m chunk covers the four by four 16 m quads under it');
  // The old rebuild hands the geometry a new index of its own; the next cut puts the tile's back.
  g.setIndex([0, 1, 2]);
  g.setDrawRange(0, Infinity);
  writeKept(cut, g);
  ok(g.index === cut.index && g.drawRange.count === (RES * RES - 16) * 6, "the old rebuild's replacement is mended by the next cut");
  for (let cx = 16; cx < 24; cx++) for (let cz = -24; cz < -16; cz++) coverChunk(cut, cx, cz, true);
  const v = cut.index.version;
  writeKept(cut, g);
  ok(cut.kept === 0 && g.drawRange.count === 0 && cut.index.version === v, 'every chunk loaded: nothing drawn, and nothing uploaded');
}

// ---------------------------------------------------------------------------------------------
// What it costs: every tile of the default reach (thirteen by thirteen) against one.
{
  const tiles: { cut: FarTileCut; g: THREE.BufferGeometry; tx: number; tz: number }[] = [];
  const full = identityIndex();
  const loaded = new Set<string>();
  // The detailed chunks round the middle, six each way, as the world streams them.
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) loaded.add(key(dx, dz));
  const has = (cx: number, cz: number) => loaded.has(key(cx, cz));
  for (let tz = -6; tz <= 6; tz++) {
    for (let tx = -6; tx <= 6; tx++) {
      const g = geometryFor(full);
      const cut = makeFarTileCut(full, RES, tx * TILE, tz * TILE, STEP, CHUNK);
      coverFrom(cut, has);
      writeKept(cut, g);
      tiles.push({ cut, g, tx, tz });
    }
  }
  // Warm both paths, then time them.
  for (let w = 0; w < 5; w++) for (const t of tiles) keptFromScratch(full, RES, t.tx * TILE, t.tz * TILE, STEP, CHUNK, has);
  const runs = 10;
  let t0 = performance.now();
  for (let r = 0; r < runs; r++) for (const t of tiles) t.g.setIndex(keptFromScratch(full, RES, t.tx * TILE, t.tz * TILE, STEP, CHUNK, has));
  const whole = (performance.now() - t0) / runs;
  const middle = tiles.find((t) => t.tx === 0 && t.tz === 0) as (typeof tiles)[number];
  for (let w = 0; w < 200; w++) {
    coverChunk(middle.cut, 3, 3, w % 2 === 0);
    writeKept(middle.cut, middle.g);
  }
  const n = 2000;
  t0 = performance.now();
  for (let r = 0; r < n; r++) {
    coverChunk(middle.cut, 3, 3, r % 2 === 0);
    writeKept(middle.cut, middle.g);
  }
  const one = (performance.now() - t0) / n;
  console.log(`     ${tiles.length} tiles rebuilt from scratch: ${whole.toFixed(2)} ms; one tile cut in place: ${(one * 1000).toFixed(1)} µs`);
  ok(one < 0.1, `one tile cut in place takes under 0.1 ms (${one.toFixed(4)} ms)`);
  ok(one * 20 < whole, `and is more than twenty times cheaper than rebuilding all ${tiles.length} (${whole.toFixed(2)} ms)`);
}

// ---------------------------------------------------------------------------------------------
// Step 4's wiring in the world, read as text: `world.ts` drags the whole game in and cannot be stood up here,
// and each line below compiles just as well deleted.
{
  const worldSrc = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const flora = readFileSync(new URL('../../../src/world/flora.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  // 4a: every chunk made or dropped is noted, and only their tiles are cut.
  ok(/this\.createChunk\(w\.cx, w\.cz\);\s*this\.noteChunk\(w\.cx, w\.cz, true\);/.test(worldSrc) && /this\.chunks\.delete\(key\);\s*this\.noteChunk\(c\.cx, c\.cz, false\);/.test(worldSrc), 'the world notes every chunk it makes and drops');
  ok(/FAR_TILE_TUNE\.local \? this\.cutChangedTiles\(\) : this\.refreshAllFarTiles\(\)/.test(worldSrc) && /this\.changedN = 0;/.test(worldSrc), 'and cuts only their tiles, the notes emptied after every stream');
  // 4c: the plants' materials are forgotten with the world, the whole list the stand-ins adopted at arrival.
  const unload = worldSrc.slice(worldSrc.indexOf('for (const c of this.chunks.values()) this.disposeChunk(c);'), worldSrc.indexOf('this.pack?.dispose();'));
  ok(/if \(this\.flora\) this\.forgetMaterials\(this\.flora\.materials\(\)\);/.test(unload) && unload.indexOf('this.forgetMaterials(this.flora.materials())') < unload.indexOf('this.flora = null;'), "a world let go forgets every plant's material from the portal set and the cascades, before it lets go of the planter and the pack disposes them");
  // Every level's pieces since step 7 carried the client's lower levels: both walk `allPrimitives`.
  ok(/materials\(out: Set<THREE\.Material> = new Set\(\)\): Set<THREE\.Material> \{\s*for \(const model of this\.models\.values\(\)\) \{\s*for \(const prim of allPrimitives\(model\)\)/.test(flora) && /for \(const model of this\.models\.values\(\)\) \{[\s\S]{0,500}for \(const prim of allPrimitives\(model\)\) \{\s*const mesh = new THREE\.InstancedMesh\(prim\.geometry, prim\.material, 1\);/.test(flora), 'and that list is every primitive of every model at every level, the very ones the stand-ins are made of');
  ok(/this\.floraWarm = FLORA_WARM\.on \? this\.flora\.standIns\(\) : \[\];\s*for \(const o of this\.floraWarm\) this\.adoptMaterials\(o\);/.test(worldSrc), 'the stand-ins are adopted when the planet is read');
  ok(/for \(const o of this\.floraWarm\) \{\s*this\.adoptMaterials\(o\);\s*objects\.push\(o\);\s*\}/.test(worldSrc), "and compiled by the loading screen's sweep");
  ok(/if \(FLORA_WARM\.on\) \{\s*const fresh = this\.adoptMaterials\(group\);\s*if \(fresh\.length\) this\.compileObjects\(fresh\);\s*\}\s*this\.chunkRoot\.add\(group\);/.test(worldSrc), 'and a chunk is adopted before it goes into the scene');
}

// ---------------------------------------------------------------------------------------------
// The near ground made a chunk a frame (`groundWait.ts`): the world's own `stream`, its lines lifted out of `world.ts`, over a
// stand-in world whose worker answers in turn, flown over at 300 m/s; beside the lines as they stood before it, out of git.
{
  type Any = any;
  type WaitModule = typeof import('../../../src/world/groundWait.ts');
  const WAIT = 'src/world/groundWait.ts';
  const worldSrc = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const HEAD = '  private stream(center: THREE.Vector3, budget: number): void {';
  const numberOf = (name: string): number => Number(new RegExp(`const ${name} = (\\d+);`).exec(worldSrc)![1]);
  const BUDGET = numberOf('STREAM_BUDGET');
  const R = numberOf('VIEW_RADIUS');
  const PHYSICS = numberOf('PHYSICS_RADIUS');
  const named = new Proxy({}, { get: (_t, k) => k });
  /** `stream` as a function of its own, out of a `world.ts`, with one line of it written otherwise where a fault is planted. */
  const lift = (src: string, from?: string, to = ''): ((this: Any, center: Any, budget: number) => void) => {
    const at = src.indexOf(HEAD);
    let text = src.slice(at + HEAD.length, src.indexOf('\n  }\n', at));
    assert.ok(at > 0 && text.length > 1000, 'the stream stands where the test reads it');
    if (from !== undefined) {
      assert.equal(text.split(from).length, 2, `the fault's place stands once in the stream: ${from}`);
      text = text.replace(from, to);
    }
    const free = { CHUNK_SIZE, PHYSICS_RADIUS: PHYSICS, HORIZON_TUNE, ringHoleMoved, familyKeepFor, FAR_TILE_TUNE, CNT: named, SEC: named, perf: { gauge() {}, count() {}, begin() {}, end() {} } };
    return new Function(...Object.keys(free), `${stripTypeScriptTypes(`function stream(center: any, budget: number): void {${text}\n}`)}\nreturn stream;`)(...Object.values(free));
  };
  const now = lift(worldSrc);
  const before = stoodAt('src/world/world.ts', '98e5f0e');

  /** A world of nothing but its chunks, and a worker that makes one chunk's heights after another, `WORK` ms each. */
  const WORK = 4;
  const worldOf = (stream: typeof now, mod: WaitModule): Any => {
    const w: Any = {
      planet: {}, ringHole: new RingHole(), viewRadius: R, horizonField: null, ringCardTiles: new Map(), farCards: null, lastCx: NaN, lastCz: NaN, changedN: 0,
      chunks: new Map<string, { cx: number; cz: number; physics: boolean }>(),
      groundWait: new mod.GroundWait(),
      ms: 0, free: 0, ready: new Map<string, number>(), asked: new Map<string, number>(), looked: 0, made: [] as { cx: number; cz: number }[], grassBuilt: 0,
      chunkLoaded: (cx: number, cz: number) => (w.looked++, w.chunks.has(key(cx, cz))),
      terrain: {
        prepareChunk(cx: number, cz: number, sync: boolean): boolean {
          const k = key(cx, cz);
          if (sync) return w.ready.set(k, -1), true;
          if (!w.ready.has(k)) {
            w.free = Math.max(w.free, w.ms) + WORK;
            w.ready.set(k, w.free);
            w.asked.set(k, w.ms);
          }
          return w.ready.get(k) <= w.ms;
        },
        evict() {},
      },
      createChunk: (cx: number, cz: number) => (w.made.push({ cx, cz }), w.chunks.set(key(cx, cz), { cx, cz, physics: false })),
      noteChunk: () => w.changedN++,
      disposeChunk() {},
      addChunkPhysics: (c: Any) => (c.physics = true),
      removeChunkPhysics: (c: Any) => (c.physics = false),
      cutChangedTiles: () => 0,
      refreshAllFarTiles: () => 0,
      grass: { update: () => w.grassBuilt++ },
      stream,
    };
    return w;
  };
  const missingAt = (w: Any, x: number, z: number): { cx: number; cz: number; d: number }[] => {
    const px = Math.floor(x / CHUNK_SIZE);
    const pz = Math.floor(z / CHUNK_SIZE);
    const out: { cx: number; cz: number; d: number }[] = [];
    for (let dz = -w.viewRadius; dz <= w.viewRadius; dz++) for (let dx = -w.viewRadius; dx <= w.viewRadius; dx++) if (!w.chunks.has(key(px + dx, pz + dz))) out.push({ cx: px + dx, cz: pz + dz, d: dx * dx + dz * dz });
    return out;
  };

  interface Flight { frames: number; crowded: number; late: number; order: number; idle: number; most: number; near: number; lookedStill: number; whole: number; asked: Map<string, number>; stands: string; threes: number }
  const SHORT = crossingMost(R);
  /** Twenty seconds at 300 m/s, then three seconds standing. */
  const fly = (stream: typeof now, mod: WaitModule, fps: number, ux: number, uz: number): Flight => {
    const w = worldOf(stream, mod);
    const at = { x: 20, y: 0, z: 37 };
    w.stream(at, Infinity);
    const f: Flight = { frames: 0, crowded: 0, late: 0, order: 0, idle: 0, most: 0, near: 99, lookedStill: 0, whole: 0, asked: w.asked, stands: '', threes: 0 };
    let square = '';
    for (let i = 1; i <= 23 * fps; i++) {
      w.ms = (i * 1000) / fps;
      const t = Math.min(i / fps, 20);
      at.x = 20 + ux * 300 * t;
      at.z = 37 + uz * 300 * t;
      const waiting = missingAt(w, at.x, at.z);
      w.made.length = 0;
      w.looked = 0;
      w.stream(at, BUDGET);
      const made = w.made as { cx: number; cz: number }[];
      f.frames++;
      f.most = Math.max(f.most, waiting.length);
      if (waiting.length <= SHORT && made.length > 1) f.crowded++;
      if (made.length > BUDGET) f.late++;
      if (made.length === BUDGET) f.threes++;
      const ready = waiting.filter((c) => w.ready.get(key(c.cx, c.cz)) <= w.ms);
      if (ready.length && !made.length) f.idle++;
      // Nearest first: nothing ready was left standing nearer than the furthest one made.
      const madeKeys = new Set(made.map((c) => key(c.cx, c.cz)));
      const furthest = Math.max(-1, ...waiting.filter((c) => madeKeys.has(key(c.cx, c.cz))).map((c) => c.d));
      if (ready.some((c) => !madeKeys.has(key(c.cx, c.cz)) && c.d < furthest)) f.order++;
      const px = Math.floor(at.x / CHUNK_SIZE);
      const pz = Math.floor(at.z / CHUNK_SIZE);
      for (const c of missingAt(w, at.x, at.z)) f.near = Math.min(f.near, Math.max(Math.abs(c.cx - px), Math.abs(c.cz - pz)));
      if (square === key(px, pz)) f.lookedStill += w.looked;
      square = key(px, pz);
      if (!missingAt(w, at.x, at.z).length) f.whole++;
    }
    // What stands in the last square (the one row kept past it is whatever the flight left there).
    const px = Math.floor(at.x / CHUNK_SIZE);
    const pz = Math.floor(at.z / CHUNK_SIZE);
    f.stands = [...w.chunks.values()].filter((c: Any) => Math.max(Math.abs(c.cx - px), Math.abs(c.cz - pz)) <= R).map((c: Any) => key(c.cx, c.cz)).sort().join(' ');
    return f;
  };
  const S = Math.SQRT1_2;
  const ways: [string, number, number][] = [['straight', 1, 0], ['slantwise', S, S], ['off the square', 0.8, -0.6]];
  const flights: [number, string, number, number][] = [];
  for (const fps of [144, 60, 30]) for (const [name, ux, uz] of ways) flights.push([fps, name, ux, uz]);
  /** What a flight may never do: more than one while the wait is short, more than the budget, out of order, idle with ground ready, a list made again standing still, outrun by more than two crossings, a hole within the physics' reach, or not whole in the end. */
  const faultsOf = (f: Flight): string[] => {
    const out: string[] = [];
    if (f.crowded) out.push('crowded');
    if (f.late) out.push('over');
    if (f.order) out.push('order');
    if (f.idle) out.push('idle');
    if (f.lookedStill) out.push('listed');
    if (f.most > 2 * SHORT) out.push('outrun');
    if (f.near <= PHYSICS) out.push('hole');
    if (f.stands.split(' ').length !== (2 * R + 1) ** 2) out.push('unwhole');
    return out;
  };
  const wait = await import('../../../src/world/groundWait.ts');
  const today = flights.map(([fps, , ux, uz]) => fly(now, wait, fps, ux, uz));
  flights.forEach(([fps, name], i) => {
    const f = today[i];
    console.log(`     300 m/s ${name} at ${fps} frames: the most waiting ${f.most}, whole in ${((100 * f.whole) / f.frames).toFixed(0)}% of frames, three at once in ${f.threes}, the nearest hole ${f.near === 99 ? 'none' : `${f.near} chunks off`}`);
  });
  ok(SHORT === 25 && BUDGET === 3, `a crossing asks for ${SHORT} chunks at the most at the default radius, and only a longer wait is met with ${BUDGET} a frame`);
  ok(today.every((f) => faultsOf(f).length === 0), `over ${flights.length} flights: never more than one a frame while the wait is short, nearest first, never idle with ground ready, never outrun for good, no hole within the physics' reach (${today.map((f) => faultsOf(f).join('+')).filter(Boolean).join(', ') || 'none seen'})`);
  ok(today[0].threes === 0 && today.some((f) => f.threes > 0), 'at 144 frames straight no frame makes three; a slow computer outruns it and catches up at three');
  if (before) {
    const old = lift(before);
    const then = flights.map(([fps, , ux, uz]) => fly(old, wait, fps, ux, uz));
    console.log(`     before, in the same order: whole in ${then.map((f) => `${((100 * f.whole) / f.frames).toFixed(0)}%`).join(', ')} of frames, the nearest hole ${then.map((f) => (f.near === 99 ? 'none' : f.near)).join(', ')} chunks off`);
    ok(then[0].crowded > 50, `before, the same flight made more than one in ${then[0].crowded} frames with the wait short`);
    ok(today.every((f, i) => f.stands === then[i].stands), 'and each flight ends over the very same chunks');
    let later = 0;
    let both = 0;
    today.forEach((f, i) => f.asked.forEach((ms, k) => { const o = then[i].asked.get(k); if (o !== undefined) { both++; if (ms > o) later++; } }));
    ok(both > 3000 && later === 0, `none of ${both} chunks is asked of the worker later than it was`);
    ok(today.every((f, i) => f.near >= Math.min(then[i].near, PHYSICS + 1)), 'and the ground underfoot waits no longer');
  } else console.log('     (git cannot answer for the stream as it was: the two are not compared)');

  // Each rule taken out, in the code as it stands: the flights see it.
  const SHARE = 'return most === Infinity || this.chunks.length > crossingMost(this.radius) ? most : Math.min(1, most);';
  const seen = (stream: typeof now, mod: WaitModule): string => [...new Set(flights.flatMap(([fps, , ux, uz]) => faultsOf(fly(stream, mod, fps, ux, uz))))].join('+');
  const waitFaults: [string, string, string, string][] = [
    ['three a frame whatever waits', SHARE, 'return most;', 'crowded'],
    ['one a frame however much waits', SHARE, 'return most === Infinity ? most : Math.min(1, most);', 'outrun'],
    ['the list not sorted', 'out.sort((a, b) => a.d - b.d);', '', 'order'],
  ];
  for (const [what, from, to, sign] of waitFaults) {
    const got = seen(now, await withFault<WaitModule>(WAIT, from, to));
    ok(got.split('+').includes(sign), `${what}: the flights see it (${got || 'nothing'})`);
  }
  const relisted = seen(lift(worldSrc, 'wait.standing = this.chunks.size;'), wait);
  ok(relisted.split('+').includes('listed'), `the chunks made not told to the list: the flights see it listed again standing still (${relisted || 'nothing'})`);

  // The rest of the list asked for on the frame it is listed, though one is ready and made at once.
  {
    const asks = (stream: typeof now): number => {
      const w = worldOf(stream, wait);
      w.stream({ x: 20, y: 0, z: 37 }, Infinity);
      // The nearest of the next column already in the worker's hands: a jump back over ground still kept.
      w.ready.set(key(R + 1, 0), -1);
      w.stream({ x: 20 + CHUNK_SIZE, y: 0, z: 37 }, BUDGET);
      return w.asked.size;
    };
    ok(asks(now) === 2 * R && asks(lift(worldSrc, 'if (made >= share && !listed) break;', 'if (made >= share) break;')) === 0, `a row with one chunk ready asks the worker for the other ${2 * R} in the same frame (and not with the rule taken out)`);
  }

  // What is not a flight: an arrival, a jump in place, a world let go in the same square, and the radius moved.
  {
    const here = { x: 20, y: 0, z: 37 };
    const all = (2 * R + 1) ** 2;
    const arrived = (stream: typeof now, mod: WaitModule = wait): { first: number; grass: number; again: number; gone: number } => {
      const w = worldOf(stream, mod);
      w.stream(here, Infinity);
      const first = w.chunks.size;
      w.stream(here, Infinity);
      const grass = w.grassBuilt;
      // Every chunk let go where the player stands, as `rebuildGround` and a new pack do.
      w.chunks.clear();
      w.lastCx = NaN;
      w.stream(here, Infinity);
      const again = w.chunks.size;
      // The same half way through a wait, with the play going on.
      w.stream({ x: here.x + CHUNK_SIZE, y: 0, z: here.z }, BUDGET);
      w.chunks.clear();
      for (let i = 0; i < all; i++) {
        w.ms += 10;
        w.stream({ x: here.x + CHUNK_SIZE, y: 0, z: here.z }, BUDGET);
      }
      return { first, grass, again, gone: w.chunks.size };
    };
    const a = arrived(now);
    ok(a.first === all && a.grass === 2, `behind a loading screen all ${all} chunks come at once, and the grass is built again though the ground already stands`);
    ok(a.again === all && a.gone === all, 'chunks let go where the player stands are all made again, behind a screen or in play');
    ok(arrived(lift(worldSrc, 'if (!listed && !made && !sync) return;', 'if (!listed && !made) return;')).grass === 1, 'a jump in place that stopped at the ground would leave the grass (seen with the rule taken out)');
    ok(arrived(now, await withFault<WaitModule>(WAIT, ' && standing === this.standing', '')).gone < all, 'chunks let go in play and not noticed would never come back (seen with the rule taken out)');

    const w = worldOf(now, wait);
    w.stream(here, Infinity);
    w.viewRadius = R + 2;
    w.lastCx = NaN;
    const per: number[] = [];
    for (let i = 0; i < 200; i++) {
      w.ms += 1000;
      w.made.length = 0;
      w.stream(here, BUDGET);
      if (w.made.length) per.push(w.made.length);
    }
    const wide = (2 * R + 5) ** 2;
    const short = crossingMost(R + 2);
    ok(w.chunks.size === wide && per.filter((n) => n === 1).length >= short - BUDGET && per.filter((n) => n > 1).reduce((s, n) => s + n, 0) >= wide - all - short, `the radius turned up: ${wide - all} more, three a frame until ${short} wait and then one`);
    w.viewRadius = R - 2;
    w.lastCx = NaN;
    w.stream(here, BUDGET);
    ok(w.chunks.size === (2 * (R - 2) + 3) ** 2, 'and turned down, what is past it and one more goes in one frame');
    ok([...w.chunks.values()].every((c: Any) => c.physics === Math.max(Math.abs(c.cx), Math.abs(c.cz)) <= PHYSICS), 'the solid ground is the chunks within the physics\' reach and no others');
  }
  ok(/this\.stream\(playerPos, STREAM_BUDGET\);/.test(worldSrc) && /private readonly groundWait = new GroundWait\(\);/.test(worldSrc), 'the world streams at that budget every update, with one list of its own');
}

console.log(`\n${checks} checks passed`);
