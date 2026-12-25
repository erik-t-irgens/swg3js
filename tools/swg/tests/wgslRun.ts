// A program's own text, run in node: the WGSL three writes for one of the game's graphs (`wgslBuild.ts`), its entry function turned
// into script line by line and run, so what is shown of a compute or a fragment is shown of the very text the card is handed. Not a
// test itself.
//
// It takes what the land's shadow uses and no more: single numbers and whole ones, vectors made and read by their parts, uniforms and
// storage by their names, whole-number pictures loaded and stored. Anything else throws as the text is turned over, or as it is run.
// A number is rounded to the card's 32 bits as it is kept in a variable; in the middle of a line it is not, so the last bits differ.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What a program may call, by its own names. */
const CALLS: Record<string, (...a: number[]) => number> = {
  abs: Math.abs,
  ceil: Math.ceil,
  floor: Math.floor,
  sqrt: Math.sqrt,
  log2: Math.log2,
  exp2: (x) => 2 ** x,
  min: Math.min,
  max: Math.max,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b),
  mix: (a, b, t) => a * (1 - t) + b * t,
  smoothstep: (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  },
  i32: Math.trunc,
  u32: (x) => Math.trunc(x) >>> 0,
  f32: Math.fround,
};

/** What a run is handed beside the uniforms: a picture's cell, and what is stored. */
export interface Hands {
  load?(picture: string, x: number, y: number, page: number): number;
  store?(picture: string, x: number, y: number, page: number, word: number): void;
}

/**
 * The entry function of `wgsl` as a function of its uniforms by name (each uniform of a struct, a storage's numbers, `globalId`) and
 * of `out`, the name of the variable whose value is answered (nothing for a compute). The names the text reads and is not handed
 * throw as it runs.
 */
export function programOf(wgsl: string, uniforms: readonly string[], hands: Hands, out = ''): (u: Record<string, Any>) => number {
  const entry = wgsl.search(/@(?:fragment|compute)\b/);
  const kinds = new Map<string, string>();
  for (const m of wgsl.slice(0, entry).matchAll(/var<private> (\w+) : ([\w<>]+);/g)) kinds.set(m[1], m[2]);
  let body = wgsl.slice(wgsl.indexOf('// code', entry), wgsl.lastIndexOf('}'));
  body = body.slice(0, body.includes('// result') ? body.indexOf('// result') : undefined);
  const refuse = /textureSample|textureGather|mat\d|dpd[xy]|atomic|workgroupBarrier/.exec(body);
  if (refuse) throw new Error(`wgslRun: ${refuse[0]} is not run here`);
  body = body
    // A struct's uniform by its own name; a storage's numbers likewise.
    .replace(/\b(?:object|render|frame)\.(\w+)/g, 'U.$1')
    .replace(/\b(\w+)\.value\[/g, 'U.$1[')
    .replace(/\bglobalId\b/g, 'U.globalId')
    // Whole numbers, and shifts of a word that fills all 32 bits.
    .replace(/\b(\d+)u\b/g, '$1')
    .replace(/>>/g, '>>>')
    .replace(/\bfor \( var (\w+) : i32 = /g, 'for ( let $1 = ')
    .replace(/\btextureLoad\( (\w+), /g, 'LOAD( "$1", ')
    .replace(/\btextureStore\( (\w+), /g, 'STORE( "$1", ')
    .replace(/\bvec([234])<\w+>\(/g, 'VEC(')
    // Two whole numbers divided leave a whole number.
    .replace(/\( (\w+) \/ (\w+) \)/g, (s, a: string, b: string) => (kinds.get(a) === 'i32' && kinds.get(b) === 'i32' ? `Math.trunc( ${a} / ${b} )` : s))
    // Every number kept is kept as the card keeps it.
    .replace(/^(\s*)(\w+) = (.+);$/gm, (s, tab: string, name: string, v: string) => (kinds.get(name) === 'f32' ? `${tab}${name} = Math.fround( ${v} );` : s));
  const names = [...kinds.keys()];
  const code = `"use strict";
const { ${Object.keys(CALLS).join(', ')} } = CALLS;
const VEC = (...v) => { const o = []; for (const x of v) { if (typeof x === 'number') o.push(x); else for (const k of 'xyzw') if (x[k] !== undefined) o.push(x[k]); } return { x: o[0], y: o[1], z: o[2], w: o[3] }; };
const LOAD = (n, p, page) => ({ x: HANDS.load(n, p.x, p.y, page) });
const STORE = (n, p, page, v) => HANDS.store(n, p.x, p.y, page, v.x >>> 0);
let ${names.join(' = 0, ')} = 0;
return (U) => {
${body}
${out ? `return ${out};` : 'return 0;'}
};`;
  for (const u of uniforms) if (!new RegExp(`\\bU\\.${u}\\b`).test(body)) throw new Error(`wgslRun: the text reads no ${u}`);
  return new Function('CALLS', 'HANDS', code)(CALLS, hands) as (u: Record<string, Any>) => number;
}
