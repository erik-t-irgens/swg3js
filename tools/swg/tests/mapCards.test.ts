// The map window with its search and its cards (`src/ui/mapUi.ts`, `mapSide.ts`), and the System Map beside it
// (`hyperspaceUi.ts`): a click opens a card and never takes anybody anywhere, going is a button, `/` and Enter find and
// pick, the way to what you are guided to is drawn, and what is picked on one of the two space windows is picked on the other.
//
// The real windows against a stand-in page whose elements hear events, with a 2D canvas that writes down what it is asked to
// draw and a renderer that draws nothing. Everything in the world is made up. Run: node tools/swg/tests/mapCards.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Any = any;
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ---- the stand-in page ---------------------------------------------------------------------------------
const ops: Any[] = [];
const ctx2d = (): Any => ({
  font: '', textBaseline: '', textAlign: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, lineJoin: '', lineCap: '', imageSmoothingEnabled: true,
  setTransform() {}, fillRect() {}, strokeRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, rect() {}, closePath() {},
  beginPath() { ops.push({ op: 'begin' }); },
  moveTo(x: number, y: number) { ops.push({ op: 'move', x, y }); },
  lineTo(x: number, y: number) { ops.push({ op: 'line', x, y }); },
  arc(x: number, y: number, r: number) { ops.push({ op: 'arc', x, y, r }); },
  stroke() { ops.push({ op: 'stroke', style: this.strokeStyle }); },
  fill() {},
  fillText(text: string, x: number, y: number) { ops.push({ op: 'text', text, x, y }); },
  setLineDash(d: number[]) { ops.push({ op: 'dash', d: d.slice() }); },
  measureText: (s: string) => ({ width: s.length * 7 }),
});
let focused: Any = null;
function el(tag = 'div'): Any {
  const classes = new Set<string>();
  const found = new Map<string, Any>();
  const heard = new Map<string, ((e: Any) => void)[]>();
  let words = '';
  const e: Any = {
    tagName: tag.toUpperCase(), children: [] as Any[], parentElement: null, hidden: false, title: '', innerHTML: '', id: '', type: '', checked: false, offsetWidth: 0, offsetHeight: 0, style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, value: '', disabled: false, scrollTop: 0,
    classList: { add: (n: string) => void classes.add(n), remove: (n: string) => void classes.delete(n), toggle: (n: string, on = !classes.has(n)) => void (on ? classes.add(n) : classes.delete(n)), contains: (n: string) => classes.has(n) },
    appendChild(k: Any) { k.parentElement?.children.splice(k.parentElement.children.indexOf(k), 1); k.parentElement = e; e.children.push(k); return k; },
    append(...ks: Any[]) { for (const k of ks) e.appendChild(k); },
    insertBefore: (k: Any) => e.appendChild(k),
    prepend: (k: Any) => e.appendChild(k),
    remove() { e.parentElement?.children.splice(e.parentElement.children.indexOf(e), 1); e.parentElement = null; },
    insertAdjacentHTML() {}, setPointerCapture() {}, scrollIntoView() {}, select() {},
    focus() { focused = e; }, blur() { if (focused === e) focused = null; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener(type: string, f: (e: Any) => void) { heard.set(type, [...(heard.get(type) ?? []), f]); },
    removeEventListener() {},
    /** An event as the page would send it: answers whether it was kept from going on. */
    fire(type: string, over: Any = {}) { const ev = { type, target: e, button: 0, pointerId: 1, code: '', key: '', stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...over }; for (const f of heard.get(type) ?? []) f(ev); return ev; },
    click: () => (e.disabled ? null : e.fire('click')),
    querySelector(sel: string) { let hit = found.get(sel); if (!hit) { hit = el(); found.set(sel, hit); } return hit; },
    querySelectorAll: () => [] as Any[],
    getContext: (kind: string) => (kind === '2d' ? ctx2d() : null),
  };
  Object.defineProperty(e, 'className', { get: () => [...classes].join(' '), set: (v: string) => { classes.clear(); for (const p of String(v).split(/\s+/)) if (p) classes.add(p); } });
  // Words written over an element take its children with them, as the page's do.
  Object.defineProperty(e, 'textContent', { get: () => words, set: (v: string) => { words = String(v); e.children.length = 0; } });
  Object.defineProperty(e, 'firstElementChild', { get: () => e.children[0] ?? (found.get('^') ?? (found.set('^', el()), found.get('^'))) });
  Object.defineProperty(e, 'lastElementChild', { get: () => e.children[e.children.length - 1] ?? (found.get('$') ?? (found.set('$', el()), found.get('$'))) });
  return e;
}
const page = el();
const win = el('window');
const g = globalThis as Any;
g.document = { createElement: (t: string) => el(t), createTextNode: (t: string) => Object.assign(el(), { textContent: t }), getElementById: () => null, head: el(), documentElement: el() };
g.window = Object.assign(win, { devicePixelRatio: 1, setInterval: () => 1, clearInterval() {} });
g.Image = class { onload: unknown = null; onerror: unknown = null; src = ''; };
g.Path2D = class {};
g.requestAnimationFrame = () => 1;
g.cancelAnimationFrame = () => {};
g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let clock = 1000;
g.performance = { now: () => clock };

const { MapUi } = await import('../../../src/ui/mapUi.ts');
const { HyperspaceUi } = await import('../../../src/ui/hyperspaceUi.ts');
const { makeThing } = await import('../../../src/ui/mapRules.ts');
const { COL, colourOf } = await import('../../../src/core/palette.ts');
const { SERVICE_TUNE } = await import('../../../src/ui/serviceMarks.ts');

// ---- a made-up world and what the game would be asked ---------------------------------------------------
const alta = { name: 'Mos Alta', x: 0, z: 0, r: 400, kind: 'city' as const };
const pois: Any[] = [alta, { name: 'Ben House', x: 3000, z: 2000, r: 0, kind: 'place', desc: 'Empty.' }, { name: 'Mos Alta Starport', x: 200, z: 100, r: 0, kind: 'starport' }];
const services = [{ kind: 'bank', x: -150, z: 0 }, { kind: 'terminal_mission', x: 60, z: 60 }];
let space = false;
let piloting = true;
let pick = '';
let guide: Any = null;
let yours: Any[] = [];
const calls: Record<string, Any[]> = { teleport: [], mark: [], markThing: [], guide: [], hyperspace: [], pick: [] };
const me = { x: -1000, y: 0, z: 1000, heading: 0, altitude: null as number | null };
const pack = { zone: 'space_x', stations: [{ name: 'sta', title: 'Far Station', description: 'A big one.', x: 500, y: 0, z: 0, radius: 100 }], hyperspace: { points: [{ id: 'p0', name: 'Edge', x: -3000, y: 200, z: 0 }] }, nebulae: [{ name: 'main_right', x: 0, y: 0, z: 900, radius: 50 }] };
const source: Any = {
  here: () => ({ packId: space ? 'space_x' : 'test', name: 'Test', space }),
  player: () => me,
  center: () => ({ x: 0, z: 0 }),
  pois: async () => pois,
  services: async () => services,
  objects() {},
  ships: (out: Any) => space && out.add(me.x, me.y, me.z, 0, 0, 0, 1, true, 'your ship'),
  pack: () => (space ? pack : null),
  piloting: () => piloting,
  onHyperspace: (d: string) => calls.hyperspace.push(d),
  onTeleport: (p: Any) => calls.teleport.push(p),
  onMark: (...a: Any[]) => calls.mark.push(a),
  onMarkThing: (t: Any) => calls.markThing.push(t),
  markWhy: () => '',
  yours: () => yours,
  guide: () => guide,
  onGuide: (t: Any) => { calls.guide.push(t); guide = t ? { thing: t, here: true, worldName: 'Test' } : null; },
  pickedJump: () => pick,
  onPickJump: (d: string) => { calls.pick.push(d); pick = d; },
  nothingFound: () => 'Nothing on this world is called that.',
};
const galaxy: Any = { root: el(), attachCanvas() {}, show() {}, hide() {}, setCurrent() {} };
const map: Any = new MapUi(page as never, galaxy as never, source as never);
const side = map.side;
const canvas = map.canvas2d;
/** Some frames of the open window, a quarter of a second apart so each looks at everything again. */
const frames = async (n = 2) => {
  for (let i = 0; i < n; i++) {
    clock += 300;
    ops.length = 0;
    map.draw();
    await new Promise((r) => setTimeout(r, 0));
  }
};
const clickAt = (c: Any, x: number, y: number) => {
  c.fire('pointerdown', { offsetX: x, offsetY: y, clientX: x, clientY: y });
  c.fire('pointerup', { offsetX: x, offsetY: y, clientX: x, clientY: y });
};
const at = (x: number, z: number): { x: number; y: number } => map.toScreen(x, z);
const button = (act: string) => side.acts.children.find((b: Any) => b.classList.contains(act));
const type = (text: string) => { side.box.value = text; side.box.fire('input'); };
const rows = () => side.list.children.filter((b: Any) => b.tagName === 'BUTTON');

// ---- a click opens a card and takes you nowhere --------------------------------------------------------
map.show('here');
await frames(4);
{
  const s = at(0, 0);
  clickAt(canvas, s.x + 2, s.y - 1);
  ok(side.picked?.name === 'Mos Alta' && !side.card.hidden, "a click on a town's mark opens its card");
  ok(calls.teleport.length === 0 && map.open, 'and takes you nowhere');
  ok(side.lines.where.textContent === '1.4 km south-west', `it says how far and which way (${side.lines.where.textContent})`);
  ok(/Starport · Bank · Mission terminal/.test(side.lines.services.textContent), 'and what is there');
  const bank = at(-150, 0);
  clickAt(canvas, bank.x, bank.y);
  ok(map.scale >= 20 && side.picked?.name === 'Mos Alta', "from so far out that a town is a few pixels, a click among its marks is the town's");
  const ben = at(3000, 2000);
  clickAt(canvas, ben.x + 30, ben.y);
  ok(side.picked?.name === 'Ben House' && side.lines.about.textContent === 'Empty.', "a click on a place's name is as good as one on its mark");
  const far = at(-6000, -6000);
  clickAt(canvas, far.x, far.y);
  ok(side.picked === null && side.card.hidden, 'a click on open country shuts the card');
  const edge = at(0, 395);
  clickAt(canvas, edge.x, edge.y);
  ok(side.picked?.name === 'Mos Alta', "and one anywhere inside a town's ring is the town's");
  canvas.fire('pointerdown', { offsetX: s.x, offsetY: s.y, clientX: s.x, clientY: s.y });
  canvas.fire('pointermove', { clientX: s.x + 30, clientY: s.y });
  const was = side.picked;
  side.show(null);
  canvas.fire('pointerup', { offsetX: s.x, offsetY: s.y });
  ok(side.picked === null, 'dragging the map is no click');
  side.show(was);
  canvas.fire('contextmenu', { offsetX: 100, offsetY: 100 });
  ok(calls.mark.length === 1 && calls.teleport.length === 0, 'a right-click still marks the spot');
}
// ---- the buttons ---------------------------------------------------------------------------------------
{
  side.show(map.things.find((t: Any) => t.name === 'Mos Alta'));
  ok(/free and at once/.test(button('travel').textContent), `going is a button that says what it is ("${button('travel').textContent}")`);
  button('mark').click();
  ok(calls.markThing.length === 1 && calls.markThing[0].name === 'Mos Alta', 'a waypoint is a button');
  button('travel').click();
  ok(calls.teleport.length === 1 && calls.teleport[0] === alta, "and travel is today's own, asked for that very place, once");
  const b = button('guide');
  me.x -= 500;
  await frames(1);
  ok(side.lines.where.textContent === '1.8 km south-west' && button('guide') === b, 'as you are carried on the distance follows, and no button is made anew under your finger');
  me.x += 500;
}
// ---- the guide -----------------------------------------------------------------------------------------
{
  await frames(1);
  ok(!ops.some((o) => o.op === 'dash' && o.d.length), 'with no guide no dashed line is drawn');
  button('guide').click();
  await frames(1);
  ok(calls.guide.length === 1 && calls.guide[0].name === 'Mos Alta', 'guide me there is asked of the game');
  const i = ops.findIndex((o) => o.op === 'dash' && o.d.length === 2);
  const line = ops.slice(0, i).reverse();
  const to = line.find((o) => o.op === 'move');
  const from = line.find((o) => o.op === 'line');
  const a = at(1000, 1000);
  const b = at(0, 0);
  ok(i > 0 && Math.hypot(to.x - b.x, to.y - b.y) < 1e-6 && Math.hypot(from.x - a.x, from.y - a.y) < 1e-6, 'and a dashed line runs from it to you');
  ok(ops.slice(i).some((o) => o.op === 'stroke' && o.style === colourOf(COL.component)) && ops.slice(i).some((o) => o.op === 'dash' && o.d.length === 0), "in the map's amber, and nothing after it is dashed");
  ok(!side.strip.hidden && side.guideWords.textContent === 'Guiding you to Mos Alta, 1.4 km', `along the foot it says so (${side.guideWords.textContent})`);
  ok(!!button('stop') && !button('guide'), 'its card offers to stop');
  guide = { ...guide, here: false, worldName: 'Alta Prime' };
  await frames(1);
  ok(side.guideWords.textContent === 'Guiding you to Mos Alta, on Alta Prime' && !ops.some((o) => o.op === 'dash' && o.d.length), 'on another world it is still said, and no line is drawn');
  guide.here = true;
  side.strip.children[1].click();
  await frames(1);
  ok(calls.guide.length === 2 && calls.guide[1] === null && side.strip.hidden && !!button('guide'), 'stopped at the foot, it goes, and the card can begin it again');
}
// ---- the search ----------------------------------------------------------------------------------------
{
  const slash = win.fire('keydown', { key: '/', code: 'Slash', target: page });
  ok(focused === side.box && slash.prevented, '/ puts you in the box and is not typed into it');
  const inBox = win.fire('keydown', { key: '/', code: 'Slash', target: side.box });
  ok(!inBox.prevented, 'inside the box it is a letter like another');
  type('bank');
  ok(rows().length === 1 && rows()[0].children[1].textContent === 'Bank, Mos Alta' && side.left.classList.contains('finding'), 'a service is found as it is typed');
  const look = { ...map.look };
  side.box.fire('keydown', { code: 'Enter' });
  ok(side.picked?.name === 'Bank, Mos Alta' && focused === null, 'Enter takes the first and leaves the box');
  await frames(1);
  ok(map.look.x === -150 && map.look.z === 0 && (look.x !== -150 || look.z !== 0), 'and the map shows it');
  ok(calls.teleport.length === 1 && !button('travel'), 'found is not gone to');
  ok(ops.some((o) => o.op === 'arc' && o.r === 11), 'it is ringed on the map');
  const near = at(-150, 0);
  side.show(null);
  clickAt(canvas, near.x + 2, near.y);
  ok(map.scale < 20 && side.picked?.name === 'Bank, Mos Alta', 'and close to, a click on it is its own');
  type('mission');
  side.box.fire('keydown', { code: 'Enter' });
  await frames(1);
  ok(ops.some((o) => o.op === 'text' && o.text === 'Mission terminal, Mos Alta'), 'and drawn and named there although its switch is off');
  type('mos');
  ok(rows().length >= 2 && rows()[0].classList.contains('on'), 'the first is the one Enter takes');
  side.box.fire('keydown', { code: 'ArrowDown' });
  ok(rows()[1].classList.contains('on') && !rows()[0].classList.contains('on'), 'the arrows choose another');
  const kept = rows()[0];
  await frames(2);
  ok(rows()[0] === kept, 'the rows are not made again while nothing changed');
  type('xyzzy');
  ok(rows().length === 0 && side.list.children[0].textContent === 'Nothing on this world is called that.', 'and nothing found is said');
  const esc = side.box.fire('keydown', { code: 'Escape' });
  ok(esc.stopped && side.box.value === '' && side.list.hidden, "Escape clears what is typed, and is the box's alone");
  ok(!side.box.fire('keydown', { code: 'Escape' }).stopped, 'and with nothing typed it goes on and shuts the map');
  type('bank');
  map.hide();
  map.show('here');
  ok(side.box.value === '' && side.list.hidden && side.picked === null, 'opened afresh, nothing is typed and nothing picked');
}
// ---- what is yours -------------------------------------------------------------------------------------
{
  yours = [makeThing({ key: 'ride:5', kind: 'ride', name: 'Swoop', what: 'Your ride', x: 20, z: 15 }), makeThing({ key: 'w3', kind: 'waypoint', name: 'Camp', what: 'Your waypoint, switched off', x: 50, z: -300, quiet: true })];
  await frames(3);
  const s = at(20, 15);
  clickAt(canvas, s.x, s.y);
  ok(side.picked?.name === 'Swoop', 'a ride parked in the street is clicked before the town it stands in');
  const c = at(50, -300);
  clickAt(canvas, c.x, c.y);
  ok(side.picked?.name !== 'Camp', 'a waypoint switched off is not on the map to be clicked');
  type('camp');
  ok(rows().length === 1, 'and is found all the same');
  side.show(map.things.find((t: Any) => t.name === 'Mos Alta'));
  const line = side.yours.children.find((b: Any) => b.children[1]?.textContent === 'Swoop');
  line.click();
  ok(side.picked?.name === 'Swoop', "a line of a town's card opens the card of that thing");
  map.pickKey('w3');
  await frames(1);
  ok(side.picked?.name === 'Camp', 'a waypoint shown from its list has its card open');

  // A waypoint set from a place's card stands on that very place, and both can still be reached.
  yours = [makeThing({ key: 'w1', kind: 'waypoint', name: 'Ben House', what: 'Your waypoint', x: 3000, z: 2000 })];
  await frames(3);
  const also = () => side.also.children.filter((b: Any) => b.tagName === 'BUTTON');
  for (const scale of [20, 4, 0.15]) {
    map.scale = scale;
    Object.assign(map.look, { x: 3000, z: 2000 });
    const p = at(3000, 2000);
    clickAt(canvas, p.x, p.y);
    const first = side.picked?.what;
    ok(first === 'Your waypoint' && !side.also.hidden && also().length === 1 && also()[0].children[2].textContent === 'Place', `at ${scale} m to the pixel a click on it opens the waypoint's card, which names the place as well`);
    also()[0].click();
    ok(side.picked?.what === 'Place' && !!button('travel') && map.focus === null, 'a press on that is the card of the place, with its travel, and the picture stays');
  }
  await frames(1);
  ok(side.yours.children.some((b: Any) => b.children[1]?.textContent === 'Ben House') && side.also.hidden, 'whose own card names the waypoint in its turn');
  side.card.children[1].click();
  type('ben');
  side.box.fire('keydown', { code: 'Enter' });
  ok(side.also.hidden, 'found by the search, a card says nothing of an old click');

  // Taken away while the map stands open.
  side.show(map.mine[0]);
  yours = [];
  await frames(1);
  ok(side.lines.where.textContent === 'Not there any more' && !side.acts.children.length, 'what is taken away under the open card is said to be gone, and nothing is offered');
}
// ---- the boxes of the bar ------------------------------------------------------------------------------
{
  for (const boxes of [map.layerBoxes, map.serviceBoxes]) {
    for (const [id, label] of boxes) {
      const box = label.children[0];
      box.focus();
      box.checked = !box.checked;
      box.fire('change');
      const moved = boxes === map.layerBoxes ? map.layersOn.has(id) : SERVICE_TUNE[id];
      assert.ok(focused === null && moved === box.checked, `${id}: ticked, and out of the way of the keys`);
      box.checked = !box.checked;
      box.fire('change');
    }
  }
  ok(map.layerBoxes.size + map.serviceBoxes.size === 10, 'a box of the bar does its work and gives the keys back at once');
}
// ---- space, and the System Map beside it ---------------------------------------------------------------
{
  map.hide();
  space = true;
  yours = [];
  Object.assign(me, { x: 0, y: 0, z: 2000 });
  map.renderer3d = { getPixelRatio: () => 1, setPixelRatio() {}, setSize() {}, render() {} };
  map.show('here');
  await frames(3);
  const c3 = map.canvas3d;
  const spot = (name: string) => {
    const m = map.marks.find((x: Any) => x.name === name);
    const v = map.scratch.set(m.x, m.y, m.z).project(map.camera3d);
    return { x: (v.x * 0.5 + 0.5) * 800, y: (-v.y * 0.5 + 0.5) * 600 };
  };
  const s = spot('Far Station');
  clickAt(c3, s.x, s.y);
  ok(side.picked?.name === 'Far Station' && side.lines.about.textContent === 'A big one.' && side.lines.where.textContent === '2.1 km', `a click on a station opens its card (${side.lines.where.textContent})`);
  ok(pick === 'space_x:sta', 'and the jump knows of it');
  // The name and the icon stand beside the point: 8 pixels to the right of it and 8 up, as wide as they are.
  const label = map.labelPool.items.slice(0, map.labelPool.used).find((e: Any) => e.names === side.picked.key);
  Object.assign(label, { offsetWidth: 90, offsetHeight: 16 });
  for (const [dx, dy, on] of [[85, 4, 'its name'], [16, 0, 'its icon']] as const) {
    side.show(null);
    clickAt(c3, s.x + dx, s.y + dy);
    ok(side.picked?.name === 'Far Station', `a click on ${on} opens the card as well`);
  }
  clickAt(c3, s.x + 110, s.y + 4);
  ok(side.picked === null, 'and one past the end of the name does not');
  ok(/\n\.map-labels \.map-label, \.map-labels \.map-label \* \{ pointer-events: none; \}/.test(readFileSync(new URL('../../../src/ui/mapUi.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')), 'and the names let the mouse through to the picture that is asked');
  clickAt(c3, s.x, s.y);
  await frames(1);
  ok(!button('travel') && !button('jump').disabled, 'out here one jumps, and nobody is put there for nothing');
  button('jump').click();
  ok(calls.hyperspace.at(-1) === 'space_x:sta', 'the System Map is asked for with that very place');
  piloting = false;
  await frames(1);
  ok(button('jump').disabled && /controls/.test(button('jump').title), 'away from the controls the button says why it cannot');
  piloting = true;
  type('main');
  ok(rows().length === 0, 'a cloud with a name of the files is not in the list');
  type('station');
  ok(rows().length === 1, 'and a station is');
  const f = win.fire('keydown', { key: 'f', code: 'KeyF', target: side.box });
  ok(!f.prevented, 'an F typed in the box is a letter and does not turn the view');
  button('guide').click();
  await frames(1);
  const p = map.guideLine.geometry.getAttribute('position');
  ok(map.guideLine.visible && Math.hypot(p.getX(0) + 500, p.getZ(0)) < 1e-6 && Math.hypot(p.getX(1), p.getZ(1) - 2000) < 1e-6, 'the guide is a line from it to your ship');
  guide = null;

  // The real System Map, wired as the game wires it.
  const hyper: Any = new HyperspaceUi(page as never, () => 'P');
  const dest = (id: string, name: string, kind: string, x: number) => ({ key: `space_x:${id}`, zone: 'space_x', id, kind, name, description: name, at: [x, 0, 0], radius: 0, invented: false });
  const systems = [{ id: 'space_x', title: 'X', pack: { hyperspace: {} }, destinations: [dest('p0', 'Edge', 'point', -3000), dest('sta', 'Far Station', 'station', 500)] }, { id: 'space_y', title: 'Y', pack: { hyperspace: {} }, destinations: [{ ...dest('q', 'Elsewhere', 'point', 0), key: 'space_y:q', zone: 'space_y' }] }];
  const open = async () => {
    hyper.show({ here: 'space_x', catalogue: async () => ({ systems }), shipAt: () => null, why: () => null, picked: () => pick, onPick: (k: string) => void (pick = k) });
    await new Promise((r) => setTimeout(r, 0));
  };
  await open();
  ok(hyper.pick === 'space_x:sta' && hyper.picked().name === 'Far Station', 'the System Map opens with the place picked on the map picked, not the first of its list');
  hyper.onKey({ code: 'ArrowUp', target: page, preventDefault() {}, stopPropagation() {} });
  ok(pick === 'space_x:p0', 'another picked there');
  hyper.hide();
  map.hide();
  map.show('here');
  await frames(2);
  ok(side.picked?.name === 'Edge' && map.selected?.name === 'Edge', 'is the one picked on the map');
  side.card.children[1].click();
  ok(pick === '' && side.picked === null, 'the card shut, nothing is picked on either');
  await open();
  ok(hyper.pick === 'space_x:p0', 'and with nothing picked the System Map begins at the head of its list, as it always did');
  hyper.onKey({ code: 'ArrowRight', target: page, preventDefault() {}, stopPropagation() {} });
  hyper.pickDestination('space_y:q');
  hyper.hide();
  await open();
  ok(hyper.system === 'space_x' && hyper.pick === 'space_x:p0', 'a place picked in another system does not take the window away from the one flown in');
  hyper.hide();
}
// ---- the wiring, read out of main.ts -------------------------------------------------------------------
{
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok(/onTeleport: \(poi\) => void this\.teleport\(this\.world\.planet, poi, this\.zone\),/.test(main), "the card's travel is the jump the map always made");
  ok(/pickedJump: \(\) => this\.spacePick,/.test(main) && /picked: \(\) => this\.spacePick,/.test(main) && /onPickJump: \(key\) => \{\s*this\.spacePick = key;/.test(main) && /onPick: \(key\) => \{\s*this\.spacePick = key;/.test(main), 'the two space windows are handed one pick');
  ok(/yours: \(\) => \{\s*this\.guide\.step\(\);\s*return this\.mapYours\(\);/.test(main), 'the guide is looked at under the open map, where play and its gather stand still');
  ok(/private buyTicket\(\): void \{\s*const name = this\.terminalUi\.picked;\s*if \(!name\) return;[^}]*if \(purse\.busy\(\)\) \{/.test(main), 'a fare is not asked for twice while the server answers');
  ok(/private markThing\(t: MapThing\): void \{\s*const why = this\.markWhyNow\(t\);\s*if \(why\)/.test(main) && /markWhy: \(t\) => this\.markWhyNow\(t\),/.test(main), 'the card and the press ask one rule whether a waypoint may be set there');
  ok(/guide: \(\) => this\.mapGuideNow\(\),/.test(main) && /onGuide: \(t\) => this\.guideTo\(t\),/.test(main), 'and the map what is yours and the guide');
  ok(/this\.guide\.step\(\);\s*this\.showGuide\(\);/.test(main) && /V\.guideX = /.test(main) && /this\.minimap\.setGuide\(t\.x, t\.z\);/.test(main), 'which both round maps are handed at the gather');
  const leave = main.slice(main.indexOf('  private switchToSelect(): void {'), main.indexOf('\n  }\n', main.indexOf('  private switchToSelect(): void {')));
  ok(/this\.tickets\.use\(''\);/.test(leave) && /this\.guide\.stop\(\);/.test(leave) && /this\.tickets\.use\(c\.id\);/.test(main), 'a character leaves with empty hands on this side, and takes its own up as it is played');
  ok(/if \(msg\?\.t === 'tickets'\) this\.tickets\.word\(msg\);/.test(main) && /onClaimed\(\(\) => this\.tickets\.claimed\(\)\)/.test(main) && /this\.tickets\.step\(\)/.test(main), "the server's word of the tickets reaches them, and they are said again until it does");
}

console.log(`\n${checks} checks passed`);
