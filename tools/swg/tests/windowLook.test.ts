// The windows' glass look (`src/ui/windowFrames.ts`, `src/ui/windows.css`): the edge and the light that lies on it, the spring
// that carries the light, the height lines' step and the made-up ground, the emote wheel's ring, how the Escape menu lays out its
// words and its keys, what the message line hands the chat's log, and that the sheet keeps to its own class and the eighteen colours.
//
// No page and no browser. Run: node tools/swg/tests/windowLook.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const read = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const { RIM_TUNE, glide, lightLength, lineStep, madeGround, onRim, rimOf } = await import('../../../src/ui/windowRim.ts');
const { wheelRing } = await import('../../../src/ui/wheelRing.ts');
const { KEY_GROUPS, keyGroups, labelParts, shortHint } = await import('../../../src/ui/menuWords.ts');
const { DEFAULT_BINDINGS, controlsActions } = await import('../../../src/core/input.ts');
const { DEFAULT_SETTINGS, HUD_WINDOWS } = await import('../../../src/core/settings.ts');
const { INTERFACE } = await import('../../../src/ui/hudPage.ts');

// ---------------------------------------------------------------- the edge
for (const h of [200, 340, 740, 1300]) {
  const rim = rimOf(h);
  ok(Math.abs(rim.out(0)) < 1e-6 && Math.abs(rim.out(h)) < 1e-6 && Math.abs(rim.out(h / 2) - rim.sag) < 1e-9, `a window ${h} high: its edge starts and ends at its corners and leans out ${rim.sag.toFixed(1)} px at its middle`);
  // The light is laid along the edge by its lean, so the lean has to be the edge's own, sign and all: it was the wrong way round
  // once, and the light crossed the edge everywhere but the middle.
  let worst = 0;
  for (let y = h * 0.02; y < h * 0.98; y += h / 40) {
    const slope = (rim.out(y + 0.01) - rim.out(y - 0.01)) / 0.02;
    worst = Math.max(worst, Math.abs(slope + Math.tan(rim.lean(y))));
  }
  ok(worst < 1e-5, 'and its lean is its own slope all the way down');
}
ok(rimOf(4000).sag === RIM_TUNE.sagMost, 'a very tall window leans out no further than the most');

// ---------------------------------------------------------------- the light
ok(lightLength(300) === 300 * RIM_TUNE.light && lightLength(2000) === RIM_TUNE.lightMost, 'the light is a share of the window, up to its most');
for (const y of [-50, 0, 90, 700, 900]) {
  const at = onRim(y, 740);
  ok(at - lightLength(740) / 2 >= 0 && at + lightLength(740) / 2 <= 740, `asked for ${y} down a window 740 high, it lies wholly on the edge (${Math.round(at)})`);
}
{
  const g = { at: 90, to: 640, speed: 0 };
  let most = 0;
  let frames = 0;
  while (glide(g, 1 / 60) && frames < 600) {
    most = Math.max(most, g.at);
    frames++;
  }
  ok(g.at === 640 && g.speed === 0, `it comes to rest exactly where it was sent (${frames} frames)`);
  ok(most <= 640.5 && frames < 60, 'without running past, and inside a second');
  const slow = { at: 90, to: 640, speed: 0 };
  for (let i = 0; i < 40; i++) glide(slow, 0.5);
  ok(slow.at === 640, 'and a page that stuttered does not fling it');
}

// ---------------------------------------------------------------- the ground
ok(lineStep(120) === 10 && lineStep(30) === 2 && lineStep(900) === 100 && lineStep(0) > 0, 'height lines are one, two or five of something apart');
ok(madeGround(640, 1480) === madeGround(640, 1480) && Number.isFinite(madeGround(-9000, 12000)), 'the made-up ground is the same each time and has no holes');

// ---------------------------------------------------------------- the wheel
ok((wheelRing(8).match(/class="ring-length"/g) ?? []).length === 8, 'the ring is cut in as many lengths as there are things to choose');
ok(!/NaN|Infinity/.test(wheelRing(8) + wheelRing(1) + wheelRing(3)), 'and every point on it is a number, whatever the count');
{
  // A length of more than half the ring is drawn the long way round, or with one thing to choose it is a sliver at the top.
  const long = (n: number): string[] => [...wheelRing(n).matchAll(/class="ring-(?:wedge|line|inner)"[^>]* d="([^"]+)"/g)].flatMap((m) => [...m[1].matchAll(/A[\d.]+ [\d.]+ 0 (\d) \d/g)].map((a) => a[1]));
  ok(long(1).length === 4 && long(1).every((f) => f === '1') && long(3).every((f) => f === '0'), 'one thing to choose has the whole ring, its wedge as its line');
  const rings = [wheelRing(6), wheelRing(6)].map((svg) => ({ has: /radialGradient id="([^"]+)"/.exec(svg)![1], uses: new Set([...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])) }));
  ok(rings[0].has !== rings[1].has && rings.every((r) => r.uses.size === 1 && r.uses.has(r.has)), 'and two rings on one page each light up by a glow of their own, for a page knows a name once');
}
ok(!/#[0-9a-f]{3,8}"/i.test(wheelRing(8).replace(/url\(#[^)]*\)/g, '')), 'with no colour of its own');

// ---------------------------------------------------------------- the menu's words
{
  const long = 'How fine the picture is, for a weaker machine up to a strong one. It moves thirty rows at once, and each can be moved after.';
  const cut = shortHint(long);
  ok(cut.startsWith('How fine the picture is, for a weaker machine up to a strong one.<span class="more">') && cut.includes('each can be moved after.</span>'), 'a long explanation shows its first sentence and keeps the rest');
  ok(shortHint('Push forward to look down.') === 'Push forward to look down.', 'a short one is left whole');
  ok(shortHint('Press <b>K</b> for the wheel of emotes. Then move the mouse over to a slot and let go.').startsWith('Press <b>'), 'and one whose first sentence carries markup is never cut through a tag');
  const two = labelParts('Jump (hold: Force jump; on a wall: climb up)');
  ok(two.name === 'Jump' && two.more === 'hold: Force jump; on a wall: climb up', "a control's name stands apart from what its brackets say");
  ok(labelParts('Walk').more === '', 'and one with none has nothing under it');
}
for (const dev of [true, false]) {
  const offered = controlsActions(dev);
  const shown = keyGroups(offered).flatMap((g) => g.actions);
  ok(shown.length === offered.length && new Set(shown).size === shown.length, `every action offered is on the Controls page once (${dev ? 'with' : 'without'} the developer's)`);
}
{
  const named = KEY_GROUPS.flatMap((g) => g.actions);
  ok(named.every((a) => a in DEFAULT_BINDINGS) && new Set(named).size === named.length, 'the groups name only actions there are, and none twice');
}

// ---------------------------------------------------------------- the settings and their page
{
  const knobs = INTERFACE.flatMap((g) => g.knobs);
  const look = knobs.find((k) => k.key === 'hudWindows');
  ok(JSON.stringify(look?.choices?.map((c) => c.value)) === JSON.stringify([...HUD_WINDOWS]), 'the page offers exactly the looks the game takes');
  ok(DEFAULT_SETTINGS.hudWindows === 'glass' && DEFAULT_SETTINGS.hudWindowBlur === true && knobs.some((k) => k.key === 'hudWindowBlur'), 'glass to begin with, the world soft behind it, and both can be switched');
}

// ---------------------------------------------------------------- the sheet
{
  const css = read('src/ui/windows.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [file, id] of [['src/ui/mapUi.ts', 'worldmap'], ['src/ui/terminalUi.ts', 'terminal'], ['src/ui/hyperspaceUi.ts', 'hyperspace']]) ok(read(file).includes(`this.root.id = '${id}'`), `${id} is that window's own name`);
  // Selectors at the top level: each is under the one class, or is one of the two canvases that only exist while it is on.
  const tops: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      if (depth === 0) tops.push(css.slice(from, i).trim());
      depth++;
    } else if (css[i] === '}') {
      depth--;
      if (depth === 0) from = i + 1;
    }
  }
  ok(depth === 0, 'the sheet is whole');
  const apart = (list: string): string[] => {
    const out = [''];
    let inside = 0;
    for (const c of list) {
      if (c === '(') inside++;
      if (c === ')') inside--;
      if (c === ',' && !inside) out.push('');
      else out[out.length - 1] += c;
    }
    return out.map((s) => s.trim());
  };
  const strays = tops.filter((t) => !t.startsWith('@') && !apart(t).every((s) => /^(html\.rim|\.rim-(glass|light))/.test(s)));
  ok(strays.length === 0, `every rule is under html.rim, so with the look off nothing of it is left${strays.length ? `: ${strays[0]}` : ''}`);
  // Colours: names and mixes of names. Black is allowed in a mask alone, where it is how much shows and not a colour.
  const typed = [...css.matchAll(/([a-z-]+):([^;{}]*)(#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\()/gi)].filter((m) => !/^(-webkit-)?mask/.test(m[1]));
  ok(typed.length === 0, `no colour is typed in${typed.length ? `: ${typed[0][0].trim().slice(0, 80)}` : ''}`);
  const own = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const base = `${read('src/style.css')}\n${read('src/ui/hud.css')}\n${read('src/main.ts')}\n${read('src/ui/emoteWheel.ts')}`;
  const unknown = [...new Set([...css.matchAll(/var\((--[\w-]+)(?!\s*,)\)/g)].map((m) => m[1]))].filter((v) => !own.has(v) && !base.includes(v));
  ok(unknown.length === 0, `and every name it uses is one there is${unknown.length ? `: ${unknown.join(', ')}` : ''}`);
}

// ---------------------------------------------------------------- what the sheets say of one thing and another
/** A sheet as a flat list: each rule's whole selector, its nesting undone, what it says, and the screens it is for. */
interface Rule {
  for: string;
  on: string;
  says: Record<string, string>;
}
function rulesOf(text: string): Rule[] {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Rule[] = [];
  const walk = (from: number, on: string, screens: string): number => {
    const rule: Rule = { for: screens, on, says: {} };
    if (on) out.push(rule);
    let at = from;
    for (let i = from; i < css.length; i++) {
      if (css[i] === ';' || css[i] === '}') {
        const [, name, value] = /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(css.slice(at, i)) ?? [];
        if (name) rule.says[name] = value.replace(/\s+/g, ' ');
        at = i + 1;
        if (css[i] === '}') return i;
      } else if (css[i] === '{') {
        const head = css.slice(at, i).trim().replace(/\s+/g, ' ');
        if (/^@keyframes|^@font-face/.test(head)) {
          for (let deep = 1; deep > 0; ) deep += css[++i] === '{' ? 1 : css[i] === '}' ? -1 : 0;
        } else if (head.startsWith('@')) i = walk(i + 1, on, `${screens} ${head}`.trim());
        else i = walk(i + 1, head.includes('&') ? head.replaceAll('&', on) : `${on} ${head}`.trim(), screens);
        at = i + 1;
      }
    }
    return css.length;
  };
  walk(0, '', '');
  return out;
}
const glassRules = rulesOf(read('src/ui/windows.css'));
const plainRules = rulesOf(`${read('src/style.css')}\n${read('src/ui/hud.css')}`);
/** The rules whose selector has all of these in it. */
const on = (rules: readonly Rule[], ...parts: string[]): Rule[] => rules.filter((r) => parts.every((p) => r.on.includes(p)));
/** How much of a colour a mix holds, in percent. */
const share = (value: string | undefined): number => Number(/var\(--void\) ([\d.]+)%/.exec(value ?? '')?.[1] ?? 0);
{
  const bar = on(glassRules, '#place-bar::before')[0]?.says ?? {};
  const reach = (bar.inset ?? '').split(' ').map(parseFloat);
  ok(bar.content === '""' && share(bar.background) >= 65 && reach[0] < -10 && reach[2] < -20, `behind the whole bar of places and the hint under it is one even dark (${share(bar.background)} %), since the first place offered is sand at midday`);
  const box = on(glassRules, '.chat-log-box::before')[0]?.says ?? {};
  const wheel = glassRules.filter((r) => /--under-words/.test(r.says.background ?? '') && !/chat-log|hud-msg/.test(r.on));
  ok(/var\(--under-words\)/.test(box.background ?? '') && wheel.length === 2, "the dark under the chat's log and the emote wheel's words is the player's own number");
  const hint = on(plainRules, '#place-hint').find((r) => r.says.color)?.says;
  ok(hint?.color === 'var(--ink)' && /var\(--void\)/.test(hint['text-shadow']), 'and in the plain look the hint is in the brightest ink with an edge round it');
}
{
  // What is put away behind a window, against the roots the display really hangs in the page.
  const away = (cls: string): string => glassRules.filter((r) => r.says.visibility === 'hidden').flatMap((r) => r.on.split(/, (?=html)/)).find((s) => s.startsWith(`html.${cls} #ui >`)) ?? '';
  const names = readdirSync(new URL('../../../src/ui/', import.meta.url)).filter((f) => f.endsWith('.ts')).flatMap((f) => [...read(`src/ui/${f}`).matchAll(/this\.root\.className = '(hud-[^' ]+)/g)].map((m) => m[1]));
  ok(['hud-msgs', 'hud-tracker', 'hud-roster'].every((n) => names.includes(n)) && names.every((n) => n.startsWith('hud-')) && ['canvas', '#hud', '#ship-hud', '[class^="hud-"]'].every((s) => away('rim-alone').includes(s)), `behind a window all of the display goes: what it draws, and its words (${names.join(', ')})`);
  ok(!/canvas/.test(away('rim-beside')) && /\[class\^="hud-"\]:not\(\.hud-msgs\)/.test(away('rim-beside')) && names.includes('hud-msgs') && on(glassRules, 'html.rim-beside', '.hurt')[0]?.says.visibility === 'visible', 'behind a trade only its words, and not the news: the other player speaks there, and a blow still shows');
  const over = on(glassRules, 'html.rim.rim-beside', '.hud-msgs')[0]?.says ?? {};
  const top = Number(/top: calc\((\d+)px/.exec(read('src/ui/tradeUi.ts').slice(read('src/ui/tradeUi.ts').indexOf('.trade-panel {')))?.[1]);
  const reach = [over.top, over.height].map((v) => parseFloat(v?.replace('calc(', '') ?? ''));
  ok(top === 90 && reach[0] + reach[1] < top && over.bottom === 'auto' && over['justify-content'] === 'flex-end', `and the news stands in the ${top} pixels that window leaves free over it, the newest line whole`);
  ok(/--under-words/.test(on(glassRules, 'html.rim.rim-beside', '> .hud-msg')[1]?.says.background ?? ''), 'on the same dark as the chat, since the sky is behind it there');
  ok(on(plainRules, ':has(> #menu:not(.hidden))', '#death')[0]?.says.visibility === 'hidden', 'and the card for falling goes while the Escape menu stands over it, in either look');
}
{
  const label = (prop: string, ...parts: string[]): string => on(glassRules, ...parts).filter((r) => r.says[prop]).at(-1)?.says[prop] ?? '';
  ok(parseFloat(label('width', '#shipedit', '.slot-count')) >= 80 && label('white-space', '#shipedit .wardrobe-slot:not(.colour) .slot-count') === 'nowrap', "fitting a ship, what a socket's row says after its name stays on one line");
  const name = on(glassRules, '#shipedit .wardrobe-slot:not(.colour) select')[0].says;
  ok(parseFloat(name['min-width']) >= 110 && name.flex === `1 1 ${name['min-width']}` && label('white-space', '#shipedit .slot-stats') === '', 'and in a narrow window the name gives way down to a width one can read, and then the numbers go on into a second row');
  const three = glassRules.filter((r) => / #start \.cs-main$/.test(r.on) && (r.says['grid-template-columns'] ?? '').split(/ (?=minmax)/).length === 3);
  ok(three.length === 2 && three.every((r) => parseFloat(/min-width: ([\d.]+)px/.exec(r.for)?.[1] ?? '0') >= 840), 'the character screen has its three columns from 840 pixels, and under that none of them');
  const narrow = glassRules.filter((r) => r.on.includes('#creator-bar') && /max-width: 1100px/.test(r.for));
  ok(['label', '.name', '.planet'].every((s) => parseFloat(narrow.find((r) => r.on.endsWith(` ${s}`))?.says['min-width'] ?? '999') <= 90), 'making a character in a narrow window, the name and the world give way before the button that makes it runs out of the window');
  const who = on(glassRules, '#start .cs-name')[0].says;
  ok(who['white-space'] === 'normal' && who['overflow-wrap'] === 'anywhere', "a long name goes on into a second line of its card, and never out of it");
  ok(on(glassRules, '.plain-letters [data-echo]::after')[0]?.says.display === 'none', "with the display's letters plain the windows' headings have no second line in Aurebesh");
  const find = on(plainRules, '.key-find')[0]?.says ?? {};
  ok(/--void/.test(find.background ?? '') && find.color === 'var(--text)', 'in the plain look the box that finds a key is dark, as the one on the Graphics page is');
  const tabbed = ['backpack', 'housing', 'props', 'appearance', 'force', 'wardrobe', 'weapons'];
  ok(tabbed.every((id) => plainRules.some((r) => r.on.includes(`#${id}`) && / \.wardrobe-header(?:,|$)/.test(r.on) && r.says['flex-wrap'] === 'wrap')), "and under each of the inventory's seven tabs what the head has no room for goes on into a second line, or the way out hangs outside the window");
  const lost = glassRules.filter((r) => r.on.includes('.lost-box') && /var\(--word\)/.test(r.says.font ?? ''));
  ok(lost.length === 1 && lost[0].says.background === 'none !important', 'the word that the graphics have gone has the glass of a small card');
}

// ---------------------------------------------------------------- an empty hand
{
  const src = read('src/ui/backpackUi.ts');
  const from = src.indexOf("private handHtml(hand: 'right' | 'left'");
  const hand = new Function('escapeHtml', `return function (hand, c) {${src.slice(src.indexOf('{', from) + 1, src.indexOf('\n  }', from))}}`)((s: string) => s) as (this: unknown, hand: string, c: null) => string;
  const words = (standIn: object): string => hand.call({ model: { standIn } }, 'right', null).replace(/<br>/g, ' ').replace(/<[^>]+>/g, '');
  ok(words({ right: 'the plain saber' }) === 'Rright hand using the plain saber' && words({ right: null }) === 'Rright hand empty', "an empty hand says what it fights with meanwhile, or that it is empty, and never the one over the other");
}

// ---------------------------------------------------------------- the news at the controls
{
  // The sheet's own sums, for a window and a size of the display: where the lines begin and how wide they may be.
  const say = (look: string): Record<string, string> => Object.assign({}, ...plainRules.filter((r) => r.on === '#ui.holo.holo-aboard' || r.on === `#ui.holo.holo-aboard.holo-${look}` || r.on === '#ui.holo.holo-aboard .hud-msgs').map((r) => r.says));
  const sum = (value: string, vars: Record<string, string>, W: number, u: number): number => {
    let js = value;
    for (let i = 0; i < 6; i++) js = js.replace(/var\((--[\w-]+)(?:, ?[^()]*)?\)/g, (_m, name: string) => (name === '--holo-u' ? `${u}px` : name === '--holo-above' ? '26' : `(${vars[name]})`));
    js = js.replace(/([\d.]+)vw/g, (_m, n: string) => String((Number(n) * W) / 100)).replace(/([\d.]+)px/g, '$1').replace(/\bcalc\(/g, '(').replace(/\b(min|max)\(/g, 'Math.$1(').replace(/\bclamp\(/g, 'between(');
    return new Function('between', `return ${js};`)((a: number, b: number, c: number) => Math.max(a, Math.min(b, c))) as number;
  };
  const { PLANS } = await import('../../../src/ui/holo/holoPlate.ts');
  // Your craft as the display draws it: how far left of the middle, and how large.
  const holo = read('src/ui/holo/holoHud.ts');
  const unit = /const u = (Math\.max\([^\n]*\)) \* this\.scale;/.exec(holo)!;
  const holoUnit = new Function('w', 'h', `return ${unit[1].replace(/this\.([wh])\b/g, '$1')};`) as (w: number, h: number) => number;
  const aside = /const x = w \/ 2 - \(PLANS\[this\.look\]\.craft\.r \* ([\d.]+) \+ (\d+)\) \* u;/.exec(holo)!;
  const craft = /const wide = (\d+) \* u;[^}]*?c\.at\(x - wide \/ 2, [^\n]*\n\s*if \(this\.lit & 1\) pr\.put\(c, 0\);/.exec(holo)!;
  ok(!!aside && !!craft, 'where your craft stands is read out of the display');
  const wrong: string[] = [];
  let corner = 0;
  let above = 0;
  for (const look of ['round', 'oval', 'compass'] as const) for (const [W, H] of [[1000, 600], [1280, 720], [1600, 1000], [1920, 1080], [3840, 1600]]) for (const scale of [0.75, 1, 1.25, 1.5]) {
    const u = holoUnit(W, H) * scale;
    const vars = say(look);
    const wide = sum(vars['max-width'], vars, W, u);
    const foot = sum(vars.bottom, vars, W, u);
    const side = W / 2 - (PLANS[look].craft.r * Number(aside[1]) + Number(aside[2]) + Number(craft[1]) / 2) * u;
    const clear = 26 * u + wide <= side;
    if (foot < 30 * u) corner++;
    else above++;
    // In the corner it ends before the craft; else it begins over the craft, its words and the line of keys.
    if (!(clear || foot >= 150 * u) || wide < 185 * u || 26 * u + wide > W * 0.48) wrong.push(`${look} ${W}x${H} at ${scale}: ${Math.round(wide)} wide, ${Math.round(foot)} up, the craft from ${Math.round(side)}`);
  }
  ok(wrong.length === 0 && corner > 30 && above > 3, `at the controls no line of news runs over your craft or the map, in any look, window or size (${corner} in the corner, ${above} above)${wrong.length ? `: ${wrong[0]}` : ''}`);
}

ok(/\n\.chat-log-box \{ pointer-events: auto; \}/.test(read('src/ui/chatLog.ts')) && /this\.root\.insertBefore\(deps\.log\.root, this\.bar\)/.test(read('src/ui/chatUi.ts')), "the log asks for the pointer, in the chat line's root and no child of the page's own layer, which refuses it louder than a class can ask");

console.log(`${checks} checks passed`);
