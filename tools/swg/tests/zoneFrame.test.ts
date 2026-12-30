// A space zone in true orbit as the game draws it (`src/space/zoneFrame.ts`, `zoneLight.ts`, `orbitDials.ts`, and `SwgSky.orbitSuns`),
// under node, on the star systems' own drafts (never the owner's files), stepped by the sum itself (`zoneOrbit.ts`):
//   1. the light: what is left of it on the ships is the shadow's own share by how dark the owner has it, copied out at once, and by
//      day nothing of a light is touched; the bodies' own light is whole in the shadow and goes by the zone's brightness, which no
//      ship takes; the fill is the world's shine;
//   2. the order: over a day, read at every step, of two bodies in one place the nearer is drawn later, and one passes from before its
//      world to behind it; what stands still comes after them all;
//   3. where a body is: its sphere, its disc for the eye, its record for the gas, and its depth's cap, which covers its disc whole;
//   4. the sun's picture: how much of it is uncovered;
//   5. the other bodies' shadows turned with the sky;
//   6. the looks' plans, a row a body;
//   7. SWG's own stars moved to the system's suns: one sun, two suns, and no other star left standing, on the space body viewer's page
//      as in the game;
//   8. the two dials and the console's line: the zone flown in alone, back at its own number once it is left;
//   9. the world's own text: one motion, read before the day's light; the lights dimmed after the sky writes them; nothing of the
//      ground's record read;
//  10. smoke beside a hull goes as dark as the hull, and a sun behind the world leaves the eye its stars.
//
// `sky.ts` names its neighbours without an extension, so this suite registers the off-proof's loader over today's tree.
// Run: node tools/swg/tests/zoneFrame.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const SRC = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const THREE = (await import('three')) as typeof import('three');
const { DRAFT_SYSTEMS, draftSystem } = await load('sky/system/drafts.js');
const { skyMotionFor } = await load('sky/system/skyMotion.ts');
const { HELD_AT } = await load('sky/system/skyShade.ts');
const { planetOfWorld, addedRow, brightStart, ORBIT_START } = await load('sky/system/zoneWays.js');
const { makeOrbit } = await load('sky/system/zoneOrbit.ts');
const { SPACE_DISCS } = await load('sky/night/spaceStars.ts');
const { ZoneFrame, standCap } = await load('space/zoneFrame.ts');
const D = await load('space/orbitDials.ts');
const SU = await load('space/suns.ts');
const { SwgSky } = await load('world/sky.ts');

const DEG = Math.PI / 180;
const REACH = 2600;
const STAND = 7500;
const systems: Any = Object.fromEntries((DRAFT_SYSTEMS as string[]).map((id) => [id, draftSystem(id)]));
const systemOf = (world: string): string => Object.keys(systems).find((id) => systems[id].grounds.some((g: Any) => g.world === world && !g.copy))!;

/** A zone in true orbit over a world, hung as the world hangs one: every row a plain sphere with its cap. */
const zoneOver = (world: string, orbit: Any = {}, more: Any = {}) => {
  const motion = skyMotionFor(systems, world, planetOfWorld(world), null);
  const made = makeOrbit({ system: systemOf(world), motion, record: { way: 'orbit', orbit }, ...more });
  const o = made.orbit;
  const zone = new ZoneFrame(o, REACH, STAND, 2.4);
  const cap = standCap();
  const bodies = made.rows.map((r: Any, i: number) => {
    const wide = Math.sin(o.largest[i] * DEG * 0.5) * REACH;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(wide, 8, 6));
    const body = { mesh, dir: new THREE.Vector3(), disc: i, stand: zone.moves(i) ? new THREE.Mesh(cap) : null, plain: { sun: new THREE.Vector3(), light: new THREE.Vector3() }, brightness: 1, hung: { distance: 1 }, wide };
    zone.hang(i, body);
    return body;
  });
  SPACE_DISCS.count = made.rows.length;
  // (`zoneHangOf` hands the world a record already stepped once)
  zone.step({ count: start });
  return { motion, rows: made.rows, o, zone, bodies };
};
const start = 1400.25;
const lights = (): Any => ({ main: new THREE.Color(1, 0.9, 0.8), mainScale: 1, ambient: new THREE.Color(0.2, 0.2, 0.3), ambientScale: 1, bounce: new THREE.Color(0.1, 0.1, 0.1), bounceScale: 1, fill: new THREE.Color(0.4, 0.4, 0.5), fillScale: 1 });

// ---------------------------------------------------------------- 1. the light
{
  let worst = 0;
  let kept = 0;
  let byDay = 0;
  let night = 0;
  let whole = 0;
  let shine = 0;
  let face = 1;
  let red = 0;
  for (const world of ['lok', 'yavin4', 'tatooine', 'naboo']) {
    const z = zoneOver(world, { dark: 0.7 });
    for (let k = 0; k <= 600; k++) {
      z.zone.step({ count: start + k / 600 });
      const held = Array.from(z.motion.shade.held.subarray(HELD_AT.share, HELD_AT.share + 3)) as number[];
      const left = Array.from(z.zone.light.left) as number[];
      for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(left[c] - (1 - 0.7 * (1 - held[c]))));
      // copied out: whoever asks the same sum next changes nothing of it
      z.motion.shade.held.fill(0.123, HELD_AT.share, HELD_AT.share + 3);
      kept = Math.max(kept, Math.abs(z.zone.light.left[0] - left[0]));
      const L = lights();
      z.zone.lit(L);
      const w = lights();
      if (held[0] === 1 && held[1] === 1 && held[2] === 1) {
        byDay++;
        assert.ok(L.main.equals(w.main) && L.ambient.equals(w.ambient) && L.bounce.equals(w.bounce), `${world}: by day a light is the sky's own to the bit`);
      } else if (held[1] < 0.01) night++;
      if (held[0] > held[2] + 0.02) red++;
      worst = Math.max(worst, Math.abs(L.main.g - w.main.g * left[1]), Math.abs(L.ambient.b - w.ambient.b * left[2]), Math.abs(L.bounce.r - w.bounce.r * left[0]));
      shine = Math.max(shine, Math.abs(L.fillScale - (1 - 0.7 * (1 - z.o.worldLit[0] * z.zone.light.face[0]))));
      face = Math.min(face, z.zone.light.face[0]);
      for (const b of z.bodies) whole = Math.max(whole, Math.abs(b.plain.light.y - (w.main.g * 2.4 * brightStart(world)) / Math.PI));
      assert.equal(L.mainScale, 1, "the sun's own strength is left as it is");
    }
  }
  ok(worst < 1e-12 && kept === 0, `the ships keep 1 less 0.7 of what the shadow takes, the shade's own share, over a day on four worlds (within ${worst.toExponential(1)}), and it is copied out at once`);
  ok(byDay > 800 && night > 150 && red > 0, `by day (${byDay} steps) every light is the sky's own to the bit; ${night} steps are dark, and ${red} at the edge are redder than they are blue`);
  ok(whole < 1e-12, "a body's own light is whole in the shadow, for it hangs far beyond it, and by the brightness the zone starts at");
  // how bright the bodies are is theirs alone: a plain sphere's light and the number their looks are drawn by, and nothing of a ship's
  {
    const plain = zoneOver('lok', { bright: 1 });
    const half = zoneOver('lok', { bright: 0.25 });
    const [a, b] = [plain, half].map((z) => {
      z.zone.step({ count: start });
      const L = lights();
      z.zone.lit(L);
      return { L, look: z.zone.look.bright[0], body: z.bodies[1].plain.light.x };
    });
    ok(a.look === 1 && b.look === 0.25 && Math.abs(b.body - a.body / 4) < 1e-12 && a.body > 0 && a.L.main.equals(b.L.main) && a.L.ambient.equals(b.L.ambient) && a.L.fillScale === b.L.fillScale, 'a brightness of a quarter is a quarter of the light on every body, and the ships\' light and the world\'s shine are what they were');
  }
  ok(shine < 1e-12 && face < 0.01, "and the fill is the world's own shine, by how much of its lit face the zone sees and how much of it its giant leaves in the sun");
  // with the giant before the sun the ship and the world under it go dark together
  {
    const y = zoneOver('yavin4', {});
    const way = new THREE.Vector3();
    let both = 0;
    let odd = 0;
    for (let k = 0; k < 4000; k++) {
      y.zone.step({ count: start + k / 400 });
      // (the ship dark and the sun over the world's own horizon: another body has it)
      way.fromArray(y.o.sun);
      const overWorld = Math.acos(way.dot(new THREE.Vector3().fromArray(y.o.dir))) / DEG - y.o.size[0] / 2;
      if (y.o.share[1] < 0.01 && overWorld > 20) {
        if (y.zone.light.face[0] < 0.75) both++;
        else odd++;
      }
    }
    ok(both > 50 && odd < both, `in ${both} dark moments over Yavin 4 with the sun high over it (${odd} by a small moon) its shine goes too`);
  }
  const none = zoneOver('lok', { dark: 0 });
  let touched = 0;
  for (let k = 0; k < 200; k++) {
    none.zone.step({ count: start + k / 200 });
    const L = lights();
    none.zone.lit(L);
    if (!L.main.equals(lights().main) || L.fillScale !== 1) touched++;
  }
  ok(touched === 0, 'with the dark at nought no light is touched at any hour');
  // (over Yavin 4 the shadow is whole; over Lok the world's air bends some millionths of the light into it)
  const all = zoneOver('yavin4', { dark: 1 });
  let least = 1;
  for (let k = 0; k < 400; k++) {
    all.zone.step({ count: start + k / 400 });
    least = Math.min(least, all.zone.light.left[1]);
    assert.ok(Math.abs(all.zone.light.left[1] * all.zone.light.back[1] - 1) < 1e-12);
  }
  ok(least === 1e-6 && all.zone.look.held === all.zone.light.left, "with all of it a millionth is left, which the whole sun can still be worked back from; a station's look is handed what the ships are");
}

// ---------------------------------------------------------------- 2. the order
{
  const overlap = (z: Any, a: number, b: number): boolean => {
    const d = z.o.dir;
    const c = d[3 * a] * d[3 * b] + d[3 * a + 1] * d[3 * b + 1] + d[3 * a + 2] * d[3 * b + 2];
    return Math.acos(Math.min(1, Math.max(-1, c))) < (z.o.size[a] + z.o.size[b]) * 0.5 * DEG;
  };
  let met = 0;
  let steps = 0;
  const sides = new Map<string, Set<number>>();
  for (const world of ['yavin4', 'corellia', 'endor', 'naboo', 'lok']) {
    const z = zoneOver(world);
    const orders = () => z.bodies.map((b: Any) => b.mesh.renderOrder);
    for (let k = 0; k < 3000; k++) {
      z.zone.step({ count: start + k / 100 });
      steps++;
      const o = orders();
      assert.equal(new Set(o).size, o.length, `${world}: no two bodies share an order`);
      for (let a = 0; a < z.o.n; a++) {
        for (let b = 0; b < a; b++) {
          if (!overlap(z, a, b)) continue;
          met++;
          const near = z.o.dist[a] < z.o.dist[b] ? a : b;
          assert.ok(o[near] > o[near === a ? b : a], `${world}: at step ${k} the nearer of ${z.rows[a].name} and ${z.rows[b].name} is drawn later`);
          const key = `${world}: ${z.rows[a].name}, ${z.rows[b].name}`;
          if (!sides.has(key)) sides.set(key, new Set());
          sides.get(key)!.add(near === a ? 1 : -1);
        }
      }
    }
  }
  const both = [...sides].filter(([, s]) => s.size === 2).map(([k]) => k);
  ok(met > 500 && both.length > 0, `over thirty days above five worlds, ${steps} steps, whenever two bodies stand in one place (${met} times) the nearer is drawn later; and these change sides: ${both.slice(0, 4).join('; ')}`);

  const B = SU.SPACE_BODY_ORDER;
  const z = zoneOver('yavin4', {}, { added: [addedRow('space_yavin4:mine', { name: 'Mine', yaw: 40, pitch: 20, size: 9, distance: 500 })] });
  const own = z.rows.findIndex((r: Any) => r.id === 'space_yavin4:mine');
  const swg = new THREE.Mesh();
  assert.ok(own > 0 && !z.zone.moves(own) && z.rows.every((_: Any, i: number) => i === own || z.zone.moves(i)), "a body of the owner's hangs with the system's, and it alone stands still");
  z.zone.rank([...z.bodies.map((b: Any, i: number) => ({ mesh: b.mesh, distance: z.o.dist[i] })), { mesh: swg, distance: 90000 }]);
  const most = Math.max(...z.bodies.filter((_: Any, i: number) => i !== own).map((b: Any) => b.mesh.renderOrder));
  ok(swg.renderOrder > most && z.bodies[own].mesh.renderOrder > swg.renderOrder, "a body of the owner's and one of SWG's he brought back stand before the system's sky, the farther of them first");
  const was = z.bodies[own].mesh.renderOrder;
  z.zone.step({ count: start + 11.3 });
  ok(z.bodies[own].mesh.renderOrder === was && Math.max(...z.bodies.filter((_: Any, i: number) => i !== own).map((b: Any) => b.mesh.renderOrder)) === most, 'and stay there as the sky turns');
  ok(Math.abs(Math.min(...z.bodies.map((b: Any) => b.mesh.renderOrder)) - B.first) < 1e-12, "the farthest takes the first of the zone's orders, as SWG's own zones have it");
}

// ---------------------------------------------------------------- 3. where a body is
{
  const z = zoneOver('yavin4');
  let off = 0;
  let rim = 9;
  let over = 0;
  let deep = 0;
  let widest = 0;
  const cap = standCap().getAttribute('position');
  const v = new THREE.Vector3();
  const sides = 64;
  for (let k = 0; k < 60; k++) {
    z.zone.step({ count: start + k * 0.37 });
    z.bodies.forEach((b: Any, i: number) => {
      const half = z.o.size[i] * 0.5 * DEG;
      widest = Math.max(widest, z.o.size[i]);
      const d = b.mesh.position.length();
      // the sphere as wide as it is seen, where its look's card reads it
      off = Math.max(off, Math.abs(Math.asin((b.wide * b.mesh.scale.x) / d) - half), Math.abs(d - REACH) / REACH, b.dir.distanceTo(b.mesh.position.clone().normalize()));
      off = Math.max(off, Math.abs(SPACE_DISCS.radius[i] - half), Math.abs(SPACE_DISCS.dir[3 * i + 1] - b.dir.y), Math.abs(b.hung.distance - z.o.dist[i]));
      const c = b.stand;
      c.updateMatrix();
      const at: THREE.Vector3[] = [];
      for (let p = 0; p < cap.count; p++) {
        v.fromBufferAttribute(cap, p).applyMatrix4(c.matrix);
        at.push(v.clone());
        deep = Math.max(deep, Math.abs(v.length() / STAND - 1));
      }
      // the edge's own sides: their middles are what lies nearest the way
      const edge = at.slice(-(sides + 1));
      for (let s = 0; s < sides; s++) {
        const m = edge[s].clone().add(edge[s + 1]).multiplyScalar(0.5);
        const a = m.angleTo(b.dir);
        rim = Math.min(rim, a - half);
        over = Math.max(over, a / half - 1, edge[s].angleTo(b.dir) / half - 1);
      }
    });
  }
  ok(off < 1e-6, `a body's sphere, its disc for the eye and its record for the gas stand where the sum has it, as wide as it is seen (within ${off.toExponential(1)})`);
  ok(rim > -1e-6 && over < 0.004, `its depth's cap covers its disc whole and reaches past it by ${(over * 100).toFixed(2)} hundredths at most, the widest ${widest.toFixed(0)} degrees`);
  ok(deep < 0.06, `and lies within ${(deep * 100).toFixed(1)} hundredths of ${STAND} m from the camera`);
  // the world straight under the zone, and any other way a cap can point
  const c = z.bodies[0].stand;
  const up = new THREE.Vector3();
  let turned = 0;
  for (const w of [[0, -1, 0], [0, 1, 0], [1, 0, 0], [0.3, -0.95, 0.1], [0, -0.9999999, 0.0003]]) {
    const d = new THREE.Vector3(w[0], w[1], w[2]).normalize();
    const orbit = { ...z.o, dir: Float64Array.from([...d.toArray(), ...z.o.dir.slice(3)]) };
    const other = new ZoneFrame(orbit, REACH, STAND, 2.4);
    other.hang(0, z.bodies[0]);
    other.place();
    turned = Math.max(turned, up.set(0, 1, 0).applyQuaternion(c.quaternion).distanceTo(d), Math.abs(c.quaternion.length() - 1));
  }
  ok(turned < 1e-6, 'whichever way it hangs, straight below among them');
}

// ---------------------------------------------------------------- 4. the sun's picture
{
  const z = zoneOver('lok');
  let seenWhole = 0;
  let gone = 0;
  let jump = 0;
  let was = -1;
  let after = 0;
  for (let k = 0; k <= 40000; k++) {
    z.zone.step({ count: start + k / 40000 });
    const s = z.zone.sky.seen[0];
    if (s === 1) seenWhole++;
    if (s === 0) gone++;
    if (was >= 0) jump = Math.max(jump, Math.abs(s - was));
    was = s;
    // the picture gone, the light on a hull goes with it but for what the world's air bends round
    if (s === 0 && z.zone.light.sun > 0.5) after++;
  }
  ok(seenWhole > 20000 && gone > 1500 && jump < 0.06 && after === 0, `Lok's sun is whole ${((seenWhole / 40000) * 100).toFixed(0)} hundredths of the day and behind the world ${((gone / 40000) * 100).toFixed(0)}, and goes little by little (most in two seconds: ${jump.toFixed(3)}); never hidden while a hull is still in more than half its light`);
}

// ---------------------------------------------------------------- 5. the shadows on the bodies
{
  let n = 0;
  let below = 0;
  let worst = 0;
  for (const world of ['yavin4', 'lok', 'corellia']) {
    const z = zoneOver(world, { lean: 25, facing: 40, east: 30 });
    for (let k = 0; k < 40; k++) {
      z.zone.step({ count: start + k * 0.61 });
      z.zone.look.shade?.items.forEach((to: Any, i: number) => {
        if (!to) return;
        // (the world it hangs over takes them too, under the ground's own sun)
        const j = z.o.item[i];
        const from = j >= 0 ? z.motion.shade.items[j] : z.motion.shade.world;
        const L0 = j >= 0 ? z.motion.light.subarray(3 * j, 3 * j + 3) : [z.motion.sun.x, z.motion.sun.y, z.motion.sun.z];
        assert.equal(to.n, from.n);
        if (j < 0) below += from.n;
        for (let c = 0; c < from.n; c++) {
          const a = from.c.subarray(12 * c, 12 * c + 12);
          const b = to.c.subarray(12 * c, 12 * c + 12);
          // against its own light, which the sum turned: the same angle on both sides, and every other number as it was
          const L1 = z.o.light.subarray(3 * i, 3 * i + 3);
          worst = Math.max(worst, Math.abs(a[0] * L0[0] + a[1] * L0[1] + a[2] * L0[2] - (b[0] * L1[0] + b[1] * L1[1] + b[2] * L1[2])) / Math.max(1, Math.hypot(a[0], a[1], a[2])));
          for (let v = 3; v < 12; v++) assert.equal(b[v], a[v]);
          n++;
        }
      });
    }
  }
  ok(n > 0 && below > 0 && worst < 1e-9, `${n} shadows of one body on another, ${below} of them on the world itself, turned with the sky: each stands to its light as it does over the ground (within ${worst.toExponential(1)})`);
}

// ---------------------------------------------------------------- 6. the looks' plans
{
  const z = zoneOver('naboo');
  const other = new THREE.Mesh();
  const plans = [...z.bodies.map((b: Any) => ({ mesh: b.mesh, item: -1, halfRad: 0.001, id: 'x' })), { mesh: other, item: -1, halfRad: 0.02, id: 'y' }];
  const to = z.zone.plans(plans);
  ok(to.slice(0, -1).every((p: Any, i: number) => p.item === i && Math.abs(p.halfRad - (z.o.largest[i] * DEG) / 2) < 1e-12) && to.at(-1) === plans.at(-1) && plans[0].item === -1, "each body's look is drawn by its own row and framed as at the widest it is seen; a look that is not the system's keeps its plan");
}

// ---------------------------------------------------------------- 7. SWG's stars at the system's suns
{
  type Star = { shader: string; size: number; yaw: number; pitch: number; roll: number };
  const disc = (yaw: number, roll = 30): Star => ({ shader: 'shader/cels_star_sun.sht', size: 0.2, yaw, pitch: 10, roll });
  const glow = (yaw: number, size = 0.8): Star => ({ shader: 'shader/starglow_sun.sht', size, yaw, pitch: 10, roll: 0 });
  const sky = (stars: Star[]): Any => {
    const s: Any = Object.create(SwgSky.prototype);
    const group = new THREE.Group();
    const starQuads = stars.map((c) => {
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
      quad.renderOrder = -5;
      group.add(quad);
      return { data: { ...c, image: {} }, quad };
    });
    const skybox = new THREE.Group();
    const field = new THREE.Points();
    Object.assign(s, { data: { planet: 'space_test', space: { lights: [{ diffuse: [1, 1, 1], yaw: 0, pitch: 0 }], celestials: [] } }, group, starQuads, flareBodies: [], orbitStars: [], orbit: null, sunRule: 'glow', spaceLightDir: new THREE.Vector3(), spaceDiscs: [], skybox, stars: field });
    s.applySunPick();
    return s;
  };
  const one = zoneOver('lok');
  const s1 = sky([disc(0), glow(0), glow(90, 0.7)]);
  const made1 = s1.orbitSuns(one.zone.sky);
  const at = (q: THREE.Object3D): THREE.Vector3 => q.position.clone().normalize();
  const sun = (z: Any, k: number): THREE.Vector3 => new THREE.Vector3().fromArray(z.o.sun, 3 * k);
  ok(made1.length === 0 && s1.starQuads[0].quad.visible && s1.starQuads[1].quad.visible && !s1.starQuads[2].quad.visible, 'one sun: its own pictures are moved, nothing is made, and another star of the sky is put out');
  for (const c of [0.1, 0.4]) {
    one.zone.step({ count: start + c });
    s1.placeOrbit(one.zone.sky);
    assert.ok(at(s1.starQuads[0].quad).distanceTo(sun(one, 0)) < 1e-6 && Math.abs(s1.starQuads[0].quad.quaternion.length() - 1) < 1e-9);
  }
  ok(s1.flareBodies.length === 1 && s1.flareBodies[0].sun === 0 && one.zone.sky.sunRadius[0] === s1.flareBodies[0].discRadius, 'and follow the sun, the flare with them, by the very width that says when it is covered');
  const m = s1.skybox.matrix.elements;
  ok(Math.abs(m[0] - one.zone.sky.stars[0]) < 1e-15 && !s1.skybox.matrixAutoUpdate && Math.abs(new THREE.Matrix4().copy(s1.skybox.matrix).determinant() - 1) < 1e-9, "the zone's painted box and its stars turn with the galaxy, a turn and nothing else");
  const two = zoneOver('tatooine');
  ok(two.o.suns === 2, 'Tatooine has two suns');
  const s2 = sky([disc(0), glow(0)]);
  const made2 = s2.orbitSuns(two.zone.sky);
  ok(made2.length === 2 && made2.every((q: Any, i: number) => q.geometry === s2.starQuads[i].quad.geometry && q.material !== s2.starQuads[i].quad.material && q.material.map === s2.starQuads[i].quad.material.map && q.material.userData.unlit && q.material.swgSkyBehind && at(q).distanceTo(sun(two, 1)) < 1e-6), "two suns over a zone with one: the second is a copy of the first's pictures, its strength its own, and handed to the world to build");
  // a sunset: the picture's strength by its colour is the light on the ships, and the flare is out when the light is
  const out = [{ dir: new THREE.Vector3(), color: new THREE.Color() }] as Any[];
  s1.group.visible = true;
  s1.lighting = { main: new THREE.Color(1, 1, 1) };
  let red = 1;
  let dark = 0;
  for (let k = 0; k < 4000; k++) {
    one.zone.step({ count: start + k / 4000 });
    s1.placeOrbit(one.zone.sky);
    const q = s1.starQuads[0].quad.material;
    s1.flareLights(out);
    for (const [c, v] of [q.color.r, q.color.g, q.color.b].entries()) assert.ok(one.o.share[c] === 0 || Math.abs(v * q.opacity - one.o.share[c]) < 1e-12, 'the picture is not the light that comes');
    if (one.o.share[0] < 1e-3) {
      dark++;
      assert.ok(out[0].alpha < 1e-3, `the flare burns at ${out[0].alpha} in the dark`);
    } else if (one.o.share[0] > 0.1) red = Math.min(red, out[0].color.g / out[0].color.r / (s1.flareBodies[0].color.g / s1.flareBodies[0].color.r));
  }
  ok(dark > 100 && red < 0.5, `the sun's picture and its flare dim, redden (to ${red.toFixed(2)} of the green) and go out with the light on the ships`);
  const s3 = sky([disc(0), glow(0), disc(3), glow(3, 0.7)]);
  const made3 = s3.orbitSuns(two.zone.sky);
  ok(!!s3.sunPick.companion && made3.length === 0 && at(s3.starQuads[2].quad).distanceTo(sun(two, 1)) < 1e-6 && s3.flareBodies.length === 2 && s3.flareBodies[1].sun === 1, "and over a zone whose star has a companion the second sun has the companion's own");
  ok(s2.setSunRule('disc') === s2.sunPick && s2.sunRule === 'glow', 'no rule chooses the sun of a zone in true orbit');

  // the space body viewer's page shows the same pictures at the same suns, and turns its stars by the same frame
  const { PlaceView } = await load('sky/look/placeview.js');
  const page = (s: Any): Any => {
    const groups = s.sunPick.groups;
    const sun = s.sunPick.sun;
    const mate = SU.companionOf(groups, sun);
    const p: Any = Object.assign(Object.create(PlaceView.prototype), { starQuads: [], sunPair: { sun, mate }, S: { stars: new THREE.Object3D() } });
    for (const g of groups) p.starQuads.push({ g, isSun: g === sun, copy: false });
    if (!mate) p.starQuads.push({ g: sun, isSun: false, copy: true });
    return p;
  };
  const endor = sky([glow(0), disc(3), glow(3, 0.5)]);
  endor.orbitSuns(one.zone.sky);
  for (const [name, s, z, made] of [['a star alone', s1, one, 0], ['two suns over a star alone', s2, two, 2], ['two suns over a pair', s3, two, 0], ['a sun with no disc of its own', endor, one, 0]] as [string, Any, Any, number][]) {
    const p = page(s);
    const shown = p.starQuads.filter((q: Any) => p.sunOf(q, z.o.suns) >= 0);
    // each picture the page shows by its star and its sun, against each the game places
    const mine = shown.flatMap((q: Any) => [q.g.discSize > 0 ? 1 : 0, q.g.glowSize > 0 ? 1 : 0].map((n) => n * (1 + p.sunOf(q, z.o.suns)))).filter((n: number) => n > 0).sort();
    const game = s.orbitStars.map((q: Any) => 1 + q.at / 3).sort();
    assert.deepEqual(mine, game, name);
    assert.equal(p.starQuads.some((q: Any) => q.copy && p.sunOf(q, z.o.suns) === 1), made > 0, name);
  }
  ok(true, 'the page shows as many pictures at each sun as the game does, for a star alone, a pair, two suns and a sun with no disc of its own');
  const p = page(s2);
  const f = p.orbitFrame(two.o);
  const stars = p.S.stars;
  const way = new THREE.Vector3(0.3, 0.8, -0.5).normalize();
  const F = f.sky.stars;
  const by = new THREE.Vector3(F[0] * way.x + F[3] * way.y + F[6] * way.z, F[1] * way.x + F[4] * way.y + F[7] * way.z, F[2] * way.x + F[5] * way.y + F[8] * way.z);
  ok(way.clone().applyQuaternion(stars.quaternion).distanceTo(by) < 1e-6 && Math.abs(F[0] - two.zone.sky.stars[0]) < 1e-15, "and its stars stand where the game's do");
  p.orbitFrame(null);
  ok(stars.quaternion.w === 1 && p._orbit === null, 'and as they were for every other view');
}

// ---------------------------------------------------------------- 8. the two dials
{
  const z = zoneOver('lok', { dark: 0.4, bright: 0.6 });
  const group = D.orbitDialGroup();
  for (const [key, label, kept, moved] of [['dark', 'In orbit: how dark', 0.4, 0.9], ['bright', 'In orbit: how bright', 0.6, 1.25]] as ['dark' | 'bright', string, number, number][]) {
    const dial = group.dials.find((d: Any) => d.key === `orbit.${key}`);
    ok(dial.label === label && dial.idle() !== null && D.tuneOrbit({ [key]: 0.2 }).length === 1 && dial.get() === ORBIT_START[key], `with no zone in true orbit the dial "${label}" says so and moves nothing`);
    D.flyInOrbit('space_lok', z.o);
    ok(dial.idle() === null && dial.start() === kept && dial.get() === kept, "in one it starts at the zone's own number");
    dial.set(moved);
    ok(z.o[key] === moved && dial.start() === kept && dial.get() === moved, 'and moves that zone alone, its reset still the number that is kept');
    D.flyInOrbit('', null);
    ok(dial.idle() !== null, 'left, it is nobody\'s');
  }
  D.flyInOrbit('space_lok', z.o);
  z.zone.step({ count: start + 0.02 });
  const said = D.orbitConsole(true) as Any;
  ok(said.dark === 0.9 && said.bright === 1.25 && z.zone.look.bright[0] === 1.25 && /How bright 1\.25 and How dark 0\.9, then Save to game/.test(said.keep) && said.bodies.length === z.o.n, 'the console says where both are kept');
  ok(D.tuneOrbit({ dark: 7 })[0] === 'orbit.dark: held to 1' && z.o.dark === 1 && D.tuneOrbit({ bright: -1 })[0] === 'orbit.bright: held to 0' && z.o.bright === 0 && /no such dial/.test(D.tuneOrbit({ light: 1 })[0]) && /not a number/.test(D.tuneOrbit({ dark: 'x' })[0]), 'a number out of range is held, and anything else is refused in words');
  D.flyInOrbit('', null);
}

// ---------------------------------------------------------------- 9. the world's own text
{
  const w = readFileSync(join(SRC, 'world', 'world.ts'), 'utf8').replace(/\r\n/g, '\n');
  const once = (s: string): number => {
    assert.equal(w.split(s).length, 2, `world.ts has it once: ${s}`);
    return w.indexOf(s);
  };
  const step = once('if (this.zoneSky !== null) this.stepOrbit(this.zoneSky);');
  ok(w.slice(step).split('\n')[1].trim() === 'this.day.update(dt, fastTime);', 'the zone is stepped just before the day reads its light');
  const lit = once('if (this.zoneSky !== null) this.zoneSky.lit(L);');
  ok(w.slice(0, lit).trimEnd().split('\n').slice(-2)[0].trim() === 'const L = this.swgSky.update(this.day, camPos, dt);' && w.slice(lit).split('\n')[1].trim() === 'this.applySwgLighting(L, playerPos);', "the lights are dimmed once, between the sky's writing them and the world's reading them");
  const drop = w.slice(w.indexOf('private dropSpaceRims('), w.indexOf('private dropSpaceRims(') + 200);
  ok(drop.includes('this.dropOrbit();'), 'a zone left lets go of its light, its day and its stars');
  const code = (f: string): string => readFileSync(join(SRC, f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const f of ['space/zoneFrame.ts', 'space/zoneLight.ts', 'space/orbitDials.ts', 'sky/system/zoneOrbit.ts']) assert.ok(!/SKY_MOTION/.test(code(f)), `${f} reads the ground's record`);
  ok(w.includes('set.frame(this.zoneSky !== null ? this.zoneSky.look : null);'), "the bodies of a zone are drawn by the zone's own motion, and nothing of a zone reads the ground's");
  ok(/i\.left = this\.zoneSky !== null \? this\.zoneSky\.light\.left : null;/.test(w) && /if \(this\.zoneSky !== null\) I\.left = this\.zoneSky\.light\.sun;\n\s+else I\.left = 1;/.test(w), 'the light on what is drawn see-through and the sun the eye meters by are the zone\'s, and as ever elsewhere');
}

// ---------------------------------------------------------------- 10. smoke beside a hull, and the eye
{
  const { SEE_THROUGH, SEE_THROUGH_IN, seeThroughFrame } = await load('world/seeThrough.ts');
  SEE_THROUGH_IN.none = true;
  SEE_THROUGH_IN.left = null;
  seeThroughFrame();
  ok(!SEE_THROUGH.on && SEE_THROUGH.alpha[1] === 1 && SEE_THROUGH.weather[0] === 1, 'in a zone as SWG has it smoke is drawn as painted');
  const z = zoneOver('yavin4', { dark: 0.6 });
  SEE_THROUGH_IN.left = z.zone.light.left;
  let least = 1;
  for (let k = 0; k < 300; k++) {
    z.zone.step({ count: start + k / 300 });
    seeThroughFrame();
    assert.ok(SEE_THROUGH.on && SEE_THROUGH.eye === 1 && [0, 1, 2].every((c) => SEE_THROUGH.alpha[c] === z.zone.light.left[c] && SEE_THROUGH.weather[c] === z.zone.light.left[c]));
    least = Math.min(least, SEE_THROUGH.alpha[1]);
  }
  ok(Math.abs(least - 0.4) < 1e-6, 'in true orbit it goes as dark as the hull beside it, by the owner\'s number');
  SEE_THROUGH_IN.left = null;
  const S = await load('sky/night/spaceStars.ts');
  const I = S.SPACE_STARS_IN;
  const eye = (left: number): number => {
    I.left = left;
    Object.assign(I, { fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, tanX: 1, tanY: 0.6, sx: 0, sy: 0, sz: -1, dt: 100 });
    S.SPACE_STARS.ours = 1;
    S.SPACE_STARS.dazzle = 1;
    S.SPACE_DISCS.count = 0;
    for (let k = 0; k < 40; k++) S.spaceStarsRun();
    return S.SPACE_STARS_OUT.limit;
  };
  const day = eye(1);
  const night = eye(0);
  ok(night > day, `the sun in the view behind the world leaves the eye its stars (to magnitude ${night.toFixed(1)}, against ${day.toFixed(1)} with the sun out)`);
}

console.log(`\nzoneFrame: ${checks} checks passed`);
