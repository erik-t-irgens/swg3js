// The archives name their folders with a backslash (`texture\pt_sand_cloud.dds`). Node's own `basename` splits on
// it only on Windows: on his Mac (6 December) the converter kept the folder in a particle picture's name and wrote
// `particles/texture\pt_sand_cloud.png`, which the browser asks for as `particles/texture/pt_sand_cloud.png` and
// never finds, so the puffs, sparks and rain sheets drew nothing while `status` said every pack was in place. On
// Windows node's own rules are the Windows rules, so a test that only calls the converter here passes either way:
// what holds the fix is that no converter module takes node's own basename, read from the modules' text.
//   node tools/swg/tests/archivePaths.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { particleTexture } from '../particle.mjs';

const SWG = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
const ok = (cond, msg) => {
  if (cond) { passed++; console.log(`ok   ${msg}`); } else { failed++; console.log(`FAIL ${msg}`); }
};

// The trap itself, as node has it on every machine.
ok(posix.basename('texture\\pt_sand_cloud.dds') === 'texture\\pt_sand_cloud.dds', "node's posix basename keeps a backslashed folder (the Mac's own rules)");
ok(win32.basename('texture\\pt_sand_cloud.dds') === 'pt_sand_cloud.dds' && win32.basename('/Users/me/swg/patch_00.tre') === 'patch_00.tre', 'the Windows rules split on both slashes, a Mac path included');

// The converter's own particle pictures, with a backslashed name as the archives give it.
{
  const written = [];
  const entry = particleTexture({ shader: 'shader/pt_sand_cloud.sht' }, 'out/tatooine', {
    textureFor: () => ({ path: 'texture\\pt_sand_cloud.dds', png: Buffer.from([1]) }),
    passFor: () => null,
    textures: new Map(),
    write: (file) => written.push(file),
  });
  ok(entry?.file === 'particles/pt_sand_cloud.png' && written[0] === 'out/tatooine/particles/pt_sand_cloud.png',
    `a particle picture named texture\\pt_sand_cloud.dds is written and named particles/pt_sand_cloud.png (${entry?.file}, ${written[0]})`);
}

// No converter module takes node's own basename. tools/swg/imports.mjs is the owner's and reads only files on disk;
// the bench and the tests read only files on disk too.
{
  const offenders = [];
  let read = 0;
  for (const name of readdirSync(SWG)) {
    if (!name.endsWith('.mjs') || name === 'imports.mjs') continue;
    const text = readFileSync(join(SWG, name), 'utf8');
    read++;
    for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(?:node:)?path'/g)) {
      if (/\bbasename\b/.test(m[1])) offenders.push(`${name}: imports basename from node:path`);
    }
    if (/\bpath\.basename\(/.test(text)) offenders.push(`${name}: calls path.basename`);
  }
  ok(read > 40 && offenders.length === 0, `no converter module takes node's own basename (${read} read${offenders.length ? `; ${offenders.join('; ')}` : ''})`);
}

console.log(`\narchivePaths: ${passed} checks passed${failed ? `, ${failed} FAILED` : ''}`);
if (failed) process.exit(1);
