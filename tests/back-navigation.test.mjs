// Unit test for backNavigation busy-state guard, LIFO ordering, lock screen, and clean history depth.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function installMockWindow() {
  const listeners = new Map();
  const stack = [{ state: null }];
  let index = 0;

  const win = {
    history: {
      get state() {
        return stack[index].state;
      },
      pushState(state) {
        stack.splice(index + 1);
        stack.push({ state });
        index = stack.length - 1;
      },
      back() {
        if (index <= 0) return;
        index--;
        const handlers = listeners.get('popstate') || [];
        for (const fn of [...handlers]) fn({ state: stack[index].state });
      },
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i !== -1) list.splice(i, 1);
    },
    _depth: () => index,
    _stack: stack,
  };

  globalThis.window = win;
  return win;
}

const sharedWin = installMockWindow();

test('backNavigation preserves modal history entry while busy (canClose returns false), then closes cleanly once idle', async () => {
  const win = sharedWin;
  const mod = await import('../src/utils/backNavigation.ts');

  mod.resetBackNavDepth();
  let navBackCalls = 0;
  mod.setBackNavigationHandler(() => { navBackCalls++; });

  // Push a navigation screen before opening modal.
  mod.pushBackNavEntry();
  assert.equal(win._depth(), 1);
  assert.equal(mod.getBackNavDepthForTests(), 1);

  let busy = true;
  let closed = false;
  const dispose = mod.pushBackLayer(
    () => { closed = true; },
    () => !busy
  );
  assert.equal(win._depth(), 2);
  assert.equal(mod.getBackStackDepthForTests(), 1);

  // Press Back twice while busy: modal stays open, history token restored, nav untouched.
  win.history.back();
  assert.equal(closed, false, 'busy modal must not close on Back');
  assert.equal(navBackCalls, 0, 'busy modal must not navigate behind modal');
  assert.equal(mod.getBackStackDepthForTests(), 1, 'busy modal must remain on overlay stack');
  assert.equal(win._depth(), 2, 'busy modal must restore its history entry');

  win.history.back();
  assert.equal(closed, false);
  assert.equal(navBackCalls, 0);
  assert.equal(mod.getBackStackDepthForTests(), 1);
  assert.equal(win._depth(), 2);

  // Operation finishes -> Back closes the modal without navigating behind it.
  busy = false;
  win.history.back();
  assert.equal(closed, true, 'idle modal must close on Back');
  assert.equal(navBackCalls, 0, 'closing modal must not also navigate');
  assert.equal(mod.getBackStackDepthForTests(), 0);
  assert.equal(win._depth(), 1);

  // Calling dispose after popstate-close is a safe no-op.
  dispose();
  assert.equal(win._depth(), 1);

  // Next Back navigates back to root cleanly.
  win.history.back();
  assert.equal(navBackCalls, 1);
  assert.equal(mod.getBackNavDepthForTests(), 0);
  assert.equal(win._depth(), 0);
});

test('backNavigation never dismisses overlays or navigates while security lock is active', async () => {
  const win = sharedWin;
  const mod = await import('../src/utils/backNavigation.ts');

  let closed = false;
  let navigated = false;
  mod.resetBackNavDepth();
  mod.setBackNavigationHandler(() => { navigated = true; });
  mod.pushBackNavEntry();
  const dispose = mod.pushBackLayer(() => { closed = true; });

  mod.setBackNavigationLocked(true);
  win.history.back();
  assert.equal(closed, false);
  assert.equal(navigated, false);
  mod.setBackNavigationLocked(false);

  dispose();
  mod.resetBackNavDepth();
  mod.setBackNavigationHandler(null);
});
