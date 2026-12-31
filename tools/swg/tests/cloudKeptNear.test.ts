// The kept pictures of the clouds that stand near (`src/sky/clouds/cloudKept.ts`' second shelf, asked for by `cloudHowFar.ts`): under a closed sky of rain, and in a fair one with the
// slider under ten kilometres. Every check steps the game's own frame with no card, as `cloudKeptSets.test.ts` does for the far ones:
//
//   1. the sheet: a set's dome and the patches of its two rings stand in it, none on another, at every setting; what it takes of the card's memory; and none where none is asked for
//   2. the parts of a set, the far pictures behind it and nothing else have a cloud between them, however far off it stands
//   3. in a rain, the eye at rest, on foot, in a speeder and in ships: a near set is shown only before a whole far sky, is whole before that, is no farther from its place than it may
//      be, and one strip is drawn a frame for the two shelves together
//   4. a rain that comes and goes, with every cloud walked otherwise and with the slider at 15 km: what is shown changes in whole steps, each side always the whole of its part; the
//      slider's own pictures stand again after it; and an eye that comes up into the deck gives the rain's back
//   5. a cloud overhead seen from beside, under or over the place its set was made for is laid where it stands, and a near one hides a farther one as it should
//   6. a frame allocates nothing
//
// Run: node --expose-gc tools/swg/tests/cloudKeptNear.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import { TslV, tslMakers, tslRun } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const load = async (p: string): Promise<Any> => await import(pathToFileURL(join(ROOT, 'src', p)).href);
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const K = await load('sky/clouds/cloudKept.ts');
const B = await load('sky/clouds/cloudBorder.ts');
const H = await load('sky/clouds/cloudHowFar.ts');
const T = await load('sky/clouds/cloudStormTable.ts');
const G = await load('sky/clouds/cloudKeptGpu.ts');
const Q = await load('ui/qualityStarts.ts');
T.stormWideInto();
const { KEPT_IN, KEPT_TUNE, KEPT_SAYS, KEPT_VIEW, KEPT_PIECE, KEPT_LAID, KEPT_LAY, KEPT_NEAR_SHEET: SHEET, KEPT_STATE: S } = K;
const { FAR_IN, FAR_NOW, FAR_RULE } = H;
const { BORDER_IN } = B;
const NEAR = S.NEAR;
/** A lane of a seat of a shelf. */
const far = (s: number, lane: number): number => S.SEATS[s * S.SEAT + lane];
const near = (s: number, lane: number): number => NEAR.seats[s * S.SEAT + lane];
const both = (of: (s: number, lane: number) => number): number => of(0, S.S_SHARE) + of(1, S.S_SHARE);

const DT = 1 / 60;
const FOOT = 600;
const START = { ...KEPT_TUNE };
const START_NOW = [...FAR_NOW];
interface Run {
  now: number;
  tau: number;
  x: number;
  y: number;
  z: number;
  /** How closed the rain has made the sky. */
  rain: number;
  /** The weather's level, and the one it is on its way to. */
  level: number;
  to: number;
}
const run = (): Run => ({ now: 100, tau: 5000, x: 0, y: 2, z: 0, rain: 1, level: 4, to: 4 });
const fresh = (o: Record<string, number>): void => {
  K.keptForget();
  Object.assign(KEPT_TUNE, START, o);
  KEPT_VIEW.fill(0);
  K.KEPT_GREY[0] = 1;
  KEPT_SAYS[0] = 1;
  KEPT_SAYS[1] = 0;
  T.STORM_LIST_N[0] = 0;
  FAR_NOW.set(START_NOW);
  K.keptSheetLay();
};
/** What the run says of a frame (`cloudRun.ts`): the clocks, the eye, the heights, the winds, the rain and where the weather goes. */
const feed = (r: Run): void => {
  KEPT_IN[K.IN_TAU] = r.tau;
  KEPT_IN[K.IN_NOW] = r.now;
  KEPT_IN[K.IN_X] = r.x;
  KEPT_IN[K.IN_Y] = r.y;
  KEPT_IN[K.IN_Z] = r.z;
  KEPT_IN[K.IN_DAY] = 0.4;
  KEPT_IN[K.IN_ANY] = 1;
  KEPT_IN[K.IN_FOOT] = FOOT;
  KEPT_IN[K.IN_TOP] = 4200;
  KEPT_IN[K.IN_HEAPS] = 5000;
  KEPT_IN[K.IN_VERSION] = 3;
  KEPT_IN[K.IN_MIDDLE] = 1;
  KEPT_IN[K.IN_LOW] = 9 * r.tau;
  KEPT_IN[K.IN_LOW + 2] = 9;
  KEPT_IN[K.IN_MID] = 6 * r.tau;
  KEPT_IN[K.IN_MID + 1] = 20 * r.tau;
  KEPT_IN[K.IN_MID + 2] = 6;
  KEPT_IN[K.IN_MID + 3] = 20;
  KEPT_IN[K.IN_LEVEL] = r.level;
  FAR_IN[H.FAR_CLOUD] = 0.4;
  FAR_IN[H.FAR_RAIN] = r.rain;
  FAR_IN[H.FAR_TO] = r.to;
};
/** The frame's own steps: how far, the sets, the border. */
const step = (): void => {
  H.howFarFrame();
  K.keptStep();
  B.borderStep();
};
interface Seen {
  /** Frames in which a set was shown that was not whole, or a near one without the whole far sky behind it, or a shelf's shares did not add to one or to nothing. */
  early: number;
  bare: number;
  parts: number;
  /** The farthest any stood off its place, a share of what it may (weighed by its own share), and metres. */
  off: number;
  metres: number;
  dots: number;
  begun: number;
}
/** The near strips drawn, where anybody listens. */
let heard: number[][] | null = null;
const seen = (): Seen => ({ early: 0, bare: 0, parts: 0, off: 0, metres: 0, dots: 0, begun: 0 });
const frame = (r: Run, o: Seen): void => {
  feed(r);
  const was = NEAR.now[S.N_SETS];
  step();
  o.begun += NEAR.now[S.N_SETS] - was;
  const [f, n] = [both(far), both(near)];
  for (const a of [f, n]) if (a !== 0 && Math.abs(a - 1) > 1e-12) o.parts++;
  if (n > 0 && !(f > 1 - 1e-12 && [0, 1].every((s) => !(far(s, S.S_SHARE) > 0) || far(s, S.S_FROM) === K.NEAR_END))) o.bare++;
  for (let s = 0; s < 2; s++) {
    if ((far(s, S.S_SHARE) > 0 && far(s, S.S_WHOLE) < 0.5) || (near(s, S.S_SHARE) > 0 && near(s, S.S_WHOLE) < 0.5)) o.early++;
    if (!(near(s, S.S_SHARE) > 0)) continue;
    const d = Math.max(Math.hypot(r.x - near(s, S.S_X), r.z - near(s, S.S_Z)), Math.abs(r.y - near(s, S.S_Y)));
    o.off = Math.max(o.off, (near(s, S.S_SHARE) * d) / near(s, S.S_WAY));
    o.metres = Math.max(o.metres, near(s, S.S_SHARE) * d);
  }
  let dots = 0;
  while (KEPT_PIECE[0] > 0.5) {
    dots += KEPT_PIECE[5] * KEPT_PIECE[6];
    if (KEPT_PIECE[22] > 0.5) heard?.push([...KEPT_PIECE]);
    K.keptPieceDrawn();
  }
  o.dots = Math.max(o.dots, dots);
  r.now += DT;
  r.tau += DT;
};
/** Stepped until a whole near set has all of what is near, or given up. */
const settle = (r: Run, o: Seen, most = 20): number => {
  const t0 = r.now;
  while (r.now - t0 < most && both(near) < 1) frame(r, o);
  return r.now - t0;
};

/** A storm onto the table's list: its place from the eye, its top, a tower and an anvil. */
const storm = (away: number, bearing: number, top: number): void => {
  const o = T.STORM_LIST_N[0] * T.STORM_LIST_FLOATS;
  T.STORM_LIST.fill(0, o, o + T.STORM_LIST_FLOATS);
  T.STORM_LIST[o + 1] = Math.sin(bearing) * away;
  T.STORM_LIST[o + 2] = Math.cos(bearing) * away;
  T.STORM_LIST[o + 6] = top;
  T.STORM_LIST[o + 7] = 6000;
  T.STORM_LIST[o + 8] = 30000;
  T.STORM_LIST[o + 9] = 8000;
  T.STORM_LIST[o + 10] = 1;
  T.STORM_LIST_N[0] += 1;
};

/** One whole near set's strips as they are asked for. */
const stripsOf = (r: Run): number[][] => {
  const o = seen();
  heard = [];
  while (near(0, S.S_WHOLE) < 0.5 && r.now < 130) frame(r, o);
  const out = heard;
  heard = null;
  return out;
};
/** A far set's first ring's, whose change is where a near set ends. */
const FAR_TAKES = [0, 0];

// ---------------------------------------------------------------- 1. the sheet, and 2. the parts
{
  fresh({});
  ok(START.rain === 0 && START.from === 0 && SHEET[2] === 0 && !K.keptAsked(), 'the game starts with none asked for: no room for them, and nothing to be made ready');
  fresh({ from: 15 });
  const by = SHEET[2] === 0;
  fresh({ from: 15, rain: 1 });
  K.KEPT_GREY[0] = 0;
  K.keptSheetLay();
  ok(by && SHEET[2] === 0, 'none either with the slider at 15 km, nor on a world whose rain leaves gaps, whatever the switch says');
  let apart = true;
  let within = true;
  let share = 0;
  let n = 0;
  for (const dots of [4, 8, 12, 18])
    for (const [set, rain] of [[{ rain: 1 }, 1], [{ from: 3, itself: 0 }, 0], [{ from: 3, itself: 0, rain: 1 }, 1]] as [Record<string, number>, number][])
      for (const storms of [0, 4]) {
        fresh({ near: dots, ...set });
        for (let i = 0; i < storms; i++) storm(1000 + 3600 * i, 0.3 + 1.6 * i, 12000);
        const r = run();
        r.rain = rain;
        const strips = stripsOf(r);
        const owner = new Uint8Array(SHEET[0] * SHEET[1]);
        for (const p of strips)
          for (let y = p[4]; y < p[4] + p[6]; y++)
            for (let x = p[3]; x < p[3] + p[5]; x++) {
              if (x < 0 || y < 0 || x >= SHEET[0] || y >= SHEET[1]) within = false;
              else if (++owner[y * SHEET[0] + x] > 1) apart = false;
            }
        within &&= SHEET[0] <= 8192 && strips.reduce((a, p) => a + p[5] * p[6], 0) === near(0, S.S_DOTS);
        const ends = [0, 1, 2].map((q) => strips.find((p) => p[10] === q)!);
        assert.ok(ends.every((p) => p) && ends[0][28] === 1 && ends[1][28] === 0 && ends[0][4] === 0);
        for (let q = 0; q < 2; q++) if (far(q, S.S_WHOLE) > 0.5) FAR_TAKES.splice(0, 2, far(q, S.S_FROM) * (1 - KEPT_TUNE.width), far(q, S.S_FROM));
        for (let d = 0; d < 20000; d += 37) {
          let sum = B.borderTakenOf(G.KEPT_NUM, d, FAR_TAKES[0], FAR_TAKES[1]);
          for (const p of ends) if (d >= p[14] && (d < p[15] || d === p[15])) sum += G.keptCutOf(G.KEPT_NUM, d, p[24], p[25], p[26], p[27]);
          share = Math.max(share, Math.abs(sum - 1));
          n++;
        }
      }
  ok(within && apart, 'a near set’s dome and its rings’ patches stand in its sheet, none on another, at four settings of the dots, in rain and in a fair sky, storms overhead and near');
  ok(share < 1e-12 && FAR_TAKES[0] === 12000 && n > 10000, `of a cloud at any distance the dome, the rings and the far pictures have the whole between them, never more (within ${share.toExponential(1)} at ${n} places)`);
  const MB = (set: Record<string, number>): string =>
    ['low', 'medium', 'high', 'ultra']
      .map((name) => {
        fresh(set);
        Q.standAtQuality(name);
        K.keptSheetLay();
        const said = Math.round((SHEET[2] * 32) / 1e6);
        return said;
      })
      .join(', ');
  const rain = MB({ rain: 1 });
  const fair = MB({ from: 6 });
  Q.standAtQuality('high');
  ok(rain === '24, 61, 61, 61' && fair === '68, 151, 151, 151', `its two sheets are ${rain} MB at Low, Medium, High and Ultra for the rain, and ${fair} MB with the slider under 10 km`);
}

// ---------------------------------------------------------------- 3. in a rain, at every speed
{
  const rows: string[] = [];
  for (const v of [0, 1.5, 6, 30, 60, 140, 300]) {
    fresh({ rain: 1 });
    const r = run();
    const o = seen();
    const first = settle(r, o);
    for (let i = 0; i < 60 * 30; i++) {
      frame(r, o);
      r.x += v * DT * 0.8;
      r.z += v * DT * 0.6;
    }
    const w = seen();
    const lets = NEAR.now[S.N_LETS];
    let least = 1e9;
    for (let i = 0; i < 60 * 120; i++) {
      frame(r, w);
      if (both(near) > 0) least = Math.min(least, BORDER_IN[0]);
      r.x += v * DT * 0.8;
      r.z += v * DT * 0.6;
    }
    const every = 120 / Math.max(1, w.begun);
    rows.push(`${v} m/s: there after ${first.toFixed(1)} s; a set every ${every.toFixed(1)} s, walked to ${least} m, off by ${w.off.toFixed(2)} of what it may (${Math.round(w.metres)} m), ${w.dots} dots a frame at most`);
    assert.ok(first < 6 && o.early + o.bare + o.parts === 0 && w.early + w.bare + w.parts === 0 && NEAR.now[S.N_LETS] === lets, `${rows[rows.length - 1]}: early ${o.early} ${w.early}, bare ${o.bare} ${w.bare}, parts ${o.parts} ${w.parts}, let go ${NEAR.now[S.N_LETS] - lets} (${K.keptReport().near.letGo.last})`);
    // (At 300 m/s the eye leaves a near set's place before a whole one can be made at sixty frames a second: then none is made at all.)
    assert.ok(w.dots <= KEPT_TUNE.cap && (both(near) > 0.999 || (v === 300 && both(near) === 0 && w.begun === 0)), `${rows[rows.length - 1]}: ${both(near)}`);
    // (A sheet takes some fifty frames to make, so past thirty metres a second the sets follow one another as fast as they are made.)
    if (v <= 30) assert.ok(w.off < 1.1 && every >= Math.min(KEPT_TUNE.rainLife * 0.98, v > 0 ? 70 / v : 99) * 0.9, rows[rows.length - 1]);
    // The walk's end is ahead of the eye by its time at every speed, as long as it is under five kilometres.
    assert.ok(least >= Math.min(4800, FAR_RULE.flight * v), rows[rows.length - 1]);
  }
  console.log(rows.map((x) => `     ${x}`).join('\n'));
  ok(true, 'in rain, at 0 to 300 m/s: near pictures only before the whole far sky, each set whole before it is shown, their shares one, one strip a frame, and the walk ahead of the eye by its seconds');
}

// ---------------------------------------------------------------- 4. a rain that comes and goes
{
  for (const from of [0, 15]) {
    fresh({ rain: 1, from, itself: 0 });
    const r = run();
    r.rain = 0;
    const o = seen();
    for (let i = 0; i < 60 * 20; i++) frame(r, o);
    const dry = both(near) === 0 && both(far) === (from > 0 ? 1 : 0) && KEPT_LAID[0] === (from > 0 ? 1 : 0);
    const strips = KEPT_SAYS[1];
    if (from === 0) assert.equal(strips, 0, 'nothing is drawn of a rain that has not come');
    // It comes on over a minute, and is asked for once.
    let on = -1;
    let turned = 0;
    let was = both(near);
    for (let i = 0; i < 60 * 60; i++) {
      r.rain = i / 3600;
      frame(r, o);
      const now = both(near) > 0.5 ? 1 : 0;
      if (now !== was) turned++;
      was = now;
      if (now && on < 0) on = i / 60;
    }
    const wet = turned === 1 && FAR_NOW[4] === 600 && BORDER_IN[0] === 600 && BORDER_IN[8] === 1;
    // And off again.
    let off = -1;
    let back = -1;
    for (let i = 0; i < 60 * 120; i++) {
      r.rain = Math.max(0, 1 - i / 3600);
      frame(r, o);
      if (off < 0 && both(near) === 0) off = i / 60;
      if (off >= 0 && back < 0 && (from > 0 ? both(far) > 0.999 && [0, 1].some((s) => far(s, S.S_SHARE) > 0.999 && far(s, S.S_FROM) === 15000) : KEPT_LAID[0] === 0)) back = i / 60;
    }
    const says = from > 0 ? 'the slider at 15 km' : 'every cloud walked otherwise';
    ok(dry && wet && o.early + o.bare + o.parts === 0 && off > 30 && back >= off && back < off + 40 && both(far) === (from > 0 ? 1 : 0), `a rain that closes its sky over a minute, ${says}: its pictures there ${on.toFixed(1)} s on, once; gone ${off.toFixed(1)} s after it began to clear, and ${from > 0 ? 'the slider’s own have the far sky' : 'every cloud walked again'} at ${back.toFixed(1)} s`);
  }
  // Up into the deck, and down again.
  fresh({ rain: 1 });
  const r = run();
  const o = seen();
  settle(r, o);
  for (let i = 0; i < 60 * 65; i++) frame(r, o);
  let gone = -1;
  for (let i = 0; i < 60 * 60; i++) {
    r.y = Math.min(1200, r.y + 20 * DT);
    frame(r, o);
    if (gone < 0 && both(near) === 0) gone = r.y;
  }
  const up = FAR_NOW[4] === 0 && both(near) === 0 && KEPT_LAID[0] === 0;
  let again = -1;
  for (let i = 0; i < 60 * 80; i++) {
    r.y = Math.max(20, r.y - 20 * DT);
    frame(r, o);
    if (again < 0 && both(near) > 0.5) again = r.y;
  }
  ok(up && gone > FOOT && gone < FOOT + 150 && again > 0 && again < FOOT - FAR_RULE.under && o.early + o.bare + o.parts === 0, `an eye that climbs into the deck, whose foot is at ${FOOT} m, has all of it walked by ${Math.round(gone)} m, and coming down its pictures again at ${Math.round(again)} m`);
}

// The weather's level moving as the schedule moves it, a level in forty seconds: the pictures come and go while the sky stands still, and in a pour that only slackens they keep up with it.
{
  const RATE = 1 / 40;
  const r = run();
  const o = seen();
  const madeAt = new Map<number, number>();
  /** How far the sky has grown from the one that is shown, levels. */
  let behind = 0;
  /** So many seconds with the weather on its way to `to`: how far behind the pictures were at the most past the first ten, when they came or went (seconds, and how far behind then), and a set every how many seconds. */
  const go = (to: number, secs: number): { most: number; at: number; was: number; every: number } => {
    r.to = to;
    const begun = NEAR.now[S.N_SETS];
    const shown = both(near) > 0;
    const out = { most: 0, at: -1, was: 0, every: 0 };
    for (let i = 0; i < 60 * secs; i++) {
      r.level += Math.sign(to - r.level) * Math.min(Math.abs(to - r.level), RATE * DT);
      r.rain = 0.9 * Math.min(1, Math.max(0, r.level - 2)) + 0.1 * Math.min(1, Math.max(0, r.level - 3));
      const last = behind;
      frame(r, o);
      behind = 0;
      for (let s = 0; s < 2; s++) {
        if (!madeAt.has(near(s, S.S_COUNT))) madeAt.set(near(s, S.S_COUNT), r.level);
        behind += near(s, S.S_SHARE) * Math.abs(r.level - madeAt.get(near(s, S.S_COUNT))!);
      }
      if (i > 600) out.most = Math.max(out.most, behind);
      if (out.at < 0 && both(near) > 0 !== shown) {
        out.at = i / 60;
        out.was = shown ? last : behind;
      }
    }
    out.every = secs / Math.max(1, NEAR.now[S.N_SETS] - begun);
    return out;
  };
  fresh({ rain: 1 });
  r.level = 1;
  go(1, 60);
  const showers = go(2, 60);
  const comes = go(3, 80);
  const pours = go(4, 40);
  go(4, 60);
  const slackens = go(3, 40);
  const stands = go(3, 60);
  const goes = go(2, 60);
  ok(showers.at < 0 && comes.at > 39 && comes.at < 46 && comes.was < 0.011, `a level that goes from 2 to 3 in 40 s has its pictures ${comes.at.toFixed(1)} s after it set out, of the sky it stops at (${comes.was.toFixed(3)} of a level behind it), and showers none`);
  ok(pours.at < 0 && slackens.at < 0 && stands.at < 0 && pours.most < 0.12 && slackens.most < 0.12 && pours.every < 3.2 && stands.every > 7.5, `on to 4 and back they stay, never more than ${Math.max(pours.most, slackens.most).toFixed(3)} of a level behind, with a new set every ${pours.every.toFixed(1)} s, and one every ${stands.every.toFixed(1)} s where it stands`);
  ok(goes.at >= 0 && goes.at < 0.5 && goes.was < 0.02 && both(near) === 0 && KEPT_LAID[0] === 0 && o.early + o.bare + o.parts === 0, `and as it sets out for 2 the walk has every cloud ${goes.at.toFixed(2)} s on, ${goes.was.toFixed(3)} of a level behind it`);
  // Put there at once, as an arrival's or the console's is.
  fresh({ rain: 1 });
  Object.assign(r, run());
  settle(r, o);
  const stood = both(near) === 1;
  r.level = 3;
  r.to = 3;
  frame(r, o);
  ok(stood && both(near) === 0, 'and a level put there from one frame to the next lets go of every set at once');
}
// The slider's own pictures, far and near, with "Lets itself" on and off: a set shows the sky it was made of, so none is seen while the weather goes from one level to another. The walk has
// every cloud in the first moment of it, and the pictures come again once it has arrived.
{
  const rows: string[] = [];
  for (const set of [{ from: 15, itself: 0 }, { from: 15, itself: 1 }, { from: 6, itself: 0 }, { from: 15, itself: 0, rain: 1 }] as Record<string, number>[]) {
    fresh(set);
    const r = run();
    r.rain = 0;
    r.level = r.to = 1;
    const o = seen();
    const shown = (): boolean => both(far) + both(near) > 0;
    /** So many seconds, the weather on its way where it has one to go: when the pictures went, when they were there again, seconds, and how far the sky was from theirs, levels. */
    const go = (secs: number): { gone: number; back: number; behind: number } => {
      const out = { gone: -1, back: -1, behind: 0 };
      const from = r.level;
      for (let i = 0; i < 60 * secs; i++) {
        r.level += Math.sign(r.to - r.level) * Math.min(Math.abs(r.to - r.level), DT / 40);
        frame(r, o);
        if (out.gone < 0 && !shown()) out.gone = i / 60;
        if (out.gone >= 0 && out.back < 0 && shown()) out.back = i / 60;
        // (How far the sky has moved on while a set is seen: past the one it was made of, or short of the one it goes to.)
        if (shown() && r.level !== r.to) out.behind = Math.max(out.behind, out.back < 0 ? Math.abs(r.level - from) : Math.abs(r.to - r.level));
      }
      return out;
    };
    const near0 = go(20);
    const [up, down] = [2, 1].map((to) => {
      r.to = to;
      return go(70);
    });
    const said = `${JSON.stringify(set)}: gone ${up.gone.toFixed(2)} and ${down.gone.toFixed(2)} s after it sets out, there again ${up.back.toFixed(1)} and ${down.back.toFixed(1)} s, ${Math.max(up.behind, down.behind).toFixed(3)} of a level behind`;
    rows.push(said);
    assert.ok(near0.gone < 0.1 && shown() && o.early + o.bare + o.parts === 0, said);
    for (const w of [up, down]) assert.ok(w.gone >= 0 && w.gone < 0.1 && w.back > 39.5 && w.back < 48 && w.behind < 0.011, said);
  }
  console.log(rows.map((x) => `     ${x}`).join('\n'));
  ok(true, 'at 15 km and at 6, moving by itself or not, and beside the rain’s: while the weather goes from one level to another every cloud is walked, from its first moment till it has arrived');
}
// The eye over the clouds, its looks going down past the end of the land into open sky: the steepest the pictures are read for has its dots, from an eye as far under the set's place as one
// may be too, and a steeper one is said to the walk.
{
  fresh({ from: 3, itself: 0 });
  const r = run();
  r.y = 4800;
  const o = seen();
  settle(r, o);
  const s = near(0, S.S_SHARE) > 0 ? 0 : 1;
  const row = (2 + s) * K.KEPT_LAY_ROWS + K.KEPT_LAY_PATCHES;
  const dome = Math.PI / 2 - KEPT_LAY[4 * row + 2];
  const rings = [1, 2].map((k) => {
    const q = 4 * (row + k * K.KEPT_SECTORS);
    return KEPT_LAY[q + 2] - KEPT_LAY[q + 3] * KEPT_LAY[q + 1];
  });
  // (The nearest a picture has a share of a cloud is where the border's change begins.)
  const t = 3000 * (1 - KEPT_TUNE.width);
  const seenAt = Math.atan2(t * BORDER_IN[11] - near(s, S.S_WAY), t * Math.sqrt(1 - BORDER_IN[11] ** 2));
  const deg = (a: number): number => Math.round((a * 180) / Math.PI);
  ok(both(near) === 1 && Math.abs(deg(Math.asin(BORDER_IN[11])) + 14) < 1 && Math.max(dome, ...rings) < seenAt, `an eye at 4,800 m over clouds from 600 m on: its pictures are read down to ${deg(Math.asin(BORDER_IN[11]))} degrees and have dots down to ${deg(Math.max(dome, ...rings))}; from ${Math.round(near(s, S.S_WAY))} m under the set's place the lowest needed stands at ${deg(seenAt)}`);
  KEPT_TUNE.from = 15;
  K.keptDialsTake();
  for (let i = 0; i < 60 * 30 && both(near) > 0; i++) frame(r, o);
  frame(r, o);
  ok(o.early + o.bare + o.parts === 0 && both(near) === 0 && BORDER_IN[11] === -1, 'what is shown is whole there too; and the far pictures alone are read all the way down, since they are as high and as low as every cloud there is');
}

// ---------------------------------------------------------------- 5. read from where it was not made
{
  // The laying's own lines of the dome, run over numbers: a set as it is planned, round clouds in it, the eye elsewhere.
  const src = readFileSync(join(ROOT, 'src', 'sky/clouds/cloudKeptGpu.ts'), 'utf8').replace(/\r/g, '');
  const from = src.indexOf('const lag = row(base + 2).toVar(`swgDomeLag${tag}`);');
  const last = 'add(int(0), c, h, t, share);\n              });\n            });';
  const to = src.indexOf(last);
  assert.ok(from > 0 && to > from, 'the lines of the laying are where this reads them');
  const lines = src.slice(from, to + last.length).replace(/: Any|: void| as Any/g, '');
  const M = tslMakers(false);
  const one = (f: (...n: number[]) => number) => (...a: (TslV | number)[]): TslV => new TslV([f(...a.map((x) => (typeof x === 'number' ? x : x.n[0])))], false);
  const ops = { k: (v: number) => M.float(v), add: one((a, b) => a + b), sub: one((a, b) => a - b), mul: one((a, b) => a * b), div: one((a, b) => a / b), min: one(Math.min), max: one(Math.max), sin: one(Math.sin), cos: one(Math.cos), sqrt: one(Math.sqrt), atan2: one(Math.atan2) };
  const If = (c: TslV, then: () => void): { Else(f: () => void): void } => {
    if (c.n[0] !== 0) then();
    return { Else: (f) => void (c.n[0] === 0 && f()) };
  };
  fresh({ rain: 1 });
  const r = run();
  const o = seen();
  for (let i = 0; i < 4 && near(0, S.S_DOTS) === 0; i++) frame(r, o);
  settle(r, o);
  const row0 = 2 * K.KEPT_LAY_ROWS;
  const four = (i: number): TslV => M.vec4(KEPT_LAY[4 * i], KEPT_LAY[4 * i + 1], KEPT_LAY[4 * i + 2], KEPT_LAY[4 * i + 3]);
  const patch = four(row0 + K.KEPT_LAY_PATCHES).n;
  type Ball = [number, number, number, number];
  /** Where a look from `p` toward `w` meets a ball (nought: nowhere). */
  const meets = (p: number[], w: { x: number; y: number; z: number }, b: Ball): number => {
    const c = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
    const mid = w.x * c[0] + w.y * c[1] + w.z * c[2];
    const q = b[3] * b[3] - (c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - mid * mid);
    return q > 0 && mid > 0 ? mid - Math.sqrt(q) : 0;
  };
  const nearest = (p: number[], w: { x: number; y: number; z: number }, balls: Ball[]): number => {
    let t = 0;
    for (const b of balls) {
      const a = meets(p, w, b);
      if (a > 0 && (t === 0 || a < t)) t = a;
    }
    return t;
  };
  const wide = SHEET[0];
  const high = SHEET[1];
  /** What a look from `eye` (from the set's place, the clouds `climb` metres higher than when they were kept) takes off the dome: how much is hidden and how far off that stands. */
  const look = (eye: number[], climb: number, w: { x: number; y: number; z: number }, balls: Ball[]): [number, number] => {
    const picture = (page: number) => ({ sample: (p: TslV) => ({ level: () => {
      const x = Math.floor(p.n[0] * wide) + 0.5;
      const y = Math.floor(p.n[1] * high) + 0.5;
      const way = G.keptDomeWayOf(G.KEPT_NUM, (x - 1 - (patch[0] % 8192) + 1) * patch[1] - patch[2], patch[2] - (y - Math.floor(patch[0] / 8192)) * patch[1], 0, { x: 0, y: 0, z: 0 });
      const t = nearest([0, 0, 0], way, balls);
      const hides = t > 0 ? 1 : 0;
      return page === 0 ? M.vec4(1 - hides, 1 - hides, 1 - hides, 1 - hides) : M.vec4((t / 1000) * hides, 0, 0, 0);
    } }) });
    let got: [number, number] = [0, 0];
    tslRun(lines, {
      ...M, If, int: (i: number | TslV) => (typeof i === 'number' ? i : Math.trunc(i.n[0])), floor: one(Math.floor), clamp: one((v, a, b) => Math.min(Math.max(v, a), b)), sqrt: one(Math.sqrt), pow: one(Math.pow), dot: (a: TslV, b: TslV) => a.dot(b),
      mix: (a: TslV, b: TslV, t: number) => a.mul(1 - t).add(b.mul(t)),
      O: ops, keptDomeDotOf: G.keptDomeDotOf, keptMeetOf: G.keptMeetOf, KEPT_LAY_GUESS: K.KEPT_LAY_GUESS, KEPT_LAY_PATCHES: K.KEPT_LAY_PATCHES, KEPT_READS: G.KEPT_READS, KEPT_OUT: G.KEPT_OUT, KEPT_THIN: G.KEPT_THIN, NEAR_DOME: K.NEAR_DOME,
      row: (i: number) => {
        const v = four(row0 + i);
        if (i === K.KEPT_LAY_GUESS) return M.vec4(v.n[0], v.n[1], v.n[2], climb);
        return i === 2 ? M.vec4(0, 0, 0, 0) : v;
      },
      base: 0, tag: 'C', picL: picture(0), picD: picture(1), wide: M.float(wide), high: M.float(high), dir: M.vec3(w.x, w.y, w.z), eye: M.vec4(eye[0], eye[1], eye[2], 1), now: M.vec4(0, 0, 0, 0),
      add: (_r: unknown, _c: unknown, h: TslV, t: TslV) => void (got = [h.n[0], t.n[0]]),
    });
    return got;
  };
  // A cloud here, a cloud there and one behind another, at heights a deck has; looked at from beside, under and over the set's place.
  const skies: Ball[][] = [];
  for (const [y, rad] of [[700, 120], [900, 260], [1500, 420], [2600, 700]]) for (const [f, b] of [[0, 0], [600, 0.7], [1500, 2.6], [2400, -1.9]]) skies.push([[Math.sin(b) * f, y, Math.cos(b) * f, rad]]);
  const two: Ball[][] = [
    [[200, 700, 100, 150], [500, 2200, 300, 600]],
    [[-900, 800, 400, 220], [-2100, 1900, 900, 700]],
    [[0, 1000, -700, 260], [100, 2600, -1900, 800]],
  ];
  let count = 0;
  let ghosts = 0;
  let misses = 0;
  let away = 0;
  // (Where one cloud stands before another, a strip of the far one along the near one's rim was hidden from the place the set was kept for, and no dot has it: how many of the looks that meet a cloud well within.)
  let met = 0;
  let astray = 0;
  for (const sky of [...skies, ...two]) {
    const rim = 0.0131; // Three quarters of a degree, some six dots.
    for (const [eye, climb] of [[[0, 0, 0], 0], [[70, 20, -50], 14], [[-60, -70, 40], -12], [[10, 78, 78], 0]] as [number[], number][])
      for (let u = -1.25; u <= 1.25; u += 0.05)
        for (let v = -1.25; v <= 1.25; v += 0.05) {
          const w = G.keptDomeWayOf(G.KEPT_NUM, u + 0.007, v - 0.011, 0, { x: 0, y: 0, z: 0 });
          const at = [eye[0], eye[1] - climb, eye[2]];
          const t = nearest(at, w, sky);
          const inner = nearest(at, w, sky.map((b) => [b[0], b[1], b[2], b[3] - rim * Math.hypot(b[0], b[1], b[2])] as Ball));
          const outer = nearest(at, w, sky.map((b) => [b[0], b[1], b[2], b[3] + rim * Math.hypot(b[0], b[1], b[2])] as Ball));
          const [h, d] = look(eye, climb, w, sky);
          count++;
          if (h > 0.5 && outer === 0) ghosts++;
          const off = h > 0.5 && inner > 0 && Math.abs(inner - outer) < 0.1 * t ? Math.abs(d / t - 1) : 0;
          if (sky.length > 1) {
            if (inner > 0) met++;
            if ((h < 0.5 && inner > 0) || off > 0.12) astray++;
          } else {
            if (h < 0.5 && inner > 0) misses++;
            away = Math.max(away, off);
          }
        }
  }
  ok(ghosts === 0 && misses === 0 && away < 0.12, `clouds 700 to 2,600 m overhead and up to 2.4 km along the ground, seen up to 110 m beside, under and over the place they were kept for, risen or sunk by 14: of ${count} looks none sees one well outside of itself or misses it well within, and how far off it is said to be is right within ${(100 * away).toFixed(0)} in the hundred`);
  ok(met > 900 && astray < 0.06 * met, `and of ${met} looks into one of two clouds that stand one before the other ${astray} go astray, where the farther was hidden from there by the nearer`);
}

// ---------------------------------------------------------------- 6. nothing made a frame
{
  const gc = (globalThis as Any).gc as (() => void) | undefined;
  if (gc) {
    fresh({ rain: 1 });
    for (let i = 0; i < 6; i++) storm(3000 + 9000 * i, i, 12000);
    const r = run();
    r.now += 0.0001;
    const go = (n: number): void => {
      for (let i = 0; i < n; i++) {
        KEPT_IN[K.IN_TAU] += DT;
        KEPT_IN[K.IN_NOW] += DT;
        KEPT_IN[K.IN_X] += 12.5 * DT;
        KEPT_IN[K.IN_LOW] += 9.5 * DT;
        KEPT_IN[K.IN_MID] += 6.5 * DT;
        H.howFarFrame();
        K.keptStep();
        B.borderStep();
        while (KEPT_PIECE[0] > 0.5) K.keptPieceDrawn();
      }
    };
    feed(r);
    // (So long that a plan, worked once in some seconds, is compiled by the end of it.)
    go(120000);
    const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')!.space_used_size;
    const sets = (): number => S.NOW[S.N_SETS] + NEAR.now[S.N_SETS];
    const window = (n: number): [number, number] => {
      (gc as Any)({ type: 'minor' });
      const was = sets();
      const a = young();
      go(n);
      const made = young() - a;
      return [made, sets() - was];
    };
    const idle = Math.min(...Array.from({ length: 5 }, () => window(0)[0]));
    const got = Array.from({ length: 80 }, () => window(200));
    const own = Math.min(...got.filter((w) => w[1] === 0).map((w) => w[0])) - idle;
    const plan = Math.min(...got.filter((w) => w[1] === 1).map((w) => w[0])) - idle;
    ok(both(near) > 0.999 && own < 800, `a frame of both shelves, a strip drawn or a change of sets under way, makes nothing (${own} bytes in 200 frames)`);
    ok(plan - own < 6000, `and a new set's plan, once in some seconds, a few numbers (${plan - own} bytes)`);
  } else console.log('     (run with --expose-gc for the frame\'s own making of things)');
}
console.log(`\ncloudKeptNear: ${checks} checks passed`);
