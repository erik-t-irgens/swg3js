// What a gun's scope draws (`HoloHud.scope`, `#ui.scoped` in hud.css), on a stand-in overlay that keeps what it is asked for:
//
//   1. only a slug rifle's has marks under its middle, where its slug falls;
//   2. the dot sight is lit aimed and not from the hip;
//   3. Classic has the same lines by themselves, and its crosshair stands aside; with the interface hidden there is neither glass nor lines;
//   4. the keys are said under it the first few times, with the player's own;
//   5. it is lit for whoever the shot would land on.
//
// Everything here is synthetic. Run: node tools/swg/tests/scope.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Any = any;
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ctx = { font: '', textAlign: '', textBaseline: '', lineJoin: '', lineWidth: 1, globalAlpha: 1, strokeStyle: '', fillStyle: '', measureText: (s: string) => ({ width: s.length * 6.5 }), clearRect() {}, strokeText() {}, fillText() {}, createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) };
(globalThis as Any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), documentElement: null };

const { HoloHud, SCOPE_ROUND } = await import('../../../src/ui/holo/holoHud.ts');
const V = await import('../../../src/ui/holo/holoView.ts');
const F = await import('../../../src/ui/holo/holoFeed.ts');
const { COL } = await import('../../../src/core/palette.ts');
const { newSight } = await import('../../../src/combat/gunRules.ts');

const W = 1600, H = 1000;
/** What one frame asked of it: the lines' boxes about the middle, the rings, the colours lines were drawn in, and how many pictures (words) were laid. */
let lines: { x0: number; x1: number; y0: number; y1: number }[] = [];
let rings: { r: number; a: number }[] = [];
let colours: number[] = [];
let words = 0;
let all = 0;
const overlay: Any = {
  fade: 1, stats: { dpr: 1 }, alpha: 0, r: 0, setSoft() {},
  at(_x: number, _y: number, r: number) { this.r = r; return this; },
  tall() { return this; }, slant() { return this; },
  lit(a: number) { this.alpha = a; return this; },
  faint(a: number) { this.alpha = a; return this; },
  shape() { all++; }, shapesBegin() {},
  shapeAdd(p: ArrayLike<number>, n: number) {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (let i = 0; i < n; i++) {
      b.x0 = Math.min(b.x0, p[i * 2] - W / 2);
      b.x1 = Math.max(b.x1, p[i * 2] - W / 2);
      b.y0 = Math.min(b.y0, p[i * 2 + 1] - H / 2);
      b.y1 = Math.max(b.y1, p[i * 2 + 1] - H / 2);
    }
    lines.push(b);
  },
  shapesEnd(c: number) { all++; colours.push(c); }, disc() { all++; }, pool() { all++; }, beam() { all++; },
  arcAsked() { all++; rings.push({ r: this.r, a: this.alpha }); }, rimLight() { all++; },
  image() { all++; words++; }, imageOn() { all++; },
};
const draw = (h: Any, n = 1, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) {
    lines = [];
    rings = [];
    colours = [];
    words = all = 0;
    h.seconds = dt;
    h.drawScope(W, H);
  }
};
/** A scope of a kind at the eye. */
const at = (scope: number, more: object = {}): Any => {
  const h: Any = new HoloHud();
  h.attach(overlay);
  Object.assign(h.view, { scoped: true, scope, zoom: 4, drop: 9.8 / (2 * 260 * 260), focal: 3464, range: 203, breathHeld: 1, heat: 0, rounds: NaN, roundsMost: NaN, reload: NaN, vent: NaN, charge: 0, ...more });
  draw(h, 30);
  return h;
};
/** The level lines under the middle that do not reach out to the sides: what reads as where a shot falls. */
const under = () => lines.filter((l) => l.y1 - l.y0 < 4 && l.y0 > 4 && l.x0 < 0 && l.x1 > 0);

{
  at(V.SCOPE_LONG);
  const m = under();
  const falls = [1, 2, 3, 4].map((k) => (9.8 / (2 * 260 * 260)) * k * 100 * 3464);
  ok(m.length === falls.filter((y) => y <= H * SCOPE_ROUND * 0.56).length && m.every((l, i) => Math.abs((l.y0 + l.y1) / 2 - falls[i]) < 0.6), `1: a slug rifle's has ${m.length} marks under its middle, where its slug falls at a hundred metres, two hundred...`);
  at(V.SCOPE_RIFLE);
  ok(lines.length > 6 && under().length === 0, "1: a rifle's has lines and none of them");
  at(V.SCOPE_DISRUPTOR, { charge: 0.5 });
  ok(lines.length > 6 && under().length === 0, "1: nor a disruptor's, half charged");
}
{
  const s = newSight();
  const v = V.makeHoloView();
  Object.assign(s, { scope: 'dot', look: 'carbine', zoom: 2, aimed: false });
  F.gunReading(v, s, 7, H);
  ok(v.scope === V.SCOPE_DOT && v.zoom === 1, '2: a dot sight from the hip sees no closer, which is what its dot is lit by');
  s.aimed = true;
  F.gunReading(v, s, 7, H);
  ok(v.zoom === 2, '2: and aimed it is lit');
  const hud = readFileSync(new URL('../../../src/ui/holo/holoHud.ts', import.meta.url), 'utf8');
  ok(/v\.scope === SCOPE_DOT && v\.zoom > 1\.01/.test(hud) && /seen\.aimed = player\.aiming;/.test(readFileSync(new URL('../../../src/combat/bountyHunter.ts', import.meta.url), 'utf8')), '2: the gunner says which it is');
}
const text = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const main = text('src/main.ts');
{
  ok(/else if \(this\.cam\.scoped && !hudOff\) this\.stepScope\(rawDt\);/.test(main) && /else if \(this\.cam\.scoped && !this\.holoOn\) this\.holo\.drawScope\(/.test(main), "3: Classic fills the same record and draws the same lines");
  ok(/if \(this\.crosshairShown\(\) && !this\.sight\?\.up\) \{/.test(text('src/ui/hud.ts')), '3: and its own crosshair, its heat and its rounds stand aside for them');
  const css = text('src/ui/hud.css');
  ok(/#ui\.scoped:not\(\.ui-hidden, \.ui-stage\)::before \{/.test(css) && !/#ui\.scoped::before/.test(css) && /--scope: 46vmin;/.test(css) && SCOPE_ROUND === 0.46, '3: hidden, the glass goes with the lines, which are on the overlay and so gone with it');
  const overlayFn = main.slice(main.indexOf('private drawOverlay('), main.indexOf('this.holo.drawScope('));
  ok(/if \(!simulate \|\| this\.hudHidden \|\| !o\.begin\(\)\) \{[\s\S]*?return;/.test(overlayFn), '3: (nothing at all is drawn on it then)');
}
{
  ok(F.scopeWords(2, 'Shift') === 'Wheel: closer or back   ·   Hold Shift: hold your breath' && F.scopeWords(1, 'K') === 'Hold K: hold your breath' && F.scopeWords(2, '') === 'Wheel: closer or back' && F.scopeWords(1, '') === '', "4: the wheel is named where there is a step to take, and the breath by the player's own key");
  const plain = at(V.SCOPE_RIFLE);
  draw(plain);
  const few = words;
  const h: Any = new HoloHud();
  h.attach(overlay);
  Object.assign(h.view, plain.view, { scopeKeys: F.scopeWords(1, 'Shift') });
  draw(h, 30);
  ok(words === few + 1, '4: they stand under the glass as it goes to the eye');
  draw(h, 60 * 8);
  ok(words === few, '4: and go after a few seconds');
  // Lowered for a moment, and up again.
  h.t += 1;
  draw(h, 30);
  ok(words === few + 1, '4: and are there again the next time');
  ok(/if \(said >= SCOPE_SAID\.times\) return;/.test(main) && /this\.input\.bindings\.speedUp\?\.\[0\]/.test(main) && /ctx\.input\.held\('speedUp'\)/.test(text('src/combat/bountyHunter.ts')), '4: a few times and no more, the key being the one the gunner reads');
}
{
  const who = { who: true, whoKey: 5, whoName: 'Somebody', whoFoe: true, whoFriend: false };
  const lit = (more: object) => {
    at(V.SCOPE_RIFLE, { ...who, ...more });
    return colours.includes(COL.bad);
  };
  ok(lit({ whoAimed: true }) && !lit({ whoAimed: false }) && !lit({ whoAimed: true, whoFoe: false }), '5: it is red for a foe the shot would land on, and for nobody else');
}
console.log(`\nscope: ${checks} checks passed`);
