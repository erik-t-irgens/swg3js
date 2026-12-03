#!/usr/bin/env node
// The Death Star importer's command line:
//
//   npm run deathstar -- import "<the bought folder>" [--out public/models/death-star-2] [--textures=<folder of the maps>]
//                                                    [--outside=2048] [--inside=1024] [--quiet]
//
// Reads the bought folder (never writes there) and writes the game-ready model the game ships. See README.md.
import { fileURLToPath } from 'node:url';
import { defaultOut, importDeathStar, reportLines } from './importer.mjs';

const args = process.argv.slice(2);
const command = args.shift();
const flags = new Map();
const rest = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) {
    const eq = a.indexOf('=');
    if (eq > 0) flags.set(a.slice(2, eq), a.slice(eq + 1));
    else if ((a === '--out' || a === '--textures') && i + 1 < args.length) flags.set(a.slice(2), args[++i]);
    else flags.set(a.slice(2), 'true');
  } else rest.push(a);
}

if (command !== 'import' || rest.length !== 1) {
  console.log('usage: npm run deathstar -- import "<the bought folder>" [--out public/models/death-star-2] [--textures=<folder>] [--outside=2048] [--inside=1024] [--quiet]');
  process.exit(command ? 1 : 0);
}

const out = flags.get('out') ?? defaultOut(fileURLToPath(import.meta.url));
const sizes = {};
for (const k of ['outside', 'inside']) if (flags.has(k)) sizes[k] = Number(flags.get(k));
try {
  const r = importDeathStar(rest[0], out, { sizes, textures: flags.get('textures'), log: flags.has('quiet') ? () => {} : (line) => console.log(line) });
  for (const line of reportLines(r, out)) console.log(line);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
