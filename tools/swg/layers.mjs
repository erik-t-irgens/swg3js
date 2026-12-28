// What a shader lays over what, read off its own pixel program: ivy over a pillar, a second stone mixed into a wall by a mask,
// moss over bark, dirt multiplied over a room. The client does it in four steps, all on the colour before light and never on the
// highlight: a base picture; a second mixed over it, by a mask's alpha or by one less it; a decal over that by its own alpha; and
// the dirt the whole is multiplied by, once or (its "dodge" programs) twice.
//
// The program is followed as it runs, a value a register or a name, so what is answered is what it says: which slot, whose alpha,
// which way round. A program that cannot be followed answers null, and the family's table (`layersByName`) stands in and says so.
// Everything here is a pure function of text; surface.mjs hands it the programs and puts pictures and coordinate sets to the slots.

/** The slots that hold a picture laid over another. MASK alone is not one: the mirrors keep theirs there. */
export const LAYER_SLOTS = ['DTLA', 'DTLB', 'DCAL', 'DIRT'];

/** Whether a program's own source is the HLSL kind (its first line says `//hlsl`) rather than assembly. */
export const isHlsl = (source) => /^\s*\/\/\s*hlsl\b/i.test(source ?? '');

/** HLSL sampler variables to the slots their registers carry. */
export function samplerSlots(text, samplers) {
  const out = new Map();
  for (const m of text.matchAll(/sampler\w*\s+(\w+)\s*:\s*register\s*\(\s*s(\d+)\s*\)/g)) {
    const tag = samplers?.[Number(m[2])];
    if (tag) out.set(m[1], tag);
  }
  return out;
}

/**
 * Whose coordinate set each slot's picture is read on, `slot -> name`: the vertex program says which of the shader's named sets it
 * hands on in which place, the pixel program at which place it reads each sampler. The name is nearly always the slot's own and must
 * be read for the few it is not: a relief in CNRM is read on NRML's set by every program, and in the Tusken fort's caves
 * (`c_3uv_blend`) MAIN and DCAL are each read on the other's. A slot the two do not answer for is left out.
 */
export function setNames(pixel, vertex, samplers) {
  const out = new Map();
  if (typeof pixel !== 'string' || typeof vertex !== 'string') return out;
  const p = pixel.replace(/\/\/[^\n]*/g, '');
  const v = vertex.replace(/\/\/[^\n]*/g, '');
  const placed = (text) => new Map([...text.matchAll(/\b(\w+)\s*:\s*TEXCOORD(\d+)\s*[;,)\r\n]/g)].map((m) => [m[1], m[2]]));
  const handed = new Map();
  if (isHlsl(vertex)) {
    const places = placed(v);
    for (const m of v.matchAll(/\.\s*(\w+)\s*=\s*\w+\s*\.\s*textureCoordinateSet(\w{4})\b/g)) handed.set(places.get(m[1]), m[2]);
  } else for (const m of v.matchAll(/\bmov\s+oT(\d+)(?:\.\w+)?\s*,\s*vTextureCoordinateSet(\w{4})\b/g)) handed.set(m[1], m[2]);
  const read = (slot, place) => {
    if (slot && handed.has(place) && !out.has(slot)) out.set(slot, handed.get(place));
  };
  if (isHlsl(pixel)) {
    const places = placed(p);
    const slots = samplerSlots(p, samplers);
    for (const m of p.matchAll(/\btex2D\w*\s*\(\s*(\w+)\s*,\s*(\w+)/g)) if (places.has(m[2])) read(slots.get(m[1]), places.get(m[2]));
  } else for (const m of p.matchAll(/^\s*tex\s+t(\d+)/gm)) read(samplers?.[Number(m[1])], m[1]);
  return out;
}

const OTHER = { k: 'other' };
const num = (v) => ({ k: 'num', v });

/** A product, its factors laid flat. */
function times(a, b) {
  const f = [a, b].flatMap((n) => (n.k === 'mul' ? n.f : [n]));
  return { k: 'mul', f };
}

/** A sum, its terms laid flat; a value added to itself is that value twice, which is how the older programs double. */
function plus(a, b) {
  if (a === b) return times(num(2), a);
  return { k: 'sum', t: [a, b].flatMap((n) => (n.k === 'sum' ? n.t : [n])) };
}

/** `lerp(x, y, w)`: x where w is nought, y where it is one. */
const mix = (x, y, w) => ({ k: 'mix', x, y, w });

/** A value's `.a` or `.rgb`: the alpha of a picture's texel, or the texel's colour. */
function swizzled(n, swz) {
  if (!swz) return n;
  if (/^[aw]$/.test(swz)) return n.k === 'tex' ? { k: 'alpha', slot: n.slot } : OTHER;
  return /^(rgb|xyz|rgba|xyzw)$/.test(swz) ? n : OTHER;
}

/** One HLSL expression over the names known so far. Anything it has no word for is light, or a constant: `other`. */
function hlslValue(text, names, slots) {
  const tokens = text.match(/[A-Za-z_]\w*|\d*\.?\d+(?:[eE][-+]?\d+)?f?|[-+*/(),.\[\]?:<>=!&|]/g) ?? [];
  let at = 0;
  const peek = () => tokens[at];
  const take = (t) => (tokens[at] === t ? (at++, true) : false);
  const args = () => {
    const out = [];
    if (take(')')) return out;
    do out.push(sum());
    while (take(','));
    if (!take(')')) throw new Error('shape');
    return out;
  };
  const primary = () => {
    const t = tokens[at++];
    if (t === undefined) throw new Error('shape');
    if (t === '(') {
      const v = sum();
      if (!take(')')) throw new Error('shape');
      return v;
    }
    if (/^[\d.]/.test(t)) return num(Number.parseFloat(t));
    if (!/^[A-Za-z_]/.test(t)) throw new Error('shape');
    if (take('(')) {
      if (/^tex2D/.test(t)) {
        const slot = slots.get(tokens[at]);
        args();
        // The game's own reader of a packed normal map is no colour.
        return slot && t === 'tex2D' ? { k: 'tex', slot } : OTHER;
      }
      const a = args();
      return t === 'lerp' && a.length === 3 ? mix(a[0], a[1], a[2]) : OTHER;
    }
    return names.get(t) ?? OTHER;
  };
  const postfix = () => {
    let v = primary();
    while (take('.')) v = swizzled(v, tokens[at++]);
    return v;
  };
  const unary = () => {
    if (take('-')) {
      unary();
      return OTHER;
    }
    take('+');
    return postfix();
  };
  const product = () => {
    let v = unary();
    while (peek() === '*' || peek() === '/') v = tokens[at++] === '*' ? times(v, unary()) : (unary(), OTHER);
    return v;
  };
  function sum() {
    let v = product();
    while (peek() === '+' || peek() === '-') v = tokens[at++] === '+' ? plus(v, product()) : (product(), OTHER);
    return v;
  }
  const v = sum();
  if (at !== tokens.length) throw new Error('shape');
  return v;
}

/** What an HLSL program's `result.rgb` is at its end. */
function hlslResult(source, samplers) {
  const text = source.replace(/\/\/[^\n]*/g, '').replace(/^\s*#[^\n]*/gm, '');
  const slots = samplerSlots(text, samplers);
  const names = new Map();
  for (const m of text.matchAll(/\b([A-Za-z_]\w*)\s*(?:\.\s*(\w+)\s*)?([*+]?)=(?!=)\s*([^;=]+);/g)) {
    // A program writes its alpha apart from its colour, and the colour is what is asked for.
    if (m[2] && /^[aw]$/.test(m[2])) continue;
    let v;
    try {
      v = hlslValue(m[4], names, slots);
    } catch {
      v = OTHER;
    }
    if (m[3]) v = (m[3] === '*' ? times : plus)(names.get(m[1]) ?? OTHER, v);
    names.set(m[1], v);
  }
  return names.get('result') ?? null;
}

/** What a ps.1.1 program's `r0` is at its end, colour and alpha followed apart. */
function assemblyResult(text, samplers) {
  const lines = text.replace(/\/\/[^\n]*/g, '').split(/\r?\n/).map((l) => l.replace(/;.*$/, '').replace(/^\s*\+\s*/, '').trim()).filter(Boolean);
  const regs = new Map();
  const none = { rgb: OTHER, a: OTHER };
  for (const l of lines) {
    if (/^ps\./i.test(l)) continue;
    const tex = /^tex\s+t(\d+)$/i.exec(l);
    if (tex) {
      const slot = samplers?.[Number(tex[1])];
      regs.set(`t${tex[1]}`, slot ? { rgb: { k: 'tex', slot }, a: { k: 'alpha', slot } } : none);
      continue;
    }
    const m = /^([a-z]+[a-z0-9]*)(_\w+)?\s+(r\d+)(?:\.(\w+))?\s*,\s*(.+)$/i.exec(l);
    if (!m) return null;
    const [, op, how, dst, part, rest] = m;
    const src = rest.split(',').map((s) => s.trim());
    // A plain register, whole, by its colour or by its alpha; one bent by a modifier, or a constant, is `other`.
    const read = (s) => {
      const r = /^([rt]\d+)(?:\.(\w+))?$/i.exec(s);
      const v = r ? regs.get(r[1]) ?? none : none;
      return r?.[2] && /^[aw]$/.test(r[2]) ? v.a : r ? v.rgb : OTHER;
    };
    let v = OTHER;
    if (op === 'mov') v = read(src[0]);
    else if (op === 'mul') v = times(read(src[0]), read(src[1]));
    else if (op === 'add') v = src[0] === src[1] ? times(num(2), read(src[0])) : plus(read(src[0]), read(src[1]));
    else if (op === 'mad') v = plus(times(read(src[0]), read(src[1])), read(src[2]));
    else if (op === 'lrp') v = mix(read(src[2]), read(src[1]), read(src[0]));
    if (how && how !== '_sat') v = { _x2: 2, _x4: 4, _d2: 0.5 }[how] ? times(num({ _x2: 2, _x4: 4, _d2: 0.5 }[how]), v) : OTHER;
    const had = regs.get(dst) ?? none;
    if (part && /^[aw]$/.test(part)) regs.set(dst, { rgb: had.rgb, a: OTHER });
    else regs.set(dst, { rgb: v, a: part ? had.a : op === 'mov' && /^[rt]\d+$/i.test(src[0]) ? (regs.get(src[0]) ?? none).a : OTHER });
  }
  return regs.get('r0')?.rgb ?? null;
}

const coloured = (n) => n.k === 'tex' || n.k === 'mix' || (n.k === 'mul' && n.f.some(coloured));

/**
 * What a pixel program lays over what, by slot:
 *
 *   { base, detail?: true, over?: { slot, by: 'mask'|'antimask', mask }, decal?: { slot }, dirt?: { slot, gain? } }
 *
 * or null for one that cannot be followed or that does something else with its pictures. `over` is mixed over the base by the mask
 * slot's alpha or by one less it; the base of a mix of DTLA and DTLB is DTLA, as the programs name it first. A picture mixed in by
 * its own alpha is the `decal`, and no program lays two of those. `gain`: how many times the dirt is taken, where that is not once.
 */
export function layersRead(source, samplers) {
  if (typeof source !== 'string') return null;
  const value = isHlsl(source) ? hlslResult(source, samplers) : assemblyResult(source, samplers);
  // The first term that is a picture's: the highlight is added after it.
  const lit = !value ? null : value.k === 'sum' ? value.t.find(coloured) : coloured(value) ? value : null;
  if (!lit) return null;
  const out = {};
  let gain = 1;
  const factors = lit.k === 'mul' ? lit.f : [lit];
  for (const f of factors) {
    if (f.k === 'num') gain *= f.v;
    else if (f.k === 'mix') {
      if (out.base) return null;
      const over = [];
      let n = f;
      for (; n.k === 'mix'; n = n.x) {
        if (n.y.k !== 'tex' || n.w.k !== 'alpha') return null;
        over.unshift({ slot: n.y.slot, by: 'mask', mask: n.w.slot });
      }
      if (n.k !== 'tex') return null;
      out.base = n.slot;
      const last = over[over.length - 1];
      if (last.mask === last.slot) out.decal = { slot: over.pop().slot };
      const [o] = over;
      if (over.length > 1 || (o && o.mask === o.slot)) return null;
      if (o?.slot === 'DTLA') {
        out.base = o.slot;
        out.over = { slot: n.slot, by: 'antimask', mask: o.mask };
      } else if (o) out.over = o;
    } else if (f.k === 'tex') {
      if (f.slot === 'DETA') out.detail = true;
      else if (f.slot === 'DIRT' && !out.dirt) out.dirt = { slot: 'DIRT' };
      else if (!out.base) out.base = f.slot;
      else return null;
    } else if (f.k !== 'other') return null;
  }
  if (!out.base) return null;
  if (gain !== 1) {
    if (!out.dirt) return null;
    out.dirt.gain = gain;
  }
  return out;
}

/** What a layered effect does by its name, for one whose program cannot be read: the families' own table. Null for a name of none. */
export function layersByName(effect) {
  const name = String(effect ?? '').toLowerCase().replace(/\\/g, '/').replace(/^.*\//, '');
  const dirt = /dirt/.test(name) ? { dirt: { slot: 'DIRT', ...(/dodge/.test(name) ? { gain: 2 } : {}) } } : {};
  if (/2blend/.test(name)) return { base: 'DTLA', over: { slot: 'DTLB', by: 'antimask', mask: /decal_dirt/.test(name) ? 'DIRT' : 'MASK' }, ...(/decal/.test(name) ? { decal: { slot: 'DCAL' } } : {}), ...dirt };
  if (/3uv_blend/.test(name)) return { base: 'MAIN', over: { slot: 'DCAL', by: 'mask', mask: 'MASK' } };
  if (/bump_decal/.test(name)) return { base: 'MAIN', decal: { slot: 'DCAL' } };
  if (/detail_dirt/.test(name)) return { base: 'MAIN', detail: true, ...dirt };
  return null;
}

/** The layers of a texture entry in words, with the client's own number of each picture's coordinate set, or null where it has none. */
export function layerWords(layers) {
  if (!layers) return null;
  const file = (l) => `${l.path.replace(/^.*\//, '').replace(/#.*$/, '')} (set ${l.set})`;
  const parts = [];
  const o = layers.over;
  if (o) parts.push(`${file(o)} mixed in by ${o.by === 'antimask' ? 'one less ' : ''}the alpha of ${file({ path: o.mask.path, set: o.maskSet })}`);
  if (layers.decal) parts.push(`${file(layers.decal)} laid over by its own alpha`);
  if (layers.dirt) parts.push(`multiplied ${layers.dirt.gain === 2 ? 'twice ' : layers.dirt.gain ? `${layers.dirt.gain} times ` : ''}by the dirt ${file(layers.dirt)}`);
  return `layers: ${layers.base ? `${file(layers.base)}, ` : ''}${parts.join(', ')}`;
}
