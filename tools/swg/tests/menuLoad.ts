// The Escape menu's own file as a module node can load, for the suites that build the real menu over a stand-in page
// (`standInPage.ts`): its words for the builder replaced, its constructor's shorthand written out, and its relative imports
// pointed at today's files, whichever text of it is handed in.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'src', 'ui');

export async function loadMenu<M>(text: string, tag: string): Promise<{ Menu: new (parent: unknown, input: unknown, settings: unknown) => M }> {
  const out = text
    .replace(/import\.meta\.env\b/g, '({ DEV: true, BASE_URL: "/" })')
    .replace('constructor(parent: HTMLElement, private readonly input: Input, private readonly settings: Settings) {', 'constructor(parent: HTMLElement, input: Input, settings: Settings) {\n    this.input = input;\n    this.settings = settings;')
    .replace(/from '(\.\.?\/[^']+)'/g, (_m, p: string) => `from '${pathToFileURL(resolve(UI, /\.[a-z]+$/.test(p) ? p : `${p}.ts`)).href}'`);
  const dir = mkdtempSync(join(tmpdir(), 'ui-menu-'));
  try {
    const file = join(dir, `menu-${tag}.ts`);
    writeFileSync(file, out);
    return (await import(pathToFileURL(file).href)) as never;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
