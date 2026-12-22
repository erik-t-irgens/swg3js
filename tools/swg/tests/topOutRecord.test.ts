// The record of a climb up from a hang (src/player/topOutRecord.ts, src/player/topOutTap.ts), on the game's own figure, feet and
// chase camera climbing the course's pieces in node (tools/swg/tests/moveToolsBody.ts): a braced lip, a free one and a lip with
// another top above it, at 30, 60, 144 and 240 frames a second:
//  1. every reader writes the numbers it names, that many and no more, and every column has a name of its own;
//  2. each climb is kept by itself, from half a second before it to the hips' own clocks after the hand-back (counted off the
//     tune), a row a drawn frame, its moments marked in their order; both clips show through the fade, their weights one in all;
//  3. recording it changes nothing drawn: every joint and the figure's own place are those of the same climb unrecorded (the
//     body's and the camera's are held in moveLines.test.ts, section 4);
//  4. a step of one centimetre in one frame put into the figure is one centimetre on that one row, in the figure's own columns
//     and in no other number of the file: what the record is for;
//  5. the file read back by a parser is the rows, to the bit, with the words, the moments and the tunes in its head;
//  6. the recorder by itself: three kept and the oldest let go of, a full buffer that keeps its start and says it is cut, what
//     begins no record, what ends one, and a held stretch that adds no row;
//  7. the tap and every reader only read, as text; and the loop's own lines;
//  8. slow motion's rates: the climb is kept from before it began and says where it was cut, and where the hips part from 240's.
//
// Run: node tools/swg/tests/topOutRecord.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HAVE_BODY } from './climbFigure.ts';
import { CLIMB_TUNE, LOCO_TUNE, tailNow, topOutRun, type TopOutRun } from './moveToolsBody.ts';
import { REPO } from './oldModules.ts';
import { figure } from './climbFigure.ts';
import { TestBody, makePhysics } from './grappleBody.ts';

const { CAMERA_READ, ThirdPersonCamera } = await import('../../../src/core/camera.ts');
const { FEET_RAYS, FEET_RAY_NUMBERS, FEET_READ } = await import('../../../src/player/footIk.ts');
const { LEDGE_LINES, LEDGE_READ } = await import('../../../src/player/ledge.ts');
const { CLIP_SLOTS, JOINT_READ, PLAYER_READ, TOP_OUT_NAMES, lipHead, tuneHead } = await import('../../../src/player/topOutTap.ts');
const { MOMENTS, TOP_OUT_KEPT, TOP_OUT_LEAD, TOP_OUT_ROWS, TopOutRecorder } = await import('../../../src/player/topOutRecord.ts');
const { ToolBody } = await import('./moveToolsBody.ts');
type TopOut = import('../../../src/player/topOutRecord.ts').TopOut;
type Recorder = InstanceType<typeof TopOutRecorder>;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const read = (f: string) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
const RATES = [30, 60, 144, 240] as const;
if (!HAVE_BODY) note("no converted human male here: the figure is the tests' own skeleton");

// ---- 1. the readers and their names ----------------------------------------------------------------------------------------------
{
  const F = figure();
  const b = new TestBody(await makePhysics());
  const T = new ToolBody(b, F);
  const cam = new ThirdPersonCamera(1.5);
  const MARK = -12345.678;
  const wrote = (fill: (out: Float64Array, at: number) => void): string => {
    const out = new Float64Array(600).fill(MARK);
    fill(out, 7);
    let first = -1;
    let last = -1;
    let holes = 0;
    for (let i = 0; i < out.length; i++) {
      if (out[i] === MARK) continue;
      if (first < 0) first = i;
      if (last >= 0 && i !== last + 1) holes++;
      last = i;
    }
    return `${first}:${last - first + 1}:${holes}`;
  };
  const says = (n: number) => `7:${n}:0`;
  ok(wrote((o, at) => T.readInto(o, at)) === says(PLAYER_READ.length), `the player writes the ${PLAYER_READ.length} numbers it names`);
  ok(wrote((o, at) => b.ledge.readInto(o, at)) === says(LEDGE_READ.length) && wrote((o, at) => b.ledge.readInto(o, at, true)) === says(LEDGE_READ.length + LEDGE_LINES.length), `the ledges ${LEDGE_READ.length}, and ${LEDGE_LINES.length} more for its lines`);
  ok(wrote((o, at) => T.feet.readInto(o, at)) === says(FEET_READ.length) && wrote((o, at) => T.feet.readInto(o, at, true)) === says(FEET_READ.length + FEET_RAYS * FEET_RAY_NUMBERS), `the feet ${FEET_READ.length}, and ${FEET_RAYS} rays of ${FEET_RAY_NUMBERS} more`);
  ok(wrote((o, at) => cam.readInto(o, at)) === says(CAMERA_READ.length), `the camera ${CAMERA_READ.length}`);
  // How far out the view was asked to stand is where it stands with nothing in the way, scaled (a mount, a vehicle) and aiming too.
  const view = new Float64Array(CAMERA_READ.length);
  const seen = (scale: number, aim: boolean, wall: number | null): string[] => {
    cam.aim = aim;
    const target = b.pos.clone();
    // (Long enough for the shoulder view to have come all the way in.)
    for (let i = 0; i < 400; i++) cam.update(b.input, target, () => wall, 1 / 60, null, scale);
    cam.readInto(view, 0);
    return ['cam.wanted', 'cam.distance', 'cam.heldIn'].map((n) => view[CAMERA_READ.indexOf(n)].toFixed(6));
  };
  for (const [scale, aim] of [[1, false], [1.7, false], [1, true], [1.7, true]] as const) {
    const [asked, stands, held] = seen(scale, aim, null);
    const [askedStill, near, heldIn] = seen(scale, aim, 1);
    ok(asked === stands && held === '0.000000' && askedStill === asked && near === '0.650000' && heldIn === '1.000000', `${scale} times out${aim ? ' and aiming' : ''} the view was asked to stand ${Number(asked).toFixed(2)} m off and does, and with a wall a metre off it says so and stands at 0.65`);
  }
  ok(new Set(TOP_OUT_NAMES).size === TOP_OUT_NAMES.length && TOP_OUT_NAMES.every((n) => /^[A-Za-z0-9.]+$/.test(n)), `every one of the record's ${TOP_OUT_NAMES.length} columns has a name of its own`);
}

// ---- 2 to 5. the climbs ----------------------------------------------------------------------------------------------------------
const at = (rec: Recorder, r: TopOut, row: number, name: string) => rec.value(r, row, name);
/** Every joint's own matrix and the places of the figure's group and root, hashed as they stand after a frame: the picture. */
function picture(): { h: ReturnType<typeof createHash>; see: (n: number, F: ReturnType<typeof figure>) => void } {
  const h = createHash('sha256');
  return {
    h,
    see: (_n, F) => {
      for (const b of F.bones) h.update(Float64Array.from(b.matrixWorld.elements));
      h.update(Float64Array.from([...F.group.position.toArray(), ...F.root.position.toArray()]));
    },
  };
}
const rest = (rec: Recorder, r: TopOut) => rec.moments(r).map((m) => m.name);
const kept: { id: string; fps: number; run: TopOutRun }[] = [];
for (const id of ['lip-braced-2.4', 'lip-free-2.4', 'shelves-1']) {
  for (const fps of RATES) {
    const p = picture();
    const run = await topOutRun({ id, fps, spoil: p.see });
    kept.push({ id, fps, run });
    const { rec } = run;
    const tag = `${id} @${fps}`;
    assert.equal(run.kept.length, 1, `${tag}: one climb kept`);
    const r = run.kept[0];
    const dt = 1 / fps;
    const M = rec.moments(r);
    const when = (name: string) => M.find((m) => m.name === name)!;
    const begin = when(MOMENTS[0].name);
    const fade = when(MOMENTS[1].name);
    const back = when(MOMENTS[2].name);
    const foot = when(MOMENTS[3].name);
    ok(M.length === MOMENTS.length && begin.t === 0 && begin.row < fade.row && fade.row < back.row && foot.row === back.row + 1 && M.every((m) => m.row >= begin.row), `${tag}: kept by itself, all ${MOMENTS.length} moments marked in their order (${M.map((m) => `${m.name} ${m.t.toFixed(3)}`).join(', ')})`);
    const lead = -at(rec, r, 0, 't');
    let even = 0;
    for (let i = 1; i < r.rows; i++) even = Math.max(even, Math.abs(at(rec, r, i, 't') - at(rec, r, i - 1, 't') - dt), Math.abs(at(rec, r, i, 'frame') - at(rec, r, i - 1, 'frame') - 1));
    ok(lead <= TOP_OUT_LEAD + 1e-9 && lead > TOP_OUT_LEAD - dt - 1e-9 && even < 1e-9, `${tag}: it holds the ${lead.toFixed(3)} s before the climb, and a row for every drawn frame from there on, one frame apart`);
    const after = at(rec, r, r.rows - 1, 't') - back.t;
    ok(after >= tailNow() - 1e-9 && after < tailNow() + 2 * dt && r.ended === 'it ran to its end' && !r.cut, `${tag}: and ${after.toFixed(3)} s after the hand-back, which outlasts the hips' own clocks (hold ${LOCO_TUNE.ik.hipHold} s and three of the longer ease, ${tailNow().toFixed(2)} s off the tune)`);
    // Both clips through the fade, and one weight in all.
    let least = Infinity;
    let off = 0;
    let falls = true;
    let climbs = 1;
    let into = 0;
    for (let i = fade.row; i < back.row; i++) {
      const n = at(rec, r, i, 'clips.count');
      // (On the fade's very last row the climb's clip may already weigh nothing.)
      if (i < back.row - 1) least = Math.min(least, n);
      let sum = 0;
      let out = 0;
      let inn = 0;
      for (let k = 1; k <= Math.min(CLIP_SLOTS, n); k++) {
        const w = at(rec, r, i, `clip${k}.weight`);
        const name = rec.words[at(rec, r, i, `clip${k}.name`)];
        sum += w;
        if (name === 'mx_braced_hang_to_crouch' || name === 'mx_freehang_climb') out = w;
        if (/crouched_walking$/.test(name)) inn = w;
      }
      off = Math.max(off, Math.abs(sum - 1));
      if (!(out < climbs) || !(inn > into)) falls = false;
      climbs = out;
      into = inn;
    }
    ok(least >= 2 && off < 1e-6 && falls && climbs < 0.2 && into > 0.8, `${tag}: through the fade both clips show on every row, the climb's going out and the crouch's coming in, their weights one in all (off by at most ${off.toExponential(1)})`);
    const braced = at(rec, r, begin.row, 'ledge.braced') === 1;
    const lip = lipHead(rec, r);
    ok(braced === (id !== 'lip-free-2.4') && Math.abs(Number(lip[1][1].split(' ')[0]) - (id === 'shelves-1' ? 2.6 : 2.4)) < 0.02 && lip[2][1].startsWith(braced ? 'braced' : 'free'), `${tag}: the head says the lip (${lip.map((l) => l.join(' ')).join(', ')})`);
    // The same climb with no record: the same picture, frame for frame.
    const q = picture();
    const bare = await topOutRun({ id, fps, spoil: q.see, bare: true });
    ok(bare.kept.length === 0 && bare.frames === run.frames && q.h.digest('hex') === p.h.digest('hex'), `${tag}: every joint of every frame (${run.frames}) is where the same climb unrecorded had it, to the bit`);
  }
}
ok(!rest(kept[0].run.rec, kept[0].run.kept[0]).includes(''), 'every moment is named');

// ---- 4. one centimetre in one frame ----------------------------------------------------------------------------------------------
{
  const own = new Set(['figure.x', ...JOINT_READ.map((j) => `${j.name}.x`)]);
  for (const [id, fps] of [['lip-braced-2.4', 144], ['lip-free-2.4', 60]] as const) {
    const clean = kept.find((k) => k.id === id && k.fps === fps)!.run;
    const r = clean.kept[0];
    const M = clean.rec.moments(r);
    for (const [where, row] of [['in the climb', M[0].row + 5], ['in the fade', M[1].row + 3], ['on the first frame on foot', M[3].row], ['after it', M[3].row + 20]] as const) {
      const frame = at(clean.rec, r, row, 'frame');
      const spoilt = await topOutRun({
        id,
        fps,
        spoil: (n, F) => {
          if (n !== frame) return;
          F.group.position.x += 0.01;
          F.group.updateMatrixWorld(true);
        },
      });
      const s = spoilt.kept[0];
      const rows = new Set<number>();
      const cols = new Set<string>();
      let step = 0;
      for (let i = 0; i < r.rows; i++) {
        for (const n of TOP_OUT_NAMES) {
          const a = at(clean.rec, r, i, n);
          const b = at(spoilt.rec, s, i, n);
          if (Object.is(a, b)) continue;
          rows.add(i);
          cols.add(n);
          step = Math.max(step, Math.abs(b - a - 0.01));
        }
      }
      ok(s.rows === r.rows && rows.size === 1 && rows.has(row) && cols.size === own.size && [...cols].every((c) => own.has(c)) && step < 1e-12, `${id} @${fps}: one centimetre put into the figure for one frame ${where} is one centimetre on row ${[...rows].join(', ')} alone, in the figure's ${cols.size} own columns and no other number of the ${r.rows * TOP_OUT_NAMES.length}`);
    }
  }
}

// ---- 5. the file -----------------------------------------------------------------------------------------------------------------
{
  const { rec, kept: k } = kept.find((q) => q.id === 'lip-braced-2.4' && q.fps === 144)!.run;
  const r = k[0];
  const was = CLIMB_TUNE.camEase;
  CLIMB_TUNE.camEase = 0.31;
  r.head = [['place', 'tatooine'], ...lipHead(rec, r), ...tuneHead()];
  CLIMB_TUNE.camEase = was;
  const text = rec.text(r, 'jittered');
  // A parser of its own, knowing only what the head's own form says.
  const lines = text.split('\n');
  assert.equal(lines.pop(), '', 'the file ends with its last row');
  const head = lines.filter((l) => l.startsWith('# ')).map((l) => l.slice(2).split('\t'));
  const [names, ...rows] = lines.filter((l) => !l.startsWith('#')).map((l) => l.split('\t'));
  let same = rows.length === r.rows && names.length === rec.width;
  let nans = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length !== names.length) same = false;
    for (let j = 0; j < names.length; j++) {
      const v = Number(rows[i][j]);
      if (Number.isNaN(v)) nans++;
      if (!Object.is(v, r.data[i * rec.width + j])) same = false;
    }
  }
  ok(same && names.every((n, j) => n === TOP_OUT_NAMES[j]), `the file read back is the record to the bit: ${rows.length} rows of ${names.length} (${(text.length / 1e6).toFixed(1)} MB)`);
  const say = (n: string) => head.find((h) => h[0] === n);
  ok(say('he said')?.[1] === 'jittered' && r.word === 'jittered' && say('cut')?.[1] === 'no' && say('place')?.[1] === 'tatooine', "its head holds his word, that it is whole, and what the game wrote of it");
  ok(['climb.ease', 'climb.transitions', 'climb.transitionBlend', 'climb.camera', 'climb.camEase', 'climb.camOut', 'climb.bodyClear', 'climb.pushOff', 'move.vault', 'ik.hips', 'ik.hipHold', 'ik.hipEase', 'ik.hipRelease'].every((n) => (say(n)?.[1] ?? '') !== ''), 'the numbers and switches the climb reads, moved or not');
  ok(say('climb.camEase')?.join(' ') === `climb.camEase 0.31 shipped ${was}` && say('climb.ease')?.length === 2, `and beside one that was moved, what it shipped at (${say('climb.camEase')?.join(' ')})`);
  ok(head.filter((h) => h[0] === 'moment').length === MOMENTS.length && head.some((h) => h[0] === 'word' && h[2].length > 2), "every moment by its row, and the clips' names by the number the rows keep");
  note(`the readings that are none in this file (a foot off the ground has no pin): ${nans} of ${rows.length * names.length}`);
}

// ---- 6. the recorder by itself ---------------------------------------------------------------------------------------------------
{
  const names = ['mark', 'frame', 't', 'dt', 'ledge.phase', 'ledge.climb', 'ledge.climbedUp', 'ledge.blending', 'ledge.offX', 'ledge.offY', 'ledge.offZ', 'body.grounded', 'body.y', 'body.vy', 'follow.on', 'feet.weight', 'n'];
  const c = (n: string) => names.indexOf(n);
  const make = () => {
    const rec = new TopOutRecorder(names);
    const told: TopOut[] = [];
    rec.onKept = (r) => told.push(r);
    rec.tail = 0.1;
    let n = 0;
    /** `seconds` of frames of one kind. */
    const go = (seconds: number, phase: number, climb = false, up = false, dt = 0.01) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        rec.row.fill(0);
        rec.row[c('dt')] = dt;
        rec.row[c('ledge.phase')] = phase;
        rec.row[c('ledge.climb')] = climb ? 1 : 0;
        rec.row[c('ledge.climbedUp')] = up ? 1 : 0;
        rec.row[c('body.grounded')] = phase === 0 ? 1 : 0;
        rec.row[c('n')] = n++;
        rec.now = n * 10;
        rec.frame();
      }
    };
    return { rec, told, go };
  };
  const a = make();
  ok(!a.rec.ready && a.rec.list().length === 0, 'nothing is made before it is first turned on');
  a.rec.set(true);
  const climb = (g: ReturnType<typeof make>) => {
    g.go(0.4, 0);
    g.go(1, 1);
    g.go(0.8, 2, true);
    g.go(0.5, 0, false, true);
  };
  for (let i = 0; i < 4; i++) climb(a);
  ok(a.told.length === 4 && a.rec.list().map((r) => r.number).join() === '4,3,2' && TOP_OUT_KEPT === 3, 'of four climbs the last three are kept, the newest first');
  const r4 = a.rec.list()[0];
  let run = true;
  for (let i = 1; i < r4.rows; i++) if (a.rec.value(r4, i, 'n') !== a.rec.value(r4, i - 1, 'n') + 1) run = false;
  // (The tenth of a second after it ends on its tenth row or, by the last bit of the sums, the one after.)
  ok(run && (r4.rows === 50 + 80 + 11 || r4.rows === 50 + 80 + 12) && r4.floor === 0, `a climb's rows follow one another with none left out (${r4.rows}: 50 before, 80 of it, the rest after)`);
  const before = a.rec.list()[2];
  const own = before.data;
  climb(a);
  ok(a.rec.list()[0].data === own, 'and the oldest one\'s buffer is taken for the next: nothing is made for a climb');
  // What begins no record: a climb up off the ground or a pole's top (the ledge did not have the body the frame before).
  const b = make();
  b.rec.set(true);
  b.go(0.3, 0);
  b.go(0.5, 2, true);
  b.go(0.5, 0, false, true);
  ok(b.told.length === 0 && !b.rec.recording, 'a climb that begins from no hang is not recorded');
  // One let go of, and one that goes back to a hang.
  b.go(1, 1);
  b.go(0.3, 2, true);
  b.go(0.3, 0, false, false);
  ok(b.told.length === 1 && b.told[0].ended === 'the climb was let go of' && b.told[0].rows === 50 + 30 + 1, `one let go of is kept to the frame it was let go in (${b.told[0].ended})`);
  b.go(1, 1);
  b.go(0.3, 2, true);
  b.go(0.3, 1);
  ok(b.told[1].ended === 'the climb went back to a hang', 'and one that went back to a hang says so');
  // Turned off in the middle.
  b.go(1, 1);
  b.go(0.3, 2, true);
  b.rec.set(false);
  ok(b.told.length === 3 && b.told[2].ended === 'the record was turned off' && !b.rec.recording, 'turned off in a climb, that climb is kept as far as it went');
  // A full buffer keeps its start.
  const f = make();
  f.rec.set(true);
  f.go(1, 1, false, false, 0.001);
  f.go(4, 2, true, false, 0.001);
  const cut = f.rec.list()[0];
  const first = f.rec.moments(cut)[0].row;
  ok(cut.cut && cut.rows === TOP_OUT_ROWS && Math.abs(first - 500) <= 1 && f.rec.value(cut, first, 't') === 0 && Math.abs(f.rec.value(cut, first - 1, 't') + 0.001) < 1e-9 && /ran out/.test(cut.ended) && f.rec.text(cut, 'smooth').includes('# cut\tyes'), `a climb longer than its ${TOP_OUT_ROWS} rows stops there, keeps its start and says it is cut`);
  f.go(1, 0, false, true, 0.001);
  ok(f.told.length === 1, 'once, and nothing more of it is written');
  // A held stretch: the loop makes no frame, so the tap is not called; a frame that a step let through is one row that says so.
  const at0 = TOP_OUT_NAMES.indexOf('stepped');
  ok(at0 > 0 && /if \(TOP_OUT\.on && simulate\) \{/.test(read('src/main.ts')), 'a row says whether a step let its frame through, and a frame that was not played adds none');
}
// The tail is counted off the tune, never typed.
{
  const was = LOCO_TUNE.ik.hipHold;
  LOCO_TUNE.ik.hipHold = 0.4;
  const run = await topOutRun({ id: 'lip-braced-2.4', fps: 60 });
  const r = run.kept[0];
  const back = run.rec.moments(r)[2];
  const after = at(run.rec, r, r.rows - 1, 't') - back.t;
  LOCO_TUNE.ik.hipHold = was;
  ok(Math.abs(after - (0.4 + 3 * Math.max(LOCO_TUNE.ik.hipEase, LOCO_TUNE.ik.hipRelease))) < 2 / 60, `with the hips' hold moved to 0.4 s the record goes on ${after.toFixed(2)} s after the hand-back: the length is read off the tune`);
}

// ---- 7. it only reads ------------------------------------------------------------------------------------------------------------
{
  const body = (file: string, head: string): string => {
    const t = read(file);
    const i = t.indexOf(head);
    assert.ok(i > 0, `${file} has ${head}`);
    return t.slice(i, t.indexOf('\n  }\n', i));
  };
  const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const texts: [string, string][] = [
    ['the tap', code(read('src/player/topOutTap.ts'))],
    ['the recorder', code(read('src/player/topOutRecord.ts'))],
    ['the ledges\' reader', code(body('src/player/ledge.ts', '  readInto(out: Float64Array'))],
    ["the feet's reader", code(body('src/player/footIk.ts', '  readInto(out: Float64Array'))],
    ["the feet's ray", code(read('src/player/footIk.ts').match(/function rayInto\([\s\S]*?\n\}/)?.[0] ?? '')],
    ["the camera's reader", code(body('src/core/camera.ts', '  readInto(out: Float64Array'))],
    ["the player's reader", code(body('src/player/player.ts', '  readInto(out: Float64Array'))],
  ];
  const never = /updateMatrixWorld|updateWorldMatrix|getWorldPosition|getWorldQuaternion|localToWorld|castRay|castShape|intersect|projectPoint|\.play\(|\.setState\(|\.position\.set|setTranslation|setNextKinematic|matrixWorldNeedsUpdate|\.compose\(|\.invert\(/;
  ok(texts.every(([, t]) => t.length > 60 && !never.test(t)), `none of ${texts.map(([n]) => n).join(', ')} works out a matrix, asks the engine for a ray, or places, plays or moves anything`);
  // In a reader, the only things written are the array's places and its own local names.
  const writes = texts.slice(2).flatMap(([n, t]) => (t.match(/^\s*(?:this|[a-zA-Z]+)\.[\w.[\]]+\s*(?:=|\+=|-=|\+\+|--)(?!=)[^\n]*/gm) ?? []).map((l) => `${n}: ${l.trim()}`));
  ok(writes.length === 0, `and no reader writes a field of anything (${writes.join('; ') || 'none'})`);
  ok(/private state: RigState \| null/.test(read('src/player/rig.ts')), "the rig's own word for what it does is where the tap reads it");
  const three = readFileSync(join(REPO, 'node_modules/three/src/animation/AnimationMixer.js'), 'utf8');
  ok(/this\._nActiveActions = 0/.test(three) && /this\._actions = \[\]/.test(three) && /this\._effectiveWeight = /.test(readFileSync(join(REPO, 'node_modules/three/src/animation/AnimationAction.js'), 'utf8')), "and three keeps the clips running, and each one's weight, where the tap reads them");
  const main = read('src/main.ts');
  const tick = main.indexOf('stats.renderMs = performance.now() - tRender;');
  const tap = main.indexOf('if (TOP_OUT.on && simulate) {');
  const overlay = main.indexOf("// The display's shapes, over the picture and under every panel.", tick);
  ok(tick > 0 && tap > tick && overlay > tap && main.split('TOP_TAP.frame(').length === 2, 'the loop reads it once a frame, after the picture is drawn');
  const order = PLAYER_READ.length;
  ok((body('src/player/player.ts', '  readInto(out: Float64Array').match(/out\[i\+\+\] =/g) ?? []).length === order, `the player's ${order} numbers are written in a row, as its names are listed`);
}

// ---- 8. slow motion's own rates --------------------------------------------------------------------------------------------------
{
  const base = await topOutRun({ id: 'lip-braced-2.4', fps: 240 });
  const y = (run: TopOutRun, t: number): number => {
    let i = 0;
    while (i + 1 < run.hips.length && run.hips[i + 1].t <= t) i++;
    return run.hips[i].y;
  };
  for (const [fps, speed] of [[144, 0.25], [144, 0.1], [240, 0.1]] as const) {
    const slow = await topOutRun({ id: 'lip-braced-2.4', fps, speed });
    const r = slow.kept[0];
    const M = slow.rec.moments(r);
    const eff = fps * speed ** -1;
    let worst = 0;
    let when = 0;
    for (let t = 0; t < 3.9; t += 0.01) {
      const d = Math.abs(y(slow, t) - y(base, t));
      if (d > worst) {
        worst = d;
        when = t;
      }
    }
    // (The seconds before are kept in 1,024 rows: under half a second of play past 2,000 frames of it a second.)
    const lead = Math.min(TOP_OUT_LEAD, 1022 / eff);
    ok(slow.kept.length === 1 && M[0].row > 0 && Math.abs(-at(slow.rec, r, 0, 't') - lead) < 0.002 && at(slow.rec, r, 0, 'speed') === speed && (r.cut ? r.rows === TOP_OUT_ROWS : r.ended === 'it ran to its end'), `slowed to ${speed} on a ${fps} Hz display (${Math.round(eff)} frames of play a second) the climb is kept from ${lead.toFixed(2)} s before it, ${r.rows} rows, ${r.cut ? `cut short ${at(slow.rec, r, r.rows - 1, 't').toFixed(2)} s in, as it says` : 'whole'}`);
    note(`and the drawn hips after the hand-back part from 240 frames a second's by at most ${(worst * 100).toFixed(1)} cm, ${when.toFixed(2)} s after it`);
  }
}
console.log(`topOutRecord: ${checks} checks passed`);
