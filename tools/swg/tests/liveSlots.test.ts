// A program's picture slots stay apart though they start on one picture (`LiveTexture`, `src/core/gpu/gpuGround.ts`). Three gives two
// nodes holding one picture as a program is built one binding for good, and most of the game's are built behind the first screen,
// over a stand-in a WebGL pass keeps in several slots at once. The game's own graphs, over the WebGL passes' own uniforms as those
// make them, built into WGSL by three's own builder (`wgslBuild.ts`):
//
//   1. slots over one picture: a binding each; every read of a slot, the slot's own after a sample of it too, goes to its binding
//   2. the ambient occlusion, half size and full: the sun's three shadow maps are three, each read alike (one in place of three put
//      the near map's shade on all ground past 16 m)
//   3. the sun's flare: its four cloud sheets are four, each sampled through a sampler (a sheet tiles, and one fetched texel by
//      texel is held at its edge)
//
// Run: node tools/swg/tests/liveSlots.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { fragmentOf, picturesOf, type BoundPicture } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// The WebGL passes carry parameter properties, which node's type stripping refuses: `src/` is loaded through the repository's own
// TypeScript, as `gpuSsao.test.ts` does.
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { LiveTexture, liveTexture } = await import(at('core/gpu/gpuGround.ts'));
const { chainMaterial, chainMesh } = await import(at('core/gpu/gpuChain.ts'));
const { SsaoPass } = await import(at('core/fx/ssao.ts'));
const { gtaoGraph, singleSampled } = await import(at('core/gpu/gpuSsao.ts'));
const { LensFlarePass } = await import(at('core/fx/lensFlare.ts'));
const { occlusionGraph } = await import(at('sky/night/gpuFlare.ts'));

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const said = (p: BoundPicture[]): string => p.map((x) => `${x.type}${x.sampler ? ' with a sampler' : ''}, ${x.loads} loads, ${x.samples} samples`).join('; ');
/** `build` with every slot known to three by the picture it holds, as three's own texture nodes are: what shows that a check can fail. */
const merged = (build: () => BoundPicture[]): BoundPicture[] => {
  LiveTexture.prototype.getUniformHash = function (this: Any): string {
    return this.value.uuid;
  };
  try {
    return build();
  } finally {
    delete LiveTexture.prototype.getUniformHash;
  }
};

// ---------------------------------------------------------------- 1. slots over one picture
{
  const { Fn, uv, vec4 } = TSL as Any;
  const picture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  picture.minFilter = picture.magFilter = THREE.LinearFilter;
  const slot = (): Any => liveTexture({ value: picture }, picture);
  const program = (fragment: () => Any): string => {
    const m = chainMaterial('liveSlots');
    m.fragmentNode = Fn(fragment)();
    return fragmentOf(chainMesh(m));
  };
  const [a, b, c] = [slot(), slot(), slot()];
  const three = picturesOf(program(() => vec4(a.sample(uv())).add(vec4(b.sample(uv()))).add(vec4(c.sample(uv()))).add(vec4(a.sample(uv().mul(2))))));
  ok(three.length === 3 && three.every((p) => p.sampler) && three.map((p) => p.samples).join() === '2,1,1', `three slots holding one picture are three bindings, a slot's two samples one (${said(three)})`);
  // Three files a slot that is never merged under its own name in the build, where its first sample may already stand.
  const own = program(() => vec4(a.sample(uv().mul(0.5))).add(vec4(a)));
  const reads = [...own.matchAll(/textureSample\( (\w+), \w+, (.+) \);/g)].map((m) => m[2]);
  ok(picturesOf(own).length === 1 && reads.length === 2 && reads[0].includes('0.5') && !reads[1].includes('0.5'), `a slot read itself after a sample of it is read at its own place, through the one binding (${reads.join(' and ')})`);
}

// ---------------------------------------------------------------- 2. the ambient occlusion
{
  const pass = new SsaoPass({ hasProduct: () => false, createRegionTarget: () => new THREE.WebGLRenderTarget(1, 1) } as never) as Any;
  // As the WebGPU pass holds its stand-in (`gpuSsaoPass.ts`).
  singleSampled(pass.noShadow);
  const maps = ['tShadow0', 'tShadow1', 'tShadow2'] as const;
  ok(maps.every((n) => pass.gU[n].value === pass.noShadow), 'the WebGL occlusion holds one stand-in in all three shadow slots until there are cascades (what the program is built over)');
  for (const full of [false, true]) {
    const g = gtaoGraph({ gU: pass.gU, bU: pass.bU, aU: pass.aU, pU: pass.pU }, full, true, THREE.FloatType);
    const what = `the occlusion at ${full ? 'full' : 'half'} size`;
    // The scene's depth is a depth picture too, at full size, and has no sampler.
    const shadows = (): BoundPicture[] => picturesOf(fragmentOf(g.mesh)).filter((p) => p.type === 'texture_depth_2d' && p.sampler);
    const s = shadows();
    ok(s.length === 3 && s[0].loads > 0 && s.every((p) => p.loads === s[0].loads), `${what} binds the sun's three shadow maps, each read ${s[0]?.loads} times`);
    const one = merged(shadows);
    ok(one.length === 1 && one[0].loads === 3 * s[0].loads, `the check catches ${what} with its slots left to three: one map, read ${one[0]?.loads} times`);
  }
}

// ---------------------------------------------------------------- 3. the sun's flare
{
  const pass = new LensFlarePass({ initRenderTarget() {}, capabilities: { reversedDepthBuffer: true } } as never) as Any;
  const u = pass.occMaterial.uniforms as Record<string, { value: Any }>;
  const names = ['tCloud0', 'tCloud1', 'tCloud2', 'tCloud3'] as const;
  const standIn = u.tCloud0.value as THREE.Texture;
  ok(names.every((n) => u[n].value === standIn), 'the WebGL flare holds one stand-in in all four cloud slots until there are sheets');
  const g = occlusionGraph(u, true);
  /** The picture each sheet's cover is read out of, in order. */
  const sheets = (): BoundPicture[] => {
    const text = fragmentOf(g.mesh);
    const all = picturesOf(text);
    return [0, 1, 2, 3].map((k) => {
      const from = new RegExp(`swgFlareCloud${k} = (\\w+)\\.w;`).exec(text)![1];
      const name = new RegExp(`\\b${from} = texture\\w+\\( (\\w+)\\b`).exec(text)![1];
      return all.find((p) => p.name === name)!;
    });
  };
  const apart = (p: BoundPicture[]): number => new Set(p.map((x) => x.name)).size;
  const s = sheets();
  ok(apart(s) === 4, "the flare's four cloud sheets are read out of four pictures");
  ok(s.every((p) => p.sampler && p.samples === 1 && p.loads === 0), 'each through a sampler, so a sheet tiles and is filtered');
  ok(apart(merged(sheets)) === 1,'the check catches the slots left to three: one sheet read four times');
  standIn.minFilter = standIn.magFilter = THREE.NearestFilter;
  const nearest = sheets();
  standIn.minFilter = standIn.magFilter = THREE.LinearFilter;
  ok(nearest.every((p) => !p.sampler && p.loads === 1), 'and a stand-in filtered nearest both ways: every sheet fetched texel by texel, with no sampler');
}

console.log(`\nliveSlots: ${checks} checks passed`);
