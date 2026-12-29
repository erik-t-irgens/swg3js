// A belt's own Brightness and Width, from the space body viewer's page to the night sky's band, under node with the viewer's
// drafts and stand-in air tables:
//   1. what a system keeps of them (`system.js`): a belt's Brightness to 300 and every other body's to 3 as ever, its Width only
//      where it is not the start every belt had, and a system saved before belts had either written back byte for byte (the code
//      before it, out of git, against the shipped file's systems and every draft);
//   2. both through Save to game (`gameBodiesFile`), the game's reader (`cleanBodiesFile`) and the world's motion to the numbers
//      the band's program reads, and a belt with neither giving the band exactly the numbers it had;
//   3. the band followed as the page edits it: a slider, a look or a second belt changes the numbers of the band that stands, on
//      the same material; the Drawn tick takes the band away and brings it back; the page's own looks are worn where handed in;
//   4. a belt's numbers toward one body alone (`beltNumbersInto`), drawn or not, are the drawn belt's;
//   5. the band's program itself, run a pixel at a time over the whole sky: with one belt drawn and with two every pixel is a
//      number and the belts are light (the place a second belt would have holds noughts, and a radius of nought divided by made
//      every pixel no number, which the card drew as nothing); an empty place is never worked out, and Brightness is so many times
//      the light, pixel by pixel;
//   6. the belt's own page (`viewer/beltPage.js`) over a stand-in of the page's helpers: the drawing's rows in their order and none the
//      band does not read, its sliders and their resets, and its words on where the world stands to the belt.
//
// Run: node tools/swg/tests/beltDials.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as TSL from 'three/tsl';
import { AIR, AIR_UNITS } from '../../../src/sky/air/airApi.ts';
import { sceneUnits } from '../../../src/sky/air/airTwin.ts';
import { DRAFT_SYSTEMS, draftSystem } from '../../../src/sky/system/drafts.js';
import { DIALS, cleanSystem } from '../../../src/sky/system/system.js';
import { SKY_MOTION, skyMotionFor, type SkyMotion } from '../../../src/sky/system/skyMotion.ts';
import { BELT_STRIDE, BELT_TUNE, beltNumbersInto } from '../../../src/sky/system/beltSky.ts';
import { BELT_DIALS } from '../../../src/sky/look/partdials.js';
import * as BF from '../../../src/sky/look/bodiesFile.ts';
import { gameBodiesFile } from '../../../viewer/gameBodies.mjs';
import { beltPage, beltStandWords } from '../../../viewer/beltPage.js';
import { fragmentWithValues, textRenderer } from './wgslBuild.ts';
import { pixelOf } from './wgslEval.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
let checks = 0;
const ok = (cond: boolean, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

AIR_UNITS.scene = sceneUnits();
// The graphs are built only when three compiles them, which nothing here does.
AIR.tables = { transmittanceToSpace: () => (TSL as Any).vec3(1), skyRadiance: () => (TSL as Any).vec3(0) } as Any;
const { NightSky } = await import('../../../src/sky/night/nightGpu.ts');

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** The Karthakk draft with its belt drawn, wearing `look`, and `edit` made to it. */
const karthakk = (edit?: (b: Any, sys: Any) => void): Any => {
  const s = copy(draftSystem('karthakk')) as Any;
  const b = s.bodies.find((x: Any) => x.id === 'spine');
  b.drawn = true;
  b.look = 'dust';
  edit?.(b, s);
  return s;
};
const LOOK = { name: 'Dust', kind: 'sphere', layers: {}, generated: { recipe: 'none', seed: 1, dials: {}, belt: { kind: 'belt', dials: { count: 9000, dust: 0.3, thickness: 0.3, dustColour: '#7a7068', colour: '#5a5048' } } } };
const SKY = { sun: { size: 0.6 }, moon: { size: 0.5 }, celestials: [] };
const spineOf = (sys: Any): Any => sys.bodies.find((b: Any) => b.id === 'spine');

// ---------------------------------------------------------------- 1. what a system keeps
{
  const D = DIALS as Any;
  ok(D.beltBrightness.min === 0.1 && D.beltBrightness.max === 300 && D.beltBrightness.start === 1 && D.beltBrightness.log === true, "a belt's Brightness runs from 0.1 to 300, as finely at 1 as at 100, and starts at 1");
  ok(D.beltWidth.start === BELT_TUNE.width && D.beltWidth.min > 0, `its Width starts at every belt's (${BELT_TUNE.width} of its orbit's size)`);
  const kept = (edit: (b: Any) => void): Any => spineOf(cleanSystem(karthakk(edit)));
  ok(kept((b) => (b.brightness = 12.5)).brightness === 12.5 && kept((b) => (b.brightness = 999)).brightness === 300 && kept((b) => (b.brightness = -1)).brightness === 0 && kept((b) => (b.brightness = 0)).brightness === 0, "a belt's Brightness is held to its range, and a file's nought is kept as it is read");
  const moon = karthakk((_, s) => (s.bodies.find((x: Any) => x.kind !== 'belt' && x.kind !== 'star').brightness = 12.5));
  ok((cleanSystem(moon) as Any).bodies.every((b: Any) => b.kind === 'belt' || b.brightness <= 3), "every other body's Brightness is held to 3 as ever");
  ok(kept((b) => (b.width = 0.2)).width === 0.2 && kept((b) => (b.width = 7)).width === D.beltWidth.max && kept((b) => (b.width = 'wide')).width === undefined, 'its Width is held to its range, and a word for one is none');
  ok(!('width' in kept(() => {})) && !('width' in kept((b) => (b.width = BELT_TUNE.width))), 'at its start it is not written at all');
  ok(!(cleanSystem(karthakk((_, s) => (s.bodies.find((x: Any) => x.kind === 'planet').width = 0.2))) as Any).bodies.some((b: Any) => 'width' in b), 'no body but a belt has one');

  // the code before a belt had either, out of git, over every system there is
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'belt-dials-'));
  try {
    const was = path.join(tmp, 'system.mjs');
    const text = execFileSync('git', ['show', 'fcacb5f2:src/sky/system/system.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
    fs.writeFileSync(was, text.replace(/from '\.\/([a-z0-9]+\.js)'/g, (_, f) => `from '${pathToFileURL(path.join(ROOT, 'src/sky/system', f)).href}'`));
    const old = (await import(pathToFileURL(was).href)) as Any;
    // (his own file moves as he works: a system whose belt has a number the older code did not know is left out)
    const plain = (s: Any): boolean => !(s.bodies ?? []).some((b: Any) => b?.kind === 'belt' && (b.width !== undefined || b.brightness > 3));
    const shipped = Object.values((JSON.parse(fs.readFileSync(path.join(ROOT, 'public/sky/bodies.json'), 'utf8')) as Any).systems ?? {}).filter(plain) as Any[];
    const all = [...shipped, ...(DRAFT_SYSTEMS as string[]).map((id) => draftSystem(id) as Any), karthakk()].filter(Boolean);
    let same = 0;
    for (const s of all) if (JSON.stringify(cleanSystem(s)) === JSON.stringify(old.cleanSystem(s))) same++;
    ok(all.length > 3 && same === all.length, `a system saved before is kept byte for byte (${same} of ${all.length}, the shipped file's and every draft)`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- 2. the page to the band
/** The page's choices as the game reads them after Save to game. */
const saved = (sys: Any): Any => BF.cleanBodiesFile(copy(gameBodiesFile({ looks: { dust: LOOK }, uses: {}, starSystems: { karthakk: { applied: true, system: sys } } } as Any, { at: 'now' }))).file;
const motionOf = (file: Any): SkyMotion => {
  const m = skyMotionFor(file.systems, 'lok', 'lok', SKY as Any);
  if (!m) throw new Error('the system made no motion');
  m.at({ count: 1000.25 });
  return m;
};
const renderer: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve() };
const nightOf = (file: Any, looks?: Any): Any => {
  BF.SKY_BODIES.file = file;
  SKY_MOTION.now = motionOf(file);
  return new NightSky(renderer, { planet: 'lok', key: 'karthakk', placeOf: () => ({ x: 1, y: 2, z: 3 }), looks });
};
/** The band's numbers for its first belt after a frame, as its program reads them. */
const numbers = (band: Any, motion: SkyMotion): { shape: number[]; tint: number[]; all: number[] } => {
  band.frame(motion);
  return { shape: band.u.shape[0].toArray(), tint: band.u.tint[0].toArray(), all: band.u.all.toArray() };
};
{
  const start = saved(karthakk());
  const own = saved(karthakk((b) => Object.assign(b, { brightness: 10, width: 0.02 })));
  ok(spineOf(own.systems.karthakk).brightness === 10 && spineOf(own.systems.karthakk).width === 0.02, "both are written by Save to game and kept by the game's reader");
  ok(!JSON.stringify(start).includes('"width"'), 'a belt with none of its own is written as before');
  const n0 = nightOf(start);
  const a = numbers(n0.belts, SKY_MOTION.now!);
  const m = SKY_MOTION.now!;
  const r = m.belts[7];
  const dust = 0.3 + (0.25 * 9000) / 12000;
  ok(a.shape[0] === r * BELT_TUNE.thick * 0.3 && a.shape[1] === r * BELT_TUNE.width && a.shape[2] === dust && a.shape[3] === 1, `with neither, the band has exactly the numbers it had (${a.shape.map((v) => v.toPrecision(4)).join(', ')})`);
  const n1 = nightOf(own);
  const b = numbers(n1.belts, SKY_MOTION.now!);
  ok(b.shape[2] === dust * 10 && Math.abs(b.shape[1] - r * 0.02) < 1e-15 && b.shape[0] === a.shape[0] && b.all.join() === a.all.join(), 'at Brightness 10 and Width 0.02 its light is ten times and its half width 0.02 of its orbit, and nothing else moves');
  const off = numbers(nightOf(saved(karthakk((x) => (x.brightness = 0)))).belts, SKY_MOTION.now!);
  ok(off.shape[2] === 0, 'at Brightness 0 it gives no light');
}

// ---------------------------------------------------------------- 3. the band followed as the page edits
{
  const file = saved(karthakk());
  const night = nightOf(file, { dust: LOOK });
  const band = night.belts;
  const material = band.mesh.material;
  const v = material.version;
  const edit = (sys: Any, looks: Any = { dust: LOOK }): SkyMotion => {
    const mo = motionOf(saved(sys));
    night.takeBelts(mo.beltKit, looks);
    return mo;
  };
  let mo = edit(karthakk((b) => Object.assign(b, { brightness: 4, width: 0.1 })));
  const s = numbers(night.belts, mo).shape;
  ok(night.belts === band && Math.abs(s[1] / mo.belts[7] - 0.1) < 1e-12 && s[2] > 1.9, 'a slider moved: the band that stands has the new numbers');
  const thick = copy(LOOK) as Any;
  thick.generated.belt.dials.thickness = 0.1;
  thick.generated.belt.dials.dustColour = '#ff0000';
  thick.generated.belt.dials.dust = 1;
  mo = edit(karthakk(), { dust: thick });
  const t = numbers(night.belts, mo);
  ok(night.belts === band && Math.abs(t.shape[0] - mo.belts[7] * BELT_TUNE.thick * 0.1) < 1e-15 && t.tint[0] > t.tint[2] * 5, "the look's own thickness and dust colour too, from the page's looks and not the file the game read");
  mo = edit(karthakk((b, sys) => sys.bodies.push({ ...copy(b), id: 'second', name: 'Second', radius: 2 })));
  numbers(night.belts, mo);
  ok(night.belts === band && night.belts.count === 2 && night.belts.u.shape[1].w === 1, 'a second belt is drawn by the same band');
  ok(band.mesh.material === material && material.version === v, 'and no program is made for any of it (the same material, untouched)');
  mo = edit(karthakk((b) => (b.drawn = false)));
  ok(night.belts === null && !night.group.children.some((o: Any) => o.name === 'night: belts'), 'its Drawn tick taken off: no band hangs in the night');
  mo = edit(karthakk());
  ok(night.belts !== null && night.group.children.includes(night.belts.mesh) && numbers(night.belts, mo).shape[3] === 1, 'ticked again: the band is back, drawn');
  night.dispose();
  night.takeBelts(mo.beltKit, null);
  ok(!night.group.children.some((o: Any) => o.name === 'night: belts'), 'a night let go takes none');
}

// ---------------------------------------------------------------- 4. one belt's numbers, drawn or not
{
  const drawn = motionOf(saved(karthakk())) as Any;
  const hidden = motionOf(saved(karthakk((b) => (b.drawn = false)))) as Any;
  const out = new Float64Array(BELT_STRIDE * 2);
  const i = hidden.model.sys.bodies.findIndex((b: Any) => b.id === 'spine');
  beltNumbersInto(hidden.model, hidden.state, i, out, BELT_STRIDE);
  ok(hidden.beltKit.count === 0 && Array.from(out.subarray(BELT_STRIDE)).join() === Array.from(drawn.belts.subarray(0, BELT_STRIDE)).join() && out[0] === 0, "a belt that is not drawn has the numbers it would be drawn with");
}

// ---------------------------------------------------------------- 5. the band's program, run
{
  textRenderer();
  /** The band of `sys` as its program answers over the sky: every way's light, how often a crossing was worked out, and what was no number. */
  const seen = (sys: Any): { light: number[]; most: number; none: string[]; crossings: number } => {
    const file = saved(sys);
    const night = nightOf(file);
    const program = fragmentWithValues(night.belts.mesh);
    night.belts.frame(SKY_MOTION.now!);
    const pixel = pixelOf(program.text);
    const values = program.values();
    const light: number[] = [];
    const none = new Set<string>();
    let crossings = 0;
    for (let e = -80; e <= 90; e += 10) {
      for (let a = 0; a < 360; a += 12) {
        const [E, A] = [(e * Math.PI) / 180, (a * Math.PI) / 180];
        const ran = pixel({ ...values, positionLocal: [Math.cos(E) * Math.cos(A), Math.sin(E), Math.cos(E) * Math.sin(A)] });
        light.push(ran.colour[1]);
        for (const n of ran.none) none.add(n);
        crossings = Math.max(crossings, ran.calls.acos ?? 0);
      }
    }
    night.dispose();
    return { light, most: Math.max(...light), none: [...none], crossings };
  };
  const one = seen(karthakk());
  ok(one.none.length === 0 && one.light.every(Number.isFinite), `one belt drawn: every pixel of the sky is a number${one.none.length ? ` (none: ${one.none.slice(0, 4).join(', ')})` : ''}`);
  ok(one.most > 0 && one.light.filter((v) => v > one.most / 10).length > one.light.length / 10, `and the belt is light: the brightest way ${one.most.toExponential(2)}, a tenth of it or more over ${one.light.filter((v) => v > one.most / 10).length} of ${one.light.length} ways (Lok stands inside its dust)`);
  ok(one.crossings === 3, 'the place of a belt that is not there is never worked out (three crossings, one belt\'s)');
  const two = seen(karthakk((b, sys) => sys.bodies.push({ ...copy(b), id: 'second', name: 'Second', radius: 2 })));
  ok(two.none.length === 0 && two.crossings === 6 && two.light.every((v, i) => v >= one.light[i] - 1e-18) && two.light.some((v, i) => v > one.light[i]), 'two belts drawn: both are, the second added to the first');
  const bright = seen(karthakk((b) => (b.brightness = 10)));
  ok(bright.light.every((v, i) => Math.abs(v - 10 * one.light[i]) <= 1e-9 * bright.most), 'at Brightness 10 every pixel is ten times as bright');
  const thin = seen(karthakk((b) => (b.width = 0.01)));
  ok(thin.none.length === 0 && thin.light.some((v, i) => v < one.light[i] * 0.9), 'a narrower Width holds less light');
}
SKY_MOTION.now = null;
BF.SKY_BODIES.file = null;

// ---------------------------------------------------------------- 6. the belt's own page
{
  type Node = { tag: string; cls: string; text: string; value: Any; checked?: boolean; disabled?: boolean; kids: Any[]; on: Record<string, () => void>; append(...k: Any[]): void; addEventListener(n: string, f: () => void): void; readonly words: string; textContent: string };
  const el = (tag: string, props: Any = {}, ...kids: Any[]): Node => {
    const n: Node = {
      tag, cls: props.class ?? '', text: props.text ?? '', value: props.value, kids: [], on: {},
      append(...k) { this.kids.push(...k.flat().filter((x: Any) => x !== null && x !== undefined && x !== false)); },
      addEventListener(name, f) { this.on[name] = f; },
      get words() { return [this.text, ...this.kids.map((k: Any) => (typeof k === 'string' ? k : k.words))].join(' ').replace(/\s+/g, ' ').trim(); },
      get textContent() { return this.text; },
      set textContent(t) { this.text = t; },
    };
    n.append(...kids);
    return n;
  };
  const page = (sys: Any, over: Any = {}): { rows: Node[]; words: string[]; dials: Any[]; ofLook: Any[] } => {
    const dials: Any[] = [];
    const ofLook: Any[] = [];
    const M = (motionOf(saved(karthakk())) as Any).model;
    const b = spineOf(sys);
    const rows = beltPage({
      el, id: 'karthakk', sys, b, M, world: 'lok', worldName: () => 'Lok', systemName: () => 'Karthakk system',
      sysDial: (d: Any) => { dials.push(d); return el('dial', { text: d.label }); },
      lookDial: (lookId: string, d: Any) => { ofLook.push([lookId, d]); return el('dial', { text: d.label }); },
      lookPick: () => [el('select'), el('reset')], drawnTick: (words: string) => el('tick', { text: words }),
      btn: (text: string, _: string, f: () => void) => { const r = el('button', { text }); r.on.click = f; return r; },
      sysResetValue: (_: string, find: (s: Any) => Any, k: string) => { const v = find(karthakk())?.[k]; return v === undefined ? null : { value: v, from: 'the draft' }; },
      edit: (f: (b: Any) => void) => f(b), looks: { dust: LOOK }, wearers: () => [], ownCopy: () => {}, editLook: () => {}, gameDrawn: true, showAsGame: () => {}, applied: true, ...over,
    }) as Node[];
    return { rows, words: rows.map((r) => r.words), dials, ofLook };
  };
  const sys = karthakk((b) => (b.brightness = 10));
  const p = page(sys);
  const order = ['The band', 'Brightness', 'Thickness', 'Width', 'Dust', 'Rocks', 'Dust colour', 'Rock colour', 'Look', 'Drawn in the sky', 'Its orbit', 'Orbit size', 'Orbit tilt', 'Tilt line'];
  const at = order.map((w) => p.words.findIndex((x) => x.startsWith(w)));
  ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])), `the page holds the band's numbers in the drawing's order (${order.join(', ')})`);
  ok(!p.words.some((w) => /^(Period|Starts at|Size|Locked|Own day|Colour)\b/.test(w)), 'and nothing the band does not read');
  ok(p.words.some((w) => w.includes("Lok's own orbit is 0.91, so at 0.95 you stand inside the belt")), 'it says where the world stands to the belt');
  const said = (radius: number, width?: number): string => beltStandWords(sys, { ...spineOf(sys), radius, ...(width ? { width } : {}) }, (motionOf(saved(karthakk())) as Any).model, 'Lok', 0.1);
  ok(/all round you/.test(said(2)) && /at dusk and at dawn/.test(said(0.4)) && /all round you/.test(said(0.95, 0.02)), 'and it says so as the orbit and the Width move');
  const dial = (l: string): Any => p.dials.find((d) => d.label === l);
  dial('Width').onSet(0.2);
  ok(spineOf(sys).width === 0.2, 'its Width slider writes the belt');
  dial('Width').onSet(dial('Width').reset.value);
  ok(!('width' in spineOf(sys)), 'and put back it is not written');
  // the look's rows are the Look tab's own, with its ranges, over the look the belt wears
  ok(p.ofLook.map(([, d]) => d.k).join() === 'thickness,dust,count,dustColour,colour' && p.ofLook.every(([id, d]) => {
    const tab = BELT_DIALS.find((x: Any) => x.k === d.k) as Any;
    return id === 'dust' && tab && d.type === tab.type && d.min === tab.min && d.max === tab.max && d.step === tab.step && !!d.live === !!tab.live;
  }), "the look's rows have the Look tab's own kinds, ranges and steps");
  // where a look leaves one out, the row shows the number the band is drawn with
  const bare = copy(LOOK) as Any;
  bare.generated.belt.dials = {};
  const whole = copy(LOOK) as Any;
  for (const [, d] of p.ofLook) whole.generated.belt.dials[d.k] = d.unset;
  const drawnWith = (look: Any): number[] => {
    const night = nightOf(saved(karthakk()), { dust: look });
    const n = numbers(night.belts, SKY_MOTION.now!);
    night.dispose();
    return [...n.shape, ...n.tint];
  };
  // (a colour box holds a 255th, some hundredths of a tint)
  const [none, shown] = [drawnWith(bare), drawnWith(whole)];
  ok(none.length === 8 && none.every((v, i) => Math.abs(v - shown[i]) <= (i < 4 ? 1e-9 : 0.02)), 'a number the look leaves out is shown as the one the band is drawn with');
  SKY_MOTION.now = null;
  BF.SKY_BODIES.file = null;
  ok(!page(karthakk((b) => (b.look = null))).words.some((w) => w.startsWith('Thickness')) && page(karthakk((b) => (b.look = null))).words.some((w) => w.includes('plain grey dust')), 'a belt with no look has none of them, and says what it is drawn as');
  ok(page(sys, { gameDrawn: false }).words[0].startsWith("Only the game's drawing shows it. Show it as the game draws it") && !p.words.some((w) => w.includes('Only the game')), 'in the plain view it says who draws it, with the button to it');
  ok(page(sys, { wearers: () => ['the Hoth belt'] }).words.some((w) => w.includes('the Hoth belt wears it too')), "a look worn elsewhere says by whom");
}

console.log(`\nbeltDials: ${checks} checks passed`);
