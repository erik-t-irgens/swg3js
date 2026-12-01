// The cloud bench's page (`<out>/index.html`, local and never published) and its reading of the briefs' targets. For each view:
// his photo and the reference library's pictures named in the local config (read from their own paths, never copied), then
// the base, then the wave (and the dial's A/B), side by side, with each measure's box cropped at 2.5 times; a table of every
// measure against its target (the median of a still's captures, with their spread), met, missed or unsure where the spread
// crosses it, and which exposure each comparison stood at. `results.json` beside it is the same for agents.
import { writeFileSync, existsSync, openSync, readSync, closeSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const W = 1584, H = 805;
const J = JSON.stringify;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (x) => (typeof x === 'number' ? (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) : x === null || x === undefined ? '-' : Array.isArray(x) ? x.map(fmt).join(', ') : String(x));

/** A value down a dotted path of a shot's measures ('base line.rmsShare': the measure named 'base line', then its field). */
export function valueAt(measures, at) {
  if (!measures) return null;
  const [name, ...rest] = at.split('.');
  let v = measures[name];
  for (const k of rest) { if (v === null || v === undefined) return null; v = v[k]; }
  return typeof v === 'number' ? v : v ?? null;
}

/** Numeric leaves averaged over a strip's frames (each frame's measures alike), the strip's own figure. */
export function meanOf(list) {
  const out = {};
  const walk = (o, into, rows) => {
    for (const k of Object.keys(o)) {
      const vals = rows.map((r) => r?.[k]);
      if (vals.every((x) => typeof x === 'number')) into[k] = vals.reduce((a, b) => a + b, 0) / vals.length;
      else if (vals.every((x) => x && typeof x === 'object' && !Array.isArray(x))) { into[k] = {}; walk(o[k], into[k], vals); }
    }
  };
  const rows = list.filter(Boolean);
  if (rows.length) walk(rows[0], out, rows);
  return out;
}

/** Whether a value meets a target: '<', '<=', 'between' [a, b], '~' (within tol), 'info' (null: only read). */
export function meets(t, v) {
  if (typeof v !== 'number') return null;
  switch (t.op) {
    case '<': return v < t.value;
    case '<=': return v <= t.value;
    case 'between': return v >= t.value[0] && v <= t.value[1];
    case '~': return Math.abs(v - t.value) <= (t.tol ?? 0);
    default: return null;
  }
}

/** A spread's [least, most] down a dotted path (`valueAt`'s), or null where there is none. */
export function spreadAt(spread, at) {
  if (!spread) return null;
  const [name, ...rest] = at.split('.');
  let v = spread[name];
  for (const k of rest) { if (v === null || v === undefined || Array.isArray(v)) return null; v = v[k]; }
  return Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number') ? v : null;
}

/**
 * Whether a target is unsure: the captures' spread [least, most] crosses it, so some captures meet it and some do not (for a
 * band, 'between' or '~', the spread reaches both inside and outside it). A target is judged on the median; this marks it.
 */
export function unsureOf(t, v, lohi) {
  if (!lohi || meets(t, v) === null) return false;
  const [lo, hi] = lohi;
  if (lo === hi) return false;
  let a, b;
  switch (t.op) {
    case '<': case '<=': return meets(t, lo) !== meets(t, hi);
    case 'between': [a, b] = t.value; break;
    case '~': a = t.value - (t.tol ?? 0); b = t.value + (t.tol ?? 0); break;
    default: return false;
  }
  return !(lo >= a && hi <= b) && !(hi < a || lo > b);
}

/** One end (0 least, 1 most) of every [least, most] in a spread, in the measures' own shape (a strip's frames are meaned). */
function endOf(spread, i) {
  if (!spread || typeof spread !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(spread)) {
    if (Array.isArray(v)) { if (typeof v[i] === 'number') out[k] = v[i]; } else if (v && typeof v === 'object') out[k] = endOf(v, i);
  }
  return out;
}

/** Which exposure a shot stood at, in words: its own eye, or held at the base's. */
export function exposureWords(rec) {
  const e = rec?.exposure;
  if (!e) return null;
  if (e.used === 'shared') return e.role === 'reference' ? `shared: the base's own eye, ${fmt(e.exposure)}, the wave held at it` : `shared: held at the base's ${fmt(e.base?.exposure)}`;
  return e.used === 'own' ? `own eye${e.note ? ` (${e.note})` : ''}` : String(e.used);
}

/**
 * Every target of every view run, for each shot and build (a strip's over its frames' mean): each build's figure (the median
 * of its captures), its spread [least, most] where there were several, whether it meets the target, whether it is unsure,
 * and which exposure the base and the wave stood at.
 */
export function evaluateTargets(results, viewDefs) {
  const rows = [];
  for (const def of viewDefs) {
    const r = results.views[def.id];
    if (!r || !def.targets) continue;
    const builds = ['base', 'tree', 'dials'];
    const shotNames = Object.keys(r.shots ?? {});
    const groups = def.kind === 'strip' ? [['frames', shotNames]] : shotNames.map((n) => [n, [n]]);
    for (const t of def.targets) {
      for (const [label, names] of groups) {
        if (t.shot && label !== t.shot) continue;
        const row = { view: def.id, target: t.name, shot: label, op: t.op, want: t.value ?? null, tol: t.tol ?? null, his: t.his ?? null, ours: t.ours ?? null, brief: t.brief ?? null, at: t.at };
        const first = r.shots[names[0]] ?? {};
        row.exposure = { base: exposureWords(first.base), tree: exposureWords(first.tree) };
        for (const b of builds) {
          const recs = names.map((n) => { const s = r.shots[n]?.[b === 'dials' ? 'tree' : b]; return b === 'dials' ? s?.dials : s; });
          const per = recs.map((x) => x?.measures);
          const m = def.kind === 'strip' ? meanOf(per) : per[0];
          const v = valueAt(m, t.at);
          if (v === null && b === 'dials') continue;
          let lohi = null;
          if (def.kind === 'strip') {
            const lo = valueAt(meanOf(recs.map((x) => endOf(x?.spread, 0))), t.at), hi = valueAt(meanOf(recs.map((x) => endOf(x?.spread, 1))), t.at);
            lohi = typeof lo === 'number' && typeof hi === 'number' ? [lo, hi] : null;
          } else lohi = spreadAt(recs[0]?.spread, t.at);
          row[b] = v;
          row[`${b}Met`] = meets(t, v);
          row[`${b}Spread`] = lohi;
          row[`${b}Unsure`] = unsureOf(t, v, lohi);
        }
        rows.push(row);
      }
    }
  }
  return rows;
}

/** A JPEG's or PNG's size from its header alone (his photos are never decoded, copied or written). */
function sizeOf(file) {
  try {
    const fd = openSync(file, 'r');
    const b = Buffer.alloc(1 << 20);
    const n = readSync(fd, b, 0, b.length, 0);
    closeSync(fd);
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    // A JPEG's segments walked by their lengths, so the frame read is the picture's own and not the thumbnail inside its APP1.
    let i = 2;
    while (i + 9 < n && b[i] === 0xff) {
      const m = b[i + 1];
      if (m === 0xc0 || m === 0xc1 || m === 0xc2) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch { /* not readable */ }
  return null;
}

/** A box's crop at `scale` from a picture of `size` px (fractions of its frame), drawn by the browser from the picture itself. */
function cropDiv(src, box, size, scale, label, pixelated) {
  const bw = box[2] - box[0], bh = box[3] - box[1];
  if (!(bw > 0 && bh > 0) || !size) return '';
  let w = Math.round(bw * size.w * scale), h = Math.round(bh * size.h * scale);
  const most = 760;
  if (w > most) { h = Math.round((h * most) / w); w = most; }
  const px = bw >= 1 ? 0 : (box[0] / (1 - bw)) * 100, py = bh >= 1 ? 0 : (box[1] / (1 - bh)) * 100;
  return `<figure class="crop"><div style="width:${w}px;height:${h}px;background-image:url('${src}');background-size:${(100 / bw).toFixed(3)}% ${(100 / bh).toFixed(3)}%;background-position:${px.toFixed(3)}% ${py.toFixed(3)}%;${pixelated ? 'image-rendering:pixelated;' : ''}"></div><figcaption>${esc(label)}</figcaption></figure>`;
}

/** A box measured inside a photo's field (a crop of our width) as fractions of our whole frame. */
function uncrop(box, frac) {
  if (!frac) return box;
  const cw = Math.round(W * frac), x0 = Math.round((W - cw) / 2);
  return [(x0 + box[0] * cw) / W, box[1], (x0 + box[2] * cw) / W, box[3]];
}

const fileUrl = (p) => pathToFileURL(p).href;

/** A shot's measures as a table, each number the median of its captures with their spread (least to most) beside it. */
function measureTable(m, spread) {
  if (!m) return '<p class="dim">not measured</p>';
  const rows = [];
  const sp = (s) => (Array.isArray(s) && s.length === 2 && s[0] !== s[1] ? ` (${fmt(s[0])} to ${fmt(s[1])})` : '');
  for (const [name, v] of Object.entries(m)) {
    if (v === null || v === undefined) continue;
    if (typeof v !== 'object') { rows.push([name, `${fmt(v)}${sp(spread?.[name])}`]); continue; }
    const flat = [];
    const walk = (o, s, pre) => { for (const [k, x] of Object.entries(o)) { if (x === null || x === undefined) continue; if (typeof x === 'object' && !Array.isArray(x)) { if (pre.split('.').length < 2) walk(x, s?.[k], `${pre}${k}.`); } else flat.push(`${pre}${k} ${fmt(x)}${typeof x === 'number' ? sp(s?.[k]) : ''}`); } };
    walk(v, spread?.[name], '');
    rows.push([name, flat.slice(0, 24).join(' · ')]);
  }
  return `<table class="m">${rows.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;
}

/** A shot's caption: its exposure and which it was, its settle, its captures, and the clouds' mode where a ship was flown. */
function caption(label, rec) {
  const bits = [esc(label)];
  if (rec?.eye) bits.push(`exposure ${fmt(rec.eye.exposure)} (mean ${fmt(rec.eye.mean)}${rec.exposure ? `; ${esc(exposureWords(rec))}` : ''})`);
  if (rec?.settle) bits.push(`settled ${(rec.settle.ms / 1000).toFixed(1)} s${rec.settle.capped ? ' (capped)' : ''}, ratio ${fmt(rec.settle.ratio)}`);
  if (rec?.captures > 1) bits.push(`median of ${rec.captures} captures`);
  if (rec?.mode && (rec.mode.asked || rec.mode.flight?.some?.((x) => x))) bits.push(`flight ${rec.mode.flight?.every?.((x) => x) ? 'on' : 'off'} at the shot${rec.mode.asked ? ` (asked: ${esc(rec.mode.asked)})` : ''}${rec.mode.heightUsed ? `, at ${fmt(rec.mode.heightUsed)} m` : ''}`);
  return bits.join(' · ');
}

export function writePage(OUT, results, viewDefs, cfg) {
  const defs = Object.fromEntries(viewDefs.map((v) => [v.id, v]));
  const boxesAll = cfg.boxes && existsSync(cfg.boxes) ? JSON.parse(readFileSync(cfg.boxes, 'utf8').replace(/^﻿/, '')) : {};
  const s = results.speed ?? {};
  const sec = (ms) => (typeof ms === 'number' ? `${(ms / 1000).toFixed(1)} s` : '-');
  const parts = [];
  parts.push(`<header><h1>Cloud bench</h1><p>${esc(results.run.started)} to ${esc(results.run.ended)} · ${esc(results.run.builds.map((b) => `${b.name} ${b.sha ? b.sha.slice(0, 7) : (b.head ?? '').slice(0, 7) + (b.dirty ? ` + ${b.dirty} changed` : '')}`).join(' against '))} · clock held at ${results.run.clock} · ${results.run.size.join(' × ')}</p>`);
  parts.push(`<p>Took ${sec(s.totalMs)} in all. Boot: ${Object.entries(s.boot ?? {}).map(([k, b]) => `${k} ${sec(b.bootMs)} (arrival ${sec(b.arrivedMs)})`).join(', ')}. ${s.dials?.length ? `Dial A/B: ${s.dials.map((d) => sec(d.ms)).join(', ')}.` : ''} ${s.timing ? `Timing: ${Object.entries(s.timing).map(([k, v]) => `${k} ${sec(v)}`).join(', ')}.` : ''}</p>`);
  parts.push(`<p>Each still's measures are the median of ${esc(results.run.captures ?? 1)} captures of the settled picture, with their spread (least to most) in brackets; a target is judged on the median and marked <span class="unsure">?</span> where the spread crosses it. Exposure: ${esc(results.run.exposure ?? 'auto')} (${results.run.exposure === 'shared' ? 'every view' : results.run.exposure === 'own' ? 'no view' : 'the passes, and any view that asks,'} held at the base's exposure; the rest at each build's own eye).</p></header>`);
  // The targets.
  const tg = results.targets ?? [];
  if (tg.length) {
    const cell = (v, met, lohi, unsure) => `<td class="${unsure ? 'unsure' : met === true ? 'met' : met === false ? 'miss' : ''}">${fmt(v)}${lohi && lohi[0] !== lohi[1] ? ` <span class="dim">(${fmt(lohi[0])} to ${fmt(lohi[1])})</span>` : ''}${met === true ? ' ✓' : met === false ? ' ✗' : ''}${unsure ? ' ?' : ''}</td>`;
    const expo = (e) => (e?.base || e?.tree ? (/^shared: held/.test(e.tree ?? '') || e.base === e.tree ? esc(e.tree) : `base: ${esc(e.base ?? '-')}; wave: ${esc(e.tree ?? '-')}`) : '');
    parts.push(`<section><h2>Every measure against its target</h2><table class="t"><tr><th>View</th><th>Measure</th><th>Shot</th><th>Wanted</th><th>His</th><th>Base</th><th>Wave</th><th>Dials</th><th>Exposure</th><th>Brief</th></tr>${tg.map((r) => `<tr><td><a href="#${esc(r.view)}">${esc(r.view)}</a></td><td>${esc(r.target)}</td><td>${esc(r.shot)}</td><td>${r.op === 'info' ? 'read' : esc(`${r.op} ${fmt(r.want)}${r.tol ? ` ± ${r.tol}` : ''}`)}</td><td>${fmt(r.his)}</td>${cell(r.base, r.baseMet, r.baseSpread, r.baseUnsure)}${cell(r.tree, r.treeMet, r.treeSpread, r.treeUnsure)}${'dials' in r ? cell(r.dials, r.dialsMet, r.dialsSpread, r.dialsUnsure) : '<td></td>'}<td>${expo(r.exposure)}</td><td>${esc(r.brief)}</td></tr>`).join('')}</table></section>`);
  }
  // The costs.
  if (results.costs && Object.keys(results.costs).length) {
    const names = [...new Set(Object.values(results.costs).flatMap((c) => Object.keys(c.views ?? {})))];
    parts.push(`<section><h2>High's whole cloud cost (ms, p50 / p95 of each reading)</h2><table class="t"><tr><th>View</th>${Object.keys(results.costs).map((b) => `<th>${esc(b)}</th>`).join('')}</tr>${names.map((n) => `<tr><td>${esc(n)}</td>${Object.keys(results.costs).map((b) => `<td>${(results.costs[b].views?.[n]?.rows ?? []).map((r) => `${fmt(r.whole)}${r.wholeP95 !== null ? ` / ${fmt(r.wholeP95)}` : ''}`).join('; ')}</td>`).join('')}</tr>`).join('')}<tr><td>pipelines built in play</td>${Object.keys(results.costs).map((b) => `<td>${fmt(results.costs[b].pipes?.builtInPlay)}</td>`).join('')}</tr></table></section>`);
  }
  // The views.
  for (const [id, r] of Object.entries(results.views)) {
    const def = defs[id] ?? {};
    const local = cfg.views?.[id] ?? {};
    const photo = local.photo && existsSync(local.photo) ? local.photo : null;
    const refs = (local.refs ?? []).filter((p) => existsSync(p)).slice(0, 4);
    parts.push(`<section id="${esc(id)}"><h2>${esc(r.title ?? id)}</h2>${def.judges ? `<p>Judges: ${esc(def.judges)}</p>` : ''}${def.note ? `<p class="dim">${esc(def.note)}</p>` : ''}${r.errors ? `<p class="miss">Failed: ${esc(J(r.errors))}</p>` : ''}`);
    if (photo || refs.length) parts.push(`<div class="row">${photo ? `<figure><img loading="lazy" src="${fileUrl(photo)}"><figcaption>his ${esc(path.basename(photo))}</figcaption></figure>` : ''}${refs.map((p) => `<figure><img loading="lazy" src="${fileUrl(p)}"><figcaption>${esc(path.basename(p))}</figcaption></figure>`).join('')}</div>`);
    const photoBoxes = def.photo && boxesAll[def.photo] ? boxesAll[def.photo] : null;
    for (const [shot, by] of Object.entries(r.shots ?? {})) {
      const cols = [];
      for (const b of ['base', 'tree']) {
        const rec = by[b];
        if (!rec) continue;
        if (def.kind === 'pass' && rec.files) {
          cols.push(...rec.files.moving.map((f, k) => [`${b} moving ${k + 1}`, f, rec, b]), ...rec.files.still.map((f, k) => [`${b} still ${k + 1}`, f, rec, b]));
        } else cols.push([b === 'tree' ? 'wave' : 'base', rec.file, rec, b]);
        if (rec.dials?.file) cols.push(['wave + dials', rec.dials.file, { measures: rec.dials.measures, spread: rec.dials.spread, captures: rec.dials.captures, settle: rec.dials.settle }, 'dials']);
      }
      parts.push(`<h3>${esc(shot)}</h3><div class="row">${cols.map(([label, f, rec]) => `<figure><a href="${esc(f)}"><img loading="lazy" src="${esc(f)}"></a><figcaption>${caption(label, rec)}</figcaption></figure>`).join('')}</div>`);
      // The crops: each measure's box on base, wave and dials, and the photo's own boxes on his photo.
      const crops = [];
      for (const mdef of def.measures ?? []) {
        if (!mdef.box || (mdef.shot && mdef.shot !== shot)) continue;
        // Pass 3, W2b fix 2: each build's own box where the measure names one (`boxBase`, `boxTree`; the dials' the tree's).
        for (const [label, f, , b] of cols.slice(0, 3)) {
          if (!f || /moving|still/.test(label)) continue;
          const box = uncrop((b === 'base' ? mdef.boxBase : mdef.boxTree) ?? mdef.box, def.crop);
          crops.push(cropDiv(f, box, { w: W, h: H }, 2.5, `${mdef.as} · ${label}`, b !== 'photo'));
        }
      }
      if (photo && photoBoxes) {
        const ps = sizeOf(photo);
        for (const [nm, bx] of Object.entries(photoBoxes)) {
          if (!bx) continue;
          crops.push(cropDiv(fileUrl(photo), bx, ps, Math.min(2.5, 700 / ((bx[2] - bx[0]) * (ps?.w ?? 1000))), `${nm} · his`, false));
          // His boxes fall on our frame only where the view stands as his photo was taken (a stand: its field cut out of ours).
          if (def.crop) for (const [label, f, , b] of cols.slice(0, 3)) if (f) crops.push(cropDiv(f, uncrop(bx, def.crop), { w: W, h: H }, 2.5, `${nm} · ${label}`, b !== 'photo'));
        }
      }
      if (crops.length && def.kind !== 'strip') parts.push(`<details><summary>Crops at 2.5 times</summary><div class="row">${crops.join('')}</div></details>`);
      parts.push(`<details><summary>Measures</summary><div class="row">${cols.filter((c) => !/moving [2-9]|still/.test(c[0])).map(([label, , rec]) => `<div><h4>${esc(label)}</h4>${measureTable(rec?.measures, rec?.spread)}</div>`).join('')}</div></details>`);
    }
    parts.push('</section>');
  }
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cloud bench</title><style>
:root { --bg: #f6f6f4; --fg: #1d1f22; --dim: #6a6d72; --line: #d8d8d4; --met: #1f7a3a; --miss: #b3261e; --unsure: #8a5a00; --card: #ffffff; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #141518; --fg: #e6e6e3; --dim: #9a9ca1; --line: #2c2e33; --met: #6fcf8a; --miss: #ff8a80; --unsure: #f2c46d; --card: #1c1d21; } }
:root[data-theme="dark"] { --bg: #141518; --fg: #e6e6e3; --dim: #9a9ca1; --line: #2c2e33; --met: #6fcf8a; --miss: #ff8a80; --unsure: #f2c46d; --card: #1c1d21; }
body { background: var(--bg); color: var(--fg); font: 14px/1.45 system-ui, sans-serif; margin: 0 auto; padding: 16px; max-width: 1800px; }
h1 { font-size: 22px; } h2 { font-size: 18px; margin-top: 32px; border-top: 1px solid var(--line); padding-top: 16px; } h3 { font-size: 15px; } h4 { margin: 4px 0; font-size: 13px; }
.row { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
figure { margin: 0; background: var(--card); border: 1px solid var(--line); padding: 4px; }
figure img { display: block; max-width: min(560px, 100%); max-height: 320px; }
figcaption { font-size: 12px; color: var(--dim); margin-top: 3px; max-width: 560px; }
.crop div { background-repeat: no-repeat; }
table { border-collapse: collapse; font-size: 12px; } td, th { border: 1px solid var(--line); padding: 3px 6px; text-align: left; vertical-align: top; }
table.m { max-width: 560px; } .t { width: 100%; }
.met { color: var(--met); } .miss { color: var(--miss); } .unsure { color: var(--unsure); } .dim { color: var(--dim); }
details { margin: 8px 0; } summary { cursor: pointer; color: var(--dim); }
</style></head><body>${parts.join('\n')}</body></html>`;
  writeFileSync(path.join(OUT, 'index.html'), html);
}
