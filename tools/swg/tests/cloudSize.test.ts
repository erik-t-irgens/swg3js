// The clouds' picture's size as the give-way's rungs, carried across a change with no reset and no target made again
// (`src/sky/clouds/cloudMarch.ts`' `sizeTrace` and `render`, `cloudResolve.ts`' history read at the size it was drawn at, the flare's
// read in `gpuFlare.ts`). The game's own pass draws its own frames over a stand-in for the card (`cloudSizeRig.ts`): only what a ray
// meets is stood in for, a smooth cloud known everywhere, so each pixel's right answer is worked. What stands in a target outside the
// part drawn reads as a number no cloud has, and every such read is counted.
//   1. the sizes: every rung at every tier on the displays there are: one size told to every reader, inside the targets, none made again;
//   2. the ladder's top: the build before's own pass and resolve, out of git, to the bit, a camera turning and moving and a cut in it;
//   3. a still picture through every pair of a tier's sizes, the history alone: no shift, no edge or corner lost, nothing read outside;
//   4. the same on a frame the camera turns or moves on too;
//   5. the panic's jump and the way back up on the screen, the game's own dials, a grain in every ray: no change begins the picture again;
//   6. the controller itself walked down and up: no reset, no target made, no size a frame late; a window made another size: begun again
//      on that very frame;
//   7. every pixel of a part has its own ray once in sixteen frames, whatever its size over four;
//   8. a draw that throws, the march in bands, the fill-in off, and the readers after the resolve, on every rung;
//   9. the pictures made another size while programs are being made for them (two quick moves of Quality): none is made for a picture gone.
// Each way it could fail is planted, and the same check shown failing.
//
// Run: node tools/swg/tests/cloudSize.test.ts [the parts' numbers, all of them without: 37 runs the third and the seventh]
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLOUD_STARTS, CLOUD_TUNE, quarterOf, traceSizeAt, traceSizeOf, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { CLOUD_REUSE_STATS, CLOUD_RU } from '../../../src/sky/clouds/cloudResolve.ts';
import { DYN_CLOCK, DYN_END, DYN_IN, DYN_STATE, DYN_TUNE, dynReset, tuneDyn } from '../../../src/sky/clouds/cloudDyn.ts';
import * as MARCH from '../../../src/sky/clouds/cloudMarch.ts';
import { atBase, stoodAt, withFault } from './atBase.ts';
import { Rig } from './cloudSizeRig.ts';
import { standInMakers, type Nd } from './marchWalk.ts';
import { KITS, RESOLVE_TEXT, gameText, kept } from './resolveRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const part = (n: number): boolean => process.argv[2] === undefined || process.argv[2].includes(String(n));
const MARCH_FILE = 'src/sky/clouds/cloudMarch.ts';
const TIERS = ['high', 'medium', 'low'] as const;
/** The build before the ladder drew sizes. */
const BASE = '0bde8a8';
/**
 * What that march asks of today's files and today's no longer have: the most of a period one frame's real interval counted, and the
 * quality's name for its report.
 */
const BASE_GONE = { BAKE_REAL_CAP: 1 / 8, CLOUD_TIER: 0 };
/** The ladder's rungs, each drawing a size of its own. */
const SIZES = Array.from({ length: DYN_END + 1 }, (_, l) => l);
/** (The loads below are written against an aim of 60 frames a second, set as a slider sets it.) */
tuneDyn({ fps: 60 });
const START = { ...DYN_TUNE };
const TUNE0 = { ...CLOUD_TUNE };
/** The resolve's text with one fault planted in it. */
const planted = (from: string, to: string): string => {
  const parts = RESOLVE_TEXT.split(from);
  if (parts.length !== 2) throw new Error(`the fault's place stands ${parts.length - 1} times in the resolve: ${from}`);
  return parts.join(to);
};
/** The history's lean off, so what a pixel shows is what was carried and its own rays alone. */
const HISTORY_ALONE = { staleCalm: 0, staleWind: 0, turnShare: 0, staleMost: 0 };
const leanOff = (): void => void tuneMarch(HISTORY_ALONE);
const leanOn = (): void => void tuneMarch({ staleCalm: TUNE0.staleCalm, staleWind: TUNE0.staleWind, turnShare: TUNE0.turnShare, staleMost: TUNE0.staleMost });

/** How the frame just drawn stands against the truth of the camera as it stands. */
interface Carried {
  /** The shift that best explains the difference, texels of this frame's picture, the larger way. */
  shift: number;
  /** The most a pixel stands off, away from the picture's edges and the post; at the edges and corners; and round the post. */
  inner: number;
  edge: number;
  post: number;
}
function carried(rig: Rig): Carried {
  const [w, h] = rig.size;
  const hw = CLOUD_RU.pt.z;
  const hh = CLOUD_RU.pt.w;
  const L = rig.light;
  const out = { shift: 0, inner: 0, edge: 0, post: 0 };
  let A = 0;
  let B = 0;
  let C = 0;
  let P = 0;
  let Q = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      const t = rig.truth(u, v);
      const er = [0, 1, 2, 3].map((i) => L.d[(y * L.w + x) * 4 + i] - t[i]);
      const worst = Math.max(...er.map(Math.abs));
      const own = rig.solidAt(u, v);
      let post = own;
      for (let j = -3; j <= 3 && !post; j++) for (let i = -3; i <= 3; i++) if (rig.solidAt((x + i + 0.5) / w, (y + j + 0.5) / h)) post = true;
      if (post) {
        out.post = Math.max(out.post, worst);
        continue;
      }
      const hx = u * hw - 0.5;
      const hy = v * hh - 0.5;
      if (hx < 1 || hy < 1 || hx > hw - 2 || hy > hh - 2 || x < 3 || y < 3 || x > w - 4 || y > h - 4) {
        out.edge = Math.max(out.edge, worst);
        continue;
      }
      out.inner = Math.max(out.inner, worst);
      const px = rig.truth(u + 0.5 / w, v);
      const mx = rig.truth(u - 0.5 / w, v);
      const py = rig.truth(u, v + 0.5 / h);
      const my = rig.truth(u, v - 0.5 / h);
      for (let i = 0; i < 4; i++) {
        const gx = px[i] - mx[i];
        const gy = py[i] - my[i];
        A += gx * gx;
        B += gx * gy;
        C += gy * gy;
        P += gx * er[i];
        Q += gy * er[i];
      }
    }
  const det = A * C - B * B;
  out.shift = Math.max(Math.abs((P * C - Q * B) / det), Math.abs((Q * A - P * B) / det));
  return out;
}
/** One change of size: the picture true at rung `a`, the camera moved, then one frame at rung `b`. */
function change(rig: Rig, a: number, b: number, move: () => void = () => {}): Carried & { outside: number; by: string; resets: number; made: number } {
  rig.stand(a);
  move();
  rig.outside = 0;
  rig.outsideBy = '';
  const resets = CLOUD_REUSE_STATS.resets;
  const made = rig.made;
  rig.rung(b);
  rig.frame();
  return { ...carried(rig), outside: rig.outside, by: rig.outsideBy, resets: CLOUD_REUSE_STATS.resets - resets, made: rig.made - made };
}
const f3 = (x: number): string => x.toFixed(3);
/** Whether a place of the screen is on the post or beside it at the smallest size. */
const nearPost = (u: number, v: number): boolean => u > 0.33 && u < 0.6 && v > 0.35;

// ------------------------------------------------------------------------------------------------ 1. the sizes
if (part(1)) {
  // The displays, CSS pixels: his PC's, a window of it, two Macs, the plain ones, one past the budget, and small odd ones.
  const shows = [[3840, 1600], [1584, 805], [1728, 1117], [1512, 982], [1920, 1080], [2560, 1440], [7680, 4320], [803, 451], [130, 71]];
  /** Every rung at every tier and display, by the pass's own sizing: what disagrees, and how many targets a rung made again. */
  const walk = async (M: Any): Promise<{ bad: string; made: number; rungs: number; seen: Set<string> }> => {
    const rig = await new Rig(M, 130, 71).ready();
    const P = rig.pass;
    const t = P.whole;
    let bad = '';
    let made = 0;
    let rungs = 0;
    const seen = new Set<string>();
    for (const tier of TIERS) {
      standAtQuality(tier);
      for (const [w, h] of shows) {
        rig.resize(w, h);
        rig.rung(0);
        const whole = [0, 0];
        traceSizeOf(w, h, whole);
        let was = Infinity;
        for (let l = 0; l <= DYN_END; l++) {
          rig.rung(l);
          DYN_IN.held = true;
          P.prepareReuse(rig.ctx);
          const before = rig.made;
          P.sizeTrace();
          P.handTrace(P.hist[0].textures[0]);
          if (l > 0) made += rig.made - before;
          rungs++;
          const [uw, uh] = rig.size;
          const part = M.CLOUD_TRACE.part;
          const U = M.CLOUD_U.tr;
          const R = CLOUD_RU;
          const why = (cond: boolean, what: string): void => {
            if (!cond) bad ||= `${tier}, ${w} by ${h}, rung ${l}: ${what}`;
          };
          why(t.width === whole[0] && t.height === whole[1] && P.hist.every((x: Any) => x.width === whole[0] && x.height === whole[1]) && P.quarter.width === quarterOf(whole[0]) && P.quarter.height === quarterOf(whole[1]), 'the targets are not the tier’s own size');
          why(uw >= 1 && uh >= 1 && uw <= whole[0] && uh <= whole[1] && Number.isInteger(uw) && Number.isInteger(uh), `a picture ${uw} by ${uh} past its targets`);
          why(U.x === uw && U.y === uh && R.ct.x === uw && R.ct.y === uh && R.qs.x === quarterOf(uw) && R.qs.y === quarterOf(uh), 'a reader told another size');
          why(t.viewport.z === uw && t.viewport.w === uh && t.viewport.x === 0 && t.viewport.y === 0 && P.quarter.viewport.z === quarterOf(uw) && P.quarter.viewport.w === quarterOf(uh), 'a target drawn into another part');
          why(l === 0 ? uw === whole[0] && uh === whole[1] && part.x === 1 && part.y === 1 && part.z === 1 && part.w === 1 : uw * uh < was, "not the whole picture at the ladder's top, or no smaller than the rung above");
          why(Math.abs(part.x * whole[0] - uw) < 1e-9 && Math.abs(part.y * whole[1] - uh) < 1e-9 && (uw === whole[0] || Math.abs(part.z * whole[0] - (uw - 0.5)) < 1e-9), "the flare's part is not the picture's");
          was = uw * uh;
          seen.add(`${uw % 4},${uh % 4}`);
        }
      }
    }
    standAtQuality('high');
    rig.dispose();
    return { bad, made, rungs, seen };
  };
  const now = await walk(MARCH);
  ok(now.bad === '' && now.rungs === TIERS.length * shows.length * (DYN_END + 1), `at every tier, rung and display (${now.rungs}) the march, the resolve, the composite and the flare are told one size, the targets' viewports are it, it stays inside them, it is all of them at the ladder's top, and every rung below draws a smaller one than the rung above it${now.bad ? `: ${now.bad}` : ''}`);
  ok(now.made === 0 && now.seen.size > 10, `and no rung made a target again; of the sizes over whole tiles of four, ${now.seen.size} of the 16 kinds stood among them`);
  const old = await walk(await withFault<Any>(MARCH_FILE, 'traceSizeOf(w, h, size);\n    const aw', 'this.share[0] = DYN_STATE.trace;\n    traceSizeAt(w, h, this.share, size);\n    const aw'));
  ok(old.made > 0 && old.bad !== '', `(planted: the targets themselves sized by the rung, ${old.made} made again)`);
}

// ------------------------------------------------------------------------------------------------ 2. the ladder's top
if (part(2)) {
  const base = await atBase<Any>(MARCH_FILE, BASE, ['src/sky/clouds/cloudDyn.ts'], BASE_GONE);
  const baseResolve = stoodAt('src/sky/clouds/cloudResolve.ts', BASE);
  if (base && baseResolve) {
    /** Twelve frames, a turn and a move in each, a cut in the eighth: what was drawn, what was handed over, and the pictures. */
    const run = async (M: Any, text: string): Promise<{ drew: string; handed: number[]; seen: number[] }> => {
      const rig = await new Rig(M, 61, 37, text).ready();
      rig.stand(0);
      const drew: string[] = [];
      const handed: number[] = [];
      const seen: number[] = [];
      for (let i = 0; i < 12; i++) {
        rig.camera.rotateY(0.011);
        rig.camera.rotateX(-0.004);
        rig.camera.position.x += 7;
        rig.ctx.cameraCut = i === 7;
        rig.frame();
        drew.push(rig.drew.join('; '));
        const R = CLOUD_RU;
        handed.push(...M.CLOUD_U.tr.toArray(), ...R.qs.toArray(), ...R.ct.toArray(), R.pt.x, R.pt.y, ...R.ru.toArray(), ...R.dc.toArray(), ...R.rd0.toArray(), ...R.rd1.toArray(), ...R.rd2.toArray(), ...R.rf.toArray(), ...R.prevTurn.elements);
        seen.push(...rig.light.d, ...rig.dist.d);
      }
      rig.ctx.cameraCut = false;
      rig.dispose();
      return { drew: drew.join('\n'), handed, seen };
    };
    const his = await run(base, baseResolve);
    const mine = await run(MARCH, RESOLVE_TEXT);
    const apart = (a: number[], b: number[]): number => (a.length === b.length ? a.reduce((n, v, i) => n + (Object.is(v, b[i]) ? 0 : 1), 0) : -1);
    ok(his.drew === mine.drew && apart(his.handed, mine.handed) === 0 && his.seen.length > 0 && apart(his.seen, mine.seen) === 0, `at the ladder's top, twelve frames of a turning, moving camera with a cut among them: the same draws, the same ${mine.handed.length} numbers handed over and the same history, light and distances, as the build before's own pass and resolve, to the bit (${mine.seen.length.toLocaleString('en')} numbers, single floats)`);
    const off = await run(MARCH, planted('const hp = huv.mul(hs).sub(0.5);', 'const hp = huv.mul(hs).sub(0.499);'));
    ok(apart(off.seen, his.seen) !== 0, '(planted: the history read a thousandth of a texel off, and they part)');
  }
}

// ------------------------------------------------------------------------------------------------ 3. a still picture through every pair of sizes
const TURN = (rig: Rig) => (): void => {
  rig.camera.rotateY(0.02);
  rig.camera.rotateX(0.013);
};
const MOVE = (rig: Rig) => (): void => {
  rig.camera.position.x += 37;
  rig.camera.position.z -= 55;
  rig.camera.position.y += 9;
};
if (part(3)) {
  leanOff();
  const rig = await new Rig(MARCH, 67, 39).ready();
  let n = 0;
  let worst = { shift: 0, inner: 0, edge: 0, post: 0 };
  let at = '';
  let outside = 0;
  let resets = 0;
  let made = 0;
  const sizes: string[] = [];
  for (const tier of TIERS) {
    standAtQuality(tier);
    leanOff();
    for (const a of SIZES)
      for (const b of SIZES) {
        if (a === b) continue;
        const c = change(rig, a, b);
        n++;
        outside += c.outside;
        resets += c.resets;
        made += c.made;
        if (c.shift > worst.shift) at = `${tier}, rung ${a} to ${b}`;
        worst = { shift: Math.max(worst.shift, c.shift), inner: Math.max(worst.inner, c.inner), edge: Math.max(worst.edge, c.edge), post: Math.max(worst.post, c.post) };
        if (a === 0) sizes.push(rig.size.join(' by '));
      }
  }
  standAtQuality('high');
  leanOff();
  ok(n === 36 && worst.shift < 0.02, `a still picture carried once through each of ${n} changes of size (each way among a tier's four: its own and ${sizes.join(', ')}) shifts by ${worst.shift.toFixed(4)} of a texel at the most (${at})`);
  // (Round the post: a cockpit's frame, whose light is nought with the whole sky behind it: a cloud laid on it, or its emptiness left in the
  // sky, would stand off by the light itself, 1.)
  ok(worst.inner < 0.02 && worst.edge < 0.1 && worst.post < 0.25, `it stands off what is there by ${f3(worst.inner)} at the most in the open, ${f3(worst.edge)} at the edges and corners and ${f3(worst.post)} round a post, of a light of about 1`);
  ok(outside === 0 && resets === 0 && made === 0, "nothing outside a picture's part was read, the history was never begun again and no target was made");
  rig.dispose();

  const FAULTS: [string, string, (c: Carried & { outside: number }) => boolean, number, number][] = [
    ["the history counted at this frame's size", planted('const hs = R.pt.zw;', 'const hs = size;'), (c) => c.inner > 0.5, 0, 3],
    ['the same, growing', planted('const hs = R.pt.zw;', 'const hs = size;'), (c) => c.outside > 0, 3, 0],
    ['half a texel lost in it', planted('const hp = huv.mul(hs).sub(0.5);', 'const hp = huv.mul(hs);'), (c) => c.shift > 0.4, 2, 1],
    ["its reads held to this frame's size, not its own", planted('const hMax = hs.sub(1);', 'const hMax = size.sub(1);'), (c) => c.outside > 0, 3, 0],
    ['its distances counted in the whole texture', planted('hd.load(ivec2(clamp(floor(huv.mul(hs)), vec2(0), hMax)))', 'hd.sample(huv).level(0)'), (c) => c.outside > 0, 3, 2],
  ];
  for (const [what, text, caught, a, b] of FAULTS) {
    const bad = await new Rig(MARCH, 67, 39, text).ready();
    const c = change(bad, a, b);
    ok(caught(c), `(planted: ${what}, rung ${a} to ${b}: ${f3(c.inner)} off in light, a shift of ${f3(c.shift)}, ${c.outside.toLocaleString('en')} reads outside the part)`);
    bad.dispose();
  }
}

// ------------------------------------------------------------------------------------------------ 4. a turning and a moving camera on the change's frame
if (part(4)) {
  leanOff();
  const rig = await new Rig(MARCH, 67, 39).ready();
  const pairs: [number, number][] = [[0, 0], [0, 1], [1, 2], [2, 3], [0, 3], [3, 2], [2, 1], [1, 0], [3, 0]];
  for (const [name, move] of [['turns', TURN(rig)], ['moves', MOVE(rig)]] as const) {
    let shift = 0;
    let inner = 0;
    let still = 0;
    let outside = 0;
    for (const [a, b] of pairs) {
      rig.home();
      const c = change(rig, a, b, move);
      outside += c.outside;
      if (a === b) still = c.inner;
      else {
        shift = Math.max(shift, c.shift);
        inner = Math.max(inner, c.inner);
      }
    }
    ok(shift < 0.05 && inner < 0.05 && outside === 0, `the camera ${name} on the very frame of a change (${pairs.length - 1} changes): the picture is found where it went, ${shift.toFixed(4)} of a texel off at the most, ${f3(inner)} off in light (${f3(still)} with no change), nothing read outside`);
  }
  rig.dispose();
  leanOn();
}

// ------------------------------------------------------------------------------------------------ 5. what the screen shows across the changes
if (part(5)) {
  // The game's own dials; each ray's light with a grain of its own, drawn afresh a pixel a march (a tenth each way), as a march's start
  // offsets and thin steps leave one. The screen is read as the composite reads it, at the same places whatever size the picture is.
  const hash = (x: number, y: number, f: number): number => {
    let h = (x * 374761393 + y * 668265263 + f * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const STAND = 8;
  const WALK = [0, 3, 2, 1, 0];
  const PLACES: [number, number][] = [];
  for (let j = 0; j < 12; j++) for (let i = 0; i < 20; i++) if (!nearPost((i + 0.5) / 20, (j + 0.5) / 12)) PLACES.push([(i + 0.5) / 20, (j + 0.5) / 12]);
  /**
   * The walk's screens, one a frame, away from the post (whose edge the size itself softens): the most a frame moved the screen from the
   * one before, as a whole (`mean`) and place by place (`move`, their root mean square), on the frames between changes; the same on the
   * changes' own (`meanStep`, the most; `steps`, each).
   */
  const walk = async (M: Any): Promise<{ mean: number; meanStep: number; move: number; steps: number[] }> => {
    const rig = await new Rig(M, 49, 29).ready();
    rig.grain = (x, y, f) => 0.2 * (hash(x, y, f) - 0.5);
    rig.stand(0);
    let was: number[] | null = null;
    const out = { mean: 0, meanStep: 0, move: 0, steps: [] as number[] };
    for (let k = 0; k < WALK.length; k++) {
      rig.rung(WALK[k]);
      // (The first stand settles into the grain before any of it is read.)
      for (let f = k > 0 ? 0 : -STAND; f < STAND; f++) {
        rig.frame();
        const now = PLACES.map(([u, v]) => rig.laidAt(u, v).tr[0]);
        if (was && (k > 0 || f > 0)) {
          let sum = 0;
          let sq = 0;
          for (let i = 0; i < now.length; i++) {
            sum += now[i] - was[i];
            sq += (now[i] - was[i]) ** 2;
          }
          const mean = Math.abs(sum / now.length);
          const move = Math.sqrt(sq / now.length);
          if (f === 0) {
            out.meanStep = Math.max(out.meanStep, mean);
            out.steps.push(move);
          } else {
            out.mean = Math.max(out.mean, mean);
            out.move = Math.max(out.move, move);
          }
        }
        was = now;
      }
    }
    rig.dispose();
    return out;
  };
  const now = await walk(MARCH);
  const reset = await walk(await withFault<Any>(MARCH_FILE, 'this.whole.viewport.set(0, 0, uw, uh);', 'this.whole.viewport.set(0, 0, uw, uh);\n    if (this.hist[this.hLast].viewport.z !== uw) R.ru.z = 1;'));
  // (Not a judge of the look, which is his: only that a change is no new beginning. A smaller picture reads one texel where several stood,
  // so on the frame it shrinks the grain itself is drawn afresh, once, and nothing else is: down, a place moves by the grain; up, the same
  // picture is only stretched.)
  const most = (a: number[]): number => Math.max(...a);
  ok(most(now.steps.slice(1)) < 1.5 * now.move && now.steps[0] < 0.06 && now.meanStep < 0.01, `with a grain of a tenth in every ray, the rungs on the way back up move a place of the screen by ${now.steps.slice(1).map(f3).join(', ')} of a light of about 1, where the grain itself moves it by up to ${f3(now.move)} a frame between, and the jump to the end by ${f3(now.steps[0])}; the screen's light as a whole by ${f3(now.meanStep)} at the most, ${f3(now.mean)} between`);
  ok(reset.steps.every((s, i) => s > 2.5 * now.steps[i]) && most(reset.steps) > 0.1, `(planted: a rung that begins the history again moves it by ${reset.steps.map(f3).join(', ')}: a flash of the new rays' grain at every change)`);
}

// ------------------------------------------------------------------------------------------------ 6. the controller walked down and up
if (part(6)) {
  const walk = async (M: Any): Promise<{ resets: number; made: number; sizes: Set<string>; wrong: number; late: number; levels: string; frames: number }> => {
    const rig = await new Rig(M, 1728, 1117).ready();
    rig.dry = true;
    DYN_CLOCK.trusted = false;
    Object.assign(DYN_TUNE, START);
    DYN_TUNE.calm = 0.5;
    dynReset(DYN_STATE);
    DYN_IN.held = false;
    DYN_IN.main = 3;
    rig.frame();
    const resets = CLOUD_REUSE_STATS.resets;
    const made = rig.made;
    const sizes = new Set<string>();
    let wrong = 0;
    let late = 0;
    let frames = 0;
    const asked = [0, 0];
    const levels: number[] = [DYN_STATE.level];
    let was = rig.size.join();
    // A load that comes on by degrees, goes, comes on all at once and goes: down a rung at a time, back up, the panic's jump, back up.
    for (const [ms, n] of [[10, 60], [25, 160], [10, 700], [50, 6], [10, 700]]) {
      DYN_IN.interval = ms;
      for (let i = 0; i < n; i++) {
        rig.frame();
        frames++;
        if (`${CLOUD_RU.pt.z},${CLOUD_RU.pt.w}` !== was) wrong++;
        was = rig.size.join();
        traceSizeAt(1728, 1117, new Float64Array([DYN_STATE.trace]), asked);
        if (was !== asked.join()) late++;
        sizes.add(was);
        if (DYN_STATE.level !== levels[levels.length - 1]) levels.push(DYN_STATE.level);
      }
    }
    DYN_IN.held = true;
    const out = { resets: CLOUD_REUSE_STATS.resets - resets, made: rig.made - made, sizes, wrong, late, levels: levels.join(' '), frames };
    rig.dispose();
    Object.assign(DYN_TUNE, START);
    return out;
  };
  const now = await walk(MARCH);
  ok(now.resets === 0 && now.made === 0 && now.wrong === 0, `the controller walked by its own load (${now.levels}) over ${now.frames} frames: the history never begun again, no target made, and every frame read last frame's history at the size last frame drew (${[...now.sizes].join('; ')})`);
  ok(now.levels === '0 1 2 3 2 1 0 3 2 1 0' && now.sizes.size === 4 && now.late === 0, "down a rung at a time, up, the jump to the end, and up again, each frame's picture the size of the rung that very frame stands on");
  const behind = await walk(await withFault<Any>(MARCH_FILE, 'this.share[0] = DYN_STATE.trace;\n      traceSizeAt(w, h, this.share, size);', 'traceSizeAt(w, h, this.share, size);\n      this.share[0] = DYN_STATE.trace;'));
  ok(behind.late > 0, `(planted: the size taken from the frame before's rung: ${behind.late} frames behind it)`);
  const old = await walk(await withFault<Any>(MARCH_FILE, 'traceSizeOf(w, h, size);\n    const aw', 'this.share[0] = DYN_STATE.trace;\n    traceSizeAt(w, h, this.share, size);\n    const aw'));
  ok(old.resets > 0 && old.made > 0, `(planted: the targets sized by the rung: ${old.made} made again and the history begun again ${old.resets} times)`);
  const own = await walk(await withFault<Any>(MARCH_FILE, 'R.pt.z = last.viewport.z;', 'R.pt.z = this.size[0];'));
  ok(own.wrong > 0, `(planted: the history read at this frame's width: wrong on ${own.wrong} frames, the changes')`);

  // The window made another size, the tier moved, the dial moved: the targets are made again, empty, so that very frame takes nothing
  // from them. (A cleared texel's ray end is nought, so a near surface, a cockpit's, would take it for its own: black for sixteen frames.)
  const remade = async (M: Any, text = RESOLVE_TEXT): Promise<{ marks: number[]; post: number; after: number[] }> => {
    const rig = await new Rig(M, 61, 37, text).ready();
    const marks: number[] = [];
    const after: number[] = [];
    let post = 0;
    const moves: (() => void)[] = [() => rig.resize(53, 31), () => standAtQuality('medium'), () => tuneMarch({ trace: 0.6 }), () => (CLOUD_STARTS.free('trace'), standAtQuality('high'))];
    for (const move of moves) {
      rig.stand(0);
      move();
      const made = rig.made;
      rig.frame();
      assert.ok(rig.made > made, 'the targets were made again');
      marks.push(CLOUD_RU.ru.z);
      post = Math.max(post, carried(rig).post);
      rig.dry = true;
      rig.frame();
      rig.dry = false;
      after.push(CLOUD_RU.ru.z);
    }
    rig.dispose();
    return { marks, post, after };
  };
  const mine = await remade(MARCH);
  const late = await remade(await withFault<Any>(MARCH_FILE, 'R.ru.z = 1;\n        this.fresh = true;', 'this.fresh = true;'));
  ok(mine.marks.join() === '1,1,1,1' && mine.after.join() === '0,0,0,0' && mine.post < 0.3, `a window made another size, a tier, the dial and a tier back: the history is begun again on the very frame its targets are made, and only then (a post 1.5 m away off by ${f3(mine.post)} at the most, the new rays' own)`);
  ok(late.marks.join() === '0,0,0,0' && late.post > 0.9, `(planted: the mark left to the next frame's asking, which never comes, this frame's resolve having taken it for done: the emptied history is taken by that post, off by ${f3(late.post)}, black where it lets all through)`);
  const base = await atBase<Any>(MARCH_FILE, BASE, ['src/sky/clouds/cloudDyn.ts'], BASE_GONE);
  const baseResolve = stoodAt('src/sky/clouds/cloudResolve.ts', BASE);
  if (base && baseResolve) {
    const his = await remade(base, baseResolve);
    ok(his.marks.join() === late.marks.join() && his.post > 0.9, `(and so the build before drew it, out of git: off by ${f3(his.post)})`);
  }
}

// ------------------------------------------------------------------------------------------------ 7. a ray of its own for every pixel
if (part(7)) {
  const cover = async (M: Any, tiers: readonly (typeof TIERS)[number][]): Promise<{ bad: string; sizes: string[] }> => {
    const rig = await new Rig(M, 47, 29).ready();
    let bad = '';
    const sizes: string[] = [];
    for (const tier of tiers) {
      standAtQuality(tier);
      for (const l of [1, 2, 3]) {
        rig.stand(l);
        rig.marched.length = 0;
        for (let i = 0; i < 16; i++) rig.frame();
        const [w, h] = rig.size;
        const hit = new Map<string, number>();
        // (A ray past a last tile's edge marches no pixel: its neighbours alone read it.)
        for (const [x, y] of rig.marched) if (x < w && y < h) hit.set(`${x},${y}`, (hit.get(`${x},${y}`) ?? 0) + 1);
        if (hit.size !== w * h || [...hit.values()].some((n) => n !== 1)) bad ||= `${tier}, rung ${l}: ${hit.size} of ${w * h}`;
        sizes.push(`${w} by ${h}`);
      }
    }
    standAtQuality('high');
    rig.dispose();
    return { bad, sizes };
  };
  const now = await cover(MARCH, TIERS);
  ok(now.bad === '', `every pixel of the part is marched once in sixteen frames at ${now.sizes.join(', ')}${now.bad ? `: ${now.bad}` : ''}`);
  const cut = await cover(await withFault<Any>(MARCH_FILE, 'const qw = quarterOf(uw);', 'const qw = uw >> 2;'), ['high']);
  ok(cut.bad !== '', `(planted: the last tile left out where the size does not fill it, ${cut.bad} marched)`);
}

// ------------------------------------------------------------------------------------------------ 8. the draws that go wrong, and the other readers
if (part(8)) {
  leanOff();
  // A march, or a resolve, that throws on the very frame of a change, the march in bands: the next frame draws as though nothing had been.
  const thrown = async (M: Any): Promise<{ bad: string; shift: number; outside: number }> => {
    const rig = await new Rig(M, 61, 37).ready();
    let bad = '';
    let shift = 0;
    let outside = 0;
    tuneMarch({ marchBands: 4 });
    DYN_TUNE.bandFrom = 0;
    for (const at of ['march', 'resolve']) {
      for (const [a, b] of [[0, 3], [3, 0], [1, 2]]) {
        rig.stand(a);
        rig.failAt = at;
        rig.rung(b);
        let threw = false;
        try {
          rig.frame();
        } catch {
          threw = true;
        }
        rig.failAt = '';
        const targets = [rig.pass.quarter, rig.pass.whole, ...rig.pass.hist];
        if (!threw || rig.r.autoClear !== true || targets.some((t: Any) => t.scissorTest || t.scissor.w !== t.height || t.scissor.z !== t.width)) bad ||= `${at}, rung ${a} to ${b}: a scissor or the clear left as the draw had it`;
        rig.outside = 0;
        rig.frame();
        const c = carried(rig);
        shift = Math.max(shift, c.shift, c.inner);
        outside += rig.outside;
        if (rig.drew[0] === undefined || !/ rows 0 to /.test(rig.drew[0])) bad ||= 'the march was not in bands';
      }
    }
    tuneMarch({ marchBands: 1 });
    DYN_TUNE.bandFrom = START.bandFrom;
    rig.dispose();
    return { bad, shift, outside };
  };
  const now = await thrown(MARCH);
  ok(now.bad === '' && now.shift < 0.06 && now.outside === 0, `a march or a resolve that throws on the frame of a change leaves no scissor and no clear behind it, and the next frame reads the history that stands at the size it was drawn at (${f3(now.shift)} off at the most, nothing read outside)${now.bad ? `: ${now.bad}` : ''}`);
  const both = await thrown(await withFault<Any>(MARCH_FILE, 'this.whole.viewport.set(0, 0, uw, uh);', 'this.whole.viewport.set(0, 0, uw, uh);\n    for (const t of this.hist) t.viewport.set(0, 0, uw, uh);'));
  ok(both.outside > 0, `(planted: both histories told the new size before either is drawn: ${both.outside.toLocaleString('en')} reads outside)`);

  // The bands' picture is the one render's at every size; and the fill-in off draws into the part and is read from it.
  const rig = await new Rig(MARCH, 61, 37).ready();
  let same = 0;
  const rows: string[] = [];
  for (const l of SIZES) {
    const seen: string[] = [];
    for (const bands of [1, 4]) {
      tuneMarch({ marchBands: bands });
      DYN_TUNE.bandFrom = 0;
      (rig.pass as Any).frameNo = 5;
      rig.stand(l);
      rig.frame();
      seen.push(Array.from(rig.light.d).join());
      if (bands === 4) rows.push(rig.drew.filter((d) => /march/.test(d)).map((d) => d.replace(/.*rows /, '').replace(' to ', '-')).join(' '));
    }
    if (seen[0] === seen[1]) same++;
  }
  tuneMarch({ marchBands: 1 });
  DYN_TUNE.bandFrom = START.bandFrom;
  ok(same === SIZES.length && rows.every((r) => r.split(' ').length === 4), `the march in four bands draws the one render's picture to the bit at each size, the bands sharing out the part's own rows (${rows.join('; ')})`);
  leanOn();

  // Every reader after the resolve, at every size, corners among the places: the composite's and the motion's read, and the flare's.
  const flareText = gameText('src/sky/night/gpuFlare.ts');
  const line = /const throughAt = \(x: Any, y: Any\): Any => ([^\n]*);\n/.exec(flareText);
  if (!line) throw new Error("the flare's read of the trace has moved");
  const E = standInMakers(true) as Record<string, Any>;
  const flareAt = (expr: string, u: number, v: number): number => {
    const t = MARCH.CLOUD_TRACE.value!;
    const trace = { sample: (p: Nd) => ({ level: (): Nd => KITS[0].nv([0, 0, 0, rig.filtered(t, p.n[0], p.n[1])]) }) };
    const run = new Function('float', 'vec2', 'min', 'clamp', 'trace', 'part', 'x', 'y', `return ${expr};`) as (...a: unknown[]) => Nd;
    const n = KITS[0].nv;
    return run(E.float, E.vec2, E.min, E.clamp, trace, kept(KITS[0], MARCH.CLOUD_TRACE.part), n([u]), n([v])).n[0];
  };
  const places: [number, number][] = [];
  for (let j = 0; j <= 12; j++) for (let i = 0; i <= 20; i++) places.push([i / 20, j / 12]);
  const inside = (u: number, v: number): [number, number] => [Math.min(Math.max(u, 1e-3), 1 - 1e-3), Math.min(Math.max(v, 1e-3), 1 - 1e-3)];
  for (const reuse of [1, 0]) {
    tuneMarch({ reuse });
    let laid = 0;
    let flare = 0;
    let moved = 0;
    let outside = 0;
    const drew: string[] = [];
    for (const l of SIZES) {
      rig.stand(l);
      rig.frame();
      rig.frame();
      drew.push(rig.drew[0].replace('fx.gpu.clouds.march ', ''));
      rig.outside = 0;
      for (const [u, v] of places) {
        const [su, sv] = inside(u, v);
        if (nearPost(su, sv)) continue;
        const want = rig.truth(su, sv);
        const got = rig.laidAt(su, sv).tr;
        for (let i = 0; i < 4; i++) laid = Math.max(laid, Math.abs(got[i] - want[i]));
        flare = Math.max(flare, Math.abs(flareAt(line[1], u, v) - want[3]));
        const m = rig.motionAt(su, sv);
        moved = Math.max(moved, Math.abs(m[0]), Math.abs(m[1]));
      }
      outside += rig.outside;
    }
    ok(laid < 0.15 && flare < 0.1 && moved < 1e-4 && outside === 0, `${reuse ? 'the fill-in' : 'the fill-in off, every ray each frame'} (${drew.join(', ')} rays): at ${places.length} places of the screen, its corners among them, the composite reads the cloud there within ${f3(laid)}, the flare within ${f3(flare)}, a still sky moves by nothing, and nothing outside the part is read at any size`);
  }
  tuneMarch({ reuse: 1 });
  rig.stand(DYN_END);
  rig.frame();
  rig.outside = 0;
  for (const [u, v] of places) flareAt(line[1].replace(', part.zw)', ', vec2(1, 1))'), u, v);
  ok(rig.outside > 0, `(planted: the flare's read not held at the middle of the last texel: ${rig.outside} reads of what stands outside)`);
  rig.outside = 0;
  let wrong = 0;
  for (const [u, v] of places) if (!nearPost(u, v)) wrong = Math.max(wrong, Math.abs(flareAt(line[1].replace('.mul(part.xy)', ''), u, v) - rig.truth(...inside(u, v))[3]));
  ok(wrong > 0.2, `(planted: the flare's place not brought into the part: off by ${f3(wrong)})`);
  rig.dispose();
}
// ------------------------------------------------------------------------------------------------ 9. two quick moves of Quality
if (part(9)) {
  /**
   * The march's programs asked for again (another count of light reads), and the pictures made another size before three has come to making them. three reads the
   * format from the target it was asked against as it makes a program, and a target made another size has none until it is drawn into again
   * (`WebGPUPipelineUtils.createRenderPipeline`, `Textures`' own dispose): what was asked, against what kind, and how many found their picture gone.
   */
  const moves = async (M: Any): Promise<{ asked: number; gone: number; kinds: string }> => {
    const rig = await new Rig(M, 130, 71).ready();
    const kindOf = (t: THREE.RenderTarget): string => `${t.textures.length} of ${t.texture.format}, ${t.texture.type}, depth ${t.depthBuffer}, stencil ${t.stencilBuffer}, samples ${t.samples}`;
    const asked: { into: THREE.RenderTarget; gone: boolean }[] = [];
    let make = (): void => {};
    const turn = new Promise<void>((done) => (make = done));
    rig.r.compileAsync = (): Promise<void> => {
      const a = { into: rig.r.getRenderTarget() as THREE.RenderTarget, gone: false };
      a.into.addEventListener('dispose', () => (a.gone = true));
      asked.push(a);
      return turn;
    };
    tuneMarch({ lightCone: 4 });
    rig.frame();
    await new Promise((res) => setTimeout(res, 5));
    tuneMarch({ trace: TUNE0.trace * 0.5 });
    const made = rig.made;
    rig.frame();
    assert.ok(rig.made > made, 'the pictures were made another size meanwhile');
    make();
    await new Promise((res) => setTimeout(res, 5));
    // (And what the warm-up is handed, by the same rule: nothing a frame makes another size.)
    const own = [rig.pass.quarter, rig.pass.whole, ...rig.pass.hist] as THREE.RenderTarget[];
    const warm = (rig.pass.materials() as { into?: THREE.RenderTarget }[]).filter((i) => i.into !== undefined && own.includes(i.into)).length;
    const wants = new Set(own.map(kindOf));
    const out = { asked: asked.length, gone: asked.filter((a) => a.gone).length + warm, kinds: [...new Set(asked.map((a) => kindOf(a.into)))].filter((k) => !wants.has(k)).join('; ') };
    tuneMarch({ lightCone: TUNE0.lightCone, trace: TUNE0.trace });
    rig.dispose();
    return out;
  };
  const now = await moves(MARCH);
  ok(now.asked >= 4 && now.gone === 0 && now.kinds === '', `the pictures made another size while ${now.asked} programs are being made for them: each is made against a picture that stands, of the very kind it is drawn into${now.kinds === '' ? '' : ` (not ${now.kinds})`}`);
  const trace = await moves(await withFault<Any>(MARCH_FILE, 'const prev = r.getRenderTarget();\n    r.setRenderTarget(into);', 'const prev = r.getRenderTarget();\n    r.setRenderTarget(into === WARM_TRACE ? this.whole : into);'));
  ok(trace.gone >= 4, `(planted: compiled against the trace itself, as it was: ${trace.gone} of ${trace.asked} made for a picture that is gone, which the card refuses)`);
}
Object.assign(DYN_TUNE, START);
console.log(`\ncloudSize: ${checks} checks passed`);
process.exit(0);
