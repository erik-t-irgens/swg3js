// Where the sun's three shadow maps end (src/world/shadowSplits.ts). The owner's fault: three's own `practical` split put
// every map's end at a share of the whole shadow distance, so raising the distance stretched the near map too and the
// shadows round the player blurred. Run with three's real `CSM` in node at the game's camera: under the near rule the near
// map's box, and so its texel, is the same at every shadow distance the Graphics page offers, where under three's split it
// grows with the distance; the old split is still there to compare, to the bit; the tune refuses and holds what it must and
// moves its version only on a change; riding a ship or a speeder puts the near map's end at a reach of its own, once as you get
// in and once as you leave; and the game builds its cascades with the rule, refits them when the tune moves and
// gives each map its own share of the softness (read as text, since the world does not load under node).
//
// Synthetic: the game's camera and cascade numbers, nothing read from the game's files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { SHADOW_SPLIT_TUNE, nearReachNow, rideShadows, shadowSplitsVersion, softShare, splitBreaks, splitEnds, tuneShadowSplits, type ShadowSplitTune } from '../../../src/world/shadowSplits.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const TUNE0 = JSON.stringify(SHADOW_SPLIT_TUNE);
const near: ShadowSplitTune = { scheme: 'near', nearReach: 16, nearReachRiding: 30, nearReachSeat: 2, midReach: 0, soft: [1, 1, 1] };
const practical: ShadowSplitTune = { ...near, scheme: 'practical' };

/** Three's real cascades at the game's camera (60 degrees, 1600x900, near 0.05) for a shadow distance, under a split. */
function cascades(distance: number, tune: ShadowSplitTune | 'three'): { breaks: number[]; texelCm: number[] } {
  const camera = new THREE.PerspectiveCamera(60, 1600 / 900, 0.05, 9000);
  const options = tune === 'three'
    ? { mode: 'practical' as const }
    : { mode: 'custom' as const, customSplitsCallback: (a: number, n: number, f: number, t: number[]) => splitBreaks(a, n, f, tune, t) };
  const csm = new CSM({ camera, parent: new THREE.Scene(), cascades: 3, maxFar: distance, shadowMapSize: 2048, lightDirection: new THREE.Vector3(0.3, -1, 0.2).normalize(), lightIntensity: 2, lightMargin: 150, lightNear: 1, lightFar: 150 + distance, ...options });
  csm.updateFrustums();
  return { breaks: [...csm.breaks], texelCm: csm.lights.map((l) => ((l.shadow.camera.right - l.shadow.camera.left) / 2048) * 100) };
}

// ---- 1. three's own split is kept exactly, to compare ----
{
  let worst = 0;
  for (const d of [80, 160, 320, 560, 800]) {
    const ours = cascades(d, practical).breaks;
    const three = cascades(d, 'three').breaks;
    for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(ours[i] - three[i]));
  }
  ok(worst < 1e-12, `scheme 'practical' is three's own split to the bit at every page distance (worst ${worst.toExponential(1)})`);
}

// ---- 2. the near rule: the near map the same at every distance, where three's grows with it ----
{
  const dists = [80, 320, 800];
  const ours = dists.map((d) => cascades(d, near));
  const three = dists.map((d) => cascades(d, 'three'));
  const nearCm = ours.map((c) => c.texelCm[0]);
  const threeCm = three.map((c) => c.texelCm[0]);
  ok(Math.max(...nearCm) - Math.min(...nearCm) < 1e-6, `the near map's texel is the same at 80, 320 and 800 m (${nearCm.map((v) => v.toFixed(2)).join(', ')} cm)`);
  ok(nearCm[0] < 2.5, `and fine: about 2 cm at a 16 m reach (${nearCm[0].toFixed(2)} cm)`);
  ok(threeCm[2] > threeCm[0] * 5, `where three's split blurs it with the distance (${threeCm.map((v) => v.toFixed(2)).join(', ')} cm at 80, 320 and 800 m): the owner's fault`);
  ok(ours.every((c) => c.texelCm[0] < c.texelCm[1] && c.texelCm[1] < c.texelCm[2]), 'near good, middle OK, far a suggestion: each map coarser than the one before at every distance');
  const ends320 = splitEnds(3, 0.05, 320, near);
  const ends800 = splitEnds(3, 0.05, 800, near);
  ok(Math.abs(ends320[0] - 16) < 1e-9 && Math.abs(ends800[0] - 16) < 1e-9, 'the near map ends at its reach whatever the distance');
  ok(Math.abs(ends320[1] - Math.sqrt(16 * 320)) < 1e-9 && Math.abs(ends800[1] - Math.sqrt(16 * 800)) < 1e-9, `the middle ends where the near reach and the distance meet on a log scale (${ends320[1].toFixed(1)} m at 320, ${ends800[1].toFixed(1)} m at 800)`);
  ok(ends320[2] === 320 && ends800[2] === 800, 'and the far map takes the rest, to the shadow distance');
  const mid = splitEnds(3, 0.05, 320, { ...near, midReach: 100 });
  ok(Math.abs(mid[1] - 100) < 1e-9, 'a middle reach given is where the middle map ends');
}

// ---- 2b. taken farther than the player asked (a space zone's shadows, for its rays): the widest alone is spread ----
{
  const at = (reach: number, asked: number): number[] => {
    const t: number[] = [];
    splitBreaks(3, 0.05, reach, near, t, asked);
    return t.map((v) => v * reach);
  };
  for (const asked of [160, 320, 560]) {
    const [plain, long] = [at(asked, asked), at(700, asked)];
    ok(Math.abs(plain[0] - long[0]) < 1e-9 && Math.abs(plain[1] - long[1]) < 1e-9 && long[2] === 700 && splitEnds(3, 0.05, 700, near, asked).join() === long.join(), `at ${asked} m asked for and 700 taken the two nearer maps end where they did (${long.map((v) => v.toFixed(0)).join(', ')} m)`);
  }
  ok(at(320, 320).every((v, i) => v === splitEnds(3, 0.05, 320, near)[i]) && at(320, 900).every((v, i) => v === at(320, 320)[i]), 'and with nothing farther taken every end is the same number');
}

// ---- 3. the breaks stay in order whatever the knobs say, and a longer reach never ends the near map nearer ----
{
  const bad: string[] = [];
  for (const d of [80, 120, 320, 800, 2000]) {
    for (const r of [2, 8, 16, 30, 60]) {
      for (const m of [0, 1, 20, 100, 3000]) {
        const b: number[] = [];
        splitBreaks(3, 0.05, d, { ...near, nearReach: r, midReach: m }, b);
        const fine = b.length === 3 && b[2] === 1 && b[0] > 0 && b[0] < b[1] && b[1] < b[2] && b.every(Number.isFinite);
        if (!fine) bad.push(`${d}/${r}/${m}: ${b.join(',')}`);
      }
    }
  }
  ok(bad.length === 0, `every break is in order, above nought and short of the far end, over 125 knob settings (${bad.slice(0, 3).join('; ') || 'all'})`);
  // The slider's whole range at the page's least distance and at each quality's.
  const back: string[] = [];
  for (const d of [80, 120, 200, 320, 400]) {
    let last = 0;
    for (let r = 2; r <= 60; r++) {
      const end = splitEnds(3, 0.05, d, { ...near, nearReach: r })[0];
      if (Math.abs(end - Math.min(r, d / 2)) > 1e-9 || end < last) back.push(`${d}/${r}: ${end.toFixed(1)}`);
      last = end;
    }
  }
  ok(back.length === 0, `and the near map ends at its reach, or at half the shadow distance where the reach is longer, so no higher number of the slider ends it nearer (${back.slice(0, 3).join('; ') || 'at 80, 120, 200, 320 and 400 m'})`);
}

// ---- 4. the tune: refusals, holds, the version moved only by a change ----
{
  const v0 = shadowSplitsVersion();
  ok(tuneShadowSplits({ nearReach: 16 }).length === 0 && shadowSplitsVersion() === v0, 'setting a number to what it is moves nothing');
  ok(tuneShadowSplits({ nearReach: 24 }).length === 0 && shadowSplitsVersion() === v0 + 1 && SHADOW_SPLIT_TUNE.nearReach === 24, 'a new near reach is taken and moves the version once');
  const held = tuneShadowSplits({ nearReach: 999, midReach: -5, soft: { 2: 9 } });
  ok(held.length === 3 && SHADOW_SPLIT_TUNE.nearReach === 200 && SHADOW_SPLIT_TUNE.midReach === 0 && SHADOW_SPLIT_TUNE.soft[2] === 4, `out of range is held at the edge and said (${held.join(' | ')})`);
  const refused = tuneShadowSplits({ scheme: 'fast', nearReach: 'x', soft: 3, wide: 1 });
  ok(refused.length === 4, `nonsense is refused in words (${refused.join(' | ')})`);
  tuneShadowSplits({ soft: [1.5, 2] });
  ok(softShare(0) === 1.5 && softShare(1) === 2 && softShare(2) === 4 && softShare(7) === 1, 'the softness shares by map, 1 past the table');
  tuneShadowSplits({ scheme: 'practical' });
  ok(SHADOW_SPLIT_TUNE.scheme === 'practical', "scheme 'practical' puts three's split back");
  Object.assign(SHADOW_SPLIT_TUNE, JSON.parse(TUNE0));
}

// ---- 5. riding: the near map at its own reach, moved as you get in and as you leave and by nothing between ----
{
  const at = (d: number) => cascades(d, SHADOW_SPLIT_TUNE);
  const afoot = at(320);
  const v0 = shadowSplitsVersion();
  rideShadows(false);
  ok(shadowSplitsVersion() === v0 && nearReachNow() === 16, 'on foot, told so again every frame, nothing moves');
  rideShadows(true);
  const v1 = shadowSplitsVersion();
  for (let i = 0; i < 100; i++) rideShadows(true);
  ok(v1 === v0 + 1 && shadowSplitsVersion() === v1 && nearReachNow() === 30, 'getting in moves the version once (one refit), and the frames of the ride never again');
  const riding = at(320);
  const ultra = splitEnds(3, 0.05, 400);
  ok(Math.abs(riding.breaks[0] * 320 - 30) < 1e-9 && Math.abs(riding.breaks[1] * 320 - Math.sqrt(30 * 320)) < 1e-9 && riding.breaks[2] === 1, `the near map ends at 30 m and the middle at ${(riding.breaks[1] * 320).toFixed(0)} m at 320 (${ultra.map((m) => m.toFixed(0)).join(', ')} m at 400)`);
  ok(riding.texelCm[0] < afoot.texelCm[0] * 2 && riding.texelCm[1] < afoot.texelCm[1] * 1.5, `the price: the near map's texel ${afoot.texelCm[0].toFixed(1)} to ${riding.texelCm[0].toFixed(1)} cm, the middle's ${afoot.texelCm[1].toFixed(1)} to ${riding.texelCm[1].toFixed(1)}`);
  ok(tuneShadowSplits({ nearReachRiding: 45 }).length === 0 && nearReachNow() === 45 && shadowSplitsVersion() === v1 + 1, 'the slider moves it under you');
  ok(tuneShadowSplits({ nearReachRiding: 0 }).length === 1 && SHADOW_SPLIT_TUNE.nearReachRiding === 2 && SHADOW_SPLIT_TUNE.nearReach === 16, 'held to at least 2 m, in words, and the reach on foot is left alone');
  Object.assign(SHADOW_SPLIT_TUNE, JSON.parse(TUNE0));
  rideShadows(false);
  ok(at(320).breaks.join() === afoot.breaks.join() && shadowSplitsVersion() > v1, 'and getting out puts the maps back where they were');
}

// ---- 5b. from the pilot's seat: nearer than on foot, moved as the view goes in and as it comes out ----
{
  const at = () => cascades(320, SHADOW_SPLIT_TUNE);
  rideShadows(true);
  const behind = at();
  const v0 = shadowSplitsVersion();
  rideShadows(true, true);
  const v1 = shadowSplitsVersion();
  for (let i = 0; i < 100; i++) rideShadows(true, true);
  ok(v1 === v0 + 1 && shadowSplitsVersion() === v1 && nearReachNow() === 2, 'the view going into the seat moves the version once (one refit), and the frames spent there never again');
  const seat = at();
  ok(Math.abs(seat.breaks[0] * 320 - 2) < 1e-9 && Math.abs(seat.breaks[1] * 320 - Math.sqrt(2 * 320)) < 1e-9 && seat.texelCm[0] < behind.texelCm[0] / 12, `the near map ends at 2 m and the middle at ${(seat.breaks[1] * 320).toFixed(0)}, so a dashboard is drawn at ${seat.texelCm[0].toFixed(1)} cm a texel where the ride's is ${behind.texelCm[0].toFixed(1)}`);
  ok(tuneShadowSplits({ nearReachSeat: 12 }).length === 0 && nearReachNow() === 12 && SHADOW_SPLIT_TUNE.nearReachRiding === 30 && SHADOW_SPLIT_TUNE.nearReach === 16, 'its slider moves it there and leaves the other two alone');
  Object.assign(SHADOW_SPLIT_TUNE, JSON.parse(TUNE0));
  rideShadows(true, false);
  ok(nearReachNow() === 30 && at().breaks.join() === behind.breaks.join(), "back behind the ship the ride's reach is in force again");
  rideShadows(false, true);
  rideShadows(false);
  ok(nearReachNow() === 16, 'and out of the ship the one on foot');
}

// ---- 6. the game's wiring (text: the world does not load under node) ----
{
  const world = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8');
  ok(/mode: 'custom', customSplitsCallback: \(amount: number, near: number, far: number, target: number\[\]\) => splitBreaks\(amount, near, far, SHADOW_SPLIT_TUNE, target, this\.shadowDistance\)/.test(world), "the game's cascades are built with the split rule and the live tune, and told the player's own distance");
  const upd = world.slice(world.indexOf('updateShadows(now: number): void {'));
  const refit = upd.indexOf('if (this.splitsApplied !== shadowSplitsVersion())');
  ok(refit > 0 && refit < upd.indexOf('csm.update();') && /csm\.updateFrustums\(\);\s*this\.applyShadowQuality\(\);/.test(upd.slice(refit, refit + 300)), 'a moved tune refits the cascades once, before the frame\'s fit, and draws every map whole');
  ok(/l\.shadow\.radius = this\.shadowRadius \* softShare\(/.test(world), "each map's blur is the page's softness times its own share");
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/opts\?\.splits \? tuneShadowSplits\(opts\.splits\)/.test(main), "`__debug.shadowPass({ splits })` moves the tune through the one setter");
  ok(main.includes('const { shadowReachNow: reach, shadowDistance: asked } = this.world;') && main.includes('splitEnds(3, this.cam.camera.near, reach, SHADOW_SPLIT_TUNE, asked)') && /get shadowReachNow\(\): number \{\s*return this\.shadowReach;/.test(world), "and says each map's end from the reach in force, not from the page's distance");
  ok(/const ridden = player\.mounted \?\? player\.piloting;\s*(?:\/\/[^\n]*\n\s*)*rideShadows\(ridden !== null && !ridden\.spec\.animal, this\.cockpitLookedOutOf\(\) !== null\);\s*(?:\/\/[^\n]*\n\s*)*ridden\?\.setFromSeat\(this\.cockpitLookedOutOf\(\) === ridden\);\s*this\.world\.updateShadows\(performance\.now\(\)\);/.test(main), 'the frame says whether you ride a machine (never a mount) and whether you look out of its cockpit, to the shadows and to the ship itself, just before the shadows are decided');
}

console.log(`\n${checks} checks passed`);
