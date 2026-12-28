// The clouds' fill-in over frames, the tiers' steps and the storm reach (the GPU port's pass 3, wave 2, maker T:
// `src/sky/clouds/cloudResolve.ts`, `cloudMarch.ts`' pass, `cloudTune.ts`' dials). The rules the card's graphs follow are run
// here as numbers (where a cloud stood last frame, where a surface with no cloud in front of it stood last frame, the history's
// weight under motion, each layer's reach), the last frame's place held against three's own projection; the pass is driven over a
// stand-in renderer (what it draws into, in which order, what the resolve reads, and that flying builds nothing and draws as on
// foot). Node builds no WGSL: what only the card runs is pinned as the files' text; the pictures are the browser's proof.
//
// Run: node tools/swg/tests/cloudReuse.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_LAYER_VEC4, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { BAYER_ORDER, CLOUD_FEED, CLOUD_TUNE, CLOUD_TUNE_RANGE, setCloudsOn, traceSizeOf, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { QUALITY_NOW, standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { tierStart } from '../../../src/ui/qualityTiers.ts';
import { CLOUD_REUSE_STATS, CLOUD_RU, DIST_UNIT, RIDING_SLAB_K, followsSurfaceOf, historyPlaceOf, historyUvInto, nearFogMarkOf, nearFogShareOf, newReuseUniforms, resolveGraph, turnTermOf, writeReuseDials } from '../../../src/sky/clouds/cloudResolve.ts';
import { JUMP_NUM } from '../../../src/sky/clouds/cloudJump.ts';
import { CLOUD_FACE, CLOUD_U, GpuCloudPass, JUMP_NODE, STORM_TYPES, writeReach } from '../../../src/sky/clouds/cloudMarch.ts';
import { TAA_MOTION_IN } from '../../../src/core/gpu/taa/taaGraphs.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;
/** A camera's turn as the resolve's lanes hold it (its world matrix's upper three rows and columns, column-major). */
const turnOf = (c: THREE.PerspectiveCamera): number[] => {
  const e = c.matrixWorld.elements;
  return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
};
/** A camera's half-angle tangents (x, y). */
const tanOf = (c: THREE.PerspectiveCamera): number[] => {
  const ty = Math.tan((c.fov * Math.PI) / 360);
  return [ty * c.aspect, ty];
};

// ------------------------------------------------------------------------------------------------ which pixel is marched

// (His picture: one pixel of each four by four is marched a frame, in the Bayer order, the same place in every tile;
// `cloud2016.test.ts` holds the order and the graph's pick.)

// ------------------------------------------------------------------------------------------------ flying draws as on foot

// (Flying draws as on foot, which the frame's check below holds.)
{
  ok(!src('main.ts').includes('CLOUD_FLIGHT'), 'the app tells the clouds nothing of a ship flown: they draw flying as on foot');
}

// ------------------------------------------------------------------------------------------------ where a cloud stood last frame

{
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 90000);
  cam.position.set(0, 0, 0);
  cam.rotation.set(0.1, 0.4, 0, 'YXZ');
  cam.updateMatrixWorld(true);
  const out = [0, 0];
  const T0 = turnOf(cam);
  const t0 = tanOf(cam);
  historyUvInto(out, 0.3, -0.2, T0, t0, 4000, 0, 0, 1 / 60, [0, 0, 0], T0, t0);
  ok(near(out[0], 0.65, 1e-9) && near(out[1], 0.6, 1e-9), 'a still camera and a still cloud stand where they stood (the pixel itself)');
  // The camera turned and moved, the cloud drifting: last frame's place held against three's own projection by the old camera.
  const prev = cam.clone();
  prev.position.set(-3.5, 1.25, 2);
  prev.rotation.set(0.08, 0.37, 0, 'YXZ');
  prev.updateMatrixWorld(true);
  prev.updateProjectionMatrix();
  const dist = 2500;
  const v = [12, -7];
  const dt = 1 / 30;
  // The point now along the pixel's ray from the camera, less its drift, projected by three through the old camera.
  const ndc = new THREE.Vector3(-0.4, 0.25, 0.5).unproject(cam).sub(cam.position).normalize();
  const world = ndc.clone().multiplyScalar(dist).add(cam.position);
  world.x -= v[0] * dt;
  world.z -= v[1] * dt;
  const seen = world.clone().project(prev);
  const dc = [cam.position.x - prev.position.x, cam.position.y - prev.position.y, cam.position.z - prev.position.z];
  const front = historyUvInto(out, -0.4, 0.25, T0, t0, dist, v[0], v[1], dt, dc, turnOf(prev), tanOf(prev));
  ok(front && near(out[0], seen.x * 0.5 + 0.5, 1e-6) && near(out[1], 0.5 - seen.y * 0.5, 1e-6), `a cloud drifting under a turning, moving camera is found where three's projection by last frame's camera puts it (${out[0].toFixed(5)}, ${out[1].toFixed(5)})`);
  // Parallax: a sideways move shifts a near cloud more than a far one.
  const a = [0, 0];
  const b = [0, 0];
  historyUvInto(a, 0, 0, T0, t0, 300, 0, 0, dt, [5, 0, 0], T0, t0);
  historyUvInto(b, 0, 0, T0, t0, 30000, 0, 0, dt, [5, 0, 0], T0, t0);
  ok(Math.abs(a[0] - 0.5) > 50 * Math.abs(b[0] - 0.5), 'a sideways move shifts a cloud 300 m off a hundred times more than one 30 km off (each by its own distance)');
  const res = src('sky/clouds/cloudResolve.ts');
  ok(res.includes('const p = dir.mul(distM).sub(vec3(vel.x, 0, vel.y).mul(dt)).add(R.dc.xyz).toVar();') && res.includes('const c = transpose(R.prevTurn).mul(p).toVar();'), "the card's reprojection is the same rule (its drift taken off, the camera's move added, last frame's turn), as its text");
}

// ------------------------------------------------------------------------------------------------ where a surface stood last frame
// (The cockpit's lines in flight, 15 December: the world rule above moved every pixel's history to where a still point at its distance
// stood, and the cockpit rides with the camera. Where no cloud stands in front of the surface a ray ends at, its history follows that
// surface's own motion, the scene's motion output: `followsSurfaceOf` and `historyPlaceOf`, the card's rules, run here on numbers.)
{
  const o = JUMP_NUM;
  const u = newReuseUniforms();
  writeReuseDials(u);
  const farK = u.rd2.w;
  const km = (m: number): number => m * DIST_UNIT;
  // The card hands the rule the slab as it is (`RIDING_SLAB_K`), the same at every distance.
  const follows = (reM: number, pointM: number): number => followsSurfaceOf(o, km(reM), km(pointM), RIDING_SLAB_K, farK);
  // A camera flying straight ahead 0.274 m in a physics step (59 km/h at 60 Hz), not turning.
  const cam = new THREE.PerspectiveCamera(70, 2.4, 0.05, 90000);
  cam.updateMatrixWorld(true);
  const T = turnOf(cam);
  const t = tanOf(cam);
  const ndcY = -0.4;
  const st = [0.5, 0.5 - ndcY * 0.5];
  const world = [0, 0];
  historyUvInto(world, 0, ndcY, T, t, 1.83, 0, 0, 1 / 60, [0, 0, -0.274], T, t);
  // The cockpit's cowl: a ray that met no cloud has its point at its own end; its motion is nought (it rides with the camera).
  const f1 = follows(1.83, 1.83);
  const [cu, cv] = historyPlaceOf(o, f1, world[0], world[1], st[0], st[1], 0, 0);
  ok(f1 === 1 && cu === st[0] && cv === st[1], `a surface riding with the camera, no cloud in front of it, reads its history at its own place (${cv.toFixed(4)} against its own ${st[1].toFixed(4)})`);
  // (Its depth along the view: 1.83 m along its ray.)
  const z = 1.83 / Math.sqrt(1 + ndcY * t[1] * (ndcY * t[1]));
  ok(world[1] < st[1] - 0.005 && near((world[1] - 0.5) / (st[1] - 0.5), z / (z + 0.274), 1e-9), `where a still point at its distance would have it read nearer the screen's middle, by its depth over its depth and the move (${((world[1] - 0.5) / (st[1] - 0.5)).toFixed(3)}): the seed of the lines`);
  // Air within the slab before a near surface rides with that surface (its point a metre or less before it): mist hugging the
  // character, or a panel's and a cowl's air seen from outside the hull (from the cockpit's own eye the cabin wave clears it).
  ok(follows(0.8, 0.5) === 1 && follows(1.83, 0.9) === 1 && follows(4, 2.5) === 1, "air within the slab before its surface (a panel and a cowl in fog, the character in mist at 4 m) is that surface's: it rides with it");
  // Cloud in front by more than the slab keeps the world rule, and its own drift, at any distance: cloud hugging a hill 100 m off (its
  // point 5 m before it, inside the depth match's 10 m there), a far cloud over far ground, a cloud between the chase camera and the
  // hull; and the sky (the ray at the reach), cloud or none.
  const reach = CLOUD_TUNE.reach;
  ok(follows(100, 95) === 0 && follows(5000, 2000) === 0 && follows(40, 10) === 0 && follows(reach, 3000) === 0 && follows(reach, reach) === 0 && follows(CLOUD_TUNE.stormReach, CLOUD_TUNE.stormReach) === 0, 'cloud in front of its surface by more than the slab keeps the world rule (cloud hugging a hill 100 m off among it), and so does every ray at the reach (the sky, ground past the reach)');
  const f0 = follows(5000, 2000);
  const [wu, wv] = historyPlaceOf(o, f0, world[0], world[1], st[0], st[1], 0.3, -0.2);
  ok(wu === world[0] && wv === world[1], "with cloud in front the history's place is the world rule's, whatever the surface's motion");
  // The edge of the slab, the same near and far: just inside it follows, just outside it does not.
  const slabM = RIDING_SLAB_K / DIST_UNIT;
  const edge = [3, 40, 5000].every((re) => follows(re, re - slabM * 0.99) === 1 && follows(re, re - slabM * 1.01) === 0);
  ok(near(slabM, 2, 1e-12) && edge, `the test is the slab, ${slabM} m (the depth match's fixed part), at 3 m, 40 m and 5 km alike`);
  // A moving thing follows its own motion: a point carried 0.6 m sideways and 0.2 m up while the camera turns and moves, its motion
  // three's (this frame's place in normalised device coordinates less last frame's); the place lands where three's projection by last
  // frame's camera put it.
  const now = cam.clone();
  now.position.set(1, 2, 3);
  now.rotation.set(0.05, 0.3, 0, 'YXZ');
  now.updateMatrixWorld(true);
  const was = cam.clone();
  was.position.set(1.2, 2, 3.3);
  was.rotation.set(0.04, 0.32, 0, 'YXZ');
  was.updateMatrixWorld(true);
  was.updateProjectionMatrix();
  const p = new THREE.Vector3(-0.3, 0.15, 0.5).unproject(now);
  const pNow = p.clone().project(now);
  const pWas = p.clone().sub(new THREE.Vector3(0.6, 0.2, 0)).project(was);
  const [mu, mv] = historyPlaceOf(o, 1, 0, 0, pNow.x * 0.5 + 0.5, 0.5 - pNow.y * 0.5, pNow.x - pWas.x, pNow.y - pWas.y);
  ok(near(mu, pWas.x * 0.5 + 0.5, 1e-9) && near(mv, 0.5 - pWas.y * 0.5, 1e-9), `a moving thing's history is read where it stood last frame by its own motion (${mu.toFixed(5)}, ${mv.toFixed(5)})`);
  // A still thing's motion is the camera's change, so its place by the motion is the world rule's at its distance: no change of place
  // over still ground or a still building.
  const q = new THREE.Vector3(0.2, -0.1, 0.5).unproject(now);
  const qNow = q.clone().project(now);
  const qWas = q.clone().project(was);
  const dist = q.distanceTo(now.position);
  const still = [0, 0];
  historyUvInto(still, qNow.x, qNow.y, turnOf(now), tanOf(now), dist, 0, 0, 1 / 60, [now.position.x - was.position.x, now.position.y - was.position.y, now.position.z - was.position.z], turnOf(was), tanOf(was));
  const [su, sv] = historyPlaceOf(o, 1, 0, 0, qNow.x * 0.5 + 0.5, 0.5 - qNow.y * 0.5, qNow.x - qWas.x, qNow.y - qWas.y);
  ok(near(su, still[0], 1e-6) && near(sv, still[1], 1e-6), `a still surface's place by its motion is the world rule's at its distance (${su.toFixed(5)}, ${sv.toFixed(5)} against ${still[0].toFixed(5)}, ${still[1].toFixed(5)})`);
  // What only the card runs, as its text: the scene's motion read once for the place, at the scene pixel the ray end was taken from,
  // and the rule. (Its other read, at the four scene pixels, is the ghost wave's young mark under a copy, `cloudGhost.test.ts`.)
  const res = src('sky/clouds/cloudResolve.ts');
  const body = res.slice(res.indexOf('export function resolveGraph('), res.indexOf('\n}\n', res.indexOf('export function resolveGraph('))).replace(/\/\/.*$/gm, '');
  ok(/const re = traceRayEndOf\(depth, st, ndc, m0\.p0, m0\.p1, m0\.t1, s\.reversed, 'R', reAt\)/.test(body) && res.includes('if (farAt !== null) farAt.assign(select(d.greaterThan(far), at, farAt));') && (body.match(/mot\.load\(/g) ?? []).length === 2 && body.includes('const mv = vec4(mot.load(reAt)).toVar(') && (body.match(/\bmv\./g) ?? []).length === 2, "the card reads the scene's motion for the place once a pixel, at the scene pixel its ray end is taken from (the farthest of its four)");
  ok(body.includes('const follows = float(followsSurfaceOf(o, re, CB.y, o.k(RIDING_SLAB_K), R.rd2.w)).toVar(') && body.includes('historyPlaceOf(o, follows, wuv.x, wuv.y, st.x, st.y, mv.x, mv.y)') && body.includes('const huv = vec2(place).toVar('), "the card's place is those rules over this pixel's ray end, its new value's reprojection point and the slab");
  // Whether it stood in front of last frame's camera stays the world rule's: the motion reads nought where it did not, which is no place.
  ok((body.match(/\.and\(world\.front\)/g) ?? []).length === 3 && !/follows\.greaterThan|\bh\.front\b/.test(body), "a followed pixel's history is used only where the point at its distance stood in front of last frame's camera, as every other pixel's (the held test, the same-surface rule's and the fetch keeping to its surface)");
}

// ------------------------------------------------------------------------------------------------ fog round the camera (wave 6)
// (The clouds' rebuild, wave 6, `pass3-design/clouds-rebuild/incloud-ghosts.md`: the march hands a ray that met fog within its near
// cut, and ends past it, its point signed under nought; the resolve reads the point's size, takes the mark by the weights its new
// value is taken by, and a pixel whose new value came from such rays takes at least `nearFogFresh` of it, a share of them that share.
// `nearFogMarkOf` and `nearFogShareOf`, the card's rules, run here on numbers.)
{
  const o = JUMP_NUM;
  ok(nearFogMarkOf(o, -3.2) === 1 && nearFogMarkOf(o, -1e-7) === 1 && nearFogMarkOf(o, 0) === 0 && nearFogMarkOf(o, 0.0005) === 0 && nearFogMarkOf(o, 50) === 0, 'a point under nought marks its ray as in fog; nought and over do not');
  // Unmarked, the share is the rules' own number, to the bit; marked, at least the least; a part marked, that part of the least,
  // rising with it; the least at nought is no rule at all.
  let same = true;
  let least = true;
  let part = true;
  let off = true;
  for (let i = 0; i <= 64; i++) {
    const w = i / 64 + (i % 7) * 1e-9;
    same = same && Object.is(nearFogShareOf(o, w, 0, 0.5), w);
    least = least && nearFogShareOf(o, w, 1, 0.5) === Math.max(w, 0.5);
    part = part && nearFogShareOf(o, w, 0.25, 0.5) === Math.max(w, 0.125) && nearFogShareOf(o, w, 0.75, 0.5) >= nearFogShareOf(o, w, 0.25, 0.5);
    off = off && Object.is(nearFogShareOf(o, w, 1, 0), w) && Object.is(nearFogShareOf(o, w, 0.4, 0), w);
  }
  ok(same && least && part && off, "a pixel none of whose new value's rays met fog keeps its share to the bit; a wholly marked one takes at least the least, a part marked that part of it; at nought the rule is the shares above");
  // The dial: 0.5 to start (the diagnosis's half fresh, which his eye passed), 0 to 1, to the card in `rf.z`.
  const u = newReuseUniforms();
  writeReuseDials(u);
  ok(CLOUD_TUNE.nearFogFresh === 0.5 && CLOUD_TUNE_RANGE.nearFogFresh[0] === 0 && CLOUD_TUNE_RANGE.nearFogFresh[1] === 1 && u.rf.z === CLOUD_TUNE.nearFogFresh, "the near fog's least share starts at a half, from nought to one, and goes to the card in `rf.z`");
  tuneMarch({ nearFogFresh: 0.8 });
  writeReuseDials(u);
  const moved = u.rf.z === 0.8;
  tuneMarch({ nearFogFresh: 0.5 });
  writeReuseDials(u);
  ok(moved && u.rf.z === 0.5, 'the dial moves the card\'s lane');
  // What only the card runs, as its text: each ray's point read at its size, its mark taken as the new value is (each ray by its weight,
  // over the weights' sum where a ray is near, else the nearest ray's, or none where its cloud stands behind the surface), the share the
  // rule's.
  const res = src('sky/clouds/cloudResolve.ts');
  const body = res.slice(res.indexOf('export function resolveGraph('), res.indexOf('\n}\n', res.indexOf('export function resolveGraph('))).replace(/\/\/.*$/gm, '');
  ok(body.includes("const nearFog = float(0).toVar('swgCloudRNearFog');") && body.includes('const bq = vec4(qd.load(at)).toVar(`swgCloudRBq${i}${j}`);') && body.includes('const mk = float(nearFogMarkOf(o, bq.y)).toVar(`swgCloudRMk${i}${j}`);') && body.includes('const b = vec4(bq.x, abs(bq.y), bq.z, bq.w).toVar(`swgCloudRB${i}${j}`);') && body.includes('CB2.addAssign(vec4(bq.x, abs(bq.y), bq.z, bq.w).mul(w));') && body.includes('fog2.addAssign(float(nearFogMarkOf(o, bq.y)).mul(w));') && (body.match(/qd\.load\(/g) ?? []).length === 2 && (body.match(/\bbq\b/g) ?? []).length === 12, "each of the four rays' points, and each ring ray's (the ghost dots' gapRays), is read at its size and its sign taken for its mark, nothing else reading the signed lane");
  ok(/CB\.addAssign\(b\.mul\(w\)\);\n\s*nearFog\.addAssign\(mk\.mul\(w\)\);\n\s*ws\.addAssign\(w\);/.test(body) && /bestCB\.assign\(b\);\n\s*bestFog\.assign\(mk\);/.test(body) && body.includes('nearFog.assign(select(near, nearFog.div(max(ws, 1e-9)), select(behind, float(0), bestFog)));') && body.indexOf('nearFog.assign(select(near') > body.indexOf('CB.assign(select(near') && (body.match(/\bmk\b/g) ?? []).length === 3 && !/max\(nearFog,/.test(body), "the mark is taken by the very weights the new value is (the nearest ray's where none is near, none where its cloud stands behind the surface), so the other surface's rays across a silhouette set no share for this pixel");
  // (The ghost wave: a young pixel's own ray takes a near pixel's share, `wOwn`, and the history's mean distance is read by its size, its
  // sign the young mark; `cloudGhost.test.ts` runs these lines.)
  ok(body.includes("const w = float(nearFogShareOf(o, select(held, select(fresh, wOwn, wStale), float(1)), nearFog, R.rf.z)).toVar('swgCloudRWn');") && body.includes('const wOwn = o.pick(young, wFar, wFresh);') && /const light = max\(mix\(Hn, C, w\), vec4\(0\)\);/.test(body) && /const meanK = select\(held, mix\(abs\(HD\.x\), CB\.x, w\), CB\.x\);/.test(body), "the history's share is the rule's, read by the light and the haze's distance alike");
}

// ------------------------------------------------------------------------------------------------ the history's weight

// (The history's weight is his, by the wind and the turn, with no clamp and no distance test, with our ray-end test carried in;
// `cloud2016.test.ts` holds the weights and the test. What stays ours: the history dropped whole where it cannot stand, and its
// exposure.)
{
  const res = src('sky/clouds/cloudResolve.ts');
  ok(res.includes('const held = onPic.and(world.front).and(ok.greaterThan(0.5)).and(R.ru.z.lessThan(0.5));'), "the history is dropped whole at a reset, off the picture, behind last frame's camera or marched against another surface");
  ok(res.includes('const Hn = vec4(max(H, vec4(0)).rgb.mul(preRatioNode()), max(H.a, 0))'), "last frame's light is brought to this frame's pre-exposure before it is used (the scene is stored pre-exposed)");
}

// ------------------------------------------------------------------------------------------------ the tiers and the storm reach

{
  standAtQuality('ultra');
  ok(CLOUD_TUNE.raisedSteps === 256 && CLOUD_TUNE.lightExtra === 1 && QUALITY_NOW.name === 'ultra', 'Ultra: the most steps and eight light steps (the design\'s 2.6)');
  standAtQuality('medium');
  // Step 6 (the clouds cost less): Medium and Low take their own numbers (`cloudStep6.test.ts` holds every row).
  ok(CLOUD_TUNE.raisedSteps < tierStart('clouds.raisedSteps', 'high') && CLOUD_TUNE.lightExtra === 0, 'Medium marches fewer steps than High (step 6: its own numbers)');
  standAtQuality('nonsense');
  ok(QUALITY_NOW.name === 'high' && CLOUD_TUNE.raisedSteps === tierStart('clouds.raisedSteps', 'high'), 'an unknown tier takes High');
  const layers = [newCloudLayer('cumulus'), newCloudLayer('cumulonimbus'), newCloudLayer('cirrus')];
  layers[0].types = ['cumulus', 'cumulonimbus'];
  layers[0].shares = [1, 0];
  const f = newStackFrame();
  f.level = 2;
  f.groundY = 0;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const n = packStack(layers, f, stack);
  // Pass 3, W2b part D (part B's checker, item 4): part B's rule (storm types alone) with `towerReach` at nought; at its start a
  // heap deck the map's tower factor raises towers in reaches the storm reach too, and a storm type the weather field reaches
  // (a level the field spans now) does whatever its share now.
  tuneMarch({ towerReach: 0 });
  writeReach(CLOUD_U, stack, n);
  const partB = CLOUD_U.rch[1].x === CLOUD_TUNE.stormReach && CLOUD_U.rch[0].x === CLOUD_TUNE.reach && CLOUD_U.rch[2].x === 0 && CLOUD_U.rch[2].z === 1e9 && CLOUD_U.rch[2].w === -1e9;
  const fr = newStackFrame();
  fr.level = 0;
  fr.groundY = 0;
  fr.reachUp = 1.2;
  fr.reachDown = 1.2;
  const yav = [newCloudLayer('cumulus')];
  yav[0].types = ['cumulus', 'cumulonimbus'];
  yav[0].levelShares = [[1, 1, 0.7, 0.4, 0.2], [0, 0, 0.3, 0.6, 0.8]];
  const s2 = new Float32Array(CLOUD_STACK_FLOATS);
  const n2 = packStack(yav, fr, s2);
  writeReach(CLOUD_U, s2, n2);
  const fieldStorm = CLOUD_U.rch[0].x === CLOUD_TUNE.stormReach;
  fr.reachUp = 0;
  fr.reachDown = 0;
  packStack(yav, fr, s2);
  writeReach(CLOUD_U, s2, n2);
  const noField = CLOUD_U.rch[0].x === CLOUD_TUNE.reach;
  tuneMarch({ towerReach: 1 });
  const most = writeReach(CLOUD_U, stack, n);
  ok(partB && fieldStorm && noField, `with towerReach 0, a cumulonimbus layer reaches the storm reach (${CLOUD_TUNE.stormReach} m), a cumulus deck whose towers have no share now the reach (${CLOUD_TUNE.reach} m), a layer of high cirrus alone none and no band (it is its sheet, which nothing walks), and a deck whose storm type has a share only at levels the weather field reaches does too (and not with no field)`);
  ok(CLOUD_U.rch[0].x === CLOUD_TUNE.stormReach && CLOUD_U.rch[2].x === 0 && CLOUD_TUNE.towerReach === 1, 'at its start (towerReach 1) a heap deck whose towers the map\'s tower factor raises reaches the storm reach, the high cirrus none');
  ok(most === CLOUD_TUNE.stormReach, 'the ray runs to the farthest a drawn layer reaches');
  ok(near(CLOUD_U.rch[1].y, CLOUD_TUNE.stormReach * (1 - CLOUD_TUNE.fade) - 1, 1e-6), "each layer's fade begins the fade's share before its reach");
  ok(CLOUD_U.rch[1].z === stack[CLOUD_LAYER_VEC4 * 4] && CLOUD_U.rch[1].w === stack[CLOUD_LAYER_VEC4 * 4 + 1] && CLOUD_U.rch[5].z > CLOUD_U.rch[5].w, "each drawn layer's band is handed beside its reach (a slot not drawn stands its low past its high)");
  layers[0].shares = [0.5, 0.5];
  packStack(layers, f, stack);
  writeReach(CLOUD_U, stack, n);
  ok(CLOUD_U.rch[0].x === CLOUD_TUNE.stormReach && STORM_TYPES.length === 2, 'a deck whose storm towers have a share now reaches the storm reach');
  const march = src('sky/clouds/cloudMarch.ts');
  // (The one model: the layer's band is one condition, the cut taking every layer, each fading by it. Its heights are the layer's own, opened to a hero storm's in
  // the hero's own layer and program alone.)
  ok(march.includes('const inBand = s1.w.greaterThan(0.5).and(y.greaterThan(span.lo)).and(y.lessThan(span.top)).and(far.lessThan(rc.x));') && march.includes('const span = layerSpanOf(Q, heroIn(R, Q, hiL, li), s0, R.t11.x);') && march.includes('const lo = s0.x.sub(under);\n  if (on === null) return { lo, top: s0.y };') &&march.includes('If(inBand, () => {') && !march.includes('hiL.greaterThan(0.5)') && march.includes('const fadeK = float(1).sub(smoothstep(rc.y, rc.x, far)).toVar(`swgCloud${t}FadeK`);'), 'the density reads a layer only within its reach and fades it out over the last of it (the cut, every layer)');
  ok(march.includes('const a1 = min(max(ta, tb), rb);') && march.includes('const steps = int(mix(ST.y, ST.x, clamp(abs(dir.y).mul(2), 0, 1)));'), "a band reaches only as far as its farthest layer, and a ray's steps go from the horizon's to the overhead's as it looks up");
  standAtQuality('high');
}

// ------------------------------------------------------------------------------------------------ the pass over a stand-in renderer

{
  const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  const keepTables = AIR.tables;
  AIR.tables = { nodes: {}, ready: true } as Any;
  AIR.frame.on = true;
  CLOUD_FACE.face = { sample() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
  CLOUD_FACE.ready = () => true;
  const log: string[] = [];
  let compiles = 0;
  let into: Any = null;
  const r: Any = {
    reversedDepthBuffer: true,
    getRenderTarget: () => into,
    setRenderTarget(t: Any) {
      into = t;
    },
    render(mesh: Any) {
      log.push(`${mesh.name} into ${into?.textures?.[0]?.name ?? into?.texture?.name ?? 'out'}`);
    },
    compileAsync: () => {
      compiles++;
      return Promise.resolve();
    },
    compileComputeAsync: () => Promise.resolve(),
    compute() {},
    // The static wave, part 3: each mip level is copied into its volume.
    copyTextureToTexture() {},
  };
  const pass = new GpuCloudPass(r, target);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  camera.updateMatrixWorld(true);
  const ctx: Any = { renderer: r, near: 0.05, far: 9000, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, dt: 1 / 60, cameraCut: false, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera };
  const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const output: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  output.texture.name = 'out';
  const layers = [newCloudLayer('cumulus')];
  const f = newStackFrame();
  f.level = 2;
  f.groundY = 0;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const n = packStack(layers, f, stack);
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = n;
  CLOUD_FEED.drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  CLOUD_FEED.layers = layers;
  CLOUD_FEED.version = 1;
  setCloudsOn(true);
  const frame = (): boolean => {
    ctx.frame++;
    if (!pass.enabled(ctx)) return false;
    pass.prepare(ctx);
    return pass.render(ctx, input, output);
  };
  // (The one model: his noise, the cut's, bakes a slab a frame after ours' with no screen up, some 34 frames more.)
  // (Row 24a's item 7: and the calm twins made from a timer, so a timer's turn between frames.)
  for (let i = 0; i < 120 && !pass.drewLast; i++) {
    frame();
    await new Promise((res) => setTimeout(res, 1));
  }
  ok(pass.drewLast, 'on, with its parts landed, the pass draws');
  // The cockpit's lines in flight: the resolve binds the scene's own motion (the scene target's second picture) beside its five, and
  // over a scene with no motion buffer binds none and keeps the world rule.
  {
    const rg = (pass as Any).resolveG;
    const bare = resolveGraph((pass as Any).marchNodes(), CLOUD_RU, { quarter: { light: { value: null }, dist: { value: null } }, history: { light: { value: null }, dist: { value: null } }, depth, motion: null, reversed: true }, JUMP_NODE);
    ok(rg.textures === 6 && rg.parts.textures.motion.value === target.textures[1] && bare.textures === 5 && !('motion' in bare.parts.textures), "the resolve reads the scene's motion where the scene carries it (six pictures), and five with no motion buffer");
  }
  const items = pass.materials();
  // The shape rebuild's step 2: one march (the profile on Guerrilla's body); the second program went.
  // (The empty-air jump, 3 December: the march built twice, with the jump written in and without it.)
// (Row 24a's item 7: and each with its calm twin, the program without the storm anvil's code drawn while no storm layer stands.)
// (And the motion's and the composite's twins for a sky with the high clouds' sheet, built with the rest and drawn only while one stands.)
// (And the resolve's twin for an eye under every cloud, drawn only while the switch `saving({ ground })` asks for it.)
// (And the composite's two with the ships' light and shade and the lightning's glow, drawn only while there is any.)
// (And each of the four composites twice, drawn by whether the light shafts stand.)
ok(items.length === 16 && items.filter((x) => x.material.name === 'fx.gpu.clouds.resolveLow' && x.into?.textures.length === 2).length === 1 && items.filter((x) => x.material.name === 'fx.gpu.clouds.motionSheet' && x.where === 'target').length === 1 && ['fx.gpu.clouds.composite', 'fx.gpu.clouds.compositeSheet', 'fx.gpu.clouds.compositeGlow', 'fx.gpu.clouds.compositeSheetGlow'].every((name) => new Set(items.filter((x) => x.material.name === name && x.where === 'target').map((x) => x.material)).size === 2) && items.filter((x) => x.material.name === 'fx.gpu.clouds.march' && x.into?.textures.length === 2).length === 4 && new Set(items.filter((x) => x.material.name === 'fx.gpu.clouds.march').map((x) => x.material)).size === 4 && items.some((x) => x.material.name === 'fx.gpu.clouds.resolve' && x.into?.textures.length === 2) && items.some((x) => x.material.name === 'fx.gpu.clouds.motion'), "the warm-up is handed the march (with the empty-air jump and without, each with its calm twin) and the resolve with its twin for an eye under every cloud against the kind of the pictures they are drawn into, and the motion and composite, each with its twin for the high clouds' sheet, and the composite's two with the ships' light on the clouds, each composite with the light shafts and without, against a chain buffer");
  log.length = 0;
  frame();
  ok(log[0] === 'fx.gpu.clouds.march into fx.gpu.clouds.quarter.0' && /^fx\.gpu\.clouds\.resolve into fx\.gpu\.clouds\.history[01]\.0$/.test(log[1]) && log[2] === 'fx.gpu.clouds.composite into out', `under the fill-in a quarter is marched, resolved into a history, then laid on the picture (${log.join('; ')})`);
  ok(pass.quarter.width === (pass.report().trace[0] + 3) >> 2 && pass.quarter.height === (pass.report().trace[1] + 3) >> 2 && CLOUD_RU.ru.x === 1, "the rays marched are a quarter of the trace's size each way, one a four by four");
  {
    // The composite is drawn by whether the light shafts stand in the air this frame, and one's coming or going compiles nothing.
    const [asked, render] = [compiles, r.render];
    const laid: Any[] = [];
    r.render = (mesh: Any) => void (mesh.name === 'fx.gpu.clouds.composite' && laid.push(mesh));
    for (const stand of [false, true, false]) {
      (AIR.tables as Any).shaftsStand = stand;
      frame();
    }
    r.render = render;
    const { shafts, still } = (pass as Any).compG;
    ok(laid.length === 3 && laid[0] === still.mesh && laid[1] === shafts.mesh && laid[2] === still.mesh && shafts.mesh !== still.mesh && compiles === asked, 'the clouds are laid by one program while the light shafts stand and by the other while they do not, both made');
  }
  const phases = new Set<number>();
  // (The frame's place, `qs.zw`, is the Bayer order's at the frame's share, `ru.y`.)
  let placed = true;
  for (let i = 0; i < 4; i++) {
    frame();
    phases.add(CLOUD_RU.ru.y);
    const k = Math.round(CLOUD_RU.ru.y * 16);
    placed = placed && CLOUD_RU.qs.z === BAYER_ORDER[k * 2] && CLOUD_RU.qs.w === BAYER_ORDER[k * 2 + 1];
  }
  ok(placed, "each frame marches the place its share names in the Bayer order");
  ok(phases.size === 4 && [...phases].every((x) => x >= 0 && x < 1 && Number.isInteger(x * 16)), "the frame's place walks (sixteen frames, the Bayer order's value over sixteen)");
  ok(CLOUD_RU.ru.z === 0, 'a steady frame keeps its history');
  ctx.cameraCut = true;
  frame();
  ok(CLOUD_RU.ru.z === 1, 'a cut (`postfx.reset()`) takes nothing from it');
  ctx.cameraCut = false;
  frame();
  ok(CLOUD_RU.ru.z === 0, 'and the frame after gathers again');
  // The see-through wave: the see-through band goes to the composite in ct.z each frame, metres times the clouds' scale, beside the
  // trace's size in ct.xy (a lane of a vector it already binds).
  {
    const sc = CLOUD_SCALE[0];
    const at250 = CLOUD_RU.ct.z;
    tuneMarch({ seeBand: 40 });
    CLOUD_SCALE[0] = sc * 0.5;
    frame();
    const moved = CLOUD_RU.ct.z;
    CLOUD_SCALE[0] = sc;
    tuneMarch({ seeBand: 250 });
    frame();
    ok(CLOUD_TUNE.seeBand === 250 && at250 === 250 * sc && moved === 40 * sc * 0.5 && CLOUD_RU.ct.z === 250 * sc && CLOUD_RU.ct.x > 0 && CLOUD_RU.ct.y > 0, `the see-through band (250 m to start) goes to the composite in ct.z times the clouds' scale each frame (${at250} at the start, ${moved} moved to 40 m at half the scale)`);
  }
  // Pass 3, W2a: a jump the app did not call a cut resets it too (the open game's: over 400 m, 25 degrees or a third's zoom in
  // a frame), and a move within them keeps it.
  {
    const c0 = CLOUD_REUSE_STATS.cuts;
    camera.position.x += 300;
    camera.updateMatrixWorld(true);
    frame();
    const kept = CLOUD_RU.ru.z === 0;
    camera.position.x += 500;
    camera.updateMatrixWorld(true);
    frame();
    const moved = CLOUD_RU.ru.z === 1;
    frame();
    const after = CLOUD_RU.ru.z === 0;
    camera.rotateY((30 * Math.PI) / 180);
    camera.updateMatrixWorld(true);
    frame();
    const turned = CLOUD_RU.ru.z === 1;
    camera.rotateY((-30 * Math.PI) / 180);
    camera.updateMatrixWorld(true);
    frame();
    frame();
    ok(kept && moved && after && turned && CLOUD_REUSE_STATS.cuts === c0 + 3 && CLOUD_RU.ru.z === 0, `a jump of 500 m or a turn of 30 degrees in one frame resets the history, 300 m keeps it (cuts ${CLOUD_REUSE_STATS.cuts - c0})`);
    camera.position.x -= 800;
    camera.updateMatrixWorld(true);
    frame();
    frame();
    // His turn's term, worked from the turn between last frame's camera and this one's.
    const still = CLOUD_RU.rd2.x;
    camera.rotateY((0.3 * Math.PI) / 180);
    camera.updateMatrixWorld(true);
    frame();
    const small = CLOUD_RU.rd2.x;
    camera.rotateX((2 * Math.PI) / 180);
    camera.updateMatrixWorld(true);
    frame();
    const big = CLOUD_RU.rd2.x;
    ok(still === 0 && Math.abs(small - turnTermOf((0.3 * Math.PI) / 180)) < 1e-4 && big === CLOUD_TUNE.turnShare && CLOUD_RU.ru.z === 0, `the turn's term: nought standing still, ${small.toFixed(4)} at a third of a degree a frame (${turnTermOf((0.3 * Math.PI) / 180).toFixed(4)} by the rule), its whole ${big} at two degrees`);
    camera.rotateX((-2 * Math.PI) / 180);
    camera.rotateY((-0.3 * Math.PI) / 180);
    camera.updateMatrixWorld(true);
    frame();
    frame();
  }
  ctx.frame += 5;
  frame();
  ok(CLOUD_RU.ru.z === 1, 'a frame the clouds did not draw resets it too');
  // Inside the deck, where a ship flies: nothing is compiled and the clouds draw as on foot, a quarter marched and resolved into the
  // history at the trace's own size.
  const before = compiles;
  camera.position.y = (stack[0] + stack[1]) / 2;
  camera.updateMatrixWorld(true);
  log.length = 0;
  // Pass 3, W2a: the test's camera jumps into the deck in one frame, which past `cutMove` is a cut of its own (its check above); a
  // ship flying in keeps its history, so the jump is let through here.
  const cutMove = CLOUD_TUNE.cutMove;
  CLOUD_TUNE.cutMove = 1e6;
  frame();
  CLOUD_TUNE.cutMove = cutMove;
  const ws = [0, 0];
  traceSizeOf(64, 36, ws);
  ok(log[0] === 'fx.gpu.clouds.march into fx.gpu.clouds.quarter.0' && /^fx\.gpu\.clouds\.resolve into fx\.gpu\.clouds\.history[01]\.0$/.test(log[1]) && log[2] === 'fx.gpu.clouds.composite into out' && CLOUD_RU.ru.x === 1 && CLOUD_RU.ru.z === 0, `inside the deck a quarter is marched and resolved, the history kept, as on foot (${log.join('; ')})`);
  ok(pass.report().trace[0] === ws[0] && pass.report().trace[1] === ws[1] && CLOUD_RU.ct.x === ws[0] && compiles === before, `at the trace's own size (${ws[0]} by ${ws[1]}), and nothing compiled`);
  ok(!('flightTrace' in CLOUD_TUNE) && !('flightHistory' in CLOUD_TUNE) && !('flightEntered' in CLOUD_REUSE_STATS) && !('flight' in (pass.report().reuse ?? {})), "flight mode's trace, history, count and report are gone");
  camera.position.y = 40;
  camera.updateMatrixWorld(true);
  frame();
  ok(CLOUD_RU.ru.x === 1, 'back under the deck the fill-in runs on');
  // The fill-in off (`reuse` 0): every pixel each frame, read as it is (wave 1's way), and back again from nothing.
  CLOUD_TUNE.reuse = 0;
  log.length = 0;
  frame();
  ok(log.length === 2 && log[0] === 'fx.gpu.clouds.march into fx.gpu.clouds.trace.0' && log[1] === 'fx.gpu.clouds.composite into out', `with the fill-in off the whole trace is marched and laid on as it is (${log.join('; ')})`);
  CLOUD_TUNE.reuse = 1;
  frame();
  ok(CLOUD_RU.ru.x === 1 && CLOUD_RU.ru.z === 1, 'turned back on, the fill-in starts again from nothing');
  ok(TAA_MOTION_IN.frame !== ctx.frame, 'with no edge smoothing drawing, the clouds lay no motion for it');
  // The pass of a new chain (Effects on again), the noises whole since the first: its warm-up's list is short of what it compiles, and it says
  // itself when it can draw.
  {
    const held: { mesh: Any; done: () => void }[] = [];
    const atOnce = r.compileAsync;
    r.compileAsync = (mesh: Any) => new Promise<void>((done) => held.push({ mesh, done }));
    const next = new GpuCloudPass(r, target);
    const listed = new Set(next.materials().map((x) => x.object));
    let ready = false;
    const wait = next.readyToDraw().then(() => (ready = true));
    const turn = (): Promise<unknown> => new Promise((res) => setTimeout(res, 5));
    await turn();
    const rest = held.filter((h) => !listed.has(h.mesh));
    for (const h of held) if (listed.has(h.mesh)) h.done();
    await turn();
    ok(listed.size === 7 && rest.length >= 4 && !ready && !next.enabled(ctx), `with all its warm-up lists landed a new pass can not draw yet, and says so (${rest.length} compiles of it more, the calm twins' among them)`);
    for (const h of rest) h.done();
    await wait;
    ctx.frame++;
    ok(next.enabled(ctx), 'and once it says it is ready, it draws in the very next frame');
    r.compileAsync = atOnce;
    next.dispose();
    setCloudsOn(false);
    const off = new GpuCloudPass(r, target);
    await off.readyToDraw();
    ok(!off.built, 'with the clouds off nothing is made and nothing waited for');
    off.dispose();
  }
  pass.dispose();
  AIR.tables = keepTables;
  CLOUD_FEED.stack = null;
}

// ------------------------------------------------------------------------------------------------ the edge smoothing reads the clouds' motion

{
  const taa = src('core/gpu/taa/taaPass.ts');
  const graphs = src('core/gpu/taa/taaGraphs.ts');
  ok(taa.includes('u.motionIn!.value = TAA_MOTION_IN.frame === ctx.frame ? TAA_MOTION_IN.value : null;') && graphs.includes('motion: u.motionIn ? liveTexture(u.motionIn, u.motion) : texture(u.motion),'), "the edge smoothing reads the clouds' motion on a frame they laid it, the scene's own on any other");
  const res = src('sky/clouds/cloudResolve.ts');
  ok(res.includes('const react = cover.mul(R.rd1.z).mul(float(1).sub(R.ru.x));') && res.includes('return vec4(mix(mv.xy, cmv, cover), mv.z, max(mv.w, react));'), "the clouds' motion is laid over the scene's by what the cloud covers, the reactive mark raised under cloud only where the trace was marched whole");
  const r = { ...CLOUD_TUNE };
  ok(r.reuse === 1 && !('history' in r) && r.reactive === 0.05 && r.stormReach === 80_000 && r.reach === 50_000 && r.fade === 0.2, "the starts: the fill-in on, the history's share his (`history` out), the mark 0.05, the storm reach 80 km against 50 km, the fade a fifth (flight's trace and history out with flight mode)");
}

console.log(`\ncloudReuse: ${checks} checks passed`);
process.exit(0);
