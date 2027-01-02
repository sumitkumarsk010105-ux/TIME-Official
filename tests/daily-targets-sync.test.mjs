import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dailyTargetsPromptedKey,
  dailyTargetsStorageKey,
  getTargetUserScope,
  hasCompletedTargetSetup,
  hasScopedDailyTargets,
  hasScopedTargetPrompt,
  loadDailyTargets,
  loadScopedDailyTargets,
  saveDailyTargets,
} from '../src/utils/dailyTargets.ts';

function makeLocalStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

const deviceTargets = {
  prod: { min: 300, max: 480 },
  fitness: { min: 45, max: 90 },
  sleep: { min: 420, max: 480 },
  waste: { min: 0, max: 30 },
};

const accountATargets = {
  prod: { min: 180, max: 360 },
  fitness: null,
  sleep: { min: 420, max: 480 },
  waste: { min: 0, max: 15 },
};

const accountBTargets = {
  prod: { min: 60, max: 120 },
  fitness: { min: 30, max: 60 },
  sleep: null,
  waste: { min: 0, max: 60 },
};

test('getTargetUserScope scopes cloud accounts by user.id even with identical usernames', () => {
  const acctA = { id: 'uuid-aaa', username: 'alex', isCloud: true, isGuest: false };
  const acctB = { id: 'uuid-bbb', username: 'alex', isCloud: true, isGuest: false };
  assert.equal(getTargetUserScope(acctA, false), 'cloud:uuid-aaa');
  assert.equal(getTargetUserScope(acctA, true), 'cloud:uuid-aaa');
  assert.equal(getTargetUserScope(acctB, false), 'cloud:uuid-bbb');
  assert.notEqual(getTargetUserScope(acctA, false), getTargetUserScope(acctB, false));
  assert.equal(getTargetUserScope({ id: 'guest-user', username: 'Guest', isGuest: true }, false), 'device');
  assert.equal(getTargetUserScope({ id: 'guest-user', username: 'Guest', isGuest: true }, true), 'guest');
  assert.equal(getTargetUserScope({ id: 'local-1', username: 'Alex', isGuest: false, isCloud: false }, true), 'user:alex');
  assert.equal(getTargetUserScope({ id: 'local-1', username: 'Alex', isGuest: false, isCloud: false }, false), 'device');
});

test('cloud account reads time_daily_targets__device as read-only fallback without deleting or migrating it', () => {
  globalThis.localStorage = makeLocalStorage();
  const deviceKey = dailyTargetsStorageKey('device');
  const deviceRaw = JSON.stringify(deviceTargets);
  localStorage.setItem(deviceKey, deviceRaw);
  localStorage.setItem(dailyTargetsPromptedKey('device'), '1');

  const scopeA = getTargetUserScope({ id: 'uuid-aaa', username: 'alex', isCloud: true }, false);
  const cloudKeyA = dailyTargetsStorageKey(scopeA);

  // Display/read falls back to __device
  assert.deepEqual(loadDailyTargets(scopeA), deviceTargets);
  assert.equal(hasCompletedTargetSetup(scopeA), true);

  // Strictly read-only: __device untouched, cloud key NOT created, scoped helper returns undefined
  assert.equal(localStorage.getItem(deviceKey), deviceRaw);
  assert.equal(localStorage.getItem(cloudKeyA), null);
  assert.equal(localStorage.getItem(dailyTargetsPromptedKey(scopeA)), null);
  assert.equal(hasScopedDailyTargets(scopeA), false);
  assert.equal(hasScopedTargetPrompt(scopeA), false);
  assert.equal(loadScopedDailyTargets(scopeA), undefined);
});

test('saving targets for Account A isolates Account A, preserves __device, and never leaks to Account B', () => {
  globalThis.localStorage = makeLocalStorage();
  const deviceKey = dailyTargetsStorageKey('device');
  const deviceRaw = JSON.stringify(deviceTargets);
  localStorage.setItem(deviceKey, deviceRaw);

  const scopeA = getTargetUserScope({ id: 'uuid-aaa', username: 'alex', isCloud: true }, false);
  const scopeB = getTargetUserScope({ id: 'uuid-bbb', username: 'alex', isCloud: true }, false);

  saveDailyTargets(accountATargets, scopeA);

  // Account A sees its own scoped targets and uploads them
  assert.deepEqual(loadDailyTargets(scopeA), accountATargets);
  assert.deepEqual(loadScopedDailyTargets(scopeA), accountATargets);
  assert.equal(hasScopedDailyTargets(scopeA), true);

  // __device is completely untouched
  assert.equal(localStorage.getItem(deviceKey), deviceRaw);

  // Account B (no scoped key yet) falls back ONLY to __device, NEVER to Account A
  assert.deepEqual(loadDailyTargets(scopeB), deviceTargets);
  assert.equal(loadScopedDailyTargets(scopeB), undefined);

  // Saving Account B isolates both accounts and still leaves __device intact
  saveDailyTargets(accountBTargets, scopeB);
  assert.deepEqual(loadDailyTargets(scopeA), accountATargets);
  assert.deepEqual(loadDailyTargets(scopeB), accountBTargets);
  assert.equal(localStorage.getItem(deviceKey), deviceRaw);
});
