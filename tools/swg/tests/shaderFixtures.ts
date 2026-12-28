// The small archives the material tests write for themselves: pictures, shaders, effects and meshes in the client's own formats,
// made here from nothing (surface.test.ts, layersModel.ts). Not a test itself.
import { form, chunk, W, encode } from './iffWriter.ts';

export type Item = ReturnType<typeof form>;

/** An uncompressed 32-bit DDS (BGRA on disk) from RGBA bytes. */
export function dds(width: number, height: number, rgba: number[] | Uint8Array): Buffer {
  const w = new W();
  w.str('DDS').parts.pop();
  w.u8(0x20);
  w.u32(124).u32(0x1 | 0x2 | 0x4 | 0x1000).u32(height).u32(width).u32(width * 4).u32(0).u32(1);
  for (let i = 0; i < 11; i++) w.u32(0);
  w.u32(32).u32(0x41).u32(0).u32(32).u32(0x00ff0000).u32(0x0000ff00).u32(0x000000ff).u32(0xff000000);
  w.u32(0x1000).u32(0).u32(0).u32(0).u32(0);
  const body = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) { body[i * 4] = rgba[i * 4 + 2]; body[i * 4 + 1] = rgba[i * 4 + 1]; body[i * 4 + 2] = rgba[i * 4]; body[i * 4 + 3] = rgba[i * 4 + 3]; }
  return Buffer.concat([Buffer.from(w.bytes()), body]);
}
export const solid = (n: number, rgba: number[]) => { const out: number[] = []; for (let i = 0; i < n; i++) out.push(...rgba); return out; };

/** A folder of files by path, read as the converter reads the archives (any case, either slash). */
export function archive() {
  const files = new Map<string, Buffer>();
  const norm = (p: string) => p.toLowerCase().replace(/\\/g, '/');
  return {
    files,
    put: (p: string, b: Uint8Array | Buffer | string) => files.set(norm(p), typeof b === 'string' ? Buffer.from(b, 'latin1') : Buffer.from(b)),
    vfs: { has: (p: string) => files.has(norm(p)), read: (p: string) => files.get(norm(p))!, list: () => [...files.keys()] },
  };
}

/** A slot tag as a chunk stores it: little-endian, so MAIN is written NIAM. */
export const tag = (w: W, slot: string) => { for (const ch of [...slot].reverse()) w.u8(ch.charCodeAt(0)); return w; };
/** A slot and its picture; `wrap`: how it goes on along U and V, by the client's numbers (0 repeats, 1 mirrors, 2 holds its edge). */
export const txm = (slot: string, path: string, wrap: [number, number] = [0, 0]): Item => form('TXM ', form('0002', chunk('DATA', tag(new W(), slot).u8(0).u8(wrap[0]).u8(wrap[1]).u8(0).u8(2).u8(2).u8(2).u8(0).bytes()), chunk('NAME', new W().str(path).bytes())));
/** Which coordinate set each slot reads: one chunk, a record a slot, as every shader of the archives writes them. */
export const tcss = (slot: string, set: number): Item => tcssOf({ [slot]: set });
export const tcssOf = (sets: Record<string, number>): Item => form('TCSS', chunk('0000', (() => { const w = new W(); for (const [slot, set] of Object.entries(sets)) tag(w, slot).u8(set); return w.bytes(); })()));

export interface PassOpts { zWrite?: number; blend?: number; op?: number; src?: number; dst?: number; test?: number; ref?: string | null; zCompare?: number }
/** A pass DATA chunk laid out for its version: a pixel-shader byte first before 5, a heat byte after dither from 10. */
export function passData(version: number, o: PassOpts = {}) {
  const w = new W();
  if (version <= 4) w.u8(1);
  w.i8(0).i8(1).i8(0).u8(0);
  if (version >= 10) w.u8(0);
  w.u8(1).u8(o.zWrite ?? 1).i8(o.zCompare ?? 3).u8(o.blend ?? 0).i8(o.op ?? 0).i8(o.src ?? 4).i8(o.dst ?? 5).u8(o.test ?? 0);
  if (o.ref) tag(w, o.ref); else w.u32(0);
  w.i8(7).u8(15).u32(0);
  if (version >= 7) w.u32(0);
  return w.bytes();
}
export const pass = (version: number, o: PassOpts, vsh: string | null, psh: string | null, samplers: string[]): Item => {
  const kids: Item[] = [chunk('DATA', passData(version, o))];
  if (vsh) kids.push(form('PVSH', chunk('0000', new W().str(vsh).bytes())));
  if (psh) kids.push(form('PPSH', form('0001', chunk('DATA', new W().u8(1).str(psh).bytes()), ...samplers.map((t, i) => form('PTXM', chunk('0002', tag(new W().u8(i), t).bytes()))))));
  return form('PASS', form(String(version).padStart(4, '0'), ...kids));
};
export const impl = (p: Item): Item => form('IMPL', form('0005', chunk('SCAP', new W().u32(0).bytes()), chunk('DATA', new W().u8(1).bytes()), p));
export const efct = (...impls: Item[]): Item => form('EFCT', form('0001', chunk('DATA', new W().u8(2).u8(0).bytes()), ...impls));
export const ssht = (effect: string | Item, items: Item[]) => encode(form('SSHT', form('0001', ...(typeof effect === 'string' ? [chunk('NAME', new W().str(effect).bytes())] : [effect]), ...items)));

/** One shader group of a mesh: a square a metre wide standing at `x`, with coordinate sets of the sizes `dims` gives (a pair, or the four numbers of a surface's own axes). */
export interface Square { shader: string; x: number; dims: number[]; at: (set: number, u: number, v: number) => [number, number] }

/** A .msh of squares, facing +z, written as the client writes one: position, normal and the sets, one vertex array a group. */
export function squaresMesh(squares: Square[]): Uint8Array {
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const groups = squares.map(({ shader, x, dims, at }) => {
    let flags = 1 | 4 | (dims.length << 8);
    dims.forEach((d, i) => { flags |= (d - 1) << (12 + i * 2); });
    const w = new W();
    for (const [u, v] of corners) {
      w.f32(x + u).f32(v).f32(0).f32(0).f32(0).f32(1);
      dims.forEach((d, i) => { if (d === 2) { const [s, t] = at(i, u, v); w.f32(s).f32(t); } else for (let k = 0; k < d; k++) w.f32(9 + k); });
    }
    const idx = new W().i32(6);
    for (const i of [0, 1, 2, 0, 2, 3]) idx.u8(i).u8(0);
    const vtxa = form('VTXA', form('0003', chunk('INFO', new W().u32(flags).i32(4).bytes()), chunk('DATA', w.bytes())));
    return form('0001', chunk('NAME', new W().str(shader).bytes()), chunk('INFO', new W().i32(1).bytes()), form('0001', chunk('INFO', new W().i32(9).u8(1).u8(0).bytes()), vtxa, chunk('INDX', idx.bytes())));
  });
  return encode(form('MESH', form('0005', form('SPS ', form('0001', chunk('CNT ', new W().i32(squares.length).bytes()), ...groups)))));
}
