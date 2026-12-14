export const DAILY_TARGETS_KEY = 'time_daily_targets';

export interface TargetRange {
  min: number;
  max: number;
}

export interface DailyTargets {
  prod: TargetRange;
  fitness: TargetRange;
  sleep: TargetRange;
  waste: TargetRange;
}

export const TARGET_CATEGORIES = [
  ['prod', 'Productive time'],
  ['fitness', 'Fitness & Wellness'],
  ['sleep', 'Sleep & Recovery'],
  ['waste', 'Procrastination limit'],
] as const;

export const DEFAULT_DAILY_TARGETS: DailyTargets = {
  prod: { min: 420, max: 600 },
  fitness: { min: 60, max: 120 },
  sleep: { min: 420, max: 480 },
  waste: { min: 0, max: 30 },
};

export function validTargetRange(range: TargetRange): boolean {
  return Number.isInteger(range.min) && Number.isInteger(range.max)
    && range.min >= 0 && range.min <= range.max && range.max <= 1440;
}

export function loadDailyTargets(): DailyTargets {
  try {
    const saved: Partial<DailyTargets> = JSON.parse(localStorage.getItem(DAILY_TARGETS_KEY) ?? '{}');
    const targets = { ...DEFAULT_DAILY_TARGETS };
    for (const [key] of TARGET_CATEGORIES) {
      const range = saved?.[key];
      if (range && validTargetRange(range)) targets[key] = { min: key === 'waste' ? 0 : range.min, max: range.max };
    }
    return targets;
  } catch {
    return DEFAULT_DAILY_TARGETS;
  }
}

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
}

export function targetLabel(category: keyof DailyTargets, targets: DailyTargets): string {
  const { min, max } = targets[category];
  if (category === 'waste') return max === 0 ? '0m' : `< ${durationLabel(max)}`;
  return min === max ? durationLabel(min) : `${durationLabel(min)} – ${durationLabel(max)}`;
}

export function targetStatus(category: keyof DailyTargets, minutes: number, targets: DailyTargets) {
  const { min, max } = targets[category];
  if (category === 'waste') return minutes < max || (max === 0 && minutes === 0) ? 'below' : 'above';
  if (minutes < min) return 'below';
  return minutes > max ? 'above' : 'within';
}
