// The thin rays (`src/sky/air/thinRays.ts`, `thinFan.ts`): the fan's laws and how it is laid each frame. What it adds up is worked on the card and
// is held against each pixel's own ray there, by hand; here stands what node can say:
//   1. an angle goes to its place among the ways and back, the ways reach as far as they are told, and lie closest by the sun;
//   2. the last distance kept is the maps' end, and the stretches of ground reach past every place a way asks for;
//   3. the count fits the least memory every device gives a workgroup;
//   4. the fan's three ways stand square to each other through a whole day, over the sun straight overhead as well, and from frame to frame turn
//      no more than the sun does: a fan that spun of itself would carry every line with it;
//   5. stood down it says so, and one dot of each map is told in metres;
//   6. its program is the same for maps of any size, each asked how large it is;
//   7. where a cloud stands before a pixel's own thing the light laid on is parted at the cloud by the clouds' own sum, and nothing is worked that
//      no pass would lay on.
//   node tools/swg/tests/thinRays.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { StorageArrayTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { computeOf, fragmentOf, picturesOf, textRenderer } from './wgslBuild.ts';
import { compositeOf } from './compositeRun.ts';
import { tslLines, tslMakers, tslRun } from './tslRun.ts';
import { FAN, FAN_FADE, FAN_PAST, FAN_WIDE, RAYS_ASKED, THIN_RAYS, fanAngle, fanDepth, fanPlace, fanSpanEnd, raysAsked } from '../../../src/sky/air/thinRays.ts';
import { NEAR_RAYS } from '../../../src/sky/air/nearRays.ts';
import { ThinFan, fanCompute } from '../../../src/sky/air/thinFan.ts';
import { ThinRaysPass } from '../../../src/sky/air/thinPass.ts';
import * as AT from '../../../src/sky/air/airTables.ts';
import { worldRecord } from '../../../src/sky/air/airParams.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const END = 320;
const SLICES = NEAR_RAYS.slices;
const DOT = 48 / 2048;

// ---------------------------------------------------------------- 1 to 3. the laws
{
  let back = 0;
  let rises = true;
  for (let j = 0; j < FAN.angles; j++) {
    back = Math.max(back, Math.abs(fanPlace(fanAngle(j)) - j));
    if (j > 0 && fanAngle(j) - fanAngle(j - 1) <= (j > 1 ? fanAngle(j - 1) - fanAngle(j - 2) : 0)) rises = false;
  }
  ok(back < 1e-9, 'an angle goes to its place among the ways and back');
  ok(rises, 'the ways lie farther apart the farther they are off the sun');
  ok(fanAngle(FAN.angles - 1) > FAN_FADE && fanAngle(FAN.angles - 1) < FAN_WIDE, 'the last way lies past where the rays begin to go out');
  ok(fanDepth(0, SLICES, END) < 3 && Math.abs(fanDepth(FAN.depths - 1, SLICES, END) - END) < 1e-9, "the distances kept run from under 3 m to the maps' end");
  ok(fanSpanEnd(FAN.spans - 1, DOT, END) >= END * FAN_PAST - 1e-9, "the stretches reach past the maps' end");
  ok(fanSpanEnd(0, DOT, END) < DOT * 1.2, 'the first stretch is about a dot of the finest map wide');
  ok((FAN.spans * FAN.angles * 16) / 8 <= 16384, 'the count fits what every device gives a workgroup');
  ok(!THIN_RAYS.on, 'the thin rays start off');
}

// ---------------------------------------------------------------- 4 and 5. the fan laid each frame
const at = new THREE.Vector3(120, 40, -60);
const lights = [48, 215, 964].map((box) => {
  const cam = new THREE.OrthographicCamera(-box / 2, box / 2, box / 2, -box / 2, 0.5, 900);
  return { cam, position: new THREE.Vector3(), target: { position: at.clone() }, shadow: { matrix: new THREE.Matrix4(), mapSize: new THREE.Vector2(2048, 2048) } };
});
const lay = (d: THREE.Vector3): void => {
  for (const l of lights) {
    l.position.copy(at).addScaledVector(d, 400);
    l.cam.position.copy(l.position);
    l.cam.lookAt(at);
    l.cam.updateMatrixWorld(true);
    l.shadow.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1).multiply(l.cam.projectionMatrix).multiply(l.cam.matrixWorldInverse);
  }
};
const fan = new ThinFan(new THREE.Vector2(1024, 1));
fan.tell(false, [], END);
ok(fan.sun.w === 0, 'stood down, the fan says so');
for (const lean of [0, 0.2]) {
  let square = 0;
  let spin = 0;
  const was = new THREE.Vector3();
  const sunWas = new THREE.Vector3();
  const d = new THREE.Vector3();
  const N = 4000;
  for (let i = 0; i <= N; i++) {
    const a = Math.PI * (0.01 + (0.98 * i) / N);
    d.set(Math.cos(a), Math.sin(a), lean).normalize();
    lay(d);
    fan.tell(true, lights, END);
    const L = new THREE.Vector3(fan.sun.x, fan.sun.y, fan.sun.z);
    const U = new THREE.Vector3(fan.up.x, fan.up.y, fan.up.z);
    const V = new THREE.Vector3(fan.aside.x, fan.aside.y, fan.aside.z);
    square = Math.max(square, Math.abs(L.dot(U)), Math.abs(L.dot(V)), Math.abs(U.dot(V)), Math.abs(U.length() - 1), Math.abs(V.length() - 1), L.distanceTo(d));
    if (i > 1) spin = Math.max(spin, U.distanceTo(was) / L.distanceTo(sunWas));
    was.copy(U);
    sunWas.copy(L);
  }
  ok(square < 1e-5, `the fan's three ways stand square all day${lean ? '' : ', the sun going straight overhead'}`);
  ok(spin < 1.001, `and none of them turns faster than the sun${lean ? '' : ', straight overhead as well'} (${spin.toFixed(3)})`);
}
ok(Math.abs(fan.law.w / fanDepth(0, SLICES, END) - 1) < 1e-9 && Math.abs(fan.law.w * Math.exp(fan.law.z) - END) < 1e-6, 'the picture is read from the first distance kept to the last');
ok(fan.sun.w === 1 &&[fan.dots.x, fan.dots.y, fan.dots.z].every((v, i) => Math.abs(v / ([48, 215, 964][i] / 2048) - 1) < 1e-4) && fan.up.w === fan.dots.x, 'one dot of each map is told in metres');
THIN_RAYS.soft = 0.2;
fan.tell(true, lights, END);
ok(fan.law.x === 1, 'a look is never spread over less than a line, which would leave gaps between them');
THIN_RAYS.soft = 1;

// ---------------------------------------------------------------- 6. one program for maps of any size
{
  const near = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  const sent = new StorageArrayTexture(160, 90, 32);
  sent.type = THREE.HalfFloatType;
  const program = (size: number): string => {
    const maps = [0, 1, 2].map(() => {
      const t = new THREE.DepthTexture(size, size, THREE.FloatType);
      t.compareFunction = null;
      return t;
    });
    const live = (v: unknown): Any => (TSL as Any).uniform(v);
    const cell = live(near());
    return computeOf(
      fanCompute(new ThinFan(new THREE.Vector2(1024, 1)), { maps, matrices: [0, 1, 2].map(() => live(new THREE.Matrix4())), reversed: true, turn: live(new THREE.Matrix4()), tan: cell.xy, sent, cols: cell.x, rows: cell.y, slices: SLICES, smooth: cell.z, end: cell.w, keep: () => (TSL as Any).float(1) }),
      // (Three numbers a workgroup's list by the node's own count, which is not the program's.)
    ).replace(/WorkgroupArray_\d+/g, 'list');
  };
  const [low, ultra] = [1024, 4096].map(program);
  ok(low === ultra && (low.match(/textureDimensions\(/g) ?? []).length === 3, "the fan asks each of the sun's maps how large it is, so one program serves whatever Quality and \"Shadow resolution\" make of them in play");
}

// ---------------------------------------------------------------- 7. a cloud before the pixel's own thing
{
  const read = (p: string): string => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const pass = read('sky/air/thinPass.ts');
  const march = read('sky/clouds/cloudMarch.ts');
  // The haze of a pixel is the air as far as its thing where the cloud lets it through and the air as far as the cloud where it does not: so says the
  // composite's own sum. Put a difference on both airs, and what the composite then hands on must be what the pass lays, by its own line.
  const sum = compositeOf(march, false);
  const line = tslLines(pass, ['got.assign(got.mul(cloud.through)']);
  const T = tslMakers(false);
  let worst = 0;
  for (const through of [0, 0.2, 0.7, 1])
    for (const [far, before] of [[-0.3, 0.02], [0.25, 0], [-0.1, -0.1], [0, 0.2]]) {
      const composed = (all: number, near: number): number => {
        const out = [0, 0, 0];
        const solid = 2 + all;
        const cloud = 0.6 * (1 - through) + (0.5 + near) * (1 - through);
        sum({ c: [solid, solid, solid], s: [0, 0, 0, 1], w: [0, 0, 0], tc: through, cloud: [cloud, cloud, cloud], inv: 0, meanD: 5000, band: 1 }, out);
        return out[0];
      };
      const got = T.vec3(far);
      tslRun(line, { got, before: T.vec3(before), cloud: { through: T.float(through), air: T.float(1) }, float: T.float });
      worst = Math.max(worst, Math.abs(got.n[0] - (composed(far, before) - composed(0, 0))));
    }
  ok(worst < 1e-12, 'where a cloud stands before the pixel the rays are parted at it, as the clouds are laid on the haze');
  ok(march.includes("traceTapsOf(tl, td, ct.xy, st, min(dist, t1.y), t2.y, 'L')") && march.includes("traceTapsOf(tl, td, CT.xy, st, dist, T2.y, 'C')"), "the cloud is read by the composite's own taps");

  // The pass over a stand-in target: its own text, and what it tells the fans.
  const stand = { isWebGPURenderer: true, reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
  textRenderer();
  AT.makeAirTables(stand as Any, worldRecord('naboo') as Any);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(64, 36, THREE.FloatType), count: 4 });
  markMotionTarget(target);
  markSeeTarget(target);
  const rays = new ThinRaysPass(stand, target);
  const item = rays.materials()[0];
  const text = fragmentOf(item.object as THREE.Mesh);
  const bound = picturesOf(text);
  const sampled = bound.map((p) => p.samples).filter((n) => n > 0).sort().join(' ');
  const loaded = bound.map((p) => p.loads).filter((n) => n > 0).sort().join(' ');
  ok(bound.length === 7 && sampled === '1 4 4' && loaded === '1 1 4 4', `the pass reads what is said of it: ${bound.length} pictures, sampled ${sampled} times and loaded ${loaded}`);
  ok(!/_\d+Before|Before_\d/.test(text) && text.includes('thinGotBefore') && text.includes('longGotBefore'), 'the light as far as the cloud is read under names of its own');
  const guard = text.indexOf('thinS = vec4<f32>( 0.0, 0.0, 0.0, 1.0 );');
  ok(guard > 0 && guard < text.indexOf('thinAll ='), 'a see-through layer that holds no number is read as none');
  RAYS_ASKED.since = 100;
  const why = rays.reason({ space: false } as Any);
  ok(!raysAsked() && why === null, "with the effects' chain asking nothing the fans are told so, and a report read of the pass changes nothing in that");
  rays.enabled({ space: false } as Any);
  ok(raysAsked(), 'and asked for its frame, the pass says it would lay them');
  const tables = read('sky/air/airTables.ts');
  ok(/const fan = THIN_RAYS\.on && asked && /.test(tables) && /const long = LONG_RAYS\.on && asked && /.test(tables) && tables.includes('const asked = raysAsked();'), 'neither fan is worked unasked');
  ok(tables.includes('if (w.words === words) w.longStands = true;'), 'a program of the long rays that lands after its land has gone stops nobody');
}
console.log(`${checks} checks passed`);
