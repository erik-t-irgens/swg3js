// Where the space body viewer hangs SWG's planets, and the System view's camera. The planets' places come out of the converted
// packs the game reads (`skyOfPack` in `src/sky/system/places.js`, the server's `/api/skies`): they came from a list beside the
// repo before, and a machine without it hung every planet of SWG's on one spot (yaw 0, pitch 30). The packs here are made up.
//   node tools/swg/tests/viewerPlaces.test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { skyOfPack, buildPlaces, unknownPlace, skyDirection } = await import(new URL('../../../src/sky/system/places.js', import.meta.url).href);
const { viewerPaths, viewerMiddleware } = await import(new URL('../../../viewer/server.mjs', import.meta.url).href);
const { Orrery } = await import(new URL('../../../src/sky/look/orrery.js', import.meta.url).href);
const { compileSystem, makeSkyState, skyAt } = await import(new URL('../../../src/sky/system/system.js', import.meta.url).href);
const { draftSystem } = await import(new URL('../../../src/sky/system/drafts.js', import.meta.url).href);

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('FAIL', what); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// ---------------------------------------------------------------- a made-up zone and a made-up ground
const picture = (file) => ({ file, alphaMode: 'MASK', hasAlpha: true });
const ZONE_SKY = {
  sunElevationDegrees: 67.5, sun: { shader: 's', size: 0.7, glowSize: 1, image: picture('sky/sun.png') }, moon: { shader: 'm', size: 0.3, glowSize: 0, image: picture('sky/moon.png') },
  supplementalSun: null, supplementalMoon: null, celestials: [{ shader: 'c', size: 0.6, yaw: 0, pitch: 20, pitchDirection: 0, cycleTime: 0, image: picture('sky/cel.png') }],
  stars: { count: 9 }, nightSky: null, space: { celestials: [{ shader: 'g', size: 0.5, yaw: -21, pitch: 3, image: picture('sky/star.png') }] },
};
const ZONE = {
  planet: 'here', title: 'Here System',
  planets: [
    { appearance: 'appearance/planet_here.pln', direction: [-200, 0, -200], radius: 100, size: 2, texture: 'space/planet_here.png' },
    { appearance: 'appearance/planet_moon.pln', direction: [300, 0, 0], radius: 30, size: 1, texture: null },
    { appearance: 'appearance/planet_moon.pln', direction: [0, 500, -500], radius: 30, size: 1, texture: null },
  ],
};
const GROUND_SKY = {
  sunElevationDegrees: 67.5, sun: { shader: 's', size: 0.6, glowSize: 0.8, image: picture('sky/sun_single.png'), glowImage: picture('sky/sunglow2.png') },
  supplementalSun: { shader: 's', size: 0.5, glowSize: 0, yaw: -18, pitch: 10, image: picture('sky/sun_single.png') }, moon: null, supplementalMoon: null,
  celestials: [{ shader: 'c', size: 1, yaw: 30, pitch: 150, pitchDirection: 1, cycleTime: 0, image: picture('sky/cels_giant.png') }], stars: { count: 5 }, nightSky: { image: picture('sky/nebula.png') }, space: null,
};
const EXTRAS = [
  { id: 'space_here:station', zone: 'space_here', what: 'a station', start: { size: 2, yaw: 12, pitch: 3, distance: 500 } },
  { id: 'space_mine:giant', zone: 'space_mine', what: 'a giant', start: { size: 40, yaw: 50, pitch: -20, distance: 900 } },
];
{
  const skies = new Map([['here', skyOfPack('here', GROUND_SKY)], ['space_here', skyOfPack('space_here', ZONE_SKY, ZONE)]]);
  const places = buildPlaces(skies, EXTRAS);
  const at = new Map(places.map((p) => [p.id, p]));
  const planet = at.get('space_here:planet_here');
  // the game hangs a zone's body along its direction with X turned over (`world.ts`)
  const d = skyDirection(planet.swg.yaw, planet.swg.pitch);
  ok(near(d.x, Math.SQRT1_2) && near(d.y, 0) && near(d.z, -Math.SQRT1_2) && near(planet.swg.distance, Math.hypot(200, 200)), `a zone's planet hangs where its pack points, as the game hangs it (yaw ${planet.swg.yaw})`);
  ok(near(planet.swg.size, (2 * Math.asin(100 / Math.hypot(200, 200)) * 180) / Math.PI), 'as big across as its radius over its distance');
  ok(at.has('space_here:planet_moon#1') && at.has('space_here:planet_moon#2') && near(at.get('space_here:planet_moon#2').swg.pitch, 45), 'two of one name are two, in the pack\'s order');
  ok(![...at.keys()].some((k) => /^space_here:(sun|moon|celestial)/.test(k)) && skies.get('space_here').stars.length === 1, 'the ground sky\'s sun and moons a zone\'s file also carries are left out, its stars are not');
  ok(planet.label === 'Here System: here' && skies.get('space_here').planet === 'here', 'the zone\'s own title');
  ok([...at.keys()].filter((k) => k.startsWith('here:')).join() === 'here:sun,here:sun2,here:celestial:cels_giant', 'a ground\'s slots and celestials, none where the sky has none');
  ok(at.get('here:sun2').swg.yaw === -18 && at.get('here:celestial:cels_giant').swg.pitch === 150 && at.get('here:sun').glowSize === 0.8 && skies.get('here').nightSky === 'nebula', 'with the sky file\'s own numbers');
  ok(at.get('space_here:station').swg.yaw === 12 && at.get('space_here:station').swg.distance === 500 && !at.get('space_here:station').unplaced, 'a place of ours in a zone stands where its row says');

  // no pack: nothing is hung in a zone that is not there
  const bare = new Map(buildPlaces(new Map([['space_mine', skyOfPack('space_mine', ZONE_SKY, ZONE)]]), EXTRAS).map((p) => [p.id, p]));
  ok(bare.get('space_here:station').unplaced === true && bare.get('space_mine:giant').unplaced === false && bare.get('space_mine:giant').swg.yaw === 50, 'without its zone\'s pack a place of ours has nowhere to hang; a zone of his own keeps its places');
  ok(unknownPlace('space_here:planet_here').unplaced === true, 'nor has a saved place no pack here holds');
  const app = fs.readFileSync(path.join(ROOT, 'viewer/app.js'), 'utf8');
  // the page's own words about them, run as they stand over a made-up state
  const line = (from) => { const i = app.replace(/\r\n/g, '\n').indexOf(from); const t = app.replace(/\r\n/g, '\n').slice(i); return i < 0 ? '' : t.slice(0, t.indexOf('\n')); };
  const state = { viewer: { gameLook: true }, skies: new Map([['here', {}], ['space_mine', {}]]), places: [], placesById: new Map(), placeEdits: {}, uses: {} };
  const put = (id, unplaced) => { const p = { ...unknownPlace(id), unplaced }; state.places.push(p); state.placesById.set(id, p); return p; };
  const gone = put('there:sun', true), lost = put('there:moon', true), here = put('here:sun', false);
  put('space_there:planet_there', true);
  let followed = null;
  const page = new Function('state', 'skyModel', 'effective', `${line('const unconverted = ')}\n${line('const drawnAsGame = ')}\n${line('const hangs = ')}\n${line('const sizeOfPlace = ')}\nreturn { unconverted, drawnAsGame, hangs, sizeOfPlace };`)(state, (w) => (w === 'there' ? followed : null), (p, e) => ({ ...p.swg, ...(e[p.id] || {}) }));
  ok(page.unconverted('there') && page.unconverted('space_there') && !page.unconverted('here') && !page.unconverted('space_mine') && !page.unconverted('space_new'), 'a zone of SWG\'s with no pack here is known from one of his own and from one nobody has');
  ok(!page.hangs(gone) && !page.hangs(lost) && page.hangs(here), 'a place no pack here holds is not drawn');
  ok(page.drawnAsGame('here') && !page.drawnAsGame('there'), 'a world with no pack here is not drawn as the game does, which has no sky for it: its bodies fell on one spot');
  followed = { model: { itemOf: new Map([['there:sun', 0]]) } };
  ok(page.hangs(gone) && !page.hangs(lost), 'but where a system its sky follows gives it a place');
  ok(page.sizeOfPlace('there:sun') === null && page.sizeOfPlace('here:sun') === 10, 'the system\'s own size with it, never the unknown place\'s');
  state.placeEdits['there:sun'] = { size: 3 };
  ok(page.sizeOfPlace('there:sun') === 3, 'unless he chose one');
  const zoneSums = fs.readFileSync(path.join(ROOT, 'viewer/zoneChoices.js'), 'utf8');
  ok(/const places = p\.space \? zonePlacesOf\(p\.zone\) : asGame \? gamePlacesOf\(p, away\) : \[\.\.\.state\.places\.filter\(\(q\) => q\.zone === p\.zone && !q\.stand && hangs\(q\) && !away\.has\(q\.id\)\)/.test(app) && /z\.places\.filter\(\(p\) => !z\.hide\.has\(p\.id\) && !z\.gone\.has\(p\.id\) && page\.hangs\(p\)\)/.test(zoneSums) && /const own = state\.places\.filter\(\(q\) => q\.zone === p\.zone && !q\.stand && !q\.unplaced &&/.test(app) && /const asGame = !p\.space && drawnAsGame\(p\.zone\);/.test(app), 'the page\'s own stage asks that, and the game\'s draws none');
  ok(/if \(unconverted\(zone\)\) return \{ ok: false, zone,/.test(app) && /if \(unconverted\(id\)\) \{ setStatus\(/.test(app) && /if \(p\.space && unconverted\(p\.zone\)\) panel\.append\(unplacedNote\(p\.zone\)\);/.test(app), 'and such a zone is never made anew as one of his, nor its sun set from a made-up one');
  ok(/if \(p\.unplaced\) \{\s*panel\.append\(unplacedNote\(p\.zone\)\);\s*panel\.scrollTop = scroll;\s*return;/.test(app), 'and its page says so in place of dials that would move it from nowhere');
}

// ---------------------------------------------------------------- the server: a machine with packs and no list
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-places-'));
try {
  const put = (rel, o) => { const f = path.join(TMP, 'packs', rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };
  put('here/sky.json', GROUND_SKY);
  put('space_here/sky.json', ZONE_SKY);
  put('space_here/space.json', ZONE);
  put('space_broken/sky.json', '{"sun":');
  put('ships/manifest.json', {});
  const server = http.createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const P = { ...viewerPaths({ SBV_PACKS: path.join(TMP, 'packs'), SBV_SURVEY: path.join(TMP, 'nowhere') }, ROOT), port: server.address().port };
  const logs = [];
  const mw = viewerMiddleware(P, (s) => logs.push(s));
  server.on('request', (req, res) => mw(req, res, () => { res.statusCode = 418; res.end(); }));
  const r = await fetch(`http://127.0.0.1:${P.port}/api/skies`);
  const got = await r.json();
  ok(r.status === 200 && got.skies.map((s) => s.id).join() === 'here,space_here' && got.folder === P.packs, `every pack with a sky, and no other (${got.skies.map((s) => s.id).join()})`);
  ok(JSON.stringify(got.skies[1]) === JSON.stringify(skyOfPack('space_here', ZONE_SKY, ZONE)), 'each as the places are built from it');
  ok(logs.length === 1 && logs[0].includes('space_broken'), 'a pack that cannot be read is left out and said');
  P.packs = path.join(TMP, 'none');
  const none = await (await fetch(`http://127.0.0.1:${P.port}/api/skies`)).json();
  ok(none.skies.length === 0, 'no packs at all: an empty answer, no failure');
  await new Promise((done) => server.close(done));
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}

// ---------------------------------------------------------------- the System view's camera
{
  const over = {};
  globalThis.window = { devicePixelRatio: 1, addEventListener: (k, h) => { over[k] = h; } };
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const on = {};
  const canvas = { clientWidth: 1000, clientHeight: 700, width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener: (k, h) => { on[k] = h; }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} };
  const said = [];
  const o = new Orrery(canvas, { onSelect: (i) => said.push(['select', i]), onDrag: (i, d) => said.push(['drag', i, d]) });
  const sys = draftSystem('naboo');
  const model = compileSystem(sys, () => null, () => false, { world: 'naboo' });
  const out = makeSkyState(model);
  skyAt(model, 0.3, out);
  o.setModel(model, out);
  const draw = () => { o.draw({}); return Array.from({ length: model.n }, (_, i) => [o.screen[4 * i], o.screen[4 * i + 1]]); };
  const shift = (a, b) => a.map((v, i) => [b[i][0] - v[0], b[i][1] - v[1]]);
  const event = (x, y, button = 0, more = {}) => ({ clientX: x, clientY: y, button, buttons: 1, ctrlKey: false, pointerId: 1, target: canvas, preventDefault() { said.push(['kept']); }, ...more });
  const right = (x, y, dx, dy, more) => { on.pointerdown(event(x, y, 2, more)); on.pointermove(event(x + dx / 2, y + dy / 2)); on.pointermove(event(x + dx, y + dy)); on.pointerup(event(x + dx, y + dy)); };

  const start = draw();
  const w = model.worldI, sun = start[model.sunI];
  ok(near(sun[0], 500) && near(sun[1], 360), 'it opens on the sun');
  right(300, 200, 120, -45);
  let now = draw();
  ok(shift(start, now).every(([x, y]) => near(x, 120, 1e-6) && near(y, -45, 1e-6)), 'a right-drag moves the whole system with the pointer, pixel for pixel');
  o.view.zoom = 6.5; o.view.yaw = 71; o.view.tilt = 33;
  const zoomed = draw();
  right(10, 10, -210, 95);
  now = draw();
  ok(shift(zoomed, now).every(([x, y]) => near(x, -210, 1e-6) && near(y, 95, 1e-6)), 'the same at another zoom, turned and tilted');

  // what stands in the middle stays there through a zoom and a turn: the camera looks at it, not at the sun
  const left = (x, y, dx, dy) => { ok(o.hit(x, y) < 0, 'on empty sky'); on.pointerdown(event(x, y)); on.pointermove(event(x + dx, y + dy)); on.pointerup(event(x + dx, y + dy)); };
  right(500, 360, 500 - now[w][0], 360 - now[w][1]);
  draw();
  for (const [zoom, dx, dy] of [[1, 0, 0], [40, 220, -90], [40, -333, 150], [0.8, 90, 60]]) {
    o.view.zoom = zoom;
    const before = draw();
    if (dx) left(3, 3, dx, dy);
    now = draw();
    ok(near(now[w][0], 500, 1e-6) && near(now[w][1], 360, 1e-6), `the world brought to the middle stays there at zoom ${zoom}, turned by ${dx} and ${dy}`);
    ok(!dx || shift(before, now).some(([x, y]) => Math.hypot(x, y) > 5), 'while the rest turns round it');
  }
  const held = draw();
  o.lookAtNearest();
  ok(shift(held, draw()).every(([x, y]) => near(x, 0, 1e-6) && near(y, 0, 1e-6)), 'taking hold of the body in the middle moves nothing on the screen');
  canvas.clientWidth = 1600; canvas.clientHeight = 900;
  now = draw();
  ok(near(now[w][0], 800, 1e-6) && near(now[w][1], 460, 1e-6), 'and in a window of another size');
  canvas.clientWidth = 1000; canvas.clientHeight = 700;

  // a body is dragged along its orbit from where it is drawn, wherever the camera was moved
  o.frame();
  right(500, 360, 160, 70);
  now = draw();
  ok(Math.abs(o.dragAngle(w, now[w][0], now[w][1])) < 0.1, 'a body under the pointer is where its orbit is taken hold of, after a move too');

  // the buttons: the right one never takes hold of a body or picks it, the left one still does
  said.length = 0;
  right(now[w][0], now[w][1], 30, 0);
  ok(!said.some(([k]) => k !== 'kept') && o.drag === null, 'a right-drag that starts on a body moves the camera and leaves the body be');
  now = draw();
  on.pointerdown(event(now[w][0], now[w][1], 0));
  ok(said.some(([k, i]) => k === 'select' && i === w) && !o.drag.move, 'the left button still picks it');
  on.pointerup(event(0, 0));
  const yaw = o.view.yaw;
  on.pointerdown(event(5, 5, 0));
  const pan = [...o.view.pan];
  on.pointermove(event(55, 5)); on.pointerup(event(55, 5));
  ok(o.view.yaw === yaw + 20 && o.view.pan.every((v, i) => v === pan[i]), 'and still turns the view on empty sky, round where the camera looks');
  on.pointerdown(event(5, 5, 0, { ctrlKey: true })); ok(o.drag.move === true, 'Control and a click, a Mac\'s right button, moves it'); on.pointerup(event(5, 5));
  const kept = (e) => { said.length = 0; over.contextmenu(e); return said.length === 1; };
  ok(kept(event(5, 5, 2)), 'no menu of the browser\'s opens over it');
  right(300, 300, 10, 500);
  ok(kept(event(310, 800, 2, { target: {} })), 'nor over what lies beside it when a right-drag is let go there');
  o.quiet = 0;
  ok(!kept(event(310, 800, 2, { target: {} })), 'and at any other time the page\'s menus are the browser\'s own');

  // a button let go where the page could not see it holds nothing
  for (const [button, what] of [[2, 'right'], [0, 'left']]) {
    on.pointerdown(event(5, 5, button));
    on.pointermove(event(400, 300, 0, { buttons: 0 }));
    ok(o.drag === null && canvas.style.cursor === '', `a ${what} button let go outside the page is noticed at the next move`);
  }
  on.pointerdown(event(5, 5, 2)); on.lostpointercapture(event(5, 5)); ok(o.drag === null, 'and where the browser takes the pointer away');

  // moved far aside and then turned: every body can still be brought to the middle
  o.frame();
  o.view.tilt = 7; o.view.zoom = 0.5;
  draw();
  right(500, 360, 440, 0);
  left(3, 3, 225, 0);
  o.view.zoom = 10;
  now = draw();
  for (let i = 0; i < model.n; i++) {
    for (let k = 0; k < 4; k++) { right(500, 360, 500 - now[i][0], 360 - now[i][1]); now = draw(); }
    ok(near(now[i][0], 500, 1e-6) && near(now[i][1], 360, 1e-6), `after a far move and a turn, ${model.sys.bodies[i].name} still comes to the middle`);
  }

  // an edit keeps the camera where it is; another system starts at its own middle
  const again = compileSystem(sys, () => null, () => false, { world: 'naboo' });
  const at = [...o.view.pan];
  o.setModel(again, out);
  ok(o.view.pan.every((v, i) => v === at[i]) && at.some((v) => v !== 0), 'an edit of the system leaves the camera where it was');
  const other = compileSystem(draftSystem('corell'), () => null, () => false, {});
  const theirs = makeSkyState(other);
  skyAt(other, 0.3, theirs);
  o.setModel(other, theirs);
  o.draw({});
  ok(near(o.screen[4 * other.sunI], 500) && near(o.screen[4 * other.sunI + 1], 360), 'another system opens on its own sun');
  o.view.centre = 'world';
  o.frame();
  ok(o.view.centre === 'sun', 'the whole system is seen round its sun, whatever it was centred on');
  o.setModel(model, out);
  o.view.zoom = 1;

  // never lost
  for (let k = 0; k < 60; k++) right(500, 350, 400, 300);
  ok(Math.hypot(...o.view.pan) <= 3 + 1e-9 && Math.hypot(...o.view.pan) > 1.5, 'the camera cannot be moved out of reach of the system');
  o.frame();
  ok(draw().every((q, i) => near(q[0], start[i][0], 1e-6) && near(q[1], start[i][1], 1e-6)), 'F, or the button, shows the whole system again as it opened');
  const app = fs.readFileSync(path.join(ROOT, 'viewer/app.js'), 'utf8');
  ok(/if \(state\.mode === 'system'\) \{ wholeSystem\(\); return; \}/.test(app) && /\$\('sysFrame'\)\.addEventListener\('click', wholeSystem\)/.test(app) && /orrery\.frame\(\);\s*\$\('sysCentre'\)\.value = orrery\.view\.centre;/.test(app) && /orrery\.view\.centre = \$\('sysCentre'\)\.value; orrery\.recentre\(\);/.test(app), 'the page hands F, its button and the choice of centre to it');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);