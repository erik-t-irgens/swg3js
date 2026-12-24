// The movers the sun's cascade holds listen to (src/world/shadowCadence.ts): a held shadow map shows a thing's shade where
// the thing was when the map was drawn, and this holds the rule that has a map drawn again for it, and never for nothing.
//
//  1. the walks the world, the stood shuttles and the other players run (`listVehicleMovers`, `listShuttleMover`,
//     `listPeerMover`), over stand-ins of the shapes the game keeps: what has moved and what stands, by its places and never
//     by what it says of its speed; the ball that holds it; how far it can have gone, turns and all, never less than any
//     corner of its box really went; and counted for each map from that map's own last draw;
//  2. a hull the physics moves timed in the physics' own steps, and one posed every frame in frames, the same at every
//     frame rate;
//  3. through three's real `CSM` and the real `ShadowHold`, frame after frame: a hull sinking at 5, 10 and 19 m/s is never
//     shaded by a map older than half a texel of its own move, and one standing still, or saying it flies while it stands,
//     costs not one map; a shuttle far to the side of the view costs none and one whose shade falls in it does;
//  4. the proof that no shade is left standing where a hull was: thousands of random movers, views and suns, over no known
//     ground, flat ground, hills, cliffs and ravines with sides of 52 degrees, put to the slow true answer (points all through
//     the hull's own turned box, where it was and where it is, each walked down the sun's light in small steps until it meets
//     the ground, asking at every step whether the camera sees that place, or one within the shade's blur, through the map's
//     band). Wherever the slow answer finds shade in the wrong place, the map is drawn; and wherever the ground alone keeps
//     a map from being drawn, the ball that holds the hull stands wholly under it where its light comes into the view. The
//     same proof run on the rule with a fault planted in it fails, so it can;
//  5. many hulls at once answer as each alone, and the ground is asked at whole metres and only where a map hangs on it.
//
// Synthetic: stand-ins and the game's camera numbers, nothing read from the game's files.
// Run: node tools/swg/tests/shadowMovers.test.ts [random cases a ground, 3000] [seed, 11]
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { CASCADES_MOST, SHADOW_PASS_TUNE, ShadowHold, ShadowMovers, cascadeBand, listPeerMover, listShuttleMover, listVehicleMovers, shadowCameraFar } from '../../../src/world/shadowCadence.ts';
import { SHADOW_SPLIT_TUNE, rideShadows, splitBreaks } from '../../../src/world/shadowSplits.ts';
import { withFault } from './atBase.ts';

type Rule = Pick<typeof import('../../../src/world/shadowCadence.ts'), 'SHADOW_PASS_TUNE' | 'ShadowHold' | 'ShadowMovers' | 'listVehicleMovers'>;
const RULE: Rule = { SHADOW_PASS_TUNE, ShadowHold, ShadowMovers, listVehicleMovers };
const FILE = 'src/world/shadowCadence.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type Triple = [number, number, number];
interface Hull {
  group: THREE.Group;
  spec: { bounds: { min: Triple; max: Triple }; animal: boolean };
  disposed: boolean;
  holding: boolean;
  speed: number;
}
/** A hull as the world keeps one, its model's box about `mid`; `says` is the speed it gives itself, which nothing here should read. */
const hull = (half: Triple, mid: Triple = [0, 0, 0], o: { animal?: boolean; holding?: boolean; says?: number } = {}): Hull => ({
  group: new THREE.Group(),
  spec: { bounds: { min: [mid[0] - half[0], mid[1] - half[1], mid[2] - half[2]], max: [mid[0] + half[0], mid[1] + half[1], mid[2] + half[2]] }, animal: o.animal ?? false },
  disposed: false,
  holding: o.holding ?? false,
  speed: o.says ?? 0,
});

const out = new ShadowMovers();
const frame = (dt: number): void => {
  out.dt[0] = dt;
  out.begin();
};
const said = (): string => Array.from({ length: out.n }, (_, j) => `${out.kind[j]} ${out.speed[j].toFixed(0)} m/s`).join(', ') || 'none';

// ---- 1. What is listed. ----
{
  const at60 = (list: Hull[]): void => {
    out.steps[0]++;
    frame(1 / 60);
    listVehicleMovers(out, list);
  };
  const fast = hull([2, 1, 3], [0, 1, 0.5]);
  const slow = hull([2, 1, 3]);
  const parked = hull([2, 1, 3], [0, 0, 0], { says: 80 });
  const walking = hull([1, 1, 2], [0, 0, 0], { animal: true });
  const galloping = hull([1, 1, 2], [0, 0, 0], { animal: true });
  const hidden = hull([2, 1, 3]);
  const gone = hull([2, 1, 3]);
  hidden.group.visible = false;
  gone.disposed = true;
  const list = [fast, slow, parked, walking, galloping, hidden, gone];
  at60(list);
  ok(out.n === 0, 'the first time anything is seen it has gone nowhere: nothing listed');
  for (const [v, d] of [[fast, 40], [slow, 5], [walking, 5], [galloping, 30], [hidden, 60], [gone, 60]] as const) v.group.position.x += d / 60;
  at60(list);
  ok(out.n === 3 && Math.abs(out.speed[0] - 40) < 1e-9 && out.shaded[0] === 1 && Math.abs(out.speed[1] - 5) < 1e-9 && out.shaded[1] === 1 && Math.abs(out.speed[2] - 30) < 1e-9 && out.shaded[2] === 0,`a machine is listed at any speed, since its own shade falls on it, and a mount only past ${SHADOW_PASS_TUNE.fastMover} m/s, since it takes none; the hidden, the gone and the one standing still are not (${said()})`);
  ok(Math.abs(out.x[0] - 40 / 60) < 1e-12 && out.y[0] === 1 && out.z[0] === 0.5 && Math.abs(out.r[0] - Math.sqrt(14)) < 1e-12, "its ball stands at the middle of its model's box and reaches the box's corners");
  // Nothing drawn since, so what it has gone is still counted; then the middle map is drawn, and only that one starts again.
  at60(list);
  ok(out.n === 2 && out.speed[0] === 0 && Math.abs(out.gone[1] - 40 / 60) < 1e-12, 'standing a step later, no map drawn between, a machine is still in the maps where it was, so it is listed until they are drawn, though it goes no speed now');
  out.draws[1]++;
  at60(list);
  ok(out.gone[1] === 0 && Math.abs(out.gone[2] - 40 / 60) < 1e-12, 'the middle map drawn, it has gone nowhere since that one, and as far as before since the far one');
  for (let i = 0; i < CASCADES_MOST; i++) out.draws[i]++;
  at60(list);
  ok(out.n === 0, 'and once every map has been drawn with it where it stands, it is no mover, whatever speed it gives itself');
  // Hidden and shown again somewhere else: it is new, not a hull that flew there.
  fast.group.visible = false;
  at60(list);
  fast.group.position.set(500, 0, 0);
  fast.group.visible = true;
  at60(list);
  ok(out.n === 0, 'one hidden and shown again elsewhere has gone nowhere yet');
}

// How far it can have gone is never less than any part of it went: random moves and turns of random boxes.
{
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const span = (a: number, b: number): number => a + (b - a) * rnd();
  let short = 0;
  let tightest = Infinity;
  const p = new THREE.Vector3();
  const axis = new THREE.Vector3();
  for (let k = 0; k < 4000; k++) {
    const m = new ShadowMovers();
    m.dt[0] = 1 / 60;
    const v = hull([span(0.3, 20), span(0.3, 8), span(0.3, 30)], [span(-3, 3), span(-3, 3), span(-3, 3)], { holding: true });
    v.group.position.set(span(-4000, 4000), span(-50, 900), span(-4000, 4000));
    v.group.quaternion.setFromEuler(new THREE.Euler(span(-3, 3), span(-3, 3), span(-3, 3)));
    m.begin();
    listVehicleMovers(m, [v]);
    const was = v.group.matrixWorld.clone();
    const size = 10 ** span(-3, 1);
    v.group.position.add(p.set(span(-1, 1), span(-1, 1), span(-1, 1)).multiplyScalar(size));
    v.group.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis.set(span(-1, 1), span(-1, 1), span(-1, 1)).normalize(), span(-1, 1) * size));
    m.begin();
    listVehicleMovers(m, [v]);
    let most = 0;
    for (let c = 0; c < 8; c++) {
      const b = v.spec.bounds;
      p.set(c & 1 ? b.min[0] : b.max[0], c & 2 ? b.min[1] : b.max[1], c & 4 ? b.min[2] : b.max[2]);
      const a = p.clone().applyMatrix4(was);
      most = Math.max(most, a.distanceTo(p.applyMatrix4(v.group.matrixWorld)));
    }
    if (m.gone[1] < most - 1e-9) short++;
    tightest = Math.min(tightest, m.gone[1] / most);
  }
  ok(short === 0, `over 4,000 random moves and turns of random boxes, what a hull is said to have gone is never less than any corner of its box went (at the closest ${tightest.toFixed(3)} times as far)`);
}

// ---- 2. A hull the physics moves is timed in the physics' own steps, and one posed every frame in frames, at every frame rate. ----
// The game's order a frame: the hulls copy their bodies' places (the step count written then, `stepVehicles`), the
// physics steps whole sixtieths out of its accumulator (`Physics.step`), then the movers are listed. One hull at 10 m/s
// and one at 25, and a third held to a pose written every frame (a landing, a dock) at 30 while the physics steps on, the
// maps never drawn: at 144, 120, 100, 60 and 30 frames a second, once the first step has been seen each is listed on every
// frame at its true speed, so the 20 m/s line falls between them the same at every frame rate.
{
  const FIXED = 1 / 60;
  const timed = (rule: Rule): { exact: boolean; words: string } => {
    const verdicts: string[] = [];
    let exact = true;
    for (const hz of [144, 120, 100, 60, 30]) {
      const dt = 1 / hz;
      const m = new rule.ShadowMovers();
      m.dt[0] = dt;
      const speeds = [10, 25, 30];
      const hulls = speeds.map((_, k) => hull([2, 1, 3], [0, 0, 0], { holding: k === 2 }));
      const body = speeds.map((_, k) => new THREE.Vector3(k * 50, 1, -150));
      let acc = 0;
      let steps = 0;
      let worst = 0;
      let missed = 0;
      for (let f = 0; f < hz * 5; f++) {
        body[2].z = -150 - speeds[2] * f * dt;
        for (let k = 0; k < 3; k++) hulls[k].group.position.copy(body[k]);
        m.steps[0] = steps;
        acc += dt;
        while (acc >= FIXED - 1e-12) {
          acc -= FIXED;
          steps++;
          for (let k = 0; k < 2; k++) body[k].z -= speeds[k] * FIXED;
        }
        m.begin();
        rule.listVehicleMovers(m, hulls);
        if (f < hz) continue;
        if (m.n !== 3) missed++;
        for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(m.speed[k] - speeds[k]));
      }
      if (worst > 1e-9 || missed) exact = false;
      verdicts.push(`${hz} Hz: worst ${worst.toExponential(1)} m/s off`);
    }
    return { exact, words: verdicts.join('; ') };
  };
  const now = timed(RULE);
  ok(now.exact, `a hull the physics moves, and one posed every frame, read their own speed exactly on every frame at every frame rate (${now.words})`);
  const wrong = timed(await withFault<Rule>(FILE, 'rideTakesShade(v.spec.animal), !v.holding);', 'rideTakesShade(v.spec.animal), true);'));
  ok(!wrong.exact, `and with the one posed every frame timed in the physics' steps the same check fails (${wrong.words})`);
}

// ---- A stood shuttle: its body joint posed along a path, frame by frame. ----
{
  const root = new THREE.Group();
  const joint = new THREE.Object3D();
  root.add(joint);
  root.position.set(100, 0, 200);
  const s = { shown: true, role: 'land', body: joint, radius: 20 };
  const step = (y: number): void => {
    joint.position.set(0, y, 0);
    frame(1 / 60);
    listShuttleMover(out, s);
  };
  step(200);
  ok(out.n === 0, 'a shuttle\'s first frame in flight only learns where it is');
  step(199);
  ok(out.n === 1 && out.kind[0] === 'shuttle' && Math.abs(out.speed[0] - 60) < 1e-6 && out.x[0] === 100 && out.y[0] === 199 && out.z[0] === 200 && out.r[0] === 40 && out.shaded[0] === 1, 'descending a metre a sixtieth (60 m/s): listed at its joint\'s place in the world, twice its piece\'s half-diagonal across');
  s.role = 'ground';
  step(0);
  ok(out.n === 0, 'on its pad: nothing');
  s.role = 'lift';
  step(50);
  ok(out.n === 0, 'and its place on the pad is not one it flew from');
  s.shown = false;
  step(51);
  ok(out.n === 0, 'not shown: nothing');
}

// ---- Peers. ----
{
  const group = new THREE.Group();
  const obj = new THREE.Group();
  const peer = { group, vehicle: { obj, mount: false, box: { half: [3, 1, 4] as Triple, mid: [0, 1, 0] as Triple } as { half: Triple; mid: Triple } | null } as { obj: THREE.Object3D | null; mount: boolean; box: { half: Triple; mid: Triple } | null } | null };
  const step = (figure: number, ride: number): void => {
    group.position.x += figure / 60;
    obj.position.x += ride / 60;
    frame(1 / 60);
    listPeerMover(out, peer);
    for (let i = 0; i < CASCADES_MOST; i++) out.draws[i]++;
  };
  step(0, 0);
  step(35, 0);
  ok(out.n === 1 && out.kind[0] === 'figure' && Math.abs(out.speed[0] - 35) < 1e-6 && out.shaded[0] === 0, 'a peer swinging on a rope at 35 m/s: their figure');
  step(6, 0);
  ok(out.n === 0, 'one walking: nothing');
  step(0, 5);
  ok(out.n === 1 && out.kind[0] === 'ride' && Math.abs(out.r[0] - Math.sqrt(26)) < 1e-12 && out.shaded[0] === 1, 'their ride at any speed, in the ball round its picture\'s own box');
  step(0, 0);
  ok(out.n === 0, 'and standing: nothing');
  peer.vehicle!.mount = true;
  step(0, 5);
  ok(out.n === 0, 'a creature they ride at a walk: nothing, since it takes no shade');
  group.visible = false;
  step(50, 50);
  ok(out.n === 0, 'a peer not shown: nothing');
  peer.vehicle = null;
  group.visible = true;
  step(0, 0);
  ok(out.n === 0, 'nor on the frame they are shown again');
}

// ---- What the holds make of them, through three's real CSM and the real ShadowHold. ----

const MAX_FAR = 400;
const HALF_TEXEL = new Float64Array(CASCADES_MOST);
/** The softest the page sets a shadow's edge, in texels of its map. */
const SOFTEST = 3;
/** The game's cascades at the owner's settings (a 400 m shadow distance, maps of 4096) and the page's softest edge, the camera and one hold with its movers. */
function stage(rule: Rule, ground: ((x: number, z: number) => number | null) | null) {
  const camera = new THREE.PerspectiveCamera(60, 2.4, 0.05, 40000);
  const splits = (a: number, n: number, f: number, t: number[]): void => splitBreaks(a, n, f, SHADOW_SPLIT_TUNE, t);
  const csm = new CSM({ camera, parent: new THREE.Scene(), cascades: 3, maxFar: MAX_FAR, mode: 'custom', customSplitsCallback: splits, shadowMapSize: 4096, lightDirection: new THREE.Vector3(0.3, -1, 0.2).normalize(), lightIntensity: 2, lightMargin: 150, lightNear: 1, lightFar: 550 });
  csm.fade = true;
  csm.updateFrustums();
  const lights = csm.lights;
  for (let i = 0; i < 3; i++) {
    const cam = lights[i].shadow.camera;
    cam.near = 1;
    cam.far = shadowCameraFar('whole', 150, MAX_FAR, cam.right - cam.left);
    cam.updateProjectionMatrix();
    lights[i].shadow.map = {} as THREE.WebGLRenderTarget;
    lights[i].shadow.radius = SOFTEST;
    HALF_TEXEL[i] = (cam.right - cam.left) / 4096 / 2;
  }
  const hold = new rule.ShadowHold();
  hold.bind(lights);
  const movers = new rule.ShadowMovers(ground);
  /** One frame's decision and three's draw of what is due; answers the reasons. */
  const decide = (now: number): string => {
    csm.update();
    hold.decide(lights, csm, camera, now, movers);
    for (const l of lights) if (l.shadow.autoUpdate) l.shadow.needsUpdate = false;
    hold.drawn(lights, true, false);
    return hold.reason.slice(0, 3).join(' ');
  };
  return { camera, csm, lights, hold, movers, decide };
}
const sunAt = (up: number, bearing: number): THREE.Vector3 => {
  const e = THREE.MathUtils.degToRad(up);
  const b = THREE.MathUtils.degToRad(bearing);
  return new THREE.Vector3(Math.cos(e) * Math.sin(b), Math.sin(e), Math.cos(e) * Math.cos(b));
};
const ages = (rule: Rule, ...a: number[]): void => void rule.SHADOW_PASS_TUNE.maxAgeMs.splice(0, rule.SHADOW_PASS_TUNE.maxAgeMs.length, ...a);

// ---- 3. The speeder you ride, one far ahead; then frame after frame: a slow hull's own shade, a standing one, a shuttle to the side. ----
{
  ages(RULE, 0, 1e6, 1e6);
  // The near map reaches as far as it does while you ride.
  rideShadows(true);
  const s = stage(RULE, () => 0);
  let now = 0;
  /** The hull seen where it stands and every map drawn, then a sixtieth later at `speed` the way it faces: the reasons. */
  const goes = (v: Hull, speed: number): string => {
    for (let k = 0; k < 2; k++) {
      s.movers.steps[0]++;
      s.movers.dt[0] = 1 / 60;
      s.movers.begin();
      listVehicleMovers(s.movers, [v]);
      if (k === 0) s.hold.dirtyAll();
      const why = s.decide((now += 10));
      if (k === 1) return why;
      v.group.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.group.quaternion), speed / 60);
    }
    return '';
  };
  /** Of 36 headings, how many cost neither other map with the sun `up` degrees high. */
  const free = (up: number): number => {
    let held = 0;
    s.csm.lightDirection.copy(sunAt(up, 70)).negate();
    for (let h = 0; h < 360; h += 10) {
      const bike = hull([0.5, 0.8, 1.6], [0, 0.8, 0]);
      bike.group.rotation.y = THREE.MathUtils.degToRad(h);
      bike.group.updateMatrixWorld();
      s.camera.position.set(0, 2.5, 6).applyMatrix4(bike.group.matrixWorld);
      s.camera.rotation.set(-0.1, bike.group.rotation.y, 0, 'YXZ');
      s.camera.updateMatrixWorld();
      if (goes(bike, 40) === 'age held held') held++;
    }
    return held;
  };
  // Its true shade ends within 17 m of the eye at 10 degrees too (1.6 m high, 6 m ahead); the ball and the ground's margin reach on.
  ok(free(25) === 36 && free(35) === 36 && free(60) === 36, `the speeder you ride at 40 m/s costs neither other map on any heading with the sun 25 degrees up or higher; lower it does on some, the rule's caution (free on ${free(15)} of 36 headings at 15 degrees, ${free(10)} at 10)`);
  s.camera.position.set(0, 2.5, 6);
  s.camera.rotation.set(-0.1, 0, 0, 'YXZ');
  s.camera.updateMatrixWorld();
  const ship = hull([5, 1.5, 6], [0, 1.5, 0]);
  ship.group.position.set(0, 0, -170);
  const ahead = goes(ship, 40);
  ok(ahead === 'age held mover' && s.movers.reached[0] === 4, `a ship at 40 m/s 176 m ahead has the far map drawn and leaves the middle held (${ahead})`);
  rideShadows(false);
}
{
  ages(RULE, 0, 13, 41);
  const RATE = 144;
  /** A hull 30 m ahead (in the middle map) and one 150 m ahead (in the far), sinking at `speed` with the camera beside them. */
  const fly = (speed: number, listed: boolean, says = 0): { draws: number[]; worst: number[]; movers: number } => {
    const s = stage(RULE, () => 0);
    s.csm.lightDirection.copy(sunAt(40, 70)).negate();
    const hulls = [hull([5, 1.5, 6], [0, 1, 0], { says }), hull([5, 1.5, 6], [0, 1, 0], { says })];
    const start = [new THREE.Vector3(0, 125, -30), new THREE.Vector3(8, 125, -150)];
    const drawnAt = [0, 1, 2].map(() => start.map((p) => p.clone()));
    const draws = [0, 0, 0];
    const worst = [0, 0, 0];
    let movers = 0;
    let steps = 0;
    let acc = 0;
    for (let f = 0; f < RATE * 2; f++) {
      for (let k = 0; k < 2; k++) hulls[k].group.position.copy(start[k]).setY(start[k].y - (speed * steps) / 60);
      s.movers.steps[0] = steps;
      s.movers.dt[0] = 1 / RATE;
      for (acc += 1 / RATE; acc >= 1 / 60 - 1e-12; acc -= 1 / 60) steps++;
      s.movers.begin();
      if (listed) listVehicleMovers(s.movers, hulls);
      s.camera.position.set(0, 120 - (speed * f) / RATE, 0);
      s.camera.updateMatrixWorld();
      s.decide((f * 1000) / RATE);
      for (let i = 0; i < 3; i++) {
        if (s.lights[i].shadow.autoUpdate) {
          draws[i]++;
          for (let k = 0; k < 2; k++) drawnAt[i][k].copy(hulls[k].group.position);
        }
        if (s.hold.reason[i] === 'mover') movers++;
      }
      // The picture this frame: the hull 30 m off is shaded by the middle map and the one 150 m off by the far.
      worst[1] = Math.max(worst[1], drawnAt[1][0].distanceTo(hulls[0].group.position));
      worst[2] = Math.max(worst[2], drawnAt[2][1].distanceTo(hulls[1].group.position));
    }
    return { draws, worst, movers };
  };
  const none = fly(0, false);
  for (const speed of [5, 10, 19]) {
    const r = fly(speed, true);
    ok(r.worst[1] <= HALF_TEXEL[1] && r.worst[2] <= HALF_TEXEL[2], `sinking at ${speed} m/s a hull is never shaded by itself more than half a texel from where it is (middle map ${(100 * r.worst[1]).toFixed(1)} of ${(100 * HALF_TEXEL[1]).toFixed(1)} cm, far ${(100 * r.worst[2]).toFixed(1)} of ${(100 * HALF_TEXEL[2]).toFixed(1)}), the middle map drawn on ${r.draws[1]} and the far on ${r.draws[2]} of ${RATE * 2} frames (${none.draws[1]} and ${none.draws[2]} with nothing about)`);
  }
  const still = fly(0, true, 60);
  ok(still.movers === 0 && still.draws.join() === none.draws.join(), `one let go that still says it cruises at 60 m/s costs not one map (${still.draws.join(', ')} drawn, as with nothing about)`);
  /** A shuttle posed every frame, `aside` metres to the right of a standing camera and 60 m up, flying ahead at 60 m/s. */
  const pass = (aside: number, bearing: number): number => {
    const s = stage(RULE, () => 0);
    s.camera.position.set(0, 1.8, 0);
    s.camera.updateMatrixWorld();
    s.csm.lightDirection.copy(sunAt(50, bearing)).negate();
    const body = new THREE.Object3D();
    const shuttle = { shown: true, role: 'land', body, radius: 9 };
    let movers = 0;
    for (let f = 0; f < 500; f++) {
      body.position.set(aside, 60, 100 - f);
      s.movers.dt[0] = 1 / 60;
      s.movers.begin();
      listShuttleMover(s.movers, shuttle);
      s.decide((f * 1000) / 60);
      if (s.hold.reason[1] === 'mover' || s.hold.reason[2] === 'mover') movers++;
    }
    return movers;
  };
  const near = pass(100, 90);
  const off = pass(1000, 90);
  ok(near > 100 && off === 0, `a shuttle going by 100 m to the side has the maps its shade falls in drawn (${near} of 500 frames), and one 1,000 m to the side none (${off})`);
}

// ---- 4. No shade is ever left where a hull was: the rule against the slow true answer. ----
interface Verdict {
  cases: number;
  /** A cascade of a case the slow answer says must be drawn, those the rule held all the same, and those it drew for nothing. */
  must: number;
  left: number;
  spare: number;
  held: number;
  firstLeft: string;
  /** Maps the ground alone kept from being drawn, and those of them where some of the ball stood clear of the ground. */
  under: number;
  bare: number;
}
/** How many random cases a ground, and the first number of the row they are drawn from: more for a long proof by hand. */
const CASES = Number(process.argv[2]) || 3000;
const SEED = Number(process.argv[3]) || 11;
/** Hills no steeper than 52 degrees anywhere. */
const HILLS = (x: number, z: number): number => 70 * Math.sin(x / 140) * Math.cos(z / 110) + 10 * Math.sin(x / 23) * Math.sin(z / 19);
/** Level land in steps of 60 m, their edges sheer and running along neither axis. */
const CLIFFS = (x: number, z: number): number => 60 * (Math.floor((0.8 * x + 0.6 * z) / 300) & 1);
/** Ravines 60 m across whose sides all fall at 52 degrees, running along neither axis: one can lie between the places the ground is read. */
const RAVINES = (x: number, z: number): number => {
  const u = (0.8 * x + 0.6 * z) / 60;
  return Math.tan((52 * Math.PI) / 180) * 60 * Math.abs(u - Math.floor(u) - 0.5);
};
function prove(rule: Rule, cases: number, seed: number, ground: ((x: number, z: number) => number) | null): Verdict {
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const span = (a: number, b: number): number => a + (b - a) * rnd();
  ages(rule, 0, 1e9, 1e9);
  const s = stage(rule, ground);
  const { camera } = s;
  const tx = 1 / camera.projectionMatrix.elements[0];
  const ty = 1 / camera.projectionMatrix.elements[5];
  const wx = Math.sqrt(1 + tx * tx);
  const wy = Math.sqrt(1 + ty * ty);
  const band = new Float64Array(2);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const depth = [new Float64Array(3), new Float64Array(3)];
  const v: Verdict = { cases, must: 0, left: 0, spare: 0, held: 0, firstLeft: '', under: 0, bare: 0 };
  let now = 0;
  for (let c = 0; c < cases; c++) {
    const sun = sunAt(span(4, 88), span(0, 360));
    const x0 = span(-3000, 3000);
    const z0 = span(-3000, 3000);
    camera.position.set(x0, (ground ? ground(x0, z0) : 0) + (rnd() < 0.5 ? 1.8 : span(2, 300)), z0);
    camera.rotation.set(span(-1.2, 0.6), span(-Math.PI, Math.PI), 0, 'YXZ');
    camera.updateMatrixWorld();
    s.csm.lightDirection.copy(sun).negate();
    // The hull: a box of any size, put where its shade falls near an edge of what the camera sees through a map: a place on
    // or about the band's box, then up the light from it.
    const i0 = rnd() < 0.5 ? 1 : 2;
    cascadeBand(s.csm.breaks, MAX_FAR, camera.near, i0, band);
    const size = 10 ** span(0, 1.4);
    const h = hull([size * span(0.3, 1), size * span(0.1, 0.5), size * span(0.4, 1)], [0, size * span(-0.2, 0.4), 0], { holding: true });
    const d = span(band[0] - size, band[1] + size);
    const edge = 1 + (size * span(-2, 3)) / Math.max(1, Math.abs(d) * tx);
    p.set((rnd() < 0.5 ? -1 : 1) * tx * d * (rnd() < 0.5 ? edge : span(0, 1.2)), (rnd() < 0.7 ? -1 : 1) * ty * d * (rnd() < 0.5 ? edge : span(0, 1.2)), -d).applyMatrix4(camera.matrixWorld);
    // Half the time on the ground there, so that its shade lands about the edge of the view and the ground decides.
    if (ground && rnd() < 0.5) p.y = ground(p.x, p.z);
    p.addScaledVector(sun, rnd() < 0.2 ? 0 : 10 ** span(0, 3));
    h.group.position.copy(p);
    h.group.rotation.set(span(-1, 1), span(-3, 3), span(-1, 1));
    // The maps drawn with it there, then a move and a turn of any size from a millimetre to a put-back somewhere else.
    s.movers.dt[0] = 1 / 60;
    s.movers.begin();
    rule.listVehicleMovers(s.movers, [h]);
    s.hold.dirtyAll();
    s.decide((now += 10));
    for (let i = 1; i < 3; i++) depth[0][i] = s.lights[i].position.dot(sun) - 1;
    const was = h.group.matrixWorld.clone();
    const move = 10 ** span(-3, 1.6);
    h.group.position.add(q.set(span(-1, 1), span(-1, 1), span(-1, 1)).normalize().multiplyScalar(move));
    h.group.rotation.x += span(-0.2, 0.2) * Math.min(1, move);
    s.movers.begin();
    rule.listVehicleMovers(s.movers, [h]);
    const fast = s.movers.n > 0 && s.movers.speed[0] > rule.SHADOW_PASS_TUNE.fastMover;
    // The view may have turned a little too: what counts is what the camera sees now.
    if (rnd() < 0.5) {
      camera.rotation.y += span(-0.02, 0.02);
      camera.updateMatrixWorld();
    }
    s.decide((now += 10));
    for (let i = 1; i < 3; i++) depth[1][i] = s.csm.lights[i].position.dot(sun) - 1;
    const inv = camera.matrixWorldInverse;
    for (let i = 1; i < 3; i++) {
      cascadeBand(s.csm.breaks, MAX_FAR, camera.near, i, band);
      /** Whether a place is seen through the band, or stands within `by` metres of one of the sides of what is. */
      const inBand = (at: THREE.Vector3, by: number): boolean => {
        const e = inv.elements;
        const dd = -(e[2] * at.x + e[6] * at.y + e[10] * at.z + e[14]);
        if (dd < band[0] - by || dd > band[1] + by) return false;
        return Math.abs(e[0] * at.x + e[4] * at.y + e[8] * at.z + e[12]) <= tx * dd + by * wx && Math.abs(e[1] * at.x + e[5] * at.y + e[9] * at.z + e[13]) <= ty * dd + by * wy;
      };
      const texel = 2 * HALF_TEXEL[i];
      // The slow answer: points all through the hull, in the old map where it was and in the picture where it is.
      let must = false;
      const b = h.spec.bounds;
      for (let k = 0; k < 27 && !must; k++) {
        const fx = (k % 3) / 2;
        const fy = (Math.floor(k / 3) % 3) / 2;
        const fz = Math.floor(k / 9) / 2;
        const px = b.min[0] + (b.max[0] - b.min[0]) * fx;
        const py = b.min[1] + (b.max[1] - b.min[1]) * fy;
        const pz = b.min[2] + (b.max[2] - b.min[2]) * fz;
        const old = p.set(px, py, pz).applyMatrix4(was).clone();
        const here = q.set(px, py, pz).applyMatrix4(h.group.matrixWorld).clone();
        // It is shaded by itself where it stands: by a map drawn with that part of it more than half a texel away.
        if (inBand(here, 0) && old.distanceTo(here) > HALF_TEXEL[i]) must = true;
        if (!fast || must) continue;
        for (let place = 0; place < 2 && !must; place++) {
          const at = place === 0 ? old : here;
          // Nearer the sun than the light that draws the map stands, a part is not in the map at all.
          if (at.dot(sun) > depth[place][i]) continue;
          for (let t = 0; t < 2600; t += 2) {
            if (ground && at.y < ground(at.x, at.z)) break;
            // The shade's edge is blurred over so many texels, so it falls that much further out than the part itself does.
            if (inBand(at, texel * SOFTEST)) {
              must = true;
              break;
            }
            at.addScaledVector(sun, -2);
          }
        }
      }
      const drew = s.hold.reason[i] !== 'held';
      if (must) {
        v.must++;
        if (!drew) {
          v.left++;
          if (!v.firstLeft) v.firstLeft = `case ${c}, map ${i}, size ${size.toFixed(1)}, moved ${move.toFixed(3)} m, sun ${sun.toArray().map((n) => n.toFixed(2))}`;
        }
      } else if (s.hold.reason[i] === 'mover') v.spare++;
      else v.held++;
      // Held by the ground's word alone: walk the ball down the light to where it first touches what the camera sees, and
      // look all round it for a place that stands clear of the ground there.
      if (!ground || drew || !fast) continue;
      const m = s.movers;
      const r = m.r[0] + m.gone[i] + texel * (SOFTEST + 1);
      p.set(m.x[0], m.y[0], m.z[0]);
      if (p.dot(sun) - r > Math.max(depth[0][i], depth[1][i])) continue;
      let t = 0;
      while (t < 2600 && !inBand(p, r)) {
        p.addScaledVector(sun, -0.25);
        t += 0.25;
      }
      if (t >= 2600) continue;
      v.under++;
      let clear = p.y + r > ground(p.x, p.z) + 0.25;
      for (let k = 0; k < 60 && !clear; k++) {
        const up = (Math.floor(k / 12) * Math.PI) / 10;
        const round = (k * Math.PI) / 6;
        const out = r * Math.cos(up);
        clear = p.y + r * Math.sin(up) > ground(p.x + out * Math.cos(round), p.z + out * Math.sin(round)) + 0.25;
      }
      if (clear) v.bare++;
    }
  }
  return v;
}
{
  const grounds: [string, ((x: number, z: number) => number) | null][] = [
    ['no ground held', null],
    ['flat ground', () => 0],
    ['hills', HILLS],
    ['cliffs', CLIFFS],
    ['ravines with sides of 52 degrees', RAVINES],
  ];
  for (const [name, ground] of grounds) {
    const v = prove(RULE, CASES, SEED, ground);
    ok(v.must > CASES / 5 && v.held > CASES && v.left === 0, `over ${name}, ${v.cases} random movers, views and suns: a map must be drawn in ${v.must} and is in every one of them (${v.left} left standing${v.firstLeft ? `: ${v.firstLeft}` : ''}); it is held in ${v.held} and drawn with nothing to show for it in ${v.spare}`);
    if (ground) ok(v.under > CASES / 30 && v.bare === 0, `and wherever the ground alone keeps it from being drawn, all of the ball stands under the ground there (${v.under} of them, ${v.bare} with some of it clear)`);
  }
  const READ = 'const h = ground(Math.round(k === 0 ? gx : k < 3 ? gx - aside : gx + aside) | 0, Math.round(k === 0 ? gz : k % 2 === 1 ? gz - aside : gz + aside) | 0);';
  const faults: [string, string, string, (x: number, z: number) => number][] = [
    ['the ball no wider for where it has been', 'const r = m.r[j] + gone + num[SOFT];', 'const r = m.r[j] + num[SOFT];', HILLS],
    ["the blur at the shade's edge left out", 'const r = m.r[j] + gone + num[SOFT];', 'const r = m.r[j] + gone;', HILLS],
    ["a machine's own shade left out", 'if (!gives && !(m.shaded[j] === 1 && gone > num[HALF_TEXEL])) return false;', 'if (!gives) return false;', HILLS],
    ['the ground read under the hull and not where its light comes into the view', READ, 'const h = ground(x, z);', HILLS],
    ["the ground's margin cut by a radius and a metre", 'const clear = y - s.y * from + 2 * r + 1;', 'const clear = y - s.y * from + r;', RAVINES],
    ['the ground read under the middle alone', READ, 'const h = ground(Math.round(gx) | 0, Math.round(gz) | 0);', CLIFFS],
  ];
  for (const [name, from, to, ground] of faults) {
    const v = prove(await withFault<Rule>(FILE, from, to), CASES, SEED, ground);
    ok(v.left + v.bare > 0, `with a fault planted in the rule (${name}) the same proof finds it (shade left standing in ${v.left} of ${v.must}; held with some of the ball clear of the ground in ${v.bare} of ${v.under})`);
  }
  ages(RULE, 0, 13, 41);
}

// ---- 5. Many at once: a map is drawn when any one of them alone has it drawn, and the ground is asked only where that decides. ----
{
  ages(RULE, 0, 1e9, 1e9);
  const MANY = 6;
  let asked = 0;
  let fractions = 0;
  const all = stage(RULE, (x, z) => {
    asked++;
    if (!Number.isInteger(x) || !Number.isInteger(z)) fractions++;
    return HILLS(x, z);
  });
  const alone = Array.from({ length: MANY }, () => stage(RULE, HILLS));
  const hulls = Array.from({ length: MANY }, () => hull([5, 1.5, 6], [0, 0.4, 0], { holding: true }));
  let seed = 77;
  const span = (a: number, b: number): number => a + ((b - a) * ((seed = (seed * 16807) % 2147483647) - 1)) / 2147483646;
  let now = 0;
  let differs = 0;
  let drawn = 0;
  let held = 0;
  let askedIn = 0;
  for (let c = 0; c < 1500; c++) {
    const down = sunAt(span(8, 80), span(0, 360)).negate();
    const at = new THREE.Vector3(span(-2000, 2000), 0, span(-2000, 2000));
    at.y = HILLS(at.x, at.z) + span(2, 120);
    const yaw = span(-Math.PI, Math.PI);
    const pitch = span(-0.8, 0.3);
    for (const h of hulls) h.group.position.set(at.x + span(-700, 700), at.y + span(-40, 300), at.z + span(-700, 700));
    const views = [all, ...alone];
    for (const s of views) {
      s.camera.position.copy(at);
      s.camera.rotation.set(pitch, yaw, 0, 'YXZ');
      s.camera.updateMatrixWorld();
      s.csm.lightDirection.copy(down);
      s.movers.dt[0] = 1 / 60;
    }
    for (let turn = 0; turn < 2; turn++) {
      now += 10;
      asked = 0;
      views.forEach((s, k) => {
        s.movers.begin();
        listVehicleMovers(s.movers, k === 0 ? hulls : [hulls[k - 1]]);
        if (turn === 0) s.hold.dirtyAll();
        s.decide(now);
      });
      if (turn === 0) for (const h of hulls) h.group.position.x += span(0.2, 1.5);
    }
    for (let i = 1; i < 3; i++) {
      const got = all.hold.reason[i] === 'mover';
      if (got !== alone.some((s) => s.hold.reason[i] === 'mover')) differs++;
      if (got) drawn++;
      else held++;
    }
    if (asked > 0) askedIn++;
  }
  ok(differs === 0 && drawn > 300 && held > 300, `six hulls at once over hills, 1500 views: a map is drawn exactly when one of the six alone has it drawn (${drawn} drawn, ${held} held, ${differs} otherwise)`);
  ok(askedIn > 100 && fractions === 0, `the ground is asked at whole metres and no other (in ${askedIn} of the views)`);
  // Four flying up the light from the view, whose shade the ground must decide; then one in the picture through each map too.
  const s = all;
  s.camera.position.set(0, HILLS(0, 0) + 60, 0);
  s.camera.rotation.set(-0.1, 0, 0, 'YXZ');
  s.camera.updateMatrixWorld();
  const sun = sunAt(50, 0);
  s.csm.lightDirection.copy(sun).negate();
  // Two up the light from a place 40 m ahead, two from one 150 m ahead.
  hulls.forEach((h, k) => h.group.position.set(0, s.camera.position.y - (k < 2 ? 4 : 15), k < 2 ? -40 : -150).addScaledVector(sun, 120));
  const asks = (list: Hull[]): string => {
    for (let turn = 0; turn < 2; turn++) {
      asked = 0;
      s.movers.begin();
      listVehicleMovers(s.movers, list);
      if (turn === 0) s.hold.dirtyAll();
      s.decide((now += 10));
      if (turn === 0) for (const h of list) h.group.position.x += 1;
    }
    return `${s.hold.reason[1]} ${s.hold.reason[2]}`;
  };
  const without = `${asks(hulls.slice(0, 4))}, asked ${asked > 0}`;
  hulls[4].group.position.set(0, s.camera.position.y - 4, -40);
  hulls[5].group.position.set(0, s.camera.position.y - 15, -150);
  const withTwo = `${asks(hulls)}, asked ${asked > 0}`;
  ok(without.endsWith('asked true') && withTwo === 'mover mover, asked false', `and only where a map hangs on it: with four up the light it is asked (${without}), with two more in the picture, which have both maps drawn whatever it is, it is not (${withTwo})`);
  ages(RULE, 0, 13, 41);
}

console.log(`\n${checks} checks passed`);
