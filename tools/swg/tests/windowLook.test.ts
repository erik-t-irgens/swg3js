// The windows' glass look (`src/ui/windowFrames.ts`, `src/ui/windows.css`): the edge and the light that lies on it, the spring
// that carries the light, the height lines' step and the made-up ground, the emote wheel's ring, how the Escape menu lays out its
// words and its keys, what the message line hands the chat's log, and that the sheet keeps to its own class and the eighteen colours.
//
// No page and no browser. Run: node tools/swg/tests/windowLook.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  // Behind the map, the terminal and the System Map the world stays sharp and is only a little darker.
  const clear = css.match(/html\.rim-up\.rim-clear #game,\s*html\.rim-up\.rim-clear #ui > canvas \{\s*filter: brightness\(([\d.]+)\);\s*\}/);
  const dim = css.match(/html\.rim-up:not\(\.rim-soft\) #game,[^{]*\{\s*filter: brightness\(([\d.]+)\);/);
  ok(!!clear && !!dim && Number(clear[1]) > Number(dim[1]) && Number(clear[1]) < 1, `the world behind the map is sharp and a little darker (${clear?.[1]}), lighter than behind a window of words (${dim?.[1]})`);
  const frames = read('src/ui/windowFrames.ts');
  ok(/const CLEAR = \['worldmap', 'terminal', 'hyperspace'\];/.test(frames) && /'rim-soft', soft && this\.soften\)/.test(frames) && /'rim-clear', clear && !soft\)/.test(frames), 'for those three alone, and not while another window stands beside them');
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

// ---------------------------------------------------------------- what goes in the chat's log
{
  const src = read('src/main.ts');
  ok(/this\.messages\.onSaid = \(kind, text\) => \{\s*if \(kind === 'system' \|\| kind === 'story'\)/.test(src), "the log keeps the game's news and a job's, and never the blows of a fight");
}

ok(/#ui > \.chat-log-box \{ pointer-events: auto; \}/.test(read('src/ui/chatLog.ts')), 'the log asks for the pointer as loudly as the page refuses it, so a press in it is not a press on the world');

console.log(`${checks} checks passed`);
