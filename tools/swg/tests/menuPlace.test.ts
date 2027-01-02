// The Escape menu keeps its place (`showPage`, `src/ui/menu.ts`): a page that is written again, which a switch other rows wait on,
// a key moved and a reset do, stands where it was scrolled to with the explanations opened in it open and the keys looked for still
// found; another page begins at its top. And every explanation and every key's name there is, through what lays them out
// (`src/ui/menuWords.ts`): none is cut inside a bracket, and none loses a word.
//
// On the tests' stand-in page, no browser. Run: node tools/swg/tests/menuPlace.test.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './oldModules.ts';
import { StandInPage, storage, type Element0 } from './standInPage.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const page = new StandInPage();
page.install(storage());
// The menu tells its find box that something was written in it with the browser's own event.
(globalThis as unknown as Record<string, unknown>).Event = (await import('./standInPage.ts')).StandInEvent;

interface Row {
  key: string;
  label: string;
  hint: string;
  kind: string;
}
interface Menu0 {
  readonly root: Element0;
  readonly showsDisplay: boolean;
  show(page?: string): void;
  hide(): void;
}
interface MenuFile {
  Menu: new (parent: unknown, input: unknown, settings: unknown) => Menu0;
  GRAPHICS: { knobs: Row[] }[];
  SOUND: { knobs: Row[] }[];
  CONTROLS: Row[];
  ACTION_LABELS: Record<string, string>;
}
/** `menu.ts` as node can load it: the one read of the builder's stood in, its tables handed out, its imports pointed at today's files. */
async function loadMenu(): Promise<MenuFile> {
  const from = join(REPO, 'src', 'ui');
  const text = readFileSync(join(from, 'menu.ts'), 'utf8')
    .replace(/import\.meta\.env\b/g, '({ DEV: true, BASE_URL: "/" })')
    .replace(/from '(\.\.?\/[^']+)'/g, (_m, p: string) => `from '${pathToFileURL(resolve(from, p)).href}'`);
  const dir = mkdtempSync(join(tmpdir(), 'ui-menu-'));
  try {
    const file = join(dir, 'menu.ts');
    writeFileSync(file, `${text}\nexport { GRAPHICS, SOUND, CONTROLS, ACTION_LABELS };\n`);
    return (await import(pathToFileURL(file).href)) as MenuFile;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const file = await loadMenu();
const { DEFAULT_SETTINGS } = await import('../../../src/core/settings.ts');
const { DEFAULT_BINDINGS } = await import('../../../src/core/input.ts');
const { INTERFACE } = await import('../../../src/ui/hudPage.ts');
const { GAMEPLAY } = await import('../../../src/ui/gameplayPage.ts');
const { labelParts, shortHint } = await import('../../../src/ui/menuWords.ts');

// ---------------------------------------------------------------- the words
{
  const rows = [...file.CONTROLS, ...[...file.GRAPHICS, ...file.SOUND, ...INTERFACE, ...GAMEPLAY].flatMap((g) => g.knobs as readonly Row[])];
  const even = (s: string): boolean => [...s].reduce((n, c) => n + (c === '(' ? 1 : c === ')' ? -1 : 0), 0) === 0;
  const plain = (s: string): string => s.replace(/<button[^]*$/, '').replace(/<[^>]*>/g, '').replace(/[.;:]/g, '').replace(/\s+/g, ' ').trim();
  const torn: string[] = [];
  const lost: string[] = [];
  let cut = 0;
  for (const r of rows) {
    const s = shortHint(r.hint);
    if (s === r.hint) continue;
    cut++;
    if (!even(s.slice(0, s.indexOf('<span class="more">')))) torn.push(r.label);
    if (plain(s) !== plain(r.hint)) lost.push(r.label);
  }
  ok(rows.length > 200 && cut > 100, `every explanation in the menu read (${rows.length}, ${cut} of them folded after the first sentence)`);
  ok(torn.length === 0, `none is cut inside a bracket${torn.length ? `: ${torn.join(', ')}` : ''}`);
  ok(lost.length === 0, `and none loses a word of it${lost.length ? `: ${lost.join(', ')}` : ''}`);
  ok(shortHint('The fog near the ground (thin by day; thick by night) that lies in hollows. It is drawn by the air.').startsWith('The fog near the ground (thin by day; thick by night) that lies in hollows.<span'), 'a stop inside brackets is passed over for the one after them');
}
{
  const names = Object.entries(file.ACTION_LABELS);
  const torn = names.filter(([, label]) => {
    const { name, more } = labelParts(label);
    return /[()]/.test(name) !== (more === '' && /[()]/.test(label)) || (more.match(/\(/g) ?? []).length !== (more.match(/\)/g) ?? []).length;
  });
  ok(names.length > 60 && torn.length === 0, `every key's name read (${names.length}), and none taken apart in the middle of its brackets${torn.length ? `: ${torn.map(([a]) => a).join(', ')}` : ''}`);
  const roll = labelParts('Roll left (adrift in space); lean left (racing a pod)');
  ok(roll.more === '' && roll.name.endsWith('(racing a pod)'), 'one that says two things, each with its brackets, is left as it is written');
}

// ---------------------------------------------------------------- the place
{
  const parent = page.createElement('div');
  page.body.append(parent);
  const bindings = structuredClone(DEFAULT_BINDINGS) as Record<string, string[]>;
  const input = { bindings, resetBindings() {}, assignKey: (a: string, codes: string[]) => void (bindings[a] = codes) };
  const menu = new file.Menu(parent, input, structuredClone({ ...DEFAULT_SETTINGS }));
  const body = menu.root.querySelector('.menu-body')!;
  const nav = (p: string): void => page.click(menu.root.querySelector(`.menu-nav button[data-page="${p}"]`)!);
  const opened = (): string[] => body.querySelectorAll('.more.open').map((m) => m.textContent);

  menu.show();
  nav('interface');
  ok(menu.root.classList.contains('clear') && menu.root.classList.contains('shows-display'), 'the Interface page asks for the world and the display to be left as they are behind it');
  ok(menu.showsDisplay, 'and for the display to be drawn');
  menu.hide();
  ok(!menu.showsDisplay, 'while it is up, and not after');
  menu.show('interface');
  const more = body.querySelectorAll('.more-btn').slice(2, 4);
  for (const m of more) page.click(m);
  const were = opened();
  ok(were.length === 2 && more.every((m) => m.textContent === 'Less'), 'two explanations opened');
  // A switch that greys others has the page written again.
  const toggle = [...INTERFACE.flatMap((g) => g.knobs)].find((k) => k.kind === 'toggle' && INTERFACE.some((g) => g.knobs.some((o) => o.requires?.includes(k.key))));
  const press = (): void => {
    if (toggle) page.enter(body.querySelector(`input[data-key="${toggle.key}"]`)!, String(!body.querySelector(`input[data-key="${toggle.key}"]`)!.checked), ['change']);
    else nav('interface');
  };
  body.scrollTop = 40;
  const stood = body.scrollTop;
  press();
  ok(opened().join('|') === were.join('|') && body.querySelectorAll('.more.open').every((m) => m.nextElementSibling!.textContent === 'Less'), 'the page written again, the two stand open still');
  ok(body.scrollTop === stood, 'and it stands where it was scrolled to');

  nav('controls');
  ok(!menu.root.classList.contains('clear') && !menu.root.classList.contains('shows-display') && !menu.showsDisplay, 'the next page has the world soft again');
  ok(body.scrollTop === 0, 'and begins at its top');
  const find = (): Element0 => body.querySelector('.key-find')!;
  const rows = (): string[] => body.querySelectorAll('.key-row').filter((r) => !r.hidden).map((r) => r.querySelector('.key-label')!.textContent);
  const all = rows().length;
  page.enter(find(), 'grapple', ['input']);
  const found = rows();
  ok(found.length > 2 && found.length < all, `a find shows the keys it finds (${found.length} of ${all})`);
  page.click(body.querySelectorAll('.key-row').find((r) => !r.hidden)!.querySelector('button.key')!);
  page.key('KeyP');
  ok(find().value === 'grapple' && rows().join('|') === found.join('|'), 'a key moved among them leaves the find and what it found');
  nav('sound');
  nav('controls');
  ok(find().value === '' && rows().length === all, 'and leaving the page puts it down');
  nav('graphics');
  ok(menu.root.classList.contains('clear') && !menu.root.classList.contains('shows-display'), 'the Graphics page asks for the world, and not for the display');
  body.scrollTop = 40;
  menu.hide();
  menu.show('graphics');
  ok(body.scrollTop === 0, 'and the menu opened again begins at the top of its page');
}

console.log(`${checks} checks passed`);
