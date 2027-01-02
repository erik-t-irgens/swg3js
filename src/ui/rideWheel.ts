// The ring of six a held key brings up round the sight: the rides and animals the player gave a number in the datapad. The mouse's own
// movement picks one, letting the key go calls it, and the middle calls nothing. Nothing of it covers the world or stops it.
//
// The words are written as it comes up; while it is up only the length that is pointed at changes, and a picture that was not made yet is
// put in its place.
import { escapeHtml } from './catalogue.ts';
import { wheelRing } from './wheelRing.ts';

/** One place of the ring: who sits there, its picture ('' for none yet) and whether it can come. */
export interface RideSeat {
  name: string;
  /** What is said under it: a wreck, limping, on its way. */
  says: string;
  picture: string;
  /** Not to be called now: shown, and says why when it is picked. */
  off: boolean;
}

/** How far the mouse has to have gone before it points anywhere, and how far it is counted (px). */
const DEAD = 26;
const MOST = 90;

/** The place a movement points at out of `n`, or -1 in the middle: the first at the top, the rest clockwise. */
export function pointedAt(dx: number, dy: number, n: number): number {
  if (dx * dx + dy * dy < DEAD * DEAD) return -1;
  return (Math.round((Math.atan2(dx, -dy) / (Math.PI * 2)) * n) + n) % n;
}

export class RideWheel {
  readonly root: HTMLElement;
  open = false;
  /** The place pointed at, or -1. */
  at = -1;
  private dx = 0.5;
  private dy = 0.5;
  /** The places whose picture is still to come, and which of them was asked for last. */
  private readonly bare: number[] = [];
  private asked = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'ride-wheel';
    this.root.className = 'hidden';
    parent.appendChild(this.root);
  }

  show(seats: readonly (RideSeat | null)[], key: string): void {
    this.dx = 0;
    this.dy = 0;
    this.at = -1;
    const n = seats.length;
    const places = seats.map((s, i) => {
      const a = (i / n) * Math.PI * 2;
      const way = `--sx:${Math.sin(a).toFixed(4)};--sy:${(-Math.cos(a)).toFixed(4)}`;
      if (!s) return `<div class="ride-seat empty" style="${way}"><small>empty</small></div>`;
      return `<div class="ride-seat${s.off ? ' off' : ''}" style="${way}"><img alt=""${s.picture ? ` src="${s.picture}"` : ''}><b>${escapeHtml(s.name)}</b>${s.says ? `<small>${escapeHtml(s.says)}</small>` : ''}</div>`;
    });
    this.root.innerHTML = `<div class="ride-ring">${wheelRing(n)}${places.join('')}<div class="ride-hub"><b>Call a ride</b><small>${key ? `Let go of ${escapeHtml(key)} on one` : 'Let go on one'}</small></div></div>`;
    this.bare.length = 0;
    seats.forEach((s, i) => s && !s.picture && this.bare.push(i));
    this.root.classList.remove('hidden');
    this.open = true;
  }

  /** One place of those without a picture, a different one each time it is asked; -1 when none is missing. */
  get lacking(): number {
    if (!this.bare.length) return -1;
    this.asked = (this.asked + 1) % this.bare.length;
    return this.bare[this.asked];
  }

  /** A place's picture, made meanwhile. */
  picture(at: number, url: string): void {
    const i = this.bare.indexOf(at);
    if (i >= 0) this.bare.splice(i, 1);
    this.root.querySelectorAll('.ride-seat')[at]?.querySelector('img')?.setAttribute('src', url);
  }

  /** The mouse moved while the ring is up. */
  move(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.dx = Math.max(-MOST, Math.min(MOST, this.dx + dx));
    this.dy = Math.max(-MOST, Math.min(MOST, this.dy + dy));
    const seats = this.root.querySelectorAll('.ride-seat');
    const at = pointedAt(this.dx, this.dy, Math.max(1, seats.length));
    if (at === this.at) return;
    this.at = at;
    seats.forEach((el, i) => el.classList.toggle('on', i === at));
    this.root.querySelectorAll('.ring-length').forEach((el, i) => el.classList.toggle('on', i === at));
  }

  hide(): void {
    this.open = false;
    this.root.classList.add('hidden');
  }
}
