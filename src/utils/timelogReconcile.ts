import type { Activity } from '../types/timelog';

function activityRevisionMs(act: Partial<Activity> | null | undefined): number {
  if (!act) return 0;
  const raw = act.updatedAt || act.createdAt;
  if (typeof raw !== 'string' || !raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Reconcile two activity arrays (e.g. localStorage vs IndexedDB) by record ID
 * and revision timestamp so stale localStorage never drops or reverts newer IndexedDB records.
 */
export function reconcileActivityLists(
  localActs: ReadonlyArray<Activity>,
  idbActs: ReadonlyArray<Activity>
): { merged: Activity[]; changedFromLocal: boolean; changedFromIdb: boolean } {
  const localMap = new Map<string, Activity>();
  const idbMap = new Map<string, Activity>();
  const allIds: string[] = [];
  const seen = new Set<string>();

  for (const a of localActs) {
    if (!a || typeof a.id !== 'string' || !a.id) continue;
    localMap.set(a.id, a);
    if (!seen.has(a.id)) {
      seen.add(a.id);
      allIds.push(a.id);
    }
  }
  for (const a of idbActs) {
    if (!a || typeof a.id !== 'string' || !a.id) continue;
    idbMap.set(a.id, a);
    if (!seen.has(a.id)) {
      seen.add(a.id);
      allIds.push(a.id);
    }
  }

  let changedFromLocal = false;
  let changedFromIdb = false;
  const merged: Activity[] = [];

  for (const id of allIds) {
    const l = localMap.get(id);
    const i = idbMap.get(id);
    if (l && !i) {
      merged.push(l);
      changedFromIdb = true;
    } else if (!l && i) {
      merged.push(i);
      changedFromLocal = true;
    } else if (l && i) {
      const lTs = activityRevisionMs(l);
      const iTs = activityRevisionMs(i);
      if (iTs > lTs) {
        merged.push(i);
        changedFromLocal = true;
      } else if (lTs > iTs) {
        merged.push(l);
        changedFromIdb = true;
      } else if (JSON.stringify(l) !== JSON.stringify(i)) {
        // Equal/missing timestamps: prefer IndexedDB fallback if localStorage was stale during quota exhaustion
        merged.push(i);
        changedFromLocal = true;
      } else {
        merged.push(l);
      }
    }
  }

  merged.sort((a, b) => (a.startMinute || 0) - (b.startMinute || 0));
  return { merged, changedFromLocal, changedFromIdb };
}
