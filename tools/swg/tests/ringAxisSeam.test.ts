// The far ground's cracks along the grid's two axes on Apple's Metal (his Mac, 6 December). Its card answers exp2 of a
// negative whole number two units in the last place short (exp2(-1) = 0.49999994, through Dawn and ANGLE alike), and the
// rings' 2 m and 4 m levels (-2 and -1) placed each vertex by `corner + i * exp2(level) * 8` and snapped it by a spacing
// made the same way: a patch's far edge meant to land on the grid's line landed a few millionths short, the snap's floor
// took it a whole cell back while the next patch's corner stood, and the ground opened along x = 0 and z = 0, with ticks
// where the 4 m level meets level nought. The PC answers exp2 exactly, so the game's own self test passes there; this
// runs the ring's own TSL lines (`gpuGround.ts`: the power of two, the snap, the morph, the vertex's place) in single
// floats with Metal's exp2 handed in, and holds every shared edge vertex to one place from both of its patches.
//   node tools/swg/tests/ringAxisSeam.test.ts
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TslV, tslLines, tslMakers, tslRun } from './tslRun.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
/** The build before the fix (pushed), whose rings opened on the Mac. */
const BASE = '18ead12';
// Read with Windows line ends made plain: a checkout with core.autocrlf writes them, and the morph's body is found by its own lines.
const lf = (s: string): string => s.replace(/\r\n/g, '\n');
const NOW = lf(readFileSync(`${ROOT}src/core/gpu/gpuGround.ts`, 'utf8'));
const OLD = lf(execFileSync('git', ['-C', ROOT, 'show', `${BASE}:src/core/gpu/gpuGround.ts`], { encoding: 'utf8' }));
const RINGS = lf(readFileSync(`${ROOT}src/world/horizon/horizonRings.ts`, 'utf8'));

let passed = 0;
let failed = 0;
const ok = (cond: boolean, msg: string): void => {
  if (cond) {
    passed++;
    console.log(`ok   ${msg}`);
  } else {
    failed++;
    console.log(`FAIL ${msg}`);
  }
};

const T = tslMakers(true);
const f32 = new Float32Array(1);
const i32 = new Int32Array(f32.buffer);
const short = (x: number, ulps: number): number => {
  f32[0] = x;
  i32[0] -= ulps;
  return f32[0];
};
/** Apple's Metal, as measured: exact from nought up, two units short at a negative whole number, one between them. */
const metalExp2 = (a: TslV): TslV => new TslV(a.n.map((x) => (x < 0 ? short(Math.fround(2 ** x), Number.isInteger(x) ? 2 : 1) : Math.fround(2 ** x))), true);
const exactExp2 = (a: TslV): TslV => new TslV(a.n.map((x) => Math.fround(2 ** x)), true);
const floorV = (a: TslV): TslV => new TslV(a.n.map(Math.floor), true);

type Ring = { morph: (v: TslV, origin: TslV, w: TslV, node: TslV) => TslV; vertexX: (a: TslV, gI: TslV) => TslV };

/** The ring's own lines out of a version of `gpuGround.ts`, run with the exp2 given. */
function ringOf(src: string, exp2: (a: TslV) => TslV): Ring {
  const strip = (s: string): string => s.replace(/:\s*Any/g, '');
  const pow2 = src.includes('const ringPow2N = ') ? strip(tslLines(src, ['const ringPow2N = '])) : '';
  const snap = strip(tslLines(src, ['const ringSnapN = ']));
  const at = src.indexOf('export function ringMorphN(');
  const morphBody = src.slice(src.indexOf('{', at) + 1, src.indexOf('\n}\n', at));
  const place = tslLines(src, ['const gL = a.z;', 'const gQ = ', 'const gVx = ']);
  const body = `${pow2}\n${snap}\nconst morph = (v, origin, w, node) => {${morphBody}\n};\nconst vertexX = (a, gI) => {\n${place}\nreturn gVx;\n};\nreturn { morph, vertexX };`;
  return tslRun(body, { max: T.max, floor: floorV, exp2, N: { quad: 8 } }) as Ring;
}

type Walk = { parted: number; worst: number; at: string; atOrigin: number; vertices: number[] };

/**
 * Every shared edge between two patches of the 2 m and 4 m levels within twelve patches of the grid's origin, at
 * morph levels from the patch's own to two and a half above it: the far edge of one patch against the near edge of
 * the next, morphed by the ring's own snap. Origins with short fractions (a long one parts edges on any card, the
 * Mac session's last weak point, which is not this).
 */
function walk(ring: Ring): Walk {
  const out: Walk = { parted: 0, worst: 0, at: '', atOrigin: 0, vertices: [] };
  for (const origin of [0, 0.5, 1.25, -1.5]) {
    for (const L of [-2, -1]) {
      const side = 64 * 2 ** L;
      for (let n = -12; n < 12; n++) {
        const cA = origin + n * side;
        const cB = origin + (n + 1) * side;
        const edgeA = ring.vertexX(T.vec4(cA, 0, L, 0), T.float(8));
        const edgeB = ring.vertexX(T.vec4(cB, 0, L, 0), T.float(0));
        for (let w = L; w <= L + 2.5; w += 0.125) {
          const mA = ring.morph(edgeA, T.float(origin), T.float(w), T.float(L)).n[0];
          const mB = ring.morph(edgeB, T.float(origin), T.float(w), T.float(L)).n[0];
          out.vertices.push(mA, mB);
          if (mA !== mB) {
            out.parted++;
            if (cB === origin) out.atOrigin++;
            if (Math.abs(mA - mB) > out.worst) {
              out.worst = Math.abs(mA - mB);
              out.at = `origin ${origin}, level ${L}, edge ${cB}, morph ${w}`;
            }
          }
        }
      }
    }
  }
  return out;
}

const nowMetal = walk(ringOf(NOW, metalExp2));
const nowExact = walk(ringOf(NOW, exactExp2));
const oldMetal = walk(ringOf(OLD, metalExp2));
const oldExact = walk(ringOf(OLD, exactExp2));
const cases = nowMetal.vertices.length / 2;

ok(metalExp2(T.float(-1)).n[0] === 0.4999999403953552 && metalExp2(T.float(-2)).n[0] === 0.2499999701976776 && metalExp2(T.float(3)).n[0] === 8,
  "the stand-in is the Mac's measured exp2: 0x3efffffe at -1, 0x3e7ffffe at -2, exact from nought up");
ok(oldMetal.parted > 0 && oldMetal.atOrigin > 0,
  `the build before (${BASE}) with the Mac's exp2 parts shared edges, those on the grid's own line among them: the bug (${oldMetal.parted} of ${cases}, ${oldMetal.atOrigin} on the origin, worst ${oldMetal.worst.toFixed(3)} m at ${oldMetal.at})`);
ok(oldExact.parted === 0, `the build before with an exact exp2 (the PC's) parts none: the shortness alone did it (${oldExact.parted} of ${cases})`);
ok(nowMetal.parted === 0, `now with the Mac's exp2 every shared edge vertex stands in one place from both of its patches (${nowMetal.parted} of ${cases} parted${nowMetal.parted ? `, worst ${nowMetal.worst.toFixed(3)} m at ${nowMetal.at}` : ''})`);
let differ = 0;
for (let i = 0; i < nowMetal.vertices.length; i++) if (nowMetal.vertices[i] !== nowExact.vertices[i]) differ++;
let moved = 0;
for (let i = 0; i < nowExact.vertices.length; i++) if (nowExact.vertices[i] !== oldExact.vertices[i]) moved++;
ok(differ === 0, `now the Mac's vertices are the exact exp2's to the bit (${differ} of ${nowMetal.vertices.length} differ)`);
ok(moved === 0, `and on a card with an exact exp2 (the PC) not one vertex moved from the build before (${moved} of ${nowExact.vertices.length})`);

// The ring's other uses of a level's power of two take the same exact one, and WebGL's twin does too.
ok(/const gQ = ringPow2N\(gL\)\.mul\(N\.quad\);/.test(NOW) && /max\(r\.shapeAt\.x, ringPow2N\(floor\(max\(gW, gL\)\)\)\.mul\(N\.quad\)\)/.test(NOW) && /const s = ringPow2N\(k\)\.mul\(N\.quad\);/.test(NOW),
  "the vertex's place, the morph's spacing and the shape normal's step all take ringPow2N");
ok(RINGS.includes('return exp2( k + 4.0 ) * 0.0625;') && RINGS.includes('* ringPow2( gL );') && RINGS.includes('* ringPow2( k );') && RINGS.includes('* ringPow2( floor( max( gW, gL ) ) ) )') && !/pow\( 2\.0, gL \)/.test(RINGS),
  "the WebGL twin (horizonRings.ts) takes the same lifted power of two in the same three places");

console.log(`\nringAxisSeam: ${passed} checks passed${failed ? `, ${failed} FAILED` : ''}`);
if (failed) process.exit(1);
