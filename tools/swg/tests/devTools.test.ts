// The developer's tools: the two strips and what hangs on each, what every key does to whatever strip is up, the key each window
// says shuts it, whom a switch and a server leave with the tools, the first screen's line of keys, and the nine players who came
// with keys of their own, each put through the game's own reading of the bindings. What only the game can do (the key block, the
// editor's gate, the windows shown) is read as text, since `main.ts` cannot be run in node.
//
// Everything here is made up. Run: node tools/swg/tests/devTools.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BINDINGS, loadedBindings, type Action } from '../../../src/core/input.ts';
import { DEFAULT_SETTINGS } from '../../../src/core/settings.ts';
import { INVENTORY_TABS, SWAP_CLASS, TOOL_TABS, hangStrip, swapWords, tabStrip, wireTabs } from '../../../src/ui/tabs.ts';
import { NEW_KEPT, SAID_MOST, Strips, TOOLS_KEPT, TOOLS_WAIT, firstKeys, keylessWindows, shutKey, toolsHere } from '../../../src/ui/devTools.ts';
import { closeWords } from '../../../src/ui/closeWords.ts';
import { GAMEPLAY } from '../../../src/ui/gameplayPage.ts';
import { KEY_GROUPS } from '../../../src/ui/menuWords.ts';
import { TOOLS_SAYS } from '../../../server/tools.mjs';
import { loadMenu } from './menuLoad.ts';
import { StandInEvent, StandInPage, storage, type Element0 } from './standInPage.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const text = (rel: string): string => readFileSync(join(REPO, rel), 'utf8').replace(/\r\n/g, '\n');
const cap = (code: string): string => code.replace(/^(Key|Digit)/, '').replace(/(Left|Right)$/, '').replace('Control', 'Ctrl').replace('Mouse0', 'LMB').replace('Mouse2', 'RMB');
const keys = (saved: Record<string, string[]> = {}): Record<Action, string[]> => loadedBindings(saved);

// ---------------------------------------------------------------- 1. the strips
{
  const own = INVENTORY_TABS.map((t) => t.id);
  const tools = TOOL_TABS.map((t) => t.id);
  ok(own.join() === 'backpack,housing,props,appearance,force', "the player's own menu is the backpack, the deeds, the props, the appearance and the skills");
  ok(!own.some((id) => (['wardrobe', 'weapons', 'garage', 'npcs'] as string[]).includes(id)) && !INVENTORY_TABS.some((t) => /give/i.test(t.label)), 'and nothing on it gives away clothes or weapons');
  ok(tools.join() === 'garage,npcs,wardrobe,weapons,props,housing,appearance', 'the tools are the vehicles, the people, the clothes, the weapons, the props, the buildings and the appearance');
}

/** The header of one window: its strip, whose markup is read back as it was written, and a click on it. */
function headerOf(markup: string) {
  let html = /<div class="tabs">([\s\S]*)<\/div>/.exec(markup)![1];
  let hear: ((e: unknown) => void) | null = null;
  const strip = {
    writes: 0,
    get innerHTML() {
      return html;
    },
    set innerHTML(v: string) {
      html = v;
      strip.writes++;
    },
    addEventListener: (_: string, fn: (e: unknown) => void) => void (hear = fn),
  };
  const swap = { textContent: '' };
  const root = { dataset: {}, querySelector: (sel: string) => (sel === '.tabs' ? strip : sel === '.swap' && html.includes('class="swap"') ? swap : null) } as unknown as HTMLElement;
  const ids = () => [...html.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
  const lit = () => [...html.matchAll(/class="tab on" data-tab="([^"]+)"/g)].map((m) => m[1]).join();
  const click = (id: string | null) => hear!({ target: { closest: () => (id ? { dataset: { tab: id } } : null) } });
  return { root, strip, swap, ids, lit, click };
}
{
  const h = headerOf(tabStrip(INVENTORY_TABS, 'props'));
  const picked: string[] = [];
  wireTabs(h.root, 'props', (id) => picked.push(id));
  hangStrip(h.root, 'tools', 'props');
  ok(h.ids().join() === [...TOOL_TABS.map((t) => t.id), SWAP_CLASS].join() && h.lit() === 'props', 'a window both strips have is written with the tools it was opened from, its own tab lit and the class button last');
  h.click('npcs');
  h.click('props');
  h.click(null);
  h.click(SWAP_CLASS);
  ok(picked.join() === `npcs,${SWAP_CLASS}`, 'and the one listener hears the tabs written after it, never its own tab nor the gap between two');
  swapWords(h.root, true);
  const withSaber = h.swap.textContent;
  swapWords(h.root, false);
  ok(withSaber === 'Class: saber' && h.swap.textContent === 'Class: guns', 'the button says which the hands have now');
  hangStrip(h.root, 'tools', 'props');
  ok(h.strip.writes === 1, 'opened again from the same strip it writes nothing');
  hangStrip(h.root, 'own', 'props');
  ok(h.ids().join() === INVENTORY_TABS.map((t) => t.id).join() && h.lit() === 'props', "opened from the player's own menu it has that menu's tabs, and no class button");
  hangStrip(h.root, 'garage', 'garage');
  ok(h.ids().length === 0 && /Garage/.test(h.strip.innerHTML), 'the garage by itself has no tab at all, only its name');
}

// ---------------------------------------------------------------- 2. who has them
{
  ok(toolsHere(true, 'everyone', false) === 'yes' && DEFAULT_SETTINGS.devTools === true, 'everybody has the tools to begin with');
  ok(toolsHere(false, 'everyone', false) === 'off' && toolsHere(false, 'admin', true) === 'off', 'their switch takes them away, from an admin too');
  ok(toolsHere(true, 'admin', false) === 'kept' && toolsHere(false, 'admin', false) === 'kept' && toolsHere(true, 'admin', true) === 'yes', 'a server may keep them to its admin, and its admin has them');
  const knob = GAMEPLAY.flatMap((g) => g.knobs).find((k) => k.key === 'devTools');
  ok(knob?.kind === 'toggle' && /free to take/.test(knob.hint) && /garage stays/.test(knob.hint), 'the switch is on the Gameplay page and says what it is, and what stays without it');
}

// ---------------------------------------------------------------- 3. the keys on whatever is up
{
  /** The game's half: what a turn leaves on the screen. */
  class Screen {
    strips = new Strips();
    up: string | null = null;
    tools = true;
    private do(t: { strip: string; tab: string; how: string }): string {
      this.up = t.how === 'shut' ? null : t.tab;
      return this.up === null ? 'shut' : `${t.strip}:${t.tab}`;
    }
    I = () => this.do(this.strips.inventory(this.up));
    C = () => this.do(this.strips.skills(this.up));
    F8 = () => this.do(this.strips.tools(this.up));
    B = () => this.do(this.strips.garage(this.up, this.tools));
    tab = (id: string) => this.do(this.strips.pick(id));
    says = (k = keys()) => cap(shutKey(this.up!, this.strips.at, this.strips.by, k));
  }
  {
    const s = new Screen();
    ok(s.F8() === 'tools:garage' && s.says() === 'F8' && s.tab('weapons') === 'tools:weapons' && s.says() === 'F8' && s.F8() === 'shut', 'F8 opens the tools on the vehicles, and shuts them on whichever tab is up');
    ok(s.F8() === 'tools:weapons', 'and opens them again on the tab used last');
    ok(s.B() === 'tools:garage' && s.says() === 'B' && s.B() === 'shut', 'B over them goes to the garage, and then shuts it');
  }
  {
    const s = new Screen();
    ok(s.B() === 'tools:garage' && s.says() === 'B' && s.tab('npcs') === 'tools:npcs' && s.says() === 'B' && s.B() === 'shut', 'B opens the garage and, as ever, shuts whichever tab was gone to from there, and every one of them says so');
    s.B();
    s.up = 'shipedit';
    ok(s.says() === 'B' && s.tab('garage') === 'tools:garage', "a ship's edit page is the garage's: its key shuts it, and its own tab goes back to the list");
    ok(s.F8() === 'shut', 'F8 shuts the tools whoever opened them');
  }
  {
    const s = new Screen();
    ok(s.I() === 'own:backpack' && s.says() === 'I' && s.C() === 'own:force' && s.says() === 'C' && s.C() === 'shut', 'I opens the backpack, C goes to Skills from there, and C shuts it');
    ok(s.I() === 'own:backpack', 'and I still opens the backpack: C has not moved its tab');
    s.tab('force');
    ok(s.I() === 'shut' && s.I() === 'own:force', 'where a click on the Skills tab has, and I shuts Skills too');
  }
  {
    const s = new Screen();
    s.F8();
    s.tab('housing');
    ok(s.I() === 'own:backpack', "I over the tools' buildings opens the player's own menu rather than shut it");
    s.tab('housing');
    ok(s.says() === 'I' && s.F8() === 'tools:housing' && s.says() === 'F8', 'the same window is shut by I in the one and by F8 in the other');
  }
  {
    const s = new Screen();
    s.tools = false;
    ok(s.B() === 'garage:garage' && s.says() === 'B' && s.B() === 'shut', 'without the tools B still opens the garage, by itself');
  }
  ok(cap(shutKey('force', 'own', 'spawner', keys({ emote1: ['KeyC'] }))) === 'I' && shutKey('props', 'tools', 'spawner', keys({ flashlight: ['F8'] })) === '', 'a window whose own key is somebody else\'s says the other that shuts it, and no key where there is none');
  const s = new Screen();
  s.F8();
  ok(s.says(keys({ spawner: ['KeyG'] })) === 'G', 'and a key moved is the key said');
  const editing = (window: string, strip: 'own' | 'tools') => cap(shutKey(window, strip, 'spawner', keys(), true));
  ok(editing('force', 'own') === 'I' && editing('backpack', 'own') === 'I' && editing('appearance', 'tools') === '' && editing('garage', 'tools') === '', 'with the world editor on, which keeps C, B and F8 for itself, Skills says I and the tools no key at all');
  // A server takes the tools away from under what is up.
  ok(s.up === 'garage' && s.strips.lost(s.up) && s.strips.lost('shipedit') && s.strips.at === 'garage' && s.says() === 'B' && s.B() === 'shut', 'the tools gone from under it, the garage stays by itself, and B shuts it');
  s.F8();
  s.tab('weapons');
  ok(!s.strips.lost('weapons'), 'and any other window of theirs does not');
}
{
  const made: { textContent: string }[] = [];
  const g = globalThis as unknown as { document: unknown };
  g.document = { createElement: () => (made.push({ textContent: '' }), made[made.length - 1]) };
  const button = { textContent: '', appendChild: (b: { textContent: string }) => void (button.textContent += b.textContent) };
  closeWords(button as unknown as HTMLElement, 'F8');
  const first = button.textContent;
  closeWords(button as unknown as HTMLElement, '');
  ok(first === 'Close F8' && button.textContent === 'Close', 'the way out reads its key, and only the word where it has none');
  const fixed = ['appearance', 'backpack', 'force', 'housing', 'npc', 'props', 'shipEdit', 'vehicles', 'wardrobe', 'weapons'].filter((f) => !/<button class="close">Close<\/button>/.test(text(`src/ui/${f}Ui.ts`)));
  ok(fixed.length === 0, `no window of a strip writes a letter of its own on it (${fixed.join(', ') || 'ten looked at'})`);
}

// ---------------------------------------------------------------- 4. whoever came with keys of their own
{
  // What each had kept, read under the defaults as they are now: the tools, the garage, Skills, the class switch.
  const before: [string, Record<string, string[]>, string, string][] = [
    ['changed nothing', {}, 'F8 B C -', ''],
    ['the garage on G', { spawner: ['KeyG'] }, 'G B C -', ''],
    ['an emote on B', { emote1: ['KeyB'] }, 'F8 - C -', 'datapad'],
    ['the class switch on K', { switchClass: ['KeyK'] }, 'F8 B C K', ''],
    ['the class switch on C and the comma', { switchClass: ['KeyC', 'Comma'] }, 'F8 B - C+Comma', 'skills'],
    ['the lightsaber on C', { saberToggle: ['KeyC'] }, 'F8 B - -', 'skills'],
    ['the torch on F8', { flashlight: ['F8'] }, '- B C -', 'spawner'],
    ['the pick-up on U', { takeProp: ['KeyU'] }, 'F8 B C -', ''],
    ['the use key on O', { mount: ['KeyO'] }, 'F8 B C -', ''],
  ];
  for (const [who, saved, want, without] of before) {
    const b = keys(saved);
    const got = (['spawner', 'datapad', 'skills', 'switchClass'] as Action[]).map((a) => b[a].map(cap).join('+') || '-').join(' ');
    const kept = Object.entries(saved).every(([a, codes]) => b[a as Action].join() === codes.join());
    const told = keylessWindows(b, (a) => Object.hasOwn(saved, a), [], true);
    ok(got === want && kept && told.told.join() === without && told.lines.length === (without ? 2 : 0), `${who}: ${got} (tools, garage, Skills, class), what they chose kept${without ? `, and told "${told.lines.join(' ')}"` : ', and told nothing'}`);
  }
  const b = keys({ emote1: ['KeyB'], flashlight: ['F8'] });
  const chose = (a: Action) => a === 'emote1' || a === 'flashlight';
  const first = keylessWindows(b, chose, [], true);
  ok(first.lines.join('|') === 'The garage has no key now.|The developer tools have no key now.|Set one under Escape, Controls.', 'two at once are a line each, and where to set one is said after them');
  ok(keylessWindows(b, chose, first.told, true).lines.length === 0, 'and it is said once');
  ok(keylessWindows(keys(), () => false, first.told, true).told.length === 0, 'a window that has its key back is forgotten, to be told of should it lose it again');
  const off = keylessWindows(b, chose, [], false);
  ok(!/developer/.test(off.lines.join()) && off.told.join() === 'datapad' && /developer/.test(keylessWindows(b, chose, off.told, true).lines.join()), 'somebody without the tools is not told of their key until they have them');
  ok(keylessWindows(keys({ skills: [] }), (a) => a === 'skills', [], true).lines.length === 0, 'and nobody is told of a key they took away themselves');
  // A row of the message line cuts off what does not fit in it: every window without a key at once, and all else that is said of the tools.
  const all = keylessWindows(Object.fromEntries(Object.keys(DEFAULT_BINDINGS).map((a) => [a, []])), () => false, [], true).lines;
  const long = [...all, TOOLS_KEPT, NEW_KEPT, TOOLS_WAIT, ...Object.values(TOOLS_SAYS)].filter((l) => l.length > SAID_MOST);
  ok(all.length === 7 && long.length === 0, `nothing said here is longer than a row of the message line, ${SAID_MOST} letters${long.length ? `: "${long.join('", "')}"` : ''}`);
  ok((['skills', 'datapad', 'spawner', 'switchClass'] as Action[]).every((a) => KEY_GROUPS.some((g) => g.actions.includes(a))), 'all four are on the Controls page');
}

// ---------------------------------------------------------------- 5. the first screen's line
{
  const line = firstKeys(keys(), cap, true);
  ok(/<b>WASD<\/b> move/.test(line) && /<b>Shift<\/b> run/.test(line) && /<b>Alt<\/b> walk/.test(line), 'the first screen says what Shift and Alt do now');
  ok(/<b>I<\/b> inventory · <b>C<\/b> skills · <b>B<\/b> garage · <b>M<\/b> map/.test(line) && /<b>F8<\/b> developer tools/.test(line) && !/spawner/.test(line), 'and the windows by their names');
  const moved = firstKeys(keys({ forward: ['ArrowUp'], inventory: ['Tab'], emote1: ['KeyB'] }), cap, false);
  ok(/<b>ArrowUp A S D<\/b> move/.test(moved) && /<b>Tab<\/b> inventory/.test(moved) && !/garage/.test(moved) && !/developer/.test(moved), "by the player's own keys, leaving out what has none and the tools where there are none");
}

// ---------------------------------------------------------------- 6. the game's half, read as text
{
  const main = text('src/main.ts');
  const body = (head: string): string => {
    const at = main.indexOf(head);
    assert.ok(at >= 0, `main.ts has ${head}`);
    return main.slice(at, main.indexOf('\n  }\n', at));
  };
  const block = /if \(!jumpBusy && !this\.editor\?\.on\) \{([\s\S]*?)\n        \}/.exec(main)?.[1] ?? '';
  ok(['skills', 'datapad', 'spawner'].every((a) => block.includes(`input.pressedAction('${a}')`)) && ['skills', 'datapad', 'spawner'].every((a) => main.split(`pressedAction('${a}')`).length === 2), 'C, B and F8 are read in one place, and not while the world editor is on or a jump or a shuttle has the player');
  ok(DEFAULT_BINDINGS.editorScale.join() === DEFAULT_BINDINGS.skills.join() && DEFAULT_BINDINGS.editorBrush.join() === DEFAULT_BINDINGS.datapad.join(), "which is what keeps the editor's C and B the editor's");
  const turn = body('  private turnStrip({ tab, how }: Turn): void {');
  ok(turn.indexOf('this.showTab(tab);') < turn.indexOf('this.dressStrip();') && turn.indexOf('this.closePanels();') < turn.indexOf('this.showTab(tab);'), 'a window comes up with the others away, and is written for its strip in the same step');
  ok(/if \(this\.editor\?\.point\) this\.input\.captured = false;\s*else this\.handBackMouse\(\);\s*return;/.test(turn) && !/freeMouse\(false\)/.test(turn), 'and shut by its key it takes the mouse from nothing else that holds it: a trade, the debug menu, the editor\'s cursor');
  const shows = body('  private showTab(want: OwnTab | ToolTab): void {');
  ok([...INVENTORY_TABS, ...TOOL_TABS].every((t) => t.id === 'weapons' || shows.includes(`want === '${t.id}'`)) && /this\.weaponsUi\.show\(\);/.test(shows), 'every tab of both has its window');
  const windows = body('  private stripWindows()');
  ok([...INVENTORY_TABS, ...TOOL_TABS, { id: 'shipedit' }].every((t) => windows.includes(`['${t.id}', this.`)), 'and every one of them is on the list a strip is looked up in');
  ok(/onBindingsChanged\(\(\) => \{\s*this\.keysMoved = true;\s*this\.drawFirstKeys\(\);\s*this\.dressStrip\(\);\s*\}\);/.test(main), 'a key moved reaches the window up, the first screen and the line for whoever lost one');
  ok(/this\.net\.session\.onClaimed\(\(\) => this\.toolsMoved\(\)\);/.test(main) && /case 'devTools':\s*this\.toolsMoved\(\);/.test(main), "the switch and a server's answer are heard at once");
  const menu = text('src/ui/menu.ts');
  ok(/if \(a === 'spawner' && !this\.toolsHere\(\)\) return '';/.test(menu), "the Controls page has their key, and not without them");
  const button = /this\.menu\.onTools = \(\) => \{([\s\S]*?)\n    \};/.exec(main)?.[1] ?? '';
  ok(/const here = this\.toolsHere\(\);\s*if \(here !== 'yes' \|\| this\.dying \|\| this\.windowsWait\(\)\) \{\s*this\.resume\(\);\s*this\.messages\.system\(here === 'kept' \? TOOLS_KEPT : TOOLS_WAIT\);\s*return;/.test(button), 'their button gives the game back, with a word, to somebody who is down, flown by a jump or a shuttle, or has lost the tools since');
  const moved = body('  private toolsMoved(): void {');
  ok(/if \(this\.strips\.lost\(up\)\) this\.dressStrip\(\);\s*else \{\s*this\.closePanels\(\);\s*this\.handBackMouse\(\);\s*\}\s*if \(here === 'kept'\) this\.messages\.system\(TOOLS_KEPT\);/.test(moved), 'a server that takes them away leaves the garage up, shuts any other of their windows, and says so');
  ok(/ed\?\.toggle\(\);\s*this\.dressStrip\(\);/.test(main) && /this\.strips\.by, this\.input\.bindings, !!this\.editor\?\.on\)/.test(main), 'the world editor coming on or going is heard by the window up');
  ok(/for \(const line of now\.lines\) this\.messages\.system\(line\);/.test(main), 'and whoever lost a key is told every line of it');

  // On a server that keeps them, what it would refuse is refused here first, in words and before anything is in hand.
  ok(/OLD_SERVER_WORDS : this\.toolsHere\(\) === 'kept' \? TOOLS_KEPT : ''\),/.test(main), 'a second of a thing is not given');
  const building = body('  private async startPlacingBuilding(');
  ok(building.indexOf("if (!forGood && !home && this.toolsHere() === 'kept') return NEW_KEPT;") > 0 && building.indexOf('return NEW_KEPT;') < building.indexOf('this.stopPlacing()'), 'a new building is not taken in hand, and one that stands still is');
  const prop = body('  private async startPlacingProp(');
  ok(prop.indexOf("if (!opts.from && (opts.dest ?? this.freshDest()) === 'yours' && this.toolsHere() === 'kept') return NEW_KEPT;") > 0 && prop.indexOf('return NEW_KEPT;') < prop.indexOf('await this.props.model(def)'), 'nor a new prop');
  ok(shows.includes("this.appearanceUi.offerSpecies(this.toolsHere() !== 'kept');"), 'no other species is offered, whose clothes would be new ones');
  ok(body('  private showProps(): void {').includes("this.propsUi.why = this.freshDest() === 'yours' && this.toolsHere() === 'kept' ? NEW_KEPT : '';") && body('  private showHousing(): void {').includes('why: kept ? NEW_KEPT : '), 'and both windows are handed the reason');
}

// ---------------------------------------------------------------- 7. the real menu and the real props window, over a stand-in page
{
  const page = new StandInPage();
  page.install(storage());
  interface MenuLike {
    root: Element0;
    toolsHere: () => boolean;
    onTools: () => void;
    show(p?: string): void;
    drawTools(): void;
  }
  const { Menu } = await loadMenu<MenuLike>(text('src/ui/menu.ts'), 'tools');
  const menu = new Menu(page.body, { bindings: keys(), resetBindings() {}, assignKey() {} }, structuredClone({ ...DEFAULT_SETTINGS }));
  let here = true;
  let pressed = 0;
  menu.toolsHere = () => here;
  menu.onTools = () => void pressed++;
  const shown = () => ['.tools-nav', '.tools-open'].map((sel) => !menu.root.querySelector(sel)!.classList.contains('hidden')).join();
  menu.show();
  const first = shown();
  page.click(menu.root.querySelector('.tools-open')!);
  page.click(menu.root.querySelector('.tools-nav')!);
  here = false;
  menu.drawTools();
  const gone = shown();
  menu.show('gameplay');
  menu.show('main');
  ok(first === 'true,true' && pressed === 2 && gone === 'false,false' && shown() === 'false,false', 'the Escape menu has two buttons for the tools, and both go the moment the tools do, with the page still up');
  here = true;
  menu.drawTools();
  ok(shown() === 'true,true', 'and come back with them');

  const { PropsUi } = await import('../../../src/ui/propsUi.ts');
  const props = new PropsUi(page.body as unknown as HTMLElement);
  const taken: string[] = [];
  props.onPlace = (id) => void taken.push(id);
  const row = { id: 'chair_s01', group: 'chairs', name: 'Chair' };
  const use = (why: string): Element0 => {
    props.why = why;
    props.attach({ loaded: true, note: '', all: [row], groups: () => [{ id: 'chairs', label: 'Chairs' }], iconUrl: () => '', find: () => row } as never);
    props.show();
    const root = props.root as unknown as Element0;
    page.fire(root.querySelector('.bp-cell[data-id="chair_s01"]')!, new StandInEvent('click'));
    return root.querySelector('.bp-examine')!;
  };
  const free = use('').querySelector('button[data-place]')!;
  page.click(free);
  ok(!free.hasAttribute('disabled') && taken.join() === 'chair_s01', 'a prop picked in its window is put in hand by its button');
  const kept = use(NEW_KEPT);
  page.fire((props.root as unknown as Element0).querySelector('.bp-cell[data-id="chair_s01"]')!, new StandInEvent('dblclick'));
  ok(kept.querySelector('button[data-place]')!.hasAttribute('disabled') && kept.textContent.includes(NEW_KEPT) && taken.length === 1, 'and where only the admin may put up something new the button is grey, the reason stands beside it, and a double-click does nothing either');
}

console.log(`\n${checks} checks passed`);
