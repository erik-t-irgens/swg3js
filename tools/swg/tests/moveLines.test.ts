// The movement tools' lines over the picture (src/ui/moveLines.ts), the look they take (src/player/moveSight.ts), the projection
// they share with the editor's gizmo (src/ui/screenView.ts) and their words (src/ui/moveWords.ts), all the game's own code:
//  1. the projection against three's own, and a path cut at the eye: one end behind, both, on the plane, behind and back;
//  2. the pools: a frame that asks for more than they hold leaves the rest out and counts it, and writes past nothing;
//  3. each shape's points, from a look written by hand; aboard a ship carried by the hull, on gravity boots left out;
//  4. every channel and every kind over a climb up from a hang by the game's own figure, at 30, 60, 144 and 240 frames a second:
//     the same strokes at the same moments, no number that is none, nothing left out, the marks on the drawn ankles and grips
//     to a thousandth of a pixel, and the climb itself the same to the bit with it all on;
//  5. the words: out of ready tables, written only when they change, at most eight;
//  6. nothing that looks casts a ray, works out a matrix of the scene's or writes; and the game's own lines round it.
//
// Run: node tools/swg/tests/moveLines.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { REPO } from './oldModules.ts';
import { HAVE_BODY, figure } from './climbFigure.ts';
import { TestBody, makePhysics } from './grappleBody.ts';
import { ToolBody, topOutRun } from './moveToolsBody.ts';

const { NEAR_CUT, projectInto, projectOf, projectPath, screenView } = await import('../../../src/ui/screenView.ts');
const { CHANNELS, KINDS, LINE_COLOURS, MARKS, MoveLines, POINTS, STROKES, WORDS, wordTables } = await import('../../../src/ui/moveLines.ts');
const { MoveSight, SIGHT_JOINTS } = await import('../../../src/player/moveSight.ts');
const { MoveView } = await import('../../../src/ui/moveView.ts');
const { MoveWords } = await import('../../../src/ui/moveWords.ts');
const { FEET_RAYS, FEET_RAY_NUMBERS, FEET_READ, FEET_SOLES } = await import('../../../src/player/footIk.ts');
const { LEDGE_LINES, LEDGE_READ } = await import('../../../src/player/ledge.ts');
const { LIMB_READ } = await import('../../../src/player/limbPlace.ts');
const { CAMERA_READ } = await import('../../../src/core/camera.ts');
const { PLAYER_READ } = await import('../../../src/player/topOutTap.ts');
const gizmo = await import('../../../src/editor/gizmo.ts');
type Sight = InstanceType<typeof MoveSight>;
type Lines = InstanceType<typeof MoveLines>;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const read = (f: string) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
const W = 1920;
const H = 1200;
/** Numbers that come round the same way every run. */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// ---- 1. the projection ------------------------------------------------------------------------------------------------------------
{
  // (How far off a point is comes of the matrix's fourth row: a file that works that out has a projection of its own.)
  const own = ['src/ui/screenView.ts', 'src/editor/gizmo.ts', 'src/ui/moveLines.ts', 'src/ui/moveGraphs.ts', 'src/ui/moveWords.ts', 'src/ui/moveView.ts'].filter((f) => /\/ cw\b|\[3\] \* x \+ \w+\[7\] \* y/.test(read(f)));
  ok(gizmo.projectInto === projectInto && gizmo.screenView === screenView && own.join() === 'src/ui/screenView.ts', "the gizmo hands on the shared projection and the lines call it: there is one of it");
  let worst = 0;
  let ofWorst = 0;
  const one = new Float64Array(3);
  let cutWorst = 0;
  let cuts = 0;
  const lines = new MoveLines();
  const out = new Float64Array(2);
  const pts = new Float64Array(6);
  const xy = new Float64Array(8);
  const ends = new Int32Array(4);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const system of [THREE.WebGLCoordinateSystem, THREE.WebGPUCoordinateSystem]) {
    for (const reversed of [false, true]) {
      const cam = new THREE.PerspectiveCamera(62, W / H, 0.05, 4000);
      cam.coordinateSystem = system;
      (cam as unknown as { _reversedDepth: boolean })._reversedDepth = reversed;
      cam.updateProjectionMatrix();
      for (let i = 0; i < 400; i++) {
        cam.position.set(rnd() * 50, rnd() * 50, rnd() * 50);
        cam.rotation.set(rnd(), rnd() * 3, rnd() * 0.2);
        cam.updateMatrixWorld();
        lines.look(cam, W, H);
        a.set(rnd() * 20, rnd() * 20, rnd() * 20).add(cam.position);
        const depth = -a.clone().applyMatrix4(cam.matrixWorldInverse).z;
        const seen = projectInto(lines.view, a.x, a.y, a.z, out, 0);
        assert.equal(seen, depth > 1e-6);
        if (depth > 0.2) {
          const p = a.clone().project(cam);
          worst = Math.max(worst, Math.abs((p.x * 0.5 + 0.5) * W - out[0]), Math.abs((0.5 - p.y * 0.5) * H - out[1]));
        }
        // A line with one end behind the eye: drawn to where it passes the plane, which three's own arithmetic finds in the camera's frame.
        b.set(rnd() * 20, rnd() * 20, rnd() * 20).add(cam.position);
        const depthB = -b.clone().applyMatrix4(cam.matrixWorldInverse).z;
        pts.set([a.x, a.y, a.z, b.x, b.y, b.z]);
        const near = projectOf(lines.view, pts, 0, one);
        assert.equal(near, depth >= NEAR_CUT);
        if (near) ofWorst = Math.max(ofWorst, Math.abs(one[0] - out[0]), Math.abs(one[1] - out[1]), Math.abs(one[2] - depth));
        const runs = projectPath(lines.view, pts, 0, 2, xy, ends);
        const inFront = Number(depth >= NEAR_CUT) + Number(depthB >= NEAR_CUT);
        assert.equal(runs, inFront === 0 ? 0 : 1);
        if (inFront === 0) continue;
        assert.equal(ends[0], 2);
        if (inFront === 2) continue;
        cuts++;
        const at = a.clone().lerp(b, (NEAR_CUT - depth) / (depthB - depth)).project(cam);
        const k = depth < NEAR_CUT ? 0 : 1;
        const x = (at.x * 0.5 + 0.5) * W;
        const y = (0.5 - at.y * 0.5) * H;
        cutWorst = Math.max(cutWorst, Math.abs(x - xy[k * 2]) / (1 + Math.abs(x)), Math.abs(y - xy[k * 2 + 1]) / (1 + Math.abs(y)));
      }
    }
  }
  ok(worst < 1e-6, `a point stands where three's own projection puts it, by either way of keeping depth (${worst.toExponential(1)} px at most)`);
  ok(ofWorst < 1e-9, `the lines' own points by the same arithmetic, with how far off each is, and none nearer than ${NEAR_CUT} m (${ofWorst.toExponential(1)} at most)`);
  ok(cuts > 300 && cutWorst < 1e-6, `and a line with one end behind the eye is drawn to where it passes ${NEAR_CUT} m in front of it (${cuts} of them)`);
  // By hand: an eye at nought looking along z, one unit of field.
  const v = screenView();
  v.vp.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0]);
  v.w = 100;
  v.h = 100;
  const long = new Float64Array(24);
  const e8 = new Int32Array(12);
  const path = (...p: number[][]) => projectPath(v, Float64Array.from(p.flat()), 0, p.length, long, e8);
  ok(path([0, 0, -1], [1, 0, -2]) === 0, 'both ends behind: nothing');
  ok(path([0, 0, NEAR_CUT], [0, 0, 1]) === 1 && e8[0] === 2 && long[0] === 50, 'an end on the plane itself is in front of it');
  ok(path([0, 0, NEAR_CUT], [0, 0, -1]) === 1 && e8[0] === 2 && long.every((x) => Number.isFinite(x)), 'and a line from the plane backwards is a point, no wild stroke');
  ok(path([0, 0, 1], [1, 0, 1], [1, 0, -1], [0, 0, -1], [0, 0, 1], [0, 1, 1]) === 2 && e8[0] === 3 && e8[1] === 6, 'a path that goes behind the eye and comes back is two runs, each cut where it passes');
}

// ---- 2. the pools -----------------------------------------------------------------------------------------------------------------
/** The lines' own pools, looked into. */
interface Inside {
  pts: Float64Array;
  from: Int32Array;
  what: Uint8Array;
  markPts: Float64Array;
  markWhat: Uint8Array;
  ballPts: Float64Array;
  path(src: Float64Array, at: number, n: number, what: number): void;
  mark(src: Float64Array, at: number, what: number): void;
}
const inside = (l: Lines) => l as unknown as Inside;
{
  const l = new MoveLines();
  l.set('feet', true);
  const src = Float64Array.from({ length: 120 }, (_, i) => i);
  for (let i = 0; i < STROKES + 25; i++) inside(l).path(src, 0, 2, 0);
  ok(l.strokes === STROKES && l.dropped === 25, `a frame that asks for ${STROKES + 25} strokes draws ${STROKES} and counts 25 left out`);
  l.clear();
  let asked = 0;
  while (l.dropped === 0) {
    inside(l).path(src, 0, 40, 0);
    asked++;
  }
  ok(asked === Math.floor(POINTS / 40) + 1 && inside(l).from[l.strokes] <= POINTS, 'and so for points');
  l.clear();
  for (let i = 0; i < MARKS + 3; i++) inside(l).mark(src, 0, 3);
  ok(l.marks === MARKS && l.dropped === 3, 'and for marks');
  l.clear();
  src[4] = Number.NaN;
  inside(l).path(src, 0, 2, 0);
  inside(l).mark(src, 3, 0);
  ok(l.strokes === 0 && l.marks === 0 && l.dropped === 0, 'a shape with a number that is none is not drawn, and is not counted as left out');
}

// ---- 3. each shape ----------------------------------------------------------------------------------------------------------------
const put = (into: Float64Array, names: readonly string[], base: number, o: Record<string, number>) => {
  for (const [k, v] of Object.entries(o)) {
    const i = names.indexOf(k);
    assert.ok(i >= 0, `there is a number named ${k}`);
    into[base + i] = v;
  }
};
/** A figure on the floor at (10, 5, 20) in a climb, written by hand. */
function byHand(): Sight {
  const s = new MoveSight();
  s.feet.fill(Number.NaN, FEET_READ.length);
  put(s.body, PLAYER_READ, 0, { 'body.x': 10, 'body.y': 5, 'body.z': 20, 'body.heading': 0, 'capsule.middle': 0.9, 'capsule.half': 0.55, 'follow.rawX': 10, 'follow.rawY': 5, 'follow.rawZ': 20, 'follow.on': 1, 'follow.x': 10.2, 'follow.y': 5.1, 'follow.z': 20.3 });
  put(s.feet, FEET_READ, 0, { 'feet.weight': 1, 'feet.drop': 0.03, 'hips.line': 5, 'hips.lineEased': 5.05, 'lFoot.clip': 1, 'rFoot.clip': 1, 'lFoot.planted': 1, 'rFoot.planted': 0.2, 'lFoot.lift': 0.07, 'lFoot.pinX': 9.9, 'lFoot.pinZ': 20.1, 'rFoot.pinX': Number.NaN, 'rFoot.pinZ': Number.NaN });
  const ray = (i: number, n: number[]) => s.feet.set(n, FEET_READ.length + i * FEET_RAY_NUMBERS);
  // The left's heel and toe met the floor; the right's heel met nothing, its first pulled-in one did.
  ray(0, [9.9, 20, 5.5, 1, 1, 5.02, 0, 1, 0]);
  ray(1, [9.9, 20.2, 5.5, 1, 1, 5.01, 0, 1, 0]);
  ray(2, [9.9, 20.1, 5.5, 1, 1, 5.01, 0, 1, 0]);
  ray(3, [3, 3, 5.5, 1, 1, 5.01, 0, 1, 0]);
  const R = (FEET_RAYS - 1) / 2;
  ray(R, [10.1, 20, 5.5, 1, 0, 0, 0, 1, 0]);
  ray(R + 1, [10.1, 20.2, 5.5, 1, 1, 5, 0, 1, 0]);
  ray(R + 4, [10.05, 20, 5.5, 1, 1, 5, 0, 0.6, 0.8]);
  ray(R + 5, [10.04, 20, 5.5, 1, 1, 5, 0, 1, 0]);
  ray(FEET_RAYS - 1, [10, 20, 5.5, 1, 1, 5, 0, 1, 0]);
  s.soles.set([9.9, 5.12, 20, 9.9, 5.02, 19.95, 9.9, 5.02, 20.12, 9.9, 5.02, 20.2, 10.1, 5.12, 20, 10.1, 5.02, 19.95, 10.1, 5.02, 20.12, 10.1, 5.02, 20.2]);
  const joint = (name: string, x: number, y: number, z: number) => {
    const k = SIGHT_JOINTS.indexOf(name) * 3;
    s.joints.set([x, y, z], k);
    s.here.set([x, y, z], k);
  };
  joint('root', 10, 6, 20.1);
  joint('lThigh', 9.9, 5.95, 20.1);
  joint('lShin', 9.9, 5.55, 20.4);
  joint('lAnkle', 9.9, 5.15, 20.1);
  joint('lToe', 9.9, 5.05, 20.2);
  joint('rThigh', 10.1, 5.95, 20.1);
  joint('rShin', 10.1, 5.5, 20.1);
  joint('rAnkle', 10.1, 5.05, 20.1);
  joint('rToe', 10.1, 5.05, 20.2);
  s.grips.set([9.8, 6.9, 20.3, 10.2, 6.9, 20.3]);
  s.gripsHere.set(s.grips);
  put(s.ledge, LEDGE_READ, 0, { 'ledge.phase': 2, 'lip.x': 10, 'lip.y': 7, 'lip.z': 20.5, 'lip.outX': 0, 'lip.outZ': -1, 'lip.slope': 0.1 });
  put(s.ledge, LEDGE_LINES, LEDGE_READ.length, { 'grip.x': 10, 'grip.y': 6.95, 'grip.z': 20.4, 'grip.alongX': 1, 'grip.alongZ': 0, 'grip.slope': 0.1, 'path.kind': 1, 'path.fromX': 10, 'path.fromY': 5, 'path.fromZ': 20, 'path.cx': 10, 'path.cy': 8, 'path.cz': 20, 'path.toX': 10, 'path.toY': 7, 'path.toZ': 21 });
  put(s.limbs, LIMB_READ, 0, { 'lHand.share': 1, 'lHand.x': 9.8, 'lHand.y': 6.95, 'lHand.z': 20.4, 'rHand.share': 0, 'wall.share': 1, 'wall.nz': -1, 'lFoot.wall': 1, 'lFoot.faceX': 9.9, 'lFoot.faceY': 5.3, 'lFoot.faceZ': 20.5, 'rFoot.wall': 0, 'rFoot.own': 0 });
  s.spheres.set([10, 6.5, 20, 0.2, 0, 10, 6, 20, 0.15, 0.02]);
  s.push.set([0, 0, -0.05]);
  s.holds.fill(Number.NaN);
  s.measure();
  put(s.cam, CAMERA_READ, 0, { 'cam.x': 10, 'cam.y': 7, 'cam.z': 17, 'cam.wanted': 5, 'cam.distance': 3, 'cam.heldIn': 1, 'cam.firstPerson': 0, 'cam.focusX': 10.2, 'cam.focusY': 6.6, 'cam.focusZ': 20.3, 'cam.putX': 10.2, 'cam.putY': 6.6, 'cam.putZ': 17.3 });
  return s;
}
const COLOUR = ['met', 'missed', 'asked', 'drawn', 'eased'];
interface Shape {
  what: string;
  faint: boolean;
  p: number[][];
}
/** What one channel, one kind of it, laid out. */
function shapes(s: Sight, channel: (typeof CHANNELS)[number], kind = 'all'): { paths: Shape[]; marks: Shape[]; balls: number[][]; lines: Lines } {
  const l = new MoveLines();
  l.set(channel, true);
  l.kind[CHANNELS.indexOf(channel)] = KINDS[channel].indexOf(kind);
  assert.ok(KINDS[channel].includes(kind));
  l.build(s);
  const I = inside(l);
  const at = (a: Float64Array, i: number) => [...a.subarray(i * 3, i * 3 + 3)];
  const paths = Array.from({ length: l.strokes }, (_, i) => ({ what: COLOUR[I.what[i] & 7], faint: (I.what[i] & 8) !== 0, p: Array.from({ length: I.from[i + 1] - I.from[i] }, (_, k) => at(I.pts, I.from[i] + k)) }));
  const marks = Array.from({ length: l.marks }, (_, i) => ({ what: COLOUR[I.markWhat[i] & 7], faint: false, p: [at(I.markPts, i)] }));
  return { paths, marks, balls: Array.from({ length: l.balls }, (_, i) => [...I.ballPts.subarray(i * 4, i * 4 + 4)]), lines: l };
}
const near = (a: number[], b: number[], by = 1e-9) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= by);
/** (Either way round: a line has no direction on the screen.) */
const has = (list: Shape[], what: string, ...p: number[][]) => list.some((x) => x.what === what && x.p.length === p.length && (x.p.every((q, i) => near(q, p[i])) || x.p.every((q, i) => near(q, p[p.length - 1 - i]))));
{
  const s = byHand();
  const rays = shapes(s, 'feet', 'rays');
  ok(has(rays.paths, 'met', [9.9, 5.5, 20], [9.9, 5.02, 20]) && has(rays.paths, 'met', [9.9, 5.02, 20], [9.9, 5.17, 20]), 'a ray that met the floor runs to it, and the way the floor faces stands on it');
  ok(has(rays.paths, 'missed', [10.1, 5.5, 20], [10.1, 4.5, 20]), 'one that met nothing runs as far as it looked, in the other colour');
  ok(has(rays.paths, 'met', [10.05, 5.5, 20], [10.05, 5, 20]) && has(rays.paths, 'met', [10.05, 5, 20], [10.05, 5.09, 20.12]) && !rays.paths.some((x) => x.p[0][0] === 10.04), 'of the rays pulled in off an edge those up to the first that met something, and no answer kept from before');
  ok(rays.paths.filter((x) => x.p[0][0] === 3).length === 0 && rays.paths.filter((x) => x.p[0][0] === 9.9).length === 6, "a ray that stands nowhere near its foot is an old one, and is not drawn; the ball's is");
  s.feet[0] = 0;
  ok(shapes(s, 'feet', 'rays').paths.length === 0, 'and with the feet not placed at all no ray is');
  s.feet[0] = 1;
  const feet = shapes(s, 'feet', 'feet');
  ok(has(feet.paths, 'drawn', [9.9, 5.02, 19.95], [9.9, 5.02, 20.12], [9.9, 5.02, 20.2]) && has(feet.paths, 'asked', [9.9, 5.12, 20], [9.9, 5.15, 20.1]) && has(feet.marks, 'drawn', [9.9, 5.15, 20.1]) && has(feet.marks, 'asked', [9.9, 5.12, 20]), "the sole from heel to ball to toe, and the clip's ankle joined to the drawn one");
  ok(feet.marks.filter((x) => x.what === 'eased').length === 1 && has(feet.marks, 'eased', [9.9, 5.02, 20.1]), 'the place a planted foot is held at, on its ground; none for a foot that is not held');
  const T = wordTables();
  ok(T[0][feet.lines.wordAt[0]] === 'left foot lifted 7 cm' && T[1][feet.lines.wordAt[1]] === "right foot: its clip's own", `its words say what was done to it (${T[0][feet.lines.wordAt[0]]}; ${T[1][feet.lines.wordAt[1]]})`);
  const legs = shapes(s, 'feet', 'legs');
  const reach = legs.paths.filter((x) => x.what === 'asked');
  ok(has(legs.paths, 'drawn', [9.9, 5.95, 20.1], [9.9, 5.55, 20.4], [9.9, 5.15, 20.1]) && near(reach[0].p[1], [9.9, 4.95, 20.1]) && near(reach[1].p[1], [10.1, 5.05, 20.1]), "a leg's bones, and its hip to where it would reach straight: 20 cm past the bent one's ankle, no further than the straight one's");
  const hips = shapes(s, 'feet', 'hips');
  ok(has(hips.paths, 'asked', [9.65, 5, 20], [10.35, 5, 20]) && has(hips.paths, 'eased', [9.65, 5.05, 20], [10.35, 5.05, 20]) && has(hips.paths, 'drawn', [10, 6, 20.1], [10, 5.05, 20.1]) && T[2][hips.lines.wordAt[2]] === 'hips lowered 3 cm', "the ground the hips stand over as found and as eased, across the figure, the hips' line to it, and how far they are let down");
  const all = shapes(s, 'feet');
  ok(all.paths.length === rays.paths.length + feet.paths.length + legs.paths.length + hips.paths.length, 'and `all` is all of them');

  const lip = shapes(s, 'climb', 'lip and hands');
  ok(has(lip.paths, 'asked', [9.4, 6.94, 20.5], [10.6, 7.06, 20.5]) && has(lip.paths, 'asked', [9.4, 6.89, 20.4], [10.6, 7.01, 20.4]) && has(lip.paths, 'met', [10, 7, 20.5], [10, 7, 20.2]), 'the lip and the line the hands go on, risen by its slope, and the way its face looks');
  ok(has(lip.paths, 'asked', [9.8, 6.95, 20.4], [9.8, 6.9, 20.3]) && has(lip.marks, 'asked', [9.8, 6.95, 20.4]) && has(lip.marks, 'drawn', [9.8, 6.9, 20.3]) && has(lip.marks, 'drawn', [10.2, 6.9, 20.3]) && lip.paths.length === 4, "a hand's place joined to its drawn grip while it has a share of it; the other hand's grip by itself");
  ok(T[4][lip.lines.wordAt[4]] === 'left hand 11 cm from its place' && lip.lines.wordAt[5] === -1 && T[3][lip.lines.wordAt[3]] === 'the lip of the move', 'and in words how far apart they are');
  const wall = shapes(s, 'climb', 'feet on the wall');
  ok(has(wall.paths, 'asked', [9.9, 5.3, 20.5], [9.9, 5.05, 20.2]) && wall.paths.length === 1 && wall.marks.length === 3, "a braced foot's place on the face joined to its drawn ball");
  s.walled = true;
  s.holds.set([9.9, 5.6, 20.5, Number.NaN, Number.NaN, Number.NaN]);
  ok(has(shapes(s, 'climb', 'feet on the wall').paths, 'asked', [9.9, 5.6, 20.5], [9.9, 5.05, 20.2]), "up a wall it is the climb's own hold");
  s.walled = false;
  const capsule = shapes(s, 'climb', 'capsule');
  const mid = [10, 5.9, 20];
  const rounds = capsule.paths.filter((x) => x.p.length === 17);
  const outlines = capsule.paths.filter((x) => x.p.length === 19);
  const off = (q: number[]) => Math.hypot(q[0] - mid[0], Math.max(0, Math.abs(q[1] - mid[1]) - 0.55), q[2] - mid[2]);
  ok(rounds.length === 2 && outlines.length === 2 && [...rounds, ...outlines].every((x) => x.p.every((q) => Math.abs(off(q) - 0.35) < 1e-9) && near(x.p[0], x.p.at(-1)!)), "the capsule: every point of its rounds and outlines on its skin, each one closed");
  ok(Math.max(...outlines[0].p.map((q) => q[1])) === 5.9 + 0.55 + 0.35 && Math.abs(Math.min(...outlines[0].p.map((q) => q[1])) - 5) < 1e-9 && has(capsule.paths, 'drawn', mid, [10, 6, 20.1]) && T[6][capsule.lines.wordAt[6]] === "hips 14 cm from the capsule's middle", 'from the feet to its top; and the line from its middle to the drawn hips, with its length');
  const spheres = shapes(s, 'climb', 'spheres');
  ok(spheres.balls.length === 2 && near(spheres.balls[1], [10, 6, 20, 0.15]) && has(spheres.paths, 'eased', [10, 6, 20.1], [10, 6, 20.05]), 'the spheres that are on, and their push from the hips');
  const way = shapes(s, 'climb', 'path').paths[0].p;
  ok(way.length === 17 && near(way[0], [10, 5, 20]) && near(way[16], [10, 7, 21]) && near(way[8], [10, 7, 20.25]), 'the way a move takes the body: its curve from end to end');
  put(s.ledge, LEDGE_LINES, LEDGE_READ.length, { 'path.kind': 2, 'path.p1x': 10, 'path.p1y': 6, 'path.p1z': 20, 'path.p2x': 10, 'path.p2y': 7, 'path.p2z': 20.5 });
  ok(near(shapes(s, 'climb', 'path').paths[0].p.flat(), [10, 5, 20, 10, 6, 20, 10, 7, 20.5, 10, 7, 21]), 'or its three legs');
  put(s.ledge, LEDGE_LINES, LEDGE_READ.length, { 'path.kind': 0 });
  ok(near(shapes(s, 'climb', 'path').paths[0].p.flat(), [10, 5, 20, 10, 7, 21]), 'or straight');
  s.ledge[LEDGE_READ.indexOf('ledge.phase')] = 0;
  const idle = shapes(s, 'climb');
  ok(idle.paths.length === 5 && idle.balls.length === 0, 'with nothing held only the capsule and its line are drawn');
  s.ledge[LEDGE_READ.indexOf('ledge.phase')] = 2;

  const followed = shapes(s, 'camera', 'followed');
  ok(has(followed.marks, 'asked', [10, 5, 20]) && has(followed.marks, 'eased', [10.2, 5.1, 20.3]) && has(followed.marks, 'drawn', [10.2, 6.6, 20.3]) && has(followed.paths, 'eased', [10, 5, 20], [10.2, 5.1, 20.3]) && has(followed.paths, 'drawn', [10.2, 5.1, 20.3], [10.2, 6.6, 20.3]), 'the place the camera follows, bare and eased, and the point it looks at');
  const ray = shapes(s, 'camera', 'its ray');
  ok(has(ray.paths, 'met', [10.2, 6.6, 20.3], [10.2, 6.6, 17.3]) && has(ray.paths, 'missed', [10.2, 6.6, 17.3], [10.2, 6.6, 15.3]) && T[7][ray.lines.wordAt[7]] === 'camera held in at 3.0 m', `its ray to where it stands and on to where it was asked, and the words for it (${T[7][ray.lines.wordAt[7]]})`);
  s.cam[CAMERA_READ.indexOf('cam.heldIn')] = 0;
  ok(shapes(s, 'camera', 'its ray').paths.length === 1, 'and held in by nothing, no second line');
  s.cam[CAMERA_READ.indexOf('cam.firstPerson')] = 1;
  ok(shapes(s, 'camera', 'its ray').paths.length === 0, 'nor any in the first person');

  // Aboard a ship: what the engine keeps is in its rooms' frame, and is carried by the hull; what is drawn already is the world's.
  const flat = byHand();
  const ship = byHand();
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.4, 1.1, -0.3)).setPosition(500, 90, -40);
  ship.aboard = true;
  ship.room.set(m.elements);
  for (const [from, to] of [[ship.here, ship.joints], [ship.gripsHere, ship.grips]] as const) for (let i = 0; i < from.length; i += 3) to.set(new THREE.Vector3(from[i], from[i + 1], from[i + 2]).applyMatrix4(m).toArray(), i);
  let carried = 0;
  for (const kind of ['rays', 'hips'] as const) shapes(flat, 'feet', kind).paths.forEach((x, i) => x.p.forEach((q, k) => (carried += Number(near(shapes(ship, 'feet', kind).paths[i].p[k], new THREE.Vector3(...(q as [number, number, number])).applyMatrix4(m).toArray(), 1e-9)))));
  for (const kind of ['lip and hands', 'capsule', 'path'] as const) shapes(flat, 'climb', kind).paths.forEach((x, i) => x.p.forEach((q, k) => (carried += Number(near(shapes(ship, 'climb', kind).paths[i].p[k], new THREE.Vector3(...(q as [number, number, number])).applyMatrix4(m).toArray(), 1e-9)))));
  const count = (['rays', 'hips'] as const).flatMap((k) => shapes(flat, 'feet', k).paths).concat((['lip and hands', 'capsule', 'path'] as const).flatMap((k) => shapes(flat, 'climb', k).paths)).reduce((n, x) => n + x.p.length, 0);
  ok(carried === count, `aboard, all of it goes with the hull (${carried} points)`);
  ship.lost = true;
  ok(shapes(ship, 'feet', 'rays').paths.length === 0 && shapes(ship, 'feet', 'legs').paths.length > 0, "on gravity boots, whose frame is another, only what is drawn in the world is");
}

// ---- 4. a climb up by the game's own figure ----------------------------------------------------------------------------------------
interface Drawn {
  pts: number[];
  width: number;
  colour: number;
  close: boolean;
}
if (!HAVE_BODY) note('no converted human male here: the climb by his figure is not run');
else {
  const moments = ['standing', 'hanging', 'climbing', 'up'] as const;
  const at: Record<string, Record<string, string>> = {};
  const digests: Record<string, string[]> = {};
  let bad = 0;
  let dropped = 0;
  let mostStrokes = 0;
  let mostPoints = 0;
  let mostMarks = 0;
  let worstMark = 0;
  let looked = 0;
  let frames = 0;
  const kinds = new Set<string>();
  const said = new Set<string>();
  const T = wordTables();
  /** The eye the lines are seen by, beside the figure (the game's own camera, which they are asked not to move, is behind it). */
  const eye = new THREE.PerspectiveCamera(62, W / H, 0.05, 4000);
  for (const fps of [30, 60, 144, 240]) {
    for (const on of [false, true]) {
      const view = new MoveView();
      if (on) {
        for (const c of CHANNELS) view.setChannel(c, true);
        view.setGraphs(true);
      }
      let drawn: Drawn[] = [];
      const o = { w: W, h: H, poly: (p: ArrayLike<number>, n: number, width: number, colour: number, _a: number, close = true) => void drawn.push({ pts: Array.from({ length: n * 2 }, (_, i) => p[i]), width, colour, close }) };
      const all = createHash('sha256');
      const bones: THREE.Bone[] = [];
      let settled = 0;
      let was = -1;
      const run = await topOutRun({
        id: 'lip-braced-2.4',
        fps,
        bare: !on,
        after: 2,
        look: (body, cam, dt) => {
          frames++;
          if (bones.length === 0) for (const n of SIGHT_JOINTS) bones.push(body.rig!.boneNamed(n) as THREE.Bone);
          const b = body.b;
          all.update(`${b.pos.x} ${b.pos.y} ${b.pos.z} ${b.ledge.offY} ${bones.map((x) => x.matrixWorld.elements.join()).join()} ${cam.camera.matrixWorld.elements.join()};`);
          if (!on) return;
          eye.position.set(b.pos.x + 1.5, b.pos.y + 1.6, b.pos.z - 3);
          eye.lookAt(b.pos.x, b.pos.y + 1, b.pos.z);
          eye.updateMatrixWorld();
          view.dt = dt;
          view.frame(body, cam);
          drawn = [];
          view.draw(o, eye, { inFrame: true, interval: 7, ringInterval: new Float32Array(120), head: 0, filled: 0, cap: 120 });
          const L = view.lines;
          dropped += L.dropped;
          mostStrokes = Math.max(mostStrokes, L.strokes);
          mostPoints = Math.max(mostPoints, inside(L).from[L.strokes]);
          mostMarks = Math.max(mostMarks, L.marks);
          for (const d of drawn) if (!d.pts.every(Number.isFinite)) bad++;
          for (let i = 0; i < WORDS; i++) if (L.wordAt[i] >= 0) said.add(`${i}: ${T[i][L.wordAt[i]] ?? 'NOTHING'}`);
          // The marks he is to check on the stills: a cross on each drawn ankle and in each drawn palm, by three's own projection.
          for (const name of ['lAnkle', 'rAnkle', 'lWrist', 'rWrist']) {
            const p = new THREE.Vector3().setFromMatrixPosition(bones[SIGHT_JOINTS.indexOf(name)].matrixWorld);
            if (name.endsWith('Wrist')) {
              if (b.ledge.phase === 0) continue;
              p.add(new THREE.Vector3().setFromMatrixPosition(bones[SIGHT_JOINTS.indexOf(name) + 1].matrixWorld)).multiplyScalar(0.5);
            }
            p.project(eye);
            const x = (p.x * 0.5 + 0.5) * W;
            const y = (0.5 - p.y * 0.5) * H;
            let best = Infinity;
            for (const d of drawn) if (d.pts.length === 4 && d.pts[1] === d.pts[3] && Math.abs(d.pts[2] - d.pts[0] - 10) < 1e-6) best = Math.min(best, Math.hypot((d.pts[0] + d.pts[2]) / 2 - x, d.pts[1] - y));
            worstMark = Math.max(worstMark, best);
            looked++;
          }
          // The same moments at every rate: the count of each kind of shape laid out.
          const now = b.ledge.phase === 0 ? (settled > 0 ? 3 : 0) : b.ledge.phase;
          if (now !== was) settled = 0;
          was = now;
          settled += dt;
          if (b.ledge.phase === 2 && b.ledge.climbing) kinds.add('climb');
          const name = moments[now === 0 ? 0 : now === 1 ? 1 : now === 2 ? 2 : 3];
          if (settled > (now === 2 ? 0.25 : 0.5) && !at[`${name}`]?.[fps]) (at[name] ??= {})[fps] = CHANNELS.map((c) => {
            const one = new MoveLines();
            one.set(c, true);
            one.build(view.sight);
            return `${c} ${one.strokes}+${one.marks}+${one.balls}`;
          }).join(', ');
        },
      });
      (digests[fps] ??= []).push(all.digest('hex'));
      assert.ok(run.frames > 100);
    }
  }
  ok(Object.values(digests).every(([a, b]) => a === b), 'the climb is the same to the bit with every line, the graphs and the record on and with none, at every rate: the body, the figure\'s joints and the camera');
  ok(bad === 0 && dropped === 0, `of ${frames} frames of climbs none hands the overlay a number that is none, and none leaves a shape out`);
  ok(mostStrokes < STROKES * 0.75 && mostPoints < POINTS * 0.75 && mostMarks < MARKS * 0.75, `the fullest frame takes ${mostStrokes} of ${STROKES} strokes, ${mostPoints} of ${POINTS} points and ${mostMarks} of ${MARKS} marks`);
  ok(looked > 1000 && worstMark < 1e-3, `the crosses stand on the drawn ankles and palms (${looked} looked at, ${worstMark.toExponential(1)} px off at most)`);
  for (const m of Object.keys(at)) {
    const v = Object.values(at[m]);
    ok(v.length === 4 && new Set(v).size === 1, `${m}, the same strokes, marks and spheres at 30, 60, 144 and 240 frames a second (${v[0]})`);
  }
  ok(Object.keys(at).length >= 3, `looked at ${Object.keys(at).join(', ')}`);
  ok(![...said].some((x) => x.includes('NOTHING')) && said.size > 20, `every word picked is one there is (${said.size} different ones)`);
}

// ---- 5. the words -----------------------------------------------------------------------------------------------------------------
class El {
  id = '';
  className = '';
  kids: El[] = [];
  textContent = '';
  hidden = false;
  style: Record<string, string> = {};
  get children(): El[] {
    return this.kids;
  }
  appendChild(e: El): El {
    this.kids.push(e);
    return e;
  }
  insertBefore(e: El, b: El | null): El {
    this.kids.splice(b ? this.kids.indexOf(b) : this.kids.length, 0, e);
    return e;
  }
}
{
  const head = new El();
  (globalThis as unknown as { document: unknown }).document = { head, createElement: () => new El() };
  const ui = new El();
  const [canvas, panel] = [new El(), new El()];
  ui.appendChild(canvas);
  ui.appendChild(panel);
  const view = new MoveView();
  const words = new MoveWords(ui as never);
  view.words = words;
  const frame = () => {
    view.sight.feet.set(byHand().feet);
    const cam = new THREE.PerspectiveCamera(62, W / H, 0.05, 4000);
    cam.position.set(12, 7, 15);
    cam.lookAt(10, 6, 20);
    cam.updateMatrixWorld();
    view.draw({ w: W, h: H, poly: () => {} }, cam, { inFrame: true, interval: 7, ringInterval: new Float32Array(120), head: 0, filled: 0, cap: 120 });
  };
  ok(ui.kids.length === 2, 'with no channel on nothing is made on the page');
  Object.assign(view.sight, byHand());
  for (const c of CHANNELS) view.setChannel(c, true);
  const root = ui.kids[1];
  ok(root.id === 'move-words' && ui.kids[2] === panel, 'made once the first is, over the canvas and under the rest of the display');
  frame();
  const shown = root.kids.slice(0, WORDS).filter((e) => !e.hidden);
  ok(shown.length === 7 && shown.every((e) => e.textContent.length > 5 && /^\d+px$/.test(e.style.left) && /^\d+px$/.test(e.style.top)), `each word that has something to say is up, in whole pixels (${shown.map((e) => e.textContent).join(' | ')})`);
  ok(root.kids.slice(0, WORDS).every((e) => e.className === (/^left /.test(e.textContent) ? 'mw-line mw-before' : 'mw-line')), "a left foot's and a left hand's stand before their points, the rest after, so a pair is never said one over the other");
  const n = words.writes;
  for (let i = 0; i < 50; i++) frame();
  ok(words.writes === n, 'fifty frames more of the same picture write nothing');
  view.idle();
  view.idle();
  ok(root.hidden && words.writes === n + 1, 'where the overlay draws nothing the words stand aside, once');
  frame();
  ok(!root.hidden && words.writes === n + 2, 'and come back with it');
  for (const c of CHANNELS) view.setChannel(c, false);
  ok(root.hidden && !view.on, 'with the last channel off they are gone at once');
  // Behind the eye or off the screen a word says nothing.
  view.setChannel('camera', true);
  view.sight.cam.set(byHand().cam);
  view.sight.cam[CAMERA_READ.indexOf('cam.focusZ')] = -500;
  frame();
  ok(root.kids.slice(0, WORDS).every((e) => e.hidden), 'one behind the eye says nothing');
  view.setChannel('camera', false);
  ok(new Set(LINE_COLOURS).size === 5, 'five of the palette\'s colours, one a meaning');
}

// ---- 6. what may not be, and the game's own lines ----------------------------------------------------------------------------------
{
  /** A file with its comments out. */
  const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const body = (file: string, head: RegExp) => {
    const m = head.exec(code(file));
    assert.ok(m, `${file} has ${head}`);
    return m[0];
  };
  const readers: [string, string][] = [
    ['src/player/moveSight.ts', code('src/player/moveSight.ts')],
    ['src/ui/moveLines.ts', code('src/ui/moveLines.ts')],
    ['src/ui/moveGraphs.ts', code('src/ui/moveGraphs.ts')],
    ['src/ui/moveView.ts', code('src/ui/moveView.ts')],
    ['FootIk.solesInto', body('src/player/footIk.ts', /\n {2}solesInto\([\s\S]*?\n {2}\}/)],
    ['FootIk.readInto', body('src/player/footIk.ts', /\n {2}readInto\([\s\S]*?\n {2}\}/)],
    ['LimbPlace.readInto', body('src/player/limbPlace.ts', /\n {2}readInto\([\s\S]*?\n {2}\}/)],
    ['LedgeClimb.readInto', body('src/player/ledge.ts', /\n {2}readInto\([\s\S]*?\n {2}\}/)],
    ['Player.readInto', body('src/player/player.ts', /\n {2}readInto\([\s\S]*?\n {2}\}/)],
    ['the camera', body('src/core/camera.ts', /\n {2}readInto\([\s\S]*?\n {2}\}/)],
  ];
  for (const [name, text] of readers) assert.ok(!/updateMatrix|updateWorldMatrix|getWorld(Position|Quaternion|Scale|Direction)|\bcast|projectPoint|intersect|\.probe\(|roomFrame/.test(text), `${name} only reads`);
  ok(true, `nothing that looks (${readers.map(([n]) => n).join(', ')}) casts a ray, asks the engine anything or works out a matrix of the scene's`);
  ok(!/from 'three'/.test(readers[1][1]) && !/import \* as|from 'three'/.test(readers[0][1].replace(/import type .*$/gm, '')), 'the lines know nothing of three, and the look only its types: no scene, no material, no program');

  const main = read('src/main.ts');
  ok(main.includes('      if (MOVE_VIEW.on && simulate) {\n        MOVE_VIEW.dt = dt;\n        MOVE_VIEW.frame(player, this.cam);\n      }\n') && main.indexOf('MOVE_VIEW.frame(player, this.cam);') > main.indexOf('TOP_TAP.frame(TOP_OUT, player, this.cam, input);') && main.indexOf('MOVE_VIEW.frame(player, this.cam);') < main.indexOf('      this.drawOverlay(simulate);'), 'the loop looks once, after the picture and before the display is drawn, only while something is on and play is played');
  const overlay = /private drawOverlay\(simulate: boolean\): void \{\n([\s\S]*?)\n {2}\}/.exec(main)?.[1] ?? '';
  ok(/this\.editor\?\.drawMarks\(o\);\n[^\n]*\n {4}if \(MOVE_VIEW\.on\) MOVE_VIEW\.draw\(o, this\.cam\.camera, PERF\);\n {4}o\.end\(\);$/.test(overlay) && /this\.waypointHud\.idle\(\);\n {6}MOVE_VIEW\.idle\(\);/.test(overlay), "they are drawn after the editor's marks, the last of the display, and the words stand aside where it draws nothing");
  const changed = /private moveViewChanged\(\): void \{\n([\s\S]*?)\n {2}\}/.exec(main)?.[1] ?? '';
  ok(/if \(!PLAY\.held \|\| !this\.inWorld \|\| this\.dying \|\| this\.anyPanelOpen\(\) \|\| this\.map\.open\) return;\n {4}if \(MOVE_VIEW\.on\) MOVE_VIEW\.sight\.read\(this\.player, this\.cam\);\n {4}this\.drawOverlay\(true\);$/.test(changed) && changed.includes('this.sayTools();'), 'one turned on while play is held is looked for and drawn once more over the picture that stands');
}

// (A tool body with no figure: a course's, whose joints there are none of.)
{
  delete (globalThis as { document?: unknown }).document;
  const F = figure();
  const s = new MoveSight();
  const p = await makePhysics();
  p.stepOnce();
  s.read(new ToolBody(new TestBody(p), null), { readInto: () => {} });
  ok(s.joints.every((x) => x !== x) && s.soles.every((x) => x !== x), 'a body with no figure has no joints and no soles to draw');
  F.group.updateMatrixWorld(true);
  ok(FEET_SOLES.length === 24 && SIGHT_JOINTS.length === 13 && SIGHT_JOINTS.every((n) => F.rig.boneNamed(n)), 'and the figure has every joint looked at');
}
console.log(`moveLines: ${checks} checks passed`);
