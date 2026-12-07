// The storm light gate (pass 3, row 24a's item 7; the brief `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`, with its stage 0
// changes): a storm layer's band reaches the ceiling, so every lit sample under it ran that layer's light steps for nought away from its
// storms. The slice's compute keeps a fourth page a layer, the gate's lane (`STORM_GATE_PAGE0`): one where some storm's cloud stands
// within the gate's reach of a texel. Where the lit sample reads it nought, a storm deck's light steps are skipped and a deck of its own
// is met by its own top. Every check runs the game's own code:
//   1. the gate's reach (`stormGateReachKept`) at the dials, every term the march's own;
//   2. the proof, through the slice's twin (`stormTexelKept`, the card's compute line for line): over storms stood growing, at the anvil's
//      coming, mature, raining out and lingering, every texel within the gate's reach of a texel any page of the slice holds over nought
//      (the core, the broad base, the ring of cumulus, the anvil's egg and the body under it, the life page's least allowance) reads a
//      lane of one, and the pages are the build before's to the bit (the wider loop works them only in their own cells); the two
//      mutations fail (the reach one far texel short; the anvil left out of the lane); what the lane leaves free;
//   3. the card's wiring as text where only the card holds it: the compute's page and loop, the march's read at the lit sample's own map
//      place handed on to its place, the calm twin with none, the console's switches.
//
// Run: node tools/swg/tests/cloudGate.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { CLOUD_LAYER_MAX } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { STORM_ONLY, STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { STORM_GATE, STORM_GATE_PAGE0, STORM_LIFE_PAGE0, STORM_SLICE_PAGES, STORM_SLICE_TEXEL, STORM_SLICE_U, TEXEL_GATE, TEXEL_IN, TEXEL_LIFE, TEXEL_OUT, TEXEL_TWO, stormSliceFrameInto, stormTexelKept } from '../../../src/sky/clouds/cloudStormSlice.ts';
import { STORM_STAND } from '../../../src/sky/clouds/cloudStormTable.ts';
import { CLOUD_IN, CLOUD_RUN, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { LIGHT_EXTRA, stormGateReachKept } from '../../../src/sky/clouds/cloudMarch.ts';
import { LIGHT_STEPS } from '../../../src/sky/clouds/cloudLight.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const r = CLOUD_RUN as Any;
const I = CLOUD_IN as Any;
const T = STORM_TUNE;
const TEX = STORM_SLICE_TEXEL;
CLOUD_SCALE[0] = 1;
I.tau = 1_796_000_000.5;
I.dayTime = 0.55;
I.camX = 100.5;
I.camY = 2000;
I.camZ = -300.25;
I.wFollow = 1;
r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: climateFor('dantooine', 5), groundY: 12.5, renderer: null });
r.holdLevel(0);
r.holdNow();
r.frame();

// ---------------------------------------------------------------------------------------------- 1. the reach
{
  stormGateReachKept();
  // The farthest a step reads along the light and across it: never under the reach (the far step's whole), the cone's end with its
  // kernel's spread, Ultra's eighth with its own.
  const kMost = Math.max(...LIGHT_STEPS.kernel.map((k) => Math.sqrt(k[0] * k[0] + k[1] * k[1] + k[2] * k[2])));
  const kx = LIGHT_EXTRA.kernel;
  const far = Math.max(1, LIGHT_STEPS.ends[LIGHT_STEPS.ends.length - 2] * (1 + kMost * CLOUD_LOOK.cone), LIGHT_EXTRA.end * (1 + Math.sqrt(kx[0] * kx[0] + kx[1] * kx[1] + kx[2] * kx[2]) * CLOUD_LOOK.cone));
  const span = CLOUD_TUNE.lightReach * far;
  const want = span * (1 + 2 * CLOUD_LOOK.lean) + 2 * Math.SQRT2 * CLOUD_LOOK.warp + 3 * TEX;
  ok(Math.abs(STORM_GATE[0] - want) < 1e-6 && STORM_GATE[1] === 0 && STORM_GATE[2] === 1, `the gate's reach at the dials is the steps' farthest (${span.toFixed(0)} m: the light's reach times ${far.toFixed(3)}) with the lean over twice that height, the warp's diagonal each way and three far texels (${STORM_GATE[0].toFixed(0)} m); no mutation in play`);
  const keep = CLOUD_TUNE.lightReach;
  CLOUD_TUNE.lightReach = keep * 2;
  stormGateReachKept();
  const twice = STORM_GATE[0];
  CLOUD_TUNE.lightReach = keep;
  CLOUD_SCALE[0] = 2;
  stormGateReachKept();
  const scaled = STORM_GATE[0];
  CLOUD_SCALE[0] = 1;
  stormGateReachKept();
  ok(Math.abs(twice - STORM_GATE[0] - span * (1 + 2 * CLOUD_LOOK.lean)) < 1e-6 && Math.abs(scaled - STORM_GATE[0] - span * (1 + 2 * CLOUD_LOOK.lean) - 2 * Math.SQRT2 * CLOUD_LOOK.warp) < 1e-6, 'a longer light reach and a larger cloud scale reach farther by their own terms (the texels are the map\'s, unscaled)');
  // A moved reach writes the slice whole at the next frame (no texel's lane another frame's).
  STORM_GATE[1] = TEX;
  r.frame();
  const moved = r.fullWant === true || r.fullWant === undefined;
  STORM_GATE[1] = 0;
  r.frame();
  ok(src('src/sky/clouds/cloudStormSlice.ts').includes('if (gr !== GATE_WAS[0] || STORM_GATE[2] !== GATE_WAS[1]) STORM_SLICE_MOVED[0] = 1;') && moved, 'a moved reach or anvil term writes the slice whole');
}

// ---------------------------------------------------------------------------------------------- 2. the proof through the twin
const HALF = 70;
const N = 2 * HALF + 1;
/** Every page's lanes and the gate's at the texels about the camera (i, j from -HALF to HALF), the low deck. */
const pagesAt = (): { allow: Float64Array; lane: Float64Array; pages: Float64Array; own: number } => {
  const allow = new Float64Array(N * N);
  const lane = new Float64Array(N * N);
  const pages = new Float64Array(N * N * 13);
  let own = -1;
  for (let j = -HALF; j <= HALF; j++) {
    for (let i = -HALF; i <= HALF; i++) {
      TEXEL_IN[0] = 0;
      TEXEL_IN[1] = (i + 0.5) * TEX;
      TEXEL_IN[2] = (j + 0.5) * TEX;
      stormTexelKept();
      const at = (j + HALF) * N + (i + HALF);
      allow[at] = Math.max(TEXEL_OUT[0], TEXEL_OUT[1], TEXEL_OUT[2], TEXEL_LIFE[3], TEXEL_TWO[0], TEXEL_TWO[1], Math.abs(TEXEL_TWO[2]), Math.abs(TEXEL_TWO[3]));
      lane[at] = TEXEL_GATE[0];
      own = TEXEL_GATE[1];
      for (let k = 0; k < 4; k++) {
        pages[at * 13 + k] = TEXEL_OUT[k];
        pages[at * 13 + 4 + k] = TEXEL_LIFE[k];
        pages[at * 13 + 8 + k] = TEXEL_TWO[k];
      }
    }
  }
  return { allow, lane, pages, own };
};
/** Texel pairs within `reach` metres, the first holding cloud, the second's lane nought: the gate would skip a step that meets cloud. */
const holes = (allow: Float64Array, lane: Float64Array, reach: number): number => {
  const n = Math.ceil(reach / TEX);
  let bad = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      if (!(allow[j * N + i] > 0)) continue;
      for (let b = Math.max(0, j - n); b <= Math.min(N - 1, j + n); b++) {
        for (let a = Math.max(0, i - n); a <= Math.min(N - 1, i + n); a++) {
          if ((a - i) * (a - i) * TEX * TEX + (b - j) * (b - j) * TEX * TEX > reach * reach) continue;
          if (!(lane[b * N + a] > 0)) bad++;
        }
      }
    }
  }
  return bad;
};
{
  const reach = STORM_GATE[0];
  // The storm's life: growing, the anvil coming in, mature, raining out, lingering (its own shares: the dials').
  const s = T.grow + T.rainOut + T.linger;
  const ages = [0.3 * (T.grow / s), 0.98 * (T.grow / s), (T.grow + 0.4 * T.rainOut) / s, (T.grow + 0.95 * T.rainOut) / s, (T.grow + T.rainOut + 0.6 * T.linger) / s];
  const rows: string[] = [];
  let anyAnvil = false;
  let worstHoles = 0;
  let pagesSame = true;
  let shortFails = 0;
  let anvilFails = 0;
  for (const age of ages) {
    cloudsDebug({ storm: { at: [I.camX + 3 * TEX, I.camZ - 2 * TEX], age } } as never);
    r.frame();
    STORM_GATE[1] = 0;
    STORM_GATE[2] = 1;
    stormSliceFrameInto(r.stackF, r.count);
    const P = pagesAt();
    // The pages as the loop of the build before works them: the same twin with the gate's reach nought (the wider loop then the
    // pages' own), every lane to the bit.
    const keep = STORM_GATE[0];
    STORM_GATE[0] = 0;
    stormSliceFrameInto(r.stackF, r.count);
    const P0 = pagesAt();
    STORM_GATE[0] = keep;
    for (let k = 0; k < P.pages.length; k++) if (P.pages[k] !== P0.pages[k]) pagesSame = false;
    const h = holes(P.allow, P.lane, reach);
    worstHoles = Math.max(worstHoles, h);
    let cloud = 0;
    let open = 0;
    let free = 0;
    let egg = 0;
    for (let k = 0; k < P.allow.length; k++) {
      if (P.allow[k] > 0) cloud++;
      if (P.lane[k] > 0) open++;
      else free++;
      if (P.pages[k * 13] > 0) egg++;
    }
    if (egg > 0) anyAnvil = true;
    // The mutations: the reach one far texel short, and the anvil left out of the lane.
    STORM_GATE[1] = TEX;
    stormSliceFrameInto(r.stackF, r.count);
    const S = pagesAt();
    STORM_GATE[1] = 0;
    STORM_GATE[2] = 0;
    stormSliceFrameInto(r.stackF, r.count);
    const A = pagesAt();
    STORM_GATE[2] = 1;
    stormSliceFrameInto(r.stackF, r.count);
    const hs = holes(S.allow, S.lane, reach);
    const ha = holes(A.allow, A.lane, reach);
    if (hs > 0) shortFails++;
    if (ha > 0) anvilFails++;
    rows.push(`age ${age.toFixed(3)}: ${cloud} texels hold cloud (${egg} under an egg), the lane ${open} open and ${free} free of ${N * N}; holes ${h}, one texel short ${hs}, the anvil left out ${ha}`);
  }
  for (const row of rows) console.log(`     ${row}`);
  ok(worstHoles === 0, `through the storm's life no texel within the gate's reach (${reach.toFixed(0)} m) of one holding cloud reads its lane nought: a skipped light step's cover reads nought (the brief's stricter rule), so the gated depth is the ungated`);
  ok(pagesSame, "the slice's own pages are the same to the bit whatever the gate's reach (its loop reads the table and writes only its lane)");
  ok(shortFails > 0, `the reach one far texel short leaves a hole at ${shortFails} of the ${ages.length} ages (the proof's first mutation fails)`);
  ok(anyAnvil && anvilFails > 0, `the anvil left out of the lane leaves a hole at ${anvilFails} of the ${ages.length} ages (the second; part 5's eggs reach past the round parts)`);
  // A deck of its own is met by its own top where its lane is nought; a storm deck is skipped (the flag the page carries).
  stormSliceFrameInto(r.stackF, r.count);
  texelOwn: {
    TEXEL_IN[0] = 0;
    TEXEL_IN[1] = 0.5 * TEX;
    TEXEL_IN[2] = 0.5 * TEX;
    stormTexelKept();
    ok(TEXEL_GATE[1] === (STORM_ONLY[0] > 0.5 ? 0 : 1) && STORM_SLICE_U[(2 * CLOUD_LAYER_MAX + 7) * 4 + 1] === TEXEL_GATE[1], `the page's second lane is one where the layer is a deck of its own (Dantooine's storm deck is its low deck: ${TEXEL_GATE[1]})`);
    break texelOwn;
  }
}

// ---------------------------------------------------------------------------------------------- 3. the card's wiring as text
{
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  const march = src('src/sky/clouds/cloudMarch.ts');
  const run = src('src/sky/clouds/cloudRun.ts');
  ok(STORM_SLICE_PAGES === 4 * CLOUD_LAYER_MAX && STORM_GATE_PAGE0 === 3 * CLOUD_LAYER_MAX && STORM_LIFE_PAGE0 === 2 * CLOUD_LAYER_MAX, 'the gate is a fourth page a layer after the life pages, the first three in their places');
  ok(/const rhoG = g0\.x\.add\(cG\.z\.mul\(a\.z\)\);/.test(gpu) && /Loop\(\{ start: loz, end: hiz, type: 'int', condition: '<=', name: 'scz' \}/.test(gpu) && /Loop\(\{ start: lox, end: hix, type: 'int', condition: '<=', name: 'scx' \}/.test(gpu) && /Loop\(\{ start: lozG, end: hizG, type: 'int', condition: '<=', name: 'sgz' \}/.test(gpu) && /Loop\(\{ start: loxG, end: hixG, type: 'int', condition: '<=', name: 'sgx' \}/.test(gpu) && !/If\(own/.test(gpu), "the slice's compute keeps the pages' loop as it was and walks the cells the gate's reach needs in a loop of its own after it (the twin's loops)");
  ok(/If\(pow\(gdx\.mul\(gdx\)\.add\(gdz\.mul\(gdz\)\), 0\.5\)\.lessThan\(g6\.w\), \(\) => \{\n\s*lane\.assign\(1\);/.test(gpu) && /If\(gta\.greaterThan\(0\)\.and\(cG\.w\.greaterThan\(0\.5\)\), \(\) => \{/.test(gpu) && /If\(gAl\.greaterThan\(gUp\.negate\(\)\.sub\(cG\.z\)\)\.and\(gAl\.lessThan\(gDown\.add\(cG\.z\)\)\)\.and\(abs\(gAc\)\.lessThan\(gR\.add\(cG\.z\)\)\), \(\) => \{/.test(gpu) && /storageTexture\(stormT, ivec2\(i, j\), vec4\(lane, cG\.y, 0, 0\)\)\.depth\(sl\.add\(STORM_GATE_PAGE0\)\);/.test(gpu), "the compute's lane is the twin's (the round parts within g6.w, the egg's box moved out by the reach once the storm has met its ceiling), written with the deck of its own's flag");
  ok(/stormGateAt: \(layer: Any, rel: Any\): Any => \{[\s\S]{0,200}?\.depth\(l\.add\(STORM_GATE_PAGE0\)\)\.level\(0\);/.test(gpu), 'the march reads the page through the same picture (no binding more)');
  // The march: in the storm programs, the lit sample's own map place read once, its gate tap, and the place handed that read.
  ok(/if \(R\.gate === true\) \{\n\s*const kitG = cutReadKit\(R, 'PC', lc\);\n\s*const mpG = cutReadAt\(R, kitG, 'PC', p, y, s0\);\n\s*readG = \{ kit: kitG, mp: mpG \};/.test(march) && /If\(hiP\.lessThan\(-0\.5\), \(\) => \{\n\s*const gv = vec4\(face\.stormGateAt\(lc, mpG\)\)\.toVar\('swgCloudPCGv'\);\n\s*If\(gv\.x\.lessThanEqual\(0\), \(\) => \{\n\s*gate\.assign\(select\(gv\.y\.greaterThan\(0\.5\)\.and\(y\.sub\(spanL\)\.lessThan\(rcP\.w\)\), float\(1\), float\(0\)\)\);/.test(march) && /if \(go !== null\) If\(go\.greaterThan\(0\.5\), layerLight\);\n\s*else layerLight\(\);/.test(march), "a storm layer's lit sample reads the gate at its own map place; nought skips a storm deck's steps and meets a deck of its own by its own top");
  ok(/const kit = read !== undefined \? read\.kit : cutReadKit\(R, t, li\);\n\s*const mp = read !== undefined \? read\.mp : cutReadAt\(R, kit, t, p, y, s0\);/.test(march) && march.includes("const pc = cutPlaceNodes(R, Q, 'PC', lc, p, y, s0, s1, hiP, readG);"), 'the place takes the read the gate took (no read twice), and builds its own as before where none is handed');
  ok(march.includes('anvil: v.calm !== true, gate: v.calm !== true && v.ungated !== true };'), 'the gate stands in every program drawn while a storm layer stands; the calm twin has none (its WGSL the build before\'s), and the programs probe builds the storm program without it (`ungated`)');
  ok(/stormGateReachKept\(\);\n\s*stormSliceFrameInto\(this\.stackF, this\.count\);/.test(run) && /STORM_GATE\[1\] = g\.short !== undefined \? Number\(g\.short\) \* STORM_SLICE_TEXEL : 0;/.test(run) && /STORM_GATE\[2\] = g\.anvil === false \? 0 : 1;/.test(run), "the run works the reach before the slice's numbers; the console's two mutations move the reach a whole number of texels and the anvil's term");
  const said = cloudsDebug({ gate: { short: 1 } } as never) as Any;
  const back = cloudsDebug({ gate: {} } as never) as Any;
  const bad = cloudsDebug({ gate: { short: -1 } } as never) as Any;
  ok(said.gate.short === TEX && back.gate.short === 0 && back.gate.anvil === true && Array.isArray(bad.said) && STORM_GATE[1] === 0, 'the console moves the mutations and puts them back, refusing a value no mutation is');
}

console.log(`cloudGate: ${checks} checks passed`);
