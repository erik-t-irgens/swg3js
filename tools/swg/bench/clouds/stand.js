// The cloud bench's stand code, injected into the game's page by `bench.mjs` (evaluated as one expression; it installs
// `window.__bench`). Ported from W2a's stand tools (`cw.js`'s held camera, `stand5.js`, `vstand.js`, `pin.js`, `lock.js`,
// `ghost.js`, `costs.js`, `sk.js`), for both a base taken out of git and the tree: every module is reached by its path, as the
// stands did, and every hook the game lacks on an older build falls back to what the stands wrote by hand. It runs outside the
// game's frame (a pass's own step is the tool's, as the stands' was), and every call answers plain JSON.
(() => {
  const D = window.__debug;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const B = (window.__bench = window.__bench || {});
  const mods = {};
  const imp = async (p) => (mods[p] ??= await import(p));
  const r4 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 10000) / 10000 : x ?? null);
  B.version = 1;

  // ---- the page's frames: a pass freezes the canvas on the frame drawn in motion by keeping back every animation frame asked
  // while the hold is on (`ghost.js`), and lets them go at the thaw.
  if (!window.__bRafReal) {
    window.__bRafReal = window.requestAnimationFrame.bind(window);
    window.__bRafHeld = [];
    window.__bHold = false;
    window.requestAnimationFrame = (cb) => window.__bRafReal((t) => { if (window.__bHold) { window.__bRafHeld.push(cb); return; } cb(t); });
  }
  const release = () => { window.__bHold = false; const h = window.__bRafHeld.splice(0); for (const cb of h) window.__bRafReal(cb); };
  B.frames = async (n = 3) => { await frames(n); return n; };

  // ---- what the card built in play, and its errors
  B.pipes = () => {
    const g = D.gpu();
    return { byDraw: g.warmUp?.pipelinesMade?.byDrawInPlay ?? null, held: g.pipelines?.held ?? null, pending: g.warmUp?.pending ?? null, errors: g.gpuErrors?.count ?? null, last: (g.warmUp?.pipelinesMade?.lastByDrawInPlay ?? []).slice(-4).map((s) => String(s).slice(0, 200)) };
  };
  B.quiet = () => { const p = D.gpu().warmUp?.pending; return !p || ((p.items ?? 0) === 0 && (p.inFlight ?? 0) === 0); };
  // The world the tab stands on (`worlds()`'s `here`, asked with nothing to write).
  B.world = async () => { try { return (await D.worlds())?.here?.id ?? null; } catch { return null; } };
  B.state = async () => ({ loading: !!document.querySelector('#loading.on'), start: !!document.querySelector('#start:not(.hidden)'), planet: await B.world(), hidden: document.hidden, clouds: (() => { try { const r = D.clouds(); return { on: r.on, ready: r.ready, drew: r.march?.pass?.drewLast ?? null }; } catch (e) { return String(e).slice(0, 120); } })() });

  // ---- the weather's clock held at one shared second (`pin.js`): the clouds' drift and the detail's evolve stand still.
  B.pin = async (T) => {
    const R = await imp('/src/sky/clouds/cloudRun.ts');
    D.weather({ timeScale: 0 });
    await frames(3);
    const held = R.CLOUD_IN.tau;
    if (Math.abs(held - T) > 1e-3) { D.weather({ skip: (T - held) / 60 }); await frames(6); }
    const a = R.CLOUD_IN.tau; await frames(10); const b = R.CLOUD_IN.tau;
    B.pinned = T;
    return { at: T, off: r4(a - T), still: a === b };
  };
  B.tau = async () => (await imp('/src/sky/clouds/cloudRun.ts')).CLOUD_IN.tau;

  // ---- the clouds' switch, waiting until the march draws again
  B.clouds = async (on, maxMs = 60000) => {
    D.clouds({ on });
    if (!on) { await frames(3); return { on, ms: 0 }; }
    const t0 = performance.now();
    while (performance.now() - t0 < maxMs) { const r = D.clouds(); if (r.ready && r.march?.pass?.drewLast) break; await wait(50); }
    await frames(2);
    return { on, ms: Math.round(performance.now() - t0) };
  };
  B.report = () => { try { const r = D.clouds(); const p = r.march?.pass ?? {}; return { on: r.on, ready: r.ready, drew: p.drewLast ?? null, whyNot: p.whyNot ?? null, mode: p.reuse?.mode ?? null, flight: p.reuse?.flight ?? null, level: r.level?.now ?? null, layers: (r.layers ?? []).map((l) => [l.name, l.on, l.types, l.base, l.top, l.coverNow]) }; } catch (e) { return { error: String(e).slice(0, 200) }; } };

  // ---- the eye (WebGPU's, `src/sky/exposure/`): let settle fast, then held with its metered mean clamped to itself (the
  // skeptic's lock, `lock.js`), so a clouds-off twin, a dial's A/B and a pass's still frames all stand at one exposure. The
  // tree answers `exposure({ hold })`; an older build's dials are written in its module as the lock did, past their ranges.
  B.eyeNow = async () => {
    const r = await D.exposure();
    const c = r.card || {};
    return { mean: c.sceneMeanLog2 ?? null, target: c.targetStops ?? null, eased: c.easedStops ?? null, exposure: c.exposure ?? null, held: 'held' in r ? r.held : undefined, hook: 'held' in r };
  };
  B.eyeFast = async () => {
    const r = await D.exposure();
    if (!B.eyeSaved) B.eyeSaved = { intoLight: r.tune?.intoLight ?? 2.6, intoDark: r.tune?.intoDark ?? 1.1, low: r.tune?.low, high: r.tune?.high };
    await B.eyeFree();
    await D.exposure({ tune: { intoLight: 20, intoDark: 20 } });
    return 'fast';
  };
  B.eyeHold = async (mean = null) => {
    const r = await D.exposure();
    if ('held' in r) { await D.exposure({ hold: typeof mean === 'number' ? mean : true }); }
    else {
      const M = await imp('/src/sky/exposure/eyeMath.ts');
      const m = typeof mean === 'number' ? mean : r.card.sceneMeanLog2;
      if (!B.eyeHand) B.eyeHand = { low: M.EYE_TUNE.low, high: M.EYE_TUNE.high };
      M.EYE_TUNE.low = m; M.EYE_TUNE.high = m; M.EYE_STATE.version++;
    }
    await frames(3);
    return B.eyeNow();
  };
  B.eyeFree = async () => {
    const r = await D.exposure();
    if ('held' in r) { if (r.held !== null) await D.exposure({ hold: false }); }
    else if (B.eyeHand) { const M = await imp('/src/sky/exposure/eyeMath.ts'); M.EYE_TUNE.low = B.eyeHand.low; M.EYE_TUNE.high = B.eyeHand.high; M.EYE_STATE.version++; B.eyeHand = null; }
    return 'free';
  };
  B.eyeRestore = async () => { await B.eyeFree(); if (B.eyeSaved) await D.exposure({ tune: { intoLight: B.eyeSaved.intoLight, intoDark: B.eyeSaved.intoDark } }); return 'restored'; };

  // ---- one exposure for two builds (`--exposure shared`): the stops the eye's curve makes up for a held metered mean (the
  // build's own `kneeInto`, read from its own dials: an older build has no partial metering), and its inverse, the mean that
  // curve takes to given stops. The tree's partial metering (`meter` of each stop above `meterFrom`) takes one metered mean to
  // another exposure than the base's curve does (a stop apart at V6), so the wave is held at the mean its own curve takes to
  // the base's exposure, not at the base's mean.
  const curveOf = (T, m) => {
    const metered = typeof T.meter === 'number' && typeof T.meterFrom === 'number';
    const c = metered ? Math.min(m, T.meterFrom) + T.meter * Math.max(m - T.meterFrom, 0) : m;
    const p = Math.max(c, T.knee) + T.share * Math.min(c - T.knee, 0);
    return Math.log2(T.key) - p;
  };
  const meanFor = (T, stops) => {
    const p = Math.log2(T.key) - stops;
    let c = p >= T.knee ? p : T.knee + (p - T.knee) / T.share;
    if (typeof T.meter === 'number' && typeof T.meterFrom === 'number' && T.meter > 0 && c > T.meterFrom) c = T.meterFrom + (c - T.meterFrom) / T.meter;
    return c;
  };
  B.stopsAtMean = async (m) => { const M = await imp('/src/sky/exposure/eyeMath.ts'); return r4(curveOf(M.EYE_TUNE, m)); };
  // The eye held at `stops` (log2 of the exposure): at its fastest ease, the mean its curve takes there held, then waited on
  // until the eased stops stand on it (capped).
  B.eyeAtStops = async (stops, capMs = 4000) => {
    const M = await imp('/src/sky/exposure/eyeMath.ts');
    await B.eyeFast();
    const m = meanFor(M.EYE_TUNE, stops);
    await B.eyeHold(m);
    const t0 = performance.now();
    let e = await B.eyeNow();
    while (performance.now() - t0 < capMs && !(typeof e.eased === 'number' && Math.abs(e.eased - stops) < 0.005)) { await wait(60); e = await B.eyeNow(); }
    return { ...e, heldMean: r4(m), askedStops: r4(stops), ms: Math.round(performance.now() - t0) };
  };

  // ---- the held camera (a sky match's, `skyMatch.ts`'s MATCH_HOLD), turned to look along `d`, its field of view set, its height
  // `raise` metres over where the hold began (`cw.face`), or at `y` (world metres) when given.
  const face = (H, d, fov) => {
    const n = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
    const zx = -d[0] / n, zy = -d[1] / n, zz = -d[2] / n;
    let xx = zz, xy = 0, xz = -zx;
    const xl = Math.sqrt(xx * xx + xz * xz) || 1; xx /= xl; xz /= xl;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const m00 = xx, m01 = yx, m02 = zx, m10 = xy, m11 = yy, m12 = zy, m20 = xz, m21 = yz, m22 = zz;
    const tr = m00 + m11 + m22;
    let qx, qy, qz, qw;
    if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / s; qx = (m21 - m12) * s; qy = (m02 - m20) * s; qz = (m10 - m01) * s; }
    else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
    else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
    else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
    H.qx = qx; H.qy = qy; H.qz = qz; H.qw = qw;
    if (typeof fov === 'number' && fov > 3 && fov < 150) H.fov = fov;
  };
  B.hold = async () => {
    const M = await imp('/src/sky/skyMatch.ts');
    if (!M.MATCH_HOLD.on) {
      await D.sky({ match: 'bench-' + Date.now() });
      for (let i = 0; i < 100 && !M.MATCH_HOLD.on; i++) await wait(20);
      await frames(2);
      B.home = { x: M.MATCH_HOLD.x, y: M.MATCH_HOLD.y, z: M.MATCH_HOLD.z };
    }
    return M.MATCH_HOLD;
  };
  B.unhold = async () => {
    const M = await imp('/src/sky/skyMatch.ts');
    if (M.MATCH_HOLD.on) { D.sky({ match: null }); for (let i = 0; i < 100 && M.MATCH_HOLD.on; i++) await wait(20); await frames(2); }
    B.home = null;
    const ui = document.getElementById('ui'); if (ui) ui.style.visibility = '';
    return 'unheld';
  };

  // The sun's direction now (the air's frame), and a view direction `rot` degrees round from it (the sun stands `rot` right of
  // the view's centre; 180 faces away) and `up` degrees above the horizon (`vstand.js`).
  B.sunNow = async () => { const { AIR } = await imp('/src/sky/air/airApi.ts'); const s = AIR.frame.sunDir; return [s.x, s.y, s.z]; };
  const dirOf = async (cam) => {
    if (typeof cam.yaw === 'number') {
      const p = ((cam.up ?? 0) * Math.PI) / 180;
      return [-Math.sin(cam.yaw) * Math.cos(p), Math.sin(p), -Math.cos(cam.yaw) * Math.cos(p)];
    }
    const s = await B.sunNow();
    let sx = s[0], sz = s[2]; const n = Math.sqrt(sx * sx + sz * sz) || 1; sx /= n; sz /= n;
    const rot = cam.face === 'away' ? 180 : cam.face === 'sun' ? 0 : (cam.rot ?? 0);
    const r = (rot * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
    const vx = c * sx + sn * sz, vz = c * sz - sn * sx;
    const u = ((cam.up ?? 0) * Math.PI) / 180;
    return [vx * Math.cos(u), Math.sin(u), vz * Math.cos(u)];
  };

  // ---- the stacks the stands use, by name (`stand5.js`, `cw.SIX`), or a list of layers as given
  const C = (v) => [v, v, v, v, v];
  B.SIX = [{ name: 's1', types: ['stratus'], base: 400, thickness: 400, cover: C(0.3) }, { name: 's2', types: ['stratocumulus'], base: 1200, thickness: 600, cover: C(0.35) }, { name: 's3', types: ['cumulus'], base: 2200, thickness: 1500, cover: C(0.35) }, { name: 's4', types: ['altocumulus'], base: 4500, thickness: 600, cover: C(0.4) }, { name: 's5', types: ['cirrocumulus'], base: 7500, thickness: 500, cover: C(0.4) }, { name: 's6', types: ['cirrus'], base: 9500, thickness: 1500, cover: C(0.45) }];
  // The three-layer test sky, the bench's standard (`costViews.mjs`), beside `six`: the six's cumulus (s3) and cirrus (s6) as they
  // stand and a storm deck as the worlds hold one (cumulonimbus alone, cover nought at every level, so only its storms draw it; its base
  // and top Naboo's: the low deck's 1,100 m to the storms' 10 km; its share by level Naboo's thunder, its storms' potential, so at the
  // views' level 0 it is idle as Naboo's is: `cloudClimate.ts`' `thunderDecks`).
  B.THREE = [B.SIX[2], B.SIX[5], { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0.05, 0.1, 0.2]], base: 1100, thickness: 8900, cover: C(0), diurnal: 0 }];
  const STACKS = {
    towers: [{ name: 'towers', types: ['cumulus', 'cumulonimbus'], shares: [0.6, 0.4], base: 1200, thickness: 9000, cover: C(0.45) }],
    storm: [{ name: 'storm', types: ['cumulonimbus'], base: 1200, thickness: 9000, cover: C(0.5) }],
    close: [{ name: 'close', types: ['cumulus'], base: 900, thickness: 2200, cover: C(0.5) }],
    six: B.SIX,
    three: B.THREE,
  };
  // Pass 3, W2b part C: a view whose `levelNow` is true has its level reached at once (`clouds({ level, now: true })`): under the
  // bench's held clock a hold eases over the clock and never moves from where it began. Every other view stands as it did.
  // A view may switch named layers off once its stack is stood (`off: ['High deck']`, `off: ['s5', 's6']`), each
  // through the console's own edit (`clouds({ layer: { name, on: false } })`; a name the stack does not hold is answered in words and
  // changes nothing). The list is part of the stack's key, so the next view stands its stack afresh with every layer as laid.
  const setStack = (stack, level, now, off) => {
    const offs = Array.isArray(off) ? off.filter((x) => typeof x === 'string') : [];
    const key = JSON.stringify([stack, level, !!now, offs]);
    if (B.stackNow === key) return false;
    const n = now ? { now: true } : {};
    if (stack === 'start') D.clouds({ reset: true, level: level ?? 2, ...n });
    else if (typeof stack === 'string' && STACKS[stack]) D.clouds({ layers: STACKS[stack], level: level ?? 0, ...n });
    else if (Array.isArray(stack)) D.clouds({ layers: stack.map((l) => ({ ...l, cover: typeof l.cover === 'number' ? C(l.cover) : l.cover })), level: level ?? 0, ...n });
    B.offSaid = offs.map((name) => { const r = D.clouds({ layer: { name, on: false } }); return { name, said: (r?.said ?? []).slice(0, 2) }; });
    B.stackNow = key;
    return true;
  };

  // ---- the hour held: `lowDeg` is the dawn's and dusk's sun height (`SKY_HOURS`), 'low' a 15 degree dusk sun; set again every
  // half second while a view stands, since `sky('dusk')` lets the sun fall about 0.03 degrees a second (W2a's skeptic).
  B.hour = async (hour, lowDeg) => {
    const SH = await imp('/src/sky/skyHours.ts');
    const h = hour === 'low' ? 'dusk' : hour;
    const deg = typeof lowDeg === 'number' ? lowDeg : hour === 'low' ? 15 : 3;
    const set = () => { SH.SKY_HOURS.lowDeg = deg; D.sky(h); };
    set();
    clearInterval(B.keepSky);
    B.keepSky = setInterval(set, 500);
    return { hour: h, lowDeg: deg };
  };
  B.unhour = () => { clearInterval(B.keepSky); B.keepSky = null; return 'free'; };

  // ---- ships: a view in a ship stands in one flown (a build with flight mode drew such a view in it; the trunk's march has had
  // none since the clouds' rebuild, so `reuse.flight` in the reports below reads null there). `D.ship()` always answers (it is the
  // ship menu's report), so whether one is flown is its `mounted` or `piloting`; a ship is spawned whenever none is flown (W2a's
  // verifier: the passes' old spawn step never spawned one on a fresh page), and every parked one is taken away first and after
  // (two parked ships once took the physics to 69 ms).
  const flown = () => { const s = D.ship?.(); return !!s && (s.mounted === true || s.piloting === true); };
  B.flown = flown;
  // Where a spawned ship of `id` stands (`vehicles()`'s rows, world metres), or null.
  const shipAt = (id) => {
    try {
      const rows = D.vehicles?.()?.onWorld ?? [];
      const row = rows.find((r) => String(r).startsWith(`${id} (`));
      const m = row && /at (-?\d+),(-?\d+),(-?\d+)/.exec(row);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    } catch { return null; }
  };
  B.board = async (id = 'xwing') => {
    if (flown()) return { flown: true, spawned: false };
    try { D.unspawn?.(); } catch {}
    const said = await Promise.race([Promise.resolve(D.spawn(id)), wait(20000).then(() => 'the spawn had not answered in 20 s')]);
    let t = 0, stoodBy = 0;
    while (!flown() && t < 24) {
      // A ship can settle on a platform or a branch out of the mount's reach (Kachirho): the player is stood beside it first.
      const at = shipAt(id);
      if (at && t % 4 === 1) { D.teleport(at[0] + 3, at[2], undefined, at[1] + 1); stoodBy++; await wait(400); }
      try { D.mount(); } catch {}
      await wait(500);
      t++;
    }
    return { flown: flown(), spawned: true, said: String(said).slice(0, 120), tries: t, stoodBy };
  };
  B.leave = async () => {
    for (let i = 0; i < 3 && flown(); i++) { D.mount(); await wait(800); }
    try { D.unspawn?.(); } catch {}
    return { flown: flown() };
  };

  // ---- a world reached: travel when the tab is elsewhere (behind its loading screen), else nothing
  B.travel = async (world, maxMs = 900000) => {
    const now = await B.world();
    if (now === world) return { world, travelled: false };
    await B.unhold();
    const t0 = performance.now();
    D.travel(world);
    let seen = false;
    while (performance.now() - t0 < maxMs) {
      const on = !!document.querySelector('#loading.on');
      if (on) seen = true;
      if (seen && !on) break;
      if (!seen && performance.now() - t0 > 15000) break;
      await wait(100);
    }
    for (let i = 0; i < 2 && flown(); i++) { D.mount(); await wait(1000); }
    try { D.unspawn?.(); } catch {}
    B.stackNow = null; B.pinned = null; B.levelKey = null;
    return { world, travelled: true, planet: await B.world(), ms: Math.round(performance.now() - t0) };
  };

  // ---- one view stood (or one frame of a strip): the world, the place, the stack, the hour, the ship, the held camera. `v` is
  // views.json's entry with its shot's own keys over it. Answers where it stood and what the march says.
  B.stand = async (v) => {
    const out = {};
    D.god(true); D.weather(0);
    const at = v.at ?? null;
    const placeKey = JSON.stringify([v.world, at]);
    const moved = B.placeNow !== placeKey;
    if (moved) {
      await B.unhold();
      // Off any ship before the move (boarded again after it, where the view asks).
      if (flown()) await B.leave();
      if (at && at.swg) D.teleportSwg(at.swg[0], at.swg[1]);
      else if (at && at.world) D.teleport(at.world[0], at.world[1]);
      B.placeNow = placeKey;
      out.moved = true;
      // The ground under the place streamed in: the world's queue quiet and the body standing (a measured wait, capped).
      const t0 = performance.now();
      await frames(10);
      while (performance.now() - t0 < 30000 && !B.quiet()) await wait(100);
      out.streamMs = Math.round(performance.now() - t0);
    }
    if (v.ship && !flown()) { await B.unhold(); out.board = await B.board(v.shipId ?? 'xwing'); }
    if (!v.ship && flown()) { await B.unhold(); out.leave = await B.leave(); }
    if (v.ship) D.clouds({ ship: { above: 12000 } });
    // The empty-air jump's check (4 December): a `levelNow` view reaches its level with no pin of its own (below), so a stand handed one
    // straight (not through the bench's `runView`, which pins after each travel) drew whatever moment the weather's clock had walked to,
    // and two sessions hours apart drew two skies. Its clock is pinned here first when the view gives one and the clock stands elsewhere
    // (`B.pin` keeps what it pinned; the shared second read besides, should anything have walked it since), and a `levelNow` view with no
    // clock says so.
    if (v.levelNow === true) {
      if (typeof v.clock === 'number') { if (B.pinned !== v.clock || Math.abs((await B.tau()) - v.clock) > 1e-3) out.pin = await B.pin(v.clock); }
      else out.clock = 'unpinned: the view gives no clock';
    }
    out.stack = setStack(v.stack ?? 'start', v.level, v.levelNow === true, v.off);
    // The layers the view switched off, and what the console said to each (the stand's last).
    if (Array.isArray(v.off)) out.off = B.offSaid ?? [];
    // The W2b fixer (part C's checker, item 5): the view's level reached. `clouds({ level })` eases a hold over the shared clock,
    // and the bench holds the clock, so a view drew whatever level the run held when its hold began (every W2a/W2b view stood at
    // the schedule's level). So the clock is pinned 200 s before the view's moment, the level asked there, and the clock pinned at
    // the moment again: a hold reaches any level within 160 s (`LEVEL_RATE`), so the view stands at its own level. Both builds take
    // this (`stand.js` is the bench's own), so a fec3aca with no `now` is held the same way; a `levelNow` view needs none of it.
    const lvAsk = typeof v.level === 'number' ? v.level : (v.stack ?? 'start') === 'start' ? 2 : 0;
    const lvKey = JSON.stringify([v.stack ?? 'start', lvAsk, v.clock ?? null, v.world ?? null]);
    if (typeof v.clock === 'number' && v.levelNow !== true && (out.stack || B.levelKey !== lvKey)) {
      await B.pin(v.clock - 200);
      D.clouds({ level: lvAsk });
      await frames(3);
      const pin = await B.pin(v.clock);
      B.levelKey = lvKey;
      out.stack = true;
      out.levelAt = { asked: lvAsk, now: (() => { try { return D.clouds().level?.now ?? null; } catch { return null; } })(), pin };
    }
    out.hour = await B.hour(v.hour ?? 'noon', v.lowDeg);
    await frames(4);
    const cam = v.camera ?? {};
    const H = await B.hold();
    // Pass 3's step 3, part 2: a storm stood where the view asks (`storm: { at: [dx, dz] metres from the stage, or 'here', age }`, a
    // share of its life), on a build whose console knows storms (its report's `storms.table`); the build before step 3 has none, so a
    // base taken out of git ignores the key and both builds take this same stand. (After the hold: the stage's place is its.)
    let knowsStorms = false;
    try { knowsStorms = !!D.clouds().storms?.table; } catch { knowsStorms = false; }
    if (knowsStorms) {
      if (v.storm) {
        const at = Array.isArray(v.storm.at) ? [B.home.x + v.storm.at[0], B.home.z + v.storm.at[1]] : [B.home.x, B.home.z];
        const shape = typeof v.storm.shape === 'string' ? { shape: v.storm.shape } : {};
        const r = D.clouds({ storm: { at, age: typeof v.storm.age === 'number' ? v.storm.age : 0.35, ...shape } });
        out.storm = { at: at.map(r4), age: v.storm.age ?? 0.35, said: r?.said ?? [], ...shape };
        // A made shape (`shape: 'large-storm'`) is fetched and its programs made away from the frames, our own storm standing meanwhile: waited for here (20 s at the
        // most), and the answer says whether it was drawn, so no reading of one is taken for the other's.
        if (v.storm.shape) {
          const hero = () => { try { return D.clouds().storms?.hero ?? null; } catch { return null; } };
          const t0 = performance.now();
          while (hero()?.drawn !== true && performance.now() - t0 < 20000) await frames(4);
          out.storm.drawn = hero()?.drawn === true;
          if (!out.storm.drawn) out.storm.why = hero()?.why ?? 'this build knows no made shape';
        }
      } else D.clouds({ storm: null });
    }
    const d = await dirOf(cam);
    face(H, d, cam.fov ?? 60);
    if (typeof cam.y === 'number') H.y = cam.y;
    else H.y = B.home.y + (cam.raise ?? 0);
    if (Array.isArray(cam.shift)) { H.x = B.home.x + cam.shift[0]; H.z = B.home.z + cam.shift[1]; } else { H.x = B.home.x; H.z = B.home.z; }
    // A view that asks for flight (`mode: 'flight'`) stands its camera inside a drawn layer's band, where flight mode's own rule drew it
    // on the builds that had one (`flightStep`: a ship flown, the camera inside a band; climbing near one only held it a second), so
    // every build stands it alike: a height asked outside every band is moved the least way in, 50 m past the nearest band's edge (a
    // quarter of a thinner band), and both are said.
    if (v.mode === 'flight') {
      const asked = H.y;
      let bands = [];
      try { bands = (D.clouds().layers ?? []).filter((l) => l.on && (l.coverNow ?? 0) > 0 && l.top > l.base).map((l) => ({ name: l.name, lo: l.base, hi: l.top })); } catch {}
      const inside = bands.find((b) => asked >= b.lo && asked <= b.hi);
      let near = null;
      if (!inside) for (const b of bands) { const dist = asked < b.lo ? b.lo - asked : asked - b.hi; if (!near || dist < near.dist) near = { ...b, dist }; }
      if (near) { const m = Math.min(50, (near.hi - near.lo) / 4); H.y = asked < near.lo ? near.lo + m : near.hi - m; }
      const used = inside ?? near;
      out.flightAt = { asked: r4(asked), used: r4(H.y), band: used ? [used.name, used.lo, used.hi] : null, moved: !!near };
    }
    const ui = document.getElementById('ui'); if (ui) ui.style.visibility = 'hidden';
    await frames(3);
    const s = await B.sunNow();
    out.sunUpDeg = r4((Math.asin(s[1]) * 180) / Math.PI);
    out.dir = d.map(r4);
    out.pos = [r4(H.x), r4(H.y), r4(H.z)];
    out.fov = H.fov;
    out.flown = flown();
    out.report = B.report();
    out.errors = D.gpu().gpuErrors?.count ?? null;
    return out;
  };
  B.unstand = async () => {
    B.unhour();
    await B.unhold();
    // Pass 3's step 3, part 2: a storm stood by a view let go (a build whose console knows storms).
    try { if (D.clouds().storms?.table?.stood) D.clouds({ storm: null }); } catch { /* a build before step 3 */ }
    return 'unstood';
  };

  // Row 24a: the march's dials that build a program (step 6's light reads; the light bake's switch and live steps; the long shadows' switch
  // in a base before wave 7, where it built one: since, a strength in a lane, waited for at no cost): a set that moves one waits for the
  // programs to land (`CLOUD_READS.ready`), and where a bake is asked for, for its grids to be whole and its program drawn (a build with no
  // bake reports none and waits for nothing more), then a few frames.
  const PROGRAM_KEYS = ['lightCone', 'lightBake', 'liveSteps', 'longShadows'];
  const movesProgram = (m) => !!m && PROGRAM_KEYS.some((k) => k in m);
  const programsLanded = async () => {
    const T = await imp('/src/sky/clouds/cloudTune.ts');
    if (T.CLOUD_READS && T.CLOUD_READS.ready) await T.CLOUD_READS.ready();
    const t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      const b = D.clouds().march?.pass?.bake ?? null;
      if (!b || b.asked === 0 || (b.program === b.asked && b.drawing)) break;
      await frames(5);
    }
    await frames(10);
  };
  // ---- a live dial change (`clouds({ tune })`): the values it moves are read first from the modules, so `undials` puts the very
  // ones back (look: `CLOUD_LOOK`, march: `CLOUD_TUNE`, map: `CLOUD_MAP_TUNE`; the profile's density: `PROFILE_LOOK`; the give-way:
  // `DYN_TUNE`, so a set that turns it on for a reading leaves it off again, as the boot holds it).
  B.dials = async (tune) => {
    // (His recipe, the overnight experiment: `recipe` its dials; switched on, the bench waits below for its preparation.)
    const groups = { look: ['/src/sky/clouds/cloudShape.ts', 'CLOUD_LOOK'], march: ['/src/sky/clouds/cloudTune.ts', 'CLOUD_TUNE'], map: ['/src/sky/clouds/cloudMap.ts', 'CLOUD_MAP_TUNE'], profile: ['/src/sky/clouds/cloudProfile.ts', 'PROFILE_LOOK'], recipe: ['/src/sky/clouds/cloudRecipe.ts', 'RECIPE_TUNE'], give: ['/src/sky/clouds/cloudDyn.ts', 'DYN_TUNE'] };
    const back = {};
    for (const [g, keys] of Object.entries(tune ?? {})) {
      if (!groups[g]) continue;
      const M = await imp(groups[g][0]);
      const o = M[groups[g][1]];
      back[g] = {};
      for (const k of Object.keys(keys)) if (o && k in o) back[g][k] = o[k];
    }
    // Row 24a: a set may ask the clouds' debugging switches too (`clouds`: `{ ceiling: true }`, item 2's program), put back after; the
    // stand waits for the programs such a switch or a moved light read builds to land (`CLOUD_READS.ready`), then a few frames.
    const asks = tune && tune.clouds ? tune.clouds : null;
    if (asks) {
      back.clouds = {};
      if ('ceiling' in asks) back.clouds.ceiling = false;
      // (Item 7: the calm twin's switch, `{ calm: false }` the anvil's program in every sky, put back as it stood.)
      if ('calm' in asks) back.clouds.calm = D.clouds().march?.pass?.calm?.asked !== false;
      tune = { ...tune };
      delete tune.clouds;
    }
    B.dialsBack = back;
    const r = D.clouds({ tune });
    if (asks) await D.clouds(asks);
    if (asks || movesProgram(tune && tune.march)) await programsLanded();
    // His recipe's dials moved (before the one model: switched on, its noise baked and its program built behind the loading screen;
    // since it, a moved dilation baking his noise again there): the stand waits until it is whole and drawn (or two minutes), then
    // for the screen to go and a few frames. The same words read both builds' reports (`march.pass.recipe.ready`).
    let recipe = null;
    if (tune && tune.recipe) {
      const t0 = performance.now();
      let rp = null;
      while (performance.now() - t0 < 120000) {
        rp = D.clouds().march?.pass?.recipe ?? null;
        if (rp && rp.ready && !rp.curtain && !document.querySelector('#loading.on')) break;
        await wait(250);
      }
      await frames(10);
      recipe = { ready: !!rp?.ready, waitedMs: Math.round(performance.now() - t0), prepareMs: rp?.prepareMs ?? null, bakeMs: rp?.noise?.stats?.bakeMs ?? null };
    }
    return { said: r?.said ?? [], back, recipe };
  };
  B.undials = async () => {
    if (B.dialsBack) {
      const { clouds: asks, ...tune } = B.dialsBack;
      D.clouds({ tune });
      if (asks) await D.clouds(asks);
      if (asks || movesProgram(tune.march)) await programsLanded();
      B.dialsBack = null;
    }
    return 'undials';
  };

  // ---- a pass (`ghost.js`): the held camera moved at `speed` m/s along its heading (or turned at `turn` degrees a second),
  // frame by frame, from the view's stood pose; at each of `at` (seconds of motion) the page's frames are kept back so the
  // canvas keeps the frame drawn in motion, `window.__bFrozen` says which, and the bench shoots it and thaws. The poses are
  // kept, and `still(k)` stands the camera at pose k for its settled twin.
  B.pass = async (p) => {
    const M = await imp('/src/sky/skyMatch.ts');
    const H = M.MATCH_HOLD;
    const pitch = ((p.pitchDeg ?? 0) * Math.PI) / 180;
    // The heading the view stands on (its own direction from its quaternion's back axis).
    const q = [H.qx, H.qy, H.qz, H.qw];
    const bz = [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
    let yaw = Math.atan2(bz[0], bz[2]);
    const dirNow = () => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    face(H, dirNow(), H.fov);
    const start = { x: H.x, y: H.y, z: H.z };
    window.__bPoses = [];
    window.__bFrozen = 0;
    const at = p.at ?? [1.5, 2.5, 3.5];
    const secs = p.secs ?? 4;
    const t0 = performance.now(); let last = t0; let k = 0; let moving = 0;
    await new Promise((res) => {
      const step = (now) => {
        if (window.__bThawed) { window.__bThawed = false; last = now; }
        const dt = Math.min((now - last) / 1000, 0.05); last = now; moving += dt;
        const freezing = k < at.length && moving >= at[k];
        if (!freezing) {
          if (p.turn) { yaw += ((p.turn * Math.PI) / 180) * dt; face(H, dirNow(), H.fov); }
          else { const dd = dirNow(); H.x += dd[0] * p.speed * dt; H.y += dd[1] * p.speed * dt; H.z += dd[2] * p.speed * dt; }
        }
        if (freezing) {
          window.__bPoses.push({ x: H.x, y: H.y, z: H.z, qx: H.qx, qy: H.qy, qz: H.qz, qw: H.qw, fov: H.fov, t: +moving.toFixed(3) });
          k++;
          window.__bFrozen = k; window.__bHold = true;
        }
        if (moving < secs) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    B.passStart = start;
    return { poses: window.__bPoses.length, ms: Math.round(performance.now() - t0), flight: D.clouds().march?.pass?.reuse?.flight ?? null };
  };
  B.thaw = () => { window.__bFrozen = 0; window.__bThawed = true; release(); return 'thawed'; };
  B.still = async (k) => {
    const M = await imp('/src/sky/skyMatch.ts');
    const H = M.MATCH_HOLD; const p = window.__bPoses[k];
    H.x = p.x; H.y = p.y; H.z = p.z; H.qx = p.qx; H.qy = p.qy; H.qz = p.qz; H.qw = p.qw; H.fov = p.fov;
    await frames(3);
    return { still: k, t: p.t };
  };

  // ---- the clouds' whole cost (`costs.js`'s `l1one`, the GPU timers): the chain's cloud sections (march, resolve, motion,
  // composite), the map's own compute and the light bake's own (`clouds({ time })`), each section's p50 over `frames` card frames;
  // with a build that sums sections frame by frame (`gpu({ perf: { sums } })`), the whole's p50 and p95 over those frames too.
  // (Row 24a's check: the bake's dispatches are compute passes, which the chain's pass timers never see, so until they were timed
  // here the whole left out its 0.06 to 0.07 ms a frame and every saving read that much high. Its mean a frame, every frame counted;
  // a build without the bake answers none, nought added.) (Row 24a's close: the clouds' shadow's own map and its compute are gone, the
  // bake drawing the shadow; a build of item 8 timed here leaves its map's 0.03 ms out of the whole.)
  B.cost = async (n = 120) => {
    const e0 = D.gpu().gpuErrors.count;
    const g = await D.gpu({ perf: { frames: n, gpu: true, gpuFrames: n, sums: { clouds: ['chain: clouds.'] } } });
    const s = g.gpu?.sections ?? {};
    const v = (k) => r4(typeof s[k] === 'object' ? s[k]?.p50 ?? s[k]?.mean : s[k] ?? null);
    let map = null;
    let bake = null;
    try {
      const m = await D.clouds({ time: { frames: n } });
      map = r4(m?.map?.medianMs ?? m?.map?.p50 ?? (typeof m?.map === 'number' ? m.map : null));
      bake = typeof m?.bake?.meanMs === 'number' ? r4(m.bake.meanMs) : null;
    } catch {}
    // The map's whole bake (both rings every frame, `clouds({ time: { full: true } })`), beside the parts as they run: the
    // map's own cost before and after a change to its texel (pass 3, W2b part B). Not in `whole`.
    let mapFull = null;
    try { const m = await D.clouds({ time: { frames: n, full: true } }); mapFull = r4(m?.map?.medianMs ?? null); } catch {}
    const num = (x) => (typeof x === 'number' ? x : 0);
    // (The march by the program drawn: a hero storm's is named its own.)
    const parts = { march: v('chain: clouds.march') ?? v('chain: clouds.march-hero') ?? v('chain: clouds.kept-march') ?? v('chain: clouds.kept-march-hero'), resolve: v('chain: clouds.resolve'), motion: v('chain: clouds.motion'), composite: v('chain: clouds.composite') };
    const sum = g.gpu?.sums?.clouds ?? null;
    const r = D.clouds().march?.pass?.reuse ?? {};
    // Where the give-way stood after the reading (held off by the boot; a dial set may turn it on): its rung and the share of the display it draws the picture at.
    const gv = D.clouds().march?.give ?? null;
    return {
      give: gv ? { on: gv.on, level: gv.level, picture: gv.picture } : null,
      whole: r4(num(parts.march) + num(parts.resolve) + num(parts.motion) + num(parts.composite) + num(map) + num(bake)),
      wholeP95: sum ? r4(sum.p95 + num(map) + num(bake)) : null,
      chainP50: sum ? sum.p50 : null, chainP95: sum ? sum.p95 : null, framesTimed: g.gpu?.renderMs?.n ?? null,
      ...parts, map, bake, mapFull, card: g.gpu?.renderMs?.p50 ?? null, cardP95: g.gpu?.renderMs?.p95 ?? null,
      mode: r.mode ?? null, flight: r.flight?.on ?? null, errors: D.gpu().gpuErrors.count - e0,
    };
  };

  // The map held to its twin (`clouds({ check: true })`): every drawn layer's rings (and, where the build has them, their second
  // slices) read back and compared texel for texel; the worst difference in 255ths, by ring and slice (`--check`).
  B.check = async () => {
    try {
      const c = await D.clouds({ check: true });
      const rings = (c?.rings ?? []).map((g) => ({ layer: g.layer, name: g.name, ring: g.ring, slice: g.slice ?? 'cover, mix, wet, top', worst255: g.worst255, over2: g.over2Share, ...(g.past ? { past: g.past } : {}) }));
      // Pass 3, W2b part C: the rain at the camera, the twin's read against the card's second slice there (null on a build without it).
      return { said: c?.check ?? String(c), worst255: rings.reduce((m, g) => Math.max(m, g.worst255 ?? 0), 0), rings, rain: c?.rainAtCamera ?? null };
    } catch (e) { return { error: String(e).slice(0, 200) }; }
  };

  // The skip against the march without it, at every place share (`--probe`): the game's own programs probe
  // (`clouds({ programs })`: both marches drawn into both targets at one frame's numbers, read back, every byte compared), held frame by
  // frame until the frame's place share (`CLOUD_RU.ru.y`, the Bayer place's value over sixteen, which each tile turns round by
  // `tileShift` and the steady samples fade to nought within `steadyNear`; each tile's rays take its sixteen shares over the sixteen) is
  // the one asked, for each of the sixteen in turn; the record says both dials' lanes it was drawn at (t0.x, t11.z; null on a base
  // built before them) beside the start share and the switch. A probe drawn at whatever share the next frame has proves that share
  // alone: at a camera inside cloud the skip's dropped first sample showed at share nought only, one in sixteen (`testing.md`). The
  // march pass's `probePrograms` is wrapped on its instance, calling the method it wraps unchanged, and taken off again after, so
  // nothing of the game's code moves; a share not reached within `holdMost` frames is drawn at the frame's own and said. The march
  // drawn now (its bake and calm program, and in a base before wave 7 its long shadows' program where it reports one drawn) is the probe's
  // pair. A build with no skip (whose probe refuses `jump`) is said and probed no further.
  B.probe = async ({ shares = [...Array(16).keys()], holdMost = 64 } = {}) => {
    let M, Rs;
    try { M = await imp('/src/sky/clouds/cloudMarch.ts'); Rs = await imp('/src/sky/clouds/cloudResolve.ts'); } catch (e) { return { none: `no march to probe: ${String(e).slice(0, 160)}` }; }
    const p = typeof M.cloudPassNow === 'function' ? M.cloudPassNow() : null;
    if (!p || typeof p.probePrograms !== 'function' || !Rs.CLOUD_RU?.ru) return { none: 'no march pass with a programs probe and a start share here' };
    const pass = D.clouds().march?.pass ?? {};
    // (Wave 7's build has no `long` field, its probe none either: since then every bake program reads the far part, its strength a lane.)
    const spec = { bake: pass.bake?.drawing ? pass.bake.liveSteps : 0, calm: !!pass.calm?.drawing };
    if (pass.bake?.drawing && pass.bake.long === true) spec.long = true;
    const H = { want: null, held: 0, at: null, missed: false };
    const own = Object.getPrototypeOf(p).probePrograms;
    p.probePrograms = function (r, into) {
      const ru = Rs.CLOUD_RU.ru;
      if (H.want !== null && Math.abs(ru.y - H.want) > 1e-6 && H.held < holdMost) { H.held++; return undefined; }
      H.missed = H.want !== null && Math.abs(ru.y - H.want) > 1e-6;
      H.at = { share: r4(ru.y * 16), place: [Rs.CLOUD_RU.qs.z, Rs.CLOUD_RU.qs.w], frame: this.frameNo ?? null, held: H.held, lane: M.CLOUD_U.l12.x, startShare: M.CLOUD_U.t0.z, tileShift: M.CLOUD_U.t0.x ?? null, steadyNear: M.CLOUD_U.t11?.z ?? null, jitter: M.CLOUD_U.tr.w };
      H.held = 0;
      return own.call(this, r, into);
    };
    const rows = [];
    try {
      for (const sh of shares) {
        H.want = sh / 16;
        H.held = 0;
        H.at = null;
        H.missed = false;
        const res = await D.clouds({ programs: { a: spec, b: { ...spec, jump: true } } });
        if (res?.programs === 'refused') return { none: 'this build has no skip: its probe refuses `jump`', why: res.why ?? null };
        if (typeof res?.programs === 'string') return { none: res.programs };
        rows.push({ share: sh, drewAt: H.at, missed: H.missed, same: res?.same ?? null, targets: (res?.targets ?? []).map((t) => ({ target: t.target, bytes: t.bytes, differ: t.bytesDiffering, worst: r4(t.worstThrough) })), jump: res?.jump ?? null, ...(res?.error ? { error: String(res.error).slice(0, 200) } : {}) });
      }
    } finally {
      H.want = null;
      delete p.probePrograms;
    }
    const atShare = (x) => !!x.drewAt && !x.missed && x.drewAt.share === x.share;
    // A share is proved only where it was drawn at its own share with the skip's lane on (`jump.forced`: the map's bound whole and the
    // warp within its borders) and both sides compared; anywhere else both sides drew the march without the skip and are alike for nothing.
    const notProved = rows.filter((x) => !(atShare(x) && x.jump?.forced === true && typeof x.same === 'boolean')).map((x) => x.share);
    const apart = rows.filter((x) => x.same === false).map((x) => x.share);
    const worst = r4(rows.reduce((m, x) => Math.max(m, ...x.targets.map((t) => t.worst ?? 0)), 0));
    const said = `the skip against the march without it: ${apart.length} of ${rows.length} shares apart${apart.length ? ` (${apart.join(', ')})` : ''}, ${notProved.length ? `${notProved.length} NOT PROVED (${notProved.join(', ')}: the skip not drawn, or the share not held)` : 'every share proved'}, worst ${worst}`;
    return { spec, shares: rows.length, drawnAtItsShare: rows.filter(atShare).length, apart, notProved, skipDrawn: rows.filter((x) => x.jump?.forced).length, worst, said, rows };
  };

  // The street's camera on foot (the cost views' first): the player stood, the view looked.
  B.look = (yaw, pitch) => { D.look(yaw, pitch); return 'looked'; };
  return 'bench in';
})()
