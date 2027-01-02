// "Guide me there": what you are being led to, kept until you are there or stop it. The map window starts and stops it, the
// round map and the window draw a dashed line to it, and its mark stands in the world. Where it stands is asked again a few
// times a second, since somebody in your group walks about and a ride can be wrecked; when it is over is `mapRules.ts`' to
// say. On another world it waits, and it is not kept over leaving the game.
//
// Pure: the game is asked through `GuideDeps`. Nothing is made while it stands. Rule for this file (node runs it with type
// stripping): every value import with its `.ts`.

import { farOf, guideEnds, guideWords, type GuideNow, type MapThing, type MapYou, type ThingKind } from './mapRules.ts';

/** What is asked about a thing that can move or go: where it is now, written into `out`, or that it is gone. */
export type GuideFind = (key: string, kind: ThingKind, out: { x: number; y: number; z: number }) => 'here' | 'gone';

export interface GuideDeps {
  /** The world you are on, by the key its waypoints are kept under; '' for none. */
  world(): string;
  /** Where you are, in the map's frame: a record the game keeps and fills. */
  you(): MapYou;
  /** Metres over the ground, or NaN where that says nothing. */
  up(): number;
  find: GuideFind;
  /**
   * When a waypoint, your own or a job's, may next be said to be reached: as you come to it, for 0, however near you stand now; else only
   * once you have been well further off than these metres, since its arrival has been said already.
   */
  arrival(key: string, from: number): void;
  say(text: string): void;
  /** It began or ended: whoever shows it looks at once. Not for somebody who moves, or a fast ship would have that done every frame. */
  changed(): void;
}

export interface GuideTo {
  /** The thing itself, its place kept up to date. */
  readonly thing: MapThing;
  readonly world: string;
  readonly worldName: string;
}

/** The kinds that can move, or be gone from one moment to the next. */
const LIVE: ReadonlySet<ThingKind> = new Set<ThingKind>(['mate', 'ride', 'ship', 'waypoint', 'job']);
/** And those that are gone the moment you leave their world: a ride goes with it, and somebody you left behind is not waiting. */
const LEFT: ReadonlySet<ThingKind> = new Set<ThingKind>(['mate', 'ride', 'ship']);
/** How many looks in a row somebody in the group may be missing before they count as gone: a line that drops is back in seconds. */
const MISSING_LOOKS = 40;

export class MapGuide {
  to: GuideTo | null = null;
  private readonly deps: GuideDeps;
  private readonly at = { x: 0.5, y: 0.5, z: 0.5 };
  private readonly was = { x: Number.NaN, z: Number.NaN };
  private readonly now: GuideNow;
  /** A waypoint reached since the last look. */
  private reachedKey = '';
  private missing = 0;

  constructor(deps: GuideDeps) {
    this.deps = deps;
    this.now = { you: { x: 0.5, y: 0.5, z: 0.5, space: false }, up: Number.NaN, step: 0.5, here: false, gone: false, reached: false };
  }

  /** The key of what it leads to, or ''. */
  get key(): string {
    return this.to?.thing.key ?? '';
  }

  /** Whether it leads somewhere on the world you are on, so there is something to draw. */
  get here(): boolean {
    return !!this.to && this.to.world === this.deps.world();
  }

  start(thing: MapThing, world: string, worldName: string): void {
    this.to = { thing: { ...thing }, world, worldName };
    this.was.x = Number.NaN;
    this.reachedKey = '';
    this.missing = 0;
    // Its own word ends this guide, and one begun from a few steps away would otherwise wait for you to walk off first.
    if (thing.kind === 'waypoint' || thing.kind === 'job') this.deps.arrival(thing.key, 0);
    this.deps.changed();
  }

  /** Stopped: by its button, or by leaving the game. Says nothing. */
  stop(): void {
    if (!this.to) return;
    this.to = null;
    this.deps.changed();
  }

  /** A waypoint was reached: your own, as the message line says, or a job's. */
  reached(key: string): void {
    this.reachedKey = key;
  }

  /** One look, a few times a second. */
  step(): void {
    const g = this.to;
    if (!g) return;
    const t = g.thing;
    const n = this.now;
    n.here = this.here;
    n.gone = false;
    if (!n.here) n.gone = LEFT.has(t.kind) && this.deps.world() !== '';
    else if (LIVE.has(t.kind)) {
      const seen = this.deps.find(t.key, t.kind, this.at) === 'here';
      this.missing = seen ? 0 : this.missing + 1;
      n.gone = !seen && (t.kind !== 'mate' || this.missing > MISSING_LOOKS);
      if (seen) {
        t.x = this.at.x;
        t.y = this.at.y;
        t.z = this.at.z;
      }
    }
    n.you = this.deps.you();
    n.up = this.deps.up();
    const dx = n.you.x - this.was.x;
    const dz = n.you.z - this.was.z;
    n.step = this.was.x === this.was.x ? Math.sqrt(dx * dx + dz * dz) : 0;
    this.was.x = n.you.x;
    this.was.z = n.you.z;
    n.reached = this.reachedKey === t.key;
    this.reachedKey = '';
    const end = guideEnds(t, n);
    if (!end) return;
    this.to = null;
    const words = guideWords(t, end, n.reached);
    if (words) this.deps.say(words);
    if (words && end === 'there' && t.kind === 'waypoint') this.deps.arrival(t.key, farOf(t, n.you));
    this.deps.changed();
  }
}
