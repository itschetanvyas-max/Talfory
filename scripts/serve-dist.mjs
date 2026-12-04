/**
 * Serves the production build (dist/) with the same security headers and SPA
 * rewrites as vercel.json, so the Content-Security-Policy can be tested locally.
 *   npm run build && node scripts/serve-dist.mjs [port]
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const cfg = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const global = cfg.headers.find((h) => h.source === '/(.*)').headers;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const port = Number(process.argv[2] ?? 4173);

export const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, path);
  let body;
  try { body = await readFile(file); } catch {
    if (path.startsWith('/assets/')) { res.writeHead(404); return res.end(); }
    file = join(root, 'index.html');
    body = await readFile(file);
  }
  for (const h of global) res.setHeader(h.key, h.value);
  res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  res.end(body);
}).listen(port, () => console.log(`Serving dist on http://localhost:${port}`));
