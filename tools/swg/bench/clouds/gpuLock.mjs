// The cloud bench's GPU lock: two agents never time the card at once. A lock file (by default
// `A:\swg3js\port\scratch\gpu.lock`, `--lock` or SWG3JS_GPU_LOCK elsewhere) holds its owner, its process id, its host and an
// expiry, as JSON. It is taken by an exclusive create, so of two takers one wins. A lock whose expiry has passed or whose
// process is gone (on this host) is broken, but only inside a short second lock (`<file>.break`), and every release goes
// through that too, so no taker ever removes a lock another has just made. Screenshots and measures take no lock; timing does.
import { openSync, writeSync, closeSync, readFileSync, unlinkSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The lock file's holder, or null when there is none or it cannot be read. */
export function readLock(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Whether a process lives (on this host; a lock from another host is trusted to its expiry). */
export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e && e.code === 'EPERM';
  }
}

/** Why a holder no longer holds (expired, gone), or null while it does. */
export function staleWhy(holder, now = Date.now()) {
  if (!holder || typeof holder !== 'object') return 'unreadable';
  if (!(holder.expires > now)) return 'expired';
  if (holder.host === hostname() && typeof holder.pid === 'number' && !alive(holder.pid)) return 'its process is gone';
  return null;
}

/** Create `file` holding `text`, only if it does not exist: true when this call made it. */
function createOnly(file, text) {
  let fd;
  try {
    fd = openSync(file, 'wx');
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
  return true;
}

/** Run `fn` inside the breaker (`<file>.break`), a short lock of its own, broken itself when older than `breakMs`. */
async function underBreaker(file, fn, breakMs = 10000) {
  const b = `${file}.break`;
  const t0 = Date.now();
  for (;;) {
    if (createOnly(b, String(process.pid))) break;
    try {
      if (Date.now() - statSync(b).mtimeMs > breakMs) unlinkSync(b);
    } catch { /* gone already */ }
    if (Date.now() - t0 > 60000) throw new Error(`the breaker ${b} stayed taken for a minute`);
    await wait(20 + Math.random() * 30);
  }
  try {
    return fn();
  } finally {
    try { unlinkSync(b); } catch { /* gone */ }
  }
}

/**
 * Take the lock: `{ owner, ttlMs, waitMs, pollMs, log }`. Waits while another holds it (polling), breaks a stale one, and
 * answers a handle `{ waitedMs, renew(ttlMs), release(), holder }`; throws when `waitMs` passes first.
 */
export async function takeLock(file, { owner = 'cloud bench', ttlMs = 20 * 60000, waitMs = 60 * 60000, pollMs = 500, log = () => {} } = {}) {
  const t0 = Date.now();
  let said = false;
  for (;;) {
    const holder = { owner, pid: process.pid, host: hostname(), taken: new Date().toISOString(), expires: Date.now() + ttlMs };
    const text = JSON.stringify(holder);
    if (createOnly(file, text)) {
      const waitedMs = Date.now() - t0;
      if (said || waitedMs > 1000) log(`gpu lock: taken after waiting ${(waitedMs / 1000).toFixed(1)} s`);
      return makeHandle(file, holder, waitedMs);
    }
    const now = readLock(file);
    const why = staleWhy(now);
    if (why) {
      await underBreaker(file, () => {
        const again = readLock(file);
        // Only the very lock judged stale is removed (a fresh one made meanwhile has another taken time).
        if (again && now && again.taken === now.taken && again.pid === now.pid && staleWhy(again)) {
          unlinkSync(file);
          log(`gpu lock: broke ${now.owner}'s (${why})`);
        } else if (!again && !now) {
          try { unlinkSync(file); } catch { /* gone */ }
        }
      });
      continue;
    }
    if (!said) {
      log(`gpu lock: held by ${now?.owner} (process ${now?.pid}) until ${new Date(now?.expires).toISOString()}; waiting`);
      said = true;
    }
    if (Date.now() - t0 > waitMs) throw new Error(`gpu lock: still held by ${now?.owner} after ${(waitMs / 60000).toFixed(1)} min`);
    await wait(pollMs);
  }
}

function makeHandle(file, holder, waitedMs) {
  let held = true;
  return {
    waitedMs,
    holder,
    /** Push the expiry on (a long timing): rewritten inside the breaker, only while the lock is still this one. */
    async renew(ttlMs = 20 * 60000) {
      if (!held) return false;
      return underBreaker(file, () => {
        const now = readLock(file);
        if (!now || now.taken !== holder.taken || now.pid !== holder.pid) return false;
        holder.expires = Date.now() + ttlMs;
        // Written in place (never removed and made again, which another taker could step into); a reader that meets it half
        // written finds it unreadable and goes to the breaker, which this holds.
        writeFileSync(file, JSON.stringify(holder));
        return true;
      });
    },
    /** Let go: removed inside the breaker, only while it is still this one. */
    async release() {
      if (!held) return false;
      held = false;
      return underBreaker(file, () => {
        const now = readLock(file);
        if (!now || now.taken !== holder.taken || now.pid !== holder.pid) return false;
        unlinkSync(file);
        return true;
      });
    },
  };
}
