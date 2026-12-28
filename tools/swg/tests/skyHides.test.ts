// A place he hides in the space body viewer is hidden in the game, and two bodies of one name are two bodies: one test through
// both ends of the setting, on made-up systems (never the owner's file). The viewer's own tick is pressed (the block of the
// System tab that draws them, run here with stand-in elements), the choices go through Save to game's writer and the game's own
// reader into the game's motion, and the game's own code then hangs SWG's cards (`SwgSky.useMotion` and `placeByMotion`), plans
// the looks (`skyLookPlans`), makes them (`LookBodies.make` on a stand-in renderer) and dresses the rest (`wearSkyLooks`).
//   1. a moon, a second moon and an extra moon of SWG's, named by no body and hidden: put away, no look planned, none baked, and
//      each moon of the system drawn once; a place neither named nor hidden keeps SWG's rule and wears its look;
//   2. a place both named by a body and hidden is as it was: the body undrawn, SWG's card put away once;
//   3. two bodies he gave one name are two plans, made and let go each by itself;
//   4. a hide follows to a sky that copies this one, by the rule a body's place follows by, and never the other way.
// The checks are gathered and told together at the end. `sky.ts` names its neighbours without an extension, so this suite
// registers the off-proof's loader over today's tree. Run: node tools/swg/tests/skyHides.test.ts
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let passed = 0;
const failed: string[] = [];
const ok = (cond: boolean, what: string): void => {
  if (cond) passed++;
  else failed.push(what);
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
};
const SRC = join(REPO, 'src');
const read = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const THREE = (await import('three')) as typeof import('three');
const { compileSystem } = await load('sky/system/system.js');
const { skyMotionFor, skyPlacesOf } = await load('sky/system/skyMotion.ts');
const LW = await load('sky/bodies/lookWorld.ts');
const LB = await load('sky/bodies/lookBody.ts');
const LM = await load('sky/bodies/lookBodyMath.ts');
const SL = await load('sky/look/skyLooks.ts');
const { SKY_BODIES, cleanBodiesFile } = await load('sky/look/bodiesFile.ts');
const { SwgSky } = await load('world/sky.ts');
const { gameBodiesFile } = (await import(pathToFileURL(join(REPO, 'viewer', 'gameBodies.mjs')).href)) as Any;

// ---------------------------------------------------------------- the made-up system and its two skies
const cel = (name: string, size: number): Any => ({ size, image: { file: `sky/cels_${name}.png` } });
// the copy's sky has no second moon of its own, as some of the game's copied skies have fewer cards than the one they copy
const SKIES: Record<string, Any> = {
  aland: { sun: { size: 0.55 }, moon: { size: 0.8 }, supplementalMoon: { size: 0.4 }, celestials: [cel('ice_moon', 0.8), cel('far_moon', 0.3)] },
  bland: { sun: { size: 0.55 }, moon: { size: 0.8 }, supplementalMoon: null, celestials: [cel('ice_moon', 0.8), cel('far_moon', 0.3)] },
};
const orbit = (id: string, name: string, more: Any = {}): Any => ({ id, kind: 'moon', name, parent: 'home', places: [], look: 'ours', drawn: true, period: 5, radius: 0.004, size: 3, ...more });
const system = (hide: string[], more: Any[] = []): Any => ({
  version: 2, id: 'made', name: 'A made system', hide,
  bodies: [
    { id: 'star', kind: 'star', name: 'The star', places: ['aland:sun'], brightness: 1 },
    { id: 'home', kind: 'planet', name: 'Home', parent: 'star', period: 400, radius: 1, spinHours: 24 },
    orbit('m1', 'First', { start: 10 }),
    orbit('m2', 'Second', { start: 130, period: 9 }),
    ...more,
  ],
  grounds: [{ world: 'aland', body: 'home', lat: 20, lon: 0, dayHours: 4, season: 0 }, { world: 'bland', copy: 'aland' }],
});
const moonLook = (seed: number): Any => ({ name: 'A moon', kind: 'sphere', generated: { recipe: 'moon', seed, dials: {} }, layers: {} });
const USES = Object.fromEntries(['aland', 'bland'].flatMap((w) => ['moon', 'moon2', 'celestial:cels_ice_moon', 'celestial:cels_far_moon'].map((p) => [`${w}:${p}`, 'swgs'])));

/** The choices as the page holds them, through Save to game's writer and the game's own reader. */
const saved = (sys: Any): Any => {
  const page = { looks: { ours: moonLook(3), swgs: moonLook(5) }, uses: USES, starSystems: { made: { applied: true, system: sys } }, systems: {}, pictures: {}, worlds: [], twins: {}, held: {}, places: {} };
  return cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile(page, { at: 'now' })))).file;
};

/** The System tab's own ticks for the places a world's system does not name (its code run as it stands, on stand-in elements): the part of the tab, and the tick it shares with such a place's own page. */
const APP = read('viewer/app.js');
const from = APP.indexOf('  // the places of this world it does not name\n');
const tick = APP.slice(APP.indexOf('function hideTick('), APP.indexOf('/** The bodies that can be added to a system'));
const drawTicks = new Function('M', 'state', 'world', 'sys', 'panel', 'el', 'id', 'possessiveName', 'worldName', 'editableStar', 'systemEdited', tick + APP.slice(from, APP.indexOf('  panel.scrollTop = scroll;', from)));
const NAMES: Record<string, string> = { aland: 'A land', bland: 'B land' };
const allPlaces = Object.keys(SKIES).flatMap((w) => [...skyPlacesOf(w, SKIES[w]).values()].map((p: Any) => ({ id: p.id, zone: w, label: p.id })));
const drawn = (sys: Any, world: string): Any[] => {
  const M = compileSystem(sys, () => null, () => false, { world, placeExists: (p: string) => allPlaces.some((q) => q.id === p) });
  const rows: Any[] = [];
  const el = (tag: string, props: Any = {}, ...kids: Any[]): Any => {
    const e: Any = { tag, props, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false), heard: {}, addEventListener: (n: string, f: () => void) => (e.heard[n] = f) };
    return e;
  };
  drawTicks(M, { places: allPlaces }, world, sys, { append: (e: Any) => rows.push(e) }, el, 'made', (w: string) => `${NAMES[w]}'s`, (w: string) => NAMES[w], () => sys, () => {});
  return rows;
};
const helpWords = (sys: Any, world: string): string => drawn(sys, world).find((r) => r.props.class === 'note').props.text;
const ticks = (sys: Any, world: string): Record<string, { on: boolean; locked: boolean; press: (on: boolean) => void }> => {
  const out: Record<string, Any> = {};
  for (const r of drawn(sys, world).filter((x) => x.props.class === 'ctl check')) {
    const [cb, ...rest] = r.kids[0].kids;
    const id = rest.find((k: Any) => k.tag === 'code').props.text;
    out[id] = { on: !!cb.checked, locked: !!cb.disabled, press: (on: boolean) => { cb.checked = on; cb.heard.change(); } };
  }
  return out;
};

/** SWG's cards of a world hung as the sky hangs them, then the game's own motion followed and one frame of it placed. */
const slotOf = (id: string): string => id.slice(id.indexOf(':') + 1);
const skyOf = (world: string, file: Any): Any => {
  const data = SKIES[world];
  SKY_BODIES.file = file;
  const motion = skyMotionFor(file.systems, world, world, data);
  const sprite = (size: number): Any => {
    const s: Any = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true }));
    s.scale.setScalar((2 * size * 3500) / 3);
    s.material.opacity = 0.77; // SWG's own rule's: what a card nothing else places keeps
    return s;
  };
  const sky: Any = Object.create(SwgSky.prototype);
  Object.assign(sky, {
    motionCards: [], motion: null, data, overcast: 0, sunPictures: false, sun: [sprite(data.sun.size)], supplementalSun: [], moon: [sprite(data.moon.size)],
    supplementalMoon: data.supplementalMoon ? [sprite(data.supplementalMoon.size)] : [], celestials: data.celestials.map((d: Any) => ({ data: d, sprites: [sprite(d.size)] })),
  });
  const at: Record<string, Any> = {};
  const cards: Any[] = [];
  for (const p of skyPlacesOf(world, data).values()) {
    if (p.slot !== 'moon' && p.slot !== 'moon2' && p.slot !== 'celestial') continue;
    const s = p.slot === 'moon' ? sky.moon[0] : p.slot === 'moon2' ? sky.supplementalMoon[0] : sky.celestials[p.index].sprites[0];
    at[slotOf(p.id)] = s;
    cards.push({ held: null, slot: p.slot, file: p.slot === 'celestial' ? data.celestials[p.index].image.file : 'sky/moon.png', map: null, disc: s, glow: null, air: { kind: 'airless' } });
  }
  sky.useMotion(motion);
  const plans = LW.skyLookPlans(world, cards, new THREE.Group(), 60, 3500, motion, () => null);
  motion.at({ count: 1000.31 });
  sky.placeByMotion(motion);
  const stands = (slot: string): string => (at[slot].material.opacity === 0.77 ? "SWG's rule" : at[slot].visible ? "the system's" : at[slot].scale.x <= 1e-5 && at[slot].material.opacity === 0 ? 'put away' : 'half away');
  /** The places a disc picture is baked for behind the screen, where the plans `drawn` were made whole. */
  const baked = async (drawn: Any[]): Promise<string[]> => {
    await SL.wearSkyLooks(world, cards, { beginScreen() {}, bake: async () => null }, LW.lookPlaces(drawn, motion));
    return (await load('sky/look/lookPictures.ts')).LOOKS_WORN.worn.map((w: Any) => slotOf(w.place)).sort();
  };
  return { motion, plans, stands, baked, sky, rows: sky.motionCards.map((c: Any) => slotOf(c.place)) };
};
const at = (plans: Any[]): string[] => plans.map((p) => slotOf(p.place)).sort();
const HIDDEN = ['moon', 'moon2', 'celestial:cels_ice_moon'];

// ---------------------------------------------------------------- 1. hidden in the viewer, hidden in the game
{
  const sys = system([]);
  const open = skyOf('aland', saved(sys));
  ok([...HIDDEN, 'celestial:cels_far_moon'].every((s) => open.stands(s) === "SWG's rule") && open.plans.length === 6, "nothing hidden: SWG's four moons keep its rule, each wearing its look beside the system's two");
  // the owner's way: each tick pressed, the panel drawn again after each as the page does
  for (const s of HIDDEN) ticks(sys, 'aland')[`aland:${s}`].press(true);
  const t = ticks(sys, 'aland');
  ok(sys.hide.length === 3 && HIDDEN.every((s) => t[`aland:${s}`].on && !t[`aland:${s}`].locked) && !t['aland:celestial:cels_far_moon'].on, "the viewer's ticks hide the three and show them hidden, and can be taken back there");
  const g = skyOf('aland', saved(sys));
  for (const s of HIDDEN) ok(g.stands(s) === 'put away', `SWG's ${s}, hidden and named by no body, is put away (${g.stands(s)})`);
  ok(HIDDEN.every((s) => !at(g.plans).includes(s)), `no look is planned for a hidden place (planned: ${at(g.plans).join(', ')})`);
  const whole = await g.baked(g.plans);
  const none = await g.baked([]);
  ok(whole.length === 0, `behind the loading screen no picture is baked for a hidden place where the looks were made (${whole.join(', ') || 'none'})`);
  ok(none.join() === 'celestial:cels_far_moon', `nor where none was made in time: only the place he left alone (${none.join(', ')})`);
  const ours = g.plans.filter((p: Any) => p.byMotion).map((p: Any) => g.motion.items[p.item].name).sort();
  ok(ours.join() === 'First,Second' && g.plans.length === 3, `each moon of the system is drawn once (${ours.join(', ')}; ${g.plans.length} looks in all)`);
  ok(g.stands('celestial:cels_far_moon') === "SWG's rule" && at(g.plans).includes('celestial:cels_far_moon') && !g.rows.includes('celestial:cels_far_moon'), "a place neither named nor hidden keeps SWG's rule and wears its look");
  // and taken back
  for (const s of HIDDEN) ticks(sys, 'aland')[`aland:${s}`].press(false);
  const back = skyOf('aland', saved(sys));
  ok(sys.hide.length === 0 && HIDDEN.every((s) => back.stands(s) === "SWG's rule") && back.plans.length === 6, 'unticked, they are as they were');
}

// ---------------------------------------------------------------- 2. both named and hidden: as before
{
  const g = skyOf('aland', saved(system(['aland:moon2'], [orbit('m3', 'Third', { places: ['aland:moon2'], start: 40 })])));
  const it = g.motion.items.find((x: Any) => x.name === 'Third');
  ok(it.place === 'aland:moon2' && !it.drawn && g.stands('moon2') === 'put away' && g.rows.filter((r: string) => r === 'moon2').length === 1, "a place a body stands at and he hides: the body undrawn, SWG's card put away, once");
}

// ---------------------------------------------------------------- 3. two bodies of one name
{
  // the viewer names every added moon "New moon"
  const g = skyOf('aland', saved(system([], [orbit('moon1', 'New moon', { start: 60 }), orbit('moon2', 'New moon', { start: -60, look: 'swgs' })])));
  const twins = g.plans.filter((p: Any) => p.byMotion && g.motion.items[p.item].name === 'New moon');
  ok(twins.length === 2 && twins[0].place !== twins[1].place && twins[0].item !== twins[1].item && twins.map((p: Any) => p.id).sort().join() === 'ours,swgs', `two added moons of one name are two plans, each its own look (${twins.map((p: Any) => `${p.place} ${p.id}`).join('; ')})`);
  // made on a stand-in renderer that draws nothing, and one of them let go
  const pixels = async (_t: unknown, _x = 0, _y = 0, w = 1, h = 1): Promise<Uint8Array> => Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 37 + 11) & 255);
  const stand: Any = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, clear() {}, compileAsync: async () => {}, readRenderTargetPixelsAsync: pixels, getClearColor: (c: unknown) => c, getClearAlpha: () => 1, setClearColor() {}, getDrawingBufferSize: (v: Any) => v.set(1920, 1080) };
  LB.LOOK_BODY_IN.screenH = 1440;
  const set = await LB.LookBodies.make(stand, twins, 2);
  const madeTwo = set.count === 2 && new Set(set.places()).size === 2;
  const keeps = set.places()[1];
  set.drop(set.bodies[0]);
  ok(madeTwo && set.count === 1 && set.places()[0] === keeps && set.bodies[0].card.parent !== null, 'both are made, and letting one go keeps the other in the sky');
  set.dispose(() => {});
  const [a, b] = twins.map((p: Any) => p.place);
  LM.notePutOff(a, 'its kit not landed');
  ok(LM.putOffWords([a]).includes('its kit not landed') && !!b && !LM.putOffWords([b]).includes('its kit not landed'), "one put off to the next screen is not the other's reason");
}

// ---------------------------------------------------------------- 4. a copied sky
{
  const sys = system(HIDDEN.map((s) => `aland:${s}`));
  const g = skyOf('bland', saved(sys));
  const here = ['moon', 'celestial:cels_ice_moon'];
  for (const s of here) ok(g.stands(s) === 'put away' && !at(g.plans).includes(s), `the copied sky's ${s} is hidden as the sky it copies has it (${g.stands(s)})`);
  ok(g.stands('celestial:cels_far_moon') === "SWG's rule" && (await g.baked(g.plans)).length === 0 && g.plans.length === 3 && [...g.motion.hides.keys()].every((p: string) => p.startsWith('bland:')) && g.motion.hides.size === 2, 'and nothing else is: no place it has not, none of the other world, no picture baked');
  const t = ticks(sys, 'bland');
  const FROM = / A greyed tick is a place hidden on A land, whose sky this copies: untick it there\.$/;
  ok(here.every((s) => t[`bland:${s}`].on && t[`bland:${s}`].locked) && FROM.test(helpWords(sys, 'bland')), `the copy's ticks show them hidden and are not to be pressed there, and the page says where they are hidden (${helpWords(sys, 'bland').slice(-93)})`);
  ok(!t['bland:celestial:cels_far_moon'].on && !t['bland:celestial:cels_far_moon'].locked && !/greyed/.test(helpWords(sys, 'aland')) && !/greyed/.test(helpWords(system([]), 'bland')), 'a place not hidden is an open tick, and where no hide comes from another world the page says nothing of one');
  ok(/is hidden on B land too, whose sky copies this one\.$/.test(helpWords(sys, 'aland')) && !/too, whose/.test(helpWords(sys, 'bland')), `the page says where a hide reaches on the sky that is copied, and says nothing of it on the copy (${helpWords(sys, 'aland').slice(-70)})`);

  // a hide made on the copy is the copy's own
  const own = system([]);
  ticks(own, 'bland')['bland:moon'].press(true);
  ok(own.hide.join() === 'bland:moon' && skyOf('bland', saved(own)).stands('moon') === 'put away' && skyOf('aland', saved(own)).stands('moon') === "SWG's rule", 'a hide made on the copy hides it there and does not travel back');
  const to = ticks(own, 'bland')['bland:moon'];
  ok(to.on && !to.locked && !ticks(own, 'aland')['aland:moon'].on, "and its tick is the copy's own, to be taken back there");

  // a body whose place follows is hidden with it; one given its place on the copy itself is not (the page has no tick for a place
  // a body takes, so nothing there could bring it back)
  const named = system(['aland:moon2', 'aland:moon'], [orbit('m3', 'Third', { places: ['aland:moon'], start: 40 }), orbit('m4', 'Fourth', { places: ['bland:celestial:cels_ice_moon'], start: 80 })]);
  named.hide.push('aland:celestial:cels_ice_moon');
  const n = skyOf('bland', saved(named));
  const item = (name: string): Any => n.motion.items.find((x: Any) => x.name === name);
  ok(item('Third').place === 'bland:moon' && !item('Third').drawn && n.stands('moon') === 'put away', "a body whose place and whose hide both follow to the copy is undrawn there as it is on the world it copies");
  ok(item('Fourth').place === 'bland:celestial:cels_ice_moon' && item('Fourth').drawn && n.stands('celestial:cels_ice_moon') === "the system's", "a hide does not follow onto a place a body takes on the copy itself: that body is drawn there");
}

console.log(`${passed} passed, ${failed.length} failed`);
// (the looks' own waits would keep node waiting after the last word, as in the look bodies' suite)
process.exit(failed.length ? 1 : 0);
