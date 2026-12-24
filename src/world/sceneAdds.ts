// What was added to the scene since the material scan last ran (step 6 of the frame-time wave).
//
// Every material in the world must join the portal stencil scheme, the shadow cascades and the wet wrap
// before its program is built, and the world makes sure of it with a scan a few times a second. Walking the
// whole scene for the handful of meshes that are new -- eleven thousand nodes in a town -- cost 2.6 ms every
// quarter second. Almost everything new arrives the same way: added straight to the scene (a tier's
// meshes, a building's rooms, a vehicle, a placed prop, a fighter's group) or under one of a few containers
// that stand in the scene for a world's whole life (the ground's root, the mobiles', the creatures' and the
// turrets' groups). Three says so as it happens, with a `childadded` event on the parent, so this keeps a
// list of what was added under the containers it watches and the scan walks that list instead. For anything
// added deeper a safety walk goes round the whole scene behind it, once in about two seconds, and counts what
// it finds, which is the one number that says whether the list is missing something. It goes a slice a frame:
// at one go it is some three milliseconds of whichever frame it falls in.
//
// The paths that hang things deeper than any watched container adopt their own before they compile or show
// them, which is the rule the safety walk exists to catch a breach of: `World.compileReady` adopts whatever it
// is handed (a fighter dressed at run time), the placement ghost adopts its see-through copies the moment it
// takes a model, and the creatures' own model, which arrives after its bodies are stood, queues its group.
//
// A root that has left the scene again by the time the list is walked is skipped: adopting the materials of
// something already taken away would register them with the portal renderer after they were forgotten,
// which is a leak. A root added twice is walked once.
//
// Pure apart from three's scene graph, so the node test drives it with real objects.

import type * as THREE from 'three';

/**
 * The scan: walk what was added (true), or the whole scene every time (false, the old way); how often it does; and how long
 * the safety walk behind it takes to go round the whole scene once. Ours.
 */
export const SCAN_TUNE = { queued: true, everyMs: 250, backstopMs: 2000 };

/**
 * The safety walk's slice (ours): the fewest objects a frame looks at, which is what gets it round a scene it has not counted
 * yet; and the longest a frame is taken to have lasted, so one after a long wait looks at an eighth of the scene at most, of a
 * round as long as `backstopMs` is. At four frames a second and over, then, a round is no longer for the frames being slow.
 */
const SLICE = { least: 48, longestMs: 250 };

export class SceneAdds {
  /** Roots added since the last drain, oldest first: a kept array written by index. */
  private readonly roots: (THREE.Object3D | null)[] = [];
  private n = 0;
  /** What one drain has already walked, so a root added twice is walked once. Cleared, never remade. */
  private readonly seen = new Set<THREE.Object3D>();
  private readonly watched = new Set<THREE.Object3D>();
  /** Since the session began: roots queued, walked, skipped for having left the scene, and walked twice over. */
  readonly stats = { queued: 0, walked: 0, gone: 0, repeats: 0 };
  /** The one listener every watched container shares. */
  private readonly onAdded = (e: { child?: THREE.Object3D | null }): void => {
    if (e.child) this.push(e.child);
  };

  /** Hear of every child added to this container from now on. */
  watch(parent: THREE.Object3D): void {
    if (this.watched.has(parent)) return;
    this.watched.add(parent);
    (parent as THREE.Object3D<THREE.Object3DEventMap>).addEventListener('childadded', this.onAdded as never);
  }

  /** Stop hearing of this container's children (a container that goes with its world, so the set does not keep it). */
  unwatch(parent: THREE.Object3D): void {
    if (!this.watched.delete(parent)) return;
    (parent as THREE.Object3D<THREE.Object3DEventMap>).removeEventListener('childadded', this.onAdded as never);
  }

  /** How many containers are watched. */
  get watching(): number {
    return this.watched.size;
  }

  /** Queue a root by hand: something hung under a container nobody watches. */
  push(o: THREE.Object3D): void {
    this.roots[this.n++] = o;
    this.stats.queued++;
  }

  /** How many roots are waiting. */
  get pending(): number {
    return this.n;
  }

  /**
   * Hand each root queued since the last drain to `visit`, once, if it is still under `scene`, and empty the
   * queue. Answers how many were visited.
   */
  drain(scene: THREE.Object3D, visit: (root: THREE.Object3D) => void): number {
    const n = this.n;
    // Nothing queued is most of the time, and clearing a set makes it a new table each time.
    if (n === 0) return 0;
    this.n = 0;
    let walked = 0;
    for (let i = 0; i < n; i++) {
      const o = this.roots[i] as THREE.Object3D;
      this.roots[i] = null;
      if (this.seen.has(o)) {
        this.stats.repeats++;
        continue;
      }
      this.seen.add(o);
      if (!under(o, scene)) {
        this.stats.gone++;
        continue;
      }
      visit(o);
      walked++;
    }
    this.seen.clear();
    this.stats.walked += walked;
    return walked;
  }

  /** Whether an object is, or hangs under, a root that waits here still. */
  holds(o: THREE.Object3D): boolean {
    for (let i = 0; i < this.n; i++) if (under(o, this.roots[i] as THREE.Object3D)) return true;
    return false;
  }

  /** Forget everything queued (a world let go). */
  clear(): void {
    for (let i = 0; i < this.n; i++) this.roots[i] = null;
    this.n = 0;
  }
}

/** Whether `o` is `root` or hangs somewhere under it now. */
export function under(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}

/** Whether `o` and every parent above it are shown: whether a frame could draw it now. */
export function shownUp(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** What the scan asks of the world it runs for. */
export interface ScanHost {
  /** The scene the safety walk goes round and a queued root must still hang under. */
  readonly scene: THREE.Object3D;
  /** Join every material under a root to the world's schemes; answers the drawables whose materials were new. */
  adopt(root: THREE.Object3D): THREE.Object3D[];
  /** The same for one object alone, nothing under it: whether any of its materials was new. Makes nothing for one already joined. */
  adoptOne(o: THREE.Object3D): boolean;
  /** Queue those drawables' programs to be built. */
  compile(fresh: THREE.Object3D[]): void;
  /** Whether a screen is up that nobody is looking past (a miss found then was never drawn unadopted). */
  readonly behindScreen: boolean;
}

/**
 * The material scan (`World.updateShadows`), run every frame: every `everyMs` the roots added since, adopted and
 * queued to compile, and on every frame a slice of the safety walk, which goes round the whole scene once in
 * `backstopMs` -- whatever it finds new that no queued root holds is counted as missed (`missedInPlay` the part of
 * it found with no screen up, which could have been drawn unadopted) and named in `lastMissed`. With `queued` off
 * it walks the whole scene every `everyMs`, as it always did, and counts nothing as missed. Its one visit is made
 * with it and what the walk has still to look at is a kept array, so a frame that finds nothing new makes nothing.
 */
export class MaterialScan {
  /** Since the session began; `whole` counts the rounds the safety walk has finished (the old way, its whole-scene scans). */
  readonly stats = { scans: 0, whole: 0, roots: 0, missed: 0, missedInPlay: 0, lastMissed: [] as string[] };
  /** When what was added was last walked (ms), when the safety walk's round began and when its last slice was. */
  private ranAt = Number.NEGATIVE_INFINITY;
  private roundAt = Number.NEGATIVE_INFINITY;
  private slicedAt = Number.NEGATIVE_INFINITY;
  /** What this round has still to look at, the next at the end: a kept array written by index. */
  private readonly ahead: (THREE.Object3D | null)[] = [];
  private n = 0;
  /** How many objects this round has looked at, and how many the last whole one did: what its pace is worked out from. */
  private looked = 0;
  private size = 0;
  private host: ScanHost | null = null;
  private readonly adds: SceneAdds;
  private readonly visit = (root: THREE.Object3D): void => {
    const host = this.host;
    if (!host) return;
    const fresh = host.adopt(root);
    if (fresh.length) host.compile(fresh);
  };

  constructor(adds: SceneAdds) {
    this.adds = adds;
  }

  /** What the last frame's run did: the roots the queue handed it, whether a whole walk ended with it, and what that walk's slice found missed. Kept, not made. */
  readonly last = { roots: 0, whole: false, missed: 0 };

  /** One frame's run at `now` (ms); `last` says what it did. */
  run(now: number, host: ScanHost, tune: typeof SCAN_TUNE = SCAN_TUNE): void {
    const last = this.last;
    last.roots = 0;
    last.whole = false;
    last.missed = 0;
    if (now - this.ranAt > tune.everyMs) {
      this.ranAt = now;
      this.stats.scans++;
      if (tune.queued) this.walkAdded(host);
      else this.walkWhole(host);
    }
    if (tune.queued) this.slice(now, host, tune.backstopMs);
  }

  /**
   * How many objects the scene holds, told where all of it is adopted at once behind a loading screen: else the first round
   * over a world that has only now arrived goes at the pace of the emptier scene before it, and takes several times as long.
   */
  sized(objects: number): void {
    this.size = objects;
  }

  /** A world let go: nothing of it held by what the round had still to look at. */
  clear(): void {
    for (let i = 0; i < this.n; i++) this.ahead[i] = null;
    this.n = 0;
  }

  /** The roots added since the last time, adopted and queued to compile. */
  private walkAdded(host: ScanHost): void {
    this.host = host;
    try {
      this.last.roots = this.adds.drain(host.scene, this.visit);
    } finally {
      this.host = null;
    }
    this.stats.roots += this.last.roots;
  }

  /** The old way: the whole scene at once. */
  private walkWhole(host: ScanHost): void {
    this.adds.clear();
    this.clear();
    this.stats.whole++;
    this.last.whole = true;
    const fresh = host.adopt(host.scene);
    if (fresh.length) host.compile(fresh);
  }

  /**
   * A frame's slice of the safety walk: as many objects as the frame's share of the round's time asks of a scene the last
   * round's size (`sized` where a world has only now arrived), each looked at once a round, a parent before its children and the child hung last first. That order is what
   * finds a thing within one round of its arrival wherever it hangs: on a parent this round has come to already, it is the
   * first thing under it when the next round does. One no longer under the scene when its turn comes is passed over and let
   * go of. A round done early waits for its time, so each object is looked at every `roundMs`, however fast the frames come.
   */
  private slice(now: number, host: ScanHost, roundMs: number): void {
    const since = Math.min(now - this.slicedAt, SLICE.longestMs);
    this.slicedAt = now;
    const ahead = this.ahead;
    if (this.n === 0) {
      if (now - this.roundAt < roundMs) return;
      this.roundAt = now;
      this.looked = 0;
      ahead[0] = host.scene;
      this.n = 1;
    }
    let left = Math.max(SLICE.least, Math.ceil((Math.max(this.size, this.looked) * since) / roundMs));
    let fresh: THREE.Object3D[] | null = null;
    let missed: THREE.Object3D[] | null = null;
    for (; left > 0 && this.n > 0; left--) {
      const o = ahead[--this.n] as THREE.Object3D;
      ahead[this.n] = null;
      if (!under(o, host.scene)) continue;
      this.looked++;
      if (host.adoptOne(o)) {
        (fresh ??= []).push(o);
        // One the queue has heard of and not come to yet is no miss: the walk was only the sooner of the two.
        if (!this.adds.holds(o)) (missed ??= []).push(o);
      }
      const kids = o.children;
      for (let i = 0; i < kids.length; i++) ahead[this.n++] = kids[i];
    }
    if (this.n === 0) {
      this.size = this.looked;
      this.stats.whole++;
      this.last.whole = true;
    }
    if (fresh) host.compile(fresh);
    if (!missed) return;
    this.last.missed = missed.length;
    this.noteMissed(missed, now, !host.behindScreen);
  }

  /**
   * What the safety walk found that nothing queued: counted, and the last dozen named with where they hung.
   * `missedInPlay` counts only what could have been drawn unadopted -- found with no screen up, and shown all
   * the way up its parents -- since a thing still hidden while it is dressed (a fighter's clothes go on under
   * a rig kept hidden until its programs exist) is adopted by its own path before it is shown.
   */
  noteMissed(fresh: readonly THREE.Object3D[], now: number, inPlay: boolean): void {
    const s = this.stats;
    s.missed += fresh.length;
    const at = (now / 1000).toFixed(1);
    for (let i = 0; i < fresh.length; i++) {
      const o = fresh[i];
      const shown = shownUp(o);
      if (inPlay && shown) s.missedInPlay++;
      const p = o.parent;
      const pp = p?.parent;
      const where = !inPlay ? ' (behind a screen)' : shown ? '' : ' (hidden)';
      s.lastMissed.push(`${at} s${where}: ${o.name || o.type} under ${p?.name || p?.type || 'nothing'}${pp ? ` under ${pp.name || pp.type}` : ''}`);
      if (s.lastMissed.length > 12) s.lastMissed.shift();
    }
  }
}
