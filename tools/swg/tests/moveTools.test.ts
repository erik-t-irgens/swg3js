// The movement panel (`__debug.moveTools`): its dials moved through their own setters (src/player/moveToolsDials.ts), its page of
// climbs kept (src/ui/topOutList.ts) and its line on the screen (src/ui/toolsLine.ts) over a stand-in for the page, and the
// game's own lines that hand it the world, as text:
//  1. the dials: on their ranges, at their starts, undone and reset; the line they copy out sets them again and never slows or
//     holds play, so a pin of it leaves play at full speed; the lines' and the graphs' beside them;
//  2. refused in words where play may not be held (a server, another player, a death, a journey), and never refused in letting go;
//  3. the helper on the console: what it takes, what it says, a word it does not know refused;
//  4. the screen's line: what is on, with the key that ends it, written only when it changes, nothing with every tool off;
//  5. the page of climbs: the newest chosen, how long ago each was, a cut one marked, the chosen one saved under his word;
//  6. the game's own lines round them.
//
// Run: node tools/swg/tests/moveTools.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from './oldModules.ts';
import './climbFigure.ts';

const { PLAY, PLAY_SLOW_START, playBar } = await import('../../../src/core/playClock.ts');
const { MOVE_TOOLS_DIALS, MOVE_TOOLS_HOST, moveTools, moveToolsDialsFor, toolWords } = await import('../../../src/player/moveToolsDials.ts');
const { TOP_OUT, TOP_OUT_NAMES } = await import('../../../src/player/topOutTap.ts');
const { allDials, dialState, movedArgs, movedLine, putDialState, resetDial, resetDials } = await import('../../../src/ui/dials.ts');
const { TopOutList, agoWords, fileStamp } = await import('../../../src/ui/topOutList.ts');
const { ToolsLine } = await import('../../../src/ui/toolsLine.ts');
const { DEBUG_GROUPS } = await import('../../../src/ui/debugModel.ts');
const { MOVE_VIEW } = await import('../../../src/ui/moveView.ts');
const { CHANNELS, KINDS, PEN } = await import('../../../src/ui/moveLines.ts');
const { GRAPH_MOST, GRAPH_NAMES, GRAPH_TUNE } = await import('../../../src/ui/moveGraphs.ts');
type NumberDial = import('../../../src/ui/dials.ts').NumberDial;
type ChoiceDial = import('../../../src/ui/dials.ts').ChoiceDial;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const read = (f: string) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
const dial = (key: string) => allDials(MOVE_TOOLS_DIALS).find((d) => d.key === key)!;
const speed = dial('tune.speed') as NumberDial;
const slow = dial('slow') as ChoiceDial;
const hold = dial('hold') as ChoiceDial;
const step = dial('step') as ChoiceDial;
const length = dial('tune.step') as ChoiceDial;
const record = dial('tune.record') as ChoiceDial;

// ---- 1. the dials ----------------------------------------------------------------------------------------------------------------
ok(moveToolsDialsFor('moveTools') === MOVE_TOOLS_DIALS && moveToolsDialsFor('move') === null, 'the debug menu finds them under `moveTools` and nowhere else');
ok(DEBUG_GROUPS.filter((g) => g.helpers.includes('moveTools')).length === 1, `and lists the helper in one group (${DEBUG_GROUPS.find((g) => g.helpers.includes('moveTools'))?.title})`);
ok(allDials(MOVE_TOOLS_DIALS).every((d) => d.note.length > 40 && d.label.length > 2) && speed.min === 0.1 && speed.max === 1 && speed.get() === PLAY_SLOW_START, 'every dial says what it does; the speed runs from a tenth to one');
ok(slow.get() === 'full speed' && hold.get() === 'running' && length.get() === "the display's" && record.get() === 'off' && !TOP_OUT.ready, 'at the start play runs at full speed, nothing is held, and nothing is recorded or made');
speed.set(0.4);
slow.set('slow motion');
hold.set('held');
length.set('1/60 s');
ok(PLAY.rate === 0.4 && PLAY.held && PLAY.sixtieth, 'each moves the play clock itself');
ok(movedArgs(MOVE_TOOLS_DIALS) === "{ tune: { speed: 0.4, step: '1/60 s' } }", `and the line they copy out holds the settings alone (${movedLine(MOVE_TOOLS_DIALS)}): pinned, it neither slows play nor holds it`);
// (A pin of it, run on a fresh page.)
PLAY.reset();
moveTools({ tune: { speed: 0.4, step: '1/60 s' } });
ok(PLAY.rate === 1 && !PLAY.on && PLAY.slow === 0.4, 'run at a start, play is at full speed and the slider stands where it was kept');
slow.set('slow motion');
const undo = dialState(MOVE_TOOLS_DIALS, speed);
speed.set(0.15);
putDialState(speed, undo);
ok(PLAY.slow === 0.4 && PLAY.rate === 0.4, 'an undo of the slider puts the speed back, and play with it');
resetDial(MOVE_TOOLS_DIALS, speed);
ok(PLAY.slow === PLAY_SLOW_START && PLAY.rate === PLAY_SLOW_START, 'and its reset is where it starts');
hold.set('held');
step.set('one frame');
ok(PLAY.steps === 1 && step.get() === '' && dialState(MOVE_TOOLS_DIALS, step).on === false, 'the step is a button: it asks one frame and never stands moved');
putDialState(step, { v: '', on: false });
ok(PLAY.steps === 1, 'nor does an undo ask another');
resetDials(MOVE_TOOLS_DIALS);
ok(!PLAY.on && !PLAY.sixtieth && movedLine(MOVE_TOOLS_DIALS) === '', 'reset all lets go, runs at full speed and puts every setting back');

// The lines and the graphs.
{
  let told = 0;
  MOVE_VIEW.onChange = () => void told++;
  const mine = MOVE_TOOLS_DIALS.groups.filter((g) => /^(Lines|Graphs)/.test(g.title)).flatMap((g) => g.dials);
  ok(mine.length === 15 && !MOVE_VIEW.on && CHANNELS.every((c) => (dial(`tune.${c}`) as ChoiceDial).get() === 'off' && (dial(`tune.${c}Shows`) as ChoiceDial).get() === 'all') && (dial('tune.graphs') as ChoiceDial).get() === 'off', 'at the start every channel of lines is off and set to draw all of it, and the graphs are off');
  const of = (k: string) => dial(k) as NumberDial;
  ok(of('tune.lineWidth').get() === 1.5 && of('tune.graphSeconds').get() === 4 && of('tune.graphWidth').get() === 320 && of('tune.graphHeight').get() === 80 && [1, 2, 3, 4].map((i) => (dial(`tune.graph${i}`) as ChoiceDial).get()).join() === 'hip height,foot slip,camera distance,nothing', 'a line a pixel and a half wide; the hips, the feet\'s slip and the camera over four seconds, 320 by 80');
  for (const d of mine) {
    const was = told;
    const start = d.get();
    if (d.kind === 'choice') for (const c of d.choices) {
      d.set(c);
      assert.equal(d.get(), c, `${d.key} takes ${c}`);
    } else for (const v of [d.min, d.max, d.min + d.step]) {
      d.set(v);
      assert.equal(d.get(), v, `${d.key} takes ${v}`);
    }
    assert.ok(told > was, `${d.key} says it has moved`);
    const undo = dialState(MOVE_TOOLS_DIALS, d);
    resetDial(MOVE_TOOLS_DIALS, d);
    assert.equal(d.get(), start, `${d.key} goes back to its start`);
    putDialState(d, undo);
    assert.equal(d.get(), undo.v, `and an undo of that puts it back: ${d.key}`);
    resetDial(MOVE_TOOLS_DIALS, d);
  }
  ok(!MOVE_VIEW.on && movedLine(MOVE_TOOLS_DIALS) === '', 'each of the fifteen takes every value it offers, says it has moved, goes back to its start, and is undone');
  of('tune.lineWidth').set(99);
  of('tune.graphWidth').set(1e6);
  ok(PEN[0] === 6 && GRAPH_TUNE.width === GRAPH_MOST.width, 'a number out of its range is held to it');
  resetDials(MOVE_TOOLS_DIALS);
  const said = moveTools({ tune: { feet: 'on', feetShows: 'rays', climb: 'on', graphs: 'on', graph4: 'frame time', graphSeconds: 2 } }) as { lines: { on: string[]; dropped: number }; graphs: { on: boolean; shown: string[]; frames: number; megabytes: number } };
  ok(said.lines.on.join() === 'feet,climb' && said.graphs.on && said.graphs.shown.join() === 'hip height,foot slip,camera distance,frame time' && MOVE_VIEW.lines.kind[0] === KINDS.feet.indexOf('rays') && MOVE_VIEW.graphs.wantsFrames, 'the helper turns them on and says what stands');
  ok(toolWords() === 'Lines: feet, climb \u00b7 Graphs', `and the screen's line says so (${toolWords()})`);
  ok(movedArgs(MOVE_TOOLS_DIALS) === "{ tune: { feet: 'on', feetShows: 'rays', climb: 'on', graphs: 'on', graph4: 'frame time', graphSeconds: 2 } }" && GRAPH_NAMES.length === 11, 'and the line they copy out sets them again');
  moveTools({ reset: true });
  ok(!MOVE_VIEW.on && toolWords() === '' && GRAPH_TUNE.seconds === 4, 'and a reset turns them all off');
  MOVE_VIEW.onChange = () => {};
}

// ---- 2. where play may not be held ------------------------------------------------------------------------------------------------
for (const [server, peers, dying, away] of [[true, false, false, false], [false, true, false, false], [false, false, true, false], [false, false, false, true]] as const) {
  const why = playBar(server, peers, dying, away);
  MOVE_TOOLS_HOST.bar = () => why;
  const said = [slow.set('slow motion'), hold.set('held'), step.set('one frame')];
  ok(!PLAY.on && PLAY.steps === 0 && said.every((w) => w.length === 1 && w[0].includes(why)), `slow motion, the hold and the step are refused, saying why: ${why}`);
}
PLAY.slowMotion(true);
PLAY.hold();
ok(hold.set('running').length === 0 && slow.set('full speed').length === 0 && !PLAY.on, 'and letting go is never refused');
MOVE_TOOLS_HOST.bar = () => '';

// ---- 3. the console ---------------------------------------------------------------------------------------------------------------
{
  const said = moveTools({ slow: true, hold: true, tune: { record: 'on', step: 'no such', speed: 0.5, wrong: 1 } as never }) as { words: string[]; speed: number; held: boolean; mayHold: string; record: { on: boolean; columns: number; megabytes: number } };
  ok(said.speed === 0.5 && said.held && said.mayHold === 'yes' && said.record.on && said.record.columns === TOP_OUT_NAMES.length && said.record.megabytes > 10 && said.record.megabytes < 20, `the helper does what it is asked and says what stands (the record's buffers ${said.record.megabytes} MB)`);
  ok(said.words.length === 2 && said.words.some((w) => w.includes("the display's, 1/60 s")) && said.words.some((w) => w.includes('wrong')), `and refuses in words what it does not know (${said.words.join('; ')})`);
  const back = moveTools({ reset: true }) as { speed: number; held: boolean; record: { on: boolean } };
  ok(back.speed === 1 && !back.held && !back.record.on && PLAY.slow === PLAY_SLOW_START, '`reset` puts everything back');
}

// ---- the stand-in for the page ----------------------------------------------------------------------------------------------------
class Node {
  tag: string;
  id = '';
  className = '';
  title = '';
  type = '';
  hidden = false;
  kids: Node[] = [];
  parent: Node | null = null;
  private own = '';
  private heard: (() => void)[] = [];
  writes = 0;
  constructor(tag: string) {
    this.tag = tag;
  }
  get textContent(): string {
    return this.own + this.kids.map((k) => k.textContent).join('');
  }
  set textContent(v: string) {
    this.own = v;
    this.kids = [];
    this.writes++;
  }
  append(...n: Node[]): void {
    for (const k of n) this.appendChild(k);
  }
  appendChild(n: Node): Node {
    n.parent = this;
    this.kids.push(n);
    return n;
  }
  addEventListener(_t: string, f: () => void): void {
    this.heard.push(f);
  }
  click(): void {
    for (const f of this.heard) f();
  }
  get isConnected(): boolean {
    return true;
  }
  get offsetParent(): Node | null {
    return this.shown ? this : null;
  }
  shown = true;
  all(): Node[] {
    return [this, ...this.kids.flatMap((k) => k.all())];
  }
}
const g = globalThis as unknown as Record<string, unknown>;
const head = new Node('head');
g.document = { head, createElement: (t: string) => new Node(t), getElementById: (id: string) => head.kids.find((k) => k.id === id) ?? null };
let ticks: (() => void)[] = [];
g.window = {
  setInterval: (f: () => void) => {
    ticks.push(f);
    return ticks.length;
  },
  clearInterval: (id: number) => {
    if (id) ticks[id - 1] = () => {};
  },
  setTimeout: () => 0,
};

// ---- 4. the line on the screen ----------------------------------------------------------------------------------------------------
{
  const ui = new Node('div');
  const line = new ToolsLine(ui as never);
  const root = ui.kids[0];
  MOVE_TOOLS_HOST.key = (a) => ({ playHold: 'Num 8', playStep: 'Num 9', playSlow: 'Num 7' })[a];
  const say = () => line.show(toolWords());
  say();
  ok(toolWords() === '' && root.id === 'tools-line' && root.hidden && line.writes === 0, 'with every tool off the line is hidden and nothing is written');
  PLAY.slowMotion(true);
  say();
  ok(!root.hidden && root.textContent === 'Slow motion 0.25: Num 7 full speed', `slow motion says so (${root.textContent})`);
  PLAY.hold();
  TOP_OUT.set(true);
  say();
  ok(root.textContent === 'Held: Num 9 one frame, Num 8 lets go \u00b7 Slow motion 0.25: Num 7 full speed \u00b7 Recording top-outs', `every tool that is on, on the one line (${root.textContent})`);
  const n = line.writes;
  for (let i = 0; i < 100; i++) say();
  ok(line.writes === n, 'and the page is written to only when what it says changes');
  PLAY.reset();
  TOP_OUT.set(false);
  say();
  ok(root.hidden, 'with everything off again it stands aside');
}

// ---- 5. the climbs kept -----------------------------------------------------------------------------------------------------------
{
  let now = 100_000;
  let date = new Date(2026, 11, 22, 14, 3, 22);
  const saved: { name: string; text: string }[] = [];
  const list = new TopOutList({ record: TOP_OUT, now: () => now, date: () => date, turnOn: () => TOP_OUT.set(true), save: (name, text) => void saved.push({ name, text }) });
  let said: [string, string] = ['', ''];
  let page = new Node('div');
  const draw = () => {
    page = new Node('div');
    ticks = [];
    list.draw(page as never, (t, tone) => void (said = [t, tone]), draw);
  };
  const button = (words: string) => page.all().find((k) => k.tag === 'button' && k.textContent.startsWith(words));
  draw();
  ok(list.label === 'Top-outs' && !!button('Record top-outs') && !button('It jittered'), 'with the record off the page offers to turn it on, and nothing to save');
  button('Record top-outs')!.click();
  ok(TOP_OUT.on && !button('Record top-outs') && /No climb is kept yet/.test(page.textContent), 'and says what to do once it is on');
  // Climbs put through the game's own record, of nothing but the few numbers it reads.
  const c = (name: string) => TOP_OUT_NAMES.indexOf(name);
  const go = (n: number, phase: number, climb = false, up = false) => {
    for (let i = 0; i < n; i++) {
      TOP_OUT.row.fill(0);
      TOP_OUT.row[c('dt')] = 0.01;
      TOP_OUT.row[c('ledge.phase')] = phase;
      TOP_OUT.row[c('ledge.climb')] = climb ? 1 : 0;
      TOP_OUT.row[c('ledge.climbedUp')] = up ? 1 : 0;
      TOP_OUT.tail = 0.05;
      TOP_OUT.now = now;
      TOP_OUT.frame();
      now += 10;
    }
  };
  TOP_OUT.onKept = (r) => {
    r.head = [['place', 'tatooine']];
    list.kept();
  };
  for (let k = 0; k < 4; k++) {
    go(60, 1);
    go(k === 2 ? 2500 : 80, 2, true);
    go(20, 0, false, true);
  }
  now += 125_000;
  date = new Date(date.getTime() + now - 100_000);
  draw();
  const rows = () => page.all().filter((k) => k.className.startsWith('tol-row'));
  ok(rows().length === 3 && rows()[0].className.endsWith(' on') && rows()[0].textContent.startsWith('Climb 4') && /2 min \d+ s ago/.test(rows()[0].textContent), `the last three, the newest first and chosen, each with how long ago (${rows().map((r) => r.textContent).join(' | ')})`);
  ok(rows()[1].textContent.includes('cut short') && !rows()[0].textContent.includes('cut short'), 'one that ran out of rows says it is cut short');
  // How long ago keeps true while the page is up, and stops when it is not.
  now += 60_000;
  ticks.at(-1)!();
  ok(/3 min \d+ s ago/.test(rows()[0].textContent), 'the time keeps true while the page is up');
  const was = rows()[0].textContent;
  rows()[0].all().find((k) => k.className === 'tol-ago')!.shown = false;
  now += 60_000;
  ticks.at(-1)!();
  ok(rows()[0].textContent === was, 'and the clock ends once it is not');
  draw();
  rows()[2].click();
  ok(rows()[2].className.endsWith(' on') && !rows()[0].className.endsWith(' on') && rows()[2].textContent.startsWith('Climb 2'), 'another is chosen by a click');
  button('It was smooth')!.click();
  ok(saved.length === 1 && /^topout-smooth-20261222-\d{6}\.tsv$/.test(saved[0].name) && saved[0].text.includes('# he said\tsmooth') && saved[0].text.includes('# place\ttatooine') && said[1] === 'ok' && said[0].includes(saved[0].name), `the chosen one is saved under his word, by when it was climbed (${saved[0].name})`);
  ok(rows()[2].textContent.includes('saved: smooth'), 'and says so on its row');
  button('It jittered')!.click();
  button('It jittered')!.click();
  ok(saved.length === 3 && saved[1].name.startsWith('topout-jittered-') && saved[1].text === saved[2].text && saved[2].text.split('# climbed at').length === 2, 'saved again it is the same file, his word changed');
  // A new climb is the one chosen again.
  go(60, 1);
  go(80, 2, true);
  go(20, 0, false, true);
  draw();
  ok(rows()[0].className.endsWith(' on') && rows()[0].textContent.startsWith('Climb 5'), 'a climb just kept is the one chosen');
  ok(agoWords(1000) === '1 s ago' && agoWords(3_700_000) === '1 h 1 min ago' && fileStamp(new Date(2026, 0, 2, 3, 4, 5)) === '20260102-030405', 'and the words for the time');
  TOP_OUT.set(false);
}

// ---- 6. the game's own lines ------------------------------------------------------------------------------------------------------
{
  const main = read('src/main.ts');
  ok(/list: \(helper\) => \(helper === 'moveTools' \? this\.topOuts :/.test(main) && main.includes('?? moveToolsDialsFor(helper) ??') && main.includes('moveTools: (o: MoveToolsOptions = {}) => moveTools(o),'), 'the debug menu is given the dials and the page of climbs, and the console the helper');
  const wire = /private wireMoveTools\(\): void \{\n([\s\S]*?)\n {2}\}/.exec(main)?.[1] ?? '';
  ok(['MOVE_TOOLS_HOST.bar = () => this.playBarNow();', 'PLAY.onChange = () => this.sayTools();', 'TOP_OUT.onChange = () => this.sayTools();', 'TOP_OUT.onKept = (r) => this.keptTopOut(r);', 'MOVE_VIEW.words = new MoveWords(this.ui);', 'MOVE_VIEW.onChange = () => this.moveViewChanged();', 'onBindingsChanged(() => this.sayTools());'].every((l) => wire.includes(l)), 'the panel asks the game whether play may be held; the line is said again as a tool or a key changes');
  ok(/this\.toolsLine\?\.show\(this\.debugMenu\.open \? '' : toolWords\(\)\);/.test(main) && main.includes('shown: () => this.sayTools(),') && (read('src/ui/debugMenu.ts').match(/this\.deps\.shown\?\.\(\);/g) ?? []).length === 2, 'and stands aside while the debug menu is up, which says it all');
  ok(/runAtStart\(\(line\) => this\.messages\.system\(line\)\)\.then\(\(\) => \{\n[^\n]*\n\s*if \(PLAY\.on\) PLAY\.reset\(\);\n\s*\}\);/.test(main), 'a call pinned by hand that slowed or held play is undone once the pins have run: a page starts at full speed');
  const kept = /private keptTopOut\(r: TopOut\): void \{\n([\s\S]*?)\n {2}\}/.exec(main)?.[1] ?? '';
  ok(["'place'", "'on the course'", 'lipHead(TOP_OUT, r)', "'body'", 'ledgeScale()', "'aboard'", "'with a server'", "'quality'", "['three', THREE.REVISION]", 'tuneHead()', 'this.debugMenu.refreshList();'].every((l) => kept.includes(l)), "a kept climb's head is written there and then: the place, the lip, the body and its size, aboard or on a server, the quality, three's version, the tunes");
  ok(!/setInterval|requestAnimationFrame/.test(read('src/ui/toolsLine.ts')) && (read('src/ui/topOutList.ts').match(/setInterval/g) ?? []).length === 1, 'the line runs nothing of its own, and the page one clock a second while it is up');
}
console.log(`moveTools: ${checks} checks passed`);
