// Whom a sight is on (src/combat/aimAsk.ts): whoever a shot along the crosshair would meet, as far as the gun reaches, asked of a small
// world of upright bodies, walls and a hill, with the guns' own numbers.
//
//   1. on a man and beside him, near by and hundreds of metres off, where the plates' pick says something else;
//   2. what stands between, what the land hides past where anything solid answers, and its metres;
//   3. a slug, which falls: the mark on him tells how far off he is, and the sight lights only where the slug would land;
//   4. how often it is asked, who is dropped, and that the game goes by it (read out of the sources).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AIM_ASK, AimAsk, type AimWorld } from '../../../src/combat/aimAsk.ts';
import { ENGINE_UNIT, groundBoltSpeed } from '../../../src/combat/guns.ts';
import { GUN_FRAME, NEW_GUNS } from '../../../src/combat/gunRules.ts';
import { pickPlate } from '../../../src/ui/nameplate.ts';
import { HUD_SIZES } from '../../../src/ui/hudMath.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const D = Math.PI / 180;

interface Body {
  key: number;
  label: string;
  dead: boolean;
  pos: { x: number; y: number; z: number };
  halfHeight: number;
}
const man = (z: number, x = 0, y = 0): Body => ({ key: 2 + Math.round(z), label: `the man at ${z}`, dead: false, pos: { x, y, z }, halfHeight: 0.9 });
/** A world of men 0.35 m about, walls across the way (`z`, as high as `top`), and land whose solid part ends 200 m out. */
function world(men: Body[], walls: { z: number; top: number }[] = [], height: (x: number, z: number) => number = () => 0) {
  const w: AimWorld & { rays: number } = {
    rays: 0,
    meet(q) {
      w.rays++;
      for (const m of men) {
        // The nearest the line comes to his upright middle, by small steps: as good as a capsule to within a centimetre.
        const a = q.dx * q.dx + q.dz * q.dz;
        const t = ((m.pos.x - q.ox) * q.dx + (m.pos.z - q.oz) * q.dz) / a;
        const off = Math.hypot(q.ox + q.dx * t - m.pos.x, q.oz + q.dz * t - m.pos.z);
        const y = q.oy + q.dy * t;
        if (t < 0 || t > q.len || off > 0.35 || y < m.pos.y || y > m.pos.y + 1.8 || t >= q.far) continue;
        q.far = t;
        q.who = m.dead ? null : (m as never);
      }
      for (const wall of walls) {
        const t = (wall.z - q.oz) / q.dz;
        if (t < 0 || t > q.len || t >= q.far || q.oy + q.dy * t > wall.top) continue;
        q.far = t;
        q.who = null;
      }
      for (let t = 0; t < Math.min(q.len, 210); t += 0.25) {
        const x = q.ox + q.dx * t, z = q.oz + q.dz * t;
        if (Math.hypot(x, z) > 200 || t >= q.far) break;
        if (q.oy + q.dy * t > height(x, z)) continue;
        q.far = t;
        q.who = null;
        break;
      }
    },
    ground(at) {
      at.y = height(at.x, at.z);
    },
  };
  return w;
}
/** A sight at a man's eye height, looking at a place, with a gun of the new ones. */
function look(w: AimWorld, at: [number, number, number], id: keyof typeof NEW_GUNS = 'rifle'): AimAsk {
  const a = new AimAsk();
  const m = NEW_GUNS[id].profile.primary;
  const e = [0, 1.6, 0];
  const d = [at[0] - e[0], at[1] - e[1], at[2] - e[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  a.speed = m.speed > 0 ? groundBoltSpeed(m.speed, ENGINE_UNIT) : 0;
  a.reach = a.speed > 0 ? a.speed * 8 : 400;
  a.fall = m.gravity ?? 0;
  a.open = true;
  [a.ox, a.oy, a.oz] = e;
  [a.dx, a.dy, a.dz] = d.map((v) => v / len);
  a.ask(w);
  return a;
}
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;

console.log('--- 1. on him, and beside him');
{
  const him = man(25);
  const on = look(world([him]), [0, 1.2, 25]);
  ok(on.who === (him as never) && on.sure && near(on.far, 25, 0.1), 'a mark on a man 25 m off is on him, and his metres are read');
  const aside = Math.tan(2.7 * D) * 25;
  const off = look(world([him]), [aside, 1.2, 25]);
  const way = [aside, -0.4, 25].map((v, _, d) => v / Math.hypot(d[0], d[1], d[2]));
  const plates = pickPlate([him], 0, 1.6, 0, way[0], way[1], way[2], HUD_SIZES.nameplateRange, HUD_SIZES.nameplateCone, 1);
  ok(plates === him && off.who === null && !off.sure && off.far > 80, `2.7 degrees beside him, where the plates still pick him, the sight is on nobody, and the metres are the ground's behind (${off.far.toFixed(0)})`);
  for (const z of [41, 120, 203, 303, 390]) {
    const m = man(z);
    const a = look(world([m]), [0, 1.2, z]);
    assert.ok(a.who === (m as never) && a.sure && near(a.far, z, 0.2), `a man ${z} m off: ${a.who?.label}, ${a.far}`);
  }
  ok(true, 'at 41, 120, 203, 303 and 390 m as well: as far as the gun reaches, and each at his own metres');
  const far = man(450);
  ok(look(world([far]), [0, 1.2, 450], 'disruptor').who === null && look(world([far]), [0, 1.2, 450]).who === (far as never), 'one at 450 m is past a disruptor, which reaches 400, and not past a rifle');
  ok(look(world([{ ...man(25), dead: true }]), [0, 1.2, 25]).who === null, 'the dead are nobody');
}

console.log('--- 2. what stands between, and the land');
{
  const him = man(60);
  const wall = look(world([him], [{ z: 40, top: 3 }]), [0, 1.2, 60]);
  ok(wall.who === null && near(wall.far, 40, 0.1), 'a wall before him has the mark, and its own metres');
  const two = look(world([him, man(30)]), [0, 1.3, 60]);
  ok(two.who?.label === 'the man at 30', 'of two in a line the nearer one');
  // A rise of 12 m from 220 to 260 m out, where nothing solid answers any more.
  const hill = (_x: number, z: number) => (z > 220 && z < 260 ? 12 : 0);
  const behind = look(world([man(300)], [], hill), [0, 1.2, 300]);
  ok(behind.who === null && near(behind.far, 220, 1.5), `a man behind a hill past the solid ground is not seen, and the hill has its metres (${behind.far.toFixed(1)})`);
  const before = look(world([man(215)], [], hill), [0, 1.2, 215]);
  ok(before.who !== null && before.sure && near(before.far, 215, 0.2), '...and one before it is');
  const swell = (_x: number, z: number) => (z > 220 && z < 260 ? 1.9 : 0);
  ok(look(world([man(300)], [], swell), [0, 1.5, 300]).who !== null, '...and one whose feet alone a low swell hides is, the heights out there being coarse');
  const slope = look(world([], [], (_x, z) => z * 0.05), [0, 15, 300]);
  const meets = 1.6 / (0.05 - 13.4 / 300);
  ok(near(slope.far, meets, 2), `a bare slope 300 m off has its metres (${slope.far.toFixed(0)} of ${meets.toFixed(0)})`);
  ok(Number.isNaN(look(world([]), [0, 60, 100]).far), 'and the sky none');
}

console.log('--- 3. a slug falls');
{
  const g = NEW_GUNS.slug.profile.primary;
  const v = groundBoltSpeed(g.speed, ENGINE_UNIT);
  const falls = (d: number) => (g.gravity! * d * d) / (2 * v * v);
  const near50 = look(world([man(50)]), [0, 1.2, 50], 'slug');
  ok(near50.sure && near(near50.far, 50, 0.3), 'near by the mark on him is a hit');
  const m = man(203);
  const mark = look(world([m]), [0, 1.2, 203], 'slug');
  ok(mark.who === (m as never) && near(mark.far, 203, 0.2) && !mark.sure, `the mark on a man 203 m off reads him and his metres, and does not light: the slug falls ${falls(203).toFixed(1)} m and lands short of him`);
  const held = look(world([m]), [0, 1.2 + falls(203), 203], 'slug');
  ok(held.who === (m as never) && held.sure && near(held.far, 203, 1), 'with the mark for 200 m held on him it is his again, lit, and his metres stay');
  const over = look(world([m]), [0, 1.2 + falls(203) + 2.5, 203], 'slug');
  ok(over.who === null && !over.sure, 'and held too high it is on nobody');
  const w = world([]);
  look(w, [0, 60, 100], 'slug');
  ok(w.rays <= 1 + Math.ceil(AIM_ASK.curve / AIM_ASK.chord), `at the most it asks ${w.rays} straight pieces`);
}

console.log('--- 4. how often, and by whom');
{
  const a = new AimAsk();
  let asked = 0;
  GUN_FRAME.dt = 1 / 144;
  for (let i = 0; i < 1440; i++) if (a.due()) asked++;
  ok(near(asked, AIM_ASK.hz * 10, 20), `${asked} times in ten seconds at 144 frames a second, not 1440`);
  const him = man(25);
  const on = look(world([him]), [0, 1.2, 25]);
  him.dead = true;
  on.due();
  ok(on.who === null && !on.sure, 'whoever dies between two asks is let go at once');
  const again = look(world([man(25)]), [0, 1.2, 25]);
  again.rest();
  ok(again.who === null && Number.isNaN(again.far) && again.due(), 'with the gun put away it is on nobody, and is asked at once when it is taken up again');

  const src = (p: string) => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const main = src('main.ts');
  const hunter = src('combat/bountyHunter.ts');
  ok(/bolts\.meets\(physics, r, q\.len, player\.body\)/.test(hunter) && /castRay\(ray, len, true, undefined, undefined, undefined, exclude, this\.passable\)/.test(src('combat/bolts.ts')), 'it asks by the very filter a bolt flies by');
  ok(/this\.asking = onFoot && !player\.fists;/.test(hunter) && /speed \* SHOT_LIFE : SCAN_REACH/.test(hunter) && /SHOT_LIFE,\n/.test(hunter), 'as far as the shot really goes, and only with a gun in the hands');
  ok(/V\.whoAimed = gun \? met !== null && gun\.sure : this\.plates\.on;/.test(main) && /if \(on\) V\.range = on\.far;/.test(main), "the sight lights by it and the scope reads its metres; a blade goes by the plates as before");
}
console.log(`\naimAsk: ${checks} checks passed`);
