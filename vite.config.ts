import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { STORY_FILE, listStorySet } from './server/storySet.mjs';
import { editFileOf, editFileRel } from './src/story/placementPath.ts';
import { trackFileOf } from './src/race/trackPath.ts';
import { shippedPublic } from './tools/dev/shippedPublic.mjs';
import { servedFile } from './tools/dev/servedFile.mjs';
import { sendBytes } from './tools/dev/sendBytes.mjs';
import { skyPrivateMiddleware } from './tools/dev/skyPrivate.mjs';
import { labPhotosMiddleware } from './tools/dev/labPhotos.mjs';
import { PREBUNDLED } from './tools/dev/prebundled.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PRIVATE_DIR = path.resolve(ROOT, 'assets-private');
/** The owner's own story set, beside the checkout and git-ignored like the converted content. */
const STORY_DIR = path.resolve(ROOT, 'story-private');
/** The permanent placements' two layers (`src/story/placements.ts`): tracked files that ship with the build. */
const PLACEMENTS_DIR = path.resolve(ROOT, 'public', 'placements');
/** The worlds' race tracks (`src/race/trackFile.ts`): tracked files that ship with the build, one a world. */
const TRACKS_DIR = path.resolve(ROOT, 'public', 'tracks');
/** The owner's own imported models while they are work in progress (`npm run swg -- import`): git-ignored, served in dev alone. */
const IMPORTS_DIR = path.resolve(ROOT, 'imports-private');
/** The ones he has shipped (`--ship`): tracked public files every build carries. */
const SHIPPED_IMPORTS_DIR = path.resolve(ROOT, 'public', 'imports');
/** The finished planets kept on this machine (the planet wave's store, `tools/launcher/bakeStore.mjs`): git-ignored, written by the dev server alone. */
const BAKES_DIR = path.resolve(ROOT, 'bakes-private');

/** The list of the owner's story files, as `/story-private/index.json` hands it to the browser. */
function storyIndex(): string {
  let files: string[] = [];
  try {
    files = listStorySet(STORY_DIR).map((f: { path: string }) => f.path);
  } catch (err) {
    console.warn(`story-private: ${(err as Error).message}`);
  }
  return JSON.stringify({ files });
}

/**
 * Serves the git-ignored story-private/ folder (the owner's own quests and the rest) at /story-private/
 * in dev, with `/story-private/index.json`, the list of its files, made fresh on every ask; watches it
 * and tells the page (`story:changed`, a custom HMR event) when anything in it changes, so an edit
 * reloads the story without a restart; and copies it into dist/ on a local build with its index written.
 * A release build (SWG3JS_NO_PRIVATE=1) never carries it, exactly as with assets-private, and the
 * release pack refuses any path through it.
 */
function privateStory(): Plugin {
  return {
    name: 'private-story',
    configureServer(server) {
      server.middlewares.use('/story-private', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
        res.setHeader('Cache-Control', 'no-store');
        if (rel === '/index.json') {
          res.setHeader('Content-Type', 'application/json');
          res.end(storyIndex());
          return;
        }
        const file = path.resolve(STORY_DIR, `.${rel}`);
        if (!file.startsWith(STORY_DIR + path.sep) || !STORY_FILE.test(file) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain');
          res.end('not found');
          return;
        }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        fs.createReadStream(file).pipe(res);
        void next;
      });
      server.watcher.add(STORY_DIR);
      let timer: ReturnType<typeof setTimeout> | null = null;
      const changed = (file: string): void => {
        const abs = path.resolve(file);
        if (abs !== STORY_DIR && !abs.startsWith(STORY_DIR + path.sep)) return;
        // An editor saving a file touches it more than once: one word for the lot.
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          server.ws.send('story:changed', { at: Date.now() });
        }, 150);
      };
      for (const ev of ['add', 'change', 'unlink', 'addDir', 'unlinkDir'] as const) server.watcher.on(ev, changed);
    },
    closeBundle() {
      if (process.env.SWG3JS_NO_PRIVATE === '1') return;
      if (!fs.existsSync(STORY_DIR)) return;
      const out = path.resolve(ROOT, 'dist/story-private');
      fs.cpSync(STORY_DIR, out, { recursive: true });
      fs.writeFileSync(path.join(out, 'index.json'), storyIndex());
    },
  };
}

/**
 * Serves the git-ignored imports-private/ folder (the owner's own models the import command made, Map-maker II's tenth wave)
 * at /imports-private/ in dev alone, as story-private/ is: every answer fresh from the disk (the command writes the folder
 * while the dev server runs, and the editor's Reload imports reads it again), a file that is not there a 404. Never built:
 * there is no copy into dist/, so no build and no release carries a model the owner has not shipped (`--ship` writes into
 * public/imports/, which a build carries as any tracked public file).
 */
function privateImports(): Plugin {
  return {
    name: 'private-imports',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/imports-private', (req, res) => {
        // Only a file inside the folder (`servedFile`: no `..`, encoded or not, reaches the rest of the disk).
        const file = servedFile(IMPORTS_DIR, req.url);
        res.setHeader('Cache-Control', 'no-store');
        if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain');
          res.end('not found');
          return;
        }
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : file.endsWith('.glb') ? 'model/gltf-binary' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream');
        sendBytes(req, res, file);
      });
      // And the shipped folder (public/imports/) answered from the disk too, as the placements' files are: Vite's own list of
      // the public folder learns of a file `--ship` wrote while it runs only once its watcher has told it.
      server.middlewares.use('/imports', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const file = servedFile(SHIPPED_IMPORTS_DIR, req.url);
        if (!file) return next();
        res.setHeader('Cache-Control', 'no-store');
        fs.readFile(file, (err, data) => {
          if (err) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('not found');
            return;
          }
          res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json; charset=utf-8' : file.endsWith('.glb') ? 'model/gltf-binary' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream');
          res.end(req.method === 'HEAD' ? undefined : data);
        });
      });
    },
  };
}

/**
 * A file's revision: twelve hex of the SHA-1 of its text as it stands, '' for no file. The placements endpoint stamps
 * every file it writes with the same (`tools/dev/placementsEndpoint.mjs`'s `revisionOf`), so the page can tell a word
 * about a file it has already landed from one about a file somebody else changed.
 */
function revisionOfFile(file: string): string {
  try {
    return createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
  } catch {
    return '';
  }
}

/**
 * Tells the page when one of the files under `public/placements/` changes (`placements:changed`, a custom HMR event
 * naming the kind of file, the world and the file's revision as it now stands), so an edit by hand, or the editor's own
 * write, is stood without a reload. Vite builds `public/` itself, and no module imports these files, so a save reloads
 * nothing on its own; this is the only word the page gets. A file in a dot folder or under a dot name says nothing, and
 * neither does anything that is not `<kind>/<world>.json` (`editFileOf`). The word keeps `layer` beside `kind` for a
 * page built before the kinds, which reads `layer` and passes over anything but the two layers.
 *
 * On the dev server it also answers the page's ask for one of those files itself, from the disk as it stands at
 * that moment, and a file that is not there with a 404. Vite would answer from its own list of the public folder,
 * which learns of a new file only once its watcher has told it: the page asking in the moment after the editor
 * first wrote a world's file (the editor says so the instant it is written) was handed the page itself, which
 * reads as no file at all, and the rows the save had just stood were taken down again.
 */
function placementFiles(): Plugin {
  return {
    name: 'placement-files',
    configureServer(server) {
      server.middlewares.use('/placements', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const word = editFileOf(decodeURIComponent((req.url ?? '/').split('?')[0]));
        if (!word) return next();
        // A kind's file where it is kept: in its kind's folder, or at the folder's own top (`solid.json`, `editFileRel`).
        const file = path.resolve(PLACEMENTS_DIR, editFileRel(word.kind, word.world));
        if (!file.startsWith(PLACEMENTS_DIR + path.sep)) return next();
        res.setHeader('Cache-Control', 'no-store');
        fs.readFile(file, (err, data) => {
          if (err) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('not found');
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(req.method === 'HEAD' ? undefined : data);
        });
      });
      server.watcher.add(PLACEMENTS_DIR);
      const timers = new Map<string, ReturnType<typeof setTimeout>>();
      const changed = (file: string): void => {
        const abs = path.resolve(file);
        if (!abs.startsWith(PLACEMENTS_DIR + path.sep)) return;
        const word = editFileOf(path.relative(PLACEMENTS_DIR, abs));
        if (!word) return;
        // An editor saving a file touches it more than once: one word for the lot, per file, with the revision the
        // file stands at once it has settled (the page drops a word at a revision it has already landed).
        const key = `${word.kind}/${word.world}`;
        const was = timers.get(key);
        if (was) clearTimeout(was);
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            server.ws.send('placements:changed', { kind: word.kind, layer: word.kind, world: word.world, rev: revisionOfFile(abs) });
          }, 150),
        );
      };
      for (const ev of ['add', 'change', 'unlink'] as const) server.watcher.on(ev, changed);
    },
  };
}

/**
 * The placement editor's endpoint, `POST /__dev/placements`, which writes a world's two files of permanent
 * placements under `public/placements/` one row at a time (`tools/dev/placementsEndpoint.mjs`, its rules in
 * `src/world/placementEdits.ts`). The dev server's alone: a build carries no server, a release is packed
 * without this file, and the launcher answers nothing but GET. The glue is loaded at the first ask by a name
 * worked out here, so it and what it imports are never this config's dependencies and editing them never
 * restarts the dev server; the price is that the endpoint runs the code it first loaded until a restart.
 * Every file it writes is said to the page at once (`placements:changed`; the page reads the file through the
 * placement files' own answer above, from the disk, so it finds what was just written), and the watcher above
 * says it again a moment later, which the page's sync finds already done.
 */
function placementsEditor(): Plugin {
  return {
    name: 'placements-editor',
    apply: 'serve',
    configureServer(server) {
      const glue = pathToFileURL(path.resolve(ROOT, 'tools', 'dev', 'placementsEndpoint.mjs')).href;
      server.middlewares.use('/__dev/placements', (req, res) => {
        import(/* @vite-ignore */ glue)
          // A word about a track file the batch wrote (the race drawer's) goes to the page as the tracks' own word, with its revision.
          .then((m: { handle: (req: unknown, res: unknown, opts: unknown) => Promise<void> }) => m.handle(req, res, { dir: PLACEMENTS_DIR, root: ROOT, notify: (word: { kind?: string; layer: string; world: string; rev?: string }) => server.ws.send(word.kind === 'tracks' ? 'tracks:changed' : 'placements:changed', word) }))
          .catch((err: unknown) => {
            if (res.headersSent) return;
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, why: `the placement editor's endpoint failed: ${err instanceof Error ? err.message : String(err)}` }));
          });
      });
    },
  };
}

/**
 * The tracks' files as the placements' are served (`placementFiles` above): `tracks:changed { world, rev }` said to the page
 * when a world's file changes, so a track edited by hand, or the editor's own write, is read again without a reload,
 * and the page's ask for a file answered from the disk as it stands, a file that is not there with a 404 (Vite's own
 * list of the public folder learns of a new file only once its watcher has told it).
 */
function trackFiles(): Plugin {
  return {
    name: 'track-files',
    configureServer(server) {
      server.middlewares.use('/tracks', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const word = trackFileOf(decodeURIComponent((req.url ?? '/').split('?')[0]));
        if (!word) return next();
        const file = path.resolve(TRACKS_DIR, `${word.world}.json`);
        if (!file.startsWith(TRACKS_DIR + path.sep)) return next();
        res.setHeader('Cache-Control', 'no-store');
        fs.readFile(file, (err, data) => {
          if (err) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('not found');
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(req.method === 'HEAD' ? undefined : data);
        });
      });
      server.watcher.add(TRACKS_DIR);
      const timers = new Map<string, ReturnType<typeof setTimeout>>();
      const changed = (file: string): void => {
        const abs = path.resolve(file);
        if (!abs.startsWith(TRACKS_DIR + path.sep)) return;
        const word = trackFileOf(path.relative(TRACKS_DIR, abs));
        if (!word) return;
        const was = timers.get(word.world);
        if (was) clearTimeout(was);
        timers.set(
          word.world,
          setTimeout(() => {
            timers.delete(word.world);
            // With the file's revision as it now stands, as the placements' word carries one: the page drops the word about
            // a write of its own (the world editor's batch) rather than reading the file back after every edit.
            server.ws.send('tracks:changed', { world: word.world, rev: revisionOfFile(abs) });
          }, 150),
        );
      };
      for (const ev of ['add', 'change', 'unlink'] as const) server.watcher.on(ev, changed);
    },
  };
}

/**
 * The track editor's endpoint, `POST /__dev/tracks`, which writes a world's track file under `public/tracks/` one track
 * at a time (`tools/dev/tracksEndpoint.mjs`, its rules in `src/race/trackEdits.ts`), loaded at the first ask by a name
 * worked out here, as the placements editor's is: the dev server's alone, and never this config's dependency.
 */
function tracksEditor(): Plugin {
  return {
    name: 'tracks-editor',
    apply: 'serve',
    configureServer(server) {
      const glue = pathToFileURL(path.resolve(ROOT, 'tools', 'dev', 'tracksEndpoint.mjs')).href;
      server.middlewares.use('/__dev/tracks', (req, res) => {
        import(/* @vite-ignore */ glue)
          .then((m: { handle: (req: unknown, res: unknown, opts: unknown) => Promise<void> }) => m.handle(req, res, { dir: TRACKS_DIR, notify: (word: { world: string }) => server.ws.send('tracks:changed', word) }))
          .catch((err: unknown) => {
            if (res.headersSent) return;
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, why: `the track editor's endpoint failed: ${err instanceof Error ? err.message : String(err)}` }));
          });
      });
    },
  };
}

/**
 * The finished planets' store, `/__bakes/` (the GPU port's planet wave): each look's bake as this machine's card made it, kept in
 * the git-ignored `bakes-private/` beside the checkout and read back behind a loading screen (`src/sky/look/planetStore.ts`),
 * through the launcher's own handler (`tools/launcher/bakeStore.mjs`: its names, sizes and this-machine rules), loaded at the first
 * ask by a name worked out here as the placement editor's is, so it is never this config's dependency. The dev server's alone: a
 * build carries no server and never copies the folder.
 */
function planetBakes(): Plugin {
  return {
    name: 'planet-bakes',
    apply: 'serve',
    configureServer(server) {
      const glue = pathToFileURL(path.resolve(ROOT, 'tools', 'launcher', 'bakeStore.mjs')).href;
      server.middlewares.use('/__bakes', (req, res) => {
        import(/* @vite-ignore */ glue)
          .then((m: { handleBakes: (req: unknown, res: unknown, opts: unknown) => Promise<void> }) => m.handleBakes(req, res, { dir: BAKES_DIR, sub: req.url ?? '/' }))
          .catch((err: unknown) => {
            if (res.headersSent) return;
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, why: `the planets' store failed: ${err instanceof Error ? err.message : String(err)}` }));
          });
      });
    },
  };
}
/**
 * `virtual:shipped-public`: in a build, the list of the tracked `public/tracks`, `public/placements` and `public/dem` files
 * the release carries (`tools/dev/shippedPublic.mjs`), so a built game asks for a world's tracks, its permanent
 * placements and a raster only when it has them; on the dev server `null`, no list at all, and every such file is asked
 * for and answered from the disk (`placementFiles`, `trackFiles`). Never kept current by a watcher: the module is fixed
 * in the page's loaded graph, so a list changed in dev would reload the page at the editor's first save of a world's
 * file, or tell the page not to fetch the file that save had just written. The player's own story's index is no part of
 * it: the launcher serves a folder the player names at run time (`storyDir`), which no list made here can know, so the
 * page asks for it at every boot.
 */
function shippedPublicList(): Plugin {
  const id = 'virtual:shipped-public';
  let build = false;
  return {
    name: 'shipped-public',
    configResolved(config) {
      build = config.command === 'build';
    },
    resolveId(source) {
      return source === id ? `\0${id}` : null;
    },
    load(source) {
      if (source !== `\0${id}`) return null;
      if (!build) return 'export default null;';
      return `export default ${JSON.stringify(shippedPublic(ROOT))};`;
    },
  };
}

/**
 * Serves the git-ignored assets-private/ folder (converted SWG content) at
 * /assets-private/ in dev and copies it into dist/ on build. The Pages
 * workflow builds from a clean checkout, so nothing private ever deploys.
 */
function privateAssets(): Plugin {
  return {
    name: 'private-assets',
    configureServer(server) {
      server.middlewares.use('/assets-private', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
        // Hull shapes made somewhere else, to try before they are the player's own (`SWG3JS_HULL_SHAPES=<file>`).
        const tried = rel === '/hull-shapes.json' ? process.env.SWG3JS_HULL_SHAPES : undefined;
        const file = tried || path.join(PRIVATE_DIR, rel);
        if ((!tried && !file.startsWith(PRIVATE_DIR)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain');
          res.end('not found');
          return;
        }
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : file.endsWith('.glb') ? 'model/gltf-binary' : 'application/octet-stream');
        sendBytes(req, res, file);
        void next;
      });
    },
    closeBundle() {
      // SWG3JS_NO_PRIVATE=1 is the release pack's build (tools/launcher/pack.mjs --build): a release is
      // never to carry converted content, even when it is packed on a machine that has some.
      if (process.env.SWG3JS_NO_PRIVATE === '1') return;
      if (fs.existsSync(PRIVATE_DIR)) fs.cpSync(PRIVATE_DIR, path.resolve(ROOT, 'dist/assets-private'), { recursive: true });
    },
  };
}

/**
 * Kept out of the dev server's file watcher (the GPU port's pass 1, wave 8, cut 1): the converted content and the owner's
 * imports. Both are read from the disk at every ask by their own handlers (`privateAssets`, `privateImports`), and nothing
 * reads a watch event of theirs (reloading is off, `hmr` below). Watched, they cost the dev server dearly on a drive that
 * records when each file was last read: Windows rewrites a file's last-read time when it is read after about an hour away,
 * every watching Vite takes that for a change and works through such files one at a time (about 0.14 s of CPU each), and
 * serving stalls while it does (600 such files came through a watching server at 1.2 MB/s and through one that does not
 * watch at 181 MB/s; a first arrival after an hour away took 44 s against 29). Matched as Vite's own ignores are (a folder's
 * `/**` takes the folder itself too). `SWG3JS_WATCH_ASSETS=1` watches them again, for one server.
 */
// The planets' store is never watched: nothing reads a watch event of it, and every write of a planet's file would be one.
const UNWATCHED = [...(process.env.SWG3JS_WATCH_ASSETS === '1' ? [] : ['**/assets-private/**', '**/imports-private/**']), '**/bakes-private/**'];

/**
 * His imported looks of the sky in development alone (the GPU port's pass 2, wave 5, maker L; the design's 2.10 seam): his looks
 * of imported pictures and the places that wear them, and those pictures and meshes, read in place from his file of choices and
 * his imported folder by the space body viewer's own paths (`SBV_SAVE`, `SBV_IMPORTED`, `SBV_LOOKS`, the process environment over
 * `.env`), at `/__dev/sky/` (`tools/dev/skyPrivate.mjs`). Served by the dev server alone: no build carries it or asks for it.
 */
function privateSky(): Plugin {
  return {
    name: 'private-sky',
    apply: 'serve',
    configureServer(server) {
      const env = { ...loadEnv('development', ROOT, ''), ...process.env } as Record<string, string | undefined>;
      server.middlewares.use(skyPrivateMiddleware(ROOT, env));
    },
  };
}

/**
 * The cloud lab's reference pictures in development alone (pass 3, the shape rebuild's wave 1, `src/lab/cloudLab.ts`): the
 * folder `CLOUD_LAB_PHOTOS` names (the process environment over `.env`), at `/__dev/lab-photos/` (`tools/dev/labPhotos.mjs`).
 * The owner's pictures stay on his machine: no build carries the folder or asks for it.
 */
function labPhotos(): Plugin {
  return {
    name: 'lab-photos',
    apply: 'serve',
    configureServer(server) {
      const env = { ...loadEnv('development', ROOT, ''), ...process.env } as Record<string, string | undefined>;
      server.middlewares.use(labPhotosMiddleware(env));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [privateAssets(), privateStory(), privateImports(), privateSky(), labPhotos(), placementFiles(), placementsEditor(), trackFiles(), tracksEditor(), planetBakes(), shippedPublicList()],
  build: { target: 'es2022', sourcemap: false },
  // Every package and three addon the game imports made at the server's start, so none is first met in play (the GPU port's
  // pass 2, wave 6, after the owner's Mac): with reloading off a dependency the optimiser meets in play is made again behind a
  // page that keeps the old one, two copies of three in one page and a black world (`tools/dev/prebundled.mjs`). After a pull,
  // restart `npm run dev` (the README).
  optimizeDeps: { include: PREBUNDLED },
  // PORT lets a launcher assign the port; without it Vite picks its own default, so `npm run dev`
  // behaves exactly as before.
  // `hmr: false` (the owner's call, 2026-11-01): an edit to the source no longer reloads the page and an edit to this file
  // or `.env` no longer restarts the server, so a game being played on the dev server is not pulled out from under him
  // while work goes on in the checkout. The watcher still runs, so the next reload by hand loads the code as it stands, and
  // the socket stays up, so the placements', tracks' and story's words (`server.ws.send`) still reach the page.
  // SWG3JS_DEV_RELOAD=1 puts Vite's own reloading and restarting back. The converted content and the imports are kept out
  // of the watcher (`UNWATCHED` above); SWG3JS_WATCH_ASSETS=1 watches them again.
  server: { host: true, port: Number(process.env.PORT) || undefined, hmr: process.env.SWG3JS_DEV_RELOAD === '1' ? undefined : false, watch: { ignored: UNWATCHED } },
});
