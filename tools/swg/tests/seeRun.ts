// The see-through layer's world share run from its own lines, and a GPU's blends as a model (the see-through wave, 20 December): one
// helper for `skyDraw.test.ts` section 8 and `cloudSee.test.ts` section 5, beside the composite's runner (`compositeRun.ts`), so a
// later factor or a change of the share node's distance is taught to both suites at once. The share node's distance (`airSee.ts`'
// `seeInvNode`) is taken out of the source word for word and run over `tslRun.ts`' stand-in, the draw standing `d` metres straight
// ahead of the camera (its view place (0, 0, −d)); a solid's sign is run the same way, for `skyDraw.test.ts` and `cloudCabin.test.ts`.
// The blend model is a GPU's: the source times its factor plus what is there times its own, the colour a factor a channel (the share
// reads one less the source's own colour, `OneMinusSrcColor`), the alpha apart, added or the larger (`max`, whose factors WebGPU holds
// at one). Plain type stripping.
import * as THREE from 'three';
import { SEE_DIST_LEAST, SEE_DIST_NEAREST_M, SEE_HULL, covers, isSeeInside, isSeePerson, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';
import { TslV, tslMakers, tslRun } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** One factor of a blend for channel `i` (0 to 3) of `src` [r, g, b, a]; one the model does not know answers not a number. */
function factorOf(f: number, src: number[], i: number): number {
  if (f === THREE.ZeroFactor) return 0;
  if (f === THREE.OneFactor) return 1;
  if (f === THREE.OneMinusSrcAlphaFactor) return 1 - src[3];
  if (f === THREE.SrcAlphaFactor) return src[3];
  if (f === THREE.OneMinusSrcColorFactor) return 1 - src[i];
  return NaN;
}

/** `src` [r, g, b, a] blended over `dst` by `b` (a blend of three's: `NoBlending` overwrites), as a GPU blends one output. */
export function gpuBlend(b: Any, src: number[], dst: number[]): number[] {
  if (b.blending === THREE.NoBlending) return [...src];
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 3; i++) out[i] = src[i] * factorOf(b.blendSrc, src, i) + dst[i] * factorOf(b.blendDst, src, i);
  out[3] = b.blendEquationAlpha === THREE.MaxEquation ? Math.max(src[3], dst[3]) : src[3] * factorOf(b.blendSrcAlpha, src, 3) + dst[3] * factorOf(b.blendDstAlpha, src, 3);
  return out;
}

/**
 * `seeInvNode`'s own lines out of an `airSee.ts` text (its line ends git's), run over the stand-in `T`: for a draw `d` metres straight
 * ahead, the node's distance for a draw of kind `k` whose output is `o`, as `SeeWorldNode`'s lines call it.
 */
export function seeInvRunner(seeSrc: string, T: ReturnType<typeof tslMakers>): (d: number) => (k: SeeKind, o: TslV) => unknown {
  const s = seeSrc.replace(/\r\n/g, '\n');
  const at = s.indexOf('function seeInvNode(k: SeeKind, o: Any): Any {');
  const body = at < 0 ? 'throw new Error("no seeInvNode");' : s.slice(s.indexOf('{', at) + 1, s.indexOf('\n}\n', at));
  const lengthOf = (v: TslV): TslV => T.float(Math.sqrt(v.n.reduce((a, x) => a + x * x, 0)));
  return (d) => (k, o) => tslRun(body, { k, o, covers, max: T.max, select: T.select, float: T.float, length: lengthOf, positionView: T.vec3(0, 0, -d), SEE_DIST_LEAST, SEE_DIST_NEAREST_M });
}

/**
 * A solid's sign by an `airSee.ts` text's own lines: `solidSign`'s, with `roomSign` and `personSign` each answering by the rule it hands
 * its uniform a render call, over the scene drawn (`rooms`: a building's rooms' own) and the game's `SEE_HULL` as it stands when asked.
 */
export function solidSignRunner(seeSrc: string): (rooms: boolean) => (builder: { material: THREE.Material }) => number {
  const s = seeSrc.replace(/\r\n/g, '\n');
  const bodyOf = (head: string): string => {
    const at = s.indexOf(head);
    if (at < 0) throw new Error(`no ${head}`);
    return s.slice(s.indexOf('{', at) + 1, s.indexOf('\n}\n', at));
  };
  const ruleOf = (name: string): ((f: Any) => number) => {
    const m = /\.onRenderUpdate\(\(f: Any\) => (.*)\);/.exec(bodyOf(`function ${name}(): Any {`));
    if (!m) throw new Error(`${name} hands its uniform no rule`);
    return (f) => tslRun(`return ${m[1]};`, { f, SEE_HULL, roomsDrawn }) as number;
  };
  const drawn = bodyOf('function roomsDrawn(f: Any): boolean {');
  const roomsDrawn = (f: Any): boolean => tslRun(drawn, { f }) as boolean;
  const solid = bodyOf('function solidSign(builder: Any): Any {');
  const room = ruleOf('roomSign');
  const person = ruleOf('personSign');
  return (rooms) => {
    const f = { scene: { userData: rooms ? { swgRoomsPass: true } : {} } };
    return (builder) => tslRun(solid, { builder, isSeeInside, isSeePerson, roomSign: () => room(f), personSign: () => person(f) }) as number;
  };
}
