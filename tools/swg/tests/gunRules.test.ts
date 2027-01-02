// The new gun rules (src/combat/gunRules.ts), on their own: which gun each name off the rack is, how each fires over time at any
// frame rate, its heat and its cooling, its stray, what distance and a head do to a shot, the view's kick, and the console's dials.
// What holds the patch to its word is here as well: with the switch off no gun is anything but the game's own. Nothing is game
// data: names as the templates spell them, round numbers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUNS, groundBoltSpeed, gunTypeFor, ENGINE_UNIT } from '../../../src/combat/guns.ts';
import { GUN_FRAME, GUN_RULES, GunHand, GunKick, GunScope, NEW_GUNS, SCOPE_TUNE, headWorth, isHead, newGunFor, npcGun, readGunRules, tuneGunRules, worth, type NewGun } from '../../../src/combat/gunRules.ts';
import { GUN_DIALS, gunDialsFor } from '../../../src/combat/gunDials.ts';
import { gunSoundFrom } from '../../../src/audio/combatSounds.ts';
import { allDials, dialMoved, resetDial } from '../../../src/ui/dials.ts';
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
const named = (id: string) => gunTypeFor(def(id), 'carbine');
ok(named('ep3_loot_retribution') === 'demp2' && named('ep3_loot_retaliation') === 'demp2' && named('rifle_jawa_ion') === 'demp2', "...and a gun's name is read as the game's own rules always read it, \"ion\" wherever it stands");
readGunRules(() => 'new');
ok(GUN_RULES.on, "the hatch at load with 'new' puts it on");
ok(named('ep3_loot_retribution') === 'blasterRapid' && named('rifle_jawa_ion') === 'demp2' && named('pistol_ion_stunner') === 'demp2', '...and then a Retribution is the blaster it is, and an ion gun still an ion gun');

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
  const shot = (id: string, fam: string, index: number) => ({ id, template: `object/weapon/ranged/shared_${id}.iff`, fx: { id: fam, index } as never }) as { id: string; template: string; fx: never; like?: string };
  const rack = [shot('carbine_e11_static', 'bolt', 1), shot('carbine_e11', 'bolt', 9), shot('pistol_striker_noob', 'bolt', 6), shot('pistol_striker', 'projectile_pistol', 1), shot('carbine_dc15', 'bolt', 1), shot('rifle_dc15', 'bolt', 2), shot('carbine_pvp', 'bolt', 1), shot('rifle_e11_generic', 'bolt', 9), shot('rifle_e11', 'bolt', 9)];
  const said = () => rack.map((w) => `${(w.fx as { id: string }).id}:${(w.fx as { index: number }).index}`).join(' ');
  const own = said();
  const SHARED = 'bolt:9 bolt:9 projectile_pistol:1 projectile_pistol:1 bolt:2 bolt:2 bolt:1 bolt:9 bolt:9';
  const took = shareShots(rack, GUN_RULES.on);
  ok(took === 3 && said() === SHARED, 'under the new rules a copy fires what the gun it copies fires, and a gun of its own keeps its own');
  // The sound tables name the two apart: a newcomer's Striker has a row of its own there, a blaster's.
  const tables = { ranged: [{ weapon: 'shared_pistol_striker.iff', muzzle: 'the slug', hit: null }, { weapon: 'shared_pistol_striker_noob.iff', muzzle: 'the blaster', hit: null }] } as never;
  const heard = () => gunSoundFrom(rack[2], tables).fire;
  ok(heard() === 'the slug' && gunSoundFrom(rack[2], tables).key === 'pistol_striker_noob', '...and is heard as that gun, under its own name');
  tuneGunRules({ rules: 'old' });
  ok(said() === own && heard() === 'the blaster' && rack.every((w) => !('like' in w)) && named('ep3_loot_retribution') === 'demp2', 'with the switch off again every gun fires, sounds and is read as SOE has it');
  tuneGunRules({ rules: 'new' });
  ok(said() === SHARED && heard() === 'the slug' && shareShots(rack, true) === 3 && said() === SHARED, '...and on again as before, however often the rack is read');
  shareShots(rack, false);
  ok(said() === own, 'a rack read with the switch off is left as it is');
  shareShots([], true);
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

console.log('--- at a scope');
{
  // The biggest turn of the view in one frame, whatever one does at the glass, over many starts: a frame of it is never a jump.
  const jump = (g: NewGun, hz: number): Record<string, number> => {
    const dt = 1 / hz;
    const worst: Record<string, number> = { raised: 0, standing: 0, 'setting off': 0, stopping: 0, crouching: 0, 'out of breath': 0 };
    for (let run = 0; run < 60; run++) {
      const s = new GunScope();
      const step = (aiming: boolean, moving: boolean, hold: boolean, low: boolean): number => {
        GUN_FRAME.dt = dt;
        s.aim = aiming ? 1 : 0;
        s.wheel = 0;
        s.frame(g, aiming, hold, moving, low);
        return (Math.hypot(s.turn, s.lift) * 180) / Math.PI;
      };
      const run1 = (what: string, n: number, moving: boolean, hold: boolean, low: boolean) => {
        for (let i = 0; i < n; i++) worst[what] = Math.max(worst[what], step(true, moving, hold, low));
      };
      for (let i = 0; i < run * 11; i++) step(true, false, false, false);
      step(false, false, false, false);
      run1('raised', hz, false, false, false);
      run1('standing', hz, false, false, false);
      run1('setting off', hz, true, false, false);
      run1('stopping', hz, false, false, false);
      run1('crouching', hz, false, false, true);
      // A breath held on the move until there is none, and then let go of.
      for (let i = 0; i < hz; i++) step(true, true, false, false);
      for (let i = 0; i < hz * 5 && s.breath > 0; i++) step(true, true, true, false);
      run1('out of breath', hz, true, false, false);
    }
    return worst;
  };
  for (const [id, hz] of [['rifle', 60], ['slug', 60], ['slug', 144], ['disruptor', 30]] as const) {
    const w = jump(NEW_GUNS[id], hz);
    // (Standing still it drifts by so much a frame; nothing else may move it more than some few times that, and a breath run out on the
    // move, which takes all of it at once to sixteen times as much, no more than two and a half times as much again.)
    const most = (2.6 / hz) * (id === 'rifle' ? SCOPE_TUNE.sway / SCOPE_TUNE.swayLong : 1);
    ok(Object.entries(w).every(([k, v]) => v < most * (k === 'out of breath' ? 2.5 : 1)), `${id} at ${hz} frames a second: the view never moves over ${most.toFixed(3)} degrees in one (${Object.entries(w).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', ')})`);
  }
  // And what it comes to is what it was: nearly three times as far on the move, half as far when low, next to nothing with a breath held.
  const wide = (moving: boolean, hold: boolean, low: boolean): number => {
    const s = new GunScope();
    let x = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 60 * 300; i++) {
      GUN_FRAME.dt = 1 / 60;
      s.aim = 1;
      if (hold) s.breath = 1;
      s.frame(NEW_GUNS.slug, true, hold, moving, low);
      x += s.turn;
      if (i < 120) continue;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    return ((hi - lo) * 90) / Math.PI;
  };
  const still = wide(false, false, false);
  ok(near(still, SCOPE_TUNE.swayLong, 0.02) && near(wide(true, false, false) / still, 1 + SCOPE_TUNE.moving, 0.06) && near(wide(false, false, true) / still, SCOPE_TUNE.low, 0.03) && wide(false, true, false) < still * 0.08, `a long scope wanders ${still.toFixed(2)} degrees each way, as it did`);
}
ok(Object.values(NEW_GUNS).every((g) => g.scope === 'none' || g.scope === 'dot' || g.look === 'rifle'), 'only the rifles go to the eye');

console.log('--- the dials');
{
  const dials = allDials(GUN_DIALS);
  ok(gunDialsFor('guns') === GUN_DIALS && gunDialsFor('race') === null && dials.length === Object.keys(SCOPE_TUNE).length, `every number of a scope's has a slider under \`guns\` (${dials.length})`);
  for (const d of dials) {
    if (d.kind !== 'number') continue;
    const was = d.get();
    assert.ok(was >= d.min && was <= d.max && d.key.startsWith('scope.') && !dialMoved(GUN_DIALS, d), d.key);
    const words = d.set(d.max);
    assert.ok(words.length === 0 && d.get() === d.max && dialMoved(GUN_DIALS, d), `${d.key}: ${words}`);
    resetDial(GUN_DIALS, d);
    assert.equal(d.get(), was);
  }
  ok(true, 'each starts inside its range, moves the number itself, and goes back');
  const words = tuneGunRules({ scope: { ease: 0, sway: 'x', nosuch: 1, held: 3 } });
  ok(words.length === 4 && SCOPE_TUNE.ease === 0.02 && SCOPE_TUNE.held === 1, `and the console says what it held or did not take (${words.join('; ').slice(0, 90)}...)`);
  tuneGunRules({ scope: { ease: 0.3, held: 0.94 } });
}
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
  ok(!/get aimed\(\)/.test(src('core/camera.ts')) && /sc\.aim = cam\.aimAmount;/.test(hunter), 'how far up the aim is has one name');
  ok(/ \?\? gunDialsFor\(helper\) \?\? /.test(src('main.ts')) && /'fade', 'scope', 'tune'\]/.test(src('main.ts')), 'the debug menu is handed the sliders, and the console helper what they write');
  ok(/shareShots\(this\.weapons, GUN_RULES\.on\);/.test(src('player/weapons.ts')) && !/GUN_RULES\.on = /.test(src('main.ts')), "the rack asks the switch, and the switch is thrown in one place");
  ok(/if \(this\.aimZoom <= 1\) return 14 \* this\.aimBlend;/.test(src('core/camera.ts')), 'and the view narrows by the fourteen degrees it always did');
  ok(/solid = false/.test(src('combat/bolts.ts')) && (src('combat/bolts.ts').match(/this\.melted\(b, w\)/g) ?? []).length === 2, 'no bolt is solid unless it is said to be, and both blades ask');
}
console.log(`\n${checks} checks passed`);
