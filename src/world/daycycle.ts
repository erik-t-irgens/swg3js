import * as THREE from 'three';
import { planetPhase } from './dayPhase.ts';
import { GAME_DAY_SECONDS, dayTune, registerDay, setDayNote, sharedClock } from './sharedClock.ts';
import type { SkyMotion } from '../sky/system/skyMotion.ts';

/** The client's day: the clock runs 06:00 to 06:00, and the first 70% of it is daylight. */
const DAY_NIGHT_SPLIT = 0.7;
/** The client pitches its main light 22.5 degrees off the vertical before sweeping it: the sun's peak elevation. */
const SWG_LIGHT_ELEVATION = THREE.MathUtils.degToRad(90 - 22.5);

/** What the head-up display says while the day is not the shared clock's (kept strings, never built per frame). */
const DAY_HELD_NOTE = 'Time of day set from the console';
const DAY_FAST_NOTE = 'Day running fast';

/**
 * Where a planet's day sits against the shared clock, in days. Invented, and worked out from the
 * planet's own sun (its azimuth and its peak elevation, the two numbers the day is ever told about
 * a planet) so that it is the same number in every browser without anybody having to carry it: the
 * same planet is at the same hour for everyone, and the planets are not all at noon together. The
 * arithmetic and its chosen salt are `dayPhase.ts`'s, which the server reads too, so the hour a story
 * asks about on the server is the hour this sky is drawn at; the console's spread is this side's alone.
 */
export function phaseFor(azimuth: number, maxElevation: number): number {
  return planetPhase(azimuth, maxElevation, dayTune.phaseSpread);
}

/** Time of day in [0, 1): 0 is midnight, 0.5 is noon. */
export class DayCycle {
  time = 0.36;
  /** The whole day, in seconds: the game's own (`GAME_DAY_SECONDS`), a server's own, or `__debug.day({ length })` with none. */
  dayLengthSeconds = GAME_DAY_SECONDS;
  /** This planet's place in the shared day, in days. */
  phase = 0;
  /**
   * The time was set by hand (the console's `__debug.time`, the room air's sun aiming): the shared
   * clock stops driving the day until `__sharedDay({ release: true })`, exactly as the weather's
   * own console clock takes the weather out of the schedule until it is handed back.
   */
  held = false;
  /** The fast-forward key is down: the day is not the shared one while it is. */
  fast = false;
  /**
   * The day stands still: the creator's hour slider has it (`PlaceBar`), so the hour a face is being
   * chosen at is the hour that was picked and the sky does not walk off it. Nothing moves the time
   * but a hand while it is set, and it follows no shared clock either. Only the creator sets it, and
   * leaving the creator (`App.hideScene`) clears it: a pause carried into a played world would stop
   * that world's day and take it off the clock everybody else shares.
   */
  paused = false;
  /**
   * The sky's one time (the GPU port's pass 2, wave 1, the design's 2.11): the day counted unbroken, in days, its
   * fraction always `time`. It moves with the time by the same step or ease each update, never by a whole day where the
   * clock's day turns over (at midnight, or at the client's 06:00), so whatever reads the sky's moments in days (the
   * moons' phases, wave 5) never jumps. Where the time is taken outright from the shared clock it is the shared clock's
   * own unfloored count (`SharedClock.dayCountIn`), so two browsers sharing a server share it to the day; with no server
   * it begins at the time and runs on. A time written by hand moves it the shorter way round. Any day length works: it
   * counts days, not seconds.
   */
  count = 0.36;
  /** Kept for the shared clock's count (`dayCountIn` writes it; read only where the time is taken outright). */
  private readonly countIn = { shared: 0.5, wall: 0.5 };
  /** What the last update left, so a write from anywhere else is noticed as a write. */
  private lastTime = 0.36;
  /** The wall clock at the last update, which is how a gap in the frames is told from a slow one. */
  private lastWallAt = 0;
  private noteNow = '';
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly moonDir = new THREE.Vector3(0, -1, 0);
  /** Direction to whichever body lights the world now: the sun by day, the moon by night. */
  readonly lightDir = new THREE.Vector3(0, 1, 0);
  /** True while the planet's own sky drives the light: the sun then follows the client's path. */
  swg = false;
  /** A fixed direction the light comes from (space: the zone's own main light), overriding the sun's arc. */
  fixed: THREE.Vector3 | null = null;
  /** 0 at night, 1 in full daylight. */
  daylight = 1;
  /** Peaks when the sun sits on the horizon. */
  sunset = 0;
  /**
   * Pass 2, wave 5 (maker S): the star system the owner applied for this world (`src/sky/system/skyMotion.ts`, set by the world
   * behind its loading screen through `follow`), or null: today's day exactly, every line below as it was. Under a system of
   * version 2 the world keeps its own day (its length and its place in the shared day the system's, the clock's server anchor
   * never read, the wall clock followed even with no server, so its hour and its moons stand on the one real clock), and the
   * sun, the night body and the day's words are where the system puts them; under one of version 1 the day is the game's own
   * and the system places the bodies and the night light alone. The motion is moved here, once an update, from the unbroken
   * count (`count`): the design's one sky time.
   */
  motion: SkyMotion | null = null;

  private azimuth: number;
  private maxElevation: number;

  // Written out rather than declared in the argument list: node's own type stripping, which is what
  // runs the tests, refuses a parameter property, and the day's arithmetic is tested there.
  constructor(azimuth: number, maxElevation: number) {
    this.azimuth = azimuth;
    this.maxElevation = maxElevation;
    this.phase = phaseFor(azimuth, maxElevation);
    registerDay(this);
  }

  configure(azimuth: number, maxElevation: number): void {
    this.azimuth = azimuth;
    this.maxElevation = maxElevation;
    this.phase = phaseFor(azimuth, maxElevation);
  }

  /**
   * Pass 2, wave 5 (maker S): follow a world's applied star system, or none (null: today's day). Called behind the loading
   * screen, before the arrival's first update, which then takes the world's own day outright.
   */
  follow(motion: SkyMotion | null): void {
    if (motion === this.motion) return;
    this.motion = motion;
    // The next update takes the day outright (as after a gap in the frames): a day that changed its length and its place in
    // the shared day must not be eased across to it in view. And its unbroken count takes the new day's whole days even
    // where the time is held by hand (`recount`): a count carried over from another world's day, in that day's units, would
    // put the new world's moons whole days from the real clock.
    this.lastWallAt = 0;
    this.recount = true;
  }
  /** The count's whole days are taken from the day's own clock at the next update (a new world's day: `follow`). */
  private recount = false;

  /** The day's whole length now, in seconds: a system's own (pass 2, wave 5), else `dayLengthSeconds`. */
  get lengthNow(): number {
    const m = this.motion;
    return m !== null && m.ownsDay ? m.lengthSeconds : this.dayLengthSeconds;
  }

  /**
   * Hand the day back to the shared clock after the console has moved it: walked home by the shorter way at `catchUp` times the
   * day's rate. `outright` (the cloud lab's close, whose hour was its own and never the world's): the next update takes the shared
   * time at once, as after a loading screen, so the lab's sun is not seen running home across the sky for a minute or more.
   */
  release(outright = false): void {
    this.held = false;
    this.lastTime = this.time;
    if (outright) this.lastWallAt = 0;
    this.tellNote();
  }

  update(dt: number, fast: boolean): void {
    // Somebody wrote the time between updates: the console, or the room air hunting for the hour
    // its doorway faces the sun. Whoever did it meant it, so the shared clock lets go until it is
    // handed back, the same bargain the weather's own console clock strikes.
    if (this.time !== this.lastTime) {
      this.held = true;
      // The sky's count follows a hand's write the shorter way round (`count`).
      let d = this.time - this.lastTime;
      d -= Math.floor(d + 0.5);
      this.count += d;
    }
    this.fast = fast;
    // How long the frames have been away, which is not `dt`: the loop clamps its step to a
    // twentieth of a second, so a tab hidden for two minutes comes back with a step of 0.05 and two
    // minutes of wall clock behind it, and so does the first frame after a loading screen. Nothing
    // was on the screen in that gap, so the day is put right outright there and walked on every
    // ordinary frame -- including the frame a server is first heard from, which is drawn like any
    // other. One read of the wall clock a frame, nothing allocated, and nothing read when there is
    // no server to follow.
    const wallNow = sharedClock.wall();
    const away = (wallNow - this.lastWallAt) / 1000 - Math.max(0, dt);
    const stopped = this.lastWallAt === 0 || away > dayTune.gapSeconds;
    this.lastWallAt = wallNow;
    // Pass 2, wave 5 (maker S): a world under its applied star system keeps its own day (`follow`); else, as it was.
    const motion = this.motion;
    const own = motion !== null && motion.ownsDay;
    const shared = this.held || fast || this.paused ? null : own ? sharedClock.ownTimeOfDay(motion) : sharedClock.timeOfDay(this.dayLengthSeconds, this.phase);
    // Paused, the step is nought: the time is whatever was last written, and stays it.
    // The fast-forward key runs a whole day in `dayTune.fastDaySeconds` whatever the day's length.
    const step = this.paused ? 0 : fast ? dt / dayTune.fastDaySeconds : dt / (own ? motion.lengthSeconds : this.dayLengthSeconds);
    // How far the time moved this update, in days, for the sky's unbroken count; or taken outright.
    let advance = 0;
    let outright = false;
    if (shared === null) {
      this.time = (this.time + step) % 1;
      advance = step;
    } else if (!(dt > 0) || stopped) {
      // No time passed, or none of it was drawn: the world is being set up behind a loading screen,
      // an arrival is asking what the sky looks like, or the frames have been away. The right
      // answer is the shared one outright -- easing it would put the wrong sky on the first frame
      // after the screen, and nobody can have seen the sun move to it.
      this.time = shared;
      outright = true;
    } else {
      let err = shared - this.time;
      err -= Math.floor(err + 0.5);
      let move: number;
      if (Math.abs(err) >= dayTune.snapAt) {
        // A correction rather than a drift: a first connect while playing, or the fast-forward key
        // let go. It is made by the shorter way round at `catchUp` times the day's own rate, which
        // is visible and over in seconds. Racing forward through a whole night instead, to keep the
        // sun from ever winding back, would take four times as long and be four times as strange.
        const most = step * dayTune.catchUp;
        move = Math.max(-most, Math.min(most, err));
      } else {
        // A drift: `err` is the whole way to the shared time, so moving by it lands on it, held
        // between a quarter of the day's own rate and `easeMax` times it. The sun hurries when it
        // is behind and dawdles when it is ahead, never stands still and never runs backwards.
        // Once it is there, `err` is one step every frame, which is the day's own rate again.
        move = Math.max(step * dayTune.minRate, Math.min(step * dayTune.easeMax, err));
      }
      this.time = (this.time + move) % 1;
      advance = move;
    }
    if (this.time < 0) this.time += 1;
    // The sky's count: its fraction the time exactly, its whole days the nearest to where it would have walked to (or,
    // taken outright, to the shared clock's own count), so it never turns over with the clock's day.
    if (outright || this.recount) {
      this.recount = false;
      if (own) sharedClock.ownDayCountIn(motion, this.countIn);
      else sharedClock.dayCountIn(this, this.countIn);
      const c = this.countIn.shared;
      this.count = this.time + Math.round((c === c ? c : this.count) - this.time);
    } else this.count = this.time + Math.round(this.count + advance - this.time);
    this.lastTime = this.time;
    this.tellNote();
    const a = (this.time - 0.25) * Math.PI * 2;
    const k = Math.max(0.35, Math.sin(this.maxElevation));
    this.sunDir.set(Math.cos(a) * Math.sin(this.azimuth), Math.sin(a) * k, Math.cos(a) * Math.cos(this.azimuth)).normalize();
    this.moonDir.copy(this.sunDir).negate();
    this.moonDir.x += 0.25;
    this.moonDir.normalize();
    const y = this.sunDir.y;
    this.daylight = THREE.MathUtils.smoothstep(y, -0.1, 0.22);
    this.sunset = Math.exp(-Math.abs(y) * 9) * (y > -0.15 ? 1 : 0);
    if (this.fixed) {
      this.lightDir.copy(this.fixed).normalize();
      this.sunDir.copy(this.lightDir);
      this.moonDir.copy(this.lightDir).negate();
      this.daylight = 1;
      this.sunset = 0;
    } else if (this.swg) {
      // The client pitches its light 67.5 degrees, then yaws it half a turn per day and half a
      // turn per night about the pitched frame: the sun rises on the horizon, peaks at 67.5
      // degrees at midday and sets on the far side, and the moon follows the same arc by night.
      const n = this.normalized;
      const yaw = (n < 0.5 ? -Math.PI / 2 : -Math.PI * 1.5) + n * Math.PI * 2;
      const sp = Math.sin(SWG_LIGHT_ELEVATION);
      const cp = Math.cos(SWG_LIGHT_ELEVATION);
      this.lightDir.set(Math.sin(yaw), Math.cos(yaw) * sp, -Math.cos(yaw) * cp).normalize();
      if (this.isDay) {
        this.sunDir.copy(this.lightDir);
        this.moonDir.copy(this.lightDir).negate();
      } else {
        this.moonDir.copy(this.lightDir);
        this.sunDir.copy(this.lightDir).negate();
      }
      const r = this.ratio;
      this.daylight = r < DAY_NIGHT_SPLIT ? 1 - THREE.MathUtils.smoothstep(r, DAY_NIGHT_SPLIT - 0.04, DAY_NIGHT_SPLIT) : THREE.MathUtils.smoothstep(r, 0.96, 1);
      this.sunset = 0;
    } else {
      this.lightDir.copy(this.sunDir.y > 0.02 ? this.sunDir : this.moonDir);
    }
    // Pass 2, wave 5 (maker S): under an applied system the sky's one time moves it, and its sun and night body stand where it
    // puts them (version 2 the day's words too; version 1 keeps the game's day and takes the system's night body). Space's
    // fixed light wins, as above.
    if (motion !== null && !this.fixed) this.fromMotion(motion);
  }

  /**
   * The day from the system's motion, after the time and the unbroken count are set (pass 2, wave 5): the motion moved to the
   * count, then the sun, the night body, the light and the daylight written field by field. Allocates nothing.
   */
  private fromMotion(m: SkyMotion): void {
    m.at(this);
    const n = m.nightDir;
    const up = m.nightJ >= 0;
    this.moonDir.x = n.x;
    this.moonDir.y = n.y;
    this.moonDir.z = n.z;
    if (m.ownsDay) {
      const s = m.sun;
      this.sunDir.x = s.x;
      this.sunDir.y = s.y;
      this.sunDir.z = s.z;
      const day = m.isDay || !up;
      this.lightDir.x = day ? s.x : n.x;
      this.lightDir.y = day ? s.y : n.y;
      this.lightDir.z = day ? s.z : n.z;
      // The non-SWG path's daylight from the sun's height (a smoothstep from -0.1 to 0.22), the system's eclipses taken off.
      const y = s.y;
      let k = (y + 0.1) / 0.32;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      this.daylight = k * k * (3 - 2 * k) * m.daylight;
      this.sunset = y > -0.15 ? Math.exp(-(y < 0 ? -y : y) * 9) : 0;
    } else {
      // The game's day: SWG's path as above; by night the light is the system's brightest body where one is up.
      if (!this.isDay && up) {
        this.lightDir.x = n.x;
        this.lightDir.y = n.y;
        this.lightDir.z = n.z;
      }
      this.daylight *= m.daylight;
    }
  }

  /**
   * The head-up display's line while the day is not the shared clock's. Two constant strings, and
   * the one in force is swapped only when the state changes: asking costs nothing every frame.
   */
  private tellNote(): void {
    const want = !sharedClock.shared ? '' : this.held ? DAY_HELD_NOTE : this.fast ? DAY_FAST_NOTE : '';
    if (want === this.noteNow) return;
    this.noteNow = want;
    setDayNote(want);
  }

  /** The client's time ratio: 0 at 06:00, wrapping at the next 06:00 (under an applied system's own day, from where its sun is). */
  get ratio(): number {
    const m = this.motion;
    if (m !== null && m.ownsDay) return m.ratio;
    return (this.time - 0.25 + 1) % 1;
  }

  get isDay(): boolean {
    const m = this.motion;
    if (m !== null && m.ownsDay) return m.isDay;
    return this.ratio < DAY_NIGHT_SPLIT;
  }

  /**
   * Day stretched over [0, 0.5) and night over [0.5, 1), which is how the client indexes its colour ramps (pass 2, wave 5: under
   * an applied system's own day, SWG's light time from where its casting sun really is, `system.js`' `day.normalized`).
   */
  get normalized(): number {
    const m = this.motion;
    if (m !== null && m.ownsDay) return m.normalized;
    const r = this.ratio;
    const n = r < DAY_NIGHT_SPLIT ? 0.5 * (r / DAY_NIGHT_SPLIT) : 0.5 + 0.5 * ((r - DAY_NIGHT_SPLIT) / (1 - DAY_NIGHT_SPLIT));
    return n >= 1 ? 0 : n;
  }

  /** Column of the 256-entry colour ramps for this moment. */
  get colorIndex(): number {
    return THREE.MathUtils.clamp(Math.floor(256 * this.normalized), 0, 255);
  }

  clock(): string {
    const mins = Math.floor(this.time * 24 * 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }
}
