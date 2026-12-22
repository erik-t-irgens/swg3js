// The movement tools' one line on the screen (`src/player/moveToolsDials.ts`): while the debug menu is shut and any of them
// is on, what is on and the key that ends it, so a picture that stands still, or play that runs slow, says why. Small, at the
// top of the screen in the middle, under the editor's chip, and written only when what it says changes: the game calls `show`
// as a tool is turned on or off and as the menu opens and shuts, never in a frame. A child of `#ui`, so the hide key takes it
// with the rest of the display.
//
// Every colour is one of the palette's eighteen names: `hudPage.test.ts` reads this file's stylesheet string and holds it to
// that rule.

const TOOLS_LINE_CSS = `
#tools-line { position: fixed; top: 36px; left: 50%; transform: translateX(-50%); padding: 2px 9px; font-size: 11px; letter-spacing: 0.04em; color: var(--warn); background: var(--panel); border: 1px solid var(--rule); border-radius: 3px; pointer-events: none; white-space: nowrap; }
#tools-line[hidden] { display: none; }
`;

export class ToolsLine {
  readonly root: HTMLElement;
  private said = '';
  /** How many times the page was written to. */
  writes = 0;

  constructor(parent: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = TOOLS_LINE_CSS;
    document.head.appendChild(style);
    this.root = document.createElement('div');
    this.root.id = 'tools-line';
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  /** What it says ('' to stand aside): the page is written only when that changes. */
  show(text: string): void {
    if (text === this.said) return;
    this.said = text;
    this.writes++;
    this.root.hidden = text === '';
    this.root.textContent = text;
  }
}
