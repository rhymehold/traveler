// Shared helpers: a static server for docs/, a browser launcher, and a page factory that records errors.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.md': 'text/plain' };

export function serve(dir = join(ROOT, 'docs')) {
  return new Promise(res => {
    const srv = createServer(async (req, r) => {
      try {
        let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
        const body = await readFile(join(dir, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(body);
      } catch { r.writeHead(404); r.end(); }
    }).listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close() }));
  });
}

async function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = join(homedir(), '.cache/ms-playwright');
  for (const d of (await readdir(base).catch(() => [])).filter(d => d.startsWith('chromium-')).sort().reverse()) {
    const p = join(base, d, 'chrome-linux64/chrome'); if (existsSync(p)) return p;
  }
  throw new Error('No Chromium found: set CHROME=/path/to/chrome or run `npx playwright install chromium`');
}
export async function launch() {
  return chromium.launch({ executablePath: await findChrome(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
}
export async function page(browser, url, { width = 640, height = 360, init, onConsole } = {}) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) p.errors.push(m.text()); });
  if (onConsole) p.on('console', m => onConsole(m.text()));
  if (init) await p.addInitScript(init);
  await p.goto(url);
  return p;
}
export const ready = p => p.waitForFunction(() => window._ready && window._game, null, { timeout: 240000 });
