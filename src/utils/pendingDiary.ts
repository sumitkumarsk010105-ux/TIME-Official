import type { Activity } from '../types/timelog';
import { loadDayActivities } from './timelogStorage';

// Store only unacknowledged IDs. The diary remains the source of activity data.
// Include the restore generation so a backup restore cannot replay older writes.
type Pending = Record<string, string[]>;

export function readPendingDiary(key: string): Pending {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    if (value && typeof value === 'object' && Object.values(value).every(Array.isArray)) return value;
  } catch { /* Unavailable device storage */ }
  return {};
}

export function trackDiarySave(key: string, day: string, before: Activity[], after: Activity[]) {
  const pending = readPendingDiary(key);
  const previous = new Map(before.map(row => [row.id, row]));
  const ids = new Set(pending[day]);
  for (const row of after) {
    if (previous.get(row.id) !== row) ids.add(row.id);
  }
  if (!ids.size) return;
  pending[day] = [...ids];
  try {
    localStorage.setItem(key, JSON.stringify(pending));
  } catch { console.warn('Could not queue diary retry'); }
}

export function mergePendingDiary(incoming: Record<string, Activity[]>, pending: Pending) {
  const result = { ...incoming };
  for (const [date, ids] of Object.entries(pending)) {
    const wanted = new Set(ids);
    const rows = new Map((incoming[date] || []).map(row => [row.id, row]));
    for (const row of loadDayActivities(date)) {
      if (wanted.has(row.id)) rows.set(row.id, row);
    }
    result[date] = [...rows.values()].sort((a,b) => a.startMinute - b.startMinute);
  }
  return result;
}
