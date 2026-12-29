// The big storm's bench inside the game's page (`storm.mjs` evaluates it after `stand.js` and `benchRun.mjs`' `PAGE_TIME`; it installs
// `window.__storm`). It moves one thing at a time through the game's own console, waits until what was asked for is drawn, and hands
// back what a stretch of frames looked like as plain times: when each frame came, when its work was handed to the card and when the
// card had done it. Nothing is worked out here (`stormRules.mjs` does, where a test can hold it), and nothing of the game's code moves.
(() => {
  const D = window.__debug;
  const B = window.__bench;
  const S = (window.__storm = {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = B.frames;
  const mods = {};
  const imp = async (p) => (mods[p] ??= await import(p));
  const r2 = (x) => Math.round(x * 100) / 100;

  // The light shafts and the smooth rays, thin and long, that this quality draws: none of any laid, or the quality's own numbers again.
  let shafts = false;
  S.shafts = (on) => { const n = on ? null : 0; if (shafts) D.shafts({ cols: n, thin: n, long: n }); return shafts; };

  /**
   * By which of the clouds' drawings a sky is drawn: as the game picks it (`plays`), or, with no storm there, held to the ordinary one every
   * sky with small storms has (`plain`: never the calm sky's, which has no code for any storm), or to the storm's own (`storms`). A build whose
   * console knows no such choice answers `reading` with something else, and only the first two are to be had.
   */
  let knows = false;
  let drawing = 'plays';
  S.drawing = (which) => { D.clouds({ calm: which !== 'plain' }); if (knows) D.clouds({ reading: which === 'storms' }); drawing = which; return which; };

  /**
   * The bench's own footing: the weather brings no big storm of its own, no lightning by chance (a flash held is a reading of its own), the
   * clouds keep their size, no light shafts stand. Answers what every number the steps move started at, so each can be put back.
   */
  S.begin = async () => {
    const lit = typeof D.shafts === 'function' ? D.shafts() : null;
    shafts = !!lit && lit.on === true && lit.cols > 0;
    knows = typeof D.clouds({ reading: false })?.stands === 'boolean';
    S.shafts(false);
    // (A held level is walked to over some seconds, from wherever the schedule stood: the clear day is taken at once.)
    D.weather({ kind: null, level: 0, snap: true });
    const march = (await imp('/src/sky/clouds/cloudTune.ts')).CLOUD_TUNE;
    const hero = (await imp('/src/sky/clouds/cloudHero.ts'));
    const shade = (await imp('/src/sky/clouds/cloudSun.ts')).CLOUD_SHADOW_TUNE;
    const word = (k) => hero.PIECE_WORDS[Math.round(hero.HERO_TUNE[k])];
    const starts = {
      march: { trace: march.trace, raisedSteps: march.raisedSteps, raisedStepsHorizon: march.raisedStepsHorizon, farSteps: march.farSteps, reach: march.reach, stormReach: march.stormReach, liveSteps: march.liveSteps, lightBake: march.lightBake, bakePeriod: march.bakePeriod },
      hero: { tower: word('tower'), anvil: word('anvil'), base: word('base') },
      shadow: { strength: shade.strength },
      storms: { on: (await imp('/src/sky/clouds/cloudStorm.ts')).STORM_TUNE.on },
    };
    const s = D.shadows().settings;
    const said = D.clouds({ tune: { hero: { weather: 'off' }, flash: { often: 0 }, give: { on: 0 } } })?.said ?? [];
    return { starts, shafts, storms: knows, suns: [s.shadowDistance, s.shadowCasterRadius], said };
  };

  S.tune = (t) => D.clouds({ tune: t })?.said ?? [];
  S.flash = (v) => { const r = D.clouds({ flash: v }); return r?.said ?? r ?? null; };
  S.rain = (on) => { D.weather({ draw: on }); return on; };
  S.wet = (w) => { D.weather({ wetness: w, puddles: w }); return w; };
  S.suns = (far, least) => D.shadows(far, least).settings;
  /**
   * The rain under a storm put overhead (`falls`), or none once it has gone: the weather's heaviest rain, falling whole wherever the camera
   * stands. (How much of it a cloud lets fall is worked out as the shared clock moves, and the bench holds that clock.) The clouds' own
   * level stays as it is held. Both ways are taken at once: left to itself the weather clears over some nine seconds, and what is read in
   * them is read in the rain.
   */
  let follows = null;
  let falling = false;
  S.downpour = async (falls) => {
    follows ??= (await imp('/src/sky/clouds/cloudMap.ts')).CLOUD_MAP_TUNE.rainFollowsCloud;
    D.clouds({ tune: { map: { rainFollowsCloud: falls ? 0 : follows } } });
    D.weather(falls ? { kind: 'rain', level: 3, snap: true } : { kind: null, level: 0, snap: true });
    falling = falls;
    await frames(10);
    const w = D.weather();
    return { rain: w.rain, here: w.fallHere, level: D.clouds().level?.now ?? null };
  };

  /**
   * The game let come to rest after it arrived, before anything is read: a second's frames at a time, until they are no quicker than
   * three seconds before (or `capMs`). The world's last pieces, or whatever else the computer was doing, would else be read as the sky's.
   */
  S.settle = async (capMs = 30000) => {
    const t0 = performance.now();
    const rows = [];
    while (performance.now() - t0 < capMs) {
      const a = performance.now();
      let n = 0;
      while (performance.now() - a < 1000) { await frames(1); n++; }
      rows.push(r2((performance.now() - a) / n));
      const k = rows.length;
      if (k >= 6 && B.quiet() && rows[k - 1] > 0.95 * rows[k - 4] && rows[k - 2] > 0.95 * rows[k - 5]) break;
    }
    return { rows, ms: Math.round(performance.now() - t0) };
  };

  /** What the clouds are doing now, in the few words a reading keeps. */
  S.state = () => {
    const c = D.clouds();
    const p = c.march?.pass ?? {};
    const g = c.march?.give ?? {};
    const h = c.storms?.hero ?? {};
    const pipes = B.pipes();
    const w = D.weather();
    return {
      sky: { level: w.level ?? 0, overcast: w.overcast ?? null, wet: w.wetness ?? null, falls: r2((w.rain ?? 0) * (w.fallHere ?? 1)), turning: w.waitingFor != null },
      on: c.on, drew: p.drewLast === true, rays: p.trace ?? null, calm: p.calm?.drawing ?? null, large: p.hero?.drawing ?? null,
      storm: { shape: h.asked ?? null, drawn: h.drawn === true, programs: h.programs ?? null, tookMs: h.tookMs ?? null, km: h.km ?? null, why: h.why ?? null, stood: !!c.storms?.table?.stood, inReach: c.storms?.table?.inReach ?? null, nearestKm: c.storms?.table?.nearest?.[0]?.km ?? null },
      light: { asked: p.bake?.asked ?? null, whole: p.bake?.whole ?? null, drawing: p.bake?.drawing ?? null, live: p.bake?.liveSteps ?? null },
      give: { on: g.on ?? null, picture: g.picture ?? null, rung: g.rung ?? null, last: g.last ?? null },
      rain: c.rain?.rate ?? null, built: pipes.byDraw, pending: (pipes.pending?.items ?? 0) + (pipes.pending?.inFlight ?? 0), errors: pipes.errors,
      hidden: document.hidden, lost: B.lost(),
    };
  };

  /** What is still being made or worked out, in words: a reading taken while any of it runs would be of something else. */
  S.waits = (shape) => {
    const s = S.state();
    const why = [];
    if (s.on && !s.drew) why.push('the clouds were not drawn yet');
    if (s.on && D.clouds().march?.pass?.hero?.compiling) why.push("the storm's drawing was still being built");
    if (s.on && shape && !s.storm.drawn) why.push("the storm's own shape was not drawn yet");
    const b = D.clouds().march?.pass?.bake;
    if (s.on && b && b.asked > 0 && !(b.program === b.asked && b.whole && b.drawing)) why.push("the clouds' light was still being worked out");
    if (s.on && b && b.asked === 0 && b.program !== 0) why.push('the plainer drawing was still being built');
    if (s.on && drawing === 'storms' && !D.clouds().march?.pass?.hero?.readingAlone) why.push("the storm's own drawing did not stand");
    if (s.on && drawing !== 'plays' && s.large) why.push('the storm was still there');
    if (s.on && drawing === 'plain' && s.calm) why.push("the calm sky's drawing still stood");
    if (Math.abs(s.sky.level - (falling ? 3 : 0)) > 0.02 || s.sky.turning) why.push('the weather was still changing');
    return why;
  };
  /**
   * Waited until nothing of that is left (or `capMs`), then for the world's own building to stop (four seconds at the most), then a few frames.
   * `why` what of it was left as the time ran out, `world` whether the world was still building then.
   */
  S.ready = async (capMs = 20000, shape = false) => {
    const T = await imp('/src/sky/clouds/cloudTune.ts');
    const t0 = performance.now();
    if (T.CLOUD_READS?.ready) await Promise.race([T.CLOUD_READS.ready(), wait(capMs)]);
    await frames(3);
    let why = S.waits(shape);
    while (why.length && performance.now() - t0 < capMs && !B.lost()) { await frames(2); why = S.waits(shape); }
    const t1 = performance.now();
    const waited = t1 - t0;
    while (!B.quiet() && performance.now() - t1 < 4000) await frames(2);
    const world = !B.quiet();
    await frames(6);
    return { ms: Math.round(waited), why, world };
  };

  /** The card's queue watched for a while: when each frame's first work was handed over, and the queue it went to. */
  const watch = () => {
    const proto = window.GPUQueue?.prototype;
    if (!proto) return { first: () => 0, queue: () => null, off: () => {} };
    const was = proto.submit;
    let first = 0;
    let queue = null;
    const watched = function (lists) { if (first === 0) first = performance.now(); queue = this; return was.call(this, lists); };
    proto.submit = watched;
    return { first: () => { const t = first; first = 0; return t; }, queue: () => queue, off: () => { if (proto.submit === watched) proto.submit = was; } };
  };
  /**
   * One reading: about `ms` of frames at whatever length they have (24 to 400 of them), each with the moment the screen gave it, the
   * moment its first work went to the card and the moment the card had done the last of it; beside them the game's own frame report
   * over the same frames (the processor's part) and, for a few frames after, the card's own clock on every pass, drawn and computed.
   * `whole` has the clouds' map written whole in every frame of the stretch, and no frame report.
   */
  S.read = async ({ ms = 3000, cardFrames = 8, whole = false } = {}) => {
    const before = S.state();
    const look = [];
    await new Promise((res) => { const f = (t) => { look.push(t); if (look.length > 6) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const each = Math.max(1, (look[look.length - 1] - look[0]) / (look.length - 1));
    const n = Math.min(400, Math.max(24, Math.ceil(ms / each)));
    // (The map's own timing works out something of its own first, which is not of these frames: it is begun ahead of them, and runs on past them.)
    const mapped = whole ? D.clouds({ time: { frames: n + 30, full: true } }) : null;
    if (mapped) await frames(15);
    const w = watch();
    const came = [];
    const sent = [];
    const done = new Array(n + 1).fill(null);
    let report = null;
    let map = null;
    try {
      const all = new Promise((res) => {
        const f = (t) => {
          const k = came.length;
          came.push(t);
          const s = w.first();
          sent.push(s > 0 ? s : null);
          const q = w.queue();
          if (s > 0 && q) q.onSubmittedWorkDone().then(() => { done[k] = performance.now(); }, () => {});
          if (k >= n) res(); else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
      if (mapped) map = await mapped;
      else report = await D.gpu({ perf: { frames: n, noCount: true, gpu: cardFrames > 0, gpuFrames: cardFrames, sums: { clouds: ['chain: clouds.'] } } });
      await all;
    } finally { w.off(); }
    const after = S.state();
    const g = report?.gpu ?? {};
    const heap = performance.memory?.usedJSHeapSize;
    return {
      came: came.map(r2), sent: sent.map((x) => (x === null ? null : r2(x))), done: done.map((x) => (x === null ? null : r2(x))),
      main: report?.mainThread?.frame?.p50 ?? null,
      card: { drawn: g.renderMs?.p50 ?? null, frames: g.renderMs?.n ?? 0, clouds: g.sums?.clouds?.p50 ?? null, passes: g.sections ?? null, computed: g.compute?.ms?.p50 ?? null, computes: g.compute?.sections ?? null, coarse: g.coarse ?? null, why: g.why ?? g.compute?.why ?? null },
      ...(map ? { map: { ms: map.map?.medianMs ?? null, light: map.bake?.meanMs ?? null } } : {}),
      heapMb: heap > 0 ? Math.round(heap / 1048576) : null,
      built: after.built !== null && before.built !== null ? after.built - before.built : null, errors: (after.errors ?? 0) - (before.errors ?? 0),
      state: after,
    };
  };

  /**
   * The first minute after a storm is put there: the storm stood (`{ at: [dx, dz] metres from the stage, age, shape }`) as one frame ends,
   * and from then a row a second (its frames, their time, the longest, and what was still being made as the second ended). Runs by itself;
   * `minuteSoFar` answers the rows there are, so whoever asks can keep them as they come.
   */
  S.minute = (storm, seconds) => {
    const M = (S.m = { rows: [], said: [], done: false });
    const spec = { ...storm, at: [B.home.x + storm.at[0], B.home.z + storm.at[1]] };
    let t0 = -1;
    let last = 0;
    let row = null;
    const f = (t) => {
      if (t0 < 0) {
        t0 = t;
        M.said = D.clouds({ storm: spec })?.said ?? [];
        row = { s: 1, frames: 0, ms: 0, worst: 0 };
      } else {
        const dt = t - last;
        row.frames++;
        row.ms += dt;
        if (dt > row.worst) row.worst = dt;
        if (t - t0 >= row.s * 1000) {
          const s = S.state();
          M.rows.push({ s: row.s, frames: row.frames, ms: r2(row.ms / row.frames), worst: r2(row.worst), programs: s.storm.programs, drawn: s.storm.drawn, light: s.light.asked > 0 ? s.light.whole && s.light.drawing : null, pending: s.pending, picture: s.give.picture });
          row = { s: Math.floor((t - t0) / 1000) + 1, frames: 0, ms: 0, worst: 0 };
        }
      }
      last = t;
      if (t - t0 < seconds * 1000 && !B.lost()) requestAnimationFrame(f);
      else M.done = true;
    };
    requestAnimationFrame(f);
    return 'begun';
  };
  S.minuteSoFar = () => ({ ...S.m, lost: B.lost(), hidden: document.hidden });

  /** The clouds left to give way under load until the size they are drawn at has stood still for two seconds (or `capMs`); then `S.read` says what a frame is. */
  S.giveWay = async (capMs = 12000) => {
    D.clouds({ tune: { give: { on: 1 } } });
    const at = () => D.clouds().march?.give?.picture ?? null;
    const t0 = performance.now();
    let size = at();
    let since = t0;
    const seen = [size];
    await frames(20);
    while (performance.now() - t0 < capMs && !(performance.now() - since > 2000 && performance.now() - t0 > 3000)) {
      await frames(3);
      const now = at();
      if (now !== size) { size = now; since = performance.now(); seen.push(now); }
    }
    return { picture: size, seen, still: performance.now() - since > 2000, ms: Math.round(performance.now() - t0) };
  };

  // A slowness planted on purpose, to see that the bench names it (`storm.mjs --plant`): it stands only while a storm does.
  //   pixels     the clouds' picture drawn at twice its size each way, whatever size a step asks for
  //   processor  the page's own thread kept busy 12 ms in every frame
  let busy = false;
  S.plant = async (what, on, trace) => {
    if (what === 'pixels') (await imp('/src/sky/clouds/cloudTune.ts')).CLOUD_TUNE.trace = on ? trace * 2 : trace;
    if (what === 'processor' && on !== busy) {
      busy = on;
      const f = () => { const t = performance.now() + 12; while (performance.now() < t); if (busy) requestAnimationFrame(f); };
      if (on) requestAnimationFrame(f);
    }
    return on;
  };
  return 'storm bench in';
})()
