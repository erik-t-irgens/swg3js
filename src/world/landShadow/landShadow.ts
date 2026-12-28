// A world's own long shadows, the world's side: its land and its landmarks laid out for the walk, the rounds kept going as the light
// moves, and the frame's numbers handed to everything lit (`LAND_U`). The rules are `landRules.ts`, the card's half
// `src/core/gpu/landShadowGpu.ts` (reached through the runtime, so nothing of it is loaded where the game does not draw on WebGPU).
//
// Where nothing stands (a world with no far ground, space) every light's share is nought: the lit programs take one look at that
// number and read nothing.
import { LandBlockers, blockersApart, type CellRect } from './landBlockers.ts';
import { LandHeights, type LandSource } from './landHeights.ts';
import { COARSE_CELLS, JOIN_FROM, JOIN_WHOLE, LAND_SHADOW_TUNE, LAND_U, LandLights, LandRounds, SUN_WIDE, landSheets, landShadowVersion } from './landRules.ts';
import type { BlockerAnswer, BlockerAsk, StandingModel } from './stampBlockers.ts';

/** The card's half, as the world asks it (`LandShadowCard`). */
export interface LandCard {
  /** Whether the walk is built and can be sent. */
  readonly ready: boolean;
  /** A world's heights, and room for the answers of `lights` lights. */
  stand(h: LandHeights, lights: number): Promise<void>;
  /** The land let go: nobody is told of it any more. */
  leave(): void;
  /** What was laid again since the last time, taken to the card. */
  heights(h: LandHeights): void;
  /** This frame's share of the round sent. */
  send(r: LandRounds, h: LandHeights): void;
  readonly stats: Readonly<Record<string, number>>;
}

interface Way {
  x: number;
  y: number;
  z: number;
}
/** What a frame is told, written in place by the world: fields and never arguments, for a fraction handed across is a number made. */
export class LandFrame {
  /** The page's clock, milliseconds. */
  now = 0.5;
  /** How dark a shadow is drawn now, and how far into the view the near shadow maps reach; nought with none. */
  strength = 0.5;
  nearReach = 0.5;
  /** Whether the world's second sun is over the horizon and lights it. */
  secondUp = false;
  /** Whether a loading screen stands over the world: its land is then laid out once, when what stands on it has been read. */
  behindScreen = false;
  /** The eye the frame is drawn from, the way toward the light that casts, and toward the second sun: the world's own, looked at and never written. */
  eye: Readonly<Way> = { x: 0, y: 0, z: 0 };
  readonly light: Readonly<Way>;
  readonly second: Readonly<Way>;
  constructor(light: Readonly<Way>, second: Readonly<Way>) {
    this.now = 0;
    this.strength = 0;
    this.nearReach = 0;
    this.light = light;
    this.second = second;
  }
}

/** The dials rest this long before the heights are laid again under them, milliseconds: a slider being drawn along moves them at every step. */
const DIALS_REST = 250;
/** The longest step a frame counts for, milliseconds: past it the page was away, and nobody saw the light move. */
const STEP_MOST = 100;
/** Landmarks that came or went over more than this share of the playable land's cells: laying the whole again costs no more. */
const RELAY_MOST = 1 / 8;

export class LandShadow {
  readonly card: LandCard;
  readonly rounds = new LandRounds();
  private readonly lights = new LandLights();
  private heights: LandHeights | null = null;
  private land: LandSource | null = null;
  private blockers: LandBlockers | null = null;
  /** Whether the heights have been laid out at all since this land stood. */
  private laid = false;
  private worker: Worker | null = null;
  /** Who waits for the worker's answer. */
  private waits: ((a: BlockerAnswer | null) => void) | null = null;
  private asked = 0;
  private suns = 1;
  /** Each answer's own lowest height and range: the heights may be laid over others before the next answer shows. */
  private readonly low = new Float64Array(2);
  private readonly range = new Float64Array(2);
  private began = 0;
  private lastNow = 0.5;
  private dials = landShadowVersion();
  private dialsAt = 0.5;
  private readonly moved: { x0: number; z0: number; x1: number; z1: number }[] = [];
  /** What the world's own came to, for the console. */
  readonly stats = { layMs: 0, landmarks: 0, landmarkCells: 0, landmarkMB: 0, landmarkMs: 0, landmarkReadMB: 0, landmarksUnread: [] as string[], relaid: 0 };

  constructor(card: LandCard) {
    this.card = card;
    this.lastNow = 0;
    this.dialsAt = 0;
  }

  /** Whether a world's land stands here. */
  get standing(): boolean {
    return this.heights !== null;
  }

  /** Whether the land standing here has no answer yet: what its loading screen waits for. */
  get waiting(): boolean {
    return this.heights !== null && !this.rounds.valid;
  }

  /**
   * A world's land taken behind its loading screen, `suns` lights to answer for, `cells` a side of the playable land. Its heights are
   * laid out with the landmarks once those are read (`landmarks`), or by the first that needs them: `whole`, or a frame in play.
   */
  async stand(land: LandSource, suns: number, cells: number): Promise<void> {
    this.drop();
    const h = new LandHeights(landSheets(land, land.centre, cells));
    this.land = land;
    this.heights = h;
    this.suns = suns;
    this.lights.count = suns;
    this.dials = landShadowVersion();
    this.stats.relaid = 0;
    this.laid = false;
    const s = h.sheets;
    this.rounds.reset((s.fine.n + COARSE_CELLS) * suns, s.fine.cell);
    await this.card.stand(h, suns);
  }

  /** Everything let go: every light comes through whole from the next frame on. */
  drop(): void {
    this.asked++;
    this.stopReading();
    this.heights = null;
    this.land = null;
    this.blockers = null;
    this.tell(null);
    this.moved.length = 0;
    this.rounds.reset(0, 1);
    this.card.leave();
    LAND_U.suns[0].a.w = 0;
    LAND_U.suns[1].a.w = 0;
  }

  /**
   * What stands on this land that is big enough to be seen across it, read and stamped off the page's thread and then laid on the
   * heights. Asked again where something big is put down or taken up; the last ask alone is taken.
   */
  async landmarks(models: StandingModel[]): Promise<void> {
    const h = this.heights;
    if (!h) return;
    const id = ++this.asked;
    this.stopReading();
    const answer = models.length ? await this.read({ sheet: h.sheets.fine, models }) : null;
    if (id !== this.asked || this.heights !== h) return;
    this.stopReading();
    if (answer === null && models.length) return;
    this.take(answer);
  }

  /** The worker let go; whoever still waits for its answer is told there is none. */
  private stopReading(): void {
    this.worker?.terminate();
    this.worker = null;
    this.waits?.(null);
    this.waits = null;
  }

  private read(ask: BlockerAsk): Promise<BlockerAnswer | null> {
    return new Promise((resolve) => {
      this.waits = resolve;
      let w: Worker;
      try {
        w = new Worker(new URL('./landBlockerWorker.ts', import.meta.url), { type: 'module' });
      } catch (err) {
        console.warn(`land shadow: no worker to read the landmarks in, the land alone shades (${String(err)})`);
        resolve(null);
        return;
      }
      this.worker = w;
      w.onmessage = (e: MessageEvent<BlockerAnswer>) => resolve(e.data);
      w.onerror = (e: ErrorEvent) => {
        e.preventDefault?.();
        console.warn(`land shadow: the landmarks could not be read, the land alone shades (${e.message})`);
        resolve(null);
      };
      w.postMessage(ask);
    });
  }

  /** The landmarks as read (null for none), laid on the heights: where they were laid before, only under those that came or went. */
  take(a: BlockerAnswer | null): void {
    const before = this.blockers;
    this.blockers = a ? LandBlockers.of(a.parts) : null;
    this.tell(a);
    if (!this.laid) this.lay();
    else if (LAND_SHADOW_TUNE.landmarks && this.heights && this.land) this.layMoved(this.heights, this.land, blockersApart(before, this.blockers));
  }

  /** What the landmarks laid now came to, for the console: none of them until this land's own are read. */
  private tell(a: BlockerAnswer | null): void {
    const s = this.stats;
    s.landmarks = this.blockers?.count ?? 0;
    s.landmarkCells = this.blockers?.cells ?? 0;
    s.landmarkMB = (this.blockers?.bytes ?? 0) / 1048576;
    s.landmarkMs = a?.ms ?? 0;
    s.landmarkReadMB = (a?.bytes ?? 0) / 1048576;
    s.landmarksUnread = a?.failed ?? [];
  }

  /** The whole list of heights laid again. */
  private lay(): void {
    const h = this.heights;
    const land = this.land;
    if (!h || !land) return;
    const t = performance.now();
    h.lay(land, LAND_SHADOW_TUNE.landmarks ? this.blockers : null, LAND_SHADOW_TUNE.least);
    this.laid = true;
    this.moved.length = 0;
    this.rounds.landMoved(true);
    this.stats.relaid++;
    this.stats.layMs = performance.now() - t;
  }

  /** The land's heights moved between two corners, in the game's data's frame (the far ground's own word): the shade over it follows. */
  landMoved(x0: number, z0: number, x1: number, z1: number): void {
    if (this.heights) this.moved.push({ x0, z0, x1, z1 });
  }

  /** What was moved since the last frame, and the squares of `cells`, laid again cell by cell. An edit's work. */
  private layMoved(h: LandHeights, land: LandSource, cells: readonly CellRect[] = []): void {
    if (!this.moved.length && !cells.length) return;
    const s = h.sheets.fine;
    const t = performance.now();
    const blockers = LAND_SHADOW_TUNE.landmarks ? this.blockers : null;
    let area = 0;
    for (const c of cells) area += (c.i1 - c.i0 + 1) * (c.j1 - c.j0 + 1);
    let held = area <= s.n * s.n * RELAY_MOST;
    for (const c of cells) held = held && h.layRect(land, blockers, LAND_SHADOW_TUNE.least, c);
    for (const m of this.moved) {
      // The data's x runs the other way from the game's; a cell reads its four samples, so one more all round.
      const i0 = Math.floor((land.centre.x - m.x1 - s.x0) / s.cell) - 1;
      const i1 = Math.floor((land.centre.x - m.x0 - s.x0) / s.cell) + 1;
      const j0 = Math.floor((m.z0 - land.centre.z - s.z0) / s.cell) - 1;
      const j1 = Math.floor((m.z1 - land.centre.z - s.z0) / s.cell) + 1;
      held = held && h.layRect(land, blockers, LAND_SHADOW_TUNE.least, { i0, j0, i1, j1 });
    }
    this.moved.length = 0;
    if (!held) return this.lay();
    this.rounds.landMoved(false);
    this.stats.layMs = performance.now() - t;
  }

  /** The whole answer worked at once and shown, behind a screen, for the light as it stands. */
  whole(f: LandFrame): void {
    const h = this.heights;
    if (!h || !this.land || !this.card.ready) return;
    if (!this.laid) this.lay();
    else this.layMoved(h, this.land);
    this.look(f);
    this.rounds.whole(this.lights);
    this.begin(h);
    this.card.heights(h);
    this.card.send(this.rounds, h);
  }

  private look(f: LandFrame): void {
    const l = this.lights;
    l.x[0] = f.light.x;
    l.y[0] = f.light.y;
    l.z[0] = f.light.z;
    l.x[1] = f.second.x;
    l.y[1] = f.second.y;
    l.z[1] = f.second.z;
  }

  private begin(h: LandHeights): void {
    this.began = this.rounds.begun;
    this.low[this.rounds.into] = h.low;
    this.range[this.rounds.into] = h.range;
  }

  /** A frame, once the eye and the light stand where they are drawn from: the round's share of work sent, and the numbers written. */
  frame(f: LandFrame): void {
    const h = this.heights;
    if (h === null || this.land === null) return;
    if (!this.laid) {
      // Nothing shades yet (`drop` put every share at nought). A screen's own work goes on; in play what the reading has not brought is
      // not waited for.
      if (f.behindScreen) return;
      this.lay();
    }
    const r = this.rounds;
    if (this.dials !== landShadowVersion()) {
      this.dials = landShadowVersion();
      this.dialsAt = f.now;
    }
    if (this.dialsAt > 0 && f.now - this.dialsAt > DIALS_REST) {
      this.dialsAt = 0;
      this.lay();
    }
    if (this.moved.length > 0) this.layMoved(h, this.land);
    const drawn = LAND_SHADOW_TUNE.on && f.strength > 0;
    const ms = f.now - this.lastNow;
    this.lastNow = f.now;
    r.dt = ms > 0 ? (ms < STEP_MOST ? ms / 1000 : STEP_MOST / 1000) : 0;
    this.look(f);
    r.step(this.lights, drawn && this.card.ready);
    if (r.begun !== this.began) this.begin(h);
    if (r.todo > 0) {
      this.card.heights(h);
      this.card.send(r, h);
    }
    this.write(f, h, drawn && r.valid);
  }

  /** The frame's numbers into the record every reader shares, field by field. */
  private write(f: LandFrame, h: LandHeights, drawn: boolean): void {
    const u = LAND_U;
    const r = this.rounds;
    const e = f.eye;
    const a = h.sheets.fine;
    const b = h.sheets.coarse;
    u.fine.x = (e.x - a.x0) / a.cell - 0.5;
    u.fine.y = (e.z - a.z0) / a.cell - 0.5;
    u.fine.z = 1 / a.cell;
    u.fine.w = a.n;
    u.coarse.x = (e.x - b.x0) / b.cell - 0.5;
    u.coarse.y = (e.z - b.z0) / b.cell - 0.5;
    u.coarse.z = 1 / b.cell;
    u.coarse.w = b.n;
    u.eye.x = e.y;
    u.eye.w = SUN_WIDE * LAND_SHADOW_TUNE.soft;
    const now = r.shown;
    const old = 1 - now;
    u.base.x = this.low[old];
    u.base.y = this.range[old];
    u.base.z = this.low[now];
    u.base.w = this.range[now];
    u.turn.x = old * this.suns;
    u.turn.y = now * this.suns;
    u.turn.z = r.taken;
    u.join.x = f.nearReach * JOIN_FROM;
    u.join.y = f.nearReach > 0 ? f.nearReach * JOIN_WHOLE : 1;
    for (let i = 0; i < 2; i++) {
      const s = u.suns[i];
      if (!drawn || (i === 1 && (this.suns < 2 || !f.secondUp))) {
        s.a.w = 0;
        continue;
      }
      r.wayOf(this.lights, i);
      s.a.x = r.way[0];
      s.a.y = r.way[1];
      s.a.z = r.way[2];
      s.a.w = f.strength;
      s.b.x = r.slope[old * 2 + i];
      s.b.y = r.slope[now * 2 + i];
    }
  }

  /** What stands and what it is about, for the console. */
  report(): Record<string, unknown> {
    const h = this.heights;
    const r = this.rounds;
    return {
      standing: h !== null,
      drawn: LAND_U.suns.map((s) => Number(s.a.w.toFixed(3))),
      cells: h ? { land: h.sheets.fine.n, metres: Number(h.sheets.fine.cell.toFixed(2)), beyond: h.sheets.coarse.n, beyondMetres: h.sheets.coarse.cell } : null,
      suns: this.suns,
      doing: r.doing,
      rounds: { begun: r.begun, finished: r.finished, taken: Number(r.taken.toFixed(3)) },
      tune: { ...LAND_SHADOW_TUNE },
      ...this.stats,
      card: { ready: this.card.ready, ...this.card.stats },
    };
  }
}
