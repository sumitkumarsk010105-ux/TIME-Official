import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveGlobalShortcut, isEditableElement } from '../src/utils/keyboardShortcuts.ts';

const baseEvent = (overrides = {}) => ({
  key: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  repeat: false,
  defaultPrevented: false,
  target: { tagName: 'BODY', isContentEditable: false },
  ...overrides,
});

const unlocked = { isLocked: false, hasOpenModal: false };

test('resolves all defined single-key and Ctrl/Cmd shortcuts', () => {
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '1' }), unlocked), 'mode-habits');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '2' }), unlocked), 'mode-diary');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '3' }), unlocked), 'mode-focus');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '4' }), unlocked), 'mode-analytics');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '[' }), unlocked), 'prev');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: ']' }), unlocked), 'next');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 't' }), unlocked), 'today');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'T' }), unlocked), 'today');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'l' }), unlocked), 'log-activity');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'n' }), unlocked), 'new-todo');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd' }), unlocked), 'toggle-theme');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'f' }), unlocked), 'toggle-time-format');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?' }), unlocked), 'shortcut-help');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?', shiftKey: true }), unlocked), 'shortcut-help');

  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'h', ctrlKey: true }), unlocked), 'add-habit');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'H', metaKey: true }), unlocked), 'add-habit');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter', ctrlKey: true }), unlocked), 'finish-focus');
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter', metaKey: true }), unlocked), 'finish-focus');
});

test('ignores shortcuts inside editable elements, modals, lock screen, IME, repeats, and disallowed modifiers', () => {
  const editables = [
    { tagName: 'INPUT' },
    { tagName: 'textarea' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'SPAN', getAttribute: (n) => (n === 'contenteditable' ? '' : null) },
    { tagName: 'SPAN', closest: () => ({}) },
  ];
  for (const target of editables) {
    assert.equal(isEditableElement(target), true);
    assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', target }), unlocked), null);
    assert.equal(resolveGlobalShortcut(baseEvent({ key: 'h', ctrlKey: true, target }), unlocked), null);
    assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter', ctrlKey: true, target }), unlocked), null);
  }

  // Modal open & Lock screen active block everything
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '2' }), { isLocked: false, hasOpenModal: true }), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'h', ctrlKey: true }), { isLocked: false, hasOpenModal: true }), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter', ctrlKey: true }), { isLocked: false, hasOpenModal: true }), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd' }), { isLocked: true, hasOpenModal: false }), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'h', ctrlKey: true }), { isLocked: true, hasOpenModal: false }), null);

  // IME composition, repeat, defaultPrevented
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', isComposing: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', repeat: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'f', defaultPrevented: true }), unlocked), null);

  // Disallowed modifiers
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', shiftKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', altKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'd', ctrlKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'n', metaKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'h', ctrlKey: true, shiftKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter', ctrlKey: true, altKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?', ctrlKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?', altKey: true }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?', shiftKey: true }), { isLocked: false, hasOpenModal: true }), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: '?', shiftKey: true }), { isLocked: true, hasOpenModal: false }), null);

  // Native Space and bare Enter must never be hijacked
  assert.equal(resolveGlobalShortcut(baseEvent({ key: ' ' }), unlocked), null);
  assert.equal(resolveGlobalShortcut(baseEvent({ key: 'Enter' }), unlocked), null);
});
