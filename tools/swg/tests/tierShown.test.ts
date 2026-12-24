// A region's tier stands hidden until its programs are built, on the real streamer (`streamHarness.ts`) with each build
// answered by hand. Two rules hold it to that:
//  1. what is shown when a tier's build is answered is what was handed over for it: a thing put down while it was being
//     built waits for its own;
//  2. a place is ready (`World.readyAround`, what a jump's tunnel and the ultra cruise's stop wait for) when every tier in
//     range is shown and not when it is loaded, the queued programs still flushed first, the scene not walked at every poll,
//     and the wait still ended by its time.
// Each check is shown able to fail with a fault planted in the code it reads.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
// The harness first: it stands a stub in for the particle player before anything loads the streamer.
const { makeStreamer, THREE } = await import('./streamHarness.ts');
const { withFault } = await import('./atBase.ts');

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Any = any;
type H = Awaited<ReturnType<typeof makeStreamer>>;
const faulty = async (from: string, to: string): Promise<Any> => (await withFault<Any>('src/world/layoutStream.ts', from, to)).LayoutStreamer;

/** The streamer near its rock, every set it hands over to be built kept with what answers it. */
async function held(Streamer?: Any): Promise<{ h: H; sets: { meshes: THREE.Object3D[]; answer: () => void }[] }> {
  const h = await makeStreamer(undefined, Streamer ? { Streamer } : {});
  const sets: { meshes: THREE.Object3D[]; answer: () => void }[] = [];
  h.stream.prepare = (meshes: THREE.Object3D[]) => new Promise<void>((answer) => sets.push({ meshes: meshes.slice(), answer }));
  await h.settle(AT);
  return { h, sets };
}
const AT = { x: 60, z: 60 };
const shownOf = (h: H): THREE.Object3D[] => h.scene.children.filter((o) => (o as Any).isInstancedMesh && o.visible);

// ---- 1. A thing put down while its tier is being built. ----
{
  const put = async (Streamer?: Any): Promise<{ tier: boolean; early: boolean; late: boolean }> => {
    const { h, sets } = await held(Streamer);
    assert.equal(sets.length, 1, "the rock's tier is handed over to be built");
    assert.equal(shownOf(h).length, 0, 'and hidden till it is');
    // Filed in the rock's own tier by its size.
    void h.put('house', 'house', 40, 40, { radius: 40 });
    await h.settle(AT);
    assert.equal(sets.length, 2, 'the house is handed over on its own');
    const own = sets[1].meshes;
    const region = h.s.regions.get('0,0');
    assert.ok(own.every((m) => region.tiers[0].meshes.includes(m)), "and stands in the list of the rock's tier");
    sets[0].answer();
    await h.settle(AT);
    const tier = sets[0].meshes.every((m) => m.visible);
    const early = own.some((m) => m.visible);
    sets[1].answer();
    await h.settle(AT);
    return { tier, early, late: own.every((m) => m.visible) };
  };
  const is = await put();
  ok(is.tier && !is.early, "a tier's own meshes are shown when they are built, and what was put down meanwhile is not shown with them");
  ok(is.late, 'it is shown when its own are');
  const bad = await put(await faulty('for (const mesh of handed) this.reveal(mesh);', 'for (const mesh of loaded.meshes) this.reveal(mesh);'));
  ok(bad.early, 'the check catches a put-down thing shown before anything of it was built');
}

// ---- 2. When a place is ready. ----
{
  const world = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const start = world.indexOf('  private async waitReadyAround(');
  const text = world.slice(start, world.indexOf('\n  }\n', start) + 4);
  assert.ok(start > 0 && text.length > 400, 'the wait is found in world.ts');
  /** The world's own wait, over a world that is the streamer and nothing else of it; `from` and `to` a fault planted in it. */
  const waitOf = (from = '', to = ''): (new () => Any) => {
    assert.equal(from ? text.split(from).length : 2, 2, `the fault's place stands once: ${from}`);
    return new Function('document', `${stripTypeScriptTypes(`class W { ${from ? text.replace(from, to) : text} }`)}\nreturn W;`)({ hidden: false }) as new () => Any;
  };
  interface Told {
    /** Whether it had answered while a tier in range was still hidden. */
    early: boolean;
    answer: boolean | undefined;
    /** How often the scene was walked for its materials, over how many drawn frames. */
    walks: number;
    frames: number;
    flushes: number;
  }
  const wait = async (o: { W?: new () => Any; Streamer?: Any; queued?: boolean; never?: boolean; ms?: number } = {}): Promise<Told> => {
    const { h, sets } = await held(o.Streamer);
    const at = new THREE.Vector3(AT.x, 0, AT.z);
    assert.ok(h.stream.loadedAround(at.x, at.z) && shownOf(h).length === 0, 'the place is loaded and nothing of it is shown');
    const told: Told = { early: false, answer: undefined, walks: 0, frames: 0, flushes: 0 };
    const w = new (o.W ?? waitOf())();
    Object.assign(w, {
      layoutStream: h.stream,
      packStatus: 'ready',
      scene: h.scene,
      programs: { pending: o.queued ? 1 : 0 },
      adoptMaterials: () => (told.walks++, []),
      compileReady: async () => undefined,
      // The queue holds the tier's programs where the browser draws with WebGL: its flush is what shows the tier.
      flushQueue: async () => {
        told.flushes++;
        w.programs.pending = 0;
        for (const s of sets) s.answer();
      },
      nextFrame: async () => {
        told.frames++;
        await h.settle(AT, 1);
      },
    });
    const done = (w.waitReadyAround(at, o.ms ?? 60_000) as Promise<boolean>).then((r) => (told.answer = r));
    if (!o.queued && !o.never) {
      for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
      told.early = told.answer !== undefined;
      for (const s of sets) s.answer();
    }
    await done;
    if (told.answer) assert.ok(told.early || shownOf(h).length > 0, 'and what stands there is shown');
    return told;
  };
  const is = await wait();
  ok(!is.early && is.answer === true, 'a place whose tiers are loaded and hidden is not called ready, and is once they are shown');
  ok(is.frames > 10 && is.walks === 2, `the scene is walked ${is.walks} times over ${is.frames} frames of waiting: once loaded, once shown`);
  const queued = await wait({ queued: true });
  ok(queued.answer === true && queued.flushes === 1, 'programs still queued are flushed before anything is waited for, since a tier may be waiting on them');
  const never = await wait({ never: true, ms: 60 });
  ok(never.answer === false && never.frames > 0, 'and a tier that is never shown ends the wait at its time');
  const loadedOnly = await wait({ W: waitOf('if (shown) return true;', 'return true;') });
  ok(loadedOnly.early, 'the check catches a place called ready with its buildings hidden');
  const deaf = await wait({ Streamer: await faulty(' || (shown && !state.ready)) return false;', ') return false;') });
  ok(deaf.early, 'and a streamer that does not say so');
  const walker = await wait({ W: waitOf('if (shown || !swept || this.programs.pending) {', 'if (true) {') });
  ok(walker.walks > 10, `and the scene walked at every poll (${walker.walks} times)`);
}

console.log(`tierShown: ${checks} checks passed`);
