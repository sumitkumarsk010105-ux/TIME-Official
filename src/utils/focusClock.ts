/**
 * Monotonic foreground timing engine for Focus Timer & Stopwatch.
 *
 * Separates continuous elapsed-duration measurement (`performance.now()`) from
 * calendar/trusted time (`trustedTime.ts`). Server clock corrections and manual
 * system clock changes never shift an active foreground session backwards or forwards.
 *
 * Raw `performance.now()` values are kept strictly in memory (never persisted to
 * localStorage), while saved session segments remain epoch timestamps for diary
 * logging, midnight splitting, and cross-restart recovery.
 */
import type { ActiveFocusSession, FocusModeType, FocusSessionSegment } from './dailyPlanStorage.ts';

export interface MonotonicFocusAnchor {
  sessionKey: string;
  openSegmentStartedAt: number;
  closedActiveMs: number;
  baseActiveMs: number;
  monoStartMs: number;
  wallStartMs: number;
  trustedStartMs: number;
  lastSampledElapsedMs: number;
}

export interface ClockSampleInput {
  monoNow: number;
  wallNow: number;
  trustedNow: number;
  isVerifiedTrusted: boolean;
  wokeFromHidden?: boolean;
}

const SLEEP_DRIFT_THRESHOLD_MS = 5000;
const TICK_BIAS_MS = 2;
const liveAnchors = new Map<string, MonotonicFocusAnchor>();

export function getMonoNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function getWallNowMs(): number {
  return Date.now();
}

export function getSessionKey(session: ActiveFocusSession): string {
  return session.sessionId && session.sessionId.trim()
    ? session.sessionId.trim()
    : `legacy-${session.startedAt}`;
}

/**
 * Computes closed-segment active milliseconds (excluding any trailing open segment).
 */
export function computeClosedSegmentsMs(segments: FocusSessionSegment[]): number {
  let total = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (typeof seg.endedAt === 'number' && Number.isFinite(seg.endedAt) && seg.endedAt > seg.startedAt) {
      total += seg.endedAt - seg.startedAt;
    }
  }
  return Math.max(0, total);
}

/**
 * Formats displayed Focus clock time:
 * - Stopwatch: floor to elapsed whole seconds (00:00 -> 00:01 -> ...).
 * - Timer:     ceil to remaining whole seconds (never shows 00:00 prematurely, never negative).
 */
export function formatFocusClockMs(ms: number, mode: FocusModeType): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSec = mode === 'timer' ? Math.ceil(safeMs / 1000) : Math.floor(safeMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Calculates delay until the next displayed whole-second transition.
 * Returns null if a countdown timer has already reached zero.
 */
export function msUntilNextDisplayTick(
  elapsedMs: number,
  targetMs: number,
  mode: FocusModeType
): number | null {
  const safeElapsed = Math.max(0, elapsedMs);
  if (mode === 'timer') {
    const remainingMs = Math.max(0, targetMs - safeElapsed);
    if (remainingMs <= 0) return null;
    const mod = remainingMs % 1000;
    const toBoundary = mod === 0 ? 1000 : mod;
    return Math.min(remainingMs + TICK_BIAS_MS, Math.max(10, Math.ceil(toBoundary) + TICK_BIAS_MS));
  }
  const mod = safeElapsed % 1000;
  const toBoundary = 1000 - mod;
  return Math.max(10, Math.ceil(toBoundary) + TICK_BIAS_MS);
}

/**
 * Creates a fresh monotonic baseline anchored at the current foreground instant.
 */
export function createMonotonicAnchor(
  session: ActiveFocusSession,
  closedActiveMs: number,
  initialBaseActiveMs: number,
  openSegmentStartedAt: number,
  sample: Pick<ClockSampleInput, 'monoNow' | 'wallNow' | 'trustedNow'>
): MonotonicFocusAnchor {
  const safeBase = Math.max(0, Number.isFinite(initialBaseActiveMs) ? initialBaseActiveMs : 0);
  return {
    sessionKey: getSessionKey(session),
    openSegmentStartedAt,
    closedActiveMs: Math.max(0, Number.isFinite(closedActiveMs) ? closedActiveMs : 0),
    baseActiveMs: safeBase,
    monoStartMs: sample.monoNow,
    wallStartMs: sample.wallNow,
    trustedStartMs: sample.trustedNow,
    lastSampledElapsedMs: safeBase,
  };
}

/**
 * Samples active elapsed milliseconds using `performance.now()`.
 *
 * - Normal foreground execution & window focus changes: strictly uses `monoNow - monoStartMs`,
 *   making the timer completely immune to server clock corrections and manual device clock edits.
 * - Waking from hidden/sleep state: adjusts ONLY if BOTH the OS wall clock AND the verified/native
 *   trusted clock confirm significant real time elapsed beyond `performance.now()` (indicating
 *   the monotonic counter froze during deep OS sleep).
 */
export function sampleMonotonicElapsedMs(
  anchor: MonotonicFocusAnchor,
  sample: ClockSampleInput
): { elapsedMs: number; anchor: MonotonicFocusAnchor } {
  const rawMonoDelta = sample.monoNow - anchor.monoStartMs;
  const monoDelta = Number.isFinite(rawMonoDelta) ? Math.max(0, rawMonoDelta) : 0;

  let nextAnchor = anchor;
  let effectiveDelta = monoDelta;

  if (sample.wokeFromHidden && sample.isVerifiedTrusted) {
    const wallDelta = Math.max(0, sample.wallNow - anchor.wallStartMs);
    const trustedDelta = Math.max(0, sample.trustedNow - anchor.trustedStartMs);
    const wallAhead = wallDelta - monoDelta;
    const verifiedAhead = trustedDelta - monoDelta;

    if (wallAhead > SLEEP_DRIFT_THRESHOLD_MS && verifiedAhead > SLEEP_DRIFT_THRESHOLD_MS) {
      effectiveDelta = Math.max(monoDelta, Math.min(wallDelta, trustedDelta));
      nextAnchor = {
        ...anchor,
        baseActiveMs: anchor.baseActiveMs + effectiveDelta,
        monoStartMs: sample.monoNow,
        wallStartMs: sample.wallNow,
        trustedStartMs: sample.trustedNow,
      };
      effectiveDelta = 0;
    }
  }

  const candidate = Math.max(0, nextAnchor.baseActiveMs + effectiveDelta);
  const monotonicElapsed = Math.max(anchor.lastSampledElapsedMs, candidate);
  if (monotonicElapsed !== anchor.lastSampledElapsedMs || nextAnchor !== anchor) {
    nextAnchor = {
      ...nextAnchor,
      lastSampledElapsedMs: monotonicElapsed,
    };
  }
  return { elapsedMs: monotonicElapsed, anchor: nextAnchor };
}

/**
 * Closes the trailing open segment of a running session using the exact measured
 * monotonic active duration so Pause and Finish & Log never disagree with the display
 * (even after server clock corrections or manual clock shifts).
 */
export function closeOpenSegmentMonotonically(
  segments: FocusSessionSegment[],
  closedActiveMs: number,
  measuredElapsedMs: number,
  fallbackEndMs: number
): { segments: FocusSessionSegment[]; endedAt: number } {
  const openDurationMs = Math.max(0, Math.round(measuredElapsedMs - closedActiveMs));
  let endedAt = fallbackEndMs;
  const updated = segments.map((seg, idx) => {
    if (idx === segments.length - 1 && seg.endedAt === null) {
      endedAt = Math.max(seg.startedAt, seg.startedAt + openDurationMs);
      return { startedAt: seg.startedAt, endedAt };
    }
    return seg;
  });
  return { segments: updated, endedAt };
}

// --- In-memory live anchor registry (survives React remounts, cleared on page reload/reset/pause) ---

export function getLiveAnchor(sessionKey: string): MonotonicFocusAnchor | null {
  return liveAnchors.get(sessionKey) ?? null;
}

export function setLiveAnchor(anchor: MonotonicFocusAnchor): void {
  liveAnchors.set(anchor.sessionKey, anchor);
}

export function clearLiveAnchor(sessionKey?: string): void {
  if (!sessionKey) {
    liveAnchors.clear();
    return;
  }
  liveAnchors.delete(sessionKey);
}
