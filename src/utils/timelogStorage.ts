import type { Activity, CustomSubject, TimeDiaryProfile } from '../types/timelog';
import { idbGetAllTimelogs, idbSet, STORE_TIMELOGS } from './indexedDbStorage';
import { reconcileActivityLists } from './timelogReconcile';
import { getTrustedTodayIso } from './trustedTime';

export { reconcileActivityLists };

const TIMELOG_STORAGE_PREFIX = 'chronolog_act_';
const SUBJECTS_STORAGE_KEY = 'chronolog_subjects';
const PROFILE_STORAGE_KEY = 'chronolog_profile';
const dayActivityCache = new Map<string, { raw: string; activities: Activity[] }>();
const idbFallbackCache = new Map<string, Activity[]>();

export interface DurableSaveResult {
  saved: boolean;
  storage: 'localStorage+idb' | 'localStorage' | 'idb' | 'none';
  error?: string;
}

export function getFallbackTimelogDates(): string[] {
  return [...idbFallbackCache.keys()];
}

export function clearDayActivityCache(): void {
  dayActivityCache.clear();
  idbFallbackCache.clear();
  notifyWallpaperData();
}

/**
 * Reconcile IndexedDB timelogs with localStorage on startup so newer/extra IndexedDB
 * records are NEVER dropped when an older localStorage entry exists for the same date.
 * Optional filterDeleted respects intentional deletion tombstones.
 */
export async function hydrateTimelogsFromIndexedDb(
  filterDeleted?: (dateStr: string, activities: Activity[]) => Activity[]
): Promise<string[]> {
  const restoredDates: string[] = [];
  const rows = await idbGetAllTimelogs();
  for (const row of rows) {
    if (!row || typeof row.date !== 'string' || !Array.isArray(row.activities)) continue;
    let localActs: Activity[] = [];
    let localReadable = true;
    try {
      const existingRaw = localStorage.getItem(`${TIMELOG_STORAGE_PREFIX}${row.date}`);
      if (existingRaw) {
        const parsed = JSON.parse(existingRaw);
        if (Array.isArray(parsed)) localActs = parsed;
      }
    } catch {
      localReadable = false;
    }

    const { merged: rawMerged, changedFromLocal } = reconcileActivityLists(localActs, row.activities);
    const merged = filterDeleted ? filterDeleted(row.date, rawMerged) : rawMerged;

    const localIdsJson = JSON.stringify(localActs);
    const mergedJson = JSON.stringify(merged);
    if (localReadable && !changedFromLocal && localIdsJson === mergedJson) {
      continue;
    }

    // Store reconciled list in fallback memory cache immediately so synchronous loadDayActivities() returns it
    idbFallbackCache.set(row.date, merged);
    try {
      localStorage.setItem(`${TIMELOG_STORAGE_PREFIX}${row.date}`, mergedJson);
      dayActivityCache.set(row.date, { raw: mergedJson, activities: merged });
      idbFallbackCache.delete(row.date);
    } catch {
      // localStorage still unavailable/full; keep idbFallbackCache populated so synchronous reads return merged data
    }
    restoredDates.push(row.date);
  }
  if (restoredDates.length > 0) {
    notifyWallpaperData();
  }
  return restoredDates;
}

function notifyWallpaperData(): void {
  if (typeof window !== 'undefined' && (window.TimeWallpaper || window.timeDesktop?.wallpaper)) {
    window.dispatchEvent(new Event('time-wallpaper-data'));
  }
}

export function getTodayDateString(targetDate?: Date): string {
  if (!targetDate) return getTrustedTodayIso();
  const dObj = targetDate;
  const y = dObj.getFullYear();
  const m = String(dObj.getMonth() + 1).padStart(2, '0');
  const d = String(dObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a date string (YYYY-MM-DD or ISO) or Date object into user-facing DD/MM/YYYY format.
 */
export function formatToDDMMYYYY(dateInput: string | Date, includeWeekday: boolean = false): string {
  if (!dateInput) return '';
  let d: Date;
  if (typeof dateInput === 'string') {
    // If it's already YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [year, month, day] = dateInput.split('-').map(Number);
      d = new Date(year, month - 1, day);
    } else {
      d = new Date(dateInput);
    }
  } else {
    d = dateInput;
  }
  if (isNaN(d.getTime())) return String(dateInput);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const dateFormatted = `${day}/${month}/${year}`;

  if (includeWeekday) {
    const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
    return `${dateFormatted} (${weekday})`;
  }
  return dateFormatted;
}

export function getActivityDisplayTitle(
  title: string | undefined | null,
  categoryName: string
): string {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  return trimmed || categoryName;
}

export function minuteToTimeString(minute: number, format: '12h' | '24h' = '24h'): string {
  const clamped = Math.max(0, Math.min(1440, minute));
  const h24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const minsStr = String(mins).padStart(2, '0');

  if (format === '24h') {
    return `${String(h24).padStart(2, '0')}:${minsStr}`;
  }

  // 12-hour format
  const period = h24 >= 12 && h24 < 24 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${String(h12).padStart(2, '0')}:${minsStr} ${period}`;
}

export function loadDayActivities(dateStr: string): Activity[] {
  // Prefer reconciled IndexedDB fallback mirror whenever localStorage was stale/full
  const fallback = idbFallbackCache.get(dateStr);
  if (fallback) {
    return fallback;
  }
  try {
    const raw = localStorage.getItem(`${TIMELOG_STORAGE_PREFIX}${dateStr}`);
    if (raw) {
      const cached = dayActivityCache.get(dateStr);
      if (cached && cached.raw === raw) {
        return cached.activities;
      }
      const parsed: Activity[] = JSON.parse(raw);
      dayActivityCache.set(dateStr, { raw, activities: parsed });
      return parsed;
    }
    dayActivityCache.delete(dateStr);
  } catch (err) {
    console.warn('Failed reading day activities', err);
  }
  // Clean slate promise: empty day returns [] (no fake sample data injected)
  return [];
}

export function saveDayActivities(dateStr: string, activities: Activity[]): void {
  const sorted = [...activities].sort((a, b) => a.startMinute - b.startMinute);
  let savedLocal = false;
  try {
    const raw = JSON.stringify(sorted);
    localStorage.setItem(`${TIMELOG_STORAGE_PREFIX}${dateStr}`, raw);
    dayActivityCache.set(dateStr, { raw, activities: sorted });
    idbFallbackCache.delete(dateStr);
    savedLocal = true;
  } catch (err) {
    console.warn('Failed saving day activities to localStorage (persisting directly to IndexedDB)', err);
  }
  idbSet(STORE_TIMELOGS, { date: dateStr, activities: sorted })
    .then(() => {
      if (!savedLocal) {
        idbFallbackCache.set(dateStr, sorted);
        notifyWallpaperData();
      }
    })
    .catch((err) => {
      console.warn('Failed saving day activities to IndexedDB', err);
    });
  if (savedLocal) {
    notifyWallpaperData();
  }
}

/**
 * Durably persist a day's activities, confirming at least one persistent store
 * (localStorage or IndexedDB) succeeded before reporting saved: true.
 */
export async function saveDayActivitiesDurable(
  dateStr: string,
  activities: Activity[]
): Promise<DurableSaveResult> {
  const sorted = [...activities].sort((a, b) => a.startMinute - b.startMinute);
  let raw = '';
  let localOk = false;
  let localErr: unknown = null;
  try {
    raw = JSON.stringify(sorted);
    localStorage.setItem(`${TIMELOG_STORAGE_PREFIX}${dateStr}`, raw);
    dayActivityCache.set(dateStr, { raw, activities: sorted });
    idbFallbackCache.delete(dateStr);
    localOk = true;
  } catch (err) {
    localErr = err;
    console.warn('Failed saving day activities to localStorage (trying IndexedDB)', err);
  }

  let idbOk = false;
  let idbErr: unknown = null;
  try {
    await idbSet(STORE_TIMELOGS, { date: dateStr, activities: sorted });
    idbOk = true;
  } catch (err) {
    idbErr = err;
    console.warn('Failed saving day activities to IndexedDB', err);
  }

  if (localOk && idbOk) {
    notifyWallpaperData();
    return { saved: true, storage: 'localStorage+idb' };
  }
  if (localOk) {
    notifyWallpaperData();
    return { saved: true, storage: 'localStorage' };
  }
  if (idbOk) {
    idbFallbackCache.set(dateStr, sorted);
    notifyWallpaperData();
    return { saved: true, storage: 'idb' };
  }
  const msg =
    (localErr instanceof Error ? localErr.message : String(localErr || '')) ||
    (idbErr instanceof Error ? idbErr.message : String(idbErr || '')) ||
    'Device storage is unavailable or full.';
  return { saved: false, storage: 'none', error: msg };
}

export function loadCustomSubjects(): CustomSubject[] {
  try {
    const raw = localStorage.getItem(SUBJECTS_STORAGE_KEY);
    if (raw) {
      const parsed: CustomSubject[] = JSON.parse(raw);
      // Clean slate guarantee: filter out sample/demo subjects
      return (parsed || []).filter((s) => !s.id.startsWith('subj-'));
    }
  } catch (err) {
    console.warn('Failed reading custom subjects', err);
  }

  // Clean Slate: No initial sample subjects
  return [];
}

export function saveCustomSubjects(subjects: CustomSubject[]): void {
  try {
    localStorage.setItem(SUBJECTS_STORAGE_KEY, JSON.stringify(subjects));
  } catch (err) {
    console.warn('Failed saving custom subjects', err);
  }
}

export function loadTimeDiaryProfile(): TimeDiaryProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Failed reading profile', err);
  }

  const defaultProfile: TimeDiaryProfile = {
    id: 'user-chrono-01',
    email: 'chronologger@notebook.internal',
    fullName: 'Journal Diarist',
    timeFormat: '12h',
    theme: 'light',
    notificationsEnabled: false,
    dailyReminderEnabled: true,
  };
  saveTimeDiaryProfile(defaultProfile);
  return defaultProfile;
}

export function saveTimeDiaryProfile(profile: TimeDiaryProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.warn('Failed saving profile', err);
  }
}

// Split Activity Helper
export function splitActivity(activity: Activity, splitMinute: number): [Activity, Activity] {
  const first: Activity = {
    ...activity,
    id: `${activity.id}-part1-${Date.now()}`,
    endMinute: splitMinute,
    updatedAt: new Date().toISOString(),
  };

  const second: Activity = {
    ...activity,
    id: `${activity.id}-part2-${Date.now()}`,
    startMinute: splitMinute,
    updatedAt: new Date().toISOString(),
  };

  return [first, second];
}

// Merge Activities Helper
export function mergeActivities(actA: Activity, actB: Activity): Activity {
  const earlier = actA.startMinute < actB.startMinute ? actA : actB;
  const later = actA.startMinute < actB.startMinute ? actB : actA;

  return {
    ...earlier,
    id: `merged-${Date.now()}`,
    endMinute: Math.max(earlier.endMinute, later.endMinute),
    notes: [earlier.notes, later.notes].filter(Boolean).join('\n---\n'),
    updatedAt: new Date().toISOString(),
  };
}
