import type { Activity, CustomSubject, TimeDiaryProfile } from '../types/timelog';
import { idbSet, STORE_TIMELOGS } from './indexedDbStorage';
import { getTrustedTodayIso } from './trustedTime';

const TIMELOG_STORAGE_PREFIX = 'chronolog_act_';
const SUBJECTS_STORAGE_KEY = 'chronolog_subjects';
const PROFILE_STORAGE_KEY = 'chronolog_profile';
const dayActivityCache = new Map<string, { raw: string; activities: Activity[] }>();

export function clearDayActivityCache(): void {
  dayActivityCache.clear();
  notifyWallpaperData();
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
  try {
    const raw = JSON.stringify(sorted);
    localStorage.setItem(`${TIMELOG_STORAGE_PREFIX}${dateStr}`, raw);
    dayActivityCache.set(dateStr, { raw, activities: sorted });
    // Persist to unlimited IndexedDB engine asynchronously
    idbSet(STORE_TIMELOGS, { date: dateStr, activities: sorted }).catch(() => {});
  } catch (err) {
    console.warn('Failed saving day activities to localStorage (persisting directly to IndexedDB)', err);
    idbSet(STORE_TIMELOGS, { date: dateStr, activities: sorted }).catch(() => {});
  }
  notifyWallpaperData();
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
