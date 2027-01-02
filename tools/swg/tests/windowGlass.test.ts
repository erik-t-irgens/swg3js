// The windows' glass as it runs (`src/ui/windowFrames.ts`, `src/ui/selectStage.ts`), on a small stand-in page: what each window
// leaves of the world and the display behind it, the colours changed with a window up, when the ground in the glass is drawn
// afresh, what a shut window keeps, the windows shown once behind the loading screen; and the character screen's picture, painted
// once however long somebody takes to come.
//
// No browser. Run: node tools/swg/tests/windowGlass.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ---------------------------------------------------------------- the page
// Only what the two files ask of one: elements with classes, ids, boxes and a place in a tree, selectors with `:is`, `:not` and
// `:scope >`, canvases that say what was drawn on them, and observers this test tells when something changed.

/** What `list` is cut into at its commas, those inside brackets left. */
function apart(list: string): string[] {
  const out = [''];
  let inside = 0;
  for (const c of list) {
    if (c === '(') inside++;
    if (c === ')') inside--;
    if (c === ',' && !inside) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}

class El {
  id = '';
  textContent = '';
  hidden = false;
  scope = '';
  parent: El | null = null;
  children: El[] = [];
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  box = { left: 0, top: 0, width: 400, height: 300 };
  clientWidth = 1600;
  clientHeight = 900;
  width = 300;
  height = 150;
  drawn: string[] = [];
  readonly classes = new Set<string>();
  readonly classList = {
    add: (...c: string[]) => c.forEach((x) => this.classes.add(x)),
    remove: (...c: string[]) => c.forEach((x) => this.classes.delete(x)),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
  };
  set className(v: string) {
    this.classes.clear();
    for (const c of v.split(/\s+/).filter(Boolean)) this.classes.add(c);
  }
  get className(): string {
    return [...this.classes].join(' ');
  }
  set innerHTML(v: string) {
    this.children = [];
    for (const _ of v.matchAll(/<(\w+)>/g)) this.append(new El());
  }
  get offsetParent(): El | null {
    return this.parent;
  }
  get isConnected(): boolean {
    return this.parent !== null;
  }
  append(...all: El[]): void {
    for (const e of all) {
      e.parent = this;
      this.children.push(e);
    }
  }
  prepend(...all: El[]): void {
    for (const e of all) e.parent = this;
    this.children.unshift(...all);
  }
  before(e: El): void {
    e.parent = this.parent;
    this.parent!.children.splice(this.parent!.children.indexOf(this), 0, e);
  }
  after(e: El): void {
    e.parent = this.parent;
    this.parent!.children.splice(this.parent!.children.indexOf(this) + 1, 0, e);
  }
  remove(): void {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  setAttribute(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
  contains(e: El | null): boolean {
    for (let at = e; at; at = at.parent) if (at === this) return true;
    return false;
  }
  matches(sel: string): boolean {
    return apart(sel).some((one) => {
      let rest = one.replace(/:(is|not)\(((?:[^()]|\([^()]*\))*)\)/g, (_all, kind: string, list: string) => (this.matches(list) === (kind === 'is') ? '' : '!'));
      if (rest.includes('!')) return false;
      const attrs = [...rest.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
      rest = rest.replace(/\[[^\]]*\]/g, '');
      return (
        !/[\s>:]/.test(rest.trim()) &&
        attrs.every(([, name, value]) => name.startsWith('data-') && this.dataset[name.slice(5)] === value) &&
        [...rest.matchAll(/([.#])([\w-]+)/g)].every(([, kind, name]) => (kind === '#' ? this.id === name : this.classes.has(name))) &&
        (/[.#]/.test(rest) || attrs.length > 0 || rest === '')
      );
    });
  }
  querySelector(sel: string): El | null {
    const own = sel.replace(/^:scope > /, '');
    return this.children.find((c) => c.matches(own)) ?? null;
  }
  querySelectorAll(): El[] {
    return [];
  }
  checkVisibility(): boolean {
    for (let at: El | null = this; at; at = at.parent) if (at.hidden || (at.classes.has('hidden') && !at.classes.has('rim-try'))) return false;
    return true;
  }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number; bottom: number; right: number } {
    return { ...this.box, right: this.box.left + this.box.width, bottom: this.box.top + this.box.height };
  }
  getContext(): unknown {
    const el = this;
    const grade = { addColorStop: () => {} };
    return new Proxy({} as Record<string, unknown>, {
      get: (kept, name: string) => {
        if (name in kept) return kept[name];
        if (/^create/.test(name)) return () => grade;
        return (...a: unknown[]) => {
          if (name === 'drawImage') assert.ok(a[0] instanceof El && a[0].width > 0, 'a picture drawn from is there');
          el.drawn.push(name);
        };
      },
      set: (kept, name: string, v: unknown) => ((kept[name] = v), true),
    });
  }
}

type Seen = { target: El; attributeName?: string; addedNodes: El[] };
const watching: { tell: (rows: Seen[]) => void; on: Set<El>; kind: string }[] = [];
class Watch {
  private readonly me: (typeof watching)[number];
  constructor(tell: (rows: Seen[]) => void) {
    this.me = { tell, on: new Set(), kind: '' };
    watching.push(this.me);
  }
  observe(el: El, what: { attributes?: boolean }): void {
    this.me.on.add(el);
    if (what?.attributes) this.me.kind = 'attributes';
  }
  disconnect(): void {
    this.me.on.clear();
  }
}
let now = 1000;
let frames: { id: number; f: () => void }[] = [];
let ids = 0;
const page = new El();
const g = globalThis as unknown as Record<string, unknown>;
g.HTMLElement = El;
g.MutationObserver = Watch;
g.ResizeObserver = class {
  observe(): void {}
  disconnect(): void {}
};
g.Path2D = class {
  moveTo(): void {}
  lineTo(): void {}
  closePath(): void {}
};
g.document = { documentElement: page, createElement: () => new El() };
g.getComputedStyle = () => ({ zIndex: 'auto', getPropertyValue: () => '#7fd7ff' });
g.matchMedia = () => ({ matches: false });
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
g.window = {
  devicePixelRatio: 1,
  addEventListener: () => {},
  removeEventListener: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  cancelAnimationFrame: (id: number) => void (frames = frames.filter((x) => x.id !== id)),
  requestAnimationFrame: (f: () => void) => (frames.push({ id: ++ids, f }), ids),
};

const { WindowFrames } = await import('../../../src/ui/windowFrames.ts');
const ui = new El();
ui.parent = page;
const frame = (id: string, panel: string, root = 'overlay hidden'): El => {
  const el = new El();
  el.id = id;
  el.className = root;
  const p = new El();
  p.className = panel;
  el.append(p);
  ui.append(el);
  return el;
};
const menu = frame('menu', 'menu-panel');
const bag = frame('backpack', 'wardrobe-panel');
const garage = frame('garage', 'wardrobe-panel');
const map = frame('worldmap', 'map-panel');
const journal = frame('journal', 'ship-panel');
const lift = frame('lift', 'ship-panel');
const death = frame('death', 'death-card', '');
const trade = frame('', 'trade-panel hidden', 'trade-root');

const glass = new WindowFrames(ui as unknown as HTMLElement);
/** An element changed, as its class does when a window comes up: whoever watches it is told. */
const changed = (el: El): void => {
  for (const w of watching) if (w.kind === 'attributes' && w.on.has(el)) w.tell([{ target: el, attributeName: 'class', addedNodes: [] }]);
};
const put = (el: El, name: string, on: boolean): void => {
  el.classList.toggle(name, on);
  changed(el);
};
const open = (el: El): void => put(el, 'hidden', false);
const shut = (el: El): void => put(el, 'hidden', true);
const behind = (): string => ['rim-soft', 'rim-dark', 'rim-alone', 'rim-beside'].filter((c) => page.classes.has(c)).join(' ');
const pictureOf = (el: El): El => el.children.find((c) => c.classes.has('rim-glass'))!;

glass.setOn(true);
ok(behind() === '' && [menu, bag, map].every((w) => pictureOf(w).width === 0), 'with no window up nothing is done to the world or the display, and no window holds a picture');

// ---------------------------------------------------------------- what a window leaves of what is behind it
open(bag);
ok(behind() === 'rim-soft rim-alone' && bag.dataset.behind === 'soft' && pictureOf(bag).width > 400, 'behind the inventory the world goes soft, the display is put away, and its glass is drawn');
shut(bag);
ok(behind() === '', 'and all of it comes back with the window shut');
glass.soften = false;
open(bag);
ok(behind() === 'rim-dark rim-alone', 'with the softening off the world is only dark');
shut(bag);
glass.soften = true;
for (const [el, kind] of [[garage, 'clear'], [map, 'dim'], [lift, 'dim']] as const) {
  open(el);
  ok(behind() === 'rim-alone' && el.dataset.behind === kind, `behind #${el.id} the world stays sharp (${kind}), and the display is put away`);
  shut(el);
}
put(trade.children.find((c) => c.classes.has('trade-panel'))!, 'hidden', false);
ok(behind() === 'rim-beside' && trade.dataset.behind === 'clear', 'and so it does behind a trade, which the world goes on round: there the words of the display go, and the rest of it stays');
open(bag);
ok(behind() === 'rim-soft rim-alone', 'a window that wants it soft has it soft, whatever else is up');
shut(bag);
put(trade.children.find((c) => c.classes.has('trade-panel'))!, 'hidden', true);
open(menu);
ok(behind() === 'rim-soft rim-alone', "the Escape menu's own pages have it soft");
put(menu, 'clear', true);
ok(behind() === 'rim-alone' && menu.dataset.behind === 'clear', 'its Graphics page has the world as it is, the moment the page is turned');
put(menu, 'shows-display', true);
ok(behind() === '', 'and its Interface page the display as well');
put(menu, 'clear', false);
put(menu, 'shows-display', false);
shut(menu);
put(death, 'on', true);
ok(behind() === '' && pictureOf(death).width > 400, 'the card for falling has glass and leaves the world and the display alone');
put(death, 'on', false);

// ---------------------------------------------------------------- the colours changed
open(menu);
const before = pictureOf(menu).drawn.length;
glass.themed();
ok(pictureOf(menu).drawn.length > before, 'the colours changed with a window up: its glass is drawn again in them, over ground drawn in them first');
shut(menu);

// ---------------------------------------------------------------- the ground in the glass
type Inner = { landDrawn: number };
const drawn = (): number => (glass as unknown as Inner).landDrawn;
const look = (): number => {
  const was = drawn();
  open(bag);
  shut(bag);
  return drawn() - was;
};
let here: { x: number; z: number; heading: number; world: string } | null = { x: 0, z: 0, heading: 0, world: 'naboo' };
let held = true;
glass.ground = { where: () => here, height: (x, z) => (held ? Math.sin(x / 90) * 20 + Math.cos(z / 70) * 9 : null) };
ok(look() === 1 && glass.report().ground === 'naboo', 'the ground is drawn for the world come to');
ok(look() === 0 && look() === 0, 'and not again at the next window, nor the one after');
here = { ...here, x: 200 };
ok(look() === 0, 'nor after two hundred metres');
here = { ...here, x: 320 };
ok(look() === 1, 'but after three hundred');
held = false;
here = { x: 0, z: 0, heading: 0, world: 'a dungeon' };
ok(look() === 1 && glass.report().ground === 'made up', 'where the ground is not there to read it is the made-up hills');
ok(look() === 0 && look() === 0 && look() === 0, 'which are not drawn again at every window there');
now += 21_000;
ok(look() === 1 && look() === 0, 'only asked about again once some seconds have gone');
here = null;
ok(look() === 1 && look() === 0, 'and the same in space, where there is none');

// ---------------------------------------------------------------- what a shut window keeps
for (const w of [menu, bag, map, journal]) {
  open(w);
  shut(w);
}
ok([map, journal].every((w) => pictureOf(w).width > 0) && [menu, bag].every((w) => pictureOf(w).width === 0), 'the two windows shut last keep their pictures and the ones before them give theirs back');
open(menu);
ok(pictureOf(menu).width > 400 && pictureOf(menu).drawn.length > 0, 'and one that gave its back has it again as it is opened');
open(journal);
open(map);
ok([menu, journal, map].every((w) => pictureOf(w).width > 400), 'a window that is up never gives its own');
for (const w of [menu, journal, map]) shut(w);
glass.setOn(false);
ok([menu, bag, map].every((w) => !w.children.some((c) => c.classes.has('rim-glass')) && !w.dataset.behind) && !page.classes.has('rim'), 'with the look off nothing of it is left on the page');

// ---------------------------------------------------------------- shown once behind the loading screen
{
  const fresh = new WindowFrames(ui as unknown as HTMLElement);
  ok(!fresh.unshown, 'with the look off there is nothing to make ready');
  fresh.setOn(true);
  ok(fresh.unshown, 'and with it on there is, until a window has been painted');
  const done = fresh.rehearse([menu, bag] as unknown as HTMLElement[]);
  for (const el of [menu, bag]) changed(el);
  ok(behind() === 'rim-soft rim-alone' && [menu, bag].every((w) => w.classes.has('hidden') && pictureOf(w).width > 400), 'the two are painted with their glass, the world soft behind them, while to the game they stay shut');
  for (let i = 0; i < 20; i++) {
    frames.shift()?.f();
    await new Promise((r) => setImmediate(r));
  }
  await done;
  for (const el of [menu, bag]) changed(el);
  ok(behind() === '' && [menu, bag].every((w) => !w.classes.has('rim-try') && w.classes.has('hidden')) && !fresh.unshown, 'and then nothing of it is left');
  await fresh.rehearse([menu, bag] as unknown as HTMLElement[]);
  ok(![menu, bag].some((w) => w.classes.has('rim-try')), 'nor is it done a second time');
  fresh.setOn(false);
}
{
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/this\.loadingScreen\.lastWork = \(\) => this\.warmWindows\(\);/.test(main), "the game does it at the last moment behind a journey's screen");
  const from = main.indexOf('private async warmWindows(): Promise<void> {');
  const body = main.slice(main.indexOf('{', from) + 1, main.indexOf('\n  }', from));
  const did: string[] = [];
  const say = (what: string) => async (on?: unknown): Promise<void> => void did.push(typeof on === 'boolean' ? `${what} ${on}` : what);
  const host = { windowFrames: { unshown: true, warm: say('ground'), rehearse: say('shown') }, menu: { prepare: say('menu') }, backpack: {}, refreshBackpack: say('inventory'), loadingScreen: { thin: say('thin') } };
  const warm = new Function(`return async function () { ${body} }`)() as (this: typeof host) => Promise<void>;
  await warm.call(host);
  ok(did.join() === 'ground,menu,inventory true,thin true,shown,thin false', 'the ground, the menu and the inventory filled, then the two shown while the screen over them is all but opaque, or the browser would leave them out');
  did.length = 0;
  host.windowFrames.unshown = false;
  await warm.call(host);
  ok(did.join() === 'ground', 'and at every later journey the ground alone');
  const where = main.slice(main.indexOf('this.windowFrames.ground = {'), main.indexOf('height: (x, z) => this.world.groundIfCached(x, z)'));
  ok(/this\.traveling && !this\.loadingScreen\.leaving/.test(where), 'when you already stand where you are going, and the ground there is read');
}

// ---------------------------------------------------------------- the picture behind a character
ok(/this\.preview\?\.release\(\);\s*this\.backdrop\.release\(\);/.test(readFileSync(new URL('../../../src/ui/characterSelect.ts', import.meta.url), 'utf8')), 'the character screen gives its picture back as it is left');
{
  const { SelectStage } = await import('../../../src/ui/selectStage.ts');
  page.classes.delete('rim');
  const cs = new El();
  cs.parent = page;
  const figure = new El();
  cs.append(figure);
  const stage = new SelectStage(cs as unknown as HTMLElement, figure as unknown as HTMLElement);
  let asked = 0;
  const picture = new El();
  stage.picture = async () => (asked++, picture as unknown as CanvasImageSource);
  const [back, run] = cs.children;
  stage.show({ world: 'naboo', name: 'Naboo', at: 'Theed' }, true);
  ok(asked === 0 && back.width === 0, 'in the plain look no picture is asked for and nothing is held');
  page.classes.add('rim');
  stage.draw();
  await new Promise((r) => setImmediate(r));
  ok(asked === 1 && back.width === 1600 && back.drawn.includes('drawImage'), 'in the glass one the picture of their world is asked for and drawn');
  const painted = back.drawn.length;
  const ran = run.drawn.length;
  for (let i = 0; i < 30; i++) frames.shift()!.f();
  ok(back.drawn.length === painted && run.drawn.length > ran && run.width * run.height < (1600 * 900) / 10, 'while somebody is on the way it stands, and only the stroke round the plate is drawn, on a canvas of its own size');
  stage.show({ world: 'naboo', name: 'Naboo', at: 'Theed' }, false);
  ok(frames.length === 0 && run.width === 0, 'once they are in, nothing is drawn in frames');
  stage.release();
  ok(back.width === 0 && run.width === 0, 'and the page gone, both canvases are given back');
  stage.show({ world: 'naboo', name: 'Naboo', at: 'Theed' }, false);
  await new Promise((r) => setImmediate(r));
  ok(back.width === 1600 && asked === 2, 'to be drawn again when it comes up with the same one chosen');
  stage.release();
}

console.log(`${checks} checks passed`);
