// The cloud lab's reference pictures in development alone (pass 3, the shape rebuild's wave 1): the owner's folder of pictures
// by question code, named by `CLOUD_LAB_PHOTOS` (the process environment over `.env`), served at `/__dev/lab-photos/` so the
// lab can stand his photo beside the cloud it draws. The folder holds `lab.json`, `{ questions: [{ code, title, pictures:
// [{ file, name, kind }] }] }`, and the small copies it names; both are made on his machine and never enter git. Served by the
// dev server alone: no build carries the folder or asks for it, and with the variable unset every ask answers
// `{ why }` (the index) or a 404 (a picture), so the lab says how to set it.
import fs from 'node:fs';
import path from 'node:path';
import { servedFile } from './servedFile.mjs';

/** The kinds of file the folder may answer, by extension: pictures and the index, nothing else. */
export const LAB_PHOTO_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

/** The mount the lab asks under. */
export const LAB_PHOTOS_MOUNT = '/__dev/lab-photos';

/**
 * The file a request names in the folder `dir`, or null: inside the folder (`servedFile`), of a kind the table above holds, and
 * there on the disk as a file. Pure but for the disk's one look.
 */
export function labPhotoFile(dir, url) {
  if (!dir) return null;
  const file = servedFile(dir, url);
  if (!file) return null;
  if (!LAB_PHOTO_TYPES[path.extname(file).toLowerCase()]) return null;
  try {
    return fs.statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

/** The middleware, mounted by `vite.config.ts` on the dev server; `env` the process environment over `.env`. */
export function labPhotosMiddleware(env) {
  const dir = typeof env.CLOUD_LAB_PHOTOS === 'string' && env.CLOUD_LAB_PHOTOS.trim() ? path.resolve(env.CLOUD_LAB_PHOTOS.trim()) : null;
  return (req, res, next) => {
    const url = String(req.url ?? '');
    if (!url.startsWith(LAB_PHOTOS_MOUNT + '/')) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const rel = url.slice(LAB_PHOTOS_MOUNT.length);
    res.setHeader('Cache-Control', 'no-store');
    if (!dir && rel.split('?')[0] === '/lab.json') {
      res.setHeader('Content-Type', LAB_PHOTO_TYPES['.json']);
      res.end(JSON.stringify({ why: "no folder of pictures: add a line CLOUD_LAB_PHOTOS=<the folder holding lab.json> to .env and restart npm run dev" }));
      return;
    }
    const file = labPhotoFile(dir, rel);
    if (!file) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('not found');
      return;
    }
    res.setHeader('Content-Type', LAB_PHOTO_TYPES[path.extname(file).toLowerCase()]);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    // A file that cannot be read after all (taken away or locked between the look and the read) ends this answer, never the
    // dev server: an unheard stream error would throw out of the server's process.
    const stream = fs.createReadStream(file);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
      res.end();
    });
    stream.pipe(res);
  };
}
