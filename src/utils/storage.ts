import { Habit, HabitLog, TaskDeadline, WeeklyTask, CellState } from '../types';
import { idbSet, STORE_MONTHS } from './indexedDbStorage';
import { getTrustedNow } from './trustedTime';

export interface MonthData {
  habits: Habit[];
  logs: HabitLog;
  deadlines: TaskDeadline[];
  weeklyTasks: WeeklyTask[];
}

// In-Memory Fast Cache for instant (~0 ms) switching
const memoryCache = new Map<string, MonthData>();

export function clearMonthMemoryCache(): void {
  memoryCache.clear();
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function formatMonthKey(year: number, monthIndex: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  return `${year}-${m}`;
}

export function parseMonthKey(key: string): { year: number; monthIndex: number } {
  const [yearStr, monthStr] = key.split('-');
  return {
    year: parseInt(yearStr, 10),
    monthIndex: parseInt(monthStr, 10) - 1,
  };
}

/**
 * Compute the next chronological month/year for Copy Month defaults (Dec -> Jan next year).
 */
export function getDefaultCopyTarget(
  currentYear: number,
  currentMonthIndex: number
): { targetYear: number; targetMonthIndex: number } {
  const safeMonth = ((currentMonthIndex % 12) + 12) % 12;
  if (safeMonth === 11) {
    return { targetYear: currentYear + 1, targetMonthIndex: 0 };
  }
  return { targetYear: currentYear, targetMonthIndex: safeMonth + 1 };
}

/**
 * Clone valid habits into a target month with fresh unique IDs and blank logs,
 * without mutating the source or cached target objects.
 */
export function buildCopiedHabits(
  sourceHabits: Habit[],
  targetMonthKey: string,
  existingTargetHabits: Habit[],
  existingTargetLogs: HabitLog,
  idPrefix = 'copied-target'
): { habits: Habit[]; logs: HabitLog; copiedCount: number } {
  const validSource = (sourceHabits || []).filter((h) => Boolean(h && h.name && h.name.trim()));
  const baseOrder = existingTargetHabits.length;
  const stamp = Date.now();

  const copiedHabits: Habit[] = validSource.map((h, idx) => ({
    ...h,
    id: `${idPrefix}-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    monthKey: targetMonthKey,
    createdAt: `${targetMonthKey}-01`,
    order: baseOrder + idx,
  }));

  const nextLogs: HabitLog = { ...existingTargetLogs };
  copiedHabits.forEach((h) => {
    nextLogs[h.id] = {};
  });

  return {
    habits: [...existingTargetHabits, ...copiedHabits],
    logs: nextLogs,
    copiedCount: copiedHabits.length,
  };
}

const STORAGE_KEY_PREFIX = 'radial_journal_';

export function createEmptyMonthData(): MonthData {
  return {
    habits: [],
    logs: {},
    deadlines: [],
    weeklyTasks: [],
  };
}

export function loadMonthData(monthKey: string, persistFallback = true): MonthData {
  // Check fast in-memory cache first
  if (memoryCache.has(monthKey)) {
    return memoryCache.get(monthKey)!;
  }

  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${monthKey}`);
    if (raw) {
      const parsed: MonthData = JSON.parse(raw);
      // Clean slate guarantee: purge any legacy seed/sample items
      const cleanHabits = (parsed.habits || []).filter((h) => !h.id.startsWith('seed-'));
      const cleanDeadlines = (parsed.deadlines || []).filter((d) => !d.id.startsWith('seed-'));
      const cleanWeekly = (parsed.weeklyTasks || []).filter((w) => !w.id.startsWith('seed-'));

      const cleanLogs: HabitLog = {};
      cleanHabits.forEach((h) => {
        if (parsed.logs && parsed.logs[h.id]) {
          cleanLogs[h.id] = parsed.logs[h.id];
        }
      });

      const cleanData: MonthData = {
        habits: cleanHabits,
        logs: cleanLogs,
        deadlines: cleanDeadlines,
        weeklyTasks: cleanWeekly,
      };

      // Resave if cleaned
      if (
        cleanHabits.length !== (parsed.habits?.length || 0) ||
        cleanDeadlines.length !== (parsed.deadlines?.length || 0) ||
        cleanWeekly.length !== (parsed.weeklyTasks?.length || 0)
      ) {
        if (persistFallback) saveMonthData(monthKey, cleanData);
      } else {
        memoryCache.set(monthKey, cleanData);
      }

      return cleanData;
    }
  } catch (err) {
    console.warn('Failed reading from localStorage', err);
  }

  // Clean Slate: Empty clean month with no sample data injected
  const initial = createEmptyMonthData();
  if (persistFallback) saveMonthData(monthKey, initial);
  return initial;
}

export function saveMonthData(monthKey: string, data: MonthData) {
  memoryCache.set(monthKey, data);
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${monthKey}`, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed writing to localStorage (quota reached, using IndexedDB fallback)', err);
  }
  // Store permanently in IndexedDB with zero corruption & unlimited quota
  idbSet(STORE_MONTHS, { monthKey, ...data }).catch(() => {});
}

export function parseCreationDate(createdAt: string | number | undefined): {
  createdYear: number;
  createdMonth: number;
  createdDay: number;
  createdMonthKey: string;
} {
  if (!createdAt) {
    const now = getTrustedNow();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    return {
      createdYear: y,
      createdMonth: m,
      createdDay: d,
      createdMonthKey: formatMonthKey(y, m),
    };
  }

  // Handle numeric timestamp or string digits
  if (typeof createdAt === 'number' || /^\d{10,}$/.test(String(createdAt))) {
    const d = new Date(Number(createdAt));
    const y = d.getFullYear();
    const m = d.getMonth();
    const dayNum = d.getDate();
    return {
      createdYear: y,
      createdMonth: m,
      createdDay: dayNum,
      createdMonthKey: formatMonthKey(y, m),
    };
  }

  // Handle 'YYYY-MM-DD' or ISO string 'YYYY-MM-DDTHH:mm:ss...'
  const str = String(createdAt);
  const parts = str.split('T')[0].split('-');
  if (parts.length >= 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    return {
      createdYear: y,
      createdMonth: m,
      createdDay: d,
      createdMonthKey: formatMonthKey(y, m),
    };
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = d.getMonth();
    const dayNum = d.getDate();
    return {
      createdYear: y,
      createdMonth: m,
      createdDay: dayNum,
      createdMonthKey: formatMonthKey(y, m),
    };
  }

  const fallback = getTrustedNow();
  return {
    createdYear: fallback.getFullYear(),
    createdMonth: fallback.getMonth(),
    createdDay: fallback.getDate(),
    createdMonthKey: formatMonthKey(fallback.getFullYear(), fallback.getMonth()),
  };
}

/**
 * Past-Day Status Calculation:
 * - Days on/after a task's creation date that passed without a mark → auto-filled solid red ('missed')
 * - Days before the task existed → 'before-creation' (not counted against you, shows neutral dash)
 * - Days in future or today with no mark → 'blank'
 */
export function getEffectiveCellStatus(
  habit: Habit,
  day: number,
  monthKey: string,
  rawStatus: CellState | undefined
): { status: CellState; isBeforeCreation: boolean; isAutoFilledMissed: boolean } {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const now = getTrustedNow();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = now.getDate();

  const isCurrentMonth = currentYear === year && currentMonth === monthIndex;
  const isPastMonth = year < currentYear || (year === currentYear && monthIndex < currentMonth);

  // 1. If user explicitly set a status (completed or missed), ALWAYS respect it first!
  // This allows users to mark/complete previous days or backfill past dates anytime.
  if (rawStatus && rawStatus !== 'blank') {
    return {
      status: rawStatus,
      isBeforeCreation: false,
      isAutoFilledMissed: false,
    };
  }

  const { createdYear, createdMonth, createdDay } = parseCreationDate(habit.createdAt);

  // 2. A day is strictly before creation if:
  // 1. The month is prior to creation month
  // 2. Or in the same month, the day is strictly less than createdDay
  const isBeforeCreation =
    year < createdYear ||
    (year === createdYear && monthIndex < createdMonth) ||
    (year === createdYear && monthIndex === createdMonth && day < createdDay);

  if (isBeforeCreation) {
    return {
      status: 'blank',
      isBeforeCreation: true,
      isAutoFilledMissed: false,
    };
  }

  // 3. If past month or earlier day in current month without an explicit mark -> auto-filled red missed
  const isPastDay = isPastMonth || (isCurrentMonth && day < currentDay);
  if (isPastDay) {
    return {
      status: 'missed',
      isBeforeCreation: false,
      isAutoFilledMissed: true,
    };
  }

  return {
    status: rawStatus || 'blank',
    isBeforeCreation: false,
    isAutoFilledMissed: false,
  };
}
