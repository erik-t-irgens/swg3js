// Everything said and everything that has happened, for the chat line to open above itself: the last few hundred lines, to
// scroll back through with the wheel, whole or only what people said.
//
// The message line (`messages.ts`) tells you a thing once and lets it go; this keeps it. Blows given and taken are left out,
// since a fight would push everything else off the end of it.
//
// It is DOM, made once. While it is shut it holds its lines as plain data and writes nothing; it is filled as it opens, and a
// line that comes while it is up is added to the foot. Words from another player are data: `textContent`, and never HTML.

export type LogKind = 'news' | 'say' | 'group';
type Showing = 'all' | 'talk' | 'group';

export const LOG_TUNE = {
  /** Lines kept. */
  kept: 300,
  /** How far Page Up and Page Down go, as a share of what is showing. */
  page: 0.8,
};

interface Kept {
  kind: LogKind;
  who: string;
  text: string;
  mine: boolean;
  at: string;
}

const CSS = `
.chat-log-box {
  position: absolute;
  left: var(--chat-left, calc(14px * var(--hud-scale, 1)));
  width: min(calc(430px * var(--hud-scale, 1)), 44vw);
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  box-sizing: border-box;
  background: color-mix(in srgb, var(--void) 72%, transparent);
  border: 1px solid var(--rule);
  border-radius: 4px;
  font: 500 calc(13px * var(--hud-scale, 1))/1.42 system-ui, sans-serif;
  color: var(--ink);
  z-index: 6;
}
/* The page gives no child of #ui the pointer unless it asks in as strong a voice. */
#ui > .chat-log-box { pointer-events: auto; }
.chat-log-box[hidden] { display: none; }
.chat-log-show { display: flex; gap: 14px; }
.chat-log-show > button { padding: 0 0 2px; border: 0; background: none; font: inherit; font-size: 0.94em; color: var(--muted); cursor: pointer; }
.chat-log-show > button:hover, .chat-log-show > button[aria-pressed="true"] { color: var(--ink); }
.chat-log-show > button[aria-pressed="true"] { box-shadow: 0 1px 0 var(--accent); }
.chat-log { height: min(calc(250px * var(--hud-scale, 1)), 32vh); overflow-y: auto; overscroll-behavior: contain; }
.chat-log > ul { min-height: 100%; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; justify-content: flex-end; gap: 4px; box-sizing: border-box; }
.chat-log li { position: relative; padding-right: 44px; overflow-wrap: anywhere; }
.chat-log li > b { margin-right: 6px; font-weight: 500; color: var(--accent); }
.chat-log li.group > b { color: var(--good); }
.chat-log li.mine > b { color: var(--muted); }
.chat-log li.news { font-size: 0.94em; color: var(--muted); }
.chat-log li > time { position: absolute; right: 0; top: 0; font-size: 0.86em; color: var(--muted); opacity: 0; }
.chat-log li:hover > time { opacity: 1; }
.chat-rim { display: none; }
#ui.chatting .hud-msgs { visibility: hidden; }
`;

export class ChatLog {
  readonly root: HTMLElement;
  /** Pressed anywhere in it: the chat line takes the keyboard back. */
  onPressed: () => void = () => {};
  private readonly parent: HTMLElement;
  private readonly kept: Kept[] = [];
  private showing: Showing = 'all';
  private readonly scroller: HTMLElement;
  private readonly list: HTMLElement;
  private readonly mark: HTMLElement;

  constructor(parent: HTMLElement) {
    if (!document.getElementById('chat-log-style')) {
      const style = document.createElement('style');
      style.id = 'chat-log-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    this.parent = parent;
    this.root = document.createElement('div');
    this.root.className = 'chat-log-box';
    this.root.hidden = true;
    this.root.innerHTML =
      '<div class="chat-log-show"><button type="button" data-show="all" aria-pressed="true">All</button><button type="button" data-show="talk" aria-pressed="false">Talk</button>' +
      '<button type="button" data-show="group" aria-pressed="false">Group</button></div><div class="chat-rim"><i></i><u></u></div><div class="chat-log" role="log"><ul></ul></div>';
    parent.appendChild(this.root);
    this.scroller = this.root.querySelector<HTMLElement>('.chat-log')!;
    this.list = this.root.querySelector<HTMLElement>('.chat-log > ul')!;
    this.mark = this.root.querySelector<HTMLElement>('.chat-rim > u')!;
    this.scroller.addEventListener('scroll', () => this.place());
    // The field keeps the keyboard whatever is pressed here, which is what keeps the line open.
    this.root.addEventListener('mousedown', (e) => e.preventDefault());
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-show]');
      if (b) this.show(b.dataset.show as Showing);
      this.onPressed();
    });
  }

  /** Something the game told you. */
  news(text: string): void {
    this.add({ kind: 'news', who: '', text, mine: false, at: '' });
  }

  /** Something somebody said, you among them. */
  said(who: string, text: string, scope: 'say' | 'group', mine: boolean): void {
    this.add({ kind: scope, who, text, mine, at: '' });
  }

  /** Up, its foot resting on the line's head. */
  up(foot: string): void {
    this.root.style.bottom = `calc(${foot} + 32px * var(--hud-scale, 1))`;
    this.root.hidden = false;
    this.parent.classList.add('chatting');
    this.fill();
  }

  down(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.parent.classList.remove('chatting');
    this.list.replaceChildren();
  }

  /** A page up or down, for the keys. */
  page(way: number): void {
    this.scroller.scrollTop += way * this.scroller.clientHeight * LOG_TUNE.page;
  }

  /** What it holds, for the console. */
  debug(): { kept: number; showing: string; open: boolean } {
    return { kept: this.kept.length, showing: this.showing, open: !this.root.hidden };
  }

  private add(line: Kept): void {
    const now = new Date();
    line.at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    this.kept.push(line);
    if (this.kept.length > LOG_TUNE.kept) this.kept.shift();
    if (this.root.hidden || !this.wanted(line)) return;
    // It follows what is said while you are at the foot of it, and stays where you are while you are reading back.
    const atFoot = this.scroller.scrollHeight - this.scroller.scrollTop - this.scroller.clientHeight < 30;
    this.list.appendChild(this.row(line));
    if (atFoot) this.scroller.scrollTop = this.scroller.scrollHeight;
    this.place();
  }

  private wanted(line: Kept): boolean {
    return this.showing === 'all' || (this.showing === 'group' ? line.kind === 'group' : line.kind !== 'news');
  }

  private show(what: Showing): void {
    this.showing = what;
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-show]')) b.setAttribute('aria-pressed', String(b.dataset.show === what));
    this.fill();
  }

  private fill(): void {
    this.list.replaceChildren(...this.kept.filter((l) => this.wanted(l)).map((l) => this.row(l)));
    this.scroller.scrollTop = this.scroller.scrollHeight;
    this.place();
  }

  private row(line: Kept): HTMLElement {
    const li = document.createElement('li');
    li.className = `${line.kind}${line.mine ? ' mine' : ''}`;
    if (line.who) {
      const who = document.createElement('b');
      who.textContent = line.who;
      li.appendChild(who);
    }
    const at = document.createElement('time');
    at.textContent = line.at;
    li.append(line.text, at);
    return li;
  }

  /** Where you are in it, as a length of light on its edge: the glass look draws it, and hides the scrollbar. */
  private place(): void {
    const { clientHeight: h, scrollHeight, scrollTop } = this.scroller;
    const share = h / Math.max(1, scrollHeight);
    this.mark.hidden = share >= 1;
    if (share >= 1) return;
    const long = Math.max(26, h * share);
    this.mark.style.height = `${Math.round(long)}px`;
    this.mark.style.transform = `translateY(${Math.round((scrollTop / (scrollHeight - h)) * (h - long))}px)`;
  }
}
