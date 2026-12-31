import type { CellState, HabitLog } from '../types';

export interface PendingCellMutation {
  monthKey: string;
  habitId: string;
  day: number;
  state: CellState;
  seq: number;
}

export function cellMutationKey(monthKey: string, habitId: string, day: number): string {
  return `${monthKey}|${habitId}|${day}`;
}

/**
 * Shallow-clone a HabitLog map (per-habit day maps) without mutating inputs.
 */
export function cloneHabitLog(logs: HabitLog | undefined | null): HabitLog {
  const next: HabitLog = {};
  if (!logs || typeof logs !== 'object') return next;
  for (const [habitId, dayMap] of Object.entries(logs)) {
    if (!dayMap || typeof dayMap !== 'object') continue;
    next[habitId] = { ...dayMap };
  }
  return next;
}

/**
 * Merge an incoming remote HabitLog for a month with pending (unacknowledged)
 * local cell mutations.
 *
 * Guarantees:
 * 1. Legitimate remote edits on cells WITHOUT a pending local mutation are applied.
 * 2. Pending local mutations (completed, missed, or explicit blank) ALWAYS win over
 *    stale remote snapshots — a slow push/pull or WebSocket message can never revert
 *    a cell the user just clicked.
 * 3. Pre-creation and historical explicit marks are preserved faithfully.
 */
export function mergeMonthLogsWithPending(
  monthKey: string,
  remoteLogs: HabitLog | undefined | null,
  pendingMutations: ReadonlyMap<string, PendingCellMutation>,
  ackedSeq: number
): HabitLog {
  const merged = cloneHabitLog(remoteLogs);

  for (const mutation of pendingMutations.values()) {
    if (mutation.monthKey !== monthKey) continue;
    if (mutation.seq <= ackedSeq) continue;
    if (!merged[mutation.habitId]) {
      merged[mutation.habitId] = {};
    }
    merged[mutation.habitId][mutation.day] = mutation.state;
  }

  return merged;
}

/**
 * Prune pending mutations that have been safely acknowledged by a completed push
 * with sequence number <= ackedSeq.
 */
export function pruneAckedMutations(
  pendingMutations: Map<string, PendingCellMutation>,
  ackedSeq: number
): void {
  for (const [key, mutation] of pendingMutations.entries()) {
    if (mutation.seq <= ackedSeq) {
      pendingMutations.delete(key);
    }
  }
}

/**
 * Single-flight serialized async push coordinator.
 *
 * - At most ONE push runs at any instant (eliminates overlapping/out-of-order pushes).
 * - Calling schedule() while a push is in flight marks one coalesced follow-up run
 *   so the latest state is always persisted right after the current push settles.
 */
export function createSerializedPushRunner(runPush: () => Promise<void>) {
  let inFlight = false;
  let queued = false;

  const drain = async (): Promise<void> => {
    if (inFlight) {
      queued = true;
      return;
    }
    inFlight = true;
    try {
      do {
        queued = false;
        await runPush();
      } while (queued);
    } finally {
      inFlight = false;
    }
  };

  return {
    schedule: drain,
    isInFlight: () => inFlight,
    hasQueued: () => queued,
  };
}
