// The record of a world's lamps (`src/world/lamps/`): one table says which effects are lamps; they burn by the sun's place and blink by
// their own effect's fade; a frame has the ones that matter most to the eye, none of which steps as it comes in or goes out; and the real
// streamer tells of every lamp it files, puts down, takes up, hides and stands again, where the effect would have played.
//
// Run: node tools/swg/tests/lamps.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRATE, HALL, THREE, boxGeo, loadedOf, makeStreamer, type SnapshotObject } from './streamHarness.ts';
import { DUSK_DEG, LAMP_ROW, Lamps } from '../../../src/world/lamps/lamps.ts';
import { burnAsk, burnIn, BURNS, placeSeed } from '../../../src/world/lightFlicker.ts';
import { BLINKS, BLINK_POINTS, BLINK_SECONDS, drawnByLamps, glassOf, glassShines, lampOf } from '../../../src/world/lamps/lampEffects.ts';
import { LAMP_PLACES, LAMP_RANGE, LAMP_TUNE } from '../../../src/world/lamps/lampTune.ts';
import { standOutdoorLights } from '../../../src/world/lamps/outdoorLights.ts';
import { RowAttachments } from '../../../src/world/rowAttach.ts';
import { F, newAirRecord } from '../../../src/sky/air/airParams.ts';
import { MURK } from '../../../src/sky/air/murkApi.ts';
import { hazeThick, murkAt, murkShare } from '../../../src/sky/air/murkNodes.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;
const START = { ...LAMP_TUNE };
const reset = () => Object.assign(LAMP_TUNE, START);
const DEG = Math.PI / 180;
/** The sun so many degrees up. */
const sun = (l: Lamps, deg: number) => {
  l.sine = Math.sin(deg * DEG);
};
const GOLD = lampOf('appearance/fx_pt_light_streetlamp_gold.json')!;
const ORANGE = lampOf('fx_pt_light_blink_orange.prt')!;
const FIRE = lampOf('fx_pt_campfire_s01.json')!;
/** A lamp's strength this frame by where it stands, or 0 where the picture has it not. */
const strengthAt = (l: Lamps, x: number, y: number, z: number): number => {
  const { data, count, eye } = l.show;
  for (let i = 0; i < count; i++) {
    const o = i * LAMP_ROW;
    if (near(data[o] + eye[0], x, 0.01) && near(data[o + 1] + eye[1], y, 0.01) && near(data[o + 2] + eye[2], z, 0.01)) return data[o + 7];
  }
  return 0;
};
/** A repeatable run of numbers from 0 to 1. */
const rolls = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

// ---- Which effects are lamps. ----
{
  const names = ['streetlamp_gold', 'streetlamp_red', 'streetlamp_blue', 'streetlamp_green', 'blink_orange', 'blink_blue', 'blink_green', 'blink_yellow'];
  const looks = names.map((n) => lampOf(`../talus/particles/fx_pt_light_${n}.json`));
  ok(looks.every((l) => l !== null), 'the four street lamps and the four small blinking lights are lamps, whatever folder they are named from');
  ok(looks.every((l) => near(0.2126 * l!.hue[0] + 0.7152 * l!.hue[1] + 0.0722 * l!.hue[2], 1, 2e-3)), 'each hue stands at a luminance of 1');
  ok(looks.every((l, i) => (l!.blink > 0) === i > 3 && l!.glass > 0.05 && l!.glass < 0.3), 'only the small lights blink');
  const fires = ['burning_smokeandembers_md', 'campfire_s01', 'campfire_smokeless_s01', 'fountain_corl_brazier_round_s01', 'candle_flame'].map((n) => lampOf(`fx_pt_${n}.json`));
  const [house, tower] = ['indoor_glow', 'constant_blue'].map((n) => lampOf(`fx_pt_light_${n}.json`)!);
  ok(house.blink === 0 && house.burns === undefined && tower.blink === 0 && tower.burns === BURNS.steady && drawnByLamps('fx_pt_light_indoor_glow.json') && drawnByLamps('fx_pt_light_constant_blue.json'), "the lit lamps of a house and the blue light on a tower's top wear the same flat picture, and are lamps as well");
  ok(names.every((n) => drawnByLamps(`fx_pt_light_${n}.json`)) && fires.every((l) => l !== null && l.flame !== undefined && l.burns! > 0) && !drawnByLamps('fx_pt_campfire_s01.json') && !drawnByLamps('smoke.json'), 'a lamp is drawn in place of its effect; a fire is a lamp whose effect plays on');
  const small = 'fx_pt_burning_smokeandembers_md.json';
  ok(lampOf(small, 'eqp_camping_log_fresh')!.burns === BURNS.fire && lampOf(small, 'frn_all_tiki_torch_s1')!.burns === BURNS.torch && lampOf('fx_pt_light_blink_blue.json', 'frn_all_tiki_torch_s1')!.blink > 0, 'the same small fire is a torch on a pole');
  ok(lampOf('fx_pt_fire_small.json') === null && lampOf('constructor') === null && lampOf('') === null, 'any other effect is none, and no word of the language is taken for one');
  ok(glassOf('mun_all_imprv_streetlamp_m_s01', GOLD) === 0.28 && glassOf('elsewhere', GOLD) === GOLD.glass && glassOf('mun_all_imprv_streetlamp_m_s01', ORANGE) === ORANGE.glass, "a lamp is as large as its own model's glass, where the model is one of the seven");
  ok(glassShines('mun_all_imprv_streetlamp_lg_s01', GOLD) && !glassShines('mun_all_imprv_streetlamp_sm_s01', GOLD) && !glassShines('elsewhere', GOLD) && !glassShines('mun_all_imprv_streetlamp_lg_s01', ORANGE), 'and whether that glass shines by itself is told with it');
  ok(BLINKS.length === 3 * BLINK_POINTS * 2 && [0, 1, 2].every((r) => BLINKS[r * 10] === 0 && BLINKS[r * 10 + 8] === 1 && BLINKS[r * 10 + 1] === 0 && BLINKS[r * 10 + 9] === 0), 'every rhythm begins and ends dark');
}

// ---- The hour. ----
{
  const l = new Lamps();
  l.put({}, GOLD, 10, 5, 0, 0.14, true, false);
  l.put({}, GOLD, 12, 5, 0, 0.14, false, true);
  l.put({}, ORANGE, 14, 5, 0, 0.08, false, false);
  sun(l, 30);
  l.step();
  ok(l.burn === 0 && strengthAt(l, 10, 5, 0) === 0 && strengthAt(l, 12, 5, 0) === 1, 'by day a street lamp is off, and one in a room burns on');
  const steady = new Lamps();
  const TOWER = lampOf('fx_pt_light_constant_blue.json')!;
  steady.put({}, TOWER, 10, 56, 0, TOWER.glass, false, false);
  sun(steady, 30);
  steady.step();
  ok(strengthAt(steady, 10, 56, 0) === 1, 'and one that never goes out burns at every hour, and wavers at none');
  const house = new Lamps();
  const SHADE = lampOf('fx_pt_light_indoor_glow.json')!;
  for (const indoors of [true, false]) house.put({}, SHADE, 0, 1, 0, SHADE.glass, false, indoors);
  house.put({}, GOLD, 0, 1, 0, 0.14, true, true);
  ok(house.shines[0] === 1 && house.shines[1] === 1 && house.shines[2] === 0, "a house's lamp is its own bright shade from near by, in a room and outside; a street lamp in a room is given a light, since its glass goes by the street's hour");
  let before = -1;
  let rising = true;
  let most = 0;
  for (let d = 5; d >= -12; d -= 0.05) {
    sun(l, d);
    l.step();
    if (l.burn < before) rising = false;
    if (before >= 0) most = Math.max(most, l.burn - before);
    before = l.burn;
    if (strengthAt(l, 10, 5, 0) !== Math.fround(l.burn)) rising = false;
  }
  ok(rising && l.burn === 1 && most < 0.02, `as the sun goes down they come up together by the one number, a little at a time (at most ${most.toFixed(4)} for a twentieth of a degree)`);
  const at = (deg: number) => (sun(l, deg), l.step(), l.burn);
  ok(at(START.sunDeg) === 0 && near(at(START.sunDeg - DUSK_DEG / 2), 0.5) && at(START.sunDeg - DUSK_DEG) === 1, `from the sun ${-START.sunDeg} degrees under the horizon, whole ${DUSK_DEG} degrees after`);
  LAMP_TUNE.sunDeg = 6;
  ok(near(at(4), 0.5), "and from wherever the owner's slider says");
  reset();
  sun(l, 80);
  l.dark = true;
  l.step();
  ok(l.burn === 1, 'in space it is night');
}

// ---- A frame's rows. ----
{
  const l = new Lamps();
  const X = 7000.125;
  l.put({}, GOLD, X, 12, -6500.25, 0.14, true, false);
  l.show.eye.set([X + 3, 2, -6500.25]);
  sun(l, -20);
  l.dt = 0;
  l.step();
  const d = l.show.data;
  ok(l.show.count === 1 && d[0] === -3 && d[1] === 10 && d[2] === 0 && near(d[3], 0.14) && near(d[4], 1.289) && near(d[5], 0.971) && near(d[6], 0.437) && d[7] === 1, 'a row is told from the eye, with its glass, its hue and how strongly it burns');
  ok(d[9] === 1 && d[10] === 1 && d[11] === 1, 'whether its light goes into the air, how bright a lamp it is, and whether its glass shines');
  const own = l.seed[0];
  const again = new Lamps();
  again.put({}, GOLD, X, 12, -6500.25, 0.14, true, false);
  ok(near(again.seed[0], own), 'the same lamp has the same number of its own every time it stands');
  const kinds = new Lamps();
  kinds.put({}, ORANGE, 0, 0, 0, 0.1, false, false);
  kinds.put({}, GOLD, 0, 0, 0, 0.1, false, true);
  ok(kinds.airy[0] === 0 && kinds.airy[1] === 0, "a small blinking light's and a room's lamp light no air here");
}

// ---- The ones that matter most, and nothing steps. ----
{
  const l = new Lamps();
  const roll = rolls(7);
  const at: number[][] = [];
  sun(l, -20);
  l.dt = 0;
  let right = true;
  for (const many of [1, 40, LAMP_PLACES - 1, LAMP_PLACES, LAMP_PLACES + 1, 1500, 2400]) {
    // (Each lamp's glass is its number, so a row says whose it is.)
    while (at.length < many) {
      const p = [roll() * 3000 - 1500, roll() * 20, roll() * 3000 - 1500];
      l.put({}, GOLD, p[0], p[1], p[2], at.length, true, false);
      at.push(p);
    }
    for (let k = 0; k < 6; k++) {
      const eye = [roll() * 2000 - 1000, 10, roll() * 2000 - 1000];
      l.show.eye.set(eye);
      l.step();
      const far = at.map((p) => (p[0] - eye[0]) ** 2 + (p[1] - eye[1]) ** 2 + (p[2] - eye[2]) ** 2).sort((a, b) => a - b);
      if (l.show.count !== Math.min(LAMP_PLACES, many) || l.wanted !== many) right = false;
      for (let i = 0; i < l.show.count; i++) {
        const o = i * LAMP_ROW;
        const s = l.show.data;
        if (s[o] ** 2 + s[o + 1] ** 2 + s[o + 2] ** 2 > far[l.show.count - 1] * (1 + 1e-5)) right = false;
      }
    }
  }
  ok(LAMP_PLACES === 1024 && right, `up to ${LAMP_PLACES} lamps the frame has them all, and of more it has just that many and they are the nearest`);

  // A walk among them, more than twice as many as there are places: what a lamp gives never steps, though many come and go.
  const last = new Float64Array(at.length);
  const now = new Float64Array(at.length);
  let jump = 0;
  let swaps = 0;
  for (let f = 0; f <= 4000; f++) {
    l.show.eye.set([-1000 + f * 0.5, 2, 200 * Math.sin(f / 300)]);
    l.step();
    now.fill(0);
    const { data, count } = l.show;
    for (let i = 0; i < count; i++) now[data[i * LAMP_ROW + 3]] = data[i * LAMP_ROW + 7];
    if (f > 0) for (let i = 0; i < at.length; i++) {
      jump = Math.max(jump, Math.abs(now[i] - last[i]));
      if (now[i] > 0 !== last[i] > 0) swaps++;
    }
    last.set(now);
  }
  ok(swaps > 1000 && jump < 0.02, `over a walk of 2 km lamps came and went ${swaps} times, and none changed by more than ${jump.toFixed(3)} of itself in half a metre`);

  LAMP_TUNE.far = 500;
  let edge = 0;
  let prev = 0;
  const one = new Lamps();
  one.put({}, GOLD, 0, 0, 0, 0.14, true, false);
  sun(one, -20);
  for (let x = 700; x >= 0; x--) {
    one.show.eye.set([x, 0, 0]);
    one.step();
    const s = strengthAt(one, 0, 0, 0);
    edge = Math.max(edge, Math.abs(s - prev));
    prev = s;
    if (x === 500) assert.equal(s, 0);
  }
  ok(prev === 1 && edge < 0.03, `at the end of its range a lamp comes in with the way toward it (at most ${edge.toFixed(3)} a metre)`);
  reset();
}

// ---- A blink. ----
{
  const l = new Lamps();
  for (let i = 0; i < 40; i++) l.put({}, ORANGE, i * 3, 4, 0, 0.085, false, false);
  sun(l, 45);
  l.dt = 1 / 60;
  const own = l.seed[7];
  let low = Infinity;
  let high = 0;
  let step = 0;
  let prev = -1;
  let sum = 0;
  let lit = 0;
  const frames = BLINK_SECONDS * 60 * 5;
  // (The shared clock counts from 1970.)
  const from = 1.8e9;
  for (let f = 0; f < frames; f++) {
    l.seconds = from + f / 60;
    l.step();
    const s = strengthAt(l, 21, 4, 0);
    low = Math.min(low, s);
    high = Math.max(high, s);
    if (prev >= 0) step = Math.max(step, Math.abs(s - prev));
    prev = s;
    sum += s;
    lit = Math.max(lit, l.show.count);
  }
  let mean = 0;
  for (let k = 0; k < BLINK_POINTS - 1; k++) mean += ((BLINKS[k * 2 + 1] + BLINKS[k * 2 + 3]) / 2) * (BLINKS[k * 2 + 2] - BLINKS[k * 2]);
  ok(low < 0.02 && high > 0.8 && near(sum / frames, mean, 0.01), `a small light blinks at every hour as its effect fades it, ${(sum / frames).toFixed(3)} of its height on the whole`);
  ok(step < 0.35 && own > 0 && new Set(Array.from(l.seed.subarray(0, 40))).size === 40, 'with no step but its own rise, and forty of them blink at forty moments');
  const other = new Lamps();
  other.put({}, ORANGE, 21, 4, 0, 0.085, false, false);
  other.dt = 1 / 25;
  other.seconds = l.seconds;
  other.step();
  ok(strengthAt(other, 21, 4, 0) === strengthAt(l, 21, 4, 0), 'and another player, who came just now, sees the same blink in the same moment');
}

// ---- What carries them. ----
{
  const l = new Lamps();
  const roll = rolls(3);
  const plain: { owner: object; x: number; look: typeof GOLD; glass: number; power: number }[] = [];
  const owners: object[] = [];
  for (let n = 0; n < 4000; n++) {
    if (roll() < 0.7 || !owners.length) {
      const owner = roll() < 0.2 && owners.length ? owners[Math.floor(roll() * owners.length)] : {};
      if (!owners.includes(owner)) owners.push(owner);
      const row = { owner, x: Math.round(roll() * 1e6), look: roll() < 0.5 ? GOLD : ORANGE, glass: Math.fround(roll()), power: Math.fround(roll()) };
      plain.push(row);
      l.put(owner, row.look, row.x, 1, 2, row.glass, row.glass > 0.5, false, row.power);
    } else {
      const [owner] = owners.splice(Math.floor(roll() * owners.length), 1);
      l.drop(owner);
      for (let i = plain.length - 1; i >= 0; i--) if (plain[i].owner === owner) plain.splice(i, 1);
    }
  }
  l.drop({});
  const said = Array.from({ length: l.count }, (_, i) => [l.at[i * 3], l.hue[i * 3], l.blink[i], l.glass[i], l.power[i], l.shines[i], l.airy[i]].join(' ')).sort();
  const want = plain.map((r) => [r.x, Math.fround(r.look.hue[0]), r.look.blink, r.glass, r.power, r.glass > 0.5 ? 1 : 0, r.look.blink ? 0 : 1].join(' ')).sort();
  ok(plain.length > 300 && said.join('\n') === want.join('\n'), `after four thousand comings and goings the ${l.count} lamps left are the right ones, every column in step`);
  const carrier = owners[0];
  const m = new THREE.Matrix4().makeTranslation(-5, 6, 7);
  l.follow(carrier, m);
  l.follow({}, m);
  ok(Array.from({ length: l.count }, (_, i) => i).filter((i) => l.at[i * 3] === -5 && l.at[i * 3 + 1] === 6 && l.at[i * 3 + 2] === 7).length === 1, "a lamp under the editor's hand goes where its carrier goes");
  l.clear();
  l.step();
  ok(l.count === 0 && l.show.count === 0, 'and a world left takes them all');
}

// ---- The haze they stand in. ----
{
  const air = newAirRecord();
  const l = new Lamps(MURK);
  l.air = air;
  l.hazeThick = hazeThick;
  for (let i = 0; i < 20; i++) l.put({}, GOLD, i * 100, 60, 0, 0.14, true, false);
  sun(l, -20);
  l.step();
  const clear = (air[F.mieS] + air[F.mieA]) * Math.exp(-0.06 / air[F.mieH]);
  ok(l.thick.subarray(0, 20).every((k) => near(k, clear, 1e-6)), 'every new lamp knows the clear haze at its height from its first frame');
  // The murk of a storm over the whole map, as thick as the haze's own side says it is there.
  const was = { on: MURK.on, strength: MURK.strength, heightM: MURK.heightM, patches: MURK.patches, low: MURK.low.slice(), high: MURK.high.slice() };
  Object.assign(MURK, { on: true, strength: 1, heightM: 100, patches: 0 });
  MURK.low.fill(30000);
  MURK.high.fill(30000);
  const here = { y: 60, extra: 0, surface: 0, thick: 0 };
  murkAt(MURK, 500, 0, here);
  const murky = clear + here.extra * murkShare(60 - here.surface, 100);
  let asked = 0;
  l.hazeThick = (m, a, x, z, out) => {
    asked++;
    hazeThick(m, a, x, z, out);
  };
  l.dt = 1 / 60;
  l.step();
  ok(asked === 4, 'after that a few of them are asked for a frame');
  for (let f = 0; f < 1200; f++) l.step();
  ok(murky > 2 * clear && near(l.thick[5] / murky, 1, 2e-3), `and one in thicker air takes it in time, by the murk's own fall with height (${murky.toFixed(2)} a km where the clear air has ${clear.toFixed(2)})`);
  let step = 0;
  MURK.on = false;
  for (let f = 0, p = l.thick[5]; f < 200; f++) {
    l.step();
    step = Math.max(step, Math.abs(l.thick[5] - p) / murky);
    p = l.thick[5];
  }
  ok(step > 0 && step < 0.01, `never by a step (${(100 * step).toFixed(2)} hundredths of it in a frame at most)`);
  MURK.low.set(was.low);
  MURK.high.set(was.high);
  Object.assign(MURK, { on: was.on, strength: was.strength, heightM: was.heightM, patches: was.patches });
}

// ---- The streamer tells of them. ----
{
  const POST = { id: 'post', file: 'post.glb', bounds: { min: [-0.5, 0, -0.5], max: [0.5, 4, 0.5] }, triangles: 12 };
  const LIT = { ...POST, id: 'lit', effects: [{ file: 'p/fx_pt_light_blink_blue.json', transform: [1, 0, 0, 0, 0, 1, 0, 9, 0, 0, 1, 0] }, { file: 'p/fire.json' }] };
  const BALL = { ...POST, id: 'ball', file: 'p/fx_pt_light_streetlamp_blue.json', particle: true };
  const model = (d: typeof POST) => loadedOf(d, [{ geometry: boxGeo(1, 4, 1, 0), cell: -1 }]);
  const thing = (template: string, id: string, x: number, z: number, more: object = {}): SnapshotObject => ({ template, model: id, x: -x, y: 0, z, q: [1, 0, 0, 0], radius: 3, ...more });
  const h = await makeStreamer([thing('object/lamp', 'post', 40, 30), thing('object/crate', 'crate', 50, 30), thing('object/tower', 'lit', 60, 30), thing('object/ball', 'ball', 70, 30), thing('object/lamp', 'post', 80, 30)], {
    defs: [POST, LIT, BALL] as never,
    models: { post: model(POST), lit: model(LIT) },
    hidden: (li) => li === 4,
  });
  const arm = [1, 0, 0, 0.5, 0, 1, 0, 3.8, 0, 0, 1, 0.25];
  h.s.pack.objectEffects = { 'object/lamp': [{ file: '../talus/fx_pt_light_streetlamp_gold.json', transform: arm }], 'object/smoke': [{ file: 'smoke.json', transform: arm }] };
  const l = new Lamps();
  h.stream.tellLamps(l);
  const rows = () => Array.from({ length: l.count }, (_, i) => `${l.at[i * 3].toFixed(2)} ${l.at[i * 3 + 1].toFixed(2)} ${l.at[i * 3 + 2].toFixed(2)} ${l.blink[i]}`).sort();
  const world = ['39.50 3.80 30.25 0', '60.00 9.00 30.00 2', '70.00 0.00 30.00 0'];
  ok(rows().join() === world.join(), `a world's lamps are all there before anything of it is loaded, each where its effect would play, and none for a lamp taken away (${rows().join(', ')})`);

  await h.settle({ x: 0, z: 0 }, 4);
  await h.put('object/lamp', 'post', 5, 5);
  ok(rows().includes('4.50 3.80 5.25 0') && l.count === 4, 'one put down in play joins them');
  await h.put('object/smoke', 'crate', 9, 5);
  ok(l.count === 4, 'and nothing else does');
  h.stream.unplace('object/lamp');
  ok(rows().join() === world.join(), 'taken up again it is gone, and the world keeps its own of the same name');
  const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  await h.stream.place({ model: 'mun_all_imprv_streetlamp_m_s01', template: 'mine', effectsOf: 'object/lamp', x: 10, y: 2, z: 10, q: turned, radius: 1, scale: new THREE.Vector3(2, 2, 2) } as never).catch(() => null);
  ok(rows().includes('10.50 9.60 11.00 0') && near(l.glass[l.count - 1], 0.56) && l.shines[l.count - 1] === 1, 'one laid turned and twice as large has its light where its arm now is, from glass twice as large');
  h.stream.unplaceMany(['mine']);
  await h.stream.place({ model: 'mun_all_imprv_streetlamp_m_s02', template: 'mine', effectsOf: 'object/lamp', x: 10, y: 2, z: 10, q: turned, radius: 1, scale: new THREE.Vector3(2, 2, 2) } as never).catch(() => null);
  ok(rows().includes('10.21 9.27 10.80 0'), "and where the effect stands beside its model's glass, the light burns in the glass");
  h.stream.unplaceMany(['mine']);
  ok(rows().join() === world.join(), 'laid down with others and taken up with them');

  const post = h.s.objects.find((o: { model: string; x: number }) => o.model === 'post' && near(o.x, 40, 0.01));
  h.stream.hideObject(post);
  ok(rows().join() === world.slice(1).join(), "one of the world's own taken away takes its lamp");
  h.stream.showObject(post);
  ok(rows().join() === world.join(), 'and brings it back');
  await h.stream.showArrivalHidden?.(4);
  if (h.stream.showArrivalHidden) ok(l.count === 4 && rows().includes('79.50 3.80 30.25 0'), 'so does one the world stood without from the start');
  h.stream.dispose();
  ok(l.count === 0, 'the streamer going takes every one it told of');
}

// ---- A lamp in a room nobody sees. ----
{
  const POST = { id: 'post', file: 'post.glb', bounds: { min: [-0.5, 0, -0.5], max: [0.5, 4, 0.5] }, triangles: 12, effects: [{ file: 'p/fx_pt_light_indoor_glow.json', transform: [1, 0, 0, 0, 0, 1, 0, 3, 0, 0, 1, 0] }, { file: 'p/fx_pt_fire_small.json' }] };
  const thing = (template: string, id: string, x: number, z: number, more: object = {}): SnapshotObject => ({ template, model: id, x: -x, y: 0, z, q: [1, 0, 0, 0], radius: 3, ...more });
  const fx: { file: string; contained: boolean; carrier?: { host?: object }; cell?: number }[] = [];
  const h = await makeStreamer([thing('object/building/hall', 'hall', 40, 30), thing('object/lamp', 'post', 38, 28, { contained: true, in: 0, cell: 1 }), thing('object/lamp', 'post', 70, 30)], {
    defs: [HALL, POST] as never,
    models: { hall: loadedOf(HALL, [{ geometry: boxGeo(20, 8, 20, 0), cell: 0 }, { geometry: boxGeo(18, 6, 18, 0), cell: 1 }]), post: loadedOf(POST, [{ geometry: boxGeo(1, 4, 1, 0), cell: -1 }]) },
    effects: { place: (file, _m, contained) => fx[fx.push({ file, contained }) - 1], remove: () => undefined },
  });
  const l = new Lamps();
  h.stream.tellLamps(l);
  const house = h.s.objects.find((o: { model: string }) => o.model === 'hall');
  const asked: string[] = [];
  let hidden = true;
  l.unseen = (carrier, cell) => {
    asked.push(`${carrier.host === house}:${cell}`);
    return hidden;
  };
  l.show.eye.set([50, 2, 50]);
  l.dark = true;
  l.step();
  const away = [strengthAt(l, 38, 3, 28), strengthAt(l, 70, 3, 30), l.wanted];
  ok(asked.join() === 'true:1' && away[0] === 0 && away[1] > 0 && away[2] === 1, 'a lamp in a room is asked for by its house and its room, and is not there, nor counted, while nobody sees that room; one in the street is not asked about');
  hidden = false;
  l.step();
  ok(strengthAt(l, 38, 3, 28) > 0 && l.wanted === 2, 'it is there as soon as the room is');
  l.drop(h.s.objects.find((o: { model: string; contained?: boolean }) => o.model === 'post' && o.contained));
  ok(l.count === 1 && l.cell[0] === 0, 'and its room goes with it when it goes');
  // Its fire, which the effects draw, is told the same.
  await h.settle({ x: 0, z: 0 }, 4);
  ok(fx.length === 2 && fx.filter((f) => f.carrier?.host === house && f.cell === 1).length === 1 && fx.filter((f) => f.carrier === undefined).length === 1, 'a flame in the room is told whose room and which, the one in the street neither');
  h.stream.dispose();
}

// ---- The editor's lights outdoors, and what hangs on a row. ----
{
  const l = new Lamps();
  const light = { kind: 'light', scope: 'outdoor', id: 'a', type: 'point', color: [1, 0.5, 0.25], brightness: 2, pos: [100, 5, 200] };
  const rows = [light, { ...light, id: 'b', type: 'directional' }, { ...light, id: 'c', brightness: 0 }, { ...light, id: 'd', brightness: 90, pos: [0, 0, 0] }] as never;
  standOutdoorLights(l, rows, { x: 1000, z: 0 });
  const bright = 0.2126 + 0.7152 * 0.5 + 0.0722 * 0.25;
  ok(l.count === 2 && near(l.power[0], 2 * bright) && near(l.hue[0], 1 / bright) && l.power[1] === 4 && l.at[2] === 200 && Math.abs(l.at[0]) === 900 && l.day[0] === 0, 'a light the editor laid outdoors glows in its own colour and by the hour, bounded, and one that shines from a side or not at all is none');
  standOutdoorLights(l, rows, null);
  ok(l.count === 2 && l.at[0] === 100, "the file landing again puts them in afresh, and a world of no planet's keeps its own frame");
  standOutdoorLights(l, [], null);
  ok(l.count === 0, 'and an empty one leaves none');

  let placed = 0;
  const holder = new RowAttachments<object>({
    fileOf: (ref) => ref.replace(':', '/'),
    prepare: () => Promise.resolve(true),
    place: () => (placed++, {}),
    move: () => {},
    resize: () => {},
    remove: () => {},
    lamp: (owner, file, m, contained, size) => {
      const look = lampOf(file);
      if (!look) return 'none';
      l.put(owner, look, m.elements[12], m.elements[13], m.elements[14], look.glass * size, false, contained);
      return look.flame ? 'beside' : 'instead';
    },
    lampMove: (owner, m) => l.follow(owner, m),
    lampOff: (owner) => l.drop(owner),
    sound: () => {},
    soundMove: () => {},
    soundOff: () => {},
  });
  const row = { id: 'r', kind: 'mark', x: 0, y: 0, z: 0, q: [1, 0, 0, 0], attach: [{ fx: 'props:fx_pt_light_streetlamp_red.json', at: [1, 2, 3] }, { fx: 'props:fire.json' }] };
  holder.stand('place/r', row as never, { x: 10, y: 0, z: 10, q: [0, 0, 0, 1] });
  holder.update({ x: 10, y: 0, z: 10 }, 1);
  await new Promise((r) => setTimeout(r, 0));
  ok(l.count === 1 && placed === 1 && l.at[1] === 2, 'a lamp hung on a row stands in the record from the start, and only what is no lamp is placed as an effect');
  holder.follow('place/r', new THREE.Matrix4().makeTranslation(50, 0, 10));
  ok(Math.abs(l.at[0] - 50) === 1, 'it goes with its row');
  holder.drop('place/r');
  ok(l.count === 0, 'and leaves with it');
  placed = 0;
  holder.stand('place/f', { ...row, id: 'f', attach: [{ fx: 'props:fx_pt_campfire_s01.json', at: [0, 1, 0], size: 2 }] } as never, { x: 10, y: 0, z: 10, q: [0, 0, 0, 1] });
  holder.update({ x: 10, y: 0, z: 10 }, 1);
  await new Promise((r) => setTimeout(r, 0));
  ok(l.count === 1 && placed === 1 && near(l.at[1], 1 + 2 * FIRE.flame!.rise, 1e-5), 'a fire hung on a row is placed and has its light besides, its middle over its foot by its size');
  holder.follow('place/f', new THREE.Matrix4().makeTranslation(50, 4, 10));
  ok(near(l.at[1], 5 + 2 * FIRE.flame!.rise, 1e-5), 'and the light goes with it');
  holder.drop('place/f');

  // What the editor's hand holds is shown as what it will be once it is put down.
  placed = 0;
  holder.previewSet('props:fx_pt_light_streetlamp_gold.json', 1);
  holder.previewMove(new THREE.Matrix4().makeTranslation(3, 4, 5));
  await new Promise((r) => setTimeout(r, 0));
  ok(l.count === 1 && placed === 0 && [l.at[0], l.at[1], l.at[2]].join() === '3,4,5' && holder.report().preview === 'props/fx_pt_light_streetlamp_gold.json', "a lamp in the editor's hand is the lamp itself at the aim, and not its old picture");
  holder.previewSet('props:fx_pt_campfire_s01.json', 1);
  await new Promise((r) => setTimeout(r, 0));
  ok(l.count === 1 && placed === 1 && l.burns[0] === BURNS.fire, 'a fire is placed with its light besides, and what was in the hand before it is gone');
  holder.previewClear();
  ok(l.count === 0 && holder.report().preview === null, 'let go of, both go');
}

// ---- Fires. ----
{
  const l = new Lamps();
  l.put({}, FIRE, 10, 2, 0, FIRE.glass, false, false);
  l.put({}, FIRE, 20, 2, 0, FIRE.glass, false, true);
  l.seconds = 100.25;
  sun(l, -20);
  l.step();
  const d = l.show.data;
  ok(l.show.count === 2 && d[9] === 1 && d[LAMP_ROW + 9] === 0 && d[11] === 1 && d[LAMP_ROW + 11] === 1, 'a fire lights the air out of doors and none in a room, and near by its own flames are what is seen');
  const law = burnAsk();
  law.kind = FIRE.burns!;
  law.seed = placeSeed(10, 2, 0);
  law.t = 100.25;
  law.much = 1;
  burnIn(law);
  ok(near(d[7], FIRE.flame!.power * law.light, 1e-6) && near(d[0], 10 + law.x, 1e-5) && near(d[1], 2 + FIRE.flame!.rise + law.y, 1e-5) && near(d[2], law.z, 1e-5) && law.light !== 1 && law.x !== 0, 'its strength and its place are the law of what burns, asked with the number its foot gives: what the flames drawn there are told as well');
  LAMP_TUNE.flames = 0;
  l.step();
  ok(near(d[7], FIRE.flame!.power, 1e-6) && d[0] === 10 && d[2] === 0, 'at nought on the slider it stands still');
  reset();
  sun(l, 40);
  l.step();
  ok(l.show.count === 2 && d[7] < 0.4 && d[7] > 0 && d[LAMP_ROW + 7] > 0.5, 'by day it burns on, drowned by the sun out of doors and whole in a room');
  const [here, stood] = [l.show.glows, l.show.eye[0]];
  l.show.eye[0] = stood + 400;
  l.step();
  const far = l.show.glows;
  sun(l, -20);
  l.step();
  ok(here === 1 && far === 0 && l.show.count === 2 && l.show.glows === 1, 'only the one out of doors has a glow in the air, by day from near by alone');
  l.show.eye[0] = stood;
  let moved = 0;
  for (let t = 0; t < 4; t += 0.05) {
    l.seconds = t;
    l.show.eye.set([10, 2, 401]);
    l.step();
    moved = Math.max(moved, Math.abs(d[7] - FIRE.flame!.power));
  }
  ok(moved < 1e-6, 'from far off it is steady: a point a pixel wide does not flicker');
  const tube = new Lamps();
  const BROKEN = lampOf('fx_pt_flickering_light_electricblue.json')!;
  tube.put({}, BROKEN, 0, 0, 0, BROKEN.glass, false, false);
  let out = 0;
  let whole = 0;
  for (let t = 0; t < 400; t += 0.02) {
    tube.seconds = t;
    sun(tube, 40);
    tube.step();
    if (strengthAt(tube, 0, 0, 0) > 0.99) whole++;
    else out++;
  }
  ok(whole > out * 4 && out > 200 && strengthAt(l, 0, 0, 0) === 0, `the one electric light that is broken holds and drops out now and then (${((100 * out) / (out + whole)).toFixed(0)} in a hundred), by day as well`);
}

// ---- How each kind of fire burns. ----
{
  const ask = burnAsk();
  const at = (kind: number, seed: number, t: number, much = 1) => {
    ask.kind = kind;
    ask.seed = seed;
    ask.t = t;
    ask.much = much;
    burnIn(ask);
    return ask.light;
  };
  /** The mean, how far it goes from it (rms), the most it changes in a sixtieth of a second, how far the light wanders, the share of the time it stands within a twentieth of 1, and its lowest. */
  const read = (kind: number) => {
    let sum = 0;
    let sq = 0;
    let step = 0;
    let wander = 0;
    let still = 0;
    let low = 1;
    const n = 60000;
    let was = at(kind, 0.3, 0);
    for (let i = 1; i <= n; i++) {
      const v = at(kind, 0.3, i / 60);
      sum += v;
      sq += v * v;
      step = Math.max(step, Math.abs(v - was));
      wander = Math.max(wander, Math.sqrt(ask.x ** 2 + ask.y ** 2 + ask.z ** 2));
      if (Math.abs(v - 1) < 0.052) still++;
      low = Math.min(low, v);
      was = v;
    }
    return { mean: sum / n, off: Math.sqrt(sq / n - (sum / n) ** 2), step, wander, still: still / n, low };
  };
  const fire = read(BURNS.fire);
  const torch = read(BURNS.torch);
  const small = read(BURNS.small);
  const coals = read(BURNS.coals);
  ok([fire, torch, coals].every((r) => near(r.mean, 1, 0.03)) && near(small.mean, 1, 0.08), 'every kind is on the whole as bright as it would be steady');
  ok(fire.off > torch.off && torch.off > 0.05, `an open fire goes farther (${fire.off.toFixed(3)}) than a torch (${torch.off.toFixed(3)})`);
  ok(small.still > 0.75 && small.still < 0.95 && small.low < 0.8 && fire.still < 0.4 && torch.still < 0.5, `a small flame stands nearly still ${(100 * small.still).toFixed(0)} hundredths of the time and dips in the rest, a fire is seldom still`);
  ok(fire.wander > 0.03 && fire.wander < 0.13 && torch.wander < fire.wander / 2 && small.wander < 0.01 && coals.wander === 0, 'the light of a fire wanders a few centimetres, a torch less, coals not at all');
  ok(coals.step < 0.01 && [fire, torch, small].every((r) => r.step < 0.08), `and none of them steps from one frame to the next (${[fire, torch, small, coals].map((r) => r.step.toFixed(3)).join(', ')})`);
  ok(at(BURNS.fire, 0.3, 77.7) === at(BURNS.fire, 0.3, 77.7) && at(BURNS.fire, 0.3, 77.7) !== at(BURNS.fire, 0.4, 77.7), 'two of one kind do not burn alike, and one burns alike for everybody');
  const now = 1.8e9;
  let far = 0;
  for (let i = 0; i < 600; i++) far = Math.max(far, Math.abs(at(BURNS.torch, 0.3, now + (i + 1) / 60) - at(BURNS.torch, 0.3, now + i / 60)));
  ok(far > 0 && far < 0.08, "by a clock that counts the seconds since 1970 as smoothly");
  ok(at(BURNS.steady, 0.3, 5) === 1 && at(BURNS.fire, 0.3, 5, 0) === 1 && at(BURNS.fire, 0.3, 5, 2) >= 0.1, 'a steady light is one, and no slider puts a fire out');
}

// ---- What only the world does. ----
{
  const text = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r/g, '');
  const at = (s: string) => {
    const i = text.indexOf(s);
    assert.ok(i >= 0, `world.ts has no ${s}`);
    return i;
  };
  ok(text.split('this.layoutStream.tellLamps(this.lamps);').length === 3 && text.split('new LayoutStreamer(').length === 3, 'both streamers the world makes are told of the record');
  ok(text.split('this.putLamp(').length === 3 && at('this.putLamp(stood, file, matrix, false, 1) !== ') > 0 && at('this.lamps.drop(stood);') > 0 && text.split('lampOf(').length === 2, "what hangs on a row and what a nest or a camp stands go into the record through one door, and a nest's goes with it");
  ok(at('this.stepLamps(dt, camPos);') > at('perf.end(SEC.sky);'), 'the lamps step after the frame has its sun and its air');
  ok(/  attachCamera\([^\n]*\{\n    this\.portals = portals;\n    this\.lamps\.unseen = this\.roomUnseen;\n/.test(text), 'and ask the portal renderer, as soon as there is one, which rooms nobody sees');
  ok(text.split('this.outdoorLightsStale = true;').length === 3 && at('    this.lamps.clear();') > 0, "the editor's lights are laid again when their file lands or is left, and a world left leaves no lamp");
  ok(Object.keys(LAMP_RANGE).every((k) => { const [lo, hi] = LAMP_RANGE[k as keyof typeof LAMP_RANGE]; const v = START[k as keyof typeof START]; return v >= lo && v <= hi; }), 'every slider starts inside its range');
}
void CRATE;
console.log(`\nlamps: ${checks} checks passed`);
process.exit(0);
