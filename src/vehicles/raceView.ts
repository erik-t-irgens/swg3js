// The race view (the design's §5.12): what the mouse steers and where the camera stands while a pod, or a bike in
// racing mode, is ridden. The owner asked for "something between" the orbit and a chase: the mouse still steers, but
// it moves a heading target that never leads the nose by more than `steerLead`, and the hull turns toward it at its own
// maximum turn rate, so a flick of the mouse turns the pod a third of a right angle and no more, the same at every
// frame rate, and mouse moved faster than the pod can turn is thrown away. The camera is the orbit's own geometry with
// its yaw written from here: it trails the hull, leaning into the turn by a share of the lead, keeps the mouse's own
// pitch, stands further out and sees wider as the speed nears the ceiling, and lifts its focus over the pods' cockpits
// as they stand up and sit down at every start and stop. First person is the pilot's own eyes, with no ease (the game
// places it, `main.ts`); the widening reaches it too.
//
// Pure, so node runs it (`tools/swg/tests/raceView.test.ts`): the arithmetic here, the camera and the physics in the game.
// The seated eye, the first person's turn and the blocker are here too, written over the objects the game hands them,
// so the test runs the very lines the game does.
import type { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { STOCK_SHAPE } from './podShape.ts';

/** What the race view keeps from frame to frame. Made once (`newRaceView`), written in place. */
export interface RaceViewState {
  /** Whether the race view had the camera last frame: the frame it takes over starts from the orbit as it stands. */
  on: boolean;
  /** The heading target (rad), NaN while there is none (Alt looking round): a number always, so writing it makes nothing. */
  target: number;
  /** The view's yaw (the orbit's convention, the hull's heading plus π), eased. */
  yaw: number;
  /** The distance's pull out with speed (1 at rest), eased. */
  pull: number;
  /** The third person's focus height in the hull's frame, eased. */
  focusY: number;
  /** The widening at speed (degrees), eased, and the widening the cascades were last fitted at. */
  fov: number;
  fitFov: number;
  /** What blocks the view: the clearance it is let out to, eased out and taken in at once (Infinity while clear). */
  clear: number;
  /** The grip handling's: the keys steered last, and their turn has not died away yet. */
  keysWere: boolean;
}

export function newRaceView(): RaceViewState {
  // Every number a fraction first, so each field holds a number of its own and a frame writes it in place; then its start.
  const st = { on: false, target: Number.NaN, yaw: Math.PI, pull: 1.5, focusY: 0.5, fov: 0.5, fitFov: 0.5, clear: Infinity, keysWere: false };
  st.pull = 1;
  st.focusY = 0;
  st.fov = 0;
  st.fitFov = 0;
  return st;
}

/** What a frame of the race view is handed. */
export interface RaceViewInput {
  /** The hull's heading now (rad). */
  heading: number;
  /** The mouse's sideways movement this frame (pixels; the caller spends it), and radians a pixel. */
  mouseDX: number;
  k: number;
  /** A or D steering: the target is the heading, so letting go never snaps back to an old aim. */
  keys: boolean;
  /** Alt held: the orbit looks round on its own and the target is dropped. */
  alt: boolean;
  /** The orbit's own yaw now: where a hand-over and Alt start from. */
  orbitYaw: number;
  /** The horizontal speed and the ceiling it is measured against (m/s). */
  speed: number;
  ceiling: number;
  /** The rider's seat's height in the hull's frame this frame (m). */
  seatY: number;
  /** The frame's seconds (the camera half's eases). */
  dt: number;
  /** Under the grip handling, how the hull goes: the view then points the way (`steerByWay`). Null, or left out, under the other. */
  aim?: GripAim | null;
}
/** The way the hull goes (rad), how fast that turns (rad/s), and the keys' steer still in hand (-1 to 1). */
export interface GripAim {
  way: number;
  turning: number;
  stick: number;
}

/** The numbers the race view reads (`RACE_TUNE`'s). */
export interface RaceViewTune {
  steerLead: number;
  camLag: number;
  camLook: number;
  camPull: number;
  camPullEase: number;
  pullFrom: number;
  eyeEase: number;
  fovAdd: number;
  fovFrom: number;
  fovEase: number;
  fovRefit: number;
  /** Which view from outside stands (`RACE_TUNE.chase`). */
  chase?: 'trail' | 'close';
}

/** What a frame of the race view gives back. Written in place. */
export interface RaceViewOut {
  /** The heading the drive steers toward, or NaN (Alt): the drive then steers by the keys alone. */
  target: number;
  /** The orbit's yaw to write before its update, and whether to write it (not while Alt looks round). */
  yaw: number;
  writeYaw: boolean;
  /** The distance's pull, the focus height in the hull's frame, the widening in degrees. */
  pull: number;
  focusY: number;
  speedFov: number;
  /** The cascades want fitting again: the widening moved `fovRefit` since they were last fitted. */
  refit: boolean;
  /** How far the target leads the nose (rad), and how far the view trails the hull's own back (degrees). */
  lead: number;
  trail: number;
}

export function newRaceViewOut(): RaceViewOut {
  const out = { target: Number.NaN, yaw: Math.PI, writeYaw: false, pull: 1.5, focusY: 0.5, speedFov: 0.5, refit: false, lead: 0.5, trail: 0.5 };
  out.pull = 1;
  out.focusY = 0;
  out.speedFov = 0;
  out.lead = 0;
  out.trail = 0;
  return out;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const easeK = (dt: number, tau: number): number => 1 - Math.exp(-dt / Math.max(1e-6, tau));
/** Nought under `a`, one past `b`, smooth between. */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** The distance's pull at a share of the ceiling: one under `pullFrom`, `1 + camPull` at the ceiling. */
export function pullAt(share: number, tune: Pick<RaceViewTune, 'camPull' | 'pullFrom'>): number {
  return 1 + tune.camPull * smoothstep(tune.pullFrom, 1, share);
}

/** The widening at a share of the ceiling (degrees): nought under `fovFrom`, `fovAdd` at the ceiling, straight between. */
export function fovAt(share: number, tune: Pick<RaceViewTune, 'fovAdd' | 'fovFrom'>): number {
  return tune.fovAdd * clamp((share - tune.fovFrom) / Math.max(1e-6, 1 - tune.fovFrom), 0, 1);
}

/**
 * One frame of the race view, both halves: the steering (`steerRaceView`, which the game runs where the vehicles
 * step, before the drive reads its heading) and the camera (`frameRaceView`, which the game runs where the camera is
 * placed). The frame it takes over starts from the orbit as it stands (its yaw, and the target at the orbit's own aim
 * held within the lead), so switching never turns the pod.
 *
 * Both halves take records and hand back records, and work their arithmetic out in their own bodies: a number handed
 * to a call the compiler did not build into its caller is a number made, and the view is placed every frame.
 */
export function stepRaceView(st: RaceViewState, input: RaceViewInput, tune: RaceViewTune, out: RaceViewOut): RaceViewOut {
  steerRaceView(st, input, tune, out);
  return frameRaceView(st, input, tune, out);
}

/** The frame the race view takes the camera: from the orbit as it stands, its aim held within the lead of the nose. */
function takeOver(st: RaceViewState, input: RaceViewInput, tune: RaceViewTune): void {
  if (st.on) return;
  st.on = true;
  st.yaw = input.orbitYaw;
  // `cockpitYawStep` with no mouse: the orbit's aim (its yaw plus a half turn), held within the lead of the nose.
  let d = input.orbitYaw + Math.PI - input.heading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const lead = tune.steerLead;
  st.target = input.heading + (d < -lead ? -lead : d > lead ? lead : d);
  st.focusY = input.seatY;
  st.clear = Infinity;
}

/**
 * The steering half: the target dropped while Alt looks round, the heading while the keys steer, else moved by the
 * mouse as the orbit's yaw would be and held within the lead (the ship cockpit's own rule, `cockpitYawStep`).
 */
export function steerRaceView(st: RaceViewState, input: RaceViewInput, tune: RaceViewTune, out: RaceViewOut): RaceViewOut {
  takeOver(st, input, tune);
  if (input.aim) return steerByWay(st, input, input.aim, tune, out);
  const heading = input.heading;
  if (input.alt) st.target = Number.NaN;
  else if (input.keys) st.target = heading;
  else {
    // `cockpitYawStep`, written in: from the target (the heading when there is none) less the mouse, within the lead.
    const from = Number.isNaN(st.target) ? heading : st.target;
    let d = from - input.mouseDX * input.k - heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const lead = tune.steerLead;
    st.target = heading + (d < -lead ? -lead : d > lead ? lead : d);
  }
  out.target = st.target;
  if (Number.isNaN(st.target)) out.lead = 0;
  else {
    const l = st.target - heading;
    out.lead = Math.atan2(Math.sin(l), Math.cos(l));
  }
  return out;
}

/** How far off the way it goes the close view may look (rad). */
export const LOOK_MOST = 1.9;
/** The way the hull goes, for the eye and the mouse. Hardly moving it is the nose's: a wall's nudges swing the other about. */
export function steadyWay(heading: number, way: number, speed: number): number {
  const f = clamp((Math.abs(speed) - 3) / 9, 0, 1);
  const d = way - heading;
  return f === 1 ? way : heading + Math.atan2(Math.sin(d), Math.cos(d)) * f * f * (3 - 2 * f);
}
/**
 * The steering half under the grip handling: the mouse points the way to go, as far off the way the hull goes as the view may
 * look (the close view) or as the nose's lead allows (the other). The keys take the view round with them, and until their turn
 * has died away after they are let go the drive is handed no heading, so it stops where they left it.
 */
function steerByWay(st: RaceViewState, input: RaceViewInput, aim: GripAim, tune: RaceViewTune, out: RaceViewOut): RaceViewOut {
  // (`steadyWay`, written in.)
  const f = clamp((Math.abs(input.speed) - 3) / 9, 0, 1);
  const e = aim.way - input.heading;
  const way = f === 1 ? aim.way : input.heading + Math.atan2(Math.sin(e), Math.cos(e)) * f * f * (3 - 2 * f);
  const most = tune.chase === 'close' ? LOOK_MOST : tune.steerLead;
  let hand = false;
  if (input.alt) {
    st.target = Number.NaN;
    st.keysWere = false;
  } else if (input.keys || (st.keysWere && Math.abs(aim.stick) > 0.02)) {
    st.target = way + aim.turning * 0.22;
    st.keysWere = true;
    hand = true;
  } else {
    st.keysWere = false;
    const from = st.target;
    let d = (from === from ? from : way) - input.mouseDX * input.k - way;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    st.target = way + Math.max(-most, Math.min(most, d));
  }
  const at = st.target;
  out.target = at;
  if (hand) out.target = Number.NaN;
  const l = at === at ? at - input.heading : 0;
  out.lead = Math.atan2(Math.sin(l), Math.cos(l));
  return out;
}

/** The camera half: the eased yaw, the pull, the widening, the focus's height, and whether the cascades want fitting. */
export function frameRaceView(st: RaceViewState, input: RaceViewInput, tune: RaceViewTune, out: RaceViewOut): RaceViewOut {
  takeOver(st, input, tune);
  const heading = input.heading;
  const dt = input.dt;
  let lead = 0;
  if (!Number.isNaN(st.target)) {
    const l = st.target - heading;
    lead = Math.atan2(Math.sin(l), Math.cos(l));
  }
  // The yaw: behind the hull, leaning a share of the lead into the turn; while Alt looks round, the orbit's own, so
  // the race view eases back from wherever Alt left it.
  if (input.alt) st.yaw = input.orbitYaw;
  else {
    const want = heading + Math.PI + tune.camLook * lead;
    const e = want - st.yaw;
    st.yaw = st.yaw + Math.atan2(Math.sin(e), Math.cos(e)) * (1 - Math.exp(-dt / Math.max(1e-6, tune.camLag)));
  }
  const share = input.ceiling > 0 ? Math.abs(input.speed) / input.ceiling : 0;
  // `pullAt`, written in: one under `pullFrom`, `1 + camPull` at the ceiling, smooth between.
  let t = (share - tune.pullFrom) / Math.max(1e-6, 1 - tune.pullFrom);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const pull = 1 + tune.camPull * t * t * (3 - 2 * t);
  st.pull += (pull - st.pull) * (1 - Math.exp(-dt / Math.max(1e-6, tune.camPullEase)));
  // `fovAt` and `easeFov`, written in.
  let w = (share - tune.fovFrom) / Math.max(1e-6, 1 - tune.fovFrom);
  w = w < 0 ? 0 : w > 1 ? 1 : w;
  const wantFov = tune.fovAdd * w;
  let refit = false;
  if (!(wantFov === 0 && st.fov === 0 && st.fitFov === 0)) {
    st.fov += (wantFov - st.fov) * (1 - Math.exp(-dt / Math.max(1e-6, tune.fovEase)));
    if (wantFov === 0 && Math.abs(st.fov) < 0.01) st.fov = 0;
    refit = Math.abs(st.fov - st.fitFov) >= tune.fovRefit || (st.fov === 0 && st.fitFov !== 0);
    if (refit) st.fitFov = st.fov;
  }
  out.refit = refit;
  st.focusY += (input.seatY - st.focusY) * (1 - Math.exp(-dt / Math.max(1e-6, tune.eyeEase)));
  out.target = st.target;
  out.yaw = st.yaw;
  out.writeYaw = !input.alt;
  out.pull = st.pull;
  out.focusY = st.focusY;
  out.speedFov = st.fov;
  out.lead = lead;
  const tr = st.yaw - (heading + Math.PI);
  out.trail = (Math.atan2(Math.sin(tr), Math.cos(tr)) * 180) / Math.PI;
  return out;
}

/**
 * The widening alone, for `view: 'orbit'`: eased toward what this share of the ceiling asks, with the frame's seconds
 * the record carries. Whether the cascades want fitting again.
 */
export function widenRaceView(st: RaceViewState, input: RaceViewInput, tune: Pick<RaceViewTune, 'fovAdd' | 'fovFrom' | 'fovEase' | 'fovRefit'>): boolean {
  return easeFov(st, fovAt(shareOf(input), tune), input.dt, tune);
}

/** The race view lets the camera go: the next frame it has it starts from the orbit again. The widening eases out on its own (`easeFovOut`). */
export function releaseRaceView(st: RaceViewState): void {
  st.on = false;
  st.target = Number.NaN;
  st.clear = Infinity;
  st.keysWere = false;
}

/** The horizontal speed's share of the ceiling. */
export function shareOf(input: Pick<RaceViewInput, 'speed' | 'ceiling'>): number {
  return input.ceiling > 0 ? Math.abs(input.speed) / input.ceiling : 0;
}

/**
 * The widening eased toward `want` degrees, and whether the cascades want fitting again (it moved `fovRefit` since they
 * last were, or came back to nought). Under a hundredth of a degree on its way to nought it is nought, so the view comes
 * back to its base exactly; at nought and fitted at nought it changes nothing at all.
 */
export function easeFov(st: RaceViewState, want: number, dt: number, tune: Pick<RaceViewTune, 'fovEase' | 'fovRefit'>): boolean {
  if (want === 0 && st.fov === 0 && st.fitFov === 0) return false;
  st.fov += (want - st.fov) * easeK(dt, tune.fovEase);
  if (want === 0 && Math.abs(st.fov) < 0.01) st.fov = 0;
  const refit = Math.abs(st.fov - st.fitFov) >= tune.fovRefit || (st.fov === 0 && st.fitFov !== 0);
  if (refit) st.fitFov = st.fov;
  return refit;
}

/** The widening eased back to nought with the race view off, and whether the cascades want fitting again. The game asks only while there is any. */
export function easeFovOut(st: RaceViewState, dt: number, tune: Pick<RaceViewTune, 'fovEase' | 'fovRefit'>): boolean {
  return easeFov(st, 0, dt, tune);
}
/**
 * The view's clearance from what blocks it: in at once (a wall is never seen from its far side), out again eased over
 * `camOut` once it is clear, so a trunk passing between the rider and the camera pulls the view in for a moment and
 * no more. `allowed` is how far the view may stand now (the line's length when clear); the answer is how far it does.
 */
export function easeClear(prev: number, allowed: number, dt: number, camOut: number): number {
  if (!(allowed < prev)) {
    if (!Number.isFinite(prev)) return allowed;
    return prev + (allowed - prev) * easeK(dt, camOut);
  }
  return allowed;
}

/** The orbit's own margin off whatever blocks it (m): the race view's clearance is the camera's distance, this put back on. */
export const RACE_BLOCK_MARGIN = 0.35;

/**
 * What blocks the race view this frame, the game's blocker in full (`raceBlock` in `main.ts` hands it the line's length
 * and the first thing standing still along it, Infinity for none): the clearance kept on `st`, in at once and out over
 * `camOut` (`easeClear`). True while it blocks, the camera then standing at `st.clear` plus `RACE_BLOCK_MARGIN`; false
 * once it is clear again, the clearance forgotten.
 */
export function raceBlocked(st: { clear: number }, len: number, d: number, dt: number, camOut: number): boolean {
  st.clear = easeClear(st.clear, d === Infinity ? len : Math.max(0.3, d - RACE_BLOCK_MARGIN), dt, camOut);
  if (st.clear >= len - 0.01) {
    st.clear = Infinity;
    return false;
  }
  return true;
}

/**
 * The rider's seated eye in the world, into `out`: the riding clip's first-frame eye in the figure's own frame (`local`,
 * which the rig measures, never the live bones), or with none the stock seated eye scaled by the figure's height,
 * carried through the figure's matrix as it hangs this very frame, with no ease. `local` may be `out` itself.
 */
export function raceEyeOf(local: Vector3 | null, fallback: readonly number[], scale: number, figure: Matrix4, out: Vector3): Vector3 {
  if (local) {
    if (local !== out) out.copy(local);
  } else out.fromArray(fallback as number[]).multiplyScalar(scale);
  return out.applyMatrix4(figure);
}

/** First person's turn, into `out`: the hull's own, with `fpRoll` of its roll (heading and pitch kept, YXZ). `euler` is scratch. */
export function raceTurnOf(hull: Quaternion, fpRoll: number, euler: Euler, out: Quaternion): Quaternion {
  out.copy(hull);
  if (fpRoll === 1) return out;
  euler.setFromQuaternion(out, 'YXZ');
  euler.z *= fpRoll;
  return out.setFromEuler(euler);
}

// --- the close view (`RACE_TUNE.chase` 'close') ------------------------------------------------------------------------
// Low and close behind the way the hull goes, and not behind its nose; narrow standing still and wide flat out, so that speed is
// seen; drawn back as it gathers speed, dropped by a landing and shaken by it, tipped a fifth of the bank. The mouse's own pitch
// swings it over or under the hull, and the wheel takes it nearer and further, both from where it stands by itself.
//
// Behind a pod it goes by what stands in front of it, the cockpit: as far behind every pod's tail and as high over every pod's seat as
// it was set behind the first (`STOCK_SHAPE`, `seat`), so that a cockpit eight metres up is in the picture as one two metres up is.
// It goes by where the seat belongs and not by where it is swung to, or the eye would go up and down with every bend; only what
// carries the cockpit off further than `slack` (a steep hill, mostly) takes it along.

/**
 * Its numbers, a pod's and a bike's: metres behind the hull's middle and over its underside (`back`, `high` of them), degrees across
 * standing, and added flat out. A pod's too: how high the pilot of the pod it was set behind sits over its underside (Anakin's, m); of
 * how much higher than that the one before it sits, how much the view goes up with it (0 leaves it low behind the engines); and how far
 * the cockpit may rise or sink from its place before the view follows (m).
 */
export const CLOSE_VIEW = {
  pod: { behind: 14, over: 4.8, back: 0.8, high: 0.51, fov: 45, widen: 40, sink: 0.08, seat: 1.9, raise: 1, slack: 2 },
  bike: { behind: 6.2, over: 2.2, back: 1, high: 1, fov: 62, widen: 20, sink: 0.14 },
};
export interface CloseState {
  on: boolean;
  yaw: number;
  back: number;
  fov: number;
  y: number;
  roll: number;
  boom: number;
  /** The mouse's pitch off where it stands by itself (rad); where the wheel stood as it took over (m), and how much nearer or further it has been turned since (1 not at all). */
  swing: number;
  zoom: number;
  near: number;
  /** How far it is raised after a pod's cockpit (m). */
  raised: number;
  clock: number;
  /** How much further back it stands for a longer hull, and the ceiling its speed is a share of, each eased: a change of handling on the move changes both at once. */
  more: number;
  cap: number;
}
export function newCloseView(): CloseState {
  return { on: false, yaw: 0.5, back: 1.5, fov: 60.5, y: 0.5, roll: 0.5, boom: 0.5, swing: 0.5, zoom: 7.5, near: 0.5, raised: 0.5, clock: 0.5, more: 0.5, cap: 0.5 };
}
/** What a frame of it is handed: where the hull is drawn, how it goes, and what it feels. Angles rad. */
export interface CloseInput {
  dt: number;
  pod: boolean;
  x: number;
  z: number;
  low: number;
  heading: number;
  way: number;
  turning: number;
  bank: number;
  pitch: number;
  /** How much further back it stands for a hull longer than a bike (m). */
  more: number;
  /**
   * What the view stands behind and over (m): how far a pod ends behind its middle, how high its pilot's seat stands over its underside
   * with the cockpit in its place on the hull, and how high over `low` it is drawn now, swung and raised.
   */
  tail: number;
  seat: number;
  stands: number;
  /** Its speed, its plain top and its ceiling (m/s), how hard it gains speed (m/s2), and whether it boosts. */
  speed: number;
  top: number;
  cap: number;
  gain: number;
  boosting: boolean;
  /** The view's own drop (m), and a landing, a rub, rough ground and a slide, each 1 at its most. */
  dip: number;
  landed: number;
  scraped: number;
  rough: number;
  loose: number;
  /** The mouse's pitch this frame (rad), and where the wheel has asked the distance to go (m): never the distance, which getting on throws out and lets glide back. */
  lift: number;
  wheel: number;
  /** Alt looking round: where it looks (the view's yaw, the way it faces), or NaN. */
  look: number;
  /** The way the mouse points, NaN while the keys steer. */
  target: number;
}
export function newCloseInput(): CloseInput {
  return { dt: 0.5, pod: false, x: 0.5, z: 0.5, low: 0.5, heading: 0.5, way: 0.5, turning: 0.5, bank: 0.5, pitch: 0.5, more: 0.5, tail: 0.5, seat: 0.5, stands: 0.5, speed: 0.5, top: 0.5, cap: 0.5, gain: 0.5, boosting: false, dip: 0.5, landed: 0.5, scraped: 0.5, rough: 0.5, loose: 0.5, lift: 0.5, wheel: 0.5, look: Number.NaN, target: Number.NaN };
}
/**
 * How high a pod's pilot sits, into `c` (its `low` already there): as their seat hangs this very frame (`seat`, its matrix in the
 * world), and in the frame of the hull as it is drawn, with the cockpit's own swinging taken off by whatever moves its pieces. `at`
 * and `turn` are scratch.
 */
export function closeSeatOf(c: CloseInput, seat: Matrix4, hull: { readonly position: Vector3; readonly quaternion: Quaternion }, pieces: { unswung(at: Vector3): Vector3 } | null, at: Vector3, turn: Quaternion): void {
  const e = seat.elements;
  at.x = e[12];
  at.y = e[13];
  at.z = e[14];
  c.stands = at.y - c.low;
  at.sub(hull.position).applyQuaternion(turn.copy(hull.quaternion).invert());
  c.seat = (pieces ? pieces.unswung(at) : at).y;
}
/** Where the camera stands and looks, how it's tipped and shaken (rad), and how wide it sees (degrees). */
export interface ClosePlace {
  ex: number;
  ey: number;
  ez: number;
  tx: number;
  ty: number;
  tz: number;
  roll: number;
  shakeX: number;
  shakeY: number;
  fov: number;
  reach: number;
  /** The way it faces over the ground (rad). */
  yaw: number;
}
export function newClosePlace(): ClosePlace {
  return { ex: 0.5, ey: 0.5, ez: 0.5, tx: 0.5, ty: 0.5, tz: 0.5, roll: 0.5, shakeX: 0.5, shakeY: 0.5, fov: 60.5, reach: 0.5, yaw: 0.5 };
}
/** How much of the line from the hull to the eye is clear (0 to 1), and the ground under the eye. */
export interface CloseWorld {
  clear(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): number;
  ground(x: number, z: number): number;
}

/**
 * The same asked through a record, which the view's frame is handed (a number handed to a call the compiler did not build into its
 * caller, or back from one, is a number made): the line's two ends and, by `line`, how much of it is `clear`; a place and, by
 * `under`, the ground there in `y`.
 */
export interface CloseAsk {
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  clear: number;
  line(): void;
  x: number;
  z: number;
  y: number;
  under(): void;
}
/** One from plain functions. */
export function closeAsk(world: CloseWorld): CloseAsk {
  const q: CloseAsk = {
    fx: 0.5, fy: 0.5, fz: 0.5, tx: 0.5, ty: 0.5, tz: 0.5, clear: 0.5, x: 0.5, z: 0.5, y: 0.5,
    line: () => void (q.clear = world.clear(q.fx, q.fy, q.fz, q.tx, q.ty, q.tz)),
    under: () => void (q.y = world.ground(q.x, q.z)),
  };
  return q;
}

/** One frame of the close view with a plain world. `target` is the way the mouse points, NaN while the keys steer. */
export function stepCloseView(st: CloseState, c: CloseInput, target: number, world: CloseWorld, out: ClosePlace, view = CLOSE_VIEW): ClosePlace {
  c.target = target;
  return stepCloseViewOf(st, c, closeAsk(world), out, view);
}
/** One frame of the close view, as the game runs it: nothing is made. */
export function stepCloseViewOf(st: CloseState, c: CloseInput, world: CloseAsk, out: ClosePlace, view = CLOSE_VIEW): ClosePlace {
  const V = c.pod ? view.pod : view.bike;
  const fresh = !st.on;
  const dt = c.dt;
  const target = c.target;
  if (fresh) {
    st.on = true;
    st.swing = 0;
    st.zoom = c.wheel > 2 ? c.wheel : 7;
    st.clock = 0;
    st.boom = 1;
    st.more = c.more;
    st.cap = c.cap;
  }
  const e25 = fresh ? 1 : 1 - Math.exp(-dt / 0.25);
  // (Nothing while neither has changed: what is added is then nought.)
  st.more += (c.more - st.more) * e25;
  st.cap += (c.cap - st.cap) * e25;
  const share = clamp(Math.abs(c.speed) / Math.max(1, st.cap), 0, 1.2), own = clamp(Math.abs(c.speed) / Math.max(1, c.top), 0, 1.15), burn = c.boosting ? 1 : 0;
  // Behind the way it goes, looking a little into the bend; or where the mouse points.
  // (`steadyWay`, written in.)
  const f0 = clamp((Math.abs(c.speed) - 3) / 9, 0, 1), d0 = c.way - c.heading;
  const way = f0 === 1 ? c.way : c.heading + Math.atan2(Math.sin(d0), Math.cos(d0)) * f0 * f0 * (3 - 2 * f0);
  const off = c.heading - way;
  const bend = way + Math.atan2(Math.sin(off), Math.cos(off)) * 0.22 + Math.max(-0.34, Math.min(0.34, c.turning * 0.24));
  const looks = c.look;
  const want = looks === looks ? looks : target === target ? target : bend;
  const more = want - st.yaw;
  const yaw = st.yaw + Math.atan2(Math.sin(more), Math.cos(more)) * (looks === looks || fresh ? 1 : 1 - Math.exp(-dt / 0.11));
  st.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  st.back += (1 + 0.1 * share + 0.14 * burn - 0.05 * clamp(-c.gain / 40, 0, 1) - st.back) * e25;
  // (A pod's widens with the share of its own top, a bike's with the share of its ceiling.)
  st.fov += (V.fov + V.widen * (c.pod ? own : share) ** 1.4 + 6 * burn - st.fov) * e25;
  st.roll += (-c.bank * 0.2 - st.roll) * (fresh ? 1 : 1 - Math.exp(-dt / 0.14));
  const e09 = fresh ? 1 : 1 - Math.exp(-dt / 0.09);
  st.y += (c.low - st.y) * e09;
  // Up after a pod's cockpit: its place on the hull, or where it is drawn once that is further off than `slack`. And nearer or further by the wheel.
  const P = view.pod, sits = c.pod ? clamp(c.seat, c.stands - P.slack, c.stands + P.slack) : P.seat;
  st.raised += (Math.max(0, sits - P.seat) * P.raise - st.raised) * (fresh ? 1 : 1 - Math.exp(-dt / 0.12));
  st.near += (clamp(c.wheel / st.zoom, 0.45, 3) - st.near) * e09;
  st.swing = clamp(st.swing + c.lift, -0.3, 1.3);
  const up = (V.over * V.high + st.more * 0.44) * (1 - V.sink * share);
  // The wheel moves it along what is open behind the tail, and never into the pod, most of whose length the whole is.
  const whole = (V.behind * V.back + st.more) * st.back;
  const d = c.pod ? c.tail + Math.max(0.5, whole + STOCK_SHAPE.tail) * st.near : whole * st.near;
  const sx = Math.sin(st.yaw), sz = Math.cos(st.yaw);
  // The mouse's pitch swings the eye about the hull, and the look with it.
  // (Its length as `Math.hypot` reckons it, to the last bit.)
  const tall = up + 0.4, most = Math.max(Math.abs(tall), Math.abs(d)), pu = tall / most, pd = d / most;
  const a = Math.atan2(tall, d) + st.swing, r = most > 0 ? Math.sqrt(pu * pu + pd * pd) * most : 0;
  const reach = st.swing === 0 ? d : r * Math.cos(a), rise = st.swing === 0 ? up + 0.4 : r * Math.sin(a);
  world.fx = c.x;
  world.fy = st.y + 1.1;
  world.fz = c.z;
  world.tx = c.x - sx * reach;
  world.ty = st.y + st.raised + rise + 0.7;
  world.tz = c.z - sz * reach;
  world.line();
  const clear = Math.max(0.22, world.clear);
  st.boom += (clear - st.boom) * (fresh ? 1 : 1 - Math.exp(-dt / (clear < st.boom ? 0.05 : 0.5)));
  // (What it is raised by goes with the share of the line that is clear, or it would stand through the roof that stopped it.)
  const dip = c.dip * (c.pod ? 1.5 : 1), held = 0.55 + 0.45 * st.boom, raised = st.raised * st.boom;
  out.ex = c.x - sx * reach * st.boom;
  out.ez = c.z - sz * reach * st.boom;
  out.ey = st.y + raised + rise * held + dip;
  world.x = out.ex;
  world.z = out.ez;
  world.under();
  const g = Math.min(world.y + 0.8, out.ey + 4);
  if (out.ey < g) out.ey = g;
  const ahead = d * 1.2 * Math.cos(Math.min(1.2, Math.abs(st.swing)));
  out.tx = c.x + sx * ahead;
  out.ty = st.y + raised + up * 0.34 + 1.2 * c.pitch + dip * 0.35 - Math.sin(st.swing) * d * 0.9;
  out.tz = c.z + sz * ahead;
  out.roll = st.roll;
  st.clock += c.dt;
  const shake = 0.0016 * share ** 3 + 0.014 * c.landed + 0.0055 * c.scraped + (c.boosting ? 0.0016 : 0) + 0.0022 * clamp(c.rough, 0, 1.5) * share + 0.003 * clamp(c.loose, 0, 1) * share;
  out.shakeX = shake * Math.sin(st.clock * 67);
  out.shakeY = shake * Math.sin(st.clock * 53 + 1);
  out.fov = st.fov;
  out.reach = reach * st.boom;
  out.yaw = st.yaw;
  return out;
}
