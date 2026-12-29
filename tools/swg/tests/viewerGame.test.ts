// The space body viewer drawn as the game does (the GPU port's pass 2, wave 5, maker V: `src/sky/look/gameAir.ts`,
// `src/sky/look/placeview.js`, `viewer/app.js`). Node draws nothing, so the pictures are the browser proof's (the wave's
// paragraph in docs/STATUS.md); this holds what can be held without a card:
//   1. the chain is the game's own under our sky, in its order: the sanitize into one buffer, the owner's demo's bloom (the
//      game's own pass, its strength the setting's start), the eye's exposure, the grade, three's ACES and the sRGB curve,
//      the dither; three's thresholded bloom, which blew the viewer white, is gone;
//   2. the ground drawn as the game does is hazed by the haze pass's own rule (`airHaze.ts`' `airBeyond`), the one function;
//   3. the motion "draw as the game does" follows is the game's: the page's choices through Save to game's writer and the
//      game's own reader make the motion the game makes from the written file, the same to the bit at every count, and an
//      orbit edited in the System tab moves its body and nothing else;
//   4. the place view's reading of that motion (`skyViewOf`) is the motion's own numbers, the places he hides among them;
//   5. the page and the place view read it as the game hangs its bodies (`lookWorld.ts`, `lookBody.ts`), Save to game carries
//      the places he moved, the match carries the day's count, and SWG's sun pictures are not drawn as the game does.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p: string): string => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let passed = 0;
let failed = 0;
const ok = (c: unknown, what: string): void => {
  if (c) passed++;
  else {
    failed++;
    console.log('FAIL', what);
  }
};

const GA = read('src/sky/look/gameAir.ts');
const HZ = read('src/sky/air/airHaze.ts');
const PV = read('src/sky/look/placeview.js');
const APP = read('viewer/app.js');
const LW = read('src/sky/bodies/lookWorld.ts');
const LB = read('src/sky/bodies/lookBody.ts');
const MAIN = read('src/main.ts');

// ---------------------------------------------------------------- 1. the chain
{
  const G = await import('../../../src/sky/look/gameAir.ts');
  const R = await import('../../../src/core/fxRegistry.ts');
  ok(G.GAME.bloomMix === R.FX_DEFAULTS.bloomMix, "the bloom's share is the Graphics page's Bloom strength at its start (the game's setting, not a number of the viewer's)");
  ok(!/BloomNode/.test(GA) && !/\bbloom\(/.test(GA) && !/threshold/.test(GA.replace(/\/\/.*$/gm, '')), "three's thresholded bloom is not drawn (it blew every bright thing white: the owner's word of 23 November)");
  ok(GA.includes('this.bloomPass = new GpuMixBloomPass(1, 1, GAME.bloomMix);'), "the bloom is the game's own pass (`gpuBloomMix.ts`), made at the setting's start");
  ok(GA.includes('this.sanitize = sanitizeGraph({ tScene: this.sceneIn }, true);'), "the scene is stored into the chain's buffer through the game's sanitize under our sky (its 8192 ceiling)");
  const render = GA.slice(GA.indexOf('  render(): void {'), GA.indexOf('  // ---------------------------------------------------------------- the file the game reads'));
  const at = (s: string): number => render.indexOf(s);
  ok(at('r.render(this.S.scene, this.S.camera);') > 0 && at('r.render(this.S.scene, this.S.camera);') < at('r.render(this.sanitize.mesh, FX_CAMERA);') && at('r.render(this.sanitize.mesh, FX_CAMERA);') < at('this.bloomPass.render(') && at('this.bloomPass.render(') < at('this.pipeline.render();'), "the game's order: the scene, the sanitize, the bloom over the buffer, then the output");
  ok(/r\.autoClear = false;\s*r\.setRenderTarget\(this\.buffer\);/.test(render), "nothing is cleared under the bloom's levels and its mix (the game's chain runs with three's clearing off)");
  // (pass 2, wave 6) the exposure the card's own eye measured while it adapts, the main thread's answer (a match's, or the sun's) else
  ok(GA.includes('const exposed = vec3(pic.rgb).mul(select(U.adapting.greaterThan(0.5), eyeExposureNode(), U.exposure));') && GA.includes('const graded = grade(exposed);'), "the eye's exposure multiplies the picture after the bloom, as the game's output does (`outputGraph`), and the grade stands in the exposed light");
  ok(at('r.render(this.sanitize.mesh, FX_CAMERA);') < at('this.eyePass.render(') && at('this.eyePass.render(') < at('this.bloomPass.render('), "and the game's eye pass measures the buffer between the sanitize and the bloom, as the game's chain orders it (pass 2, wave 6)");
  ok(GA.includes('const shown = renderOutput(vec4(graded.mul(U.comp), 1.0), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace);') && GA.includes('const out = ditheredOut(shown, float(1));'), "three's ACES at the player's compensation, the sRGB curve, then the game's dither of wave 4b onto the canvas");
  ok(/EYE_OUT\.exposure = e;[\s\S]{0,120}writeEyeCpu\(\);/.test(GA), "the exposure reaches the eye's buffer the bloom's first level weighs by (the game's Karis weights)");
  ok(!/vignette\(/.test(GA), 'no vignette (WebGPU draws none)');
}

// ---------------------------------------------------------------- 2. the ground's haze is the haze pass's rule
{
  const terms = HZ.slice(HZ.indexOf('function airTo('), HZ.indexOf('export function hazeGraph('));
  const ground = GA.slice(GA.indexOf('  groundMaterial(): THREE.Material | null {'), GA.indexOf('  frameAir(a: WorldAir'));
  ok(terms.includes('const a = airBeyond(h, skyL, dist, name, ') && (HZ.match(/\bairBeyond\(/g) ?? []).length === 2 && /import \{[^}]*\bairBeyond\b[^}]*\} from '\.\.\/air\/airHaze\.ts';/.test(GA), "the haze pass's rule is one function, `airBeyond`, and the page takes it from the game");
  ok(ground.includes("const air = airBeyond(hz, skyL, dist, 'vg');") && ground.includes('return vec4(vec3(G.light).mul(air.t).add(air.l), 1.0);') && !/pow\(|HAZE_NUMBERS/.test(ground), "the ground keeps what gets through and takes what the air adds by it, with no sum of its own");
  ok(/tables\.hazeAt\(ndc, min\(dist, HAZE_REACH_M\)\)/.test(ground) && /tables\.skyRadiance\(d\)/.test(ground), "it reads the haze volume at the ground's own distance and the sky view toward it, as the pass does");
  ok(/const gd = run\.twin\.out\.groundDown;[\s\S]{0,200}gd\[0\] \/ Math\.PI/.test(GA), "its light is the twin's own ground (Lambert's: what it sends up over pi)");
  ok(/Math\.sqrt\(2 \* rM \* hM \+ hM \* hM\)/.test(GA), "its reach is the horizon of a round world at the eye's height");
}

// ---------------------------------------------------------------- 3. the motion is the game's, and an orbit's edit reaches it
const { gameBodiesFile } = (await import('../../../viewer/gameBodies.mjs')) as { gameBodiesFile: (d: Record<string, unknown>, o?: Record<string, unknown>) => Record<string, unknown> };
const { cleanBodiesFile } = await import('../../../src/sky/look/bodiesFile.ts');
const { skyMotionFor } = await import('../../../src/sky/system/skyMotion.ts');
const { draftSystem } = (await import('../../../src/sky/system/drafts.js')) as { draftSystem: (id: string) => Record<string, unknown> };
const { skyViewOf } = await import('../../../src/sky/look/gameAir.ts');
// A converted sky's sizes (made up: the converted packs are never read by a test), as `skyPlacesOf` reads them.
const SKY = { sun: { size: 0.55 }, moon: { size: 0.8 }, supplementalMoon: { size: 0.4 }, celestials: [{ size: 0.8, image: { file: 'sky/cels_ice_moon.png' } }] };
const page = (sys: unknown): Record<string, unknown> => ({ looks: {}, uses: {}, starSystems: { yavin: { applied: true, system: sys } }, systems: {}, pictures: {}, worlds: [], twins: {}, held: {}, places: {} });
const viewerMotion = (sys: unknown) => {
  // the page's path (`gameFileNow`): the choices through the writer and the game's reader, in the page
  const f = cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile(page(sys), { at: 'now' })))).file;
  return f ? skyMotionFor(f.systems as never, 'yavin4', 'yavin4', SKY) : null;
};
const gameMotion = (sys: unknown) => {
  // the game's: the file as the server writes it (its credit added), read back by the game's reader at a loading screen
  const text = JSON.stringify(gameBodiesFile({ ...page(sys), credit: 'a test' }, { at: 'then' }), null, 1) + '\n';
  const f = cleanBodiesFile(JSON.parse(text)).file;
  return f ? skyMotionFor(f.systems as never, 'yavin4', 'yavin4', SKY) : null;
};
const sys0 = draftSystem('yavin');
const mv = viewerMotion(sys0);
const mg = gameMotion(sys0);
ok(!!mv && !!mg, "an applied Yavin draft makes a motion on both roads");
if (mv && mg) {
  let same = true;
  for (const count of [1960.1, 1960.5, 1960.9, 1961.25, 2000.75]) {
    mv.at({ count });
    mg.at({ count });
    for (let k = 0; k < mv.dir.length; k++) if (!Object.is(mv.dir[k], mg.dir[k]) || !Object.is(mv.light[k], mg.light[k])) same = false;
    for (let j = 0; j < mv.m; j++) if (!Object.is(mv.lit[j], mg.lit[j]) || !Object.is(mv.cover[j], mg.cover[j])) same = false;
    if (!Object.is(mv.T, mg.T) || !Object.is(mv.daylight, mg.daylight) || !Object.is(mv.moonShare, mg.moonShare)) same = false;
  }
  ok(same, "drawn as the game does, every body's direction, lit side, phase, cover and the day's light are the game's to the bit at five counts");
  // the page's count for a real moment (`gameCountOf`) is the one whose sky time is that moment
  let back = true;
  for (const T of [326.79, 400.125, 1.5]) if (Math.abs(mg.timeOfCount(T / mg.dayDays + mg.lonTurn) - T) > 1e-9) back = false;
  ok(back && APP.includes('if (mo.version === 2) return v2Time() / mo.dayDays + mo.lonTurn;'), "the page stands the game's day at the count whose sky time is the moment its bars show");
  // the owner's path: an orbit's start moved in the System tab (the edited system applied), saved, read at the next screen
  const sys1 = JSON.parse(JSON.stringify(sys0)) as { bodies: { id: string; name: string; start: number }[] };
  const y13 = sys1.bodies.find((b) => b.name === 'Yavin 13');
  ok(!!y13, 'the draft has Yavin 13');
  if (y13) {
    y13.start = ((y13.start + 90 + 180) % 360) - 180;
    const me = gameMotion(sys1);
    if (me) {
      const count = 1960.909939;
      mg.at({ count });
      me.at({ count });
      const ang = (j: number): number => {
        const a = [mg.dir[3 * j], mg.dir[3 * j + 1], mg.dir[3 * j + 2]];
        const b = [me.dir[3 * j], me.dir[3 * j + 1], me.dir[3 * j + 2]];
        return (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;
      };
      const j13 = me.items.findIndex((it) => it.name === 'Yavin 13');
      let others = 0;
      for (let j = 0; j < me.m; j++) if (j !== j13) others = Math.max(others, ang(j));
      ok(ang(j13) > 10 && others === 0, `its body moved (${ang(j13).toFixed(1)} degrees) and nothing else did (${others})`);
    } else ok(false, 'the edited system makes a motion');
  }
}

// ---------------------------------------------------------------- 4. the place view's reading of the motion is the motion's
if (mg) {
  const day = { hours: 12, time: 0.5, ratio: 0.25, isDay: true, normalized: 0.25, light: { x: 0, y: 1, z: 0 }, sun: { x: 0, y: 1, z: 0 }, moon: { x: 0, y: -1, z: 0 }, clientTime: 0, slotAlpha: 1 };
  const v = skyViewOf(mg, day);
  ok(v.game === true && v.motion === mg && v.out.dir === mg.dir && v.out.light === mg.light && v.out.dist === mg.dist && v.out.day === day, "it reads the motion's own arrays (moved in place each frame) and the game's day");
  let firsts = true;
  const seen = new Set<string>();
  mg.items.forEach((it, j) => {
    if (!it.place || seen.has(it.place)) return;
    seen.add(it.place);
    if (v.model.itemOf.get(it.place) !== j) firsts = false;
  });
  ok(firsts && seen.size > 0, "a place stands for the first item that names it (`sky.ts`' `useMotion`)");
  let rows = v.model.hidden.size === 0 && v.model.version === mg.version && v.v2 === (mg.version === 2);
  mg.items.forEach((it, j) => {
    if (v.model.itemSize[j] !== it.sizeDeg || v.model.itemDrawn[j] !== (it.drawn ? 1 : 0) || v.model.itemStar[j] !== (it.star ? 1 : 0) || v.model.itemSpin[j] !== it.spinDeg || v.model.items[j].turns !== it.spinDeg / 360) rows = false;
  });
  ok(rows, "each item's size, drawn, star and spin are the motion's (the game's sizes: the drawn disc's pair gap and eclipses)");
}

// ---------------------------------------------------------------- 4b. a place he hides is hidden drawn as the game does
{
  const day = { hours: 12, time: 0.5, ratio: 0.25, isDay: true, normalized: 0.25, light: { x: 0, y: 1, z: 0 }, sun: { x: 0, y: 1, z: 0 }, moon: { x: 0, y: -1, z: 0 }, clientTime: 0, slotAlpha: 1 };
  // Yavin 13 taken off SWG's moon and that moon hidden (no body stands there), and a hide of a place this sky has not
  const sysH = JSON.parse(JSON.stringify(sys0)) as { bodies: { name: string; places: string[] }[]; hide?: string[] };
  for (const b of sysH.bodies) if (b.name === 'Yavin 13') b.places = [];
  sysH.hide = ['yavin4:moon', 'yavin4:celestial:not_there'];
  const mh = gameMotion(sysH);
  const hidden = mh ? [...skyViewOf(mh, day).model.hidden] : [];
  ok(!!mh && !mh.items.some((it) => it.place === 'yavin4:moon') && hidden.join() === 'yavin4:moon', `the place view is handed the very places the game hides, and no other (${hidden.join() || 'none'})`);
  ok(PV.includes('if (sky.model.hidden.has(p.id)) return HIDDEN;'), 'and stands a body nowhere at one');
}

// ---------------------------------------------------------------- 5. the page and the place view read it as the game hangs its bodies
{
  const hang = "!it.drawn || it.star || it.sheet || (it.slot !== 'extra' && it.slot !== 'none')";
  // (the sky round's maker P, A: the game hangs every drawn body of the system by its look, a body on SWG's place with no look of
  // his left to SWG's picture; the page hangs the bodies with no place of SWG's itself, its SWG places each wearing its look)
  ok(LW.includes('if (!it.drawn || it.star || it.sheet) continue;') && LW.includes("const onSwg = it.slot !== 'extra' && it.slot !== 'none';") && APP.includes(hang), "drawn as the game does, the system's own bodies are the ones the game hangs in their looks (`skyLookPlans`)");
  const recipe = "const recipe = kind === 'giant' ? 'gasgiant' : kind === 'planet' ? 'terran' : 'moon';";
  ok(LB.includes(recipe) && APP.includes(recipe) && LB.includes('p.recipe === recipe && !p.shape && !p.volume') && APP.includes('p.recipe === recipe && !p.shape && !p.volume'), "a body that names no look wears its kind's first preset, as the game's `presetFor` picks it");
  ok(APP.includes('ctx.sky = () => gameLook.skyView(p.zone);') && APP.includes('ctx.count = () => gameCountOf(p.zone);'), "the place view reads the game's motion and the day's count drawn as the game does");
  ok(PV.includes("const dayOfSky = (sky, hours) => (sky && (sky.game || sky.model.version === 2) ? sky.out.day : dayAt(hours));"), "under the game's motion the place view takes the game's own day");
  ok(/if \(!this\.space && G && G\.on && this\.airDrawn\) \{\s*b\.glow\.group\.visible = false;/.test(PV), "SWG's sun pictures are not drawn as the game does (the air's disc is the sun, as on WebGPU)");
  ok(/function gameSaveBody\(\) \{[\s\S]*places: cleanPlaceEdits\(state\.placeEdits\)(, worldAir: cleanWorldAir\(state\.worldAir\))?(, addedZones, zoneWays, swgAway: state\.swgAway, grounds: cleanGrounds\(state\.grounds\))? \};/.test(APP) && /async function saveToGame\(\) \{\s*const body = gameSaveBody\(\);/.test(APP), 'Save to game carries the places he moved (the writer keeps the space places), and (skies of his own worlds) his own worlds\' air');
  const fileNow = APP.slice(APP.indexOf('function gameFileNow() {'), APP.indexOf('async function saveToGame()'));
  ok(fileNow.includes('const body = gameSaveBody();') && /return cleanBodiesFile\(JSON\.parse\(JSON\.stringify\(gameBodiesFile\(body, \{ at: 'now' \}\)\)\)\)\.file;/.test(fileNow), "drawn as the game does follows the very file Save to game would write, read by the game's own reader");
  // (a preview is drawn as the game would draw it applied, in the page's own copy alone: what Save to game sends knows none)
  ok(fileNow.includes('state.preview') && !APP.slice(APP.indexOf('function gameSaveBody() {'), APP.indexOf('function gameFileNow() {')).includes('state.preview'), 'and a system only previewed is in it as applied, never in what Save to game sends');
  ok(MAIN.includes('return { ...rec, air, eye, count: this.world.day.count };') && GA.includes("typeof m.count === 'number' && Number.isFinite(m.count) ? m.count"), "the game's match carries the day's count, and the viewer stands its day there");
}

// 6. (The fixer of wave 5) A body drawn as the game does is seen through the game's own air as the game's card sees it: lit by the
// star's light at the top of the air over pi, what comes through to space and the air's light in front of it the twin's own
// (`bodySeen`), held to `seenMost` by that light times the eye; the wash's own light in its own units, under the game's eye, had
// made Yavin 4's dusk body a flat white disc (luminance 244 in the checker's match, 226 after, the game's picture 204 to 218).
{
  const PV2 = read('src/sky/look/placeview.js');
  ok(/bodySeen\(dx: number, dy: number, dz: number, out: \{ trans: THREE\.Vector3; light: THREE\.Vector3; star: THREE\.Vector3 \}\): boolean \{/.test(GA) && GA.includes('lightTransmittance(rec, tw.depth, rec[F.bottom] + hk, dy, this.seenT, 0);') && GA.includes('tw.radianceIn(dx * cx + dz * cz, dy, -dx * cz + dz * cx, hk, SEEN_STEPS, this.seenL);') && GA.includes('const bt = AIR.frame.bodyTop;') && GA.includes('out.star.set(bt.r / Math.PI, bt.g / Math.PI, bt.b / Math.PI);'), "the game's air answers a body's transmittance to space, the sky's radiance in front of it (in the sums' frame) and the star's light over pi, from the twin that drew the frame (the sky round's fixer: the star's full light the game's bodies take, `AIR.frame.bodyTop`, an eclipse of our own sun no shadow on them)");
  ok(GA.includes('this.framed = a.ready ? a : null;'), 'only the air that drew the last frame answers');
  ok(/const seenAsGame = !!seen && G\.bodySeen\(d\.x, d\.y, d\.z, seen\);\n\s+if \(seenAsGame\) \{\n\s+b\._lc = null;\n\s+LU\.sunColour\.value\.copy\(seen\.star\);\n\s+LU\.airTrans\.value\.copy\(seen\.trans\);\n\s+LU\.airLight\.value\.copy\(seen\.light\);/.test(PV2) && PV2.includes('const LU = b.built.LU;'), "drawn as the game does, a body takes the game's air for its light, what comes through and what lies in front");
  ok(/const lum = st \? 0\.2126 \* tr\.x \* st\.x \+ 0\.7152 \* tr\.y \* st\.y \+ 0\.0722 \* tr\.z \* st\.z : 0\.2126 \* tr\.x \+ 0\.7152 \* tr\.y \+ 0\.0722 \* tr\.z;\n\s+const white = L\.power \* lum \* \(LU\.gain\.value \|\| 0\) \* G\.U\.exposure\.value;/.test(PV2) && (PV2.match(/this\.lightBody\(/g) ?? []).length === 2, "and is held by the game's rule: the white through the air in the star's light, times the eye, against `seenMost`");
}

// ---------------------------------------------------------------- 6. the frame from the ground is the game's (the viewer's fix of 5 December)
// His "all off" from the ground, taken apart on one frame of the game's on Endor, Yavin 4 and Naboo: the viewer's bodies stood
// where the game's did to 0.006 degrees, their sizes and phases the same, and live both read the wall's clock; choosing a body
// widened the view to 81 and 110 degrees where the game draws 60, so a body looked up to 2.5 times smaller.
{
  const F = await import('../../../src/sky/look/gameFrame.ts');
  const SET = read('src/core/settings.ts');
  ok(new RegExp(`\\n\\s+fov: ${F.GAME_FRAME.fov},\\n`).test(SET), "the game's field of view the viewer holds is the game's settings' start");
  ok(F.gameFov(null) === F.GAME_FRAME.fov && F.gameFov({ camera: { fov: 75 } }) === 75 && F.gameFov({ camera: { fov: 'x' } }) === F.GAME_FRAME.fov, 'a frame handed over brings its own field of view; none, the start');
  // the old framing, kept where the game's look is off: Endor's giant (36.87 across, 29.6 up) at 81 degrees, Yavin Prime (74.4) at 110
  const endorOwn = F.groundAim(29.61, 36.87, true, null);
  const yavinOwn = F.groundAim(37.94, 74.4, true, null);
  ok(Math.abs(endorOwn.fov - 81.114) < 0.01 && yavinOwn.fov === 110, `the viewer's own framing widens to fit (${endorOwn.fov.toFixed(2)}, ${yavinOwn.fov})`);
  const yavinGame = F.groundAim(37.94, 74.4, true, 60);
  ok(yavinGame.fov === 60 && yavinGame.pitch > 37.94 && yavinGame.pitch <= 89, `drawn as the game does the field stays the game's and the camera only turns (pitch ${yavinGame.pitch.toFixed(1)})`);
  ok(F.groundAim(-20, 10, false, 60).pitch === 12 && F.groundAim(-20, 10, false, 60).fov === 60, 'a body under the horizon is looked for at 12 up, the field kept');
  ok(Math.abs(F.looksTimes(110, 60) - 0.4043) < 0.001 && Math.abs(F.looksTimes(60, 60) - 1) < 1e-12, 'at 110 degrees a body looks 2.47 times smaller across the picture than at 60');
  const base = { gameLook: true, system: { name: 'the Endor system', applied: true, preview: false }, fov: 60, game: 60, live: true, held: null, world: 'Endor' };
  const keys = (s: object) => F.frameNotes({ ...base, ...s }).map((n: { key: string }) => n.key).join(',');
  ok(keys({}) === 'same', 'as the game draws it, the line says so and nothing else');
  ok(keys({ gameLook: false }) === 'gameLook' && keys({ system: { name: 's', applied: false, preview: true } }) === 'preview' && keys({ system: { name: 's', applied: false, preview: false } }) === 'unapplied', 'Draw as the game does off, and a system previewed or not applied, are said');
  ok(keys({ fov: 110 }) === 'fov' && F.frameNotes({ ...base, fov: 110 })[0].text.includes('2.5 times smaller') && keys({ fov: 60.4 }) === 'same', 'a field of view other than the game\'s is said with how much smaller the bodies look (a slider\'s half step is not)');
  ok(keys({ live: false }) === 'clock' && keys({ held: 'tatooine-noon', fov: 110, live: false }) === 'held', 'the clock moved off now is said; a frame of the game\'s held is the game\'s whole');
  // (the checker's mends) under SWG's sky the hour is the page's own slider whether it moved or not, and never said to be the
  // game's; the field is the game's start unless a frame of the game's brought his own setting
  const own = F.frameNotes({ ...base, system: null, ownHour: true, world: 'Tatooine' });
  ok(own.length === 1 && own[0].key === 'clock' && own[0].text.includes("this page's own slider") && keys({ system: null, ownHour: true, live: false }) === 'clock' && keys({ held: 'tatooine-noon', ownHour: true }) === 'held', "under SWG's sky the line says the hour is the page's own (one clause, moved or not) and never that it is the game's; a frame held is the game's");
  const startSame = F.frameNotes({ ...base, gameKnown: false })[0];
  const startFov = F.frameNotes({ ...base, gameKnown: false, fov: 110 })[0];
  ok(startSame.key === 'same' && startSame.text.includes("the game's start") && startFov.text.includes("the game's start") && !F.frameNotes(base)[0].text.includes("the game's start") && F.fovHandedOver({ camera: { fov: 75 } }) && !F.fovHandedOver(null) && !F.fovHandedOver({ camera: { fov: 'x' } }), "with no frame handed over the game's field is said to be its start, which his setting may have moved");
  ok(APP.includes('    live: !!state.live,\n') && APP.includes('    ownHour: !clockModel(),\n') && APP.includes('    gameKnown: fovHandedOver(gameLook?.match),\n') && !APP.includes('live: !!state.live || !clockModel()'), "the page hands the line its own hour under SWG's sky and whether the field came with a frame");
  ok(APP.includes("in this view${held.applied ? ' and in the game' : ''}: move them above") && APP.includes('which the game draws until you apply the system.'), "the words over a held place say \"and in the game\" only where the system is applied");
  // the page and the place view use them
  ok(/const held = this\.gameLook\?\.on \? gameFov\(this\.gameLook\.match\) : null;\n\s+const a = groundAim\(pitch, size, shown, held\);/.test(PV) && !/\bthis\.aim(At)?\(/.test(PV) && APP.includes("if (w) placeView.aimAt(w.dir, at?.b.kind === 'belt' ? 24 : w.size, w.up && !(w.slot && w.height < 0));") && APP.includes('  if (aim) turnToPick();\n  placeView.frame(state.clock);'), "the place view's aim from the ground holds the game's field drawn as the game does, and the page alone asks for it, for every pick it opens on");
  ok(APP.includes("if (ground) { renderSkyRule(place.zone); renderGameFrame(place.zone); }") && APP.includes('const notes = frameNotes({') && read('viewer/index.html').includes('id="gameFrame"'), "the page's line is drawn with the place bar");
  ok(APP.includes('const held = p.space ? null : systemHolds(p);\n  if (!held) num(\'size\', \'Size\'') && APP.includes("if (held && held.applied) {\n    panel.append(el('p', { class: 'note', text: `${heldWords} Its own size, yaw and pitch are SWG's rule's"), "a body the world's system holds has one size dial, the system's: the place's own stands down, and its direction's where the system is applied");
  const SY = (await import('../../../src/sky/system/system.js')) as unknown as { cleanSystem: (s: unknown) => { bodies: { id: string; places: string[]; size: number | null; sizes?: Record<string, number> }[] }; compileSystem: (...a: unknown[]) => { items: { body: number }[]; sys: { bodies: { id: string }[] }; itemSize: Float64Array }; kindSize: (k: string) => number };
  /** The size Lok's sky draws Khons at: in a place of SWG's 12 degrees wide or in none, with its own size and the one it has from Lok. */
  const sizeOfKhons = (place: boolean, size: number | null, fromLok: number | null) => {
    const sys = SY.cleanSystem(JSON.parse(JSON.stringify(draftSystem('karthakk'))));
    const b = sys.bodies.find((x) => x.id === 'khons')!;
    b.places = place ? ['lok:moon'] : [];
    b.size = size;
    b.sizes = fromLok === null ? {} : { lok: fromLok };
    const M = SY.compileSystem(sys, () => 12, () => false, { world: 'lok', placeExists: () => true });
    return M.itemSize[M.items.findIndex((it) => M.sys.bodies[it.body].id === 'khons')];
  };
  ok(sizeOfKhons(true, 5, 3) === 3 && sizeOfKhons(true, 5, null) === 12 && sizeOfKhons(false, 5, null) === 5 && sizeOfKhons(false, null, null) === SY.kindSize('moon'), "the size a system gives from a world wins over the place's, that over the body's own elsewhere, and a body with none has its kind's");
  ok(APP.includes("value: at?.j >= 0 ? M.itemSize[at.j] : own, own, onSet, title,") && APP.includes("value: b.size ?? kindSize(b.kind), own: b.size ?? null });"), 'and a size dial shows the size the sky draws, set or not, its arrow dim where nothing is set');
}

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
