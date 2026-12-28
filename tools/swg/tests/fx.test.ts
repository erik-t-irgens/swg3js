// The effects registry, checked without a browser. Every effect's settings key, menu knob, place
// in the chain, shared products and cost budget live in one dependency-free list, so this is where
// two effects written apart are caught claiming the same key, the same place, or more milliseconds
// than the frame has. It also checks that a settings file saved before the effects had a registry
// of their own still means what it did.
import assert from 'node:assert/strict';
import { FX_DEFAULTS, FX_KNOBS, FX_LAYERS, FX_PASSES, FX_PRODUCTS, FX_TYPICAL_BUDGET_MS, FX_WATER_NEEDS_FULL, FX_WATER_NEEDS_HALF, fxPassDef, fxPassIndex, fxProductDef, isFxSettingKey, type FxProductId, type FxSettings } from '../../../src/core/fxRegistry.ts';
import { DEFAULT_SETTINGS, loadSettings, migrateSettings, saveSettings } from '../../../src/core/settings.ts';

let passed = 0;
const ok = (cond: boolean, msg: string) => {
  assert.ok(cond, msg);
  passed++;
  console.log(`ok   ${msg}`);
};

const defaultKeys = Object.keys(FX_DEFAULTS) as (keyof FxSettings)[];

// --- nothing is claimed twice ---

const passIds = FX_PASSES.map((p) => p.id);
ok(new Set(passIds).size === passIds.length, `${passIds.length} pass ids, all different`);
const productIds = FX_PRODUCTS.map((p) => p.id);
ok(new Set(productIds).size === productIds.length, `${productIds.length} product ids, all different`);
ok(new Set(defaultKeys).size === defaultKeys.length, `${defaultKeys.length} settings keys, all different`);

// --- every key has exactly one knob, and the knob matches the default ---

const knobKeys = FX_KNOBS.map((k) => k.key);
ok(new Set(knobKeys).size === knobKeys.length, 'no key has two knobs');
for (const key of defaultKeys) ok(knobKeys.includes(key), `the setting "${key}" has a knob`);
for (const key of knobKeys) ok(key in FX_DEFAULTS, `the knob "${key}" has a default`);

for (const knob of FX_KNOBS) {
  const value = FX_DEFAULTS[knob.key];
  if (knob.kind === 'toggle') ok(typeof value === 'boolean', `"${knob.key}" is a switch and its default is a yes or a no`);
  else ok(typeof value === 'number', `"${knob.key}" is a ${knob.kind} and its default is a number`);
  if (knob.kind === 'range') {
    ok(typeof knob.min === 'number' && typeof knob.max === 'number' && typeof knob.step === 'number', `"${knob.key}" states its range`);
    ok((value as number) >= knob.min! && (value as number) <= knob.max!, `"${knob.key}" default ${value} sits inside ${knob.min} to ${knob.max}`);
  }
  if (knob.kind === 'select') {
    ok(!!knob.options?.length, `"${knob.key}" states its choices`);
    ok(knob.options!.some((o) => o.value === value), `"${knob.key}" default ${value} is one of its choices`);
  }
  for (const req of knob.requires) {
    ok(req in FX_DEFAULTS, `"${knob.key}" waits on "${req}", which is a setting`);
    ok(typeof FX_DEFAULTS[req] === 'boolean', `"${knob.key}" waits on "${req}", which is a switch`);
  }
  if (knob.pass) ok(fxPassDef(knob.pass).id === knob.pass, `"${knob.key}" belongs to the pass "${knob.pass}"`);
  if (knob.product) ok(fxProductDef(knob.product).id === knob.product, `"${knob.key}" waits on the product "${knob.product}"`);
  ok(knob.label.length > 0 && knob.hint.length > 0, `"${knob.key}" has a name and a word of explanation`);
}

// --- the order of the chain ---

ok(FX_PASSES[0].id === 'sanitize', 'the first pass is the one that cleans the picture');
ok(FX_PASSES[0].required, 'and it is always drawn');

const STAGE_ORDER = { scene: 0, lens: 1, display: 2 };
let stage = 0;
for (const def of FX_PASSES) {
  const here = STAGE_ORDER[def.stage];
  ok(here >= stage, `"${def.id}" is a ${def.stage} pass and nothing has gone past that stage yet`);
  stage = here;
}

const required = FX_PASSES.filter((p) => p.required).map((p) => p.id);
ok(required.length === 2 && required.includes('sanitize') && required.includes('output'), 'exactly two passes are always drawn: the clean-up and the output');
const firstDisplay = FX_PASSES.find((p) => p.stage === 'display');
ok(firstDisplay?.id === 'output', 'the output pass is the first of the display passes, so tone mapping happens once and before anything that needs it');
for (const def of FX_PASSES) {
  if (def.canBeLast) ok(def.stage === 'display', `"${def.id}" may draw to the canvas, so it is a display pass`);
}
ok(FX_PASSES[FX_PASSES.length - 1].canBeLast, 'the last pass in the list can draw to the canvas');
for (const def of FX_PASSES) ok(fxPassIndex(def.id) === FX_PASSES.indexOf(def), `"${def.id}" is found at its own place`);

// A pass draws when any one of the settings it names is on, so each of them has to be a yes or a
// no: a strength among them would be a number the runner reads as "always on", and the pass's own
// switch would stop meaning anything.
for (const def of FX_PASSES) {
  for (const key of def.toggles) {
    ok(key in FX_DEFAULTS, `the pass "${def.id}" is turned on by "${key}", which is a setting`);
    ok(typeof FX_DEFAULTS[key] === 'boolean', `the pass "${def.id}" is turned on by "${key}", which is a switch`);
  }
}

// --- products ---

for (const def of FX_PASSES) for (const need of def.needs) ok(productIds.includes(need), `the pass "${def.id}" asks for "${need}", which is a product`);
FX_PRODUCTS.forEach((def, i) => {
  for (const need of def.needs) {
    const at = productIds.indexOf(need);
    ok(at >= 0 && at < i, `the product "${def.id}" is built from "${need}", which is computed before it`);
  }
  if (def.kind === 'geometry') ok(def.scale === 1, `the geometry product "${def.id}" is full size, since it shares the scene's depth`);
});
let seenGeometry = false;
for (const def of FX_PRODUCTS) {
  if (def.kind === 'geometry') seenGeometry = true;
  else ok(!seenGeometry, `the depth product "${def.id}" comes before every geometry product`);
}
for (const def of FX_PRODUCTS) {
  if (def.owner !== 'spine') ok(passIds.includes(def.owner), `the product "${def.id}" belongs to the pass "${def.owner}"`);
}
for (const def of FX_PRODUCTS) ok(def.targets === undefined || (Number.isInteger(def.targets) && def.targets >= 1 && def.targets <= 3), `the product "${def.id}" writes one to three colour targets`);

// --- the water reflections ---

{
  const row = fxPassDef('waterReflections');
  ok(row.needs.length === 2 && row.needs.includes('linearDepthHalf') && row.needs.includes('waterMask'), 'the water reflections read the half-resolution depth and the water mask, nothing else: the mask carries the surface normals');
  const either = new Set<FxProductId>([...FX_WATER_NEEDS_HALF, ...FX_WATER_NEEDS_FULL]);
  ok(either.size === row.needs.length && row.needs.every((n) => either.has(n)), 'what the pass asks for at half and at full resolution adds up to exactly its row');
  ok(FX_WATER_NEEDS_HALF.every((n) => row.needs.includes(n)) && FX_WATER_NEEDS_FULL.every((n) => row.needs.includes(n)), 'and each resolution asks for part of the row');
  ok(!FX_WATER_NEEDS_FULL.includes('linearDepthHalf'), 'the full-resolution trace marches the scene depth itself, not the half-resolution copy');
  ok(row.live && !row.typical && !row.canBeLast && row.budgetMs === 0.6, 'the water reflections are written, 0.6 ms at most, not in the typical frame, and never last');
  const mask = fxProductDef('waterMask');
  ok(mask.kind === 'geometry' && mask.scale === 1 && mask.targets === 3 && mask.format === 'RGBA16F', 'the water mask is three full-size half-float targets sharing the scene depth: the surface, the environment term and the traced weight');
  ok(mask.owner === 'waterReflections' && mask.budgetMs === 0.3 && !mask.typical && mask.live, 'the water mask belongs to the reflections, costs 0.3 ms at most and is not in the typical frame');
  const on = FX_KNOBS.find((k) => k.key === 'waterReflections');
  ok(on?.kind === 'toggle' && on.pass === 'waterReflections' && FX_DEFAULTS.waterReflections === true && on.requires.join() === 'effects', 'water reflections are a switch under Effects, on by default');
  const res = FX_KNOBS.find((k) => k.key === 'waterReflectionResolution');
  ok(res?.kind === 'select' && res.pass === 'waterReflections' && FX_DEFAULTS.waterReflectionResolution === 0.5, 'their resolution is a choice, half by default');
  ok(res!.options!.map((o) => o.value).join() === '0.5,1' && res!.requires.join() === 'effects,waterReflections', 'of half or full, greyed while the reflections are off');
}

// --- the heat haze ---

{
  const heat = fxProductDef('heat');
  ok(heat.kind === 'depth' && heat.scale === 0.5 && heat.format === 'RGBA16F' && heat.needs.join() === 'linearDepthHalf', 'the heat is a half-size half-float depth product built on the half-resolution depth');
  ok(FX_PRODUCTS.findIndex((d) => d.id === 'heat') > FX_PRODUCTS.findIndex((d) => d.id === 'linearDepthHalf'), 'the heat comes after the half-resolution depth it tests against');
  ok(heat.owner === 'heatHaze' && heat.budgetMs === 0.08 && !heat.typical && heat.live, 'the heat belongs to the haze, costs 0.08 ms at most and is not in the typical frame');
  const row = fxPassDef('heatHaze');
  ok(row.needs.join() === 'heat' && row.budgetMs === 0.16 && !row.canBeLast && row.live, 'the heat haze reads the heat, 0.16 ms at most, never last');
  ok(FX_LAYERS.heat === 30, 'the heat draws on layer 30');
}

// --- what a typical frame costs ---

/** Products a typical pass may ask for that are still not computed in a typical frame. */
const NOT_IN_A_TYPICAL_FRAME: Partial<Record<FxProductId, string>> = { waterMask: 'there is no water in view in a typical outdoor frame' };
let typical = 0;
for (const def of FX_PRODUCTS) if (def.typical) typical += def.budgetMs;
for (const def of FX_PASSES) if (def.typical) typical += def.budgetMs;
typical = Number(typical.toFixed(3));
ok(typical <= FX_TYPICAL_BUDGET_MS + 1e-6, `a typical frame's effects come to ${typical.toFixed(2)} ms, inside the ${FX_TYPICAL_BUDGET_MS.toFixed(2)} ms the frame allows`);
console.log(`     margin ${(FX_TYPICAL_BUDGET_MS - typical).toFixed(2)} ms`);
for (const def of FX_PASSES) {
  if (!def.typical) continue;
  for (const need of def.needs) {
    const product = fxProductDef(need);
    ok(product.typical || !!NOT_IN_A_TYPICAL_FRAME[need], `the typical pass "${def.id}" asks for "${need}", which is either counted or has a stated reason not to run`);
  }
}

// --- layers ---

for (const [name, layer] of Object.entries(FX_LAYERS)) {
  ok(Number.isInteger(layer), `the layer "${name}" is a whole number`);
  ok(layer >= 2 && layer <= 30, `the layer "${name}" is ${layer}, which is not the world (0), a building's rooms (1) or the actors (31)`);
}
const layerValues = Object.values(FX_LAYERS);
ok(new Set(layerValues).size === layerValues.length, `${layerValues.length} claimed layers, all different`);

// --- the effects' keys against the rest of the settings ---

const others = Object.keys(DEFAULT_SETTINGS).filter((k) => !isFxSettingKey(k));
for (const key of others) ok(!(key in FX_DEFAULTS), `the setting "${key}" is not an effects key as well`);
for (const key of defaultKeys) ok(isFxSettingKey(key), `"${key}" is recognised as an effects key`);
ok(others.length + defaultKeys.length === Object.keys(DEFAULT_SETTINGS).length, 'every setting is either an effects key or one of the rest, and none is both');

// --- a settings file saved before the effects had a registry ---

const moved = migrateSettings({ speedBlur: false, motionBlur: 0.5 });
assert.deepEqual(moved, { motionBlur: false, motionBlurStrength: 0.5 });
passed++;
console.log('ok   a kept "speed blur off, blur 0.5" becomes motion blur off at strength 0.5');
assert.deepEqual(migrateSettings({}), {});
passed++;
console.log('ok   nothing kept stays nothing');
const kept = migrateSettings({ bloom: true, speedBlur: false, motionBlur: 0.5, renderScale: 1.25 });
assert.deepEqual(kept, { bloom: true, motionBlur: false, motionBlurStrength: 0.5, renderScale: 1.25 });
passed++;
console.log('ok   everything else in a kept file is left alone');

// God rays off in a file from before the light shafts, which knew no strength beside it, says nothing of them; off since then stays off.
{
  ok(!('godRays' in migrateSettings({ godRays: false, bloom: true })) && migrateSettings({ godRays: false, rayStrength: 1 }).godRays === false, 'god rays off in a file with no strength of theirs is dropped, and kept in one that has it');
  const store = new Map<string, string>();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
  store.set('swg.settings', JSON.stringify({ godRays: false }));
  const s = loadSettings();
  const first = s.godRays;
  s.godRays = false;
  saveSettings(s);
  const again = loadSettings();
  ok(first === true && again.godRays === false && again.rayStrength === 1, 'so they start on for whoever had the old ones off, and switched off in the game they are off at the next start');
  if (had) Object.defineProperty(globalThis, 'localStorage', had);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
}

console.log(`\n${passed} checks passed`);
