// The machine's own bench's report (`here.mjs`): the short summary anyone pastes back and the plain page anyone opens from disk,
// both made from its `results.json` alone. Pure (no browser, no files), so `tools/swg/tests/benchPlatform.test.mjs` holds them to
// a made-up run.

export const TIER_LABEL = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const fx = (x, d = 2) => (num(x) === null ? '-' : x.toFixed(d));
const pct = (x) => (num(x) === null ? '-' : `${Math.round(x * 100)}%`);
const median = (xs) => {
  const v = xs.filter((x) => num(x) !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/**
 * What one reading says, worked out: the card's whole frame (`card`, every render pass), the clouds' own (their passes in the
 * frame, frame by frame, and the map's compute beside them, with the light bake's where it runs), the GPU's both together, and the
 * clouds' share of that.
 */
export function readingOf(r) {
  if (!r || typeof r !== 'object') return null;
  // (Row 24a: the light bake's dispatches are compute passes as the map's are, which the card's frame of render passes never counts. A
  // reading without one adds nought.)
  const map = (num(r.map) ?? 0) + (num(r.bake) ?? 0);
  const card = num(r.card);
  const clouds = num(r.clouds);
  const gpu = card === null ? null : card + map;
  const cloudsAll = clouds === null && num(r.map) === null ? null : (clouds ?? 0) + map;
  return { fps: num(r.fps), frame: num(r.interval?.p50), frameP95: num(r.interval?.p95), main: num(r.main?.p50), card, cardP95: num(r.cardP95), map: num(r.map), clouds, cloudsAll, gpu, share: gpu && cloudsAll !== null ? cloudsAll / gpu : null, errors: r.errors ?? 0 };
}

/** Each view's row at a tier: where it stands (in a ship or on the ground), the clouds as they ship, and the card with them off. */
export function tierRows(results, tier) {
  const rows = [];
  for (const [id, v] of Object.entries(results.views ?? {})) {
    const t = v.tiers?.[tier];
    if (!t && !v.errors?.[tier]) continue;
    const on = readingOf(t?.on);
    const off = readingOf(t?.off);
    rows.push({ id, world: v.world, stood: v.ship ? 'ship' : 'ground', on, off, saved: on?.gpu !== null && on?.gpu !== undefined && off?.card !== null && off?.card !== undefined ? on.gpu - off.card : null, error: v.errors?.[tier] ?? null, spoiled: (on?.errors ?? 0) > 0 || (off?.errors ?? 0) > 0 });
  }
  return rows;
}

/** A tier's medians over its views (the rows that stood). */
export function tierMedians(rows) {
  const ok = rows.filter((r) => r.on);
  return {
    views: ok.length,
    fps: median(ok.map((r) => r.on.fps)),
    frameP95: median(ok.map((r) => r.on.frameP95)),
    main: median(ok.map((r) => r.on.main)),
    card: median(ok.map((r) => r.on.gpu)),
    clouds: median(ok.map((r) => r.on.cloudsAll)),
    share: median(ok.map((r) => r.on.share)),
    off: median(ok.map((r) => r.off?.card)),
    offFps: median(ok.map((r) => r.off?.fps)),
    saved: median(ok.map((r) => r.saved)),
    // The median hides the one view that stutters: the least frames a second of any view at the tier, beside it.
    leastFps: ok.reduce((m, r) => (num(r.on.fps) !== null && (m === null || r.on.fps < m) ? r.on.fps : m), null),
  };
}

/** Every view under `fps` frames a second at any tier, slowest first, with what its main thread and card took. */
export function slowViews(results, fps = 60) {
  const out = [];
  for (const tier of results.run?.tiers ?? []) for (const r of tierRows(results, tier)) if (r.on && num(r.on.fps) !== null && r.on.fps < fps) out.push({ ...r, tier });
  return out.sort((a, b) => a.on.fps - b.on.fps);
}

/** The tier whose views' dearest passes the report names: the one the give-way was timed at (High unless asked otherwise). */
const detailTierOf = (run) => (run.giveTier && run.giveTier !== 'none' ? run.giveTier : 'high');

/**
 * The clouds giving way under load at the tier they were timed at (`here.mjs`' `give` reading, a view's third): the medians over the
 * views that have one, beside the same views as they ship, and the lowest rung any of them stood at with what it asked for.
 */
export function giveMedians(results) {
  const tier = results.run?.giveTier;
  if (!tier || tier === 'none') return null;
  const rows = [];
  for (const v of Object.values(results.views ?? {})) {
    const t = v.tiers?.[tier];
    const give = readingOf(t?.give);
    const on = readingOf(t?.on);
    if (give && on) rows.push({ give, on, stood: num(t.give.give?.level) === null ? null : t.give.give });
  }
  if (!rows.length) return null;
  return {
    tier,
    views: rows.length,
    fps: median(rows.map((r) => r.give.fps)),
    fpsShipped: median(rows.map((r) => r.on.fps)),
    clouds: median(rows.map((r) => r.give.cloudsAll)),
    cloudsShipped: median(rows.map((r) => r.on.cloudsAll)),
    lowest: rows.reduce((m, r) => (r.stood && (m === null || r.stood.level > m.level) ? r.stood : m), null),
  };
}

function machineLine(run) {
  const m = run.machine ?? {};
  const a = run.page?.adapter ?? {};
  const gpu = [a.vendor, a.architecture, a.description].filter(Boolean).join(' ') || 'unknown';
  return `${run.host ?? m.host ?? 'machine'} (${m.platform ?? '?'} ${m.release ?? ''} ${m.arch ?? ''}, ${m.cpu ?? '?'} x${m.cores ?? '?'}, ${m.memGb ?? '?'} GB; ${run.chrome ?? 'Chrome ?'}; GPU ${gpu})`;
}

function scaleLine(run) {
  const dpr = num(run.page?.dpr) ?? 1;
  const sc = (want) => Math.min(want, dpr);
  return `Page ${run.size?.[0] ?? '?'}x${run.size?.[1] ?? '?'} CSS px at ${dpr} device px each; each tier draws at Low ${sc(1)}, Medium ${sc(1)}, High ${sc(1.5)}, Ultra ${sc(2)} of that (Low and Medium then upscaled from 0.6 and 0.7 of the screen).`;
}

/** The short summary to paste back. */
export function summarize(results) {
  const run = results.run ?? {};
  const L = [];
  L.push(`swg3js machine bench, ${String(run.started ?? '').slice(0, 16).replace('T', ' ')}: ${machineLine(run)}`);
  L.push(`Build ${run.build?.head?.slice(0, 7) ?? '?'}${run.build?.branch ? ` on ${run.build.branch}` : ''}${run.build?.dirty ? `, ${run.build.dirty} files changed` : ''}. ${scaleLine(run)}`);
  if (run.page?.coarse) L.push(`GPU timer: coarse here (${run.page.coarse}). Trust the card's whole frame and the clouds' sums; a single small pass reads 0 or one tick.`);
  L.push(`Timed ${run.viewsTimed ?? Object.keys(results.views ?? {}).length} views at ${(run.tiers ?? []).map((t) => TIER_LABEL[t] ?? t).join(', ')}, ${run.frames ?? '?'} frames a reading, in ${fx((run.timingMs ?? 0) / 60000, 1)} min.`);
  L.push('');
  L.push('Each tier, the median over its views (card = the GPU\'s whole frame in ms with the clouds\' map; clouds = their own passes and map; off = the card with the clouds off):');
  L.push('tier     fps  frame p95  card  clouds  share   off  off fps  least fps');
  for (const tier of run.tiers ?? []) {
    const m = tierMedians(tierRows(results, tier));
    if (!m.views) { L.push(`${(TIER_LABEL[tier] ?? tier).padEnd(7)} no view stood`); continue; }
    L.push(`${(TIER_LABEL[tier] ?? tier).padEnd(7)} ${fx(m.fps, 0).padStart(4)} ${fx(m.frameP95, 1).padStart(10)} ${fx(m.card).padStart(5)} ${fx(m.clouds).padStart(7)} ${pct(m.share).padStart(6)} ${fx(m.off).padStart(5)} ${fx(m.offFps, 0).padStart(8)} ${fx(m.leastFps, 0).padStart(10)}`);
  }
  const gm = giveMedians(results);
  if (gm) L.push(`Giving way under load at ${TIER_LABEL[gm.tier] ?? gm.tier} (${gm.views} views): ${fx(gm.fps, 0)} fps (as they ship ${fx(gm.fpsShipped, 0)}), clouds ${fx(gm.clouds)} ms (${fx(gm.cloudsShipped)}); the lowest rung a view stood at ${fx(gm.lowest?.level, 0)} of ${fx(gm.lowest?.rungs, 0)} (far steps ${fx(gm.lowest?.farSteps, 0)}, storms to ${fx(gm.lowest?.stormReachM / 1000, 0)} km, picture ${fx(gm.lowest?.picture)} of the display).`);
  const slow = slowViews(results);
  if (slow.length) L.push(`Under 60 fps (the main thread's frame and the card's in ms; with the clouds off): ${slow.slice(0, 6).map((r) => `${r.id} at ${TIER_LABEL[r.tier] ?? r.tier} ${fx(r.on.fps, 0)} fps (main ${fx(r.on.main, 1)}, card ${fx(r.on.gpu, 1)}; off ${fx(r.off?.fps, 0)} fps)`).join('; ')}${slow.length > 6 ? `; and ${slow.length - 6} more` : ''}.`);
  else if ((run.tiers ?? []).length) L.push('Every view held 60 fps or more at every tier.');
  const dt = detailTierOf(run);
  const top = run.tiers?.includes(dt) ? tierRows(results, dt).filter((r) => r.on).sort((a, b) => (b.on.gpu ?? 0) - (a.on.gpu ?? 0)).slice(0, 4) : [];
  if (top.length) {
    L.push('');
    L.push(`Dearest views at ${TIER_LABEL[dt] ?? dt}: ${top.map((r) => `${r.id} ${fx(r.on.gpu)} ms (clouds ${pct(r.on.share)}, ${fx(r.on.fps, 0)} fps)`).join('; ')}.`);
  }
  const missed = [];
  for (const [id, v] of Object.entries(results.views ?? {})) for (const [tier, e] of Object.entries(v.errors ?? {})) missed.push(`${id} at ${TIER_LABEL[tier] ?? tier}: ${String(e).slice(0, 120)}`);
  for (const [tier, s] of Object.entries(results.sessions ?? {})) if (s.error) missed.push(`${TIER_LABEL[tier] ?? tier} did not run: ${String(s.error).slice(0, 160)}`);
  const spoiled = [];
  for (const tier of run.tiers ?? []) for (const r of tierRows(results, tier)) if (r.spoiled) spoiled.push(`${r.id} at ${TIER_LABEL[tier] ?? tier}`);
  if (missed.length) { L.push(''); L.push(`Missed: ${missed.join('; ')}.`); }
  if (spoiled.length) L.push(`Spoiled (the GPU refused frames while timing): ${spoiled.join(', ')}.`);
  L.push('');
  const t = results.tests;
  if (!t) L.push('Tests: not run yet.');
  else if (t.ran === false) L.push(`Tests: not run (${t.why}).`);
  else L.push(`Tests: ${t.suites ?? '?'} suites in ${fx((t.ms ?? 0) / 60000, 1)} min, ${t.passed ? 'all passed' : `FAILED: ${(t.failed ?? []).join(', ') || `exit ${t.exit}`}`}${t.flaky?.length ? `; failed under load, passed alone: ${t.flaky.join(', ')}` : ''}${t.skipped?.length ? `; skipped: ${t.skipped.join(', ')}` : ''}.`);
  L.push(`Folder: ${run.out ?? '?'}`);
  return L.join('\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The plain page: the summary, then a table a tier, then each view's dearest passes at the give-way's tier. */
export function pageOf(results) {
  const run = results.run ?? {};
  const parts = [];
  parts.push(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>swg3js machine bench: ${esc(run.host)} ${esc(String(run.started ?? '').slice(0, 10))}</title><style>
body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#1d1f21;background:#fafafa}
h1{font-size:20px}h2{font-size:16px;margin-top:28px}
table{border-collapse:collapse;margin:8px 0 16px}td,th{border:1px solid #ccc;padding:3px 8px;text-align:right}th{background:#eee}
td.l,th.l{text-align:left}pre{background:#fff;border:1px solid #ccc;padding:10px;white-space:pre-wrap}
.bad{color:#a40000}.dim{color:#777}</style></head><body>`);
  parts.push(`<h1>swg3js machine bench</h1><pre>${esc(summarize(results))}</pre>`);
  parts.push('<p class="dim">card: the GPU\'s whole frame (every render pass, summed frame by frame, the median) with the clouds\' map beside it; clouds: the clouds\' own passes (march, resolve, motion, composite, summed frame by frame) and their map; share: the clouds over the card; off: the card with the clouds off at the same moment; saved: what turning them off saved. fps and frame p95 are the time between animation frames, which the display\'s refresh caps; main is the main thread\'s own work a frame.</p>');
  for (const tier of run.tiers ?? []) {
    const rows = tierRows(results, tier);
    parts.push(`<h2>${esc(TIER_LABEL[tier] ?? tier)}</h2><table><tr><th class="l">view</th><th class="l">stood</th><th>fps</th><th>frame p95</th><th>main</th><th>card</th><th>card p95</th><th>clouds</th><th>map</th><th>share</th><th>off</th><th>off fps</th><th>saved</th></tr>`);
    for (const r of rows) {
      if (!r.on) { parts.push(`<tr><td class="l">${esc(r.id)}</td><td class="l bad" colspan="12">${esc(r.error ?? 'not timed')}</td></tr>`); continue; }
      parts.push(`<tr${r.spoiled ? ' class="bad"' : ''}><td class="l">${esc(r.id)}</td><td class="l">${esc(r.stood)}</td><td>${fx(r.on.fps, 0)}</td><td>${fx(r.on.frameP95, 1)}</td><td>${fx(r.on.main)}</td><td>${fx(r.on.gpu)}</td><td>${fx(r.on.cardP95)}</td><td>${fx(r.on.cloudsAll)}</td><td>${fx(r.on.map)}</td><td>${pct(r.on.share)}</td><td>${fx(r.off?.card)}</td><td>${fx(r.off?.fps, 0)}</td><td>${fx(r.saved)}</td></tr>`);
    }
    parts.push('</table>');
  }
  const wt = detailTierOf(run);
  parts.push(`<h2>What else the frame spends at ${esc(TIER_LABEL[wt] ?? wt)}</h2><p class="dim">Each view's dearest passes with the clouds on, in ms (each pass's median over the frames timed).</p><table><tr><th class="l">view</th><th class="l">passes</th></tr>`);
  for (const [id, v] of Object.entries(results.views ?? {})) {
    const s = v.tiers?.[wt]?.on?.sections;
    if (!s) continue;
    const top = Object.entries(s).filter(([, x]) => num(x) !== null).sort((a, b) => b[1] - a[1]).slice(0, 8);
    parts.push(`<tr><td class="l">${esc(id)}</td><td class="l">${top.map(([k, x]) => `${esc(k)} ${fx(x)}`).join(', ')}</td></tr>`);
  }
  parts.push('</table>');
  if (results.tests?.tail?.length) parts.push(`<h2>Tests</h2><pre>${esc(results.tests.tail.join('\n'))}</pre>`);
  parts.push('</body></html>');
  return parts.join('\n');
}
