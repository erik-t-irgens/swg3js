// A stand-in for everything the warm-up (`src/core/gpu/patchWarm.ts`) leans on, for the suites that measure its turns: a
// renderer that records what it is asked to build and spends a set time at each step, a clock that only that work moves, and
// the page's own line of tasks (the warm-up's messages to itself, the loading screen's frames, the pipelines landing), so a
// turn of the main thread is a thing that can be counted and timed to the hundredth of a millisecond, the same every run.
// Not a test itself. Whichever `patchWarm.ts` is measured (today's, the base's out of git, one with a fault planted in it) must
// be imported after `standIn()` is called: the module makes its message channel as it loads.
import * as THREE from 'three';

export type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What each step of the warm-up costs on the stand-in's clock, ms. */
export interface StandCosts {
  /** One whole walk of the scene a listing is made against (three gathers its lights so). */
  sceneWalk: number;
  /** One item's build. */
  build: number;
  /** A message to itself, arrival to arrival. */
  message: number;
  /** How long a pipeline takes to land once asked for, off the thread. */
  land: number;
  /** A frame drawn between two tasks, and how far apart they are due; `every` nought draws none. */
  frame: number;
  every: number;
}

export interface Turn {
  ms: number;
  /** What was built in it, in order. */
  built: THREE.Object3D[];
}

export interface Built {
  object: THREE.Object3D;
  material: THREE.Material;
  scene: THREE.Object3D;
  /** The turn it was built in, by its number. */
  turn: number;
  /** The target it was listed under, and how many renders deep (three keeps a render context for each depth). */
  target: unknown;
  depth: number;
}

/** The stand-in page and renderer. One a suite: it takes the globals `performance.now` and `MessageChannel` over. */
export interface Stand {
  costs: StandCosts;
  renderer: Any;
  /** Three's own compile as far as the warm-up uses it: the lights of the scene gathered, then what the camera sees listed. */
  native: (root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Object3D | null) => Promise<void>;
  now(): number;
  /** Moves the clock: what a caller's own work costs. */
  spend(ms: number): void;
  turns: Turn[];
  built: Built[];
  /** Whole walks of a scene since the last `reset`, and the lights the last listing gathered, in order. */
  walks: number;
  lights: THREE.Object3D[];
  /** One task run as a turn of its own (an event, a timer, a frame's update): everything it settles is in it. */
  task(fn: () => void): Promise<Turn>;
  /** Runs the line of tasks until `until` answers true or nothing is left, at most `most` tasks. */
  run(until?: () => boolean, most?: number): Promise<void>;
  /** Forgets every turn, build and walk so far; the clock runs on. */
  reset(): void;
  /** What happens at each build, for a case of its own (a throw, a disposal). */
  onBuild: ((object: THREE.Object3D) => void) | null;
  /** The longest turn since the last `reset`. */
  longest(): number;
}

const setImmediateOf = globalThis.setImmediate;
/** Everything the task just run settled is over once this answers (node empties its microtasks before it). */
const settled = (): Promise<void> => new Promise((r) => setImmediateOf(() => r()));

export function standIn(costs: Partial<StandCosts> = {}): Stand {
  let clock = 1000;
  const line: (() => void)[] = [];
  const landing: { at: number; res: () => void }[] = [];
  let nextFrame = 0;
  performance.now = () => clock;
  class StandChannel {
    port1: { onmessage: (() => void) | null } = { onmessage: null };
    port2 = {
      postMessage: (): void => {
        line.push(() => {
          clock += stand.costs.message;
          this.port1.onmessage?.();
        });
      },
    };
  }
  (globalThis as Any).MessageChannel = StandChannel;
  // Every walk of a whole scene is counted and paid for where it is really made, whoever makes it.
  const walkVisible = THREE.Object3D.prototype.traverseVisible;
  THREE.Object3D.prototype.traverseVisible = function (this: Any, cb: (o: THREE.Object3D) => void): void {
    if (this.isScene) {
      stand.walks++;
      clock += stand.costs.sceneWalk;
    }
    walkVisible.call(this, cb);
  };

  // One a target and depth of nested renders, as three keeps them.
  const ctxs = new Map<string, Any>();
  const ctxOf = (target: unknown, depth: number): Any => {
    const key = `${idOf(target as object | null)}:${depth}`;
    return ctxs.get(key) ?? ctxs.set(key, { id: ctxs.size + 1, target, depth, textures: null, depthTexture: null }).get(key);
  };
  const objects = new Map<string, Any>();
  const pipelines = new Map<string, object>();
  /** What three keeps of each render object: its pipeline, once it has been asked for. */
  const kept = new WeakMap<object, { pipeline?: object }>();
  const keptOf = (ro: object): { pipeline?: object } => kept.get(ro) ?? kept.set(ro, {}).get(ro)!;
  const ids = new WeakMap<object, number>();
  let made = 0;
  const idOf = (o: object | null): number => (o === null ? 0 : (ids.get(o) ?? ids.set(o, ++made).get(o)!));
  const renderer: Any = {
    _renderTarget: null,
    _currentRenderContext: null,
    _currentSourceMaterial: null,
    depth: true,
    stencil: true,
    _callDepth: -1,
    shadowMap: { enabled: false },
    getRenderTarget: () => renderer._renderTarget,
    setRenderTarget: (t: unknown) => {
      renderer._renderTarget = t;
    },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    _createObjectPipeline: null,
    _objects: {
      get: (object: THREE.Object3D, material: THREE.Material, scene: THREE.Object3D, _camera: unknown, _lights: unknown, context: Any) => {
        const key = `${idOf(object)}:${idOf(material)}:${idOf(scene)}:${context?.id}`;
        return objects.get(key) ?? objects.set(key, { object, material, scene, context, initialCacheKey: 1, getNodeBuilderState() {}, getCacheKey: () => 1, drawRange: null, group: null }).get(key);
      },
    },
    _geometries: { updateForRender() {} },
    _nodes: { updateForRender() {} },
    // A render object's own buffers and bindings, the last thing made before its pipeline is asked for: a build is counted and paid for here.
    _bindings: {
      updateForRender: (ro: Any) => {
        stand.onBuild?.(ro.object);
        clock += stand.costs.build;
        stand.built.push({ object: ro.object, material: ro.material, scene: ro.scene, turn: stand.turns.length, target: ro.context.target, depth: ro.context.depth });
        now.built.push(ro.object);
      },
    },
    _pipelines: {
      get: keptOf,
      getForRender: (ro: Any, promises: Promise<unknown>[]) => {
        // One pipeline a material, scene and context, as three keeps them: asked for once, found after, landed or not.
        const key = `${idOf(ro.material)}:${idOf(ro.scene)}:${ro.context?.id}`;
        if (!pipelines.has(key)) {
          pipelines.set(key, {});
          promises.push(new Promise<void>((res) => landing.push({ at: clock + stand.costs.land, res })));
        }
        return (keptOf(ro).pipeline = pipelines.get(key));
      },
    },
    backend: { createRenderPipeline: () => undefined },
  };

  let now: Turn = { ms: 0, built: [] };
  const stand: Stand = {
    costs: { sceneWalk: 0.05, build: 0.1, message: 0.01, land: 5, frame: 0, every: 0, ...costs },
    renderer,
    native: (root, camera, scene) => {
      // One render deeper than whatever it is called from, as three's own compile and its renders are.
      renderer._currentRenderContext = ctxOf(renderer._renderTarget, renderer._callDepth + 1);
      const listed: Any[] = [];
      // Three's own walk: what is shown and in a layer the camera sees.
      const walk = (o: Any): void => {
        if (o.visible === false) return;
        if (o !== root && o.material && o.layers.test(camera.layers)) listed.push(o);
        for (const c of o.children) walk(c);
      };
      walk(root);
      if (scene !== null && (scene as Any) !== root) {
        stand.lights = [];
        scene.traverseVisible((o: Any) => {
          if (o.isLight && o.layers.test(camera.layers)) stand.lights.push(o);
        });
      }
      for (const o of listed) renderer._createObjectPipeline.call(renderer, o, (scene as Any)?.overrideMaterial ?? o.material, scene ?? root, camera, { id: 1 }, null, null, undefined);
      return Promise.resolve();
    },
    now: () => clock,
    spend: (ms) => {
      clock += ms;
    },
    turns: [],
    built: [],
    walks: 0,
    lights: [],
    onBuild: null,
    async task(fn) {
      now = { ms: 0, built: [] };
      const from = clock;
      fn();
      await settled();
      now.ms = clock - from;
      stand.turns.push(now);
      return now;
    },
    async run(until, most = 100000) {
      for (let n = 0; n < most; n++) {
        if (until?.()) return;
        const { frame, every } = stand.costs;
        // A frame due is drawn before the next task, as a browser puts it first.
        if (every > 0 && clock >= nextFrame) {
          nextFrame = clock + every;
          clock += frame;
        }
        const i = landing.findIndex((l) => l.at <= clock);
        if (i >= 0) {
          const l = landing.splice(i, 1)[0];
          await stand.task(l.res);
          continue;
        }
        const next = line.shift();
        if (next) {
          await stand.task(next);
          continue;
        }
        if (!landing.length) return;
        clock = Math.min(...landing.map((l) => l.at));
      }
      throw new Error(`the line of tasks never ended: ${most} run and still more`);
    },
    reset() {
      stand.turns = [];
      stand.built = [];
      stand.walks = 0;
    },
    longest: () => stand.turns.reduce((m, t) => Math.max(m, t.ms), 0),
  };
  return stand;
}

/** The game's own stand-in root (`World.rootOf`): it lists its objects by `traverse` and holds no children of its own. */
export function rootOf(objects: THREE.Object3D[]): THREE.Object3D {
  const root = new THREE.Object3D();
  root.traverse = (cb: (o: THREE.Object3D) => void) => {
    for (const o of objects) cb(o);
  };
  root.traverseVisible = () => {};
  return root;
}

/** A street: `n` meshes of `materials` materials in turn, hung in `scene`. */
export function street(scene: THREE.Object3D, n: number, materials: number, name = 'house'): THREE.Mesh[] {
  const mats = Array.from({ length: materials }, () => new THREE.MeshBasicMaterial());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
  return Array.from({ length: n }, (_, i) => {
    const m = new THREE.Mesh(g, mats[i % materials]);
    m.name = `${name} ${i}`;
    scene.add(m);
    return m;
  });
}
