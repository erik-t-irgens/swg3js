// The new gun rules (src/combat/gunRules.ts), on their own: which gun each name off the rack is, how each fires over time at any
// frame rate, its heat and its cooling, its stray, what distance and a head do to a shot, the view's kick, and the console's dials.
// What holds the patch to its word is here as well: with the switch off no gun is anything but the game's own. Nothing is game
// data: names as the templates spell them, round numbers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUNS, groundBoltSpeed, ENGINE_UNIT } from '../../../src/combat/guns.ts';
import { GUN_FRAME, GUN_RULES, GunHand, GunKick, NEW_GUNS, headWorth, isHead, newGunFor, npcGun, readGunRules, tuneGunRules, worth, type NewGun } from '../../../src/combat/gunRules.ts';
/** Whatever goes by the frame, so many seconds on. */
const go = (o: { step(): void }, dt: number): void => {
  GUN_FRAME.dt = dt;
  o.step();
};
import { shareShots } from '../../../src/combat/gunShots.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
type Cls = 'pistol' | 'carbine' | 'rifle' | 'heavy';
const def = (id: string) => ({ id, fx: null }) as never;

/** The trigger held (or clicked every `click` seconds) for `secs`: when each shot left, and by which trigger. */
function shoot(g: NewGun, secs: number, o: { fps?: number; click?: number; alt?: boolean; hold?: number; hand?: GunHand; heat?: boolean } = {}): { at: number[]; by: string[]; hand: GunHand } {
  const fps = o.fps ?? 60, dt = 1 / fps, hand = o.hand ?? new GunHand(g, () => 0.5);
  const refire = { primary: g.profile.primary.fireTime, alt: g.profile.alt?.fireTime ?? 1 };
  const at: number[] = [], by: string[] = [];
  for (let k = 0; k < secs * fps; k++) {
    const t = k * dt;
    const down = o.hold !== undefined ? t < o.hold : o.click ? t % o.click < o.click / 2 : true;
    go(hand, dt);
    for (let i = 0; i < 8; i++) {
      const w = hand.pull(i > 0, down && !o.alt, down && !!o.alt, refire);
      if (!w) break;
      at.push(t);
      by.push(w);
      if (o.heat !== false) hand.fired(w === 'primary' ? g.primary : g.alt!);
    }
  }
  return { at, by, hand };
}

console.log('--- the switch');
ok(!GUN_RULES.on, "a session starts with the game's own rules");
ok(npcGun(GUNS.bryar, 'pistol_dl44') === GUNS.bryar, "and then a fighter's gun is the game's own table's, the very object");
readGunRules(() => {
  throw new Error('private window');
});
readGunRules(() => '1');
ok(!GUN_RULES.on, 'a store that refuses, or says anything else, leaves it off');
readGunRules(() => 'new');
ok(GUN_RULES.on, "the hatch at load with 'new' puts it on");

console.log('--- which gun is which');
const WHICH: [string, Cls, string | null][] = [
  ['pistol_cdef', 'pistol', 'light'], ['pistol_scout_blaster', 'pistol', 'light'], ['pistol_dl44', 'pistol', 'heavy'], ['pistol_dl44_metal', 'pistol', 'heavy'], ['pistol_republic_blaster', 'pistol', 'heavy'],
  ['pistol_launcher', 'pistol', 'launcher'], ['pistol_fwg5', 'pistol', 'scatter'], ['pistol_scatter', 'pistol', 'scatter'], ['rifle_spraystick', 'rifle', 'scatter'],
  ['carbine_e11', 'carbine', 'carbine'], ['carbine_dh17', 'carbine', 'carbine'], ['carbine_laser', 'carbine', 'carbine'], ['carbine_ee3', 'carbine', 'burst'], ['carbine_nym_slugthrower', 'carbine', 'slugCarbine'], ['carbine_dxr6', 'carbine', 'disruptor'], ['pistol_striker_noob', 'pistol', 'slugPistol'], ['pistol_dx2', 'pistol', 'shortDisruptor'], ['som_disruptor_pistol_generic', 'pistol', 'shortDisruptor'],
  ['ep3_loot_retribution', 'carbine', 'carbine'], ['ep3_loot_retaliation', 'rifle', 'rifle'], ['rifle_eweb', 'rifle', 'repeater'], ['heavy_mandalorian', 'heavy', 'repeater'], ['heavy_rebel', 'heavy', 'scatter'], ['som_rifle_dp23_generic', 'rifle', 'slug'],
  ['carbine_avatar_trando', 'carbine', 'shortDisruptor'], ['carbine_avatar_trando_e5', 'carbine', 'carbine'], ['rifle_avatar_laser_trando', 'rifle', 'rifle'], ['pistol_avatar_trando_special', 'pistol', 'heavy'], ['pistol_ion_stunner', 'pistol', 'ion'],
  ['rifle_e11', 'rifle', 'rifle'], ['rifle_dlt20a', 'rifle', 'rifle'], ['rifle_laser', 'rifle', 'rifle'], ['rifle_t21', 'rifle', 'repeater'], ['rifle_tusken', 'rifle', 'slug'], ['rifle_jawa_ion', 'rifle', 'ion'],
  ['heavy_rocket_launcher', 'heavy', 'launcher'], ['pistol_tangle', 'pistol', null], ['rifle_bowcaster', 'rifle', null], ['rifle_ewok_crossbow', 'rifle', null], ['rifle_flame_thrower', 'rifle', null], ['rifle_lightning', 'rifle', null], ['heavy_acid_beam', 'heavy', null], ['heavy_particle_beam', 'heavy', null],
];
for (const [id, cls, want] of WHICH) assert.equal(newGunFor(def(id), cls)?.id ?? null, want, id);
ok(true, `${WHICH.length} names off the rack are the guns they should be, and the flame, the acid, the bows, the lightning and the net keep the game's rules`);
{
  const shot = (id: string, fam: string, index: number) => ({ id, fx: { id: fam, index } as never });
  const rack = [shot('carbine_e11_static', 'bolt', 1), shot('carbine_e11', 'bolt', 9), shot('pistol_striker_noob', 'bolt', 6), shot('pistol_striker', 'projectile_pistol', 1), shot('carbine_dc15', 'bolt', 1), shot('rifle_dc15', 'bolt', 2), shot('carbine_pvp', 'bolt', 1), shot('rifle_e11_generic', 'bolt', 9), shot('rifle_e11', 'bolt', 9)];
  const took = shareShots(rack);
  const said = rack.map((w) => `${(w.fx as { id: string }).id}:${(w.fx as { index: number }).index}`).join(' ');
  ok(took === 3 && said === 'bolt:9 bolt:9 projectile_pistol:1 projectile_pistol:1 bolt:2 bolt:2 bolt:1 bolt:9 bolt:9' && shareShots(rack) === 0, 'a copy fires what the gun it copies fires, once and for all, and a gun of its own keeps its own');
}
ok(newGunFor(null, 'pistol')?.id === 'light' && newGunFor(null, 'rifle')?.id === 'rifle', 'the placeholder blaster is its class');
ok(Object.values(NEW_GUNS).every((g) => Object.hasOwn(GUNS, g.profile.type)), 'every new gun names a kind of the table, for its sounds, its marks and the progress');
{
  const npc = npcGun(GUNS.blaster, 'rifle_tusken');
  ok(npc.primary.damage === GUN_RULES.npcMost && NEW_GUNS.slug.profile.primary.damage === 105, "a Tusken's slug rifle in a fighter's hands is held to what a hit of theirs may cost, and the player's is not");
  tuneGunRules({ npcs: false });
  ok(npcGun(GUNS.blaster, 'rifle_tusken') === GUNS.blaster, "...and with `npcs` off theirs are the game's own again");
  tuneGunRules({ npcs: true });
}
ok(near(groundBoltSpeed(NEW_GUNS.heavy.profile.primary.speed, ENGINE_UNIT), 165, 0.01), 'a bolt leaves at the metres a second it is given');

console.log('--- firing');
for (const [id, secs] of [['carbine', 3], ['light', 2]] as const) {
  const g = NEW_GUNS[id];
  const n = [20, 60, 144].map((fps) => shoot(g, secs, { fps, heat: false }).at.length);
  ok(Math.max(...n) - Math.min(...n) <= 1, `the ${g.name.toLowerCase()} held down fires as many at 20, 60 and 144 frames a second (${n.join(', ')} in ${secs} s)`);
}
{
  const n = shoot(NEW_GUNS.carbine, 3, { heat: false }).at.length;
  ok(near(n, 24, 1), `the carbine's rate is the one it is given (${n} in 3 s at 8 a second)`);
  const held = shoot(NEW_GUNS.light, 3, { heat: false }).at.length, quick = shoot(NEW_GUNS.light, 3, { heat: false, click: 0.1 }).at.length;
  ok(quick > held * 1.3 && near(quick / 3, 6.5, 0.6), `the light pistol goes as fast as it is clicked (${(quick / 3).toFixed(1)} a second), and slower held (${(held / 3).toFixed(1)})`);
}
{
  const { at } = shoot(NEW_GUNS.burst, 0.5, { hold: 0.05 });
  ok(at.length === 3 && near(at[2] - at[0], 0.14, 0.02), `one pull of the burst carbine is three bolts in ${(at[2] - at[0]).toFixed(2)} s, held or not`);
}
{
  const { at } = shoot(NEW_GUNS.repeater, 2.6);
  const first = at[1] - at[0], last = at[at.length - 1] - at[at.length - 2];
  ok(first > 0.2 && last < 0.11, `the repeater works up: ${first.toFixed(2)} s between its first shots, ${last.toFixed(2)} by two and a half`);
}
{
  const g = NEW_GUNS.disruptor, h = new GunHand(g, () => 0.5);
  let got = -1;
  const refire = { primary: 1, alt: 1 };
  for (let k = 0; k < 120; k++) {
    go(h, 1 / 60);
    const w = h.pull(false, k < 40, false, refire);
    if (w) {
      got = h.charge;
      assert.equal(k, 40);
    }
  }
  ok(near(got, 40 / 60 / 1.1, 0.03), `the disruptor fires as it is let go, charged by how long it was held (${Math.round(got * 100)} of a hundred after two thirds of a second)`);
}
{
  const { by } = shoot(NEW_GUNS.heavy, 1, { alt: true, heat: false });
  ok(by.every((w) => w === 'alt') && by.length >= 7, `the second trigger fans the heavy pistol (${by.length} in a second)`);
  ok(shoot(NEW_GUNS.rifle, 1, { alt: true }).at.length === 0, 'a gun with no second trigger does nothing by it');
}

console.log('--- heat and rounds');
{
  const { at, hand } = shoot(NEW_GUNS.heavy, 5.5, { click: 0.38 });
  const gap = Math.max(...at.slice(1).map((t, i) => t - at[i]));
  ok(at.findIndex((t, i) => i > 0 && t - at[i - 1] > 1) === 8 && near(gap, 1.5 * 1.25, 0.5), `eight shots of the heavy pistol overheat it, and it is ${gap.toFixed(1)} s before the ninth`);
  hand.putAway();
  for (let k = 0; k < 400; k++) go(hand, 1 / 60);
  ok(hand.heat === 0, '...and put away it goes on cooling');
}
{
  const h = new GunHand(NEW_GUNS.heavy, () => 0.5);
  for (let i = 0; i < 4; i++) h.fired(NEW_GUNS.heavy.primary);
  ok(near(h.heat, 0.5, 1e-9) && !h.coolNow() && h.ventT === 0, 'the key cools it by hand');
  const of = (NEW_GUNS.heavy.vent * (0.55 + 0.45 * 0.5));
  go(h, of * ((h.from + h.to) / 2));
  ok(h.coolNow() && h.heat === 0 && h.ventT < 0, '...and again at the right moment has it cold at once');
  for (let i = 0; i < 4; i++) h.fired(NEW_GUNS.heavy.primary);
  h.coolNow();
  go(h, of * 0.1);
  const miss = h.coolNow();
  go(h, of * 0.9 + 0.01);
  ok(!miss && h.ventT >= 0, '...but too soon costs half a second more');
  const before = h.ventT;
  ok(!h.coolNow() && h.ventT === before, '...and there is the one try');
}
{
  const { at, hand } = shoot(NEW_GUNS.slug, 12);
  ok(at.filter((t) => t < at[5] - 0.01).length === 5 && at[5] - at[4] >= 2.4, `the slug rifle is five shots, and ${(at[5] - at[4]).toFixed(1)} s to load`);
  hand.rounds = 3;
  hand.load = 0;
  hand.coolNow();
  for (let k = 0; k < 150; k++) go(hand, 1 / 60);
  ok(hand.rounds === 5, '...or loaded by the key before it is empty');
}

console.log('--- where it goes and what it does');
{
  const g = NEW_GUNS.carbine, m = g.profile.primary, h = new GunHand(g, () => 0.5);
  const hip = h.stray(g.primary, m.spread, m.aimSpread, 1);
  h.aim = 1;
  const aimed = h.stray(g.primary, m.spread, m.aimSpread, 1);
  h.still = 0;
  const walking = h.stray(g.primary, m.spread, m.aimSpread, 1);
  h.still = 1;
  for (let i = 0; i < 6; i++) h.fired(g.primary);
  const sprayed = h.stray(g.primary, m.spread, m.aimSpread, 1);
  for (let k = 0; k < 90; k++) go(h, 1 / 60);
  ok(hip === 0.9 && near(aimed, 0.3, 1e-9) && walking > aimed * 1.6 && sprayed > 1 && near(h.stray(g.primary, m.spread, m.aimSpread, 1), aimed, 1e-6), `a carbine strays ${hip} degrees from the hip, ${aimed.toFixed(1)} aimed, ${sprayed.toFixed(1)} after six quick shots, and is steady again in a second and a half`);
  ok(h.stray(g.primary, m.spread, m.aimSpread, 0.5) === aimed * 0.5, 'a knee halves it, as it always has');
}
{
  const f = NEW_GUNS.scatter.primary;
  ok(worth(f, 5) === 1 && near(worth(f, 24), 0.15, 1e-9) && near(worth(f, 100), 0.15, 1e-9) && worth(f, 16) < 0.6, 'a scatter gun does all of it at 5 m and a seventh past 24');
  tuneGunRules({ fade: 0 });
  ok(worth(f, 100) === 1, '...and with the fade dialled off all of it anywhere');
  tuneGunRules({ fade: 1 });
  ok(isHead(1.62, 0, 0.9) && !isHead(1.3, 0, 0.9) && isHead(11.62, 10, 0.9), 'a head is the top of a body, wherever it stands');
  ok(headWorth(NEW_GUNS.rifle.primary) === 2 && headWorth(NEW_GUNS.ion.primary) === 1, 'a head is worth twice, and nothing more to an ion bolt');
}
{
  const ends = [20, 60, 144].map((fps) => {
    const k = new GunKick();
    let most = 0, sum = 0;
    k.add(3.2, 0.5);
    for (let i = 0; i < fps; i++) {
      go(k, 1 / fps);
      sum += k.lift;
      most = Math.max(most, sum);
    }
    return [(most * 180) / Math.PI, (sum * 180) / Math.PI];
  });
  ok(ends.every((e) => near(e[0], ends[1][0], 0.35) && e[1] > 0.1 && e[1] < 0.9), `a heavy pistol kicks the view up ${ends[1][0].toFixed(1)} degrees and leaves it ${ends[1][1].toFixed(1)} higher, at any frame rate`);
}

console.log('--- the dials');
{
  const words = tuneGunRules({ tune: { heavy: { damage: 60, rate: 3, rounds: 0, heat: 0.1, alt: { damage: 20 } }, nosuch: {}, rifle: { alt: { rate: 2 }, colour: 3 } } });
  const g = NEW_GUNS.heavy;
  ok(g.profile.primary.damage === 60 && near(g.profile.primary.fireTime, 1 / 3, 1e-9) && g.primary.heat === 0.1 && g.profile.alt!.damage === 20, 'a gun is moved by its own numbers, each trigger apart');
  ok(words.length === 3, `and what there is none of is said (${words.join('; ').slice(0, 120)}...)`);
  ok(GUN_RULES.gen > 0, 'a kept copy of a gun is told to be made again');
}

console.log('--- where it is wired');
{
  const src = (p: string) => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8');
  const hunter = src('combat/bountyHunter.ts');
  ok(/if \(!GUN_RULES\.on\) return null;/.test(hunter) && /if \(this\.fresh\) this\.shootNew\(/.test(hunter), "the gunner asks the switch first, and with it off goes the game's own way");
  ok(/if \(this\.aimZoom <= 1\) return 14 \* this\.aimBlend;/.test(src('core/camera.ts')), 'and the view narrows by the fourteen degrees it always did');
  ok(/solid = false/.test(src('combat/bolts.ts')) && (src('combat/bolts.ts').match(/this\.melted\(b, w\)/g) ?? []).length === 2, 'no bolt is solid unless it is said to be, and both blades ask');
}
console.log(`\n${checks} checks passed`);
