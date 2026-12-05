// The Death Star importer: the owner's bought model of the second Death Star (MetaBallStudios' "Death Star 2", CGTrader
// 4031414, bought 29 November 2026 under its Royalty Free licence) made into what the game ships, `public/models/death-star-2/`.
// A developer's tool like `tools/anim/`: it reads the bought folder (never writing there), and writes the game-ready model --
// one GLB of the two meshes, its maps shrunk, a small picture of the shell's cover by direction, and CREDITS.md. The bought
// files themselves (the OBJ, the FBX, the C4D, the 8K maps, the zip, the rar) are never copied anywhere.
//
// Same input, same bytes out: no clock, no random, every number written by a fixed rule, deflate a pure function of its input.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { readPng, writePng } from './png.mjs';

/** The bought folder's files this reads (the rest, the FBX, the C4D and the zip, hold nothing the OBJ and the maps do not). */
export const SOURCE = { obj: 'DS2+OBJ.obj', rar: 'Textures.rar', textures: 'Textures' };

/**
 * The maps' sizes, a number with its reason (the texture size is the owner's call). Both start at 1024, the owner's choice of 4
 * December ("1024 for the death star is fine"; the wave's first start was 2048 for the outside): at SWG's own placement the
 * station is about 290 pixels across on a 1080-line screen at the game's 60 degree view (380 on 1440 lines), and the half of
 * its shell that faces the eye spans half the outside map's width, so 1024 gives some one and three quarter map texels a screen
 * pixel there (1.3 on 1440 lines); the inside shows only through the cut. Moved with `--outside=<px>` and `--inside=<px>` (a
 * power of two that divides the source's 8192 and 4096).
 */
export const SIZES = { outside: 1024, inside: 1024 };

/** The shell's cover by direction from the middle, a latitude-longitude picture (the inside's shadow reads it). */
export const COVER = { width: 512, height: 256 };

/** The source's own radius (the OBJ's units); the GLB is written at radius 1. */
const SOURCE_RADIUS = 100;

/** What the credits say of the model (the listing's and the owner's words). */
export const CREDIT = {
  title: 'Death Star 2',
  author: 'MetaBallStudios',
  listing: 'CGTrader model 4031414, published 2022-10-04',
  url: 'https://www.cgtrader.com/3d-models/space/spaceship/death-star-2-04ab1bd9-a384-4763-a6cf-0fc3652e542b',
  licence: 'Royalty Free',
  bought: '29 November 2026, by the owner of this project',
};

/** The folder the pack is written to, from this file's own place: `public/models/death-star-2/`. */
export function defaultOut(here) {
  return resolve(dirname(here), '..', '..', 'public', 'models', 'death-star-2');
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// ---------------------------------------------------------------- the mesh

/**
 * The OBJ read into its two objects (`DS1`, the outside, under material `DS2`; `inside`), each triangulated (a quad split
 * 0-1-2, 0-2-3), its corners made one vertex for each distinct position, coordinate and normal, at radius 1, its coordinates
 * turned to glTF's (v from the picture's top).
 */
export function readObj(text) {
  const v = [];
  const vt = [];
  const vn = [];
  const objects = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const c = line.charCodeAt(0);
    if (c === 118) {
      // v, vt, vn
      const sp = line.indexOf(' ');
      const tag = line.slice(0, sp);
      const nums = line.slice(sp + 1).trim().split(/\s+/).map(Number);
      if (tag === 'v') v.push(nums);
      else if (tag === 'vt') vt.push(nums);
      else if (tag === 'vn') vn.push(nums);
    } else if (line.startsWith('o ') || line.startsWith('g ')) {
      cur = { name: line.slice(2).trim(), material: '', faces: [] };
      objects.push(cur);
    } else if (line.startsWith('usemtl ')) {
      if (cur) cur.material = line.slice(7).trim();
    } else if (line.startsWith('f ')) {
      if (!cur) {
        cur = { name: 'default', material: '', faces: [] };
        objects.push(cur);
      }
      cur.faces.push(line.slice(2).trim().split(/\s+/));
    }
  }
  const at = (list, i) => list[i < 0 ? list.length + i : i - 1];
  const out = {};
  for (const o of objects) {
    const key = new Map();
    const pos = [];
    const nrm = [];
    const uv = [];
    const idx = [];
    let agree = 0;
    let against = 0;
    const corner = (s) => {
      let k = key.get(s);
      if (k !== undefined) return k;
      const [pi, ti, ni] = s.split('/').map((x) => (x === '' || x === undefined ? 0 : Number(x)));
      const p = at(v, pi);
      const t = ti ? at(vt, ti) : [0, 0];
      const n = ni ? at(vn, ni) : [0, 0, 0];
      k = pos.length / 3;
      pos.push(p[0] / SOURCE_RADIUS, p[1] / SOURCE_RADIUS, p[2] / SOURCE_RADIUS);
      const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
      nrm.push(n[0] / l, n[1] / l, n[2] / l);
      uv.push(t[0], 1 - t[1]);
      key.set(s, k);
      return k;
    };
    for (const f of o.faces) {
      const ks = f.map(corner);
      for (let i = 1; i + 1 < ks.length; i++) {
        const a = ks[0];
        const b = ks[i];
        const c = ks[i + 1];
        idx.push(a, b, c);
        // the face's turn (counter-clockwise) against its corners' normals
        const ux = pos[3 * b] - pos[3 * a];
        const uy = pos[3 * b + 1] - pos[3 * a + 1];
        const uz = pos[3 * b + 2] - pos[3 * a + 2];
        const wx = pos[3 * c] - pos[3 * a];
        const wy = pos[3 * c + 1] - pos[3 * a + 1];
        const wz = pos[3 * c + 2] - pos[3 * a + 2];
        const gx = uy * wz - uz * wy;
        const gy = uz * wx - ux * wz;
        const gz = ux * wy - uy * wx;
        const nx = nrm[3 * a] + nrm[3 * b] + nrm[3 * c];
        const ny = nrm[3 * a + 1] + nrm[3 * b + 1] + nrm[3 * c + 1];
        const nz = nrm[3 * a + 2] + nrm[3 * b + 2] + nrm[3 * c + 2];
        if (gx * nx + gy * ny + gz * nz >= 0) agree++;
        else against++;
      }
    }
    out[o.name === 'DS1' || o.material === 'DS2' ? 'outside' : o.name] = {
      name: o.name,
      material: o.material,
      positions: new Float32Array(pos),
      normals: new Float32Array(nrm),
      uvs: new Float32Array(uv),
      indices: pos.length / 3 < 65536 ? new Uint16Array(idx) : new Uint32Array(idx),
      faces: o.faces.length,
      windingAgrees: agree / Math.max(1, agree + against),
    };
  }
  return out;
}

// ---------------------------------------------------------------- the maps

const S2L = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  S2L[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
/** A linear value back to an sRGB byte. */
function l2s(v) {
  const x = v <= 0 ? 0 : v >= 1 ? 1 : v;
  const c = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(c * 255);
}

/**
 * The base colour and the opacity shrunk `k` times: the colour averaged in linear light and weighed by how much of each texel is
 * built (so the cut's edge keeps the hull's colour and not whatever lies under a hole), a block with nothing built taking its
 * plain average; the opacity averaged (each texel then holds exactly the share of its square that is built, which is what keeps
 * the lattice at a distance: the GPU's mipmaps average it on, and the drawing blends by it rather than testing it).
 */
function shrinkColour(col, opa, k) {
  const W = col.width / k;
  const H = col.height / k;
  const out = new Uint8Array(W * H * 4);
  const cc = col.channels;
  const oc = opa.channels;
  const n = k * k;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let rw = 0;
      let gw = 0;
      let bw = 0;
      let a = 0;
      for (let j = 0; j < k; j++) {
        let s = ((y * k + j) * col.width + x * k) * cc;
        let o = ((y * k + j) * opa.width + x * k) * oc;
        for (let i = 0; i < k; i++, s += cc, o += oc) {
          const w = opa.data[o] / 255;
          const lr = S2L[col.data[s]];
          const lg = S2L[col.data[s + 1]];
          const lb = S2L[col.data[s + 2]];
          r += lr;
          g += lg;
          b += lb;
          rw += lr * w;
          gw += lg * w;
          bw += lb * w;
          a += w;
        }
      }
      const q = (y * W + x) * 4;
      if (a > 1e-9) {
        out[q] = l2s(rw / a);
        out[q + 1] = l2s(gw / a);
        out[q + 2] = l2s(bw / a);
      } else {
        out[q] = l2s(r / n);
        out[q + 1] = l2s(g / n);
        out[q + 2] = l2s(b / n);
      }
      out[q + 3] = Math.round((a / n) * 255);
    }
  return { width: W, height: H, channels: 4, data: out };
}

/** One channel (or the first of several) averaged `k` times. */
function shrinkGrey(src, k, channel = 0) {
  const W = src.width / k;
  const H = src.height / k;
  const out = new Uint8Array(W * H);
  const c = src.channels;
  const n = k * k;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * src.width + x * k) * c + channel;
        for (let i = 0; i < k; i++, o += c) s += src.data[o];
      }
      out[y * W + x] = Math.round(s / n);
    }
  return { width: W, height: H, channels: 1, data: out };
}

/** A colour map of light (the glow) averaged `k` times in linear light, so a lamp keeps its whole light spread over its block. */
function shrinkLight(src, k) {
  const W = src.width / k;
  const H = src.height / k;
  const out = new Uint8Array(W * H * 3);
  const c = src.channels;
  const n = k * k;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * src.width + x * k) * c;
        for (let i = 0; i < k; i++, o += c) {
          r += S2L[src.data[o]];
          g += S2L[src.data[o + 1]];
          b += S2L[src.data[o + 2]];
        }
      }
      const q = (y * W + x) * 3;
      out[q] = l2s(r / n);
      out[q + 1] = l2s(g / n);
      out[q + 2] = l2s(b / n);
    }
  return { width: W, height: H, channels: 3, data: out };
}

/**
 * Which way the normal map's green runs: OpenGL's (green toward the picture's top, glTF's) or DirectX's (toward its bottom).
 * A true normal map is the slope of a height, whose two slopes' cross derivatives agree (no curl); read the wrong way round they
 * disagree by twice the height's mixed derivative. So each texel votes for the reading whose curl there is clearly the smaller
 * (texels flat either way, steep ones and those across an atlas seam vote nothing), every second texel of the source read.
 * Answers the votes. (This model's maps vote DirectX 5.3 million to 0.14 million outside, 6.9 to 1.3 inside.)
 */
export function normalConvention(nm, step = 2) {
  const { width: W, height: H, channels: c, data } = nm;
  let gl = 0;
  let dx = 0;
  const slope = new Float64Array(2);
  const at = (x, y) => {
    const i = (y * W + x) * c;
    const nz = data[i + 2] / 127.5 - 1;
    if (nz < 0.2) return false;
    slope[0] = -(data[i] / 127.5 - 1) / nz;
    slope[1] = (data[i + 1] / 127.5 - 1) / nz;
    return true;
  };
  for (let y = 1; y < H - 1; y += step)
    for (let x = 1; x < W - 1; x += step) {
      if (!at(x, y - 1)) continue;
      const up = slope[0];
      if (!at(x, y + 1)) continue;
      const dyHx = (slope[0] - up) / 2;
      if (!at(x - 1, y)) continue;
      const left = slope[1];
      if (!at(x + 1, y)) continue;
      const dxHy = (slope[1] - left) / 2;
      if (Math.abs(dyHx) > 1 || Math.abs(dxHy) > 1) continue;
      const cg = Math.abs(dyHx - dxHy);
      const cd = Math.abs(dyHx + dxHy);
      if (Math.max(cg, cd) < 0.02) continue;
      if (cg < cd * 0.8) gl++;
      else if (cd < cg * 0.8) dx++;
    }
  return { convention: gl >= dx ? 'opengl' : 'directx', votesOpenGl: gl, votesDirectX: dx };
}

/** A normal map averaged `k` times as vectors and made unit again, its green turned to glTF's way where `flipGreen`. */
function shrinkNormal(src, k, flipGreen) {
  const W = src.width / k;
  const H = src.height / k;
  const out = new Uint8Array(W * H * 3);
  const c = src.channels;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * src.width + x * k) * c;
        for (let i = 0; i < k; i++, o += c) {
          nx += src.data[o] / 127.5 - 1;
          ny += src.data[o + 1] / 127.5 - 1;
          nz += src.data[o + 2] / 127.5 - 1;
        }
      }
      if (flipGreen) ny = -ny;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const q = (y * W + x) * 3;
      out[q] = Math.round((nx / l + 1) * 127.5);
      out[q + 1] = Math.round((ny / l + 1) * 127.5);
      out[q + 2] = Math.round((nz / l + 1) * 127.5);
    }
  return { width: W, height: H, channels: 3, data: out };
}

/** Two grey maps (and a blank first channel) as glTF's metal-rough picture: green the roughness, blue the metal. */
function packSurface(rough, metal) {
  const n = rough.width * rough.height;
  const out = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[3 * i + 1] = rough.data[i];
    out[3 * i + 2] = metal.data[i];
  }
  return { width: rough.width, height: rough.height, channels: 3, data: out };
}

/** Whether every value of a grey map is one byte (a map that says nothing beyond a factor). */
function constantOf(grey) {
  const v = grey.data[0];
  for (let i = 1; i < grey.data.length; i++) if (grey.data[i] !== v) return null;
  return v;
}

// ---------------------------------------------------------------- the shell's cover by direction

/**
 * The outside's opacity laid out by direction from the middle (longitude `atan2(x, z)` across from -180 degrees, latitude down
 * from the north pole): each triangle of the shell drawn into the picture at its corners' directions, its built share read off
 * the shrunk opacity at the coordinate there. The inside is lit through this: a point inside is in the sun where the line from
 * it toward the sun leaves the shell through its cut. Texels no triangle reached take their neighbours': on this shell 1,746 of
 * the 131,072, every one in the three rows round each pole, where the triangles meeting the pole narrow to a point in longitude
 * and slip between the pixels' centres (the report's "filled from neighbours").
 */
export function coverByDirection(mesh, opa, W = COVER.width, H = COVER.height) {
  const cover = new Float32Array(W * H).fill(-1);
  const P = mesh.positions;
  const T = mesh.uvs;
  const I = mesh.indices;
  const sample = (u, v) => {
    const x = u * opa.width - 0.5;
    const y = v * opa.height - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const at = (xx, yy) => {
      const cx = xx < 0 ? 0 : xx >= opa.width ? opa.width - 1 : xx;
      const cy = yy < 0 ? 0 : yy >= opa.height ? opa.height - 1 : yy;
      return opa.data[(cy * opa.width + cx) * opa.channels + (opa.channels - 1)] / 255;
    };
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  const cs = [0, 0, 0];
  const rs = [0, 0, 0];
  const pole = [false, false, false];
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = I[t + k];
      const x = P[3 * i];
      const y = P[3 * i + 1];
      const z = P[3 * i + 2];
      const r = Math.sqrt(x * x + y * y + z * z) || 1;
      const s = y / r;
      pole[k] = Math.abs(s) > 0.99999;
      cs[k] = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * W;
      rs[k] = (0.5 - Math.asin(s < -1 ? -1 : s > 1 ? 1 : s) / Math.PI) * H;
    }
    // a corner at a pole takes the others' longitude; a triangle across the seam is laid whole on one side of it
    for (let k = 0; k < 3; k++) if (pole[k]) cs[k] = (cs[(k + 1) % 3] + cs[(k + 2) % 3]) / 2;
    const lo = Math.min(cs[0], cs[1], cs[2]);
    const hi = Math.max(cs[0], cs[1], cs[2]);
    if (hi - lo > W / 2) for (let k = 0; k < 3; k++) if (cs[k] < W / 2) cs[k] += W;
    const x0 = Math.floor(Math.min(cs[0], cs[1], cs[2]));
    const x1 = Math.ceil(Math.max(cs[0], cs[1], cs[2]));
    const y0 = Math.max(0, Math.floor(Math.min(rs[0], rs[1], rs[2])));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(rs[0], rs[1], rs[2])));
    const d = (cs[1] - cs[0]) * (rs[2] - rs[0]) - (cs[2] - cs[0]) * (rs[1] - rs[0]);
    if (Math.abs(d) < 1e-12) continue;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const b1 = ((px - cs[0]) * (rs[2] - rs[0]) - (cs[2] - cs[0]) * (py - rs[0])) / d;
        const b2 = ((cs[1] - cs[0]) * (py - rs[0]) - (px - cs[0]) * (rs[1] - rs[0])) / d;
        const b0 = 1 - b1 - b2;
        if (b0 < -1e-6 || b1 < -1e-6 || b2 < -1e-6) continue;
        const i0 = I[t];
        const i1 = I[t + 1];
        const i2 = I[t + 2];
        const u = b0 * T[2 * i0] + b1 * T[2 * i1] + b2 * T[2 * i2];
        const v = b0 * T[2 * i0 + 1] + b1 * T[2 * i1 + 1] + b2 * T[2 * i2 + 1];
        const xx = ((x % W) + W) % W;
        cover[y * W + xx] = sample(u, v);
      }
  }
  let missed = 0;
  for (let i = 0; i < cover.length; i++) if (cover[i] < 0) missed++;
  // fill what no triangle reached from its row's neighbours (wrapping round), else built
  for (let pass = 0; pass < 8 && missed; pass++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (cover[i] >= 0) continue;
        let s = 0;
        let n = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          const v = cover[yy * W + ((x + dx + W) % W)];
          if (v >= 0) {
            s += v;
            n++;
          }
        }
        if (n) cover[i] = s / n;
      }
  }
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = Math.round((cover[i] < 0 ? 1 : cover[i]) * 255);
  return { width: W, height: H, channels: 1, data: out, missed };
}

/** The unbuilt side's middle (the cut's share weighed by area, a unit direction) and how much of the sphere it is. */
export function unbuiltOf(cover) {
  const { width: W, height: H, data } = cover;
  let x = 0;
  let y = 0;
  let z = 0;
  let open = 0;
  let all = 0;
  for (let r = 0; r < H; r++) {
    const lat = Math.PI / 2 - ((r + 0.5) / H) * Math.PI;
    const cl = Math.cos(lat);
    for (let c = 0; c < W; c++) {
      const lon = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
      const w = (1 - data[r * W + c] / 255) * cl;
      x += w * cl * Math.sin(lon);
      y += w * Math.sin(lat);
      z += w * cl * Math.cos(lon);
      open += w;
      all += cl;
    }
  }
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return { dir: [x / l, y / l, z / l], share: open / all };
}

/** The dish's middle: the direction of the shell's corners sunk under 0.98 of its radius (the superlaser's bowl), weighed alike. */
export function dishOf(mesh) {
  const P = mesh.positions;
  let x = 0;
  let y = 0;
  let z = 0;
  let n = 0;
  let deepest = 1;
  for (let i = 0; i < P.length; i += 3) {
    const r = Math.sqrt(P[i] * P[i] + P[i + 1] * P[i + 1] + P[i + 2] * P[i + 2]);
    if (r < deepest) deepest = r;
    if (r < 0.98) {
      x += P[i] / r;
      y += P[i + 1] / r;
      z += P[i + 2] / r;
      n++;
    }
  }
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return { dir: [x / l, y / l, z / l], corners: n, deepest };
}

// ---------------------------------------------------------------- the GLB

const round6 = (v) => Math.round(v * 1e6) / 1e6;

/**
 * The two meshes and their materials as one GLB, its pictures beside it by name (glTF's `uri`), so the file opens in any glTF
 * viewer with its maps and the game reads it through three's loader. The converter's `glb.mjs` is shaped round SWG's shader
 * entries (its mirror of X, its spec stamps, its detail sets) and none of that fits a bought model, so this writes its own.
 */
export function buildGlb(meshes, materials, images, sceneExtras) {
  const views = [];
  const accessors = [];
  const parts = [];
  let length = 0;
  const view = (arr, target) => {
    const bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target });
    parts.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return views.length - 1;
  };
  const accessor = (arr, type, componentType, target, bounds) => {
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    const a = { bufferView: view(arr, target), componentType, count: arr.length / n, type };
    if (bounds) {
      const min = Array(n).fill(Infinity);
      const max = Array(n).fill(-Infinity);
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] < min[i % n]) min[i % n] = arr[i];
        if (arr[i] > max[i % n]) max[i % n] = arr[i];
      }
      a.min = min.map(round6);
      a.max = max.map(round6);
    }
    accessors.push(a);
    return accessors.length - 1;
  };
  const gltfMeshes = meshes.map((m, i) => ({
    name: m.name,
    primitives: [
      {
        attributes: {
          POSITION: accessor(m.positions, 'VEC3', 5126, 34962, true),
          NORMAL: accessor(m.normals, 'VEC3', 5126, 34962, false),
          TEXCOORD_0: accessor(m.uvs, 'VEC2', 5126, 34962, false),
        },
        indices: accessor(m.indices, 'SCALAR', m.indices instanceof Uint16Array ? 5123 : 5125, 34963, false),
        material: i,
        mode: 4,
      },
    ],
  }));
  const json = {
    asset: { version: '2.0', generator: 'swg3js tools/deathstar' },
    scene: 0,
    scenes: [{ name: 'death-star-2', nodes: meshes.map((_, i) => i), extras: sceneExtras }],
    nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
    meshes: gltfMeshes,
    materials,
    // clamped at the edges: the maps are atlases, and a texel of one edge has no business in the other's mipmaps
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: images.map((uri) => ({ uri })),
    textures: images.map((_, i) => ({ source: i, sampler: 0 })),
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(parts);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'latin1');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, bin]);
}

// ---------------------------------------------------------------- the import

/** The textures folder: the one given, the bought folder's own `Textures`, or the rar read into a folder of the system's temp. */
function texturesFolder(src, given, log) {
  if (given) return { dir: resolve(given), temp: null };
  const inside = join(src, SOURCE.textures);
  if (existsSync(join(inside, 'ds2_BaseColor.png'))) return { dir: inside, temp: null };
  const rar = join(src, SOURCE.rar);
  if (!existsSync(rar)) throw new Error(`no ${SOURCE.rar} and no ${SOURCE.textures} folder in ${src} (or pass --textures=<folder of the maps>)`);
  // Windows' own tar reads a rar (the first tar on a Windows PATH is often git's, which cannot); a Mac's tar is the same bsdtar
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const temp = mkdtempSync(join(tmpdir(), 'swg3js-deathstar-'));
  log(`reading ${SOURCE.rar} into ${temp}`);
  try {
    execFileSync(tar, ['-xf', rar, '-C', temp], { stdio: 'ignore' });
  } catch (err) {
    rmSync(temp, { recursive: true, force: true });
    throw new Error(`${tar} could not read ${SOURCE.rar} (${err.message}); read it yourself and pass --textures=<its Textures folder>`);
  }
  return { dir: join(temp, SOURCE.textures), temp };
}

/**
 * The import: `src` the bought folder, `out` the pack's folder (written whole each time, nothing else in it touched).
 * Answers the report's numbers. `opts.sizes` moves the maps' sizes; `opts.textures` names a folder of the maps already read.
 */
export function importDeathStar(src, out, opts = {}) {
  const log = opts.log ?? (() => {});
  const sizes = { ...SIZES, ...(opts.sizes ?? {}) };
  const t0 = Date.now();
  src = resolve(src);
  const objPath = join(src, SOURCE.obj);
  if (!existsSync(objPath)) throw new Error(`no ${SOURCE.obj} in ${src}`);
  const hashes = {};
  const objBuf = readFileSync(objPath);
  hashes[SOURCE.obj] = sha256(objBuf);
  const rarPath = join(src, SOURCE.rar);
  if (existsSync(rarPath)) hashes[SOURCE.rar] = sha256(readFileSync(rarPath));
  log(`reading ${SOURCE.obj}`);
  const objects = readObj(objBuf.toString('utf8'));
  const outside = objects.outside;
  const inside = objects.inside;
  if (!outside || !inside) throw new Error(`${SOURCE.obj} has no outside (DS1) or no inside object: ${Object.keys(objects).join(', ')}`);
  outside.name = 'outside';
  inside.name = 'inside';

  const tex = texturesFolder(src, opts.textures, log);
  const files = {};
  const report = { surfaces: {} };
  try {
    const read = (name) => {
      const buf = readFileSync(join(tex.dir, `${name}.png`));
      hashes[`Textures/${name}.png`] = sha256(buf);
      return readPng(buf, name);
    };
    for (const [surface, prefix, size] of [
      ['outside', 'ds2', sizes.outside],
      ['inside', 'inside_DS2', sizes.inside],
    ]) {
      log(`${surface}: the maps at ${size}`);
      const r = (report.surfaces[surface] = { size });
      const opa = read(`${prefix}_Opacity`);
      const k = opa.width / size;
      if (!Number.isInteger(k) || k < 1 || opa.width % size) throw new Error(`${surface}: ${size} does not divide the source's ${opa.width}`);
      const col = read(`${prefix}_BaseColor`);
      // the base colour's own alpha against the opacity map (the same picture in this source)
      if (col.channels === 4) {
        let d = 0;
        for (let i = 0; i < col.width * col.height; i++) d += Math.abs(col.data[4 * i + 3] - opa.data[i * opa.channels]);
        r.alphaVsOpacity = Number((d / (col.width * col.height)).toFixed(4));
      }
      const colour = shrinkColour(col, opa, k);
      files[`${surface}-color.png`] = writePng(colour.width, colour.height, 4, colour.data);
      const opaSmall = shrinkGrey(opa, k);
      if (surface === 'outside') r.opaque = opaSmall;
      const nm = read(`${prefix}_Normal`);
      const conv = normalConvention(nm);
      r.normals = conv.convention;
      r.votes = { opengl: conv.votesOpenGl, directx: conv.votesDirectX };
      const normal = shrinkNormal(nm, k, conv.convention === 'directx');
      files[`${surface}-normal.png`] = writePng(normal.width, normal.height, 3, normal.data);
      const rough = shrinkGrey(read(`${prefix}_Roughness`), k);
      const metal = shrinkGrey(read(`${prefix}_Metallic`), k);
      const metalFlat = constantOf(metal);
      r.metal = metalFlat === null ? 'a map' : `${metalFlat} everywhere`;
      // a map that is one value is a factor (the outside's metal is nought everywhere): its picture is the roughness alone, grey
      if (metalFlat !== null) {
        files[`${surface}-surface.png`] = writePng(rough.width, rough.height, 1, rough.data);
        r.metalFactor = metalFlat / 255;
      } else {
        const s = packSurface(rough, metal);
        files[`${surface}-surface.png`] = writePng(s.width, s.height, 3, s.data);
        r.metalFactor = 1;
      }
      const glow = shrinkLight(read(`${prefix}_Emissive`), k);
      let lit = 0;
      for (let i = 0; i < glow.data.length; i += 3) if (glow.data[i] || glow.data[i + 1] || glow.data[i + 2]) lit++;
      r.glowTexels = lit;
      files[`${surface}-glow.png`] = writePng(glow.width, glow.height, 3, glow.data);
    }
  } finally {
    if (tex.temp) rmSync(tex.temp, { recursive: true, force: true });
  }

  log('the shell by direction');
  const cover = coverByDirection(outside, report.surfaces.outside.opaque);
  delete report.surfaces.outside.opaque;
  files['shell-cover.png'] = writePng(cover.width, cover.height, 1, cover.data);
  const unbuilt = unbuiltOf(cover);
  const dish = dishOf(outside);
  report.cover = { width: cover.width, height: cover.height, missed: cover.missed, unbuiltShare: Number(unbuilt.share.toFixed(4)) };
  report.unbuilt = unbuilt.dir.map(round6);
  report.dish = dish.dir.map(round6);
  report.dishDeepest = round6(dish.deepest);
  report.winding = { outside: Number(outside.windingAgrees.toFixed(4)), inside: Number(inside.windingAgrees.toFixed(4)) };
  report.meshes = {};
  for (const m of [outside, inside]) report.meshes[m.name] = { faces: m.faces, vertices: m.positions.length / 3, triangles: m.indices.length / 3 };

  const so = report.surfaces.outside;
  const si = report.surfaces.inside;
  const materials = [
    {
      name: 'outside',
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: so.metalFactor, roughnessFactor: 1, metallicRoughnessTexture: { index: 2 } },
      normalTexture: { index: 1 },
      emissiveTexture: { index: 3 },
      emissiveFactor: [1, 1, 1],
      // the cut is blended by its built share (never tested), and both its faces drawn: the far half seen through the near one's cut
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'inside',
      pbrMetallicRoughness: { baseColorTexture: { index: 4 }, metallicFactor: si.metalFactor, roughnessFactor: 1, metallicRoughnessTexture: { index: 6 } },
      normalTexture: { index: 5 },
      emissiveTexture: { index: 7 },
      emissiveFactor: [1, 1, 1],
      alphaMode: 'MASK',
      alphaCutoff: 0.5,
      doubleSided: true,
    },
  ];
  const images = ['outside-color.png', 'outside-normal.png', 'outside-surface.png', 'outside-glow.png', 'inside-color.png', 'inside-normal.png', 'inside-surface.png', 'inside-glow.png'];
  const extras = {
    radius: 1,
    sourceRadius: SOURCE_RADIUS,
    // the game's numbers: the cover picture, the dish's middle and the unbuilt side's (unit directions in the model's axes)
    cover: 'shell-cover.png',
    coverLayout: 'longitude atan2(x, z) from -180 degrees across, latitude from the north pole down',
    dish: report.dish,
    unbuilt: report.unbuilt,
    unbuiltShare: report.cover.unbuiltShare,
    normals: 'opengl',
  };
  files['death-star-2.glb'] = buildGlb([outside, inside], materials, images, extras);
  files['CREDITS.md'] = Buffer.from(creditsText(hashes, sizes, report), 'utf8');

  mkdirSync(out, { recursive: true });
  report.files = {};
  for (const name of Object.keys(files).sort()) {
    writeFileSync(join(out, name), files[name]);
    report.files[name] = files[name].length;
  }
  report.bytes = Object.values(report.files).reduce((a, b) => a + b, 0);
  report.hashes = hashes;
  report.ms = Date.now() - t0;
  return report;
}

/** CREDITS.md: who made it, where it was bought, under which licence, what was done to it, and the hash of every file read. */
export function creditsText(hashes, sizes, report) {
  const lines = [
    '# Death Star 2',
    '',
    `"${CREDIT.title}" by ${CREDIT.author}, ${CREDIT.listing}:`,
    `${CREDIT.url}`,
    '',
    `Bought ${CREDIT.bought}, under CGTrader's ${CREDIT.licence} licence,`,
    'which lets the buyer use the model "multiple times in your projects, with no limits" (a video game among them); the',
    'designer keeps the rights to the model. The listing says the mesh is a complete sphere and the holes are made by opacity.',
    '',
    'What this folder holds is the game-ready form the project made from it (`npm run deathstar -- import`, `tools/deathstar/`):',
    `one GLB of its two meshes (the outside and the inside, at radius 1), its maps shrunk to ${sizes.outside} (outside) and`,
    `${sizes.inside} (inside), its normal maps in glTF's convention, and a ${COVER.width} by ${COVER.height} picture of the shell's`,
    'cover by direction for the inside\'s shadow. The bought files themselves (the FBX, the OBJ, the C4D, the 8K maps, the zip and',
    'the rar) are never committed, copied into the repository or published.',
    '',
    'The files read, by SHA-256:',
    '',
  ];
  for (const name of Object.keys(hashes).sort()) lines.push(`- \`${name}\`: \`${hashes[name]}\``);
  lines.push('');
  lines.push(`Meshes: the outside ${report.meshes.outside.triangles} triangles, the inside ${report.meshes.inside.triangles}.`);
  lines.push('');
  return lines.join('\n');
}

/** The report as lines for the command line. */
export function reportLines(r, out) {
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  const lines = [];
  lines.push(`wrote ${out}: ${Object.keys(r.files).length} files, ${(r.bytes / 1048576).toFixed(2)} MB, in ${(r.ms / 1000).toFixed(1)} s`);
  for (const [name, n] of Object.entries(r.files)) lines.push(`  ${name}  ${kb(n)}`);
  for (const [name, m] of Object.entries(r.meshes)) lines.push(`${name}: ${m.faces} faces, ${m.triangles} triangles, ${m.vertices} vertices (winding agrees with its normals on ${(100 * r.winding[name]).toFixed(1)}%)`);
  for (const [name, s] of Object.entries(r.surfaces)) lines.push(`${name} maps at ${s.size}: normals ${s.normals} (texels voting OpenGL ${s.votes.opengl}, DirectX ${s.votes.directx}; written as glTF's OpenGL), metal ${s.metal}, ${s.glowTexels} glowing texels, base colour alpha off the opacity by ${s.alphaVsOpacity}`);
  lines.push(`the shell by direction: ${r.cover.width} by ${r.cover.height}, ${r.cover.missed} texels filled from neighbours, ${(100 * r.cover.unbuiltShare).toFixed(1)}% of the sphere unbuilt`);
  lines.push(`the unbuilt side's middle ${JSON.stringify(r.unbuilt)}, the dish's ${JSON.stringify(r.dish)} (its bowl ${((1 - r.dishDeepest) * 100).toFixed(1)}% of the radius deep)`);
  return lines;
}
