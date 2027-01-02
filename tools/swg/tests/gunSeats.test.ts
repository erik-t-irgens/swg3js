// The rules of a ship's guns (src/space/gunSeats.ts): who sits where as the key goes round, whose hands are on each gun, which of
// them your trigger calls, how many computers fight, how good they are for what the ship carries, whom you are after at a gun,
// and the switch beside the flight's own. Made-up numbers only.
//
// Run: node tools/swg/tests/gunSeats.test.ts
import assert from 'node:assert/strict';
import { CONTROLS, GunMark, SHIP_GUNS, gunNames, gunsTurn, helperGrade, isCalled, mayFight, mayHave, nextSeat, seatHands, skillInto, skillLevel, tuneShipGuns, type GunSeat, type Hands } from '../../../src/space/gunSeats.ts';
import { SHIP_FLIGHT } from '../../../src/space/shipHand.ts';
import { GUNNERS, ON_TOP, TURRET_MOUNT, TurretMount, newTurret, stepTurret, type Seen } from '../../../src/space/turretAim.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const seats = (...hands: Hands[]): GunSeat[] => hands.map((h, i) => ({ name: `gun ${i}`, hands: h, down: false }));

// ------------------------------------------------------------------------------------------ the switch
{
  const was = SHIP_FLIGHT.handling;
  SHIP_FLIGHT.handling = 'cursor';
  ok(SHIP_GUNS.guns === 'mine' && !gunsTurn(), 'the guns stand still with the flight as it was');
  SHIP_FLIGHT.handling = 'mark';
  ok(gunsTurn(), 'and turn with the flight by pointing');
  tuneShipGuns({ guns: 'off' });
  const off = gunsTurn();
  SHIP_FLIGHT.handling = 'cursor';
  tuneShipGuns({ guns: 'on' });
  ok(!off && gunsTurn(), 'and by their own switch whatever one flies by');
  tuneShipGuns({ guns: 'mine' });
  SHIP_FLIGHT.handling = was;
}
// ------------------------------------------------------------------------------------------ who sits where
{
  const two = seats('none', 'none');
  const round = (s: GunSeat[], from = CONTROLS, n = 4): string => {
    const out: number[] = [];
    for (let k = 0, at = from; k < n; k++) out.push((at = nextSeat(s, at)));
    return out.join();
  };
  ok(round(two) === '0,1,-1,0', 'the key goes round: the controls, the first gun, the second, the controls');
  two[0].down = true;
  ok(round(two) === '1,-1,1,-1' && !mayHave(two, 0), 'a gun that is knocked down is passed over, and may not be had');
  two[0].down = false;
  two[1].hands = 'friend';
  ok(round(two) === '0,-1,0,-1' && !mayHave(two, 1), "and so is a friend's");
  two[0].down = true;
  ok(nextSeat(two, CONTROLS) === CONTROLS && nextSeat([], CONTROLS) === CONTROLS, 'with none to be had you stay at the controls');
  ok(!mayHave(two, CONTROLS) && !mayHave(two, 2), 'the controls are no gun, and neither is one there is not');
}
{
  const s = seats('none', 'none', 'friend', 'none');
  const say = (): string => s.map((x) => x.hands).join();
  seatHands(s, CONTROLS, 0);
  ok(say() === 'none,none,friend,none', 'with nothing to work them the guns are empty, but for a friend');
  seatHands(s, 1, 3);
  ok(say() === 'computer,you,friend,computer', 'with a computer aboard every gun you and your friends leave has one at it');
  seatHands(s, CONTROLS, 3);
  ok(say() === 'computer,computer,friend,computer', 'which takes the one you leave');
  s[0].down = true;
  seatHands(s, CONTROLS, 0);
  ok(s.map(isCalled).join() === 'false,true,false,true', 'your trigger at the controls calls every gun that stands and that no person sits at');
  seatHands(s, 3, 2);
  ok(s.map(isCalled).join() === 'false,true,false,false', "worked by a computer or by nobody, and never your own or a friend's");
  ok(SHIP_GUNS.most === 2 && mayFight(0) && mayFight(1) && !mayFight(2), 'two computers fight at once, on any ship');
}
{
  const up = (x: number, y: number, z: number): { x: number; y: number; z: number } => ({ x, y, z });
  ok(gunNames([up(0, 1, 0), up(0, -1, 0)]).join() === 'Top gun,Belly gun', 'a gun is named by the side of the ship it stands on');
  ok(gunNames([up(0, 1, 0), up(0, 1, 0.1), up(0, 0, 1), up(0, 0, -1), up(1, 0, 0), up(-1, 0, 0)]).join() === 'Top gun 1,Top gun 2,Nose gun,Tail gun,Left gun,Right gun', 'and numbered where two would have one name');
}
// ------------------------------------------------------------------------------------------ how good they are
{
  ok(helperGrade(null) === 1 && helperGrade('') === 1 && helperGrade(undefined) === 1, 'a ship with nothing fitted has the plainest gunners there are, and never none');
  ok([1, 2, 3, 4, 5, 6].every((n) => helperGrade(`navicomputer_${n}`) === n) && helperGrade('navicomputer_9') === 6, "a flight computer's grade is its own number");
  const droids = ['r5', 'r4', 'r2', 'r3'].map(helperGrade);
  ok(droids.every((g, i) => g >= 1 && (i === 0 || g > droids[i - 1])) && helperGrade('something') === 1, `the droids have one each (${droids.join()}), and what nobody knows counts as the plainest`);
  const at = { ...GUNNERS.good };
  const same = (a: object, b: object): boolean => JSON.stringify(a) === JSON.stringify(b);
  ok(same(skillInto(skillLevel(1), at), GUNNERS.good) && same(skillInto(skillLevel(6), at), GUNNERS.machine), 'the plainest computer is a good gunner to begin with, the best a machine');
  const late = [1, 2, 3, 4, 5, 6].map((g) => skillInto(skillLevel(g), { ...GUNNERS.good }).late);
  ok(late.every((l, i) => i === 0 || l < late[i - 1]), 'and each that is better shoots better');
  tuneShipGuns({ skill: 0, better: 0 });
  ok(same(skillInto(skillLevel(6), at), GUNNERS.rookie), 'with the dial at nought they are rookies');
  tuneShipGuns({ skill: 0.5 });
  ok(Math.abs(skillInto(skillLevel(3), at).late - (GUNNERS.rookie.late + GUNNERS.good.late) / 2) < 1e-12, 'and half way between the two at a half');
  tuneShipGuns({ skill: 2 });
  ok(same(skillInto(skillLevel(1), at), GUNNERS.ace) && same(skillInto(3, at), GUNNERS.machine) && skillLevel(0) === skillLevel(1), 'two is an ace');
  tuneShipGuns({ skill: 1, better: 2 });
  const kept = { ...SHIP_GUNS };
  tuneShipGuns({ every: 0.001, most: 2.4, damage: Number.NaN, hold: 'sideways', nonsense: 4 } as never);
  ok(SHIP_GUNS.every === 0.05 && SHIP_GUNS.most === 2 && SHIP_GUNS.damage === kept.damage && SHIP_GUNS.hold === kept.hold && !('nonsense' in SHIP_GUNS), 'a dial is held to what makes sense, and what is no dial is passed over');
  tuneShipGuns(kept);
}
// ------------------------------------------------------------------------------------------ whom you are after
{
  const O = { x: 0, y: 0, z: 0 };
  const m = new TurretMount(O, ON_TOP, TURRET_MOUNT);
  const t = newTurret();
  const Q = { x: 0, y: 0, z: 0, w: 1 };
  stepTurret(t, m, O, Q, 1 / 60);
  const ship = (x: number, y: number, z: number, foe = true): Seen => ({ pos: { x, y, z }, vel: { ...O }, acc: { ...O }, nose: { x: 0, y: 0, z: 1 }, foe, yours: false });
  const ahead = ship(5, 40, 300);
  const aside = ship(150, 60, 260);
  const under = ship(0, -200, 300);
  const friend = ship(0, 45, 300, false);
  const who = { list: [aside, under, friend, ahead], n: 4 };
  const k = new GunMark();
  k.dt = 1 / 60;
  const step = (next = false): Seen | null => {
    k.next = next;
    k.step(t, m, who);
    return k.on;
  };
  ok(step() === ahead, 'at a gun you are after the enemy you look at, and not after whoever is no enemy and nearer to your sight');
  ok(step(true) === aside && step(true) === under && step(true) === friend && step(true) === ahead, 'the key takes the next, first those you can point at, last those who are no enemies, and then goes round');
  step(true);
  ok(k.on === aside && step() === aside, 'and the one it took is kept though you look at another');
  for (let i = 0; i < 60 * 3; i++) step();
  ok(k.on === ahead, 'for a while: then it is the one you look at again');
  ahead.pos.x = 60;
  for (let i = 0; i < 60; i++) step();
  ok(k.on === ahead, 'one you have is not swapped for another that is hardly nearer to your sight');
  who.n = 2;
  ok(step() === aside, 'gone from sight, another is taken');
  who.n = 0;
  ok(step() === null, 'and with nobody there you are after nobody');
}
console.log(`\ngunSeats: ${checks} checks passed`);
