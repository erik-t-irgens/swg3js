// The tab strips of the windows that share a frame: the player's own menu on I, and the developer's tools on F8. Housing, Props and
// Appearance hang on both, so a window's strip is written as it is opened (`hangStrip`), with its own tab lit, and a click on
// another tab goes to the game, which swaps the windows.

export interface TabDef {
  id: string;
  label: string;
}

/** Which strip a window hangs on: the player's own, the developer's tools, or none (the garage by itself on B). */
export type StripName = 'own' | 'tools' | 'garage';

/** The tabs of the player's own menu, and of the developer's tools. */
export type OwnTab = 'backpack' | 'housing' | 'props' | 'appearance' | 'force';
export type ToolTab = 'garage' | 'npcs' | 'wardrobe' | 'weapons' | 'props' | 'housing' | 'appearance';

/** The player's own menu: the backpack first. Nothing on it gives anything away but the deeds and the props, until what a character owns has a window of its own. */
export const INVENTORY_TABS: (TabDef & { id: OwnTab })[] = [
  { id: 'backpack', label: 'Backpack' },
  { id: 'housing', label: 'Housing' },
  { id: 'props', label: 'Props' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'force', label: 'Skills' },
];

/** The developer's tools: everything there is, free to take. */
export const TOOL_TABS: (TabDef & { id: ToolTab })[] = [
  { id: 'garage', label: 'Vehicles' },
  { id: 'npcs', label: 'People' },
  { id: 'wardrobe', label: 'Clothes' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'props', label: 'Props' },
  { id: 'housing', label: 'Buildings' },
  { id: 'appearance', label: 'Appearance' },
];

/** What a click on the tools' one button hands the game, where a tab hands its own id: the class swapped, and no window opened. */
export const SWAP_CLASS = 'swap-class';

/** That button's words: which the hands have now, so a click is seen to have done something where a window lies over the slots. */
export function swapWords(root: HTMLElement, saber: boolean): void {
  const b = root.querySelector<HTMLElement>('.swap');
  if (b) b.textContent = saber ? 'Class: saber' : 'Class: guns';
}

const tabs = (list: readonly TabDef[], current: string): string => list.map((t) => `<button class="tab${t.id === current ? ' on' : ''}" data-tab="${t.id}">${t.label}</button>`).join('');

/** The strip's markup, with `current` lit. */
export function tabStrip(list: readonly TabDef[], current: string): string {
  return `<div class="tabs">${tabs(list, current)}</div>`;
}

/** Listen to the strip inside `root`, whatever is written in it later: a click on anything but the tab `current` calls `onPick`. */
export function wireTabs(root: HTMLElement, current: string, onPick: (id: string) => void): void {
  root.querySelector<HTMLElement>('.tabs')?.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab;
    if (id && id !== current) onPick(id);
  });
}

/**
 * Hang a window on a strip: its tabs written with `current` lit, the tools' with the class button after them (`swapWords`). The window's
 * root carries the strip's name for the stylesheet, and nothing is written when it hangs there already.
 */
export function hangStrip(root: HTMLElement, strip: StripName, current: string): void {
  const at = root.querySelector<HTMLElement>('.tabs');
  if (!at || root.dataset.strip === strip) return;
  root.dataset.strip = strip;
  if (strip === 'own') at.innerHTML = tabs(INVENTORY_TABS, current);
  else if (strip === 'garage') at.innerHTML = '<h2>Garage</h2>';
  else at.innerHTML = `${tabs(TOOL_TABS, current)}<button class="swap" data-tab="${SWAP_CLASS}" title="Click to swap: the lightsaber and the Force, or guns and gadgets"></button>`;
}
