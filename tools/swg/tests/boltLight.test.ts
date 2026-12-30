// A bolt lights things in the colour it is drawn in (`src/combat/boltLight.ts`): a blue bolt a cloud blue.
//
//   1. the table: red, green and blue, ships' and hand guns', each strongest in its own channel, and a name it does
//      not hold, or none, leaves the gun's own colour;
//   2. the clouds' light of one, by the game's own rows (`cloudGlowRows.ts`);
//   3. where the player's packs are at hand, every bolt of theirs with a colour in its name is that colour, so that a
//      renamed or missed effect is seen;
//   4. everything that asks a colour asks this one (read out of the sources, which load what node cannot).
//
// Nothing of the game's files is kept here but the effects' names.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BOLT_COLOURS, boltColour } from '../../../src/combat/boltLight.ts';
import * as C from '../../../src/sky/clouds/cloudGlow.ts';
import * as R from '../../../src/sky/clouds/cloudGlowRows.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const PLAIN = 0x123456;
const NAMES = ['red', 'green', 'blue'] as const;
/** Which of red, green and blue a colour is strongest in, as light. */
const strongest = (hex: number): string => {
  const c = new THREE.Color(hex);
  return c.r > c.g && c.r > c.b ? 'red' : c.g > c.b ? 'green' : 'blue';
};

// 1.
for (const n of NAMES) {
  const ship = boltColour(`particles/fx_pt_bolt_${n}_space.json`, PLAIN);
  const hand = boltColour(`particles/fx_pt_bolt_${n}.json`, PLAIN);
  ok(ship !== PLAIN && ship === hand && strongest(ship) === n && BOLT_COLOURS.includes(ship), `1: a ${n} bolt is ${n}, a ship's and a hand gun's alike, and is warmed`);
}
ok(boltColour('particles/fx_pt_rocket_tracer.json', PLAIN) === PLAIN && boltColour('particles/fx_pt_rocket_tracer.json', 7) === 7, "1: an effect with no colour here leaves the gun's own, each time it is asked");
ok(boltColour(null, PLAIN) === PLAIN && boltColour(undefined, PLAIN) === PLAIN && boltColour('', PLAIN) === PLAIN && boltColour('constructor', PLAIN) === PLAIN, '1: and so does no effect at all, or a name that is no row of the table');

// 2. A bolt in a deck, 60 m before the eye, as `cloudGlow.test.ts` stands them.
{
  R.glowRowsNone();
  R.GLOW_BANDS.rows = Float32Array.from([1200, 2600, 0, 0]);
  R.GLOW_BANDS.n = 1;
  R.GLOW_SEE.set([0, 1290, 60, 1 / 60, 0, 1, 0, 1]);
  const lit = NAMES.map((n) => {
    R.glowRowsNone();
    const effect = `particles/fx_pt_bolt_${n}_space.json`;
    const bolt = { pos: new THREE.Vector3(0, 1295, 0), dir: new THREE.Vector3(1, 0, 0), speed: 600, age: 0.5, lead: 19, fx: {}, frame: null, color: boltColour(effect, 0xff4a2a), size: 1, projectile: { effect, reach: 19, pack: 'ships' } };
    R.glowRows([], [], [bolt as never]);
    const i = Array.from(C.CLOUD_GLOW.owner).findIndex((_, k) => C.CLOUD_GLOW.marks[k] & C.MARK_FAST) * 16;
    return i < 0 ? [0, 0, 0] : [0, 1, 2].map((k) => C.CLOUD_GLOW.light[i + 8 + k]);
  });
  ok(lit.every((c, i) => c[i] === 1 && c.every((v, k) => k === i || v < 0.3)), `2: a red, a green and a blue bolt light a cloud red, green and blue (${lit.map((c) => c.map((v) => v.toFixed(2)).join(' ')).join(' | ')})`);
}

// 3.
{
  const packs = process.env.SWG3JS_PACKS ?? 'assets-private';
  const ships = `${packs}/ships/projectiles.json`;
  const guns = `${packs}/weapons/manifest.json`;
  const effects = new Set<string>();
  if (existsSync(ships)) for (const p of JSON.parse(readFileSync(ships, 'utf8')).projectiles) effects.add(p.effect);
  if (existsSync(guns)) for (const w of JSON.parse(readFileSync(guns, 'utf8')).weapons) if (w.fx?.shot) effects.add(w.fx.shot);
  if (effects.size) {
    const wrong = [...effects].filter((e) => {
      const said = /_(red|green|blue)(_|\.)/.exec(e)?.[1];
      return said !== undefined && strongest(boltColour(e, PLAIN)) !== said;
    });
    ok(wrong.length === 0, `3: of the packs' ${effects.size} bolts every one named for a colour lights in it${wrong.length ? ` (not: ${wrong.join(', ')})` : ''}`);
  } else console.log('--   3: no converted packs here: the bolts of a real install not read');
}

// 4.
{
  const src = (p: string): string => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8');
  const bolts = src('combat/bolts.ts');
  ok(bolts.includes('const color = boltColour(projectile?.effect, plain);') && /homing, vel: [^\n]*\bcolor,/.test(bolts), '4: every bolt fired is given it, and carries it (the clouds, the wire and a turned bolt read it there)');
  ok(src('main.ts').includes('this.effects.flash(from, boltColour(projectile?.effect, pilot.boltColor), 5, 6, 0.06);'), "4: the flash at the player's ship's gun is in it");
  ok(src('space/npcBrain.ts').includes('boltColour(projectile?.effect, v.boltColor)'), "4: and at another pilot's");
  const hunter = src('combat/bountyHunter.ts');
  ok(hunter.split('this.shotColour(player, mode)').length === 3 && hunter.includes("mode.ownShot && mode.speed > 0 ? boltColour(player.equipped.right?.fx?.shot, mode.color) : mode.color"), '4: and at a hand gun, charging and firing');
}

console.log(`\n${checks} checks`);
