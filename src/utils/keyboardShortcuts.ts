export type ShortcutAction =
  | 'mode-habits'
  | 'mode-diary'
  | 'mode-focus'
  | 'mode-analytics'
  | 'prev'
  | 'next'
  | 'today'
  | 'log-activity'
  | 'new-todo'
  | 'toggle-theme'
  | 'toggle-time-format'
  | 'add-habit'
  | 'finish-focus'
  | 'shortcut-help';

export const SHORTCUT_EVENTS = {
  themeChanged: 'time-theme-changed',
  logActivity: 'time-shortcut-log-activity',
  focusTodo: 'time-shortcut-focus-todo',
  finishFocus: 'time-shortcut-finish-focus',
} as const;

let pendingTodoFocus = false;

export function requestTodoInputFocus(): void {
  pendingTodoFocus = true;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SHORTCUT_EVENTS.focusTodo));
  }
}

export function consumePendingTodoFocus(): boolean {
  if (!pendingTodoFocus) return false;
  pendingTodoFocus = false;
  return true;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce === '' || ce === 'true') return true;
  }
  if (typeof el.closest === 'function') {
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return true;
    }
  }
  return false;
}

export function hasOpenDomDialog(): boolean {
  if (typeof document === 'undefined') return false;
  return document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]') !== null;
}

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target: EventTarget | null;
}

/**
 * Resolves a laptop/web keyboard shortcut while strictly ignoring:
 * - already-handled events, IME composition, key repeats
 * - typing inside inputs, textareas, selects, or contentEditable elements
 * - events while locked or while any modal/popover/dialog is open
 * - unexpected modifier combinations
 */
export function resolveGlobalShortcut(
  e: ShortcutKeyEventLike,
  state: { isLocked: boolean; hasOpenModal: boolean }
): ShortcutAction | null {
  if (e.defaultPrevented || e.isComposing || e.repeat) return null;
  if (state.isLocked || state.hasOpenModal) return null;
  if (isEditableElement(e.target)) return null;

  const hasPrimaryMod = e.ctrlKey || e.metaKey;
  const keyLower = e.key.toLowerCase();

  // Explicitly defined Ctrl/Cmd combinations (without Shift or Alt)
  if (hasPrimaryMod) {
    if (e.shiftKey || e.altKey) return null;
    if (keyLower === 'h') return 'add-habit';
    if (e.key === 'Enter') return 'finish-focus';
    return null;
  }

  // Cheat sheet shortcut (`?` typically requires Shift on standard layouts).
  if (e.key === '?' && !e.altKey) {
    return 'shortcut-help';
  }

  // Single-key shortcuts: ignore when Alt or Shift is held
  if (e.altKey || e.shiftKey) return null;

  switch (keyLower) {
    case '1':
      return 'mode-habits';
    case '2':
      return 'mode-diary';
    case '3':
      return 'mode-focus';
    case '4':
      return 'mode-analytics';
    case '[':
      return 'prev';
    case ']':
      return 'next';
    case 't':
      return 'today';
    case 'l':
      return 'log-activity';
    case 'n':
      return 'new-todo';
    case 'd':
      return 'toggle-theme';
    case 'f':
      return 'toggle-time-format';
    default:
      return null;
  }
}
