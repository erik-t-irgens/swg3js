// Movement wave 0, part 0f: the creatures' slope tilt beyond the near tier (`src/world/mobiles/slopeTilt.ts`), held by the
// game's own `SlopeTilt` driven as `Mobile.animate` drives it (its inputs written, a step at each mixer run over the run's
// own seconds, every second frame at the mid tier and every fourth at the far), on grounds of our own: a four-legged body
// on slopes of 10 to 40 degrees, over a crest and through a ditch, at 30, 60, 144 and 240 frames a second, with the dials
// turned up for the test (the proposal, a share of 0.7 and a most of 35 degrees) and put back after. What it holds:
//
//   1. the tune: shipped at nought (nothing tilts), refused out loud, reset; the dials move the very table;
//   2. who tilts (`tiltsBody`): never a person's skeleton (`all_b`) nor a flyer;
//   3. shipped, nothing is read and nothing is written however the body walks, so every body is drawn as before;
//   4. the tilt: its settled pitch the share of the slope within the most, faded in past the near tier, read at the mid and
//      far tiers only and only once the body has moved, an unknown ground keeping the slope, level again indoors and back to
//      a node's very turn; the same pitch at the same moment at every rate and tier (exact decay);
//   5. the write: three's own `setFromEuler` to the bit, under the aim's turn, and the mount's heading off its turn;
//   6. the proof's table: sole gaps upright and tilted and the largest turn a frame, at four rates (printed, and the
//      gaps held smaller on every straight slope);
//   7. mutations: each of the checks above fails on the fault it is there for (the ease per frame, the fade, the read's
//      gate, the most), each made in a copy of today's file;
//   8. the wiring, read as text off the files node cannot load (`mobile.ts`, `manager.ts`, `creatures.ts`, `world.ts`,
//      `remotePlayers.ts`, `main.ts`): who makes a tilt, where it steps and writes, the camera's distance, the locked
//      collider, nothing on the wire.
//
// Run: node tools/swg/tests/slopeTilt.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import * as TODAY from '../../../src/world/mobiles/slopeTilt.ts';
import { SLOPE_TILT_DIALS, slopeTiltDialsFor } from '../../../src/world/mobiles/slopeTiltDials.ts';
import { allDials, type NumberDial } from '../../../src/ui/dials.ts';
import { loadTexts } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

type Mod = typeof TODAY;
const DEG = Math.PI / 180;
const deg = (r: number) => (r / DEG).toFixed(3);
const RATES = [30, 60, 144, 240] as const;
/** The mid tier's mixer runs every second frame, the far's every fourth (`LOD_TUNE`'s tiers, `lodTier`). */
const TIERS = [
  { name: 'mid', every: 2, dist: 60 },
  { name: 'far', every: 4, dist: 120 },
] as const;
/**
 * The four-legged body: the game's own procedural creature's proportions (`creatures.ts`: a body 1.6 sizes long, its legs
 * 0.55 sizes ahead and behind its middle) at a size of 1.5, its tilt made over its collision box's length as that path
 * makes it. Its soles stand on the plane of its feet, where `inner` hangs it.
 */
const SIZE = 1.5;
const LEN = 1.6 * SIZE;
const SOLE = 0.55 * SIZE;
const NEAR = 35;

/** A ground that rises along +x by a profile, the same across z. */
const groundOf = (h: (x: number) => number) => ({ heightAt: (x: number, _z: number) => h(x) });
const slope = (a: number) => (x: number) => x * Math.tan(a * DEG);
const crest = (a: number) => (x: number) => -Math.abs(x) * Math.tan(a * DEG);
const ditch = (a: number) => (x: number) => Math.abs(x) * Math.tan(a * DEG);

interface Walk {
  fps: number;
  every: number;
  dist: number;
  speed: number;
  x0: number;
  seconds: number;
  h: (x: number) => number;
  reads?: boolean;
  upright?: (t: number) => boolean;
  /** The world's far ground (`groundUnder`'s second half); none, the terrain answers everywhere. */
  world?: { groundSolid?(x: number, z: number): boolean; groundIfCached?(x: number, z: number): number | null };
  /** Frames to leave out of the gap and turn measures (the settle from a standing start). */
  skip?: number;
}
interface Walked {
  tilt: TODAY.SlopeTilt;
  node: THREE.Group;
  pitch: number;
  /** The largest |gap| of the fore and hind soles, upright and as tilted, metres, over the measured frames. */
  upFore: number;
  upHind: number;
  tiltFore: number;
  tiltHind: number;
  /** The largest turn of the drawn body between two drawn frames, radians. */
  maxTurn: number;
  writes: number;
  steps: number;
}
/**
 * One body walked along +x (heading a quarter turn, so forward is +x) as `Mobile` steps it: the frame's place moved, the
 * mixer's seconds gathered, and at a run (`frame % every === 0`) the inputs written and `step` asked, the node written when
 * it answers true. Between runs the drawn pitch holds, as the node does.
 */
function walk(m: Mod, w: Walk): Walked {
  const tilt = new m.SlopeTilt(LEN, 0);
  const node = new THREE.Group();
  node.position.set(0, -0.9, 0);
  const terrain = groundOf(w.h);
  const s = tilt.st;
  const dt = 1 / w.fps;
  const frames = Math.round(w.seconds * w.fps);
  let acc = 0;
  let x = w.x0;
  let prev = 0;
  const out: Walked = { tilt, node, pitch: 0, upFore: 0, upHind: 0, tiltFore: 0, tiltHind: 0, maxTurn: 0, writes: 0, steps: 0 };
  for (let f = 1; f <= frames; f++) {
    x += w.speed * dt;
    acc += dt;
    if (f % w.every === 0) {
      s[m.T_DT] = acc;
      s[m.T_X] = x;
      s[m.T_Y] = w.h(x);
      s[m.T_Z] = 0;
      s[m.T_HEADING] = Math.PI / 2;
      s[m.T_DIST] = w.dist;
      s[m.T_NEAR] = NEAR;
      out.steps++;
      if (tilt.step(w.reads ?? true, w.upright ? w.upright(f * dt) : false, terrain, w.world ?? {})) {
        tilt.writeInto(node);
        out.writes++;
      }
      acc = 0;
    }
    const p = tilt.pitch;
    if (f > (w.skip ?? 0)) {
      out.maxTurn = Math.max(out.maxTurn, Math.abs(p - prev));
      const y = w.h(x);
      out.upFore = Math.max(out.upFore, Math.abs(y - w.h(x + SOLE)));
      out.upHind = Math.max(out.upHind, Math.abs(y - w.h(x - SOLE)));
      out.tiltFore = Math.max(out.tiltFore, Math.abs(y + SOLE * Math.sin(p) - w.h(x + SOLE * Math.cos(p))));
      out.tiltHind = Math.max(out.tiltHind, Math.abs(y - SOLE * Math.sin(p) - w.h(x - SOLE * Math.cos(p))));
    }
    prev = p;
  }
  out.pitch = tilt.pitch;
  return out;
}

const PROPOSAL = { share: 0.7, most: 35 };

// ---- 1. The tune and its dials. ----
{
  const m = TODAY;
  ok(m.SLOPE_TILT.share === 0 && m.SLOPE_TILT.most === 0 && m.SLOPE_TILT.ease === 0.25 && m.SLOPE_TILT.band === 5, 'shipped: the share and the most at nought (nothing tilts), the ease 0.25 s (`ik.hipEase`) and the band 5 m');
  ok(m.TILT_REG[0] === 0 && m.TILT_REG[1] === 0 && m.TILT_REG[2] === 0.25 && m.TILT_REG[3] === 5, 'and the register the frame reads holds them');
  ok(m.tuneSlopeTilt({ share: 0.7, most: 35 }).length === 0 && m.TILT_REG[0] === 0.7 && Math.abs(m.TILT_REG[1] - 35 * DEG) < 1e-15, 'a tune moves the table and the register (the most in radians)');
  const refused = m.tuneSlopeTilt({ share: 1.5, most: -1, ease: Number.NaN, band: 'far', pitch: 3 });
  ok(refused.length === 5 && refused.some((w) => w.includes("no 'pitch'")) && m.SLOPE_TILT.share === 0.7 && m.SLOPE_TILT.most === 35, `what is out of range, not a number or no key of it is refused in words and left as it was (${refused.length} refused)`);
  ok(m.tuneSlopeTilt(7).length === 1, 'and a tune that is no record is refused');
  m.resetSlopeTilt();
  ok(m.SLOPE_TILT.share === 0 && m.SLOPE_TILT.most === 0 && m.TILT_REG[0] === 0 && m.TILT_REG[1] === 0, 'reset puts it back as shipped');
  ok(slopeTiltDialsFor('slopeTilt') === SLOPE_TILT_DIALS && slopeTiltDialsFor('crowd') === null, "the debug menu asks the dials by the helper's name, `slopeTilt`");
  const dials = allDials(SLOPE_TILT_DIALS) as NumberDial[];
  ok(dials.map((d) => d.key).join(',') === 'tune.share,tune.most,tune.ease,tune.band', 'four dials, each a key of the helper\'s own tune');
  for (const d of dials) {
    const k = d.key.slice(5) as keyof typeof m.SLOPE_TILT;
    const v = d.min + (d.max - d.min) * 0.4;
    const words = d.set(v);
    ok(words.length === 0 && m.SLOPE_TILT[k] === v && d.get() === v && SLOPE_TILT_DIALS.shipped.get(d.key) === (k === 'ease' ? 0.25 : k === 'band' ? 5 : 0), `the dial ${d.label} sets ${k} through the tune (${v}) and reads it back; it shipped at the table's own`);
  }
  m.resetSlopeTilt();
}

// ---- 2. Who tilts. ----
{
  const t = TODAY.tiltsBody;
  ok(!t('all_b', false) && !t('all_b', true), "never a body on the humanoid skeleton (`all_b`): people stay upright");
  ok(t('creature_base', false) && t('other', false), 'every other skeleton on its feet may (the stand-in for more than two legs, the brief\'s question 8)');
  ok(!t('creature_base', true) && !t('other', true), 'and never a flyer');
}

// ---- 3. Shipped, nothing is read and nothing is written. ----
{
  TODAY.resetSlopeTilt();
  let reads = 0;
  let writes = 0;
  let untouched = true;
  for (const fps of RATES) {
    for (const tier of TIERS) {
      for (const a of [10, 40]) {
        const w = walk(TODAY, { fps, every: tier.every, dist: tier.dist, speed: 2, x0: -20, seconds: 6, h: slope(a) });
        reads += w.tilt.reads;
        writes += w.writes;
        const q = w.node.quaternion;
        const e = w.node.rotation;
        if (!(Object.is(q.x, 0) && Object.is(q.y, 0) && Object.is(q.z, 0) && Object.is(q.w, 1) && Object.is(e.x, 0) && Object.is(e.y, 0) && Object.is(e.z, 0))) untouched = false;
      }
    }
  }
  ok(reads === 0 && writes === 0 && untouched, `shipped (share and most at 0), a body walked up 10 and 40 degrees at four rates and both tiers reads no ground and its node is never written: its turn is a node's that was never tilted, by Object.is (${reads} reads, ${writes} writes)`);
  TODAY.tuneSlopeTilt({ share: 0.7, most: 0 });
  const w1 = walk(TODAY, { fps: 60, every: 2, dist: 60, speed: 2, x0: -20, seconds: 4, h: slope(30) });
  TODAY.tuneSlopeTilt({ share: 0, most: 35 });
  const w2 = walk(TODAY, { fps: 60, every: 2, dist: 60, speed: 2, x0: -20, seconds: 4, h: slope(30) });
  ok(w1.tilt.reads === 0 && w1.writes === 0 && w2.tilt.reads === 0 && w2.writes === 0, 'and either of the two at nought alone is the same: nothing read, nothing written');
  TODAY.resetSlopeTilt();
}

// ---- 4. The tilt. ----
/** Each check of the tilt as a function of the module, so the mutations below run the very same checks. */
const CHECKS: Record<string, (m: Mod) => { pass: boolean; what: string }> = {
  settle: (m) => {
    m.tuneSlopeTilt({ share: 0.7, most: 35 });
    let worst = 0;
    for (const fps of RATES) {
      for (const tier of TIERS) {
        for (const a of [10, 20, 30, 40]) {
          const w = walk(m, { fps, every: tier.every, dist: tier.dist, speed: 2, x0: -30, seconds: 6, h: slope(a) });
          const want = Math.min(35 * DEG, 0.7 * a * DEG);
          worst = Math.max(worst, Math.abs(w.pitch - want));
        }
      }
    }
    m.resetSlopeTilt();
    return { pass: worst < 1e-6, what: `walked up 10, 20, 30 and 40 degrees the body settles at 0.7 of the slope and never past 35 degrees (7, 14, 21 and 28 degrees), at four rates and both tiers (worst ${worst.toExponential(2)} rad off)` };
  },
  most: (m) => {
    m.tuneSlopeTilt({ share: 1, most: 35 });
    const w = walk(m, { fps: 60, every: 2, dist: 60, speed: 0, x0: 0, seconds: 8, h: slope(40) });
    m.resetSlopeTilt();
    return { pass: Math.abs(w.pitch - 35 * DEG) < 1e-9, what: `with the whole slope asked on 40 degrees the most holds it at 35 (${deg(w.pitch)} degrees)` };
  },
  rates: (m) => {
    // Turned up with the body standing on 30 degrees: after exactly 2 s (a run falls there at every rate and tier) the
    // pitch is the same everywhere, and is the exact decay's own value.
    m.tuneSlopeTilt({ share: 0.7, most: 35 });
    const want = 0.7 * 30 * DEG;
    const exact = want * -Math.expm1(-2 / 0.25);
    const half = want * -Math.expm1(-0.4 / 0.25);
    let worst = 0;
    let worstHalf = 0;
    const seen: string[] = [];
    for (const fps of RATES) {
      for (const tier of TIERS) {
        const w = walk(m, { fps, every: tier.every, dist: tier.dist, speed: 0, x0: 0, seconds: 2, h: slope(30) });
        worst = Math.max(worst, Math.abs(w.pitch - exact));
        const w4 = walk(m, { fps, every: tier.every, dist: tier.dist, speed: 0, x0: 0, seconds: 0.4, h: slope(30) });
        // 0.4 s is a whole number of runs at every rate but 144 (57.6 frames), where it is held at 2 s alone.
        if (fps !== 144) worstHalf = Math.max(worstHalf, Math.abs(w4.pitch - half));
        seen.push(`${fps}/${tier.name} ${deg(w4.pitch)}`);
      }
    }
    m.resetSlopeTilt();
    return { pass: worst < 1e-12 && worstHalf < 1e-12, what: `turned up standing on 30 degrees, the pitch after 0.4 s and after 2 s is the exact decay's at every rate and tier (worst ${worstHalf.toExponential(2)} and ${worst.toExponential(2)} rad off; at 0.4 s, degrees: ${seen.join(', ')})` };
  },
  fade: (m) => {
    m.tuneSlopeTilt({ share: 0.7, most: 35 });
    const want = 0.7 * 20 * DEG;
    const at = (dist: number) => walk(m, { fps: 60, every: 2, dist, speed: 0, x0: 0, seconds: 6, h: slope(20) });
    const a = at(35);
    const b = at(36);
    const c = at(37.5);
    const d = at(40);
    const e = at(80);
    m.resetSlopeTilt();
    const pass = a.pitch === 0 && a.tilt.reads === 0 && Math.abs(b.pitch - 0.2 * want) < 1e-9 && Math.abs(c.pitch - 0.5 * want) < 1e-9 && Math.abs(d.pitch - want) < 1e-9 && Math.abs(e.pitch - want) < 1e-9;
    return { pass, what: `faded in past the near tier: nothing at 35 m (and no ground read), a fifth at 36, half at 37.5, whole from 40 m (${deg(a.pitch)}, ${deg(b.pitch)}, ${deg(c.pitch)}, ${deg(d.pitch)}, ${deg(e.pitch)} degrees)` };
  },
  gate: (m) => {
    m.tuneSlopeTilt({ share: 0.7, most: 35 });
    let still = 0;
    let walked = 0;
    let least = Number.POSITIVE_INFINITY;
    let most = 0;
    for (const fps of RATES) {
      const s = walk(m, { fps, every: 2, dist: 60, speed: 0, x0: 0, seconds: 3, h: slope(20) });
      still = Math.max(still, s.tilt.reads);
      // 2 m/s over 3 s, 6 m: read again once the feet have gone an eighth of the 2.4 m body (0.3 m), so no more than 22
      // pairs at any rate, and no fewer than 10 (a run every 0.13 m at 30 frames a second reads every third run).
      const w = walk(m, { fps, every: 2, dist: 60, speed: 2, x0: 0, seconds: 3, h: slope(20) });
      walked = Math.max(walked, w.tilt.reads);
      least = Math.min(least, w.tilt.reads);
      most = Math.max(most, w.steps);
    }
    m.resetSlopeTilt();
    return { pass: still === 1 && walked <= 22 && least >= 10, what: `the ground is read once for a body standing still however many runs it has, and once each eighth of its length for one walking (${still} pair standing; ${least} to ${walked} pairs over 6 m walked, against up to ${most} runs)` };
  },
};

TODAY.resetSlopeTilt();
for (const [name, check] of Object.entries(CHECKS)) {
  const r = check(TODAY);
  ok(r.pass, `${name}: ${r.what}`);
}

{
  const m = TODAY;
  m.tuneSlopeTilt({ share: 0.7, most: 35 });
  // Read only at the mid and far tiers: any other tier keeps the slope it had and still fades by its distance.
  const hidden = walk(m, { fps: 60, every: 2, dist: 60, speed: 2, x0: 0, seconds: 3, h: slope(30), reads: false });
  ok(hidden.tilt.reads === 0 && hidden.pitch === 0, 'a tier that reads nothing (the near, the hidden) never reads the ground: with no slope ever read the body stays level');
  // The near tier: within 35 m nothing is read whatever the tier says.
  const near = walk(m, { fps: 60, every: 1, dist: 20, speed: 2, x0: 0, seconds: 3, h: slope(30) });
  ok(near.tilt.reads === 0 && near.writes === 0, 'within the near tier nothing is read and nothing written');
  // An unknown ground (far out where the world holds none) keeps the slope: here never read, so level.
  const unknown = walk(m, { fps: 60, every: 2, dist: 60, speed: 2, x0: 0, seconds: 3, h: slope(30), world: { groundSolid: () => false, groundIfCached: () => null } });
  ok(unknown.tilt.reads > 0 && unknown.pitch === 0, `an unknown ground reads as nothing and moves nothing (${unknown.tilt.reads} pairs asked, still level)`);
  // Level again indoors, afloat or held: eased back, then exactly upright, the node's turn a never-tilted node's.
  const back = walk(m, { fps: 60, every: 2, dist: 60, speed: 0, x0: 0, seconds: 8, h: slope(30), upright: (t) => t > 3 });
  const q = back.node.quaternion;
  const e = back.node.rotation;
  const quiet = back.tilt.step(true, true, groundOf(slope(30)), {});
  ok(back.pitch === 0 && Object.is(q.x, 0) && Object.is(q.y, 0) && Object.is(q.z, 0) && Object.is(q.w, 1) && Object.is(e.x, 0) && !quiet, 'level again (indoors, afloat, held) it eases back and is put exactly upright, its turn by Object.is a node\'s never tilted, and then writes nothing more');
  // Settled on its hill, a body standing still writes its node no more: the pitch has stopped moving to the last bit.
  const w8 = walk(m, { fps: 60, every: 2, dist: 60, speed: 0, x0: 0, seconds: 8, h: slope(30) });
  const w12 = walk(m, { fps: 60, every: 2, dist: 60, speed: 0, x0: 0, seconds: 12, h: slope(30) });
  ok(w8.writes === w12.writes && w12.writes < w12.steps, `settled on its hill a body standing still writes nothing more (${w8.writes} writes in 8 s, ${w12.writes} in 12, of ${w12.steps} runs)`);
  // Upright written as +0 even from a pitch of -0.
  const z = new m.SlopeTilt(2, 0);
  const n = new THREE.Group();
  z.st[m.T_PITCH] = -0;
  z.writeInto(n);
  ok(Object.is(n.rotation.x, 0) && Object.is(n.quaternion.x, 0), 'a pitch of nought is written as +0, never -0');
  m.resetSlopeTilt();
}

// ---- 5. The write. ----
{
  const m = TODAY;
  const t = new m.SlopeTilt(2, 0);
  let same = 0;
  let total = 0;
  for (const aim of [0, 0.3, -1.1, 2.5]) {
    for (const p of [0.01, -0.2, 0.45, -0.61]) {
      const node = new THREE.Group();
      node.rotation.y = aim;
      t.st[m.T_PITCH] = p;
      t.writeInto(node);
      const ref = new THREE.Group();
      ref.rotation.set(-p, aim, 0);
      total++;
      if (Object.is(node.quaternion.x, ref.quaternion.x) && Object.is(node.quaternion.y, ref.quaternion.y) && Object.is(node.quaternion.z, ref.quaternion.z) && Object.is(node.quaternion.w, ref.quaternion.w) && Object.is(node.rotation.x, -p) && Object.is(node.rotation.y, aim)) same++;
    }
  }
  ok(same === total, `the pitch is written as three's own setFromEuler writes it, to the bit, over the aim's turn about up (${same} of ${total})`);
  // The aim's own setter afterwards (`inner.rotation.y = aimTurn`) keeps the pitch.
  const node = new THREE.Group();
  t.st[m.T_PITCH] = 0.3;
  t.writeInto(node);
  node.rotation.y = 0.8;
  const ref = new THREE.Group();
  ref.rotation.set(-0.3, 0.8, 0);
  ok(node.quaternion.equals(ref.quaternion), "and the aim's turn written after it through three's setter keeps the pitch");
  // The pivot is the node's own origin: the write moves no position.
  node.position.set(0.1, -0.9, 0.05);
  t.writeInto(node);
  ok(node.position.x === 0.1 && node.position.y === -0.9 && node.position.z === 0.05, "and moves nothing but the turn: the body pivots about its feet, where `inner` hangs");
  const odd = new THREE.Group();
  odd.rotation.order = 'YXZ';
  t.writeInto(odd);
  ok(odd.quaternion.w === 1 && odd.rotation.x === 0, 'a node turned in another order is left alone');
  // The mount's heading off its picture's turn.
  let worst = 0;
  const q = new THREE.Quaternion();
  for (const h of [0, 0.4, -1.3, 2.9, -3.1]) {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h);
    t.headingFrom(q);
    const d = t.st[m.T_HEADING] - h;
    worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))));
  }
  ok(worst < 1e-12, `a mount's heading is read off its turn about up (worst ${worst.toExponential(2)} rad)`);
}

// ---- 6. The proof's table: sole gaps and the largest turn a frame at four rates, the dials turned up. ----
{
  const m = TODAY;
  m.tuneSlopeTilt(PROPOSAL);
  const grounds: [string, (x: number) => number][] = [
    ['slope 10', slope(10)],
    ['slope 20', slope(20)],
    ['slope 30', slope(30)],
    ['slope 40', slope(40)],
    ['crest 20', crest(20)],
    ['crest 30', crest(30)],
    ['ditch 20', ditch(20)],
    ['ditch 30', ditch(30)],
  ];
  const rows: string[] = ['ground\tpace\ttier\tfps\tupright fore/hind gap (m)\ttilted fore/hind gap (m)\tlargest turn a frame (deg)\tpitch at end (deg)'];
  let smaller = 0;
  let slopes = 0;
  for (const [name, h] of grounds) {
    for (const [pace, speed] of [['walk', 2], ['run', 6]] as const) {
      for (const tier of TIERS) {
        for (const fps of RATES) {
          // The straight slopes from the middle of the hill, settled 2 s before the measure; the crest and the ditch walked
          // across from 12 m before to 12 m after, measured throughout.
          const straight = name.startsWith('slope');
          const seconds = straight ? 6 : 24 / speed;
          const w = walk(m, { fps, every: tier.every, dist: tier.dist, speed, x0: straight ? -18 : -12, seconds, h, skip: straight ? 2 * fps : 0 });
          rows.push(`${name}\t${pace}\t${tier.name}\t${fps}\t${w.upFore.toFixed(3)} / ${w.upHind.toFixed(3)}\t${w.tiltFore.toFixed(3)} / ${w.tiltHind.toFixed(3)}\t${deg(w.maxTurn)}\t${deg(w.pitch)}`);
          if (straight) {
            slopes++;
            if (w.tiltFore < w.upFore && w.tiltHind < w.upHind) smaller++;
          }
        }
      }
    }
  }
  m.resetSlopeTilt();
  console.log(rows.join('\n'));
  ok(smaller === slopes, `on every straight slope, pace, tier and rate the tilted soles stand nearer their ground than upright ones (${smaller} of ${slopes})`);
}

// ---- 7. Mutations: each check fails on its fault, in a copy of today's file. ----
{
  const file = 'src/world/mobiles/slopeTilt.ts';
  const text = readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const muts: [string, string, string, string][] = [
    ['rates', 'the ease a share of the frame (Euler) instead of exact decay', 'const k = ease > 0 ? -Math.expm1(-s[T_DT] / ease) : 1;', 'const k = ease > 0 ? Math.min(1, s[T_DT] / ease) : 1;'],
    ['fade', 'no fade past the near tier', 'want = band > 0 ? tilt * Math.min(1, past / band) : tilt;', 'want = tilt;'],
    ['gate', 'the ground read at every run', ' < READ_TURN) return;', ' < -1) return;'],
    ['most', 'no most', 'const tilt = Math.max(-r[1], Math.min(r[1], r[0] * s[T_SLOPE]));', 'const tilt = r[0] * s[T_SLOPE];'],
  ];
  for (const [check, what, from, to] of muts) {
    ok(text.includes(from), `the mutation "${what}" finds its line in today's file`);
    const [mod] = await loadTexts(new Map([[file, text.replace(from, to)]]), [file]);
    const r = CHECKS[check](mod as unknown as Mod);
    ok(!r.pass, `and with it the check "${check}" fails (${r.what})`);
  }
}

// ---- 8. The wiring, read as text. ----
{
  const src = (f: string) => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const mobile = src('world/mobiles/mobile.ts');
  ok(/this\.tilt = tiltsBody\(spawn\.hierarchy, this\.flyer\) \? new SlopeTilt\(Math\.abs\(spawn\.bounds\.max\[2\] - spawn\.bounds\.min\[2\]\) \* this\.scale, this\.plan\.centreZ\) : null;/.test(mobile), "a mobile makes a tilt only where `tiltsBody` says (its skeleton and whether it flies), over its bind box's length and middle at its size; every other body's is null");
  const animate = /private animate\(dt: number, tier: LodTier\): void \{([\s\S]*?)\n {2}\}/.exec(mobile)?.[1] ?? '';
  ok(/a\.update\(this\.animAcc\);\s*(?:\/\/[^\n]*\n\s*)*if \(this\.tilt !== null && this\.stepTilt\(tier\)\) this\.tilt\.writeInto\(this\.inner\);\s*this\.animAcc = 0;[\s\S]*this\.posed\(\);\s*$/.test(animate), "the tilt steps on the mixer's own run, over its seconds (before they are cleared), writes `inner` only when it moved, and the run's `posed()` marks the body after it");
  ok(/if \(every <= 0\) return;[\s\S]*if \(every > 1 && \(this\.frame \+ this\.key\) % every !== 0\) return;[\s\S]*this\.tilt !== null/.test(animate), 'so a tier whose mixer does not run this frame steps no tilt (every second frame mid, every fourth far, none frozen)');
  const step = /private stepTilt\(tier: LodTier\): boolean \{([\s\S]*?)\n {2}\}/.exec(mobile)?.[1] ?? '';
  ok(
    /s\[T_DT\] = this\.animAcc;/.test(step) && /s\[T_X\] = this\.pos\.x;/.test(step) && /s\[T_Y\] = this\.pos\.y;/.test(step) && /s\[T_Z\] = this\.pos\.z;/.test(step) && /s\[T_HEADING\] = this\.heading;/.test(step) && /s\[T_DIST\] = this\.camDist;/.test(step) && /s\[T_NEAR\] = LOD_TUNE\.near;/.test(step),
    "its inputs are the run's seconds, the feet, the heading, the camera's distance its tier was judged at and the near tier's edge, written into the tilt's kept doubles",
  );
  ok(/return tilt\.step\(tier\.name === 'mid' \|\| tier\.name === 'far', this\.inside \|\| this\.swimming \|\| this\.heldUntil > this\.now, this\.deps\.terrain, this\.deps\);/.test(step), 'it reads the ground at the mid and far tiers only, through the world\'s far ground (`this.deps`), and is level indoors, afloat and held');
  ok(!/this\.body\b/.test(step) && !/group/.test(step), 'and touches neither the physics body nor the root: the collider stays upright');
  ok(/\.lockRotations\(\)/.test(mobile), 'the body is still made with its rotations locked');
  ok(/camDist = 0\.5;/.test(mobile), 'the camera\'s distance is a field begun as a fraction');
  const manager = src('world/mobiles/manager.ts');
  const tierOf = /private tierOf\([\s\S]*?\n {2}\}/.exec(manager)?.[0] ?? '';
  ok(/const dist = sphere\.center\.distanceTo\(this\.camPos\);[\s\S]*i\.dist = dist;\s*(?:\/\/[^\n]*\n\s*)*m\.camDist = dist;/.test(tierOf), 'the manager writes the very distance the tier is judged at onto the body, before it is updated');
  const creatures = src('world/creatures.ts');
  ok(/this\.tilt = new SlopeTilt\(1\.6 \* s, 0\);/.test(creatures) && /if \(this\.tilt\.step\(true, !this\.grounded, terrain, NO_WORLD\) && this\.model\) this\.tilt\.writeInto\(this\.inner\);/.test(creatures), "the older creatures' path (the NPC tab's) tilts its converted model the same way, level in the air");
  ok(/this\.inner\.rotation\.x = this\.tumble - this\.tilt\.pitch;/.test(creatures), 'and its boxes take the pitch beside their tumble');
  ok(/tl\[T_DIST\] = Math\.sqrt\(ex \* ex \+ ey \* ey \+ ez \* ez\);/.test(creatures) && /const from = eye \?\? playerPos;/.test(creatures), 'measured from the camera');
  const world = src('world/world.ts');
  ok(/this\.creatures\.update\(dt, playerPos, this\.hurtPlayer, camera && this\.creatures\.creatures\.length > 0 \? camera\.getWorldPosition\(creatureEye\) : null\);/.test(world), 'which the world hands it (and reads only while one is stood)');
  const remotes = src('net/remotePlayers.ts');
  ok(/const creature = rv\.mount \? \(obj\.children\[0\] \?\? null\) : null;/.test(remotes) && /rv\.tilt = new SlopeTilt\(/.test(remotes) && /rv\.tiltNode = creature;/.test(remotes), "another player's mount makes a tilt for its creature model");
  ok(/tl\.headingFrom\(rv\.obj\.quaternion\);/.test(remotes) && /if \(tl\.step\(true, rv\.dock !== null \|\| !!r\.aboard, ground\.terrain, ground\.world\)\) tl\.writeInto\(rv\.tiltNode\);/.test(remotes), 'and steps it every frame on the picture, writing the model and never the holder the rider rides');
  const main = src('main.ts');
  ok(/stepUpDialsFor\(helper\) \?\? slopeTiltDialsFor\(helper\)/.test(main) && /slopeTilt: \(o: \{ tune\?: unknown; reset\?: boolean \} = \{\}\) => \{/.test(main), 'the debug menu has the dials and the console its helper');
  ok(/this\.remotes\.tiltGround = \{/.test(main), "and the game hands the mounts' tilt its ground");
  // Nothing on the wire: nothing that sends or keeps a body's state names the tilt.
  const wire = [...readdirSync(new URL('../../../src/net/', import.meta.url)).filter((f) => f !== 'remotePlayers.ts' && /\.(ts|mjs)$/.test(f)).map((f) => `net/${f}`)];
  const named = wire.filter((f) => /slopeTilt|SlopeTilt/.test(src(f)));
  const server = readdirSync(new URL('../../../server/', import.meta.url)).filter((f) => /\.mjs$/.test(f) && /slopeTilt|SlopeTilt/.test(readFileSync(new URL(`../../../server/${f}`, import.meta.url), 'utf8')));
  ok(named.length === 0 && server.length === 0, `nothing on the wire: no other module of the network nor the server names the tilt (${[...named, ...server].join(', ') || 'none'})`);
}

console.log(`slopeTilt: ${checks} checks passed`);
