// The ring a choice is made on with the mouse: the round map's own rim, cut into as many lengths as there are things to choose,
// with nothing behind it. The length under the pointer wears `on`. The emote wheel is the first to use it.
//
// Pure: it answers markup. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** The ring's own box is this many units across, and this is its radius in them. */
export const RING_BOX = 380;
export const RING_RADIUS = 132;

const at = (angle: number, r: number): string => `${(Math.sin(angle) * r).toFixed(2)} ${(-Math.cos(angle) * r).toFixed(2)}`;
const arc = (from: number, to: number, r: number): string => `M${at(from, r)}A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to, r)}`;

/** A stroke that swells in the middle of its length and runs out to nothing at either end, as the map's own does. */
function stroke(from: number, to: number, r: number, wide: number): string {
  const outer: string[] = [];
  const inner: string[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = from + (to - from) * t;
    const w = wide * Math.sin(Math.PI * t) ** 0.6;
    outer.push(at(a, r + w));
    inner.unshift(at(a, r - w * 0.2));
  }
  return `M${outer.join('L')}L${inner.join('L')}Z`;
}

/** How many rings have been written. A page may hold several, and a picture's names are the whole page's: each ring's glow has one of its own. */
let rings = 0;

/** The ring in `n` lengths, the first of them at the top and the rest clockwise. */
export function wheelRing(n: number): string {
  const R = RING_RADIUS;
  const glow = `wheel-ring-glow-${++rings}`;
  const each = (Math.PI * 2) / Math.max(1, n);
  const gap = 0.045;
  let lengths = '';
  for (let i = 0; i < n; i++) {
    const a = i * each - each / 2 + gap;
    const b = i * each + each / 2 - gap;
    const marks = Math.max(2, Math.round((b - a) / 0.0436));
    let fine = '';
    let middle = '';
    for (let j = 1; j < marks; j++) {
      const q = a + ((b - a) * j) / marks;
      if (Math.abs(j - marks / 2) < 0.6) middle += `M${at(q, R + 2)}L${at(q, R + 10)}`;
      else fine += `M${at(q, R + 2)}L${at(q, R + (j % 5 ? 4.5 : 6.5))}`;
    }
    const far = b - a > Math.PI ? 1 : 0;
    const wedge = `M${at(a, 30)}L${at(a, R - 3)}A${R - 3} ${R - 3} 0 ${far} 1 ${at(b, R - 3)}L${at(b, 30)}A30 30 0 ${far} 0 ${at(a, 30)}Z`;
    lengths +=
      `<g class="ring-length"><path class="ring-wedge" fill="url(#${glow})" d="${wedge}"/><path class="ring-line" d="${arc(a, b, R)}"/>` +
      `<path class="ring-inner" d="${arc(a + 0.05, b - 0.05, R - 6)}"/><path class="ring-marks" d="${fine}"/><path class="ring-marks ring-middle" d="${middle}"/>` +
      `<path class="ring-lit" d="${stroke(a + 0.01, b - 0.01, R, 3)}"/></g>`;
  }
  const half = RING_BOX / 2;
  return (
    `<svg class="wheel-ring" viewBox="${-half} ${-half} ${RING_BOX} ${RING_BOX}" aria-hidden="true">` +
    `<defs><radialGradient id="${glow}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}"><stop offset=".2" stop-color="var(--accent)" stop-opacity="0"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".3"/></radialGradient></defs>` +
    `<circle class="ring-hub" r="30"/>${lengths}</svg>`
  );
}
