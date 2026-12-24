// SOLSTICE MERIDIAN — local play server.
//
// The game is static files under game/ with no build step and no network
// requests of its own, so playing it locally only needs something to hand
// those files to a desktop browser:
//
//   node serve.ts              # http://localhost:8080
//   node serve.ts --port 9000  # any free port
//   node serve.ts --shot 2     # prints the screenshot-staging URL to open
//
// Node 22 standard library only. It serves game/ and nothing else: paths
// that climb out of game/ are refused, directories resolve to their
// index.html, and every response is no-store so a rebuilt module is never
// masked by a stale browser cache while play-testing. This is a
// development convenience bound to loopback, not an internet web server.

import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const DEFAULT_PORT = 8080;

// Content types for everything a static browser game plausibly ships.
// Unknown extensions fall back to a binary stream rather than failing,
// so adding an asset type never requires touching this server first.
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function parsePort(argv: string[]): number {
  const index = argv.indexOf('--port');
  if (index === -1) return DEFAULT_PORT;
  const requested = Number(argv[index + 1]);
  const valid = Number.isInteger(requested) && requested > 0 && requested < 65536;
  return valid ? requested : DEFAULT_PORT;
}

function parseShot(argv: string[]): number {
  const index = argv.indexOf('--shot');
  if (index === -1) return 0;
  const requested = Number(argv[index + 1]);
  return Number.isInteger(requested) && requested >= 1 && requested <= 4
    ? requested
    : 0;
}

/** Resolve a request path to a file inside game/, or null when it escapes. */
function resolveInsideGame(pathname: string): string | null {
  const withIndex = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const candidate = resolve(join(GAME_ROOT, normalize(withIndex)));
  if (candidate !== GAME_ROOT && !candidate.startsWith(GAME_ROOT + sep)) {
    return null;
  }
  return candidate;
}

function sendText(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(text);
}

function handleRequest(request: IncomingMessage, response: ServerResponse): void {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    sendText(response, 400, 'bad request');
    return;
  }

  const file = resolveInsideGame(pathname);
  if (file === null) {
    sendText(response, 403, 'forbidden: outside game/');
    return;
  }

  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a regular file');
    size = stats.size;
  } catch {
    sendText(response, 404, `not found: ${pathname}`);
    return;
  }

  response.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(file).pipe(response);
}

const port = parsePort(process.argv.slice(2));
const shot = parseShot(process.argv.slice(2));

createServer(handleRequest).listen(port, '127.0.0.1', () => {
  console.log(`SOLSTICE MERIDIAN: game/ is on http://localhost:${port}`);
  console.log('Controls: WASD move · drag mouse to orbit · 1/2/3 walk/glide/rover');
  console.log('          E interact · M topographic map · J expedition journal');
  if (shot > 0) {
    console.log(`Screenshot staging ${shot}: http://localhost:${port}/?shot=${shot}`);
  }
});
