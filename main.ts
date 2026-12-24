// SOLSTICE MERIDIAN — competition hand-in program.
//
// The game itself is a static Three.js open world under game/ (the land of
// Kaldur: five biomes, five heliostats, Meridian Vale). This program is the
// only thing the grader runs: it copies game/ and screenshots/ from this
// repository into the output directory and writes dossier.json there with
// the vendored make.fun library, so the dossier the judge reads is built
// from exactly the files that were submitted. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output, which is how the entry is
// checked locally before submission:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is deterministic: same repository in, same bytes out, twice.

import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer's gate for this competition: at most four
// screenshots of 256 KiB each, a game tree of at most 993 entries and
// 48 MiB, no path under game/ longer than 1000 bytes, and a dossier text
// budget of 160 KiB. Checking them here turns a silent invalid entry into
// a readable local failure with the offending path named.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const problems: string[] = [];

function note(condition: boolean, message: string): void {
  if (!condition) problems.push(message);
}

/** Walk a directory tree, returning every entry's repo-relative path. */
function walkTree(root: string): { path: string; bytes: number; isFile: boolean }[] {
  const entries: { path: string; bytes: number; isFile: boolean }[] = [];
  const pending: string[] = [''];
  while (pending.length > 0) {
    const rel = pending.pop() as string;
    const abs = rel === '' ? root : join(root, rel);
    let names: string[];
    try {
      names = readdirSync(abs).sort();
    } catch {
      problems.push(`${root} cannot be read`);
      return entries;
    }
    for (const name of names) {
      const childRel = rel === '' ? name : `${rel}/${name}`;
      const stat = lstatSync(join(root, childRel));
      if (stat.isDirectory()) {
        entries.push({ path: childRel, bytes: 0, isFile: false });
        pending.push(childRel);
      } else if (stat.isFile()) {
        entries.push({ path: childRel, bytes: stat.size, isFile: true });
      } else {
        problems.push(`game/${childRel} is a link or special file; game/ holds plain files only`);
      }
    }
  }
  return entries;
}

function checkGameTree(): void {
  const gameDir = join(repoRoot, 'game');
  note(existsSync(join(gameDir, 'index.html')),
    'game/index.html is missing; it is the page a browser opens');
  if (!existsSync(gameDir)) {
    problems.push('game/ is missing; it holds the static open-world game');
    return;
  }
  const entries = walkTree(gameDir);
  note(entries.length <= (CAPS.game_max_files ?? 993),
    `game/ has ${entries.length} files and directories (max ${CAPS.game_max_files})`);
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  note(totalBytes <= (CAPS.game_max_bytes ?? 50331648),
    `game/ files come to ${totalBytes} bytes (max ${CAPS.game_max_bytes})`);
  for (const entry of entries) {
    note(Buffer.byteLength(entry.path) <= (CAPS.game_path_max_bytes ?? 1000),
      `game/${entry.path} has a path over ${CAPS.game_path_max_bytes} bytes`);
  }
  const index = entries.find((entry) => entry.path === 'index.html');
  if (index) {
    note(index.bytes <= 1048576,
      `game/index.html is ${index.bytes} bytes (max 1048576)`);
  }
}

function checkScreenshots(): string[] {
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing; it holds 3 or 4 screenshots of the game');
    return [];
  }
  const names = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  note(names.length >= 3 && names.length <= 4,
    `screenshots/ holds ${names.length} images (the gate wants 3 or 4)`);
  for (const name of names) {
    const path = join(shotsDir, name);
    const stat = lstatSync(path);
    note(stat.isFile(), `screenshots/${name} is not a regular file`);
    note(/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name),
      `screenshots/${name}: names are letters, digits and . _ -, 1 to 128 characters`);
    note(stat.size <= 262144,
      `screenshots/${name} is ${stat.size} bytes (max 262144)`);
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    note(isPng || isJpeg, `screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return names;
}

function copyEntry(screenshotNames: string[]): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  for (const name of screenshotNames) {
    cpSync(join(repoRoot, 'screenshots', name), join(outputDir, 'screenshots', name));
  }
}

function main(): void {
  checkGameTree();
  const screenshotNames = checkScreenshots();
  if (problems.length > 0) {
    console.error('SOLSTICE MERIDIAN hand-in refused:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }
  copyEntry(screenshotNames);
  try {
    const dossier = buildDossier(outputDir, CAPS);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`SOLSTICE MERIDIAN hand-in refused: buildDossier: ${message}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `SOLSTICE MERIDIAN handed in: game/ plus ${screenshotNames.length} screenshots ` +
    `(${screenshotNames.join(', ')}) and dossier.json written to ${outputDir}`,
  );
}

main();
