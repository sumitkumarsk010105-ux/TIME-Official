import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import jitiModule from 'jiti';
import clock from '../api/clock.js';

const jiti = (jitiModule.createJiti ?? jitiModule)(import.meta.url);
const { applyAutomaticWallpaper, applyLockScreenWallpaper } = await jiti.import('../src/utils/lockScreenWallpaperBridge.ts');
const { buildCurrentYearHeatmap } = await jiti.import('../src/utils/yearHeatmapWallpaper.ts');
const { clearDayActivityCache, saveDayActivities } = await jiti.import('../src/utils/timelogStorage.ts');
const { buildDesktopWallpaperFingerprint } = await jiti.import('../src/utils/windowsDesktopWallpaper.ts');

test('existing clock HEAD requests bypass static HTML without redirects or stale Age', async t => {
  const { routes } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  const rule = routes.find(r => r.dest === '/api/clock');
  assert.deepEqual(rule.methods, ['HEAD']);
  assert.deepEqual(rule.has, [{ type: 'query', key: 'clock' }]);
  assert.match('/', new RegExp(rule.src));
  assert.doesNotMatch('/assets/index.js', new RegExp(rule.src));
  const server = createServer(clock).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/?clock=123456';
  const response = await fetch(url, { method: 'HEAD', redirect: 'error' });
  assert.equal(response.status, 200);
  assert.equal(Number(response.headers.get('age') || 0), 0);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(response.headers.get('vercel-cdn-cache-control'), 'no-store');
  assert.ok(Math.abs(Date.now() - Date.parse(response.headers.get('date'))) < 5000);
  assert.equal((await fetch(url)).status, 405);
});

test('Android background, focus, manual and guarded automatic paths stay separate', t => {
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const calls = [];
  const png = 'data:image/png;base64,YQ==';
  const native = {
    isSupported: () => true,
    setLockScreenWallpaper: data => { calls.push(data); return '{"ok":true}'; },
  };
  globalThis.window = { TimeWallpaper: native };
  globalThis.document = { visibilityState: 'hidden', hasFocus: () => true };
  assert.equal(applyAutomaticWallpaper(png), false);
  document.visibilityState = 'visible';
  document.hasFocus = () => false;
  assert.equal(applyAutomaticWallpaper(png), false);
  assert.deepEqual(calls, []);
  document.hasFocus = () => true;
  assert.equal(applyAutomaticWallpaper(png), true);
  native.setAutomaticLockScreenWallpaper = data => { calls.push('deferred:' + data); return false; };
  assert.equal(applyAutomaticWallpaper(png), false);
  assert.equal(applyLockScreenWallpaper(png).success, true);
  assert.deepEqual(calls, ['YQ==', 'deferred:YQ==', 'YQ==']);
});

test('Windows receives diary edits and cache changes without an Android bridge', t => {
  t.after(() => { delete globalThis.window; delete globalThis.localStorage; });
  globalThis.localStorage = { setItem() {} };
  globalThis.window = Object.assign(new EventTarget(), { timeDesktop: { wallpaper: {} } });
  window.indexedDB = {
    open() {
      const tx = { objectStore: () => ({ put: () => queueMicrotask(() => tx.oncomplete()) }) };
      const request = { result: { transaction: () => tx } };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  let events = 0;
  window.addEventListener('time-wallpaper-data', () => ++events);
  saveDayActivities('2027-01-01', []);
  clearDayActivityCache();
  assert.equal(events, 2);
  delete window.timeDesktop;
  clearDayActivityCache();
  assert.equal(events, 2);
});

test('Windows fingerprint advances on midnight even without a new activity', t => {
  t.after(() => { delete globalThis.localStorage; });
  globalThis.localStorage = { getItem: () => null };
  const config = { sizePct: 65, alignment: 'center', marginX: 48, marginY: 48 };
  const display = { width: 1366, height: 768, scaleFactor: 1 };
  const fingerprint = day => buildDesktopWallpaperFingerprint(
    buildCurrentYearHeatmap(undefined, undefined, day), config, display);
  assert.notEqual(fingerprint('2027-01-01'), fingerprint('2027-01-02'));
  assert.equal(fingerprint('2027-01-02'), 'win-v1:black-v2:2027:2027-01-02:0:0:33:65:center:48:48:1366x768@1');
});
