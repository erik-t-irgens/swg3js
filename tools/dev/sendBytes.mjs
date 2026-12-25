// A file's bytes as the dev server's folders answer with them (`vite.config.ts`): the whole of it, or the one run of it asked for by a
// `Range` header, read by the launcher's own rule (`tools/launcher/serve.mjs`), so both servers answer alike. The land's shadow reads
// each tower's lowest shape out of a few such runs (`src/world/landShadow/`), where the whole files are a hundred times as much.
import fs from 'node:fs';
import { parseRange } from '../launcher/serve.mjs';

/** The bytes of `file` (which stands) sent into `res`, whose other headers its caller has written. */
export function sendBytes(req, res, file) {
  const size = fs.statSync(file).size;
  const range = parseRange(req.headers?.range, size);
  if (range === 'unsatisfiable') {
    res.statusCode = 416;
    res.setHeader('Content-Range', `bytes */${size}`);
    res.end();
    return;
  }
  if (!range) {
    fs.createReadStream(file).pipe(res);
    return;
  }
  res.statusCode = 206;
  res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  res.setHeader('Content-Length', String(range.end - range.start + 1));
  fs.createReadStream(file, range).pipe(res);
}
