// How what a frame makes is measured, for the files that hand it a frame: `tell` in the process that runs one path, and `dozen` in the
// test that asks. Which calls the compiler builds into their callers changes from one run to the next, so a path is run in twelve
// processes at once and the worst is the answer. Not a test itself.
//
// A file that calls `tell` is run so: node --expose-gc --allow-natives-syntax <file> <path> [profile]. With `profile` it says where.
import { spawn } from 'node:child_process';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import v8 from 'node:v8';

/** One process's answer: bytes made and minor collections run over its frames, and whatever the path counted to show it did its work. */
export interface Made {
  frames: number;
  made: number;
  scavenges: number;
  [count: string]: number;
}

/**
 * Records of the commonest names with nothing in them, made before anything is measured. To the engine every record written out in braces with
 * the same names in the same order is one shape, whoever wrote it, and once one of them anywhere has held something that is no number, every
 * fraction written into any of them is a number made. So a record that is to hold fractions in a frame has a class of its own
 * (`src/core/keptRecords.ts`), and a path measured without these was clean here and made kilobytes in the running game.
 */
export const ODD: readonly object[] = [
  { x: null, y: null },
  { x: null, z: null },
  { x: null, y: null, z: null },
  { x: null, z: null, y: null },
  { x: null, y: null, z: null, w: null },
];

const FRAMES = 40_000;

/** Measure `step` and print the answer, or with `profile` the places that make most. Ends the process. */
export async function tell(step: () => void, counts: () => Record<string, number>, of = FRAMES): Promise<never> {
  const gc = (globalThis as { gc?: (o?: { type: 'minor' }) => void }).gc!;
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) step();
  };
  try {
    new Function('f', '%NeverOptimizeFunction(f)')(frames);
  } catch {
    // Without the flag the loop is left to the compiler.
  }
  frames(of * 1.5);
  if (process.argv.includes('profile')) {
    // By the sampling heap profiler.
    const { Session } = await import('node:inspector/promises');
    const session = new Session();
    session.connect();
    // (A whole collection first, as the measure below has: what it drops may have code compiled again, and otherwise.)
    gc();
    frames(of);
    await session.post('HeapProfiler.startSampling', { samplingInterval: 32, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true } as never);
    frames(of);
    interface SampleNode {
      callFrame: { functionName: string; url: string; lineNumber: number };
      selfSize: number;
      children: SampleNode[];
    }
    const { profile } = (await session.post('HeapProfiler.stopSampling')) as unknown as { profile: { head: SampleNode } };
    const sites = new Map<string, number>();
    const walk = (n: SampleNode, path: string) => {
      const here = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
      if (n.selfSize > 0) sites.set(`${here}  <-  ${path}`, (sites.get(`${here}  <-  ${path}`) ?? 0) + n.selfSize);
      for (const c of n.children) walk(c, here);
    };
    walk(profile.head, '');
    let all = 0;
    for (const n of sites.values()) all += n;
    console.log(`${(all / of).toFixed(1)} B/frame in all`);
    for (const [s, n] of [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 45)) if (n / of > 0.05) console.log(`${(n / of).toFixed(1)} B/frame  ${s}`);
    console.log(JSON.stringify(counts()));
    process.exit(0);
  }
  let scavenges = 0;
  const watch = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
  });
  watch.observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')?.space_used_size ?? 0;
  const settle = async () => {
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
  };
  let best = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    gc();
    await settle();
    frames(of / 2);
    gc({ type: 'minor' });
    await settle();
    scavenges = 0;
    const before = young();
    frames(of);
    const made = young() - before;
    await settle();
    if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
    // (The reading itself is two thousand bytes or so; a collection that fell in the window is tried again.)
    if (best.scavenges === 0 && best.made < of / 10) break;
  }
  watch.disconnect();
  console.log(JSON.stringify({ frames: of, made: best.made, scavenges: best.scavenges, ...counts() }));
  process.exit(0);
}

const run = (file: string, args: readonly string[]) =>
  new Promise<Made>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').slice(-6).join(' | ')}`));
      resolve(JSON.parse(out.trim().split('\n').pop() ?? '{}') as Made);
    });
  });

/** One path in twelve processes at once: whether every one of them did its work and none made as much as a byte a frame (or `most`), and the worst in words. */
export async function dozen(file: string, args: readonly string[], fair: (a: Made) => boolean, most = 1): Promise<{ good: boolean; words: string }> {
  const all = await Promise.all(Array.from({ length: 12 }, () => run(file, args)));
  const worst = all.reduce((a, b) => (b.scavenges * 1e12 + b.made > a.scavenges * 1e12 + a.made ? b : a));
  const made = Math.max(0, worst.made);
  const idle = all.find((a) => !fair(a));
  return {
    good: !idle && worst.scavenges === 0 && made < worst.frames * most,
    words: idle ? `a process did not do its work: ${JSON.stringify(idle)}` : `the worst of 12 processes makes ${made} bytes over ${worst.frames} frames (${(made / worst.frames).toFixed(2)} a frame, ${worst.scavenges} collections)`,
  };
}
