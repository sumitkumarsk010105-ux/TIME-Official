import { useEffect, useRef } from 'react';

interface BackOverlayEntry {
  id: string;
  close: () => void;
  canClose?: () => boolean;
  removed: boolean;
}

const OVERLAY_STATE_KEY = '__timeBackLayer';
const NAV_STATE_KEY = '__timeBackNav';
const MAX_NAV_DEPTH = 20;

let listenerAttached = false;
let nextId = 1;
let isLocked = false;
let suppressPopCount = 0;
let navDepth = 0;
let onNavBack: (() => void) | null = null;
const overlayStack: BackOverlayEntry[] = [];

function canUseWindow(): boolean {
  return typeof window !== 'undefined' && typeof window.history !== 'undefined';
}

function makeLayerId(): string {
  return `tbl-${nextId++}`;
}

function pushOverlayHistoryState(id: string): void {
  if (!canUseWindow()) return;
  try {
    window.history.pushState(
      { ...(window.history.state || {}), [OVERLAY_STATE_KEY]: id },
      ''
    );
  } catch {
    // Ignore history errors; stack still closes in-memory on popstate.
  }
}

function handlePopState(): void {
  if (suppressPopCount > 0) {
    suppressPopCount--;
    return;
  }

  // Never dismiss overlays or navigate behind the security lock screen.
  if (isLocked) {
    return;
  }

  // Drain any stale/unmounted entries and close only the topmost active overlay.
  while (overlayStack.length > 0) {
    const top = overlayStack[overlayStack.length - 1];
    if (top.removed) {
      overlayStack.pop();
      continue;
    }
    if (top.canClose && !top.canClose()) {
      // Restore the popped history token so this modal keeps ownership of the next Back press.
      pushOverlayHistoryState(top.id);
      return;
    }
    overlayStack.pop();
    top.removed = true;
    top.close();
    return;
  }

  // No overlays open: step back to previous app screen if history exists.
  if (navDepth > 0 && onNavBack) {
    navDepth--;
    onNavBack();
  }
}

function ensurePopStateListener(): void {
  if (listenerAttached || !canUseWindow()) return;
  window.addEventListener('popstate', handlePopState);
  listenerAttached = true;
}

export function setBackNavigationLocked(locked: boolean): void {
  isLocked = locked;
}

export function setBackNavigationHandler(handler: (() => void) | null): void {
  ensurePopStateListener();
  onNavBack = handler;
}

export function pushBackNavEntry(): void {
  if (!canUseWindow() || isLocked) return;
  ensurePopStateListener();
  if (navDepth >= MAX_NAV_DEPTH) return;
  navDepth++;
  try {
    window.history.pushState(
      { ...(window.history.state || {}), [NAV_STATE_KEY]: navDepth },
      ''
    );
  } catch {
    // Ignore history quota / sandbox errors.
  }
}

export function resetBackNavDepth(): void {
  navDepth = 0;
}

export function hasOpenBackLayer(): boolean {
  return overlayStack.some((e) => !e.removed);
}

export function getBackStackDepthForTests(): number {
  return overlayStack.filter((e) => !e.removed).length;
}

export function getBackNavDepthForTests(): number {
  return navDepth;
}

export function pushBackLayer(close: () => void, canClose?: () => boolean): () => void {
  ensurePopStateListener();
  const entry: BackOverlayEntry = {
    id: makeLayerId(),
    close,
    canClose,
    removed: false,
  };
  overlayStack.push(entry);

  pushOverlayHistoryState(entry.id);

  return () => {
    if (entry.removed) return;
    entry.removed = true;
    const idx = overlayStack.lastIndexOf(entry);
    if (idx !== -1) overlayStack.splice(idx, 1);

    // Pop matching synthetic history entry only if it is still on top (avoids double-closing or clobbering child popups).
    if (canUseWindow() && window.history.state?.[OVERLAY_STATE_KEY] === entry.id) {
      suppressPopCount++;
      try {
        window.history.back();
      } catch {
        suppressPopCount = Math.max(0, suppressPopCount - 1);
      }
    }
  };
}

/**
 * Registers an open modal, nested popup, or dropdown on the LIFO Android Back / swipe-back stack.
 * Keeps `onClose` and `canClose` in refs so parent re-renders never push duplicate history entries.
 */
export function useBackLayer(isOpen: boolean, onClose: () => void, canClose?: () => boolean): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const canCloseRef = useRef(canClose);
  canCloseRef.current = canClose;

  useEffect(() => {
    if (!isOpen) return;
    return pushBackLayer(
      () => closeRef.current(),
      () => (canCloseRef.current ? canCloseRef.current() : true)
    );
  }, [isOpen]);
}
