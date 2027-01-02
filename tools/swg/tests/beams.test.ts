// The line of a shot that lands at once (src/combat/beams.ts): made once and used again, thinning as it always did, its colours the
// bolts' own, and a few ready from the loading screen on, so that no shot makes a material that its first draw builds a program for.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BEAMS_READY, Beams } from '../../../src/combat/beams.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, by = 1e-6) => Math.abs(a - b) <= by;
const scene = new THREE.Scene();
let marked = 0;
const told: THREE.Object3D[][] = [];
const B = new Beams(scene, () => void marked++);
B.onMade = (m) => void told.push(m);
const mats = (o: THREE.Object3D) => o.children.map((c) => (c as THREE.Mesh).material as THREE.MeshBasicMaterial);
const at = new THREE.Vector3(1, 2, 3);
const to = new THREE.Vector3(1, 2, 13);

B.warmUp();
ok(B.made === BEAMS_READY && marked === BEAMS_READY && told.length === 1 && told[0].length === BEAMS_READY && scene.children.length === BEAMS_READY, `${BEAMS_READY} stand ready from the loading screen on, all told at once while they are in the scene`);
const all = new Set(told[0].flatMap(mats));
ok(all.size === BEAMS_READY * 2, 'each with two materials of its own, since each fades by itself');
B.step(1 / 60);
ok(scene.children.length === 0, 'and are gone at the next step');

B.fire(at, to, 0xff6030, 0.5, 2);
const b = scene.children[0];
const [core, glow] = mats(b);
ok(scene.children.length === 1 && B.made === BEAMS_READY && told.length === 1 && all.has(core) && all.has(glow), 'a shot takes one of those and makes nothing');
ok(near(b.scale.z, 10) && near(b.scale.x, 2) && new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion).distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-6 && b.position.equals(at), 'it runs from the muzzle to the mark, as wide as it was asked');
const c = new THREE.Color(0xff6030);
ok(core.color.equals(c.clone().lerp(new THREE.Color(0xffffff), 0.7).multiplyScalar(1.6)) && glow.color.equals(c.clone().multiplyScalar(1.3)), 'in the colours a bolt of that gun has');
B.step(0.25);
ok(near(b.scale.x, 2 * (1 - 0.25)) && near(glow.opacity, 0.45), 'it thins away and fades');
B.step(0.26);
ok(scene.children.length === 0, 'and is put by when it is gone');
for (let i = 0; i < 40; i++) {
  B.fire(at, to, i % 2 ? 0xff6030 : 0xa88bff, 0.3, 1);
  B.fire(at, to, 0x9fd4ff, 0.3, 1);
  B.step(0.16);
}
ok(B.made === BEAMS_READY && told.length === 1, 'eighty more, two at a time, make none');
for (let i = 0; i < BEAMS_READY + 3; i++) B.fire(at, to, 0xff6030, 1, 1);
ok(B.made > BEAMS_READY && told.length === 1 + B.made - BEAMS_READY, 'more at once than ever before are made, and each is told as it is made');
B.clear();
ok(scene.children.length === 0, 'a planet left takes them out of the air');
B.fire(at, at, 0xff6030, 1, 1);
ok(scene.children.length === 0, 'a shot of no length draws nothing');
const made = B.made;
B.warmUp();
ok(B.made === made && told.at(-1)!.length === BEAMS_READY, 'the next arrival tells them again and makes none');
B.dispose();
const bolts = readFileSync(new URL('../../../src/combat/bolts.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
ok(/this\.beams\.onMade = \(meshes\) => this\.onMade\?\.\(meshes\);/.test(bolts) && /this\.beams\.warmUp\(\);/.test(bolts) && !/\.clone\(\)\), new THREE\.Mesh/.test(bolts), "the bolts hand them on to whoever builds what is made (`World.gpuMadeNow`), at every arrival");
console.log(`\nbeams: ${checks} checks passed`);
