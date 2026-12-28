// Which converted models hold a surface the way an older reading of its shader left it, and those alone converted again
// (`npm run swg -- surfaces <swg-dir> <out-dir>`).
//
// Three kinds of surface were read wrongly or in part, on one model in twenty: one with other pictures laid over its own (ivy,
// moss, dirt: `layers.mjs`), which was drawn with its first picture alone; a pane of glass with a picture, which was cut out at
// half its alpha and so was mostly gone; and a detail map kept in another coordinate set than the second. The models that wear
// none of them would come out of a conversion to the byte as they are, so a whole conversion for the sake of the rest is twenty
// models' work for one.
//
// A model's materials are named for their shaders, so the file itself says what it wears and how. A model converted again is held
// to the file it takes the place of: the same nodes, the same pieces, the same corners and the same rooms, or it is not written. So
// what the pack says of it beside it (its box, its rooms, its doors, its levels) goes on being true, and nothing else of the pack
// is touched. The levels the converter made itself lie inside the file and are made again (`madelods.mjs`).
//
// Nothing here opens an archive or writes a model: the command hands in what does (`convert`).
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasMadeLevels, madeScene } from './madelods.mjs';
import { filesUnder, putInPlace, readGlbHead } from './pictureRecord.mjs';

/**
 * What a pack's `surfaceFormat` is written at, in its manifest, by whatever converts its models and by the command. Apart from
 * `MATERIAL_FORMAT`, which asks for everything again: this asks for the few that hold such a surface.
 */
export const SURFACE_FORMAT = 1;

/**
 * The packs `status` holds to it, beside the worlds: those with models that wear such a surface. The people and the wardrobes have
 * no manifest of the kind and six models with a pane of glass between them, which their own commands convert.
 */
export const SURFACE_PACKS = ['gallery', 'props', 'doors', 'spawns', 'weapons'];

/** Whether a pack's models may hold one still the old way: its manifest is there, of the material format, and does not say. */
export function surfacesBehind(manifest, materialFormat) {
  return !!manifest && (manifest.materialFormat ?? 1) >= materialFormat && (manifest.surfaceFormat ?? 0) < SURFACE_FORMAT;
}

const slashes = (s) => String(s ?? '').replace(/\\/g, '/').toLowerCase();

/**
 * What a model holds the old way, by its file's JSON: `[{ shader, why }]`, one a material. `kindOf(shader)` says what the shader's
 * reading comes to now: `{ layers, glass, detail }`, each true where it has one. A detail map on another set leaves no mark of its
 * own in the file, so in a pack that does not say it was looked at, every model with one is taken for an old one.
 */
export function oldSurfaces(json, kindOf) {
  const out = [];
  for (const m of json.materials ?? []) {
    const k = kindOf(m.name);
    if (k.layers && !m.extras?.swg?.layers && !m.extras?.swgNoLayers) out.push({ shader: slashes(m.name), why: 'layers' });
    else if (k.glass && m.alphaMode === 'MASK') out.push({ shader: slashes(m.name), why: 'glass' });
    else if (k.detail) out.push({ shader: slashes(m.name), why: 'detail' });
  }
  return out;
}

/** A model in words that a new reading of its surfaces must leave alone: its nodes, and each piece's shader, corners and triangles. */
function standOf(json) {
  const cut = madeScene(json)?.extras.swgMadeLods.before;
  const of = (list, n) => (cut ? (list ?? []).slice(0, n) : list ?? []);
  const count = (i) => json.accessors[i].count;
  const box = (i) => [json.accessors[i].min, json.accessors[i].max];
  return {
    scenes: (json.scenes ?? []).filter((s) => !s.extras?.swgMadeLods).map((s) => [s.name ?? null, s.nodes ?? []]),
    nodes: of(json.nodes, cut?.nodes).map(({ name, mesh, children, translation, rotation, scale, matrix, extras }) => ({ name, mesh, children, translation, rotation, scale, matrix, extras })),
    meshes: of(json.meshes, cut?.meshes).map((m) => ({
      name: m.name,
      pieces: m.primitives.map((p) => ({
        shader: slashes(json.materials?.[p.material]?.name),
        corners: count(p.attributes.POSITION),
        triangles: p.indices === undefined ? null : count(p.indices) / 3,
        box: box(p.attributes.POSITION),
        // Every attribute but the coordinate sets past the first, which are what a new reading may add.
        wears: Object.keys(p.attributes).filter((a) => !/^TEXCOORD_[1-9]$/.test(a)).sort(),
      })),
    })),
  };
}

/** Why a new conversion may not take an old one's place, or null where the two are the same model but for how its surfaces are drawn. */
export function standsApart(was, now) {
  const a = standOf(was);
  const b = standOf(now);
  for (const part of ['nodes', 'meshes', 'scenes']) {
    if (a[part].length !== b[part].length) return `${b[part].length} ${part} where there were ${a[part].length}`;
    for (let i = 0; i < a[part].length; i++) {
      if (JSON.stringify(a[part][i]) !== JSON.stringify(b[part][i])) return `its ${part === 'nodes' ? 'node' : part === 'meshes' ? 'mesh' : 'scene'} ${a[part][i].name ?? i} is another`;
    }
  }
  return null;
}

/** Every row of a pack's manifest that names one of its model files, by the file: a world's things and plants, a furniture row, a door, a weapon. */
export function rowsByFile(manifest) {
  const out = new Map();
  const add = (row, kind) => {
    if (typeof row?.file !== 'string' || !/\.glb$/i.test(row.file)) return;
    if (!out.has(row.file)) out.set(row.file, []);
    out.get(row.file).push({ row, kind });
  };
  for (const [kind, list] of Object.entries(manifest?.categories ?? {})) if (Array.isArray(list)) for (const row of list) add(row, kind);
  for (const kind of ['models', 'weapons']) if (Array.isArray(manifest?.[kind])) for (const row of manifest[kind]) add(row, kind);
  return out;
}

/** A JSON file written whole beside itself and put in its place, and only where it says something else than it did. */
function writeManifest(path, manifest, indent) {
  const text = JSON.stringify(manifest, null, indent);
  if (text === readFileSync(path, 'utf8')) return;
  writeFileSync(`${path}.part`, text);
  putInPlace(`${path}.part`, path);
}

/**
 * One pack's models that hold a surface the old way, converted again in place. Answers what was done:
 *
 *   { models, old, made, refused: [[file, why]], strays: [[file, why]], skinned: [file], kinds: { layers, glass, detail } }
 *
 * `skinned` are bodies, or one stood still: made from a skeleton, by another road than this. `strays` are files nothing of the pack
 * names (an older command's leavings) and nothing in the archives answers to: nobody draws them.
 *
 * `kindOf` as `oldSurfaces` takes it. `sourcesOf(row, kind, json)`: what the model was converted from, best first, each
 * `{ path, opts }` for `convert(path, to, opts)`, which writes the file and answers its levels (`lods`, or null). `dryRun` says what
 * would be done and writes nothing.
 *
 * The manifest is written before the models: a row whose made levels are to be made again loses them first, so a run stopped in the
 * middle leaves a pack whose rows name nothing that is not there, and the next one goes on where it stopped (a model already done
 * says so). It is stamped last, and only when every old model of it was done.
 */
export function redoSurfaces(packDir, { kindOf, sourcesOf, convert, dryRun = false, log = () => {} }) {
  const path = join(packDir, 'manifest.json');
  const text = readFileSync(path, 'utf8');
  const manifest = JSON.parse(text);
  // Each command writes its manifest at an indent of its own, which this keeps.
  const indent = /^\{\n( +)/.exec(text)?.[1].length ?? 0;
  const out = { models: 0, old: 0, made: 0, refused: [], strays: [], skinned: [], kinds: { layers: 0, glass: 0, detail: 0 } };
  const rows = rowsByFile(manifest);
  const todo = [];
  for (const file of filesUnder(packDir).filter((f) => /\.glb$/i.test(f))) {
    out.models++;
    let json;
    try {
      ({ json } = readGlbHead(join(packDir, file)));
    } catch (err) {
      out.refused.push([file, err.message]);
      continue;
    }
    const old = oldSurfaces(json, kindOf);
    if (!old.length) continue;
    if (json.skins?.length || rows.get(file)?.some(({ row }) => row.skeletal)) {
      out.skinned.push(file);
      continue;
    }
    out.old++;
    for (const why of new Set(old.map((o) => o.why))) out.kinds[why]++;
    todo.push({ file, json, rows: rows.get(file) ?? [] });
  }
  if (dryRun) return out;
  const made = todo.filter((t) => t.rows.some(({ row }) => hasMadeLevels(row)));
  for (const t of made) for (const { row } of t.rows) if (hasMadeLevels(row)) delete row.lods;
  if (made.length) writeManifest(path, manifest, indent);
  for (const t of todo) {
    const at = join(packDir, t.file);
    const part = `${at}.part`;
    let why = 'nothing says what it was converted from';
    let done = false;
    for (const s of sourcesOf(t.rows[0]?.row ?? null, t.rows[0]?.kind ?? null, t.json, t.file)) {
      try {
        const lods = convert(s.path, part, s.opts);
        why = standsApart(t.json, readGlbHead(part).json);
        const own = t.rows.find(({ row }) => row.lods);
        if (!why && own && JSON.stringify(own.row.lods) !== JSON.stringify(lods)) why = 'its levels are others';
        if (why) continue;
        putInPlace(part, at);
        done = true;
        break;
      } catch (err) {
        why = err.message;
      }
    }
    rmSync(part, { force: true });
    if (done) {
      out.made++;
      log(`  ${t.file}`);
    } else (t.rows.length ? out.refused : out.strays).push([t.file, why]);
  }
  if (!out.refused.length) {
    manifest.surfaceFormat = SURFACE_FORMAT;
    writeManifest(path, manifest, indent);
  }
  return out;
}
