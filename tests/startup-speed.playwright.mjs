// Verifies web-only startup speedups on a 390x840 mobile viewport against dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

test('Mobile cached launch skips slow server TTFB, renders seed quote immediately, and lazy-loads full quotes', async (t) => {
  let navDelayMs = 0;
  let navHits = 0;
  let quotesChunkHits = 0;
  const distRoot = path.resolve(process.env.TIME_CHECK_DIR || 'dist');

  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    const file = u.pathname === '/' ? '/index.html' : u.pathname;
    if (req.method === 'HEAD') {
      res.writeHead(200, { Date: new Date().toUTCString(), Age: '0', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    if (file.includes('time_quotes_only')) quotesChunkHits++;
    const target = path.resolve(distRoot, '.' + file);
    if (!target.startsWith(distRoot + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const ext = path.extname(file);
    const type = {
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.html': 'text/html',
      '.json': 'application/json',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.woff2': 'font/woff2',
    }[ext];
    if (type) res.setHeader('Content-Type', type);
    const send = () => fs.createReadStream(target).pipe(res);
    if (file === '/index.html' && navDelayMs > 0) {
      navHits++;
      setTimeout(send, navDelayMs);
    } else {
      send();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = 'http://127.0.0.1:' + server.address().port;

  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. Cold load: installs SW v8 and displays a quote immediately without blocking.
  await page.goto(origin);
  await page.locator('header').waitFor();
  const initialQuote = await page.locator('.quote-paper').first().innerText();
  assert.ok(initialQuote.trim().length > 5, 'Seed quote should render on first paint');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 });
  // Allow idle callback to fetch the lazy quotes chunk.
  await page.waitForTimeout(2500);
  assert.ok(quotesChunkHits >= 1, 'Full quotes chunk should lazy-load after first paint');

  // 2. Warm reload under a simulated 1,800ms Vercel TTFB stall.
  navDelayMs = 1800;
  navHits = 0;
  const start = Date.now();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('header').waitFor({ timeout: 2500 });
  const elapsedMs = Date.now() - start;
  assert.equal(navHits, 0, 'Cached SW v8 shell must serve immediately without hitting slow navigation network');
  assert.ok(elapsedMs < 1200, `Expected instant cached open (<1200ms), got ${elapsedMs}ms`);
  console.log(`Warm cached open under 1800ms TTFB: ${elapsedMs}ms (network nav hits: ${navHits})`);

  // 3. Verify no forced controllerchange reload listener remains in index.html.
  const indexHtml = fs.readFileSync(path.join(distRoot, 'index.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /controllerchange/);

  assert.deepEqual(errors, []);
});
