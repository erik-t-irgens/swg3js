// The cloud bench's measuring, off the driver's thread: `bench.mjs` hands each shot's files and its view's measures to this
// module in a worker thread (so the next view stands while the last is measured), or calls `runMeasures` itself.
import { parentPort, isMainThread } from 'node:worker_threads';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { encodePng } from '../../png.mjs';
import { loadPng, cropWidth, cloudShare, grain, speck, colourBoxes, edge, outline, baseLine, texture, elementAngle, sawtooth, ghost, degPerPx, medianSpread, flicker } from './measure.mjs';

/** The photo reader's boxes (fractions of his photo's frame), from the local config's `boxes` file, by photo. */
let BOXES = null;
function boxesOf(file, id) {
  if (!BOXES) BOXES = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) : {};
  return BOXES[id] ?? null;
}

/**
 * A view's measures for one build (`base` or `tree`): a measure's own box for that build where it names one (`boxBase`, `boxTree`,
 * pass 3's W2b fix 2), else its `box`. A layout wave moves the clouds under a fixed box, so a measure that judges one heap (its
 * specks, holes and outline) is aimed at like clouds in each build; a measure with one box reads both alike.
 */
export function measuresFor(measures, build) {
  const key = build === 'base' ? 'boxBase' : 'boxTree';
  return (measures ?? []).map((m) => (m && m[key] ? { ...m, box: m[key] } : m));
}

/** One measure of a picture (and its clouds-off twin): `spec` is a views.json measure. */
export function measureOne(spec, img, off, ctx) {
  const dpp = degPerPx(ctx.fov ?? 60, img.h);
  switch (spec.m) {
    case 'share': return off ? cloudShare(img, off, spec.box) : null;
    case 'grain': return grain(img, { box: spec.box, off });
    case 'speck': return speck(img, { box: spec.box, off });
    case 'colour': {
      const boxes = typeof spec.boxes === 'string' ? boxesOf(ctx.boxesFile, spec.boxes) : spec.boxes;
      if (!boxes) return { error: `no boxes for ${spec.boxes} (the config's boxes file)` };
      return colourBoxes(img, { boxes, off });
    }
    case 'edge': return edge(img, spec.box, { speckPx: spec.speckPx ?? 16, degPerPx: dpp });
    case 'outline': return outline(img, spec.box);
    case 'baseLine': return baseLine(img, spec.box, { sign: spec.sign ?? 1 });
    case 'texture': return texture(img, spec.box);
    case 'element': return elementAngle(img, spec.box, dpp);
    case 'sawtooth': return sawtooth(img, spec.box);
    default: return { error: `no measure ${spec.m}` };
  }
}

/** Every measure of one capture (cropped to the photo's field already) against its twin. */
function measureAll(job, img, off) {
  const out = {};
  for (const spec of job.measures) {
    if (spec.shot && job.shot && spec.shot !== job.shot) continue;
    try { out[spec.as ?? spec.m] = measureOne(spec, img, off, job); } catch (e) { out[spec.as ?? spec.m] = { error: String(e?.message ?? e) }; }
  }
  return out;
}

/**
 * A job: `{ kind, files: { on, off } | { moving: [...], still: [...] }, crop, fov, measures, shot, boxesFile, drop }`. A still
 * or a strip frame is measured inside the photo's field when `crop` is set; `on` may be a list of captures of the same settled
 * picture (one twin for all), and then each measure is the median over them (`medianSpread`), the answer's `spread` holding
 * each number's [least, most] and `captures` the count. A pass's frames are each measured and its ghost share read frame
 * against still. `drop` lists files to delete once read (the twins, and PNGs the page does not show).
 */
export function runMeasures(job) {
  let out = {};
  let spread = null;
  let captures = 1;
  const t0 = Date.now();
  try {
    if (job.kind === 'pass') {
      const ghosts = [], gm = [], gs = [];
      for (let k = 0; k < job.files.moving.length; k++) {
        const a = loadPng(job.files.moving[k]), b = loadPng(job.files.still[k]);
        ghosts.push(ghost(a, b));
        gm.push(grain(a));
        gs.push(grain(b));
      }
      const col = (rows, key) => rows.map((r) => r[key]);
      out.ghost = { over6: Math.max(...col(ghosts, 'over6')), over6s: col(ghosts, 'over6'), meanAbs: col(ghosts, 'meanAbs'), signed: col(ghosts, 'signed') };
      out.grain = { grainAll: Math.max(...col(gm, 'grainAll')), moving: col(gm, 'grainAll'), still: col(gs, 'grainAll'), litMoving: col(gm, 'grain'), litStill: col(gs, 'grain') };
    } else {
      const ons = Array.isArray(job.files.on) ? job.files.on : [job.files.on];
      const offWhole = job.files.off && existsSync(job.files.off) ? loadPng(job.files.off) : null;
      const off = job.crop && offWhole ? cropWidth(offWhole, job.crop) : offWhole;
      const imgs = ons.map((f) => loadPng(f));
      const each = imgs.map((img) => measureAll(job, job.crop ? cropWidth(img, job.crop) : img, off));
      captures = each.length;
      if (each.length === 1) out = each[0];
      else { const r = medianSpread(each); out = r.median ?? {}; spread = r.spread; }
      // The static wave (the owner's `flicker.py`): the flicker over the captures, on the whole frame as his script reads it,
      // and its map beside the shots where the job names a file for it.
      if (imgs.length >= 2 && offWhole) {
        try {
          const f = flicker(imgs, offWhole, { map: !!job.flickerMap });
          if (f) {
            if (f.map && job.flickerMap) writeFileSync(job.flickerMap, encodePng(f.map.w, f.map.h, f.map.rgba));
            delete f.map;
            out.flicker = f;
          }
        } catch (e) { out.flicker = { error: String(e?.message ?? e) }; }
      }
    }
  } catch (e) {
    out.error = String(e?.stack ?? e);
  }
  for (const f of job.drop ?? []) { try { unlinkSync(f); } catch { /* gone */ } }
  return { id: job.id, ms: Date.now() - t0, measures: out, spread, captures };
}

if (!isMainThread && parentPort) parentPort.on('message', (job) => parentPort.postMessage(runMeasures(job)));
