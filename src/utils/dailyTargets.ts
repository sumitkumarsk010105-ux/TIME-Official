export const DAILY_TARGETS_KEY = 'time_daily_targets';
export const DAILY_TARGETS_PROMPTED_KEY = 'time_daily_targets_prompted';
export const DAILY_TARGETS_UPDATED_AT_KEY = 'time_daily_targets_updated_at';
const DAILY_TARGETS_MIGRATED_KEY = 'time_daily_targets_migrated_v1';

export type TargetCategory = 'prod' | 'fitness' | 'sleep' | 'waste';

export interface TargetRange {
  min: number;
  max: number;
}

export interface DailyTargets {
  prod: TargetRange | null;
  fitness: TargetRange | null;
  sleep: TargetRange | null;
  waste: TargetRange | null;
}

export interface TargetUserLike {
  id?: string;
  username?: string;
  isGuest?: boolean;
  isCloud?: boolean;
}

export interface EvaluatedTargetStatus {
  tier:
    | 'under'
    | 'baseline'
    | 'elite'
    | 'beast'
    | 'light'
    | 'optimal'
    | 'high'
    | 'debt'
    | 'excess'
    | 'disciplined'
    | 'distracted'
    | 'brain_rot'
    | 'zombie';
  bucket: 'below' | 'within' | 'above';
  cardBadge: string;
  trendBadge: string;
  pdfLabel: string;
  tone: 'amber' | 'emerald' | 'emeraldStrong' | 'beast' | 'neutral' | 'orange' | 'rose';
}

export const TARGET_CATEGORIES = [
  ['prod', 'Productive time'],
  ['fitness', 'Fitness & Wellness'],
  ['sleep', 'Sleep & Recovery'],
  ['waste', 'Procrastination limit'],
] as const;

export const EMPTY_DAILY_TARGETS: DailyTargets = {
  prod: null,
  fitness: null,
  sleep: null,
  waste: null,
};

// Optional suggested preset for explicit user selection only (never silently applied).
export const DEFAULT_DAILY_TARGETS: Record<TargetCategory, TargetRange> = {
  prod: { min: 420, max: 600 },
  fitness: { min: 60, max: 120 },
  sleep: { min: 420, max: 480 },
  waste: { min: 0, max: 30 },
};

export function cloneEmptyTargets(): DailyTargets {
  return { prod: null, fitness: null, sleep: null, waste: null };
}

export function getTargetUserScope(user?: TargetUserLike | null, isDesktopLocal = true): string {
  if (user?.isCloud && !user.isGuest && user.id?.trim()) {
    return `cloud:${user.id.trim()}`;
  }
  if (!isDesktopLocal) return 'device';
  if (!user || user.isGuest || !user.username?.trim()) return 'guest';
  return `user:${user.username.trim().toLowerCase()}`;
}

export function dailyTargetsStorageKey(scope?: string): string {
  return scope ? `${DAILY_TARGETS_KEY}__${scope}` : DAILY_TARGETS_KEY;
}

export function dailyTargetsPromptedKey(scope?: string): string {
  return scope ? `${DAILY_TARGETS_PROMPTED_KEY}__${scope}` : DAILY_TARGETS_PROMPTED_KEY;
}

export function dailyTargetsUpdatedAtKey(scope?: string): string {
  return scope ? `${DAILY_TARGETS_UPDATED_AT_KEY}__${scope}` : DAILY_TARGETS_UPDATED_AT_KEY;
}

export function loadDailyTargetsUpdatedAt(scope?: string): string | undefined {
  try {
    const raw = localStorage.getItem(dailyTargetsUpdatedAtKey(scope));
    return raw && raw.trim() ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function validTargetRange(range: TargetRange | null | undefined): range is TargetRange {
  if (!range || typeof range !== 'object') return false;
  return (
    Number.isInteger(range.min) &&
    Number.isInteger(range.max) &&
    range.min >= 0 &&
    range.min <= range.max &&
    range.max <= 1440
  );
}

export function durationPartsToMinutes(
  hoursInput: string | number,
  minutesInput: string | number
): { valid: boolean; minutes: number; error?: string } {
  const hNum = typeof hoursInput === 'number' ? hoursInput : hoursInput.trim() === '' ? NaN : Number(hoursInput);
  const mNum = typeof minutesInput === 'number' ? minutesInput : minutesInput.trim() === '' ? 0 : Number(minutesInput);

  if (!Number.isInteger(hNum) || !Number.isInteger(mNum)) {
    return { valid: false, minutes: 0, error: 'Hours and minutes must be whole numbers.' };
  }
  if (hNum < 0 || mNum < 0) {
    return { valid: false, minutes: 0, error: 'Durations cannot be negative.' };
  }
  if (mNum > 59) {
    return { valid: false, minutes: 0, error: 'Minutes must be between 0 and 59.' };
  }
  const total = hNum * 60 + mNum;
  if (total > 1440) {
    return { valid: false, minutes: 0, error: 'Daily targets cannot exceed 24 hours (1440 minutes).' };
  }
  return { valid: true, minutes: total };
}

export function sanitizeTargets(raw: unknown): DailyTargets {
  const next = cloneEmptyTargets();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return next;
  const obj = raw as Record<string, unknown>;
  for (const [key] of TARGET_CATEGORIES) {
    const candidate = obj[key];
    if (candidate === null || candidate === undefined) {
      next[key] = null;
      continue;
    }
    if (validTargetRange(candidate as TargetRange)) {
      const range = candidate as TargetRange;
      next[key] = { min: key === 'waste' ? 0 : range.min, max: range.max };
    }
  }
  return next;
}

export function migrateLegacyDailyTargets(scope: string): void {
  try {
    if (localStorage.getItem(DAILY_TARGETS_MIGRATED_KEY)) return;
    const legacyRaw = localStorage.getItem(DAILY_TARGETS_KEY);
    if (legacyRaw) {
      const scopedKey = dailyTargetsStorageKey(scope);
      if (!localStorage.getItem(scopedKey)) {
        const sanitized = sanitizeTargets(JSON.parse(legacyRaw));
        localStorage.setItem(scopedKey, JSON.stringify(sanitized));
        localStorage.setItem(dailyTargetsPromptedKey(scope), '1');
      }
      localStorage.removeItem(DAILY_TARGETS_KEY);
    }
    localStorage.setItem(DAILY_TARGETS_MIGRATED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function hasScopedDailyTargets(scope: string): boolean {
  try {
    return localStorage.getItem(dailyTargetsStorageKey(scope)) !== null;
  } catch {
    return false;
  }
}

export function hasScopedTargetPrompt(scope: string): boolean {
  try {
    return localStorage.getItem(dailyTargetsPromptedKey(scope)) === '1';
  } catch {
    return false;
  }
}

export function loadScopedDailyTargets(scope: string): DailyTargets | undefined {
  try {
    const raw = localStorage.getItem(dailyTargetsStorageKey(scope));
    if (raw === null) return undefined;
    return sanitizeTargets(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

export function loadDailyTargets(scope?: string): DailyTargets {
  try {
    if (scope && !scope.startsWith('cloud:')) {
      migrateLegacyDailyTargets(scope);
    }
    const raw = localStorage.getItem(dailyTargetsStorageKey(scope));
    if (raw !== null) return sanitizeTargets(JSON.parse(raw));
    // Read-only fallback for cloud accounts: keep existing device targets untouched.
    if (scope?.startsWith('cloud:')) {
      const deviceRaw = localStorage.getItem(dailyTargetsStorageKey('device'));
      if (deviceRaw !== null) return sanitizeTargets(JSON.parse(deviceRaw));
    }
    return cloneEmptyTargets();
  } catch {
    return cloneEmptyTargets();
  }
}

export function saveDailyTargets(
  targets: DailyTargets,
  scope?: string,
  updatedAt?: string
): DailyTargets {
  const clean = sanitizeTargets(targets);
  try {
    localStorage.setItem(dailyTargetsStorageKey(scope), JSON.stringify(clean));
    if (scope) {
      localStorage.setItem(dailyTargetsPromptedKey(scope), '1');
    }
    const stamp = updatedAt ?? new Date().toISOString();
    if (stamp) {
      localStorage.setItem(dailyTargetsUpdatedAtKey(scope), stamp);
    }
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function hasCompletedTargetSetup(scope: string): boolean {
  try {
    if (!scope.startsWith('cloud:')) {
      migrateLegacyDailyTargets(scope);
    }
    if (localStorage.getItem(dailyTargetsPromptedKey(scope)) === '1') return true;
    // Also treat users who have already explicitly saved scoped targets as having completed setup.
    if (localStorage.getItem(dailyTargetsStorageKey(scope)) !== null) return true;
    // Read-only fallback so existing device setups are not re-prompted after cloud scoping.
    if (scope.startsWith('cloud:')) {
      return (
        localStorage.getItem(dailyTargetsPromptedKey('device')) === '1' ||
        localStorage.getItem(dailyTargetsStorageKey('device')) !== null
      );
    }
    return false;
  } catch {
    return false;
  }
}

export function markTargetSetupCompleted(scope: string): void {
  try {
    localStorage.setItem(dailyTargetsPromptedKey(scope), '1');
  } catch {
    // ignore
  }
}

export function hasAnyConfiguredTarget(targets: DailyTargets): boolean {
  return TARGET_CATEGORIES.some(([key]) => targets[key] !== null);
}

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
}

export function targetLabel(category: TargetCategory, targets: DailyTargets): string | null {
  const range = targets[category];
  if (!range || !validTargetRange(range)) return null;
  if (category === 'waste') return range.max === 0 ? '0m' : `< ${durationLabel(range.max)}`;
  return range.min === range.max ? durationLabel(range.min) : `${durationLabel(range.min)} – ${durationLabel(range.max)}`;
}

export function targetStatus(
  category: TargetCategory,
  minutes: number,
  targets: DailyTargets
): 'unconfigured' | 'below' | 'within' | 'above' {
  const range = targets[category];
  if (!range || !validTargetRange(range)) return 'unconfigured';
  if (category === 'waste') return minutes < range.max || (range.max === 0 && minutes === 0) ? 'below' : 'above';
  if (minutes < range.min) return 'below';
  return minutes > range.max ? 'above' : 'within';
}

export function evaluateCategoryStatus(
  category: TargetCategory,
  minutes: number,
  targets: DailyTargets
): EvaluatedTargetStatus | null {
  const range = targets[category];
  if (!range || !validTargetRange(range)) return null;

  if (category === 'prod') {
    if (minutes < range.min) {
      return {
        tier: 'under',
        bucket: 'below',
        cardBadge: '⚠ Under',
        trendBadge: '⚠ Under Target',
        pdfLabel: 'Under Target',
        tone: 'amber',
      };
    }
    if (minutes <= range.max) {
      return {
        tier: 'baseline',
        bucket: 'within',
        cardBadge: '✓ Baseline',
        trendBadge: '✓ Baseline',
        pdfLabel: 'Baseline',
        tone: 'emerald',
      };
    }
    if (minutes <= range.max + 180) {
      return {
        tier: 'elite',
        bucket: 'above',
        cardBadge: '★ Elite',
        trendBadge: '★ Elite',
        pdfLabel: 'Elite',
        tone: 'emeraldStrong',
      };
    }
    return {
      tier: 'beast',
      bucket: 'above',
      cardBadge: '⚡ Beast',
      trendBadge: '⚡ Beast Mode',
      pdfLabel: 'Beast Mode',
      tone: 'beast',
    };
  }

  if (category === 'fitness') {
    if (minutes < range.min) {
      return {
        tier: 'light',
        bucket: 'below',
        cardBadge: '• Light',
        trendBadge: '• Below Target',
        pdfLabel: 'Below Target',
        tone: 'neutral',
      };
    }
    if (minutes <= range.max) {
      return {
        tier: 'optimal',
        bucket: 'within',
        cardBadge: '✓ Optimal',
        trendBadge: '✓ In Range',
        pdfLabel: 'Optimal',
        tone: 'emerald',
      };
    }
    return {
      tier: 'high',
      bucket: 'above',
      cardBadge: '⚡ High',
      trendBadge: '⚡ Above Target',
      pdfLabel: 'Above Target',
      tone: 'amber',
    };
  }

  if (category === 'sleep') {
    if (minutes < range.min) {
      return {
        tier: 'debt',
        bucket: 'below',
        cardBadge: '⚠ Debt',
        trendBadge: '⚠ Below Target',
        pdfLabel: 'Below Target',
        tone: 'amber',
      };
    }
    if (minutes <= range.max) {
      return {
        tier: 'optimal',
        bucket: 'within',
        cardBadge: '✓ Optimal',
        trendBadge: '✓ In Range',
        pdfLabel: 'Optimal',
        tone: 'emerald',
      };
    }
    return {
      tier: 'excess',
      bucket: 'above',
      cardBadge: '💤 Excess',
      trendBadge: '💤 Above Target',
      pdfLabel: 'Above Target',
      tone: 'rose',
    };
  }

  // Procrastination ('waste')
  const isDisciplined = range.max === 0 ? minutes === 0 : minutes < range.max;
  if (isDisciplined) {
    return {
      tier: 'disciplined',
      bucket: 'below',
      cardBadge: '✓ Disciplined',
      trendBadge: '✓ Disciplined',
      pdfLabel: 'Disciplined',
      tone: 'emerald',
    };
  }
  if (minutes <= range.max + 30) {
    return {
      tier: 'distracted',
      bucket: 'above',
      cardBadge: '⚠ Distracted',
      trendBadge: '⚠ Distracted',
      pdfLabel: 'Distracted',
      tone: 'amber',
    };
  }
  if (minutes <= range.max + 90) {
    return {
      tier: 'brain_rot',
      bucket: 'above',
      cardBadge: '☣ Brain Rot',
      trendBadge: '☣ Brain Rot',
      pdfLabel: 'Brain Rot',
      tone: 'orange',
    };
  }
  return {
    tier: 'zombie',
    bucket: 'above',
    cardBadge: '☠ Zombie',
    trendBadge: '☠ Zombie',
    pdfLabel: 'Zombie',
    tone: 'rose',
  };
}
