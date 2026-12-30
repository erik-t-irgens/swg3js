// The clouds' consolidation, C1.1: every program three holds counted a stage against the device's limits, and the clouds stood down
// where one of theirs failed on the card.
//
// What is read: three's own pipeline cache (`renderer._pipelines.caches`, a map of every pipeline it made), each pipeline's stages
// (`vertexProgram` and `fragmentProgram`, or a compute's `computeProgram`), each stage's WGSL as three built it (`code`), and whether
// the card refused it (`backend.get(pipeline).error`, which three's `WebGPUPipelineUtils.createRenderPipeline` and
// `createComputePipeline` set where the device's error scope caught a failure, and which `WebGPUBackend.draw` and `compute` then step
// over without a word). A render stage carries its material's name (the clouds' `fx.gpu.clouds.*`). A compute's carries its node's
// name, but a named compute node writes its name into its program (`// flow -> name`), so the clouds' computes are left unnamed and
// marked instead (`markCloudComputes`): each census finds a marked node's pipeline in three's own map of them (`renderer._pipelines`,
// a `DataMap` whose `data` is a WeakMap of node to `{ pipeline }`, set by `Pipelines.getForCompute`) and names its stage in the rows
// alone. Since small fixes 2 the haze's and the eye's computes are marked the same way (`markComputes`), and the frame report's compute
// lines read every mark by node (`computeName`). A compute's text is read the same way, from the cache: `renderer.debug.getShaderAsync` builds render objects alone. The
// pinned methods are in `patchTable.ts` (the warm-up's).
//
// When: once a loading screen's programs are built (`world.ts`, behind the screen), and each time the clouds' own programs land. Never
// in a frame: the census walks a map and makes its rows.

/** A stage's bindings: sampled textures, samplers, storage buffers, storage textures, uniform buffers. */
export interface BindingCount {
  tex: number;
  smp: number;
  sbuf: number;
  stex: number;
  ubuf: number;
}

/**
 * The bindings a stage's WGSL declares (three writes each at module scope: `@binding(n) @group(g) var NAME : TYPE;`,
 * `var<storage, …> NAME : …`, `var<uniform> NAME : …`), each the layout's entry for that stage. A function's own `var` holds no
 * texture or sampler and no address space of a binding's, so it counts as nothing.
 */
export function countBindings(wgsl: string): BindingCount {
  const out: BindingCount = { tex: 0, smp: 0, sbuf: 0, stex: 0, ubuf: 0 };
  for (const m of wgsl.matchAll(/\bvar(<[^>]*>)?\s+([A-Za-z0-9_]+)\s*:\s*([A-Za-z0-9_]+)/g)) {
    const q = (m[1] ?? '').replace(/\s/g, '');
    const ty = m[3];
    if (q.startsWith('<storage')) out.sbuf++;
    else if (q.startsWith('<uniform')) out.ubuf++;
    else if (q.length > 0) continue;
    else if (ty.startsWith('texture_storage')) out.stex++;
    else if (ty.startsWith('texture_')) out.tex++;
    else if (ty === 'sampler' || ty === 'sampler_comparison') out.smp++;
  }
  return out;
}

/** One stage of one program as counted. */
export interface CensusRow extends BindingCount {
  /** The material's name (a render stage), or a marked compute's (`markCloudComputes`), or its node's ('' where it has none). */
  name: string;
  stage: string;
  /**
   * The program's own name: its fragment stage's (a render pipeline's) or its compute's. three keeps one stage object a text and names it
   * after the first material that made it, so a vertex stage another program shares carries that first material's name: the program's
   * is its fragment's.
   */
  program: string;
  /** The card refused the program (three's `error` on its pipeline). */
  failed: boolean;
  /** Which of the stage's limits it stands at or over ('tex', 'smp', 'sbuf'). */
  at: string[];
}

/** The limits a stage is held to (the device's own). */
export interface StageLimits {
  tex: number;
  smp: number;
  sbuf: number;
}

/** The clouds' programs by name: their materials' and their computes'. */
export const CLOUD_PROGRAM = 'fx.gpu.clouds';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Each stage's count, kept by its stage object. */
const COUNTED = new WeakMap<object, BindingCount>();

/**
 * Every program three holds, a row a stage (`renderer._pipelines.caches`), each against `limits`; a program three has not yet made (its
 * stage not there) is not counted. Allocates its rows: never in a frame.
 */
export function programCensus(renderer: Any, limits: StageLimits): CensusRow[] {
  const rows: CensusRow[] = [];
  const caches: Map<unknown, Any> | undefined = renderer?._pipelines?.caches;
  if (!caches) return rows;
  nameMarkedStages(renderer);
  const be = renderer.backend;
  for (const p of caches.values()) {
    const failed = be?.get?.(p)?.error === true;
    const stages = p?.isComputePipeline === true ? [p.computeProgram] : [p?.vertexProgram, p?.fragmentProgram];
    const own = stages[stages.length - 1];
    const program = own ? stageName(own) : '';
    for (const s of stages) {
      if (!s || typeof s.code !== 'string') continue;
      // (Counted once a stage: three keeps one stage object a text, so a later census reads the count it made.)
      let c = COUNTED.get(s);
      if (c === undefined) {
        c = countBindings(s.code);
        COUNTED.set(s, c);
      }
      const at: string[] = [];
      if (c.tex >= limits.tex) at.push('tex');
      if (c.smp >= limits.smp) at.push('smp');
      if (c.sbuf >= limits.sbuf) at.push('sbuf');
      rows.push({ name: stageName(s), stage: String(s.stage ?? ''), program, failed, at, ...c });
    }
  }
  return rows;
}

/** A stage's name: its own (a material's), else a marked compute's, else ''. */
function stageName(s: Any): string {
  const own = typeof s.name === 'string' ? s.name : '';
  return own || (MARKED_STAGE.get(s) ?? '');
}

/** A row in words: its name and stage, its counts against the limits. */
export function rowWords(r: CensusRow, limits: StageLimits): string {
  return `${r.name || '(unnamed)'} ${r.stage}: ${r.tex} of ${limits.tex} textures, ${r.smp} of ${limits.smp} samplers, ${r.sbuf} of ${limits.sbuf} storage buffers`;
}

/**
 * The census's record (`__debug.gpu().bindings`, beside the device's limits counted against): how many programs and stages, the most of
 * each a stage holds, every stage at or over a limit (named: a lit program there is said loudly and nothing else is done), every failed
 * program.
 */
export const BINDING_CENSUS = {
  runs: 0,
  stages: 0,
  most: { tex: 0, smp: 0, sbuf: 0 },
  atLimit: [] as string[],
  failed: [] as string[],
  /** Every stage already said in the console (said once each). */
  said: new Set<string>(),
};

/**
 * The census run (behind a loading screen, or as the clouds' programs land): the record rewritten, and each stage newly at or over a
 * limit, and each newly failed, said once in the console. Answers the rows.
 */
export function runCensus(renderer: Any, limits: StageLimits, log: (s: string) => void = (s) => console.warn(s)): CensusRow[] {
  const rows = programCensus(renderer, limits);
  const C = BINDING_CENSUS;
  C.runs++;
  C.stages = rows.length;
  C.most = { tex: 0, smp: 0, sbuf: 0 };
  C.atLimit = [];
  C.failed = [];
  for (const r of rows) {
    if (r.tex > C.most.tex) C.most.tex = r.tex;
    if (r.smp > C.most.smp) C.most.smp = r.smp;
    if (r.sbuf > C.most.sbuf) C.most.sbuf = r.sbuf;
    if (r.failed) {
      const words = rowWords(r, limits);
      C.failed.push(words);
      // (The clouds' own, and a hero storm's among them, say theirs in one line as they stand down, CLOUD_GUARD.)
      if (!r.program.startsWith(CLOUD_PROGRAM) && !C.said.has(`failed ${words}`)) {
        C.said.add(`failed ${words}`);
        log(`[gpu] a program failed on the card: ${words}`);
      }
    } else if (r.at.length > 0) {
      const words = rowWords(r, limits);
      C.atLimit.push(words);
      if (!C.said.has(`at ${words}`)) {
        C.said.add(`at ${words}`);
        // (A stage over a limit is already refused, but three's error scope answers after the census can first see it, so it is not
        // yet marked failed: said as over, never as one binding short of failing.)
        const over = r.tex > limits.tex || r.smp > limits.smp || r.sbuf > limits.sbuf;
        log(
          over
            ? `[gpu] a program stands over a stage's limit (${r.at.join(', ')}; the card refuses it, and three marks it failed a moment later): ${words}`
            : `[gpu] a program stands at a stage's limit (${r.at.join(', ')}; one more binding and it fails on this card): ${words}`,
        );
      }
    }
  }
  return rows;
}

/** The compute nodes as marked, each held weakly with its name (the clouds' `fx.gpu.clouds.<part>`, the others' in `COMPUTE_MARKS`). */
const MARKED: { node: WeakRef<object>; name: string }[] = [];
/** Each marked node's name, by node: what the census and the frame report call it. */
const MARKED_NAME = new WeakMap<object, string>();
/** Each marked node's stage as the last census found it, by stage: the rows' name for it. */
const MARKED_STAGE = new WeakMap<object, string>();

/**
 * The computes' marks beside the clouds' (small fixes 2, item 3): the haze volume's and the eye's three, so the frame report times
 * each by name (`gpu.compute`, the haze's apart). Never under the clouds' prefix: `cloudFailures` stands the clouds down on a failed
 * program named `fx.gpu.clouds…`, and a haze's failure is not theirs.
 */
export const COMPUTE_MARKS = { haze: 'fx.gpu.air.haze', eyeCount: 'fx.gpu.eye.count', eyeAdapt: 'fx.gpu.eye.adapt', eyeRoll: 'fx.gpu.eye.roll' } as const;

/**
 * Computes marked before their pipelines are made, so the census and the frame report know them by `name`. Not named: three writes a
 * compute node's name into its program (`// flow -> name`, `WGSLNodeBuilder`), which would make every one of their programs' text
 * differ from the build before; a mark is kept beside the program, never in it. Each node is marked once (its first mark stands); a node
 * let go is forgotten.
 */
export function markComputes(nodes: readonly Any[], name: string): void {
  for (const n of nodes) {
    if (!n || typeof n !== 'object' || MARKED_NAME.has(n)) continue;
    MARKED_NAME.set(n, name);
    MARKED.push({ node: new WeakRef(n), name });
  }
}

/** The clouds' computes marked (`fx.gpu.clouds.<part>`): what `cloudFailures` reads as theirs. */
export function markCloudComputes(nodes: readonly Any[], part: string): void {
  markComputes(nodes, `${CLOUD_PROGRAM}.${part}`);
}

/**
 * A dispatch's name for the frame report: each node's mark, else its own name (a node some other code named), else `unnamed #<id>`;
 * a dispatch of a list joins them by `+` in their order, a name its nodes share said once with their count (`fx.gpu.clouds.map x4`).
 * Read only while a report asks.
 */
export function computeName(nodes: Any): string {
  const list: Any[] = Array.isArray(nodes) ? nodes : [nodes];
  const counts = new Map<string, number>();
  for (const n of list) {
    const mark = n && typeof n === 'object' ? MARKED_NAME.get(n) : undefined;
    const name = mark || (n && typeof n.name === 'string' && n.name ? n.name : `unnamed #${n?.id ?? '?'}`);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, k]) => (k > 1 ? `${name} x${k}` : name)).join(' + ');
}

/** Each marked node's pipeline found in three's own map (`_pipelines.data`, a WeakMap, read without adding to it), its stage named. */
function nameMarkedStages(renderer: Any): void {
  const data: WeakMap<object, Any> | undefined = renderer?._pipelines?.data;
  if (!data || typeof data.get !== 'function') return;
  let kept = 0;
  for (let i = 0; i < MARKED.length; i++) {
    const m = MARKED[i];
    const n = m.node.deref();
    if (n === undefined) continue;
    MARKED[kept++] = m;
    const stage = data.get(n)?.pipeline?.computeProgram;
    if (stage && typeof stage === 'object') MARKED_STAGE.set(stage, m.name);
  }
  MARKED.length = kept;
}

/** The device's own limits a stage (the held switch's defaults where it holds them), WebGPU's defaults where it names none. */
export function deviceLimitsOf(renderer: Any): StageLimits {
  const l = renderer?.backend?.device?.limits ?? {};
  const n = (v: unknown, d: number): number => (Number.isFinite(Number(v)) ? Number(v) : d);
  return { tex: n(l.maxSampledTexturesPerShaderStage, 16), smp: n(l.maxSamplersPerShaderStage, 16), sbuf: n(l.maxStorageBuffersPerShaderStage, 8) };
}

/**
 * The clouds' stand-down: `why` once one of their programs failed on the card (never retried: the sky is drawn without them until a
 * reload), and the clouds' own check of a census's rows (`GpuCloudPass`'s, handed in as it is made).
 */
export const CLOUD_GUARD = { why: null as string | null, check: null as ((rows: CensusRow[]) => void) | null };

/** A census now against the device's own limits, the clouds' check of it after (behind a loading screen; as the clouds' programs land). */
export function censusNow(renderer: Any): CensusRow[] {
  const rows = runCensus(renderer, deviceLimitsOf(renderer));
  CLOUD_GUARD.check?.(rows);
  return rows;
}

/**
 * What the names of a hero storm's own programs end in, among the clouds' (`fx.gpu.clouds.march-hero`, its densities' mark `bake-hero`): the clouds draw without
 * them, our own storm in the hero's place, so one of them refused sets the hero alone down (`heroFailures`) and never the clouds.
 */
export const HERO_END = '-hero';
/**
 * What the names of the kept pictures' programs begin with (`cloudKeptGpu.ts`: `fx.gpu.clouds.kept`, `kept-hero`, the march's twins that lay them, `kept-march`, `kept-march-hero`, and the computes `kept-lay` and
 * `kept-light`): the clouds draw without them, every one walked, so one of them refused sets the pictures alone down (`keptFailures`).
 */
const KEPT_PROGRAM = 'fx.gpu.clouds.kept';

/**
 * The clouds' failed programs among `rows`: a program's own name (its fragment's or its compute's) is the clouds' (`fx.gpu.clouds…`), a hero
 * storm's own left out (`heroFailures`), and the kept pictures' (`keptFailures`). Never a vertex stage's name alone: one shared by text with another program carries the first
 * material's, so another's failure would read as theirs.
 */
export function cloudFailures(rows: readonly CensusRow[]): CensusRow[] {
  return rows.filter((r) => r.failed && r.program.startsWith(CLOUD_PROGRAM) && !r.program.endsWith(HERO_END) && !r.program.startsWith(KEPT_PROGRAM));
}
/** A hero storm's failed programs among `rows`, by the same rule. */
export function heroFailures(rows: readonly CensusRow[]): CensusRow[] {
  return rows.filter((r) => r.failed && r.program.startsWith(CLOUD_PROGRAM) && r.program.endsWith(HERO_END) && !r.program.startsWith(KEPT_PROGRAM));
}
/** The kept pictures' failed programs among `rows`, by the same rule. */
export function keptFailures(rows: readonly CensusRow[]): CensusRow[] {
  return rows.filter((r) => r.failed && r.program.startsWith(KEPT_PROGRAM));
}
/** The row that says why a set of failed programs failed: a stage at or over a limit first, else a fragment's or a compute's (a refused pipeline marks both its stages). */
export function rowSaying(bad: readonly CensusRow[]): CensusRow {
  return bad.find((r) => r.at.length > 0) ?? bad.find((r) => r.stage !== 'vertex') ?? bad[0];
}

/** Clears the clouds' check where it is still `check` (a pass let go hands back its own, never a later pass's). */
export function dropCloudCheck(check: (rows: CensusRow[]) => void): void {
  if (CLOUD_GUARD.check === check) CLOUD_GUARD.check = null;
}

/**
 * The march's own bindings, the bake's program's start (`bakeFits`): its fragment stage as last counted, and what the bake's program
 * adds to it (its two pictures, the depths and the light, and their samplers). The start is the count of the programs' own text as three
 * writes it (`__debug.gpu().bindings.march`'s once they land): 12 textures and 9 samplers, a bake program 14 and 11, the map's two slices
 * standing on pages of the same two pictures (`cloudMapGpu.ts`' `CUT_PAGE0`). It decides `bakeFits` only before the first census, and the
 * start and the count both fit every WebGPU device's least of 16 of each, with two pictures to spare: past those `bakeFits` leaves such a
 * device the light march without the bake. Counted again from the march's text once its programs land (`countMarch`): the least of the
 * march's fragment stages is a program without the bake, which the march always builds beside any bake program, so the first build asks for
 * the bake by what the census then finds.
 */
export const MARCH_BINDINGS = { tex: 12, smp: 9, bakeTex: 2, bakeSmp: 2, counted: false };

/** The march's count from a census's rows: the least march fragment stage, and the most past it as the bake's own where one is there. */
export function countMarch(rows: readonly CensusRow[]): void {
  let lo: CensusRow | null = null;
  let hi: CensusRow | null = null;
  for (const r of rows) {
    if (r.name !== `${CLOUD_PROGRAM}.march` || r.stage !== 'fragment' || r.failed) continue;
    if (lo === null || r.tex < lo.tex || (r.tex === lo.tex && r.smp < lo.smp)) lo = r;
    if (hi === null || r.tex > hi.tex || (r.tex === hi.tex && r.smp > hi.smp)) hi = r;
  }
  if (lo === null) return;
  MARCH_BINDINGS.tex = lo.tex;
  MARCH_BINDINGS.smp = lo.smp;
  if (hi !== null && hi.tex > lo.tex) {
    MARCH_BINDINGS.bakeTex = hi.tex - lo.tex;
    MARCH_BINDINGS.bakeSmp = hi.smp - lo.smp;
  }
  MARCH_BINDINGS.counted = true;
}
