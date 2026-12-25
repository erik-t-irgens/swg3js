// One thread of the pictures' step (`packpictures.mjs`): a PNG in, its KTX2 file out. A colour picture is first looked for among
// the client's own files: this thread works out its mark and asks for the files of that mark one at a time, since the archives are
// the main thread's to read.
import { parentPort } from 'node:worker_threads';
import { clientBlocks, clientPicture, markOf, samePoints } from './clientPictures.mjs';
import { fitsBlocks, opaque, packPicture, pictureName } from './packedPicture.mjs';
import { decodePng } from './png.mjs';

/**
 * The client's own blocks of a picture, or null: `ask` answers its files of one mark by number, and null past the last. A DXT1 of a
 * picture with clear points is passed over for the next (`packedPicture.mjs` says why), which may be a DXT5 of the same points.
 */
export async function clientOf(d, ask) {
  const mark = markOf(d.rgba, d.width, d.height);
  const clear = !opaque(d.rgba);
  for (let nth = 0; ; nth++) {
    const file = await ask(mark, nth);
    if (!file) return null;
    const p = clientPicture(file);
    if (!p || (clear && p.kind === 'bc1') || !samePoints(file, p, d.rgba, d.width, d.height)) continue;
    return { kind: p.kind, blocks: clientBlocks(file, p) };
  }
}

/** One picture made: what `packPicture` answers and its name, or `{ left }`, why it stays as it is for good. Throws where it only failed now. */
export async function makePicture(png, use, ask) {
  const d = decodePng(png);
  if (!d) return { left: 'not a PNG the converter reads' };
  if (!fitsBlocks(d.width, d.height)) return { left: `${d.width} x ${d.height}, which the card's blocks do not take` };
  const client = use === 'colour' ? await clientOf(d, ask) : null;
  const r = packPicture({ rgba: d.rgba, width: d.width, height: d.height, use, client });
  return { bytes: r.bytes, name: pictureName(r.bytes), kind: r.kind, passed: r.passed, inward: r.inward, points: d.width * d.height, card: r.levels.reduce((a, l) => a + l.length, 0) };
}

if (parentPort) {
  let answer = null;
  const ask = (mark, nth) =>
    new Promise((resolve, reject) => {
      answer = (m) => (m.unread ? reject(new Error(m.unread)) : resolve(m.file && Buffer.from(m.file.buffer, m.file.byteOffset, m.file.byteLength)));
      parentPort.postMessage({ mark, nth });
    });
  parentPort.on('message', async (m) => {
    if ('file' in m) {
      answer(m);
      return;
    }
    let done;
    try {
      done = await makePicture(Buffer.from(m.png.buffer, m.png.byteOffset, m.png.byteLength), m.use, ask);
    } catch (err) {
      done = { failed: err.message };
    }
    parentPort.postMessage({ done });
  });
}
